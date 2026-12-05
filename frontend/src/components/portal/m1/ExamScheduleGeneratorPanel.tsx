'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowLeftRight,
  BookOpen,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Dice5,
  GraduationCap,
  GripVertical,
  History,
  LayoutGrid,
  List,
  Loader2,
  Lock,
  Minus,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { ApiError, apiRequest } from '@/lib/api';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { Lang } from '@/i18n/dictionaries';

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
    emdTitle: string;
    myExams: string;
    noPublished: string;
    generate: string;
    save: string;
    settings: string;
    saved: string;
    generalTab: string;
    roomsTab: string;
    profsTab: string;
    includeSat: string;
    keepContiguous: string;
    maxPerDay: string;
    blockRest: string;
    timeSlots: string;
    newSlotPlaceholder: string;
    probabilistic: string;
    classes: string;
    amphitheatres: string;
    defaultAmphi: string;
    seats: string;
    students: string;
    fridayClosed: string;
    fridayShort: string;
    all: string;
    grid: string;
    list: string;
    adjustTitle: string;
    quickSwap: string;
    manualMove: string;
    apply: string;
    cancel: string;
    savedSuccess: string;
    validSwapMsg: string;
    diagnosticsTitle: string;
    emptyScheduleHint: string;
    patterns: Record<ExamSpacingPattern, string>;
  }
> = {
  ar: {
    emdTitle: 'جدول الامتحانات (EMD)',
    myExams: 'امتحاناتي',
    noPublished: 'لا توجد رزنامة منشورة بعد',
    generate: 'توليد',
    save: 'حفظ',
    settings: 'الإعدادات',
    saved: 'المحفوظة',
    generalTab: 'عام',
    roomsTab: 'الأفواج والقاعات',
    profsTab: 'الأساتذة',
    includeSat: 'إدراج السبت',
    keepContiguous: 'ترابط الكتل',
    maxPerDay: 'امتحانات / يوم',
    blockRest: 'أيام الراحة',
    timeSlots: 'الفترات الزمنية',
    newSlotPlaceholder: '15:30-17:00',
    probabilistic: 'موزون ذكي',
    classes: 'الأفواج',
    amphitheatres: 'المدرجات',
    defaultAmphi: 'المدرج',
    seats: 'مقعد',
    students: 'طالب',
    fridayClosed: 'الجمعة مغلق',
    fridayShort: 'مغلق',
    all: 'الكل',
    grid: 'شبكة',
    list: 'قائمة',
    adjustTitle: 'تعديل / تبديل',
    quickSwap: 'تبديل سريع مع',
    manualMove: 'نقل يدوي',
    apply: 'تطبيق',
    cancel: 'إلغاء',
    savedSuccess: 'تم حفظ الرزنامة بنجاح',
    validSwapMsg: 'تم التحديث بدون تعارض',
    diagnosticsTitle: 'تعارضات تمنع الجدولة',
    emptyScheduleHint: 'اضغط «توليد» لإنشاء جدول الامتحانات',
    patterns: {
      DAY_BY_DAY: 'يوم بيوم',
      EVERY_TWO_DAYS: 'يوم بعد يوم',
      EVERY_THREE_DAYS: 'كل 3 أيام',
      TWO_DAY_BLOCKS: 'كتل يومين',
      THREE_DAY_BLOCKS: 'كتل 3 أيام',
    },
  },
  fr: {
    emdTitle: 'Examens (EMD)',
    myExams: 'Mes examens',
    noPublished: 'Aucun planning publié',
    generate: 'Générer',
    save: 'Enregistrer',
    settings: 'Réglages',
    saved: 'Historique',
    generalTab: 'Général',
    roomsTab: 'Classes & Amphis',
    profsTab: 'Enseignants',
    includeSat: 'Inclure samedi',
    keepContiguous: 'Blocs contigus',
    maxPerDay: 'Max / jour',
    blockRest: 'Jours repos',
    timeSlots: 'Créneaux',
    newSlotPlaceholder: '15:30-17:00',
    probabilistic: 'Pondéré',
    classes: 'Classes',
    amphitheatres: 'Amphis',
    defaultAmphi: 'Amphi',
    seats: 'places',
    students: 'étud.',
    fridayClosed: 'Vendredi fermé',
    fridayShort: 'Fermé',
    all: 'Tous',
    grid: 'Grille',
    list: 'Liste',
    adjustTitle: 'Modifier / Échanger',
    quickSwap: 'Échange rapide',
    manualMove: 'Déplacement manuel',
    apply: 'Appliquer',
    cancel: 'Annuler',
    savedSuccess: 'Planning enregistré',
    validSwapMsg: 'Mis à jour sans conflit',
    diagnosticsTitle: 'Contraintes bloquantes',
    emptyScheduleHint: 'Appuyez sur « Générer » pour créer le planning',
    patterns: {
      DAY_BY_DAY: 'Jour / jour',
      EVERY_TWO_DAYS: '1 jour / 2',
      EVERY_THREE_DAYS: '1 jour / 3',
      TWO_DAY_BLOCKS: 'Blocs 2j',
      THREE_DAY_BLOCKS: 'Blocs 3j',
    },
  },
  en: {
    emdTitle: 'Exams (EMD)',
    myExams: 'My Exams',
    noPublished: 'No exam schedule published yet',
    generate: 'Generate',
    save: 'Save',
    settings: 'Settings',
    saved: 'Saved',
    generalTab: 'General',
    roomsTab: 'Classes & Rooms',
    profsTab: 'Professors',
    includeSat: 'Include Saturday',
    keepContiguous: 'Contiguous blocks',
    maxPerDay: 'Max / day',
    blockRest: 'Rest days',
    timeSlots: 'Time Slots',
    newSlotPlaceholder: '15:30-17:00',
    probabilistic: 'Weighted',
    classes: 'Classes',
    amphitheatres: 'Rooms',
    defaultAmphi: 'Default Room',
    seats: 'seats',
    students: 'students',
    fridayClosed: 'Friday Closed',
    fridayShort: 'Closed',
    all: 'All',
    grid: 'Grid',
    list: 'List',
    adjustTitle: 'Adjust / Swap',
    quickSwap: 'Quick Swap',
    manualMove: 'Manual Move',
    apply: 'Apply',
    cancel: 'Cancel',
    savedSuccess: 'Schedule saved',
    validSwapMsg: 'Updated conflict-free',
    diagnosticsTitle: 'Blocking Constraints',
    emptyScheduleHint: 'Tap Generate to build the exam schedule',
    patterns: {
      DAY_BY_DAY: 'Daily',
      EVERY_TWO_DAYS: 'Every 2 days',
      EVERY_THREE_DAYS: 'Every 3 days',
      TWO_DAY_BLOCKS: '2-day blocks',
      THREE_DAY_BLOCKS: '3-day blocks',
    },
  },
};

