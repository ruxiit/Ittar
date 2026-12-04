import { supabaseAdmin } from '../../config/supabase.js';
import store, { isSupabaseActive, loadInscriptionsEtudiantes } from '../data/store.js';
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
  Semestre,
  SemestreModule,
  SemestreSection,
  Utilisateur,
} from '../types/domain.js';
import type { EngineMaps } from './conflict-engine.service.js';
import { CACHE_TTL, cachedQuery } from './data-cache.service.js';
import { getSeanceEdtId } from './timetable-scope.service.js';

export interface FullTimetableContext {
  departements: Departement[];
  semestres: Semestre[];
  semestreModules: SemestreModule[];
  semestreSections: SemestreSection[];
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

export async function loadCachedDepartements(): Promise<Departement[]> {
  if (!isSupabaseActive() || !supabaseAdmin) return store.departements;
  const admin = supabaseAdmin;
  return cachedQuery(
    'table:departements',
    CACHE_TTL.REFERENCE_MS,
    async () => {
      const { data, error } = await admin.from('departements').select('*');
      if (!error && Array.isArray(data) && data.length > 0) {
        return data as Departement[];
      }
      return store.departements;
    },
    { staleMaxMs: CACHE_TTL.REFERENCE_STALE_MS }
  );
}

export async function loadCachedSemestres(): Promise<Semestre[]> {
  if (!isSupabaseActive() || !supabaseAdmin) return store.semestres;
  const admin = supabaseAdmin;
  return cachedQuery(
    'table:semestres',
    CACHE_TTL.DYNAMIC_MS,
    async () => {
      const { data, error } = await admin.from('semestres').select('*').order('created_at', { ascending: false });
      if (!error && Array.isArray(data) && data.length > 0) {
        return data as Semestre[];
      }
      return store.semestres;
    },
    { staleMaxMs: CACHE_TTL.DYNAMIC_STALE_MS }
  );
}

export async function loadCachedSemestreModules(): Promise<SemestreModule[]> {
  if (!isSupabaseActive() || !supabaseAdmin) return store.semestre_modules;
  const admin = supabaseAdmin;
  return cachedQuery(
    'table:semestre_modules',
    CACHE_TTL.DYNAMIC_MS,
    async () => {
      const { data, error } = await admin.from('semestre_modules').select('*');
      if (!error && Array.isArray(data) && data.length > 0) {
        return data as SemestreModule[];
      }
      return store.semestre_modules;
    },
    { staleMaxMs: CACHE_TTL.DYNAMIC_STALE_MS }
  );
}

export async function loadCachedSemestreSections(): Promise<SemestreSection[]> {
  if (!isSupabaseActive() || !supabaseAdmin) return store.semestre_sections;
  const admin = supabaseAdmin;
  return cachedQuery(
    'table:semestre_sections',
    CACHE_TTL.DYNAMIC_MS,
    async () => {
      const { data, error } = await admin.from('semestre_sections').select('*');
      if (!error && Array.isArray(data) && data.length > 0) {
        return data as SemestreSection[];
      }
      return store.semestre_sections;
    },
    { staleMaxMs: CACHE_TTL.DYNAMIC_STALE_MS }
  );
}

export async function loadCachedSections(): Promise<Section[]> {
  if (!isSupabaseActive() || !supabaseAdmin) return store.sections;
  const admin = supabaseAdmin;
  return cachedQuery(
    'table:sections',
    CACHE_TTL.REFERENCE_MS,
    async () => {
      const { data, error } = await admin.from('sections').select('*');
      if (!error && Array.isArray(data) && data.length > 0) {
        return data as Section[];
      }
      return store.sections;
    },
    { staleMaxMs: CACHE_TTL.REFERENCE_STALE_MS }
  );
}

export async function loadCachedGroupes(): Promise<Groupe[]> {
  if (!isSupabaseActive() || !supabaseAdmin) return store.groupes;
  const admin = supabaseAdmin;
  return cachedQuery(
    'table:groupes',
    CACHE_TTL.REFERENCE_MS,
    async () => {
      const { data, error } = await admin.from('groupes').select('*');
      if (!error && Array.isArray(data) && data.length > 0) {
        const fallbackById = new Map(store.groupes.map((g) => [g.id, g]));
        return (data as Groupe[]).map((g) => ({
          ...g,
          section_id: g.section_id ?? fallbackById.get(g.id)?.section_id ?? '',
        }));
      }
      return store.groupes;
    },
    { staleMaxMs: CACHE_TTL.REFERENCE_STALE_MS }
  );
}

export async function loadCachedModules(): Promise<CourseModule[]> {
  if (!isSupabaseActive() || !supabaseAdmin) return store.modules;
  const admin = supabaseAdmin;
  return cachedQuery(
    'table:modules',
    CACHE_TTL.REFERENCE_MS,
    async () => {
      const { data, error } = await admin.from('modules').select('*');
      if (!error && Array.isArray(data) && data.length > 0) {
        const fallbackById = new Map(store.modules.map((m) => [m.id, m]));
        return (data as CourseModule[]).map((m) => {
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
      return store.modules;
    },
    { staleMaxMs: CACHE_TTL.REFERENCE_STALE_MS }
  );
}

export async function loadCachedModuleEnseignants(): Promise<ModuleEnseignant[]> {
  if (!isSupabaseActive() || !supabaseAdmin) return store.module_enseignants;
  const admin = supabaseAdmin;
  return cachedQuery(
    'table:module_enseignants',
    CACHE_TTL.REFERENCE_MS,
    async () => {
      const { data, error } = await admin.from('module_enseignants').select('*');
      if (!error && Array.isArray(data) && data.length > 0) {
        return data as ModuleEnseignant[];
      }
      return store.module_enseignants;
    },
    { staleMaxMs: CACHE_TTL.REFERENCE_STALE_MS }
  );
}

export async function loadCachedModuleGroupes(): Promise<ModuleGroupe[]> {
  if (!isSupabaseActive() || !supabaseAdmin) return store.module_groupes;
  const admin = supabaseAdmin;
  return cachedQuery(
    'table:module_groupes',
    CACHE_TTL.REFERENCE_MS,
    async () => {
      const { data, error } = await admin.from('module_groupes').select('*');
      if (!error && Array.isArray(data) && data.length > 0) {
        return data as ModuleGroupe[];
      }
      return store.module_groupes;
    },
    { staleMaxMs: CACHE_TTL.REFERENCE_STALE_MS }
  );
}

export async function loadCachedUtilisateurs(): Promise<Utilisateur[]> {
  if (!isSupabaseActive() || !supabaseAdmin) return store.utilisateurs;
  const admin = supabaseAdmin;
  return cachedQuery(
    'table:utilisateurs',
    CACHE_TTL.REFERENCE_MS,
    async () => {
      const { data, error } = await admin
        .from('utilisateurs')
        .select('id, email, nom_complet, role, matricule, departement_id, departement_secondaire_id, faculte_id, specialite, grade, statut_enseignant, peut_assurer_cm_exception, actif');
      if (!error && Array.isArray(data) && data.length > 0) {
        const fallbackById = new Map(store.utilisateurs.map((u) => [u.id, u]));
        return (data as Utilisateur[]).map((u) => {
          const fb = fallbackById.get(u.id);
          return {
            ...u,
            specialite: u.specialite ?? fb?.specialite,
            grade: u.grade ?? fb?.grade,
            statut_enseignant: u.statut_enseignant ?? fb?.statut_enseignant,
            peut_assurer_cm_exception: u.peut_assurer_cm_exception ?? fb?.peut_assurer_cm_exception,
            departement_secondaire_id: u.departement_secondaire_id ?? fb?.departement_secondaire_id,
          };
        });
      }
      return store.utilisateurs;
    },
    { staleMaxMs: CACHE_TTL.REFERENCE_STALE_MS }
  );
}

export async function loadCachedSalles(): Promise<Salle[]> {
  if (!isSupabaseActive() || !supabaseAdmin) return store.salles;
  const admin = supabaseAdmin;
  return cachedQuery(
    'table:salles',
    CACHE_TTL.DYNAMIC_MS,
    async () => {
      const { data, error } = await admin.from('salles').select('*').order('code', { ascending: true });
      if (!error && Array.isArray(data) && data.length > 0) {
        return data as Salle[];
      }
      return store.salles;
    },
    { staleMaxMs: CACHE_TTL.DYNAMIC_STALE_MS }
  );
}

export async function loadCachedEdts(): Promise<EmploiDuTemps[]> {
  if (!isSupabaseActive() || !supabaseAdmin) return store.emplois_du_temps;
  const admin = supabaseAdmin;
  return cachedQuery(
    'table:emplois_du_temps',
    CACHE_TTL.DYNAMIC_MS,
    async () => {
      const { data, error } = await admin
        .from('emplois_du_temps')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && Array.isArray(data) && data.length > 0) {
        const fallbackById = new Map(store.emplois_du_temps.map((e) => [e.id, e]));
        return (data as EmploiDuTemps[]).map((e) => {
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
      return store.emplois_du_temps;
    },
    { staleMaxMs: CACHE_TTL.DYNAMIC_STALE_MS }
  );
}

export async function loadCachedSeances(): Promise<Seance[]> {
  if (!isSupabaseActive() || !supabaseAdmin) return store.seances;
  const admin = supabaseAdmin;
  return cachedQuery(
    'table:seances',
    CACHE_TTL.DYNAMIC_MS,
    async () => {
      const { data, error } = await admin
        .from('seances')
        .select('*')
        .order('created_at', { ascending: true });
      if (!error && Array.isArray(data) && data.length > 0) {
        const fallbackById = new Map(store.seances.map((s) => [s.id, s]));
        return (data as Seance[]).map((s) => {
          const fb = fallbackById.get(s.id);
          return {
            ...s,
            section_id: s.section_id ?? fb?.section_id ?? '',
            groupe_id: s.groupe_id !== undefined ? s.groupe_id : (fb?.groupe_id ?? null),
            archivee: Boolean(s.archivee ?? fb?.archivee ?? false),
          };
        });
      }
      return store.seances;
    },
    { staleMaxMs: CACHE_TTL.DYNAMIC_STALE_MS }
  );
}

export async function loadCachedOccurrences(): Promise<SeanceOccurrence[]> {
  if (!isSupabaseActive() || !supabaseAdmin) return store.seance_occurrences;
  const admin = supabaseAdmin;
  return cachedQuery(
    'table:seance_occurrences',
    CACHE_TTL.DYNAMIC_MS,
    async () => {
      const { data, error } = await admin
        .from('seance_occurrences')
        .select('*')
        .order('date_seance', { ascending: true });
      if (!error && Array.isArray(data)) {
        return data as SeanceOccurrence[];
      }
      return store.seance_occurrences;
    },
    { staleMaxMs: CACHE_TTL.DYNAMIC_STALE_MS }
  );
}

export async function loadTimetableContext(): Promise<FullTimetableContext> {
  const [
    departements,
    semestres,
    semestreModules,
    semestreSections,
    sections,
    groupes,
    modules,
    moduleEnseignants,
    moduleGroupes,
    utilisateurs,
    salles,
    edts,
    seances,
  ] = await Promise.all([
    loadCachedDepartements(),
    loadCachedSemestres(),
    loadCachedSemestreModules(),
    loadCachedSemestreSections(),
    loadCachedSections(),
    loadCachedGroupes(),
    loadCachedModules(),
    loadCachedModuleEnseignants(),
    loadCachedModuleGroupes(),
    loadCachedUtilisateurs(),
    loadCachedSalles(),
    loadCachedEdts(),
    loadCachedSeances(),
  ]);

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
    semestres,
    semestreModules,
    semestreSections,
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
    room_maintenance_disabled: salleStatut === 'MAINTENANCE' || salleStatut === 'INDISPONIBLE',
    archivee: Boolean(seance.archivee),
    r13_verifie: seance.r13_verifie ?? true,
  };
}

export async function loadOccurrencesBySeances(
  seanceIds: string[]
): Promise<SeanceOccurrence[]> {
  if (seanceIds.length === 0) return [];
  const idSet = new Set(seanceIds);
  const allOccurrences = await loadCachedOccurrences();
  return allOccurrences
    .filter((o) => idSet.has(o.seance_id))
    .sort((a, b) => a.date_seance.localeCompare(b.date_seance));
}

let timetableWriteQueue: Promise<unknown> = Promise.resolve();

/**
 * Serializes timetable/seance mutations in-process so two simultaneous HTTP requests
 * cannot race past conflict checks into the same room, teacher, or group slot.
 */
export function withTimetableWriteLock<T>(task: () => Promise<T>): Promise<T> {
  const next = timetableWriteQueue.then(task, task);
  timetableWriteQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

export async function warmUpTimetableCache(): Promise<void> {
  if (process.env.ITTAR_TEST_MODE === '1' || !isSupabaseActive()) return;
  try {
    await Promise.all([
      loadTimetableContext(),
      loadCachedOccurrences(),
      loadInscriptionsEtudiantes(),
    ]);
  } catch (err) {
    console.warn('[Cache] Warmup warning:', err);
  }
}
