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
  publishUpdateBtn: string;
  unlockEdt: string;
  editAsDraftBtn: string;
  openExistingDraftBtn: string;
  deleteDraftBtn: string;
  deleteDraftModalTitle: string;
  deleteDraftModalBody: string;
  confirmDeleteBtn: string;
  revisionDraftBanner: string;
  draftCreatedSuccess: string;
  draftDeletedSuccess: string;
  updatePublishedSuccess: string;
  sectionHasEdtHint: string;
  addSeance: string;
  createEdt: string;
  newEdtTitle: string;
  edtCodeLabel: string;
  edtSectionLabel: string;
  edtSemesterLabel: string;
  createBtn: string;
  lockedBadge: string;
  draftBadge: string;
  allMyEdts: string;
  createdSuccess: string;
  r13DegradedWarning: string;
  rattrapageSubmittedSuccess: string;
  sessionsUnit: string;
  rattrapageBtn: string;
  rattrapageQueueTitle: string;
  approve: string;
  reject: string;
  cancel: string;
  save: string;
  saving: string;
  swapHint: string;
  movedSuccess: string;
  swappedSuccess: string;
  close: string;
  back: string;
  noSessions: string;
  noDaySessions: string;
  emptyCellAdd: string;
  sectionWide: string;
  busy: string;
  maintenance: string;
  disabledMaintenanceBadge: string;
  maintenanceEditableHint: string;
  maintenanceReadonlyHint: string;
  reassignRoomBtn: string;
  roomsBtn: string;
  roomsModalTitle: string;
  roomAvailableBadge: string;
  roomMaintenanceBadge: string;
  setMaintenanceBtn: string;
  setAvailableBtn: string;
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
  typeHint: string;
  replacementHint: string;
  motifAbsenceLabel: string;
  replacementTeacherLabel: string;
  dateProposedLabel: string;
  availabilityChecking: string;
  availabilityFree: string;
  availabilityBlocked: string;
  conflictFreeHint: string;
  submitRequest: string;
  requestSent: string;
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
  sessionTypes: Record<'CM' | 'TD' | 'TP' | 'EMD', string>;
  statuses: Record<string, string>;
  w1Steps: Record<string, string>;
  w4Steps: Record<string, string>;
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
    publishUpdateBtn: 'نشر التحديث',
    unlockEdt: 'فتح القفل',
    editAsDraftBtn: 'تعديل كمسودة',
    openExistingDraftBtn: 'فتح مسودة التعديل',
    deleteDraftBtn: 'حذف المسودة',
    deleteDraftModalTitle: 'تأكيد حذف المسودة',
    deleteDraftModalBody:
      'سيتم حذف هذه المسودة وجميع حصصها نهائياً. إذا كانت مسودة تعديل لجدول منشور، فسيبقى الجدول المنشور الأصلي سارياً دون تغيير.',
    confirmDeleteBtn: 'تأكيد الحذف',
    revisionDraftBanner:
      'مسودة تعديل لجدول منشور : جميع التغييرات محفوظة في المسودة ولن تصل للأساتذة والطلبة إلا بعد نشر التحديث.',
    draftCreatedSuccess:
      'تم فتح مسودة تعديل للجدول المنشور. يمكنك تعديل الحصص بحرية ثم نشر التحديث.',
    draftDeletedSuccess: 'تم حذف المسودة بنجاح.',
    updatePublishedSuccess:
      'تم نشر التحديث بنجاح وإرسال الإشعارات للأساتذة والطلبة المعنيين.',
    sectionHasEdtHint: 'هذه الشعبة تملك جدولاً بالفعل لهذا السداسي.',
    addSeance: 'إضافة حصة',
    createEdt: 'جدول جديد',
    newEdtTitle: 'إنشاء جدول لشعبة',
    edtCodeLabel: 'الرمز',
    edtSectionLabel: 'الشعبة',
    edtSemesterLabel: 'السداسي',
    createBtn: 'إنشاء',
    lockedBadge: 'منشور ومقفل',
    draftBadge: 'مسودة',
    allMyEdts: 'كل حصصي المبرمجة',
    createdSuccess: 'تمت إضافة الحصة إلى جدول التوقيت بنجاح',
    r13DegradedWarning:
      'الوضع المحدود (R13 غير متصل) : يمكن حفظ الحصص كمسودات غير متحقق منها إلى حين عودة خدمة القاعات R13.',
    rattrapageSubmittedSuccess:
      'تم إرسال طلب الاستدراك / التعويض بنجاح وبانتظار مصادقة رئيس القسم',
    sessionsUnit: 'حصة',
    rattrapageBtn: 'استدراك / تعويض',
    rattrapageQueueTitle: 'طلبات الاستدراك والتعويض',
    approve: 'موافقة',
    reject: 'رفض',
    cancel: 'إلغاء',
    save: 'حفظ',
    saving: 'جارٍ الحفظ...',
    swapHint: 'تبديل',
    movedSuccess: 'تم تغيير توقيت الحصة بنجاح',
    swappedSuccess: 'تم تبديل مكان الحصتين بنجاح',
    close: 'إغلاق',
    back: 'رجوع',
    noSessions: 'لا توجد حصص مبرمجة',
    noDaySessions: 'لا توجد حصص مبرمجة لهذا اليوم',
    emptyCellAdd: 'إضافة',
    sectionWide: 'الشعبة كاملة',
    busy: 'مشغول',
    maintenance: 'صيانة',
    disabledMaintenanceBadge: 'معطّلة (صيانة)',
    maintenanceEditableHint:
      'القاعة في حالة صيانة : هذه الحصة معطّلة مؤقتاً، ويمكن للقسم تعديلها أو تغيير القاعة لإعادة تفعيلها حتى على جدول منشور.',
    maintenanceReadonlyHint:
      'القاعة في حالة صيانة : هذه الحصة معطّلة مؤقتاً بانتظار تغيير القاعة من طرف القسم.',
    reassignRoomBtn: 'تغيير القاعة',
    roomsBtn: 'القاعات',
    roomsModalTitle: 'حالة القاعات',
    roomAvailableBadge: 'متاحة',
    roomMaintenanceBadge: 'تحت الصيانة',
    setMaintenanceBtn: 'وضع في الصيانة',
    setAvailableBtn: 'إعادة للإتاحة',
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
    stepTarget: 'الفوج / الشعبة',
    stepTeacher: 'الأستاذ',
    stepRoom: 'القاعة',
    cmExclusiveHint: 'المحاضرة (CM) تشمل الشعبة كاملة',
    noQualifiedTeachers: 'لا يوجد أساتذة معيّنون لهذه المادة',
    noModulesForType: 'لا توجد مواد تدعم هذا النوع',
    unlockModalTitle: 'فتح قفل استثنائي (العميد)',
    unlockMotifPlaceholder: 'اذكر سبب فتح القفل...',
    confirmUnlock: 'تأكيد فتح القفل',
    rattrapageModalTitle: 'إبلاغ غياب وطلب استدراك',
    typeRattrapage: 'حصة استدراك',
    typeRemplacement: 'تعويض الحصة',
    motifAbsenceLabel: 'سبب الغياب',
    typeHint: 'الأولوية: حصة إضافية — الاستدراك يضيف حصة جديدة دون تغيير الحصة الأصلية.',
    replacementHint: 'تعويض الحصة ينقل نفس الحصة (نفس الأستاذ والفوج) إلى الموعد الجديد.',
    replacementTeacherLabel: 'الأستاذ المعوّض',
    dateProposedLabel: 'التاريخ المقترح',
    availabilityChecking: 'جارٍ التحقق من الخلو من التعارض...',
    availabilityFree: 'الموعد خالٍ من التعارض',
    availabilityBlocked: 'الموعد غير متاح',
    conflictFreeHint: 'تُنشأ الحصة الاستدراكية كموعد إضافي فقط إذا كان المعلم والقاعة والفوج كلهم متاحين.',
    submitRequest: 'إرسال الطلب',
    requestSent: 'تم إرسال الطلب إلى رئيس القسم، وسيتلقى الطلبة والأستاذ إشعاراً عند الموافقة.',
    kpiPublished: 'جداول منشورة',
    kpiHours: 'ساعة مبرمجة',
    kpiRooms: 'إشغال القاعات',
    kpiPendingW4: 'طلبات معلقة',
    printUniName: 'جامعة باجي مختار – عنابة · Université Badji Mokhtar – Annaba',
    printFacultyPrefix: 'كلية التكنولوجيا',
    printDocTitle: 'جدول التوقيت الأسبوعي الرسمي',
    printSectionLabel: 'الشعبة',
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
    sessionTypes: {
      CM: 'محاضرة',
      TD: 'TD',
      TP: 'TP',
      EMD: 'امتحان EMD',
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
    w4Steps: {
      DEMANDE_A2: 'إبلاغ واقتراح (الأستاذ)',
      VERIFICATION_AUTO: 'فحص التعارضات و R13',
      DECISION_N1: 'مصادقة رئيس القسم',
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
    publishUpdateBtn: 'Publier la mise à jour',
    unlockEdt: 'Déverrouiller',
    editAsDraftBtn: 'Modifier en brouillon',
    openExistingDraftBtn: 'Ouvrir le brouillon',
    deleteDraftBtn: 'Supprimer le brouillon',
    deleteDraftModalTitle: 'Supprimer le brouillon ?',
    deleteDraftModalBody:
      'Ce brouillon et toutes ses séances seront supprimés définitivement. Si ce brouillon révise un planning publié, l’original reste actif.',
    confirmDeleteBtn: 'Supprimer',
    revisionDraftBanner:
      'Brouillon de mise à jour : vos modifications sont enregistrées ici et ne seront visibles par les enseignants et étudiants qu’après publication.',
    draftCreatedSuccess:
      'Brouillon de révision créé. Modifiez les séances librement puis publiez la mise à jour.',
    draftDeletedSuccess: 'Brouillon supprimé avec succès.',
    updatePublishedSuccess:
      'Mise à jour publiée et notifications envoyées aux enseignants et étudiants concernés.',
    sectionHasEdtHint: 'Cette section possède déjà un emploi du temps pour ce semestre.',
    addSeance: 'Ajouter une séance',
    createEdt: 'Nouveau planning',
    newEdtTitle: 'Nouvel emploi du temps (Section)',
    edtCodeLabel: 'Code',
    edtSectionLabel: 'Section',
    edtSemesterLabel: 'Semestre',
    createBtn: 'Créer',
    lockedBadge: 'Publié',
    draftBadge: 'Brouillon',
    allMyEdts: 'Tous mes cours',
    createdSuccess: 'Séance créée et ajoutée à l’emploi du temps',
    r13DegradedWarning:
      'Mode dégradé (R13 hors ligne) : les séances sont enregistrées en brouillon non vérifié jusqu’au retour de R13.',
    rattrapageSubmittedSuccess: 'Demande de rattrapage / remplacement transmise au département',
    sessionsUnit: 'séances',
    rattrapageBtn: 'Rattrapage',
    rattrapageQueueTitle: 'Demandes de rattrapage',
    approve: 'Valider',
    reject: 'Refuser',
    cancel: 'Annuler',
    save: 'Enregistrer',
    saving: 'Enregistrement...',
    swapHint: 'Échanger',
    movedSuccess: 'Séance déplacée avec succès',
    swappedSuccess: 'Séances échangées avec succès',
    close: 'Fermer',
    back: 'Retour',
    noSessions: 'Aucune séance programmée',
    noDaySessions: 'Aucune séance programmée pour ce jour',
    emptyCellAdd: 'Ajouter',
    sectionWide: 'Toute la section',
    busy: 'Occupé',
    maintenance: 'Maintenance',
    disabledMaintenanceBadge: 'Désactivée (maint.)',
    maintenanceEditableHint:
      'Salle en maintenance : cette séance est temporairement désactivée mais reste modifiable par le département (changement de salle ou créneau).',
    maintenanceReadonlyHint:
      'Salle en maintenance : séance temporairement désactivée en attente de réaffectation par le département.',
    reassignRoomBtn: 'Changer de salle',
    roomsBtn: 'Salles',
    roomsModalTitle: 'État des salles',
    roomAvailableBadge: 'Disponible',
    roomMaintenanceBadge: 'En maintenance',
    setMaintenanceBtn: 'Mettre en maintenance',
    setAvailableBtn: 'Rendre disponible',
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
    typeRemplacement: 'Compensation de séance',
    motifAbsenceLabel: "Motif d'absence",
    typeHint: 'Priorité : séance supplémentaire — le rattrapage ajoute une séance sans modifier l’originale.',
    replacementHint: 'La compensation déplace la même séance (même enseignant, même groupe) vers le nouveau créneau.',
    replacementTeacherLabel: 'Remplaçant',
    dateProposedLabel: 'Date souhaitée',
    availabilityChecking: 'Vérification des conflits...',
    availabilityFree: 'Créneau sans conflit',
    availabilityBlocked: 'Créneau indisponible',
    conflictFreeHint: 'La séance de rattrapage (en plus) n’est créée que si l’enseignant, la salle et le groupe sont libres.',
    submitRequest: 'Envoyer',
    requestSent: 'Demande transmise au chef de département. L’enseignant et les étudiants seront notifiés à la validation.',
    kpiPublished: 'EDT publiés',
    kpiHours: 'Heures / sem.',
    kpiRooms: 'Salles utilisées',
    kpiPendingW4: 'Rattrapages en attente',
    printUniName: 'Université Badji Mokhtar – Annaba · جامعة باجي مختار – عنابة',
    printFacultyPrefix: 'Faculté de Technologie',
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
    sessionTypes: {
      CM: 'Cours',
      TD: 'TD',
      TP: 'TP',
      EMD: 'EMD',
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
    w4Steps: {
      DEMANDE_A2: 'Signalement (A2)',
      VERIFICATION_AUTO: 'Conflits & R13',
      DECISION_N1: 'Décision N1',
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
    publishUpdateBtn: 'Publish update',
    unlockEdt: 'Unlock',
    editAsDraftBtn: 'Edit as draft',
    openExistingDraftBtn: 'Open revision draft',
    deleteDraftBtn: 'Delete draft',
    deleteDraftModalTitle: 'Delete draft timetable?',
    deleteDraftModalBody:
      'This draft and all its sessions will be permanently deleted. If it revises a published timetable, the original remains active.',
    confirmDeleteBtn: 'Delete',
    revisionDraftBanner:
      'Revision draft: changes are saved here and will only become visible to teachers and students once you publish the update.',
    draftCreatedSuccess:
      'Revision draft created. Edit sessions freely and publish the update when ready.',
    draftDeletedSuccess: 'Draft deleted successfully.',
    updatePublishedSuccess:
      'Update published and notifications sent to affected teachers and students.',
    sectionHasEdtHint: 'This section already has a timetable for this semester.',
    addSeance: 'Add session',
    createEdt: 'New timetable',
    newEdtTitle: 'New Section Timetable',
    edtCodeLabel: 'Code',
    edtSectionLabel: 'Section',
    edtSemesterLabel: 'Semester',
    createBtn: 'Create',
    lockedBadge: 'Published',
    draftBadge: 'Draft',
    allMyEdts: 'All my sessions',
    createdSuccess: 'Session created and added to timetable',
    r13DegradedWarning:
      'Degraded mode (R13 offline): sessions are saved as unverified drafts until R13 recovers.',
    rattrapageSubmittedSuccess: 'Makeup / replacement request submitted to department',
    sessionsUnit: 'sessions',
    rattrapageBtn: 'Makeup',
    rattrapageQueueTitle: 'Makeup & Replacement Requests',
    approve: 'Approve',
    reject: 'Reject',
    cancel: 'Cancel',
    save: 'Save',
    saving: 'Saving...',
    swapHint: 'Swap',
    movedSuccess: 'Session moved successfully',
    swappedSuccess: 'Sessions swapped successfully',
    close: 'Close',
    back: 'Back',
    noSessions: 'No sessions scheduled',
    noDaySessions: 'No classes scheduled for this day',
    emptyCellAdd: 'Add',
    sectionWide: 'Entire Section',
    busy: 'Busy',
    maintenance: 'Maintenance',
    disabledMaintenanceBadge: 'Disabled (maint.)',
    maintenanceEditableHint:
      'Room under maintenance: this session is temporarily disabled and editable by the department (reassign room or slot).',
    maintenanceReadonlyHint:
      'Room under maintenance: this session is temporarily disabled until reassigned by the department.',
    reassignRoomBtn: 'Reassign room',
    roomsBtn: 'Rooms',
    roomsModalTitle: 'Room Status',
    roomAvailableBadge: 'Available',
    roomMaintenanceBadge: 'Maintenance',
    setMaintenanceBtn: 'Set maintenance',
    setAvailableBtn: 'Mark available',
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
    typeRemplacement: 'Session compensation',
    motifAbsenceLabel: 'Absence reason',
    typeHint: 'Priority: extra session — a makeup adds a new session without changing the original one.',
    replacementHint: 'Compensation moves the same session (same teacher, same group) to the new slot.',
    replacementTeacherLabel: 'Substitute',
    dateProposedLabel: 'Proposed date',
    availabilityChecking: 'Checking for conflicts...',
    availabilityFree: 'Conflict-free slot',
    availabilityBlocked: 'Slot unavailable',
    conflictFreeHint: 'The additional make-up session is created only when the teacher, the room and the group are all free.',
    submitRequest: 'Submit',
    requestSent: 'Request sent to the department head. The teacher and students are notified once it is approved.',
    kpiPublished: 'Published EDTs',
    kpiHours: 'Scheduled hrs/wk',
    kpiRooms: 'Room utilization',
    kpiPendingW4: 'Pending requests',
    printUniName: 'Université Badji Mokhtar – Annaba · جامعة باجي مختار – عنابة',
    printFacultyPrefix: 'Faculty of Technology',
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
    sessionTypes: {
      CM: 'Lecture',
      TD: 'TD',
      TP: 'TP',
      EMD: 'EMD',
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
    w4Steps: {
      DEMANDE_A2: 'Reported (A2)',
      VERIFICATION_AUTO: 'Conflicts & R13',
      DECISION_N1: 'N1 Decision',
    },
  },
};

interface ConflictPayloadItem {
  resource?: string;
  reasonCode?: string;
  message?: string;
  conflictingLabel?: string;
  roomCode?: string;
  teacherName?: string;
  groupCode?: string;
}

export function formatTimetableError(err: unknown, lang: Lang): string {
  const rawMessage = err instanceof Error ? err.message : 'Erreur';
  const payload = (err as { data?: Record<string, unknown> } | undefined)?.data;
  const conflicts = Array.isArray(payload?.conflicts)
    ? (payload.conflicts as ConflictPayloadItem[])
    : [];
  const primary = conflicts[0];
  const reasonCode =
    (typeof primary?.reasonCode === 'string' && primary.reasonCode) ||
    (typeof payload?.reasonCode === 'string' ? payload.reasonCode : '');
  const label = primary?.conflictingLabel ?? '';
  const room = primary?.roomCode ?? (typeof payload?.code === 'string' ? payload.code : '');
  const teacher = primary?.teacherName ?? '';
  const group = primary?.groupCode ?? '';

  if (reasonCode === 'ROOM_BUSY') {
    if (lang === 'ar') {
      return `لا يمكن تغيير الحصة: القاعة ${room} محجوزة في هذا التوقيت${label ? ` (${label})` : ''}.`;
    }
    if (lang === 'en') {
      return `Cannot move session: room ${room} is already booked${label ? ` (${label})` : ''}.`;
    }
    return `Impossible de déplacer : la salle ${room} est déjà occupée${label ? ` (${label})` : ''}.`;
  }

  if (reasonCode === 'TEACHER_BUSY') {
    if (lang === 'ar') {
      return `لا يمكن تغيير الحصة: الأستاذ ${teacher} لديه حصة أخرى في نفس التوقيت${label ? ` (${label})` : ''}.`;
    }
    if (lang === 'en') {
      return `Cannot move session: ${teacher || 'the instructor'} is teaching another session at this slot${label ? ` (${label})` : ''}.`;
    }
    return `Impossible de déplacer : ${teacher || "l'enseignant"} a déjà un cours sur ce créneau${label ? ` (${label})` : ''}.`;
  }

  if (reasonCode === 'SECTION_CM_HAS_GROUPS') {
    if (lang === 'ar') {
      return `لا يمكن نقل المحاضرة (Cour) إلى هذا التوقيت لأن الشعبة لديها حصص تيدي أو تيبي مبرمجة فيه${label ? ` (${label})` : ''}.`;
    }
    if (lang === 'en') {
      return `Cannot move Cour here: the section has TD/TP sessions scheduled at this slot${label ? ` (${label})` : ''}.`;
    }
    return `Impossible de placer un Cour ici : la section a déjà des séances TD/TP sur ce créneau${label ? ` (${label})` : ''}.`;
  }

  if (reasonCode === 'SECTION_CM_BLOCKS_GROUP') {
    if (lang === 'ar') {
      return `لا يمكن نقل الحصة إلى هذا التوقيت لأن الشعبة لديها محاضرة (Cour) في نفس الوقت${label ? ` (${label})` : ''}.`;
    }
    if (lang === 'en') {
      return `Cannot move session here: a section-wide Cour is scheduled at this slot${label ? ` (${label})` : ''}.`;
    }
    return `Impossible de déplacer ici : un Cour de la section occupe déjà ce créneau${label ? ` (${label})` : ''}.`;
  }

  if (reasonCode === 'GROUP_BUSY') {
    if (lang === 'ar') {
      return `لا يمكن تغيير الحصة: الفوج ${group} لديه حصة أخرى في نفس التوقيت${label ? ` (${label})` : ''}.`;
    }
    if (lang === 'en') {
      return `Cannot move session: group ${group} already has a session at this slot${label ? ` (${label})` : ''}.`;
    }
    return `Impossible de déplacer : le groupe ${group} a déjà une séance sur ce créneau${label ? ` (${label})` : ''}.`;
  }

  if (reasonCode === 'MAINTENANCE' || /maintenance\s*\(r13\)/i.test(rawMessage)) {
    if (lang === 'ar') {
      return `لا يمكن تغيير الحصة: القاعة ${room} في حالة صيانة (R13) خلال هذا التوقيت.`;
    }
    if (lang === 'en') {
      return `Cannot move session: room ${room} is under maintenance (R13) at this slot.`;
    }
    return `Impossible de déplacer : salle ${room} en maintenance (R13) sur ce créneau.`;
  }

  if (reasonCode === 'EDT_LOCKED' || /verrouillé/i.test(rawMessage)) {
    if (lang === 'ar') {
      return 'لا يمكن تعديل الحصص لأن هذا الجدول منشور ومقفل.';
    }
    if (lang === 'en') {
      return 'Cannot modify sessions: this timetable is published and locked.';
    }
    return 'Impossible de modifier : cet emploi du temps est publié et verrouillé.';
  }

  if (/amphithéâtre/i.test(rawMessage)) {
    if (lang === 'ar') {
      return 'المحاضرة (Cour) يجب أن تكون في مدرج (AMPHI) وليس في قاعة TD أو TP.';
    }
  }

  if (/capacité insuffisante/i.test(rawMessage)) {
    if (lang === 'ar') {
      return 'لا يمكن استخدام هذه القاعة لأن سعتها أقل من عدد الطلبة المطلوب.';
    }
  }

  if (/vendredi/i.test(rawMessage)) {
    if (lang === 'ar') {
      return 'لا يمكن برمجة حصة يوم الجمعة لأنه يوم عطلة.';
    }
  }

  return rawMessage;
}

export function formatRoomStatusBanner(
  payload: {
    code: string;
    statut: 'DISPONIBLE' | 'MAINTENANCE';
    disabledSeancesCount: number;
  },
  lang: Lang
): string {
  if (payload.statut === 'MAINTENANCE') {
    if (lang === 'ar') {
      return payload.disabledSeancesCount > 0
        ? `تم وضع القاعة ${payload.code} تحت الصيانة — تم تعطيل ${payload.disabledSeancesCount} حصة وإشعار الأستاذ والتلاميذ.`
        : `تم وضع القاعة ${payload.code} تحت الصيانة وهي الآن غير متاحة.`;
    }
    if (lang === 'en') {
      return payload.disabledSeancesCount > 0
        ? `Room ${payload.code} set to maintenance — ${payload.disabledSeancesCount} session(s) cancelled and instructor/students notified.`
        : `Room ${payload.code} is now under maintenance and unavailable.`;
    }
    return payload.disabledSeancesCount > 0
      ? `Salle ${payload.code} mise en maintenance — ${payload.disabledSeancesCount} séance(s) annulée(s), enseignant et étudiants notifiés.`
      : `Salle ${payload.code} mise en maintenance et indisponible.`;
  }

  if (lang === 'ar') {
    return `تمت إعادة القاعة ${payload.code} إلى حالة متاحة.`;
  }
  if (lang === 'en') {
    return `Room ${payload.code} is available again.`;
  }
  return `Salle ${payload.code} à nouveau disponible.`;
}

const UBMA_DEPT_PRINT_LABELS: Record<
  'INFO' | 'MATH',
  Record<Lang, { faculty: string; department: string }>
> = {
  INFO: {
    ar: { faculty: 'كلية التكنولوجيا', department: 'قسم الإعلام الآلي' },
    fr: { faculty: 'Faculté de Technologie', department: "Département d'Informatique" },
    en: { faculty: 'Faculty of Technology', department: 'Department of Computer Science' },
  },
  MATH: {
    ar: { faculty: 'كلية العلوم', department: 'قسم الرياضيات' },
    fr: { faculty: 'Faculté des Sciences', department: 'Département de Mathématiques' },
    en: { faculty: 'Faculty of Sciences', department: 'Department of Mathematics' },
  },
};

export function formatPrintFacultyAndDepartment(
  lang: Lang,
  departementNom?: string | null,
  departementCode?: string | null
): string {
  const code = (departementCode ?? '').trim().toUpperCase();
  const nom = (departementNom ?? '').trim();

  if (code === 'MATH' || /math/i.test(nom)) {
    const entry = UBMA_DEPT_PRINT_LABELS.MATH[lang];
    return `${entry.faculty} · ${entry.department}`;
  }

  if (code === 'INFO' || /info/i.test(nom)) {
    const entry = UBMA_DEPT_PRINT_LABELS.INFO[lang];
    return `${entry.faculty} · ${entry.department}`;
  }

  const fallbackFaculty = M1_LABELS[lang].printFacultyPrefix;
  return nom ? `${fallbackFaculty} · ${nom}` : fallbackFaculty;
}
