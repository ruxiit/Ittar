import config from '../../config/index.js';
import { supabaseAdmin } from '../../config/supabase.js';
import {
  hasIdempotencyKey,
  isSupabaseActive,
  progresAbsenceMessages,
  progresPendingSyncs,
  recordIdempotencyKey,
  store,
  type ProgresPendingSync,
} from '../data/store.js';

export interface ProgresSyncResult {
  synced: boolean;
  duplicateIgnored: boolean;
  queued: boolean;
  error?: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

/**
 * Receipt logic of the simulated PROGRES environment.
 * Exactly ONE message is stored per Idempotency-Key, so retries never duplicate
 * an absence case (P-08 acceptance criterion).
 */
export function receiveAbsenceCase(
  idempotencyKey: string,
  payload: Record<string, unknown>
): { status: number; body: Record<string, unknown> } {
  if (store.chaosState.progresOffline) {
    return { status: 503, body: { error: 'PROGRES hors ligne', modeDegrade: true } };
  }

  if (hasIdempotencyKey(idempotencyKey)) {
    return {
      status: 200,
      body: { synced: true, duplicateIgnored: true, idempotencyKey },
    };
  }

  recordIdempotencyKey(idempotencyKey);
  progresAbsenceMessages.push({
    idempotency_key: idempotencyKey,
    payload,
    received_at: nowIso(),
  });

  return {
    status: 200,
    body: { synced: true, duplicateIgnored: false, idempotencyKey },
  };
}

function queuePendingSync(
  idempotencyKey: string,
  payload: Record<string, unknown>,
  error: string
): ProgresPendingSync {
  const attemptsAt = nowIso();
  const existing = progresPendingSyncs.get(idempotencyKey);
  if (existing) {
    existing.attempts += 1;
    existing.last_error = error;
    existing.last_attempt_at = attemptsAt;
    return existing;
  }
  const entry: ProgresPendingSync = {
    idempotency_key: idempotencyKey,
    payload,
    attempts: 1,
    last_error: error,
    last_attempt_at: attemptsAt,
    created_at: attemptsAt,
  };
  progresPendingSyncs.set(idempotencyKey, entry);
  return entry;
}

/**
 * Sends one final absence case to PROGRES.
 *
 * The Idempotency-Key identifies the case itself (not the attempt), so a retry
 * after a timeout/503 is acknowledged as a duplicate instead of creating a
 * second absence record. Failed attempts are queued for a later retry.
 */
export async function syncAbsenceCase(
  idempotencyKey: string,
  payload: Record<string, unknown>
): Promise<ProgresSyncResult> {
  // Unit tests run the API on a random port, so the loopback HTTP call is not
  // reachable there: call the same receiver in-process (identical semantics).
  if (process.env.ITTAR_TEST_MODE === '1') {
    const receipt = receiveAbsenceCase(idempotencyKey, payload);
    if (receipt.status === 200) {
      progresPendingSyncs.delete(idempotencyKey);
      return {
        synced: true,
        duplicateIgnored: Boolean(receipt.body.duplicateIgnored),
        queued: false,
      };
    }
    const error = String(receipt.body.error ?? `HTTP ${receipt.status}`);
    queuePendingSync(idempotencyKey, payload, error);
    return { synced: false, duplicateIgnored: false, queued: true, error };
  }

  try {
    const response = await fetch(`${config.externalMocks.progresBaseUrl}/absences`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(config.externalMocks.timeoutMs),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      const error = `HTTP ${response.status}${text ? ` ${text}` : ''}`;
      queuePendingSync(idempotencyKey, payload, error);
      return { synced: false, duplicateIgnored: false, queued: true, error };
    }

    const data = (await response.json().catch(() => ({}))) as {
      duplicateIgnored?: boolean;
    };
    progresPendingSyncs.delete(idempotencyKey);
    return {
      synced: true,
      duplicateIgnored: Boolean(data?.duplicateIgnored),
      queued: false,
    };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    queuePendingSync(idempotencyKey, payload, error);
    return { synced: false, duplicateIgnored: false, queued: true, error };
  }
}

/** Retries every queued absence case (same Idempotency-Key → no duplicates). */
export async function flushPendingProgresSyncs(): Promise<{
  sent: number;
  failed: number;
  remaining: number;
}> {
  const snapshot = [...progresPendingSyncs.values()];
  let sent = 0;
  let failed = 0;

  for (const item of snapshot) {
    const result = await syncAbsenceCase(item.idempotency_key, item.payload);
    if (result.synced) {
      sent += 1;
      if (item.idempotency_key.startsWith('exclusion-')) {
        const decisionId = item.idempotency_key.slice('exclusion-'.length);
        const decision = store.decisions_exclusion.find((d) => d.id === decisionId);
        if (decision) {
          decision.progres_synced = true;
        }
        if (isSupabaseActive() && supabaseAdmin) {
          try {
            await supabaseAdmin
              .from('decisions_exclusion')
              .update({ progres_synced: true })
              .eq('id', decisionId);
          } catch (err) {
            console.warn('[PROGRES] Supabase progres_synced retry update fallback:', err);
          }
        }
      }
    } else {
      failed += 1;
    }
  }

  return { sent, failed, remaining: progresPendingSyncs.size };
}

export interface AbsenceCaseInput {
  presenceId: string;
  statut: string;
  source: string;
  etudiantId: string;
  etudiantMatricule?: string | null;
  etudiantNom?: string | null;
  moduleId: string;
  moduleCode?: string | null;
  seanceId: string;
  dateSeance?: string | null;
  creneauHoraire?: string | null;
  motifDecision?: string | null;
}

/** Deterministic key: one message per absence case, whatever the number of retries. */
export function absenceCaseKey(presenceId: string): string {
  return `absence-${presenceId}`;
}

export function buildAbsenceCasePayload(input: AbsenceCaseInput): Record<string, unknown> {
  return {
    type: 'ABSENCE_NON_JUSTIFIEE',
    case_id: absenceCaseKey(input.presenceId),
    presence_id: input.presenceId,
    seance_id: input.seanceId,
    etudiant_id: input.etudiantId,
    etudiant_matricule: input.etudiantMatricule ?? null,
    etudiant_nom: input.etudiantNom ?? null,
    module_id: input.moduleId,
    module_code: input.moduleCode ?? null,
    date_seance: input.dateSeance ?? null,
    creneau_horaire: input.creneauHoraire ?? null,
    statut: input.statut,
    source: input.source,
    motif_decision: input.motifDecision ?? null,
    emis_le: nowIso(),
  };
}

/** Synchronizes one final absence case and reports whether it is still queued. */
export async function syncFinalAbsenceCase(input: AbsenceCaseInput): Promise<ProgresSyncResult> {
  const key = absenceCaseKey(input.presenceId);
  return syncAbsenceCase(key, buildAbsenceCasePayload(input));
}

export function getProgresSyncState(): {
  pending: ProgresPendingSync[];
  pendingCount: number;
  receivedCount: number;
  progressOffline: boolean;
} {
  return {
    pending: [...progresPendingSyncs.values()],
    pendingCount: progresPendingSyncs.size,
    receivedCount: progresAbsenceMessages.length,
    progressOffline: store.chaosState.progresOffline,
  };
}
