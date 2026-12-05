'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, Check, Loader2, Mail, Send } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import type { Lang, PortalTabId } from '@/i18n/dictionaries';

interface NotificationItem {
  id: string;
  titre: string;
  message: string;
  severite?: string;
  lue?: boolean;
  lu?: boolean;
  lien_action?: string | null;
  created_at: string;
}

type EmailSeverity = 'INFO' | 'WARNING' | 'URGENT';

interface EmailPreferenceState {
  email_enabled: boolean;
  min_severity: EmailSeverity;
  updated_at?: string;
}

interface SentEmailItem {
  id: string;
  notification_id: string | null;
  recipient_email: string;
  subject: string;
  severite: EmailSeverity;
  provider: string;
  status: 'SENT' | 'SIMULATED' | 'FAILED';
  error?: string | null;
  created_at: string;
}

interface NotificationBellProps {
  lang: Lang;
  userId: string;
  allowedTabs: PortalTabId[];
  onNavigateTab: (tab: PortalTabId) => void;
  refreshSignal?: number;
}

const LABELS: Record<
  Lang,
  {
    title: string;
    empty: string;
    markRead: string;
    markAll: string;
    emailToggleLabel: string;
    emailOn: string;
    emailOff: string;
    severityAll: string;
    severityWarn: string;
    severityUrgent: string;
    sendEmail: string;
    emailSent: string;
    testEmail: string;
    tabNotifs: string;
    tabEmails: string;
    noEmails: string;
    statusSent: string;
    statusSimulated: string;
    statusFailed: string;
  }
> = {
  ar: {
    title: 'الإشعارات',
    empty: 'لا توجد إشعارات',
    markRead: 'تمت القراءة',
    markAll: 'تحديد الكل كمقروء',
    emailToggleLabel: 'إشعارات البريد',
    emailOn: 'مفعّل',
    emailOff: 'معطّل',
    severityAll: 'الكل',
    severityWarn: 'تحذير وعاجل',
    severityUrgent: 'عاجل فقط',
    sendEmail: 'إرسال بالبريد',
    emailSent: 'تم الإرسال',
    testEmail: 'تجربة البريد',
    tabNotifs: 'التنبيهات',
    tabEmails: 'سجل البريد',
    noEmails: 'لا توجد رسائل بريد مرسلة بعد',
    statusSent: 'مُرسَل',
    statusSimulated: 'مسجّل محلياً',
    statusFailed: 'فشل',
  },
  fr: {
    title: 'Notifications',
    empty: 'Aucune notification',
    markRead: 'Lu',
    markAll: 'Tout lire',
    emailToggleLabel: 'Alertes e-mail',
    emailOn: 'Activé',
    emailOff: 'Désactivé',
    severityAll: 'Toutes',
    severityWarn: 'Avert. & Urgent',
    severityUrgent: 'Urgent seul.',
    sendEmail: 'Envoyer par e-mail',
    emailSent: 'Envoyé',
    testEmail: 'Tester e-mail',
    tabNotifs: 'Alertes',
    tabEmails: 'E-mails envoyés',
    noEmails: 'Aucun e-mail envoyé pour le moment',
    statusSent: 'Envoyé',
    statusSimulated: 'Journalisé',
    statusFailed: 'Échec',
  },
  en: {
    title: 'Notifications',
    empty: 'No notifications',
    markRead: 'Read',
    markAll: 'Mark all read',
    emailToggleLabel: 'Email alerts',
    emailOn: 'On',
    emailOff: 'Off',
    severityAll: 'All',
    severityWarn: 'Warning & Urgent',
    severityUrgent: 'Urgent only',
    sendEmail: 'Send by email',
    emailSent: 'Sent',
    testEmail: 'Test email',
    tabNotifs: 'Alerts',
    tabEmails: 'Sent emails',
    noEmails: 'No emails sent yet',
    statusSent: 'Sent',
    statusSimulated: 'Logged',
    statusFailed: 'Failed',
  },
};

function resolveTabFromLink(link?: string | null): PortalTabId | null {
  if (!link) return null;
  if (link.includes('wishes')) return 'wishes';
  if (link.includes('dashboards')) return 'dashboards';
  if (link.includes('timetable') || link.includes('/edt')) return 'timetable';
  if (
    link.includes('attendance') ||
    link.includes('/presences') ||
    link.includes('/justificatifs')
  ) {
    return 'attendance';
  }
  if (link.includes('audit') || link.includes('/exclusions')) return 'audit';
  if (link.includes('resources')) return 'resources';
  if (link.includes('progres')) return 'progres';
  return null;
}

