'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileDown,
  FilePlus2,
  History,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  XCircle,
} from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { Lang } from '@/i18n/dictionaries';
import { ApiError, apiDownloadBlob, apiRequest } from '@/lib/api';
import { StatusBadge } from '@/components/ui/StatusBadge';

export interface W3ExclusionsAuditPanelProps {
  userId?: string;
  userRole?: string;
  onDataChanged?: () => void;
}

interface TimelineStep {
  step: string;
  label: string;
  status: 'completed' | 'current' | 'rejected' | 'upcoming';
  date: string | null;
  actor?: string | null;
}

interface ExclusionItem {
  id: string;
  etudiant_id: string;
  module_id: string;
  etudiant_nom: string;
  etudiant_matricule: string | null;
  module_code: string;
  module_nom: string;
  taux_absence_pct: number;
  nb_absences_non_justifiees: number;
  nb_total_seances: number;
  statut: 'PROPOSEE' | 'CONFIRMEE' | 'REFUSEE' | string;
  motif: string | null;
  commentaire_decision: string | null;
  pdf_verification_code: string | null;
  progres_synced: boolean;
  date_proposition: string;
  date_decision: string | null;
  timeline: TimelineStep[];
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

interface AuditLogItem {
  id: string;
  entite_type: string;
  entite_id: string;
  action: string;
  acteur_nom: string | null;
  acteur_role: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
}

interface AuditResponse {
  count: number;
  audit_logs?: AuditLogItem[];
  logs?: AuditLogItem[];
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

type NormalizedRole =
  | 'A1_ETUDIANT'
  | 'A2_ENSEIGNANT'
  | 'A3_ATS'
  | 'N1_CHEF_DEPT'
  | 'N2_DOYEN'
  | 'N3_RECTORAT';

function normalizeRole(raw?: string | null): NormalizedRole {
  const val = (raw || '').trim().toUpperCase();
  if (val === 'N1' || val === 'N1_CHEF_DEPT') return 'N1_CHEF_DEPT';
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

function formatDateTime(iso: string | null | undefined, lang: Lang): string {
  if (!iso) return '—';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso;
  const locale = lang === 'ar' ? 'ar-DZ' : lang === 'en' ? 'en-GB' : 'fr-FR';
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ts));
}

const STEP_LABELS: Record<Lang, Record<string, string>> = {
  ar: {
    PROPOSITION_N1: 'اقتراح رئيس القسم (N1)',
    DECISION_N2: 'قرار العميد (N2)',
    SYNC_PROGRES: 'مزامنة PROGRES',
  },
  fr: {
    PROPOSITION_N1: 'Proposition Chef Dépt (N1)',
    DECISION_N2: 'Décision Doyen (N2)',
    SYNC_PROGRES: 'Synchronisation PROGRES',
  },
  en: {
    PROPOSITION_N1: 'Dept Head Proposal (N1)',
    DECISION_N2: 'Dean Decision (N2)',
    SYNC_PROGRES: 'PROGRES Sync',
  },
};

const COPY: Record<
  Lang,
  {
    badge: string;
    heading: string;
    subheading: string;
    refresh: string;
    proposeBtn: string;
    cancel: string;
    proposeTitle: string;
    studentField: string;
    moduleField: string;
    avisField: string;
    avisPlaceholder: string;
    submitPropose: string;
    submitting: string;
    proposeSuccess: string;
    confirmSuccess: string;
    confirmDegraded: string;
    loading: string;
    emptyExclusions: string;
    absenceRate: string;
    unjustified: string;
    motifLabel: string;
    decisionCommentLabel: string;
    progresSynced: string;
    progresPending: string;
    syncTitle: string;
    syncPendingLabel: string;
    syncReceivedLabel: string;
    syncRetry: string;
    syncRetrying: string;
    syncOffline: string;
    syncAllGood: string;
    statusProposed: string;
    statusConfirmed: string;
    statusRefused: string;
    downloadPdf: string;
    downloadingPdf: string;
    verifyLinkLabel: string;
    deanDecisionBox: string;
    deanCommentPlaceholder: string;
    confirmBtn: string;
    refuseBtn: string;
    auditTitle: string;
    auditSubtitle: string;
    auditRestricted: string;
    allEntities: string;
    emptyAudit: string;
    errorGeneric: string;
  }
> = {
  ar: {
    badge: 'W3 · الإقصاءات وسجل التدقيق',
    heading: 'مسار قرارات الإقصاء وسجل التدقيق',
    subheading:
      'سير عمل ثلاثي المراحل (اقتراح رئيس القسم ← قرار العميد ← مزامنة PROGRES) مع شهادة PDF قابلة للتحقق العمومي.',
    refresh: 'تحديث',
    proposeBtn: 'اقتراح إقصاء (N1)',
    cancel: 'إلغاء',
    proposeTitle: 'تقديم اقتراح إقصاء بيداغوجي جديد (N1)',
    studentField: 'الطالب',
    moduleField: 'المقياس',
    avisField: 'الرأي المعلّل',
    avisPlaceholder: 'تجاوز عتبة الغيابات غير المبررة في الأعمال الموجهة...',
    submitPropose: 'إرسال الاقتراح للعميد',
    submitting: 'جاري الحفظ...',
    proposeSuccess: 'تم تسجيل اقتراح الإقصاء وإرساله للعميد.',
    confirmSuccess: 'تم البت في قرار الإقصاء ومزامنته بنجاح.',
    confirmDegraded:
      'تم حفظ القرار وإصدار رمز التحقق، لكن PROGRES غير متصل حالياً (وضع متدهور).',
    loading: 'جاري تحميل قرارات الإقصاء...',
    emptyExclusions: 'لا توجد قرارات أو اقتراحات إقصاء مسجلة حالياً.',
    absenceRate: 'نسبة الغياب',
    unjustified: 'غير مبررة',
    motifLabel: 'السبب المعلّل',
    decisionCommentLabel: 'تعليق العميد',
    progresSynced: 'تمت المزامنة مع PROGRES',
    progresPending: 'بانتظار مزامنة PROGRES',
    syncTitle: 'مزامنة حالات الغياب النهائية مع PROGRES',
    syncPendingLabel: 'حالة في انتظار إعادة المحاولة',
    syncReceivedLabel: 'رسالة استلمتها البيئة التجريبية',
    syncRetry: 'إعادة المحاولة',
    syncRetrying: 'جارٍ إعادة المحاولة...',
    syncOffline: 'PROGRES غير متصل: الحالات محفوظة وستُعاد المحاولة تلقائياً عند عودته.',
    syncAllGood: 'كل حالات الغياب النهائية تمت مزامنتها دون تكرار.',
    statusProposed: 'مقترح (N1)',
    statusConfirmed: 'مؤكّد (N2)',
    statusRefused: 'مرفوض (N2)',
    downloadPdf: 'تحميل قرار PDF',
    downloadingPdf: 'جاري التحميل...',
    verifyLinkLabel: 'تحقق عمومي',
    deanDecisionBox: 'بتّ العميد (N2)',
    deanCommentPlaceholder: 'ملاحظات قرار العميد (اختياري)...',
    confirmBtn: 'تأكيد الإقصاء',
    refuseBtn: 'رفض الاقتراح',
    auditTitle: 'سجل التدقيق غير القابل للتعديل (Audit Trail)',
    auditSubtitle: 'تتبّع فوري للعمليات البيداغوجية والأمنية — متاح للحوكمة فقط.',
    auditRestricted: 'سجل التدقيق الشامل مخصص لأدوار الحوكمة (N1 / N2 / N3).',
    allEntities: 'الكل',
    emptyAudit: 'لا توجد سجلات تدقيق مطابقة.',
    errorGeneric: 'تعذّر تنفيذ العملية.',
  },
  fr: {
    badge: 'W3 · EXCLUSIONS & AUDIT',
    heading: 'Workflow d’Exclusions & Journal d’Audit',
    subheading:
      'Chaîne de décision en 3 étapes (Proposition N1 → Décision Doyen N2 → Synchro PROGRES) avec PDF officiel et QR vérifiable.',
    refresh: 'Actualiser',
    proposeBtn: 'Proposer une exclusion (N1)',
    cancel: 'Annuler',
    proposeTitle: 'Nouvelle proposition d’exclusion pédagogique (N1)',
    studentField: 'Étudiant',
    moduleField: 'Module',
    avisField: 'Avis motivé',
    avisPlaceholder: 'Dépassement du seuil d’absences non justifiées...',
    submitPropose: 'Soumettre au Doyen',
    submitting: 'Envoi...',
    proposeSuccess: 'Proposition d’exclusion enregistrée et transmise au Doyen.',
    confirmSuccess: 'Décision du Doyen enregistrée et synchronisée.',
    confirmDegraded:
      'Décision confirmée avec code QR généré, mais PROGRES est hors ligne (mode dégradé).',
    loading: 'Chargement des décisions d’exclusion...',
    emptyExclusions: 'Aucune décision d’exclusion enregistrée pour ce périmètre.',
    absenceRate: 'Taux d’absence',
    unjustified: 'non justifiées',
    motifLabel: 'Avis motivé',
    decisionCommentLabel: 'Décision Doyen',
    progresSynced: 'PROGRES synchronisé',
    progresPending: 'Synchro PROGRES en attente',
    syncTitle: 'Synchronisation des absences finales vers PROGRES',
    syncPendingLabel: 'cas en attente de réessai',
    syncReceivedLabel: 'message(s) reçu(s) par l’environnement de test',
    syncRetry: 'Réessayer',
    syncRetrying: 'Nouvelle tentative...',
    syncOffline: 'PROGRES hors ligne : les cas sont conservés et seront réessayés dès son retour.',
    syncAllGood: 'Toutes les absences finales sont synchronisées, sans doublon.',
    statusProposed: 'PROPOSÉE (N1)',
    statusConfirmed: 'CONFIRMÉE (N2)',
    statusRefused: 'REFUSÉE (N2)',
    downloadPdf: 'Télécharger PDF',
    downloadingPdf: 'Génération PDF...',
    verifyLinkLabel: 'Vérifier',
    deanDecisionBox: 'Décision du Doyen (N2)',
    deanCommentPlaceholder: 'Commentaire officiel du Doyen (optionnel)...',
    confirmBtn: 'Confirmer l’exclusion',
    refuseBtn: 'Refuser la proposition',
    auditTitle: 'Journal d’Audit Immuable (Governance Feed)',
    auditSubtitle: 'Traçabilité en temps réel des actions critiques — réservé N1/N2/N3.',
    auditRestricted: 'Le journal d’audit complet est réservé à la gouvernance (N1 / N2 / N3).',
    allEntities: 'Tous',
    emptyAudit: 'Aucune entrée d’audit pour ce filtre.',
    errorGeneric: 'Erreur lors du traitement de la requête.',
  },
  en: {
    badge: 'W3 · EXCLUSIONS & AUDIT',
    heading: 'Exclusions Workflow & Immutable Audit Trail',
    subheading:
      '3-step governance pipeline (N1 Proposal → N2 Dean Decision → PROGRES Sync) with verifiable PDF certificates.',
    refresh: 'Refresh',
    proposeBtn: 'Propose Exclusion (N1)',
    cancel: 'Cancel',
    proposeTitle: 'New Pedagogical Exclusion Proposal (N1)',
    studentField: 'Student',
    moduleField: 'Module',
    avisField: 'Reasoned Opinion',
    avisPlaceholder: 'Exceeded maximum unjustified absence threshold...',
    submitPropose: 'Submit to Dean',
    submitting: 'Submitting...',
    proposeSuccess: 'Exclusion proposal saved and routed to the Dean.',
    confirmSuccess: 'Dean decision recorded and synchronized.',
    confirmDegraded:
      'Decision confirmed with verification code, but PROGRES is offline (degraded mode).',
    loading: 'Loading exclusion decisions...',
    emptyExclusions: 'No exclusion decisions found for your scope.',
    absenceRate: 'Absence Rate',
    unjustified: 'unjustified',
    motifLabel: 'Motif',
    decisionCommentLabel: 'Dean Comment',
    progresSynced: 'PROGRES Synced',
    progresPending: 'PROGRES Sync Pending',
    syncTitle: 'Final absence sync to PROGRES',
    syncPendingLabel: 'case(s) awaiting retry',
    syncReceivedLabel: 'message(s) received by the test environment',
    syncRetry: 'Retry',
    syncRetrying: 'Retrying...',
    syncOffline: 'PROGRES offline: cases are kept and retried automatically when it comes back.',
    syncAllGood: 'All final absences are synced, without duplicates.',
    statusProposed: 'PROPOSED (N1)',
    statusConfirmed: 'CONFIRMED (N2)',
    statusRefused: 'REFUSED (N2)',
    downloadPdf: 'Download PDF',
    downloadingPdf: 'Generating PDF...',
    verifyLinkLabel: 'Verify',
    deanDecisionBox: 'Dean Decision (N2)',
    deanCommentPlaceholder: 'Optional official Dean comment...',
    confirmBtn: 'Confirm Exclusion',
    refuseBtn: 'Refuse Proposal',
    auditTitle: 'Immutable Audit Trail',
    auditSubtitle: 'Live governance event stream — restricted to N1, N2, and N3.',
    auditRestricted: 'Full audit trail is restricted to governance roles (N1 / N2 / N3).',
    allEntities: 'All',
    emptyAudit: 'No audit logs match this filter.',
    errorGeneric: 'Unable to complete the request.',
  },
};

export function W3ExclusionsAuditPanel({
  userId,
  userRole,
  onDataChanged,
}: W3ExclusionsAuditPanelProps) {
  const { lang } = useLanguage();
  const c = COPY[lang];

  const stored = useMemo(() => readStoredUser(), []);
  const effectiveUserId = userId || stored.id || '';
  const effectiveRole = normalizeRole(userRole || stored.role);

  const isN1 = effectiveRole === 'N1_CHEF_DEPT';
  const isN2 = effectiveRole === 'N2_DOYEN';
  const isGovernance =
    effectiveRole === 'N1_CHEF_DEPT' ||
    effectiveRole === 'N2_DOYEN' ||
    effectiveRole === 'N3_RECTORAT';
  const canDownloadPdf =
    isGovernance || effectiveRole === 'A1_ETUDIANT';

  const [exclusions, setExclusions] = useState<ExclusionItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [students, setStudents] = useState<MetaStudent[]>([]);
  const [modules, setModules] = useState<MetaModule[]>([]);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [degradedWarning, setDegradedWarning] = useState<string | null>(null);

  // N1 propose exclusion form
  const [showProposeForm, setShowProposeForm] = useState(false);
  const [propStudentId, setPropStudentId] = useState('');
  const [propModuleId, setPropModuleId] = useState('');
  const [propAvis, setPropAvis] = useState('');
  const [proposing, setProposing] = useState(false);

  // N2 decision comments per exclusion id
  const [decisionComments, setDecisionComments] = useState<Record<string, string>>({});
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [downloadingPdfId, setDownloadingPdfId] = useState<string | null>(null);

  // Audit filter
  const [entityFilter, setEntityFilter] = useState<string>('ALL');

  // P-08: PROGRES final-absence synchronization state
  const [progresSync, setProgresSync] = useState<{
    pendingCount: number;
    receivedCount: number;
    progressOffline: boolean;
  } | null>(null);
  const [retryingProgres, setRetryingProgres] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const exRes = await apiRequest<ExclusionsResponse>('/exclusions');
      const items = exRes.exclusions ?? exRes.decisions ?? [];
      setExclusions(Array.isArray(items) ? items : []);

      // CRITICAL: ONLY call /audit if userRole is governance (N1 / N2 / N3)
      if (isGovernance) {
        try {
          const auditRes = await apiRequest<AuditResponse>('/audit');
          const logs = auditRes.audit_logs ?? auditRes.logs ?? [];
          setAuditLogs(Array.isArray(logs) ? logs : []);
        } catch {
          setAuditLogs([]);
        }

        try {
          const syncState = await apiRequest<{
            pendingCount: number;
            receivedCount: number;
            progressOffline: boolean;
          }>('/progres/sync');
          setProgresSync(syncState);
        } catch {
          setProgresSync(null);
        }
      } else {
        setAuditLogs([]);
        setProgresSync(null);
      }

      if (isN1) {
        try {
          const meta = await apiRequest<EdtMetaResponse>('/edt/meta');
          const stList = Array.isArray(meta?.etudiants) ? meta.etudiants : [];
          const modList = Array.isArray(meta?.modules) ? meta.modules : [];
          setStudents(stList);
          setModules(modList);
          setPropStudentId((prev) => prev || stList[0]?.id || '');
          setPropModuleId((prev) => prev || modList[0]?.id || '');
        } catch {
          // Non-fatal
        }
      }

      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : c.errorGeneric);
    } finally {
      setLoading(false);
    }
  }, [isGovernance, isN1, c.errorGeneric]);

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

  async function handleRetryProgresSync() {
    setRetryingProgres(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setDegradedWarning(null);
    try {
      const res = await apiRequest<{ sent: number; failed: number; remaining: number }>(
        '/progres/sync/retry',
        { method: 'POST' }
      );
      if (res.remaining > 0) {
        setDegradedWarning(c.syncOffline);
      } else if (res.sent > 0) {
        setSuccessMsg(c.syncAllGood);
      }
      const syncState = await apiRequest<{
        pendingCount: number;
        receivedCount: number;
        progressOffline: boolean;
      }>('/progres/sync');
      setProgresSync(syncState);
      await fetchData();
      onDataChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : c.errorGeneric);
    } finally {
      setRetryingProgres(false);
    }
  }

  async function handleProposeExclusion(e: React.FormEvent) {
    e.preventDefault();
    if (!propStudentId || !propModuleId || !propAvis.trim()) return;
    setProposing(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setDegradedWarning(null);

    try {
      await apiRequest('/exclusions', {
        method: 'POST',
        body: JSON.stringify({
          etudiant_id: propStudentId,
          module_id: propModuleId,
          avis_motive: propAvis.trim(),
        }),
      });
      setPropAvis('');
      setShowProposeForm(false);
      setSuccessMsg(c.proposeSuccess);
      await fetchData();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : c.errorGeneric);
    } finally {
      setProposing(false);
    }
  }

  async function handleConfirmDecision(
    exclusionId: string,
    statut: 'CONFIRMEE' | 'REFUSEE'
  ) {
    setConfirmingId(exclusionId);
    setErrorMsg(null);
    setSuccessMsg(null);
    setDegradedWarning(null);

    try {
      const res = await apiRequest<ConfirmExclusionResponse>(
        `/exclusions/${encodeURIComponent(exclusionId)}/confirm`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            statut,
            commentaire_decision: (decisionComments[exclusionId] || '').trim(),
          }),
        }
      );

      if (res.modeDegrade) {
        setDegradedWarning(c.confirmDegraded);
      } else {
        setSuccessMsg(c.confirmSuccess);
      }

      await fetchData();
      onDataChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : c.errorGeneric);
    } finally {
      setConfirmingId(null);
    }
  }

  async function handleDownloadPdf(exclusionId: string) {
    setDownloadingPdfId(exclusionId);
    setErrorMsg(null);
    try {
      await apiDownloadBlob(
        `/exclusions/${encodeURIComponent(exclusionId)}/pdf`,
        `decision-exclusion-${exclusionId}.pdf`
      );
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : c.errorGeneric);
    } finally {
      setDownloadingPdfId(null);
    }
  }

  function getStatutBadge(statut: string): { variant: 'green' | 'orange' | 'red'; label: string } {
    if (statut === 'CONFIRMEE') return { variant: 'red', label: c.statusConfirmed };
    if (statut === 'REFUSEE') return { variant: 'green', label: c.statusRefused };
    return { variant: 'orange', label: c.statusProposed };
  }

  const entityTypes = useMemo(() => {
    const set = new Set<string>();
    for (const log of auditLogs) {
      if (log.entite_type) set.add(log.entite_type.toUpperCase());
    }
    return Array.from(set);
  }, [auditLogs]);

  const filteredAuditLogs = useMemo(() => {
    if (entityFilter === 'ALL') return auditLogs;
    return auditLogs.filter(
      (log) => log.entite_type.toUpperCase() === entityFilter
    );
  }, [auditLogs, entityFilter]);

  return (
    <section className="rounded-3xl border border-[#E5E5EA] bg-white p-4 sm:p-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#00752E]">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>{c.badge}</span>
          </div>
          <h2 className="mt-1 text-lg font-bold text-[#1D1D1F] sm:text-xl">{c.heading}</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-[#6E6E73] sm:text-sm">
            {c.subheading}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              setLoading(true);
              void fetchData();
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1.5 text-xs font-medium text-[#1D1D1F] transition-colors hover:bg-white cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{c.refresh}</span>
          </button>

          {isN1 && (
            <button
              type="button"
              onClick={() => setShowProposeForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#00752E] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#005C24] cursor-pointer"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              <span>{showProposeForm ? c.cancel : c.proposeBtn}</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banners */}
      {successMsg && (
        <div
          role="status"
          className="mt-4 flex items-center gap-2 rounded-2xl border border-[#00752E]/25 bg-[#EAF6EE] p-3.5 text-xs font-medium text-[#00752E]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {degradedWarning && (
        <div
          role="status"
          className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#D97706]/35 bg-[#FEF3C7] p-3.5 text-xs font-medium text-[#92400E]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
          <span>{degradedWarning}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="mt-4 flex items-center gap-2 rounded-2xl border border-[#DC220B]/25 bg-[#FDECEB] p-3.5 text-xs font-medium text-[#AC1300]"
        >
          <ShieldAlert className="h-4 w-4 shrink-0 text-[#DC220B]" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* P-08: PROGRES absence-case synchronization */}
      {isGovernance && progresSync && (
        <div className="mt-4 rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EEF2FF] text-[#4338CA]">
                <RefreshCw className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#1D1D1F]">{c.syncTitle}</div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#6E6E73]">
                  <span className="font-mono font-semibold text-[#1D1D1F]">
                    {progresSync.pendingCount}
                  </span>
                  <span>{c.syncPendingLabel}</span>
                  <span>·</span>
                  <span className="font-mono font-semibold text-[#1D1D1F]">
                    {progresSync.receivedCount}
                  </span>
                  <span>{c.syncReceivedLabel}</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleRetryProgresSync()}
              disabled={retryingProgres || progresSync.pendingCount === 0}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#1D1D1F] transition-colors hover:border-[#00752E]/40 hover:text-[#00752E] disabled:opacity-50"
            >
              {retryingProgres ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              <span>{retryingProgres ? c.syncRetrying : c.syncRetry}</span>
            </button>
          </div>

          {progresSync.progressOffline && (
            <p className="mt-2 flex items-start gap-1.5 text-[11px] font-medium text-[#92400E]">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{c.syncOffline}</span>
            </p>
          )}
        </div>
      )}

      {/* N1 Propose Exclusion Form */}
      {isN1 && showProposeForm && (
        <form
          onSubmit={(e) => void handleProposeExclusion(e)}
          className="mt-4 rounded-2xl border border-[#00752E]/25 bg-[#F5F5F7] p-4 space-y-3"
        >
          <div className="text-sm font-bold text-[#1D1D1F]">{c.proposeTitle}</div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#1D1D1F]">{c.studentField}</span>
              <select
                value={propStudentId}
                onChange={(e) => setPropStudentId(e.target.value)}
                required
                className="w-full rounded-xl border border-[#E5E5EA] bg-white px-3 py-2 text-xs text-[#1D1D1F] focus:border-[#00752E] focus:outline-none"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nom_complet} {s.matricule ? `(${s.matricule})` : ''}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[#1D1D1F]">{c.moduleField}</span>
              <select
                value={propModuleId}
                onChange={(e) => setPropModuleId(e.target.value)}
                required
                className="w-full rounded-xl border border-[#E5E5EA] bg-white px-3 py-2 text-xs text-[#1D1D1F] focus:border-[#00752E] focus:outline-none"
              >
                {modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.code} — {m.intitule || m.nom || m.code}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#1D1D1F]">{c.avisField}</span>
            <textarea
              rows={2}
              required
              value={propAvis}
              onChange={(e) => setPropAvis(e.target.value)}
              placeholder={c.avisPlaceholder}
              className="w-full rounded-xl border border-[#E5E5EA] bg-white px-3 py-2 text-xs text-[#1D1D1F] placeholder:text-[#6E6E73] focus:border-[#00752E] focus:outline-none"
            />
          </label>

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowProposeForm(false)}
              className="rounded-full border border-[#E5E5EA] bg-white px-4 py-1.5 text-xs font-medium text-[#6E6E73] cursor-pointer"
            >
              {c.cancel}
            </button>
            <button
              type="submit"
              disabled={proposing || !propStudentId || !propModuleId || !propAvis.trim()}
              className="rounded-full bg-[#00752E] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#005C24] cursor-pointer disabled:opacity-60"
            >
              {proposing ? c.submitting : c.submitPropose}
            </button>
          </div>
        </form>
      )}

      {/* Main Content Grid */}
      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Exclusions Column */}
        <div className={isGovernance ? 'space-y-3 lg:col-span-7' : 'space-y-3 lg:col-span-12'}>
          {loading ? (
            <div className="rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-6 text-center text-xs text-[#6E6E73]">
              {c.loading}
            </div>
          ) : exclusions.length === 0 ? (
            <div className="rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-6 text-center text-xs text-[#6E6E73]">
              {c.emptyExclusions}
            </div>
          ) : (
            exclusions.map((ex) => {
              const badge = getStatutBadge(ex.statut);
              const isConfirming = confirmingId === ex.id;
              const isDownloading = downloadingPdfId === ex.id;

              return (
                <article
                  key={ex.id}
                  className="rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-4 space-y-3.5"
                >
                  {/* Top Summary */}
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-[#1D1D1F] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                          {ex.module_code}
                        </span>
                        <StatusBadge variant={badge.variant} mono>
                          {badge.label}
                        </StatusBadge>
                        {ex.statut === 'CONFIRMEE' && (
                          <StatusBadge
                            variant={ex.progres_synced ? 'green' : 'orange'}
                            mono
                          >
                            {ex.progres_synced ? c.progresSynced : c.progresPending}
                          </StatusBadge>
                        )}
                      </div>

                      <h3 className="mt-2 text-sm font-bold text-[#1D1D1F] sm:text-base">
                        {ex.etudiant_nom}
                        {ex.etudiant_matricule && (
                          <span className="ms-2 font-mono text-xs font-normal text-[#6E6E73]">
                            #{ex.etudiant_matricule}
                          </span>
                        )}
                      </h3>
                      <p className="text-xs text-[#6E6E73]">{ex.module_nom}</p>
                    </div>

                    <div className="shrink-0 rounded-xl border border-[#E5E5EA] bg-white px-3 py-2 text-start sm:text-end">
                      <div className="text-[10px] font-medium uppercase tracking-wider text-[#6E6E73]">
                        {c.absenceRate}
                      </div>
                      <div className="font-mono text-base font-bold text-[#DC220B]">
                        {ex.taux_absence_pct}%
                      </div>
                      <div className="font-mono text-[10px] text-[#6E6E73]">
                        {ex.nb_absences_non_justifiees}/{ex.nb_total_seances} {c.unjustified}
                      </div>
                    </div>
                  </div>

                  {/* Motif & Dean Comment */}
                  {(ex.motif || ex.commentaire_decision) && (
                    <div className="space-y-1.5 rounded-xl border border-[#E5E5EA] bg-white p-3 text-xs">
                      {ex.motif && (
                        <div>
                          <span className="font-semibold text-[#1D1D1F]">{c.motifLabel}: </span>
                          <span className="text-[#6E6E73]">{ex.motif}</span>
                        </div>
                      )}
                      {ex.commentaire_decision && (
                        <div>
                          <span className="font-semibold text-[#1D1D1F]">
                            {c.decisionCommentLabel}:{' '}
                          </span>
                          <span className="text-[#6E6E73]">{ex.commentaire_decision}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 3-Step Timeline */}
                  <div className="rounded-xl border border-[#E5E5EA] bg-white p-3">
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      {(ex.timeline || []).map((step) => {
                        const localizedLabel =
                          STEP_LABELS[lang]?.[step.step] ?? step.label;
                        return (
                          <div
                            key={step.step}
                            className={`rounded-xl border p-2.5 ${
                              step.status === 'completed'
                                ? 'border-[#00752E]/25 bg-[#EAF6EE]/50'
                                : step.status === 'current'
                                  ? 'border-[#D97706]/30 bg-[#FEF3C7]/45'
                                  : step.status === 'rejected'
                                    ? 'border-[#DC220B]/25 bg-[#FDECEB]/60'
                                    : 'border-[#E5E5EA] bg-[#F5F5F7]/70'
                            }`}
                          >
                            <div className="flex items-center gap-1.5">
                              {step.status === 'completed' ? (
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#00752E]" />
                              ) : step.status === 'current' ? (
                                <Clock className="h-3.5 w-3.5 shrink-0 text-[#D97706]" />
                              ) : step.status === 'rejected' ? (
                                <XCircle className="h-3.5 w-3.5 shrink-0 text-[#DC220B]" />
                              ) : (
                                <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-[#6E6E73]/50 bg-white" />
                              )}
                              <span className="text-[11px] font-bold text-[#1D1D1F]">
                                {localizedLabel}
                              </span>
                            </div>
                            {step.actor && (
                              <div className="mt-1 truncate text-[10px] text-[#6E6E73]">
                                {step.actor}
                              </div>
                            )}
                            <div className="mt-0.5 font-mono text-[10px] text-[#6E6E73]">
                              {formatDateTime(step.date, lang)}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* N2 Dean Action Box */}
                  {isN2 && ex.statut === 'PROPOSEE' && (
                    <div className="rounded-xl border border-[#D97706]/30 bg-white p-3 space-y-2.5">
                      <div className="text-xs font-bold text-[#1D1D1F]">
                        {c.deanDecisionBox}
                      </div>
                      <input
                        type="text"
                        value={decisionComments[ex.id] ?? ''}
                        onChange={(e) =>
                          setDecisionComments((prev) => ({
                            ...prev,
                            [ex.id]: e.target.value,
                          }))
                        }
                        placeholder={c.deanCommentPlaceholder}
                        className="w-full rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-1.5 text-xs text-[#1D1D1F] placeholder:text-[#6E6E73] focus:border-[#00752E] focus:outline-none"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={isConfirming}
                          onClick={() => void handleConfirmDecision(ex.id, 'CONFIRMEE')}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#DC220B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#AC1300] cursor-pointer disabled:opacity-60"
                        >
                          <ShieldX className="h-3.5 w-3.5" />
                          <span>{c.confirmBtn}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isConfirming}
                          onClick={() => void handleConfirmDecision(ex.id, 'REFUSEE')}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#00752E]/35 bg-[#EAF6EE] px-3.5 py-1.5 text-xs font-semibold text-[#00752E] hover:bg-[#00752E] hover:text-white cursor-pointer disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>{c.refuseBtn}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Footer Actions: PDF Download & Public Verification Link */}
                  {(canDownloadPdf || ex.pdf_verification_code) && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      {canDownloadPdf && (
                        <button
                          type="button"
                          disabled={isDownloading}
                          onClick={() => void handleDownloadPdf(ex.id)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1D1D1F] transition-colors hover:border-[#00752E]/40 hover:bg-[#EAF6EE] cursor-pointer disabled:opacity-60"
                        >
                          <FileDown className="h-3.5 w-3.5 text-[#00752E]" />
                          <span>{isDownloading ? c.downloadingPdf : c.downloadPdf}</span>
                        </button>
                      )}

                      {ex.pdf_verification_code && (
                        <Link
                          href={`/verify/${encodeURIComponent(ex.pdf_verification_code)}`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#00752E]/25 bg-[#EAF6EE] px-3 py-1.5 font-mono text-[11px] font-semibold text-[#00752E] transition-colors hover:bg-[#00752E] hover:text-white"
                        >
                          <QrCode className="h-3.5 w-3.5" />
                          <span>{ex.pdf_verification_code}</span>
                          <span className="font-sans text-[10px] opacity-85">
                            · {c.verifyLinkLabel}
                          </span>
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      )}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>

        {/* Live Audit Trail Column (Governance Roles Only) */}
        {isGovernance ? (
          <div className="rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-4 lg:col-span-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#1D1D1F]">
                  <History className="h-4 w-4 text-[#00752E]" />
                  <span>{c.auditTitle}</span>
                </h3>
                <p className="mt-0.5 text-[11px] text-[#6E6E73]">{c.auditSubtitle}</p>
              </div>
              <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-[#1D1D1F] border border-[#E5E5EA]">
                {filteredAuditLogs.length}
              </span>
            </div>

            {/* Entity Filter */}
            <div className="mt-3 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              <button
                type="button"
                onClick={() => setEntityFilter('ALL')}
                className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium cursor-pointer ${
                  entityFilter === 'ALL'
                    ? 'border-[#00752E] bg-[#00752E] text-white'
                    : 'border-[#E5E5EA] bg-white text-[#6E6E73]'
                }`}
              >
                {c.allEntities}
              </button>
              {entityTypes.map((et) => (
                <button
                  key={et}
                  type="button"
                  onClick={() => setEntityFilter(et)}
                  className={`shrink-0 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium cursor-pointer ${
                    entityFilter === et
                      ? 'border-[#00752E] bg-[#00752E] text-white'
                      : 'border-[#E5E5EA] bg-white text-[#6E6E73]'
                  }`}
                >
                  {et}
                </button>
              ))}
            </div>

            {/* Feed */}
            <div className="mt-3 max-h-[540px] space-y-2 overflow-y-auto pe-1">
              {filteredAuditLogs.length === 0 ? (
                <div className="rounded-xl border border-[#E5E5EA] bg-white p-4 text-center text-xs text-[#6E6E73]">
                  {c.emptyAudit}
                </div>
              ) : (
                filteredAuditLogs.slice(0, 30).map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-[#E5E5EA] bg-white p-3 space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-mono text-[11px] font-bold text-[#00752E]">
                        {log.action}
                      </span>
                      <span className="rounded-full bg-[#F5F5F7] px-2 py-0.5 font-mono text-[10px] font-medium text-[#6E6E73]">
                        {log.entite_type}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-[#1D1D1F]">
                      <span className="font-medium truncate max-w-[200px]">
                        {log.acteur_nom || 'Système'}
                        {log.acteur_role ? ` · ${log.acteur_role}` : ''}
                      </span>
                      <span className="font-mono text-[10px] text-[#6E6E73]">
                        {formatDateTime(log.created_at, lang)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        ) : (
          <div className="lg:col-span-12 rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] px-4 py-3 text-xs text-[#6E6E73]">
            {c.auditRestricted}
          </div>
        )}
      </div>
    </section>
  );
}
