import crypto from 'node:crypto';
import { supabaseAdmin } from '../../config/supabase.js';
import { parseSlotToMinutes } from '../config/timetable.constants.js';
import store, { ROLES, isSupabaseActive } from '../data/store.js';
import type {
  DemandeRattrapage,
  Notification,
  Presence,
  SeanceOccurrence,
  SessionQR,
  TeacherAbsenceSignal,
} from '../types/domain.js';
import { logAudit } from './audit.service.js';
import { CACHE_TTL, cachedQuery, invalidateCache } from './data-cache.service.js';
import {
  loadCachedOccurrences,
  loadTimetableContext,
  type FullTimetableContext,
} from './timetable-data.service.js';
import { getSeanceEdtId } from './timetable-scope.service.js';

function getOccurrenceStartPlus15Ms(occ: SeanceOccurrence): number | null {
  const dateStr = occ.date_seance?.slice(0, 10);
  if (!dateStr) return null;

  let startTime = occ.heure_debut?.trim();
  if (!startTime && occ.creneau_horaire) {
    const parsed = parseSlotToMinutes(occ.creneau_horaire);
    if (parsed) startTime = parsed.startStr;
  }
  if (!startTime) startTime = '08:00';

  const iso = `${dateStr}T${startTime.length === 5 ? `${startTime}:00` : startTime}`;
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return null;
  return ts + 15 * 60_000;
}

function buildNotificationEntry(params: {
  destinataire_id: string;
  titre: string;
  message: string;
  severite: 'INFO' | 'WARNING' | 'URGENT';
  type: string;
  lien_action?: string | null;
  metadata?: Record<string, unknown>;
}): Notification {
  const nowIso = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    destinataire_id: params.destinataire_id,
    titre: params.titre,
    message: params.message,
    type: params.type,
    severite: params.severite,
    lu: false,
    lue: false,
    lien_action: params.lien_action ?? '/portal?tab=timetable',
    metadata: params.metadata ?? {},
    lue_a: null,
    created_at: nowIso,
  };
}

async function loadExistingTeacherAbsenceNotificationKeys(): Promise<Set<string>> {
  const keys = new Set<string>();
  for (const n of store.notifications) {
    if (n.type === 'TEACHER_ABSENCE' && typeof n.metadata?.occurrence_id === 'string') {
      keys.add(`${n.destinataire_id}:${n.metadata.occurrence_id}`);
    }
  }

  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin
        .from('notifications')
        .select('destinataire_id, metadata')
        .eq('type', 'TEACHER_ABSENCE');
      if (!error && Array.isArray(data)) {
        for (const row of data as Array<{
          destinataire_id: string;
          metadata?: Record<string, unknown> | null;
        }>) {
          const occId = row.metadata?.occurrence_id;
          if (typeof occId === 'string') {
            keys.add(`${row.destinataire_id}:${occId}`);
          }
        }
      }
    } catch {
      // fallback to memory keys
    }
  }
  return keys;
}

async function loadCachedQrSessions(): Promise<SessionQR[]> {
  if (!isSupabaseActive() || !supabaseAdmin) return store.sessions_qr;
  const admin = supabaseAdmin;
  return cachedQuery(
    'table:sessions_qr',
    CACHE_TTL.DYNAMIC_MS,
    async () => {
      const { data, error } = await admin.from('sessions_qr').select('*');
      if (!error && Array.isArray(data)) return data as SessionQR[];
      return store.sessions_qr;
    },
    { staleMaxMs: CACHE_TTL.DYNAMIC_STALE_MS }
  );
}

async function loadCachedPresencesForAbsence(): Promise<Presence[]> {
  if (!isSupabaseActive() || !supabaseAdmin) return store.presences;
  const admin = supabaseAdmin;
  return cachedQuery(
    'table:presences',
    CACHE_TTL.DYNAMIC_MS,
    async () => {
      const { data, error } = await admin.from('presences').select('*');
      if (!error && Array.isArray(data)) return data as Presence[];
      return store.presences;
    },
    { staleMaxMs: CACHE_TTL.DYNAMIC_STALE_MS }
  );
}

