'use client';

import React, { useEffect, useState } from 'react';
import { Clock, ShieldAlert, Sparkles, Wifi, WifiOff } from 'lucide-react';
import { getApiBaseUrl } from '@/config/index';
import { clearApiCache } from '@/lib/api';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { DemoPreset } from '@/i18n/dictionaries';

export type CanonicalRole =
  | 'A1_ETUDIANT'
  | 'A2_ENSEIGNANT'
  | 'A3_ATS'
  | 'R2_ADJOINT'
  | 'N1_CHEF_DEPT'
  | 'N2_DOYEN'
  | 'N3_RECTORAT';

export const PRESET_TO_ROLE: Record<DemoPreset, CanonicalRole> = {
  N1: 'N1_CHEF_DEPT',
  N1_MATH: 'N1_CHEF_DEPT',
  A2: 'A2_ENSEIGNANT',
  A1_G1: 'A1_ETUDIANT',
  A1_G2: 'A1_ETUDIANT',
  A3: 'A3_ATS',
  R2: 'R2_ADJOINT',
  N2: 'N2_DOYEN',
  N3: 'N3_RECTORAT',
};

const PRESET_TO_FALLBACK_ID: Record<DemoPreset, string> = {
  N1: '00000007-0000-4000-8000-000000000002',
  N1_MATH: '00000007-0000-4000-8000-000000000005',
  A2: '00000006-0000-4000-8000-000000000001',
  A1_G1: '00000004-0000-4000-8000-000000000001',
  A1_G2: '00000004-0000-4000-8000-000000000031',
  A3: '00000007-0000-4000-8000-000000000001',
  R2: '00000007-0000-4000-8000-000000000006',
  N2: '00000007-0000-4000-8000-000000000003',
  N3: '00000007-0000-4000-8000-000000000004',
};

const PRESET_TO_FALLBACK_GROUPS: Record<DemoPreset, string[]> = {
  N1: [],
  N1_MATH: [],
  A2: [],
  A1_G1: ['00000003-0000-4000-8000-000000000001'],
  A1_G2: ['00000003-0000-4000-8000-000000000002'],
  A3: [],
  R2: [],
  N2: [],
  N3: [],
};

export interface DemoUser {
  id: string;
  preset: DemoPreset;
  role: DemoPreset;
  backendRole: CanonicalRole;
  name: string;
  nom_complet: string;
  email?: string;
  matricule?: string | null;
  departement_id?: string | null;
  faculte_id?: string | null;
  group_ids: string[];
  delegated_permissions?: string[];
  department: string;
  group?: string;
}

export interface ChaosState {
  r13Offline: boolean;
  progresOffline: boolean;
}

interface BackendAuthUser {
  id: string;
  email: string;
  nom_complet: string;
  role: CanonicalRole;
  matricule?: string | null;
  departement_id?: string | null;
  faculte_id?: string | null;
  group_ids?: string[];
  delegated_permissions?: string[];
}

interface DemoControlBarProps {
  activePreset: DemoPreset;
  chaos: ChaosState;
  onUserChange: (user: DemoUser) => void;
  onChaosChange: (next: ChaosState) => void;
  onClockAdvanced?: () => void;
}

const PRESETS: DemoPreset[] = ['N1', 'N1_MATH', 'A2', 'A1_G1', 'A1_G2', 'A3', 'R2', 'N2', 'N3'];

export function buildFallbackDemoUser(
  preset: DemoPreset,
  roleMeta: { userName: string; department: string; group?: string }
): DemoUser {
  return {
    id: PRESET_TO_FALLBACK_ID[preset],
    preset,
    role: preset,
    backendRole: PRESET_TO_ROLE[preset],
    name: roleMeta.userName,
    nom_complet: roleMeta.userName,
    group_ids: PRESET_TO_FALLBACK_GROUPS[preset],
    department: roleMeta.department,
    group: roleMeta.group,
  };
}

