import bcrypt from 'bcryptjs';
import { isSupabaseConfigured, supabaseAdmin } from '../../config/supabase.js';
import type {
  AuditLog,
  AuthUser,
  ChaosState,
  DecisionExclusion,
  DemoPreset,
  Departement,
  EmploiDuTemps,
  Faculte,
  Groupe,
  InscriptionEtudiant,
  Justificatif,
  Module,
  ModuleGroupe,
  Notification,
  Presence,
  PrivateFileEntry,
  Ressource,
  RessourceVersion,
  Role,
  Salle,
  Seance,
  SessionQR,
  Utilisateur,
} from '../types/domain.js';

function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Generates a deterministic valid UUID v4-formatted string from a namespace and index.
 */
function deterministicUuid(group: number, index: number): string {
  const g = String(group).padStart(8, '0');
  const i = String(index).padStart(12, '0');
  return `${g}-0000-4000-8000-${i}`;
}

export const ROLES: Record<Role, Role> = {
  A1_ETUDIANT: 'A1_ETUDIANT',
  A2_ENSEIGNANT: 'A2_ENSEIGNANT',
  A3_ATS: 'A3_ATS',
  N1_CHEF_DEPT: 'N1_CHEF_DEPT',
  N2_DOYEN: 'N2_DOYEN',
  N3_RECTORAT: 'N3_RECTORAT',
};

export const DEMO_PRESETS: Record<DemoPreset, string> = {
  N1: 'chef.dept@ubma.dz',
  A2: 'prof.algo@ubma.dz',
  A1_G1: 'etudiant.g1@ubma.dz',
  A1_G2: 'etudiant.g2@ubma.dz',
  N2: 'doyen@ubma.dz',
  A3: 'ats@ubma.dz',
  N3: 'rectorat@ubma.dz',
};

// Pre-hash the shared demo password once at module initialization
const DEFAULT_PASSWORD_HASH = bcrypt.hashSync('Ittar2026!', 8);

// 1. Faculty
const FACULTE_ID = deterministicUuid(1, 1);
const facultes: Faculte[] = [
  {
    id: FACULTE_ID,
    code: 'FSI',
    nom: "Faculté des Sciences de l'Ingénieur",
    universite: 'Université Badji Mokhtar - Annaba (UBMA)',
  },
];

// 2. Departments
const DEPT_INFO_ID = deterministicUuid(2, 1);
const DEPT_MATH_ID = deterministicUuid(2, 2);
const departements: Departement[] = [
  {
    id: DEPT_INFO_ID,
    faculte_id: FACULTE_ID,
    code: 'INFO',
    nom: 'Informatique',
  },
  {
    id: DEPT_MATH_ID,
    faculte_id: FACULTE_ID,
    code: 'MATH',
    nom: 'Mathématiques',
  },
];

// 3. Groups (30 students each = 90 students total + shared All-Groups section)
const GRP_INFO_G1_ID = deterministicUuid(3, 1);
const GRP_INFO_G2_ID = deterministicUuid(3, 2);
const GRP_MATH_G1_ID = deterministicUuid(3, 3);
const GRP_INFO_ALL_ID = deterministicUuid(3, 4);
const groupes: Groupe[] = [
  {
    id: GRP_INFO_ALL_ID,
    departement_id: DEPT_INFO_ID,
    code: 'TOUS-GROUPES',
    nom: 'كل الأفواج · Tous les groupes (L3 Info)',
    niveau: 'L3',
    effectif_max: 120,
  },
  {
    id: GRP_INFO_G1_ID,
    departement_id: DEPT_INFO_ID,
    code: 'G1-INFO-L3',
    nom: 'Groupe 1 - Licence 3 Informatique',
    niveau: 'L3',
    effectif_max: 30,
  },
  {
    id: GRP_INFO_G2_ID,
    departement_id: DEPT_INFO_ID,
    code: 'G2-INFO-L3',
    nom: 'Groupe 2 - Licence 3 Informatique',
    niveau: 'L3',
    effectif_max: 30,
  },
  {
    id: GRP_MATH_G1_ID,
    departement_id: DEPT_MATH_ID,
    code: 'G1-MATH-L3',
    nom: 'Groupe 1 - Licence 3 Mathématiques',
    niveau: 'L3',
    effectif_max: 30,
  },
];

// 4. Users (90 students + 8 teachers + 1 ATS + 1 Chef Dept + 1 Doyen + 1 Rectorat = 102 users)
const utilisateurs: Utilisateur[] = [];
const etudiant_groupes: InscriptionEtudiant[] = [];

