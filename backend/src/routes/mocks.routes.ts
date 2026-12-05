import { Router, type NextFunction, type Request, type Response } from 'express';
import store, {
  ROLES,
  findRoomByCode,
  findUserById,
  getChaosState,
  listRooms,
  setChaosState,
} from '../data/store.js';
import {
  authenticateJWT,
  requireRole,
  requireRoleOrDelegated,
} from '../middleware/auth.middleware.js';
import { hasActiveDelegation } from '../services/delegation.service.js';
import { flushPendingProgresSyncs, receiveAbsenceCase } from '../services/progres.service.js';
import { updateRoomStatusAndHandleMaintenance } from '../services/room-status.service.js';
import { loadDecisions } from './exclusions.routes.js';
import { loadJustificatifs } from './justificatifs.routes.js';
import { loadModules, loadPresences, loadSeances } from './presences.routes.js';
import type { SalleStatut, Utilisateur } from '../types/domain.js';

const router = Router();

const R13_TIMEOUT_SIMULATION_MS = 2100;

interface MockProgresGrade {
  module_code: string;
  module_intitule: string;
  semestre: string;
  coefficient: number;
  credits: number;
  note_cc: number;
  note_examen: number;
  moyenne_module: number;
  credits_acquis: number;
  session: 'NORMALE';
  /** PROGRES status: validated, in progress, or excluded for absenteeism. */
  statut_module: 'VALIDE' | 'EN_COURS' | 'EXCLU';
  /** Unjustified absences recorded by the pedagogy module (M2). */
  absences_non_justifiees: number;
  /** Present when a confirmed exclusion decision exists for this module. */
  exclusion: {
    decision_id: string;
    taux_absence_pct: number;
    date_decision: string | null;
    pdf_verification_code: string | null;
  } | null;
}

export type ProgresAbsenceSyncStatus =
  | 'CONFIRMEE_PROGRES'
  | 'EN_ATTENTE_SYNC'
  | 'JUSTIFICATIF_EN_ATTENTE'
  | 'NON_JUSTIFIEE';

export interface MockProgresAbsenceRecord {
  presence_id: string;
  module_id: string;
  module_code: string;
  module_nom: string;
  date_seance: string | null;
  creneau_horaire: string | null;
  horodatage: string;
  statut: string;
  sync_status: ProgresAbsenceSyncStatus;
  progres_received_at: string | null;
  motif_decision: string | null;
}

