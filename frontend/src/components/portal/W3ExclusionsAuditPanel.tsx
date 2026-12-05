'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useTransform,
  type PanInfo,
} from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  CalendarX2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileDown,
  Landmark,
  Plus,
  QrCode,
  RefreshCw,
  Send,
  ShieldCheck,
  ShieldX,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { Lang } from '@/i18n/dictionaries';
import { ApiError, apiDownloadBlob, apiRequest } from '@/lib/api';

export interface W3ExclusionsAuditPanelProps {
  userId?: string;
  userRole?: string;
  delegatedPermissions?: string[];
  onDataChanged?: () => void;
}

interface ExclusionItem {
  id: string;
  etudiant_id: string;
  module_id: string;
  etudiant_nom: string;
  etudiant_matricule: string | null;
  module_code: string;
  module_nom: string;
  nb_absences_non_justifiees: number;
  nb_absences_justifiees?: number;
  nb_absences_totales?: number;
  max_absences_non_justifiees?: number;
  max_absences_totales?: number;
  nb_total_seances: number;
  statut: 'EN_ATTENTE_CHEF' | 'PROPOSEE' | 'CONFIRMEE' | 'REFUSEE' | 'EXONERE' | string;
  motif: string | null;
  commentaire_decision: string | null;
  pdf_verification_code: string | null;
  progres_synced: boolean;
  date_proposition: string;
  date_decision: string | null;
}

interface ExclusionsResponse {
  count: number;
  exclusions?: ExclusionItem[];
  decisions?: ExclusionItem[];
}

interface ConfirmExclusionResponse {
  decision: ExclusionItem;
  progresSynced: boolean;
  modeDegrade?: boolean;
}

interface MetaStudent {
  id: string;
  nom_complet: string;
  matricule?: string | null;
}

interface MetaModule {
  id: string;
  code: string;
  nom?: string;
  intitule?: string;
}

interface EdtMetaResponse {
  etudiants?: MetaStudent[];
  modules?: MetaModule[];
}

interface FlaggedCandidate {
  etudiant_id: string;
  etudiant_nom: string;
  module_id: string;
  module_code: string;
  absentCount: number;
  justifiedCount?: number;
  totalAbsencesCount: number;
  maxUnjustified?: number;
  maxTotalAbsences?: number;
  totalSeances: number;
  thresholdExceeded: boolean;
}

type NormalizedRole =
  | 'A1_ETUDIANT'
  | 'A2_ENSEIGNANT'
  | 'A3_ATS'
  | 'R2_ADJOINT'
  | 'N1_CHEF_DEPT'
  | 'N2_DOYEN'
  | 'N3_RECTORAT';

type TabKey = 'INBOX' | 'WITH_DEAN' | 'CONFIRMED' | 'REFUSED' | 'DONE' | 'DEPT' | 'ALL';

function normalizeRole(raw?: string | null): NormalizedRole {
  const val = (raw || '').trim().toUpperCase();
  if (val === 'N1' || val === 'N1_CHEF_DEPT') return 'N1_CHEF_DEPT';
  if (val === 'R2' || val === 'R2_ADJOINT') return 'R2_ADJOINT';
  if (val === 'N2' || val === 'N2_DOYEN') return 'N2_DOYEN';
  if (val === 'N3' || val === 'N3_RECTORAT') return 'N3_RECTORAT';
  if (val === 'A2' || val === 'A2_ENSEIGNANT') return 'A2_ENSEIGNANT';
  if (val === 'A3' || val === 'A3_ATS' || val === 'A3_SCOLARITE') return 'A3_ATS';
  return 'A1_ETUDIANT';
}

function readStoredUser(): { id?: string; role?: string } {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem('ittar_user');
    if (!raw) return {};
    return JSON.parse(raw) as { id?: string; role?: string };
  } catch {
    return {};
  }
}

function formatShortDate(iso: string | null | undefined, lang: Lang): string {
  if (!iso) return '—';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso;
  const locale = lang === 'ar' ? 'ar-DZ' : lang === 'en' ? 'en-GB' : 'fr-FR';
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ts));
}

const COPY: Record<
  Lang,
  {
    titleDept: string;
    titleDean: string;
    titleDefault: string;
    referBtn: string;
    cancel: string;
    tabInboxDept: string;
    tabInboxDean: string;
    tabWithDean: string;
    tabDone: string;
    tabConfirmed: string;
    tabRefused: string;
    tabDept: string;
    tabAll: string;
    swipeHintDept: string;
    swipeHintDean: string;
    acceptShort: string;
    escalateShort: string;
    confirmShort: string;
    refuseShort: string;
    deptLabel: string;
    deanLabel: string;
    progresLabel: string;
    statusPendingChef: string;
    statusProposed: string;
    statusConfirmed: string;
    statusRefused: string;
    statusExonere: string;
    notePlaceholder: string;
    studentLabel: string;
    moduleLabel: string;
    reasonPlaceholder: string;
    defaultReferReason: string;
    slideToRefer: string;
    referNow: string;
    flaggedQuickPick: string;
    emptyInbox: string;
    emptyList: string;
    loading: string;
    pdf: string;
    verify: string;
    retrySync: string;
    progresSynced: string;
    progresPending: string;
    proposeSuccess: string;
    chefAcceptSuccess: string;
    chefEscalateSuccess: string;
    confirmSuccess: string;
    confirmDegraded: string;
    errorGeneric: string;
    motifShort: string;
    decisionShort: string;
  }
