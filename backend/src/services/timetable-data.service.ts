import { supabaseAdmin } from '../../config/supabase.js';
import store, { isSupabaseActive } from '../data/store.js';
import type {
  Departement,
  EmploiDuTemps,
  Groupe,
  Module as CourseModule,
  ModuleEnseignant,
  ModuleGroupe,
  Salle,
  Seance,
  SeanceOccurrence,
  Section,
  Utilisateur,
} from '../types/domain.js';
import type { EngineMaps } from './conflict-engine.service.js';
import { getSeanceEdtId } from './timetable-scope.service.js';

export interface FullTimetableContext {
  departements: Departement[];
  sections: Section[];
  groupes: Groupe[];
  modules: CourseModule[];
  moduleEnseignants: ModuleEnseignant[];
  moduleGroupes: ModuleGroupe[];
  utilisateurs: Utilisateur[];
  salles: Salle[];
  edts: EmploiDuTemps[];
  seances: Seance[];
  maps: EngineMaps;
}

export async function loadTimetableContext(): Promise<FullTimetableContext> {
  let departements = store.departements;
  let sections = store.sections;
  let groupes = store.groupes;
  let modules = store.modules;
  let moduleEnseignants = store.module_enseignants;
  let moduleGroupes = store.module_groupes;
  let utilisateurs = store.utilisateurs;
  let salles = store.salles;
  let edts = store.emplois_du_temps;
  let seances = store.seances;

  if (isSupabaseActive() && supabaseAdmin) {
    const [dRes, secRes, gRes, mRes, meRes, mgRes, uRes, sRes, eRes, seRes] =
      await Promise.all([
        supabaseAdmin.from('departements').select('*'),
        supabaseAdmin.from('sections').select('*'),
        supabaseAdmin.from('groupes').select('*'),
        supabaseAdmin.from('modules').select('*'),
        supabaseAdmin.from('module_enseignants').select('*'),
        supabaseAdmin.from('module_groupes').select('*'),
        supabaseAdmin
          .from('utilisateurs')
          .select('id, email, nom_complet, role, matricule, departement_id, faculte_id, actif'),
        supabaseAdmin.from('salles').select('*'),
        supabaseAdmin.from('emplois_du_temps').select('*').order('created_at', { ascending: false }),
        supabaseAdmin.from('seances').select('*').order('created_at', { ascending: true }),
      ]);

    if (!dRes.error && Array.isArray(dRes.data) && dRes.data.length > 0) {
      departements = dRes.data as Departement[];
    }
    if (!secRes.error && Array.isArray(secRes.data) && secRes.data.length > 0) {
      sections = secRes.data as Section[];
    }
    if (!gRes.error && Array.isArray(gRes.data) && gRes.data.length > 0) {
      const fallbackById = new Map(store.groupes.map((g) => [g.id, g]));
      groupes = (gRes.data as Groupe[]).map((g) => ({
        ...g,
        section_id: g.section_id ?? fallbackById.get(g.id)?.section_id ?? '',
      }));
    }
    if (!mRes.error && Array.isArray(mRes.data) && mRes.data.length > 0) {
      const fallbackById = new Map(store.modules.map((m) => [m.id, m]));
      modules = (mRes.data as CourseModule[]).map((m) => {
        const fb = fallbackById.get(m.id);
        return {
          ...m,
          has_cm: m.has_cm ?? fb?.has_cm ?? true,
          has_td: m.has_td ?? fb?.has_td ?? true,
          has_tp: m.has_tp ?? fb?.has_tp ?? false,
          volume_cm: m.volume_cm ?? fb?.volume_cm ?? 21,
          volume_td: m.volume_td ?? fb?.volume_td ?? 21,
          volume_tp: m.volume_tp ?? fb?.volume_tp ?? 0,
          specialite: m.specialite ?? fb?.specialite,
        };
      });
    }
    if (!meRes.error && Array.isArray(meRes.data) && meRes.data.length > 0) {
      moduleEnseignants = meRes.data as ModuleEnseignant[];
    }
    if (!mgRes.error && Array.isArray(mgRes.data) && mgRes.data.length > 0) {
      moduleGroupes = mgRes.data as ModuleGroupe[];
    }
    if (!uRes.error && Array.isArray(uRes.data) && uRes.data.length > 0) {
      const fallbackById = new Map(store.utilisateurs.map((u) => [u.id, u]));
      utilisateurs = (uRes.data as Utilisateur[]).map((u) => {
        const fb = fallbackById.get(u.id);
        return {
          ...u,
          specialite: u.specialite ?? fb?.specialite,
        };
      });
    }
    if (!sRes.error && Array.isArray(sRes.data) && sRes.data.length > 0) {
      salles = sRes.data as Salle[];
    }
    if (!eRes.error && Array.isArray(eRes.data) && eRes.data.length > 0) {
      const fallbackById = new Map(store.emplois_du_temps.map((e) => [e.id, e]));
      edts = (eRes.data as EmploiDuTemps[]).map((e) => {
        const fb = fallbackById.get(e.id);
        return {
          ...e,
          section_id: e.section_id ?? fb?.section_id,
          periode: e.periode ?? fb?.periode ?? 'AUTOMNE',
          replaces_edt_id: e.replaces_edt_id ?? fb?.replaces_edt_id ?? null,
          date_debut: e.date_debut ?? fb?.date_debut ?? null,
          date_fin: e.date_fin ?? fb?.date_fin ?? null,
        };
      });
    }
    if (!seRes.error && Array.isArray(seRes.data) && seRes.data.length > 0) {
      const fallbackById = new Map(store.seances.map((s) => [s.id, s]));
      seances = (seRes.data as Seance[]).map((s) => {
        const fb = fallbackById.get(s.id);
        return {
          ...s,
          section_id: s.section_id ?? fb?.section_id ?? '',
          groupe_id: s.groupe_id !== undefined ? s.groupe_id : (fb?.groupe_id ?? null),
          archivee: s.archivee ?? fb?.archivee ?? false,
        };
      });
    }
  }

  const maps: EngineMaps = {
    edts: new Map(edts.map((e) => [e.id, e])),
    sections: new Map(sections.map((s) => [s.id, s])),
    groupes: new Map(groupes.map((g) => [g.id, g])),
    modules: new Map(modules.map((m) => [m.id, m])),
    utilisateurs: new Map(utilisateurs.map((u) => [u.id, u])),
    salles: new Map(salles.map((s) => [s.code.toUpperCase(), s])),
  };

  return {
    departements,
    sections,
    groupes,
    modules,
    moduleEnseignants,
    moduleGroupes,
    utilisateurs,
    salles,
    edts,
    seances,
    maps,
  };
}

