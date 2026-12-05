import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  ALL_EXAM_PATTERNS,
  generateExamDates,
  isFridayUtc,
  parseIsoDateUtc,
} from '../src/services/exam-cadence.service.js';
import {
  solveExamSchedule,
  validateExamScheduleEntries,
  type ExamAmphiInput,
  type ExamClassInput,
  type ExamModuleInput,
  type ExamProfessorInput,
} from '../src/services/exam-scheduler.service.js';
import app from '../src/app.js';
import { DEMO_PRESETS, resetStore } from '../src/data/store.js';

let server: Server;
let baseUrl = '';

before(async () => {
  process.env.ITTAR_TEST_MODE = '1';
  resetStore();
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise<void>((resolve) => {
    server.close(() => resolve());
  });
});

async function api(path: string, options: { method?: string; token?: string; body?: string } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body,
  });
  const data = (await res.json()) as Record<string, unknown>;
  return { status: res.status, data };
}

async function loginPreset(preset: keyof typeof DEMO_PRESETS): Promise<string> {
  const res = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: DEMO_PRESETS[preset], password: 'Ittar2026!' }),
  });
  assert.equal(res.status, 200);
  return String(res.data.token);
}

function assertZeroCollisionsAndZeroFridays(entries: NonNullable<ReturnType<typeof solveExamSchedule> & { ok: true }>['entries']) {
  const roomSlots = new Set<string>();
  const profSlots = new Set<string>();
  const classSlots = new Set<string>();

  for (const e of entries) {
    const d = parseIsoDateUtc(e.date);
    assert.equal(isFridayUtc(d), false, `Exam ${e.moduleCode} landed on Friday ${e.date}!`);
    assert.ok(e.amphiCapacity >= e.studentCount, `Capacity violated on ${e.moduleCode}`);

    const rKey = `${e.date}|${e.timeSlot}|${e.amphiId}`;
    assert.equal(roomSlots.has(rKey), false, `Room double-booked at ${rKey}`);
    roomSlots.add(rKey);

    const pKey = `${e.date}|${e.timeSlot}|${e.professorId}`;
    assert.equal(profSlots.has(pKey), false, `Professor double-booked at ${pKey}`);
    profSlots.add(pKey);

    const cKey = `${e.date}|${e.timeSlot}|${e.classId}`;
    assert.equal(classSlots.has(cKey), false, `Class double-booked at ${cKey}`);
    classSlots.add(cKey);
  }
}

