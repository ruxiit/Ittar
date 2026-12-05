'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Calendar,
  CheckCircle2,
  Dice5,
  Filter,
  GripVertical,
  LayoutGrid,
  List,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Settings2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ApiError, apiRequest } from '@/lib/api';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { Lang } from '@/i18n/dictionaries';
import { StatusBadge } from '@/components/ui/StatusBadge';

export type ExamSpacingPattern =
  | 'DAY_BY_DAY'
  | 'EVERY_TWO_DAYS'
  | 'EVERY_THREE_DAYS'
  | 'TWO_DAY_BLOCKS'
  | 'THREE_DAY_BLOCKS';

export type ExamSchedulingMode = ExamSpacingPattern | 'PROBABILISTIC';

export interface ExamProfessorOption {
  id: string;
  name: string;
  codeOrEmail?: string;
  unavailableDates?: string[];
}

export interface ExamClassOption {
  id: string;
  name: string;
  studentCount: number;
  defaultAmphiId?: string | null;
}

export interface ExamModuleOption {
  id: string;
  name: string;
  code: string;
  professorId: string;
  classId: string;
  durationMinutes?: number;
  requiredAmphiId?: string | null;
}

export interface ExamAmphiOption {
  id: string;
  name: string;
  capacity: number;
  unavailableDates?: string[];
}

export interface ExamScheduleEntry {
  id: string;
  moduleId: string;
  moduleCode: string;
  moduleName: string;
  professorId: string;
  professorName: string;
  classId: string;
  className: string;
  studentCount: number;
  amphiId: string;
  amphiName: string;
  amphiCapacity: number;
  date: string;
  jourSemaine: string;
  timeSlot: string;
  durationMinutes: number;
  usedDefaultAmphi: boolean;
  patternApplied: ExamSpacingPattern;
}

export interface SavedExamSchedule {
  id: string;
  departement_id: string;
  title: string;
  startDate: string;
  includeSaturday: boolean;
  maxExamsPerClassPerDay: number;
  keepBlocksContiguous: boolean;
  schedulingMode: ExamSchedulingMode;
  timeSlots: string[];
  seed: number;
  qualityScore: number;
  entries: ExamScheduleEntry[];
  created_at: string;
}

interface ExamConflictDiagnostic {
  moduleId: string;
  moduleCode: string;
  moduleName: string;
  classId: string;
  className: string;
  professorId: string;
  professorName: string;
  reason: string;
}

interface GenerateExamResponse {
  ok: boolean;
  seed: number;
  qualityScore?: number;
  schedulingMode: ExamSchedulingMode;
  normalizedWeights?: Record<ExamSpacingPattern, number>;
  classPatterns?: Record<string, ExamSpacingPattern>;
  cadenceDatesUsed?: string[];
  entries?: ExamScheduleEntry[];
  metrics?: {
    totalExams: number;
    defaultAmphiMatches: number;
    professorSameDayBackToBackCount: number;
    fridayExamsCount: number;
    distinctExamDays: number;
    candidatesEvaluated: number;
  };
  error?: string;
  diagnostics?: ExamConflictDiagnostic[];
}

interface ExamContextResponse {
  departement_id: string;
  defaultStartDate: string;
  defaultTimeSlots: string[];
  holidays: string[];
  professors: ExamProfessorOption[];
  classes: ExamClassOption[];
  modules: ExamModuleOption[];
  amphitheatres: ExamAmphiOption[];
  savedSchedules: SavedExamSchedule[];
}

const PATTERNS: readonly ExamSpacingPattern[] = [
  'DAY_BY_DAY',
  'EVERY_TWO_DAYS',
  'EVERY_THREE_DAYS',
  'TWO_DAY_BLOCKS',
  'THREE_DAY_BLOCKS',
] as const;

const COPY: Record<
  Lang,
  {
    title: string;
    subtitle: string;
    startDateLabel: string;
    includeSatLabel: string;
    keepContiguousLabel: string;
    maxPerDayLabel: string;
    blockRestLabel: string;
    timeSlotsLabel: string;
    addSlotBtn: string;
    newSlotPlaceholder: string;
    modeLabel: string;
    probabilisticLabel: string;
    weightsHint: string;
    facultyOverridesToggle: string;
    classesLabel: string;
    professorsLabel: string;
    amphitheatresLabel: string;
    unavailPlaceholder: string;
    defaultAmphiLabel: string;
    studentsCountLabel: string;
    seatsLabel: string;
    generateBtn: string;
    regenerateBtn: string;
    saveBtn: string;
    generating: string;
    saving: string;
    savedSuccess: string;
    zeroConflictBadge: string;
    fridayClosedBadge: string;
    qualityLabel: string;
    defaultAmphiHitLabel: string;
    filterClass: string;
    filterProf: string;
    filterAmphi: string;
    allItems: string;
    fridayBannerTitle: string;
    fridayBannerDesc: string;
    adjustBtn: string;
    swapWithLabel: string;
    applyAdjustBtn: string;
    cancelBtn: string;
    validSwapMsg: string;
    diagnosticsTitle: string;
    savedListTitle: string;
    loadSavedBtn: string;
    patterns: Record<ExamSpacingPattern, string>;
  }
