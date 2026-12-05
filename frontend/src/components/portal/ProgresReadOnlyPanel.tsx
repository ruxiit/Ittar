'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Award,
  BookOpen,
  CalendarX2,
  ExternalLink,
  GraduationCap,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { Lang } from '@/i18n/dictionaries';
import { ApiError, apiRequest } from '@/lib/api';
import { StatusBadge } from '@/components/ui/StatusBadge';

export interface ProgresReadOnlyPanelProps {
  userId?: string;
  userRole?: string;
  delegatedPermissions?: string[];
  progresOffline?: boolean;
  refreshSignal?: number;
}

interface ProgresExclusionInfo {
  decision_id: string;
  taux_absence_pct: number;
  date_decision: string | null;
  pdf_verification_code: string | null;
}

interface ProgresGradeItem {
  module_code: string;
  module_intitule: string;
  semestre: string;
  coefficient: number;
  credits: number;
  note_cc: number;
  note_examen: number;
  moyenne_module: number;
  credits_acquis: number;
  session: string;
  statut_module?: 'VALIDE' | 'EN_COURS' | 'EXCLU';
  absences_non_justifiees?: number;
  exclusion?: ProgresExclusionInfo | null;
}

interface ProgresAbsenceRecord {
  presence_id: string;
  module_id: string;
  module_code: string;
  module_nom: string;
  date_seance: string | null;
  creneau_horaire: string | null;
  horodatage: string;
  statut: string;
  sync_status:
    | 'CONFIRMEE_PROGRES'
    | 'EN_ATTENTE_SYNC'
    | 'JUSTIFICATIF_EN_ATTENTE'
    | 'NON_JUSTIFIEE';
  progres_received_at: string | null;
  motif_decision: string | null;
}

interface ProgresReportResponse {
  source: 'PROGRES_READ_ONLY';
  editable: false;
  etudiant_id: string;
  matricule: string;
  nom_complet: string;
  annee_universitaire: string;
  semestre: string;
  moyenne_semestre: number;
  credits_acquis: number;
  absences_non_justifiees_total?: number;
  confirmed_absences_count?: number;
  exclusions_count?: number;
  grades: ProgresGradeItem[];
  absence_records?: ProgresAbsenceRecord[];
}

interface StudentOption {
  id: string;
  nom_complet: string;
  matricule?: string | null;
  email?: string;
}

