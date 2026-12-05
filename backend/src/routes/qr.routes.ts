import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import QRCode from 'qrcode';
import config from '../../config/index.js';
import { supabaseAdmin } from '../../config/supabase.js';
import store, { ROLES, findRoomByCode, isSupabaseActive } from '../data/store.js';
import { authenticateJWT, requireRole } from '../middleware/auth.middleware.js';
import { logAudit } from '../services/audit.service.js';
import { invalidateCache } from '../services/data-cache.service.js';
import {
  clearGraceSecrets,
  generateNonceSecret,
  generateRotatingToken,
} from '../services/qr.service.js';
import { markOccurrenceCompleted } from '../services/teacher-absence.service.js';
import { isSeancePublished } from '../services/timetable-scope.service.js';
import type { Seance, SessionQR } from '../types/domain.js';
import {
  finalizeSeanceAbsences,
  findActiveSessionQR,
  findSeance,
  getSeanceLiveCheckedIn,
  isSeanceOccurrenceCancelled,
  resetSlotPresences,
  resolveTargetOccurrenceId,
  setSeanceQrActif,
} from './presences.routes.js';

const router = Router();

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
      // ignore invalid header URL
    }
  }
  return config.app.corsOrigin || 'http://localhost:3000';
}

async function buildQrResponse(
  seance: Seance,
  session: SessionQR,
  frontendOrigin: string = config.app.corsOrigin || 'http://localhost:3000'
) {
  const rotatingToken = generateRotatingToken(seance.id, session.nonce_secret);
  const cleanOrigin = frontendOrigin.replace(/\/+$/, '');
  const scanUrl = `${cleanOrigin}/portal?tab=attendance&qr_seance=${encodeURIComponent(seance.id)}&qr_token=${encodeURIComponent(rotatingToken.token)}`;
  const qrDataUrl = await QRCode.toDataURL(scanUrl, {
    width: 320,
    margin: 2,
    errorCorrectionLevel: 'M',
  });

  const live = await getSeanceLiveCheckedIn(seance, session.occurrence_id ?? null);

  return {
    session,
    qr: {
      ...rotatingToken,
      seanceId: seance.id,
      scanUrl,
      qrDataUrl,
    },
    occurrence_id: session.occurrence_id ?? null,
    checkedInStudents: live.checkedInStudents,
    totalEnrolled: live.totalEnrolled,
  };
}

/**
 * POST /api/seances/:id/qr/start
 * Starts or rotates a dynamic HMAC QR session for a seance (Teacher A2 only).
 */
