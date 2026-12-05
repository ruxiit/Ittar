import crypto from 'node:crypto';
import nodemailer, { type Transporter } from 'nodemailer';
import config from '../../config/index.js';
import { supabaseAdmin } from '../../config/supabase.js';
import store, { isSupabaseActive } from '../data/store.js';
import type {
  EmailNotificationPreference,
  EmailProvider,
  Notification,
  NotificationSeverity,
  SentEmailLog,
  Utilisateur,
} from '../types/domain.js';
import { invalidateCache } from './data-cache.service.js';
import { loadCachedUtilisateurs } from './timetable-data.service.js';

const MAX_SENT_EMAIL_LOG = 500;

const SEVERITY_RANK: Record<NotificationSeverity, number> = {
  INFO: 0,
  WARNING: 1,
  URGENT: 2,
};

export interface NotificationDispatchInput {
  destinataire_id: string;
  titre: string;
  message: string;
  severite?: NotificationSeverity;
  type?: string;
  lien_action?: string | null;
  metadata?: Record<string, unknown>;
  created_at?: string;
  sendEmail?: boolean;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function normalizeSeverity(value: unknown): NotificationSeverity {
  if (value === 'URGENT' || value === 'WARNING' || value === 'INFO') {
    return value;
  }
  return 'INFO';
}

export function getActiveEmailProviderName(): EmailProvider {
  if (process.env.ITTAR_TEST_MODE === '1') {
    return 'outbox';
  }
  if (config.email.smtp.host) {
    return 'smtp';
  }
  if (config.email.resendApiKey) {
    return 'resend';
  }
  if (config.email.webhookUrl) {
    return 'webhook';
  }
  return 'outbox';
}

export function getUserEmailPreference(userId: string): EmailNotificationPreference {
  const existing = store.email_preferences.get(userId);
  if (existing) {
    return existing;
  }
  return {
    user_id: userId,
    email_enabled: true,
    min_severity: 'INFO',
    updated_at: new Date(0).toISOString(),
  };
}

export function setUserEmailPreference(
  userId: string,
  updates: { email_enabled?: boolean; min_severity?: NotificationSeverity }
): EmailNotificationPreference {
  const current = getUserEmailPreference(userId);
  const next: EmailNotificationPreference = {
    user_id: userId,
    email_enabled:
      typeof updates.email_enabled === 'boolean' ? updates.email_enabled : current.email_enabled,
    min_severity: updates.min_severity ? normalizeSeverity(updates.min_severity) : current.min_severity,
    updated_at: new Date().toISOString(),
  };
  store.email_preferences.set(userId, next);
  return next;
}

export function shouldSendEmailForNotification(
  userId: string,
  severite: NotificationSeverity = 'INFO',
  explicitSendEmail?: boolean
): boolean {
  if (explicitSendEmail === false || !config.email.enabled) {
    return false;
  }
  if (explicitSendEmail === true) {
    return true;
  }
  const pref = getUserEmailPreference(userId);
  if (!pref.email_enabled) {
    return false;
  }
  return SEVERITY_RANK[severite] >= SEVERITY_RANK[pref.min_severity];
}

function resolveActionUrl(lienAction?: string | null): string {
  const base = config.email.appUrl.replace(/\/+$/, '');
  if (!lienAction) {
    return `${base}/portal`;
  }
  if (/^https?:\/\//i.test(lienAction)) {
    return lienAction;
  }
  const path = lienAction.startsWith('/') ? lienAction : `/${lienAction}`;
  return `${base}${path}`;
}

export function buildNotificationEmailContent(params: {
  recipientName?: string | null;
  titre: string;
  message: string;
  severite: NotificationSeverity;
  type: string;
  lien_action?: string | null;
}): { subject: string; text: string; html: string } {
  const prefix =
    params.severite === 'URGENT'
      ? '[URGENT] '
      : params.severite === 'WARNING'
        ? '[AVERTISSEMENT] '
        : '';
  const subject = `${prefix}${params.titre} — Ittar UBMA`;
  const actionUrl = resolveActionUrl(params.lien_action);
  const greeting = params.recipientName ? `Bonjour ${params.recipientName},` : 'Bonjour,';

  const text = [
    greeting,
    '',
    params.titre,
    params.message,
    '',
    `Consulter sur le portail : ${actionUrl}`,
    '',
    '— Plateforme Pédagogique Ittar · UBMA Annaba',
  ].join('\n');

  const badgeBg =
    params.severite === 'URGENT'
      ? '#FDECEB'
      : params.severite === 'WARNING'
        ? '#FEF3C7'
        : '#EAF6EE';
  const badgeColor =
    params.severite === 'URGENT'
      ? '#DC220B'
      : params.severite === 'WARNING'
        ? '#B45309'
        : '#00752E';

  const html = `<!doctype html>
<html lang="fr">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:24px;background:#F5F5F7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1D1D1F;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;margin:0 auto;background:#FFFFFF;border:1px solid #E5E5EA;border-radius:16px;overflow:hidden;">
    <tr>
      <td style="padding:20px 24px;border-bottom:1px solid #F0F0F5;background:#FFFFFF;">
        <span style="font-size:16px;font-weight:700;color:#00752E;letter-spacing:-0.01em;">Ittar · UBMA</span>
        <span style="float:right;display:inline-block;padding:3px 10px;border-radius:999px;font-size:11px;font-weight:700;background:${badgeBg};color:${badgeColor};">${escapeHtml(params.severite)}</span>
      </td>
    </tr>
    <tr>
      <td style="padding:24px;">
        <p style="margin:0 0 12px;font-size:13px;color:#6E6E73;">${escapeHtml(greeting)}</p>
        <h2 style="margin:0 0 10px;font-size:17px;font-weight:700;color:#1D1D1F;">${escapeHtml(params.titre)}</h2>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.55;color:#3A3A3C;">${escapeHtml(params.message)}</p>
        <a href="${escapeHtml(actionUrl)}" style="display:inline-block;padding:10px 18px;border-radius:999px;background:#00752E;color:#FFFFFF;font-size:13px;font-weight:600;text-decoration:none;">Ouvrir le portail Ittar</a>
      </td>
    </tr>
    <tr>
      <td style="padding:14px 24px;border-top:1px solid #F0F0F5;background:#FBFBFD;font-size:11px;color:#86868B;">
        Type : ${escapeHtml(params.type)} · Vous pouvez gérer vos alertes par e-mail depuis la cloche de notifications du portail.
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}

function recordSentEmail(entry: SentEmailLog): void {
  store.sent_emails.unshift(entry);
  if (store.sent_emails.length > MAX_SENT_EMAIL_LOG) {
    store.sent_emails.length = MAX_SENT_EMAIL_LOG;
  }
}

let cachedSmtpTransporter: Transporter | null = null;
let cachedSmtpKey = '';
let externalSendQueue: Promise<unknown> = Promise.resolve();
let lastExternalSendAtMs = 0;
const EXTERNAL_SEND_MIN_INTERVAL_MS = 200;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function enqueueExternalSend<T>(task: () => Promise<T>): Promise<T> {
  const next = externalSendQueue.then(async () => {
    const elapsed = Date.now() - lastExternalSendAtMs;
    if (elapsed < EXTERNAL_SEND_MIN_INTERVAL_MS) {
      await sleep(EXTERNAL_SEND_MIN_INTERVAL_MS - elapsed);
    }
    try {
      return await task();
    } finally {
      lastExternalSendAtMs = Date.now();
    }
  });
  externalSendQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

function getSmtpTransporter(): Transporter {
  const { host, port, secure, user, pass } = config.email.smtp;
  const key = `${host}:${port}:${secure}:${user}`;
  if (cachedSmtpTransporter && cachedSmtpKey === key) {
    return cachedSmtpTransporter;
  }
  cachedSmtpTransporter = nodemailer.createTransport({
    host,
    port,
    secure,
    ...(user ? { auth: { user, pass } } : {}),
  });
  cachedSmtpKey = key;
  return cachedSmtpTransporter;
}

export async function sendEmailMessage(params: {
  recipientId: string;
  recipientEmail: string;
  recipientName?: string | null;
  notificationId?: string | null;
  subject: string;
  text: string;
  html: string;
  severite?: NotificationSeverity;
  type?: string;
}): Promise<SentEmailLog> {
  const provider = getActiveEmailProviderName();
  const severite = normalizeSeverity(params.severite);
  const targetEmail =
    provider !== 'outbox' && config.email.overrideTo.trim()
      ? config.email.overrideTo.trim()
      : params.recipientEmail;
  const logEntry: SentEmailLog = {
    id: crypto.randomUUID(),
    notification_id: params.notificationId ?? null,
    recipient_id: params.recipientId,
    recipient_email: targetEmail,
    recipient_name: params.recipientName ?? null,
    subject: params.subject,
    text: params.text,
    html: params.html,
    severite,
    type: params.type ?? 'SYSTEME',
    provider,
    status: provider === 'outbox' ? 'SIMULATED' : 'SENT',
    error: null,
    created_at: new Date().toISOString(),
  };

  try {
    if (provider !== 'outbox') {
      await enqueueExternalSend(async () => {
        if (provider === 'smtp') {
          const transporter = getSmtpTransporter();
          await transporter.sendMail({
            from: config.email.from,
            to: targetEmail,
            subject: params.subject,
            text: params.text,
            html: params.html,
          });
        } else if (provider === 'resend') {
          const payload = JSON.stringify({
            from: config.email.from,
            to: [targetEmail],
            subject: params.subject,
            text: params.text,
            html: params.html,
          });
          let response = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${config.email.resendApiKey}`,
              'Content-Type': 'application/json',
            },
            body: payload,
          });
          if (response.status === 429) {
            await sleep(1100);
            response = await fetch('https://api.resend.com/emails', {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${config.email.resendApiKey}`,
                'Content-Type': 'application/json',
              },
              body: payload,
            });
          }
          if (!response.ok) {
            const bodyText = await response.text().catch(() => '');
            throw new Error(`Resend HTTP ${response.status}: ${bodyText.slice(0, 200)}`);
          }
        } else if (provider === 'webhook') {
          const headers: Record<string, string> = { 'Content-Type': 'application/json' };
          if (config.email.webhookSecret) {
            headers['x-webhook-secret'] = config.email.webhookSecret;
          }
          const response = await fetch(config.email.webhookUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              from: config.email.from,
              to: targetEmail,
              recipientName: params.recipientName ?? null,
              subject: params.subject,
              text: params.text,
              html: params.html,
              severite,
              type: params.type ?? 'SYSTEME',
              notificationId: params.notificationId ?? null,
            }),
          });
          if (!response.ok) {
            throw new Error(`Email webhook HTTP ${response.status}`);
          }
        }
      });
    }
  } catch (err) {
    logEntry.status = 'FAILED';
    logEntry.error = err instanceof Error ? err.message : String(err);
    console.warn(`[Email] Failed to send email to ${targetEmail}:`, logEntry.error);
  }

  recordSentEmail(logEntry);
  return logEntry;
}

async function resolveUserMap(userIds: string[]): Promise<Map<string, Utilisateur>> {
  const needed = new Set(userIds);
  const map = new Map<string, Utilisateur>();
  for (const u of store.utilisateurs) {
    if (needed.has(u.id)) {
      map.set(u.id, u);
    }
  }
  if (map.size < needed.size && isSupabaseActive()) {
    try {
      const users = await loadCachedUtilisateurs();
      for (const u of users) {
        if (needed.has(u.id)) {
          map.set(u.id, u);
        }
      }
    } catch {
      // keep in-memory matches
    }
  }
  return map;
}

export async function dispatchNotificationEmail(
  notification: Notification,
  options: {
    force?: boolean;
    sendEmail?: boolean;
    user?: Pick<Utilisateur, 'id' | 'email' | 'nom_complet'> | null;
  } = {}
): Promise<SentEmailLog | null> {
  const severite = normalizeSeverity(notification.severite);
  const explicit = options.force ? true : options.sendEmail;
  if (!shouldSendEmailForNotification(notification.destinataire_id, severite, explicit)) {
    return null;
  }

  let recipient = options.user ?? null;
  if (!recipient) {
    const userMap = await resolveUserMap([notification.destinataire_id]);
    recipient = userMap.get(notification.destinataire_id) ?? null;
  }

  const email = recipient?.email?.trim();
  if (!email || !email.includes('@')) {
    return null;
  }

  const content = buildNotificationEmailContent({
    recipientName: recipient?.nom_complet ?? null,
    titre: notification.titre,
    message: notification.message,
    severite,
    type: notification.type ?? 'SYSTEME',
    lien_action: notification.lien_action,
  });

  return sendEmailMessage({
    recipientId: notification.destinataire_id,
    recipientEmail: email,
    recipientName: recipient?.nom_complet ?? null,
    notificationId: notification.id,
    subject: content.subject,
    text: content.text,
    html: content.html,
    severite,
    type: notification.type ?? 'SYSTEME',
  });
}

/**
 * Persists one or more notifications (Supabase + in-memory store) and dispatches emails
 * according to each recipient's email preference and the caller's `sendEmail` option.
 */
export async function dispatchNotifications(
  inputs: NotificationDispatchInput[],
  options: { sendEmail?: boolean } = {}
): Promise<Notification[]> {
  if (inputs.length === 0) return [];

  const entries: Array<{ entry: Notification; sendEmail?: boolean }> = inputs.map((item) => {
    const nowIso = item.created_at ?? new Date().toISOString();
    const severite = normalizeSeverity(item.severite);
    const entry: Notification = {
      id: crypto.randomUUID(),
      destinataire_id: item.destinataire_id,
      titre: item.titre,
      message: item.message,
      type: item.type ?? 'SYSTEME',
      severite,
      lu: false,
      lue: false,
      lien_action: item.lien_action !== undefined ? item.lien_action : null,
      metadata: item.metadata ?? {},
      lue_a: null,
      created_at: nowIso,
    };
    return { entry, sendEmail: item.sendEmail ?? options.sendEmail };
  });

  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const rows = entries.map(({ entry }) => ({
        id: entry.id,
        destinataire_id: entry.destinataire_id,
        titre: entry.titre,
        message: entry.message,
        type: entry.type,
        severite: entry.severite ?? 'INFO',
        lue: false,
        lien_action: entry.lien_action,
        metadata: entry.metadata ?? {},
        created_at: entry.created_at,
      }));
      const { data, error } = await supabaseAdmin
        .from('notifications')
        .insert(rows)
        .select('*');
      if (!error && Array.isArray(data)) {
        const byId = new Map((data as Notification[]).map((d) => [d.id, d]));
        for (const { entry } of entries) {
          const saved = byId.get(entry.id);
          if (saved) Object.assign(entry, saved);
        }
      }
      invalidateCache('table:notifications');
    } catch (err) {
      console.warn('[Notifications] Supabase insert fallback to memory:', err);
    }
  }

  for (const { entry } of entries) {
    store.notifications.push(entry);
  }

  const userIds = Array.from(new Set(entries.map((e) => e.entry.destinataire_id)));
  const userMap = await resolveUserMap(userIds);
  const emailTasks = entries.map(({ entry, sendEmail }) =>
    dispatchNotificationEmail(entry, {
      sendEmail,
      user: userMap.get(entry.destinataire_id) ?? null,
    })
  );

  // In outbox/test mode, await immediately so tests observe logs deterministically;
  // for external network providers, run safely with Promise.allSettled without failing the request.
  if (getActiveEmailProviderName() === 'outbox') {
    await Promise.allSettled(emailTasks);
  } else {
    void Promise.allSettled(emailTasks);
  }

  return entries.map((e) => e.entry);
}
