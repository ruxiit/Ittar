import crypto from 'node:crypto';
import type {
  ExamPatternWeights,
  ExamScheduleEntry,
  ExamSchedulingMode,
  ExamSpacingPattern,
} from '../types/domain.js';
import {
  ALL_EXAM_PATTERNS,
  createSeededRng,
  generateExamDates,
  isFridayUtc,
  normalizePatternWeights,
  parseIsoDateUtc,
  pickWeightedPattern,
  type GeneratedCadenceDate,
} from './exam-cadence.service.js';

export const DEFAULT_EXAM_TIME_SLOTS = [
  '08:30-10:00',
  '10:30-12:00',
  '13:30-15:00',
] as const;

export interface ExamProfessorInput {
  id: string;
  name: string;
  codeOrEmail?: string;
  unavailableDates?: string[];
}

export interface ExamClassInput {
  id: string;
  name: string;
  studentCount: number;
  defaultAmphiId?: string | null;
}

export interface ExamModuleInput {
  id: string;
  name: string;
  code: string;
  professorId: string;
  classId: string;
  durationMinutes?: number;
  requiredAmphiId?: string | null;
}

export interface ExamAmphiInput {
  id: string;
  name: string;
  capacity: number;
  unavailableDates?: string[];
}

export interface ExamGeneratorConfig {
  startDate: string; // YYYY-MM-DD
  includeSaturday?: boolean; // default true
  maxExamsPerClassPerDay?: number; // default 1
  keepBlocksContiguous?: boolean; // default true
  blockRestDays?: number; // default 1
  schedulingMode: ExamSchedulingMode;
  patternWeights?: ExamPatternWeights;
  timeSlots?: string[];
  seed?: number;
  candidateRuns?: number;
  holidays?: string[];
}

export interface ExamGeneratorInput {
  professors: ExamProfessorInput[];
  classes: ExamClassInput[];
  modules: ExamModuleInput[];
  amphitheatres: ExamAmphiInput[];
  config: ExamGeneratorConfig;
}

export interface ExamConflictDiagnostic {
  moduleId: string;
  moduleCode: string;
  moduleName: string;
  classId: string;
  className: string;
  professorId: string;
  professorName: string;
  reason: string;
}

export interface ExamScheduleSuccess {
  ok: true;
  seed: number;
  qualityScore: number;
  schedulingMode: ExamSchedulingMode;
  normalizedWeights: Record<ExamSpacingPattern, number>;
  classPatterns: Record<string, ExamSpacingPattern>;
  cadenceDatesUsed: string[];
  entries: ExamScheduleEntry[];
  metrics: {
    totalExams: number;
    defaultAmphiMatches: number;
    professorSameDayBackToBackCount: number;
    fridayExamsCount: number;
    distinctExamDays: number;
    candidatesEvaluated: number;
  };
}

export interface ExamScheduleFailure {
  ok: false;
  seed: number;
  schedulingMode: ExamSchedulingMode;
  error: string;
  diagnostics: ExamConflictDiagnostic[];
}

export type ExamScheduleResult = ExamScheduleSuccess | ExamScheduleFailure;

interface CandidatePlacement {
  date: string;
  jourSemaine: string;
  timeSlot: string;
  amphi: ExamAmphiInput;
  usedDefaultAmphi: boolean;
}

interface SolverState {
  roomBusy: Set<string>; // `${date}|${slot}|${amphiId}`
  profBusy: Set<string>; // `${date}|${slot}|${profId}`
  classBusy: Set<string>; // `${date}|${slot}|${classId}`
  classDailyCount: Map<string, number>; // `${date}|${classId}` -> count
  profDaySlotIndices: Map<string, Set<number>>; // `${date}|${profId}` -> slot indices
}

function normalizeTimeSlots(rawSlots?: string[]): string[] {
  const source =
    Array.isArray(rawSlots) && rawSlots.length > 0
      ? rawSlots
      : [...DEFAULT_EXAM_TIME_SLOTS];
  const cleaned = source
    .map((s) => s.trim().replace(/[–—]/g, '-'))
    .filter((s) => s.length > 0);
  const unique = Array.from(new Set(cleaned));
  if (unique.length === 0) {
    throw new Error('At least one daily exam time slot is required.');
  }
  return unique;
}

