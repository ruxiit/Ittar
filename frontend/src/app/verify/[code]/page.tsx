'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  CalendarCheck,
  FileCheck2,
  GraduationCap,
  QrCode,
  ShieldCheck,
  ShieldX,
  UserX,
} from 'lucide-react';
import { IttarLogo } from '@/components/brand/IttarLogo';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { Lang } from '@/i18n/dictionaries';
import { ApiError, apiRequest } from '@/lib/api';

interface VerifyDecisionPayload {
  id: string;
  statut: string;
  pdf_verification_code: string;
  etudiant_nom: string;
  etudiant_matricule: string | null;
  module_code: string;
  module_nom: string;
  nb_absences_non_justifiees: number;
  nb_absences_justifiees?: number;
  nb_absences_totales?: number;
  max_absences_non_justifiees?: number;
  max_absences_totales?: number;
  date_decision: string | null;
}

interface VerifyResponse {
  verified: boolean;
  decision?: VerifyDecisionPayload;
  error?: string;
}

function formatDecisionDate(iso: string | null | undefined, lang: Lang): string {
  if (!iso) return '—';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso;
  const locale = lang === 'ar' ? 'ar-DZ' : lang === 'en' ? 'en-GB' : 'fr-FR';
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ts));
}

const COPY: Record<
  Lang,
  {
    backHome: string;
    openPortal: string;
    eyebrow: string;
    pageTitle: string;
    pageDesc: string;
    loading: string;
    verifiedBadge: string;
    verifiedHeading: string;
    verifiedSub: string;
    invalidBadge: string;
    invalidHeading: string;
    invalidSub: string;
    codeLabel: string;
    studentLabel: string;
    matriculeLabel: string;
    moduleLabel: string;
    absenceRateLabel: string;
    decisionStatusLabel: string;
    decisionDateLabel: string;
    statutConfirmed: string;
    statutProposed: string;
    statutRefused: string;
    statutExonere: string;
    statutPendingChef: string;
    footerLegal: string;
  }
