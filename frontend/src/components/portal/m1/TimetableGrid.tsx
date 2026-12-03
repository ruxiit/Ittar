'use client';

import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { M1Labels } from './labels';
import { WORKING_DAYS } from './labels';
import type { SeanceItem } from './types';

interface TimetableGridProps {
  seances: SeanceItem[];
  slots: string[];
  labels: M1Labels;
  editable: boolean;
  isTeacher: boolean;
  mutatingId: string | null;
  onCellAdd: (day: string, slot: string) => void;
  onCancelSeance: (seanceId: string) => void;
  onRequestRattrapage?: (seance: SeanceItem) => void;
}

function normalizeSlot(slot: string): string {
  return slot.replace(/\s+/g, '');
}

function getTypeStyle(type: string): { card: string; pill: string } {
  const upper = type.toUpperCase();
  if (upper === 'CM') {
    return {
      card: 'bg-[#F0F9F3] border-[#00752E]/20',
      pill: 'bg-[#00752E] text-white',
    };
  }
  if (upper === 'TP') {
    return {
      card: 'bg-[#FFF8EB] border-[#D97706]/25',
      pill: 'bg-[#D97706] text-white',
    };
  }
  return {
    card: 'bg-[#F0F7FF] border-[#0284C7]/25',
    pill: 'bg-[#0284C7] text-white',
  };
}

