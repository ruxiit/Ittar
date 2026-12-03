import crypto, { randomBytes } from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import config from '../../config/index.js';
import { supabaseAdmin } from '../../config/supabase.js';
import store, {
  ROLES,
  findUserById,
  isSupabaseActive,
} from '../data/store.js';
import { authenticateJWT, requireRole } from '../middleware/auth.middleware.js';
import { logAudit } from '../services/audit.service.js';
import { generateExclusionPdfBuffer } from '../services/exclusion-pdf.service.js';
import type { DecisionExclusion, Module } from '../types/domain.js';
import { computeModuleAbsenceStats, createNotification } from './presences.routes.js';

export const exclusionsRouter = Router();
export const verifyRouter = Router();

function generateVerificationCode(): string {
  return `UBMA-EX-${randomBytes(4).toString('hex').toUpperCase()}`;
}

async function findModuleById(moduleId: string): Promise<Module | null> {
  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin
        .from('modules')
        .select('*')
        .eq('id', moduleId)
        .maybeSingle();
      if (!error && data) {
        return data as Module;
      }
    } catch (err) {
      console.warn('[Exclusions] Supabase findModuleById fallback to memory:', err);
    }
  }
  return store.modules.find((m) => m.id === moduleId) ?? null;
}

async function loadDecisions(): Promise<DecisionExclusion[]> {
  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin
        .from('decisions_exclusion')
        .select('*')
        .order('date_proposition', { ascending: false });
      if (!error && Array.isArray(data) && data.length > 0) {
        // Merge any in-memory-only metadata (like pdf_verification_code / progres_synced)
        return (data as DecisionExclusion[]).map((row) => {
          const mem = store.decisions_exclusion.find((m) => m.id === row.id);
          return mem ? { ...row, ...mem } : row;
        });
      }
    } catch (err) {
      console.warn('[Exclusions] Supabase loadDecisions fallback to memory:', err);
    }
  }
  return store.decisions_exclusion;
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
        return data as DecisionExclusion;
      }
    } catch (err) {
      console.warn('[Exclusions] Supabase findDecisionById fallback to memory:', err);
    }
  }
  return null;
}

