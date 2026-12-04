'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, Check } from 'lucide-react';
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

interface NotificationBellProps {
  lang: Lang;
  userId: string;
  allowedTabs: PortalTabId[];
  onNavigateTab: (tab: PortalTabId) => void;
  refreshSignal?: number;
}

const LABELS: Record<Lang, { title: string; empty: string; markRead: string; markAll: string }> = {
  ar: { title: 'الإشعارات', empty: 'لا توجد إشعارات', markRead: 'تمت القراءة', markAll: 'تحديد الكل كمقروء' },
  fr: { title: 'Notifications', empty: 'Aucune notification', markRead: 'Lu', markAll: 'Tout lire' },
  en: { title: 'Notifications', empty: 'No notifications', markRead: 'Read', markAll: 'Mark all read' },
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
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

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

  const t = LABELS[lang];

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void loadNotifications();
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
        <div className="absolute end-0 z-50 mt-2 w-80 max-w-[90vw] overflow-hidden rounded-2xl border border-[#E5E5EA] bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-[#F0F0F5] px-4 py-2.5">
            <span className="text-xs font-bold text-[#1D1D1F]">{t.title}</span>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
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

          <div className="max-h-80 divide-y divide-[#F5F5F7] overflow-y-auto">
            {items.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-[#6E6E73]">{t.empty}</div>
            ) : (
              items.slice(0, 15).map((n) => {
                const isRead = Boolean(n.lue ?? n.lu);
                const isUrgent = n.severite === 'URGENT';
                const isWarn = n.severite === 'WARNING';
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => void handleNotificationClick(n)}
                    className={`flex w-full items-start gap-2.5 px-4 py-3 text-start transition-colors hover:bg-[#F5F5F7] ${
                      isRead ? 'opacity-65' : 'bg-[#FBFBFD]'
                    }`}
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
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
