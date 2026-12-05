import { isSupabaseConfigured, supabaseAdmin } from '../../config/supabase.js';
import { CACHE_TTL, cachedQuery } from '../services/data-cache.service.js';
import type {
  AuthUser,
  ChaosState,
  DecisionExclusion,
  DelegationRecord,
  DemandeAffectationModules,
  DemoPreset,
  EmailNotificationPreference,
  RessourceCommentaire,
  Salle,
  SavedExamSchedule,
  SentEmailLog,
  TeacherAbsenceSignal,
  Utilisateur,
} from '../types/domain.js';
import { createDemoDataset, ROLES } from './demo-dataset.js';

export { ROLES };

function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export const DEMO_PRESETS: Record<DemoPreset, string> = {
  N1: 'chef.dept@ubma.dz',
  N1_MATH: 'chef.math@ubma.dz',
  A2: 'prof.algo@ubma.dz',
  A1_G1: 'etudiant.g1@ubma.dz',
  A1_G2: 'etudiant.g2@ubma.dz',
  R2: 'adjoint@ubma.dz',
  N2: 'doyen@ubma.dz',
  A3: 'ats@ubma.dz',
  N3: 'rectorat@ubma.dz',
};

const initial = createDemoDataset(8);
const decisions_exclusion: DecisionExclusion[] = [];
const teacher_absences: TeacherAbsenceSignal[] = [];
const demandes_affectation_modules: DemandeAffectationModules[] = [];
const exam_schedules: SavedExamSchedule[] = [];
const delegations: DelegationRecord[] = [...initial.delegations];
const email_preferences = new Map<string, EmailNotificationPreference>();
const sent_emails: SentEmailLog[] = [];

export const chaosState: ChaosState = {
  r13Offline: false,
  progresOffline: false,
};

export const progresIdempotencyKeys = new Set<string>();

/** Messages received by the simulated PROGRES test environment (one per idempotency key). */
export interface ProgresAbsenceMessage {
  idempotency_key: string;
  payload: Record<string, unknown>;
  received_at: string;
}

/** Outgoing absence cases waiting for a PROGRES retry (PROGRES offline / timeout). */
export interface ProgresPendingSync {
  idempotency_key: string;
  payload: Record<string, unknown>;
  attempts: number;
  last_error: string | null;
  last_attempt_at: string | null;
  created_at: string;
}

export const progresAbsenceMessages: ProgresAbsenceMessage[] = [];
export const progresPendingSyncs = new Map<string, ProgresPendingSync>();
export const ressource_commentaires: RessourceCommentaire[] = [];
export const resourceViews = new Map<string, Set<string>>();
export const resourceDownloads = new Map<string, number>();
export const resourceDownloaders = new Map<string, Set<string>>();

export const store = {
  facultes: initial.facultes,
  departements: initial.departements,
  sections: initial.sections,
  groupes: initial.groupes,
  utilisateurs: initial.utilisateurs,
  etudiant_groupes: initial.etudiant_groupes,
  semestres: initial.semestres,
  semestre_modules: initial.semestre_modules,
  semestre_sections: initial.semestre_sections,
  modules: initial.modules,
  module_enseignants: initial.module_enseignants,
  module_groupes: initial.module_groupes,
  salles: initial.salles,
  emplois_du_temps: initial.emplois_du_temps,
  seances: initial.seances,
  seance_occurrences: initial.seance_occurrences,
  demandes_rattrapage: initial.demandes_rattrapage,
  demandes_affectation_modules,
  teacher_absences,
  sessions_qr: initial.sessions_qr,
  presences: initial.presences,
  justificatifs: initial.justificatifs,
  decisions_exclusion,
  ressources: initial.ressources,
  ressource_versions: initial.ressource_versions,
  ressource_commentaires,
  resourceViews,
  resourceDownloads,
  resourceDownloaders,
  privateFiles: initial.privateFiles,
  audit_logs: initial.audit_logs,
  notifications: initial.notifications,
  email_preferences,
  sent_emails,
  calendrier_universitaire: initial.calendrier_universitaire,
  attributions_salles: initial.attributions_salles,
  grilles_horaires: initial.grilles_horaires,
  parametres_departement: initial.parametres_departement,
  inscriptions_dettes: initial.inscriptions_dettes,
  campagnes_voeux: initial.campagnes_voeux,
  voeux: initial.voeux,
  affectations: initial.affectations,
  absences_enseignants: initial.absences_enseignants,
  exam_schedules,
  delegations,
  demoClockOffsetMs: 0,
  chaosState,
  progresIdempotencyKeys,
  progresAbsenceMessages,
  progresPendingSyncs,
};