> = {
  ar: {
    backHome: 'الرئيسية',
    openPortal: 'فتح البوابة',
    eyebrow: 'UBMA · التحقق العمومي من الشهادات',
    pageTitle: 'التحقق من صحة قرار بيداغوجي',
    pageDesc:
      'بوابة عمومية للتحقق الفوري من أصالة قرارات الإقصاء الصادرة عن جامعة باجي مختار - عنابة.',
    loading: 'جاري التحقق من رمز الوثيقة...',
    verifiedBadge: 'وثيقة أصلية موثّقة',
    verifiedHeading: 'تم التحقق من صحة القرار البيداغوجي',
    verifiedSub: 'هذا الرمز مطابق لسجل رسمي صادر عن منصة إطار — جامعة باجي مختار عنابة.',
    invalidBadge: 'رمز غير صالح · 404',
    invalidHeading: 'تعذّر التحقق من هذه الوثيقة',
    invalidSub: 'لم يتم العثور على أي قرار رسمي مطابق لهذا الرمز في سجلات الجامعة.',
    codeLabel: 'رمز التحقق',
    studentLabel: 'الطالب(ة)',
    matriculeLabel: 'رقم التسجيل',
    moduleLabel: 'المقياس',
    absenceRateLabel: 'سجل الغيابات المحتسب',
    decisionStatusLabel: 'حالة القرار',
    decisionDateLabel: 'تاريخ البتّ',
    statutConfirmed: 'إقصاء مصادق عليه (N2)',
    statutProposed: 'محال للعميد (N2)',
    statutRefused: 'رفض المصادقة (N2)',
    statutExonere: 'تبرير مقبول (N1)',
    statutPendingChef: 'قيد نظر رئيس القسم (N1)',
    footerLegal: 'منصة إطار · جامعة باجي مختار - عنابة · التحقق التشفيري من الوثائق',
  },
  fr: {
    backHome: 'Accueil',
    openPortal: 'Portail',
    eyebrow: 'UBMA · VÉRIFICATION PUBLIQUE',
    pageTitle: 'Vérification d’Authenticité Documentaire',
    pageDesc:
      'Portail public permettant de contrôler l’authenticité d’une décision pédagogique officielle de l’Université Badji Mokhtar – Annaba.',
    loading: 'Vérification du code en cours...',
    verifiedBadge: 'Document Officiel Vérifié',
    verifiedHeading: 'Décision Pédagogique Authentifiée',
    verifiedSub:
      'Ce code correspond à un acte officiel enregistré sur la plateforme Ittar — UBMA.',
    invalidBadge: 'Code Invalide · 404',
    invalidHeading: 'Document Introuvable ou Non Valide',
    invalidSub:
      'Aucune décision officielle ne correspond à ce code de vérification dans le registre UBMA.',
    codeLabel: 'Code de vérification',
    studentLabel: 'Étudiant(e)',
    matriculeLabel: 'Matricule',
    moduleLabel: 'Module',
    absenceRateLabel: 'Compteurs d’absences',
    decisionStatusLabel: 'Statut de la décision',
    decisionDateLabel: 'Date de décision',
    statutConfirmed: 'EXCLUSION CONFIRMÉE (N2)',
    statutProposed: 'TRANSMIS AU DOYEN (N2)',
    statutRefused: 'PROPOSITION REFUSÉE (N2)',
    statutExonere: 'RÉGULARISÉ (N1)',
    statutPendingChef: 'EXAMEN CHEF DÉPT (N1)',
    footerLegal: 'Ittar · Université Badji Mokhtar – Annaba · Registre de vérification public',
  },
  en: {
    backHome: 'Home',
    openPortal: 'Open Portal',
    eyebrow: 'UBMA · PUBLIC VERIFICATION',
    pageTitle: 'Official Document Verification',
    pageDesc:
      'Public registry to verify the authenticity of official academic exclusion decisions issued by Badji Mokhtar University – Annaba.',
    loading: 'Verifying certificate code...',
    verifiedBadge: 'Verified Official Record',
    verifiedHeading: 'Authentic Academic Decision Confirmed',
    verifiedSub:
      'This verification code matches an official signed record in the Ittar — UBMA registry.',
    invalidBadge: 'Invalid Code · 404',
    invalidHeading: 'Certificate Could Not Be Verified',
    invalidSub:
      'No official decision matches this verification code in the UBMA registry.',
    codeLabel: 'Verification Code',
    studentLabel: 'Student',
    matriculeLabel: 'Matricule',
    moduleLabel: 'Module',
    absenceRateLabel: 'Absence Counters',
    decisionStatusLabel: 'Decision Status',
    decisionDateLabel: 'Decision Date',
    statutConfirmed: 'CONFIRMED EXCLUSION (N2)',
    statutProposed: 'WITH DEAN (N2)',
    statutRefused: 'PROPOSAL REFUSED (N2)',
    statutExonere: 'CLEARED (N1)',
    statutPendingChef: 'DEPT HEAD REVIEW (N1)',
    footerLegal: 'Ittar · Badji Mokhtar University – Annaba · Public Verification Registry',
  },
};

