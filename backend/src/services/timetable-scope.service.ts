import { parseSlotToMinutes } from '../config/timetable.constants.js';
import store, { ROLES, isSupabaseActive, loadInscriptionsEtudiantes } from '../data/store.js';
import { hasActiveDelegation, hasAnyActiveDelegation } from './delegation.service.js';
import { loadCachedGroupes } from './timetable-data.service.js';
import type {
  AuthUser,
  Departement,
  EmploiDuTemps,
  Groupe,
  InscriptionEtudiant,
  Seance,
} from '../types/domain.js';

export function getSeanceEdtId(seance: Seance): string | undefined {
  return seance.emploi_du_temps_id ?? seance.emploi_id;
}

export function isEdtPublished(edt: EmploiDuTemps): boolean {
  return edt.statut === 'PUBLIE';
}

export function isEdtLocked(edt: EmploiDuTemps): boolean {
  return edt.est_verrouille === true || edt.statut === 'PUBLIE' || edt.statut === 'ARCHIVE';
}

export function isSeancePublished(seance: Seance): boolean {
  if (seance.archivee) return false;
  return seance.statut === 'PUBLIEE' || seance.statut === 'RATTRAPAGE';
}

function doSeancesOverlap(a: Seance, b: Seance): boolean {
  if (a.id === b.id) return false;
  if (!a.jour_semaine || !b.jour_semaine || a.jour_semaine !== b.jour_semaine) return false;
  if (!a.creneau_horaire || !b.creneau_horaire) return false;
  const pA = parseSlotToMinutes(a.creneau_horaire);
  const pB = parseSlotToMinutes(b.creneau_horaire);
  return Boolean(pA && pB && pA.start < pB.end && pB.start < pA.end);
}

export function getUserSectionIdsSync(
  user: AuthUser,
  groupes: Groupe[]
): Set<string> {
  const groupSet = new Set(user.group_ids ?? []);
  const sectionIds = new Set<string>();
  for (const g of groupes) {
    if (groupSet.has(g.id) && g.section_id) {
      sectionIds.add(g.section_id);
    }
  }
  return sectionIds;
}

export function filterVisibleEdts(
  edts: EmploiDuTemps[],
  user: AuthUser,
  departements: Departement[],
  groupes: Groupe[]
): EmploiDuTemps[] {
  const activeEdts = edts.filter((edt) => edt.statut !== 'ARCHIVE');
  const deptMap = new Map(departements.map((d) => [d.id, d]));

  switch (user.role) {
    case ROLES.A1_ETUDIANT: {
      const userSectionIds = getUserSectionIdsSync(user, groupes);
      return activeEdts.filter((edt) => {
        if (!isEdtPublished(edt)) return false;
        if (edt.section_id && userSectionIds.size > 0) {
          return userSectionIds.has(edt.section_id);
        }
        return !user.departement_id || edt.departement_id === user.departement_id;
      });
    }
    case ROLES.A2_ENSEIGNANT:
      return activeEdts.filter((edt) => isEdtPublished(edt));
    case ROLES.A3_ATS:
      return activeEdts.filter((edt) => isEdtPublished(edt));
    case ROLES.N1_CHEF_DEPT:
      return activeEdts.filter(
        (edt) => !user.departement_id || edt.departement_id === user.departement_id
      );
    case ROLES.N2_DOYEN:
      return activeEdts.filter((edt) => {
        if (!user.faculte_id) return true;
        const dept = edt.departement_id ? deptMap.get(edt.departement_id) : undefined;
        return dept ? dept.faculte_id === user.faculte_id : false;
      });
    case ROLES.R2_ADJOINT:
      if (
        !hasAnyActiveDelegation(user.id, [
          'UNLOCK_TIMETABLE',
          'MANAGE_EXAM_SCHEDULES',
          'VIEW_DASHBOARDS_PDF',
          'ALLOCATE_ROOMS',
        ])
      ) {
        return [];
      }
      return activeEdts.filter((edt) => {
        if (!user.faculte_id) return true;
        const dept = edt.departement_id ? deptMap.get(edt.departement_id) : undefined;
        return dept ? dept.faculte_id === user.faculte_id : false;
      });
    case ROLES.N3_RECTORAT:
      return activeEdts;
    default:
      return [];
  }
}

