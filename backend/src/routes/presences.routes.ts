import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import config from '../../config/index.js';
import { supabaseAdmin } from '../../config/supabase.js';
import store, {
  ROLES,
  findUserById,
  getChefDeptUsers,
  getStudentModuleIds,
  getUserGroupIds,
  isSupabaseActive,
} from '../data/store.js';
import {
  authenticateJWT,
  requireRole,
  requireRoleOrDelegated,
} from '../middleware/auth.middleware.js';
import { hasActiveDelegation } from '../services/delegation.service.js';
import { generateGroupAttendanceReportPdf } from '../services/attendance-pdf.service.js';
import { CACHE_TTL, cachedQuery, invalidateCache } from '../services/data-cache.service.js';
import {
  loadCachedDepartements,
  loadCachedGroupes,
  loadCachedModules,
  loadCachedOccurrences,
  loadCachedSeances,
  loadCachedSections,
  loadCachedUtilisateurs,
} from '../services/timetable-data.service.js';
import { logAudit } from '../services/audit.service.js';
import {
  hydrateDecisionRow,
  persistDecisionToSupabase,
} from '../services/exclusion-persistence.service.js';
import {
  clearGraceSecrets,
  generateNonceSecret,
  registerGraceSecret,
  verifySessionTokenWithGrace,
} from '../services/qr.service.js';
import { markOccurrenceCompleted } from '../services/teacher-absence.service.js';
import {
  getSeanceRecipientStudentIds,
  isSeancePublished,
  isStudentInSeanceSync,
} from '../services/timetable-scope.service.js';
import type {
  DecisionExclusion,
  Departement,
  Groupe,
  InscriptionEtudiant,
  Module,
  Notification,
  Presence,
  Seance,
  SeanceOccurrence,
  Section,
  SessionQR,
  Utilisateur,
} from '../types/domain.js';

const router = Router();

export const MAX_UNJUSTIFIED_ABSENCES = 3;
export const MAX_TOTAL_ABSENCES = 5;

export interface AbsenceStats {
  module_id: string;
  module_code: string;
  module_nom: string;
  totalSeances: number;
  absentCount: number;
  presentCount: number;
  justifiedCount: number;
  totalAbsencesCount: number;
  countedAbsencesCount: number;
  seuilDepartement: number;
  absencesComptees: boolean;
  compterAbsencesCm: boolean;
  preavisReached: boolean;
  seuilDepasse: boolean;
  maxUnjustified: number;
  maxTotalAbsences: number;
  unjustifiedReached: boolean;
  totalAbsencesReached: boolean;
  limitReason: 'UNJUSTIFIED_LIMIT' | 'TOTAL_LIMIT' | 'BOTH' | null;
  thresholdExceeded: boolean;
}

export interface LiveCheckedInStudent {
  etudiant_id: string;
  nom_complet: string;
  matricule: string | null;
  groupe_code: string | null;
  horodatage: string;
  mode: string;
}

const VALID_PRESENCE_STATUTS = new Set<Presence['statut']>([
  'PRESENT',
  'ABSENT',
  'JUSTIFIE',
]);

export async function loadModules(): Promise<Module[]> {
  const modules = await loadCachedModules();
  const memMap = new Map(store.modules.map((m) => [m.id, m]));
  return modules.map((row) => {
    const mem = memMap.get(row.id);
    return {
      ...row,
      max_absences_non_justifiees:
        row.max_absences_non_justifiees ??
        mem?.max_absences_non_justifiees ??
        MAX_UNJUSTIFIED_ABSENCES,
      max_absences_totales:
        row.max_absences_totales ??
        mem?.max_absences_totales ??
        MAX_TOTAL_ABSENCES,
    };
  });
}

export async function loadSeances(): Promise<Seance[]> {
  return loadCachedSeances();
}

export async function loadPresences(): Promise<Presence[]> {
  if (isSupabaseActive() && supabaseAdmin) {
    const admin = supabaseAdmin;
    try {
      return await cachedQuery(
        'table:presences',
        CACHE_TTL.DYNAMIC_MS,
        async () => {
          const { data, error } = await admin.from('presences').select('*');
          if (!error && Array.isArray(data)) {
            return data as Presence[];
          }
          return store.presences;
        },
        { staleMaxMs: CACHE_TTL.DYNAMIC_STALE_MS }
      );
    } catch (err) {
      console.warn('[Presences] Supabase loadPresences fallback to memory:', err);
    }
  }
  return store.presences;
}

export async function loadGroupes(): Promise<Groupe[]> {
  return loadCachedGroupes();
}

export async function loadSections(): Promise<Section[]> {
  return loadCachedSections();
}

export async function loadUsers(): Promise<Utilisateur[]> {
  return loadCachedUtilisateurs();
}

export async function loadDepartements(): Promise<Departement[]> {
  return loadCachedDepartements();
}

export async function loadInscriptions(): Promise<InscriptionEtudiant[]> {
  if (isSupabaseActive() && supabaseAdmin) {
    const admin = supabaseAdmin;
    try {
      return await cachedQuery(
        'table:inscriptions_etudiants_full',
        CACHE_TTL.REFERENCE_MS,
        async () => {
          const { data, error } = await admin.from('inscriptions_etudiants').select('*');
          if (!error && Array.isArray(data) && data.length > 0) {
            return data as InscriptionEtudiant[];
          }
          return store.etudiant_groupes;
        },
        { staleMaxMs: CACHE_TTL.REFERENCE_STALE_MS }
      );
    } catch (err) {
      console.warn('[Presences] Supabase loadInscriptions fallback to memory:', err);
    }
  }
  return store.etudiant_groupes;
}

export async function loadOccurrences(): Promise<SeanceOccurrence[]> {
  return loadCachedOccurrences();
}

export async function findSeance(seanceId: string): Promise<Seance | null> {
  const allSeances = await loadSeances();
  return allSeances.find((s) => s.id === seanceId) ?? null;
}