function VerifyCodeContent() {
  const params = useParams<{ code: string }>();
  const rawCode = Array.isArray(params?.code) ? params.code[0] : params?.code || '';
  const decodedCode = (() => {
    try {
      return decodeURIComponent(rawCode).trim();
    } catch {
      return rawCode.trim();
    }
  })();

  const { lang } = useLanguage();
  const c = COPY[lang];

  const [loading, setLoading] = useState(true);
  const [result, setResult] = useState<VerifyResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const effectiveLoading = Boolean(decodedCode) && loading;

  useEffect(() => {
    if (!decodedCode) return;
    let active = true;

    (async () => {
      try {
        const data = await apiRequest<VerifyResponse>(
          `/verify/${encodeURIComponent(decodedCode)}`,
          { skipAuth: true }
        );
        if (!active) return;
        setResult(data);
        setErrorMessage(data.verified ? null : data.error || c.invalidSub);
      } catch (err) {
        if (!active) return;
        setResult({ verified: false });
        setErrorMessage(err instanceof ApiError ? err.message : c.invalidSub);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [decodedCode, c.invalidSub]);

  function getDecisionStatusLabel(statut: string): string {
    if (statut === 'CONFIRMEE') return c.statutConfirmed;
    if (statut === 'REFUSEE') return c.statutRefused;
    if (statut === 'EXONERE') return c.statutExonere;
    if (statut === 'EN_ATTENTE_CHEF') return c.statutPendingChef;
    return c.statutProposed;
  }

  const isVerified = Boolean(result?.verified && result.decision);
  const decision = result?.decision;

  return (
    <div className="flex min-h-screen flex-col bg-[#FBFBFD] text-[#1D1D1F]">
      {/* Light Mode Header */}
      <header className="sticky top-0 z-30 border-b border-[#E5E5EA] bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href="/"
              aria-label={c.backHome}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E5E5EA] bg-[#F5F5F7] text-[#1D1D1F] transition-colors hover:bg-white"
            >
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
            </Link>
            <IttarLogo variant="cobrand" size="md" showUniversity />
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              href="/portal"
              className="hidden rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3 py-1.5 text-xs font-medium text-[#1D1D1F] transition-colors hover:bg-white sm:inline-flex"
            >
              {c.openPortal}
            </Link>
            <LanguageSwitcher compact />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-3xl flex-1 px-3 py-8 sm:px-6 sm:py-12">
        <div className="text-center">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-white px-3 py-1 font-mono text-[11px] font-semibold text-[#00752E]">
            <QrCode className="h-3.5 w-3.5" />
            <span>{c.eyebrow}</span>
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#1D1D1F] sm:text-3xl">
            {c.pageTitle}
          </h1>
          <p className="mx-auto mt-2 max-w-xl text-xs leading-relaxed text-[#6E6E73] sm:text-sm">
            {c.pageDesc}
          </p>
        </div>

        {/* Certificate Card */}
        {effectiveLoading ? (
          <div className="mt-8 rounded-3xl border border-[#E5E5EA] bg-white p-8 text-center shadow-xs">
            <div className="mx-auto h-10 w-10 animate-pulse rounded-full bg-[#EAF6EE]" />
            <p className="mt-4 text-sm font-medium text-[#6E6E73]">{c.loading}</p>
            <div className="mt-2 break-all font-mono text-xs text-[#6E6E73]">{decodedCode}</div>
          </div>
        ) : isVerified && decision ? (
          <article className="mt-8 overflow-hidden rounded-3xl border border-[#00752E]/30 bg-white shadow-[0_20px_50px_-20px_rgba(0,117,46,0.18)]">
            {/* Green Verified Banner */}
            <div className="border-b border-[#00752E]/20 bg-[#EAF6EE] p-5 sm:p-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#00752E] text-white">
                    <ShieldCheck className="h-6 w-6" />
                  </div>
                  <div>
                    <StatusBadge variant="green" mono>
                      {c.verifiedBadge}
                    </StatusBadge>
                    <h2 className="mt-2 text-lg font-bold text-[#1D1D1F] sm:text-xl">
                      {c.verifiedHeading}
                    </h2>
                    <p className="mt-0.5 text-xs text-[#00752E]">{c.verifiedSub}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Certificate Details */}
            <div className="space-y-4 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] px-4 py-3">
                <span className="text-xs font-medium text-[#6E6E73]">{c.codeLabel}</span>
                <span className="font-mono text-sm font-bold text-[#00752E]">
                  {decision.pdf_verification_code}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-4">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[#6E6E73]">
                    <GraduationCap className="h-3.5 w-3.5 text-[#00752E]" />
                    <span>{c.studentLabel}</span>
                  </div>
                  <div className="mt-1.5 text-base font-bold text-[#1D1D1F]">
                    {decision.etudiant_nom}
                  </div>
                  <div className="mt-0.5 font-mono text-xs text-[#6E6E73]">
                    {c.matriculeLabel}: {decision.etudiant_matricule || '—'}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-4">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[#6E6E73]">
                    <FileCheck2 className="h-3.5 w-3.5 text-[#00752E]" />
                    <span>{c.moduleLabel}</span>
                  </div>
                  <div className="mt-1.5 font-mono text-sm font-bold text-[#00752E]">
                    {decision.module_code}
                  </div>
                  <div className="mt-0.5 text-xs font-medium text-[#1D1D1F]">
                    {decision.module_nom}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-4">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[#6E6E73]">
                    <UserX className="h-3.5 w-3.5 text-[#DC220B]" />
                    <span>{c.absenceRateLabel}</span>
                  </div>
                  <div className="mt-1.5 font-mono text-base font-bold text-[#DC220B]">
                    {decision.nb_absences_non_justifiees ?? 0}/{decision.max_absences_non_justifiees ?? 3} NJ
                  </div>
                  <div className="mt-0.5 font-mono text-xs text-[#6E6E73]">
                    {decision.nb_absences_totales ?? decision.nb_absences_non_justifiees ?? 0}/
                    {decision.max_absences_totales ?? 5} ({decision.nb_absences_justifiees ?? 0} just.)
                  </div>
                </div>

                <div className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-4">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[#6E6E73]">
                    <CalendarCheck className="h-3.5 w-3.5 text-[#00752E]" />
                    <span>{c.decisionDateLabel}</span>
                  </div>
                  <div className="mt-1.5 text-sm font-bold text-[#1D1D1F]">
                    {formatDecisionDate(decision.date_decision, lang)}
                  </div>
                  <div className="mt-1">
                    <StatusBadge
                      variant={
                        decision.statut === 'CONFIRMEE'
                          ? 'red'
                          : decision.statut === 'REFUSEE'
                            ? 'green'
                            : 'orange'
                      }
                      mono
                    >
                      {getDecisionStatusLabel(decision.statut)}
                    </StatusBadge>
                  </div>
                </div>
              </div>
            </div>
          </article>
        ) : (
          <article className="mt-8 overflow-hidden rounded-3xl border border-[#DC220B]/30 bg-white shadow-[0_20px_50px_-20px_rgba(220,34,11,0.14)]">
            <div className="border-b border-[#DC220B]/20 bg-[#FDECEB] p-5 sm:p-6">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#DC220B] text-white">
                  <ShieldX className="h-6 w-6" />
                </div>
                <div>
                  <StatusBadge variant="red" mono>
                    {c.invalidBadge}
                  </StatusBadge>
                  <h2 className="mt-2 text-lg font-bold text-[#AC1300] sm:text-xl">
                    {c.invalidHeading}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#AC1300]">
                    {errorMessage || c.invalidSub}
                  </p>
                </div>
              </div>
            </div>

            <div className="p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] px-4 py-3">
                <span className="text-xs font-medium text-[#6E6E73]">{c.codeLabel}</span>
                <span className="break-all font-mono text-sm font-bold text-[#DC220B]">
                  {decodedCode || '—'}
                </span>
              </div>
            </div>
          </article>
        )}
      </main>

      <footer className="border-t border-[#E5E5EA] bg-white py-4 text-center text-[11px] text-[#6E6E73]">
        {c.footerLegal}
      </footer>
    </div>
  );
}

export default function VerifyCodePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#FBFBFD] text-sm font-medium text-[#6E6E73]">
          …
        </div>
      }
    >
      <VerifyCodeContent />
    </Suspense>
  );
}
