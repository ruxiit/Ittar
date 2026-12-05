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
      <section
        id="hero"
        className="relative flex min-h-[540px] items-end overflow-hidden border-b border-[#E5E5EA]/70 bg-[#0B1912] pt-44 pb-16 sm:min-h-[620px] sm:pt-56 sm:pb-20 lg:min-h-[680px] lg:pt-64 lg:pb-24"
      >
        {/* University Campus Entrance Background Image (UBMA Annaba) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <Image
            src="/ubma-campus.jpg"
            alt="Université Badji Mokhtar - Annaba (UBMA)"
            fill
            priority
            sizes="100vw"
            className="object-cover object-[center_24%]"
          />
          {/* Leave upper arch sign crisp and readable; smooth contrast scrim below for headline & CTAs */}
          <div className="absolute inset-0 bg-gradient-to-t from-[#09140E]/92 via-[#09140E]/58 via-45% to-[#09140E]/15" />
          <div className="absolute inset-0 bg-gradient-to-b from-black/15 via-transparent to-transparent" />
        </div>

        <div className="relative z-10 mx-auto w-full max-w-5xl px-4 text-center sm:px-6">
          {/* Refined Headline with Glass Pill Faculty Switcher */}
          <motion.h1
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: APPLE_EASE }}
            className="mx-auto flex max-w-5xl flex-col items-center gap-3 text-2xl leading-[1.28] font-bold tracking-tight text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)] sm:text-3xl lg:text-[40px]"
          >
            <span>{t.hero.availableInPrefix}</span>

            <span className="relative flex min-h-[52px] w-full items-center justify-center sm:min-h-[58px]">
              <AnimatePresence mode="wait">
                <motion.span
                  key={activeFaculty.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.34, ease: APPLE_EASE }}
                  className="inline-flex max-w-full flex-nowrap items-center justify-center gap-2.5 rounded-full border border-white/25 bg-white/15 px-4 py-1.5 backdrop-blur-md shadow-lg sm:gap-3 sm:px-5 sm:py-2"
                >
                  <Image
                    src={activeFaculty.logo}
                    alt={activeFacultyName}
                    width={40}
                    height={40}
                    className="h-8 w-8 shrink-0 rounded-full bg-white/95 object-contain p-0.5 sm:h-10 sm:w-10"
                    priority
                  />
                  <span className="truncate text-base font-bold text-white sm:text-xl lg:text-[26px]">
                    {activeFacultyName}
                  </span>
                </motion.span>
              </AnimatePresence>
            </span>
          </motion.h1>

          {/* Subtitle */}
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.08, ease: APPLE_EASE }}
            className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-white/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.5)] sm:text-base"
          >
            {t.hero.subtitle}
          </motion.p>

          {/* Primary & Secondary CTAs */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.14, ease: APPLE_EASE }}
            className="mt-8 flex flex-wrap items-center justify-center gap-3"
          >
            <Link
              href="/portal"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#00752E] px-6 py-2.5 text-sm font-semibold text-white shadow-lg transition-all hover:bg-[#008A37] sm:px-7 sm:py-3 sm:text-base"
            >
              <span>{t.hero.primaryCta}</span>
              <ArrowIcon className="h-4 w-4 shrink-0" />
            </Link>
            <a
              href="#features"
              className="inline-flex items-center justify-center rounded-full border border-white/35 bg-white/15 px-6 py-2.5 text-sm font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/25 sm:px-7 sm:py-3 sm:text-base"
            >
              {t.hero.secondaryCta}
            </a>
          </motion.div>
        </div>
      </section>
    </MotionConfig>
  );
}
