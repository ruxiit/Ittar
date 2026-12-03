'use client';

import React from 'react';
import { MotionConfig, motion } from 'framer-motion';
import { ArrowUpLeft, ArrowUpRight } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';

const APPLE_EASE = [0.22, 1, 0.36, 1] as const;

function FilledShieldIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2.25c-.3 0-.6.07-.88.2L4.7 5.42A2 2 0 0 0 3.5 7.24v4.62c0 4.97 3.36 9.35 8.17 10.67.22.06.44.06.66 0 4.81-1.32 8.17-5.7 8.17-10.67V7.24a2 2 0 0 0-1.2-1.82l-6.42-2.97a2.1 2.1 0 0 0-.88-.2Zm3.53 8.28-4 4a.75.75 0 0 1-1.06 0l-2-2a.75.75 0 1 1 1.06-1.06l1.47 1.47 3.47-3.47a.75.75 0 1 1 1.06 1.06Z" />
    </svg>
  );
}

function FilledQrIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M4 3a1 1 0 0 0-1 1v5a1 1 0 0 0 1 1h5a1 1 0 0 0 1-1V4a1 1 0 0 0-1-1H4Zm1.5 2.5h2v2h-2v-2ZM15 3a1 1 0 0 0-1 1v5a1 1 0 0 0 1 1h5a1 1 0 0 0 1-1V4a1 1 0 0 0-1-1h-5Zm1.5 2.5h2v2h-2v-2ZM4 14a1 1 0 0 0-1 1v5a1 1 0 0 0 1 1h5a1 1 0 0 0 1-1v-5a1 1 0 0 0-1-1H4Zm1.5 2.5h2v2h-2v-2ZM14 14h2.5v2.5H14V14Zm4.5 0H21v2.5h-2.5V14ZM14 18.5h2.5V21H14v-2.5Zm4.5 0H21V21h-2.5v-2.5Zm-2.25-2.25h2.25v2.25h-2.25v-2.25Z" />
    </svg>
  );
}

function FilledCalendarIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M7 2a1 1 0 0 1 1 1v1h8V3a1 1 0 1 1 2 0v1h1a3 3 0 0 1 3 3v2H2V7a3 3 0 0 1 3-3h1V3a1 1 0 0 1 1-1Zm15 9v8a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3v-8h20ZM7.5 14a1 1 0 1 0 0 2h3a1 1 0 1 0 0-2h-3Z" />
    </svg>
  );
}

function FilledDatabaseIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2.5c4.97 0 9 1.46 9 3.25S16.97 9 12 9 3 7.54 3 5.75 7.03 2.5 12 2.5Zm9 6.13v3.12c0 1.79-4.03 3.25-9 3.25s-9-1.46-9-3.25V8.63C4.88 9.79 8.21 10.5 12 10.5s7.12-.71 9-1.87Zm0 6v3.62c0 1.79-4.03 3.25-9 3.25s-9-1.46-9-3.25v-3.62c1.88 1.16 5.21 1.87 9 1.87s7.12-.71 9-1.87Z" />
    </svg>
  );
}

