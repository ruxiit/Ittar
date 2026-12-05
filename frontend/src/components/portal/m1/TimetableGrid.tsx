'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeftRight, CalendarOff, Check, Pencil, Plus, Wrench, X } from 'lucide-react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import type { M1Labels } from './labels';
import { WORKING_DAYS } from './labels';
import type { DemandeRattrapageItem, EdtItem, EdtMetaResponse, SeanceItem } from './types';
import { SeanceDetailModal } from './SeanceDetailModal';

interface TimetableGridProps {
  seances: SeanceItem[];
  slots: string[];
  edt?: EdtItem | null;
  meta?: EdtMetaResponse | null;
  labels: M1Labels;
  editable: boolean;
  weekContext?: { index: number; start: string; end: string } | null;
  isDepartmentHead?: boolean;
  canViewAbsences?: boolean;
  isTeacher: boolean;
  mutatingId: string | null;
  pendingRattrapages?: DemandeRattrapageItem[];
  canDecideRattrapage?: boolean;
  decidingRattrapageId?: string | null;
  onApproveRattrapage?: (demande: DemandeRattrapageItem) => void;
  onDecideRattrapage?: (id: string, statut: 'APPROUVEE' | 'REFUSEE') => void;
  onCellAdd: (day: string, slot: string) => void;
  onCancelSeance: (seanceId: string) => void;
  onRequestRattrapage?: (seance: SeanceItem) => void;
  onOpenAttendance?: (seance: SeanceItem) => void;
  onMoveSeance?: (seanceId: string, day: string, slot: string) => void;
  onSwapSeances?: (sourceId: string, targetId: string) => void;
  onSeanceUpdated?: (updated: SeanceItem, warning?: string | null) => void;
  onError?: (err: unknown) => void;
}

type ExpandedItem =
  | { kind: 'seance'; item: SeanceItem }
  | { kind: 'rattrapage'; item: DemandeRattrapageItem }
  | null;

function normalizeSlot(slot: string): string {
  return slot.replace(/\s+/g, '');
}

const SURNAME_PREFIXES = new Set(['ben', 'bin', 'el', 'al', 'bou', 'بن', 'بو', 'ال']);