const FIRST_NAMES = [
  'Amine', 'Sara', 'Yacine', 'Meriem', 'Karim', 'Lina', 'Mehdi', 'Nour', 'Sofiane', 'Ines',
  'Walid', 'Rania', 'Billel', 'Chaima', 'Tarek', 'Kenza', 'Nabil', 'Yasmine', 'Adel', 'Imane',
  'Hamza', 'Sabrina', 'Fares', 'Hadjer', 'Riad', 'Nesrine', 'Mourad', 'Salma', 'Anis', 'Dounia',
];
const LAST_NAMES = [
  'Benali', 'Mansouri', 'Boudjemaa', 'Khelifi', 'Zerrouki', 'Brahimi', 'Haddad', 'Messaoudi',
  'Bouzid', 'Chabane', 'Toumi', 'Belkacem', 'Rahmani', 'Saadi', 'Meziane', 'Guendouz',
  'Cherif', 'Ait Ali', 'Hamidi', 'Ferhat', 'Djelloul', 'Bensalah', 'Kaci', 'Lounis',
  'Ziani', 'Amrani', 'Boukhalfa', 'Taleb', 'Slimani', 'Ouali',
];

interface FixedStudentSpec {
  email: string;
  firstName: string;
  lastName: string;
}

function seedStudentGroup(
  groupId: string,
  departementId: string,
  groupTag: string,
  startOffset: number,
  fixedFirstStudent: FixedStudentSpec | null
): void {
  for (let i = 0; i < 30; i += 1) {
    const seq = startOffset + i;
    const id = deterministicUuid(4, seq);
    const isFixed = i === 0 && fixedFirstStudent !== null;
    const firstName = isFixed && fixedFirstStudent
      ? fixedFirstStudent.firstName
      : FIRST_NAMES[(seq - 1) % FIRST_NAMES.length];
    const lastName = isFixed && fixedFirstStudent
      ? fixedFirstStudent.lastName
      : LAST_NAMES[(seq + i * 3) % LAST_NAMES.length];
    const email = isFixed && fixedFirstStudent
      ? fixedFirstStudent.email
      : `etudiant.${groupTag}.${String(i + 1).padStart(2, '0')}@ubma.dz`;

    utilisateurs.push({
      id,
      email,
      password_hash: DEFAULT_PASSWORD_HASH,
      nom_complet: `${firstName} ${lastName}`,
      role: ROLES.A1_ETUDIANT,
      matricule: `202331${String(seq).padStart(6, '0')}`,
      departement_id: departementId,
      faculte_id: FACULTE_ID,
      actif: true,
    });

    etudiant_groupes.push({
      id: deterministicUuid(5, seq),
      etudiant_id: id,
      groupe_id: groupId,
    });
  }
}

// Group 1: G1-INFO-L3 (30 students, #1 = etudiant.g1@ubma.dz)
seedStudentGroup(GRP_INFO_G1_ID, DEPT_INFO_ID, 'g1', 1, {
  email: 'etudiant.g1@ubma.dz',
  firstName: 'Amine',
  lastName: 'Benali',
});

// Group 2: G2-INFO-L3 (30 students, #31 = etudiant.g2@ubma.dz)
seedStudentGroup(GRP_INFO_G2_ID, DEPT_INFO_ID, 'g2', 31, {
  email: 'etudiant.g2@ubma.dz',
  firstName: 'Sara',
  lastName: 'Mansouri',
});

// Group 3: G1-MATH-L3 (30 students)
seedStudentGroup(GRP_MATH_G1_ID, DEPT_MATH_ID, 'math', 61, null);

// 8 Teachers (A2_ENSEIGNANT)
interface TeacherSeedSpec {
  email: string;
  nom_complet: string;
  departement_id: string;
  specialite: string;
}

const TEACHERS_SEED: TeacherSeedSpec[] = [
  { email: 'prof.algo@ubma.dz', nom_complet: 'Dr. Kamel Bouzid', departement_id: DEPT_INFO_ID, specialite: 'Algorithmique' },
  { email: 'prof.bdd@ubma.dz', nom_complet: 'Dr. Nadia Khelifi', departement_id: DEPT_INFO_ID, specialite: 'Bases de Données' },
  { email: 'prof.sys@ubma.dz', nom_complet: 'Dr. Mourad Zerrouki', departement_id: DEPT_INFO_ID, specialite: 'Systèmes' },
  { email: 'prof.res@ubma.dz', nom_complet: 'Dr. Samira Brahimi', departement_id: DEPT_INFO_ID, specialite: 'Réseaux' },
  { email: 'prof.ia@ubma.dz', nom_complet: 'Pr. Farid Haddad', departement_id: DEPT_INFO_ID, specialite: 'Intelligence Artificielle' },
  { email: 'prof.gl@ubma.dz', nom_complet: 'Dr. Leila Messaoudi', departement_id: DEPT_INFO_ID, specialite: 'Génie Logiciel' },
  { email: 'prof.analyse@ubma.dz', nom_complet: 'Pr. Rachid Toumi', departement_id: DEPT_MATH_ID, specialite: 'Analyse Numérique' },
  { email: 'prof.proba@ubma.dz', nom_complet: 'Dr. Houda Belkacem', departement_id: DEPT_MATH_ID, specialite: 'Probabilités' },
];

