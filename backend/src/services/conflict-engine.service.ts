import {
  TIME_SLOTS,
  WORKING_DAYS,
  isWorkingDay,
  normalizeDay,
  slotsOverlap,
} from '../config/timetable.constants.js';
import store from '../data/store.js';
import type {
  EmploiDuTemps,
  GradeEnseignant,
  Groupe,
  Module as CourseModule,
  ModuleEnseignant,
  Salle,
  Seance,
  SeanceOccurrence,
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
  type: 'CM' | 'TD' | 'TP' | 'EMD';
  groupe_id: string | null;
  enseignant_id: string;
  salle_code: string;
  jour_semaine: string;
  creneau_horaire: string;
}

export interface NonBlockingWarning {
  code: 'RG-08-TEACHER-OVERLOAD' | 'RG-08-GROUP-OVERLOAD' | 'RG-08-TEACHER-UNAVAILABLE' | 'RG-21-DEBT-OVERLAP';
  message: string;
  affectedStudents?: Array<{ id: string; nom_complet: string; groupe_dette_code: string }>;
}

export interface ResolutionProposal {
  id: string;
  kind: 'CHANGE_SLOT' | 'CHANGE_ROOM';
  jour_semaine: string;
  creneau_horaire: string;
  salle_code: string;
  label: string;
  preferredByTeacher: boolean;
}

export type TeacherRankKey = GradeEnseignant;

export interface TeacherRankRule {
  code: TeacherRankKey;
  labelFr: string;
  labelAr: string;
  labelEn: string;
  allowedTypes: Array<'CM' | 'TD' | 'TP'>;
  allowCmByException: boolean;
}

export const TEACHER_RANK_RULES: Record<TeacherRankKey, TeacherRankRule> = {
  PR: {
    code: 'PR',
    labelFr: 'Professeur',
    labelAr: 'أستاذ التعليم العالي',
    labelEn: 'Professor',
    allowedTypes: ['CM', 'TD', 'TP'],
    allowCmByException: false,
  },
  MCA: {
    code: 'MCA',
    labelFr: 'Maître de Conférences A',
    labelAr: 'أستاذ محاضر أ',
    labelEn: 'Associate Professor A',
    allowedTypes: ['CM', 'TD', 'TP'],
    allowCmByException: false,
  },
  MCB: {
    code: 'MCB',
    labelFr: 'Maître de Conférences B',
    labelAr: 'أستاذ محاضر ب',
    labelEn: 'Associate Professor B',
    allowedTypes: ['CM', 'TD', 'TP'],
    allowCmByException: false,
  },
  MAA: {
    code: 'MAA',
    labelFr: 'Maître-Assistant A',
    labelAr: 'أستاذ مساعد أ',
    labelEn: 'Assistant Professor A',
    allowedTypes: ['TD', 'TP'],
    allowCmByException: true,
  },
  MAB: {
    code: 'MAB',
    labelFr: 'Maître-Assistant B',
    labelAr: 'أستاذ مساعد ب',
    labelEn: 'Assistant Professor B',
    allowedTypes: ['TD', 'TP'],
    allowCmByException: false,
  },
  VACATAIRE: {
    code: 'VACATAIRE',
    labelFr: 'Enseignant Vacataire',
    labelAr: 'أستاذ متعاقد',
    labelEn: 'Contract Lecturer',
    allowedTypes: ['TD', 'TP'],
    allowCmByException: false,
  },
};

export function resolveTeacherRank(teacher: Utilisateur): TeacherRankKey {
  const raw = (teacher.grade ?? '').trim().toUpperCase();
  if (raw === 'PR' || raw === 'PROFESSEUR') return 'PR';
  if (raw === 'MCA') return 'MCA';
  if (raw === 'MCB') return 'MCB';
  if (raw === 'MAA') return 'MAA';
  if (raw === 'MAB') return 'MAB';
  if (raw === 'VACATAIRE' || teacher.statut_enseignant === 'VACATAIRE') return 'VACATAIRE';
  return 'MCB';
}