export function enrichSeanceRecord(seance: Seance, maps: EngineMaps): Record<string, unknown> {
  const edtId = getSeanceEdtId(seance);
  const edt = edtId ? maps.edts.get(edtId) : undefined;
  const sectionId = seance.section_id || edt?.section_id || '';
  const sec = sectionId ? maps.sections.get(sectionId) : undefined;
  const mod = maps.modules.get(seance.module_id);
  const grp = seance.groupe_id ? maps.groupes.get(seance.groupe_id) : undefined;
  const ens = maps.utilisateurs.get(seance.enseignant_id);
  const salle = maps.salles.get(seance.salle_code.toUpperCase());
  const salleStatut = (salle?.statut_r13 ?? salle?.statut ?? 'DISPONIBLE').toUpperCase();
  const roomMaintenanceDisabled =
    salleStatut === 'MAINTENANCE' || salleStatut === 'INDISPONIBLE';

  return {
    ...seance,
    emploi_du_temps_id: edtId,
    section_id: sectionId,
    section_code: sec?.code ?? null,
    section_nom: sec?.nom ?? null,
    module_code: mod?.code ?? null,
    module_nom: mod?.nom ?? mod?.intitule ?? null,
    groupe_code: grp?.code ?? null,
    groupe_nom: grp?.nom ?? null,
    enseignant_nom: ens?.nom_complet ?? null,
    salle_nom: salle?.nom ?? null,
    salle_batiment: salle?.batiment ?? null,
    salle_statut: salleStatut,
    room_maintenance_disabled: roomMaintenanceDisabled,
    r13_verifie: seance.r13_verifie ?? true,
  };
}

export async function loadOccurrencesBySeances(
  seanceIds: string[]
): Promise<SeanceOccurrence[]> {
  if (seanceIds.length === 0) return [];
  const idSet = new Set(seanceIds);

  if (isSupabaseActive() && supabaseAdmin) {
    const { data, error } = await supabaseAdmin
      .from('seance_occurrences')
      .select('*')
      .in('seance_id', seanceIds)
      .order('date_seance', { ascending: true });
    if (!error && Array.isArray(data)) {
      return data as SeanceOccurrence[];
    }
  }

  return store.seance_occurrences
    .filter((o) => idSet.has(o.seance_id))
    .sort((a, b) => a.date_seance.localeCompare(b.date_seance));
}