const teacherIds: string[] = [];
TEACHERS_SEED.forEach((t, idx) => {
  const id = deterministicUuid(6, idx + 1);
  teacherIds.push(id);
  utilisateurs.push({
    id,
    email: t.email,
    password_hash: DEFAULT_PASSWORD_HASH,
    nom_complet: t.nom_complet,
    role: ROLES.A2_ENSEIGNANT,
    matricule: `ENS-2026-${String(idx + 1).padStart(3, '0')}`,
    departement_id: t.departement_id,
    faculte_id: FACULTE_ID,
    specialite: t.specialite,
    actif: true,
  });
});

// Governance & Staff accounts (1 ATS, 1 Chef Dépt, 1 Doyen, 1 Rectorat)
const ATS_ID = deterministicUuid(7, 1);
const CHEF_DEPT_ID = deterministicUuid(7, 2);
const DOYEN_ID = deterministicUuid(7, 3);
const RECTORAT_ID = deterministicUuid(7, 4);

utilisateurs.push(
  {
    id: ATS_ID,
    email: 'ats@ubma.dz',
    password_hash: DEFAULT_PASSWORD_HASH,
    nom_complet: 'Hakim Saadi (ATS Scolarité)',
    role: ROLES.A3_ATS,
    matricule: 'ATS-2026-001',
    departement_id: DEPT_INFO_ID,
    faculte_id: FACULTE_ID,
    actif: true,
  },
  {
    id: CHEF_DEPT_ID,
    email: 'chef.dept@ubma.dz',
    password_hash: DEFAULT_PASSWORD_HASH,
    nom_complet: 'Pr. Abdelkrim Rahmani',
    role: ROLES.N1_CHEF_DEPT,
    matricule: 'CHEF-INFO-001',
    departement_id: DEPT_INFO_ID,
    faculte_id: FACULTE_ID,
    actif: true,
  },
  {
    id: DOYEN_ID,
    email: 'doyen@ubma.dz',
    password_hash: DEFAULT_PASSWORD_HASH,
    nom_complet: 'Pr. Noureddine Meziane',
    role: ROLES.N2_DOYEN,
    matricule: 'DOYEN-FSI-001',
    departement_id: null,
    faculte_id: FACULTE_ID,
    actif: true,
  },
  {
    id: RECTORAT_ID,
    email: 'rectorat@ubma.dz',
    password_hash: DEFAULT_PASSWORD_HASH,
    nom_complet: 'Direction Générale Pédagogie UBMA',
    role: ROLES.N3_RECTORAT,
    matricule: 'RECT-UBMA-001',
    departement_id: null,
    faculte_id: null,
    actif: true,
  }
);

// 5. Modules (4 Informatique, 2 Mathématiques, seuil_absence_pct: 20)
const modules: Module[] = [
  {
    id: deterministicUuid(8, 1),
    code: 'ALGO3',
    intitule: 'Algorithmique et Structures de Données 3',
    departement_id: DEPT_INFO_ID,
    enseignant_id: teacherIds[0],
    semestre: 'S5',
    coefficient: 3,
    credits: 6,
    seuil_absence_pct: 20,
  },
  {
    id: deterministicUuid(8, 2),
    code: 'BDD2',
    intitule: 'Bases de Données Avancées',
    departement_id: DEPT_INFO_ID,
    enseignant_id: teacherIds[1],
    semestre: 'S5',
    coefficient: 3,
    credits: 6,
    seuil_absence_pct: 20,
  },
  {
    id: deterministicUuid(8, 3),
    code: 'SYS2',
    intitule: "Systèmes d'Exploitation 2",
    departement_id: DEPT_INFO_ID,
    enseignant_id: teacherIds[2],
    semestre: 'S5',
    coefficient: 2,
    credits: 4,
    seuil_absence_pct: 20,
  },
  {
    id: deterministicUuid(8, 4),
    code: 'RES1',
    intitule: 'Réseaux et Protocoles',
    departement_id: DEPT_INFO_ID,
    enseignant_id: teacherIds[3],
    semestre: 'S5',
    coefficient: 2,
    credits: 4,
    seuil_absence_pct: 20,
  },
  {
    id: deterministicUuid(8, 5),
    code: 'ANA3',
    intitule: 'Analyse Numérique 3',
    departement_id: DEPT_MATH_ID,
    enseignant_id: teacherIds[6],
    semestre: 'S5',
    coefficient: 3,
    credits: 6,
    seuil_absence_pct: 20,
  },
  {
    id: deterministicUuid(8, 6),
    code: 'PROB2',
    intitule: 'Probabilités et Statistiques 2',
    departement_id: DEPT_MATH_ID,
    enseignant_id: teacherIds[7],
    semestre: 'S5',
    coefficient: 2,
    credits: 4,
    seuil_absence_pct: 20,
  },
];

