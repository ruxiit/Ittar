import { Router, type NextFunction, type Request, type Response } from 'express';
import config from '../../config/index.js';
import { supabaseAdmin } from '../../config/supabase.js';
import store, { ROLES, isSupabaseActive } from '../data/store.js';
import { authenticateJWT, requireRole } from '../middleware/auth.middleware.js';
import { CACHE_TTL, cachedQuery, invalidateCache } from '../services/data-cache.service.js';
import {
  buildNotificationEmailContent,
  dispatchNotificationEmail,
  getActiveEmailProviderName,
  getUserEmailPreference,
  sendEmailMessage,
  setUserEmailPreference,
} from '../services/email.service.js';
import { loadCachedUtilisateurs } from '../services/timetable-data.service.js';
import type {
  AuditLog,
  Notification,
  NotificationSeverity,
  Utilisateur,
} from '../types/domain.js';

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

function parseLimit(raw: unknown, defaultLimit: number, maxLimit: number): number {
  if (typeof raw !== 'string' && typeof raw !== 'number') return defaultLimit;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return defaultLimit;
  return Math.min(maxLimit, Math.floor(parsed));
}

/**
 * GET /api/audit
 * Lists immutable audit_logs sorted newest-first, restricted strictly to N2_DOYEN and N3_RECTORAT,
 * enriched with actor identity and N2 -> R2 delegation traceability.
 */
