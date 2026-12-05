'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  FileDown,
  FileSpreadsheet,
  FileText,
  FileUp,
  Loader2,
  Play,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Square,
  UserCheck,
  UserX,
  Users,
  XCircle,
} from 'lucide-react';
import { ApiError, apiDownloadBlob, apiRequest, clearApiCache } from '@/lib/api';
import { StatusBadge, type StatusVariant } from '@/components/ui/StatusBadge';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { Lang } from '@/i18n/dictionaries';
import { QrCameraScanner, parseQrText, type QrScanPayload } from './QrCameraScanner';

export interface M2AttendancePanelProps {
  userRole: string;
  userId: string;
  delegatedPermissions?: string[];
  initialSeanceId?: string | null;
  initialQrScan?: { seanceId: string; token: string } | null;
  onQrScanConsumed?: () => void;
  onDataChanged?: () => void;
}

interface SeanceItem {
  id: string;
  module_id: string;
  section_id?: string | null;
  section_code?: string | null;
  groupe_id: string | null;
  enseignant_id: string;
  salle_code: string;
  type: string;
  jour_semaine: string;
  creneau_horaire: string;
  date_seance: string | null;
  statut: string;
  qr_actif: boolean;
  module_code: string;
  module_nom: string;
  groupe_code: string | null;
  enseignant_nom: string;
  archivee?: boolean;
  room_maintenance_disabled?: boolean;
  occurrences?: OccurrenceItem[];
}

interface OccurrenceItem {
  id: string;
  seance_id: string;
  date_seance: string;
  jour_semaine: string;
  creneau_horaire: string;
  statut: string;
}

interface QrTokenPayload {
  token: string;
  step: number;
  windowSeconds: number;
  graceSeconds: number;
  expiresInSeconds: number;
  validUntil: string;
  seanceId: string;
  scanUrl?: string;
  qrDataUrl: string;
}

interface StudentExclusionItem {
  id: string;
  module_id: string;
  module_code: string;
  module_nom: string;
  statut: string;
  nb_absences_non_justifiees: number;
  nb_absences_justifiees?: number;
  nb_absences_totales?: number;
  max_absences_non_justifiees?: number;
  max_absences_totales?: number;
  pdf_verification_code: string | null;
  date_proposition: string;
  date_decision: string | null;
}

interface LiveCheckedInStudent {
  etudiant_id: string;
  nom_complet: string;
  matricule: string | null;
  groupe_code: string | null;
  horodatage: string;
  mode: string;
}

interface QrSessionResponse {
  session: Record<string, unknown>;
  qr: QrTokenPayload;
  occurrence_id?: string | null;
  checkedInStudents?: LiveCheckedInStudent[];
  totalEnrolled?: number;
}

interface ModuleStatsItem {
  module_id: string;
  module_code: string;
  module_nom: string;
  totalSeances: number;
  absentCount: number;
  presentCount?: number;
  justifiedCount?: number;
  totalAbsencesCount: number;
  countedAbsencesCount?: number;
  seuilDepartement?: number;
  absencesComptees?: boolean;
  compterAbsencesCm?: boolean;
  preavisReached?: boolean;
  seuilDepasse?: boolean;
  maxUnjustified: number;
  maxTotalAbsences: number;
  unjustifiedReached?: boolean;
  totalAbsencesReached?: boolean;
  limitReason?: 'UNJUSTIFIED_LIMIT' | 'TOTAL_LIMIT' | 'BOTH' | null;
  thresholdExceeded: boolean;
}

interface RosterStudentItem {
  etudiant_id: string;
  nom_complet: string;
  matricule: string | null;
  groupe_id: string | null;
  groupe_code: string | null;
  statut: 'PRESENT' | 'ABSENT' | 'JUSTIFIE' | 'PENDING';
  mode: string | null;
  mode_saisie: string | null;
  horodatage: string | null;
  moduleStats: ModuleStatsItem;
}

interface RosterResponse {
  seance_id: string;
  occurrence_id: string | null;
  occurrences: OccurrenceItem[];
  qr_actif: boolean;
  students: RosterStudentItem[];
  summary: {
    total: number;
    present: number;
    absent: number;
    justified: number;
    pending: number;
  };
}

interface PresenceItem {
  id: string;
  seance_id: string;
  occurrence_id?: string | null;
  etudiant_id: string;
  statut: 'PRESENT' | 'ABSENT' | 'JUSTIFIE' | string;
  mode_saisie: string;
  horodatage: string;
  seance_date: string;
  creneau_horaire?: string | null;
  salle_code?: string | null;
  seance_type?: string | null;
  groupe_code?: string | null;
  module_code: string;
  module_nom: string;
  etudiant_nom: string;
  etudiant_matricule: string;
}

interface PresencesResponse {
  presences: PresenceItem[];
  statsByModule: ModuleStatsItem[];
}

interface TimelineStepItem {
  step: number | string;
  label: string;
  status: 'completed' | 'current' | 'rejected' | 'upcoming';
  date: string | null;
  actor?: string;
}

interface JustificatifItem {
  id: string;
  presence_id: string | null;
  seance_id: string;
  etudiant_id: string;
  motif: string;
  fichier_nom: string | null;
  statut: 'EN_ATTENTE' | 'ACCEPTE' | 'REFUSE' | string;
  commentaire_decision: string | null;
  etudiant_nom: string;
  module_code: string;
  module_nom: string;
  seance_date: string;
  timeline: TimelineStepItem[];
}

interface NotificationItem {
  id: string;
  titre: string;
  message: string;
  severite: string;
  lue: boolean;
  created_at: string;
}

interface SummaryModuleItem {
  id: string;
  code: string;
  nom: string;
  departement_id: string;
  max_absences_non_justifiees: number;
  max_absences_totales: number;
}

interface SummaryGroupItem {
  id: string;
  code: string;
  nom: string;
  departement_id: string;
}

interface SummaryStudentAlert extends ModuleStatsItem {
  etudiant_id: string;
  etudiant_nom: string;
  etudiant_matricule: string | null;
  groupe_code: string | null;
}

interface SummaryResponse {
  modules: SummaryModuleItem[];
  groupes: SummaryGroupItem[];
  studentStats: SummaryStudentAlert[];
  flaggedCount: number;
}

type RoleKind = 'TEACHER' | 'STUDENT' | 'CHEF' | 'GOVERNANCE';
type JustifFilter = 'ALL' | 'EN_ATTENTE' | 'ACCEPTE' | 'REFUSE';
type StudentTab = 'scan' | 'stats' | 'justifs';
type ChefTab = 'absences' | 'justifs' | 'thresholds';
type RosterFilter = 'ALL' | 'PENDING' | 'PRESENT' | 'ABSENT';

interface LocalizedCopy {
  refreshBtn: string;
  loadingLabel: string;
  urgentBadge: string;
  markReadBtn: string;
  errorPrefix: string;
  // Teacher
  teacherTitle: string;
  teacherSubtitle: string;
  selectSeanceLabel: string;
  selectOccurrenceLabel: string;
  noTeacherSeances: string;
  qrCardTitle: string;
  qrAutoHint: string;
  qrCountdownLabel: string;
  startQrBtn: string;
  stopQrBtn: string;
  startSessionBtn: string;
  finalizeBtn: string;
  finalizeSuccessMsg: string;
  qrWaitingText: string;
  liveLogTitle: string;
  liveLogEmpty: string;
  liveCountSuffix: string;
  rosterTitle: string;
  rosterSubtitle: string;
  searchPlaceholder: string;
  filterAll: string;
  filterPendingOnly: string;
  presentLabel: string;
  absentLabel: string;
  justifiedLabel: string;
  pendingLabel: string;
  markPresentBtn: string;
  markAbsentBtn: string;
  withdrawBtn: string;
  attendanceMetricsLabel: string;
  absencesShort: string;
  presencesShort: string;
  totalAbsShort: string;
  unjustifiedShortLabel: string;
  totalAbsLabel: string;
  justifiedCountLabel: string;
  // Student
  studentTabScan: string;
  studentTabStats: string;
  studentTabJustifs: string;
  manualFallbackToggle: string;
  directScanTitle: string;
  quickPickSeance: string;
  optionalPlaceholder: string;
  seanceIdLabel: string;
  tokenLabel: string;
  validateScanBtn: string;
  scanSuccessTitle: string;
  scanForbiddenTitle: string;
  scanErrorTitle: string;
  statsTitle: string;
  statsEmpty: string;
  absencesFraction: string;
  thresholdLabel: string;
  thresholdExceededBadge: string;
  nearThresholdBadge: string;
  thresholdOkBadge: string;
  myPresencesTitle: string;
  noPresences: string;
  justifyActionBtn: string;
  submitJustifTitle: string;
  submitJustifDesc: string;
  targetAbsenceLabel: string;
  noUnjustifiedAbsences: string;
  motifLabel: string;
  motifPlaceholder: string;
  attachmentLabel: string;
  attachmentHint: string;
  clearFileBtn: string;
  submitJustifBtn: string;
  receiptTitle: string;
  receiptRefLabel: string;
  receiptTimeLabel: string;
  myJustifsTitle: string;
  noJustifs: string;
  timelineTitle: string;
  // Chef & Governance
  chefTabAbsences: string;
  chefTabJustifs: string;
  chefTabThresholds: string;
  chefAbsencesTitle: string;
  chefAbsencesSubtitle: string;
  chefNoAbsences: string;
  chefQueueTitle: string;
  chefQueueDesc: string;
  filterPending: string;
  filterAccepted: string;
  filterRefused: string;
  downloadSignedBtn: string;
  downloadingBtn: string;
  signedHint: string;
  decisionNoteLabel: string;
  decisionNotePlaceholder: string;
  refusalMotifRequired: string;
  acceptBtn: string;
  rejectBtn: string;
  decisionSavedMsg: string;
  decisionCommentLabel: string;
  statusPending: string;
  statusAccepted: string;
  statusRejected: string;
  thresholdConfigTitle: string;
  thresholdConfigDesc: string;
  saveThresholdBtn: string;
  thresholdSavedMsg: string;
  juryExportTitle: string;
  juryExportDesc: string;
  groupLabel: string;
  moduleLabel: string;
  allModulesOption: string;
  exportPdfBtn: string;
  exportCsvBtn: string;
  syncProgresBtn: string;
  syncProgresResult: string;
  flaggedTitle: string;
  flaggedEmpty: string;
  govTitle: string;
  govSubtitle: string;
  recordsTitle: string;
  sectionWideLabel: string;
  targetAudiencePrefix: string;
  downloadQrBtn: string;
  copyQrLinkBtn: string;
  copiedQrLinkBtn: string;
  demoQrCardTitle: string;
  demoQrScanBtn: string;
  demoQrSwitchHint: string;
  missingSeanceIdError: string;
  myExclusionsTitle: string;
  downloadExclusionPdfBtn: string;
  verifyPublicBtn: string;
}

