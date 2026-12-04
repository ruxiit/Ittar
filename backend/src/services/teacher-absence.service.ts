import crypto from 'node:crypto';
import { supabaseAdmin } from '../../config/supabase.js';
import { parseSlotToMinutes } from '../config/timetable.constants.js';
import store, { ROLES, isSupabaseActive } from '../data/store.js';
import type {
  DemandeRattrapage,
  EmploiDuTemps,
  Notification,
  Presence,
  Seance,
  SeanceOccurrence,
  SessionQR,
  TeacherAbsenceSignal,
} from '../types/domain.js';
import { logAudit } from './audit.service.js';
import { getSeanceEdtId } from './timetable-scope.service.js';

function getOccurrenceEndMs(occ: SeanceOccurrence): number | null {
  const dateStr = occ.date_seance?.slice(0, 10);
  if (!dateStr) return null;

  let endTime = occ.heure_fin?.trim();
  if (!endTime && occ.creneau_horaire) {
    const parsed = parseSlotToMinutes(occ.creneau_horaire);
    if (parsed) endTime = parsed.endStr;
  }
  if (!endTime) endTime = '17:30';

  const iso = `${dateStr}T${endTime.length === 5 ? `${endTime}:00` : endTime}`;
  const ts = Date.parse(iso);
  return Number.isNaN(ts) ? null : ts;
}

async function persistNotification(params: {
  destinataire_id: string;
  titre: string;
  message: string;
  severite: 'INFO' | 'WARNING' | 'URGENT';
  type: string;
  lien_action?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const nowIso = new Date().toISOString();
  const entry: Notification = {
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

  if (isSupabaseActive() && supabaseAdmin) {
    try {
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
        created_at: nowIso,
      });
    } catch (err) {
      console.warn('[TeacherAbsence] Supabase notification fallback to memory:', err);
    }
  }

  store.notifications.push(entry);
}

