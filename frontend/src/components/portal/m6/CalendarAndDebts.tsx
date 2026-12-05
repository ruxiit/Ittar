'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeftRight,
  CalendarDays,
  Check,
  FileCheck2,
  Loader2,
  Moon,
  Sun,
  Users,
} from 'lucide-react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import type { RetakeDebtItem } from '../StudentLmdDebtsSection';
import type { M6SimpleLabels } from './labels';
import type { UniversityCalendarData } from './types';

export function CalendarView({
  L,
  calendar,
  setCalendar,
  canEdit,
  onSaveCalendar,
}: {
  L: M6SimpleLabels;
  calendar: UniversityCalendarData;
  setCalendar: React.Dispatch<React.SetStateAction<UniversityCalendarData | null>>;
  canEdit: boolean;
  onSaveCalendar: () => Promise<boolean>;
}) {
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function handleSave() {
    setSaving(true);
    const ok = await onSaveCalendar();
    setSaving(false);
    if (ok) {
      setSaved(true);
      setTimeout(() => setSaved(false), 1800);
    }
  }

  return (
    <section className="rounded-[28px] border border-[#E5E5EA] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0284C7]">
            <CalendarDays className="h-4 w-4" />
          </span>
          <span className="text-sm font-bold text-[#1D1D1F]">{L.segCalendar}</span>
        </div>

        {canEdit && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#DC220B] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#AC1300] disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : saved ? (
              <Check className="h-3.5 w-3.5" strokeWidth={2.75} />
            ) : null}
            <span>{saved ? L.savedBtn : L.saveBtn}</span>
          </motion.button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2.5 rounded-2xl bg-[#F5F5F7]/75 p-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {/* Semester 1 */}
        <div className="flex flex-col justify-between gap-2.5 rounded-xl bg-white p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center gap-2 text-xs font-bold text-[#1D1D1F]">
            <CalendarDays className="h-4 w-4 text-[#00752E]" />
            <span>{L.semester1}</span>
          </div>
          {canEdit ? (
            <div dir="ltr" className="flex flex-col gap-1.5 font-mono text-xs">
              <input
                type="date"
                value={calendar.semestre_1_debut}
                onChange={(e) =>
                  setCalendar({ ...calendar, semestre_1_debut: e.target.value })
                }
                className="rounded-lg border border-[#E5E5EA] bg-[#FBFBFD] px-2 py-1"
              />
              <input
                type="date"
                value={calendar.semestre_1_fin}
                onChange={(e) =>
                  setCalendar({ ...calendar, semestre_1_fin: e.target.value })
                }
                className="rounded-lg border border-[#E5E5EA] bg-[#FBFBFD] px-2 py-1"
              />
            </div>
          ) : (
            <div dir="ltr" className="font-mono text-xs font-bold text-[#1D1D1F]">
              {calendar.semestre_1_debut} → {calendar.semestre_1_fin}
            </div>
          )}
        </div>

        {/* Ramadan */}
        <div className="flex flex-col justify-between gap-2.5 rounded-xl bg-white p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center gap-2 text-xs font-bold text-[#1D1D1F]">
            <Moon className="h-4 w-4 text-[#D97706]" />
            <span>{L.ramadan}</span>
          </div>
          {canEdit ? (
            <div dir="ltr" className="flex flex-col gap-1.5 font-mono text-xs">
              <input
                type="date"
                value={calendar.ramadan_debut ?? ''}
                onChange={(e) =>
                  setCalendar({ ...calendar, ramadan_debut: e.target.value })
                }
                className="rounded-lg border border-[#E5E5EA] bg-[#FBFBFD] px-2 py-1"
              />
              <input
                type="date"
                value={calendar.ramadan_fin ?? ''}
                onChange={(e) =>
                  setCalendar({ ...calendar, ramadan_fin: e.target.value })
                }
                className="rounded-lg border border-[#E5E5EA] bg-[#FBFBFD] px-2 py-1"
              />
            </div>
          ) : (
            <div dir="ltr" className="font-mono text-xs font-bold text-[#1D1D1F]">
              {calendar.ramadan_debut} → {calendar.ramadan_fin}
            </div>
          )}
        </div>

        {/* Exams */}
        <div className="flex flex-col justify-between gap-2.5 rounded-xl bg-white p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center gap-2 text-xs font-bold text-[#1D1D1F]">
            <FileCheck2 className="h-4 w-4 text-[#0284C7]" />
            <span>{L.exams}</span>
          </div>
          {canEdit ? (
            <div dir="ltr" className="flex flex-col gap-1.5 font-mono text-xs">
              <input
                type="date"
                value={calendar.periode_emd_debut ?? ''}
                onChange={(e) =>
                  setCalendar({ ...calendar, periode_emd_debut: e.target.value })
                }
                className="rounded-lg border border-[#E5E5EA] bg-[#FBFBFD] px-2 py-1"
              />
              <input
                type="date"
                value={calendar.periode_emd_fin ?? ''}
                onChange={(e) =>
                  setCalendar({ ...calendar, periode_emd_fin: e.target.value })
                }
                className="rounded-lg border border-[#E5E5EA] bg-[#FBFBFD] px-2 py-1"
              />
            </div>
          ) : (
            <div dir="ltr" className="font-mono text-xs font-bold text-[#1D1D1F]">
              {calendar.periode_emd_debut} → {calendar.periode_emd_fin}
            </div>
          )}
        </div>

        {/* Holidays */}
        <div className="flex flex-col justify-between gap-2.5 rounded-xl bg-white p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center gap-2 text-xs font-bold text-[#1D1D1F]">
            <Sun className="h-4 w-4 text-[#DC220B]" />
            <span>{L.holidays}</span>
          </div>
          {canEdit ? (
            <input
              type="text"
              dir="ltr"
              value={calendar.jours_feries.map((h) => h.date).join(', ')}
              onChange={(e) =>
                setCalendar({
                  ...calendar,
                  jours_feries: e.target.value
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean)
                    .map((date, i) => ({
                      date,
                      label: calendar.jours_feries[i]?.label ?? L.holidayDefault,
                    })),
                })
              }
              placeholder="YYYY-MM-DD, YYYY-MM-DD"
              className="w-full rounded-lg border border-[#E5E5EA] bg-[#FBFBFD] px-2.5 py-1.5 font-mono text-xs"
            />
          ) : (
            <div dir="ltr" className="flex flex-wrap gap-1">
              {calendar.jours_feries.map((h, i) => (
                <span
                  key={`${h.date}-${i}`}
                  className="rounded-md bg-[#F5F5F7] px-2 py-0.5 font-mono text-[11px] font-bold text-[#1D1D1F]"
                >
                  {h.date}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export function DepartmentDebtsView({
  L,
  debts,
}: {
  L: M6SimpleLabels;
  debts: RetakeDebtItem[];
}) {
  return (
    <section className="rounded-[28px] border border-[#E5E5EA] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#D97706]">
            <Users className="h-4 w-4" />
          </span>
          <span className="text-sm font-bold text-[#1D1D1F]">{L.segDebts}</span>
        </div>
        <span className="rounded-full bg-[#F5F5F7] px-2.5 py-0.5 font-mono text-xs font-bold text-[#1D1D1F]">
          {debts.length}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2 rounded-2xl bg-[#F5F5F7]/75 p-2.5 md:grid-cols-2">
        {debts.map((d) => (
          <div
            key={d.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3.5 py-3 text-xs shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate font-bold text-[#1D1D1F]">{d.etudiant_nom}</span>
              <span className="rounded-md bg-[#1D1D1F] px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                {d.module_code}
              </span>
              <span className="rounded-md bg-[#F5F5F7] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#6E6E73]">
                {L.groupPrefix} {d.groupe_dette_code}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {d.lmd_summary && (
                <StatusBadge
                  variant={
                    d.lmd_summary.decision === 'Admis' ||
                    d.lmd_summary.decision === 'Diplômé'
                      ? 'green'
                      : d.lmd_summary.decision === 'Admis avec dettes'
                        ? 'orange'
                        : 'red'
                  }
                  mono
                >
                  {d.lmd_summary.level} · {d.lmd_summary.yearEarnedCredits}/60
                </StatusBadge>
              )}
              {d.overlaps.length > 0 && (
                <StatusBadge variant="orange" icon={<ArrowLeftRight className="h-3 w-3" />}>
                  {d.overlaps.length} {L.overlaps}
                </StatusBadge>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