/**
 * Resets the in-memory store to a fresh copy of the deterministic demo dataset (useful in tests).
 */
export function resetStore(): void {
  const fresh = createDemoDataset(6);
  store.facultes.splice(0, store.facultes.length, ...fresh.facultes);
  store.departements.splice(0, store.departements.length, ...fresh.departements);
  store.sections.splice(0, store.sections.length, ...fresh.sections);
  store.groupes.splice(0, store.groupes.length, ...fresh.groupes);
  store.utilisateurs.splice(0, store.utilisateurs.length, ...fresh.utilisateurs);
  store.etudiant_groupes.splice(0, store.etudiant_groupes.length, ...fresh.etudiant_groupes);
  store.semestres.splice(0, store.semestres.length, ...fresh.semestres);
  store.semestre_modules.splice(0, store.semestre_modules.length, ...fresh.semestre_modules);
  store.semestre_sections.splice(0, store.semestre_sections.length, ...fresh.semestre_sections);
  store.modules.splice(0, store.modules.length, ...fresh.modules);
  store.module_enseignants.splice(0, store.module_enseignants.length, ...fresh.module_enseignants);
  store.module_groupes.splice(0, store.module_groupes.length, ...fresh.module_groupes);
  store.salles.splice(0, store.salles.length, ...fresh.salles);
  store.emplois_du_temps.splice(0, store.emplois_du_temps.length, ...fresh.emplois_du_temps);
  store.seances.splice(0, store.seances.length, ...fresh.seances);
  store.seance_occurrences.splice(0, store.seance_occurrences.length, ...fresh.seance_occurrences);
  store.demandes_rattrapage.splice(0, store.demandes_rattrapage.length);
  store.demandes_affectation_modules.splice(0, store.demandes_affectation_modules.length);
  store.teacher_absences.splice(0, store.teacher_absences.length);
  store.sessions_qr.splice(0, store.sessions_qr.length, ...fresh.sessions_qr);
  store.presences.splice(0, store.presences.length, ...fresh.presences);
  store.justificatifs.splice(0, store.justificatifs.length, ...fresh.justificatifs);
  store.decisions_exclusion.splice(0, store.decisions_exclusion.length);
  store.ressources.splice(0, store.ressources.length, ...fresh.ressources);
  store.ressource_versions.splice(0, store.ressource_versions.length, ...fresh.ressource_versions);
  store.ressource_commentaires.splice(0, store.ressource_commentaires.length);
  store.resourceViews.clear();
  store.resourceDownloads.clear();
  store.resourceDownloaders.clear();
  store.privateFiles.clear();
  for (const [k, v] of fresh.privateFiles.entries()) {
    store.privateFiles.set(k, v);
  }
  store.audit_logs.splice(0, store.audit_logs.length, ...fresh.audit_logs);
  store.notifications.splice(0, store.notifications.length, ...fresh.notifications);
  store.email_preferences.clear();
  store.sent_emails.splice(0, store.sent_emails.length);
  store.calendrier_universitaire = { ...fresh.calendrier_universitaire };
  store.attributions_salles.splice(0, store.attributions_salles.length, ...fresh.attributions_salles);
  store.grilles_horaires.splice(0, store.grilles_horaires.length, ...fresh.grilles_horaires);
  store.parametres_departement.splice(0, store.parametres_departement.length, ...fresh.parametres_departement);
  store.inscriptions_dettes.splice(0, store.inscriptions_dettes.length, ...fresh.inscriptions_dettes);
  store.campagnes_voeux.splice(0, store.campagnes_voeux.length, ...fresh.campagnes_voeux);
  store.voeux.splice(0, store.voeux.length, ...fresh.voeux);
  store.affectations.splice(0, store.affectations.length, ...fresh.affectations);
  store.absences_enseignants.splice(0, store.absences_enseignants.length, ...fresh.absences_enseignants);
  store.exam_schedules.splice(0, store.exam_schedules.length);
  store.delegations.splice(0, store.delegations.length, ...fresh.delegations);
  store.demoClockOffsetMs = 0;
  store.chaosState.r13Offline = false;
  store.chaosState.progresOffline = false;
  store.progresIdempotencyKeys.clear();
  store.progresAbsenceMessages.splice(0, store.progresAbsenceMessages.length);
  store.progresPendingSyncs.clear();
}

