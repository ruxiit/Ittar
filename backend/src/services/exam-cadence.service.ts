import type { ExamPatternWeights, ExamSpacingPattern } from '../types/domain.js';

export const ALL_EXAM_PATTERNS: readonly ExamSpacingPattern[] = [
  'DAY_BY_DAY',
  'EVERY_TWO_DAYS',
  'EVERY_THREE_DAYS',
  'TWO_DAY_BLOCKS',
  'THREE_DAY_BLOCKS',
] as const;

export const FRIDAY_UTC_DAY = 5;
export const SATURDAY_UTC_DAY = 6;

const UTC_WEEKDAY_LABELS = [
  'DIMANCHE',
  'LUNDI',
  'MARDI',
  'MERCREDI',
  'JEUDI',
  'VENDREDI',
  'SAMEDI',
] as const;

export interface CadenceGeneratorOptions {
  startDate: string; // YYYY-MM-DD
  count: number; // Number of exam dates needed
  pattern: ExamSpacingPattern;
  includeSaturday?: boolean; // default true
  keepBlocksContiguous?: boolean; // default true for multi-day blocks
  blockRestDays?: number; // default 1 working day between blocks
  holidays?: ReadonlySet<string> | string[];
}

export interface GeneratedCadenceDate {
  date: string; // YYYY-MM-DD
  weekdayUtc: number; // 0..6 (never 5)
  jourSemaine: string;
}

/**
 * Deterministic seeded PRNG (Mulberry32) for reproducible schedule exploration.
 */
