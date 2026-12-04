import { Router, type NextFunction, type Request, type Response } from 'express';
import { supabaseAdmin } from '../../config/supabase.js';
import store, { ROLES, isSupabaseActive } from '../data/store.js';
import { authenticateJWT, requireRole } from '../middleware/auth.middleware.js';
import type { AuditLog, Notification, Utilisateur } from '../types/domain.js';

export const auditRouter = Router();
export const notificationsRouter = Router();

function sortNewestFirst<T extends { created_at: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const timeA = Date.parse(a.created_at) || 0;
    const timeB = Date.parse(b.created_at) || 0;
    return timeB - timeA;
  });
}

function normalizeNotification(notification: Notification): Notification {
  const isRead = Boolean(notification.lue ?? notification.lu);
  return {
    ...notification,
    lue: isRead,
    lu: isRead,
  };
}

/**
 * GET /api/audit
 * Lists immutable audit_logs sorted newest-first, filterable by entite_type and entite_id,
 * enriched with acteur_nom and acteur_role.
 */
auditRouter.get(
  '/',
  authenticateJWT,
  requireRole(ROLES.N1_CHEF_DEPT, ROLES.N2_DOYEN, ROLES.N3_RECTORAT),
  async (req: Request, res: Response, next: NextFunction) => {
  try {
    const entiteType =
      typeof req.query.entite_type === 'string' && req.query.entite_type.trim()
        ? req.query.entite_type.trim().toUpperCase()
        : undefined;
    const entiteId =
      typeof req.query.entite_id === 'string' && req.query.entite_id.trim()
        ? req.query.entite_id.trim()
        : undefined;

    let logs: AuditLog[] = [];
    let users: Utilisateur[] = store.utilisateurs;
    let loadedFromSupabase = false;

    if (isSupabaseActive() && supabaseAdmin) {
      try {
        let query = supabaseAdmin
          .from('audit_logs')
          .select('*')
          .order('created_at', { ascending: false });

        if (entiteType) query = query.eq('entite_type', entiteType);
        if (entiteId) query = query.eq('entite_id', entiteId);

        const [logsRes, usersRes] = await Promise.all([
          query,
          supabaseAdmin.from('utilisateurs').select('id, nom_complet, role'),
        ]);

        if (!logsRes.error && Array.isArray(logsRes.data)) {
          logs = logsRes.data as AuditLog[];
          loadedFromSupabase = true;
        }
        if (!usersRes.error && Array.isArray(usersRes.data)) {
          users = usersRes.data as Utilisateur[];
        }
      } catch (err) {
        console.warn('[Audit] Supabase fetch fallback to memory:', err);
      }
    }

    if (!loadedFromSupabase) {
      logs = store.audit_logs.filter((entry) => {
        if (entiteType && entry.entite_type.toUpperCase() !== entiteType) return false;
        if (entiteId && entry.entite_id !== entiteId) return false;
        return true;
      });
    }

    const userMap = new Map(users.map((u) => [u.id, u]));
    const sorted = sortNewestFirst(logs).map((entry) => {
      const actor = entry.acteur_id ? userMap.get(entry.acteur_id) : undefined;
      return {
        ...entry,
        acteur_nom: actor?.nom_complet ?? null,
        acteur_role: entry.acteur_role ?? actor?.role ?? null,
      };
    });

    return res.json({
      logs: sorted,
      audit_logs: sorted,
      count: sorted.length,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/notifications
 * Lists notifications belonging to the authenticated user sorted newest-first, plus unreadCount.
 */
notificationsRouter.get(
  '/',
  authenticateJWT,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return res.status(401).json({ error: 'Authentification requise' });
      }

      let items: Notification[] = [];
      let loadedFromSupabase = false;

      if (isSupabaseActive() && supabaseAdmin) {
        try {
          const { data, error } = await supabaseAdmin
            .from('notifications')
            .select('*')
            .eq('destinataire_id', userId)
            .order('created_at', { ascending: false });

          if (!error && Array.isArray(data)) {
            items = data as Notification[];
            loadedFromSupabase = true;
          }
        } catch (err) {
          console.warn('[Notifications] Supabase fetch fallback to memory:', err);
        }
      }

      if (!loadedFromSupabase) {
        items = store.notifications.filter((n) => n.destinataire_id === userId);
      }

      const sorted = sortNewestFirst(items).map(normalizeNotification);
      const unreadCount = sorted.filter((n) => !n.lue).length;

      return res.json({
        notifications: sorted,
        unreadCount,
        count: sorted.length,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * PATCH /api/notifications/:id/read
 * Marks a notification as read only if it belongs to req.user.id.
 */
notificationsRouter.patch(
  '/:id/read',
  authenticateJWT,
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return res.status(401).json({ error: 'Authentification requise' });
      }

      const { id } = req.params;
      const now = new Date().toISOString();

      if (isSupabaseActive() && supabaseAdmin) {
        try {
          const { data: existing, error: fetchError } = await supabaseAdmin
            .from('notifications')
            .select('*')
            .eq('id', id)
            .maybeSingle();

          if (!fetchError) {
            if (!existing) {
              return res.status(404).json({
                error: `Notification '${id}' introuvable`,
              });
            }

            const existingNotif = existing as Notification;
            if (existingNotif.destinataire_id !== userId) {
              return res.status(403).json({
                error: 'Accès refusé : cette notification ne vous appartient pas',
              });
            }

            const { data: updated, error: updateError } = await supabaseAdmin
              .from('notifications')
              .update({ lue: true, lue_a: now })
              .eq('id', id)
              .select('*')
              .single();

            if (!updateError && updated) {
              return res.json({
                notification: normalizeNotification(updated as Notification),
              });
            }
          }
        } catch (err) {
          console.warn('[Notifications] Supabase mark-read fallback to memory:', err);
        }
      }

      const memNotif = store.notifications.find((n) => n.id === id);
      if (!memNotif) {
        return res.status(404).json({
          error: `Notification '${id}' introuvable`,
        });
      }

      if (memNotif.destinataire_id !== userId) {
        return res.status(403).json({
          error: 'Accès refusé : cette notification ne vous appartient pas',
        });
      }

      memNotif.lue = true;
      memNotif.lu = true;
      memNotif.lue_a = now;

      return res.json({
        notification: normalizeNotification(memNotif),
      });
    } catch (err) {
      return next(err);
    }
  }
);

export default auditRouter;
