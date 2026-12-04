import {
  isWorkingDay,
  normalizeDay,
  slotsOverlap,
} from '../config/timetable.constants.js';
import type {
  EmploiDuTemps,
  Groupe,
  Module as CourseModule,
  ModuleEnseignant,
  Salle,
  Seance,
  Section,
  Utilisateur,
} from '../types/domain.js';
import { getSeanceEdtId } from './timetable-scope.service.js';

export type ConflictResource = 'SALLE' | 'ENSEIGNANT' | 'GROUPE' | 'SECTION' | 'EDT';

export type ConflictReasonCode =
  | 'ROOM_BUSY'
  | 'TEACHER_BUSY'
  | 'SECTION_CM_HAS_GROUPS'
  | 'SECTION_CM_BLOCKS_GROUP'
  | 'GROUP_BUSY';

export interface DetailedConflict {
  resource: ConflictResource;
  reasonCode?: ConflictReasonCode;
  message: string;
  conflictingSeanceId?: string;
  conflictingLabel?: string;
  roomCode?: string;
  teacherName?: string;
  groupCode?: string;
}

export interface ConflictCandidate {
  emploi_du_temps_id: string;
  section_id: string;
  module_id: string;
  type: 'CM' | 'TD' | 'TP';
  groupe_id: string | null;
  enseignant_id: string;
  salle_code: string;
  jour_semaine: string;
  creneau_horaire: string;
}

export interface EngineMaps {
  edts: Map<string, EmploiDuTemps>;
  sections: Map<string, Section>;
  groupes: Map<string, Groupe>;
  modules: Map<string, CourseModule>;
  utilisateurs: Map<string, Utilisateur>;
  salles: Map<string, Salle>;
}

function sameAcademicPeriod(
  edtA: EmploiDuTemps | undefined,
  edtB: EmploiDuTemps | undefined
): boolean {
  if (!edtA || !edtB) return true;
  // Seances inside the exact same EDT must ALWAYS be checked against each other.
  if (edtA.id === edtB.id) return true;
  if (edtA.statut === 'ARCHIVE' || edtB.statut === 'ARCHIVE') return false;
  // A draft revision replaces its target published EDT, so they do not conflict with each other.
  if (edtA.replaces_edt_id && edtA.replaces_edt_id === edtB.id) return false;
  if (edtB.replaces_edt_id && edtB.replaces_edt_id === edtA.id) return false;
  const yearA = edtA.annee_universitaire ?? '2026-2027';
  const yearB = edtB.annee_universitaire ?? '2026-2027';
  const perA = (edtA.periode ?? 'AUTOMNE').toUpperCase();
  const perB = (edtB.periode ?? 'AUTOMNE').toUpperCase();
  return yearA === yearB && perA === perB;
}

function formatSeanceShortLabel(seance: Seance, maps: EngineMaps): string {
  const mod = maps.modules.get(seance.module_id);
  const modCode = mod?.code ?? 'MOD';
  const grp = seance.groupe_id ? maps.groupes.get(seance.groupe_id)?.code : null;
  const sec = maps.sections.get(seance.section_id)?.code;
  const target = grp ?? sec ?? '';
  return `${seance.type ?? 'CM'} ${modCode}${target ? ` (${target})` : ''} · ${seance.creneau_horaire ?? ''}`;
}

/**
 * Detects ALL scheduling conflicts across active seances in the same academic period:
 * - Time interval overlap in minutes (not string-only)
 * - Global SALLE conflict
 * - Global ENSEIGNANT conflict
 * - Section-wide CM exclusivity vs parallel TD/TP across different groups
 */
