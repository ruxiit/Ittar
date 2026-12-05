'use client';

import React from 'react';
import { motion, type PanInfo } from 'framer-motion';
import { Minus, Plus } from 'lucide-react';

/** Apple Fitness-style compact circular progress ring */
export function MiniRing({
  pct,
  color,
  size = 44,
  stroke = 4.5,
  label,
}: {
  pct: number;
  color: string;
  size?: number;
  stroke?: number;
  label?: string;
}) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(100, Math.max(0, pct));

  return (
    <div
      className="relative flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#E5E5EA"
          strokeWidth={stroke}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: circumference * (1 - clamped / 100) }}
          transition={{ type: 'spring', stiffness: 120, damping: 20 }}
        />
      </svg>
      <span
        dir="ltr"
        className="absolute font-mono text-[11px] font-bold tracking-tight text-[#1D1D1F]"
      >
        {label ?? `${Math.round(clamped)}%`}
      </span>
    </div>
  );
}

/** iOS-style interactive Toggle Switch (supports tap & horizontal swipe) */
export function AppleSwitch({
  checked,
  onChange,
  ariaLabel,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel?: string;
}) {
  function handlePanEnd(_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    if (Math.abs(info.offset.x) < 12) return;
    onChange(info.offset.x > 0);
  }

  return (
    <motion.button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      dir="ltr"
      onClick={() => onChange(!checked)}
      onPanEnd={handlePanEnd}
      whileTap={{ scale: 0.94 }}
      className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-200 ${
        checked ? 'bg-[#00752E]' : 'bg-[#D1D1D6]'
      }`}
    >
      <motion.span
        animate={{ x: checked ? 20 : 0 }}
        transition={{ type: 'spring', stiffness: 500, damping: 32 }}
        className="h-6 w-6 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.2)]"
      />
    </motion.button>
  );
}

/** Apple-style − / + stepper with clean tabular readout */
export function AppleStepper({
  value,
  min,
  max,
  step = 1,
  decimals = 0,
  unit,
  onChange,
  compact = false,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  decimals?: number;
  unit?: string;
  onChange: (next: number) => void;
  compact?: boolean;
}) {
  const clamp = (v: number) => {
    const rounded = Number((Math.round(v / step) * step).toFixed(decimals));
    return Math.min(max, Math.max(min, rounded));
  };

  return (
    <div
      dir="ltr"
      className={`inline-flex items-center rounded-full border border-[#E5E5EA] bg-[#F5F5F7] ${
        compact ? 'gap-1 p-0.5' : 'gap-1.5 p-1'
      }`}
    >
      <motion.button
        type="button"
        whileTap={{ scale: 0.88 }}
        onClick={() => onChange(clamp(value - step))}
        disabled={value <= min}
        aria-label="Decrease"
        className={`flex cursor-pointer items-center justify-center rounded-full bg-white text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.06)] transition-opacity disabled:cursor-not-allowed disabled:opacity-35 ${
          compact ? 'h-6 w-6' : 'h-7 w-7'
        }`}
      >
        <Minus className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} strokeWidth={2.5} />
      </motion.button>

      <span
        className={`font-mono font-bold text-[#1D1D1F] text-center ${
          compact ? 'min-w-[2.4rem] text-xs' : 'min-w-[3.2rem] text-sm'
        }`}
      >
        {decimals > 0 ? value.toFixed(decimals) : value}
        {unit ? <span className="ms-0.5 text-[10px] font-medium text-[#6E6E73]">{unit}</span> : null}
      </span>

      <motion.button
        type="button"
        whileTap={{ scale: 0.88 }}
        onClick={() => onChange(clamp(value + step))}
        disabled={value >= max}
        aria-label="Increase"
        className={`flex cursor-pointer items-center justify-center rounded-full bg-white text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.06)] transition-opacity disabled:cursor-not-allowed disabled:opacity-35 ${
          compact ? 'h-6 w-6' : 'h-7 w-7'
        }`}
      >
        <Plus className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} strokeWidth={2.5} />
      </motion.button>
    </div>
  );
}
