import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { supabaseAdmin } from '../../config/supabase.js';
import {
  DAY_TO_UTC_WEEKDAY,
  isValidTimetableSlot,
  isWorkingDay,
  normalizeDay,
  normalizeSlotString,
  parseSlotToMinutes,
} from '../config/timetable.constants.js';
import store, { ROLES, isSupabaseActive } from '../data/store.js';
import {
  authenticateJWT,
  requireRole,
  requireRoleOrDelegated,
} from '../middleware/auth.middleware.js';
import { logAudit } from '../services/audit.service.js';
import {
  buildEffectiveSeancesForDate,
  canTeacherTeachSeanceType,
  detectConflicts,
  detectOccurrenceConflicts,
  getRequiredCapacity,
  isRoomCompatibleWithSeanceType,
  isTeacherCompatibleWithModule,
} from '../services/conflict-engine.service.js';
import { checkRoomAvailability } from '../services/r13.service.js';
import {
  detectTeacherAbsences,
  getTeacherAbsencesFast,
  linkRattrapageToTeacherAbsence,
} from '../services/teacher-absence.service.js';
import { CACHE_TTL, cachedQuery, invalidateCache } from '../services/data-cache.service.js';
import { loadCachedOccurrences, loadTimetableContext } from '../services/timetable-data.service.js';
import {
  getSeanceEdtId,
  getSeanceRecipientStudentIds,
} from '../services/timetable-scope.service.js';
import type { DemandeRattrapage, Notification, Seance, SeanceOccurrence } from '../types/domain.js';

const router = Router();

async function loadDemandes(): Promise<DemandeRattrapage[]> {
  if (isSupabaseActive() && supabaseAdmin) {
    const admin = supabaseAdmin;
    return cachedQuery(
      'table:demandes_rattrapage',
      CACHE_TTL.DYNAMIC_MS,
      async () => {
        const { data, error } = await admin
          .from('demandes_rattrapage')
          .select('*')
          .order('soumis_a', { ascending: false });
        if (!error && Array.isArray(data)) {
          return data as DemandeRattrapage[];
        }
        return [...store.demandes_rattrapage].sort((a, b) =>
          (b.soumis_a || '').localeCompare(a.soumis_a || '')
        );
      },
      { staleMaxMs: CACHE_TTL.DYNAMIC_STALE_MS }
    );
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
    invalidateCache('table:notifications');
  } else {
    store.notifications.push(entry);
  }
}

/**
 * GET /api/rattrapages
 * Lists W4 makeup/replacement requests scoped by role with 3-step visual timeline.
 */
