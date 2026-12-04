import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { supabaseAdmin } from '../../config/supabase.js';
import {
  DAY_TO_UTC_WEEKDAY,
  TIME_SLOTS,
  WORKING_DAYS,
  generateSemesterOccurrenceDates,
  isWorkingDay,
  normalizeDay,
  normalizeSlotString,
  parseSlotToMinutes,
} from '../config/timetable.constants.js';
import {
  ANNEE_UNIVERSITAIRE,
  SEMESTER_END_DATE,
  SEMESTER_START_DATE,
} from '../data/demo-dataset.js';
import store, { ROLES, isSupabaseActive } from '../data/store.js';
import { authenticateJWT, requireRole } from '../middleware/auth.middleware.js';
import { logAudit } from '../services/audit.service.js';
import { detectConflicts } from '../services/conflict-engine.service.js';
import { checkRoomAvailability } from '../services/r13.service.js';
import { updateRoomStatusAndHandleMaintenance } from '../services/room-status.service.js';
import { loadTimetableContext } from '../services/timetable-data.service.js';
import {
  assertN1OwnsEdt,
  assertN2OwnsEdt,
  canUserAccessEdt,
  filterVisibleEdts,
  filterVisibleSeances,
  getSeanceEdtId,
  getSeanceRecipientStudentIds,
  isEdtLocked,
} from '../services/timetable-scope.service.js';
import type {
  AuditLog,
  EmploiDuTemps,
  Notification,
  SalleStatut,
  Seance,
  SeanceOccurrence,
} from '../types/domain.js';

const router = Router();

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function foldIcsLine(line: string): string {
  if (line.length <= 75) return line;
  const parts: string[] = [line.slice(0, 75)];
  let pos = 75;
  while (pos < line.length) {
    parts.push(` ${line.slice(pos, pos + 74)}`);
    pos += 74;
  }
  return parts.join('\r\n');
}

function formatUtcIcsTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}` +
    `${pad(date.getUTCMonth() + 1)}` +
    `${pad(date.getUTCDate())}T` +
    `${pad(date.getUTCHours())}` +
    `${pad(date.getUTCMinutes())}` +
    `${pad(date.getUTCSeconds())}Z`
  );
}

function resolveFirstSeanceDateStr(seance: Seance, edt?: EmploiDuTemps): string {
  const startBase = edt?.date_debut || SEMESTER_START_DATE;
  const endBase = edt?.date_fin || SEMESTER_END_DATE;
  const dayKey = (seance.jour_semaine ?? 'DIMANCHE').trim().toUpperCase();

  const generated = generateSemesterOccurrenceDates(startBase, endBase, dayKey);
  if (generated.length > 0) {
    return generated[0].replace(/-/g, '');
  }

  if (seance.date_seance && /^\d{4}-\d{2}-\d{2}/.test(seance.date_seance)) {
    return seance.date_seance.slice(0, 10).replace(/-/g, '');
  }

  const anchor = new Date(Date.UTC(2026, 8, 19)); // 2026-09-19 (Saturday)
  const targetWeekday = isWorkingDay(dayKey) ? DAY_TO_UTC_WEEKDAY[dayKey] : 0;
  const diff = (targetWeekday - anchor.getUTCDay() + 7) % 7;
  const target = new Date(anchor.getTime() + diff * 24 * 60 * 60 * 1000);
  return target.toISOString().slice(0, 10).replace(/-/g, '');
}

function resolveSeanceTimes(seance: Seance): { start: string; end: string } {
  const parsed = parseSlotToMinutes(seance.creneau_horaire ?? '');
  if (parsed) {
    return {
      start: `${parsed.startStr.replace(':', '')}00`,
      end: `${parsed.endStr.replace(':', '')}00`,
    };
  }
  const normalize = (t: string) => {
    const [h = '08', m = '00'] = t.split(':');
    return `${h.padStart(2, '0')}${m.padStart(2, '0')}00`;
  };
  return {
    start: normalize(seance.heure_debut ?? '08:00'),
    end: normalize(seance.heure_fin ?? '09:30'),
  };
}

function seanceCanonicalSignature(s: Seance): string {
  return [
    s.module_id,
    (s.type ?? 'CM').toUpperCase(),
    s.groupe_id ?? '',
    s.enseignant_id,
    (s.salle_code ?? '').trim().toUpperCase(),
    normalizeDay(s.jour_semaine ?? ''),
    normalizeSlotString(s.creneau_horaire ?? ''),
  ].join('|');
}

function computeEdtRevisionDiff(oldSeances: Seance[], newSeances: Seance[]) {
  const oldById = new Map(oldSeances.map((s) => [s.id, s]));
  const matchedOldIds = new Set<string>();
  const matchedNewIds = new Set<string>();

  const affectedTeacherIds = new Set<string>();
  const affectedSeancesForStudents: Seance[] = [];
  let added = 0;
  let removed = 0;
  let modified = 0;
  let unchanged = 0;

  for (const n of newSeances) {
    if (n.seance_origine_id && oldById.has(n.seance_origine_id)) {
      const o = oldById.get(n.seance_origine_id)!;
      matchedOldIds.add(o.id);
      matchedNewIds.add(n.id);
      if (seanceCanonicalSignature(o) === seanceCanonicalSignature(n)) {
        unchanged += 1;
      } else {
        modified += 1;
        if (o.enseignant_id) affectedTeacherIds.add(o.enseignant_id);
        if (n.enseignant_id) affectedTeacherIds.add(n.enseignant_id);
        affectedSeancesForStudents.push(o, n);
      }
    }
  }

  const remainingOld = oldSeances.filter((o) => !matchedOldIds.has(o.id));
  const remainingNew = newSeances.filter((n) => !matchedNewIds.has(n.id));

  const oldBySig = new Map<string, Seance[]>();
  for (const o of remainingOld) {
    const sig = seanceCanonicalSignature(o);
    const list = oldBySig.get(sig) ?? [];
    list.push(o);
    oldBySig.set(sig, list);
  }

  const consumedOldIds = new Set<string>();
  const trulyAdded: Seance[] = [];

  for (const n of remainingNew) {
    const sig = seanceCanonicalSignature(n);
    const queue = oldBySig.get(sig);
    if (queue && queue.length > 0) {
      const matched = queue.shift()!;
      consumedOldIds.add(matched.id);
      unchanged += 1;
    } else {
      trulyAdded.push(n);
    }
  }

  const trulyRemoved = remainingOld.filter((o) => !consumedOldIds.has(o.id));

  for (const o of trulyRemoved) {
    removed += 1;
    if (o.enseignant_id) affectedTeacherIds.add(o.enseignant_id);
    affectedSeancesForStudents.push(o);
  }
  for (const n of trulyAdded) {
    added += 1;
    if (n.enseignant_id) affectedTeacherIds.add(n.enseignant_id);
    affectedSeancesForStudents.push(n);
  }

  return {
    affectedTeacherIds,
    affectedSeancesForStudents,
    summary: { added, removed, modified, unchanged },
  };
}

function buildRevisionCode(baseCode: string, existingCodes: Set<string>): string {
  const stem = baseCode.replace(/-(?:REV-?\d+|V\d+)$/i, '').trim() || 'EDT';
  for (let ver = 2; ver <= 99; ver += 1) {
    const suffix = `-V${ver}`;
    const trimmedStem = stem.slice(0, 50 - suffix.length);
    const candidate = `${trimmedStem}${suffix}`;
    if (!existingCodes.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
  const fallbackSuffix = `-${Date.now().toString(36).slice(-5).toUpperCase()}`;
  return `${stem.slice(0, 50 - fallbackSuffix.length)}${fallbackSuffix}`;
}

/**
 * GET /api/edt
 * Lists emplois_du_temps strictly scoped to the user's RBAC permissions.
 */
router.get('/', authenticateJWT, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const departementId =
      typeof req.query.departement_id === 'string' && req.query.departement_id.trim()
        ? req.query.departement_id.trim()
        : undefined;
    const sectionId =
      typeof req.query.section_id === 'string' && req.query.section_id.trim()
        ? req.query.section_id.trim()
        : undefined;

    const ctx = await loadTimetableContext();
    const visibleEdts = filterVisibleEdts(ctx.edts, req.user!, ctx.departements, ctx.groupes).filter(
      (e) =>
        (!departementId || e.departement_id === departementId) &&
        (!sectionId || e.section_id === sectionId)
    );

    const visibleSeances = filterVisibleSeances(
      ctx.seances,
      ctx.edts,
      req.user!,
      ctx.groupes,
      ctx.departements
    );
    const deptMap = new Map(ctx.departements.map((d) => [d.id, d]));
    const countMap = new Map<string, number>();

    for (const s of visibleSeances) {
      if (s.statut === 'ANNULEE') continue;
      const edtId = getSeanceEdtId(s);
      if (edtId) {
        countMap.set(edtId, (countMap.get(edtId) ?? 0) + 1);
      }
    }

    const mapped = visibleEdts.map((edt) => {
      const dept = edt.departement_id ? deptMap.get(edt.departement_id) : undefined;
      const sec = edt.section_id ? ctx.maps.sections.get(edt.section_id) : undefined;
      return {
        ...edt,
        est_verrouille: isEdtLocked(edt),
        departement_nom: dept?.nom ?? null,
        departement_code: dept?.code ?? null,
        section_code: sec?.code ?? null,
        section_nom: sec?.nom ?? null,
        filiere: sec?.filiere ?? null,
        niveau: sec?.niveau ?? null,
        seances_count: countMap.get(edt.id) ?? 0,
      };
    });

    const enriched =
      req.user!.role === ROLES.A2_ENSEIGNANT
        ? mapped.filter((item) => item.seances_count > 0)
        : mapped;

    return res.json({
      emplois_du_temps: enriched,
      count: enriched.length,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/edt/meta
 * Returns sanitized timetable metadata without leaking student PII or emails.
 * N1 receives only their department's sections/groups/modules; students never receive student lists.
 */
router.get('/meta', authenticateJWT, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = req.user!;
    const ctx = await loadTimetableContext();

    const deptFilter =
      user.role === ROLES.N1_CHEF_DEPT && user.departement_id ? user.departement_id : null;

    const departements = deptFilter
      ? ctx.departements.filter((d) => d.id === deptFilter)
      : ctx.departements;

    const sections = deptFilter
      ? ctx.sections.filter((s) => s.departement_id === deptFilter)
      : ctx.sections;

    const groupes = deptFilter
      ? ctx.groupes.filter((g) => g.departement_id === deptFilter)
      : ctx.groupes;

    const modules = (deptFilter
      ? ctx.modules.filter((m) => m.departement_id === deptFilter)
      : ctx.modules
    ).map((m) => ({
      ...m,
      nom: m.nom ?? m.intitule ?? m.code,
      intitule: m.intitule ?? m.nom ?? m.code,
      has_cm: m.has_cm ?? true,
      has_td: m.has_td ?? true,
      has_tp: m.has_tp ?? false,
    }));

    const moduleIds = new Set(modules.map((m) => m.id));
    const module_enseignants = ctx.moduleEnseignants.filter((me) => moduleIds.has(me.module_id));

    const enseignants = ctx.utilisateurs
      .filter(
        (u) =>
          u.role === ROLES.A2_ENSEIGNANT &&
          (!deptFilter || u.departement_id === deptFilter)
      )
      .map((u) => ({
        id: u.id,
        nom_complet: u.nom_complet,
        departement_id: u.departement_id,
      }));

    const salles = ctx.salles.map((s) => ({
      ...s,
      statut_r13: s.statut_r13 ?? s.statut ?? 'DISPONIBLE',
    }));

    // Only staff/teachers receive student reference entries (never A1_ETUDIANT) and never emails
    const etudiants =
      user.role === ROLES.A1_ETUDIANT
        ? []
        : ctx.utilisateurs
            .filter(
              (u) =>
                u.role === ROLES.A1_ETUDIANT &&
                (!deptFilter || u.departement_id === deptFilter)
            )
            .slice(0, 200)
            .map((u) => ({
              id: u.id,
              nom_complet: u.nom_complet,
              matricule: u.matricule ?? null,
              departement_id: u.departement_id,
            }));

    return res.json({
      departements,
      sections,
      groupes,
      modules,
      module_enseignants,
      enseignants,
      salles,
      etudiants,
      workingDays: WORKING_DAYS,
      timeSlots: TIME_SLOTS,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/edt/stats
 * Governance KPIs for N1, N2, and N3 (published/draft EDTs, room utilization, scheduled hours, pending rattrapages).
 */
router.get(
  '/stats',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN, ROLES.N3_RECTORAT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = await loadTimetableContext();
      const visibleEdts = filterVisibleEdts(ctx.edts, req.user!, ctx.departements, ctx.groupes);
      const visibleEdtIds = new Set(visibleEdts.map((e) => e.id));

      const activeSeances = ctx.seances.filter((s) => {
        if (s.statut === 'ANNULEE') return false;
        const edtId = getSeanceEdtId(s);
        return Boolean(edtId && visibleEdtIds.has(edtId));
      });

      const publishedEdts = visibleEdts.filter((e) => e.statut === 'PUBLIE').length;
      const draftEdts = visibleEdts.filter((e) => e.statut === 'BROUILLON').length;
      const usedRooms = new Set(activeSeances.map((s) => s.salle_code.toUpperCase())).size;
      const totalAvailableRooms = ctx.salles.filter(
        (s) => (s.statut_r13 ?? s.statut ?? 'DISPONIBLE').toUpperCase() === 'DISPONIBLE'
      ).length;

      const totalScheduledMinutes = activeSeances.reduce((acc, s) => {
        const parsed = parseSlotToMinutes(s.creneau_horaire ?? '');
        return acc + (parsed ? parsed.end - parsed.start : 90);
      }, 0);

      let demandesList: Array<{ emploi_du_temps_id: string; statut: string }> =
        store.demandes_rattrapage;
      if (isSupabaseActive() && supabaseAdmin) {
        const { data, error } = await supabaseAdmin
          .from('demandes_rattrapage')
          .select('emploi_du_temps_id, statut')
          .eq('statut', 'EN_ATTENTE');
        if (!error && Array.isArray(data)) {
          demandesList = data as Array<{ emploi_du_temps_id: string; statut: string }>;
        }
      }

      const pendingRattrapages = demandesList.filter((d) => {
        if (d.statut !== 'EN_ATTENTE') return false;
        return visibleEdtIds.has(d.emploi_du_temps_id);
      }).length;

      return res.json({
        totalEdts: visibleEdts.length,
        publishedEdts,
        draftEdts,
        totalActiveSeances: activeSeances.length,
        weeklyScheduledHours: Number((totalScheduledMinutes / 60).toFixed(1)),
        usedRooms,
        totalAvailableRooms,
        roomUtilizationPct:
          totalAvailableRooms > 0
            ? Math.round((usedRooms / totalAvailableRooms) * 100)
            : 0,
        pendingRattrapages,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * PATCH /api/edt/rooms/:code/status
 * Updates a room's availability status (DISPONIBLE <-> MAINTENANCE).
 * Putting a room in MAINTENANCE immediately cancels affected active seances and notifies teachers & students.
 */
router.patch(
  '/rooms/:code/status',
  authenticateJWT,
  requireRole(ROLES.A3_ATS, ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN),
  async (req: Request<{ code: string }>, res: Response, next: NextFunction) => {
    try {
      const { code } = req.params;
      const body = (req.body ?? {}) as { statut?: unknown; motif?: unknown };
      const rawStatut =
        typeof body.statut === 'string' ? body.statut.trim().toUpperCase() : '';

      if (
        rawStatut !== 'DISPONIBLE' &&
        rawStatut !== 'MAINTENANCE' &&
        rawStatut !== 'INDISPONIBLE'
      ) {
        return res.status(400).json({
          error: "Le statut de la salle doit être 'DISPONIBLE', 'MAINTENANCE' ou 'INDISPONIBLE'.",
        });
      }

      const motif =
        typeof body.motif === 'string' && body.motif.trim() ? body.motif.trim() : null;

      const result = await updateRoomStatusAndHandleMaintenance({
        code,
        nextStatus: rawStatut as SalleStatut,
        actorId: req.user?.id ?? null,
        motif,
      });

      if (!result.ok) {
        return res.status(result.status).json({ error: result.error });
      }

      return res.json({
        room: result.room,
        disabledSeancesCount: result.disabledSeancesCount,
        disabledSeanceIds: result.disabledSeanceIds,
        notifiedTeachersCount: result.notifiedTeachersCount,
        notifiedStudentsCount: result.notifiedStudentsCount,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /api/edt/:id/timeline
 * Returns W1 4-step timestamped workflow timeline for an EDT.
 */
router.get(
  '/:id/timeline',
  authenticateJWT,
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const ctx = await loadTimetableContext();
      const edt = ctx.maps.edts.get(id);
      if (!edt) {
        return res.status(404).json({ error: `Emploi du temps '${id}' introuvable` });
      }

      if (!canUserAccessEdt(edt, req.user!, ctx.departements, ctx.groupes)) {
        return res.status(403).json({ error: 'Accès refusé à cet emploi du temps' });
      }

      const edtSeances = ctx.seances.filter(
        (s) => getSeanceEdtId(s) === id && s.statut !== 'ANNULEE'
      );
      const hasUnverifiedR13 = edtSeances.some((s) => s.r13_verifie === false);
      const published = edt.statut === 'PUBLIE';

      let logs: AuditLog[] = store.audit_logs.filter(
        (a) => a.entite_type === 'EMPLOI_DU_TEMPS' && a.entite_id === id
      );
      if (isSupabaseActive() && supabaseAdmin) {
        const { data } = await supabaseAdmin
          .from('audit_logs')
          .select('*')
          .eq('entite_type', 'EMPLOI_DU_TEMPS')
          .eq('entite_id', id);
        if (Array.isArray(data) && data.length > 0) {
          logs = data as AuditLog[];
        }
      }

      const publishLog = logs.find((l) => l.action === 'PUBLISH_EDT');
      const creatorName = edt.cree_par
        ? ctx.maps.utilisateurs.get(edt.cree_par)?.nom_complet ?? null
        : null;
      const publisherId = edt.publie_par ?? publishLog?.acteur_id ?? null;
      const publisherName = publisherId
        ? ctx.maps.utilisateurs.get(publisherId)?.nom_complet ?? null
        : null;

      const fallbackPubDate = edt.date_publication ?? publishLog?.created_at ?? null;
      const steps = [
        {
          step: 'SAISIE_N1',
          label: 'Saisie des séances (N1)',
          status: edtSeances.length > 0 ? 'completed' : 'current',
          date: edt.created_at ?? edtSeances[0]?.created_at ?? fallbackPubDate,
          actor: creatorName,
        },
        {
          step: 'VERIFICATION_CONFLITS_R13',
          label: 'Contrôle conflits & salles R13',
          status:
            edtSeances.length === 0
              ? 'pending'
              : hasUnverifiedR13
                ? 'warning'
                : 'completed',
          date:
            edtSeances[edtSeances.length - 1]?.updated_at ??
            edt.updated_at ??
            fallbackPubDate ??
            edt.created_at ??
            null,
          actor: creatorName,
        },
        {
          step: 'PUBLICATION_VERROUILLAGE',
          label: 'Validation & verrouillage (N1)',
          status: published ? 'completed' : edtSeances.length > 0 && !hasUnverifiedR13 ? 'current' : 'pending',
          date: edt.date_publication ?? publishLog?.created_at ?? null,
          actor: publisherName,
        },
        {
          step: 'NOTIFICATION_CONCERNES',
          label: 'Notification enseignants & étudiants',
          status: published ? 'completed' : 'pending',
          date: edt.date_publication ?? publishLog?.created_at ?? null,
          actor: publisherName,
        },
      ];

      return res.json({ edt_id: id, statut: edt.statut, steps });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/edt
 * Creates a new Section EmploiDuTemps in BROUILLON state (N1_CHEF_DEPT of that department only).
 */
router.post(
  '/',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = (req.body ?? {}) as {
        code?: unknown;
        semestre?: unknown;
        section_id?: unknown;
        periode?: unknown;
        annee_universitaire?: unknown;
        date_debut?: unknown;
        date_fin?: unknown;
      };

      const code = typeof body.code === 'string' ? body.code.trim() : '';
      const semestre = typeof body.semestre === 'string' ? body.semestre.trim() : '';
      const section_id = typeof body.section_id === 'string' ? body.section_id.trim() : '';
      const periode =
        typeof body.periode === 'string' && body.periode.trim()
          ? body.periode.trim().toUpperCase()
          : 'AUTOMNE';
      const annee_universitaire =
        typeof body.annee_universitaire === 'string' && body.annee_universitaire.trim()
          ? body.annee_universitaire.trim()
          : ANNEE_UNIVERSITAIRE;
      const date_debut =
        typeof body.date_debut === 'string' && body.date_debut.trim()
          ? body.date_debut.trim()
          : SEMESTER_START_DATE;
      const date_fin =
        typeof body.date_fin === 'string' && body.date_fin.trim()
          ? body.date_fin.trim()
          : SEMESTER_END_DATE;

      if (!code || !semestre || !section_id) {
        return res.status(400).json({
          error: 'Champs requis manquants : code, semestre et section_id sont obligatoires',
        });
      }

      const ctx = await loadTimetableContext();
      const section = ctx.maps.sections.get(section_id);
      if (!section) {
        return res.status(404).json({ error: `Section '${section_id}' introuvable` });
      }

      if (req.user?.departement_id && section.departement_id !== req.user.departement_id) {
        return res.status(403).json({
          error: 'Accès refusé : cette section appartient à un autre département',
        });
      }

      const existingForSectionSemester = ctx.edts.find(
        (e) =>
          e.statut !== 'ARCHIVE' &&
          e.section_id === section_id &&
          (e.semestre ?? '').trim().toLowerCase() === semestre.toLowerCase() &&
          (e.annee_universitaire ?? ANNEE_UNIVERSITAIRE).trim() === annee_universitaire
      );

      if (existingForSectionSemester) {
        return res.status(409).json({
          error:
            existingForSectionSemester.statut === 'PUBLIE'
              ? `Cette section possède déjà un emploi du temps publié pour ${semestre} (${existingForSectionSemester.code}). Utilisez « Modifier en brouillon » pour préparer une mise à jour.`
              : `Cette section possède déjà un brouillon pour ${semestre} (${existingForSectionSemester.code}). Modifiez-le ou supprimez-le.`,
          reasonCode: 'EDT_ALREADY_EXISTS',
          existingEdtId: existingForSectionSemester.id,
          existingStatut: existingForSectionSemester.statut,
        });
      }

      const departement_id = req.user?.departement_id ?? section.departement_id;
      const now = new Date().toISOString();
      const newId = crypto.randomUUID();
      let created: EmploiDuTemps | null = null;

      if (isSupabaseActive() && supabaseAdmin) {
        const { data, error } = await supabaseAdmin
          .from('emplois_du_temps')
          .insert({
            id: newId,
            code,
            semestre,
            periode,
            annee_universitaire,
            departement_id,
            section_id,
            cree_par: req.user?.id ?? null,
            replaces_edt_id: null,
            statut: 'BROUILLON',
            date_debut,
            date_fin,
            date_publication: null,
          })
          .select('*')
          .single();

        if (error) {
          if (error.code === '23505') {
            const text = `${error.message ?? ''} ${error.details ?? ''}`;
            if (text.includes('uq_edt_section_semestre')) {
              return res.status(409).json({
                error: `Cette section possède déjà un emploi du temps pour ${semestre}.`,
                reasonCode: 'EDT_ALREADY_EXISTS',
              });
            }
            return res.status(409).json({
              error: `Un emploi du temps avec le code '${code}' existe déjà`,
            });
          }
          return res.status(500).json({ error: error.message });
        }
        created = { ...(data as EmploiDuTemps), est_verrouille: false };
      } else {
        const duplicate = store.emplois_du_temps.some(
          (e) => (e.code ?? '').toLowerCase() === code.toLowerCase()
        );
        if (duplicate) {
          return res.status(409).json({
            error: `Un emploi du temps avec le code '${code}' existe déjà`,
          });
        }

        created = {
          id: newId,
          code,
          semestre,
          periode,
          annee_universitaire,
          departement_id,
          section_id,
          cree_par: req.user?.id ?? null,
          publie_par: null,
          replaces_edt_id: null,
          statut: 'BROUILLON',
          est_verrouille: false,
          date_debut,
          date_fin,
          date_publication: null,
          created_at: now,
          updated_at: now,
        };
        store.emplois_du_temps.push(created);
      }

      await logAudit({
        entiteType: 'EMPLOI_DU_TEMPS',
        entiteId: created.id,
        action: 'CREATE_EDT',
        acteurId: req.user?.id ?? null,
        details: { code, semestre, departement_id, section_id, annee_universitaire },
      });

      return res.status(201).json({ edt: created });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * DELETE /api/edt/:id
 * Deletes a BROUILLON EmploiDuTemps and its draft seances (N1_CHEF_DEPT of that department only).
 */
router.delete(
  '/:id',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const ctx = await loadTimetableContext();
      const edt = ctx.maps.edts.get(id);

      if (!edt) {
        return res.status(404).json({ error: `Emploi du temps '${id}' introuvable` });
      }

      const ownership = assertN1OwnsEdt(edt, req.user!);
      if (!ownership.ok) {
        return res.status(ownership.status).json({ error: ownership.error });
      }

      if (edt.statut !== 'BROUILLON' || isEdtLocked(edt)) {
        return res.status(409).json({
          error:
            'Impossible de supprimer un emploi du temps publié ou archivé : seuls les brouillons peuvent être supprimés.',
          reasonCode: 'EDT_NOT_DRAFT',
        });
      }

      if (isSupabaseActive() && supabaseAdmin) {
        const { error } = await supabaseAdmin.from('emplois_du_temps').delete().eq('id', id);
        if (error) {
          return res.status(500).json({ error: error.message });
        }
      } else {
        const seanceIds = new Set(
          store.seances.filter((s) => getSeanceEdtId(s) === id).map((s) => s.id)
        );
        store.seance_occurrences = store.seance_occurrences.filter(
          (o) => !seanceIds.has(o.seance_id)
        );
        store.demandes_rattrapage = store.demandes_rattrapage.filter(
          (d) => d.emploi_du_temps_id !== id && !seanceIds.has(d.seance_origine_id)
        );
        store.seances = store.seances.filter((s) => getSeanceEdtId(s) !== id);
        store.emplois_du_temps = store.emplois_du_temps.filter((e) => e.id !== id);
      }

      await logAudit({
        entiteType: 'EMPLOI_DU_TEMPS',
        entiteId: id,
        action: 'DELETE_EDT',
        acteurId: req.user?.id ?? null,
        details: {
          code: edt.code ?? null,
          semestre: edt.semestre ?? null,
          section_id: edt.section_id ?? null,
          replaces_edt_id: edt.replaces_edt_id ?? null,
        },
      });

      return res.json({
        deleted: true,
        id,
        restoredEdtId: edt.replaces_edt_id ?? null,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/edt/:id/revise
 * Clones a PUBLIE EmploiDuTemps into a BROUILLON revision draft (or returns the existing draft).
 * The original published schedule remains live for students & teachers until the revision is published.
 */
router.post(
  '/:id/revise',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const ctx = await loadTimetableContext();
      const edt = ctx.maps.edts.get(id);

      if (!edt) {
        return res.status(404).json({ error: `Emploi du temps '${id}' introuvable` });
      }

      const ownership = assertN1OwnsEdt(edt, req.user!);
      if (!ownership.ok) {
        return res.status(ownership.status).json({ error: ownership.error });
      }

      if (edt.statut !== 'PUBLIE') {
        return res.status(409).json({
          error: 'Seul un emploi du temps publié peut être ouvert en brouillon de mise à jour.',
          reasonCode: 'EDT_NOT_PUBLISHED',
        });
      }

      const sourceSeances = ctx.seances.filter(
        (s) => getSeanceEdtId(s) === id && s.statut !== 'ANNULEE' && !s.archivee
      );

      const existingDraft = ctx.edts.find(
        (e) =>
          e.statut === 'BROUILLON' &&
          (e.replaces_edt_id === id ||
            (Boolean(edt.section_id) &&
              e.section_id === edt.section_id &&
              (e.semestre ?? '').trim().toLowerCase() === (edt.semestre ?? '').trim().toLowerCase() &&
              (e.annee_universitaire ?? ANNEE_UNIVERSITAIRE) ===
                (edt.annee_universitaire ?? ANNEE_UNIVERSITAIRE)))
      );

      if (existingDraft) {
        let draftSeancesCount = ctx.seances.filter(
          (s) => getSeanceEdtId(s) === existingDraft.id && s.statut !== 'ANNULEE'
        ).length;

        // If an empty draft existed for this section/semester, populate it with copies of the published seances
        if (draftSeancesCount === 0 && sourceSeances.length > 0) {
          const nowPop = new Date().toISOString();
          const populated: Seance[] = sourceSeances.map((orig) => ({
            id: crypto.randomUUID(),
            emploi_id: existingDraft.id,
            emploi_du_temps_id: existingDraft.id,
            section_id: orig.section_id || edt.section_id || '',
            module_id: orig.module_id,
            groupe_id: orig.groupe_id,
            enseignant_id: orig.enseignant_id,
            salle_code: orig.salle_code,
            type: orig.type ?? 'CM',
            jour_semaine: orig.jour_semaine,
            creneau_horaire: orig.creneau_horaire,
            heure_debut: orig.heure_debut,
            heure_fin: orig.heure_fin,
            date_seance: orig.date_seance,
            statut: 'BROUILLON',
            r13_verifie: orig.r13_verifie ?? true,
            qr_actif: false,
            archivee: false,
            motif_annulation: null,
            seance_origine_id: orig.id,
            created_at: nowPop,
            updated_at: nowPop,
          }));

          if (isSupabaseActive() && supabaseAdmin) {
            await supabaseAdmin
              .from('emplois_du_temps')
              .update({ replaces_edt_id: id })
              .eq('id', existingDraft.id);
            await supabaseAdmin.from('seances').insert(
              populated.map((s) => ({
                id: s.id,
                emploi_du_temps_id: s.emploi_du_temps_id,
                section_id: s.section_id,
                module_id: s.module_id,
                groupe_id: s.groupe_id,
                enseignant_id: s.enseignant_id,
                salle_code: s.salle_code,
                type: s.type,
                statut: 'BROUILLON',
                jour_semaine: s.jour_semaine,
                creneau_horaire: s.creneau_horaire,
                heure_debut: s.heure_debut,
                heure_fin: s.heure_fin,
                date_seance: s.date_seance,
                r13_verifie: s.r13_verifie,
                qr_actif: false,
                archivee: false,
                seance_origine_id: s.seance_origine_id,
              }))
            );
          } else {
            const memDraft = store.emplois_du_temps.find((e) => e.id === existingDraft.id);
            if (memDraft) memDraft.replaces_edt_id = id;
            store.seances.push(...populated);
          }
          existingDraft.replaces_edt_id = id;
          draftSeancesCount = populated.length;
        }

        return res.json({
          edt: { ...existingDraft, est_verrouille: false, seances_count: draftSeancesCount },
          alreadyExisted: true,
          clonedSeancesCount: draftSeancesCount,
        });
      }

      const existingCodes = new Set(ctx.edts.map((e) => (e.code ?? '').toLowerCase()));
      const newCode = buildRevisionCode(edt.code ?? `EDT-${id.slice(0, 6)}`, existingCodes);
      const now = new Date().toISOString();
      const newEdtId = crypto.randomUUID();

      let createdEdt: EmploiDuTemps | null = null;
      const clonedSeances: Seance[] = sourceSeances.map((orig) => ({
        id: crypto.randomUUID(),
        emploi_id: newEdtId,
        emploi_du_temps_id: newEdtId,
        section_id: orig.section_id || edt.section_id || '',
        module_id: orig.module_id,
        groupe_id: orig.groupe_id,
        enseignant_id: orig.enseignant_id,
        salle_code: orig.salle_code,
        type: orig.type ?? 'CM',
        jour_semaine: orig.jour_semaine,
        creneau_horaire: orig.creneau_horaire,
        heure_debut: orig.heure_debut,
        heure_fin: orig.heure_fin,
        date_seance: orig.date_seance,
        statut: 'BROUILLON',
        r13_verifie: orig.r13_verifie ?? true,
        qr_actif: false,
        archivee: false,
        motif_annulation: null,
        seance_origine_id: orig.id,
        created_at: now,
        updated_at: now,
      }));

      if (isSupabaseActive() && supabaseAdmin) {
        const { data: edtData, error: edtErr } = await supabaseAdmin
          .from('emplois_du_temps')
          .insert({
            id: newEdtId,
            code: newCode,
            semestre: edt.semestre ?? 'S5',
            periode: edt.periode ?? 'AUTOMNE',
            annee_universitaire: edt.annee_universitaire ?? ANNEE_UNIVERSITAIRE,
            departement_id: edt.departement_id,
            section_id: edt.section_id,
            cree_par: req.user?.id ?? null,
            replaces_edt_id: id,
            statut: 'BROUILLON',
            date_debut: edt.date_debut ?? SEMESTER_START_DATE,
            date_fin: edt.date_fin ?? SEMESTER_END_DATE,
            date_publication: null,
          })
          .select('*')
          .single();

        if (edtErr || !edtData) {
          return res.status(500).json({ error: edtErr?.message ?? 'Erreur création brouillon' });
        }

        if (clonedSeances.length > 0) {
          const { error: seanceErr } = await supabaseAdmin.from('seances').insert(
            clonedSeances.map((s) => ({
              id: s.id,
              emploi_du_temps_id: s.emploi_du_temps_id,
              section_id: s.section_id,
              module_id: s.module_id,
              groupe_id: s.groupe_id,
              enseignant_id: s.enseignant_id,
              salle_code: s.salle_code,
              type: s.type,
              statut: 'BROUILLON',
              jour_semaine: s.jour_semaine,
              creneau_horaire: s.creneau_horaire,
              heure_debut: s.heure_debut,
              heure_fin: s.heure_fin,
              date_seance: s.date_seance,
              r13_verifie: s.r13_verifie,
              qr_actif: false,
              archivee: false,
              seance_origine_id: s.seance_origine_id,
            }))
          );
          if (seanceErr) {
            await supabaseAdmin.from('emplois_du_temps').delete().eq('id', newEdtId);
            return res.status(500).json({ error: seanceErr.message });
          }
        }

        createdEdt = { ...(edtData as EmploiDuTemps), est_verrouille: false };
      } else {
        createdEdt = {
          id: newEdtId,
          code: newCode,
          semestre: edt.semestre ?? 'S5',
          periode: edt.periode ?? 'AUTOMNE',
          annee_universitaire: edt.annee_universitaire ?? ANNEE_UNIVERSITAIRE,
          departement_id: edt.departement_id,
          section_id: edt.section_id,
          cree_par: req.user?.id ?? null,
          publie_par: null,
          replaces_edt_id: id,
          statut: 'BROUILLON',
          est_verrouille: false,
          date_debut: edt.date_debut ?? SEMESTER_START_DATE,
          date_fin: edt.date_fin ?? SEMESTER_END_DATE,
          date_publication: null,
          created_at: now,
          updated_at: now,
        };
        store.emplois_du_temps.push(createdEdt);
        store.seances.push(...clonedSeances);
      }

      await logAudit({
        entiteType: 'EMPLOI_DU_TEMPS',
        entiteId: newEdtId,
        action: 'REVISE_EDT',
        acteurId: req.user?.id ?? null,
        details: {
          sourceEdtId: id,
          code: newCode,
          clonedSeancesCount: clonedSeances.length,
        },
      });

      return res.status(201).json({
        edt: {
          ...createdEdt,
          est_verrouille: false,
          seances_count: clonedSeances.length,
        },
        alreadyExisted: false,
        clonedSeancesCount: clonedSeances.length,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * PATCH /api/edt/:id/publish
 * Locks and publishes an EDT (N1 of that department only).
 * Verifies non-empty, re-checks any R13-unverified seances, generates semester occurrences,
 * and notifies ONLY the concerned students and teachers.
 */
router.patch(
  '/:id/publish',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const ctx = await loadTimetableContext();
      const edt = ctx.maps.edts.get(id);

      if (!edt) {
        return res.status(404).json({ error: `Emploi du temps '${id}' introuvable` });
      }

      const ownership = assertN1OwnsEdt(edt, req.user!);
      if (!ownership.ok) {
        return res.status(ownership.status).json({ error: ownership.error });
      }

      const activeSeances = ctx.seances.filter(
        (s) => getSeanceEdtId(s) === id && s.statut !== 'ANNULEE' && !s.archivee
      );

      if (activeSeances.length === 0) {
        return res.status(400).json({
          error: 'Impossible de publier un emploi du temps vide : ajoutez au moins une séance.',
        });
      }

      // Re-verify conflicts against other active EDTs (excluding the previous version being replaced)
      for (const s of activeSeances) {
        const conflicts = detectConflicts(
          ctx.seances,
          {
            emploi_du_temps_id: id,
            section_id: s.section_id || edt.section_id || '',
            module_id: s.module_id,
            type: (s.type ?? 'CM') as 'CM' | 'TD' | 'TP',
            groupe_id: s.groupe_id,
            enseignant_id: s.enseignant_id,
            salle_code: s.salle_code,
            jour_semaine: s.jour_semaine ?? 'DIMANCHE',
            creneau_horaire: s.creneau_horaire ?? '08:00-09:30',
          },
          ctx.maps,
          s.id
        );
        if (conflicts.length > 0) {
          const primary = conflicts[0];
          return res.status(409).json({
            error: primary.message,
            resource: primary.resource,
            reasonCode: primary.reasonCode,
            message: primary.message,
            conflicts,
          });
        }
      }

      // Re-verify any seances created during Mode Dégradé (r13_verifie === false)
      const unverified = activeSeances.filter((s) => s.r13_verifie === false);
      const verifiedNowIds: string[] = [];
      for (const s of unverified) {
        const r13 = await checkRoomAvailability(s.salle_code, s.jour_semaine, s.creneau_horaire);
        if (r13.status !== 'AVAILABLE') {
          return res.status(409).json({
            error: `Publication bloquée : la salle ${s.salle_code} (${s.jour_semaine} ${s.creneau_horaire}) n'est pas validée par R13 (${r13.reason ?? r13.status}).`,
            resource: 'SALLE',
            message: `Publication bloquée : ${s.salle_code} non validée par R13.`,
          });
        }
        verifiedNowIds.push(s.id);
      }

      const now = new Date().toISOString();
      const todayIso = now.slice(0, 10);

      // Detect if this publish replaces an existing PUBLIE EDT for the same section/semester
      const candidatePrevious = edt.replaces_edt_id
        ? ctx.maps.edts.get(edt.replaces_edt_id)
        : ctx.edts.find(
            (e) =>
              e.id !== id &&
              e.statut === 'PUBLIE' &&
              Boolean(edt.section_id) &&
              e.section_id === edt.section_id &&
              (e.semestre ?? '').trim().toLowerCase() === (edt.semestre ?? '').trim().toLowerCase() &&
              (e.annee_universitaire ?? ANNEE_UNIVERSITAIRE) ===
                (edt.annee_universitaire ?? ANNEE_UNIVERSITAIRE)
          );
      const previousEdt =
        candidatePrevious && candidatePrevious.statut === 'PUBLIE' ? candidatePrevious : undefined;

      const oldActiveSeances = previousEdt
        ? ctx.seances.filter(
            (s) =>
              getSeanceEdtId(s) === previousEdt.id &&
              s.statut !== 'ANNULEE' &&
              !s.archivee
          )
        : [];
      const revisionDiff = previousEdt
        ? computeEdtRevisionDiff(oldActiveSeances, activeSeances)
        : null;

      let updatedEdt: EmploiDuTemps | null = null;
      let publishedSeancesCount = 0;

      if (isSupabaseActive() && supabaseAdmin) {
        if (previousEdt) {
          const prevSeanceIds = ctx.seances
            .filter((s) => getSeanceEdtId(s) === previousEdt.id)
            .map((s) => s.id);

          if (prevSeanceIds.length > 0) {
            await supabaseAdmin
              .from('seance_occurrences')
              .update({ statut: 'ANNULEE' })
              .in('seance_id', prevSeanceIds)
              .eq('statut', 'PLANIFIEE')
              .gte('date_seance', todayIso);

            await supabaseAdmin
              .from('seances')
              .update({ archivee: true, qr_actif: false })
              .eq('emploi_du_temps_id', previousEdt.id);
          }

          await supabaseAdmin
            .from('emplois_du_temps')
            .update({ statut: 'ARCHIVE' })
            .eq('id', previousEdt.id);
        }

        if (verifiedNowIds.length > 0) {
          await supabaseAdmin
            .from('seances')
            .update({ r13_verifie: true })
            .in('id', verifiedNowIds);
        }

        const { data: edtData, error: edtError } = await supabaseAdmin
          .from('emplois_du_temps')
          .update({
            statut: 'PUBLIE',
            publie_par: req.user?.id ?? null,
            date_publication: now,
          })
          .eq('id', id)
          .select('*')
          .single();

        if (edtError || !edtData) {
          return res.status(500).json({ error: edtError?.message ?? 'Erreur publication EDT' });
        }

        updatedEdt = { ...(edtData as EmploiDuTemps), est_verrouille: true };

        const { data: seanceData, error: seanceError } = await supabaseAdmin
          .from('seances')
          .update({ statut: 'PUBLIEE' })
          .eq('emploi_du_temps_id', id)
          .eq('statut', 'BROUILLON')
          .select('id');

        if (!seanceError && Array.isArray(seanceData)) {
          publishedSeancesCount = seanceData.length;
        }
      } else {
        if (previousEdt) {
          const memPrev = store.emplois_du_temps.find((e) => e.id === previousEdt.id);
          if (memPrev) {
            memPrev.statut = 'ARCHIVE';
            memPrev.est_verrouille = false;
            memPrev.updated_at = now;
          }
          const prevSeanceIds = new Set<string>();
          for (const s of store.seances) {
            if (getSeanceEdtId(s) === previousEdt.id) {
              s.archivee = true;
              s.qr_actif = false;
              s.updated_at = now;
              prevSeanceIds.add(s.id);
            }
          }
          for (const occ of store.seance_occurrences) {
            if (
              prevSeanceIds.has(occ.seance_id) &&
              occ.statut === 'PLANIFIEE' &&
              occ.date_seance >= todayIso
            ) {
              occ.statut = 'ANNULEE';
            }
          }
        }

        const memEdt = store.emplois_du_temps.find((e) => e.id === id);
        if (!memEdt) {
          return res.status(404).json({ error: `Emploi du temps '${id}' introuvable` });
        }

        memEdt.statut = 'PUBLIE';
        memEdt.est_verrouille = true;
        memEdt.publie_par = req.user?.id ?? null;
        memEdt.date_publication = now;
        memEdt.updated_at = now;
        updatedEdt = memEdt;

        for (const seance of store.seances) {
          if (getSeanceEdtId(seance) === id && seance.statut !== 'ANNULEE') {
            if (verifiedNowIds.includes(seance.id)) {
              seance.r13_verifie = true;
            }
            if (seance.statut === 'BROUILLON') {
              seance.statut = 'PUBLIEE';
              seance.updated_at = now;
              publishedSeancesCount += 1;
            }
          }
        }
      }

      // Generate semester occurrences for all active seances of this EDT
      const dateDebut = updatedEdt.date_debut || SEMESTER_START_DATE;
      const dateFin = updatedEdt.date_fin || SEMESTER_END_DATE;
      const occStartDate =
        previousEdt && todayIso > dateDebut && todayIso <= dateFin ? todayIso : dateDebut;
      const occurrencesToInsert: SeanceOccurrence[] = [];

      for (const seance of activeSeances) {
        const dates = generateSemesterOccurrenceDates(
          occStartDate,
          dateFin,
          seance.jour_semaine ?? 'DIMANCHE'
        );
        for (const dateStr of dates) {
          occurrencesToInsert.push({
            id: crypto.randomUUID(),
            seance_id: seance.id,
            date_seance: dateStr,
            jour_semaine: seance.jour_semaine ?? 'DIMANCHE',
            creneau_horaire: seance.creneau_horaire ?? '08:00-09:30',
            heure_debut: seance.heure_debut,
            heure_fin: seance.heure_fin,
            salle_code: seance.salle_code,
            enseignant_id: seance.enseignant_id,
            statut: 'PLANIFIEE',
          });
        }
      }

      if (occurrencesToInsert.length > 0) {
        if (isSupabaseActive() && supabaseAdmin) {
          await supabaseAdmin
            .from('seance_occurrences')
            .upsert(occurrencesToInsert, { onConflict: 'seance_id,date_seance' });
        } else {
          const existingKeys = new Set(
            store.seance_occurrences.map((o) => `${o.seance_id}|${o.date_seance}`)
          );
          for (const occ of occurrencesToInsert) {
            if (!existingKeys.has(`${occ.seance_id}|${occ.date_seance}`)) {
              store.seance_occurrences.push(occ);
            }
          }
        }
      }

      await logAudit({
        entiteType: 'EMPLOI_DU_TEMPS',
        entiteId: id,
        action: previousEdt ? 'PUBLISH_EDT_UPDATE' : 'PUBLISH_EDT',
        acteurId: req.user?.id ?? null,
        details: {
          code: updatedEdt.code ?? null,
          publishedSeancesCount,
          occurrencesGenerated: occurrencesToInsert.length,
          date_publication: now,
          previousEdtId: previousEdt?.id ?? null,
          diffSummary: revisionDiff?.summary ?? null,
        },
      });

      // Notify concerned teachers & students:
      // - For updates: ONLY teachers whose sessions were added/modified/removed + affected students
      // - For initial publish: all teachers & students in activeSeances
      const notifiedTeacherIds = new Set<string>();
      const notifiedStudentIds = new Set<string>();

      if (previousEdt && revisionDiff) {
        for (const tid of revisionDiff.affectedTeacherIds) {
          notifiedTeacherIds.add(tid);
        }
        for (const s of revisionDiff.affectedSeancesForStudents) {
          const students = await getSeanceRecipientStudentIds(s, ctx.groupes);
          for (const sid of students) notifiedStudentIds.add(sid);
        }
      } else {
        for (const s of activeSeances) {
          if (s.enseignant_id) notifiedTeacherIds.add(s.enseignant_id);
          const students = await getSeanceRecipientStudentIds(s, ctx.groupes);
          for (const sid of students) notifiedStudentIds.add(sid);
        }
      }

      const recipientIds = new Set<string>([...notifiedTeacherIds, ...notifiedStudentIds]);

      if (recipientIds.size > 0) {
        const isUpdate = Boolean(previousEdt);
        const notificationsToCreate: Notification[] = Array.from(recipientIds).map((destId) => {
          const isTeacherRecipient = notifiedTeacherIds.has(destId);
          return {
            id: crypto.randomUUID(),
            destinataire_id: destId,
            titre: isUpdate
              ? isTeacherRecipient
                ? 'Mise à jour de vos séances'
                : 'Emploi du temps mis à jour'
              : 'Emploi du temps publié',
            message: isUpdate
              ? isTeacherRecipient
                ? `L'emploi du temps ${updatedEdt?.code ?? id} (${updatedEdt?.semestre ?? ''}) a été mis à jour : certaines de vos séances ont été modifiées.`
                : `L'emploi du temps ${updatedEdt?.code ?? id} (${updatedEdt?.semestre ?? ''}) a été mis à jour. Consultez votre nouveau planning.`
              : `L'emploi du temps ${updatedEdt?.code ?? id} (${updatedEdt?.semestre ?? ''}) a été publié et verrouillé.`,
            type: isUpdate ? 'EDT_MIS_A_JOUR' : 'EDT_PUBLIE',
            severite: 'INFO',
            lu: false,
            lue: false,
            lien_action: '/portal?tab=timetable',
            metadata: {
              edt_id: id,
              previous_edt_id: previousEdt?.id ?? null,
              code: updatedEdt?.code ?? null,
              publishedSeancesCount,
              isUpdate,
            },
            lue_a: null,
            created_at: now,
          };
        });

        if (isSupabaseActive() && supabaseAdmin) {
          await supabaseAdmin.from('notifications').insert(
            notificationsToCreate.map((n) => ({
              id: n.id,
              destinataire_id: n.destinataire_id,
              titre: n.titre,
              message: n.message,
              type: n.type,
              severite: 'INFO',
              lue: false,
              lien_action: n.lien_action,
              metadata: n.metadata ?? {},
              created_at: n.created_at,
            }))
          );
        } else {
          store.notifications.push(...notificationsToCreate);
        }
      }

      return res.json({
        edt: updatedEdt,
        publishedSeancesCount,
        occurrencesGenerated: occurrencesToInsert.length,
        notifiedRecipients: recipientIds.size,
        notifiedTeachersCount: notifiedTeacherIds.size,
        notifiedStudentsCount: notifiedStudentIds.size,
        isUpdate: Boolean(previousEdt),
        archivedEdtId: previousEdt?.id ?? null,
        diffSummary: revisionDiff?.summary ?? null,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * PATCH /api/edt/:id/unlock
 * Exceptional unlock restricted to N2_DOYEN with mandatory motif.
 */
router.patch(
  '/:id/unlock',
  authenticateJWT,
  requireRole(ROLES.N2_DOYEN),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const body = (req.body ?? {}) as { motif?: unknown };
      const motif = typeof body.motif === 'string' ? body.motif.trim() : '';

      if (!motif || motif.length < 5) {
        return res.status(400).json({
          error:
            'Un motif justificatif (min. 5 caractères) est obligatoire pour déverrouiller un emploi du temps publié.',
        });
      }

      const ctx = await loadTimetableContext();
      const edt = ctx.maps.edts.get(id);

      if (!edt) {
        return res.status(404).json({ error: `Emploi du temps '${id}' introuvable` });
      }

      const ownership = assertN2OwnsEdt(edt, req.user!, ctx.departements);
      if (!ownership.ok) {
        return res.status(ownership.status).json({ error: ownership.error });
      }

      const now = new Date().toISOString();
      let updatedEdt: EmploiDuTemps | null = null;

      if (isSupabaseActive() && supabaseAdmin) {
        const { data, error } = await supabaseAdmin
          .from('emplois_du_temps')
          .update({ statut: 'BROUILLON' })
          .eq('id', id)
          .select('*')
          .single();

        if (error || !data) {
          return res.status(500).json({ error: error?.message ?? 'Erreur déverrouillage EDT' });
        }

        await supabaseAdmin
          .from('seances')
          .update({ statut: 'BROUILLON' })
          .eq('emploi_du_temps_id', id)
          .eq('statut', 'PUBLIEE');

        updatedEdt = { ...(data as EmploiDuTemps), est_verrouille: false };
      } else {
        const memEdt = store.emplois_du_temps.find((e) => e.id === id);
        if (!memEdt) {
          return res.status(404).json({ error: `Emploi du temps '${id}' introuvable` });
        }
        memEdt.statut = 'BROUILLON';
        memEdt.est_verrouille = false;
        memEdt.updated_at = now;
        for (const s of store.seances) {
          if (getSeanceEdtId(s) === id && s.statut === 'PUBLIEE') {
            s.statut = 'BROUILLON';
            s.updated_at = now;
          }
        }
        updatedEdt = memEdt;
      }

      await logAudit({
        entiteType: 'EMPLOI_DU_TEMPS',
        entiteId: id,
        action: 'UNLOCK_EDT',
        acteurId: req.user?.id ?? null,
        details: {
          code: updatedEdt.code ?? null,
          motif,
          unlockedByRole: req.user?.role ?? null,
        },
      });

      // Notify department N1 Chef(s)
      const deptChefs = ctx.utilisateurs.filter(
        (u) =>
          u.role === ROLES.N1_CHEF_DEPT &&
          (!edt.departement_id || u.departement_id === edt.departement_id)
      );
      for (const chef of deptChefs) {
        const notif: Notification = {
          id: crypto.randomUUID(),
          destinataire_id: chef.id,
          titre: 'Emploi du temps déverrouillé par le Doyen',
          message: `L'EDT ${updatedEdt.code ?? id} a été rouvert en brouillon. Motif : ${motif}`,
          type: 'EDT_UNLOCK',
          severite: 'WARNING',
          lu: false,
          lue: false,
          lien_action: '/portal?tab=timetable',
          metadata: { edt_id: id, motif },
          lue_a: null,
          created_at: now,
        };
        if (isSupabaseActive() && supabaseAdmin) {
          await supabaseAdmin.from('notifications').insert({
            id: notif.id,
            destinataire_id: notif.destinataire_id,
            titre: notif.titre,
            message: notif.message,
            type: notif.type,
            severite: notif.severite,
            lue: false,
            lien_action: notif.lien_action,
            metadata: notif.metadata,
          });
        } else {
          store.notifications.push(notif);
        }
      }

      return res.json({ edt: updatedEdt, motif });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /api/edt/:id/export.ics
 * Exports role-scoped non-cancelled seances in valid RFC-5545 iCalendar format with weekly RRULE.
 */
router.get(
  '/:id/export.ics',
  authenticateJWT,
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const isAll = id.toLowerCase() === 'all';
      const ctx = await loadTimetableContext();
      const edt = isAll ? undefined : ctx.maps.edts.get(id);

      if (!isAll) {
        if (!edt) {
          return res.status(404).json({ error: `Emploi du temps '${id}' introuvable` });
        }

        if (!canUserAccessEdt(edt, req.user!, ctx.departements, ctx.groupes)) {
          return res.status(403).json({
            error: 'Accès refusé : vous ne pouvez pas exporter cet emploi du temps',
          });
        }
      }

      const seances = filterVisibleSeances(
        ctx.seances,
        ctx.edts,
        req.user!,
        ctx.groupes,
        ctx.departements
      ).filter((s) => (isAll || getSeanceEdtId(s) === id) && s.statut !== 'ANNULEE');

      const dtStamp = formatUtcIcsTimestamp(new Date());
      const calendarTitle = isAll ? 'Ittar - Emploi du temps' : `Ittar - ${edt?.code ?? id}`;
      const lines: string[] = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//UBMA//Ittar PUI R2//FR',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        foldIcsLine(`X-WR-CALNAME:${escapeIcsText(calendarTitle)}`),
        'X-WR-TIMEZONE:Africa/Algiers',
        'BEGIN:VTIMEZONE',
        'TZID:Africa/Algiers',
        'BEGIN:STANDARD',
        'DTSTART:19700101T000000',
        'TZOFFSETFROM:+0100',
        'TZOFFSETTO:+0100',
        'TZNAME:CET',
        'END:STANDARD',
        'END:VTIMEZONE',
      ];

      for (const seance of seances) {
        const seanceEdt = isAll ? ctx.maps.edts.get(getSeanceEdtId(seance) ?? '') : edt;
        const mod = ctx.maps.modules.get(seance.module_id);
        const grp = seance.groupe_id ? ctx.maps.groupes.get(seance.groupe_id) : undefined;
        const sec = ctx.maps.sections.get(seance.section_id || seanceEdt?.section_id || '');
        const ens = ctx.maps.utilisateurs.get(seance.enseignant_id);
        const salle = ctx.maps.salles.get(seance.salle_code.toUpperCase());

        const moduleCode = mod?.code ?? seance.module_id;
        const moduleNom = mod?.nom ?? mod?.intitule ?? moduleCode;
        const targetCode = grp?.code ?? sec?.code ?? 'SECTION';
        const targetNom = grp?.nom ?? sec?.nom ?? targetCode;
        const enseignantNom = ens?.nom_complet ?? seance.enseignant_id;
        const location = salle?.batiment
          ? `${seance.salle_code} (${salle.batiment})`
          : seance.salle_code;

        const isOneOffRattrapage =
          seance.statut === 'RATTRAPAGE' &&
          Boolean(seance.date_seance && /^\d{4}-\d{2}-\d{2}/.test(seance.date_seance));
        const dateStr = isOneOffRattrapage
          ? seance.date_seance!.slice(0, 10).replace(/-/g, '')
          : resolveFirstSeanceDateStr(seance, seanceEdt);
        const untilStr =
          (seanceEdt?.date_fin || SEMESTER_END_DATE).slice(0, 10).replace(/-/g, '') + 'T235959Z';
        const { start, end } = resolveSeanceTimes(seance);
        const seanceType = seance.type ?? 'CM';

        const summary = `${seanceType} ${moduleCode} - ${targetCode}`;
        const description = [
          `Module: ${moduleNom}`,
          `Cible: ${targetNom}`,
          `Enseignant: ${enseignantNom}`,
          `Créneau: ${seance.jour_semaine ?? ''} ${seance.creneau_horaire ?? ''}`.trim(),
          `Statut: ${seance.statut}`,
        ].join('\n');

        lines.push(
          'BEGIN:VEVENT',
          `UID:${seance.id}@ittar.ubma.dz`,
          `DTSTAMP:${dtStamp}`,
          `DTSTART;TZID=Africa/Algiers:${dateStr}T${start}`,
          `DTEND;TZID=Africa/Algiers:${dateStr}T${end}`,
          ...(isOneOffRattrapage ? [] : [`RRULE:FREQ=WEEKLY;UNTIL=${untilStr}`]),
          foldIcsLine(`SUMMARY:${escapeIcsText(summary)}`),
          foldIcsLine(`LOCATION:${escapeIcsText(location)}`),
          foldIcsLine(`DESCRIPTION:${escapeIcsText(description)}`),
          'END:VEVENT'
        );
      }

      lines.push('END:VCALENDAR', '');

      const safeCode = isAll
        ? 'tous-mes-cours'
        : (edt?.code || id).replace(/[^A-Za-z0-9._-]/g, '_');
      const filename = `ittar-edt-${safeCode}.ics`;
      res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.send(lines.join('\r\n'));
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
