'use client';

import React from 'react';
import Image from 'next/image';
import { useLanguage } from '@/i18n/LanguageProvider';

export type IttarLogoVariant = 'mark' | 'lockup' | 'cobrand';
export type IttarLogoSize = 'sm' | 'md' | 'lg';

export interface IttarLogoProps {
  variant?: IttarLogoVariant;
  size?: IttarLogoSize;
  showUniversity?: boolean;
  bilingual?: boolean;
  className?: string;
}

const SIZE_CONFIG: Record<
  IttarLogoSize,
  {
    markBox: string;
    ubmaBox: string;
    ubmaPx: number;
    divider: string;
    gap: string;
    wordmark: string;
    secondaryWordmark: string;
    university: string;
  }
> = {
  sm: {
    markBox: 'h-7 w-7',
    ubmaBox: 'h-7 w-7 rounded-lg p-0.5',
    ubmaPx: 24,
    divider: 'h-5',
    gap: 'gap-2',
    wordmark: 'text-base sm:text-lg',
    secondaryWordmark: 'text-xs',
    university: 'hidden text-[11px] md:block',
  },
  md: {
    markBox: 'h-9 w-9',
    ubmaBox: 'h-9 w-9 rounded-xl p-0.5',
    ubmaPx: 32,
    divider: 'h-6',
    gap: 'gap-2.5',
    wordmark: 'text-xl sm:text-[22px]',
    secondaryWordmark: 'text-sm',
    university: 'block text-xs',
  },
  lg: {
    markBox: 'h-11 w-11',
    ubmaBox: 'h-11 w-11 rounded-xl p-1',
    ubmaPx: 36,
    divider: 'h-8',
    gap: 'gap-3',
    wordmark: 'text-2xl sm:text-[26px]',
    secondaryWordmark: 'text-sm',
    university: 'block text-xs',
  },
};

export function IttarMark({
  className = 'h-9 w-9',
  decorative = false,
}: {
  className?: string;
  decorative?: boolean;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden={decorative ? true : undefined}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : 'إطار · Ittar'}
    >
      {/* Top-right rounded framing bracket (التأطير) */}
      <path
        d="M35 12H48C50.2091 12 52 13.7909 52 16V29"
        stroke="#00752E"
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Bottom-left rounded framing bracket (التأطير) */}
      <path
        d="M12 35V48C12 50.2091 13.7909 52 16 52H29"
        stroke="#00752E"
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Centered student focal dot */}
      <circle cx="32" cy="32" r="7.5" fill="#DC220B" />
    </svg>
  );
}

export function IttarLogo({
  variant = 'lockup',
  size = 'md',
  showUniversity = false,
  bilingual = false,
  className = '',
}: IttarLogoProps) {
  const { lang, t } = useLanguage();
  const cfg = SIZE_CONFIG[size];

  if (variant === 'mark') {
    return (
      <span className={`inline-flex shrink-0 items-center justify-center ${className}`}>
        <IttarMark className={cfg.markBox} />
      </span>
    );
  }

  const primaryWord = lang === 'ar' ? 'إطار' : 'Ittar';
  const secondaryWord = lang === 'ar' ? 'Ittar' : 'إطار';

  return (
    <div className={`inline-flex min-w-0 items-center ${cfg.gap} ${className}`}>
      {variant === 'cobrand' && (
        <>
          <div
            className={`relative flex shrink-0 items-center justify-center overflow-hidden border border-[#E5E5EA] bg-white shadow-2xs ${cfg.ubmaBox}`}
          >
            <Image
              src="/ubma-logo.png"
              alt={t.brand.university}
              width={cfg.ubmaPx}
              height={cfg.ubmaPx}
              className="h-full w-full object-contain"
              priority
            />
          </div>
          <span
            aria-hidden="true"
            className={`w-px shrink-0 bg-[#E5E5EA] ${cfg.divider}`}
          />
        </>
      )}

      <span className="inline-flex shrink-0 items-center justify-center">
        <IttarMark className={cfg.markBox} decorative />
      </span>

      <div className="min-w-0">
        <div className="flex items-baseline gap-1.5 leading-none">
          <span
            className={`truncate font-bold tracking-tight text-[#1D1D1F] ${cfg.wordmark}`}
          >
            {primaryWord}
          </span>
          {bilingual && (
            <span
              aria-hidden="true"
              className={`hidden font-semibold text-[#6E6E73] sm:inline ${cfg.secondaryWordmark}`}
            >
              · {secondaryWord}
            </span>
          )}
        </div>
        {showUniversity && (
          <div className={`mt-0.5 truncate font-medium text-[#6E6E73] ${cfg.university}`}>
            {t.brand.university}
          </div>
        )}
      </div>
    </div>
  );
}