router.post(
  '/:id/qr/start',
  authenticateJWT,
  requireRole(ROLES.A2_ENSEIGNANT),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const seanceId = req.params.id;
      const seance = await findSeance(seanceId);
      if (!seance) {
        return res.status(404).json({
          error: `Séance '${seanceId}' introuvable`,
        });
      }

      if (seance.enseignant_id !== req.user!.id) {
        return res.status(403).json({
          error: "Accès refusé : vous n'êtes pas l'enseignant affecté à cette séance",
        });
      }

      if (!isSeancePublished(seance)) {
        return res.status(403).json({
          error:
            seance.statut === 'ANNULEE'
              ? 'Impossible de démarrer un QR Code sur une séance annulée'
              : "Impossible de démarrer un QR Code : la séance est en brouillon (EDT non publié)",
        });
      }

      const room = await findRoomByCode(seance.salle_code);
      const roomStatut = (room?.statut_r13 ?? room?.statut ?? 'DISPONIBLE').toUpperCase();
      if (roomStatut === 'MAINTENANCE' || roomStatut === 'INDISPONIBLE') {
        return res.status(403).json({
          error: `Impossible de démarrer un QR Code : la séance est désactivée car la salle ${seance.salle_code} est en maintenance.`,
        });
      }

      const requestedOccId =
        typeof (req.body as { occurrence_id?: unknown })?.occurrence_id === 'string'
          ? String((req.body as { occurrence_id?: string }).occurrence_id).trim()
          : null;
      if (await isSeanceOccurrenceCancelled(seanceId, requestedOccId)) {
        return res.status(403).json({
          error: 'Impossible de démarrer un QR Code sur une séance annulée',
        });
      }
      const resetRoster = Boolean(
        (req.body as { reset_roster?: unknown })?.reset_roster
      );
      const occurrenceId = await resolveTargetOccurrenceId(seanceId, requestedOccId);

      if (resetRoster) {
        await resetSlotPresences(seanceId, occurrenceId);
      }

      const nowIso = new Date().toISOString();
      const expireIso = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

      // Close any previously active QR sessions for this seance
      for (const existing of store.sessions_qr) {
        if (existing.seance_id === seanceId && existing.active) {
          existing.active = false;
          existing.cloture_a = nowIso;
          clearGraceSecrets(existing.id);
        }
      }

      const newSession: SessionQR = {
        id: crypto.randomUUID(),
        seance_id: seanceId,
        occurrence_id: occurrenceId,
        enseignant_id: req.user!.id,
        nonce_secret: generateNonceSecret(),
        active: true,
        demarre_a: nowIso,
        expire_a: expireIso,
        cloture_a: null,
        created_at: nowIso,
      };

      if (isSupabaseActive() && supabaseAdmin) {
        try {
          await supabaseAdmin
            .from('sessions_qr')
            .update({ active: false, cloture_a: nowIso })
            .eq('seance_id', seanceId)
            .eq('active', true);

          const { data, error } = await supabaseAdmin
            .from('sessions_qr')
            .insert({
              id: newSession.id,
              seance_id: newSession.seance_id,
              occurrence_id: newSession.occurrence_id,
              enseignant_id: newSession.enseignant_id,
              nonce_secret: newSession.nonce_secret,
              active: newSession.active,
              demarre_a: newSession.demarre_a,
              expire_a: newSession.expire_a,
              cloture_a: newSession.cloture_a,
            })
            .select('*')
            .single();

          if (!error && data) {
            Object.assign(newSession, data);
          }
        } catch (err) {
          console.warn('[QR] Supabase start session fallback to memory:', err);
        }
      }

      store.sessions_qr.push(newSession);
      invalidateCache('table:sessions_qr');
      await setSeanceQrActif(seanceId, true);
      seance.qr_actif = true;
      await markOccurrenceCompleted(seanceId, occurrenceId);

      await logAudit({
        entiteType: 'SESSION_QR',
        entiteId: newSession.id,
        action: 'QR_START',
        acteurId: req.user!.id,
        details: {
          seance_id: seanceId,
          occurrence_id: occurrenceId,
          module_id: seance.module_id,
          groupe_id: seance.groupe_id,
        },
      });

      const payload = await buildQrResponse(seance, newSession, resolveFrontendOrigin(req));
      return res.status(200).json(payload);
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /api/seances/:id/qr/current
 * Returns the current rotating HMAC QR token and live checked-in student list (Teacher A2 only).
 */
router.get(
  '/:id/qr/current',
  authenticateJWT,
  requireRole(ROLES.A2_ENSEIGNANT),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const seanceId = req.params.id;
      const seance = await findSeance(seanceId);
      if (!seance) {
        return res.status(404).json({
          error: `Séance '${seanceId}' introuvable`,
        });
      }

      if (seance.enseignant_id !== req.user!.id) {
        return res.status(403).json({
          error: "Accès refusé : vous n'êtes pas l'enseignant affecté à cette séance",
        });
      }

      const activeSession = await findActiveSessionQR(seanceId);
      if (!activeSession) {
        if (seance.qr_actif) {
          await setSeanceQrActif(seanceId, false);
          seance.qr_actif = false;
        }
        return res.status(404).json({
          error: 'Aucune session QR active pour cette séance',
        });
      }

      const payload = await buildQrResponse(seance, activeSession, resolveFrontendOrigin(req));
      return res.status(200).json(payload);
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/seances/:id/qr/stop
 * Stops the active QR session for a seance (Teacher A2 only).
 * Optionally finalizes unmarked students as ABSENT when `finalizeAbsences: true`.
 */
router.post(
  '/:id/qr/stop',
  authenticateJWT,
  requireRole(ROLES.A2_ENSEIGNANT),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const seanceId = req.params.id;
      const seance = await findSeance(seanceId);
      if (!seance) {
        return res.status(404).json({
          error: `Séance '${seanceId}' introuvable`,
        });
      }

      if (seance.enseignant_id !== req.user!.id) {
        return res.status(403).json({
          error: "Accès refusé : vous n'êtes pas l'enseignant affecté à cette séance",
        });
      }

      const body = (req.body ?? {}) as {
        finalizeAbsences?: unknown;
        occurrence_id?: unknown;
      };
      const finalizeAbsences = body.finalizeAbsences === true;
      const requestedOccId =
        typeof body.occurrence_id === 'string' ? body.occurrence_id.trim() : null;

      const activeSession = await findActiveSessionQR(seanceId);
      const occurrenceId =
        activeSession?.occurrence_id ??
        (await resolveTargetOccurrenceId(seanceId, requestedOccId));

      const nowIso = new Date().toISOString();
      let stoppedSessionId: string | null = activeSession?.id ?? null;

      for (const session of store.sessions_qr) {
        if (session.seance_id === seanceId && session.active) {
          session.active = false;
          session.cloture_a = nowIso;
          stoppedSessionId = session.id;
          clearGraceSecrets(session.id);
        }
      }

      if (isSupabaseActive() && supabaseAdmin) {
        try {
          const { data } = await supabaseAdmin
            .from('sessions_qr')
            .update({ active: false, cloture_a: nowIso })
            .eq('seance_id', seanceId)
            .eq('active', true)
            .select('id');

          if (Array.isArray(data) && data.length > 0) {
            for (const row of data as Array<{ id: string }>) {
              clearGraceSecrets(row.id);
              if (!stoppedSessionId) stoppedSessionId = row.id;
            }
          }
          invalidateCache('table:sessions_qr');
        } catch (err) {
          console.warn('[QR] Supabase stop session fallback to memory:', err);
        }
      }

      await setSeanceQrActif(seanceId, false);
      seance.qr_actif = false;

      let finalizationSummary = null;
      if (finalizeAbsences) {
        finalizationSummary = await finalizeSeanceAbsences({
          seance,
          occurrenceId,
          actorId: req.user!.id,
        });
      }

      await logAudit({
        entiteType: 'SESSION_QR',
        entiteId: stoppedSessionId ?? seanceId,
        action: 'QR_STOP',
        acteurId: req.user!.id,
        details: {
          seance_id: seanceId,
          occurrence_id: occurrenceId,
          cloture_a: nowIso,
          finalized_absences: finalizeAbsences,
        },
      });

      return res.status(200).json({
        stopped: true,
        finalized: finalizationSummary,
      });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