export function filterVisibleSeances(
  seances: Seance[],
  edts: EmploiDuTemps[],
  user: AuthUser,
  groupes: Groupe[],
  departements: Departement[] = store.departements
): Seance[] {
  const edtMap = new Map(edts.map((e) => [e.id, e]));
  const visibleEdtIds = new Set(
    filterVisibleEdts(edts, user, departements, groupes).map((e) => e.id)
  );

  const userGroupSet = new Set(user.group_ids ?? []);
  const userSectionSet = getUserSectionIdsSync(user, groupes);

  const studentDebts =
    user.role === ROLES.A1_ETUDIANT
      ? store.inscriptions_dettes.filter((d) => d.etudiant_id === user.id)
      : [];
  const chosenDebtSeanceIds = new Set(
    studentDebts
      .map((d) => d.seance_choisie_id)
      .filter((id): id is string => Boolean(id))
  );
  const chosenDebtSeances = seances.filter((x) => chosenDebtSeanceIds.has(x.id));

  return seances.filter((s) => {
    if (s.archivee) return false;

    const edtId = getSeanceEdtId(s);
    const edt = edtId ? edtMap.get(edtId) : undefined;
    if (edt && edt.statut === 'ARCHIVE') return false;

    if (edtId && !visibleEdtIds.has(edtId)) {
      // Teacher A2 might teach across published EDTs even outside own department
      // Student A1 may also see a chosen/enrolled debt seance
      const isStudentDebtSeance =
        user.role === ROLES.A1_ETUDIANT &&
        studentDebts.some(
          (d) =>
            d.seance_choisie_id === s.id ||
            (d.module_id === s.module_id && s.groupe_id === d.groupe_dette_id)
        );
      if (user.role !== ROLES.A2_ENSEIGNANT && !isStudentDebtSeance) {
        return false;
      }
      if (!edt || !isEdtPublished(edt)) return false;
    }

    switch (user.role) {
      case ROLES.A1_ETUDIANT: {
        if (!isSeancePublished(s)) return false;
        // E-10 / RG-21: If the student selected a session on an overlapping slot, reflect that choice in EDT
        if (chosenDebtSeanceIds.has(s.id)) return true;
        if (chosenDebtSeances.some((chosen) => doSeancesOverlap(chosen, s))) {
          return false;
        }
        const matchesDebt = studentDebts.some(
          (d) => d.module_id === s.module_id && s.groupe_id === d.groupe_dette_id
        );
        if (matchesDebt) return true;
        if (s.type === 'CM' || !s.groupe_id) {
          return Boolean(s.section_id && userSectionSet.has(s.section_id));
        }
        return userGroupSet.has(s.groupe_id);
      }
      case ROLES.A2_ENSEIGNANT:
        return isSeancePublished(s) && s.enseignant_id === user.id;
      case ROLES.A3_ATS:
        return isSeancePublished(s);
      case ROLES.N1_CHEF_DEPT:
      case ROLES.N2_DOYEN:
      case ROLES.N3_RECTORAT:
        return true;
      case ROLES.R2_ADJOINT:
        return hasAnyActiveDelegation(user.id, [
          'UNLOCK_TIMETABLE',
          'MANAGE_EXAM_SCHEDULES',
          'VIEW_DASHBOARDS_PDF',
          'ALLOCATE_ROOMS',
          'VIEW_ATTENDANCE_PROGRES',
        ]);
      default:
        return false;
    }
  });
}

export function canUserAccessEdt(
  edt: EmploiDuTemps,
  user: AuthUser,
  departements: Departement[],
  groupes: Groupe[]
): boolean {
  return filterVisibleEdts([edt], user, departements, groupes).length > 0;
}