export function TimetableGrid({
  seances,
  slots,
  labels,
  editable,
  isTeacher,
  mutatingId,
  onCellAdd,
  onCancelSeance,
  onRequestRattrapage,
}: TimetableGridProps) {
  const [mobileDay, setMobileDay] = useState<string>(WORKING_DAYS[0]);

  const getCellSeances = (day: string, slot: string) =>
    seances.filter(
      (s) =>
        (s.jour_semaine ?? '').trim().toUpperCase() === day &&
        normalizeSlot(s.creneau_horaire ?? '') === normalizeSlot(slot)
    );

  const handleCellKeyDown = (
    e: React.KeyboardEvent<HTMLDivElement>,
    dayIdx: number,
    slotIdx: number,
    day: string,
    slot: string,
    canAdd: boolean
  ) => {
    if (e.key === 'Enter' && canAdd && editable) {
      e.preventDefault();
      onCellAdd(day, slot);
      return;
    }
    let nextDay = dayIdx;
    let nextSlot = slotIdx;
    if (e.key === 'ArrowRight') nextSlot = Math.min(slots.length - 1, slotIdx + 1);
    else if (e.key === 'ArrowLeft') nextSlot = Math.max(0, slotIdx - 1);
    else if (e.key === 'ArrowDown') nextDay = Math.min(WORKING_DAYS.length - 1, dayIdx + 1);
    else if (e.key === 'ArrowUp') nextDay = Math.max(0, dayIdx - 1);
    else return;

    e.preventDefault();
    const target = document.querySelector<HTMLElement>(
      `[data-grid-cell="${WORKING_DAYS[nextDay]}|${slots[nextSlot]}"]`
    );
    target?.focus();
  };

  const renderSeanceChip = (s: SeanceItem) => {
    const style = getTypeStyle(s.type);
    const isCm = (s.type ?? '').toUpperCase() === 'CM' || !s.groupe_id;
    const isMakeup = s.statut.toUpperCase() === 'RATTRAPAGE';
    const targetLabel = isCm
      ? labels.sectionWide
      : s.groupe_code ?? s.groupe_nom ?? '';

    return (
      <div
        key={s.id}
        className={`group relative rounded-xl border px-2.5 py-2 transition-colors ${style.card}`}
      >
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${style.pill}`}>
              {s.type}
            </span>
            <span className="truncate font-mono text-[11px] font-bold text-[#1D1D1F]">
              {s.module_code ?? s.module_nom}
            </span>
            {isMakeup && (
              <span className="rounded bg-[#FEF3C7] px-1 py-0.5 text-[9px] font-semibold text-[#92400E]">
                {labels.statuses.RATTRAPAGE}
              </span>
            )}
          </div>

          {editable && (
            <button
              type="button"
              disabled={mutatingId === s.id}
              onClick={(e) => {
                e.stopPropagation();
                onCancelSeance(s.id);
              }}
              aria-label={labels.cancel}
              className="rounded p-0.5 text-[#8E8E93] opacity-0 transition-opacity hover:text-[#DC220B] group-hover:opacity-100 focus:opacity-100 print:hidden"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="mt-1 truncate text-[11px] font-medium text-[#1D1D1F]">
          {targetLabel}
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-1 text-[10px] text-[#6E6E73]">
          <span className="truncate">{s.enseignant_nom}</span>
          <span className="shrink-0 font-mono font-semibold text-[#1D1D1F]">{s.salle_code}</span>
        </div>

        {isTeacher && (s.statut === 'PUBLIEE' || s.statut === 'RATTRAPAGE') && onRequestRattrapage && (
          <button
            type="button"
            onClick={() => onRequestRattrapage(s)}
            className="mt-1.5 w-full rounded-lg bg-white/90 py-1 text-[10px] font-semibold text-[#0284C7] shadow-2xs transition-colors hover:bg-white print:hidden"
          >
            {labels.rattrapageBtn}
          </button>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Mobile View (< 640px): Day Tabs, Zero Horizontal Scroll at 360px */}
      <div className="space-y-3 sm:hidden print:hidden">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {WORKING_DAYS.map((day) => {
            const count = seances.filter(
              (s) => (s.jour_semaine ?? '').trim().toUpperCase() === day
            ).length;
            const active = mobileDay === day;
            return (
              <button
                key={day}
                type="button"
                onClick={() => setMobileDay(day)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#1D1D1F] text-white'
                    : 'bg-[#F5F5F7] text-[#6E6E73]'
                }`}
              >
                {labels.days[day] ?? day}
                {count > 0 ? ` (${count})` : ''}
              </button>
            );
          })}
        </div>

        <div className="space-y-2">
          {slots.map((slot) => {
            const items = getCellSeances(mobileDay, slot);
            const hasCm = items.some((s) => (s.type ?? '').toUpperCase() === 'CM' || !s.groupe_id);
            if (!editable && items.length === 0) return null;

            return (
              <div
                key={slot}
                className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-[#1D1D1F]">{slot}</span>
                  {editable && !hasCm && (
                    <button
                      type="button"
                      onClick={() => onCellAdd(mobileDay, slot)}
                      className="inline-flex items-center gap-1 rounded-full bg-[#EAF6EE] px-2.5 py-1 text-[11px] font-semibold text-[#00752E]"
                    >
                      <Plus className="h-3 w-3" />
                      <span>{labels.emptyCellAdd}</span>
                    </button>
                  )}
                </div>
                {items.length > 0 && (
                  <div className="mt-2 space-y-1.5">{items.map(renderSeanceChip)}</div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Desktop & Print Matrix (Rows: Saturday -> Thursday, Columns: Time Slots) */}
      <div className="hidden overflow-x-auto rounded-3xl border border-[#E5E5EA] bg-white sm:block print:block print:overflow-visible print:rounded-xl">
        <table className="w-full border-collapse text-start">
          <thead>
            <tr className="border-b border-[#E5E5EA] bg-[#FBFBFD]">
              <th className="w-28 px-3 py-3 text-start text-xs font-bold text-[#6E6E73]">
                {labels.colDay}
              </th>
              {slots.map((slot) => (
                <th
                  key={slot}
                  className="min-w-[140px] border-s border-[#F0F0F5] px-2.5 py-3 text-center font-mono text-[11px] font-bold text-[#1D1D1F] print:min-w-0"
                >
                  {slot}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0F0F5]">
            {WORKING_DAYS.map((day, dayIdx) => (
              <tr key={day} className="align-top">
                <th className="bg-[#FBFBFD] px-3 py-3 text-start text-xs font-bold text-[#1D1D1F]">
                  {labels.days[day] ?? day}
                </th>
                {slots.map((slot, slotIdx) => {
                  const items = getCellSeances(day, slot);
                  const hasCm = items.some(
                    (s) => (s.type ?? '').toUpperCase() === 'CM' || !s.groupe_id
                  );
                  const canAdd = editable && !hasCm;

                  return (
                    <td
                      key={`${day}|${slot}`}
                      className="border-s border-[#F0F0F5] p-1.5"
                    >
                      <div
                        data-grid-cell={`${day}|${slot}`}
                        tabIndex={0}
                        onKeyDown={(e) =>
                          handleCellKeyDown(e, dayIdx, slotIdx, day, slot, canAdd)
                        }
                        className="group/cell flex min-h-[84px] flex-col justify-between gap-1.5 rounded-2xl p-1 outline-none transition-colors focus:ring-2 focus:ring-[#00752E]/40"
                      >
                        {items.length > 0 ? (
                          <div className="space-y-1.5">{items.map(renderSeanceChip)}</div>
                        ) : null}

                        {canAdd && (
                          <button
                            type="button"
                            onClick={() => onCellAdd(day, slot)}
                            className={`flex w-full items-center justify-center gap-1 rounded-xl border border-dashed py-1.5 text-[11px] font-semibold transition-all print:hidden ${
                              items.length === 0
                                ? 'min-h-[72px] border-[#E5E5EA] text-[#8E8E93] opacity-60 hover:border-[#00752E] hover:bg-[#EAF6EE]/40 hover:text-[#00752E] hover:opacity-100'
                                : 'border-[#E5E5EA] text-[#6E6E73] opacity-0 group-hover/cell:opacity-100 hover:border-[#00752E] hover:text-[#00752E]'
                            }`}
                          >
                            <Plus className="h-3.5 w-3.5" />
                            {items.length === 0 && <span>{labels.emptyCellAdd}</span>}
                          </button>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