export function isSupabaseActive(): boolean {
  if (process.env.ITTAR_TEST_MODE === '1') return false;
  return isSupabaseConfigured() && Boolean(supabaseAdmin);
}

export function getStorageMode(): 'supabase' | 'memory' {
  return isSupabaseActive() ? 'supabase' : 'memory';
}

let hydrationPromise: Promise<void> | null = null;

/**
 * Hydrates in-memory store collections from Supabase so Supabase acts as the
 * single source of truth across server restarts (no-op when ITTAR_TEST_MODE=1).
 */
export function mergeById<T extends { id: string }>(target: T[], incoming: T[]): void {
  const byId = new Map(target.map((item) => [item.id, item]));
  for (const item of incoming) {
    byId.set(item.id, item);
  }
  target.splice(0, target.length, ...byId.values());
}

async function hydrateStoreFromSupabase(): Promise<void> {
  if (!isSupabaseActive() || !supabaseAdmin) return;
  const admin = supabaseAdmin;

  try {
    const [
      facRes,
      deptRes,
      secRes,
      grpRes,
      userRes,
      modRes,
      meRes,
      paramsRes,
      campRes,
      voeuxRes,
      affRes,
    ] = await Promise.all([
      admin.from('facultes').select('*'),
      admin.from('departements').select('*'),
      admin.from('sections').select('*'),
      admin.from('groupes').select('*'),
      admin.from('utilisateurs').select('*'),
      admin.from('modules').select('*'),
      admin.from('module_enseignants').select('*'),
      admin.from('parametres_departement').select('*'),
      admin.from('campagnes_voeux').select('*').order('created_at', { ascending: false }),
      admin.from('voeux').select('*'),
      admin.from('affectations').select('*'),
    ]);

    if (!facRes.error && Array.isArray(facRes.data) && facRes.data.length > 0) {
      mergeById(store.facultes, facRes.data as typeof store.facultes);
    }
    if (!deptRes.error && Array.isArray(deptRes.data) && deptRes.data.length > 0) {
      mergeById(store.departements, deptRes.data as typeof store.departements);
    }
    if (!secRes.error && Array.isArray(secRes.data) && secRes.data.length > 0) {
      mergeById(store.sections, secRes.data as typeof store.sections);
    }
    if (!grpRes.error && Array.isArray(grpRes.data) && grpRes.data.length > 0) {
      mergeById(store.groupes, grpRes.data as typeof store.groupes);
    }
    if (!userRes.error && Array.isArray(userRes.data) && userRes.data.length > 0) {
      const normalizedUsers = (userRes.data as Array<Record<string, unknown>>).map((u) => ({
        ...u,
        nom_complet:
          typeof u.nom_complet === 'string' && u.nom_complet.trim()
            ? u.nom_complet
            : `${String(u.prenom ?? '')} ${String(u.nom ?? '')}`.trim(),
      })) as typeof store.utilisateurs;
      mergeById(store.utilisateurs, normalizedUsers);
    }
    if (!modRes.error && Array.isArray(modRes.data) && modRes.data.length > 0) {
      const normalizedMods = (modRes.data as Array<Record<string, unknown>>).map((m) => ({
        ...m,
        nom: (m.nom as string) ?? (m.intitule as string) ?? '',
        intitule: (m.intitule as string) ?? (m.nom as string) ?? '',
      })) as typeof store.modules;
      mergeById(store.modules, normalizedMods);
    }
    if (!meRes.error && Array.isArray(meRes.data) && meRes.data.length > 0) {
      mergeById(store.module_enseignants, meRes.data as typeof store.module_enseignants);
    }
    if (!paramsRes.error && Array.isArray(paramsRes.data) && paramsRes.data.length > 0) {
      mergeById(
        store.parametres_departement,
        paramsRes.data as typeof store.parametres_departement
      );
    }
    if (!campRes.error && Array.isArray(campRes.data)) {
      store.campagnes_voeux.splice(
        0,
        store.campagnes_voeux.length,
        ...(campRes.data as typeof store.campagnes_voeux)
      );
    }
    if (!voeuxRes.error && Array.isArray(voeuxRes.data)) {
      store.voeux.splice(0, store.voeux.length, ...(voeuxRes.data as typeof store.voeux));
    }
    if (!affRes.error && Array.isArray(affRes.data)) {
      store.affectations.splice(
        0,
        store.affectations.length,
        ...(affRes.data as typeof store.affectations)
      );
    }

    console.log(
      `[Store] Hydrated from Supabase: ${store.utilisateurs.length} users, ${store.modules.length} modules, ${store.campagnes_voeux.length} campaigns, ${store.voeux.length} wishes, ${store.affectations.length} allocations`
    );
  } catch (err) {
    console.warn('[Store] Supabase hydration warning:', getErrorMessage(err));
  }
}