export async function findActiveSessionQR(seanceId: string): Promise<SessionQR | null> {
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

export async function setSeanceQrActif(seanceId: string, qrActif: boolean): Promise<void> {
  const memSeance = store.seances.find((s) => s.id === seanceId);
  if (memSeance) {
    memSeance.qr_actif = qrActif;
  }

  if (isSupabaseActive() && supabaseAdmin) {
    try {
      await supabaseAdmin
        .from('seances')
        .update({ qr_actif: qrActif })
        .eq('id', seanceId);
      invalidateCache('table:seances');
    } catch (err) {
      console.warn('[Presences] Supabase setSeanceQrActif warning:', err);
    }
  }
}

/**
 * Checks whether the requested occurrence is cancelled, or all occurrences for the seance are cancelled.
 */
export async function isSeanceOccurrenceCancelled(
  seanceId: string,
  requestedOccurrenceId?: string | null
): Promise<boolean> {
  const occurrences = (await loadOccurrences()).filter((o) => o.seance_id === seanceId);
  if (occurrences.length === 0) return false;
  if (requestedOccurrenceId) {
    const requested = occurrences.find((o) => o.id === requestedOccurrenceId);
    if (requested?.statut === 'ANNULEE') return true;
  }
  return occurrences.every((o) => o.statut === 'ANNULEE');
}

/**
 * Resolves the target occurrence_id for a seance:
 * 1) Explicit valid occurrence_id if provided.
 * 2) Active QR session's occurrence_id if set.
 * 3) Today's or latest elapsed non-cancelled occurrence, or earliest upcoming.
 */
export async function resolveTargetOccurrenceId(
  seanceId: string,
  requestedOccurrenceId?: string | null
): Promise<string | null> {
  const occurrences = (await loadOccurrences())
    .filter((o) => o.seance_id === seanceId && o.statut !== 'ANNULEE')
    .sort((a, b) => a.date_seance.localeCompare(b.date_seance));

  if (occurrences.length === 0) {
    return null;
  }

  if (requestedOccurrenceId) {
    const found = occurrences.find((o) => o.id === requestedOccurrenceId);
    if (found) return found.id;
  }

  const activeQr = await findActiveSessionQR(seanceId);
  if (activeQr?.occurrence_id) {
    const found = occurrences.find((o) => o.id === activeQr.occurrence_id);
    if (found) return found.id;
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const todayMatch = occurrences.find((o) => o.date_seance === todayIso);
  if (todayMatch) return todayMatch.id;

  const elapsed = occurrences.filter((o) => o.date_seance <= todayIso);
  if (elapsed.length > 0) {
    return elapsed[elapsed.length - 1].id;
  }

  return occurrences[0].id;
}

function presenceMatchesSlot(
  presence: Presence,
  seanceId: string,
  occurrenceId?: string | null
): boolean {
  if (presence.seance_id !== seanceId) return false;
  if (occurrenceId) {
    return presence.occurrence_id === occurrenceId;
  }
  return !presence.occurrence_id;
}

export async function upsertPresenceRecord(params: {
  seance_id: string;
  occurrence_id?: string | null;
  etudiant_id: string;
  statut: Presence['statut'];
  mode: 'WEB' | 'QR_CODE';
  mode_saisie: string;
  session_qr_id?: string | null;
  marque_par?: string | null;
  remarque?: string | null;
}): Promise<Presence> {
  const nowIso = new Date().toISOString();
  const occId = params.occurrence_id ?? null;

  const existingMem = store.presences.find(
    (p) => p.etudiant_id === params.etudiant_id && presenceMatchesSlot(p, params.seance_id, occId)
  );

  const record: Presence = {
    id: existingMem?.id ?? crypto.randomUUID(),
    seance_id: params.seance_id,
    occurrence_id: occId,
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
      let existingQuery = supabaseAdmin
        .from('presences')
        .select('id')
        .eq('etudiant_id', params.etudiant_id);

      if (occId) {
        existingQuery = existingQuery.eq('occurrence_id', occId);
      } else {
        existingQuery = existingQuery.eq('seance_id', params.seance_id).is('occurrence_id', null);
      }

      const { data: existingSupa } = await existingQuery.maybeSingle();

      if (existingSupa && (existingSupa as { id: string }).id) {
        record.id = (existingSupa as { id: string }).id;
        const { data, error } = await supabaseAdmin
          .from('presences')
          .update({
            statut: record.statut,
            mode: record.mode,
            occurrence_id: record.occurrence_id,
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
            occurrence_id: record.occurrence_id,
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
      invalidateCache('table:presences');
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

export async function withdrawPresenceRecord(params: {
  seance_id: string;
  occurrence_id?: string | null;
  etudiant_id: string;
}): Promise<boolean> {
  const occId = params.occurrence_id ?? null;
  let removed = false;

  const idx = store.presences.findIndex(
    (p) => p.etudiant_id === params.etudiant_id && presenceMatchesSlot(p, params.seance_id, occId)
  );
  if (idx !== -1) {
    store.presences.splice(idx, 1);
    removed = true;
  }

  if (isSupabaseActive() && supabaseAdmin) {
    try {
      let delQuery = supabaseAdmin
        .from('presences')
        .delete()
        .eq('etudiant_id', params.etudiant_id)
        .eq('seance_id', params.seance_id);

      delQuery = occId ? delQuery.eq('occurrence_id', occId) : delQuery.is('occurrence_id', null);
      const { data, error } = await delQuery.select('id');
      if (!error && Array.isArray(data) && data.length > 0) {
        removed = true;
      }
      invalidateCache('table:presences');
    } catch (err) {
      console.warn('[Presences] Supabase withdrawPresenceRecord warning:', err);
    }
  }

  return removed;
}

/**
 * Clears all presence records for a specific (seance_id, occurrence_id) slot
 * so every enrolled student starts in PENDING status when starting a fresh session.
 */
export async function resetSlotPresences(
  seanceId: string,
  occurrenceId: string | null
): Promise<void> {
  for (let i = store.presences.length - 1; i >= 0; i -= 1) {
    if (presenceMatchesSlot(store.presences[i], seanceId, occurrenceId)) {
      store.presences.splice(i, 1);
    }
  }

  if (isSupabaseActive() && supabaseAdmin) {
    try {
      let delQuery = supabaseAdmin
        .from('presences')
        .delete()
        .eq('seance_id', seanceId);

      delQuery = occurrenceId
        ? delQuery.eq('occurrence_id', occurrenceId)
        : delQuery.is('occurrence_id', null);
      await delQuery;
      invalidateCache('table:presences');
    } catch (err) {
      console.warn('[Presences] Supabase resetSlotPresences warning:', err);
    }
  }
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
          type: entry.type,
          severite: entry.severite,
          lue: false,
          lien_action: entry.lien_action,
          metadata: entry.metadata,
        })
        .select('*')
        .single();

      if (!error && data) {
        Object.assign(entry, data);
        invalidateCache('table:notifications');
      }
    } catch (err) {
      console.warn('[Notifications] Supabase insert fallback to memory:', err);
    }
  }

  store.notifications.push(entry);
  return entry;
}

/**
 * Computes absence statistics for a student in a specific module under university regulations:
 * - Referral triggered upon reaching 3 unjustified absences (ABSENT >= 3)
 * - OR reaching 5 total absences (ABSENT + JUSTIFIE >= 5).
 */
export async function computeModuleAbsenceStats(
  etudiantId: string,
  moduleId: string,
  preloaded?: {
    modulesList?: Module[];
    seancesList?: Seance[];
    presencesList?: Presence[];
    groupIds?: string[];
    groupesList?: Groupe[];
  }
): Promise<AbsenceStats> {
  const [modulesList, seancesList, presencesList, groupIds, groupesList] = await Promise.all([
    preloaded?.modulesList ?? loadModules(),
    preloaded?.seancesList ?? loadSeances(),
    preloaded?.presencesList ?? loadPresences(),
    preloaded?.groupIds ?? getUserGroupIds(etudiantId),
    preloaded?.groupesList ?? loadGroupes(),
  ]);

  const mod = modulesList.find((m) => m.id === moduleId);
  const moduleCode = mod?.code ?? 'MODULE';
  const moduleNom = mod?.nom ?? mod?.intitule ?? moduleCode;
  const maxUnjustified = mod?.max_absences_non_justifiees ?? MAX_UNJUSTIFIED_ABSENCES;
  const maxTotalAbsences = mod?.max_absences_totales ?? MAX_TOTAL_ABSENCES;

  const allModuleSeances = seancesList.filter(
    (s) => s.module_id === moduleId && isSeancePublished(s)
  );
  const scopedSeances =
    groupIds.length > 0
      ? allModuleSeances.filter((s) => isStudentInSeanceSync(groupIds, s, groupesList, etudiantId))
      : allModuleSeances;

  const moduleSeances = scopedSeances.length > 0 ? scopedSeances : allModuleSeances;
  const scopedSeanceIds = new Set(moduleSeances.map((s) => s.id));
  const allModuleSeanceIds = new Set(allModuleSeances.map((s) => s.id));

  const studentModulePresences = presencesList.filter(
    (p) => p.etudiant_id === etudiantId && allModuleSeanceIds.has(p.seance_id)
  );

  const calledSessionKeys = new Set<string>();
  for (const p of presencesList) {
    if (scopedSeanceIds.has(p.seance_id)) {
      calledSessionKeys.add(p.occurrence_id ? `occ:${p.occurrence_id}` : `seance:${p.seance_id}`);
    }
  }

  const absentCount = studentModulePresences.filter((p) => p.statut === 'ABSENT').length;
  const presentCount = studentModulePresences.filter((p) => p.statut === 'PRESENT').length;
  const justifiedCount = studentModulePresences.filter((p) => p.statut === 'JUSTIFIE').length;
  const totalAbsencesCount = absentCount + justifiedCount;

  // RG-11 & RG-12: Department rules (counted module, CM toggle, department threshold)
  const deptParam = mod
    ? store.parametres_departement.find((p) => p.departement_id === mod.departement_id)
    : undefined;
  const absencesComptees = mod?.absences_comptees !== false;
  const compterAbsencesCm = deptParam?.compter_absences_cm ?? false;
  const seuilDepartement = deptParam?.seuil_absences ?? 5;

  const seanceById = new Map(seancesList.map((s) => [s.id, s]));
  const countedAbsencesCount = !absencesComptees
    ? 0
    : studentModulePresences.filter((p) => {
        if (p.statut !== 'ABSENT') return false;
        const s = seanceById.get(p.seance_id);
        if (s?.type === 'CM' && !compterAbsencesCm) return false;
        return true;
      }).length;
  const countedJustifiedCount = !absencesComptees
    ? 0
    : studentModulePresences.filter((p) => {
        if (p.statut !== 'JUSTIFIE') return false;
        const s = seanceById.get(p.seance_id);
        if (s?.type === 'CM' && !compterAbsencesCm) return false;
        return true;
      }).length;

  // Scenario RG-12: When threshold is S (default 5), (S - 1) = 4 triggers préavis, >= S (5) triggers Chef alert.
  const preavisReached =
    absencesComptees &&
    seuilDepartement >= 2 &&
    countedAbsencesCount === seuilDepartement - 1;
  const seuilDepasse = absencesComptees && countedAbsencesCount >= seuilDepartement;

  const totalSeances = Math.max(
    calledSessionKeys.size,
    moduleSeances.length,
    studentModulePresences.length,
    1
  );

  // Respect unchecked modules (absences_comptees === false) & CM toggle on referral triggers as well
  const unjustifiedReached = absencesComptees && countedAbsencesCount >= maxUnjustified;
  const totalAbsencesReached =
    absencesComptees && countedAbsencesCount + countedJustifiedCount >= maxTotalAbsences;
  const thresholdExceeded = unjustifiedReached || totalAbsencesReached;
  const limitReason: AbsenceStats['limitReason'] =
    unjustifiedReached && totalAbsencesReached
      ? 'BOTH'
      : unjustifiedReached
        ? 'UNJUSTIFIED_LIMIT'
        : totalAbsencesReached
          ? 'TOTAL_LIMIT'
          : null;

  return {
    module_id: moduleId,
    module_code: moduleCode,
    module_nom: moduleNom,
    totalSeances,
    absentCount,
    presentCount,
    justifiedCount,
    totalAbsencesCount,
    countedAbsencesCount,
    seuilDepartement,
    absencesComptees,
    compterAbsencesCm,
    preavisReached,
    seuilDepasse,
    maxUnjustified,
    maxTotalAbsences,
    unjustifiedReached,
    totalAbsencesReached,
    limitReason,
    thresholdExceeded,
  };
}

async function hasExistingUnreadThresholdAlert(
  destinataireId: string,
  etudiantId: string,
  moduleId: string,
  absentCount: number,
  totalAbsencesCount: number
): Promise<boolean> {
  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin
        .from('notifications')
        .select('id, metadata, lue, severite')
        .eq('destinataire_id', destinataireId)
        .eq('severite', 'URGENT')
        .eq('lue', false);

      if (!error && Array.isArray(data)) {
        const hit = data.some((row) => {
          const meta = (row as { metadata?: Record<string, unknown> }).metadata;
          return (
            meta?.etudiant_id === etudiantId &&
            meta?.module_id === moduleId &&
            meta?.absent_count === absentCount &&
            meta?.total_absences_count === totalAbsencesCount
          );
        });
        if (hit) return true;
      }
    } catch {
      // fall back to memory check
    }
  }

  return store.notifications.some(
    (n) =>
      n.destinataire_id === destinataireId &&
      n.severite === 'URGENT' &&
      !n.lu &&
      !n.lue &&
      n.metadata?.etudiant_id === etudiantId &&
      n.metadata?.module_id === moduleId &&
      n.metadata?.absent_count === absentCount &&
      n.metadata?.total_absences_count === totalAbsencesCount
  );
}

async function loadAllModuleDecisionsForStudent(
  etudiantId: string,
  moduleId: string
): Promise<DecisionExclusion[]> {
  const memMatches = store.decisions_exclusion.filter(
    (d) => d.etudiant_id === etudiantId && d.module_id === moduleId
  );

  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin
        .from('decisions_exclusion')
        .select('*')
        .eq('etudiant_id', etudiantId)
        .eq('module_id', moduleId)
        .order('date_proposition', { ascending: false });

      if (!error && Array.isArray(data) && data.length > 0) {
        const merged = (data as DecisionExclusion[]).map((row) => {
          const hydrated = hydrateDecisionRow(row);
          const mem = memMatches.find((m) => m.id === hydrated.id);
          return mem ? { ...hydrated, ...mem } : hydrated;
        });
        const seenIds = new Set(merged.map((d) => d.id));
        for (const mem of memMatches) {
          if (!seenIds.has(mem.id)) {
            merged.push(mem);
          }
        }
        return merged.sort(
          (a, b) => Date.parse(b.date_proposition) - Date.parse(a.date_proposition)
        );
      }
    } catch (err) {
      console.warn('[Presences] Supabase load decisions fallback to memory:', err);
    }
  }
  return [...memMatches].sort(
    (a, b) => Date.parse(b.date_proposition) - Date.parse(a.date_proposition)
  );
}