const COPY: Record<Lang, LocalizedCopy> = {
  ar: {
    refreshBtn: 'تحديث',
    loadingLabel: 'جاري تحميل بيانات الحضور...',
    urgentBadge: 'تنبيه عتبة حرج',
    markReadBtn: 'تمت القراءة',
    errorPrefix: 'خطأ',
    teacherTitle: 'إدارة حضور الحصة',
    teacherSubtitle: 'رمز QR متجدد مع سجل فوري للحاضرين وقائمة الفوج الكاملة.',
    selectSeanceLabel: 'الحصة',
    selectOccurrenceLabel: 'تاريخ الحصة',
    noTeacherSeances: 'لا توجد حصص مسندة إليك حالياً.',
    qrCardTitle: 'رمز الحضور السريع',
    qrAutoHint: 'يتغير الرمز دورياً ومع كل عملية مسح ناجحة.',
    qrCountdownLabel: 'التجديد خلال',
    startQrBtn: 'بدء رمز QR',
    stopQrBtn: 'إيقاف QR',
    startSessionBtn: 'بدء الحصة',
    finalizeBtn: 'إنهاء الحصة وتسجيل الغياب',
    finalizeSuccessMsg: 'تم إغلاق النداء وتسجيل غياب الطلبة غير المسجّلين تلقائياً.',
    qrWaitingText: 'اضغط على «بدء رمز QR» لعرض الرمز للطلبة.',
    liveLogTitle: 'سجل الحاضرين المباشر',
    liveLogEmpty: 'بانتظار مسح الطلبة لرمز QR...',
    liveCountSuffix: 'مسجّل',
    rosterTitle: 'قائمة طلبة الفوج',
    rosterSubtitle: 'التسجيل اليدوي للطلبة الذين تعذّر مسحهم، مع إمكانية سحب الحضور.',
    searchPlaceholder: 'بحث بالاسم أو رقم التسجيل...',
    filterAll: 'الكل',
    filterPendingOnly: 'بانتظار التسجيل',
    presentLabel: 'حاضر',
    absentLabel: 'غائب',
    justifiedLabel: 'مبرر',
    pendingLabel: 'قيد الانتظار',
    markPresentBtn: 'حاضر',
    markAbsentBtn: 'غائب',
    withdrawBtn: 'سحب الحضور',
    attendanceMetricsLabel: 'المواظبة',
    absencesShort: 'غير مبرر',
    presencesShort: 'حضور',
    totalAbsShort: 'في المقياس /5',
    unjustifiedShortLabel: 'غير مبرر في المقياس',
    totalAbsLabel: 'غيابات المقياس (مبرر + غير مبرر)',
    justifiedCountLabel: 'مبرر',
    studentTabScan: 'مسح QR',
    studentTabStats: 'رصيد غياباتي',
    studentTabJustifs: 'مبررات الغياب',
    manualFallbackToggle: 'مشكلة في الكاميرا؟ إدخال يدوي',
    directScanTitle: 'إدخال يدوي للرمز',
    quickPickSeance: 'الحصة',
    optionalPlaceholder: 'اختر حصة...',
    seanceIdLabel: 'معرّف الحصة',
    tokenLabel: 'الرمز',
    validateScanBtn: 'تأكيد الحضور',
    scanSuccessTitle: 'تم تسجيل حضورك بنجاح',
    scanForbiddenTitle: 'تم رفض التسجيل',
    scanErrorTitle: 'تعذّر التحقق من الرمز',
    statsTitle: 'عداد الغيابات لكل مقياس على حدة (3 غير مبرر · 5 في المقياس)',
    statsEmpty: 'لا توجد إحصائيات غياب مسجلة بعد.',
    absencesFraction: 'غياب',
    thresholdLabel: 'الحد المسموح',
    thresholdExceededBadge: 'مُحال لرئيس القسم',
    nearThresholdBadge: 'قريب من الحد',
    thresholdOkBadge: 'وضعية سليمة',
    myPresencesTitle: 'سجل الحضور والغياب',
    noPresences: 'لا توجد سجلات حضور حالياً.',
    justifyActionBtn: 'تبرير الغياب',
    submitJustifTitle: 'إيداع مبرر غياب',
    submitJustifDesc: 'اختر حصة الغياب وأرفق السبب والوثيقة الثبوتية (PDF أو صورة).',
    targetAbsenceLabel: 'الحصة المعنية',
    noUnjustifiedAbsences: 'لا توجد حصص غياب غير مبررة حالياً.',
    motifLabel: 'سبب الغياب',
    motifPlaceholder: 'مثال: شهادة طبية مرفقة بتاريخ الحصة...',
    attachmentLabel: 'الوثيقة المرفقة (PDF أو صورة)',
    attachmentHint: 'PDF أو PNG أو JPG (حد أقصى 10 MB)',
    clearFileBtn: 'إزالة',
    submitJustifBtn: 'إرسال المبرر',
    receiptTitle: 'وصل استلام مؤرخ (Accusé de réception)',
    receiptRefLabel: 'المرجع',
    receiptTimeLabel: 'تاريخ الإيداع',
    myJustifsTitle: 'مبرراتي ومسار المعالجة',
    noJustifs: 'لم يتم تقديم أي مبررات غياب بعد.',
    timelineTitle: 'مسار معالجة المبرر',
    chefTabAbsences: 'الغيابات',
    chefTabJustifs: 'طابور المبررات',
    chefTabThresholds: 'الإحالات والتقارير',
    chefAbsencesTitle: 'آخر الطلبة المتغيبين',
    chefAbsencesSubtitle: 'قائمة بأحدث الغيابات المسجلة في القسم مرتبة من الأحدث إلى الأقدم.',
    chefNoAbsences: 'لا توجد غيابات مسجلة حالياً.',
    chefQueueTitle: 'مراجعة مبررات الغياب',
    chefQueueDesc: 'تنزيل الوثائق عبر روابط موقّعة (60 ثانية) واتخاذ قرار القبول أو الرفض.',
    filterPending: 'قيد المراجعة',
    filterAccepted: 'مقبول',
    filterRefused: 'مرفوض',
    downloadSignedBtn: 'تنزيل الوثيقة',
    downloadingBtn: 'جاري التنزيل...',
    signedHint: 'رابط آمن 60 ثانية',
    decisionNoteLabel: 'ملاحظة / سبب القرار',
    decisionNotePlaceholder: 'مثال: شهادة طبية مصدّقة (إلزامي عند الرفض)...',
    refusalMotifRequired: 'يرجى كتابة سبب الرفض قبل تأكيد رفض المبرر.',
    acceptBtn: 'قبول',
    rejectBtn: 'رفض',
    decisionSavedMsg: 'تم حفظ القرار وتحديث رصيد الغيابات.',
    decisionCommentLabel: 'قرار الإدارة',
    statusPending: 'قيد المراجعة',
    statusAccepted: 'مقبول',
    statusRejected: 'مرفوض',
    thresholdConfigTitle: 'القاعدة الجامعية للغيابات والإحالة (لكل مقياس)',
    thresholdConfigDesc: 'لكل مقياس رصيده المستقل: يُحال الطالب إلى رئيس القسم عند بلوغ 3 غيابات غير مبررة أو 5 غيابات (مبررة + غير مبررة) في نفس المقياس؛ وفي حال عدم قبول التبريرات يُرفع الملف للعميد للمصادقة على الإقصاء أو الرفض.',
    saveThresholdBtn: 'حفظ',
    thresholdSavedMsg: 'تم تحديث حدود الغياب.',
    juryExportTitle: 'تقرير المواظبة للجنة المداولات والمزامنة',
    juryExportDesc: 'تصدير تقرير مفصّل للفوج بصيغة PDF أو CSV ومزامنة الغيابات النهائية مع PROGRES.',
    groupLabel: 'الفوج',
    moduleLabel: 'المقياس',
    allModulesOption: 'كل مقاييس القسم',
    exportPdfBtn: 'تصدير PDF',
    exportCsvBtn: 'تصدير CSV',
    syncProgresBtn: 'مزامنة الغيابات مع PROGRES',
    syncProgresResult: 'نتيجة مزامنة PROGRES',
    flaggedTitle: 'الطلبة المحالون (3 غير مبررة أو 5 في المقياس)',
    flaggedEmpty: 'لا يوجد طلبة بلغوا حد الإحالة حالياً.',
    govTitle: 'متابعة المواظبة والغيابات (للقراءة فقط)',
    govSubtitle: 'معاينة عدادات الغياب حسب المقاييس وتصدير تقارير الأفواج.',
    recordsTitle: 'سجل الحضور الحديث',
    sectionWideLabel: 'السكشن كامل (محاضرة)',
    targetAudiencePrefix: 'الفئة المعنية',
    downloadQrBtn: 'تحميل QR',
    copyQrLinkBtn: 'نسخ الرابط',
    copiedQrLinkBtn: 'تم النسخ!',
    demoQrCardTitle: 'رمز QR نشط للحصة (وضع العرض)',
    demoQrScanBtn: 'مسح الرمز النشط',
    demoQrSwitchHint: 'تم التقاط رابط QR للحصة. بدّل إلى حساب طالب (A1) لتجربة تسجيل الحضور.',
    missingSeanceIdError: 'معرّف الحصة مفقود في هذا الرمز. اختر الحصة يدوياً من الأسفل.',
    myExclusionsTitle: 'ملفات الإقصاء والشهادات الرسمية (PDF / QR)',
    downloadExclusionPdfBtn: 'تحميل قرار PDF (QR)',
    verifyPublicBtn: 'التحقق من الرمز',
  },
  fr: {
    refreshBtn: 'Actualiser',
    loadingLabel: 'Chargement des présences...',
    urgentBadge: 'Alerte Seuil Critique',
    markReadBtn: 'Lu',
    errorPrefix: 'Erreur',
    teacherTitle: 'Appel & QR Dynamique',
    teacherSubtitle: 'QR Code rotatif à gauche, journal en direct à droite et feuille du groupe.',
    selectSeanceLabel: 'Séance',
    selectOccurrenceLabel: 'Date de séance',
    noTeacherSeances: 'Aucune séance assignée à cet enseignant.',
    qrCardTitle: 'QR Code de présence',
    qrAutoHint: 'Change périodiquement et immédiatement après chaque scan validé.',
    qrCountdownLabel: 'Rotation dans',
    startQrBtn: 'Démarrer le QR',
    stopQrBtn: 'Arrêter le QR',
    startSessionBtn: 'Démarrer la séance',
    finalizeBtn: 'Clôturer & marquer absents',
    finalizeSuccessMsg: 'Appel clôturé : les étudiants non pointés ont été marqués ABSENT.',
    qrWaitingText: 'Cliquez sur « Démarrer le QR » pour afficher le code aux étudiants.',
    liveLogTitle: 'Journal des présences en direct',
    liveLogEmpty: 'En attente du premier scan étudiant...',
    liveCountSuffix: 'présent(s)',
    rosterTitle: 'Liste des étudiants du groupe',
    rosterSubtitle: 'Saisie de secours et retrait de présence avant clôture.',
    searchPlaceholder: 'Rechercher par nom ou matricule...',
    filterAll: 'Tous',
    filterPendingOnly: 'En attente',
    presentLabel: 'PRÉSENT',
    absentLabel: 'ABSENT',
    justifiedLabel: 'JUSTIFIÉ',
    pendingLabel: 'EN ATTENTE',
    markPresentBtn: 'Présent',
    markAbsentBtn: 'Absent',
    withdrawBtn: 'Retirer',
    attendanceMetricsLabel: 'Assiduité',
    absencesShort: 'NJ /3',
    presencesShort: 'prés.',
    totalAbsShort: 'Module /5',
    unjustifiedShortLabel: 'Absences non justifiées (module)',
    totalAbsLabel: 'Absences du module (just. + NJ)',
    justifiedCountLabel: 'just.',
    studentTabScan: 'Scanner QR',
    studentTabStats: 'Compteurs d’absences',
    studentTabJustifs: 'Justificatifs',
    manualFallbackToggle: 'Caméra indisponible ? Saisie directe',
    directScanTitle: 'Validation directe par jeton',
    quickPickSeance: 'Séance',
    optionalPlaceholder: 'Choisir une séance...',
    seanceIdLabel: 'ID Séance',
    tokenLabel: 'Jeton',
    validateScanBtn: 'Valider ma présence',
    scanSuccessTitle: 'Présence confirmée',
    scanForbiddenTitle: 'Émargement refusé',
    scanErrorTitle: 'Échec de validation',
    statsTitle: 'Compteurs d’absences par module (3 NJ / 5 total)',
    statsEmpty: 'Aucune statistique enregistrée.',
    absencesFraction: 'absences',
    thresholdLabel: 'Plafond',
    thresholdExceededBadge: 'Transmis Chef Dépt',
    nearThresholdBadge: 'Proche du seuil',
    thresholdOkBadge: 'Conforme',
    myPresencesTitle: 'Historique de mes présences',
    noPresences: 'Aucune présence enregistrée.',
    justifyActionBtn: 'Justifier',
    submitJustifTitle: 'Déposer un Justificatif',
    submitJustifDesc: 'Sélectionnez la séance, précisez le motif et joignez un PDF ou une photo.',
    targetAbsenceLabel: 'Absence / Séance',
    noUnjustifiedAbsences: 'Aucune absence non justifiée à signaler.',
    motifLabel: 'Motif',
    motifPlaceholder: 'Ex : Certificat médical...',
    attachmentLabel: 'Pièce justificative (PDF ou image)',
    attachmentHint: 'PDF, PNG ou JPG (max 10 Mo)',
    clearFileBtn: 'Retirer',
    submitJustifBtn: 'Soumettre le justificatif',
    receiptTitle: 'Accusé de réception horodaté',
    receiptRefLabel: 'Référence',
    receiptTimeLabel: 'Horodatage',
    myJustifsTitle: 'Mes justificatifs & suivi',
    noJustifs: 'Aucun justificatif déposé.',
    timelineTitle: 'Chronologie de validation',
    chefTabAbsences: 'Absences récentes',
    chefTabJustifs: 'Justificatifs',
    chefTabThresholds: 'Signalements & Rapports',
    chefAbsencesTitle: 'Dernières absences enregistrées',
    chefAbsencesSubtitle: 'Liste des dernières absences enregistrées dans le département, du plus récent au plus ancien.',
    chefNoAbsences: 'Aucune absence enregistrée pour le moment.',
    chefQueueTitle: 'Validation des justificatifs',
    chefQueueDesc: 'Téléchargement sécurisé (60s) et décision motivée.',
    filterPending: 'En attente',
    filterAccepted: 'Acceptés',
    filterRefused: 'Refusés',
    downloadSignedBtn: 'Télécharger',
    downloadingBtn: 'Chargement...',
    signedHint: 'URL signée 60s',
    decisionNoteLabel: 'Motif de décision',
    decisionNotePlaceholder: 'Motif de validation ou de refus (obligatoire si refus)...',
    refusalMotifRequired: 'Un motif est obligatoire pour refuser un justificatif.',
    acceptBtn: 'Accepter',
    rejectBtn: 'Refuser',
    decisionSavedMsg: 'Décision enregistrée et compteurs mis à jour.',
    decisionCommentLabel: 'Décision',
    statusPending: 'EN ATTENTE',
    statusAccepted: 'ACCEPTÉ',
    statusRejected: 'REFUSÉ',
    thresholdConfigTitle: 'Règle universitaire : 3 NJ ou 5 absences totales',
    thresholdConfigDesc: 'Tout étudiant atteignant 3 absences non justifiées ou 5 absences au total est transmis au Chef de Département, puis au Doyen si ses justificatifs sont rejetés.',
    saveThresholdBtn: 'Enregistrer',
    thresholdSavedMsg: 'Limites mises à jour.',
    juryExportTitle: 'Rapport d’assiduité Jury & Sync PROGRES',
    juryExportDesc: 'Export PDF/CSV par groupe et transmission idempotente des absences.',
    groupLabel: 'Groupe',
    moduleLabel: 'Module',
    allModulesOption: 'Tous les modules',
    exportPdfBtn: 'Export PDF',
    exportCsvBtn: 'Export CSV',
    syncProgresBtn: 'Sync absences PROGRES',
    syncProgresResult: 'Synchronisation PROGRES',
    flaggedTitle: 'Étudiants atteignant la limite (3 NJ ou 5 total)',
    flaggedEmpty: 'Aucun étudiant n’a atteint la limite réglementaire.',
    govTitle: 'Supervision de l’assiduité (Lecture seule)',
    govSubtitle: 'Compteurs par module (3 NJ / 5 total) et exports jury par groupe.',
    recordsTitle: 'Registre récent',
    sectionWideLabel: 'Toute la section (CM)',
    targetAudiencePrefix: 'Public cible',
    downloadQrBtn: 'Télécharger QR',
    copyQrLinkBtn: 'Copier lien',
    copiedQrLinkBtn: 'Copié !',
    demoQrCardTitle: 'QR de séance actif (Démo)',
    demoQrScanBtn: 'Scanner le QR actif',
    demoQrSwitchHint: 'Lien QR capturé. Passez sur un compte étudiant (A1) pour tester l’émargement.',
    missingSeanceIdError: 'Identifiant de séance absent du QR. Sélectionnez la séance manuellement ci-dessous.',
    myExclusionsTitle: 'Dossiers d’exclusion & certificats officiels (PDF / QR)',
    downloadExclusionPdfBtn: 'Télécharger PDF (QR)',
    verifyPublicBtn: 'Vérifier le code',
  },
  en: {
    refreshBtn: 'Refresh',
    loadingLabel: 'Loading attendance...',
    urgentBadge: 'Critical Threshold Alert',
    markReadBtn: 'Mark read',
    errorPrefix: 'Error',
    teacherTitle: 'Classroom Attendance & QR',
    teacherSubtitle: 'Rotating QR on the left, live check-in feed on the right, and group roster below.',
    selectSeanceLabel: 'Session',
    selectOccurrenceLabel: 'Session Date',
    noTeacherSeances: 'No sessions assigned to this instructor.',
    qrCardTitle: 'Check-In QR Code',
    qrAutoHint: 'Rotates periodically and immediately after each student check-in.',
    qrCountdownLabel: 'Next rotation',
    startQrBtn: 'Start QR',
    stopQrBtn: 'Stop QR',
    startSessionBtn: 'Start Session',
    finalizeBtn: 'End Session & Mark Absent',
    finalizeSuccessMsg: 'Session finalized: unmarked students have been marked ABSENT.',
    qrWaitingText: 'Click "Start QR" to display the rotating check-in code.',
    liveLogTitle: 'Live Check-In Log',
    liveLogEmpty: 'Waiting for students to scan the QR code...',
    liveCountSuffix: 'checked in',
    rosterTitle: 'Group Student Roster',
    rosterSubtitle: 'Fallback manual check-in and attendance withdrawal before finalization.',
    searchPlaceholder: 'Search by name or ID...',
    filterAll: 'All',
    filterPendingOnly: 'Pending',
    presentLabel: 'PRESENT',
    absentLabel: 'ABSENT',
    justifiedLabel: 'JUSTIFIED',
    pendingLabel: 'PENDING',
    markPresentBtn: 'Present',
    markAbsentBtn: 'Absent',
    withdrawBtn: 'Withdraw',
    attendanceMetricsLabel: 'Attendance',
    absencesShort: 'Unexc. /3',
    presencesShort: 'Pres.',
    totalAbsShort: 'Module /5',
    unjustifiedShortLabel: 'Unjustified in module',
    totalAbsLabel: 'Module absences (excused + unexc.)',
    justifiedCountLabel: 'excused',
    studentTabScan: 'Scan QR',
    studentTabStats: 'Absence Counters',
    studentTabJustifs: 'Justifications',
    manualFallbackToggle: 'Camera unavailable? Enter manually',
    directScanTitle: 'Manual Token Entry',
    quickPickSeance: 'Session',
    optionalPlaceholder: 'Pick a session...',
    seanceIdLabel: 'Session ID',
    tokenLabel: 'Token',
    validateScanBtn: 'Check In',
    scanSuccessTitle: 'Check-In Confirmed',
    scanForbiddenTitle: 'Check-In Rejected',
    scanErrorTitle: 'Verification Failed',
    statsTitle: 'Absence Counters by Module (3 Unexc. / 5 Total)',
    statsEmpty: 'No absence stats recorded yet.',
    absencesFraction: 'absences',
    thresholdLabel: 'Limit',
    thresholdExceededBadge: 'Referred to Dept Head',
    nearThresholdBadge: 'Near Limit',
    thresholdOkBadge: 'Within Limit',
    myPresencesTitle: 'Attendance History',
    noPresences: 'No attendance records found.',
    justifyActionBtn: 'Justify',
    submitJustifTitle: 'Submit Absence Justification',
    submitJustifDesc: 'Choose the missed session, enter a reason, and attach a PDF or photo.',
    targetAbsenceLabel: 'Missed Session',
    noUnjustifiedAbsences: 'No unjustified absences to report.',
    motifLabel: 'Reason',
    motifPlaceholder: 'e.g. Medical certificate...',
    attachmentLabel: 'Attachment (PDF or image)',
    attachmentHint: 'PDF, PNG, or JPG (max 10 MB)',
    clearFileBtn: 'Clear',
    submitJustifBtn: 'Submit Justification',
    receiptTitle: 'Timestamped Receipt',
    receiptRefLabel: 'Reference',
    receiptTimeLabel: 'Submitted At',
    myJustifsTitle: 'My Justifications & Timeline',
    noJustifs: 'No justifications submitted yet.',
    timelineTitle: 'Review Timeline',
    chefTabAbsences: 'Recent Absences',
    chefTabJustifs: 'Justifications',
    chefTabThresholds: 'Referrals & Reports',
    chefAbsencesTitle: 'Latest Student Absences',
    chefAbsencesSubtitle: 'Most recent absences recorded in the department, ordered from newest to oldest.',
    chefNoAbsences: 'No absences recorded yet.',
    chefQueueTitle: 'Justification Review Queue',
    chefQueueDesc: 'Secure 60s download and reasoned approval/rejection.',
    filterPending: 'Pending',
    filterAccepted: 'Accepted',
    filterRefused: 'Refused',
    downloadSignedBtn: 'Download',
    downloadingBtn: 'Loading...',
    signedHint: '60s Signed URL',
    decisionNoteLabel: 'Decision Reason',
    decisionNotePlaceholder: 'Reason for approval or rejection (required to refuse)...',
    refusalMotifRequired: 'A refusal reason is required when rejecting a justification.',
    acceptBtn: 'Accept',
    rejectBtn: 'Reject',
    decisionSavedMsg: 'Decision saved and absence counters recalculated.',
    decisionCommentLabel: 'Decision',
    statusPending: 'PENDING',
    statusAccepted: 'ACCEPTED',
    statusRejected: 'REFUSED',
    thresholdConfigTitle: 'University Rule: 3 Unjustified or 5 Total Absences',
    thresholdConfigDesc: 'Students reaching 3 unjustified absences or 5 total absences in a module are referred to the Dept Head, then escalated to the Dean if justifications are rejected.',
    saveThresholdBtn: 'Save',
    thresholdSavedMsg: 'Limits updated.',
    juryExportTitle: 'Jury Attendance Report & PROGRES Sync',
    juryExportDesc: 'Export group deliberation reports (PDF/CSV) and sync finalized absences.',
    groupLabel: 'Group',
    moduleLabel: 'Module',
    allModulesOption: 'All department modules',
    exportPdfBtn: 'Export PDF',
    exportCsvBtn: 'Export CSV',
    syncProgresBtn: 'Sync to PROGRES',
    syncProgresResult: 'PROGRES Sync Result',
    flaggedTitle: 'Students Referred (3 Unjustified or 5 Total)',
    flaggedEmpty: 'No students have reached the absence limit.',
    govTitle: 'Attendance Oversight (Read-Only)',
    govSubtitle: 'Inspect module absence counters (3 / 5) and export group deliberation reports.',
    recordsTitle: 'Recent Attendance Records',
    sectionWideLabel: 'Section-wide (CM)',
    targetAudiencePrefix: 'Eligible',
    downloadQrBtn: 'Download QR',
    copyQrLinkBtn: 'Copy Link',
    copiedQrLinkBtn: 'Copied!',
    demoQrCardTitle: 'Active Classroom QR (Demo)',
    demoQrScanBtn: 'Scan Active QR',
    demoQrSwitchHint: 'Session QR link detected. Switch to a Student account (A1) to test check-in.',
    missingSeanceIdError: 'Session ID missing in QR code. Pick the session manually below.',
    myExclusionsTitle: 'Exclusion Dossiers & Official PDFs (QR)',
    downloadExclusionPdfBtn: 'Download PDF (QR)',
    verifyPublicBtn: 'Verify Code',
  },
};

