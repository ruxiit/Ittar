import type { NextFunction, Request, RequestHandler, Response } from 'express';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import config from '../../config/index.js';
import { ROLES } from '../data/store.js';
import { runWithAuditContext } from '../services/audit.service.js';
import {
  getActiveDelegationContextForUser,
  getDelegatedPermissionsForUser,
  hasAnyActiveDelegation,
  roleHoldsPermission,
  syncDelegationsFromSupabase,
} from '../services/delegation.service.js';
import type { AuthUser, DelegatablePermission, Role } from '../types/domain.js';

type DecodedAuthPayload = JwtPayload & Partial<AuthUser>;

/**
 * Verifies the Bearer JWT from the Authorization header, attaches req.user &
 * active N2 -> R2 delegation context, and binds the AsyncLocalStorage audit context.
 */
export async function authenticateJWT(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> {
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

    await syncDelegationsFromSupabase();

    const delegatedPermissions =
      payload.role === ROLES.R2_ADJOINT
        ? getDelegatedPermissionsForUser(payload.id)
        : [];

    req.user = {
      id: payload.id,
      email: payload.email,
      nom_complet: payload.nom_complet,
      role: payload.role,
      departement_id: payload.departement_id ?? null,
      faculte_id: payload.faculte_id ?? null,
      group_ids: Array.isArray(payload.group_ids) ? payload.group_ids : [],
      delegated_permissions: delegatedPermissions,
    };

    const delegation = getActiveDelegationContextForUser(req.user);
    req.delegationContext = delegation;

    return runWithAuditContext(
      {
        actorId: req.user.id,
        actorName: req.user.nom_complet,
        actorRole: req.user.role,
        delegation,
      },
      () => next()
    );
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
 * Restricts route access strictly to users whose canonical role is in the allowed list.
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

/**
 * Allows access to the listed canonical roles OR to R2_ADJOINT when N2_DOYEN
 * has actively delegated at least one of the required permissions (and N2 holds it).
 */
export function requireRoleOrDelegated(
  requiredPermission: DelegatablePermission | DelegatablePermission[],
  ...roles: Array<Role | Role[]>
): RequestHandler {
  const allowedRoles: Role[] = roles.flat();
  const perms = Array.isArray(requiredPermission)
    ? requiredPermission
    : [requiredPermission];

  return (req: Request, res: Response, next: NextFunction) => {
    const user = req.user;
    if (!user) {
      return res.status(401).json({ error: 'Authentification requise' });
    }
    if (allowedRoles.includes(user.role)) {
      return next();
    }
    if (
      user.role === ROLES.R2_ADJOINT &&
      perms.some((p) => roleHoldsPermission(ROLES.N2_DOYEN, p)) &&
      hasAnyActiveDelegation(user.id, perms)
    ) {
      return next();
    }
    return res.status(403).json({
      error:
        user.role === ROLES.R2_ADJOINT
          ? 'Accès refusé : cette permission R2 n’a pas été déléguée par le Doyen (N2).'
          : 'Accès refusé : rôle insuffisant',
    });
  };
}

export function userHasDelegatedOrRole(
  user: AuthUser | undefined,
  allowedRoles: Role[],
  requiredPermissions: DelegatablePermission[]
): boolean {
  if (!user) return false;
  if (allowedRoles.includes(user.role)) return true;
  if (user.role === ROLES.R2_ADJOINT) {
    return hasAnyActiveDelegation(user.id, requiredPermissions);
  }
  return false;
}