describe('Automated University Exam Schedule Generator', () => {
  it('Pattern accuracy across Thursday-Friday-Saturday boundaries for all 5 spacing modes', () => {
    // 2026-12-03 is Thursday, 2026-12-04 is Friday, 2026-12-05 is Saturday
    const thuStart = '2026-12-03';
    const satStart = '2026-12-05';

    // 1. DAY_BY_DAY starting Thursday: Thu (12-03), skips Fri (12-04), Sat (12-05), Sun (12-06)...
    const dayByDay = generateExamDates({
      startDate: thuStart,
      count: 5,
      pattern: 'DAY_BY_DAY',
      includeSaturday: true,
    });
    assert.deepEqual(
      dayByDay.map((d) => d.date),
      ['2026-12-03', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08']
    );

    // 1b. Starting directly on a Friday automatically advances to Saturday (or Sunday if !includeSaturday)
    const fridayStartSat = generateExamDates({
      startDate: '2026-12-04',
      count: 2,
      pattern: 'DAY_BY_DAY',
      includeSaturday: true,
    });
    assert.deepEqual(
      fridayStartSat.map((d) => d.date),
      ['2026-12-05', '2026-12-06']
    );
    const fridayStartSun = generateExamDates({
      startDate: '2026-12-04',
      count: 2,
      pattern: 'DAY_BY_DAY',
      includeSaturday: false,
    });
    assert.deepEqual(
      fridayStartSun.map((d) => d.date),
      ['2026-12-06', '2026-12-07']
    );

    // 2. EVERY_TWO_DAYS from Saturday: Sat (12-05), Mon (12-07), Wed (12-09), Sat (12-12)
    const everyTwo = generateExamDates({
      startDate: satStart,
      count: 4,
      pattern: 'EVERY_TWO_DAYS',
      includeSaturday: true,
    });
    assert.deepEqual(
      everyTwo.map((d) => d.date),
      ['2026-12-05', '2026-12-07', '2026-12-09', '2026-12-12']
    );

    // 3. EVERY_THREE_DAYS from Saturday: Sat (12-05), Tue (12-08), Sat (12-12)
    const everyThree = generateExamDates({
      startDate: satStart,
      count: 3,
      pattern: 'EVERY_THREE_DAYS',
      includeSaturday: true,
    });
    assert.deepEqual(
      everyThree.map((d) => d.date),
      ['2026-12-05', '2026-12-08', '2026-12-12']
    );

    // 4. TWO_DAY_BLOCKS: Sat-Sun (12-05, 12-06), rest Mon, Tue-Wed (12-08, 12-09), rest Thu, skips Fri -> Sat-Sun (12-12, 12-13)
    const twoDayBlocks = generateExamDates({
      startDate: satStart,
      count: 6,
      pattern: 'TWO_DAY_BLOCKS',
      includeSaturday: true,
      keepBlocksContiguous: true,
      blockRestDays: 1,
    });
    assert.deepEqual(
      twoDayBlocks.map((d) => d.date),
      ['2026-12-05', '2026-12-06', '2026-12-08', '2026-12-09', '2026-12-12', '2026-12-13']
    );

    // 5. THREE_DAY_BLOCKS: Sat-Sun-Mon (12-05,06,07), rest Tue, Wed-Thu (split if non-contiguous vs skips Fri for contiguous Sat-Sun-Mon!)
    const threeDayContiguous = generateExamDates({
      startDate: satStart,
      count: 6,
      pattern: 'THREE_DAY_BLOCKS',
      includeSaturday: true,
      keepBlocksContiguous: true,
      blockRestDays: 1,
    });
    assert.deepEqual(
      threeDayContiguous.map((d) => d.date),
      ['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-12', '2026-12-13', '2026-12-14']
    );
  });

  it('Zero Friday guarantee & zero collisions across 100 randomized runs and all 5 patterns + PROBABILISTIC mode', () => {
    const professors: ExamProfessorInput[] = Array.from({ length: 8 }, (_, i) => ({
      id: `P${i + 1}`,
      name: `Prof. ${i + 1}`,
      unavailableDates: i === 0 ? ['2026-12-05'] : [],
    }));
    const classes: ExamClassInput[] = Array.from({ length: 5 }, (_, i) => ({
      id: `C${i + 1}`,
      name: `Cohort ${i + 1}`,
      studentCount: 80 + i * 15,
      defaultAmphiId: `AMPHI-${(i % 3) + 1}`,
    }));
    const amphitheatres: ExamAmphiInput[] = [
      { id: 'AMPHI-1', name: 'Amphi 1', capacity: 160, unavailableDates: ['2026-12-07'] },
      { id: 'AMPHI-2', name: 'Amphi 2', capacity: 150 },
      { id: 'AMPHI-3', name: 'Amphi 3', capacity: 140 },
    ];
    // 25 exams across 5 cohorts & 8 professors (heavy load)
    const modules: ExamModuleInput[] = [];
    for (let c = 0; c < classes.length; c += 1) {
      for (let m = 0; m < 5; m += 1) {
        const idx = c * 5 + m;
        modules.push({
          id: `M-${c}-${m}`,
          code: `MOD-${c + 1}${m + 1}`,
          name: `Module ${c + 1}.${m + 1}`,
          professorId: professors[idx % professors.length].id,
          classId: classes[c].id,
          durationMinutes: 90,
        });
      }
    }

    for (let run = 0; run < 100; run += 1) {
      const mode =
        run < 80
          ? ALL_EXAM_PATTERNS[run % ALL_EXAM_PATTERNS.length]
          : 'PROBABILISTIC';

      const result = solveExamSchedule({
        professors,
        classes,
        modules,
        amphitheatres,
        config: {
          startDate: run % 2 === 0 ? '2026-12-03' : '2026-12-04',
          includeSaturday: run % 5 !== 0,
          maxExamsPerClassPerDay: 1,
          keepBlocksContiguous: run % 3 !== 0,
          schedulingMode: mode,
          patternWeights: {
            DAY_BY_DAY: 30,
            EVERY_TWO_DAYS: 25,
            EVERY_THREE_DAYS: 15,
            TWO_DAY_BLOCKS: 15,
            THREE_DAY_BLOCKS: 15,
          },
          seed: 1000 + run * 13,
          candidateRuns: mode === 'PROBABILISTIC' ? 4 : 1,
        },
      });

      assert.equal(result.ok, true, `Run ${run} (${mode}) failed unexpectedly`);
      if (result.ok) {
        assert.equal(result.entries.length, 25);
        assert.equal(result.metrics.fridayExamsCount, 0);
        assertZeroCollisionsAndZeroFridays(result.entries);
        for (const e of result.entries) {
          assert.notEqual(
            e.professorId === 'P1' && e.date === '2026-12-05',
            true,
            'Professor P1 unavailability violated'
          );
          assert.notEqual(
            e.amphiId === 'AMPHI-1' && e.date === '2026-12-07',
            true,
            'AMPHI-1 unavailability violated'
          );
        }
      }
    }
  });

  it('Returns structured conflict diagnostics on impossible constraint sets', () => {
    // Case A: Insufficient room capacity
    const capFail = solveExamSchedule({
      professors: [{ id: 'P1', name: 'Prof A' }],
      classes: [{ id: 'C1', name: 'L2-INFO', studentCount: 250 }],
      modules: [{ id: 'M1', code: 'ALGO', name: 'Algo', professorId: 'P1', classId: 'C1' }],
      amphitheatres: [{ id: 'AMPHI-S', name: 'Small Amphi', capacity: 150 }],
      config: { startDate: '2026-12-05', schedulingMode: 'DAY_BY_DAY' },
    });
    assert.equal(capFail.ok, false);
    if (!capFail.ok) {
      assert.ok(capFail.diagnostics.length >= 1);
      assert.ok(capFail.diagnostics[0].reason.includes('250'));
    }

    // Case B: One professor assigned 4 exams on a single unavailable-constrained slot window
    const profOverload = solveExamSchedule({
      professors: [{ id: 'P1', name: 'Dr. Overloaded' }],
      classes: [
        { id: 'C1', name: 'C1', studentCount: 40 },
        { id: 'C2', name: 'C2', studentCount: 40 },
        { id: 'C3', name: 'C3', studentCount: 40 },
      ],
      modules: [
        { id: 'M1', code: 'M1', name: 'M1', professorId: 'P1', classId: 'C1' },
        { id: 'M2', code: 'M2', name: 'M2', professorId: 'P1', classId: 'C2' },
        { id: 'M3', code: 'M3', name: 'M3', professorId: 'P1', classId: 'C3' },
      ],
      amphitheatres: [{ id: 'A1', name: 'A1', capacity: 50, unavailableDates: ['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16'] }],
      config: {
        startDate: '2026-12-05',
        schedulingMode: 'DAY_BY_DAY',
        timeSlots: ['08:30-10:00'],
      },
    });
    assert.equal(profOverload.ok, false);
    if (!profOverload.ok) {
      assert.ok(profOverload.diagnostics.length >= 1);
    }
  });

  it('API Integration: context, generate preview, validate-swap (blocks Friday), and save', async () => {
    const n1Token = await loginPreset('N1');

    const ctxRes = await api('/api/schedules/context', { token: n1Token });
    assert.equal(ctxRes.status, 200);
    assert.ok((ctxRes.data.amphitheatres as unknown[]).length > 0);
    assert.ok((ctxRes.data.modules as unknown[]).length > 0);

    const genRes = await api('/api/schedules/generate', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        config: {
          startDate: '2026-12-05',
          includeSaturday: true,
          schedulingMode: 'PROBABILISTIC',
          patternWeights: {
            DAY_BY_DAY: 40,
            EVERY_TWO_DAYS: 30,
            TWO_DAY_BLOCKS: 30,
          },
          seed: 777,
        },
      }),
    });
    assert.equal(genRes.status, 200);
    assert.equal(genRes.data.ok, true);

    const entries = genRes.data.entries as Array<Record<string, unknown>>;
    assert.ok(entries.length > 0);

    // Reject manual move to a Friday (2026-12-11 is Friday)
    const badEntries = entries.map((e, idx) =>
      idx === 0 ? { ...e, date: '2026-12-11', jourSemaine: 'VENDREDI' } : e
    );
    const badSwap = await api('/api/schedules/validate-swap', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({ entries: badEntries }),
    });
    assert.equal(badSwap.status, 409);
    assert.equal(badSwap.data.valid, false);

    // Also test pure validator rejects Friday directly
    const pureCheck = validateExamScheduleEntries({
      entries: badEntries as never,
      professors: ctxRes.data.professors as never,
      classes: ctxRes.data.classes as never,
      amphitheatres: ctxRes.data.amphitheatres as never,
    });
    assert.equal(pureCheck.valid, false);

    // Save approved schedule
    const saveRes = await api('/api/schedules/save', {
      method: 'POST',
      token: n1Token,
      body: JSON.stringify({
        title: 'EMD Info Automne 2026',
        startDate: '2026-12-05',
        schedulingMode: 'PROBABILISTIC',
        seed: 777,
        qualityScore: genRes.data.qualityScore,
        entries,
      }),
    });
    assert.equal(saveRes.status, 201);

    const listRes = await api('/api/schedules', { token: n1Token });
    assert.equal(listRes.status, 200);
    assert.ok((listRes.data.schedules as unknown[]).length >= 1);

    // A1 Student and A2 Teacher can read saved exam timetables (200), but cannot generate/save (403)
    const a1Token = await loginPreset('A1_G1');
    const a2Token = await loginPreset('A2');
    const [a1List, a2List, a1Gen, a2Save] = await Promise.all([
      api('/api/schedules', { token: a1Token }),
      api('/api/schedules', { token: a2Token }),
      api('/api/schedules/generate', {
        method: 'POST',
        token: a1Token,
        body: JSON.stringify({ config: { startDate: '2026-12-05' } }),
      }),
      api('/api/schedules/save', {
        method: 'POST',
        token: a2Token,
        body: JSON.stringify({ entries }),
      }),
    ]);
    assert.equal(a1List.status, 200);
    assert.ok((a1List.data.schedules as unknown[]).length >= 1);
    assert.equal(a2List.status, 200);
    assert.ok((a2List.data.schedules as unknown[]).length >= 1);
    assert.equal(a1Gen.status, 403);
    assert.equal(a2Save.status, 403);
  });
});
