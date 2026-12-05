import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { supabaseAdmin } from '../../config/supabase.js';
import {
  DAY_TO_UTC_WEEKDAY,
  TIME_SLOTS,
  WORKING_DAYS,
  generateSemesterOccurrenceDates,
  isValidTimetableSlot,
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
import store, {
  ROLES,
  isSupabaseActive,
  loadInscriptionsEtudiantes,
} from '../data/store.js';
import {
  authenticateJWT,
  requireRole,
  requireRoleOrDelegated,
} from '../middleware/auth.middleware.js';
import { logAudit } from '../services/audit.service.js';
import {
  TEACHER_RANK_RULES,
  canTeacherTeachSeanceType,
  computeConflictResolutions,
  computeNonBlockingWarnings,
  detectConflicts,
  detectOccurrenceConflicts,
  getRequiredCapacity,
  isRoomCompatibleWithSeanceType,
  isTeacherCompatibleWithModule,
  resolveTeacherRank,
} from '../services/conflict-engine.service.js';
import { invalidateCache } from '../services/data-cache.service.js';
import { checkRoomAvailability } from '../services/r13.service.js';
import { updateRoomStatusAndHandleMaintenance } from '../services/room-status.service.js';
import {
  buildGeneratorPreview,
  generateConflictFreeTimetable,
} from '../services/timetable-generator.service.js';
import { getDeptParams } from '../services/wishes.service.js';
import {
  enrichSeanceRecord,
  loadCachedOccurrences,
  loadTimetableContext,
  withTimetableWriteLock,
} from '../services/timetable-data.service.js';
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
  AttributionSalle,
  AuditLog,
  EmploiDuTemps,
  Notification,
  ParametreDepartement,
  SalleStatut,
  Seance,
  SeanceOccurrence,
  VoeuEnseignant,
} from '../types/domain.js';

const router = Router();

async function loadLivePlanningInputs(deptId: string): Promise<{
  voeux: VoeuEnseignant[];
  attributionsSalles: AttributionSalle[];
  deptParams: ParametreDepartement;
}> {
  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const [voeuxRes, attrRes, paramRes] = await Promise.all([
        supabaseAdmin.from('voeux').select('*'),
        supabaseAdmin.from('attributions_salles').select('*'),
        supabaseAdmin
          .from('parametres_departement')
          .select('*')
          .eq('departement_id', deptId)
          .maybeSingle(),
      ]);
      const voeux =
        !voeuxRes.error && Array.isArray(voeuxRes.data) && voeuxRes.data.length > 0
          ? (voeuxRes.data as VoeuEnseignant[])
          : store.voeux;
      const attributionsSalles =
        !attrRes.error && Array.isArray(attrRes.data) && attrRes.data.length > 0
          ? (attrRes.data as AttributionSalle[])
          : store.attributions_salles;
      const deptParams =
        !paramRes.error && paramRes.data
          ? (paramRes.data as ParametreDepartement)
          : getDeptParams(deptId);
      return { voeux, attributionsSalles, deptParams };
    } catch {
      // Fallback safely to in-memory store
    }
  }
  return {
    voeux: store.voeux,
    attributionsSalles: store.attributions_salles,
    deptParams: getDeptParams(deptId),
  };
}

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

