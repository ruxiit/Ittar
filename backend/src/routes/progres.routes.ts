import { Router } from 'express';
import { ROLES } from '../data/store.js';
import {
  authenticateJWT,
  requireRoleOrDelegated,
} from '../middleware/auth.middleware.js';
import { flushPendingProgresSyncs, getProgresSyncState } from '../services/progres.service.js';

const router = Router();

/**
 * GET /api/progres/sync
 * Governance view of the PROGRES absence-case synchronization (P-08):
 * how many cases are pending a retry and how many the test environment received.
 */
router.get(
  '/sync',
  authenticateJWT,
  requireRoleOrDelegated('VIEW_ATTENDANCE_PROGRES', ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN),
  (_req, res) => {
    res.json(getProgresSyncState());
  }
);

/**
 * POST /api/progres/sync/retry
 * Retries every queued absence case with the SAME Idempotency-Key, so a case
 * already delivered is acknowledged as a duplicate and never created twice.
 */
router.post(
  '/sync/retry',
  authenticateJWT,
  requireRoleOrDelegated('VIEW_ATTENDANCE_PROGRES', ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN),
  async (_req, res, next) => {
    try {
      const result = await flushPendingProgresSyncs();
      res.json({ ...result, ...getProgresSyncState() });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
