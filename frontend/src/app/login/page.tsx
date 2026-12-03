'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { IttarLogo } from '@/components/brand/IttarLogo';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { Lang } from '@/i18n/dictionaries';
import { ApiError } from '@/lib/api';
import {
  AUTH_QUICK_ACCOUNTS,
  loginWithCredentials,
  verifyCurrentSession,
} from '@/lib/auth';

interface LoginCopy {
  backHome: string;
  badge: string;
  title: string;
  subtitle: string;
  emailLabel: string;
  emailPlaceholder: string;
  passwordLabel: string;
  passwordPlaceholder: string;
  submitBtn: string;
  submittingBtn: string;
  quickTitle: string;
  quickHint: string;
  securityNote: string;
  checkingSession: string;
  defaultError: string;
}

const COPY: Record<Lang, LoginCopy> = {
  ar: {
    backHome: 'العودة للرئيسية',
    badge: 'بوابة المصادقة الموحدة · UBMA',
    title: 'تسجيل الدخول إلى منصة إطار',
    subtitle: 'أدخل بريدك الجامعي وكلمة المرور للوصول إلى فضاء دورك البيداغوجي.',
    emailLabel: 'البريد الجامعي',
    emailPlaceholder: 'name@ubma.dz',
    passwordLabel: 'كلمة المرور',
    passwordPlaceholder: '••••••••',
    submitBtn: 'تسجيل الدخول',
    submittingBtn: 'جارٍ التحقق...',
    quickTitle: 'حسابات سريعة لجميع الأدوار (كلمة المرور: Ittar2026!)',
    quickHint: 'انقر لتعبئة البيانات وتجربة تسجيل الدخول الفعلي لأي دور:',
    securityNote: 'جلسة مشفّرة برمز JWT وصلاحيات معزولة حسب الدور.',
    checkingSession: 'جارٍ التحقق من الجلسة الحالية...',
    defaultError: 'تعذر تسجيل الدخول. يرجى التحقق من البريد وكلمة المرور.',
  },
  fr: {
    backHome: 'Retour à l’accueil',
    badge: 'AUTHENTIFICATION UNIFIÉE · UBMA',
    title: 'Connexion à la plateforme Ittar',
    subtitle: 'Saisissez votre email universitaire et mot de passe pour accéder à votre espace.',
    emailLabel: 'Email universitaire',
    emailPlaceholder: 'nom@ubma.dz',
    passwordLabel: 'Mot de passe',
    passwordPlaceholder: '••••••••',
    submitBtn: 'Se connecter',
    submittingBtn: 'Vérification...',
    quickTitle: 'Comptes de démonstration (Mot de passe : Ittar2026!)',
    quickHint: 'Cliquez pour pré-remplir et tester la connexion réelle pour chaque rôle :',
    securityNote: 'Session JWT signée avec contrôle d’accès strict par rôle.',
    checkingSession: 'Vérification de la session active...',
    defaultError: 'Échec de connexion. Vérifiez vos identifiants.',
  },
  en: {
    backHome: 'Back to Home',
    badge: 'UNIFIED AUTHENTICATION · UBMA',
    title: 'Sign in to Ittar',
    subtitle: 'Enter your university email and password to access your role-scoped workspace.',
    emailLabel: 'University Email',
    emailPlaceholder: 'name@ubma.dz',
    passwordLabel: 'Password',
    passwordPlaceholder: '••••••••',
    submitBtn: 'Sign In',
    submittingBtn: 'Signing in...',
    quickTitle: 'Quick-Fill Accounts (Password: Ittar2026!)',
    quickHint: 'Click any role chip to autofill and test real credential login:',
    securityNote: 'Signed JWT session with strict role-based access control.',
    checkingSession: 'Verifying current session...',
    defaultError: 'Sign in failed. Please check your credentials.',
  },
};

