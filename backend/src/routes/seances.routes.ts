import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { supabaseAdmin } from '../../config/supabase.js';
import store, { ROLES, isSupabaseActive } from '../data/store.js';
import { authenticateJWT, requireRole } from '../middleware/auth.middleware.js';
import { logAudit } from '../services/audit.service.js';
import { checkRoomAvailability } from '../services/r13.service.js';
import type {
  EmploiDuTemps,
  Groupe,
  Module as CourseModule,
  Salle,
  Seance,
  Utilisateur,
} from '../types/domain.js';

const router = Router();

type ConflictResource = 'SALLE' | 'ENSEIGNANT' | 'GROUPE';

export interface SeanceConflict {
  resource: ConflictResource;
  message: string;
}

interface ConflictCandidate {
  salle_code: string;
  enseignant_id: string;
  groupe_id: string;
  jour_semaine: string;
  creneau_horaire: string;
}

interface PostgresLikeError {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}

interface LookupMaps {
  modules: Map<string, CourseModule>;
  groupes: Map<string, Groupe>;
  utilisateurs: Map<string, Utilisateur>;
  salles: Map<string, Salle>;
}

function getSeanceEdtId(seance: Seance): string | undefined {
  return seance.emploi_du_temps_id ?? seance.emploi_id;
}

function isEdtLocked(edt: EmploiDuTemps): boolean {
  return edt.est_verrouille === true || edt.statut === 'PUBLIE';
}

function parseSlotTimes(creneau: string): { heure_debut?: string; heure_fin?: string } {
  const match = creneau.match(/(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/);
  if (!match) return {};
  return {
    heure_debut: match[1],
    heure_fin: match[2],
  };
}

/**
 * Checks 3-way scheduling conflicts (SALLE, ENSEIGNANT, GROUPE) on active seances
 * sharing the exact same jour_semaine and creneau_horaire.
 */
export function detectConflict(
  seances: Seance[],
  candidate: ConflictCandidate,
  excludeId?: string
): SeanceConflict | null {
  const targetDay = candidate.jour_semaine.trim().toUpperCase();
  const targetSlot = candidate.creneau_horaire.replace(/\s+/g, '');
  const targetRoom = candidate.salle_code.trim().toUpperCase();

  for (const existing of seances) {
    if (existing.statut === 'ANNULEE') continue;
    if (excludeId && existing.id === excludeId) continue;

    const existingDay = (existing.jour_semaine ?? '').trim().toUpperCase();
    const existingSlot = (existing.creneau_horaire ?? '').replace(/\s+/g, '');

    if (existingDay !== targetDay || existingSlot !== targetSlot) {
      continue;
    }

    if (existing.salle_code.trim().toUpperCase() === targetRoom) {
      return {
        resource: 'SALLE',
        message: `Conflit détecté : la salle ${candidate.salle_code} est déjà occupée sur ce créneau.`,
      };
    }

    if (existing.enseignant_id === candidate.enseignant_id) {
      return {
        resource: 'ENSEIGNANT',
        message: "Conflit détecté : l'enseignant est déjà affecté à une autre séance sur ce créneau.",
      };
    }

    if (existing.groupe_id === candidate.groupe_id) {
      return {
        resource: 'GROUPE',
        message: 'Conflit détecté : le groupe a déjà une séance programmée sur ce créneau.',
      };
    }
  }

  return null;
}

/**
 * Maps PostgreSQL unique constraint violation (23505) on seances slots to a structured 409 response.
 */
export function mapPostgresConflict(error: PostgresLikeError): {
  status: 409;
  error: string;
  resource: ConflictResource | 'CONFLICT';
  message: string;
} | null {
  if (error.code !== '23505') {
    return null;
  }

  const text = `${error.message ?? ''} ${error.details ?? ''} ${error.hint ?? ''}`;

  if (text.includes('uq_seance_salle_slot')) {
    const message = 'Conflit détecté : la salle est déjà occupée sur ce créneau.';
    return { status: 409, error: message, resource: 'SALLE', message };
  }

  if (text.includes('uq_seance_enseignant_slot')) {
    const message = "Conflit détecté : l'enseignant est déjà affecté à une autre séance sur ce créneau.";
    return { status: 409, error: message, resource: 'ENSEIGNANT', message };
  }

  if (text.includes('uq_seance_groupe_slot')) {
    const message = 'Conflit détecté : le groupe a déjà une séance programmée sur ce créneau.';
    return { status: 409, error: message, resource: 'GROUPE', message };
  }

  const fallback = error.message || 'Conflit de créneau détecté en base de données.';
  return { status: 409, error: fallback, resource: 'CONFLICT', message: fallback };
}

async function fetchAllSeances(): Promise<Seance[]> {
  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin
        .from('seances')
        .select('*')
        .order('created_at', { ascending: true });
      if (!error && Array.isArray(data)) {
        return data as Seance[];
      }
    } catch (err) {
      console.warn('[Seances] Supabase fetchAllSeances fallback to memory:', err);
    }
  }
  return store.seances;
}

