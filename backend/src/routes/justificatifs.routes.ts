import crypto, { createHmac, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import config from '../../config/index.js';
import { supabaseAdmin } from '../../config/supabase.js';
import store, {
  ROLES,
  findUserById,
  getChefDeptUsers,
  getUserGroupIds,
  isSupabaseActive,
} from '../data/store.js';
import { authenticateJWT, requireRole } from '../middleware/auth.middleware.js';
import { hasActiveDelegation } from '../services/delegation.service.js';
import { logAudit } from '../services/audit.service.js';
import { CACHE_TTL, cachedQuery, invalidateCache } from '../services/data-cache.service.js';
import { syncFinalAbsenceCase, type ProgresSyncResult } from '../services/progres.service.js';
import { isStudentInSeanceSync } from '../services/timetable-scope.service.js';
import type {
  Departement,
  Justificatif,
  Module,
  Presence,
  Seance,
  Utilisateur,
} from '../types/domain.js';
import {
  createNotification,
  loadDepartements,
  loadGroupes,
  loadModules,
  loadPresences,
  loadSeances,
  loadUsers,
  recalculateModuleAbsenceAndAlert,
  resolveTargetOccurrenceId,
  upsertPresenceRecord,
  type AbsenceStats,
} from './presences.routes.js';

const router = Router();

const ALLOWED_JUSTIF_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);
const ALLOWED_JUSTIF_EXTS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();
    if (ALLOWED_JUSTIF_MIMES.has(mime) || ALLOWED_JUSTIF_EXTS.has(ext)) {
      cb(null, true);
      return;
    }
    cb(new Error('Format non autorisé : seuls les fichiers PDF, PNG, JPG ou WEBP sont acceptés'));
  },
});

function optionalFileUpload(req: Request, res: Response, next: NextFunction): void {
  const contentType = req.get('content-type') || '';
  if (!contentType.toLowerCase().includes('multipart/form-data')) {
    next();
    return;
  }

  upload.single('file')(req, res, (err: unknown) => {
    if (err) {
      const message = err instanceof Error ? err.message : 'Erreur de téléversement du fichier';
      res.status(400).json({ error: message });
      return;
    }
    next();
  });
}

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function computeSignedDownloadSignature(justificatifId: string, exp: number): string {
  return createHmac('sha256', config.auth.jwtSecret)
    .update(`justificatif:${justificatifId}:${exp}`)
    .digest('hex');
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export async function loadJustificatifs(): Promise<Justificatif[]> {
  if (isSupabaseActive() && supabaseAdmin) {
    const admin = supabaseAdmin;
    try {
      return await cachedQuery(
        'table:justificatifs',
        CACHE_TTL.DYNAMIC_MS,
        async () => {
          const { data, error } = await admin
            .from('justificatifs')
            .select('*')
            .order('soumis_a', { ascending: false });
          if (!error && Array.isArray(data)) {
            return data as Justificatif[];
          }
          return store.justificatifs;
        },
        { staleMaxMs: CACHE_TTL.DYNAMIC_STALE_MS }
      );
    } catch (err) {
      console.warn('[Justificatifs] Supabase load fallback to memory:', err);
    }
  }
  return store.justificatifs;
}

async function findJustificatifById(id: string): Promise<Justificatif | null> {
  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin
        .from('justificatifs')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (!error && data) {
        return data as Justificatif;
      }
    } catch (err) {
      console.warn('[Justificatifs] Supabase findById fallback to memory:', err);
    }
  }
  return store.justificatifs.find((j) => j.id === id) ?? null;
}

async function findPresenceById(id: string): Promise<Presence | null> {
  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin
        .from('presences')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (!error && data) {
        return data as Presence;
      }
    } catch (err) {
      console.warn('[Justificatifs] Supabase findPresenceById fallback to memory:', err);
    }
  }
  return store.presences.find((p) => p.id === id) ?? null;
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
      console.warn('[Justificatifs] Supabase findSeanceById fallback to memory:', err);
    }
  }
  return store.seances.find((s) => s.id === id) ?? null;
}

function normalizeStatutForDisplay(statut: Justificatif['statut']): 'EN_ATTENTE' | 'ACCEPTE' | 'REFUSE' {
  if (statut === 'VALIDE' || statut === 'ACCEPTE') return 'ACCEPTE';
  if (statut === 'REFUSE') return 'REFUSE';
  return 'EN_ATTENTE';
}