function localizeDayName(rawDay: string | undefined, lang: Lang): string {
  if (!rawDay) return '';
  const key = rawDay.trim().toUpperCase();
  const map: Record<string, Record<Lang, string>> = {
    DIMANCHE: { ar: 'الأحد', fr: 'Dimanche', en: 'Sunday' },
    LUNDI: { ar: 'الإثنين', fr: 'Lundi', en: 'Monday' },
    MARDI: { ar: 'الثلاثاء', fr: 'Mardi', en: 'Tuesday' },
    MERCREDI: { ar: 'الأربعاء', fr: 'Mercredi', en: 'Wednesday' },
    JEUDI: { ar: 'الخميس', fr: 'Jeudi', en: 'Thursday' },
    VENDREDI: { ar: 'الجمعة', fr: 'Vendredi', en: 'Friday' },
    SAMEDI: { ar: 'السبت', fr: 'Samedi', en: 'Saturday' },
  };
  return map[key]?.[lang] ?? rawDay;
}

function localizeExamMessage(raw: string, lang: Lang): string {
  if (!raw) return raw;
  if (raw.includes(' | ')) {
    return raw
      .split(' | ')
      .map((part) => localizeExamMessage(part.trim(), lang))
      .join(' · ');
  }
  if (lang === 'en') return raw;

  let m: RegExpMatchArray | null;

  // 1. Class conflict
  m = raw.match(/^Class conflict for (.+?) on (\S+) (\S+) between (\S+) and (\S+)\.?$/);
  if (m) {
    return lang === 'ar'
      ? `تعارض فوج لـ ${m[1]} يوم ${m[2]} (${m[3]}) بين ${m[4]} و ${m[5]}.`
      : `Conflit de cohorte pour ${m[1]} le ${m[2]} (${m[3]}) entre ${m[4]} et ${m[5]}.`;
  }

  // 2. Daily exam cap exceeded
  m = raw.match(/^Daily exam cap exceeded for (.+?) on (\S+) \((\d+) > max (\d+)\)\.?$/);
  if (m) {
    return lang === 'ar'
      ? `تم تجاوز الحد اليومي للامتحانات للفوج ${m[1]} يوم ${m[2]} (${m[3]} > الحد الأقصى ${m[4]}).`
      : `Plafond quotidien d’examens dépassé pour ${m[1]} le ${m[2]} (${m[3]} > max ${m[4]}).`;
  }

  // 3. Professor conflict
  m = raw.match(/^Professor conflict for (.+?) on (\S+) (\S+) between (\S+) and (\S+)\.?$/);
  if (m) {
    return lang === 'ar'
      ? `تعارض أستاذ: ${m[1]} لديه امتحانان يوم ${m[2]} (${m[3]}) بين ${m[4]} و ${m[5]}.`
      : `Conflit d’enseignant pour ${m[1]} le ${m[2]} (${m[3]}) entre ${m[4]} et ${m[5]}.`;
  }

  // 4. Amphitheatre conflict
  m = raw.match(/^Amphitheatre conflict in (.+?) on (\S+) (\S+) between (\S+) and (\S+)\.?$/);
  if (m) {
    return lang === 'ar'
      ? `تعارض مدرج في ${m[1]} يوم ${m[2]} (${m[3]}) بين ${m[4]} و ${m[5]}.`
      : `Conflit d’amphithéâtre dans ${m[1]} le ${m[2]} (${m[3]}) entre ${m[4]} et ${m[5]}.`;
  }

  // 5. Friday rule violated
  m = raw.match(/^Friday rule violated: exam (\S+) cannot be scheduled on Friday \((\S+)\)\.?$/);
  if (m) {
    return lang === 'ar'
      ? `مخالفة عطلة الجمعة: لا يمكن برمجة امتحان ${m[1]} يوم الجمعة (${m[2]}).`
      : `Règle du vendredi : l’examen ${m[1]} ne peut pas être programmé le vendredi (${m[2]}).`;
  }

  // 6. Professor unavailable
  m = raw.match(/^Professor (.+?) is unavailable on (\S+) \((\S+)\)\.?$/);
  if (m) {
    return lang === 'ar'
      ? `الأستاذ ${m[1]} غير متاح يوم ${m[2]} (${m[3]}).`
      : `L’enseignant ${m[1]} est indisponible le ${m[2]} (${m[3]}).`;
  }

  // 7. Amphitheatre unavailable
  m = raw.match(/^Amphitheatre (.+?) is unavailable on (\S+) \((\S+)\)\.?$/);
  if (m) {
    return lang === 'ar'
      ? `المدرج ${m[1]} غير متاح يوم ${m[2]} (${m[3]}).`
      : `L’amphithéâtre ${m[1]} est indisponible le ${m[2]} (${m[3]}).`;
  }

  // 8. Capacity exceeded
  m = raw.match(/^Capacity exceeded: (.+?) \((\d+) seats\) < (.+?) \((\d+) students\) for (\S+)\.?$/);
  if (m) {
    return lang === 'ar'
      ? `تجاوز السعة: ${m[1]} (${m[2]} مقعد) أصغر من ${m[3]} (${m[4]} طالب) للمقياس ${m[5]}.`
      : `Capacité dépassée : ${m[1]} (${m[2]} places) < ${m[3]} (${m[4]} étudiants) pour ${m[5]}.`;
  }

  // 9. Diagnostics & solver errors
  if (/^Unable to schedule all exams due to impossible constraints/i.test(raw) ||
      /^No conflict-free exam schedule found within constraint space/i.test(raw) ||
      /^Unable to produce a valid exam schedule/i.test(raw)) {
    return lang === 'ar'
      ? 'تعذر توليد جدول امتحانات خالٍ من التعارضات ضمن القيود المحددة.'
      : 'Impossible de générer un planning d’examens sans conflit avec les contraintes actuelles.';
  }
  if (/^Schedule contains conflicts and cannot be saved/i.test(raw)) {
    return lang === 'ar'
      ? 'الجدول يحتوي على تعارضات ولا يمكن حفظه.'
      : 'Le planning contient des conflits et ne peut pas être enregistré.';
  }
  if (/^Exam schedule entries cannot be empty/i.test(raw)) {
    return lang === 'ar'
      ? 'لا يمكن حفظ جدول امتحانات فارغ.'
      : 'Le planning des examens ne peut pas être vide.';
  }
  if (/^Failed to load exam context$/i.test(raw)) {
    return lang === 'ar' ? 'تعذر تحميل بيانات الامتحانات.' : 'Échec du chargement des données d’examens.';
  }
  if (/^Failed to generate exam schedule$/i.test(raw)) {
    return lang === 'ar' ? 'تعذر توليد جدول الامتحانات.' : 'Échec de la génération du planning.';
  }
  if (/^Save failed$/i.test(raw)) {
    return lang === 'ar' ? 'تعذر حفظ الرزنامة.' : 'Échec de l’enregistrement.';
  }
  if (/^Conflict detected$/i.test(raw)) {
    return lang === 'ar' ? 'تم اكتشاف تعارض في الجدول.' : 'Conflit détecté dans le planning.';
  }

  // Diagnostic reasons
  m = raw.match(/^Class (.+?) has (\d+) exams but only (\d+) slot-day capacity \((\d+) days × max (\d+)\/day\)\.?$/);
  if (m) {
    return lang === 'ar'
      ? `الفوج ${m[1]} لديه ${m[2]} امتحانات مقابل سعة ${m[3]} فقط (${m[4]} أيام × ${m[5]}/يوم).`
      : `La cohorte ${m[1]} a ${m[2]} examens pour seulement ${m[3]} créneaux (${m[4]} j × ${m[5]}/j).`;
  }
  m = raw.match(/^No amphitheatre has sufficient capacity \(>= (\d+) students\) for class (.+?) \(largest room: (\d+) seats\)\.?$/);
  if (m) {
    return lang === 'ar'
      ? `لا يوجد مدرج بسعة كافية (>= ${m[1]} طالب) للفوج ${m[2]} (أكبر مدرج: ${m[3]} مقعد).`
      : `Aucun amphithéâtre n’a une capacité suffisante (>= ${m[1]} étudiants) pour ${m[2]} (max : ${m[3]} places).`;
  }
  m = raw.match(/^Required amphitheatre (.+?) has capacity (\d+) < (\d+) students for class (.+?)\.?$/);
  if (m) {
    return lang === 'ar'
      ? `المدرج المطلوب ${m[1]} سعته ${m[2]} أصغر من عدد طلبة ${m[4]} (${m[3]}).`
      : `L’amphithéâtre requis ${m[1]} (${m[2]} places) est insuffisant pour ${m[4]} (${m[3]} étudiants).`;
  }
  m = raw.match(/^No valid non-Friday exam dates available for class (.+?)\.?$/);
  if (m) {
    return lang === 'ar'
      ? `لا توجد تواريخ امتحان صالحة (غير الجمعة) للفوج ${m[1]}.`
      : `Aucune date d’examen valide (hors vendredi) disponible pour ${m[1]}.`;
  }
  m = raw.match(/^Professor (.+?) or compatible amphitheatres are unavailable across all candidate exam dates for (.+?)\.?$/);
  if (m) {
    return lang === 'ar'
      ? `الأستاذ ${m[1]} أو المدرجات المناسبة غير متاحين في جميع التواريخ المقترحة لـ ${m[2]}.`
      : `L’enseignant ${m[1]} ou les amphis compatibles sont indisponibles sur toutes les dates pour ${m[2]}.`;
  }
  m = raw.match(/^Professor (.+?) is assigned (\d+) exams across only (\d+) available \(date, timeSlot\) combinations\.?$/);
  if (m) {
    return lang === 'ar'
      ? `الأستاذ ${m[1]} مسند له ${m[2]} امتحانات مقابل ${m[3]} فترات متاحة فقط.`
      : `L’enseignant ${m[1]} a ${m[2]} examens pour seulement ${m[3]} créneaux disponibles.`;
  }
  m = raw.match(/^Combinatorial bottleneck: (\d+) exams cannot be packed into the available \((\d+) amphitheatre\(s\) × (\d+) slot\(s\)\/day\) non-overlapping capacity without conflict\.?$/);
  if (m) {
    return lang === 'ar'
      ? `ضغط السعة: ${m[1]} امتحان لا يمكن توزيعها على (${m[2]} مدرجات × ${m[3]} فترات/يوم) دون تعارض.`
      : `Saturation combinatoire : ${m[1]} examens impossibles à répartir sur (${m[2]} amphis × ${m[3]} créneaux/j) sans conflit.`;
  }
  m = raw.match(/^No valid \(date, timeSlot, amphitheatre\) placement exists for module (\S+)\.?$/);
  if (m) {
    return lang === 'ar'
      ? `لا يوجد أي موضع صالح للمقياس ${m[1]}.`
      : `Aucun placement valide disponible pour le module ${m[1]}.`;
  }

  return raw;
}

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

  const [ctx, setCtx] = useState<ExamContextResponse | null>(null);
  const [loading, setLoading] = useState(true);

  // Clean Apple Sheet Modals
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'general' | 'rooms' | 'profs'>('general');
  const [savedOpen, setSavedOpen] = useState(false);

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

  // Preview & feedback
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

  // Layout & Drag State
  const [displayMode, setDisplayMode] = useState<'grid' | 'cards'>('grid');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropCellKey, setDropCellKey] = useState<string | null>(null);
  const [dropCardId, setDropCardId] = useState<string | null>(null);

  // Manual adjust / swap modal
  const [editingEntry, setEditingEntry] = useState<ExamScheduleEntry | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editSlot, setEditSlot] = useState('');
  const [editAmphiId, setEditAmphiId] = useState('');

  useEffect(() => {
    if (!banner || banner.variant !== 'success') return;
    const t = window.setTimeout(() => setBanner(null), 3000);
    return () => window.clearTimeout(t);
  }, [banner]);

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
          title: `EMD ${startDate}`,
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
      setBanner({ variant: 'error', message: `${targetDate} — ${c.fridayClosed}` });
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

  const timelineDays = useMemo(() => {
    const entries = filteredEntries;
    if (entries.length === 0) return [];
    const sortedDates = Array.from(
      new Set(entries.map((e) => e.date).filter((date) => !isFridayIso(date)))
    ).sort();

    return sortedDates.map((date) => ({
      date,
      isFriday: false,
      items: entries.filter((e) => e.date === date),
    }));
  }, [filteredEntries]);

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-3xl border border-[#E5E5EA] bg-white p-14">
        <Loader2 className="h-6 w-6 animate-spin text-[#00752E]" />
      </div>
    );
  }

  return (
    <div className="space-y-4 print:space-y-0">
      {/* Apple Toast */}
      <AnimatePresence>
        {banner && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.96 }}
            className={`sticky top-3 z-40 flex items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 text-xs font-semibold shadow-sm backdrop-blur-md print:hidden ${
              banner.variant === 'error'
                ? 'border-[#DC220B]/25 bg-[#FDECEB]/95 text-[#AC1300]'
                : 'border-[#00752E]/20 bg-[#EAF6EE]/95 text-[#005C24]'
            }`}
          >
            <div className="flex items-center gap-2">
              {banner.variant === 'error' ? (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              )}
              <span>{localizeExamMessage(banner.message, lang)}</span>
            </div>
            <button type="button" onClick={() => setBanner(null)} className="opacity-70 hover:opacity-100">
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Apple Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-3xl border border-[#E5E5EA] bg-white p-3 sm:px-4 print:hidden">
        {readOnly ? (
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-[#00752E]" />
            <span className="text-sm font-bold text-[#1D1D1F]">{c.emdTitle}</span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {/* Start Date Pill */}
            <label className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1.5 text-xs font-semibold text-[#1D1D1F]">
              <Calendar className="h-3.5 w-3.5 text-[#00752E]" />
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="bg-transparent font-mono text-xs outline-none"
              />
            </label>

            {/* Spacing Pattern Pill */}
            <select
              value={schedulingMode}
              onChange={(e) => setSchedulingMode(e.target.value as ExamSchedulingMode)}
              className="rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] outline-none transition hover:border-[#00752E]/40"
            >
              {PATTERNS.map((p) => (
                <option key={p} value={p}>
                  {c.patterns[p]}
                </option>
              ))}
              <option value="PROBABILISTIC">{c.probabilistic}</option>
            </select>

            {/* Settings Sheet Trigger */}
            <motion.button
              whileTap={{ scale: 0.94 }}
              type="button"
              onClick={() => setSettingsOpen(true)}
              title={c.settings}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] transition hover:bg-[#EAF6EE] hover:text-[#00752E]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>{c.settings}</span>
            </motion.button>

            {/* Saved Schedules Trigger */}
            {savedSchedules.length > 0 && (
              <motion.button
                whileTap={{ scale: 0.94 }}
                type="button"
                onClick={() => setSavedOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                  savedOpen
                    ? 'border-[#00752E] bg-[#EAF6EE] text-[#00752E]'
                    : 'border-[#E5E5EA] bg-[#F5F5F7] text-[#1D1D1F] hover:bg-white'
                }`}
              >
                <History className="h-3.5 w-3.5" />
                <span className="font-mono">{savedSchedules.length}</span>
              </motion.button>
            )}
          </div>
        )}

        {/* Right Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {readOnly && isTeacher && (
            <button
              type="button"
              onClick={() => setOnlyMyExams((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                onlyMyExams
                  ? 'bg-[#00752E] text-white'
                  : 'border border-[#E5E5EA] bg-[#F5F5F7] text-[#1D1D1F]'
              }`}
            >
              <UserCheck className="h-3.5 w-3.5" />
              <span>{c.myExams}</span>
            </button>
          )}

          {/* Grid / List Segmented Pill */}
          {preview?.ok && (
            <div className="relative inline-flex rounded-full bg-[#F5F5F7] p-0.5">
              {(
                [
                  { id: 'grid', label: c.grid, Icon: LayoutGrid },
                  { id: 'cards', label: c.list, Icon: List },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = displayMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setDisplayMode(id)}
                    className={`relative z-10 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                      active ? 'text-[#1D1D1F]' : 'text-[#6E6E73]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="exam-view-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 -z-10 rounded-full bg-white shadow-2xs"
                      />
                    )}
                    <Icon className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">{label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {!readOnly && (
            <>
              <motion.button
                whileTap={{ scale: 0.94 }}
                type="button"
                disabled={generating}
                onClick={() => void runGenerate()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#00752E] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#005C24] disabled:opacity-50"
              >
                {generating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>{c.generate}</span>
              </motion.button>

              <motion.button
                whileTap={{ scale: 0.92 }}
                type="button"
                disabled={generating}
                onClick={() => {
                  const altSeed = (seed + Math.floor(Math.random() * 9000) + 17) >>> 0;
                  setSeed(altSeed);
                  void runGenerate(altSeed);
                }}
                aria-label="Shuffle"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E5E5EA] bg-[#F5F5F7] text-[#1D1D1F] transition hover:bg-white disabled:opacity-50"
              >
                <Dice5 className="h-3.5 w-3.5" />
              </motion.button>

              {preview?.ok && (preview.entries?.length ?? 0) > 0 && (
                <motion.button
                  whileTap={{ scale: 0.94 }}
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#0284C7] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#0369A1] disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  <span>{c.save}</span>
                </motion.button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Saved Schedules Strip (collapsible) */}
      <AnimatePresence>
        {savedOpen && savedSchedules.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden print:hidden"
          >
            <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#E5E5EA] bg-white p-3">
              {savedSchedules.map((sch) => (
                <button
                  key={sch.id}
                  type="button"
                  onClick={() => {
                    setPreview({
                      ok: true,
                      seed: sch.seed,
                      qualityScore: sch.qualityScore,
                      schedulingMode: sch.schedulingMode,
                      entries: sch.entries,
                    });
                    setSavedOpen(false);
                  }}
                  className="inline-flex items-center gap-2 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1 text-xs font-semibold text-[#1D1D1F] transition hover:border-[#00752E] hover:bg-[#EAF6EE]"
                >
                  <span>{sch.title}</span>
                  <span className="font-mono text-[10px] font-bold text-[#00752E]">
                    {sch.qualityScore}%
                  </span>
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Diagnostics */}
      {diagnostics.length > 0 && (
        <div className="space-y-1.5 rounded-3xl border border-[#DC220B]/25 bg-[#FDECEB] p-4 print:hidden">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#AC1300]">
            <AlertTriangle className="h-4 w-4" />
            <span>{c.diagnosticsTitle}</span>
          </div>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {diagnostics.map((d, i) => (
              <div key={`${d.moduleId}-${i}`} className="rounded-xl bg-white px-3 py-2 text-xs">
                <span className="font-mono font-bold text-[#DC220B]">{d.moduleCode}</span>{' '}
                <span className="text-[#6E6E73]">({d.className})</span> ·{' '}
                {localizeExamMessage(d.reason, lang)}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Empty State */}
      {!preview?.ok && (
        <div className="flex flex-col items-center justify-center gap-2 rounded-3xl border border-[#E5E5EA] bg-white p-12 text-center">
          <Calendar className="h-8 w-8 text-[#00752E]/50" />
          <p className="text-xs font-semibold text-[#6E6E73]">
            {readOnly ? c.noPublished : c.emptyScheduleHint}
          </p>
        </div>
      )}

      {/* Main Timetable Workspace */}
      {preview?.ok && (
        <section className="space-y-3 rounded-3xl border border-[#E5E5EA] bg-white p-4 print:space-y-0 print:rounded-none print:border-none print:p-0">
          {/* Minimal Status + Filters Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF6EE] px-2.5 py-1 font-mono text-[11px] font-bold text-[#00752E]">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>0</span>
              </span>
              {typeof preview.qualityScore === 'number' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E0F2FE] px-2.5 py-1 font-mono text-[11px] font-bold text-[#0369A1]">
                  <Sparkles className="h-3 w-3" />
                  <span>{preview.qualityScore}%</span>
                </span>
              )}
              {preview.metrics && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F7] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#6E6E73]">
                  <Building2 className="h-3 w-3" />
                  <span>
                    {preview.metrics.defaultAmphiMatches}/{preview.metrics.totalExams}
                  </span>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <select
                value={filterClassId}
                onChange={(e) => setFilterClassId(e.target.value)}
                className="rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-2.5 py-1 text-xs font-semibold outline-none"
              >
                <option value="ALL">
                  {c.classes}: {c.all}
                </option>
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                  </option>
                ))}
              </select>

              <select
                value={filterProfId}
                onChange={(e) => setFilterProfId(e.target.value)}
                className="rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-2.5 py-1 text-xs font-semibold outline-none"
              >
                <option value="ALL">
                  {c.profsTab}: {c.all}
                </option>
                {professors.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              <select
                value={filterAmphiId}
                onChange={(e) => setFilterAmphiId(e.target.value)}
                className="rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-2.5 py-1 text-xs font-semibold outline-none"
              >
                <option value="ALL">
                  {c.amphitheatres}: {c.all}
                </option>
                {amphitheatres.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.id}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Swipeable Timetable View (Grid <-> List) */}
          <motion.div
            key={displayMode}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16 }}
            onPanEnd={(_e, info) => {
              if (Math.abs(info.offset.x) > 90 && Math.abs(info.offset.y) < 40) {
                setDisplayMode((prev) => (prev === 'grid' ? 'cards' : 'grid'));
              }
            }}
          >
            {displayMode === 'cards' && (
              <div className="space-y-2.5 print:hidden">
                {timelineDays.map((day) =>
                  day.isFriday ? (
                    <div
                      key={day.date}
                      className="flex items-center gap-2 rounded-2xl bg-[#FDECEB]/60 px-4 py-2 text-xs font-semibold text-[#AC1300]"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      <span className="font-mono">{day.date}</span>
                      <span>· {c.fridayClosed}</span>
                    </div>
                  ) : (
                    <div
                      key={day.date}
                      className="space-y-2 rounded-2xl bg-[#F5F5F7]/70 p-3"
                    >
                      <div className="flex items-center justify-between text-xs font-bold text-[#1D1D1F]">
                        <span className="font-mono">
                          {day.date} · {localizeDayName(day.items[0]?.jourSemaine, lang)}
                        </span>
                        <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[10px] text-[#6E6E73]">
                          {day.items.length}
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
                            onClick={() => {
                              if (readOnly) return;
                              setEditingEntry(item);
                              setEditDate(item.date);
                              setEditSlot(item.timeSlot);
                              setEditAmphiId(item.amphiId);
                            }}
                            className={`flex items-center justify-between gap-2 rounded-2xl border border-[#E5E5EA] bg-white p-3 text-xs transition ${
                              !readOnly ? 'cursor-pointer hover:border-[#00752E]/40' : ''
                            } ${
                              dropCardId === item.id ? 'border-[#0284C7] ring-2 ring-[#0284C7]/40' : ''
                            }`}
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-1.5">
                                <span className="rounded-full bg-[#EAF6EE] px-2 py-0.5 font-mono text-[10px] font-bold text-[#00752E]">
                                  {item.timeSlot}
                                </span>
                                <span className="font-mono text-[10px] font-bold text-[#0284C7]">
                                  {item.amphiId}
                                </span>
                              </div>
                              <div className="truncate font-bold text-[#1D1D1F]">
                                {item.moduleName}
                              </div>
                              <div className="truncate text-[11px] text-[#6E6E73]">
                                {item.className}
                              </div>
                            </div>
                            {!readOnly && (
                              <ArrowLeftRight className="h-3.5 w-3.5 shrink-0 text-[#8E8E93]" />
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                )}
              </div>
            )}

            <div
              className={`${
                displayMode === 'grid' ? 'block' : 'hidden print:block'
              } overflow-x-auto rounded-2xl border border-[#E5E5EA] print:overflow-visible print:rounded-lg print:border-[#D1D5DB]`}
            >
              <table className="w-full min-w-[720px] border-collapse text-xs print:min-w-0 print:table-auto print:text-[9px]">
                <thead>
                  <tr className="border-b border-[#E5E5EA] bg-[#F5F5F7] print:border-[#D1D5DB]">
                    <th className="sticky start-0 z-10 w-24 border-e border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2.5 text-start font-mono text-[11px] font-bold text-[#6E6E73] print:static print:w-auto print:whitespace-nowrap print:border-[#D1D5DB] print:px-1.5 print:py-1 print:text-[9px]">
                      <Clock className="h-3.5 w-3.5 print:h-3 print:w-3" />
                    </th>
                    {timelineDays.map((day) => (
                      <th
                        key={day.date}
                        className={`min-w-[155px] border-e border-[#E5E5EA] px-3 py-2 text-start last:border-e-0 print:min-w-0 print:border-[#D1D5DB] print:px-1 print:py-1 print:text-center ${
                          day.isFriday ? 'bg-[#FDECEB]/60 text-[#AC1300]' : 'text-[#1D1D1F]'
                        }`}
                      >
                        <div className="font-mono text-[11px] font-bold print:text-[8.5px]">
                          {day.date.slice(5)}
                        </div>
                        <div className="text-[10px] font-medium opacity-75 print:text-[7.5px]">
                          {day.isFriday
                            ? c.fridayClosed
                            : localizeDayName(day.items[0]?.jourSemaine, lang)}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F0F5] print:divide-[#D1D5DB]">
                  {gridTimeSlots.map((slot) => (
                    <tr key={slot} className="align-top print:break-inside-avoid">
                      <td className="sticky start-0 z-10 border-e border-[#E5E5EA] bg-[#FBFBFD] px-3 py-3 align-top font-mono text-[11px] font-bold text-[#1D1D1F] print:static print:whitespace-nowrap print:border-[#D1D5DB] print:px-1.5 print:py-1 print:text-[9px]">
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
                                    message: `${day.date} — ${c.fridayClosed}`,
                                  });
                                }
                              }}
                              className="border-e border-[#E5E5EA] bg-[#FDECEB]/25 px-2 py-3 text-center align-middle last:border-e-0 print:border-[#D1D5DB] print:px-1 print:py-1"
                            >
                              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-[#AC1300] print:text-[7.5px]">
                                <Lock className="h-3 w-3 print:h-2.5 print:w-2.5" />
                                <span>{c.fridayShort}</span>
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
                            className={`border-e border-[#E5E5EA] p-2 align-top last:border-e-0 transition-colors print:border-[#D1D5DB] print:p-0.5 ${
                              isCellDropTarget ? 'bg-[#EAF6EE] ring-2 ring-inset ring-[#00752E]/50' : ''
                            }`}
                          >
                            <div className="min-h-[54px] space-y-1.5 print:min-h-[38px] print:space-y-0.5">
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
                                    }}
                                    className={`rounded-2xl border p-2 transition-all print:overflow-hidden print:rounded-md print:border-[#D1D5DB] print:bg-[#FBFBFD] print:px-1.5 print:py-[3px] print:shadow-none ${
                                      readOnly
                                        ? 'border-[#E5E5EA] bg-[#FBFBFD]'
                                        : 'cursor-grab border-[#E5E5EA] bg-[#FBFBFD] hover:border-[#00752E]/40 hover:bg-[#EAF6EE]/50 active:cursor-grabbing'
                                    } ${
                                      isDragging
                                        ? 'scale-[0.97] opacity-40'
                                        : isSwapTarget
                                          ? 'border-[#0284C7] bg-[#EFF6FF] ring-2 ring-[#0284C7]/50'
                                          : ''
                                    }`}
                                  >
                                    <div className="print:hidden">
                                      <div className="flex items-center justify-between gap-1">
                                        {!readOnly ? (
                                          <GripVertical className="h-3 w-3 shrink-0 text-[#6E6E73] opacity-40" />
                                        ) : (
                                          <span />
                                        )}
                                        <span className="rounded-full bg-white px-1.5 py-0.2 font-mono text-[9px] font-bold text-[#0284C7]">
                                          {item.amphiId}
                                        </span>
                                      </div>
                                      <div className="mt-0.5 truncate text-[11px] font-bold text-[#1D1D1F]">
                                        {item.moduleName}
                                      </div>
                                      <div className="mt-0.5 flex items-center justify-between gap-1 text-[10px] text-[#6E6E73]">
                                        <span className="truncate">{item.className}</span>
                                      </div>
                                    </div>

                                    <div className="hidden min-w-0 flex-col gap-[1px] text-[7.5px] leading-[1.2] print:flex">
                                      <div className="flex items-center justify-end gap-1">
                                        <span className="shrink-0 font-mono text-[7px] font-bold text-[#0284C7]">
                                          {item.amphiId}
                                        </span>
                                      </div>
                                      <div className="whitespace-normal break-words font-bold text-[#1D1D1F]">
                                        {item.moduleName}
                                      </div>
                                      <div className="whitespace-normal break-words text-[7px] text-[#52525B]">
                                        {item.className}
                                      </div>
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
          </motion.div>
        </section>
      )}

      {/* Apple Settings Sheet Modal */}
      <AnimatePresence>
        {settingsOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/25 p-3 backdrop-blur-xs sm:items-center print:hidden"
            onClick={() => setSettingsOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.98 }}
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#E5E5EA] bg-white shadow-2xl"
            >
              {/* Sheet Header + Segmented Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E5EA] p-4">
                <div className="relative inline-flex rounded-full bg-[#F5F5F7] p-0.5">
                  {(
                    [
                      { id: 'general', label: c.generalTab, Icon: SlidersHorizontal },
                      { id: 'rooms', label: c.roomsTab, Icon: Building2 },
                      { id: 'profs', label: c.profsTab, Icon: Users },
                    ] as const
                  ).map(({ id, label, Icon }) => {
                    const active = settingsTab === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setSettingsTab(id)}
                        className={`relative z-10 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                          active ? 'text-[#1D1D1F]' : 'text-[#6E6E73]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="exam-settings-pill"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="absolute inset-0 -z-10 rounded-full bg-white shadow-2xs"
                          />
                        )}
                        <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#00752E]' : ''}`} />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="rounded-full bg-[#F5F5F7] p-1.5 text-[#6E6E73] hover:text-[#1D1D1F]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Sheet Body */}
              <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
                {settingsTab === 'general' && (
                  <>
                    {/* iOS Switches */}
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div className="flex items-center justify-between rounded-2xl bg-[#F5F5F7] px-3.5 py-2.5">
                        <span className="font-semibold text-[#1D1D1F]">{c.includeSat}</span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={includeSaturday}
                          onClick={() => setIncludeSaturday((v) => !v)}
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                            includeSaturday ? 'bg-[#00752E]' : 'bg-[#D1D1D6]'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                              includeSaturday
                                ? 'translate-x-4 rtl:-translate-x-4'
                                : 'translate-x-0.5 rtl:-translate-x-0.5'
                            }`}
                          />
                        </button>
                      </div>

                      <div className="flex items-center justify-between rounded-2xl bg-[#F5F5F7] px-3.5 py-2.5">
                        <span className="font-semibold text-[#1D1D1F]">{c.keepContiguous}</span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={keepBlocksContiguous}
                          onClick={() => setKeepBlocksContiguous((v) => !v)}
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                            keepBlocksContiguous ? 'bg-[#00752E]' : 'bg-[#D1D1D6]'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                              keepBlocksContiguous
                                ? 'translate-x-4 rtl:-translate-x-4'
                                : 'translate-x-0.5 rtl:-translate-x-0.5'
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {/* Apple Steppers */}
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div className="flex items-center justify-between rounded-2xl bg-[#F5F5F7] px-3.5 py-2">
                        <span className="font-semibold text-[#1D1D1F]">{c.maxPerDay}</span>
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setMaxExamsPerClassPerDay((v) => Math.max(1, v - 1))
                            }
                            className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[#1D1D1F] shadow-2xs"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-4 text-center font-mono font-bold text-[#00752E]">
                            {maxExamsPerClassPerDay}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setMaxExamsPerClassPerDay((v) => Math.min(3, v + 1))
                            }
                            className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[#1D1D1F] shadow-2xs"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between rounded-2xl bg-[#F5F5F7] px-3.5 py-2">
                        <span className="font-semibold text-[#1D1D1F]">{c.blockRest}</span>
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setBlockRestDays((v) => Math.max(1, v - 1))}
                            className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[#1D1D1F] shadow-2xs"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-4 text-center font-mono font-bold text-[#00752E]">
                            {blockRestDays}
                          </span>
                          <button
                            type="button"
                            onClick={() => setBlockRestDays((v) => Math.min(4, v + 1))}
                            className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-[#1D1D1F] shadow-2xs"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Time Slots Pills */}
                    <div className="space-y-2 rounded-2xl bg-[#F5F5F7] p-3">
                      <div className="flex items-center gap-1.5 font-bold text-[#1D1D1F]">
                        <Clock className="h-3.5 w-3.5 text-[#00752E]" />
                        <span>{c.timeSlots}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {timeSlots.map((slot, idx) => (
                          <span
                            key={`${slot}-${idx}`}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-white px-2.5 py-1 font-mono font-semibold"
                          >
                            <span>{slot}</span>
                            {timeSlots.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setTimeSlots((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="rounded-full p-0.5 text-[#8E8E93] hover:bg-[#FDECEB] hover:text-[#DC220B]"
                              >
                                <X className="h-3 w-3" />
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
                            className="w-24 rounded-full border border-[#E5E5EA] bg-white px-2.5 py-1 font-mono text-[11px] outline-none focus:border-[#00752E]"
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
                            className="flex h-7 w-7 items-center justify-center rounded-full bg-[#00752E] text-white"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Probabilistic Weights */}
                    {schedulingMode === 'PROBABILISTIC' && (
                      <div className="space-y-2 rounded-2xl bg-[#F0F7FF] p-3">
                        <div className="font-bold text-[#0369A1]">{c.probabilistic}</div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {PATTERNS.map((p) => (
                            <div
                              key={p}
                              className="space-y-1 rounded-xl bg-white p-2.5"
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-semibold text-[#1D1D1F]">
                                  {c.patterns[p]}
                                </span>
                                <span className="font-mono font-bold text-[#00752E]">
                                  {weights[p]}%
                                </span>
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
                  </>
                )}

                {settingsTab === 'rooms' && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {/* Classes */}
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5 font-bold text-[#1D1D1F]">
                        <GraduationCap className="h-3.5 w-3.5 text-[#00752E]" />
                        <span>{c.classes}</span>
                      </div>
                      <div className="space-y-1.5">
                        {classes.map((cls) => (
                          <div
                            key={cls.id}
                            className="space-y-1.5 rounded-2xl bg-[#F5F5F7] p-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-[#1D1D1F]">{cls.name}</span>
                              <div className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5">
                                <input
                                  type="number"
                                  min={1}
                                  value={cls.studentCount}
                                  onChange={(e) =>
                                    setClasses((prev) =>
                                      prev.map((x) =>
                                        x.id === cls.id
                                          ? {
                                              ...x,
                                              studentCount: Math.max(
                                                1,
                                                Number(e.target.value) || 1
                                              ),
                                            }
                                          : x
                                      )
                                    )
                                  }
                                  className="w-10 bg-transparent text-center font-mono font-bold outline-none"
                                />
                                <span className="text-[10px] text-[#6E6E73]">{c.students}</span>
                              </div>
                            </div>
                            <select
                              value={cls.defaultAmphiId ?? ''}
                              onChange={(e) =>
                                setClasses((prev) =>
                                  prev.map((x) =>
                                    x.id === cls.id
                                      ? { ...x, defaultAmphiId: e.target.value || null }
                                      : x
                                  )
                                )
                              }
                              className="w-full rounded-xl border border-[#E5E5EA] bg-white px-2.5 py-1 text-[11px] font-semibold"
                            >
                              <option value="">{c.defaultAmphi}: —</option>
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

                    {/* Amphitheatres */}
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5 font-bold text-[#1D1D1F]">
                        <Building2 className="h-3.5 w-3.5 text-[#00752E]" />
                        <span>{c.amphitheatres}</span>
                      </div>
                      <div className="space-y-1.5">
                        {amphitheatres.map((room) => (
                          <div
                            key={room.id}
                            className="space-y-1.5 rounded-2xl bg-[#F5F5F7] p-2.5"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-mono font-bold text-[#1D1D1F]">{room.id}</span>
                              <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[10px] text-[#6E6E73]">
                                {room.capacity} {c.seats}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1">
                              {(room.unavailableDates ?? []).map((dt) => (
                                <span
                                  key={dt}
                                  className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 font-mono text-[10px]"
                                >
                                  <span>{dt}</span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setAmphitheatres((prev) =>
                                        prev.map((x) =>
                                          x.id === room.id
                                            ? {
                                                ...x,
                                                unavailableDates: (x.unavailableDates ?? []).filter(
                                                  (d) => d !== dt
                                                ),
                                              }
                                            : x
                                        )
                                      )
                                    }
                                    className="text-[#DC220B]"
                                  >
                                    <X className="h-2.5 w-2.5" />
                                  </button>
                                </span>
                              ))}
                              <input
                                type="date"
                                onChange={(e) => {
                                  const dt = e.target.value;
                                  if (!dt) return;
                                  setAmphitheatres((prev) =>
                                    prev.map((x) =>
                                      x.id === room.id && !(x.unavailableDates ?? []).includes(dt)
                                        ? {
                                            ...x,
                                            unavailableDates: [...(x.unavailableDates ?? []), dt],
                                          }
                                        : x
                                    )
                                  );
                                  e.target.value = '';
                                }}
                                className="rounded-full border border-[#E5E5EA] bg-white px-2 py-0.5 font-mono text-[10px]"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {settingsTab === 'profs' && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {professors.map((prof) => (
                      <div key={prof.id} className="space-y-1.5 rounded-2xl bg-[#F5F5F7] p-3">
                        <div className="font-bold text-[#1D1D1F]">{prof.name}</div>
                        <div className="flex flex-wrap items-center gap-1">
                          {(prof.unavailableDates ?? []).map((dt) => (
                            <span
                              key={dt}
                              className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 font-mono text-[10px]"
                            >
                              <span>{dt}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setProfessors((prev) =>
                                    prev.map((x) =>
                                      x.id === prof.id
                                        ? {
                                            ...x,
                                            unavailableDates: (x.unavailableDates ?? []).filter(
                                              (d) => d !== dt
                                            ),
                                          }
                                        : x
                                    )
                                  )
                                }
                                className="text-[#DC220B]"
                              >
                                <X className="h-2.5 w-2.5" />
                              </button>
                            </span>
                          ))}
                          <input
                            type="date"
                            onChange={(e) => {
                              const dt = e.target.value;
                              if (!dt) return;
                              setProfessors((prev) =>
                                prev.map((x) =>
                                  x.id === prof.id && !(x.unavailableDates ?? []).includes(dt)
                                    ? {
                                        ...x,
                                        unavailableDates: [...(x.unavailableDates ?? []), dt],
                                      }
                                    : x
                                )
                              );
                              e.target.value = '';
                            }}
                            className="rounded-full border border-[#E5E5EA] bg-white px-2 py-0.5 font-mono text-[10px]"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Apple Adjust / Quick Swap Modal Sheet */}
      <AnimatePresence>
        {editingEntry && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/25 p-3 backdrop-blur-xs sm:items-center print:hidden"
            onClick={() => setEditingEntry(null)}
          >
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.98 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md space-y-3 rounded-3xl border border-[#E5E5EA] bg-white p-5 text-xs shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-[#1D1D1F]">
                  <BookOpen className="h-4 w-4 text-[#00752E]" />
                  <span>
                    {editingEntry.moduleCode} · {editingEntry.className}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingEntry(null)}
                  className="rounded-full bg-[#F5F5F7] p-1 text-[#6E6E73]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* 1-Tap Quick Swap Chips */}
              <div className="space-y-1.5 rounded-2xl bg-[#F5F5F7] p-3">
                <div className="flex items-center gap-1.5 font-bold text-[#1D1D1F]">
                  <ArrowLeftRight className="h-3.5 w-3.5 text-[#00752E]" />
                  <span>{c.quickSwap}</span>
                </div>
                <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                  {(preview?.entries ?? [])
                    .filter((x) => x.id !== editingEntry.id)
                    .map((x) => (
                      <button
                        key={x.id}
                        type="button"
                        onClick={() => void handleDragSwapExams(editingEntry.id, x.id)}
                        className="inline-flex items-center gap-1 rounded-full border border-[#E5E5EA] bg-white px-2.5 py-1 text-[11px] font-semibold transition hover:border-[#00752E] hover:bg-[#EAF6EE]"
                      >
                        <span className="font-mono text-[#00752E]">{x.moduleCode}</span>
                        <span className="text-[#6E6E73]">{x.date.slice(5)}</span>
                        <span className="font-mono text-[#0284C7]">{x.timeSlot}</span>
                      </button>
                    ))}
                </div>
              </div>

              {/* Manual Move Controls */}
              <div className="space-y-2 rounded-2xl bg-[#F5F5F7] p-3">
                <div className="font-bold text-[#1D1D1F]">{c.manualMove}</div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="rounded-xl border border-[#E5E5EA] bg-white px-2.5 py-1.5 font-mono"
                  />
                  <select
                    value={editSlot}
                    onChange={(e) => setEditSlot(e.target.value)}
                    className="rounded-xl border border-[#E5E5EA] bg-white px-2.5 py-1.5 font-mono"
                  >
                    {timeSlots.map((sl) => (
                      <option key={sl} value={sl}>
                        {sl}
                      </option>
                    ))}
                  </select>
                  <select
                    value={editAmphiId}
                    onChange={(e) => setEditAmphiId(e.target.value)}
                    className="col-span-2 rounded-xl border border-[#E5E5EA] bg-white px-2.5 py-1.5 font-mono"
                  >
                    {amphitheatres.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.id} ({a.capacity} {c.seats})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingEntry(null)}
                  className="rounded-full bg-[#F5F5F7] px-4 py-1.5 font-semibold text-[#6E6E73]"
                >
                  {c.cancel}
                </button>
                <button
                  type="button"
                  onClick={() => void handleApplyManualAdjust()}
                  className="rounded-full bg-[#00752E] px-4 py-1.5 font-semibold text-white"
                >
                  {c.apply}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