export function canTeacherTeachSeanceType(
  teacher: Utilisateur,
  seanceType: 'CM' | 'TD' | 'TP' | 'EMD',
  moduleLink?: ModuleEnseignant | null
): { ok: boolean; reason: string | null; isException?: boolean } {
  if (seanceType === 'EMD') {
    return { ok: true, reason: null };
  }
  const rank = resolveTeacherRank(teacher);
  const rule = TEACHER_RANK_RULES[rank];

  if (seanceType === 'CM') {
    const allowedByRank = rule.allowedTypes.includes('CM');
    const allowedByException =
      rule.allowCmByException && Boolean(teacher.peut_assurer_cm_exception);
    if (!allowedByRank && !allowedByException) {
      return {
        ok: false,
        reason: `${teacher.nom_complet} (${rule.labelFr}) ne peut assurer que des séances TD/TP (CM réservé aux PR/MCA/MCB ou MAA avec dérogation).`,
      };
    }
    if (moduleLink && moduleLink.peut_cm === false) {
      return {
        ok: false,
        reason: `${teacher.nom_complet} n'est pas habilité(e) pour les CM sur ce module.`,
      };
    }
    return { ok: true, reason: null, isException: allowedByException && !allowedByRank };
  }

  if (!rule.allowedTypes.includes(seanceType)) {
    return {
      ok: false,
      reason: `${teacher.nom_complet} (${rule.labelFr}) n'est pas autorisé(e) à assurer des séances ${seanceType}.`,
    };
  }
  if (moduleLink) {
    if (seanceType === 'TD' && moduleLink.peut_td === false) {
      return {
        ok: false,
        reason: `${teacher.nom_complet} n'est pas habilité(e) pour les TD sur ce module.`,
      };
    }
    if (seanceType === 'TP' && moduleLink.peut_tp === false) {
      return {
        ok: false,
        reason: `${teacher.nom_complet} n'est pas habilité(e) pour les TP sur ce module.`,
      };
    }
  }
  return { ok: true, reason: null };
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
    if (existing.est_ponctuelle) continue;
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

    if (candidate.type === 'CM' || candidate.type === 'EMD') {
      if (sameSection) {
        const isEmdConflict = candidate.type === 'EMD' && existing.type === 'EMD';
        pushUnique({
          resource: 'SECTION',
          reasonCode: 'SECTION_CM_HAS_GROUPS',
          message: isEmdConflict
            ? `Conflit EMD (E-09) : deux EMD d'une même section ne peuvent pas être programmés sur le même créneau (${label}).`
            : `Conflit section (RG-06) : le ${candidate.type} est exclusif à toute la section — ${label} occupe déjà ce créneau.`,
          conflictingSeanceId: existing.id,
          conflictingLabel: label,
        });
      }
    } else {
      // Candidate is TD or TP
      if (sameSection && (existing.type === 'CM' || existing.type === 'EMD' || !existing.groupe_id)) {
        pushUnique({
          resource: 'SECTION',
          reasonCode: 'SECTION_CM_BLOCKS_GROUP',
          message: `Conflit section (RG-06) : un ${existing.type ?? 'CM'} de la section (${label}) bloque les TD/TP sur ce créneau.`,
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
          message: `Conflit groupe (RG-06) : ${grpCode} a déjà ${label}.`,
          conflictingSeanceId: existing.id,
          conflictingLabel: label,
        });
      }
    }
  }

  return conflicts;
}

export interface OccurrenceConflictCandidate extends ConflictCandidate {
  date_seance: string;
  excludeOccurrenceId?: string;
  excludeSeanceId?: string;
}

/**
 * Resolves the effective active sessions for a specific calendar date (YYYY-MM-DD),
 * merging seance_occurrences overrides/cancellations/additions with recurring templates.
 */