async function findSeanceById(id: string): Promise<Seance | null> {
  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin
        .from('seances')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (!error && data) {
        return data as Seance;
      }
    } catch (err) {
      console.warn('[Seances] Supabase findSeanceById fallback to memory:', err);
    }
  }
  return store.seances.find((s) => s.id === id) ?? null;
}

async function findEdtById(id: string): Promise<EmploiDuTemps | null> {
  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin
        .from('emplois_du_temps')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (!error && data) {
        return data as EmploiDuTemps;
      }
    } catch (err) {
      console.warn('[Seances] Supabase findEdtById fallback to memory:', err);
    }
  }
  return store.emplois_du_temps.find((e) => e.id === id) ?? null;
}

async function loadLookupMaps(): Promise<LookupMaps> {
  let modulesList = store.modules;
  let groupesList = store.groupes;
  let usersList = store.utilisateurs;
  let sallesList = store.salles;

  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const [mRes, gRes, uRes, sRes] = await Promise.all([
        supabaseAdmin.from('modules').select('*'),
        supabaseAdmin.from('groupes').select('*'),
        supabaseAdmin.from('utilisateurs').select('id, nom_complet, role'),
        supabaseAdmin.from('salles').select('*'),
      ]);
      if (!mRes.error && Array.isArray(mRes.data)) modulesList = mRes.data as CourseModule[];
      if (!gRes.error && Array.isArray(gRes.data)) groupesList = gRes.data as Groupe[];
      if (!uRes.error && Array.isArray(uRes.data)) usersList = uRes.data as Utilisateur[];
      if (!sRes.error && Array.isArray(sRes.data)) sallesList = sRes.data as Salle[];
    } catch (err) {
      console.warn('[Seances] Supabase loadLookupMaps fallback to memory:', err);
    }
  }

  return {
    modules: new Map(modulesList.map((m) => [m.id, m])),
    groupes: new Map(groupesList.map((g) => [g.id, g])),
    utilisateurs: new Map(usersList.map((u) => [u.id, u])),
    salles: new Map(sallesList.map((s) => [s.code.toUpperCase(), s])),
  };
}

function enrichSeance(seance: Seance, maps: LookupMaps): Record<string, unknown> {
  const mod = maps.modules.get(seance.module_id);
  const grp = maps.groupes.get(seance.groupe_id);
  const ens = maps.utilisateurs.get(seance.enseignant_id);
  const salle = maps.salles.get(seance.salle_code.toUpperCase());

  return {
    ...seance,
    emploi_du_temps_id: getSeanceEdtId(seance),
    module_code: mod?.code ?? null,
    module_nom: mod?.nom ?? mod?.intitule ?? null,
    groupe_code: grp?.code ?? null,
    groupe_nom: grp?.nom ?? null,
    enseignant_nom: ens?.nom_complet ?? null,
    salle_nom: salle?.nom ?? null,
    salle_batiment: salle?.batiment ?? null,
  };
}

/**
 * GET /api/seances
 * Lists seances with optional filters and full relational enrichment.
 */