export function detectConflicts(
  seances: Seance[],
  candidate: ConflictCandidate,
  maps: EngineMaps,
  excludeId?: string | string[]
): DetailedConflict[] {
  const targetDay = normalizeDay(candidate.jour_semaine);
  const targetRoom = candidate.salle_code.trim().toUpperCase();
  const candidateEdt = maps.edts.get(candidate.emploi_du_temps_id);
  const excludedIds = new Set(
    Array.isArray(excludeId) ? excludeId : excludeId ? [excludeId] : []
  );

  const conflicts: DetailedConflict[] = [];
  const seen = new Set<string>();

  const pushUnique = (conflict: DetailedConflict) => {
    const key = `${conflict.resource}:${conflict.conflictingSeanceId ?? conflict.message}`;
    if (!seen.has(key)) {
      seen.add(key);
      conflicts.push(conflict);
    }
  };

  for (const existing of seances) {
    if (existing.statut === 'ANNULEE' || existing.archivee) continue;
    if (excludedIds.has(existing.id)) continue;

    const existingEdtId = getSeanceEdtId(existing);
    const existingEdt = existingEdtId ? maps.edts.get(existingEdtId) : undefined;
    if (!sameAcademicPeriod(candidateEdt, existingEdt)) continue;

    const existingDay = normalizeDay(existing.jour_semaine ?? '');
    if (existingDay !== targetDay) continue;

    if (!slotsOverlap(candidate.creneau_horaire, existing.creneau_horaire ?? '')) {
      continue;
    }

    const label = formatSeanceShortLabel(existing, maps);

    // 1. Global Room Conflict
    if (existing.salle_code.trim().toUpperCase() === targetRoom) {
      pushUnique({
        resource: 'SALLE',
        reasonCode: 'ROOM_BUSY',
        roomCode: candidate.salle_code,
        message: `Conflit salle : ${candidate.salle_code} est déjà occupée par ${label}.`,
        conflictingSeanceId: existing.id,
        conflictingLabel: label,
      });
    }

    // 2. Global Teacher Conflict
    if (existing.enseignant_id === candidate.enseignant_id) {
      const teacherName =
        maps.utilisateurs.get(candidate.enseignant_id)?.nom_complet ?? candidate.enseignant_id;
      pushUnique({
        resource: 'ENSEIGNANT',
        reasonCode: 'TEACHER_BUSY',
        teacherName,
        message: `Conflit enseignant : ${teacherName} assure déjà ${label}.`,
        conflictingSeanceId: existing.id,
        conflictingLabel: label,
      });
    }

    // 3. Section CM Exclusivity & Group TD/TP Conflict
    const existingSectionId = existing.section_id || existingEdt?.section_id || '';
    const sameSection =
      Boolean(candidate.section_id) && existingSectionId === candidate.section_id;

    if (candidate.type === 'CM') {
      if (sameSection) {
        pushUnique({
          resource: 'SECTION',
          reasonCode: 'SECTION_CM_HAS_GROUPS',
          message: `Conflit section : le CM est exclusif à toute la section — ${label} occupe déjà ce créneau.`,
          conflictingSeanceId: existing.id,
          conflictingLabel: label,
        });
      }
    } else {
      // Candidate is TD or TP
      if (sameSection && (existing.type === 'CM' || !existing.groupe_id)) {
        pushUnique({
          resource: 'SECTION',
          reasonCode: 'SECTION_CM_BLOCKS_GROUP',
          message: `Conflit section : un CM de la section (${label}) bloque les TD/TP sur ce créneau.`,
          conflictingSeanceId: existing.id,
          conflictingLabel: label,
        });
      } else if (
        candidate.groupe_id &&
        existing.groupe_id &&
        existing.groupe_id === candidate.groupe_id
      ) {
        const grpCode = maps.groupes.get(candidate.groupe_id)?.code ?? candidate.groupe_id;
        pushUnique({
          resource: 'GROUPE',
          reasonCode: 'GROUP_BUSY',
          groupCode: grpCode,
          message: `Conflit groupe : ${grpCode} a déjà ${label}.`,
          conflictingSeanceId: existing.id,
          conflictingLabel: label,
        });
      }
    }
  }

  return conflicts;
}

export function isRoomCompatibleWithSeanceType(
  seanceType: 'CM' | 'TD' | 'TP',
  roomType: string
): { ok: boolean; reason: string | null } {
  const norm = (roomType ?? '').trim().toUpperCase();
  if (seanceType === 'CM' && norm !== 'AMPHI') {
    return {
      ok: false,
      reason: `Une séance CM doit se dérouler dans un amphithéâtre (AMPHI), pas dans une salle ${norm || 'TD/TP'}.`,
    };
  }
  return { ok: true, reason: null };
}

