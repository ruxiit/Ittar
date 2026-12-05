'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Atom,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Cpu,
  ExternalLink,
  FolderOpen,
  Globe,
  GraduationCap,
  Laptop,
  LayoutDashboard,
  Library,
  Mail,
  MapPin,
  Phone,
  QrCode,
  Scale,
} from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';
import { IttarLogo } from '@/components/brand/IttarLogo';
import { LanguageSwitcher } from '@/components/ui/LanguageSwitcher';

export function Footer() {
  const { t, lang } = useLanguage();

  const linkClass =
    'group inline-flex items-center gap-2 text-xs text-[#6E6E73] transition-colors hover:text-[#00752E]';

  return (
    <footer
      id="university"
      className="mt-auto border-t border-[#E5E5EA] bg-white"
    >
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        {/* Brand Row */}
        <div className="flex flex-col justify-between gap-6 border-b border-[#E5E5EA] pb-10 lg:flex-row lg:items-center">
          <div className="flex flex-wrap items-center gap-4">
            <IttarLogo variant="lockup" size="md" />
            <span className="h-6 w-px bg-[#E5E5EA]" aria-hidden="true" />
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl border border-[#E5E5EA] bg-white p-0.5">
                <Image
                  src="/ubma-logo.png"
                  alt={t.brand.university}
                  width={32}
                  height={32}
                  className="h-full w-full object-contain"
                />
              </div>
              <div>
                <div className="text-sm font-semibold text-[#1D1D1F]">
                  {t.brand.university}
                </div>
                <div className="text-xs text-[#6E6E73]">
                  {t.footer.academicCycle}
                </div>
              </div>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 rounded-full border border-[#00752E]/20 bg-[#EAF6EE] px-3.5 py-1.5 text-xs font-medium text-[#00752E]">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#00752E]" />
            <span>{t.footer.statusOperational}</span>
          </div>
        </div>

        {/* 4-Column University Links Grid (Icon beside every link, zero tech jargon) */}
        <div className="grid grid-cols-1 gap-8 py-10 sm:grid-cols-2 lg:grid-cols-4">
          {/* Column 1: UBMA & Faculties */}
          <div>
            <h3 className="text-xs font-semibold text-[#1D1D1F]">
              {t.footer.columns.ubma.heading}
            </h3>
            <ul className="mt-4 space-y-2.5">
              <li>
                <a
                  href="https://www.univ-annaba.dz"
                  target="_blank"
                  rel="noreferrer"
                  className={linkClass}
                >
                  <Globe className="h-3.5 w-3.5 shrink-0 text-[#00752E]" />
                  <span>{t.footer.columns.ubma.officialSite}</span>
                </a>
              </li>
              <li>
                <a
                  href="https://www.univ-annaba.dz"
                  target="_blank"
                  rel="noreferrer"
                  className={linkClass}
                >
                  <Cpu className="h-3.5 w-3.5 shrink-0 text-[#6E6E73] group-hover:text-[#00752E]" />
                  <span>{t.footer.columns.ubma.fsi}</span>
                </a>
              </li>
              <li>
                <a
                  href="https://www.univ-annaba.dz"
                  target="_blank"
                  rel="noreferrer"
                  className={linkClass}
                >
                  <Scale className="h-3.5 w-3.5 shrink-0 text-[#6E6E73] group-hover:text-[#00752E]" />
                  <span>{t.footer.columns.ubma.csDept}</span>
                </a>
              </li>
              <li>
                <a
                  href="https://www.univ-annaba.dz"
                  target="_blank"
                  rel="noreferrer"
                  className={linkClass}
                >
                  <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#6E6E73] group-hover:text-[#00752E]" />
                  <span>{t.footer.columns.ubma.mathDept}</span>
                </a>
              </li>
              <li>
                <a
                  href="https://www.univ-annaba.dz"
                  target="_blank"
                  rel="noreferrer"
                  className={linkClass}
                >
                  <Atom className="h-3.5 w-3.5 shrink-0 text-[#6E6E73] group-hover:text-[#00752E]" />
                  <span>{t.footer.columns.ubma.centralLibrary}</span>
                </a>
              </li>
            </ul>
          </div>

          {/* Column 2: Student Services */}
          <div>
            <h3 className="text-xs font-semibold text-[#1D1D1F]">
              {t.footer.columns.integrations.heading}
            </h3>
            <ul className="mt-4 space-y-2.5">
              <li>
                <Link href="/portal" className={linkClass}>
                  <LayoutDashboard className="h-3.5 w-3.5 shrink-0 text-[#00752E]" />
                  <span>{t.footer.columns.integrations.exclusions}</span>
                </Link>
              </li>
              <li>
                <Link href="/portal" className={linkClass}>
                  <GraduationCap className="h-3.5 w-3.5 shrink-0 text-[#6E6E73] group-hover:text-[#00752E]" />
                  <span>{t.footer.columns.integrations.progres}</span>
                </Link>
              </li>
              <li>
                <a
                  href="https://www.univ-annaba.dz"
                  target="_blank"
                  rel="noreferrer"
                  className={linkClass}
                >
                  <Library className="h-3.5 w-3.5 shrink-0 text-[#6E6E73] group-hover:text-[#00752E]" />
                  <span>{t.footer.columns.integrations.r13}</span>
                </a>
              </li>
              <li>
                <a
                  href="https://www.univ-annaba.dz"
                  target="_blank"
                  rel="noreferrer"
                  className={linkClass}
                >
                  <Laptop className="h-3.5 w-3.5 shrink-0 text-[#6E6E73] group-hover:text-[#00752E]" />
                  <span>{t.footer.columns.ubma.moodle}</span>
                </a>
              </li>
            </ul>
          </div>

          {/* Column 3: Ittar Features */}
          <div>
            <h3 className="text-xs font-semibold text-[#1D1D1F]">
              {t.footer.columns.modules.heading}
            </h3>
            <ul className="mt-4 space-y-2.5">
              <li>
                <Link href="/portal" className={linkClass}>
                  <Calendar className="h-3.5 w-3.5 shrink-0 text-[#6E6E73] group-hover:text-[#00752E]" />
                  <span>{t.footer.columns.modules.m1}</span>
                </Link>
              </li>
              <li>
                <Link href="/portal" className={linkClass}>
                  <QrCode className="h-3.5 w-3.5 shrink-0 text-[#6E6E73] group-hover:text-[#00752E]" />
                  <span>{t.footer.columns.modules.m2}</span>
                </Link>
              </li>
              <li>
                <Link href="/portal" className={linkClass}>
                  <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#6E6E73] group-hover:text-[#00752E]" />
                  <span>{t.footer.columns.modules.m3}</span>
                </Link>
              </li>
              <li>
                <Link href="/portal" className={linkClass}>
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#6E6E73] group-hover:text-[#00752E]" />
                  <span>{t.footer.columns.modules.w3}</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Campus & Contact */}
          <div>
            <h3 className="text-xs font-semibold text-[#1D1D1F]">
              {t.footer.columns.contact.heading}
            </h3>
            <ul className="mt-4 space-y-2.5 text-xs text-[#6E6E73]">
              <li className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#DC220B]" />
                <span className="leading-relaxed">
                  {t.footer.columns.contact.address}
                </span>
              </li>
              <li>
                <a
                  href="mailto:contact@univ-annaba.dz"
                  className={linkClass}
                >
                  <Mail className="h-3.5 w-3.5 shrink-0 text-[#6E6E73] group-hover:text-[#00752E]" />
                  <span>{t.footer.columns.contact.email}</span>
                </a>
              </li>
              <li className="flex items-center gap-2">
                <Phone className="h-3.5 w-3.5 shrink-0 text-[#6E6E73]" />
                <span dir="ltr">{t.footer.columns.contact.phone}</span>
              </li>
              <li className="flex items-center gap-2">
                <Clock className="h-3.5 w-3.5 shrink-0 text-[#6E6E73]" />
                <span>{t.footer.columns.contact.hours}</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="flex flex-col items-start justify-between gap-4 border-t border-[#E5E5EA] pt-6 sm:flex-row sm:items-center">
          <p className="text-xs text-[#6E6E73]">{t.footer.copyright}</p>
          <div className="flex flex-wrap items-center gap-3">
            <a
              href="https://ceil.univ-annaba.dz"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-3.5 py-1.5 text-[11px] font-medium text-[#1D1D1F] transition-colors hover:border-[#00752E]/40 hover:bg-[#EAF6EE]"
            >
              <span>
                {lang === 'ar'
                  ? 'CEIL · الموارد اللغوية'
                  : lang === 'fr'
                    ? 'CEIL · Ressources linguistiques'
                    : 'CEIL · Language Center'}
              </span>
              <ExternalLink className="h-3.5 w-3.5 text-[#00752E]" />
            </a>
            <LanguageSwitcher compact />
          </div>
        </div>
      </div>
    </footer>
  );
}
