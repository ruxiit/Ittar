import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { supabaseAdmin } from '../../config/supabase.js';
import store, {
  ROLES,
  ensureStoreHydrated,
  getChefDeptUsers,
  isSupabaseActive,
} from '../data/store.js';
import {
  authenticateJWT,
  requireRole,
  requireRoleOrDelegated,
} from '../middleware/auth.middleware.js';
import { logAudit } from '../services/audit.service.js';
import {
  autoProposeAllocations,
  computeCampaignCoverageAndWorkloads,
  generateM0ChargesPdf,
  getDepartmentTeachers,
  getDeptParams,
} from '../services/wishes.service.js';
import type {
  AffectationCharge,
  BesoinMatiere,
  CampagneVoeux,
  VoeuChoix,
  VoeuEnseignant,
} from '../types/domain.js';
import { createNotification } from './presences.routes.js';

const router = Router();

function resolveCampaignForUser(
  user: NonNullable<Request['user']>,
  requestedDeptId?: string,
  requestedCampaignId?: string
): CampagneVoeux | undefined {
  const deptId =
    user.role === ROLES.N1_CHEF_DEPT && user.departement_id
      ? user.departement_id
      : requestedDeptId || user.departement_id || store.departements[0]?.id;

  if (requestedCampaignId) {
    const byId = store.campagnes_voeux.find((c) => c.id === requestedCampaignId);
    if (byId && (user.role !== ROLES.N1_CHEF_DEPT || !user.departement_id || byId.departement_id === user.departement_id)) {
      return byId;
    }
  }

  const deptCampaigns = store.campagnes_voeux.filter((c) => c.departement_id === deptId);
  const openCampaign = deptCampaigns.find((c) => c.statut === 'OUVERTE');
  if (openCampaign) return openCampaign;
  if (deptCampaigns.length > 0) return deptCampaigns[0];
  if (!requestedDeptId && user.role !== ROLES.N1_CHEF_DEPT) {
    return store.campagnes_voeux[0];
  }
  return undefined;
}

function buildDepartmentCampaignSummaries(deptId: string, totalTeachers: number) {
  return store.campagnes_voeux
    .filter((c) => c.departement_id === deptId)
    .slice()
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .map((c) => {
      const submittedCount = new Set(
        store.voeux.filter((v) => v.campagne_id === c.id).map((v) => v.enseignant_id)
      ).size;
      return {
        id: c.id,
        titre: c.titre,
        semestre: c.semestre,
        annee_universitaire: c.annee_universitaire,
        statut: c.statut,
        date_ouverture: c.date_ouverture,
        date_cloture: c.date_cloture,
        created_at: c.created_at,
        updated_at: c.updated_at,
        submittedCount,
        totalTeachers,
      };
    });
}

function isCampaignClosedForSubmission(c: CampagneVoeux): boolean {
  if (c.statut !== 'OUVERTE') return true;
  const now = Date.now();
  const openMs = Date.parse(c.date_ouverture);
  if (Number.isFinite(openMs) && now < openMs) return true;
  const closeMs = Date.parse(c.date_cloture);
  return Number.isFinite(closeMs) && now > closeMs;
}

