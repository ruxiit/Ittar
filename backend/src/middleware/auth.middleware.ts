import type { NextFunction, Request, RequestHandler, Response } from 'express';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import config from '../../config/index.js';
import type { AuthUser, Role } from '../types/domain.js';

type DecodedAuthPayload = JwtPayload & Partial<AuthUser>;

/**
 * Verifies the Bearer JWT from the Authorization header and attaches req.user.
 */
export function authenticateJWT(
  req: Request,
  res: Response,
  next: NextFunction
): Response | void {
  const authHeader = req.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error: 'Authentification requise : jeton Bearer manquant',
    });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({
      error: 'Authentification requise : jeton vide',
    });
  }

  try {
    const decoded = jwt.verify(token, config.auth.jwtSecret);
    if (typeof decoded === 'string' || !decoded) {
      return res.status(401).json({
        error: 'Jeton d’authentification invalide',
      });
    }

    const payload = decoded as DecodedAuthPayload;
    if (!payload.id || !payload.email || !payload.nom_complet || !payload.role) {
      return res.status(401).json({
        error: 'Jeton d’authentification invalide',
      });
    }

    req.user = {
      id: payload.id,
      email: payload.email,
      nom_complet: payload.nom_complet,
      role: payload.role,
      departement_id: payload.departement_id ?? null,
      faculte_id: payload.faculte_id ?? null,
      group_ids: Array.isArray(payload.group_ids) ? payload.group_ids : [],
    };
    return next();
  } catch (err) {
    const errorName = err instanceof Error ? err.name : '';
    const message =
      errorName === 'TokenExpiredError'
        ? 'Session expirée : veuillez vous reconnecter'
        : 'Jeton d’authentification invalide';
    return res.status(401).json({ error: message });
  }
}

/**
 * Restricts route access to users whose role is in the allowed list.
 */
export function requireRole(...roles: Array<Role | Role[]>): RequestHandler {
  const allowedRoles: Role[] = roles.flat();
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'Accès refusé : rôle insuffisant',
      });
    }
    return next();
  };
}