function resolveFirstSeanceDateStr(seance: Seance, edt: EmploiDuTemps): string {
  const startBase = edt.date_debut || SEMESTER_START_DATE;
  const endBase = edt.date_fin || SEMESTER_END_DATE;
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

function buildRevisionCode(baseCode: string, existingCodes: Set<string>): string {
  const stem = baseCode.replace(/-(?:REV-?\d+|V\d+|[A-Z0-9]{4})$/i, '').trim() || 'EDT';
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

async function fetchLiveEdtsOrFallback(fallbackEdts: EmploiDuTemps[]): Promise<EmploiDuTemps[]> {
  if (isSupabaseActive() && supabaseAdmin) {
    const { data, error } = await supabaseAdmin
      .from('emplois_du_temps')
      .select('*')
      .order('created_at', { ascending: false });
    if (!error && Array.isArray(data)) {
      return data as EmploiDuTemps[];
    }
  }
  return fallbackEdts;
}

function buildUniqueEdtCode(baseCode: string, existingEdts: EmploiDuTemps[]): string {
  const existingCodes = new Set(existingEdts.map((e) => (e.code ?? '').trim().toLowerCase()));
  const cleanBase = baseCode.trim().slice(0, 50) || `EDT-${Date.now().toString(36).slice(-4).toUpperCase()}`;
  if (!existingCodes.has(cleanBase.toLowerCase())) {
    return cleanBase;
  }
  return buildRevisionCode(cleanBase, existingCodes);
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

    const enriched = visibleEdts.map((edt) => {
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
          (!deptFilter ||
            u.departement_id === deptFilter ||
            u.departement_secondaire_id === deptFilter)
      )
      .map((u) => {
        const rank = resolveTeacherRank(u);
        return {
          id: u.id,
          nom_complet: u.nom_complet,
          departement_id: u.departement_id,
          specialite: u.specialite ?? '',
          grade: rank,
          statut_enseignant:
            u.statut_enseignant ?? (rank === 'VACATAIRE' ? 'VACATAIRE' : 'PERMANENT'),
          peut_assurer_cm_exception: Boolean(u.peut_assurer_cm_exception),
        };
      });

    const deptAllocatedCodes = deptFilter
      ? new Set(
          store.attributions_salles
            .filter((a) => a.departement_id === deptFilter)
            .map((a) => a.salle_code.toUpperCase())
        )
      : null;

    const salles = ctx.salles
      .filter((s) => !deptAllocatedCodes || deptAllocatedCodes.size === 0 || deptAllocatedCodes.has(s.code.toUpperCase()))
      .map((s) => ({
        ...s,
        statut_r13: s.statut_r13 ?? s.statut ?? 'DISPONIBLE',
      }));

    // Only staff/teachers receive student reference entries (never A1_ETUDIANT) and never emails.
    // Each entry carries its group links so the UI can scope the student picker to a séance.
    const studentGroupLinks =
      user.role === ROLES.A1_ETUDIANT ? [] : await loadInscriptionsEtudiantes();
    const groupeIdsByEtudiant = new Map<string, string[]>();
    for (const link of studentGroupLinks) {
      const current = groupeIdsByEtudiant.get(link.etudiant_id);
      if (current) {
        if (!current.includes(link.groupe_id)) current.push(link.groupe_id);
      } else {
        groupeIdsByEtudiant.set(link.etudiant_id, [link.groupe_id]);
      }
    }

    const etudiants =
      user.role === ROLES.A1_ETUDIANT
        ? []
        : ctx.utilisateurs
            .filter(
              (u) =>
                u.role === ROLES.A1_ETUDIANT &&
                (!deptFilter || u.departement_id === deptFilter)
            )
            .map((u) => ({
              id: u.id,
              nom_complet: u.nom_complet,
              matricule: u.matricule ?? null,
              departement_id: u.departement_id,
              groupe_ids: groupeIdsByEtudiant.get(u.id) ?? [],
            }));

    const semestres = (deptFilter
      ? ctx.semestres.filter((s) => s.departement_id === deptFilter)
      : ctx.semestres
    ).map((sem) => ({
      ...sem,
      module_ids: ctx.semestreModules
        .filter((sm) => sm.semestre_id === sem.id)
        .map((sm) => sm.module_id),
      section_ids: ctx.semestreSections
        .filter((ss) => ss.semestre_id === sem.id)
        .map((ss) => ss.section_id),
    }));

    return res.json({
      departements,
      semestres,
      semestre_modules: ctx.semestreModules,
      semestre_sections: ctx.semestreSections,
      sections,
      groupes,
      modules,
      module_enseignants,
      enseignants,
      rank_rules: TEACHER_RANK_RULES,
      salles,
      etudiants,
      workingDays: WORKING_DAYS,
      timeSlots: TIME_SLOTS,
      calendar: store.calendrier_universitaire,
      grilles_horaires: deptFilter
        ? store.grilles_horaires.filter((g) => g.departement_id === deptFilter)
        : store.grilles_horaires,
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
  requireRoleOrDelegated(
    ['UNLOCK_TIMETABLE', 'MANAGE_EXAM_SCHEDULES', 'VIEW_DASHBOARDS_PDF'],
    ROLES.N1_CHEF_DEPT,
    ROLES.N2_DOYEN,
    ROLES.N3_RECTORAT
  ),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = await loadTimetableContext();
      const visibleEdts = filterVisibleEdts(ctx.edts, req.user!, ctx.departements, ctx.groupes);
      const visibleEdtIds = new Set(visibleEdts.map((e) => e.id));

      const activeSeances = ctx.seances.filter((s) => {
        if (s.statut === 'ANNULEE' || s.archivee) return false;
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

      const pendingRattrapages = store.demandes_rattrapage.filter((d) => {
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
  requireRoleOrDelegated('ALLOCATE_ROOMS', ROLES.A3_ATS, ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN),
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
 * GET /api/edt/generator-preview?semestre_id=...&module_ids=id1,id2
 * Returns teachers' submitted wishes, per-module wish demand, scarce modules, and unsubmitted teachers before generation.
 */
router.get(
  '/generator-preview',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const semestreId =
        typeof req.query.semestre_id === 'string' && req.query.semestre_id.trim()
          ? req.query.semestre_id.trim()
          : '';
      if (!semestreId) {
        return res.status(400).json({ error: 'Paramètre requis : semestre_id' });
      }

      const ctx = await loadTimetableContext();
      const semestre = ctx.semestres.find((s) => s.id === semestreId);
      if (!semestre) {
        return res.status(404).json({ error: `Semestre '${semestreId}' introuvable` });
      }
      if (req.user?.departement_id && semestre.departement_id !== req.user.departement_id) {
        return res.status(403).json({ error: 'Accès refusé : semestre d’un autre département' });
      }

      const rawModuleIds =
        typeof req.query.module_ids === 'string' && req.query.module_ids.trim()
          ? req.query.module_ids
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined;

      const { voeux } = await loadLivePlanningInputs(semestre.departement_id);
      const preview = buildGeneratorPreview({
        ctx,
        semestre,
        moduleIds: rawModuleIds,
        voeux,
      });

      return res.json(preview);
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /api/edt/:id/conflicts
 * E-05: Returns full conflict & warning report for an EDT before publication, with E-04 resolutions.
 */
router.get(
  '/:id/conflicts',
  authenticateJWT,
  requireRoleOrDelegated(
    ['UNLOCK_TIMETABLE', 'MANAGE_EXAM_SCHEDULES', 'VIEW_DASHBOARDS_PDF'],
    ROLES.N1_CHEF_DEPT,
    ROLES.N2_DOYEN,
    ROLES.N3_RECTORAT
  ),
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

      const activeSeances = ctx.seances.filter(
        (s) => getSeanceEdtId(s) === id && s.statut !== 'ANNULEE' && !s.archivee
      );

      const conflictsReport: Array<{
        seance_id: string;
        seance_label: string;
        conflicts: Array<{ rule: string; resource: string; message: string }>;
        resolutions: ReturnType<typeof computeConflictResolutions>;
      }> = [];
      const warningsReport: Array<{
        seance_id: string;
        warnings: ReturnType<typeof computeNonBlockingWarnings>;
      }> = [];

      for (const s of activeSeances) {
        const candidate = {
          emploi_du_temps_id: id,
          section_id: s.section_id || edt.section_id || '',
          module_id: s.module_id,
          type: (s.type ?? 'CM') as 'CM' | 'TD' | 'TP' | 'EMD',
          groupe_id: s.groupe_id,
          enseignant_id: s.enseignant_id,
          salle_code: s.salle_code,
          jour_semaine: normalizeDay(s.jour_semaine ?? 'DIMANCHE'),
          creneau_horaire: normalizeSlotString(s.creneau_horaire ?? '08:00-09:30'),
        };

        const issues: Array<{ rule: string; resource: string; message: string }> = detectConflicts(
          ctx.seances,
          candidate,
          ctx.maps,
          s.id
        ).map((c) => ({
          rule: c.resource === 'ENSEIGNANT' ? 'RG-04' : c.resource === 'SALLE' ? 'RG-05' : 'RG-06',
          resource: c.resource,
          message: c.message,
        }));

        const salleObj = ctx.maps.salles.get(s.salle_code.toUpperCase());
        if (salleObj) {
          const typeCheck = isRoomCompatibleWithSeanceType(candidate.type, salleObj.type);
          if (!typeCheck.ok && typeCheck.reason) {
            issues.push({ rule: 'RG-07', resource: 'SALLE', message: typeCheck.reason });
          }
          const reqCap = getRequiredCapacity(candidate.type, candidate.section_id, candidate.groupe_id, ctx.groupes);
          if (salleObj.capacite < reqCap) {
            issues.push({
              rule: 'RG-07',
              resource: 'SALLE',
              message: `Capacité insuffisante : ${salleObj.code} (${salleObj.capacite}) < ${reqCap}`,
            });
          }
        }

        const mod = ctx.maps.modules.get(s.module_id);
        if (issues.length > 0) {
          conflictsReport.push({
            seance_id: s.id,
            seance_label: `${candidate.type} ${mod?.code ?? ''} · ${s.jour_semaine ?? ''} ${s.creneau_horaire ?? ''} (${s.salle_code})`,
            conflicts: issues,
            resolutions: computeConflictResolutions(ctx.seances, candidate, ctx.maps, s.id, 3),
          });
        }

        const warns = computeNonBlockingWarnings(ctx.seances, candidate, ctx.maps, s.id);
        if (warns.length > 0) {
          warningsReport.push({ seance_id: s.id, warnings: warns });
        }
      }

      return res.json({
        edt_id: id,
        blockingConflictsCount: conflictsReport.length,
        canPublish: conflictsReport.length === 0,
        conflicts: conflictsReport,
        warnings: warningsReport,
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

      const steps = [
        {
          step: 'SAISIE_N1',
          label: 'Saisie des séances (N1)',
          status: edtSeances.length > 0 ? 'completed' : 'current',
          date: edt.created_at ?? null,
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
          date: edtSeances[edtSeances.length - 1]?.updated_at ?? edt.updated_at ?? null,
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
 * POST /api/edt/demo-conflicts-draft
 * Creates (or resets) a starter BROUILLON EDT for the Chef's department containing 5 distinct
 * scheduling conflicts (E-04 / E-05 demo scenario Step 4) with ready system resolutions.
 */
router.post(
  '/demo-conflicts-draft',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = await loadTimetableContext();
      const deptId = req.user!.departement_id ?? ctx.departements[0]?.id ?? '';
      const deptSections = ctx.sections.filter((s) => s.departement_id === deptId);
      const freeSection = deptSections.find(
        (sec) =>
          !ctx.edts.some((e) => e.section_id === sec.id && e.statut !== 'ARCHIVE') &&
          ctx.groupes.some((g) => g.section_id === sec.id)
      );
      const targetSection =
        freeSection ??
        deptSections.find(
          (sec) =>
            !ctx.edts.some((e) => e.section_id === sec.id && e.statut === 'PUBLIE') &&
            ctx.groupes.some((g) => g.section_id === sec.id)
        ) ??
        deptSections.find((sec) => ctx.groupes.some((g) => g.section_id === sec.id)) ??
        deptSections[0];

      if (!targetSection) {
        return res.status(404).json({ error: 'Aucune section disponible dans ce département' });
      }

      const demoSemestre = freeSection
        ? targetSection.niveau === 'L1'
          ? 'S1'
          : 'S5'
        : 'S6';
      const demoCode = `EDT-${targetSection.code}-${demoSemestre}-CONFLITS-DEMO`;
      const existingDemo = store.emplois_du_temps.find(
        (e) => e.code === demoCode && e.statut === 'BROUILLON'
      );
      if (existingDemo) {
        store.seances = store.seances.filter(
          (s) => (s.emploi_du_temps_id ?? s.emploi_id) !== existingDemo.id
        );
        store.emplois_du_temps = store.emplois_du_temps.filter((e) => e.id !== existingDemo.id);
      }

      const now = new Date().toISOString();
      const edtId = crypto.randomUUID();
      const newEdt: EmploiDuTemps = {
        id: edtId,
        code: demoCode,
        semestre_id: null,
        semestre: demoSemestre,
        periode: 'AUTOMNE',
        annee_universitaire: ANNEE_UNIVERSITAIRE,
        departement_id: deptId,
        section_id: targetSection.id,
        cree_par: req.user!.id,
        publie_par: null,
        statut: 'BROUILLON',
        est_verrouille: false,
        date_debut: SEMESTER_START_DATE,
        date_fin: SEMESTER_END_DATE,
        date_publication: null,
        created_at: now,
        updated_at: now,
      };
      store.emplois_du_temps.push(newEdt);

      const secGroups = ctx.groupes.filter((g) => g.section_id === targetSection.id);
      const grp1 = secGroups[0] ?? null;
      const grp2 = secGroups[1] ?? grp1;
      const deptMods = ctx.modules.filter((m) => m.departement_id === deptId);
      const publishedInDept = ctx.seances.filter((s) => {
        const edt = ctx.maps.edts.get(getSeanceEdtId(s) ?? '');
        return edt?.departement_id === deptId && s.statut === 'PUBLIEE' && !s.archivee;
      });
      const samplePub: Seance[] = [];
      const seenSlots = new Set<string>();
      for (const s of publishedInDept) {
        const key = `${normalizeDay(s.jour_semaine ?? '')}|${normalizeSlotString(s.creneau_horaire ?? '')}`;
        if (seenSlots.has(key)) continue;
        seenSlots.add(key);
        samplePub.push(s);
        if (samplePub.length >= 5) break;
      }
      const deptTeachers = ctx.utilisateurs.filter(
        (u) => u.role === ROLES.A2_ENSEIGNANT && u.departement_id === deptId
      );

      const demoSeances: Seance[] = [];
      for (let i = 0; i < 5; i += 1) {
        const ref = samplePub[i];
        const mod =
          (ref ? ctx.maps.modules.get(ref.module_id) : undefined) ??
          deptMods[i % Math.max(1, deptMods.length)] ??
          ctx.modules[0];
        const qualifiedLink = ctx.moduleEnseignants.find((me) => me.module_id === mod.id);
        const fallbackTeacher =
          (ref ? ctx.maps.utilisateurs.get(ref.enseignant_id) : undefined) ??
          (qualifiedLink ? ctx.maps.utilisateurs.get(qualifiedLink.enseignant_id) : undefined) ??
          deptTeachers[i % Math.max(1, deptTeachers.length)] ??
          deptTeachers[0];
        const type: 'CM' | 'TD' | 'TP' =
          ref?.type === 'CM' || ref?.type === 'TD' || ref?.type === 'TP'
            ? ref.type
            : 'TD';
        const creneau = ref?.creneau_horaire ?? '08:00-09:30';
        const parsed = parseSlotToMinutes(creneau);
        demoSeances.push({
          id: crypto.randomUUID(),
          emploi_id: edtId,
          emploi_du_temps_id: edtId,
          section_id: targetSection.id,
          module_id: mod.id,
          groupe_id: type === 'CM' ? null : i % 2 === 1 ? grp1?.id ?? null : grp2?.id ?? null,
          enseignant_id: fallbackTeacher.id,
          salle_code: ref?.salle_code ?? 'AMPHI-A',
          type,
          jour_semaine: ref?.jour_semaine ?? 'DIMANCHE',
          creneau_horaire: creneau,
          heure_debut: parsed?.startStr ?? '08:00',
          heure_fin: parsed?.endStr ?? '09:30',
          date_seance: ref?.date_seance ?? '2026-11-29',
          statut: 'BROUILLON',
          r13_verifie: true,
          qr_actif: false,
          created_at: now,
          updated_at: now,
        });
      }
      store.seances.push(...demoSeances);

      await logAudit({
        entiteType: 'EMPLOI_DU_TEMPS',
        entiteId: edtId,
        action: 'CREATE_DEMO_CONFLICTS_EDT',
        acteurId: req.user!.id,
        details: { code: demoCode, conflictsTarget: 5, section_id: targetSection.id },
      });

      return res.status(201).json({
        edt: { ...newEdt, est_verrouille: false, seances_count: demoSeances.length },
        conflictsCreated: demoSeances.length,
      });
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
        semestre_id?: unknown;
        semestre?: unknown;
        section_id?: unknown;
        periode?: unknown;
        annee_universitaire?: unknown;
        date_debut?: unknown;
        date_fin?: unknown;
      };

      const code = typeof body.code === 'string' ? body.code.trim() : '';
      const rawSemestreId =
        typeof body.semestre_id === 'string' && body.semestre_id.trim()
          ? body.semestre_id.trim()
          : null;
      let semestre = typeof body.semestre === 'string' ? body.semestre.trim() : '';
      const section_id = typeof body.section_id === 'string' ? body.section_id.trim() : '';
      let periode =
        typeof body.periode === 'string' && body.periode.trim()
          ? body.periode.trim().toUpperCase()
          : 'AUTOMNE';
      let annee_universitaire =
        typeof body.annee_universitaire === 'string' && body.annee_universitaire.trim()
          ? body.annee_universitaire.trim()
          : ANNEE_UNIVERSITAIRE;
      let date_debut =
        typeof body.date_debut === 'string' && body.date_debut.trim()
          ? body.date_debut.trim()
          : SEMESTER_START_DATE;
      let date_fin =
        typeof body.date_fin === 'string' && body.date_fin.trim()
          ? body.date_fin.trim()
          : SEMESTER_END_DATE;

      const ctx = await loadTimetableContext();
      let resolvedSemestreId: string | null = rawSemestreId;
      if (rawSemestreId) {
        const semObj = ctx.semestres.find((s) => s.id === rawSemestreId);
        if (!semObj) {
          return res.status(404).json({ error: `Semestre '${rawSemestreId}' introuvable` });
        }
        if (req.user?.departement_id && semObj.departement_id !== req.user.departement_id) {
          return res.status(403).json({ error: 'Accès refusé : semestre d’un autre département' });
        }
        if (!semestre) semestre = semObj.code;
        if (!body.periode) periode = semObj.periode;
        if (!body.annee_universitaire) annee_universitaire = semObj.annee_universitaire;
        if (!body.date_debut) date_debut = semObj.date_debut;
        if (!body.date_fin) date_fin = semObj.date_fin;
      }

      if (!code || !semestre || !section_id) {
        return res.status(400).json({
          error: 'Champs requis manquants : code, semestre et section_id sont obligatoires',
        });
      }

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
          (e.periode ?? 'AUTOMNE').trim().toUpperCase() === periode &&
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
      if (!resolvedSemestreId) {
        const matchedSem = ctx.semestres.find(
          (s) =>
            s.departement_id === departement_id &&
            s.code.trim().toLowerCase() === semestre.toLowerCase() &&
            s.annee_universitaire === annee_universitaire
        );
        if (matchedSem) resolvedSemestreId = matchedSem.id;
      }
      const now = new Date().toISOString();
      const newId = crypto.randomUUID();
      let created: EmploiDuTemps | null = null;

      if (isSupabaseActive() && supabaseAdmin) {
        const { data, error } = await supabaseAdmin
          .from('emplois_du_temps')
          .insert({
            id: newId,
            code,
            semestre_id: resolvedSemestreId,
            semestre,
            periode,
            annee_universitaire,
            departement_id,
            section_id,
            cree_par: req.user?.id ?? null,
            statut: 'BROUILLON',
            date_debut,
            date_fin,
            date_publication: null,
          })
          .select('*')
          .single();

        if (error) {
          if (error.code === '23505') {
            return res.status(409).json({
              error: `Un emploi du temps avec le code '${code}' existe déjà`,
            });
          }
          return res.status(500).json({ error: error.message });
        }
        created = { ...(data as EmploiDuTemps), est_verrouille: false };
        invalidateCache('table:emplois_du_temps');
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
          semestre_id: resolvedSemestreId,
          semestre,
          periode,
          annee_universitaire,
          departement_id,
          section_id,
          cree_par: req.user?.id ?? null,
          publie_par: null,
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
 * POST /api/edt/generate
 * Generates a conflict-free, wish-prioritized weekly BROUILLON timetable for a Semester + Section.
 * Requires N1_CHEF_DEPT ownership. Always leaves the generated EDT editable in BROUILLON status.
 */
router.post(
  '/generate',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      return await withTimetableWriteLock(async () => {
        const body = (req.body ?? {}) as {
          semestre_id?: unknown;
          section_id?: unknown;
          edt_id?: unknown;
          code?: unknown;
          module_ids?: unknown;
          allow_evening?: unknown;
          prioritize_wishes?: unknown;
          create_revision?: unknown;
        };

        const rawEdtId =
          typeof body.edt_id === 'string' && body.edt_id.trim() ? body.edt_id.trim() : null;
        let semestreId =
          typeof body.semestre_id === 'string' && body.semestre_id.trim()
            ? body.semestre_id.trim()
            : null;
        let sectionId =
          typeof body.section_id === 'string' && body.section_id.trim()
            ? body.section_id.trim()
            : null;

        const ctx = await loadTimetableContext();
        let existingEdt: EmploiDuTemps | null = null;
        if (rawEdtId) {
          existingEdt = ctx.maps.edts.get(rawEdtId) ?? null;
          if (!existingEdt) {
            return res.status(404).json({ error: `Emploi du temps '${rawEdtId}' introuvable` });
          }
          const ownership = assertN1OwnsEdt(existingEdt, req.user!);
          if (!ownership.ok) {
            return res.status(ownership.status).json({ error: ownership.error });
          }
          if (existingEdt.statut !== 'BROUILLON' || isEdtLocked(existingEdt)) {
            return res.status(409).json({
              error:
                'Impossible de régénérer un emploi du temps publié ou verrouillé : créez un brouillon de révision.',
              reasonCode: 'EDT_LOCKED',
            });
          }
          if (!semestreId && existingEdt.semestre_id) semestreId = existingEdt.semestre_id;
          if (!sectionId && existingEdt.section_id) sectionId = existingEdt.section_id;
        }

        if (!semestreId || !sectionId) {
          return res.status(400).json({
            error: 'Champs requis : semestre_id et section_id sont obligatoires pour la génération.',
          });
        }

        const semestre = ctx.semestres.find((s) => s.id === semestreId);
        if (!semestre) {
          return res.status(404).json({ error: `Semestre '${semestreId}' introuvable` });
        }
        if (req.user?.departement_id && semestre.departement_id !== req.user.departement_id) {
          return res.status(403).json({ error: 'Accès refusé : semestre d’un autre département' });
        }

        const section = ctx.maps.sections.get(sectionId);
        if (!section) {
          return res.status(404).json({ error: `Section '${sectionId}' introuvable` });
        }
        if (req.user?.departement_id && section.departement_id !== req.user.departement_id) {
          return res.status(403).json({
            error: 'Accès refusé : cette section appartient à un autre département',
          });
        }

        const moduleIds = Array.isArray(body.module_ids)
          ? body.module_ids.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          : undefined;

        const linkedModCount =
          moduleIds && moduleIds.length > 0
            ? moduleIds.length
            : ctx.semestreModules.filter((sm) => sm.semestre_id === semestre.id).length;
        if (linkedModCount === 0) {
          return res.status(400).json({
            error: 'Ce semestre ne contient aucun module sélectionné. Assignez des modules d’abord.',
          });
        }

        const sectionGroupCount = ctx.groupes.filter((g) => g.section_id === section.id).length;
        if (sectionGroupCount === 0) {
          return res.status(400).json({
            error:
              'Cette section ne contient aucun groupe. Ajoutez des groupes ou importez la liste PDF des étudiants.',
          });
        }

        const createRevision = body.create_revision === true;
        const liveEdts = await fetchLiveEdtsOrFallback(ctx.edts);
        let targetEdt: EmploiDuTemps | null = existingEdt;
        let isNewEdt = false;
        let replacesEdtId: string | null = existingEdt?.replaces_edt_id ?? null;

        if (!targetEdt) {
          const matchingDraft = liveEdts.find(
            (e) =>
              e.statut === 'BROUILLON' &&
              e.section_id === section.id &&
              (e.semestre_id === semestre.id ||
                ((e.semestre ?? '').trim().toLowerCase() === semestre.code.trim().toLowerCase() &&
                  (e.annee_universitaire ?? ANNEE_UNIVERSITAIRE) ===
                    semestre.annee_universitaire))
          );

          if (matchingDraft) {
            targetEdt = matchingDraft;
          } else {
            const matchingPublished = liveEdts.find(
              (e) =>
                e.statut === 'PUBLIE' &&
                e.section_id === section.id &&
                (e.semestre_id === semestre.id ||
                  ((e.semestre ?? '').trim().toLowerCase() === semestre.code.trim().toLowerCase() &&
                    (e.annee_universitaire ?? ANNEE_UNIVERSITAIRE) ===
                      semestre.annee_universitaire))
            );
            if (matchingPublished && !createRevision) {
              return res.status(409).json({
                error: `Cette section possède déjà un emploi du temps publié (${matchingPublished.code}). Activez la révision en brouillon pour régénérer sans toucher à la version publiée.`,
                reasonCode: 'EDT_ALREADY_PUBLISHED',
                existingEdtId: matchingPublished.id,
              });
            }
            if (matchingPublished && createRevision) {
              replacesEdtId = matchingPublished.id;
            }

            isNewEdt = true;
            const now = new Date().toISOString();
            const requestedCode =
              typeof body.code === 'string' && body.code.trim() ? body.code.trim() : '';
            const code = buildUniqueEdtCode(
              requestedCode || `EDT-${semestre.code}-${section.code}`,
              liveEdts
            );

            targetEdt = {
              id: crypto.randomUUID(),
              code,
              semestre_id: semestre.id,
              semestre: semestre.code,
              periode: semestre.periode,
              annee_universitaire: semestre.annee_universitaire,
              departement_id: req.user?.departement_id ?? section.departement_id,
              section_id: section.id,
              cree_par: req.user?.id ?? null,
              publie_par: null,
              replaces_edt_id: replacesEdtId,
              statut: 'BROUILLON',
              est_verrouille: false,
              date_debut: semestre.date_debut,
              date_fin: semestre.date_fin,
              date_publication: null,
              created_at: now,
              updated_at: now,
            };
          }
        }

        const liveInputs = await loadLivePlanningInputs(
          req.user?.departement_id ?? semestre.departement_id ?? section.departement_id
        );

        const generated = generateConflictFreeTimetable({
          ctx,
          semestre,
          section,
          targetEdt,
          moduleIds,
          voeux: liveInputs.voeux,
          attributionsSalles: liveInputs.attributionsSalles,
          deptParams: liveInputs.deptParams,
          options: {
            allowEvening: body.allow_evening !== false,
            prioritizeWishes: body.prioritize_wishes !== false,
            respectUnavailableSlotsStrict: true,
          },
        });

        const now = new Date().toISOString();
        if (isSupabaseActive() && supabaseAdmin) {
          if (isNewEdt) {
            let insertedEdt = false;
            let lastEdtErr: { code?: string; message: string } | null = null;
            for (let attempt = 0; attempt < 4; attempt += 1) {
              const candidateCode =
                attempt === 0
                  ? targetEdt.code ?? `EDT-${semestre.code}-${section.code}`
                  : `${(targetEdt.code ?? 'EDT').slice(0, 44)}-${crypto.randomUUID().slice(0, 4).toUpperCase()}`;
              const { error: edtErr } = await supabaseAdmin.from('emplois_du_temps').insert({
                id: targetEdt.id,
                code: candidateCode,
                semestre_id: targetEdt.semestre_id,
                semestre: targetEdt.semestre,
                periode: targetEdt.periode,
                annee_universitaire: targetEdt.annee_universitaire,
                departement_id: targetEdt.departement_id,
                section_id: targetEdt.section_id,
                cree_par: targetEdt.cree_par,
                replaces_edt_id: targetEdt.replaces_edt_id ?? null,
                statut: 'BROUILLON',
                date_debut: targetEdt.date_debut,
                date_fin: targetEdt.date_fin,
                date_publication: null,
              });
              if (!edtErr) {
                targetEdt.code = candidateCode;
                insertedEdt = true;
                break;
              }
              lastEdtErr = edtErr;
              if (
                edtErr.code !== '23505' ||
                !edtErr.message.includes('emplois_du_temps_code_key')
              ) {
                break;
              }
            }
            if (!insertedEdt) {
              return res.status(lastEdtErr?.code === '23505' ? 409 : 500).json({
                error: lastEdtErr?.message ?? 'Erreur création emploi du temps',
              });
            }
          } else {
            const { error: delErr } = await supabaseAdmin
              .from('seances')
              .delete()
              .eq('emploi_du_temps_id', targetEdt.id);
            if (delErr) {
              return res.status(500).json({ error: delErr.message });
            }
          }

          if (generated.seances.length > 0) {
            const { error: insErr } = await supabaseAdmin.from('seances').insert(
              generated.seances.map((s) => ({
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
                r13_verifie: true,
                qr_actif: false,
                archivee: false,
              }))
            );
            if (insErr) {
              if (isNewEdt) {
                await supabaseAdmin.from('emplois_du_temps').delete().eq('id', targetEdt.id);
              }
              return res.status(500).json({ error: insErr.message });
            }
          }
          await supabaseAdmin
            .from('semestre_sections')
            .upsert(
              { semestre_id: semestre.id, section_id: section.id },
              { onConflict: 'semestre_id,section_id' }
            );
          invalidateCache(
            'table:emplois_du_temps',
            'table:seances',
            'table:seance_occurrences',
            'table:semestre_sections'
          );
        } else {
          if (isNewEdt) {
            store.emplois_du_temps.push(targetEdt);
          } else {
            const oldSeanceIds = new Set(
              store.seances.filter((s) => getSeanceEdtId(s) === targetEdt!.id).map((s) => s.id)
            );
            store.seance_occurrences = store.seance_occurrences.filter(
              (o) => !oldSeanceIds.has(o.seance_id)
            );
            store.seances = store.seances.filter((s) => getSeanceEdtId(s) !== targetEdt!.id);
            targetEdt.updated_at = now;
            if (!targetEdt.semestre_id) targetEdt.semestre_id = semestre.id;
          }

          const hasSecLink = store.semestre_sections.some(
            (ss) => ss.semestre_id === semestre.id && ss.section_id === section.id
          );
          if (!hasSecLink) {
            store.semestre_sections.push({
              id: crypto.randomUUID(),
              semestre_id: semestre.id,
              section_id: section.id,
              created_at: now,
            });
          }

          store.seances.push(...generated.seances);
        }

        await logAudit({
          entiteType: 'EMPLOI_DU_TEMPS',
          entiteId: targetEdt.id,
          action: 'GENERATE_TIMETABLE_DRAFT',
          acteurId: req.user?.id ?? null,
          details: {
            semestre_id: semestre.id,
            section_id: section.id,
            stats: generated.stats,
            unplacedCount: generated.unplaced.length,
          },
        });

        return res.status(201).json({
          edt: { ...targetEdt, est_verrouille: false },
          seances: generated.seances,
          stats: generated.stats,
          unplaced: generated.unplaced,
          teacherSummaries: generated.teacherSummaries,
          moduleSummaries: generated.moduleSummaries,
        });
      });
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
      return await withTimetableWriteLock(async () => {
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
          invalidateCache('table:emplois_du_temps', 'table:seances', 'table:seance_occurrences');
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
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/edt/:id/revise
 * Clones a PUBLIE EmploiDuTemps into a BROUILLON revision draft (or returns the existing draft).
 */
router.post(
  '/:id/revise',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      return await withTimetableWriteLock(async () => {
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

        const liveEdts = await fetchLiveEdtsOrFallback(ctx.edts);
        const existingDraft = liveEdts.find(
          (e) =>
            e.statut === 'BROUILLON' &&
            (e.replaces_edt_id === id ||
              (Boolean(edt.section_id) &&
                e.section_id === edt.section_id &&
                (e.semestre ?? '').trim().toLowerCase() ===
                  (edt.semestre ?? '').trim().toLowerCase() &&
                (e.annee_universitaire ?? ANNEE_UNIVERSITAIRE) ===
                  (edt.annee_universitaire ?? ANNEE_UNIVERSITAIRE)))
        );

        if (existingDraft) {
          const draftSeancesCount = ctx.seances.filter(
            (s) =>
              getSeanceEdtId(s) === existingDraft.id && s.statut !== 'ANNULEE' && !s.archivee
          ).length;
          return res.json({
            edt: { ...existingDraft, est_verrouille: false, seances_count: draftSeancesCount },
            alreadyExisted: true,
            clonedSeancesCount: draftSeancesCount,
          });
        }

        let newCode = buildUniqueEdtCode(edt.code ?? `EDT-${id.slice(0, 6)}`, liveEdts);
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
          let edtData: unknown = null;
          let edtErr: { code?: string; message: string } | null = null;
          for (let attempt = 0; attempt < 4; attempt += 1) {
            const candidateCode =
              attempt === 0
                ? newCode
                : `${newCode.slice(0, 44)}-${crypto.randomUUID().slice(0, 4).toUpperCase()}`;
            const resIns = await supabaseAdmin
              .from('emplois_du_temps')
              .insert({
                id: newEdtId,
                code: candidateCode,
                semestre_id: edt.semestre_id ?? null,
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
            if (!resIns.error && resIns.data) {
              newCode = candidateCode;
              edtData = resIns.data;
              edtErr = null;
              break;
            }
            edtErr = resIns.error;
            if (
              !edtErr ||
              edtErr.code !== '23505' ||
              !edtErr.message.includes('emplois_du_temps_code_key')
            ) {
              break;
            }
          }

          if (edtErr || !edtData) {
            return res.status(edtErr?.code === '23505' ? 409 : 500).json({
              error: edtErr?.message ?? 'Erreur création brouillon',
            });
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

          invalidateCache('table:emplois_du_temps', 'table:seances');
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

      if (edt.statut === 'ARCHIVE') {
        return res.status(409).json({
          error: 'Impossible de publier un emploi du temps archivé.',
          reasonCode: 'EDT_ARCHIVED',
        });
      }

      const activeSeances = ctx.seances.filter(
        (s) => getSeanceEdtId(s) === id && s.statut !== 'ANNULEE' && !s.archivee
      );

      if (activeSeances.length === 0) {
        return res.status(400).json({
          error: 'Impossible de publier un emploi du temps vide : ajoutez au moins une séance.',
        });
      }

      // Enforce zero room, teacher, group, or section-CM conflicts across all active seances before publish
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
            jour_semaine: normalizeDay(s.jour_semaine ?? 'DIMANCHE'),
            creneau_horaire: normalizeSlotString(s.creneau_horaire ?? '08:00-09:30'),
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
      let updatedEdt: EmploiDuTemps | null = null;
      let publishedSeancesCount = 0;

      // Archive any previously published timetable for the same section, semester, and academic year
      // to satisfy uq_edt_section_semestre_publie.
      const conflictingPublishedIds = edt.section_id
        ? ctx.edts
            .filter(
              (e) =>
                e.id !== id &&
                e.statut === 'PUBLIE' &&
                e.section_id === edt.section_id &&
                (e.semestre ?? '').toLowerCase() === (edt.semestre ?? '').toLowerCase() &&
                e.annee_universitaire === edt.annee_universitaire
            )
            .map((e) => e.id)
        : [];

      if (isSupabaseActive() && supabaseAdmin) {
        if (conflictingPublishedIds.length > 0) {
          await supabaseAdmin
            .from('emplois_du_temps')
            .update({ statut: 'ARCHIVE' })
            .in('id', conflictingPublishedIds);

          await supabaseAdmin
            .from('seances')
            .update({ archivee: true })
            .in('emploi_du_temps_id', conflictingPublishedIds);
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
          .update({ statut: 'PUBLIEE', archivee: false })
          .eq('emploi_du_temps_id', id)
          .neq('statut', 'ANNULEE')
          .select('id');

        if (!seanceError && Array.isArray(seanceData)) {
          publishedSeancesCount = seanceData.length;
        }
        invalidateCache('table:emplois_du_temps', 'table:seances');
      } else {
        if (conflictingPublishedIds.length > 0) {
          for (const oldEdt of store.emplois_du_temps) {
            if (conflictingPublishedIds.includes(oldEdt.id)) {
              oldEdt.statut = 'ARCHIVE';
              oldEdt.updated_at = now;
            }
          }
          for (const oldSeance of store.seances) {
            const oldEdtId = getSeanceEdtId(oldSeance);
            if (oldEdtId && conflictingPublishedIds.includes(oldEdtId)) {
              oldSeance.archivee = true;
              oldSeance.updated_at = now;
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

      // Generate semester occurrences for all active seances of this EDT (RG-20: exclude holidays/vacations, apply Ramadan grid)
      const dateDebut = updatedEdt.date_debut || SEMESTER_START_DATE;
      const dateFin = updatedEdt.date_fin || SEMESTER_END_DATE;
      const cal = store.calendrier_universitaire;
      const holidayDates = new Set(cal.jours_feries.map((h) => h.date.slice(0, 10)));
      const isDateInVacation = (d: string) =>
        cal.vacances.some((v) => d >= v.debut.slice(0, 10) && d <= v.fin.slice(0, 10));
      const isDateInRamadan = (d: string) =>
        Boolean(cal.ramadan_debut && cal.ramadan_fin && d >= cal.ramadan_debut.slice(0, 10) && d <= cal.ramadan_fin.slice(0, 10));

      const resolveGridsForDept = (deptId?: string | null) => ({
        normalGrid: store.grilles_horaires.find(
          (g) => (!deptId || g.departement_id === deptId) && g.type === 'NORMALE'
        ),
        ramadanGrid: store.grilles_horaires.find(
          (g) => (!deptId || g.departement_id === deptId) && g.type === 'RAMADAN'
        ),
      });
      const { normalGrid, ramadanGrid } = resolveGridsForDept(edt.departement_id);
      const occurrencesToInsert: SeanceOccurrence[] = [];

      for (const seance of activeSeances) {
        const dates = generateSemesterOccurrenceDates(
          dateDebut,
          dateFin,
          seance.jour_semaine ?? 'DIMANCHE'
        );
        const slotIdx = normalGrid?.creneaux.findIndex((c) => c.label === seance.creneau_horaire) ?? -1;

        for (const dateStr of dates) {
          if (holidayDates.has(dateStr) || isDateInVacation(dateStr)) {
            continue; // RG-20: never generate occurrence on public holidays or vacations
          }
          const inRamadan = isDateInRamadan(dateStr);
          const ramadanSlot =
            inRamadan && ramadanGrid && slotIdx >= 0 ? ramadanGrid.creneaux[slotIdx] : undefined;

          occurrencesToInsert.push({
            id: crypto.randomUUID(),
            seance_id: seance.id,
            date_seance: dateStr,
            jour_semaine: seance.jour_semaine ?? 'DIMANCHE',
            creneau_horaire: ramadanSlot?.label ?? seance.creneau_horaire ?? '08:00-09:30',
            heure_debut: ramadanSlot?.debut ?? seance.heure_debut,
            heure_fin: ramadanSlot?.fin ?? seance.heure_fin,
            salle_code: seance.salle_code,
            enseignant_id: seance.enseignant_id,
            type_grille: inRamadan ? 'RAMADAN' : 'NORMALE',
            statut: 'PLANIFIEE',
          });
        }
      }

      if (occurrencesToInsert.length > 0) {
        if (isSupabaseActive() && supabaseAdmin) {
          await supabaseAdmin
            .from('seance_occurrences')
            .upsert(occurrencesToInsert, { onConflict: 'seance_id,date_seance' });
          invalidateCache('table:seance_occurrences');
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
        action: 'PUBLISH_EDT',
        acteurId: req.user?.id ?? null,
        details: {
          code: updatedEdt.code ?? null,
          publishedSeancesCount,
          occurrencesGenerated: occurrencesToInsert.length,
          date_publication: now,
        },
      });

      // Notify ONLY concerned teachers & students (those actually scheduled in this EDT)
      const recipientIds = new Set<string>();
      for (const s of activeSeances) {
        if (s.enseignant_id) recipientIds.add(s.enseignant_id);
        const students = await getSeanceRecipientStudentIds(s, ctx.groupes);
        for (const sid of students) recipientIds.add(sid);
      }

      if (recipientIds.size > 0) {
        const notificationsToCreate: Notification[] = Array.from(recipientIds).map((destId) => ({
          id: crypto.randomUUID(),
          destinataire_id: destId,
          titre: 'Emploi du temps publié',
          message: `L'emploi du temps ${updatedEdt?.code ?? id} (${updatedEdt?.semestre ?? ''}) a été publié et verrouillé.`,
          type: 'EDT_PUBLIE',
          severite: 'INFO',
          lu: false,
          lue: false,
          lien_action: '/portal?tab=timetable',
          metadata: {
            edt_id: id,
            code: updatedEdt?.code ?? null,
            publishedSeancesCount,
          },
          lue_a: null,
          created_at: now,
        }));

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
          invalidateCache('table:notifications');
        } else {
          store.notifications.push(...notificationsToCreate);
        }
      }

      return res.json({
        edt: updatedEdt,
        publishedSeancesCount,
        occurrencesGenerated: occurrencesToInsert.length,
        notifiedRecipients: recipientIds.size,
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
  requireRoleOrDelegated('UNLOCK_TIMETABLE', ROLES.N2_DOYEN),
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

      if (edt.statut === 'ARCHIVE') {
        return res.status(409).json({
          error: 'Impossible de déverrouiller un emploi du temps archivé.',
        });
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
          .update({ statut: 'BROUILLON', archivee: false })
          .eq('emploi_du_temps_id', id)
          .eq('statut', 'PUBLIEE');

        updatedEdt = { ...(data as EmploiDuTemps), est_verrouille: false };
        invalidateCache('table:emplois_du_temps', 'table:seances');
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
          invalidateCache('table:notifications');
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
      const isAllMode = id.trim().toLowerCase() === 'all';
      const ctx = await loadTimetableContext();
      const singleEdt = isAllMode ? undefined : ctx.maps.edts.get(id);

      if (!isAllMode && !singleEdt) {
        return res.status(404).json({ error: `Emploi du temps '${id}' introuvable` });
      }

      if (singleEdt && !canUserAccessEdt(singleEdt, req.user!, ctx.departements, ctx.groupes)) {
        return res.status(403).json({
          error: 'Accès refusé : vous ne pouvez pas exporter cet emploi du temps',
        });
      }

      const visibleEdts = filterVisibleEdts(ctx.edts, req.user!, ctx.departements, ctx.groupes);
      const visibleSeances = filterVisibleSeances(
        ctx.seances,
        ctx.edts,
        req.user!,
        ctx.groupes,
        ctx.departements
      );
      const seances = visibleSeances.filter(
        (s) => s.statut !== 'ANNULEE' && (isAllMode || getSeanceEdtId(s) === id)
      );

      const fallbackEdt = singleEdt ?? visibleEdts[0] ?? ctx.edts[0];
      const dtStamp = formatUtcIcsTimestamp(new Date());
      const calendarTitle = isAllMode
        ? `Ittar - ${req.user?.nom_complet ?? 'Planning'}`
        : `Ittar - ${singleEdt?.code ?? id}`;

      const lines: string[] = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//UBMA//Ittar PUI R2//FR',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        foldIcsLine(`X-WR-CALNAME:${escapeIcsText(calendarTitle)}`),
        'X-WR-TIMEZONE:Africa/Algiers',
      ];

      for (const seance of seances) {
        const seanceEdt =
          singleEdt ?? ctx.maps.edts.get(getSeanceEdtId(seance) ?? '') ?? fallbackEdt;
        if (!seanceEdt) continue;

        const mod = ctx.maps.modules.get(seance.module_id);
        const grp = seance.groupe_id ? ctx.maps.groupes.get(seance.groupe_id) : undefined;
        const sec = ctx.maps.sections.get(seance.section_id || seanceEdt.section_id || '');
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

        const dateStr = resolveFirstSeanceDateStr(seance, seanceEdt);
        const { start, end } = resolveSeanceTimes(seance);
        const untilStr =
          (seanceEdt.date_fin || SEMESTER_END_DATE).slice(0, 10).replace(/-/g, '') + 'T235959Z';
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
          `RRULE:FREQ=WEEKLY;UNTIL=${untilStr}`,
          foldIcsLine(`SUMMARY:${escapeIcsText(summary)}`),
          foldIcsLine(`LOCATION:${escapeIcsText(location)}`),
          foldIcsLine(`DESCRIPTION:${escapeIcsText(description)}`),
          'END:VEVENT'
        );
      }

      lines.push('END:VCALENDAR', '');

      const safeCode = isAllMode
        ? req.user?.role === ROLES.A2_ENSEIGNANT
          ? 'enseignant'
          : 'planning'
        : (singleEdt?.code || id).replace(/[^A-Za-z0-9._-]/g, '_');
      const filename = `ittar-edt-${safeCode}.ics`;
      res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.send(lines.join('\r\n'));
    } catch (err) {
      return next(err);
    }
  }
);

function findDateForDayInWeek(weekStart: string, weekEnd: string, jourSemaine: string): string | null {
  const dates = generateSemesterOccurrenceDates(weekStart, weekEnd, jourSemaine);
  return dates[0] ?? null;
}

function getWeekdayNameFromIso(isoDate: string): string | null {
  const ms = Date.parse(`${isoDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(ms)) return null;
  const wd = new Date(ms).getUTCDay();
  const entry = Object.entries(DAY_TO_UTC_WEEKDAY).find(([, num]) => num === wd);
  return entry ? entry[0] : null;
}

async function sendWeekChangeNotifications(params: {
  recipientIds: string[];
  titre: string;
  message: string;
  type: string;
  severite?: 'INFO' | 'WARNING' | 'URGENT';
  metadata: Record<string, unknown>;
}): Promise<number> {
  const uniqueIds = Array.from(new Set(params.recipientIds.filter(Boolean)));
  if (uniqueIds.length === 0) return 0;
  const now = new Date().toISOString();
  const entries: Notification[] = uniqueIds.map((destId) => ({
    id: crypto.randomUUID(),
    destinataire_id: destId,
    titre: params.titre,
    message: params.message,
    type: params.type,
    severite: params.severite ?? 'WARNING',
    lu: false,
    lue: false,
    lien_action: '/portal?tab=timetable',
    metadata: params.metadata,
    lue_a: null,
    created_at: now,
  }));

  if (isSupabaseActive() && supabaseAdmin) {
    await supabaseAdmin.from('notifications').insert(
      entries.map((n) => ({
        id: n.id,
        destinataire_id: n.destinataire_id,
        titre: n.titre,
        message: n.message,
        type: n.type,
        severite: n.severite,
        lue: false,
        lien_action: n.lien_action,
        metadata: n.metadata ?? {},
        created_at: n.created_at,
      }))
    );
    invalidateCache('table:notifications');
  } else {
    store.notifications.push(...entries);
  }
  return entries.length;
}

/**
 * GET /api/edt/:id/week-view?week_start=YYYY-MM-DD&week_end=YYYY-MM-DD
 * Returns the effective sessions for a specific semester week, merging occurrence-level
 * overrides, cancellations, punctual additions, and rattrapages.
 */
router.get(
  '/:id/week-view',
  authenticateJWT,
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const isAllMode = id.trim().toLowerCase() === 'all';
      const weekStart =
        typeof req.query.week_start === 'string' && /^\d{4}-\d{2}-\d{2}/.test(req.query.week_start.trim())
          ? req.query.week_start.trim().slice(0, 10)
          : '';
      const weekEnd =
        typeof req.query.week_end === 'string' && /^\d{4}-\d{2}-\d{2}/.test(req.query.week_end.trim())
          ? req.query.week_end.trim().slice(0, 10)
          : '';

      if (!weekStart || !weekEnd || weekStart > weekEnd) {
        return res.status(400).json({
          error: 'week_start et week_end (YYYY-MM-DD) valides sont requis.',
        });
      }

      const [ctx, allOccurrences] = await Promise.all([
        loadTimetableContext(),
        loadCachedOccurrences(),
      ]);

      const singleEdt = isAllMode ? undefined : ctx.maps.edts.get(id);
      if (!isAllMode && !singleEdt) {
        return res.status(404).json({ error: `Emploi du temps '${id}' introuvable` });
      }
      if (singleEdt && !canUserAccessEdt(singleEdt, req.user!, ctx.departements, ctx.groupes)) {
        return res.status(403).json({ error: 'Accès refusé à cet emploi du temps' });
      }

      const visibleSeances = filterVisibleSeances(
        ctx.seances,
        ctx.edts,
        req.user!,
        ctx.groupes,
        ctx.departements
      ).filter((s) => isAllMode || getSeanceEdtId(s) === id);

      const visibleSeanceIds = new Set(visibleSeances.map((s) => s.id));
      const weekOccBySeance = new Map<string, SeanceOccurrence>();
      for (const occ of allOccurrences) {
        if (!visibleSeanceIds.has(occ.seance_id)) continue;
        const d = occ.date_seance.slice(0, 10);
        if (d >= weekStart && d <= weekEnd) {
          weekOccBySeance.set(occ.seance_id, occ);
        }
      }

      const holidayDates = new Set(
        (store.calendrier_universitaire?.jours_feries ?? []).map((h) => h.date.slice(0, 10))
      );
      const vacancesList = store.calendrier_universitaire?.vacances ?? [];
      const isDateInVacation = (d: string) =>
        vacancesList.some((v) => d >= v.debut.slice(0, 10) && d <= v.fin.slice(0, 10));
      const ramadanDeb = store.calendrier_universitaire?.ramadan_debut?.slice(0, 10) ?? null;
      const ramadanFin = store.calendrier_universitaire?.ramadan_fin?.slice(0, 10) ?? null;
      const isDateInRamadan = (d: string) => Boolean(ramadanDeb && ramadanFin && d >= ramadanDeb && d <= ramadanFin);
      const resolveGridsForDept = (deptId?: string | null) => ({
        normalGrid: store.grilles_horaires.find(
          (g) => (!deptId || g.departement_id === deptId) && g.type === 'NORMALE'
        ),
        ramadanGrid: store.grilles_horaires.find(
          (g) => (!deptId || g.departement_id === deptId) && g.type === 'RAMADAN'
        ),
      });

      const resolvedSeances: Array<Record<string, unknown>> = [];
      const cancelledOccurrences: Array<Record<string, unknown>> = [];

      for (const s of visibleSeances) {
        if (s.statut === 'ANNULEE' || s.archivee) continue;
        const occ = weekOccBySeance.get(s.id);

        if (s.est_ponctuelle || s.statut === 'RATTRAPAGE') {
          const targetDate = occ?.date_seance?.slice(0, 10) ?? s.date_seance?.slice(0, 10) ?? '';
          if (!targetDate || targetDate < weekStart || targetDate > weekEnd) continue;
          if (holidayDates.has(targetDate) || isDateInVacation(targetDate)) continue;
          if (occ?.statut === 'ANNULEE') {
            cancelledOccurrences.push({
              ...enrichSeanceRecord(s, ctx.maps),
              occurrence_id: occ.id,
              date_seance: targetDate,
              occurrence_statut: occ.statut,
              motif_modification: occ.motif_modification ?? occ.motif_annulation ?? null,
            });
            continue;
          }
          const effectiveSeance: Seance = occ
            ? {
                ...s,
                jour_semaine: occ.jour_semaine,
                creneau_horaire: occ.creneau_horaire,
                heure_debut: occ.heure_debut ?? s.heure_debut,
                heure_fin: occ.heure_fin ?? s.heure_fin,
                salle_code: occ.salle_code,
                enseignant_id: occ.enseignant_id,
                date_seance: targetDate,
              }
            : s;
          resolvedSeances.push({
            ...enrichSeanceRecord(effectiveSeance, ctx.maps),
            occurrence_id: occ?.id ?? null,
            date_seance: targetDate,
            occurrence_statut: occ?.statut ?? 'PLANIFIEE',
            est_modifiee: Boolean(occ?.est_modifiee),
            est_ajout_ponctuel: Boolean(s.est_ponctuelle || occ?.est_ajout_ponctuel),
            motif_modification: occ?.motif_modification ?? null,
          });
          continue;
        }

        // Recurring weekly template
        const fallbackDate = findDateForDayInWeek(
          weekStart,
          weekEnd,
          s.jour_semaine ?? 'DIMANCHE'
        );
        if (occ) {
          if (occ.statut === 'ANNULEE') {
            cancelledOccurrences.push({
              ...enrichSeanceRecord(s, ctx.maps),
              occurrence_id: occ.id,
              date_seance: occ.date_seance.slice(0, 10),
              occurrence_statut: occ.statut,
              motif_modification: occ.motif_modification ?? occ.motif_annulation ?? null,
            });
            continue;
          }
          const overridden: Seance = {
            ...s,
            jour_semaine: occ.jour_semaine,
            creneau_horaire: occ.creneau_horaire,
            heure_debut: occ.heure_debut ?? s.heure_debut,
            heure_fin: occ.heure_fin ?? s.heure_fin,
            salle_code: occ.salle_code,
            enseignant_id: occ.enseignant_id,
            date_seance: occ.date_seance.slice(0, 10),
          };
          resolvedSeances.push({
            ...enrichSeanceRecord(overridden, ctx.maps),
            occurrence_id: occ.id,
            date_seance: occ.date_seance.slice(0, 10),
            occurrence_statut: occ.statut,
            est_modifiee: Boolean(occ.est_modifiee),
            est_ajout_ponctuel: Boolean(occ.est_ajout_ponctuel),
            motif_modification: occ.motif_modification ?? null,
          });
        } else if (fallbackDate) {
          if (holidayDates.has(fallbackDate) || isDateInVacation(fallbackDate)) continue;
          const inRamadan = isDateInRamadan(fallbackDate);
          const seanceDeptId =
            singleEdt?.departement_id ??
            ctx.maps.edts.get(getSeanceEdtId(s) ?? '')?.departement_id ??
            ctx.maps.modules.get(s.module_id)?.departement_id ??
            null;
          const { normalGrid, ramadanGrid } = resolveGridsForDept(seanceDeptId);
          const slotIdx = normalGrid?.creneaux.findIndex((c) => c.label === s.creneau_horaire) ?? -1;
          const ramadanSlot =
            inRamadan && ramadanGrid && slotIdx >= 0 ? ramadanGrid.creneaux[slotIdx] : undefined;
          const mappedSeance: Seance = ramadanSlot
            ? {
                ...s,
                date_seance: fallbackDate,
                creneau_horaire: ramadanSlot.label,
                heure_debut: ramadanSlot.debut,
                heure_fin: ramadanSlot.fin,
              }
            : { ...s, date_seance: fallbackDate };
          resolvedSeances.push({
            ...enrichSeanceRecord(mappedSeance, ctx.maps),
            occurrence_id: null,
            date_seance: fallbackDate,
            occurrence_statut: 'PLANIFIEE',
            type_grille: inRamadan ? 'RAMADAN' : 'NORMALE',
            est_modifiee: false,
            est_ajout_ponctuel: false,
            motif_modification: null,
          });
        }
      }

      return res.json({
        edt_id: id,
        week_start: weekStart,
        week_end: weekEnd,
        seances: resolvedSeances,
        cancelled_occurrences: cancelledOccurrences,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * PATCH /api/edt/:id/week-seance
 * Allows N1_CHEF_DEPT to edit or cancel a single week occurrence without altering other weeks,
 * even when the EDT is PUBLIE, and notifies both teacher(s) and concerned students.
 */
router.patch(
  '/:id/week-seance',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      return await withTimetableWriteLock(async () => {
        const { id } = req.params;
        const body = (req.body ?? {}) as Record<string, unknown>;
        const occurrenceId =
          typeof body.occurrence_id === 'string' && body.occurrence_id.trim()
            ? body.occurrence_id.trim()
            : null;
        const seanceId =
          typeof body.seance_id === 'string' && body.seance_id.trim()
            ? body.seance_id.trim()
            : '';
        const originalDate =
          typeof body.original_date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(body.original_date.trim())
            ? body.original_date.trim().slice(0, 10)
            : null;
        const weekStart =
          typeof body.week_start === 'string' && /^\d{4}-\d{2}-\d{2}/.test(body.week_start.trim())
            ? body.week_start.trim().slice(0, 10)
            : null;
        const weekEnd =
          typeof body.week_end === 'string' && /^\d{4}-\d{2}-\d{2}/.test(body.week_end.trim())
            ? body.week_end.trim().slice(0, 10)
            : null;

        const [ctx, occurrences] = await Promise.all([
          loadTimetableContext(),
          loadCachedOccurrences(),
        ]);
        const edt = ctx.maps.edts.get(id);
        if (!edt) {
          return res.status(404).json({ error: `Emploi du temps '${id}' introuvable` });
        }
        const ownership = assertN1OwnsEdt(edt, req.user!);
        if (!ownership.ok) {
          return res.status(ownership.status).json({ error: ownership.error });
        }

        let targetOcc = occurrenceId
          ? occurrences.find((o) => o.id === occurrenceId)
          : undefined;
        const targetSeanceId = targetOcc?.seance_id ?? seanceId;
        const seance = ctx.seances.find((s) => s.id === targetSeanceId);
        if (!seance || getSeanceEdtId(seance) !== id) {
          return res.status(404).json({ error: 'Séance introuvable dans cet emploi du temps' });
        }

        if (!targetOcc && weekStart && weekEnd) {
          targetOcc = occurrences.find((o) => {
            if (o.seance_id !== seance.id) return false;
            const d = o.date_seance.slice(0, 10);
            return d >= weekStart && d <= weekEnd;
          });
        }
        if (!targetOcc && originalDate) {
          targetOcc = occurrences.find(
            (o) => o.seance_id === seance.id && o.date_seance.slice(0, 10) === originalDate
          );
        }

        const baseDate =
          targetOcc?.date_seance?.slice(0, 10) ??
          originalDate ??
          (!seance.est_ponctuelle && weekStart && weekEnd
            ? findDateForDayInWeek(weekStart, weekEnd, seance.jour_semaine ?? 'DIMANCHE')
            : null) ??
          seance.date_seance?.slice(0, 10) ??
          (weekStart && weekEnd
            ? findDateForDayInWeek(weekStart, weekEnd, seance.jour_semaine ?? 'DIMANCHE')
            : null);

        if (!baseDate) {
          return res.status(400).json({
            error: 'occurrence_id ou original_date (ou week_start/week_end) requis.',
          });
        }

        const nextStatut =
          typeof body.statut === 'string' && body.statut.trim().toUpperCase() === 'ANNULEE'
            ? 'ANNULEE'
            : 'PLANIFIEE';

        let nextDay =
          typeof body.jour_semaine === 'string' && body.jour_semaine.trim()
            ? normalizeDay(body.jour_semaine)
            : normalizeDay(targetOcc?.jour_semaine ?? seance.jour_semaine ?? 'DIMANCHE');

        let nextDate =
          typeof body.date_seance === 'string' && /^\d{4}-\d{2}-\d{2}/.test(body.date_seance.trim())
            ? body.date_seance.trim().slice(0, 10)
            : null;

        if (!nextDate) {
          if (
            nextDay !== normalizeDay(targetOcc?.jour_semaine ?? seance.jour_semaine ?? '') &&
            weekStart &&
            weekEnd
          ) {
            nextDate = findDateForDayInWeek(weekStart, weekEnd, nextDay) ?? baseDate;
          } else {
            nextDate = baseDate;
          }
        } else {
          const derivedDay = getWeekdayNameFromIso(nextDate);
          if (derivedDay) nextDay = derivedDay;
        }

        const nextSlot =
          typeof body.creneau_horaire === 'string' && body.creneau_horaire.trim()
            ? normalizeSlotString(body.creneau_horaire)
            : normalizeSlotString(targetOcc?.creneau_horaire ?? seance.creneau_horaire ?? '08:00-09:30');
        const nextRoom =
          typeof body.salle_code === 'string' && body.salle_code.trim()
            ? body.salle_code.trim().toUpperCase()
            : (targetOcc?.salle_code ?? seance.salle_code).trim().toUpperCase();
        const prevTeacherId = targetOcc?.enseignant_id ?? seance.enseignant_id;
        const nextTeacherId =
          typeof body.enseignant_id === 'string' && body.enseignant_id.trim()
            ? body.enseignant_id.trim()
            : prevTeacherId;
        const motifModification =
          typeof body.motif_modification === 'string' && body.motif_modification.trim()
            ? body.motif_modification.trim()
            : null;

        const seanceType = (seance.type ?? 'CM') as 'CM' | 'TD' | 'TP' | 'EMD';
        const mod = ctx.maps.modules.get(seance.module_id);
        const parsedSlot = parseSlotToMinutes(nextSlot);

        if (nextStatut !== 'ANNULEE') {
          if (!isWorkingDay(nextDay)) {
            return res.status(400).json({
              error:
                nextDay === 'VENDREDI'
                  ? 'Le vendredi est un jour férié. Jours ouvrables : Samedi à Jeudi.'
                  : `Jour invalide '${nextDay}'.`,
            });
          }
          if (!parsedSlot || !isValidTimetableSlot(nextSlot)) {
            return res.status(400).json({
              error: 'Créneau horaire invalide (plage autorisée : 08:00-22:00)',
            });
          }

          const nextTeacher = ctx.maps.utilisateurs.get(nextTeacherId);
          if (!nextTeacher || nextTeacher.role !== ROLES.A2_ENSEIGNANT) {
            return res.status(400).json({ error: 'Enseignant invalide.' });
          }
          if (mod) {
            const specCheck = isTeacherCompatibleWithModule(nextTeacher, mod);
            if (!specCheck.ok) return res.status(400).json({ error: specCheck.reason });
            const modLink = ctx.moduleEnseignants.find(
              (me) => me.module_id === mod.id && me.enseignant_id === nextTeacherId
            );
            if (!modLink) {
              return res.status(400).json({
                error: `${nextTeacher.nom_complet} n'est pas affecté(e) au module ${mod.code}.`,
              });
            }
            const rankCheck = canTeacherTeachSeanceType(nextTeacher, seanceType, modLink);
            if (!rankCheck.ok) return res.status(400).json({ error: rankCheck.reason });
          }

          const deptAttributions = store.attributions_salles.filter(
            (a) => a.departement_id === (edt.departement_id ?? mod?.departement_id ?? '')
          );
          if (
            deptAttributions.length > 0 &&
            !deptAttributions.some((a) => a.salle_code.toUpperCase() === nextRoom)
          ) {
            return res.status(409).json({
              error: `Refus C-02 / RG-05 : la salle ${nextRoom} n'est pas attribuée à ce département.`,
              resource: 'SALLE',
              reasonCode: 'ROOM_NOT_ALLOCATED',
            });
          }

          const r13 = await checkRoomAvailability(nextRoom, nextDay, nextSlot);
          if (r13.status === 'NOT_FOUND') {
            return res.status(404).json({ error: r13.reason ?? `Salle '${nextRoom}' introuvable` });
          }
          if (r13.status === 'MAINTENANCE') {
            return res.status(409).json({
              error: 'Salle en maintenance (R13) : réservation impossible.',
              resource: 'SALLE',
              reasonCode: 'MAINTENANCE',
            });
          }

          const salleObj = ctx.maps.salles.get(nextRoom);
          if (salleObj) {
            const roomTypeCheck = isRoomCompatibleWithSeanceType(seanceType, salleObj.type);
            if (!roomTypeCheck.ok) {
              return res.status(409).json({ error: roomTypeCheck.reason, resource: 'SALLE' });
            }
            const reqCap = getRequiredCapacity(
              seanceType,
              seance.section_id || edt.section_id || '',
              seance.groupe_id,
              ctx.groupes
            );
            if (salleObj.capacite < reqCap) {
              return res.status(409).json({
                error: `Capacité insuffisante : ${salleObj.code} (${salleObj.capacite} places) < ${reqCap}`,
                resource: 'SALLE',
              });
            }
          }

          const conflicts = detectOccurrenceConflicts(
            ctx.seances,
            occurrences,
            {
              emploi_du_temps_id: id,
              section_id: seance.section_id || edt.section_id || '',
              module_id: seance.module_id,
              type: seanceType,
              groupe_id: seance.groupe_id,
              enseignant_id: nextTeacherId,
              salle_code: nextRoom,
              jour_semaine: nextDay,
              creneau_horaire: nextSlot,
              date_seance: nextDate,
              excludeOccurrenceId: targetOcc?.id,
              excludeSeanceId: seance.id,
            },
            ctx.maps
          );
          if (conflicts.length > 0) {
            return res.status(409).json({
              error: conflicts[0].message,
              resource: conflicts[0].resource,
              reasonCode: conflicts[0].reasonCode,
              conflicts,
            });
          }
        }

        const now = new Date().toISOString();
        const savedOcc: SeanceOccurrence = {
          id: targetOcc?.id ?? crypto.randomUUID(),
          seance_id: seance.id,
          emploi_du_temps_id: id,
          section_id: seance.section_id || edt.section_id || '',
          module_id: seance.module_id,
          groupe_id: seance.groupe_id,
          type: seance.type ?? 'CM',
          date_seance: nextDate,
          jour_semaine: nextDay,
          creneau_horaire: nextSlot,
          heure_debut: parsedSlot?.startStr ?? targetOcc?.heure_debut ?? seance.heure_debut ?? '08:00',
          heure_fin: parsedSlot?.endStr ?? targetOcc?.heure_fin ?? seance.heure_fin ?? '09:30',
          salle_code: nextRoom,
          enseignant_id: nextTeacherId,
          statut: nextStatut,
          est_modifiee: true,
          est_ajout_ponctuel: targetOcc?.est_ajout_ponctuel ?? Boolean(seance.est_ponctuelle),
          motif_modification: motifModification,
          motif_annulation: nextStatut === 'ANNULEE' ? motifModification : null,
          modifie_par: req.user?.id ?? null,
          created_at: targetOcc?.created_at ?? now,
          updated_at: now,
        };

        if (isSupabaseActive() && supabaseAdmin) {
          if (targetOcc) {
            const { data, error } = await supabaseAdmin
              .from('seance_occurrences')
              .update({
                date_seance: savedOcc.date_seance,
                jour_semaine: savedOcc.jour_semaine,
                creneau_horaire: savedOcc.creneau_horaire,
                heure_debut: savedOcc.heure_debut,
                heure_fin: savedOcc.heure_fin,
                salle_code: savedOcc.salle_code,
                enseignant_id: savedOcc.enseignant_id,
                statut: savedOcc.statut,
                est_modifiee: true,
                motif_modification: savedOcc.motif_modification,
                motif_annulation: savedOcc.motif_annulation,
                modifie_par: savedOcc.modifie_par,
              })
              .eq('id', targetOcc.id)
              .select('*')
              .single();
            if (error) return res.status(500).json({ error: error.message });
            Object.assign(savedOcc, data);
          } else {
            const { data, error } = await supabaseAdmin
              .from('seance_occurrences')
              .upsert(
                {
                  id: savedOcc.id,
                  seance_id: savedOcc.seance_id,
                  emploi_du_temps_id: savedOcc.emploi_du_temps_id,
                  section_id: savedOcc.section_id,
                  module_id: savedOcc.module_id,
                  groupe_id: savedOcc.groupe_id,
                  type: savedOcc.type,
                  date_seance: savedOcc.date_seance,
                  jour_semaine: savedOcc.jour_semaine,
                  creneau_horaire: savedOcc.creneau_horaire,
                  heure_debut: savedOcc.heure_debut,
                  heure_fin: savedOcc.heure_fin,
                  salle_code: savedOcc.salle_code,
                  enseignant_id: savedOcc.enseignant_id,
                  statut: savedOcc.statut,
                  est_modifiee: true,
                  est_ajout_ponctuel: savedOcc.est_ajout_ponctuel,
                  motif_modification: savedOcc.motif_modification,
                  motif_annulation: savedOcc.motif_annulation,
                  modifie_par: savedOcc.modifie_par,
                },
                { onConflict: 'seance_id,date_seance' }
              )
              .select('*')
              .single();
            if (error) return res.status(500).json({ error: error.message });
            Object.assign(savedOcc, data);
          }
          invalidateCache('table:seance_occurrences');
        } else {
          const idx = store.seance_occurrences.findIndex((o) => o.id === savedOcc.id);
          if (idx >= 0) {
            store.seance_occurrences[idx] = savedOcc;
          } else {
            store.seance_occurrences.push(savedOcc);
          }
        }

        await logAudit({
          entiteType: 'SEANCE_OCCURRENCE',
          entiteId: savedOcc.id,
          action: nextStatut === 'ANNULEE' ? 'CANCEL_WEEK_OCCURRENCE' : 'UPDATE_WEEK_OCCURRENCE',
          acteurId: req.user?.id ?? null,
          details: {
            edt_id: id,
            seance_id: seance.id,
            original_date: baseDate,
            date_seance: savedOcc.date_seance,
            jour_semaine: savedOcc.jour_semaine,
            creneau_horaire: savedOcc.creneau_horaire,
            salle_code: savedOcc.salle_code,
            enseignant_id: savedOcc.enseignant_id,
            statut: savedOcc.statut,
            motif_modification: motifModification,
          },
        });

        let notifiedTeachersCount = 0;
        let notifiedStudentsCount = 0;
        if (edt.statut === 'PUBLIE') {
          const modLabel = mod?.code ?? seance.module_id;
          const summaryMsg =
            nextStatut === 'ANNULEE'
              ? `La séance ${seanceType} ${modLabel} du ${baseDate} (${seance.creneau_horaire ?? ''}) est annulée pour cette semaine.${motifModification ? ` Motif : ${motifModification}` : ''}`
              : `Séance ${seanceType} ${modLabel} modifiée pour le ${savedOcc.date_seance} (${savedOcc.jour_semaine} ${savedOcc.creneau_horaire} · ${savedOcc.salle_code}).${motifModification ? ` Motif : ${motifModification}` : ''}`;

          const teacherRecipients = [nextTeacherId];
          if (prevTeacherId && prevTeacherId !== nextTeacherId) {
            teacherRecipients.push(prevTeacherId);
          }
          notifiedTeachersCount = await sendWeekChangeNotifications({
            recipientIds: teacherRecipients,
            titre:
              nextStatut === 'ANNULEE'
                ? `Séance annulée (${modLabel} · ${baseDate})`
                : `Modification ponctuelle (${modLabel} · ${savedOcc.date_seance})`,
            message: summaryMsg,
            type: nextStatut === 'ANNULEE' ? 'SEANCE_WEEK_CANCELLED' : 'SEANCE_WEEK_MODIFIED',
            severite: 'WARNING',
            metadata: {
              edt_id: id,
              seance_id: seance.id,
              occurrence_id: savedOcc.id,
              date_seance: savedOcc.date_seance,
            },
          });

          const studentIds = await getSeanceRecipientStudentIds(seance, ctx.groupes);
          notifiedStudentsCount = await sendWeekChangeNotifications({
            recipientIds: studentIds,
            titre:
              nextStatut === 'ANNULEE'
                ? `Séance annulée (${modLabel} · ${baseDate})`
                : `Changement d'horaire/salle (${modLabel} · ${savedOcc.date_seance})`,
            message: summaryMsg,
            type: nextStatut === 'ANNULEE' ? 'SEANCE_WEEK_CANCELLED' : 'SEANCE_WEEK_MODIFIED',
            severite: 'WARNING',
            metadata: {
              edt_id: id,
              seance_id: seance.id,
              occurrence_id: savedOcc.id,
              date_seance: savedOcc.date_seance,
            },
          });
        }

        return res.json({
          seance: {
            ...enrichSeanceRecord(
              {
                ...seance,
                jour_semaine: savedOcc.jour_semaine,
                creneau_horaire: savedOcc.creneau_horaire,
                salle_code: savedOcc.salle_code,
                enseignant_id: savedOcc.enseignant_id,
                statut: savedOcc.statut,
                date_seance: savedOcc.date_seance,
              },
              ctx.maps
            ),
            occurrence_id: savedOcc.id,
            original_date: baseDate,
            est_modifiee: savedOcc.est_modifiee,
            est_ajout_ponctuel: savedOcc.est_ajout_ponctuel,
            motif_modification: savedOcc.motif_modification,
          },
          occurrence: savedOcc,
          notifiedTeachersCount,
          notifiedStudentsCount,
        });
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/edt/:id/week-seances
 * Adds a punctual session for ONE specific week of the semester (even if EDT is PUBLIE),
 * checking date-aware conflicts and notifying teacher & students.
 */
router.post(
  '/:id/week-seances',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      return await withTimetableWriteLock(async () => {
        const { id } = req.params;
        const body = (req.body ?? {}) as Record<string, unknown>;
        const module_id = typeof body.module_id === 'string' ? body.module_id.trim() : '';
        const rawGroupeId = typeof body.groupe_id === 'string' ? body.groupe_id.trim() : '';
        const enseignant_id =
          typeof body.enseignant_id === 'string' ? body.enseignant_id.trim() : '';
        const salle_code =
          typeof body.salle_code === 'string' ? body.salle_code.trim().toUpperCase() : '';
        const rawType = typeof body.type === 'string' ? body.type.trim().toUpperCase() : 'CM';
        const creneau_horaire =
          typeof body.creneau_horaire === 'string'
            ? normalizeSlotString(body.creneau_horaire)
            : '';
        const date_seance =
          typeof body.date_seance === 'string' && /^\d{4}-\d{2}-\d{2}/.test(body.date_seance.trim())
            ? body.date_seance.trim().slice(0, 10)
            : '';
        let jour_semaine =
          typeof body.jour_semaine === 'string' ? normalizeDay(body.jour_semaine) : '';
        const weekStart =
          typeof body.week_start === 'string' && /^\d{4}-\d{2}-\d{2}/.test(body.week_start.trim())
            ? body.week_start.trim().slice(0, 10)
            : '';
        const weekEnd =
          typeof body.week_end === 'string' && /^\d{4}-\d{2}-\d{2}/.test(body.week_end.trim())
            ? body.week_end.trim().slice(0, 10)
            : '';
        const motifModification =
          typeof body.motif_modification === 'string' && body.motif_modification.trim()
            ? body.motif_modification.trim()
            : null;

        let resolvedDate = date_seance;
        if (!resolvedDate && jour_semaine && weekStart && weekEnd) {
          resolvedDate = findDateForDayInWeek(weekStart, weekEnd, jour_semaine) ?? '';
        }
        if (resolvedDate && !jour_semaine) {
          jour_semaine = getWeekdayNameFromIso(resolvedDate) ?? '';
        }

        if (!module_id || !enseignant_id || !salle_code || !jour_semaine || !creneau_horaire || !resolvedDate) {
          return res.status(400).json({
            error:
              'Champs requis manquants : module_id, enseignant_id, salle_code, jour_semaine, creneau_horaire et date_seance sont obligatoires.',
          });
        }

        if (rawType !== 'CM' && rawType !== 'TD' && rawType !== 'TP' && rawType !== 'EMD') {
          return res.status(400).json({ error: "Le type doit être 'CM', 'TD', 'TP' ou 'EMD'" });
        }
        const type: 'CM' | 'TD' | 'TP' | 'EMD' = rawType;

        if (!isWorkingDay(jour_semaine)) {
          return res.status(400).json({
            error:
              jour_semaine === 'VENDREDI'
                ? 'Le vendredi est un jour férié. Jours ouvrables : Samedi à Jeudi.'
                : `Jour invalide '${jour_semaine}'.`,
          });
        }
        const expectedDay = getWeekdayNameFromIso(resolvedDate);
        if (expectedDay && expectedDay !== jour_semaine) {
          return res.status(400).json({
            error: `La date ${resolvedDate} ne correspond pas au jour ${jour_semaine}.`,
          });
        }

        const parsedSlot = parseSlotToMinutes(creneau_horaire);
        if (!parsedSlot || !isValidTimetableSlot(creneau_horaire)) {
          return res.status(400).json({
            error: 'Créneau horaire invalide (plage autorisée : 08:00-22:00)',
          });
        }

        const [ctx, occurrences] = await Promise.all([
          loadTimetableContext(),
          loadCachedOccurrences(),
        ]);
        const edt = ctx.maps.edts.get(id);
        if (!edt) {
          return res.status(404).json({ error: `Emploi du temps '${id}' introuvable` });
        }
        const ownership = assertN1OwnsEdt(edt, req.user!);
        if (!ownership.ok) {
          return res.status(ownership.status).json({ error: ownership.error });
        }

        const mod = ctx.maps.modules.get(module_id);
        if (!mod) {
          return res.status(404).json({ error: `Module '${module_id}' introuvable` });
        }
        if (edt.departement_id && mod.departement_id !== edt.departement_id) {
          return res.status(400).json({ error: "Ce module n'appartient pas au département." });
        }
        if (
          (type === 'CM' && mod.has_cm === false) ||
          (type === 'TD' && mod.has_td === false) ||
          (type === 'TP' && mod.has_tp === false)
        ) {
          return res.status(400).json({
            error: `Le module ${mod.code} ne comporte pas de séances de type ${type}.`,
          });
        }
        if (edt.semestre_id) {
          const semModLinks = ctx.semestreModules.filter((sm) => sm.semestre_id === edt.semestre_id);
          if (semModLinks.length > 0 && !semModLinks.some((sm) => sm.module_id === module_id)) {
            return res.status(400).json({
              error: `Le module ${mod.code} n'est pas inscrit dans ce semestre.`,
            });
          }
        }

        const sectionId = edt.section_id ?? '';
        let groupe_id: string | null = null;
        if (type !== 'CM' && type !== 'EMD') {
          if (!rawGroupeId) {
            return res.status(400).json({ error: `Un groupe cible est obligatoire pour une séance ${type}` });
          }
          const grp = ctx.maps.groupes.get(rawGroupeId);
          if (!grp || (sectionId && grp.section_id !== sectionId)) {
            return res.status(400).json({ error: 'Groupe invalide pour cette section.' });
          }
          groupe_id = grp.id;
        }

        const teacher = ctx.maps.utilisateurs.get(enseignant_id);
        if (!teacher || teacher.role !== ROLES.A2_ENSEIGNANT) {
          return res.status(400).json({ error: 'Enseignant invalide.' });
        }
        const specCheck = isTeacherCompatibleWithModule(teacher, mod);
        if (!specCheck.ok) return res.status(400).json({ error: specCheck.reason });

        const modLink = ctx.moduleEnseignants.find(
          (me) => me.module_id === module_id && me.enseignant_id === enseignant_id
        );
        if (!modLink) {
          return res.status(400).json({
            error: `${teacher.nom_complet} n'est pas affecté(e) au module ${mod.code}.`,
          });
        }
        const rankCheck = canTeacherTeachSeanceType(teacher, type, modLink);
        if (!rankCheck.ok) return res.status(400).json({ error: rankCheck.reason });

        const deptAttributions = store.attributions_salles.filter(
          (a) => a.departement_id === (edt.departement_id ?? mod.departement_id)
        );
        if (
          deptAttributions.length > 0 &&
          !deptAttributions.some((a) => a.salle_code.toUpperCase() === salle_code)
        ) {
          return res.status(409).json({
            error: `Refus C-02 / RG-05 : la salle ${salle_code} n'est pas attribuée à ce département.`,
            resource: 'SALLE',
            reasonCode: 'ROOM_NOT_ALLOCATED',
          });
        }

        const r13 = await checkRoomAvailability(salle_code, jour_semaine, creneau_horaire);
        if (r13.status === 'NOT_FOUND') {
          return res.status(404).json({ error: r13.reason ?? `Salle '${salle_code}' introuvable` });
        }
        if (r13.status === 'MAINTENANCE') {
          return res.status(409).json({
            error: 'Salle en maintenance (R13) : réservation impossible.',
            resource: 'SALLE',
          });
        }

        const salleObj = ctx.maps.salles.get(salle_code);
        if (salleObj) {
          const roomTypeCheck = isRoomCompatibleWithSeanceType(type, salleObj.type);
          if (!roomTypeCheck.ok) {
            return res.status(409).json({ error: roomTypeCheck.reason, resource: 'SALLE' });
          }
          const reqCap = getRequiredCapacity(type, sectionId, groupe_id, ctx.groupes);
          if (salleObj.capacite < reqCap) {
            return res.status(409).json({
              error: `Capacité insuffisante : ${salleObj.code} (${salleObj.capacite} places) < ${reqCap}`,
              resource: 'SALLE',
            });
          }
        }

        const conflicts = detectOccurrenceConflicts(
          ctx.seances,
          occurrences,
          {
            emploi_du_temps_id: id,
            section_id: sectionId,
            module_id,
            type,
            groupe_id,
            enseignant_id,
            salle_code,
            jour_semaine,
            creneau_horaire,
            date_seance: resolvedDate,
          },
          ctx.maps
        );
        if (conflicts.length > 0) {
          return res.status(409).json({
            error: conflicts[0].message,
            resource: conflicts[0].resource,
            reasonCode: conflicts[0].reasonCode,
            conflicts,
          });
        }

        const now = new Date().toISOString();
        const newSeanceId = crypto.randomUUID();
        const seanceStatut = edt.statut === 'PUBLIE' ? 'PUBLIEE' : 'BROUILLON';
        const r13Verifie = !(r13.status === 'MODE_DEGRADE' || r13.modeDegrade);

        const newSeance: Seance = {
          id: newSeanceId,
          emploi_id: id,
          emploi_du_temps_id: id,
          section_id: sectionId,
          module_id,
          groupe_id,
          enseignant_id,
          salle_code,
          type,
          jour_semaine,
          creneau_horaire,
          heure_debut: parsedSlot.startStr,
          heure_fin: parsedSlot.endStr,
          date_seance: resolvedDate,
          statut: seanceStatut,
          r13_verifie: r13Verifie,
          qr_actif: false,
          est_ponctuelle: true,
          created_at: now,
          updated_at: now,
        };

        const newOcc: SeanceOccurrence = {
          id: crypto.randomUUID(),
          seance_id: newSeanceId,
          emploi_du_temps_id: id,
          section_id: sectionId,
          module_id,
          groupe_id,
          type,
          date_seance: resolvedDate,
          jour_semaine,
          creneau_horaire,
          heure_debut: parsedSlot.startStr,
          heure_fin: parsedSlot.endStr,
          salle_code,
          enseignant_id,
          statut: 'PLANIFIEE',
          est_modifiee: false,
          est_ajout_ponctuel: true,
          motif_modification: motifModification,
          modifie_par: req.user?.id ?? null,
          created_at: now,
          updated_at: now,
        };

        if (isSupabaseActive() && supabaseAdmin) {
          const { data: sData, error: sErr } = await supabaseAdmin
            .from('seances')
            .insert({
              id: newSeance.id,
              emploi_du_temps_id: newSeance.emploi_du_temps_id,
              section_id: newSeance.section_id,
              module_id: newSeance.module_id,
              groupe_id: newSeance.groupe_id,
              enseignant_id: newSeance.enseignant_id,
              salle_code: newSeance.salle_code,
              type: newSeance.type,
              statut: newSeance.statut,
              jour_semaine: newSeance.jour_semaine,
              creneau_horaire: newSeance.creneau_horaire,
              heure_debut: newSeance.heure_debut,
              heure_fin: newSeance.heure_fin,
              date_seance: newSeance.date_seance,
              r13_verifie: newSeance.r13_verifie,
              qr_actif: false,
              est_ponctuelle: true,
            })
            .select('*')
            .single();
          if (sErr) return res.status(500).json({ error: sErr.message });
          Object.assign(newSeance, sData);

          await supabaseAdmin.from('seance_occurrences').insert({
            id: newOcc.id,
            seance_id: newOcc.seance_id,
            emploi_du_temps_id: newOcc.emploi_du_temps_id,
            section_id: newOcc.section_id,
            module_id: newOcc.module_id,
            groupe_id: newOcc.groupe_id,
            type: newOcc.type,
            date_seance: newOcc.date_seance,
            jour_semaine: newOcc.jour_semaine,
            creneau_horaire: newOcc.creneau_horaire,
            heure_debut: newOcc.heure_debut,
            heure_fin: newOcc.heure_fin,
            salle_code: newOcc.salle_code,
            enseignant_id: newOcc.enseignant_id,
            statut: newOcc.statut,
            est_ajout_ponctuel: true,
            motif_modification: newOcc.motif_modification,
            modifie_par: newOcc.modifie_par,
          });
          invalidateCache('table:seances', 'table:seance_occurrences');
        } else {
          store.seances.push(newSeance);
          store.seance_occurrences.push(newOcc);
        }

        await logAudit({
          entiteType: 'SEANCE',
          entiteId: newSeance.id,
          action: 'ADD_WEEK_SEANCE',
          acteurId: req.user?.id ?? null,
          details: {
            edt_id: id,
            date_seance: resolvedDate,
            jour_semaine,
            creneau_horaire,
            salle_code,
            module_id,
            enseignant_id,
            type,
            motif_modification: motifModification,
          },
        });

        let notifiedTeachersCount = 0;
        let notifiedStudentsCount = 0;
        if (edt.statut === 'PUBLIE') {
          const msg = `Nouvelle séance ${type} ${mod.code} programmée pour le ${resolvedDate} (${jour_semaine} ${creneau_horaire} · ${salle_code}).${motifModification ? ` Note : ${motifModification}` : ''}`;
          notifiedTeachersCount = await sendWeekChangeNotifications({
            recipientIds: [enseignant_id],
            titre: `Nouvelle séance ajoutée (${mod.code} · ${resolvedDate})`,
            message: msg,
            type: 'SEANCE_WEEK_ADDED',
            severite: 'INFO',
            metadata: {
              edt_id: id,
              seance_id: newSeance.id,
              occurrence_id: newOcc.id,
              date_seance: resolvedDate,
            },
          });
          const studentIds = await getSeanceRecipientStudentIds(newSeance, ctx.groupes);
          notifiedStudentsCount = await sendWeekChangeNotifications({
            recipientIds: studentIds,
            titre: `Nouvelle séance ajoutée (${mod.code} · ${resolvedDate})`,
            message: msg,
            type: 'SEANCE_WEEK_ADDED',
            severite: 'INFO',
            metadata: {
              edt_id: id,
              seance_id: newSeance.id,
              occurrence_id: newOcc.id,
              date_seance: resolvedDate,
            },
          });
        }

        return res.status(201).json({
          seance: {
            ...enrichSeanceRecord(newSeance, ctx.maps),
            occurrence_id: newOcc.id,
            est_ajout_ponctuel: true,
          },
          occurrence: newOcc,
          notifiedTeachersCount,
          notifiedStudentsCount,
        });
      });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
