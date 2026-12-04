import crypto from 'node:crypto';
import PDFDocument from 'pdfkit';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { supabaseAdmin } from '../../config/supabase.js';
import store, {
  ROLES,
  findUserById,
  getChefDeptUsers,
  getStudentModuleIds,
  getUserGroupIds,
  isSupabaseActive,
} from '../data/store.js';
import { authenticateJWT, requireRole } from '../middleware/auth.middleware.js';
import { logAudit } from '../services/audit.service.js';
import { verifyRotatingToken } from '../services/qr.service.js';
import {
  isSeancePublished,
  isStudentInSeanceSync,
} from '../services/timetable-scope.service.js';
import type {
  Groupe,
  Module,
  Notification,
  Presence,
  Seance,
  SeanceOccurrence,
  SessionQR,
} from '../types/domain.js';

const router = Router();

export interface AbsenceStats {
  module_id: string;
  module_code: string;
  module_nom: string;
  totalSeances: number;
  absentCount: number;
  presentCount: number;
  justifiedCount: number;
  ratePct: number;
  thresholdPct: number;
  thresholdExceeded: boolean;
}

const VALID_PRESENCE_STATUTS = new Set<Presence['statut']>([
  'PRESENT',
  'ABSENT',
  'JUSTIFIE',
]);

export async function loadModules(): Promise<Module[]> {
  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin.from('modules').select('*');
      if (!error && Array.isArray(data) && data.length > 0) {
        return data as Module[];
      }
    } catch (err) {
      console.warn('[Presences] Supabase loadModules fallback to memory:', err);
    }
  }
  return store.modules;
}

export async function loadSeances(): Promise<Seance[]> {
  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin.from('seances').select('*');
      if (!error && Array.isArray(data) && data.length > 0) {
        return data as Seance[];
      }
    } catch (err) {
      console.warn('[Presences] Supabase loadSeances fallback to memory:', err);
    }
  }
  return store.seances;
}

export async function loadPresences(): Promise<Presence[]> {
  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin.from('presences').select('*');
      if (!error && Array.isArray(data)) {
        return data as Presence[];
      }
    } catch (err) {
      console.warn('[Presences] Supabase loadPresences fallback to memory:', err);
    }
  }
  return store.presences;
}

async function loadGroupes(): Promise<Groupe[]> {
  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin.from('groupes').select('*');
      if (!error && Array.isArray(data) && data.length > 0) {
        return data as Groupe[];
      }
    } catch (err) {
      console.warn('[Presences] Supabase loadGroupes fallback to memory:', err);
    }
  }
  return store.groupes;
}

async function loadOccurrences(): Promise<SeanceOccurrence[]> {
  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin.from('seance_occurrences').select('*');
      if (!error && Array.isArray(data)) {
        return data as SeanceOccurrence[];
      }
    } catch (err) {
      console.warn('[Presences] Supabase loadOccurrences fallback to memory:', err);
    }
  }
  return store.seance_occurrences;
}

async function findSeance(seanceId: string): Promise<Seance | null> {
  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin
        .from('seances')
        .select('*')
        .eq('id', seanceId)
        .maybeSingle();
      if (!error && data) {
        return data as Seance;
      }
    } catch (err) {
      console.warn('[Presences] Supabase findSeance fallback to memory:', err);
    }
  }
  return store.seances.find((s) => s.id === seanceId) ?? null;
}

async function findActiveSessionQR(seanceId: string): Promise<SessionQR | null> {
  const nowMs = Date.now();

  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin
        .from('sessions_qr')
        .select('*')
        .eq('seance_id', seanceId)
        .eq('active', true)
        .order('demarre_a', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!error && data) {
        const session = data as SessionQR;
        if (new Date(session.expire_a).getTime() > nowMs) {
          return session;
        }
      }
    } catch (err) {
      console.warn('[Presences] Supabase findActiveSessionQR fallback to memory:', err);
    }
  }

  const candidates = store.sessions_qr
    .filter((s) => s.seance_id === seanceId && s.active && new Date(s.expire_a).getTime() > nowMs)
    .sort((a, b) => new Date(b.demarre_a).getTime() - new Date(a.demarre_a).getTime());

  return candidates[0] ?? null;
}

