'use client';

import React, { useState } from 'react';
import { ShieldAlert, Sparkles, Wifi, WifiOff } from 'lucide-react';
import config from '@/config/index';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { DemoPreset } from '@/i18n/dictionaries';

export interface DemoUser {
  id: string;
  preset: DemoPreset;
  role: DemoPreset;
  name: string;
  department: string;
  group?: string;
}

export interface ChaosState {
  r13Offline: boolean;
  progresOffline: boolean;
}

interface DemoControlBarProps {
  activePreset: DemoPreset;
  chaos: ChaosState;
  onUserChange: (user: DemoUser) => void;
  onChaosChange: (next: ChaosState) => void;
}

const PRESETS: DemoPreset[] = ['N1', 'A2', 'A1_G1', 'A1_G2', 'N2'];

export function DemoControlBar({
  activePreset,
  chaos,
  onUserChange,
  onChaosChange,
}: DemoControlBarProps) {
  const { t } = useLanguage();
  const [switchingPreset, setSwitchingPreset] = useState<DemoPreset | null>(null);
  const [chaosPending, setChaosPending] = useState(false);
  const [apiMode, setApiMode] = useState<'live' | 'local'>('live');

  async function handleRoleSwitch(preset: DemoPreset) {
    setSwitchingPreset(preset);
    const roleMeta = t.portal.roles[preset];
    const fallbackUser: DemoUser = {
      id: `demo-${preset.toLowerCase()}`,
      preset,
      role: preset,
      name: roleMeta.userName,
      department: roleMeta.department,
      group: roleMeta.group,
    };

    try {
      const response = await fetch(`${config.apiBaseUrl}/auth/demo-switch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preset }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = (await response.json()) as {
        token?: string;
        user?: Partial<DemoUser>;
      };

      const resolvedUser: DemoUser = {
        id: data.user?.id ?? fallbackUser.id,
        preset,
        role: (data.user?.role as DemoPreset | undefined) ?? preset,
        name: data.user?.name ?? fallbackUser.name,
        department: data.user?.department ?? fallbackUser.department,
        group: data.user?.group ?? fallbackUser.group,
      };

      try {
        if (data.token) {
          window.localStorage.setItem('ittar_token', data.token);
        }
        window.localStorage.setItem('ittar_user', JSON.stringify(resolvedUser));
      } catch {
        // Ignore storage errors
      }

      setApiMode('live');
      onUserChange(resolvedUser);
    } catch {
      try {
        window.localStorage.setItem('ittar_token', `local-demo-jwt-${preset}`);
        window.localStorage.setItem('ittar_user', JSON.stringify(fallbackUser));
      } catch {
        // Ignore storage errors
      }
      setApiMode('local');
      onUserChange(fallbackUser);
    } finally {
      setSwitchingPreset(null);
    }
  }

  async function handleChaosToggle(key: keyof ChaosState) {
    const next: ChaosState = {
      ...chaos,
      [key]: !chaos[key],
    };
    onChaosChange(next);
    setChaosPending(true);

    try {
      const response = await fetch(`${config.apiBaseUrl}/mocks/chaos`, {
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

  return (
    <aside
      aria-label={t.portal.demoBar.roleLabel}
      className="sticky bottom-3 sm:bottom-5 z-30 mx-auto w-full max-w-5xl px-3 sm:px-6"
    >
      <div className="rounded-2xl border border-[#E5E5EA] bg-white/92 p-3 shadow-[0_14px_40px_-14px_rgba(29,29,31,0.16)] backdrop-blur-xl sm:px-4 sm:py-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Role Switcher */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73] shrink-0">
              <Sparkles className="h-3.5 w-3.5 text-[#00752E]" />
              <span>{t.portal.demoBar.roleLabel}</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {PRESETS.map((preset) => {
                const active = activePreset === preset;
                const isLoading = switchingPreset === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    disabled={switchingPreset !== null}
                    onClick={() => void handleRoleSwitch(preset)}
                    className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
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
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73]">
                <ShieldAlert className="h-3.5 w-3.5 text-[#D97706]" />
                <span>{t.portal.demoBar.chaosLabel}</span>
              </span>

              <button
                type="button"
                disabled={chaosPending}
                onClick={() => void handleChaosToggle('r13Offline')}
                aria-pressed={chaos.r13Offline}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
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
                disabled={chaosPending}
                onClick={() => void handleChaosToggle('progresOffline')}
                aria-pressed={chaos.progresOffline}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-all cursor-pointer ${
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
                {apiMode === 'live' ? t.portal.demoBar.apiLive : t.portal.demoBar.apiLocalFallback}
              </span>
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}