export function buildEffectiveSeancesForDate(
  seances: Seance[],
  occurrences: SeanceOccurrence[],
  dateSeance: string,
  maps: EngineMaps,
  options?: { excludeOccurrenceId?: string; excludeSeanceId?: string }
): Seance[] {
  const targetDate = dateSeance.slice(0, 10);
  const seanceById = new Map(seances.map((s) => [s.id, s]));
  const handledSeanceIds = new Set<string>();
  const effectiveForDate: Seance[] = [];

  for (const occ of occurrences) {
    if (occ.date_seance.slice(0, 10) !== targetDate) continue;
    handledSeanceIds.add(occ.seance_id);
    if (options?.excludeOccurrenceId && occ.id === options.excludeOccurrenceId) continue;
    if (occ.statut === 'ANNULEE') continue;

    const parent = seanceById.get(occ.seance_id);
    if (parent && parent.archivee) continue;
    if (options?.excludeSeanceId && occ.seance_id === options.excludeSeanceId) continue;

    const edtId = occ.emploi_du_temps_id ?? (parent ? getSeanceEdtId(parent) : undefined) ?? '';
    effectiveForDate.push({
      id: occ.seance_id,
      emploi_id: edtId,
      emploi_du_temps_id: edtId,
      section_id: occ.section_id ?? parent?.section_id ?? '',
      module_id: occ.module_id ?? parent?.module_id ?? '',
      groupe_id: occ.groupe_id !== undefined ? occ.groupe_id : (parent?.groupe_id ?? null),
      enseignant_id: occ.enseignant_id || parent?.enseignant_id || '',
      salle_code: occ.salle_code || parent?.salle_code || '',
      type: ((occ.type ?? parent?.type ?? 'CM') as Seance['type']),
      jour_semaine: occ.jour_semaine,
      creneau_horaire: occ.creneau_horaire,
      heure_debut: occ.heure_debut ?? parent?.heure_debut,
      heure_fin: occ.heure_fin ?? parent?.heure_fin,
      date_seance: targetDate,
      statut: occ.statut === 'RATTRAPAGE' ? 'RATTRAPAGE' : 'PUBLIEE',
      archivee: false,
      est_ponctuelle: false,
    });
  }

  for (const s of seances) {
    if (s.statut === 'ANNULEE' || s.archivee) continue;
    if (handledSeanceIds.has(s.id)) continue;
    if (options?.excludeSeanceId && s.id === options.excludeSeanceId) continue;

    if (s.est_ponctuelle || s.statut === 'RATTRAPAGE') {
      if (s.date_seance && s.date_seance.slice(0, 10) !== targetDate) continue;
      effectiveForDate.push({ ...s, est_ponctuelle: false });
      continue;
    }

    const sEdtId = getSeanceEdtId(s);
    const sEdt = sEdtId ? maps.edts.get(sEdtId) : undefined;
    if (sEdt?.date_debut && targetDate < sEdt.date_debut.slice(0, 10)) continue;
    if (sEdt?.date_fin && targetDate > sEdt.date_fin.slice(0, 10)) continue;

    effectiveForDate.push(s);
  }

  return effectiveForDate;
}

/**
 * Date-aware conflict detection for a specific calendar date (YYYY-MM-DD):
 * - Merges seance_occurrences for `date_seance` (overrides, cancellations, punctual additions, rattrapages)
 * - Falls back to recurring seances whose weekday matches and are not overridden/cancelled on `date_seance`
 */
export function detectOccurrenceConflicts(
  seances: Seance[],
  occurrences: SeanceOccurrence[],
  candidate: OccurrenceConflictCandidate,
  maps: EngineMaps
): DetailedConflict[] {
  const effectiveForDate = buildEffectiveSeancesForDate(
    seances,
    occurrences,
    candidate.date_seance,
    maps,
    {
      excludeOccurrenceId: candidate.excludeOccurrenceId,
      excludeSeanceId: candidate.excludeSeanceId,
    }
  );
  return detectConflicts(effectiveForDate, candidate, maps);
}

