import { Router, type NextFunction, type Request, type Response } from 'express';
import store, {
  ROLES,
  findRoomByCode,
  findUserById,
  getChaosState,
  hasIdempotencyKey,
  listRooms,
  recordIdempotencyKey,
  setChaosState,
} from '../data/store.js';
import { authenticateJWT, requireRole } from '../middleware/auth.middleware.js';
import { updateRoomStatusAndHandleMaintenance } from '../services/room-status.service.js';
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
}

interface MockProgresReport {
  etudiant_id: string;
  matricule: string;
  nom_complet: string;
  annee_universitaire: string;
  semestre: string;
  moyenne_semestre: number;
  credits_acquis: number;
  grades: MockProgresGrade[];
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Builds deterministic realistic PROGRES semester grades for a given student.
 * Strictly read-only — no grade write endpoints exist anywhere in this router.
 */
function buildMockProgresGrades(
  etudiantId: string,
  student: Utilisateur | null
): MockProgresReport {
  const deptModules = student?.departement_id
    ? store.modules.filter((m) => m.departement_id === student.departement_id)
    : store.modules.slice(0, 4);

  // Deterministic seed offset from student id so different students get distinct grades
  const seed = etudiantId
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

  const grades: MockProgresGrade[] = deptModules.map((mod, idx) => {
    const raw = 10.5 + ((seed + idx * 7) % 75) / 10;
    const note = Number(Math.min(18.75, raw).toFixed(2));
    return {
      module_code: mod.code,
      module_intitule: mod.intitule ?? mod.nom ?? mod.code,
      semestre: mod.semestre,
      coefficient: mod.coefficient,
      credits: mod.credits,
      note_cc: Number(Math.min(20, note + 0.5).toFixed(2)),
      note_examen: Number(Math.max(0, note - 0.25).toFixed(2)),
      moyenne_module: note,
      credits_acquis: note >= 10 ? mod.credits : 0,
      session: 'NORMALE',
    };
  });

  const totalCoef = grades.reduce((sum, g) => sum + g.coefficient, 0) || 1;
  const weightedSum = grades.reduce((sum, g) => sum + g.moyenne_module * g.coefficient, 0);
  const moyenneSemestre = Number((weightedSum / totalCoef).toFixed(2));
  const totalCreditsAcquis = grades.reduce((sum, g) => sum + g.credits_acquis, 0);

  return {
    etudiant_id: etudiantId,
    matricule: student?.matricule ?? 'PROGRES-EXT',
    nom_complet: student?.nom_complet ?? 'Étudiant UBMA',
    annee_universitaire: '2025/2026',
    semestre: 'S5',
    moyenne_semestre: moyenneSemestre,
    credits_acquis: totalCreditsAcquis,
    grades,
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
router.post('/chaos', (req: Request, res: Response) => {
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
      const report = buildMockProgresGrades(etudiantId, student);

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
 * Idempotent absence synchronization endpoint to PROGRES.
 */
router.post('/progres/absences', (req: Request, res: Response) => {
  const idempotencyKey = req.get('Idempotency-Key');
  if (!idempotencyKey || !idempotencyKey.trim()) {
    return res.status(400).json({
      error: 'En-tête Idempotency-Key requis',
    });
  }

  if (store.chaosState.progresOffline) {
    return res.status(503).json({
      error: 'PROGRES hors ligne',
      modeDegrade: true,
    });
  }

  const normalizedKey = idempotencyKey.trim();
  if (hasIdempotencyKey(normalizedKey)) {
    return res.status(200).json({
      synced: true,
      duplicateIgnored: true,
      idempotencyKey: normalizedKey,
    });
  }

  recordIdempotencyKey(normalizedKey);
  return res.status(200).json({
    synced: true,
    duplicateIgnored: false,
    idempotencyKey: normalizedKey,
  });
});

export default router;
