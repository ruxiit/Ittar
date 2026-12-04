'use client';

import React from 'react';
import {
  AlertTriangle,
  Award,
  BookOpenCheck,
  CheckCircle2,
  ShieldAlert,
  Users,
} from 'lucide-react';
import type { Lang } from '@/i18n/dictionaries';
import { StatusBadge } from '@/components/ui/StatusBadge';

export type AcademicLevel = 'L1' | 'L2' | 'L3' | 'M1' | 'M2';
export type UnitType = 'Fondamentale' | 'Méthodologique' | 'Découverte' | 'Transversale';
export type AcademicDecision = 'Admis' | 'Admis avec dettes' | 'Diplômé' | 'Ajourné';
export type CompensationMode = 'ANNUAL' | 'SEMESTER' | 'NONE';

export interface EvaluatedUnitResult {
  semesterName: string;
  code: string;
  name: string;
  type: UnitType;
  grade: number;
  credits: number;
  coefficient: number;
  isExcluded: boolean;
  validatedDirectly: boolean;
  validatedByCompensation: boolean;
  validated: boolean;
  earnedCredits: number;
}

export interface UnvalidatedUnitDebt {
  semesterName: string;
  code: string;
  name: string;
  type: UnitType;
  grade: number;
  credits: number;
  isExcluded: boolean;
  reason: string;
}

export interface SemesterResult {
  name: string;
  average: number;
  totalCredits: number;
  earnedCredits: number;
  hasExclusion: boolean;
  compensationMode: CompensationMode;
  allFondamentaleValidated: boolean;
  units: EvaluatedUnitResult[];
}

export interface LmdProgressionResult {
  level: AcademicLevel;
  annualAverage: number;
  annualCompensationApplied: boolean;
  hasExclusionPenalty: boolean;
  allFondamentaleValidatedThisYear: boolean;
  semesters: [SemesterResult, SemesterResult];
  earnedCreditsPerSemester: Record<string, number>;
  yearEarnedCredits: number;
  priorEarnedCredits: number;
  cumulativeCredits: number;
  requiredCumulativeCredits: number;
  decision: AcademicDecision;
  reasonCode: string;
  reason: string;
  reasonLocalized: { ar: string; fr: string; en: string };
  unvalidatedUnits: UnvalidatedUnitDebt[];
}

export interface SelectableDebtSession {
  id: string;
  kind: 'DEBT' | 'OWN';
  module_code: string;
  group_code: string;
  type: string;
  jour_semaine: string;
  creneau_horaire: string;
  salle_code: string;
}

export interface RetakeDebtItem {
  id: string;
  etudiant_nom: string;
  module_code: string;
  groupe_dette_code: string;
  seance_choisie_id: string | null;
  debt_seances: Array<{
    id: string;
    type: string;
    jour_semaine: string;
    creneau_horaire: string;
    salle_code: string;
  }>;
  selectable_sessions?: SelectableDebtSession[];
  overlaps: Array<{
    debt_seance_id: string;
    own_seance_id: string;
    jour_semaine: string;
    creneau_horaire: string;
    debt_label: string;
    own_label: string;
  }>;
  lmd_summary?: {
    level: AcademicLevel;
    decision: AcademicDecision;
    yearEarnedCredits: number;
    cumulativeCredits: number;
    requiredCumulativeCredits: number;
    unvalidatedCount: number;
    hasExclusionPenalty: boolean;
  };
}

interface Props {
  lang: Lang;
  lmdProgression: LmdProgressionResult | null;
  debts: RetakeDebtItem[];
  onChooseSession: (debtId: string, seanceId: string, day: string, slot: string) => Promise<void>;
}

interface Copy {
  title: string;
  decreeBadge: string;
  progresReadOnlyTag: string;
  levelLabel: string;
  annualAvgLabel: string;
  yearCreditsLabel: string;
  cumulativeCreditsLabel: string;
  debtsCountLabel: string;
  decisionLabel: string;
  semAvgLabel: string;
  colUnit: string;
  colType: string;
  colGrade: string;
  colCredits: string;
  colStatus: string;
  compAnnual: string;
  compSemester: string;
  compNone: string;
  exclusionPenaltyTag: string;
  statusValidated: string;
  statusCompensated: string;
  statusDebt: string;
  statusExcluded: string;
  unvalidatedTitle: string;
  noDebtsNotice: string;
  retakeSectionTitle: string;
  debtTag: string;
  ownGroupTag: string;
  groupTag: string;
  overlapsSuffix: string;
  chosenTag: string;
  decisions: Record<AcademicDecision, string>;
  unitTypes: Record<UnitType, string>;
}

