import { supabaseAdmin } from '../../config/supabase.js';
import store, { ROLES, isSupabaseActive } from '../data/store.js';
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
  return edt.est_verrouille === true || edt.statut === 'PUBLIE';
}

export function isSeancePublished(seance: Seance): boolean {
  return (seance.statut === 'PUBLIEE' || seance.statut === 'RATTRAPAGE') && !seance.archivee;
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
  const deptMap = new Map(departements.map((d) => [d.id, d]));

  switch (user.role) {
    case ROLES.A1_ETUDIANT: {
      const userSectionIds = getUserSectionIdsSync(user, groupes);
      return edts.filter((edt) => {
        if (!isEdtPublished(edt)) return false;
        if (edt.section_id && userSectionIds.size > 0) {
          return userSectionIds.has(edt.section_id);
        }
        return !user.departement_id || edt.departement_id === user.departement_id;
      });
    }
    case ROLES.A2_ENSEIGNANT:
      return edts.filter((edt) => isEdtPublished(edt));
    case ROLES.A3_ATS:
      return edts.filter((edt) => isEdtPublished(edt));
    case ROLES.N1_CHEF_DEPT:
      return edts.filter(
        (edt) =>
          edt.statut !== 'ARCHIVE' &&
          (!user.departement_id || edt.departement_id === user.departement_id)
      );
    case ROLES.N2_DOYEN:
      return edts.filter((edt) => {
        if (edt.statut === 'ARCHIVE') return false;
        if (!user.faculte_id) return true;
        const dept = edt.departement_id ? deptMap.get(edt.departement_id) : undefined;
        return dept ? dept.faculte_id === user.faculte_id : false;
      });
    case ROLES.N3_RECTORAT:
      return edts.filter((edt) => edt.statut !== 'ARCHIVE');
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

  return seances.filter((s) => {
    if (s.archivee) return false;
    const edtId = getSeanceEdtId(s);
    if (edtId && !visibleEdtIds.has(edtId)) {
      // Teacher A2 might teach across published EDTs even outside own department
      if (user.role !== ROLES.A2_ENSEIGNANT) {
        return false;
      }
      const edt = edtMap.get(edtId);
      if (!edt || !isEdtPublished(edt)) return false;
    }

    switch (user.role) {
      case ROLES.A1_ETUDIANT: {
        if (!isSeancePublished(s)) return false;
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
  if (user.role !== ROLES.N2_DOYEN) {
    return { ok: false, status: 403, error: 'Accès refusé : rôle Doyen (N2) requis' };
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
  groupes: Groupe[]
): boolean {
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
  let inscriptions = inscriptionsList ?? store.etudiant_groupes;

  if (isSupabaseActive() && supabaseAdmin) {
    try {
      if (!groupesList) {
        const { data } = await supabaseAdmin.from('groupes').select('*');
        if (Array.isArray(data) && data.length > 0) groupes = data as Groupe[];
      }
      if (!inscriptionsList) {
        const { data } = await supabaseAdmin.from('inscriptions_etudiants').select('*');
        if (Array.isArray(data) && data.length > 0) inscriptions = data as InscriptionEtudiant[];
      }
    } catch {
      // fall back to store arrays
    }
  }

  const targetGroupIds = seance.groupe_id
    ? new Set([seance.groupe_id])
    : new Set(groupes.filter((g) => g.section_id === seance.section_id).map((g) => g.id));

  return Array.from(
    new Set(
      inscriptions
        .filter((i) => targetGroupIds.has(i.groupe_id))
        .map((i) => i.etudiant_id)
    )
  );
}
