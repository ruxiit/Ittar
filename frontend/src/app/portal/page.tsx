'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Lock, AlertTriangle, Loader2, Menu, ShieldAlert } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { DemoPreset, PortalTabId } from '@/i18n/dictionaries';
import { apiRequest } from '@/lib/api';
import { tabsForRole } from '@/lib/rbac';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';
import { NotificationBell } from '@/components/ui/NotificationBell';
import { IttarLogo } from '@/components/brand/IttarLogo';
import {
  DemoControlBar,
  switchDemoPresetApi,
  type ChaosState,
  type DemoUser,
} from '@/components/ui/DemoControlBar';
import {
  getStoredAuthUser,
  logoutSession,
  roleToDemoPreset,
  TOKEN_STORAGE_KEY,
  verifyCurrentSession,
  type AuthSessionUser,
  type DelegatablePermission,
} from '@/lib/auth';
import {
  RoleSidebar,
  ROLE_SIDEBAR_CONFIG,
  type WishesCampaignBadgeInfo,
} from '@/components/portal/RoleSidebar';
import { AdminLogPanel } from '@/components/portal/AdminLogPanel';
import { DelegationPanel } from '@/components/portal/DelegationPanel';
import { M1TimetablePanel } from '@/components/portal/M1TimetablePanel';
import { AcademicStructurePanel } from '@/components/portal/m1/AcademicStructurePanel';
import { M2AttendancePanel } from '@/components/portal/M2AttendancePanel';
import { M3ResourcesPanel } from '@/components/portal/M3ResourcesPanel';
import { ProgresReadOnlyPanel } from '@/components/portal/ProgresReadOnlyPanel';
import { W3ExclusionsAuditPanel } from '@/components/portal/W3ExclusionsAuditPanel';
import { M0WishesPanel } from '@/components/portal/M0WishesPanel';
import { M6DashboardsGovernancePanel } from '@/components/portal/M6DashboardsGovernancePanel';
import { RoomsAllocationPanel } from '@/components/portal/RoomsAllocationPanel';
import {
  M5SupervisionPanel,
  M6CvOrcidPanel,
} from '@/components/portal/BonusModulesPanel';

const VALID_PRESETS: DemoPreset[] = ['N1', 'N1_MATH', 'A2', 'A1_G1', 'A1_G2', 'A3', 'R2', 'N2', 'N3'];

function isValidPreset(value: string | null): value is DemoPreset {
  return Boolean(value && VALID_PRESETS.includes(value as DemoPreset));
}

function demoUserToAuthUser(demoUser: DemoUser): AuthSessionUser {
  return {
    id: demoUser.id,
    email: demoUser.email ?? '',
    nom_complet: demoUser.nom_complet || demoUser.name,
    role: demoUser.backendRole,
    matricule: demoUser.matricule ?? null,
    departement_id: demoUser.departement_id ?? null,
    faculte_id: demoUser.faculte_id ?? null,
    group_ids: demoUser.group_ids ?? [],
    delegated_permissions: Array.isArray(demoUser.delegated_permissions)
      ? (demoUser.delegated_permissions as DelegatablePermission[])
      : [],
  };
}

