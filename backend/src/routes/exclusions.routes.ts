import crypto, { randomBytes } from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import config from '../../config/index.js';
import { supabaseAdmin } from '../../config/supabase.js';
import store, {
  ROLES,
  findUserById,
  isSupabaseActive,
} from '../data/store.js';
import {
  authenticateJWT,
  requireRole,
  requireRoleOrDelegated,
} from '../middleware/auth.middleware.js';
import { logAudit } from '../services/audit.service.js';
import { hasAnyActiveDelegation } from '../services/delegation.service.js';
import { CACHE_TTL, cachedQuery } from '../services/data-cache.service.js';
import { generateExclusionPdfBuffer } from '../services/exclusion-pdf.service.js';
import {
  hydrateDecisionRow,
  persistDecisionToSupabase,
} from '../services/exclusion-persistence.service.js';
import type { DecisionExclusion, Departement, Module, Utilisateur } from '../types/domain.js';
import {
  MAX_TOTAL_ABSENCES,
  MAX_UNJUSTIFIED_ABSENCES,
  computeModuleAbsenceStats,
  createNotification,
  loadDepartements,
  loadModules,
  loadUsers,
} from './presences.routes.js';

export const exclusionsRouter = Router();
export const verifyRouter = Router();

function generateVerificationCode(): string {
  return `UBMA-EX-${randomBytes(4).toString('hex').toUpperCase()}`;
}

function resolveFrontendOrigin(req: Request): string {
  const candidates = [req.get('origin'), req.get('referer')];
  for (const raw of candidates) {
    if (!raw) continue;
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // ignore invalid URL
    }
  }
  return config.app.corsOrigin || 'http://localhost:3000';
}

function syncMemoryDecision(decision: DecisionExclusion): void {
  const idx = store.decisions_exclusion.findIndex((d) => d.id === decision.id);
  if (idx !== -1) {
    if (store.decisions_exclusion[idx] !== decision) {
      Object.assign(store.decisions_exclusion[idx], decision);
    }
  } else {
    store.decisions_exclusion.push(decision);
  }
}

async function findModuleById(moduleId: string): Promise<Module | null> {
  const modulesList = await loadModules();
  return modulesList.find((m) => m.id === moduleId) ?? null;
}

export async function loadDecisions(): Promise<DecisionExclusion[]> {
  if (isSupabaseActive() && supabaseAdmin) {
    const admin = supabaseAdmin;
    try {
      const data = await cachedQuery(
        'table:decisions_exclusion',
        CACHE_TTL.DYNAMIC_MS,
        async () => {
          const { data: rows, error } = await admin
            .from('decisions_exclusion')
            .select('*')
            .order('date_proposition', { ascending: false });
          if (!error && Array.isArray(rows)) {
            return rows as DecisionExclusion[];
          }
          return null;
        },
        { staleMaxMs: CACHE_TTL.DYNAMIC_STALE_MS }
      );
      if (data && data.length > 0) {
        const merged = data.map((row) => {
          const hydrated = hydrateDecisionRow(row);
          const mem = store.decisions_exclusion.find((m) => m.id === hydrated.id);
          return mem ? { ...hydrated, ...mem } : hydrated;
        });
        const seenIds = new Set(merged.map((d) => d.id));
        for (const mem of store.decisions_exclusion) {
          if (!seenIds.has(mem.id)) {
            merged.push(mem);
          }
        }
        return merged.sort(
          (a, b) => Date.parse(b.date_proposition) - Date.parse(a.date_proposition)
        );
      }
    } catch (err) {
      console.warn('[Exclusions] Supabase loadDecisions fallback to memory:', err);
    }
  }
  return [...store.decisions_exclusion].sort(
    (a, b) => Date.parse(b.date_proposition) - Date.parse(a.date_proposition)
  );
}

async function findDecisionById(id: string): Promise<DecisionExclusion | null> {
  const mem = store.decisions_exclusion.find((d) => d.id === id);
  if (mem) return mem;

  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin
        .from('decisions_exclusion')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (!error && data) {
        return hydrateDecisionRow(data as DecisionExclusion);
      }
    } catch (err) {
      console.warn('[Exclusions] Supabase findDecisionById fallback to memory:', err);
    }
  }
  return null;
}