export async function upsertPresenceRecord(params: {
  seance_id: string;
  etudiant_id: string;
  statut: Presence['statut'];
  mode: 'WEB' | 'QR_CODE';
  mode_saisie: string;
  session_qr_id?: string | null;
  marque_par?: string | null;
  remarque?: string | null;
}): Promise<Presence> {
  const nowIso = new Date().toISOString();
  const existingMem = store.presences.find(
    (p) => p.seance_id === params.seance_id && p.etudiant_id === params.etudiant_id
  );

  const record: Presence = {
    id: existingMem?.id ?? crypto.randomUUID(),
    seance_id: params.seance_id,
    etudiant_id: params.etudiant_id,
    statut: params.statut,
    mode: params.mode,
    mode_saisie: params.mode_saisie,
    session_qr_id: params.session_qr_id ?? null,
    horodatage: nowIso,
    marque_par: params.marque_par ?? null,
    remarque: params.remarque ?? null,
    created_at: existingMem?.created_at ?? nowIso,
    updated_at: nowIso,
  };

  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data: existingSupa } = await supabaseAdmin
        .from('presences')
        .select('id')
        .eq('seance_id', params.seance_id)
        .eq('etudiant_id', params.etudiant_id)
        .maybeSingle();

      if (existingSupa && (existingSupa as { id: string }).id) {
        record.id = (existingSupa as { id: string }).id;
        const { data, error } = await supabaseAdmin
          .from('presences')
          .update({
            statut: record.statut,
            mode: record.mode,
            session_qr_id: record.session_qr_id,
            horodatage: record.horodatage,
            marque_par: record.marque_par,
            remarque: record.remarque,
          })
          .eq('id', record.id)
          .select('*')
          .single();

        if (!error && data) {
          Object.assign(record, data);
        }
      } else {
        const { data, error } = await supabaseAdmin
          .from('presences')
          .insert({
            id: record.id,
            seance_id: record.seance_id,
            etudiant_id: record.etudiant_id,
            statut: record.statut,
            mode: record.mode,
            session_qr_id: record.session_qr_id,
            horodatage: record.horodatage,
            marque_par: record.marque_par,
            remarque: record.remarque,
          })
          .select('*')
          .single();

        if (!error && data) {
          Object.assign(record, data);
        }
      }
    } catch (err) {
      console.warn('[Presences] Supabase upsertPresenceRecord fallback to memory:', err);
    }
  }

  if (existingMem) {
    Object.assign(existingMem, record);
    return existingMem;
  }

  store.presences.push(record);
  return record;
}

export async function createNotification(params: {
  destinataire_id: string;
  titre: string;
  message: string;
  severite: 'INFO' | 'WARNING' | 'URGENT';
  type?: string;
  lien_action?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<Notification> {
  const nowIso = new Date().toISOString();
  const entry: Notification = {
    id: crypto.randomUUID(),
    destinataire_id: params.destinataire_id,
    titre: params.titre,
    message: params.message,
    type: params.type ?? 'SYSTEME',
    severite: params.severite,
    lu: false,
    lue: false,
    lien_action: params.lien_action ?? null,
    metadata: params.metadata ?? {},
    lue_a: null,
    created_at: nowIso,
  };

  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin
        .from('notifications')
        .insert({
          id: entry.id,
          destinataire_id: entry.destinataire_id,
          titre: entry.titre,
          message: entry.message,
          severite: entry.severite,
          lue: false,
          lien_action: entry.lien_action,
          metadata: entry.metadata,
        })
        .select('*')
        .single();

      if (!error && data) {
        Object.assign(entry, data);
      }
    } catch (err) {
      console.warn('[Notifications] Supabase insert fallback to memory:', err);
    }
  }

  store.notifications.push(entry);
  return entry;
}