interface EdtMetaStudentsResponse {
  etudiants?: StudentOption[];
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

const COPY: Record<
  Lang,
  {
    eyebrow: string;
    heading: string;
    subheading: string;
    lockBadge: string;
    degradedBadge: string;
    readOnlyBanner: string;
    studentSelectLabel: string;
    refresh: string;
    degradedTitle: string;
    degradedDesc: string;
    retryBtn: string;
    errorGeneric: string;
    loading: string;
    noStudent: string;
    studentLabel: string;
    matriculeLabel: string;
    averageLabel: string;
    creditsLabel: string;
    academicYearLabel: string;
    absencesKpiLabel: string;
    exclusionsKpiSuffix: string;
    confirmedSyncSuffix: string;
    colModule: string;
    colCoeff: string;
    colCredits: string;
    colCc: string;
    colExam: string;
    colAvg: string;
    colAbsences: string;
    colAcquired: string;
    colSession: string;
    footerNote: string;
    passedLabel: string;
    retakeLabel: string;
    excludedLabel: string;
    absencesSectionTitle: string;
    absencesSectionDesc: string;
    absencesEmpty: string;
    syncConfirmedLabel: string;
    syncPendingLabel: string;
    justifPendingLabel: string;
    unjustifiedLabel: string;
    exclusionBannerTitle: string;
    verifyCodeLabel: string;
    absenceRateLabel: string;
  }
> = {
  ar: {
    eyebrow: 'PROGRES · للقراءة فقط',
    heading: 'كشف النقاط الرسمي (PROGRES — قراءة فقط)',
    subheading:
      'استعلام مباشر من بوابة PROGRES الوطنية دون أي صلاحية للتعديل أو الحفظ داخل منصة إطار.',
    lockBadge: 'PROGRES · Read-Only',
    degradedBadge: 'وضع متدهور · 503',
    readOnlyBanner:
      'واجهة مقفلة للقراءة فقط (editable: false) — تبقى كل تعديلات النقاط حصرية داخل نظام PROGRES، وتصل الغيابات المؤكدة والإقصاءات تلقائياً.',
    studentSelectLabel: 'اختر طالباً لمعاينة كشف نقاطه (قراءة فقط)',
    refresh: 'تحديث',
    degradedTitle: 'نظام PROGRES غير متاح مؤقتاً (503 Mode Dégradé)',
    degradedDesc:
      'تعذّر جلب كشف النقاط اللحظي من خادم PROGRES. تبقى عمليات الحضور والقرارات المحلية شغّالة بأمان.',
    retryBtn: 'إعادة المحاولة',
    errorGeneric: 'تعذّر تحميل بيانات PROGRES. تحقق من الاتصال.',
    loading: 'جاري جلب كشف النقاط المقفل من PROGRES...',
    noStudent: 'لا يوجد معرف طالب محدد للعرض.',
    studentLabel: 'الطالب',
    matriculeLabel: 'رقم التسجيل',
    averageLabel: 'معدل السداسي',
    creditsLabel: 'الأرصدة المكتسبة',
    academicYearLabel: 'السنة · السداسي',
    absencesKpiLabel: 'الغيابات غير المبررة',
    exclusionsKpiSuffix: 'إقصاء مؤكّد',
    confirmedSyncSuffix: 'مؤكّد في PROGRES',
    colModule: 'المقياس',
    colCoeff: 'المعامل',
    colCredits: 'الأرصدة',
    colCc: 'المراقبة',
    colExam: 'الامتحان',
    colAvg: 'المعدل',
    colAbsences: 'الغيابات',
    colAcquired: 'المكتسب / الحالة',
    colSession: 'الدورة',
    footerNote: 'المصدر: PROGRES_READ_ONLY · تعديل النقاط معطّل كلياً',
    passedLabel: 'مكتسب',
    retakeLabel: 'استدراك',
    excludedLabel: 'مقصى (EXCLU)',
    absencesSectionTitle: 'الغيابات والإقصاءات المزامنة تلقائياً مع PROGRES',
    absencesSectionDesc:
      'كل غياب يُسجَّل أو يتأكد برفض المبرر أو إقصاء العميد يظهر هنا تلقائياً ضمن سجل الطالب.',
    absencesEmpty: 'لا توجد غيابات غير مبررة أو قرارات إقصاء مؤكدة في السداسي الحالي.',
    syncConfirmedLabel: 'مؤكّد في PROGRES',
    syncPendingLabel: 'بانتظار المزامنة',
    justifPendingLabel: 'مبرر قيد المراجعة',
    unjustifiedLabel: 'غياب غير مبرر',
    exclusionBannerTitle: 'قرار إقصاء بيداغوجي مؤكّد',
    verifyCodeLabel: 'رمز التحقق',
    absenceRateLabel: 'نسبة الغياب',
  },
  fr: {
    eyebrow: 'PROGRES · LECTURE SEULE',
    heading: 'Relevé Académique PROGRES (Strictement Lecture Seule)',
    subheading:
      'Consultation certifiée depuis l’API PROGRES — aucune saisie, modification ou écriture de notes n’est autorisée dans Ittar.',
    lockBadge: 'PROGRES · Read-Only',
    degradedBadge: 'Mode Dégradé · 503',
    readOnlyBanner:
      'Consultation strictement verrouillée (editable: false) — les notes restent exclusives à PROGRES et les absences confirmées y remontent automatiquement.',
    studentSelectLabel: 'Sélectionner un étudiant à consulter (lecture seule)',
    refresh: 'Actualiser',
    degradedTitle: 'Service PROGRES hors ligne (503 Mode Dégradé)',
    degradedDesc:
      'Le serveur PROGRES est temporairement indisponible. Les présences et workflows locaux Ittar restent opérationnels.',
    retryBtn: 'Réessayer',
    errorGeneric: 'Impossible de charger les notes PROGRES.',
    loading: 'Chargement du relevé PROGRES en lecture seule...',
    noStudent: 'Aucun étudiant sélectionné.',
    studentLabel: 'Étudiant',
    matriculeLabel: 'Matricule',
    averageLabel: 'Moyenne Semestre',
    creditsLabel: 'Crédits Acquis',
    academicYearLabel: 'Année · Semestre',
    absencesKpiLabel: 'Absences non justifiées',
    exclusionsKpiSuffix: 'exclusion(s)',
    confirmedSyncSuffix: 'confirmée(s) PROGRES',
    colModule: 'Module',
    colCoeff: 'Coef',
    colCredits: 'Crédits',
    colCc: 'CC',
    colExam: 'Examen',
    colAvg: 'Moyenne',
    colAbsences: 'Absences',
    colAcquired: 'Acquis / Statut',
    colSession: 'Session',
    footerNote: 'Source : PROGRES_READ_ONLY · Aucune édition possible',
    passedLabel: 'Acquis',
    retakeLabel: 'Ajourné',
    excludedLabel: 'EXCLU',
    absencesSectionTitle: 'Absences et Exclusions Synchronisées vers PROGRES',
    absencesSectionDesc:
      'Toute absence enregistrée, confirmée après refus de justificatif ou exclusion validée par le Doyen apparaît automatiquement ici.',
    absencesEmpty: 'Aucune absence non justifiée ni exclusion confirmée pour ce semestre.',
    syncConfirmedLabel: 'Confirmée PROGRES',
    syncPendingLabel: 'Synchro en attente',
    justifPendingLabel: 'Justificatif en attente',
    unjustifiedLabel: 'Non justifiée',
    exclusionBannerTitle: 'Décision officielle d’exclusion confirmée',
    verifyCodeLabel: 'Code vérification',
    absenceRateLabel: 'Taux d’absence',
  },
  en: {
    eyebrow: 'PROGRES · READ-ONLY',
    heading: 'PROGRES Official Transcript (Strictly Read-Only)',
    subheading:
      'Live read-only inspection from PROGRES — no grade editing, forms, or write operations exist in Ittar.',
    lockBadge: 'PROGRES · Read-Only',
    degradedBadge: 'Degraded Mode · 503',
    readOnlyBanner:
      'Strictly locked Read-Only view (editable: false) — grade mutations remain exclusive to PROGRES while confirmed absences sync automatically.',
    studentSelectLabel: 'Select a student to inspect (read-only)',
    refresh: 'Refresh',
    degradedTitle: 'PROGRES Service Offline (503 Degraded Mode)',
    degradedDesc:
      'PROGRES grades endpoint returned 503 Service Unavailable. Local Ittar attendance and workflows continue safely.',
    retryBtn: 'Retry',
    errorGeneric: 'Unable to load PROGRES transcript.',
    loading: 'Loading read-only PROGRES transcript...',
    noStudent: 'No student selected.',
    studentLabel: 'Student',
    matriculeLabel: 'Matricule',
    averageLabel: 'Semester Average',
    creditsLabel: 'Credits Earned',
    academicYearLabel: 'Year · Semester',
    absencesKpiLabel: 'Unjustified Absences',
    exclusionsKpiSuffix: 'exclusion(s)',
    confirmedSyncSuffix: 'confirmed in PROGRES',
    colModule: 'Module',
    colCoeff: 'Coef',
    colCredits: 'Credits',
    colCc: 'CC',
    colExam: 'Exam',
    colAvg: 'Average',
    colAbsences: 'Absences',
    colAcquired: 'Earned / Status',
    colSession: 'Session',
    footerNote: 'Source: PROGRES_READ_ONLY · Strictly Read-Only',
    passedLabel: 'Passed',
    retakeLabel: 'Retake',
    excludedLabel: 'EXCLUDED',
    absencesSectionTitle: 'Absences & Exclusions Automatically Synced to PROGRES',
    absencesSectionDesc:
      'Recorded absences, rejected-justification confirmations, and Dean-confirmed exclusions appear here automatically.',
    absencesEmpty: 'No unjustified absences or confirmed exclusions recorded this semester.',
    syncConfirmedLabel: 'Confirmed in PROGRES',
    syncPendingLabel: 'Sync pending',
    justifPendingLabel: 'Justification pending',
    unjustifiedLabel: 'Unjustified',
    exclusionBannerTitle: 'Confirmed Pedagogical Exclusion',
    verifyCodeLabel: 'Verification code',
    absenceRateLabel: 'Absence rate',
  },
};

export function ProgresReadOnlyPanel({
  userId,
  userRole,
  progresOffline = false,
  refreshSignal = 0,
}: ProgresReadOnlyPanelProps) {
  const { lang } = useLanguage();
  const c = COPY[lang];

  const stored = useMemo(() => readStoredUser(), []);
  const effectiveUserId = userId || stored.id || '';
  const effectiveRole = normalizeRole(userRole || stored.role);
  const isStudent = effectiveRole === 'A1_ETUDIANT';

  const [students, setStudents] = useState<StudentOption[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [report, setReport] = useState<ProgresReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [degradedMode, setDegradedMode] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const targetStudentId = isStudent ? effectiveUserId : selectedStudentId;

  // Load student directory for non-student roles via GET /edt/meta
  useEffect(() => {
    if (isStudent) return;
    let active = true;
    (async () => {
      try {
        const meta = await apiRequest<EdtMetaStudentsResponse>('/edt/meta');
        if (!active) return;
        const list = Array.isArray(meta?.etudiants) ? meta.etudiants : [];
        setStudents(list);
        setSelectedStudentId((prev) => {
          if (prev && list.some((s) => s.id === prev)) return prev;
          return list[0]?.id ?? '';
        });
        if (list.length === 0) {
          setLoading(false);
        }
      } catch {
        if (active) {
          setLoading(false);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [isStudent]);

  const fetchGrades = useCallback(async (studentIdToFetch: string) => {
    if (!studentIdToFetch) {
      setLoading(false);
      return;
    }

    try {
      const data = await apiRequest<ProgresReportResponse>(
        `/mocks/progres/grades/${encodeURIComponent(studentIdToFetch)}`
      );
      setReport(data);
      setDegradedMode(false);
      setErrorMsg(null);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 503 || err.modeDegrade)) {
        setDegradedMode(true);
        setReport(null);
        setErrorMsg(null);
      } else {
        setDegradedMode(false);
        setErrorMsg(err instanceof ApiError ? err.message : c.errorGeneric);
      }
    } finally {
      setLoading(false);
    }
  }, [c.errorGeneric]);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!active) return;
      if (!targetStudentId) {
        if (isStudent) setLoading(false);
        return;
      }
      await fetchGrades(targetStudentId);
    })();
    return () => {
      active = false;
    };
  }, [fetchGrades, targetStudentId, isStudent, progresOffline, refreshSignal]);