function formatShortTeacherName(name?: string | null): string {
  if (!name) return '';
  const cleaned = name
    .trim()
    .replace(/^(?:Prof\.|Pr\.|Dr\.|M\.|Mme\.?|Mr\.|أ\.|د\.)\s*/i, '')
    .trim();
  if (!cleaned) return '';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] ?? '';
  const penultimate = parts[parts.length - 2].toLowerCase();
  if (SURNAME_PREFIXES.has(penultimate)) {
    return `${parts[parts.length - 2]} ${parts[parts.length - 1]}`;
  }
  return parts[parts.length - 1];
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
  if (upper === 'EMD') {
    return {
      card: 'bg-[#FEF2F2] border-[#DC220B]/25',
      pill: 'bg-[#DC220B] text-white',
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
  edt = null,
  meta = null,
  labels,
  editable,
  weekContext = null,
  isDepartmentHead = false,
  canViewAbsences = false,
  isTeacher,
  mutatingId,
  pendingRattrapages = [],
  canDecideRattrapage = false,
  decidingRattrapageId = null,
  onApproveRattrapage,
  onDecideRattrapage,
  onCellAdd,
  onCancelSeance,
  onRequestRattrapage,
  onOpenAttendance,
  onMoveSeance,
  onSwapSeances,
  onSeanceUpdated,
  onError,
}: TimetableGridProps) {
  const [mobileDay, setMobileDay] = useState<string>(WORKING_DAYS[0]);
  const [expanded, setExpanded] = useState<ExpandedItem>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTargetCell, setDropTargetCell] = useState<string | null>(null);
  const [dropTargetCardId, setDropTargetCardId] = useState<string | null>(null);
  const tableScrollRef = useRef<HTMLDivElement | null>(null);
  const dragPointerRef = useRef<{ x: number; y: number } | null>(null);

  const draggedSeance = draggingId ? seances.find((x) => x.id === draggingId) : undefined;

  // Auto-scroll viewport vertically (and grid horizontally) while dragging a session near edges
  useEffect(() => {
    if (!draggingId) {
      dragPointerRef.current = null;
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();
    let carryX = 0;
    let carryY = 0;

    const handleDragOver = (e: DragEvent) => {
      if (e.clientX === 0 && e.clientY === 0 && e.screenX === 0 && e.screenY === 0) return;
      dragPointerRef.current = { x: e.clientX, y: e.clientY };
    };

    const clearPointer = () => {
      dragPointerRef.current = null;
    };

    const computeEdgeVelocity = (distFromEdge: number, edgeSize: number, direction: -1 | 1) => {
      const ratio = Math.min(1, Math.max(0, (edgeSize - distFromEdge) / edgeSize));
      const speedPxPerSec = 240 + ratio * ratio * 860;
      return direction * speedPxPerSec;
    };

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const ptr = dragPointerRef.current;
      if (ptr) {
        const vh = window.innerHeight;
        const edgeY = Math.min(130, Math.floor(vh * 0.24));
        let vy = 0;

        if (ptr.y < edgeY) {
          vy = computeEdgeVelocity(Math.max(0, ptr.y), edgeY, -1);
        } else if (ptr.y > vh - edgeY) {
          vy = computeEdgeVelocity(Math.max(0, vh - ptr.y), edgeY, 1);
        }

        if (vy !== 0) {
          carryY += vy * dt;
          const stepY = Math.trunc(carryY);
          if (stepY !== 0) {
            carryY -= stepY;
            window.scrollBy({ top: stepY, behavior: 'instant' as ScrollBehavior });
          }
        } else {
          carryY = 0;
        }

        const tableEl = tableScrollRef.current;
        if (tableEl && tableEl.scrollWidth > tableEl.clientWidth) {
          const rect = tableEl.getBoundingClientRect();
          if (ptr.y >= rect.top - 40 && ptr.y <= rect.bottom + 40) {
            const edgeX = Math.min(90, Math.floor(rect.width * 0.18));
            let vx = 0;
            if (ptr.x >= rect.left && ptr.x < rect.left + edgeX) {
              vx = computeEdgeVelocity(ptr.x - rect.left, edgeX, -1);
            } else if (ptr.x <= rect.right && ptr.x > rect.right - edgeX) {
              vx = computeEdgeVelocity(rect.right - ptr.x, edgeX, 1);
            }

            if (vx !== 0) {
              carryX += vx * dt;
              const stepX = Math.trunc(carryX);
              if (stepX !== 0) {
                carryX -= stepX;
                tableEl.scrollLeft += stepX;
              }
            } else {
              carryX = 0;
            }
          }
        }
      }

      rafId = window.requestAnimationFrame(step);
    };

    window.addEventListener('dragover', handleDragOver, { capture: true });
    window.addEventListener('dragend', clearPointer, { capture: true });
    window.addEventListener('drop', clearPointer, { capture: true });
    window.addEventListener('blur', clearPointer);
    rafId = window.requestAnimationFrame(step);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('dragover', handleDragOver, { capture: true });
      window.removeEventListener('dragend', clearPointer, { capture: true });
      window.removeEventListener('drop', clearPointer, { capture: true });
      window.removeEventListener('blur', clearPointer);
    };
  }, [draggingId]);

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expanded]);

  const getCellSeances = (day: string, slot: string) =>
    seances.filter(
      (s) =>
        (s.jour_semaine ?? '').trim().toUpperCase() === day &&
        normalizeSlot(s.creneau_horaire ?? '') === normalizeSlot(slot)
    );

  const getCellRattrapages = (day: string, slot: string) =>
    pendingRattrapages.filter((d) => {
      if (d.statut !== 'EN_ATTENTE') return false;
      const targetDay = (
        d.type_demande === 'RATTRAPAGE' ? d.jour_semaine : d.origine_jour
      )
        ?.trim()
        .toUpperCase();
      const targetSlot = normalizeSlot(
        (d.type_demande === 'RATTRAPAGE' ? d.creneau_horaire : d.origine_creneau) ?? ''
      );
      return targetDay === day && targetSlot === normalizeSlot(slot);
    });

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
    const typeKey = (s.type ?? 'CM').toUpperCase() as 'CM' | 'TD' | 'TP' | 'EMD';
    const style = getTypeStyle(typeKey);
    const isCm = typeKey === 'CM' || typeKey === 'EMD' || !s.groupe_id;
    const typeLabel = labels.sessionTypes[typeKey] ?? s.type;
    const groupLabel = !isCm ? (s.groupe_code ?? s.groupe_nom ?? '') : '';
    const isDragging = draggingId === s.id;
    const isSwapTarget = dropTargetCardId === s.id;
    const sameSlotAsDragged = Boolean(
      draggedSeance &&
        (draggedSeance.jour_semaine ?? '').trim().toUpperCase() ===
          (s.jour_semaine ?? '').trim().toUpperCase() &&
        normalizeSlot(draggedSeance.creneau_horaire ?? '') ===
          normalizeSlot(s.creneau_horaire ?? '')
    );
    const canSwapHere = Boolean(
      editable && draggingId && draggingId !== s.id && !sameSlotAsDragged
    );
    const shortTeacher = formatShortTeacherName(s.enseignant_nom);
    const isMaintenanceDisabled = Boolean(s.room_maintenance_disabled);
    const canDragSeance =
      (editable || (isDepartmentHead && Boolean(edt?.est_verrouille))) &&
      !weekContext &&
      !isMaintenanceDisabled &&
      mutatingId !== s.id;

    return (
      <div
        key={s.id}
        role="button"
        tabIndex={0}
        draggable={canDragSeance}
        onDragStart={(e) => {
          if (!canDragSeance) return;
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', s.id);
          setDraggingId(s.id);
        }}
        onDragEnd={() => {
          setDraggingId(null);
          setDropTargetCell(null);
          setDropTargetCardId(null);
        }}
        onDragOver={(e) => {
          if (!canSwapHere) return;
          e.preventDefault();
          e.stopPropagation();
          e.dataTransfer.dropEffect = 'move';
          if (dropTargetCardId !== s.id) setDropTargetCardId(s.id);
          if (dropTargetCell !== null) setDropTargetCell(null);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null) && dropTargetCardId === s.id) {
            setDropTargetCardId(null);
          }
        }}
        onDrop={(e) => {
          if (!canSwapHere) return;
          e.preventDefault();
          e.stopPropagation();
          const sourceId = draggingId || e.dataTransfer.getData('text/plain');
          setDraggingId(null);
          setDropTargetCell(null);
          setDropTargetCardId(null);
          if (sourceId && sourceId !== s.id) {
            onSwapSeances?.(sourceId, s.id);
          }
        }}
        onClick={() => setExpanded({ kind: 'seance', item: s })}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            setExpanded({ kind: 'seance', item: s });
          }
        }}
        className={`group relative flex min-w-0 max-w-full flex-col justify-between rounded-xl border px-2.5 py-2 transition-all print:overflow-hidden ${
          isCm
            ? 'flex-1 print:rounded-md print:px-1.5 print:py-1 print:shadow-none'
            : 'print:flex-row print:items-start print:gap-1 print:rounded-md print:px-1.5 print:py-[3px] print:shadow-none'
        } ${
          editable && !isMaintenanceDisabled ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
        } ${
          isDragging
            ? 'scale-[0.98] opacity-40'
            : isSwapTarget
              ? 'scale-[1.02] border-[#0284C7] bg-[#EFF6FF] ring-2 ring-[#0284C7]/60 shadow-md'
              : isMaintenanceDisabled
                ? `border-dashed border-[#D97706]/60 bg-[#F9FAFB] opacity-80 ${
                    isDepartmentHead ? 'hover:border-[#00752E] hover:opacity-100' : ''
                  }`
                : `${style.card} hover:-translate-y-0.5 hover:shadow-sm`
        }`}
      >
        <div className="flex flex-1 flex-col justify-between print:hidden">
          <div className="flex items-center justify-between gap-1">
            <div className="flex min-w-0 items-center gap-1">
              <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${style.pill}`}>
                {typeLabel}
              </span>
              {(s.est_ajout_ponctuel || s.est_ponctuelle) && (
                <span className="shrink-0 rounded bg-[#EEF2FF] px-1 py-0.5 text-[9px] font-bold text-[#4338CA]">
                  {labels.weekAddedBadge}
                </span>
              )}
              {!s.est_ajout_ponctuel && s.est_modifiee && (
                <span className="shrink-0 rounded bg-[#FEF3C7] px-1 py-0.5 text-[9px] font-bold text-[#92400E]">
                  {labels.weekModifiedBadge}
                </span>
              )}
              {isMaintenanceDisabled && (
                <span
                  title={labels.disabledMaintenanceBadge}
                  className="inline-flex min-w-0 items-center gap-0.5 truncate rounded bg-[#FEF3C7] px-1 py-0.5 text-[9px] font-bold text-[#92400E]"
                >
                  <Wrench className="h-2.5 w-2.5 shrink-0" />
                  <span className="truncate">{labels.disabledMaintenanceBadge}</span>
                </span>
              )}
            </div>
            {isSwapTarget ? (
              <span className="inline-flex items-center gap-0.5 rounded-md bg-[#0284C7] px-1.5 py-0.5 text-[9px] font-bold text-white">
                <ArrowLeftRight className="h-2.5 w-2.5" />
                <span>{labels.swapHint}</span>
              </span>
            ) : (
              <div className="flex shrink-0 items-center gap-1">
                {groupLabel && (
                  <span className="truncate font-mono text-[10px] font-bold text-[#1D1D1F]">
                    {groupLabel}
                  </span>
                )}
                {isMaintenanceDisabled && isDepartmentHead && (
                  <Pencil className="h-2.5 w-2.5 text-[#00752E]" />
                )}
              </div>
            )}
          </div>

          <div className="mt-1.5 truncate text-xs font-bold text-[#1D1D1F]">
            {s.module_nom ?? s.module_code}
          </div>

          <div className="mt-1 flex items-center justify-between gap-1.5 text-[10px] text-[#6E6E73]">
            <span className="truncate">{s.enseignant_nom}</span>
            <span
              className={`shrink-0 font-mono font-semibold ${
                isMaintenanceDisabled ? 'line-through text-[#B45309]' : 'text-[#1D1D1F]'
              }`}
            >
              {s.salle_code}
            </span>
          </div>
        </div>

        {!isCm ? (
          <div className="hidden w-full min-w-0 flex-wrap items-center gap-x-1 gap-y-[2px] text-[7.5px] leading-[1.25] print:flex">
            <span className={`shrink-0 rounded px-1 py-[1px] text-[6.5px] font-bold leading-none ${style.pill}`}>
              {typeKey}
            </span>
            {groupLabel && (
              <span className="shrink-0 font-mono text-[7.5px] font-bold text-[#1D1D1F]">
                {groupLabel}
              </span>
            )}
            {(s.module_code || s.module_nom) && (
              <span className="shrink-0 font-mono text-[7px] font-semibold text-[#3F3F46]">
                {s.module_code ?? s.module_nom}
              </span>
            )}
            {shortTeacher && (
              <span className="min-w-0 max-w-full break-words font-medium text-[#52525B]">
                {shortTeacher}
              </span>
            )}
            <span
              className={`shrink-0 whitespace-nowrap font-mono text-[7px] font-bold ${
                isMaintenanceDisabled ? 'line-through text-[#B45309]' : 'text-[#1D1D1F]'
              }`}
            >
              {s.salle_code}
            </span>
          </div>
        ) : (
          <div className="hidden w-full min-w-0 flex-col gap-0.5 text-[8px] leading-tight print:flex">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className={`shrink-0 rounded px-1 py-[1px] text-[6.5px] font-bold leading-none ${style.pill}`}>
                {typeLabel}
              </span>
              {s.module_code && s.module_nom && (
                <span className="shrink-0 font-mono text-[7px] font-semibold text-[#52525B]">
                  {s.module_code}
                </span>
              )}
            </div>
            <div className="whitespace-normal break-words font-bold leading-[1.2] text-[#1D1D1F]">
              {s.module_nom ?? s.module_code}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-1 gap-y-[1px] text-[7.5px] text-[#52525B]">
              <span className="min-w-0 break-words">{s.enseignant_nom}</span>
              <span
                className={`shrink-0 whitespace-nowrap font-mono font-bold ${
                  isMaintenanceDisabled ? 'line-through text-[#B45309]' : 'text-[#1D1D1F]'
                }`}
              >
                {s.salle_code}
              </span>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderPendingRattrapageCard = (d: DemandeRattrapageItem) => {
    const busy = decidingRattrapageId === d.id;
    const isReplacement = d.type_demande === 'REMPLACEMENT';
    const targetLabel = d.groupe_code ?? labels.sectionWide;
    const teacherLabel = isReplacement ? d.remplacant_nom ?? d.enseignant_nom : d.enseignant_nom;
    const roomLabel = d.salle_code ?? '—';

    return (
      <div
        key={`rat-${d.id}`}
        role="button"
        tabIndex={0}
        onClick={() => setExpanded({ kind: 'rattrapage', item: d })}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            setExpanded({ kind: 'rattrapage', item: d });
          }
        }}
        className="relative mt-3.5 cursor-pointer rounded-xl border border-dashed border-[#D97706]/70 bg-[#FFFBEB] px-2.5 py-2 pt-3 transition-all hover:-translate-y-0.5 hover:shadow-sm print:hidden"
      >
        {canDecideRattrapage && onDecideRattrapage && (
          <div className="absolute -top-3.5 inset-x-0 z-10 flex justify-center">
            <div className="inline-flex items-center gap-1 rounded-full border border-[#E5E5EA] bg-white px-1.5 py-0.5 shadow-md">
              <button
                type="button"
                disabled={busy}
                onClick={(e) => {
                  e.stopPropagation();
                  if (onApproveRattrapage) {
                    onApproveRattrapage(d);
                  } else {
                    onDecideRattrapage(d.id, 'APPROUVEE');
                  }
                }}
                aria-label={labels.approve}
                className="inline-flex items-center gap-0.5 rounded-full bg-[#00752E] px-2 py-0.5 text-[10px] font-semibold text-white transition-colors hover:bg-[#005C24] disabled:opacity-50"
              >
                <Check className="h-3 w-3" />
                <span>{labels.approve}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={(e) => {
                  e.stopPropagation();
                  onDecideRattrapage(d.id, 'REFUSEE');
                }}
                aria-label={labels.reject}
                className="inline-flex items-center gap-0.5 rounded-full bg-[#FDECEB] px-2 py-0.5 text-[10px] font-semibold text-[#DC220B] transition-colors hover:bg-[#FAD2CF] disabled:opacity-50"
              >
                <X className="h-3 w-3" />
                <span>{labels.reject}</span>
              </button>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="shrink-0 rounded bg-[#D97706] px-1.5 py-0.5 font-mono text-[9px] font-bold text-white">
              {isReplacement ? labels.typeRemplacement : labels.statuses.RATTRAPAGE}
            </span>
            <span className="truncate font-mono text-[11px] font-bold text-[#1D1D1F]">
              {d.module_code ?? d.module_nom}
            </span>
          </div>
          {d.date_proposee && (
            <span className="shrink-0 font-mono text-[9px] font-semibold text-[#92400E]">
              {d.date_proposee.slice(5)}
            </span>
          )}
        </div>

        <div className="mt-1 truncate text-[11px] font-medium text-[#78350F]">
          {targetLabel}
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-1 text-[10px] text-[#92400E]">
          <span className="truncate">{teacherLabel}</span>
          <span className="shrink-0 font-mono font-semibold text-[#78350F]">{roomLabel}</span>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Mobile View (< 640px): Day Tabs, Zero Horizontal Scroll at 360px */}
      <div className="space-y-3 sm:hidden print:hidden">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {WORKING_DAYS.map((day) => {
            const count =
              seances.filter((s) => (s.jour_semaine ?? '').trim().toUpperCase() === day).length +
              slots.reduce((acc, sl) => acc + getCellRattrapages(day, sl).length, 0);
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
          {!editable &&
          slots.every(
            (slot) =>
              getCellSeances(mobileDay, slot).length === 0 &&
              getCellRattrapages(mobileDay, slot).length === 0
          ) ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] px-4 py-8 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[#E5E5EA] bg-white text-[#6E6E73]">
                <CalendarOff className="h-4 w-4" />
              </div>
              <p className="mt-2.5 text-xs font-semibold text-[#6E6E73]">
                {labels.noDaySessions}
              </p>
            </div>
          ) : (
            slots.map((slot) => {
              const items = getCellSeances(mobileDay, slot);
              const pendingItems = getCellRattrapages(mobileDay, slot);
              const hasCm = items.some((s) => (s.type ?? '').toUpperCase() === 'CM' || !s.groupe_id);
              if (!editable && items.length === 0 && pendingItems.length === 0) return null;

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
                  {(items.length > 0 || pendingItems.length > 0) && (
                    <div className="mt-2 space-y-2">
                      {items.map(renderSeanceChip)}
                      {pendingItems.map(renderPendingRattrapageCard)}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Desktop & Print Matrix (Rows: Saturday -> Thursday, Columns: Time Slots) */}
      <div
        ref={tableScrollRef}
        className="hidden overflow-x-auto rounded-3xl border border-[#E5E5EA] bg-white sm:block print:block print:overflow-visible print:rounded-lg print:border-[#D1D5DB]"
      >
        <table className="w-full border-collapse text-start print:table-auto print:text-[9px]">
          <thead>
            <tr className="border-b border-[#E5E5EA] bg-[#FBFBFD]">
              <th className="w-28 px-3 py-3 text-start text-xs font-bold text-[#6E6E73] print:w-auto print:whitespace-nowrap print:px-1.5 print:py-1 print:text-[9px]">
                {labels.colDay}
              </th>
              {slots.map((slot) => (
                <th
                  key={slot}
                  className="min-w-[140px] border-s border-[#F0F0F5] px-2.5 py-3 text-center font-mono text-[11px] font-bold text-[#1D1D1F] print:min-w-0 print:border-[#D1D5DB] print:px-1 print:py-1 print:text-[8.5px]"
                >
                  {slot}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F0F0F5] print:divide-[#D1D5DB]">
            {WORKING_DAYS.map((day, dayIdx) => (
              <tr key={day} className="align-top print:break-inside-avoid">
                <th className="bg-[#FBFBFD] px-3 py-3 text-start text-xs font-bold text-[#1D1D1F] print:whitespace-nowrap print:px-1.5 print:py-1 print:text-[9px]">
                  {labels.days[day] ?? day}
                </th>
                {slots.map((slot, slotIdx) => {
                  const items = getCellSeances(day, slot);
                  const pendingItems = getCellRattrapages(day, slot);
                  const hasCm = items.some(
                    (s) => (s.type ?? '').toUpperCase() === 'CM' || !s.groupe_id
                  );
                  const canDragPublished = Boolean(isDepartmentHead && edt?.est_verrouille && !weekContext);
                  const canDropHere = editable || canDragPublished;
                  const canAdd = editable && !hasCm;
                  const cellKey = `${day}|${slot}`;
                  const isCellDropActive = dropTargetCell === cellKey && !dropTargetCardId;

                  return (
                    <td
                      key={cellKey}
                      className="h-px border-s border-[#F0F0F5] p-1.5 align-top print:border-[#D1D5DB] print:p-0.5"
                    >
                      <div
                        data-grid-cell={cellKey}
                        tabIndex={0}
                        onDragOver={(e) => {
                          if (!canDropHere || !draggingId) return;
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          if (dropTargetCell !== cellKey) setDropTargetCell(cellKey);
                        }}
                        onDragLeave={(e) => {
                          if (
                            !e.currentTarget.contains(e.relatedTarget as Node | null) &&
                            dropTargetCell === cellKey
                          ) {
                            setDropTargetCell(null);
                          }
                        }}
                        onDrop={(e) => {
                          if (!canDropHere) return;
                          e.preventDefault();
                          const sourceId = draggingId || e.dataTransfer.getData('text/plain');
                          setDraggingId(null);
                          setDropTargetCell(null);
                          setDropTargetCardId(null);
                          if (!sourceId) return;
                          const source = seances.find((x) => x.id === sourceId);
                          if (!source) return;
                          if (
                            (source.jour_semaine ?? '').trim().toUpperCase() === day &&
                            normalizeSlot(source.creneau_horaire ?? '') === normalizeSlot(slot)
                          ) {
                            return;
                          }
                          onMoveSeance?.(sourceId, day, slot);
                        }}
                        onKeyDown={(e) =>
                          handleCellKeyDown(e, dayIdx, slotIdx, day, slot, canAdd)
                        }
                        className={`group/cell flex h-full min-h-[84px] min-w-0 flex-col justify-between gap-1.5 rounded-2xl p-1 outline-none transition-colors focus:ring-2 focus:ring-[#00752E]/40 print:min-h-[44px] print:w-full print:min-w-0 print:gap-0.5 print:rounded-none print:p-0.5 ${
                          isCellDropActive
                            ? 'bg-[#EAF6EE]/70 ring-2 ring-dashed ring-[#00752E]/60'
                            : ''
                        }`}
                      >
                        {(items.length > 0 || pendingItems.length > 0) && (
                          <div className={`flex min-w-0 flex-col gap-1.5 print:w-full print:min-w-0 print:gap-0.5 ${hasCm ? 'flex-1' : ''}`}>
                            {items.map(renderSeanceChip)}
                            {pendingItems.map(renderPendingRattrapageCard)}
                          </div>
                        )}

                        {canAdd && (
                          <button
                            type="button"
                            onClick={() => onCellAdd(day, slot)}
                            className={`flex w-full items-center justify-center gap-1 rounded-xl border border-dashed py-1.5 text-[11px] font-semibold transition-all print:hidden ${
                              items.length === 0 && pendingItems.length === 0
                                ? 'min-h-[72px] border-[#E5E5EA] text-[#8E8E93] opacity-60 hover:border-[#00752E] hover:bg-[#EAF6EE]/40 hover:text-[#00752E] hover:opacity-100'
                                : 'border-[#E5E5EA] text-[#6E6E73] opacity-0 group-hover/cell:opacity-100 hover:border-[#00752E] hover:text-[#00752E]'
                            }`}
                          >
                            <Plus className="h-3.5 w-3.5" />
                            {items.length === 0 && pendingItems.length === 0 && (
                              <span>{labels.emptyCellAdd}</span>
                            )}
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

      {/* Floating Expanded Detail Card */}
      <AnimatePresence>
        {expanded && expanded.kind === 'seance' && (
          <SeanceDetailModal
            key={expanded.item.id}
            seance={expanded.item}
            edt={edt}
            meta={meta}
            labels={labels}
            editable={
              editable ||
              (isDepartmentHead &&
                (Boolean(expanded.item.room_maintenance_disabled) ||
                  (Boolean(edt?.est_verrouille) && !weekContext)))
            }
            isPublishedEdit={Boolean(isDepartmentHead && edt?.est_verrouille && !weekContext && !editable)}
            weekContext={weekContext}
            canCancel={editable && !weekContext}
            isDepartmentHead={isDepartmentHead}
            canViewAbsences={canViewAbsences}
            isTeacher={isTeacher}
            mutating={mutatingId === expanded.item.id}
            onClose={() => setExpanded(null)}
            onCancelSeance={onCancelSeance}
            onRequestRattrapage={onRequestRattrapage}
            onOpenAttendance={onOpenAttendance}
            onUpdated={(updated, warning) => {
              setExpanded({ kind: 'seance', item: updated });
              onSeanceUpdated?.(updated, warning);
            }}
            onError={(err) => onError?.(err)}
          />
        )}
        {expanded && expanded.kind === 'rattrapage' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setExpanded(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-[3px] print:hidden"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md overflow-hidden rounded-3xl border border-[#D97706]/40 bg-white p-5 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-[#D97706] px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                      {expanded.item.type_demande === 'REMPLACEMENT'
                        ? labels.typeRemplacement
                        : labels.statuses.RATTRAPAGE}
                    </span>
                    <StatusBadge variant="orange">
                      {labels.statuses[expanded.item.statut] ?? expanded.item.statut}
                    </StatusBadge>
                    <span className="font-mono text-xs font-bold text-[#1D1D1F]">
                      {expanded.item.module_code}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[#1D1D1F]">
                    {expanded.item.module_nom ?? expanded.item.module_code}
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() => setExpanded(null)}
                  aria-label={labels.close}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-[#FFFBEB] px-3.5 py-2.5">
                  <div className="text-[10px] font-medium text-[#92400E]">{labels.colDay}</div>
                  <div className="mt-0.5 text-xs font-bold text-[#1D1D1F]">
                    {labels.days[
                      (expanded.item.type_demande === 'RATTRAPAGE'
                        ? expanded.item.jour_semaine
                        : expanded.item.origine_jour) ?? ''
                    ] ??
                      expanded.item.jour_semaine ??
                      expanded.item.origine_jour}
                  </div>
                  {expanded.item.date_proposee && (
                    <div className="mt-0.5 font-mono text-[10px] text-[#92400E]">
                      {expanded.item.date_proposee}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl bg-[#FFFBEB] px-3.5 py-2.5">
                  <div className="text-[10px] font-medium text-[#92400E]">{labels.colTime}</div>
                  <div className="mt-0.5 font-mono text-xs font-bold text-[#1D1D1F]">
                    {expanded.item.creneau_horaire ?? expanded.item.origine_creneau}
                  </div>
                </div>

                <div className="rounded-2xl bg-[#FBFBFD] px-3.5 py-2.5">
                  <div className="text-[10px] font-medium text-[#8E8E93]">{labels.colTeacher}</div>
                  <div className="mt-0.5 text-xs font-bold text-[#1D1D1F]">
                    {expanded.item.enseignant_nom}
                  </div>
                  {expanded.item.remplacant_nom && (
                    <div className="mt-0.5 text-[10px] text-[#00752E]">
                      → {expanded.item.remplacant_nom}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl bg-[#FBFBFD] px-3.5 py-2.5">
                  <div className="text-[10px] font-medium text-[#8E8E93]">{labels.colRoom}</div>
                  <div className="mt-0.5 font-mono text-xs font-bold text-[#1D1D1F]">
                    {expanded.item.salle_code ?? '—'}
                  </div>
                  <div className="mt-0.5 text-[10px] text-[#6E6E73]">
                    {expanded.item.groupe_code ?? labels.sectionWide}
                  </div>
                </div>

                <div className="col-span-2 rounded-2xl bg-[#FBFBFD] px-3.5 py-2.5">
                  <div className="text-[10px] font-medium text-[#8E8E93]">
                    {labels.motifAbsenceLabel}
                  </div>
                  <div className="mt-0.5 text-xs font-medium text-[#1D1D1F]">
                    {expanded.item.motif_absence}
                  </div>
                </div>
              </div>

              {expanded.item.timeline.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-[#FBFBFD] px-3.5 py-2">
                  {expanded.item.timeline.map((step, idx) => (
                    <span
                      key={step.step}
                      className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                        step.status === 'completed'
                          ? 'text-[#00752E]'
                          : step.status === 'rejected'
                            ? 'text-[#DC220B]'
                            : 'text-[#D97706]'
                      }`}
                    >
                      {idx > 0 && <span className="text-[#D1D5DB]">→</span>}
                      <span>{step.label}</span>
                    </span>
                  ))}
                </div>
              )}

              {canDecideRattrapage && onDecideRattrapage && (
                <div className="mt-4 flex justify-end gap-2 border-t border-[#F0F0F5] pt-3">
                  <button
                    type="button"
                    disabled={decidingRattrapageId === expanded.item.id}
                    onClick={() => {
                      const id = expanded.item.id;
                      setExpanded(null);
                      onDecideRattrapage(id, 'REFUSEE');
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-[#FDECEB] px-4 py-1.5 text-xs font-semibold text-[#DC220B] hover:bg-[#FAD2CF]"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>{labels.reject}</span>
                  </button>
                  <button
                    type="button"
                    disabled={decidingRattrapageId === expanded.item.id}
                    onClick={() => {
                      const item = expanded.item;
                      setExpanded(null);
                      if (onApproveRattrapage) {
                        onApproveRattrapage(item);
                      } else {
                        onDecideRattrapage(item.id, 'APPROUVEE');
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-[#00752E] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#005C24]"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>{labels.approve}</span>
                  </button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