export function assertN1OwnsEdt(
  edt: EmploiDuTemps,
  user: AuthUser
): { ok: true } | { ok: false; status: 403; error: string } {
  if (user.role !== ROLES.N1_CHEF_DEPT) {
    return { ok: false, status: 403, error: 'Accès refusé : rôle N1 requis' };
  }
  if (user.departement_id && edt.departement_id && edt.departement_id !== user.departement_id) {
    return {
      ok: false,
      status: 403,
      error: "Accès refusé : cet emploi du temps appartient à un autre département",
    };
  }
  return { ok: true };
}

export function assertN2OwnsEdt(
  edt: EmploiDuTemps,
  user: AuthUser,
  departements: Departement[]
): { ok: true } | { ok: false; status: 403; error: string } {
  const isDelegatedR2 =
    user.role === ROLES.R2_ADJOINT && hasActiveDelegation(user.id, 'UNLOCK_TIMETABLE');
  if (user.role !== ROLES.N2_DOYEN && !isDelegatedR2) {
    return { ok: false, status: 403, error: 'Accès refusé : rôle Doyen (N2) ou délégation R2 requise' };
  }
  if (user.faculte_id && edt.departement_id) {
    const dept = departements.find((d) => d.id === edt.departement_id);
    if (dept && dept.faculte_id !== user.faculte_id) {
      return {
        ok: false,
        status: 403,
        error: 'Accès refusé : cet emploi du temps appartient à une autre faculté',
      };
    }
  }
  return { ok: true };
}

/**
 * Checks whether a student belongs to a seance:
 * - For TD/TP (groupe_id set): student is enrolled in seance.groupe_id.
 * - For section-wide CM (groupe_id === null): student is enrolled in any group of seance.section_id.
 */
export function isStudentInSeanceSync(
  studentGroupIds: string[],
  seance: Seance,
  groupes: Groupe[],
  studentId?: string
): boolean {
  if (studentId) {
    const debts = store.inscriptions_dettes.filter((d) => d.etudiant_id === studentId);
    for (const d of debts) {
      if (d.seance_choisie_id === seance.id) return true;
      if (d.seance_choisie_id) {
        const chosen = store.seances.find((s) => s.id === d.seance_choisie_id);
        if (chosen && doSeancesOverlap(chosen, seance)) return false;
      }
    }
  }
  const groupSet = new Set(studentGroupIds);
  if (seance.groupe_id) {
    return groupSet.has(seance.groupe_id);
  }
  const sectionGroups = groupes.filter((g) => g.section_id === seance.section_id);
  return sectionGroups.some((g) => groupSet.has(g.id));
}

export async function getSeanceRecipientStudentIds(
  seance: Seance,
  groupesList?: Groupe[],
  inscriptionsList?: InscriptionEtudiant[]
): Promise<string[]> {
  let groupes = groupesList ?? store.groupes;
  let inscriptions: Array<{ etudiant_id: string; groupe_id: string }> =
    inscriptionsList ?? store.etudiant_groupes;

  if (isSupabaseActive()) {
    try {
      if (!groupesList) {
        groupes = await loadCachedGroupes();
      }
      if (!inscriptionsList) {
        inscriptions = await loadInscriptionsEtudiantes();
      }
    } catch {
      // fall back to store arrays
    }
  }

  const targetGroupIds = seance.groupe_id
    ? new Set([seance.groupe_id])
    : new Set(groupes.filter((g) => g.section_id === seance.section_id).map((g) => g.id));

  const recipientSet = new Set(
    inscriptions
      .filter((i) => targetGroupIds.has(i.groupe_id))
      .map((i) => i.etudiant_id)
  );

  // Reflect indebted students' chosen overlapping session (E-10 / RG-21) in attendance & notifications
  for (const debt of store.inscriptions_dettes) {
    if (!debt.seance_choisie_id) continue;
    if (debt.seance_choisie_id === seance.id) {
      recipientSet.add(debt.etudiant_id);
    } else {
      const chosen = store.seances.find((s) => s.id === debt.seance_choisie_id);
      if (chosen && doSeancesOverlap(chosen, seance)) {
        recipientSet.delete(debt.etudiant_id);
      }
    }
  }

  return Array.from(recipientSet);
}
