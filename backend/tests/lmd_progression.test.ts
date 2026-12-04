import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateLmdProgression,
  type TeachingUnitInput,
} from '../src/services/lmd-progression.service.js';

function makeSemester(
  units: Array<{
    code?: string;
    name?: string;
    type: TeachingUnitInput['type'];
    grade: number;
    credits: number;
    isExcluded?: boolean;
  }>
): TeachingUnitInput[] {
  return units.map((u, idx) => ({
    code: u.code ?? `UE-${idx + 1}`,
    name: u.name ?? `${u.type} ${idx + 1}`,
    type: u.type,
    grade: u.grade,
    credits: u.credits,
    isExcluded: u.isExcluded ?? false,
  }));
}

describe('Algerian LMD Progression Engine (Ministerial Decree No. 1165 — Oct 4, 2025)', () => {
  it('L1 Normal Progression (Admis) via direct passes and Annual Compensation (60/60)', () => {
    const direct = calculateLmdProgression({
      level: 'L1',
      semesters: [
        {
          name: 'S1',
          units: makeSemester([
            { type: 'Fondamentale', grade: 12, credits: 18 },
            { type: 'Méthodologique', grade: 11, credits: 8 },
            { type: 'Découverte', grade: 10.5, credits: 2 },
            { type: 'Transversale', grade: 14, credits: 2 },
          ]),
        },
        {
          name: 'S2',
          units: makeSemester([
            { type: 'Fondamentale', grade: 13, credits: 18 },
            { type: 'Méthodologique', grade: 10, credits: 8 },
            { type: 'Découverte', grade: 12, credits: 2 },
            { type: 'Transversale', grade: 11, credits: 2 },
          ]),
        },
      ],
    });

    assert.equal(direct.decision, 'Admis');
    assert.equal(direct.yearEarnedCredits, 60);
    assert.equal(direct.unvalidatedUnits.length, 0);

    // Annual compensation: S1 = 12.0, S2 = 8.5 -> annual >= 10 -> 60/60
    const compensated = calculateLmdProgression({
      level: 'L1',
      semesters: [
        {
          name: 'S1',
          units: makeSemester([
            { type: 'Fondamentale', grade: 12.5, credits: 18 },
            { type: 'Méthodologique', grade: 11.5, credits: 8 },
            { type: 'Découverte', grade: 11, credits: 2 },
            { type: 'Transversale', grade: 10.5, credits: 2 },
          ]),
        },
        {
          name: 'S2',
          units: makeSemester([
            { type: 'Fondamentale', grade: 8, credits: 18 },
            { type: 'Méthodologique', grade: 9, credits: 8 },
            { type: 'Découverte', grade: 9.5, credits: 2 },
            { type: 'Transversale', grade: 10, credits: 2 },
          ]),
        },
      ],
    });

    assert.equal(compensated.annualCompensationApplied, true);
    assert.equal(compensated.decision, 'Admis');
    assert.equal(compensated.yearEarnedCredits, 60);
    assert.equal(compensated.earnedCreditsPerSemester.S1, 30);
    assert.equal(compensated.earnedCreditsPerSemester.S2, 30);
    assert.equal(compensated.unvalidatedUnits.length, 0);
  });

  it('L1 Progression with Debt vs Academic Repeat (requires >= 30 credits AND S1 >= 10 AND S2 >= 10)', () => {
    const withDebt = calculateLmdProgression({
      level: 'L1',
      semesters: [
        {
          name: 'S1',
          units: makeSemester([
            { code: 'UEF1', type: 'Fondamentale', grade: 11, credits: 18 },
            { code: 'UEM1', type: 'Méthodologique', grade: 8, credits: 9 },
            { code: 'UET1', type: 'Transversale', grade: 7, credits: 3 },
          ]),
        },
        {
          name: 'S2',
          units: makeSemester([
            { code: 'UEF2', type: 'Fondamentale', grade: 10.5, credits: 12 },
            { code: 'UEM2', type: 'Méthodologique', grade: 7, credits: 12 },
            { code: 'UED2', type: 'Découverte', grade: 8, credits: 6 },
          ]),
        },
      ],
    });

    assert.equal(withDebt.decision, 'Admis avec dettes');
    assert.equal(withDebt.earnedCreditsPerSemester.S1, 18);
    assert.equal(withDebt.earnedCreditsPerSemester.S2, 12);
    assert.equal(withDebt.yearEarnedCredits, 30);
    assert.equal(withDebt.unvalidatedUnits.length, 4);

    // Total 34 credits, but S2 only earned 4 credits (< 10) -> Ajourné
    const failsSemesterFloor = calculateLmdProgression({
      level: 'L1',
      semesters: [
        {
          name: 'S1',
          units: makeSemester([
            { type: 'Fondamentale', grade: 12, credits: 18 },
            { type: 'Méthodologique', grade: 11, credits: 8 },
            { type: 'Transversale', grade: 11, credits: 4 },
          ]),
        },
        {
          name: 'S2',
          units: makeSemester([
            { type: 'Fondamentale', grade: 6, credits: 18 },
            { type: 'Méthodologique', grade: 8, credits: 8 },
            { type: 'Découverte', grade: 12, credits: 4 },
          ]),
        },
      ],
    });

    assert.equal(failsSemesterFloor.earnedCreditsPerSemester.S1, 30);
    assert.equal(failsSemesterFloor.earnedCreditsPerSemester.S2, 4);
    assert.equal(failsSemesterFloor.yearEarnedCredits, 34);
    assert.equal(failsSemesterFloor.decision, 'Ajourné');
    assert.equal(failsSemesterFloor.reasonCode, 'L1_AJOURNE_SEMESTER_FLOOR');
  });

  it('Exclusion Penalty blocks both Annual and Semester compensation even with avg >= 10', () => {
    const excluded = calculateLmdProgression({
      level: 'L1',
      semesters: [
        {
          name: 'S1',
          units: makeSemester([
            { code: 'ALGO1', type: 'Fondamentale', grade: 16, credits: 18 },
            { code: 'ARCHI', type: 'Méthodologique', grade: 14, credits: 8 },
            { code: 'ANG1', type: 'Transversale', grade: 10, credits: 4 },
          ]),
        },
        {
          name: 'S2',
          units: makeSemester([
            { code: 'ALGO2', type: 'Fondamentale', grade: 0, credits: 18, isExcluded: true },
            { code: 'BDD1', type: 'Méthodologique', grade: 15, credits: 8 },
            { code: 'EXP2', type: 'Transversale', grade: 14, credits: 4 },
          ]),
        },
      ],
    });

    assert.ok(excluded.annualAverage >= 10);
    assert.equal(excluded.hasExclusionPenalty, true);
    assert.equal(excluded.annualCompensationApplied, false);
    assert.equal(excluded.semesters[0].compensationMode, 'SEMESTER'); // S1 has no exclusion & >= 10 -> 30
    assert.equal(excluded.semesters[1].compensationMode, 'NONE'); // S2 has exclusion -> only >= 10 units -> 12
    assert.equal(excluded.earnedCreditsPerSemester.S1, 30);
    assert.equal(excluded.earnedCreditsPerSemester.S2, 12);
    assert.equal(excluded.yearEarnedCredits, 42);
    assert.equal(excluded.decision, 'Admis avec dettes'); // 42 >= 30 and S1=30>=10, S2=12>=10
    assert.equal(excluded.unvalidatedUnits.length, 1);
    assert.equal(excluded.unvalidatedUnits[0].code, 'ALGO2');
    assert.equal(excluded.unvalidatedUnits[0].isExcluded, true);

    // If S2 had only 6 passed credits alongside the exclusion -> Ajourné (S2 < 10)
    const excludedAjourne = calculateLmdProgression({
      level: 'L1',
      semesters: [
        {
          name: 'S1',
          units: makeSemester([
            { type: 'Fondamentale', grade: 15, credits: 18 },
            { type: 'Méthodologique', grade: 13, credits: 12 },
          ]),
        },
        {
          name: 'S2',
          units: makeSemester([
            { type: 'Fondamentale', grade: 11, credits: 18, isExcluded: true }, // Excluded even with >=10 grade!
            { type: 'Méthodologique', grade: 9, credits: 6 },
            { type: 'Découverte', grade: 14, credits: 6 },
          ]),
        },
      ],
    });
    assert.equal(excludedAjourne.earnedCreditsPerSemester.S2, 6);
    assert.equal(excludedAjourne.decision, 'Ajourné');
  });

  it('L2 -> L3 enforces 120 full or >= 90 with (60 in one year + all Fondamentale in the other)', () => {
    // Valid case: L1 = 60, L2 = 36 (total 96 >= 90), all L2 Fondamentale validated
    const l2DebtValid = calculateLmdProgression({
      level: 'L2',
      l1EarnedCredits: 60,
      l1AllFondamentaleValidated: true,
      semesters: [
        {
          name: 'S3',
          units: makeSemester([
            { code: 'UEF3', type: 'Fondamentale', grade: 11, credits: 18 },
            { code: 'UEM3', type: 'Méthodologique', grade: 7, credits: 12 },
          ]),
        },
        {
          name: 'S4',
          units: makeSemester([
            { code: 'UEF4', type: 'Fondamentale', grade: 10.5, credits: 18 },
            { code: 'UET4', type: 'Transversale', grade: 8, credits: 12 },
          ]),
        },
      ],
    });
    assert.equal(l2DebtValid.cumulativeCredits, 96);
    assert.equal(l2DebtValid.decision, 'Admis avec dettes');

    // Invalid case: L1 = 60, L2 = 36 (total 96 >= 90), but an L2 Fondamentale unit is unvalidated -> Ajourné
    const l2DebtBadFonda = calculateLmdProgression({
      level: 'L2',
      l1EarnedCredits: 60,
      l1AllFondamentaleValidated: true,
      semesters: [
        {
          name: 'S3',
          units: makeSemester([
            { code: 'UEF3', type: 'Fondamentale', grade: 8, credits: 18 },
            { code: 'UEM3', type: 'Méthodologique', grade: 12, credits: 12 },
          ]),
        },
        {
          name: 'S4',
          units: makeSemester([
            { code: 'UEF4', type: 'Fondamentale', grade: 11, credits: 18 },
            { code: 'UET4', type: 'Transversale', grade: 10, credits: 6 },
            { code: 'UED4', type: 'Découverte', grade: 4, credits: 6 },
          ]),
        },
      ],
    });
    assert.equal(l2DebtBadFonda.cumulativeCredits, 96);
    assert.equal(l2DebtBadFonda.decision, 'Ajourné');
    assert.equal(l2DebtBadFonda.reasonCode, 'L2_AJOURNE_YEAR_OR_FONDAMENTALE');

    // Reverse valid case: L1 = 36 (all L1 Fondamentale validated), L2 = 60 -> 96 >= 90 -> Admis avec dettes
    const l2FullReverse = calculateLmdProgression({
      level: 'L2',
      l1EarnedCredits: 36,
      l1AllFondamentaleValidated: true,
      semesters: [
        {
          name: 'S3',
          units: makeSemester([
            { type: 'Fondamentale', grade: 12, credits: 18 },
            { type: 'Méthodologique', grade: 11, credits: 12 },
          ]),
        },
        {
          name: 'S4',
          units: makeSemester([
            { type: 'Fondamentale', grade: 13, credits: 18 },
            { type: 'Transversale', grade: 11, credits: 12 },
          ]),
        },
      ],
    });
    assert.equal(l2FullReverse.cumulativeCredits, 96);
    assert.equal(l2FullReverse.decision, 'Admis avec dettes');
  });

  it('L3 Bachelor Graduation requires 180/180 credits (debt strictly prohibited)', () => {
    const graduated = calculateLmdProgression({
      level: 'L3',
      priorEarnedCredits: 120,
      semesters: [
        {
          name: 'S5',
          units: makeSemester([
            { type: 'Fondamentale', grade: 12, credits: 20 },
            { type: 'Méthodologique', grade: 11, credits: 10 },
          ]),
        },
        {
          name: 'S6',
          units: makeSemester([
            { type: 'Fondamentale', grade: 14, credits: 20 },
            { type: 'Transversale', grade: 12, credits: 10 },
          ]),
        },
      ],
    });
    assert.equal(graduated.decision, 'Diplômé');
    assert.equal(graduated.cumulativeCredits, 180);

    const priorDebtBlocks = calculateLmdProgression({
      level: 'L3',
      priorEarnedCredits: 114,
      semesters: [
        {
          name: 'S5',
          units: makeSemester([
            { type: 'Fondamentale', grade: 13, credits: 20 },
            { type: 'Méthodologique', grade: 12, credits: 10 },
          ]),
        },
        {
          name: 'S6',
          units: makeSemester([
            { type: 'Fondamentale', grade: 14, credits: 20 },
            { type: 'Transversale', grade: 12, credits: 10 },
          ]),
        },
      ],
    });
    assert.equal(priorDebtBlocks.cumulativeCredits, 174);
    assert.equal(priorDebtBlocks.decision, 'Ajourné');
  });

  it('M1 -> M2 enforces 60 for Admis and >= 45 with all Fondamentale validated for Debt', () => {
    const m1DebtOk = calculateLmdProgression({
      level: 'M1',
      semesters: [
        {
          name: 'S1',
          units: makeSemester([
            { code: 'UEF1', type: 'Fondamentale', grade: 10.5, credits: 18 },
            { code: 'UEM1', type: 'Méthodologique', grade: 10.5, credits: 12 },
          ]),
        },
        {
          name: 'S2',
          units: makeSemester([
            { code: 'UEF2', type: 'Fondamentale', grade: 10.5, credits: 15 },
            { code: 'UED2', type: 'Découverte', grade: 5, credits: 15 },
          ]),
        },
      ],
    });
    assert.equal(m1DebtOk.yearEarnedCredits, 45);
    assert.equal(m1DebtOk.decision, 'Admis avec dettes');

    // 48 credits earned, but one Fondamentale unit is unvalidated -> Ajourné
    const m1DebtBadFonda = calculateLmdProgression({
      level: 'M1',
      semesters: [
        {
          name: 'S1',
          units: makeSemester([
            { code: 'UEF1', type: 'Fondamentale', grade: 10.5, credits: 18 },
            { code: 'UEM1', type: 'Méthodologique', grade: 10.5, credits: 12 },
          ]),
        },
        {
          name: 'S2',
          units: makeSemester([
            { code: 'UEF2', type: 'Fondamentale', grade: 4, credits: 12 },
            { code: 'UEM2', type: 'Méthodologique', grade: 10.5, credits: 12 },
            { code: 'UED2', type: 'Découverte', grade: 10.5, credits: 6 },
          ]),
        },
      ],
    });
    assert.equal(m1DebtBadFonda.yearEarnedCredits, 48);
    assert.equal(m1DebtBadFonda.decision, 'Ajourné');
    assert.equal(m1DebtBadFonda.reasonCode, 'M1_AJOURNE_FONDAMENTALE');
  });

  it('M2 Master Graduation prohibits S3/S4 compensation and requires 120/120 cumulative credits', () => {
    // Annual avg >= 10 (S3 = 14.0, S4 = 8.0 -> annual = 11.0), BUT S3/S4 compensation is forbidden -> Ajourné!
    const m2NoAnnualComp = calculateLmdProgression({
      level: 'M2',
      priorEarnedCredits: 60,
      semesters: [
        {
          name: 'S3',
          units: makeSemester([
            { type: 'Fondamentale', grade: 14, credits: 18 },
            { type: 'Méthodologique', grade: 14, credits: 12 },
          ]),
        },
        {
          name: 'S4',
          units: makeSemester([
            { type: 'Fondamentale', grade: 8, credits: 24 },
            { type: 'Transversale', grade: 8, credits: 6 },
          ]),
        },
      ],
    });
    assert.ok(m2NoAnnualComp.annualAverage >= 10);
    assert.equal(m2NoAnnualComp.annualCompensationApplied, false);
    assert.equal(m2NoAnnualComp.earnedCreditsPerSemester.S3, 30);
    assert.equal(m2NoAnnualComp.earnedCreditsPerSemester.S4, 0);
    assert.equal(m2NoAnnualComp.decision, 'Ajourné');
    assert.equal(m2NoAnnualComp.reasonCode, 'M2_AJOURNE_NO_S3_S4_COMPENSATION');

    // Valid M2 graduation (within-semester compensation in S3 allowed, S4 >= 10 -> 60 + 60 = 120 -> Diplômé)
    const m2Diplome = calculateLmdProgression({
      level: 'M2',
      priorEarnedCredits: 60,
      semesters: [
        {
          name: 'S3',
          units: makeSemester([
            { type: 'Fondamentale', grade: 12, credits: 18 },
            { type: 'Méthodologique', grade: 9, credits: 12 }, // S3 avg = 10.8 -> S3 semester compensation -> 30
          ]),
        },
        {
          name: 'S4',
          units: makeSemester([
            { type: 'Fondamentale', grade: 15, credits: 30 },
          ]),
        },
      ],
    });
    assert.equal(m2Diplome.decision, 'Diplômé');
    assert.equal(m2Diplome.cumulativeCredits, 120);
  });

  it('Validates strict semester credit sum (=30), grade range (0..20), and L2 context', () => {
    assert.throws(() =>
      calculateLmdProgression({
        level: 'L1',
        semesters: [
          {
            name: 'S1',
            units: makeSemester([{ type: 'Fondamentale', grade: 12, credits: 25 }]),
          },
          {
            name: 'S2',
            units: makeSemester([{ type: 'Fondamentale', grade: 12, credits: 30 }]),
          },
        ],
      })
    );

    assert.throws(() =>
      calculateLmdProgression({
        level: 'L1',
        semesters: [
          {
            name: 'S1',
            units: makeSemester([{ type: 'Fondamentale', grade: 22, credits: 30 }]),
          },
          {
            name: 'S2',
            units: makeSemester([{ type: 'Fondamentale', grade: 12, credits: 30 }]),
          },
        ],
      })
    );

    assert.throws(() =>
      calculateLmdProgression({
        level: 'L2',
        semesters: [
          {
            name: 'S3',
            units: makeSemester([{ type: 'Fondamentale', grade: 12, credits: 30 }]),
          },
          {
            name: 'S4',
            units: makeSemester([{ type: 'Fondamentale', grade: 12, credits: 30 }]),
          },
        ],
      })
    );
  });
});
