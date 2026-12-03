'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  GripVertical,
  Layers,
  Lock,
  Printer,
  RefreshCw,
  ShieldAlert,
  Table2,
  Trash2,
  Unlock,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { ApiError, apiDownloadBlob, apiRequest } from '@/lib/api';
import { StatusBadge, type StatusVariant } from '@/components/ui/StatusBadge';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { Lang } from '@/i18n/dictionaries';

export interface M1TimetablePanelProps {
  userRole: string; // 'A1_ETUDIANT' | 'A2_ENSEIGNANT' | 'A3_ATS' | 'N1_CHEF_DEPT' | 'N2_DOYEN' | 'N3_RECTORAT'
  userId: string;
  userGroupIds?: string[];
  r13Offline: boolean;
  onDataChanged?: () => void;
}

interface EdtItem {
  id: string;
  code: string;
  semestre: string;
  departement_id: string | null;
  statut: string;
  est_verrouille: boolean;
  departement_nom: string | null;
  seances_count: number;
}

interface EdtListResponse {
  emplois_du_temps: EdtItem[];
}

interface MetaDepartement {
  id: string;
  code: string;
  nom: string;
}

interface MetaGroupe {
  id: string;
  departement_id: string;
  code: string;
  nom: string;
  niveau?: string;
}

interface MetaModule {
  id: string;
  code: string;
  nom?: string;
  intitule?: string;
  departement_id?: string;
  semestre?: string;
}

interface MetaEnseignant {
  id: string;
  nom_complet: string;
  email?: string;
  departement_id?: string | null;
}

interface MetaSalle {
  code: string;
  nom: string;
  batiment: string | null;
  capacite: number;
  statut_r13?: string;
}

interface EdtMetaResponse {
  departements: MetaDepartement[];
  groupes: MetaGroupe[];
  modules: MetaModule[];
  enseignants: MetaEnseignant[];
  salles: MetaSalle[];
  etudiants: Array<{ id: string; nom_complet: string }>;
}

interface SeanceItem {
  id: string;
  emploi_du_temps_id: string;
  module_id: string;
  groupe_id: string;
  enseignant_id: string;
  salle_code: string;
  type: 'CM' | 'TD' | 'TP' | string;
  jour_semaine: string;
  creneau_horaire: string;
  date_seance: string | null;
  statut: string;
  module_code: string | null;
  module_nom: string | null;
  groupe_code: string | null;
  groupe_nom: string | null;
  enseignant_nom: string | null;
  salle_nom: string | null;
  salle_batiment?: string | null;
}

interface SeancesResponse {
  seances: SeanceItem[];
  count: number;
}

interface SeanceMutationResponse {
  seance: SeanceItem;
  modeDegrade: boolean;
  warning: string | null;
}

type ViewMode = 'grid' | 'table';
type StudioTab = 'modules' | 'teachers' | 'rooms';
type SeanceType = 'CM' | 'TD' | 'TP';

type DragPayload =
  | { kind: 'MODULE'; moduleId: string; type: SeanceType; groupeId: string }
  | { kind: 'TEACHER'; teacherId: string }
  | { kind: 'ROOM'; roomCode: string }
  | { kind: 'SEANCE'; seanceId: string };

interface DraftSlot {
  day: string;
  slot: string;
  moduleId: string;
  groupeId: string;
  type: SeanceType;
  teacherId: string | null;
  roomCode: string | null;
}

interface FeedbackBanner {
  variant: 'error' | 'warning' | 'success';
  title: string;
  message: string;
  resource?: string;
}

interface TeacherColorTheme {
  bg: string;
  bar: string;
  dot: string;
  text: string;
  ring: string;
}

// Apple-inspired soft pastel tones with crisp accent bars per instructor
const TEACHER_PALETTE: readonly TeacherColorTheme[] = [
  {
    bg: 'bg-[#F0F9F3]',
    bar: 'bg-[#00752E]',
    dot: 'bg-[#00752E]',
    text: 'text-[#005C24]',
    ring: 'ring-[#00752E]/20',
  },
  {
    bg: 'bg-[#F0F7FF]',
    bar: 'bg-[#0284C7]',
    dot: 'bg-[#0284C7]',
    text: 'text-[#0369A1]',
    ring: 'ring-[#0284C7]/20',
  },
  {
    bg: 'bg-[#F5F3FF]',
    bar: 'bg-[#7C3AED]',
    dot: 'bg-[#7C3AED]',
    text: 'text-[#5B21B6]',
    ring: 'ring-[#7C3AED]/20',
  },
  {
    bg: 'bg-[#FFF8EB]',
    bar: 'bg-[#D97706]',
    dot: 'bg-[#D97706]',
    text: 'text-[#92400E]',
    ring: 'ring-[#D97706]/25',
  },
  {
    bg: 'bg-[#FDF2F8]',
    bar: 'bg-[#DB2777]',
    dot: 'bg-[#DB2777]',
    text: 'text-[#9D174D]',
    ring: 'ring-[#DB2777]/20',
  },
  {
    bg: 'bg-[#ECFEFF]',
    bar: 'bg-[#0891B2]',
    dot: 'bg-[#0891B2]',
    text: 'text-[#0E7490]',
    ring: 'ring-[#0891B2]/20',
  },
  {
    bg: 'bg-[#EEF2FF]',
    bar: 'bg-[#4F46E5]',
    dot: 'bg-[#4F46E5]',
    text: 'text-[#3730A3]',
    ring: 'ring-[#4F46E5]/20',
  },
  {
    bg: 'bg-[#FFF1F2]',
    bar: 'bg-[#E11D48]',
    dot: 'bg-[#E11D48]',
    text: 'text-[#9F1239]',
    ring: 'ring-[#E11D48]/20',
  },
];

const DND_MIME = 'application/x-ittar-dnd';
const ALL_GROUPS_CODE = 'TOUS-GROUPES';
const WEEK_DAYS = ['DIMANCHE', 'LUNDI', 'MARDI', 'MERCREDI', 'JEUDI'] as const;
const EXTRA_DAYS = ['VENDREDI', 'SAMEDI'] as const;
const ALL_DAYS_ORDER: readonly string[] = [...WEEK_DAYS, ...EXTRA_DAYS];

const TIME_SLOTS = [
  '08:30-10:00',
  '10:15-11:45',
  '13:00-14:30',
  '14:45-16:15',
] as const;

const SEANCE_TYPES: SeanceType[] = ['CM', 'TD', 'TP'];

interface PanelLabels {
  moduleTag: string;
  titleChef: string;
  titleTeacher: string;
  titleDefault: string;
  subtitleChef: string;
  subtitleTeacher: string;
  subtitleDefault: string;
  edtLabel: string;
  noEdt: string;
  sessionsUnit: string;
  gridView: string;
  tableView: string;
  allGroups: string;
  allSessions: string;
  mySchedule: string;
  teacherPersonalPill: string;
  statHoursLabel: string;
  statGroupsLabel: string;
  statModulesLabel: string;
  exportIcs: string;
  exportingIcs: string;
  printPdf: string;
  refresh: string;
  publishLock: string;
  publishing: string;
  unlockEdt: string;
  unlocking: string;
  edtLockedStatus: string;
  edtDraftStatus: string;
  lockedStudioBanner: string;
  r13OfflineNote: string;
  activeSlotLabel: string;
  editingExistingLabel: string;
  clearSelection: string;
  tabModules: string;
  tabTeachers: string;
  tabRooms: string;
  groupSelectLabel: string;
  typeSelectLabel: string;
  busyTeachersNote: string;
  occupiedRoomsNote: string;
  showMaintToggle: string;
  noAvailableTeachers: string;
  noAvailableRooms: string;
  draftTitle: string;
  dropTeacherPlaceholder: string;
  dropRoomPlaceholder: string;
  savingDraft: string;
  dropCellHint: string;
  dropHereMove: string;
  conflictCellPrefix: string;
  timeHeader: string;
  cancelSeance: string;
  cancellingSeance: string;
  showCancelled: string;
  noSessionsEdt: string;
  noTeacherSessions: string;
  loadingText: string;
  loadErrorTitle: string;
  retry: string;
  conflictTitle: string;
  degradedTitle: string;
  degradedFallbackMsg: string;
  successTitle: string;
  seanceCreatedMsg: string;
  seanceMovedMsg: string;
  seanceUpdatedMsg: string;
  seanceCancelledMsg: string;
  edtPublishedMsg: string;
  edtUnlockedMsg: string;
  exportSuccessMsg: string;
  seatsUnit: string;
  maintenanceShort: string;
  typeCM: string;
  typeTD: string;
  typeTP: string;
  legendTeachers: string;
  printUniName: string;
  printFacultyName: string;
  printDocTitle: string;
  printSemesterLabel: string;
  printGroupLabel: string;
  printYearLabel: string;
  printYearValue: string;
  colDay: string;
  colTime: string;
  colType: string;
  colModule: string;
  colGroup: string;
  colTeacher: string;
  colRoom: string;
  colStatus: string;
  colActions: string;
  days: Record<string, string>;
  statuses: Record<string, string>;
  resources: Record<string, string>;
}