export function BentoGrid() {
  const { dir, t } = useLanguage();
  const CornerArrow = dir === 'rtl' ? ArrowUpLeft : ArrowUpRight;

  return (
    <MotionConfig reducedMotion="user">
      <section
        id="features"
        className="mx-auto max-w-6xl bg-white px-4 py-16 sm:px-6 sm:py-24"
      >
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.5, ease: APPLE_EASE }}
          className="mx-auto max-w-2xl text-center"
        >
          <h2 className="text-2xl font-bold tracking-tight text-[#1D1D1F] sm:text-4xl">
            {t.bento.title}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#6E6E73] sm:text-base">
            {t.bento.subtitle}
          </p>
        </motion.div>

        <div className="mt-12 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Top-Start Wide White Card: Private Course Resources (hover tints green) */}
          <motion.article
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, ease: APPLE_EASE }}
            className="group flex flex-col justify-between rounded-3xl border border-[#E5E5EA] bg-white p-7 shadow-[0_8px_30px_-16px_rgba(0,0,0,0.05)] transition-all duration-300 hover:border-[#00752E]/35 hover:bg-[#EAF6EE]/65 hover:shadow-[0_14px_36px_-14px_rgba(0,117,46,0.14)] lg:col-span-5"
          >
            <div className="flex items-start justify-between">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EAF6EE] text-[#00752E] transition-colors duration-300 group-hover:bg-[#00752E] group-hover:text-white">
                <FilledShieldIcon className="h-5 w-5" />
              </div>
              <CornerArrow className="h-4 w-4 text-[#C7C7CC] transition-colors group-hover:text-[#00752E]" />
            </div>

            <div className="mt-10">
              <h3 className="text-lg font-bold tracking-tight text-[#1D1D1F]">
                {t.bento.m3.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#6E6E73]">
                {t.bento.m3.description}
              </p>
            </div>
          </motion.article>

          {/* Top-Middle Compact Card: Fast QR Attendance (UBMA Crimson accent + red hover tint) */}
          <motion.article
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, delay: 0.05, ease: APPLE_EASE }}
            className="group flex flex-col justify-between rounded-3xl border border-[#E5E5EA] bg-white p-7 shadow-[0_8px_30px_-16px_rgba(0,0,0,0.05)] transition-all duration-300 hover:border-[#DC220B]/35 hover:bg-[#FDECEB]/75 hover:shadow-[0_14px_36px_-14px_rgba(220,34,11,0.14)] lg:col-span-3"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FDECEB] text-[#DC220B] transition-colors duration-300 group-hover:bg-[#DC220B] group-hover:text-white">
              <FilledQrIcon className="h-5 w-5" />
            </div>

            <div className="mt-10">
              <h3 className="text-lg font-bold tracking-tight text-[#1D1D1F]">
                {t.bento.m2.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#6E6E73]">
                {t.bento.m2.description}
              </p>
            </div>
          </motion.article>

          {/* Tall Vertical Emerald Gradient Hero Card (hover intensifies gently) */}
          <motion.article
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, delay: 0.1, ease: APPLE_EASE }}
            className="group flex min-h-[280px] flex-col justify-between rounded-3xl bg-gradient-to-b from-[#00752E] via-[#005C24] to-[#062915] p-7 text-white shadow-[0_18px_40px_-15px_rgba(0,117,46,0.35)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_24px_50px_-15px_rgba(0,117,46,0.48)] lg:col-span-4 lg:col-start-9 lg:row-span-2 lg:row-start-1"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/20 text-white backdrop-blur-sm transition-colors duration-300 group-hover:bg-white group-hover:text-[#00752E]">
              <FilledCalendarIcon className="h-5 w-5" />
            </div>

            <div className="mt-12">
              <h3 className="text-xl font-bold tracking-tight text-white">
                {t.bento.m1.title}
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-white/85">
                {t.bento.m1.description}
              </p>
            </div>
          </motion.article>

          {/* Bottom Wide White Card: PROGRES Follow-up + 100% Circle with Crimson/Green Accent */}
          <motion.article
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.45, delay: 0.12, ease: APPLE_EASE }}
            className="group flex flex-col justify-between gap-6 rounded-3xl border border-[#E5E5EA] bg-white p-7 shadow-[0_8px_30px_-16px_rgba(0,0,0,0.05)] transition-all duration-300 hover:border-[#00752E]/35 hover:bg-[#EAF6EE]/55 hover:shadow-[0_14px_36px_-14px_rgba(0,117,46,0.12)] sm:flex-row sm:items-center lg:col-span-8"
          >
            <div className="max-w-md">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EAF6EE] text-[#00752E] transition-colors duration-300 group-hover:bg-[#00752E] group-hover:text-white">
                <FilledDatabaseIcon className="h-5 w-5" />
              </div>
              <h3 className="mt-6 text-lg font-bold tracking-tight text-[#1D1D1F]">
                {t.bento.m4.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#6E6E73]">
                {t.bento.m4.description}
              </p>
            </div>

            <div className="flex shrink-0 items-center justify-center">
              <div className="relative flex h-24 w-24 items-center justify-center rounded-full border-2 border-[#00752E]/25 bg-white shadow-2xs transition-colors duration-300 group-hover:border-[#DC220B]/45">
                <span className="font-mono text-2xl font-bold text-[#00752E] transition-colors duration-300 group-hover:text-[#DC220B]">
                  {t.bento.m4.readOnlyPill}
                </span>
              </div>
            </div>
          </motion.article>
        </div>
      </section>
    </MotionConfig>
  );
}
