'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';
import { IttarLogo } from '@/components/brand/IttarLogo';

export function Navbar() {
  const { t } = useLanguage();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 24);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-40 w-full transition-all duration-300 ease-out ${
        scrolled ? 'px-3 pt-3 sm:px-6' : 'px-0 pt-0'
      }`}
    >
      <div
        className={`mx-auto flex items-center justify-between gap-2 transition-all duration-300 ease-out ${
          scrolled
            ? 'h-14 max-w-3xl rounded-full border border-[#00752E]/25 bg-[#EAF6EE]/92 px-4 shadow-[0_12px_32px_-12px_rgba(0,117,46,0.20)] backdrop-blur-xl sm:px-5'
            : 'h-16 max-w-6xl rounded-none border-b border-[#E5E5EA]/70 bg-white/95 px-4 backdrop-blur-md sm:px-6'
        }`}
      >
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
            href="/portal"
            className={`inline-flex items-center gap-1 rounded-full bg-[#00752E] font-semibold text-white transition-all hover:bg-[#005C24] ${
              scrolled
                ? 'px-3 py-1.5 text-xs'
                : 'px-3.5 py-1.5 text-xs sm:px-4 sm:py-2 sm:text-sm'
            }`}
          >
            <span className="whitespace-nowrap">{t.nav.portalCta}</span>
            <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
          </Link>
        </div>
      </div>
    </header>
  );
}