function enrichDecision(decision: DecisionExclusion) {
  const student = store.utilisateurs.find((u) => u.id === decision.etudiant_id);
  const mod = store.modules.find((m) => m.id === decision.module_id);
  const proposer = decision.proposee_par
    ? store.utilisateurs.find((u) => u.id === decision.proposee_par)
    : undefined;
  const validator = decision.validee_par
    ? store.utilisateurs.find((u) => u.id === decision.validee_par)
    : undefined;
  const dept = mod?.departement_id
    ? store.departements.find((d) => d.id === mod.departement_id)
    : undefined;
  const faculte = dept?.faculte_id
    ? store.facultes.find((f) => f.id === dept.faculte_id)
    : store.facultes[0];

  const isPending = decision.statut === 'PROPOSEE';
  const isConfirmed = decision.statut === 'CONFIRMEE';

  const timeline = [
    {
      step: 'PROPOSITION_N1',
      label: 'Proposition Chef Dépt (N1)',
      status: 'completed' as const,
      date: decision.date_proposition,
      actor: proposer?.nom_complet ?? null,
    },
    {
      step: 'DECISION_N2',
      label: 'Décision Doyen (N2)',
      status: isPending
        ? ('current' as const)
        : isConfirmed
          ? ('completed' as const)
          : ('rejected' as const),
      date: decision.date_decision,
      actor: validator?.nom_complet ?? null,
    },
    {
      step: 'SYNC_PROGRES',
      label: 'Synchronisation PROGRES',
      status: isPending
        ? ('upcoming' as const)
        : !isConfirmed
          ? ('rejected' as const)
          : decision.progres_synced
            ? ('completed' as const)
            : ('current' as const),
      date: decision.progres_synced ? decision.date_decision : null,
    },
  ];

  return {
    ...decision,
    etudiant_nom: student?.nom_complet ?? 'Étudiant inconnu',
    etudiant_matricule: student?.matricule ?? null,
    module_code: mod?.code ?? 'MODULE',
    module_nom: mod?.nom ?? mod?.intitule ?? mod?.code ?? 'Module',
    seuil_absence_pct: mod?.seuil_absence_pct ?? 20,
    proposee_par_nom: proposer?.nom_complet ?? null,
    validee_par_nom: validator?.nom_complet ?? null,
    departement_nom: dept?.nom ?? null,
    faculte_nom: faculte?.nom ?? null,
    timeline,
  };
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

      const decisions = await loadDecisions();
      const teacherModuleIds =
        user.role === ROLES.A2_ENSEIGNANT
          ? new Set(
              store.modules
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

      const enriched = filtered.map(enrichDecision);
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

      const decision: DecisionExclusion = {
        id: crypto.randomUUID(),
        etudiant_id: etudiantId,
        module_id: moduleId,
        taux_absence_pct: stats.ratePct,
        nb_absences_non_justifiees: stats.absentCount,
        nb_total_seances: stats.totalSeances,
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

      if (isSupabaseActive() && supabaseAdmin) {
        try {
          const { data, error } = await supabaseAdmin
            .from('decisions_exclusion')
            .insert({
              id: decision.id,
              etudiant_id: decision.etudiant_id,
              module_id: decision.module_id,
              taux_absence_pct: decision.taux_absence_pct,
              nb_absences_non_justifiees: decision.nb_absences_non_justifiees,
              nb_total_seances: decision.nb_total_seances,
              statut: decision.statut,
              proposee_par: decision.proposee_par,
              motif: decision.motif,
              date_proposition: decision.date_proposition,
            })
            .select('*')
            .single();

          if (!error && data) {
            Object.assign(decision, data);
          }
        } catch (err) {
          console.warn('[Exclusions] Supabase insert fallback to memory:', err);
        }
      }

      store.decisions_exclusion.push(decision);

      await logAudit({
        entiteType: 'DECISION_EXCLUSION',
        entiteId: decision.id,
        action: 'PROPOSE_EXCLUSION',
        acteurId: req.user!.id,
        details: {
          etudiant_id: etudiantId,
          module_id: moduleId,
          taux_absence_pct: stats.ratePct,
          motif,
        },
      });

      const doyens = store.utilisateurs.filter((u) => u.role === ROLES.N2_DOYEN);
      for (const doyen of doyens) {
        await createNotification({
          destinataire_id: doyen.id,
          titre: `Proposition d'exclusion à statuer — ${student.nom_complet} (${mod.code})`,
          message: `Le Chef de Département propose l'exclusion de ${student.nom_complet} en ${mod.code} (${stats.ratePct}% d'absences). Avis : ${motif}`,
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
        decision: enrichDecision(decision),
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
  requireRole(ROLES.N2_DOYEN),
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

      if (!store.decisions_exclusion.some((d) => d.id === decision.id)) {
        store.decisions_exclusion.push(decision);
      }

      if (isSupabaseActive() && supabaseAdmin) {
        try {
          await supabaseAdmin
            .from('decisions_exclusion')
            .update({
              statut: decision.statut,
              validee_par: decision.validee_par,
              date_decision: decision.date_decision,
              commentaire_decision: decision.commentaire_decision,
              pdf_verification_code: decision.pdf_verification_code,
            })
            .eq('id', decision.id);
        } catch (err) {
          console.warn('[Exclusions] Supabase confirm update fallback to memory:', err);
        }
      }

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
          decision: enrichDecision(decision),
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
              taux_absence_pct: decision.taux_absence_pct,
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

      if (isSupabaseActive() && supabaseAdmin) {
        try {
          await supabaseAdmin
            .from('decisions_exclusion')
            .update({ progres_synced: progresSynced })
            .eq('id', decision.id);
        } catch (err) {
          console.warn('[Exclusions] Supabase progres_synced update fallback:', err);
        }
      }

      if (!progresSynced) {
        return res.status(200).json({
          decision: enrichDecision(decision),
          progresSynced: false,
          modeDegrade: true,
        });
      }

      return res.status(200).json({
        decision: enrichDecision(decision),
        progresSynced: true,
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
        user.role !== ROLES.N3_RECTORAT
      ) {
        return res.status(403).json({
          error: 'Accès refusé : rôle insuffisant pour télécharger ce document officiel',
        });
      }

      if (!decision.pdf_verification_code) {
        decision.pdf_verification_code = generateVerificationCode();
        if (isSupabaseActive() && supabaseAdmin) {
          try {
            await supabaseAdmin
              .from('decisions_exclusion')
              .update({ pdf_verification_code: decision.pdf_verification_code })
              .eq('id', decision.id);
          } catch (err) {
            console.warn('[Exclusions] Supabase verification code update fallback:', err);
          }
        }
      }

      const enriched = enrichDecision(decision);
      const pdfBuffer = await generateExclusionPdfBuffer({
        id: decision.id,
        statut: decision.statut,
        etudiant_nom: enriched.etudiant_nom,
        etudiant_matricule: enriched.etudiant_matricule,
        module_code: enriched.module_code,
        module_nom: enriched.module_nom,
        taux_absence_pct: decision.taux_absence_pct,
        seuil_absence_pct: enriched.seuil_absence_pct,
        nb_absences_non_justifiees: decision.nb_absences_non_justifiees,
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

      const enriched = enrichDecision(decision);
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
          taux_absence_pct: decision.taux_absence_pct,
          date_decision: decision.date_decision,
        },
      });
    } catch (err) {
      return next(err);
    }
  }
);

export default exclusionsRouter;