export function isRoomCompatibleWithSeanceType(
  seanceType: 'CM' | 'TD' | 'TP' | 'EMD',
  roomType: string
): { ok: boolean; reason: string | null } {
  const norm = (roomType ?? '').trim().toUpperCase();
  if (seanceType === 'CM' && norm !== 'AMPHI') {
    return {
      ok: false,
      reason: `Une séance CM doit se dérouler dans un amphithéâtre (AMPHI), pas dans une salle ${norm || 'TD/TP'} (RG-07).`,
    };
  }
  if (seanceType === 'EMD' && norm !== 'AMPHI' && norm !== 'TD') {
    return {
      ok: false,
      reason: `Un EMD doit se dérouler dans un amphithéâtre ou une salle TD, pas en ${norm}.`,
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
  const matchesDept =
    !teacher.departement_id ||
    !mod.departement_id ||
    teacher.departement_id === mod.departement_id ||
    teacher.departement_secondaire_id === mod.departement_id;

  if (!matchesDept) {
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
  type: 'CM' | 'TD' | 'TP' | 'EMD',
  sectionId: string,
  groupeId: string | null,
  groupes: Groupe[]
): number {
  if (type === 'CM' || type === 'EMD') {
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
    grade: TeacherRankKey;
    grade_label_fr: string;
    grade_label_ar: string;
    statut_enseignant: 'PERMANENT' | 'VACATAIRE';
    peut_assurer_cm_exception: boolean;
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
  type?: 'CM' | 'TD' | 'TP' | 'EMD';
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
  const qualifiedLinks = moduleId
    ? moduleEnseignantsList.filter((me) => me.module_id === moduleId)
    : [];
  const qualifiedMap = moduleId
    ? new Map(qualifiedLinks.map((me) => [me.enseignant_id, me]))
    : null;

  const candidateTeachers = utilisateursList.filter((u) => {
    if (u.role !== 'A2_ENSEIGNANT') return false;
    const modLink = qualifiedMap ? qualifiedMap.get(u.id) : null;
    if (qualifiedMap && !modLink) return false;
    if (targetModule && !isTeacherCompatibleWithModule(u, targetModule).ok) return false;
    if (type && !canTeacherTeachSeanceType(u, type, modLink).ok) return false;
    if (!qualifiedMap && edt.departement_id && u.departement_id !== edt.departement_id && u.departement_secondaire_id !== edt.departement_id) return false;
    return true;
  });

  const teachers = candidateTeachers.map((t) => {
    const busySeance = overlappingSeances.find((s) => s.enseignant_id === t.id);
    const rank = resolveTeacherRank(t);
    const rule = TEACHER_RANK_RULES[rank];
    return {
      id: t.id,
      nom_complet: t.nom_complet,
      departement_id: t.departement_id,
      grade: rank,
      grade_label_fr: rule.labelFr,
      grade_label_ar: rule.labelAr,
      statut_enseignant: t.statut_enseignant ?? (rank === 'VACATAIRE' ? 'VACATAIRE' : 'PERMANENT'),
      peut_assurer_cm_exception: Boolean(t.peut_assurer_cm_exception),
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

/**
 * RG-08 / E-03 / RG-21: Computes non-blocking warnings when placing or updating a seance.
 */
export function computeNonBlockingWarnings(
  seances: Seance[],
  candidate: ConflictCandidate,
  maps: EngineMaps,
  excludeId?: string
): NonBlockingWarning[] {
  const warnings: NonBlockingWarning[] = [];
  const targetDay = normalizeDay(candidate.jour_semaine);
  const active = seances.filter(
    (s) => s.id !== excludeId && s.statut !== 'ANNULEE' && !s.archivee
  );

  // 1. >4 sessions on same day for teacher
  const teacherDayCount = active.filter(
    (s) => s.enseignant_id === candidate.enseignant_id && normalizeDay(s.jour_semaine ?? '') === targetDay
  ).length;
  if (teacherDayCount >= 4) {
    const tName = maps.utilisateurs.get(candidate.enseignant_id)?.nom_complet ?? 'Enseignant';
    warnings.push({
      code: 'RG-08-TEACHER-OVERLOAD',
      message: `Avertissement RG-08 : ${tName} dépasse 4 séances le ${targetDay} (${teacherDayCount + 1} séances).`,
    });
  }

  // 2. >5 sessions on same day for group
  if (candidate.groupe_id) {
    const groupDayCount = active.filter(
      (s) =>
        normalizeDay(s.jour_semaine ?? '') === targetDay &&
        (s.groupe_id === candidate.groupe_id || (s.type === 'CM' && s.section_id === candidate.section_id))
    ).length;
    if (groupDayCount >= 5) {
      const grpCode = maps.groupes.get(candidate.groupe_id)?.code ?? 'Groupe';
      warnings.push({
        code: 'RG-08-GROUP-OVERLOAD',
        message: `Avertissement RG-08 : le groupe ${grpCode} dépasse 5 séances le ${targetDay}.`,
      });
    }
  }

  // 3. Slot declared unavailable in teacher's M0 wish (V-07 / RG-08)
  const slotKey = `${targetDay} ${candidate.creneau_horaire}`;
  const teacherWish = store.voeux.find((v) => v.enseignant_id === candidate.enseignant_id);
  if (teacherWish) {
    const unavailable = new Set([
      ...teacherWish.creneaux_indisponibles,
      ...teacherWish.choix.flatMap((c) => c.creneaux_indisponibles),
    ]);
    if (unavailable.has(slotKey) || unavailable.has(candidate.creneau_horaire)) {
      const tName = maps.utilisateurs.get(candidate.enseignant_id)?.nom_complet ?? 'Enseignant';
      warnings.push({
        code: 'RG-08-TEACHER-UNAVAILABLE',
        message: `Avertissement RG-08 / V-07 : ${tName} a déclaré le créneau ${slotKey} indisponible dans sa fiche de vœux.`,
      });
    }
  }

  // 4. Indebted student overlap (RG-21)
  const indebtedMatches: Array<{ id: string; nom_complet: string; groupe_dette_code: string }> = [];
  for (const debt of store.inscriptions_dettes) {
    const studentGroups = new Set(
      store.etudiant_groupes.filter((eg) => eg.etudiant_id === debt.etudiant_id).map((eg) => eg.groupe_id)
    );
    const isDebtSession =
      debt.module_id === candidate.module_id &&
      (debt.groupe_dette_id === candidate.groupe_id || (!candidate.groupe_id && maps.groupes.get(debt.groupe_dette_id)?.section_id === candidate.section_id));
    const isOwnGroupSession = Boolean(candidate.groupe_id && studentGroups.has(candidate.groupe_id));

    if (!isDebtSession && !isOwnGroupSession) continue;

    const studentOtherSeances = active.filter((s) => {
      if (normalizeDay(s.jour_semaine ?? '') !== targetDay) return false;
      if (!slotsOverlap(candidate.creneau_horaire, s.creneau_horaire ?? '')) return false;
      if (isDebtSession) {
        return Boolean(s.groupe_id && studentGroups.has(s.groupe_id));
      }
      return (
        s.module_id === debt.module_id &&
        (s.groupe_id === debt.groupe_dette_id ||
          (!s.groupe_id && maps.groupes.get(debt.groupe_dette_id)?.section_id === s.section_id))
      );
    });

    if (studentOtherSeances.length > 0) {
      const stu = maps.utilisateurs.get(debt.etudiant_id);
      const debtGrp = maps.groupes.get(debt.groupe_dette_id);
      indebtedMatches.push({
        id: debt.etudiant_id,
        nom_complet: stu?.nom_complet ?? 'Étudiant endetté',
        groupe_dette_code: debtGrp?.code ?? debt.groupe_dette_id,
      });
    }
  }

  if (indebtedMatches.length > 0) {
    warnings.push({
      code: 'RG-21-DEBT-OVERLAP',
      message: `Avertissement RG-21 : chevauchement détecté pour ${indebtedMatches.length} étudiant(s) endetté(s) (${indebtedMatches.map((x) => x.nom_complet).join(', ')}).`,
      affectedStudents: indebtedMatches,
    });
  }

  return warnings;
}

/**
 * E-04: Proposes at least 3 valid conflict-free resolutions (free rooms on same slot, or free slots for same trio).
 */
export function computeConflictResolutions(
  seances: Seance[],
  candidate: ConflictCandidate,
  maps: EngineMaps,
  excludeId?: string,
  limit = 5
): ResolutionProposal[] {
  const proposals: ResolutionProposal[] = [];
  const candidateEdt = maps.edts.get(candidate.emploi_du_temps_id);
  const deptId = candidateEdt?.departement_id ?? '';
  const allocatedRooms = new Set(
    store.attributions_salles
      .filter((a) => !deptId || a.departement_id === deptId)
      .map((a) => a.salle_code.toUpperCase())
  );

  const allowedRooms = Array.from(maps.salles.values()).filter((r) => {
    const st = (r.statut_r13 ?? r.statut ?? 'DISPONIBLE').toUpperCase();
    if (st === 'MAINTENANCE' || st === 'INDISPONIBLE') return false;
    if (allocatedRooms.size > 0 && !allocatedRooms.has(r.code.toUpperCase())) return false;
    if (!isRoomCompatibleWithSeanceType(candidate.type, r.type).ok) return false;
    const reqCap = getRequiredCapacity(
      candidate.type,
      candidate.section_id,
      candidate.groupe_id,
      Array.from(maps.groupes.values())
    );
    return r.capacite >= reqCap;
  });

  const teacherWish = store.voeux.find((v) => v.enseignant_id === candidate.enseignant_id);
  const preferredSlots = new Set([
    ...(teacherWish?.creneaux_preferes ?? []),
    ...(teacherWish?.choix.flatMap((c) => c.creneaux_preferes) ?? []),
  ]);

  // 1. Try compatible free allocated rooms on the SAME day & slot
  for (const room of allowedRooms) {
    if (proposals.length >= limit) break;
    const testCandidate: ConflictCandidate = { ...candidate, salle_code: room.code };
    const conflicts = detectConflicts(seances, testCandidate, maps, excludeId);
    if (conflicts.length === 0) {
      proposals.push({
        id: `room:${candidate.jour_semaine}:${candidate.creneau_horaire}:${room.code}`,
        kind: 'CHANGE_ROOM',
        jour_semaine: candidate.jour_semaine,
        creneau_horaire: candidate.creneau_horaire,
        salle_code: room.code,
        label: `Changer de salle → ${room.code} (${candidate.jour_semaine} ${candidate.creneau_horaire})`,
        preferredByTeacher: preferredSlots.has(`${candidate.jour_semaine} ${candidate.creneau_horaire}`),
      });
    }
  }

  // 2. Try free slots across working days & day slots for same room (or any compatible room)
  const daySlots = TIME_SLOTS.slice(0, 6);
  const slotPairs: Array<{ day: string; slot: string; preferred: boolean }> = [];
  for (const day of WORKING_DAYS) {
    for (const slot of daySlots) {
      const pref = preferredSlots.has(`${day} ${slot}`) || preferredSlots.has(slot);
      slotPairs.push({ day, slot, preferred: pref });
    }
  }
  slotPairs.sort((a, b) => Number(b.preferred) - Number(a.preferred));

  for (const { day, slot, preferred } of slotPairs) {
    if (proposals.length >= limit) break;
    const currentRoom = maps.salles.get(candidate.salle_code.toUpperCase());
    const roomsToTry =
      currentRoom && allowedRooms.some((r) => r.code === currentRoom.code)
        ? [currentRoom, ...allowedRooms.filter((r) => r.code !== currentRoom.code)]
        : allowedRooms;

    for (const room of roomsToTry) {
      const testCandidate: ConflictCandidate = {
        ...candidate,
        jour_semaine: day,
        creneau_horaire: slot,
        salle_code: room.code,
      };
      const conflicts = detectConflicts(seances, testCandidate, maps, excludeId);
      if (conflicts.length === 0) {
        proposals.push({
          id: `slot:${day}:${slot}:${room.code}`,
          kind: 'CHANGE_SLOT',
          jour_semaine: day,
          creneau_horaire: slot,
          salle_code: room.code,
          label: `${day} ${slot} · ${room.code}${preferred ? ' ★ Préféré' : ''}`,
          preferredByTeacher: preferred,
        });
        break;
      }
    }
  }

  return proposals.slice(0, limit);
}