> = {
  ar: {
    titleDept: 'الإقصاءات · القسم',
    titleDean: 'الإقصاءات · العمادة',
    titleDefault: 'الإقصاءات',
    referBtn: 'إحالة للعميد',
    cancel: 'إغلاق',
    tabInboxDept: 'للمراجعة',
    tabInboxDean: 'للاعتماد',
    tabWithDean: 'في العمادة',
    tabDone: 'منتهية',
    tabConfirmed: 'مصادق عليها',
    tabRefused: 'مرفوضة',
    tabDept: 'القسم',
    tabAll: 'الكل',
    swipeHintDept: 'اسحب يميناً للتبرئة · يساراً للإرسال للعمادة',
    swipeHintDean: 'اسحب يميناً للرفض · يساراً للمصادقة',
    acceptShort: 'تبرئة',
    escalateShort: 'للعمادة',
    confirmShort: 'مصادقة',
    refuseShort: 'رفض',
    deptLabel: 'القسم',
    deanLabel: 'العمادة',
    progresLabel: 'PROGRES',
    statusPendingChef: 'بانتظار القسم',
    statusProposed: 'لدى العميد',
    statusConfirmed: 'إقصاء معتمد',
    statusRefused: 'مرفوض',
    statusExonere: 'مبرّأ',
    notePlaceholder: 'إضافة ملاحظة (اختياري)...',
    studentLabel: 'الطالب',
    moduleLabel: 'المقياس',
    reasonPlaceholder: 'سبب الإحالة...',
    defaultReferReason: 'تجاوز حد الغيابات المسموح به في المقياس',
    slideToRefer: 'اسحب للإرسال للعمادة',
    referNow: 'إرسال للعمادة',
    flaggedQuickPick: 'تجاوزوا الحد',
    emptyInbox: 'لا توجد ملفات بانتظار قرارك حالياً',
    emptyList: 'لا توجد ملفات في هذا التصنيف',
    loading: 'جاري التحميل...',
    pdf: 'PDF',
    verify: 'تحقق',
    retrySync: 'مزامنة',
    progresSynced: 'متزامن',
    progresPending: 'بانتظار المزامنة',
    proposeSuccess: 'تم إرسال الملف إلى العميد',
    chefAcceptSuccess: 'تمت تبرئة الطالب',
    chefEscalateSuccess: 'تم الإرسال إلى العميد',
    confirmSuccess: 'تم حفظ قرار العميد',
    confirmDegraded: 'تم الحفظ · PROGRES غير متصل حالياً',
    errorGeneric: 'تعذر إتمام العملية',
    motifShort: 'السبب',
    decisionShort: 'القرار',
  },
  fr: {
    titleDept: 'Exclusions · Dépt',
    titleDean: 'Exclusions · Décanat',
    titleDefault: 'Exclusions',
    referBtn: 'Transmettre',
    cancel: 'Fermer',
    tabInboxDept: 'À examiner',
    tabInboxDean: 'À valider',
    tabWithDean: 'Chez le Doyen',
    tabDone: 'Clôturés',
    tabConfirmed: 'Validées',
    tabRefused: 'Refusées',
    tabDept: 'Département',
    tabAll: 'Tout',
    swipeHintDept: 'Glisser droite : régulariser · gauche : transmettre',
    swipeHintDean: 'Glisser droite : refuser · gauche : valider',
    acceptShort: 'Régulariser',
    escalateShort: 'Au Doyen',
    confirmShort: 'Valider',
    refuseShort: 'Refuser',
    deptLabel: 'Dépt',
    deanLabel: 'Doyen',
    progresLabel: 'PROGRES',
    statusPendingChef: 'Chez le Chef',
    statusProposed: 'Chez le Doyen',
    statusConfirmed: 'Validée',
    statusRefused: 'Refusée',
    statusExonere: 'Régularisé',
    notePlaceholder: 'Note (optionnel)...',
    studentLabel: 'Étudiant',
    moduleLabel: 'Module',
    reasonPlaceholder: 'Motif de transmission...',
    defaultReferReason: 'Dépassement du seuil réglementaire d’absences',
    slideToRefer: 'Glisser pour transmettre au Doyen',
    referNow: 'Transmettre',
    flaggedQuickPick: 'Seuil dépassé',
    emptyInbox: 'Aucun dossier en attente',
    emptyList: 'Aucun dossier ici',
    loading: 'Chargement...',
    pdf: 'PDF',
    verify: 'QR',
    retrySync: 'Sync',
    progresSynced: 'Synchronisé',
    progresPending: 'Synchro en attente',
    proposeSuccess: 'Dossier transmis au Doyen',
    chefAcceptSuccess: 'Étudiant régularisé',
    chefEscalateSuccess: 'Transmis au Doyen',
    confirmSuccess: 'Décision enregistrée',
    confirmDegraded: 'Enregistré · PROGRES hors ligne',
    errorGeneric: 'Action impossible',
    motifShort: 'Motif',
    decisionShort: 'Décision',
  },
  en: {
    titleDept: 'Exclusions · Dept',
    titleDean: 'Exclusions · Dean',
    titleDefault: 'Exclusions',
    referBtn: 'Refer to Dean',
    cancel: 'Close',
    tabInboxDept: 'Review',
    tabInboxDean: 'Pending',
    tabWithDean: 'With Dean',
    tabDone: 'Closed',
    tabConfirmed: 'Confirmed',
    tabRefused: 'Refused',
    tabDept: 'Department',
    tabAll: 'All',
    swipeHintDept: 'Swipe right to clear · left to send to Dean',
    swipeHintDean: 'Swipe right to refuse · left to confirm',
    acceptShort: 'Clear',
    escalateShort: 'To Dean',
    confirmShort: 'Confirm',
    refuseShort: 'Refuse',
    deptLabel: 'Dept',
    deanLabel: 'Dean',
    progresLabel: 'PROGRES',
    statusPendingChef: 'Dept Review',
    statusProposed: 'With Dean',
    statusConfirmed: 'Confirmed',
    statusRefused: 'Refused',
    statusExonere: 'Cleared',
    notePlaceholder: 'Optional note...',
    studentLabel: 'Student',
    moduleLabel: 'Module',
    reasonPlaceholder: 'Referral reason...',
    defaultReferReason: 'Exceeded module absence threshold',
    slideToRefer: 'Slide to send to Dean',
    referNow: 'Send to Dean',
    flaggedQuickPick: 'Threshold exceeded',
    emptyInbox: 'Nothing waiting for your decision',
    emptyList: 'No files in this view',
    loading: 'Loading...',
    pdf: 'PDF',
    verify: 'QR',
    retrySync: 'Sync',
    progresSynced: 'Synced',
    progresPending: 'Sync pending',
    proposeSuccess: 'Sent to Dean',
    chefAcceptSuccess: 'Student cleared',
    chefEscalateSuccess: 'Sent to Dean',
    confirmSuccess: 'Decision saved',
    confirmDegraded: 'Saved · PROGRES offline',
    errorGeneric: 'Action failed',
    motifShort: 'Reason',
    decisionShort: 'Decision',
  },
};

