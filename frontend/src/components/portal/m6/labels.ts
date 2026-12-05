import type { Lang } from '@/i18n/dictionaries';

export interface M6SimpleLabels {
  // Segments
  segOverview: string;
  segSettings: string;
  segCalendar: string;
  segDebts: string;

  // Feedback
  loadError: string;
  pdfError: string;
  gridSaved: string;
  gridError: string;
  settingsSaved: string;
  opError: string;
  calendarSaved: string;
  calendarError: string;
  debtChoiceSaved: (day: string, slot: string) => string;
  debtChoiceError: string;

  // Overview KPIs (zero technical codes)
  thresholdTag: string;
  kpiOverThreshold: string;
  kpiTeacherAbsences: string;
  kpiCoverage: string;
  kpiRoomOccupancy: string;
  makeupTag: string;
  pendingTag: string;
  underloadTag: string;
  overloadTag: string;
  noAlerts: string;
  roomsUnit: string;
  slotsUnit: string;
  swipeHint: string;

  // PDF Releases
  releasesTitle: string;
  specialtyGroup: string;
  teacherGroup: string;
  roomGroup: string;
  allSpecialties: string;
  pdfSpecialtyEdt: string;
  pdfExamPlan: string;
  pdfTeacherEdt: string;
  pdfWorkload: string;
  pdfRoomOccupancy: string;

  // Settings & Grids
  saveBtn: string;
  savedBtn: string;
  absenceThreshold: string;
  tdWeight: string;
  tpWeight: string;
  countLecture: string;
  countedModules: string;
  toggleAll: string;
  rankHours: string;
  hoursUnit: string;
  timeGridTitle: string;
  gridNormal: string;
  gridRamadan: string;
  breakLabel: string;
  minutesUnit: string;
  saveGridBtn: string;

  // Calendar
  semester1: string;
  ramadan: string;
  exams: string;
  holidays: string;
  holidayDefault: string;

  // Debts
  overlaps: string;
  groupPrefix: string;
}