interface EnrichContext {
  userMap: Map<string, Utilisateur>;
  presenceMap: Map<string, Presence>;
  seanceMap: Map<string, Seance>;
  moduleMap: Map<string, Module>;
}

async function buildEnrichContext(): Promise<EnrichContext> {
  const [usersList, presencesList, seancesList, modulesList] = await Promise.all([
    loadUsers(),
    loadPresences(),
    loadSeances(),
    loadModules(),
  ]);
  return {
    userMap: new Map(usersList.map((u) => [u.id, u])),
    presenceMap: new Map(presencesList.map((p) => [p.id, p])),
    seanceMap: new Map(seancesList.map((s) => [s.id, s])),
    moduleMap: new Map(modulesList.map((m) => [m.id, m])),
  };
}

function enrichJustificatif(item: Justificatif, ctx?: EnrichContext) {
  const student = ctx
    ? ctx.userMap.get(item.etudiant_id)
    : store.utilisateurs.find((u) => u.id === item.etudiant_id);
  const presence = item.presence_id
    ? ctx
      ? ctx.presenceMap.get(item.presence_id)
      : store.presences.find((p) => p.id === item.presence_id)
    : undefined;
  const resolvedSeanceId = item.seance_id ?? presence?.seance_id ?? null;
  const seance = resolvedSeanceId
    ? ctx
      ? ctx.seanceMap.get(resolvedSeanceId)
      : store.seances.find((s) => s.id === resolvedSeanceId)
    : undefined;
  const mod = seance
    ? ctx
      ? ctx.moduleMap.get(seance.module_id)
      : store.modules.find((m) => m.id === seance.module_id)
    : undefined;

  const normalizedStatut = normalizeStatutForDisplay(item.statut);
  const submittedAt = item.soumis_a ?? item.soumis_le ?? item.created_at ?? null;
  const reviewedAt = item.traite_a ?? item.updated_at ?? null;
  const isPending = normalizedStatut === 'EN_ATTENTE';
  const isAccepted = normalizedStatut === 'ACCEPTE';

  const timeline = [
    {
      step: 'DEPOSE',
      label: 'Justificatif déposé',
      status: 'completed' as const,
      date: submittedAt,
      actor: student?.nom_complet ?? null,
    },
    {
      step: 'REVUE_N1',
      label: 'Validation Chef Dépt (N1)',
      status: isPending
        ? ('current' as const)
        : isAccepted
          ? ('completed' as const)
          : ('rejected' as const),
      date: isPending ? null : reviewedAt,
      actor: null,
    },
    {
      step: 'CLOTURE',
      label: "Mise à jour compteurs d'absence",
      status: isPending ? ('upcoming' as const) : ('completed' as const),
      date: isPending ? null : reviewedAt,
    },
  ];

  // Never expose raw public storage URLs or internal private bucket paths
  const storagePath = (item.fichier_path || item.fichier_url || '').trim();
  const resolvedFileName =
    typeof item.fichier_nom === 'string' && item.fichier_nom.trim().length > 0
      ? item.fichier_nom.trim()
      : storagePath
        ? path.basename(storagePath)
        : null;
  const hasAttachment = Boolean(storagePath);

  const {
    fichier_url: _omittedPublicUrl,
    fichier_path: _omittedStoragePath,
    ...safeFields
  } = item;

  return {
    ...safeFields,
    fichier_nom: resolvedFileName,
    fichier_mime: hasAttachment ? (item.fichier_mime ?? null) : null,
    statut: normalizedStatut,
    seance_id: resolvedSeanceId,
    etudiant_nom: student?.nom_complet ?? null,
    etudiant_matricule: student?.matricule ?? null,
    module_id: mod?.id ?? null,
    module_code: mod?.code ?? null,
    module_nom: mod?.nom ?? mod?.intitule ?? null,
    departement_id: mod?.departement_id ?? student?.departement_id ?? null,
    seance_date: seance?.date_seance ?? null,
    seance_creneau: seance?.creneau_horaire ?? null,
    commentaire_decision: item.commentaire_decision ?? item.commentaire_validation ?? null,
    download_endpoint: hasAttachment ? `/api/justificatifs/${item.id}/download` : null,
    timeline,
  };
}

