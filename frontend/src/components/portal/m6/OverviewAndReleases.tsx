'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, type PanInfo } from 'framer-motion';
import {
  AlertTriangle,
  BarChart2,
  BookOpen,
  Building2,
  Calendar,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  DoorOpen,
  Download,
  FileCheck2,
  FileDown,
  Gauge,
  Layers,
  Loader2,
  UserCheck,
  UserMinus,
  UserX,
  X,
} from 'lucide-react';
import type { Lang } from '@/i18n/dictionaries';
import type { M6SimpleLabels } from './labels';
import { MiniRing } from './ApplePrimitives';
import type { DashboardOverviewData, DepartmentDashboard, EdtMetaSummary } from './types';

type KpiKey = 'over' | 'teacher' | 'coverage' | 'rooms';

const SWIPE_PX = 36;
const SWIPE_VEL = 240;

interface Props {
  lang: Lang;
  L: M6SimpleLabels;
  dashboard: DashboardOverviewData | null;
  meta: EdtMetaSummary | null;
  pdfFiliere: string;
  setPdfFiliere: (v: string) => void;
  pdfTeacherId: string;
  setPdfTeacherId: (v: string) => void;
  pdfSalleCode: string;
  setPdfSalleCode: (v: string) => void;
  onDownloadPdf: (path: string, filename: string) => Promise<boolean>;
}

/** Compact swipeable/clickable target picker pill (Specialty / Teacher / Room) */
function CyclePickerPill({
  items,
  value,
  onChange,
  isRtl,
  emptyLabel,
}: {
  items: Array<{ value: string; label: string }>;
  value: string;
  onChange: (next: string) => void;
  isRtl: boolean;
  emptyLabel?: string;
}) {
  if (items.length === 0) {
    return (
      <div className="flex h-8 items-center justify-center rounded-full bg-[#F5F5F7] px-3 text-xs font-medium text-[#6E6E73]">
        {emptyLabel ?? '—'}
      </div>
    );
  }

  const idx = Math.max(
    0,
    items.findIndex((i) => i.value === value)
  );

  function stepItem(delta: number) {
    if (items.length < 2) return;
    const nextIdx = (idx + delta + items.length) % items.length;
    onChange(items[nextIdx].value);
  }

  function handleSwipe(_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    if (items.length < 2) return;
    if (Math.abs(info.offset.x) < 28 && Math.abs(info.velocity.x) < 200) return;
    const dir = info.offset.x < 0 ? (isRtl ? -1 : 1) : isRtl ? 1 : -1;
    stepItem(dir);
  }

  return (
    <motion.div
      drag={items.length > 1 ? 'x' : false}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.18}
      onDragEnd={handleSwipe}
      onPointerDown={(e) => {
        if (items.length > 1) e.stopPropagation();
      }}
      style={{ touchAction: 'pan-y' }}
      className="flex items-center gap-1 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] p-0.5"
    >
      {items.length > 1 && (
        <button
          type="button"
          onClick={() => stepItem(-1)}
          className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-transform active:scale-90"
          aria-label="Previous"
        >
          <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" />
        </button>
      )}

      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-w-0 flex-1 cursor-pointer appearance-none bg-transparent px-2 py-1 text-center text-xs font-semibold text-[#1D1D1F] focus:outline-none truncate"
      >
        {items.map((item) => (
          <option key={item.value || '__all__'} value={item.value}>
            {item.label}
          </option>
        ))}
      </select>

      {items.length > 1 && (
        <button
          type="button"
          onClick={() => stepItem(1)}
          className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-transform active:scale-90"
          aria-label="Next"
        >
          <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
        </button>
      )}
    </motion.div>
  );
}