function buildReferralMotif(stats: AbsenceStats): string {
  if (stats.limitReason === 'BOTH') {
    return `Atteinte des deux seuils : ${stats.absentCount}/${stats.maxUnjustified} absences non justifiées et ${stats.totalAbsencesCount}/${stats.maxTotalAbsences} absences totales (dont ${stats.justifiedCount} justifiées) — Transmis au Chef de Département.`;
  }
  if (stats.limitReason === 'UNJUSTIFIED_LIMIT') {
    return `Atteinte du seuil d'absences non justifiées (${stats.absentCount}/${stats.maxUnjustified}) — Transmis au Chef de Département.`;
  }
  return `Atteinte du plafond d'absences totales (${stats.totalAbsencesCount}/${stats.maxTotalAbsences}, dont ${stats.justifiedCount} justifiées et ${stats.absentCount} non justifiées) — Transmis au Chef de Département.`;
}

async function syncAutomaticChefReferral(
  etudiantId: string,
  moduleId: string,
  stats: AbsenceStats
): Promise<void> {
  const existing = await loadAllModuleDecisionsForStudent(etudiantId, moduleId);
  const nowIso = new Date().toISOString();

  const pendingChef = existing.find((d) => d.statut === 'EN_ATTENTE_CHEF');

  if (!stats.thresholdExceeded) {
    // Student returned under limits (e.g. justification accepted or attendance corrected) -> clear pending Chef referral
    if (pendingChef) {
      pendingChef.statut = 'EXONERE';
      pendingChef.nb_absences_non_justifiees = stats.absentCount;
      pendingChef.nb_absences_justifiees = stats.justifiedCount;
      pendingChef.nb_absences_totales = stats.totalAbsencesCount;
      pendingChef.nb_total_seances = stats.totalSeances;
      pendingChef.commentaire_decision =
        'Régularisation automatique : compteurs redescendus sous le seuil réglementaire.';
      pendingChef.date_decision = nowIso;
      pendingChef.updated_at = nowIso;

      const memDecision = store.decisions_exclusion.find((d) => d.id === pendingChef.id);
      if (memDecision && memDecision !== pendingChef) {
        Object.assign(memDecision, pendingChef);
      }

      await persistDecisionToSupabase(pendingChef, 'update');

      await logAudit({
        entiteType: 'DECISION_EXCLUSION',
        entiteId: pendingChef.id,
        action: 'AUTO_CLEAR_CHEF_REFERRAL',
        acteurId: null,
        details: {
          etudiant_id: etudiantId,
          module_id: moduleId,
          absent_count: stats.absentCount,
          total_absences_count: stats.totalAbsencesCount,
        },
      });
    }
    return;
  }

  // Already active in Chef/Dean pipeline -> update counters on EN_ATTENTE_CHEF without duplicating
  const activeDecision = existing.find(
    (d) => d.statut === 'EN_ATTENTE_CHEF' || d.statut === 'PROPOSEE' || d.statut === 'CONFIRMEE'
  );
  if (activeDecision) {
    if (activeDecision.statut === 'EN_ATTENTE_CHEF') {
      activeDecision.nb_absences_non_justifiees = stats.absentCount;
      activeDecision.nb_absences_justifiees = stats.justifiedCount;
      activeDecision.nb_absences_totales = stats.totalAbsencesCount;
      activeDecision.nb_total_seances = stats.totalSeances;
      activeDecision.motif_depassement = stats.limitReason;
      activeDecision.motif = buildReferralMotif(stats);
      activeDecision.updated_at = nowIso;

      const memDecision = store.decisions_exclusion.find((d) => d.id === activeDecision.id);
      if (memDecision && memDecision !== activeDecision) {
        Object.assign(memDecision, activeDecision);
      }

      await persistDecisionToSupabase(activeDecision, 'update');
    }
    return;
  }

  // If previously EXONERE / REFUSEE, only re-refer if a NEW absence occurred beyond what was already reviewed
  const lastResolved = existing.find((d) => d.statut === 'EXONERE' || d.statut === 'REFUSEE');
  if (lastResolved) {
    const prevUnjust = lastResolved.nb_absences_non_justifiees ?? 0;
    const prevTotal =
      lastResolved.nb_absences_totales ??
      prevUnjust + (lastResolved.nb_absences_justifiees ?? 0);
    if (stats.absentCount <= prevUnjust && stats.totalAbsencesCount <= prevTotal) {
      return;
    }
  }

  // Auto-create referral dossier for Chef de Département (N1)
  const referral: DecisionExclusion = {
    id: crypto.randomUUID(),
    etudiant_id: etudiantId,
    module_id: moduleId,
    taux_absence_pct: 0,
    nb_absences_non_justifiees: stats.absentCount,
    nb_absences_justifiees: stats.justifiedCount,
    nb_absences_totales: stats.totalAbsencesCount,
    nb_total_seances: stats.totalSeances,
    motif_depassement: stats.limitReason,
    statut: 'EN_ATTENTE_CHEF',
    proposee_par: null,
    validee_par: null,
    motif: buildReferralMotif(stats),
    commentaire_decision: null,
    pdf_verification_code: null,
    progres_synced: false,
    date_proposition: nowIso,
    date_decision: null,
    created_at: nowIso,
    updated_at: nowIso,
  };

  const persisted = await persistDecisionToSupabase(referral, 'insert');
  if (persisted) {
    Object.assign(referral, persisted);
  }

  store.decisions_exclusion.push(referral);

  await logAudit({
    entiteType: 'DECISION_EXCLUSION',
    entiteId: referral.id,
    action: 'AUTO_REFER_CHEF_DEPT',
    acteurId: null,
    details: {
      etudiant_id: etudiantId,
      module_id: moduleId,
      absent_count: stats.absentCount,
      justified_count: stats.justifiedCount,
      total_absences_count: stats.totalAbsencesCount,
      limit_reason: stats.limitReason,
    },
  });
}

/**
 * Recalculates module absence counters for a student, auto-refers to Chef de Département (N1)
 * when >= 3 unjustified OR >= 5 total absences are reached, and issues URGENT alerts.
 */
export async function recalculateModuleAbsenceAndAlert(
  etudiantId: string,
  moduleId: string
): Promise<AbsenceStats> {
  const stats = await computeModuleAbsenceStats(etudiantId, moduleId);

  await syncAutomaticChefReferral(etudiantId, moduleId, stats);

  // RG-12 / P-05: Send préavis once per module when student reaches (seuil - 1), e.g. 4 absences when seuil = 5
  if (stats.preavisReached) {
    const alreadyNotifiedPreavis = store.notifications.some(
      (n) =>
        n.destinataire_id === etudiantId &&
        n.type === 'PREAVIS_ABSENCE' &&
        n.metadata?.module_id === moduleId
    );
    if (!alreadyNotifiedPreavis) {
      await createNotification({
        destinataire_id: etudiantId,
        titre: `Préavis d'absences (${stats.module_code}) : ${stats.countedAbsencesCount}/${stats.seuilDepartement}`,
        message: `Attention : vous avez atteint ${stats.countedAbsencesCount}/${stats.seuilDepartement} absences comptées en ${stats.module_code}. La prochaine absence non justifiée déclenchera une alerte au Chef de Département.`,
        severite: 'WARNING',
        type: 'PREAVIS_ABSENCE',
        lien_action: '/portal?tab=attendance',
        metadata: { etudiant_id: etudiantId, module_id: moduleId, counted: stats.countedAbsencesCount },
      });
      await logAudit({
        entiteType: 'PRESENCE',
        entiteId: `${etudiantId}:${moduleId}`,
        action: 'SEND_PREAVIS_ABSENCE',
        acteurId: null,
        details: {
          etudiant_id: etudiantId,
          module_id: moduleId,
          module_code: stats.module_code,
          counted_absences: stats.countedAbsencesCount,
          seuil: stats.seuilDepartement,
        },
      });
    }
  }

  // RG-12 / P-06: Alert Chef & Student when reaching/exceeding department threshold (e.g. >= 5 when seuil = 5)
  if (stats.seuilDepasse) {
    const [modulesList, student] = await Promise.all([loadModules(), findUserById(etudiantId)]);
    const mod = modulesList.find((m) => m.id === moduleId);
    const chefUsers = await getChefDeptUsers(mod?.departement_id ?? student?.departement_id ?? null);
    const alreadyAlertedAtCount = store.notifications.some(
      (n) =>
        n.type === 'SEUIL_DEPASSE' &&
        n.metadata?.etudiant_id === etudiantId &&
        n.metadata?.module_id === moduleId &&
        Number(n.metadata?.counted ?? 0) === stats.countedAbsencesCount &&
        n.lue === false
    );
    if (!alreadyAlertedAtCount) {
      await createNotification({
        destinataire_id: etudiantId,
        titre: `Seuil d'absences atteint (${stats.countedAbsencesCount}/${stats.seuilDepartement}) — ${stats.module_code}`,
        message: `Vous avez atteint le seuil (${stats.countedAbsencesCount}/${stats.seuilDepartement}) en ${stats.module_code}. Déposez un justificatif ou contactez votre département.`,
        severite: 'URGENT',
        type: 'SEUIL_DEPASSE',
        lien_action: '/portal?tab=attendance',
        metadata: { etudiant_id: etudiantId, module_id: moduleId, counted: stats.countedAbsencesCount },
      });
      for (const chef of chefUsers) {
        await createNotification({
          destinataire_id: chef.id,
          titre: `Alerte seuil d'absences — ${student?.nom_complet ?? 'Étudiant'} (${stats.module_code})`,
          message: `${student?.nom_complet ?? 'Étudiant'} a atteint le seuil (${stats.countedAbsencesCount}/${stats.seuilDepartement}) en ${stats.module_code}.`,
          severite: 'URGENT',
          type: 'SEUIL_DEPASSE',
          lien_action: '/portal?tab=attendance',
          metadata: { etudiant_id: etudiantId, module_id: moduleId, counted: stats.countedAbsencesCount },
        });
      }
      await logAudit({
        entiteType: 'PRESENCE',
        entiteId: `${etudiantId}:${moduleId}`,
        action: 'TRIGGER_SEUIL_ALERT',
        acteurId: null,
        details: {
          etudiant_id: etudiantId,
          module_id: moduleId,
          module_code: stats.module_code,
          counted_absences: stats.countedAbsencesCount,
          seuil: stats.seuilDepartement,
        },
      });
    }
  } else {
    // Clear active SEUIL_DEPASSE notifications when student drops back below threshold (e.g. accepted justificatif)
    const nowClear = new Date().toISOString();
    for (const n of store.notifications) {
      if (
        n.type === 'SEUIL_DEPASSE' &&
        n.metadata?.etudiant_id === etudiantId &&
        n.metadata?.module_id === moduleId &&
        !n.lue
      ) {
        n.lu = true;
        n.lue = true;
        n.lue_a = nowClear;
      }
    }
  }

  if (!stats.thresholdExceeded) {
    return stats;
  }

  const [modulesList, student] = await Promise.all([loadModules(), findUserById(etudiantId)]);
  const mod = modulesList.find((m) => m.id === moduleId);
  const studentName = student?.nom_complet ?? 'Étudiant';
  const chefUsers = await getChefDeptUsers(mod?.departement_id ?? student?.departement_id ?? null);

  const summaryText = `${stats.absentCount}/${stats.maxUnjustified} non justifiées · ${stats.totalAbsencesCount}/${stats.maxTotalAbsences} totales`;

  if (
    !(await hasExistingUnreadThresholdAlert(
      etudiantId,
      etudiantId,
      moduleId,
      stats.absentCount,
      stats.totalAbsencesCount
    ))
  ) {
    await createNotification({
      destinataire_id: etudiantId,
      titre: `Seuil d'absences atteint — Dossier transmis au Chef de Département (${stats.module_code})`,
      message: `Vous avez atteint la limite réglementaire en ${stats.module_code} (${stats.module_nom}) : ${summaryText}. Votre dossier est soumis au Chef de Département pour examen des justificatifs.`,
      severite: 'URGENT',
      type: 'SEUIL_ABSENCE',
      lien_action: '/exclusions',
      metadata: {
        etudiant_id: etudiantId,
        module_id: moduleId,
        absent_count: stats.absentCount,
        total_absences_count: stats.totalAbsencesCount,
        limit_reason: stats.limitReason,
      },
    });
  }

  for (const chef of chefUsers) {
    if (
      !(await hasExistingUnreadThresholdAlert(
        chef.id,
        etudiantId,
        moduleId,
        stats.absentCount,
        stats.totalAbsencesCount
      ))
    ) {
      await createNotification({
        destinataire_id: chef.id,
        titre: `Dossier d'assiduité à examiner — ${studentName} (${stats.module_code})`,
        message: `${studentName} (${student?.matricule ?? etudiantId}) a atteint le seuil réglementaire en ${stats.module_code} (${summaryText}). Veuillez accepter les justificatifs ou transmettre au Doyen.`,
        severite: 'URGENT',
        type: 'SEUIL_ABSENCE',
        lien_action: '/exclusions',
        metadata: {
          etudiant_id: etudiantId,
          module_id: moduleId,
          absent_count: stats.absentCount,
          total_absences_count: stats.totalAbsencesCount,
          limit_reason: stats.limitReason,
        },
      });
    }
  }

  return stats;
}