export async function ensureStoreHydrated(): Promise<void> {
  if (!isSupabaseActive()) return;
  if (!hydrationPromise) {
    hydrationPromise = hydrateStoreFromSupabase();
  }
  await hydrationPromise;
}

export function sanitizeUser(user: Utilisateur, groupIds?: string[]): AuthUser;
export function sanitizeUser(user: Utilisateur | null | undefined, groupIds?: string[]): AuthUser | null;
export function sanitizeUser(
  user: Utilisateur | null | undefined,
  groupIds: string[] = []
): AuthUser | null {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    nom_complet: user.nom_complet,
    role: user.role,
    matricule: user.matricule ?? null,
    departement_id: user.departement_id ?? null,
    faculte_id: user.faculte_id ?? null,
    group_ids: groupIds,
  };
}

export async function findUserByEmail(
  email: string,
  options: { includePasswordHash?: boolean } = {}
): Promise<Utilisateur | null> {
  if (!email || typeof email !== 'string') return null;
  const normalized = email.trim().toLowerCase();
  const includePasswordHash = options.includePasswordHash ?? true;

  if (isSupabaseActive() && supabaseAdmin) {
    const admin = supabaseAdmin;
    try {
      if (!includePasswordHash) {
        const users = await cachedQuery(
          'table:utilisateurs',
          CACHE_TTL.REFERENCE_MS,
          async () => {
            const { data, error } = await admin
              .from('utilisateurs')
              .select('id, email, nom_complet, role, matricule, departement_id, faculte_id, actif');
            if (!error && Array.isArray(data) && data.length > 0) {
              return data as Utilisateur[];
            }
            return store.utilisateurs;
          },
          { staleMaxMs: CACHE_TTL.REFERENCE_STALE_MS }
        );
        const hit = users.find((u) => u.email.toLowerCase() === normalized);
        if (hit) return hit;
      }

      const cacheKey = includePasswordHash
        ? `auth:email_full:${normalized}`
        : `auth:email_public:${normalized}`;
      const selectCols = includePasswordHash
        ? '*'
        : 'id, email, nom_complet, role, matricule, departement_id, faculte_id, actif';
      const user = await cachedQuery(
        cacheKey,
        CACHE_TTL.REFERENCE_MS,
        async () => {
          const { data, error } = await admin
            .from('utilisateurs')
            .select(selectCols)
            .ilike('email', normalized)
            .maybeSingle();
          if (!error && data) return data as unknown as Utilisateur;
          return null;
        },
        { staleMaxMs: CACHE_TTL.REFERENCE_STALE_MS }
      );
      if (user) return user;
    } catch (err) {
      console.warn('[Store] Supabase findUserByEmail fallback to memory:', getErrorMessage(err));
    }
  }

  return store.utilisateurs.find((u) => u.email.toLowerCase() === normalized) || null;
}