const LABELS: Record<Lang, PanelLabels> = {
  ar: {
    moduleTag: 'M1 · جدول التوقيت',
    titleChef: 'منسّق الجداول التفاعلي',
    titleTeacher: 'جدولي الدراسي الخاص',
    titleDefault: 'جدول التوقيت الأسبوعي',
    subtitleChef: 'اسحب الحصة إلى الشبكة واختر من الأساتذة والقاعات المتوفرين لتلك الفترة.',
    subtitleTeacher: 'يعرض حصصك المبرمجة فقط مع الساعات الأسبوعية وتصدير التقويم الشخصي.',
    subtitleDefault: 'عرض أسبوعي صافٍ قابل للتصفية حسب الفوج مع التصدير والطباعة الرسمية.',
    edtLabel: 'الجدول',
    noEdt: 'لا يوجد جدول متاح',
    sessionsUnit: 'حصة',
    gridView: 'الشبكة',
    tableView: 'القائمة',
    allGroups: 'كل الأفواج',
    allSessions: 'كل الحصص',
    mySchedule: 'جدول أفواجي',
    teacherPersonalPill: 'جدول الأستاذ الخاص',
    statHoursLabel: 'ساعة / أسبوع',
    statGroupsLabel: 'فوج',
    statModulesLabel: 'مقياس',
    exportIcs: 'تصدير .ics',
    exportingIcs: 'جارٍ التصدير...',
    printPdf: 'تصدير PDF',
    refresh: 'تحديث',
    publishLock: 'نشر وقفل',
    publishing: 'جارٍ النشر...',
    unlockEdt: 'فتح التعديل',
    unlocking: 'جارٍ الفتح...',
    edtLockedStatus: 'منشور ومقفل',
    edtDraftStatus: 'مسودة',
    lockedStudioBanner: 'الجدول مقفل — افتح التعديل لتفعيل السحب والإفلات.',
    r13OfflineNote: 'R13 غير متصل: الحصص الجديدة تُحفظ كمسودة (الوضع المتدهور).',
    activeSlotLabel: 'الحصة المختارة',
    editingExistingLabel: 'تعديل حصة',
    clearSelection: 'إلغاء',
    tabModules: 'الحصة',
    tabTeachers: 'الأساتذة',
    tabRooms: 'القاعات',
    groupSelectLabel: 'الفوج المستهدف',
    typeSelectLabel: 'النوع',
    busyTeachersNote: 'مشغول',
    occupiedRoomsNote: 'محجوزة',
    showMaintToggle: 'قاعات الصيانة (R13)',
    noAvailableTeachers: 'كل الأساتذة مشغولون في هذا التوقيت.',
    noAvailableRooms: 'لا توجد قاعات متاحة في هذا التوقيت.',
    draftTitle: 'حصة قيد الإعداد',
    dropTeacherPlaceholder: 'اسحب أستاذًا هنا',
    dropRoomPlaceholder: 'اسحب قاعة هنا',
    savingDraft: 'جارٍ الحفظ...',
    dropCellHint: 'أفلت هنا',
    dropHereMove: 'انقل هنا',
    conflictCellPrefix: 'تعارض',
    timeHeader: 'الفترة',
    cancelSeance: 'إلغاء الحصة',
    cancellingSeance: 'جارٍ الإلغاء...',
    showCancelled: 'إظهار الملغاة',
    noSessionsEdt: 'لا توجد حصص مبرمجة بعد.',
    noTeacherSessions: 'لا توجد حصص مسندة إليك حاليًا.',
    loadingText: 'جارٍ التحميل...',
    loadErrorTitle: 'تعذر تحميل البيانات',
    retry: 'إعادة المحاولة',
    conflictTitle: 'تعارض أو رفض (409)',
    degradedTitle: 'الوضع المتدهور · محفوظ كمسودة',
    degradedFallbackMsg: 'تم تسجيل الحصة كمسودة بسبب انقطاع R13.',
    successTitle: 'تمت العملية',
    seanceCreatedMsg: 'تمت إضافة الحصة بنجاح.',
    seanceMovedMsg: 'تم نقل الحصة إلى التوقيت الجديد.',
    seanceUpdatedMsg: 'تم تحديث الحصة بنجاح.',
    seanceCancelledMsg: 'تم إلغاء الحصة وتحرير الموارد.',
    edtPublishedMsg: 'تم نشر الجدول وقفله وإشعار المعنيين.',
    edtUnlockedMsg: 'تم فتح الجدول للتعديل.',
    exportSuccessMsg: 'تم تنزيل ملف التقويم ittar-edt.ics.',
    seatsUnit: 'مقعد',
    maintenanceShort: 'صيانة',
    typeCM: 'محاضرة (CM)',
    typeTD: 'أعمال موجهة (TD)',
    typeTP: 'أعمال تطبيقية (TP)',
    legendTeachers: 'ألوان الأساتذة:',
    printUniName: 'جامعة باجي مختار – عنابة · Université Badji Mokhtar – Annaba',
    printFacultyName: 'كلية العلوم الهندسية والتكنولوجيا · قسم الإعلام الآلي',
    printDocTitle: 'جدول التوقيت الأسبوعي الرسمي',
    printSemesterLabel: 'السداسي',
    printGroupLabel: 'الفوج',
    printYearLabel: 'السنة الجامعية',
    printYearValue: '2026 / 2025',
    colDay: 'اليوم',
    colTime: 'التوقيت',
    colType: 'النوع',
    colModule: 'المقياس',
    colGroup: 'الفوج',
    colTeacher: 'الأستاذ',
    colRoom: 'القاعة',
    colStatus: 'الحالة',
    colActions: 'إجراء',
    days: {
      DIMANCHE: 'الأحد',
      LUNDI: 'الاثنين',
      MARDI: 'الثلاثاء',
      MERCREDI: 'الأربعاء',
      JEUDI: 'الخميس',
      VENDREDI: 'الجمعة',
      SAMEDI: 'السبت',
    },
    statuses: {
      BROUILLON: 'مسودة',
      PUBLIEE: 'منشورة',
      RATTRAPAGE: 'استدراك',
      ANNULEE: 'ملغاة',
    },
    resources: {
      SALLE: 'القاعة (R13)',
      ENSEIGNANT: 'الأستاذ',
      GROUPE: 'الفوج',
      EDT: 'الجدول',
    },
  },
  fr: {
    moduleTag: 'M1 · EMPLOI DU TEMPS',
    titleChef: 'Studio Planning Interactif',
    titleTeacher: 'Mon emploi du temps',
    titleDefault: 'Emploi du temps hebdomadaire',
    subtitleChef:
      'Glissez une séance sur la grille puis sélectionnez uniquement les enseignants et salles disponibles.',
    subtitleTeacher:
      'Affiche exclusivement vos séances assignées avec export iCalendar personnel.',
    subtitleDefault: 'Grille hebdomadaire épurée filtrable par groupe avec export PDF officiel.',
    edtLabel: 'Planning',
    noEdt: 'Aucun emploi du temps',
    sessionsUnit: 'séances',
    gridView: 'Grille',
    tableView: 'Liste',
    allGroups: 'Tous les groupes',
    allSessions: 'Toutes les séances',
    mySchedule: 'Mes groupes',
    teacherPersonalPill: 'Planning Enseignant',
    statHoursLabel: 'h / sem.',
    statGroupsLabel: 'groupes',
    statModulesLabel: 'modules',
    exportIcs: 'Exporter .ics',
    exportingIcs: 'Export...',
    printPdf: 'Exporter PDF',
    refresh: 'Actualiser',
    publishLock: 'Publier & Verrouiller',
    publishing: 'Publication...',
    unlockEdt: 'Déverrouiller',
    unlocking: 'Ouverture...',
    edtLockedStatus: 'Publié & Verrouillé',
    edtDraftStatus: 'Brouillon',
    lockedStudioBanner: 'EDT verrouillé — déverrouillez pour activer le glisser-déposer.',
    r13OfflineNote: 'R13 hors ligne : nouvelles séances enregistrées en BROUILLON.',
    activeSlotLabel: 'Créneau actif',
    editingExistingLabel: 'Édition séance',
    clearSelection: 'Effacer',
    tabModules: 'Séance',
    tabTeachers: 'Enseignants',
    tabRooms: 'Salles',
    groupSelectLabel: 'Groupe cible',
    typeSelectLabel: 'Type',
    busyTeachersNote: 'occupé(s)',
    occupiedRoomsNote: 'occupée(s)',
    showMaintToggle: 'Salles en maintenance (R13)',
    noAvailableTeachers: 'Tous les enseignants sont occupés sur ce créneau.',
    noAvailableRooms: 'Aucune salle libre sur ce créneau.',
    draftTitle: 'Nouvelle séance',
    dropTeacherPlaceholder: 'Déposer un enseignant',
    dropRoomPlaceholder: 'Déposer une salle',
    savingDraft: 'Enregistrement...',
    dropCellHint: 'Déposer ici',
    dropHereMove: 'Déplacer ici',
    conflictCellPrefix: 'Conflit',
    timeHeader: 'Créneau',
    cancelSeance: 'Annuler',
    cancellingSeance: 'Annulation...',
    showCancelled: 'Afficher annulées',
    noSessionsEdt: 'Aucune séance programmée.',
    noTeacherSessions: 'Aucune séance ne vous est assignée.',
    loadingText: 'Chargement...',
    loadErrorTitle: 'Erreur de chargement',
    retry: 'Réessayer',
    conflictTitle: 'Conflit détecté (409)',
    degradedTitle: 'Mode Dégradé · Brouillon',
    degradedFallbackMsg: 'Séance enregistrée en brouillon car R13 est hors ligne.',
    successTitle: 'Succès',
    seanceCreatedMsg: 'Séance ajoutée avec succès.',
    seanceMovedMsg: 'Séance déplacée vers le nouveau créneau.',
    seanceUpdatedMsg: 'Séance mise à jour.',
    seanceCancelledMsg: 'Séance annulée et ressources libérées.',
    edtPublishedMsg: 'EDT publié, verrouillé et notifié.',
    edtUnlockedMsg: 'EDT déverrouillé.',
    exportSuccessMsg: 'Fichier ittar-edt.ics téléchargé.',
    seatsUnit: 'places',
    maintenanceShort: 'Maint.',
    typeCM: 'Cours (CM)',
    typeTD: 'Travaux Dirigés (TD)',
    typeTP: 'Travaux Pratiques (TP)',
    legendTeachers: 'Enseignants :',
    printUniName: 'Université Badji Mokhtar – Annaba · جامعة باجي مختار – عنابة',
    printFacultyName: "Faculté des Sciences de l'Ingénieur · Département d'Informatique",
    printDocTitle: 'Emploi du temps officiel',
    printSemesterLabel: 'Semestre',
    printGroupLabel: 'Groupe',
    printYearLabel: 'Année universitaire',
    printYearValue: '2025 / 2026',
    colDay: 'Jour',
    colTime: 'Horaire',
    colType: 'Type',
    colModule: 'Module',
    colGroup: 'Groupe',
    colTeacher: 'Enseignant',
    colRoom: 'Salle',
    colStatus: 'Statut',
    colActions: 'Action',
    days: {
      DIMANCHE: 'Dimanche',
      LUNDI: 'Lundi',
      MARDI: 'Mardi',
      MERCREDI: 'Mercredi',
      JEUDI: 'Jeudi',
      VENDREDI: 'Vendredi',
      SAMEDI: 'Samedi',
    },
    statuses: {
      BROUILLON: 'Brouillon',
      PUBLIEE: 'Publiée',
      RATTRAPAGE: 'Rattrapage',
      ANNULEE: 'Annulée',
    },
    resources: {
      SALLE: 'Salle (R13)',
      ENSEIGNANT: 'Enseignant',
      GROUPE: 'Groupe',
      EDT: 'Planning',
    },
  },
  en: {
    moduleTag: 'M1 · TIMETABLE',
    titleChef: 'Interactive Timetable Studio',
    titleTeacher: 'My Teaching Schedule',
    titleDefault: 'Weekly Timetable',
    subtitleChef:
      'Drag a session onto the grid and pick from instructors and rooms free in that exact slot.',
    subtitleTeacher: 'Displays strictly your own sessions with personal calendar export.',
    subtitleDefault: 'Clean weekly matrix with group filters and official PDF export.',
    edtLabel: 'Timetable',
    noEdt: 'No timetable available',
    sessionsUnit: 'sessions',
    gridView: 'Grid',
    tableView: 'List',
    allGroups: 'All Groups',
    allSessions: 'All Sessions',
    mySchedule: 'My Groups',
    teacherPersonalPill: 'Personal Schedule',
    statHoursLabel: 'hrs / wk',
    statGroupsLabel: 'groups',
    statModulesLabel: 'modules',
    exportIcs: 'Export .ics',
    exportingIcs: 'Exporting...',
    printPdf: 'Export PDF',
    refresh: 'Refresh',
    publishLock: 'Publish & Lock',
    publishing: 'Publishing...',
    unlockEdt: 'Unlock',
    unlocking: 'Unlocking...',
    edtLockedStatus: 'Published & Locked',
    edtDraftStatus: 'Draft',
    lockedStudioBanner: 'Timetable locked — unlock to enable drag & drop editing.',
    r13OfflineNote: 'R13 offline: new sessions save as BROUILLON (Degraded Mode).',
    activeSlotLabel: 'Focused Slot',
    editingExistingLabel: 'Editing Session',
    clearSelection: 'Clear',
    tabModules: 'Session',
    tabTeachers: 'Instructors',
    tabRooms: 'Rooms',
    groupSelectLabel: 'Target Group',
    typeSelectLabel: 'Type',
    busyTeachersNote: 'busy',
    occupiedRoomsNote: 'occupied',
    showMaintToggle: 'Maintenance rooms (R13)',
    noAvailableTeachers: 'All instructors are busy in this slot.',
    noAvailableRooms: 'No rooms available in this slot.',
    draftTitle: 'New Session',
    dropTeacherPlaceholder: 'Drop instructor here',
    dropRoomPlaceholder: 'Drop room here',
    savingDraft: 'Saving...',
    dropCellHint: 'Drop here',
    dropHereMove: 'Move here',
    conflictCellPrefix: 'Conflict',
    timeHeader: 'Slot',
    cancelSeance: 'Cancel',
    cancellingSeance: 'Cancelling...',
    showCancelled: 'Show cancelled',
    noSessionsEdt: 'No sessions scheduled yet.',
    noTeacherSessions: 'No sessions assigned to you.',
    loadingText: 'Loading...',
    loadErrorTitle: 'Failed to load data',
    retry: 'Retry',
    conflictTitle: 'Conflict (409)',
    degradedTitle: 'Degraded Mode · Saved as Draft',
    degradedFallbackMsg: 'Session saved as draft because R13 registry is offline.',
    successTitle: 'Success',
    seanceCreatedMsg: 'Session scheduled successfully.',
    seanceMovedMsg: 'Session moved to the new slot.',
    seanceUpdatedMsg: 'Session updated.',
    seanceCancelledMsg: 'Session cancelled and resources released.',
    edtPublishedMsg: 'Timetable published, locked, and notified.',
    edtUnlockedMsg: 'Timetable unlocked.',
    exportSuccessMsg: 'Calendar file ittar-edt.ics downloaded.',
    seatsUnit: 'seats',
    maintenanceShort: 'Maint.',
    typeCM: 'Lecture (CM)',
    typeTD: 'Tutorial (TD)',
    typeTP: 'Lab (TP)',
    legendTeachers: 'Instructors:',
    printUniName: 'Badji Mokhtar University – Annaba · جامعة باجي مختار – عنابة',
    printFacultyName: 'Faculty of Engineering Sciences · Computer Science Department',
    printDocTitle: 'Official Weekly Timetable',
    printSemesterLabel: 'Semester',
    printGroupLabel: 'Group',
    printYearLabel: 'Academic Year',
    printYearValue: '2025 / 2026',
    colDay: 'Day',
    colTime: 'Time',
    colType: 'Type',
    colModule: 'Module',
    colGroup: 'Group',
    colTeacher: 'Instructor',
    colRoom: 'Room',
    colStatus: 'Status',
    colActions: 'Action',
    days: {
      DIMANCHE: 'Sunday',
      LUNDI: 'Monday',
      MARDI: 'Tuesday',
      MERCREDI: 'Wednesday',
      JEUDI: 'Thursday',
      VENDREDI: 'Friday',
      SAMEDI: 'Saturday',
    },
    statuses: {
      BROUILLON: 'Draft',
      PUBLIEE: 'Published',
      RATTRAPAGE: 'Makeup',
      ANNULEE: 'Cancelled',
    },
    resources: {
      SALLE: 'Room (R13)',
      ENSEIGNANT: 'Instructor',
      GROUPE: 'Group',
      EDT: 'Timetable',
    },
  },
};