export async function switchDemoPresetApi(
  preset: DemoPreset,
  roleMeta: { userName: string; department: string; group?: string }
): Promise<{ user: DemoUser; mode: 'live' | 'local' }> {
  const fallbackUser = buildFallbackDemoUser(preset, roleMeta);

  let serverResponded = false;
  try {
    const response = await fetch(`${getApiBaseUrl()}/auth/demo-switch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ preset }),
    });
    serverResponded = true;

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = (await response.json()) as {
      token?: string;
      user?: Partial<BackendAuthUser>;
    };

    const resolvedUser: DemoUser = {
      id: data.user?.id ?? fallbackUser.id,
      preset,
      role: preset,
      backendRole: data.user?.role ?? fallbackUser.backendRole,
      name: data.user?.nom_complet ?? fallbackUser.name,
      nom_complet: data.user?.nom_complet ?? fallbackUser.nom_complet,
      email: data.user?.email,
      matricule: data.user?.matricule ?? null,
      departement_id: data.user?.departement_id ?? null,
      group_ids: Array.isArray(data.user?.group_ids)
        ? data.user.group_ids
        : fallbackUser.group_ids,
      delegated_permissions: Array.isArray(data.user?.delegated_permissions)
        ? data.user.delegated_permissions
        : [],
      department: fallbackUser.department,
      group: fallbackUser.group,
    };

    try {
      clearApiCache();
      if (data.token) {
        window.localStorage.setItem('ittar_token', data.token);
      }
      window.localStorage.setItem('ittar_user', JSON.stringify(resolvedUser));
    } catch {
      // Ignore storage errors
    }

    return { user: resolvedUser, mode: 'live' };
  } catch {
    if (!serverResponded) {
      try {
        clearApiCache();
        window.localStorage.setItem('ittar_token', `local-demo-jwt-${preset}`);
        window.localStorage.setItem('ittar_user', JSON.stringify(fallbackUser));
      } catch {
        // Ignore storage errors
      }
    }
    return { user: fallbackUser, mode: serverResponded ? 'live' : 'local' };
  }
}

export function DemoControlBar({
  activePreset,
  chaos,
  onUserChange,
  onChaosChange,
  onClockAdvanced,
}: DemoControlBarProps) {
  const { t } = useLanguage();
  const [switchingPreset, setSwitchingPreset] = useState<DemoPreset | null>(null);
  const [chaosPending, setChaosPending] = useState(false);
  const [apiMode, setApiMode] = useState<'live' | 'local'>('live');
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.altKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.shiftKey &&
        !event.repeat &&
        (event.code === 'KeyX' || event.key.toLowerCase() === 'x')
      ) {
        event.preventDefault();
        setIsVisible((prev) => !prev);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch(`${getApiBaseUrl()}/mocks/chaos`)
      .then((response) => {
        if (!response.ok) throw new Error('offline');
        return response.json() as Promise<Partial<ChaosState>>;
      })
      .then((data) => {
        if (!active) return;
        if (
          typeof data.r13Offline === 'boolean' &&
          typeof data.progresOffline === 'boolean'
        ) {
          onChaosChange({
            r13Offline: data.r13Offline,
            progresOffline: data.progresOffline,
          });
        }
        setApiMode('live');
      })
      .catch(() => {
        if (active) setApiMode('local');
      });

    return () => {
      active = false;
    };
  }, [onChaosChange]);

  async function handleRoleSwitch(preset: DemoPreset) {
    setSwitchingPreset(preset);
    const roleMeta = t.portal.roles[preset];
    const result = await switchDemoPresetApi(preset, roleMeta);
    setApiMode(result.mode);
    onUserChange(result.user);
    setSwitchingPreset(null);
  }

  async function handleChaosToggle(key: keyof ChaosState) {
    const next: ChaosState = {
      ...chaos,
      [key]: !chaos[key],
    };
    onChaosChange(next);
    setChaosPending(true);

    try {
      const response = await fetch(`${getApiBaseUrl()}/mocks/chaos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      setApiMode('live');
    } catch {
      setApiMode('local');
    } finally {
      setChaosPending(false);
    }
  }

  if (!isVisible) {
    return null;
  }

  return (
    <aside
      aria-label={t.portal.demoBar.roleLabel}
      className="sticky bottom-3 z-30 mx-auto w-full max-w-6xl px-3 sm:bottom-5 sm:px-6 print:hidden"
    >
      <div className="rounded-2xl border border-[#E5E5EA] bg-white/92 p-3 shadow-[0_14px_40px_-14px_rgba(29,29,31,0.16)] backdrop-blur-xl sm:px-4 sm:py-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Role Switcher */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex shrink-0 items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#6E6E73] uppercase">
              <Sparkles className="h-3.5 w-3.5 text-[#00752E]" />
              <span>{t.portal.demoBar.roleLabel}</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {PRESETS.map((preset) => {
                const active = activePreset === preset;
                const isLoading = switchingPreset === preset;
                if (!isVisible) {
    return null;
  }

  return (
                  <button
                    key={preset}
                    type="button"
                    disabled={switchingPreset !== null}
                    onClick={() => void handleRoleSwitch(preset)}
                    className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-all ${
                      active
                        ? 'border-[#00752E] bg-[#00752E] text-white shadow-xs'
                        : 'border-[#E5E5EA] bg-[#F5F5F7] text-[#1D1D1F] hover:border-[#00752E]/40 hover:bg-[#EAF6EE]'
                    } disabled:opacity-60`}
                  >
                    <span className="font-mono text-[11px]">
                      {isLoading ? '...' : t.portal.roles[preset].label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Chaos Switch + API Status */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E5EA] pt-2.5 lg:border-t-0 lg:pt-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold tracking-wider text-[#6E6E73] uppercase">
                <ShieldAlert className="h-3.5 w-3.5 text-[#D97706]" />
                <span>{t.portal.demoBar.chaosLabel}</span>
              </span>

              <button
                type="button"
                disabled={chaosPending}
                onClick={() => void handleChaosToggle('r13Offline')}
                aria-pressed={chaos.r13Offline}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-all ${
                  chaos.r13Offline
                    ? 'border-[#D97706] bg-[#FEF3C7] text-[#92400E]'
                    : 'border-[#E5E5EA] bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    chaos.r13Offline ? 'bg-[#D97706]' : 'bg-[#6E6E73]/50'
                  }`}
                />
                <span>{t.portal.demoBar.r13Toggle}</span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  try {
                    await fetch(`${getApiBaseUrl()}/mocks/clock/advance`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ minutes: 15 }),
                    });
                    const token =
                      typeof window !== 'undefined'
                        ? window.localStorage.getItem('ittar_token')
                        : null;
                    if (token && !token.startsWith('local-demo-jwt-')) {
                      await fetch(`${getApiBaseUrl()}/rattrapages/teacher-absences/scan`, {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                          Authorization: `Bearer ${token}`,
                        },
                        body: JSON.stringify({}),
                      });
                    }
                    clearApiCache();
                    onClockAdvanced?.();
                  } catch {
                    // ignore
                  }
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-2.5 py-1 text-xs font-medium text-[#1D1D1F] hover:bg-[#EAF6EE]"
              >
                <Clock className="h-3 w-3 text-[#00752E]" />
                <span>+15m</span>
              </button>

              <button
                type="button"
                disabled={chaosPending}
                onClick={() => void handleChaosToggle('progresOffline')}
                aria-pressed={chaos.progresOffline}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-all ${
                  chaos.progresOffline
                    ? 'border-[#DC220B] bg-[#FDECEB] text-[#AC1300]'
                    : 'border-[#E5E5EA] bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    chaos.progresOffline ? 'bg-[#DC220B]' : 'bg-[#6E6E73]/50'
                  }`}
                />
                <span>{t.portal.demoBar.progresToggle}</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-medium ${
                  apiMode === 'live'
                    ? 'bg-[#EAF6EE] text-[#00752E]'
                    : 'bg-[#F5F5F7] text-[#6E6E73]'
                }`}
              >
                {apiMode === 'live' ? (
                  <Wifi className="h-3 w-3" />
                ) : (
                  <WifiOff className="h-3 w-3" />
                )}
                <span>
                  {apiMode === 'live'
                    ? t.portal.demoBar.apiLive
                    : t.portal.demoBar.apiLocalFallback}
                </span>
              </span>
              <kbd
                dir="ltr"
                className="hidden items-center rounded border border-[#E5E5EA] bg-[#F5F5F7] px-1.5 py-0.5 font-mono text-[10px] text-[#6E6E73] sm:inline-flex"
              >
                Alt+X
              </kbd>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
