import type { Lang } from '@/i18n/dictionaries';
import type { ResourceTypeCategory } from './types';

export interface M3Copy {
  badge: string;
  heading: string;
  subheading: string;
  securityNote: string;
  refresh: string;
  publishBtn: string;
  cancel: string;
  allModules: string;
  backToModules: string;
  searchModulesPlaceholder: string;
  searchFilesPlaceholder: string;
  modulesCountLabel: string;
  filesCountLabel: string;
  noFilesYet: string;
  noMatchingModules: string;
  noMatchingFiles: string;
  viewCards: string;
  viewList: string;
  filterAll: string;
  filterCours: string;
  filterTp: string;
  filterTd: string;
  filterExamen: string;
  enrolledBadge: string;
  unenrolledBadge: string;
  otherGroupFileTitle: string;
  otherGroupFileDesc: string;
  privateBucketBadge: string;
  teacherLabel: string;
  downloadsLabel: string;
  versionLabel: string;
  sizeLabel: string;
  dateLabel: string;
  fileNameLabel: string;
  versionNoteLabel: string;
  moduleLabel: string;
  typeLabel: string;
  downloadBtn: string;
  previewBtn: string;
  requestingBtn: string;
  newVersionBtn: string;
  signedSuccessTitle: string;
  signedExpiresIn: string;
  forbiddenTitle: string;
  forbiddenCode: string;
  forbiddenHint: string;
  errorGeneric: string;
  emptyState: string;
  loading: string;
  createTitle: string;
  readOnlyNotice: string;
  moduleField: string;
  titleField: string;
  titlePlaceholder: string;
  typeField: string;
  descField: string;
  descPlaceholder: string;
  noteField: string;
  notePlaceholder: string;
  fileField: string;
  fileOptionalHint: string;
  submitCreate: string;
  submitting: string;
  createSuccess: string;
  versionFormTitle: string;
  versionNotePlaceholder: string;
  submitVersion: string;
  versionSuccess: string;
  previewLoading: string;
  previewUnavailableTitle: string;
  previewUnavailableDesc: string;
  previewClose: string;
  inspectorInfoTab: string;
  inspectorCommentsTab: string;
  commentsTitle: string;
  commentsEmpty: string;
  replyLabel: string;
  replyPlaceholder: string;
  commentPlaceholder: string;
  sendLabel: string;
  commentsRestricted: string;
  teacherRole: string;
  studentRole: string;
  openModuleHint: string;
}