function validateAndIndexInput(input: ExamGeneratorInput): {
  profMap: Map<string, ExamProfessorInput>;
  classMap: Map<string, ExamClassInput>;
  amphiMap: Map<string, ExamAmphiInput>;
  timeSlots: string[];
  includeSaturday: boolean;
  maxExamsPerClassPerDay: number;
  keepBlocksContiguous: boolean;
  blockRestDays: number;
  holidaySet: Set<string>;
} {
  if (!input || !input.config?.startDate) {
    throw new Error('startDate is required.');
  }
  parseIsoDateUtc(input.config.startDate);

  const profMap = new Map(input.professors.map((p) => [p.id, p]));
  const classMap = new Map(input.classes.map((c) => [c.id, c]));
  const amphiMap = new Map(input.amphitheatres.map((a) => [a.id, a]));

  for (const mod of input.modules) {
    if (!profMap.has(mod.professorId)) {
      throw new Error(`Module '${mod.code}' references unknown professor '${mod.professorId}'.`);
    }
    if (!classMap.has(mod.classId)) {
      throw new Error(`Module '${mod.code}' references unknown class/cohort '${mod.classId}'.`);
    }
    if (mod.requiredAmphiId && !amphiMap.has(mod.requiredAmphiId)) {
      throw new Error(
        `Module '${mod.code}' requires unknown amphitheatre '${mod.requiredAmphiId}'.`
      );
    }
  }

  const timeSlots = normalizeTimeSlots(input.config.timeSlots);
  const includeSaturday = input.config.includeSaturday ?? true;
  const maxExamsPerClassPerDay = Math.max(
    1,
    Math.floor(input.config.maxExamsPerClassPerDay ?? 1)
  );
  const keepBlocksContiguous = input.config.keepBlocksContiguous ?? true;
  const blockRestDays = Math.max(1, Math.floor(input.config.blockRestDays ?? 1));
  const holidaySet = new Set(
    (input.config.holidays ?? []).map((d) => d.trim().slice(0, 10))
  );

  return {
    profMap,
    classMap,
    amphiMap,
    timeSlots,
    includeSaturday,
    maxExamsPerClassPerDay,
    keepBlocksContiguous,
    blockRestDays,
    holidaySet,
  };
}

function isPlacementValid(
  mod: ExamModuleInput,
  cohort: ExamClassInput,
  prof: ExamProfessorInput,
  cand: CandidatePlacement,
  state: SolverState,
  maxExamsPerClassPerDay: number
): boolean {
  // Hard constraint 1: Never Friday
  const parsedDate = parseIsoDateUtc(cand.date);
  if (isFridayUtc(parsedDate)) return false;

  // Unavailability checks
  if (prof.unavailableDates?.includes(cand.date)) return false;
  if (cand.amphi.unavailableDates?.includes(cand.date)) return false;

  // Hard constraint 5: Capacity & required amphitheatre
  if (mod.requiredAmphiId && cand.amphi.id !== mod.requiredAmphiId) return false;
  if (cand.amphi.capacity < cohort.studentCount) return false;

  // Hard constraint 2: No amphitheatre double-booking
  if (state.roomBusy.has(`${cand.date}|${cand.timeSlot}|${cand.amphi.id}`)) return false;

  // Hard constraint 3: No professor double-booking
  if (state.profBusy.has(`${cand.date}|${cand.timeSlot}|${prof.id}`)) return false;

  // Hard constraint 4: No class double-booking & daily cap
  if (state.classBusy.has(`${cand.date}|${cand.timeSlot}|${cohort.id}`)) return false;
  const dailyCount = state.classDailyCount.get(`${cand.date}|${cohort.id}`) ?? 0;
  if (dailyCount >= maxExamsPerClassPerDay) return false;

  return true;
}