function normalizeSpecialty(value?: string | null): string {
  return (value ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function isTeacherCompatibleWithModule(
  teacher: Utilisateur,
  mod: CourseModule
): { ok: boolean; reason: string | null } {
  if (teacher.departement_id && mod.departement_id && teacher.departement_id !== mod.departement_id) {
    return {
      ok: false,
      reason: `${teacher.nom_complet} appartient à un autre département que le module ${mod.code}.`,
    };
  }
  const tSpec = normalizeSpecialty(teacher.specialite);
  const mSpec = normalizeSpecialty(mod.specialite);
  if (tSpec && mSpec && tSpec !== mSpec) {
    return {
      ok: false,
      reason: `${teacher.nom_complet} (${teacher.specialite}) ne peut pas enseigner le module ${mod.code} (${mod.specialite}).`,
    };
  }
  return { ok: true, reason: null };
}

export function getRequiredCapacity(
  type: 'CM' | 'TD' | 'TP',
  sectionId: string,
  groupeId: string | null,
  groupes: Groupe[]
): number {
  if (type === 'CM') {
    const sectionGroups = groupes.filter((g) => g.section_id === sectionId);
    const total = sectionGroups.reduce((sum, g) => sum + (g.effectif_max || 30), 0);
    return total > 0 ? total : 60;
  }
  if (groupeId) {
    const grp = groupes.find((g) => g.id === groupeId);
    return grp?.effectif_max ?? 30;
  }
  return 30;
}

export interface SlotAvailabilityResult {
  validDay: boolean;
  cmAllowed: boolean;
  cmBlockedReason: string | null;
  tdTpAllowed: boolean;
  tdTpBlockedReason: string | null;
  groups: Array<{
    id: string;
    code: string;
    nom: string;
    effectif_max: number;
    busy: boolean;
    busyReason: string | null;
  }>;
  teachers: Array<{
    id: string;
    nom_complet: string;
    departement_id: string | null;
    busy: boolean;
    busyReason: string | null;
  }>;
  rooms: Array<{
    code: string;
    nom: string;
    batiment: string | null;
    capacite: number;
    type: string;
    statut_r13: string;
    busy: boolean;
    maintenance: boolean;
    capacityOk: boolean;
    disabled: boolean;
    disabledReason: string | null;
  }>;
}

export function computeSlotAvailability(params: {
  edt: EmploiDuTemps;
  jourSemaine: string;
  creneauHoraire: string;
  type?: 'CM' | 'TD' | 'TP';
  moduleId?: string;
  groupeId?: string | null;
  excludeSeanceId?: string;
  seances: Seance[];
  groupesList: Groupe[];
  utilisateursList: Utilisateur[];
  sallesList: Salle[];
  moduleEnseignantsList: ModuleEnseignant[];
  maps: EngineMaps;
}): SlotAvailabilityResult {
  const {
    edt,
    jourSemaine,
    creneauHoraire,
    type,
    moduleId,
    groupeId,
    excludeSeanceId,
    seances,
    groupesList,
    utilisateursList,
    sallesList,
    moduleEnseignantsList,
    maps,
  } = params;

  const targetDay = normalizeDay(jourSemaine);
  const validDay = isWorkingDay(targetDay);
  const sectionId = edt.section_id ?? '';

  const overlappingSeances = validDay
    ? seances.filter((s) => {
        if (s.statut === 'ANNULEE' || s.archivee) return false;
        if (excludeSeanceId && s.id === excludeSeanceId) return false;
        const sEdtId = getSeanceEdtId(s);
        const sEdt = sEdtId ? maps.edts.get(sEdtId) : undefined;
        if (!sameAcademicPeriod(edt, sEdt)) return false;
        if (normalizeDay(s.jour_semaine ?? '') !== targetDay) return false;
        return slotsOverlap(creneauHoraire, s.creneau_horaire ?? '');
      })
    : [];

  // Section-level checks
  const sectionSeances = overlappingSeances.filter((s) => {
    const sEdtId = getSeanceEdtId(s);
    const sSec = s.section_id || (sEdtId ? maps.edts.get(sEdtId)?.section_id : '') || '';
    return sectionId && sSec === sectionId;
  });
  const sectionCmSeance = sectionSeances.find((s) => s.type === 'CM' || !s.groupe_id);

  const cmAllowed = validDay && sectionSeances.length === 0;
  const cmBlockedReason = !validDay
    ? 'Vendredi est un jour férié'
    : sectionSeances.length > 0
      ? `Créneau occupé dans la section (${formatSeanceShortLabel(sectionSeances[0], maps)})`
      : null;

  const tdTpAllowed = validDay && !sectionCmSeance;
  const tdTpBlockedReason = !validDay
    ? 'Vendredi est un jour férié'
    : sectionCmSeance
      ? `CM de section programmé (${formatSeanceShortLabel(sectionCmSeance, maps)})`
      : null;

  // Section groups availability
  const sectionGroups = groupesList.filter(
    (g) => (sectionId ? g.section_id === sectionId : g.departement_id === edt.departement_id)
  );
  const groups = sectionGroups.map((g) => {
    const busySeance =
      sectionCmSeance ??
      overlappingSeances.find((s) => s.groupe_id && s.groupe_id === g.id);
    return {
      id: g.id,
      code: g.code,
      nom: g.nom,
      effectif_max: g.effectif_max,
      busy: Boolean(busySeance),
      busyReason: busySeance ? formatSeanceShortLabel(busySeance, maps) : null,
    };
  });

  // Teachers qualified for moduleId (specialty + department + module_enseignants)
  const targetModule = moduleId ? maps.modules.get(moduleId) : undefined;
  const qualifiedSet = moduleId
    ? new Set(
        moduleEnseignantsList
          .filter((me) => me.module_id === moduleId)
          .map((me) => me.enseignant_id)
      )
    : null;

  const candidateTeachers = utilisateursList.filter((u) => {
    if (u.role !== 'A2_ENSEIGNANT') return false;
    if (qualifiedSet && !qualifiedSet.has(u.id)) return false;
    if (targetModule && !isTeacherCompatibleWithModule(u, targetModule).ok) return false;
    if (!qualifiedSet && edt.departement_id && u.departement_id !== edt.departement_id) return false;
    return true;
  });

  const teachers = candidateTeachers.map((t) => {
    const busySeance = overlappingSeances.find((s) => s.enseignant_id === t.id);
    return {
      id: t.id,
      nom_complet: t.nom_complet,
      departement_id: t.departement_id,
      busy: Boolean(busySeance),
      busyReason: busySeance ? formatSeanceShortLabel(busySeance, maps) : null,
    };
  });

  // Rooms availability (busy, maintenance, capacity)
  const requiredCap = type
    ? getRequiredCapacity(type, sectionId, groupeId ?? null, groupesList)
    : 0;

  const rooms = sallesList.map((r) => {
    const statut = (r.statut_r13 ?? r.statut ?? 'DISPONIBLE').toUpperCase();
    const maintenance = statut === 'MAINTENANCE' || statut === 'INDISPONIBLE';
    const busySeance = overlappingSeances.find(
      (s) => s.salle_code.trim().toUpperCase() === r.code.trim().toUpperCase()
    );
    const capacityOk = requiredCap === 0 || r.capacite >= requiredCap;
    const typeCheck = type
      ? isRoomCompatibleWithSeanceType(type, r.type)
      : { ok: true, reason: null };
    const disabled = maintenance || !typeCheck.ok || Boolean(busySeance) || !capacityOk;
    let disabledReason: string | null = null;
    if (maintenance) disabledReason = 'Maintenance (R13)';
    else if (!typeCheck.ok) disabledReason = 'CM réservé aux amphithéâtres (AMPHI)';
    else if (busySeance) disabledReason = formatSeanceShortLabel(busySeance, maps);
    else if (!capacityOk) disabledReason = `Capacité ${r.capacite} < ${requiredCap}`;

    return {
      code: r.code,
      nom: r.nom,
      batiment: r.batiment,
      capacite: r.capacite,
      type: r.type,
      statut_r13: statut,
      busy: Boolean(busySeance),
      maintenance,
      capacityOk,
      disabled,
      disabledReason,
    };
  });

  return {
    validDay,
    cmAllowed,
    cmBlockedReason,
    tdTpAllowed,
    tdTpBlockedReason,
    groups,
    teachers,
    rooms,
  };
}