function getSeanceStatusVariant(statut: string): StatusVariant {
  const upper = statut.toUpperCase();
  if (upper === 'PUBLIEE') return 'green';
  if (upper === 'ANNULEE') return 'red';
  return 'orange';
}

function getTypePillClass(type: string): string {
  const upper = type.toUpperCase();
  if (upper === 'CM') {
    return 'bg-[#00752E] text-white';
  }
  if (upper === 'TP') {
    return 'bg-[#D97706] text-white';
  }
  return 'bg-[#0284C7] text-white';
}

function hashIdToIndex(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return hash % TEACHER_PALETTE.length;
}

function isRoomInMaintenance(salle: MetaSalle): boolean {
  return (salle.statut_r13 ?? '').toUpperCase() === 'MAINTENANCE';
}

function normalizeSlot(slot: string): string {
  return slot.replace(/\s+/g, '');
}

function getSlotSortKey(creneau: string): string {
  const match = creneau.match(/(\d{1,2}:\d{2})/);
  if (!match) return creneau;
  const [h = '00', m = '00'] = match[1].split(':');
  return `${h.padStart(2, '0')}:${m.padStart(2, '0')}`;
}

function parseDragPayload(dataTransfer: DataTransfer): DragPayload | null {
  try {
    const raw = dataTransfer.getData(DND_MIME) || dataTransfer.getData('text/plain');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DragPayload;
    if (!parsed || typeof parsed !== 'object' || !('kind' in parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function M1TimetablePanel({
  userRole,
  userId,
  userGroupIds,
  r13Offline,
  onDataChanged,
}: M1TimetablePanelProps) {
  const { lang, dir } = useLanguage();
  const labels = LABELS[lang];

  const isN1 = userRole === 'N1_CHEF_DEPT';
  const isTeacher = userRole === 'A2_ENSEIGNANT';
  const isStudent = userRole === 'A1_ETUDIANT';
  const canUnlock = userRole === 'N1_CHEF_DEPT' || userRole === 'N2_DOYEN';

  const [edts, setEdts] = useState<EdtItem[]>([]);
  const [meta, setMeta] = useState<EdtMetaResponse | null>(null);
  const [selectedEdtId, setSelectedEdtId] = useState<string>('');
  const [seances, setSeances] = useState<SeanceItem[]>([]);

  const [initialLoading, setInitialLoading] = useState<boolean>(true);
  const [loadedEdtId, setLoadedEdtId] = useState<string>('');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState<number>(0);

  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [studioTab, setStudioTab] = useState<StudioTab>('modules');
  const [groupFilter, setGroupFilter] = useState<string>('ALL');
  const [onlyMyGroups, setOnlyMyGroups] = useState<boolean>(false);
  const [showCancelled, setShowCancelled] = useState<boolean>(false);

  const [banner, setBanner] = useState<FeedbackBanner | null>(null);
  const [exporting, setExporting] = useState<boolean>(false);
  const [togglingLock, setTogglingLock] = useState<boolean>(false);
  const [mutatingId, setMutatingId] = useState<string | null>(null);
  const [savingDraft, setSavingDraft] = useState<boolean>(false);

  // Interactive Drag & Drop Studio State (N1)
  const [paletteGroupeId, setPaletteGroupeId] = useState<string>('');
  const [paletteType, setPaletteType] = useState<SeanceType>('CM');
  const [selectedCell, setSelectedCell] = useState<{ day: string; slot: string }>({
    day: WEEK_DAYS[0],
    slot: TIME_SLOTS[0],
  });
  const [selectedSeanceId, setSelectedSeanceId] = useState<string | null>(null);
  const [draftSlot, setDraftSlot] = useState<DraftSlot | null>(null);
  const [activeDrag, setActiveDrag] = useState<DragPayload | null>(null);
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const [dragOverCellKey, setDragOverCellKey] = useState<string | null>(null);
  const [dragOverSeanceId, setDragOverSeanceId] = useState<string | null>(null);
  const [dragOverDraftPart, setDragOverDraftPart] = useState<'teacher' | 'room' | null>(null);
  const [showMaintenanceRooms, setShowMaintenanceRooms] = useState<boolean>(false);

  // Load EDTs + Metadata
  useEffect(() => {
    let active = true;

    async function loadBaseData() {
      try {
        const [edtRes, metaRes] = await Promise.all([
          apiRequest<EdtListResponse>('/edt'),
          apiRequest<EdtMetaResponse>('/edt/meta'),
        ]);
        if (!active) return;

        const list = Array.isArray(edtRes.emplois_du_temps) ? edtRes.emplois_du_temps : [];
        setEdts(list);
        setMeta(metaRes);
        setPaletteGroupeId((prev) => prev || metaRes.groupes[0]?.id || '');
        setLoadError(null);

        setSelectedEdtId((prev) => {
          if (prev && list.some((e) => e.id === prev)) return prev;
          return list[0]?.id ?? '';
        });
      } catch (err) {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : labels.loadErrorTitle);
      } finally {
        if (active) {
          setInitialLoading(false);
        }
      }
    }

    void loadBaseData();
    return () => {
      active = false;
    };
  }, [labels.loadErrorTitle, refreshTick, userRole, userId]);

  // Load Seances for selected EDT
  useEffect(() => {
    if (!selectedEdtId) return;
    let active = true;

    async function loadSeances() {
      try {
        const res = await apiRequest<SeancesResponse>(
          `/seances?edt_id=${encodeURIComponent(selectedEdtId)}`
        );
        if (!active) return;
        setSeances(Array.isArray(res.seances) ? res.seances : []);
        setLoadedEdtId(selectedEdtId);
        setLoadError(null);
      } catch (err) {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : labels.loadErrorTitle);
        setLoadedEdtId(selectedEdtId);
      }
    }

    void loadSeances();
    return () => {
      active = false;
    };
  }, [selectedEdtId, refreshTick, labels.loadErrorTitle]);

  const triggerRefresh = useCallback(() => {
    setRefreshTick((n) => n + 1);
  }, []);

  const selectedEdt = useMemo(
    () => edts.find((e) => e.id === selectedEdtId) ?? null,
    [edts, selectedEdtId]
  );

  const isLocked = Boolean(
    selectedEdt && (selectedEdt.est_verrouille || selectedEdt.statut === 'PUBLIE')
  );

  const studioEditable = isN1 && !isLocked && Boolean(selectedEdt);
  const seancesLoading = Boolean(selectedEdtId) && loadedEdtId !== selectedEdtId;

  // Lookup maps + All-Groups helper
  const moduleMap = useMemo(
    () => new Map((meta?.modules ?? []).map((m) => [m.id, m])),
    [meta]
  );
  const groupeMap = useMemo(
    () => new Map((meta?.groupes ?? []).map((g) => [g.id, g])),
    [meta]
  );
  const teacherMap = useMemo(
    () => new Map((meta?.enseignants ?? []).map((t) => [t.id, t])),
    [meta]
  );
  const roomMap = useMemo(
    () => new Map((meta?.salles ?? []).map((r) => [r.code.toUpperCase(), r])),
    [meta]
  );

  const allGroupsEntry = useMemo(
    () => (meta?.groupes ?? []).find((g) => g.code.toUpperCase() === ALL_GROUPS_CODE) ?? null,
    [meta]
  );

  const specificGroupes = useMemo(
    () => (meta?.groupes ?? []).filter((g) => g.code.toUpperCase() !== ALL_GROUPS_CODE),
    [meta]
  );

  // Per-Teacher deterministic Apple color theme
  const teacherColorMap = useMemo(() => {
    const map = new Map<string, TeacherColorTheme>();
    (meta?.enseignants ?? []).forEach((teacher, idx) => {
      map.set(teacher.id, TEACHER_PALETTE[idx % TEACHER_PALETTE.length]);
    });
    return map;
  }, [meta]);

  const getTeacherTheme = useCallback(
    (teacherId: string): TeacherColorTheme =>
      teacherColorMap.get(teacherId) ?? TEACHER_PALETTE[hashIdToIndex(teacherId)],
    [teacherColorMap]
  );

  // All non-cancelled seances in the EDT (used globally for accurate slot availability)
  const allActiveSeances = useMemo(
    () => seances.filter((s) => s.statut.toUpperCase() !== 'ANNULEE'),
    [seances]
  );

  // Filter visible seances by role & selected group (including TOUS-GROUPES sessions!)
  const roleScopedSeances = useMemo(() => {
    const allGroupsId = allGroupsEntry?.id;
    let list = seances;

    if (isTeacher && userId) {
      list = list.filter((s) => s.enseignant_id === userId);
    } else if (isStudent && onlyMyGroups && userGroupIds && userGroupIds.length > 0) {
      list = list.filter(
        (s) => userGroupIds.includes(s.groupe_id) || (allGroupsId && s.groupe_id === allGroupsId)
      );
    }

    if (!isTeacher && groupFilter !== 'ALL') {
      list = list.filter(
        (s) => s.groupe_id === groupFilter || (allGroupsId && s.groupe_id === allGroupsId)
      );
    }

    return [...list].sort((a, b) => {
      const dayA = ALL_DAYS_ORDER.indexOf((a.jour_semaine ?? '').toUpperCase());
      const dayB = ALL_DAYS_ORDER.indexOf((b.jour_semaine ?? '').toUpperCase());
      const rankA = dayA === -1 ? 99 : dayA;
      const rankB = dayB === -1 ? 99 : dayB;
      if (rankA !== rankB) return rankA - rankB;
      return getSlotSortKey(a.creneau_horaire).localeCompare(getSlotSortKey(b.creneau_horaire));
    });
  }, [
    allGroupsEntry?.id,
    groupFilter,
    isStudent,
    isTeacher,
    onlyMyGroups,
    seances,
    userGroupIds,
    userId,
  ]);

  const activeVisibleSeances = useMemo(
    () => roleScopedSeances.filter((s) => s.statut.toUpperCase() !== 'ANNULEE'),
    [roleScopedSeances]
  );

  // Teachers actually appearing in the visible grid (for the clean Color Legend)
  const visibleTeachersLegend = useMemo(() => {
    const seen = new Map<string, string>();
    for (const s of activeVisibleSeances) {
      if (!seen.has(s.enseignant_id)) {
        seen.set(
          s.enseignant_id,
          s.enseignant_nom ?? teacherMap.get(s.enseignant_id)?.nom_complet ?? s.enseignant_id
        );
      }
    }
    return Array.from(seen.entries()).map(([id, name]) => ({
      id,
      name,
      theme: getTeacherTheme(id),
    }));
  }, [activeVisibleSeances, getTeacherTheme, teacherMap]);

  const cancelledCount = useMemo(
    () => roleScopedSeances.filter((s) => s.statut.toUpperCase() === 'ANNULEE').length,
    [roleScopedSeances]
  );

  const tableVisibleSeances = useMemo(
    () => (showCancelled ? roleScopedSeances : activeVisibleSeances),
    [activeVisibleSeances, roleScopedSeances, showCancelled]
  );

  const gridDays = useMemo(() => {
    const extraWithSessions = EXTRA_DAYS.filter((day) =>
      activeVisibleSeances.some((s) => (s.jour_semaine ?? '').toUpperCase() === day)
    );
    return [...WEEK_DAYS, ...extraWithSessions];
  }, [activeVisibleSeances]);

  const gridSlots = useMemo(() => {
    const known = new Set<string>(TIME_SLOTS);
    const extras: string[] = [];
    for (const s of activeVisibleSeances) {
      const normalized = normalizeSlot(s.creneau_horaire ?? '');
      if (normalized && !known.has(normalized)) {
        known.add(normalized);
        extras.push(normalized);
      }
    }
    return [...TIME_SLOTS, ...extras.sort((a, b) => getSlotSortKey(a).localeCompare(getSlotSortKey(b)))];
  }, [activeVisibleSeances]);

  const selectedSeance = useMemo(
    () =>
      selectedSeanceId
        ? allActiveSeances.find((s) => s.id === selectedSeanceId) ?? null
        : null,
    [allActiveSeances, selectedSeanceId]
  );

  const focusedSlotContext = useMemo(() => {
    if (selectedSeance) {
      return {
        day: (selectedSeance.jour_semaine ?? WEEK_DAYS[0]).toUpperCase(),
        slot: normalizeSlot(selectedSeance.creneau_horaire ?? TIME_SLOTS[0]),
        excludeSeanceId: selectedSeance.id,
      };
    }
    if (draftSlot) {
      return {
        day: draftSlot.day.toUpperCase(),
        slot: normalizeSlot(draftSlot.slot),
        excludeSeanceId: undefined,
      };
    }
    return {
      day: selectedCell.day.toUpperCase(),
      slot: normalizeSlot(selectedCell.slot),
      excludeSeanceId: undefined,
    };
  }, [draftSlot, selectedCell, selectedSeance]);

  // Compute ONLY available teachers & rooms for focusedSlotContext
  const slotAvailability = useMemo(() => {
    const { day, slot, excludeSeanceId } = focusedSlotContext;
    const busyTeacherIds = new Set<string>();
    const occupiedRoomCodes = new Set<string>();

    for (const s of allActiveSeances) {
      if (excludeSeanceId && s.id === excludeSeanceId) continue;
      const sDay = (s.jour_semaine ?? '').trim().toUpperCase();
      const sSlot = normalizeSlot(s.creneau_horaire ?? '');
      if (sDay !== day || sSlot !== slot) continue;

      if (s.enseignant_id) busyTeacherIds.add(s.enseignant_id);
      if (s.salle_code) occupiedRoomCodes.add(s.salle_code.trim().toUpperCase());
    }

    const allTeachers = meta?.enseignants ?? [];
    const availableTeachers = allTeachers.filter((t) => !busyTeacherIds.has(t.id));

    const allRooms = meta?.salles ?? [];
    const maintenanceRooms = allRooms.filter((r) => isRoomInMaintenance(r));
    const availableRooms = allRooms.filter(
      (r) => !isRoomInMaintenance(r) && !occupiedRoomCodes.has(r.code.trim().toUpperCase())
    );
    const selectableRooms = showMaintenanceRooms
      ? allRooms.filter((r) => !occupiedRoomCodes.has(r.code.trim().toUpperCase()))
      : availableRooms;

    return {
      availableTeachers,
      busyTeachersCount: allTeachers.length - availableTeachers.length,
      availableRooms,
      selectableRooms,
      occupiedRoomsCount: occupiedRoomCodes.size,
      maintenanceRoomsCount: maintenanceRooms.length,
    };
  }, [allActiveSeances, focusedSlotContext, meta, showMaintenanceRooms]);

  // Personal metrics for Teacher view
  const teacherStats = useMemo(() => {
    const count = activeVisibleSeances.length;
    const distinctGroups = new Set(activeVisibleSeances.map((s) => s.groupe_id)).size;
    const distinctModules = new Set(activeVisibleSeances.map((s) => s.module_id)).size;
    return {
      count,
      hours: (count * 1.5).toFixed(count % 2 === 0 ? 0 : 1),
      distinctGroups,
      distinctModules,
    };
  }, [activeVisibleSeances]);

  const formatDayLabel = (day: string) => labels.days[day.toUpperCase()] ?? day;
  const formatStatusLabel = (statut: string) => labels.statuses[statut.toUpperCase()] ?? statut;
  const formatResourceLabel = (resource?: string) =>
    resource ? (labels.resources[resource.toUpperCase()] ?? resource) : '';

  const formatGroupLabel = useCallback(
    (groupeId: string, fallbackCode?: string | null) => {
      const grp = groupeMap.get(groupeId);
      if ((grp?.code ?? fallbackCode ?? '').toUpperCase() === ALL_GROUPS_CODE) {
        return labels.allGroups;
      }
      return grp?.code ?? fallbackCode ?? groupeId;
    },
    [groupeMap, labels.allGroups]
  );

  const showErrorBanner = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 409) {
        setBanner({
          variant: 'error',
          title: labels.conflictTitle,
          message: err.message,
          resource: err.resource,
        });
      } else {
        setBanner({
          variant: 'error',
          title: labels.loadErrorTitle,
          message: err instanceof Error ? err.message : labels.loadErrorTitle,
        });
      }
    },
    [labels.conflictTitle, labels.loadErrorTitle]
  );

  // Persist completed DraftSlot via POST /seances
  const persistDraftSlot = useCallback(
    async (draft: DraftSlot) => {
      if (!selectedEdtId || !draft.teacherId || !draft.roomCode || !studioEditable) return;
      setSavingDraft(true);
      setBanner(null);
      try {
        const res = await apiRequest<SeanceMutationResponse>('/seances', {
          method: 'POST',
          body: JSON.stringify({
            emploi_du_temps_id: selectedEdtId,
            module_id: draft.moduleId,
            groupe_id: draft.groupeId,
            enseignant_id: draft.teacherId,
            salle_code: draft.roomCode,
            type: draft.type,
            jour_semaine: draft.day,
            creneau_horaire: draft.slot,
          }),
        });

        setDraftSlot(null);
        setStudioTab('modules');
        if (res.modeDegrade) {
          setBanner({
            variant: 'warning',
            title: labels.degradedTitle,
            message: res.warning || labels.degradedFallbackMsg,
          });
        } else {
          setBanner({
            variant: 'success',
            title: labels.successTitle,
            message: labels.seanceCreatedMsg,
          });
        }
        triggerRefresh();
        onDataChanged?.();
      } catch (err) {
        showErrorBanner(err);
      } finally {
        setSavingDraft(false);
      }
    },
    [
      labels.degradedFallbackMsg,
      labels.degradedTitle,
      labels.seanceCreatedMsg,
      labels.successTitle,
      onDataChanged,
      selectedEdtId,
      showErrorBanner,
      studioEditable,
      triggerRefresh,
    ]
  );

  // Patch existing Seance
  const patchSeance = useCallback(
    async (
      seanceId: string,
      payload: Partial<Pick<SeanceItem, 'jour_semaine' | 'creneau_horaire' | 'enseignant_id' | 'salle_code' | 'groupe_id'>>,
      successMessage: string
    ) => {
      if (!studioEditable) return;
      setMutatingId(seanceId);
      setBanner(null);
      try {
        const res = await apiRequest<SeanceMutationResponse>(
          `/seances/${encodeURIComponent(seanceId)}`,
          {
            method: 'PATCH',
            body: JSON.stringify(payload),
          }
        );

        if (res.modeDegrade) {
          setBanner({
            variant: 'warning',
            title: labels.degradedTitle,
            message: res.warning || labels.degradedFallbackMsg,
          });
        } else {
          setBanner({
            variant: 'success',
            title: labels.successTitle,
            message: successMessage,
          });
        }
        triggerRefresh();
        onDataChanged?.();
      } catch (err) {
        showErrorBanner(err);
      } finally {
        setMutatingId(null);
      }
    },
    [
      labels.degradedFallbackMsg,
      labels.degradedTitle,
      labels.successTitle,
      onDataChanged,
      showErrorBanner,
      studioEditable,
      triggerRefresh,
    ]
  );

  const handleCancelSeance = async (seanceId: string) => {
    if (!studioEditable) return;
    setMutatingId(seanceId);
    setBanner(null);
    try {
      await apiRequest(`/seances/${encodeURIComponent(seanceId)}`, {
        method: 'DELETE',
      });
      if (selectedSeanceId === seanceId) {
        setSelectedSeanceId(null);
      }
      setBanner({
        variant: 'success',
        title: labels.successTitle,
        message: labels.seanceCancelledMsg,
      });
      triggerRefresh();
      onDataChanged?.();
    } catch (err) {
      showErrorBanner(err);
    } finally {
      setMutatingId(null);
    }
  };

  const handleExportIcs = async () => {
    if (!selectedEdtId) return;
    setExporting(true);
    setBanner(null);
    try {
      await apiDownloadBlob(`/edt/${encodeURIComponent(selectedEdtId)}/export.ics`, 'ittar-edt.ics');
      setBanner({
        variant: 'success',
        title: labels.successTitle,
        message: labels.exportSuccessMsg,
      });
    } catch (err) {
      showErrorBanner(err);
    } finally {
      setExporting(false);
    }
  };

  const handlePublishOrUnlock = async () => {
    if (!selectedEdt || !canUnlock) return;
    setTogglingLock(true);
    setBanner(null);
    try {
      if (isLocked) {
        await apiRequest(`/edt/${encodeURIComponent(selectedEdt.id)}/unlock`, {
          method: 'PATCH',
        });
        setBanner({
          variant: 'success',
          title: labels.successTitle,
          message: labels.edtUnlockedMsg,
        });
      } else {
        await apiRequest(`/edt/${encodeURIComponent(selectedEdt.id)}/publish`, {
          method: 'PATCH',
        });
        setDraftSlot(null);
        setSelectedSeanceId(null);
        setBanner({
          variant: 'success',
          title: labels.successTitle,
          message: labels.edtPublishedMsg,
        });
      }
      triggerRefresh();
      onDataChanged?.();
    } catch (err) {
      showErrorBanner(err);
    } finally {
      setTogglingLock(false);
    }
  };

  // Conflict preview helper during drag
  const getCellDragStatus = useCallback(
    (day: string, slot: string): { ok: boolean; conflictLabel?: string } => {
      if (!activeDrag) return { ok: true };
      const targetDay = day.toUpperCase();
      const targetSlot = normalizeSlot(slot);

      if (activeDrag.kind === 'MODULE') {
        const clash = allActiveSeances.some(
          (s) =>
            (s.jour_semaine ?? '').toUpperCase() === targetDay &&
            normalizeSlot(s.creneau_horaire ?? '') === targetSlot &&
            s.groupe_id === activeDrag.groupeId
        );
        return clash
          ? { ok: false, conflictLabel: `${labels.conflictCellPrefix}: ${labels.resources.GROUPE}` }
          : { ok: true };
      }

      if (activeDrag.kind === 'SEANCE') {
        const dragged = allActiveSeances.find((s) => s.id === activeDrag.seanceId);
        if (!dragged) return { ok: true };

        for (const other of allActiveSeances) {
          if (other.id === dragged.id) continue;
          if (
            (other.jour_semaine ?? '').toUpperCase() !== targetDay ||
            normalizeSlot(other.creneau_horaire ?? '') !== targetSlot
          ) {
            continue;
          }
          if (other.salle_code.trim().toUpperCase() === dragged.salle_code.trim().toUpperCase()) {
            return {
              ok: false,
              conflictLabel: `${labels.conflictCellPrefix}: ${labels.resources.SALLE}`,
            };
          }
          if (other.enseignant_id === dragged.enseignant_id) {
            return {
              ok: false,
              conflictLabel: `${labels.conflictCellPrefix}: ${labels.resources.ENSEIGNANT}`,
            };
          }
          if (other.groupe_id === dragged.groupe_id) {
            return {
              ok: false,
              conflictLabel: `${labels.conflictCellPrefix}: ${labels.resources.GROUPE}`,
            };
          }
        }
        return { ok: true };
      }

      return { ok: true };
    },
    [activeDrag, allActiveSeances, labels.conflictCellPrefix, labels.resources]
  );

  const assignTeacherToTarget = useCallback(
    (teacherId: string, target: { kind: 'draft' } | { kind: 'seance'; seanceId: string }) => {
      if (!studioEditable) return;
      if (target.kind === 'draft' && draftSlot) {
        const updated: DraftSlot = { ...draftSlot, teacherId };
        setDraftSlot(updated);
        if (updated.roomCode) {
          void persistDraftSlot(updated);
        } else {
          setStudioTab('rooms');
        }
      } else if (target.kind === 'seance') {
        void patchSeance(target.seanceId, { enseignant_id: teacherId }, labels.seanceUpdatedMsg);
      }
    },
    [draftSlot, labels.seanceUpdatedMsg, patchSeance, persistDraftSlot, studioEditable]
  );

  const assignRoomToTarget = useCallback(
    (roomCode: string, target: { kind: 'draft' } | { kind: 'seance'; seanceId: string }) => {
      if (!studioEditable) return;
      if (target.kind === 'draft' && draftSlot) {
        const updated: DraftSlot = { ...draftSlot, roomCode };
        setDraftSlot(updated);
        if (updated.teacherId) {
          void persistDraftSlot(updated);
        } else {
          setStudioTab('teachers');
        }
      } else if (target.kind === 'seance') {
        void patchSeance(target.seanceId, { salle_code: roomCode }, labels.seanceUpdatedMsg);
      }
    },
    [draftSlot, labels.seanceUpdatedMsg, patchSeance, persistDraftSlot, studioEditable]
  );

  const handleStartDrag = (e: React.DragEvent, payload: DragPayload, key: string) => {
    if (!studioEditable) return;
    setActiveDrag(payload);
    setDraggingKey(key);
    e.dataTransfer.effectAllowed = payload.kind === 'SEANCE' ? 'move' : 'copy';
    e.dataTransfer.setData(DND_MIME, JSON.stringify(payload));
    e.dataTransfer.setData('text/plain', JSON.stringify(payload));
  };

  const handleEndDrag = () => {
    setActiveDrag(null);
    setDraggingKey(null);
    setDragOverCellKey(null);
    setDragOverSeanceId(null);
    setDragOverDraftPart(null);
  };

  const handleDropOnCell = (e: React.DragEvent, day: string, slot: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverCellKey(null);
    setDraggingKey(null);
    if (!studioEditable) return;

    const payload = parseDragPayload(e.dataTransfer) ?? activeDrag;
    setActiveDrag(null);
    if (!payload) return;

    const normDay = day.toUpperCase();
    const normSlot = normalizeSlot(slot);

    if (payload.kind === 'MODULE') {
      setSelectedSeanceId(null);
      setSelectedCell({ day: normDay, slot: normSlot });
      setDraftSlot({
        day: normDay,
        slot: normSlot,
        moduleId: payload.moduleId,
        groupeId: payload.groupeId,
        type: payload.type,
        teacherId: null,
        roomCode: null,
      });
      setStudioTab('teachers');
      return;
    }

    if (payload.kind === 'SEANCE') {
      const existing = allActiveSeances.find((s) => s.id === payload.seanceId);
      if (!existing) return;
      if (
        (existing.jour_semaine ?? '').toUpperCase() === normDay &&
        normalizeSlot(existing.creneau_horaire ?? '') === normSlot
      ) {
        return;
      }
      setSelectedCell({ day: normDay, slot: normSlot });
      void patchSeance(
        existing.id,
        { jour_semaine: normDay, creneau_horaire: normSlot },
        labels.seanceMovedMsg
      );
      return;
    }

    if (
      draftSlot &&
      draftSlot.day.toUpperCase() === normDay &&
      normalizeSlot(draftSlot.slot) === normSlot
    ) {
      if (payload.kind === 'TEACHER') {
        assignTeacherToTarget(payload.teacherId, { kind: 'draft' });
      } else if (payload.kind === 'ROOM') {
        assignRoomToTarget(payload.roomCode, { kind: 'draft' });
      }
    }
  };

  const handleDropOnDraft = (e: React.DragEvent, preferredPart?: 'teacher' | 'room') => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverDraftPart(null);
    setDragOverCellKey(null);
    setDraggingKey(null);
    if (!studioEditable || !draftSlot) return;

    const payload = parseDragPayload(e.dataTransfer) ?? activeDrag;
    setActiveDrag(null);
    if (!payload) return;

    if (payload.kind === 'TEACHER' && (!preferredPart || preferredPart === 'teacher')) {
      assignTeacherToTarget(payload.teacherId, { kind: 'draft' });
    } else if (payload.kind === 'ROOM' && (!preferredPart || preferredPart === 'room')) {
      assignRoomToTarget(payload.roomCode, { kind: 'draft' });
    }
  };

  const handleDropOnSeanceCard = (e: React.DragEvent, seance: SeanceItem) => {
    if (!studioEditable) return;
    const payload = parseDragPayload(e.dataTransfer) ?? activeDrag;
    if (!payload) return;

    if (payload.kind === 'TEACHER') {
      e.preventDefault();
      e.stopPropagation();
      setDragOverSeanceId(null);
      setDraggingKey(null);
      setActiveDrag(null);
      setSelectedSeanceId(seance.id);
      assignTeacherToTarget(payload.teacherId, { kind: 'seance', seanceId: seance.id });
    } else if (payload.kind === 'ROOM') {
      e.preventDefault();
      e.stopPropagation();
      setDragOverSeanceId(null);
      setDraggingKey(null);
      setActiveDrag(null);
      setSelectedSeanceId(seance.id);
      assignRoomToTarget(payload.roomCode, { kind: 'seance', seanceId: seance.id });
    }
  };

  const handleClickModuleFallback = (mod: MetaModule) => {
    if (!studioEditable) return;
    const effectiveGroupeId = paletteGroupeId || allGroupsEntry?.id || meta?.groupes[0]?.id || '';
    if (!effectiveGroupeId) return;
    setSelectedSeanceId(null);
    setDraftSlot({
      day: focusedSlotContext.day,
      slot: focusedSlotContext.slot,
      moduleId: mod.id,
      groupeId: effectiveGroupeId,
      type: paletteType,
      teacherId: null,
      roomCode: null,
    });
    setStudioTab('teachers');
  };

  const handleClickTeacherFallback = (teacherId: string) => {
    if (!studioEditable) return;
    if (draftSlot) {
      assignTeacherToTarget(teacherId, { kind: 'draft' });
    } else if (selectedSeance) {
      assignTeacherToTarget(teacherId, { kind: 'seance', seanceId: selectedSeance.id });
    }
  };

  const handleClickRoomFallback = (roomCode: string) => {
    if (!studioEditable) return;
    if (draftSlot) {
      assignRoomToTarget(roomCode, { kind: 'draft' });
    } else if (selectedSeance) {
      assignRoomToTarget(roomCode, { kind: 'seance', seanceId: selectedSeance.id });
    }
  };

  const headingTitle = isTeacher
    ? labels.titleTeacher
    : isN1
      ? labels.titleChef
      : labels.titleDefault;

  const headingSubtitle = isTeacher
    ? labels.subtitleTeacher
    : isN1
      ? labels.subtitleChef
      : labels.subtitleDefault;

  const activeFilterGroupName = useMemo(() => {
    if (isTeacher) return labels.teacherPersonalPill;
    if (groupFilter === 'ALL') return labels.allGroups;
    const g = groupeMap.get(groupFilter);
    if (!g) return labels.allGroups;
    return g.code.toUpperCase() === ALL_GROUPS_CODE ? labels.allGroups : `${g.code} — ${g.nom}`;
  }, [groupFilter, groupeMap, isTeacher, labels.allGroups, labels.teacherPersonalPill]);

  const effectivePaletteGroupId =
    paletteGroupeId || allGroupsEntry?.id || meta?.groupes[0]?.id || '';

  return (
    <section
      dir={dir}
      className="w-full min-w-0 space-y-5 rounded-3xl border border-[#E5E5EA] bg-white p-4 sm:p-6 print:space-y-4 print:rounded-none print:border-none print:p-0 print:shadow-none"
    >
      {/* OFFICIAL PRINT / PDF HEADER (Rendered ONLY when exporting/printing PDF) */}
      <div className="hidden items-center justify-between gap-4 border-b-2 border-[#1D1D1F] pb-4 print:flex">
        <div className="shrink-0">
          <Image
            src="/ubma-logo.png"
            alt="UBMA Logo"
            width={68}
            height={68}
            unoptimized
            className="h-16 w-16 object-contain"
          />
        </div>

        <div className="min-w-0 flex-1 text-center">
          <div className="text-xs font-bold tracking-wide text-[#1D1D1F]">
            {labels.printUniName}
          </div>
          <div className="mt-0.5 text-[11px] font-medium text-[#6E6E73]">
            {selectedEdt?.departement_nom
              ? `${labels.printFacultyName} · ${selectedEdt.departement_nom}`
              : labels.printFacultyName}
          </div>
          <h1 className="mt-1.5 text-lg font-extrabold text-[#1D1D1F]">{labels.printDocTitle}</h1>
          <div className="mt-2 inline-flex flex-wrap items-center justify-center gap-3 rounded-full border border-[#E5E5EA] bg-[#FBFBFD] px-4 py-1 text-[11px] font-semibold text-[#1D1D1F]">
            <span>
              {labels.printSemesterLabel}:{' '}
              <strong className="font-mono text-[#00752E]">{selectedEdt?.semestre ?? 'S1'}</strong>
            </span>
            <span className="text-[#D1D5DB]">|</span>
            <span>
              {labels.printGroupLabel}:{' '}
              <strong className="text-[#1D1D1F]">{activeFilterGroupName}</strong>
            </span>
            <span className="text-[#D1D5DB]">|</span>
            <span>
              {labels.printYearLabel}:{' '}
              <strong className="font-mono text-[#1D1D1F]">{labels.printYearValue}</strong>
            </span>
          </div>
        </div>

        <div className="shrink-0">
          <Image
            src="/faculties/technology.png"
            alt="Faculty Logo"
            width={68}
            height={68}
            unoptimized
            className="h-16 w-16 object-contain"
          />
        </div>
      </div>

      {/* SCREEN HEADER & CLEAN CONTROLS (Hidden in Print/PDF) */}
      <div className="flex flex-col gap-4 border-b border-[#F0F0F5] pb-4 print:hidden">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#00752E]">
              <CalendarDays className="h-3.5 w-3.5 shrink-0" />
              <span>{labels.moduleTag}</span>
            </div>
            <h2 className="mt-1 text-lg font-bold tracking-tight text-[#1D1D1F] sm:text-xl">
              {headingTitle}
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[#6E6E73]">{headingSubtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => triggerRefresh()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#F5F5F7] px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] transition-colors hover:bg-[#EAEAEF]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${seancesLoading ? 'animate-spin' : ''}`} />
              <span>{labels.refresh}</span>
            </button>

            <button
              type="button"
              disabled={!selectedEdtId || exporting}
              onClick={() => void handleExportIcs()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF6EE] px-3.5 py-1.5 text-xs font-semibold text-[#00752E] transition-colors hover:bg-[#DCF1E3] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{exporting ? labels.exportingIcs : labels.exportIcs}</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#1D1D1F] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#3A3A3C]"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>{labels.printPdf}</span>
            </button>

            {canUnlock && selectedEdt && (
              <button
                type="button"
                disabled={togglingLock}
                onClick={() => void handlePublishOrUnlock()}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60 ${
                  isLocked
                    ? 'bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A]'
                    : 'bg-[#00752E] text-white hover:bg-[#005C24]'
                }`}
              >
                {isLocked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                <span>
                  {togglingLock
                    ? isLocked
                      ? labels.unlocking
                      : labels.publishing
                    : isLocked
                      ? labels.unlockEdt
                      : labels.publishLock}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Sub-Toolbar: EDT Picker + Group Filter Chips + Grid/List Segmented Toggle */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <select
              id="m1-edt-select"
              aria-label={labels.edtLabel}
              value={selectedEdtId}
              onChange={(e) => {
                setSelectedEdtId(e.target.value);
                setDraftSlot(null);
                setSelectedSeanceId(null);
              }}
              disabled={edts.length === 0}
              className="rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3.5 py-1.5 text-xs font-semibold text-[#1D1D1F] outline-none transition-colors focus:border-[#00752E]"
            >
              {edts.length === 0 ? (
                <option value="">{labels.noEdt}</option>
              ) : (
                edts.map((edt) => (
                  <option key={edt.id} value={edt.id}>
                    {edt.code} · {edt.semestre}
                    {edt.departement_nom ? ` — ${edt.departement_nom}` : ''}
                  </option>
                ))
              )}
            </select>

            {selectedEdt && (
              <StatusBadge variant={isLocked ? 'green' : 'orange'}>
                {isLocked ? labels.edtLockedStatus : labels.edtDraftStatus}
              </StatusBadge>
            )}

            {isTeacher ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF6EE] px-3 py-1 text-[11px] font-bold text-[#00752E]">
                <User className="h-3.5 w-3.5" />
                <span>{labels.teacherPersonalPill}</span>
              </span>
            ) : (
              <span className="rounded-full bg-[#F5F5F7] px-2.5 py-1 font-mono text-[11px] font-medium text-[#6E6E73]">
                {activeVisibleSeances.length} {labels.sessionsUnit}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isStudent && userGroupIds && userGroupIds.length > 0 && (
              <div className="inline-flex rounded-full bg-[#F5F5F7] p-0.5 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setOnlyMyGroups(false)}
                  className={`rounded-full px-3 py-1 transition-all ${
                    !onlyMyGroups ? 'bg-white font-semibold text-[#1D1D1F] shadow-xs' : 'text-[#6E6E73]'
                  }`}
                >
                  {labels.allSessions}
                </button>
                <button
                  type="button"
                  onClick={() => setOnlyMyGroups(true)}
                  className={`rounded-full px-3 py-1 transition-all ${
                    onlyMyGroups ? 'bg-[#00752E] font-semibold text-white shadow-xs' : 'text-[#6E6E73]'
                  }`}
                >
                  {labels.mySchedule}
                </button>
              </div>
            )}

            <div className="inline-flex rounded-full bg-[#F5F5F7] p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 transition-all ${
                  viewMode === 'grid'
                    ? 'bg-white font-semibold text-[#1D1D1F] shadow-xs'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                <CalendarDays className="h-3.5 w-3.5" />
                <span>{labels.gridView}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 transition-all ${
                  viewMode === 'table'
                    ? 'bg-white font-semibold text-[#1D1D1F] shadow-xs'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                <Table2 className="h-3.5 w-3.5" />
                <span>{labels.tableView}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Teacher Personal Summary OR Group Filter Strip */}
        {isTeacher ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-2xl bg-[#F5F5F7] px-3.5 py-2.5">
              <div className="text-[11px] font-medium text-[#6E6E73]">{labels.sessionsUnit}</div>
              <div className="mt-0.5 font-mono text-lg font-bold text-[#00752E]">
                {teacherStats.count}
              </div>
            </div>
            <div className="rounded-2xl bg-[#F5F5F7] px-3.5 py-2.5">
              <div className="text-[11px] font-medium text-[#6E6E73]">{labels.statHoursLabel}</div>
              <div className="mt-0.5 font-mono text-lg font-bold text-[#1D1D1F]">
                {teacherStats.hours}h
              </div>
            </div>
            <div className="rounded-2xl bg-[#F5F5F7] px-3.5 py-2.5">
              <div className="text-[11px] font-medium text-[#6E6E73]">{labels.statGroupsLabel}</div>
              <div className="mt-0.5 font-mono text-lg font-bold text-[#0284C7]">
                {teacherStats.distinctGroups}
              </div>
            </div>
            <div className="rounded-2xl bg-[#F5F5F7] px-3.5 py-2.5">
              <div className="text-[11px] font-medium text-[#6E6E73]">{labels.statModulesLabel}</div>
              <div className="mt-0.5 font-mono text-lg font-bold text-[#D97706]">
                {teacherStats.distinctModules}
              </div>
            </div>
          </div>
        ) : (
          meta &&
          specificGroupes.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setGroupFilter('ALL');
                  if (isN1 && allGroupsEntry) setPaletteGroupeId(allGroupsEntry.id);
                }}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                  groupFilter === 'ALL'
                    ? 'bg-[#1D1D1F] text-white'
                    : 'bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                {labels.allGroups}
              </button>
              {specificGroupes.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    setGroupFilter(g.id);
                    if (isN1) setPaletteGroupeId(g.id);
                  }}
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                    groupFilter === g.id
                      ? 'bg-[#00752E] text-white'
                      : 'bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  {g.code}
                </button>
              ))}
            </div>
          )
        )}
      </div>

      {/* Mode Degrade & Lock Notices (Hidden in Print) */}
      {isN1 && r13Offline && (
        <div className="flex items-start gap-2.5 rounded-2xl bg-[#FEF3C7]/80 px-4 py-2.5 text-xs text-[#92400E] print:hidden">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
          <p className="font-medium">{labels.r13OfflineNote}</p>
        </div>
      )}

      {isN1 && selectedEdt && isLocked && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#FEF3C7]/70 px-4 py-2.5 text-xs text-[#92400E] print:hidden">
          <div className="flex items-center gap-2 font-medium">
            <Lock className="h-4 w-4 shrink-0 text-[#D97706]" />
            <span>{labels.lockedStudioBanner}</span>
          </div>
          <button
            type="button"
            disabled={togglingLock}
            onClick={() => void handlePublishOrUnlock()}
            className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#92400E] shadow-2xs hover:bg-[#FEF3C7]"
          >
            <Unlock className="h-3 w-3" />
            <span>{labels.unlockEdt}</span>
          </button>
        </div>
      )}

      {/* Feedback Toast Banner (Hidden in Print) */}
      {banner && (
        <div
          role="alert"
          className={`flex items-start justify-between gap-3 rounded-2xl px-4 py-3 text-xs print:hidden ${
            banner.variant === 'error'
              ? 'bg-[#FDECEB] text-[#991B1B]'
              : banner.variant === 'warning'
                ? 'bg-[#FEF3C7] text-[#92400E]'
                : 'bg-[#EAF6EE] text-[#005C24]'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {banner.variant === 'error' ? (
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#DC220B]" />
            ) : banner.variant === 'warning' ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#00752E]" />
            )}
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2 font-bold">
                <span>{banner.title}</span>
                {banner.resource && (
                  <span className="rounded-full bg-white/80 px-2 py-0.5 font-mono text-[10px]">
                    {formatResourceLabel(banner.resource)}
                  </span>
                )}
              </div>
              <p className="leading-relaxed">{banner.message}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            aria-label="Close"
            className="rounded-lg p-1 opacity-70 transition-opacity hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Loading / Error State */}
      {initialLoading || seancesLoading ? (
        <div className="flex flex-col items-center justify-center rounded-3xl bg-[#FBFBFD] py-16 text-center print:hidden">
          <RefreshCw className="h-6 w-6 animate-spin text-[#00752E]" />
          <p className="mt-3 text-xs font-medium text-[#6E6E73]">{labels.loadingText}</p>
        </div>
      ) : loadError ? (
        <div className="flex flex-col items-center justify-center rounded-3xl bg-[#FDECEB]/60 py-12 text-center print:hidden">
          <ShieldAlert className="h-6 w-6 text-[#DC220B]" />
          <p className="mt-2 text-sm font-bold text-[#991B1B]">{labels.loadErrorTitle}</p>
          <p className="mt-1 max-w-md text-xs text-[#991B1B]/85">{loadError}</p>
          <button
            type="button"
            onClick={() => triggerRefresh()}
            className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#DC220B] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#B91C1C]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{labels.retry}</span>
          </button>
        </div>
      ) : (
        <>
          {/* MAIN INTERACTIVE STUDIO (Always rendered in Print for official PDF output) */}
          <div
            className={`grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start ${
              viewMode === 'table' ? 'hidden print:grid' : ''
            } print:block`}
          >
            {/* CLEAN APPLE SIDEBAR WITH SEGMENTED TAB BAR (N1 Unlocked Only, Hidden in Print) */}
            {studioEditable && meta && (
              <aside className="rounded-3xl border border-[#E5E5EA] bg-[#FBFBFD] p-4 lg:sticky lg:top-20 lg:col-span-4 print:hidden">
                {/* Focused Slot Pill */}
                <div className="flex items-center justify-between gap-2 pb-3">
                  <span className="text-[11px] font-semibold text-[#6E6E73]">
                    {selectedSeance ? labels.editingExistingLabel : labels.activeSlotLabel}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF6EE] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#00752E]">
                      <Clock className="h-3 w-3" />
                      {formatDayLabel(focusedSlotContext.day)} · {focusedSlotContext.slot}
                    </span>
                    {selectedSeance && (
                      <button
                        type="button"
                        onClick={() => setSelectedSeanceId(null)}
                        className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#DC220B] shadow-2xs hover:bg-[#FDECEB]"
                      >
                        {labels.clearSelection}
                      </button>
                    )}
                  </div>
                </div>

                {/* Apple Segmented Tab Bar */}
                <div
                  role="tablist"
                  className="grid grid-cols-3 rounded-2xl bg-[#EAEAEF]/80 p-1 text-xs font-semibold"
                >
                  {(
                    [
                      {
                        id: 'modules' as const,
                        label: labels.tabModules,
                        icon: BookOpen,
                        count: null,
                      },
                      {
                        id: 'teachers' as const,
                        label: labels.tabTeachers,
                        icon: User,
                        count: slotAvailability.availableTeachers.length,
                      },
                      {
                        id: 'rooms' as const,
                        label: labels.tabRooms,
                        icon: Building2,
                        count: slotAvailability.availableRooms.length,
                      },
                    ] as const
                  ).map((tab) => {
                    const isActive = studioTab === tab.id;
                    const Icon = tab.icon;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setStudioTab(tab.id)}
                        className={`relative flex items-center justify-center gap-1 rounded-xl px-2 py-2 transition-colors ${
                          isActive ? 'text-[#1D1D1F]' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                        }`}
                      >
                        {isActive && (
                          <motion.span
                            layoutId="m1-studio-tab-pill"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-xl bg-white shadow-xs"
                          />
                        )}
                        <span className="relative z-10 flex items-center gap-1">
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate text-[11px]">{tab.label}</span>
                          {tab.count !== null && (
                            <span
                              className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] font-bold ${
                                isActive
                                  ? 'bg-[#EAF6EE] text-[#00752E]'
                                  : 'bg-white/70 text-[#6E6E73]'
                              }`}
                            >
                              {tab.count}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Tab Panel Content with Lightweight Smooth Transition */}
                <div className="mt-3.5">
                  <AnimatePresence mode="wait" initial={false}>
                    {studioTab === 'modules' && (
                      <motion.div
                        key="tab-modules"
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.14 }}
                        className="space-y-3"
                      >
                        {/* Group & Type Selector */}
                        <div className="space-y-2 rounded-2xl bg-white p-3">
                          <div>
                            <label
                              htmlFor="studio-group-select"
                              className="mb-1 block text-[11px] font-semibold text-[#6E6E73]"
                            >
                              {labels.groupSelectLabel}
                            </label>
                            <select
                              id="studio-group-select"
                              value={effectivePaletteGroupId}
                              onChange={(e) => setPaletteGroupeId(e.target.value)}
                              className="w-full rounded-xl bg-[#F5F5F7] px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] outline-none focus:ring-2 focus:ring-[#00752E]/30"
                            >
                              {allGroupsEntry && (
                                <option value={allGroupsEntry.id}>★ {labels.allGroups}</option>
                              )}
                              {specificGroupes.map((g) => (
                                <option key={g.id} value={g.id}>
                                  {g.code} — {g.nom}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <span className="text-[11px] font-semibold text-[#6E6E73]">
                              {labels.typeSelectLabel}
                            </span>
                            <div className="inline-flex rounded-full bg-[#F5F5F7] p-0.5">
                              {SEANCE_TYPES.map((t) => (
                                <button
                                  key={t}
                                  type="button"
                                  onClick={() => setPaletteType(t)}
                                  className={`rounded-full px-3 py-1 font-mono text-[11px] font-bold transition-colors ${
                                    paletteType === t
                                      ? getTypePillClass(t)
                                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                                  }`}
                                >
                                  {t}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* Draggable Modules List */}
                        <div className="max-h-72 space-y-1.5 overflow-y-auto pe-1">
                          {meta.modules.map((mod) => {
                            const itemKey = `mod-${mod.id}`;
                            const isBeingDragged = draggingKey === itemKey;
                            return (
                              <button
                                key={mod.id}
                                type="button"
                                draggable
                                onDragStart={(e) =>
                                  handleStartDrag(
                                    e,
                                    {
                                      kind: 'MODULE',
                                      moduleId: mod.id,
                                      type: paletteType,
                                      groupeId: effectivePaletteGroupId,
                                    },
                                    itemKey
                                  )
                                }
                                onDragEnd={handleEndDrag}
                                onClick={() => handleClickModuleFallback(mod)}
                                className={`group flex w-full cursor-grab items-center gap-2.5 rounded-2xl bg-white px-3 py-2.5 text-start transition-[transform,opacity,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.98] active:cursor-grabbing ${
                                  isBeingDragged
                                    ? 'scale-[0.96] opacity-55 ring-2 ring-[#00752E]/40'
                                    : ''
                                }`}
                              >
                                <GripVertical className="h-4 w-4 shrink-0 text-[#C7C7CC] transition-colors group-hover:text-[#00752E]" />
                                <span
                                  className={`shrink-0 rounded-lg px-2 py-0.5 font-mono text-[10px] font-bold ${getTypePillClass(
                                    paletteType
                                  )}`}
                                >
                                  {paletteType}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-xs font-bold text-[#1D1D1F]">
                                    {mod.nom ?? mod.intitule ?? mod.code}
                                  </div>
                                  <div className="font-mono text-[10px] text-[#6E6E73]">
                                    {mod.code} · {formatGroupLabel(effectivePaletteGroupId)}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </motion.div>
                    )}

                    {studioTab === 'teachers' && (
                      <motion.div
                        key="tab-teachers"
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.14 }}
                        className="space-y-2.5"
                      >
                        {slotAvailability.busyTeachersCount > 0 && (
                          <div className="flex items-center justify-end text-[11px] font-medium text-[#6E6E73]">
                            <span>
                              {slotAvailability.busyTeachersCount} {labels.busyTeachersNote}
                            </span>
                          </div>
                        )}

                        {slotAvailability.availableTeachers.length === 0 ? (
                          <div className="rounded-2xl bg-[#FDECEB]/65 p-4 text-center text-xs font-medium text-[#991B1B]">
                            {labels.noAvailableTeachers}
                          </div>
                        ) : (
                          <div className="max-h-80 space-y-1.5 overflow-y-auto pe-1">
                            {slotAvailability.availableTeachers.map((teacher) => {
                              const theme = getTeacherTheme(teacher.id);
                              const itemKey = `teacher-${teacher.id}`;
                              const isBeingDragged = draggingKey === itemKey;
                              const isAssigned =
                                draftSlot?.teacherId === teacher.id ||
                                selectedSeance?.enseignant_id === teacher.id;

                              return (
                                <button
                                  key={teacher.id}
                                  type="button"
                                  draggable
                                  onDragStart={(e) =>
                                    handleStartDrag(
                                      e,
                                      { kind: 'TEACHER', teacherId: teacher.id },
                                      itemKey
                                    )
                                  }
                                  onDragEnd={handleEndDrag}
                                  onClick={() => handleClickTeacherFallback(teacher.id)}
                                  className={`group flex w-full cursor-grab items-center gap-2.5 rounded-2xl px-3 py-2.5 text-start transition-[transform,opacity,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.98] active:cursor-grabbing ${
                                    isAssigned
                                      ? `${theme.bg} ring-2 ${theme.ring}`
                                      : 'bg-white'
                                  } ${isBeingDragged ? 'scale-[0.96] opacity-55 ring-2 ring-[#00752E]/40' : ''}`}
                                >
                                  <GripVertical className="h-4 w-4 shrink-0 text-[#C7C7CC] group-hover:text-[#00752E]" />
                                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${theme.dot}`} />
                                  <span className="min-w-0 flex-1 truncate text-xs font-semibold text-[#1D1D1F]">
                                    {teacher.nom_complet}
                                  </span>
                                  {isAssigned && (
                                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#00752E]" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </motion.div>
                    )}

                    {studioTab === 'rooms' && (
                      <motion.div
                        key="tab-rooms"
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.14 }}
                        className="space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#6E6E73]">
                          <span>
                            {slotAvailability.occupiedRoomsCount} {labels.occupiedRoomsNote}
                          </span>
                          {slotAvailability.maintenanceRoomsCount > 0 && (
                            <label className="flex cursor-pointer items-center gap-1.5">
                              <input
                                type="checkbox"
                                checked={showMaintenanceRooms}
                                onChange={(e) => setShowMaintenanceRooms(e.target.checked)}
                                className="h-3.5 w-3.5 rounded border-[#E5E5EA] text-[#00752E] focus:ring-[#00752E]"
                              />
                              <span>
                                {labels.showMaintToggle} ({slotAvailability.maintenanceRoomsCount})
                              </span>
                            </label>
                          )}
                        </div>

                        {slotAvailability.selectableRooms.length === 0 ? (
                          <div className="rounded-2xl bg-[#FDECEB]/65 p-4 text-center text-xs font-medium text-[#991B1B]">
                            {labels.noAvailableRooms}
                          </div>
                        ) : (
                          <div className="max-h-80 space-y-1.5 overflow-y-auto pe-1">
                            {slotAvailability.selectableRooms.map((room) => {
                              const inMaint = isRoomInMaintenance(room);
                              const itemKey = `room-${room.code}`;
                              const isBeingDragged = draggingKey === itemKey;
                              const isAssigned =
                                draftSlot?.roomCode?.toUpperCase() === room.code.toUpperCase() ||
                                selectedSeance?.salle_code.toUpperCase() === room.code.toUpperCase();

                              return (
                                <button
                                  key={room.code}
                                  type="button"
                                  draggable
                                  onDragStart={(e) =>
                                    handleStartDrag(
                                      e,
                                      { kind: 'ROOM', roomCode: room.code },
                                      itemKey
                                    )
                                  }
                                  onDragEnd={handleEndDrag}
                                  onClick={() => handleClickRoomFallback(room.code)}
                                  className={`group flex w-full cursor-grab items-center justify-between gap-2 rounded-2xl px-3 py-2.5 text-start transition-[transform,opacity,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.98] active:cursor-grabbing ${
                                    inMaint
                                      ? 'bg-[#FDECEB]/80 text-[#991B1B]'
                                      : isAssigned
                                        ? 'bg-[#E0F2FE] ring-2 ring-[#0284C7]/35'
                                        : 'bg-white text-[#1D1D1F]'
                                  } ${isBeingDragged ? 'scale-[0.96] opacity-55 ring-2 ring-[#0284C7]/40' : ''}`}
                                >
                                  <div className="flex min-w-0 items-center gap-2">
                                    <GripVertical className="h-4 w-4 shrink-0 text-[#C7C7CC] group-hover:text-[#0284C7]" />
                                    {inMaint ? (
                                      <Wrench className="h-3.5 w-3.5 shrink-0 text-[#DC220B]" />
                                    ) : (
                                      <Building2 className="h-3.5 w-3.5 shrink-0 text-[#0284C7]" />
                                    )}
                                    <div className="min-w-0">
                                      <div className="font-mono text-xs font-bold">{room.code}</div>
                                      <div className="truncate text-[10px] text-[#6E6E73]">
                                        {room.nom}
                                      </div>
                                    </div>
                                  </div>
                                  <span className="shrink-0 rounded-full bg-[#F5F5F7] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#6E6E73]">
                                    {inMaint
                                      ? labels.maintenanceShort
                                      : `${room.capacite} ${labels.seatsUnit}`}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </aside>
            )}

            {/* SINGLE-BORDER APPLE TIMETABLE MATRIX */}
            <div
              className={`${
                studioEditable ? 'min-w-0 lg:col-span-8' : 'min-w-0 lg:col-span-12'
              } print:w-full`}
            >
              {activeVisibleSeances.length === 0 && !draftSlot && !studioEditable ? (
                <div className="rounded-3xl border border-[#E5E5EA] bg-[#FBFBFD] py-14 text-center text-xs text-[#6E6E73]">
                  {isTeacher ? labels.noTeacherSessions : labels.noSessionsEdt}
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Single Outer Rounded Container */}
                  <div className="overflow-x-auto rounded-3xl border border-[#E5E5EA] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.03)] print:overflow-visible print:rounded-2xl print:shadow-none">
                    <div className="min-w-[760px] divide-y divide-[#F0F0F5] print:min-w-0">
                      {/* Header Row */}
                      <div
                        className="grid divide-x divide-[#F0F0F5] bg-[#FBFBFD] rtl:divide-x-reverse"
                        style={{
                          gridTemplateColumns: `104px repeat(${gridDays.length}, minmax(130px, 1fr))`,
                        }}
                      >
                        <div className="flex items-center justify-center px-2 py-3 font-mono text-[11px] font-semibold text-[#6E6E73]">
                          {labels.timeHeader}
                        </div>
                        {gridDays.map((day) => {
                          const isDayFocused =
                            studioEditable && focusedSlotContext.day === day.toUpperCase();
                          return (
                            <div
                              key={day}
                              className={`flex items-center justify-center px-3 py-3 text-xs font-bold transition-colors ${
                                isDayFocused
                                  ? 'bg-[#F3FAF5] text-[#00752E]'
                                  : 'text-[#1D1D1F]'
                              }`}
                            >
                              {formatDayLabel(day)}
                            </div>
                          );
                        })}
                      </div>

                      {/* Time Slot Rows */}
                      {gridSlots.map((slot) => (
                        <div
                          key={slot}
                          className="grid divide-x divide-[#F0F0F5] rtl:divide-x-reverse"
                          style={{
                            gridTemplateColumns: `104px repeat(${gridDays.length}, minmax(130px, 1fr))`,
                          }}
                        >
                          {/* Time Column */}
                          <div
                            className={`flex flex-col items-center justify-center px-2 py-3 text-center font-mono text-[11px] font-bold transition-colors ${
                              studioEditable && focusedSlotContext.slot === slot
                                ? 'bg-[#F3FAF5] text-[#00752E]'
                                : 'bg-[#FBFBFD]/60 text-[#6E6E73]'
                            }`}
                          >
                            {slot}
                          </div>

                          {/* Day x Slot Cells */}
                          {gridDays.map((day) => {
                            const cellKey = `${day}::${slot}`;
                            const cellSeances = activeVisibleSeances.filter(
                              (s) =>
                                (s.jour_semaine ?? '').toUpperCase() === day &&
                                normalizeSlot(s.creneau_horaire ?? '') === slot
                            );
                            const hasDraftHere =
                              Boolean(draftSlot) &&
                              draftSlot?.day.toUpperCase() === day &&
                              normalizeSlot(draftSlot?.slot ?? '') === slot;
                            const isCellFocused =
                              studioEditable &&
                              !selectedSeanceId &&
                              focusedSlotContext.day === day &&
                              focusedSlotContext.slot === slot;
                            const isDragHovered = dragOverCellKey === cellKey;
                            const dragCheck = isDragHovered
                              ? getCellDragStatus(day, slot)
                              : { ok: true };

                            const cellStateClass = isDragHovered
                              ? dragCheck.ok
                                ? 'bg-[#00752E]/[0.06] ring-2 ring-inset ring-[#00752E]/50'
                                : 'bg-[#DC220B]/[0.06] ring-2 ring-inset ring-[#DC220B]/50'
                              : isCellFocused
                                ? 'bg-[#00752E]/[0.025] ring-1 ring-inset ring-[#00752E]/35'
                                : 'bg-white';

                            return (
                              <div
                                key={cellKey}
                                onClick={() => {
                                  if (!studioEditable) return;
                                  setSelectedSeanceId(null);
                                  setSelectedCell({ day, slot });
                                }}
                                onDragOver={(e) => {
                                  if (!studioEditable) return;
                                  e.preventDefault();
                                  setDragOverCellKey((prev) => (prev === cellKey ? prev : cellKey));
                                }}
                                onDragLeave={() => {
                                  setDragOverCellKey((prev) => (prev === cellKey ? null : prev));
                                }}
                                onDrop={(e) => handleDropOnCell(e, day, slot)}
                                className={`group/cell relative flex min-h-[104px] flex-col gap-1.5 p-2 transition-[background-color,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${cellStateClass} ${
                                  studioEditable ? 'cursor-pointer' : ''
                                } print:min-h-[82px] print:p-1.5`}
                              >
                                {/* Drop Preview Pill */}
                                {isDragHovered && activeDrag && (
                                  <div
                                    className={`rounded-full px-2 py-0.5 text-center text-[10px] font-bold ${
                                      dragCheck.ok
                                        ? 'bg-[#00752E] text-white'
                                        : 'bg-[#DC220B] text-white'
                                    }`}
                                  >
                                    {dragCheck.ok
                                      ? activeDrag.kind === 'SEANCE'
                                        ? labels.dropHereMove
                                        : labels.dropCellHint
                                      : dragCheck.conflictLabel}
                                  </div>
                                )}

                                {/* De-cluttered Session Cards (Teacher Color + Type Badge) */}
                                {cellSeances.map((seance) => {
                                  const tTheme = getTeacherTheme(seance.enseignant_id);
                                  const isSelected = selectedSeanceId === seance.id;
                                  const isCardDropHover = dragOverSeanceId === seance.id;
                                  const isMutating = mutatingId === seance.id;
                                  const isBeingDragged = draggingKey === `seance-${seance.id}`;
                                  const showGroupChip =
                                    isTeacher ||
                                    groupFilter === 'ALL' ||
                                    (seance.groupe_code ?? '').toUpperCase() === ALL_GROUPS_CODE;

                                  return (
                                    <div
                                      key={seance.id}
                                      draggable={studioEditable}
                                      onDragStart={(e) => {
                                        e.stopPropagation();
                                        handleStartDrag(
                                          e,
                                          { kind: 'SEANCE', seanceId: seance.id },
                                          `seance-${seance.id}`
                                        );
                                      }}
                                      onDragEnd={handleEndDrag}
                                      onDragOver={(e) => {
                                        if (!studioEditable) return;
                                        if (
                                          activeDrag?.kind === 'TEACHER' ||
                                          activeDrag?.kind === 'ROOM'
                                        ) {
                                          e.preventDefault();
                                          e.stopPropagation();
                                          setDragOverSeanceId((prev) =>
                                            prev === seance.id ? prev : seance.id
                                          );
                                        }
                                      }}
                                      onDragLeave={() => {
                                        setDragOverSeanceId((prev) =>
                                          prev === seance.id ? null : prev
                                        );
                                      }}
                                      onDrop={(e) => handleDropOnSeanceCard(e, seance)}
                                      onClick={(e) => {
                                        if (!studioEditable) return;
                                        e.stopPropagation();
                                        setSelectedSeanceId(isSelected ? null : seance.id);
                                      }}
                                      className={`group/card relative overflow-hidden rounded-2xl px-2.5 py-2 transition-[transform,opacity,box-shadow] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                                        tTheme.bg
                                      } ${
                                        isCardDropHover
                                          ? 'ring-2 ring-[#00752E] shadow-sm'
                                          : isSelected
                                            ? 'ring-2 ring-[#1D1D1F]/35 shadow-sm'
                                            : `ring-1 ring-inset ${tTheme.ring}`
                                      } ${
                                        studioEditable
                                          ? 'cursor-grab hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.98] active:cursor-grabbing'
                                          : ''
                                      } ${isBeingDragged ? 'scale-[0.96] opacity-50' : ''} ${
                                        isMutating ? 'opacity-50' : ''
                                      } print:rounded-xl print:px-2 print:py-1.5`}
                                    >
                                      {/* Teacher Accent Strip */}
                                      <span
                                        className={`absolute inset-y-0 start-0 w-1 ${tTheme.bar}`}
                                      />

                                      <div className="ps-1.5">
                                        {/* Line 1: Type Pill + Module Code + Hover Cancel */}
                                        <div className="flex items-center justify-between gap-1">
                                          <div className="flex min-w-0 items-center gap-1.5">
                                            <span
                                              className={`shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[9px] font-bold ${getTypePillClass(
                                                seance.type
                                              )}`}
                                            >
                                              {seance.type}
                                            </span>
                                            <span
                                              className={`truncate font-mono text-[10px] font-bold ${tTheme.text}`}
                                            >
                                              {seance.module_code ?? seance.module_id}
                                            </span>
                                          </div>

                                          {studioEditable && (
                                            <button
                                              type="button"
                                              disabled={isMutating}
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                void handleCancelSeance(seance.id);
                                              }}
                                              aria-label={labels.cancelSeance}
                                              className="rounded-md p-0.5 text-[#9CA3AF] opacity-0 transition-opacity hover:bg-white hover:text-[#DC220B] group-hover/card:opacity-100 print:hidden"
                                            >
                                              <Trash2 className="h-3 w-3" />
                                            </button>
                                          )}
                                        </div>

                                        {/* Line 2: Clean Module Name */}
                                        <div className="mt-1 line-clamp-1 text-[11px] font-bold text-[#1D1D1F]">
                                          {seance.module_nom ?? seance.module_code}
                                        </div>

                                        {/* Line 3: Compact Teacher · Room · Optional Group */}
                                        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] text-[#4B5563]">
                                          {!isTeacher && (
                                            <span className="inline-flex max-w-[115px] items-center gap-1 truncate font-medium">
                                              <span
                                                className={`h-1.5 w-1.5 shrink-0 rounded-full ${tTheme.dot}`}
                                              />
                                              <span className="truncate">
                                                {seance.enseignant_nom ?? seance.enseignant_id}
                                              </span>
                                            </span>
                                          )}
                                          <span className="font-mono font-semibold text-[#1D1D1F]">
                                            {seance.salle_code}
                                          </span>
                                          {showGroupChip && (
                                            <span className="rounded bg-white/80 px-1 font-mono text-[9px] font-bold text-[#6E6E73]">
                                              {formatGroupLabel(
                                                seance.groupe_id,
                                                seance.groupe_code
                                              )}
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}

                                {/* Interactive Draft Card Inside Cell */}
                                {hasDraftHere && draftSlot && (
                                  <div
                                    onClick={(e) => e.stopPropagation()}
                                    onDragOver={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                    }}
                                    onDrop={(e) => handleDropOnDraft(e)}
                                    className="rounded-2xl bg-[#F3FAF5] p-2.5 ring-2 ring-dashed ring-[#00752E]/60 transition-all print:hidden"
                                  >
                                    <div className="flex items-center justify-between gap-1">
                                      <div className="flex min-w-0 items-center gap-1.5">
                                        <span
                                          className={`shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[9px] font-bold ${getTypePillClass(
                                            draftSlot.type
                                          )}`}
                                        >
                                          {draftSlot.type}
                                        </span>
                                        <span className="truncate font-mono text-[10px] font-bold text-[#00752E]">
                                          {moduleMap.get(draftSlot.moduleId)?.code ??
                                            labels.draftTitle}
                                        </span>
                                      </div>
                                      <button
                                        type="button"
                                        disabled={savingDraft}
                                        onClick={() => setDraftSlot(null)}
                                        className="rounded-md p-0.5 text-[#6E6E73] hover:bg-white hover:text-[#DC220B]"
                                      >
                                        <X className="h-3.5 w-3.5" />
                                      </button>
                                    </div>

                                    {/* Inline Group Picker (All Groups or Single Group) */}
                                    <select
                                      value={draftSlot.groupeId}
                                      onChange={(e) =>
                                        setDraftSlot((prev) =>
                                          prev ? { ...prev, groupeId: e.target.value } : null
                                        )
                                      }
                                      className="mt-1.5 w-full rounded-lg bg-white px-2 py-1 text-[10px] font-semibold text-[#1D1D1F] outline-none ring-1 ring-[#E5E5EA]"
                                    >
                                      {allGroupsEntry && (
                                        <option value={allGroupsEntry.id}>★ {labels.allGroups}</option>
                                      )}
                                      {specificGroupes.map((g) => (
                                        <option key={g.id} value={g.id}>
                                          {g.code}
                                        </option>
                                      ))}
                                    </select>

                                    {savingDraft ? (
                                      <div className="mt-2 flex items-center justify-center gap-1.5 rounded-xl bg-white py-1.5 text-[10px] font-bold text-[#00752E]">
                                        <RefreshCw className="h-3 w-3 animate-spin" />
                                        <span>{labels.savingDraft}</span>
                                      </div>
                                    ) : (
                                      <div className="mt-2 space-y-1">
                                        {/* Teacher Drop Slot */}
                                        <div
                                          onDragOver={(e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            setDragOverDraftPart((prev) =>
                                              prev === 'teacher' ? prev : 'teacher'
                                            );
                                          }}
                                          onDragLeave={() => {
                                            setDragOverDraftPart((prev) =>
                                              prev === 'teacher' ? null : prev
                                            );
                                          }}
                                          onDrop={(e) => handleDropOnDraft(e, 'teacher')}
                                          className={`flex items-center justify-between gap-1 rounded-xl px-2 py-1 text-[10px] transition-colors ${
                                            dragOverDraftPart === 'teacher'
                                              ? 'bg-[#EAF6EE] font-bold text-[#00752E] ring-1 ring-[#00752E]'
                                              : draftSlot.teacherId
                                                ? 'bg-white font-semibold text-[#005C24]'
                                                : 'bg-white/70 text-[#6E6E73]'
                                          }`}
                                        >
                                          <span className="flex min-w-0 items-center gap-1 truncate">
                                            <User className="h-3 w-3 shrink-0 text-[#00752E]" />
                                            <span className="truncate">
                                              {draftSlot.teacherId
                                                ? (teacherMap.get(draftSlot.teacherId)
                                                    ?.nom_complet ?? draftSlot.teacherId)
                                                : labels.dropTeacherPlaceholder}
                                            </span>
                                          </span>
                                          {draftSlot.teacherId && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setDraftSlot((prev) =>
                                                  prev ? { ...prev, teacherId: null } : null
                                                )
                                              }
                                              className="text-[#9CA3AF] hover:text-[#DC220B]"
                                            >
                                              <X className="h-3 w-3" />
                                            </button>
                                          )}
                                        </div>

                                        {/* Room Drop Slot */}
                                        <div
                                          onDragOver={(e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            setDragOverDraftPart((prev) =>
                                              prev === 'room' ? prev : 'room'
                                            );
                                          }}
                                          onDragLeave={() => {
                                            setDragOverDraftPart((prev) =>
                                              prev === 'room' ? null : prev
                                            );
                                          }}
                                          onDrop={(e) => handleDropOnDraft(e, 'room')}
                                          className={`flex items-center justify-between gap-1 rounded-xl px-2 py-1 text-[10px] transition-colors ${
                                            dragOverDraftPart === 'room'
                                              ? 'bg-[#E0F2FE] font-bold text-[#0369A1] ring-1 ring-[#0284C7]'
                                              : draftSlot.roomCode
                                                ? 'bg-white font-semibold text-[#075985]'
                                                : 'bg-white/70 text-[#6E6E73]'
                                          }`}
                                        >
                                          <span className="flex min-w-0 items-center gap-1 truncate font-mono">
                                            <Building2 className="h-3 w-3 shrink-0 text-[#0284C7]" />
                                            <span className="truncate">
                                              {draftSlot.roomCode
                                                ? `${draftSlot.roomCode} · ${
                                                    roomMap.get(draftSlot.roomCode.toUpperCase())
                                                      ?.nom ?? ''
                                                  }`
                                                : labels.dropRoomPlaceholder}
                                            </span>
                                          </span>
                                          {draftSlot.roomCode && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setDraftSlot((prev) =>
                                                  prev ? { ...prev, roomCode: null } : null
                                                )
                                              }
                                              className="text-[#9CA3AF] hover:text-[#DC220B]"
                                            >
                                              <X className="h-3 w-3" />
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                )}

                                {/* Subtle Empty Hint on Hover Only */}
                                {cellSeances.length === 0 &&
                                  !hasDraftHere &&
                                  studioEditable &&
                                  !isDragHovered && (
                                    <div className="flex flex-1 items-center justify-center text-[10px] font-medium text-[#C7C7CC] opacity-0 transition-opacity group-hover/cell:opacity-100 print:hidden">
                                      {labels.dropCellHint}
                                    </div>
                                  )}
                              </div>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Clean Color Legend (Types CM/TD/TP + Per-Teacher Colors — Included in PDF!) */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FBFBFD] px-4 py-2.5 text-[11px] print:border print:border-[#E5E5EA] print:bg-white">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#1D1D1F]">
                        <span className="rounded px-1.5 py-0.5 font-mono text-[9px] font-bold bg-[#00752E] text-white">
                          CM
                        </span>
                        <span>{labels.typeCM}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#1D1D1F]">
                        <span className="rounded px-1.5 py-0.5 font-mono text-[9px] font-bold bg-[#0284C7] text-white">
                          TD
                        </span>
                        <span>{labels.typeTD}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#1D1D1F]">
                        <span className="rounded px-1.5 py-0.5 font-mono text-[9px] font-bold bg-[#D97706] text-white">
                          TP
                        </span>
                        <span>{labels.typeTP}</span>
                      </span>
                    </div>

                    {!isTeacher && visibleTeachersLegend.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-semibold text-[#6E6E73]">{labels.legendTeachers}</span>
                        {visibleTeachersLegend.map((item) => (
                          <span
                            key={item.id}
                            className="inline-flex items-center gap-1.5 font-medium text-[#1D1D1F]"
                          >
                            <span className={`h-2.5 w-2.5 rounded-full ${item.theme.dot}`} />
                            <span>{item.name}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* DETAILED TABLE VIEW (Screen Only; Print always exports the official Grid) */}
          {viewMode === 'table' && (
            <div className="space-y-3 print:hidden">
              {cancelledCount > 0 && (
                <div className="flex items-center justify-end">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#6E6E73]">
                    <input
                      type="checkbox"
                      checked={showCancelled}
                      onChange={(e) => setShowCancelled(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-[#E5E5EA] text-[#00752E] focus:ring-[#00752E]"
                    />
                    <span>
                      {labels.showCancelled} ({cancelledCount})
                    </span>
                  </label>
                </div>
              )}

              {tableVisibleSeances.length === 0 ? (
                <div className="rounded-3xl border border-[#E5E5EA] bg-[#FBFBFD] py-12 text-center text-xs text-[#6E6E73]">
                  {isTeacher ? labels.noTeacherSessions : labels.noSessionsEdt}
                </div>
              ) : (
                <div className="overflow-x-auto rounded-3xl border border-[#E5E5EA]">
                  <table className="min-w-full divide-y divide-[#F0F0F5] text-start text-xs">
                    <thead className="bg-[#FBFBFD] text-[11px] font-bold text-[#6E6E73]">
                      <tr>
                        <th className="px-4 py-3 text-start">{labels.colDay}</th>
                        <th className="px-4 py-3 text-start">{labels.colTime}</th>
                        <th className="px-4 py-3 text-start">{labels.colType}</th>
                        <th className="px-4 py-3 text-start">{labels.colModule}</th>
                        <th className="px-4 py-3 text-start">{labels.colGroup}</th>
                        {!isTeacher && (
                          <th className="px-4 py-3 text-start">{labels.colTeacher}</th>
                        )}
                        <th className="px-4 py-3 text-start">{labels.colRoom}</th>
                        <th className="px-4 py-3 text-start">{labels.colStatus}</th>
                        {studioEditable && (
                          <th className="px-4 py-3 text-end">{labels.colActions}</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0F0F5] bg-white">
                      {tableVisibleSeances.map((seance) => {
                        const isCancelled = seance.statut.toUpperCase() === 'ANNULEE';
                        const tTheme = getTeacherTheme(seance.enseignant_id);
                        return (
                          <tr
                            key={seance.id}
                            className={isCancelled ? 'bg-[#FBFBFD] opacity-55' : 'hover:bg-[#FBFBFD]'}
                          >
                            <td className="whitespace-nowrap px-4 py-3 font-semibold text-[#1D1D1F]">
                              {formatDayLabel(seance.jour_semaine)}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 font-mono text-[#1D1D1F]">
                              {seance.creneau_horaire}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <span
                                className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-bold ${getTypePillClass(
                                  seance.type
                                )}`}
                              >
                                {seance.type}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <div className="font-semibold text-[#1D1D1F]">
                                {seance.module_nom ?? seance.module_code ?? seance.module_id}
                              </div>
                              {seance.module_code && (
                                <div className="font-mono text-[10px] text-[#6E6E73]">
                                  {seance.module_code}
                                </div>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 font-semibold text-[#1D1D1F]">
                              <span className="inline-flex items-center gap-1">
                                <Layers className="h-3 w-3 text-[#0284C7]" />
                                {formatGroupLabel(seance.groupe_id, seance.groupe_code)}
                              </span>
                            </td>
                            {!isTeacher && (
                              <td className="whitespace-nowrap px-4 py-3 text-[#1D1D1F]">
                                <span className="inline-flex items-center gap-1.5">
                                  <span className={`h-2 w-2 rounded-full ${tTheme.dot}`} />
                                  <span>{seance.enseignant_nom ?? seance.enseignant_id}</span>
                                </span>
                              </td>
                            )}
                            <td className="whitespace-nowrap px-4 py-3 font-mono text-[#1D1D1F]">
                              {seance.salle_code}
                              {seance.salle_nom ? ` (${seance.salle_nom})` : ''}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <StatusBadge variant={getSeanceStatusVariant(seance.statut)}>
                                {formatStatusLabel(seance.statut)}
                              </StatusBadge>
                            </td>
                            {studioEditable && (
                              <td className="whitespace-nowrap px-4 py-3 text-end">
                                {!isCancelled && (
                                  <button
                                    type="button"
                                    disabled={mutatingId === seance.id}
                                    onClick={() => void handleCancelSeance(seance.id)}
                                    className="inline-flex items-center gap-1 rounded-full bg-[#FDECEB] px-2.5 py-1 text-[11px] font-semibold text-[#DC220B] hover:bg-[#FAD4D1] disabled:opacity-50"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                    <span>
                                      {mutatingId === seance.id
                                        ? labels.cancellingSeance
                                        : labels.cancelSeance}
                                    </span>
                                  </button>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