export const M3_COPY: Record<Lang, M3Copy> = {
  ar: {
    badge: 'M3 · الموارد والمحاضرات',
    heading: 'المقاييس والموارد البيداغوجية',
    subheading: 'تصفّح المقاييس بأسلوب الفصول الدراسية مع معاينة فورية وروابط محمية لمدة 60 ثانية.',
    securityNote: 'حاوية خاصة · روابط 60 ثا',
    refresh: 'تحديث',
    publishBtn: 'نشر مورد جديد',
    cancel: 'إلغاء',
    allModules: 'كل المقاييس',
    backToModules: 'كل المقاييس',
    searchModulesPlaceholder: 'ابحث عن مقياس أو أستاذ...',
    searchFilesPlaceholder: 'ابحث في الملفات بالعنوان أو اسم الملف...',
    modulesCountLabel: 'مقاييس',
    filesCountLabel: 'ملفات',
    noFilesYet: 'لا توجد ملفات منشورة في هذا المقياس بعد.',
    noMatchingModules: 'لا يوجد مقياس يطابق بحثك.',
    noMatchingFiles: 'لا توجد ملفات تطابق البحث أو التصفية المحددة.',
    viewCards: 'بطاقات',
    viewList: 'قائمة',
    filterAll: 'الكل',
    filterCours: 'كور (Cours)',
    filterTp: 'تي بي (TP)',
    filterTd: 'تي دي (TD)',
    filterExamen: 'امتحان',
    enrolledBadge: 'مسجّل',
    unenrolledBadge: 'مخصّص لفوج آخر',
    otherGroupFileTitle: 'ملف مخصّص لفوج آخر',
    otherGroupFileDesc: 'هذا المورد متاح فقط لطلبة الفوج المسجّل في هذه الحصة.',
    privateBucketBadge: 'تخزين خاص مؤمّن',
    teacherLabel: 'الأستاذ',
    downloadsLabel: 'التحميلات',
    versionLabel: 'الإصدار',
    sizeLabel: 'الحجم',
    dateLabel: 'التاريخ',
    fileNameLabel: 'اسم الملف',
    versionNoteLabel: 'ملاحظة الإصدار',
    moduleLabel: 'المقياس',
    typeLabel: 'التصنيف',
    downloadBtn: 'تحميل الملف',
    previewBtn: 'معاينة',
    requestingBtn: 'جاري التحميل...',
    newVersionBtn: '+ إصدار جديد',
    signedSuccessTitle: 'تم توليد رابط موقّع بنجاح (60 ثانية)',
    signedExpiresIn: 'ينتهي خلال',
    forbiddenTitle: '403 محظور — رفض الوصول للمورد',
    forbiddenCode: '403 Forbidden',
    forbiddenHint: 'يتحقق الخادم من تسجيلك في المقياس قبل فتح المعاينة أو إصدار رابط التحميل.',
    errorGeneric: 'تعذّر تنفيذ العملية. تأكد من الاتصال بالخادم.',
    emptyState: 'لا توجد موارد متاحة حالياً.',
    loading: 'جاري تحميل الموارد والمقاييس...',
    createTitle: 'نشر مورد بيداغوجي جديد (الإصدار v1)',
    readOnlyNotice: 'أنت في وضع القراءة فقط: النشر وإضافة الإصدارات متاح للأستاذ فقط.',
    moduleField: 'المقياس',
    titleField: 'عنوان المورد',
    titlePlaceholder: 'مثال: محاضرة 04 — التوافق الموزع',
    typeField: 'التصنيف',
    descField: 'الوصف',
    descPlaceholder: 'ملخص المحتوى البيداغوجي...',
    noteField: 'ملاحظة الإصدار',
    notePlaceholder: 'الإصدار الأولي',
    fileField: 'الملف (اختياري — يُنشئ الخادم PDF افتراضياً عند عدم الإرفاق)',
    fileOptionalHint: 'PDF أو صورة أو مستند دراسي (حد أقصى 50 MB)',
    submitCreate: 'نشر المورد المحمي',
    submitting: 'جاري الرفع...',
    createSuccess: 'تم نشر المورد وحفظه في التخزين الخاص بنجاح.',
    versionFormTitle: 'إضافة إصدار محدّث',
    versionNotePlaceholder: 'تحديث التمارين وتصحيح الأخطاء...',
    submitVersion: 'رفع الإصدار الجديد',
    versionSuccess: 'تمت إضافة الإصدار الجديد بنجاح.',
    previewLoading: 'جاري فك التشفير وتحضير المعاينة الآمنة...',
    previewUnavailableTitle: 'المعاينة المضمنة غير مدعومة لهذا النوع من الملفات',
    previewUnavailableDesc: 'يمكنك تحميل الملف مباشرة والاطلاع على كامل بياناته من اللوحة الجانبية.',
    previewClose: 'إغلاق',
    inspectorInfoTab: 'المعلومات',
    inspectorCommentsTab: 'النقاش',
    commentsTitle: 'أسئلة ونقاش الطلبة',
    commentsEmpty: 'لا توجد تعليقات بعد. اطرح سؤالاً حول هذا الملف.',
    replyLabel: 'رد',
    replyPlaceholder: 'اكتب ردك هنا...',
    commentPlaceholder: 'اكتب تعليقاً أو سؤالاً حول الملف...',
    sendLabel: 'إرسال',
    commentsRestricted: 'التعليق متاح فقط للطلبة المسجلين في هذا المقياس.',
    teacherRole: 'أستاذ',
    studentRole: 'طالب',
    openModuleHint: 'فتح المقياس',
  },
  fr: {
    badge: 'M3 · RESSOURCES & COURS',
    heading: 'Espaces de Cours & Ressources',
    subheading: 'Navigation par module façon Classroom avec aperçu instantané et liens signés 60s.',
    securityNote: 'Bucket privé · URL 60s',
    refresh: 'Actualiser',
    publishBtn: 'Publier une ressource',
    cancel: 'Annuler',
    allModules: 'Tous les modules',
    backToModules: 'Tous les modules',
    searchModulesPlaceholder: 'Rechercher un module ou un enseignant...',
    searchFilesPlaceholder: 'Rechercher un fichier par titre ou nom...',
    modulesCountLabel: 'modules',
    filesCountLabel: 'fichiers',
    noFilesYet: 'Aucune ressource publiée dans ce module pour le moment.',
    noMatchingModules: 'Aucun module ne correspond à votre recherche.',
    noMatchingFiles: 'Aucun fichier ne correspond aux filtres actifs.',
    viewCards: 'Cartes',
    viewList: 'Liste',
    filterAll: 'Tout',
    filterCours: 'Cours',
    filterTp: 'TP',
    filterTd: 'TD',
    filterExamen: 'Examen',
    enrolledBadge: 'Inscrit',
    unenrolledBadge: 'Réservé à un autre groupe',
    otherGroupFileTitle: 'Fichier réservé à un autre groupe',
    otherGroupFileDesc: 'Ce support pédagogique est uniquement accessible aux étudiants du groupe concerné.',
    privateBucketBadge: 'Stockage privé sécurisé',
    teacherLabel: 'Enseignant',
    downloadsLabel: 'Téléchargements',
    versionLabel: 'Version',
    sizeLabel: 'Taille',
    dateLabel: 'Date',
    fileNameLabel: 'Nom du fichier',
    versionNoteLabel: 'Note de version',
    moduleLabel: 'Module',
    typeLabel: 'Catégorie',
    downloadBtn: 'Télécharger',
    previewBtn: 'Aperçu',
    requestingBtn: 'Signature...',
    newVersionBtn: '+ Nouvelle version',
    signedSuccessTitle: 'URL signée 60s délivrée',
    signedExpiresIn: 'Expire dans',
    forbiddenTitle: '403 Forbidden — Accès refusé par le contrôle d’inscription',
    forbiddenCode: '403 Forbidden',
    forbiddenHint: 'Le backend vérifie votre inscription au module avant toute lecture ou téléchargement.',
    errorGeneric: 'Impossible de traiter la demande. Vérifiez la connexion API.',
    emptyState: 'Aucune ressource disponible.',
    loading: 'Chargement des modules et ressources...',
    createTitle: 'Publier une nouvelle ressource protégée (v1)',
    readOnlyNotice: 'Mode lecture seule : la publication et l’ajout de versions sont réservés à l’enseignant.',
    moduleField: 'Module',
    titleField: 'Titre',
    titlePlaceholder: 'Ex : Cours 04 — Consensus Distribué',
    typeField: 'Catégorie',
    descField: 'Description',
    descPlaceholder: 'Résumé du support pédagogique...',
    noteField: 'Note de version',
    notePlaceholder: 'Version initiale',
    fileField: 'Fichier (optionnel — un PDF officiel est généré sinon)',
    fileOptionalHint: 'PDF, image ou document pédagogique (max 50 Mo)',
    submitCreate: 'Publier en stockage privé',
    submitting: 'Téléversement...',
    createSuccess: 'Ressource publiée et chiffrée en bucket privé.',
    versionFormTitle: 'Ajouter une nouvelle version',
    versionNotePlaceholder: 'Correction des exercices TD...',
    submitVersion: 'Publier la version',
    versionSuccess: 'Nouvelle version publiée avec succès.',
    previewLoading: 'Vérification et chargement de l’aperçu sécurisé...',
    previewUnavailableTitle: 'Aperçu intégré non disponible pour ce format',
    previewUnavailableDesc: 'Téléchargez le document pour l’ouvrir localement tout en consultant ses détails.',
    previewClose: 'Fermer',
    inspectorInfoTab: 'Infos',
    inspectorCommentsTab: 'Discussion',
    commentsTitle: 'Questions & Réponses',
    commentsEmpty: 'Aucun commentaire pour le moment. Posez une question sur ce support.',
    replyLabel: 'Répondre',
    replyPlaceholder: 'Écrire votre réponse...',
    commentPlaceholder: 'Poser une question ou commenter...',
    sendLabel: 'Envoyer',
    commentsRestricted: 'Seuls les étudiants inscrits à ce module peuvent commenter.',
    teacherRole: 'Enseignant',
    studentRole: 'Étudiant',
    openModuleHint: 'Ouvrir le module',
  },
  en: {
    badge: 'M3 · COURSE MATERIALS',
    heading: 'Modules & Course Resources',
    subheading: 'Classroom-style module cards with instant QuickLook preview and 60s signed access.',
    securityNote: 'Private Bucket · 60s URL',
    refresh: 'Refresh',
    publishBtn: 'Publish Resource',
    cancel: 'Cancel',
    allModules: 'All Modules',
    backToModules: 'All Modules',
    searchModulesPlaceholder: 'Search modules or instructors...',
    searchFilesPlaceholder: 'Search files by title or filename...',
    modulesCountLabel: 'modules',
    filesCountLabel: 'files',
    noFilesYet: 'No resources have been published in this module yet.',
    noMatchingModules: 'No modules match your search.',
    noMatchingFiles: 'No files match your search or category filter.',
    viewCards: 'Cards',
    viewList: 'List',
    filterAll: 'All',
    filterCours: 'Cours',
    filterTp: 'TP',
    filterTd: 'TD',
    filterExamen: 'Exam',
    enrolledBadge: 'Enrolled',
    unenrolledBadge: 'Reserved for another group',
    otherGroupFileTitle: 'Reserved for another group',
    otherGroupFileDesc: 'This material is only available to students enrolled in that group.',
    privateBucketBadge: 'Private Protected Storage',
    teacherLabel: 'Instructor',
    downloadsLabel: 'Downloads',
    versionLabel: 'Version',
    sizeLabel: 'Size',
    dateLabel: 'Date',
    fileNameLabel: 'File name',
    versionNoteLabel: 'Version note',
    moduleLabel: 'Module',
    typeLabel: 'Category',
    downloadBtn: 'Download',
    previewBtn: 'Preview',
    requestingBtn: 'Signing...',
    newVersionBtn: '+ New Version',
    signedSuccessTitle: '60s Signed URL issued',
    signedExpiresIn: 'Expires in',
    forbiddenTitle: '403 Forbidden — Module Enrollment Required',
    forbiddenCode: '403 Forbidden',
    forbiddenHint: 'The backend verifies module enrollment before granting preview or download access.',
    errorGeneric: 'Unable to complete request. Check API connectivity.',
    emptyState: 'No resources available.',
    loading: 'Loading modules and resources...',
    createTitle: 'Publish New Protected Resource (v1)',
    readOnlyNotice: 'Read-only mode: publishing and version uploads are reserved to teachers.',
    moduleField: 'Module',
    titleField: 'Title',
    titlePlaceholder: 'e.g. Lecture 04 — Distributed Consensus',
    typeField: 'Category',
    descField: 'Description',
    descPlaceholder: 'Summary of course material...',
    noteField: 'Version note',
    notePlaceholder: 'Initial release',
    fileField: 'File (optional — backend generates a valid PDF if omitted)',
    fileOptionalHint: 'PDF, image or course file (max 50 MB)',
    submitCreate: 'Publish to Private Bucket',
    submitting: 'Uploading...',
    createSuccess: 'Resource published to private protected storage.',
    versionFormTitle: 'Append New Version',
    versionNotePlaceholder: 'Updated examples and errata...',
    submitVersion: 'Upload New Version',
    versionSuccess: 'New version appended successfully.',
    previewLoading: 'Verifying enrollment & preparing secure preview...',
    previewUnavailableTitle: 'Inline preview is unavailable for this file format',
    previewUnavailableDesc: 'Download the file directly while inspecting its full metadata in the sidebar.',
    previewClose: 'Close',
    inspectorInfoTab: 'Info',
    inspectorCommentsTab: 'Discussion',
    commentsTitle: 'Questions & Discussion',
    commentsEmpty: 'No comments yet. Ask a question about this file.',
    replyLabel: 'Reply',
    replyPlaceholder: 'Write your reply...',
    commentPlaceholder: 'Ask a question or comment...',
    sendLabel: 'Send',
    commentsRestricted: 'Only students enrolled in this module can comment.',
    teacherRole: 'Instructor',
    studentRole: 'Student',
    openModuleHint: 'Open module',
  },
};

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return 'PDF';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatShortDate(iso?: string | null, lang: Lang = 'fr'): string {
  if (!iso) return '—';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso;
  const locale = lang === 'ar' ? 'ar-DZ' : lang === 'en' ? 'en-GB' : 'fr-FR';
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(ts));
}

export function normalizeResourceCategory(raw?: string | null): Exclude<ResourceTypeCategory, 'ALL'> {
  const upper = (raw || '').trim().toUpperCase();
  if (upper === 'TP') return 'TP';
  if (upper === 'TD') return 'TD';
  if (upper === 'EXAMEN' || upper === 'EXAM') return 'EXAMEN';
  return 'COURS';
}

export function getResourceCategoryLabel(raw: string, lang: Lang): string {
  const cat = normalizeResourceCategory(raw);
  const c = M3_COPY[lang];
  if (cat === 'TP') return c.filterTp;
  if (cat === 'TD') return c.filterTd;
  if (cat === 'EXAMEN') return c.filterExamen;
  return c.filterCours;
}