function LoginContent() {
  const { lang, dir } = useLanguage();
  const c = COPY[lang];
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextRaw = searchParams.get('next');
  const nextPath = nextRaw && nextRaw.startsWith('/') ? nextRaw : '/portal';

  const [checkingSession, setCheckingSession] = useState(true);
  const [email, setEmail] = useState('chef.dept@ubma.dz');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    (async () => {
      const existingUser = await verifyCurrentSession();
      if (!active) return;
      if (existingUser) {
        router.replace(nextPath);
        return;
      }
      setCheckingSession(false);
    })();

    return () => {
      active = false;
    };
  }, [nextPath, router]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!email.trim() || !password) return;

    setSubmitting(true);
    setErrorMessage(null);
    try {
      await loginWithCredentials(email.trim(), password);
      router.replace(nextPath);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else if (err instanceof Error) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage(c.defaultError);
      }
    } finally {
      setSubmitting(false);
    }
  }

  function handleQuickFill(accountEmail: string) {
    setEmail(accountEmail);
    setPassword('Ittar2026!');
    setErrorMessage(null);
  }

  return (
    <div dir={dir} className="flex min-h-screen flex-col bg-[#FBFBFD] text-[#1D1D1F]">
      {/* Minimal Top Bar */}
      <header className="border-b border-[#E5E5EA]/80 bg-white/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              aria-label={c.backHome}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E5E5EA] bg-[#F5F5F7] text-[#1D1D1F] transition-colors hover:bg-white"
            >
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
            </Link>
            <IttarLogo variant="lockup" size="sm" />
          </div>

          <LanguageSwitcher compact />
        </div>
      </header>

      {/* Main Centered Login Card */}
      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:px-6 sm:py-12">
        {checkingSession ? (
          <div className="w-full max-w-md rounded-3xl border border-[#E5E5EA] bg-white p-8 text-center shadow-[0_12px_40px_-16px_rgba(0,0,0,0.08)]">
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-[#00752E]" />
            <p className="mt-3 text-sm font-medium text-[#6E6E73]">{c.checkingSession}</p>
          </div>
        ) : (
          <div className="w-full max-w-md space-y-5">
            <div className="rounded-3xl border border-[#E5E5EA] bg-white p-6 shadow-[0_20px_60px_-24px_rgba(0,0,0,0.08)] sm:p-8">
              {/* Institutional Emblem & Title */}
              <div className="flex flex-col items-center text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F5F5F7] p-2">
                  <Image
                    src="/ubma-logo.png"
                    alt="UBMA"
                    width={44}
                    height={44}
                    unoptimized
                    className="h-11 w-11 object-contain"
                  />
                </div>
                <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#EAF6EE] px-3 py-1 font-mono text-[10px] font-bold text-[#00752E]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>{c.badge}</span>
                </span>
                <h1 className="mt-3 text-xl font-bold tracking-tight text-[#1D1D1F] sm:text-2xl">
                  {c.title}
                </h1>
                <p className="mt-1.5 text-xs leading-relaxed text-[#6E6E73] sm:text-sm">
                  {c.subtitle}
                </p>
              </div>

              {/* Error Alert */}
              {errorMessage && (
                <div
                  role="alert"
                  className="mt-5 flex items-start gap-2.5 rounded-2xl border border-[#DC220B]/25 bg-[#FDECEB] p-3 text-xs font-medium text-[#991B1B]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC220B]" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Credentials Form */}
              <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="login-email"
                    className="mb-1.5 block text-xs font-semibold text-[#1D1D1F]"
                  >
                    {c.emailLabel}
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
                    <input
                      id="login-email"
                      type="email"
                      dir="ltr"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={c.emailPlaceholder}
                      className="w-full rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] py-2.5 pe-4 ps-10 text-sm text-[#1D1D1F] outline-none transition-colors focus:border-[#00752E] focus:bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="mb-1.5 block text-xs font-semibold text-[#1D1D1F]"
                  >
                    {c.passwordLabel}
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute top-1/2 start-3.5 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      dir="ltr"
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={c.passwordPlaceholder}
                      className="w-full rounded-2xl border border-[#E5E5EA] bg-[#F5F5F7] py-2.5 pe-11 ps-10 text-sm text-[#1D1D1F] outline-none transition-colors focus:border-[#00752E] focus:bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label="Toggle password visibility"
                      className="absolute top-1/2 end-3 -translate-y-1/2 rounded-lg p-1 text-[#6E6E73] transition-colors hover:text-[#1D1D1F]"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || !email.trim() || !password}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#00752E] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#005C24] disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <KeyRound className="h-4 w-4" />
                  )}
                  <span>{submitting ? c.submittingBtn : c.submitBtn}</span>
                </button>
              </form>

              <p className="mt-4 text-center text-[11px] text-[#6E6E73]">{c.securityNote}</p>
            </div>

            {/* Quick-Fill Accounts for All 6 Roles */}
            <div className="rounded-3xl border border-[#E5E5EA] bg-white p-4 shadow-2xs sm:p-5">
              <div className="text-xs font-bold text-[#1D1D1F]">{c.quickTitle}</div>
              <p className="mt-0.5 text-[11px] text-[#6E6E73]">{c.quickHint}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {AUTH_QUICK_ACCOUNTS.map((acc) => {
                  const selected = email.trim().toLowerCase() === acc.email.toLowerCase();
                  const label =
                    lang === 'ar' ? acc.labelAr : lang === 'fr' ? acc.labelFr : acc.labelEn;
                  return (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => handleQuickFill(acc.email)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition-all ${
                        selected
                          ? 'border-[#00752E] bg-[#EAF6EE] text-[#00752E]'
                          : 'border-[#E5E5EA] bg-[#F5F5F7] text-[#1D1D1F] hover:border-[#00752E]/40 hover:bg-white'
                      }`}
                    >
                      <span className="font-mono text-[10px] font-bold opacity-75">{acc.code}</span>
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#FBFBFD] text-sm text-[#6E6E73]">
          …
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
