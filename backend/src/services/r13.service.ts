import config from '../../config/index.js';

export type R13AvailabilityStatus = 'AVAILABLE' | 'MAINTENANCE' | 'NOT_FOUND' | 'MODE_DEGRADE';

export interface R13AvailabilityResult {
  status: R13AvailabilityStatus;
  modeDegrade: boolean;
  room?: Record<string, unknown>;
  reason?: string;
}

const MODE_DEGRADE_REASON = 'R13 hors ligne ou délai > 2s dépassé';

/**
 * Checks real-time room availability against the R13 Rooms API with a strict 2s timeout.
 * Falls back to Mode Dégradé when R13 times out (>2000ms) or returns 503/network error.
 */
export async function checkRoomAvailability(
  salleCode: string,
  jourSemaine?: string,
  creneauHoraire?: string
): Promise<R13AvailabilityResult> {
  const params = new URLSearchParams();
  if (jourSemaine) params.set('jour_semaine', jourSemaine);
  if (creneauHoraire) params.set('creneau_horaire', creneauHoraire);
  const qs = params.toString();
  const url = `${config.externalMocks.r13BaseUrl}/rooms/${encodeURIComponent(salleCode)}/availability${qs ? `?${qs}` : ''}`;

  try {
    const response = await fetch(url, {
      method: 'GET',
      signal: AbortSignal.timeout(config.externalMocks.timeoutMs),
    });

    const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;

    if (response.status === 404) {
      return {
        status: 'NOT_FOUND',
        modeDegrade: false,
        reason:
          typeof payload.error === 'string'
            ? payload.error
            : `Salle '${salleCode}' introuvable dans R13`,
      };
    }

    if (response.status === 503 || response.status >= 500) {
      return {
        status: 'MODE_DEGRADE',
        modeDegrade: true,
        reason: MODE_DEGRADE_REASON,
      };
    }

    if (!response.ok) {
      return {
        status: 'NOT_FOUND',
        modeDegrade: false,
        reason:
          typeof payload.error === 'string'
            ? payload.error
            : `Erreur R13 (HTTP ${response.status})`,
      };
    }

    const statut = typeof payload.statut === 'string' ? payload.statut.toUpperCase() : '';
    const isAvailable = payload.available === true && statut !== 'MAINTENANCE' && statut !== 'INDISPONIBLE';

    if (!isAvailable) {
      return {
        status: 'MAINTENANCE',
        modeDegrade: false,
        room: payload,
        reason: 'Salle en maintenance (R13)',
      };
    }

    return {
      status: 'AVAILABLE',
      modeDegrade: false,
      room: payload,
    };
  } catch {
    return {
      status: 'MODE_DEGRADE',
      modeDegrade: true,
      reason: MODE_DEGRADE_REASON,
    };
  }
}
