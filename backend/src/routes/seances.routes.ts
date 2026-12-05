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
import { invalidateCache } from '../services/data-cache.service.js';
import {
  buildEffectiveSeancesForDate,
  canTeacherTeachSeanceType,
  computeConflictResolutions,
  computeNonBlockingWarnings,
  computeSlotAvailability,
  detectConflicts,
  detectOccurrenceConflicts,
  getRequiredCapacity,
  isRoomCompatibleWithSeanceType,
  isTeacherCompatibleWithModule,
  type ConflictResource,
} from '../services/conflict-engine.service.js';
import { checkRoomAvailability } from '../services/r13.service.js';
import {
  enrichSeanceRecord,
  loadCachedOccurrences,
  loadOccurrencesBySeances,
  loadTimetableContext,
  withTimetableWriteLock,
} from '../services/timetable-data.service.js';
import {
  assertN1OwnsEdt,
  filterVisibleSeances,
  getSeanceEdtId,
  getSeanceRecipientStudentIds,
  isEdtLocked,
} from '../services/timetable-scope.service.js';
import type { Notification, Seance } from '../types/domain.js';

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

  if (text.includes('uq_seance_salle_slot') || text.includes('uq_edt_seance_salle_slot')) {
    const message = 'Conflit détecté : la salle est déjà occupée sur ce créneau.';
    return { status: 409, error: message, resource: 'SALLE', message };
  }
  if (text.includes('uq_seance_enseignant_slot') || text.includes('uq_edt_seance_enseignant_slot')) {
    const message =
      "Conflit détecté : l'enseignant est déjà affecté à une autre séance sur ce créneau.";
    return { status: 409, error: message, resource: 'ENSEIGNANT', message };
  }
  if (text.includes('uq_seance_groupe_slot') || text.includes('uq_edt_seance_groupe_slot')) {
    const message = 'Conflit détecté : le groupe a déjà une séance programmée sur ce créneau.';
    return { status: 409, error: message, resource: 'GROUPE', message };
  }
  if (text.includes('uq_seance_section_cm_slot') || text.includes('uq_edt_seance_section_cm_slot')) {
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
      const type =
        rawType === 'CM' || rawType === 'TD' || rawType === 'TP' || rawType === 'EMD'
          ? rawType
          : undefined;
      const groupeId = typeof req.query.groupe_id === 'string' ? req.query.groupe_id.trim() : undefined;
      const excludeSeanceId =
        typeof req.query.exclude_seance_id === 'string'
          ? req.query.exclude_seance_id.trim()
          : undefined;
      const excludeOccurrenceId =
        typeof req.query.exclude_occurrence_id === 'string'
          ? req.query.exclude_occurrence_id.trim()
          : undefined;
      const dateSeance =
        typeof req.query.date_seance === 'string' && /^\d{4}-\d{2}-\d{2}/.test(req.query.date_seance.trim())
          ? req.query.date_seance.trim().slice(0, 10)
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

      const effectiveSeances = dateSeance
        ? buildEffectiveSeancesForDate(
            ctx.seances,
            await loadCachedOccurrences(),
            dateSeance,
            ctx.maps,
            { excludeOccurrenceId, excludeSeanceId }
          )
        : ctx.seances;

      const availability = computeSlotAvailability({
        edt,
        jourSemaine,
        creneauHoraire,
        type,
        moduleId,
        groupeId,
        excludeSeanceId: dateSeance ? undefined : excludeSeanceId,
        seances: effectiveSeances,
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
    const roleScoped = filterVisibleSeances(
      ctx.seances,
      ctx.edts,
      req.user!,
      ctx.groupes,
      ctx.departements
    );

    const filteredByQuery = roleScoped.filter((s) => {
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

    const occurrencesBySeance = new Map<string, Awaited<ReturnType<typeof loadOccurrencesBySeances>>>();
    const shouldCheckOccurrences =
      filteredByQuery.length > 0 &&
      (includeOccurrences || req.user!.role === ROLES.A2_ENSEIGNANT);
    if (shouldCheckOccurrences) {
      const occs = await loadOccurrencesBySeances(filteredByQuery.map((s) => s.id));
      for (const occ of occs) {
        const list = occurrencesBySeance.get(occ.seance_id) ?? [];
        list.push(occ);
        occurrencesBySeance.set(occ.seance_id, list);
      }
    }

    const filtered =
      req.user!.role === ROLES.A2_ENSEIGNANT
        ? filteredByQuery.filter((s) => {
            const occs = occurrencesBySeance.get(s.id) ?? [];
            // If occurrences exist for this seance and every single one is ANNULEE, hide it from A2's active list
            if (occs.length > 0 && occs.every((o) => o.statut === 'ANNULEE')) {
              return false;
            }
            return true;
          })
        : filteredByQuery;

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
      return await withTimetableWriteLock(async () => {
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

      if (rawType !== 'CM' && rawType !== 'TD' && rawType !== 'TP' && rawType !== 'EMD') {
        return res.status(400).json({
          error: "Le type de séance doit être 'CM', 'TD', 'TP' ou 'EMD'",
        });
      }
      const type: 'CM' | 'TD' | 'TP' | 'EMD' = rawType;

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
      if (edt.semestre_id) {
        const semModLinks = ctx.semestreModules.filter((sm) => sm.semestre_id === edt.semestre_id);
        if (semModLinks.length > 0 && !semModLinks.some((sm) => sm.module_id === module_id)) {
          return res.status(400).json({
            error: `Le module ${mod.code} n'est pas inscrit dans le programme du semestre associé à cet emploi du temps.`,
          });
        }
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
      if (type === 'CM' || type === 'EMD') {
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

      const specialtyCheck = isTeacherCompatibleWithModule(teacher, mod);
      if (!specialtyCheck.ok) {
        return res.status(400).json({
          error: specialtyCheck.reason,
        });
      }

      // V-07: If a validated M0 campaign exists for this department, enforce teacher allocation for (module, type)
      const validatedCampaign = store.campagnes_voeux.find(
        (c) => c.departement_id === (edt.departement_id ?? mod.departement_id) && c.statut === 'VALIDEE'
      );
      if (validatedCampaign && type !== 'EMD') {
        const allocatedForModType = store.affectations.some(
          (a) =>
            a.campagne_id === validatedCampaign.id &&
            a.statut === 'VALIDEE' &&
            a.module_id === module_id &&
            a.type === type &&
            a.enseignant_id === enseignant_id
        );
        if (!allocatedForModType) {
          return res.status(400).json({
            error: `Refus V-07 : ${teacher.nom_complet} n'est pas affecté(e) à ${mod.code} (${type}) dans la campagne M0 validée.`,
          });
        }
      }

      const modLink = ctx.moduleEnseignants.find(
        (me) => me.module_id === module_id && me.enseignant_id === enseignant_id
      );
      if (!modLink) {
        return res.status(400).json({
          error: `${teacher.nom_complet} n'est pas affecté(e) à l'enseignement du module ${mod.code}.`,
        });
      }
      const rankCheck = canTeacherTeachSeanceType(teacher, type, modLink);
      if (!rankCheck.ok) {
        return res.status(400).json({
          error: rankCheck.reason,
          reasonCode: 'TEACHER_RANK_FORBIDS_TYPE',
        });
      }

      // C-02 / RG-05: Enforce room allocation to department when attributions exist
      const deptAttributions = store.attributions_salles.filter(
        (a) => a.departement_id === (edt.departement_id ?? mod.departement_id)
      );
      if (
        deptAttributions.length > 0 &&
        !deptAttributions.some((a) => a.salle_code.toUpperCase() === salle_code)
      ) {
        return res.status(409).json({
          error: `Refus C-02 / RG-05 : la salle ${salle_code} n'est pas attribuée à ce département par la faculté.`,
          resource: 'SALLE',
          reasonCode: 'ROOM_NOT_ALLOCATED',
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
        const roomTypeCheck = isRoomCompatibleWithSeanceType(type, salleObj.type);
        if (!roomTypeCheck.ok) {
          return res.status(409).json({
            error: roomTypeCheck.reason,
            resource: 'SALLE',
            message: roomTypeCheck.reason,
          });
        }
        const requiredCap = getRequiredCapacity(type, sectionId, groupe_id, ctx.groupes);
        if (salleObj.capacite < requiredCap) {
          return res.status(409).json({
            error: `Capacité insuffisante : ${salleObj.code} (${salleObj.capacite} places) < ${requiredCap} étudiants requis.`,
            resource: 'SALLE',
            message: `Capacité insuffisante : ${salleObj.code} (${salleObj.capacite} places) < ${requiredCap} étudiants requis.`,
          });
        }
      }

      const candidateObj = {
        emploi_du_temps_id,
        section_id: sectionId,
        module_id,
        type,
        groupe_id,
        enseignant_id,
        salle_code,
        jour_semaine,
        creneau_horaire,
      };
      const conflicts = detectConflicts(ctx.seances, candidateObj, ctx.maps);

      if (conflicts.length > 0) {
        const primary = conflicts[0];
        const resolutions = computeConflictResolutions(ctx.seances, candidateObj, ctx.maps, undefined, 3);
        return res.status(409).json({
          error: primary.message,
          resource: primary.resource,
          reasonCode: primary.reasonCode,
          message: primary.message,
          conflicts,
          resolutions,
        });
      }

      const warnings = computeNonBlockingWarnings(ctx.seances, candidateObj, ctx.maps);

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
        invalidateCache('table:seances');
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
        warnings,
        warning: modeDegrade
          ? 'Mode Dégradé actif (R13 hors ligne) : séance enregistrée en brouillon non vérifié.'
          : warnings[0]?.message ?? null,
      });
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/seances/swap
 * Atomically swaps the day and time slot of two draft seances after validating locks, R13, and conflicts.
 */
router.post(
  '/swap',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      return await withTimetableWriteLock(async () => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const seanceAId =
        typeof body.seance_a_id === 'string' ? body.seance_a_id.trim() : '';
      const seanceBId =
        typeof body.seance_b_id === 'string' ? body.seance_b_id.trim() : '';

      if (!seanceAId || !seanceBId) {
        return res.status(400).json({
          error: 'seance_a_id et seance_b_id sont obligatoires pour échanger deux séances.',
        });
      }
      if (seanceAId === seanceBId) {
        return res.status(400).json({
          error: 'Impossible d’échanger une séance avec elle-même.',
        });
      }

      const ctx = await loadTimetableContext();
      const seanceA = ctx.seances.find((s) => s.id === seanceAId);
      const seanceB = ctx.seances.find((s) => s.id === seanceBId);
      if (!seanceA || !seanceB) {
        return res.status(404).json({ error: 'Séance introuvable pour l’échange.' });
      }
      if (
        seanceA.statut === 'ANNULEE' ||
        seanceB.statut === 'ANNULEE' ||
        seanceA.archivee ||
        seanceB.archivee
      ) {
        return res.status(409).json({
          error: 'Impossible d’échanger une séance annulée ou archivée.',
        });
      }

      const edtAId = getSeanceEdtId(seanceA) ?? '';
      const edtBId = getSeanceEdtId(seanceB) ?? '';
      const edtA = edtAId ? ctx.maps.edts.get(edtAId) : undefined;
      const edtB = edtBId ? ctx.maps.edts.get(edtBId) : undefined;

      for (const edt of [edtA, edtB]) {
        if (!edt) continue;
        const ownership = assertN1OwnsEdt(edt, req.user!);
        if (!ownership.ok) {
          return res.status(ownership.status).json({ error: ownership.error });
        }
        if (isEdtLocked(edt)) {
          return res.status(409).json({
            error: "L'emploi du temps est verrouillé et publié.",
            resource: 'EDT',
            reasonCode: 'EDT_LOCKED',
            message: "L'emploi du temps est verrouillé et publié.",
          });
        }
      }

      const dayA = normalizeDay(seanceA.jour_semaine ?? 'DIMANCHE');
      const slotA = normalizeSlotString(seanceA.creneau_horaire ?? '08:00-09:30');
      const dayB = normalizeDay(seanceB.jour_semaine ?? 'DIMANCHE');
      const slotB = normalizeSlotString(seanceB.creneau_horaire ?? '08:00-09:30');

      const parsedA = parseSlotToMinutes(slotA);
      const parsedB = parseSlotToMinutes(slotB);
      if (!isWorkingDay(dayA) || !isWorkingDay(dayB) || !parsedA || !parsedB) {
        return res.status(400).json({ error: 'Créneau ou jour invalide pour l’échange.' });
      }

      if (dayA === dayB && slotA === slotB) {
        return res.json({
          unchanged: true,
          seances: [
            enrichSeanceRecord(seanceA, ctx.maps),
            enrichSeanceRecord(seanceB, ctx.maps),
          ],
          modeDegrade: false,
          warning: null,
        });
      }

      const sectionAId = seanceA.section_id || edtA?.section_id || '';
      const sectionBId = seanceB.section_id || edtB?.section_id || '';

      // R13 availability at destination slots
      const [r13A, r13B] = await Promise.all([
        checkRoomAvailability(seanceA.salle_code, dayB, slotB),
        checkRoomAvailability(seanceB.salle_code, dayA, slotA),
      ]);

      for (const [r13, s] of [
        [r13A, seanceA],
        [r13B, seanceB],
      ] as const) {
        if (r13.status === 'NOT_FOUND') {
          return res.status(404).json({
            error: r13.reason ?? `Salle '${s.salle_code}' introuvable dans R13`,
          });
        }
        if (r13.status === 'MAINTENANCE') {
          return res.status(409).json({
            error: `Salle ${s.salle_code} en maintenance (R13) sur le créneau cible.`,
            resource: 'SALLE',
            reasonCode: 'MAINTENANCE',
            code: s.salle_code,
            message: `Salle ${s.salle_code} en maintenance (R13) sur le créneau cible.`,
          });
        }
      }

      const modeDegrade =
        r13A.status === 'MODE_DEGRADE' ||
        r13A.modeDegrade ||
        r13B.status === 'MODE_DEGRADE' ||
        r13B.modeDegrade;
      const nextR13A = r13A.status === 'MODE_DEGRADE' || r13A.modeDegrade ? false : true;
      const nextR13B = r13B.status === 'MODE_DEGRADE' || r13B.modeDegrade ? false : true;

      const candidateA = {
        emploi_du_temps_id: edtAId,
        section_id: sectionAId,
        module_id: seanceA.module_id,
        type: (seanceA.type ?? 'CM') as 'CM' | 'TD' | 'TP',
        groupe_id: seanceA.groupe_id,
        enseignant_id: seanceA.enseignant_id,
        salle_code: seanceA.salle_code,
        jour_semaine: dayB,
        creneau_horaire: slotB,
      };
      const candidateB = {
        emploi_du_temps_id: edtBId,
        section_id: sectionBId,
        module_id: seanceB.module_id,
        type: (seanceB.type ?? 'CM') as 'CM' | 'TD' | 'TP',
        groupe_id: seanceB.groupe_id,
        enseignant_id: seanceB.enseignant_id,
        salle_code: seanceB.salle_code,
        jour_semaine: dayA,
        creneau_horaire: slotA,
      };

      const excluded: [string, string] = [seanceA.id, seanceB.id];
      const conflictsA = detectConflicts(ctx.seances, candidateA, ctx.maps, excluded);
      const conflictsB = detectConflicts(ctx.seances, candidateB, ctx.maps, excluded);
      const crossConflicts = detectConflicts(
        [{ ...seanceB, jour_semaine: dayA, creneau_horaire: slotA }],
        candidateA,
        ctx.maps
      );

      const allConflicts = [...conflictsA, ...conflictsB, ...crossConflicts];
      if (allConflicts.length > 0) {
        const primary = allConflicts[0];
        return res.status(409).json({
          error: primary.message,
          message: primary.message,
          resource: primary.resource,
          reasonCode: primary.reasonCode,
          conflicts: allConflicts,
        });
      }

      const now = new Date().toISOString();
      let updatedA: Seance;
      let updatedB: Seance;

      if (isSupabaseActive() && supabaseAdmin) {
        const { data: dA, error: errA } = await supabaseAdmin
          .from('seances')
          .update({
            jour_semaine: dayB,
            creneau_horaire: slotB,
            heure_debut: parsedB.startStr,
            heure_fin: parsedB.endStr,
            statut: 'BROUILLON',
            r13_verifie: nextR13A,
          })
          .eq('id', seanceA.id)
          .select('*')
          .single();

        if (errA) {
          const pgConflict = mapPostgresConflict(errA);
          if (pgConflict) {
            return res.status(409).json({
              error: pgConflict.error,
              resource: pgConflict.resource,
              message: pgConflict.message,
            });
          }
          return res.status(500).json({ error: errA.message });
        }

        const { data: dB, error: errB } = await supabaseAdmin
          .from('seances')
          .update({
            jour_semaine: dayA,
            creneau_horaire: slotA,
            heure_debut: parsedA.startStr,
            heure_fin: parsedA.endStr,
            statut: 'BROUILLON',
            r13_verifie: nextR13B,
          })
          .eq('id', seanceB.id)
          .select('*')
          .single();

        if (errB) {
          // Roll back first update on failure
          await supabaseAdmin
            .from('seances')
            .update({
              jour_semaine: dayA,
              creneau_horaire: slotA,
              heure_debut: parsedA.startStr,
              heure_fin: parsedA.endStr,
              statut: seanceA.statut,
              r13_verifie: seanceA.r13_verifie,
            })
            .eq('id', seanceA.id);

          const pgConflict = mapPostgresConflict(errB);
          if (pgConflict) {
            return res.status(409).json({
              error: pgConflict.error,
              resource: pgConflict.resource,
              message: pgConflict.message,
            });
          }
          return res.status(500).json({ error: errB.message });
        }

        updatedA = dA as Seance;
        updatedB = dB as Seance;
        invalidateCache('table:seances');
      } else {
        const memA = store.seances.find((s) => s.id === seanceA.id);
        const memB = store.seances.find((s) => s.id === seanceB.id);
        if (!memA || !memB) {
          return res.status(404).json({ error: 'Séance introuvable en mémoire.' });
        }
        memA.jour_semaine = dayB;
        memA.creneau_horaire = slotB;
        memA.heure_debut = parsedB.startStr;
        memA.heure_fin = parsedB.endStr;
        memA.statut = 'BROUILLON';
        memA.r13_verifie = nextR13A;
        memA.updated_at = now;

        memB.jour_semaine = dayA;
        memB.creneau_horaire = slotA;
        memB.heure_debut = parsedA.startStr;
        memB.heure_fin = parsedA.endStr;
        memB.statut = 'BROUILLON';
        memB.r13_verifie = nextR13B;
        memB.updated_at = now;

        updatedA = memA;
        updatedB = memB;
      }

      await logAudit({
        entiteType: 'SEANCE',
        entiteId: seanceA.id,
        action: 'SWAP_SEANCES',
        acteurId: req.user?.id ?? null,
        details: {
          seance_a_id: seanceA.id,
          seance_b_id: seanceB.id,
          from_a: `${dayA} ${slotA}`,
          from_b: `${dayB} ${slotB}`,
          modeDegrade,
        },
      });

      return res.json({
        seances: [
          enrichSeanceRecord(updatedA, ctx.maps),
          enrichSeanceRecord(updatedB, ctx.maps),
        ],
        modeDegrade,
        warning: modeDegrade
          ? 'Mode Dégradé actif (R13 hors ligne) : échange enregistré en brouillon.'
          : null,
      });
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
      return await withTimetableWriteLock(async () => {
      const { id } = req.params;
      const ctx = await loadTimetableContext();
      const existing = ctx.seances.find((s) => s.id === id);

      if (!existing) {
        return res.status(404).json({ error: `Séance '${id}' introuvable` });
      }
      if (existing.archivee) {
        return res.status(409).json({
          error: 'Impossible de modifier une séance archivée.',
          resource: 'EDT',
        });
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const allowPublishedEdit = body.allowPublishedEdit === true;
      const editMotif = typeof body.motif === 'string' ? body.motif.trim() : '';

      const edtId = getSeanceEdtId(existing) ?? '';
      const edt = edtId ? ctx.maps.edts.get(edtId) : undefined;
      if (edt) {
        const ownership = assertN1OwnsEdt(edt, req.user!);
        if (!ownership.ok) {
          return res.status(ownership.status).json({ error: ownership.error });
        }
        if (isEdtLocked(edt) && !allowPublishedEdit) {
          return res.status(409).json({
            error: "L'emploi du temps est verrouillé et publié.",
            resource: 'EDT',
            message: "L'emploi du temps est verrouillé et publié.",
          });
        }
        if (isEdtLocked(edt) && allowPublishedEdit && editMotif.length < 3) {
          return res.status(400).json({
            error: 'Un motif est obligatoire pour modifier une séance publiée (E-08 / RG-16).',
          });
        }
      }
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

      if (nextTypeRaw !== 'CM' && nextTypeRaw !== 'TD' && nextTypeRaw !== 'TP' && nextTypeRaw !== 'EMD') {
        return res.status(400).json({ error: "Le type de séance doit être 'CM', 'TD', 'TP' ou 'EMD'" });
      }
      const nextType: 'CM' | 'TD' | 'TP' | 'EMD' = nextTypeRaw;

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
      if (nextType === 'CM' || nextType === 'EMD') {
        nextGroupeId = null;
      } else if (body.groupe_id !== undefined) {
        nextGroupeId =
          typeof body.groupe_id === 'string' && body.groupe_id.trim()
            ? body.groupe_id.trim()
            : null;
      }

      if (nextType !== 'CM' && nextType !== 'EMD') {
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
      const nextTeacher = ctx.maps.utilisateurs.get(nextEnseignantId);
      if (!nextTeacher || nextTeacher.role !== ROLES.A2_ENSEIGNANT) {
        return res.status(400).json({
          error: "L'utilisateur sélectionné n'est pas un enseignant valide (A2)",
        });
      }
      const nextSpecialtyCheck = isTeacherCompatibleWithModule(nextTeacher, mod);
      if (!nextSpecialtyCheck.ok) {
        return res.status(400).json({
          error: nextSpecialtyCheck.reason,
        });
      }
      const modLink = ctx.moduleEnseignants.find(
        (me) => me.module_id === nextModuleId && me.enseignant_id === nextEnseignantId
      );
      if (!modLink) {
        return res.status(400).json({
          error: `Cet enseignant n'est pas affecté au module ${mod.code}.`,
        });
      }
      const nextRankCheck = canTeacherTeachSeanceType(nextTeacher, nextType, modLink);
      if (!nextRankCheck.ok) {
        return res.status(400).json({
          error: nextRankCheck.reason,
          reasonCode: 'TEACHER_RANK_FORBIDS_TYPE',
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
        const roomTypeCheck = isRoomCompatibleWithSeanceType(nextType, salleObj.type);
        if (!roomTypeCheck.ok) {
          return res.status(409).json({
            error: roomTypeCheck.reason,
            resource: 'SALLE',
            message: roomTypeCheck.reason,
          });
        }
        const requiredCap = getRequiredCapacity(nextType, nextSectionId, nextGroupeId, ctx.groupes);
        if (salleObj.capacite < requiredCap) {
          return res.status(409).json({
            error: `Capacité insuffisante : ${salleObj.code} (${salleObj.capacite} places) < ${requiredCap} étudiants requis.`,
            resource: 'SALLE',
            message: `Capacité insuffisante : ${salleObj.code} (${salleObj.capacite} places) < ${requiredCap} étudiants requis.`,
          });
        }
      }

      const nextStatut =
        existing.statut === 'ANNULEE'
          ? 'ANNULEE'
          : edt && isEdtLocked(edt) && allowPublishedEdit
            ? 'PUBLIEE'
            : 'BROUILLON';
      if (nextStatut !== 'ANNULEE') {
        const patchCandidate = {
          emploi_du_temps_id: edtId,
          section_id: nextSectionId,
          module_id: nextModuleId,
          type: nextType,
          groupe_id: nextGroupeId,
          enseignant_id: nextEnseignantId,
          salle_code: nextSalleCode,
          jour_semaine: nextJourSemaine,
          creneau_horaire: nextCreneau,
        };
        const conflicts = detectConflicts(ctx.seances, patchCandidate, ctx.maps, id);
        if (conflicts.length > 0) {
          const primary = conflicts[0];
          const resolutions = computeConflictResolutions(ctx.seances, patchCandidate, ctx.maps, id, 3);
          return res.status(409).json({
            error: primary.message,
            resource: primary.resource,
            reasonCode: primary.reasonCode,
            message: primary.message,
            conflicts,
            resolutions,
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
        invalidateCache('table:seances');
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

        if (edt && isEdtLocked(edt) && allowPublishedEdit) {
          for (const occ of store.seance_occurrences) {
            if (occ.seance_id === id && occ.statut === 'PLANIFIEE' && !occ.est_modifiee) {
              occ.salle_code = nextSalleCode;
              occ.enseignant_id = nextEnseignantId;
              if (occ.type_grille !== 'RAMADAN') {
                occ.creneau_horaire = nextCreneau;
                occ.heure_debut = parsedSlot.startStr;
                occ.heure_fin = parsedSlot.endStr;
              }
            }
          }
        }
      }

      await logAudit({
        entiteType: 'SEANCE',
        entiteId: id,
        action: edt && isEdtLocked(edt) && allowPublishedEdit ? 'MOVE_PUBLISHED_SEANCE' : 'UPDATE_SEANCE',
        acteurId: req.user?.id ?? null,
        avant: {
          salle_code: existing.salle_code,
          jour_semaine: existing.jour_semaine,
          creneau_horaire: existing.creneau_horaire,
          enseignant_id: existing.enseignant_id,
        },
        apres: {
          salle_code: nextSalleCode,
          jour_semaine: nextJourSemaine,
          creneau_horaire: nextCreneau,
          enseignant_id: nextEnseignantId,
        },
        motif: editMotif || null,
        details: {
          salle_code: nextSalleCode,
          jour_semaine: nextJourSemaine,
          creneau_horaire: nextCreneau,
          statut: nextStatut,
          modeDegrade,
        },
      });

      // E-08: When a published seance is modified/moved, notify ONLY affected teacher and students
      if (edt && isEdtLocked(edt) && allowPublishedEdit) {
        const affectedStudents = await getSeanceRecipientStudentIds(updatedSeance, ctx.groupes);
        const recipients = new Set<string>([updatedSeance.enseignant_id, ...affectedStudents]);
        const notifList: Notification[] = Array.from(recipients).map((destId) => ({
          id: crypto.randomUUID(),
          destinataire_id: destId,
          titre: `Séance déplacée — ${mod.code}`,
          message: `La séance ${mod.code} (${nextType}) a été déplacée vers ${nextJourSemaine} ${nextCreneau} en ${nextSalleCode}. Motif : ${editMotif}`,
          type: 'SEANCE_MODIFIEE',
          severite: 'WARNING',
          lu: false,
          lue: false,
          lien_action: '/portal?tab=timetable',
          metadata: { seance_id: id, edt_id: edtId },
          lue_a: null,
          created_at: now,
        }));
        store.notifications.push(...notifList);
      }

      return res.json({
        seance: enrichSeanceRecord(updatedSeance, ctx.maps),
        modeDegrade,
        warning: modeDegrade
          ? 'Mode Dégradé actif (R13 hors ligne) : séance enregistrée en brouillon.'
          : null,
      });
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
      return await withTimetableWriteLock(async () => {
      const { id } = req.params;
      const ctx = await loadTimetableContext();
      const existing = ctx.seances.find((s) => s.id === id);

      if (!existing) {
        return res.status(404).json({ error: `Séance '${id}' introuvable` });
      }
      if (existing.archivee) {
        return res.status(409).json({
          error: 'Impossible d’annuler une séance archivée.',
          resource: 'EDT',
        });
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
          .update({ statut: 'ANNULEE', qr_actif: false, motif_annulation: motifAnnulation })
          .eq('id', id)
          .select('*')
          .single();

        if (error) {
          return res.status(500).json({ error: error.message });
        }

        await supabaseAdmin
          .from('seance_occurrences')
          .update({ statut: 'ANNULEE', motif_annulation: motifAnnulation })
          .eq('seance_id', id)
          .in('statut', ['PLANIFIEE', 'RATTRAPAGE']);

        await supabaseAdmin
          .from('sessions_qr')
          .update({ active: false, cloture_a: now })
          .eq('seance_id', id)
          .eq('active', true);

        cancelledSeance = data as Seance;
        invalidateCache('table:seances', 'table:seance_occurrences', 'table:sessions_qr');
      }

      const memSeance = store.seances.find((s) => s.id === id);
      if (memSeance) {
        memSeance.statut = 'ANNULEE';
        memSeance.qr_actif = false;
        memSeance.motif_annulation = motifAnnulation;
        memSeance.updated_at = now;
        if (!cancelledSeance) cancelledSeance = memSeance;
      } else if (!isSupabaseActive() || !supabaseAdmin) {
        return res.status(404).json({ error: `Séance '${id}' introuvable` });
      }

      for (const occ of store.seance_occurrences) {
        if (occ.seance_id === id && occ.statut !== 'EFFECTUEE') {
          occ.statut = 'ANNULEE';
          occ.motif_annulation = motifAnnulation;
        }
      }
      for (const qr of store.sessions_qr) {
        if (qr.seance_id === id && qr.active) {
          qr.active = false;
          qr.cloture_a = now;
        }
      }

      if (!cancelledSeance) {
        return res.status(404).json({ error: `Séance '${id}' introuvable` });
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
      });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
