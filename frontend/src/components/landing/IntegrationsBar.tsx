'use client';

import React from 'react';
import { MotionConfig, motion } from 'framer-motion';
import { useLanguage } from '@/i18n/LanguageProvider';
import {
  CalendarIcsIcon,
  DockerIcon,
  OpenApiIcon,
  ProgresIcon,
  QrPwaIcon,
  R13Icon,
  SupabaseIcon,
} from '@/components/landing/EcosystemIcons';

const APPLE_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function IntegrationsBar() {
  const { t } = useLanguage();

  const items = [
    {
      key: 'progres',
      icon: ProgresIcon,
      data: t.integrations.items.progres,
      span: 'lg:col-span-3',
    },
    {
      key: 'r13',
      icon: R13Icon,
      data: t.integrations.items.r13,
      span: 'lg:col-span-3',
    },
    {
      key: 'supabase',
      icon: SupabaseIcon,
      data: t.integrations.items.supabase,
      span: 'lg:col-span-3',
    },
    {
      key: 'ics',
      icon: CalendarIcsIcon,
      data: t.integrations.items.ics,
      span: 'lg:col-span-3',
    },
    {
      key: 'openapi',
      icon: OpenApiIcon,
      data: t.integrations.items.openapi,
      span: 'lg:col-span-4',
    },
    {
      key: 'docker',
      icon: DockerIcon,
      data: t.integrations.items.docker,
      span: 'lg:col-span-4',
    },
    {
      key: 'qrPwa',
      icon: QrPwaIcon,
      data: t.integrations.items.qrPwa,
      span: 'lg:col-span-4',
    },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <section
        id="integrations"
        className="border-b border-[#E5E5EA] bg-[#F5F5F7]/65 py-14 sm:py-20"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5, ease: APPLE_EASE }}
            className="flex flex-col justify-between gap-4 md:flex-row md:items-end"
          >
            <div className="max-w-2xl">
              <div className="font-mono text-xs font-semibold uppercase tracking-wider text-[#00752E]">
                {t.integrations.eyebrow}
              </div>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#1D1D1F] sm:text-3xl">
                {t.integrations.title}
              </h2>
            </div>
            <p className="max-w-md text-sm leading-relaxed text-[#6E6E73]">
              {t.integrations.subtitle}
            </p>
          </motion.div>

          <div className="mt-8 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-12">
            {items.map((item, idx) => {
              const IconComponent = item.icon;
              return (
                <motion.div
                  key={item.key}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{
                    duration: 0.45,
                    delay: idx * 0.04,
                    ease: APPLE_EASE,
                  }}
                  className={`${item.span} group flex flex-col justify-between rounded-2xl border border-[#E5E5EA] bg-white p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#D1D1D6] hover:shadow-[0_12px_30px_-14px_rgba(29,29,31,0.1)]`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E5E5EA] bg-[#F5F5F7] text-[#1D1D1F] transition-colors group-hover:border-[#00752E]/25 group-hover:bg-[#EAF6EE]/50">
                      <IconComponent className="h-5 w-5" />
                    </div>
                    <span className="rounded-full border border-[#E5E5EA] bg-[#FBFBFD] px-2.5 py-0.5 font-mono text-[10px] font-semibold tracking-wide text-[#00752E]">
                      {item.data.tag}
                    </span>
                  </div>

                  <div className="mt-4">
                    <h3 className="text-sm font-bold tracking-tight text-[#1D1D1F]">
                      {item.data.name}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[#6E6E73]">
                      {item.data.desc}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>
    </MotionConfig>
  );
}