// 6. Module <-> Groupes associations
// Note: ALGO3 is assigned exclusively to G1-INFO-L3 and BDD2 exclusively to G2-INFO-L3
// so the 7-min demo can prove M3 200 OK (A1_G1) vs 403 Forbidden (A1_G2) cleanly.
const module_groupes: ModuleGroupe[] = [
  { id: deterministicUuid(9, 1), module_id: modules[0].id, groupe_id: GRP_INFO_G1_ID, enseignant_id: teacherIds[0] },
  { id: deterministicUuid(9, 2), module_id: modules[1].id, groupe_id: GRP_INFO_G2_ID, enseignant_id: teacherIds[1] },
  { id: deterministicUuid(9, 5), module_id: modules[2].id, groupe_id: GRP_INFO_G1_ID, enseignant_id: teacherIds[2] },
  { id: deterministicUuid(9, 6), module_id: modules[2].id, groupe_id: GRP_INFO_G2_ID, enseignant_id: teacherIds[2] },
  { id: deterministicUuid(9, 7), module_id: modules[3].id, groupe_id: GRP_INFO_G1_ID, enseignant_id: teacherIds[3] },
  { id: deterministicUuid(9, 8), module_id: modules[3].id, groupe_id: GRP_INFO_G2_ID, enseignant_id: teacherIds[3] },
  { id: deterministicUuid(9, 9), module_id: modules[4].id, groupe_id: GRP_MATH_G1_ID, enseignant_id: teacherIds[6] },
  { id: deterministicUuid(9, 10), module_id: modules[5].id, groupe_id: GRP_MATH_G1_ID, enseignant_id: teacherIds[7] },
];

// 7. 10 Rooms (9 DISPONIBLE, SALLE-M01 explicitly MAINTENANCE)
const salles: Salle[] = [
  { id: deterministicUuid(10, 1), code: 'AMPHI-A', nom: 'Amphithéâtre A', batiment: 'Bloc Central', capacite: 180, type: 'AMPHI', equipements: ['PROJECTEUR', 'MICRO', 'WIFI'], statut_r13: 'DISPONIBLE' },
  { id: deterministicUuid(10, 2), code: 'AMPHI-B', nom: 'Amphithéâtre B', batiment: 'Bloc Central', capacite: 150, type: 'AMPHI', equipements: ['PROJECTEUR', 'MICRO', 'WIFI'], statut_r13: 'DISPONIBLE' },
  { id: deterministicUuid(10, 3), code: 'SALLE-I01', nom: 'Salle Info 01', batiment: 'Bloc Informatique', capacite: 40, type: 'TD', equipements: ['PROJECTEUR', 'TABLEAU'], statut_r13: 'DISPONIBLE' },
  { id: deterministicUuid(10, 4), code: 'SALLE-I02', nom: 'Salle Info 02', batiment: 'Bloc Informatique', capacite: 40, type: 'TD', equipements: ['PROJECTEUR', 'TABLEAU'], statut_r13: 'DISPONIBLE' },
  { id: deterministicUuid(10, 5), code: 'SALLE-I03', nom: 'Salle Info 03', batiment: 'Bloc Informatique', capacite: 35, type: 'TD', equipements: ['TABLEAU'], statut_r13: 'DISPONIBLE' },
  { id: deterministicUuid(10, 6), code: 'SALLE-TP1', nom: 'Laboratoire TP 1', batiment: 'Bloc Informatique', capacite: 32, type: 'TP', equipements: ['PC_32', 'PROJECTEUR', 'WIFI'], statut_r13: 'DISPONIBLE' },
  { id: deterministicUuid(10, 7), code: 'SALLE-TP2', nom: 'Laboratoire TP 2', batiment: 'Bloc Informatique', capacite: 32, type: 'TP', equipements: ['PC_32', 'PROJECTEUR', 'WIFI'], statut_r13: 'DISPONIBLE' },
  { id: deterministicUuid(10, 8), code: 'SALLE-M01', nom: 'Salle Math 01', batiment: 'Bloc Mathématiques', capacite: 40, type: 'TD', equipements: ['TABLEAU'], statut_r13: 'MAINTENANCE' },
  { id: deterministicUuid(10, 9), code: 'SALLE-M02', nom: 'Salle Math 02', batiment: 'Bloc Mathématiques', capacite: 40, type: 'TD', equipements: ['PROJECTEUR', 'TABLEAU'], statut_r13: 'DISPONIBLE' },
  { id: deterministicUuid(10, 10), code: 'SALLE-M03', nom: 'Salle Math 03', batiment: 'Bloc Mathématiques', capacite: 35, type: 'TD', equipements: ['TABLEAU'], statut_r13: 'DISPONIBLE' },
];