/**
 * Computes absence statistics for a student in a specific module.
 */
export async function computeModuleAbsenceStats(
  etudiantId: string,
  moduleId: string
): Promise<AbsenceStats> {
  const [modulesList, seancesList, presencesList, groupIds, groupesList, occurrencesList] =
    await Promise.all([
      loadModules(),
      loadSeances(),
      loadPresences(),
      getUserGroupIds(etudiantId),
      loadGroupes(),
      loadOccurrences(),
    ]);

  const mod = modulesList.find((m) => m.id === moduleId);
  const moduleCode = mod?.code ?? 'MODULE';
  const moduleNom = mod?.nom ?? mod?.intitule ?? moduleCode;
  const thresholdPct = mod?.seuil_absence_pct ?? 20;

  const allModuleSeances = seancesList.filter(
    (s) => s.module_id === moduleId && isSeancePublished(s)
  );
  const scopedSeances =
    groupIds.length > 0
      ? allModuleSeances.filter((s) => isStudentInSeanceSync(groupIds, s, groupesList))
      : allModuleSeances;

  const moduleSeances = scopedSeances.length > 0 ? scopedSeances : allModuleSeances;
  const scopedSeanceIds = new Set(moduleSeances.map((s) => s.id));
  const allModuleSeanceIds = new Set(allModuleSeances.map((s) => s.id));

  const studentModulePresences = presencesList.filter(
    (p) => p.etudiant_id === etudiantId && allModuleSeanceIds.has(p.seance_id)
  );

  const absentCount = studentModulePresences.filter((p) => p.statut === 'ABSENT').length;
  const presentCount = studentModulePresences.filter((p) => p.statut === 'PRESENT').length;
  const justifiedCount = studentModulePresences.filter((p) => p.statut === 'JUSTIFIE').length;

  const todayIso = new Date().toISOString().slice(0, 10);
  const elapsedOccurrences = occurrencesList.filter(
    (o) =>
      scopedSeanceIds.has(o.seance_id) &&
      o.statut !== 'ANNULEE' &&
      o.date_seance <= todayIso
  );

  const totalSeances = Math.max(
    elapsedOccurrences.length,
    moduleSeances.length,
    studentModulePresences.length,
    1
  );
  const ratePct = Number(((absentCount / totalSeances) * 100).toFixed(2));
  const thresholdExceeded = ratePct > thresholdPct;

  return {
    module_id: moduleId,
    module_code: moduleCode,
    module_nom: moduleNom,
    totalSeances,
    absentCount,
    presentCount,
    justifiedCount,
    ratePct,
    thresholdPct,
    thresholdExceeded,
  };
}

/**
 * Recalculates module absence rate for a student and creates URGENT alerts for both
 * the student and department N1 Chef(s) when the module threshold is exceeded.
 */
