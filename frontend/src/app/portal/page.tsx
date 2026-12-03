'use client';

import React, { useEffect, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarCheck2,
  CheckCircle2,
  FileKey2,
  Lock,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  UserCheck,
} from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { DemoPreset, PortalTabId } from '@/i18n/dictionaries';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';
import { IttarLogo } from '@/components/brand/IttarLogo';
import {
  DemoControlBar,
  type ChaosState,
  type DemoUser,
} from '@/components/ui/DemoControlBar';

const ROLE_TABS: Record<DemoPreset, PortalTabId[]> = {
  N1: ['timetable', 'attendance', 'resources', 'progres', 'audit'],
  A2: ['timetable', 'attendance', 'resources'],
  A1_G1: ['timetable', 'attendance', 'resources'],
  A1_G2: ['timetable', 'attendance', 'resources'],
  N2: ['progres', 'audit', 'attendance'],
};

const USER_EVENT = 'ittar-user-change';
const VALID_PRESETS: DemoPreset[] = ['N1', 'A2', 'A1_G1', 'A1_G2', 'N2'];

function subscribeUser(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => callback();
  window.addEventListener('storage', handler);
  window.addEventListener(USER_EVENT, handler);
  return () => {
    window.removeEventListener('storage', handler);
    window.removeEventListener(USER_EVENT, handler);
  };
}

function getStoredPresetSnapshot(): DemoPreset {
  if (typeof window === 'undefined') return 'N1';
  try {
    const raw = window.localStorage.getItem('ittar_user');
    if (!raw) return 'N1';
    const parsed = JSON.parse(raw) as { preset?: string; role?: string };
    const candidate = parsed.preset ?? parsed.role;
    if (candidate && VALID_PRESETS.includes(candidate as DemoPreset)) {
      return candidate as DemoPreset;
    }
  } catch {
    // Ignore invalid JSON
  }
  return 'N1';
}

function getServerPresetSnapshot(): DemoPreset {
  return 'N1';
}

const TIMETABLE_SLOTS = [
  {
    id: 'slot-1',
    time: '08:30 – 10:00',
    courseAr: 'الأنظمة الموزعة (محاضرة)',
    courseFr: 'Systèmes Distribués (Cours)',
    courseEn: 'Distributed Systems (Lecture)',
    room: 'Amphi B',
    group: 'G1 · G2',
  },
  {
    id: 'slot-2',
    time: '10:15 – 11:45',
    courseAr: 'أمن الشبكات (أعمال موجهة)',
    courseFr: 'Sécurité Réseaux (TD)',
    courseEn: 'Network Security (TD)',
    room: 'Salle S12',
    group: 'G1',
  },
  {
    id: 'slot-3',
    time: '13:00 – 14:30',
    courseAr: 'قواعد البيانات المتقدمة (تطبيقي)',
    courseFr: 'Bases de Données Avancées (TP)',
    courseEn: 'Advanced Databases (Lab)',
    room: 'Labo Info 03',
    group: 'G2',
  },
];

const QR_DIGESTS = [
  'hmac:8f3c·a91e·20s',
  'hmac:4b71·e04d·20s',
  'hmac:c290·7f12·20s',
  'hmac:19ea·5d88·20s',
];