function buildModuleDomain(
  mod: ExamModuleInput,
  cohort: ExamClassInput,
  prof: ExamProfessorInput,
  classDates: GeneratedCadenceDate[],
  timeSlots: string[],
  amphitheatres: ExamAmphiInput[]
): CandidatePlacement[] {
  const validRooms = amphitheatres
    .filter((a) => {
      if (mod.requiredAmphiId && a.id !== mod.requiredAmphiId) return false;
      return a.capacity >= cohort.studentCount;
    })
    .sort((a, b) => {
      const aDef = cohort.defaultAmphiId === a.id ? 0 : 1;
      const bDef = cohort.defaultAmphiId === b.id ? 0 : 1;
      if (aDef !== bDef) return aDef - bDef;
      // Preserve larger amphis for larger classes by fitting tighter capacity first
      return a.capacity - b.capacity;
    });

  const domain: CandidatePlacement[] = [];
  for (const d of classDates) {
    if (prof.unavailableDates?.includes(d.date)) continue;
    for (const slot of timeSlots) {
      for (const room of validRooms) {
        if (room.unavailableDates?.includes(d.date)) continue;
        domain.push({
          date: d.date,
          jourSemaine: d.jourSemaine,
          timeSlot: slot,
          amphi: room,
          usedDefaultAmphi:
            Boolean(cohort.defaultAmphiId && room.id === cohort.defaultAmphiId) ||
            Boolean(mod.requiredAmphiId && room.id === mod.requiredAmphiId),
        });
      }
    }
  }
  return domain;
}

function scoreSchedule(
  entries: ExamScheduleEntry[],
  timeSlotOrder: Map<string, number>
): {
  qualityScore: number;
  defaultAmphiMatches: number;
  professorSameDayBackToBackCount: number;
  distinctExamDays: number;
} {
  if (entries.length === 0) {
    return {
      qualityScore: 100,
      defaultAmphiMatches: 0,
      professorSameDayBackToBackCount: 0,
      distinctExamDays: 0,
    };
  }

  let defaultAmphiMatches = 0;
  const profDaySlots = new Map<string, number[]>();
  const daySet = new Set<string>();

  for (const e of entries) {
    if (e.usedDefaultAmphi) defaultAmphiMatches += 1;
    daySet.add(e.date);
    const key = `${e.date}|${e.professorId}`;
    const list = profDaySlots.get(key) ?? [];
    list.push(timeSlotOrder.get(e.timeSlot) ?? 0);
    profDaySlots.set(key, list);
  }

  let backToBackCount = 0;
  let multiSameDayPenalty = 0;
  for (const slots of profDaySlots.values()) {
    if (slots.length <= 1) continue;
    const sorted = [...slots].sort((a, b) => a - b);
    multiSameDayPenalty += (sorted.length - 1) * 4;
    for (let i = 1; i < sorted.length; i += 1) {
      if (sorted[i] - sorted[i - 1] <= 1) {
        backToBackCount += 1;
      }
    }
  }

  const defaultRatio = defaultAmphiMatches / entries.length;
  const rawScore = 65 + defaultRatio * 35 - backToBackCount * 8 - multiSameDayPenalty;
  const qualityScore = Math.max(0, Math.min(100, Math.round(rawScore * 10) / 10));

  return {
    qualityScore,
    defaultAmphiMatches,
    professorSameDayBackToBackCount: backToBackCount,
    distinctExamDays: daySet.size,
  };
}