  useEffect(() => {
    if (!targetStudentId) return;
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void fetchGrades(targetStudentId);
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [fetchGrades, targetStudentId]);

  const showDegraded = degradedMode || progresOffline;
  const totalAbsences = report?.absences_non_justifiees_total ?? 0;
  const confirmedAbsencesCount = report?.confirmed_absences_count ?? 0;
  const exclusionsCount = report?.exclusions_count ?? 0;
  const absenceRecords = report?.absence_records ?? [];
  const excludedModules = (report?.grades ?? []).filter(
    (g) => g.statut_module === 'EXCLU' && g.exclusion
  );

  return (
    <section className="rounded-3xl border border-[#E5E5EA] bg-white p-4 sm:p-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#00752E]">
            <Lock className="h-4 w-4 shrink-0" />
            <span>{c.eyebrow}</span>
          </div>
          <h2 className="mt-1 text-lg font-bold text-[#1D1D1F] sm:text-xl">{c.heading}</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-[#6E6E73] sm:text-sm">
            {c.subheading}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <StatusBadge
            variant={showDegraded ? 'orange' : 'green'}
            mono
            icon={<Lock className="h-3 w-3" />}
          >
            {showDegraded ? c.degradedBadge : c.lockBadge}
          </StatusBadge>
          <button
            type="button"
            disabled={loading || !targetStudentId}
            onClick={() => {
              setLoading(true);
              void fetchGrades(targetStudentId);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1.5 text-xs font-medium text-[#1D1D1F] transition-colors hover:bg-white cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{c.refresh}</span>
          </button>
        </div>
      </div>

      {/* Strict Read-Only Security Callout */}
      <div className="mt-4 flex items-center gap-2.5 rounded-2xl border border-[#00752E]/20 bg-[#EAF6EE]/70 px-3.5 py-2.5 text-xs font-medium text-[#00752E]">
        <ShieldCheck className="h-4 w-4 shrink-0" />
        <span>{c.readOnlyBanner}</span>
      </div>

      {/* Student Selector for Non-Student Roles (select only, zero inputs) */}
      {!isStudent && students.length > 0 && (
        <div className="mt-4 rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-3.5">
          <label className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span className="flex items-center gap-2 text-xs font-semibold text-[#1D1D1F]">
              <GraduationCap className="h-4 w-4 text-[#00752E] shrink-0" />
              <span>{c.studentSelectLabel}</span>
            </span>
            <select
              value={selectedStudentId}
              onChange={(e) => {
                setLoading(true);
                setSelectedStudentId(e.target.value);
              }}
              className="w-full rounded-xl border border-[#E5E5EA] bg-white px-3 py-2 text-xs font-medium text-[#1D1D1F] focus:border-[#00752E] focus:outline-none sm:w-80"
            >
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nom_complet} {s.matricule ? `(${s.matricule})` : ''}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {/* 503 Degraded Notice */}
      {showDegraded && (
        <div
          role="status"
          className="mt-4 flex flex-col gap-3 rounded-2xl border border-[#D97706]/35 bg-[#FEF3C7] p-4 text-[#92400E] sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3 min-w-0">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#D97706]" />
            <div className="min-w-0">
              <div className="text-sm font-bold text-[#78350F]">{c.degradedTitle}</div>
              <p className="mt-1 text-xs leading-relaxed text-[#92400E]">{c.degradedDesc}</p>
            </div>
          </div>
          {targetStudentId && (
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                void fetchGrades(targetStudentId);
              }}
              className="shrink-0 self-start rounded-full border border-[#D97706]/40 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#92400E] hover:bg-[#FEF3C7] cursor-pointer sm:self-center"
            >
              {c.retryBtn}
            </button>
          )}
        </div>
      )}

      {errorMsg && !showDegraded && (
        <div
          role="alert"
          className="mt-4 rounded-2xl border border-[#DC220B]/25 bg-[#FDECEB] p-3.5 text-xs font-medium text-[#AC1300]"
        >
          {errorMsg}
        </div>
      )}

      {/* Content */}
      {loading ? (
        <div className="mt-5 rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-6 text-center text-xs text-[#6E6E73]">
          {c.loading}
        </div>
      ) : !showDegraded && !report ? (
        <div className="mt-5 rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-6 text-center text-xs text-[#6E6E73]">
          {c.noStudent}
        </div>
      ) : !showDegraded && report ? (
        <>
          {/* KPI Summary Strip */}
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
            <div className="rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-3.5 sm:p-4">
              <div className="text-[11px] font-medium text-[#6E6E73]">{c.studentLabel}</div>
              <div className="mt-1 truncate text-sm font-bold text-[#1D1D1F]">
                {report.nom_complet}
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-[#6E6E73]">
                {c.matriculeLabel}: {report.matricule}
              </div>
            </div>

            <div className="rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-3.5 sm:p-4">
              <div className="text-[11px] font-medium text-[#6E6E73]">{c.averageLabel}</div>
              <div className="mt-1 font-mono text-xl font-bold text-[#00752E]">
                {report.moyenne_semestre.toFixed(2)}{' '}
                <span className="text-xs font-medium text-[#6E6E73]">/ 20</span>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-3.5 sm:p-4">
              <div className="text-[11px] font-medium text-[#6E6E73]">{c.creditsLabel}</div>
              <div className="mt-1 flex items-center gap-1.5 font-mono text-xl font-bold text-[#1D1D1F]">
                <Award className="h-4 w-4 text-[#00752E]" />
                <span>{report.credits_acquis}</span>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-3.5 sm:p-4">
              <div className="text-[11px] font-medium text-[#6E6E73]">{c.absencesKpiLabel}</div>
              <div
                className={`mt-1 flex items-center gap-1.5 font-mono text-xl font-bold ${
                  exclusionsCount > 0 || totalAbsences > 0
                    ? 'text-[#DC220B]'
                    : 'text-[#00752E]'
                }`}
              >
                <CalendarX2 className="h-4 w-4 shrink-0" />
                <span>{totalAbsences}</span>
              </div>
              <div className="mt-0.5 text-[10px] font-medium text-[#6E6E73]">
                {exclusionsCount > 0
                  ? `${exclusionsCount} ${c.exclusionsKpiSuffix}`
                  : confirmedAbsencesCount > 0
                    ? `${confirmedAbsencesCount} ${c.confirmedSyncSuffix}`
                    : `${report.annee_universitaire} · ${report.semestre}`}
              </div>
            </div>

            <div className="col-span-2 rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] p-3.5 sm:p-4 lg:col-span-1">
              <div className="text-[11px] font-medium text-[#6E6E73]">
                {c.academicYearLabel}
              </div>
              <div className="mt-1 font-mono text-sm font-bold text-[#1D1D1F]">
                {report.annee_universitaire} · {report.semestre}
              </div>
            </div>
          </div>

          {/* Desktop Read-Only Table */}
          <div className="mt-5 hidden overflow-hidden rounded-2xl border border-[#E5E5EA] md:block">
            <table className="w-full border-collapse text-start text-xs">
              <thead>
                <tr className="border-b border-[#E5E5EA] bg-[#F5F5F7] text-[#6E6E73]">
                  <th className="px-4 py-3 text-start font-semibold">{c.colModule}</th>
                  <th className="px-3 py-3 text-center font-semibold">{c.colCoeff}</th>
                  <th className="px-3 py-3 text-center font-semibold">{c.colCredits}</th>
                  <th className="px-3 py-3 text-center font-semibold">{c.colCc}</th>
                  <th className="px-3 py-3 text-center font-semibold">{c.colExam}</th>
                  <th className="px-3 py-3 text-center font-semibold">{c.colAvg}</th>
                  <th className="px-3 py-3 text-center font-semibold">{c.colAbsences}</th>
                  <th className="px-3 py-3 text-center font-semibold">{c.colAcquired}</th>
                  <th className="px-4 py-3 text-end font-semibold">{c.colSession}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5EA] bg-white">
                {report.grades.map((g) => {
                  const isExcluded = g.statut_module === 'EXCLU';
                  const passed = !isExcluded && g.moyenne_module >= 10;
                  const modAbsences = g.absences_non_justifiees ?? 0;
                  return (
                    <tr
                      key={g.module_code}
                      className={isExcluded ? 'bg-[#FDECEB]/40' : 'hover:bg-[#FBFBFD]'}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="rounded-md bg-[#F5F5F7] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#1D1D1F]">
                            {g.module_code}
                          </span>
                          <span className="font-medium text-[#1D1D1F]">
                            {g.module_intitule}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-center font-mono text-[#6E6E73]">
                        {g.coefficient}
                      </td>
                      <td className="px-3 py-3 text-center font-mono text-[#6E6E73]">
                        {g.credits}
                      </td>
                      <td className="px-3 py-3 text-center font-mono text-[#1D1D1F]">
                        {g.note_cc.toFixed(2)}
                      </td>
                      <td className="px-3 py-3 text-center font-mono text-[#1D1D1F]">
                        {isExcluded ? '—' : g.note_examen.toFixed(2)}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span
                          className={`font-mono font-bold ${
                            isExcluded
                              ? 'text-[#DC220B]'
                              : passed
                                ? 'text-[#00752E]'
                                : 'text-[#DC220B]'
                          }`}
                        >
                          {g.moyenne_module.toFixed(2)}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center">
                        <StatusBadge
                          variant={modAbsences > 0 ? 'red' : 'green'}
                          mono
                        >
                          {modAbsences}
                        </StatusBadge>
                      </td>
                      <td className="px-3 py-3 text-center">
                        {isExcluded ? (
                          <StatusBadge variant="red" mono>
                            {c.excludedLabel}
                          </StatusBadge>
                        ) : (
                          <StatusBadge variant={passed ? 'green' : 'orange'} mono>
                            {g.credits_acquis}/{g.credits}
                          </StatusBadge>
                        )}
                      </td>
                      <td className="px-4 py-3 text-end font-mono text-[11px] text-[#6E6E73]">
                        {g.session}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Read-Only Cards (>= 360px) */}
          <div className="mt-4 space-y-2.5 md:hidden">
            {report.grades.map((g) => {
              const isExcluded = g.statut_module === 'EXCLU';
              const passed = !isExcluded && g.moyenne_module >= 10;
              const modAbsences = g.absences_non_justifiees ?? 0;
              return (
                <div
                  key={g.module_code}
                  className={`rounded-2xl border p-3.5 ${
                    isExcluded
                      ? 'border-[#DC220B]/30 bg-[#FDECEB]/40'
                      : 'border-[#E5E5EA] bg-[#F5F5F7]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#00752E]" />
                        <span className="font-mono text-xs font-bold text-[#1D1D1F]">
                          {g.module_code}
                        </span>
                        {modAbsences > 0 && (
                          <StatusBadge variant="red" mono>
                            {modAbsences}
                          </StatusBadge>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs font-semibold text-[#1D1D1F]">
                        {g.module_intitule}
                      </div>
                    </div>
                    <StatusBadge
                      variant={isExcluded ? 'red' : passed ? 'green' : 'orange'}
                      mono
                    >
                      {isExcluded ? c.excludedLabel : g.moyenne_module.toFixed(2)}
                    </StatusBadge>
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl border border-[#E5E5EA] bg-white p-2.5 text-center text-[11px]">
                    <div>
                      <div className="text-[#6E6E73]">{c.colCc}</div>
                      <div className="font-mono font-semibold text-[#1D1D1F]">
                        {g.note_cc.toFixed(2)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#6E6E73]">{c.colExam}</div>
                      <div className="font-mono font-semibold text-[#1D1D1F]">
                        {isExcluded ? '—' : g.note_examen.toFixed(2)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#6E6E73]">{c.colAcquired}</div>
                      <div
                        className={`font-mono font-semibold ${
                          isExcluded ? 'text-[#DC220B]' : 'text-[#00752E]'
                        }`}
                      >
                        {isExcluded ? c.excludedLabel : `${g.credits_acquis}/${g.credits}`}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Synchronized Absences & Confirmed Exclusions from Ittar */}
          <div className="mt-5 rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-bold text-[#1D1D1F] sm:text-sm">
                  <CalendarX2 className="h-4 w-4 shrink-0 text-[#00752E]" />
                  <span>{c.absencesSectionTitle}</span>
                </div>
                <p className="mt-0.5 text-[11px] text-[#6E6E73]">{c.absencesSectionDesc}</p>
              </div>
              <StatusBadge
                variant={
                  excludedModules.length > 0 || absenceRecords.length > 0
                    ? 'orange'
                    : 'green'
                }
                mono
              >
                {absenceRecords.length} · {excludedModules.length} {c.exclusionsKpiSuffix}
              </StatusBadge>
            </div>

            {excludedModules.length > 0 && (
              <div className="mt-3 space-y-2">
                {excludedModules.map((g) => (
                  <div
                    key={`excl-${g.module_code}`}
                    className="flex flex-col gap-2 rounded-xl border border-[#DC220B]/30 bg-[#FDECEB] p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#DC220B]" />
                      <div className="min-w-0">
                        <div className="font-bold text-[#AC1300]">
                          {c.exclusionBannerTitle} · {g.module_code} ({g.module_intitule})
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#7F1D1D]">
                          <span className="font-mono">
                            {c.absenceRateLabel}: {g.exclusion?.taux_absence_pct}%
                          </span>
                          {g.exclusion?.date_decision && (
                            <span className="font-mono">
                              · {g.exclusion.date_decision.slice(0, 10)}
                            </span>
                          )}
                          {g.exclusion?.pdf_verification_code && (
                            <span className="font-mono">
                              · {c.verifyCodeLabel}: {g.exclusion.pdf_verification_code}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {g.exclusion?.pdf_verification_code && (
                      <Link
                        href={`/verify/${encodeURIComponent(g.exclusion.pdf_verification_code)}`}
                        className="inline-flex shrink-0 items-center gap-1 self-start rounded-full border border-[#DC220B]/35 bg-white px-3 py-1 font-mono text-[11px] font-semibold text-[#AC1300] hover:bg-[#FEF2F2] sm:self-center"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>{g.exclusion.pdf_verification_code}</span>
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            )}

            {absenceRecords.length === 0 && excludedModules.length === 0 ? (
              <div className="mt-3 rounded-xl border border-[#E5E5EA] bg-white px-3.5 py-3 text-xs text-[#6E6E73]">
                {c.absencesEmpty}
              </div>
            ) : absenceRecords.length > 0 ? (
              <div className="mt-3 space-y-2">
                {absenceRecords.map((rec) => {
                  const badgeVariant =
                    rec.sync_status === 'CONFIRMEE_PROGRES'
                      ? 'red'
                      : rec.sync_status === 'EN_ATTENTE_SYNC' ||
                          rec.sync_status === 'JUSTIFICATIF_EN_ATTENTE'
                        ? 'orange'
                        : 'red';
                  const badgeLabel =
                    rec.sync_status === 'CONFIRMEE_PROGRES'
                      ? c.syncConfirmedLabel
                      : rec.sync_status === 'EN_ATTENTE_SYNC'
                        ? c.syncPendingLabel
                        : rec.sync_status === 'JUSTIFICATIF_EN_ATTENTE'
                          ? c.justifPendingLabel
                          : c.unjustifiedLabel;

                  return (
                    <div
                      key={rec.presence_id}
                      className="flex flex-col gap-2 rounded-xl border border-[#E5E5EA] bg-white p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-[#F5F5F7] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#1D1D1F]">
                            {rec.module_code}
                          </span>
                          <span className="font-semibold text-[#1D1D1F]">
                            {rec.module_nom}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#6E6E73]">
                          {rec.date_seance && <span>{rec.date_seance}</span>}
                          {rec.creneau_horaire && <span>· {rec.creneau_horaire}</span>}
                          {rec.motif_decision && (
                            <span className="font-sans text-[#6E6E73]">
                              · {rec.motif_decision}
                            </span>
                          )}
                        </div>
                      </div>
                      <StatusBadge variant={badgeVariant} mono>
                        {badgeLabel}
                      </StatusBadge>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>

          {/* Read-Only Footer */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6E6E73]">
            <span className="inline-flex items-center gap-1 font-mono">
              <Lock className="h-3 w-3 text-[#00752E]" />
              {c.footerNote}
            </span>
            <span className="font-mono">
              {report.source} · {report.semestre}
            </span>
          </div>
        </>
      ) : null}
    </section>
  );
}
