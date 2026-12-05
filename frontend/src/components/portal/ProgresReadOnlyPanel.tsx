'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion, type PanInfo } from 'framer-motion';
import {
  AlertCircle,
  Award,
  BookOpen,
  Calendar,
  CalendarX2,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  GraduationCap,
  Lock,
  MoveHorizontal,
  PenTool,
  RefreshCw,
  Scale,
  ShieldAlert,
  TrendingUp,
  User,
  WifiOff,
} from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { Lang } from '@/i18n/dictionaries';
import { ApiError, apiRequest } from '@/lib/api';
import { MiniRing } from '@/components/portal/m6/ApplePrimitives';

export interface ProgresReadOnlyPanelProps {
  userId?: string;
  userRole?: string;
  delegatedPermissions?: string[];
  progresOffline?: boolean;
  refreshSignal?: number;
}

interface ProgresExclusionInfo {
  decision_id: string;
  taux_absence_pct: number;
  date_decision: string | null;
  pdf_verification_code: string | null;
}

interface ProgresGradeItem {
  module_code: string;
  module_intitule: string;
  semestre: string;
  coefficient: number;
  credits: number;
  note_cc: number;
  note_examen: number;
  moyenne_module: number;
  credits_acquis: number;
  session: string;
  statut_module?: 'VALIDE' | 'EN_COURS' | 'EXCLU';
  absences_non_justifiees?: number;
  exclusion?: ProgresExclusionInfo | null;
}

interface ProgresAbsenceRecord {
  presence_id: string;
  module_id: string;
  module_code: string;
  module_nom: string;
  date_seance: string | null;
  creneau_horaire: string | null;
  horodatage: string;
  statut: string;
  sync_status:
    | 'CONFIRMEE_PROGRES'
    | 'EN_ATTENTE_SYNC'
    | 'JUSTIFICATIF_EN_ATTENTE'
    | 'NON_JUSTIFIEE';
  progres_received_at: string | null;
  motif_decision: string | null;
}

interface ProgresReportResponse {
  source: 'PROGRES_READ_ONLY';
  editable: false;
  etudiant_id: string;
  matricule: string;
  nom_complet: string;
  annee_universitaire: string;
  semestre: string;
  moyenne_semestre: number;
  credits_acquis: number;
  absences_non_justifiees_total?: number;
  confirmed_absences_count?: number;
  exclusions_count?: number;
  grades: ProgresGradeItem[];
  absence_records?: ProgresAbsenceRecord[];
}

interface StudentOption {
  id: string;
  nom_complet: string;
  matricule?: string | null;
  email?: string;
}

interface EdtMetaStudentsResponse {
  etudiants?: StudentOption[];
}

type NormalizedRole =
  | 'A1_ETUDIANT'
  | 'A2_ENSEIGNANT'
  | 'A3_ATS'
  | 'R2_ADJOINT'
  | 'N1_CHEF_DEPT'
  | 'N2_DOYEN'
  | 'N3_RECTORAT';

type ActiveView = 'grades' | 'absences';
type GradeFilter = 'all' | 'passed' | 'alert';

const SWIPE_DISTANCE = 36;
const SWIPE_VELOCITY = 240;

function normalizeRole(raw?: string | null): NormalizedRole {
  const val = (raw || '').trim().toUpperCase();
  if (val === 'N1' || val === 'N1_CHEF_DEPT') return 'N1_CHEF_DEPT';
  if (val === 'R2' || val === 'R2_ADJOINT') return 'R2_ADJOINT';
  if (val === 'N2' || val === 'N2_DOYEN') return 'N2_DOYEN';
  if (val === 'N3' || val === 'N3_RECTORAT') return 'N3_RECTORAT';
  if (val === 'A2' || val === 'A2_ENSEIGNANT') return 'A2_ENSEIGNANT';
  if (val === 'A3' || val === 'A3_ATS' || val === 'A3_SCOLARITE') return 'A3_ATS';
  return 'A1_ETUDIANT';
}

function readStoredUser(): { id?: string; role?: string } {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem('ittar_user');
    if (!raw) return {};
    return JSON.parse(raw) as { id?: string; role?: string };
  } catch {
    return {};
  }
}

