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
  delegatedPermissions?: string[];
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
  via_delegation?: boolean;
  delegated_from_nom?: string | null;
  delegated_from_role?: string | null;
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
    SIGNALEMENT_AUTO: 'بلوغ الحد (3 غير مبررة / 5 إجمالي)',
    REVISION_CHEF_N1: 'قرار رئيس القسم (N1)',
    DECISION_N2: 'مصادقة العميد (N2)',
    SYNC_PROGRES: 'مزامنة PROGRES',
  },
  fr: {
    SIGNALEMENT_AUTO: 'Seuil atteint (3 NJ / 5 Total)',
    REVISION_CHEF_N1: 'Examen Chef Dépt (N1)',
    DECISION_N2: 'Décision Doyen (N2)',
    SYNC_PROGRES: 'Synchronisation PROGRES',
  },
  en: {
    SIGNALEMENT_AUTO: 'Limit Reached (3 NJ / 5 Total)',
    REVISION_CHEF_N1: 'Dept Head Review (N1)',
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
    chefAcceptSuccess: string;
    chefEscalateSuccess: string;
    confirmSuccess: string;
    confirmDegraded: string;
    loading: string;
    emptyExclusions: string;
    absenceCountersLabel: string;
    unjustified: string;
    totalAbsLabel: string;
    justifiedShort: string;
    motifLabel: string;
    decisionCommentLabel: string;
    progresSynced: string;
    progresPending: string;
    statusPendingChef: string;
    statusExonere: string;
    statusProposed: string;
    statusConfirmed: string;
    statusRefused: string;
    filterAll: string;
    downloadPdf: string;
    downloadingPdf: string;
    verifyLinkLabel: string;
    chefReviewBox: string;
    chefCommentPlaceholder: string;
    chefAcceptBtn: string;
    chefEscalateBtn: string;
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
    badge: 'W3 · الإحالات والإقصاءات والتدقيق',
    heading: 'مسار الإحالة والإقصاء البيداغوجي',
    subheading:
      'رصيد مستقل لكل مادة: إحالة لرئيس القسم عند بلوغ 3 غير مبررة أو 5 غيابات في المادة ← قبول التبريرات أو إحالة للعميد للمصادقة أو الرفض.',
    refresh: 'تحديث',
    proposeBtn: 'إحالة مباشرة للعميد (N1)',
    cancel: 'إلغاء',
    proposeTitle: 'إحالة ملف طالب إلى العميد (N1)',
    studentField: 'الطالب',
    moduleField: 'المقياس',
    avisField: 'قرار رئيس القسم المعلّل',
    avisPlaceholder: 'رفض التبريرات بعد بلوغ 3 غيابات غير مبررة أو 5 غيابات إجمالاً...',
    submitPropose: 'إحالة إلى العميد',
    submitting: 'جاري الحفظ...',
    proposeSuccess: 'تمت إحالة الملف إلى العميد للبت النهائي.',
    chefAcceptSuccess: 'تم قبول تبريرات الطالب وتسوية الملف دون إحالة للعميد.',
    chefEscalateSuccess: 'تم رفض التبريرات وإحالة ملف الطالب إلى العميد.',
    confirmSuccess: 'تم تسجيل قرار العميد ومزامنته بنجاح.',
    confirmDegraded:
      'تم حفظ القرار وإصدار رمز التحقق، لكن PROGRES غير متصل حالياً (وضع متدهور).',
    loading: 'جاري تحميل ملفات الإحالة والإقصاء...',
    emptyExclusions: 'لا توجد ملفات إحالة أو قرارات إقصاء مسجلة حالياً.',
    absenceCountersLabel: 'رصيد الغيابات في المقياس',
    unjustified: 'غير مبرر',
    totalAbsLabel: 'في المقياس',
    justifiedShort: 'مبرر',
    motifLabel: 'تقرير / سبب الإحالة',
    decisionCommentLabel: 'قرار الإدارة',
    progresSynced: 'تمت المزامنة مع PROGRES',
    progresPending: 'بانتظار مزامنة PROGRES',
    statusPendingChef: 'محال لرئيس القسم (N1)',
    statusExonere: 'تبرير مقبول · مبرّأ (N1)',
    statusProposed: 'محال للعميد (N2)',
    statusConfirmed: 'إقصاء مصادق عليه (N2)',
    statusRefused: 'رفض المصادقة (N2)',
    filterAll: 'الكل',
    downloadPdf: 'تحميل قرار PDF',
    downloadingPdf: 'جاري التحميل...',
    verifyLinkLabel: 'تحقق عمومي',
    chefReviewBox: 'بتّ رئيس القسم في التبريرات (N1)',
    chefCommentPlaceholder: 'ملاحظة أو تعليل قرار رئيس القسم...',
    chefAcceptBtn: 'قبول التبريرات (تبرئة)',
    chefEscalateBtn: 'رفض التبريرات وإحالة للعميد',
    deanDecisionBox: 'مصادقة العميد على الإقصاء (N2)',
    deanCommentPlaceholder: 'تعليل قرار العميد (اختياري)...',
    confirmBtn: 'المصادقة على الإقصاء',
    refuseBtn: 'رفض المصادقة',
    auditTitle: 'سجل التدقيق الإداري غير القابل للتعديل (Admin Audit Log)',
    auditSubtitle: 'تتبّع فوري للعمليات البيداغوجية والتفويض — محصور في N2 و N3 فقط.',
    auditRestricted: 'سجل التدقيق الإداري (Admin Log) محصور حصرياً بدوري العميد (N2) ورئاسة الجامعة (N3).',
    allEntities: 'الكل',
    emptyAudit: 'لا توجد سجلات تدقيق مطابقة.',
    errorGeneric: 'تعذّر تنفيذ العملية.',
  },
  fr: {
    badge: 'W3 · TRANSFERS, EXCLUSIONS & AUDIT',
    heading: 'Circuit d’Assiduité & Décisions d’Exclusion',
    subheading:
      'Seuil 3 NJ ou 5 absences totales → Examen Chef de Département (N1) → Validation ou refus du Doyen (N2) + PROGRES.',
    refresh: 'Actualiser',
    proposeBtn: 'Transmettre au Doyen (N1)',
    cancel: 'Annuler',
    proposeTitle: 'Transmettre un dossier étudiant au Doyen (N1)',
    studentField: 'Étudiant',
    moduleField: 'Module',
    avisField: 'Avis motivé du Chef de Département',
    avisPlaceholder: 'Justificatifs non retenus après 3 absences NJ ou 5 absences totales...',
    submitPropose: 'Transmettre au Doyen',
    submitting: 'Envoi...',
    proposeSuccess: 'Dossier transmis au Doyen pour validation.',
    chefAcceptSuccess: 'Justificatifs acceptés : dossier régularisé sans transmission au Doyen.',
    chefEscalateSuccess: 'Justificatifs rejetés : dossier transmis au Doyen.',
    confirmSuccess: 'Décision du Doyen enregistrée et synchronisée.',
    confirmDegraded:
      'Décision confirmée avec code QR généré, mais PROGRES est hors ligne (mode dégradé).',
    loading: 'Chargement des dossiers d’exclusion...',
    emptyExclusions: 'Aucun dossier d’exclusion enregistré pour ce périmètre.',
    absenceCountersLabel: 'Compteurs d’absences',
    unjustified: 'NJ',
    totalAbsLabel: 'Total',
    justifiedShort: 'just.',
    motifLabel: 'Motif / Avis',
    decisionCommentLabel: 'Décision',
    progresSynced: 'PROGRES synchronisé',
    progresPending: 'Synchro PROGRES en attente',
    statusPendingChef: 'CHEZ CHEF DÉPT (N1)',
    statusExonere: 'RÉGULARISÉ (N1)',
    statusProposed: 'TRANSMIS DOYEN (N2)',
    statusConfirmed: 'EXCLUSION VALIDÉE (N2)',
    statusRefused: 'REFUSÉE DOYEN (N2)',
    filterAll: 'Tous',
    downloadPdf: 'Télécharger PDF',
    downloadingPdf: 'Génération PDF...',
    verifyLinkLabel: 'Vérifier',
    chefReviewBox: 'Décision du Chef de Département (N1)',
    chefCommentPlaceholder: 'Motif d’acceptation ou de rejet des justificatifs...',
    chefAcceptBtn: 'Accepter justificatifs',
    chefEscalateBtn: 'Rejeter & transmettre au Doyen',
    deanDecisionBox: 'Validation du Doyen (N2)',
    deanCommentPlaceholder: 'Commentaire officiel du Doyen (optionnel)...',
    confirmBtn: 'Valider l’exclusion',
    refuseBtn: 'Refuser l’exclusion',
    auditTitle: 'Journal d’Audit Administrateur Immuable (Admin Log)',
    auditSubtitle: 'Traçabilité en temps réel (incluant actions R2 par délégation) — réservé N2 et N3 uniquement.',
    auditRestricted: 'Le journal d’audit administrateur est strictement réservé à N2 (Doyen) et N3 (Rectorat).',
    allEntities: 'Tous',
    emptyAudit: 'Aucune entrée d’audit pour ce filtre.',
    errorGeneric: 'Erreur lors du traitement de la requête.',
  },
  en: {
    badge: 'W3 · REFERRALS, EXCLUSIONS & AUDIT',
    heading: 'Attendance Referral & Exclusion Workflow',
    subheading:
      'Triggered at 3 unjustified or 5 total absences → Dept Head review (N1) → Dean validation or refusal (N2) + PROGRES.',
    refresh: 'Refresh',
    proposeBtn: 'Refer to Dean (N1)',
    cancel: 'Cancel',
    proposeTitle: 'Refer Student File to Dean (N1)',
    studentField: 'Student',
    moduleField: 'Module',
    avisField: 'Dept Head Reasoned Opinion',
    avisPlaceholder: 'Justifications rejected after reaching 3 unjustified or 5 total absences...',
    submitPropose: 'Submit to Dean',
    submitting: 'Submitting...',
    proposeSuccess: 'Dossier escalated to the Dean.',
    chefAcceptSuccess: 'Justifications accepted: student cleared without Dean escalation.',
    chefEscalateSuccess: 'Justifications rejected: dossier escalated to the Dean.',
    confirmSuccess: 'Dean decision recorded and synchronized.',
    confirmDegraded:
      'Decision confirmed with verification code, but PROGRES is offline (degraded mode).',
    loading: 'Loading exclusion dossiers...',
    emptyExclusions: 'No exclusion dossiers found for your scope.',
    absenceCountersLabel: 'Absence Counters',
    unjustified: 'unexc.',
    totalAbsLabel: 'Total',
    justifiedShort: 'excused',
    motifLabel: 'Motif / Opinion',
    decisionCommentLabel: 'Decision',
    progresSynced: 'PROGRES Synced',
    progresPending: 'PROGRES Sync Pending',
    statusPendingChef: 'DEPT HEAD REVIEW (N1)',
    statusExonere: 'CLEARED (N1)',
    statusProposed: 'WITH DEAN (N2)',
    statusConfirmed: 'CONFIRMED EXCLUSION (N2)',
    statusRefused: 'DEAN REFUSED (N2)',
    filterAll: 'All',
    downloadPdf: 'Download PDF',
    downloadingPdf: 'Generating PDF...',
    verifyLinkLabel: 'Verify',
    chefReviewBox: 'Dept Head Justification Review (N1)',
    chefCommentPlaceholder: 'Reason for accepting or rejecting justifications...',
    chefAcceptBtn: 'Accept Justifications',
    chefEscalateBtn: 'Reject & Escalate to Dean',
    deanDecisionBox: 'Dean Exclusion Decision (N2)',
    deanCommentPlaceholder: 'Optional official Dean comment...',
    confirmBtn: 'Confirm Exclusion',
    refuseBtn: 'Refuse Exclusion',
    auditTitle: 'Immutable Admin Audit Trail',
    auditSubtitle: 'Live governance & delegation event stream — restricted strictly to N2 and N3.',
    auditRestricted: 'The admin audit log is restricted exclusively to N2 (Dean) and N3 (Rectorate).',
    allEntities: 'All',
    emptyAudit: 'No audit logs match this filter.',
    errorGeneric: 'Unable to complete the request.',
  },
};