router.get(
  '/',
  authenticateJWT,
  requireRoleOrDelegated(
    ['UNLOCK_TIMETABLE', 'MANAGE_EXAM_SCHEDULES', 'VIEW_DASHBOARDS_PDF'],
    ROLES.A2_ENSEIGNANT,
    ROLES.N1_CHEF_DEPT,
    ROLES.N2_DOYEN,
    ROLES.N3_RECTORAT
  ),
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
        if (user.role === ROLES.N2_DOYEN || user.role === ROLES.R2_ADJOINT) {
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
      if (orig.archivee || (orig.statut !== 'PUBLIEE' && orig.statut !== 'RATTRAPAGE')) {
        return res.status(400).json({
          error: orig.archivee
            ? 'Cette séance appartient à une version archivée de l’emploi du temps'
            : 'La séance doit être publiée avant de demander un rattrapage ou remplacement',
        });
      }

      const edtId = getSeanceEdtId(orig) ?? '';
      const edt = ctx.maps.edts.get(edtId);
      if (!edt) {
        return res.status(404).json({ error: 'Emploi du temps associé introuvable' });
      }

      const isCompensation = type_demande === 'REMPLACEMENT' && !remplacant_id;
      const usesTargetSlot = type_demande === 'RATTRAPAGE' || isCompensation;
      const checkDay = usesTargetSlot ? jour_semaine : normalizeDay(orig.jour_semaine ?? '');
      const checkSlot = usesTargetSlot
        ? creneau_horaire
        : normalizeSlotString(orig.creneau_horaire ?? '');
      const checkRoom = usesTargetSlot ? (salle_code || null) : orig.salle_code;
      const checkTeacher =
        type_demande === 'REMPLACEMENT' && remplacant_id ? remplacant_id : req.user!.id;

      if (usesTargetSlot) {
        if (!checkDay || !checkSlot) {
          return res.status(400).json({
            error: 'jour_semaine et creneau_horaire sont requis',
          });
        }
        if (!isWorkingDay(checkDay)) {
          return res.status(400).json({
            error:
              checkDay === 'VENDREDI'
                ? 'Le vendredi est un jour férié. Choisissez un jour de Samedi à Jeudi.'
                : `Jour invalide '${checkDay}'.`,
          });
        }
        if (!isValidTimetableSlot(checkSlot)) {
          return res.status(400).json({
            error: 'Créneau horaire invalide (plage autorisée : 08:00-22:00)',
          });
        }
        if (date_proposee) {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(date_proposee)) {
            return res.status(400).json({ error: 'date_proposee doit être au format YYYY-MM-DD' });
          }
          const parsedDateMs = Date.parse(`${date_proposee}T00:00:00Z`);
          const expectedWeekday = DAY_TO_UTC_WEEKDAY[checkDay];
          if (Number.isNaN(parsedDateMs) || new Date(parsedDateMs).getUTCDay() !== expectedWeekday) {
            return res.status(400).json({
              error: `La date proposée (${date_proposee}) ne correspond pas au jour choisi (${checkDay})`,
            });
          }
        }

        if (checkRoom) {
          const r13 = await checkRoomAvailability(checkRoom, checkDay, checkSlot);
          if (r13.status === 'NOT_FOUND') {
            return res.status(404).json({ error: r13.reason ?? `Salle '${checkRoom}' introuvable` });
          }
          if (r13.status === 'MAINTENANCE') {
            return res.status(409).json({
              error: 'Salle en maintenance (R13) : créneau refusé.',
              resource: 'SALLE',
              reasonCode: 'MAINTENANCE',
              code: checkRoom,
              message: 'Salle en maintenance (R13) : créneau refusé.',
            });
          }

          const salleObj = ctx.maps.salles.get(checkRoom);
          if (salleObj) {
            const roomTypeCheck = isRoomCompatibleWithSeanceType(orig.type ?? 'CM', salleObj.type);
            if (!roomTypeCheck.ok) {
              return res.status(409).json({
                error: roomTypeCheck.reason,
                resource: 'SALLE',
                message: roomTypeCheck.reason,
              });
            }
          }
          const requiredCap = getRequiredCapacity(
            orig.type ?? 'CM',
            orig.section_id || edt.section_id || '',
            orig.groupe_id,
            ctx.groupes
          );
          if (salleObj && salleObj.capacite < requiredCap) {
            return res.status(409).json({
              error: `Capacité insuffisante : ${salleObj.code} (${salleObj.capacite} places) < ${requiredCap}`,
              resource: 'SALLE',
            });
          }
        }

        const existingDemandes = await loadDemandes();
        const pendingVirtualSeances: Seance[] = existingDemandes
          .filter((d) => d.statut === 'EN_ATTENTE' && (d.type_demande === 'RATTRAPAGE' || !d.remplacant_id))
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

        const occurrences = date_proposee ? await loadCachedOccurrences() : [];
        const baseSeances = date_proposee
          ? [
              ...buildEffectiveSeancesForDate(ctx.seances, occurrences, date_proposee, ctx.maps, {
                excludeSeanceId: isCompensation ? orig.id : undefined,
              }),
              ...pendingVirtualSeances.filter(
                (p) => !p.date_seance || p.date_seance.slice(0, 10) === date_proposee
              ),
            ]
          : [...ctx.seances, ...pendingVirtualSeances];

        const conflicts = detectConflicts(
          baseSeances,
          {
            emploi_du_temps_id: edtId,
            section_id: orig.section_id || edt.section_id || '',
            module_id: orig.module_id,
            type: orig.type ?? 'CM',
            groupe_id: orig.groupe_id,
            enseignant_id: req.user!.id,
            salle_code: checkRoom ?? '__NO_ROOM__',
            jour_semaine: checkDay,
            creneau_horaire: checkSlot,
          },
          ctx.maps,
          isCompensation ? orig.id : undefined
        );
        if (conflicts.length > 0) {
          return res.status(409).json({
            error: conflicts[0].message,
            resource: conflicts[0].resource,
            reasonCode: conflicts[0].reasonCode,
            message: conflicts[0].message,
            conflicts,
          });
        }
      } else {
        // REMPLACEMENT par un autre enseignant (AE-06)
        if (!remplacant_id) {
          return res.status(400).json({ error: 'remplacant_id est requis pour un remplacement' });
        }
        if (remplacant_id === req.user!.id) {
          return res.status(400).json({ error: 'Le remplaçant doit être un autre enseignant' });
        }
        const remp = ctx.maps.utilisateurs.get(remplacant_id);
        if (!remp || remp.role !== ROLES.A2_ENSEIGNANT) {
          return res.status(400).json({ error: 'Remplaçant invalide (rôle A2 requis)' });
        }
        const origMod = ctx.maps.modules.get(orig.module_id);
        if (origMod) {
          const specialtyCheck = isTeacherCompatibleWithModule(remp, origMod);
          if (!specialtyCheck.ok) {
            return res.status(400).json({ error: specialtyCheck.reason });
          }
        }
        const modLink = ctx.moduleEnseignants.find(
          (me) => me.module_id === orig.module_id && me.enseignant_id === remplacant_id
        );
        if (!modLink) {
          return res.status(400).json({
            error: "L'enseignant remplaçant sélectionné n'est pas qualifié pour ce module",
          });
        }
        const rempRankCheck = canTeacherTeachSeanceType(remp, orig.type ?? 'CM', modLink);
        if (!rempRankCheck.ok) {
          return res.status(400).json({ error: rempRankCheck.reason });
        }
        const conflicts = detectConflicts(
          ctx.seances,
          {
            emploi_du_temps_id: edtId,
            section_id: orig.section_id || edt.section_id || '',
            module_id: orig.module_id,
            type: orig.type ?? 'CM',
            groupe_id: orig.groupe_id,
            enseignant_id: checkTeacher,
            salle_code: checkRoom ?? orig.salle_code,
            jour_semaine: checkDay,
            creneau_horaire: checkSlot,
          },
          ctx.maps,
          orig.id
        );
        if (conflicts.length > 0) {
          return res.status(409).json({
            error: conflicts[0].message,
            resource: conflicts[0].resource,
            reasonCode: conflicts[0].reasonCode,
            message: conflicts[0].message,
            conflicts,
          });
        }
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

      linkRattrapageToTeacherAbsence(seance_origine_id);
      invalidateCache('table:demandes_rattrapage');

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
          message: `${req.user!.nom_complet} signale une absence et propose ${checkDay} ${checkSlot}${checkRoom ? ` en ${checkRoom}` : ' (salle à assigner)'}.`,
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
      const body = (req.body ?? {}) as {
        statut?: unknown;
        commentaire_decision?: unknown;
        salle_code?: unknown;
      };
      const decision =
        typeof body.statut === 'string' ? body.statut.trim().toUpperCase() : '';
      const commentaire =
        typeof body.commentaire_decision === 'string' ? body.commentaire_decision.trim() : null;
      const chosenRoom =
        typeof body.salle_code === 'string' && body.salle_code.trim()
          ? body.salle_code.trim().toUpperCase()
          : null;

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
      let approvedRoom: string | null = demande.salle_code ?? null;

      if (decision === 'APPROUVEE') {
        const targetDay = normalizeDay(demande.jour_semaine ?? orig.jour_semaine ?? 'DIMANCHE');
        const targetSlot = normalizeSlotString(
          demande.creneau_horaire ?? orig.creneau_horaire ?? '08:00-09:30'
        );
        const targetRoom =
          chosenRoom ??
          (demande.salle_code ? demande.salle_code.trim().toUpperCase() : null) ??
          (demande.type_demande === 'REMPLACEMENT' && demande.remplacant_id
            ? orig.salle_code.trim().toUpperCase()
            : null);
        const targetTeacher =
          demande.type_demande === 'REMPLACEMENT' && demande.remplacant_id
            ? demande.remplacant_id
            : demande.enseignant_id;

        if (demande.type_demande === 'RATTRAPAGE') {
          if (!targetRoom) {
            return res.status(400).json({
              error: 'Le Chef de Département doit sélectionner une salle pour approuver ce rattrapage.',
              reasonCode: 'ROOM_REQUIRED',
            });
          }
          approvedRoom = targetRoom;
          const deptAttributions = store.attributions_salles.filter(
            (a) => a.departement_id === demande.departement_id
          );
          if (
            deptAttributions.length > 0 &&
            !deptAttributions.some((a) => a.salle_code.toUpperCase() === targetRoom)
          ) {
            return res.status(409).json({
              error: `Refus C-02 / RG-05 : la salle ${targetRoom} n'est pas attribuée à ce département.`,
              resource: 'SALLE',
              reasonCode: 'ROOM_NOT_ALLOCATED',
            });
          }
          const r13 = await checkRoomAvailability(targetRoom, targetDay, targetSlot);
          if (r13.status === 'MAINTENANCE') {
            return res.status(409).json({
              error: 'Impossible de valider : la salle est passée en maintenance (R13).',
              resource: 'SALLE',
              reasonCode: 'MAINTENANCE',
              code: targetRoom,
            });
          }
          const targetSalle = ctx.maps.salles.get(targetRoom);
          if (!targetSalle) {
            return res.status(404).json({ error: `Salle '${targetRoom}' introuvable` });
          }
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
          const requiredCap = getRequiredCapacity(
            orig.type ?? 'CM',
            orig.section_id,
            orig.groupe_id,
            ctx.groupes
          );
          if (targetSalle.capacite < requiredCap) {
            return res.status(409).json({
              error: `Capacité insuffisante : ${targetSalle.code} (${targetSalle.capacite} places) < ${requiredCap}`,
              resource: 'SALLE',
            });
          }
          const occurrences = demande.date_proposee ? await loadCachedOccurrences() : [];
          const conflicts = demande.date_proposee
            ? detectOccurrenceConflicts(
                ctx.seances,
                occurrences,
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
                  date_seance: demande.date_proposee,
                },
                ctx.maps
              )
            : detectConflicts(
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
              reasonCode: conflicts[0].reasonCode,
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
                est_ponctuelle: true,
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
              est_ponctuelle: true,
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
              emploi_du_temps_id: demande.emploi_du_temps_id,
              section_id: orig.section_id,
              module_id: orig.module_id,
              groupe_id: orig.groupe_id,
              type: orig.type ?? 'CM',
              date_seance: demande.date_proposee,
              jour_semaine: targetDay,
              creneau_horaire: targetSlot,
              heure_debut: parsed?.startStr ?? '08:00',
              heure_fin: parsed?.endStr ?? '09:30',
              salle_code: targetRoom,
              enseignant_id: targetTeacher,
              statut: 'RATTRAPAGE',
              est_ajout_ponctuel: true,
            };
            if (isSupabaseActive() && supabaseAdmin) {
              await supabaseAdmin
                .from('seance_occurrences')
                .upsert(occ, { onConflict: 'seance_id,date_seance' });
            } else {
              store.seance_occurrences.push(occ);
            }
          }
        } else if (demande.remplacant_id) {
          const conflicts = detectConflicts(
            ctx.seances,
            {
              emploi_du_temps_id: demande.emploi_du_temps_id,
              section_id: orig.section_id,
              module_id: orig.module_id,
              type: (orig.type ?? 'CM') as 'CM' | 'TD' | 'TP',
              groupe_id: orig.groupe_id,
              enseignant_id: demande.remplacant_id,
              salle_code: orig.salle_code,
              jour_semaine: normalizeDay(orig.jour_semaine ?? 'DIMANCHE'),
              creneau_horaire: normalizeSlotString(orig.creneau_horaire ?? '08:00-09:30'),
            },
            ctx.maps,
            orig.id
          );
          if (conflicts.length > 0) {
            return res.status(409).json({
              error: conflicts[0].message,
              resource: conflicts[0].resource,
              reasonCode: conflicts[0].reasonCode,
              message: conflicts[0].message,
              conflicts,
            });
          }

          // REMPLACEMENT: update teacher on seance
          if (isSupabaseActive() && supabaseAdmin) {
            await supabaseAdmin
              .from('seances')
              .update({ enseignant_id: demande.remplacant_id })
              .eq('id', orig.id);
          } else {
            const memOrig = store.seances.find((s) => s.id === orig.id);
            if (memOrig) {
              memOrig.enseignant_id = demande.remplacant_id;
              memOrig.updated_at = now;
            }
          }
        } else {
          // E-08: Compensation sans remplaçant — déplace la même séance sur le créneau libre proposé
          const compRoom = targetRoom ?? orig.salle_code.trim().toUpperCase();
          approvedRoom = compRoom;
          const r13 = await checkRoomAvailability(compRoom, targetDay, targetSlot);
          if (r13.status === 'MAINTENANCE') {
            return res.status(409).json({
              error: 'Impossible de valider : la salle est passée en maintenance (R13).',
              resource: 'SALLE',
              reasonCode: 'MAINTENANCE',
              code: compRoom,
            });
          }
          const targetSalle = ctx.maps.salles.get(compRoom);
          if (targetSalle) {
            const roomTypeCheck = isRoomCompatibleWithSeanceType(orig.type ?? 'CM', targetSalle.type);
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
              type: (orig.type ?? 'CM') as 'CM' | 'TD' | 'TP',
              groupe_id: orig.groupe_id,
              enseignant_id: demande.enseignant_id,
              salle_code: compRoom,
              jour_semaine: targetDay,
              creneau_horaire: targetSlot,
            },
            ctx.maps,
            orig.id
          );
          if (conflicts.length > 0) {
            return res.status(409).json({
              error: conflicts[0].message,
              resource: conflicts[0].resource,
              reasonCode: conflicts[0].reasonCode,
              message: conflicts[0].message,
              conflicts,
            });
          }

          const parsed = parseSlotToMinutes(targetSlot);
          const nextDateSeance = demande.date_proposee ?? orig.date_seance ?? null;
          if (isSupabaseActive() && supabaseAdmin) {
            const { data: sData, error: sErr } = await supabaseAdmin
              .from('seances')
              .update({
                jour_semaine: targetDay,
                creneau_horaire: targetSlot,
                heure_debut: parsed?.startStr ?? orig.heure_debut ?? '08:00',
                heure_fin: parsed?.endStr ?? orig.heure_fin ?? '09:30',
                salle_code: compRoom,
                date_seance: nextDateSeance,
                r13_verifie: r13.status === 'AVAILABLE',
                updated_at: now,
              })
              .eq('id', orig.id)
              .select('*')
              .single();
            if (sErr) {
              return res.status(409).json({ error: sErr.message });
            }
            createdSeance = sData as Seance;
          } else {
            const memOrig = store.seances.find((s) => s.id === orig.id);
            if (memOrig) {
              memOrig.jour_semaine = targetDay;
              memOrig.creneau_horaire = targetSlot;
              memOrig.heure_debut = parsed?.startStr ?? orig.heure_debut ?? '08:00';
              memOrig.heure_fin = parsed?.endStr ?? orig.heure_fin ?? '09:30';
              memOrig.salle_code = compRoom;
              memOrig.date_seance = nextDateSeance;
              memOrig.r13_verifie = r13.status === 'AVAILABLE';
              memOrig.updated_at = now;
              createdSeance = memOrig;
            }
          }
        }
      }

      if (isSupabaseActive() && supabaseAdmin) {
        const { data, error } = await supabaseAdmin
          .from('demandes_rattrapage')
          .update({
            statut: decision,
            salle_code: approvedRoom,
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
          mem.salle_code = approvedRoom;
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
      await createNotif({
        destinataire_id: demande.enseignant_id,
        titre:
          decision === 'APPROUVEE'
            ? `Demande approuvée (${mod?.code ?? ''})`
            : `Demande refusée (${mod?.code ?? ''})`,
        message:
          decision === 'APPROUVEE'
            ? `Votre demande de ${demande.type_demande.toLowerCase()} a été validée par le département.`
            : `Votre demande a été refusée.${commentaire ? ` Motif : ${commentaire}` : ''}`,
        type: 'RATTRAPAGE',
        severite: decision === 'APPROUVEE' ? 'INFO' : 'WARNING',
        metadata: { demande_id: id },
      });

      if (decision === 'APPROUVEE') {
        if (demande.type_demande === 'REMPLACEMENT' && demande.remplacant_id) {
          const absentTeacherName =
            ctx.maps.utilisateurs.get(demande.enseignant_id)?.nom_complet ?? "l'enseignant";
          await createNotif({
            destinataire_id: demande.remplacant_id,
            titre: `Affectation de remplacement (${mod?.code ?? ''})`,
            message: `Vous êtes affecté(e) en remplacement de ${absentTeacherName} pour ${mod?.code ?? 'la séance'} (${orig.jour_semaine ?? ''} ${orig.creneau_horaire ?? ''} en ${orig.salle_code}).`,
            type: 'RATTRAPAGE',
            severite: 'INFO',
            metadata: { demande_id: id, seance_id: orig.id },
          });
        }

        const isRemplacementTeacher =
          demande.type_demande === 'REMPLACEMENT' && Boolean(demande.remplacant_id);
        const rempName =
          demande.remplacant_id
            ? ctx.maps.utilisateurs.get(demande.remplacant_id)?.nom_complet ?? 'un remplaçant'
            : 'un remplaçant';
        const studentNotifTitle = isRemplacementTeacher
          ? `Remplacement d'enseignant (${mod?.code ?? ''})`
          : `Séance de rattrapage programmée (${mod?.code ?? ''})`;
        const studentNotifMessage = isRemplacementTeacher
          ? `${mod?.code ?? 'Séance'} : ${rempName} assurera le cours le ${orig.jour_semaine ?? ''} ${orig.creneau_horaire ?? ''} en ${orig.salle_code}.`
          : `${mod?.code ?? 'Séance'} : ${demande.jour_semaine ?? orig.jour_semaine} ${demande.creneau_horaire ?? orig.creneau_horaire} en ${demande.salle_code ?? orig.salle_code}.`;

        const students = await getSeanceRecipientStudentIds(orig, ctx.groupes);
        if (students.length > 0) {
          const notifMeta = { demande_id: id, seance_id: createdSeance?.id ?? orig.id };
          if (isSupabaseActive() && supabaseAdmin) {
            const rows = students.map((sid) => ({
              id: crypto.randomUUID(),
              destinataire_id: sid,
              titre: studentNotifTitle,
              message: studentNotifMessage,
              type: 'RATTRAPAGE',
              severite: 'INFO' as const,
              lue: false,
              lien_action: '/portal?tab=timetable',
              metadata: notifMeta,
              created_at: now,
            }));
            await supabaseAdmin.from('notifications').insert(rows);
            invalidateCache('table:notifications');
          } else {
            for (const sid of students) {
              store.notifications.push({
                id: crypto.randomUUID(),
                destinataire_id: sid,
                titre: studentNotifTitle,
                message: studentNotifMessage,
                type: 'RATTRAPAGE',
                severite: 'INFO',
                lu: false,
                lue: false,
                lien_action: '/portal?tab=timetable',
                metadata: notifMeta,
                lue_a: null,
                created_at: now,
              });
            }
          }
        }
      }

      invalidateCache('table:demandes_rattrapage', 'table:seances', 'table:seance_occurrences');
      return res.json({ demande, seance: createdSeance });
    } catch (err) {
      return next(err);
    }
  }
);

