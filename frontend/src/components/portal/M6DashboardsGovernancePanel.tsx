'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, type PanInfo } from 'framer-motion';
import {
  CalendarDays,
  CheckCircle2,
  LayoutGrid,
  MoveHorizontal,
  RotateCw,
  SlidersHorizontal,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { ApiError, apiDownloadBlob, apiRequest } from '@/lib/api';
import { useLanguage } from '@/i18n/LanguageProvider';
import {
  StudentLmdDebtsSection,
  type LmdProgressionResult,
  type RetakeDebtItem,
} from './StudentLmdDebtsSection';
import { M6_SIMPLE_LABELS } from './m6/labels';
import { OverviewAndReleases } from './m6/OverviewAndReleases';
import { SettingsAndGrids } from './m6/SettingsAndGrids';
import { CalendarView, DepartmentDebtsView } from './m6/CalendarAndDebts';
import type {
  DashboardOverviewData,
  DepartmentSettingsData,
  EdtMetaSummary,
  TimeGridData,
  UniversityCalendarData,
} from './m6/types';

type SegmentId = 'overview' | 'settings' | 'calendar' | 'debts';

interface Props {
  userRole: string;
  delegatedPermissions?: string[];
  onDataChanged?: () => void;
}

const SWIPE_DISTANCE = 44;
const SWIPE_VELOCITY = 260;

export function M6DashboardsGovernancePanel({
  userRole,
  delegatedPermissions = [],
  onDataChanged,
}: Props) {
  const { lang } = useLanguage();
  const L = M6_SIMPLE_LABELS[lang];
  const isRtl = lang === 'ar';

  const isN1 = userRole === 'N1_CHEF_DEPT';
  const isN2 = userRole === 'N2_DOYEN';
  const isN3 = userRole === 'N3_RECTORAT';
  const isR2 = userRole === 'R2_ADJOINT';
  const isStudent = userRole === 'A1_ETUDIANT';
  const canViewDashboards =
    isN1 || isN2 || isN3 || (isR2 && delegatedPermissions.includes('VIEW_DASHBOARDS_PDF'));

  const [dashboard, setDashboard] = useState<DashboardOverviewData | null>(null);
  const [calendar, setCalendar] = useState<UniversityCalendarData | null>(null);
  const [settings, setSettings] = useState<DepartmentSettingsData | null>(null);
  const [debts, setDebts] = useState<RetakeDebtItem[]>([]);
  const [lmdProgression, setLmdProgression] = useState<LmdProgressionResult | null>(null);
  const [grids, setGrids] = useState<TimeGridData[]>([]);
  const [meta, setMeta] = useState<EdtMetaSummary | null>(null);

  const [pdfTeacherId, setPdfTeacherId] = useState('');
  const [pdfSalleCode, setPdfSalleCode] = useState('AMPHI-A');
  const [pdfFiliere, setPdfFiliere] = useState('');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [activeSegment, setActiveSegment] = useState<SegmentId>('overview');
  const [segmentDir, setSegmentDir] = useState(1);

  useEffect(() => {
    let active = true;
    async function fetchAll() {
      if (refreshTick > 0) setRefreshing(true);
      try {
        const [calRes, debtRes, metaRes, dashRes, setRes, gridRes] = await Promise.all([
          apiRequest<{ calendar: UniversityCalendarData | null }>('/governance/calendar', {
            skipCache: true,
          }),
          apiRequest<{ debts: RetakeDebtItem[]; lmdProgression?: LmdProgressionResult | null }>(
            '/governance/debts',
            { skipCache: true }
          ),
          canViewDashboards
            ? apiRequest<EdtMetaSummary>('/edt/meta', { skipCache: true })
            : Promise.resolve(null),
          canViewDashboards
            ? apiRequest<DashboardOverviewData>('/dashboards/overview', { skipCache: true })
            : Promise.resolve(null),
          isN1
            ? apiRequest<DepartmentSettingsData>('/governance/settings', { skipCache: true })
            : Promise.resolve(null),
          isN1
            ? apiRequest<{ grids: TimeGridData[] }>('/governance/grids', { skipCache: true })
            : Promise.resolve(null),
        ]);

        if (!active) return;
        setCalendar(calRes.calendar);
        setDebts(debtRes.debts ?? []);
        setLmdProgression(debtRes.lmdProgression ?? null);
        if (metaRes) {
          setMeta(metaRes);
          if (metaRes.enseignants?.[0]?.id) {
            setPdfTeacherId((prev) => prev || metaRes.enseignants[0].id);
          }
          if (metaRes.salles?.[0]?.code) {
            setPdfSalleCode((prev) => prev || metaRes.salles[0].code);
          }
        }
        if (dashRes) setDashboard(dashRes);
        if (setRes) setSettings(setRes);
        if (gridRes) setGrids(gridRes.grids ?? []);
      } catch (e) {
        if (active) setErr(e instanceof ApiError ? e.message : L.loadError);
      } finally {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    }
    void fetchAll();
    return () => {
      active = false;
    };
  }, [L.loadError, canViewDashboards, isN1, refreshTick]);

  // Auto-dismiss transient feedback toast
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 3200);
    return () => clearTimeout(t);
  }, [msg]);

  const segments = useMemo(() => {
    const list: Array<{
      id: SegmentId;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      badge?: number;
    }> = [];
    if (canViewDashboards) {
      list.push({ id: 'overview', label: L.segOverview, icon: LayoutGrid });
    }
    if (isN1 && settings) {
      list.push({ id: 'settings', label: L.segSettings, icon: SlidersHorizontal });
    }
    if (!isStudent && calendar) {
      list.push({ id: 'calendar', label: L.segCalendar, icon: CalendarDays });
    }
    if (isN1 && debts.length > 0) {
      list.push({ id: 'debts', label: L.segDebts, icon: Users, badge: debts.length });
    }
    return list;
  }, [
    canViewDashboards,
    isN1,
    settings,
    isStudent,
    calendar,
    debts.length,
    L.segOverview,
    L.segSettings,
    L.segCalendar,
    L.segDebts,
  ]);

  const currentSegment: SegmentId | null = useMemo(() => {
    if (segments.length === 0) return null;
    return segments.some((s) => s.id === activeSegment) ? activeSegment : segments[0].id;
  }, [segments, activeSegment]);

  function selectSegment(nextId: SegmentId, dirOverride?: number) {
    if (!currentSegment || nextId === currentSegment) return;
    const curIdx = segments.findIndex((s) => s.id === currentSegment);
    const nextIdx = segments.findIndex((s) => s.id === nextId);
    setSegmentDir(dirOverride ?? (nextIdx > curIdx ? 1 : -1));
    setActiveSegment(nextId);
  }

  function handleSegmentSwipe(_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    if (segments.length < 2 || !currentSegment) return;
    const triggered =
      Math.abs(info.offset.x) > SWIPE_DISTANCE || Math.abs(info.velocity.x) > SWIPE_VELOCITY;
    if (!triggered) return;

    const curIdx = segments.findIndex((s) => s.id === currentSegment);
    const step = info.offset.x < 0 ? (isRtl ? -1 : 1) : isRtl ? 1 : -1;
    const nextIdx = (curIdx + step + segments.length) % segments.length;
    const visualDir = info.offset.x < 0 ? 1 : -1;
    selectSegment(segments[nextIdx].id, visualDir);
  }

  async function downloadPdfSafe(path: string, filename: string): Promise<boolean> {
    setErr(null);
    try {
      await apiDownloadBlob(path, filename);
      return true;
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : L.pdfError);
      return false;
    }
  }

  async function saveGrid(grid: TimeGridData): Promise<boolean> {
    setErr(null);
    setMsg(null);
    try {
      await apiRequest('/governance/grids', {
        method: 'PUT',
        body: JSON.stringify(grid),
      });
      setMsg(L.gridSaved);
      setRefreshTick((n) => n + 1);
      onDataChanged?.();
      return true;
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : L.gridError);
      return false;
    }
  }

  async function saveSettings(): Promise<boolean> {
    if (!settings) return false;
    setErr(null);
    setMsg(null);
    try {
      await apiRequest('/governance/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          seuil_absences: settings.params.seuil_absences,
          compter_absences_cm: settings.params.compter_absences_cm,
          ponderation_td: settings.params.ponderation_td,
          ponderation_tp: settings.params.ponderation_tp,
          charges_reference: settings.params.charges_reference,
          module_toggles: settings.modules.map((m) => ({
            module_id: m.id,
            absences_comptees: m.absences_comptees,
          })),
        }),
      });
      setMsg(L.settingsSaved);
      setRefreshTick((n) => n + 1);
      onDataChanged?.();
      return true;
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : L.opError);
      return false;
    }
  }

  async function saveCalendar(): Promise<boolean> {
    if (!calendar) return false;
    setErr(null);
    setMsg(null);
    try {
      await apiRequest('/governance/calendar', {
        method: 'PUT',
        body: JSON.stringify(calendar),
      });
      setMsg(L.calendarSaved);
      setRefreshTick((n) => n + 1);
      onDataChanged?.();
      return true;
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : L.calendarError);
      return false;
    }
  }

  return (
    <div className="space-y-4">
      {/* Compact Apple Pill Toast */}
      <AnimatePresence>
        {(msg || err) && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className={`flex items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-xs font-semibold ${
              err
                ? 'border border-[#DC220B]/20 bg-[#FDECEB] text-[#AC1300]'
                : 'border border-[#00752E]/20 bg-[#EAF6EE] text-[#005C24]'
            }`}
          >
            <div className="flex items-center gap-2">
              {err ? (
                <XCircle className="h-4 w-4 shrink-0 text-[#DC220B]" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#00752E]" />
              )}
              <span>{err ?? msg}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setMsg(null);
                setErr(null);
              }}
              aria-label="Dismiss"
              className="cursor-pointer rounded-full p-0.5 opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Student Portal LMD Progression & Debts */}
      {isStudent && (
        <StudentLmdDebtsSection
          lang={lang}
          lmdProgression={lmdProgression}
          debts={debts}
          onChooseSession={async (debtId, seanceId, day, slot) => {
            setErr(null);
            try {
              await apiRequest(`/governance/debts/${debtId}/choose`, {
                method: 'PATCH',
                body: JSON.stringify({ seance_choisie_id: seanceId }),
              });
              setMsg(L.debtChoiceSaved(day, slot));
              setRefreshTick((n) => n + 1);
              onDataChanged?.();
            } catch (e) {
              setErr(e instanceof ApiError ? e.message : L.debtChoiceError);
            }
          }}
        />
      )}

      {/* Non-Student Apple Segmented Control + Swipeable Views */}
      {!isStudent && (
        <>
          {loading ? (
            <div className="space-y-4">
              <div className="h-11 w-64 animate-pulse rounded-full bg-[#F5F5F7]" />
              <div className="h-44 animate-pulse rounded-[28px] border border-[#E5E5EA] bg-white" />
              <div className="h-40 animate-pulse rounded-[28px] border border-[#E5E5EA] bg-white" />
            </div>
          ) : segments.length > 0 ? (
            <div className="space-y-4">
              {/* Top Apple Segmented Control Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-[#E5E5EA] bg-[#F5F5F7] p-1">
                  {segments.map((seg) => {
                    const active = seg.id === currentSegment;
                    const Icon = seg.icon;
                    return (
                      <button
                        key={seg.id}
                        type="button"
                        onClick={() => selectSegment(seg.id)}
                        className={`relative flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                          active ? 'text-[#1D1D1F]' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="m6-active-segment"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.08)]"
                          />
                        )}
                        <Icon
                          className={`relative z-10 h-3.5 w-3.5 ${
                            active ? 'text-[#00752E]' : ''
                          }`}
                        />
                        <span className="relative z-10">{seg.label}</span>
                        {seg.badge !== undefined && (
                          <span className="relative z-10 rounded-full bg-[#FEF3C7] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#92400E]">
                            {seg.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  {segments.length > 1 && (
                    <span className="hidden items-center gap-1 text-[11px] font-medium text-[#8E8E93] sm:inline-flex">
                      <MoveHorizontal className="h-3.5 w-3.5" />
                      <span>{L.swipeHint}</span>
                    </span>
                  )}

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    onClick={() => setRefreshTick((n) => n + 1)}
                    aria-label="Refresh"
                    className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#E5E5EA] bg-white text-[#6E6E73] transition-colors hover:text-[#1D1D1F]"
                  >
                    <RotateCw
                      className={`h-4 w-4 ${refreshing ? 'animate-spin text-[#00752E]' : ''}`}
                    />
                  </motion.button>
                </div>
              </div>

              {/* Swipeable View Canvas */}
              <AnimatePresence mode="wait" custom={segmentDir}>
                <motion.div
                  key={currentSegment}
                  custom={segmentDir}
                  initial={{ opacity: 0, x: segmentDir * 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: segmentDir * -24 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  drag={segments.length > 1 ? 'x' : false}
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.14}
                  onDragEnd={handleSegmentSwipe}
                  style={{ touchAction: 'pan-y' }}
                >
                  {currentSegment === 'overview' && canViewDashboards && (
                    <OverviewAndReleases
                      lang={lang}
                      L={L}
                      dashboard={dashboard}
                      meta={meta}
                      pdfFiliere={pdfFiliere}
                      setPdfFiliere={setPdfFiliere}
                      pdfTeacherId={pdfTeacherId}
                      setPdfTeacherId={setPdfTeacherId}
                      pdfSalleCode={pdfSalleCode}
                      setPdfSalleCode={setPdfSalleCode}
                      onDownloadPdf={downloadPdfSafe}
                    />
                  )}

                  {currentSegment === 'settings' && isN1 && settings && (
                    <SettingsAndGrids
                      lang={lang}
                      L={L}
                      settings={settings}
                      setSettings={setSettings}
                      grids={grids}
                      setGrids={setGrids}
                      onSaveSettings={saveSettings}
                      onSaveGrid={saveGrid}
                    />
                  )}

                  {currentSegment === 'calendar' && calendar && (
                    <CalendarView
                      L={L}
                      calendar={calendar}
                      setCalendar={setCalendar}
                      canEdit={isN3}
                      onSaveCalendar={saveCalendar}
                    />
                  )}

                  {currentSegment === 'debts' && isN1 && debts.length > 0 && (
                    <DepartmentDebtsView L={L} debts={debts} />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