async function loadCachedDemandesForAbsence(): Promise<DemandeRattrapage[]> {
  if (!isSupabaseActive() || !supabaseAdmin) return store.demandes_rattrapage;
  const admin = supabaseAdmin;
  return cachedQuery(
    'table:demandes_rattrapage',
    CACHE_TTL.DYNAMIC_MS,
    async () => {
      const { data, error } = await admin
        .from('demandes_rattrapage')
        .select('*')
        .order('soumis_a', { ascending: false });
      if (!error && Array.isArray(data)) return data as DemandeRattrapage[];
      return store.demandes_rattrapage;
    },
    { staleMaxMs: CACHE_TTL.DYNAMIC_STALE_MS }
  );
}

/**
 * Marks an occurrence EFFECTUEE when QR starts or attendance is recorded,
 * and closes any open SIGNALE teacher-absence signal for that occurrence.
 */
export async function markOccurrenceCompleted(
  seanceId: string,
  occurrenceId?: string | null
): Promise<void> {
  if (!occurrenceId) return;

  const occ = store.seance_occurrences.find(
    (o) => o.id === occurrenceId && o.seance_id === seanceId
  );
  if (occ && occ.statut === 'PLANIFIEE') {
    occ.statut = 'EFFECTUEE';
  }

  if (isSupabaseActive() && supabaseAdmin) {
    try {
      await supabaseAdmin
        .from('seance_occurrences')
        .update({ statut: 'EFFECTUEE' })
        .eq('id', occurrenceId)
        .eq('seance_id', seanceId)
        .eq('statut', 'PLANIFIEE');
      invalidateCache('table:seance_occurrences');
    } catch (err) {
      console.warn('[TeacherAbsence] Supabase markOccurrenceCompleted warning:', err);
    }
  }

  const nowIso = new Date().toISOString();
  const signal = store.teacher_absences.find((t) => t.occurrence_id === occurrenceId);
  if (signal && signal.statut === 'SIGNALE') {
    signal.statut = 'CLOTURE';
    signal.motif_resolution = 'Séance assurée (présence / QR enregistré)';
    signal.resolved_at = nowIso;
  }
}

/**
 * Updates any open teacher-absence signals for a seance when a W4 rattrapage/replacement is filed.
 */
export function linkRattrapageToTeacherAbsence(seanceId: string): void {
  for (const sig of store.teacher_absences) {
    if (sig.seance_id === seanceId && sig.statut === 'SIGNALE') {
      sig.statut = 'RATTRAPAGE_DEMANDE';
    }
  }
}

let lastSweepCompletedAt = 0;
let sweepInFlight: Promise<{
  scannedCount: number;
  newlyDetectedCount: number;
  signals: TeacherAbsenceSignal[];
}> | null = null;

/**
 * Returns cached/ordered teacher absence signals immediately if a sweep already ran within `maxAgeMs`,
 * otherwise runs a single coalesced detection sweep.
 */
export async function getTeacherAbsencesFast(
  preloadedCtx?: FullTimetableContext,
  maxAgeMs = 45_000
): Promise<{
  scannedCount: number;
  newlyDetectedCount: number;
  signals: TeacherAbsenceSignal[];
}> {
  if (
    process.env.ITTAR_TEST_MODE !== '1' &&
    lastSweepCompletedAt > 0 &&
    Date.now() - lastSweepCompletedAt < maxAgeMs
  ) {
    const ordered = [...store.teacher_absences].sort(
      (a, b) =>
        b.date_seance.localeCompare(a.date_seance) || b.detected_at.localeCompare(a.detected_at)
    );
    return {
      scannedCount: 0,
      newlyDetectedCount: 0,
      signals: ordered,
    };
  }
  return detectTeacherAbsences(new Date(Date.now() + store.demoClockOffsetMs), preloadedCtx);
}