function resolveRoleKind(userRole: string): RoleKind {
  if (userRole === 'A2_ENSEIGNANT' || userRole === 'A2') return 'TEACHER';
  if (
    userRole === 'A1_ETUDIANT' ||
    userRole === 'A1_G1' ||
    userRole === 'A1_G2' ||
    userRole === 'A1'
  ) {
    return 'STUDENT';
  }
  if (userRole === 'N1_CHEF_DEPT' || userRole === 'N1') return 'CHEF';
  return 'GOVERNANCE';
}

function presenceBadgeVariant(statut: string): StatusVariant {
  if (statut === 'PRESENT') return 'green';
  if (statut === 'JUSTIFIE') return 'orange';
  return 'red';
}

function justifBadgeVariant(statut: string): StatusVariant {
  if (statut === 'ACCEPTE') return 'green';
  if (statut === 'REFUSE') return 'red';
  return 'orange';
}

function justifStatusLabel(statut: string, copy: LocalizedCopy): string {
  if (statut === 'ACCEPTE') return copy.statusAccepted;
  if (statut === 'REFUSE') return copy.statusRejected;
  return copy.statusPending;
}

function presenceStatusLabel(statut: string, copy: LocalizedCopy): string {
  if (statut === 'PRESENT') return copy.presentLabel;
  if (statut === 'JUSTIFIE') return copy.justifiedLabel;
  if (statut === 'ABSENT') return copy.absentLabel;
  return copy.pendingLabel;
}

function isUrgentNotification(item: NotificationItem): boolean {
  return /urgent|critical|critique|alert|حرج/i.test(item.severite);
}

function formatDateShort(value: string | null | undefined, lang: Lang): string {
  if (!value) return '—';
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return value;
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-DZ' : lang === 'fr' ? 'fr-FR' : 'en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(parsed));
  } catch {
    return value;
  }
}

function formatTimeOnly(value: string | null | undefined, lang: Lang): string {
  if (!value) return '—';
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return value;
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-DZ' : lang === 'fr' ? 'fr-FR' : 'en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date(parsed));
  } catch {
    return value;
  }
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ET';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function formatSeanceLabel(s: SeanceItem, copy: LocalizedCopy): string {
  const target = s.groupe_code ?? s.section_code ?? copy.sectionWideLabel;
  return `${s.module_code} · ${s.type} · ${target} (${s.jour_semaine} ${s.creneau_horaire} · ${s.salle_code})`;
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return fallback;
}

const JUSTIF_STEP_LABELS: Record<Lang, Record<string, string>> = {
  ar: {
    DEPOSE: 'تم إيداع المبرر',
    REVUE_N1: 'مراجعة رئيس القسم',
    CLOTURE: 'تحديث رصيد الغيابات',
  },
  fr: {
    DEPOSE: 'Justificatif déposé',
    REVUE_N1: 'Validation Chef Dépt',
    CLOTURE: 'Mise à jour compteurs',
  },
  en: {
    DEPOSE: 'Justification Submitted',
    REVUE_N1: 'Dept Head Review',
    CLOTURE: 'Absence Counters Updated',
  },
};

