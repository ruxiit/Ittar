import crypto from 'node:crypto';
import {
  DAY_TO_UTC_WEEKDAY,
  TIME_SLOTS,
  WORKING_DAYS,
  normalizeDay,
  normalizeSlotString,
  parseSlotToMinutes,
  type WorkingDay,
} from '../config/timetable.constants.js';
import store, { ROLES } from '../data/store.js';
import type {
  AttributionSalle,
  EmploiDuTemps,
  Groupe,
  Module as CourseModule,
  ModuleEnseignant,
  ParametreDepartement,
  Salle,
  Seance,
  Section,
  Semestre,
  Utilisateur,
  VoeuEnseignant,
} from '../types/domain.js';
import {
  canTeacherTeachSeanceType,
  detectConflicts,
  getRequiredCapacity,
  isRoomCompatibleWithSeanceType,
  isTeacherCompatibleWithModule,
  resolveTeacherRank,
  type EngineMaps,
} from './conflict-engine.service.js';
import type { FullTimetableContext } from './timetable-data.service.js';
import { getDeptParams } from './wishes.service.js';

export type WishMatchKind =
  | 'RANK_1'
  | 'RANK_2_PLUS'
  | 'SAME_MODULE_OTHER_TYPE'
  | 'FALLBACK_SCARCE'
  | 'NO_WISH';

export type TeacherAssignmentOutcome =
  | 'WISH_HONORED'
  | 'PARTIAL_WISH'
  | 'SCARCE_FALLBACK'
  | 'NO_WISH_ASSIGNED'
  | 'IDLE_CONTENTION'
  | 'IDLE_NO_WISH';

export interface GeneratorOptions {
  allowEvening?: boolean;
  prioritizeWishes?: boolean;
  respectUnavailableSlotsStrict?: boolean;
}

export interface GeneratorUnplacedItem {
  module_id: string;
  module_code: string;
  type: 'CM' | 'TD' | 'TP';
  groupe_id: string | null;
  groupe_code: string | null;
  reason: string;
}

export interface GeneratorTeacherSummary {
  enseignant_id: string;
  nom_complet: string;
  grade: string;
  statut_enseignant: string;
  submittedWish: boolean;
  submittedWishesSummary: string[];
  assignedSessions: number;
  weeklyHours: number;
  referenceHours: number;
  wishesHonored: number;
  sameModuleSessions: number;
  fallbackSessions: number;
  assignedSummary: string[];
  outcome: TeacherAssignmentOutcome;
}

export interface GeneratorModuleSummary {
  module_id: string;
  module_code: string;
  module_nom: string;
  qualifiedTeachersCount: number;
  rank1WishesCount: number;
  totalWishesCount: number;
  requestedSessions: number;
  placedSessions: number;
  wishMatchedSessions: number;
  fallbackSessions: number;
  status: 'SCARCE_NO_WISH' | 'CONTENTION_HIGH' | 'COVERED';
  assignments: Array<{
    enseignant_id: string;
    nom_complet: string;
    type: 'CM' | 'TD' | 'TP';
    count: number;
    matchKind: WishMatchKind;
    wishRank: number | null;
  }>;
}

export interface GeneratorPreviewModuleItem {
  module_id: string;
  module_code: string;
  module_nom: string;
  has_cm: boolean;
  has_td: boolean;
  has_tp: boolean;
  qualifiedTeachersCount: number;
  rank1WishesCount: number;
  anyWishCount: number;
  wishingTeachers: Array<{
    enseignant_id: string;
    nom_complet: string;
    rang: number;
    type: 'CM' | 'TD' | 'TP';
  }>;
  status: 'SCARCE_NO_WISH' | 'CONTENTION_HIGH' | 'COVERED';
}

export interface GeneratorPreviewTeacherItem {
  enseignant_id: string;
  nom_complet: string;
  grade: string;
  statut_enseignant: string;
  specialite: string | null;
  submittedWish: boolean;
  wishes: Array<{
    rang: number;
    module_id: string;
    module_code: string;
    type: 'CM' | 'TD' | 'TP';
    inTargetSemester: boolean;
  }>;
  preferredSlots: string[];
  unavailableSlots: string[];
}

export interface GeneratorPreviewResult {
  semestre_id: string;
  summary: {
    totalDeptTeachers: number;
    submittedWishCount: number;
    notSubmittedCount: number;
    scarceModulesCount: number;
    contentionModulesCount: number;
  };
  modules: GeneratorPreviewModuleItem[];
  teachers: GeneratorPreviewTeacherItem[];
}

export interface GeneratedTimetableResult {
  edt: EmploiDuTemps;
  seances: Seance[];
  stats: {
    totalRequested: number;
    totalPlaced: number;
    unplacedCount: number;
    wishesMatchedCount: number;
    rank1Matches: number;
    rank2PlusMatches: number;
    sameModuleMatches: number;
    fallbackAssignedCount: number;
    preferredSlotsMatched: number;
    unavailableViolationsCount: number;
    daytimeSessionsCount: number;
    conflictsCount: number;
    modulesCovered: number;
    weeksCount: number;
    wishingTeachersCount: number;
    wishingTeachersSatisfiedCount: number;
  };
  unplaced: GeneratorUnplacedItem[];
  teacherSummaries: GeneratorTeacherSummary[];
  moduleSummaries: GeneratorModuleSummary[];
}

interface TeachingTask {
  key: string;
  module: CourseModule;
  type: 'CM' | 'TD' | 'TP';
  section: Section;
  groupe: Groupe | null;
  requiredCapacity: number;
  sessionIndex: number;
}

interface CandidateTeacherScore {
  teacher: Utilisateur;
  modLink?: ModuleEnseignant;
  wishRank: number | null;
  sameModuleWished: boolean;
  submittedAnyWish: boolean;
  preferredSlots: Set<string>;
  unavailableSlots: Set<string>;
  matchKind: WishMatchKind;
  baseScore: number;
}

interface PlacementDecision {
  task: TeachingTask;
  teacher: Utilisateur;
  day: WorkingDay;
  slot: string;
  room: Salle;
  score: number;
  wishRank: number | null;
  sameModuleWished: boolean;
  submittedAnyWish: boolean;
  matchKind: WishMatchKind;
  preferredSlotHit: boolean;
  unavailableViolation: boolean;
}

const DAY_ORDER: Record<string, number> = {
  SAMEDI: 0,
  DIMANCHE: 1,
  LUNDI: 2,
  MARDI: 3,
  MERCREDI: 4,
  JEUDI: 5,
};