/** Single Apple-style PDF action button with inline loading + checkmark feedback */
function PdfActionButton({
  id,
  label,
  icon: Icon,
  accent,
  busyId,
  doneId,
  onClick,
}: {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: 'green' | 'blue' | 'neutral';
  busyId: string | null;
  doneId: string | null;
  onClick: () => void;
}) {
  const isBusy = busyId === id;
  const isDone = doneId === id;

  const toneClass =
    accent === 'green'
      ? 'bg-[#00752E] text-white hover:bg-[#005C24]'
      : accent === 'blue'
        ? 'bg-[#0284C7] text-white hover:bg-[#0369A1]'
        : 'border border-[#E5E5EA] bg-[#FBFBFD] text-[#1D1D1F] hover:bg-[#F5F5F7]';

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.96 }}
      disabled={isBusy}
      onClick={onClick}
      className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-xs font-semibold transition-colors disabled:opacity-60 ${toneClass}`}
    >
      <span className="flex min-w-0 items-center gap-2">
        <Icon className="h-4 w-4 shrink-0" />
        <span className="truncate">{label}</span>
      </span>
      <span className="shrink-0">
        {isBusy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : isDone ? (
          <Check className="h-3.5 w-3.5" strokeWidth={2.75} />
        ) : (
          <Download className="h-3.5 w-3.5 opacity-80" />
        )}
      </span>
    </motion.button>
  );
}

export function OverviewAndReleases({
  lang,
  L,
  dashboard,
  meta,
  pdfFiliere,
  setPdfFiliere,
  pdfTeacherId,
  setPdfTeacherId,
  pdfSalleCode,
  setPdfSalleCode,
  onDownloadPdf,
}: Props) {
  const isRtl = lang === 'ar';
  const [activeFacultyIdx, setActiveFacultyIdx] = useState(0);
  const [activeDeptIdx, setActiveDeptIdx] = useState(0);
  const [deptDir, setDeptDir] = useState(1);
  const [openKpi, setOpenKpi] = useState<KpiKey | null>(null);
  const [busyPdf, setBusyPdf] = useState<string | null>(null);
  const [donePdf, setDonePdf] = useState<string | null>(null);

  const rectoratFaculties = useMemo(() => {
    if (dashboard?.scope !== 'RECTORAT') return [];
    return (dashboard.faculties ?? []).filter((f) => f.departmentsCount > 0);
  }, [dashboard]);

  const safeFacultyIdx =
    rectoratFaculties.length > 0 ? Math.min(activeFacultyIdx, rectoratFaculties.length - 1) : 0;
  const activeFaculty = rectoratFaculties[safeFacultyIdx] ?? null;

  const departments = useMemo(() => {
    const all = dashboard?.departments ?? [];
    if (activeFaculty) {
      return all.filter((d) => d.faculte_id === activeFaculty.faculte_id);
    }
    return all;
  }, [dashboard, activeFaculty]);

  const safeDeptIdx = departments.length > 0 ? Math.min(activeDeptIdx, departments.length - 1) : 0;
  const activeDept: DepartmentDashboard | null = departments[safeDeptIdx] ?? null;

  const activeDeptId = activeDept?.departement_id ?? null;

  const specialtyOptions = useMemo(() => {
    const sections = (meta?.sections ?? []).filter(
      (s) => !activeDeptId || !s.departement_id || s.departement_id === activeDeptId
    );
    const list = Array.from(new Set(sections.map((s) => s.filiere).filter(Boolean)));
    if (list.length === 0) return [];
    return [
      { value: '', label: L.allSpecialties },
      ...list.map((f) => ({ value: f, label: f })),
    ];
  }, [meta, activeDeptId, L.allSpecialties]);

  const teacherOptions = useMemo(() => {
    const teachers = (meta?.enseignants ?? []).filter(
      (t) => !activeDeptId || !t.departement_id || t.departement_id === activeDeptId
    );
    return teachers.map((t) => ({ value: t.id, label: t.nom_complet }));
  }, [meta, activeDeptId]);

  const roomOptions = useMemo(() => {
    if (activeDept && activeDept.tb04.rooms.length > 0) {
      return activeDept.tb04.rooms.map((r) => ({ value: r.salle_code, label: r.salle_code }));
    }
    return (meta?.salles ?? []).map((s) => ({ value: s.code, label: s.code }));
  }, [activeDept, meta]);

  useEffect(() => {
    if (pdfFiliere && !specialtyOptions.some((o) => o.value === pdfFiliere)) {
      setPdfFiliere('');
    }
  }, [pdfFiliere, specialtyOptions, setPdfFiliere]);

  useEffect(() => {
    if (teacherOptions.length > 0 && !teacherOptions.some((o) => o.value === pdfTeacherId)) {
      setPdfTeacherId(teacherOptions[0].value);
    }
  }, [teacherOptions, pdfTeacherId, setPdfTeacherId]);

  useEffect(() => {
    if (roomOptions.length > 0 && !roomOptions.some((o) => o.value === pdfSalleCode)) {
      setPdfSalleCode(roomOptions[0].value);
    }
  }, [roomOptions, pdfSalleCode, setPdfSalleCode]);

  function selectFaculty(nextIdx: number) {
    if (nextIdx === safeFacultyIdx) return;
    setActiveFacultyIdx(nextIdx);
    setActiveDeptIdx(0);
    setDeptDir(1);
    setOpenKpi(null);
  }

  function selectDept(nextIdx: number, dirOverride?: number) {
    if (departments.length < 2 || nextIdx === safeDeptIdx) return;
    setDeptDir(dirOverride ?? (nextIdx > safeDeptIdx ? 1 : -1));
    setActiveDeptIdx(nextIdx);
    setOpenKpi(null);
  }

  function handleDeptSwipe(_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    if (departments.length < 2) return;
    const triggered =
      Math.abs(info.offset.x) > SWIPE_PX || Math.abs(info.velocity.x) > SWIPE_VEL;
    if (!triggered) return;
    const step = info.offset.x < 0 ? (isRtl ? -1 : 1) : isRtl ? 1 : -1;
    const nextIdx = (safeDeptIdx + step + departments.length) % departments.length;
    const visualDir = info.offset.x < 0 ? 1 : -1;
    selectDept(nextIdx, visualDir);
  }

  async function triggerPdf(id: string, path: string, filename: string) {
    setBusyPdf(id);
    const ok = await onDownloadPdf(path, filename);
    setBusyPdf((curr) => (curr === id ? null : curr));
    if (ok) {
      setDonePdf(id);
      setTimeout(() => {
        setDonePdf((curr) => (curr === id ? null : curr));
      }, 1800);
    }
  }

  return (
    <div className="space-y-4">
      {/* 0. N3 Rectorate Faculty Switcher (enter any faculty to inspect its departments) */}
      {rectoratFaculties.length > 0 && (
        <div className="no-scrollbar flex flex-wrap items-center gap-2">
          {rectoratFaculties.map((f, idx) => {
            const active = idx === safeFacultyIdx;
            return (
              <button
                key={f.faculte_id}
                type="button"
                onClick={() => selectFaculty(idx)}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-semibold transition-all ${
                  active
                    ? 'border-[#DC220B]/30 bg-[#FDECEB] text-[#AC1300] shadow-[0_1px_3px_rgba(220,34,11,0.12)]'
                    : 'border-[#E5E5EA] bg-white text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                <Building2 className="h-3.5 w-3.5 shrink-0" />
                <span className="font-mono font-bold">{f.faculte_code}</span>
                <span>{f.faculte_nom}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                    active ? 'bg-white text-[#AC1300]' : 'bg-[#F5F5F7] text-[#6E6E73]'
                  }`}
                >
                  {f.departmentsCount}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* 1. Apple Bento Command KPIs */}
      {activeDept && (
        <section className="rounded-[28px] border border-[#E5E5EA] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5 space-y-4">
          {/* Minimal Header: Faculty Badge (N2) + Dept Pill(s) + Threshold */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {departments.length > 1 ? (
              <div className="no-scrollbar flex max-w-full items-center gap-1.5 overflow-x-auto">
                {dashboard?.faculte_code && (
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#D97706]/30 bg-[#FEF3C7] px-3 py-1.5 text-xs font-bold text-[#92400E]">
                    <span>{dashboard.faculte_code}</span>
                    {dashboard.faculte_nom && (
                      <span className="hidden sm:inline font-medium opacity-85">
                        · {dashboard.faculte_nom}
                      </span>
                    )}
                  </span>
                )}
                {departments.map((d, i) => {
                  const active = i === safeDeptIdx;
                  return (
                    <button
                      key={d.departement_id}
                      type="button"
                      onClick={() => selectDept(i)}
                      className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[#1D1D1F] text-white'
                          : 'bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]'
                      }`}
                    >
                      <Building2 className="h-3.5 w-3.5" />
                      <span>{d.departement_code}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EAF6EE] text-[#00752E]">
                  <Building2 className="h-4 w-4" />
                </span>
                <span className="text-sm font-bold text-[#1D1D1F]">
                  {activeDept.departement_nom}
                </span>
                <span className="rounded-md bg-[#F5F5F7] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#6E6E73]">
                  {activeDept.departement_code}
                </span>
              </div>
            )}

            <div className="flex items-center gap-2">
              {departments.length > 1 && (
                <div className="flex items-center gap-1 px-1">
                  {departments.map((d, i) => (
                    <button
                      key={d.departement_id}
                      type="button"
                      onClick={() => selectDept(i)}
                      aria-label={d.departement_code}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        i === safeDeptIdx ? 'w-4 bg-[#00752E]' : 'w-1.5 bg-[#D1D1D6]'
                      }`}
                    />
                  ))}
                </div>
              )}

              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF6EE] px-3 py-1 font-mono text-xs font-semibold text-[#00752E]">
                <Gauge className="h-3.5 w-3.5" />
                <span>
                  {L.thresholdTag}: {activeDept.tb01.seuil_absences}
                </span>
              </span>
            </div>
          </div>

          {/* Swipeable Department KPI Grid */}
          <AnimatePresence mode="wait" custom={deptDir}>
            <motion.div
              key={activeDept.departement_id}
              custom={deptDir}
              initial={{ opacity: 0, x: deptDir * 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: deptDir * -24 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              drag={departments.length > 1 ? 'x' : false}
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.2}
              onDragEnd={handleDeptSwipe}
              onPointerDown={(e) => {
                if (departments.length > 1) e.stopPropagation();
              }}
              style={{ touchAction: 'pan-y' }}
              className="grid grid-cols-2 gap-2.5 rounded-2xl bg-[#F5F5F7]/75 p-2.5 lg:grid-cols-4"
            >
              {/* KPI 1: Students over threshold */}
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => setOpenKpi((k) => (k === 'over' ? null : 'over'))}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl bg-white p-3.5 text-start transition-all ${
                  openKpi === 'over'
                    ? 'ring-2 ring-[#DC220B]/40'
                    : 'shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:bg-[#FBFBFD]'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="text-[11px] font-semibold text-[#6E6E73] truncate">
                    {L.kpiOverThreshold}
                  </div>
                  <div
                    dir="ltr"
                    className="font-mono text-2xl font-bold tracking-tight text-[#1D1D1F]"
                  >
                    {activeDept.tb01.studentsOverThreshold.length}
                  </div>
                </div>
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                    activeDept.tb01.studentsOverThreshold.length > 0
                      ? 'bg-[#FDECEB] text-[#DC220B]'
                      : 'bg-[#EAF6EE] text-[#00752E]'
                  }`}
                >
                  {activeDept.tb01.studentsOverThreshold.length > 0 ? (
                    <UserX className="h-5 w-5" />
                  ) : (
                    <CheckCircle2 className="h-5 w-5" />
                  )}
                </span>
              </motion.button>

              {/* KPI 2: Teacher absences */}
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => setOpenKpi((k) => (k === 'teacher' ? null : 'teacher'))}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl bg-white p-3.5 text-start transition-all ${
                  openKpi === 'teacher'
                    ? 'ring-2 ring-[#D97706]/40'
                    : 'shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:bg-[#FBFBFD]'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="text-[11px] font-semibold text-[#6E6E73] truncate">
                    {L.kpiTeacherAbsences}
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span
                      dir="ltr"
                      className="font-mono text-2xl font-bold tracking-tight text-[#1D1D1F]"
                    >
                      {activeDept.tb02.totalTeacherAbsences}
                    </span>
                    {activeDept.tb02.sessionsToReplaceOrMakeup > 0 && (
                      <span className="rounded-full bg-[#FEF3C7] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#92400E]">
                        +{activeDept.tb02.sessionsToReplaceOrMakeup}
                      </span>
                    )}
                  </div>
                </div>
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#FEF3C7] text-[#D97706]">
                  <UserMinus className="h-5 w-5" />
                </span>
              </motion.button>

              {/* KPI 3: Wishes / Load coverage */}
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => setOpenKpi((k) => (k === 'coverage' ? null : 'coverage'))}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl bg-white p-3.5 text-start transition-all ${
                  openKpi === 'coverage'
                    ? 'ring-2 ring-[#00752E]/40'
                    : 'shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:bg-[#FBFBFD]'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="text-[11px] font-semibold text-[#6E6E73] truncate">
                    {L.kpiCoverage}
                  </div>
                  <div
                    dir="ltr"
                    className="font-mono text-sm font-bold text-[#1D1D1F]"
                  >
                    {activeDept.tb03.totalCovered}/{activeDept.tb03.totalNeeded}
                  </div>
                </div>
                <MiniRing pct={activeDept.tb03.submissionRatePct} color="#00752E" />
              </motion.button>

              {/* KPI 4: Room occupancy */}
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => setOpenKpi((k) => (k === 'rooms' ? null : 'rooms'))}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl bg-white p-3.5 text-start transition-all ${
                  openKpi === 'rooms'
                    ? 'ring-2 ring-[#0284C7]/40'
                    : 'shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:bg-[#FBFBFD]'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="text-[11px] font-semibold text-[#6E6E73] truncate">
                    {L.kpiRoomOccupancy}
                  </div>
                  <div className="flex items-center gap-1 font-mono text-xs font-bold text-[#1D1D1F]">
                    <span>{activeDept.tb04.rooms.length}</span>
                    <span className="text-[11px] font-medium text-[#6E6E73]">
                      {L.roomsUnit}
                    </span>
                  </div>
                </div>
                <MiniRing pct={activeDept.tb04.avgOccupancyPct} color="#0284C7" />
              </motion.button>
            </motion.div>
          </AnimatePresence>

          {/* Tap-to-Peek Inline Breakdown Drawer */}
          <AnimatePresence>
            {openKpi && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <div className="flex items-start justify-between gap-3 rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3.5 text-xs">
                  <div className="flex-1">
                    {openKpi === 'over' && (
                      <div className="flex flex-wrap gap-1.5">
                        {activeDept.tb01.studentsOverThreshold.length === 0 ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF6EE] px-3 py-1 font-semibold text-[#00752E]">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>{L.noAlerts}</span>
                          </span>
                        ) : (
                          activeDept.tb01.studentsOverThreshold.map((st, idx) => (
                            <span
                              key={`${st.etudiant_nom}-${st.module_code}-${idx}`}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[#DC220B]/20 bg-[#FDECEB] px-2.5 py-1 font-medium text-[#AC1300]"
                            >
                              <AlertTriangle className="h-3 w-3 shrink-0" />
                              <span>{st.etudiant_nom}</span>
                              <span dir="ltr" className="font-mono font-bold">
                                {st.module_code} · {st.absences_comptees}/{st.seuil}
                              </span>
                            </span>
                          ))
                        )}
                      </div>
                    )}

                    {openKpi === 'teacher' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF3C7] px-3 py-1 font-semibold text-[#92400E]">
                          <Clock className="h-3.5 w-3.5" />
                          <span>{L.makeupTag}:</span>
                          <span dir="ltr" className="font-mono font-bold">
                            {activeDept.tb02.sessionsToReplaceOrMakeup}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F5F7] px-3 py-1 font-semibold text-[#1D1D1F]">
                          <Layers className="h-3.5 w-3.5 text-[#6E6E73]" />
                          <span>{L.pendingTag}:</span>
                          <span dir="ltr" className="font-mono font-bold">
                            {activeDept.tb02.pendingRattrapages}
                          </span>
                        </span>
                      </div>
                    )}

                    {openKpi === 'coverage' && (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF6EE] px-3 py-1 font-semibold text-[#00752E]">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span dir="ltr" className="font-mono font-bold">
                            {activeDept.tb03.submissionRatePct}%
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF3C7] px-3 py-1 font-semibold text-[#92400E]">
                          <span>{L.underloadTag}:</span>
                          <span dir="ltr" className="font-mono font-bold">
                            {activeDept.tb03.sousChargeCount}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FDECEB] px-3 py-1 font-semibold text-[#AC1300]">
                          <span>{L.overloadTag}:</span>
                          <span dir="ltr" className="font-mono font-bold">
                            {activeDept.tb03.surchargeCount}
                          </span>
                        </span>
                      </div>
                    )}

                    {openKpi === 'rooms' && (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {activeDept.tb04.rooms.map((r) => (
                          <div
                            key={r.salle_code}
                            className="flex items-center gap-2 rounded-xl border border-[#E5E5EA] bg-white px-2.5 py-1.5"
                          >
                            <span className="font-mono font-bold text-[#1D1D1F]">
                              {r.salle_code}
                            </span>
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#F5F5F7]">
                              <div
                                className="h-full rounded-full bg-[#0284C7]"
                                style={{ width: `${Math.min(100, r.occupancy_pct)}%` }}
                              />
                            </div>
                            <span dir="ltr" className="font-mono text-[11px] font-semibold text-[#6E6E73]">
                              {r.occupancy_pct}%
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setOpenKpi(null)}
                    aria-label="Close"
                    className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      )}

      {/* 2. Apple-Minimalist PDF Releases Dock (3 Clean Groups, Zero Duplicates) */}
      <section className="rounded-[28px] border border-[#E5E5EA] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EAF6EE] text-[#00752E]">
              <FileDown className="h-4 w-4" />
            </span>
            <h3 className="text-sm font-bold text-[#1D1D1F]">{L.releasesTitle}</h3>
          </div>
          <span className="text-[11px] font-medium text-[#8E8E93]">PDF</span>
        </div>

        <div className="grid grid-cols-1 gap-3 rounded-2xl bg-[#F5F5F7]/75 p-2.5 lg:grid-cols-3">
          {/* Card 1: Specialty (Schedule + Exams) */}
          <div className="flex flex-col justify-between gap-3 rounded-2xl bg-white p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#1D1D1F]">
                <BookOpen className="h-4 w-4 text-[#00752E]" />
                <span>{L.specialtyGroup}</span>
              </div>
              <CyclePickerPill
                items={specialtyOptions}
                value={pdfFiliere}
                onChange={setPdfFiliere}
                isRtl={isRtl}
                emptyLabel={L.allSpecialties}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <PdfActionButton
                id="d01"
                label={L.pdfSpecialtyEdt}
                icon={CalendarDays}
                accent="green"
                busyId={busyPdf}
                doneId={donePdf}
                onClick={() =>
                  void triggerPdf(
                    'd01',
                    `/editions/edt-specialite.pdf${pdfFiliere ? `?specialite=${encodeURIComponent(pdfFiliere)}` : ''}`,
                    'edt-specialite.pdf'
                  )
                }
              />
              <PdfActionButton
                id="d02"
                label={L.pdfExamPlan}
                icon={FileCheck2}
                accent="blue"
                busyId={busyPdf}
                doneId={donePdf}
                onClick={() =>
                  void triggerPdf(
                    'd02',
                    `/editions/emd-specialite.pdf${pdfFiliere ? `?specialite=${encodeURIComponent(pdfFiliere)}` : ''}`,
                    'planning-emd.pdf'
                  )
                }
              />
            </div>
          </div>

          {/* Card 2: Teacher (Schedule + Workload) */}
          <div className="flex flex-col justify-between gap-3 rounded-2xl bg-white p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#1D1D1F]">
                <UserCheck className="h-4 w-4 text-[#1D1D1F]" />
                <span>{L.teacherGroup}</span>
              </div>
              <CyclePickerPill
                items={teacherOptions}
                value={pdfTeacherId}
                onChange={setPdfTeacherId}
                isRtl={isRtl}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <PdfActionButton
                id="d03"
                label={L.pdfTeacherEdt}
                icon={Calendar}
                accent="neutral"
                busyId={busyPdf}
                doneId={donePdf}
                onClick={() =>
                  void triggerPdf(
                    'd03',
                    `/editions/edt-enseignant.pdf?enseignant_id=${encodeURIComponent(pdfTeacherId)}`,
                    'edt-enseignant.pdf'
                  )
                }
              />
              <PdfActionButton
                id="d05"
                label={L.pdfWorkload}
                icon={Clock}
                accent="neutral"
                busyId={busyPdf}
                doneId={donePdf}
                onClick={() =>
                  void triggerPdf(
                    'd05',
                    `/editions/volume-horaire.pdf?enseignant_id=${encodeURIComponent(pdfTeacherId)}`,
                    'volume-horaire.pdf'
                  )
                }
              />
            </div>
          </div>

          {/* Card 3: Room (Occupancy) */}
          <div className="flex flex-col justify-between gap-3 rounded-2xl bg-white p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#1D1D1F]">
                <DoorOpen className="h-4 w-4 text-[#0284C7]" />
                <span>{L.roomGroup}</span>
              </div>
              <CyclePickerPill
                items={roomOptions}
                value={pdfSalleCode}
                onChange={setPdfSalleCode}
                isRtl={isRtl}
              />
            </div>

            <PdfActionButton
              id="d04"
              label={L.pdfRoomOccupancy}
              icon={BarChart2}
              accent="neutral"
              busyId={busyPdf}
              doneId={donePdf}
              onClick={() =>
                void triggerPdf(
                  'd04',
                  `/editions/occupation-salle.pdf?salle_code=${encodeURIComponent(pdfSalleCode)}`,
                  `occupation-${pdfSalleCode}.pdf`
                )
              }
            />
          </div>
        </div>
      </section>
    </div>
  );
}