router.get('/', authenticateJWT, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const edtId =
      typeof req.query.edt_id === 'string'
        ? req.query.edt_id.trim()
        : typeof req.query.emploi_du_temps_id === 'string'
          ? req.query.emploi_du_temps_id.trim()
          : '';
    const groupeId = typeof req.query.groupe_id === 'string' ? req.query.groupe_id.trim() : '';
    const enseignantId =
      typeof req.query.enseignant_id === 'string' ? req.query.enseignant_id.trim() : '';
    const effectiveEnseignantId =
      req.user?.role === ROLES.A2_ENSEIGNANT ? req.user.id : enseignantId;
    const moduleId = typeof req.query.module_id === 'string' ? req.query.module_id.trim() : '';
    const jourSemaine =
      typeof req.query.jour_semaine === 'string' ? req.query.jour_semaine.trim().toUpperCase() : '';
    const statut = typeof req.query.statut === 'string' ? req.query.statut.trim().toUpperCase() : '';

    const [allSeances, maps] = await Promise.all([fetchAllSeances(), loadLookupMaps()]);

    const filtered = allSeances.filter((s) => {
      if (edtId && getSeanceEdtId(s) !== edtId) return false;
      if (groupeId && s.groupe_id !== groupeId) return false;
      if (effectiveEnseignantId && s.enseignant_id !== effectiveEnseignantId) return false;
      if (moduleId && s.module_id !== moduleId) return false;
      if (jourSemaine && (s.jour_semaine ?? '').trim().toUpperCase() !== jourSemaine) return false;
      if (statut && s.statut.toUpperCase() !== statut) return false;
      return true;
    });

    const enriched = filtered.map((s) => enrichSeance(s, maps));
    return res.json({
      seances: enriched,
      count: enriched.length,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/seances
 * Creates a new seance after checking EDT lock, R13 room availability (2s timeout + Mode Dégradé),
 * and 3-way conflict prevention (SALLE, ENSEIGNANT, GROUPE).
 */
router.post(
  '/',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;

      const edtIdRaw = body.emploi_du_temps_id ?? body.emploi_id;
      const emploi_du_temps_id = typeof edtIdRaw === 'string' ? edtIdRaw.trim() : '';
      const module_id = typeof body.module_id === 'string' ? body.module_id.trim() : '';
      const groupe_id = typeof body.groupe_id === 'string' ? body.groupe_id.trim() : '';
      const enseignant_id =
        typeof body.enseignant_id === 'string' ? body.enseignant_id.trim() : '';
      const salle_code = typeof body.salle_code === 'string' ? body.salle_code.trim() : '';
      const jour_semaine =
        typeof body.jour_semaine === 'string' ? body.jour_semaine.trim().toUpperCase() : '';
      const creneau_horaire =
        typeof body.creneau_horaire === 'string' ? body.creneau_horaire.trim() : '';
      const rawType = typeof body.type === 'string' ? body.type.trim().toUpperCase() : 'CM';
      const date_seance =
        typeof body.date_seance === 'string' && body.date_seance.trim()
          ? body.date_seance.trim()
          : null;

      if (
        !emploi_du_temps_id ||
        !module_id ||
        !groupe_id ||
        !enseignant_id ||
        !salle_code ||
        !jour_semaine ||
        !creneau_horaire
      ) {
        return res.status(400).json({
          error:
            'Champs requis manquants : emploi_du_temps_id, module_id, groupe_id, enseignant_id, salle_code, jour_semaine et creneau_horaire sont obligatoires',
        });
      }

      if (rawType !== 'CM' && rawType !== 'TD' && rawType !== 'TP') {
        return res.status(400).json({
          error: "Le type de séance doit être 'CM', 'TD' ou 'TP'",
        });
      }
      const type: 'CM' | 'TD' | 'TP' = rawType;

      const edt = await findEdtById(emploi_du_temps_id);
      if (!edt) {
        return res.status(404).json({
          error: `Emploi du temps '${emploi_du_temps_id}' introuvable`,
        });
      }

      if (isEdtLocked(edt)) {
        return res.status(409).json({
          error: "L'emploi du temps est verrouillé et publié.",
          resource: 'EDT',
          message: "L'emploi du temps est verrouillé et publié.",
        });
      }

      const r13 = await checkRoomAvailability(salle_code);
      if (r13.status === 'NOT_FOUND') {
        return res.status(404).json({
          error: r13.reason ?? `Salle '${salle_code}' introuvable dans R13`,
        });
      }

      if (r13.status === 'MAINTENANCE') {
        return res.status(409).json({
          error: 'Salle en maintenance (R13) : réservation impossible.',
          resource: 'SALLE',
          code: salle_code,
          message: 'Salle en maintenance (R13) : réservation impossible.',
        });
      }

      const modeDegrade = r13.status === 'MODE_DEGRADE' || r13.modeDegrade;
      const requestedStatut =
        typeof body.statut === 'string' &&
        ['BROUILLON', 'PUBLIEE', 'RATTRAPAGE'].includes(body.statut.trim().toUpperCase())
          ? body.statut.trim().toUpperCase()
          : 'BROUILLON';
      const statut = modeDegrade ? 'BROUILLON' : requestedStatut;

      const allSeances = await fetchAllSeances();
      const conflict = detectConflict(allSeances, {
        salle_code,
        enseignant_id,
        groupe_id,
        jour_semaine,
        creneau_horaire,
      });

      if (conflict) {
        return res.status(409).json({
          error: conflict.message,
          resource: conflict.resource,
          message: conflict.message,
        });
      }

      const newId = crypto.randomUUID();
      const now = new Date().toISOString();
      const times = parseSlotTimes(creneau_horaire);
      let createdSeance: Seance | null = null;

      if (isSupabaseActive() && supabaseAdmin) {
        try {
          const { data, error } = await supabaseAdmin
            .from('seances')
            .insert({
              id: newId,
              emploi_du_temps_id,
              module_id,
              groupe_id,
              enseignant_id,
              salle_code,
              type,
              statut,
              jour_semaine,
              creneau_horaire,
              date_seance,
            })
            .select('*')
            .single();

          if (error) {
            const pgConflict = mapPostgresConflict(error);
            if (pgConflict) {
              return res.status(409).json({
                error: pgConflict.error,
                resource: pgConflict.resource,
                message: pgConflict.message,
              });
            }
            console.warn('[Seances] Supabase insert fallback to memory:', error.message);
          } else if (data) {
            createdSeance = data as Seance;
          }
        } catch (err) {
          console.warn('[Seances] Supabase insert error fallback to memory:', err);
        }
      }

      if (!createdSeance) {
        createdSeance = {
          id: newId,
          emploi_id: emploi_du_temps_id,
          emploi_du_temps_id,
          module_id,
          groupe_id,
          enseignant_id,
          salle_code,
          type,
          jour_semaine,
          creneau_horaire,
          date_seance,
          heure_debut: times.heure_debut,
          heure_fin: times.heure_fin,
          statut,
          qr_actif: false,
          created_at: now,
          updated_at: now,
        };
        store.seances.push(createdSeance);
      }

      await logAudit({
        entiteType: 'SEANCE',
        entiteId: createdSeance.id,
        action: 'CREATE_SEANCE',
        acteurId: req.user?.id ?? null,
        details: {
          emploi_du_temps_id,
          module_id,
          groupe_id,
          enseignant_id,
          salle_code,
          jour_semaine,
          creneau_horaire,
          statut,
          modeDegrade,
        },
      });

      const maps = await loadLookupMaps();
      return res.status(201).json({
        seance: enrichSeance(createdSeance, maps),
        modeDegrade,
        warning: modeDegrade
          ? 'Mode Dégradé actif (R13 hors ligne) : séance enregistrée en brouillon.'
          : null,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * PATCH /api/seances/:id
 * Updates a seance after verifying EDT lock, R13 availability (if room changed),
 * and 3-way conflict detection excluding :id.
 */
router.patch(
  '/:id',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const existing = await findSeanceById(id);

      if (!existing) {
        return res.status(404).json({
          error: `Séance '${id}' introuvable`,
        });
      }

      const edtId = getSeanceEdtId(existing);
      const edt = edtId ? await findEdtById(edtId) : null;
      if (edt && isEdtLocked(edt)) {
        return res.status(409).json({
          error: "L'emploi du temps est verrouillé et publié.",
          resource: 'EDT',
          message: "L'emploi du temps est verrouillé et publié.",
        });
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const nextSalleCode =
        typeof body.salle_code === 'string' && body.salle_code.trim()
          ? body.salle_code.trim()
          : existing.salle_code;
      const nextModuleId =
        typeof body.module_id === 'string' && body.module_id.trim()
          ? body.module_id.trim()
          : existing.module_id;
      const nextGroupeId =
        typeof body.groupe_id === 'string' && body.groupe_id.trim()
          ? body.groupe_id.trim()
          : existing.groupe_id;
      const nextEnseignantId =
        typeof body.enseignant_id === 'string' && body.enseignant_id.trim()
          ? body.enseignant_id.trim()
          : existing.enseignant_id;
      const nextJourSemaine =
        typeof body.jour_semaine === 'string' && body.jour_semaine.trim()
          ? body.jour_semaine.trim().toUpperCase()
          : (existing.jour_semaine ?? 'DIMANCHE');
      const nextCreneau =
        typeof body.creneau_horaire === 'string' && body.creneau_horaire.trim()
          ? body.creneau_horaire.trim()
          : (existing.creneau_horaire ?? '08:30-10:00');
      const nextTypeRaw =
        typeof body.type === 'string' && body.type.trim()
          ? body.type.trim().toUpperCase()
          : (existing.type ?? 'CM');

      if (nextTypeRaw !== 'CM' && nextTypeRaw !== 'TD' && nextTypeRaw !== 'TP') {
        return res.status(400).json({
          error: "Le type de séance doit être 'CM', 'TD' ou 'TP'",
        });
      }
      const nextType: 'CM' | 'TD' | 'TP' = nextTypeRaw;

      const nextDateSeance =
        body.date_seance === null
          ? null
          : typeof body.date_seance === 'string' && body.date_seance.trim()
            ? body.date_seance.trim()
            : existing.date_seance;

      let modeDegrade = false;
      const VALID_SEANCE_STATUTS = new Set(['BROUILLON', 'PUBLIEE', 'RATTRAPAGE', 'ANNULEE']);
      let nextStatut =
        typeof body.statut === 'string' && body.statut.trim()
          ? body.statut.trim().toUpperCase()
          : existing.statut;

      if (!VALID_SEANCE_STATUTS.has(nextStatut)) {
        return res.status(400).json({
          error: 'statut invalide (BROUILLON | PUBLIEE | RATTRAPAGE | ANNULEE)',
        });
      }

      const roomChanged =
        nextSalleCode.toUpperCase() !== existing.salle_code.trim().toUpperCase();
      if (roomChanged) {
        const r13 = await checkRoomAvailability(nextSalleCode);
        if (r13.status === 'NOT_FOUND') {
          return res.status(404).json({
            error: r13.reason ?? `Salle '${nextSalleCode}' introuvable dans R13`,
          });
        }
        if (r13.status === 'MAINTENANCE') {
          return res.status(409).json({
            error: 'Salle en maintenance (R13) : réservation impossible.',
            resource: 'SALLE',
            code: nextSalleCode,
            message: 'Salle en maintenance (R13) : réservation impossible.',
          });
        }
        if (r13.status === 'MODE_DEGRADE' || r13.modeDegrade) {
          modeDegrade = true;
          nextStatut = 'BROUILLON';
        }
      }

      if (nextStatut !== 'ANNULEE') {
        const allSeances = await fetchAllSeances();
        const conflict = detectConflict(
          allSeances,
          {
            salle_code: nextSalleCode,
            enseignant_id: nextEnseignantId,
            groupe_id: nextGroupeId,
            jour_semaine: nextJourSemaine,
            creneau_horaire: nextCreneau,
          },
          id
        );

        if (conflict) {
          return res.status(409).json({
            error: conflict.message,
            resource: conflict.resource,
            message: conflict.message,
          });
        }
      }

      const now = new Date().toISOString();
      const times = parseSlotTimes(nextCreneau);
      let updatedSeance: Seance | null = null;

      if (isSupabaseActive() && supabaseAdmin) {
        try {
          const { data, error } = await supabaseAdmin
            .from('seances')
            .update({
              module_id: nextModuleId,
              groupe_id: nextGroupeId,
              enseignant_id: nextEnseignantId,
              salle_code: nextSalleCode,
              type: nextType,
              statut: nextStatut,
              jour_semaine: nextJourSemaine,
              creneau_horaire: nextCreneau,
              date_seance: nextDateSeance,
            })
            .eq('id', id)
            .select('*')
            .single();

          if (error) {
            const pgConflict = mapPostgresConflict(error);
            if (pgConflict) {
              return res.status(409).json({
                error: pgConflict.error,
                resource: pgConflict.resource,
                message: pgConflict.message,
              });
            }
            console.warn('[Seances] Supabase update fallback to memory:', error.message);
          } else if (data) {
            updatedSeance = data as Seance;
          }
        } catch (err) {
          console.warn('[Seances] Supabase update error fallback to memory:', err);
        }
      }

      if (!updatedSeance) {
        const memSeance = store.seances.find((s) => s.id === id);
        if (!memSeance) {
          return res.status(404).json({ error: `Séance '${id}' introuvable` });
        }

        memSeance.module_id = nextModuleId;
        memSeance.groupe_id = nextGroupeId;
        memSeance.enseignant_id = nextEnseignantId;
        memSeance.salle_code = nextSalleCode;
        memSeance.type = nextType;
        memSeance.statut = nextStatut;
        memSeance.jour_semaine = nextJourSemaine;
        memSeance.creneau_horaire = nextCreneau;
        memSeance.date_seance = nextDateSeance;
        if (times.heure_debut) memSeance.heure_debut = times.heure_debut;
        if (times.heure_fin) memSeance.heure_fin = times.heure_fin;
        memSeance.updated_at = now;
        updatedSeance = memSeance;
      }

      await logAudit({
        entiteType: 'SEANCE',
        entiteId: id,
        action: 'UPDATE_SEANCE',
        acteurId: req.user?.id ?? null,
        details: {
          salle_code: nextSalleCode,
          jour_semaine: nextJourSemaine,
          creneau_horaire: nextCreneau,
          statut: nextStatut,
          modeDegrade,
        },
      });

      const maps = await loadLookupMaps();
      return res.json({
        seance: enrichSeance(updatedSeance, maps),
        modeDegrade,
        warning: modeDegrade
          ? 'Mode Dégradé actif (R13 hors ligne) : séance enregistrée en brouillon.'
          : null,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * DELETE /api/seances/:id
 * Soft-cancels a seance (statut = 'ANNULEE') so partial unique slot indexes free the slot.
 */
router.delete(
  '/:id',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const existing = await findSeanceById(id);

      if (!existing) {
        return res.status(404).json({
          error: `Séance '${id}' introuvable`,
        });
      }

      const edtId = getSeanceEdtId(existing);
      const edt = edtId ? await findEdtById(edtId) : null;
      if (edt && isEdtLocked(edt)) {
        return res.status(409).json({
          error: "L'emploi du temps est verrouillé et publié.",
          resource: 'EDT',
          message: "L'emploi du temps est verrouillé et publié.",
        });
      }

      const body = (req.body ?? {}) as { motif_annulation?: unknown; motif?: unknown };
      const motifAnnulation =
        typeof body.motif_annulation === 'string' && body.motif_annulation.trim()
          ? body.motif_annulation.trim()
          : typeof body.motif === 'string' && body.motif.trim()
            ? body.motif.trim()
            : null;

      const now = new Date().toISOString();
      let cancelledSeance: Seance | null = null;

      if (isSupabaseActive() && supabaseAdmin) {
        try {
          const { data, error } = await supabaseAdmin
            .from('seances')
            .update({
              statut: 'ANNULEE',
              motif_annulation: motifAnnulation,
            })
            .eq('id', id)
            .select('*')
            .single();

          if (!error && data) {
            cancelledSeance = data as Seance;
          }
        } catch (err) {
          console.warn('[Seances] Supabase cancel fallback to memory:', err);
        }
      }

      if (!cancelledSeance) {
        const memSeance = store.seances.find((s) => s.id === id);
        if (!memSeance) {
          return res.status(404).json({ error: `Séance '${id}' introuvable` });
        }

        memSeance.statut = 'ANNULEE';
        memSeance.motif_annulation = motifAnnulation;
        memSeance.updated_at = now;
        cancelledSeance = memSeance;
      }

      await logAudit({
        entiteType: 'SEANCE',
        entiteId: id,
        action: 'CANCEL_SEANCE',
        acteurId: req.user?.id ?? null,
        details: {
          salle_code: cancelledSeance.salle_code,
          jour_semaine: cancelledSeance.jour_semaine,
          creneau_horaire: cancelledSeance.creneau_horaire,
          motif_annulation: motifAnnulation,
        },
      });

      const maps = await loadLookupMaps();
      return res.json({
        message: 'Séance annulée',
        seance: enrichSeance(cancelledSeance, maps),
      });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