export const M6_SIMPLE_LABELS: Record<Lang, M6SimpleLabels> = {
  ar: {
    segOverview: 'القيادة والإصدارات',
    segSettings: 'الضبط',
    segCalendar: 'الرزنامة',
    segDebts: 'الديون',

    loadError: 'تعذّر تحميل البيانات',
    pdfError: 'تعذّر إنشاء الملف',
    gridSaved: 'تم حفظ التوقيت',
    gridError: 'خطأ في التوقيت',
    settingsSaved: 'تم حفظ الإعدادات',
    opError: 'تعذّر الحفظ',
    calendarSaved: 'تم حفظ الرزنامة',
    calendarError: 'تعذّر حفظ الرزنامة',
    debtChoiceSaved: (d, s) => `تم الاختيار (${d} ${s})`,
    debtChoiceError: 'تعذّر حفظ الاختيار',

    thresholdTag: 'العتبة',
    kpiOverThreshold: 'فوق العتبة',
    kpiTeacherAbsences: 'غياب الأساتذة',
    kpiCoverage: 'تغطية الأعباء',
    kpiRoomOccupancy: 'إشغال القاعات',
    makeupTag: 'استدراك',
    pendingTag: 'معلّق',
    underloadTag: 'نقص',
    overloadTag: 'فائض',
    noAlerts: 'الكل سليم',
    roomsUnit: 'قاعة',
    slotsUnit: 'حصة',
    swipeHint: 'اسحب للتنقل',

    releasesTitle: 'الإصدارات',
    specialtyGroup: 'التخصص',
    teacherGroup: 'الأستاذ',
    roomGroup: 'القاعة',
    allSpecialties: 'الكل',
    pdfSpecialtyEdt: 'جدول التخصص',
    pdfExamPlan: 'الامتحانات',
    pdfTeacherEdt: 'جدول الأستاذ',
    pdfWorkload: 'الحجم الساعي',
    pdfRoomOccupancy: 'إشغال القاعة',

    saveBtn: 'حفظ',
    savedBtn: 'تم الحفظ',
    absenceThreshold: 'عتبة الغياب',
    tdWeight: 'معامل TD',
    tpWeight: 'معامل TP',
    countLecture: 'احتساب المحاضرة',
    countedModules: 'مقاييس الغياب',
    toggleAll: 'الكل',
    rankHours: 'ساعات الرتب',
    hoursUnit: 'سا',
    timeGridTitle: 'شبكة التوقيت',
    gridNormal: 'العادية',
    gridRamadan: 'رمضان',
    breakLabel: 'الاستراحة',
    minutesUnit: 'د',
    saveGridBtn: 'حفظ الشبكة',

    semester1: 'السداسي ١',
    ramadan: 'رمضان',
    exams: 'الامتحانات',
    holidays: 'العطل',
    holidayDefault: 'عطلة',

    overlaps: 'تداخل',
    groupPrefix: 'فوج',
  },
  fr: {
    segOverview: 'Pilotage & PDF',
    segSettings: 'Réglages',
    segCalendar: 'Calendrier',
    segDebts: 'Dettes',

    loadError: 'Échec du chargement',
    pdfError: 'Erreur PDF',
    gridSaved: 'Grille enregistrée',
    gridError: 'Erreur grille',
    settingsSaved: 'Réglages enregistrés',
    opError: 'Erreur',
    calendarSaved: 'Calendrier enregistré',
    calendarError: 'Erreur calendrier',
    debtChoiceSaved: (d, s) => `Séance choisie (${d} ${s})`,
    debtChoiceError: 'Erreur de choix',

    thresholdTag: 'Seuil',
    kpiOverThreshold: 'Hors seuil',
    kpiTeacherAbsences: 'Absences ens.',
    kpiCoverage: 'Couverture',
    kpiRoomOccupancy: 'Salles',
    makeupTag: 'rattrap.',
    pendingTag: 'en attente',
    underloadTag: 'sous-ch.',
    overloadTag: 'surch.',
    noAlerts: 'Aucun cas',
    roomsUnit: 'salles',
    slotsUnit: 'créneaux',
    swipeHint: 'Glisser',

    releasesTitle: 'Éditions PDF',
    specialtyGroup: 'Spécialité',
    teacherGroup: 'Enseignant',
    roomGroup: 'Salle',
    allSpecialties: 'Toutes',
    pdfSpecialtyEdt: 'EDT Spécialité',
    pdfExamPlan: 'Examens',
    pdfTeacherEdt: 'EDT Enseignant',
    pdfWorkload: 'Volume horaire',
    pdfRoomOccupancy: 'Occupation',

    saveBtn: 'Enregistrer',
    savedBtn: 'Enregistré',
    absenceThreshold: 'Seuil absences',
    tdWeight: 'Coeff. TD',
    tpWeight: 'Coeff. TP',
    countLecture: 'Compter les CM',
    countedModules: 'Modules comptés',
    toggleAll: 'Tout',
    rankHours: 'Charges grades',
    hoursUnit: 'h',
    timeGridTitle: 'Grille horaire',
    gridNormal: 'Normale',
    gridRamadan: 'Ramadan',
    breakLabel: 'Pause',
    minutesUnit: 'min',
    saveGridBtn: 'Enregistrer',

    semester1: 'Semestre 1',
    ramadan: 'Ramadan',
    exams: 'Examens',
    holidays: 'Jours fériés',
    holidayDefault: 'Férié',

    overlaps: 'conflit(s)',
    groupPrefix: 'Grp',
  },
  en: {
    segOverview: 'Command & PDF',
    segSettings: 'Settings',
    segCalendar: 'Calendar',
    segDebts: 'Debts',

    loadError: 'Failed to load',
    pdfError: 'PDF error',
    gridSaved: 'Grid saved',
    gridError: 'Grid error',
    settingsSaved: 'Settings saved',
    opError: 'Save failed',
    calendarSaved: 'Calendar saved',
    calendarError: 'Calendar error',
    debtChoiceSaved: (d, s) => `Saved (${d} ${s})`,
    debtChoiceError: 'Selection failed',

    thresholdTag: 'Limit',
    kpiOverThreshold: 'Over Limit',
    kpiTeacherAbsences: 'Staff Absences',
    kpiCoverage: 'Load Covered',
    kpiRoomOccupancy: 'Room Usage',
    makeupTag: 'makeup',
    pendingTag: 'pending',
    underloadTag: 'under',
    overloadTag: 'over',
    noAlerts: 'All clear',
    roomsUnit: 'rooms',
    slotsUnit: 'slots',
    swipeHint: 'Swipe',

    releasesTitle: 'Releases',
    specialtyGroup: 'Specialty',
    teacherGroup: 'Teacher',
    roomGroup: 'Room',
    allSpecialties: 'All',
    pdfSpecialtyEdt: 'Specialty EDT',
    pdfExamPlan: 'Exams',
    pdfTeacherEdt: 'Teacher EDT',
    pdfWorkload: 'Workload',
    pdfRoomOccupancy: 'Occupancy',

    saveBtn: 'Save',
    savedBtn: 'Saved',
    absenceThreshold: 'Absence Limit',
    tdWeight: 'TD Weight',
    tpWeight: 'TP Weight',
    countLecture: 'Count Lectures',
    countedModules: 'Counted Modules',
    toggleAll: 'All',
    rankHours: 'Rank Hours',
    hoursUnit: 'h',
    timeGridTitle: 'Time Grid',
    gridNormal: 'Normal',
    gridRamadan: 'Ramadan',
    breakLabel: 'Break',
    minutesUnit: 'm',
    saveGridBtn: 'Save Grid',

    semester1: 'Semester 1',
    ramadan: 'Ramadan',
    exams: 'Exams',
    holidays: 'Holidays',
    holidayDefault: 'Holiday',

    overlaps: 'overlap(s)',
    groupPrefix: 'Grp',
  },
};
