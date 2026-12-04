import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { supabaseAdmin } from '../../config/supabase.js';
import {
  isValidTimetableSlot,
  isWorkingDay,
  normalizeDay,
  normalizeSlotString,
  parseSlotToMinutes,
} from '../config/timetable.constants.js';
import store, { ROLES, isSupabaseActive } from '../data/store.js';
import { authenticateJWT, requireRole } from '../middleware/auth.middleware.js';
import { logAudit } from '../services/audit.service.js';
import {
  detectConflicts,
  getRequiredCapacity,
  isRoomCompatibleWithSeanceType,
} from '../services/conflict-engine.service.js';
import { checkRoomAvailability } from '../services/r13.service.js';
import { loadTimetableContext, type FullTimetableContext } from '../services/timetable-data.service.js';
import {
  getSeanceEdtId,
  getSeanceRecipientStudentIds,
} from '../services/timetable-scope.service.js';
import type { DemandeRattrapage, Notification, Seance, SeanceOccurrence } from '../types/domain.js';

const router = Router();

async function loadDemandes(): Promise<DemandeRattrapage[]> {
  if (isSupabaseActive() && supabaseAdmin) {
    const { data, error } = await supabaseAdmin
      .from('demandes_rattrapage')
      .select('*')
      .order('soumis_a', { ascending: false });
    if (!error && Array.isArray(data)) {
      return data as DemandeRattrapage[];
    }
  }
  return [...store.demandes_rattrapage].sort((a, b) =>
    (b.soumis_a || '').localeCompare(a.soumis_a || '')
  );
}