/**
 * GET /api/justificatifs
 * Lists justifications strictly scoped by RBAC (A3_ATS forbidden per CDC matrix).
 */
router.get('/', authenticateJWT, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = req.user!;
    if (
      user.role === ROLES.A3_ATS ||
      (user.role === ROLES.R2_ADJOINT && !hasActiveDelegation(user.id, 'VIEW_ATTENDANCE_PROGRES'))
    ) {
      return res.status(403).json({
        error: "Accès refusé : le profil ATS n'a pas accès aux justificatifs d'absence",
      });
    }

    const queryStatut =
      typeof req.query.statut === 'string' ? req.query.statut.trim().toUpperCase() : '';
    const queryEtudiantId =
      typeof req.query.etudiant_id === 'string' ? req.query.etudiant_id.trim() : '';

    if (
      user.role === ROLES.A1_ETUDIANT &&
      queryEtudiantId &&
      queryEtudiantId !== user.id
    ) {
      return res.status(403).json({
        error: 'Accès refusé : vous ne pouvez consulter que vos propres justificatifs',
      });
    }

    const [list, ctx, deptsList] = await Promise.all([
      loadJustificatifs(),
      buildEnrichContext(),
      loadDepartements(),
    ]);
    const deptMap = new Map<string, Departement>(deptsList.map((d) => [d.id, d]));

    const enrichedAll = list.map((item) => enrichJustificatif(item, ctx));
    const filtered = enrichedAll.filter((j) => {
      if (user.role === ROLES.A1_ETUDIANT && j.etudiant_id !== user.id) return false;
      if (user.role === ROLES.A2_ENSEIGNANT) {
        const seance = j.seance_id ? ctx.seanceMap.get(j.seance_id) : undefined;
        if (seance && seance.enseignant_id !== user.id) return false;
      }
      if (
        user.role === ROLES.N1_CHEF_DEPT &&
        user.departement_id &&
        j.departement_id &&
        j.departement_id !== user.departement_id
      ) {
        return false;
      }
      if (
        (user.role === ROLES.N2_DOYEN || user.role === ROLES.R2_ADJOINT) &&
        user.faculte_id
      ) {
        const dept = j.departement_id ? deptMap.get(j.departement_id) : undefined;
        if (dept && dept.faculte_id !== user.faculte_id) return false;
      }
      if (queryEtudiantId && j.etudiant_id !== queryEtudiantId) return false;
      if (queryStatut) {
        const target = queryStatut === 'VALIDE' ? 'ACCEPTE' : queryStatut;
        if (j.statut !== target) return false;
      }
      return true;
    });

    return res.json({
      count: filtered.length,
      justificatifs: filtered,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/justificatifs
 * Student (A1) submits a justification document (multipart/form-data or JSON fallback).
 */
router.post(
  '/',
  authenticateJWT,
  requireRole(ROLES.A1_ETUDIANT),
  optionalFileUpload,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = (req.body ?? {}) as {
        motif?: unknown;
        presence_id?: unknown;
        seance_id?: unknown;
      };

      const motif = typeof body.motif === 'string' ? body.motif.trim() : '';
      const presenceId = typeof body.presence_id === 'string' ? body.presence_id.trim() : '';
      const seanceIdInput = typeof body.seance_id === 'string' ? body.seance_id.trim() : '';

      if (!motif) {
        return res.status(400).json({
          error: 'Le motif du justificatif est requis',
        });
      }

      if (!presenceId && !seanceIdInput) {
        return res.status(400).json({
          error: 'presence_id ou seance_id est requis',
        });
      }

      let targetPresence: Presence | null = null;
      let resolvedSeanceId = seanceIdInput;

      if (presenceId) {
        targetPresence = await findPresenceById(presenceId);
        if (!targetPresence) {
          return res.status(404).json({
            error: `Présence '${presenceId}' introuvable`,
          });
        }
        if (targetPresence.etudiant_id !== req.user!.id) {
          return res.status(403).json({
            error: 'Accès refusé : cette présence appartient à un autre étudiant',
          });
        }
        resolvedSeanceId = targetPresence.seance_id;
      } else {
        const [seance, groupesList, presencesList] = await Promise.all([
          findSeanceById(seanceIdInput),
          loadGroupes(),
          loadPresences(),
        ]);
        if (!seance) {
          return res.status(404).json({
            error: `Séance '${seanceIdInput}' introuvable`,
          });
        }

        const studentGroupIds = Array.from(
          new Set<string>([...(req.user!.group_ids ?? []), ...(await getUserGroupIds(req.user!.id))])
        );
        if (!isStudentInSeanceSync(studentGroupIds, seance, groupesList)) {
          return res.status(403).json({
            error: "Accès refusé : vous n'appartenez pas au groupe ou à la section de cette séance",
          });
        }

        const targetOccurrenceId = await resolveTargetOccurrenceId(seanceIdInput);
        const existing =
          presencesList.find(
            (p) =>
              p.seance_id === seanceIdInput &&
              p.etudiant_id === req.user!.id &&
              (targetOccurrenceId ? p.occurrence_id === targetOccurrenceId : !p.occurrence_id)
          ) ??
          presencesList.find(
            (p) => p.seance_id === seanceIdInput && p.etudiant_id === req.user!.id
          );

        targetPresence =
          existing ??
          (await upsertPresenceRecord({
            seance_id: seanceIdInput,
            occurrence_id: targetOccurrenceId,
            etudiant_id: req.user!.id,
            statut: 'ABSENT',
            mode: 'WEB',
            mode_saisie: 'SYSTEME',
            marque_par: req.user!.id,
          }));
      }

      if (targetPresence.statut === 'PRESENT') {
        return res.status(400).json({
          error: 'Impossible de déposer un justificatif pour une séance où vous êtes déjà PRÉSENT',
        });
      }

      const existingJustifs = await loadJustificatifs();
      const duplicate = existingJustifs.find(
        (j) =>
          j.presence_id === targetPresence!.id &&
          j.etudiant_id === req.user!.id &&
          normalizeStatutForDisplay(j.statut) !== 'REFUSE'
      );
      if (duplicate) {
        return res.status(409).json({
          error: 'Un justificatif actif ou déjà accepté existe déjà pour cette absence',
        });
      }

      let storagePath = '';
      let safeName: string | null = null;
      let mimeType: string | null = null;

      if (req.file) {
        const fileId = crypto.randomUUID();
        const rawFileName = req.file.originalname || 'justificatif.pdf';
        safeName = sanitizeFileName(rawFileName);
        storagePath = `justifications/${req.user!.id}/${fileId}-${safeName}`;
        mimeType = req.file.mimetype || 'application/pdf';

        store.privateFiles.set(storagePath, {
          buffer: req.file.buffer,
          mimeType,
          fileName: safeName,
        });

        if (isSupabaseActive() && supabaseAdmin) {
          try {
            await supabaseAdmin.storage
              .from(config.storage.justificationsBucket)
              .upload(storagePath, req.file.buffer, {
                contentType: mimeType,
                upsert: true,
              });
          } catch (err) {
            console.warn('[Justificatifs] Supabase storage upload fallback to memory:', err);
          }
        }
      }

      const nowIso = new Date().toISOString();
      const entry: Justificatif = {
        id: crypto.randomUUID(),
        etudiant_id: req.user!.id,
        presence_id: targetPresence.id,
        seance_id: resolvedSeanceId,
        motif,
        fichier_path: storagePath,
        fichier_nom: safeName,
        fichier_mime: mimeType,
        statut: 'EN_ATTENTE',
        soumis_a: nowIso,
        soumis_le: nowIso,
        traite_par: null,
        traite_a: null,
        commentaire_decision: null,
        commentaire_validation: null,
        created_at: nowIso,
        updated_at: nowIso,
      };

      if (isSupabaseActive() && supabaseAdmin) {
        try {
          const { data, error } = await supabaseAdmin
            .from('justificatifs')
            .insert({
              id: entry.id,
              presence_id: entry.presence_id,
              etudiant_id: entry.etudiant_id,
              motif: entry.motif,
              fichier_path: entry.fichier_path,
              fichier_nom: entry.fichier_nom,
              fichier_mime: entry.fichier_mime,
              statut: entry.statut,
              soumis_a: entry.soumis_a,
            })
            .select('*')
            .single();

          if (!error && data) {
            Object.assign(entry, data);
          }
          invalidateCache('table:justificatifs');
        } catch (err) {
          console.warn('[Justificatifs] Supabase insert fallback to memory:', err);
        }
      }

      store.justificatifs.push(entry);

      await logAudit({
        entiteType: 'JUSTIFICATIF',
        entiteId: entry.id,
        action: 'SUBMIT_JUSTIFICATIF',
        acteurId: req.user!.id,
        details: {
          presence_id: entry.presence_id,
          seance_id: resolvedSeanceId,
          fichier_nom: safeName,
        },
      });

      const chefs = await getChefDeptUsers(req.user!.departement_id);
      for (const chef of chefs) {
        await createNotification({
          destinataire_id: chef.id,
          titre: `Nouveau justificatif déposé — ${req.user!.nom_complet}`,
          message: `${req.user!.nom_complet} a soumis un justificatif d'absence (${motif}).`,
          severite: 'INFO',
          type: 'JUSTIFICATIF',
          lien_action: '/justificatifs',
          metadata: { justificatif_id: entry.id, etudiant_id: req.user!.id },
        });
      }

      const ctx = await buildEnrichContext();
      return res.status(201).json({
        justificatif: enrichJustificatif(entry, ctx),
        receipt: {
          reference: entry.id,
          submittedAt: nowIso,
        },
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * PATCH /api/justificatifs/:id
 * Chef de Département (N1) accepts or refuses a justification (motif required on refusal).
 */
router.patch(
  '/:id',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const body = (req.body ?? {}) as {
        statut?: unknown;
        motif_decision?: unknown;
        commentaire_decision?: unknown;
      };

      const rawStatut = typeof body.statut === 'string' ? body.statut.trim().toUpperCase() : '';
      const normalizedDecision =
        rawStatut === 'VALIDE' || rawStatut === 'ACCEPTE'
          ? 'ACCEPTE'
          : rawStatut === 'REFUSE'
            ? 'REFUSE'
            : null;

      if (!normalizedDecision) {
        return res.status(400).json({
          error: 'statut doit être ACCEPTE ou REFUSE',
        });
      }

      const existing = await findJustificatifById(id);
      if (!existing) {
        return res.status(404).json({
          error: `Justificatif '${id}' introuvable`,
        });
      }

      const rawComment = body.motif_decision ?? body.commentaire_decision;
      let commentaireDecision = typeof rawComment === 'string' ? rawComment.trim() : '';

      if (normalizedDecision === 'REFUSE' && !commentaireDecision) {
        // Allow idempotent re-submission of an already refused justificatif while enforcing motif on initial refusal
        if (normalizeStatutForDisplay(existing.statut) === 'REFUSE') {
          commentaireDecision =
            existing.commentaire_decision ?? existing.commentaire_validation ?? '';
        }
        if (!commentaireDecision) {
          return res.status(400).json({
            error: 'Un motif de refus est obligatoire lors du rejet d’un justificatif',
          });
        }
      }

      const student = await findUserById(existing.etudiant_id);
      if (
        req.user!.departement_id &&
        student?.departement_id &&
        student.departement_id !== req.user!.departement_id
      ) {
        return res.status(403).json({
          error: "Accès refusé : ce justificatif concerne un autre département",
        });
      }

      const nowIso = new Date().toISOString();
      existing.statut = normalizedDecision;
      existing.traite_par = req.user!.id;
      existing.traite_a = nowIso;
      existing.commentaire_decision = commentaireDecision || null;
      existing.commentaire_validation = commentaireDecision || null;
      existing.updated_at = nowIso;

      const memItem = store.justificatifs.find((j) => j.id === id);
      if (memItem && memItem !== existing) {
        Object.assign(memItem, existing);
      }

      if (isSupabaseActive() && supabaseAdmin) {
        try {
          await supabaseAdmin
            .from('justificatifs')
            .update({
              statut: normalizedDecision,
              traite_par: req.user!.id,
              traite_a: nowIso,
              commentaire_decision: commentaireDecision || null,
            })
            .eq('id', id);
          invalidateCache('table:justificatifs');
        } catch (err) {
          console.warn('[Justificatifs] Supabase update fallback to memory:', err);
        }
      }

      let linkedSeanceId = existing.seance_id ?? null;
      let linkedPresenceRef: Presence | null = null;
      if (existing.presence_id) {
        const linkedPresence = await findPresenceById(existing.presence_id);
        if (linkedPresence) {
          linkedPresenceRef = linkedPresence;
          linkedSeanceId = linkedSeanceId ?? linkedPresence.seance_id;
          if (normalizedDecision === 'ACCEPTE') {
            linkedPresence.statut = 'JUSTIFIE';
            linkedPresence.updated_at = nowIso;

            const memPresence = store.presences.find((p) => p.id === linkedPresence.id);
            if (memPresence && memPresence !== linkedPresence) {
              memPresence.statut = 'JUSTIFIE';
              memPresence.updated_at = nowIso;
            }

            if (isSupabaseActive() && supabaseAdmin) {
              try {
                await supabaseAdmin
                  .from('presences')
                  .update({ statut: 'JUSTIFIE' })
                  .eq('id', linkedPresence.id);
                invalidateCache('table:presences');
              } catch (err) {
                console.warn('[Justificatifs] Supabase presence JUSTIFIE fallback:', err);
              }
            }
          }
        }
      }

      let absenceStats: AbsenceStats | null = null;
      let linkedSeanceRef: Seance | null = null;
      if (linkedSeanceId) {
        const seance = await findSeanceById(linkedSeanceId);
        if (seance) {
          linkedSeanceRef = seance;
          absenceStats = await recalculateModuleAbsenceAndAlert(
            existing.etudiant_id,
            seance.module_id
          );
          if (normalizedDecision === 'ACCEPTE' && !absenceStats.seuilDepasse) {
            await logAudit({
              entiteType: 'PRESENCE',
              entiteId: `${existing.etudiant_id}:${seance.module_id}`,
              action: 'CLEAR_SEUIL_ALERT',
              acteurId: req.user!.id,
              details: {
                etudiant_id: existing.etudiant_id,
                module_id: seance.module_id,
                justificatif_id: existing.id,
                counted_absences: absenceStats.countedAbsencesCount,
                seuil: absenceStats.seuilDepartement,
              },
            });
          }
        }
      }

      let progresSync: ProgresSyncResult | null = null;
      if (normalizedDecision === 'REFUSE' && linkedPresenceRef) {
        const mod = linkedSeanceRef
          ? store.modules.find((m) => m.id === linkedSeanceRef.module_id)
          : undefined;
        progresSync = await syncFinalAbsenceCase({
          presenceId: linkedPresenceRef.id,
          statut: linkedPresenceRef.statut,
          source: 'M2_JUSTIFICATIF_REFUSE',
          etudiantId: existing.etudiant_id,
          etudiantMatricule: student?.matricule ?? null,
          etudiantNom: student?.nom_complet ?? null,
          moduleId: linkedSeanceRef?.module_id ?? '',
          moduleCode: mod?.code ?? null,
          seanceId: linkedSeanceRef?.id ?? linkedPresenceRef.seance_id,
          dateSeance: linkedSeanceRef?.date_seance ?? null,
          creneauHoraire: linkedSeanceRef?.creneau_horaire ?? null,
          motifDecision: commentaireDecision || existing.motif,
        });
      }

      if (student) {
        await createNotification({
          destinataire_id: student.id,
          titre:
            normalizedDecision === 'ACCEPTE'
              ? 'Justificatif accepté'
              : 'Justificatif refusé',
          message:
            normalizedDecision === 'ACCEPTE'
              ? `Votre justificatif ("${existing.motif}") a été validé par le Chef de Département.`
              : `Votre justificatif ("${existing.motif}") a été refusé${commentaireDecision ? ` : ${commentaireDecision}` : '.'}`,
          severite: normalizedDecision === 'ACCEPTE' ? 'INFO' : 'WARNING',
          type: 'JUSTIFICATIF',
          lien_action: '/justificatifs',
          metadata: { justificatif_id: existing.id, statut: normalizedDecision },
        });
      }

      await logAudit({
        entiteType: 'JUSTIFICATIF',
        entiteId: existing.id,
        action: 'REVIEW_JUSTIFICATIF',
        acteurId: req.user!.id,
        details: {
          statut: normalizedDecision,
          etudiant_id: existing.etudiant_id,
          commentaire_decision: commentaireDecision || null,
          absent_count: absenceStats?.absentCount ?? null,
          total_absences_count: absenceStats?.totalAbsencesCount ?? null,
        },
      });

      const ctx = await buildEnrichContext();
      return res.status(200).json({
        justificatif: enrichJustificatif(existing, ctx),
        absenceStats,
        progresSync,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /api/justificatifs/:id/download
 * Issues a time-limited (60s) signed download URL for private justification documents.
 */
router.get(
  '/:id/download',
  authenticateJWT,
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      if (req.user!.role === ROLES.A3_ATS) {
        return res.status(403).json({
          error: "Accès refusé : le profil ATS n'a pas accès aux pièces justificatives",
        });
      }

      const { id } = req.params;
      const justificatif = await findJustificatifById(id);
      if (!justificatif) {
        return res.status(404).json({
          error: `Justificatif '${id}' introuvable`,
        });
      }

      if (req.user!.role === ROLES.A1_ETUDIANT && justificatif.etudiant_id !== req.user!.id) {
        return res.status(403).json({
          error: 'Accès refusé : vous ne pouvez télécharger que vos propres justificatifs',
        });
      }

      const storagePath = (justificatif.fichier_path || justificatif.fichier_url || '').trim();
      if (!storagePath) {
        return res.status(404).json({
          error: 'Aucun fichier associé à ce justificatif',
        });
      }

      const ttl = config.storage.signedUrlTtlSeconds;

      if (isSupabaseActive() && supabaseAdmin) {
        try {
          const { data, error } = await supabaseAdmin.storage
            .from(config.storage.justificationsBucket)
            .createSignedUrl(storagePath, ttl);

          if (!error && data?.signedUrl) {
            return res.json({
              signedUrl: data.signedUrl,
              expiresInSeconds: ttl,
              fileName: justificatif.fichier_nom ?? 'justificatif.pdf',
            });
          }
        } catch (err) {
          console.warn('[Justificatifs] Supabase signedUrl fallback to local HMAC:', err);
        }
      }

      const exp = Math.floor(Date.now() / 1000) + ttl;
      const sig = computeSignedDownloadSignature(justificatif.id, exp);
      const signedUrl = `/api/justificatifs/${justificatif.id}/signed?token=${sig}&exp=${exp}`;

      return res.json({
        signedUrl,
        expiresInSeconds: ttl,
        fileName: justificatif.fichier_nom ?? 'justificatif.pdf',
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /api/justificatifs/:id/signed
 * Validates the 60s HMAC signature and streams the private justification file.
 */
router.get(
  '/:id/signed',
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
      const expRaw = typeof req.query.exp === 'string' ? req.query.exp.trim() : '';
      const exp = Number.parseInt(expRaw, 10);

      if (!token || !Number.isFinite(exp)) {
        return res.status(403).json({
          error: 'Lien signé invalide ou malformé',
        });
      }

      if (Math.floor(Date.now() / 1000) > exp) {
        return res.status(403).json({
          error: 'Lien de téléchargement expiré (validité 60s dépassée)',
        });
      }

      const expectedSig = computeSignedDownloadSignature(id, exp);
      if (!safeEqualStrings(token, expectedSig)) {
        return res.status(403).json({
          error: 'Signature de téléchargement invalide',
        });
      }

      const justificatif = await findJustificatifById(id);
      if (!justificatif) {
        return res.status(404).json({
          error: `Justificatif '${id}' introuvable`,
        });
      }

      const storagePath = (justificatif.fichier_path || justificatif.fichier_url || '').trim();
      if (!storagePath) {
        return res.status(404).json({
          error: 'Fichier introuvable',
        });
      }

      let privateFile = store.privateFiles.get(storagePath);
      if (!privateFile && isSupabaseActive() && supabaseAdmin) {
        try {
          const { data, error } = await supabaseAdmin.storage
            .from(config.storage.justificationsBucket)
            .download(storagePath);
          if (!error && data) {
            const arrayBuf = await data.arrayBuffer();
            privateFile = {
              buffer: Buffer.from(arrayBuf),
              mimeType: justificatif.fichier_mime ?? data.type ?? 'application/pdf',
              fileName: justificatif.fichier_nom ?? path.basename(storagePath),
            };
          }
        } catch (err) {
          console.warn('[Justificatifs] Supabase storage download fallback failed:', err);
        }
      }

      if (!privateFile) {
        return res.status(404).json({
          error: 'Fichier privé introuvable dans le stockage',
        });
      }

      res.setHeader('Content-Type', privateFile.mimeType);
      res.setHeader(
        'Content-Disposition',
        `inline; filename="${sanitizeFileName(privateFile.fileName)}"`
      );
      return res.status(200).send(privateFile.buffer);
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