function enrichDecision(
  decision: DecisionExclusion,
  usersList: Utilisateur[] = store.utilisateurs,
  modulesList: Module[] = store.modules,
  deptsList: Departement[] = store.departements
) {
  const student = usersList.find((u) => u.id === decision.etudiant_id);
  const mod = modulesList.find((m) => m.id === decision.module_id);
  const proposer = decision.proposee_par
    ? usersList.find((u) => u.id === decision.proposee_par)
    : undefined;
  const validator = decision.validee_par
    ? usersList.find((u) => u.id === decision.validee_par)
    : undefined;
  const dept = mod?.departement_id
    ? deptsList.find((d) => d.id === mod.departement_id)
    : undefined;
  const faculte = dept?.faculte_id
    ? store.facultes.find((f) => f.id === dept.faculte_id)
    : store.facultes[0];

  const isPendingChef = decision.statut === 'EN_ATTENTE_CHEF';
  const isProposedDean = decision.statut === 'PROPOSEE';
  const isConfirmed = decision.statut === 'CONFIRMEE';
  const isRefused = decision.statut === 'REFUSEE';
  const isExonere = decision.statut === 'EXONERE';

  const nbNonJustifiees = decision.nb_absences_non_justifiees ?? 0;
  const nbJustifiees = decision.nb_absences_justifiees ?? 0;
  const nbTotales = decision.nb_absences_totales ?? nbNonJustifiees + nbJustifiees;

  const validatorActorLabel =
    validator?.role === ROLES.R2_ADJOINT
      ? `${validator.nom_complet} (Par délégation N2)`
      : validator?.nom_complet ?? null;

  const timeline = [
    {
      step: 'SIGNALEMENT_AUTO',
      label: 'Seuil atteint (3 NJ ou 5 Total)',
      status: 'completed' as const,
      date: decision.created_at ?? decision.date_proposition,
      actor: 'Système Ittar',
    },
    {
      step: 'REVISION_CHEF_N1',
      label: 'Décision Chef Dépt (N1)',
      status: isPendingChef ? ('current' as const) : ('completed' as const),
      date: isPendingChef
        ? null
        : isExonere
          ? decision.date_decision
          : decision.date_proposition,
      actor: proposer?.nom_complet ?? null,
    },
    {
      step: 'DECISION_N2',
      label: 'Décision Doyen (N2)',
      status: isPendingChef || isExonere
        ? ('upcoming' as const)
        : isProposedDean
          ? ('current' as const)
          : isConfirmed
            ? ('completed' as const)
            : ('rejected' as const),
      date: isProposedDean || isPendingChef || isExonere ? null : decision.date_decision,
      actor: validatorActorLabel,
    },
    {
      step: 'SYNC_PROGRES',
      label: 'Synchronisation PROGRES',
      status:
        isPendingChef || isProposedDean || isExonere
          ? ('upcoming' as const)
          : isRefused
            ? ('rejected' as const)
            : decision.progres_synced
              ? ('completed' as const)
              : ('current' as const),
      date: isConfirmed && decision.progres_synced ? decision.date_decision : null,
    },
  ];

  return {
    ...decision,
    etudiant_nom: student?.nom_complet ?? 'Étudiant inconnu',
    etudiant_matricule: student?.matricule ?? null,
    module_code: mod?.code ?? 'MODULE',
    module_nom: mod?.nom ?? mod?.intitule ?? mod?.code ?? 'Module',
    nb_absences_non_justifiees: nbNonJustifiees,
    nb_absences_justifiees: nbJustifiees,
    nb_absences_totales: nbTotales,
    max_absences_non_justifiees: mod?.max_absences_non_justifiees ?? MAX_UNJUSTIFIED_ABSENCES,
    max_absences_totales: mod?.max_absences_totales ?? MAX_TOTAL_ABSENCES,
    proposee_par_nom: proposer?.nom_complet ?? null,
    validee_par_nom: validatorActorLabel,
    departement_nom: dept?.nom ?? null,
    faculte_nom: faculte?.nom ?? null,
    timeline,
  };
}

async function enrichDecisionAsync(decision: DecisionExclusion) {
  const [usersList, modulesList, deptsList] = await Promise.all([
    loadUsers(),
    loadModules(),
    loadDepartements(),
  ]);
  return enrichDecision(decision, usersList, modulesList, deptsList);
}

/**
 * GET /api/exclusions
 * Lists exclusion decisions scoped by role (A1 sees own; N1/N2/N3/A3 see all).
 */