function enrichTeacherAbsenceSignals(
  signals: typeof store.teacher_absences,
  ctx: Awaited<ReturnType<typeof loadTimetableContext>>
) {
  const seanceMap = new Map(ctx.seances.map((s) => [s.id, s]));
  return signals.map((sig) => {
    const seance = seanceMap.get(sig.seance_id);
    const mod = ctx.maps.modules.get(sig.module_id);
    const teacher = ctx.maps.utilisateurs.get(sig.enseignant_id);
    const grp = seance?.groupe_id ? ctx.maps.groupes.get(seance.groupe_id) : undefined;
    const sec = seance ? ctx.maps.sections.get(seance.section_id) : undefined;
    const dept = ctx.departements.find((d) => d.id === sig.departement_id);
    const resolver = sig.resolu_par ? ctx.maps.utilisateurs.get(sig.resolu_par) : undefined;
    const remplacant = sig.remplacant_id ? ctx.maps.utilisateurs.get(sig.remplacant_id) : undefined;

    return {
      ...sig,
      enseignant_nom: teacher?.nom_complet ?? 'Enseignant',
      module_code: mod?.code ?? 'MODULE',
      module_nom: mod?.nom ?? mod?.intitule ?? mod?.code ?? 'Module',
      seance_type: seance?.type ?? 'CM',
      groupe_code: grp?.code ?? null,
      section_code: sec?.code ?? null,
      departement_nom: dept?.nom ?? null,
      resolu_par_nom: resolver?.nom_complet ?? null,
      remplacant_nom: remplacant?.nom_complet ?? null,
    };
  });
}