const COPY: Record<
  Lang,
  {
    tabGrades: string;
    tabAbsences: string;
    average: string;
    credits: string;
    absences: string;
    cc: string;
    exam: string;
    coeff: string;
    session: string;
    excluded: string;
    passed: string;
    retake: string;
    all: string;
    swipeHint: string;
    degradedTitle: string;
    retry: string;
    errorGeneric: string;
    noStudent: string;
    absencesEmpty: string;
    syncConfirmed: string;
    syncPending: string;
    justifPending: string;
    unjustified: string;
    exclusionTag: string;
    refreshAria: string;
    readOnlyTitle: string;
  }
> = {
  ar: {
    tabGrades: 'النقاط',
    tabAbsences: 'الغيابات',
    average: 'المعدل',
    credits: 'الأرصدة',
    absences: 'الغيابات',
    cc: 'المراقبة',
    exam: 'الامتحان',
    coeff: 'المعامل',
    session: 'الدورة',
    excluded: 'مقصى',
    passed: 'مكتسب',
    retake: 'استدراك',
    all: 'الكل',
    swipeHint: 'اسحب للتبديل',
    degradedTitle: 'PROGRES غير متصل',
    retry: 'إعادة',
    errorGeneric: 'تعذّر تحميل النقاط',
    noStudent: 'لا يوجد طالب محدد',
    absencesEmpty: 'لا توجد غيابات مسجلة',
    syncConfirmed: 'مؤكّد',
    syncPending: 'قيد المزامنة',
    justifPending: 'قيد المراجعة',
    unjustified: 'غير مبرر',
    exclusionTag: 'إقصاء',
    refreshAria: 'تحديث',
    readOnlyTitle: 'PROGRES · للقراءة فقط',
  },
  fr: {
    tabGrades: 'Notes',
    tabAbsences: 'Absences',
    average: 'Moyenne',
    credits: 'Crédits',
    absences: 'Absences',
    cc: 'CC',
    exam: 'Examen',
    coeff: 'Coef',
    session: 'Session',
    excluded: 'Exclu',
    passed: 'Acquis',
    retake: 'Ajourné',
    all: 'Tout',
    swipeHint: 'Glisser',
    degradedTitle: 'PROGRES hors ligne',
    retry: 'Réessayer',
    errorGeneric: 'Chargement impossible',
    noStudent: 'Aucun étudiant',
    absencesEmpty: 'Aucune absence',
    syncConfirmed: 'Confirmée',
    syncPending: 'En attente',
    justifPending: 'Justificatif',
    unjustified: 'Non justifiée',
    exclusionTag: 'Exclusion',
    refreshAria: 'Actualiser',
    readOnlyTitle: 'PROGRES · Lecture seule',
  },
  en: {
    tabGrades: 'Grades',
    tabAbsences: 'Absences',
    average: 'Average',
    credits: 'Credits',
    absences: 'Absences',
    cc: 'CC',
    exam: 'Exam',
    coeff: 'Coef',
    session: 'Session',
    excluded: 'Excluded',
    passed: 'Passed',
    retake: 'Retake',
    all: 'All',
    swipeHint: 'Swipe',
    degradedTitle: 'PROGRES offline',
    retry: 'Retry',
    errorGeneric: 'Unable to load',
    noStudent: 'No student selected',
    absencesEmpty: 'No absences recorded',
    syncConfirmed: 'Confirmed',
    syncPending: 'Pending',
    justifPending: 'In review',
    unjustified: 'Unjustified',
    exclusionTag: 'Excluded',
    refreshAria: 'Refresh',
    readOnlyTitle: 'PROGRES · Read-only',
  },
};

