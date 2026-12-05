import { Router, type NextFunction, type Request, type Response } from 'express';
import store, { ROLES } from '../data/store.js';
import { authenticateJWT, requireRole } from '../middleware/auth.middleware.js';
import {
  DELEGATION_CATALOG,
  canN2DelegatePermission,
  getActiveDelegationContextForUser,
  getActiveDelegationRecordForUser,
  getDelegatedPermissionsForUser,
  roleHoldsPermission,
  syncDelegationsFromSupabase,
  updateR2Delegation,
} from '../services/delegation.service.js';

const router = Router();

/**
 * GET /api/delegations/me
 * Returns the authenticated user's active delegated permissions (if R2_ADJOINT).
 */
router.get(
  '/me',
  authenticateJWT,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await syncDelegationsFromSupabase();
      const user = req.user!;
      const delegatedPermissions =
        user.role === ROLES.R2_ADJOINT ? getDelegatedPermissionsForUser(user.id) : [];
      const context = getActiveDelegationContextForUser(user);

      return res.json({
        role: user.role,
        delegatedPermissions,
        delegationContext: context,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /api/delegations
 * Strictly restricted to N2_DOYEN: lists the permission catalog (indicating which permissions N2 holds),
 * target R2_ADJOINT accounts, current active grants, and delegation traceability history.
 */
router.get(
  '/',
  authenticateJWT,
  requireRole(ROLES.N2_DOYEN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await syncDelegationsFromSupabase();
      const user = req.user!;

      const r2Users = store.utilisateurs
        .filter(
          (u) =>
            u.role === ROLES.R2_ADJOINT &&
            (!user.faculte_id || !u.faculte_id || u.faculte_id === user.faculte_id)
        )
        .map((u) => {
          const active = getActiveDelegationRecordForUser(u.id);
          const effectivePermissions = getDelegatedPermissionsForUser(u.id);
          return {
            id: u.id,
            email: u.email,
            nom_complet: u.nom_complet,
            matricule: u.matricule,
            faculte_id: u.faculte_id,
            delegation: active,
            delegatedPermissions: effectivePermissions,
          };
        });

      const primaryTarget = r2Users[0] ?? null;

      const catalog = DELEGATION_CATALOG.map((item) => ({
        key: item.key,
        category: item.category,
        heldByN2: roleHoldsPermission(ROLES.N2_DOYEN, item.key),
        delegableByN2: canN2DelegatePermission(item.key),
        heldByRoles: item.heldByRoles,
        nonDelegableReason: item.nonDelegableReason ?? null,
        label: item.label,
        description: item.description,
      }));

      const userMap = new Map(store.utilisateurs.map((u) => [u.id, u]));
      const recentTraceability = [...store.audit_logs]
        .filter(
          (entry) =>
            entry.entite_type === 'DELEGATION_R2' ||
            entry.details?.via_delegation === true ||
            entry.acteur_role === ROLES.R2_ADJOINT
        )
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
        .slice(0, 30)
        .map((entry) => {
          const actor = entry.acteur_id ? userMap.get(entry.acteur_id) : undefined;
          const details = (entry.details ?? {}) as Record<string, unknown>;
          return {
            id: entry.id,
            action: entry.action,
            entite_type: entry.entite_type,
            entite_id: entry.entite_id,
            acteur_id: entry.acteur_id,
            acteur_nom: actor?.nom_complet ?? (typeof details.acted_by_name === 'string' ? details.acted_by_name : null),
            acteur_role: entry.acteur_role ?? actor?.role ?? null,
            via_delegation: Boolean(details.via_delegation),
            delegated_from_nom:
              typeof details.delegated_from_name === 'string'
                ? details.delegated_from_name
                : null,
            motif: entry.motif ?? (typeof details.motif === 'string' ? details.motif : null),
            details: entry.details,
            created_at: entry.created_at,
          };
        });

      return res.json({
        catalog,
        r2Users,
        primaryTarget,
        delegatedPermissions: primaryTarget?.delegatedPermissions ?? [],
        recentTraceability,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * PUT /api/delegations/r2
 * Strictly restricted to N2_DOYEN: updates permissions delegated to R2_ADJOINT,
 * enforcing the condition that N2 actually holds each requested permission.
 */
router.put(
  '/r2',
  authenticateJWT,
  requireRole(ROLES.N2_DOYEN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await syncDelegationsFromSupabase();
      const body = (req.body ?? {}) as {
        delegatee_id?: unknown;
        permissions?: unknown;
        motif?: unknown;
      };

      const permissions = Array.isArray(body.permissions) ? body.permissions : [];
      const delegateeId =
        typeof body.delegatee_id === 'string' && body.delegatee_id.trim()
          ? body.delegatee_id.trim()
          : undefined;
      const motif = typeof body.motif === 'string' ? body.motif : null;

      const result = await updateR2Delegation({
        delegator: req.user!,
        delegateeId,
        permissions,
        motif,
      });

      if (!result.ok) {
        return res.status(result.status).json({
          error: result.error,
          rejectedPermissions: result.rejectedPermissions ?? [],
        });
      }

      return res.json({
        delegation: result.record,
        delegatedPermissions: result.permissions,
      });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