exclusionsRouter.get(
  '/',
  authenticateJWT,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = req.user!;
      if (
        user.role === ROLES.N3_RECTORAT ||
        user.role === ROLES.A3_ATS ||
        (user.role === ROLES.R2_ADJOINT &&
          !hasAnyActiveDelegation(user.id, ['CONFIRM_EXCLUSIONS', 'VIEW_DASHBOARDS_PDF']))
      ) {
        return res.status(403).json({
          error: "Accès refusé : ce profil n'a pas accès aux décisions d'exclusion",
        });
      }
      const queryStatut =
        typeof req.query.statut === 'string' ? req.query.statut.trim().toUpperCase() : '';
      const queryEtudiantId =
        typeof req.query.etudiant_id === 'string' ? req.query.etudiant_id.trim() : '';
      const queryModuleId =
        typeof req.query.module_id === 'string' ? req.query.module_id.trim() : '';

      if (
        user.role === ROLES.A1_ETUDIANT &&
        queryEtudiantId &&
        queryEtudiantId !== user.id
      ) {
        return res.status(403).json({
          error: "Accès refusé : vous ne pouvez consulter que vos propres décisions d'exclusion",
        });
      }

      const [decisions, usersList, modulesList, deptsList] = await Promise.all([
        loadDecisions(),
        loadUsers(),
        loadModules(),
        loadDepartements(),
      ]);
      const teacherModuleIds =
        user.role === ROLES.A2_ENSEIGNANT
          ? new Set(
              modulesList
                .filter((m) => m.enseignant_id === user.id || m.responsable_id === user.id)
                .map((m) => m.id)
            )
          : null;

      const filtered = decisions.filter((d) => {
        if (user.role === ROLES.A1_ETUDIANT && d.etudiant_id !== user.id) return false;
        if (teacherModuleIds && !teacherModuleIds.has(d.module_id)) return false;
        if (queryStatut && d.statut !== queryStatut) return false;
        if (queryEtudiantId && d.etudiant_id !== queryEtudiantId) return false;
        if (queryModuleId && d.module_id !== queryModuleId) return false;
        return true;
      });

      const enriched = filtered.map((d) => enrichDecision(d, usersList, modulesList, deptsList));
      return res.json({
        count: enriched.length,
        decisions: enriched,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/exclusions
 * Chef de Département (N1) proposes an exclusion decision for a student in a module.
 */
exclusionsRouter.post(
  '/',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = (req.body ?? {}) as {
        etudiant_id?: unknown;
        module_id?: unknown;
        avis_motive?: unknown;
        motif?: unknown;
      };

      const etudiantId = typeof body.etudiant_id === 'string' ? body.etudiant_id.trim() : '';
      const moduleId = typeof body.module_id === 'string' ? body.module_id.trim() : '';
      const rawMotif = body.avis_motive ?? body.motif;
      const motif = typeof rawMotif === 'string' ? rawMotif.trim() : '';

      if (!etudiantId || !moduleId || !motif) {
        return res.status(400).json({
          error: 'etudiant_id, module_id et avis_motive (ou motif) sont requis',
        });
      }

      const [student, mod] = await Promise.all([
        findUserById(etudiantId),
        findModuleById(moduleId),
      ]);

      if (!student) {
        return res.status(404).json({
          error: `Étudiant '${etudiantId}' introuvable`,
        });
      }

      if (!mod) {
        return res.status(404).json({
          error: `Module '${moduleId}' introuvable`,
        });
      }

      const existingDecisions = await loadDecisions();
      const activeDuplicate = existingDecisions.find(
        (d) =>
          d.etudiant_id === etudiantId &&
          d.module_id === moduleId &&
          (d.statut === 'PROPOSEE' || d.statut === 'CONFIRMEE')
      );
      if (activeDuplicate) {
        return res.status(409).json({
          error: 'Une décision ou proposition d’exclusion active existe déjà pour cet étudiant dans ce module',
          decisionId: activeDuplicate.id,
        });
      }

      const stats = await computeModuleAbsenceStats(etudiantId, moduleId);
      const nowIso = new Date().toISOString();

      // Upgrade any pending EN_ATTENTE_CHEF referral into PROPOSEE (escalated to Dean) instead of duplicating
      const pendingChef = existingDecisions.find(
        (d) =>
          d.etudiant_id === etudiantId &&
          d.module_id === moduleId &&
          d.statut === 'EN_ATTENTE_CHEF'
      );

      let decision: DecisionExclusion;
      if (pendingChef) {
        pendingChef.statut = 'PROPOSEE';
        pendingChef.proposee_par = req.user!.id;
        pendingChef.motif = motif;
        pendingChef.nb_absences_non_justifiees = stats.absentCount;
        pendingChef.nb_absences_justifiees = stats.justifiedCount;
        pendingChef.nb_absences_totales = stats.totalAbsencesCount;
        pendingChef.nb_total_seances = stats.totalSeances;
        pendingChef.motif_depassement = stats.limitReason ?? 'MANUAL';
        pendingChef.date_proposition = nowIso;
        pendingChef.date_decision = null;
        pendingChef.updated_at = nowIso;
        decision = pendingChef;
        syncMemoryDecision(decision);

        const persisted = await persistDecisionToSupabase(decision, 'update');
        if (persisted) {
          Object.assign(decision, persisted);
          syncMemoryDecision(decision);
        }
      } else {
        decision = {
          id: crypto.randomUUID(),
          etudiant_id: etudiantId,
          module_id: moduleId,
          taux_absence_pct: 0,
          nb_absences_non_justifiees: stats.absentCount,
          nb_absences_justifiees: stats.justifiedCount,
          nb_absences_totales: stats.totalAbsencesCount,
          nb_total_seances: stats.totalSeances,
          motif_depassement: stats.limitReason ?? 'MANUAL',
          statut: 'PROPOSEE',
          proposee_par: req.user!.id,
          validee_par: null,
          motif,
          commentaire_decision: null,
          pdf_verification_code: null,
          progres_synced: false,
          date_proposition: nowIso,
          date_decision: null,
          created_at: nowIso,
          updated_at: nowIso,
        };

        const persisted = await persistDecisionToSupabase(decision, 'insert');
        if (persisted) {
          Object.assign(decision, persisted);
        }

        syncMemoryDecision(decision);
      }

      await logAudit({
        entiteType: 'DECISION_EXCLUSION',
        entiteId: decision.id,
        action: 'PROPOSE_EXCLUSION',
        acteurId: req.user!.id,
        details: {
          etudiant_id: etudiantId,
          module_id: moduleId,
          absent_count: stats.absentCount,
          justified_count: stats.justifiedCount,
          total_absences_count: stats.totalAbsencesCount,
          motif,
        },
      });

      const allUsers = await loadUsers();
      const deanRecipients = allUsers.filter(
        (u) =>
          u.role === ROLES.N2_DOYEN ||
          (u.role === ROLES.R2_ADJOINT && hasAnyActiveDelegation(u.id, ['CONFIRM_EXCLUSIONS']))
      );
      for (const doyen of deanRecipients) {
        await createNotification({
          destinataire_id: doyen.id,
          titre: `Dossier d'exclusion transmis par le Chef Dépt — ${student.nom_complet} (${mod.code})`,
          message: `Le Chef de Département transmet le dossier de ${student.nom_complet} en ${mod.code} (${stats.absentCount}/3 non justifiées · ${stats.totalAbsencesCount}/5 totales). Avis : ${motif}`,
          severite: 'WARNING',
          type: 'EXCLUSION',
          lien_action: '/exclusions',
          metadata: {
            decision_id: decision.id,
            etudiant_id: etudiantId,
            module_id: moduleId,
          },
        });
      }

      return res.status(201).json({
        decision: await enrichDecisionAsync(decision),
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * PATCH /api/exclusions/:id/chef-review
 * Chef de Département (N1) reviews a referred student (EN_ATTENTE_CHEF):
 * - ACCEPT_JUSTIFICATIONS (EXONERE): excuses accepted, student cleared without escalation to Dean.
 * - ESCALATE_TO_DEAN (PROPOSEE): excuses rejected, dossier escalated to Doyen (N2) for final confirmation/refusal.
 */
exclusionsRouter.patch(
  '/:id/chef-review',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const body = (req.body ?? {}) as {
        decision?: unknown;
        statut?: unknown;
        avis_motive?: unknown;
        commentaire_decision?: unknown;
      };

      const rawAction =
        typeof body.decision === 'string' && body.decision.trim()
          ? body.decision.trim().toUpperCase()
          : typeof body.statut === 'string' && body.statut.trim()
            ? body.statut.trim().toUpperCase()
            : '';

      const targetStatut: 'EXONERE' | 'PROPOSEE' | null =
        rawAction === 'ACCEPT_JUSTIFICATIONS' || rawAction === 'EXONERE'
          ? 'EXONERE'
          : rawAction === 'ESCALATE_TO_DEAN' || rawAction === 'PROPOSEE'
            ? 'PROPOSEE'
            : null;

      if (!targetStatut) {
        return res.status(400).json({
          error:
            'decision doit être ACCEPT_JUSTIFICATIONS (EXONERE) ou ESCALATE_TO_DEAN (PROPOSEE)',
        });
      }

      const decision = await findDecisionById(id);
      if (!decision) {
        return res.status(404).json({ error: `Dossier d'exclusion '${id}' introuvable` });
      }

      if (decision.statut === 'CONFIRMEE' || decision.statut === 'REFUSEE') {
        return res.status(409).json({
          error: 'Ce dossier a déjà été tranché par le Doyen et ne peut plus être modifié par le Chef de Département',
        });
      }

      const [student, mod] = await Promise.all([
        findUserById(decision.etudiant_id),
        findModuleById(decision.module_id),
      ]);

      if (
        req.user!.departement_id &&
        mod?.departement_id &&
        mod.departement_id !== req.user!.departement_id
      ) {
        return res.status(403).json({
          error: 'Accès refusé : ce dossier appartient à un autre département',
        });
      }

      const stats = await computeModuleAbsenceStats(decision.etudiant_id, decision.module_id);
      const rawAvis = body.avis_motive ?? body.commentaire_decision;
      const comment = typeof rawAvis === 'string' ? rawAvis.trim() : '';
      const nowIso = new Date().toISOString();

      decision.nb_absences_non_justifiees = stats.absentCount;
      decision.nb_absences_justifiees = stats.justifiedCount;
      decision.nb_absences_totales = stats.totalAbsencesCount;
      decision.nb_total_seances = stats.totalSeances;
      decision.motif_depassement = stats.limitReason ?? decision.motif_depassement;
      decision.proposee_par = req.user!.id;
      decision.updated_at = nowIso;

      if (targetStatut === 'EXONERE') {
        decision.statut = 'EXONERE';
        decision.commentaire_decision =
          comment || 'Justificatifs acceptés par le Chef de Département — étudiant régularisé.';
        decision.date_decision = nowIso;
      } else {
        if (!comment && !decision.motif) {
          return res.status(400).json({
            error: 'Un avis motivé est requis pour transmettre le dossier au Doyen',
          });
        }
        decision.statut = 'PROPOSEE';
        decision.motif =
          comment ||
          decision.motif ||
          `Justificatifs non retenus (${stats.absentCount}/3 non justifiées · ${stats.totalAbsencesCount}/5 totales).`;
        decision.date_proposition = nowIso;
        decision.date_decision = null;
        decision.commentaire_decision = null;
      }

      syncMemoryDecision(decision);
      await persistDecisionToSupabase(decision, 'update');

      await logAudit({
        entiteType: 'DECISION_EXCLUSION',
        entiteId: decision.id,
        action:
          targetStatut === 'EXONERE'
            ? 'CHEF_ACCEPT_JUSTIFICATIONS'
            : 'CHEF_ESCALATE_TO_DEAN',
        acteurId: req.user!.id,
        details: {
          etudiant_id: decision.etudiant_id,
          module_id: decision.module_id,
          statut: decision.statut,
          absent_count: stats.absentCount,
          total_absences_count: stats.totalAbsencesCount,
          comment: comment || null,
        },
      });

      const moduleCode = mod?.code ?? 'MODULE';
      const studentName = student?.nom_complet ?? 'Étudiant';

      if (targetStatut === 'EXONERE') {
        await createNotification({
          destinataire_id: decision.etudiant_id,
          titre: `Justificatifs acceptés par le Chef de Département (${moduleCode})`,
          message: `Le Chef de Département a accepté vos justificatifs en ${moduleCode}. Votre situation d'assiduité est régularisée sans transmission au Doyen.`,
          severite: 'INFO',
          type: 'EXCLUSION',
          lien_action: '/exclusions',
          metadata: { decision_id: decision.id, statut: decision.statut },
        });
      } else {
        await createNotification({
          destinataire_id: decision.etudiant_id,
          titre: `Dossier d'exclusion transmis au Doyen (${moduleCode})`,
          message: `Le Chef de Département n'a pas retenu vos justificatifs en ${moduleCode} (${stats.absentCount}/3 non justifiées · ${stats.totalAbsencesCount}/5 totales). Le dossier est transmis au Doyen pour décision finale.`,
          severite: 'URGENT',
          type: 'EXCLUSION',
          lien_action: '/exclusions',
          metadata: { decision_id: decision.id, statut: decision.statut },
        });

        const allUsers = await loadUsers();
        const deanRecipients = allUsers.filter(
          (u) =>
            u.role === ROLES.N2_DOYEN ||
            (u.role === ROLES.R2_ADJOINT && hasAnyActiveDelegation(u.id, ['CONFIRM_EXCLUSIONS']))
        );
        for (const doyen of deanRecipients) {
          await createNotification({
            destinataire_id: doyen.id,
            titre: `Dossier d'exclusion transmis au Doyen — ${studentName} (${moduleCode})`,
            message: `${studentName} (${moduleCode}) : ${stats.absentCount}/3 non justifiées · ${stats.totalAbsencesCount}/5 totales. Avis Chef Dépt : ${decision.motif}`,
            severite: 'WARNING',
            type: 'EXCLUSION',
            lien_action: '/exclusions',
            metadata: {
              decision_id: decision.id,
              etudiant_id: decision.etudiant_id,
              module_id: decision.module_id,
            },
          });
        }
      }

      return res.status(200).json({
        decision: await enrichDecisionAsync(decision),
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * PATCH /api/exclusions/:id/confirm
 * Doyen (N2) confirms or refuses a proposed exclusion, generates verification code,
 * and performs idempotent PROGRES synchronization with graceful degraded mode.
 */
exclusionsRouter.patch(
  '/:id/confirm',
  authenticateJWT,
  requireRoleOrDelegated('CONFIRM_EXCLUSIONS', ROLES.N2_DOYEN),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const body = (req.body ?? {}) as {
        statut?: unknown;
        commentaire_decision?: unknown;
      };

      const rawStatut =
        typeof body.statut === 'string' && body.statut.trim()
          ? body.statut.trim().toUpperCase()
          : 'CONFIRMEE';

      if (rawStatut !== 'CONFIRMEE' && rawStatut !== 'REFUSEE') {
        return res.status(400).json({
          error: 'statut doit être CONFIRMEE ou REFUSEE',
        });
      }

      const decision = await findDecisionById(id);
      if (!decision) {
        return res.status(404).json({
          error: `Décision d'exclusion '${id}' introuvable`,
        });
      }

      if (decision.statut === 'EN_ATTENTE_CHEF' || decision.statut === 'EXONERE') {
        return res.status(400).json({
          error:
            "Ce dossier doit d'abord être examiné et transmis au Doyen par le Chef de Département (N1).",
        });
      }

      const commentaire =
        typeof body.commentaire_decision === 'string'
          ? body.commentaire_decision.trim()
          : decision.commentaire_decision;
      const nowIso = new Date().toISOString();
      const verificationCode = decision.pdf_verification_code || generateVerificationCode();

      decision.statut = rawStatut;
      decision.validee_par = req.user!.id;
      decision.date_decision = nowIso;
      decision.commentaire_decision = commentaire ?? null;
      decision.pdf_verification_code = verificationCode;
      decision.updated_at = nowIso;

      syncMemoryDecision(decision);
      await persistDecisionToSupabase(decision, 'update');

      await logAudit({
        entiteType: 'DECISION_EXCLUSION',
        entiteId: decision.id,
        action: 'CONFIRM_EXCLUSION',
        acteurId: req.user!.id,
        details: {
          statut: decision.statut,
          pdf_verification_code: verificationCode,
          commentaire_decision: decision.commentaire_decision,
        },
      });

      const mod = await findModuleById(decision.module_id);
      const moduleCode = mod?.code ?? 'MODULE';

      await createNotification({
        destinataire_id: decision.etudiant_id,
        titre:
          decision.statut === 'CONFIRMEE'
            ? `Décision officielle d'exclusion confirmée (${moduleCode})`
            : `Proposition d'exclusion classée sans suite (${moduleCode})`,
        message:
          decision.statut === 'CONFIRMEE'
            ? `Le Doyen a confirmé votre exclusion pédagogique en ${moduleCode}. Code de vérification : ${verificationCode}.`
            : `Le Doyen a refusé la proposition d'exclusion en ${moduleCode}.`,
        severite: decision.statut === 'CONFIRMEE' ? 'URGENT' : 'INFO',
        type: 'EXCLUSION',
        lien_action: '/exclusions',
        metadata: {
          decision_id: decision.id,
          statut: decision.statut,
          pdf_verification_code: verificationCode,
        },
      });

      if (decision.proposee_par) {
        await createNotification({
          destinataire_id: decision.proposee_par,
          titre: `Décision Doyen rendue — ${moduleCode}`,
          message: `La proposition d'exclusion (${decision.id}) a reçu le statut ${decision.statut}.`,
          severite: 'INFO',
          type: 'EXCLUSION',
          lien_action: '/exclusions',
          metadata: { decision_id: decision.id, statut: decision.statut },
        });
      }

      if (decision.statut === 'REFUSEE') {
        decision.progres_synced = false;
        return res.status(200).json({
          decision: await enrichDecisionAsync(decision),
          progresSynced: false,
        });
      }

      // Idempotent PROGRES synchronization for CONFIRMEE decisions
      let progresSynced = false;
      try {
        const progresResponse = await fetch(
          `${config.externalMocks.progresBaseUrl}/absences`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Idempotency-Key': `exclusion-${decision.id}`,
            },
            body: JSON.stringify({
              decision_id: decision.id,
              etudiant_id: decision.etudiant_id,
              module_id: decision.module_id,
              module_code: moduleCode,
              nb_absences_non_justifiees: decision.nb_absences_non_justifiees,
              nb_absences_totales: decision.nb_absences_totales ?? decision.nb_absences_non_justifiees,
              statut: decision.statut,
              pdf_verification_code: verificationCode,
            }),
            signal: AbortSignal.timeout(config.externalMocks.timeoutMs),
          }
        );

        progresSynced = progresResponse.ok;
      } catch (err) {
        console.warn('[Exclusions] PROGRES sync failed (mode dégradé):', err);
        progresSynced = false;
      }

      decision.progres_synced = progresSynced;
      syncMemoryDecision(decision);
      await persistDecisionToSupabase(decision, 'update');

      if (!progresSynced) {
        return res.status(200).json({
          decision: await enrichDecisionAsync(decision),
          progresSynced: false,
          modeDegrade: true,
        });
      }

      return res.status(200).json({
        decision: await enrichDecisionAsync(decision),
        progresSynced: true,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/exclusions/:id/retry-sync
 * Retries idempotent PROGRES synchronization for a confirmed exclusion after degraded mode.
 */
exclusionsRouter.post(
  '/:id/retry-sync',
  authenticateJWT,
  requireRoleOrDelegated('CONFIRM_EXCLUSIONS', ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const decision = await findDecisionById(id);
      if (!decision) {
        return res.status(404).json({
          error: `Décision d'exclusion '${id}' introuvable`,
        });
      }

      if (decision.statut === 'EN_ATTENTE_CHEF' || decision.statut === 'EXONERE') {
        return res.status(400).json({
          error:
            "Ce dossier doit d'abord être examiné et transmis au Doyen par le Chef de Département (N1).",
        });
      }
      if (decision.statut !== 'CONFIRMEE') {
        return res.status(400).json({
          error: 'Seules les décisions CONFIRMEE peuvent être synchronisées vers PROGRES',
        });
      }

      const mod = await findModuleById(decision.module_id);
      const moduleCode = mod?.code ?? 'MODULE';

      let progresSynced = false;
      try {
        const progresResponse = await fetch(`${config.externalMocks.progresBaseUrl}/absences`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': `exclusion-${decision.id}`,
          },
          body: JSON.stringify({
            decision_id: decision.id,
            etudiant_id: decision.etudiant_id,
            module_id: decision.module_id,
            module_code: moduleCode,
            taux_absence_pct: decision.taux_absence_pct,
            statut: decision.statut,
            pdf_verification_code: decision.pdf_verification_code,
          }),
          signal: AbortSignal.timeout(config.externalMocks.timeoutMs),
        });
        progresSynced = progresResponse.ok;
      } catch {
        progresSynced = false;
      }

      decision.progres_synced = progresSynced;
      syncMemoryDecision(decision);
      await persistDecisionToSupabase(decision, 'update');

      return res.status(200).json({
        decision: await enrichDecisionAsync(decision),
        progresSynced,
        modeDegrade: !progresSynced,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /api/exclusions/:id/pdf
 * Generates and streams the official UBMA exclusion decision PDF with verification QR.
 */
exclusionsRouter.get(
  '/:id/pdf',
  authenticateJWT,
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const user = req.user!;
      if (
        user.role === ROLES.N3_RECTORAT ||
        user.role === ROLES.A3_ATS ||
        (user.role === ROLES.R2_ADJOINT &&
          !hasAnyActiveDelegation(user.id, ['CONFIRM_EXCLUSIONS', 'VIEW_DASHBOARDS_PDF']))
      ) {
        return res.status(403).json({
          error: "Accès refusé : ce profil n'a pas accès aux décisions d'exclusion",
        });
      }
      const decision = await findDecisionById(id);

      if (!decision) {
        return res.status(404).json({
          error: `Décision d'exclusion '${id}' introuvable`,
        });
      }

      if (user.role === ROLES.A1_ETUDIANT) {
        if (decision.etudiant_id !== user.id) {
          return res.status(403).json({
            error: "Accès refusé : vous ne pouvez télécharger que vos propres décisions d'exclusion",
          });
        }
      } else if (
        user.role !== ROLES.N1_CHEF_DEPT &&
        user.role !== ROLES.N2_DOYEN &&
        !(
          user.role === ROLES.R2_ADJOINT &&
          hasAnyActiveDelegation(user.id, ['CONFIRM_EXCLUSIONS', 'VIEW_DASHBOARDS_PDF'])
        )
      ) {
        return res.status(403).json({
          error: 'Accès refusé : rôle insuffisant pour télécharger ce document officiel',
        });
      }

      if (!decision.pdf_verification_code) {
        decision.pdf_verification_code = generateVerificationCode();
        syncMemoryDecision(decision);
        await persistDecisionToSupabase(decision, 'update');
      }

      const enriched = await enrichDecisionAsync(decision);
      const pdfBuffer = await generateExclusionPdfBuffer({
        id: decision.id,
        statut: decision.statut,
        etudiant_nom: enriched.etudiant_nom,
        etudiant_matricule: enriched.etudiant_matricule,
        module_code: enriched.module_code,
        module_nom: enriched.module_nom,
        nb_absences_non_justifiees: enriched.nb_absences_non_justifiees,
        nb_absences_justifiees: enriched.nb_absences_justifiees,
        nb_absences_totales: enriched.nb_absences_totales,
        max_absences_non_justifiees: enriched.max_absences_non_justifiees,
        max_absences_totales: enriched.max_absences_totales,
        nb_total_seances: decision.nb_total_seances,
        motif: decision.motif,
        commentaire_decision: decision.commentaire_decision,
        date_proposition: decision.date_proposition,
        date_decision: decision.date_decision,
        pdf_verification_code: decision.pdf_verification_code,
        proposee_par_nom: enriched.proposee_par_nom,
        validee_par_nom: enriched.validee_par_nom,
        departement_nom: enriched.departement_nom,
        faculte_nom: enriched.faculte_nom,
        frontendBaseUrl: resolveFrontendOrigin(req),
      });

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="decision-exclusion-${id}.pdf"`
      );
      return res.status(200).send(pdfBuffer);
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /api/verify/:code
 * Public verification endpoint for QR codes embedded in official exclusion PDFs.
 */
verifyRouter.get(
  '/:code',
  async (req: Request<{ code: string }>, res: Response, next: NextFunction) => {
    try {
      const code = req.params.code.trim().toUpperCase();
      if (!code) {
        return res.status(400).json({
          verified: false,
          error: 'Code de vérification manquant',
        });
      }

      const decisions = await loadDecisions();
      const decision = decisions.find(
        (d) => (d.pdf_verification_code || '').trim().toUpperCase() === code
      );

      if (!decision) {
        return res.status(404).json({
          verified: false,
          error: `Aucune décision trouvée pour le code '${code}'`,
        });
      }

      const enriched = await enrichDecisionAsync(decision);
      return res.status(200).json({
        verified: true,
        decision: {
          id: decision.id,
          statut: decision.statut,
          pdf_verification_code: decision.pdf_verification_code,
          etudiant_nom: enriched.etudiant_nom,
          etudiant_matricule: enriched.etudiant_matricule,
          module_code: enriched.module_code,
          module_nom: enriched.module_nom,
          nb_absences_non_justifiees: enriched.nb_absences_non_justifiees,
          nb_absences_justifiees: enriched.nb_absences_justifiees,
          nb_absences_totales: enriched.nb_absences_totales,
          max_absences_non_justifiees: enriched.max_absences_non_justifiees,
          max_absences_totales: enriched.max_absences_totales,
          date_decision: decision.date_decision,
        },
      });
    } catch (err) {
      return next(err);
    }
  }
);

export default exclusionsRouter;