async function createNotif(params: {
  destinataire_id: string;
  titre: string;
  message: string;
  type: string;
  severite: 'INFO' | 'WARNING' | 'URGENT';
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const now = new Date().toISOString();
  const entry: Notification = {
    id: crypto.randomUUID(),
    destinataire_id: params.destinataire_id,
    titre: params.titre,
    message: params.message,
    type: params.type,
    severite: params.severite,
    lu: false,
    lue: false,
    lien_action: '/portal?tab=timetable',
    metadata: params.metadata ?? {},
    lue_a: null,
    created_at: now,
  };

  if (isSupabaseActive() && supabaseAdmin) {
    await supabaseAdmin.from('notifications').insert({
      id: entry.id,
      destinataire_id: entry.destinataire_id,
      titre: entry.titre,
      message: entry.message,
      type: entry.type,
      severite: entry.severite,
      lue: false,
      lien_action: entry.lien_action,
      metadata: entry.metadata,
      created_at: now,
    });
  } else {
    store.notifications.push(entry);
  }
}

const DAY_LABELS = ['DIMANCHE', 'LUNDI', 'MARDI', 'MERCREDI', 'JEUDI', 'VENDREDI', 'SAMEDI'];

function parseIsoDateOnly(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Validates the proposed appointment date of a make-up session:
 * ISO format, matching weekday, not on Friday and not in the past.
 */
export function validateProposedDate(
  value: string,
  jourSemaine: string
): { ok: true; date: string } | { ok: false; error: string } {
  if (!value) {
    return { ok: false, error: 'La date proposée est requise pour une séance de rattrapage' };
  }
  const parsed = parseIsoDateOnly(value);
  if (!parsed) {
    return { ok: false, error: 'Date invalide (format attendu : AAAA-MM-JJ)' };
  }
  if (DAY_LABELS[parsed.getUTCDay()] !== jourSemaine) {
    return {
      ok: false,
      error: `La date ${value} ne correspond pas au jour choisi (${jourSemaine})`,
    };
  }
  if (jourSemaine === 'VENDREDI') {
    return { ok: false, error: 'Le vendredi est un jour férié : choisissez un autre jour.' };
  }
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  if (parsed.getTime() < today.getTime()) {
    return { ok: false, error: 'La date proposée est déjà passée' };
  }
  return { ok: true, date: value };
}

export interface RattrapageSlotCheck {
  ok: boolean;
  status: number;
  error: string | null;
  resource: string | null;
  conflicts: Array<{ resource: string; message: string }>;
  r13Status: string;
  requiredCapacity: number;
  roomCapacity: number | null;
  suggestedRooms: Array<{ code: string; capacite: number; type: string }>;
}

/**
 * Single source of truth for the "conflict-free slot" acceptance criterion:
 * used both when the teacher proposes (POST) and when the UI previews a slot
 * (GET /availability), so the preview can never disagree with the submission.
 */
export async function evaluateRattrapageSlot(params: {
  ctx: FullTimetableContext;
  orig: Seance;
  edtId: string;
  teacherId: string;
  jourSemaine: string;
  creneauHoraire: string;
  salleCode: string;
  /** Séance to ignore (the one being moved/compensated). */
  excludeSeanceId?: string;
}): Promise<RattrapageSlotCheck> {
  const { ctx, orig, edtId, teacherId, jourSemaine, creneauHoraire, salleCode, excludeSeanceId } =
    params;
  const base: RattrapageSlotCheck = {
    ok: false,
    status: 400,
    error: null,
    resource: null,
    conflicts: [],
    r13Status: 'UNKNOWN',
    requiredCapacity: 0,
    roomCapacity: null,
    suggestedRooms: [],
  };

  if (!jourSemaine || !creneauHoraire || !salleCode) {
    return {
      ...base,
      error: 'jour_semaine, creneau_horaire et salle_code sont requis pour un rattrapage',
    };
  }
  if (!isWorkingDay(jourSemaine)) {
    return {
      ...base,
      error:
        jourSemaine === 'VENDREDI'
          ? 'Le vendredi est un jour férié. Choisissez un jour de Samedi à Jeudi.'
          : `Jour invalide '${jourSemaine}'.`,
    };
  }
  if (!isValidTimetableSlot(creneauHoraire)) {
    return { ...base, error: 'Créneau horaire invalide (plage autorisée : 08:00-22:00)' };
  }

  const r13 = await checkRoomAvailability(salleCode, jourSemaine, creneauHoraire);
  if (r13.status === 'NOT_FOUND') {
    return { ...base, status: 404, error: r13.reason ?? `Salle '${salleCode}' introuvable` };
  }
  if (r13.status === 'MAINTENANCE') {
    return {
      ...base,
      status: 409,
      resource: 'SALLE',
      r13Status: r13.status,
      error: 'Salle en maintenance (R13) : créneau refusé.',
    };
  }

  const edt = ctx.maps.edts.get(edtId);
  const salleObj = ctx.maps.salles.get(salleCode);
  if (salleObj) {
    const roomTypeCheck = isRoomCompatibleWithSeanceType(orig.type ?? 'CM', salleObj.type);
    if (!roomTypeCheck.ok) {
      return {
        ...base,
        status: 409,
        resource: 'SALLE',
        r13Status: r13.status,
        error: roomTypeCheck.reason,
      };
    }
  }

  const requiredCapacity = getRequiredCapacity(
    orig.type ?? 'CM',
    orig.section_id || edt?.section_id || '',
    orig.groupe_id,
    ctx.groupes
  );

  if (salleObj && salleObj.capacite < requiredCapacity) {
    return {
      ...base,
      status: 409,
      resource: 'SALLE',
      r13Status: r13.status,
      requiredCapacity,
      roomCapacity: salleObj.capacite,
      error: `Capacité insuffisante : ${salleObj.code} (${salleObj.capacite} places) < ${requiredCapacity}`,
    };
  }

  const existingDemandes = await loadDemandes();
  const pendingVirtualSeances: Seance[] = existingDemandes
    .filter((d) => d.statut === 'EN_ATTENTE' && d.type_demande === 'RATTRAPAGE')
    .map((d) => {
      const dOrig = ctx.seances.find((s) => s.id === d.seance_origine_id);
      const dEdt = ctx.maps.edts.get(d.emploi_du_temps_id);
      return {
        id: `pending-${d.id}`,
        emploi_id: d.emploi_du_temps_id,
        emploi_du_temps_id: d.emploi_du_temps_id,
        section_id: dOrig?.section_id || dEdt?.section_id || '',
        module_id: dOrig?.module_id ?? '',
        groupe_id: dOrig?.groupe_id ?? null,
        enseignant_id: d.enseignant_id,
        salle_code: d.salle_code ?? '',
        type: dOrig?.type ?? 'CM',
        jour_semaine: d.jour_semaine ?? '',
        creneau_horaire: d.creneau_horaire ?? '',
        date_seance: d.date_proposee ?? null,
        statut: 'RATTRAPAGE',
      };
    });

  const conflicts = detectConflicts(
    [...ctx.seances, ...pendingVirtualSeances],
    {
      emploi_du_temps_id: edtId,
      section_id: orig.section_id || edt?.section_id || '',
      module_id: orig.module_id,
      type: orig.type ?? 'CM',
      groupe_id: orig.groupe_id,
      enseignant_id: teacherId,
      salle_code: salleCode,
      jour_semaine: jourSemaine,
      creneau_horaire: creneauHoraire,
    },
    ctx.maps,
    excludeSeanceId
  );

  if (conflicts.length > 0) {
    return {
      ...base,
      status: 409,
      resource: conflicts[0].resource ?? null,
      r13Status: r13.status,
      requiredCapacity,
      roomCapacity: salleObj?.capacite ?? null,
      error: conflicts[0].message,
      conflicts: conflicts.map((c) => ({ resource: c.resource, message: c.message })),
    };
  }

  const suggestedRooms = ctx.salles
    .filter((room) => {
      const typeOk = isRoomCompatibleWithSeanceType(orig.type ?? 'CM', room.type).ok;
      const statusOk = (room.statut_r13 ?? room.statut ?? 'DISPONIBLE')
        .toUpperCase()
        .includes('DISPONIBLE');
      return typeOk && statusOk && room.capacite >= requiredCapacity;
    })
    .slice(0, 5)
    .map((room) => ({ code: room.code, capacite: room.capacite, type: room.type }));

  return {
    ok: true,
    status: 200,
    error: null,
    resource: null,
    conflicts: [],
    r13Status: r13.status,
    requiredCapacity,
    roomCapacity: salleObj?.capacite ?? null,
    suggestedRooms,
  };
}

/**
 * GET /api/rattrapages
 * Lists W4 makeup/replacement requests scoped by role with 3-step visual timeline.
 */router.get(
  '/',
  authenticateJWT,
  requireRole(ROLES.A2_ENSEIGNANT, ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN, ROLES.N3_RECTORAT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = req.user!;
      const [demandes, ctx] = await Promise.all([loadDemandes(), loadTimetableContext()]);
      const deptMap = new Map(ctx.departements.map((d) => [d.id, d]));
      const seanceMap = new Map(ctx.seances.map((s) => [s.id, s]));

      const filtered = demandes.filter((d) => {
        if (user.role === ROLES.A2_ENSEIGNANT) return d.enseignant_id === user.id;
        if (user.role === ROLES.N1_CHEF_DEPT) {
          return !user.departement_id || d.departement_id === user.departement_id;
        }
        if (user.role === ROLES.N2_DOYEN) {
          if (!user.faculte_id) return true;
          const dept = deptMap.get(d.departement_id);
          return dept?.faculte_id === user.faculte_id;
        }
        return true;
      });

      const enriched = filtered.map((d) => {
        const orig = seanceMap.get(d.seance_origine_id);
        const mod = orig ? ctx.maps.modules.get(orig.module_id) : undefined;
        const grp = orig?.groupe_id ? ctx.maps.groupes.get(orig.groupe_id) : undefined;
        const sec = orig ? ctx.maps.sections.get(orig.section_id) : undefined;
        const ens = ctx.maps.utilisateurs.get(d.enseignant_id);
        const remp = d.remplacant_id ? ctx.maps.utilisateurs.get(d.remplacant_id) : undefined;
        const validator = d.traite_par ? ctx.maps.utilisateurs.get(d.traite_par) : undefined;

        const isPending = d.statut === 'EN_ATTENTE';
        const isApproved = d.statut === 'APPROUVEE';

        return {
          ...d,
          module_code: mod?.code ?? null,
          module_nom: mod?.nom ?? mod?.intitule ?? null,
          seance_type: orig?.type ?? null,
          groupe_code: grp?.code ?? null,
          section_code: sec?.code ?? null,
          enseignant_nom: ens?.nom_complet ?? null,
          remplacant_nom: remp?.nom_complet ?? null,
          traite_par_nom: validator?.nom_complet ?? null,
          origine_jour: orig?.jour_semaine ?? null,
          origine_creneau: orig?.creneau_horaire ?? null,
          origine_salle: orig?.salle_code ?? null,
          timeline: [
            {
              step: 'DEMANDE_A2',
              label: 'Signalement & proposition (A2)',
              status: 'completed' as const,
              date: d.soumis_a,
              actor: ens?.nom_complet ?? null,
            },
            {
              step: 'VERIFICATION_AUTO',
              label: 'Contrôle conflits & salle R13',
              status: 'completed' as const,
              date: d.soumis_a,
              actor: 'Système Ittar',
            },
            {
              step: 'DECISION_N1',
              label: 'Validation Chef Dépt (N1)',
              status: isPending
                ? ('current' as const)
                : isApproved
                  ? ('completed' as const)
                  : ('rejected' as const),
              date: d.traite_a ?? null,
              actor: validator?.nom_complet ?? null,
            },
          ],
        };
      });

      return res.json({ demandes: enriched, count: enriched.length });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /api/rattrapages/availability
 * Live conflict preview for the teacher before reporting an absence: tells whether
 * the proposed date/slot/room is conflict-free (same engine as the submission).
 */
router.get(
  '/availability',
  authenticateJWT,
  requireRole(ROLES.A2_ENSEIGNANT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const seanceOrigineId =
        typeof req.query.seance_origine_id === 'string'
          ? req.query.seance_origine_id.trim()
          : '';
      const jourSemaine =
        typeof req.query.jour_semaine === 'string' ? normalizeDay(req.query.jour_semaine) : '';
      const creneauHoraire =
        typeof req.query.creneau_horaire === 'string'
          ? normalizeSlotString(req.query.creneau_horaire)
          : '';
      const salleCode =
        typeof req.query.salle_code === 'string'
          ? req.query.salle_code.trim().toUpperCase()
          : '';
      const dateProposee =
        typeof req.query.date_proposee === 'string'
          ? req.query.date_proposee.trim().slice(0, 10)
          : '';
      const rawType =
        typeof req.query.type_demande === 'string'
          ? req.query.type_demande.trim().toUpperCase()
          : 'RATTRAPAGE';
      const typeDemande = rawType === 'REMPLACEMENT' ? 'REMPLACEMENT' : 'RATTRAPAGE';

      if (!seanceOrigineId) {
        return res.status(400).json({ error: 'seance_origine_id est requis' });
      }

      const ctx = await loadTimetableContext();
      const orig = ctx.seances.find((s) => s.id === seanceOrigineId);
      if (!orig) {
        return res.status(404).json({ error: `Séance '${seanceOrigineId}' introuvable` });
      }
      if (orig.enseignant_id !== req.user!.id) {
        return res.status(403).json({
          error: "Accès refusé : vous ne pouvez demander un rattrapage que pour vos propres séances",
        });
      }

      const edtId = getSeanceEdtId(orig) ?? '';
      if (!edtId) {
        return res.status(404).json({ error: 'Emploi du temps associé introuvable' });
      }

      const dateCheck = validateProposedDate(dateProposee, jourSemaine);
      if (!dateCheck.ok) {
        return res.json({
          available: false,
          error: dateCheck.error,
          message: dateCheck.error,
          resource: 'DATE',
          conflicts: [],
          r13Status: 'UNKNOWN',
          requiredCapacity: 0,
          roomCapacity: null,
          suggestedRooms: [],
        });
      }

      const check = await evaluateRattrapageSlot({
        ctx,
        orig,
        edtId,
        teacherId: req.user!.id,
        jourSemaine,
        creneauHoraire,
        salleCode,
        excludeSeanceId: typeDemande === 'REMPLACEMENT' ? orig.id : undefined,
      });

      return res.json({
        available: check.ok,
        error: check.error,
        message: check.error,
        resource: check.resource,
        conflicts: check.conflicts,
        r13Status: check.r13Status,
        requiredCapacity: check.requiredCapacity,
        roomCapacity: check.roomCapacity,
        suggestedRooms: check.suggestedRooms,
        type_demande: typeDemande,
        date: dateCheck.date,
        jour_semaine: jourSemaine,
        creneau_horaire: creneauHoraire,
        salle_code: salleCode,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/rattrapages
 * Teacher (A2) reports absence and proposes RATTRAPAGE or REMPLACEMENT on one of their published seances.
 */
router.post(
  '/',
  authenticateJWT,
  requireRole(ROLES.A2_ENSEIGNANT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const seance_origine_id =
        typeof body.seance_origine_id === 'string' ? body.seance_origine_id.trim() : '';
      const rawTypeDemande =
        typeof body.type_demande === 'string' ? body.type_demande.trim().toUpperCase() : 'RATTRAPAGE';
      const motif_absence =
        typeof body.motif_absence === 'string' ? body.motif_absence.trim() : '';
      const jour_semaine =
        typeof body.jour_semaine === 'string' ? normalizeDay(body.jour_semaine) : '';
      const creneau_horaire =
        typeof body.creneau_horaire === 'string'
          ? normalizeSlotString(body.creneau_horaire)
          : '';
      const date_proposee =
        typeof body.date_proposee === 'string' && body.date_proposee.trim()
          ? body.date_proposee.trim().slice(0, 10)
          : null;
      const salle_code =
        typeof body.salle_code === 'string' ? body.salle_code.trim().toUpperCase() : '';
      const remplacant_id =
        typeof body.remplacant_id === 'string' && body.remplacant_id.trim()
          ? body.remplacant_id.trim()
          : null;

      if (!seance_origine_id || !motif_absence) {
        return res.status(400).json({
          error: 'seance_origine_id et motif_absence sont obligatoires',
        });
      }

      if (rawTypeDemande !== 'RATTRAPAGE' && rawTypeDemande !== 'REMPLACEMENT') {
        return res.status(400).json({
          error: "type_demande doit être 'RATTRAPAGE' ou 'REMPLACEMENT'",
        });
      }
      const type_demande: 'RATTRAPAGE' | 'REMPLACEMENT' = rawTypeDemande;

      const ctx = await loadTimetableContext();
      const orig = ctx.seances.find((s) => s.id === seance_origine_id);
      if (!orig) {
        return res.status(404).json({ error: `Séance '${seance_origine_id}' introuvable` });
      }
      if (orig.enseignant_id !== req.user!.id) {
        return res.status(403).json({
          error: "Accès refusé : vous ne pouvez demander un rattrapage que pour vos propres séances",
        });
      }
      if (orig.statut !== 'PUBLIEE' && orig.statut !== 'RATTRAPAGE') {
        return res.status(400).json({
          error: 'La séance doit être publiée avant de demander un rattrapage ou remplacement',
        });
      }

      const edtId = getSeanceEdtId(orig) ?? '';
      const edt = ctx.maps.edts.get(edtId);
      if (!edt) {
        return res.status(404).json({ error: 'Emploi du temps associé introuvable' });
      }

      // Both types schedule the session at a new appointment:
      // - RATTRAPAGE  : an EXTRA session is added (original kept) — CDC priority.
      // - REMPLACEMENT: the same session is COMPENSATED by moving it (same teacher),
      //   so the original slot is excluded from the conflict check.
      const checkDay = jour_semaine || normalizeDay(orig.jour_semaine ?? '');
      const checkSlot = creneau_horaire || normalizeSlotString(orig.creneau_horaire ?? '');
      const checkRoom = (salle_code || orig.salle_code).toUpperCase();

      const dateCheck = validateProposedDate(date_proposee ?? '', checkDay);
      if (!dateCheck.ok) {
        return res.status(400).json({
          error: dateCheck.error,
          message: dateCheck.error,
          resource: 'DATE',
        });
      }

      const slotCheck = await evaluateRattrapageSlot({
        ctx,
        orig,
        edtId,
        teacherId: req.user!.id,
        jourSemaine: checkDay,
        creneauHoraire: checkSlot,
        salleCode: checkRoom,
        excludeSeanceId: type_demande === 'REMPLACEMENT' ? orig.id : undefined,
      });
      if (!slotCheck.ok) {
        return res.status(slotCheck.status).json({
          error: slotCheck.error,
          resource: slotCheck.resource,
          message: slotCheck.error,
          conflicts: slotCheck.conflicts,
        });
      }

      const now = new Date().toISOString();
      const entry: DemandeRattrapage = {
        id: crypto.randomUUID(),
        seance_origine_id,
        emploi_du_temps_id: edtId,
        departement_id: edt.departement_id ?? '',
        enseignant_id: req.user!.id,
        type_demande,
        motif_absence,
        jour_semaine: checkDay,
        creneau_horaire: checkSlot,
        date_proposee,
        salle_code: checkRoom,
        remplacant_id,
        statut: 'EN_ATTENTE',
        traite_par: null,
        commentaire_decision: null,
        nouvelle_seance_id: null,
        soumis_a: now,
        traite_a: null,
        created_at: now,
        updated_at: now,
      };

      if (isSupabaseActive() && supabaseAdmin) {
        const { data, error } = await supabaseAdmin
          .from('demandes_rattrapage')
          .insert({
            id: entry.id,
            seance_origine_id: entry.seance_origine_id,
            emploi_du_temps_id: entry.emploi_du_temps_id,
            departement_id: entry.departement_id,
            enseignant_id: entry.enseignant_id,
            type_demande: entry.type_demande,
            motif_absence: entry.motif_absence,
            jour_semaine: entry.jour_semaine,
            creneau_horaire: entry.creneau_horaire,
            date_proposee: entry.date_proposee,
            salle_code: entry.salle_code,
            remplacant_id: entry.remplacant_id,
            statut: entry.statut,
            soumis_a: entry.soumis_a,
          })
          .select('*')
          .single();
        if (error) {
          return res.status(500).json({ error: error.message });
        }
        Object.assign(entry, data);
      } else {
        store.demandes_rattrapage.push(entry);
      }

      await logAudit({
        entiteType: 'DEMANDE_RATTRAPAGE',
        entiteId: entry.id,
        action: 'CREATE_RATTRAPAGE',
        acteurId: req.user!.id,
        details: {
          seance_origine_id,
          type_demande,
          jour_semaine: checkDay,
          creneau_horaire: checkSlot,
          salle_code: checkRoom,
        },
      });

      // Notify N1 Chefs of department
      const deptChefs = ctx.utilisateurs.filter(
        (u) =>
          u.role === ROLES.N1_CHEF_DEPT &&
          (!edt.departement_id || u.departement_id === edt.departement_id)
      );
      const mod = ctx.maps.modules.get(orig.module_id);
      for (const chef of deptChefs) {
        await createNotif({
          destinataire_id: chef.id,
          titre: `Demande ${type_demande === 'RATTRAPAGE' ? 'de rattrapage' : 'de remplacement'} (${mod?.code ?? ''})`,
          message: `${req.user!.nom_complet} signale une absence et propose ${checkDay} ${checkSlot} en ${checkRoom}.`,
          type: 'RATTRAPAGE',
          severite: 'WARNING',
          metadata: { demande_id: entry.id, edt_id: edtId },
        });
      }

      return res.status(201).json({ demande: entry });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * PATCH /api/rattrapages/:id/decision
 * N1_CHEF_DEPT approves or rejects a W4 request. On approval, creates a RATTRAPAGE seance
 * without unlocking the published EDT, and notifies teacher + concerned students.
 */
router.patch(
  '/:id/decision',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const body = (req.body ?? {}) as { statut?: unknown; commentaire_decision?: unknown };
      const decision =
        typeof body.statut === 'string' ? body.statut.trim().toUpperCase() : '';
      const commentaire =
        typeof body.commentaire_decision === 'string' ? body.commentaire_decision.trim() : null;

      if (decision !== 'APPROUVEE' && decision !== 'REFUSEE') {
        return res.status(400).json({
          error: "statut doit être 'APPROUVEE' ou 'REFUSEE'",
        });
      }

      const [demandes, ctx] = await Promise.all([loadDemandes(), loadTimetableContext()]);
      const demande = demandes.find((d) => d.id === id);
      if (!demande) {
        return res.status(404).json({ error: `Demande '${id}' introuvable` });
      }
      if (req.user?.departement_id && demande.departement_id !== req.user.departement_id) {
        return res.status(403).json({
          error: 'Accès refusé : cette demande appartient à un autre département',
        });
      }
      if (demande.statut !== 'EN_ATTENTE') {
        return res.status(409).json({ error: 'Cette demande a déjà été traitée' });
      }

      const orig = ctx.seances.find((s) => s.id === demande.seance_origine_id);
      if (!orig) {
        return res.status(404).json({ error: "Séance d'origine introuvable" });
      }

      const now = new Date().toISOString();
      let createdSeance: Seance | null = null;

      if (decision === 'APPROUVEE') {
        const targetDay = normalizeDay(demande.jour_semaine ?? orig.jour_semaine ?? 'DIMANCHE');
        const targetSlot = normalizeSlotString(
          demande.creneau_horaire ?? orig.creneau_horaire ?? '08:00-09:30'
        );
        const targetRoom = (demande.salle_code ?? orig.salle_code).trim().toUpperCase();
        const targetTeacher = demande.enseignant_id;

        if (demande.type_demande === 'RATTRAPAGE') {
          const r13 = await checkRoomAvailability(targetRoom, targetDay, targetSlot);
          if (r13.status === 'MAINTENANCE') {
            return res.status(409).json({
              error: 'Impossible de valider : la salle est passée en maintenance (R13).',
              resource: 'SALLE',
            });
          }
          const targetSalle = ctx.maps.salles.get(targetRoom);
          if (targetSalle) {
            const roomTypeCheck = isRoomCompatibleWithSeanceType(
              orig.type ?? 'CM',
              targetSalle.type
            );
            if (!roomTypeCheck.ok) {
              return res.status(409).json({
                error: roomTypeCheck.reason,
                resource: 'SALLE',
              });
            }
          }
          const conflicts = detectConflicts(
            ctx.seances,
            {
              emploi_du_temps_id: demande.emploi_du_temps_id,
              section_id: orig.section_id,
              module_id: orig.module_id,
              type: orig.type ?? 'CM',
              groupe_id: orig.groupe_id,
              enseignant_id: targetTeacher,
              salle_code: targetRoom,
              jour_semaine: targetDay,
              creneau_horaire: targetSlot,
            },
            ctx.maps
          );
          if (conflicts.length > 0) {
            return res.status(409).json({
              error: conflicts[0].message,
              resource: conflicts[0].resource,
              message: conflicts[0].message,
              conflicts,
            });
          }

          const parsed = parseSlotToMinutes(targetSlot);
          const newSeanceId = crypto.randomUUID();

          if (isSupabaseActive() && supabaseAdmin) {
            const { data: sData, error: sErr } = await supabaseAdmin
              .from('seances')
              .insert({
                id: newSeanceId,
                emploi_du_temps_id: demande.emploi_du_temps_id,
                section_id: orig.section_id,
                module_id: orig.module_id,
                groupe_id: orig.groupe_id,
                enseignant_id: targetTeacher,
                salle_code: targetRoom,
                type: orig.type ?? 'CM',
                statut: 'RATTRAPAGE',
                jour_semaine: targetDay,
                creneau_horaire: targetSlot,
                heure_debut: parsed?.startStr ?? '08:00',
                heure_fin: parsed?.endStr ?? '09:30',
                date_seance: demande.date_proposee ?? null,
                r13_verifie: r13.status === 'AVAILABLE',
                seance_origine_id: orig.id,
              })
              .select('*')
              .single();

            if (sErr) {
              return res.status(409).json({ error: sErr.message });
            }
            createdSeance = sData as Seance;
          } else {
            createdSeance = {
              id: newSeanceId,
              emploi_id: demande.emploi_du_temps_id,
              emploi_du_temps_id: demande.emploi_du_temps_id,
              section_id: orig.section_id,
              module_id: orig.module_id,
              groupe_id: orig.groupe_id,
              enseignant_id: targetTeacher,
              salle_code: targetRoom,
              type: orig.type ?? 'CM',
              statut: 'RATTRAPAGE',
              jour_semaine: targetDay,
              creneau_horaire: targetSlot,
              heure_debut: parsed?.startStr ?? '08:00',
              heure_fin: parsed?.endStr ?? '09:30',
              date_seance: demande.date_proposee ?? null,
              r13_verifie: r13.status === 'AVAILABLE',
              qr_actif: false,
              seance_origine_id: orig.id,
              created_at: now,
              updated_at: now,
            };
            store.seances.push(createdSeance);
          }

          if (demande.date_proposee) {
            const occ: SeanceOccurrence = {
              id: crypto.randomUUID(),
              seance_id: createdSeance.id,
              date_seance: demande.date_proposee,
              jour_semaine: targetDay,
              creneau_horaire: targetSlot,
              heure_debut: parsed?.startStr ?? '08:00',
              heure_fin: parsed?.endStr ?? '09:30',
              salle_code: targetRoom,
              enseignant_id: targetTeacher,
              statut: 'RATTRAPAGE',
            };
            if (isSupabaseActive() && supabaseAdmin) {
              await supabaseAdmin
                .from('seance_occurrences')
                .upsert(occ, { onConflict: 'seance_id,date_seance' });
            } else {
              store.seance_occurrences.push(occ);
            }
          }
        } else if (demande.type_demande === 'REMPLACEMENT') {
          // Compensation de séance : la MÊME séance est déplacée vers le nouveau
          // rendez-vous (même enseignant, même groupe). Aucun remplaçant n'est introduit.
          const dateCheck = validateProposedDate(demande.date_proposee ?? '', targetDay);
          if (!dateCheck.ok) {
            return res.status(400).json({ error: dateCheck.error, resource: 'DATE' });
          }

          const r13Move = await checkRoomAvailability(targetRoom, targetDay, targetSlot);
          if (r13Move.status === 'MAINTENANCE') {
            return res.status(409).json({
              error: 'Impossible de valider : la salle est passée en maintenance (R13).',
              resource: 'SALLE',
            });
          }

          const moveConflicts = detectConflicts(
            ctx.seances,
            {
              emploi_du_temps_id: demande.emploi_du_temps_id,
              section_id: orig.section_id,
              module_id: orig.module_id,
              type: orig.type ?? 'CM',
              groupe_id: orig.groupe_id,
              enseignant_id: targetTeacher,
              salle_code: targetRoom,
              jour_semaine: targetDay,
              creneau_horaire: targetSlot,
            },
            ctx.maps,
            orig.id
          );
          if (moveConflicts.length > 0) {
            return res.status(409).json({
              error: moveConflicts[0].message,
              resource: moveConflicts[0].resource,
              message: moveConflicts[0].message,
              conflicts: moveConflicts,
            });
          }

          const movedParsed = parseSlotToMinutes(targetSlot);
          const moveFields = {
            jour_semaine: targetDay,
            creneau_horaire: targetSlot,
            heure_debut: movedParsed?.startStr ?? '08:00',
            heure_fin: movedParsed?.endStr ?? '09:30',
            salle_code: targetRoom,
            date_seance: demande.date_proposee ?? null,
            updated_at: now,
          };

          if (isSupabaseActive() && supabaseAdmin) {
            const { error: moveErr } = await supabaseAdmin
              .from('seances')
              .update(moveFields)
              .eq('id', orig.id);
            if (moveErr) {
              return res.status(409).json({ error: moveErr.message });
            }
          }

          const memOrig = store.seances.find((s) => s.id === orig.id);
          if (memOrig) Object.assign(memOrig, moveFields);
          Object.assign(orig, moveFields);

          if (demande.date_proposee) {
            const occ: SeanceOccurrence = {
              id: crypto.randomUUID(),
              seance_id: orig.id,
              date_seance: demande.date_proposee,
              jour_semaine: targetDay,
              creneau_horaire: targetSlot,
              heure_debut: movedParsed?.startStr ?? '08:00',
              heure_fin: movedParsed?.endStr ?? '09:30',
              salle_code: targetRoom,
              enseignant_id: targetTeacher,
              statut: 'RATTRAPAGE',
            };
            if (isSupabaseActive() && supabaseAdmin) {
              await supabaseAdmin
                .from('seance_occurrences')
                .upsert(occ, { onConflict: 'seance_id,date_seance' });
            } else {
              store.seance_occurrences.push(occ);
            }
          }
        }
      }

      if (isSupabaseActive() && supabaseAdmin) {
        const { data, error } = await supabaseAdmin
          .from('demandes_rattrapage')
          .update({
            statut: decision,
            traite_par: req.user!.id,
            commentaire_decision: commentaire,
            nouvelle_seance_id: createdSeance?.id ?? null,
            traite_a: now,
          })
          .eq('id', id)
          .select('*')
          .single();
        if (error) {
          return res.status(500).json({ error: error.message });
        }
        Object.assign(demande, data);
      } else {
        const mem = store.demandes_rattrapage.find((d) => d.id === id);
        if (mem) {
          mem.statut = decision;
          mem.traite_par = req.user!.id;
          mem.commentaire_decision = commentaire;
          mem.nouvelle_seance_id = createdSeance?.id ?? null;
          mem.traite_a = now;
          mem.updated_at = now;
          Object.assign(demande, mem);
        }
      }

      await logAudit({
        entiteType: 'DEMANDE_RATTRAPAGE',
        entiteId: id,
        action: decision === 'APPROUVEE' ? 'APPROVE_RATTRAPAGE' : 'REJECT_RATTRAPAGE',
        acteurId: req.user!.id,
        details: {
          decision,
          commentaire,
          nouvelle_seance_id: createdSeance?.id ?? null,
        },
      });

      const mod = ctx.maps.modules.get(orig.module_id);
      const decisionDate = demande.date_proposee ?? orig.date_seance ?? null;
      const decisionSlot = demande.creneau_horaire ?? orig.creneau_horaire;
      const decisionRoom = demande.salle_code ?? orig.salle_code;
      const decisionWhen = `${decisionDate ? `${decisionDate} · ` : ''}${demande.jour_semaine ?? orig.jour_semaine} ${decisionSlot} · ${decisionRoom}`;

      await createNotif({
        destinataire_id: demande.enseignant_id,
        titre:
          decision === 'APPROUVEE'
            ? `Demande approuvée (${mod?.code ?? ''})`
            : `Demande refusée (${mod?.code ?? ''})`,
        message:
          decision === 'APPROUVEE'
            ? `Votre demande de ${demande.type_demande.toLowerCase()} a été validée par le département : ${decisionWhen}.`
            : `Votre demande a été refusée.${commentaire ? ` Motif : ${commentaire}` : ''}`,
        type: 'RATTRAPAGE',
        severite: decision === 'APPROUVEE' ? 'INFO' : 'WARNING',
        metadata: { demande_id: id },
      });

      if (decision === 'APPROUVEE') {
        const isCompensation = demande.type_demande === 'REMPLACEMENT';
        const students = await getSeanceRecipientStudentIds(orig, ctx.groupes);
        for (const sid of students) {
          await createNotif({
            destinataire_id: sid,
            titre: isCompensation
              ? `Séance compensée — nouveau créneau (${mod?.code ?? ''})`
              : `Séance de rattrapage programmée (${mod?.code ?? ''})`,
            message: isCompensation
              ? `${mod?.code ?? 'Séance'} : la séance est déplacée au ${decisionWhen}.`
              : `${mod?.code ?? 'Séance'} : ${decisionWhen}.`,
            type: 'RATTRAPAGE',
            severite: 'INFO',
            metadata: { demande_id: id, seance_id: createdSeance?.id ?? orig.id },
          });
        }
      }

      return res.json({ demande, seance: createdSeance });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