const COPY: Record<Lang, Copy> = {
  ar: {
    title: 'المسار البيداغوجي والديون (نظام LMD)',
    decreeBadge: 'القرار الوزاري 1165 · 04 أكتوبر 2025',
    progresReadOnlyTag: 'PROGRES · قراءة فقط',
    levelLabel: 'المستوى الحالي',
    annualAvgLabel: 'المعدل السنوي',
    yearCreditsLabel: 'أرصدة السنة',
    cumulativeCreditsLabel: 'الرصيد التراكمي',
    debtsCountLabel: 'الوحدات غير المكتسبة',
    decisionLabel: 'القرار البيداغوجي',
    semAvgLabel: 'معدل السداسي:',
    colUnit: 'الوحدة التعليمية (UE)',
    colType: 'النوع',
    colGrade: 'المعدل / 20',
    colCredits: 'الأرصدة',
    colStatus: 'الوضعية',
    compAnnual: 'تعويض سنوي (60 رصيداً)',
    compSemester: 'تعويض سداسي (30 رصيداً)',
    compNone: 'بدون تعويض',
    exclusionPenaltyTag: 'عقوبة إقصاء',
    statusValidated: 'مكتسبة',
    statusCompensated: 'مكتسبة بالتعويض',
    statusDebt: 'دين (< 10)',
    statusExcluded: 'مقصى (0)',
    unvalidatedTitle: 'قائمة الديون والوحدات غير المكتسبة',
    noDebtsNotice: 'لا توجد أي وحدات في حالة دين لهذا العام — المسار سليم 100%.',
    retakeSectionTitle: 'E-10 / RG-21 — حصص مواد الديون واختيار الحصة عند التداخل',
    debtTag: 'دين',
    ownGroupTag: 'فوجي',
    groupTag: 'الفوج',
    overlapsSuffix: 'تداخل(ات) RG-21',
    chosenTag: '✓ تم الاختيار',
    decisions: {
      Admis: 'ناجح (Admis)',
      'Admis avec dettes': 'ناجح بديون (Admis avec dettes)',
      Diplômé: 'متخرج (Diplômé)',
      Ajourné: 'راسب / إعادة السنة (Ajourné)',
    },
    unitTypes: {
      Fondamentale: 'أساسية (UEF)',
      Méthodologique: 'منهجية (UEM)',
      Découverte: 'استكشافية (UED)',
      Transversale: 'أفقية (UET)',
    },
  },
  fr: {
    title: 'Progression LMD, Crédits & Dettes',
    decreeBadge: 'Arrêté N° 1165 · 04 Octobre 2025',
    progresReadOnlyTag: 'PROGRES · Lecture seule',
    levelLabel: 'Niveau actuel',
    annualAvgLabel: 'Moyenne annuelle',
    yearCreditsLabel: 'Crédits année',
    cumulativeCreditsLabel: 'Cumul crédits',
    debtsCountLabel: 'UE non validées',
    decisionLabel: 'Décision académique',
    semAvgLabel: 'Moy. semestre :',
    colUnit: "Unité d'Enseignement (UE)",
    colType: 'Nature',
    colGrade: 'Note / 20',
    colCredits: 'Crédits',
    colStatus: 'Statut',
    compAnnual: 'Compensation annuelle (60 cr.)',
    compSemester: 'Compensation semestrielle (30 cr.)',
    compNone: 'Sans compensation',
    exclusionPenaltyTag: 'Exclusion active',
    statusValidated: 'Validée',
    statusCompensated: 'Compensée',
    statusDebt: 'Dette (< 10)',
    statusExcluded: 'Exclu',
    unvalidatedTitle: 'Unités non validées (Dettes)',
    noDebtsNotice: 'Aucune dette non validée sur cette année universitaire.',
    retakeSectionTitle: 'E-10 / RG-21 — Séances de dette & choix en cas de chevauchement',
    debtTag: 'Dette',
    ownGroupTag: 'Mon groupe',
    groupTag: 'Groupe',
    overlapsSuffix: 'chevauchement(s) RG-21',
    chosenTag: '✓ Choisi',
    decisions: {
      Admis: 'Admis',
      'Admis avec dettes': 'Admis avec dettes',
      Diplômé: 'Diplômé',
      Ajourné: 'Ajourné',
    },
    unitTypes: {
      Fondamentale: 'Fondamentale',
      Méthodologique: 'Méthodologique',
      Découverte: 'Découverte',
      Transversale: 'Transversale',
    },
  },
  en: {
    title: 'LMD Academic Progression, Credits & Debts',
    decreeBadge: 'Ministerial Decree No. 1165 · Oct 4, 2025',
    progresReadOnlyTag: 'PROGRES · Read-Only',
    levelLabel: 'Current Level',
    annualAvgLabel: 'Annual Average',
    yearCreditsLabel: 'Year Credits',
    cumulativeCreditsLabel: 'Cumulative Credits',
    debtsCountLabel: 'Unvalidated Units',
    decisionLabel: 'Final Decision',
    semAvgLabel: 'Sem. average:',
    colUnit: 'Teaching Unit (UE)',
    colType: 'Type',
    colGrade: 'Grade / 20',
    colCredits: 'Credits',
    colStatus: 'Status',
    compAnnual: 'Annual Compensation (60 cr.)',
    compSemester: 'Semester Compensation (30 cr.)',
    compNone: 'No Compensation',
    exclusionPenaltyTag: 'Exclusion Penalty',
    statusValidated: 'Validated',
    statusCompensated: 'Compensated',
    statusDebt: 'Debt (< 10)',
    statusExcluded: 'Excluded',
    unvalidatedTitle: 'Unvalidated Units (Debts)',
    noDebtsNotice: 'Zero unvalidated units for this academic year — clean standing.',
    retakeSectionTitle: 'E-10 / RG-21 — Retake Sessions & Overlap Selection',
    debtTag: 'Retake',
    ownGroupTag: 'Own Group',
    groupTag: 'Group',
    overlapsSuffix: 'overlap(s) RG-21',
    chosenTag: '✓ Selected',
    decisions: {
      Admis: 'Admis',
      'Admis avec dettes': 'Admis avec dettes',
      Diplômé: 'Diplômé',
      Ajourné: 'Ajourné',
    },
    unitTypes: {
      Fondamentale: 'Fondamentale',
      Méthodologique: 'Méthodologique',
      Découverte: 'Découverte',
      Transversale: 'Transversale',
    },
  },
};

