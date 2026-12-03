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
  computeSlotAvailability,
  detectConflicts,
  getRequiredCapacity,
  type ConflictResource,
} from '../services/conflict-engine.service.js';
import { checkRoomAvailability } from '../services/r13.service.js';
import {
  enrichSeanceRecord,
  loadOccurrencesBySeances,
  loadTimetableContext,
} from '../services/timetable-data.service.js';
import {
  assertN1OwnsEdt,
  filterVisibleSeances,
  getSeanceEdtId,
  isEdtLocked,
} from '../services/timetable-scope.service.js';
import type { Seance } from '../types/domain.js';

const router = Router();

interface PostgresLikeError {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}

export function mapPostgresConflict(error: PostgresLikeError): {
  status: 409;
  error: string;
  resource: ConflictResource | 'CONFLICT';
  message: string;
} | null {
  if (error.code !== '23505') return null;
  const text = `${error.message ?? ''} ${error.details ?? ''} ${error.hint ?? ''}`;

  if (text.includes('uq_seance_salle_slot')) {
    const message = 'Conflit détecté : la salle est déjà occupée sur ce créneau.';
    return { status: 409, error: message, resource: 'SALLE', message };
  }
  if (text.includes('uq_seance_enseignant_slot')) {
    const message =
      "Conflit détecté : l'enseignant est déjà affecté à une autre séance sur ce créneau.";
    return { status: 409, error: message, resource: 'ENSEIGNANT', message };
  }
  if (text.includes('uq_seance_groupe_slot')) {
    const message = 'Conflit détecté : le groupe a déjà une séance programmée sur ce créneau.';
    return { status: 409, error: message, resource: 'GROUPE', message };
  }
  if (text.includes('uq_seance_section_cm_slot')) {
    const message = 'Conflit section : un CM existe déjà pour cette section sur ce créneau.';
    return { status: 409, error: message, resource: 'SECTION', message };
  }

  const fallback = error.message || 'Conflit de créneau détecté en base de données.';
  return { status: 409, error: fallback, resource: 'CONFLICT', message: fallback };
}

/**
 * GET /api/seances/availability
 * Returns slot availability for N1 studio: CM exclusivity, groups, module-qualified teachers, and rooms.
 */