function diagnoseImpossibleConstraints(params: {
  modules: ExamModuleInput[];
  profMap: Map<string, ExamProfessorInput>;
  classMap: Map<string, ExamClassInput>;
  amphitheatres: ExamAmphiInput[];
  domains: Map<string, CandidatePlacement[]>;
  classDatesMap: Map<string, GeneratedCadenceDate[]>;
  timeSlots: string[];
  maxExamsPerClassPerDay: number;
}): ExamConflictDiagnostic[] {
  const {
    modules,
    profMap,
    classMap,
    amphitheatres,
    domains,
    classDatesMap,
    timeSlots,
    maxExamsPerClassPerDay,
  } = params;

  const diagnostics: ExamConflictDiagnostic[] = [];
  const maxRoomCapacity = amphitheatres.reduce((max, a) => Math.max(max, a.capacity), 0);

  // 1. Direct empty-domain module diagnostics (capacity, required room, unavailability)
  for (const mod of modules) {
    const cohort = classMap.get(mod.classId)!;
    const prof = profMap.get(mod.professorId)!;
    const dom = domains.get(mod.id) ?? [];

    if (dom.length === 0) {
      let reason = `No valid (date, timeSlot, amphitheatre) placement exists for module ${mod.code}.`;
      if (mod.requiredAmphiId) {
        const reqRoom = amphitheatres.find((a) => a.id === mod.requiredAmphiId);
        if (reqRoom && reqRoom.capacity < cohort.studentCount) {
          reason = `Required amphitheatre ${reqRoom.name} has capacity ${reqRoom.capacity} < ${cohort.studentCount} students for class ${cohort.name}.`;
        } else {
          reason = `Required amphitheatre ${reqRoom?.name ?? mod.requiredAmphiId} or professor ${prof.name} has no compatible available dates.`;
        }
      } else if (maxRoomCapacity < cohort.studentCount) {
        reason = `No amphitheatre has sufficient capacity (>= ${cohort.studentCount} students) for class ${cohort.name} (largest room: ${maxRoomCapacity} seats).`;
      } else if ((classDatesMap.get(cohort.id)?.length ?? 0) === 0) {
        reason = `No valid non-Friday exam dates available for class ${cohort.name}.`;
      } else {
        reason = `Professor ${prof.name} or compatible amphitheatres are unavailable across all candidate exam dates for ${cohort.name}.`;
      }
      diagnostics.push({
        moduleId: mod.id,
        moduleCode: mod.code,
        moduleName: mod.name,
        classId: cohort.id,
        className: cohort.name,
        professorId: prof.id,
        professorName: prof.name,
        reason,
      });
    }
  }

  // 2. Class daily/window bottleneck check
  const modulesByClass = new Map<string, ExamModuleInput[]>();
  for (const mod of modules) {
    const arr = modulesByClass.get(mod.classId) ?? [];
    arr.push(mod);
    modulesByClass.set(mod.classId, arr);
  }
  for (const [classId, classMods] of modulesByClass.entries()) {
    const cohort = classMap.get(classId)!;
    const datesCount = classDatesMap.get(classId)?.length ?? 0;
    const classCapacity = datesCount * Math.min(maxExamsPerClassPerDay, timeSlots.length);
    if (classMods.length > classCapacity) {
      const sampleMod = classMods[0];
      const prof = profMap.get(sampleMod.professorId)!;
      diagnostics.push({
        moduleId: sampleMod.id,
        moduleCode: sampleMod.code,
        moduleName: sampleMod.name,
        classId: cohort.id,
        className: cohort.name,
        professorId: prof.id,
        professorName: prof.name,
        reason: `Class ${cohort.name} has ${classMods.length} exams but only ${classCapacity} slot-day capacity (${datesCount} days × max ${maxExamsPerClassPerDay}/day).`,
      });
    }
  }

  // 3. Global/Professor concurrency bottleneck if individual domains looked non-empty
  if (diagnostics.length === 0) {
    const modulesByProf = new Map<string, ExamModuleInput[]>();
    for (const mod of modules) {
      const arr = modulesByProf.get(mod.professorId) ?? [];
      arr.push(mod);
      modulesByProf.set(mod.professorId, arr);
    }

    for (const [profId, profMods] of modulesByProf.entries()) {
      const distinctSlots = new Set<string>();
      for (const m of profMods) {
        for (const cand of domains.get(m.id) ?? []) {
          distinctSlots.add(`${cand.date}|${cand.timeSlot}`);
        }
      }
      if (profMods.length > distinctSlots.size) {
        const prof = profMap.get(profId)!;
        const first = profMods[0];
        const cohort = classMap.get(first.classId)!;
        diagnostics.push({
          moduleId: first.id,
          moduleCode: first.code,
          moduleName: first.name,
          classId: cohort.id,
          className: cohort.name,
          professorId: prof.id,
          professorName: prof.name,
          reason: `Professor ${prof.name} is assigned ${profMods.length} exams across only ${distinctSlots.size} available (date, timeSlot) combinations.`,
        });
      }
    }
  }

  if (diagnostics.length === 0 && modules.length > 0) {
    const first = modules[0];
    const cohort = classMap.get(first.classId)!;
    const prof = profMap.get(first.professorId)!;
    diagnostics.push({
      moduleId: first.id,
      moduleCode: first.code,
      moduleName: first.name,
      classId: cohort.id,
      className: cohort.name,
      professorId: prof.id,
      professorName: prof.name,
      reason: `Combinatorial bottleneck: ${modules.length} exams cannot be packed into the available (${amphitheatres.length} amphitheatre(s) × ${timeSlots.length} slot(s)/day) non-overlapping capacity without conflict.`,
    });
  }

  return diagnostics;
}