function JustificationTimeline({
  steps,
  title,
  lang,
}: {
  steps: TimelineStepItem[];
  title: string;
  lang: Lang;
}) {
  if (!steps || steps.length === 0) return null;

  return (
    <div className="mt-3.5 border-t border-[#F0F0F5] pt-3">
      <p className="mb-3 text-[10px] font-semibold uppercase tracking-wider text-[#6E6E73]">
        {title}
      </p>
      <div className="flex flex-col">
        {steps.map((step, idx) => {
          const isCompleted = step.status === 'completed';
          const isCurrent = step.status === 'current';
          const isRejected = step.status === 'rejected';
          const isLast = idx === steps.length - 1;

          const dotStyle = isCompleted
            ? 'bg-[#22C55E] text-white'
            : isRejected
              ? 'bg-[#DC220B] text-white'
              : isCurrent
                ? 'bg-[#E5E5EA] text-[#1D1D1F]'
                : 'bg-[#E5E5EA]/70 text-[#8E8E93]';

          const lineColor = isCompleted
            ? 'bg-[#22C55E]/40'
            : isRejected
              ? 'bg-[#DC220B]/30'
              : 'bg-[#E5E5EA]';

          const localizedLabel = JUSTIF_STEP_LABELS[lang]?.[step.step] ?? step.label;

          return (
            <div key={`${step.step}-${idx}`} className="flex items-stretch gap-3">
              {/* Vertical Rail: Node + Connector Line */}
              <div className="flex flex-col items-center">
                <span
                  className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${dotStyle}`}
                >
                  {isCompleted ? (
                    <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                  ) : isRejected ? (
                    <XCircle className="h-3.5 w-3.5 stroke-[2.2]" />
                  ) : isCurrent ? (
                    <FileText className="h-3.5 w-3.5" />
                  ) : (
                    <Clock className="h-3.5 w-3.5" />
                  )}
                </span>
                {!isLast && (
                  <div className={`my-1 w-[2px] flex-1 min-h-[18px] rounded-full ${lineColor}`} />
                )}
              </div>

              {/* Step Content */}
              <div className={`min-w-0 flex-1 ${isLast ? 'pb-0.5' : 'pb-4'}`}>
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                  <span className="text-xs font-bold leading-snug text-[#1D1D1F]">
                    {localizedLabel}
                  </span>
                  <span className="font-mono text-[11px] text-[#6E6E73]">
                    {step.date ? formatDateShort(step.date, lang) : '—'}
                  </span>
                </div>
                {step.actor && step.step !== 'REVUE_N1' && (
                  <div
                    className={`mt-0.5 truncate text-[11px] font-medium ${
                      isRejected
                        ? 'text-[#DC220B]'
                        : isCompleted
                          ? 'text-[#2563EB]'
                          : 'text-[#6E6E73]'
                    }`}
                  >
                    {step.actor}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function M2AttendancePanel({
  userRole,
  userId,
  delegatedPermissions = [],
  initialSeanceId,
  initialQrScan,
  onQrScanConsumed,
  onDataChanged,
}: M2AttendancePanelProps) {
  const { lang } = useLanguage();
  const copy = COPY[lang];
  const router = useRouter();
  const roleKind = resolveRoleKind(userRole);

  // Core data states
  const [seances, setSeances] = useState<SeanceItem[]>([]);
  const [presences, setPresences] = useState<PresenceItem[]>([]);
  const [statsByModule, setStatsByModule] = useState<ModuleStatsItem[]>([]);
  const [justificatifs, setJustificatifs] = useState<JustificatifItem[]>([]);
  const [studentExclusions, setStudentExclusions] = useState<StudentExclusionItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [summaryData, setSummaryData] = useState<SummaryResponse | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);

  // Sub-tabs for Student & Chef
  const [studentTab, setStudentTab] = useState<StudentTab>('scan');
  const [chefTab, setChefTab] = useState<ChefTab>('absences');
  const [chefAbsencesSearch, setChefAbsencesSearch] = useState<string>('');

  // Teacher / Roster QR & Roll-Call states
  const [selectedSeanceId, setSelectedSeanceId] = useState<string>(initialSeanceId ?? '');
  const [selectedOccId, setSelectedOccId] = useState<string>('');
  const [roster, setRoster] = useState<RosterResponse | null>(null);
  const [rosterLoading, setRosterLoading] = useState<boolean>(false);
  const [rosterSearch, setRosterSearch] = useState<string>('');
  const [rosterFilter, setRosterFilter] = useState<RosterFilter>('ALL');
  const [rowBusyId, setRowBusyId] = useState<string | null>(null);
  const [finalizeBusy, setFinalizeBusy] = useState<boolean>(false);
  const [sessionStarted, setSessionStarted] = useState<boolean>(false);
  const [teacherActionMsg, setTeacherActionMsg] = useState<string | null>(null);

  // Teacher QR states
  const [qrData, setQrData] = useState<QrTokenPayload | null>(null);
  const [liveCheckedIn, setLiveCheckedIn] = useState<LiveCheckedInStudent[]>([]);
  const [liveTotalEnrolled, setLiveTotalEnrolled] = useState<number>(0);
  const [qrFetchedAtMs, setQrFetchedAtMs] = useState<number>(() => Date.now());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [qrActive, setQrActive] = useState<boolean>(false);
  const [qrBusy, setQrBusy] = useState<boolean>(false);
  const [qrError, setQrError] = useState<string | null>(null);
  const [copiedQrLink, setCopiedQrLink] = useState<boolean>(false);
  const lastLiveCountRef = useRef<number>(0);

  // Student scan states
  const [showManualFallback, setShowManualFallback] = useState<boolean>(false);
  const [scanSeanceId, setScanSeanceId] = useState<string>(() => initialQrScan?.seanceId ?? '');
  const [scanToken, setScanToken] = useState<string>(() => initialQrScan?.token ?? '');
  const [scanBusy, setScanBusy] = useState<boolean>(false);
  const [scanResult, setScanResult] = useState<{
    type: 'success' | 'forbidden' | 'error';
    message: string;
    horodatage?: string;
  } | null>(null);
  const [nonStudentQrDetected, setNonStudentQrDetected] = useState<boolean>(() =>
    Boolean(initialQrScan?.seanceId && initialQrScan?.token && roleKind !== 'STUDENT')
  );
  const [downloadingExclusionPdfId, setDownloadingExclusionPdfId] = useState<string | null>(null);
  const consumedScanKeyRef = useRef<string>('');

  // Student justification form states
  const [justifTargetKey, setJustifTargetKey] = useState<string>('');
  const [justifMotif, setJustifMotif] = useState<string>('');
  const [justifFile, setJustifFile] = useState<File | null>(null);
  const [justifBusy, setJustifBusy] = useState<boolean>(false);
  const [justifError, setJustifError] = useState<string | null>(null);
  const [justifReceipt, setJustifReceipt] = useState<{ reference: string; submittedAt: string } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Chef queue & threshold states
  const [expandedJustifIds, setExpandedJustifIds] = useState<Record<string, boolean>>({});
  const toggleJustifExpanded = (id: string) =>
    setExpandedJustifIds((prev) => ({ ...prev, [id]: !prev[id] }));
  const [justifFilter, setJustifFilter] = useState<JustifFilter>('ALL');
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});
  const [decisionBusyId, setDecisionBusyId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [chefFeedback, setChefFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [exportGroupId, setExportGroupId] = useState<string>('');
  const [exportModuleId, setExportModuleId] = useState<string>('');
  const [exportBusy, setExportBusy] = useState<boolean>(false);
  const [syncBusy, setSyncBusy] = useState<boolean>(false);
  const [syncResultMsg, setSyncResultMsg] = useState<string | null>(null);

  // Notification read busy ID
  const [readingNotifId, setReadingNotifId] = useState<string | null>(null);

  const onDataChangedRef = useRef(onDataChanged);
  useEffect(() => {
    onDataChangedRef.current = onDataChanged;
  }, [onDataChanged]);

  const onQrScanConsumedRef = useRef(onQrScanConsumed);
  useEffect(() => {
    onQrScanConsumedRef.current = onQrScanConsumed;
  }, [onQrScanConsumed]);

  const loadAllData = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) {
        setRefreshing(true);
        clearApiCache();
      }
      setGlobalError(null);

      try {
        const requests: [
          Promise<{ seances: SeanceItem[] }>,
          Promise<PresencesResponse>,
          Promise<{ justificatifs: JustificatifItem[] }>,
          Promise<{ notifications: NotificationItem[]; unreadCount: number }>,
          Promise<SummaryResponse | null>,
          Promise<{ decisions?: StudentExclusionItem[]; exclusions?: StudentExclusionItem[] } | null>,
        ] = [
          apiRequest<{ seances: SeanceItem[] }>('/seances?include_occurrences=true', {
            skipCache: true,
          }),
          apiRequest<PresencesResponse>('/presences'),
          apiRequest<{ justificatifs: JustificatifItem[] }>('/justificatifs'),
          apiRequest<{ notifications: NotificationItem[]; unreadCount: number }>('/notifications'),
          roleKind !== 'STUDENT'
            ? apiRequest<SummaryResponse>('/presences/summary').catch(() => null)
            : Promise.resolve(null),
          roleKind === 'STUDENT'
            ? apiRequest<{ decisions?: StudentExclusionItem[]; exclusions?: StudentExclusionItem[] }>(
                '/exclusions'
              ).catch(() => null)
            : Promise.resolve(null),
        ];

        const [seancesRes, presencesRes, justifRes, notifRes, summaryRes, studentExclRes] =
          await Promise.all(requests);

        setSeances(seancesRes?.seances ?? []);
        setPresences(presencesRes?.presences ?? []);
        setStatsByModule(presencesRes?.statsByModule ?? []);
        setJustificatifs(justifRes?.justificatifs ?? []);
        setNotifications(notifRes?.notifications ?? []);

        if (studentExclRes) {
          const exclList = studentExclRes.decisions ?? studentExclRes.exclusions ?? [];
          setStudentExclusions(Array.isArray(exclList) ? exclList : []);
        } else if (roleKind !== 'STUDENT') {
          setStudentExclusions([]);
        }

        if (summaryRes) {
          setSummaryData(summaryRes);
          setExportGroupId((prev) => prev || summaryRes.groupes[0]?.id || '');
        }
      } catch (err: unknown) {
        setGlobalError(getErrorMessage(err, 'Failed to load attendance data.'));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [roleKind]
  );

  useEffect(() => {
    setSessionStarted(false);
    let cancelled = false;
    async function init() {
      if (cancelled) return;
      await loadAllData(false);
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, [loadAllData, userId, userRole]);

  // Published non-cancelled seances available for Teacher roll call
  const teacherSeances = useMemo(() => {
    const published = seances.filter((s) => {
      if (s.archivee || s.room_maintenance_disabled) return false;
      if (s.statut !== 'PUBLIEE' && s.statut !== 'RATTRAPAGE') return false;
      if (
        Array.isArray(s.occurrences) &&
        s.occurrences.length > 0 &&
        s.occurrences.every((o) => o.statut === 'ANNULEE')
      ) {
        return false;
      }
      return true;
    });
    if (roleKind === 'TEACHER') {
      return published.filter((s) => s.enseignant_id === userId);
    }
    return published;
  }, [roleKind, seances, userId]);

  const activeSeanceId = useMemo(() => {
    if (selectedSeanceId && teacherSeances.some((s) => s.id === selectedSeanceId)) {
      return selectedSeanceId;
    }
    if (initialSeanceId && teacherSeances.some((s) => s.id === initialSeanceId)) {
      return initialSeanceId;
    }
    const alreadyActive = teacherSeances.find((s) => s.qr_actif);
    return alreadyActive?.id ?? teacherSeances[0]?.id ?? '';
  }, [initialSeanceId, selectedSeanceId, teacherSeances]);

  const activeSeanceObj = useMemo(
    () => teacherSeances.find((s) => s.id === activeSeanceId) ?? null,
    [activeSeanceId, teacherSeances]
  );

  const activeSeanceTargetLabel = useMemo(() => {
    if (!activeSeanceObj) return '';
    if (activeSeanceObj.groupe_code) {
      return lang === 'ar'
        ? `الفوج ${activeSeanceObj.groupe_code}`
        : `Groupe ${activeSeanceObj.groupe_code}`;
    }
    return activeSeanceObj.section_code
      ? `${copy.sectionWideLabel} · ${activeSeanceObj.section_code}`
      : copy.sectionWideLabel;
  }, [activeSeanceObj, copy.sectionWideLabel, lang]);

  const loadRoster = useCallback(
    async (seanceId: string, occId?: string, showSpinner = true) => {
      if (!seanceId || roleKind !== 'TEACHER') return;
      if (showSpinner) {
        setRosterLoading(true);
      }
      try {
        const qs = occId ? `?occurrence_id=${encodeURIComponent(occId)}` : '';
        const res = await apiRequest<RosterResponse>(
          `/presences/seances/${encodeURIComponent(seanceId)}/roster${qs}`
        );
        setRoster(res);
        setSelectedOccId((prev) =>
          prev && res.occurrences.length > 0 && !res.occurrences.some((o) => o.id === prev)
            ? (res.occurrence_id ?? '')
            : prev
        );
      } catch (err: unknown) {
        setQrError(getErrorMessage(err, 'Unable to load student roster.'));
      } finally {
        setRosterLoading(false);
      }
    },
    [roleKind]
  );

  useEffect(() => {
    if (roleKind !== 'TEACHER' || !activeSeanceId) return;
    let cancelled = false;
    async function fetchRoster() {
      try {
        const qs = selectedOccId ? `?occurrence_id=${encodeURIComponent(selectedOccId)}` : '';
        const res = await apiRequest<RosterResponse>(
          `/presences/seances/${encodeURIComponent(activeSeanceId)}/roster${qs}`
        );
        if (!cancelled) {
          setRoster(res);
          setSelectedOccId((prev) =>
            prev && res.occurrences.length > 0 && !res.occurrences.some((o) => o.id === prev)
              ? (res.occurrence_id ?? '')
              : prev
          );
          setRosterLoading(false);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setQrError(getErrorMessage(err, 'Unable to load student roster.'));
          setRosterLoading(false);
        }
      }
    }
    void fetchRoster();
    return () => {
      cancelled = true;
    };
  }, [activeSeanceId, roleKind, selectedOccId]);

  // Sync active QR state if selected seance already has qr_actif === true
  useEffect(() => {
    if (roleKind !== 'TEACHER' || !activeSeanceId) return;
    const selected = teacherSeances.find((s) => s.id === activeSeanceId);
    if (!selected?.qr_actif) return;

    let cancelled = false;
    async function fetchCurrentQr() {
      try {
        const res = await apiRequest<QrSessionResponse>(
          `/seances/${activeSeanceId}/qr/current`
        );
        if (cancelled) return;
        setQrData(res.qr);
        if (res.occurrence_id) {
          setSelectedOccId(res.occurrence_id);
        }
        setLiveCheckedIn(res.checkedInStudents ?? []);
        setLiveTotalEnrolled(res.totalEnrolled ?? 0);
        lastLiveCountRef.current = (res.checkedInStudents ?? []).length;
        setQrFetchedAtMs(Date.now());
        setNowMs(Date.now());
        setQrActive(true);
        setSessionStarted(true);
        setQrError(null);
      } catch {
        // Session may have expired
      }
    }
    void fetchCurrentQr();
    return () => {
      cancelled = true;
    };
  }, [activeSeanceId, copy.sectionWideLabel, roleKind, teacherSeances]);

  // Poll /qr/current every 2s while QR is active to update live log & capture instant post-scan rotations
  useEffect(() => {
    if (roleKind !== 'TEACHER' || !qrActive || !activeSeanceId) return;

    const pollInterval = window.setInterval(() => {
      void (async () => {
        try {
          const res = await apiRequest<QrSessionResponse>(
            `/seances/${activeSeanceId}/qr/current`
          );
          const nextList = res.checkedInStudents ?? [];
          setQrData(res.qr);
          setLiveCheckedIn(nextList);
          setLiveTotalEnrolled(res.totalEnrolled ?? 0);
          setQrFetchedAtMs(Date.now());
          setNowMs(Date.now());
          setQrError(null);

          if (nextList.length !== lastLiveCountRef.current) {
            lastLiveCountRef.current = nextList.length;
            void loadRoster(activeSeanceId, selectedOccId || undefined);
          }
        } catch (err: unknown) {
          if (err instanceof ApiError && (err.status === 404 || err.status === 400)) {
            setQrActive(false);
            setQrData(null);
          }
        }
      })();
    }, 2000);

    return () => {
      window.clearInterval(pollInterval);
    };
  }, [
    activeSeanceId,
    activeSeanceObj,
    activeSeanceTargetLabel,
    loadRoster,
    qrActive,
    roleKind,
    selectedOccId,
  ]);

  // Smooth 1s client countdown tick
  useEffect(() => {
    if (!qrActive || !qrData) return;
    const tickInterval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => {
      window.clearInterval(tickInterval);
    };
  }, [qrActive, qrData]);

  const windowSeconds =
    qrData?.windowSeconds && qrData.windowSeconds > 0 ? qrData.windowSeconds : 20;
  const remainingSeconds = useMemo(() => {
    if (!qrData) return 0;
    const parsedValidUntil = qrData.validUntil ? Date.parse(qrData.validUntil) : Number.NaN;
    const targetMs = !Number.isNaN(parsedValidUntil)
      ? parsedValidUntil
      : qrFetchedAtMs + (qrData.expiresInSeconds || windowSeconds) * 1000;
    return Math.max(0, Math.min(windowSeconds, Math.ceil((targetMs - nowMs) / 1000)));
  }, [nowMs, qrData, qrFetchedAtMs, windowSeconds]);
  const progressPct = Math.round((remainingSeconds / windowSeconds) * 100);

  // Teacher QR & Roster Actions
  async function handleStartQr(resetRoster = false, overrideOccId?: string) {
    if (!activeSeanceId) return;
    setQrBusy(true);
    setQrError(null);
    setTeacherActionMsg(null);
    setCopiedQrLink(false);
    if (resetRoster) {
      setLiveCheckedIn([]);
      setRoster((prev) =>
        prev
          ? {
              ...prev,
              students: prev.students.map((s) => ({
                ...s,
                statut: 'PENDING',
                mode: null,
                mode_saisie: null,
                horodatage: null,
              })),
              summary: {
                total: prev.summary.total,
                present: 0,
                absent: 0,
                justified: 0,
                pending: prev.summary.total,
              },
            }
          : prev
      );
    }
    try {
      const occId = overrideOccId ?? (selectedOccId || roster?.occurrence_id || undefined);
      const res = await apiRequest<QrSessionResponse>(
        `/seances/${activeSeanceId}/qr/start`,
        {
          method: 'POST',
          body: JSON.stringify({
            ...(occId ? { occurrence_id: occId } : {}),
            ...(resetRoster ? { reset_roster: true } : {}),
          }),
        }
      );
      setQrData(res.qr);
      if (res.occurrence_id) {
        setSelectedOccId(res.occurrence_id);
      }
      setLiveCheckedIn(res.checkedInStudents ?? []);
      setLiveTotalEnrolled(res.totalEnrolled ?? 0);
      lastLiveCountRef.current = (res.checkedInStudents ?? []).length;
      setQrFetchedAtMs(Date.now());
      setNowMs(Date.now());
      setQrActive(true);
      setSessionStarted(true);
      await loadRoster(activeSeanceId, (res.occurrence_id ?? occId) || undefined);
      onDataChangedRef.current?.();
    } catch (err: unknown) {
      if (!qrActive) {
        setSessionStarted(false);
      }
      setQrError(getErrorMessage(err, 'Unable to start QR session.'));
      if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
        void loadAllData(true);
      }
    } finally {
      setQrBusy(false);
    }
  }

  async function handleStopQr() {
    if (!activeSeanceId) return;
    setQrBusy(true);
    setQrError(null);
    try {
      await apiRequest<{ stopped: boolean }>(`/seances/${activeSeanceId}/qr/stop`, {
        method: 'POST',
        body: JSON.stringify({ finalizeAbsences: false }),
      });
      setQrActive(false);
      setQrData(null);
      setCopiedQrLink(false);
      await loadRoster(activeSeanceId, selectedOccId || undefined);
      onDataChangedRef.current?.();
    } catch (err: unknown) {
      setQrError(getErrorMessage(err, 'Unable to stop QR session.'));
    } finally {
      setQrBusy(false);
    }
  }

  async function handleFinalizeSession() {
    if (!activeSeanceId) return;
    setFinalizeBusy(true);
    setQrError(null);
    setTeacherActionMsg(null);
    try {
      const res = await apiRequest<{
        markedAbsentCount: number;
        presentCount: number;
        alertsTriggered: number;
      }>(`/presences/seances/${encodeURIComponent(activeSeanceId)}/finalize`, {
        method: 'POST',
        body: JSON.stringify(selectedOccId ? { occurrence_id: selectedOccId } : {}),
      });
      setQrActive(false);
      setQrData(null);
      setSessionStarted(false);
      setCopiedQrLink(false);
      setTeacherActionMsg(
        `${copy.finalizeSuccessMsg} (+${res.markedAbsentCount} ${copy.absentLabel})`
      );
      await Promise.all([
        loadRoster(activeSeanceId, selectedOccId || undefined),
        loadAllData(false),
      ]);
      onDataChangedRef.current?.();
    } catch (err: unknown) {
      setQrError(getErrorMessage(err, 'Unable to finalize attendance.'));
    } finally {
      setFinalizeBusy(false);
    }
  }

  function handleDownloadQrPng() {
    if (!qrData?.qrDataUrl) return;
    const anchor = document.createElement('a');
    anchor.href = qrData.qrDataUrl;
    anchor.download = `qr-${activeSeanceObj?.module_code || 'seance'}.png`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }

  async function handleCopyQrLink() {
    if (!qrData) return;
    const valueToCopy =
      qrData.scanUrl || JSON.stringify({ seanceId: activeSeanceId, token: qrData.token });
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(valueToCopy);
      } else {
        const ta = document.createElement('textarea');
        ta.value = valueToCopy;
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      setCopiedQrLink(true);
      window.setTimeout(() => setCopiedQrLink(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  async function handleRowStatusChange(
    etudiantId: string,
    nextStatut: 'PRESENT' | 'ABSENT' | 'PENDING'
  ) {
    if (!activeSeanceId) return;
    setRowBusyId(etudiantId);
    setQrError(null);
    try {
      if (nextStatut === 'PENDING') {
        const qs = selectedOccId ? `?occurrence_id=${encodeURIComponent(selectedOccId)}` : '';
        await apiRequest(
          `/presences/seances/${encodeURIComponent(activeSeanceId)}/student/${encodeURIComponent(
            etudiantId
          )}${qs}`,
          { method: 'DELETE' }
        );
      } else {
        await apiRequest('/presences/manual', {
          method: 'POST',
          body: JSON.stringify({
            seance_id: activeSeanceId,
            occurrence_id: selectedOccId || undefined,
            etudiant_id: etudiantId,
            statut: nextStatut,
          }),
        });
      }

      await loadRoster(activeSeanceId, selectedOccId || undefined);
      if (qrActive) {
        try {
          const cur = await apiRequest<QrSessionResponse>(
            `/seances/${activeSeanceId}/qr/current`
          );
          setLiveCheckedIn(cur.checkedInStudents ?? []);
          lastLiveCountRef.current = (cur.checkedInStudents ?? []).length;
        } catch {
          // ignore
        }
      }
      onDataChangedRef.current?.();
    } catch (err: unknown) {
      setQrError(getErrorMessage(err, 'Attendance update failed.'));
    } finally {
      setRowBusyId(null);
    }
  }

  // Student scan handlers
  const submitStudentScan = useCallback(
    async (seanceIdToSend: string, tokenToSend: string) => {
      const cleanSeanceId = seanceIdToSend.trim();
      const cleanToken = tokenToSend.trim();
      if (!cleanSeanceId || !cleanToken) return;

      setScanBusy(true);
      setScanResult(null);

      try {
        const res = await apiRequest<{
          presence: PresenceItem;
          status: string;
          alreadyCheckedIn?: boolean;
        }>('/presences/scan', {
          method: 'POST',
          body: JSON.stringify({ seanceId: cleanSeanceId, token: cleanToken }),
        });

        setScanResult({
          type: 'success',
          message: res.alreadyCheckedIn ? 'PRESENT (déjà enregistré)' : res.status || 'PRESENT',
          horodatage: res.presence?.horodatage,
        });
        await loadAllData(false);
        onDataChangedRef.current?.();
      } catch (err: unknown) {
        if (err instanceof ApiError && err.status === 403) {
          setScanResult({
            type: 'forbidden',
            message: err.message || '403 Forbidden',
          });
        } else {
          setScanResult({
            type: 'error',
            message: getErrorMessage(err, 'QR verification failed.'),
          });
        }
      } finally {
        setScanBusy(false);
      }
    },
    [loadAllData]
  );

  function handleCameraScanned(payload: QrScanPayload) {
    if (payload.kind === 'verify') {
      router.push(`/verify/${encodeURIComponent(payload.verifyCode)}`);
      return;
    }
    const resolvedSeanceId = (payload.seanceId ?? scanSeanceId).trim();
    if (payload.seanceId) setScanSeanceId(payload.seanceId);
    setScanToken(payload.token);
    if (!resolvedSeanceId) {
      setScanResult({
        type: 'error',
        message: copy.missingSeanceIdError,
      });
      return;
    }
    if (payload.token) {
      void submitStudentScan(resolvedSeanceId, payload.token);
    }
  }

  // Consume deep-linked QR scan parameters (?qr_seance=...&qr_token=...)
  useEffect(() => {
    if (!initialQrScan?.seanceId || !initialQrScan?.token) return;
    const key = `${initialQrScan.seanceId}:${initialQrScan.token}`;
    if (consumedScanKeyRef.current === key) return;

    const timer = window.setTimeout(() => {
      if (consumedScanKeyRef.current === key) return;
      consumedScanKeyRef.current = key;

      if (roleKind === 'STUDENT') {
        setStudentTab('scan');
        setScanSeanceId(initialQrScan.seanceId);
        setScanToken(initialQrScan.token);
        void submitStudentScan(initialQrScan.seanceId, initialQrScan.token);
        onQrScanConsumedRef.current?.();
      } else {
        setNonStudentQrDetected(true);
        onQrScanConsumedRef.current?.();
      }
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [copy.sectionWideLabel, initialQrScan, roleKind, seances, submitStudentScan]);

  async function handleDownloadStudentExclusionPdf(exclusionId: string) {
    setDownloadingExclusionPdfId(exclusionId);
    try {
      await apiDownloadBlob(
        `/exclusions/${encodeURIComponent(exclusionId)}/pdf`,
        `decision-exclusion-${exclusionId}.pdf`
      );
    } catch (err: unknown) {
      setGlobalError(getErrorMessage(err, 'Failed to download exclusion PDF.'));
    } finally {
      setDownloadingExclusionPdfId(null);
    }
  }

  // Student Justification Handlers
  const activeJustifications = useMemo(
    () => justificatifs.filter((j) => j.statut !== 'REFUSE'),
    [justificatifs]
  );

  const hasActiveJustificationForPresence = useCallback(
    (p: PresenceItem) =>
      activeJustifications.some(
        (j) =>
          j.presence_id === p.id ||
          (!j.presence_id && j.seance_id === p.seance_id && j.seance_date === p.seance_date)
      ),
    [activeJustifications]
  );

  const absentPresences = useMemo(
    () =>
      presences.filter(
        (p) => p.statut === 'ABSENT' && !hasActiveJustificationForPresence(p)
      ),
    [presences, hasActiveJustificationForPresence]
  );

  const effectiveJustifTargetKey = useMemo(() => {
    if (
      justifTargetKey &&
      absentPresences.some((p) => `presence:${p.id}` === justifTargetKey)
    ) {
      return justifTargetKey;
    }
    if (absentPresences[0]) return `presence:${absentPresences[0].id}`;
    return '';
  }, [absentPresences, justifTargetKey]);

  async function handleJustifSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!effectiveJustifTargetKey || !justifMotif.trim()) return;

    setJustifBusy(true);
    setJustifError(null);
    setJustifReceipt(null);

    try {
      const formData = new FormData();
      if (effectiveJustifTargetKey.startsWith('presence:')) {
        formData.append('presence_id', effectiveJustifTargetKey.replace('presence:', ''));
      } else if (effectiveJustifTargetKey.startsWith('seance:')) {
        formData.append('seance_id', effectiveJustifTargetKey.replace('seance:', ''));
      }
      formData.append('motif', justifMotif.trim());
      if (justifFile) {
        formData.append('file', justifFile);
      }

      const res = await apiRequest<{
        justificatif: JustificatifItem;
        receipt?: { reference: string; submittedAt: string };
      }>('/justificatifs', {
        method: 'POST',
        body: formData,
      });

      setJustifTargetKey('');
      setJustifMotif('');
      setJustifFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setJustifReceipt(
        res.receipt ?? {
          reference: res.justificatif.id,
          submittedAt: new Date().toISOString(),
        }
      );
      await loadAllData(false);
      onDataChangedRef.current?.();
    } catch (err: unknown) {
      setJustifError(getErrorMessage(err, 'Unable to submit justification.'));
    } finally {
      setJustifBusy(false);
    }
  }

  async function handleDownloadSigned(justif: JustificatifItem) {
    setDownloadingId(justif.id);
    setChefFeedback(null);
    try {
      const { signedUrl } = await apiRequest<{
        signedUrl: string;
        expiresInSeconds: number;
      }>(`/justificatifs/${justif.id}/download`);
      await apiDownloadBlob(signedUrl, justif.fichier_nom || 'justificatif.pdf', {
        skipAuth: true,
      });
    } catch (err: unknown) {
      setChefFeedback({
        type: 'error',
        message: getErrorMessage(err, 'Signed download failed.'),
      });
    } finally {
      setDownloadingId(null);
    }
  }

  async function handleChefDecision(justifId: string, statut: 'ACCEPTE' | 'REFUSE') {
    const motif_decision = (decisionNotes[justifId] ?? '').trim();
    if (statut === 'REFUSE' && !motif_decision) {
      setChefFeedback({ type: 'error', message: copy.refusalMotifRequired });
      return;
    }

    setDecisionBusyId(justifId);
    setChefFeedback(null);

    try {
      await apiRequest(`/justificatifs/${justifId}`, {
        method: 'PATCH',
        body: JSON.stringify({ statut, motif_decision }),
      });

      setChefFeedback({
        type: 'success',
        message: copy.decisionSavedMsg,
      });
      await loadAllData(false);
      onDataChangedRef.current?.();
    } catch (err: unknown) {
      setChefFeedback({
        type: 'error',
        message: getErrorMessage(err, 'Unable to save decision.'),
      });
    } finally {
      setDecisionBusyId(null);
    }
  }

  async function handleExportReport(format: 'pdf' | 'csv') {
    const grpId = exportGroupId || summaryData?.groupes[0]?.id;
    if (!grpId) return;
    setExportBusy(true);
    try {
      const params = new URLSearchParams({ groupe_id: grpId, format });
      if (exportModuleId) params.set('module_id', exportModuleId);
      const grpCode = summaryData?.groupes.find((g) => g.id === grpId)?.code ?? 'groupe';
      await apiDownloadBlob(
        `/presences/export?${params.toString()}`,
        `rapport-assiduite-${grpCode}.${format}`
      );
    } catch (err: unknown) {
      setGlobalError(getErrorMessage(err, 'Export failed.'));
    } finally {
      setExportBusy(false);
    }
  }

  async function handleSyncProgres() {
    setSyncBusy(true);
    setSyncResultMsg(null);
    try {
      const res = await apiRequest<{
        totalAbsences: number;
        syncedCount: number;
        duplicateIgnoredCount: number;
        modeDegrade: boolean;
      }>('/presences/sync-progres', {
        method: 'POST',
        body: JSON.stringify(exportModuleId ? { module_id: exportModuleId } : {}),
      });
      setSyncResultMsg(
        `${copy.syncProgresResult}: ${res.syncedCount} synced, ${res.duplicateIgnoredCount} idempotent skipped${res.modeDegrade ? ' (Mode Dégradé)' : ''}`
      );
    } catch (err: unknown) {
      setSyncResultMsg(getErrorMessage(err, 'PROGRES sync failed.'));
    } finally {
      setSyncBusy(false);
    }
  }

  async function handleMarkNotificationRead(notifId: string) {
    setReadingNotifId(notifId);
    try {
      await apiRequest(`/notifications/${notifId}/read`, { method: 'PATCH' });
      setNotifications((prev) =>
        prev.map((item) => (item.id === notifId ? { ...item, lue: true } : item))
      );
      onDataChangedRef.current?.();
    } catch {
      // ignore
    } finally {
      setReadingNotifId(null);
    }
  }

  const unreadNotifications = useMemo(() => notifications.filter((n) => !n.lue), [notifications]);
  const urgentUnreadAlerts = useMemo(
    () => unreadNotifications.filter(isUrgentNotification),
    [unreadNotifications]
  );

  const filteredRosterStudents = useMemo(() => {
    const list = roster?.students ?? [];
    const q = rosterSearch.trim().toLowerCase();
    return list.filter((st) => {
      if (rosterFilter !== 'ALL' && st.statut !== rosterFilter) return false;
      if (
        q &&
        !st.nom_complet.toLowerCase().includes(q) &&
        !(st.matricule ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [roster, rosterFilter, rosterSearch]);

  const filteredChefJustifs = useMemo(() => {
    if (justifFilter === 'ALL') return justificatifs;
    return justificatifs.filter((j) => j.statut === justifFilter);
  }, [justifFilter, justificatifs]);

  const justifCounts = useMemo(
    () => ({
      ALL: justificatifs.length,
      EN_ATTENTE: justificatifs.filter((j) => j.statut === 'EN_ATTENTE').length,
      ACCEPTE: justificatifs.filter((j) => j.statut === 'ACCEPTE').length,
      REFUSE: justificatifs.filter((j) => j.statut === 'REFUSE').length,
    }),
    [justificatifs]
  );

  if (loading) {
    return (
      <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] p-8 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#00752E]" />
        <p className="text-sm font-medium text-[#6E6E73]">{copy.loadingLabel}</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Global Fetch Error */}
      {globalError && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#DC220B]/30 bg-[#FDECEB] p-4 text-xs text-[#DC220B]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="min-w-0 flex-1">
            <span className="font-semibold">{copy.errorPrefix}: </span>
            <span>{globalError}</span>
          </div>
        </div>
      )}

      {nonStudentQrDetected && roleKind !== 'STUDENT' && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#00752E]/30 bg-[#EAF6EE] p-4 text-xs font-medium text-[#00752E]">
          <QrCode className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="flex-1">{copy.demoQrSwitchHint}</span>
        </div>
      )}

      {/* URGENT Unread Threshold Notification Banner (max 1 inline; rest stay in Notifications bell) */}
      {urgentUnreadAlerts.length > 0 && (() => {
        const notif = urgentUnreadAlerts[0];
        const remainingCount = urgentUnreadAlerts.length - 1;
        return (
          <div
            key={notif.id}
            role="alert"
            className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[#DC220B]/30 bg-[#FDECEB] p-4"
          >
            <div className="flex min-w-0 flex-1 items-start gap-3">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#DC220B] text-white">
                <ShieldAlert className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge variant="red" pulse>
                    {copy.urgentBadge}
                  </StatusBadge>
                  <span className="font-mono text-[11px] text-[#DC220B]/80">
                    {formatDateShort(notif.created_at, lang)}
                  </span>
                  {remainingCount > 0 && (
                    <span className="rounded-full border border-[#DC220B]/20 bg-white/80 px-2.5 py-0.5 text-[11px] font-semibold text-[#AC1300]">
                      {lang === 'ar'
                        ? `+${remainingCount} في الإشعارات`
                        : lang === 'fr'
                          ? `+${remainingCount} dans les notifications`
                          : `+${remainingCount} in notifications`}
                    </span>
                  )}
                </div>
                <h3 className="mt-1.5 text-sm font-bold text-[#1D1D1F]">{notif.titre}</h3>
                <p className="mt-0.5 text-xs leading-relaxed text-[#1D1D1F]/85">
                  {notif.message}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleMarkNotificationRead(notif.id)}
              disabled={readingNotifId === notif.id}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#DC220B]/25 bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#DC220B] transition-colors hover:bg-[#DC220B] hover:text-white disabled:opacity-60 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{copy.markReadBtn}</span>
            </button>
          </div>
        );
      })()}

      {/* =================================================================== */}
      {/* TEACHER VIEW (A2_ENSEIGNANT) — Apple-Clean QR Left + Live Log Right */}
      {/* =================================================================== */}
      {roleKind === 'TEACHER' && (
        <div className="space-y-5">
          {/* Session Picker Header */}
          <div className="rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold tracking-tight text-[#1D1D1F] sm:text-lg">
                  {copy.teacherTitle}
                </h2>
                <p className="mt-0.5 text-xs text-[#6E6E73]">{copy.teacherSubtitle}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {activeSeanceObj &&
                  (!sessionStarted ? (
                    <button
                      type="button"
                      onClick={() => {
                        void handleStartQr(true);
                      }}
                      disabled={qrBusy || finalizeBusy}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#00752E] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#005C24] disabled:opacity-60 cursor-pointer"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>{copy.startSessionBtn}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleFinalizeSession()}
                      disabled={finalizeBusy || qrBusy}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#00752E] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#005C24] disabled:opacity-60 cursor-pointer"
                    >
                      {finalizeBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      <span>{copy.finalizeBtn}</span>
                    </button>
                  ))}
                <button
                  type="button"
                  onClick={() => {
                    void loadAllData(true);
                    if (activeSeanceId) void loadRoster(activeSeanceId, selectedOccId || undefined);
                  }}
                  disabled={refreshing}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3.5 py-1.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#E5E5EA]/60 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                  <span>{copy.refreshBtn}</span>
                </button>
              </div>
            </div>

            {teacherSeances.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-6 text-center text-xs text-[#6E6E73]">
                {copy.noTeacherSeances}
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className={roster?.occurrences?.length ? 'sm:col-span-8' : 'sm:col-span-12'}>
                  <label className="mb-1 block text-[11px] font-semibold text-[#6E6E73]">
                    {copy.selectSeanceLabel}
                  </label>
                  <select
                    value={activeSeanceId}
                    onChange={(e) => {
                      setSelectedSeanceId(e.target.value);
                      setSelectedOccId('');
                      setSessionStarted(false);
                      setQrActive(false);
                      setQrData(null);
                      setLiveCheckedIn([]);
                      setQrError(null);
                      setTeacherActionMsg(null);
                    }}
                    className="w-full rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] px-3.5 py-2.5 text-xs font-medium text-[#1D1D1F] focus:border-[#00752E] focus:bg-[#FFFFFF] focus:outline-none"
                  >
                    {teacherSeances.map((s) => (
                      <option key={s.id} value={s.id}>
                        {formatSeanceLabel(s, copy)}
                      </option>
                    ))}
                  </select>
                </div>

                {roster && roster.occurrences.length > 0 && (
                  <div className="sm:col-span-4">
                    <label className="mb-1 block text-[11px] font-semibold text-[#6E6E73]">
                      {copy.selectOccurrenceLabel}
                    </label>
                    <select
                      value={selectedOccId || roster.occurrence_id || ''}
                      onChange={(e) => {
                        setSelectedOccId(e.target.value);
                        setSessionStarted(false);
                        setQrActive(false);
                        setQrData(null);
                        setLiveCheckedIn([]);
                        setQrError(null);
                        setTeacherActionMsg(null);
                      }}
                      className="w-full rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] px-3.5 py-2.5 font-mono text-xs text-[#1D1D1F] focus:border-[#00752E] focus:bg-[#FFFFFF] focus:outline-none"
                    >
                      {roster.occurrences.map((occ) => (
                        <option key={occ.id} value={occ.id}>
                          {occ.date_seance} ({occ.creneau_horaire})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}
          </div>

          {activeSeanceObj && (
            <>
              {qrError && (
                <div className="rounded-2xl border border-[#DC220B]/25 bg-[#FDECEB] px-4 py-3 text-xs font-medium text-[#DC220B]">
                  {qrError}
                </div>
              )}

              {teacherActionMsg && (
                <div className="flex items-center gap-2 rounded-2xl border border-[#00752E]/25 bg-[#EAF6EE] px-4 py-3 text-xs font-semibold text-[#00752E]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{teacherActionMsg}</span>
                </div>
              )}

              {/* Split Bento: Pure QR on Left + Live Check-In Log on Right */}
              {sessionStarted && (
                <>
                  <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                {/* QR Card (Physically Left in both RTL and LTR) */}
                <section
                  className={`flex flex-col justify-between rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] lg:col-span-5 ${
                    lang === 'ar' ? 'lg:order-2' : 'lg:order-1'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-[#1D1D1F]">{copy.qrCardTitle}</h3>
                      {activeSeanceTargetLabel && (
                        <span className="mt-1 inline-flex items-center rounded-full border border-[#00752E]/25 bg-[#EAF6EE] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#00752E]">
                          {copy.targetAudiencePrefix}: {activeSeanceTargetLabel}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Pure QR Display (NO sessionId / token clutter) */}
                  <div className="my-5 flex flex-col items-center justify-center">
                    {qrActive && qrData ? (
                      <>
                        <div className="rounded-[24px] border border-[#E5E5EA] bg-[#FFFFFF] p-3.5 shadow-[0_8px_24px_rgba(0,0,0,0.04)]">
                          <Image
                            src={qrData.qrDataUrl}
                            alt="QR Attendance"
                            width={230}
                            height={230}
                            unoptimized
                            className="h-[210px] w-[210px] rounded-xl object-contain sm:h-[230px] sm:w-[230px]"
                          />
                        </div>

                        {/* Minimalist Countdown Bar */}
                        <div className="mt-4 w-full max-w-[230px]">
                          <div className="mb-1 flex items-center justify-between text-[11px] text-[#6E6E73]">
                            <span>{copy.qrCountdownLabel}</span>
                            <span
                              className={`font-mono font-bold ${
                                remainingSeconds <= 5 ? 'text-[#D97706]' : 'text-[#00752E]'
                              }`}
                            >
                              {remainingSeconds}s
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F5F5F7]">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${
                                remainingSeconds <= 5 ? 'bg-[#D97706]' : 'bg-[#00752E]'
                              }`}
                              style={{ width: `${Math.max(4, progressPct)}%` }}
                            />
                          </div>
                        </div>

                        {/* Compact Teacher QR Utilities (Download PNG + Copy Scan Link) */}
                        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={handleDownloadQrPng}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1 text-[11px] font-semibold text-[#1D1D1F] transition-colors hover:border-[#00752E]/40 hover:bg-[#EAF6EE] hover:text-[#00752E] cursor-pointer"
                          >
                            <Download className="h-3 w-3" />
                            <span>{copy.downloadQrBtn}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleCopyQrLink()}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1 text-[11px] font-semibold text-[#1D1D1F] transition-colors hover:border-[#00752E]/40 hover:bg-[#EAF6EE] hover:text-[#00752E] cursor-pointer"
                          >
                            {copiedQrLink ? (
                              <Check className="h-3 w-3 text-[#00752E]" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            <span>{copiedQrLink ? copy.copiedQrLinkBtn : copy.copyQrLinkBtn}</span>
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="flex h-[240px] w-full max-w-[250px] flex-col items-center justify-center gap-2.5 rounded-[24px] border border-dashed border-[#E5E5EA] bg-[#F5F5F7]/70 p-6 text-center">
                        {qrBusy ? (
                          <Loader2 className="h-8 w-8 animate-spin text-[#00752E]" />
                        ) : (
                          <>
                            <QrCode className="h-10 w-10 text-[#6E6E73]/70" />
                            <p className="text-xs leading-relaxed text-[#6E6E73]">
                              {copy.qrWaitingText}
                            </p>
                          </>
                        )}
                      </div>
                    )}

                    <p className="mt-3 text-center text-[11px] text-[#6E6E73]">
                      {copy.qrAutoHint}
                    </p>
                  </div>

                  {/* Clean Pill Action Button */}
                  <div className="flex">
                    {!qrActive ? (
                      <button
                        type="button"
                        onClick={() => void handleStartQr()}
                        disabled={qrBusy || finalizeBusy}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#00752E] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#005C24] disabled:opacity-60 cursor-pointer"
                      >
                        {qrBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Play className="h-3.5 w-3.5" />
                        )}
                        <span>{copy.startQrBtn}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleStopQr()}
                        disabled={qrBusy || finalizeBusy}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-[#DC220B]/25 bg-[#FDECEB] px-4 py-2.5 text-xs font-semibold text-[#DC220B] transition-colors hover:bg-[#DC220B] hover:text-white disabled:opacity-60 cursor-pointer"
                      >
                        {qrBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Square className="h-3.5 w-3.5" />
                        )}
                        <span>{copy.stopQrBtn}</span>
                      </button>
                    )}
                  </div>
                </section>

                {/* Live Check-In Log (Physically Right in both RTL and LTR) */}
                <section
                  className={`flex flex-col rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] lg:col-span-7 ${
                    lang === 'ar' ? 'lg:order-1' : 'lg:order-2'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 border-b border-[#F0F0F5] pb-3.5">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#EAF6EE] text-[#00752E]">
                        <Users className="h-4 w-4" />
                      </span>
                      <h3 className="text-sm font-bold text-[#1D1D1F]">{copy.liveLogTitle}</h3>
                    </div>

                    <span className="rounded-full bg-[#EAF6EE] px-3 py-1 font-mono text-xs font-bold text-[#00752E]">
                      {qrActive
                        ? `${liveCheckedIn.length} / ${liveTotalEnrolled || roster?.summary.total || 0}`
                        : `${roster?.summary.present ?? liveCheckedIn.length} / ${
                            roster?.summary.total ?? 0
                          }`}{' '}
                      <span className="font-sans font-medium">{copy.liveCountSuffix}</span>
                    </span>
                  </div>

                  <div className="mt-3 flex-1 overflow-y-auto max-h-[340px] pr-0.5">
                    {(() => {
                      const displayLog =
                        liveCheckedIn.length > 0
                          ? liveCheckedIn
                          : (roster?.students ?? [])
                              .filter((s) => s.statut === 'PRESENT')
                              .map((s) => ({
                                etudiant_id: s.etudiant_id,
                                nom_complet: s.nom_complet,
                                matricule: s.matricule,
                                groupe_code: s.groupe_code,
                                horodatage: s.horodatage ?? '',
                                mode: s.mode_saisie ?? 'WEB',
                              }));

                      if (displayLog.length === 0) {
                        return (
                          <div className="flex h-[240px] flex-col items-center justify-center rounded-2xl bg-[#F5F5F7]/60 px-4 text-center">
                            <Clock className="h-7 w-7 text-[#6E6E73]/50" />
                            <p className="mt-2 text-xs text-[#6E6E73]">{copy.liveLogEmpty}</p>
                          </div>
                        );
                      }

                      return (
                        <div className="divide-y divide-[#F0F0F5]">
                          {displayLog.map((item) => (
                            <div
                              key={item.etudiant_id}
                              className="flex items-center justify-between gap-3 py-2.5"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EAF6EE] font-mono text-[11px] font-bold text-[#00752E]">
                                  {getInitials(item.nom_complet)}
                                </span>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="truncate text-xs font-semibold text-[#1D1D1F]">
                                      {item.nom_complet}
                                    </span>
                                    {item.groupe_code && (
                                      <span className="rounded-md bg-[#F5F5F7] px-1.5 py-0.5 font-mono text-[10px] text-[#6E6E73]">
                                        {item.groupe_code}
                                      </span>
                                    )}
                                  </div>
                                  <span className="font-mono text-[11px] text-[#6E6E73]">
                                    {item.matricule}
                                  </span>
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-2">
                                <span className="font-mono text-[11px] text-[#6E6E73]">
                                  {formatTimeOnly(item.horodatage, lang)}
                                </span>
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF6EE] px-2 py-0.5 font-mono text-[10px] font-bold text-[#00752E]">
                                  <Check className="h-3 w-3" />
                                  {item.mode.includes('QR') ? 'QR' : 'WEB'}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                </section>
              </div>

              {/* Clean Group Student Roster Below */}
              <RosterSection
                roster={roster}
                rosterLoading={rosterLoading}
                filteredStudents={filteredRosterStudents}
                rosterSearch={rosterSearch}
                onSearchChange={setRosterSearch}
                rosterFilter={rosterFilter}
                onFilterChange={setRosterFilter}
                rowBusyId={rowBusyId}
                onStatusChange={handleRowStatusChange}
                copy={copy}
              />
                </>
              )}
            </>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* STUDENT VIEW (A1_ETUDIANT) — Pure Brand-Framed QR + Clean Tabs      */}
      {/* =================================================================== */}
      {roleKind === 'STUDENT' && (
        <div className="space-y-5">
          {/* Apple Segmented Control */}
          <div className="flex justify-center">
            <div className="inline-flex w-full max-w-md rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-1">
              {(
                [
                  { id: 'scan', label: copy.studentTabScan },
                  { id: 'stats', label: copy.studentTabStats },
                  { id: 'justifs', label: copy.studentTabJustifs },
                ] as const
              ).map((tab) => {
                const active = studentTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStudentTab(tab.id)}
                    className={`flex-1 truncate rounded-xl px-2 py-2 text-[11px] font-semibold transition-all sm:px-3 sm:text-xs cursor-pointer ${
                      active
                        ? 'bg-[#FFFFFF] text-[#1D1D1F] shadow-xs'
                        : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tab 1: Ultra-Clean Student QR Scanner (Default) */}
          {studentTab === 'scan' && (
            <section className="mx-auto max-w-lg rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] px-4 py-6 shadow-[0_1px_3px_rgba(0,0,0,0.03)] sm:px-8 sm:py-8">
              <QrCameraScanner onScanned={handleCameraScanned} busy={scanBusy} />

              {scanResult && (
                <div
                  className={`mt-5 rounded-2xl border p-3.5 ${
                    scanResult.type === 'success'
                      ? 'border-[#00752E]/30 bg-[#EAF6EE]'
                      : 'border-[#DC220B]/30 bg-[#FDECEB]'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    {scanResult.type === 'success' ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#00752E]" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC220B]" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-xs font-bold ${
                          scanResult.type === 'success' ? 'text-[#00752E]' : 'text-[#DC220B]'
                        }`}
                      >
                        {scanResult.type === 'success'
                          ? copy.scanSuccessTitle
                          : scanResult.type === 'forbidden'
                            ? copy.scanForbiddenTitle
                            : copy.scanErrorTitle}
                      </p>
                      <p className="mt-0.5 text-xs text-[#1D1D1F]">{scanResult.message}</p>
                      {scanResult.horodatage && (
                        <p className="mt-1 font-mono text-[11px] text-[#6E6E73]">
                          {formatDateShort(scanResult.horodatage, lang)}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Discreet Manual Fallback Toggle */}
              <div className="mt-6 border-t border-[#F0F0F5] pt-4 text-center">
                <button
                  type="button"
                  onClick={() => setShowManualFallback((prev) => !prev)}
                  className="text-[11px] font-medium text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
                >
                  {copy.manualFallbackToggle}
                </button>

                {showManualFallback && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const parsed = parseQrText(scanToken);
                      if (parsed.kind === 'verify') {
                        router.push(`/verify/${encodeURIComponent(parsed.verifyCode)}`);
                        return;
                      }
                      const targetSeance = (parsed.seanceId ?? scanSeanceId).trim();
                      if (parsed.seanceId) setScanSeanceId(parsed.seanceId);
                      if (!targetSeance) {
                        setScanResult({
                          type: 'error',
                          message: copy.missingSeanceIdError,
                        });
                        return;
                      }
                      void submitStudentScan(targetSeance, parsed.token);
                    }}
                    className="mt-4 space-y-2.5 text-start"
                  >
                    <select
                      value={seances.some((s) => s.id === scanSeanceId) ? scanSeanceId : ''}
                      onChange={(e) => {
                        if (e.target.value) setScanSeanceId(e.target.value);
                      }}
                      className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs text-[#1D1D1F]"
                    >
                      <option value="">{copy.optionalPlaceholder}</option>
                      {seances.map((s) => (
                        <option key={s.id} value={s.id}>
                          {formatSeanceLabel(s, copy)}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={scanSeanceId}
                      onChange={(e) => setScanSeanceId(e.target.value)}
                      placeholder={copy.seanceIdLabel}
                      className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 font-mono text-xs text-[#1D1D1F]"
                    />
                    <input
                      type="text"
                      value={scanToken}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (
                          val.includes('://') ||
                          val.startsWith('/') ||
                          val.trim().startsWith('{')
                        ) {
                          const parsed = parseQrText(val);
                          if (parsed.kind === 'attendance') {
                            if (parsed.seanceId) setScanSeanceId(parsed.seanceId);
                            setScanToken(parsed.token);
                            return;
                          }
                        }
                        setScanToken(val);
                      }}
                      placeholder={copy.tokenLabel}
                      className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 font-mono text-xs text-[#1D1D1F]"
                      required
                    />
                    <button
                      type="submit"
                      disabled={scanBusy || !scanToken.trim()}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#00752E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005C24] disabled:opacity-60 cursor-pointer"
                    >
                      {scanBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ShieldCheck className="h-3.5 w-3.5" />
                      )}
                      <span>{copy.validateScanBtn}</span>
                    </button>
                  </form>
                )}
              </div>
            </section>
          )}

          {/* Tab 2: Student Absence Counters (3 Unjustified / 5 Total) & History */}
          {studentTab === 'stats' && (
            <div className="space-y-5">
              <section className="rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] p-5">
                <h3 className="text-sm font-bold text-[#1D1D1F] sm:text-base">{copy.statsTitle}</h3>
                {statsByModule.length === 0 ? (
                  <p className="mt-2 text-xs text-[#6E6E73]">{copy.statsEmpty}</p>
                ) : (
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {statsByModule.map((stat) => {
                      const maxUnj = stat.maxUnjustified ?? 3;
                      const maxTot = stat.maxTotalAbsences ?? 5;
                      const totalAbs = stat.totalAbsencesCount ?? stat.absentCount + (stat.justifiedCount ?? 0);
                      const nearThreshold =
                        !stat.thresholdExceeded &&
                        (stat.absentCount >= maxUnj - 1 || totalAbs >= maxTot - 1);
                      const unjPct = Math.min(100, (stat.absentCount / maxUnj) * 100);
                      const totPct = Math.min(100, (totalAbs / maxTot) * 100);

                      return (
                        <div
                          key={stat.module_id}
                          className={`rounded-2xl border p-3.5 ${
                            stat.thresholdExceeded
                              ? 'border-[#DC220B]/40 bg-[#FDECEB]/45'
                              : nearThreshold
                                ? 'border-[#D97706]/35 bg-[#FEF3C7]/35'
                                : 'border-[#E5E5EA] bg-[#F5F5F7]/70'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <span className="font-mono text-[11px] font-bold text-[#6E6E73]">
                                {stat.module_code}
                              </span>
                              <h4 className="truncate text-xs font-bold text-[#1D1D1F]">
                                {stat.module_nom}
                              </h4>
                            </div>
                            <StatusBadge
                              variant={
                                stat.thresholdExceeded
                                  ? 'red'
                                  : nearThreshold
                                    ? 'orange'
                                    : 'green'
                              }
                              pulse={stat.thresholdExceeded}
                            >
                              {stat.thresholdExceeded
                                ? copy.thresholdExceededBadge
                                : nearThreshold
                                  ? copy.nearThresholdBadge
                                  : copy.thresholdOkBadge}
                            </StatusBadge>
                          </div>

                          <div className="mt-3 space-y-2">
                            <div>
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="text-[#6E6E73]">{copy.unjustifiedShortLabel}</span>
                                <span
                                  className={`font-mono font-bold ${
                                    stat.absentCount >= maxUnj
                                      ? 'text-[#DC220B]'
                                      : stat.absentCount >= maxUnj - 1
                                        ? 'text-[#D97706]'
                                        : 'text-[#1D1D1F]'
                                  }`}
                                >
                                  {stat.absentCount} / {maxUnj}
                                </span>
                              </div>
                              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E5EA]">
                                <div
                                  className={`h-full rounded-full ${
                                    stat.absentCount >= maxUnj
                                      ? 'bg-[#DC220B]'
                                      : stat.absentCount >= maxUnj - 1
                                        ? 'bg-[#D97706]'
                                        : 'bg-[#00752E]'
                                  }`}
                                  style={{ width: `${Math.max(4, unjPct)}%` }}
                                />
                              </div>
                            </div>

                            <div>
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="text-[#6E6E73]">
                                  {copy.totalAbsLabel}{' '}
                                  {(stat.justifiedCount ?? 0) > 0 && (
                                    <span className="font-mono text-[10px]">
                                      ({stat.justifiedCount} {copy.justifiedCountLabel})
                                    </span>
                                  )}
                                </span>
                                <span
                                  className={`font-mono font-bold ${
                                    totalAbs >= maxTot
                                      ? 'text-[#DC220B]'
                                      : totalAbs >= maxTot - 1
                                        ? 'text-[#D97706]'
                                        : 'text-[#1D1D1F]'
                                  }`}
                                >
                                  {totalAbs} / {maxTot}
                                </span>
                              </div>
                              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E5EA]">
                                <div
                                  className={`h-full rounded-full ${
                                    totalAbs >= maxTot
                                      ? 'bg-[#DC220B]'
                                      : totalAbs >= maxTot - 1
                                        ? 'bg-[#D97706]'
                                        : 'bg-[#00752E]'
                                  }`}
                                  style={{ width: `${Math.max(4, totPct)}%` }}
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Official Student Exclusion PDF & QR Verification Dossiers */}
              {studentExclusions.length > 0 && (
                <section className="rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] p-5">
                  <div className="flex items-center gap-2">
                    <QrCode className="h-4 w-4 text-[#00752E]" />
                    <h3 className="text-sm font-bold text-[#1D1D1F] sm:text-base">
                      {copy.myExclusionsTitle}
                    </h3>
                  </div>
                  <div className="mt-3 space-y-2.5">
                    {studentExclusions.map((ex) => {
                      const nbNj = ex.nb_absences_non_justifiees ?? 0;
                      const nbJust = ex.nb_absences_justifiees ?? 0;
                      const nbTot = ex.nb_absences_totales ?? nbNj + nbJust;
                      const maxNj = ex.max_absences_non_justifiees ?? 3;
                      const maxTot = ex.max_absences_totales ?? 5;
                      return (
                        <div
                          key={ex.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7]/70 p-3.5"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-bold text-[#00752E]">
                                {ex.module_code}
                              </span>
                              <span className="truncate text-xs font-semibold text-[#1D1D1F]">
                                {ex.module_nom}
                              </span>
                              <StatusBadge
                                variant={
                                  ex.statut === 'CONFIRMEE'
                                    ? 'red'
                                    : ex.statut === 'REFUSEE' || ex.statut === 'EXONERE'
                                      ? 'green'
                                      : 'orange'
                                }
                                mono
                              >
                                {ex.statut}
                              </StatusBadge>
                            </div>
                            <p className="mt-1 font-mono text-[11px] text-[#6E6E73]">
                              {nbNj}/{maxNj} NJ · {nbTot}/{maxTot} Total
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={downloadingExclusionPdfId === ex.id}
                              onClick={() => void handleDownloadStudentExclusionPdf(ex.id)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-white px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] hover:border-[#00752E]/40 hover:text-[#00752E] disabled:opacity-60 cursor-pointer"
                            >
                              <FileDown className="h-3.5 w-3.5 text-[#00752E]" />
                              <span>{copy.downloadExclusionPdfBtn}</span>
                            </button>

                            {ex.pdf_verification_code && (
                              <Link
                                href={`/verify/${encodeURIComponent(ex.pdf_verification_code)}`}
                                className="inline-flex items-center gap-1.5 rounded-full border border-[#00752E]/25 bg-[#EAF6EE] px-3 py-1.5 font-mono text-[11px] font-semibold text-[#00752E] hover:bg-[#00752E] hover:text-white"
                              >
                                <QrCode className="h-3.5 w-3.5" />
                                <span>{ex.pdf_verification_code}</span>
                                <ExternalLink className="h-3 w-3" />
                              </Link>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              <section className="rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] p-5">
                <h3 className="text-sm font-bold text-[#1D1D1F] sm:text-base">
                  {copy.myPresencesTitle}
                </h3>
                {presences.length === 0 ? (
                  <p className="mt-3 text-xs text-[#6E6E73]">{copy.noPresences}</p>
                ) : (
                  <div className="mt-3 space-y-2">
                    {presences.map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7]/70 px-3.5 py-2.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[11px] font-bold text-[#00752E]">
                              {p.module_code}
                            </span>
                            <span className="truncate text-xs font-semibold text-[#1D1D1F]">
                              {p.module_nom}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#6E6E73]">
                            <span className="font-mono">{p.seance_date}</span>
                            <span>·</span>
                            <span className="font-mono">{p.mode_saisie}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <StatusBadge variant={presenceBadgeVariant(p.statut)}>
                            {presenceStatusLabel(p.statut, copy)}
                          </StatusBadge>
                          {p.statut === 'ABSENT' && !hasActiveJustificationForPresence(p) && (
                            <button
                              type="button"
                              onClick={() => {
                                setJustifTargetKey(`presence:${p.id}`);
                                setStudentTab('justifs');
                              }}
                              className="rounded-full border border-[#E5E5EA] bg-[#FFFFFF] px-3 py-1 text-[11px] font-semibold text-[#1D1D1F] hover:border-[#00752E]/40 hover:text-[#00752E] cursor-pointer"
                            >
                              {copy.justifyActionBtn}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* Tab 3: Submit Justification & W2 Timeline (P-03, W2) */}
          {studentTab === 'justifs' && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <section className="rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] p-5 lg:col-span-5">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EAF6EE] text-[#00752E]">
                    <FileUp className="h-4 w-4" />
                  </span>
                  <h3 className="text-sm font-bold text-[#1D1D1F]">{copy.submitJustifTitle}</h3>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#6E6E73]">
                  {copy.submitJustifDesc}
                </p>

                <form onSubmit={(e) => void handleJustifSubmit(e)} className="mt-4 space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#1D1D1F]">
                      {copy.targetAbsenceLabel}
                    </label>
                    <select
                      value={effectiveJustifTargetKey}
                      onChange={(e) => setJustifTargetKey(e.target.value)}
                      disabled={absentPresences.length === 0}
                      className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs text-[#1D1D1F] disabled:opacity-60"
                      required
                    >
                      {absentPresences.length > 0 ? (
                        <optgroup label={copy.absentLabel}>
                          {absentPresences.map((p) => (
                            <option key={p.id} value={`presence:${p.id}`}>
                              {p.module_code} · {p.module_nom} ({p.seance_date})
                            </option>
                          ))}
                        </optgroup>
                      ) : (
                        <option value="">{copy.noUnjustifiedAbsences}</option>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#1D1D1F]">
                      {copy.motifLabel}
                    </label>
                    <textarea
                      rows={3}
                      value={justifMotif}
                      onChange={(e) => setJustifMotif(e.target.value)}
                      placeholder={copy.motifPlaceholder}
                      className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs text-[#1D1D1F]"
                      required
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#1D1D1F]">
                      {copy.attachmentLabel}
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.webp"
                        onChange={(e) => setJustifFile(e.target.files?.[0] ?? null)}
                        className="block w-full min-w-0 flex-1 rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-2.5 py-1.5 text-xs text-[#1D1D1F] file:me-2 file:rounded-lg file:border-0 file:bg-[#FFFFFF] file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-[#00752E]"
                      />
                      {justifFile && (
                        <button
                          type="button"
                          onClick={() => {
                            setJustifFile(null);
                            if (fileInputRef.current) fileInputRef.current.value = '';
                          }}
                          className="rounded-lg border border-[#E5E5EA] px-2.5 py-1.5 text-[11px] font-semibold text-[#6E6E73] hover:text-[#DC220B]"
                        >
                          {copy.clearFileBtn}
                        </button>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-[#6E6E73]">{copy.attachmentHint}</p>
                  </div>

                  <button
                    type="submit"
                    disabled={justifBusy || !effectiveJustifTargetKey || !justifMotif.trim()}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#00752E] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#005C24] disabled:opacity-60 cursor-pointer"
                  >
                    {justifBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FileUp className="h-3.5 w-3.5" />
                    )}
                    <span>{copy.submitJustifBtn}</span>
                  </button>
                </form>

                {justifError && (
                  <div className="mt-3 rounded-xl border border-[#DC220B]/25 bg-[#FDECEB] p-2.5 text-xs text-[#DC220B]">
                    {justifError}
                  </div>
                )}

                {justifReceipt && (
                  <div className="mt-3 rounded-2xl border border-[#00752E]/30 bg-[#EAF6EE] p-3 text-xs text-[#00752E]">
                    <p className="font-bold">{copy.receiptTitle}</p>
                    <p className="mt-1 font-mono text-[11px]">
                      {copy.receiptRefLabel}: {justifReceipt.reference.slice(0, 8).toUpperCase()}
                    </p>
                    <p className="font-mono text-[11px]">
                      {copy.receiptTimeLabel}: {formatDateShort(justifReceipt.submittedAt, lang)}
                    </p>
                  </div>
                )}
              </section>

              <section className="rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] p-5 lg:col-span-7">
                <h3 className="text-sm font-bold text-[#1D1D1F]">{copy.myJustifsTitle}</h3>
                {justificatifs.length === 0 ? (
                  <p className="mt-3 text-xs text-[#6E6E73]">{copy.noJustifs}</p>
                ) : (
                  <div className="mt-3 space-y-3">
                    {justificatifs.map((j) => {
                      const isExpanded = Boolean(expandedJustifIds[j.id]);
                      return (
                        <div
                          key={j.id}
                          role="button"
                          tabIndex={0}
                          aria-expanded={isExpanded}
                          onClick={() => toggleJustifExpanded(j.id)}
                          onKeyDown={(e) => {
                            if (e.target !== e.currentTarget) return;
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              toggleJustifExpanded(j.id);
                            }
                          }}
                          className="rounded-2xl border border-[#E5E5EA] bg-[#FFFFFF] p-3.5 transition-colors hover:border-[#D1D1D6] cursor-pointer"
                        >
                          <div className="space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                  <span className="rounded-md bg-[#EAF6EE] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#00752E]">
                                    {j.module_code}
                                  </span>
                                  <span className="font-mono text-[11px] text-[#6E6E73]">
                                    {j.seance_date}
                                  </span>
                                </div>
                                <p className="mt-1 text-xs font-bold leading-snug text-[#1D1D1F]">
                                  {j.module_nom}
                                </p>
                              </div>

                              <div className="flex shrink-0 items-center gap-1.5">
                                <StatusBadge variant={justifBadgeVariant(j.statut)}>
                                  {justifStatusLabel(j.statut, copy)}
                                </StatusBadge>
                                <ChevronDown
                                  className={`h-4 w-4 shrink-0 text-[#6E6E73] transition-transform duration-200 ${
                                    isExpanded ? 'rotate-180' : ''
                                  }`}
                                />
                              </div>
                            </div>

                            <p className="text-xs leading-relaxed text-[#1D1D1F]">{j.motif}</p>
                            {j.commentaire_decision && (
                              <p className="text-[11px] font-medium text-[#6E6E73]">
                                {copy.decisionCommentLabel}: {j.commentaire_decision}
                              </p>
                            )}

                            {j.fichier_nom?.trim() && (
                              <div className="pt-0.5">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleDownloadSigned(j);
                                  }}
                                  disabled={downloadingId === j.id}
                                  className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1 text-[11px] font-semibold text-[#1D1D1F] transition-colors hover:border-[#00752E]/40 hover:text-[#00752E] cursor-pointer"
                                >
                                  <Download className="h-3 w-3 shrink-0" />
                                  <span className="truncate">{j.fichier_nom}</span>
                                </button>
                              </div>
                            )}
                          </div>

                          {isExpanded && (
                            <JustificationTimeline
                              steps={j.timeline}
                              title={copy.timelineTitle}
                              lang={lang}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* CHEF DEPT VIEW (N1_CHEF_DEPT)                                       */}
      {/* =================================================================== */}
      {roleKind === 'CHEF' && (
        <div className="space-y-5">
          {/* Segmented Control */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-1">
              {(
                [
                  { id: 'absences', label: copy.chefTabAbsences },
                  { id: 'justifs', label: copy.chefTabJustifs },
                  { id: 'thresholds', label: copy.chefTabThresholds },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setChefTab(tab.id)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                    chefTab === tab.id
                      ? 'bg-[#FFFFFF] text-[#1D1D1F] shadow-xs'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void loadAllData(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3.5 py-1.5 text-xs font-semibold text-[#1D1D1F] cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{copy.refreshBtn}</span>
            </button>
          </div>

          {chefFeedback && (
            <div
              className={`rounded-2xl border p-3.5 text-xs font-semibold ${
                chefFeedback.type === 'success'
                  ? 'border-[#00752E]/30 bg-[#EAF6EE] text-[#00752E]'
                  : 'border-[#DC220B]/30 bg-[#FDECEB] text-[#DC220B]'
              }`}
            >
              {chefFeedback.message}
            </div>
          )}

          {chefTab === 'absences' && (
            <section className="rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#1D1D1F] sm:text-base">
                    {copy.chefAbsencesTitle}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#6E6E73]">
                    {copy.chefAbsencesSubtitle}
                  </p>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#8E8E93]" />
                  <input
                    type="text"
                    value={chefAbsencesSearch}
                    onChange={(e) => setChefAbsencesSearch(e.target.value)}
                    placeholder={copy.searchPlaceholder}
                    className="w-full rounded-full border border-[#E5E5EA] bg-[#F5F5F7] py-1.5 pr-3 pl-8 text-xs text-[#1D1D1F] focus:border-[#00752E] focus:bg-[#FFFFFF] focus:outline-none"
                  />
                </div>
              </div>

              <div className="mt-4 space-y-2.5">
                {(() => {
                  const q = chefAbsencesSearch.trim().toLowerCase();
                  const absentList = presences.filter((p) => {
                    if (p.statut !== 'ABSENT') return false;
                    if (!q) return true;
                    return (
                      (p.etudiant_nom ?? '').toLowerCase().includes(q) ||
                      (p.etudiant_matricule ?? '').toLowerCase().includes(q) ||
                      (p.module_code ?? '').toLowerCase().includes(q) ||
                      (p.module_nom ?? '').toLowerCase().includes(q) ||
                      (p.groupe_code ?? '').toLowerCase().includes(q)
                    );
                  });

                  if (absentList.length === 0) {
                    return (
                      <div className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] px-4 py-8 text-center text-xs text-[#6E6E73]">
                        {copy.chefNoAbsences}
                      </div>
                    );
                  }

                  return absentList.slice(0, 60).map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] px-4 py-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-[#1D1D1F]">
                            {item.etudiant_nom || item.etudiant_id}
                          </span>
                          {item.etudiant_matricule && (
                            <span className="font-mono text-[11px] text-[#6E6E73]">
                              {item.etudiant_matricule}
                            </span>
                          )}
                          {item.module_code && (
                            <span className="rounded-md bg-[#EAF6EE] px-2 py-0.5 font-mono text-[10px] font-bold text-[#00752E]">
                              {item.module_code}
                            </span>
                          )}
                          {item.seance_type && (
                            <span className="rounded-md bg-[#F0F0F5] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#1D1D1F]">
                              {item.seance_type}
                            </span>
                          )}
                          {item.groupe_code && (
                            <span className="rounded-md bg-[#F0F0F5] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#6E6E73]">
                              {item.groupe_code}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#6E6E73]">
                          {item.module_nom && <span>{item.module_nom}</span>}
                          {item.seance_date && (
                            <span className="font-mono">{item.seance_date}</span>
                          )}
                          {item.creneau_horaire && (
                            <span className="font-mono">({item.creneau_horaire})</span>
                          )}
                          {item.salle_code && (
                            <span className="font-mono">{item.salle_code}</span>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span className="rounded-full bg-[#FDECEB] px-2.5 py-1 text-[11px] font-bold text-[#DC220B]">
                          {copy.absentLabel}
                        </span>
                      </div>
                    </div>
                  ));
                })()}
              </div>
            </section>
          )}

          {chefTab === 'justifs' && (
            <section className="rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#1D1D1F] sm:text-base">
                    {copy.chefQueueTitle}
                  </h3>
                  <p className="mt-1 text-xs text-[#6E6E73]">{copy.chefQueueDesc}</p>
                </div>

                <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] p-1">
                  {(
                    [
                      { id: 'ALL', label: copy.filterAll },
                      { id: 'EN_ATTENTE', label: copy.filterPending },
                      { id: 'ACCEPTE', label: copy.filterAccepted },
                      { id: 'REFUSE', label: copy.filterRefused },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setJustifFilter(tab.id)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                        justifFilter === tab.id
                          ? 'bg-[#FFFFFF] text-[#1D1D1F] shadow-2xs'
                          : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                      }`}
                    >
                      {tab.label}{' '}
                      <span className="font-mono opacity-75">({justifCounts[tab.id]})</span>
                    </button>
                  ))}
                </div>
              </div>

              {filteredChefJustifs.length === 0 ? (
                <div className="mt-4 rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-6 text-center text-xs text-[#6E6E73]">
                  {copy.noJustifs}
                </div>
              ) : (
                <div className="mt-4 space-y-4">
                  {filteredChefJustifs.map((j) => {
                    const isPending = j.statut === 'EN_ATTENTE';
                    const isBusy = decisionBusyId === j.id;
                    const isExpanded = Boolean(expandedJustifIds[j.id]);

                    return (
                      <div
                        key={j.id}
                        role="button"
                        tabIndex={0}
                        aria-expanded={isExpanded}
                        onClick={() => toggleJustifExpanded(j.id)}
                        onKeyDown={(e) => {
                          if (e.target !== e.currentTarget) return;
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            toggleJustifExpanded(j.id);
                          }
                        }}
                        className="rounded-2xl border border-[#E5E5EA] bg-[#FFFFFF] p-4 transition-colors hover:border-[#D1D1D6] cursor-pointer"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <span className="text-sm font-bold text-[#1D1D1F]">
                                  {j.etudiant_nom}
                                </span>
                                <span className="rounded-md bg-[#EAF6EE] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#00752E]">
                                  {j.module_code}
                                </span>
                                <span className="font-mono text-[11px] text-[#6E6E73]">
                                  {j.seance_date}
                                </span>
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-1.5">
                              <StatusBadge variant={justifBadgeVariant(j.statut)}>
                                {justifStatusLabel(j.statut, copy)}
                              </StatusBadge>
                              <ChevronDown
                                className={`h-4 w-4 shrink-0 text-[#6E6E73] transition-transform duration-200 ${
                                  isExpanded ? 'rotate-180' : ''
                                }`}
                              />
                            </div>
                          </div>

                          <p className="text-xs leading-relaxed text-[#1D1D1F]">{j.motif}</p>
                          {j.commentaire_decision && (
                            <p className="text-[11px] font-medium text-[#6E6E73]">
                              {copy.decisionCommentLabel}: {j.commentaire_decision}
                            </p>
                          )}

                          {j.fichier_nom?.trim() && (
                            <div className="pt-0.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleDownloadSigned(j);
                                }}
                                disabled={downloadingId === j.id}
                                className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1 text-[11px] font-semibold text-[#1D1D1F] transition-colors hover:border-[#00752E]/40 hover:text-[#00752E] cursor-pointer"
                              >
                                <Download className="h-3 w-3 shrink-0" />
                                <span className="truncate">
                                  {downloadingId === j.id
                                    ? copy.downloadingBtn
                                    : copy.downloadSignedBtn}
                                </span>
                              </button>
                            </div>
                          )}
                        </div>

                        {isExpanded && (
                          <JustificationTimeline
                            steps={j.timeline}
                            title={copy.timelineTitle}
                            lang={lang}
                          />
                        )}

                        {isPending && (
                          <div
                            className="mt-3 flex flex-col gap-2.5 border-t border-[#F0F0F5] pt-3 sm:flex-row sm:items-end"
                            onClick={(e) => e.stopPropagation()}
                            onKeyDown={(e) => e.stopPropagation()}
                          >
                            <div className="min-w-0 flex-1">
                              <label className="mb-1 block text-[11px] font-semibold text-[#6E6E73]">
                                {copy.decisionNoteLabel}
                              </label>
                              <input
                                type="text"
                                value={decisionNotes[j.id] ?? ''}
                                onChange={(e) =>
                                  setDecisionNotes((prev) => ({
                                    ...prev,
                                    [j.id]: e.target.value,
                                  }))
                                }
                                placeholder={copy.decisionNotePlaceholder}
                                className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs text-[#1D1D1F]"
                              />
                            </div>

                            <div className="flex shrink-0 gap-2">
                              <button
                                type="button"
                                onClick={() => void handleChefDecision(j.id, 'ACCEPTE')}
                                disabled={isBusy}
                                className="inline-flex items-center gap-1.5 rounded-full bg-[#00752E] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005C24] disabled:opacity-60 cursor-pointer"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>{copy.acceptBtn}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleChefDecision(j.id, 'REFUSE')}
                                disabled={isBusy}
                                className="inline-flex items-center gap-1.5 rounded-full border border-[#DC220B]/30 bg-[#FDECEB] px-4 py-2 text-xs font-semibold text-[#DC220B] hover:bg-[#DC220B] hover:text-white disabled:opacity-60 cursor-pointer"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                <span>{copy.rejectBtn}</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {chefTab === 'thresholds' && summaryData && (
            <div className="space-y-5">
              {/* University Rule Summary Card (3 Unjustified / 5 Total) */}
              <section className="rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] p-5">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#00752E]" />
                  <h3 className="text-sm font-bold text-[#1D1D1F]">{copy.thresholdConfigTitle}</h3>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#6E6E73]">
                  {copy.thresholdConfigDesc}
                </p>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex items-center justify-between rounded-2xl border border-[#DC220B]/20 bg-[#FDECEB]/45 px-4 py-3">
                    <span className="text-xs font-semibold text-[#1D1D1F]">
                      {copy.unjustifiedShortLabel}
                    </span>
                    <span className="font-mono text-sm font-bold text-[#DC220B]">3 max</span>
                  </div>
                  <div className="flex items-center justify-between rounded-2xl border border-[#D97706]/25 bg-[#FEF3C7]/45 px-4 py-3">
                    <span className="text-xs font-semibold text-[#1D1D1F]">
                      {copy.totalAbsLabel}
                    </span>
                    <span className="font-mono text-sm font-bold text-[#92400E]">5 max</span>
                  </div>
                </div>
              </section>

              {/* Jury Export (P-06) + PROGRES Sync (P-08) */}
              <JuryExportCard
                summaryData={summaryData}
                exportGroupId={exportGroupId}
                onGroupChange={setExportGroupId}
                exportModuleId={exportModuleId}
                onModuleChange={setExportModuleId}
                exportBusy={exportBusy}
                onExport={handleExportReport}
                syncBusy={syncBusy}
                onSyncProgres={handleSyncProgres}
                syncResultMsg={syncResultMsg}
                canSyncProgres
                copy={copy}
              />

              {/* Flagged Students Exceeding Threshold */}
              <FlaggedStudentsCard studentStats={summaryData.studentStats} copy={copy} />
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* GOVERNANCE READ-ONLY VIEW (N2_DOYEN / N3_RECTORAT)                  */}
      {/* =================================================================== */}
      {roleKind === 'GOVERNANCE' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] p-5">
            <div>
              <h2 className="text-base font-bold text-[#1D1D1F]">{copy.govTitle}</h2>
              <p className="mt-0.5 text-xs text-[#6E6E73]">{copy.govSubtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => void loadAllData(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3.5 py-1.5 text-xs font-semibold text-[#1D1D1F] cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{copy.refreshBtn}</span>
            </button>
          </div>

          {summaryData && (
            <>
              <JuryExportCard
                summaryData={summaryData}
                exportGroupId={exportGroupId}
                onGroupChange={setExportGroupId}
                exportModuleId={exportModuleId}
                onModuleChange={setExportModuleId}
                exportBusy={exportBusy}
                onExport={handleExportReport}
                syncBusy={syncBusy}
                onSyncProgres={handleSyncProgres}
                syncResultMsg={syncResultMsg}
                canSyncProgres={
                  userRole === 'N2_DOYEN' ||
                  (userRole === 'R2_ADJOINT' &&
                    delegatedPermissions.includes('VIEW_ATTENDANCE_PROGRES'))
                }
                copy={copy}
              />
              <FlaggedStudentsCard studentStats={summaryData.studentStats} copy={copy} />
            </>
          )}

          <PresencesListCard presences={presences} copy={copy} lang={lang} />
        </div>
      )}
    </div>
  );
}

function RosterSection({
  roster,
  rosterLoading,
  filteredStudents,
  rosterSearch,
  onSearchChange,
  rosterFilter,
  onFilterChange,
  rowBusyId,
  onStatusChange,
  copy,
}: {
  roster: RosterResponse | null;
  rosterLoading: boolean;
  filteredStudents: RosterStudentItem[];
  rosterSearch: string;
  onSearchChange: (val: string) => void;
  rosterFilter: RosterFilter;
  onFilterChange: (val: RosterFilter) => void;
  rowBusyId: string | null;
  onStatusChange: (etudiantId: string, statut: 'PRESENT' | 'ABSENT' | 'PENDING') => void;
  copy: LocalizedCopy;
}) {
  return (
    <section className="rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#1D1D1F] sm:text-base">{copy.rosterTitle}</h3>
          <p className="mt-0.5 text-xs text-[#6E6E73]">{copy.rosterSubtitle}</p>
        </div>

        {roster && (
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
            <span className="rounded-full bg-[#EAF6EE] px-2.5 py-1 font-bold text-[#00752E]">
              {roster.summary.present} {copy.presentLabel}
            </span>
            <span className="rounded-full bg-[#FDECEB] px-2.5 py-1 font-bold text-[#DC220B]">
              {roster.summary.absent} {copy.absentLabel}
            </span>
            <span className="rounded-full bg-[#F5F5F7] px-2.5 py-1 font-semibold text-[#6E6E73]">
              {roster.summary.pending} {copy.pendingLabel}
            </span>
          </div>
        )}
      </div>

      {/* Search + Filter */}
      <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 start-3 h-3.5 w-3.5 -translate-y-1/2 text-[#6E6E73]" />
          <input
            type="text"
            value={rosterSearch}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={copy.searchPlaceholder}
            className="w-full rounded-full border border-[#E5E5EA] bg-[#F5F5F7] py-1.5 ps-8 pe-3 text-xs text-[#1D1D1F] focus:border-[#00752E] focus:bg-[#FFFFFF] focus:outline-none"
          />
        </div>

        <div className="inline-flex rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] p-0.5">
          {(
            [
              { id: 'ALL', label: copy.filterAll },
              { id: 'PENDING', label: copy.filterPendingOnly },
              { id: 'PRESENT', label: copy.presentLabel },
              { id: 'ABSENT', label: copy.absentLabel },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onFilterChange(f.id)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                rosterFilter === f.id
                  ? 'bg-[#FFFFFF] text-[#1D1D1F] shadow-2xs'
                  : 'text-[#6E6E73] hover:text-[#1D1D1F]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Clean Multi-Column Apple Roster */}
      <div className="mt-4 overflow-hidden rounded-2xl border border-[#E5E5EA]">
        {/* Desktop Column Headers */}
        <div className="hidden md:grid md:grid-cols-12 md:items-center md:gap-3 border-b border-[#E5E5EA] bg-[#F5F5F7] px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-[#6E6E73]">
          <div className="col-span-4">{copy.rosterTitle}</div>
          <div className="col-span-1 flex items-center justify-center gap-1">
            <UserCheck className="h-3.5 w-3.5 text-[#00752E]" />
            <span>{copy.presencesShort}</span>
          </div>
          <div className="col-span-2 flex items-center justify-center gap-1.5">
            <UserX className="h-3.5 w-3.5 text-[#DC220B]" />
            <span>{copy.absencesShort}</span>
          </div>
          <div className="col-span-2 flex items-center justify-center gap-1.5">
            <FileCheck2 className="h-3.5 w-3.5 text-[#6E6E73]" />
            <span>{copy.totalAbsShort}</span>
          </div>
          <div className="col-span-3 text-end">{copy.attendanceMetricsLabel}</div>
        </div>

        {rosterLoading && !roster ? (
          <div className="flex items-center justify-center py-10 text-xs text-[#6E6E73]">
            <Loader2 className="me-2 h-4 w-4 animate-spin text-[#00752E]" />
            <span>{copy.loadingLabel}</span>
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="py-8 text-center text-xs text-[#6E6E73]">{copy.noPresences}</div>
        ) : (
          <div className="divide-y divide-[#E5E5EA]">
            {filteredStudents.map((st) => {
              const isPresent = st.statut === 'PRESENT';
              const isAbsent = st.statut === 'ABSENT';
              const isJustified = st.statut === 'JUSTIFIE';
              const isBusy = rowBusyId === st.etudiant_id;
              const presCount = st.moduleStats.presentCount ?? 0;
              const absCount = st.moduleStats.absentCount;
              const justCount = st.moduleStats.justifiedCount ?? 0;
              const totalAbs = st.moduleStats.totalAbsencesCount ?? absCount + justCount;
              const maxUnj = st.moduleStats.maxUnjustified ?? 3;
              const maxTot = st.moduleStats.maxTotalAbsences ?? 5;
              const nearLimit =
                !st.moduleStats.thresholdExceeded &&
                (absCount >= maxUnj - 1 || totalAbs >= maxTot - 1);

              const limitBadgeClass = st.moduleStats.thresholdExceeded
                ? 'border-[#DC220B]/25 bg-[#FDECEB] text-[#DC220B]'
                : nearLimit
                  ? 'border-[#D97706]/25 bg-[#FEF3C7] text-[#92400E]'
                  : 'border-[#00752E]/20 bg-[#EAF6EE] text-[#00752E]';

              return (
                <div
                  key={st.etudiant_id}
                  className={`grid grid-cols-1 gap-3 px-4 py-3 transition-colors md:grid-cols-12 md:items-center ${
                    isPresent ? 'bg-[#F5F5F7]/75 opacity-75' : 'bg-[#FFFFFF]'
                  }`}
                >
                  {/* Column 1: Student Identity */}
                  <div className="flex min-w-0 items-center gap-3 md:col-span-4">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold ${
                        isPresent
                          ? 'bg-[#EAF6EE] text-[#00752E]'
                          : isAbsent
                            ? 'bg-[#FDECEB] text-[#DC220B]'
                            : 'bg-[#F5F5F7] text-[#6E6E73]'
                      }`}
                    >
                      {getInitials(st.nom_complet)}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-xs font-bold text-[#1D1D1F] sm:text-sm">
                          {st.nom_complet}
                        </span>
                        {st.groupe_code && (
                          <span className="rounded-md bg-[#F5F5F7] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#6E6E73]">
                            {st.groupe_code}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-[#6E6E73]">
                        {st.matricule}
                      </div>
                    </div>
                  </div>

                  {/* Mobile 3-Column Metrics Wrapper / Desktop Individual Columns */}
                  <div className="grid grid-cols-3 gap-2 md:contents">
                    {/* Column 2: Presences */}
                    <div className="flex items-center justify-center rounded-xl border border-[#E5E5EA]/70 bg-[#FBFBFD] px-2.5 py-1.5 md:col-span-1 md:border-0 md:bg-transparent md:p-0">
                      <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[#00752E]">
                        <UserCheck className="h-3.5 w-3.5 shrink-0" />
                        <span>{presCount}</span>
                      </span>
                    </div>

                    {/* Column 3: Unjustified Absences (/3) */}
                    <div className="flex items-center justify-center rounded-xl border border-[#E5E5EA]/70 bg-[#FBFBFD] px-2.5 py-1.5 md:col-span-2 md:border-0 md:bg-transparent md:p-0">
                      <span
                        className={`inline-flex items-center gap-1.5 font-mono text-xs font-bold ${
                          absCount >= maxUnj
                            ? 'text-[#DC220B]'
                            : absCount > 0
                              ? 'text-[#D97706]'
                              : 'text-[#6E6E73]'
                        }`}
                      >
                        <UserX className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {absCount}/{maxUnj}
                        </span>
                      </span>
                    </div>

                    {/* Column 4: Total Absences (/5) */}
                    <div className="flex items-center justify-center md:col-span-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold ${limitBadgeClass}`}
                      >
                        {st.moduleStats.thresholdExceeded ? (
                          <AlertTriangle className="h-3 w-3 shrink-0" />
                        ) : (
                          <FileCheck2 className="h-3 w-3 shrink-0" />
                        )}
                        <span>
                          {totalAbs}/{maxTot}
                        </span>
                      </span>
                    </div>
                  </div>

                  {/* Column 5: Action Buttons */}
                  <div className="flex flex-wrap items-center justify-end gap-2 md:col-span-3">
                    {isPresent ? (
                      <>
                        <StatusBadge variant="green">{copy.presentLabel}</StatusBadge>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void onStatusChange(st.etudiant_id, 'PENDING')}
                          className="inline-flex items-center gap-1 rounded-full border border-[#E5E5EA] bg-[#FFFFFF] px-3 py-1.5 text-[11px] font-semibold text-[#6E6E73] transition-colors hover:border-[#DC220B]/40 hover:text-[#DC220B] disabled:opacity-50 cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>{copy.withdrawBtn}</span>
                        </button>
                      </>
                    ) : isJustified ? (
                      <StatusBadge variant="orange">{copy.justifiedLabel}</StatusBadge>
                    ) : (
                      <>
                        {isAbsent && (
                          <StatusBadge variant="red">{copy.absentLabel}</StatusBadge>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void onStatusChange(st.etudiant_id, 'PRESENT')}
                          className="inline-flex items-center gap-1 rounded-full bg-[#00752E] px-3.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#005C24] disabled:opacity-50 cursor-pointer"
                        >
                          <Check className="h-3 w-3" />
                          <span>{copy.markPresentBtn}</span>
                        </button>
                        {!isAbsent && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void onStatusChange(st.etudiant_id, 'ABSENT')}
                            className="inline-flex items-center gap-1 rounded-full border border-[#DC220B]/25 bg-[#FDECEB] px-3.5 py-1.5 text-[11px] font-semibold text-[#DC220B] transition-colors hover:bg-[#DC220B] hover:text-white disabled:opacity-50 cursor-pointer"
                          >
                            <XCircle className="h-3 w-3" />
                            <span>{copy.markAbsentBtn}</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

function JuryExportCard({
  summaryData,
  exportGroupId,
  onGroupChange,
  exportModuleId,
  onModuleChange,
  exportBusy,
  onExport,
  syncBusy,
  onSyncProgres,
  syncResultMsg,
  canSyncProgres,
  copy,
}: {
  summaryData: SummaryResponse;
  exportGroupId: string;
  onGroupChange: (id: string) => void;
  exportModuleId: string;
  onModuleChange: (id: string) => void;
  exportBusy: boolean;
  onExport: (format: 'pdf' | 'csv') => void;
  syncBusy: boolean;
  onSyncProgres: () => void;
  syncResultMsg: string | null;
  canSyncProgres: boolean;
  copy: LocalizedCopy;
}) {
  return (
    <section className="rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] p-5">
      <h3 className="text-sm font-bold text-[#1D1D1F]">{copy.juryExportTitle}</h3>
      <p className="mt-1 text-xs text-[#6E6E73]">{copy.juryExportDesc}</p>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#6E6E73]">
            {copy.groupLabel}
          </label>
          <select
            value={exportGroupId}
            onChange={(e) => onGroupChange(e.target.value)}
            className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs text-[#1D1D1F]"
          >
            {summaryData.groupes.map((g) => (
              <option key={g.id} value={g.id}>
                {g.code} — {g.nom}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#6E6E73]">
            {copy.moduleLabel}
          </label>
          <select
            value={exportModuleId}
            onChange={(e) => onModuleChange(e.target.value)}
            className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs text-[#1D1D1F]"
          >
            <option value="">{copy.allModulesOption}</option>
            {summaryData.modules.map((m) => (
              <option key={m.id} value={m.id}>
                {m.code} — {m.nom}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void onExport('pdf')}
          disabled={exportBusy}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#1D1D1F] px-4 py-2 text-xs font-semibold text-white hover:bg-black/85 disabled:opacity-60 cursor-pointer"
        >
          <FileText className="h-3.5 w-3.5" />
          <span>{copy.exportPdfBtn}</span>
        </button>

        <button
          type="button"
          onClick={() => void onExport('csv')}
          disabled={exportBusy}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-4 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#E5E5EA]/70 disabled:opacity-60 cursor-pointer"
        >
          <FileSpreadsheet className="h-3.5 w-3.5 text-[#00752E]" />
          <span>{copy.exportCsvBtn}</span>
        </button>

        {canSyncProgres && (
          <button
            type="button"
            onClick={() => void onSyncProgres()}
            disabled={syncBusy}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#00752E]/30 bg-[#EAF6EE] px-4 py-2 text-xs font-semibold text-[#00752E] hover:bg-[#00752E] hover:text-white disabled:opacity-60 cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{copy.syncProgresBtn}</span>
          </button>
        )}
      </div>

      {syncResultMsg && (
        <p className="mt-3 rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 font-mono text-[11px] text-[#1D1D1F]">
          {syncResultMsg}
        </p>
      )}
    </section>
  );
}

function FlaggedStudentsCard({
  studentStats,
  copy,
}: {
  studentStats: SummaryStudentAlert[];
  copy: LocalizedCopy;
}) {
  // Department threshold alerts (seuilDepasse: countedAbsencesCount >= seuilDepartement, cleared immediately when justificatif accepted)
  const deptAlerts = studentStats.filter((s) => Boolean(s.seuilDepasse));
  const preavisList = studentStats.filter((s) => Boolean(s.preavisReached) && !s.seuilDepasse);
  const flagged = deptAlerts.length > 0 ? deptAlerts : studentStats.filter((s) => s.thresholdExceeded && s.absencesComptees !== false);
  return (
    <section className="rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-[#1D1D1F]">{copy.flaggedTitle}</h3>
        <div className="flex items-center gap-1.5">
          {preavisList.length > 0 && (
            <StatusBadge variant="orange" mono>
              Préavis : {preavisList.length}
            </StatusBadge>
          )}
          <StatusBadge variant={deptAlerts.length > 0 ? 'red' : 'green'} mono>
            {deptAlerts.length}
          </StatusBadge>
        </div>
      </div>

      {deptAlerts.length === 0 && flagged.length === 0 ? (
        <p className="mt-1 text-xs text-[#6E6E73]">{copy.flaggedEmpty}</p>
      ) : (
        <div className="mt-1 grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {deptAlerts.map((st) => (
            <div
              key={`${st.etudiant_id}-${st.module_id}`}
              className="flex items-center justify-between gap-2 rounded-2xl border border-[#DC220B]/25 bg-[#FDECEB]/45 px-3.5 py-2.5"
            >
              <div className="min-w-0">
                <div className="truncate text-xs font-bold text-[#1D1D1F]">
                  {st.etudiant_nom}{' '}
                  {st.groupe_code && (
                    <span className="font-mono text-[10px] text-[#6E6E73]">
                      ({st.groupe_code})
                    </span>
                  )}
                </div>
                <div className="font-mono text-[11px] text-[#6E6E73]">
                  {st.module_code} · {st.justifiedCount ?? 0} {copy.justifiedCountLabel}
                </div>
              </div>
              <StatusBadge variant="red" mono>
                {st.countedAbsencesCount ?? st.absentCount}/{st.seuilDepartement ?? 5}
              </StatusBadge>
            </div>
          ))}
        </div>
      )}

      {preavisList.length > 0 && (
        <div className="flex flex-wrap gap-2 border-t border-[#F0F0F5] pt-2.5">
          {preavisList.map((st) => (
            <span
              key={`preavis-${st.etudiant_id}-${st.module_id}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#D97706]/30 bg-[#FFFBEB] px-3 py-1 text-[11px] font-medium text-[#92400E]"
            >
              <span>Préavis : {st.etudiant_nom} ({st.module_code})</span>
              <span className="font-mono font-bold">
                {st.countedAbsencesCount ?? st.absentCount}/{st.seuilDepartement ?? 5}
              </span>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

function PresencesListCard({
  presences,
  copy,
  lang,
}: {
  presences: PresenceItem[];
  copy: LocalizedCopy;
  lang: Lang;
}) {
  return (
    <section className="rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] p-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-[#1D1D1F]">{copy.recordsTitle}</h3>
        <span className="rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#6E6E73]">
          {presences.length}
        </span>
      </div>

      {presences.length === 0 ? (
        <p className="mt-3 text-xs text-[#6E6E73]">{copy.noPresences}</p>
      ) : (
        <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {presences.slice(0, 30).map((p) => (
            <div
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7]/70 px-3.5 py-2.5"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate text-xs font-bold text-[#1D1D1F]">
                    {p.etudiant_nom}
                  </span>
                  <span className="font-mono text-[11px] text-[#6E6E73]">
                    ({p.etudiant_matricule})
                  </span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#6E6E73]">
                  <span className="font-mono font-semibold text-[#00752E]">{p.module_code}</span>
                  <span>·</span>
                  <span className="font-mono">{p.seance_date || formatDateShort(p.horodatage, lang)}</span>
                </div>
              </div>
              <StatusBadge variant={presenceBadgeVariant(p.statut)}>
                {presenceStatusLabel(p.statut, copy)}
              </StatusBadge>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