export async function findUserById(id: string): Promise<Utilisateur | null> {
  if (!id) return null;

  if (isSupabaseActive() && supabaseAdmin) {
    const admin = supabaseAdmin;
    try {
      const user = await cachedQuery(
        `user:id:${id}`,
        CACHE_TTL.REFERENCE_MS,
        async () => {
          const { data, error } = await admin
            .from('utilisateurs')
            .select('id, email, nom_complet, role, matricule, departement_id, faculte_id, actif')
            .eq('id', id)
            .maybeSingle();
          if (!error && data) return data as Utilisateur;
          return null;
        },
        { staleMaxMs: CACHE_TTL.REFERENCE_STALE_MS }
      );
      if (user) return user;
    } catch (err) {
      console.warn('[Store] Supabase findUserById fallback to memory:', getErrorMessage(err));
    }
  }

  return store.utilisateurs.find((u) => u.id === id) || null;
}

export async function getUserGroupIds(userId: string): Promise<string[]> {
  if (!userId) return [];

  const links = await loadInscriptionsEtudiantes();
  const matched = links.filter((l) => l.etudiant_id === userId).map((l) => l.groupe_id);
  if (matched.length > 0 || !isSupabaseActive()) {
    return matched;
  }

  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin
        .from('inscriptions_etudiants')
        .select('groupe_id')
        .eq('etudiant_id', userId);

      if (!error && Array.isArray(data) && data.length > 0) {
        return data.map((row: { groupe_id: string }) => row.groupe_id);
      }
    } catch (err) {
      console.warn('[Store] Supabase getUserGroupIds fallback to memory:', getErrorMessage(err));
    }
  }

  return store.etudiant_groupes
    .filter((eg) => eg.etudiant_id === userId)
    .map((eg) => eg.groupe_id);
}

export interface EtudiantGroupeLink {
  etudiant_id: string;
  groupe_id: string;
}

/**
 * Loads every student -> group link in one query (used to scope student pickers
 * to the group/section of a given séance).
 */
export async function loadInscriptionsEtudiantes(): Promise<EtudiantGroupeLink[]> {
  if (isSupabaseActive() && supabaseAdmin) {
    const admin = supabaseAdmin;
    try {
      return await cachedQuery(
        'table:inscriptions_etudiants',
        CACHE_TTL.REFERENCE_MS,
        async () => {
          const { data, error } = await admin
            .from('inscriptions_etudiants')
            .select('etudiant_id, groupe_id');
          if (!error && Array.isArray(data) && data.length > 0) {
            return data as EtudiantGroupeLink[];
          }
          return store.etudiant_groupes.map((eg) => ({
            etudiant_id: eg.etudiant_id,
            groupe_id: eg.groupe_id,
          }));
        },
        { staleMaxMs: CACHE_TTL.REFERENCE_STALE_MS }
      );
    } catch (err) {
      console.warn(
        '[Store] Supabase loadInscriptionsEtudiantes fallback to memory:',
        getErrorMessage(err)
      );
    }
  }

  return store.etudiant_groupes.map((eg) => ({
    etudiant_id: eg.etudiant_id,
    groupe_id: eg.groupe_id,
  }));
}

export async function getUserSectionIds(userId: string, knownGroupIds?: string[]): Promise<string[]> {
  const groupIds = knownGroupIds && knownGroupIds.length > 0 ? knownGroupIds : await getUserGroupIds(userId);
  if (groupIds.length === 0) return [];

  if (isSupabaseActive() && supabaseAdmin) {
    const admin = supabaseAdmin;
    try {
      const groupes = await cachedQuery(
        'table:groupes',
        CACHE_TTL.REFERENCE_MS,
        async () => {
          const { data, error } = await admin.from('groupes').select('*');
          if (!error && Array.isArray(data) && data.length > 0) {
            return data as Array<{ id: string; section_id?: string | null }>;
          }
          return store.groupes;
        },
        { staleMaxMs: CACHE_TTL.REFERENCE_STALE_MS }
      );
      return Array.from(
        new Set(
          groupes
            .filter((g) => groupIds.includes(g.id) && g.section_id)
            .map((g) => g.section_id)
            .filter((sid): sid is string => Boolean(sid))
        )
      );
    } catch (err) {
      console.warn('[Store] Supabase getUserSectionIds fallback to memory:', getErrorMessage(err));
    }
  }

  return Array.from(
    new Set(
      store.groupes
        .filter((g) => groupIds.includes(g.id) && g.section_id)
        .map((g) => g.section_id)
    )
  );
}

