'use client';

import React, { useState } from 'react';
import { AnimatePresence, motion, type PanInfo } from 'framer-motion';
import {
  Award,
  BookCheck,
  Check,
  Clock,
  Coffee,
  Gauge,
  Loader2,
  Moon,
  Scale,
  SlidersHorizontal,
  Sun,
  Video,
} from 'lucide-react';
import type { Lang } from '@/i18n/dictionaries';
import type { M6SimpleLabels } from './labels';
import { AppleStepper, AppleSwitch } from './ApplePrimitives';
import type { DepartmentSettingsData, TimeGridData } from './types';

interface Props {
  lang: Lang;
  L: M6SimpleLabels;
  settings: DepartmentSettingsData;
  setSettings: React.Dispatch<React.SetStateAction<DepartmentSettingsData | null>>;
  grids: TimeGridData[];
  setGrids: React.Dispatch<React.SetStateAction<TimeGridData[]>>;
  onSaveSettings: () => Promise<boolean>;
  onSaveGrid: (grid: TimeGridData) => Promise<boolean>;
}

export function SettingsAndGrids({
  lang,
  L,
  settings,
  setSettings,
  grids,
  setGrids,
  onSaveSettings,
  onSaveGrid,
}: Props) {
  const isRtl = lang === 'ar';
  const [savingSettings, setSavingSettings] = useState(false);
  const [savedSettings, setSavedSettings] = useState(false);

  const [activeGridIdx, setActiveGridIdx] = useState(0);
  const [gridDir, setGridDir] = useState(1);
  const [savingGrid, setSavingGrid] = useState(false);
  const [savedGrid, setSavedGrid] = useState(false);

  const safeGridIdx = grids.length > 0 ? Math.min(activeGridIdx, grids.length - 1) : 0;
  const currentGrid = grids[safeGridIdx] ?? null;

  const allModulesCounted =
    settings.modules.length > 0 && settings.modules.every((m) => m.absences_comptees);

  async function handleSaveSettings() {
    setSavingSettings(true);
    const ok = await onSaveSettings();
    setSavingSettings(false);
    if (ok) {
      setSavedSettings(true);
      setTimeout(() => setSavedSettings(false), 1800);
    }
  }

  async function handleSaveGrid(grid: TimeGridData) {
    setSavingGrid(true);
    const ok = await onSaveGrid(grid);
    setSavingGrid(false);
    if (ok) {
      setSavedGrid(true);
      setTimeout(() => setSavedGrid(false), 1800);
    }
  }

  function flipGrid(nextIdx: number, dirOverride?: number) {
    if (grids.length < 2 || nextIdx === safeGridIdx) return;
    setGridDir(dirOverride ?? (nextIdx > safeGridIdx ? 1 : -1));
    setActiveGridIdx(nextIdx);
  }

  function handleGridSwipe(_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    if (grids.length < 2) return;
    if (Math.abs(info.offset.x) < 36 && Math.abs(info.velocity.x) < 220) return;
    const step = info.offset.x < 0 ? (isRtl ? -1 : 1) : isRtl ? 1 : -1;
    const nextIdx = (safeGridIdx + step + grids.length) % grids.length;
    flipGrid(nextIdx, info.offset.x < 0 ? 1 : -1);
  }

  return (
    <div className="space-y-4">
      {/* 1. Core Parameters & Weights (iOS Grouped Settings Card) */}
      <section className="rounded-[28px] border border-[#E5E5EA] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EAF6EE] text-[#00752E]">
              <SlidersHorizontal className="h-4 w-4" />
            </span>
            <span className="text-sm font-bold text-[#1D1D1F]">{L.segSettings}</span>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            disabled={savingSettings}
            onClick={() => void handleSaveSettings()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#00752E] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#005C24] disabled:opacity-60"
          >
            {savingSettings ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : savedSettings ? (
              <Check className="h-3.5 w-3.5" strokeWidth={2.75} />
            ) : null}
            <span>{savedSettings ? L.savedBtn : L.saveBtn}</span>
          </motion.button>
        </div>

        {/* Grouped Rows */}
        <div className="divide-y divide-[#E5E5EA] rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD]">
          {/* Row 1: Absence Threshold (Slider + Stepper) */}
          <div className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FDECEB] text-[#DC220B]">
                <Gauge className="h-4 w-4" />
              </span>
              <span className="text-xs font-semibold text-[#1D1D1F]">
                {L.absenceThreshold}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <input
                type="range"
                min={1}
                max={15}
                step={1}
                value={settings.params.seuil_absences}
                onPointerDown={(e) => e.stopPropagation()}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    params: { ...settings.params, seuil_absences: Number(e.target.value) },
                  })
                }
                aria-label={L.absenceThreshold}
                className="h-1.5 w-28 cursor-pointer accent-[#00752E] sm:w-36"
              />
              <AppleStepper
                value={settings.params.seuil_absences}
                min={1}
                max={20}
                step={1}
                onChange={(v) =>
                  setSettings({
                    ...settings,
                    params: { ...settings.params, seuil_absences: v },
                  })
                }
              />
            </div>
          </div>

          {/* Row 2: TD & TP Weights */}
          <div className="grid grid-cols-1 divide-y divide-[#E5E5EA] sm:grid-cols-2 sm:divide-y-0 sm:divide-x sm:rtl:divide-x-reverse">
            <div className="flex items-center justify-between gap-2 p-3.5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0284C7]">
                  <Scale className="h-4 w-4" />
                </span>
                <span className="text-xs font-semibold text-[#1D1D1F]">{L.tdWeight}</span>
              </div>
              <AppleStepper
                value={settings.params.ponderation_td}
                min={0.1}
                max={3}
                step={0.05}
                decimals={2}
                onChange={(v) =>
                  setSettings({
                    ...settings,
                    params: { ...settings.params, ponderation_td: v },
                  })
                }
              />
            </div>

            <div className="flex items-center justify-between gap-2 p-3.5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EAF6EE] text-[#00752E]">
                  <Scale className="h-4 w-4" />
                </span>
                <span className="text-xs font-semibold text-[#1D1D1F]">{L.tpWeight}</span>
              </div>
              <AppleStepper
                value={settings.params.ponderation_tp}
                min={0.1}
                max={3}
                step={0.05}
                decimals={2}
                onChange={(v) =>
                  setSettings({
                    ...settings,
                    params: { ...settings.params, ponderation_tp: v },
                  })
                }
              />
            </div>
          </div>

          {/* Row 3: Count CM Absences (iOS Switch) */}
          <div className="flex items-center justify-between gap-3 p-3.5">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#D97706]">
                <Video className="h-4 w-4" />
              </span>
              <span className="text-xs font-semibold text-[#1D1D1F]">{L.countLecture}</span>
            </div>

            <AppleSwitch
              checked={settings.params.compter_absences_cm}
              ariaLabel={L.countLecture}
              onChange={(checked) =>
                setSettings({
                  ...settings,
                  params: { ...settings.params, compter_absences_cm: checked },
                })
              }
            />
          </div>
        </div>

        {/* Counted Modules (Clean Icon+Code Tap Chips — Zero Repeated Text) */}
        {settings.modules.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#1D1D1F]">
                <BookCheck className="h-4 w-4 text-[#00752E]" />
                <span>{L.countedModules}</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  setSettings({
                    ...settings,
                    modules: settings.modules.map((m) => ({
                      ...m,
                      absences_comptees: !allModulesCounted,
                    })),
                  })
                }
                className="cursor-pointer rounded-full bg-[#F5F5F7] px-2.5 py-1 text-[11px] font-semibold text-[#6E6E73] transition-colors hover:text-[#1D1D1F]"
              >
                {L.toggleAll}
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {settings.modules.map((m) => {
                const active = m.absences_comptees;
                return (
                  <motion.button
                    key={m.id}
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    onClick={() =>
                      setSettings({
                        ...settings,
                        modules: settings.modules.map((x) =>
                          x.id === m.id
                            ? { ...x, absences_comptees: !x.absences_comptees }
                            : x
                        ),
                      })
                    }
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-xs font-bold transition-colors ${
                      active
                        ? 'border-[#00752E]/30 bg-[#EAF6EE] text-[#00752E]'
                        : 'border-[#E5E5EA] bg-[#F5F5F7] text-[#8E8E93]'
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 items-center justify-center rounded-full ${
                        active ? 'bg-[#00752E] text-white' : 'bg-[#D1D1D6] text-white'
                      }`}
                    >
                      <Check className="h-2.5 w-2.5" strokeWidth={3} />
                    </span>
                    <span>{m.code}</span>
                  </motion.button>
                );
              })}
            </div>
          </div>
        )}

        {/* Reference Hours per Rank (Compact Steppers) */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-[#1D1D1F]">
            <Award className="h-4 w-4 text-[#0284C7]" />
            <span>{L.rankHours}</span>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {Object.entries(settings.params.charges_reference).map(([grade, hours]) => (
              <div
                key={grade}
                className="flex flex-col items-center justify-between gap-2 rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-2.5"
              >
                <span className="font-mono text-xs font-bold text-[#1D1D1F]">{grade}</span>
                <AppleStepper
                  compact
                  value={hours}
                  min={1}
                  max={30}
                  step={0.5}
                  decimals={hours % 1 === 0 ? 0 : 1}
                  unit={L.hoursUnit}
                  onChange={(v) =>
                    setSettings({
                      ...settings,
                      params: {
                        ...settings.params,
                        charges_reference: {
                          ...settings.params.charges_reference,
                          [grade]: v,
                        },
                      },
                    })
                  }
                />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Swipeable Time Grid Card (Normal <-> Ramadan) */}
      {currentGrid && (
        <section className="rounded-[28px] border border-[#E5E5EA] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F5F5F7] text-[#1D1D1F]">
                <Clock className="h-4 w-4" />
              </span>
              <span className="text-sm font-bold text-[#1D1D1F]">{L.timeGridTitle}</span>
            </div>

            <div className="flex items-center gap-2">
              {grids.length > 1 && (
                <div className="inline-flex rounded-full bg-[#F5F5F7] p-0.5">
                  {grids.map((g, idx) => {
                    const active = idx === safeGridIdx;
                    const Icon = g.type === 'RAMADAN' ? Moon : Sun;
                    return (
                      <button
                        key={g.type}
                        type="button"
                        onClick={() => flipGrid(idx)}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-all ${
                          active
                            ? 'bg-white text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.08)]'
                            : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                        }`}
                      >
                        <Icon
                          className={`h-3.5 w-3.5 ${
                            g.type === 'RAMADAN' ? 'text-[#D97706]' : 'text-[#00752E]'
                          }`}
                        />
                        <span>{g.type === 'RAMADAN' ? L.gridRamadan : L.gridNormal}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                disabled={savingGrid}
                onClick={() => void handleSaveGrid(currentGrid)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#1D1D1F] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#3A3A3C] disabled:opacity-60"
              >
                {savingGrid ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : savedGrid ? (
                  <Check className="h-3.5 w-3.5" strokeWidth={2.75} />
                ) : null}
                <span>{savedGrid ? L.savedBtn : L.saveGridBtn}</span>
              </motion.button>
            </div>
          </div>

          <AnimatePresence mode="wait" custom={gridDir}>
            <motion.div
              key={currentGrid.type}
              custom={gridDir}
              initial={{ opacity: 0, x: gridDir * 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: gridDir * -24 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              drag={grids.length > 1 ? 'x' : false}
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.18}
              onDragEnd={handleGridSwipe}
              onPointerDown={(e) => {
                if (grids.length > 1) e.stopPropagation();
              }}
              style={{ touchAction: 'pan-y' }}
              className="space-y-3 rounded-2xl bg-[#F5F5F7]/75 p-3"
            >
              {/* Break Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#1D1D1F]">
                  <Coffee className="h-4 w-4 text-[#D97706]" />
                  <span>{L.breakLabel}</span>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    type="time"
                    value={currentGrid.pause_debut}
                    onChange={(e) =>
                      setGrids((prev) =>
                        prev.map((x) =>
                          x.type === currentGrid.type
                            ? { ...x, pause_debut: e.target.value }
                            : x
                        )
                      )
                    }
                    className="rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-2.5 py-1 font-mono text-xs font-semibold text-[#1D1D1F]"
                  />

                  <AppleStepper
                    compact
                    value={currentGrid.pause_duree_min}
                    min={0}
                    max={120}
                    step={5}
                    unit={L.minutesUnit}
                    onChange={(v) =>
                      setGrids((prev) =>
                        prev.map((x) =>
                          x.type === currentGrid.type ? { ...x, pause_duree_min: v } : x
                        )
                      )
                    }
                  />
                </div>
              </div>

              {/* Slots Grid */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {currentGrid.creneaux.map((c, idx) => (
                  <div
                    key={c.numero}
                    dir="ltr"
                    className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 font-mono text-xs shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#F5F5F7] text-[11px] font-bold text-[#1D1D1F]">
                      {c.numero}
                    </span>
                    <input
                      type="time"
                      value={c.debut}
                      onChange={(e) =>
                        setGrids((prev) =>
                          prev.map((x) =>
                            x.type === currentGrid.type
                              ? {
                                  ...x,
                                  creneaux: x.creneaux.map((slot, sIdx) =>
                                    sIdx === idx
                                      ? {
                                          ...slot,
                                          debut: e.target.value,
                                          label: `${e.target.value}-${slot.fin}`,
                                        }
                                      : slot
                                  ),
                                }
                              : x
                          )
                        )
                      }
                      className="min-w-0 flex-1 rounded-lg border border-[#E5E5EA] bg-[#FBFBFD] px-1.5 py-1 text-center font-semibold text-[#1D1D1F]"
                    />
                    <span className="text-[#8E8E93]">→</span>
                    <input
                      type="time"
                      value={c.fin}
                      onChange={(e) =>
                        setGrids((prev) =>
                          prev.map((x) =>
                            x.type === currentGrid.type
                              ? {
                                  ...x,
                                  creneaux: x.creneaux.map((slot, sIdx) =>
                                    sIdx === idx
                                      ? {
                                          ...slot,
                                          fin: e.target.value,
                                          label: `${slot.debut}-${e.target.value}`,
                                        }
                                      : slot
                                  ),
                                }
                              : x
                          )
                        )
                      }
                      className="min-w-0 flex-1 rounded-lg border border-[#E5E5EA] bg-[#FBFBFD] px-1.5 py-1 text-center font-semibold text-[#1D1D1F]"
                    />
                  </div>
                ))}
              </div>
            </motion.div>
          </AnimatePresence>
        </section>
      )}
    </div>
  );
}