// 8. Sample Emplois du temps (Timetable Headers matching schema.sql)
const emplois_du_temps: EmploiDuTemps[] = [
  {
    id: deterministicUuid(11, 1),
    code: 'EDT-INFO-S5-2026',
    semestre: 'S5',
    annee_universitaire: '2025-2026',
    departement_id: DEPT_INFO_ID,
    cree_par: CHEF_DEPT_ID,
    statut: 'BROUILLON',
    est_verrouille: false,
    date_publication: null,
  },
  {
    id: deterministicUuid(11, 2),
    code: 'EDT-MATH-S5-2026',
    semestre: 'S5',
    annee_universitaire: '2025-2026',
    departement_id: DEPT_MATH_ID,
    cree_par: CHEF_DEPT_ID,
    statut: 'PUBLIE',
    est_verrouille: true,
    date_publication: '2026-11-28T09:00:00.000Z',
  },
];

// 9. Sample Seances (with jour_semaine, creneau_horaire, type, statut matching schema.sql)
const seances: Seance[] = [
  {
    id: deterministicUuid(12, 1),
    emploi_id: emplois_du_temps[0].id,
    emploi_du_temps_id: emplois_du_temps[0].id,
    module_id: modules[0].id,
    groupe_id: GRP_INFO_G1_ID,
    enseignant_id: teacherIds[0],
    salle_code: 'SALLE-I01',
    type: 'CM',
    jour_semaine: 'DIMANCHE',
    creneau_horaire: '08:30-10:00',
    date_seance: '2026-12-01',
    heure_debut: '08:30',
    heure_fin: '10:00',
    statut: 'PUBLIEE',
    qr_actif: false,
  },
  {
    id: deterministicUuid(12, 2),
    emploi_id: emplois_du_temps[0].id,
    emploi_du_temps_id: emplois_du_temps[0].id,
    module_id: modules[0].id,
    groupe_id: GRP_INFO_G1_ID,
    enseignant_id: teacherIds[0],
    salle_code: 'SALLE-I01',
    type: 'TD',
    jour_semaine: 'LUNDI',
    creneau_horaire: '08:30-10:00',
    date_seance: '2026-12-03',
    heure_debut: '08:30',
    heure_fin: '10:00',
    statut: 'PUBLIEE',
    qr_actif: true,
  },
  {
    id: deterministicUuid(12, 3),
    emploi_id: emplois_du_temps[0].id,
    emploi_du_temps_id: emplois_du_temps[0].id,
    module_id: modules[1].id,
    groupe_id: GRP_INFO_G2_ID,
    enseignant_id: teacherIds[1],
    salle_code: 'SALLE-I02',
    type: 'TD',
    jour_semaine: 'DIMANCHE',
    creneau_horaire: '10:15-11:45',
    date_seance: '2026-12-03',
    heure_debut: '10:15',
    heure_fin: '11:45',
    statut: 'PUBLIEE',
    qr_actif: false,
  },
  {
    id: deterministicUuid(12, 4),
    emploi_id: emplois_du_temps[1].id,
    emploi_du_temps_id: emplois_du_temps[1].id,
    module_id: modules[4].id,
    groupe_id: GRP_MATH_G1_ID,
    enseignant_id: teacherIds[6],
    salle_code: 'SALLE-M02',
    type: 'CM',
    jour_semaine: 'MERCREDI',
    creneau_horaire: '08:30-10:00',
    date_seance: '2026-12-04',
    heure_debut: '08:30',
    heure_fin: '10:00',
    statut: 'PUBLIEE',
    qr_actif: false,
  },
];