function decisionVariant(decision: AcademicDecision): 'green' | 'orange' | 'red' {
  if (decision === 'Admis' || decision === 'Diplômé') return 'green';
  if (decision === 'Admis avec dettes') return 'orange';
  return 'red';
}

export function StudentLmdDebtsSection({
  lang,
  lmdProgression,
  debts,
  onChooseSession,
}: Props) {
  const c = COPY[lang];

  return (
    <div className="space-y-5">
      {lmdProgression && (
        <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 space-y-4">
          {/* Header & Decree Badge */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Award className="h-5 w-5 text-[#0F766E]" />
              <div>
                <h2 className="text-base font-bold text-[#1D1D1F] sm:text-lg">{c.title}</h2>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#6E6E73]">
                  <span className="font-mono font-semibold text-[#0F766E]">{c.decreeBadge}</span>
                  <span>·</span>
                  <span>{c.progresReadOnlyTag}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-full border border-[#0284C7]/25 bg-[#E0F2FE] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#0369A1]">
                {c.levelLabel}: {lmdProgression.level}
              </span>
              <StatusBadge variant={decisionVariant(lmdProgression.decision)}>
                {c.decisions[lmdProgression.decision]}
              </StatusBadge>
            </div>
          </div>

          {/* Decision Explanation Banner */}
          <div
            className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-xs font-medium ${
              lmdProgression.decision === 'Admis' || lmdProgression.decision === 'Diplômé'
                ? 'border-[#00752E]/25 bg-[#EAF6EE] text-[#005C24]'
                : lmdProgression.decision === 'Admis avec dettes'
                  ? 'border-[#D97706]/30 bg-[#FEF3C7] text-[#92400E]'
                  : 'border-[#DC220B]/30 bg-[#FDECEB] text-[#AC1300]'
            }`}
          >
            {lmdProgression.hasExclusionPenalty ? (
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            ) : lmdProgression.decision === 'Admis' || lmdProgression.decision === 'Diplômé' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{lmdProgression.reasonLocalized[lang]}</span>
          </div>

          {/* Top KPI Grid */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
            <div className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3">
              <div className="text-[#6E6E73]">{c.annualAvgLabel}</div>
              <div className="mt-1 font-mono text-lg font-bold text-[#1D1D1F]">
                {lmdProgression.annualAverage.toFixed(2)} / 20
              </div>
            </div>
            <div className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3">
              <div className="text-[#6E6E73]">{c.yearCreditsLabel}</div>
              <div className="mt-1 font-mono text-lg font-bold text-[#0F766E]">
                {lmdProgression.yearEarnedCredits} / 60
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-[#6E6E73]">
                {lmdProgression.semesters
                  .map((s) => `${s.name}: ${s.earnedCredits}/30`)
                  .join(' · ')}
              </div>
            </div>
            <div className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3">
              <div className="text-[#6E6E73]">{c.cumulativeCreditsLabel}</div>
              <div className="mt-1 font-mono text-lg font-bold text-[#0284C7]">
                {lmdProgression.cumulativeCredits} / {lmdProgression.requiredCumulativeCredits}
              </div>
            </div>
            <div className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3">
              <div className="text-[#6E6E73]">{c.debtsCountLabel}</div>
              <div
                className={`mt-1 font-mono text-lg font-bold ${
                  lmdProgression.unvalidatedUnits.length > 0 ? 'text-[#DC220B]' : 'text-[#00752E]'
                }`}
              >
                {lmdProgression.unvalidatedUnits.length}
              </div>
            </div>
          </div>

          {/* Per-Semester Teaching Units Breakdown */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {lmdProgression.semesters.map((sem) => (
              <div
                key={sem.name}
                className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3.5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BookOpenCheck className="h-4 w-4 text-[#0F766E]" />
                    <span className="font-mono text-sm font-bold text-[#1D1D1F]">{sem.name}</span>
                    <span className="text-xs text-[#6E6E73]">
                      {c.semAvgLabel}{' '}
                      <strong className="font-mono text-[#1D1D1F]">
                        {sem.average.toFixed(2)}/20
                      </strong>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge
                      variant={
                        sem.hasExclusion
                          ? 'red'
                          : sem.compensationMode !== 'NONE'
                            ? 'green'
                            : 'orange'
                      }
                    >
                      {sem.hasExclusion
                        ? c.exclusionPenaltyTag
                        : sem.compensationMode === 'ANNUAL'
                          ? c.compAnnual
                          : sem.compensationMode === 'SEMESTER'
                            ? c.compSemester
                            : c.compNone}
                    </StatusBadge>
                    <span className="inline-flex items-center rounded-full border border-[#0284C7]/25 bg-[#E0F2FE] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#0369A1]">
                      {sem.earnedCredits}/{sem.totalCredits}
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-[#E5E5EA] bg-white">
                  <table className="w-full text-xs">
                    <thead className="bg-[#F5F5F7] text-[#6E6E73]">
                      <tr>
                        <th className="px-2.5 py-1.5 text-start">{c.colUnit}</th>
                        <th className="px-2.5 py-1.5 text-center">{c.colType}</th>
                        <th className="px-2.5 py-1.5 text-center">{c.colGrade}</th>
                        <th className="px-2.5 py-1.5 text-center">{c.colCredits}</th>
                        <th className="px-2.5 py-1.5 text-end">{c.colStatus}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0F0F5]">
                      {sem.units.map((u) => (
                        <tr key={`${sem.name}-${u.code}`}>
                          <td className="px-2.5 py-1.5">
                            <span className="font-mono font-bold text-[#1D1D1F]">{u.code}</span>
                            <span className="ms-1 text-[#6E6E73]">{u.name}</span>
                          </td>
                          <td className="px-2.5 py-1.5 text-center text-[11px] text-[#6E6E73]">
                            {c.unitTypes[u.type]}
                          </td>
                          <td className="px-2.5 py-1.5 text-center font-mono font-bold">
                            {u.grade.toFixed(2)}
                          </td>
                          <td className="px-2.5 py-1.5 text-center font-mono">
                            {u.earnedCredits}/{u.credits}
                          </td>
                          <td className="px-2.5 py-1.5 text-end">
                            <StatusBadge
                              variant={
                                u.isExcluded
                                  ? 'red'
                                  : u.validatedDirectly || u.validatedByCompensation
                                    ? 'green'
                                    : 'orange'
                              }
                            >
                              {u.isExcluded
                                ? c.statusExcluded
                                : u.validatedDirectly
                                  ? c.statusValidated
                                  : u.validatedByCompensation
                                    ? c.statusCompensated
                                    : c.statusDebt}
                            </StatusBadge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>

          {/* Unvalidated Units Summary */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-[#6E6E73]">
              {c.unvalidatedTitle}
            </h3>
            {lmdProgression.unvalidatedUnits.length === 0 ? (
              <div className="rounded-xl border border-[#00752E]/20 bg-[#EAF6EE] px-3.5 py-2.5 text-xs font-medium text-[#005C24]">
                {c.noDebtsNotice}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {lmdProgression.unvalidatedUnits.map((debt) => (
                  <div
                    key={`${debt.semesterName}-${debt.code}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#E5E5EA] bg-[#FBFBFD] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[#1D1D1F]">
                        <span className="font-mono">{debt.semesterName} · {debt.code}</span> — {debt.name}
                      </div>
                      <div className="text-[11px] text-[#6E6E73]">
                        {c.unitTypes[debt.type]} · {debt.credits} cr.
                      </div>
                    </div>
                    <StatusBadge variant={debt.isExcluded ? 'red' : 'orange'} mono>
                      {debt.isExcluded ? c.statusExcluded : `${debt.grade.toFixed(2)}/20`}
                    </StatusBadge>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* RG-21 / E-10: Active Retake Registrations & Overlap Session Selection */}
      {debts.length > 0 && (
        <section className="rounded-3xl border border-[#E5E5EA] bg-white p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-[#0F766E]" />
            <h3 className="text-sm font-bold text-[#1D1D1F]">{c.retakeSectionTitle}</h3>
          </div>
          <div className="space-y-2">
            {debts.map((d) => (
              <div
                key={d.id}
                className="rounded-2xl border border-[#E5E5EA] bg-[#FBFBFD] p-3 text-xs space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold">
                    {d.etudiant_nom} — {c.debtTag} {d.module_code} ({c.groupTag} {d.groupe_dette_code})
                  </span>
                  {d.overlaps.length > 0 && (
                    <StatusBadge variant="orange">
                      {d.overlaps.length} {c.overlapsSuffix}
                    </StatusBadge>
                  )}
                </div>
                {((d.selectable_sessions && d.selectable_sessions.length > 0) ||
                  d.debt_seances.length > 0) && (
                  <div className="flex flex-wrap gap-2">
                    {(d.selectable_sessions && d.selectable_sessions.length > 0
                      ? d.selectable_sessions
                      : d.debt_seances.map((ds) => ({
                          id: ds.id,
                          kind: 'DEBT' as const,
                          module_code: d.module_code,
                          group_code: d.groupe_dette_code,
                          type: ds.type,
                          jour_semaine: ds.jour_semaine,
                          creneau_horaire: ds.creneau_horaire,
                          salle_code: ds.salle_code,
                        }))
                    ).map((opt) => {
                      const chosen = d.seance_choisie_id === opt.id;
                      const kindTag = opt.kind === 'OWN' ? c.ownGroupTag : c.debtTag;
                      return (
                        <button
                          key={`${opt.kind}-${opt.id}`}
                          type="button"
                          onClick={() =>
                            void onChooseSession(
                              d.id,
                              opt.id,
                              opt.jour_semaine,
                              opt.creneau_horaire
                            )
                          }
                          className={`rounded-full border px-3 py-1 text-[11px] font-mono cursor-pointer ${
                            chosen
                              ? 'border-[#00752E] bg-[#00752E] text-white'
                              : opt.kind === 'OWN'
                                ? 'border-[#0284C7]/35 bg-[#E0F2FE]/60 text-[#0369A1]'
                                : 'border-[#E5E5EA] bg-white text-[#1D1D1F]'
                          }`}
                        >
                          [{kindTag}] {opt.module_code} {opt.type} ({opt.group_code}) ·{' '}
                          {opt.jour_semaine} {opt.creneau_horaire} ({opt.salle_code}){' '}
                          {chosen ? c.chosenTag : ''}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
