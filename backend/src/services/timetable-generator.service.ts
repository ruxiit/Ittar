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
  EmploiDuTemps,
  Groupe,
  Module as CourseModule,
  ModuleEnseignant,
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
  assignedSessions: number;
  weeklyHours: number;
  referenceHours: number;
  wishesHonored: number;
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
    preferredSlotsMatched: number;
    daytimeSessionsCount: number;
    conflictsCount: number;
    modulesCovered: number;
    weeksCount: number;
  };
  unplaced: GeneratorUnplacedItem[];
  teacherSummaries: GeneratorTeacherSummary[];
}

interface TeachingTask {
  key: string;
  module: CourseModule;
  type: 'CM' | 'TD' | 'TP';
  section: Section;
  groupe: Groupe | null;
  requiredCapacity: number;
  sessionIndex: number; // 0..countPerWeek-1
}

interface CandidateTeacherScore {
  teacher: Utilisateur;
  modLink?: ModuleEnseignant;
  wishRank: number | null; // 1, 2, 3...
  sameModuleWished: boolean;
  preferredSlots: Set<string>;
  unavailableSlots: Set<string>;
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
  preferredSlotHit: boolean;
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

function buildTeacherCandidatesForTask(
  task: TeachingTask,
  ctx: FullTimetableContext,
  wishesByTeacher: Map<string, VoeuEnseignant[]>,
  prioritizeWishes: boolean
): CandidateTeacherScore[] {
  const mod = task.module;
  const assignedLinks = ctx.moduleEnseignants.filter((me) => me.module_id === mod.id);
  const poolUsers: Utilisateur[] =
    assignedLinks.length > 0
      ? assignedLinks
          .map((me) => ctx.maps.utilisateurs.get(me.enseignant_id))
          .filter((u): u is Utilisateur => Boolean(u && u.role === ROLES.A2_ENSEIGNANT))
      : ctx.utilisateurs.filter(
          (u) =>
            u.role === ROLES.A2_ENSEIGNANT &&
            (!mod.departement_id ||
              u.departement_id === mod.departement_id ||
              u.departement_secondaire_id === mod.departement_id)
        );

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

    let baseScore = 0;
    if (prioritizeWishes) {
      if (bestRank === 1) baseScore += 140;
      else if (bestRank === 2) baseScore += 95;
      else if (bestRank === 3) baseScore += 65;
      else if (bestRank !== null) baseScore += 35;
      else if (sameModuleWished) baseScore += 18;
    }

    if ((teacher.statut_enseignant ?? 'PERMANENT') !== 'VACATAIRE') {
      baseScore += 12;
    }
    if (mod.responsable_id === teacher.id && task.type === 'CM') {
      baseScore += 15;
    }

    candidates.push({
      teacher,
      modLink,
      wishRank: bestRank,
      sameModuleWished,
      preferredSlots,
      unavailableSlots,
      baseScore,
    });
  }

  candidates.sort((a, b) => b.baseScore - a.baseScore);
  return candidates;
}

