'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';

const APPLE_EASE = [0.22, 1, 0.36, 1] as const;

interface FacultyItem {
  id: string;
  logo: string;
  key: 'tech' | 'law' | 'letters' | 'sciences' | 'medicine' | 'earth';
}

const FACULTIES: FacultyItem[] = [
  { id: 'tech', logo: '/faculties/technology.png', key: 'tech' },
  { id: 'law', logo: '/ubma-logo.png', key: 'law' },
  { id: 'letters', logo: '/faculties/letters.png', key: 'letters' },
  { id: 'sciences', logo: '/ubma-logo.png', key: 'sciences' },
  { id: 'medicine', logo: '/ubma-logo.png', key: 'medicine' },
  { id: 'earth', logo: '/ubma-logo.png', key: 'earth' },
];

export function Hero() {
  const { dir, t } = useLanguage();
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % FACULTIES.length);
    }, 2600);
    return () => window.clearInterval(timer);
  }, []);

  const ArrowIcon = dir === 'rtl' ? ArrowLeft : ArrowRight;
  const activeFaculty = FACULTIES[activeIndex];
  const activeFacultyName = t.hero.faculties.items[activeFaculty.key];

  return (
    <MotionConfig reducedMotion="user">
      <section className="relative overflow-hidden border-b border-[#E5E5EA]/70 bg-white py-28 sm:py-36 lg:py-44">
        {/* Ultra-subtle transparent crimson ambient tint drifting softly along the bottom and fading upward */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <motion.div
            animate={{
              x: ['-12%', '12%', '-12%'],
              scale: [1, 1.06, 1],
            }}
            transition={{
              duration: 14,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
            className="absolute -bottom-28 left-1/4 h-72 w-1/2 rounded-full bg-[#DC220B]/[0.055] blur-3xl sm:h-88"
          />
          {/* Smooth upward fade to pure white */}
          <div className="absolute inset-0 bg-gradient-to-b from-white via-white/85 to-transparent" />
        </div>

        <div className="relative z-10 mx-auto max-w-5xl px-4 text-center sm:px-6">
          {/* Refined Smaller Headline with Black Faculty Name & Frameless Logo on One Line */}
          <motion.h1
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: APPLE_EASE }}
            className="mx-auto flex max-w-5xl flex-col items-center gap-2.5 text-2xl leading-[1.28] font-bold tracking-tight text-[#1D1D1F] sm:text-3xl lg:text-[38px]"
          >
            <span>{t.hero.availableInPrefix}</span>

            <span className="relative flex min-h-[48px] w-full items-center justify-center sm:min-h-[54px]">
              <AnimatePresence mode="wait">
                <motion.span
                  key={activeFaculty.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.34, ease: APPLE_EASE }}
                  className="inline-flex max-w-full flex-nowrap items-center justify-center gap-2.5 sm:gap-3"
                >
                  <Image
                    src={activeFaculty.logo}
                    alt={activeFacultyName}
                    width={44}
                    height={44}
                    className="h-9 w-9 shrink-0 object-contain sm:h-11 sm:w-11"
                    priority
                  />
                  <span className="truncate text-lg font-bold text-[#1D1D1F] sm:text-2xl lg:text-[32px]">
                    {activeFacultyName}
                  </span>
                </motion.span>
              </AnimatePresence>
            </span>
          </motion.h1>

          {/* Richer description explaining the idea cleanly */}
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.08, ease: APPLE_EASE }}
            className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-[#6E6E73] sm:text-base"
          >
            {t.hero.subtitle}
          </motion.p>

          {/* Two clean buttons underneath */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.14, ease: APPLE_EASE }}
            className="mt-8 flex flex-wrap items-center justify-center gap-3"
          >
            <Link
              href="/portal"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#00752E] px-6 py-2.5 text-sm font-semibold text-white transition-all hover:bg-[#005C24] sm:px-7 sm:py-3 sm:text-base"
            >
              <span>{t.hero.primaryCta}</span>
              <ArrowIcon className="h-4 w-4 shrink-0" />
            </Link>
            <a
              href="#features"
              className="inline-flex items-center justify-center rounded-full border border-[#E5E5EA] bg-white px-6 py-2.5 text-sm font-semibold text-[#1D1D1F] transition-colors hover:border-[#DC220B]/30 hover:bg-[#FDECEB]/40 hover:text-[#DC220B] sm:px-7 sm:py-3 sm:text-base"
            >
              {t.hero.secondaryCta}
            </a>
          </motion.div>
        </div>
      </section>
    </MotionConfig>
  );
}