function runSingleCspAttempt(params: {
  input: ExamGeneratorInput;
  profMap: Map<string, ExamProfessorInput>;
  classMap: Map<string, ExamClassInput>;
  timeSlots: string[];
  includeSaturday: boolean;
  maxExamsPerClassPerDay: number;
  keepBlocksContiguous: boolean;
  blockRestDays: number;
  holidaySet: Set<string>;
  normalizedWeights: Record<ExamSpacingPattern, number>;
  seed: number;
}): ExamScheduleResult {
  const {
    input,
    profMap,
    classMap,
    timeSlots,
    includeSaturday,
    maxExamsPerClassPerDay,
    keepBlocksContiguous,
    blockRestDays,
    holidaySet,
    normalizedWeights,
    seed,
  } = params;

  const rng = createSeededRng(seed);
  const timeSlotOrder = new Map(timeSlots.map((slot, idx) => [slot, idx]));

  if (input.modules.length === 0) {
    return {
      ok: true,
      seed,
      qualityScore: 100,
      schedulingMode: input.config.schedulingMode,
      normalizedWeights,
      classPatterns: {},
      cadenceDatesUsed: [],
      entries: [],
      metrics: {
        totalExams: 0,
        defaultAmphiMatches: 0,
        professorSameDayBackToBackCount: 0,
        fridayExamsCount: 0,
        distinctExamDays: 0,
        candidatesEvaluated: 1,
      },
    };
  }

  // Group modules by class so each class gets its cadence exam dates
  const classModulesCount = new Map<string, number>();
  for (const mod of input.modules) {
    classModulesCount.set(mod.classId, (classModulesCount.get(mod.classId) ?? 0) + 1);
  }

  const classPatterns: Record<string, ExamSpacingPattern> = {};
  const classDatesMap = new Map<string, GeneratedCadenceDate[]>();

  // Calculate runway needed across all classes (accounting for concurrent room/prof sharing)
  const totalSlotsPerDay = timeSlots.length;
  const maxConcurrentRooms = Math.max(1, input.amphitheatres.length);
  const globalMinDays = Math.ceil(input.modules.length / Math.max(1, totalSlotsPerDay * maxConcurrentRooms));

  for (const cohort of input.classes) {
    const modCount = classModulesCount.get(cohort.id) ?? 0;
    if (modCount === 0) continue;

    const pattern: ExamSpacingPattern =
      input.config.schedulingMode === 'PROBABILISTIC'
        ? pickWeightedPattern(normalizedWeights, rng)
        : input.config.schedulingMode;

    classPatterns[cohort.id] = pattern;
    // Generate enough cadence dates to guarantee feasibility even under room/prof contention
    const perClassMinDays = Math.ceil(modCount / Math.min(maxExamsPerClassPerDay, totalSlotsPerDay));
    const neededDates = Math.max(perClassMinDays + 4, globalMinDays + 4);
    const dates = generateExamDates({
      startDate: input.config.startDate,
      count: neededDates,
      pattern,
      includeSaturday,
      keepBlocksContiguous,
      blockRestDays,
      holidays: holidaySet,
    });
    classDatesMap.set(cohort.id, dates);
  }

  const domains = new Map<string, CandidatePlacement[]>();
  for (const mod of input.modules) {
    const cohort = classMap.get(mod.classId)!;
    const prof = profMap.get(mod.professorId)!;
    const dates = classDatesMap.get(cohort.id) ?? [];
    domains.set(
      mod.id,
      buildModuleDomain(mod, cohort, prof, dates, timeSlots, input.amphitheatres)
    );
  }

  // Fast fail if any module already has an empty domain
  const emptyDomainExists = input.modules.some((m) => (domains.get(m.id)?.length ?? 0) === 0);
  if (emptyDomainExists) {
    return {
      ok: false,
      seed,
      schedulingMode: input.config.schedulingMode,
      error: 'Unable to schedule all exams due to impossible constraints.',
      diagnostics: diagnoseImpossibleConstraints({
        modules: input.modules,
        profMap,
        classMap,
        amphitheatres: input.amphitheatres,
        domains,
        classDatesMap,
        timeSlots,
        maxExamsPerClassPerDay,
      }),
    };
  }

  const state: SolverState = {
    roomBusy: new Set(),
    profBusy: new Set(),
    classBusy: new Set(),
    classDailyCount: new Map(),
    profDaySlotIndices: new Map(),
  };

  const chosenByModId = new Map<string, CandidatePlacement>();
  const unassigned = new Set(input.modules.map((m) => m.id));
  const modMap = new Map(input.modules.map((m) => [m.id, m]));
  let backtracks = 0;
  const MAX_BACKTRACKS = 15_000;

  function scoreCandidateOrdering(mod: ExamModuleInput, cand: CandidatePlacement): number {
    const cohort = classMap.get(mod.classId)!;
    const classDayLoad = state.classDailyCount.get(`${cand.date}|${cohort.id}`) ?? 0;
    const profSlots = state.profDaySlotIndices.get(`${cand.date}|${mod.professorId}`);
    const slotIdx = timeSlotOrder.get(cand.timeSlot) ?? 0;

    let backToBackPenalty = 0;
    if (profSlots && profSlots.size > 0) {
      backToBackPenalty += profSlots.size * 10;
      for (const existingIdx of profSlots) {
        if (Math.abs(existingIdx - slotIdx) <= 1) backToBackPenalty += 20;
      }
    }

    const defaultBonus = cand.usedDefaultAmphi ? -30 : 0;
    const dayBonus = classDayLoad * 100;
    const jitter = rng() * 0.5;
    return dayBonus + backToBackPenalty + defaultBonus + jitter;
  }

  function solveMrv(): boolean {
    if (unassigned.size === 0) return true;
    if (backtracks > MAX_BACKTRACKS) return false;

    // Minimum Remaining Values (MRV): pick unassigned module with fewest valid placements
    let bestMod: ExamModuleInput | null = null;
    let bestCandidates: CandidatePlacement[] = [];

    for (const modId of unassigned) {
      const mod = modMap.get(modId)!;
      const cohort = classMap.get(mod.classId)!;
      const prof = profMap.get(mod.professorId)!;
      const valid = (domains.get(modId) ?? []).filter((cand) =>
        isPlacementValid(mod, cohort, prof, cand, state, maxExamsPerClassPerDay)
      );

      if (valid.length === 0) {
        return false; // Forward-check failure
      }

      if (
        !bestMod ||
        valid.length < bestCandidates.length ||
        (valid.length === bestCandidates.length && rng() < 0.25)
      ) {
        bestMod = mod;
        bestCandidates = valid;
        if (valid.length === 1) break;
      }
    }

    if (!bestMod) return false;
    const chosenMod = bestMod;
    const cohort = classMap.get(chosenMod.classId)!;

    // Order candidates: lowest soft-constraint penalty + randomized tie-breaking
    const ordered = [...bestCandidates].sort(
      (a, b) => scoreCandidateOrdering(chosenMod, a) - scoreCandidateOrdering(chosenMod, b)
    );

    unassigned.delete(chosenMod.id);

    for (const cand of ordered) {
      const rKey = `${cand.date}|${cand.timeSlot}|${cand.amphi.id}`;
      const pKey = `${cand.date}|${cand.timeSlot}|${chosenMod.professorId}`;
      const cKey = `${cand.date}|${cand.timeSlot}|${cohort.id}`;
      const cdKey = `${cand.date}|${cohort.id}`;
      const pdKey = `${cand.date}|${chosenMod.professorId}`;
      const slotIdx = timeSlotOrder.get(cand.timeSlot) ?? 0;

      state.roomBusy.add(rKey);
      state.profBusy.add(pKey);
      state.classBusy.add(cKey);
      state.classDailyCount.set(cdKey, (state.classDailyCount.get(cdKey) ?? 0) + 1);
      const profSet = state.profDaySlotIndices.get(pdKey) ?? new Set<number>();
      const hadSlot = profSet.has(slotIdx);
      profSet.add(slotIdx);
      state.profDaySlotIndices.set(pdKey, profSet);
      chosenByModId.set(chosenMod.id, cand);

      if (solveMrv()) return true;

      // Undo assignment on backtrack
      backtracks += 1;
      chosenByModId.delete(chosenMod.id);
      state.roomBusy.delete(rKey);
      state.profBusy.delete(pKey);
      state.classBusy.delete(cKey);
      const prevCount = state.classDailyCount.get(cdKey) ?? 1;
      if (prevCount <= 1) state.classDailyCount.delete(cdKey);
      else state.classDailyCount.set(cdKey, prevCount - 1);
      if (!hadSlot) {
        profSet.delete(slotIdx);
        if (profSet.size === 0) state.profDaySlotIndices.delete(pdKey);
      }

      if (backtracks > MAX_BACKTRACKS) break;
    }

    unassigned.add(chosenMod.id);
    return false;
  }

  const solved = solveMrv();
  if (!solved) {
    return {
      ok: false,
      seed,
      schedulingMode: input.config.schedulingMode,
      error: 'No conflict-free exam schedule found within constraint space.',
      diagnostics: diagnoseImpossibleConstraints({
        modules: input.modules,
        profMap,
        classMap,
        amphitheatres: input.amphitheatres,
        domains,
        classDatesMap,
        timeSlots,
        maxExamsPerClassPerDay,
      }),
    };
  }

  const entries: ExamScheduleEntry[] = input.modules.map((mod) => {
    const cohort = classMap.get(mod.classId)!;
    const prof = profMap.get(mod.professorId)!;
    const cand = chosenByModId.get(mod.id)!;
    return {
      id: crypto.randomUUID(),
      moduleId: mod.id,
      moduleCode: mod.code,
      moduleName: mod.name,
      professorId: prof.id,
      professorName: prof.name,
      classId: cohort.id,
      className: cohort.name,
      studentCount: cohort.studentCount,
      amphiId: cand.amphi.id,
      amphiName: cand.amphi.name,
      amphiCapacity: cand.amphi.capacity,
      date: cand.date,
      jourSemaine: cand.jourSemaine,
      timeSlot: cand.timeSlot,
      durationMinutes: mod.durationMinutes ?? 90,
      usedDefaultAmphi: cand.usedDefaultAmphi,
      patternApplied: classPatterns[cohort.id] ?? 'DAY_BY_DAY',
    };
  });

  entries.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    const sA = timeSlotOrder.get(a.timeSlot) ?? 0;
    const sB = timeSlotOrder.get(b.timeSlot) ?? 0;
    if (sA !== sB) return sA - sB;
    return a.className.localeCompare(b.className);
  });

  const metrics = scoreSchedule(entries, timeSlotOrder);
  const fridayExamsCount = entries.filter((e) => isFridayUtc(parseIsoDateUtc(e.date))).length;
  const cadenceDatesUsed = Array.from(new Set(entries.map((e) => e.date))).sort();

  return {
    ok: true,
    seed,
    qualityScore: metrics.qualityScore,
    schedulingMode: input.config.schedulingMode,
    normalizedWeights,
    classPatterns,
    cadenceDatesUsed,
    entries,
    metrics: {
      totalExams: entries.length,
      defaultAmphiMatches: metrics.defaultAmphiMatches,
      professorSameDayBackToBackCount: metrics.professorSameDayBackToBackCount,
      fridayExamsCount,
      distinctExamDays: metrics.distinctExamDays,
      candidatesEvaluated: 1,
    },
  };
}