/**
 * Automatically scans scheduled occurrences (statut = PLANIFIEE whose start + 15 min has passed — RG-14 / AE-02)
 * for missing teacher activity:
 * - No QR session started for that occurrence/date
 * - No attendance records for that occurrence/date
 * - No active W4 rattrapage/replacement request covering the seance
 *
 * Flags the occurrence as ABSENT_PRESUME / SIGNALE, notifies the Chef de Département (N1)
 * and the teacher (A2) idempotently, and logs an immutable audit event.
 */
export async function detectTeacherAbsences(
  referenceNow: Date = new Date(Date.now() + store.demoClockOffsetMs),
  preloadedCtx?: FullTimetableContext
): Promise<{
  scannedCount: number;
  newlyDetectedCount: number;
  signals: TeacherAbsenceSignal[];
}> {
  if (sweepInFlight && process.env.ITTAR_TEST_MODE !== '1') {
    return sweepInFlight;
  }

  const run = runDetectSweep(referenceNow, preloadedCtx).finally(() => {
    if (sweepInFlight === run) {
      sweepInFlight = null;
    }
  });

  if (process.env.ITTAR_TEST_MODE !== '1') {
    sweepInFlight = run;
  }
  return run;
}

async function runDetectSweep(
  referenceNow: Date,
  preloadedCtx?: FullTimetableContext
): Promise<{
  scannedCount: number;
  newlyDetectedCount: number;
  signals: TeacherAbsenceSignal[];
}> {
  const nowMs = referenceNow.getTime();

  const [ctx, occurrences, qrSessions, presences, demandes] = await Promise.all([
    preloadedCtx ? Promise.resolve(preloadedCtx) : loadTimetableContext(),
    loadCachedOccurrences(),
    loadCachedQrSessions(),
    loadCachedPresencesForAbsence(),
    loadCachedDemandesForAbsence(),
  ]);

  const seances = ctx.seances;
  const edts = ctx.edts;
  const modules = ctx.modules;
  const utilisateurs = ctx.utilisateurs;

  const seanceMap = new Map(seances.map((s) => [s.id, s]));
  const edtMap = new Map(edts.map((e) => [e.id, e]));
  const modMap = new Map(modules.map((m) => [m.id, m]));
  const userMap = new Map(utilisateurs.map((u) => [u.id, u]));

  const qrBySeance = new Map<string, SessionQR[]>();
  for (const q of qrSessions) {
    const list = qrBySeance.get(q.seance_id) ?? [];
    list.push(q);
    qrBySeance.set(q.seance_id, list);
  }

  const presencesBySeance = new Map<string, Presence[]>();
  for (const p of presences) {
    const list = presencesBySeance.get(p.seance_id) ?? [];
    list.push(p);
    presencesBySeance.set(p.seance_id, list);
  }

  const activeRattrapageSeances = new Set<string>();
  for (const d of demandes) {
    if (d.statut !== 'REFUSEE') {
      activeRattrapageSeances.add(d.seance_origine_id);
    }
  }

  const existingSignalsByOcc = new Map(store.teacher_absences.map((t) => [t.occurrence_id, t]));
  const pendingAuditLogs: Array<{ entiteId: string; details: Record<string, unknown> }> = [];
  const candidateNotifications: Array<{
    destinataire_id: string;
    occurrence_id: string;
    entry: Notification;
  }> = [];

  let scannedCount = 0;
  let newlyDetectedCount = 0;
  const completedOccUpdates: Array<{ seanceId: string; occId: string }> = [];

  for (const occ of occurrences) {
    if (occ.statut !== 'PLANIFIEE') continue;

    const seance = seanceMap.get(occ.seance_id);
    if (!seance || seance.archivee || (seance.statut !== 'PUBLIEE' && seance.statut !== 'RATTRAPAGE')) {
      continue;
    }

    const edtId = getSeanceEdtId(seance);
    const edt = edtId ? edtMap.get(edtId) : undefined;
    if (edt && edt.statut !== 'PUBLIE') continue;

    const detectThresholdMs = getOccurrenceStartPlus15Ms(occ);
    if (detectThresholdMs === null || detectThresholdMs > nowMs) continue;

    scannedCount += 1;

    const dateStr = occ.date_seance.slice(0, 10);
    const seanceQrs = qrBySeance.get(occ.seance_id) ?? [];
    const hasQr = seanceQrs.some(
      (q) =>
        q.occurrence_id === occ.id || (!q.occurrence_id && q.demarre_a?.slice(0, 10) === dateStr)
    );
    const seancePresences = presencesBySeance.get(occ.seance_id) ?? [];
    const hasPresence = seancePresences.some(
      (p) =>
        p.occurrence_id === occ.id || (!p.occurrence_id && p.horodatage?.slice(0, 10) === dateStr)
    );

    if (hasQr || hasPresence) {
      completedOccUpdates.push({ seanceId: occ.seance_id, occId: occ.id });
      continue;
    }

    const hasRattrapage = activeRattrapageSeances.has(occ.seance_id);
    const existingSignal = existingSignalsByOcc.get(occ.id);
    if (existingSignal) {
      if (hasRattrapage && existingSignal.statut === 'SIGNALE') {
        existingSignal.statut = 'RATTRAPAGE_DEMANDE';
      }
      continue;
    }

    const mod = modMap.get(seance.module_id);
    const deptId = edt?.departement_id ?? mod?.departement_id ?? '';
    const teacherId = occ.enseignant_id || seance.enseignant_id;
    const teacherName = userMap.get(teacherId)?.nom_complet ?? 'Enseignant';
    const moduleCode = mod?.code ?? 'MODULE';
    const nowIso = referenceNow.toISOString();

    const signal: TeacherAbsenceSignal = {
      id: crypto.randomUUID(),
      occurrence_id: occ.id,
      seance_id: seance.id,
      enseignant_id: teacherId,
      module_id: seance.module_id,
      departement_id: deptId,
      date_seance: dateStr,
      jour_semaine: occ.jour_semaine,
      creneau_horaire: occ.creneau_horaire,
      salle_code: occ.salle_code,
      statut: hasRattrapage ? 'RATTRAPAGE_DEMANDE' : 'SIGNALE',
      motif_resolution: null,
      resolu_par: null,
      detected_at: nowIso,
      resolved_at: null,
    };

    store.teacher_absences.push(signal);
    occ.statut = 'ABSENT_PRESUME';
    existingSignalsByOcc.set(occ.id, signal);
    newlyDetectedCount += 1;

    pendingAuditLogs.push({
      entiteId: signal.id,
      details: {
        occurrence_id: occ.id,
        seance_id: seance.id,
        enseignant_id: teacherId,
        module_code: moduleCode,
        date_seance: dateStr,
        creneau_horaire: occ.creneau_horaire,
        statut: signal.statut,
      },
    });

    if (signal.statut === 'SIGNALE') {
      const deptChefs = utilisateurs.filter(
        (u) =>
          u.role === ROLES.N1_CHEF_DEPT &&
          (!deptId || !u.departement_id || u.departement_id === deptId)
      );

      for (const chef of deptChefs) {
        candidateNotifications.push({
          destinataire_id: chef.id,
          occurrence_id: occ.id,
          entry: buildNotificationEntry({
            destinataire_id: chef.id,
            titre: `Enseignant absent présumé — ${teacherName} (${moduleCode})`,
            message: `Aucune session QR ni prise de présence enregistrée (+15 min) pour ${teacherName} en ${moduleCode} le ${dateStr} (${occ.creneau_horaire}, ${occ.salle_code}).`,
            severite: 'WARNING',
            type: 'TEACHER_ABSENCE',
            lien_action: '/portal?tab=timetable',
            metadata: {
              signal_id: signal.id,
              occurrence_id: occ.id,
              seance_id: seance.id,
              enseignant_id: teacherId,
            },
          }),
        });
      }

      candidateNotifications.push({
        destinataire_id: teacherId,
        occurrence_id: occ.id,
        entry: buildNotificationEntry({
          destinataire_id: teacherId,
          titre: `Séance non assurée détectée — ${moduleCode} (${dateStr})`,
          message: `Le créneau ${occ.creneau_horaire} en ${occ.salle_code} s'est terminé sans lancement de QR ni appel. Veuillez déposer une demande de rattrapage ou contacter votre département.`,
          severite: 'WARNING',
          type: 'TEACHER_ABSENCE',
          lien_action: '/portal?tab=timetable',
          metadata: {
            signal_id: signal.id,
            occurrence_id: occ.id,
            seance_id: seance.id,
          },
        }),
      });
    }
  }

  for (const item of completedOccUpdates) {
    await markOccurrenceCompleted(item.seanceId, item.occId);
  }

  if (pendingAuditLogs.length > 0) {
    if (isSupabaseActive() && supabaseAdmin) {
      try {
        const rows = pendingAuditLogs.slice(0, 100).map((a) => ({
          id: crypto.randomUUID(),
          entite_type: 'TEACHER_ABSENCE',
          entite_id: a.entiteId,
          action: 'AUTO_DETECT_TEACHER_ABSENCE',
          acteur_id: null,
          details: a.details,
          created_at: new Date().toISOString(),
        }));
        await supabaseAdmin.from('audit_logs').insert(rows);
        invalidateCache('table:audit_logs');
      } catch (err) {
        console.warn('[TeacherAbsence] Batch audit insert fallback:', err);
      }
    } else {
      for (const a of pendingAuditLogs) {
        await logAudit({
          entiteType: 'TEACHER_ABSENCE',
          entiteId: a.entiteId,
          action: 'AUTO_DETECT_TEACHER_ABSENCE',
          acteurId: null,
          details: a.details,
        });
      }
    }
  }

  if (candidateNotifications.length > 0) {
    const existingKeys = await loadExistingTeacherAbsenceNotificationKeys();
    const toInsert: Notification[] = [];
    for (const cand of candidateNotifications) {
      const key = `${cand.destinataire_id}:${cand.occurrence_id}`;
      if (!existingKeys.has(key)) {
        existingKeys.add(key);
        toInsert.push(cand.entry);
      }
    }

    if (toInsert.length > 0) {
      store.notifications.push(...toInsert);
      if (isSupabaseActive() && supabaseAdmin) {
        try {
          const rows = toInsert.slice(0, 100).map((entry) => ({
            id: entry.id,
            destinataire_id: entry.destinataire_id,
            titre: entry.titre,
            message: entry.message,
            type: entry.type,
            severite: entry.severite,
            lue: false,
            lien_action: entry.lien_action,
            metadata: entry.metadata,
            created_at: entry.created_at,
          }));
          await supabaseAdmin.from('notifications').insert(rows);
          invalidateCache('table:notifications');
        } catch (err) {
          console.warn('[TeacherAbsence] Batch notification insert fallback:', err);
        }
      }
    }
  }

  lastSweepCompletedAt = Date.now();

  const ordered = [...store.teacher_absences].sort(
    (a, b) =>
      b.date_seance.localeCompare(a.date_seance) || b.detected_at.localeCompare(a.detected_at)
  );

  return {
    scannedCount,
    newlyDetectedCount,
    signals: ordered,
  };
}

let schedulerStarted = false;

export function startTeacherAbsenceScheduler(): void {
  if (schedulerStarted || process.env.ITTAR_TEST_MODE === '1') return;
  schedulerStarted = true;

  const initialTimer = setTimeout(() => {
    void detectTeacherAbsences().catch((err) => {
      console.warn('[TeacherAbsence] Initial sweep error:', err);
    });
  }, 4000);
  initialTimer.unref();

  const interval = setInterval(() => {
    void detectTeacherAbsences().catch((err) => {
      console.warn('[TeacherAbsence] Periodic sweep error:', err);
    });
  }, 60_000);
  interval.unref();
}