/**
 * Returns live checked-in students (PRESENT) for a given seance & occurrence.
 */
export async function getSeanceLiveCheckedIn(
  seance: Seance,
  occurrenceId?: string | null
): Promise<{ checkedInStudents: LiveCheckedInStudent[]; totalEnrolled: number }> {
  const [presencesList, usersList, groupesList, inscriptionsList] = await Promise.all([
    loadPresences(),
    loadUsers(),
    loadGroupes(),
    loadInscriptions(),
  ]);

  const enrolledIds = await getSeanceRecipientStudentIds(seance, groupesList, inscriptionsList);
  const userMap = new Map(usersList.map((u) => [u.id, u]));
  const groupMap = new Map(groupesList.map((g) => [g.id, g]));

  const studentGroupMap = new Map<string, string>();
  for (const ins of inscriptionsList) {
    if (!studentGroupMap.has(ins.etudiant_id)) {
      const grp = groupMap.get(ins.groupe_id);
      if (grp) studentGroupMap.set(ins.etudiant_id, grp.code);
    }
  }

  const checkedInStudents = presencesList
    .filter(
      (p) =>
        p.statut === 'PRESENT' &&
        presenceMatchesSlot(p, seance.id, occurrenceId)
    )
    .sort((a, b) => Date.parse(b.horodatage) - Date.parse(a.horodatage))
    .map((p) => {
      const student = userMap.get(p.etudiant_id);
      return {
        etudiant_id: p.etudiant_id,
        nom_complet: student?.nom_complet ?? 'Étudiant',
        matricule: student?.matricule ?? null,
        groupe_code: studentGroupMap.get(p.etudiant_id) ?? null,
        horodatage: p.horodatage,
        mode: p.mode_saisie ?? (p.mode === 'QR_CODE' ? 'QR_DYNAMIQUE' : 'APPEL_ENSEIGNANT'),
      };
    });

  return {
    checkedInStudents,
    totalEnrolled: enrolledIds.length,
  };
}

/**
 * Stops any active QR session on the seance and automatically marks all unmarked
 * enrolled students as ABSENT, recalculating module rates and firing P-05 alerts.
 */
export async function finalizeSeanceAbsences(params: {
  seance: Seance;
  occurrenceId: string | null;
  actorId: string;
}): Promise<{
  markedAbsentCount: number;
  presentCount: number;
  justifiedCount: number;
  totalEnrolled: number;
  alertsTriggered: number;
}> {
  const { seance, occurrenceId, actorId } = params;
  const nowIso = new Date().toISOString();

  // Close any active QR sessions on this seance
  for (const session of store.sessions_qr) {
    if (session.seance_id === seance.id && session.active) {
      session.active = false;
      session.cloture_a = nowIso;
      clearGraceSecrets(session.id);
    }
  }
  if (isSupabaseActive() && supabaseAdmin) {
    try {
      await supabaseAdmin
        .from('sessions_qr')
        .update({ active: false, cloture_a: nowIso })
        .eq('seance_id', seance.id)
        .eq('active', true);
      invalidateCache('table:sessions_qr');
    } catch (err) {
      console.warn('[Presences] Supabase close QR on finalize warning:', err);
    }
  }
  await setSeanceQrActif(seance.id, false);

  const [groupesList, inscriptionsList, presencesList] = await Promise.all([
    loadGroupes(),
    loadInscriptions(),
    loadPresences(),
  ]);

  const enrolledIds = await getSeanceRecipientStudentIds(seance, groupesList, inscriptionsList);
  const existingByStudent = new Map<string, Presence>();
  for (const p of presencesList) {
    if (presenceMatchesSlot(p, seance.id, occurrenceId)) {
      existingByStudent.set(p.etudiant_id, p);
    }
  }

  let markedAbsentCount = 0;
  let presentCount = 0;
  let justifiedCount = 0;
  let alertsTriggered = 0;

  for (const studentId of enrolledIds) {
    const existing = existingByStudent.get(studentId);
    if (existing) {
      if (existing.statut === 'PRESENT') presentCount += 1;
      else if (existing.statut === 'JUSTIFIE') justifiedCount += 1;
      continue;
    }

    await upsertPresenceRecord({
      seance_id: seance.id,
      occurrence_id: occurrenceId,
      etudiant_id: studentId,
      statut: 'ABSENT',
      mode: 'WEB',
      mode_saisie: 'AUTO_CLOTURE',
      marque_par: actorId,
      remarque: 'Absence enregistrée automatiquement à la clôture de la séance',
    });
    markedAbsentCount += 1;

    const stats = await recalculateModuleAbsenceAndAlert(studentId, seance.module_id);
    if (stats.thresholdExceeded) {
      alertsTriggered += 1;
    }
  }

  await logAudit({
    entiteType: 'SEANCE',
    entiteId: seance.id,
    action: 'FINALIZE_SEANCE_ATTENDANCE',
    acteurId: actorId,
    details: {
      seance_id: seance.id,
      occurrence_id: occurrenceId,
      marked_absent_count: markedAbsentCount,
      present_count: presentCount,
      total_enrolled: enrolledIds.length,
      alerts_triggered: alertsTriggered,
    },
  });

  await markOccurrenceCompleted(seance.id, occurrenceId);

  return {
    markedAbsentCount,
    presentCount,
    justifiedCount,
    totalEnrolled: enrolledIds.length,
    alertsTriggered,
  };
}

function canStaffAccessSeance(
  user: Express.Request['user'] extends infer U ? NonNullable<U> : never,
  seance: Seance,
  modulesMap: Map<string, Module>,
  deptsMap: Map<string, Departement>
): { ok: true } | { ok: false; error: string } {
  if (user.role === ROLES.A2_ENSEIGNANT) {
    if (seance.enseignant_id !== user.id) {
      return {
        ok: false,
        error: "Accès refusé : vous n'êtes pas l'enseignant affecté à cette séance",
      };
    }
    return { ok: true };
  }
  if (user.role === ROLES.N1_CHEF_DEPT) {
    const mod = modulesMap.get(seance.module_id);
    if (user.departement_id && mod?.departement_id && mod.departement_id !== user.departement_id) {
      return { ok: false, error: 'Accès refusé : séance hors de votre département' };
    }
    return { ok: true };
  }
  if (
    user.role === ROLES.N2_DOYEN ||
    (user.role === ROLES.R2_ADJOINT && hasActiveDelegation(user.id, 'VIEW_ATTENDANCE_PROGRES'))
  ) {
    const mod = modulesMap.get(seance.module_id);
    const dept = mod?.departement_id ? deptsMap.get(mod.departement_id) : undefined;
    if (user.faculte_id && dept?.faculte_id && dept.faculte_id !== user.faculte_id) {
      return { ok: false, error: 'Accès refusé : séance hors de votre faculté' };
    }
    return { ok: true };
  }
  return { ok: false, error: 'Accès refusé : rôle insuffisant' };
}