export function NotificationBell({
  lang,
  userId,
  allowedTabs,
  onNavigateTab,
  refreshSignal = 0,
}: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'alerts' | 'emails'>('alerts');
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [emailPref, setEmailPref] = useState<EmailPreferenceState>({
    email_enabled: true,
    min_severity: 'INFO',
  });
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [prefBusy, setPrefBusy] = useState(false);
  const [sentEmails, setSentEmails] = useState<SentEmailItem[]>([]);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [sentNotifIds, setSentNotifIds] = useState<Record<string, boolean>>({});
  const [testBusy, setTestBusy] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const containerRef = useRef<HTMLDivElement>(null);

  const loadEmailPreferencesAndLogs = useCallback(async () => {
    try {
      const [prefRes, emailsRes] = await Promise.all([
        apiRequest<{
          preference: EmailPreferenceState;
          email?: string | null;
          effectiveEmail?: string | null;
        }>('/notifications/preferences', { skipCache: true }),
        apiRequest<{ emails: SentEmailItem[] }>('/notifications/emails?limit=20', {
          skipCache: true,
        }),
      ]);
      if (prefRes?.preference) {
        setEmailPref(prefRes.preference);
      }
      setUserEmail(prefRes?.effectiveEmail ?? prefRes?.email ?? null);
      setSentEmails(Array.isArray(emailsRes?.emails) ? emailsRes.emails : []);
    } catch {
      // keep silent if offline
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await apiRequest<{ notifications: NotificationItem[]; unreadCount: number }>(
        '/notifications',
        { skipCache: true }
      );
      const list = Array.isArray(res.notifications) ? res.notifications : [];
      setItems(list);
      setUnreadCount(
        typeof res.unreadCount === 'number'
          ? res.unreadCount
          : list.filter((n) => !n.lue && !n.lu).length
      );
    } catch {
      // keep silent if offline
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function fetchNotifications() {
      try {
        const res = await apiRequest<{ notifications: NotificationItem[]; unreadCount: number }>(
          '/notifications'
        );
        if (!active) return;
        const list = Array.isArray(res.notifications) ? res.notifications : [];
        setItems(list);
        setUnreadCount(
          typeof res.unreadCount === 'number'
            ? res.unreadCount
            : list.filter((n) => !n.lue && !n.lu).length
        );
      } catch {
        // keep silent if offline
      }
    }
    void fetchNotifications();
    const timer = window.setInterval(() => {
      void fetchNotifications();
    }, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [userId, refreshSignal]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const handleNotificationClick = async (notif: NotificationItem) => {
    const isRead = Boolean(notif.lue ?? notif.lu);
    if (!isRead) {
      try {
        await apiRequest(`/notifications/${encodeURIComponent(notif.id)}/read`, {
          method: 'PATCH',
        });
        setItems((prev) =>
          prev.map((n) => (n.id === notif.id ? { ...n, lue: true, lu: true } : n))
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        // ignore
      }
    }
    const targetTab = resolveTabFromLink(notif.lien_action);
    if (targetTab && allowedTabs.includes(targetTab)) {
      onNavigateTab(targetTab);
    } else if (targetTab === 'audit' && allowedTabs.includes('attendance')) {
      onNavigateTab('attendance');
    }
    setOpen(false);
  };

  const handleToggleEmailPref = async (updates: Partial<EmailPreferenceState>) => {
    setPrefBusy(true);
    setFeedbackMsg(null);
    try {
      const res = await apiRequest<{ preference: EmailPreferenceState }>(
        '/notifications/preferences',
        {
          method: 'PATCH',
          body: JSON.stringify(updates),
        }
      );
      if (res?.preference) {
        setEmailPref(res.preference);
      }
    } catch {
      // ignore
    } finally {
      setPrefBusy(false);
    }
  };

  const handleSendSingleEmail = async (e: React.MouseEvent, notifId: string) => {
    e.stopPropagation();
    setSendingId(notifId);
    setFeedbackMsg(null);
    try {
      const res = await apiRequest<{ emailLog?: SentEmailItem | null; sent?: boolean }>(
        `/notifications/${encodeURIComponent(notifId)}/send-email`,
        { method: 'POST' }
      );
      if (res?.emailLog) {
        setSentEmails((prev) => [res.emailLog!, ...prev].slice(0, 20));
        if (res.emailLog.status === 'FAILED') {
          setFeedbackMsg({
            type: 'error',
            text: res.emailLog.error || t.statusFailed,
          });
        } else {
          setSentNotifIds((prev) => ({ ...prev, [notifId]: true }));
          setFeedbackMsg({
            type: 'success',
            text: `${t.emailSent} → ${res.emailLog.recipient_email}`,
          });
        }
      }
    } catch {
      // ignore
    } finally {
      setSendingId(null);
    }
  };

  const handleSendTestEmail = async () => {
    setTestBusy(true);
    setFeedbackMsg(null);
    try {
      const res = await apiRequest<{ emailLog?: SentEmailItem; sent?: boolean }>(
        '/notifications/test-email',
        { method: 'POST', body: JSON.stringify({}) }
      );
      if (res?.emailLog) {
        setSentEmails((prev) => [res.emailLog!, ...prev].slice(0, 20));
        if (res.emailLog.status === 'FAILED') {
          setFeedbackMsg({
            type: 'error',
            text: res.emailLog.error || t.statusFailed,
          });
        } else {
          setFeedbackMsg({
            type: 'success',
            text: `${t.emailSent} → ${res.emailLog.recipient_email}`,
          });
        }
      }
    } catch {
      // ignore
    } finally {
      setTestBusy(false);
    }
  };

  const t = LABELS[lang];

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) {
            void loadNotifications();
            void loadEmailPreferencesAndLogs();
          }
        }}
        aria-label={t.title}
        className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[#E5E5EA] bg-[#F5F5F7] text-[#1D1D1F] transition-colors hover:bg-[#EAEAEF]"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#DC220B] px-1 font-mono text-[10px] font-bold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute end-0 z-50 mt-2 w-96 max-w-[92vw] overflow-hidden rounded-2xl border border-[#E5E5EA] bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-[#F0F0F5] px-4 py-2.5">
            <span className="text-xs font-bold text-[#1D1D1F]">{t.title}</span>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && viewMode === 'alerts' && (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest('/notifications/read-all', { method: 'PATCH' });
                      setItems((prev) => prev.map((n) => ({ ...n, lue: true, lu: true })));
                      setUnreadCount(0);
                    }}
                    className="text-[10px] font-semibold text-[#00752E] hover:underline cursor-pointer"
                  >
                    {t.markAll}
                  </button>
                  <span className="rounded-full bg-[#FDECEB] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#DC220B]">
                    {unreadCount}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Email Notification Option Bar */}
          <div className="border-b border-[#F0F0F5] bg-[#FBFBFD] px-4 py-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 shrink-0 text-[#00752E]" />
                <span className="truncate text-[11px] font-semibold text-[#1D1D1F]">
                  {t.emailToggleLabel}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Email severity filter"
                  disabled={!emailPref.email_enabled || prefBusy}
                  value={emailPref.min_severity}
                  onChange={(e) =>
                    void handleToggleEmailPref({
                      min_severity: e.target.value as EmailSeverity,
                    })
                  }
                  className="rounded-lg border border-[#E5E5EA] bg-white px-2 py-1 text-[10px] font-medium text-[#1D1D1F] disabled:opacity-50"
                >
                  <option value="INFO">{t.severityAll}</option>
                  <option value="WARNING">{t.severityWarn}</option>
                  <option value="URGENT">{t.severityUrgent}</option>
                </select>
                <button
                  type="button"
                  disabled={prefBusy}
                  onClick={() =>
                    void handleToggleEmailPref({ email_enabled: !emailPref.email_enabled })
                  }
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                    emailPref.email_enabled
                      ? 'bg-[#EAF6EE] text-[#00752E] border border-[#00752E]/25'
                      : 'bg-[#F5F5F7] text-[#6E6E73] border border-[#E5E5EA]'
                  }`}
                >
                  {emailPref.email_enabled ? t.emailOn : t.emailOff}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-[10px] text-[#6E6E73]">
              <span className="truncate font-mono">{userEmail ?? '—'}</span>
              <div className="flex shrink-0 items-center gap-1.5">
                {userEmail && (
                  <button
                    type="button"
                    disabled={testBusy}
                    onClick={() => void handleSendTestEmail()}
                    className="inline-flex items-center gap-1 rounded-full border border-[#E5E5EA] bg-white px-2 py-0.5 text-[10px] font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] cursor-pointer disabled:opacity-50"
                  >
                    {testBusy ? (
                      <Loader2 className="h-2.5 w-2.5 animate-spin" />
                    ) : (
                      <Send className="h-2.5 w-2.5 text-[#00752E]" />
                    )}
                    <span>{t.testEmail}</span>
                  </button>
                )}
              </div>
            </div>

            {feedbackMsg && (
              <div
                className={`rounded-lg px-2.5 py-1 text-[10px] font-medium ${
                  feedbackMsg.type === 'error'
                    ? 'bg-[#FDECEB] text-[#DC220B]'
                    : 'bg-[#EAF6EE] text-[#00752E]'
                }`}
              >
                {feedbackMsg.text}
              </div>
            )}

            <div className="flex items-center gap-1 pt-0.5">
              <button
                type="button"
                onClick={() => setViewMode('alerts')}
                className={`rounded-lg px-2.5 py-1 text-[10px] font-semibold cursor-pointer ${
                  viewMode === 'alerts'
                    ? 'bg-[#1D1D1F] text-white'
                    : 'text-[#6E6E73] hover:bg-[#EAEAEF]'
                }`}
              >
                {t.tabNotifs}
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode('emails');
                  void loadEmailPreferencesAndLogs();
                }}
                className={`rounded-lg px-2.5 py-1 text-[10px] font-semibold cursor-pointer ${
                  viewMode === 'emails'
                    ? 'bg-[#1D1D1F] text-white'
                    : 'text-[#6E6E73] hover:bg-[#EAEAEF]'
                }`}
              >
                {t.tabEmails} ({sentEmails.length})
              </button>
            </div>
          </div>

          {viewMode === 'alerts' ? (
            <div className="max-h-80 divide-y divide-[#F5F5F7] overflow-y-auto">
              {items.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-[#6E6E73]">{t.empty}</div>
              ) : (
                items.slice(0, 15).map((n) => {
                  const isRead = Boolean(n.lue ?? n.lu);
                  const isUrgent = n.severite === 'URGENT';
                  const isWarn = n.severite === 'WARNING';
                  const isSending = sendingId === n.id;
                  const wasEmailed = Boolean(sentNotifIds[n.id]);
                  return (
                    <div
                      key={n.id}
                      className={`flex w-full items-start gap-2.5 px-4 py-3 transition-colors hover:bg-[#F5F5F7] ${
                        isRead ? 'opacity-70' : 'bg-[#FBFBFD]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => void handleNotificationClick(n)}
                        className="flex min-w-0 flex-1 items-start gap-2.5 text-start cursor-pointer"
                      >
                        <span
                          className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                            isUrgent
                              ? 'bg-[#DC220B]'
                              : isWarn
                                ? 'bg-[#D97706]'
                                : isRead
                                  ? 'bg-[#D1D5DB]'
                                  : 'bg-[#00752E]'
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-semibold text-[#1D1D1F]">
                              {n.titre}
                            </span>
                            {isRead && <Check className="h-3 w-3 shrink-0 text-[#00752E]" />}
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-[#6E6E73]">
                            {n.message}
                          </p>
                        </div>
                      </button>
                      {userEmail && (
                        <button
                          type="button"
                          title={t.sendEmail}
                          disabled={isSending}
                          onClick={(e) => void handleSendSingleEmail(e, n.id)}
                          className={`mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-lg border px-1.5 py-1 text-[10px] font-medium cursor-pointer disabled:opacity-50 ${
                            wasEmailed
                              ? 'border-[#00752E]/25 bg-[#EAF6EE] text-[#00752E]'
                              : 'border-[#E5E5EA] bg-white text-[#6E6E73] hover:text-[#1D1D1F]'
                          }`}
                        >
                          {isSending ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : wasEmailed ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <Mail className="h-3 w-3" />
                          )}
                          <span className="sr-only sm:not-sr-only">
                            {wasEmailed ? t.emailSent : ''}
                          </span>
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          ) : (
            <div className="max-h-80 divide-y divide-[#F5F5F7] overflow-y-auto">
              {sentEmails.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-[#6E6E73]">{t.noEmails}</div>
              ) : (
                sentEmails.map((em) => (
                  <div key={em.id} className="px-4 py-2.5 text-start">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11px] font-semibold text-[#1D1D1F]">
                        {em.subject}
                      </span>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-semibold ${
                          em.status === 'FAILED'
                            ? 'bg-[#FDECEB] text-[#DC220B]'
                            : 'bg-[#EAF6EE] text-[#00752E]'
                        }`}
                      >
                        {em.status === 'SENT'
                          ? t.statusSent
                          : em.status === 'FAILED'
                            ? t.statusFailed
                            : t.statusSimulated}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate font-mono text-[10px] text-[#6E6E73]">
                      → {em.recipient_email} ({em.provider})
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