export async function recalculateModuleAbsenceAndAlert(
  etudiantId: string,
  moduleId: string
): Promise<AbsenceStats> {
  const stats = await computeModuleAbsenceStats(etudiantId, moduleId);

  if (!stats.thresholdExceeded) {
    return stats;
  }

  const [modulesList, student] = await Promise.all([loadModules(), findUserById(etudiantId)]);
  const mod = modulesList.find((m) => m.id === moduleId);
  const studentName = student?.nom_complet ?? 'Étudiant';
  const chefUsers = await getChefDeptUsers(mod?.departement_id ?? student?.departement_id ?? null);

  const hasDuplicateUnreadAlert = (destinataireId: string): boolean =>
    store.notifications.some(
      (n) =>
        n.destinataire_id === destinataireId &&
        n.severite === 'URGENT' &&
        !n.lu &&
        !n.lue &&
        n.metadata?.etudiant_id === etudiantId &&
        n.metadata?.module_id === moduleId &&
        n.metadata?.rate_pct === stats.ratePct
    );

  if (!hasDuplicateUnreadAlert(etudiantId)) {
    await createNotification({
      destinataire_id: etudiantId,
      titre: `Alerte rouge : seuil d'absence dépassé (${stats.module_code})`,
      message: `Votre taux d'absence non justifiée en ${stats.module_code} (${stats.module_nom}) atteint ${stats.ratePct}% (${stats.absentCount}/${stats.totalSeances} séances), dépassant le seuil de ${stats.thresholdPct}%.`,
      severite: 'URGENT',
      type: 'SEUIL_ABSENCE',
      lien_action: '/presences',
      metadata: {
        etudiant_id: etudiantId,
        module_id: moduleId,
        rate_pct: stats.ratePct,
        threshold_pct: stats.thresholdPct,
      },
    });
  }

  for (const chef of chefUsers) {
    if (!hasDuplicateUnreadAlert(chef.id)) {
      await createNotification({
        destinataire_id: chef.id,
        titre: `Seuil d'exclusion atteint — ${studentName} (${stats.module_code})`,
        message: `${studentName} (${student?.matricule ?? etudiantId}) a atteint ${stats.ratePct}% d'absences non justifiées en ${stats.module_code} (seuil : ${stats.thresholdPct}%).`,
        severite: 'URGENT',
        type: 'SEUIL_ABSENCE',
        lien_action: '/exclusions',
        metadata: {
          etudiant_id: etudiantId,
          module_id: moduleId,
          rate_pct: stats.ratePct,
          threshold_pct: stats.thresholdPct,
        },
      });
    }
  }

  return stats;
}

/**
 * GET /api/presences
 * Lists presences with seance/module/student enrichment and per-module stats.
 * Students (A1) can only view their own presences.
 * A3 (scolarité/logistique) has no access to the presences module (CDC v6).
 */
