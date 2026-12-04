import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import QRCode from 'qrcode';
import { supabaseAdmin } from '../../config/supabase.js';
import store, { ROLES, findRoomByCode, isSupabaseActive } from '../data/store.js';
import { authenticateJWT, requireRole } from '../middleware/auth.middleware.js';
import { logAudit } from '../services/audit.service.js';
import { generateNonceSecret, generateRotatingToken } from '../services/qr.service.js';
import { isSeancePublished } from '../services/timetable-scope.service.js';
import type { Seance, SessionQR } from '../types/domain.js';

const router = Router();

async function findSeanceById(seanceId: string): Promise<Seance | null> {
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
      console.warn('[QR] Supabase findSeanceById fallback to memory:', err);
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
      console.warn('[QR] Supabase findActiveSessionQR fallback to memory:', err);
    }
  }

  const activeSessions = store.sessions_qr
    .filter((s) => s.seance_id === seanceId && s.active && new Date(s.expire_a).getTime() > nowMs)
    .sort((a, b) => new Date(b.demarre_a).getTime() - new Date(a.demarre_a).getTime());

  return activeSessions[0] ?? null;
}

async function buildQrResponse(seanceId: string, session: SessionQR) {
  const rotatingToken = generateRotatingToken(seanceId, session.nonce_secret);
  const qrPayload = JSON.stringify({
    seanceId,
    token: rotatingToken.token,
  });
  const qrDataUrl = await QRCode.toDataURL(qrPayload, {
    width: 280,
    margin: 2,
    errorCorrectionLevel: 'M',
  });

  return {
    session,
    qr: {
      ...rotatingToken,
      seanceId,
      qrDataUrl,
    },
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
      const seance = await findSeanceById(seanceId);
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
          error: seance.archivee
            ? 'Impossible de démarrer un QR Code : cette séance appartient à une version archivée'
            : seance.statut === 'ANNULEE'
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

      const nowIso = new Date().toISOString();
      const expireIso = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

      // Close any previously active QR sessions for this seance
      for (const existing of store.sessions_qr) {
        if (existing.seance_id === seanceId && existing.active) {
          existing.active = false;
          existing.cloture_a = nowIso;
        }
      }

      const newSession: SessionQR = {
        id: crypto.randomUUID(),
        seance_id: seanceId,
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

      // Update in-memory seance flag
      const memSeance = store.seances.find((s) => s.id === seanceId);
      if (memSeance) {
        memSeance.qr_actif = true;
      }
      seance.qr_actif = true;

      await logAudit({
        entiteType: 'SESSION_QR',
        entiteId: newSession.id,
        action: 'QR_START',
        acteurId: req.user!.id,
        details: {
          seance_id: seanceId,
          module_id: seance.module_id,
          groupe_id: seance.groupe_id,
        },
      });

      const payload = await buildQrResponse(seanceId, newSession);
      return res.status(200).json(payload);
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /api/seances/:id/qr/current
 * Returns the current 20-second rotating HMAC QR token for an active session (Teacher A2 only).
 */
router.get(
  '/:id/qr/current',
  authenticateJWT,
  requireRole(ROLES.A2_ENSEIGNANT),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const seanceId = req.params.id;
      const seance = await findSeanceById(seanceId);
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
        return res.status(404).json({
          error: 'Aucune session QR active pour cette séance',
        });
      }

      const payload = await buildQrResponse(seanceId, activeSession);
      return res.status(200).json(payload);
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * POST /api/seances/:id/qr/stop
 * Stops the active QR session for a seance (Teacher A2 only).
 */
router.post(
  '/:id/qr/stop',
  authenticateJWT,
  requireRole(ROLES.A2_ENSEIGNANT),
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const seanceId = req.params.id;
      const seance = await findSeanceById(seanceId);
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

      const nowIso = new Date().toISOString();
      let stoppedSessionId: string | null = null;

      for (const session of store.sessions_qr) {
        if (session.seance_id === seanceId && session.active) {
          session.active = false;
          session.cloture_a = nowIso;
          stoppedSessionId = session.id;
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

          if (Array.isArray(data) && data.length > 0 && !stoppedSessionId) {
            stoppedSessionId = (data[0] as { id: string }).id;
          }
        } catch (err) {
          console.warn('[QR] Supabase stop session fallback to memory:', err);
        }
      }

      const memSeance = store.seances.find((s) => s.id === seanceId);
      if (memSeance) {
        memSeance.qr_actif = false;
      }
      seance.qr_actif = false;

      await logAudit({
        entiteType: 'SESSION_QR',
        entiteId: stoppedSessionId ?? seanceId,
        action: 'QR_STOP',
        acteurId: req.user!.id,
        details: {
          seance_id: seanceId,
          cloture_a: nowIso,
        },
      });

      return res.status(200).json({ stopped: true });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