function filterSignalsByRole(
  signals: typeof store.teacher_absences,
  user: NonNullable<Request['user']>,
  ctx: Awaited<ReturnType<typeof loadTimetableContext>>
) {
  const deptMap = new Map(ctx.departements.map((d) => [d.id, d]));
  return signals.filter((sig) => {
    if (user.role === ROLES.A2_ENSEIGNANT) return sig.enseignant_id === user.id;
    if (user.role === ROLES.N1_CHEF_DEPT) {
      return !user.departement_id || !sig.departement_id || sig.departement_id === user.departement_id;
    }
    if ((user.role === ROLES.N2_DOYEN || user.role === ROLES.R2_ADJOINT) && user.faculte_id) {
      const dept = deptMap.get(sig.departement_id);
      return !dept || dept.faculte_id === user.faculte_id;
    }
    return true;
  });
}

/**
 * GET /api/rattrapages/teacher-absences
 * Runs automatic elapsed-session absence detection and returns RBAC-scoped teacher absence alerts.
 */
router.get(
  '/teacher-absences',
  authenticateJWT,
  requireRoleOrDelegated(
    ['UNLOCK_TIMETABLE', 'MANAGE_EXAM_SCHEDULES', 'VIEW_DASHBOARDS_PDF'],
    ROLES.A2_ENSEIGNANT,
    ROLES.N1_CHEF_DEPT,
    ROLES.N2_DOYEN,
    ROLES.N3_RECTORAT
  ),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ctx = await loadTimetableContext();
      const sweep = await getTeacherAbsencesFast(ctx);
      const scoped = filterSignalsByRole(sweep.signals, req.user!, ctx);
      const limitRaw = typeof req.query.limit === 'string' ? Number(req.query.limit) : 50;
      const limit =
        Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(500, Math.floor(limitRaw)) : 50;
      const prioritized = [...scoped].sort((a, b) => {
        const aOpen = a.statut === 'SIGNALE' || a.statut === 'RATTRAPAGE_DEMANDE' ? 0 : 1;
        const bOpen = b.statut === 'SIGNALE' || b.statut === 'RATTRAPAGE_DEMANDE' ? 0 : 1;
        if (aOpen !== bOpen) return aOpen - bOpen;
        return (
          b.date_seance.localeCompare(a.date_seance) || b.detected_at.localeCompare(a.detected_at)
        );
      });
      const sliced = prioritized.slice(0, limit);
      const absences = enrichTeacherAbsenceSignals(sliced, ctx);
      return res.json({
        count: scoped.length,
        newlyDetectedCount: sweep.newlyDetectedCount,
        absences,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/rattrapages/teacher-absences/scan
 * Triggers an on-demand automatic teacher absence detection sweep.
 */
router.post(
  '/teacher-absences/scan',
  authenticateJWT,
  requireRoleOrDelegated(
    ['UNLOCK_TIMETABLE', 'MANAGE_EXAM_SCHEDULES', 'VIEW_DASHBOARDS_PDF'],
    ROLES.A2_ENSEIGNANT,
    ROLES.N1_CHEF_DEPT,
    ROLES.N2_DOYEN,
    ROLES.N3_RECTORAT
  ),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawRef = (req.body as { referenceNow?: unknown } | undefined)?.referenceNow;
      const refDate =
        typeof rawRef === 'string' && rawRef.trim() && !Number.isNaN(Date.parse(rawRef))
          ? new Date(rawRef)
          : new Date();

      const ctx = await loadTimetableContext();
      const sweep = await detectTeacherAbsences(refDate, ctx);
      const scoped = filterSignalsByRole(sweep.signals, req.user!, ctx);
      const absences = enrichTeacherAbsenceSignals(scoped, ctx);
      return res.json({
        scannedCount: sweep.scannedCount,
        newlyDetectedCount: sweep.newlyDetectedCount,
        count: absences.length,
        absences,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * PATCH /api/rattrapages/teacher-absences/:occurrenceId/resolve
 * N1_CHEF_DEPT confirms (CONFIRMEE, optionally with replacement teacher), justifies, or closes an auto-detected teacher absence alert.
 */
router.patch(
  '/teacher-absences/:occurrenceId/resolve',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request<{ occurrenceId: string }>, res: Response, next: NextFunction) => {
    try {
      const { occurrenceId } = req.params;
      const body = (req.body ?? {}) as {
        statut?: unknown;
        motif_resolution?: unknown;
        remplacant_id?: unknown;
      };
      const rawStatut = typeof body.statut === 'string' ? body.statut.trim().toUpperCase() : 'JUSTIFIE';
      if (rawStatut !== 'JUSTIFIE' && rawStatut !== 'CLOTURE' && rawStatut !== 'CONFIRMEE') {
        return res.status(400).json({
          error: "statut doit être 'CONFIRMEE', 'JUSTIFIE' ou 'CLOTURE'",
        });
      }
      const motifResolution =
        typeof body.motif_resolution === 'string' && body.motif_resolution.trim()
          ? body.motif_resolution.trim()
          : rawStatut === 'CONFIRMEE'
            ? 'Absence enseignant confirmée par le Chef de Département'
            : rawStatut === 'JUSTIFIE'
              ? 'Absence justifiée auprès du département'
              : 'Signalement clôturé par le Chef de Département';

      const signal = store.teacher_absences.find((t) => t.occurrence_id === occurrenceId);
      if (!signal) {
        return res.status(404).json({
          error: `Signalement d'absence pour l'occurrence '${occurrenceId}' introuvable`,
        });
      }

      if (
        req.user!.departement_id &&
        signal.departement_id &&
        signal.departement_id !== req.user!.departement_id
      ) {
        return res.status(403).json({
          error: 'Accès refusé : ce signalement appartient à un autre département',
        });
      }

      const ctx = await loadTimetableContext();
      const requestedRemplacantId =
        typeof body.remplacant_id === 'string' && body.remplacant_id.trim()
          ? body.remplacant_id.trim()
          : null;
      let remplacantUser: (typeof store.utilisateurs)[number] | null = null;

      if (requestedRemplacantId) {
        remplacantUser =
          ctx.maps.utilisateurs.get(requestedRemplacantId) ?? null;
        if (!remplacantUser || remplacantUser.role !== ROLES.A2_ENSEIGNANT) {
          return res.status(400).json({ error: 'Enseignant remplaçant invalide (A2)' });
        }
        const seance = ctx.seances.find((s) => s.id === signal.seance_id);
        const mod = ctx.maps.modules.get(signal.module_id);
        if (seance && mod && !isTeacherCompatibleWithModule(remplacantUser, mod).ok) {
          return res.status(400).json({
            error: `${remplacantUser.nom_complet} n'est pas spécialisé(e) pour le module ${mod.code}`,
          });
        }
        if (seance) {
          const conflicts = detectConflicts(
            ctx.seances,
            {
              emploi_du_temps_id: getSeanceEdtId(seance) ?? '',
              section_id: seance.section_id,
              module_id: seance.module_id,
              type: (seance.type ?? 'CM') as 'CM' | 'TD' | 'TP',
              groupe_id: seance.groupe_id,
              enseignant_id: remplacantUser.id,
              salle_code: seance.salle_code,
              jour_semaine: normalizeDay(seance.jour_semaine ?? 'DIMANCHE'),
              creneau_horaire: normalizeSlotString(seance.creneau_horaire ?? '08:00-09:30'),
            },
            ctx.maps,
            seance.id
          );
          if (conflicts.length > 0) {
            return res.status(409).json({
              error: conflicts[0].message,
              conflicts,
            });
          }
        }
      }

      const nowIso = new Date().toISOString();
      signal.statut = rawStatut;
      signal.motif_resolution = remplacantUser
        ? `${motifResolution} · Remplaçant désigné : ${remplacantUser.nom_complet}`
        : motifResolution;
      signal.resolu_par = req.user!.id;
      signal.resolved_at = nowIso;
      if (remplacantUser) {
        signal.remplacant_id = remplacantUser.id;
        const occ = store.seance_occurrences.find((o) => o.id === occurrenceId);
        if (occ) {
          occ.enseignant_id = remplacantUser.id;
          occ.est_modifiee = true;
          occ.motif_modification = `Remplacement désigné (${remplacantUser.nom_complet})`;
        }
      }

      if (rawStatut === 'CONFIRMEE') {
        const mod = ctx.maps.modules.get(signal.module_id);
        store.absences_enseignants.push({
          id: crypto.randomUUID(),
          seance_id: signal.seance_id,
          occurrence_id: occurrenceId,
          enseignant_id: signal.enseignant_id,
          departement_id: signal.departement_id,
          module_id: signal.module_id,
          date_seance: signal.date_seance,
          jour_semaine: signal.jour_semaine,
          creneau_horaire: signal.creneau_horaire,
          salle_code: signal.salle_code,
          origine: 'DETECTEE',
          statut: 'CONFIRMEE',
          motif: signal.motif_resolution ?? motifResolution,
          remplacant_id: remplacantUser?.id ?? null,
          detected_at: signal.detected_at,
          resolved_at: nowIso,
        });

        await createNotif({
          destinataire_id: signal.enseignant_id,
          titre: `Absence confirmée — ${mod?.code ?? ''} (${signal.date_seance})`,
          message: `Le Chef de Département a confirmé votre absence (${signal.creneau_horaire} · ${signal.salle_code}).${remplacantUser ? ` Remplaçant : ${remplacantUser.nom_complet}.` : ''}`,
          type: 'TEACHER_ABSENCE',
          severite: 'URGENT',
          metadata: { occurrence_id: occurrenceId, statut: 'CONFIRMEE', remplacant_id: remplacantUser?.id ?? null },
        });

        if (remplacantUser) {
          await createNotif({
            destinataire_id: remplacantUser.id,
            titre: `Désignation de remplacement — ${mod?.code ?? ''} (${signal.date_seance})`,
            message: `Vous avez été désigné(e) comme remplaçant(e) pour ${mod?.code ?? ''} le ${signal.date_seance} (${signal.creneau_horaire}, ${signal.salle_code}).`,
            type: 'TEACHER_REPLACEMENT',
            severite: 'INFO',
            metadata: { occurrence_id: occurrenceId, seance_id: signal.seance_id },
          });
          const seance = ctx.seances.find((s) => s.id === signal.seance_id);
          if (seance) {
            const studentIds = await getSeanceRecipientStudentIds(seance, ctx.groupes);
            for (const sid of studentIds) {
              await createNotif({
                destinataire_id: sid,
                titre: `Enseignant remplaçant — ${mod?.code ?? ''} (${signal.date_seance})`,
                message: `La séance du ${signal.date_seance} (${signal.creneau_horaire}) sera assurée par ${remplacantUser.nom_complet}.`,
                type: 'TEACHER_REPLACEMENT',
                severite: 'INFO',
                metadata: { occurrence_id: occurrenceId, seance_id: signal.seance_id },
              });
            }
          }
        }
      } else {
        await createNotif({
          destinataire_id: signal.enseignant_id,
          titre: `Absence séance du ${signal.date_seance} traitée`,
          message: `Le Chef de Département a marqué votre absence (${signal.creneau_horaire}) comme ${rawStatut === 'JUSTIFIE' ? 'justifiée' : 'clôturée'} : ${motifResolution}.`,
          type: 'TEACHER_ABSENCE',
          severite: 'INFO',
          metadata: { occurrence_id: occurrenceId, statut: rawStatut },
        });
      }

      await logAudit({
        entiteType: 'TEACHER_ABSENCE',
        entiteId: signal.id,
        action:
          rawStatut === 'CONFIRMEE'
            ? remplacantUser
              ? 'CONFIRM_TEACHER_ABSENCE_WITH_REPLACEMENT'
              : 'CONFIRM_TEACHER_ABSENCE'
            : 'RESOLVE_TEACHER_ABSENCE',
        acteurId: req.user!.id,
        details: {
          occurrence_id: occurrenceId,
          seance_id: signal.seance_id,
          statut: rawStatut,
          remplacant_id: remplacantUser?.id ?? null,
          remplacant_nom: remplacantUser?.nom_complet ?? null,
          motif_resolution: signal.motif_resolution,
        },
      });

      return res.json({
        absence: enrichTeacherAbsenceSignals([signal], ctx)[0],
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /api/rattrapages/availability
 * Preview slot availability and eligible rooms for a proposed RATTRAPAGE or REMPLACEMENT
 * (supports optional salle_code & date_proposee, or demande_id for N1 room assignment).
 */
router.get(
  '/availability',
  authenticateJWT,
  requireRole(ROLES.A2_ENSEIGNANT, ROLES.N1_CHEF_DEPT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const demandeId =
        typeof req.query.demande_id === 'string' ? req.query.demande_id.trim() : '';
      let seanceOrigineId =
        typeof req.query.seance_origine_id === 'string' ? req.query.seance_origine_id.trim() : '';
      let jourSemaine =
        typeof req.query.jour_semaine === 'string' ? normalizeDay(req.query.jour_semaine) : '';
      let creneauHoraire =
        typeof req.query.creneau_horaire === 'string'
          ? normalizeSlotString(req.query.creneau_horaire)
          : '';
      let dateProposee =
        typeof req.query.date_proposee === 'string' && /^\d{4}-\d{2}-\d{2}/.test(req.query.date_proposee.trim())
          ? req.query.date_proposee.trim().slice(0, 10)
          : '';
      let typeDemande =
        typeof req.query.type_demande === 'string' ? req.query.type_demande.trim().toUpperCase() : 'RATTRAPAGE';
      const salleCode =
        typeof req.query.salle_code === 'string' ? req.query.salle_code.trim().toUpperCase() : '';

      const [ctx, occurrences] = await Promise.all([
        loadTimetableContext(),
        loadCachedOccurrences(),
      ]);

      if (demandeId) {
        const demandes = await loadDemandes();
        const dem = demandes.find((d) => d.id === demandeId);
        if (!dem) return res.status(404).json({ error: `Demande '${demandeId}' introuvable` });
        seanceOrigineId = seanceOrigineId || dem.seance_origine_id;
        jourSemaine = jourSemaine || normalizeDay(dem.jour_semaine ?? '');
        creneauHoraire = creneauHoraire || normalizeSlotString(dem.creneau_horaire ?? '');
        dateProposee = dateProposee || (dem.date_proposee ? dem.date_proposee.slice(0, 10) : '');
        typeDemande = dem.type_demande;
      }

      if (!seanceOrigineId || !jourSemaine || !creneauHoraire) {
        return res.status(400).json({ error: 'Paramètres requis manquants' });
      }
      const orig = ctx.seances.find((s) => s.id === seanceOrigineId);
      if (!orig) return res.status(404).json({ error: 'Séance introuvable' });

      const edtId = getSeanceEdtId(orig) ?? '';
      const edt = ctx.maps.edts.get(edtId);
      const sectionId = orig.section_id || edt?.section_id || '';
      const seanceType = (orig.type ?? 'CM') as 'CM' | 'TD' | 'TP';
      const excludeId = typeDemande === 'REMPLACEMENT' ? orig.id : undefined;

      const baseSeances = dateProposee
        ? buildEffectiveSeancesForDate(ctx.seances, occurrences, dateProposee, ctx.maps, {
            excludeSeanceId: excludeId,
          })
        : ctx.seances;

      const requiredCapacity = getRequiredCapacity(
        seanceType,
        sectionId,
        orig.groupe_id,
        ctx.groupes
      );

      const deptId = edt?.departement_id ?? ctx.maps.modules.get(orig.module_id)?.departement_id ?? '';
      const deptAllocated = new Set(
        store.attributions_salles
          .filter((a) => !deptId || a.departement_id === deptId)
          .map((a) => a.salle_code.toUpperCase())
      );

      const rooms = ctx.salles.map((r) => {
        const statut = (r.statut_r13 ?? r.statut ?? 'DISPONIBLE').toUpperCase();
        const maintenance = statut === 'MAINTENANCE' || statut === 'INDISPONIBLE';
        const allocated = deptAllocated.size === 0 || deptAllocated.has(r.code.toUpperCase());
        const typeCheck = isRoomCompatibleWithSeanceType(seanceType, r.type);
        const capacityOk = r.capacite >= requiredCapacity;
        const roomConflicts = detectConflicts(
          baseSeances,
          {
            emploi_du_temps_id: edtId,
            section_id: sectionId,
            module_id: orig.module_id,
            type: seanceType,
            groupe_id: orig.groupe_id,
            enseignant_id: orig.enseignant_id,
            salle_code: r.code,
            jour_semaine: jourSemaine,
            creneau_horaire: creneauHoraire,
          },
          ctx.maps,
          excludeId
        );
        const roomBusy = roomConflicts.some((c) => c.resource === 'SALLE');
        const disabled = maintenance || !allocated || !typeCheck.ok || !capacityOk || roomBusy;
        let disabledReason: string | null = null;
        if (maintenance) disabledReason = 'Maintenance (R13)';
        else if (!allocated) disabledReason = 'Non attribuée au département';
        else if (!typeCheck.ok) disabledReason = typeCheck.reason;
        else if (!capacityOk) disabledReason = `Capacité ${r.capacite} < ${requiredCapacity}`;
        else if (roomBusy) {
          disabledReason = roomConflicts.find((c) => c.resource === 'SALLE')?.message ?? 'Occupée';
        }
        return {
          code: r.code,
          nom: r.nom,
          batiment: r.batiment ?? null,
          capacite: r.capacite,
          type: r.type,
          statut_r13: statut,
          busy: roomBusy,
          maintenance,
          capacityOk,
          typeOk: typeCheck.ok,
          disabled,
          disabledReason,
        };
      });

      const suggestedRooms = rooms
        .filter((r) => !r.disabled)
        .map((r) => ({ code: r.code, capacite: r.capacite, type: r.type }));

      const slotConflicts = detectConflicts(
        baseSeances,
        {
          emploi_du_temps_id: edtId,
          section_id: sectionId,
          module_id: orig.module_id,
          type: seanceType,
          groupe_id: orig.groupe_id,
          enseignant_id: orig.enseignant_id,
          salle_code: salleCode || '__NO_ROOM__',
          jour_semaine: jourSemaine,
          creneau_horaire: creneauHoraire,
        },
        ctx.maps,
        excludeId
      );

      let errorMsg: string | null = slotConflicts[0]?.message ?? null;
      let resource: string | null = slotConflicts[0]?.resource ?? null;
      let roomCapacity: number | null = null;
      let r13Status = 'AVAILABLE';

      if (salleCode) {
        const selected = rooms.find((r) => r.code.toUpperCase() === salleCode);
        roomCapacity = selected?.capacite ?? null;
        if (!selected) {
          errorMsg = `Salle '${salleCode}' introuvable`;
          resource = 'SALLE';
          r13Status = 'NOT_FOUND';
        } else if (selected.maintenance) {
          errorMsg = selected.disabledReason;
          resource = 'SALLE';
          r13Status = 'MAINTENANCE';
        } else if (selected.disabled && !errorMsg) {
          errorMsg = selected.disabledReason;
          resource = 'SALLE';
        }
      } else if (suggestedRooms.length === 0 && !errorMsg) {
        errorMsg = 'Aucune salle disponible et compatible sur ce créneau.';
        resource = 'SALLE';
      }

      return res.json({
        available: !errorMsg && (Boolean(salleCode) || suggestedRooms.length > 0),
        error: errorMsg,
        message: errorMsg,
        resource,
        conflicts: slotConflicts,
        r13Status,
        requiredCapacity,
        roomCapacity,
        rooms,
        suggestedRooms,
        date: dateProposee || undefined,
        jour_semaine: jourSemaine,
        creneau_horaire: creneauHoraire,
        salle_code: salleCode || undefined,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * AE-01: Teacher declares an absence in advance (cancels the occurrence and notifies N1 + students immediately).
 */
router.post(
  '/teacher-absences/declare',
  authenticateJWT,
  requireRole(ROLES.A2_ENSEIGNANT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = (req.body ?? {}) as {
        seance_id?: unknown;
        occurrence_id?: unknown;
        motif?: unknown;
        piece_jointe_nom?: unknown;
      };
      const seanceId = typeof body.seance_id === 'string' ? body.seance_id.trim() : '';
      const occurrenceId = typeof body.occurrence_id === 'string' ? body.occurrence_id.trim() : null;
      const motif = typeof body.motif === 'string' ? body.motif.trim() : '';
      const pieceJointe =
        typeof body.piece_jointe_nom === 'string' && body.piece_jointe_nom.trim()
          ? body.piece_jointe_nom.trim()
          : null;

      if (!seanceId || !motif) {
        return res.status(400).json({ error: 'seance_id et motif sont obligatoires (AE-01)' });
      }

      const ctx = await loadTimetableContext();
      const seance = ctx.seances.find((s) => s.id === seanceId);
      if (!seance) return res.status(404).json({ error: 'Séance introuvable' });
      if (seance.enseignant_id !== req.user!.id) {
        return res.status(403).json({ error: 'Accès refusé' });
      }

      const allOccurrences = await loadCachedOccurrences();
      const occ = occurrenceId
        ? allOccurrences.find((o) => o.id === occurrenceId && o.seance_id === seanceId)
        : allOccurrences.find((o) => o.seance_id === seanceId && o.statut === 'PLANIFIEE');

      if (occ) {
        occ.statut = 'ANNULEE';
        occ.motif_annulation = motif;
        const memOcc = store.seance_occurrences.find((o) => o.id === occ.id);
        if (memOcc) {
          memOcc.statut = 'ANNULEE';
          memOcc.motif_annulation = motif;
        }
        if (isSupabaseActive() && supabaseAdmin) {
          await supabaseAdmin
            .from('seance_occurrences')
            .update({ statut: 'ANNULEE', motif_annulation: motif })
            .eq('id', occ.id);
          invalidateCache('table:seance_occurrences');
        }
      }

      const mod = ctx.maps.modules.get(seance.module_id);
      const deptId = mod?.departement_id ?? req.user!.departement_id ?? '';
      const nowIso = new Date().toISOString();

      const absEntry = {
        id: crypto.randomUUID(),
        seance_id: seance.id,
        occurrence_id: occ?.id ?? null,
        enseignant_id: req.user!.id,
        departement_id: deptId,
        module_id: seance.module_id,
        date_seance: occ?.date_seance ?? seance.date_seance ?? nowIso.slice(0, 10),
        jour_semaine: seance.jour_semaine ?? null,
        creneau_horaire: seance.creneau_horaire ?? '08:00-09:30',
        salle_code: seance.salle_code,
        origine: 'DECLAREE' as const,
        statut: 'DECLAREE' as const,
        motif,
        piece_jointe_nom: pieceJointe,
        detected_at: nowIso,
      };
      store.absences_enseignants.push(absEntry);

      // Notify Chef de Département (N1) & affected students immediately (AE-01 / M4)
      const chefs = ctx.utilisateurs.filter(
        (u) => u.role === ROLES.N1_CHEF_DEPT && (!deptId || u.departement_id === deptId)
      );
      for (const chef of chefs) {
        await createNotif({
          destinataire_id: chef.id,
          titre: `Absence déclarée — ${req.user!.nom_complet} (${mod?.code ?? ''})`,
          message: `Séance du ${absEntry.date_seance} (${absEntry.creneau_horaire}) annulée. Motif : ${motif}`,
          type: 'TEACHER_ABSENCE_DECLARED',
          severite: 'WARNING',
        });
      }

      const students = await getSeanceRecipientStudentIds(seance, ctx.groupes);
      for (const sid of students) {
        await createNotif({
          destinataire_id: sid,
          titre: `Séance annulée — ${mod?.code ?? ''}`,
          message: `La séance du ${absEntry.date_seance} (${absEntry.creneau_horaire}) avec ${req.user!.nom_complet} est annulée.`,
          type: 'SEANCE_ANNULEE',
          severite: 'WARNING',
        });
      }

      await logAudit({
        entiteType: 'ABSENCE_ENSEIGNANT',
        entiteId: absEntry.id,
        action: 'DECLARE_TEACHER_ABSENCE',
        acteurId: req.user!.id,
        details: { seance_id: seanceId, occurrence_id: occ?.id ?? null, motif, pieceJointe },
      });

      return res.status(201).json({ absence: absEntry, notifiedStudents: students.length });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * AE-03: Teacher regularizes an auto-detected absence (retard / oubli d'appel + motif).
 */
router.patch(
  '/teacher-absences/:occurrenceId/regularize',
  authenticateJWT,
  requireRole(ROLES.A2_ENSEIGNANT),
  async (req: Request<{ occurrenceId: string }>, res: Response, next: NextFunction) => {
    try {
      const { occurrenceId } = req.params;
      const motif = typeof req.body?.motif === 'string' ? req.body.motif.trim() : '';
      if (!motif) {
        return res.status(400).json({ error: 'Un motif de régularisation est obligatoire (AE-03)' });
      }
      const signal = store.teacher_absences.find((t) => t.occurrence_id === occurrenceId);
      if (!signal) return res.status(404).json({ error: 'Signalement introuvable' });
      if (signal.enseignant_id !== req.user!.id) {
        return res.status(403).json({ error: 'Accès refusé' });
      }
      signal.motif_resolution = motif;
      signal.statut = 'RATTRAPAGE_DEMANDE';

      await logAudit({
        entiteType: 'TEACHER_ABSENCE',
        entiteId: signal.id,
        action: 'REGULARIZE_TEACHER_ABSENCE',
        acteurId: req.user!.id,
        details: { occurrence_id: occurrenceId, motif },
      });

      return res.json({ absence: signal });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * AE-06 (Bonus): Returns free qualified replacement teachers for an absent seance.
 */
router.get(
  '/teacher-absences/:seanceId/replacement-candidates',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request<{ seanceId: string }>, res: Response, next: NextFunction) => {
    try {
      const ctx = await loadTimetableContext();
      const seance = ctx.seances.find((s) => s.id === req.params.seanceId);
      if (!seance) return res.status(404).json({ error: 'Séance introuvable' });
      const mod = ctx.maps.modules.get(seance.module_id);
      if (!mod) return res.status(404).json({ error: 'Module introuvable' });

      const candidates = ctx.utilisateurs.filter((u) => {
        if (u.role !== ROLES.A2_ENSEIGNANT || u.id === seance.enseignant_id) return false;
        if (!isTeacherCompatibleWithModule(u, mod).ok) return false;
        const conflicts = detectConflicts(
          ctx.seances,
          {
            emploi_du_temps_id: getSeanceEdtId(seance) ?? '',
            section_id: seance.section_id,
            module_id: seance.module_id,
            type: (seance.type ?? 'CM') as 'CM' | 'TD' | 'TP',
            groupe_id: seance.groupe_id,
            enseignant_id: u.id,
            salle_code: seance.salle_code,
            jour_semaine: normalizeDay(seance.jour_semaine ?? 'DIMANCHE'),
            creneau_horaire: normalizeSlotString(seance.creneau_horaire ?? '08:00-09:30'),
          },
          ctx.maps,
          seance.id
        );
        return conflicts.length === 0;
      });

      return res.json({
        candidates: candidates.map((c) => ({
          id: c.id,
          nom_complet: c.nom_complet,
          specialite: c.specialite ?? '',
          statut_enseignant: c.statut_enseignant ?? 'PERMANENT',
        })),
      });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
