'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import {
  AlertTriangle,
  BellRing,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  Download,
  FileText,
  FileUp,
  Info,
  Loader2,
  Lock,
  Play,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Square,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { ApiError, apiDownloadBlob, apiRequest } from '@/lib/api';
import { StatusBadge, type StatusVariant } from '@/components/ui/StatusBadge';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { Lang } from '@/i18n/dictionaries';
import { QrCameraScanner, type QrScanPayload } from './QrCameraScanner';

export interface M2AttendancePanelProps {
  userRole: string;
  userId: string;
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
}

interface EtudiantMeta {
  id: string;
  nom_complet: string;
  matricule: string | null;
  email?: string;
  groupe_ids?: string[];
}

interface GroupeMeta {
  id: string;
  code: string;
  section_id: string | null;
}

interface EdtMetaResponse {
  groupes?: GroupeMeta[];
  modules?: Array<Record<string, unknown>>;
  enseignants?: Array<Record<string, unknown>>;
  etudiants?: EtudiantMeta[];
}

interface QrTokenPayload {
  token: string;
  step: number;
  windowSeconds: number;
  graceSeconds: number;
  expiresInSeconds: number;
  validUntil: string;
  seanceId: string;
  qrDataUrl: string;
}

interface QrSessionResponse {
  session: Record<string, unknown>;
  qr: QrTokenPayload;
}

interface PresenceItem {
  id: string;
  seance_id: string;
  etudiant_id: string;
  statut: 'PRESENT' | 'ABSENT' | 'JUSTIFIE' | string;
  mode_saisie: string;
  horodatage: string;
  seance_date: string;
  module_code: string;
  module_nom: string;
  etudiant_nom: string;
  etudiant_matricule: string;
}

