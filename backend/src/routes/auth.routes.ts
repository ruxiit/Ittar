import { Router, type NextFunction, type Request, type Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import config from '../../config/index.js';
import { supabase } from '../../config/supabase.js';
import {
  DEMO_PRESETS,
  ROLES,
  findUserByEmail,
  getUserGroupIds,
  sanitizeUser,
} from '../data/store.js';
import { authenticateJWT } from '../middleware/auth.middleware.js';
import { logAudit } from '../services/audit.service.js';
import {
  getDelegatedPermissionsForUser,
  syncDelegationsFromSupabase,
} from '../services/delegation.service.js';
import type { AuthUser, DemoPreset, Utilisateur } from '../types/domain.js';

const router = Router();

/**
 * Builds a sanitized user payload and signs a JWT token.
 */
async function buildAuthResponse(
  user: Utilisateur
): Promise<{ token: string; user: AuthUser }> {
  await syncDelegationsFromSupabase();
  const groupIds = await getUserGroupIds(user.id);
  const basePayload = sanitizeUser(user, groupIds);
  const delegatedPermissions =
    user.role === ROLES.R2_ADJOINT ? getDelegatedPermissionsForUser(user.id) : [];
  const userPayload: AuthUser = {
    ...basePayload,
    delegated_permissions: delegatedPermissions,
  };
  const token = jwt.sign(basePayload, config.auth.jwtSecret, {
    expiresIn: config.auth.jwtExpiresIn,
  });
  return { token, user: userPayload };
}

function isDemoPreset(value: unknown): value is DemoPreset {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(DEMO_PRESETS, value);
}

/**
 * POST /api/auth/login
 * Authenticates a user using email and password against bcrypt hash.
 */
router.post('/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password } = (req.body ?? {}) as {
      email?: unknown;
      password?: unknown;
    };
    if (typeof email !== 'string' || !email || !password) {
      return res.status(401).json({
        error: 'Identifiants invalides : email et mot de passe requis',
      });
    }

    const user = await findUserByEmail(email);
    const passwordHash = user?.password_hash ?? user?.mot_de_passe_hash;
    if (!user) {
      return res.status(401).json({
        error: 'Identifiants invalides',
      });
    }

    let isPasswordValid = passwordHash
      ? await bcrypt.compare(String(password), passwordHash)
      : false;

    // Also allow authentication via Supabase Auth if configured
    if (!isPasswordValid && supabase) {
      const { data: authData, error: authErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password: String(password),
      });
      if (!authErr && authData?.user) {
        isPasswordValid = true;
      }
    }

    if (!isPasswordValid) {
      return res.status(401).json({
        error: 'Identifiants invalides',
      });
    }

    const authResult = await buildAuthResponse(user);
    await logAudit({
      entiteType: 'AUTH',
      entiteId: user.id,
      action: 'LOGIN',
      acteurId: user.id,
      details: { email: user.email, role: user.role },
    });

    return res.json(authResult);
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/auth/demo-switch
 * Issues a real JWT for one of the predefined hackathon demo personas.
 */
router.post('/demo-switch', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { preset } = (req.body ?? {}) as { preset?: unknown };
    const targetEmail = isDemoPreset(preset) ? DEMO_PRESETS[preset] : null;

    if (!targetEmail || !isDemoPreset(preset)) {
      return res.status(400).json({
        error: 'Preset démo inconnu',
        allowedPresets: Object.keys(DEMO_PRESETS),
      });
    }

    const user = await findUserByEmail(targetEmail, { includePasswordHash: false });
    if (!user) {
      return res.status(404).json({
        error: `Compte démo introuvable pour le preset ${preset}`,
      });
    }

    const authResult = await buildAuthResponse(user);
    await logAudit({
      entiteType: 'AUTH',
      entiteId: user.id,
      action: 'DEMO_SWITCH',
      acteurId: user.id,
      details: { preset, email: user.email, role: user.role },
    });

    return res.json({
      ...authResult,
      preset,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/auth/me
 * Returns the authenticated user decoded from the JWT.
 */
router.get('/me', authenticateJWT, (req: Request, res: Response) => {
  res.json({ user: req.user });
});

export default router;
