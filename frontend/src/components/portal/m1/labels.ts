import type { Lang } from '@/i18n/dictionaries';

export const WORKING_DAYS = [
  'SAMEDI',
  'DIMANCHE',
  'LUNDI',
  'MARDI',
  'MERCREDI',
  'JEUDI',
] as const;

export const DAY_SLOTS = [
  '08:00-09:30',
  '09:30-11:00',
  '11:00-12:30',
  '13:00-14:30',
  '14:30-16:00',
  '16:00-17:30',
] as const;

export const EVENING_SLOTS = [
  '17:30-19:00',
  '19:00-20:30',
  '20:30-22:00',
] as const;

export const ALL_TIME_SLOTS = [...DAY_SLOTS, ...EVENING_SLOTS] as const;

export interface M1Labels {
  titleChef: string;
  titleTeacher: string;
  titleDefault: string;
  weekView: string;
  semesterView: string;
  listView: string;
  eveningToggle: string;
  allGroups: string;
  allRooms: string;
  searchPlaceholder: string;
  exportIcs: string;
  printPdf: string;
  publishLock: string;
  unlockEdt: string;
  addSeance: string;
  createEdt: string;
  newEdtTitle: string;
  edtCodeLabel: string;
  edtSectionLabel: string;
  edtSemesterLabel: string;
  createBtn: string;
  lockedBadge: string;
  draftBadge: string;
  rattrapageBtn: string;
  rattrapageQueueTitle: string;
  approve: string;
  reject: string;
  cancel: string;
  save: string;
  saving: string;
  close: string;
  back: string;
  noSessions: string;
  emptyCellAdd: string;
  sectionWide: string;
  busy: string;
  maintenance: string;
  seats: string;
  weekLabel: string;
  semesterWeeksTitle: string;
  moduleVolumesTitle: string;
  scheduledHours: string;
  targetHours: string;
  wizardTitle: string;
  stepSlot: string;
  stepType: string;
  stepModule: string;
  stepTarget: string;
  stepTeacher: string;
  stepRoom: string;
  cmExclusiveHint: string;
  noQualifiedTeachers: string;
  noModulesForType: string;
  unlockModalTitle: string;
  unlockMotifPlaceholder: string;
  confirmUnlock: string;
  rattrapageModalTitle: string;
  typeRattrapage: string;
  typeRemplacement: string;
  motifAbsenceLabel: string;
  replacementTeacherLabel: string;
  dateProposedLabel: string;
  submitRequest: string;
  kpiPublished: string;
  kpiHours: string;
  kpiRooms: string;
  kpiPendingW4: string;
  printUniName: string;
  printFacultyPrefix: string;
  printDocTitle: string;
  printSectionLabel: string;
  printSemesterLabel: string;
  printYearLabel: string;
  colDay: string;
  colTime: string;
  colType: string;
  colModule: string;
  colTarget: string;
  colTeacher: string;
  colRoom: string;
  colStatus: string;
  colActions: string;
  days: Record<string, string>;
  statuses: Record<string, string>;
  w1Steps: Record<string, string>;
}

