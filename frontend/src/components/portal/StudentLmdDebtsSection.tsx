'use client';

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion, type PanInfo } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeftRight,
  Award,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Flame,
  GraduationCap,
  Layers,
  Loader2,
  MapPin,
  MoveHorizontal,
  RotateCcw,
  Scale,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type { Lang } from '@/i18n/dictionaries';

export type AcademicLevel = 'L1' | 'L2' | 'L3' | 'M1' | 'M2';
export type UnitType = 'Fondamentale' | 'Méthodologique' | 'Découverte' | 'Transversale';
export type AcademicDecision = 'Admis' | 'Admis avec dettes' | 'Diplômé' | 'Ajourné';
export type CompensationMode = 'ANNUAL' | 'SEMESTER' | 'NONE';

export interface EvaluatedUnitResult {
  semesterName: string;
  code: string;
  name: string;
  type: UnitType;
  grade: number;
  credits: number;
  coefficient: number;
  isExcluded: boolean;
  validatedDirectly: boolean;
  validatedByCompensation: boolean;
  validated: boolean;
  earnedCredits: number;
}

export interface UnvalidatedUnitDebt {
  semesterName: string;
  code: string;
  name: string;
  type: UnitType;
  grade: number;
  credits: number;
  isExcluded: boolean;
  reason: string;
}

export interface SemesterResult {
  name: string;
  average: number;
  totalCredits: number;
  earnedCredits: number;
  hasExclusion: boolean;
  compensationMode: CompensationMode;
  allFondamentaleValidated: boolean;
  units: EvaluatedUnitResult[];
}

export interface LmdProgressionResult {
  level: AcademicLevel;
  annualAverage: number;
  annualCompensationApplied: boolean;
  hasExclusionPenalty: boolean;
  allFondamentaleValidatedThisYear: boolean;
  semesters: [SemesterResult, SemesterResult];
  earnedCreditsPerSemester: Record<string, number>;
  yearEarnedCredits: number;
  priorEarnedCredits: number;
  cumulativeCredits: number;
  requiredCumulativeCredits: number;
  decision: AcademicDecision;
  reasonCode: string;
  reason: string;
  reasonLocalized: { ar: string; fr: string; en: string };
  unvalidatedUnits: UnvalidatedUnitDebt[];
}

export interface SelectableDebtSession {
  id: string;
  kind: 'DEBT' | 'OWN';
  module_code: string;
  group_code: string;
  type: string;
  jour_semaine: string;
  creneau_horaire: string;
  salle_code: string;
}

export interface RetakeDebtItem {
  id: string;
  etudiant_nom: string;
  module_code: string;
  module_nom?: string;
  groupe_dette_code: string;
  seance_choisie_id: string | null;
  debt_seances: Array<{
    id: string;
    type: string;
    jour_semaine: string;
    creneau_horaire: string;
    salle_code: string;
  }>;
  selectable_sessions?: SelectableDebtSession[];
  overlaps: Array<{
    debt_seance_id: string;
    own_seance_id: string;
    jour_semaine: string;
    creneau_horaire: string;
    debt_label: string;
    own_label: string;
  }>;
  lmd_summary?: {
    level: AcademicLevel;
    decision: AcademicDecision;
    yearEarnedCredits: number;
    cumulativeCredits: number;
    requiredCumulativeCredits: number;
    unvalidatedCount: number;
    hasExclusionPenalty: boolean;
  };
}

interface Props {
  lang: Lang;
  lmdProgression: LmdProgressionResult | null;
  debts: RetakeDebtItem[];
  onChooseSession: (debtId: string, seanceId: string, day: string, slot: string) => Promise<void>;
}

interface Labels {
  credits: string;
  average: string;
  cumulative: string;
  noDebts: string;
  debtsCount: (n: number) => string;
  retakeTitle: string;
  unvalidatedTitle: string;
  swipeHint: string;
  swipeSessionHint: string;
  overlapTag: string;
  debtSession: string;
  ownSession: string;
  saved: string;
  unsaved: string;
  saveBtn: string;
  cancelBtn: string;
  pendingCountLabel: (n: number) => string;
  creditShort: string;
  coeffShort: string;
  statusValidated: string;
  statusCompensated: string;
  statusDebt: string;
  statusExcluded: string;
  decisions: Record<AcademicDecision, string>;
  unitTypes: Record<UnitType, string>;
}

