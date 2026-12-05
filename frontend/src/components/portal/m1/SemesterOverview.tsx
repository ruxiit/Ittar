'use client';

import React, { useEffect, useMemo, useState } from 'react';
import type { M1Labels } from './labels';
import type { GovernanceCalendarSummary, EdtItem, MetaModule, SeanceItem } from './types';

interface SemesterOverviewProps {
  edt: EdtItem | null;
  seances: SeanceItem[];
  modules: MetaModule[];
  labels: M1Labels;
  calendar?: GovernanceCalendarSummary | null;
  onWeekChange?: (week: { index: number; start: string; end: string } | null) => void;
  renderWeeklyProgram?: (week: { index: number; start: string; end: string } | null) => React.ReactNode;
}

function buildSemesterWeeks(dateDebut?: string | null, dateFin?: string | null) {
  const startStr = dateDebut || '2026-09-19';
  const endStr = dateFin || '2026-12-24';
  const startMs = Date.parse(`${startStr.slice(0, 10)}T00:00:00Z`);
  const endMs = Date.parse(`${endStr.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs > endMs) return [];

  const weeks: Array<{ index: number; start: string; end: string }> = [];
  const dayMs = 24 * 60 * 60 * 1000;
  let cursor = startMs;
  let idx = 1;
  while (cursor <= endMs && idx <= 20) {
    const wEnd = Math.min(cursor + 5 * dayMs, endMs); // Sat -> Thu
    weeks.push({
      index: idx,
      start: new Date(cursor).toISOString().slice(0, 10),
      end: new Date(wEnd).toISOString().slice(0, 10),
    });
    cursor += 7 * dayMs;
    idx += 1;
  }
  return weeks;
}

export function SemesterOverview({
  edt,
  seances,
  modules,
  labels,
  calendar = null,
  onWeekChange,
  renderWeeklyProgram,
}: SemesterOverviewProps) {
  const weeks = useMemo(
    () => buildSemesterWeeks(edt?.date_debut, edt?.date_fin),
    [edt?.date_debut, edt?.date_fin]
  );

  const [selectedWeekIndex, setSelectedWeekIndex] = useState<number>(() => {
    const today = new Date().toISOString().slice(0, 10);
    const initialWeeks = buildSemesterWeeks(edt?.date_debut, edt?.date_fin);
    const match = initialWeeks.find((w) => today >= w.start && today <= w.end);
    return match ? match.index : 1;
  });

  const activeWeek = useMemo(() => {
    if (weeks.length === 0) return null;
    return weeks.find((w) => w.index === selectedWeekIndex) ?? weeks[0];
  }, [weeks, selectedWeekIndex]);

  useEffect(() => {
    onWeekChange?.(activeWeek);
  }, [activeWeek, onWeekChange]);

  const regularCount = useMemo(
    () => seances.filter((s) => s.statut !== 'RATTRAPAGE' && s.statut !== 'ANNULEE').length,
    [seances]
  );

  const moduleBreakdown = useMemo(() => {
    const counts = new Map<string, { cm: number; td: number; tp: number; makeup: number }>();
    for (const s of seances) {
      const cur = counts.get(s.module_id) ?? { cm: 0, td: 0, tp: 0, makeup: 0 };
      const t = (s.type ?? 'CM').toUpperCase();
      if (t === 'CM') cur.cm += 1;
      else if (t === 'TD') cur.td += 1;
      else cur.tp += 1;
      if (s.statut === 'RATTRAPAGE') cur.makeup += 1;
      counts.set(s.module_id, cur);
    }

    const totalWeeks = Math.max(weeks.length, 14);
    return modules
      .filter((m) => counts.has(m.id))
      .map((m) => {
        const c = counts.get(m.id)!;
        const scheduledH = (c.cm + c.td + c.tp) * 1.5 * totalWeeks;
        const targetH = (m.volume_cm ?? 21) + (m.volume_td ?? 21) + (m.volume_tp ?? 0);
        return {
          module: m,
          ...c,
          scheduledH,
          targetH,
        };
      });
  }, [modules, seances, weeks.length]);

  return (
    <div className="space-y-5">
      {/* Semester Weeks Grid */}
      <div className="rounded-3xl border border-[#E5E5EA] bg-[#FBFBFD] p-4">
        <div className="mb-3 text-xs font-bold text-[#1D1D1F]">
          {labels.semesterWeeksTitle} ({weeks.length})
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {weeks.map((w) => {
            const makeupCount = seances.filter((s) => {
              if (s.statut !== 'RATTRAPAGE') return false;
              const dateOnly = s.date_seance?.slice(0, 10);
              if (!dateOnly) return true;
              return dateOnly >= w.start && dateOnly <= w.end;
            }).length;
            const weekHolidays = (calendar?.jours_feries ?? []).filter(
              (h) => h.date >= w.start && h.date <= w.end
            );
            const weekIsRamadan = Boolean(
              calendar?.ramadan_debut &&
                calendar?.ramadan_fin &&
                w.end >= calendar.ramadan_debut.slice(0, 10) &&
                w.start <= calendar.ramadan_fin.slice(0, 10)
            );
            const totalWeekCount = regularCount + makeupCount;
            const isSelected = activeWeek?.index === w.index;
            return (
              <button
                key={w.index}
                type="button"
                onClick={() => setSelectedWeekIndex(w.index)}
                className={`rounded-2xl border px-3 py-2.5 text-start transition ${
                  isSelected
                    ? 'border-[#00752E] bg-[#ECFDF5] shadow-sm'
                    : 'border-[#E5E5EA] bg-white hover:border-[#00752E]/50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="font-mono text-[11px] font-bold text-[#00752E]">
                    S{w.index}
                  </span>
                  <div className="flex items-center gap-1">
                    {weekIsRamadan && (
                      <span className="rounded bg-[#E0F2FE] px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#0369A1]">
                        Ramadan
                      </span>
                    )}
                    {weekHolidays.length > 0 && (
                      <span className="rounded bg-[#FDECEB] px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#AC1300]">
                        Férié
                      </span>
                    )}
                    {makeupCount > 0 && (
                      <span className="rounded bg-[#FEF3C7] px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#92400E]">
                        +{makeupCount}
                      </span>
                    )}
                  </div>
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-[#6E6E73]">
                  {w.start.slice(5)} → {w.end.slice(5)}
                </div>
                <div className="mt-1 font-mono text-[10px] font-semibold text-[#1D1D1F]">
                  {totalWeekCount} {labels.colStatus === 'الحالة' ? 'حصة' : labels.colStatus === 'Status' ? 'sessions' : 'séances'}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {renderWeeklyProgram && (
        <div className="space-y-3">
          {activeWeek && (() => {
            const activeHolidays = (calendar?.jours_feries ?? []).filter(
              (h) => h.date >= activeWeek.start && h.date <= activeWeek.end
            );
            const activeInRamadan = Boolean(
              calendar?.ramadan_debut &&
                calendar?.ramadan_fin &&
                activeWeek.end >= calendar.ramadan_debut.slice(0, 10) &&
                activeWeek.start <= calendar.ramadan_fin.slice(0, 10)
            );
            return (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5E5EA] bg-white px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-[#ECFDF5] px-2.5 py-1 font-mono text-xs font-bold text-[#00752E]">
                    {labels.weekLabel} S{activeWeek.index}
                  </span>
                  <span className="font-mono text-xs font-medium text-[#1D1D1F]">
                    {activeWeek.start} → {activeWeek.end}
                  </span>
                  {activeInRamadan && (
                    <span className="rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[11px] font-semibold text-[#0369A1]">
                      Grille Ramadan appliquée (C-01)
                    </span>
                  )}
                  {activeHolidays.map((h) => (
                    <span
                      key={h.date}
                      className="rounded-full bg-[#FDECEB] px-2.5 py-0.5 text-[11px] font-semibold text-[#AC1300]"
                    >
                      Jour férié exclu : {h.date} ({h.label}) — 0 séance datée
                    </span>
                  ))}
                </div>
                <span className="text-xs font-medium text-[#6E6E73]">
                  {labels.weekView}
                </span>
              </div>
            );
          })()}
          {renderWeeklyProgram(activeWeek)}
        </div>
      )}

      {/* Module Volumes */}
      <div className="rounded-3xl border border-[#E5E5EA] bg-[#FBFBFD] p-4">
        <div className="mb-3 text-xs font-bold text-[#1D1D1F]">
          {labels.moduleVolumesTitle}
        </div>
        {moduleBreakdown.length === 0 ? (
          <div className="py-6 text-center text-xs text-[#6E6E73]">{labels.noSessions}</div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {moduleBreakdown.map((item) => {
              const pct = item.targetH > 0 ? Math.min(100, Math.round((item.scheduledH / item.targetH) * 100)) : 100;
              return (
                <div
                  key={item.module.id}
                  className="rounded-2xl border border-[#E5E5EA] bg-white p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-[#1D1D1F]">
                      {item.module.nom ?? item.module.intitule ?? item.module.code}
                    </span>
                    <span className="font-mono text-[11px] font-bold text-[#00752E]">
                      {item.module.code}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-2 font-mono text-[10px] text-[#6E6E73]">
                    <span>CM: {item.cm}</span>
                    <span>TD: {item.td}</span>
                    <span>TP: {item.tp}</span>
                    {item.makeup > 0 && (
                      <span className="rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[#92400E]">
                        +{item.makeup}
                      </span>
                    )}
                  </div>
                  <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#F0F0F5]">
                    <div
                      className="h-full rounded-full bg-[#00752E]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="mt-1 flex justify-between font-mono text-[10px] text-[#6E6E73]">
                    <span>{labels.scheduledHours}: {item.scheduledH}h</span>
                    <span>{labels.targetHours}: {item.targetH}h</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
