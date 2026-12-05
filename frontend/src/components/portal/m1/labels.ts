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
  demoConflictsBtn: string;
  debtWarningTitle: string;
  debtOverlapWith: string;
  debtOverlapOnDay: string;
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
  printExamDocTitle: string;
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
  structureView: string;
  structureTitle: string;
  semestersTab: string;
  modulesTab: string;
  teachersTab: string;
  createSemesterBtn: string;
  semesterCodeLabel: string;
  semesterNameLabel: string;
  semesterPeriodLabel: string;
  semesterLevelLabel: string;
  semesterStartLabel: string;
  semesterEndLabel: string;
  semesterModulesRequiredHint: string;
  semesterModulesRequiredError: string;
  semesterModulesLabel: string;
  semesterSectionsLabel: string;
  addSectionToSemesterBtn: string;
  existingSectionOption: string;
  newSectionOption: string;
  sectionGroupCountLabel: string;
  sectionCapacityLabel: string;
  openTimetableBtn: string;
  createTimetableForSectionBtn: string;
  semesterCreatedSuccess: string;
  semesterUpdatedSuccess: string;
  sectionAddedSuccess: string;
  createModuleBtn: string;
  moduleCodeLabel: string;
  moduleNameLabel: string;
  moduleSpecialiteLabel: string;
  moduleTypesLabel: string;
  moduleTypesRequiredError: string;
  moduleTeachersLabel: string;
  moduleHoursLabel: string;
  moduleSavedSuccess: string;
  moduleTeachersSavedSuccess: string;
  teacherRankLabel: string;
  teacherStatusLabel: string;
  teacherSpecialiteLabel: string;
  teacherCmExceptionLabel: string;
  teacherCmExceptionHint: string;
  teacherRankSavedSuccess: string;
  rankLabels: Record<string, string>;
  allowedTypesPrefix: string;
  weekEditBanner: string;
  weekAddBanner: string;
  weekModifiedBadge: string;
  weekAddedBadge: string;
  weekOverrideSavedSuccess: string;
  weekSessionAddedSuccess: string;
  weekMotifLabel: string;
  weekDateLabel: string;
  weekEditableHint: string;
  rattrapageRoomAssignedByChefHint: string;
  approveRattrapageTitle: string;
  chooseRoomForRattrapageLabel: string;
  confirmApproveWithRoomBtn: string;
  roomRequiredError: string;
  pendingRattrapagesOnGridHint: string;
  teacherModulesLabel: string;
  proposeModulesChangeBtn: string;
  submitToDeanBtn: string;
  pendingDeanApprovalBadge: string;
  deanApprovalNotice: string;
  teacherModulesProposedSuccess: string;
  motifOptionalLabel: string;
  noChangesDetectedError: string;
  pdfSectionOption: string;
  uploadPdfTitle: string;
  uploadPdfHint: string;
  pdfParsingLabel: string;
  pdfDetectedMetadata: string;
  pdfStudentsCountLabel: string;
  pdfImportConfirmBtn: string;
  pdfImportSuccess: string;
  generateTimetableBtn: string;
  generateModalTitle: string;
  generateModalSubtitle: string;
  generateStep1Title: string;
  generateStep2Title: string;
  generateStep3Title: string;
  generatePrioritizeWishesLabel: string;
  generateAllowEveningLabel: string;
  generateStartBtn: string;
  generatingLabel: string;
  generateSuccessTitle: string;
  generateConflictsZeroBadge: string;
  generatePlacedStat: string;
  generateWishesStat: string;
  generateRank1Stat: string;
  generateOpenDraftBtn: string;
  generateDraftNote: string;
  generateTeacherBreakdown: string;
  generateUnplacedWarn: string;
  generateModulesCountLabel: string;
  generateOrUploadPdfHint: string;
  generateCreateRevisionLabel: string;
  generateViewWishesBtn: string;
  generateHideWishesBtn: string;
  generateTeachersWithWishesChip: string;
  generateTeachersNoWishChip: string;
  generateScarceModuleBadge: string;
  generateContentionModuleBadge: string;
  generateFallbackStat: string;
  generateSatisfiedTeachersStat: string;
  generatePreferredSlotsStat: string;
  generateModuleCoverageTab: string;
  generateWishedColLabel: string;
  generateAssignedColLabel: string;
  generateNoWishSubmittedLabel: string;
  generateOutcomeLabels: Record<string, string>;
  generateMatchLabels: Record<string, string>;
  generateDropPdfShort: string;
  generateWishesToggleShort: string;
  generateEveningToggleShort: string;
  generateRevisionToggleShort: string;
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
    demoConflictsBtn: 'جدول تجريبي (5 تعارضات)',
    debtWarningTitle: 'تنبيه طالب متعثر (E-10 / RG-21): ',
    debtOverlapWith: 'يتعارض مع',
    debtOverlapOnDay: 'يوم',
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
    printExamDocTitle: 'جدول الامتحانات الزمني الرسمي',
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
    structureView: 'الهيكلة البيداغوجية',
    structureTitle: 'هيكلة السداسيات، المقاييس والأساتذة',
    semestersTab: 'السداسيات والشعب',
    modulesTab: 'المقاييس والأساتذة',
    teachersTab: 'رتب الأساتذة والصلاحيات',
    createSemesterBtn: 'إنشاء سداسي جديد',
    semesterCodeLabel: 'رمز السداسي',
    semesterNameLabel: 'التسمية',
    semesterPeriodLabel: 'الفترة',
    semesterLevelLabel: 'المستوى',
    semesterStartLabel: 'تاريخ البداية',
    semesterEndLabel: 'تاريخ النهاية',
    semesterModulesRequiredHint: 'إجباري: يجب اختيار مقياس واحد على الأقل لإنشاء السداسي.',
    semesterModulesRequiredError: 'لا يمكن إنشاء سداسي بدون تحديد مقياس واحد على الأقل.',
    semesterModulesLabel: 'المقاييس المبرمجة في السداسي',
    semesterSectionsLabel: 'الشعب (Sections) والأفواج',
    addSectionToSemesterBtn: 'إضافة شعبة للسداسي',
    existingSectionOption: 'ربط شعبة موجودة',
    newSectionOption: 'إنشاء شعبة جديدة + أفواج',
    sectionGroupCountLabel: 'عدد الأفواج',
    sectionCapacityLabel: 'سعة الفوج',
    openTimetableBtn: 'فتح الجدول',
    createTimetableForSectionBtn: 'إنشاء جدول للشعبة',
    semesterCreatedSuccess: 'تم إنشاء السداسي وتثبيت مقاييسه بنجاح.',
    semesterUpdatedSuccess: 'تم تحديث مقاييس السداسي بنجاح.',
    sectionAddedSuccess: 'تمت إضافة الشعبة إلى السداسي بنجاح.',
    createModuleBtn: 'إضافة مقياس جديد',
    moduleCodeLabel: 'رمز المقياس',
    moduleNameLabel: 'اسم المقياس',
    moduleSpecialiteLabel: 'التخصص',
    moduleTypesLabel: 'أنواع الحصص المفعّلة',
    moduleTypesRequiredError: 'يجب تفعيل نوع حصة واحد على الأقل (Cour أو TD أو TP).',
    moduleTeachersLabel: 'الأساتذة المسؤولون عن المقياس',
    moduleHoursLabel: 'الحجم الساعي',
    moduleSavedSuccess: 'تم حفظ إعدادات المقياس بنجاح.',
    moduleTeachersSavedSuccess: 'تم تحديث قائمة أساتذة المقياس.',
    teacherRankLabel: 'الرتبة الجامعية',
    teacherStatusLabel: 'الوضعية',
    teacherSpecialiteLabel: 'التخصص',
    teacherCmExceptionLabel: 'استثناء تدريس المحاضرة (CM) لـ MAA',
    teacherCmExceptionHint: 'يسمح للأستاذ المساعد قسم أ (MAA) بتدريس المحاضرات بشكل استثنائي.',
    teacherRankSavedSuccess: 'تم تحديث رتبة وصلاحيات الأستاذ بنجاح.',
    rankLabels: {
      PR: 'أستاذ التعليم العالي (PR)',
      MCA: 'أستاذ محاضر أ (MCA)',
      MCB: 'أستاذ محاضر ب (MCB)',
      MAA: 'أستاذ مساعد أ (MAA)',
      MAB: 'أستاذ مساعد ب (MAB)',
      VACATAIRE: 'أستاذ متعاقد (Vacataire)',
    },
    allowedTypesPrefix: 'يُدرّس:',
    weekEditBanner: 'تعديل خاص بهذا الأسبوع فقط — لن تتأثر الأسابيع الأخرى وسيصل إشعار للأستاذ والطلبة.',
    weekAddBanner: 'إضافة حصة خاصة بهذا الأسبوع فقط — سيصل إشعار للأستاذ والطلبة فور الحفظ.',
    weekModifiedBadge: 'معدّلة',
    weekAddedBadge: 'حصة إضافية',
    weekOverrideSavedSuccess: 'تم تعديل الحصة لهذا الأسبوع وإرسال إشعار للأستاذ والطلبة.',
    weekSessionAddedSuccess: 'تمت إضافة الحصة لهذا الأسبوع وإرسال إشعار للأستاذ والطلبة.',
    weekMotifLabel: 'ملاحظة / سبب التغيير (يصل في الإشعار)',
    weekDateLabel: 'تاريخ الحصة في هذا الأسبوع',
    weekEditableHint: 'يمكن لرئيس القسم تعديل أي حصة أو إضافة حصة في هذا الأسبوع مباشرة دون المساس ببقية الأسابيع.',
    rattrapageRoomAssignedByChefHint: 'القاعة يختارها رئيس القسم عند قبول الطلب.',
    approveRattrapageTitle: 'قبول الاستدراك واختيار القاعة',
    chooseRoomForRattrapageLabel: 'اختر القاعة المناسبة (إجباري للقبول)',
    confirmApproveWithRoomBtn: 'تأكيد القبول بالقاعة المختارة',
    roomRequiredError: 'يجب اختيار قاعة متاحة لقبول الحصة الاستدراكية.',
    pendingRattrapagesOnGridHint: 'طلبات الاستدراك المعلقة تظهر هنا للمعالجة حتى على الجداول المنشورة.',
    teacherModulesLabel: 'المقاييس المسندة للأستاذ',
    proposeModulesChangeBtn: 'تعديل المقاييس',
    submitToDeanBtn: 'إرسال لمصادقة العميد',
    pendingDeanApprovalBadge: 'بانتظار مصادقة العميد',
    deanApprovalNotice: 'تغيير مقاييس الأستاذ يُرسل تلقائياً للعميد للمصادقة قبل التفعيل.',
    teacherModulesProposedSuccess: 'تم إرسال اقتراح تغيير مقاييس الأستاذ إلى العميد للمصادقة.',
    motifOptionalLabel: 'سبب التغيير (اختياري)',
    noChangesDetectedError: 'لم يتم إجراء أي تغيير على قائمة مقاييس هذا الأستاذ.',
    pdfSectionOption: 'استيراد PDF (طلبة وأفواج)',
    uploadPdfTitle: 'رفع قائمة الطلبة (PDF)',
    uploadPdfHint: 'استخراج تلقائي للأقسام والأفواج وأسماء الطلبة من ملف PDF.',
    pdfParsingLabel: 'جاري تحليل ملف PDF واستخراج القوائم...',
    pdfDetectedMetadata: 'البيانات المستخرجة',
    pdfStudentsCountLabel: 'طالب',
    pdfImportConfirmBtn: 'إنشاء القسم واستيراد الطلبة',
    pdfImportSuccess: 'تم استيراد القسم والأفواج والطلبة بنجاح.',
    generateTimetableBtn: 'توليد جدول تلقائي',
    generateModalTitle: 'توليد جدول التوقيت التلقائي',
    generateModalSubtitle: 'خوارزمية ذكية بدون تعارضات تُعطي الأولوية لرغبات الأساتذة وتُنشئ مسودة قابلة للتعديل.',
    generateStep1Title: '1. السداسي والمقاييس الملزمة',
    generateStep2Title: '2. القسم والأفواج (أو رفع PDF)',
    generateStep3Title: '3. خيارات التوليد والتوزيع',
    generatePrioritizeWishesLabel: 'إعطاء الأولوية لرغبات الأساتذة (المقياس والأوقات المفضلة)',
    generateAllowEveningLabel: 'استخدام الحصص المسائية عند امتلاء الفترة الصباحية فقط',
    generateStartBtn: 'بدء التوليد الذكي',
    generatingLabel: 'جاري تشغيل الخوارزمية والتحقق من التعارضات...',
    generateSuccessTitle: 'تم توليد الجدول بنجاح (مسودة قابلة للتعديل)',
    generateConflictsZeroBadge: '0 تعارضات — تم التحقق بالكامل',
    generatePlacedStat: 'الحصص المبرمجة',
    generateWishesStat: 'رغبات محترمة',
    generateRank1Stat: 'اختيار أول للأساتذة',
    generateOpenDraftBtn: 'فتح المسودة للتعديل والمراجعة',
    generateDraftNote: 'الجدول المحفوظ في وضع «مسودة» ويمكنك سحب أو تعديل أي حصة قبل النشر النهائي.',
    generateTeacherBreakdown: 'توزيع الأحمال على الأساتذة',
    generateUnplacedWarn: 'حصص تعذّر برمجتها (يرجى مراجعة القاعات أو الأساتذة)',
    generateModulesCountLabel: 'المقاييس المبرمجة',
    generateOrUploadPdfHint: 'اختر قسماً موجوداً أو ارفع ملف PDF لاستخراجه فوراً',
    generateCreateRevisionLabel: 'إنشاء نسخة مسودة للتعديل إذا كان الجدول منشوراً',
    generateViewWishesBtn: 'عرض رغبات الأساتذة',
    generateHideWishesBtn: 'إخفاء رغبات الأساتذة',
    generateTeachersWithWishesChip: 'أستاذ قدّم رغباته',
    generateTeachersNoWishChip: 'بدون رغبات',
    generateScarceModuleBadge: 'نقص رغبات/أساتذة',
    generateContentionModuleBadge: 'تزاحم رغبات',
    generateFallbackStat: 'تعيين اضطراري',
    generateSatisfiedTeachersStat: 'أساتذة تحققت رغباتهم',
    generatePreferredSlotsStat: 'أوقات مفضلة محترمة',
    generateModuleCoverageTab: 'تغطية المقاييس والرغبات',
    generateWishedColLabel: 'رغبته المقدّمة',
    generateAssignedColLabel: 'ما أُسند له',
    generateNoWishSubmittedLabel: 'لم يقدّم رغبات',
    generateOutcomeLabels: {
      WISH_HONORED: 'رغبة محققة',
      PARTIAL_WISH: 'رغبة جزئية',
      SCARCE_FALLBACK: 'تعيين لنقص الأساتذة',
      NO_WISH_ASSIGNED: 'أُسند بدون رغبة',
      IDLE_CONTENTION: 'تزاحم (0 حصة)',
      IDLE_NO_WISH: 'بدون رغبة (0 حصة)',
    },
    generateMatchLabels: {
      RANK_1: 'رغبة #1',
      RANK_2_PLUS: 'رغبة #2/3',
      SAME_MODULE_OTHER_TYPE: 'نفس المقياس',
      FALLBACK_SCARCE: 'تعيين اضطراري',
      NO_WISH: 'بدون رغبة',
    },
    generateDropPdfShort: 'اسحب ملف PDF هنا أو اضغط للرفع',
    generateWishesToggleShort: 'أولوية الرغبات',
    generateEveningToggleShort: 'حصص مسائية',
    generateRevisionToggleShort: 'نسخة مسودة جديدة',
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
    demoConflictsBtn: 'EDT démo (5 conflits)',
    debtWarningTitle: 'Avertissement étudiant endetté (E-10 / RG-21) : ',
    debtOverlapWith: 'chevauche',
    debtOverlapOnDay: 'le',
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
    printExamDocTitle: 'Calendrier officiel des examens',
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
    structureView: 'Structure',
    structureTitle: 'Semestres, Modules & Rangs Enseignants',
    semestersTab: 'Semestres & Sections',
    modulesTab: 'Modules & Équipe',
    teachersTab: 'Rangs & Habilitations',
    createSemesterBtn: 'Nouveau semestre',
    semesterCodeLabel: 'Code semestre',
    semesterNameLabel: 'Intitulé',
    semesterPeriodLabel: 'Période',
    semesterLevelLabel: 'Niveau',
    semesterStartLabel: 'Date début',
    semesterEndLabel: 'Date fin',
    semesterModulesRequiredHint: 'Obligatoire : sélectionnez au moins un module pour créer ce semestre.',
    semesterModulesRequiredError: 'Impossible de créer un semestre sans sélectionner au moins un module.',
    semesterModulesLabel: 'Modules du semestre',
    semesterSectionsLabel: 'Sections & Groupes',
    addSectionToSemesterBtn: 'Ajouter une section',
    existingSectionOption: 'Associer une section existante',
    newSectionOption: 'Créer une section + groupes',
    sectionGroupCountLabel: 'Nombre de groupes',
    sectionCapacityLabel: 'Capacité / groupe',
    openTimetableBtn: 'Ouvrir EDT',
    createTimetableForSectionBtn: 'Créer EDT',
    semesterCreatedSuccess: 'Semestre créé et modules associés avec succès.',
    semesterUpdatedSuccess: 'Modules du semestre mis à jour.',
    sectionAddedSuccess: 'Section ajoutée au semestre.',
    createModuleBtn: 'Nouveau module',
    moduleCodeLabel: 'Code module',
    moduleNameLabel: 'Intitulé du module',
    moduleSpecialiteLabel: 'Spécialité',
    moduleTypesLabel: 'Types de séances activés',
    moduleTypesRequiredError: 'Activez au moins un type de séance (CM, TD ou TP).',
    moduleTeachersLabel: 'Enseignants affectés au module',
    moduleHoursLabel: 'Volume horaire',
    moduleSavedSuccess: 'Paramètres du module enregistrés.',
    moduleTeachersSavedSuccess: 'Équipe pédagogique du module mise à jour.',
    teacherRankLabel: 'Grade universitaire',
    teacherStatusLabel: 'Statut',
    teacherSpecialiteLabel: 'Spécialité',
    teacherCmExceptionLabel: 'Exception CM autorisée (MAA)',
    teacherCmExceptionHint: 'Autorise exceptionnellement ce Maître-Assistant A (MAA) à assurer des cours magistraux (CM).',
    teacherRankSavedSuccess: 'Grade et habilitations mis à jour.',
    rankLabels: {
      PR: 'Professeur (PR)',
      MCA: 'Maître de Conférences A (MCA)',
      MCB: 'Maître de Conférences B (MCB)',
      MAA: 'Maître-Assistant A (MAA)',
      MAB: 'Maître-Assistant B (MAB)',
      VACATAIRE: 'Enseignant Vacataire / Contractuel',
    },
    allowedTypesPrefix: 'Assure :',
    weekEditBanner: 'Modification limitée à cette semaine uniquement — les autres semaines restent inchangées et une notification sera envoyée.',
    weekAddBanner: 'Séance ponctuelle ajoutée pour cette semaine uniquement — enseignant et étudiants seront notifiés.',
    weekModifiedBadge: 'Modifiée',
    weekAddedBadge: 'Ponctuelle',
    weekOverrideSavedSuccess: 'Séance mise à jour pour cette semaine ; enseignant et étudiants notifiés.',
    weekSessionAddedSuccess: 'Séance ajoutée pour cette semaine ; enseignant et étudiants notifiés.',
    weekMotifLabel: 'Motif / note (envoyé dans la notification)',
    weekDateLabel: 'Date de la séance dans cette semaine',
    weekEditableHint: 'Le chef de département peut modifier ou ajouter une séance sur cette semaine sans impacter le reste du semestre.',
    rattrapageRoomAssignedByChefHint: 'La salle sera choisie par le chef de département lors de la validation.',
    approveRattrapageTitle: 'Valider le rattrapage & choisir une salle',
    chooseRoomForRattrapageLabel: 'Sélectionner une salle disponible (obligatoire)',
    confirmApproveWithRoomBtn: 'Valider avec cette salle',
    roomRequiredError: 'Veuillez sélectionner une salle disponible pour valider ce rattrapage.',
    pendingRattrapagesOnGridHint: 'Les demandes de rattrapage en attente restent visibles ici même sur un planning publié.',
    teacherModulesLabel: 'Modules enseignés',
    proposeModulesChangeBtn: 'Modifier ses modules',
    submitToDeanBtn: 'Soumettre au Doyen',
    pendingDeanApprovalBadge: 'En attente du Doyen',
    deanApprovalNotice: 'Tout changement de modules nécessite la validation du Doyen.',
    teacherModulesProposedSuccess: 'Proposition transmise au Doyen pour validation.',
    motifOptionalLabel: 'Motif du changement (optionnel)',
    noChangesDetectedError: 'Aucun changement détecté par rapport aux modules actuels.',
    pdfSectionOption: 'Importer PDF',
    uploadPdfTitle: 'Importer la liste PDF (Section / Groupes)',
    uploadPdfHint: 'Extraction automatique des sections, groupes et noms d’étudiants.',
    pdfParsingLabel: 'Analyse du PDF et extraction des groupes...',
    pdfDetectedMetadata: 'Métadonnées détectées',
    pdfStudentsCountLabel: 'étudiants',
    pdfImportConfirmBtn: 'Créer la section & importer',
    pdfImportSuccess: 'Section, groupes et étudiants importés avec succès.',
    generateTimetableBtn: 'Générer l’emploi du temps',
    generateModalTitle: 'Générateur automatique d’emploi du temps',
    generateModalSubtitle: 'Algorithme sans conflit priorisant les vœux enseignants, enregistré en brouillon modifiable.',
    generateStep1Title: '1. Semestre & modules obligatoires',
    generateStep2Title: '2. Section & groupes (ou import PDF)',
    generateStep3Title: '3. Paramètres de génération',
    generatePrioritizeWishesLabel: 'Prioriser les vœux des enseignants (modules et créneaux préférés)',
    generateAllowEveningLabel: 'Autoriser les créneaux du soir en dernier recours',
    generateStartBtn: 'Lancer la génération',
    generatingLabel: 'Calcul CSP & vérification zéro conflit en cours...',
    generateSuccessTitle: 'Emploi du temps généré (Brouillon modifiable)',
    generateConflictsZeroBadge: '0 conflit — vérifié mathématiquement',
    generatePlacedStat: 'Séances placées',
    generateWishesStat: 'Vœux honorés',
    generateRank1Stat: 'Choix n°1',
    generateOpenDraftBtn: 'Ouvrir le brouillon pour modifier',
    generateDraftNote: 'Le planning est enregistré en BROUILLON : vous pouvez modifier, permuter ou ajuster avant publication.',
    generateTeacherBreakdown: 'Répartition des charges enseignants',
    generateUnplacedWarn: 'Séances non placées (vérifiez salles ou habilitations)',
    generateModulesCountLabel: 'Modules inclus',
    generateOrUploadPdfHint: 'Sélectionnez une section ou importez directement son PDF',
    generateCreateRevisionLabel: 'Créer un brouillon de révision si un EDT est déjà publié',
    generateViewWishesBtn: 'Voir les vœux enseignants',
    generateHideWishesBtn: 'Masquer les vœux',
    generateTeachersWithWishesChip: 'enseignants avec vœux',
    generateTeachersNoWishChip: 'sans vœux',
    generateScarceModuleBadge: 'Peu demandé',
    generateContentionModuleBadge: 'Forte demande',
    generateFallbackStat: 'Hors vœux / secours',
    generateSatisfiedTeachersStat: 'Vœux satisfaits (enseign.)',
    generatePreferredSlotsStat: 'Créneaux préférés',
    generateModuleCoverageTab: 'Couverture par module',
    generateWishedColLabel: 'Vœux déclarés',
    generateAssignedColLabel: 'Affecté réel',
    generateNoWishSubmittedLabel: 'Aucun vœu saisi',
    generateOutcomeLabels: {
      WISH_HONORED: 'Vœu honoré',
      PARTIAL_WISH: 'Vœu partiel',
      SCARCE_FALLBACK: 'Nécessité service',
      NO_WISH_ASSIGNED: 'Affecté sans vœu',
      IDLE_CONTENTION: 'Concurrence (0h)',
      IDLE_NO_WISH: 'Sans vœu (0h)',
    },
    generateMatchLabels: {
      RANK_1: 'Choix #1',
      RANK_2_PLUS: 'Choix #2/3',
      SAME_MODULE_OTHER_TYPE: 'Même module',
      FALLBACK_SCARCE: 'Nécessité',
      NO_WISH: 'Sans vœu',
    },
    generateDropPdfShort: 'Glisser un PDF ici ou cliquer',
    generateWishesToggleShort: 'Priorité aux vœux',
    generateEveningToggleShort: 'Créneaux du soir',
    generateRevisionToggleShort: 'Brouillon de révision',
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
    demoConflictsBtn: 'Demo timetable (5 conflicts)',
    debtWarningTitle: 'Indebted student warning (E-10 / RG-21): ',
    debtOverlapWith: 'overlaps',
    debtOverlapOnDay: 'on',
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
    printExamDocTitle: 'Official Exam Timetable',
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
    structureView: 'Academic Setup',
    structureTitle: 'Semesters, Modules & Teacher Ranks',
    semestersTab: 'Semesters & Sections',
    modulesTab: 'Modules & Teachers',
    teachersTab: 'Teacher Ranks',
    createSemesterBtn: 'New semester',
    semesterCodeLabel: 'Semester code',
    semesterNameLabel: 'Name',
    semesterPeriodLabel: 'Period',
    semesterLevelLabel: 'Level',
    semesterStartLabel: 'Start date',
    semesterEndLabel: 'End date',
    semesterModulesRequiredHint: 'Required: select at least one module to create a semester.',
    semesterModulesRequiredError: 'Cannot create a semester without assigning at least one module.',
    semesterModulesLabel: 'Modules included in semester',
    semesterSectionsLabel: 'Sections & Groups',
    addSectionToSemesterBtn: 'Add section to semester',
    existingSectionOption: 'Attach existing section',
    newSectionOption: 'Create new section + groups',
    sectionGroupCountLabel: 'Number of groups',
    sectionCapacityLabel: 'Group capacity',
    openTimetableBtn: 'Open EDT',
    createTimetableForSectionBtn: 'Create EDT',
    semesterCreatedSuccess: 'Semester created with selected modules.',
    semesterUpdatedSuccess: 'Semester modules updated.',
    sectionAddedSuccess: 'Section added to semester.',
    createModuleBtn: 'New module',
    moduleCodeLabel: 'Module code',
    moduleNameLabel: 'Module title',
    moduleSpecialiteLabel: 'Specialty',
    moduleTypesLabel: 'Enabled session types',
    moduleTypesRequiredError: 'Enable at least one session type (CM, TD, or TP).',
    moduleTeachersLabel: 'Assigned teachers',
    moduleHoursLabel: 'Target hours',
    moduleSavedSuccess: 'Module settings saved.',
    moduleTeachersSavedSuccess: 'Module teaching team updated.',
    teacherRankLabel: 'Academic rank',
    teacherStatusLabel: 'Contract status',
    teacherSpecialiteLabel: 'Specialty',
    teacherCmExceptionLabel: 'Allow CM lecture exception (MAA)',
    teacherCmExceptionHint: 'Grants an explicit exception allowing this MAA instructor to deliver CM lectures.',
    teacherRankSavedSuccess: 'Teacher rank and permissions updated.',
    rankLabels: {
      PR: 'Professor (PR)',
      MCA: 'Associate Professor A (MCA)',
      MCB: 'Associate Professor B (MCB)',
      MAA: 'Assistant Professor A (MAA)',
      MAB: 'Assistant Professor B (MAB)',
      VACATAIRE: 'Contract / Adjunct Lecturer (Vacataire)',
    },
    allowedTypesPrefix: 'Can teach:',
    weekEditBanner: 'Week-specific edit — other weeks remain untouched and notifications will be sent to the instructor and students.',
    weekAddBanner: 'Week-specific session — added to this week only and notifies the instructor and students.',
    weekModifiedBadge: 'Edited',
    weekAddedBadge: 'Extra',
    weekOverrideSavedSuccess: 'Week session updated and instructor/students notified.',
    weekSessionAddedSuccess: 'Week session added and instructor/students notified.',
    weekMotifLabel: 'Change note / reason (included in notification)',
    weekDateLabel: 'Session date in this week',
    weekEditableHint: 'Department Head can edit or add sessions for this specific week without altering other weeks.',
    rattrapageRoomAssignedByChefHint: 'Room assignment is selected by the Department Head upon approval.',
    approveRattrapageTitle: 'Approve Makeup & Select Room',
    chooseRoomForRattrapageLabel: 'Select an available compatible room (required)',
    confirmApproveWithRoomBtn: 'Confirm Approval with Room',
    roomRequiredError: 'Please select an available room to approve this makeup session.',
    pendingRattrapagesOnGridHint: 'Pending makeup requests stay visible here for action even on published timetables.',
    teacherModulesLabel: 'Assigned Modules',
    proposeModulesChangeBtn: 'Edit modules',
    submitToDeanBtn: 'Send to Dean',
    pendingDeanApprovalBadge: 'Pending Dean approval',
    deanApprovalNotice: 'Changes to a teacher’s modules require Dean approval before taking effect.',
    teacherModulesProposedSuccess: 'Module change request sent to the Dean for approval.',
    motifOptionalLabel: 'Reason for change (optional)',
    noChangesDetectedError: 'No changes made compared to the teacher’s current modules.',
    pdfSectionOption: 'Import PDF',
    uploadPdfTitle: 'Upload Student Roster PDF',
    uploadPdfHint: 'Automatically extracts sections, groups, and all student names.',
    pdfParsingLabel: 'Parsing PDF and extracting groups...',
    pdfDetectedMetadata: 'Detected metadata',
    pdfStudentsCountLabel: 'students',
    pdfImportConfirmBtn: 'Create Section & Import Students',
    pdfImportSuccess: 'Section, groups, and students imported successfully.',
    generateTimetableBtn: 'Generate Timetable',
    generateModalTitle: 'Automatic Timetable Generator',
    generateModalSubtitle: 'Zero-conflict solver prioritizing teacher wishes, saved as an editable draft.',
    generateStep1Title: '1. Semester & Required Modules',
    generateStep2Title: '2. Section & Groups (or PDF Upload)',
    generateStep3Title: '3. Scheduling Options',
    generatePrioritizeWishesLabel: 'Prioritize teacher wishes (ranked module & time preferences)',
    generateAllowEveningLabel: 'Allow evening fallback slots if daytime slots are full',
    generateStartBtn: 'Generate Draft Timetable',
    generatingLabel: 'Running conflict-free CSP solver...',
    generateSuccessTitle: 'Timetable Generated (Editable Draft)',
    generateConflictsZeroBadge: '0 Conflicts — Fully Verified',
    generatePlacedStat: 'Sessions Placed',
    generateWishesStat: 'Wishes Honored',
    generateRank1Stat: '1st Choice Matches',
    generateOpenDraftBtn: 'Open Draft to Edit',
    generateDraftNote: 'Saved as an editable DRAFT so you can drag, swap, or adjust any session before publishing.',
    generateTeacherBreakdown: 'Teacher Workload Distribution',
    generateUnplacedWarn: 'Unplaced Sessions (check room capacity or teacher assignments)',
    generateModulesCountLabel: 'Active Modules',
    generateOrUploadPdfHint: 'Select an existing section or upload a PDF student roster directly',
    generateCreateRevisionLabel: 'Create a revision draft if a published timetable already exists',
    generateViewWishesBtn: 'View Teacher Wishes',
    generateHideWishesBtn: 'Hide Teacher Wishes',
    generateTeachersWithWishesChip: 'teachers submitted wishes',
    generateTeachersNoWishChip: 'no wishes submitted',
    generateScarceModuleBadge: 'Low demand',
    generateContentionModuleBadge: 'High demand',
    generateFallbackStat: 'Fallback (Non-Wish)',
    generateSatisfiedTeachersStat: 'Teachers w/ Wish Met',
    generatePreferredSlotsStat: 'Preferred Slots Hit',
    generateModuleCoverageTab: 'Module Coverage & Demand',
    generateWishedColLabel: 'Submitted Wishes',
    generateAssignedColLabel: 'Assigned',
    generateNoWishSubmittedLabel: 'No wishes submitted',
    generateOutcomeLabels: {
      WISH_HONORED: 'Wish honored',
      PARTIAL_WISH: 'Partial wish',
      SCARCE_FALLBACK: 'Scarcity fallback',
      NO_WISH_ASSIGNED: 'Assigned (no wish)',
      IDLE_CONTENTION: 'Contention (0h)',
      IDLE_NO_WISH: 'No wish (0h)',
    },
    generateMatchLabels: {
      RANK_1: '1st Choice',
      RANK_2_PLUS: 'Choice #2/3',
      SAME_MODULE_OTHER_TYPE: 'Same module',
      FALLBACK_SCARCE: 'Fallback',
      NO_WISH: 'No wish',
    },
    generateDropPdfShort: 'Drop student PDF here or tap',
    generateWishesToggleShort: 'Prioritize wishes',
    generateEveningToggleShort: 'Evening fallback',
    generateRevisionToggleShort: 'Revision draft',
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

  if (reasonCode === 'SEMESTER_MODULES_REQUIRED') {
    return M1_LABELS[lang].semesterModulesRequiredError;
  }
  if (reasonCode === 'MODULE_TYPE_REQUIRED' || reasonCode === 'MODULE_TYPES_REQUIRED') {
    return M1_LABELS[lang].moduleTypesRequiredError;
  }
  if (reasonCode === 'ROOM_REQUIRED') {
    return M1_LABELS[lang].roomRequiredError;
  }
  if (reasonCode === 'NO_CHANGES_DETECTED') {
    return M1_LABELS[lang].noChangesDetectedError;
  }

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