/**
 * Generates an optimal conflict-free university exam schedule using CSP backtracking (MRV)
 * with soft-constraint scoring and optional probabilistic pattern weighting.
 */
export function solveExamSchedule(input: ExamGeneratorInput): ExamScheduleResult {
  const validated = validateAndIndexInput(input);
  const baseSeed = Math.floor(input.config.seed ?? Date.now()) >>> 0 || 1;
  const normalizedWeights = normalizePatternWeights(
    input.config.schedulingMode === 'PROBABILISTIC'
      ? input.config.patternWeights
      : { [input.config.schedulingMode as ExamSpacingPattern]: 100 }
  );

  const runs = Math.max(
    1,
    Math.min(
      30,
      input.config.candidateRuns ??
        (input.config.schedulingMode === 'PROBABILISTIC' ? 12 : 3)
    )
  );

  let bestSuccess: ExamScheduleSuccess | null = null;
  let lastFailure: ExamScheduleFailure | null = null;

  for (let i = 0; i < runs; i += 1) {
    const attemptSeed = (baseSeed + i * 7919) >>> 0 || 1;
    const attempt = runSingleCspAttempt({
      input,
      ...validated,
      normalizedWeights,
      seed: attemptSeed,
    });

    if (attempt.ok) {
      if (!bestSuccess || attempt.qualityScore > bestSuccess.qualityScore) {
        bestSuccess = attempt;
      }
    } else {
      lastFailure = attempt;
    }
  }

  if (bestSuccess) {
    return {
      ...bestSuccess,
      metrics: {
        ...bestSuccess.metrics,
        candidatesEvaluated: runs,
      },
    };
  }

  return (
    lastFailure ?? {
      ok: false,
      seed: baseSeed,
      schedulingMode: input.config.schedulingMode,
      error: 'Unable to produce a valid exam schedule.',
      diagnostics: [],
    }
  );
}