> = {
  ar: {
    title: 'مولد رزنامة الامتحانات الجامعية التلقائي (EMD)',
    subtitle: 'جدولة ذكية خالية من التعارضات تحترم العطلة الأسبوعية يوم الجمعة، سعة المدرجات، وتوافر الأساتذة.',
    startDateLabel: 'تاريخ بداية الامتحانات',
    includeSatLabel: 'إدراج يوم السبت (السبت - الخميس)',
    keepContiguousLabel: 'الحفاظ على استمرارية الكتل (تجنب تقسيمها بالجمعة)',
    maxPerDayLabel: 'أقصى امتحانات للفوج يومياً',
    blockRestLabel: 'أيام الراحة بين الكتل',
    timeSlotsLabel: 'الفترات الزمنية اليومية',
    addSlotBtn: 'إضافة فترة',
    newSlotPlaceholder: '15:30-17:00',
    modeLabel: 'نمط التباعد الزمني',
    probabilisticLabel: 'الوضع الاحتمالي الموزون (PROBABILISTIC)',
    weightsHint: 'يتم تطبيع الأوزان تلقائياً إلى 100% لتقييم عدة مقترحات واختيار الأفضل.',
    facultyOverridesToggle: 'تخصيص بيانات الأفواج والأساتذة والمدرجات',
    classesLabel: 'الأفواج / الشعب',
    professorsLabel: 'الأساتذة (تواريخ عدم التوفر)',
    amphitheatresLabel: 'المدرجات / القاعات',
    unavailPlaceholder: 'YYYY-MM-DD, ...',
    defaultAmphiLabel: 'المدرج الافتراضي',
    studentsCountLabel: 'طلبة',
    seatsLabel: 'مقعد',
    generateBtn: 'توليد معاينة',
    regenerateBtn: 'توليد بديل آخر',
    saveBtn: 'اعتماد وحفظ الرزنامة',
    generating: 'جاري حل القيود وتوليد الرزنامة...',
    saving: 'جاري الحفظ...',
    savedSuccess: 'تم حفظ رزنامة الامتحانات بنجاح بدون أي تعارض.',
    zeroConflictBadge: '0 تعارضات',
    fridayClosedBadge: 'الجمعة مغلق (0 امتحانات)',
    qualityLabel: 'جودة التوزيع',
    defaultAmphiHitLabel: 'تطابق المدرج الافتراضي',
    filterClass: 'تصفية حسب الفوج',
    filterProf: 'تصفية حسب الأستاذ',
    filterAmphi: 'تصفية حسب المدرج',
    allItems: 'الكل',
    fridayBannerTitle: 'الجمعة — يوم عطلة رسمية (مغلق)',
    fridayBannerDesc: 'يُمنع برمجة أي امتحان يوم الجمعة وفق القواعد الأكاديمية.',
    adjustBtn: 'تعديل / تبديل',
    swapWithLabel: 'تبديل مع امتحان آخر (اختياري)',
    applyAdjustBtn: 'التحقق وتطبيق التعديل',
    cancelBtn: 'إلغاء',
    validSwapMsg: 'تم التحقق من خلو التعديل من التعارضات وتطبيقه بنجاح.',
    diagnosticsTitle: 'تشخيص تعذر الجدولة (تحليل الاختناقات)',
    savedListTitle: 'الرزنامات المحفوظة',
    loadSavedBtn: 'عرض',
    patterns: {
      DAY_BY_DAY: 'يوم بيوم (متتالي)',
      EVERY_TWO_DAYS: 'يوم بعد يوم (يوم راحة)',
      EVERY_THREE_DAYS: 'كل ثلاثة أيام (يومان راحة)',
      TWO_DAY_BLOCKS: 'كتل يومين متتاليين + راحة',
      THREE_DAY_BLOCKS: 'كتل ثلاثة أيام متتالية + راحة',
    },
  },
  fr: {
    title: 'Générateur Automatique des Plannings d’Examens (EMD)',
    subtitle: 'Solveur CSP sans conflit respectant le vendredi férié, les capacités des amphithéâtres et les indisponibilités.',
    startDateLabel: 'Date de début',
    includeSatLabel: 'Inclure le samedi (Sam – Jeu)',
    keepContiguousLabel: 'Garder les blocs contigus (sans coupure vendredi)',
    maxPerDayLabel: 'Max examens / classe / jour',
    blockRestLabel: 'Jours de repos entre blocs',
    timeSlotsLabel: 'Créneaux horaires quotidiens',
    addSlotBtn: 'Ajouter créneau',
    newSlotPlaceholder: '15:30-17:00',
    modeLabel: 'Modèle d’espacement des dates',
    probabilisticLabel: 'Mode probabiliste pondéré (PROBABILISTIC)',
    weightsHint: 'Les pourcentages s’ajustent automatiquement sur 100 % pour évaluer plusieurs candidats.',
    facultyOverridesToggle: 'Configurer classes, indisponibilités profs & amphis',
    classesLabel: 'Classes / Cohortes',
    professorsLabel: 'Enseignants (indisponibilités)',
    amphitheatresLabel: 'Amphithéâtres / Salles',
    unavailPlaceholder: 'YYYY-MM-DD, ...',
    defaultAmphiLabel: 'Amphi par défaut',
    studentsCountLabel: 'étudiants',
    seatsLabel: 'places',
    generateBtn: 'Générer l’aperçu',
    regenerateBtn: 'Générer une alternative',
    saveBtn: 'Valider et enregistrer',
    generating: 'Résolution CSP en cours...',
    saving: 'Enregistrement...',
    savedSuccess: 'Planning d’examens validé et enregistré avec succès.',
    zeroConflictBadge: '0 conflit',
    fridayClosedBadge: 'Vendredi fermé (0 examen)',
    qualityLabel: 'Score qualité',
    defaultAmphiHitLabel: 'Amphis par défaut respectés',
    filterClass: 'Filtrer par classe',
    filterProf: 'Filtrer par enseignant',
    filterAmphi: 'Filtrer par amphi',
    allItems: 'Tous',
    fridayBannerTitle: 'Vendredi — Jour fermé / Bloqué',
    fridayBannerDesc: 'Aucun examen ne peut être programmé le vendredi.',
    adjustBtn: 'Ajuster / Échanger',
    swapWithLabel: 'Échanger avec un autre examen (optionnel)',
    applyAdjustBtn: 'Valider l’ajustement',
    cancelBtn: 'Annuler',
    validSwapMsg: 'Ajustement vérifié sans conflit et appliqué.',
    diagnosticsTitle: 'Diagnostic des contraintes bloquantes',
    savedListTitle: 'Plannings enregistrés',
    loadSavedBtn: 'Charger',
    patterns: {
      DAY_BY_DAY: 'Jour par jour (consécutifs)',
      EVERY_TWO_DAYS: 'Tous les 2 jours (1 jour repos)',
      EVERY_THREE_DAYS: 'Tous les 3 jours (2 jours repos)',
      TWO_DAY_BLOCKS: 'Blocs de 2 jours + repos',
      THREE_DAY_BLOCKS: 'Blocs de 3 jours + repos',
    },
  },
  en: {
    title: 'Automated University Exam Schedule Generator',
    subtitle: 'Constraint-satisfaction (CSP) solver enforcing Friday closure, room capacities, and zero professor/cohort/amphi collisions.',
    startDateLabel: 'Exam Start Date',
    includeSatLabel: 'Include Saturday (Sat – Thu)',
    keepContiguousLabel: 'Keep multi-day blocks contiguous across Fridays',
    maxPerDayLabel: 'Max exams / class / day',
    blockRestLabel: 'Rest days between blocks',
    timeSlotsLabel: 'Daily Exam Time Slots',
    addSlotBtn: 'Add slot',
    newSlotPlaceholder: '15:30-17:00',
    modeLabel: 'Date-Spacing Pattern',
    probabilisticLabel: 'Probabilistic Weighted Mode (PROBABILISTIC)',
    weightsHint: 'Sliders auto-normalize to 100% and evaluate multiple seeded runs to pick the highest-scoring timetable.',
    facultyOverridesToggle: 'Adjust Classes, Professor & Amphi Constraints',
    classesLabel: 'Classes / Cohorts',
    professorsLabel: 'Professors (Unavailable Dates)',
    amphitheatresLabel: 'Amphitheatres / Rooms',
    unavailPlaceholder: 'YYYY-MM-DD, ...',
    defaultAmphiLabel: 'Default Amphi',
    studentsCountLabel: 'students',
    seatsLabel: 'seats',
    generateBtn: 'Generate Preview',
    regenerateBtn: 'Regenerate Alternative',
    saveBtn: 'Save Schedule',
    generating: 'Running CSP solver...',
    saving: 'Saving...',
    savedSuccess: 'Exam schedule validated and persisted cleanly.',
    zeroConflictBadge: 'Zero Conflicts',
    fridayClosedBadge: 'Friday Closed (0 Exams)',
    qualityLabel: 'Quality Score',
    defaultAmphiHitLabel: 'Default Amphi Usage',
    filterClass: 'Filter by Class',
    filterProf: 'Filter by Professor',
    filterAmphi: 'Filter by Amphitheatre',
    allItems: 'All',
    fridayBannerTitle: 'Friday — Closed / Blocked',
    fridayBannerDesc: 'Zero exams are permitted on Friday.',
    adjustBtn: 'Adjust / Swap',
    swapWithLabel: 'Swap with another exam (optional)',
    applyAdjustBtn: 'Validate & Apply',
    cancelBtn: 'Cancel',
    validSwapMsg: 'Adjustment validated conflict-free and applied.',
    diagnosticsTitle: 'Scheduling Conflict Diagnostics',
    savedListTitle: 'Saved Exam Schedules',
    loadSavedBtn: 'Load',
    patterns: {
      DAY_BY_DAY: 'Day by Day (Consecutive)',
      EVERY_TWO_DAYS: 'Every Two Days (1 Rest Day)',
      EVERY_THREE_DAYS: 'Every Three Days (2 Rest Days)',
      TWO_DAY_BLOCKS: 'Two-Day Blocks + Rest',
      THREE_DAY_BLOCKS: 'Three-Day Blocks + Rest',
    },
  },
};