function PortalWorkspace() {
  const { t, lang, dir } = useLanguage();
  const router = useRouter();
  const searchParams = useSearchParams();
  const roleParam = searchParams.get('role');
  const tabParam = searchParams.get('tab') as PortalTabId | null;
  const qrSeanceParam = searchParams.get('qr_seance') || searchParams.get('seanceId');
  const qrTokenParam = searchParams.get('qr_token') || searchParams.get('token');

  const [authUser, setAuthUser] = useState<AuthSessionUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [selectedTab, setSelectedTab] = useState<PortalTabId>('timetable');
  const [pendingEdtId, setPendingEdtId] = useState<string | null>(null);
  const [pendingQrScan, setPendingQrScan] = useState<{ seanceId: string; token: string } | null>(
    null
  );
  const [notifRefreshTick, setNotifRefreshTick] = useState(0);
  const [wishesCampaignStatus, setWishesCampaignStatus] = useState<{
    active: boolean;
    canSubmit: boolean;
    campaign: WishesCampaignBadgeInfo | null;
  } | null>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [chaos, setChaos] = useState<ChaosState>({
    r13Offline: false,
    progresOffline: false,
  });

  // Enforce real JWT verification on mount (or handle explicit ?role= preset shortcut)
  useEffect(() => {
    let cancelled = false;

    async function initAuth() {
      if (isValidPreset(roleParam)) {
        const roleMeta = t.portal.roles[roleParam];
        const { user } = await switchDemoPresetApi(roleParam, roleMeta);
        if (cancelled) return;
        const normalized = demoUserToAuthUser(user);
        setAuthUser(normalized);
        const allowed = tabsForRole(normalized.role, normalized.delegated_permissions);
        const hasQrParams = Boolean(qrSeanceParam && qrTokenParam && allowed.includes('attendance'));
        if (hasQrParams && qrSeanceParam && qrTokenParam) {
          setPendingQrScan({ seanceId: qrSeanceParam.trim(), token: qrTokenParam.trim() });
          setSelectedTab('attendance');
        } else {
          setSelectedTab(tabParam && allowed.includes(tabParam) ? tabParam : (allowed[0] ?? 'timetable'));
        }
        setAuthReady(true);
        return;
      }

      const storedToken =
        typeof window !== 'undefined' ? window.localStorage.getItem(TOKEN_STORAGE_KEY) : null;
      const optimisticUser =
        storedToken && !storedToken.startsWith('local-demo-jwt-') ? getStoredAuthUser() : null;

      if (optimisticUser) {
        setAuthUser(optimisticUser);
        const allowed = tabsForRole(optimisticUser.role, optimisticUser.delegated_permissions);
        const hasQrParams = Boolean(qrSeanceParam && qrTokenParam && allowed.includes('attendance'));
        if (hasQrParams && qrSeanceParam && qrTokenParam) {
          setPendingQrScan({ seanceId: qrSeanceParam.trim(), token: qrTokenParam.trim() });
          setSelectedTab('attendance');
        } else {
          setSelectedTab(tabParam && allowed.includes(tabParam) ? tabParam : (allowed[0] ?? 'timetable'));
        }
        setAuthReady(true);
      }

      const verified = await verifyCurrentSession();
      if (cancelled) return;

      if (!verified) {
        const qs = searchParams.toString();
        const nextTarget = qs ? `/portal?${qs}` : '/portal';
        router.replace(`/login?next=${encodeURIComponent(nextTarget)}`);
        return;
      }

      setAuthUser(verified);
      if (!optimisticUser) {
        const allowed = tabsForRole(verified.role, verified.delegated_permissions);
        const hasQrParams = Boolean(qrSeanceParam && qrTokenParam && allowed.includes('attendance'));
        if (hasQrParams && qrSeanceParam && qrTokenParam) {
          setPendingQrScan({ seanceId: qrSeanceParam.trim(), token: qrTokenParam.trim() });
          setSelectedTab('attendance');
        } else {
          setSelectedTab(tabParam && allowed.includes(tabParam) ? tabParam : (allowed[0] ?? 'timetable'));
        }
        setAuthReady(true);
      }
    }

    void initAuth();
    return () => {
      cancelled = true;
    };
    // Run on initial mount and if ?role= changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roleParam]);

  useEffect(() => {
    function handleAuthInvalid() {
      logoutSession();
      const qs = searchParams.toString();
      const nextTarget = qs ? `/portal?${qs}` : '/portal';
      router.replace(`/login?next=${encodeURIComponent(nextTarget)}`);
    }
    window.addEventListener('ittar:auth-invalid', handleAuthInvalid);
    return () => {
      window.removeEventListener('ittar:auth-invalid', handleAuthInvalid);
    };
  }, [router, searchParams]);

  const handleUserChange = useCallback((nextUser: DemoUser) => {
    const normalized = demoUserToAuthUser(nextUser);
    setAuthUser(normalized);
    const nextAllowed = tabsForRole(normalized.role, normalized.delegated_permissions);
    setSelectedTab((prev) =>
      nextAllowed.includes(prev) ? prev : (nextAllowed[0] ?? 'timetable')
    );
  }, []);

  // Keep R2_ADJOINT delegated permissions synced when N2 updates them or on refresh
  const currentUserId = authUser?.id;
  const currentUserRole = authUser?.role;
  useEffect(() => {
    if (!currentUserId || currentUserRole !== 'R2_ADJOINT') return;
    let active = true;
    apiRequest<{ delegatedPermissions?: DelegatablePermission[] }>('/delegations/me', {
      skipCache: true,
    })
      .then((res) => {
        if (!active || !Array.isArray(res.delegatedPermissions)) return;
        setAuthUser((prev) => {
          if (!prev || prev.role !== 'R2_ADJOINT') return prev;
          const prevList = prev.delegated_permissions ?? [];
          const nextList = res.delegatedPermissions ?? [];
          if (
            prevList.length === nextList.length &&
            prevList.every((x, i) => x === nextList[i])
          ) {
            return prev;
          }
          return { ...prev, delegated_permissions: nextList };
        });
      })
      .catch(() => {
        // ignore fallback
      });
    return () => {
      active = false;
    };
  }, [currentUserId, currentUserRole, notifRefreshTick]);

  // Sync active wishes campaign status for A2_ENSEIGNANT countdown badge
  useEffect(() => {
    if (!currentUserId || currentUserRole !== 'A2_ENSEIGNANT') {
      setWishesCampaignStatus(null);
      return;
    }
    let active = true;
    apiRequest<{
      active: boolean;
      canSubmit: boolean;
      campaign: WishesCampaignBadgeInfo | null;
    }>('/wishes/campaign/status', { skipCache: true })
      .then((res) => {
        if (!active) return;
        setWishesCampaignStatus({
          active: Boolean(res.active),
          canSubmit: Boolean(res.canSubmit),
          campaign: res.campaign ?? null,
        });
      })
      .catch(() => {
        if (!active) return;
        setWishesCampaignStatus(null);
      });
    return () => {
      active = false;
    };
  }, [currentUserId, currentUserRole, notifRefreshTick]);

  const handleChaosChange = useCallback((nextChaos: ChaosState) => {
    setChaos(nextChaos);
  }, []);

  const handleDataChanged = useCallback(() => {
    setNotifRefreshTick((n) => n + 1);
  }, []);

  const handleQrScanConsumed = useCallback(() => {
    setPendingQrScan(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (
        url.searchParams.has('qr_seance') ||
        url.searchParams.has('qr_token') ||
        url.searchParams.has('seanceId') ||
        url.searchParams.has('token')
      ) {
        url.searchParams.delete('qr_seance');
        url.searchParams.delete('qr_token');
        url.searchParams.delete('seanceId');
        url.searchParams.delete('token');
        const nextUrl = `${url.pathname}${url.search ? url.search : ''}${url.hash}`;
        window.history.replaceState(null, '', nextUrl);
      }
    }
  }, []);

  const handleLogout = useCallback(() => {
    logoutSession();
    setMobileDrawerOpen(false);
    router.replace('/login');
  }, [router]);

  if (!authReady || !authUser) {
    return (
      <div
        dir={dir}
        className="flex min-h-screen flex-col items-center justify-center bg-[#FBFBFD] px-4 text-center"
      >
        <Loader2 className="h-7 w-7 animate-spin text-[#00752E]" />
        <p className="mt-3 text-sm font-medium text-[#6E6E73]">
          {lang === 'ar'
            ? 'جارٍ التحقق من الجلسة...'
            : lang === 'fr'
              ? 'Vérification de la session...'
              : 'Verifying session...'}
        </p>
      </div>
    );
  }

  const allowedTabs = tabsForRole(authUser.role, authUser.delegated_permissions);
  const activeTab = allowedTabs.includes(selectedTab) ? selectedTab : allowedTabs[0];
  const activePreset = roleToDemoPreset(authUser);
  const roleTheme = ROLE_SIDEBAR_CONFIG[authUser.role];
  const activeSectionMeta = activeTab ? roleTheme.items[activeTab] : undefined;

  return (
    <div dir={dir} className="flex min-h-screen bg-[#FBFBFD] text-[#1D1D1F] print:block print:min-h-0 print:bg-white">
      {/* Role-Tailored Sidebar (Desktop Sticky + Mobile Drawer) */}
      <RoleSidebar
        user={authUser}
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setPendingEdtId(null);
          setSelectedTab(tab);
        }}
        onLogout={handleLogout}
        mobileOpen={mobileDrawerOpen}
        onCloseMobile={() => setMobileDrawerOpen(false)}
        wishesCampaign={
          authUser.role === 'A2_ENSEIGNANT' &&
          wishesCampaignStatus?.active &&
          wishesCampaignStatus?.canSubmit
            ? wishesCampaignStatus.campaign
            : null
        }
      />

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col print:block">
        {/* Compact Mobile Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-[#E5E5EA] bg-white/90 px-3 backdrop-blur-xl lg:hidden print:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] text-[#1D1D1F]"
            >
              <Menu className="h-4 w-4" />
            </button>
            <IttarLogo variant="lockup" size="sm" />
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold ${roleTheme.badgeBg}`}>
              {roleTheme.shortCode}
            </span>
            <NotificationBell
              lang={lang}
              userId={authUser.id}
              allowedTabs={allowedTabs}
              onNavigateTab={setSelectedTab}
              refreshSignal={notifRefreshTick}
            />
            <LanguageSwitcher compact />
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 space-y-5 px-3 py-5 pb-20 sm:px-6 sm:py-7 print:max-w-none print:space-y-0 print:p-0">
          {/* Mode Dégradé Banner (R13 Chaos ON) */}
          {chaos.r13Offline && (
            <div
              role="status"
              className="flex items-start gap-3 rounded-2xl border border-[#D97706]/35 bg-[#FEF3C7] p-4 text-[#92400E] print:hidden"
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
              <StatusBadge variant="orange" mono>
                Mode Dégradé
              </StatusBadge>
            </div>
          )}

          {/* PROGRES Offline Banner (PROGRES Chaos ON) */}
          {chaos.progresOffline && (
            <div
              role="status"
              className="flex items-start gap-3 rounded-2xl border border-[#DC220B]/30 bg-[#FDECEB] p-4 text-[#AC1300] print:hidden"
            >
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#DC220B]" />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold">{t.portal.progresOfflineTitle}</div>
                <p className="mt-1 text-xs leading-relaxed sm:text-sm">
                  {t.portal.progresOfflineDesc}
                </p>
              </div>
              <StatusBadge variant="red" mono>
                PROGRES 503
              </StatusBadge>
            </div>
          )}

          {/* Clean Workspace Context Header (Desktop only; mobile uses sticky top bar) */}
          <section className="hidden lg:flex flex-row items-center justify-between gap-3 rounded-3xl border border-[#E5E5EA] bg-white p-5 shadow-2xs print:hidden">
            <div className="min-w-0">
              <h1 className="text-lg font-bold tracking-tight text-[#1D1D1F] sm:text-xl">
                {activeTab
                  ? activeSectionMeta?.label[lang] ?? t.portal.tabs[activeTab]
                  : roleTheme.title[lang]}
              </h1>
            </div>

            <div className="flex items-center gap-2.5">
              <NotificationBell
                lang={lang}
                userId={authUser.id}
                allowedTabs={allowedTabs}
                onNavigateTab={setSelectedTab}
                refreshSignal={notifRefreshTick}
              />
            </div>
          </section>

          {/* Active Module Panel */}
          <div key={`${authUser.id}-${authUser.role}-${activeTab ?? 'none'}`}>
            {authUser.role === 'R2_ADJOINT' && allowedTabs.length === 0 ? (
              <section className="rounded-3xl border border-[#E5E5EA] bg-white p-8 text-center space-y-3">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#1E3A8A]">
                  <Lock className="h-6 w-6" />
                </div>
                <h2 className="text-base font-bold text-[#1D1D1F]">
                  {lang === 'ar'
                    ? 'حساب نائب العميد R2 — صفر صلاحيات مفعّلة حالياً'
                    : lang === 'fr'
                      ? 'Compte Adjoint Pédagogie (R2) — 0 permission active'
                      : 'Pedagogy Deputy (R2) — 0 Active Permissions'}
                </h2>
                <p className="mx-auto max-w-lg text-xs leading-relaxed text-[#6E6E73] sm:text-sm">
                  {lang === 'ar'
                    ? 'في البداية لا يمتلك الدور R2 أي صلاحية. انتقل إلى حساب العميد (N2) ثم افتح تبويب «تفويض الصلاحيات R2» لتفعيل الحقوق التي يمتلكها N2.'
                    : lang === 'fr'
                      ? 'Au départ, R2 ne dispose d’aucune permission. Basculez sur le compte Doyen (N2) et ouvrez l’onglet « Délégation R2 » dans la barre latérale pour activer tout ou partie des droits détenus par N2.'
                      : 'By default, R2 starts with zero permissions. Switch to the Dean (N2) account and open the "R2 Delegation" sidebar tab to toggle any N2-held permissions.'}
                </p>
              </section>
            ) : null}

            {activeTab === 'timetable' && (
              <M1TimetablePanel
                userRole={authUser.role}
                userId={authUser.id}
                userGroupIds={authUser.group_ids}
                delegatedPermissions={authUser.delegated_permissions}
                r13Offline={chaos.r13Offline}
                initialEdtId={pendingEdtId}
                onDataChanged={handleDataChanged}
              />
            )}

            {activeTab === 'structure' && authUser.role === 'N1_CHEF_DEPT' && (
              <AcademicStructurePanel
                onDataChanged={handleDataChanged}
                onOpenEdt={(edtId) => {
                  setPendingEdtId(edtId);
                  setSelectedTab('timetable');
                }}
              />
            )}

            {activeTab === 'attendance' && (
              <M2AttendancePanel
                userRole={authUser.role}
                userId={authUser.id}
                delegatedPermissions={authUser.delegated_permissions}
                initialQrScan={pendingQrScan}
                onQrScanConsumed={handleQrScanConsumed}
                onDataChanged={handleDataChanged}
              />
            )}

            {activeTab === 'resources' && (
              <M3ResourcesPanel
                userId={authUser.id}
                userRole={authUser.role}
                delegatedPermissions={authUser.delegated_permissions}
              />
            )}

            {activeTab === 'progres' && (
              <ProgresReadOnlyPanel
                userId={authUser.id}
                userRole={authUser.role}
                delegatedPermissions={authUser.delegated_permissions}
                progresOffline={chaos.progresOffline}
                refreshSignal={notifRefreshTick}
              />
            )}

            {activeTab === 'audit' && (
              <W3ExclusionsAuditPanel
                userId={authUser.id}
                userRole={authUser.role}
                delegatedPermissions={authUser.delegated_permissions}
                onDataChanged={handleDataChanged}
              />
            )}

            {activeTab === 'delegation' && (
              <DelegationPanel onDataChanged={handleDataChanged} />
            )}

            {activeTab === 'adminLog' && <AdminLogPanel userRole={authUser.role} />}

            {activeTab === 'wishes' && (
              <M0WishesPanel
                userRole={authUser.role}
                delegatedPermissions={authUser.delegated_permissions}
                onDataChanged={handleDataChanged}
              />
            )}

            {activeTab === 'dashboards' && (
              <M6DashboardsGovernancePanel
                userRole={authUser.role}
                delegatedPermissions={authUser.delegated_permissions}
                onDataChanged={handleDataChanged}
              />
            )}

            {activeTab === 'rooms' && (
              <RoomsAllocationPanel
                userRole={authUser.role}
                userDepartementId={authUser.departement_id}
                delegatedPermissions={authUser.delegated_permissions}
                onDataChanged={handleDataChanged}
              />
            )}

            {activeTab === 'supervision' && <M5SupervisionPanel userRole={authUser.role} />}

            {activeTab === 'cv' && <M6CvOrcidPanel userRole={authUser.role} />}
          </div>
        </main>

        {/* Floating Demo Switcher Bar (Sticky bottom inside content column, Hidden in Print) */}
        <DemoControlBar
          activePreset={activePreset}
          chaos={chaos}
          onUserChange={handleUserChange}
          onChaosChange={handleChaosChange}
          onClockAdvanced={handleDataChanged}
        />
      </div>
    </div>
  );
}

export default function PortalPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#FBFBFD] text-sm text-[#6E6E73]">
          …
        </div>
      }
    >
      <PortalWorkspace />
    </Suspense>
  );
}