router.get(
  '/availability',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const edtId = typeof req.query.edt_id === 'string' ? req.query.edt_id.trim() : '';
      const jourSemaine =
        typeof req.query.jour_semaine === 'string' ? normalizeDay(req.query.jour_semaine) : '';
      const creneauHoraire =
        typeof req.query.creneau_horaire === 'string'
          ? normalizeSlotString(req.query.creneau_horaire)
          : '';
      const moduleId = typeof req.query.module_id === 'string' ? req.query.module_id.trim() : undefined;
      const rawType = typeof req.query.type === 'string' ? req.query.type.trim().toUpperCase() : undefined;
      const type = rawType === 'CM' || rawType === 'TD' || rawType === 'TP' ? rawType : undefined;
      const groupeId = typeof req.query.groupe_id === 'string' ? req.query.groupe_id.trim() : undefined;
      const excludeSeanceId =
        typeof req.query.exclude_seance_id === 'string'
          ? req.query.exclude_seance_id.trim()
          : undefined;

      if (!edtId || !jourSemaine || !creneauHoraire) {
        return res.status(400).json({
          error: 'edt_id, jour_semaine et creneau_horaire sont requis',
        });
      }

      if (!isValidTimetableSlot(creneauHoraire)) {
        return res.status(400).json({
          error: 'Créneau horaire invalide (plage autorisée : 08:00-22:00)',
        });
      }

      const ctx = await loadTimetableContext();
      const edt = ctx.maps.edts.get(edtId);
      if (!edt) {
        return res.status(404).json({ error: `Emploi du temps '${edtId}' introuvable` });
      }

      const ownership = assertN1OwnsEdt(edt, req.user!);
      if (!ownership.ok) {
        return res.status(ownership.status).json({ error: ownership.error });
      }

      const availability = computeSlotAvailability({
        edt,
        jourSemaine,
        creneauHoraire,
        type,
        moduleId,
        groupeId,
        excludeSeanceId,
        seances: ctx.seances,
        groupesList: ctx.groupes,
        utilisateursList: ctx.utilisateurs,
        sallesList: ctx.salles,
        moduleEnseignantsList: ctx.moduleEnseignants,
        maps: ctx.maps,
      });

      return res.json(availability);
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /api/seances
 * Lists seances strictly scoped by the authenticated user's role & permissions.
 */
router.get('/', authenticateJWT, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const edtId =
      typeof req.query.edt_id === 'string'
        ? req.query.edt_id.trim()
        : typeof req.query.emploi_du_temps_id === 'string'
          ? req.query.emploi_du_temps_id.trim()
          : '';
    const sectionId = typeof req.query.section_id === 'string' ? req.query.section_id.trim() : '';
    const groupeId = typeof req.query.groupe_id === 'string' ? req.query.groupe_id.trim() : '';
    const enseignantId =
      typeof req.query.enseignant_id === 'string' ? req.query.enseignant_id.trim() : '';
    const moduleId = typeof req.query.module_id === 'string' ? req.query.module_id.trim() : '';
    const jourSemaine =
      typeof req.query.jour_semaine === 'string' ? normalizeDay(req.query.jour_semaine) : '';
    const statut = typeof req.query.statut === 'string' ? req.query.statut.trim().toUpperCase() : '';
    const includeOccurrences = req.query.include_occurrences === 'true';

    const ctx = await loadTimetableContext();
    const roleScoped = filterVisibleSeances(ctx.seances, ctx.edts, req.user!, ctx.groupes);

    const filtered = roleScoped.filter((s) => {
      if (edtId && getSeanceEdtId(s) !== edtId) return false;
      if (sectionId && s.section_id !== sectionId) return false;
      if (groupeId) {
        if (s.type === 'CM' || !s.groupe_id) {
          const grp = ctx.maps.groupes.get(groupeId);
          if (!grp || grp.section_id !== s.section_id) return false;
        } else if (s.groupe_id !== groupeId) {
          return false;
        }
      }
      if (enseignantId && s.enseignant_id !== enseignantId) return false;
      if (moduleId && s.module_id !== moduleId) return false;
      if (jourSemaine && normalizeDay(s.jour_semaine ?? '') !== jourSemaine) return false;
      if (statut && s.statut.toUpperCase() !== statut) return false;
      return true;
    });

    const occurrencesBySeance = new Map<string, unknown[]>();
    if (includeOccurrences && filtered.length > 0) {
      const occs = await loadOccurrencesBySeances(filtered.map((s) => s.id));
      for (const occ of occs) {
        const list = occurrencesBySeance.get(occ.seance_id) ?? [];
        list.push(occ);
        occurrencesBySeance.set(occ.seance_id, list);
      }
    }

    const enriched = filtered.map((s) => ({
      ...enrichSeanceRecord(s, ctx.maps),
      ...(includeOccurrences ? { occurrences: occurrencesBySeance.get(s.id) ?? [] } : {}),
    }));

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
 * Creates a new draft seance after validating department ownership, working days/hours,
 * module capabilities, qualified teachers, CM section exclusivity, capacity, R13, and conflicts.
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
      const rawGroupeId = typeof body.groupe_id === 'string' ? body.groupe_id.trim() : '';
      const enseignant_id =
        typeof body.enseignant_id === 'string' ? body.enseignant_id.trim() : '';
      const salle_code = typeof body.salle_code === 'string' ? body.salle_code.trim().toUpperCase() : '';
      const jour_semaine =
        typeof body.jour_semaine === 'string' ? normalizeDay(body.jour_semaine) : '';
      const creneau_horaire =
        typeof body.creneau_horaire === 'string'
          ? normalizeSlotString(body.creneau_horaire)
          : '';
      const rawType = typeof body.type === 'string' ? body.type.trim().toUpperCase() : 'CM';
      const date_seance =
        typeof body.date_seance === 'string' && body.date_seance.trim()
          ? body.date_seance.trim()
          : null;

      if (
        !emploi_du_temps_id ||
        !module_id ||
        !enseignant_id ||
        !salle_code ||
        !jour_semaine ||
        !creneau_horaire
      ) {
        return res.status(400).json({
          error:
            'Champs requis manquants : emploi_du_temps_id, module_id, enseignant_id, salle_code, jour_semaine et creneau_horaire sont obligatoires',
        });
      }

      if (rawType !== 'CM' && rawType !== 'TD' && rawType !== 'TP') {
        return res.status(400).json({
          error: "Le type de séance doit être 'CM', 'TD' ou 'TP'",
        });
      }
      const type: 'CM' | 'TD' | 'TP' = rawType;

      if (!isWorkingDay(jour_semaine)) {
        return res.status(400).json({
          error:
            jour_semaine === 'VENDREDI'
              ? 'Le vendredi est un jour férié. Jours ouvrables : Samedi à Jeudi.'
              : `Jour invalide '${jour_semaine}'. Jours ouvrables : Samedi à Jeudi.`,
        });
      }

      const parsedSlot = parseSlotToMinutes(creneau_horaire);
      if (!parsedSlot || !isValidTimetableSlot(creneau_horaire)) {
        return res.status(400).json({
          error: 'Créneau horaire invalide (format HH:MM-HH:MM entre 08:00 et 22:00)',
        });
      }

      const ctx = await loadTimetableContext();
      const edt = ctx.maps.edts.get(emploi_du_temps_id);
      if (!edt) {
        return res.status(404).json({
          error: `Emploi du temps '${emploi_du_temps_id}' introuvable`,
        });
      }

      const ownership = assertN1OwnsEdt(edt, req.user!);
      if (!ownership.ok) {
        return res.status(ownership.status).json({ error: ownership.error });
      }

      if (isEdtLocked(edt)) {
        return res.status(409).json({
          error:
            "L'emploi du temps est publié et verrouillé. Utilisez le workflow de rattrapage/remplacement.",
          resource: 'EDT',
          message:
            "L'emploi du temps est publié et verrouillé. Utilisez le workflow de rattrapage/remplacement.",
        });
      }

      const mod = ctx.maps.modules.get(module_id);
      if (!mod) {
        return res.status(404).json({ error: `Module '${module_id}' introuvable` });
      }
      if (edt.departement_id && mod.departement_id !== edt.departement_id) {
        return res.status(400).json({
          error: "Ce module n'appartient pas au département de l'emploi du temps",
        });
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

      const sectionId =
        typeof body.section_id === 'string' && body.section_id.trim()
          ? body.section_id.trim()
          : edt.section_id ?? '';

      if (!sectionId || !ctx.maps.sections.has(sectionId)) {
        return res.status(400).json({
          error: "Section cible introuvable pour cet emploi du temps",
        });
      }
      if (edt.section_id && sectionId !== edt.section_id) {
        return res.status(400).json({
          error: "La section de la séance doit correspondre à celle de l'emploi du temps",
        });
      }

      let groupe_id: string | null = null;
      if (type === 'CM') {
        groupe_id = null;
      } else {
        if (!rawGroupeId) {
          return res.status(400).json({
            error: `Un groupe cible est obligatoire pour une séance ${type}`,
          });
        }
        const grp = ctx.maps.groupes.get(rawGroupeId);
        if (!grp) {
          return res.status(404).json({ error: `Groupe '${rawGroupeId}' introuvable` });
        }
        if (grp.section_id !== sectionId) {
          return res.status(400).json({
            error: `Le groupe ${grp.code} n'appartient pas à la section de cet emploi du temps`,
          });
        }
        groupe_id = grp.id;
      }

      const teacher = ctx.maps.utilisateurs.get(enseignant_id);
      if (!teacher || teacher.role !== ROLES.A2_ENSEIGNANT) {
        return res.status(400).json({
          error: "L'utilisateur sélectionné n'est pas un enseignant valide (A2)",
        });
      }

      const qualifiedForModule = ctx.moduleEnseignants.some(
        (me) => me.module_id === module_id && me.enseignant_id === enseignant_id
      );
      if (!qualifiedForModule) {
        return res.status(400).json({
          error: `${teacher.nom_complet} n'est pas affecté(e) à l'enseignement du module ${mod.code}.`,
        });
      }

      // Check R13 real-time room availability (with day & slot)
      const r13 = await checkRoomAvailability(salle_code, jour_semaine, creneau_horaire);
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

      const salleObj = ctx.maps.salles.get(salle_code);
      if (salleObj) {
        const requiredCap = getRequiredCapacity(type, sectionId, groupe_id, ctx.groupes);
        if (salleObj.capacite < requiredCap) {
          return res.status(409).json({
            error: `Capacité insuffisante : ${salleObj.code} (${salleObj.capacite} places) < ${requiredCap} étudiants requis.`,
            resource: 'SALLE',
            message: `Capacité insuffisante : ${salleObj.code} (${salleObj.capacite} places) < ${requiredCap} étudiants requis.`,
          });
        }
      }

      const conflicts = detectConflicts(
        ctx.seances,
        {
          emploi_du_temps_id,
          section_id: sectionId,
          module_id,
          type,
          groupe_id,
          enseignant_id,
          salle_code,
          jour_semaine,
          creneau_horaire,
        },
        ctx.maps
      );

      if (conflicts.length > 0) {
        const primary = conflicts[0];
        return res.status(409).json({
          error: primary.message,
          resource: primary.resource,
          message: primary.message,
          conflicts,
        });
      }

      const modeDegrade = r13.status === 'MODE_DEGRADE' || r13.modeDegrade;
      const r13Verifie = !modeDegrade;
      // Server-authoritative status on creation
      const statut = 'BROUILLON';
      const newId = crypto.randomUUID();
      const now = new Date().toISOString();
      let createdSeance: Seance | null = null;

      if (isSupabaseActive() && supabaseAdmin) {
        const { data, error } = await supabaseAdmin
          .from('seances')
          .insert({
            id: newId,
            emploi_du_temps_id,
            section_id: sectionId,
            module_id,
            groupe_id,
            enseignant_id,
            salle_code,
            type,
            statut,
            jour_semaine,
            creneau_horaire,
            heure_debut: parsedSlot.startStr,
            heure_fin: parsedSlot.endStr,
            date_seance,
            r13_verifie: r13Verifie,
            qr_actif: false,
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
          return res.status(500).json({ error: error.message });
        }
        createdSeance = data as Seance;
      } else {
        createdSeance = {
          id: newId,
          emploi_id: emploi_du_temps_id,
          emploi_du_temps_id,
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
          date_seance,
          statut,
          r13_verifie: r13Verifie,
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
          section_id: sectionId,
          module_id,
          groupe_id,
          enseignant_id,
          salle_code,
          type,
          jour_semaine,
          creneau_horaire,
          statut,
          modeDegrade,
          r13_verifie: r13Verifie,
        },
      });

      return res.status(201).json({
        seance: enrichSeanceRecord(createdSeance, ctx.maps),
        modeDegrade,
        warning: modeDegrade
          ? 'Mode Dégradé actif (R13 hors ligne) : séance enregistrée en brouillon non vérifié.'
          : null,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * PATCH /api/seances/:id
 * Updates a draft seance after checking lock, department ownership, validation, R13, and conflicts.
 */
router.patch(
  '/:id',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const ctx = await loadTimetableContext();
      const existing = ctx.seances.find((s) => s.id === id);

      if (!existing) {
        return res.status(404).json({ error: `Séance '${id}' introuvable` });
      }

      const edtId = getSeanceEdtId(existing) ?? '';
      const edt = edtId ? ctx.maps.edts.get(edtId) : undefined;
      if (edt) {
        const ownership = assertN1OwnsEdt(edt, req.user!);
        if (!ownership.ok) {
          return res.status(ownership.status).json({ error: ownership.error });
        }
        if (isEdtLocked(edt)) {
          return res.status(409).json({
            error: "L'emploi du temps est verrouillé et publié.",
            resource: 'EDT',
            message: "L'emploi du temps est verrouillé et publié.",
          });
        }
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const nextSalleCode =
        typeof body.salle_code === 'string' && body.salle_code.trim()
          ? body.salle_code.trim().toUpperCase()
          : existing.salle_code;
      const nextModuleId =
        typeof body.module_id === 'string' && body.module_id.trim()
          ? body.module_id.trim()
          : existing.module_id;
      const nextEnseignantId =
        typeof body.enseignant_id === 'string' && body.enseignant_id.trim()
          ? body.enseignant_id.trim()
          : existing.enseignant_id;
      const nextJourSemaine =
        typeof body.jour_semaine === 'string' && body.jour_semaine.trim()
          ? normalizeDay(body.jour_semaine)
          : normalizeDay(existing.jour_semaine ?? 'DIMANCHE');
      const nextCreneau =
        typeof body.creneau_horaire === 'string' && body.creneau_horaire.trim()
          ? normalizeSlotString(body.creneau_horaire)
          : normalizeSlotString(existing.creneau_horaire ?? '08:00-09:30');
      const nextTypeRaw =
        typeof body.type === 'string' && body.type.trim()
          ? body.type.trim().toUpperCase()
          : (existing.type ?? 'CM');

      if (nextTypeRaw !== 'CM' && nextTypeRaw !== 'TD' && nextTypeRaw !== 'TP') {
        return res.status(400).json({ error: "Le type de séance doit être 'CM', 'TD' ou 'TP'" });
      }
      const nextType: 'CM' | 'TD' | 'TP' = nextTypeRaw;

      if (!isWorkingDay(nextJourSemaine)) {
        return res.status(400).json({
          error:
            nextJourSemaine === 'VENDREDI'
              ? 'Le vendredi est un jour férié. Jours ouvrables : Samedi à Jeudi.'
              : `Jour invalide '${nextJourSemaine}'.`,
        });
      }

      const parsedSlot = parseSlotToMinutes(nextCreneau);
      if (!parsedSlot || !isValidTimetableSlot(nextCreneau)) {
        return res.status(400).json({
          error: 'Créneau horaire invalide (plage autorisée : 08:00-22:00)',
        });
      }

      const nextSectionId = existing.section_id || edt?.section_id || '';
      let nextGroupeId: string | null = existing.groupe_id;
      if (nextType === 'CM') {
        nextGroupeId = null;
      } else if (body.groupe_id !== undefined) {
        nextGroupeId =
          typeof body.groupe_id === 'string' && body.groupe_id.trim()
            ? body.groupe_id.trim()
            : null;
      }

      if (nextType !== 'CM') {
        if (!nextGroupeId) {
          return res.status(400).json({
            error: `Un groupe cible est obligatoire pour une séance ${nextType}`,
          });
        }
        const grp = ctx.maps.groupes.get(nextGroupeId);
        if (!grp || grp.section_id !== nextSectionId) {
          return res.status(400).json({
            error: "Le groupe ne correspond pas à la section de l'emploi du temps",
          });
        }
      }

      const mod = ctx.maps.modules.get(nextModuleId);
      if (!mod) {
        return res.status(404).json({ error: `Module '${nextModuleId}' introuvable` });
      }
      const qualified = ctx.moduleEnseignants.some(
        (me) => me.module_id === nextModuleId && me.enseignant_id === nextEnseignantId
      );
      if (!qualified) {
        return res.status(400).json({
          error: `Cet enseignant n'est pas affecté au module ${mod.code}.`,
        });
      }

      const nextDateSeance =
        body.date_seance === null
          ? null
          : typeof body.date_seance === 'string' && body.date_seance.trim()
            ? body.date_seance.trim()
            : existing.date_seance;

      let modeDegrade = false;
      let nextR13Verifie = existing.r13_verifie ?? true;

      const roomOrSlotChanged =
        nextSalleCode !== existing.salle_code.trim().toUpperCase() ||
        nextJourSemaine !== normalizeDay(existing.jour_semaine ?? '') ||
        nextCreneau !== normalizeSlotString(existing.creneau_horaire ?? '');

      if (roomOrSlotChanged) {
        const r13 = await checkRoomAvailability(nextSalleCode, nextJourSemaine, nextCreneau);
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
          nextR13Verifie = false;
        } else {
          nextR13Verifie = true;
        }
      }

      const salleObj = ctx.maps.salles.get(nextSalleCode);
      if (salleObj) {
        const requiredCap = getRequiredCapacity(nextType, nextSectionId, nextGroupeId, ctx.groupes);
        if (salleObj.capacite < requiredCap) {
          return res.status(409).json({
            error: `Capacité insuffisante : ${salleObj.code} (${salleObj.capacite} places) < ${requiredCap} étudiants requis.`,
            resource: 'SALLE',
            message: `Capacité insuffisante : ${salleObj.code} (${salleObj.capacite} places) < ${requiredCap} étudiants requis.`,
          });
        }
      }

      const nextStatut = existing.statut === 'ANNULEE' ? 'ANNULEE' : 'BROUILLON';
      if (nextStatut !== 'ANNULEE') {
        const conflicts = detectConflicts(
          ctx.seances,
          {
            emploi_du_temps_id: edtId,
            section_id: nextSectionId,
            module_id: nextModuleId,
            type: nextType,
            groupe_id: nextGroupeId,
            enseignant_id: nextEnseignantId,
            salle_code: nextSalleCode,
            jour_semaine: nextJourSemaine,
            creneau_horaire: nextCreneau,
          },
          ctx.maps,
          id
        );
        if (conflicts.length > 0) {
          const primary = conflicts[0];
          return res.status(409).json({
            error: primary.message,
            resource: primary.resource,
            message: primary.message,
            conflicts,
          });
        }
      }

      const now = new Date().toISOString();
      let updatedSeance: Seance | null = null;

      if (isSupabaseActive() && supabaseAdmin) {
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
            heure_debut: parsedSlot.startStr,
            heure_fin: parsedSlot.endStr,
            date_seance: nextDateSeance,
            r13_verifie: nextR13Verifie,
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
          return res.status(500).json({ error: error.message });
        }
        updatedSeance = data as Seance;
      } else {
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
        memSeance.heure_debut = parsedSlot.startStr;
        memSeance.heure_fin = parsedSlot.endStr;
        memSeance.date_seance = nextDateSeance;
        memSeance.r13_verifie = nextR13Verifie;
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

      return res.json({
        seance: enrichSeanceRecord(updatedSeance, ctx.maps),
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
 * Soft-cancels a draft seance (statut = 'ANNULEE').
 */
router.delete(
  '/:id',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const ctx = await loadTimetableContext();
      const existing = ctx.seances.find((s) => s.id === id);

      if (!existing) {
        return res.status(404).json({ error: `Séance '${id}' introuvable` });
      }

      const edtId = getSeanceEdtId(existing);
      const edt = edtId ? ctx.maps.edts.get(edtId) : undefined;
      if (edt) {
        const ownership = assertN1OwnsEdt(edt, req.user!);
        if (!ownership.ok) {
          return res.status(ownership.status).json({ error: ownership.error });
        }
        if (isEdtLocked(edt)) {
          return res.status(409).json({
            error: "L'emploi du temps est verrouillé et publié.",
            resource: 'EDT',
            message: "L'emploi du temps est verrouillé et publié.",
          });
        }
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
        const { data, error } = await supabaseAdmin
          .from('seances')
          .update({ statut: 'ANNULEE', motif_annulation: motifAnnulation })
          .eq('id', id)
          .select('*')
          .single();

        if (error) {
          return res.status(500).json({ error: error.message });
        }
        cancelledSeance = data as Seance;
      } else {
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

      return res.json({
        message: 'Séance annulée',
        seance: enrichSeanceRecord(cancelledSeance, ctx.maps),
      });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