/** Compact 3-step Apple progress strip: Dept → Dean → PROGRES */
function MiniWorkflowStrip({
  statut,
  progresSynced,
  deptLabel,
  deanLabel,
  progresLabel,
}: {
  statut: string;
  progresSynced: boolean;
  deptLabel: string;
  deanLabel: string;
  progresLabel: string;
}) {
  const deptDone = statut !== 'EN_ATTENTE_CHEF';
  const deptCurrent = statut === 'EN_ATTENTE_CHEF';
  const deanDone = statut === 'CONFIRMEE';
  const deanRejected = statut === 'REFUSEE';
  const deanCurrent = statut === 'PROPOSEE';
  const deanSkipped = statut === 'EXONERE';
  const progresDone = statut === 'CONFIRMEE' && progresSynced;
  const progresPending = statut === 'CONFIRMEE' && !progresSynced;

  const pillClass = (state: 'done' | 'current' | 'rejected' | 'idle') => {
    if (state === 'done') return 'bg-[#EAF6EE] text-[#00752E]';
    if (state === 'current') return 'bg-[#FEF3C7] text-[#92400E]';
    if (state === 'rejected') return 'bg-[#FDECEB] text-[#AC1300]';
    return 'bg-[#F5F5F7] text-[#8E8E93]';
  };

  return (
    <div className="flex items-center gap-1.5 text-[10px] font-semibold">
      <span
        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${pillClass(
          deptDone ? 'done' : deptCurrent ? 'current' : 'idle'
        )}`}
      >
        <Building2 className="h-3 w-3" />
        <span>{deptLabel}</span>
      </span>

      <span className="h-[1px] w-2.5 bg-[#E5E5EA]" aria-hidden="true" />

      <span
        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${pillClass(
          deanDone
            ? 'done'
            : deanCurrent
              ? 'current'
              : deanRejected
                ? 'rejected'
                : deanSkipped
                  ? 'idle'
                  : 'idle'
        )}`}
      >
        <Landmark className="h-3 w-3" />
        <span>{deanLabel}</span>
      </span>

      <span className="h-[1px] w-2.5 bg-[#E5E5EA]" aria-hidden="true" />

      <span
        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono ${pillClass(
          progresDone ? 'done' : progresPending ? 'current' : 'idle'
        )}`}
      >
        <Check className="h-3 w-3" />
        <span>{progresLabel}</span>
      </span>
    </div>
  );
}

/** Tactile Apple "Slide to Send" control for manual referrals */
function SlideToReferControl({
  label,
  disabled,
  busy,
  onTrigger,
}: {
  label: string;
  disabled: boolean;
  busy: boolean;
  onTrigger: () => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const [maxTravel, setMaxTravel] = useState(200);
  const textOpacity = useTransform(x, [0, maxTravel * 0.6], [1, 0]);
  const fillWidth = useTransform(x, [0, maxTravel], ['0%', '100%']);

  useEffect(() => {
    const updateWidth = () => {
      if (!trackRef.current) return;
      const w = trackRef.current.offsetWidth;
      setMaxTravel(Math.max(120, w - 52));
    };
    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  function handleDragEnd(_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    if (disabled || busy) return;
    if (info.offset.x >= maxTravel * 0.68 || info.velocity.x > 450) {
      onTrigger();
    }
  }

  return (
    <div
      ref={trackRef}
      dir="ltr"
      className={`relative flex h-12 w-full items-center overflow-hidden rounded-full border border-[#E5E5EA] bg-[#F5F5F7] p-1 select-none ${
        disabled ? 'opacity-50' : ''
      }`}
    >
      <motion.div
        style={{ width: fillWidth }}
        className="pointer-events-none absolute inset-y-0 left-0 rounded-full bg-[#00752E]/15"
      />
      <motion.span
        style={{ opacity: textOpacity }}
        className="pointer-events-none w-full text-center text-xs font-semibold text-[#6E6E73]"
      >
        {busy ? '...' : label}
      </motion.span>
      <motion.button
        type="button"
        disabled={disabled || busy}
        drag={disabled || busy ? false : 'x'}
        dragConstraints={{ left: 0, right: maxTravel }}
        dragElastic={0.05}
        dragSnapToOrigin
        onDragEnd={handleDragEnd}
        onClick={() => {
          if (!disabled && !busy) onTrigger();
        }}
        whileTap={{ scale: 0.95 }}
        aria-label={label}
        className="relative z-10 flex h-10 w-10 shrink-0 cursor-grab items-center justify-center rounded-full bg-[#00752E] text-white shadow-sm active:cursor-grabbing disabled:cursor-not-allowed"
        style={{ x }}
      >
        {busy ? (
          <RefreshCw className="h-4 w-4 animate-spin" />
        ) : (
          <Send className="h-4 w-4" />
        )}
      </motion.button>
    </div>
  );
}

interface SwipeableCardProps {
  item: ExclusionItem;
  lang: Lang;
  isRtl: boolean;
  canActDept: boolean;
  canActDean: boolean;
  canDownloadPdf: boolean;
  busy: boolean;
  downloadingPdf: boolean;
  retryingSync: boolean;
  noteValue: string;
  onNoteChange: (val: string) => void;
  onDeptAction: (decision: 'ACCEPT_JUSTIFICATIONS' | 'ESCALATE_TO_DEAN') => void;
  onDeanAction: (statut: 'CONFIRMEE' | 'REFUSEE') => void;
  onDownloadPdf: () => void;
  onRetrySync: () => void;
}

function SwipeableExclusionCard({
  item,
  lang,
  isRtl,
  canActDept,
  canActDean,
  canDownloadPdf,
  busy,
  downloadingPdf,
  retryingSync,
  noteValue,
  onNoteChange,
  onDeptAction,
  onDeanAction,
  onDownloadPdf,
  onRetrySync,
}: SwipeableCardProps) {
  const c = COPY[lang];
  const [expanded, setExpanded] = useState(false);

  const isActionable = (canActDept || canActDean) && !busy;
  const x = useMotionValue(0);
  const rightBackdropOpacity = useTransform(x, [12, 90], [0, 1]);
  const leftBackdropOpacity = useTransform(x, [-90, -12], [1, 0]);

  const nbNj = item.nb_absences_non_justifiees ?? 0;
  const nbJust = item.nb_absences_justifiees ?? 0;
  const nbTot = item.nb_absences_totales ?? nbNj + nbJust;
  const maxNj = item.max_absences_non_justifiees ?? 3;
  const maxTot = item.max_absences_totales ?? 5;

  function handleDragEnd(_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    if (!isActionable) return;
    const dx = info.offset.x;
    const vx = info.velocity.x;

    // Physical swipe right (x > 0): positive/clear (Accept justifications for N1, Refuse exclusion for N2)
    if (dx > 95 || vx > 500) {
      if (canActDept) onDeptAction('ACCEPT_JUSTIFICATIONS');
      else if (canActDean) onDeanAction('REFUSEE');
      return;
    }

    // Physical swipe left (x < 0): escalate/confirm (Send to Dean for N1, Confirm exclusion for N2)
    if (dx < -95 || vx < -500) {
      if (canActDept) onDeptAction('ESCALATE_TO_DEAN');
      else if (canActDean) onDeanAction('CONFIRMEE');
    }
  }

  const statusMeta = (() => {
    switch (item.statut) {
      case 'EN_ATTENTE_CHEF':
        return {
          icon: Clock,
          bg: 'bg-[#FEF3C7]',
          fg: 'text-[#D97706]',
          label: c.statusPendingChef,
        };
      case 'PROPOSEE':
        return {
          icon: Send,
          bg: 'bg-[#FEF3C7]',
          fg: 'text-[#92400E]',
          label: c.statusProposed,
        };
      case 'CONFIRMEE':
        return {
          icon: ShieldX,
          bg: 'bg-[#FDECEB]',
          fg: 'text-[#DC220B]',
          label: c.statusConfirmed,
        };
      case 'REFUSEE':
        return {
          icon: ShieldCheck,
          bg: 'bg-[#EAF6EE]',
          fg: 'text-[#00752E]',
          label: c.statusRefused,
        };
      case 'EXONERE':
      default:
        return {
          icon: CheckCircle2,
          bg: 'bg-[#EAF6EE]',
          fg: 'text-[#00752E]',
          label: c.statusExonere,
        };
    }
  })();

  const StatusIcon = statusMeta.icon;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.18 }}
      dir="ltr"
      className="relative overflow-hidden rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7]"
    >
      {/* Swipe Reveal Backdrops (only for actionable items) */}
      {isActionable && (
        <>
          <motion.div
            style={{ opacity: rightBackdropOpacity }}
            className="pointer-events-none absolute inset-y-0 left-0 flex items-center gap-2 bg-[#EAF6EE] px-5 text-[#00752E]"
          >
            <CheckCircle2 className="h-5 w-5" />
            <span className="text-xs font-bold">
              {canActDept ? c.acceptShort : c.refuseShort}
            </span>
          </motion.div>

          <motion.div
            style={{ opacity: leftBackdropOpacity }}
            className="pointer-events-none absolute inset-y-0 right-0 flex items-center gap-2 bg-[#FDECEB] px-5 text-[#AC1300]"
          >
            <span className="text-xs font-bold">
              {canActDept ? c.escalateShort : c.confirmShort}
            </span>
            {canActDept ? <Send className="h-4 w-4" /> : <ShieldX className="h-5 w-5" />}
          </motion.div>
        </>
      )}

      {/* Draggable Foreground Card */}
      <motion.article
        dir={isRtl ? 'rtl' : 'ltr'}
        style={{ x }}
        drag={isActionable ? 'x' : false}
        dragConstraints={{ left: -140, right: 140 }}
        dragElastic={0.18}
        dragSnapToOrigin
        onDragEnd={handleDragEnd}
        whileDrag={{ scale: 0.99 }}
        className={`relative z-10 bg-white p-3.5 sm:p-4 transition-shadow ${
          isActionable ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
      >
        {/* Top Row: Icon + Name + Module + Absence Counters */}
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onPointerDownCapture={(e) => e.stopPropagation()}
            onClick={() => setExpanded((v) => !v)}
            className="flex min-w-0 flex-1 items-center gap-3 text-start cursor-pointer"
          >
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${statusMeta.bg} ${statusMeta.fg}`}
            >
              <StatusIcon className="h-5 w-5" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="truncate text-sm font-bold text-[#1D1D1F]">
                  {item.etudiant_nom}
                </span>
                <span className="rounded-full bg-[#F5F5F7] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#1D1D1F]">
                  {item.module_code}
                </span>
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-2">
                <MiniWorkflowStrip
                  statut={item.statut}
                  progresSynced={item.progres_synced}
                  deptLabel={c.deptLabel}
                  deanLabel={c.deanLabel}
                  progresLabel={c.progresLabel}
                />
              </div>
            </div>
          </button>

          {/* Right/End: Clean Numeric Absence Pills + Expand Chevron */}
          <div className="flex shrink-0 items-center gap-1.5">
            <div
              dir="ltr"
              className="flex items-center gap-1 rounded-full bg-[#FDECEB] px-2.5 py-1 font-mono text-xs font-bold text-[#DC220B]"
              title="Unjustified"
            >
              <AlertCircle className="h-3.5 w-3.5" />
              <span>
                {nbNj}/{maxNj}
              </span>
            </div>
            <div
              dir="ltr"
              className="hidden sm:flex items-center gap-1 rounded-full bg-[#F5F5F7] px-2.5 py-1 font-mono text-xs font-semibold text-[#1D1D1F]"
              title="Total"
            >
              <CalendarX2 className="h-3.5 w-3.5 text-[#6E6E73]" />
              <span>
                {nbTot}/{maxTot}
              </span>
            </div>
            <button
              type="button"
              onPointerDownCapture={(e) => e.stopPropagation()}
              onClick={() => setExpanded((v) => !v)}
              aria-label="Details"
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#6E6E73] transition-colors hover:bg-[#F5F5F7] hover:text-[#1D1D1F] cursor-pointer"
            >
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-200 ${
                  expanded ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>
        </div>

        {/* One-Tap Action Bar (Always fast & obvious) */}
        <div
          onPointerDownCapture={(e) => e.stopPropagation()}
          className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F5F5F7]"
        >
          <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${statusMeta.fg}`}>
            <span>{statusMeta.label}</span>
          </span>

          <div className="flex flex-wrap items-center gap-1.5">
            {canActDept && (
              <>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  disabled={busy}
                  onClick={() => onDeptAction('ACCEPT_JUSTIFICATIONS')}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF6EE] px-3 py-1.5 text-xs font-semibold text-[#00752E] transition-colors hover:bg-[#00752E] hover:text-white cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{c.acceptShort}</span>
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  disabled={busy}
                  onClick={() => onDeptAction('ESCALATE_TO_DEAN')}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#1D1D1F] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#DC220B] cursor-pointer disabled:opacity-50"
                >
                  {busy ? (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  <span>{c.escalateShort}</span>
                </motion.button>
              </>
            )}

            {canActDean && (
              <>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  disabled={busy}
                  onClick={() => onDeanAction('REFUSEE')}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF6EE] px-3 py-1.5 text-xs font-semibold text-[#00752E] transition-colors hover:bg-[#00752E] hover:text-white cursor-pointer disabled:opacity-50"
                >
                  <XCircle className="h-3.5 w-3.5" />
                  <span>{c.refuseShort}</span>
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  disabled={busy}
                  onClick={() => onDeanAction('CONFIRMEE')}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#DC220B] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#AC1300] cursor-pointer disabled:opacity-50"
                >
                  {busy ? (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <ShieldX className="h-3.5 w-3.5" />
                  )}
                  <span>{c.confirmShort}</span>
                </motion.button>
              </>
            )}

            {!canActDept && !canActDean && (
              <>
                {item.statut === 'CONFIRMEE' && !item.progres_synced && (
                  <button
                    type="button"
                    disabled={retryingSync}
                    onClick={onRetrySync}
                    className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-1 text-[11px] font-semibold text-[#92400E] hover:bg-[#D97706] hover:text-white cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3 w-3 ${retryingSync ? 'animate-spin' : ''}`} />
                    <span>{c.retrySync}</span>
                  </button>
                )}

                {canDownloadPdf && (
                  <button
                    type="button"
                    disabled={downloadingPdf}
                    onClick={onDownloadPdf}
                    className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F7] px-2.5 py-1 text-[11px] font-semibold text-[#1D1D1F] hover:bg-[#EAF6EE] hover:text-[#00752E] cursor-pointer disabled:opacity-50"
                  >
                    <FileDown className="h-3.5 w-3.5 text-[#00752E]" />
                    <span>{downloadingPdf ? '...' : c.pdf}</span>
                  </button>
                )}

                {item.pdf_verification_code && (
                  <Link
                    href={`/verify/${encodeURIComponent(item.pdf_verification_code)}`}
                    className="inline-flex items-center gap-1 rounded-full bg-[#EAF6EE] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#00752E] hover:bg-[#00752E] hover:text-white"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    <span>{c.verify}</span>
                  </Link>
                )}
              </>
            )}
          </div>
        </div>

        {/* Progressive Disclosure Drawer (Note input + optional metadata) */}
        <AnimatePresence initial={false}>
          {expanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              onPointerDownCapture={(e) => e.stopPropagation()}
              className="overflow-hidden"
            >
              <div className="mt-3 space-y-2.5 border-t border-[#E5E5EA] pt-3 text-xs">
                {(canActDept || canActDean) && (
                  <input
                    type="text"
                    value={noteValue}
                    onChange={(e) => onNoteChange(e.target.value)}
                    placeholder={c.notePlaceholder}
                    className="w-full rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-2 text-xs text-[#1D1D1F] placeholder:text-[#6E6E73] focus:border-[#00752E] focus:outline-none"
                  />
                )}

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#6E6E73]">
                  <span>{item.module_nom}</span>
                  {item.etudiant_matricule && (
                    <span dir="ltr" className="font-mono">
                      #{item.etudiant_matricule}
                    </span>
                  )}
                  <span dir="ltr" className="font-mono">
                    {formatShortDate(item.date_decision ?? item.date_proposition, lang)}
                  </span>
                </div>

                {item.motif && (
                  <div className="rounded-xl bg-[#F5F5F7] px-3 py-2 text-[11px] text-[#1D1D1F]">
                    <span className="font-semibold text-[#6E6E73]">{c.motifShort}: </span>
                    {item.motif}
                  </div>
                )}

                {item.commentaire_decision && (
                  <div className="rounded-xl bg-[#EAF6EE]/60 px-3 py-2 text-[11px] text-[#1D1D1F]">
                    <span className="font-semibold text-[#00752E]">{c.decisionShort}: </span>
                    {item.commentaire_decision}
                  </div>
                )}

                {canDownloadPdf && (canActDept || canActDean) && (
                  <div className="flex items-center justify-end">
                    <button
                      type="button"
                      disabled={downloadingPdf}
                      onClick={onDownloadPdf}
                      className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F7] px-3 py-1 text-[11px] font-semibold text-[#1D1D1F] hover:bg-[#EAF6EE] hover:text-[#00752E] cursor-pointer"
                    >
                      <FileDown className="h-3.5 w-3.5 text-[#00752E]" />
                      <span>{c.pdf}</span>
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.article>
    </motion.div>
  );
}

export function W3ExclusionsAuditPanel({
  userId,
  userRole,
  delegatedPermissions = [],
  onDataChanged,
}: W3ExclusionsAuditPanelProps) {
  const { lang } = useLanguage();
  const isRtl = lang === 'ar';
  const c = COPY[lang];

  const stored = useMemo(() => readStoredUser(), []);
  const effectiveUserId = userId || stored.id || '';
  const effectiveRole = normalizeRole(userRole || stored.role);

  const isN1 = effectiveRole === 'N1_CHEF_DEPT';
  const isN2 = effectiveRole === 'N2_DOYEN';
  const isN3 = effectiveRole === 'N3_RECTORAT';
  const isR2 = effectiveRole === 'R2_ADJOINT';
  const canConfirmExclusions =
    isN2 || (isR2 && delegatedPermissions.includes('CONFIRM_EXCLUSIONS'));
  const canDownloadPdf =
    isN1 || canConfirmExclusions || effectiveRole === 'A1_ETUDIANT';

  const [exclusions, setExclusions] = useState<ExclusionItem[]>([]);
  const [students, setStudents] = useState<MetaStudent[]>([]);
  const [modules, setModules] = useState<MetaModule[]>([]);
  const [flaggedCandidates, setFlaggedCandidates] = useState<FlaggedCandidate[]>([]);

  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  // Quick manual referral sheet (N1)
  const [showProposeSheet, setShowProposeSheet] = useState(false);
  const [propStudentId, setPropStudentId] = useState('');
  const [propModuleId, setPropModuleId] = useState('');
  const [propAvis, setPropAvis] = useState('');
  const [proposing, setProposing] = useState(false);

  // Per-card optional notes & busy state
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [downloadingPdfId, setDownloadingPdfId] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  // Role-tailored default tab: Dept reviews EN_ATTENTE_CHEF, Dean validates PROPOSEE
  const [activeTab, setActiveTab] = useState<TabKey>('INBOX');

  const showToast = useCallback(
    (type: 'success' | 'warning' | 'error', text: string) => {
      setToast({ type, text });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const fetchData = useCallback(async () => {
    try {
      const [exRes, meta, sumRes] = await Promise.all([
        isN3
          ? Promise.resolve<ExclusionsResponse>({ count: 0, decisions: [] })
          : apiRequest<ExclusionsResponse>('/exclusions'),
        isN1 ? apiRequest<EdtMetaResponse>('/edt/meta').catch(() => null) : Promise.resolve(null),
        isN1
          ? apiRequest<{ studentStats?: FlaggedCandidate[] }>('/presences/summary').catch(
              () => null
            )
          : Promise.resolve(null),
      ]);

      const items = exRes.exclusions ?? exRes.decisions ?? [];
      setExclusions(Array.isArray(items) ? items : []);

      if (isN1) {
        const stList = Array.isArray(meta?.etudiants) ? meta.etudiants : [];
        const modList = Array.isArray(meta?.modules) ? meta.modules : [];
        setStudents(stList);
        setModules(modList);
        setPropStudentId((prev) => prev || stList[0]?.id || '');
        setPropModuleId((prev) => prev || modList[0]?.id || '');
        const flagged = (sumRes?.studentStats ?? []).filter((s) => s.thresholdExceeded);
        setFlaggedCandidates(flagged);
      }
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : c.errorGeneric);
    } finally {
      setLoading(false);
    }
  }, [isN1, isN3, c.errorGeneric, showToast]);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      await fetchData();
    })();
    return () => {
      active = false;
    };
  }, [fetchData, effectiveRole, effectiveUserId]);

  async function handleProposeExclusion() {
    if (!propStudentId || !propModuleId || proposing) return;
    setProposing(true);
    try {
      await apiRequest('/exclusions', {
        method: 'POST',
        body: JSON.stringify({
          etudiant_id: propStudentId,
          module_id: propModuleId,
          avis_motive: propAvis.trim() || c.defaultReferReason,
        }),
      });
      setPropAvis('');
      setShowProposeSheet(false);
      showToast('success', c.proposeSuccess);
      await fetchData();
      onDataChanged?.();
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : c.errorGeneric);
    } finally {
      setProposing(false);
    }
  }

  async function handleChefReview(
    item: ExclusionItem,
    decision: 'ACCEPT_JUSTIFICATIONS' | 'ESCALATE_TO_DEAN'
  ) {
    setBusyId(item.id);
    try {
      const comment = (notes[item.id] || '').trim();
      const fallbackMotif =
        item.motif ||
        `${item.nb_absences_non_justifiees}/${item.max_absences_non_justifiees ?? 3} NJ`;
      await apiRequest(`/exclusions/${encodeURIComponent(item.id)}/chef-review`, {
        method: 'PATCH',
        body: JSON.stringify({
          decision,
          avis_motive: comment || (decision === 'ESCALATE_TO_DEAN' ? fallbackMotif : ''),
          commentaire_decision: comment,
        }),
      });
      showToast(
        'success',
        decision === 'ACCEPT_JUSTIFICATIONS' ? c.chefAcceptSuccess : c.chefEscalateSuccess
      );
      await fetchData();
      onDataChanged?.();
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : c.errorGeneric);
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmDecision(
    item: ExclusionItem,
    statut: 'CONFIRMEE' | 'REFUSEE'
  ) {
    setBusyId(item.id);
    try {
      const res = await apiRequest<ConfirmExclusionResponse>(
        `/exclusions/${encodeURIComponent(item.id)}/confirm`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            statut,
            commentaire_decision: (notes[item.id] || '').trim(),
          }),
        }
      );

      if (res.modeDegrade) {
        showToast('warning', c.confirmDegraded);
      } else {
        showToast('success', c.confirmSuccess);
      }

      await fetchData();
      onDataChanged?.();
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : c.errorGeneric);
    } finally {
      setBusyId(null);
    }
  }

  async function handleDownloadPdf(exclusionId: string) {
    setDownloadingPdfId(exclusionId);
    try {
      await apiDownloadBlob(
        `/exclusions/${encodeURIComponent(exclusionId)}/pdf`,
        `decision-exclusion-${exclusionId}.pdf`
      );
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : c.errorGeneric);
    } finally {
      setDownloadingPdfId(null);
    }
  }

  async function handleRetrySync(exclusionId: string) {
    setRetryingId(exclusionId);
    try {
      const res = await apiRequest<ConfirmExclusionResponse>(
        `/exclusions/${encodeURIComponent(exclusionId)}/retry-sync`,
        { method: 'POST' }
      );
      if (res.modeDegrade) {
        showToast('warning', c.confirmDegraded);
      } else {
        showToast('success', c.confirmSuccess);
      }
      await fetchData();
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : c.errorGeneric);
    } finally {
      setRetryingId(null);
    }
  }

  const counts = useMemo(() => {
    const pendingChef = exclusions.filter((e) => e.statut === 'EN_ATTENTE_CHEF').length;
    const withDean = exclusions.filter((e) => e.statut === 'PROPOSEE').length;
    const confirmed = exclusions.filter((e) => e.statut === 'CONFIRMEE').length;
    const refused = exclusions.filter((e) => e.statut === 'REFUSEE').length;
    const exonere = exclusions.filter((e) => e.statut === 'EXONERE').length;
    return {
      pendingChef,
      withDean,
      confirmed,
      refused,
      done: confirmed + refused + exonere,
      dept: pendingChef + exonere,
      all: exclusions.length,
    };
  }, [exclusions]);

  const tabs: Array<{ key: TabKey; label: string; count: number }> = useMemo(() => {
    if (isN1) {
      return [
        { key: 'INBOX', label: c.tabInboxDept, count: counts.pendingChef },
        { key: 'WITH_DEAN', label: c.tabWithDean, count: counts.withDean },
        { key: 'DONE', label: c.tabDone, count: counts.done },
        { key: 'ALL', label: c.tabAll, count: counts.all },
      ];
    }
    if (canConfirmExclusions) {
      return [
        { key: 'INBOX', label: c.tabInboxDean, count: counts.withDean },
        { key: 'CONFIRMED', label: c.tabConfirmed, count: counts.confirmed },
        { key: 'REFUSED', label: c.tabRefused, count: counts.refused },
        { key: 'DEPT', label: c.tabDept, count: counts.dept },
      ];
    }
    return [{ key: 'ALL', label: c.tabAll, count: counts.all }];
  }, [isN1, canConfirmExclusions, c, counts]);

  const filteredExclusions = useMemo(() => {
    if (activeTab === 'ALL') return exclusions;
    if (activeTab === 'INBOX') {
      if (isN1) return exclusions.filter((e) => e.statut === 'EN_ATTENTE_CHEF');
      if (canConfirmExclusions) return exclusions.filter((e) => e.statut === 'PROPOSEE');
      return exclusions;
    }
    if (activeTab === 'WITH_DEAN') return exclusions.filter((e) => e.statut === 'PROPOSEE');
    if (activeTab === 'CONFIRMED') return exclusions.filter((e) => e.statut === 'CONFIRMEE');
    if (activeTab === 'REFUSED') return exclusions.filter((e) => e.statut === 'REFUSEE');
    if (activeTab === 'DONE') {
      return exclusions.filter(
        (e) => e.statut === 'CONFIRMEE' || e.statut === 'REFUSEE' || e.statut === 'EXONERE'
      );
    }
    if (activeTab === 'DEPT') {
      return exclusions.filter(
        (e) => e.statut === 'EN_ATTENTE_CHEF' || e.statut === 'EXONERE'
      );
    }
    return exclusions;
  }, [exclusions, activeTab, isN1, canConfirmExclusions]);

  const hasActionableInView = useMemo(
    () =>
      filteredExclusions.some(
        (item) =>
          (isN1 && item.statut === 'EN_ATTENTE_CHEF') ||
          (canConfirmExclusions && item.statut === 'PROPOSEE')
      ),
    [filteredExclusions, isN1, canConfirmExclusions]
  );

  const headerTitle = isN1 ? c.titleDept : canConfirmExclusions ? c.titleDean : c.titleDefault;

  return (
    <section className="space-y-4">
      {/* Minimal Apple Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#EAF6EE] text-[#00752E]">
            {isN1 ? <Building2 className="h-5 w-5" /> : <Landmark className="h-5 w-5" />}
          </div>
          <h2 className="truncate text-lg font-bold tracking-tight text-[#1D1D1F] sm:text-xl">
            {headerTitle}
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            disabled={loading}
            onClick={() => {
              setLoading(true);
              void fetchData();
            }}
            aria-label="Refresh"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E5E5EA] bg-white text-[#1D1D1F] transition-colors hover:bg-[#F5F5F7] cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </motion.button>

          {isN1 && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => setShowProposeSheet((prev) => !prev)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#00752E] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#005C24] cursor-pointer"
            >
              {showProposeSheet ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              <span>{showProposeSheet ? c.cancel : c.referBtn}</span>
            </motion.button>
          )}
        </div>
      </div>

      {/* Swipe-to-dismiss Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            drag="x"
            dragConstraints={{ left: -120, right: 120 }}
            dragSnapToOrigin
            onDragEnd={(_, info) => {
              if (Math.abs(info.offset.x) > 60) setToast(null);
            }}
            role="status"
            className={`flex cursor-grab items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-semibold active:cursor-grabbing ${
              toast.type === 'success'
                ? 'border-[#00752E]/25 bg-[#EAF6EE] text-[#00752E]'
                : toast.type === 'warning'
                  ? 'border-[#D97706]/30 bg-[#FEF3C7] text-[#92400E]'
                  : 'border-[#DC220B]/25 bg-[#FDECEB] text-[#AC1300]'
            }`}
          >
            <div className="flex items-center gap-2">
              {toast.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              )}
              <span>{toast.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="rounded-full p-1 opacity-70 hover:opacity-100 cursor-pointer"
              aria-label="Close"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* N1 Quick Manual Referral Sheet with Slide-to-Send */}
      <AnimatePresence>
        {isN1 && showProposeSheet && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22 }}
            className="overflow-hidden"
          >
            <div className="rounded-3xl border border-[#E5E5EA] bg-white p-4 space-y-3 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
              {flaggedCandidates.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#AC1300]">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{c.flaggedQuickPick}</span>
                  </span>
                  {flaggedCandidates.slice(0, 5).map((fc) => (
                    <button
                      key={`${fc.etudiant_id}-${fc.module_id}`}
                      type="button"
                      onClick={() => {
                        setPropStudentId(fc.etudiant_id);
                        setPropModuleId(fc.module_id);
                        setPropAvis(
                          `${fc.module_code} (${fc.absentCount}/3 · ${fc.totalAbsencesCount}/5)`
                        );
                      }}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                        propStudentId === fc.etudiant_id && propModuleId === fc.module_id
                          ? 'bg-[#DC220B] text-white'
                          : 'bg-[#FDECEB] text-[#AC1300] hover:bg-[#DC220B] hover:text-white'
                      }`}
                    >
                      {fc.etudiant_nom} · {fc.module_code}
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <select
                  aria-label={c.studentLabel}
                  value={propStudentId}
                  onChange={(e) => setPropStudentId(e.target.value)}
                  className="w-full rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2.5 text-xs font-medium text-[#1D1D1F] focus:border-[#00752E] focus:bg-white focus:outline-none"
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nom_complet}
                    </option>
                  ))}
                </select>

                <select
                  aria-label={c.moduleLabel}
                  value={propModuleId}
                  onChange={(e) => setPropModuleId(e.target.value)}
                  className="w-full rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2.5 text-xs font-medium text-[#1D1D1F] focus:border-[#00752E] focus:bg-white focus:outline-none"
                >
                  {modules.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} — {m.intitule || m.nom || m.code}
                    </option>
                  ))}
                </select>
              </div>

              <input
                type="text"
                value={propAvis}
                onChange={(e) => setPropAvis(e.target.value)}
                placeholder={c.reasonPlaceholder}
                className="w-full rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-2.5 text-xs text-[#1D1D1F] placeholder:text-[#6E6E73] focus:border-[#00752E] focus:bg-white focus:outline-none"
              />

              <SlideToReferControl
                label={c.slideToRefer}
                disabled={!propStudentId || !propModuleId}
                busy={proposing}
                onTrigger={() => void handleProposeExclusion()}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Apple Segmented Control */}
      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar rounded-2xl bg-[#F5F5F7] p-1 border border-[#E5E5EA]">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`relative flex-1 min-w-max inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                isActive ? 'text-[#1D1D1F]' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="exclusion-segment-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-xl bg-white shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
                />
              )}
              <span className="relative z-10">{tab.label}</span>
              {tab.count > 0 && (
                <span
                  dir="ltr"
                  className={`relative z-10 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                    tab.key === 'INBOX'
                      ? 'bg-[#DC220B] text-white'
                      : 'bg-[#E5E5EA] text-[#1D1D1F]'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Subtle Single Gesture Hint when actionable cards exist */}
      {hasActionableInView && (
        <div className="flex items-center justify-center gap-2 text-[11px] font-medium text-[#6E6E73]">
          <ChevronLeft className="h-3.5 w-3.5 opacity-60" />
          <span>{isN1 ? c.swipeHintDept : c.swipeHintDean}</span>
          <ChevronRight className="h-3.5 w-3.5 opacity-60" />
        </div>
      )}

      {/* Cards Stack */}
      {loading ? (
        <div className="rounded-3xl border border-[#E5E5EA] bg-white p-10 text-center text-xs text-[#6E6E73]">
          {c.loading}
        </div>
      ) : filteredExclusions.length === 0 ? (
        <div className="rounded-3xl border border-[#E5E5EA] bg-white p-10 text-center space-y-2">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EAF6EE] text-[#00752E]">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <p className="text-xs font-medium text-[#6E6E73]">
            {activeTab === 'INBOX' ? c.emptyInbox : c.emptyList}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          <AnimatePresence initial={false}>
            {filteredExclusions.map((item) => (
              <SwipeableExclusionCard
                key={item.id}
                item={item}
                lang={lang}
                isRtl={isRtl}
                canActDept={isN1 && item.statut === 'EN_ATTENTE_CHEF'}
                canActDean={canConfirmExclusions && item.statut === 'PROPOSEE'}
                canDownloadPdf={canDownloadPdf}
                busy={busyId === item.id}
                downloadingPdf={downloadingPdfId === item.id}
                retryingSync={retryingId === item.id}
                noteValue={notes[item.id] ?? ''}
                onNoteChange={(val) =>
                  setNotes((prev) => ({ ...prev, [item.id]: val }))
                }
                onDeptAction={(dec) => void handleChefReview(item, dec)}
                onDeanAction={(st) => void handleConfirmDecision(item, st)}
                onDownloadPdf={() => void handleDownloadPdf(item.id)}
                onRetrySync={() => void handleRetrySync(item.id)}
              />
            ))}
          </AnimatePresence>
        </div>
      )}
    </section>
  );
}
