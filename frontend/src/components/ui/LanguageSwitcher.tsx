'use client';

import React from 'react';
import { useLanguage } from '@/i18n/LanguageProvider';
import type { Lang } from '@/i18n/dictionaries';

const LANGUAGES: { code: Lang; label: string; ariaLabel: string }[] = [
  { code: 'ar', label: 'AR', ariaLabel: 'العربية' },
  { code: 'fr', label: 'FR', ariaLabel: 'Français' },
  { code: 'en', label: 'EN', ariaLabel: 'English' },
];

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { lang, setLang } = useLanguage();

  return (
    <div
      dir="ltr"
      role="group"
      aria-label="Language selector"
      className="inline-flex items-center rounded-full border border-[#E5E5EA] bg-[#F5F5F7] p-0.5"
    >
      {LANGUAGES.map((item) => {
        const active = lang === item.code;
        return (
          <button
            key={item.code}
            type="button"
            onClick={() => setLang(item.code)}
            aria-pressed={active}
            aria-label={item.ariaLabel}
            className={`rounded-full font-mono text-[11px] font-semibold tracking-wide transition-all duration-150 cursor-pointer ${
              compact ? 'px-2 py-1' : 'px-2.5 py-1'
            } ${
              active
                ? 'bg-white text-[#1D1D1F] shadow-[0_1px_3px_rgba(29,29,31,0.08)]'
                : 'text-[#6E6E73] hover:text-[#1D1D1F]'
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
