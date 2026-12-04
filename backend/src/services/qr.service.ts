import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import config from '../../config/index.js';

export interface RotatingTokenPayload {
  token: string;
  step: number;
  windowSeconds: number;
  graceSeconds: number;
  expiresInSeconds: number;
  validUntil: string;
}

export interface TokenVerificationResult {
  valid: boolean;
  reason?: string;
}

const windowSeconds = config.auth.qrWindowSeconds;
const graceSeconds = config.auth.qrGraceSeconds;

interface GraceSecretEntry {
  secret: string;
  expiresAtMs: number;
}

const sessionGraceSecrets = new Map<string, GraceSecretEntry[]>();

/**
 * Registers a superseded nonce secret in a short grace buffer (default 5s) so simultaneous
 * classroom scans never fail when the QR rotates immediately after another student scans.
 */
export function registerGraceSecret(
  sessionId: string,
  oldSecret: string,
  nowMs: number = Date.now(),
  graceMs: number = graceSeconds * 1000
): void {
  if (!sessionId || !oldSecret) return;
  const existing = (sessionGraceSecrets.get(sessionId) ?? []).filter(
    (entry) => entry.expiresAtMs > nowMs
  );
  existing.push({ secret: oldSecret, expiresAtMs: nowMs + graceMs });
  // Keep at most 10 recent rotated secrets per active session
  sessionGraceSecrets.set(sessionId, existing.slice(-10));
}

export function clearGraceSecrets(sessionId: string): void {
  sessionGraceSecrets.delete(sessionId);
}

/**
 * Verifies a scanned token against the current session secret (20s window + 5s step grace)
 * AND any recently rotated secret still within the post-scan grace window.
 */
export function verifySessionTokenWithGrace(
  token: string,
  seanceId: string,
  sessionId: string,
  currentSecret: string,
  nowMs: number = Date.now()
): TokenVerificationResult {
  const primary = verifyRotatingToken(token, seanceId, currentSecret, nowMs);
  if (primary.valid) {
    return primary;
  }

  const graceEntries = sessionGraceSecrets.get(sessionId);
  if (graceEntries && graceEntries.length > 0) {
    const activeEntries = graceEntries.filter((entry) => entry.expiresAtMs >= nowMs);
    if (activeEntries.length !== graceEntries.length) {
      if (activeEntries.length === 0) {
        sessionGraceSecrets.delete(sessionId);
      } else {
        sessionGraceSecrets.set(sessionId, activeEntries);
      }
    }

    for (const entry of activeEntries) {
      const check = verifyRotatingToken(token, seanceId, entry.secret, nowMs);
      if (check.valid) {
        return { valid: true };
      }
    }
  }

  return primary;
}

/**
 * Generates a cryptographically random hex nonce secret for a QR session.
 */
export function generateNonceSecret(): string {
  return randomBytes(16).toString('hex');
}

/**
 * Computes the HMAC-SHA256 hex digest for a given session step.
 */
export function computeStepToken(seanceId: string, secret: string, step: number): string {
  const key = `${config.auth.qrHmacSecret}:${secret}`;
  const message = `${seanceId}:${step}`;
  return createHmac('sha256', key).update(message).digest('hex');
}

/**
 * Generates the active rotating token and expiration metadata for the current time window.
 */
export function generateRotatingToken(
  seanceId: string,
  secret: string,
  nowMs: number = Date.now()
): RotatingTokenPayload {
  const nowSeconds = Math.floor(nowMs / 1000);
  const step = Math.floor(nowSeconds / windowSeconds);
  const stepEndSeconds = (step + 1) * windowSeconds;
  const expiresInSeconds = Math.max(1, stepEndSeconds - nowSeconds);
  const validUntil = new Date(stepEndSeconds * 1000).toISOString();
  const token = computeStepToken(seanceId, secret, step);

  return {
    token,
    step,
    windowSeconds,
    graceSeconds,
    expiresInSeconds,
    validUntil,
  };
}

/**
 * Compares two strings in constant time using equal-length buffers.
 */
function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

/**
 * Verifies a scanned rotating QR token against the current 20s step
 * and allows the previous step only during the 5s grace window.
 */
export function verifyRotatingToken(
  token: string,
  seanceId: string,
  secret: string,
  nowMs: number = Date.now()
): TokenVerificationResult {
  if (!token || typeof token !== 'string') {
    return { valid: false, reason: 'Jeton QR manquant' };
  }

  const normalizedToken = token.trim().toLowerCase();
  const nowSeconds = Math.floor(nowMs / 1000);
  const currentStep = Math.floor(nowSeconds / windowSeconds);

  const expectedCurrent = computeStepToken(seanceId, secret, currentStep);
  if (safeEqualStrings(normalizedToken, expectedCurrent)) {
    return { valid: true };
  }

  const elapsedInWindow = nowSeconds % windowSeconds;
  if (currentStep > 0) {
    const expectedPrevious = computeStepToken(seanceId, secret, currentStep - 1);
    const matchesPrevious = safeEqualStrings(normalizedToken, expectedPrevious);

    if (elapsedInWindow < graceSeconds) {
      if (matchesPrevious) {
        return { valid: true };
      }
    } else if (matchesPrevious) {
      return {
        valid: false,
        reason: `QR Code expiré : fenêtre de ${windowSeconds}s + ${graceSeconds}s de grâce dépassée`,
      };
    }
  }

  return {
    valid: false,
    reason: 'QR Code invalide ou expiré',
  };
}
