import type { Lang } from '@/i18n/dictionaries';

export interface WishesLabels {
  titleTeacher: string;
  titleChef: string;
  titleDean: string;
  titleRectorat: string;
  subtitleTeacher: string;
  subtitleChef: string;
  subtitleDean: string;
  closingPrefix: string;
  statusOpen: string;
  statusClosed: string;
  statusValidated: string;
  exportPdf: string;
  submittedProgress: string;
  stepChoose: string;
  stepSubmit: string;
  stepConfirm: string;
  govStepOpen: string;
  govStepCollect: string;
  govStepAssign: string;
  govStepFinalize: string;
  vacataireNotice: string;
  campaignLockedNotice: string;
  myChoicesTitle: string;
  minimumChoicesHint: string;
  minimumMetBadge: string;
  priorityLabel: string;
  moveUp: string;
  moveDown: string;
  removeChoice: string;
  moduleLabel: string;
  sessionTypeLabel: string;
  timePrefsToggle: string;
  preferredSlotLabel: string;
  unavailableSlotLabel: string;
  noPreference: string;
  addChoiceBtn: string;
  notePlaceholder: string;
  submitWishesBtn: string;
  updateWishesBtn: string;
  submitting: string;
  wishSavedSuccess: string;
  minThreeError: string;
  myLoadTitle: string;
  weeklyHoursUnit: string;
  targetHoursPrefix: string;
  assignedModulesLabel: string;
  noModulesYet: string;
  tabApprovals: string;
  tabDistribution: string;
  tabNeeds: string;
  deanApprovalsTitle: string;
  deanApprovalsSubtitle: string;
  noPendingApprovals: string;
  currentModulesLabel: string;
  proposedModulesLabel: string;
  proposedByPrefix: string;
  deanCommentPlaceholder: string;
  approveBtn: string;
  refuseBtn: string;
  approvedToast: string;
  refusedToast: string;
  requestStatuses: Record<'EN_ATTENTE_DOYEN' | 'APPROUVEE' | 'REFUSEE', string>;
  saveNeedsNotifyBtn: string;
  needsSavedToast: string;
  remindLateBtn: string;
  remindedToastPrefix: string;
  closeCampaignBtn: string;
  closedToast: string;
  lateTeachersLabel: string;
  allSubmittedText: string;
  colModule: string;
  colNeed: string;
  colStatus: string;
  colAssigned: string;
  colAction: string;
  colTeacher: string;
  colRank: string;
  colSessions: string;
  colHours: string;
  colReference: string;
  colLoadStatus: string;
  autoAssignBtn: string;
  autoAssignedToast: string;
  validateAllBtn: string;
  validatedToastPrefix: string;
  assignTeacherBtn: string;
  addAssignBtn: string;
  removeAssignBtn: string;
  removeMotifPrompt: string;
  assignModalTitle: string;
  vacatairesGroup: string;
  permanentsGroup: string;
  targetInputPlaceholder: string;
  cancelBtn: string;
  confirmAssignBtn: string;
  statusNotCovered: string;
  statusCovered: string;
  statusOverCovered: string;
  loadUnder: string;
  loadOk: string;
  loadOver: string;
  wishRankPrefix: string;
  vacataireTag: string;
  loadError: string;
  daysMap: Record<string, string>;
}