router.get(
  '/',
  authenticateJWT,
  requireRole(
    ROLES.A1_ETUDIANT,
    ROLES.A2_ENSEIGNANT,
    ROLES.N1_CHEF_DEPT,
    ROLES.N2_DOYEN,
    ROLES.N3_RECTORAT
  ),
  async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = req.user!;
    const querySeanceId = typeof req.query.seance_id === 'string' ? req.query.seance_id.trim() : '';
    const queryEtudiantId =
      typeof req.query.etudiant_id === 'string' ? req.query.etudiant_id.trim() : '';
    const queryModuleId = typeof req.query.module_id === 'string' ? req.query.module_id.trim() : '';

    if (
      user.role === ROLES.A1_ETUDIANT &&
      queryEtudiantId &&
      queryEtudiantId !== user.id
    ) {
      return res.status(403).json({
        error: 'Accès refusé : vous ne pouvez consulter que vos propres présences',
      });
    }

    const scopedEtudiantId =
      user.role === ROLES.A1_ETUDIANT ? user.id : queryEtudiantId || null;

    const [presencesList, seancesList, modulesList] = await Promise.all([
      loadPresences(),
      loadSeances(),
      loadModules(),
    ]);

    const seanceMap = new Map(seancesList.map((s) => [s.id, s]));
    const moduleMap = new Map(modulesList.map((m) => [m.id, m]));
    const groupMap = new Map(store.groupes.map((g) => [g.id, g]));
    const userMap = new Map(store.utilisateurs.map((u) => [u.id, u]));

    const filtered = presencesList.filter((p) => {
      if (scopedEtudiantId && p.etudiant_id !== scopedEtudiantId) return false;
      if (querySeanceId && p.seance_id !== querySeanceId) return false;
      if (queryModuleId) {
        const seance = seanceMap.get(p.seance_id);
        if (!seance || seance.module_id !== queryModuleId) return false;
      }
      return true;
    });

    const enriched = filtered.map((p) => {
      const seance = seanceMap.get(p.seance_id);
      const mod = seance ? moduleMap.get(seance.module_id) : undefined;
      const groupe = seance?.groupe_id ? groupMap.get(seance.groupe_id) : undefined;
      const sec = seance ? store.sections.find((s) => s.id === seance.section_id) : undefined;
      const student = userMap.get(p.etudiant_id);

      return {
        ...p,
        etudiant_nom: student?.nom_complet ?? null,
        etudiant_matricule: student?.matricule ?? null,
        seance_date: seance?.date_seance ?? null,
        creneau_horaire: seance?.creneau_horaire ?? null,
        salle_code: seance?.salle_code ?? null,
        seance_type: seance?.type ?? null,
        section_id: seance?.section_id ?? null,
        section_code: sec?.code ?? null,
        groupe_id: seance?.groupe_id ?? null,
        groupe_code: groupe?.code ?? sec?.code ?? null,
        module_id: mod?.id ?? seance?.module_id ?? null,
        module_code: mod?.code ?? null,
        module_nom: mod?.nom ?? mod?.intitule ?? null,
      };
    });

    let statsByModule: AbsenceStats[] = [];
    if (scopedEtudiantId) {
      const enrolledModuleIds = await getStudentModuleIds(scopedEtudiantId);
      const presenceModuleIds = enriched
        .map((p) => p.module_id)
        .filter((id): id is string => Boolean(id));
      const allModuleIds = Array.from(new Set([...enrolledModuleIds, ...presenceModuleIds]));
      statsByModule = await Promise.all(
        allModuleIds.map((modId) => computeModuleAbsenceStats(scopedEtudiantId, modId))
      );
    }

    return res.json({
      count: enriched.length,
      presences: enriched,
      statsByModule,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/presences/scan
 * Student scans a rotating HMAC QR code to mark themselves PRESENT.
 * Enforces group membership and 20s + 5s grace window verification.
 */
router.post(
  '/scan',
  authenticateJWT,
  requireRole(ROLES.A1_ETUDIANT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = (req.body ?? {}) as {
        seanceId?: unknown;
        seance_id?: unknown;
        token?: unknown;
      };
      const rawSeanceId = body.seanceId ?? body.seance_id;
      const seanceId = typeof rawSeanceId === 'string' ? rawSeanceId.trim() : '';
      const token = typeof body.token === 'string' ? body.token.trim() : '';

      if (!seanceId || !token) {
        return res.status(400).json({
          error: 'seanceId et token sont requis',
        });
      }

      const seance = await findSeance(seanceId);
      if (!seance) {
        return res.status(404).json({
          error: `Séance '${seanceId}' introuvable`,
        });
      }

      if (!isSeancePublished(seance)) {
        return res.status(403).json({
          error:
            seance.statut === 'ANNULEE'
              ? 'Séance annulée : prise de présence impossible'
              : 'Séance en brouillon : prise de présence impossible avant publication',
        });
      }

      const [fetchedGroupIds, groupesList] = await Promise.all([
        getUserGroupIds(req.user!.id),
        loadGroupes(),
      ]);
      const studentGroupIds = Array.from(
        new Set<string>([...(req.user!.group_ids ?? []), ...fetchedGroupIds])
      );

      if (!isStudentInSeanceSync(studentGroupIds, seance, groupesList)) {
        return res.status(403).json({
          error: "Accès refusé : vous n'appartenez pas au groupe ou à la section de cette séance",
        });
      }

      const activeSession = await findActiveSessionQR(seanceId);
      if (!activeSession || seance.qr_actif === false) {
        return res.status(403).json({
          error: 'Session QR inactive ou expirée pour cette séance',
        });
      }

      const verification = verifyRotatingToken(token, seanceId, activeSession.nonce_secret);
      if (!verification.valid) {
        return res.status(403).json({
          error: verification.reason || 'QR Code invalide ou expiré',
        });
      }

      const presence = await upsertPresenceRecord({
        seance_id: seanceId,
        etudiant_id: req.user!.id,
        statut: 'PRESENT',
        mode: 'QR_CODE',
        mode_saisie: 'QR_DYNAMIQUE',
        session_qr_id: activeSession.id,
        marque_par: req.user!.id,
      });

      await logAudit({
        entiteType: 'PRESENCE',
        entiteId: presence.id,
        action: 'QR_SCAN_PRESENT',
        acteurId: req.user!.id,
        details: {
          seance_id: seanceId,
          session_qr_id: activeSession.id,
        },
      });

      return res.status(200).json({
        presence,
        status: 'PRESENT',
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/presences/manual
 * Manual attendance marking by Teacher (A2) or Chef de Département (N1).
 * Recalculates module absence rate and sends URGENT notifications on threshold breach.
 */
router.post(
  '/manual',
  authenticateJWT,
  requireRole(ROLES.A2_ENSEIGNANT, ROLES.N1_CHEF_DEPT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = (req.body ?? {}) as {
        seance_id?: unknown;
        etudiant_id?: unknown;
        statut?: unknown;
        remarque?: unknown;
      };

      const seanceId = typeof body.seance_id === 'string' ? body.seance_id.trim() : '';
      const etudiantId = typeof body.etudiant_id === 'string' ? body.etudiant_id.trim() : '';
      const statut = typeof body.statut === 'string' ? body.statut.trim().toUpperCase() : '';
      const remarque = typeof body.remarque === 'string' ? body.remarque.trim() : null;

      if (!seanceId || !etudiantId || !VALID_PRESENCE_STATUTS.has(statut as Presence['statut'])) {
        return res.status(400).json({
          error: 'seance_id, etudiant_id et statut (PRESENT | ABSENT | JUSTIFIE) sont requis',
        });
      }

      const [seance, student] = await Promise.all([
        findSeance(seanceId),
        findUserById(etudiantId),
      ]);

      if (!seance) {
        return res.status(404).json({
          error: `Séance '${seanceId}' introuvable`,
        });
      }

      if (!isSeancePublished(seance)) {
        return res.status(403).json({
          error:
            seance.statut === 'ANNULEE'
              ? 'Séance annulée : prise de présence impossible'
              : 'Séance en brouillon : prise de présence impossible avant publication',
        });
      }

      if (!student) {
        return res.status(404).json({
          error: `Étudiant '${etudiantId}' introuvable`,
        });
      }

      if (req.user!.role === ROLES.A2_ENSEIGNANT && seance.enseignant_id !== req.user!.id) {
        return res.status(403).json({
          error: "Accès refusé : vous n'êtes pas l'enseignant affecté à cette séance",
        });
      }

      const [targetStudentGroups, groupesList] = await Promise.all([
        getUserGroupIds(etudiantId),
        loadGroupes(),
      ]);
      if (!isStudentInSeanceSync(targetStudentGroups, seance, groupesList)) {
        return res.status(400).json({
          error: "L'étudiant n'est pas inscrit dans le groupe ou la section de cette séance",
        });
      }

      const presence = await upsertPresenceRecord({
        seance_id: seanceId,
        etudiant_id: etudiantId,
        statut: statut as Presence['statut'],
        mode: 'WEB',
        mode_saisie: 'APPEL_ENSEIGNANT',
        marque_par: req.user!.id,
        remarque,
      });

      const absenceStats = await recalculateModuleAbsenceAndAlert(
        etudiantId,
        seance.module_id
      );

      await logAudit({
        entiteType: 'PRESENCE',
        entiteId: presence.id,
        action: 'MANUAL_PRESENCE',
        acteurId: req.user!.id,
        details: {
          seance_id: seanceId,
          etudiant_id: etudiantId,
          statut: presence.statut,
          rate_pct: absenceStats.ratePct,
          threshold_exceeded: absenceStats.thresholdExceeded,
        },
      });

      return res.status(200).json({
        presence,
        absenceStats,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /api/presences/report?groupe_id=...&format=csv|pdf
 * P-06: Group attendance report for deliberation jury (N1/N2/N3).
 */
router.get(
  '/report',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN, ROLES.N3_RECTORAT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const groupeId =
        typeof req.query.groupe_id === 'string' ? req.query.groupe_id.trim() : '';
      const format =
        typeof req.query.format === 'string' && req.query.format.trim().toLowerCase() === 'pdf'
          ? 'pdf'
          : 'csv';

      if (!groupeId) {
        return res.status(400).json({ error: 'groupe_id est requis' });
      }

      const groupesList = await loadGroupes();
      const groupe = groupesList.find((g) => g.id === groupeId);
      if (!groupe) {
        return res.status(404).json({ error: `Groupe '${groupeId}' introuvable` });
      }

      const studentIds = Array.from(
        new Set(
          store.etudiant_groupes
            .filter((eg) => eg.groupe_id === groupeId)
            .map((eg) => eg.etudiant_id)
        )
      );

      const students = studentIds
        .map((id) => store.utilisateurs.find((u) => u.id === id))
        .filter((u): u is NonNullable<typeof u> => Boolean(u))
        .sort((a, b) => a.nom_complet.localeCompare(b.nom_complet));

      const modulesList = await loadModules();
      const deptModules = modulesList.filter(
        (m) => m.departement_id === groupe.departement_id
      );
      const targetModules = deptModules.length > 0 ? deptModules : modulesList.slice(0, 4);

      const rows: Array<{
        matricule: string;
        nom_complet: string;
        module_code: string;
        presences: number;
        absences: number;
        justifiees: number;
        total_seances: number;
        taux_absence_pct: number;
        statut: string;
      }> = [];

      for (const st of students) {
        for (const mod of targetModules) {
          const stats = await computeModuleAbsenceStats(st.id, mod.id);
          rows.push({
            matricule: st.matricule ?? st.id,
            nom_complet: st.nom_complet,
            module_code: stats.module_code,
            presences: stats.presentCount,
            absences: stats.absentCount,
            justifiees: stats.justifiedCount,
            total_seances: stats.totalSeances,
            taux_absence_pct: stats.ratePct,
            statut: stats.thresholdExceeded ? 'SEUIL_DEPASSE' : 'CONFORME',
          });
        }
      }

      const safeCode = groupe.code.replace(/[^a-zA-Z0-9_-]/g, '_');

      if (format === 'csv') {
        const header =
          'Matricule,Etudiant,Module,Presences,Absences_Non_Justifiees,Absences_Justifiees,Total_Seances,Taux_Absence_Pct,Statut';
        const csvLines = rows.map((r) =>
          [
            `"${r.matricule}"`,
            `"${r.nom_complet.replace(/"/g, '""')}"`,
            `"${r.module_code}"`,
            r.presences,
            r.absences,
            r.justifiees,
            r.total_seances,
            r.taux_absence_pct,
            `"${r.statut}"`,
          ].join(',')
        );
        const csvContent = `\uFEFF${header}\n${csvLines.join('\n')}\n`;
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="rapport-assiduite-${safeCode}.csv"`
        );
        return res.status(200).send(csvContent);
      }

      const pdfBuffer = await new Promise<Buffer>((resolve, reject) => {
        const doc = new PDFDocument({ size: 'A4', margin: 40 });
        const chunks: Buffer[] = [];
        doc.on('data', (chunk: Buffer) => chunks.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);

        doc.fontSize(15).text('UBMA - Rapport d\'Assiduite (Jury de Deliberation)', {
          align: 'center',
        });
        doc.moveDown(0.4);
        doc
          .fontSize(10)
          .text(`Groupe : ${groupe.code} (${groupe.nom})  |  Date : ${new Date().toISOString().slice(0, 10)}`, {
            align: 'center',
          });
        doc.moveDown(1);

        if (rows.length === 0) {
          doc.fontSize(11).text('Aucun etudiant inscrit dans ce groupe.');
        } else {
          for (const r of rows) {
            doc
              .fontSize(9)
              .text(
                `${r.matricule} | ${r.nom_complet} | ${r.module_code} | Pres: ${r.presences} | Abs: ${r.absences} | Just: ${r.justifiees} | Taux: ${r.taux_absence_pct}% | ${r.statut}`
              );
          }
        }

        doc.end();
      });

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="rapport-assiduite-${safeCode}.pdf"`
      );
      return res.status(200).send(pdfBuffer);
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
