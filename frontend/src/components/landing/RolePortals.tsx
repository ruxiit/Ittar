'use client';

import React from 'react';
import Link from 'next/link';
import { MotionConfig, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useLanguage } from '@/i18n/LanguageProvider';

const APPLE_EASE = [0.22, 1, 0.36, 1] as const;

function FilledGraduationIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M11.6 3.1a1 1 0 0 1 .8 0l9.5 4.2a1 1 0 0 1 0 1.82l-9.5 4.2a1 1 0 0 1-.8 0l-9.5-4.2a1 1 0 0 1 0-1.82l9.5-4.2ZM5.5 12.1l6.1 2.7a2.5 2.5 0 0 0 2 0l5.9-2.61V16c0 2.02-3.36 3.75-7.5 3.75S4.5 18.02 4.5 16v-3.9h1Zm15.5 1.25a.75.75 0 0 1 .75.75v4.15a.75.75 0 0 1-1.5 0V14.1a.75.75 0 0 1 .75-.75Z" />
    </svg>
  );
}

function FilledTeacherIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M4 4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h6.25v1.5H7.5a.75.75 0 0 0 0 1.5h9a.75.75 0 0 0 0-1.5h-2.75V19H20a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2H4Zm4.25 4.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4Zm-2.5 7.25c0-1.24 1.12-2.25 2.5-2.25s2.5 1.01 2.5 2.25V16h-5v-.25ZM13.5 9a.75.75 0 0 1 .75-.75h4.25a.75.75 0 0 1 0 1.5h-4.25A.75.75 0 0 1 13.5 9Zm0 3.5a.75.75 0 0 1 .75-.75h4.25a.75.75 0 0 1 0 1.5h-4.25a.75.75 0 0 1-.75-.75Z" />
    </svg>
  );
}

function FilledAdminShieldIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2.25c-.3 0-.6.07-.88.2L4.7 5.42A2 2 0 0 0 3.5 7.24v4.62c0 4.97 3.36 9.35 8.17 10.67.22.06.44.06.66 0 4.81-1.32 8.17-5.7 8.17-10.67V7.24a2 2 0 0 0-1.2-1.82l-6.42-2.97a2.1 2.1 0 0 0-.88-.2Zm0 5.5 1.03 2.09 2.3.33-1.66 1.62.39 2.3L12 13l-2.06 1.09.39-2.3-1.66-1.62 2.3-.33L12 7.75Z" />
    </svg>
  );
}

export function RolePortals() {
  const { dir, t } = useLanguage();
  const ArrowIcon = dir === 'rtl' ? ArrowLeft : ArrowRight;

  const cards = [
    {
      key: 'student' as const,
      href: '/portal?role=A1_G1',
      Icon: FilledGraduationIcon,
      cardHover:
        'hover:border-[#00752E]/40 hover:bg-[#EAF6EE]/65 hover:shadow-[0_16px_40px_-16px_rgba(0,117,46,0.16)]',
      iconBox:
        'bg-[#EAF6EE] text-[#00752E] group-hover:bg-[#00752E] group-hover:text-white',
      linkColor: 'text-[#00752E]',
      title: t.rolePortals.cards.student.title,
      description: t.rolePortals.cards.student.description,
    },
    {
      key: 'teacher' as const,
      href: '/portal?role=A2',
      Icon: FilledTeacherIcon,
      cardHover:
        'hover:border-[#005C24]/40 hover:bg-[#EAF6EE]/50 hover:shadow-[0_16px_40px_-16px_rgba(0,92,36,0.16)]',
      iconBox:
        'bg-[#ECFDF5] text-[#005C24] group-hover:bg-[#005C24] group-hover:text-white',
      linkColor: 'text-[#005C24]',
      title: t.rolePortals.cards.teacher.title,
      description: t.rolePortals.cards.teacher.description,
    },
    {
      key: 'admin' as const,
      href: '/portal?role=N1',
      Icon: FilledAdminShieldIcon,
      cardHover:
        'hover:border-[#DC220B]/40 hover:bg-[#FDECEB]/75 hover:shadow-[0_16px_40px_-16px_rgba(220,34,11,0.16)]',
      iconBox:
        'bg-[#FDECEB] text-[#DC220B] group-hover:bg-[#DC220B] group-hover:text-white',
      linkColor: 'text-[#DC220B]',
      title: t.rolePortals.cards.admin.title,
      description: t.rolePortals.cards.admin.description,
    },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <section className="border-t border-[#E5E5EA]/70 bg-white py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.5, ease: APPLE_EASE }}
            className="mx-auto max-w-2xl text-center"
          >
            <h2 className="text-2xl font-bold tracking-tight text-[#1D1D1F] sm:text-4xl">
              {t.rolePortals.title}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#6E6E73] sm:text-base">
              {t.rolePortals.subtitle}
            </p>
          </motion.div>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
            {cards.map((card, index) => {
              const IconComponent = card.Icon;
              return (
                <motion.div
                  key={card.key}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{
                    duration: 0.45,
                    delay: index * 0.06,
                    ease: APPLE_EASE,
                  }}
                >
                  <Link
                    href={card.href}
                    className={`group flex h-full flex-col justify-between rounded-3xl border border-[#E5E5EA] bg-white p-8 shadow-[0_8px_30px_-16px_rgba(0,0,0,0.05)] transition-all duration-300 hover:-translate-y-0.5 ${card.cardHover}`}
                  >
                    <div>
                      <div
                        className={`flex h-12 w-12 items-center justify-center rounded-2xl transition-colors duration-300 ${card.iconBox}`}
                      >
                        <IconComponent className="h-5 w-5" />
                      </div>
                      <h3 className="mt-6 text-lg font-bold tracking-tight text-[#1D1D1F]">
                        {card.title}
                      </h3>
                      <p className="mt-2.5 text-sm leading-relaxed text-[#6E6E73]">
                        {card.description}
                      </p>
                    </div>

                    <div
                      className={`mt-8 inline-flex items-center gap-1.5 text-sm font-semibold ${card.linkColor}`}
                    >
                      <span>{t.rolePortals.enterCta}</span>
                      <ArrowIcon className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" />
                    </div>
                  </Link>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>
    </MotionConfig>
  );
}