async function hasExistingTeacherAbsenceNotification(
  destinataireId: string,
  occurrenceId: string
): Promise<boolean> {
  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin
        .from('notifications')
        .select('id, metadata, type')
        .eq('destinataire_id', destinataireId)
        .eq('type', 'TEACHER_ABSENCE');
      if (!error && Array.isArray(data)) {
        const hit = data.some(
          (row) => (row as { metadata?: Record<string, unknown> }).metadata?.occurrence_id === occurrenceId
        );
        if (hit) return true;
      }
    } catch {
      // fallback to memory
    }
  }
  return store.notifications.some(
    (n) =>
      n.destinataire_id === destinataireId &&
      n.type === 'TEACHER_ABSENCE' &&
      n.metadata?.occurrence_id === occurrenceId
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

/**
 * Automatically scans elapsed scheduled occurrences (statut = PLANIFIEE whose end time has passed)
 * for missing teacher activity:
 * - No QR session started for that occurrence/date
 * - No attendance records for that occurrence/date
 * - No active W4 rattrapage/replacement request covering the seance
 *
 * Flags the occurrence as a detected teacher absence (SIGNALE), notifies the Chef de Département (N1)
 * and the teacher (A2) idempotently, and logs an immutable audit event.
 */
export async function detectTeacherAbsences(referenceNow: Date = new Date()): Promise<{
  scannedCount: number;
  newlyDetectedCount: number;
  signals: TeacherAbsenceSignal[];
}> {
  const nowMs = referenceNow.getTime();

  let seances: Seance[] = store.seances;
  let edts: EmploiDuTemps[] = store.emplois_du_temps;
  let occurrences: SeanceOccurrence[] = store.seance_occurrences;
  let qrSessions: SessionQR[] = store.sessions_qr;
  let presences: Presence[] = store.presences;
  let demandes: DemandeRattrapage[] = store.demandes_rattrapage;
  let modules = store.modules;
  let utilisateurs = store.utilisateurs;

  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const [sRes, eRes, oRes, qRes, pRes, dRes, mRes, uRes] = await Promise.all([
        supabaseAdmin.from('seances').select('*'),
        supabaseAdmin.from('emplois_du_temps').select('*'),
        supabaseAdmin.from('seance_occurrences').select('*'),
        supabaseAdmin.from('sessions_qr').select('*'),
        supabaseAdmin.from('presences').select('*'),
        supabaseAdmin.from('demandes_rattrapage').select('*'),
        supabaseAdmin.from('modules').select('*'),
        supabaseAdmin
          .from('utilisateurs')
          .select('id, email, nom_complet, role, matricule, departement_id, faculte_id, actif'),
      ]);
      if (!sRes.error && Array.isArray(sRes.data)) seances = sRes.data as Seance[];
      if (!eRes.error && Array.isArray(eRes.data)) edts = eRes.data as EmploiDuTemps[];
      if (!oRes.error && Array.isArray(oRes.data)) occurrences = oRes.data as SeanceOccurrence[];
      if (!qRes.error && Array.isArray(qRes.data)) qrSessions = qRes.data as SessionQR[];
      if (!pRes.error && Array.isArray(pRes.data)) presences = pRes.data as Presence[];
      if (!dRes.error && Array.isArray(dRes.data)) demandes = dRes.data as DemandeRattrapage[];
      if (!mRes.error && Array.isArray(mRes.data)) modules = mRes.data as typeof store.modules;
      if (!uRes.error && Array.isArray(uRes.data)) utilisateurs = uRes.data as typeof store.utilisateurs;
    } catch (err) {
      console.warn('[TeacherAbsence] Supabase detect load fallback to memory:', err);
    }
  }

  const seanceMap = new Map(seances.map((s) => [s.id, s]));
  const edtMap = new Map(edts.map((e) => [e.id, e]));
  const modMap = new Map(modules.map((m) => [m.id, m]));
  const userMap = new Map(utilisateurs.map((u) => [u.id, u]));

  let scannedCount = 0;
  let newlyDetectedCount = 0;

  for (const occ of occurrences) {
    if (occ.statut !== 'PLANIFIEE') continue;

    const seance = seanceMap.get(occ.seance_id);
    if (!seance || seance.archivee || (seance.statut !== 'PUBLIEE' && seance.statut !== 'RATTRAPAGE')) {
      continue;
    }

    const edtId = getSeanceEdtId(seance);
    const edt = edtId ? edtMap.get(edtId) : undefined;
    if (edt && edt.statut !== 'PUBLIE') continue;

    const endMs = getOccurrenceEndMs(occ);
    if (endMs === null || endMs > nowMs) continue;

    scannedCount += 1;

    const dateStr = occ.date_seance.slice(0, 10);
    const hasQr = qrSessions.some(
      (q) =>
        q.seance_id === occ.seance_id &&
        (q.occurrence_id === occ.id || (!q.occurrence_id && q.demarre_a?.slice(0, 10) === dateStr))
    );
    const hasPresence = presences.some(
      (p) =>
        p.seance_id === occ.seance_id &&
        (p.occurrence_id === occ.id || (!p.occurrence_id && p.horodatage?.slice(0, 10) === dateStr))
    );

    if (hasQr || hasPresence) {
      await markOccurrenceCompleted(occ.seance_id, occ.id);
      continue;
    }

    const hasRattrapage = demandes.some(
      (d) =>
        d.seance_origine_id === occ.seance_id &&
        d.statut !== 'REFUSEE'
    );

    const existingSignal = store.teacher_absences.find((t) => t.occurrence_id === occ.id);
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
    newlyDetectedCount += 1;

    await logAudit({
      entiteType: 'TEACHER_ABSENCE',
      entiteId: signal.id,
      action: 'AUTO_DETECT_TEACHER_ABSENCE',
      acteurId: null,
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
        if (!(await hasExistingTeacherAbsenceNotification(chef.id, occ.id))) {
          await persistNotification({
            destinataire_id: chef.id,
            titre: `Absence enseignant détectée — ${teacherName} (${moduleCode})`,
            message: `Aucune session QR ni prise de présence enregistrée pour ${teacherName} en ${moduleCode} le ${dateStr} (${occ.creneau_horaire}, ${occ.salle_code}).`,
            severite: 'WARNING',
            type: 'TEACHER_ABSENCE',
            lien_action: '/portal?tab=timetable',
            metadata: {
              signal_id: signal.id,
              occurrence_id: occ.id,
              seance_id: seance.id,
              enseignant_id: teacherId,
            },
          });
        }
      }

      if (!(await hasExistingTeacherAbsenceNotification(teacherId, occ.id))) {
        await persistNotification({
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
        });
      }
    }
  }

  const ordered = [...store.teacher_absences].sort((a, b) =>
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