// 9b. Sample Active QR Sessions
const sessions_qr: SessionQR[] = [
  {
    id: deterministicUuid(18, 1),
    seance_id: seances[1].id,
    enseignant_id: teacherIds[0],
    nonce_secret: 'ittar-seed-qr-nonce-seance-2',
    active: true,
    demarre_a: new Date().toISOString(),
    expire_a: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
    cloture_a: null,
  },
];

// 10. Sample Presences (linked to seance 1 & 2 and students in G1)
const g1Student1Id = deterministicUuid(4, 1); // etudiant.g1@ubma.dz
const g1Student2Id = deterministicUuid(4, 2);
const g2Student1Id = deterministicUuid(4, 31); // etudiant.g2@ubma.dz

const presences: Presence[] = [
  {
    id: deterministicUuid(13, 1),
    seance_id: seances[0].id,
    etudiant_id: g1Student1Id,
    statut: 'PRESENT',
    mode_saisie: 'QR_DYNAMIQUE',
    horodatage: '2026-12-01T08:35:12.000Z',
  },
  {
    id: deterministicUuid(13, 2),
    seance_id: seances[0].id,
    etudiant_id: g1Student2Id,
    statut: 'ABSENT',
    mode_saisie: 'APPEL_ENSEIGNANT',
    horodatage: '2026-12-01T08:40:00.000Z',
  },
  {
    id: deterministicUuid(13, 3),
    seance_id: seances[1].id,
    etudiant_id: g1Student1Id,
    statut: 'ABSENT',
    mode_saisie: 'APPEL_ENSEIGNANT',
    horodatage: '2026-12-03T08:45:00.000Z',
  },
];

// 11. Sample Justificatifs
const justificatifs: Justificatif[] = [
  {
    id: deterministicUuid(14, 1),
    etudiant_id: g1Student2Id,
    presence_id: presences[1].id,
    seance_id: seances[0].id,
    motif: 'Certificat médical - consultation CHU Annaba',
    fichier_url: 'justifications/certificat-g1-02.pdf',
    statut: 'EN_ATTENTE',
    soumis_le: '2026-12-02T09:15:00.000Z',
    traite_par: null,
    commentaire_validation: null,
  },
  {
    id: deterministicUuid(14, 2),
    etudiant_id: g2Student1Id,
    presence_id: null,
    seance_id: seances[2].id,
    motif: 'Convocation administrative officielle',
    fichier_url: 'justifications/convocation-g2-01.pdf',
    statut: 'VALIDE',
    soumis_le: '2026-12-01T14:20:00.000Z',
    traite_par: CHEF_DEPT_ID,
    commentaire_validation: 'Justificatif conforme',
  },
];

// 12. Sample Ressources + Versions + Private Files (Zero Public URLs)
const ressources: Ressource[] = [
  {
    id: deterministicUuid(15, 1),
    module_id: modules[0].id,
    enseignant_id: teacherIds[0],
    titre: 'Chapitre 1 : Complexité et Diviser pour Régner',
    description: 'Support de cours officiel ALGO3 — réservé aux étudiants inscrits.',
    type: 'PDF',
    type_ressource: 'COURS',
    storage_path: 'algo3/chapitre-1-complexite-v1.pdf',
    taille_octets: 1245600,
    version_courante: 1,
    visibilite: 'PUBLIEE',
    nombre_telechargements: 18,
    publie_le: '2026-11-15T10:00:00.000Z',
    created_at: '2026-11-15T10:00:00.000Z',
  },
  {
    id: deterministicUuid(15, 2),
    module_id: modules[1].id,
    enseignant_id: teacherIds[1],
    titre: 'TP 1 : Indexation B-Tree et Plans d’Exécution',
    description: 'Sujet TP BDD2 — réservé au groupe G2.',
    type: 'PDF',
    type_ressource: 'TP',
    storage_path: 'bdd2/tp1-indexation-v1.pdf',
    taille_octets: 845000,
    version_courante: 1,
    visibilite: 'PUBLIEE',
    nombre_telechargements: 12,
    publie_le: '2026-11-20T11:30:00.000Z',
    created_at: '2026-11-20T11:30:00.000Z',
  },
];