auditRouter.get(
  '/',
  authenticateJWT,
  requireRole(ROLES.N2_DOYEN, ROLES.N3_RECTORAT),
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
      const limit = parseLimit(req.query.limit, 100, 500);

      let logs: AuditLog[] = [];
      let users: Utilisateur[] = store.utilisateurs;
      let loadedFromSupabase = false;

      if (isSupabaseActive() && supabaseAdmin) {
        const admin = supabaseAdmin;
        try {
          const [logsResult, usersList] = await Promise.all([
            cachedQuery(
              `table:audit_logs:${entiteType ?? 'ALL'}:${entiteId ?? 'ALL'}:${limit}`,
              CACHE_TTL.VOLATILE_MS,
              async () => {
                let query = admin
                  .from('audit_logs')
                  .select('*')
                  .order('created_at', { ascending: false })
                  .limit(limit);

                if (entiteType) query = query.eq('entite_type', entiteType);
                if (entiteId) query = query.eq('entite_id', entiteId);

                const { data, error } = await query;
                if (!error && Array.isArray(data)) {
                  return data as AuditLog[];
                }
                return null;
              },
              { staleMaxMs: CACHE_TTL.VOLATILE_STALE_MS }
            ),
            loadCachedUtilisateurs(),
          ]);

          if (logsResult) {
            logs = logsResult;
            loadedFromSupabase = true;
          }
          users = usersList;
        } catch (err) {
          console.warn('[Audit] Supabase fetch fallback to memory:', err);
        }
      }

      if (!loadedFromSupabase) {
        logs = sortNewestFirst(
          store.audit_logs.filter((entry) => {
            if (entiteType && entry.entite_type.toUpperCase() !== entiteType) return false;
            if (entiteId && entry.entite_id !== entiteId) return false;
            return true;
          })
        ).slice(0, limit);
      }

      const userMap = new Map(users.map((u) => [u.id, u]));
      const sorted = sortNewestFirst(logs).map((entry) => {
        const actor = entry.acteur_id ? userMap.get(entry.acteur_id) : undefined;
        const details = (entry.details ?? {}) as Record<string, unknown>;
        return {
          ...entry,
          acteur_nom:
            actor?.nom_complet ??
            (typeof details.acted_by_name === 'string' ? details.acted_by_name : null),
          acteur_role:
            entry.acteur_role ??
            actor?.role ??
            (typeof details.acted_by_role === 'string' ? details.acted_by_role : null),
          via_delegation: Boolean(details.via_delegation),
          delegated_from_nom:
            typeof details.delegated_from_name === 'string'
              ? details.delegated_from_name
              : null,
          delegated_from_role:
            typeof details.delegated_from_role === 'string'
              ? details.delegated_from_role
              : null,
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
  }
);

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

      const limit = parseLimit(req.query.limit, 50, 200);
      let items: Notification[] = [];
      let totalUnreadCount: number | null = null;
      let loadedFromSupabase = false;

      if (isSupabaseActive() && supabaseAdmin) {
        const admin = supabaseAdmin;
        try {
          const cached = await cachedQuery(
            `table:notifications:${userId}:${limit}`,
            CACHE_TTL.VOLATILE_MS,
            async () => {
              const [listRes, unreadRes] = await Promise.all([
                admin
                  .from('notifications')
                  .select('*')
                  .eq('destinataire_id', userId)
                  .order('created_at', { ascending: false })
                  .limit(limit),
                admin
                  .from('notifications')
                  .select('id', { count: 'exact', head: true })
                  .eq('destinataire_id', userId)
                  .eq('lue', false),
              ]);

              if (!listRes.error && Array.isArray(listRes.data)) {
                return {
                  items: listRes.data as Notification[],
                  unreadCount:
                    typeof unreadRes.count === 'number' ? unreadRes.count : null,
                };
              }
              return null;
            },
            { staleMaxMs: CACHE_TTL.VOLATILE_STALE_MS }
          );

          if (cached) {
            items = cached.items;
            totalUnreadCount = cached.unreadCount;
            loadedFromSupabase = true;
          }
        } catch (err) {
          console.warn('[Notifications] Supabase fetch fallback to memory:', err);
        }
      }

      if (!loadedFromSupabase) {
        const allUserNotifs = store.notifications.filter((n) => n.destinataire_id === userId);
        totalUnreadCount = allUserNotifs.filter((n) => !n.lue && !n.lu).length;
        items = sortNewestFirst(allUserNotifs).slice(0, limit);
      }

      const sorted = sortNewestFirst(items).map(normalizeNotification);
      const unreadCount =
        totalUnreadCount !== null
          ? totalUnreadCount
          : sorted.filter((n) => !n.lue).length;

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
 * GET /api/notifications/preferences
 * Returns the authenticated user's email notification preference and active provider.
 */
notificationsRouter.get(
  '/preferences',
  authenticateJWT,
  async (req: Request, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Authentification requise' });
    }
    const effectiveEmail = config.email.overrideTo.trim() || req.user?.email || null;
    return res.json({
      preference: getUserEmailPreference(userId),
      email: req.user?.email ?? null,
      effectiveEmail,
      provider: getActiveEmailProviderName(),
      emailNotificationsEnabled: config.email.enabled,
    });
  }
);

/**
 * PATCH /api/notifications/preferences
 * Updates the authenticated user's email notification opt-in and minimum severity.
 */
notificationsRouter.patch(
  '/preferences',
  authenticateJWT,
  async (req: Request, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Authentification requise' });
    }

    const body = (req.body ?? {}) as {
      email_enabled?: unknown;
      min_severity?: unknown;
    };

    if (body.email_enabled !== undefined && typeof body.email_enabled !== 'boolean') {
      return res.status(400).json({ error: 'email_enabled doit être un booléen' });
    }

    let minSeverity: NotificationSeverity | undefined;
    if (body.min_severity !== undefined) {
      const upper =
        typeof body.min_severity === 'string' ? body.min_severity.trim().toUpperCase() : '';
      if (upper !== 'INFO' && upper !== 'WARNING' && upper !== 'URGENT') {
        return res.status(400).json({
          error: "min_severity doit être 'INFO', 'WARNING' ou 'URGENT'",
        });
      }
      minSeverity = upper;
    }

    const preference = setUserEmailPreference(userId, {
      email_enabled: typeof body.email_enabled === 'boolean' ? body.email_enabled : undefined,
      min_severity: minSeverity,
    });

    return res.json({
      preference,
      email: req.user?.email ?? null,
      provider: getActiveEmailProviderName(),
      emailNotificationsEnabled: config.email.enabled,
    });
  }
);

/**
 * GET /api/notifications/emails
 * Lists recent sent or simulated email notifications for the authenticated user.
 */
notificationsRouter.get(
  '/emails',
  authenticateJWT,
  async (req: Request, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Authentification requise' });
    }
    const limit = parseLimit(req.query.limit, 30, 100);
    const scopeAll =
      req.query.scope === 'all' &&
      (req.user?.role === ROLES.N2_DOYEN || req.user?.role === ROLES.N3_RECTORAT);

    const filtered = scopeAll
      ? store.sent_emails
      : store.sent_emails.filter((e) => e.recipient_id === userId);
    const emails = filtered.slice(0, limit);

    return res.json({
      emails,
      count: emails.length,
      provider: getActiveEmailProviderName(),
    });
  }
);

/**
 * POST /api/notifications/test-email
 * Sends an immediate test email to the authenticated user's email address.
 */