export function createSeededRng(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function parseIsoDateUtc(iso: string): Date {
  const clean = iso.trim().slice(0, 10);
  const ms = Date.parse(`${clean}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean) || !Number.isFinite(ms)) {
    throw new Error(`Invalid ISO date '${iso}'. Expected YYYY-MM-DD.`);
  }
  return new Date(ms);
}

export function formatUtcIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addUtcDays(d: Date, days: number): Date {
  return new Date(d.getTime() + days * 86_400_000);
}

export function isFridayUtc(d: Date): boolean {
  return d.getUTCDay() === FRIDAY_UTC_DAY;
}

export function isValidAcademicExamDate(
  d: Date,
  includeSaturday: boolean,
  holidaySet: ReadonlySet<string>
): boolean {
  const day = d.getUTCDay();
  // Non-negotiable Friday rule: Fridays can NEVER host exams
  if (day === FRIDAY_UTC_DAY) return false;
  if (!includeSaturday && day === SATURDAY_UTC_DAY) return false;
  if (holidaySet.has(formatUtcIsoDate(d))) return false;
  return true;
}

function toHolidaySet(holidays?: ReadonlySet<string> | string[]): Set<string> {
  if (!holidays) return new Set();
  return new Set(Array.from(holidays).map((d) => d.trim().slice(0, 10)));
}

/**
 * Advances to the next valid working date >= input date (never Friday).
 */
export function nextValidExamDate(
  startIso: string,
  includeSaturday = true,
  holidays?: ReadonlySet<string> | string[]
): string {
  const holidaySet = toHolidaySet(holidays);
  let cursor = parseIsoDateUtc(startIso);
  for (let i = 0; i < 60; i += 1) {
    if (isValidAcademicExamDate(cursor, includeSaturday, holidaySet)) {
      return formatUtcIsoDate(cursor);
    }
    cursor = addUtcDays(cursor, 1);
  }
  throw new Error(`Unable to find a valid non-Friday exam date starting from ${startIso}.`);
}

/**
 * Builds a pool of valid working dates (Fridays strictly excluded) starting from startDate.
 */
export function buildValidWorkingDates(
  startDate: string,
  minCount: number,
  includeSaturday = true,
  holidays?: ReadonlySet<string> | string[]
): GeneratedCadenceDate[] {
  const holidaySet = toHolidaySet(holidays);
  let cursor = parseIsoDateUtc(startDate);
  const result: GeneratedCadenceDate[] = [];
  const maxScanDays = Math.max(minCount * 7, 365);

  for (let i = 0; i < maxScanDays && result.length < minCount; i += 1) {
    if (isValidAcademicExamDate(cursor, includeSaturday, holidaySet)) {
      const weekdayUtc = cursor.getUTCDay();
      result.push({
        date: formatUtcIsoDate(cursor),
        weekdayUtc,
        jourSemaine: UTC_WEEKDAY_LABELS[weekdayUtc],
      });
    }
    cursor = addUtcDays(cursor, 1);
  }

  return result;
}

function areCalendarConsecutive(aIso: string, bIso: string): boolean {
  const aMs = Date.parse(`${aIso}T00:00:00Z`);
  const bMs = Date.parse(`${bIso}T00:00:00Z`);
  return Math.round((bMs - aMs) / 86_400_000) === 1;
}

function canFormContiguousBlockAt(
  workingDates: GeneratedCadenceDate[],
  startIdx: number,
  blockSize: number
): boolean {
  if (startIdx + blockSize - 1 >= workingDates.length) return false;
  for (let k = 0; k < blockSize - 1; k += 1) {
    if (!areCalendarConsecutive(workingDates[startIdx + k].date, workingDates[startIdx + k + 1].date)) {
      return false;
    }
  }
  return true;
}

/**
 * Generates an ordered sequence of valid exam dates matching one of the 5 cadence patterns.
 * Guarantees ZERO Fridays in all modes.
 */
export function generateExamDates(options: CadenceGeneratorOptions): GeneratedCadenceDate[] {
  const {
    startDate,
    count,
    pattern,
    includeSaturday = true,
    keepBlocksContiguous = true,
    blockRestDays = 1,
    holidays,
  } = options;

  if (!Number.isInteger(count) || count < 0) {
    throw new Error(`Invalid exam date count '${count}'. Expected non-negative integer.`);
  }
  if (count === 0) return [];

  const restDays = Math.max(1, Math.floor(blockRestDays));
  // Allocate generous working-date runway to handle spacing + contiguous block alignment
  const workingPool = buildValidWorkingDates(
    startDate,
    Math.max(count * 5 + 30, 60),
    includeSaturday,
    holidays
  );

  if (workingPool.length === 0) {
    throw new Error('No valid exam dates could be generated.');
  }

  const chosen: GeneratedCadenceDate[] = [];

  if (pattern === 'DAY_BY_DAY') {
    for (let i = 0; i < count && i < workingPool.length; i += 1) {
      chosen.push(workingPool[i]);
    }
    return chosen;
  }

  if (pattern === 'EVERY_TWO_DAYS' || pattern === 'EVERY_THREE_DAYS') {
    const step = pattern === 'EVERY_TWO_DAYS' ? 2 : 3;
    let idx = 0;
    while (chosen.length < count && idx < workingPool.length) {
      chosen.push(workingPool[idx]);
      idx += step;
    }
    return chosen;
  }

  // Multi-day block modes: TWO_DAY_BLOCKS (blockSize=2) / THREE_DAY_BLOCKS (blockSize=3)
  const blockSize = pattern === 'TWO_DAY_BLOCKS' ? 2 : 3;
  // Determine whether a contiguous block of `blockSize` calendar days is mathematically possible
  const contiguousPossibleInWeek = includeSaturday
    ? blockSize <= 6
    : blockSize <= 5;
  const enforceContiguous = keepBlocksContiguous && contiguousPossibleInWeek;

  let idx = 0;
  while (chosen.length < count && idx < workingPool.length) {
    if (enforceContiguous) {
      let guard = 0;
      while (
        idx < workingPool.length &&
        !canFormContiguousBlockAt(workingPool, idx, blockSize) &&
        guard < 14
      ) {
        idx += 1;
        guard += 1;
      }
      if (idx >= workingPool.length) break;
    }

    for (let b = 0; b < blockSize && chosen.length < count && idx < workingPool.length; b += 1) {
      chosen.push(workingPool[idx]);
      idx += 1;
    }
    idx += restDays;
  }

  return chosen;
}

/**
 * Normalizes probability weights across all 5 spacing patterns so they sum cleanly to 100.
 */
export function normalizePatternWeights(
  weights?: ExamPatternWeights
): Record<ExamSpacingPattern, number> {
  const raw: Record<ExamSpacingPattern, number> = {
    DAY_BY_DAY: Math.max(0, Number(weights?.DAY_BY_DAY ?? 0) || 0),
    EVERY_TWO_DAYS: Math.max(0, Number(weights?.EVERY_TWO_DAYS ?? 0) || 0),
    EVERY_THREE_DAYS: Math.max(0, Number(weights?.EVERY_THREE_DAYS ?? 0) || 0),
    TWO_DAY_BLOCKS: Math.max(0, Number(weights?.TWO_DAY_BLOCKS ?? 0) || 0),
    THREE_DAY_BLOCKS: Math.max(0, Number(weights?.THREE_DAY_BLOCKS ?? 0) || 0),
  };

  const sum = Object.values(raw).reduce((acc, v) => acc + v, 0);
  if (sum <= 0) {
    return {
      DAY_BY_DAY: 20,
      EVERY_TWO_DAYS: 20,
      EVERY_THREE_DAYS: 20,
      TWO_DAY_BLOCKS: 20,
      THREE_DAY_BLOCKS: 20,
    };
  }

  const normalized: Record<ExamSpacingPattern, number> = {
    DAY_BY_DAY: Math.round((raw.DAY_BY_DAY / sum) * 1000) / 10,
    EVERY_TWO_DAYS: Math.round((raw.EVERY_TWO_DAYS / sum) * 1000) / 10,
    EVERY_THREE_DAYS: Math.round((raw.EVERY_THREE_DAYS / sum) * 1000) / 10,
    TWO_DAY_BLOCKS: Math.round((raw.TWO_DAY_BLOCKS / sum) * 1000) / 10,
    THREE_DAY_BLOCKS: Math.round((raw.THREE_DAY_BLOCKS / sum) * 1000) / 10,
  };
  return normalized;
}

/**
 * Selects one spacing pattern using seeded weighted random sampling.
 */
export function pickWeightedPattern(
  weights: Record<ExamSpacingPattern, number>,
  rng: () => number
): ExamSpacingPattern {
  const total = ALL_EXAM_PATTERNS.reduce((acc, p) => acc + Math.max(0, weights[p] ?? 0), 0);
  if (total <= 0) return 'DAY_BY_DAY';

  const target = rng() * total;
  let cumulative = 0;
  for (const pattern of ALL_EXAM_PATTERNS) {
    cumulative += Math.max(0, weights[pattern] ?? 0);
    if (target <= cumulative) {
      return pattern;
    }
  }
  return ALL_EXAM_PATTERNS[ALL_EXAM_PATTERNS.length - 1];
}