const ressource_versions: RessourceVersion[] = [
  {
    id: deterministicUuid(19, 1),
    ressource_id: ressources[0].id,
    numero_version: 1,
    fichier_path: 'algo3/chapitre-1-complexite-v1.pdf',
    fichier_nom: 'chapitre-1-complexite-v1.pdf',
    fichier_mime: 'application/pdf',
    taille_octets: 1245600,
    checksum_sha256: null,
    note_version: 'Version initiale S5',
    televerse_par: teacherIds[0],
    created_at: '2026-11-15T10:00:00.000Z',
  },
  {
    id: deterministicUuid(19, 2),
    ressource_id: ressources[1].id,
    numero_version: 1,
    fichier_path: 'bdd2/tp1-indexation-v1.pdf',
    fichier_nom: 'tp1-indexation-v1.pdf',
    fichier_mime: 'application/pdf',
    taille_octets: 845000,
    checksum_sha256: null,
    note_version: 'Version initiale TP1',
    televerse_par: teacherIds[1],
    created_at: '2026-11-20T11:30:00.000Z',
  },
];

const decisions_exclusion: DecisionExclusion[] = [];

const privateFiles = new Map<string, PrivateFileEntry>([
  [
    'algo3/chapitre-1-complexite-v1.pdf',
    {
      buffer: Buffer.from('%PDF-1.4\n% Ittar UBMA ALGO3 Resource v1\n', 'utf8'),
      mimeType: 'application/pdf',
      fileName: 'chapitre-1-complexite-v1.pdf',
    },
  ],
  [
    'bdd2/tp1-indexation-v1.pdf',
    {
      buffer: Buffer.from('%PDF-1.4\n% Ittar UBMA BDD2 Resource v1\n', 'utf8'),
      mimeType: 'application/pdf',
      fileName: 'tp1-indexation-v1.pdf',
    },
  ],
  [
    'justifications/certificat-g1-02.pdf',
    {
      buffer: Buffer.from('%PDF-1.4\n% Justificatif CHU Annaba\n', 'utf8'),
      mimeType: 'application/pdf',
      fileName: 'certificat-g1-02.pdf',
    },
  ],
  [
    'justifications/convocation-g2-01.pdf',
    {
      buffer: Buffer.from('%PDF-1.4\n% Convocation Officielle\n', 'utf8'),
      mimeType: 'application/pdf',
      fileName: 'convocation-g2-01.pdf',
    },
  ],
]);

// 13. Sample Audit Logs
const audit_logs: AuditLog[] = [
  {
    id: deterministicUuid(16, 1),
    entite_type: 'EMPLOI_DU_TEMPS',
    entite_id: emplois_du_temps[0].id,
    action: 'SEED_INIT',
    acteur_id: CHEF_DEPT_ID,
    details: { message: 'Initialisation du jeu de données UBMA FSI' },
    created_at: '2026-12-01T08:00:00.000Z',
  },
];

// 14. Sample Notifications
const notifications: Notification[] = [
  {
    id: deterministicUuid(17, 1),
    destinataire_id: g1Student1Id,
    titre: 'Séance ALGO3 ouverte au scan QR',
    message: 'Le cours ALGO3 en SALLE-I01 est ouvert pour la prise de présence.',
    type: 'PRESENCE',
    lu: false,
    created_at: '2026-12-03T08:30:00.000Z',
  },
  {
    id: deterministicUuid(17, 2),
    destinataire_id: CHEF_DEPT_ID,
    titre: 'Nouveau justificatif en attente',
    message: 'Un étudiant du groupe G1-INFO-L3 a soumis un certificat médical.',
    type: 'JUSTIFICATIF',
    lu: false,
    created_at: '2026-12-02T09:16:00.000Z',
  },
];

export const chaosState: ChaosState = {
  r13Offline: false,
  progresOffline: false,
};

export const progresIdempotencyKeys = new Set<string>();

export const store = {
  facultes,
  departements,
  groupes,
  utilisateurs,
  etudiant_groupes,
  modules,
  module_groupes,
  salles,
  emplois_du_temps,
  seances,
  sessions_qr,
  presences,
  justificatifs,
  decisions_exclusion,
  ressources,
  ressource_versions,
  privateFiles,
  audit_logs,
  notifications,
  chaosState,
  progresIdempotencyKeys,
};

/**
 * Returns whether Supabase admin client is ready for live queries.
 */
export function isSupabaseActive(): boolean {
  return isSupabaseConfigured() && Boolean(supabaseAdmin);
}

/**
 * Returns the active persistence backend mode.
 */
export function getStorageMode(): 'supabase' | 'memory' {
  return isSupabaseActive() ? 'supabase' : 'memory';
}

/**
 * Strips sensitive fields and normalizes the public user object.
 */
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

/**
 * Finds a user by email (case-insensitive), checking Supabase first when configured.
 */