export function ProgresReadOnlyPanel({
  userId,
  userRole,
  progresOffline = false,
  refreshSignal = 0,
}: ProgresReadOnlyPanelProps) {
  const { lang } = useLanguage();
  const c = COPY[lang];
  const isRtl = lang === 'ar';

  const stored = useMemo(() => readStoredUser(), []);
  const effectiveUserId = userId || stored.id || '';
  const effectiveRole = normalizeRole(userRole || stored.role);
  const isStudent = effectiveRole === 'A1_ETUDIANT';

  const [students, setStudents] = useState<StudentOption[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [report, setReport] = useState<ProgresReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [degradedMode, setDegradedMode] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [activeView, setActiveView] = useState<ActiveView>('grades');
  const [viewDirection, setViewDirection] = useState(1);
  const [expandedCode, setExpandedCode] = useState<string | null>(null);
  const [gradeFilter, setGradeFilter] = useState<GradeFilter>('all');

  const targetStudentId = isStudent ? effectiveUserId : selectedStudentId;

  useEffect(() => {
    if (isStudent) return;
    let active = true;
    (async () => {
      try {
        const meta = await apiRequest<EdtMetaStudentsResponse>('/edt/meta');
        if (!active) return;
        const list = Array.isArray(meta?.etudiants) ? meta.etudiants : [];
        setStudents(list);
        setSelectedStudentId((prev) => {
          if (prev && list.some((s) => s.id === prev)) return prev;
          return list[0]?.id ?? '';
        });
        if (list.length === 0) {
          setLoading(false);
        }
      } catch {
        if (active) {
          setLoading(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [isStudent]);

  const fetchGrades = useCallback(
    async (studentIdToFetch: string) => {
      if (!studentIdToFetch) {
        setLoading(false);
        return;
      }

      try {
        const data = await apiRequest<ProgresReportResponse>(
          `/mocks/progres/grades/${encodeURIComponent(studentIdToFetch)}`
        );
        setReport(data);
        setDegradedMode(false);
        setErrorMsg(null);
      } catch (err) {
        if (err instanceof ApiError && (err.status === 503 || err.modeDegrade)) {
          setDegradedMode(true);
          setReport(null);
          setErrorMsg(null);
        } else {
          setDegradedMode(false);
          setErrorMsg(err instanceof ApiError ? err.message : c.errorGeneric);
        }
      } finally {
        setLoading(false);
      }
    },
    [c.errorGeneric]
  );

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      if (!targetStudentId) {
        if (isStudent) setLoading(false);
        return;
      }
      await fetchGrades(targetStudentId);
    })();
    return () => {
      active = false;
    };
  }, [fetchGrades, targetStudentId, isStudent, progresOffline, refreshSignal]);

  useEffect(() => {
    if (!targetStudentId) return;
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void fetchGrades(targetStudentId);
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [fetchGrades, targetStudentId]);

  const showDegraded = degradedMode || progresOffline;
  const grades = useMemo(() => report?.grades ?? [], [report]);
  const totalAbsences = report?.absences_non_justifiees_total ?? 0;
  const exclusionsCount = report?.exclusions_count ?? 0;
  const absenceRecords = report?.absence_records ?? [];
  const excludedModules = grades.filter((g) => g.statut_module === 'EXCLU' && g.exclusion);
  const absencesBadgeCount = Math.max(totalAbsences, absenceRecords.length, excludedModules.length);

  // Auto-expand single module for effortless instant reading
  const effectiveExpandedCode =
    expandedCode !== null
      ? expandedCode
      : grades.length === 1
        ? grades[0].module_code
        : null;

  const passedCount = grades.filter((g) => g.statut_module !== 'EXCLU' && g.moyenne_module >= 10).length;
  const alertCount = grades.length - passedCount;
  const hasMixedStatuses = passedCount > 0 && alertCount > 0;

  const filteredGrades = useMemo(() => {
    if (gradeFilter === 'all' || !hasMixedStatuses) return grades;
    return grades.filter((g) => {
      const isPass = g.statut_module !== 'EXCLU' && g.moyenne_module >= 10;
      return gradeFilter === 'passed' ? isPass : !isPass;
    });
  }, [grades, gradeFilter, hasMixedStatuses]);

  function switchView(next: ActiveView, dirOverride?: number) {
    if (next === activeView) return;
    setViewDirection(dirOverride ?? (next === 'absences' ? 1 : -1));
    setActiveView(next);
  }

  function handleViewSwipe(_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    const triggered =
      Math.abs(info.offset.x) > SWIPE_DISTANCE || Math.abs(info.velocity.x) > SWIPE_VELOCITY;
    if (!triggered) return;
    const next: ActiveView = activeView === 'grades' ? 'absences' : 'grades';
    const visualDir = info.offset.x < 0 ? 1 : -1;
    switchView(next, visualDir);
  }

  function stepStudent(delta: number) {
    if (students.length < 2) return;
    const idx = students.findIndex((s) => s.id === selectedStudentId);
    const nextIdx = (Math.max(0, idx) + delta + students.length) % students.length;
    setLoading(true);
    setExpandedCode(null);
    setSelectedStudentId(students[nextIdx].id);
  }

  function handleStudentSwipe(_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    if (students.length < 2) return;
    const triggered =
      Math.abs(info.offset.x) > SWIPE_DISTANCE || Math.abs(info.velocity.x) > SWIPE_VELOCITY;
    if (!triggered) return;
    const step = info.offset.x < 0 ? (isRtl ? -1 : 1) : isRtl ? 1 : -1;
    stepStudent(step);
  }

  const avgValue = report?.moyenne_semestre ?? 0;
  const avgColor = avgValue >= 10 ? '#00752E' : '#DC220B';
  const hasAbsenceAlert = exclusionsCount > 0 || absencesBadgeCount > 0;

  return (
    <section className="rounded-[28px] border border-[#E5E5EA] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-6">
      {/* Compact Top Bar: Segmented View Switcher + Minimal Status & Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* iOS Segmented Control */}
        <div className="inline-flex items-center rounded-full bg-[#F5F5F7] p-1">
          <button
            type="button"
            onClick={() => switchView('grades')}
            className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activeView === 'grades' ? 'text-[#1D1D1F]' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
            }`}
          >
            {activeView === 'grades' && (
              <motion.span
                layoutId="progres-tab-pill"
                transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                className="absolute inset-0 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.08)]"
              />
            )}
            <BookOpen className="relative z-10 h-3.5 w-3.5 text-[#00752E]" />
            <span className="relative z-10">{c.tabGrades}</span>
            {report && (
              <span className="relative z-10 rounded-full bg-[#F5F5F7] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#6E6E73]">
                {grades.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => switchView('absences')}
            className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activeView === 'absences' ? 'text-[#1D1D1F]' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
            }`}
          >
            {activeView === 'absences' && (
              <motion.span
                layoutId="progres-tab-pill"
                transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                className="absolute inset-0 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.08)]"
              />
            )}
            <CalendarX2
              className={`relative z-10 h-3.5 w-3.5 ${
                hasAbsenceAlert ? 'text-[#DC220B]' : 'text-[#00752E]'
              }`}
            />
            <span className="relative z-10">{c.tabAbsences}</span>
            {report && (
              <span
                className={`relative z-10 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                  hasAbsenceAlert
                    ? 'bg-[#FDECEB] text-[#DC220B]'
                    : 'bg-[#EAF6EE] text-[#00752E]'
                }`}
              >
                {absencesBadgeCount}
              </span>
            )}
          </button>
        </div>

        {/* Right Controls: Semester Pill + Lock Icon + Circular Refresh */}
        <div className="flex items-center gap-2">
          {report && !showDegraded && (
            <span
              dir="ltr"
              className="hidden items-center gap-1.5 rounded-full bg-[#F5F5F7] px-3 py-1.5 font-mono text-[11px] font-semibold text-[#6E6E73] sm:inline-flex"
            >
              <GraduationCap className="h-3.5 w-3.5 text-[#00752E]" />
              <span>
                {report.annee_universitaire} · {report.semestre}
              </span>
            </span>
          )}

          <span
            title={c.readOnlyTitle}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 font-mono text-[11px] font-semibold ${
              showDegraded
                ? 'bg-[#FEF3C7] text-[#D97706]'
                : 'bg-[#EAF6EE] text-[#00752E]'
            }`}
          >
            {showDegraded ? <WifiOff className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
            <span>{showDegraded ? '503' : 'PROGRES'}</span>
          </span>

          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            disabled={loading || !targetStudentId}
            aria-label={c.refreshAria}
            title={c.refreshAria}
            onClick={() => {
              setLoading(true);
              void fetchGrades(targetStudentId);
            }}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[#E5E5EA] bg-[#F5F5F7] text-[#1D1D1F] transition-colors hover:bg-white disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </motion.button>
        </div>
      </div>

      {/* Staff Student Switcher Pill (Swipeable + Select, Non-Student Only) */}
      {!isStudent && students.length > 0 && (
        <motion.div
          drag={students.length > 1 ? 'x' : false}
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.18}
          onDragEnd={handleStudentSwipe}
          style={{ touchAction: 'pan-y' }}
          className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] px-2.5 py-1.5"
        >
          <button
            type="button"
            disabled={students.length < 2}
            onClick={() => stepStudent(-1)}
            aria-label="Previous student"
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.06)] disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
          </button>

          <div className="flex min-w-0 flex-1 items-center justify-center gap-2">
            <User className="h-3.5 w-3.5 shrink-0 text-[#00752E]" />
            <select
              value={selectedStudentId}
              onChange={(e) => {
                setLoading(true);
                setExpandedCode(null);
                setSelectedStudentId(e.target.value);
              }}
              className="max-w-full cursor-pointer truncate bg-transparent text-xs font-semibold text-[#1D1D1F] focus:outline-none"
            >
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nom_complet} {s.matricule ? `· ${s.matricule}` : ''}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            disabled={students.length < 2}
            onClick={() => stepStudent(1)}
            aria-label="Next student"
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.06)] disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4 rtl:rotate-180" />
          </button>
        </motion.div>
      )}

      {/* 503 Degraded State */}
      {showDegraded && (
        <div
          role="status"
          className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-[#D97706]/30 bg-[#FEF3C7] px-4 py-3 text-[#92400E]"
        >
          <div className="flex items-center gap-2.5">
            <WifiOff className="h-4 w-4 shrink-0 text-[#D97706]" />
            <span className="text-xs font-bold text-[#78350F]">{c.degradedTitle}</span>
          </div>
          {targetStudentId && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => {
                setLoading(true);
                void fetchGrades(targetStudentId);
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#92400E] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
            >
              <RefreshCw className="h-3 w-3" />
              <span>{c.retry}</span>
            </motion.button>
          )}
        </div>
      )}

      {errorMsg && !showDegraded && (
        <div
          role="alert"
          className="mt-4 flex items-center gap-2 rounded-2xl border border-[#DC220B]/25 bg-[#FDECEB] px-4 py-3 text-xs font-medium text-[#AC1300]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-[#DC220B]" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading ? (
        <div className="mt-4 space-y-3">
          <div className="grid grid-cols-3 gap-2.5">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-2xl bg-[#F5F5F7]" />
            ))}
          </div>
          <div className="h-24 animate-pulse rounded-2xl bg-[#F5F5F7]" />
          <div className="h-24 animate-pulse rounded-2xl bg-[#F5F5F7]" />
        </div>
      ) : !showDegraded && !report ? (
        <div className="mt-5 flex flex-col items-center justify-center gap-2 rounded-2xl bg-[#F5F5F7] py-10 text-center text-xs text-[#6E6E73]">
          <User className="h-5 w-5 text-[#8E8E93]" />
          <span>{c.noStudent}</span>
        </div>
      ) : !showDegraded && report ? (
        <>
          {/* Hero Metrics Bento Strip (3 clean icon tiles, tappable) */}
          <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3 rounded-2xl bg-[#F5F5F7]/80 p-2 sm:p-3">
            {/* Average Ring Tile */}
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => switchView('grades')}
              className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl bg-white px-2 py-3 text-center shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:flex-row sm:gap-3 sm:px-3.5"
            >
              <MiniRing
                pct={(avgValue / 20) * 100}
                color={avgColor}
                size={46}
                stroke={4.5}
                label={avgValue.toFixed(2)}
              />
              <div className="min-w-0 text-center sm:text-start">
                <div className="flex items-center justify-center gap-1 text-[11px] font-medium text-[#6E6E73] sm:justify-start">
                  <TrendingUp className="h-3 w-3 text-[#00752E]" />
                  <span>{c.average}</span>
                </div>
                <div dir="ltr" className="hidden font-mono text-[11px] font-medium text-[#8E8E93] sm:block">
                  / 20
                </div>
              </div>
            </motion.button>

            {/* Credits Tile */}
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => switchView('grades')}
              className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl bg-white px-2 py-3 text-center shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
            >
              <div className="flex items-center gap-1 text-[11px] font-medium text-[#6E6E73]">
                <Award className="h-3.5 w-3.5 text-[#00752E]" />
                <span>{c.credits}</span>
              </div>
              <div dir="ltr" className="font-mono text-xl font-bold tracking-tight text-[#1D1D1F] sm:text-2xl">
                {report.credits_acquis}
              </div>
            </motion.button>

            {/* Absences Tile (Tap to jump to Absences) */}
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => switchView('absences')}
              className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl px-2 py-3 text-center shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors ${
                hasAbsenceAlert ? 'bg-[#FDECEB]/75' : 'bg-white'
              }`}
            >
              <div
                className={`flex items-center gap-1 text-[11px] font-medium ${
                  hasAbsenceAlert ? 'text-[#AC1300]' : 'text-[#6E6E73]'
                }`}
              >
                {exclusionsCount > 0 ? (
                  <ShieldAlert className="h-3.5 w-3.5 text-[#DC220B]" />
                ) : hasAbsenceAlert ? (
                  <CalendarX2 className="h-3.5 w-3.5 text-[#DC220B]" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#00752E]" />
                )}
                <span>{c.absences}</span>
              </div>
              <div
                dir="ltr"
                className={`font-mono text-xl font-bold tracking-tight sm:text-2xl ${
                  hasAbsenceAlert ? 'text-[#DC220B]' : 'text-[#00752E]'
                }`}
              >
                {absencesBadgeCount}
              </div>
            </motion.button>
          </div>

          {/* Swipeable Content Stage: Grades <-> Absences */}
          <motion.div
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.18}
            onDragEnd={handleViewSwipe}
            style={{ touchAction: 'pan-y' }}
            className="mt-4 cursor-grab active:cursor-grabbing"
          >
            <AnimatePresence mode="wait" custom={viewDirection}>
              {activeView === 'grades' ? (
                <motion.div
                  key="grades-view"
                  custom={viewDirection}
                  initial={{ opacity: 0, x: viewDirection * 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: viewDirection * -24 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="space-y-2.5"
                >
                  {/* Filter Pills (Only shown when there are mixed pass/alert statuses) */}
                  {hasMixedStatuses && (
                    <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
                      {(
                        [
                          { id: 'all', label: c.all, count: grades.length },
                          { id: 'passed', label: c.passed, count: passedCount },
                          { id: 'alert', label: `${c.retake} / ${c.excluded}`, count: alertCount },
                        ] as const
                      ).map((f) => {
                        const active = gradeFilter === f.id;
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setGradeFilter(f.id)}
                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                              active
                                ? 'bg-[#1D1D1F] text-white'
                                : 'bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]'
                            }`}
                          >
                            <span>{f.label}</span>
                            <span className="font-mono text-[10px] opacity-75">{f.count}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Clean Apple Module Rows (Tap to expand CC / Exam / Coef / Credits) */}
                  <div className="divide-y divide-[#E5E5EA] overflow-hidden rounded-2xl border border-[#E5E5EA] bg-white">
                    {filteredGrades.map((g) => {
                      const isExcluded = g.statut_module === 'EXCLU';
                      const passed = !isExcluded && g.moyenne_module >= 10;
                      const modAbsences = g.absences_non_justifiees ?? 0;
                      const isExpanded = effectiveExpandedCode === g.module_code;

                      const toneColor = isExcluded || !passed ? '#DC220B' : '#00752E';
                      const toneBg = isExcluded || !passed ? 'bg-[#FDECEB]' : 'bg-[#EAF6EE]';

                      return (
                        <div
                          key={g.module_code}
                          className={isExcluded ? 'bg-[#FDECEB]/25' : 'bg-white'}
                        >
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.995 }}
                            aria-expanded={isExpanded}
                            onClick={() =>
                              setExpandedCode((prev) => {
                                const current = prev !== null ? prev : effectiveExpandedCode;
                                return current === g.module_code ? '' : g.module_code;
                              })
                            }
                            className="flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-3 text-start transition-colors hover:bg-[#FBFBFD] sm:px-4 sm:py-3.5"
                          >
                            {/* Start: Status Icon + Title + Code + Absence Badge */}
                            <div className="flex min-w-0 flex-1 items-center gap-3">
                              <span
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${toneBg}`}
                                style={{ color: toneColor }}
                              >
                                {isExcluded ? (
                                  <ShieldAlert className="h-4 w-4" />
                                ) : passed ? (
                                  <CheckCircle2 className="h-4 w-4" />
                                ) : (
                                  <AlertCircle className="h-4 w-4" />
                                )}
                              </span>

                              <div className="min-w-0 flex-1">
                                <div className="truncate text-xs font-bold text-[#1D1D1F] sm:text-sm">
                                  {g.module_intitule}
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                  <span className="rounded-md bg-[#F5F5F7] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#6E6E73]">
                                    {g.module_code}
                                  </span>
                                  <span
                                    dir="ltr"
                                    className="inline-flex items-center gap-1 rounded-md bg-[#F5F5F7] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#6E6E73]"
                                  >
                                    <Award className="h-2.5 w-2.5 text-[#00752E]" />
                                    <span>
                                      {isExcluded ? c.excluded : `${g.credits_acquis}/${g.credits}`}
                                    </span>
                                  </span>
                                  {modAbsences > 0 && (
                                    <span className="inline-flex items-center gap-1 rounded-md bg-[#FDECEB] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#DC220B]">
                                      <CalendarX2 className="h-2.5 w-2.5" />
                                      <span>{modAbsences}</span>
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* End: Big Grade + Chevron */}
                            <div className="flex shrink-0 items-center gap-2.5">
                              <span
                                dir="ltr"
                                className="font-mono text-base font-bold tracking-tight sm:text-lg"
                                style={{ color: toneColor }}
                              >
                                {isExcluded ? '0.00' : g.moyenne_module.toFixed(2)}
                              </span>
                              <ChevronDown
                                className={`h-4 w-4 text-[#8E8E93] transition-transform duration-200 ${
                                  isExpanded ? 'rotate-180' : ''
                                }`}
                              />
                            </div>
                          </motion.button>

                          {/* Expandable Apple Detail Tray */}
                          <AnimatePresence initial={false}>
                            {isExpanded && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                                className="overflow-hidden"
                              >
                                <div className="border-t border-[#E5E5EA]/70 bg-[#FBFBFD] px-3.5 py-3 sm:px-4">
                                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                    <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2 border border-[#E5E5EA]/80">
                                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#6E6E73]">
                                        <PenTool className="h-3 w-3 text-[#00752E]" />
                                        <span>{c.cc}</span>
                                      </span>
                                      <span dir="ltr" className="font-mono text-xs font-bold text-[#1D1D1F]">
                                        {g.note_cc.toFixed(2)}
                                      </span>
                                    </div>

                                    <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2 border border-[#E5E5EA]/80">
                                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#6E6E73]">
                                        <FileText className="h-3 w-3 text-[#00752E]" />
                                        <span>{c.exam}</span>
                                      </span>
                                      <span dir="ltr" className="font-mono text-xs font-bold text-[#1D1D1F]">
                                        {isExcluded ? '—' : g.note_examen.toFixed(2)}
                                      </span>
                                    </div>

                                    <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2 border border-[#E5E5EA]/80">
                                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#6E6E73]">
                                        <Scale className="h-3 w-3 text-[#6E6E73]" />
                                        <span>{c.coeff}</span>
                                      </span>
                                      <span dir="ltr" className="font-mono text-xs font-bold text-[#1D1D1F]">
                                        {g.coefficient}
                                      </span>
                                    </div>

                                    <div className="flex items-center justify-between rounded-xl bg-white px-3 py-2 border border-[#E5E5EA]/80">
                                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#6E6E73]">
                                        <Clock className="h-3 w-3 text-[#6E6E73]" />
                                        <span>{c.session}</span>
                                      </span>
                                      <span className="font-mono text-[11px] font-semibold text-[#1D1D1F]">
                                        {g.session}
                                      </span>
                                    </div>
                                  </div>

                                  {isExcluded && g.exclusion && (
                                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DC220B]/25 bg-[#FDECEB] px-3 py-2 text-xs">
                                      <div className="flex items-center gap-2 font-semibold text-[#AC1300]">
                                        <ShieldAlert className="h-4 w-4 shrink-0 text-[#DC220B]" />
                                        <span className="font-mono">{g.exclusion.taux_absence_pct}%</span>
                                        {g.exclusion.date_decision && (
                                          <span className="font-mono text-[11px] opacity-80">
                                            · {g.exclusion.date_decision.slice(0, 10)}
                                          </span>
                                        )}
                                      </div>

                                      {g.exclusion.pdf_verification_code && (
                                        <Link
                                          href={`/verify/${encodeURIComponent(g.exclusion.pdf_verification_code)}`}
                                          className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-[#AC1300] shadow-[0_1px_2px_rgba(0,0,0,0.06)] hover:bg-[#FEF2F2]"
                                        >
                                          <ExternalLink className="h-3 w-3" />
                                          <span>{g.exclusion.pdf_verification_code}</span>
                                        </Link>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })}
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="absences-view"
                  custom={viewDirection}
                  initial={{ opacity: 0, x: viewDirection * 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: viewDirection * -24 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="space-y-2.5"
                >
                  {/* Confirmed Exclusions */}
                  {excludedModules.map((g) => (
                    <div
                      key={`excl-${g.module_code}`}
                      className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#DC220B]/25 bg-[#FDECEB] px-3.5 py-3 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white text-[#DC220B]">
                          <ShieldAlert className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-bold text-[#AC1300]">
                            <span>{c.exclusionTag}</span>
                            <span>·</span>
                            <span className="font-mono">{g.module_code}</span>
                          </div>
                          <div className="truncate text-[11px] font-medium text-[#7F1D1D]">
                            {g.module_intitule}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-white px-2.5 py-1 font-mono text-[11px] font-bold text-[#DC220B]">
                          {g.exclusion?.taux_absence_pct}%
                        </span>
                        {g.exclusion?.pdf_verification_code && (
                          <Link
                            href={`/verify/${encodeURIComponent(g.exclusion.pdf_verification_code)}`}
                            className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-[#AC1300] hover:bg-[#FEF2F2]"
                          >
                            <ExternalLink className="h-3 w-3" />
                            <span>{g.exclusion.pdf_verification_code}</span>
                          </Link>
                        )}
                      </div>
                    </div>
                  ))}

                  {/* Absence Records */}
                  {absenceRecords.length === 0 && excludedModules.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] py-10 text-center">
                      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EAF6EE] text-[#00752E]">
                        <CheckCircle2 className="h-5 w-5" />
                      </span>
                      <span className="text-xs font-semibold text-[#1D1D1F]">
                        {c.absencesEmpty}
                      </span>
                    </div>
                  ) : absenceRecords.length > 0 ? (
                    <div className="divide-y divide-[#E5E5EA] overflow-hidden rounded-2xl border border-[#E5E5EA] bg-white">
                      {absenceRecords.map((rec) => {
                        const isPending =
                          rec.sync_status === 'EN_ATTENTE_SYNC' ||
                          rec.sync_status === 'JUSTIFICATIF_EN_ATTENTE';

                        const statusLabel =
                          rec.sync_status === 'CONFIRMEE_PROGRES'
                            ? c.syncConfirmed
                            : rec.sync_status === 'EN_ATTENTE_SYNC'
                              ? c.syncPending
                              : rec.sync_status === 'JUSTIFICATIF_EN_ATTENTE'
                                ? c.justifPending
                                : c.unjustified;

                        return (
                          <div
                            key={rec.presence_id}
                            className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-3 text-xs sm:px-4"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <span
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                                  isPending
                                    ? 'bg-[#FEF3C7] text-[#D97706]'
                                    : 'bg-[#FDECEB] text-[#DC220B]'
                                }`}
                              >
                                {isPending ? (
                                  <Clock className="h-4 w-4" />
                                ) : (
                                  <CalendarX2 className="h-4 w-4" />
                                )}
                              </span>

                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="rounded bg-[#F5F5F7] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#1D1D1F]">
                                    {rec.module_code}
                                  </span>
                                  <span className="truncate font-semibold text-[#1D1D1F]">
                                    {rec.module_nom}
                                  </span>
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#6E6E73]">
                                  {rec.date_seance && (
                                    <span className="inline-flex items-center gap-1">
                                      <Calendar className="h-3 w-3" />
                                      <span>{rec.date_seance}</span>
                                    </span>
                                  )}
                                  {rec.creneau_horaire && (
                                    <span dir="ltr" className="inline-flex items-center gap-1">
                                      <Clock className="h-3 w-3" />
                                      <span>{rec.creneau_horaire}</span>
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                                isPending
                                  ? 'bg-[#FEF3C7] text-[#92400E]'
                                  : 'bg-[#FDECEB] text-[#AC1300]'
                              }`}
                            >
                              {isPending ? (
                                <Clock className="h-3 w-3" />
                              ) : (
                                <CheckCircle2 className="h-3 w-3" />
                              )}
                              <span>{statusLabel}</span>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>

          {/* Subtle iOS Page Dots & Swipe Hint */}
          <div className="mt-3 flex items-center justify-center gap-3 text-[11px] text-[#8E8E93]">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label={c.tabGrades}
                onClick={() => switchView('grades')}
                className={`h-1.5 cursor-pointer rounded-full transition-all ${
                  activeView === 'grades' ? 'w-4 bg-[#00752E]' : 'w-1.5 bg-[#D1D1D6]'
                }`}
              />
              <button
                type="button"
                aria-label={c.tabAbsences}
                onClick={() => switchView('absences')}
                className={`h-1.5 cursor-pointer rounded-full transition-all ${
                  activeView === 'absences' ? 'w-4 bg-[#00752E]' : 'w-1.5 bg-[#D1D1D6]'
                }`}
              />
            </div>
            <span className="inline-flex items-center gap-1">
              <MoveHorizontal className="h-3 w-3" />
              <span>{c.swipeHint}</span>
            </span>
          </div>
        </>
      ) : null}
    </section>
  );
}