export const WISHES_LABELS: Record<Lang, WishesLabels> = {
  ar: {
    titleTeacher: 'رغبات التدريس',
    titleChef: 'تنظيم الرغبات والأعباء',
    titleDean: 'اعتماد مواد الأساتذة والأعباء',
    titleRectorat: 'متابعة الرغبات والأعباء',
    subtitleTeacher: 'اختر 3 مواد على الأقل مرتّبة حسب أولويتك لتسهيل برمجة الجدول.',
    subtitleChef: 'متابعة رغبات الأساتذة، توزيع الحصص، وطلبات تغيير المواد لدى العميد.',
    subtitleDean: 'مراجعة واعتماد تغييرات المواد المقترحة من رؤساء الأقسام ومتابعة الأعباء.',
    closingPrefix: 'آخر أجل:',
    statusOpen: 'مفتوحة',
    statusClosed: 'مغلقة',
    statusValidated: 'معتمدة',
    exportPdf: 'ملخص PDF',
    submittedProgress: 'تم التقديم',
    stepChoose: 'اختيار 3 مواد على الأقل',
    stepSubmit: 'إرسال البطاقة',
    stepConfirm: 'اعتماد الجدول',
    govStepOpen: 'تحديد الاحتياجات',
    govStepCollect: 'استقبال الرغبات',
    govStepAssign: 'توزيع الحصص',
    govStepFinalize: 'الاعتماد النهائي',
    vacataireNotice:
      'الأساتذة المتعاقدون لا يقدّمون بطاقة رغبات؛ يتولى رئيس القسم إسناد الحصص لهم مباشرة حسب الاحتياج.',
    campaignLockedNotice: 'انتهت فترة تعديل الرغبات حالياً، بطاقتك محفوظة ومغلقة.',
    myChoicesTitle: 'اختياراتك المرتّبة',
    minimumChoicesHint: 'أضف على الأقل 3 اختيارات مرتبة بالأولوية.',
    minimumMetBadge: 'جاهز للإرسال',
    priorityLabel: 'الأولوية',
    moveUp: 'أعلى',
    moveDown: 'أسفل',
    removeChoice: 'حذف',
    moduleLabel: 'المقياس',
    sessionTypeLabel: 'نوع الحصة',
    timePrefsToggle: 'تفضيل التوقيت (اختياري)',
    preferredSlotLabel: 'توقيت مفضّل',
    unavailableSlotLabel: 'توقيت غير مناسب',
    noPreference: 'بدون تحديد',
    addChoiceBtn: 'إضافة رغبة أخرى',
    notePlaceholder: 'ملاحظة قصيرة لرئيس القسم (اختياري)...',
    submitWishesBtn: 'إرسال الرغبات',
    updateWishesBtn: 'تحديث الرغبات',
    submitting: 'جارٍ الحفظ...',
    wishSavedSuccess: 'تم حفظ رغباتك بنجاح وإشعار رئيس القسم.',
    minThreeError: 'يرجى تحديد 3 اختيارات على الأقل قبل الإرسال.',
    myLoadTitle: 'عبء التدريس المعتمد لك',
    weeklyHoursUnit: 'ساعة/أسبوع',
    targetHoursPrefix: 'النصاب المرجعي:',
    assignedModulesLabel: 'المقاييس المسندة:',
    noModulesYet: 'لا توجد مقاييس مسندة بعد',
    tabApprovals: 'اعتماد مواد الأساتذة',
    tabDistribution: 'توزيع الحصص والأعباء',
    tabNeeds: 'احتياجات القسم والمتأخرون',
    deanApprovalsTitle: 'طلبات تغيير مواد الأساتذة',
    deanApprovalsSubtitle: 'يقترح رئيس القسم المقاييس لكل أستاذ وتدخل حيز التنفيذ فور مصادقة العميد.',
    noPendingApprovals: 'لا توجد طلبات تغيير مواد بانتظار المصادقة حالياً.',
    currentModulesLabel: 'المواد الحالية',
    proposedModulesLabel: 'المواد المقترحة',
    proposedByPrefix: 'مقترح من:',
    deanCommentPlaceholder: 'ملاحظة العميد (اختياري)...',
    approveBtn: 'مصادقة واعتماد',
    refuseBtn: 'رفض',
    approvedToast: 'تمت مصادقة العميد وتحديث مواد الأستاذ وإشعاره.',
    refusedToast: 'تم رفض الطلب وإبقاء المواد الحالية كما هي.',
    requestStatuses: {
      EN_ATTENTE_DOYEN: 'بانتظار العميد',
      APPROUVEE: 'معتمد',
      REFUSEE: 'مرفوض',
    },
    saveNeedsNotifyBtn: 'حفظ الاحتياجات وإشعار الأساتذة',
    needsSavedToast: 'تم حفظ الاحتياجات وإشعار الأساتذة الدائمين.',
    remindLateBtn: 'تذكير المتأخرين',
    remindedToastPrefix: 'تم إرسال تذكير إلى',
    closeCampaignBtn: 'إغلاق الحملة',
    closedToast: 'تم إغلاق الحملة وتثبيت البطاقات.',
    lateTeachersLabel: 'لم يقدّموا رغباتهم بعد:',
    allSubmittedText: 'جميع الأساتذة الدائمين أرسلوا رغباتهم ✓',
    colModule: 'المقياس · النوع',
    colNeed: 'المغطى / المطلوب',
    colStatus: 'الحالة',
    colAssigned: 'الأساتذة المكلفون',
    colAction: 'إجراء',
    colTeacher: 'الأستاذ',
    colRank: 'الرتبة',
    colSessions: 'CM / TD / TP',
    colHours: 'الحجم الأسبوعي',
    colReference: 'المرجع',
    colLoadStatus: 'التوازن',
    autoAssignBtn: 'توزيع تلقائي مبدئي',
    autoAssignedToast: 'تم اقتراح التوزيع التلقائي بنجاح.',
    validateAllBtn: 'اعتماد وإشعار الجميع',
    validatedToastPrefix: 'تم اعتماد التوزيع النهائي وإشعار',
    assignTeacherBtn: 'تعيين أستاذ / متعاقد',
    addAssignBtn: 'إضافة',
    removeAssignBtn: 'إزالة',
    removeMotifPrompt: 'سبب التعديل بعد الاعتماد:',
    assignModalTitle: 'إسناد حصة لأستاذ',
    vacatairesGroup: 'الأساتذة المتعاقدون',
    permanentsGroup: 'الأساتذة الدائمون',
    targetInputPlaceholder: 'الفوج أو الشعبة (مثال: TD G1)',
    cancelBtn: 'إلغاء',
    confirmAssignBtn: 'تأكيد الإسناد',
    statusNotCovered: 'يحتاج تغطية',
    statusCovered: 'مغطّى',
    statusOverCovered: 'فائض',
    loadUnder: 'أقل من النصاب',
    loadOk: 'متوازن',
    loadOver: 'ساعات إضافية',
    wishRankPrefix: 'رغبة #',
    vacataireTag: 'متعاقد',
    loadError: 'تعذر تحميل بيانات الرغبات.',
    daysMap: {
      DIMANCHE: 'الأحد',
      LUNDI: 'الاثنين',
      MARDI: 'الثلاثاء',
      MERCREDI: 'الأربعاء',
      JEUDI: 'الخميس',
      SAMEDI: 'السبت',
    },
  },
  fr: {
    titleTeacher: "Mes préférences d'enseignement",
    titleChef: 'Vœux & Répartition des charges',
    titleDean: 'Validation des modules & Charges',
    titleRectorat: 'Suivi des vœux & charges',
    subtitleTeacher: 'Choisissez au moins 3 matières par ordre de préférence, puis validez.',
    subtitleChef: 'Suivez les vœux, répartissez les charges et soumettez les modules au Doyen.',
    subtitleDean: 'Validez les changements de modules proposés par les départements.',
    closingPrefix: 'Date limite :',
    statusOpen: 'Ouverte',
    statusClosed: 'Clôturée',
    statusValidated: 'Validée',
    exportPdf: 'PDF Récap.',
    submittedProgress: 'Fiches reçues',
    stepChoose: 'Choisir 3 matières min.',
    stepSubmit: 'Envoyer la fiche',
    stepConfirm: 'Validation planning',
    govStepOpen: 'Besoins ouverts',
    govStepCollect: 'Collecte des vœux',
    govStepAssign: 'Répartition',
    govStepFinalize: 'Validation finale',
    vacataireNotice:
      'Les enseignants vacataires ne remplissent pas de fiche de vœux ; le département vous affecte directement selon les besoins.',
    campaignLockedNotice: 'La campagne est clôturée : votre fiche est enregistrée et verrouillée.',
    myChoicesTitle: 'Vos choix par priorité',
    minimumChoicesHint: 'Sélectionnez au moins 3 choix classés par ordre de préférence.',
    minimumMetBadge: 'Prêt à envoyer',
    priorityLabel: 'Priorité',
    moveUp: 'Monter',
    moveDown: 'Descendre',
    removeChoice: 'Retirer',
    moduleLabel: 'Matière',
    sessionTypeLabel: 'Type',
    timePrefsToggle: 'Créneaux horaires (optionnel)',
    preferredSlotLabel: 'Créneau souhaité',
    unavailableSlotLabel: 'Indisponibilité',
    noPreference: 'Aucune préférence',
    addChoiceBtn: 'Ajouter un choix',
    notePlaceholder: 'Note courte pour le département (optionnel)...',
    submitWishesBtn: 'Envoyer mes vœux',
    updateWishesBtn: 'Mettre à jour',
    submitting: 'Enregistrement...',
    wishSavedSuccess: 'Votre fiche de vœux a été enregistrée avec succès.',
    minThreeError: 'Veuillez sélectionner au moins 3 choix classés.',
    myLoadTitle: 'Votre charge actuelle',
    weeklyHoursUnit: 'h/sem.',
    targetHoursPrefix: 'Référence :',
    assignedModulesLabel: 'Modules assignés :',
    noModulesYet: 'Aucun module assigné pour le moment',
    tabApprovals: 'Validation Doyen (Modules)',
    tabDistribution: 'Répartition & Charges',
    tabNeeds: 'Besoins & Retards',
    deanApprovalsTitle: 'Demandes de changement de modules',
    deanApprovalsSubtitle:
      'Les affectations de modules proposées par le chef de département sont activées après signature du Doyen.',
    noPendingApprovals: 'Aucune demande en attente de validation.',
    currentModulesLabel: 'Modules actuels',
    proposedModulesLabel: 'Modules proposés',
    proposedByPrefix: 'Proposé par :',
    deanCommentPlaceholder: 'Commentaire du Doyen (optionnel)...',
    approveBtn: 'Approuver',
    refuseBtn: 'Refuser',
    approvedToast: 'Modules approuvés : liste mise à jour et enseignant notifié.',
    refusedToast: 'Demande refusée : modules actuels conservés.',
    requestStatuses: {
      EN_ATTENTE_DOYEN: 'En attente Doyen',
      APPROUVEE: 'Approuvée',
      REFUSEE: 'Refusée',
    },
    saveNeedsNotifyBtn: 'Enregistrer & Notifier',
    needsSavedToast: 'Besoins enregistrés et enseignants permanents notifiés.',
    remindLateBtn: 'Relancer retardataires',
    remindedToastPrefix: 'Relance envoyée à',
    closeCampaignBtn: 'Clôturer',
    closedToast: 'Campagne clôturée avec succès.',
    lateTeachersLabel: 'En attente de réponse :',
    allSubmittedText: 'Tous les permanents ont soumis leur fiche ✓',
    colModule: 'Matière · Type',
    colNeed: 'Affecté / Besoin',
    colStatus: 'État',
    colAssigned: 'Enseignants',
    colAction: 'Action',
    colTeacher: 'Enseignant',
    colRank: 'Grade',
    colSessions: 'CM / TD / TP',
    colHours: 'Volume hebdo',
    colReference: 'Référence',
    colLoadStatus: 'Équilibre',
    autoAssignBtn: 'Proposition auto',
    autoAssignedToast: 'Proposition automatique générée.',
    validateAllBtn: 'Valider & Notifier',
    validatedToastPrefix: 'Répartition validée et notifiée à',
    assignTeacherBtn: 'Affecter enseignant',
    addAssignBtn: 'Ajouter',
    removeAssignBtn: 'Retirer',
    removeMotifPrompt: 'Motif de la modification :',
    assignModalTitle: 'Affecter un enseignant',
    vacatairesGroup: 'Vacataires',
    permanentsGroup: 'Permanents',
    targetInputPlaceholder: 'Cible (ex: TD G1)',
    cancelBtn: 'Annuler',
    confirmAssignBtn: 'Affecter',
    statusNotCovered: 'À couvrir',
    statusCovered: 'Couvert',
    statusOverCovered: 'Surplus',
    loadUnder: 'Sous-charge',
    loadOk: 'Équilibré',
    loadOver: 'Surcharge',
    wishRankPrefix: 'Choix #',
    vacataireTag: 'Vacataire',
    loadError: 'Impossible de charger les préférences.',
    daysMap: {
      DIMANCHE: 'Dimanche',
      LUNDI: 'Lundi',
      MARDI: 'Mardi',
      MERCREDI: 'Mercredi',
      JEUDI: 'Jeudi',
      SAMEDI: 'Samedi',
    },
  },
  en: {
    titleTeacher: 'Teaching Preferences',
    titleChef: 'Wishes & Teaching Loads',
    titleDean: 'Module Approvals & Loads',
    titleRectorat: 'Wishes & Loads Overview',
    subtitleTeacher: 'Pick at least 3 courses ranked in order of preference, then submit.',
    subtitleChef: 'Review faculty wishes, balance workloads, and send module updates to the Dean.',
    subtitleDean: 'Review and approve teacher module assignments proposed by department heads.',
    closingPrefix: 'Deadline:',
    statusOpen: 'Open',
    statusClosed: 'Closed',
    statusValidated: 'Approved',
    exportPdf: 'PDF Summary',
    submittedProgress: 'Submitted',
    stepChoose: 'Pick 3+ courses',
    stepSubmit: 'Submit preferences',
    stepConfirm: 'Schedule finalized',
    govStepOpen: 'Set needs',
    govStepCollect: 'Collect wishes',
    govStepAssign: 'Assign classes',
    govStepFinalize: 'Final sign-off',
    vacataireNotice:
      'Adjunct lecturers do not submit a preference form; your department head assigns classes directly.',
    campaignLockedNotice: 'The preference window is now closed. Your choices are locked.',
    myChoicesTitle: 'Your ranked choices',
    minimumChoicesHint: 'Select at least 3 choices ranked by priority.',
    minimumMetBadge: 'Ready to submit',
    priorityLabel: 'Priority',
    moveUp: 'Up',
    moveDown: 'Down',
    removeChoice: 'Remove',
    moduleLabel: 'Course',
    sessionTypeLabel: 'Format',
    timePrefsToggle: 'Time preferences (optional)',
    preferredSlotLabel: 'Preferred time',
    unavailableSlotLabel: 'Unavailable time',
    noPreference: 'No preference',
    addChoiceBtn: 'Add another choice',
    notePlaceholder: 'Short note to your department head (optional)...',
    submitWishesBtn: 'Submit preferences',
    updateWishesBtn: 'Update preferences',
    submitting: 'Saving...',
    wishSavedSuccess: 'Your preferences were saved and your department head was notified.',
    minThreeError: 'Please add at least 3 ranked choices before submitting.',
    myLoadTitle: 'Your approved workload',
    weeklyHoursUnit: 'hrs/wk',
    targetHoursPrefix: 'Target:',
    assignedModulesLabel: 'Assigned courses:',
    noModulesYet: 'No courses assigned yet',
    tabApprovals: 'Dean Approvals',
    tabDistribution: 'Distribution & Loads',
    tabNeeds: 'Needs & Pending',
    deanApprovalsTitle: 'Teacher Module Change Requests',
    deanApprovalsSubtitle:
      'Course assignments proposed by department heads take effect once approved by the Dean.',
    noPendingApprovals: 'No module change requests waiting for approval.',
    currentModulesLabel: 'Current modules',
    proposedModulesLabel: 'Proposed modules',
    proposedByPrefix: 'Proposed by:',
    deanCommentPlaceholder: 'Dean note (optional)...',
    approveBtn: 'Approve',
    refuseBtn: 'Decline',
    approvedToast: 'Module update approved and instructor notified.',
    refusedToast: 'Request declined; existing module list preserved.',
    requestStatuses: {
      EN_ATTENTE_DOYEN: 'Pending Dean',
      APPROUVEE: 'Approved',
      REFUSEE: 'Declined',
    },
    saveNeedsNotifyBtn: 'Save Needs & Notify',
    needsSavedToast: 'Department needs saved and permanent faculty notified.',
    remindLateBtn: 'Remind pending',
    remindedToastPrefix: 'Reminder sent to',
    closeCampaignBtn: 'Close window',
    closedToast: 'Preference window closed.',
    lateTeachersLabel: 'Waiting on:',
    allSubmittedText: 'All permanent teachers have submitted ✓',
    colModule: 'Course · Type',
    colNeed: 'Assigned / Needed',
    colStatus: 'Status',
    colAssigned: 'Instructors',
    colAction: 'Action',
    colTeacher: 'Instructor',
    colRank: 'Rank',
    colSessions: 'CM / TD / TP',
    colHours: 'Weekly hrs',
    colReference: 'Target',
    colLoadStatus: 'Balance',
    autoAssignBtn: 'Auto-assign',
    autoAssignedToast: 'Automatic draft allocation generated.',
    validateAllBtn: 'Approve & Notify All',
    validatedToastPrefix: 'Final allocation approved and notified',
    assignTeacherBtn: 'Assign instructor',
    addAssignBtn: 'Add',
    removeAssignBtn: 'Remove',
    removeMotifPrompt: 'Reason for post-approval edit:',
    assignModalTitle: 'Assign Instructor',
    vacatairesGroup: 'Adjunct / Contract',
    permanentsGroup: 'Permanent Faculty',
    targetInputPlaceholder: 'Group or section (e.g. TD G1)',
    cancelBtn: 'Cancel',
    confirmAssignBtn: 'Assign',
    statusNotCovered: 'Needs cover',
    statusCovered: 'Covered',
    statusOverCovered: 'Surplus',
    loadUnder: 'Under target',
    loadOk: 'Balanced',
    loadOver: 'Overload',
    wishRankPrefix: 'Choice #',
    vacataireTag: 'Adjunct',
    loadError: 'Unable to load teaching preferences.',
    daysMap: {
      DIMANCHE: 'Sunday',
      LUNDI: 'Monday',
      MARDI: 'Tuesday',
      MERCREDI: 'Wednesday',
      JEUDI: 'Thursday',
      SAMEDI: 'Saturday',
    },
  },
};

export function localizeSlotString(slot: string, daysMap: Record<string, string>): string {
  const parts = slot.trim().split(/\s+/);
  if (parts.length < 2) return slot;
  const day = daysMap[parts[0].toUpperCase()] ?? parts[0];
  return `${day} · ${parts.slice(1).join(' ')}`;
}