interface ModuleStatsItem {
  module_id: string;
  module_code: string;
  module_nom: string;
  totalSeances: number;
  absentCount: number;
  ratePct: number;
  thresholdPct: number;
  thresholdExceeded: boolean;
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

interface AbsenceStatsSummary {
  totalSeances?: number;
  absentCount?: number;
  ratePct?: number;
  thresholdPct?: number;
  thresholdExceeded?: boolean;
  module_code?: string;
}

type RoleKind = 'TEACHER' | 'STUDENT' | 'CHEF' | 'ADMIN';
type JustifFilter = 'ALL' | 'EN_ATTENTE' | 'ACCEPTE' | 'REFUSE';

interface LocalizedCopy {
  headerTitle: string;
  headerSubtitle: string;
  refreshBtn: string;
  loadingLabel: string;
  urgentBadge: string;
  alertCountSuffix: string;
  markReadBtn: string;
  otherNotificationsTitle: string;
  teacherQrTitle: string;
  teacherQrDesc: string;
  selectSeanceLabel: string;
  noTeacherSeances: string;
  startQrBtn: string;
  stopQrBtn: string;
  qrActiveBadge: string;
  qrIdleBadge: string;
  qrCountdownLabel: string;
  qrGraceHint: string;
  qrWaitingText: string;
  seanceIdLabel: string;
  tokenLabel: string;
  copyBtn: string;
  copiedBtn: string;
  manualTitle: string;
  manualDesc: string;
  studentLabel: string;
  selectStudentPlaceholder: string;
  noEligibleStudents: string;
  statusLabel: string;
  presentLabel: string;
  absentLabel: string;
  justifiedLabel: string;
  saveManualBtn: string;
  manualSavedMsg: string;
  absenceStatsLabel: string;
  studentCheckinTitle: string;
  studentCheckinDesc: string;
  directScanTitle: string;
  quickPickSeance: string;
  optionalPlaceholder: string;
  pasteSeancePlaceholder: string;
  pasteTokenPlaceholder: string;
  validateScanBtn: string;
  scanSuccessTitle: string;
  scanForbiddenTitle: string;
  scanErrorTitle: string;
  statsTitle: string;
  statsEmpty: string;
  absencesFraction: string;
  thresholdLabel: string;
  thresholdExceededBadge: string;
  thresholdOkBadge: string;
  myPresencesTitle: string;
  noPresences: string;
  justifyActionBtn: string;
  submitJustifTitle: string;
  submitJustifDesc: string;
  targetAbsenceLabel: string;
  noAbsenceTitle: string;
  noAbsenceHint: string;
  absenceSourceHint: string;
  recordedByLabel: string;
  motifLabel: string;
  motifPlaceholder: string;
  attachmentLabel: string;
  attachmentHint: string;
  clearFileBtn: string;
  submitJustifBtn: string;
  justifSubmittedMsg: string;
  myJustifsTitle: string;
  noJustifs: string;
  chefQueueTitle: string;
  chefQueueDesc: string;
  filterAll: string;
  filterPending: string;
  filterAccepted: string;
  filterRefused: string;
  downloadSignedBtn: string;
  downloadingBtn: string;
  signedHint: string;
  decisionNoteLabel: string;
  decisionNotePlaceholder: string;
  acceptBtn: string;
  rejectBtn: string;
  decisionSavedMsg: string;
  decisionCommentLabel: string;
  statusPending: string;
  statusAccepted: string;
  statusRejected: string;
  timelineTitle: string;
  recordsTitle: string;
  modeLabel: string;
  dateLabel: string;
  errorPrefix: string;
}

const COPY: Record<Lang, LocalizedCopy> = {
  ar: {
    headerTitle: 'نظام الحضور بالرمز السريع والمبررات',
    headerSubtitle: 'إدارة الجلسات المتجددة (20 ثانية)، المسح عبر الهاتف، مبررات الغياب وتنبيهات العتبة.',
    refreshBtn: 'تحديث',
    loadingLabel: 'جاري تحميل بيانات الحضور...',
    urgentBadge: 'تنبيه عتبة حرج',
    alertCountSuffix: 'إشعارات غير مقروءة',
    markReadBtn: 'تمت القراءة',
    otherNotificationsTitle: 'إشعارات أخرى',
    teacherQrTitle: 'توليد رمز QR ديناميكي للحصة',
    teacherQrDesc: 'يتجدد الرمز تلقائياً كل 20 ثانية مع نافذة سماح لتأمين تسجيل الحضور داخل القاعة.',
    selectSeanceLabel: 'اختر الحصة المسندة إليك',
    noTeacherSeances: 'لا توجد حصص مسندة لهذا الأستاذ حالياً.',
    startQrBtn: 'بدء رمز QR',
    stopQrBtn: 'إيقاف QR',
    qrActiveBadge: 'نشط · يتجدد كل 20 ثانية',
    qrIdleBadge: 'متوقف',
    qrCountdownLabel: 'المدة المتبقية',
    qrGraceHint: 'فترة السماح',
    qrWaitingText: 'اضغط على «بدء رمز QR» لعرض الرمز الديناميكي للطلبة.',
    seanceIdLabel: 'معرّف الحصة (seanceId)',
    tokenLabel: 'الرمز الحالي (token)',
    copyBtn: 'نسخ',
    copiedBtn: 'تم النسخ',
    manualTitle: 'التسجيل اليدوي للحضور',
    manualDesc: 'تحديث حالة الطالب يدوياً وإعادة احتساب نسبة الغياب في المقياس فوراً.',
    studentLabel: 'الطالب',
    selectStudentPlaceholder: 'اختر طالباً...',
    noEligibleStudents: 'لا يوجد طلبة في فوج أو شعبة هذه الحصة',
    statusLabel: 'الحالة',
    presentLabel: 'حاضر',
    absentLabel: 'غائب',
    justifiedLabel: 'غياب مبرر',
    saveManualBtn: 'حفظ الحضور اليدوي',
    manualSavedMsg: 'تم تسجيل الحضور وتحديث إحصائيات الغياب.',
    absenceStatsLabel: 'إحصائيات المقياس المحدّثة',
    studentCheckinTitle: 'تسجيل الحضور بالمسح الضوئي',
    studentCheckinDesc: 'امسح رمز QR بكاميرا الهاتف أو أدخل معرّف الحصة والرمز مباشرة.',
    directScanTitle: 'التحقق المباشر بالرمز',
    quickPickSeance: 'اختيار سريع للحصة',
    optionalPlaceholder: 'اختر حصة (أو ألصق المعرّف أدناه)...',
    pasteSeancePlaceholder: 'ألصق seanceId هنا',
    pasteTokenPlaceholder: 'ألصق token هنا',
    validateScanBtn: 'تأكيد الحضور',
    scanSuccessTitle: 'تم تسجيل حضورك بنجاح (PRESENT)',
    scanForbiddenTitle: '403 محظور — رفض تسجيل الحضور',
    scanErrorTitle: 'تعذّر التحقق من الرمز',
    statsTitle: 'معدل الغياب حسب المقياس',
    statsEmpty: 'لا توجد إحصائيات غياب مسجلة بعد.',
    absencesFraction: 'غيابات',
    thresholdLabel: 'العتبة',
    thresholdExceededBadge: 'تجاوز العتبة',
    thresholdOkBadge: 'ضمن الحد المسموح',
    myPresencesTitle: 'سجل الحضور والغياب',
    noPresences: 'لا توجد سجلات حضور حالياً.',
    justifyActionBtn: 'تبرير الغياب',
    submitJustifTitle: 'تقديم مبرر غياب',
    submitJustifDesc: 'الغياب يُسجّله الأستاذ ويظهر هنا تلقائياً — اكتب السبب وأرفق الوثيقة الثبوتية إن وجدت.',
    targetAbsenceLabel: 'الغياب المعني (مسجّل من طرف الأستاذ)',
    noAbsenceTitle: 'لا توجد غيابات مسجّلة من طرف الأستاذ حالياً.',
    noAbsenceHint: 'حالما يسجّل الأستاذ غيابك في الحصة سيظهر هنا مباشرة، ويمكنك عندها تقديم المبرر.',
    absenceSourceHint: 'لا يمكنك إنشاء غياب أو اختيار حصة بنفسك — الأستاذ وحده يسجّل الغياب.',
    recordedByLabel: 'سجّله الأستاذ',
    motifLabel: 'سبب الغياب (المبرر)',
    motifPlaceholder: 'مثال: شهادة طبية مرفقة بتاريخ الحصة...',
    attachmentLabel: 'وثيقة مبرر (PDF أو صورة اختيارية)',
    attachmentHint: 'انقر لإرفاق ملف PDF أو صورة',
    clearFileBtn: 'إزالة الملف',
    submitJustifBtn: 'إرسال المبرر',
    justifSubmittedMsg: 'تم إيداع مبرر الغياب بنجاح.',
    myJustifsTitle: 'مبرراتي ومسار المعالجة',
    noJustifs: 'لم يتم تقديم أي مبررات غياب بعد.',
    chefQueueTitle: 'طابور مراجعة مبررات الغياب',
    chefQueueDesc: 'تنزيل الوثائق عبر روابط موقّعة صالحة لـ 60 ثانية واتخاذ قرار القبول أو الرفض.',
    filterAll: 'الكل',
    filterPending: 'قيد المراجعة',
    filterAccepted: 'مقبول',
    filterRefused: 'مرفوض',
    downloadSignedBtn: 'تنزيل المرفق',
    downloadingBtn: 'جاري التنزيل...',
    signedHint: 'رابط HMAC مؤقت (60 ثانية)',
    decisionNoteLabel: 'ملاحظة القرار',
    decisionNotePlaceholder: 'مثال: تم قبول الشهادة الطبية المصدّقة...',
    acceptBtn: 'قبول المبرر',
    rejectBtn: 'رفض المبرر',
    decisionSavedMsg: 'تم حفظ القرار وتحديث رصيد الغياب.',
    decisionCommentLabel: 'قرار الإدارة',
    statusPending: 'قيد المراجعة',
    statusAccepted: 'مقبول',
    statusRejected: 'مرفوض',
    timelineTitle: 'مسار معالجة المبرر (3 مراحل)',
    recordsTitle: 'سجل الحضور العام',
    modeLabel: 'النمط',
    dateLabel: 'التاريخ',
    errorPrefix: 'خطأ',
  },
  fr: {
    headerTitle: 'Présences QR, Justificatifs & Alertes',
    headerSubtitle: 'QR rotatif (20s), scan caméra mobile, dépôt de justificatifs et contrôle des seuils.',
    refreshBtn: 'Actualiser',
    loadingLabel: 'Chargement des données de présence...',
    urgentBadge: 'Alerte Seuil Critique',
    alertCountSuffix: 'non lue(s)',
    markReadBtn: 'Marquer comme lu',
    otherNotificationsTitle: 'Autres notifications',
    teacherQrTitle: 'Session QR Dynamique Enseignant',
    teacherQrDesc: 'Le jeton tourne toutes les 20s avec fenêtre de grâce pour sécuriser l’émargement en salle.',
    selectSeanceLabel: 'Séance assignée',
    noTeacherSeances: 'Aucune séance assignée à cet enseignant pour le moment.',
    startQrBtn: 'Démarrer le QR',
    stopQrBtn: 'Arrêter le QR',
    qrActiveBadge: 'Actif · Rotation 20s',
    qrIdleBadge: 'Inactif',
    qrCountdownLabel: 'Expiration',
    qrGraceHint: 'Grâce',
    qrWaitingText: 'Cliquez sur « Démarrer le QR » pour projeter le code rotatif aux étudiants.',
    seanceIdLabel: 'ID Séance (seanceId)',
    tokenLabel: 'Jeton courant (token)',
    copyBtn: 'Copier',
    copiedBtn: 'Copié',
    manualTitle: 'Saisie Manuelle des Présences',
    manualDesc: 'Enregistrer manuellement un statut et recalculer immédiatement le taux d’absence.',
    studentLabel: 'Étudiant',
    selectStudentPlaceholder: 'Sélectionner un étudiant...',
    noEligibleStudents: 'Aucun étudiant dans le groupe ou la section de cette séance',
    statusLabel: 'Statut',
    presentLabel: 'PRÉSENT',
    absentLabel: 'ABSENT',
    justifiedLabel: 'JUSTIFIÉ',
    saveManualBtn: 'Enregistrer la présence',
    manualSavedMsg: 'Présence enregistrée et statistiques recalculées.',
    absenceStatsLabel: 'Statistiques module actualisées',
    studentCheckinTitle: 'Émargement Étudiant par QR',
    studentCheckinDesc: 'Scannez le QR avec votre caméra ou collez directement l’ID séance et le jeton.',
    directScanTitle: 'Validation directe par jeton',
    quickPickSeance: 'Sélection rapide de séance',
    optionalPlaceholder: 'Choisir une séance (ou coller l’ID ci-dessous)...',
    pasteSeancePlaceholder: 'Coller seanceId ici',
    pasteTokenPlaceholder: 'Coller token ici',
    validateScanBtn: 'Valider ma présence',
    scanSuccessTitle: 'Présence validée (PRESENT)',
    scanForbiddenTitle: '403 Refusé — Émargement rejeté',
    scanErrorTitle: 'Échec de validation QR',
    statsTitle: 'Taux d’absence par module',
    statsEmpty: 'Aucune statistique d’absence disponible.',
    absencesFraction: 'absences',
    thresholdLabel: 'Seuil',
    thresholdExceededBadge: 'Seuil dépassé',
    thresholdOkBadge: 'Conforme',
    myPresencesTitle: 'Historique de mes présences',
    noPresences: 'Aucune présence enregistrée pour le moment.',
    justifyActionBtn: 'Justifier',
    submitJustifTitle: 'Déposer un Justificatif d’Absence',
    submitJustifDesc: 'L’absence est enregistrée par l’enseignant et apparaît ici automatiquement — précisez le motif et joignez une pièce.',
    targetAbsenceLabel: 'Absence concernée (enregistrée par l’enseignant)',
    noAbsenceTitle: 'Aucune absence enregistrée par un enseignant pour le moment.',
    noAbsenceHint: 'Dès que l’enseignant enregistre une absence, elle apparaît ici et vous pourrez déposer un justificatif.',
    absenceSourceHint: 'Vous ne créez pas d’absence : seul l’enseignant l’enregistre.',
    recordedByLabel: 'Enregistrée par',
    motifLabel: 'Motif du justificatif',
    motifPlaceholder: 'Ex : Certificat médical couvrant la séance du...',
    attachmentLabel: 'Pièce justificative (PDF ou image, optionnel)',
    attachmentHint: 'Choisir un fichier PDF, PNG ou JPG',
    clearFileBtn: 'Retirer',
    submitJustifBtn: 'Soumettre le justificatif',
    justifSubmittedMsg: 'Justificatif transmis au Chef de Département.',
    myJustifsTitle: 'Mes Justificatifs & Suivi',
    noJustifs: 'Aucun justificatif déposé pour le moment.',
    chefQueueTitle: 'File de Validation des Justificatifs',
    chefQueueDesc: 'Téléchargement sécurisé par URL signée 60s et validation départementale.',
    filterAll: 'Tous',
    filterPending: 'En attente',
    filterAccepted: 'Acceptés',
    filterRefused: 'Refusés',
    downloadSignedBtn: 'Télécharger la pièce',
    downloadingBtn: 'Téléchargement...',
    signedHint: 'Lien HMAC 60s',
    decisionNoteLabel: 'Motif de décision',
    decisionNotePlaceholder: 'Ex : Certificat médical conforme et validé...',
    acceptBtn: 'Accepter',
    rejectBtn: 'Refuser',
    decisionSavedMsg: 'Décision enregistrée et taux d’absence mis à jour.',
    decisionCommentLabel: 'Décision',
    statusPending: 'EN ATTENTE',
    statusAccepted: 'ACCEPTÉ',
    statusRejected: 'REFUSÉ',
    timelineTitle: 'Chronologie de traitement (3 étapes)',
    recordsTitle: 'Registre récent des présences',
    modeLabel: 'Mode',
    dateLabel: 'Date',
    errorPrefix: 'Erreur',
  },
  en: {
    headerTitle: 'QR Attendance, Justifications & Threshold Alerts',
    headerSubtitle: '20s rotating QR sessions, mobile camera scan, absence justifications, and threshold alerts.',
    refreshBtn: 'Refresh',
    loadingLabel: 'Loading attendance data...',
    urgentBadge: 'Urgent Threshold Alert',
    alertCountSuffix: 'unread',
    markReadBtn: 'Mark read',
    otherNotificationsTitle: 'Other notifications',
    teacherQrTitle: 'Dynamic Rotating QR Session',
    teacherQrDesc: 'Token rotates every 20s with a grace window for fast, anti-proxy classroom check-in.',
    selectSeanceLabel: 'Assigned Session',
    noTeacherSeances: 'No sessions are currently assigned to this lecturer.',
    startQrBtn: 'Start QR',
    stopQrBtn: 'Stop QR',
    qrActiveBadge: 'Live · 20s Rotation',
    qrIdleBadge: 'Stopped',
    qrCountdownLabel: 'Expires in',
    qrGraceHint: 'Grace',
    qrWaitingText: 'Click "Start QR" to generate and project the rotating classroom QR code.',
    seanceIdLabel: 'Session ID (seanceId)',
    tokenLabel: 'Current Token (token)',
    copyBtn: 'Copy',
    copiedBtn: 'Copied',
    manualTitle: 'Manual Attendance Entry',
    manualDesc: 'Record or override student attendance and recalculate module absence stats immediately.',
    studentLabel: 'Student',
    selectStudentPlaceholder: 'Select a student...',
    noEligibleStudents: 'No student enrolled in this session’s group or section',
    statusLabel: 'Status',
    presentLabel: 'PRESENT',
    absentLabel: 'ABSENT',
    justifiedLabel: 'JUSTIFIED',
    saveManualBtn: 'Save Manual Attendance',
    manualSavedMsg: 'Manual attendance saved and absence stats updated.',
    absenceStatsLabel: 'Updated Module Absence Stats',
    studentCheckinTitle: 'Student QR Check-In',
    studentCheckinDesc: 'Scan the classroom QR with your camera or paste the session ID and token directly.',
    directScanTitle: 'Direct Token Check-In',
    quickPickSeance: 'Quick-pick Session',
    optionalPlaceholder: 'Pick a session (or paste ID below)...',
    pasteSeancePlaceholder: 'Paste seanceId here',
    pasteTokenPlaceholder: 'Paste token here',
    validateScanBtn: 'Check In Now',
    scanSuccessTitle: 'Check-In Confirmed (PRESENT)',
    scanForbiddenTitle: '403 Forbidden — Check-In Rejected',
    scanErrorTitle: 'QR Check-In Failed',
    statsTitle: 'Absence Rate by Module',
    statsEmpty: 'No module absence statistics recorded yet.',
    absencesFraction: 'absences',
    thresholdLabel: 'Threshold',
    thresholdExceededBadge: 'Threshold Exceeded',
    thresholdOkBadge: 'Within Limit',
    myPresencesTitle: 'Attendance History',
    noPresences: 'No attendance records found yet.',
    justifyActionBtn: 'Justify',
    submitJustifTitle: 'Submit Absence Justification',
    submitJustifDesc: 'The teacher records the absence and it appears here automatically — then add your reason and attach evidence.',
    targetAbsenceLabel: 'Absence concerned (recorded by the teacher)',
    noAbsenceTitle: 'No absence recorded by a teacher yet.',
    noAbsenceHint: 'As soon as a teacher records an absence, it appears here so you can submit your justification.',
    absenceSourceHint: 'You cannot create an absence yourself: only the teacher records it.',
    recordedByLabel: 'Recorded by',
    motifLabel: 'Justification Reason',
    motifPlaceholder: 'e.g. Medical certificate covering the missed session...',
    attachmentLabel: 'Supporting Document (optional PDF or image)',
    attachmentHint: 'Select a PDF, PNG, or JPG file',
    clearFileBtn: 'Clear',
    submitJustifBtn: 'Submit Justification',
    justifSubmittedMsg: 'Justification submitted to the Department Head.',
    myJustifsTitle: 'My Justifications & Timeline',
    noJustifs: 'No justifications submitted yet.',
    chefQueueTitle: 'Justifications Review Queue',
    chefQueueDesc: 'Download attachments via 60s HMAC signed URLs and approve or reject requests.',
    filterAll: 'All',
    filterPending: 'Pending',
    filterAccepted: 'Accepted',
    filterRefused: 'Rejected',
    downloadSignedBtn: 'Download Attachment',
    downloadingBtn: 'Downloading...',
    signedHint: '60s Signed URL',
    decisionNoteLabel: 'Decision Note',
    decisionNotePlaceholder: 'e.g. Verified medical certificate...',
    acceptBtn: 'Accept',
    rejectBtn: 'Reject',
    decisionSavedMsg: 'Decision saved and student absence stats updated.',
    decisionCommentLabel: 'Decision Note',
    statusPending: 'PENDING',
    statusAccepted: 'ACCEPTED',
    statusRejected: 'REJECTED',
    timelineTitle: 'Processing Timeline (3 Steps)',
    recordsTitle: 'Recent Attendance Records',
    modeLabel: 'Mode',
    dateLabel: 'Date',
    errorPrefix: 'Error',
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
  return 'ADMIN';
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
  return statut;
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

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return fallback;
}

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
    <div className="mt-3 rounded-xl border border-[#E5E5EA] bg-[#F5F5F7]/70 p-3">
      <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wide text-[#6E6E73]">
        {title}
      </p>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {steps.map((step, idx) => {
          const isCompleted = step.status === 'completed';
          const isCurrent = step.status === 'current';
          const isRejected = step.status === 'rejected';

          const dotStyle = isCompleted
            ? 'border-[#00752E] bg-[#00752E] text-white'
            : isRejected
            ? 'border-[#DC220B] bg-[#DC220B] text-white'
            : isCurrent
            ? 'border-[#D97706] bg-[#FEF3C7] text-[#D97706]'
            : 'border-[#E5E5EA] bg-[#FFFFFF] text-[#6E6E73]';

          const cardStyle = isCompleted
            ? 'border-[#00752E]/25 bg-[#EAF6EE]/55'
            : isRejected
            ? 'border-[#DC220B]/25 bg-[#FDECEB]/65'
            : isCurrent
            ? 'border-[#D97706]/30 bg-[#FEF3C7]/45'
            : 'border-[#E5E5EA] bg-[#FFFFFF]';

          return (
            <div key={`${step.step}-${idx}`} className={`rounded-xl border p-2.5 ${cardStyle}`}>
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold font-mono ${dotStyle}`}
                >
                  {isCompleted ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : isRejected ? (
                    <XCircle className="h-3.5 w-3.5" />
                  ) : isCurrent ? (
                    <Clock className="h-3.5 w-3.5" />
                  ) : (
                    step.step
                  )}
                </span>
                <span className="min-w-0 flex-1 truncate text-xs font-semibold text-[#1D1D1F]">
                  {step.label}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[11px] text-[#6E6E73]">
                <span className="font-mono">
                  {step.date ? formatDateShort(step.date, lang) : '—'}
                </span>
                {step.actor && (
                  <span className="truncate font-medium text-[#1D1D1F]">{step.actor}</span>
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
  onDataChanged,
}: M2AttendancePanelProps) {
  const { lang } = useLanguage();
  const copy = COPY[lang];
  const roleKind = resolveRoleKind(userRole);

  // Core data states
  const [seances, setSeances] = useState<SeanceItem[]>([]);
  const [etudiants, setEtudiants] = useState<EtudiantMeta[]>([]);
  const [groupesMeta, setGroupesMeta] = useState<GroupeMeta[]>([]);
  const [presences, setPresences] = useState<PresenceItem[]>([]);
  const [statsByModule, setStatsByModule] = useState<ModuleStatsItem[]>([]);
  const [justificatifs, setJustificatifs] = useState<JustificatifItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);

  // Teacher QR states
  const [selectedTeacherSeanceId, setSelectedTeacherSeanceId] = useState<string>('');
  const [qrData, setQrData] = useState<QrTokenPayload | null>(null);
  const [qrFetchedAtMs, setQrFetchedAtMs] = useState<number>(() => Date.now());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [qrActive, setQrActive] = useState<boolean>(false);
  const [qrBusy, setQrBusy] = useState<boolean>(false);
  const [qrError, setQrError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<'seanceId' | 'token' | null>(null);

  // Manual attendance states
  const [manualSeanceId, setManualSeanceId] = useState<string>('');
  const [manualEtudiantId, setManualEtudiantId] = useState<string>('');
  const [manualStatut, setManualStatut] = useState<'PRESENT' | 'ABSENT' | 'JUSTIFIE'>('PRESENT');
  const [manualBusy, setManualBusy] = useState<boolean>(false);
  const [manualError, setManualError] = useState<string | null>(null);
  const [manualSuccessStats, setManualSuccessStats] = useState<AbsenceStatsSummary | null>(null);

  // Student scan states
  const [scanSeanceId, setScanSeanceId] = useState<string>('');
  const [scanToken, setScanToken] = useState<string>('');
  const [scanBusy, setScanBusy] = useState<boolean>(false);
  const [scanResult, setScanResult] = useState<{
    type: 'success' | 'forbidden' | 'error';
    message: string;
    horodatage?: string;
  } | null>(null);

  // Student justification form states
  const [justifTargetKey, setJustifTargetKey] = useState<string>('');
  const [justifMotif, setJustifMotif] = useState<string>('');
  const [justifFile, setJustifFile] = useState<File | null>(null);
  const [justifBusy, setJustifBusy] = useState<boolean>(false);
  const [justifError, setJustifError] = useState<string | null>(null);
  const [justifSuccess, setJustifSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Chef queue states
  const [justifFilter, setJustifFilter] = useState<JustifFilter>('ALL');
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});
  const [decisionBusyId, setDecisionBusyId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [justifDownloadError, setJustifDownloadError] = useState<string | null>(null);
  const [chefFeedback, setChefFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
    stats?: AbsenceStatsSummary | null;
  } | null>(null);

  // Notification read busy ID
  const [readingNotifId, setReadingNotifId] = useState<string | null>(null);

  const onDataChangedRef = useRef(onDataChanged);
  useEffect(() => {
    onDataChangedRef.current = onDataChanged;
  }, [onDataChanged]);

  const loadAllData = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) {
        setRefreshing(true);
      }
      setGlobalError(null);

      try {
        const requests: [
          Promise<{ seances: SeanceItem[] }>,
          Promise<PresencesResponse>,
          Promise<{ justificatifs: JustificatifItem[] }>,
          Promise<{ notifications: NotificationItem[]; unreadCount: number }>,
          Promise<EdtMetaResponse | null>,
        ] = [
          apiRequest<{ seances: SeanceItem[] }>('/seances'),
          apiRequest<PresencesResponse>('/presences'),
          apiRequest<{ justificatifs: JustificatifItem[] }>('/justificatifs'),
          apiRequest<{ notifications: NotificationItem[]; unreadCount: number }>('/notifications'),
          roleKind === 'TEACHER' || roleKind === 'CHEF' || roleKind === 'ADMIN'
            ? apiRequest<EdtMetaResponse>('/edt/meta').catch(() => null)
            : Promise.resolve(null),
        ];

        const [seancesRes, presencesRes, justifRes, notifRes, metaRes] = await Promise.all(requests);

        const nextSeances = seancesRes?.seances ?? [];
        const nextPresences = presencesRes?.presences ?? [];
        const nextStats = presencesRes?.statsByModule ?? [];
        const nextJustifs = justifRes?.justificatifs ?? [];
        const nextNotifs = notifRes?.notifications ?? [];
        const nextUnread =
          typeof notifRes?.unreadCount === 'number'
            ? notifRes.unreadCount
            : nextNotifs.filter((n) => !n.lue).length;

        setSeances(nextSeances);
        setPresences(nextPresences);
        setStatsByModule(nextStats);
        setJustificatifs(nextJustifs);
        setNotifications(nextNotifs);
        setUnreadCount(nextUnread);
        if (metaRes?.etudiants) {
          setEtudiants(metaRes.etudiants);
        }
        if (metaRes?.groupes) {
          setGroupesMeta(metaRes.groupes);
        }
      } catch (err: unknown) {
        setGlobalError(getErrorMessage(err, 'Failed to load M2 attendance data.'));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [roleKind]
  );

  // Initial load without synchronous setState before await
  useEffect(() => {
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

  // Derived teacher seances
  const teacherSeances = useMemo(() => {
    if (roleKind !== 'TEACHER') return seances;
    return seances.filter((s) => s.enseignant_id === userId);
  }, [roleKind, seances, userId]);

  // Active teacher seance selection
  const activeTeacherSeanceId = useMemo(() => {
    if (
      selectedTeacherSeanceId &&
      teacherSeances.some((s) => s.id === selectedTeacherSeanceId)
    ) {
      return selectedTeacherSeanceId;
    }
    const alreadyActive = teacherSeances.find((s) => s.qr_actif);
    return alreadyActive?.id ?? teacherSeances[0]?.id ?? '';
  }, [selectedTeacherSeanceId, teacherSeances]);

  // Active manual seance selection
  const manualAvailableSeances = roleKind === 'TEACHER' ? teacherSeances : seances;
  const activeManualSeanceId = useMemo(() => {
    if (manualSeanceId && manualAvailableSeances.some((s) => s.id === manualSeanceId)) {
      return manualSeanceId;
    }
    return manualAvailableSeances[0]?.id ?? '';
  }, [manualAvailableSeances, manualSeanceId]);

  const activeManualSeance = useMemo(
    () => manualAvailableSeances.find((s) => s.id === activeManualSeanceId) ?? null,
    [manualAvailableSeances, activeManualSeanceId]
  );

  // Student picker is scoped to the séance: its group for TD/TP, its whole
  // section for a CM. Prevents marking a student who is not enrolled there
  // (the API rejects that with "L'étudiant n'est pas inscrit dans le groupe...").
  const manualEligibleEtudiants = useMemo(() => {
    if (!activeManualSeance) return etudiants;

    const allowedGroupIds = new Set<string>();
    if (activeManualSeance.groupe_id) {
      allowedGroupIds.add(activeManualSeance.groupe_id);
    } else if (activeManualSeance.section_id) {
      for (const groupe of groupesMeta) {
        if (groupe.section_id === activeManualSeance.section_id) {
          allowedGroupIds.add(groupe.id);
        }
      }
    }

    if (allowedGroupIds.size === 0) return etudiants;

    return etudiants.filter((etudiant) =>
      (etudiant.groupe_ids ?? []).some((groupeId) => allowedGroupIds.has(groupeId))
    );
  }, [activeManualSeance, etudiants, groupesMeta]);

  const activeManualEtudiantId = useMemo(() => {
    if (manualEtudiantId && manualEligibleEtudiants.some((e) => e.id === manualEtudiantId)) {
      return manualEtudiantId;
    }
    return manualEligibleEtudiants[0]?.id ?? '';
  }, [manualEligibleEtudiants, manualEtudiantId]);

  // Sync if teacher selects a seance whose qr_actif is already true
  useEffect(() => {
    if (roleKind !== 'TEACHER' || !activeTeacherSeanceId) return;
    const selected = teacherSeances.find((s) => s.id === activeTeacherSeanceId);
    if (!selected?.qr_actif) return;

    let cancelled = false;
    async function fetchCurrentQr() {
      try {
        const res = await apiRequest<QrSessionResponse>(
          `/seances/${activeTeacherSeanceId}/qr/current`
        );
        if (cancelled) return;
        setQrData(res.qr);
        setQrFetchedAtMs(Date.now());
        setNowMs(Date.now());
        setQrActive(true);
        setQrError(null);
      } catch {
        // Ignore if session just closed
      }
    }
    void fetchCurrentQr();
    return () => {
      cancelled = true;
    };
  }, [activeTeacherSeanceId, roleKind, teacherSeances]);

  // Poll GET /seances/:id/qr/current every 4 seconds while QR is active
  useEffect(() => {
    if (roleKind !== 'TEACHER' || !qrActive || !activeTeacherSeanceId) return;

    const pollInterval = window.setInterval(() => {
      void (async () => {
        try {
          const res = await apiRequest<QrSessionResponse>(
            `/seances/${activeTeacherSeanceId}/qr/current`
          );
          setQrData(res.qr);
          setQrFetchedAtMs(Date.now());
          setNowMs(Date.now());
          setQrError(null);
        } catch (err: unknown) {
          if (err instanceof ApiError && (err.status === 404 || err.status === 400)) {
            setQrActive(false);
            setQrData(null);
          } else {
            setQrError(getErrorMessage(err, 'QR refresh error'));
          }
        }
      })();
    }, 4000);

    return () => {
      window.clearInterval(pollInterval);
    };
  }, [activeTeacherSeanceId, qrActive, roleKind]);

  // Smooth 1s client countdown tick while QR is active
  useEffect(() => {
    if (!qrActive || !qrData) return;
    const tickInterval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => {
      window.clearInterval(tickInterval);
    };
  }, [qrActive, qrData]);

  // Computed countdown metrics
  const windowSeconds = qrData?.windowSeconds && qrData.windowSeconds > 0 ? qrData.windowSeconds : 20;
  const remainingSeconds = useMemo(() => {
    if (!qrData) return 0;
    const parsedValidUntil = qrData.validUntil ? Date.parse(qrData.validUntil) : Number.NaN;
    const targetMs = !Number.isNaN(parsedValidUntil)
      ? parsedValidUntil
      : qrFetchedAtMs + (qrData.expiresInSeconds || windowSeconds) * 1000;
    return Math.max(0, Math.min(windowSeconds, Math.ceil((targetMs - nowMs) / 1000)));
  }, [nowMs, qrData, qrFetchedAtMs, windowSeconds]);

  const progressPct = Math.round((remainingSeconds / windowSeconds) * 100);

  // Handlers
  async function handleStartQr() {
    if (!activeTeacherSeanceId) return;
    setQrBusy(true);
    setQrError(null);
    try {
      const res = await apiRequest<QrSessionResponse>(
        `/seances/${activeTeacherSeanceId}/qr/start`,
        { method: 'POST' }
      );
      setQrData(res.qr);
      setQrFetchedAtMs(Date.now());
      setNowMs(Date.now());
      setQrActive(true);
      await loadAllData(false);
      onDataChangedRef.current?.();
    } catch (err: unknown) {
      setQrError(getErrorMessage(err, 'Unable to start QR session.'));
    } finally {
      setQrBusy(false);
    }
  }

  async function handleStopQr() {
    if (!activeTeacherSeanceId) return;
    setQrBusy(true);
    setQrError(null);
    try {
      await apiRequest<{ stopped: boolean }>(`/seances/${activeTeacherSeanceId}/qr/stop`, {
        method: 'POST',
      });
      setQrActive(false);
      setQrData(null);
      await loadAllData(false);
      onDataChangedRef.current?.();
    } catch (err: unknown) {
      setQrError(getErrorMessage(err, 'Unable to stop QR session.'));
    } finally {
      setQrBusy(false);
    }
  }

  async function handleCopy(field: 'seanceId' | 'token', value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 1500);
    } catch {
      // Clipboard might be unavailable in restricted contexts
    }
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeManualSeanceId || !activeManualEtudiantId) return;

    setManualBusy(true);
    setManualError(null);
    setManualSuccessStats(null);

    try {
      const res = await apiRequest<{
        presence: PresenceItem;
        absenceStats?: AbsenceStatsSummary;
      }>('/presences/manual', {
        method: 'POST',
        body: JSON.stringify({
          seance_id: activeManualSeanceId,
          etudiant_id: activeManualEtudiantId,
          statut: manualStatut,
        }),
      });
      setManualSuccessStats(res.absenceStats ?? {});
      await loadAllData(false);
      onDataChangedRef.current?.();
    } catch (err: unknown) {
      setManualError(getErrorMessage(err, 'Manual attendance failed.'));
    } finally {
      setManualBusy(false);
    }
  }

  const submitStudentScan = useCallback(
    async (seanceIdToSend: string, tokenToSend: string) => {
      const cleanSeanceId = seanceIdToSend.trim();
      const cleanToken = tokenToSend.trim();
      if (!cleanSeanceId || !cleanToken) return;

      setScanBusy(true);
      setScanResult(null);

      try {
        const res = await apiRequest<{ presence: PresenceItem; status: string }>('/presences/scan', {
          method: 'POST',
          body: JSON.stringify({ seanceId: cleanSeanceId, token: cleanToken }),
        });

        const summaryParts = [
          res.status || 'PRESENT',
          [res.presence?.module_code, res.presence?.module_nom].filter(Boolean).join(' '),
        ].filter(Boolean);
        setScanResult({
          type: 'success',
          message: summaryParts.join(' · '),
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
    const resolvedSeanceId = payload.seanceId ?? scanSeanceId;
    if (payload.seanceId) {
      setScanSeanceId(payload.seanceId);
    }
    setScanToken(payload.token);
    if (resolvedSeanceId && payload.token) {
      void submitStudentScan(resolvedSeanceId, payload.token);
    }
  }

  function handleDirectScanSubmit(e: React.FormEvent) {
    e.preventDefault();
    void submitStudentScan(scanSeanceId, scanToken);
  }

  // Session lookup used to display date/time/teacher of a recorded absence
  const seancesById = useMemo(
    () => new Map(seances.map((s) => [s.id, s])),
    [seances]
  );

  // Absences already covered by a pending or accepted justification
  const coveredPresenceIds = useMemo(
    () =>
      new Set(
        justificatifs
          .filter((j) => j.statut !== 'REFUSE' && Boolean(j.presence_id))
          .map((j) => String(j.presence_id))
      ),
    [justificatifs]
  );

  // Absent presences eligible for justification: only those recorded by a teacher
  // (students cannot invent an absence or pick an arbitrary session anymore).
  const absentPresences = useMemo(
    () =>
      presences.filter(
        (p) => p.statut === 'ABSENT' && !coveredPresenceIds.has(p.id)
      ),
    [presences, coveredPresenceIds]
  );

  const effectiveJustifTargetKey = useMemo(() => {
    if (justifTargetKey) return justifTargetKey;
    if (absentPresences[0]) return `presence:${absentPresences[0].id}`;
    return '';
  }, [absentPresences, justifTargetKey]);

  const selectedAbsence = useMemo(() => {
    if (!effectiveJustifTargetKey.startsWith('presence:')) return null;
    const presenceId = effectiveJustifTargetKey.slice('presence:'.length);
    return absentPresences.find((p) => p.id === presenceId) ?? null;
  }, [absentPresences, effectiveJustifTargetKey]);

  const selectedAbsenceSeance = selectedAbsence
    ? seancesById.get(selectedAbsence.seance_id) ?? null
    : null;

  async function handleJustifSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedAbsence || !justifMotif.trim()) return;

    setJustifBusy(true);
    setJustifError(null);
    setJustifSuccess(null);

    try {
      const formData = new FormData();
      formData.append('presence_id', selectedAbsence.id);
      formData.append('motif', justifMotif.trim());
      if (justifFile) {
        formData.append('file', justifFile);
      }

      await apiRequest('/justificatifs', {
        method: 'POST',
        body: formData,
      });

      setJustifMotif('');
      setJustifFile(null);
      setJustifTargetKey('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      setJustifSuccess(copy.justifSubmittedMsg);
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
    setJustifDownloadError(null);
    try {
      const { signedUrl } = await apiRequest<{
        signedUrl: string;
        expiresInSeconds: number;
      }>(`/justificatifs/${justif.id}/download`);
      await apiDownloadBlob(signedUrl, justif.fichier_nom || 'justificatif.pdf', {
        skipAuth: true,
      });
    } catch (err: unknown) {
      const msg = getErrorMessage(err, 'Signed download failed.');
      setJustifDownloadError(msg);
      setChefFeedback({
        type: 'error',
        message: msg,
      });
    } finally {
      setDownloadingId(null);
    }
  }

  async function handleChefDecision(justifId: string, statut: 'ACCEPTE' | 'REFUSE') {
    setDecisionBusyId(justifId);
    setChefFeedback(null);
    const motif_decision = (decisionNotes[justifId] ?? '').trim();

    try {
      const res = await apiRequest<{
        justificatif: JustificatifItem;
        absenceStats?: AbsenceStatsSummary;
      }>(`/justificatifs/${justifId}`, {
        method: 'PATCH',
        body: JSON.stringify({ statut, motif_decision }),
      });

      setChefFeedback({
        type: 'success',
        message: copy.decisionSavedMsg,
        stats: res.absenceStats ?? null,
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

  async function handleMarkNotificationRead(notifId: string) {
    setReadingNotifId(notifId);
    try {
      await apiRequest(`/notifications/${notifId}/read`, { method: 'PATCH' });
      setNotifications((prev) =>
        prev.map((item) => (item.id === notifId ? { ...item, lue: true } : item))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
      onDataChangedRef.current?.();
    } catch {
      // Keep UI responsive
    } finally {
      setReadingNotifId(null);
    }
  }

  const unreadNotifications = useMemo(
    () => notifications.filter((n) => !n.lue),
    [notifications]
  );
  const urgentUnreadAlerts = useMemo(
    () => unreadNotifications.filter(isUrgentNotification),
    [unreadNotifications]
  );
  const regularUnreadAlerts = useMemo(
    () => unreadNotifications.filter((n) => !isUrgentNotification(n)),
    [unreadNotifications]
  );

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
      <div className="flex min-h-[240px] flex-col items-center justify-center gap-3 rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] p-8 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#00752E]" />
        <p className="text-sm font-medium text-[#6E6E73]">{copy.loadingLabel}</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Module Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:p-5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EAF6EE] text-[#00752E]">
              <QrCode className="h-4 w-4" />
            </span>
            <h2 className="text-base font-bold tracking-tight text-[#1D1D1F] sm:text-lg">
              {copy.headerTitle}
            </h2>
            {unreadCount > 0 && (
              <StatusBadge variant="red" mono pulse>
                {unreadCount} {copy.alertCountSuffix}
              </StatusBadge>
            )}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#6E6E73] sm:text-sm">
            {copy.headerSubtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAllData(true)}
          disabled={refreshing}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs font-semibold text-[#1D1D1F] transition-colors hover:bg-[#E5E5EA]/70 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{copy.refreshBtn}</span>
        </button>
      </div>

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

      {/* URGENT Unread Threshold Notifications Banner */}
      {urgentUnreadAlerts.length > 0 && (
        <div className="space-y-2.5">
          {urgentUnreadAlerts.map((notif) => (
            <div
              key={notif.id}
              role="alert"
              className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[#DC220B]/35 bg-[#FDECEB] p-4 shadow-[0_1px_2px_rgba(220,34,11,0.06)]"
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
                    <span className="text-[11px] font-mono text-[#DC220B]/80">
                      {formatDateShort(notif.created_at, lang)}
                    </span>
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
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[#DC220B]/30 bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#DC220B] transition-colors hover:bg-[#DC220B] hover:text-white disabled:opacity-60"
              >
                {readingNotifId === notif.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" />
                )}
                <span>{copy.markReadBtn}</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Non-urgent Unread Notifications Strip */}
      {regularUnreadAlerts.length > 0 && (
        <div className="rounded-2xl border border-[#E5E5EA] bg-[#FFFFFF] p-3.5">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-[#6E6E73]">
            <BellRing className="h-3.5 w-3.5 text-[#D97706]" />
            <span>{copy.otherNotificationsTitle}</span>
          </div>
          <div className="space-y-2">
            {regularUnreadAlerts.map((notif) => (
              <div
                key={notif.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-[#1D1D1F]">{notif.titre}</p>
                  <p className="text-[11px] text-[#6E6E73]">{notif.message}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleMarkNotificationRead(notif.id)}
                  disabled={readingNotifId === notif.id}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#E5E5EA] bg-[#FFFFFF] px-2.5 py-1 text-[11px] font-semibold text-[#1D1D1F] hover:border-[#00752E]/40 hover:text-[#00752E]"
                >
                  <Check className="h-3 w-3" />
                  <span>{copy.markReadBtn}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TEACHER SECTION (A2_ENSEIGNANT)                                     */}
      {/* =================================================================== */}
      {roleKind === 'TEACHER' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Dynamic QR Projector Card */}
            <section className="rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:p-5 lg:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-bold text-[#1D1D1F] sm:text-base">
                    {copy.teacherQrTitle}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#6E6E73]">
                    {copy.teacherQrDesc}
                  </p>
                </div>
                <StatusBadge variant={qrActive ? 'green' : 'orange'} pulse={qrActive}>
                  {qrActive ? copy.qrActiveBadge : copy.qrIdleBadge}
                </StatusBadge>
              </div>

              {teacherSeances.length === 0 ? (
                <div className="mt-4 rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-5 text-center text-xs text-[#6E6E73]">
                  {copy.noTeacherSeances}
                </div>
              ) : (
                <>
                  <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="min-w-0 flex-1">
                      <label className="mb-1.5 block text-xs font-semibold text-[#1D1D1F]">
                        {copy.selectSeanceLabel}
                      </label>
                      <select
                        value={activeTeacherSeanceId}
                        onChange={(e) => {
                          setSelectedTeacherSeanceId(e.target.value);
                          setQrActive(false);
                          setQrData(null);
                          setQrError(null);
                        }}
                        className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2.5 text-xs font-medium text-[#1D1D1F] focus:border-[#00752E] focus:bg-[#FFFFFF] focus:outline-none"
                      >
                        {teacherSeances.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.module_code} · {s.module_nom} — {s.groupe_code} ({s.date_seance}{' '}
                            {s.creneau_horaire} · {s.salle_code})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex shrink-0 gap-2">
                      {!qrActive ? (
                        <button
                          type="button"
                          onClick={() => void handleStartQr()}
                          disabled={qrBusy || !activeTeacherSeanceId}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#00752E] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#005C24] disabled:opacity-60 sm:w-auto"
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
                          disabled={qrBusy}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#DC220B]/30 bg-[#FDECEB] px-4 py-2.5 text-xs font-semibold text-[#DC220B] transition-colors hover:bg-[#DC220B] hover:text-white disabled:opacity-60 sm:w-auto"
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
                  </div>

                  {qrError && (
                    <div className="mt-3 rounded-xl border border-[#DC220B]/25 bg-[#FDECEB] px-3 py-2 text-xs text-[#DC220B]">
                      {qrError}
                    </div>
                  )}

                  {qrActive && qrData ? (
                    <div className="mt-4 rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-4">
                      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
                        <div className="shrink-0 rounded-2xl border border-[#E5E5EA] bg-[#FFFFFF] p-2.5 shadow-sm">
                          <Image
                            src={qrData.qrDataUrl}
                            alt={`QR ${qrData.seanceId}`}
                            width={200}
                            height={200}
                            unoptimized
                            className="h-[180px] w-[180px] rounded-lg object-contain sm:h-[200px] sm:w-[200px]"
                          />
                        </div>

                        <div className="w-full min-w-0 flex-1 space-y-3">
                          {/* 20s Countdown Progress Bar */}
                          <div>
                            <div className="mb-1.5 flex items-center justify-between text-xs">
                              <span className="font-semibold text-[#1D1D1F]">
                                {copy.qrCountdownLabel}
                              </span>
                              <div className="flex items-center gap-2 font-mono">
                                <span
                                  className={`font-bold ${
                                    remainingSeconds <= 5 ? 'text-[#D97706]' : 'text-[#00752E]'
                                  }`}
                                >
                                  {remainingSeconds}s / {windowSeconds}s
                                </span>
                                <span className="rounded-md bg-[#FFFFFF] px-1.5 py-0.5 text-[10px] text-[#6E6E73] border border-[#E5E5EA]">
                                  +{qrData.graceSeconds}s {copy.qrGraceHint}
                                </span>
                              </div>
                            </div>
                            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E5E5EA]">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${
                                  remainingSeconds <= 5 ? 'bg-[#D97706]' : 'bg-[#00752E]'
                                }`}
                                style={{ width: `${Math.max(4, progressPct)}%` }}
                              />
                            </div>
                          </div>

                          {/* Copyable seanceId */}
                          <div className="rounded-xl border border-[#E5E5EA] bg-[#FFFFFF] p-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-[#6E6E73]">
                                {copy.seanceIdLabel}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleCopy('seanceId', qrData.seanceId)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#F5F5F7] px-2 py-1 text-[11px] font-semibold text-[#1D1D1F] hover:bg-[#EAF6EE] hover:text-[#00752E]"
                              >
                                {copiedField === 'seanceId' ? (
                                  <Check className="h-3 w-3 text-[#00752E]" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                                <span>
                                  {copiedField === 'seanceId' ? copy.copiedBtn : copy.copyBtn}
                                </span>
                              </button>
                            </div>
                            <p className="mt-1 break-all font-mono text-xs text-[#1D1D1F]">
                              {qrData.seanceId}
                            </p>
                          </div>

                          {/* Copyable token */}
                          <div className="rounded-xl border border-[#E5E5EA] bg-[#FFFFFF] p-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-[#6E6E73]">
                                {copy.tokenLabel}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleCopy('token', qrData.token)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#F5F5F7] px-2 py-1 text-[11px] font-semibold text-[#1D1D1F] hover:bg-[#EAF6EE] hover:text-[#00752E]"
                              >
                                {copiedField === 'token' ? (
                                  <Check className="h-3 w-3 text-[#00752E]" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                                <span>
                                  {copiedField === 'token' ? copy.copiedBtn : copy.copyBtn}
                                </span>
                              </button>
                            </div>
                            <p className="mt-1 break-all font-mono text-xs font-semibold text-[#00752E]">
                              {qrData.token}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[#E5E5EA] bg-[#F5F5F7]/70 px-4 py-8 text-center">
                      <QrCode className="h-8 w-8 text-[#6E6E73]" />
                      <p className="max-w-sm text-xs text-[#6E6E73]">{copy.qrWaitingText}</p>
                    </div>
                  )}
                </>
              )}
            </section>

            {/* Manual Attendance Form */}
            <section className="rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:p-5 lg:col-span-5">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#D97706]">
                  <UserCheck className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-[#1D1D1F] sm:text-base">
                    {copy.manualTitle}
                  </h3>
                </div>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#6E6E73]">{copy.manualDesc}</p>

              <form onSubmit={(e) => void handleManualSubmit(e)} className="mt-4 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#1D1D1F]">
                    {copy.selectSeanceLabel}
                  </label>
                  <select
                    value={activeManualSeanceId}
                    onChange={(e) => setManualSeanceId(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs text-[#1D1D1F] focus:border-[#00752E] focus:bg-[#FFFFFF] focus:outline-none"
                    required
                  >
                    {manualAvailableSeances.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.module_code} — {s.groupe_code ?? s.section_code ?? s.type} (
                        {s.date_seance})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#1D1D1F]">
                    {copy.studentLabel}
                  </label>
                  <select
                    value={activeManualEtudiantId}
                    onChange={(e) => setManualEtudiantId(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs text-[#1D1D1F] focus:border-[#00752E] focus:bg-[#FFFFFF] focus:outline-none"
                    required
                  >
                    {manualEligibleEtudiants.length === 0 ? (
                      <option value="">{copy.noEligibleStudents}</option>
                    ) : (
                      manualEligibleEtudiants.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.nom_complet} ({st.matricule})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#1D1D1F]">
                    {copy.statusLabel}
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['PRESENT', 'ABSENT', 'JUSTIFIE'] as const).map((st) => {
                      const active = manualStatut === st;
                      const activeStyle =
                        st === 'PRESENT'
                          ? 'border-[#00752E] bg-[#EAF6EE] text-[#00752E]'
                          : st === 'ABSENT'
                          ? 'border-[#DC220B] bg-[#FDECEB] text-[#DC220B]'
                          : 'border-[#D97706] bg-[#FEF3C7] text-[#D97706]';
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setManualStatut(st)}
                          className={`rounded-xl border px-2 py-2 text-[11px] font-bold transition-colors ${
                            active
                              ? activeStyle
                              : 'border-[#E5E5EA] bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]'
                          }`}
                        >
                          {presenceStatusLabel(st, copy)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={manualBusy || !activeManualSeanceId || !activeManualEtudiantId}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#00752E] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#005C24] disabled:opacity-60"
                >
                  {manualBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ClipboardCheck className="h-3.5 w-3.5" />
                  )}
                  <span>{copy.saveManualBtn}</span>
                </button>
              </form>

              {manualError && (
                <div className="mt-3 rounded-xl border border-[#DC220B]/25 bg-[#FDECEB] p-2.5 text-xs text-[#DC220B]">
                  {manualError}
                </div>
              )}

              {manualSuccessStats && (
                <div className="mt-3 rounded-xl border border-[#00752E]/25 bg-[#EAF6EE] p-3 text-xs">
                  <p className="font-semibold text-[#00752E]">{copy.manualSavedMsg}</p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#FFFFFF] px-2.5 py-2 border border-[#E5E5EA]">
                    <span className="text-[11px] font-medium text-[#6E6E73]">
                      {copy.absenceStatsLabel}
                    </span>
                    <div className="flex items-center gap-2 font-mono text-[11px]">
                      {typeof manualSuccessStats.absentCount === 'number' &&
                        typeof manualSuccessStats.totalSeances === 'number' && (
                          <span className="text-[#1D1D1F]">
                            {manualSuccessStats.absentCount}/{manualSuccessStats.totalSeances}
                          </span>
                        )}
                      {typeof manualSuccessStats.ratePct === 'number' && (
                        <StatusBadge
                          variant={manualSuccessStats.thresholdExceeded ? 'red' : 'green'}
                          mono
                        >
                          {manualSuccessStats.ratePct}%
                          {typeof manualSuccessStats.thresholdPct === 'number'
                            ? ` / ${manualSuccessStats.thresholdPct}%`
                            : ''}
                        </StatusBadge>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Teacher Recent Presences List */}
          <PresencesListCard presences={presences} copy={copy} lang={lang} />
        </div>
      )}

      {/* =================================================================== */}
      {/* STUDENT SECTION (A1_ETUDIANT)                                       */}
      {/* =================================================================== */}
      {roleKind === 'STUDENT' && (
        <div className="space-y-5">
          {/* Camera Scanner + Direct Scan Form */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <QrCameraScanner onScanned={handleCameraScanned} />
            </div>

            <section className="rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:p-5 lg:col-span-6">
              <h3 className="text-sm font-bold text-[#1D1D1F] sm:text-base">
                {copy.directScanTitle}
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#6E6E73]">
                {copy.studentCheckinDesc}
              </p>

              <form onSubmit={(e) => void handleDirectScanSubmit(e)} className="mt-4 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#1D1D1F]">
                    {copy.quickPickSeance}
                  </label>
                  <select
                    value={seances.some((s) => s.id === scanSeanceId) ? scanSeanceId : ''}
                    onChange={(e) => {
                      if (e.target.value) setScanSeanceId(e.target.value);
                    }}
                    className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs text-[#1D1D1F] focus:border-[#00752E] focus:bg-[#FFFFFF] focus:outline-none"
                  >
                    <option value="">{copy.optionalPlaceholder}</option>
                    {seances.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.module_code} · {s.groupe_code} ({s.date_seance} {s.creneau_horaire})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#1D1D1F]">
                    {copy.seanceIdLabel}
                  </label>
                  <input
                    type="text"
                    value={scanSeanceId}
                    onChange={(e) => setScanSeanceId(e.target.value)}
                    placeholder={copy.pasteSeancePlaceholder}
                    className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 font-mono text-xs text-[#1D1D1F] focus:border-[#00752E] focus:bg-[#FFFFFF] focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#1D1D1F]">
                    {copy.tokenLabel}
                  </label>
                  <input
                    type="text"
                    value={scanToken}
                    onChange={(e) => setScanToken(e.target.value)}
                    placeholder={copy.pasteTokenPlaceholder}
                    className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 font-mono text-xs text-[#1D1D1F] focus:border-[#00752E] focus:bg-[#FFFFFF] focus:outline-none"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={scanBusy || !scanSeanceId.trim() || !scanToken.trim()}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#00752E] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#005C24] disabled:opacity-60"
                >
                  {scanBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5" />
                  )}
                  <span>{copy.validateScanBtn}</span>
                </button>
              </form>

              {scanResult && (
                <div
                  className={`mt-4 rounded-2xl border p-3.5 ${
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
            </section>
          </div>

          {/* Per-module Absence Rate Cards */}
          <section className="rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:p-5">
            <h3 className="text-sm font-bold text-[#1D1D1F] sm:text-base">{copy.statsTitle}</h3>
            {statsByModule.length === 0 ? (
              <p className="mt-2 text-xs text-[#6E6E73]">{copy.statsEmpty}</p>
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {statsByModule.map((stat) => {
                  const pct = Math.min(100, Math.max(0, stat.ratePct));
                  const nearThreshold =
                    !stat.thresholdExceeded && stat.ratePct >= stat.thresholdPct * 0.75;
                  const barColor = stat.thresholdExceeded
                    ? 'bg-[#DC220B]'
                    : nearThreshold
                    ? 'bg-[#D97706]'
                    : 'bg-[#00752E]';
                  const cardBorder = stat.thresholdExceeded
                    ? 'border-[#DC220B]/40 bg-[#FDECEB]/45'
                    : 'border-[#E5E5EA] bg-[#F5F5F7]/70';

                  return (
                    <div
                      key={stat.module_id}
                      className={`rounded-2xl border p-3.5 transition-colors ${cardBorder}`}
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
                            : copy.thresholdOkBadge}
                        </StatusBadge>
                      </div>

                      <div className="mt-3 flex items-baseline justify-between gap-2 font-mono text-xs">
                        <span className="font-bold text-[#1D1D1F]">
                          {stat.ratePct}%{' '}
                          <span className="font-sans text-[11px] font-normal text-[#6E6E73]">
                            ({stat.absentCount}/{stat.totalSeances} {copy.absencesFraction})
                          </span>
                        </span>
                        <span className="text-[11px] text-[#6E6E73]">
                          {copy.thresholdLabel}: {stat.thresholdPct}%
                        </span>
                      </div>

                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E5E5EA]">
                        <div
                          className={`h-full rounded-full transition-all ${barColor}`}
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Submit Justification + Attendance History */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Submit Justification Form */}
            <section className="rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:p-5 lg:col-span-5">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EAF6EE] text-[#00752E]">
                  <FileUp className="h-4 w-4" />
                </span>
                <h3 className="text-sm font-bold text-[#1D1D1F] sm:text-base">
                  {copy.submitJustifTitle}
                </h3>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#6E6E73]">
                {copy.submitJustifDesc}
              </p>

              <form onSubmit={(e) => void handleJustifSubmit(e)} className="mt-4 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#1D1D1F]">
                    {copy.targetAbsenceLabel}
                  </label>

                  {absentPresences.length === 0 ? (
                    <div className="rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] p-3">
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-[#1D1D1F]">
                        <Info className="h-3.5 w-3.5 shrink-0 text-[#6E6E73]" />
                        <span>{copy.noAbsenceTitle}</span>
                      </p>
                      <p className="mt-1 ps-5 text-[11px] leading-relaxed text-[#6E6E73]">
                        {copy.noAbsenceHint}
                      </p>
                    </div>
                  ) : (
                    <>
                      {absentPresences.length > 1 && (
                        <select
                          value={effectiveJustifTargetKey}
                          onChange={(e) => setJustifTargetKey(e.target.value)}
                          className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs text-[#1D1D1F] focus:border-[#00752E] focus:bg-[#FFFFFF] focus:outline-none"
                          required
                        >
                          {absentPresences.map((p) => {
                            const s = seancesById.get(p.seance_id);
                            return (
                              <option key={p.id} value={`presence:${p.id}`}>
                                {p.module_code} · {p.seance_date}
                                {s ? ` ${s.creneau_horaire}` : ''}
                              </option>
                            );
                          })}
                        </select>
                      )}

                      {selectedAbsence && (
                        <div className="mt-2 rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[11px] font-bold text-[#00752E]">
                              {selectedAbsence.module_code}
                            </span>
                            <span className="truncate text-xs font-semibold text-[#1D1D1F]">
                              {selectedAbsence.module_nom}
                            </span>
                            <StatusBadge variant="red">{copy.absentLabel}</StatusBadge>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#6E6E73]">
                            <span className="inline-flex items-center gap-1 font-mono">
                              <Clock className="h-3 w-3" />
                              <span>
                                {selectedAbsence.seance_date}
                                {selectedAbsenceSeance
                                  ? ` · ${selectedAbsenceSeance.creneau_horaire}`
                                  : ''}
                              </span>
                            </span>
                            {selectedAbsenceSeance?.groupe_code && (
                              <span>· {selectedAbsenceSeance.groupe_code}</span>
                            )}
                            {selectedAbsenceSeance?.enseignant_nom && (
                              <span>
                                · {copy.recordedByLabel}: {selectedAbsenceSeance.enseignant_nom}
                              </span>
                            )}
                          </div>
                          <p className="mt-1.5 flex items-start gap-1 text-[11px] leading-relaxed text-[#6E6E73]">
                            <Lock className="mt-0.5 h-3 w-3 shrink-0" />
                            <span>{copy.absenceSourceHint}</span>
                          </p>
                        </div>
                      )}
                    </>
                  )}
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
                    className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs text-[#1D1D1F] focus:border-[#00752E] focus:bg-[#FFFFFF] focus:outline-none"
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
                      accept=".pdf,.png,.jpg,.jpeg"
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
                  {!justifFile && (
                    <p className="mt-1 text-[11px] text-[#6E6E73]">{copy.attachmentHint}</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={justifBusy || !selectedAbsence || !justifMotif.trim()}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#00752E] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#005C24] disabled:opacity-60"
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
              {justifSuccess && (
                <div className="mt-3 rounded-xl border border-[#00752E]/25 bg-[#EAF6EE] p-2.5 text-xs font-medium text-[#00752E]">
                  {justifSuccess}
                </div>
              )}
            </section>

            {/* Student Presences List with Quick Justify */}
            <section className="rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:p-5 lg:col-span-7">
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
                        {p.statut === 'ABSENT' && !coveredPresenceIds.has(p.id) && (
                          <button
                            type="button"
                            onClick={() => setJustifTargetKey(`presence:${p.id}`)}
                            className="rounded-lg border border-[#E5E5EA] bg-[#FFFFFF] px-2.5 py-1 text-[11px] font-semibold text-[#1D1D1F] hover:border-[#00752E]/40 hover:text-[#00752E]"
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

          {/* Student Justifications + 3-Step Timeline */}
          <section className="rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:p-5">
            <h3 className="text-sm font-bold text-[#1D1D1F] sm:text-base">{copy.myJustifsTitle}</h3>
            {justifDownloadError && (
              <div className="mt-2 rounded-xl border border-[#DC220B]/25 bg-[#FDECEB] p-2.5 text-xs text-[#DC220B]">
                {justifDownloadError}
              </div>
            )}
            {justificatifs.length === 0 ? (
              <p className="mt-2 text-xs text-[#6E6E73]">{copy.noJustifs}</p>
            ) : (
              <div className="mt-3 space-y-3">
                {justificatifs.map((j) => (
                  <div
                    key={j.id}
                    className="rounded-2xl border border-[#E5E5EA] bg-[#FFFFFF] p-3.5 sm:p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#00752E]">
                            {j.module_code}
                          </span>
                          <span className="text-xs font-bold text-[#1D1D1F]">{j.module_nom}</span>
                          <span className="font-mono text-[11px] text-[#6E6E73]">
                            {j.seance_date}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#1D1D1F]">{j.motif}</p>
                        {j.commentaire_decision && (
                          <p className="mt-1 text-[11px] font-medium text-[#6E6E73]">
                            {copy.decisionCommentLabel}: {j.commentaire_decision}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {j.fichier_nom && (
                          <button
                            type="button"
                            onClick={() => void handleDownloadSigned(j)}
                            disabled={downloadingId === j.id}
                            className="inline-flex items-center gap-1 rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-2.5 py-1.5 text-[11px] font-semibold text-[#1D1D1F] hover:border-[#00752E]/40 hover:text-[#00752E] disabled:opacity-60"
                          >
                            {downloadingId === j.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Download className="h-3 w-3" />
                            )}
                            <span className="max-w-[140px] truncate">{j.fichier_nom}</span>
                          </button>
                        )}
                        <StatusBadge variant={justifBadgeVariant(j.statut)}>
                          {justifStatusLabel(j.statut, copy)}
                        </StatusBadge>
                      </div>
                    </div>

                    <JustificationTimeline
                      steps={j.timeline}
                      title={copy.timelineTitle}
                      lang={lang}
                    />
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* =================================================================== */}
      {/* CHEF DEPT SECTION (N1_CHEF_DEPT)                                    */}
      {/* =================================================================== */}
      {roleKind === 'CHEF' && (
        <div className="space-y-5">
          <section className="rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#1D1D1F] sm:text-base">
                  {copy.chefQueueTitle}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#6E6E73]">
                  {copy.chefQueueDesc}
                </p>
              </div>

              {/* Filter Tabs */}
              <div className="flex flex-wrap gap-1.5 rounded-xl bg-[#F5F5F7] p-1 border border-[#E5E5EA]">
                {(
                  [
                    { id: 'ALL', label: copy.filterAll },
                    { id: 'EN_ATTENTE', label: copy.filterPending },
                    { id: 'ACCEPTE', label: copy.filterAccepted },
                    { id: 'REFUSE', label: copy.filterRefused },
                  ] as const
                ).map((tab) => {
                  const active = justifFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setJustifFilter(tab.id)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        active
                          ? 'bg-[#FFFFFF] text-[#1D1D1F] shadow-xs'
                          : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                      }`}
                    >
                      {tab.label}{' '}
                      <span className="font-mono opacity-75">({justifCounts[tab.id]})</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {chefFeedback && (
              <div
                className={`mt-4 rounded-2xl border p-3 text-xs ${
                  chefFeedback.type === 'success'
                    ? 'border-[#00752E]/30 bg-[#EAF6EE] text-[#00752E]'
                    : 'border-[#DC220B]/30 bg-[#FDECEB] text-[#DC220B]'
                }`}
              >
                <p className="font-semibold">{chefFeedback.message}</p>
                {chefFeedback.stats && typeof chefFeedback.stats.ratePct === 'number' && (
                  <p className="mt-1 font-mono text-[11px] text-[#1D1D1F]">
                    {copy.absenceStatsLabel}: {chefFeedback.stats.absentCount ?? 0}/
                    {chefFeedback.stats.totalSeances ?? 0} ({chefFeedback.stats.ratePct}%)
                  </p>
                )}
              </div>
            )}

            {filteredChefJustifs.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-6 text-center text-xs text-[#6E6E73]">
                {copy.noJustifs}
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                {filteredChefJustifs.map((j) => {
                  const isPending = j.statut === 'EN_ATTENTE';
                  const isBusy = decisionBusyId === j.id;

                  return (
                    <div
                      key={j.id}
                      className="rounded-2xl border border-[#E5E5EA] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-[#1D1D1F]">
                              {j.etudiant_nom}
                            </span>
                            <span className="font-mono text-[11px] font-semibold text-[#00752E]">
                              {j.module_code}
                            </span>
                            <span className="text-xs text-[#6E6E73]">{j.module_nom}</span>
                            <span className="font-mono text-[11px] text-[#6E6E73]">
                              {j.seance_date}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs leading-relaxed text-[#1D1D1F]">{j.motif}</p>
                          {j.commentaire_decision && (
                            <p className="mt-1 text-[11px] font-medium text-[#6E6E73]">
                              {copy.decisionCommentLabel}: {j.commentaire_decision}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge variant={justifBadgeVariant(j.statut)}>
                            {justifStatusLabel(j.statut, copy)}
                          </StatusBadge>
                        </div>
                      </div>

                      {/* 60s Signed URL Attachment Download */}
                      {j.fichier_nom && (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleDownloadSigned(j)}
                            disabled={downloadingId === j.id}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] transition-colors hover:border-[#00752E]/40 hover:bg-[#EAF6EE] hover:text-[#00752E] disabled:opacity-60"
                          >
                            {downloadingId === j.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Download className="h-3.5 w-3.5" />
                            )}
                            <span>
                              {downloadingId === j.id
                                ? copy.downloadingBtn
                                : copy.downloadSignedBtn}
                            </span>
                            <span className="max-w-[160px] truncate font-mono text-[11px] text-[#6E6E73]">
                              ({j.fichier_nom})
                            </span>
                          </button>
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#E5E5EA] bg-[#FFFFFF] px-2 py-0.5 font-mono text-[10px] text-[#6E6E73]">
                            <FileText className="h-3 w-3 text-[#00752E]" />
                            {copy.signedHint}
                          </span>
                        </div>
                      )}

                      {/* 3-Step Visual Timeline */}
                      <JustificationTimeline
                        steps={j.timeline}
                        title={copy.timelineTitle}
                        lang={lang}
                      />

                      {/* Accept / Reject Controls */}
                      {isPending && (
                        <div className="mt-3 flex flex-col gap-2.5 border-t border-[#E5E5EA] pt-3 sm:flex-row sm:items-end">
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
                              className="w-full rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2 text-xs text-[#1D1D1F] focus:border-[#00752E] focus:bg-[#FFFFFF] focus:outline-none"
                            />
                          </div>

                          <div className="flex shrink-0 gap-2">
                            <button
                              type="button"
                              onClick={() => void handleChefDecision(j.id, 'ACCEPTE')}
                              disabled={isBusy}
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#00752E] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#005C24] disabled:opacity-60 sm:flex-initial"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              )}
                              <span>{copy.acceptBtn}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleChefDecision(j.id, 'REFUSE')}
                              disabled={isBusy}
                              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#DC220B]/30 bg-[#FDECEB] px-3.5 py-2 text-xs font-semibold text-[#DC220B] transition-colors hover:bg-[#DC220B] hover:text-white disabled:opacity-60 sm:flex-initial"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <XCircle className="h-3.5 w-3.5" />
                              )}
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

          {/* Chef Overview of Recent Attendance */}
          <PresencesListCard presences={presences} copy={copy} lang={lang} />
        </div>
      )}

      {/* =================================================================== */}
      {/* ADMIN / FALLBACK OVERVIEW (N2_ADMIN)                                */}
      {/* =================================================================== */}
      {roleKind === 'ADMIN' && (
        <div className="space-y-5">
          <PresencesListCard presences={presences} copy={copy} lang={lang} />
        </div>
      )}
    </div>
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
  const [exportGroupId, setExportGroupId] = useState<string>('');
  const [exportGroups, setExportGroups] = useState<GroupeMeta[]>([]);
  const [exportingFmt, setExportingFmt] = useState<'csv' | 'pdf' | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const meta = await apiRequest<EdtMetaResponse>('/edt/meta');
        if (!active) return;
        const list = Array.isArray(meta?.groupes) ? meta.groupes : [];
        setExportGroups(list);
        if (list.length > 0) setExportGroupId((prev) => prev || list[0].id);
      } catch {
        // non-fatal
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  async function handleExportJuryReport(format: 'csv' | 'pdf') {
    if (!exportGroupId) return;
    setExportingFmt(format);
    try {
      const grp = exportGroups.find((g) => g.id === exportGroupId);
      const code = (grp?.code || 'groupe').replace(/[^a-zA-Z0-9_-]/g, '_');
      await apiDownloadBlob(
        `/presences/report?groupe_id=${encodeURIComponent(exportGroupId)}&format=${format}`,
        `rapport-assiduite-${code}.${format}`
      );
    } finally {
      setExportingFmt(null);
    }
  }

  return (
    <section className="rounded-3xl border border-[#E5E5EA] bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-bold text-[#1D1D1F] sm:text-base">{copy.recordsTitle}</h3>
          <span className="rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#6E6E73]">
            {presences.length}
          </span>
        </div>

        {exportGroups.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={exportGroupId}
              onChange={(e) => setExportGroupId(e.target.value)}
              className="rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] px-2.5 py-1.5 font-mono text-xs text-[#1D1D1F] focus:border-[#00752E] focus:outline-none"
            >
              {exportGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.code}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!exportGroupId || exportingFmt !== null}
              onClick={() => void handleExportJuryReport('csv')}
              className="inline-flex items-center gap-1 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] hover:bg-white cursor-pointer disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{exportingFmt === 'csv' ? '...' : 'CSV'}</span>
            </button>
            <button
              type="button"
              disabled={!exportGroupId || exportingFmt !== null}
              onClick={() => void handleExportJuryReport('pdf')}
              className="inline-flex items-center gap-1 rounded-full bg-[#00752E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#005C24] cursor-pointer disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{exportingFmt === 'pdf' ? '...' : 'PDF'}</span>
            </button>
          </div>
        )}
      </div>

      {presences.length === 0 ? (
        <p className="mt-3 text-xs text-[#6E6E73]">{copy.noPresences}</p>
      ) : (
        <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
          {presences.slice(0, 20).map((p) => (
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
                  <span className="font-mono">{p.seance_date}</span>
                  <span>·</span>
                  <span>
                    {copy.modeLabel}: <span className="font-mono">{p.mode_saisie}</span>
                  </span>
                </div>
                {p.horodatage && (
                  <p className="mt-0.5 font-mono text-[10px] text-[#6E6E73]">
                    {copy.dateLabel}: {formatDateShort(p.horodatage, lang)}
                  </p>
                )}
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