const LABELS: Record<Lang, Labels> = {
  ar: {
    credits: 'الأرصدة',
    average: 'المعدل',
    cumulative: 'التراكمي',
    noDebts: 'بدون ديون',
    debtsCount: (n) => (n === 1 ? 'دين واحد' : n === 2 ? 'دينان' : `${n} ديون`),
    retakeTitle: 'حصص الديون',
    unvalidatedTitle: 'وحدات غير مكتسبة',
    swipeHint: 'اسحب للتبديل',
    swipeSessionHint: 'اسحب أو اضغط للاختيار',
    overlapTag: 'تعارض',
    debtSession: 'حصة الدين',
    ownSession: 'حصة فوجي',
    saved: 'تم الاختيار',
    unsaved: 'غير محفوظ',
    saveBtn: 'حفظ',
    cancelBtn: 'إلغاء',
    pendingCountLabel: (n) => `${n} اختيارات معلقة`,
    creditShort: 'رصيد',
    coeffShort: 'معامل',
    statusValidated: 'مكتسبة',
    statusCompensated: 'بالتعويض',
    statusDebt: 'دين',
    statusExcluded: 'مقصى',
    decisions: {
      Admis: 'ناجح',
      'Admis avec dettes': 'ناجح بديون',
      Diplômé: 'متخرج',
      Ajourné: 'مؤجل',
    },
    unitTypes: {
      Fondamentale: 'أساسية',
      Méthodologique: 'منهجية',
      Découverte: 'استكشافية',
      Transversale: 'أفقية',
    },
  },
  fr: {
    credits: 'Crédits',
    average: 'Moyenne',
    cumulative: 'Cumul',
    noDebts: 'Aucune dette',
    debtsCount: (n) => (n === 1 ? '1 dette' : `${n} dettes`),
    retakeTitle: 'Séances de dette',
    unvalidatedTitle: 'UE en dette',
    swipeHint: 'Glisser',
    swipeSessionHint: 'Glisser ou toucher',
    overlapTag: 'Conflit',
    debtSession: 'Dette',
    ownSession: 'Mon groupe',
    saved: 'Choisi',
    unsaved: 'Non enregistré',
    saveBtn: 'Enregistrer',
    cancelBtn: 'Annuler',
    pendingCountLabel: (n) => `${n} sélections`,
    creditShort: 'cr.',
    coeffShort: 'coef.',
    statusValidated: 'Validée',
    statusCompensated: 'Compensée',
    statusDebt: 'Dette',
    statusExcluded: 'Exclu',
    decisions: {
      Admis: 'Admis',
      'Admis avec dettes': 'Admis avec dettes',
      Diplômé: 'Diplômé',
      Ajourné: 'Ajourné',
    },
    unitTypes: {
      Fondamentale: 'Fondamentale',
      Méthodologique: 'Méthodologique',
      Découverte: 'Découverte',
      Transversale: 'Transversale',
    },
  },
  en: {
    credits: 'Credits',
    average: 'Average',
    cumulative: 'Cumulative',
    noDebts: 'No debts',
    debtsCount: (n) => (n === 1 ? '1 debt' : `${n} debts`),
    retakeTitle: 'Retake Sessions',
    unvalidatedTitle: 'Unvalidated Units',
    swipeHint: 'Swipe',
    swipeSessionHint: 'Swipe or tap',
    overlapTag: 'Overlap',
    debtSession: 'Retake',
    ownSession: 'My group',
    saved: 'Selected',
    unsaved: 'Unsaved',
    saveBtn: 'Save',
    cancelBtn: 'Cancel',
    pendingCountLabel: (n) => `${n} pending`,
    creditShort: 'cr.',
    coeffShort: 'coef.',
    statusValidated: 'Validated',
    statusCompensated: 'Compensated',
    statusDebt: 'Debt',
    statusExcluded: 'Excluded',
    decisions: {
      Admis: 'Passed',
      'Admis avec dettes': 'Passed w/ debts',
      Diplômé: 'Graduated',
      Ajourné: 'Deferred',
    },
    unitTypes: {
      Fondamentale: 'Core',
      Méthodologique: 'Methodology',
      Découverte: 'Discovery',
      Transversale: 'Transversal',
    },
  },
};

const DAY_NAMES: Record<string, { ar: string; fr: string; en: string }> = {
  SAMEDI: { ar: 'السبت', fr: 'Samedi', en: 'Saturday' },
  DIMANCHE: { ar: 'الأحد', fr: 'Dimanche', en: 'Sunday' },
  LUNDI: { ar: 'الإثنين', fr: 'Lundi', en: 'Monday' },
  MARDI: { ar: 'الثلاثاء', fr: 'Mardi', en: 'Tuesday' },
  MERCREDI: { ar: 'الأربعاء', fr: 'Mercredi', en: 'Wednesday' },
  JEUDI: { ar: 'الخميس', fr: 'Jeudi', en: 'Thursday' },
  VENDREDI: { ar: 'الجمعة', fr: 'Vendredi', en: 'Friday' },
};

function formatDay(raw: string, lang: Lang): string {
  const key = raw.trim().toUpperCase();
  return DAY_NAMES[key]?.[lang] ?? raw;
}

function unitTypeIcon(type: UnitType) {
  switch (type) {
    case 'Fondamentale':
      return BookOpen;
    case 'Méthodologique':
      return Layers;
    case 'Découverte':
      return Compass;
    case 'Transversale':
      return Sparkles;
  }
}

function decisionTone(decision: AcademicDecision) {
  if (decision === 'Admis' || decision === 'Diplômé') {
    return {
      bg: 'bg-[#EAF6EE]',
      text: 'text-[#00752E]',
      ring: '#00752E',
      Icon: decision === 'Diplômé' ? Award : CheckCircle2,
    };
  }
  if (decision === 'Admis avec dettes') {
    return {
      bg: 'bg-[#FEF3C7]',
      text: 'text-[#92400E]',
      ring: '#D97706',
      Icon: AlertCircle,
    };
  }
  return {
    bg: 'bg-[#FDECEB]',
    text: 'text-[#AC1300]',
    ring: '#DC220B',
    Icon: XCircle,
  };
}