function getEligibleRoomsForTask(
  task: TeachingTask,
  ctx: FullTimetableContext,
  deptId: string
): Salle[] {
  const deptAllocations = store.attributions_salles.filter((a) => a.departement_id === deptId);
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
    .sort((a, b) => a.capacite - b.capacite); // tightest fit first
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
 * Constraint-Satisfaction + Wish-Prioritized + Backtracking Repair Timetable Generator.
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
}): GeneratedTimetableResult {
  const { ctx, semestre, section, targetEdt, options } = params;
  const allowEvening = options?.allowEvening ?? true;
  const prioritizeWishes = options?.prioritizeWishes ?? true;
  const strictUnavailable = options?.respectUnavailableSlotsStrict ?? true;

  const deptId = semestre.departement_id || section.departement_id;
  const deptParams = getDeptParams(deptId);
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
  for (const w of store.voeux) {
    const arr = wishesByTeacher.get(w.enseignant_id) ?? [];
    arr.push(w);
    wishesByTeacher.set(w.enseignant_id, arr);
  }

  // Track baseline teacher weekly hours across all other active EDTs
  const teacherHours = new Map<string, number>();
  for (const s of externalSeances) {
    const t = (s.type ?? 'CM') as 'CM' | 'TD' | 'TP';
    const h = slotHours(t, deptParams.ponderation_td, deptParams.ponderation_tp);
    teacherHours.set(s.enseignant_id, (teacherHours.get(s.enseignant_id) ?? 0) + h);
  }

  // Cache eligible teachers and rooms per task
  const taskTeacherMap = new Map<string, CandidateTeacherScore[]>();
  const taskRoomMap = new Map<string, Salle[]>();

  for (const task of tasks) {
    taskTeacherMap.set(
      task.key,
      buildTeacherCandidatesForTask(task, ctx, wishesByTeacher, prioritizeWishes)
    );
    taskRoomMap.set(task.key, getEligibleRoomsForTask(task, ctx, deptId));
  }

  // MRV Sort: CM first (section exclusivity), then TP (scarce labs), then TD; tie-break by fewest candidates * rooms
  const typePriority: Record<'CM' | 'TD' | 'TP', number> = { CM: 0, TP: 1, TD: 2 };
  tasks.sort((a, b) => {
    if (typePriority[a.type] !== typePriority[b.type]) {
      return typePriority[a.type] - typePriority[b.type];
    }
    const domainA = (taskTeacherMap.get(a.key)?.length ?? 0) * (taskRoomMap.get(a.key)?.length ?? 0);
    const domainB = (taskTeacherMap.get(b.key)?.length ?? 0) * (taskRoomMap.get(b.key)?.length ?? 0);
    if (domainA !== domainB) return domainA - domainB;
    return a.module.code.localeCompare(b.module.code);
  });

  const daySlotsList = TIME_SLOTS.slice(0, 6); // 08:00..17:30
  const eveningSlotsList = allowEvening ? TIME_SLOTS.slice(6) : [];
  const candidateSlots = [...daySlotsList, ...eveningSlotsList];

  const placedDecisions: PlacementDecision[] = [];
  const placedSeances: Seance[] = [];
  const unplaced: GeneratorUnplacedItem[] = [];

  // Module consistency tracker: prefers reusing same teacher across TD/TP groups of same module
  const moduleTypeAssignedTeachers = new Map<string, Set<string>>();

  const evaluateBestPlacement = (
    task: TeachingTask,
    poolSeances: Seance[],
    currentDecisions: PlacementDecision[],
    allowUnavailableFallback: boolean
  ): PlacementDecision | null => {
    const teachers = taskTeacherMap.get(task.key) ?? [];
    const rooms = taskRoomMap.get(task.key) ?? [];
    if (teachers.length === 0 || rooms.length === 0) return null;

    // Precompute module CM days and target's day load from currentDecisions
    const targetDayCount = new Map<string, number>();
    const moduleDayCount = new Map<string, number>();
    let cmMinDayOrder = 99;

    for (const d of currentDecisions) {
      if (task.type === 'CM' || !task.groupe || !d.task.groupe || d.task.groupe.id === task.groupe.id) {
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
      const refLoad = deptParams.charges_reference[rank] ?? 9;
      const curLoad = teacherHours.get(tCand.teacher.id) ?? 0;
      const addedH = slotHours(task.type, deptParams.ponderation_td, deptParams.ponderation_tp);

      let loadScore = 0;
      if (curLoad + addedH <= refLoad + 0.01) loadScore = 35;
      else if (curLoad + addedH <= refLoad + 3) loadScore = -35;
      else loadScore = -110;

      const consistentBonus = moduleTypeAssignedTeachers
        .get(`${task.module.id}|${task.type}`)
        ?.has(tCand.teacher.id)
        ? 18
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

          // Find first valid non-conflicting room (rooms already ordered smallest capacity first)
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
            consistentBonus +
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
              preferredSlotHit: isPreferred,
            };
          }
        }
      }
    }

    return best;
  };

  // Pass 1: Assign with strict unavailable-slot avoidance & MRV ordering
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
      const h = slotHours(task.type, deptParams.ponderation_td, deptParams.ponderation_tp);
      teacherHours.set(
        decision.teacher.id,
        (teacherHours.get(decision.teacher.id) ?? 0) + h
      );
      const mtKey = `${task.module.id}|${task.type}`;
      if (!moduleTypeAssignedTeachers.has(mtKey)) {
        moduleTypeAssignedTeachers.set(mtKey, new Set());
      }
      moduleTypeAssignedTeachers.get(mtKey)!.add(decision.teacher.id);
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
      // Try displacing one earlier draft session to free its slot/room/teacher for `task`
      for (let i = 0; i < placedDecisions.length; i += 1) {
        const blocker = placedDecisions[i];
        const remainingDecisions = placedDecisions.filter((_, idx) => idx !== i);
        const remainingSeances = placedSeances.filter((_, idx) => idx !== i);

        // Temporarily revert blocker's hours
        const blockerH = slotHours(
          blocker.task.type,
          deptParams.ponderation_td,
          deptParams.ponderation_tp
        );
        teacherHours.set(
          blocker.teacher.id,
          Math.max(0, (teacherHours.get(blocker.teacher.id) ?? 0) - blockerH)
        );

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
          const taskH = slotHours(task.type, deptParams.ponderation_td, deptParams.ponderation_tp);
          teacherHours.set(tryTask.teacher.id, (teacherHours.get(tryTask.teacher.id) ?? 0) + taskH);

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
            const relocH = slotHours(
              relocateBlocker.task.type,
              deptParams.ponderation_td,
              deptParams.ponderation_tp
            );
            teacherHours.set(
              relocateBlocker.teacher.id,
              (teacherHours.get(relocateBlocker.teacher.id) ?? 0) + relocH
            );

            placedDecisions.splice(i, 1, relocateBlocker);
            placedSeances.splice(i, 1, relocatedSeance);
            resolved = tryTask;
            break;
          }

          // Revert tryTask hours before trying next blocker
          teacherHours.set(
            tryTask.teacher.id,
            Math.max(0, (teacherHours.get(tryTask.teacher.id) ?? 0) - taskH)
          );
        }

        // Restore blocker's hours
        teacherHours.set(
          blocker.teacher.id,
          (teacherHours.get(blocker.teacher.id) ?? 0) + blockerH
        );
      }
    }

    if (resolved) {
      placedDecisions.push(resolved);
      placedSeances.push(
        buildGeneratedSeanceRecord(resolved, targetEdt.id, section.id, semestre.date_debut)
      );
      // Note: if resolved came from repair loop, hours for resolved were already added inside loop;
      // only add if came from initial fallback check
      if (deferredTasks.includes(task)) {
        const h = slotHours(task.type, deptParams.ponderation_td, deptParams.ponderation_tp);
        const alreadyCounted =
          placedDecisions.filter((d) => d.teacher.id === resolved!.teacher.id).length;
        // Recompute cleanly at the end in summary anyway, only ensure incremental heuristic stays accurate:
        if (alreadyCounted === 1) {
          teacherHours.set(resolved.teacher.id, (teacherHours.get(resolved.teacher.id) ?? 0) + h);
        }
      }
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

  // Build summaries
  const teacherAgg = new Map<string, GeneratorTeacherSummary>();
  for (const d of placedDecisions) {
    const rank = resolveTeacherRank(d.teacher);
    const refHours = deptParams.charges_reference[rank] ?? 9;
    const h = slotHours(d.task.type, deptParams.ponderation_td, deptParams.ponderation_tp);
    const cur = teacherAgg.get(d.teacher.id) ?? {
      enseignant_id: d.teacher.id,
      nom_complet: d.teacher.nom_complet,
      grade: rank,
      assignedSessions: 0,
      weeklyHours: 0,
      referenceHours: refHours,
      wishesHonored: 0,
    };
    cur.assignedSessions += 1;
    cur.weeklyHours = Number((cur.weeklyHours + h).toFixed(2));
    if (d.wishRank !== null) cur.wishesHonored += 1;
    teacherAgg.set(d.teacher.id, cur);
  }

  const daytimeSet = new Set(daySlotsList.map((s) => normalizeSlotString(s)));
  const daytimeSessionsCount = placedDecisions.filter((d) => daytimeSet.has(d.slot)).length;

  return {
    edt: targetEdt,
    seances: placedSeances,
    stats: {
      totalRequested: tasks.length,
      totalPlaced: placedSeances.length,
      unplacedCount: unplaced.length,
      wishesMatchedCount: placedDecisions.filter((d) => d.wishRank !== null).length,
      rank1Matches: placedDecisions.filter((d) => d.wishRank === 1).length,
      preferredSlotsMatched: placedDecisions.filter((d) => d.preferredSlotHit).length,
      daytimeSessionsCount,
      conflictsCount,
      modulesCovered: new Set(placedDecisions.map((d) => d.task.module.id)).size,
      weeksCount,
    },
    unplaced,
    teacherSummaries: Array.from(teacherAgg.values()).sort(
      (a, b) => b.assignedSessions - a.assignedSessions
    ),
  };
}