export const M1_LABELS: Record<Lang, M1Labels> = {
  ar: {
    titleChef: 'جدول التوقيت',
    titleTeacher: 'جدولي الدراسي',
    titleDefault: 'جدول التوقيت الأسبوعي',
    weekView: 'الأسبوع',
    semesterView: 'السداسي',
    listView: 'القائمة',
    eveningToggle: '17:30 – 22:00',
    allGroups: 'كل الأفواج',
    allRooms: 'كل القاعات',
    searchPlaceholder: 'بحث مقياس، أستاذ، قاعة...',
    exportIcs: 'تصدير .ics',
    printPdf: 'طباعة PDF',
    publishLock: 'نشر وقفل',
    unlockEdt: 'فتح القفل',
    addSeance: 'إضافة حصة',
    createEdt: 'جدول جديد',
    newEdtTitle: 'إنشاء جدول لسيكسيو',
    edtCodeLabel: 'الرمز',
    edtSectionLabel: 'السيكسيو',
    edtSemesterLabel: 'السداسي',
    createBtn: 'إنشاء',
    lockedBadge: 'منشور ومقفل',
    draftBadge: 'مسودة',
    rattrapageBtn: 'استدراك / تعويض',
    rattrapageQueueTitle: 'طلبات الاستدراك والتعويض',
    approve: 'موافقة',
    reject: 'رفض',
    cancel: 'إلغاء',
    save: 'حفظ',
    saving: 'جارٍ الحفظ...',
    close: 'إغلاق',
    back: 'رجوع',
    noSessions: 'لا توجد حصص مبرمجة',
    emptyCellAdd: 'إضافة',
    sectionWide: 'السيكسيو كاملة',
    busy: 'مشغول',
    maintenance: 'صيانة',
    seats: 'مقعد',
    weekLabel: 'الأسبوع',
    semesterWeeksTitle: 'أسابيع السداسي',
    moduleVolumesTitle: 'الحجم الساعي للمقاييس',
    scheduledHours: 'المبرمج',
    targetHours: 'المطلوب',
    wizardTitle: 'حصة جديدة',
    stepSlot: 'التوقيت',
    stepType: 'النوع',
    stepModule: 'المادة',
    stepTarget: 'الفوج / السيكسيو',
    stepTeacher: 'الأستاذ',
    stepRoom: 'القاعة',
    cmExclusiveHint: 'المحاضرة (CM) تشمل السيكسيو كاملة',
    noQualifiedTeachers: 'لا يوجد أساتذة معيّنون لهذه المادة',
    noModulesForType: 'لا توجد مواد تدعم هذا النوع',
    unlockModalTitle: 'فتح قفل استثنائي (العميد)',
    unlockMotifPlaceholder: 'اذكر سبب فتح القفل...',
    confirmUnlock: 'تأكيد فتح القفل',
    rattrapageModalTitle: 'إبلاغ غياب وطلب استدراك',
    typeRattrapage: 'حصة استدراك',
    typeRemplacement: 'تعويض بأستاذ',
    motifAbsenceLabel: 'سبب الغياب',
    replacementTeacherLabel: 'الأستاذ المعوّض',
    dateProposedLabel: 'التاريخ المقترح',
    submitRequest: 'إرسال الطلب',
    kpiPublished: 'جداول منشورة',
    kpiHours: 'ساعة مبرمجة',
    kpiRooms: 'إشغال القاعات',
    kpiPendingW4: 'طلبات معلقة',
    printUniName: 'جامعة باجي مختار – عنابة · Université Badji Mokhtar – Annaba',
    printFacultyPrefix: 'كلية العلوم الهندسية',
    printDocTitle: 'جدول التوقيت الأسبوعي الرسمي',
    printSectionLabel: 'السيكسيو',
    printSemesterLabel: 'السداسي',
    printYearLabel: 'السنة الجامعية',
    colDay: 'اليوم',
    colTime: 'التوقيت',
    colType: 'النوع',
    colModule: 'المقياس',
    colTarget: 'الهدف',
    colTeacher: 'الأستاذ',
    colRoom: 'القاعة',
    colStatus: 'الحالة',
    colActions: 'إجراء',
    days: {
      SAMEDI: 'السبت',
      DIMANCHE: 'الأحد',
      LUNDI: 'الاثنين',
      MARDI: 'الثلاثاء',
      MERCREDI: 'الأربعاء',
      JEUDI: 'الخميس',
    },
    statuses: {
      BROUILLON: 'مسودة',
      PUBLIEE: 'منشورة',
      RATTRAPAGE: 'استدراك',
      ANNULEE: 'ملغاة',
      EN_ATTENTE: 'قيد الانتظار',
      APPROUVEE: 'مقبولة',
      REFUSEE: 'مرفوضة',
    },
    w1Steps: {
      SAISIE_N1: 'إدخال الحصص',
      VERIFICATION_CONFLITS_R13: 'التحقق و R13',
      PUBLICATION_VERROUILLAGE: 'النشر والقفل',
      NOTIFICATION_CONCERNES: 'الإشعار',
    },
  },
  fr: {
    titleChef: 'Emploi du temps',
    titleTeacher: 'Mon emploi du temps',
    titleDefault: 'Emploi du temps',
    weekView: 'Semaine',
    semesterView: 'Semestre',
    listView: 'Liste',
    eveningToggle: '17:30 – 22:00',
    allGroups: 'Tous les groupes',
    allRooms: 'Toutes les salles',
    searchPlaceholder: 'Rechercher module, enseignant, salle...',
    exportIcs: 'Exporter .ics',
    printPdf: 'PDF',
    publishLock: 'Publier & Verrouiller',
    unlockEdt: 'Déverrouiller',
    addSeance: 'Ajouter une séance',
    createEdt: 'Nouveau planning',
    newEdtTitle: 'Nouvel emploi du temps (Section)',
    edtCodeLabel: 'Code',
    edtSectionLabel: 'Section',
    edtSemesterLabel: 'Semestre',
    createBtn: 'Créer',
    lockedBadge: 'Publié',
    draftBadge: 'Brouillon',
    rattrapageBtn: 'Rattrapage',
    rattrapageQueueTitle: 'Demandes de rattrapage',
    approve: 'Valider',
    reject: 'Refuser',
    cancel: 'Annuler',
    save: 'Enregistrer',
    saving: 'Enregistrement...',
    close: 'Fermer',
    back: 'Retour',
    noSessions: 'Aucune séance programmée',
    emptyCellAdd: 'Ajouter',
    sectionWide: 'Toute la section',
    busy: 'Occupé',
    maintenance: 'Maintenance',
    seats: 'places',
    weekLabel: 'Semaine',
    semesterWeeksTitle: 'Calendrier du semestre',
    moduleVolumesTitle: 'Progression par module',
    scheduledHours: 'Programmé',
    targetHours: 'Prévu',
    wizardTitle: 'Nouvelle séance',
    stepSlot: 'Créneau',
    stepType: 'Type',
    stepModule: 'Module',
    stepTarget: 'Section / Groupe',
    stepTeacher: 'Enseignant',
    stepRoom: 'Salle',
    cmExclusiveHint: 'Le CM s’applique à toute la section',
    noQualifiedTeachers: 'Aucun enseignant affecté à ce module',
    noModulesForType: 'Aucun module compatible avec ce type',
    unlockModalTitle: 'Déverrouillage exceptionnel (Doyen)',
    unlockMotifPlaceholder: 'Motif obligatoire...',
    confirmUnlock: 'Déverrouiller',
    rattrapageModalTitle: 'Signaler absence / Rattrapage',
    typeRattrapage: 'Rattrapage',
    typeRemplacement: 'Remplacement',
    motifAbsenceLabel: "Motif d'absence",
    replacementTeacherLabel: 'Remplaçant',
    dateProposedLabel: 'Date souhaitée',
    submitRequest: 'Envoyer',
    kpiPublished: 'EDT publiés',
    kpiHours: 'Heures / sem.',
    kpiRooms: 'Salles utilisées',
    kpiPendingW4: 'Rattrapages en attente',
    printUniName: 'Université Badji Mokhtar – Annaba · جامعة باجي مختار – عنابة',
    printFacultyPrefix: "Faculté des Sciences de l'Ingénieur",
    printDocTitle: 'Emploi du temps officiel',
    printSectionLabel: 'Section',
    printSemesterLabel: 'Semestre',
    printYearLabel: 'Année',
    colDay: 'Jour',
    colTime: 'Horaire',
    colType: 'Type',
    colModule: 'Module',
    colTarget: 'Cible',
    colTeacher: 'Enseignant',
    colRoom: 'Salle',
    colStatus: 'Statut',
    colActions: 'Action',
    days: {
      SAMEDI: 'Samedi',
      DIMANCHE: 'Dimanche',
      LUNDI: 'Lundi',
      MARDI: 'Mardi',
      MERCREDI: 'Mercredi',
      JEUDI: 'Jeudi',
    },
    statuses: {
      BROUILLON: 'Brouillon',
      PUBLIEE: 'Publiée',
      RATTRAPAGE: 'Rattrapage',
      ANNULEE: 'Annulée',
      EN_ATTENTE: 'En attente',
      APPROUVEE: 'Validée',
      REFUSEE: 'Refusée',
    },
    w1Steps: {
      SAISIE_N1: 'Saisie',
      VERIFICATION_CONFLITS_R13: 'Conflits & R13',
      PUBLICATION_VERROUILLAGE: 'Publication',
      NOTIFICATION_CONCERNES: 'Notification',
    },
  },
  en: {
    titleChef: 'Timetable',
    titleTeacher: 'My Schedule',
    titleDefault: 'Timetable',
    weekView: 'Week',
    semesterView: 'Semester',
    listView: 'List',
    eveningToggle: '17:30 – 22:00',
    allGroups: 'All Groups',
    allRooms: 'All Rooms',
    searchPlaceholder: 'Search module, teacher, room...',
    exportIcs: 'Export .ics',
    printPdf: 'PDF',
    publishLock: 'Publish & Lock',
    unlockEdt: 'Unlock',
    addSeance: 'Add session',
    createEdt: 'New timetable',
    newEdtTitle: 'New Section Timetable',
    edtCodeLabel: 'Code',
    edtSectionLabel: 'Section',
    edtSemesterLabel: 'Semester',
    createBtn: 'Create',
    lockedBadge: 'Published',
    draftBadge: 'Draft',
    rattrapageBtn: 'Makeup',
    rattrapageQueueTitle: 'Makeup & Replacement Requests',
    approve: 'Approve',
    reject: 'Reject',
    cancel: 'Cancel',
    save: 'Save',
    saving: 'Saving...',
    close: 'Close',
    back: 'Back',
    noSessions: 'No sessions scheduled',
    emptyCellAdd: 'Add',
    sectionWide: 'Entire Section',
    busy: 'Busy',
    maintenance: 'Maintenance',
    seats: 'seats',
    weekLabel: 'Week',
    semesterWeeksTitle: 'Semester Weeks',
    moduleVolumesTitle: 'Module Hours',
    scheduledHours: 'Scheduled',
    targetHours: 'Target',
    wizardTitle: 'New Session',
    stepSlot: 'Time',
    stepType: 'Type',
    stepModule: 'Module',
    stepTarget: 'Section / Group',
    stepTeacher: 'Teacher',
    stepRoom: 'Room',
    cmExclusiveHint: 'Lectures (CM) apply to the entire section',
    noQualifiedTeachers: 'No qualified teachers for this module',
    noModulesForType: 'No modules support this session type',
    unlockModalTitle: 'Exceptional Unlock (Dean)',
    unlockMotifPlaceholder: 'Reason required...',
    confirmUnlock: 'Confirm Unlock',
    rattrapageModalTitle: 'Report Absence / Makeup',
    typeRattrapage: 'Makeup session',
    typeRemplacement: 'Substitute teacher',
    motifAbsenceLabel: 'Absence reason',
    replacementTeacherLabel: 'Substitute',
    dateProposedLabel: 'Proposed date',
    submitRequest: 'Submit',
    kpiPublished: 'Published EDTs',
    kpiHours: 'Scheduled hrs/wk',
    kpiRooms: 'Room utilization',
    kpiPendingW4: 'Pending requests',
    printUniName: 'Université Badji Mokhtar – Annaba · جامعة باجي مختار – عنابة',
    printFacultyPrefix: 'Faculty of Engineering Sciences',
    printDocTitle: 'Official Weekly Timetable',
    printSectionLabel: 'Section',
    printSemesterLabel: 'Semester',
    printYearLabel: 'Academic Year',
    colDay: 'Day',
    colTime: 'Time',
    colType: 'Type',
    colModule: 'Module',
    colTarget: 'Target',
    colTeacher: 'Instructor',
    colRoom: 'Room',
    colStatus: 'Status',
    colActions: 'Action',
    days: {
      SAMEDI: 'Saturday',
      DIMANCHE: 'Sunday',
      LUNDI: 'Monday',
      MARDI: 'Tuesday',
      MERCREDI: 'Wednesday',
      JEUDI: 'Thursday',
    },
    statuses: {
      BROUILLON: 'Draft',
      PUBLIEE: 'Published',
      RATTRAPAGE: 'Makeup',
      ANNULEE: 'Cancelled',
      EN_ATTENTE: 'Pending',
      APPROUVEE: 'Approved',
      REFUSEE: 'Rejected',
    },
    w1Steps: {
      SAISIE_N1: 'Drafting',
      VERIFICATION_CONFLITS_R13: 'Checks & R13',
      PUBLICATION_VERROUILLAGE: 'Publish & Lock',
      NOTIFICATION_CONCERNES: 'Notified',
    },
  },
};
