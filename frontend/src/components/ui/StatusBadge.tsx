'use client';

import React from 'react';

export type StatusVariant = 'green' | 'orange' | 'red';

interface StatusBadgeProps {
  variant: StatusVariant;
  children: React.ReactNode;
  pulse?: boolean;
  mono?: boolean;
  icon?: React.ReactNode;
  className?: string;
}

const VARIANT_STYLES: Record<StatusVariant, { container: string; dot: string }> = {
  green: {
    container: 'bg-[#EAF6EE] text-[#00752E] border-[#00752E]/20',
    dot: 'bg-[#00752E]',
  },
  orange: {
    container: 'bg-[#FEF3C7] text-[#D97706] border-[#D97706]/25',
    dot: 'bg-[#D97706]',
  },
  red: {
    container: 'bg-[#FDECEB] text-[#DC220B] border-[#DC220B]/20',
    dot: 'bg-[#DC220B]',
  },
};

export function StatusBadge({
  variant,
  children,
  pulse = false,
  mono = false,
  icon,
  className = '',
}: StatusBadgeProps) {
  const styles = VARIANT_STYLES[variant];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium leading-none whitespace-nowrap ${
        mono ? 'font-mono' : ''
      } ${styles.container} ${className}`}
    >
      {icon ? (
        <span className="inline-flex shrink-0 items-center">{icon}</span>
      ) : (
        <span className="relative flex h-1.5 w-1.5 shrink-0">
          {pulse && (
            <span
              className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${styles.dot}`}
            />
          )}
          <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${styles.dot}`} />
        </span>
      )}
      <span>{children}</span>
    </span>
  );
}
