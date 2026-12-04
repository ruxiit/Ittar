import React from 'react';
import { normalizeResourceCategory } from './labels';

export interface ModuleCardTheme {
  name: string;
  gradient: string;
  accent: string;
  softTint: string;
  softText: string;
}

/**
 * Curated Apple-grade Classroom palette: distinct, calm, high-contrast matte
 * gradients designed for Light Mode canvases (#FBFBFD) without neon glare.
 */
export const MODULE_THEMES: ModuleCardTheme[] = [
  {
    name: 'emerald',
    gradient: 'linear-gradient(135deg, #00752E 0%, #0E9347 100%)',
    accent: '#00752E',
    softTint: '#EAF6EE',
    softText: '#00752E',
  },
  {
    name: 'cobalt',
    gradient: 'linear-gradient(135deg, #0A66C2 0%, #2583E6 100%)',
    accent: '#0A66C2',
    softTint: '#EBF4FF',
    softText: '#0A66C2',
  },
  {
    name: 'indigo',
    gradient: 'linear-gradient(135deg, #4338CA 0%, #6358E8 100%)',
    accent: '#4338CA',
    softTint: '#EEF2FF',
    softText: '#4338CA',
  },
  {
    name: 'teal',
    gradient: 'linear-gradient(135deg, #0F766E 0%, #14968C 100%)',
    accent: '#0F766E',
    softTint: '#E6F7F5',
    softText: '#0F766E',
  },
  {
    name: 'amber',
    gradient: 'linear-gradient(135deg, #B45309 0%, #D97706 100%)',
    accent: '#B45309',
    softTint: '#FEF3C7',
    softText: '#92400E',
  },
  {
    name: 'plum',
    gradient: 'linear-gradient(135deg, #6D28D9 0%, #8B5CF6 100%)',
    accent: '#6D28D9',
    softTint: '#F3EEFF',
    softText: '#6D28D9',
  },
  {
    name: 'crimson',
    gradient: 'linear-gradient(135deg, #B91C3B 0%, #DC2F52 100%)',
    accent: '#B91C3B',
    softTint: '#FDECEB',
    softText: '#AC1300',
  },
  {
    name: 'cerulean',
    gradient: 'linear-gradient(135deg, #0369A1 0%, #0888CA 100%)',
    accent: '#0369A1',
    softTint: '#E0F2FE',
    softText: '#0369A1',
  },
];

export function getModuleTheme(index: number): ModuleCardTheme {
  const safe = Math.abs(index) % MODULE_THEMES.length;
  return MODULE_THEMES[safe];
}

export function getCategoryPillClasses(type: string): string {
  const cat = normalizeResourceCategory(type);
  if (cat === 'TP') return 'bg-[#FEF3C7] text-[#92400E] border-[#D97706]/20';
  if (cat === 'TD') return 'bg-[#E0F2FE] text-[#0369A1] border-[#0284C7]/20';
  if (cat === 'EXAMEN') return 'bg-[#FDECEB] text-[#AC1300] border-[#DC220B]/20';
  return 'bg-[#EAF6EE] text-[#00752E] border-[#00752E]/20';
}

/**
 * Lightweight Apple-style geometric SVG background decoration unique to each
 * module card variant, positioned softly behind typography.
 */
export function ModuleCardDecoration({ variant }: { variant: number }) {
  const idx = Math.abs(variant) % 8;

  switch (idx) {
    case 0:
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 240 160"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
          preserveAspectRatio="xMaxYMax slice"
        >
          <circle cx="205" cy="128" r="76" fill="none" stroke="white" strokeWidth="1.5" />
          <circle cx="205" cy="128" r="52" fill="none" stroke="white" strokeWidth="1.5" />
          <circle cx="205" cy="128" r="28" fill="white" fillOpacity="0.22" />
          <path d="M18 28h20v20" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" opacity="0.45" />
        </svg>
      );
    case 1:
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 240 160"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
          preserveAspectRatio="xMaxYMax slice"
        >
          <circle cx="195" cy="36" r="54" fill="white" fillOpacity="0.24" />
          <circle cx="222" cy="122" r="46" fill="none" stroke="white" strokeWidth="2" />
          <line x1="120" y1="160" x2="240" y2="40" stroke="white" strokeWidth="1.2" opacity="0.5" />
          <line x1="145" y1="160" x2="240" y2="65" stroke="white" strokeWidth="1.2" opacity="0.35" />
        </svg>
      );
    case 2:
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 240 160"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
          preserveAspectRatio="xMaxYMax slice"
        >
          <rect x="150" y="65" width="76" height="76" rx="22" transform="rotate(-14 188 103)" fill="white" fillOpacity="0.2" />
          <rect x="172" y="88" width="54" height="54" rx="16" transform="rotate(10 199 115)" fill="none" stroke="white" strokeWidth="1.6" />
          <circle cx="36" cy="134" r="14" fill="white" fillOpacity="0.18" />
        </svg>
      );
    case 3:
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 240 160"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
          preserveAspectRatio="xMaxYMax slice"
        >
          <path d="M0 120 Q 65 82, 130 118 T 240 100 L 240 160 L 0 160 Z" fill="white" fillOpacity="0.18" />
          <path d="M0 138 Q 75 104, 150 134 T 240 122" fill="none" stroke="white" strokeWidth="1.5" />
          <circle cx="196" cy="34" r="24" fill="none" stroke="white" strokeWidth="1.5" />
        </svg>
      );
    case 4:
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 240 160"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
          preserveAspectRatio="xMaxYMax slice"
        >
          <path d="M135 160 A 90 90 0 0 1 240 62" fill="none" stroke="white" strokeWidth="2" />
          <path d="M162 160 A 64 64 0 0 1 240 88" fill="none" stroke="white" strokeWidth="1.5" />
          <circle cx="212" cy="132" r="22" fill="white" fillOpacity="0.25" />
          <circle cx="152" cy="30" r="3" fill="white" />
          <circle cx="170" cy="30" r="3" fill="white" />
          <circle cx="188" cy="30" r="3" fill="white" />
        </svg>
      );
    case 5:
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 240 160"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
          preserveAspectRatio="xMaxYMax slice"
        >
          <rect x="148" y="20" width="84" height="32" rx="16" transform="rotate(-18 190 36)" fill="white" fillOpacity="0.22" />
          <rect x="142" y="96" width="94" height="36" rx="18" transform="rotate(-18 189 114)" fill="none" stroke="white" strokeWidth="1.6" />
          <circle cx="196" cy="132" r="10" fill="white" fillOpacity="0.3" />
        </svg>
      );
    case 6:
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 240 160"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
          preserveAspectRatio="xMaxYMax slice"
        >
          <path d="M174 28h36a10 10 0 0 1 10 10v36" fill="none" stroke="white" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M202 132h-36a10 10 0 0 1-10-10V86" fill="none" stroke="white" strokeWidth="3.5" strokeLinecap="round" opacity="0.55" />
          <circle cx="188" cy="80" r="18" fill="white" fillOpacity="0.25" />
        </svg>
      );
    default:
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 240 160"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
          preserveAspectRatio="xMaxYMax slice"
        >
          <circle cx="196" cy="112" r="62" fill="white" fillOpacity="0.14" />
          <circle cx="218" cy="74" r="34" fill="none" stroke="white" strokeWidth="1.5" />
          <circle cx="164" cy="136" r="18" fill="none" stroke="white" strokeWidth="1.5" />
        </svg>
      );
  }
}