/**
 * GET /api/presences
 * Lists presences strictly scoped by RBAC (A3_ATS and N3_RECTORAT forbidden).
 */
router.get('/', authenticateJWT, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = req.user!;
    if (
      user.role === ROLES.A3_ATS ||
      user.role === ROLES.N3_RECTORAT ||
      (user.role === ROLES.R2_ADJOINT && !hasActiveDelegation(user.id, 'VIEW_ATTENDANCE_PROGRES'))
    ) {
      return res.status(403).json({
        error: "Accès refusé : ce profil n'a pas accès au suivi des présences",
      });
    }

    const querySeanceId = typeof req.query.seance_id === 'string' ? req.query.seance_id.trim() : '';
    const queryEtudiantId =
      typeof req.query.etudiant_id === 'string' ? req.query.etudiant_id.trim() : '';
    const queryModuleId = typeof req.query.module_id === 'string' ? req.query.module_id.trim() : '';
    const queryOccurrenceId =
      typeof req.query.occurrence_id === 'string' ? req.query.occurrence_id.trim() : '';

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

    const [
      presencesList,
      seancesList,
      modulesList,
      groupesList,
      sectionsList,
      usersList,
      deptsList,
      occurrencesList,
    ] = await Promise.all([
      loadPresences(),
      loadSeances(),
      loadModules(),
      loadGroupes(),
      loadSections(),
      loadUsers(),
      loadDepartements(),
      loadOccurrences(),
    ]);

    const seanceMap = new Map(seancesList.map((s) => [s.id, s]));
    const moduleMap = new Map(modulesList.map((m) => [m.id, m]));
    const groupMap = new Map(groupesList.map((g) => [g.id, g]));
    const sectionMap = new Map(sectionsList.map((s) => [s.id, s]));
    const userMap = new Map(usersList.map((u) => [u.id, u]));
    const deptMap = new Map(deptsList.map((d) => [d.id, d]));
    const occMap = new Map(occurrencesList.map((o) => [o.id, o]));

    const filtered = presencesList.filter((p) => {
      const seance = seanceMap.get(p.seance_id);
      const mod = seance ? moduleMap.get(seance.module_id) : undefined;

      // RBAC scoping
      if (user.role === ROLES.A1_ETUDIANT && p.etudiant_id !== user.id) return false;
      if (user.role === ROLES.A2_ENSEIGNANT && seance?.enseignant_id !== user.id) return false;
      if (
        user.role === ROLES.N1_CHEF_DEPT &&
        user.departement_id &&
        mod?.departement_id !== user.departement_id
      ) {
        return false;
      }
      if (
        (user.role === ROLES.N2_DOYEN || user.role === ROLES.R2_ADJOINT) &&
        user.faculte_id
      ) {
        const dept = mod?.departement_id ? deptMap.get(mod.departement_id) : undefined;
        if (!dept || dept.faculte_id !== user.faculte_id) return false;
      }

      if (scopedEtudiantId && p.etudiant_id !== scopedEtudiantId) return false;
      if (querySeanceId && p.seance_id !== querySeanceId) return false;
      if (queryOccurrenceId && p.occurrence_id !== queryOccurrenceId) return false;
      if (queryModuleId && (!seance || seance.module_id !== queryModuleId)) return false;
      return true;
    });

    const enriched = filtered
      .sort((a, b) => Date.parse(b.horodatage) - Date.parse(a.horodatage))
      .map((p) => {
        const seance = seanceMap.get(p.seance_id);
        const occ = p.occurrence_id ? occMap.get(p.occurrence_id) : undefined;
        const mod = seance ? moduleMap.get(seance.module_id) : undefined;
        const groupe = seance?.groupe_id ? groupMap.get(seance.groupe_id) : undefined;
        const sec = seance ? sectionMap.get(seance.section_id) : undefined;
        const student = userMap.get(p.etudiant_id);

        return {
          ...p,
          mode_saisie:
            p.mode_saisie ?? (p.mode === 'QR_CODE' ? 'QR_DYNAMIQUE' : 'APPEL_ENSEIGNANT'),
          etudiant_nom: student?.nom_complet ?? null,
          etudiant_matricule: student?.matricule ?? null,
          seance_date: occ?.date_seance ?? seance?.date_seance ?? null,
          creneau_horaire: occ?.creneau_horaire ?? seance?.creneau_horaire ?? null,
          salle_code: occ?.salle_code ?? seance?.salle_code ?? null,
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
      const studentGroupIds = await getUserGroupIds(scopedEtudiantId);
      statsByModule = await Promise.all(
        allModuleIds.map((modId) =>
          computeModuleAbsenceStats(scopedEtudiantId, modId, {
            modulesList,
            seancesList,
            presencesList,
            groupIds: studentGroupIds,
            groupesList,
          })
        )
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
 * GET /api/presences/seances/:seanceId/roster
 * Returns the pre-filled group/section student roster for a seance with current status
 * and per-student module attendance stats (NO grades). (P-01)
 */
router.get(
  '/seances/:seanceId/roster',
  authenticateJWT,
  requireRoleOrDelegated('VIEW_ATTENDANCE_PROGRES', ROLES.A2_ENSEIGNANT, ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN),
  async (req: Request<{ seanceId: string }>, res: Response, next: NextFunction) => {
    try {
      const { seanceId } = req.params;
      const requestedOccId =
        typeof req.query.occurrence_id === 'string' ? req.query.occurrence_id.trim() : null;

      const [
        seance,
        modulesList,
        deptsList,
        groupesList,
        inscriptionsList,
        usersList,
        presencesList,
        seancesList,
        occurrencesList,
      ] = await Promise.all([
        findSeance(seanceId),
        loadModules(),
        loadDepartements(),
        loadGroupes(),
        loadInscriptions(),
        loadUsers(),
        loadPresences(),
        loadSeances(),
        loadOccurrences(),
      ]);

      if (!seance) {
        return res.status(404).json({ error: `Séance '${seanceId}' introuvable` });
      }

      const moduleMap = new Map(modulesList.map((m) => [m.id, m]));
      const deptMap = new Map(deptsList.map((d) => [d.id, d]));
      const access = canStaffAccessSeance(req.user!, seance, moduleMap, deptMap);
      if (!access.ok) {
        return res.status(403).json({ error: access.error });
      }

      const seanceOccurrences = occurrencesList
        .filter((o) => o.seance_id === seanceId && o.statut !== 'ANNULEE')
        .sort((a, b) => a.date_seance.localeCompare(b.date_seance));

      const targetOccurrenceId = await resolveTargetOccurrenceId(seanceId, requestedOccId);
      const enrolledIds = await getSeanceRecipientStudentIds(seance, groupesList, inscriptionsList);
      const userMap = new Map(usersList.map((u) => [u.id, u]));
      const groupMap = new Map(groupesList.map((g) => [g.id, g]));

      const studentGroupIdsMap = new Map<string, string[]>();
      for (const ins of inscriptionsList) {
        const list = studentGroupIdsMap.get(ins.etudiant_id) ?? [];
        list.push(ins.groupe_id);
        studentGroupIdsMap.set(ins.etudiant_id, list);
      }

      const currentPresenceMap = new Map<string, Presence>();
      for (const p of presencesList) {
        if (presenceMatchesSlot(p, seanceId, targetOccurrenceId)) {
          currentPresenceMap.set(p.etudiant_id, p);
        }
      }

      const students = await Promise.all(
        enrolledIds.map(async (studentId) => {
          const student = userMap.get(studentId);
          const groupIds = studentGroupIdsMap.get(studentId) ?? [];
          const primaryGroup = groupIds.length > 0 ? groupMap.get(groupIds[0]) : undefined;
          const presence = currentPresenceMap.get(studentId);

          const stats = await computeModuleAbsenceStats(studentId, seance.module_id, {
            modulesList,
            seancesList,
            presencesList,
            groupIds,
            groupesList,
          });

          return {
            etudiant_id: studentId,
            nom_complet: student?.nom_complet ?? 'Étudiant',
            matricule: student?.matricule ?? null,
            groupe_id: primaryGroup?.id ?? seance.groupe_id ?? null,
            groupe_code: primaryGroup?.code ?? null,
            statut: presence ? presence.statut : ('PENDING' as const),
            mode: presence?.mode ?? null,
            mode_saisie:
              presence?.mode_saisie ??
              (presence?.mode === 'QR_CODE' ? 'QR_DYNAMIQUE' : presence ? 'APPEL_ENSEIGNANT' : null),
            horodatage: presence?.horodatage ?? null,
            moduleStats: stats,
          };
        })
      );

      students.sort((a, b) => a.nom_complet.localeCompare(b.nom_complet, 'fr'));

      const summary = {
        total: students.length,
        present: students.filter((s) => s.statut === 'PRESENT').length,
        absent: students.filter((s) => s.statut === 'ABSENT').length,
        justified: students.filter((s) => s.statut === 'JUSTIFIE').length,
        pending: students.filter((s) => s.statut === 'PENDING').length,
      };

      const activeQr = await findActiveSessionQR(seanceId);

      return res.json({
        seance_id: seanceId,
        occurrence_id: targetOccurrenceId,
        occurrences: seanceOccurrences,
        qr_actif: Boolean(activeQr && seance.qr_actif !== false),
        students,
        summary,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /api/presences/summary
 * Returns module thresholds, groups, and per-student absence rates for N1 / N2 / N3 / A2.
 */
router.get(
  '/summary',
  authenticateJWT,
  requireRoleOrDelegated('VIEW_ATTENDANCE_PROGRES', ROLES.A2_ENSEIGNANT, ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = req.user!;
      const [modulesList, groupesList, seancesList, presencesList, usersList, inscriptionsList, deptsList] =
        await Promise.all([
          loadModules(),
          loadGroupes(),
          loadSeances(),
          loadPresences(),
          loadUsers(),
          loadInscriptions(),
          loadDepartements(),
        ]);

      const deptMap = new Map(deptsList.map((d) => [d.id, d]));
      const userMap = new Map(usersList.map((u) => [u.id, u]));

      const scopedModules = modulesList.filter((m) => {
        if (user.role === ROLES.N1_CHEF_DEPT && user.departement_id) {
          return m.departement_id === user.departement_id;
        }
        if (
          (user.role === ROLES.N2_DOYEN || user.role === ROLES.R2_ADJOINT) &&
          user.faculte_id
        ) {
          const dept = deptMap.get(m.departement_id);
          return dept?.faculte_id === user.faculte_id;
        }
        if (user.role === ROLES.A2_ENSEIGNANT) {
          return (
            m.enseignant_id === user.id ||
            m.responsable_id === user.id ||
            seancesList.some((s) => s.module_id === m.id && s.enseignant_id === user.id)
          );
        }
        return true;
      });

      const scopedGroups = groupesList.filter((g) => {
        if (user.role === ROLES.N1_CHEF_DEPT && user.departement_id) {
          return g.departement_id === user.departement_id;
        }
        if (
          (user.role === ROLES.N2_DOYEN || user.role === ROLES.R2_ADJOINT) &&
          user.faculte_id
        ) {
          const dept = deptMap.get(g.departement_id);
          return dept?.faculte_id === user.faculte_id;
        }
        return true;
      });

      // Evaluate all students who have presences or exceed threshold
      const studentGroupIdsMap = new Map<string, string[]>();
      for (const ins of inscriptionsList) {
        const list = studentGroupIdsMap.get(ins.etudiant_id) ?? [];
        list.push(ins.groupe_id);
        studentGroupIdsMap.set(ins.etudiant_id, list);
      }

      const seanceMap = new Map(seancesList.map((s) => [s.id, s]));
      const scopedModIds = new Set(scopedModules.map((m) => m.id));
      const candidatePairs = new Map<string, { etudiant_id: string; module_id: string }>();

      for (const p of presencesList) {
        const s = seanceMap.get(p.seance_id);
        if (s && scopedModIds.has(s.module_id)) {
          candidatePairs.set(`${p.etudiant_id}:${s.module_id}`, {
            etudiant_id: p.etudiant_id,
            module_id: s.module_id,
          });
        }
      }

      const studentAlerts: Array<
        AbsenceStats & {
          etudiant_id: string;
          etudiant_nom: string;
          etudiant_matricule: string | null;
          groupe_code: string | null;
        }
      > = [];

      const groupMap = new Map(groupesList.map((g) => [g.id, g]));

      for (const pair of candidatePairs.values()) {
        const groupIds = studentGroupIdsMap.get(pair.etudiant_id) ?? [];
        const stats = await computeModuleAbsenceStats(pair.etudiant_id, pair.module_id, {
          modulesList,
          seancesList,
          presencesList,
          groupIds,
          groupesList,
        });
        const student = userMap.get(pair.etudiant_id);
        const grp = groupIds[0] ? groupMap.get(groupIds[0]) : undefined;
        studentAlerts.push({
          ...stats,
          etudiant_id: pair.etudiant_id,
          etudiant_nom: student?.nom_complet ?? 'Étudiant',
          etudiant_matricule: student?.matricule ?? null,
          groupe_code: grp?.code ?? null,
        });
      }

      studentAlerts.sort(
        (a, b) =>
          Number(b.thresholdExceeded) - Number(a.thresholdExceeded) ||
          b.absentCount - a.absentCount ||
          b.totalAbsencesCount - a.totalAbsencesCount
      );

      return res.json({
        modules: scopedModules.map((m) => ({
          id: m.id,
          code: m.code,
          nom: m.nom ?? m.intitule ?? m.code,
          departement_id: m.departement_id,
          max_absences_non_justifiees: m.max_absences_non_justifiees ?? MAX_UNJUSTIFIED_ABSENCES,
          max_absences_totales: m.max_absences_totales ?? MAX_TOTAL_ABSENCES,
        })),
        groupes: scopedGroups,
        studentStats: studentAlerts,
        flaggedCount: studentAlerts.filter((s) => s.thresholdExceeded).length,
        seuilDepasseCount: studentAlerts.filter((s) => s.seuilDepasse).length,
        preavisCount: studentAlerts.filter((s) => s.preavisReached).length,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * PATCH /api/presences/modules/:moduleId/threshold
 * Updates module integer absence caps (default 3 unjustified / 5 total) if explicitly needed (N1_CHEF_DEPT only).
 */
router.patch(
  '/modules/:moduleId/threshold',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT),
  async (req: Request<{ moduleId: string }>, res: Response, next: NextFunction) => {
    try {
      const { moduleId } = req.params;
      const body = (req.body ?? {}) as {
        max_absences_non_justifiees?: unknown;
        max_absences_totales?: unknown;
      };

      const maxUnjustified =
        typeof body.max_absences_non_justifiees === 'number'
          ? Math.round(body.max_absences_non_justifiees)
          : MAX_UNJUSTIFIED_ABSENCES;
      const maxTotal =
        typeof body.max_absences_totales === 'number'
          ? Math.round(body.max_absences_totales)
          : MAX_TOTAL_ABSENCES;

      if (
        !Number.isFinite(maxUnjustified) ||
        maxUnjustified < 1 ||
        !Number.isFinite(maxTotal) ||
        maxTotal < maxUnjustified
      ) {
        return res.status(400).json({
          error:
            'max_absences_non_justifiees (>= 1) et max_absences_totales (>= non justifiées) doivent être valides',
        });
      }

      const modulesList = await loadModules();
      const targetModule = modulesList.find((m) => m.id === moduleId);
      if (!targetModule) {
        return res.status(404).json({ error: `Module '${moduleId}' introuvable` });
      }

      if (
        req.user!.departement_id &&
        targetModule.departement_id !== req.user!.departement_id
      ) {
        return res.status(403).json({
          error: "Accès refusé : ce module appartient à un autre département",
        });
      }

      targetModule.max_absences_non_justifiees = maxUnjustified;
      targetModule.max_absences_totales = maxTotal;

      const memModule = store.modules.find((m) => m.id === moduleId);
      if (memModule) {
        memModule.max_absences_non_justifiees = maxUnjustified;
        memModule.max_absences_totales = maxTotal;
      }

      if (isSupabaseActive() && supabaseAdmin) {
        try {
          await supabaseAdmin
            .from('modules')
            .update({
              max_absences_non_justifiees: maxUnjustified,
              max_absences_totales: maxTotal,
            })
            .eq('id', moduleId);
          invalidateCache('table:modules');
        } catch (err) {
          console.warn('[Presences] Supabase threshold update fallback to memory:', err);
        }
      }

      await logAudit({
        entiteType: 'MODULE',
        entiteId: moduleId,
        action: 'UPDATE_ABSENCE_LIMITS',
        acteurId: req.user!.id,
        details: {
          module_code: targetModule.code,
          max_absences_non_justifiees: maxUnjustified,
          max_absences_totales: maxTotal,
        },
      });

      return res.json({
        module: {
          id: targetModule.id,
          code: targetModule.code,
          nom: targetModule.nom ?? targetModule.intitule ?? targetModule.code,
          max_absences_non_justifiees: maxUnjustified,
          max_absences_totales: maxTotal,
        },
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /api/presences/export
 * Exports group deliberation attendance report in CSV or PDF (P-06 Bonus).
 */
router.get(
  '/export',
  authenticateJWT,
  requireRoleOrDelegated('VIEW_ATTENDANCE_PROGRES', ROLES.A2_ENSEIGNANT, ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const groupeId = typeof req.query.groupe_id === 'string' ? req.query.groupe_id.trim() : '';
      const moduleId = typeof req.query.module_id === 'string' ? req.query.module_id.trim() : '';
      const formatRaw = typeof req.query.format === 'string' ? req.query.format.trim().toLowerCase() : 'csv';
      const format = formatRaw === 'pdf' ? 'pdf' : 'csv';

      const [
        groupesList,
        modulesList,
        seancesList,
        presencesList,
        usersList,
        inscriptionsList,
        deptsList,
      ] = await Promise.all([
        loadGroupes(),
        loadModules(),
        loadSeances(),
        loadPresences(),
        loadUsers(),
        loadInscriptions(),
        loadDepartements(),
      ]);

      const deptMap = new Map(deptsList.map((d) => [d.id, d]));
      const targetGroup = groupeId
        ? groupesList.find((g) => g.id === groupeId)
        : groupesList.find((g) =>
            req.user!.departement_id ? g.departement_id === req.user!.departement_id : true
          ) ?? groupesList[0];

      if (!targetGroup) {
        return res.status(404).json({ error: 'Groupe cible introuvable' });
      }

      if (
        req.user!.role === ROLES.N1_CHEF_DEPT &&
        req.user!.departement_id &&
        targetGroup.departement_id !== req.user!.departement_id
      ) {
        return res.status(403).json({
          error: 'Accès refusé : ce groupe appartient à un autre département',
        });
      }

      if (
        (req.user!.role === ROLES.N2_DOYEN || req.user!.role === ROLES.R2_ADJOINT) &&
        req.user!.faculte_id
      ) {
        const dept = deptMap.get(targetGroup.departement_id);
        if (!dept || dept.faculte_id !== req.user!.faculte_id) {
          return res.status(403).json({
            error: 'Accès refusé : ce groupe appartient à une autre faculté',
          });
        }
      }

      const userMap = new Map(usersList.map((u) => [u.id, u]));
      const groupStudentIds = inscriptionsList
        .filter((ins) => ins.groupe_id === targetGroup.id)
        .map((ins) => ins.etudiant_id);

      const targetModules = moduleId
        ? modulesList.filter((m) => m.id === moduleId)
        : modulesList.filter((m) => m.departement_id === targetGroup.departement_id);

      const rows = [];
      for (const studentId of groupStudentIds) {
        const student = userMap.get(studentId);
        for (const mod of targetModules) {
          const stats = await computeModuleAbsenceStats(studentId, mod.id, {
            modulesList,
            seancesList,
            presencesList,
            groupIds: [targetGroup.id],
            groupesList,
          });
          rows.push({
            matricule: student?.matricule ?? '',
            nom_complet: student?.nom_complet ?? 'Étudiant',
            module_code: stats.module_code,
            total_seances: stats.totalSeances,
            present_count: stats.presentCount,
            justified_count: stats.justifiedCount,
            absent_count: stats.absentCount,
            total_absences_count: stats.totalAbsencesCount,
            max_unjustified: stats.maxUnjustified,
            max_total_absences: stats.maxTotalAbsences,
            threshold_exceeded: stats.thresholdExceeded,
          });
        }
      }

      if (format === 'pdf') {
        const dept = deptMap.get(targetGroup.departement_id);
        const modObj = moduleId ? modulesList.find((m) => m.id === moduleId) : null;
        const faculteNom =
          dept?.code === 'MATH'
            ? 'Faculté des Sciences'
            : (store.facultes[0]?.nom ?? 'Faculté de Technologie');
        const pdfBuffer = await generateGroupAttendanceReportPdf({
          faculte_nom: faculteNom,
          departement_nom: dept?.nom ?? 'Informatique',
          groupe_code: targetGroup.code,
          groupe_nom: targetGroup.nom,
          module_label: modObj ? `${modObj.code} - ${modObj.nom ?? modObj.intitule ?? ''}` : 'Tous les modules du département',
          generated_by: req.user!.nom_complet,
          generated_at: new Date().toISOString(),
          rows,
        });

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="rapport-assiduite-${targetGroup.code}.pdf"`
        );
        return res.status(200).send(pdfBuffer);
      }

      // CSV export with UTF-8 BOM for clean Excel/French/Arabic rendering
      const header = [
        'Matricule',
        'Etudiant',
        'Groupe',
        'Module',
        'Total Seances',
        'Presences',
        'Justifiees',
        'Absences Non Justifiees (/3)',
        'Total Absences (/5)',
        'Statut Jury',
      ].join(',');

      const escapeCsv = (val: string | number): string => {
        const str = String(val);
        if (/[",\n]/.test(str)) {
          return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
      };

      const csvLines = rows.map((r) =>
        [
          escapeCsv(r.matricule),
          escapeCsv(r.nom_complet),
          escapeCsv(targetGroup.code),
          escapeCsv(r.module_code),
          r.total_seances,
          r.present_count,
          r.justified_count,
          `${r.absent_count}/${r.max_unjustified}`,
          `${r.total_absences_count}/${r.max_total_absences}`,
          r.threshold_exceeded ? 'TRANSFERT CHEF DEPT' : 'CONFORME',
        ].join(',')
      );

      const csvContent = `\uFEFF${header}\n${csvLines.join('\n')}\n`;
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="rapport-assiduite-${targetGroup.code}.csv"`
      );
      return res.status(200).send(csvContent);
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/presences/scan
 * Student scans a rotating HMAC QR code to mark themselves PRESENT.
 * Enforces group membership, 20s + 5s grace window, and immediately rotates the QR
 * secret on each successful check-in (with 5s grace buffer for concurrent scans).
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

      if (!isStudentInSeanceSync(studentGroupIds, seance, groupesList, req.user!.id)) {
        await logAudit({
          entiteType: 'PRESENCE',
          entiteId: seanceId,
          action: 'QR_SCAN_REJECTED',
          acteurId: req.user!.id,
          details: { reason: 'NOT_ENROLLED_IN_SEANCE', seance_id: seanceId },
        });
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

      const verification = verifySessionTokenWithGrace(
        token,
        seanceId,
        activeSession.id,
        activeSession.nonce_secret
      );
      if (!verification.valid) {
        return res.status(403).json({
          error: verification.reason || 'QR Code invalide ou expiré',
        });
      }

      const targetOccurrenceId = activeSession.occurrence_id ?? null;
      const existingPresences = await loadPresences();
      const alreadyPresent = existingPresences.find(
        (p) =>
          p.etudiant_id === req.user!.id &&
          p.statut === 'PRESENT' &&
          presenceMatchesSlot(p, seanceId, targetOccurrenceId)
      );

      if (alreadyPresent) {
        await logAudit({
          entiteType: 'PRESENCE',
          entiteId: seanceId,
          action: 'QR_SCAN_REJECTED',
          acteurId: req.user!.id,
          details: { reason: 'DUPLICATE_SCAN', seance_id: seanceId },
        });
        return res.status(409).json({
          error: 'Scan refusé : votre présence a déjà été enregistrée pour cette séance (P-02 / RG-10)',
          alreadyCheckedIn: true,
        });
      }

      const presence = await upsertPresenceRecord({
        seance_id: seanceId,
        occurrence_id: targetOccurrenceId,
        etudiant_id: req.user!.id,
        statut: 'PRESENT',
        mode: 'QR_CODE',
        mode_saisie: 'QR_DYNAMIQUE',
        session_qr_id: activeSession.id,
        marque_par: req.user!.id,
      });

      // Immediately rotate the session secret on successful scan (with 5s grace buffer for concurrent scans)
      const previousSecret = activeSession.nonce_secret;
      const nextSecret = generateNonceSecret();
      registerGraceSecret(activeSession.id, previousSecret);
      activeSession.nonce_secret = nextSecret;

      const memSession = store.sessions_qr.find((s) => s.id === activeSession.id);
      if (memSession) {
        memSession.nonce_secret = nextSecret;
      }

      if (isSupabaseActive() && supabaseAdmin) {
        try {
          await supabaseAdmin
            .from('sessions_qr')
            .update({ nonce_secret: nextSecret })
            .eq('id', activeSession.id);
          invalidateCache('table:sessions_qr');
        } catch (err) {
          console.warn('[Presences] Supabase rotate nonce_secret warning:', err);
        }
      }

      const absenceStats = await recalculateModuleAbsenceAndAlert(
        req.user!.id,
        seance.module_id
      );

      await logAudit({
        entiteType: 'PRESENCE',
        entiteId: presence.id,
        action: 'QR_SCAN_PRESENT',
        acteurId: req.user!.id,
        details: {
          seance_id: seanceId,
          occurrence_id: targetOccurrenceId,
          session_qr_id: activeSession.id,
          qr_rotated: true,
        },
      });

      return res.status(200).json({
        presence,
        status: 'PRESENT',
        alreadyCheckedIn: false,
        qrRotated: true,
        absenceStats,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/presences/seances/:seanceId/finalize
 * Closes any active QR session on the seance and marks all unmarked enrolled students as ABSENT.
 */
router.post(
  '/seances/:seanceId/finalize',
  authenticateJWT,
  requireRole(ROLES.A2_ENSEIGNANT, ROLES.N1_CHEF_DEPT),
  async (req: Request<{ seanceId: string }>, res: Response, next: NextFunction) => {
    try {
      const { seanceId } = req.params;
      const requestedOccId =
        typeof (req.body as { occurrence_id?: unknown })?.occurrence_id === 'string'
          ? String((req.body as { occurrence_id?: string }).occurrence_id).trim()
          : null;

      const [seance, modulesList, deptsList] = await Promise.all([
        findSeance(seanceId),
        loadModules(),
        loadDepartements(),
      ]);

      if (!seance) {
        return res.status(404).json({ error: `Séance '${seanceId}' introuvable` });
      }

      if (!isSeancePublished(seance)) {
        return res.status(403).json({
          error: 'Impossible de clôturer une séance non publiée ou annulée',
        });
      }

      const access = canStaffAccessSeance(
        req.user!,
        seance,
        new Map(modulesList.map((m) => [m.id, m])),
        new Map(deptsList.map((d) => [d.id, d]))
      );
      if (!access.ok) {
        return res.status(403).json({ error: access.error });
      }

      if (await isSeanceOccurrenceCancelled(seanceId, requestedOccId)) {
        return res.status(403).json({
          error: 'Impossible de clôturer une séance non publiée ou annulée',
        });
      }

      const occurrenceId = await resolveTargetOccurrenceId(seanceId, requestedOccId);
      const summary = await finalizeSeanceAbsences({
        seance,
        occurrenceId,
        actorId: req.user!.id,
      });

      return res.status(200).json({
        seance_id: seanceId,
        occurrence_id: occurrenceId,
        ...summary,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * DELETE /api/presences/seances/:seanceId/student/:etudiantId
 * Withdraws a student's presence record (back to PENDING) so they become ABSENT if unrecorded at end.
 */
router.delete(
  '/seances/:seanceId/student/:etudiantId',
  authenticateJWT,
  requireRole(ROLES.A2_ENSEIGNANT, ROLES.N1_CHEF_DEPT),
  async (
    req: Request<{ seanceId: string; etudiantId: string }>,
    res: Response,
    next: NextFunction
  ) => {
    try {
      const { seanceId, etudiantId } = req.params;
      const requestedOccId =
        typeof req.query.occurrence_id === 'string' ? req.query.occurrence_id.trim() : null;

      const [seance, modulesList, deptsList] = await Promise.all([
        findSeance(seanceId),
        loadModules(),
        loadDepartements(),
      ]);

      if (!seance) {
        return res.status(404).json({ error: `Séance '${seanceId}' introuvable` });
      }

      const access = canStaffAccessSeance(
        req.user!,
        seance,
        new Map(modulesList.map((m) => [m.id, m])),
        new Map(deptsList.map((d) => [d.id, d]))
      );
      if (!access.ok) {
        return res.status(403).json({ error: access.error });
      }

      const occurrenceId = await resolveTargetOccurrenceId(seanceId, requestedOccId);
      const removed = await withdrawPresenceRecord({
        seance_id: seanceId,
        occurrence_id: occurrenceId,
        etudiant_id: etudiantId,
      });

      const absenceStats = await recalculateModuleAbsenceAndAlert(etudiantId, seance.module_id);

      await logAudit({
        entiteType: 'PRESENCE',
        entiteId: `${seanceId}:${etudiantId}`,
        action: 'WITHDRAW_PRESENCE',
        acteurId: req.user!.id,
        details: {
          seance_id: seanceId,
          occurrence_id: occurrenceId,
          etudiant_id: etudiantId,
          removed,
        },
      });

      return res.status(200).json({
        withdrawn: removed,
        statut: 'PENDING',
        absenceStats,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/presences/manual
 * Manual attendance marking (or withdrawal via PENDING) by Teacher (A2) or Chef (N1).
 */
router.post(
  '/manual',
  authenticateJWT,
  requireRole(ROLES.A2_ENSEIGNANT, ROLES.N1_CHEF_DEPT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = (req.body ?? {}) as {
        seance_id?: unknown;
        occurrence_id?: unknown;
        etudiant_id?: unknown;
        statut?: unknown;
        remarque?: unknown;
      };

      const seanceId = typeof body.seance_id === 'string' ? body.seance_id.trim() : '';
      const requestedOccId =
        typeof body.occurrence_id === 'string' ? body.occurrence_id.trim() : null;
      const etudiantId = typeof body.etudiant_id === 'string' ? body.etudiant_id.trim() : '';
      const statut = typeof body.statut === 'string' ? body.statut.trim().toUpperCase() : '';
      const remarque = typeof body.remarque === 'string' ? body.remarque.trim() : null;

      if (
        !seanceId ||
        !etudiantId ||
        (statut !== 'PENDING' && !VALID_PRESENCE_STATUTS.has(statut as Presence['statut']))
      ) {
        return res.status(400).json({
          error:
            'seance_id, etudiant_id et statut (PRESENT | ABSENT | JUSTIFIE | PENDING) sont requis',
        });
      }

      const [seance, student, modulesList, deptsList] = await Promise.all([
        findSeance(seanceId),
        findUserById(etudiantId),
        loadModules(),
        loadDepartements(),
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

      const access = canStaffAccessSeance(
        req.user!,
        seance,
        new Map(modulesList.map((m) => [m.id, m])),
        new Map(deptsList.map((d) => [d.id, d]))
      );
      if (!access.ok) {
        return res.status(403).json({ error: access.error });
      }

      const [targetStudentGroups, groupesList] = await Promise.all([
        getUserGroupIds(etudiantId),
        loadGroupes(),
      ]);
      if (!isStudentInSeanceSync(targetStudentGroups, seance, groupesList, etudiantId)) {
        return res.status(400).json({
          error: "L'étudiant n'est pas inscrit dans le groupe ou la section de cette séance",
        });
      }

      if (await isSeanceOccurrenceCancelled(seanceId, requestedOccId)) {
        return res.status(403).json({
          error: 'Séance annulée : prise de présence impossible',
        });
      }

      const occurrenceId = await resolveTargetOccurrenceId(seanceId, requestedOccId);

      if (statut === 'PENDING') {
        await withdrawPresenceRecord({
          seance_id: seanceId,
          occurrence_id: occurrenceId,
          etudiant_id: etudiantId,
        });
        const absenceStats = await recalculateModuleAbsenceAndAlert(etudiantId, seance.module_id);
        await logAudit({
          entiteType: 'PRESENCE',
          entiteId: `${seanceId}:${etudiantId}`,
          action: 'WITHDRAW_PRESENCE',
          acteurId: req.user!.id,
          details: { seance_id: seanceId, occurrence_id: occurrenceId, etudiant_id: etudiantId },
        });
        return res.status(200).json({
          withdrawn: true,
          statut: 'PENDING',
          absenceStats,
        });
      }

      const presence = await upsertPresenceRecord({
        seance_id: seanceId,
        occurrence_id: occurrenceId,
        etudiant_id: etudiantId,
        statut: statut as Presence['statut'],
        mode: 'WEB',
        mode_saisie: 'APPEL_ENSEIGNANT',
        marque_par: req.user!.id,
        remarque,
      });

      await markOccurrenceCompleted(seanceId, occurrenceId);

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
          occurrence_id: occurrenceId,
          etudiant_id: etudiantId,
          statut: presence.statut,
          absent_count: absenceStats.absentCount,
          total_absences_count: absenceStats.totalAbsencesCount,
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
 * POST /api/presences/manual/batch
 * Bulk roster attendance submission for a seance (P-01).
 */
router.post(
  '/manual/batch',
  authenticateJWT,
  requireRole(ROLES.A2_ENSEIGNANT, ROLES.N1_CHEF_DEPT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const body = (req.body ?? {}) as {
        seance_id?: unknown;
        occurrence_id?: unknown;
        entries?: unknown;
      };

      const seanceId = typeof body.seance_id === 'string' ? body.seance_id.trim() : '';
      const requestedOccId =
        typeof body.occurrence_id === 'string' ? body.occurrence_id.trim() : null;
      const entries = Array.isArray(body.entries) ? body.entries : [];

      if (!seanceId || entries.length === 0) {
        return res.status(400).json({
          error: 'seance_id et une liste non vide entries sont requis',
        });
      }

      const [seance, modulesList, deptsList, groupesList, inscriptionsList] = await Promise.all([
        findSeance(seanceId),
        loadModules(),
        loadDepartements(),
        loadGroupes(),
        loadInscriptions(),
      ]);

      if (!seance) {
        return res.status(404).json({ error: `Séance '${seanceId}' introuvable` });
      }
      if (!isSeancePublished(seance)) {
        return res.status(403).json({
          error: 'Séance non publiée ou annulée : prise de présence impossible',
        });
      }

      const access = canStaffAccessSeance(
        req.user!,
        seance,
        new Map(modulesList.map((m) => [m.id, m])),
        new Map(deptsList.map((d) => [d.id, d]))
      );
      if (!access.ok) {
        return res.status(403).json({ error: access.error });
      }

      const enrolledSet = new Set(
        await getSeanceRecipientStudentIds(seance, groupesList, inscriptionsList)
      );
      const occurrenceId = await resolveTargetOccurrenceId(seanceId, requestedOccId);

      let updatedCount = 0;
      let alertsTriggered = 0;

      for (const rawEntry of entries) {
        if (!rawEntry || typeof rawEntry !== 'object') continue;
        const item = rawEntry as { etudiant_id?: unknown; statut?: unknown; remarque?: unknown };
        const etudiantId = typeof item.etudiant_id === 'string' ? item.etudiant_id.trim() : '';
        const statut = typeof item.statut === 'string' ? item.statut.trim().toUpperCase() : '';
        if (!etudiantId || !enrolledSet.has(etudiantId)) continue;

        if (statut === 'PENDING') {
          await withdrawPresenceRecord({
            seance_id: seanceId,
            occurrence_id: occurrenceId,
            etudiant_id: etudiantId,
          });
          await recalculateModuleAbsenceAndAlert(etudiantId, seance.module_id);
          updatedCount += 1;
        } else if (VALID_PRESENCE_STATUTS.has(statut as Presence['statut'])) {
          await upsertPresenceRecord({
            seance_id: seanceId,
            occurrence_id: occurrenceId,
            etudiant_id: etudiantId,
            statut: statut as Presence['statut'],
            mode: 'WEB',
            mode_saisie: 'APPEL_ENSEIGNANT',
            marque_par: req.user!.id,
            remarque: typeof item.remarque === 'string' ? item.remarque.trim() : null,
          });
          const stats = await recalculateModuleAbsenceAndAlert(etudiantId, seance.module_id);
          if (stats.thresholdExceeded) alertsTriggered += 1;
          updatedCount += 1;
        }
      }

      if (updatedCount > 0) {
        await markOccurrenceCompleted(seanceId, occurrenceId);
      }

      await logAudit({
        entiteType: 'PRESENCE',
        entiteId: seanceId,
        action: 'BATCH_MANUAL_PRESENCE',
        acteurId: req.user!.id,
        details: {
          seance_id: seanceId,
          occurrence_id: occurrenceId,
          updated_count: updatedCount,
          alerts_triggered: alertsTriggered,
        },
      });

      return res.status(200).json({
        seance_id: seanceId,
        occurrence_id: occurrenceId,
        updatedCount,
        alertsTriggered,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/presences/sync-progres
 * Idempotently transmits finalized absences to the PROGRES mock (one unique message per absence) (P-08).
 */
router.post(
  '/sync-progres',
  authenticateJWT,
  requireRoleOrDelegated('VIEW_ATTENDANCE_PROGRES', ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const moduleId =
        typeof (req.body as { module_id?: unknown })?.module_id === 'string'
          ? String((req.body as { module_id?: string }).module_id).trim()
          : '';

      const [presencesList, seancesList, modulesList] = await Promise.all([
        loadPresences(),
        loadSeances(),
        loadModules(),
      ]);

      const seanceMap = new Map(seancesList.map((s) => [s.id, s]));
      const moduleMap = new Map(modulesList.map((m) => [m.id, m]));

      const targetAbsences = presencesList.filter((p) => {
        if (p.statut !== 'ABSENT') return false;
        const s = seanceMap.get(p.seance_id);
        if (!s) return false;
        if (moduleId && s.module_id !== moduleId) return false;
        if (req.user!.role === ROLES.N1_CHEF_DEPT && req.user!.departement_id) {
          const mod = moduleMap.get(s.module_id);
          if (mod && mod.departement_id !== req.user!.departement_id) return false;
        }
        return true;
      });

      let syncedCount = 0;
      let duplicateIgnoredCount = 0;
      let modeDegrade = false;

      for (const absence of targetAbsences) {
        const s = seanceMap.get(absence.seance_id);
        const mod = s ? moduleMap.get(s.module_id) : undefined;
        try {
          const response = await fetch(`${config.externalMocks.progresBaseUrl}/absences`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Idempotency-Key': `presence-${absence.id}`,
            },
            body: JSON.stringify({
              presence_id: absence.id,
              etudiant_id: absence.etudiant_id,
              seance_id: absence.seance_id,
              occurrence_id: absence.occurrence_id ?? null,
              module_id: s?.module_id ?? null,
              module_code: mod?.code ?? null,
              statut: absence.statut,
              horodatage: absence.horodatage,
            }),
            signal: AbortSignal.timeout(config.externalMocks.timeoutMs),
          });

          if (!response.ok) {
            modeDegrade = true;
            break;
          }
          const payload = (await response.json()) as { duplicateIgnored?: boolean };
          if (payload.duplicateIgnored) {
            duplicateIgnoredCount += 1;
          } else {
            syncedCount += 1;
          }
        } catch {
          modeDegrade = true;
          break;
        }
      }

      await logAudit({
        entiteType: 'PROGRES_SYNC',
        entiteId: moduleId || 'ALL',
        action: 'SYNC_FINALIZED_ABSENCES',
        acteurId: req.user!.id,
        details: {
          total_absences: targetAbsences.length,
          synced_count: syncedCount,
          duplicate_ignored_count: duplicateIgnoredCount,
          mode_degrade: modeDegrade,
        },
      });

      return res.status(200).json({
        totalAbsences: targetAbsences.length,
        syncedCount,
        duplicateIgnoredCount,
        modeDegrade,
      });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