function findFirstDateForWeekday(startIso: string, jourSemaine: string): string {
  const startMs = Date.parse(`${startIso.slice(0, 10)}T00:00:00Z`);
  const targetWeekday = DAY_TO_UTC_WEEKDAY[normalizeDay(jourSemaine) as WorkingDay];
  if (!Number.isFinite(startMs) || targetWeekday === undefined) {
    return startIso.slice(0, 10);
  }
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(startMs + i * 86400000);
    if (d.getUTCDay() === targetWeekday) {
      return d.toISOString().slice(0, 10);
    }
  }
  return startIso.slice(0, 10);
}

function estimateSemesterWeeks(semestre: Semestre): number {
  const startMs = Date.parse(`${semestre.date_debut.slice(0, 10)}T00:00:00Z`);
  const endMs = Date.parse(`${semestre.date_fin.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return 14;
  }
  const weeks = Math.round((endMs - startMs) / (7 * 86400000));
  return Math.max(10, Math.min(16, weeks || 14));
}

function sessionsPerWeekFromVolume(volumeHours: number | undefined, weeksCount: number): number {
  const vol = typeof volumeHours === 'number' && Number.isFinite(volumeHours) ? volumeHours : 21;
  if (vol <= 0) return 0;
  return Math.max(1, Math.min(3, Math.round(vol / (1.5 * weeksCount))));
}

function slotHours(type: 'CM' | 'TD' | 'TP', ponderationTd: number, ponderationTp: number): number {
  if (type === 'CM') return 1.5;
  if (type === 'TD') return 1.5 * ponderationTd;
  return 1.5 * ponderationTp;
}

function resolveWishMatchKind(
  wishRank: number | null,
  sameModuleWished: boolean,
  submittedAnyWish: boolean
): WishMatchKind {
  if (wishRank === 1) return 'RANK_1';
  if (wishRank !== null && wishRank >= 2) return 'RANK_2_PLUS';
  if (sameModuleWished) return 'SAME_MODULE_OTHER_TYPE';
  if (submittedAnyWish) return 'FALLBACK_SCARCE';
  return 'NO_WISH';
}

function matchRankPriority(kind: WishMatchKind): number {
  switch (kind) {
    case 'RANK_1':
      return 5;
    case 'RANK_2_PLUS':
      return 4;
    case 'SAME_MODULE_OTHER_TYPE':
      return 3;
    case 'FALLBACK_SCARCE':
      return 2;
    case 'NO_WISH':
      return 1;
  }
}

function formatWishChoiceLabel(
  ch: VoeuEnseignant['choix'][number],
  modMap: Map<string, CourseModule>
): string {
  const mod = modMap.get(ch.module_id);
  const code = mod?.code ?? ch.module_id;
  const typesList = ch.types && ch.types.length > 0 ? ch.types : [ch.type];
  return `#${ch.rang} ${code} (${typesList.join('+')})`;
}

function getQualifiedPoolForModule(mod: CourseModule, ctx: FullTimetableContext): Utilisateur[] {
  const assignedLinks = ctx.moduleEnseignants.filter((me) => me.module_id === mod.id);
  if (assignedLinks.length > 0) {
    return assignedLinks
      .map((me) => ctx.maps.utilisateurs.get(me.enseignant_id))
      .filter((u): u is Utilisateur => Boolean(u && u.role === ROLES.A2_ENSEIGNANT));
  }
  return ctx.utilisateurs.filter(
    (u) =>
      u.role === ROLES.A2_ENSEIGNANT &&
      (!mod.departement_id ||
        u.departement_id === mod.departement_id ||
        u.departement_secondaire_id === mod.departement_id)
  );
}

function buildTeacherCandidatesForTask(
  task: TeachingTask,
  ctx: FullTimetableContext,
  wishesByTeacher: Map<string, VoeuEnseignant[]>,
  prioritizeWishes: boolean
): CandidateTeacherScore[] {
  const mod = task.module;
  const assignedLinks = ctx.moduleEnseignants.filter((me) => me.module_id === mod.id);
  const poolUsers = getQualifiedPoolForModule(mod, ctx);

  const candidates: CandidateTeacherScore[] = [];
  const seen = new Set<string>();

  for (const teacher of poolUsers) {
    if (seen.has(teacher.id) || teacher.actif === false) continue;
    seen.add(teacher.id);

    const modLink = assignedLinks.find((l) => l.enseignant_id === teacher.id);
    const rankCheck = canTeacherTeachSeanceType(teacher, task.type, modLink);
    if (!rankCheck.ok) continue;

    const specCheck = isTeacherCompatibleWithModule(teacher, mod);
    if (!specCheck.ok) continue;

    let bestRank: number | null = null;
    let sameModuleWished = false;
    const preferredSlots = new Set<string>();
    const unavailableSlots = new Set<string>();

    const teacherWishes = wishesByTeacher.get(teacher.id) ?? [];
    const submittedAnyWish = teacherWishes.some((w) => (w.choix?.length ?? 0) > 0);

    for (const w of teacherWishes) {
      for (const s of w.creneaux_preferes ?? []) {
        preferredSlots.add(s.trim().toUpperCase().replace(/\s+/g, ' '));
      }
      for (const s of w.creneaux_indisponibles ?? []) {
        unavailableSlots.add(s.trim().toUpperCase().replace(/\s+/g, ' '));
      }
      for (const ch of w.choix ?? []) {
        if (ch.module_id === mod.id) {
          sameModuleWished = true;
          for (const s of ch.creneaux_preferes ?? []) {
            preferredSlots.add(s.trim().toUpperCase().replace(/\s+/g, ' '));
          }
          for (const s of ch.creneaux_indisponibles ?? []) {
            unavailableSlots.add(s.trim().toUpperCase().replace(/\s+/g, ' '));
          }
          if (ch.type === task.type) {
            if (bestRank === null || ch.rang < bestRank) {
              bestRank = ch.rang;
            }
          }
        }
      }
    }

    const matchKind = resolveWishMatchKind(bestRank, sameModuleWished, submittedAnyWish);

    let baseScore = 0;
    if (prioritizeWishes) {
      if (bestRank === 1) baseScore += 185;
      else if (bestRank === 2) baseScore += 130;
      else if (bestRank === 3) baseScore += 90;
      else if (bestRank !== null) baseScore += 55;
      else if (sameModuleWished) baseScore += 38;
      else if (submittedAnyWish) baseScore += 6;
    }

    if ((teacher.statut_enseignant ?? 'PERMANENT') !== 'VACATAIRE') {
      baseScore += 12;
    }
    if (mod.responsable_id === teacher.id && task.type === 'CM') {
      baseScore += 14;
    }

    candidates.push({
      teacher,
      modLink,
      wishRank: bestRank,
      sameModuleWished,
      submittedAnyWish,
      preferredSlots,
      unavailableSlots,
      matchKind,
      baseScore,
    });
  }

  candidates.sort((a, b) => b.baseScore - a.baseScore);
  return candidates;
}

function getRoomTypePreferenceRank(
  seanceType: 'CM' | 'TD' | 'TP',
  roomType: string | undefined
): number {
  const rt = (roomType ?? 'TD').toUpperCase();
  if (seanceType === 'CM') {
    return rt === 'AMPHI' ? 0 : 1;
  }
  if (seanceType === 'TD') {
    if (rt === 'TD') return 0;
    if (rt === 'AMPHI') return 1;
    return 2; // Reserve TP labs only if no TD/AMPHI rooms remain
  }
  return rt === 'TP' ? 0 : 1;
}

function getEligibleRoomsForTask(
  task: TeachingTask,
  ctx: FullTimetableContext,
  deptId: string,
  allocations: AttributionSalle[]
): Salle[] {
  const deptAllocations = allocations.filter((a) => a.departement_id === deptId);
  const allocatedCodes = new Set(deptAllocations.map((a) => a.salle_code.toUpperCase()));

  return ctx.salles
    .filter((r) => {
      const statut = (r.statut_r13 ?? r.statut ?? 'DISPONIBLE').toUpperCase();
      if (statut === 'MAINTENANCE' || statut === 'INDISPONIBLE') return false;
      if (allocatedCodes.size > 0 && !allocatedCodes.has(r.code.toUpperCase())) return false;
      if (!isRoomCompatibleWithSeanceType(task.type, r.type).ok) return false;
      if (r.capacite < task.requiredCapacity) return false;
      return true;
    })
    .sort((a, b) => {
      const prefDiff =
        getRoomTypePreferenceRank(task.type, a.type) -
        getRoomTypePreferenceRank(task.type, b.type);
      if (prefDiff !== 0) return prefDiff;
      return a.capacite - b.capacite;
    });
}

function buildGeneratedSeanceRecord(
  decision: PlacementDecision,
  edtId: string,
  sectionId: string,
  semestreStartDate: string
): Seance {
  const parsedSlot = parseSlotToMinutes(decision.slot);
  return {
    id: crypto.randomUUID(),
    emploi_id: edtId,
    emploi_du_temps_id: edtId,
    section_id: sectionId,
    module_id: decision.task.module.id,
    groupe_id: decision.task.groupe?.id ?? null,
    enseignant_id: decision.teacher.id,
    salle_code: decision.room.code,
    type: decision.task.type,
    jour_semaine: decision.day,
    creneau_horaire: decision.slot,
    heure_debut: parsedSlot?.startStr ?? '08:00',
    heure_fin: parsedSlot?.endStr ?? '09:30',
    date_seance: findFirstDateForWeekday(semestreStartDate, decision.day),
    statut: 'BROUILLON',
    est_ponctuelle: false,
    r13_verifie: true,
    archivee: false,
  };
}

/**
 * Builds pre-generation readiness overview: teacher wishes per module, scarcity alerts,
 * high-contention modules, and teachers who haven't submitted wishes yet.
 */
export function buildGeneratorPreview(params: {
  ctx: FullTimetableContext;
  semestre: Semestre;
  moduleIds?: string[];
  voeux?: VoeuEnseignant[];
}): GeneratorPreviewResult {
  const { ctx, semestre } = params;
  const voeuxList = params.voeux ?? store.voeux;
  const deptId = semestre.departement_id;

  const linkedSemModIds = ctx.semestreModules
    .filter((sm) => sm.semestre_id === semestre.id)
    .map((sm) => sm.module_id);
  const selectedModIds =
    params.moduleIds && params.moduleIds.length > 0 ? params.moduleIds : linkedSemModIds;

  const targetModules = selectedModIds
    .map((mid) => ctx.maps.modules.get(mid))
    .filter((m): m is CourseModule => Boolean(m));
  const targetModIdSet = new Set(targetModules.map((m) => m.id));

  const wishesByTeacher = new Map<string, VoeuEnseignant[]>();
  for (const w of voeuxList) {
    const arr = wishesByTeacher.get(w.enseignant_id) ?? [];
    arr.push(w);
    wishesByTeacher.set(w.enseignant_id, arr);
  }

  const deptTeachers = ctx.utilisateurs.filter(
    (u) =>
      u.role === ROLES.A2_ENSEIGNANT &&
      u.actif !== false &&
      (!deptId || u.departement_id === deptId || u.departement_secondaire_id === deptId)
  );

  const previewTeachers: GeneratorPreviewTeacherItem[] = deptTeachers
    .map((t) => {
      const tWishes = wishesByTeacher.get(t.id) ?? [];
      const submittedWish = tWishes.some((w) => (w.choix?.length ?? 0) > 0);
      const wishes: GeneratorPreviewTeacherItem['wishes'] = [];
      const preferredSet = new Set<string>();
      const unavailableSet = new Set<string>();

      for (const w of tWishes) {
        for (const s of w.creneaux_preferes ?? []) preferredSet.add(s);
        for (const s of w.creneaux_indisponibles ?? []) unavailableSet.add(s);
        for (const ch of w.choix ?? []) {
          const mod = ctx.maps.modules.get(ch.module_id);
          wishes.push({
            rang: ch.rang,
            module_id: ch.module_id,
            module_code: mod?.code ?? ch.module_id,
            type: ch.type,
            inTargetSemester: targetModIdSet.has(ch.module_id),
          });
        }
      }
      wishes.sort((a, b) => a.rang - b.rang);

      return {
        enseignant_id: t.id,
        nom_complet: t.nom_complet,
        grade: resolveTeacherRank(t),
        statut_enseignant: t.statut_enseignant ?? 'PERMANENT',
        specialite: t.specialite ?? null,
        submittedWish,
        wishes,
        preferredSlots: Array.from(preferredSet),
        unavailableSlots: Array.from(unavailableSet),
      };
    })
    .sort((a, b) => Number(b.submittedWish) - Number(a.submittedWish) || a.nom_complet.localeCompare(b.nom_complet));

  let scarceModulesCount = 0;
  let contentionModulesCount = 0;

  const previewModules: GeneratorPreviewModuleItem[] = targetModules.map((mod) => {
    const qualified = getQualifiedPoolForModule(mod, ctx).filter((u) => {
      const link = ctx.moduleEnseignants.find(
        (me) => me.module_id === mod.id && me.enseignant_id === u.id
      );
      return (
        isTeacherCompatibleWithModule(u, mod).ok &&
        (['CM', 'TD', 'TP'] as const).some(
          (tp) =>
            ((tp === 'CM' && mod.has_cm !== false) ||
              (tp === 'TD' && mod.has_td !== false) ||
              (tp === 'TP' && mod.has_tp === true)) &&
            canTeacherTeachSeanceType(u, tp, link).ok
        )
      );
    });

    const wishingMap = new Map<
      string,
      { enseignant_id: string; nom_complet: string; rang: number; type: 'CM' | 'TD' | 'TP' }
    >();
    let rank1Count = 0;

    for (const t of deptTeachers) {
      const tWishes = wishesByTeacher.get(t.id) ?? [];
      for (const w of tWishes) {
        for (const ch of w.choix ?? []) {
          if (ch.module_id === mod.id) {
            const existing = wishingMap.get(t.id);
            if (!existing || ch.rang < existing.rang) {
              wishingMap.set(t.id, {
                enseignant_id: t.id,
                nom_complet: t.nom_complet,
                rang: ch.rang,
                type: ch.type,
              });
            }
          }
        }
      }
    }

    const wishingTeachers = Array.from(wishingMap.values()).sort((a, b) => a.rang - b.rang);
    rank1Count = wishingTeachers.filter((w) => w.rang === 1).length;

    let status: GeneratorPreviewModuleItem['status'] = 'COVERED';
    if (wishingTeachers.length === 0 || qualified.length <= 1) {
      status = 'SCARCE_NO_WISH';
      scarceModulesCount += 1;
    } else if (rank1Count >= 3 || wishingTeachers.length >= 4) {
      status = 'CONTENTION_HIGH';
      contentionModulesCount += 1;
    }

    return {
      module_id: mod.id,
      module_code: mod.code,
      module_nom: mod.nom ?? mod.intitule ?? mod.code,
      has_cm: mod.has_cm !== false,
      has_td: mod.has_td !== false,
      has_tp: mod.has_tp === true,
      qualifiedTeachersCount: qualified.length,
      rank1WishesCount: rank1Count,
      anyWishCount: wishingTeachers.length,
      wishingTeachers,
      status,
    };
  });

  const submittedWishCount = previewTeachers.filter((t) => t.submittedWish).length;

  return {
    semestre_id: semestre.id,
    summary: {
      totalDeptTeachers: previewTeachers.length,
      submittedWishCount,
      notSubmittedCount: previewTeachers.length - submittedWishCount,
      scarceModulesCount,
      contentionModulesCount,
    },
    modules: previewModules,
    teachers: previewTeachers,
  };
}

/**
 * Constraint-Satisfaction + Scarcity-Aware + Wish-Fair + Local-Swap Timetable Generator.
 * Guarantees ZERO hard conflicts across all existing active EDTs, rooms (including R13 & C-02),
 * teachers (rank, specialty & double-booking), and section CM vs group TD/TP exclusivity.
 * Always saves the result as an editable BROUILLON (Draft) EDT so N1 can adjust before publishing.
 */
export function generateConflictFreeTimetable(params: {
  ctx: FullTimetableContext;
  semestre: Semestre;
  section: Section;
  targetEdt: EmploiDuTemps;
  moduleIds?: string[];
  options?: GeneratorOptions;
  voeux?: VoeuEnseignant[];
  attributionsSalles?: AttributionSalle[];
  deptParams?: ParametreDepartement;
}): GeneratedTimetableResult {
  const { ctx, semestre, section, targetEdt, options } = params;
  const allowEvening = options?.allowEvening ?? true;
  const prioritizeWishes = options?.prioritizeWishes ?? true;
  const strictUnavailable = options?.respectUnavailableSlotsStrict ?? true;

  const deptId = semestre.departement_id || section.departement_id;
  const deptParams = params.deptParams ?? getDeptParams(deptId);
  const voeuxList = params.voeux ?? store.voeux;
  const roomAllocations = params.attributionsSalles ?? store.attributions_salles;

  const weeksCount = estimateSemesterWeeks(semestre);
  const sectionGroups = ctx.groupes.filter((g) => g.section_id === section.id);

  // Determine semester modules to schedule
  const linkedSemModIds = ctx.semestreModules
    .filter((sm) => sm.semestre_id === semestre.id)
    .map((sm) => sm.module_id);
  const selectedModIds =
    params.moduleIds && params.moduleIds.length > 0 ? params.moduleIds : linkedSemModIds;

  const targetModules = selectedModIds
    .map((mid) => ctx.maps.modules.get(mid))
    .filter((m): m is CourseModule => Boolean(m));

  // Build weekly teaching tasks from module hourly volumes
  const tasks: TeachingTask[] = [];
  for (const mod of targetModules) {
    if (mod.has_cm !== false) {
      const count = sessionsPerWeekFromVolume(mod.volume_cm, weeksCount);
      const reqCap = getRequiredCapacity('CM', section.id, null, ctx.groupes);
      for (let i = 0; i < count; i += 1) {
        tasks.push({
          key: `${mod.id}|CM|sec|${i}`,
          module: mod,
          type: 'CM',
          section,
          groupe: null,
          requiredCapacity: reqCap,
          sessionIndex: i,
        });
      }
    }
    if (mod.has_td !== false) {
      const count = sessionsPerWeekFromVolume(mod.volume_td, weeksCount);
      for (const grp of sectionGroups) {
        const reqCap = getRequiredCapacity('TD', section.id, grp.id, ctx.groupes);
        for (let i = 0; i < count; i += 1) {
          tasks.push({
            key: `${mod.id}|TD|${grp.id}|${i}`,
            module: mod,
            type: 'TD',
            section,
            groupe: grp,
            requiredCapacity: reqCap,
            sessionIndex: i,
          });
        }
      }
    }
    if (mod.has_tp === true) {
      const count = sessionsPerWeekFromVolume(mod.volume_tp, weeksCount);
      for (const grp of sectionGroups) {
        const reqCap = getRequiredCapacity('TP', section.id, grp.id, ctx.groupes);
        for (let i = 0; i < count; i += 1) {
          tasks.push({
            key: `${mod.id}|TP|${grp.id}|${i}`,
            module: mod,
            type: 'TP',
            section,
            groupe: grp,
            requiredCapacity: reqCap,
            sessionIndex: i,
          });
        }
      }
    }
  }

  // Gather active external seances across campus (excluding targetEdt since we regenerate it as a clean draft)
  const externalSeances: Seance[] = ctx.seances.filter((s) => {
    if (s.archivee || s.statut === 'ANNULEE' || s.est_ponctuelle) return false;
    const sid = s.emploi_du_temps_id ?? s.emploi_id ?? '';
    return sid !== targetEdt.id;
  });

  // Group wishes by teacher
  const wishesByTeacher = new Map<string, VoeuEnseignant[]>();
  for (const w of voeuxList) {
    const arr = wishesByTeacher.get(w.enseignant_id) ?? [];
    arr.push(w);
    wishesByTeacher.set(w.enseignant_id, arr);
  }

  // Baseline external teacher weekly hours
  const externalTeacherHours = new Map<string, number>();
  for (const s of externalSeances) {
    const t = (s.type ?? 'CM') as 'CM' | 'TD' | 'TP';
    const h = slotHours(t, deptParams.ponderation_td, deptParams.ponderation_tp);
    externalTeacherHours.set(s.enseignant_id, (externalTeacherHours.get(s.enseignant_id) ?? 0) + h);
  }

  // Cache eligible teachers and rooms per task
  const taskTeacherMap = new Map<string, CandidateTeacherScore[]>();
  const taskRoomMap = new Map<string, Salle[]>();
  const taskWishingCount = new Map<string, number>();

  for (const task of tasks) {
    const cands = buildTeacherCandidatesForTask(task, ctx, wishesByTeacher, prioritizeWishes);
    taskTeacherMap.set(task.key, cands);
    taskWishingCount.set(
      task.key,
      cands.filter((c) => c.wishRank !== null || c.sameModuleWished).length
    );
    taskRoomMap.set(task.key, getEligibleRoomsForTask(task, ctx, deptId, roomAllocations));
  }

  // Precompute scarce tasks demand per teacher so scarce modules claim bottleneck teachers before popular ones
  const isTaskScarce = new Map<string, boolean>();
  for (const task of tasks) {
    const qualCount = taskTeacherMap.get(task.key)?.length ?? 0;
    const wishCount = taskWishingCount.get(task.key) ?? 0;
    isTaskScarce.set(task.key, qualCount <= 2 || wishCount === 0);
  }

  // Scarcity-Aware MRV Sort:
  // 1. CM before TP before TD
  // 2. Scarce tasks (<=2 qualified or 0 wishes) first within each type
  // 3. Fewest wishing/qualified teachers * rooms ascending
  const typePriority: Record<'CM' | 'TD' | 'TP', number> = { CM: 0, TP: 1, TD: 2 };
  tasks.sort((a, b) => {
    if (typePriority[a.type] !== typePriority[b.type]) {
      return typePriority[a.type] - typePriority[b.type];
    }
    const scarceA = isTaskScarce.get(a.key) ? 0 : 1;
    const scarceB = isTaskScarce.get(b.key) ? 0 : 1;
    if (scarceA !== scarceB) return scarceA - scarceB;

    const wishA = taskWishingCount.get(a.key) ?? 0;
    const wishB = taskWishingCount.get(b.key) ?? 0;
    if (wishA !== wishB) return wishA - wishB;

    const domainA =
      (taskTeacherMap.get(a.key)?.length ?? 0) * (taskRoomMap.get(a.key)?.length ?? 0);
    const domainB =
      (taskTeacherMap.get(b.key)?.length ?? 0) * (taskRoomMap.get(b.key)?.length ?? 0);
    if (domainA !== domainB) return domainA - domainB;
    return a.module.code.localeCompare(b.module.code);
  });

  const daySlotsList = TIME_SLOTS.slice(0, 6); // 08:00..17:30
  const eveningSlotsList = allowEvening ? TIME_SLOTS.slice(6) : [];
  const candidateSlots = [...daySlotsList, ...eveningSlotsList];

  const placedDecisions: PlacementDecision[] = [];
  const placedSeances: Seance[] = [];
  const unplaced: GeneratorUnplacedItem[] = [];

  const computeCurrentState = (decisions: PlacementDecision[]) => {
    const hours = new Map<string, number>(externalTeacherHours);
    const wishesWon = new Map<string, number>();
    const placedKeys = new Set<string>();
    for (const d of decisions) {
      placedKeys.add(d.task.key);
      const h = slotHours(d.task.type, deptParams.ponderation_td, deptParams.ponderation_tp);
      hours.set(d.teacher.id, (hours.get(d.teacher.id) ?? 0) + h);
      if (d.wishRank !== null) {
        wishesWon.set(d.teacher.id, (wishesWon.get(d.teacher.id) ?? 0) + 1);
      }
    }
    const remainingScarceHours = new Map<string, number>();
    for (const t of tasks) {
      if (placedKeys.has(t.key) || !isTaskScarce.get(t.key)) continue;
      const cands = taskTeacherMap.get(t.key) ?? [];
      if (cands.length === 0) continue;
      const share = slotHours(t.type, deptParams.ponderation_td, deptParams.ponderation_tp) / cands.length;
      for (const c of cands) {
        remainingScarceHours.set(
          c.teacher.id,
          (remainingScarceHours.get(c.teacher.id) ?? 0) + share
        );
      }
    }
    return { hours, wishesWon, remainingScarceHours };
  };

  const evaluateBestPlacement = (
    task: TeachingTask,
    poolSeances: Seance[],
    currentDecisions: PlacementDecision[],
    allowUnavailableFallback: boolean
  ): PlacementDecision | null => {
    const teachers = taskTeacherMap.get(task.key) ?? [];
    const rooms = taskRoomMap.get(task.key) ?? [];
    if (teachers.length === 0 || rooms.length === 0) return null;

    const { hours, wishesWon, remainingScarceHours } = computeCurrentState(currentDecisions);
    const taskIsContendedPopular =
      !isTaskScarce.get(task.key) &&
      (taskWishingCount.get(task.key) ?? 0) >= 3;

    // Precompute module CM days and target's day load from currentDecisions
    const targetDayCount = new Map<string, number>();
    const moduleDayCount = new Map<string, number>();
    let cmMinDayOrder = 99;

    for (const d of currentDecisions) {
      if (
        task.type === 'CM' ||
        !task.groupe ||
        !d.task.groupe ||
        d.task.groupe.id === task.groupe.id
      ) {
        targetDayCount.set(d.day, (targetDayCount.get(d.day) ?? 0) + 1);
      }
      if (
        d.task.module.id === task.module.id &&
        (d.task.type === 'CM' ||
          !d.task.groupe ||
          !task.groupe ||
          d.task.groupe.id === task.groupe.id)
      ) {
        moduleDayCount.set(d.day, (moduleDayCount.get(d.day) ?? 0) + 1);
        if (d.task.type === 'CM') {
          cmMinDayOrder = Math.min(cmMinDayOrder, DAY_ORDER[d.day] ?? 99);
        }
      }
    }

    let best: PlacementDecision | null = null;

    for (const tCand of teachers) {
      const rank = resolveTeacherRank(tCand.teacher);
      const refLoad = Math.max(1.5, deptParams.charges_reference[rank] ?? 9);
      const curLoad = hours.get(tCand.teacher.id) ?? 0;
      const addedH = slotHours(task.type, deptParams.ponderation_td, deptParams.ponderation_tp);
      const afterLoad = curLoad + addedH;
      const utilization = curLoad / refLoad;

      // Smooth load-balancing score: naturally spreads sessions across qualified teachers fairly
      let loadScore = 0;
      if (afterLoad <= refLoad + 0.01) {
        loadScore = Math.round(55 * Math.max(0, 1 - utilization)) + 15;
      } else if (afterLoad <= refLoad + 3) {
        loadScore = -55;
      } else {
        loadScore = -145;
      }

      // Opportunity-cost preservation: protect scarce-module teachers when assigning a popular module
      const reservedScarceH = remainingScarceHours.get(tCand.teacher.id) ?? 0;
      const bottleneckPenalty =
        taskIsContendedPopular && reservedScarceH > 0 && afterLoad + reservedScarceH > refLoad
          ? -85
          : 0;

      // Wish fairness equity: help teachers who haven't received any wish yet catch up on popular modules
      const wonSoFar = wishesWon.get(tCand.teacher.id) ?? 0;
      const equityBonus =
        prioritizeWishes && tCand.wishRank !== null
          ? wonSoFar === 0
            ? 45
            : wonSoFar === 1
              ? 20
              : 0
          : 0;

      for (const day of WORKING_DAYS) {
        const dayOrder = DAY_ORDER[day] ?? 0;
        const targetLoadOnDay = targetDayCount.get(day) ?? 0;
        const modOnDay = moduleDayCount.get(day) ?? 0;

        for (const rawSlot of candidateSlots) {
          const slot = normalizeSlotString(rawSlot);
          const daySlotKey = `${day} ${slot}`;
          const isUnavailable = tCand.unavailableSlots.has(daySlotKey);
          if (isUnavailable && !allowUnavailableFallback) continue;

          const isPreferred = tCand.preferredSlots.has(daySlotKey);
          const isEvening = (eveningSlotsList as readonly string[]).includes(slot);

          let pickedRoom: Salle | null = null;
          for (const room of rooms) {
            const conflicts = detectConflicts(
              poolSeances,
              {
                emploi_du_temps_id: targetEdt.id,
                section_id: section.id,
                module_id: task.module.id,
                type: task.type,
                groupe_id: task.groupe?.id ?? null,
                enseignant_id: tCand.teacher.id,
                salle_code: room.code,
                jour_semaine: day,
                creneau_horaire: slot,
              },
              ctx.maps
            );
            if (conflicts.length === 0) {
              pickedRoom = room;
              break;
            }
          }
          if (!pickedRoom) continue;

          const fitBonus = Math.max(
            0,
            20 - Math.floor((pickedRoom.capacite - task.requiredCapacity) / 10)
          );
          const cmOrderBonus =
            task.type !== 'CM' && cmMinDayOrder < 99 && dayOrder >= cmMinDayOrder ? 15 : 0;

          const score =
            tCand.baseScore +
            loadScore +
            bottleneckPenalty +
            equityBonus +
            (isPreferred ? 70 : 0) +
            (isUnavailable ? -240 : 0) +
            (isEvening ? -85 : 25) -
            targetLoadOnDay * 18 -
            modOnDay * 65 +
            cmOrderBonus +
            fitBonus;

          if (!best || score > best.score) {
            best = {
              task,
              teacher: tCand.teacher,
              day,
              slot,
              room: pickedRoom,
              score,
              wishRank: tCand.wishRank,
              sameModuleWished: tCand.sameModuleWished,
              submittedAnyWish: tCand.submittedAnyWish,
              matchKind: tCand.matchKind,
              preferredSlotHit: isPreferred,
              unavailableViolation: isUnavailable,
            };
          }
        }
      }
    }

    return best;
  };

  // Pass 1: Assign with strict unavailable-slot avoidance & Scarcity-Aware MRV ordering
  const deferredTasks: TeachingTask[] = [];
  for (const task of tasks) {
    const decision = evaluateBestPlacement(
      task,
      [...externalSeances, ...placedSeances],
      placedDecisions,
      !strictUnavailable
    );
    if (decision) {
      placedDecisions.push(decision);
      placedSeances.push(
        buildGeneratedSeanceRecord(decision, targetEdt.id, section.id, semestre.date_debut)
      );
    } else {
      deferredTasks.push(task);
    }
  }

  // Pass 2: Backtracking Depth-1 Repair + Optional Fallback on Unavailable Slots
  for (const task of deferredTasks) {
    let resolved: PlacementDecision | null = evaluateBestPlacement(
      task,
      [...externalSeances, ...placedSeances],
      placedDecisions,
      true
    );

    if (!resolved && placedDecisions.length > 0) {
      for (let i = 0; i < placedDecisions.length; i += 1) {
        const blocker = placedDecisions[i];
        const remainingDecisions = placedDecisions.filter((_, idx) => idx !== i);
        const remainingSeances = placedSeances.filter((_, idx) => idx !== i);

        const tryTask = evaluateBestPlacement(
          task,
          [...externalSeances, ...remainingSeances],
          remainingDecisions,
          true
        );

        if (tryTask) {
          const tryTaskSeance = buildGeneratedSeanceRecord(
            tryTask,
            targetEdt.id,
            section.id,
            semestre.date_debut
          );

          const relocateBlocker = evaluateBestPlacement(
            blocker.task,
            [...externalSeances, ...remainingSeances, tryTaskSeance],
            [...remainingDecisions, tryTask],
            true
          );

          if (relocateBlocker) {
            const relocatedSeance = buildGeneratedSeanceRecord(
              relocateBlocker,
              targetEdt.id,
              section.id,
              semestre.date_debut
            );
            placedDecisions.splice(i, 1, relocateBlocker);
            placedSeances.splice(i, 1, relocatedSeance);
            resolved = tryTask;
            break;
          }
        }
      }
    }

    if (resolved) {
      placedDecisions.push(resolved);
      placedSeances.push(
        buildGeneratedSeanceRecord(resolved, targetEdt.id, section.id, semestre.date_debut)
      );
    } else {
      const hasTeachers = (taskTeacherMap.get(task.key)?.length ?? 0) > 0;
      const hasRooms = (taskRoomMap.get(task.key)?.length ?? 0) > 0;
      unplaced.push({
        module_id: task.module.id,
        module_code: task.module.code,
        type: task.type,
        groupe_id: task.groupe?.id ?? null,
        groupe_code: task.groupe?.code ?? null,
        reason: !hasTeachers
          ? `Aucun enseignant habilité/qualifié affecté à ${task.module.code} (${task.type}).`
          : !hasRooms
            ? `Aucune salle ${task.type} disponible avec capacité >= ${task.requiredCapacity}.`
            : 'Tous les créneaux disponibles présentaient un conflit enseignant/salle/groupe.',
      });
    }
  }

  // Pass 3: Local Wish-Upgrade & Load Rebalance Swap Pass
  for (let sweep = 0; sweep < 2; sweep += 1) {
    let improvedAny = false;
    for (let i = 0; i < placedDecisions.length; i += 1) {
      const cur = placedDecisions[i];
      const candidates = taskTeacherMap.get(cur.task.key) ?? [];
      if (candidates.length <= 1) continue;

      const { hours, wishesWon } = computeCurrentState(placedDecisions);
      const curRank = resolveTeacherRank(cur.teacher);
      const curRef = Math.max(1.5, deptParams.charges_reference[curRank] ?? 9);
      const curH = hours.get(cur.teacher.id) ?? 0;
      const curOverloaded = curH > curRef + 0.01;
      const curPriority = matchRankPriority(cur.matchKind);

      if (curPriority === 5 && !curOverloaded && !cur.unavailableViolation) continue;

      const poolWithoutSelf = [
        ...externalSeances,
        ...placedSeances.filter((_, idx) => idx !== i),
      ];
      const addedH = slotHours(cur.task.type, deptParams.ponderation_td, deptParams.ponderation_tp);
      const daySlotKey = `${cur.day} ${cur.slot}`;

      let bestSwap: CandidateTeacherScore | null = null;
      let bestSwapScore = -Infinity;

      for (const alt of candidates) {
        if (alt.teacher.id === cur.teacher.id) continue;
        const altPriority = matchRankPriority(alt.matchKind);
        const altRank = resolveTeacherRank(alt.teacher);
        const altRef = Math.max(1.5, deptParams.charges_reference[altRank] ?? 9);
        const altH = hours.get(alt.teacher.id) ?? 0;
        const altAfterH = altH + addedH;

        if (altAfterH > altRef + 0.01 && !curOverloaded) continue;
        const altUnavail = alt.unavailableSlots.has(daySlotKey);
        if (altUnavail && !cur.unavailableViolation) continue;

        const isBetterWish = prioritizeWishes && altPriority > curPriority;
        const isUnblockOverload = curOverloaded && altAfterH <= altRef + 0.01 && altPriority >= curPriority - 1;
        const isSameRankGiveIdleWish =
          prioritizeWishes &&
          altPriority === curPriority &&
          alt.wishRank !== null &&
          (wishesWon.get(alt.teacher.id) ?? 0) === 0 &&
          (wishesWon.get(cur.teacher.id) ?? 0) >= 2 &&
          altAfterH <= curH - addedH;

        if (!isBetterWish && !isUnblockOverload && !isSameRankGiveIdleWish) continue;

        const conflicts = detectConflicts(
          poolWithoutSelf,
          {
            emploi_du_temps_id: targetEdt.id,
            section_id: section.id,
            module_id: cur.task.module.id,
            type: cur.task.type,
            groupe_id: cur.task.groupe?.id ?? null,
            enseignant_id: alt.teacher.id,
            salle_code: cur.room.code,
            jour_semaine: cur.day,
            creneau_horaire: cur.slot,
          },
          ctx.maps
        );
        if (conflicts.length > 0) continue;

        const swapScore =
          altPriority * 100 -
          (altH / altRef) * 30 +
          (alt.preferredSlots.has(daySlotKey) ? 25 : 0) -
          (altUnavail ? 200 : 0);

        if (swapScore > bestSwapScore) {
          bestSwapScore = swapScore;
          bestSwap = alt;
        }
      }

      if (bestSwap) {
        const updatedDecision: PlacementDecision = {
          ...cur,
          teacher: bestSwap.teacher,
          wishRank: bestSwap.wishRank,
          sameModuleWished: bestSwap.sameModuleWished,
          submittedAnyWish: bestSwap.submittedAnyWish,
          matchKind: bestSwap.matchKind,
          preferredSlotHit: bestSwap.preferredSlots.has(daySlotKey),
          unavailableViolation: bestSwap.unavailableSlots.has(daySlotKey),
        };
        placedDecisions[i] = updatedDecision;
        placedSeances[i] = {
          ...placedSeances[i],
          enseignant_id: bestSwap.teacher.id,
        };
        improvedAny = true;
      }
    }
    if (!improvedAny) break;
  }

  // Final Zero-Conflict Mathematical Verification
  let conflictsCount = 0;
  for (let i = 0; i < placedSeances.length; i += 1) {
    const s = placedSeances[i];
    const poolWithoutSelf = [
      ...externalSeances,
      ...placedSeances.filter((_, idx) => idx !== i),
    ];
    const c = detectConflicts(
      poolWithoutSelf,
      {
        emploi_du_temps_id: targetEdt.id,
        section_id: s.section_id,
        module_id: s.module_id,
        type: (s.type ?? 'CM') as 'CM' | 'TD' | 'TP' | 'EMD',
        groupe_id: s.groupe_id,
        enseignant_id: s.enseignant_id,
        salle_code: s.salle_code,
        jour_semaine: s.jour_semaine ?? 'DIMANCHE',
        creneau_horaire: s.creneau_horaire ?? '08:00-09:30',
      },
      ctx.maps as EngineMaps
    );
    if (c.length > 0) conflictsCount += 1;
  }

  // Honest Reconciled Session Statistics
  const rank1Matches = placedDecisions.filter((d) => d.matchKind === 'RANK_1').length;
  const rank2PlusMatches = placedDecisions.filter((d) => d.matchKind === 'RANK_2_PLUS').length;
  const sameModuleMatches = placedDecisions.filter(
    (d) => d.matchKind === 'SAME_MODULE_OTHER_TYPE'
  ).length;
  const fallbackAssignedCount = placedDecisions.filter(
    (d) => d.matchKind === 'FALLBACK_SCARCE' || d.matchKind === 'NO_WISH'
  ).length;
  const wishesMatchedCount = rank1Matches + rank2PlusMatches;
  const preferredSlotsMatched = placedDecisions.filter((d) => d.preferredSlotHit).length;
  const unavailableViolationsCount = placedDecisions.filter((d) => d.unavailableViolation).length;

  // Build Comprehensive Teacher Summaries (Assigned + Qualified Department Teachers)
  const relevantTeacherIds = new Set<string>();
  for (const d of placedDecisions) relevantTeacherIds.add(d.teacher.id);
  for (const cands of taskTeacherMap.values()) {
    for (const c of cands) relevantTeacherIds.add(c.teacher.id);
  }
  for (const u of ctx.utilisateurs) {
    if (
      u.role === ROLES.A2_ENSEIGNANT &&
      u.actif !== false &&
      (u.departement_id === deptId || u.departement_secondaire_id === deptId) &&
      (wishesByTeacher.get(u.id)?.length ?? 0) > 0
    ) {
      relevantTeacherIds.add(u.id);
    }
  }

  const teacherSummaries: GeneratorTeacherSummary[] = [];
  for (const tid of relevantTeacherIds) {
    const teacher = ctx.maps.utilisateurs.get(tid);
    if (!teacher) continue;
    const rank = resolveTeacherRank(teacher);
    const refHours = deptParams.charges_reference[rank] ?? 9;
    const tWishes = wishesByTeacher.get(tid) ?? [];
    const allChoices = tWishes.flatMap((w) => w.choix ?? []).sort((a, b) => a.rang - b.rang);
    const submittedWish = allChoices.length > 0;
    const submittedWishesSummary = allChoices
      .slice(0, 4)
      .map((ch) => formatWishChoiceLabel(ch, ctx.maps.modules));

    const tDecisions = placedDecisions.filter((d) => d.teacher.id === tid);
    const assignedHours = tDecisions.reduce(
      (sum, d) => sum + slotHours(d.task.type, deptParams.ponderation_td, deptParams.ponderation_tp),
      0
    );
    const wishesHonored = tDecisions.filter(
      (d) => d.matchKind === 'RANK_1' || d.matchKind === 'RANK_2_PLUS'
    ).length;
    const sameModuleSessions = tDecisions.filter(
      (d) => d.matchKind === 'SAME_MODULE_OTHER_TYPE'
    ).length;
    const fallbackSessions = tDecisions.filter(
      (d) => d.matchKind === 'FALLBACK_SCARCE' || d.matchKind === 'NO_WISH'
    ).length;

    const assignedGrouped = new Map<string, number>();
    for (const d of tDecisions) {
      const k = `${d.task.module.code} (${d.task.type})`;
      assignedGrouped.set(k, (assignedGrouped.get(k) ?? 0) + 1);
    }
    const assignedSummary = Array.from(assignedGrouped.entries()).map(([k, cnt]) =>
      cnt > 1 ? `${k} ×${cnt}` : k
    );

    let outcome: TeacherAssignmentOutcome;
    if (tDecisions.length === 0) {
      outcome = submittedWish ? 'IDLE_CONTENTION' : 'IDLE_NO_WISH';
    } else if (wishesHonored > 0 && fallbackSessions === 0 && sameModuleSessions === 0) {
      outcome = 'WISH_HONORED';
    } else if (wishesHonored > 0 || sameModuleSessions > 0) {
      outcome = 'PARTIAL_WISH';
    } else {
      outcome = submittedWish ? 'SCARCE_FALLBACK' : 'NO_WISH_ASSIGNED';
    }

    teacherSummaries.push({
      enseignant_id: tid,
      nom_complet: teacher.nom_complet,
      grade: rank,
      statut_enseignant: teacher.statut_enseignant ?? 'PERMANENT',
      submittedWish,
      submittedWishesSummary,
      assignedSessions: tDecisions.length,
      weeklyHours: Number(assignedHours.toFixed(2)),
      referenceHours: refHours,
      wishesHonored,
      sameModuleSessions,
      fallbackSessions,
      assignedSummary,
      outcome,
    });
  }

  teacherSummaries.sort(
    (a, b) =>
      b.assignedSessions - a.assignedSessions ||
      Number(b.submittedWish) - Number(a.submittedWish) ||
      a.nom_complet.localeCompare(b.nom_complet)
  );

  // Build Module-Level Wishes & Assignment Coverage Summaries
  const preview = buildGeneratorPreview({
    ctx,
    semestre,
    moduleIds: selectedModIds,
    voeux: voeuxList,
  });
  const previewModMap = new Map(preview.modules.map((pm) => [pm.module_id, pm]));

  const moduleSummaries: GeneratorModuleSummary[] = targetModules.map((mod) => {
    const requestedSessions = tasks.filter((t) => t.module.id === mod.id).length;
    const modDecisions = placedDecisions.filter((d) => d.task.module.id === mod.id);
    const wishMatchedSessions = modDecisions.filter(
      (d) => d.matchKind === 'RANK_1' || d.matchKind === 'RANK_2_PLUS'
    ).length;
    const fallbackSessions = modDecisions.length - wishMatchedSessions;

    const assignAgg = new Map<
      string,
      {
        enseignant_id: string;
        nom_complet: string;
        type: 'CM' | 'TD' | 'TP';
        count: number;
        matchKind: WishMatchKind;
        wishRank: number | null;
      }
    >();
    for (const d of modDecisions) {
      const k = `${d.teacher.id}|${d.task.type}`;
      const existing = assignAgg.get(k);
      if (existing) {
        existing.count += 1;
      } else {
        assignAgg.set(k, {
          enseignant_id: d.teacher.id,
          nom_complet: d.teacher.nom_complet,
          type: d.task.type,
          count: 1,
          matchKind: d.matchKind,
          wishRank: d.wishRank,
        });
      }
    }

    const pm = previewModMap.get(mod.id);
    return {
      module_id: mod.id,
      module_code: mod.code,
      module_nom: mod.nom ?? mod.intitule ?? mod.code,
      qualifiedTeachersCount: pm?.qualifiedTeachersCount ?? 0,
      rank1WishesCount: pm?.rank1WishesCount ?? 0,
      totalWishesCount: pm?.anyWishCount ?? 0,
      requestedSessions,
      placedSessions: modDecisions.length,
      wishMatchedSessions,
      fallbackSessions,
      status: pm?.status ?? 'COVERED',
      assignments: Array.from(assignAgg.values()),
    };
  });

  const qualifiedWishingIds = new Set(
    teacherSummaries
      .filter((t) => t.submittedWish && relevantTeacherIds.has(t.enseignant_id))
      .map((t) => t.enseignant_id)
  );
  const wishingTeachersSatisfiedCount = teacherSummaries.filter(
    (t) => t.submittedWish && t.wishesHonored > 0
  ).length;

  const daytimeSet = new Set(daySlotsList.map((s) => normalizeSlotString(s)));
  const daytimeSessionsCount = placedDecisions.filter((d) => daytimeSet.has(d.slot)).length;

  return {
    edt: targetEdt,
    seances: placedSeances,
    stats: {
      totalRequested: tasks.length,
      totalPlaced: placedSeances.length,
      unplacedCount: unplaced.length,
      wishesMatchedCount,
      rank1Matches,
      rank2PlusMatches,
      sameModuleMatches,
      fallbackAssignedCount,
      preferredSlotsMatched,
      unavailableViolationsCount,
      daytimeSessionsCount,
      conflictsCount,
      modulesCovered: new Set(placedDecisions.map((d) => d.task.module.id)).size,
      weeksCount,
      wishingTeachersCount: qualifiedWishingIds.size,
      wishingTeachersSatisfiedCount,
    },
    unplaced,
    teacherSummaries,
    moduleSummaries,
  };
}