notificationsRouter.post(
  '/test-email',
  authenticateJWT,
  async (req: Request, res: Response) => {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Authentification requise' });
    }
    const body = (req.body ?? {}) as { to?: unknown; titre?: unknown; message?: unknown };
    const customTo = typeof body.to === 'string' && body.to.includes('@') ? body.to.trim() : '';
    const recipientEmail = customTo || req.user?.email?.trim() || '';
    if (!recipientEmail || !recipientEmail.includes('@')) {
      return res.status(400).json({
        error: "Aucune adresse e-mail valide n'est associée à votre compte",
      });
    }

    const titre =
      typeof body.titre === 'string' && body.titre.trim()
        ? body.titre.trim()
        : 'Test des notifications par e-mail';
    const message =
      typeof body.message === 'string' && body.message.trim()
        ? body.message.trim()
        : `Ceci est un e-mail de vérification envoyé à ${recipientEmail} depuis le système de notifications Ittar.`;

    const content = buildNotificationEmailContent({
      recipientName: req.user?.nom_complet ?? null,
      titre,
      message,
      severite: 'INFO',
      type: 'EMAIL_TEST',
      lien_action: '/portal',
    });

    const emailLog = await sendEmailMessage({
      recipientId: userId,
      recipientEmail,
      recipientName: req.user?.nom_complet ?? null,
      notificationId: null,
      subject: content.subject,
      text: content.text,
      html: content.html,
      severite: 'INFO',
      type: 'EMAIL_TEST',
    });

    return res.json({
      emailLog,
      sent: emailLog.status !== 'FAILED',
    });
  }
);

/**
 * PATCH /api/notifications/read-all
 * Marks all notifications belonging to req.user.id as read (N-01).
 */
notificationsRouter.patch(
  '/read-all',
  authenticateJWT,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return res.status(401).json({ error: 'Authentification requise' });
      }
      const now = new Date().toISOString();
      let updatedCount = 0;

      for (const n of store.notifications) {
        if (n.destinataire_id === userId && !n.lue && !n.lu) {
          n.lue = true;
          n.lu = true;
          n.lue_a = now;
          updatedCount += 1;
        }
      }

      if (isSupabaseActive() && supabaseAdmin) {
        try {
          await supabaseAdmin
            .from('notifications')
            .update({ lue: true, lue_a: now })
            .eq('destinataire_id', userId)
            .eq('lue', false);
          invalidateCache(`table:notifications:${userId}`, 'table:notifications');
        } catch (err) {
          console.warn('[Notifications] Supabase read-all fallback to memory:', err);
        }
      }

      return res.json({ updatedCount, unreadCount: 0 });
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
              invalidateCache(`table:notifications:${userId}`, 'table:notifications');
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

/**
 * POST /api/notifications/:id/send-email
 * Dispatches an existing notification to its owner's email address on demand.
 */
notificationsRouter.post(
  '/:id/send-email',
  authenticateJWT,
  async (req: Request<{ id: string }>, res: Response, next: NextFunction) => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return res.status(401).json({ error: 'Authentification requise' });
      }
      const { id } = req.params;
      let targetNotif: Notification | null = null;

      if (isSupabaseActive() && supabaseAdmin) {
        try {
          const { data, error } = await supabaseAdmin
            .from('notifications')
            .select('*')
            .eq('id', id)
            .maybeSingle();
          if (!error && data) {
            targetNotif = data as Notification;
          }
        } catch (err) {
          console.warn('[Notifications] Supabase lookup for send-email fallback:', err);
        }
      }

      if (!targetNotif) {
        targetNotif = store.notifications.find((n) => n.id === id) ?? null;
      }

      if (!targetNotif) {
        return res.status(404).json({
          error: `Notification '${id}' introuvable`,
        });
      }

      if (targetNotif.destinataire_id !== userId) {
        return res.status(403).json({
          error: 'Accès refusé : cette notification ne vous appartient pas',
        });
      }

      const recipientEmail = req.user?.email?.trim();
      if (!recipientEmail || !recipientEmail.includes('@')) {
        return res.status(400).json({
          error: "Aucune adresse e-mail valide n'est associée à votre compte",
        });
      }

      const emailLog = await dispatchNotificationEmail(targetNotif, {
        force: true,
        user: {
          id: userId,
          email: recipientEmail,
          nom_complet: req.user?.nom_complet ?? '',
        },
      });

      return res.json({
        emailLog,
        notification: normalizeNotification(targetNotif),
        sent: Boolean(emailLog && emailLog.status !== 'FAILED'),
      });
    } catch (err) {
      return next(err);
    }
  }
);

export default auditRouter;