/** Apple Fitness-inspired SVG progress ring for credits */
function CreditRing({
  earned,
  total,
  color,
}: {
  earned: number;
  total: number;
  color: string;
}) {
  const size = 76;
  const stroke = 6.5;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = total > 0 ? Math.min(1, Math.max(0, earned / total)) : 0;

  return (
    <div className="relative flex h-[76px] w-[76px] shrink-0 items-center justify-center">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#E5E5EA"
          strokeWidth={stroke}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: circumference * (1 - ratio) }}
          transition={{ type: 'spring', stiffness: 110, damping: 20 }}
        />
      </svg>
      <div
        dir="ltr"
        className="absolute inset-0 flex flex-col items-center justify-center leading-none"
      >
        <span className="font-mono text-lg font-bold tracking-tight text-[#1D1D1F]">
          {earned}
        </span>
        <span className="mt-0.5 font-mono text-[10px] font-medium text-[#6E6E73]">
          /{total}
        </span>
      </div>
    </div>
  );
}

const SWIPE_DISTANCE = 36;
const SWIPE_VELOCITY = 240;

export function StudentLmdDebtsSection({
  lang,
  lmdProgression,
  debts,
  onChooseSession,
}: Props) {
  const c = LABELS[lang];
  const isRtl = lang === 'ar';

  const [activeSemIdx, setActiveSemIdx] = useState(0);
  const [semDirection, setSemDirection] = useState(1);
  const [expandedUnitKey, setExpandedUnitKey] = useState<string | null>(null);

  const [activeDebtIdx, setActiveDebtIdx] = useState(0);
  const [debtDirection, setDebtDirection] = useState(1);
  const [draftChoices, setDraftChoices] = useState<Record<string, SelectableDebtSession>>({});
  const [isSavingDrafts, setIsSavingDrafts] = useState(false);

  // Deduplicate unvalidated units against active retake debts so nothing appears twice
  const extraUnvalidatedUnits = useMemo(() => {
    if (!lmdProgression) return [];
    const activeCodes = new Set(debts.map((d) => d.module_code.toUpperCase()));
    return lmdProgression.unvalidatedUnits.filter(
      (u) => !activeCodes.has(u.code.toUpperCase())
    );
  }, [lmdProgression, debts]);

  const totalDebtCount = debts.length + extraUnvalidatedUnits.length;
  const hasDebtsSection = totalDebtCount > 0;

  const safeDebtIdx = debts.length > 0 ? Math.min(activeDebtIdx, debts.length - 1) : 0;
  const currentDebt = debts[safeDebtIdx];

  function switchSemester(nextIdx: number, dirOverride?: number) {
    if (!lmdProgression || nextIdx === activeSemIdx) return;
    setSemDirection(dirOverride ?? (nextIdx > activeSemIdx ? 1 : -1));
    setExpandedUnitKey(null);
    setActiveSemIdx(nextIdx);
  }

  function handleSemesterDragEnd(_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    if (!lmdProgression) return;
    const triggered =
      Math.abs(info.offset.x) > SWIPE_DISTANCE || Math.abs(info.velocity.x) > SWIPE_VELOCITY;
    if (!triggered) return;
    const nextIdx = activeSemIdx === 0 ? 1 : 0;
    const visualDir = info.offset.x < 0 ? 1 : -1;
    switchSemester(nextIdx, visualDir);
  }

  function selectSessionDraft(debt: RetakeDebtItem, opt: SelectableDebtSession) {
    if (isSavingDrafts) return;
    setDraftChoices((prev) => {
      if (opt.id === debt.seance_choisie_id) {
        const next = { ...prev };
        delete next[debt.id];
        return next;
      }
      return { ...prev, [debt.id]: opt };
    });
  }

  async function handleSaveDrafts() {
    const entries = Object.entries(draftChoices);
    if (entries.length === 0 || isSavingDrafts) return;
    setIsSavingDrafts(true);
    try {
      for (const [debtId, opt] of entries) {
        await onChooseSession(debtId, opt.id, opt.jour_semaine, opt.creneau_horaire);
      }
      setDraftChoices({});
    } finally {
      setIsSavingDrafts(false);
    }
  }

  function handleCancelDrafts() {
    if (isSavingDrafts) return;
    setDraftChoices({});
  }

  function buildSessionOptions(debt: RetakeDebtItem): SelectableDebtSession[] {
    if (debt.selectable_sessions && debt.selectable_sessions.length > 0) {
      return debt.selectable_sessions;
    }
    return debt.debt_seances.map((ds) => ({
      id: ds.id,
      kind: 'DEBT' as const,
      module_code: debt.module_code,
      group_code: debt.groupe_dette_code,
      type: ds.type,
      jour_semaine: ds.jour_semaine,
      creneau_horaire: ds.creneau_horaire,
      salle_code: ds.salle_code,
    }));
  }

  function handleSessionSwipe(debt: RetakeDebtItem, options: SelectableDebtSession[], info: PanInfo) {
    if (options.length < 2 || isSavingDrafts) return;
    const triggered =
      Math.abs(info.offset.x) > SWIPE_DISTANCE || Math.abs(info.velocity.x) > SWIPE_VELOCITY;
    if (!triggered) return;

    const currentId = draftChoices[debt.id]?.id ?? debt.seance_choisie_id;
    const currentIndex = options.findIndex((o) => o.id === currentId);
    const step = info.offset.x < 0 ? (isRtl ? -1 : 1) : isRtl ? 1 : -1;
    const nextIndex =
      currentIndex === -1
        ? step > 0
          ? 0
          : options.length - 1
        : (currentIndex + step + options.length) % options.length;

    selectSessionDraft(debt, options[nextIndex]);
  }

  function scrollToDebts() {
    const el = document.getElementById('ittar-student-debts-card');
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  const tone = lmdProgression ? decisionTone(lmdProgression.decision) : null;
  const activeSem = lmdProgression?.semesters[activeSemIdx] ?? null;

  return (
    <div className="space-y-4">
      {/* 1. Apple Minimalist Hero Card */}
      {lmdProgression && tone && (
        <section className="rounded-[28px] border border-[#E5E5EA] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-6">
          {/* Compact Icon Pills Header */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F5F7] px-3 py-1 font-mono text-xs font-bold text-[#1D1D1F]">
                <GraduationCap className="h-3.5 w-3.5 text-[#00752E]" />
                <span>{lmdProgression.level}</span>
              </span>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${tone.bg} ${tone.text}`}
              >
                <tone.Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{c.decisions[lmdProgression.decision]}</span>
              </span>
            </div>

            {hasDebtsSection ? (
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={scrollToDebts}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#FEF3C7] px-3 py-1 text-xs font-semibold text-[#92400E] transition-colors hover:bg-[#FDE68A]"
              >
                <Flame className="h-3.5 w-3.5 text-[#D97706]" />
                <span>{c.debtsCount(totalDebtCount)}</span>
              </motion.button>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF6EE] px-3 py-1 text-xs font-semibold text-[#00752E]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{c.noDebts}</span>
              </span>
            )}
          </div>

          {/* Core Metrics Strip: Ring + Average (+ Cumulative only when > 60) */}
          <div
            className={`mt-4 grid gap-3 rounded-2xl bg-[#F5F5F7]/75 p-4 ${
              lmdProgression.requiredCumulativeCredits > 60
                ? 'grid-cols-1 sm:grid-cols-3'
                : 'grid-cols-2'
            }`}
          >
            {/* Credits Progress Ring */}
            <div className="flex items-center justify-center gap-3.5 rounded-xl bg-white px-4 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <CreditRing
                earned={lmdProgression.yearEarnedCredits}
                total={60}
                color={tone.ring}
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1 text-xs font-medium text-[#6E6E73]">
                  <Award className="h-3.5 w-3.5 text-[#00752E]" />
                  <span>{c.credits}</span>
                </div>
                <div
                  dir="ltr"
                  className="mt-1 flex items-center gap-1.5 font-mono text-[11px] font-medium text-[#6E6E73]"
                >
                  {lmdProgression.semesters.map((s) => (
                    <span
                      key={s.name}
                      className="rounded-md bg-[#F5F5F7] px-1.5 py-0.5 text-[#1D1D1F]"
                    >
                      {s.name}: {s.earnedCredits}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Annual Average */}
            <div className="flex flex-col items-center justify-center rounded-xl bg-white px-4 py-3 text-center shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <div className="flex items-center gap-1 text-xs font-medium text-[#6E6E73]">
                <TrendingUp className="h-3.5 w-3.5 text-[#00752E]" />
                <span>{c.average}</span>
              </div>
              <div dir="ltr" className="mt-1 flex items-baseline gap-1 font-mono">
                <span className="text-3xl font-bold tracking-tight text-[#1D1D1F]">
                  {lmdProgression.annualAverage.toFixed(2)}
                </span>
                <span className="text-xs font-medium text-[#6E6E73]">/ 20</span>
              </div>
            </div>

            {/* Cumulative Credits (only displayed for L2/L3/M2 when distinct from 60) */}
            {lmdProgression.requiredCumulativeCredits > 60 && (
              <div className="flex flex-col items-center justify-center rounded-xl bg-white px-4 py-3 text-center shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                <div className="flex items-center gap-1 text-xs font-medium text-[#6E6E73]">
                  <Layers className="h-3.5 w-3.5 text-[#00752E]" />
                  <span>{c.cumulative}</span>
                </div>
                <div dir="ltr" className="mt-1 flex items-baseline gap-1 font-mono">
                  <span className="text-2xl font-bold tracking-tight text-[#1D1D1F]">
                    {lmdProgression.cumulativeCredits}
                  </span>
                  <span className="text-xs font-medium text-[#6E6E73]">
                    / {lmdProgression.requiredCumulativeCredits}
                  </span>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 2. Friendly Gesture-Driven Debts & Retake Sessions */}
      {hasDebtsSection && (
        <section
          id="ittar-student-debts-card"
          className="rounded-[28px] border border-[#E5E5EA] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-6 space-y-4"
        >
          {debts.length > 0 && currentDebt && (
            <div className="space-y-3">
              {/* Header + Multi-debt pager */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#D97706]">
                    <RotateCcw className="h-4 w-4" />
                  </span>
                  <h3 className="text-sm font-bold text-[#1D1D1F] sm:text-base">
                    {c.retakeTitle}
                  </h3>
                </div>

                {debts.length > 1 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setDebtDirection(-1);
                        setActiveDebtIdx((i) => (i - 1 + debts.length) % debts.length);
                      }}
                      className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-[#F5F5F7] text-[#1D1D1F] transition-colors hover:bg-[#E5E5EA]"
                      aria-label="Previous debt"
                    >
                      <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
                    </button>
                    <span dir="ltr" className="font-mono text-xs font-semibold text-[#6E6E73]">
                      {safeDebtIdx + 1}/{debts.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setDebtDirection(1);
                        setActiveDebtIdx((i) => (i + 1) % debts.length);
                      }}
                      className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-[#F5F5F7] text-[#1D1D1F] transition-colors hover:bg-[#E5E5EA]"
                      aria-label="Next debt"
                    >
                      <ChevronRight className="h-4 w-4 rtl:rotate-180" />
                    </button>
                  </div>
                )}
              </div>

              {/* Active Debt Card with Swipeable Session Picker */}
              <AnimatePresence mode="wait" custom={debtDirection}>
                {(() => {
                  const options = buildSessionOptions(currentDebt);
                  const draftOpt = draftChoices[currentDebt.id];
                  const chosenId = draftOpt?.id ?? currentDebt.seance_choisie_id;
                  const hasUnsavedForCurrent = Boolean(draftOpt);

                  return (
                    <motion.div
                      key={currentDebt.id}
                      custom={debtDirection}
                      initial={{ opacity: 0, x: debtDirection * 24 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: debtDirection * -24 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3.5 sm:p-4 space-y-3"
                    >
                      {/* Debt Module Summary Strip */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="rounded-lg bg-[#1D1D1F] px-2 py-0.5 font-mono text-xs font-bold text-white">
                            {currentDebt.module_code}
                          </span>
                          {currentDebt.module_nom && (
                            <span className="truncate text-xs font-semibold text-[#1D1D1F] sm:text-sm">
                              {currentDebt.module_nom}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F7] px-2 py-0.5 font-mono text-[11px] font-medium text-[#6E6E73]">
                            <Users className="h-3 w-3" />
                            <span>{currentDebt.groupe_dette_code}</span>
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {currentDebt.overlaps.length > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-semibold text-[#92400E]">
                              <ArrowLeftRight className="h-3 w-3" />
                              <span>{c.overlapTag}</span>
                            </span>
                          )}
                          {hasUnsavedForCurrent ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-semibold text-[#92400E]">
                              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#D97706]" />
                              <span>{c.unsaved}</span>
                            </span>
                          ) : (
                            currentDebt.seance_choisie_id && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF6EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#00752E]">
                                <Check className="h-3 w-3" />
                                <span>{c.saved}</span>
                              </span>
                            )
                          )}
                        </div>
                      </div>

                      {/* Swipeable & Tappable Session Choice Cards */}
                      {options.length > 0 && (
                        <div className="space-y-2">
                          <motion.div
                            drag={options.length > 1 ? 'x' : false}
                            dragConstraints={{ left: 0, right: 0 }}
                            dragElastic={0.22}
                            onDragEnd={(_, info) => handleSessionSwipe(currentDebt, options, info)}
                            style={{ touchAction: 'pan-y' }}
                            className={`grid gap-2.5 ${
                              options.length === 1
                                ? 'grid-cols-1'
                                : 'grid-cols-1 sm:grid-cols-2'
                            } ${options.length > 1 ? 'cursor-grab active:cursor-grabbing' : ''}`}
                          >
                            {options.map((opt) => {
                              const isSelected = chosenId === opt.id;
                              const isDraft = draftOpt?.id === opt.id;
                              const isOwn = opt.kind === 'OWN';

                              return (
                                <motion.button
                                  key={`${opt.kind}-${opt.id}`}
                                  type="button"
                                  disabled={isSavingDrafts}
                                  whileTap={{ scale: 0.97 }}
                                  onClick={() => selectSessionDraft(currentDebt, opt)}
                                  className={`group relative flex cursor-pointer flex-col justify-between gap-2.5 rounded-2xl border p-3 text-start transition-all ${
                                    isDraft
                                      ? 'border-[#00752E] bg-[#EAF6EE]/55 ring-2 ring-[#00752E]/20 shadow-[0_4px_14px_rgba(0,117,46,0.1)]'
                                      : isSelected
                                        ? 'border-[#00752E] bg-[#EAF6EE]/70 shadow-[0_2px_10px_rgba(0,117,46,0.08)]'
                                        : 'border-[#E5E5EA] bg-white hover:border-[#D1D1D6]'
                                  } disabled:opacity-70`}
                                >
                                  {/* Top Row: Kind Pill + Check */}
                                  <div className="flex items-center justify-between gap-2">
                                    <span
                                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                        isSelected
                                          ? 'bg-[#00752E] text-white'
                                          : isOwn
                                            ? 'bg-[#E0F2FE] text-[#0369A1]'
                                            : 'bg-[#F5F5F7] text-[#1D1D1F]'
                                      }`}
                                    >
                                      {isOwn ? (
                                        <Users className="h-3 w-3" />
                                      ) : (
                                        <RotateCcw className="h-3 w-3" />
                                      )}
                                      <span>{isOwn ? c.ownSession : c.debtSession}</span>
                                    </span>

                                    <span
                                      className={`flex h-5 w-5 items-center justify-center rounded-full border transition-colors ${
                                        isSelected
                                          ? 'border-[#00752E] bg-[#00752E] text-white'
                                          : 'border-[#D1D1D6] bg-white text-transparent'
                                      }`}
                                    >
                                      <Check className="h-3 w-3" strokeWidth={3} />
                                    </span>
                                  </div>

                                  {/* Module & Type */}
                                  <div className="flex items-center gap-2 text-xs font-bold text-[#1D1D1F]">
                                    <span className="font-mono">{opt.module_code}</span>
                                    <span className="rounded bg-[#F5F5F7] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#6E6E73]">
                                      {opt.type}
                                    </span>
                                    <span className="font-mono text-[11px] font-medium text-[#6E6E73]">
                                      {opt.group_code}
                                    </span>
                                  </div>

                                  {/* Schedule & Room Icons */}
                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-[#6E6E73]">
                                    <span className="inline-flex items-center gap-1 text-[#1D1D1F]">
                                      <Calendar className="h-3.5 w-3.5 text-[#00752E]" />
                                      <span>{formatDay(opt.jour_semaine, lang)}</span>
                                    </span>
                                    <span
                                      dir="ltr"
                                      className="inline-flex items-center gap-1 font-mono text-[#1D1D1F]"
                                    >
                                      <Clock className="h-3.5 w-3.5 text-[#6E6E73]" />
                                      <span>{opt.creneau_horaire}</span>
                                    </span>
                                    <span className="inline-flex items-center gap-1 font-mono">
                                      <MapPin className="h-3.5 w-3.5 text-[#DC220B]" />
                                      <span>{opt.salle_code}</span>
                                    </span>
                                  </div>
                                </motion.button>
                              );
                            })}
                          </motion.div>

                          {options.length > 1 && (
                            <div className="flex items-center justify-center gap-1.5 pt-0.5 text-[11px] text-[#8E8E93]">
                              <MoveHorizontal className="h-3.5 w-3.5" />
                              <span>{c.swipeSessionHint}</span>
                            </div>
                          )}
                        </div>
                      )}
                    </motion.div>
                  );
                })()}
              </AnimatePresence>
            </div>
          )}

          {/* Extra Unvalidated Units (if not already shown above in retake debts) */}
          {extraUnvalidatedUnits.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#FDECEB] text-[#DC220B]">
                  <AlertCircle className="h-4 w-4" />
                </span>
                <h3 className="text-sm font-bold text-[#1D1D1F]">{c.unvalidatedTitle}</h3>
              </div>

              <div className="divide-y divide-[#F0F0F5] overflow-hidden rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD]">
                {extraUnvalidatedUnits.map((debt) => (
                  <div
                    key={`${debt.semesterName}-${debt.code}`}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                          debt.isExcluded
                            ? 'bg-[#FDECEB] text-[#DC220B]'
                            : 'bg-[#FEF3C7] text-[#D97706]'
                        }`}
                      >
                        {debt.isExcluded ? (
                          <ShieldAlert className="h-4 w-4" />
                        ) : (
                          <AlertCircle className="h-4 w-4" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-[#1D1D1F] sm:text-sm">
                          {debt.name}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[#6E6E73]">
                          <span className="font-mono font-semibold">{debt.code}</span>
                          <span>·</span>
                          <span className="font-mono">{debt.semesterName}</span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-0.5">
                            <Award className="h-3 w-3" />
                            {debt.credits}
                          </span>
                        </div>
                      </div>
                    </div>

                    <span
                      dir="ltr"
                      className={`shrink-0 rounded-full px-2.5 py-1 font-mono text-xs font-bold ${
                        debt.isExcluded
                          ? 'bg-[#FDECEB] text-[#AC1300]'
                          : 'bg-[#FEF3C7] text-[#92400E]'
                      }`}
                    >
                      {debt.isExcluded ? c.statusExcluded : `${debt.grade.toFixed(2)}`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* 3. Swipeable Semesters Deck (S1 <-> S2) */}
      {lmdProgression && activeSem && (
        <section className="rounded-[28px] border border-[#E5E5EA] bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-6 space-y-4">
          {/* iOS Segmented Control + Active Semester Quick Stats */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-full bg-[#F5F5F7] p-1">
              {lmdProgression.semesters.map((sem, idx) => {
                const isActive = idx === activeSemIdx;
                const semHasIssue =
                  sem.hasExclusion || sem.units.some((u) => !u.validated);

                return (
                  <button
                    key={sem.name}
                    type="button"
                    onClick={() => switchSemester(idx)}
                    className={`relative flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 font-mono text-xs font-bold transition-colors ${
                      isActive ? 'text-[#1D1D1F]' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="lmd-semester-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.08)]"
                      />
                    )}
                    <span className="relative z-10">{sem.name}</span>
                    {semHasIssue && (
                      <span
                        className={`relative z-10 h-1.5 w-1.5 rounded-full ${
                          sem.hasExclusion ? 'bg-[#DC220B]' : 'bg-[#D97706]'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Active Semester Compact Icon Metrics */}
            <div className="flex items-center gap-2">
              <span
                dir="ltr"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F5F7] px-3 py-1 font-mono text-xs font-bold text-[#1D1D1F]"
              >
                <TrendingUp className="h-3.5 w-3.5 text-[#00752E]" />
                <span>{activeSem.average.toFixed(2)}</span>
                <span className="font-normal text-[#6E6E73]">/ 20</span>
              </span>

              <span
                dir="ltr"
                className="inline-flex items-center gap-1 rounded-full bg-[#EAF6EE] px-3 py-1 font-mono text-xs font-bold text-[#00752E]"
              >
                <Award className="h-3.5 w-3.5" />
                <span>
                  {activeSem.earnedCredits}/{activeSem.totalCredits}
                </span>
              </span>
            </div>
          </div>

          {/* Swipeable Semester Units List */}
          <div className="overflow-hidden">
            <AnimatePresence mode="wait" custom={semDirection}>
              <motion.div
                key={activeSem.name}
                custom={semDirection}
                initial={{ opacity: 0, x: semDirection * 32 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: semDirection * -32 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                drag="x"
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.22}
                onDragEnd={handleSemesterDragEnd}
                style={{ touchAction: 'pan-y' }}
                className="cursor-grab divide-y divide-[#F0F0F5] rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] active:cursor-grabbing"
              >
                {activeSem.units.map((u) => {
                  const unitKey = `${activeSem.name}-${u.code}`;
                  const isExpanded = expandedUnitKey === unitKey;
                  const TypeIcon = unitTypeIcon(u.type);

                  const statusStyle = u.isExcluded
                    ? {
                        badgeBg: 'bg-[#FDECEB]',
                        badgeText: 'text-[#DC220B]',
                        gradeText: 'text-[#DC220B]',
                        StatusIcon: ShieldAlert,
                        statusLabel: c.statusExcluded,
                      }
                    : u.validatedDirectly
                      ? {
                          badgeBg: 'bg-[#EAF6EE]',
                          badgeText: 'text-[#00752E]',
                          gradeText: 'text-[#1D1D1F]',
                          StatusIcon: CheckCircle2,
                          statusLabel: c.statusValidated,
                        }
                      : u.validatedByCompensation
                        ? {
                            badgeBg: 'bg-[#EAF6EE]',
                            badgeText: 'text-[#00752E]',
                            gradeText: 'text-[#00752E]',
                            StatusIcon: Sparkles,
                            statusLabel: c.statusCompensated,
                          }
                        : {
                            badgeBg: 'bg-[#FEF3C7]',
                            badgeText: 'text-[#D97706]',
                            gradeText: 'text-[#D97706]',
                            StatusIcon: AlertCircle,
                            statusLabel: c.statusDebt,
                          };

                  return (
                    <div key={unitKey} className="bg-white first:rounded-t-2xl last:rounded-b-2xl">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedUnitKey((prev) => (prev === unitKey ? null : unitKey))
                        }
                        aria-expanded={isExpanded}
                        className="flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-3 text-start transition-colors hover:bg-[#FBFBFD] sm:px-4"
                      >
                        {/* Start: Status Icon + Clean Title + Code & Credits */}
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${statusStyle.badgeBg} ${statusStyle.badgeText}`}
                          >
                            <statusStyle.StatusIcon className="h-4 w-4" />
                          </span>

                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-[#1D1D1F] sm:text-sm">
                              {u.name}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#6E6E73]">
                              <span className="rounded bg-[#F5F5F7] px-1.5 py-0.2 font-mono font-semibold text-[#1D1D1F]">
                                {u.code}
                              </span>
                              <span className="inline-flex items-center gap-0.5 font-mono">
                                <Award className="h-3 w-3 text-[#8E8E93]" />
                                {u.credits}
                              </span>
                              {u.validatedByCompensation && (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-[#EAF6EE] px-1.5 py-0.2 text-[10px] font-semibold text-[#00752E]">
                                  <Sparkles className="h-2.5 w-2.5" />
                                  {c.statusCompensated}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* End: Crisp Grade + Tap Chevron */}
                        <div className="flex shrink-0 items-center gap-2">
                          <span
                            dir="ltr"
                            className={`font-mono text-sm font-bold sm:text-base ${statusStyle.gradeText}`}
                          >
                            {u.grade.toFixed(2)}
                          </span>
                          <ChevronDown
                            className={`h-4 w-4 text-[#AEAEB2] transition-transform duration-200 ${
                              isExpanded ? 'rotate-180' : ''
                            }`}
                          />
                        </div>
                      </button>

                      {/* Tap-to-expand Apple Micro-Detail Strip */}
                      <AnimatePresence initial={false}>
                        {isExpanded && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                            className="overflow-hidden"
                          >
                            <div className="flex flex-wrap items-center gap-2 border-t border-[#F5F5F7] bg-[#FBFBFD] px-4 py-2.5 text-[11px] text-[#6E6E73]">
                              <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 font-medium text-[#1D1D1F] shadow-[0_1px_1px_rgba(0,0,0,0.03)]">
                                <TypeIcon className="h-3 w-3 text-[#00752E]" />
                                <span>{c.unitTypes[u.type]}</span>
                              </span>

                              <span
                                dir="ltr"
                                className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 font-mono font-medium text-[#1D1D1F] shadow-[0_1px_1px_rgba(0,0,0,0.03)]"
                              >
                                <Award className="h-3 w-3 text-[#00752E]" />
                                <span>
                                  {u.earnedCredits}/{u.credits} {c.creditShort}
                                </span>
                              </span>

                              <span
                                dir="ltr"
                                className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 font-mono font-medium text-[#1D1D1F] shadow-[0_1px_1px_rgba(0,0,0,0.03)]"
                              >
                                <Scale className="h-3 w-3 text-[#6E6E73]" />
                                <span>
                                  {c.coeffShort} ×{u.coefficient}
                                </span>
                              </span>

                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold ${statusStyle.badgeBg} ${statusStyle.badgeText}`}
                              >
                                <statusStyle.StatusIcon className="h-3 w-3" />
                                <span>{statusStyle.statusLabel}</span>
                              </span>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Minimal Gesture Footer: Interactive Dots + Swipe Hint */}
          <div className="flex items-center justify-between px-1 pt-0.5">
            <button
              type="button"
              onClick={() => switchSemester(activeSemIdx === 0 ? 1 : 0)}
              className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#8E8E93] transition-colors hover:text-[#1D1D1F]"
            >
              <MoveHorizontal className="h-3.5 w-3.5" />
              <span>{c.swipeHint}</span>
            </button>

            <div className="flex items-center gap-1.5">
              {lmdProgression.semesters.map((sem, idx) => (
                <button
                  key={sem.name}
                  type="button"
                  onClick={() => switchSemester(idx)}
                  aria-label={sem.name}
                  className={`h-1.5 cursor-pointer rounded-full transition-all ${
                    idx === activeSemIdx
                      ? 'w-5 bg-[#00752E]'
                      : 'w-1.5 bg-[#D1D1D6] hover:bg-[#AEAEB2]'
                  }`}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 4. Floating Apple Save / Cancel Bar for Unsaved Debt Session Selection */}
      <AnimatePresence>
        {Object.keys(draftChoices).length > 0 && (() => {
          const draftEntries = Object.values(draftChoices);
          const singleDraft = draftEntries.length === 1 ? draftEntries[0] : null;

          return (
            <motion.div
              key="floating-debt-save-bar"
              initial={{ opacity: 0, y: 28, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center px-4"
            >
              <div className="pointer-events-auto flex w-full max-w-md items-center justify-between gap-3 rounded-full border border-[#E5E5EA] bg-white/92 px-3 py-2 shadow-[0_16px_40px_-8px_rgba(29,29,31,0.22)] backdrop-blur-xl sm:px-4">
                {/* Preview of Pending Selection */}
                <div className="flex min-w-0 items-center gap-2 ps-1">
                  <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-[#D97706]" />
                  {singleDraft ? (
                    <div className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-[#1D1D1F]">
                      <span className="rounded-md bg-[#F5F5F7] px-1.5 py-0.5 font-mono text-[11px] font-bold">
                        {singleDraft.module_code}
                      </span>
                      <span className="truncate">{formatDay(singleDraft.jour_semaine, lang)}</span>
                      <span dir="ltr" className="hidden font-mono text-[11px] text-[#6E6E73] sm:inline">
                        {singleDraft.creneau_horaire}
                      </span>
                    </div>
                  ) : (
                    <span className="truncate text-xs font-semibold text-[#1D1D1F]">
                      {c.pendingCountLabel(draftEntries.length)}
                    </span>
                  )}
                </div>

                {/* Cancel & Save Actions */}
                <div className="flex shrink-0 items-center gap-1.5">
                  <motion.button
                    type="button"
                    disabled={isSavingDrafts}
                    whileTap={{ scale: 0.95 }}
                    onClick={handleCancelDrafts}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#F5F5F7] px-3.5 py-1.5 text-xs font-semibold text-[#1D1D1F] transition-colors hover:bg-[#E5E5EA] disabled:opacity-60"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>{c.cancelBtn}</span>
                  </motion.button>

                  <motion.button
                    type="button"
                    disabled={isSavingDrafts}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => void handleSaveDrafts()}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#00752E] px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#005C24] disabled:opacity-70"
                  >
                    {isSavingDrafts ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                    )}
                    <span>{c.saveBtn}</span>
                  </motion.button>
                </div>
              </div>
            </motion.div>
          );
        })()}
      </AnimatePresence>
    </div>
  );
}
