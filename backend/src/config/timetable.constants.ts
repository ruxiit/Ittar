export const WORKING_DAYS = [
  'SAMEDI',
  'DIMANCHE',
  'LUNDI',
  'MARDI',
  'MERCREDI',
  'JEUDI',
] as const;

export type WorkingDay = (typeof WORKING_DAYS)[number];

export const HOLIDAY_DAYS = ['VENDREDI'] as const;

export const TIME_SLOTS = [
  '08:00-09:30',
  '09:30-11:00',
  '11:00-12:30',
  '13:00-14:30',
  '14:30-16:00',
  '16:00-17:30',
  '17:30-19:00',
  '19:00-20:30',
  '20:30-22:00',
] as const;

export type CanonicalTimeSlot = (typeof TIME_SLOTS)[number];

export const MIN_DAY_MINUTES = 8 * 60; // 08:00
export const MAX_DAY_MINUTES = 22 * 60; // 22:00

export const DAY_TO_UTC_WEEKDAY: Record<WorkingDay, number> = {
  DIMANCHE: 0,
  LUNDI: 1,
  MARDI: 2,
  MERCREDI: 3,
  JEUDI: 4,
  SAMEDI: 6,
};

export function normalizeDay(day: string): string {
  return day.trim().toUpperCase();
}

export function isWorkingDay(day: string): day is WorkingDay {
  return (WORKING_DAYS as readonly string[]).includes(normalizeDay(day));
}

export function normalizeSlotString(slot: string): string {
  return slot.replace(/\s+/g, '').replace(/[–—]/g, '-');
}

export function parseSlotToMinutes(
  creneau: string
): { start: number; end: number; startStr: string; endStr: string } | null {
  const cleaned = normalizeSlotString(creneau);
  const match = cleaned.match(/^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/);
  if (!match) return null;

  const sh = Number(match[1]);
  const sm = Number(match[2]);
  const eh = Number(match[3]);
  const em = Number(match[4]);

  if (
    !Number.isInteger(sh) ||
    !Number.isInteger(sm) ||
    !Number.isInteger(eh) ||
    !Number.isInteger(em) ||
    sh < 0 ||
    sh > 23 ||
    eh < 0 ||
    eh > 23 ||
    sm < 0 ||
    sm > 59 ||
    em < 0 ||
    em > 59
  ) {
    return null;
  }

  const start = sh * 60 + sm;
  const end = eh * 60 + em;
  if (start >= end) return null;

  return {
    start,
    end,
    startStr: `${String(sh).padStart(2, '0')}:${String(sm).padStart(2, '0')}`,
    endStr: `${String(eh).padStart(2, '0')}:${String(em).padStart(2, '0')}`,
  };
}

export function isValidTimetableSlot(creneau: string): boolean {
  const parsed = parseSlotToMinutes(creneau);
  if (!parsed) return false;
  return parsed.start >= MIN_DAY_MINUTES && parsed.end <= MAX_DAY_MINUTES;
}

export function slotsOverlap(slotA: string, slotB: string): boolean {
  const a = parseSlotToMinutes(slotA);
  const b = parseSlotToMinutes(slotB);
  if (!a || !b) {
    return normalizeSlotString(slotA) === normalizeSlotString(slotB);
  }
  return a.start < b.end && b.start < a.end;
}

/**
 * Generates ISO YYYY-MM-DD dates matching jourSemaine between dateDebut and dateFin inclusive.
 */
export function generateSemesterOccurrenceDates(
  dateDebut: string,
  dateFin: string,
  jourSemaine: string
): string[] {
  const normalizedDay = normalizeDay(jourSemaine);
  if (!isWorkingDay(normalizedDay)) return [];
  const targetWeekday = DAY_TO_UTC_WEEKDAY[normalizedDay];

  const startMs = Date.parse(`${dateDebut.slice(0, 10)}T00:00:00Z`);
  const endMs = Date.parse(`${dateFin.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs > endMs) {
    return [];
  }

  const dates: string[] = [];
  const oneDayMs = 24 * 60 * 60 * 1000;
  let cursor = startMs;
  while (cursor <= endMs) {
    const dt = new Date(cursor);
    if (dt.getUTCDay() === targetWeekday) {
      dates.push(dt.toISOString().slice(0, 10));
      cursor += 7 * oneDayMs;
    } else {
      cursor += oneDayMs;
    }
  }
  return dates;
}