function isFridayIso(isoDate: string): boolean {
  const ms = Date.parse(`${isoDate.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(ms)) return false;
  return new Date(ms).getUTCDay() === 5;
}

function getFridaysBetween(startIso: string, endIso: string): string[] {
  const sMs = Date.parse(`${startIso.slice(0, 10)}T00:00:00Z`);
  const eMs = Date.parse(`${endIso.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(sMs) || !Number.isFinite(eMs) || sMs > eMs) return [];
  const res: string[] = [];
  for (let cur = sMs; cur <= eMs; cur += 86_400_000) {
    const d = new Date(cur);
    if (d.getUTCDay() === 5) {
      res.push(d.toISOString().slice(0, 10));
    }
  }
  return res;
}

interface Props {
  readOnly?: boolean;
  userRole?: string;
  userId?: string;
  onSaved?: () => void;
}

export function ExamScheduleGeneratorPanel({
  readOnly = false,
  userRole,
  userId,
  onSaved,
}: Props) {
  const { lang } = useLanguage();
  const c = COPY[lang];
  const isTeacher = userRole === 'A2_ENSEIGNANT';
  const isStudent = userRole === 'A1_ETUDIANT';

  const [ctx, setCtx] = useState<ExamContextResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [showFacultyOverrides, setShowFacultyOverrides] = useState(false);

  // Editable faculty constraints
  const [professors, setProfessors] = useState<ExamProfessorOption[]>([]);
  const [classes, setClasses] = useState<ExamClassOption[]>([]);
  const [modules, setModules] = useState<ExamModuleOption[]>([]);
  const [amphitheatres, setAmphitheatres] = useState<ExamAmphiOption[]>([]);
  const [savedSchedules, setSavedSchedules] = useState<SavedExamSchedule[]>([]);

  // Generator config
  const [startDate, setStartDate] = useState('2026-12-05');
  const [includeSaturday, setIncludeSaturday] = useState(true);
  const [keepBlocksContiguous, setKeepBlocksContiguous] = useState(true);
  const [maxExamsPerClassPerDay, setMaxExamsPerClassPerDay] = useState(1);
  const [blockRestDays, setBlockRestDays] = useState(1);
  const [timeSlots, setTimeSlots] = useState<string[]>([
    '08:30-10:00',
    '10:30-12:00',
    '13:30-15:00',
  ]);
  const [newSlotInput, setNewSlotInput] = useState('');
  const [schedulingMode, setSchedulingMode] = useState<ExamSchedulingMode>('EVERY_TWO_DAYS');
  const [weights, setWeights] = useState<Record<ExamSpacingPattern, number>>({
    DAY_BY_DAY: 25,
    EVERY_TWO_DAYS: 30,
    EVERY_THREE_DAYS: 15,
    TWO_DAY_BLOCKS: 20,
    THREE_DAY_BLOCKS: 10,
  });
  const [seed, setSeed] = useState(101);

  // Preview & feedback state
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState<GenerateExamResponse | null>(null);
  const [diagnostics, setDiagnostics] = useState<ExamConflictDiagnostic[]>([]);
  const [banner, setBanner] = useState<{ variant: 'success' | 'error'; message: string } | null>(
    null
  );

  // Filters
  const [filterClassId, setFilterClassId] = useState('ALL');
  const [filterProfId, setFilterProfId] = useState('ALL');
  const [filterAmphiId, setFilterAmphiId] = useState('ALL');
  const [onlyMyExams, setOnlyMyExams] = useState(false);

  // Table layout & HTML5 Grab-and-Move drag state
  const [displayMode, setDisplayMode] = useState<'grid' | 'cards'>('grid');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropCellKey, setDropCellKey] = useState<string | null>(null);
  const [dropCardId, setDropCardId] = useState<string | null>(null);

  // Manual adjust / swap modal
  const [editingEntry, setEditingEntry] = useState<ExamScheduleEntry | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editSlot, setEditSlot] = useState('');
  const [editAmphiId, setEditAmphiId] = useState('');
  const [swapTargetId, setSwapTargetId] = useState('');

  useEffect(() => {
    let active = true;
    async function fetchContext() {
      try {
        if (readOnly) {
          const data = await apiRequest<{
            departement_id: string;
            defaultStartDate: string;
            defaultTimeSlots: string[];
            holidays: string[];
            professors: ExamProfessorOption[];
            classes: ExamClassOption[];
            amphitheatres: ExamAmphiOption[];
            schedules: SavedExamSchedule[];
          }>('/schedules', { skipCache: true });
          if (!active) return;
          setStartDate(data.defaultStartDate);
          setTimeSlots(data.defaultTimeSlots);
          setProfessors(data.professors ?? []);
          setClasses(data.classes ?? []);
          setAmphitheatres(data.amphitheatres ?? []);
          const list = data.schedules ?? [];
          setSavedSchedules(list);
          if (list[0]) {
            setPreview({
              ok: true,
              seed: list[0].seed,
              qualityScore: list[0].qualityScore,
              schedulingMode: list[0].schedulingMode,
              entries: list[0].entries,
            });
          }
        } else {
          const data = await apiRequest<ExamContextResponse>('/schedules/context', {
            skipCache: true,
          });
          if (!active) return;
          setCtx(data);
          setStartDate(data.defaultStartDate);
          setTimeSlots(data.defaultTimeSlots);
          setProfessors(data.professors);
          setClasses(data.classes);
          setModules(data.modules);
          setAmphitheatres(data.amphitheatres);
          const list = data.savedSchedules ?? [];
          setSavedSchedules(list);
          if (list[0]) {
            setPreview({
              ok: true,
              seed: list[0].seed,
              qualityScore: list[0].qualityScore,
              schedulingMode: list[0].schedulingMode,
              entries: list[0].entries,
            });
          }
        }
      } catch (e) {
        if (active) {
          setBanner({
            variant: 'error',
            message: e instanceof ApiError ? e.message : 'Failed to load exam context',
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void fetchContext();
    return () => {
      active = false;
    };
  }, [readOnly]);

  /** Adjusts one pattern weight and proportionally normalizes remaining sliders to sum to 100. */
  function updatePatternWeight(target: ExamSpacingPattern, nextVal: number) {
    const clamped = Math.max(0, Math.min(100, Math.round(nextVal)));
    setWeights((prev) => {
      const others = PATTERNS.filter((p) => p !== target);
      const otherSum = others.reduce((acc, p) => acc + prev[p], 0);
      const remaining = 100 - clamped;
      const next: Record<ExamSpacingPattern, number> = { ...prev, [target]: clamped };

      if (otherSum <= 0) {
        const even = Math.floor(remaining / others.length);
        let rem = remaining - even * others.length;
        for (const p of others) {
          next[p] = even + (rem > 0 ? 1 : 0);
          if (rem > 0) rem -= 1;
        }
      } else {
        let allocated = clamped;
        others.forEach((p, idx) => {
          if (idx === others.length - 1) {
            next[p] = Math.max(0, 100 - allocated);
          } else {
            const share = Math.round((prev[p] / otherSum) * remaining);
            next[p] = share;
            allocated += share;
          }
        });
      }
      return next;
    });
  }

  async function runGenerate(customSeed?: number) {
    const activeSeed = customSeed ?? seed;
    setGenerating(true);
    setBanner(null);
    setDiagnostics([]);
    try {
      const res = await apiRequest<GenerateExamResponse>('/schedules/generate', {
        method: 'POST',
        body: JSON.stringify({
          professors,
          classes,
          modules,
          amphitheatres,
          config: {
            startDate,
            includeSaturday,
            keepBlocksContiguous,
            maxExamsPerClassPerDay,
            blockRestDays,
            schedulingMode,
            patternWeights: weights,
            timeSlots,
            seed: activeSeed,
            holidays: ctx?.holidays ?? [],
          },
        }),
      });
      setPreview(res);
      setSeed(res.seed);
    } catch (e) {
      if (e instanceof ApiError) {
        const diags = Array.isArray(e.data?.diagnostics)
          ? (e.data?.diagnostics as ExamConflictDiagnostic[])
          : [];
        setDiagnostics(diags);
        setBanner({ variant: 'error', message: e.message });
      } else {
        setBanner({ variant: 'error', message: 'Failed to generate exam schedule' });
      }
    } finally {
      setGenerating(false);
    }
  }

  async function handleSave() {
    if (!preview?.entries?.length) return;
    setSaving(true);
    setBanner(null);
    try {
      const res = await apiRequest<{ schedule: SavedExamSchedule }>('/schedules/save', {
        method: 'POST',
        body: JSON.stringify({
          title: `EMD ${startDate} (${schedulingMode})`,
          startDate,
          includeSaturday,
          maxExamsPerClassPerDay,
          keepBlocksContiguous,
          schedulingMode,
          patternWeights: weights,
          timeSlots,
          seed: preview.seed,
          qualityScore: preview.qualityScore ?? 100,
          entries: preview.entries,
          professors,
          classes,
          amphitheatres,
        }),
      });
      setSavedSchedules((prev) => [res.schedule, ...prev]);
      setBanner({ variant: 'success', message: c.savedSuccess });
      onSaved?.();
    } catch (e) {
      setBanner({
        variant: 'error',
        message: e instanceof ApiError ? e.message : 'Save failed',
      });
    } finally {
      setSaving(false);
    }
  }

  async function commitValidatedEntries(nextEntries: ExamScheduleEntry[]) {
    setBanner(null);
    try {
      await apiRequest<{ valid: true }>('/schedules/validate-swap', {
        method: 'POST',
        body: JSON.stringify({
          entries: nextEntries,
          professors,
          classes,
          amphitheatres,
          maxExamsPerClassPerDay,
        }),
      });
      setPreview((prev) => (prev ? { ...prev, entries: nextEntries } : prev));
      setEditingEntry(null);
      setBanner({ variant: 'success', message: c.validSwapMsg });
    } catch (e) {
      const conflicts =
        e instanceof ApiError && Array.isArray(e.data?.conflicts)
          ? (e.data?.conflicts as string[]).join(' | ')
          : e instanceof ApiError
            ? e.message
            : 'Conflict detected';
      setBanner({ variant: 'error', message: conflicts });
    }
  }

  async function handleDragSwapExams(sourceId: string, targetId: string) {
    if (readOnly || !preview?.entries || sourceId === targetId) return;
    const source = preview.entries.find((e) => e.id === sourceId);
    const target = preview.entries.find((e) => e.id === targetId);
    if (!source || !target) return;

    const nextEntries = preview.entries.map((item) => {
      if (item.id === source.id) {
        return {
          ...item,
          date: target.date,
          jourSemaine: target.jourSemaine,
          timeSlot: target.timeSlot,
          amphiId: target.amphiId,
          amphiName: target.amphiName,
          amphiCapacity: target.amphiCapacity,
        };
      }
      if (item.id === target.id) {
        return {
          ...item,
          date: source.date,
          jourSemaine: source.jourSemaine,
          timeSlot: source.timeSlot,
          amphiId: source.amphiId,
          amphiName: source.amphiName,
          amphiCapacity: source.amphiCapacity,
        };
      }
      return item;
    });
    await commitValidatedEntries(nextEntries);
  }

  async function handleDragMoveExam(sourceId: string, targetDate: string, targetSlot: string) {
    if (readOnly || !preview?.entries) return;
    if (isFridayIso(targetDate)) {
      setBanner({ variant: 'error', message: `${targetDate} — ${c.fridayBannerDesc}` });
      return;
    }
    const source = preview.entries.find((e) => e.id === sourceId);
    if (!source) return;
    if (source.date === targetDate && source.timeSlot === targetSlot) return;

    const busyRoomsAtTarget = new Set(
      preview.entries
        .filter((e) => e.id !== source.id && e.date === targetDate && e.timeSlot === targetSlot)
        .map((e) => e.amphiId)
    );

    const currentRoom = amphitheatres.find((a) => a.id === source.amphiId);
    const chosenRoom =
      (currentRoom &&
        !busyRoomsAtTarget.has(currentRoom.id) &&
        !(currentRoom.unavailableDates ?? []).includes(targetDate) &&
        currentRoom) ||
      amphitheatres.find(
        (a) =>
          !busyRoomsAtTarget.has(a.id) &&
          !(a.unavailableDates ?? []).includes(targetDate) &&
          a.capacity >= source.studentCount
      ) ||
      currentRoom;

    const parsedMs = Date.parse(`${targetDate}T00:00:00Z`);
    const dayNames = ['DIMANCHE', 'LUNDI', 'MARDI', 'MERCREDI', 'JEUDI', 'VENDREDI', 'SAMEDI'];
    const jourSemaine = Number.isFinite(parsedMs)
      ? dayNames[new Date(parsedMs).getUTCDay()]
      : source.jourSemaine;

    const nextEntries = preview.entries.map((item) =>
      item.id === source.id
        ? {
            ...item,
            date: targetDate,
            jourSemaine,
            timeSlot: targetSlot,
            amphiId: chosenRoom?.id ?? item.amphiId,
            amphiName: chosenRoom?.name ?? item.amphiName,
            amphiCapacity: chosenRoom?.capacity ?? item.amphiCapacity,
          }
        : item
    );
    await commitValidatedEntries(nextEntries);
  }

  async function handleApplyManualAdjust() {
    if (!editingEntry || !preview?.entries) return;
    if (swapTargetId) {
      await handleDragSwapExams(editingEntry.id, swapTargetId);
      return;
    }

    const targetRoom = amphitheatres.find((a) => a.id === editAmphiId);
    const parsedMs = Date.parse(`${editDate}T00:00:00Z`);
    const dayNames = ['DIMANCHE', 'LUNDI', 'MARDI', 'MERCREDI', 'JEUDI', 'VENDREDI', 'SAMEDI'];
    const jourSemaine = Number.isFinite(parsedMs)
      ? dayNames[new Date(parsedMs).getUTCDay()]
      : editingEntry.jourSemaine;

    const nextEntries = preview.entries.map((item) =>
      item.id === editingEntry.id
        ? {
            ...item,
            date: editDate,
            jourSemaine,
            timeSlot: editSlot,
            amphiId: targetRoom?.id ?? item.amphiId,
            amphiName: targetRoom?.name ?? item.amphiName,
            amphiCapacity: targetRoom?.capacity ?? item.amphiCapacity,
          }
        : item
    );

    await commitValidatedEntries(nextEntries);
  }

  const filteredEntries = useMemo(() => {
    const all = preview?.entries ?? [];
    return all.filter((e) => {
      if (onlyMyExams && isTeacher && userId && e.professorId !== userId) return false;
      if (filterClassId !== 'ALL' && e.classId !== filterClassId) return false;
      if (filterProfId !== 'ALL' && e.professorId !== filterProfId) return false;
      if (filterAmphiId !== 'ALL' && e.amphiId !== filterAmphiId) return false;
      return true;
    });
  }, [preview?.entries, onlyMyExams, isTeacher, userId, filterClassId, filterProfId, filterAmphiId]);

  const gridTimeSlots = useMemo(() => {
    const set = new Set<string>(timeSlots);
    for (const e of filteredEntries) {
      if (e.timeSlot) set.add(e.timeSlot);
    }
    return Array.from(set).sort();
  }, [timeSlots, filteredEntries]);

  // Group entries by date AND inject Friday closed banners within span
  const timelineDays = useMemo(() => {
    const entries = filteredEntries;
    if (entries.length === 0) return [];
    const sortedDates = Array.from(new Set(entries.map((e) => e.date))).sort();
    const minDate = sortedDates[0];
    const maxDate = sortedDates[sortedDates.length - 1];
    const fridays = getFridaysBetween(minDate, maxDate);
    const allDates = Array.from(new Set([...sortedDates, ...fridays])).sort();

    return allDates.map((date) => ({
      date,
      isFriday: isFridayIso(date),
      items: entries.filter((e) => e.date === date),
    }));
  }, [filteredEntries]);

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-3xl border border-[#E5E5EA] bg-white p-10 text-xs text-[#6E6E73]">
        <Loader2 className="me-2 h-4 w-4 animate-spin text-[#00752E]" />
        <span>{c.generating}</span>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {banner && (
        <div
          role="alert"
          className={`flex items-start gap-2 rounded-2xl border px-4 py-2.5 text-xs font-medium ${
            banner.variant === 'error'
              ? 'border-[#DC220B]/30 bg-[#FDECEB] text-[#AC1300]'
              : 'border-[#00752E]/25 bg-[#EAF6EE] text-[#005C24]'
          }`}
        >
          {banner.variant === 'error' ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{banner.message}</span>
        </div>
      )}

      {/* Configuration Card (hidden for read-only A1/A2 viewers) */}
      {readOnly ? (
        <section className="rounded-3xl border border-[#E5E5EA] bg-[#FBFBFD] p-5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-start gap-2.5">
              <Calendar className="mt-0.5 h-5 w-5 text-[#00752E]" />
              <div>
                <h3 className="text-base font-bold text-[#1D1D1F]">
                  {lang === 'ar'
                    ? 'رزنامة الامتحانات الرسمية (EMD)'
                    : lang === 'fr'
                      ? 'Calendrier officiel des examens (EMD)'
                      : 'Official Exam Timetable (EMD)'}
                </h3>
                <p className="text-xs text-[#6E6E73]">
                  {isStudent
                    ? lang === 'ar'
                      ? 'رزنامة امتحانات فوجك وشعبتك — يوم الجمعة مغلق رسمياً.'
                      : lang === 'fr'
                        ? 'Planning des examens de votre section — le vendredi est fermé.'
                        : 'Your cohort exam schedule — Friday is closed.'
                    : lang === 'ar'
                      ? 'جدول الامتحانات والمدرجات — يمكنك تصفية امتحاناتك.'
                      : lang === 'fr'
                        ? 'Planning des examens et amphithéâtres — filtrez vos examens.'
                        : 'Exam schedule and amphitheatres — filter your assigned exams.'}
                </p>
              </div>
            </div>
            {isTeacher && (
              <button
                type="button"
                onClick={() => setOnlyMyExams((v) => !v)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  onlyMyExams
                    ? 'bg-[#00752E] text-white'
                    : 'border border-[#E5E5EA] bg-white text-[#1D1D1F] hover:bg-[#EAF6EE]'
                }`}
              >
                {lang === 'ar'
                  ? 'امتحاناتي فقط'
                  : lang === 'fr'
                    ? 'Mes examens uniquement'
                    : 'My Exams Only'}
              </button>
            )}
          </div>
          {!preview?.ok && (
            <div className="rounded-2xl border border-[#E5E5EA] bg-white p-4 text-center text-xs text-[#6E6E73]">
              {lang === 'ar'
                ? 'لم يتم نشر رزنامة امتحانات بعد.'
                : lang === 'fr'
                  ? "Aucun planning d'examens n'a encore été publié."
                  : 'No exam timetable has been published yet.'}
            </div>
          )}
        </section>
      ) : (
        <section className="rounded-3xl border border-[#E5E5EA] bg-[#FBFBFD] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Calendar className="mt-0.5 h-5 w-5 text-[#00752E]" />
              <div>
                <h3 className="text-base font-bold text-[#1D1D1F]">{c.title}</h3>
                <p className="text-xs text-[#6E6E73]">{c.subtitle}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowFacultyOverrides((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-white px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] cursor-pointer"
            >
              <Settings2 className="h-3.5 w-3.5" />
              <span>{c.facultyOverridesToggle}</span>
            </button>
          </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
          <label className="space-y-1">
            <span className="font-semibold text-[#6E6E73]">{c.startDateLabel}</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-xl border border-[#E5E5EA] bg-white px-3 py-1.5 font-mono"
            />
          </label>

          <label className="space-y-1">
            <span className="font-semibold text-[#6E6E73]">{c.modeLabel}</span>
            <select
              value={schedulingMode}
              onChange={(e) => setSchedulingMode(e.target.value as ExamSchedulingMode)}
              className="w-full rounded-xl border border-[#E5E5EA] bg-white px-3 py-1.5 font-semibold"
            >
              {PATTERNS.map((p) => (
                <option key={p} value={p}>
                  {c.patterns[p]}
                </option>
              ))}
              <option value="PROBABILISTIC">{c.probabilisticLabel}</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-semibold text-[#6E6E73]">{c.maxPerDayLabel}</span>
            <input
              type="number"
              min={1}
              max={3}
              value={maxExamsPerClassPerDay}
              onChange={(e) => setMaxExamsPerClassPerDay(Math.max(1, Number(e.target.value) || 1))}
              className="w-full rounded-xl border border-[#E5E5EA] bg-white px-3 py-1.5 font-mono"
            />
          </label>

          <label className="space-y-1">
            <span className="font-semibold text-[#6E6E73]">{c.blockRestLabel}</span>
            <input
              type="number"
              min={1}
              max={4}
              value={blockRestDays}
              onChange={(e) => setBlockRestDays(Math.max(1, Number(e.target.value) || 1))}
              className="w-full rounded-xl border border-[#E5E5EA] bg-white px-3 py-1.5 font-mono"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="inline-flex items-center gap-2 font-medium text-[#1D1D1F] cursor-pointer">
            <input
              type="checkbox"
              checked={includeSaturday}
              onChange={(e) => setIncludeSaturday(e.target.checked)}
            />
            <span>{c.includeSatLabel}</span>
          </label>
          <label className="inline-flex items-center gap-2 font-medium text-[#1D1D1F] cursor-pointer">
            <input
              type="checkbox"
              checked={keepBlocksContiguous}
              onChange={(e) => setKeepBlocksContiguous(e.target.checked)}
            />
            <span>{c.keepContiguousLabel}</span>
          </label>
        </div>

        {/* Daily Time Slots Editor */}
        <div className="space-y-1.5 text-xs">
          <div className="font-semibold text-[#6E6E73]">{c.timeSlotsLabel}</div>
          <div className="flex flex-wrap items-center gap-2">
            {timeSlots.map((slot, idx) => (
              <span
                key={`${slot}-${idx}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-white px-3 py-1 font-mono font-semibold"
              >
                <span>{slot}</span>
                {timeSlots.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setTimeSlots((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-[#DC220B] hover:opacity-75 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))}
            <div className="inline-flex items-center gap-1">
              <input
                type="text"
                value={newSlotInput}
                onChange={(e) => setNewSlotInput(e.target.value)}
                placeholder={c.newSlotPlaceholder}
                className="w-28 rounded-full border border-[#E5E5EA] bg-white px-3 py-1 font-mono text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  const clean = newSlotInput.trim().replace(/[–—]/g, '-');
                  if (clean && !timeSlots.includes(clean)) {
                    setTimeSlots((prev) => [...prev, clean]);
                    setNewSlotInput('');
                  }
                }}
                className="inline-flex items-center gap-1 rounded-full border border-[#E5E5EA] bg-white px-2.5 py-1 text-xs font-semibold hover:bg-[#EAF6EE] cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                <span>{c.addSlotBtn}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Probabilistic Pattern Sliders (auto-normalizing to 100%) */}
        {schedulingMode === 'PROBABILISTIC' && (
          <div className="rounded-2xl border border-[#0284C7]/25 bg-white p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#0369A1]">{c.probabilisticLabel}</span>
              <span className="text-[11px] text-[#6E6E73]">{c.weightsHint}</span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              {PATTERNS.map((p) => (
                <div key={p} className="rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] p-2.5 space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-semibold text-[#1D1D1F]">{c.patterns[p]}</span>
                    <span className="font-mono font-bold text-[#00752E]">{weights[p]}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={weights[p]}
                    onChange={(e) => updatePatternWeight(p, Number(e.target.value))}
                    className="w-full accent-[#00752E]"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Faculty Overrides Drawer */}
        {showFacultyOverrides && (
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[#E5E5EA] bg-white p-4 lg:grid-cols-3 text-xs">
            <div className="space-y-2">
              <div className="font-bold text-[#1D1D1F]">{c.classesLabel}</div>
              <div className="max-h-48 space-y-1.5 overflow-y-auto pe-1">
                {classes.map((cls) => (
                  <div key={cls.id} className="rounded-xl border border-[#E5E5EA] p-2 space-y-1">
                    <div className="font-semibold">{cls.name}</div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        value={cls.studentCount}
                        onChange={(e) =>
                          setClasses((prev) =>
                            prev.map((x) =>
                              x.id === cls.id
                                ? { ...x, studentCount: Math.max(1, Number(e.target.value) || 1) }
                                : x
                            )
                          )
                        }
                        className="w-20 rounded border border-[#E5E5EA] px-2 py-0.5 font-mono"
                      />
                      <span className="text-[#6E6E73]">{c.studentsCountLabel}</span>
                    </div>
                    <select
                      aria-label={c.defaultAmphiLabel}
                      value={cls.defaultAmphiId ?? ''}
                      onChange={(e) =>
                        setClasses((prev) =>
                          prev.map((x) =>
                            x.id === cls.id ? { ...x, defaultAmphiId: e.target.value || null } : x
                          )
                        )
                      }
                      className="w-full rounded border border-[#E5E5EA] px-2 py-0.5"
                    >
                      <option value="">{c.defaultAmphiLabel}: —</option>
                      {amphitheatres.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.id} ({a.capacity})
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-bold text-[#1D1D1F]">{c.professorsLabel}</div>
              <div className="max-h-48 space-y-1.5 overflow-y-auto pe-1">
                {professors.map((prof) => (
                  <div key={prof.id} className="rounded-xl border border-[#E5E5EA] p-2 space-y-1">
                    <div className="font-semibold">{prof.name}</div>
                    <input
                      type="text"
                      value={(prof.unavailableDates ?? []).join(', ')}
                      onChange={(e) => {
                        const list = e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean);
                        setProfessors((prev) =>
                          prev.map((x) => (x.id === prof.id ? { ...x, unavailableDates: list } : x))
                        );
                      }}
                      placeholder={c.unavailPlaceholder}
                      className="w-full rounded border border-[#E5E5EA] px-2 py-0.5 font-mono"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-bold text-[#1D1D1F]">{c.amphitheatresLabel}</div>
              <div className="max-h-48 space-y-1.5 overflow-y-auto pe-1">
                {amphitheatres.map((room) => (
                  <div key={room.id} className="rounded-xl border border-[#E5E5EA] p-2 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold">{room.id}</span>
                      <span className="text-[#6E6E73]">
                        {room.capacity} {c.seatsLabel}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={(room.unavailableDates ?? []).join(', ')}
                      onChange={(e) => {
                        const list = e.target.value
                          .split(',')
                          .map((s) => s.trim())
                          .filter(Boolean);
                        setAmphitheatres((prev) =>
                          prev.map((x) => (x.id === room.id ? { ...x, unavailableDates: list } : x))
                        );
                      }}
                      placeholder={c.unavailPlaceholder}
                      className="w-full rounded border border-[#E5E5EA] px-2 py-0.5 font-mono"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            disabled={generating}
            onClick={() => void runGenerate()}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#00752E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005C24] disabled:opacity-50 cursor-pointer"
          >
            {generating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>{generating ? c.generating : c.generateBtn}</span>
          </button>

          <button
            type="button"
            disabled={generating}
            onClick={() => {
              const altSeed = (seed + Math.floor(Math.random() * 9000) + 17) >>> 0;
              setSeed(altSeed);
              void runGenerate(altSeed);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-white px-4 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] disabled:opacity-50 cursor-pointer"
          >
            <Dice5 className="h-3.5 w-3.5" />
            <span>{c.regenerateBtn}</span>
          </button>

          {preview?.ok && (preview.entries?.length ?? 0) > 0 && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0284C7] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0369A1] disabled:opacity-50 cursor-pointer"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>{saving ? c.saving : c.saveBtn}</span>
            </button>
          )}
        </div>
      </section>
      )}

      {/* Impossible Constraints Diagnostics */}
      {diagnostics.length > 0 && (
        <section className="rounded-3xl border border-[#DC220B]/30 bg-[#FDECEB] p-4 space-y-2">
          <h4 className="text-xs font-bold text-[#AC1300]">{c.diagnosticsTitle}</h4>
          <div className="space-y-1.5">
            {diagnostics.map((d, i) => (
              <div key={`${d.moduleId}-${i}`} className="rounded-xl bg-white p-2.5 text-xs text-[#1D1D1F]">
                <span className="font-mono font-bold text-[#DC220B]">{d.moduleCode}</span>{' '}
                <span>({d.className} · {d.professorName}): </span>
                <span className="font-medium">{d.reason}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Preview Schedule Results & Filters */}
      {preview?.ok && (
        <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge variant="green">{c.zeroConflictBadge}</StatusBadge>
              <StatusBadge variant="green">{c.fridayClosedBadge}</StatusBadge>
              <span className="inline-flex items-center rounded-full border border-[#0284C7]/25 bg-[#E0F2FE] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#0369A1]">
                {c.qualityLabel}: {preview.qualityScore}/100
              </span>
              {preview.metrics && (
                <span className="text-xs font-mono text-[#6E6E73]">
                  {c.defaultAmphiHitLabel}: {preview.metrics.defaultAmphiMatches}/{preview.metrics.totalExams}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {/* Grid vs Cards View Toggle */}
              <div className="inline-flex items-center rounded-full border border-[#E5E5EA] bg-[#F5F5F7] p-0.5">
                <button
                  type="button"
                  onClick={() => setDisplayMode('grid')}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold cursor-pointer ${
                    displayMode === 'grid'
                      ? 'bg-white text-[#1D1D1F] shadow-xs'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  <LayoutGrid className="h-3 w-3" />
                  <span>{lang === 'ar' ? 'جدول' : lang === 'fr' ? 'Tableau' : 'Grid'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDisplayMode('cards')}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold cursor-pointer ${
                    displayMode === 'cards'
                      ? 'bg-white text-[#1D1D1F] shadow-xs'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  <List className="h-3 w-3" />
                  <span>{lang === 'ar' ? 'بطاقات' : lang === 'fr' ? 'Liste' : 'List'}</span>
                </button>
              </div>
              <Filter className="h-3.5 w-3.5 text-[#6E6E73]" />
              <select
                aria-label={c.filterClass}
                value={filterClassId}
                onChange={(e) => setFilterClassId(e.target.value)}
                className="rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1 font-semibold"
              >
                <option value="ALL">{c.filterClass}: {c.allItems}</option>
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                  </option>
                ))}
              </select>
              <select
                aria-label={c.filterProf}
                value={filterProfId}
                onChange={(e) => setFilterProfId(e.target.value)}
                className="rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1 font-semibold"
              >
                <option value="ALL">{c.filterProf}: {c.allItems}</option>
                {professors.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <select
                aria-label={c.filterAmphi}
                value={filterAmphiId}
                onChange={(e) => setFilterAmphiId(e.target.value)}
                className="rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1 font-semibold"
              >
                <option value="ALL">{c.filterAmphi}: {c.allItems}</option>
                {amphitheatres.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.id}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!readOnly && displayMode === 'grid' && (
            <div className="rounded-xl border border-[#00752E]/20 bg-[#EAF6EE]/60 px-3 py-2 text-[11px] font-medium text-[#005C24]">
              {lang === 'ar'
                ? 'اسحب وأفلت أي امتحان في خلية أخرى للنقل أو فوق امتحان آخر للتبديل مع التحقق الفوري من التعارضات.'
                : lang === 'fr'
                  ? 'Glissez-déposez un examen vers une autre case pour le déplacer, ou sur un autre examen pour l’échanger (validation anti-conflit immédiate).'
                  : 'Grab and drag any exam card to another slot to move it, or drop onto another exam card to swap with live conflict validation.'}
            </div>
          )}

          {displayMode === 'grid' ? (
            <div className="overflow-x-auto rounded-2xl border border-[#E5E5EA] bg-white">
              <table className="w-full min-w-[760px] border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E5E5EA] bg-[#F5F5F7]">
                    <th className="sticky start-0 z-10 w-28 border-e border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2.5 text-start font-mono text-[11px] font-bold text-[#6E6E73]">
                      {lang === 'ar' ? 'الفترة' : lang === 'fr' ? 'Créneau' : 'Time Slot'}
                    </th>
                    {timelineDays.map((day) => (
                      <th
                        key={day.date}
                        className={`min-w-[165px] border-e border-[#E5E5EA] px-3 py-2.5 text-start last:border-e-0 ${
                          day.isFriday ? 'bg-[#FDECEB]/80 text-[#AC1300]' : 'text-[#1D1D1F]'
                        }`}
                      >
                        <div className="font-mono text-[11px] font-bold">{day.date}</div>
                        <div className="text-[10px] font-semibold opacity-80">
                          {day.isFriday
                            ? c.fridayBannerTitle
                            : day.items[0]?.jourSemaine ?? ''}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F0F5]">
                  {gridTimeSlots.map((slot) => (
                    <tr key={slot}>
                      <td className="sticky start-0 z-10 border-e border-[#E5E5EA] bg-[#FBFBFD] px-3 py-3 align-top font-mono text-[11px] font-bold text-[#1D1D1F]">
                        {slot}
                      </td>
                      {timelineDays.map((day) => {
                        const cellKey = `${day.date}|${slot}`;
                        const cellItems = day.isFriday
                          ? []
                          : day.items.filter((e) => e.timeSlot === slot);
                        const isCellDropTarget = !day.isFriday && dropCellKey === cellKey;

                        if (day.isFriday) {
                          return (
                            <td
                              key={cellKey}
                              onDragOver={(e) => {
                                if (!readOnly && draggingId) e.preventDefault();
                              }}
                              onDrop={(e) => {
                                if (!readOnly) {
                                  e.preventDefault();
                                  setDraggingId(null);
                                  setDropCellKey(null);
                                  setDropCardId(null);
                                  setBanner({
                                    variant: 'error',
                                    message: `${day.date} — ${c.fridayBannerDesc}`,
                                  });
                                }
                              }}
                              className="border-e border-[#E5E5EA] bg-[#FDECEB]/35 px-2.5 py-3 text-center align-middle last:border-e-0"
                            >
                              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-[#AC1300]">
                                <Lock className="h-3 w-3" />
                                <span>{lang === 'ar' ? 'مغلق' : 'Fermé'}</span>
                              </span>
                            </td>
                          );
                        }

                        return (
                          <td
                            key={cellKey}
                            onDragOver={(e) => {
                              if (readOnly || !draggingId) return;
                              e.preventDefault();
                              e.dataTransfer.dropEffect = 'move';
                              if (dropCellKey !== cellKey) setDropCellKey(cellKey);
                              if (dropCardId !== null) setDropCardId(null);
                            }}
                            onDragLeave={(e) => {
                              if (
                                !e.currentTarget.contains(e.relatedTarget as Node | null) &&
                                dropCellKey === cellKey
                              ) {
                                setDropCellKey(null);
                              }
                            }}
                            onDrop={(e) => {
                              if (readOnly) return;
                              e.preventDefault();
                              const sourceId = draggingId || e.dataTransfer.getData('text/plain');
                              setDraggingId(null);
                              setDropCellKey(null);
                              setDropCardId(null);
                              if (sourceId) {
                                void handleDragMoveExam(sourceId, day.date, slot);
                              }
                            }}
                            className={`border-e border-[#E5E5EA] p-2 align-top last:border-e-0 transition-colors ${
                              isCellDropTarget ? 'bg-[#EAF6EE] ring-2 ring-inset ring-[#00752E]/50' : ''
                            }`}
                          >
                            <div className="space-y-1.5 min-h-[58px]">
                              {cellItems.map((item) => {
                                const isDragging = draggingId === item.id;
                                const isSwapTarget =
                                  Boolean(draggingId) &&
                                  draggingId !== item.id &&
                                  dropCardId === item.id;
                                return (
                                  <div
                                    key={item.id}
                                    draggable={!readOnly}
                                    onDragStart={(e) => {
                                      if (readOnly) return;
                                      setDraggingId(item.id);
                                      e.dataTransfer.effectAllowed = 'move';
                                      e.dataTransfer.setData('text/plain', item.id);
                                    }}
                                    onDragEnd={() => {
                                      setDraggingId(null);
                                      setDropCellKey(null);
                                      setDropCardId(null);
                                    }}
                                    onDragOver={(e) => {
                                      if (readOnly || !draggingId || draggingId === item.id) return;
                                      e.preventDefault();
                                      e.stopPropagation();
                                      e.dataTransfer.dropEffect = 'move';
                                      if (dropCardId !== item.id) setDropCardId(item.id);
                                      if (dropCellKey !== null) setDropCellKey(null);
                                    }}
                                    onDragLeave={(e) => {
                                      if (
                                        !e.currentTarget.contains(e.relatedTarget as Node | null) &&
                                        dropCardId === item.id
                                      ) {
                                        setDropCardId(null);
                                      }
                                    }}
                                    onDrop={(e) => {
                                      if (readOnly) return;
                                      e.preventDefault();
                                      e.stopPropagation();
                                      const sourceId =
                                        draggingId || e.dataTransfer.getData('text/plain');
                                      setDraggingId(null);
                                      setDropCellKey(null);
                                      setDropCardId(null);
                                      if (sourceId && sourceId !== item.id) {
                                        void handleDragSwapExams(sourceId, item.id);
                                      }
                                    }}
                                    onClick={() => {
                                      if (readOnly) return;
                                      setEditingEntry(item);
                                      setEditDate(item.date);
                                      setEditSlot(item.timeSlot);
                                      setEditAmphiId(item.amphiId);
                                      setSwapTargetId('');
                                    }}
                                    className={`rounded-xl border p-2 transition-all ${
                                      readOnly
                                        ? 'border-[#E5E5EA] bg-[#FBFBFD]'
                                        : 'cursor-grab active:cursor-grabbing border-[#00752E]/25 bg-[#F0F9F3] hover:shadow-xs'
                                    } ${
                                      isDragging
                                        ? 'opacity-40 scale-[0.97]'
                                        : isSwapTarget
                                          ? 'border-[#0284C7] bg-[#EFF6FF] ring-2 ring-[#0284C7]/60'
                                          : ''
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-1">
                                      <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-[#00752E]">
                                        {!readOnly && (
                                          <GripVertical className="h-3 w-3 shrink-0 text-[#6E6E73]" />
                                        )}
                                        <span>{item.moduleCode}</span>
                                      </span>
                                      <span className="font-mono text-[10px] font-bold text-[#0284C7]">
                                        {item.amphiId}
                                      </span>
                                    </div>
                                    <div className="mt-0.5 truncate text-[11px] font-bold text-[#1D1D1F]">
                                      {item.moduleName}
                                    </div>
                                    <div className="mt-0.5 flex items-center justify-between gap-1 text-[10px] text-[#6E6E73]">
                                      <span className="truncate">{item.className}</span>
                                      <span className="truncate">{item.professorName}</span>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
          <div className="space-y-3">
            {timelineDays.map((day) =>
              day.isFriday ? (
                <div
                  key={day.date}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-dashed border-[#DC220B]/35 bg-[#FDECEB]/60 px-4 py-2.5 text-xs text-[#AC1300]"
                >
                  <div className="flex items-center gap-2 font-bold">
                    <Lock className="h-3.5 w-3.5" />
                    <span className="font-mono">{day.date}</span>
                    <span>— {c.fridayBannerTitle}</span>
                  </div>
                  <span className="text-[11px]">{c.fridayBannerDesc}</span>
                </div>
              ) : (
                <div key={day.date} className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-[#1D1D1F]">
                      {day.date} · {day.items[0]?.jourSemaine}
                    </span>
                    <span className="font-mono text-[11px] text-[#6E6E73]">
                      {day.items.length} exam(s)
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:grid-cols-3">
                    {day.items.map((item) => (
                      <div
                        key={item.id}
                        draggable={!readOnly}
                        onDragStart={(e) => {
                          if (readOnly) return;
                          setDraggingId(item.id);
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', item.id);
                        }}
                        onDragEnd={() => {
                          setDraggingId(null);
                          setDropCardId(null);
                        }}
                        onDragOver={(e) => {
                          if (readOnly || !draggingId || draggingId === item.id) return;
                          e.preventDefault();
                          if (dropCardId !== item.id) setDropCardId(item.id);
                        }}
                        onDrop={(e) => {
                          if (readOnly) return;
                          e.preventDefault();
                          const sourceId = draggingId || e.dataTransfer.getData('text/plain');
                          setDraggingId(null);
                          setDropCardId(null);
                          if (sourceId && sourceId !== item.id) {
                            void handleDragSwapExams(sourceId, item.id);
                          }
                        }}
                        className={`flex flex-col justify-between gap-2 rounded-xl border border-[#E5E5EA] bg-white p-3 text-xs ${
                          !readOnly ? 'cursor-grab active:cursor-grabbing' : ''
                        } ${
                          dropCardId === item.id ? 'border-[#0284C7] ring-2 ring-[#0284C7]/50' : ''
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="rounded-md bg-[#EAF6EE] px-2 py-0.5 font-mono text-[11px] font-bold text-[#00752E]">
                              {item.timeSlot}
                            </span>
                            <span className="font-mono text-[11px] font-bold text-[#0284C7]">
                              {item.amphiId} ({item.studentCount}/{item.amphiCapacity})
                            </span>
                          </div>
                          <div className="font-bold text-[#1D1D1F]">
                            {item.moduleCode} — {item.moduleName}
                          </div>
                          <div className="text-[#6E6E73]">
                            {item.className} · {item.professorName}
                          </div>
                        </div>
                        <div className="flex items-center justify-between border-t border-[#F0F0F5] pt-2">
                          <span className="font-mono text-[10px] text-[#8E8E93]">
                            {item.patternApplied}
                          </span>
                          {!readOnly && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingEntry(item);
                                setEditDate(item.date);
                                setEditSlot(item.timeSlot);
                                setEditAmphiId(item.amphiId);
                                setSwapTargetId('');
                              }}
                              className="inline-flex items-center gap-1 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-2.5 py-0.5 text-[11px] font-semibold hover:bg-[#EAF6EE] cursor-pointer"
                            >
                              <ArrowLeftRight className="h-3 w-3" />
                              <span>{c.adjustBtn}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )
            )}
          </div>
          )}
        </section>
      )}

      {/* Saved Schedules List */}
      {savedSchedules.length > 0 && (
        <section className="rounded-3xl border border-[#E5E5EA] bg-white p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#1D1D1F]">
            <RefreshCw className="h-3.5 w-3.5 text-[#00752E]" />
            <span>{c.savedListTitle}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {savedSchedules.map((sch) => (
              <button
                key={sch.id}
                type="button"
                onClick={() =>
                  setPreview({
                    ok: true,
                    seed: sch.seed,
                    qualityScore: sch.qualityScore,
                    schedulingMode: sch.schedulingMode,
                    entries: sch.entries,
                  })
                }
                className="inline-flex items-center gap-2 rounded-full border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-1.5 text-xs hover:bg-[#EAF6EE] cursor-pointer"
              >
                <span className="font-bold">{sch.title}</span>
                <span className="font-mono text-[#00752E]">{sch.qualityScore}/100</span>
                <span className="text-[#0284C7]">{c.loadSavedBtn}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Manual Adjust / Swap Modal */}
      {editingEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-3xl border border-[#E5E5EA] bg-white p-5 shadow-2xl space-y-3 text-xs">
            <h4 className="text-sm font-bold text-[#1D1D1F]">
              {c.adjustBtn}: {editingEntry.moduleCode} ({editingEntry.className})
            </h4>
            <label className="block space-y-1">
              <span className="font-semibold text-[#6E6E73]">{c.swapWithLabel}</span>
              <select
                value={swapTargetId}
                onChange={(e) => setSwapTargetId(e.target.value)}
                className="w-full rounded-xl border border-[#E5E5EA] px-3 py-1.5"
              >
                <option value="">—</option>
                {(preview?.entries ?? [])
                  .filter((x) => x.id !== editingEntry.id)
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.moduleCode} ({x.className}) · {x.date} {x.timeSlot} · {x.amphiId}
                    </option>
                  ))}
              </select>
            </label>

            {!swapTargetId && (
              <>
                <label className="block space-y-1">
                  <span className="font-semibold text-[#6E6E73]">Date</span>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E5EA] px-3 py-1.5 font-mono"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-[#6E6E73]">{c.timeSlotsLabel}</span>
                  <select
                    value={editSlot}
                    onChange={(e) => setEditSlot(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E5EA] px-3 py-1.5 font-mono"
                  >
                    {timeSlots.map((sl) => (
                      <option key={sl} value={sl}>
                        {sl}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="font-semibold text-[#6E6E73]">{c.amphitheatresLabel}</span>
                  <select
                    value={editAmphiId}
                    onChange={(e) => setEditAmphiId(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E5EA] px-3 py-1.5 font-mono"
                  >
                    {amphitheatres.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.id} ({a.capacity} {c.seatsLabel})
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingEntry(null)}
                className="rounded-full bg-[#F5F5F7] px-4 py-1.5 font-semibold text-[#6E6E73] cursor-pointer"
              >
                {c.cancelBtn}
              </button>
              <button
                type="button"
                onClick={() => void handleApplyManualAdjust()}
                className="rounded-full bg-[#00752E] px-4 py-1.5 font-semibold text-white cursor-pointer"
              >
                {c.applyAdjustBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