export async function listRooms(): Promise<Salle[]> {
  if (isSupabaseActive() && supabaseAdmin) {
    const admin = supabaseAdmin;
    try {
      return await cachedQuery(
        'table:salles',
        CACHE_TTL.DYNAMIC_MS,
        async () => {
          const { data, error } = await admin
            .from('salles')
            .select('*')
            .order('code', { ascending: true });
          if (!error && Array.isArray(data) && data.length > 0) {
            return data as Salle[];
          }
          return store.salles;
        },
        { staleMaxMs: CACHE_TTL.DYNAMIC_STALE_MS }
      );
    } catch (err) {
      console.warn('[Store] Supabase listRooms fallback to memory:', getErrorMessage(err));
    }
  }

  return store.salles;
}

export async function findRoomByCode(code: string): Promise<Salle | null> {
  if (!code || typeof code !== 'string') return null;
  const normalized = code.trim().toUpperCase();
  const rooms = await listRooms();
  return rooms.find((room) => room.code.toUpperCase() === normalized) || null;
}

export function hasIdempotencyKey(key: string): boolean {
  return store.progresIdempotencyKeys.has(key);
}

export function recordIdempotencyKey(key: string): void {
  store.progresIdempotencyKeys.add(key);
}

export function getChaosState(): ChaosState {
  return { ...store.chaosState };
}

export function setChaosState(updates: Partial<ChaosState> = {}): ChaosState {
  if (typeof updates.r13Offline === 'boolean') {
    store.chaosState.r13Offline = updates.r13Offline;
  }
  if (typeof updates.progresOffline === 'boolean') {
    store.chaosState.progresOffline = updates.progresOffline;
  }
  return getChaosState();
}

export async function getStudentModuleIds(studentId: string): Promise<string[]> {
  const groupIds = await getUserGroupIds(studentId);
  if (groupIds.length === 0) return [];

  if (isSupabaseActive() && supabaseAdmin) {
    const admin = supabaseAdmin;
    try {
      const moduleGroupes = await cachedQuery(
        'table:module_groupes',
        CACHE_TTL.REFERENCE_MS,
        async () => {
          const { data, error } = await admin.from('module_groupes').select('*');
          if (!error && Array.isArray(data) && data.length > 0) {
            return data as Array<{ module_id: string; groupe_id: string }>;
          }
          return store.module_groupes;
        },
        { staleMaxMs: CACHE_TTL.REFERENCE_STALE_MS }
      );
      return Array.from(
        new Set(
          moduleGroupes
            .filter((mg) => groupIds.includes(mg.groupe_id))
            .map((mg) => mg.module_id)
        )
      );
    } catch (err) {
      console.warn('[Store] Supabase getStudentModuleIds fallback to memory:', getErrorMessage(err));
    }
  }

  return Array.from(
    new Set(
      store.module_groupes
        .filter((mg) => groupIds.includes(mg.groupe_id))
        .map((mg) => mg.module_id)
    )
  );
}

export async function isStudentEnrolledInModule(
  studentId: string,
  moduleId: string
): Promise<boolean> {
  const enrolledModuleIds = await getStudentModuleIds(studentId);
  return enrolledModuleIds.includes(moduleId);
}

export async function getChefDeptUsers(departementId?: string | null): Promise<Utilisateur[]> {
  if (isSupabaseActive() && supabaseAdmin) {
    const admin = supabaseAdmin;
    try {
      const users = await cachedQuery(
        'table:utilisateurs',
        CACHE_TTL.REFERENCE_MS,
        async () => {
          const { data, error } = await admin
            .from('utilisateurs')
            .select('id, email, nom_complet, role, matricule, departement_id, faculte_id, actif');
          if (!error && Array.isArray(data) && data.length > 0) {
            return data as Utilisateur[];
          }
          return store.utilisateurs;
        },
        { staleMaxMs: CACHE_TTL.REFERENCE_STALE_MS }
      );
      return users.filter(
        (u) =>
          u.role === ROLES.N1_CHEF_DEPT &&
          (!departementId || !u.departement_id || u.departement_id === departementId)
      );
    } catch (err) {
      console.warn('[Store] Supabase getChefDeptUsers fallback to memory:', getErrorMessage(err));
    }
  }

  return store.utilisateurs.filter(
    (u) =>
      u.role === ROLES.N1_CHEF_DEPT &&
      (!departementId || !u.departement_id || u.departement_id === departementId)
  );
}

export default store;