async function persistCampaignToSupabase(c: CampagneVoeux): Promise<void> {
  if (!isSupabaseActive() || !supabaseAdmin) return;
  const { error } = await supabaseAdmin.from('campagnes_voeux').upsert(
    {
      id: c.id,
      departement_id: c.departement_id,
      titre: c.titre,
      semestre: c.semestre,
      annee_universitaire: c.annee_universitaire,
      date_ouverture: c.date_ouverture,
      date_cloture: c.date_cloture,
      statut: c.statut,
      besoins: c.besoins,
      relance_j2_envoyee: c.relance_j2_envoyee,
      relance_j2_envoyee_a: c.relance_j2_envoyee_a ?? null,
      created_by: c.created_by ?? null,
      created_at: c.created_at,
      updated_at: c.updated_at ?? new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (error) {
    console.warn('[Wishes] Supabase upsert campagnes_voeux warning:', error.message);
  }
}

/**
 * GET /api/wishes/campaign/status
 * Lightweight endpoint for sidebar gating & countdown badge.
 */
router.get(
  '/campaign/status',
  authenticateJWT,
  requireRoleOrDelegated('APPROVE_MODULE_REQUESTS', ROLES.A2_ENSEIGNANT, ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN),
  async (req: Request, res: Response) => {
    await ensureStoreHydrated();
    const user = req.user!;
    const requestedDeptId =
      typeof req.query.departement_id === 'string' && req.query.departement_id.trim()
        ? req.query.departement_id.trim()
        : undefined;

    const campaign = resolveCampaignForUser(user, requestedDeptId);
    if (!campaign) {
      return res.json({
        active: false,
        canSubmit: false,
        campaign: null,
      });
    }

    const active = !isCampaignClosedForSubmission(campaign);
    const teacher =
      user.role === ROLES.A2_ENSEIGNANT
        ? store.utilisateurs.find((u) => u.id === user.id)
        : null;
    const isVacataire = teacher?.statut_enseignant === 'VACATAIRE';
    const canSubmit = active && !isVacataire && user.role === ROLES.A2_ENSEIGNANT;

    const closeMs = Date.parse(campaign.date_cloture);
    const remainingMs = Number.isFinite(closeMs) ? Math.max(0, closeMs - Date.now()) : 0;
    const remainingDays = Math.ceil(remainingMs / (24 * 60 * 60 * 1000));
    const remainingHours = Math.ceil(remainingMs / (60 * 60 * 1000));

    return res.json({
      active,
      canSubmit,
      isVacataire,
      campaign: {
        id: campaign.id,
        titre: campaign.titre,
        semestre: campaign.semestre,
        statut: campaign.statut,
        date_ouverture: campaign.date_ouverture,
        date_cloture: campaign.date_cloture,
        remaining_ms: remainingMs,
        remaining_days: remainingDays,
        remaining_hours: remainingHours,
      },
    });
  }
);

/**
 * GET /api/wishes
 * Returns M0 campaign, real-time submission stats & retardataires (V-03),
 * ranked wishes (V-02), needs coverage & workloads (RG-15, RG-18), and W0 timeline.
 */
router.get(
  '/',
  authenticateJWT,
  requireRoleOrDelegated('APPROVE_MODULE_REQUESTS', ROLES.A2_ENSEIGNANT, ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN),
  async (req: Request, res: Response) => {
    await ensureStoreHydrated();
    const user = req.user!;
    const requestedDeptId =
      typeof req.query.departement_id === 'string' && req.query.departement_id.trim()
        ? req.query.departement_id.trim()
        : undefined;
    const requestedCampaignId =
      typeof req.query.campagne_id === 'string' && req.query.campagne_id.trim()
        ? req.query.campagne_id.trim()
        : undefined;

    const { permanents, vacataires } = getDepartmentTeachers(
      requestedDeptId ?? user.departement_id ?? store.departements[0]?.id ?? ''
    );
    const currentTeacher =
      user.role === ROLES.A2_ENSEIGNANT
        ? store.utilisateurs.find((u) => u.id === user.id)
        : undefined;
    const deptForMods = requestedDeptId ?? user.departement_id ?? store.departements[0]?.id ?? '';
    const deptModules = store.modules.filter((m) => m.departement_id === deptForMods);
    const campaigns = buildDepartmentCampaignSummaries(deptForMods, permanents.length);

    const campaign = resolveCampaignForUser(user, requestedDeptId, requestedCampaignId);
    if (!campaign) {
      return res.json({
        campaign: null,
        campaigns,
        currentTeacherStatut: currentTeacher?.statut_enseignant ?? 'PERMANENT',
        modules: deptModules,
        stats: null,
        wishes: [],
        allocations: [],
        coverage: [],
        workloads: [],
        vacataires: vacataires.map((t) => ({
          id: t.id,
          nom_complet: t.nom_complet,
          grade: t.grade ?? 'VACATAIRE',
          specialite: t.specialite ?? '',
        })),
        permanents: permanents.map((t) => ({
          id: t.id,
          nom_complet: t.nom_complet,
          grade: t.grade ?? 'MCB',
          specialite: t.specialite ?? '',
        })),
        timeline: [],
      });
    }
    const campWishes = store.voeux.filter((v) => v.campagne_id === campaign.id);
    const submittedIds = new Set(campWishes.map((v) => v.enseignant_id));
    const retardataires = permanents
      .filter((t) => !submittedIds.has(t.id))
      .map((t) => ({
        id: t.id,
        nom_complet: t.nom_complet,
        email: t.email,
        grade: t.grade ?? 'MCB',
        specialite: t.specialite ?? '',
      }));

    const submittedCount = permanents.filter((t) => submittedIds.has(t.id)).length;
    const submissionRatePct =
      permanents.length > 0 ? Math.round((submittedCount / permanents.length) * 100) : 0;

    const visibleWishes =
      user.role === ROLES.A2_ENSEIGNANT
        ? campWishes.filter((v) => v.enseignant_id === user.id)
        : campWishes;

    const modMap = new Map(store.modules.map((m) => [m.id, m]));
    const userMap = new Map(store.utilisateurs.map((u) => [u.id, u]));

    const enrichedWishes = visibleWishes.map((v) => {
      const teacher = userMap.get(v.enseignant_id);
      return {
        ...v,
        enseignant_nom: teacher?.nom_complet ?? 'Enseignant',
        enseignant_grade: teacher?.grade ?? 'MCB',
        modules_codes: v.choix.map((c) => modMap.get(c.module_id)?.code ?? c.module_id),
        choix: v.choix.map((c) => ({
          ...c,
          types: c.types && c.types.length > 0 ? c.types : [c.type],
          module_code: modMap.get(c.module_id)?.code ?? c.module_id,
          module_nom: modMap.get(c.module_id)?.nom ?? modMap.get(c.module_id)?.intitule ?? '',
        })),
      };
    });

    const campAllocations = store.affectations
      .filter((a) => a.campagne_id === campaign.id)
      .filter((a) => user.role !== ROLES.A2_ENSEIGNANT || a.enseignant_id === user.id)
      .map((a) => {
        const teacher = userMap.get(a.enseignant_id);
        const mod = modMap.get(a.module_id);
        return {
          ...a,
          enseignant_nom: teacher?.nom_complet ?? 'Enseignant',
          statut_enseignant: teacher?.statut_enseignant ?? 'PERMANENT',
          module_code: mod?.code ?? a.module_id,
          module_nom: mod?.nom ?? mod?.intitule ?? '',
        };
      });

    const { coverage, workloads, summary } = computeCampaignCoverageAndWorkloads(campaign);
    const params = getDeptParams(campaign.departement_id);
    const closeMs = Date.parse(campaign.date_cloture);
    const msUntilClose = Number.isFinite(closeMs) ? closeMs - Date.now() : 0;
    const isJ2Window = msUntilClose > 0 && msUntilClose <= 2 * 24 * 60 * 60 * 1000 + 3_600_000;

    const hasAllocations = campAllocations.length > 0;
    const isValidated = campaign.statut === 'VALIDEE';

    const timeline = [
      {
        step: 'OUVERTURE_CAMPAGNE',
        label: 'Ouverture & besoins (N1)',
        status: 'completed' as const,
        date: campaign.date_ouverture,
      },
      {
        step: 'SAISIE_VOEUX_RELANCE',
        label: `Fiches de vœux (${submittedCount}/${permanents.length}) & relance J-2`,
        status:
          campaign.statut === 'OUVERTE'
            ? ('current' as const)
            : ('completed' as const),
        date: campaign.relance_j2_envoyee_a ?? campaign.date_cloture,
      },
      {
        step: 'PROPOSITION_VACATAIRES',
        label: 'Proposition auto, ajustement & vacataires',
        status: isValidated
          ? ('completed' as const)
          : hasAllocations
            ? ('current' as const)
            : ('upcoming' as const),
        date: campAllocations[0]?.updated_at ?? null,
      },
      {
        step: 'VALIDATION_EDT',
        label: 'Validation définitive & alimentation EDT',
        status: isValidated ? ('completed' as const) : ('upcoming' as const),
        date: isValidated ? campaign.updated_at ?? null : null,
      },
    ];

    return res.json({
      campaign: {
        ...campaign,
        ouverte: !isCampaignClosedForSubmission(campaign),
        date_limite: campaign.date_cloture.slice(0, 10),
        is_j2_window: isJ2Window,
      },
      campaigns,
      currentTeacherStatut: currentTeacher?.statut_enseignant ?? 'PERMANENT',
      params,
      modules: deptModules,
      stats: {
        totalTeachers: permanents.length,
        submittedCount,
        pendingCount: retardataires.length,
        submissionRatePct,
        retardataires,
        ...summary,
      },
      wishes: enrichedWishes,
      allocations: campAllocations,
      coverage,
      workloads:
        user.role === ROLES.A2_ENSEIGNANT
          ? workloads.filter((w) => w.enseignant_id === user.id)
          : workloads,
      permanents: permanents.map((t) => ({
        id: t.id,
        nom_complet: t.nom_complet,
        grade: t.grade ?? 'MCB',
        specialite: t.specialite ?? '',
      })),
      vacataires: vacataires.map((t) => ({
        id: t.id,
        nom_complet: t.nom_complet,
        grade: t.grade ?? 'VACATAIRE',
        specialite: t.specialite ?? '',
      })),
      timeline,
    });
  }
);

/**
 * POST /api/wishes/campaign
 * N1_CHEF_DEPT opens or updates the wishes campaign and semester needs (V-01),
 * notifying all permanent teachers in the department upon opening.
 */
router.post(
  '/campaign',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = req.user!;
      const body = (req.body ?? {}) as {
        create_new?: unknown;
        titre?: unknown;
        semestre?: unknown;
        date_ouverture?: unknown;
        date_cloture?: unknown;
        date_limite?: unknown;
        statut?: unknown;
        ouverte?: unknown;
        besoins?: unknown;
      };

      const deptId = user.departement_id ?? store.departements[0]?.id ?? '';
      const createNew = body.create_new === true;
      let existing = createNew
        ? undefined
        : store.campagnes_voeux.find((c) => c.departement_id === deptId);
      const wasOpen = existing?.statut === 'OUVERTE';

      const dateOuverture =
        typeof body.date_ouverture === 'string' && body.date_ouverture.trim()
          ? body.date_ouverture.trim()
          : existing?.date_ouverture ?? new Date().toISOString();
      const rawCloture =
        typeof body.date_cloture === 'string' && body.date_cloture.trim()
          ? body.date_cloture.trim()
          : typeof body.date_limite === 'string' && body.date_limite.trim()
            ? body.date_limite.trim()
            : existing?.date_cloture ?? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

      if (Date.parse(dateOuverture) >= Date.parse(rawCloture)) {
        return res.status(400).json({
          error: "La date de clôture doit être postérieure à la date d'ouverture",
        });
      }

      let nextStatut: CampagneVoeux['statut'] = existing?.statut ?? 'OUVERTE';
      if (body.statut === 'OUVERTE' || body.statut === 'CLOTUREE' || body.statut === 'VALIDEE') {
        nextStatut = body.statut;
      } else if (typeof body.ouverte === 'boolean') {
        nextStatut = body.ouverte ? 'OUVERTE' : 'CLOTUREE';
      }

      let nextBesoins: BesoinMatiere[] = createNew ? [] : (existing?.besoins ?? []);
      if (Array.isArray(body.besoins)) {
        nextBesoins = body.besoins
          .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
          .map((b) => ({
            module_id: String(b.module_id ?? '').trim(),
            cm_sections: Math.max(0, Math.floor(Number(b.cm_sections ?? 0))),
            td_groupes: Math.max(0, Math.floor(Number(b.td_groupes ?? 0))),
            tp_groupes: Math.max(0, Math.floor(Number(b.tp_groupes ?? 0))),
          }))
          .filter((b) => b.module_id.length > 0);
      }

      if (nextBesoins.length === 0) {
        const targetSem =
          typeof body.semestre === 'string' && body.semestre.trim()
            ? body.semestre.trim().toUpperCase()
            : existing?.semestre?.toUpperCase() ?? 'S5';
        const deptMods = store.modules.filter((m) => m.departement_id === deptId);
        const semMods = deptMods.filter((m) => m.semestre?.toUpperCase() === targetSem);
        const sourceMods = semMods.length > 0 ? semMods : deptMods;
        nextBesoins = sourceMods.map((m) => ({
          module_id: m.id,
          cm_sections: m.has_cm === false ? 0 : (m.nb_sections_cm ?? 1),
          td_groupes: m.has_td === false ? 0 : (m.nb_groupes_td ?? 2),
          tp_groupes: m.has_tp === false ? 0 : (m.nb_groupes_tp ?? 2),
        }));
      }

      const nowIso = new Date().toISOString();
      if (!existing) {
        if (createNew && nextStatut === 'OUVERTE') {
          for (const prev of store.campagnes_voeux) {
            if (prev.departement_id === deptId && prev.statut === 'OUVERTE') {
              prev.statut = 'CLOTUREE';
              prev.updated_at = nowIso;
              await persistCampaignToSupabase(prev);
            }
          }
        }
        existing = {
          id: crypto.randomUUID(),
          departement_id: deptId,
          titre:
            typeof body.titre === 'string' && body.titre.trim()
              ? body.titre.trim()
              : 'Campagne de vœux pédagogiques',
          semestre:
            typeof body.semestre === 'string' && body.semestre.trim()
              ? body.semestre.trim()
              : 'S5',
          annee_universitaire: '2026-2027',
          date_ouverture: dateOuverture,
          date_cloture: rawCloture,
          statut: nextStatut,
          besoins: nextBesoins,
          relance_j2_envoyee: false,
          relance_j2_envoyee_a: null,
          created_by: user.id,
          created_at: nowIso,
          updated_at: nowIso,
        };
        store.campagnes_voeux.unshift(existing);
      } else {
        if (typeof body.titre === 'string' && body.titre.trim()) existing.titre = body.titre.trim();
        if (typeof body.semestre === 'string' && body.semestre.trim()) existing.semestre = body.semestre.trim();
        existing.date_ouverture = dateOuverture;
        existing.date_cloture = rawCloture;
        existing.statut = nextStatut;
        existing.besoins = nextBesoins;
        existing.updated_at = nowIso;
      }

      await persistCampaignToSupabase(existing);

      let notifiedCount = 0;
      if (existing.statut === 'OUVERTE' && (!wasOpen || body.statut === 'OUVERTE' || body.ouverte === true)) {
        const { permanents } = getDepartmentTeachers(deptId);
        for (const teacher of permanents) {
          await createNotification({
            destinataire_id: teacher.id,
            titre: `Campagne de vœux ouverte (${existing.semestre})`,
            message: `${existing.titre} : veuillez soumettre au moins 3 choix classés avant le ${existing.date_cloture.slice(0, 10)}.`,
            severite: 'INFO',
            type: 'CAMPAGNE_VOEUX',
            lien_action: '/portal?tab=wishes',
            metadata: { campagne_id: existing.id },
          });
          notifiedCount += 1;
        }
      }

      await logAudit({
        entiteType: 'CAMPAGNE_VOEUX',
        entiteId: existing.id,
        action: 'UPDATE_CAMPAIGN',
        acteurId: user.id,
        details: {
          statut: existing.statut,
          semestre: existing.semestre,
          besoinsCount: existing.besoins.length,
          notifiedCount,
        },
      });

      return res.json({ campaign: existing, notifiedCount });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/wishes/campaign/close
 * N1_CHEF_DEPT closes the wishes campaign so no further edits are accepted (V-02 / V-03).
 */
router.post(
  '/campaign/close',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const campaign = resolveCampaignForUser(req.user!);
      if (!campaign) return res.status(404).json({ error: 'Campagne introuvable' });
      campaign.statut = 'CLOTUREE';
      campaign.updated_at = new Date().toISOString();
      await persistCampaignToSupabase(campaign);

      await logAudit({
        entiteType: 'CAMPAGNE_VOEUX',
        entiteId: campaign.id,
        action: 'CLOSE_CAMPAIGN',
        acteurId: req.user!.id,
      });

      return res.json({ campaign });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * DELETE /api/wishes/campaign/:id
 * N1_CHEF_DEPT permanently deletes a campaign and its wishes/allocations.
 */
router.delete(
  '/campaign/:id',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await ensureStoreHydrated();
      const id = String(req.params.id ?? '').trim();
      const idx = store.campagnes_voeux.findIndex((c) => c.id === id);
      if (idx === -1) {
        return res.status(404).json({ error: 'Campagne introuvable' });
      }
      const target = store.campagnes_voeux[idx];
      if (req.user!.departement_id && target.departement_id !== req.user!.departement_id) {
        return res.status(403).json({ error: 'Accès refusé pour ce département' });
      }

      store.campagnes_voeux.splice(idx, 1);
      store.voeux = store.voeux.filter((v) => v.campagne_id !== id);
      store.affectations = store.affectations.filter((a) => a.campagne_id !== id);

      if (isSupabaseActive() && supabaseAdmin) {
        const delAffect = await supabaseAdmin.from('affectations').delete().eq('campagne_id', id);
        if (delAffect.error) console.warn('[Wishes] Supabase delete affectations warning:', delAffect.error.message);
        const delVoeux = await supabaseAdmin.from('voeux').delete().eq('campagne_id', id);
        if (delVoeux.error) console.warn('[Wishes] Supabase delete voeux warning:', delVoeux.error.message);
        const delCamp = await supabaseAdmin.from('campagnes_voeux').delete().eq('id', id);
        if (delCamp.error) console.warn('[Wishes] Supabase delete campagnes_voeux warning:', delCamp.error.message);
      }

      await logAudit({
        entiteType: 'CAMPAGNE_VOEUX',
        entiteId: id,
        action: 'DELETE_CAMPAIGN',
        acteurId: req.user!.id,
        details: { titre: target.titre, semestre: target.semestre },
      });

      return res.json({ deletedId: id });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/wishes/campaign/remind
 * Sends automatic J-2 reminder strictly to late permanent teachers (retardataires only) (V-03 / RG-17).
 */
router.post(
  '/campaign/remind',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const campaign = resolveCampaignForUser(req.user!);
      if (!campaign) return res.status(404).json({ error: 'Campagne introuvable' });

      const { permanents } = getDepartmentTeachers(campaign.departement_id);
      const submittedIds = new Set(
        store.voeux.filter((v) => v.campagne_id === campaign.id).map((v) => v.enseignant_id)
      );
      const retardataires = permanents.filter((t) => !submittedIds.has(t.id));
      const nowIso = new Date().toISOString();

      for (const teacher of retardataires) {
        await createNotification({
          destinataire_id: teacher.id,
          titre: `Relance J-2 : Fiche de vœux non soumise (${campaign.semestre})`,
          message: `La campagne "${campaign.titre}" clôture le ${campaign.date_cloture.slice(0, 10)}. Merci de saisir au moins 3 choix rapidement.`,
          severite: 'WARNING',
          type: 'RELANCE_VOEUX',
          lien_action: '/portal?tab=wishes',
          metadata: { campagne_id: campaign.id },
        });
      }

      campaign.relance_j2_envoyee = true;
      campaign.relance_j2_envoyee_a = nowIso;
      await persistCampaignToSupabase(campaign);

      await logAudit({
        entiteType: 'CAMPAGNE_VOEUX',
        entiteId: campaign.id,
        action: 'REMIND_LATE_TEACHERS',
        acteurId: req.user!.id,
        details: { remindedCount: retardataires.length, remindedIds: retardataires.map((r) => r.id) },
      });

      return res.json({
        remindedCount: retardataires.length,
        retardataires: retardataires.map((r) => ({ id: r.id, nom_complet: r.nom_complet })),
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/wishes
 * Permanent teacher submits ranked wishes (minimum 3 choices enforced per V-02 / RG-17).
 */
router.post(
  '/',
  authenticateJWT,
  requireRole(ROLES.A2_ENSEIGNANT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = req.user!;
      const teacher = store.utilisateurs.find((u) => u.id === user.id);
      if (teacher?.statut_enseignant === 'VACATAIRE') {
        return res.status(403).json({
          error: 'Les enseignants vacataires ne remplissent pas de fiche de vœux (RG-22)',
        });
      }

      const body = (req.body ?? {}) as {
        campagne_id?: unknown;
        choix?: unknown;
        creneaux_preferes?: unknown;
        creneaux_indisponibles?: unknown;
        remarque?: unknown;
      };

      const campaign =
        (typeof body.campagne_id === 'string' &&
          store.campagnes_voeux.find((c) => c.id === body.campagne_id)) ||
        resolveCampaignForUser(user);

      if (!campaign) {
        return res.status(404).json({ error: 'Aucune campagne de vœux active' });
      }

      if (isCampaignClosedForSubmission(campaign)) {
        return res.status(403).json({
          error: 'La campagne est clôturée : la fiche de vœux est verrouillée (V-02)',
        });
      }

      const rawChoix = Array.isArray(body.choix) ? body.choix : [];
      const parsedChoix: VoeuChoix[] = rawChoix
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .map((c, idx) => {
          const modId = String(c.module_id ?? '').trim();
          const mod = store.modules.find((m) => m.id === modId);
          const rawType = String(c.type ?? 'CM').trim().toUpperCase();
          const fallbackType: 'CM' | 'TD' | 'TP' =
            rawType === 'TD' || rawType === 'TP' ? rawType : 'CM';
          const rawTypes = Array.isArray(c.types)
            ? c.types
                .map((x) => String(x ?? '').trim().toUpperCase())
                .filter((x): x is 'CM' | 'TD' | 'TP' => x === 'CM' || x === 'TD' || x === 'TP')
            : [];
          const uniqueTypes = Array.from(new Set(rawTypes));
          const types: ('CM' | 'TD' | 'TP')[] =
            uniqueTypes.length > 0 ? uniqueTypes : [fallbackType];
          const type: 'CM' | 'TD' | 'TP' = types[0];
          return {
            rang: idx + 1,
            module_id: modId,
            specialite:
              typeof c.specialite === 'string' && c.specialite.trim()
                ? c.specialite.trim()
                : mod?.specialite ?? '',
            niveau:
              typeof c.niveau === 'string' && c.niveau.trim()
                ? c.niveau.trim().toUpperCase()
                : mod?.niveau ?? 'L3',
            type,
            types,
            creneaux_preferes: Array.isArray(c.creneaux_preferes)
              ? c.creneaux_preferes.filter((x): x is string => typeof x === 'string')
              : [],
            creneaux_indisponibles: Array.isArray(c.creneaux_indisponibles)
              ? c.creneaux_indisponibles.filter((x): x is string => typeof x === 'string')
              : [],
            remarque: typeof c.remarque === 'string' ? c.remarque.trim() : undefined,
          };
        })
        .filter((c) => c.module_id.length > 0);

      if (parsedChoix.length < 3) {
        return res.status(400).json({
          error: 'Vous devez saisir au moins 3 choix classés par ordre de priorité (V-02 / RG-17)',
        });
      }

      const creneauxPreferes = Array.isArray(body.creneaux_preferes)
        ? body.creneaux_preferes.filter((x): x is string => typeof x === 'string')
        : Array.from(new Set(parsedChoix.flatMap((c) => c.creneaux_preferes)));
      const creneauxIndisponibles = Array.isArray(body.creneaux_indisponibles)
        ? body.creneaux_indisponibles.filter((x): x is string => typeof x === 'string')
        : Array.from(new Set(parsedChoix.flatMap((c) => c.creneaux_indisponibles)));
      const remarque = typeof body.remarque === 'string' ? body.remarque.trim() : '';
      const nowIso = new Date().toISOString();

      const existingIdx = store.voeux.findIndex(
        (v) => v.campagne_id === campaign.id && v.enseignant_id === user.id
      );

      if (existingIdx >= 0) {
        return res.status(409).json({
          error: 'Vous avez déjà soumis votre fiche de vœux pour cette campagne.',
        });
      }

      const entry: VoeuEnseignant = {
        id: crypto.randomUUID(),
        campagne_id: campaign.id,
        enseignant_id: user.id,
        choix: parsedChoix,
        creneaux_preferes: creneauxPreferes,
        creneaux_indisponibles: creneauxIndisponibles,
        remarque,
        soumis_a: nowIso,
        updated_at: nowIso,
      };

      if (existingIdx >= 0) store.voeux[existingIdx] = entry;
      else store.voeux.push(entry);

      if (isSupabaseActive() && supabaseAdmin) {
        const { error: voeuErr } = await supabaseAdmin.from('voeux').upsert(
          {
            id: entry.id,
            campagne_id: entry.campagne_id,
            enseignant_id: entry.enseignant_id,
            choix: entry.choix,
            creneaux_preferes: entry.creneaux_preferes,
            creneaux_indisponibles: entry.creneaux_indisponibles,
            remarque: entry.remarque || null,
            soumis_a: entry.soumis_a,
            updated_at: entry.updated_at ?? nowIso,
          },
          { onConflict: 'campagne_id,enseignant_id' }
        );
        if (voeuErr) {
          console.warn('[Wishes] Supabase upsert voeux warning:', voeuErr.message);
        }
      }

      const chefs = await getChefDeptUsers(campaign.departement_id);
      for (const chef of chefs) {
        await createNotification({
          destinataire_id: chef.id,
          titre: `Fiche de vœux soumise — ${user.nom_complet}`,
          message: `${user.nom_complet} a soumis ${parsedChoix.length} choix classés pour ${campaign.semestre}.`,
          severite: 'INFO',
          type: 'FICHE_VOEUX_SOUMISE',
          lien_action: '/portal?tab=wishes',
          metadata: { campagne_id: campaign.id, enseignant_id: user.id },
        });
      }

      return res.status(201).json({ wish: entry });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/wishes/allocate
 * Runs automatic charge allocation proposal matching needs × ranked wishes (V-04).
 */
router.post(
  '/allocate',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const campaign = resolveCampaignForUser(req.user!);
      if (!campaign) return res.status(404).json({ error: 'Campagne introuvable' });

      const proposed = autoProposeAllocations(campaign);
      if (isSupabaseActive() && supabaseAdmin) {
        await supabaseAdmin
          .from('affectations')
          .delete()
          .eq('campagne_id', campaign.id)
          .eq('statut', 'PROPOSEE');
        if (proposed.length > 0) {
          const { error: affErr } = await supabaseAdmin.from('affectations').upsert(
            proposed.map((a) => ({
              id: a.id,
              campagne_id: a.campagne_id,
              enseignant_id: a.enseignant_id,
              module_id: a.module_id,
              type: a.type,
              section_id: a.section_id ?? null,
              groupe_id: a.groupe_id ?? null,
              cible_label: a.cible_label ?? null,
              origine: a.origine,
              statut: a.statut,
              rang_voeu: a.rang_voeu ?? null,
            })),
            { onConflict: 'id' }
          );
          if (affErr) {
            console.warn('[Wishes] Supabase upsert proposed affectations warning:', affErr.message);
          }
        }
      }
      const { coverage, workloads, summary } = computeCampaignCoverageAndWorkloads(campaign);

      await logAudit({
        entiteType: 'AFFECTATION_CHARGES',
        entiteId: campaign.id,
        action: 'AUTO_PROPOSE_ALLOCATIONS',
        acteurId: req.user!.id,
        details: {
          proposedCount: proposed.length,
          uncoveredCount: summary.uncoveredCount,
          overcoveredCount: summary.overcoveredCount,
        },
      });

      return res.json({
        allocations: proposed,
        coverage,
        workloads,
        summary,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/wishes/allocations
 * Manual adjustment or direct vacataire assignment by N1_CHEF_DEPT (V-04 / V-05).
 */
router.post(
  '/allocations',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const campaign = resolveCampaignForUser(req.user!);
      if (!campaign) return res.status(404).json({ error: 'Campagne introuvable' });

      const body = (req.body ?? {}) as {
        enseignant_id?: unknown;
        module_id?: unknown;
        type?: unknown;
        cible_label?: unknown;
        section_id?: unknown;
        groupe_id?: unknown;
        motif?: unknown;
      };

      const enseignantId = typeof body.enseignant_id === 'string' ? body.enseignant_id.trim() : '';
      const moduleId = typeof body.module_id === 'string' ? body.module_id.trim() : '';
      const rawType = typeof body.type === 'string' ? body.type.trim().toUpperCase() : 'TD';
      const type: 'CM' | 'TD' | 'TP' =
        rawType === 'CM' || rawType === 'TP' ? rawType : 'TD';
      const cibleLabel =
        typeof body.cible_label === 'string' && body.cible_label.trim()
          ? body.cible_label.trim()
          : `${type} Groupe`;
      const motif = typeof body.motif === 'string' ? body.motif.trim() : null;

      const teacher = store.utilisateurs.find((u) => u.id === enseignantId && u.role === ROLES.A2_ENSEIGNANT);
      const mod = store.modules.find((m) => m.id === moduleId);
      if (!teacher || !mod) {
        return res.status(400).json({ error: 'Enseignant ou module invalide' });
      }
      if (mod.departement_id && mod.departement_id !== campaign.departement_id) {
        return res.status(403).json({
          error: 'Accès refusé : ce module appartient à un autre département',
        });
      }

      if (campaign.statut === 'VALIDEE' && (!motif || motif.length < 3)) {
        return res.status(400).json({
          error: 'Un motif est obligatoire pour modifier une affectation déjà validée (RG-16)',
        });
      }

      const nowIso = new Date().toISOString();
      const entry: AffectationCharge = {
        id: crypto.randomUUID(),
        campagne_id: campaign.id,
        enseignant_id: enseignantId,
        module_id: moduleId,
        type,
        section_id: typeof body.section_id === 'string' ? body.section_id.trim() : null,
        groupe_id: typeof body.groupe_id === 'string' ? body.groupe_id.trim() : null,
        cible_label: cibleLabel,
        origine:
          teacher.statut_enseignant === 'VACATAIRE' ? 'DIRECTE_VACATAIRE' : 'MANUEL_CHEF',
        statut: campaign.statut === 'VALIDEE' ? 'VALIDEE' : 'PROPOSEE',
        rang_voeu: null,
        created_at: nowIso,
        updated_at: nowIso,
      };
      store.affectations.push(entry);
      if (isSupabaseActive() && supabaseAdmin) {
        const { error: affInsErr } = await supabaseAdmin.from('affectations').insert({
          id: entry.id,
          campagne_id: entry.campagne_id,
          enseignant_id: entry.enseignant_id,
          module_id: entry.module_id,
          type: entry.type,
          section_id: entry.section_id ?? null,
          groupe_id: entry.groupe_id ?? null,
          cible_label: entry.cible_label ?? null,
          origine: entry.origine,
          statut: entry.statut,
          rang_voeu: entry.rang_voeu ?? null,
        });
        if (affInsErr) {
          console.warn('[Wishes] Supabase insert affectation warning:', affInsErr.message);
        }
      }

      if (campaign.statut === 'VALIDEE') {
        if (!store.module_enseignants.some((me) => me.module_id === moduleId && me.enseignant_id === enseignantId)) {
          store.module_enseignants.push({
            id: crypto.randomUUID(),
            module_id: moduleId,
            enseignant_id: enseignantId,
          });
        }
        await logAudit({
          entiteType: 'AFFECTATION_CHARGES',
          entiteId: entry.id,
          action: 'MODIFY_VALIDATED_ALLOCATION',
          acteurId: req.user!.id,
          avant: null,
          apres: { enseignant_id: enseignantId, module_id: moduleId, type, cible_label: cibleLabel },
          motif,
        });
        await createNotification({
          destinataire_id: enseignantId,
          titre: `Charge pédagogique modifiée (${mod.code})`,
          message: `Affectation ajoutée : ${mod.code} ${type} (${cibleLabel}). Motif : ${motif}`,
          severite: 'WARNING',
          type: 'CHARGE_DEFINITIVE',
          lien_action: '/portal?tab=wishes',
        });
      } else {
        await logAudit({
          entiteType: 'AFFECTATION_CHARGES',
          entiteId: entry.id,
          action:
            teacher.statut_enseignant === 'VACATAIRE'
              ? 'ASSIGN_VACATAIRE_ALLOCATION'
              : 'ASSIGN_MANUAL_ALLOCATION',
          acteurId: req.user!.id,
          apres: {
            enseignant_id: enseignantId,
            module_id: moduleId,
            type,
            cible_label: cibleLabel,
            origine: entry.origine,
          },
          motif,
        });
      }

      const result = computeCampaignCoverageAndWorkloads(campaign);
      return res.status(201).json({ allocation: entry, ...result });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * DELETE /api/wishes/allocations/:id
 * Removes an allocation entry (with mandatory motif & notification if already validated per RG-16 / V-06).
 */
router.delete(
  '/allocations/:id',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const idx = store.affectations.findIndex((a) => a.id === req.params.id);
      if (idx < 0) return res.status(404).json({ error: 'Affectation introuvable' });

      const target = store.affectations[idx];
      const campaign = store.campagnes_voeux.find((c) => c.id === target.campagne_id);
      if (
        req.user!.departement_id &&
        campaign &&
        campaign.departement_id !== req.user!.departement_id
      ) {
        return res.status(403).json({
          error: 'Accès refusé : cette affectation appartient à un autre département',
        });
      }
      const motif = typeof req.body?.motif === 'string' ? req.body.motif.trim() : '';

      if (campaign?.statut === 'VALIDEE' && motif.length < 3) {
        return res.status(400).json({
          error: 'Un motif est obligatoire pour retirer une affectation déjà validée (RG-16)',
        });
      }

      store.affectations.splice(idx, 1);
      if (isSupabaseActive() && supabaseAdmin) {
        const { error: delErr } = await supabaseAdmin
          .from('affectations')
          .delete()
          .eq('id', target.id);
        if (delErr) {
          console.warn('[Wishes] Supabase delete affectation warning:', delErr.message);
        }
      }

      if (campaign?.statut === 'VALIDEE') {
        const mod = store.modules.find((m) => m.id === target.module_id);
        await logAudit({
          entiteType: 'AFFECTATION_CHARGES',
          entiteId: target.id,
          action: 'REMOVE_VALIDATED_ALLOCATION',
          acteurId: req.user!.id,
          avant: {
            enseignant_id: target.enseignant_id,
            module_id: target.module_id,
            type: target.type,
            cible_label: target.cible_label,
          },
          apres: null,
          motif,
        });
        await createNotification({
          destinataire_id: target.enseignant_id,
          titre: `Charge pédagogique retirée (${mod?.code ?? ''})`,
          message: `Retrait de ${mod?.code ?? ''} ${target.type} (${target.cible_label}). Motif : ${motif}`,
          severite: 'WARNING',
          type: 'CHARGE_DEFINITIVE',
          lien_action: '/portal?tab=wishes',
        });
      } else {
        await logAudit({
          entiteType: 'AFFECTATION_CHARGES',
          entiteId: target.id,
          action: 'REMOVE_DRAFT_ALLOCATION',
          acteurId: req.user!.id,
          avant: {
            enseignant_id: target.enseignant_id,
            module_id: target.module_id,
            type: target.type,
            cible_label: target.cible_label,
          },
          apres: null,
          motif: motif || 'Ajustement charge / traitement surcharge',
        });
      }

      return res.json({ deleted: true, id: target.id });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/wishes/validate
 * N1_CHEF_DEPT validates the final allocation (V-06), locks it, notifies each teacher,
 * and feeds M1 EDT eligibility (V-07).
 */
router.post(
  '/validate',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const campaign = resolveCampaignForUser(req.user!);
      if (!campaign) return res.status(404).json({ error: 'Campagne introuvable' });

      const campAllocations = store.affectations.filter((a) => a.campagne_id === campaign.id);
      if (campAllocations.length === 0) {
        return res.status(400).json({
          error: "Aucune affectation à valider : lancez d'abord la proposition automatique ou affectez manuellement.",
        });
      }

      const nowIso = new Date().toISOString();
      campaign.statut = 'VALIDEE';
      campaign.updated_at = nowIso;
      await persistCampaignToSupabase(campaign);

      for (const a of campAllocations) {
        a.statut = 'VALIDEE';
        a.updated_at = nowIso;
        if (
          !store.module_enseignants.some(
            (me) => me.module_id === a.module_id && me.enseignant_id === a.enseignant_id
          )
        ) {
          store.module_enseignants.push({
            id: crypto.randomUUID(),
            module_id: a.module_id,
            enseignant_id: a.enseignant_id,
          });
        }
      }

      if (isSupabaseActive() && supabaseAdmin) {
        await supabaseAdmin
          .from('affectations')
          .update({ statut: 'VALIDEE', updated_at: nowIso })
          .eq('campagne_id', campaign.id);
      }

      const { workloads } = computeCampaignCoverageAndWorkloads(campaign);
      let notifiedTeachers = 0;

      for (const w of workloads) {
        if (w.affectations_count === 0) continue;
        await createNotification({
          destinataire_id: w.enseignant_id,
          titre: `Charge définitive validée (${campaign.semestre})`,
          message: `Votre charge validée : ${w.modules_affectes.join(', ')} · ${w.nb_cm} CM, ${w.nb_td} TD, ${w.nb_tp} TP = ${w.volume_hebdo_h}h/semaine (${w.statut_charge}).`,
          severite: 'INFO',
          type: 'CHARGE_DEFINITIVE',
          lien_action: '/portal?tab=wishes',
          metadata: { campagne_id: campaign.id, volume_hebdo_h: w.volume_hebdo_h },
        });
        notifiedTeachers += 1;
      }

      await logAudit({
        entiteType: 'CAMPAGNE_VOEUX',
        entiteId: campaign.id,
        action: 'VALIDATE_ALLOCATIONS',
        acteurId: req.user!.id,
        details: {
          affectationsCount: campAllocations.length,
          notifiedTeachers,
        },
      });

      return res.json({
        campaign,
        validatedCount: campAllocations.length,
        notifiedTeachers,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /api/wishes/pdf
 * Bonus V-08: Official PDF summary of workload allocations per teacher & module.
 */
router.get(
  '/pdf',
  authenticateJWT,
  requireRoleOrDelegated(
    ['APPROVE_MODULE_REQUESTS', 'VIEW_DASHBOARDS_PDF'],
    ROLES.N1_CHEF_DEPT,
    ROLES.N2_DOYEN
  ),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const requestedDeptId =
        typeof req.query.departement_id === 'string' ? req.query.departement_id.trim() : undefined;
      const requestedCampaignId =
        typeof req.query.campagne_id === 'string' && req.query.campagne_id.trim()
          ? req.query.campagne_id.trim()
          : undefined;
      const campaign = resolveCampaignForUser(req.user!, requestedDeptId, requestedCampaignId);
      if (!campaign) return res.status(404).json({ error: 'Campagne introuvable' });

      const pdfBuffer = await generateM0ChargesPdf(campaign);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="charges-pedagogiques-${campaign.semestre}.pdf"`
      );
      return res.status(200).send(pdfBuffer);
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