/**
 * Validates all hard constraints on a manually edited/swapped exam schedule entry list.
 */
export function validateExamScheduleEntries(params: {
  entries: ExamScheduleEntry[];
  professors: ExamProfessorInput[];
  classes: ExamClassInput[];
  amphitheatres: ExamAmphiInput[];
  maxExamsPerClassPerDay?: number;
}): { valid: true } | { valid: false; conflicts: string[] } {
  const { entries, professors, classes, amphitheatres, maxExamsPerClassPerDay = 1 } = params;
  const profMap = new Map(professors.map((p) => [p.id, p]));
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const amphiMap = new Map(amphitheatres.map((a) => [a.id, a]));

  const conflicts: string[] = [];
  const roomSlots = new Map<string, ExamScheduleEntry>();
  const profSlots = new Map<string, ExamScheduleEntry>();
  const classSlots = new Map<string, ExamScheduleEntry>();
  const classDailyCounts = new Map<string, number>();

  for (const entry of entries) {
    const parsed = parseIsoDateUtc(entry.date);
    if (isFridayUtc(parsed)) {
      conflicts.push(
        `Friday rule violated: exam ${entry.moduleCode} cannot be scheduled on Friday (${entry.date}).`
      );
    }

    const prof = profMap.get(entry.professorId);
    const cohort = classMap.get(entry.classId);
    const room = amphiMap.get(entry.amphiId);

    if (prof?.unavailableDates?.includes(entry.date)) {
      conflicts.push(
        `Professor ${entry.professorName} is unavailable on ${entry.date} (${entry.moduleCode}).`
      );
    }
    if (room?.unavailableDates?.includes(entry.date)) {
      conflicts.push(
        `Amphitheatre ${entry.amphiName} is unavailable on ${entry.date} (${entry.moduleCode}).`
      );
    }
    if (room && cohort && room.capacity < cohort.studentCount) {
      conflicts.push(
        `Capacity exceeded: ${room.name} (${room.capacity} seats) < ${cohort.name} (${cohort.studentCount} students) for ${entry.moduleCode}.`
      );
    }

    const rKey = `${entry.date}|${entry.timeSlot}|${entry.amphiId}`;
    const existingRoom = roomSlots.get(rKey);
    if (existingRoom) {
      conflicts.push(
        `Amphitheatre conflict in ${entry.amphiName} on ${entry.date} ${entry.timeSlot} between ${existingRoom.moduleCode} and ${entry.moduleCode}.`
      );
    } else {
      roomSlots.set(rKey, entry);
    }

    const pKey = `${entry.date}|${entry.timeSlot}|${entry.professorId}`;
    const existingProf = profSlots.get(pKey);
    if (existingProf) {
      conflicts.push(
        `Professor conflict for ${entry.professorName} on ${entry.date} ${entry.timeSlot} between ${existingProf.moduleCode} and ${entry.moduleCode}.`
      );
    } else {
      profSlots.set(pKey, entry);
    }

    const cKey = `${entry.date}|${entry.timeSlot}|${entry.classId}`;
    const existingClass = classSlots.get(cKey);
    if (existingClass) {
      conflicts.push(
        `Class conflict for ${entry.className} on ${entry.date} ${entry.timeSlot} between ${existingClass.moduleCode} and ${entry.moduleCode}.`
      );
    } else {
      classSlots.set(cKey, entry);
    }

    const dKey = `${entry.date}|${entry.classId}`;
    const nextCount = (classDailyCounts.get(dKey) ?? 0) + 1;
    classDailyCounts.set(dKey, nextCount);
    if (nextCount > maxExamsPerClassPerDay) {
      conflicts.push(
        `Daily exam cap exceeded for ${entry.className} on ${entry.date} (${nextCount} > max ${maxExamsPerClassPerDay}).`
      );
    }
  }

  return conflicts.length === 0 ? { valid: true } : { valid: false, conflicts };
}

export { ALL_EXAM_PATTERNS };