interface MockProgresReport {
  etudiant_id: string;
  matricule: string;
  nom_complet: string;
  annee_universitaire: string;
  semestre: string;
  moyenne_semestre: number;
  credits_acquis: number;
  absences_non_justifiees_total: number;
  confirmed_absences_count: number;
  exclusions_count: number;
  grades: MockProgresGrade[];
  absence_records: MockProgresAbsenceRecord[];
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Builds deterministic realistic PROGRES semester grades enriched with live
 * unjustified absences, P-08 synced absence confirmations, and confirmed exclusions.
 * Strictly read-only — no grade write endpoints exist anywhere in this router.
 */
async function buildMockProgresGrades(
  etudiantId: string,
  student: Utilisateur | null
): Promise<MockProgresReport> {
  const [modulesList, seancesList, presencesList, decisionsList, justificatifsList] =
    await Promise.all([
      loadModules(),
      loadSeances(),
      loadPresences(),
      loadDecisions(),
      loadJustificatifs(),
    ]);

  const deptModules = student?.departement_id
    ? modulesList.filter((m) => m.departement_id === student.departement_id)
    : modulesList.slice(0, 4);

  const moduleMap = new Map(modulesList.map((m) => [m.id, m]));
  const seanceMap = new Map(seancesList.map((s) => [s.id, s]));

  const studentAbsences = presencesList.filter(
    (p) => p.etudiant_id === etudiantId && p.statut === 'ABSENT'
  );

  const confirmedExclusions = decisionsList.filter(
    (d) => d.etudiant_id === etudiantId && d.statut === 'CONFIRMEE'
  );

  const justifByPresenceId = new Map<string, (typeof justificatifsList)[number]>();
  for (const j of justificatifsList) {
    if (j.etudiant_id === etudiantId && j.presence_id) {
      justifByPresenceId.set(j.presence_id, j);
    }
  }

  const progresMessagesByKey = new Map(
    store.progresAbsenceMessages.map((m) => [m.idempotency_key, m])
  );

  // Deterministic seed offset from student id so different students get distinct grades
  const seed = etudiantId
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

  const grades: MockProgresGrade[] = deptModules.map((mod, idx) => {
    const raw = 10.5 + ((seed + idx * 7) % 75) / 10;
    const baseNote = Number(Math.min(18.75, raw).toFixed(2));

    const modAbsences = studentAbsences.filter(
      (p) => seanceMap.get(p.seance_id)?.module_id === mod.id
    );
    const confirmedExclusion = confirmedExclusions.find((d) => d.module_id === mod.id);

    const exclusion = confirmedExclusion
      ? {
          decision_id: confirmedExclusion.id,
          taux_absence_pct: confirmedExclusion.taux_absence_pct ?? 0,
          date_decision: confirmedExclusion.date_decision ?? null,
          pdf_verification_code: confirmedExclusion.pdf_verification_code ?? null,
        }
      : null;

    const isExcluded = Boolean(exclusion);
    const absencesNonJustifiees = confirmedExclusion
      ? Math.max(modAbsences.length, confirmedExclusion.nb_absences_non_justifiees)
      : modAbsences.length;

    const noteCc = Number(Math.min(20, baseNote + 0.5).toFixed(2));
    const noteExamen = isExcluded
      ? 0
      : Number(Math.max(0, baseNote - 0.25).toFixed(2));
    const moyenneModule = isExcluded ? 0 : baseNote;
    const creditsAcquis = !isExcluded && moyenneModule >= 10 ? mod.credits : 0;
    const statutModule: MockProgresGrade['statut_module'] = isExcluded
      ? 'EXCLU'
      : moyenneModule >= 10
        ? 'VALIDE'
        : 'EN_COURS';

    return {
      module_code: mod.code,
      module_intitule: mod.intitule ?? mod.nom ?? mod.code,
      semestre: mod.semestre,
      coefficient: mod.coefficient,
      credits: mod.credits,
      note_cc: noteCc,
      note_examen: noteExamen,
      moyenne_module: moyenneModule,
      credits_acquis: creditsAcquis,
      session: 'NORMALE',
      statut_module: statutModule,
      absences_non_justifiees: absencesNonJustifiees,
      exclusion,
    };
  });

  const seenPresenceIds = new Set<string>();
  const absenceRecords: MockProgresAbsenceRecord[] = [];

  for (const presence of studentAbsences) {
    seenPresenceIds.add(presence.id);
    const seance = seanceMap.get(presence.seance_id);
    const mod = seance ? moduleMap.get(seance.module_id) : undefined;
    const justif = justifByPresenceId.get(presence.id);
    const key = `absence-${presence.id}`;
    const syncedMsg = progresMessagesByKey.get(key);
    const pendingSync = store.progresPendingSyncs.get(key);

    let syncStatus: ProgresAbsenceSyncStatus = 'NON_JUSTIFIEE';
    if (syncedMsg) {
      syncStatus = 'CONFIRMEE_PROGRES';
    } else if (pendingSync) {
      syncStatus = 'EN_ATTENTE_SYNC';
    } else if (justif && justif.statut === 'EN_ATTENTE') {
      syncStatus = 'JUSTIFICATIF_EN_ATTENTE';
    } else if (justif && justif.statut === 'REFUSE') {
      syncStatus = 'CONFIRMEE_PROGRES';
    }

    absenceRecords.push({
      presence_id: presence.id,
      module_id: mod?.id ?? seance?.module_id ?? '',
      module_code: mod?.code ?? 'MODULE',
      module_nom: mod?.intitule ?? mod?.nom ?? mod?.code ?? 'Module',
      date_seance: seance?.date_seance ?? presence.horodatage.slice(0, 10),
      creneau_horaire: seance?.creneau_horaire ?? null,
      horodatage: presence.horodatage,
      statut: presence.statut,
      sync_status: syncStatus,
      progres_received_at: syncedMsg?.received_at ?? null,
      motif_decision:
        justif?.commentaire_decision ?? justif?.commentaire_validation ?? null,
    });
  }

  for (const msg of store.progresAbsenceMessages) {
    const payload = msg.payload ?? {};
    if (
      payload.type === 'ABSENCE_NON_JUSTIFIEE' &&
      payload.etudiant_id === etudiantId &&
      typeof payload.presence_id === 'string' &&
      !seenPresenceIds.has(payload.presence_id)
    ) {
      const modId = typeof payload.module_id === 'string' ? payload.module_id : '';
      const mod = modId ? moduleMap.get(modId) : undefined;
      absenceRecords.push({
        presence_id: payload.presence_id,
        module_id: modId,
        module_code:
          (typeof payload.module_code === 'string' && payload.module_code) ||
          mod?.code ||
          'MODULE',
        module_nom: mod?.intitule ?? mod?.nom ?? mod?.code ?? 'Module',
        date_seance: typeof payload.date_seance === 'string' ? payload.date_seance : null,
        creneau_horaire:
          typeof payload.creneau_horaire === 'string' ? payload.creneau_horaire : null,
        horodatage:
          typeof payload.emis_le === 'string' ? payload.emis_le : msg.received_at,
        statut: typeof payload.statut === 'string' ? payload.statut : 'ABSENT',
        sync_status: 'CONFIRMEE_PROGRES',
        progres_received_at: msg.received_at,
        motif_decision:
          typeof payload.motif_decision === 'string' ? payload.motif_decision : null,
      });
    }
  }

  absenceRecords.sort((a, b) => b.horodatage.localeCompare(a.horodatage));

  const totalCoef = grades.reduce((sum, g) => sum + g.coefficient, 0) || 1;
  const weightedSum = grades.reduce((sum, g) => sum + g.moyenne_module * g.coefficient, 0);
  const moyenneSemestre = Number((weightedSum / totalCoef).toFixed(2));
  const totalCreditsAcquis = grades.reduce((sum, g) => sum + g.credits_acquis, 0);
  const absencesTotal = grades.reduce((sum, g) => sum + g.absences_non_justifiees, 0);
  const exclusionsCount = grades.filter((g) => g.statut_module === 'EXCLU').length;
  const confirmedAbsencesCount = absenceRecords.filter(
    (r) => r.sync_status === 'CONFIRMEE_PROGRES'
  ).length;

  return {
    etudiant_id: etudiantId,
    matricule: student?.matricule ?? 'PROGRES-EXT',
    nom_complet: student?.nom_complet ?? 'Étudiant UBMA',
    annee_universitaire: '2025/2026',
    semestre: 'S5',
    moyenne_semestre: moyenneSemestre,
    credits_acquis: totalCreditsAcquis,
    absences_non_justifiees_total: absencesTotal,
    confirmed_absences_count: confirmedAbsencesCount,
    exclusions_count: exclusionsCount,
    grades,
    absence_records: absenceRecords,
  };
}

/**
 * GET /api/mocks/chaos
 * Returns current chaos simulation flags for R13 and PROGRES.
 */
router.get('/chaos', (_req: Request, res: Response) => {
  res.json(getChaosState());
});

/**
 * POST /api/mocks/chaos
 * Updates r13Offline and/or progresOffline simulation flags.
 */
router.post('/chaos', async (req: Request, res: Response) => {
  const { r13Offline, progresOffline } = (req.body ?? {}) as {
    r13Offline?: unknown;
    progresOffline?: unknown;
  };
  if (
    (r13Offline !== undefined && typeof r13Offline !== 'boolean') ||
    (progresOffline !== undefined && typeof progresOffline !== 'boolean')
  ) {
    return res.status(400).json({
      error: 'r13Offline et progresOffline doivent être des booléens',
    });
  }

  const updated = setChaosState({ r13Offline, progresOffline });

  // PROGRES back online: retry the queued absence cases (same Idempotency-Key,
  // so already-delivered cases are acknowledged as duplicates — never duplicated).
  if (!updated.progresOffline) {
    await flushPendingProgresSyncs();
  }

  return res.json(updated);
});

/**
 * GET /api/mocks/r13/rooms
 * Returns all 10 campus rooms from the R13 mock unless R13 is offline.
 */
router.get('/r13/rooms', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    if (store.chaosState.r13Offline) {
      return res.status(503).json({
        error: 'Service R13 Salles hors ligne',
        service: 'R13',
        modeDegrade: true,
      });
    }

    const rooms = await listRooms();
    return res.json({
      source: 'R13_MOCK',
      count: rooms.length,
      rooms,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/mocks/r13/rooms/:code/availability
 * Checks real-time room availability; simulates >2s timeout + 503 when R13 is offline.
 */
router.get(
  '/r13/rooms/:code/availability',
  async (req: Request<{ code: string }>, res: Response, next: NextFunction) => {
    try {
      const { code } = req.params;
      const jourSemaine = typeof req.query.jour_semaine === 'string' ? req.query.jour_semaine : undefined;
      const creneauHoraire =
        typeof req.query.creneau_horaire === 'string' ? req.query.creneau_horaire : undefined;

      if (store.chaosState.r13Offline) {
        await delay(R13_TIMEOUT_SIMULATION_MS);
        return res.status(503).json({
          error: 'R13 indisponible : délai dépassé (>2s)',
          code,
          modeDegrade: true,
        });
      }

      const room = await findRoomByCode(code);
      if (!room) {
        return res.status(404).json({
          error: `Salle '${code}' introuvable dans R13`,
        });
      }

      const statut = room.statut_r13 ?? room.statut ?? 'DISPONIBLE';
      return res.json({
        code: room.code,
        batiment: room.batiment,
        capacite: room.capacite,
        statut,
        jour_semaine: jourSemaine ?? null,
        creneau_horaire: creneauHoraire ?? null,
        available: statut === 'DISPONIBLE',
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * PATCH /api/mocks/r13/rooms/:code/status
 * Updates a room's R13 status (DISPONIBLE / MAINTENANCE / INDISPONIBLE),
 * automatically cancelling active seances in that room and notifying teachers & students.
 */
router.patch(
  '/r13/rooms/:code/status',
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
          error: "Le statut doit être 'DISPONIBLE', 'MAINTENANCE' ou 'INDISPONIBLE'.",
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

      return res.json(result);
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /api/mocks/progres/grades/:etudiantId
 * STRICTLY READ-ONLY PROGRES grade consultation endpoint.
 * Students (A1_ETUDIANT) can only view their own grades.
 */
router.get(
  '/progres/grades/:etudiantId',
  authenticateJWT,
  async (req: Request<{ etudiantId: string }>, res: Response, next: NextFunction) => {
    try {
      const { etudiantId } = req.params;

      if (!req.user) {
        return res.status(401).json({
          error: 'Authentification requise',
        });
      }

      if (
        req.user.role === ROLES.A3_ATS ||
        req.user.role === ROLES.N3_RECTORAT ||
        (req.user.role === ROLES.R2_ADJOINT &&
          !hasActiveDelegation(req.user.id, 'VIEW_ATTENDANCE_PROGRES'))
      ) {
        return res.status(403).json({
          error: "Accès refusé : ce profil n'a pas accès au registre PROGRES",
        });
      }

      if (req.user.role === ROLES.A1_ETUDIANT && req.user.id !== etudiantId) {
        return res.status(403).json({
          error: 'Accès refusé : un étudiant ne peut consulter que ses propres notes PROGRES',
        });
      }

      if (store.chaosState.progresOffline) {
        return res.status(503).json({
          error: 'PROGRES hors ligne',
          modeDegrade: true,
        });
      }

      const student = await findUserById(etudiantId);
      const report = await buildMockProgresGrades(etudiantId, student);

      return res.json({
        source: 'PROGRES_READ_ONLY',
        editable: false,
        ...report,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/mocks/progres/absences
 * Idempotent absence synchronization endpoint to PROGRES: one message per
 * Idempotency-Key, retries are acknowledged as duplicates.
 */
router.post('/progres/absences', (req: Request, res: Response) => {
  const idempotencyKey = req.get('Idempotency-Key');
  if (!idempotencyKey || !idempotencyKey.trim()) {
    return res.status(400).json({
      error: 'En-tête Idempotency-Key requis',
    });
  }

  const payload = (req.body ?? {}) as Record<string, unknown>;
  const receipt = receiveAbsenceCase(idempotencyKey.trim(), payload);
  return res.status(receipt.status).json(receipt.body);
});

/**
 * GET /api/mocks/progres/absences
 * Inspects what the simulated PROGRES test environment received (P-08 proof:
 * exactly one message per absence case).
 */
router.get('/progres/absences', authenticateJWT, (_req: Request, res: Response) => {
  return res.json({
    count: store.progresAbsenceMessages.length,
    messages: store.progresAbsenceMessages,
  });
});

/**
 * DELETE /api/mocks/progres/absences
 * Clears the simulated PROGRES inbox (governance only) between demo runs.
 */
router.delete(
  '/progres/absences',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN, ROLES.N3_RECTORAT),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      store.progresAbsenceMessages.splice(0, store.progresAbsenceMessages.length);
      store.progresIdempotencyKeys.clear();
      const flushed = await flushPendingProgresSyncs();
      return res.json({ cleared: true, flushed });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /api/mocks/clock
 * Returns current effective simulation clock (real time + demo offset).
 */
router.get('/clock', (_req: Request, res: Response) => {
  const effectiveNow = new Date(Date.now() + store.demoClockOffsetMs);
  res.json({
    offsetMinutes: Math.round(store.demoClockOffsetMs / 60_000),
    effectiveNow: effectiveNow.toISOString(),
  });
});

/**
 * POST /api/mocks/clock/advance
 * Advances or resets the demo clock (used for RG-14 +15 min teacher absence detection).
 */
router.post('/clock/advance', (req: Request, res: Response) => {
  const minutes = Number((req.body as { minutes?: unknown })?.minutes ?? 15);
  const reset = Boolean((req.body as { reset?: unknown })?.reset);
  if (reset) {
    store.demoClockOffsetMs = 0;
  } else if (Number.isFinite(minutes)) {
    store.demoClockOffsetMs += minutes * 60_000;
  }
  const effectiveNow = new Date(Date.now() + store.demoClockOffsetMs);
  res.json({
    offsetMinutes: Math.round(store.demoClockOffsetMs / 60_000),
    effectiveNow: effectiveNow.toISOString(),
  });
});

/**
 * GET /api/mocks/progres/groupes-etudiants
 * Mock REST PROGRES endpoint: returns sections, groups, enrolled students, and indebted registrations.
 */
router.get('/progres/groupes-etudiants', authenticateJWT, (_req: Request, res: Response) => {
  if (store.chaosState.progresOffline) {
    return res.status(503).json({ error: 'PROGRES hors ligne', modeDegrade: true });
  }
  return res.json({
    source: 'PROGRES_MOCK',
    sections: store.sections,
    groupes: store.groupes,
    inscriptions: store.etudiant_groupes,
    dettes: store.inscriptions_dettes,
  });
});

export default router;