export function W3ExclusionsAuditPanel({
  userId,
  userRole,
  delegatedPermissions = [],
  onDataChanged,
}: W3ExclusionsAuditPanelProps) {
  const { lang } = useLanguage();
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
  // Admin Audit Log is strictly ONLY for N2 and N3 (not N1, not R2).
  const canReadAdminLog = isN2 || isN3;
  const canDownloadPdf =
    isN1 || canConfirmExclusions || effectiveRole === 'A1_ETUDIANT';

  const [exclusions, setExclusions] = useState<ExclusionItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [students, setStudents] = useState<MetaStudent[]>([]);
  const [modules, setModules] = useState<MetaModule[]>([]);
  const [flaggedCandidates, setFlaggedCandidates] = useState<FlaggedCandidate[]>([]);
  const [retryingId, setRetryingId] = useState<string | null>(null);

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

  // N1 Chef de Département & N2 Dean review comments
  const [chefComments, setChefComments] = useState<Record<string, string>>({});
  const [chefBusyId, setChefBusyId] = useState<string | null>(null);
  const [decisionComments, setDecisionComments] = useState<Record<string, string>>({});
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [downloadingPdfId, setDownloadingPdfId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Audit filter
  const [entityFilter, setEntityFilter] = useState<string>('ALL');

  const fetchData = useCallback(async () => {
    try {
      const [exRes, auditRes, meta, sumRes] = await Promise.all([
        isN3 ? Promise.resolve<ExclusionsResponse>({ count: 0, decisions: [] }) : apiRequest<ExclusionsResponse>('/exclusions'),
        canReadAdminLog ? apiRequest<AuditResponse>('/audit').catch(() => null) : Promise.resolve(null),
        isN1 ? apiRequest<EdtMetaResponse>('/edt/meta').catch(() => null) : Promise.resolve(null),
        isN1
          ? apiRequest<{ studentStats?: FlaggedCandidate[] }>('/presences/summary').catch(() => null)
          : Promise.resolve(null),
      ]);

      const items = exRes.exclusions ?? exRes.decisions ?? [];
      setExclusions(Array.isArray(items) ? items : []);

      // CRITICAL: Admin audit log is strictly ONLY exposed to N2_DOYEN and N3_RECTORAT
      if (canReadAdminLog && auditRes) {
        const logs = auditRes.audit_logs ?? auditRes.logs ?? [];
        setAuditLogs(Array.isArray(logs) ? logs : []);
      } else {
        setAuditLogs([]);
      }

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

      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : c.errorGeneric);
    } finally {
      setLoading(false);
    }
  }, [canReadAdminLog, isN1, isN3, c.errorGeneric]);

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
      onDataChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : c.errorGeneric);
    } finally {
      setProposing(false);
    }
  }

  async function handleChefReview(
    exclusionId: string,
    decision: 'ACCEPT_JUSTIFICATIONS' | 'ESCALATE_TO_DEAN'
  ) {
    setChefBusyId(exclusionId);
    setErrorMsg(null);
    setSuccessMsg(null);
    setDegradedWarning(null);
    try {
      const comment = (chefComments[exclusionId] || '').trim();
      await apiRequest(`/exclusions/${encodeURIComponent(exclusionId)}/chef-review`, {
        method: 'PATCH',
        body: JSON.stringify({
          decision,
          avis_motive: comment,
          commentaire_decision: comment,
        }),
      });
      setSuccessMsg(
        decision === 'ACCEPT_JUSTIFICATIONS' ? c.chefAcceptSuccess : c.chefEscalateSuccess
      );
      await fetchData();
      onDataChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : c.errorGeneric);
    } finally {
      setChefBusyId(null);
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

  async function handleRetrySync(exclusionId: string) {
    setRetryingId(exclusionId);
    setErrorMsg(null);
    setSuccessMsg(null);
    setDegradedWarning(null);
    try {
      const res = await apiRequest<ConfirmExclusionResponse>(
        `/exclusions/${encodeURIComponent(exclusionId)}/retry-sync`,
        { method: 'POST' }
      );
      if (res.modeDegrade) {
        setDegradedWarning(c.confirmDegraded);
      } else {
        setSuccessMsg(c.confirmSuccess);
      }
      await fetchData();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : c.errorGeneric);
    } finally {
      setRetryingId(null);
    }
  }

  function getStatutBadge(statut: string): { variant: 'green' | 'orange' | 'red'; label: string } {
    if (statut === 'CONFIRMEE') return { variant: 'red', label: c.statusConfirmed };
    if (statut === 'REFUSEE') return { variant: 'green', label: c.statusRefused };
    if (statut === 'EXONERE') return { variant: 'green', label: c.statusExonere };
    if (statut === 'EN_ATTENTE_CHEF') return { variant: 'orange', label: c.statusPendingChef };
    return { variant: 'orange', label: c.statusProposed };
  }

  const filteredExclusions = useMemo(() => {
    if (statusFilter === 'ALL') return exclusions;
    return exclusions.filter((e) => e.statut === statusFilter);
  }, [exclusions, statusFilter]);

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

      {/* N1 Propose Exclusion Form */}
      {isN1 && showProposeForm && (
        <form
          onSubmit={(e) => void handleProposeExclusion(e)}
          className="mt-4 rounded-2xl border border-[#00752E]/25 bg-[#F5F5F7] p-4 space-y-3"
        >
          <div className="text-sm font-bold text-[#1D1D1F]">{c.proposeTitle}</div>
          {flaggedCandidates.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {flaggedCandidates.slice(0, 6).map((fc) => (
                <button
                  key={`${fc.etudiant_id}-${fc.module_id}`}
                  type="button"
                  onClick={() => {
                    setPropStudentId(fc.etudiant_id);
                    setPropModuleId(fc.module_id);
                    setPropAvis(
                      `Dépassement réglementaire ${fc.module_code} : ${fc.absentCount}/${fc.maxUnjustified ?? 3} non justifiées · ${fc.totalAbsencesCount}/${fc.maxTotalAbsences ?? 5} totales`
                    );
                  }}
                  className="rounded-full border border-[#DC220B]/30 bg-[#FDECEB] px-2.5 py-1 text-[11px] font-semibold text-[#AC1300] hover:bg-[#DC220B] hover:text-white cursor-pointer"
                >
                  {fc.etudiant_nom} · {fc.module_code} ({fc.absentCount}/3 NJ · {fc.totalAbsencesCount}/5)
                </button>
              ))}
            </div>
          )}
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
        {/* Exclusions Column (hidden for N3 Rectorat who views Admin Audit Log) */}
        {!isN3 && (
          <div className={canReadAdminLog ? 'space-y-3 lg:col-span-7' : 'space-y-3 lg:col-span-12'}>
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'ALL', label: c.filterAll },
              { id: 'EN_ATTENTE_CHEF', label: c.statusPendingChef },
              { id: 'PROPOSEE', label: c.statusProposed },
              { id: 'CONFIRMEE', label: c.statusConfirmed },
              { id: 'EXONERE', label: c.statusExonere },
              { id: 'REFUSEE', label: c.statusRefused },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-full border px-3 py-1 text-[11px] font-semibold cursor-pointer ${
                  statusFilter === tab.id
                    ? 'border-[#1D1D1F] bg-[#1D1D1F] text-white'
                    : 'border-[#E5E5EA] bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-6 text-center text-xs text-[#6E6E73]">
              {c.loading}
            </div>
          ) : filteredExclusions.length === 0 ? (
            <div className="rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-6 text-center text-xs text-[#6E6E73]">
              {c.emptyExclusions}
            </div>
          ) : (
            filteredExclusions.map((ex) => {
              const badge = getStatutBadge(ex.statut);
              const isChefBusy = chefBusyId === ex.id;
              const isConfirming = confirmingId === ex.id;
              const isDownloading = downloadingPdfId === ex.id;
              const nbNj = ex.nb_absences_non_justifiees ?? 0;
              const nbJust = ex.nb_absences_justifiees ?? 0;
              const nbTot = ex.nb_absences_totales ?? nbNj + nbJust;
              const maxNj = ex.max_absences_non_justifiees ?? 3;
              const maxTot = ex.max_absences_totales ?? 5;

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
                          <div className="inline-flex items-center gap-1.5">
                            <StatusBadge
                              variant={ex.progres_synced ? 'green' : 'orange'}
                              mono
                            >
                              {ex.progres_synced ? c.progresSynced : c.progresPending}
                            </StatusBadge>
                            {!ex.progres_synced && (isN1 || canConfirmExclusions) && (
                              <button
                                type="button"
                                disabled={retryingId === ex.id}
                                onClick={() => void handleRetrySync(ex.id)}
                                className="rounded-full border border-[#D97706]/35 bg-[#FEF3C7] px-2 py-0.5 font-mono text-[10px] font-bold text-[#92400E] hover:bg-[#D97706] hover:text-white cursor-pointer"
                              >
                                {retryingId === ex.id ? '...' : 'Retry Sync'}
                              </button>
                            )}
                          </div>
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
                        {c.absenceCountersLabel}
                      </div>
                      <div className="font-mono text-sm font-bold text-[#DC220B]">
                        {nbNj}/{maxNj} {c.unjustified}
                      </div>
                      <div className="font-mono text-[11px] font-semibold text-[#1D1D1F]">
                        {c.totalAbsLabel}: {nbTot}/{maxTot}{' '}
                        <span className="text-[10px] font-normal text-[#6E6E73]">
                          ({nbJust} {c.justifiedShort})
                        </span>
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

                  {/* 4-Step Timeline */}
                  <div className="rounded-xl border border-[#E5E5EA] bg-white p-3">
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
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

                  {/* N1 Chef de Département Action Box */}
                  {isN1 && ex.statut === 'EN_ATTENTE_CHEF' && (
                    <div className="rounded-xl border border-[#00752E]/30 bg-white p-3 space-y-2.5">
                      <div className="text-xs font-bold text-[#1D1D1F]">
                        {c.chefReviewBox}
                      </div>
                      <input
                        type="text"
                        value={chefComments[ex.id] ?? ''}
                        onChange={(e) =>
                          setChefComments((prev) => ({
                            ...prev,
                            [ex.id]: e.target.value,
                          }))
                        }
                        placeholder={c.chefCommentPlaceholder}
                        className="w-full rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-1.5 text-xs text-[#1D1D1F] placeholder:text-[#6E6E73] focus:border-[#00752E] focus:outline-none"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={isChefBusy}
                          onClick={() => void handleChefReview(ex.id, 'ACCEPT_JUSTIFICATIONS')}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#00752E]/35 bg-[#EAF6EE] px-3.5 py-1.5 text-xs font-semibold text-[#00752E] hover:bg-[#00752E] hover:text-white cursor-pointer disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>{c.chefAcceptBtn}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isChefBusy}
                          onClick={() => void handleChefReview(ex.id, 'ESCALATE_TO_DEAN')}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#DC220B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#AC1300] cursor-pointer disabled:opacity-60"
                        >
                          <ShieldAlert className="h-3.5 w-3.5" />
                          <span>{c.chefEscalateBtn}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* N2 Dean (or Delegated R2) Action Box */}
                  {canConfirmExclusions && ex.statut === 'PROPOSEE' && (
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
        )}

        {/* Live Admin Audit Trail Column (Strictly N2 & N3 Only) */}
        {canReadAdminLog ? (
          <div
            className={`rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-4 ${
              isN3 ? 'lg:col-span-12' : 'lg:col-span-5'
            }`}
          >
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
                      <span className="font-medium truncate max-w-[260px]">
                        {log.acteur_nom || 'Système'}
                        {log.acteur_role ? ` · ${log.acteur_role}` : ''}
                      </span>
                      <span className="font-mono text-[10px] text-[#6E6E73]">
                        {formatDateTime(log.created_at, lang)}
                      </span>
                    </div>
                    {log.via_delegation && (
                      <div className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-bold text-[#92400E]">
                        <ShieldCheck className="h-3 w-3" />
                        <span>
                          {lang === 'ar'
                            ? `بتفويض من: ${log.delegated_from_nom ?? 'N2'}`
                            : lang === 'fr'
                              ? `Par délégation de : ${log.delegated_from_nom ?? 'N2'}`
                              : `Delegated by: ${log.delegated_from_nom ?? 'N2'}`}
                        </span>
                      </div>
                    )}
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
