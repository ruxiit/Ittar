'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';
import { IttarLogo } from '@/components/brand/IttarLogo';

export function Navbar() {
  const { t } = useLanguage();

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-40 w-full px-3 pt-3 sm:px-6">
      <div className="pointer-events-auto mx-auto flex h-14 max-w-3xl items-center justify-between gap-2 rounded-full border border-[#00752E]/25 bg-[#EAF6EE]/92 px-4 shadow-[0_12px_32px_-12px_rgba(0,117,46,0.20)] backdrop-blur-xl transition-all duration-300 ease-out sm:px-5">
        <Link
          href="/"
          className="flex min-w-0 items-center focus:outline-none"
        >
          <IttarLogo variant="lockup" size="md" />
        </Link>

        <nav
          aria-label="Primary"
          className="hidden items-center gap-6 text-sm font-medium text-[#6E6E73] md:flex"
        >
          <a
            href="#features"
            className="transition-colors hover:text-[#1D1D1F]"
          >
            {t.nav.modules}
          </a>
          <a
            href="#university"
            className="transition-colors hover:text-[#1D1D1F]"
          >
            {t.nav.university}
          </a>
        </nav>

        <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
          <LanguageSwitcher compact />
          <Link
            href="/login"
            className="inline-flex items-center gap-1 rounded-full bg-[#00752E] px-3 py-1.5 text-xs font-semibold text-white transition-all hover:bg-[#005C24]"
          >
            <span className="whitespace-nowrap">{t.nav.portalCta}</span>
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
          </Link>
        </div>
      </div>
    </header>
  );
}