export async function findUserByEmail(email: string): Promise<Utilisateur | null> {
  if (!email || typeof email !== 'string') return null;
  const normalized = email.trim().toLowerCase();

  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin
        .from('utilisateurs')
        .select('*')
        .ilike('email', normalized)
        .maybeSingle();

      if (!error && data) return data as Utilisateur;
    } catch (err) {
      console.warn('[Store] Supabase findUserByEmail fallback to memory:', getErrorMessage(err));
    }
  }

  return store.utilisateurs.find((u) => u.email.toLowerCase() === normalized) || null;
}

/**
 * Finds a user by ID, checking Supabase first when configured.
 */
export async function findUserById(id: string): Promise<Utilisateur | null> {
  if (!id) return null;

  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin
        .from('utilisateurs')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      if (!error && data) return data as Utilisateur;
    } catch (err) {
      console.warn('[Store] Supabase findUserById fallback to memory:', getErrorMessage(err));
    }
  }

  return store.utilisateurs.find((u) => u.id === id) || null;
}

/**
 * Retrieves all group IDs assigned to a user.
 */
export async function getUserGroupIds(userId: string): Promise<string[]> {
  if (!userId) return [];

  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin
        .from('inscriptions_etudiants')
        .select('groupe_id')
        .eq('etudiant_id', userId);

      if (!error && Array.isArray(data)) {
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

/**
 * Lists all seeded rooms (or from Supabase if configured).
 */
export async function listRooms(): Promise<Salle[]> {
  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin
        .from('salles')
        .select('*')
        .order('code', { ascending: true });

      if (!error && Array.isArray(data) && data.length > 0) {
        return data as Salle[];
      }
    } catch (err) {
      console.warn('[Store] Supabase listRooms fallback to memory:', getErrorMessage(err));
    }
  }

  return store.salles;
}

/**
 * Finds a room by its unique code (case-insensitive).
 */
export async function findRoomByCode(code: string): Promise<Salle | null> {
  if (!code || typeof code !== 'string') return null;
  const normalized = code.trim().toUpperCase();
  const rooms = await listRooms();
  return rooms.find((room) => room.code.toUpperCase() === normalized) || null;
}

/**
 * Checks whether an idempotency key has already been processed for PROGRES.
 */
export function hasIdempotencyKey(key: string): boolean {
  return store.progresIdempotencyKeys.has(key);
}

/**
 * Records a PROGRES idempotency key.
 */
export function recordIdempotencyKey(key: string): void {
  store.progresIdempotencyKeys.add(key);
}

/**
 * Returns a copy of the current chaos toggle state.
 */
export function getChaosState(): ChaosState {
  return { ...store.chaosState };
}

/**
 * Updates chaos simulation booleans.
 */
export function setChaosState(updates: Partial<ChaosState> = {}): ChaosState {
  if (typeof updates.r13Offline === 'boolean') {
    store.chaosState.r13Offline = updates.r13Offline;
  }
  if (typeof updates.progresOffline === 'boolean') {
    store.chaosState.progresOffline = updates.progresOffline;
  }
  return getChaosState();
}

/**
 * Returns all module IDs a student is enrolled in via inscriptions_etudiants -> module_groupes.
 */
export async function getStudentModuleIds(studentId: string): Promise<string[]> {
  const groupIds = await getUserGroupIds(studentId);
  if (groupIds.length === 0) return [];

  if (isSupabaseActive() && supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin
        .from('module_groupes')
        .select('module_id')
        .in('groupe_id', groupIds);

      if (!error && Array.isArray(data)) {
        return Array.from(new Set(data.map((row: { module_id: string }) => row.module_id)));
      }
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

/**
 * Checks whether a student is enrolled in a given module.
 */
export async function isStudentEnrolledInModule(
  studentId: string,
  moduleId: string
): Promise<boolean> {
  const enrolledModuleIds = await getStudentModuleIds(studentId);
  return enrolledModuleIds.includes(moduleId);
}

/**
 * Returns all Chef de Département (N1) users, optionally scoped to a department.
 */
export async function getChefDeptUsers(departementId?: string | null): Promise<Utilisateur[]> {
  if (isSupabaseActive() && supabaseAdmin) {
    try {
      let query = supabaseAdmin.from('utilisateurs').select('*').eq('role', ROLES.N1_CHEF_DEPT);
      if (departementId) {
        query = query.eq('departement_id', departementId);
      }
      const { data, error } = await query;
      if (!error && Array.isArray(data) && data.length > 0) {
        return data as Utilisateur[];
      }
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