export default function PortalPage() {
  const { lang, t } = useLanguage();

  const storedPreset = useSyncExternalStore(
    subscribeUser,
    getStoredPresetSnapshot,
    getServerPresetSnapshot
  );

  const [overridePreset, setOverridePreset] = useState<DemoPreset | null>(null);
  const activePreset = overridePreset ?? storedPreset;

  const [selectedTab, setSelectedTab] = useState<PortalTabId>('timetable');
  const [chaos, setChaos] = useState<ChaosState>({
    r13Offline: false,
    progresOffline: false,
  });

  // Interactive module demo states
  const [conflictSimulated, setConflictSimulated] = useState(false);
  const [qrCountdown, setQrCountdown] = useState(18);
  const [qrDigestIdx, setQrDigestIdx] = useState(0);
  const [checkedIn, setCheckedIn] = useState(false);
  const [signedUrlTtl, setSignedUrlTtl] = useState<number | null>(null);
  const [forbiddenTriggered, setForbiddenTriggered] = useState(false);

  const allowedTabs = ROLE_TABS[activePreset];
  const activeTab = allowedTabs.includes(selectedTab) ? selectedTab : allowedTabs[0];

  const roleMeta = t.portal.roles[activePreset];

  // Live 20s QR rotation countdown
  useEffect(() => {
    const timer = window.setInterval(() => {
      setQrCountdown((prev) => {
        if (prev <= 1) {
          setQrDigestIdx((idx) => (idx + 1) % QR_DIGESTS.length);
          return 20;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Optional 60s Signed URL countdown
  useEffect(() => {
    if (signedUrlTtl === null || signedUrlTtl <= 0) return;
    const timer = window.setInterval(() => {
      setSignedUrlTtl((prev) => (prev && prev > 1 ? prev - 1 : null));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [signedUrlTtl]);

  function handleUserChange(user: DemoUser) {
    setOverridePreset(user.preset);
    const nextAllowed = ROLE_TABS[user.preset];
    if (!nextAllowed.includes(selectedTab)) {
      setSelectedTab(nextAllowed[0]);
    }
    setCheckedIn(false);
    setSignedUrlTtl(null);
    setForbiddenTriggered(false);
    window.dispatchEvent(new Event(USER_EVENT));
  }

  function courseLabel(slot: (typeof TIMETABLE_SLOTS)[number]): string {
    if (lang === 'ar') return slot.courseAr;
    if (lang === 'fr') return slot.courseFr;
    return slot.courseEn;
  }

  const visibleSlots =
    activePreset === 'A1_G1'
      ? TIMETABLE_SLOTS.filter((s) => s.group.includes('G1'))
      : activePreset === 'A1_G2'
        ? TIMETABLE_SLOTS.filter((s) => s.group.includes('G2'))
        : TIMETABLE_SLOTS;

  return (
    <div className="flex min-h-screen flex-col bg-[#FBFBFD] text-[#1D1D1F]">
      {/* Portal Top Header */}
      <header className="sticky top-0 z-40 border-b border-[#E5E5EA] bg-white/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href="/"
              aria-label={t.nav.backToHome}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E5E5EA] bg-[#F5F5F7] text-[#1D1D1F] transition-colors hover:bg-white"
            >
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
            </Link>
            <IttarLogo variant="cobrand" size="sm" showUniversity />
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Active User Pill */}
            <div className="hidden items-center gap-2 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1 sm:flex">
              <span className="rounded-full bg-[#00752E] px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                {roleMeta.code}
              </span>
              <span className="max-w-[140px] truncate text-xs font-medium text-[#1D1D1F]">
                {roleMeta.userName}
              </span>
            </div>
            <LanguageSwitcher compact />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-5 px-3 py-6 pb-12 sm:px-6 sm:py-8">
        {/* Mode Dégradé Banner (R13 Chaos ON) */}
        {chaos.r13Offline && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-2xl border border-[#D97706]/35 bg-[#FEF3C7] p-4 text-[#92400E]"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#D97706]" />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold text-[#78350F]">
                {t.portal.degradedBannerTitle}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#92400E] sm:text-sm">
                {t.portal.degradedBannerDesc}
              </p>
            </div>
          </div>
        )}

        {/* PROGRES Offline Banner */}
        {chaos.progresOffline && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-2xl border border-[#DC220B]/25 bg-[#FDECEB] p-3.5 text-[#AC1300]"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#DC220B]" />
            <div className="min-w-0 flex-1 text-xs sm:text-sm">
              <span className="font-semibold">{t.portal.progresOfflineTitle} — </span>
              <span>{t.portal.progresOfflineDesc}</span>
            </div>
          </div>
        )}

        {/* Role Context Card */}
        <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge variant="green" pulse>
                  {t.portal.activeSessionBadge}
                </StatusBadge>
                <span className="rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#1D1D1F]">
                  {roleMeta.code}
                </span>
                {roleMeta.group && (
                  <span className="rounded-full bg-[#EAF6EE] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#00752E]">
                    {roleMeta.group}
                  </span>
                )}
              </div>
              <h1 className="mt-3 text-xl font-bold tracking-tight text-[#1D1D1F] sm:text-2xl">
                {roleMeta.userName}
              </h1>
              <p className="mt-0.5 text-sm font-medium text-[#6E6E73]">
                {roleMeta.title} · {roleMeta.department}
              </p>
            </div>
            <p className="max-w-sm text-xs leading-relaxed text-[#6E6E73] sm:text-sm">
              {roleMeta.summary}
            </p>
          </div>

          {/* Role-Scoped Module Tabs */}
          <div
            role="tablist"
            aria-label={t.portal.title}
            className="no-scrollbar mt-5 flex items-center gap-1.5 overflow-x-auto border-t border-[#E5E5EA] pt-4"
          >
            {allowedTabs.map((tabId) => {
              const active = activeTab === tabId;
              return (
                <button
                  key={tabId}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedTab(tabId)}
                  className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer sm:text-sm ${
                    active
                      ? 'border-[#1D1D1F] bg-[#1D1D1F] text-white'
                      : 'border-[#E5E5EA] bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  {t.portal.tabs[tabId]}
                </button>
              );
            })}
          </div>
        </section>

        {/* Active Module Workspace Panel */}
        {activeTab === 'timetable' && (
          <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 sm:p-6">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#00752E]">
                  <CalendarCheck2 className="h-4 w-4" />
                  <span>M1 · TIMETABLE</span>
                </div>
                <h2 className="mt-1 text-lg font-bold text-[#1D1D1F] sm:text-xl">
                  {t.portal.m1View.heading}
                </h2>
                <p className="mt-0.5 text-xs text-[#6E6E73] sm:text-sm">
                  {t.portal.m1View.subheading}
                </p>
              </div>

              {(activePreset === 'N1' || activePreset === 'A2') && (
                <button
                  type="button"
                  onClick={() => setConflictSimulated((prev) => !prev)}
                  className={`inline-flex shrink-0 items-center justify-center rounded-full border px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    conflictSimulated
                      ? 'border-[#E5E5EA] bg-[#F5F5F7] text-[#1D1D1F]'
                      : 'border-[#DC220B]/30 bg-[#FDECEB] text-[#DC220B] hover:bg-[#DC220B] hover:text-white'
                  }`}
                >
                  {conflictSimulated
                    ? t.portal.m1View.resetCheckBtn
                    : t.portal.m1View.simulateConflictBtn}
                </button>
              )}
            </div>

            {conflictSimulated ? (
              <div className="mt-4 flex items-center gap-2.5 rounded-2xl border border-[#DC220B]/25 bg-[#FDECEB] p-3.5 text-xs font-medium text-[#AC1300] sm:text-sm">
                <ShieldX className="h-4 w-4 shrink-0 text-[#DC220B]" />
                <span>{t.portal.m1View.conflictDetected}</span>
              </div>
            ) : (
              <div className="mt-4 flex items-center gap-2.5 rounded-2xl border border-[#00752E]/20 bg-[#EAF6EE]/60 p-3.5 text-xs font-medium text-[#00752E] sm:text-sm">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{t.portal.m1View.conflictClear}</span>
              </div>
            )}

            {/* Mobile Card List (< sm) */}
            <div className="mt-5 space-y-2.5 sm:hidden">
              {visibleSlots.map((slot) => (
                <div
                  key={slot.id}
                  className="rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#1D1D1F]">
                      {slot.time}
                    </span>
                    <StatusBadge
                      variant={chaos.r13Offline ? 'orange' : 'green'}
                      mono
                    >
                      {chaos.r13Offline
                        ? t.portal.m1View.statusCached
                        : t.portal.m1View.statusConfirmed}
                    </StatusBadge>
                  </div>
                  <div className="mt-1.5 text-sm font-bold text-[#1D1D1F]">
                    {courseLabel(slot)}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-xs text-[#6E6E73]">
                    <span>{slot.room}</span>
                    <span className="font-mono font-medium">{slot.group}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Hairline Table (sm+) */}
            <div className="mt-5 hidden overflow-hidden rounded-2xl border border-[#E5E5EA] sm:block">
              <table className="w-full text-start text-sm">
                <thead className="border-b border-[#E5E5EA] bg-[#F5F5F7] text-xs font-semibold text-[#6E6E73]">
                  <tr>
                    <th className="px-4 py-3 text-start">{t.portal.m1View.columns.time}</th>
                    <th className="px-4 py-3 text-start">{t.portal.m1View.columns.course}</th>
                    <th className="px-4 py-3 text-start">{t.portal.m1View.columns.room}</th>
                    <th className="px-4 py-3 text-start">{t.portal.m1View.columns.group}</th>
                    <th className="px-4 py-3 text-start">{t.portal.m1View.columns.status}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E5EA] bg-white">
                  {visibleSlots.map((slot) => (
                    <tr key={slot.id}>
                      <td className="px-4 py-3.5 font-mono text-xs font-medium text-[#1D1D1F]">
                        {slot.time}
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-[#1D1D1F]">
                        {courseLabel(slot)}
                      </td>
                      <td className="px-4 py-3.5 text-[#6E6E73]">{slot.room}</td>
                      <td className="px-4 py-3.5 font-mono text-xs font-medium text-[#1D1D1F]">
                        {slot.group}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge
                          variant={chaos.r13Offline ? 'orange' : 'green'}
                          mono
                        >
                          {chaos.r13Offline
                            ? t.portal.m1View.statusCached
                            : t.portal.m1View.statusConfirmed}
                        </StatusBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {activeTab === 'attendance' && (
          <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 sm:p-6">
            <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#00752E]">
              <QrCode className="h-4 w-4" />
              <span>M2 · ATTENDANCE</span>
            </div>
            <h2 className="mt-1 text-lg font-bold text-[#1D1D1F] sm:text-xl">
              {t.portal.m2View.heading}
            </h2>
            <p className="mt-0.5 text-xs text-[#6E6E73] sm:text-sm">
              {t.portal.m2View.subheading}
            </p>

            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-[#00752E]/20 bg-[#EAF6EE]/55 p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-[#6E6E73]">
                      {t.portal.m2View.nextRotationLabel}
                    </div>
                    <div className="mt-1 font-mono text-3xl font-bold text-[#00752E]">
                      00:{String(qrCountdown).padStart(2, '0')}
                    </div>
                  </div>
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-[#00752E]/20 bg-white text-[#00752E]">
                    <QrCode className="h-10 w-10" />
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#00752E]/15 pt-3 text-xs">
                  <span className="text-[#6E6E73]">{t.portal.m2View.rotatingTokenLabel}</span>
                  <code className="rounded bg-white px-2 py-0.5 font-mono font-semibold text-[#1D1D1F]">
                    {QR_DIGESTS[qrDigestIdx]}
                  </code>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-5">
                {activePreset === 'A1_G1' || activePreset === 'A1_G2' ? (
                  <>
                    <div>
                      <button
                        type="button"
                        onClick={() => setCheckedIn(true)}
                        disabled={checkedIn}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#00752E] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#005C24] disabled:bg-[#00752E]/70 cursor-pointer"
                      >
                        <UserCheck className="h-4 w-4" />
                        <span>
                          {checkedIn
                            ? t.portal.m2View.studentCheckedIn
                            : t.portal.m2View.studentScanBtn}
                        </span>
                      </button>
                      {activePreset === 'A1_G2' && (
                        <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#D97706]/30 bg-[#FEF3C7] p-3 text-xs font-medium text-[#92400E]">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
                          <span>{t.portal.m2View.absentThresholdNote}</span>
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <div>
                    <div className="text-xs font-medium text-[#6E6E73]">
                      {t.portal.m2View.presentCount}
                    </div>
                    <div className="mt-1 font-mono text-3xl font-bold text-[#1D1D1F]">
                      46 / 52
                    </div>
                    <p className="mt-3 text-xs leading-relaxed text-[#6E6E73]">
                      {t.portal.m2View.teacherScanHint}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {activeTab === 'resources' && (
          <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 sm:p-6">
            <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#00752E]">
              <FileKey2 className="h-4 w-4" />
              <span>M3 · RESOURCES</span>
            </div>
            <h2 className="mt-1 text-lg font-bold text-[#1D1D1F] sm:text-xl">
              {t.portal.m3View.heading}
            </h2>
            <p className="mt-0.5 text-xs text-[#6E6E73] sm:text-sm">
              {t.portal.m3View.subheading}
            </p>

            <div className="mt-5 space-y-3">
              <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-4 sm:flex-row sm:items-center">
                <div className="min-w-0">
                  <div className="truncate font-mono text-xs font-semibold text-[#1D1D1F] sm:text-sm">
                    {activePreset === 'A1_G2'
                      ? 'TD_04_Consensus_G2.pdf'
                      : 'Lecture_04_Consensus_G1.pdf'}
                  </div>
                  <div className="mt-1 text-xs text-[#6E6E73]">
                    {signedUrlTtl
                      ? `${t.portal.m3View.expiresIn} ${signedUrlTtl}s · HMAC Signed`
                      : 'PDF · 2.4 MB'}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSignedUrlTtl(60)}
                    className="rounded-full bg-[#00752E] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#005C24] cursor-pointer"
                  >
                    {t.portal.m3View.requestUrlBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => setForbiddenTriggered((prev) => !prev)}
                    className="rounded-full border border-[#DC220B]/30 bg-white px-4 py-2 text-xs font-semibold text-[#DC220B] transition-colors hover:bg-[#FDECEB] cursor-pointer"
                  >
                    {t.portal.m3View.testForbiddenBtn}
                  </button>
                </div>
              </div>

              {signedUrlTtl && (
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#00752E]/25 bg-[#EAF6EE] p-3.5 text-xs font-medium text-[#00752E]">
                  <span>{t.portal.m3View.signedUrlActive}</span>
                  <span className="font-mono font-bold">{signedUrlTtl}s</span>
                </div>
              )}

              {forbiddenTriggered && (
                <div className="flex items-center gap-2 rounded-2xl border border-[#DC220B]/25 bg-[#FDECEB] p-3.5 text-xs font-medium text-[#AC1300]">
                  <ShieldX className="h-4 w-4 shrink-0 text-[#DC220B]" />
                  <span>{t.portal.m3View.forbiddenMessage}</span>
                </div>
              )}
            </div>
          </section>
        )}

        {activeTab === 'progres' && (
          <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#00752E]">
                  <Lock className="h-4 w-4" />
                  <span>PROGRES · READ-ONLY</span>
                </div>
                <h2 className="mt-1 text-lg font-bold text-[#1D1D1F] sm:text-xl">
                  {t.portal.progresView.heading}
                </h2>
                <p className="mt-0.5 text-xs text-[#6E6E73] sm:text-sm">
                  {t.portal.progresView.subheading}
                </p>
              </div>
              <StatusBadge
                variant={chaos.progresOffline ? 'orange' : 'green'}
                mono
                icon={<Lock className="h-3 w-3" />}
              >
                {chaos.progresOffline
                  ? t.portal.progresView.cachedBadge
                  : t.portal.progresView.lockBadge}
              </StatusBadge>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-4">
                <div className="text-xs text-[#6E6E73]">
                  {t.portal.progresView.matriculeLabel}
                </div>
                <div className="mt-1 font-mono text-base font-bold text-[#1D1D1F]">
                  23233401928
                </div>
              </div>
              <div className="rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-4">
                <div className="text-xs text-[#6E6E73]">
                  {t.portal.progresView.averageLabel}
                </div>
                <div className="mt-1 font-mono text-base font-bold text-[#00752E]">
                  14.62 / 20
                </div>
              </div>
              <div className="rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-4">
                <div className="text-xs text-[#6E6E73]">
                  {t.portal.progresView.creditsLabel}
                </div>
                <div className="mt-1 font-mono text-base font-bold text-[#1D1D1F]">
                  30 / 30
                </div>
              </div>
              <div className="rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-4">
                <div className="text-xs text-[#6E6E73]">
                  {t.portal.progresView.statusLabel}
                </div>
                <div className="mt-1 text-sm font-bold text-[#00752E]">
                  {t.portal.progresView.enrolledStatus}
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between text-xs text-[#6E6E73]">
              <span>{t.portal.progresView.syncTimestamp}</span>
              <span className="font-mono">2026-12-03 · 15:20:00 UTC</span>
            </div>
          </section>
        )}

        {activeTab === 'audit' && (
          <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 sm:p-6">
            <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#00752E]">
              <ShieldCheck className="h-4 w-4" />
              <span>AUDIT · EXCLUSIONS</span>
            </div>
            <h2 className="mt-1 text-lg font-bold text-[#1D1D1F] sm:text-xl">
              {t.portal.auditView.heading}
            </h2>
            <p className="mt-0.5 text-xs text-[#6E6E73] sm:text-sm">
              {t.portal.auditView.subheading}
            </p>

            <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* 3-State Timeline */}
              <div className="rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-4 lg:col-span-7">
                <h3 className="text-sm font-bold text-[#1D1D1F]">
                  {t.portal.auditView.timelineTitle}
                </h3>
                <div className="mt-3 space-y-2.5">
                  <div className="flex items-start justify-between gap-3 rounded-xl border border-[#E5E5EA] bg-white p-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#1D1D1F] sm:text-sm">
                        {t.bento.m4.events.greenTitle}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-[#6E6E73]">
                        {t.bento.m4.events.greenMeta}
                      </div>
                    </div>
                    <StatusBadge variant="green">
                      {t.portal.auditView.severityValid}
                    </StatusBadge>
                  </div>

                  <div className="flex items-start justify-between gap-3 rounded-xl border border-[#E5E5EA] bg-white p-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#1D1D1F] sm:text-sm">
                        {t.bento.m4.events.orangeTitle}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-[#6E6E73]">
                        {t.bento.m4.events.orangeMeta}
                      </div>
                    </div>
                    <StatusBadge variant="orange">
                      {t.portal.auditView.severityWarning}
                    </StatusBadge>
                  </div>

                  <div className="flex items-start justify-between gap-3 rounded-xl border border-[#E5E5EA] bg-white p-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#1D1D1F] sm:text-sm">
                        {t.bento.m4.events.redTitle}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-[#6E6E73]">
                        {t.bento.m4.events.redMeta}
                      </div>
                    </div>
                    <StatusBadge variant="red">
                      {t.portal.auditView.severityAlert}
                    </StatusBadge>
                  </div>
                </div>
              </div>

              {/* Exclusions Card */}
              <div className="rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-4 lg:col-span-5">
                <h3 className="text-sm font-bold text-[#1D1D1F]">
                  {t.portal.auditView.exclusionsTitle}
                </h3>
                <div className="mt-3 space-y-2.5">
                  <div className="rounded-xl border border-[#E5E5EA] bg-white p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#1D1D1F]">
                        {t.portal.roles.A1_G1.userName}
                      </span>
                      <span className="font-mono text-[11px] text-[#6E6E73]">G1</span>
                    </div>
                    <div className="mt-2">
                      <StatusBadge variant="green">
                        {t.portal.auditView.exclusionCleared}
                      </StatusBadge>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#DC220B]/20 bg-white p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#1D1D1F]">
                        {t.portal.roles.A1_G2.userName}
                      </span>
                      <span className="font-mono text-[11px] text-[#6E6E73]">G2</span>
                    </div>
                    <div className="mt-2">
                      <StatusBadge variant="red">
                        {t.portal.auditView.exclusionThreshold}
                      </StatusBadge>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}
      </main>

      <DemoControlBar
        activePreset={activePreset}
        chaos={chaos}
        onUserChange={handleUserChange}
        onChaosChange={setChaos}
      />
    </div>
  );
}
