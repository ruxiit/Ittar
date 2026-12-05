import bcrypt from 'bcryptjs';
import {
  generateSemesterOccurrenceDates,
  parseSlotToMinutes,
} from '../config/timetable.constants.js';
import type {
  AbsenceEnseignant,
  AffectationCharge,
  AttributionSalle,
  AuditLog,
  CalendrierUniversitaire,
  CampagneVoeux,
  DelegationRecord,
  DemandeRattrapage,
  Departement,
  EmploiDuTemps,
  Faculte,
  GrilleHoraire,
  Groupe,
  InscriptionDette,
  InscriptionEtudiant,
  Justificatif,
  Module,
  ModuleEnseignant,
  ModuleGroupe,
  Notification,
  ParametreDepartement,
  Presence,
  PrivateFileEntry,
  Ressource,
  RessourceVersion,
  Role,
  Salle,
  Seance,
  SeanceOccurrence,
  Section,
  Semestre,
  SemestreModule,
  SemestreSection,
  SessionQR,
  Utilisateur,
  VoeuEnseignant,
} from '../types/domain.js';

export function deterministicUuid(group: number, index: number): string {
  const g = String(group).padStart(8, '0');
  const i = String(index).padStart(12, '0');
  return `${g}-0000-4000-8000-${i}`;
}

export const ROLES: Record<Role, Role> = {
  A1_ETUDIANT: 'A1_ETUDIANT',
  A2_ENSEIGNANT: 'A2_ENSEIGNANT',
  A3_ATS: 'A3_ATS',
  R2_ADJOINT: 'R2_ADJOINT',
  N1_CHEF_DEPT: 'N1_CHEF_DEPT',
  N2_DOYEN: 'N2_DOYEN',
  N3_RECTORAT: 'N3_RECTORAT',
};

export const DEMO_PASSWORD = 'Ittar2026!';
export const ANNEE_UNIVERSITAIRE = '2026-2027';
export const SEMESTER_START_DATE = '2026-09-19';
export const SEMESTER_END_DATE = '2026-12-24';

export interface DemoDataset {
  facultes: Faculte[];
  departements: Departement[];
  sections: Section[];
  groupes: Groupe[];
  utilisateurs: Utilisateur[];
  etudiant_groupes: InscriptionEtudiant[];
  semestres: Semestre[];
  semestre_modules: SemestreModule[];
  semestre_sections: SemestreSection[];
  modules: Module[];
  module_enseignants: ModuleEnseignant[];
  module_groupes: ModuleGroupe[];
  salles: Salle[];
  emplois_du_temps: EmploiDuTemps[];
  seances: Seance[];
  seance_occurrences: SeanceOccurrence[];
  demandes_rattrapage: DemandeRattrapage[];
  sessions_qr: SessionQR[];
  presences: Presence[];
  justificatifs: Justificatif[];
  ressources: Ressource[];
  ressource_versions: RessourceVersion[];
  privateFiles: Map<string, PrivateFileEntry>;
  audit_logs: AuditLog[];
  notifications: Notification[];
  calendrier_universitaire: CalendrierUniversitaire;
  attributions_salles: AttributionSalle[];
  grilles_horaires: GrilleHoraire[];
  parametres_departement: ParametreDepartement[];
  inscriptions_dettes: InscriptionDette[];
  campagnes_voeux: CampagneVoeux[];
  voeux: VoeuEnseignant[];
  affectations: AffectationCharge[];
  absences_enseignants: AbsenceEnseignant[];
  delegations: DelegationRecord[];
}

export function createDemoDataset(passwordRounds = 8, includeDefaultWishes = false): DemoDataset {
  const passwordHash = bcrypt.hashSync(DEMO_PASSWORD, passwordRounds);

  // 1. Faculties (8 faculties per CDC v2 referentiel)
  const FACULTE_ID = deterministicUuid(1, 1);
  const facultes: Faculte[] = [
    {
      id: FACULTE_ID,
      code: 'FSI',
      nom: 'Faculté de Technologie',
      universite: 'Université Badji Mokhtar - Annaba (UBMA)',
    },
    { id: deterministicUuid(1, 2), code: 'FS', nom: 'Faculté des Sciences', universite: 'UBMA' },
    { id: deterministicUuid(1, 3), code: 'FSI-MED', nom: 'Faculté de Médecine', universite: 'UBMA' },
    { id: deterministicUuid(1, 4), code: 'FDSP', nom: 'Faculté de Droit et Sciences Politiques', universite: 'UBMA' },
    { id: deterministicUuid(1, 5), code: 'FSECG', nom: 'Faculté des Sciences Économiques et Gestion', universite: 'UBMA' },
    { id: deterministicUuid(1, 6), code: 'FLSH', nom: 'Faculté des Lettres et Sciences Humaines', universite: 'UBMA' },
    { id: deterministicUuid(1, 7), code: 'FST', nom: 'Faculté des Sciences de la Terre', universite: 'UBMA' },
    { id: deterministicUuid(1, 8), code: 'FSI-ENG', nom: "Faculté des Sciences de l'Ingénieur", universite: 'UBMA' },
  ];

  // 2. Departments (FSI: INFO & MATH; FS: PHYS & CHIM)
  const DEPT_INFO_ID = deterministicUuid(2, 1);
  const DEPT_MATH_ID = deterministicUuid(2, 2);
  const DEPT_PHYS_ID = deterministicUuid(2, 3);
  const DEPT_CHIM_ID = deterministicUuid(2, 4);
  const departements: Departement[] = [
    { id: DEPT_INFO_ID, faculte_id: FACULTE_ID, code: 'INFO', nom: 'Informatique' },
    { id: DEPT_MATH_ID, faculte_id: FACULTE_ID, code: 'MATH', nom: 'Mathématiques' },
    { id: DEPT_PHYS_ID, faculte_id: deterministicUuid(1, 2), code: 'PHYS', nom: 'Physique' },
    { id: DEPT_CHIM_ID, faculte_id: deterministicUuid(1, 2), code: 'CHIM', nom: 'Chimie' },
  ];

  // 3. Sections (L3 Info has 2 sections; L3 Math, L3 Phys, L3 Chim have 1 section each)
  const SEC_INFO_A_ID = deterministicUuid(20, 1);
  const SEC_INFO_B_ID = deterministicUuid(20, 2);
  const SEC_MATH_A_ID = deterministicUuid(20, 3);
  const SEC_IA_A_ID = deterministicUuid(20, 4);
  const SEC_PHYS_A_ID = deterministicUuid(20, 5);
  const SEC_CHIM_A_ID = deterministicUuid(20, 6);
  const sections: Section[] = [
    {
      id: SEC_INFO_A_ID,
      departement_id: DEPT_INFO_ID,
      code: 'SEC-INFO-A',
      nom: 'Section A — L3 Informatique',
      filiere: 'Informatique',
      niveau: 'L3',
      annee_universitaire: ANNEE_UNIVERSITAIRE,
    },
    {
      id: SEC_INFO_B_ID,
      departement_id: DEPT_INFO_ID,
      code: 'SEC-INFO-B',
      nom: 'Section B — L3 Informatique',
      filiere: 'Informatique',
      niveau: 'L3',
      annee_universitaire: ANNEE_UNIVERSITAIRE,
    },
    {
      id: SEC_MATH_A_ID,
      departement_id: DEPT_MATH_ID,
      code: 'SEC-MATH-A',
      nom: 'Section A — L3 Mathématiques',
      filiere: 'Mathématiques',
      niveau: 'L3',
      annee_universitaire: ANNEE_UNIVERSITAIRE,
    },
    {
      id: SEC_IA_A_ID,
      departement_id: DEPT_INFO_ID,
      code: 'SEC-IA-A',
      nom: 'Section A — L1 Intelligence Artificielle',
      filiere: 'Intelligence Artificielle',
      niveau: 'L1',
      annee_universitaire: ANNEE_UNIVERSITAIRE,
    },
    {
      id: SEC_PHYS_A_ID,
      departement_id: DEPT_PHYS_ID,
      code: 'SEC-PHYS-A',
      nom: 'Section A — L3 Physique',
      filiere: 'Physique',
      niveau: 'L3',
      annee_universitaire: ANNEE_UNIVERSITAIRE,
    },
    {
      id: SEC_CHIM_A_ID,
      departement_id: DEPT_CHIM_ID,
      code: 'SEC-CHIM-A',
      nom: 'Section A — L3 Chimie',
      filiere: 'Chimie',
      niveau: 'L3',
      annee_universitaire: ANNEE_UNIVERSITAIRE,
    },
  ];

  // 4. Groups inside Sections (Algerian university naming: F05..F07 for Sec A, N07..N09 for Sec B)
  const GRP_INFO_G1_ID = deterministicUuid(3, 1);
  const GRP_INFO_G2_ID = deterministicUuid(3, 2);
  const GRP_MATH_G1_ID = deterministicUuid(3, 3);
  const GRP_INFO_G3_ID = deterministicUuid(3, 4);
  const GRP_INFO_G4_ID = deterministicUuid(3, 5);
  const GRP_INFO_G5_ID = deterministicUuid(3, 6);
  const GRP_INFO_G6_ID = deterministicUuid(3, 7);
  const GRP_IA_G1_ID = deterministicUuid(3, 8);
  const GRP_IA_G2_ID = deterministicUuid(3, 9);
  const groupes: Groupe[] = [
    {
      id: GRP_INFO_G1_ID,
      departement_id: DEPT_INFO_ID,
      section_id: SEC_INFO_A_ID,
      section: 'SEC-INFO-A',
      filiere: 'Informatique',
      code: 'F05',
      nom: 'Groupe F05 — Section A (L3 Info)',
      niveau: 'L3',
      annee_universitaire: ANNEE_UNIVERSITAIRE,
      effectif_max: 30,
    },
    {
      id: GRP_INFO_G2_ID,
      departement_id: DEPT_INFO_ID,
      section_id: SEC_INFO_A_ID,
      section: 'SEC-INFO-A',
      filiere: 'Informatique',
      code: 'F06',
      nom: 'Groupe F06 — Section A (L3 Info)',
      niveau: 'L3',
      annee_universitaire: ANNEE_UNIVERSITAIRE,
      effectif_max: 30,
    },
    {
      id: GRP_INFO_G4_ID,
      departement_id: DEPT_INFO_ID,
      section_id: SEC_INFO_A_ID,
      section: 'SEC-INFO-A',
      filiere: 'Informatique',
      code: 'F07',
      nom: 'Groupe F07 — Section A (L3 Info)',
      niveau: 'L3',
      annee_universitaire: ANNEE_UNIVERSITAIRE,
      effectif_max: 30,
    },
    {
      id: GRP_INFO_G3_ID,
      departement_id: DEPT_INFO_ID,
      section_id: SEC_INFO_B_ID,
      section: 'SEC-INFO-B',
      filiere: 'Informatique',
      code: 'N07',
      nom: 'Groupe N07 — Section B (L3 Info)',
      niveau: 'L3',
      annee_universitaire: ANNEE_UNIVERSITAIRE,
      effectif_max: 30,
    },
    {
      id: GRP_INFO_G5_ID,
      departement_id: DEPT_INFO_ID,
      section_id: SEC_INFO_B_ID,
      section: 'SEC-INFO-B',
      filiere: 'Informatique',
      code: 'N08',
      nom: 'Groupe N08 — Section B (L3 Info)',
      niveau: 'L3',
      annee_universitaire: ANNEE_UNIVERSITAIRE,
      effectif_max: 30,
    },
    {
      id: GRP_INFO_G6_ID,
      departement_id: DEPT_INFO_ID,
      section_id: SEC_INFO_B_ID,
      section: 'SEC-INFO-B',
      filiere: 'Informatique',
      code: 'N09',
      nom: 'Groupe N09 — Section B (L3 Info)',
      niveau: 'L3',
      annee_universitaire: ANNEE_UNIVERSITAIRE,
      effectif_max: 30,
    },
    {
      id: GRP_MATH_G1_ID,
      departement_id: DEPT_MATH_ID,
      section_id: SEC_MATH_A_ID,
      section: 'SEC-MATH-A',
      filiere: 'Mathématiques',
      code: 'M03',
      nom: 'Groupe M03 — Section A (L3 Math)',
      niveau: 'L3',
      annee_universitaire: ANNEE_UNIVERSITAIRE,
      effectif_max: 30,
    },
    {
      id: GRP_IA_G1_ID,
      departement_id: DEPT_INFO_ID,
      section_id: SEC_IA_A_ID,
      section: 'SEC-IA-A',
      filiere: 'Intelligence Artificielle',
      code: 'IA-G1',
      nom: 'Groupe IA-G1 — Section A (L1 IA)',
      niveau: 'L1',
      annee_universitaire: ANNEE_UNIVERSITAIRE,
      effectif_max: 30,
    },
    {
      id: GRP_IA_G2_ID,
      departement_id: DEPT_INFO_ID,
      section_id: SEC_IA_A_ID,
      section: 'SEC-IA-A',
      filiere: 'Intelligence Artificielle',
      code: 'IA-G2',
      nom: 'Groupe IA-G2 — Section A (L1 IA)',
      niveau: 'L1',
      annee_universitaire: ANNEE_UNIVERSITAIRE,
      effectif_max: 30,
    },
  ];

  // 5. Users: Students + 8 Teachers + Staff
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

  function seedStudentGroup(
    groupId: string,
    departementId: string,
    groupTag: string,
    count: number,
    startOffset: number,
    fixedFirst: { email: string; firstName: string; lastName: string } | null
  ): void {
    for (let i = 0; i < count; i += 1) {
      const seq = startOffset + i;
      const id = deterministicUuid(4, seq);
      const isFixed = i === 0 && fixedFirst !== null;
      const prenom = isFixed && fixedFirst
        ? fixedFirst.firstName
        : FIRST_NAMES[(seq - 1) % FIRST_NAMES.length];
      const nom = isFixed && fixedFirst
        ? fixedFirst.lastName
        : LAST_NAMES[(seq + i * 3) % LAST_NAMES.length];
      const email = isFixed && fixedFirst
        ? fixedFirst.email
        : `etudiant.${groupTag}.${String(i + 1).padStart(2, '0')}@ubma.dz`;

      utilisateurs.push({
        id,
        email,
        password_hash: passwordHash,
        mot_de_passe_hash: passwordHash,
        prenom,
        nom,
        nom_complet: `${prenom} ${nom}`,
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
        annee_universitaire: ANNEE_UNIVERSITAIRE,
      });
    }
  }

  seedStudentGroup(GRP_INFO_G1_ID, DEPT_INFO_ID, 'g1', 30, 1, {
    email: 'etudiant.g1@ubma.dz',
    firstName: 'Amine',
    lastName: 'Benali',
  });
  seedStudentGroup(GRP_INFO_G2_ID, DEPT_INFO_ID, 'g2', 30, 31, {
    email: 'etudiant.g2@ubma.dz',
    firstName: 'Sara',
    lastName: 'Mansouri',
  });
  seedStudentGroup(GRP_MATH_G1_ID, DEPT_MATH_ID, 'math', 30, 61, null);
  seedStudentGroup(GRP_INFO_G3_ID, DEPT_INFO_ID, 'g3', 15, 91, {
    email: 'etudiant.g3@ubma.dz',
    firstName: 'Yacine',
    lastName: 'Khelifi',
  });
  seedStudentGroup(GRP_INFO_G4_ID, DEPT_INFO_ID, 'f07', 10, 106, null);
  seedStudentGroup(GRP_INFO_G5_ID, DEPT_INFO_ID, 'n08', 10, 116, null);
  seedStudentGroup(GRP_INFO_G6_ID, DEPT_INFO_ID, 'n09', 10, 126, null);

  // Also enroll demo Student 1 (etudiant.g1) and Student 2 (etudiant.g2) in the AI section (SEC-IA-A)
  etudiant_groupes.push(
    {
      id: deterministicUuid(5, 901),
      etudiant_id: deterministicUuid(4, 1),
      groupe_id: GRP_IA_G1_ID,
      annee_universitaire: ANNEE_UNIVERSITAIRE,
    },
    {
      id: deterministicUuid(5, 902),
      etudiant_id: deterministicUuid(4, 31),
      groupe_id: GRP_IA_G2_ID,
      annee_universitaire: ANNEE_UNIVERSITAIRE,
    }
  );

  // 8 Permanent Teachers (teacherIds[5] teaches across INFO & MATH) + 2 Vacataires
  const TEACHERS_SEED = [
    { email: 'prof.algo@ubma.dz', prenom: 'Kamel', nom: 'Bouzid', nom_complet: 'Dr. Kamel Bouzid', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Algorithmique', statut_enseignant: 'PERMANENT' as const, grade: 'MCA' as const },
    { email: 'prof.bdd@ubma.dz', prenom: 'Nadia', nom: 'Khelifi', nom_complet: 'Dr. Nadia Khelifi', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Bases de Données', statut_enseignant: 'PERMANENT' as const, grade: 'MCB' as const },
    { email: 'prof.sys@ubma.dz', prenom: 'Mourad', nom: 'Zerrouki', nom_complet: 'Dr. Mourad Zerrouki', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Systèmes', statut_enseignant: 'PERMANENT' as const, grade: 'MCB' as const },
    { email: 'prof.res@ubma.dz', prenom: 'Samira', nom: 'Brahimi', nom_complet: 'Dr. Samira Brahimi', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Réseaux', statut_enseignant: 'PERMANENT' as const, grade: 'MAA' as const, peut_assurer_cm_exception: true },
    { email: 'prof.ia@ubma.dz', prenom: 'Farid', nom: 'Haddad', nom_complet: 'Pr. Farid Haddad', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Intelligence Artificielle', statut_enseignant: 'PERMANENT' as const, grade: 'PR' as const, peut_assurer_cm_exception: false },
    { email: 'prof.gl@ubma.dz', prenom: 'Leila', nom: 'Messaoudi', nom_complet: 'Dr. Leila Messaoudi', departement_id: DEPT_INFO_ID, departement_secondaire_id: DEPT_MATH_ID, specialite: 'Algorithmique', statut_enseignant: 'PERMANENT' as const, grade: 'MCB' as const, peut_assurer_cm_exception: false },
    { email: 'prof.analyse@ubma.dz', prenom: 'Rachid', nom: 'Toumi', nom_complet: 'Pr. Rachid Toumi', departement_id: DEPT_MATH_ID, departement_secondaire_id: null as string | null, specialite: 'Analyse Numérique', statut_enseignant: 'PERMANENT' as const, grade: 'PR' as const, peut_assurer_cm_exception: false },
    { email: 'prof.proba@ubma.dz', prenom: 'Houda', nom: 'Belkacem', nom_complet: 'Dr. Houda Belkacem', departement_id: DEPT_MATH_ID, departement_secondaire_id: null as string | null, specialite: 'Probabilités', statut_enseignant: 'PERMANENT' as const, grade: 'MCA' as const, peut_assurer_cm_exception: false },
    { email: 'vac.info@ubma.dz', prenom: 'Youssef', nom: 'Guendouz', nom_complet: 'M. Youssef Guendouz (Vacataire)', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Réseaux', statut_enseignant: 'VACATAIRE' as const, grade: 'VACATAIRE' as const, peut_assurer_cm_exception: false },
    { email: 'vac.math@ubma.dz', prenom: 'Amira', nom: 'Ferhat', nom_complet: 'Mme Amira Ferhat (Vacataire)', departement_id: DEPT_MATH_ID, departement_secondaire_id: null as string | null, specialite: 'Analyse Numérique', statut_enseignant: 'VACATAIRE' as const, grade: 'VACATAIRE' as const, peut_assurer_cm_exception: false },
    { email: 'mab.info@ubma.dz', prenom: 'Karim', nom: 'Mansouri', nom_complet: 'M. Karim Mansouri (MAB)', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Algorithmique', statut_enseignant: 'PERMANENT' as const, grade: 'MAB' as const, peut_assurer_cm_exception: false },
    { email: 'maa.algo@ubma.dz', prenom: 'Salima', nom: 'Boudjemaa', nom_complet: 'Mme Salima Boudjemaa (MAA)', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Algorithmique', statut_enseignant: 'PERMANENT' as const, grade: 'MAA' as const, peut_assurer_cm_exception: false },
    // Expanded Large University Mock Teachers (indices 12..31)
    { email: 'prof.ai1@ubma.dz', prenom: 'Nabil', nom: 'Bouchareb', nom_complet: 'Pr. Nabil Bouchareb', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Intelligence Artificielle', statut_enseignant: 'PERMANENT' as const, grade: 'PR' as const, peut_assurer_cm_exception: false },
    { email: 'prof.ai2@ubma.dz', prenom: 'Meriem', nom: 'Chouiter', nom_complet: 'Dr. Meriem Chouiter', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Intelligence Artificielle', statut_enseignant: 'PERMANENT' as const, grade: 'MCA' as const, peut_assurer_cm_exception: false },
    { email: 'prof.ai3@ubma.dz', prenom: 'Walid', nom: 'Benmerabet', nom_complet: 'Dr. Walid Benmerabet', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Intelligence Artificielle', statut_enseignant: 'PERMANENT' as const, grade: 'MCB' as const, peut_assurer_cm_exception: false },
    { email: 'prof.ai4@ubma.dz', prenom: 'Rania', nom: 'Kherroubi', nom_complet: 'Mme Rania Kherroubi', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Intelligence Artificielle', statut_enseignant: 'PERMANENT' as const, grade: 'MAA' as const, peut_assurer_cm_exception: true },
    { email: 'prof.ai5@ubma.dz', prenom: 'Sofiane', nom: 'Chekkal', nom_complet: 'M. Sofiane Chekkal', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Intelligence Artificielle', statut_enseignant: 'PERMANENT' as const, grade: 'MAB' as const, peut_assurer_cm_exception: false },
    { email: 'vac.ai1@ubma.dz', prenom: 'Imane', nom: 'Djeffal', nom_complet: 'Mme Imane Djeffal (Vacataire)', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Intelligence Artificielle', statut_enseignant: 'VACATAIRE' as const, grade: 'VACATAIRE' as const, peut_assurer_cm_exception: false },
    { email: 'prof.algo2@ubma.dz', prenom: 'Tarek', nom: 'Merabtene', nom_complet: 'Dr. Tarek Merabtene', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Algorithmique', statut_enseignant: 'PERMANENT' as const, grade: 'MCA' as const, peut_assurer_cm_exception: false },
    { email: 'prof.algo3@ubma.dz', prenom: 'Asma', nom: 'Larbi', nom_complet: 'Dr. Asma Larbi', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Algorithmique', statut_enseignant: 'PERMANENT' as const, grade: 'MCB' as const, peut_assurer_cm_exception: false },
    { email: 'prof.algo4@ubma.dz', prenom: 'Hichem', nom: 'Drici', nom_complet: 'M. Hichem Drici', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Algorithmique', statut_enseignant: 'PERMANENT' as const, grade: 'MAA' as const, peut_assurer_cm_exception: false },
    { email: 'prof.sys2@ubma.dz', prenom: 'Adel', nom: 'Belaid', nom_complet: 'Dr. Adel Belaid', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Systèmes', statut_enseignant: 'PERMANENT' as const, grade: 'MCA' as const, peut_assurer_cm_exception: false },
    { email: 'prof.sys3@ubma.dz', prenom: 'Kenza', nom: 'Fodil', nom_complet: 'Mme Kenza Fodil', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Systèmes', statut_enseignant: 'PERMANENT' as const, grade: 'MAA' as const, peut_assurer_cm_exception: true },
    { email: 'prof.sys4@ubma.dz', prenom: 'Oussama', nom: 'Guezzane', nom_complet: 'M. Oussama Guezzane', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Systèmes', statut_enseignant: 'PERMANENT' as const, grade: 'MAB' as const, peut_assurer_cm_exception: false },
    { email: 'prof.bdd2@ubma.dz', prenom: 'Lynda', nom: 'Hamidi', nom_complet: 'Dr. Lynda Hamidi', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Bases de Données', statut_enseignant: 'PERMANENT' as const, grade: 'MCA' as const, peut_assurer_cm_exception: false },
    { email: 'prof.bdd3@ubma.dz', prenom: 'Bilal', nom: 'Ait Ali', nom_complet: 'M. Bilal Ait Ali', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Bases de Données', statut_enseignant: 'PERMANENT' as const, grade: 'MAA' as const, peut_assurer_cm_exception: false },
    { email: 'prof.res2@ubma.dz', prenom: 'Yassine', nom: 'Boukhari', nom_complet: 'Dr. Yassine Boukhari', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Réseaux', statut_enseignant: 'PERMANENT' as const, grade: 'MCA' as const, peut_assurer_cm_exception: false },
    { email: 'prof.res3@ubma.dz', prenom: 'Souad', nom: 'Taleb', nom_complet: 'Dr. Souad Taleb', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Réseaux', statut_enseignant: 'PERMANENT' as const, grade: 'MCB' as const, peut_assurer_cm_exception: false },
    { email: 'prof.gl2@ubma.dz', prenom: 'Mehdi', nom: 'Meziani', nom_complet: 'Pr. Mehdi Meziani', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Génie Logiciel', statut_enseignant: 'PERMANENT' as const, grade: 'PR' as const, peut_assurer_cm_exception: false },
    { email: 'prof.gl3@ubma.dz', prenom: 'Nesrine', nom: 'Amrane', nom_complet: 'Dr. Nesrine Amrane', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Génie Logiciel', statut_enseignant: 'PERMANENT' as const, grade: 'MCB' as const, peut_assurer_cm_exception: false },
    { email: 'prof.mathia1@ubma.dz', prenom: 'Samir', nom: 'Boudiaf', nom_complet: 'Pr. Samir Boudiaf', departement_id: DEPT_INFO_ID, departement_secondaire_id: DEPT_MATH_ID, specialite: 'Mathématiques IA', statut_enseignant: 'PERMANENT' as const, grade: 'PR' as const, peut_assurer_cm_exception: false },
    { email: 'prof.mathia2@ubma.dz', prenom: 'Ines', nom: 'Khellaf', nom_complet: 'Dr. Ines Khellaf', departement_id: DEPT_INFO_ID, departement_secondaire_id: DEPT_MATH_ID, specialite: 'Mathématiques IA', statut_enseignant: 'PERMANENT' as const, grade: 'MAA' as const, peut_assurer_cm_exception: false },
  ];

  const teacherIds: string[] = [];
  TEACHERS_SEED.forEach((t, idx) => {
    const id = deterministicUuid(6, idx + 1);
    teacherIds.push(id);
    utilisateurs.push({
      id,
      email: t.email,
      password_hash: passwordHash,
      mot_de_passe_hash: passwordHash,
      prenom: t.prenom,
      nom: t.nom,
      nom_complet: t.nom_complet,
      role: ROLES.A2_ENSEIGNANT,
      matricule: t.statut_enseignant === 'VACATAIRE'
        ? `VAC-2026-${String(idx + 1).padStart(3, '0')}`
        : `ENS-2026-${String(idx + 1).padStart(3, '0')}`,
      departement_id: t.departement_id,
      departement_secondaire_id: t.departement_secondaire_id,
      faculte_id: FACULTE_ID,
      specialite: t.specialite,
      statut_enseignant: t.statut_enseignant,
      grade: t.grade,
      peut_assurer_cm_exception: t.peut_assurer_cm_exception ?? false,
      actif: true,
    });
  });

  // Staff accounts
  const ATS_ID = deterministicUuid(7, 1);
  const CHEF_DEPT_ID = deterministicUuid(7, 2);
  const DOYEN_ID = deterministicUuid(7, 3);
  const RECTORAT_ID = deterministicUuid(7, 4);
  const CHEF_MATH_ID = deterministicUuid(7, 5);
  const ADJOINT_ID = deterministicUuid(7, 6);
  const DOYEN_FS_ID = deterministicUuid(7, 7);
  const PROF_PHYS_ID = deterministicUuid(6, 20);
  const PROF_CHIM_ID = deterministicUuid(6, 21);

  utilisateurs.push(
    {
      id: ATS_ID,
      email: 'ats@ubma.dz',
      password_hash: passwordHash,
      mot_de_passe_hash: passwordHash,
      prenom: 'Hakim',
      nom: 'Saadi',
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
      password_hash: passwordHash,
      mot_de_passe_hash: passwordHash,
      prenom: 'Abdelkrim',
      nom: 'Rahmani',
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
      password_hash: passwordHash,
      mot_de_passe_hash: passwordHash,
      prenom: 'Noureddine',
      nom: 'Meziane',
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
      password_hash: passwordHash,
      mot_de_passe_hash: passwordHash,
      prenom: 'Direction',
      nom: 'Pédagogie',
      nom_complet: 'Direction Générale Pédagogie UBMA',
      role: ROLES.N3_RECTORAT,
      matricule: 'RECT-UBMA-001',
      departement_id: null,
      faculte_id: null,
      actif: true,
    },
    {
      id: CHEF_MATH_ID,
      email: 'chef.math@ubma.dz',
      password_hash: passwordHash,
      mot_de_passe_hash: passwordHash,
      prenom: 'Salim',
      nom: 'Benabdallah',
      nom_complet: 'Pr. Salim Benabdallah',
      role: ROLES.N1_CHEF_DEPT,
      matricule: 'CHEF-MATH-001',
      departement_id: DEPT_MATH_ID,
      faculte_id: FACULTE_ID,
      actif: true,
    },
    {
      id: ADJOINT_ID,
      email: 'adjoint@ubma.dz',
      password_hash: passwordHash,
      mot_de_passe_hash: passwordHash,
      prenom: 'Kamel',
      nom: 'Bouzid',
      nom_complet: 'Dr. Kamel Bouzid (Adjoint Pédagogie R2)',
      role: ROLES.R2_ADJOINT,
      matricule: 'R2-ADJ-001',
      departement_id: null,
      faculte_id: FACULTE_ID,
      actif: true,
    },
    {
      id: DOYEN_FS_ID,
      email: 'doyen.sciences@ubma.dz',
      password_hash: passwordHash,
      mot_de_passe_hash: passwordHash,
      prenom: 'Mourad',
      nom: 'Khelifa',
      nom_complet: 'Pr. Mourad Khelifa',
      role: ROLES.N2_DOYEN,
      matricule: 'DOYEN-FS-001',
      departement_id: null,
      faculte_id: deterministicUuid(1, 2),
      actif: true,
    },
    {
      id: PROF_PHYS_ID,
      email: 'prof.phys@ubma.dz',
      password_hash: passwordHash,
      mot_de_passe_hash: passwordHash,
      prenom: 'Farid',
      nom: 'Ziani',
      nom_complet: 'Pr. Farid Ziani',
      role: ROLES.A2_ENSEIGNANT,
      matricule: 'ENS-PHYS-001',
      departement_id: DEPT_PHYS_ID,
      faculte_id: deterministicUuid(1, 2),
      specialite: 'Physique Quantique',
      grade: 'PR',
      statut_enseignant: 'PERMANENT',
      actif: true,
    },
    {
      id: PROF_CHIM_ID,
      email: 'prof.chim@ubma.dz',
      password_hash: passwordHash,
      mot_de_passe_hash: passwordHash,
      prenom: 'Samira',
      nom: 'Hamidi',
      nom_complet: 'Dr. Samira Hamidi',
      role: ROLES.A2_ENSEIGNANT,
      matricule: 'ENS-CHIM-001',
      departement_id: DEPT_CHIM_ID,
      faculte_id: deterministicUuid(1, 2),
      specialite: 'Chimie Organique',
      grade: 'MCA',
      statut_enseignant: 'PERMANENT',
      actif: true,
    }
  );

  // 6. Modules (with CM / TD / TP capabilities & strict specialty domain)
  const modules: Module[] = [
    {
      id: deterministicUuid(8, 1),
      code: 'ALGO3',
      nom: 'Algorithmique et Structures de Données 3',
      intitule: 'Algorithmique et Structures de Données 3',
      departement_id: DEPT_INFO_ID,
      enseignant_id: teacherIds[0],
      responsable_id: teacherIds[0],
      niveau: 'L3',
      specialite: 'Algorithmique',
      semestre: 'S5',
      coefficient: 3,
      credits: 6,
      seuil_absence_pct: 20,
      has_cm: true,
      has_td: true,
      has_tp: true,
      volume_cm: 21,
      volume_td: 21,
      volume_tp: 21,
    },
    {
      id: deterministicUuid(8, 2),
      code: 'BDD2',
      nom: 'Bases de Données Avancées',
      intitule: 'Bases de Données Avancées',
      departement_id: DEPT_INFO_ID,
      enseignant_id: teacherIds[1],
      responsable_id: teacherIds[1],
      niveau: 'L3',
      specialite: 'Bases de Données',
      semestre: 'S5',
      coefficient: 3,
      credits: 6,
      seuil_absence_pct: 20,
      has_cm: true,
      has_td: true,
      has_tp: true,
      volume_cm: 21,
      volume_td: 21,
      volume_tp: 21,
    },
    {
      id: deterministicUuid(8, 3),
      code: 'SYS2',
      nom: "Systèmes d'Exploitation 2",
      intitule: "Systèmes d'Exploitation 2",
      departement_id: DEPT_INFO_ID,
      enseignant_id: teacherIds[2],
      responsable_id: teacherIds[2],
      niveau: 'L3',
      specialite: 'Systèmes',
      semestre: 'S5',
      coefficient: 2,
      credits: 4,
      seuil_absence_pct: 20,
      has_cm: true,
      has_td: true,
      has_tp: false,
      volume_cm: 21,
      volume_td: 21,
      volume_tp: 0,
    },
    {
      id: deterministicUuid(8, 4),
      code: 'RES1',
      nom: 'Réseaux et Protocoles',
      intitule: 'Réseaux et Protocoles',
      departement_id: DEPT_INFO_ID,
      enseignant_id: teacherIds[3],
      responsable_id: teacherIds[3],
      niveau: 'L3',
      specialite: 'Réseaux',
      semestre: 'S5',
      coefficient: 2,
      credits: 4,
      seuil_absence_pct: 20,
      has_cm: true,
      has_td: false,
      has_tp: true,
      volume_cm: 21,
      volume_td: 0,
      volume_tp: 21,
    },
    {
      id: deterministicUuid(8, 5),
      code: 'ANA3',
      nom: 'Analyse Numérique 3',
      intitule: 'Analyse Numérique 3',
      departement_id: DEPT_MATH_ID,
      enseignant_id: teacherIds[6],
      responsable_id: teacherIds[6],
      niveau: 'L3',
      specialite: 'Analyse Numérique',
      semestre: 'S5',
      coefficient: 3,
      credits: 6,
      seuil_absence_pct: 20,
      has_cm: true,
      has_td: true,
      has_tp: false,
      volume_cm: 21,
      volume_td: 21,
      volume_tp: 0,
    },
    {
      id: deterministicUuid(8, 6),
      code: 'PROB2',
      nom: 'Probabilités et Statistiques 2',
      intitule: 'Probabilités et Statistiques 2',
      departement_id: DEPT_MATH_ID,
      enseignant_id: teacherIds[7],
      responsable_id: teacherIds[7],
      niveau: 'L3',
      specialite: 'Probabilités',
      semestre: 'S5',
      coefficient: 2,
      credits: 4,
      seuil_absence_pct: 20,
      has_cm: true,
      has_td: true,
      has_tp: false,
      volume_cm: 21,
      volume_td: 21,
      volume_tp: 0,
    },
    // Expanded Modules (indices 6..19): S1 Intelligence Artificielle + L2/L3/M1 Info & IA
    {
      id: deterministicUuid(8, 7),
      code: 'ALGO1',
      nom: 'Algorithmique & Structures de Données 1',
      intitule: 'Algorithmique & Structures de Données 1',
      departement_id: DEPT_INFO_ID,
      enseignant_id: teacherIds[18],
      responsable_id: teacherIds[18],
      niveau: 'L1',
      specialite: 'Algorithmique',
      semestre: 'S1',
      coefficient: 4,
      credits: 6,
      seuil_absence_pct: 20,
      has_cm: true,
      has_td: true,
      has_tp: true,
      volume_cm: 21,
      volume_td: 21,
      volume_tp: 21,
    },
    {
      id: deterministicUuid(8, 8),
      code: 'PROG-PY',
      nom: "Programmation Python pour l'IA",
      intitule: "Programmation Python pour l'IA",
      departement_id: DEPT_INFO_ID,
      enseignant_id: teacherIds[12],
      responsable_id: teacherIds[12],
      niveau: 'L1',
      specialite: 'Intelligence Artificielle',
      semestre: 'S1',
      coefficient: 3,
      credits: 5,
      seuil_absence_pct: 20,
      has_cm: true,
      has_td: false,
      has_tp: true,
      volume_cm: 21,
      volume_td: 0,
      volume_tp: 21,
    },
    {
      id: deterministicUuid(8, 9),
      code: 'ARCHI1',
      nom: 'Architecture des Ordinateurs 1',
      intitule: 'Architecture des Ordinateurs 1',
      departement_id: DEPT_INFO_ID,
      enseignant_id: teacherIds[21],
      responsable_id: teacherIds[21],
      niveau: 'L1',
      specialite: 'Systèmes',
      semestre: 'S1',
      coefficient: 3,
      credits: 4,
      seuil_absence_pct: 20,
      has_cm: true,
      has_td: true,
      has_tp: false,
      volume_cm: 21,
      volume_td: 21,
      volume_tp: 0,
    },
    {
      id: deterministicUuid(8, 10),
      code: 'MATH-IA1',
      nom: "Algèbre & Analyse pour l'IA",
      intitule: "Algèbre & Analyse pour l'IA",
      departement_id: DEPT_INFO_ID,
      enseignant_id: teacherIds[30],
      responsable_id: teacherIds[30],
      niveau: 'L1',
      specialite: 'Mathématiques IA',
      semestre: 'S1',
      coefficient: 3,
      credits: 5,
      seuil_absence_pct: 20,
      has_cm: true,
      has_td: true,
      has_tp: false,
      volume_cm: 21,
      volume_td: 21,
      volume_tp: 0,
    },
    {
      id: deterministicUuid(8, 11),
      code: 'LOGIQUE',
      nom: 'Logique Mathématique & Raisonnement',
      intitule: 'Logique Mathématique & Raisonnement',
      departement_id: DEPT_INFO_ID,
      enseignant_id: teacherIds[13],
      responsable_id: teacherIds[13],
      niveau: 'L1',
      specialite: 'Intelligence Artificielle',
      semestre: 'S1',
      coefficient: 2,
      credits: 4,
      seuil_absence_pct: 20,
      has_cm: true,
      has_td: true,
      has_tp: false,
      volume_cm: 21,
      volume_td: 21,
      volume_tp: 0,
    },
    {
      id: deterministicUuid(8, 12),
      code: 'BDD1',
      nom: 'Fondements des Bases de Données',
      intitule: 'Fondements des Bases de Données',
      departement_id: DEPT_INFO_ID,
      enseignant_id: teacherIds[24],
      responsable_id: teacherIds[24],
      niveau: 'L1',
      specialite: 'Bases de Données',
      semestre: 'S1',
      coefficient: 3,
      credits: 5,
      seuil_absence_pct: 20,
      has_cm: true,
      has_td: true,
      has_tp: true,
      volume_cm: 21,
      volume_td: 21,
      volume_tp: 21,
    },
    {
      id: deterministicUuid(8, 13),
      code: 'ML1',
      nom: 'Apprentissage Automatique (Machine Learning)',
      intitule: 'Apprentissage Automatique (Machine Learning)',
      departement_id: DEPT_INFO_ID,
      enseignant_id: teacherIds[12],
      responsable_id: teacherIds[12],
      niveau: 'L3',
      specialite: 'Intelligence Artificielle',
      semestre: 'S5',
      coefficient: 4,
      credits: 6,
      seuil_absence_pct: 20,
      has_cm: true,
      has_td: true,
      has_tp: true,
      volume_cm: 21,
      volume_td: 21,
      volume_tp: 21,
    },
    {
      id: deterministicUuid(8, 14),
      code: 'DL1',
      nom: 'Réseaux de Neurones & Deep Learning',
      intitule: 'Réseaux de Neurones & Deep Learning',
      departement_id: DEPT_INFO_ID,
      enseignant_id: teacherIds[13],
      responsable_id: teacherIds[13],
      niveau: 'M1',
      specialite: 'Intelligence Artificielle',
      semestre: 'S1',
      coefficient: 4,
      credits: 6,
      seuil_absence_pct: 20,
      has_cm: true,
      has_td: false,
      has_tp: true,
      volume_cm: 21,
      volume_td: 0,
      volume_tp: 21,
    },
    {
      id: deterministicUuid(8, 15),
      code: 'NLP1',
      nom: 'Traitement Automatique du Langage',
      intitule: 'Traitement Automatique du Langage',
      departement_id: DEPT_INFO_ID,
      enseignant_id: teacherIds[14],
      responsable_id: teacherIds[14],
      niveau: 'M1',
      specialite: 'Intelligence Artificielle',
      semestre: 'S1',
      coefficient: 3,
      credits: 5,
      seuil_absence_pct: 20,
      has_cm: true,
      has_td: true,
      has_tp: true,
      volume_cm: 21,
      volume_td: 21,
      volume_tp: 21,
    },
    {
      id: deterministicUuid(8, 16),
      code: 'GL1',
      nom: 'Génie Logiciel & Modélisation UML',
      intitule: 'Génie Logiciel & Modélisation UML',
      departement_id: DEPT_INFO_ID,
      enseignant_id: teacherIds[28],
      responsable_id: teacherIds[28],
      niveau: 'L3',
      specialite: 'Génie Logiciel',
      semestre: 'S5',
      coefficient: 3,
      credits: 5,
      seuil_absence_pct: 20,
      has_cm: true,
      has_td: true,
      has_tp: true,
      volume_cm: 21,
      volume_td: 21,
      volume_tp: 21,
    },
    {
      id: deterministicUuid(8, 17),
      code: 'SEC-INFO',
      nom: 'Sécurité des Systèmes & Cryptographie',
      intitule: 'Sécurité des Systèmes & Cryptographie',
      departement_id: DEPT_INFO_ID,
      enseignant_id: teacherIds[26],
      responsable_id: teacherIds[26],
      niveau: 'M1',
      specialite: 'Réseaux',
      semestre: 'S1',
      coefficient: 3,
      credits: 5,
      seuil_absence_pct: 20,
      has_cm: true,
      has_td: true,
      has_tp: true,
      volume_cm: 21,
      volume_td: 21,
      volume_tp: 21,
    },
    {
      id: deterministicUuid(8, 18),
      code: 'WEB1',
      nom: 'Développement Web & Architectures API',
      intitule: 'Développement Web & Architectures API',
      departement_id: DEPT_INFO_ID,
      enseignant_id: teacherIds[28],
      responsable_id: teacherIds[28],
      niveau: 'L2',
      specialite: 'Génie Logiciel',
      semestre: 'S3',
      coefficient: 3,
      credits: 5,
      seuil_absence_pct: 20,
      has_cm: true,
      has_td: false,
      has_tp: true,
      volume_cm: 21,
      volume_td: 0,
      volume_tp: 21,
    },
    {
      id: deterministicUuid(8, 19),
      code: 'CLOUD1',
      nom: 'Cloud Computing & Virtualisation',
      intitule: 'Cloud Computing & Virtualisation',
      departement_id: DEPT_INFO_ID,
      enseignant_id: teacherIds[26],
      responsable_id: teacherIds[26],
      niveau: 'M1',
      specialite: 'Réseaux',
      semestre: 'S2',
      coefficient: 3,
      credits: 5,
      seuil_absence_pct: 20,
      has_cm: true,
      has_td: true,
      has_tp: true,
      volume_cm: 21,
      volume_td: 21,
      volume_tp: 21,
    },
    {
      id: deterministicUuid(8, 20),
      code: 'VISION1',
      nom: 'Vision par Ordinateur',
      intitule: 'Vision par Ordinateur',
      departement_id: DEPT_INFO_ID,
      enseignant_id: teacherIds[12],
      responsable_id: teacherIds[12],
      niveau: 'M1',
      specialite: 'Intelligence Artificielle',
      semestre: 'S2',
      coefficient: 3,
      credits: 5,
      seuil_absence_pct: 20,
      has_cm: true,
      has_td: false,
      has_tp: true,
      volume_cm: 21,
      volume_td: 0,
      volume_tp: 21,
    },
  ];

  // 6b. Qualified Teachers per Module (strictly matching teacher specialty/domain!)
  const moduleTeacherPairs: Array<[number, number]> = [
    [0, 0], [0, 5], [0, 10], [0, 11], // ALGO3 (Algorithmique): preserve existing test matrix
    [1, 1],                           // BDD2 (Bases de Données): keep PROF_BDD on BDD2 (not ALGO3)
    [2, 2],                           // SYS2 (Systèmes)
    [3, 3], [3, 8],                   // RES1 (Réseaux)
    [4, 6], [4, 9],                   // ANA3 (Analyse Numérique)
    [5, 7],                           // PROB2 (Probabilités)
    // Rich qualified teams for expanded modules [6..19]
    [6, 0], [6, 18], [6, 19], [6, 20], [6, 10], [6, 11], // ALGO1 (includes prof.algo)
    [7, 0], [7, 12], [7, 13], [7, 14], [7, 15], [7, 16], [7, 17], // PROG-PY (includes prof.algo)
    [8, 21], [8, 22], [8, 23], [8, 2],           // ARCHI1
    [9, 30], [9, 31],                            // MATH-IA1
    [10, 13], [10, 14], [10, 15], [10, 16],      // LOGIQUE
    [11, 24], [11, 25], [11, 1],                 // BDD1
    [12, 12], [12, 13], [12, 14], [12, 15], [12, 16], [12, 17], // ML1
    [13, 12], [13, 13], [13, 14], [13, 16],      // DL1
    [14, 14], [14, 15], [14, 16], [14, 17],      // NLP1
    [15, 28], [15, 29],                          // GL1
    [16, 26], [16, 27], [16, 3],                 // SEC-INFO
    [17, 28], [17, 29],                          // WEB1
    [18, 26], [18, 27], [18, 8],                 // CLOUD1
    [19, 12], [19, 13], [19, 15], [19, 17],      // VISION1
  ];
  const module_enseignants: ModuleEnseignant[] = moduleTeacherPairs.map(([mIdx, tIdx], idx) => {
    const mod = modules[mIdx];
    const teacher = utilisateurs.find((u) => u.id === teacherIds[tIdx]);
    const grade = (teacher?.grade ?? 'MCB').toUpperCase();
    const canCmByRank =
      grade === 'PR' ||
      grade === 'MCA' ||
      grade === 'MCB' ||
      (grade === 'MAA' && Boolean(teacher?.peut_assurer_cm_exception));
    return {
      id: deterministicUuid(21, idx + 1),
      module_id: mod.id,
      enseignant_id: teacherIds[tIdx],
      peut_cm: Boolean(mod.has_cm) && canCmByRank,
      peut_td: Boolean(mod.has_td),
      peut_tp: Boolean(mod.has_tp),
    };
  });

  // 6c. Semestres & mandatory Module / Section links
  const SEM_INFO_S5_ID = deterministicUuid(35, 1);
  const SEM_MATH_S5_ID = deterministicUuid(35, 2);
  const SEM_IA_S1_ID = deterministicUuid(35, 3);
  const semestres: Semestre[] = [
    {
      id: SEM_INFO_S5_ID,
      departement_id: DEPT_INFO_ID,
      code: 'S5',
      nom: 'Semestre 5 — L3 Informatique',
      niveau: 'L3',
      periode: 'AUTOMNE',
      annee_universitaire: ANNEE_UNIVERSITAIRE,
      date_debut: SEMESTER_START_DATE,
      date_fin: SEMESTER_END_DATE,
      statut: 'ACTIF',
      cree_par: CHEF_DEPT_ID,
    },
    {
      id: SEM_MATH_S5_ID,
      departement_id: DEPT_MATH_ID,
      code: 'S5',
      nom: 'Semestre 5 — L3 Mathématiques',
      niveau: 'L3',
      periode: 'AUTOMNE',
      annee_universitaire: ANNEE_UNIVERSITAIRE,
      date_debut: SEMESTER_START_DATE,
      date_fin: SEMESTER_END_DATE,
      statut: 'ACTIF',
      cree_par: CHEF_MATH_ID,
    },
    {
      id: SEM_IA_S1_ID,
      departement_id: DEPT_INFO_ID,
      code: 'S1-IA',
      nom: 'Semestre 1 — Intelligence Artificielle',
      niveau: 'L1',
      periode: 'AUTOMNE',
      annee_universitaire: '2026-2027',
      date_debut: SEMESTER_START_DATE,
      date_fin: SEMESTER_END_DATE,
      statut: 'ACTIF',
      cree_par: CHEF_DEPT_ID,
    },
  ];

  const semestre_modules: SemestreModule[] = [
    { id: deterministicUuid(36, 1), semestre_id: SEM_INFO_S5_ID, module_id: modules[0].id },
    { id: deterministicUuid(36, 2), semestre_id: SEM_INFO_S5_ID, module_id: modules[1].id },
    { id: deterministicUuid(36, 3), semestre_id: SEM_INFO_S5_ID, module_id: modules[2].id },
    { id: deterministicUuid(36, 4), semestre_id: SEM_INFO_S5_ID, module_id: modules[3].id },
    { id: deterministicUuid(36, 5), semestre_id: SEM_MATH_S5_ID, module_id: modules[4].id },
    { id: deterministicUuid(36, 6), semestre_id: SEM_MATH_S5_ID, module_id: modules[5].id },
    { id: deterministicUuid(36, 7), semestre_id: SEM_IA_S1_ID, module_id: modules[6].id },
    { id: deterministicUuid(36, 8), semestre_id: SEM_IA_S1_ID, module_id: modules[7].id },
    { id: deterministicUuid(36, 9), semestre_id: SEM_IA_S1_ID, module_id: modules[8].id },
    { id: deterministicUuid(36, 10), semestre_id: SEM_IA_S1_ID, module_id: modules[9].id },
    { id: deterministicUuid(36, 11), semestre_id: SEM_IA_S1_ID, module_id: modules[10].id },
    { id: deterministicUuid(36, 12), semestre_id: SEM_IA_S1_ID, module_id: modules[11].id },
  ];

  const semestre_sections: SemestreSection[] = [
    { id: deterministicUuid(37, 1), semestre_id: SEM_INFO_S5_ID, section_id: SEC_INFO_A_ID },
    { id: deterministicUuid(37, 2), semestre_id: SEM_INFO_S5_ID, section_id: SEC_INFO_B_ID },
    { id: deterministicUuid(37, 3), semestre_id: SEM_MATH_S5_ID, section_id: SEC_MATH_A_ID },
    { id: deterministicUuid(37, 4), semestre_id: SEM_IA_S1_ID, section_id: SEC_IA_A_ID },
  ];

  // 7. Module <-> Groupes associations (ALGO3 -> F05 only, BDD2 -> F06 only for M3 200 vs 403 demo)
  const module_groupes: ModuleGroupe[] = [
    { id: deterministicUuid(9, 1), module_id: modules[0].id, groupe_id: GRP_INFO_G1_ID, enseignant_id: teacherIds[0] },
    { id: deterministicUuid(9, 2), module_id: modules[1].id, groupe_id: GRP_INFO_G2_ID, enseignant_id: teacherIds[1] },
    { id: deterministicUuid(9, 3), module_id: modules[0].id, groupe_id: GRP_INFO_G3_ID, enseignant_id: teacherIds[5] },
    { id: deterministicUuid(9, 4), module_id: modules[1].id, groupe_id: GRP_INFO_G3_ID, enseignant_id: teacherIds[1] },
    { id: deterministicUuid(9, 5), module_id: modules[2].id, groupe_id: GRP_INFO_G1_ID, enseignant_id: teacherIds[2] },
    { id: deterministicUuid(9, 6), module_id: modules[2].id, groupe_id: GRP_INFO_G2_ID, enseignant_id: teacherIds[2] },
    { id: deterministicUuid(9, 7), module_id: modules[3].id, groupe_id: GRP_INFO_G1_ID, enseignant_id: teacherIds[3] },
    { id: deterministicUuid(9, 8), module_id: modules[3].id, groupe_id: GRP_INFO_G2_ID, enseignant_id: teacherIds[3] },
    { id: deterministicUuid(9, 9), module_id: modules[4].id, groupe_id: GRP_MATH_G1_ID, enseignant_id: teacherIds[6] },
    { id: deterministicUuid(9, 10), module_id: modules[5].id, groupe_id: GRP_MATH_G1_ID, enseignant_id: teacherIds[7] },
    { id: deterministicUuid(9, 11), module_id: modules[0].id, groupe_id: GRP_INFO_G4_ID, enseignant_id: teacherIds[5] },
    { id: deterministicUuid(9, 12), module_id: modules[2].id, groupe_id: GRP_INFO_G4_ID, enseignant_id: teacherIds[2] },
    { id: deterministicUuid(9, 13), module_id: modules[0].id, groupe_id: GRP_INFO_G5_ID, enseignant_id: teacherIds[5] },
    { id: deterministicUuid(9, 14), module_id: modules[1].id, groupe_id: GRP_INFO_G5_ID, enseignant_id: teacherIds[1] },
    { id: deterministicUuid(9, 15), module_id: modules[0].id, groupe_id: GRP_INFO_G6_ID, enseignant_id: teacherIds[0] },
    { id: deterministicUuid(9, 16), module_id: modules[3].id, groupe_id: GRP_INFO_G6_ID, enseignant_id: teacherIds[3] },
    { id: deterministicUuid(9, 17), module_id: modules[7].id, groupe_id: GRP_IA_G1_ID, enseignant_id: teacherIds[0] },
    { id: deterministicUuid(9, 18), module_id: modules[7].id, groupe_id: GRP_IA_G2_ID, enseignant_id: teacherIds[0] },
    { id: deterministicUuid(9, 19), module_id: modules[6].id, groupe_id: GRP_IA_G1_ID, enseignant_id: teacherIds[0] },
    { id: deterministicUuid(9, 20), module_id: modules[6].id, groupe_id: GRP_IA_G2_ID, enseignant_id: teacherIds[0] },
  ];

  // 8. 12 Rooms (11 DISPONIBLE, SALLE-M01 in MAINTENANCE)
  const salles: Salle[] = [
    { id: deterministicUuid(10, 1), code: 'AMPHI-A', nom: 'Amphithéâtre A', batiment: 'Bloc Central', capacite: 180, type: 'AMPHI', equipements: ['PROJECTEUR', 'MICRO', 'WIFI'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 2), code: 'AMPHI-B', nom: 'Amphithéâtre B', batiment: 'Bloc Central', capacite: 150, type: 'AMPHI', equipements: ['PROJECTEUR', 'MICRO', 'WIFI'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 3), code: 'SALLE-I01', nom: 'Salle Info 01', batiment: 'Bloc Informatique', capacite: 40, type: 'TD', equipements: ['PROJECTEUR', 'TABLEAU'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 4), code: 'SALLE-I02', nom: 'Salle Info 02', batiment: 'Bloc Informatique', capacite: 40, type: 'TD', equipements: ['PROJECTEUR', 'TABLEAU'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 5), code: 'SALLE-I03', nom: 'Salle Info 03', batiment: 'Bloc Informatique', capacite: 35, type: 'TD', equipements: ['TABLEAU'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 6), code: 'SALLE-TP1', nom: 'Laboratoire TP 1', batiment: 'Bloc Informatique', capacite: 32, type: 'TP', equipements: ['PC_32', 'PROJECTEUR', 'WIFI'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 7), code: 'SALLE-TP2', nom: 'Laboratoire TP 2', batiment: 'Bloc Informatique', capacite: 32, type: 'TP', equipements: ['PC_32', 'PROJECTEUR', 'WIFI'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 8), code: 'SALLE-M01', nom: 'Salle Math 01', batiment: 'Bloc Mathématiques', capacite: 40, type: 'TD', equipements: ['TABLEAU'], statut: 'MAINTENANCE', statut_r13: 'MAINTENANCE' },
    { id: deterministicUuid(10, 9), code: 'SALLE-M02', nom: 'Salle Math 02', batiment: 'Bloc Mathématiques', capacite: 40, type: 'TD', equipements: ['PROJECTEUR', 'TABLEAU'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 10), code: 'SALLE-M03', nom: 'Salle Math 03', batiment: 'Bloc Mathématiques', capacite: 35, type: 'TD', equipements: ['TABLEAU'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 11), code: 'SALLE-I04', nom: 'Salle Info 04', batiment: 'Bloc Informatique', capacite: 40, type: 'TD', equipements: ['PROJECTEUR', 'TABLEAU'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 12), code: 'SALLE-M04', nom: 'Laboratoire Math TP', batiment: 'Bloc Mathématiques', capacite: 32, type: 'TP', equipements: ['PC_32', 'TABLEAU'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    // Large Campus Expansion (rooms 13..32)
    { id: deterministicUuid(10, 13), code: 'AMPHI-C', nom: 'Amphithéâtre C', batiment: 'Nouveau Pôle', capacite: 220, type: 'AMPHI', equipements: ['PROJECTEUR', 'MICRO', 'WIFI'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 14), code: 'AMPHI-D', nom: 'Amphithéâtre D', batiment: 'Nouveau Pôle', capacite: 180, type: 'AMPHI', equipements: ['PROJECTEUR', 'MICRO', 'WIFI'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 15), code: 'AMPHI-E', nom: 'Amphithéâtre E', batiment: 'Bloc Central', capacite: 140, type: 'AMPHI', equipements: ['PROJECTEUR', 'WIFI'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 16), code: 'SALLE-I05', nom: 'Salle Info 05', batiment: 'Bloc Informatique', capacite: 40, type: 'TD', equipements: ['PROJECTEUR', 'TABLEAU'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 17), code: 'SALLE-I06', nom: 'Salle Info 06', batiment: 'Bloc Informatique', capacite: 40, type: 'TD', equipements: ['PROJECTEUR', 'TABLEAU'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 18), code: 'SALLE-I07', nom: 'Salle Info 07', batiment: 'Bloc Informatique', capacite: 38, type: 'TD', equipements: ['TABLEAU'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 19), code: 'SALLE-I08', nom: 'Salle Info 08', batiment: 'Nouveau Pôle', capacite: 45, type: 'TD', equipements: ['PROJECTEUR', 'TABLEAU'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 20), code: 'SALLE-I09', nom: 'Salle Info 09', batiment: 'Nouveau Pôle', capacite: 45, type: 'TD', equipements: ['PROJECTEUR', 'TABLEAU'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 21), code: 'SALLE-I10', nom: 'Salle Info 10', batiment: 'Nouveau Pôle', capacite: 40, type: 'TD', equipements: ['TABLEAU'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 22), code: 'SALLE-I11', nom: 'Salle Info 11', batiment: 'Nouveau Pôle', capacite: 35, type: 'TD', equipements: ['TABLEAU'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 23), code: 'SALLE-I12', nom: 'Salle Info 12', batiment: 'Nouveau Pôle', capacite: 35, type: 'TD', equipements: ['TABLEAU'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 24), code: 'LABO-01', nom: 'Labo IA & Python 01', batiment: 'Nouveau Pôle', capacite: 32, type: 'TP', equipements: ['PC_32', 'GPU', 'WIFI'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 25), code: 'LABO-02', nom: 'Labo IA & Python 02', batiment: 'Nouveau Pôle', capacite: 32, type: 'TP', equipements: ['PC_32', 'GPU', 'WIFI'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 26), code: 'LABO-03', nom: 'Labo Données & Systèmes 03', batiment: 'Bloc Informatique', capacite: 32, type: 'TP', equipements: ['PC_32', 'WIFI'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 27), code: 'LABO-04', nom: 'Labo Données & Systèmes 04', batiment: 'Bloc Informatique', capacite: 32, type: 'TP', equipements: ['PC_32', 'WIFI'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 28), code: 'LABO-05', nom: 'Labo Réseaux & Sécurité 05', batiment: 'Bloc Informatique', capacite: 30, type: 'TP', equipements: ['PC_30', 'CISCO'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 29), code: 'LABO-06', nom: 'Labo Génie Logiciel 06', batiment: 'Nouveau Pôle', capacite: 34, type: 'TP', equipements: ['PC_34', 'PROJECTEUR'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 30), code: 'LABO-07', nom: 'Labo Cloud & Vision 07', batiment: 'Nouveau Pôle', capacite: 30, type: 'TP', equipements: ['PC_30', 'PROJECTEUR'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 31), code: 'SALLE-M05', nom: 'Salle Math 05', batiment: 'Bloc Mathématiques', capacite: 40, type: 'TD', equipements: ['TABLEAU'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
    { id: deterministicUuid(10, 32), code: 'SALLE-M06', nom: 'Salle Math 06', batiment: 'Bloc Mathématiques', capacite: 40, type: 'TD', equipements: ['TABLEAU'], statut: 'DISPONIBLE', statut_r13: 'DISPONIBLE' },
  ];

  // 9. Emplois du temps (Section B is BROUILLON for N1 demo; Section A & Math A are PUBLIE)
  const EDT_SEC_B_ID = deterministicUuid(11, 1);
  const EDT_SEC_A_ID = deterministicUuid(11, 2);
  const EDT_MATH_A_ID = deterministicUuid(11, 3);
  const EDT_IA_A_ID = deterministicUuid(11, 4);

  const emplois_du_temps: EmploiDuTemps[] = [
    {
      id: EDT_SEC_B_ID,
      code: 'EDT-INFO-SECB-S5',
      semestre_id: SEM_INFO_S5_ID,
      semestre: 'S5',
      periode: 'AUTOMNE',
      annee_universitaire: ANNEE_UNIVERSITAIRE,
      departement_id: DEPT_INFO_ID,
      section_id: SEC_INFO_B_ID,
      cree_par: CHEF_DEPT_ID,
      publie_par: null,
      statut: 'BROUILLON',
      est_verrouille: false,
      date_debut: SEMESTER_START_DATE,
      date_fin: SEMESTER_END_DATE,
      date_publication: null,
    },
    {
      id: EDT_SEC_A_ID,
      code: 'EDT-INFO-SECA-S5',
      semestre_id: SEM_INFO_S5_ID,
      semestre: 'S5',
      periode: 'AUTOMNE',
      annee_universitaire: ANNEE_UNIVERSITAIRE,
      departement_id: DEPT_INFO_ID,
      section_id: SEC_INFO_A_ID,
      cree_par: CHEF_DEPT_ID,
      publie_par: CHEF_DEPT_ID,
      statut: 'PUBLIE',
      est_verrouille: true,
      date_debut: SEMESTER_START_DATE,
      date_fin: SEMESTER_END_DATE,
      date_publication: '2026-09-17T09:00:00.000Z',
    },
    {
      id: EDT_MATH_A_ID,
      code: 'EDT-MATH-SECA-S5',
      semestre_id: SEM_MATH_S5_ID,
      semestre: 'S5',
      periode: 'AUTOMNE',
      annee_universitaire: ANNEE_UNIVERSITAIRE,
      departement_id: DEPT_MATH_ID,
      section_id: SEC_MATH_A_ID,
      cree_par: CHEF_MATH_ID,
      publie_par: CHEF_MATH_ID,
      statut: 'PUBLIE',
      est_verrouille: true,
      date_debut: SEMESTER_START_DATE,
      date_fin: SEMESTER_END_DATE,
      date_publication: '2026-09-17T10:00:00.000Z',
    },
    {
      id: EDT_IA_A_ID,
      code: 'EDT-IA-SECA-S1',
      semestre_id: SEM_IA_S1_ID,
      semestre: 'S1',
      periode: 'AUTOMNE',
      annee_universitaire: '2026-2027',
      departement_id: DEPT_INFO_ID,
      section_id: SEC_IA_A_ID,
      cree_par: CHEF_DEPT_ID,
      publie_par: CHEF_DEPT_ID,
      statut: 'PUBLIE',
      est_verrouille: true,
      date_debut: SEMESTER_START_DATE,
      date_fin: SEMESTER_END_DATE,
      date_publication: '2026-09-17T11:00:00.000Z',
    },
  ];

  // 10. Seances (strictly matching working days SAMEDI..JEUDI, 08:00-22:00 slots, and matching dates)
  const buildSeance = (
    idx: number,
    edtId: string,
    sectionId: string,
    moduleId: string,
    groupeId: string | null,
    enseignantId: string,
    salleCode: string,
    type: 'CM' | 'TD' | 'TP',
    jourSemaine: string,
    creneauHoraire: string,
    dateSeance: string,
    statut: 'BROUILLON' | 'PUBLIEE',
    qrActif = false
  ): Seance => {
    const parsed = parseSlotToMinutes(creneauHoraire);
    return {
      id: deterministicUuid(12, idx),
      emploi_id: edtId,
      emploi_du_temps_id: edtId,
      section_id: sectionId,
      module_id: moduleId,
      groupe_id: groupeId,
      enseignant_id: enseignantId,
      salle_code: salleCode,
      type,
      jour_semaine: jourSemaine,
      creneau_horaire: creneauHoraire,
      heure_debut: parsed?.startStr ?? '08:00',
      heure_fin: parsed?.endStr ?? '09:30',
      date_seance: dateSeance,
      statut,
      r13_verifie: true,
      qr_actif: qrActif,
    };
  };

  const seances: Seance[] = [
    // Section A (PUBLIE) — Core 4 seances (IDs 1..4)
    buildSeance(1, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[0].id, null, teacherIds[0], 'AMPHI-A', 'CM', 'DIMANCHE', '08:00-09:30', '2026-11-29', 'PUBLIEE', false),
    buildSeance(2, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[0].id, GRP_INFO_G1_ID, teacherIds[0], 'SALLE-I01', 'TD', 'LUNDI', '08:00-09:30', '2026-11-30', 'PUBLIEE', true),
    buildSeance(3, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[1].id, GRP_INFO_G2_ID, teacherIds[1], 'SALLE-TP1', 'TP', 'LUNDI', '08:00-09:30', '2026-11-30', 'PUBLIEE', false),
    buildSeance(4, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[2].id, null, teacherIds[2], 'AMPHI-B', 'CM', 'MARDI', '09:30-11:00', '2026-12-01', 'PUBLIEE', false),
    // Section B (BROUILLON, IDs 5..8) — independent CM times & ready for N1 demo
    buildSeance(5, EDT_SEC_B_ID, SEC_INFO_B_ID, modules[0].id, null, teacherIds[5], 'AMPHI-B', 'CM', 'SAMEDI', '09:30-11:00', '2026-11-28', 'BROUILLON', false),
    buildSeance(6, EDT_SEC_B_ID, SEC_INFO_B_ID, modules[2].id, GRP_INFO_G3_ID, teacherIds[2], 'SALLE-I02', 'TD', 'DIMANCHE', '11:00-12:30', '2026-11-29', 'BROUILLON', false),
    buildSeance(7, EDT_SEC_B_ID, SEC_INFO_B_ID, modules[3].id, null, teacherIds[3], 'AMPHI-B', 'CM', 'LUNDI', '11:00-12:30', '2026-11-30', 'BROUILLON', false),
    buildSeance(8, EDT_SEC_B_ID, SEC_INFO_B_ID, modules[0].id, GRP_INFO_G3_ID, teacherIds[5], 'SALLE-TP2', 'TP', 'MARDI', '14:30-16:00', '2026-12-01', 'BROUILLON', false),
    // Section A additional core sessions (IDs 9..12)
    buildSeance(9, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[1].id, null, teacherIds[1], 'AMPHI-A', 'CM', 'SAMEDI', '08:00-09:30', '2026-11-28', 'PUBLIEE', false),
    buildSeance(10, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[2].id, GRP_INFO_G1_ID, teacherIds[2], 'SALLE-I02', 'TD', 'MERCREDI', '11:00-12:30', '2026-12-02', 'PUBLIEE', false),
    buildSeance(11, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[3].id, GRP_INFO_G2_ID, teacherIds[3], 'SALLE-TP2', 'TP', 'MERCREDI', '11:00-12:30', '2026-12-02', 'PUBLIEE', false),
    buildSeance(12, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[3].id, null, teacherIds[3], 'AMPHI-A', 'CM', 'JEUDI', '17:30-19:00', '2026-12-03', 'PUBLIEE', false),
    // Math Section A (PUBLIE, IDs 13..15)
    buildSeance(13, EDT_MATH_A_ID, SEC_MATH_A_ID, modules[4].id, null, teacherIds[6], 'AMPHI-A', 'CM', 'MERCREDI', '08:00-09:30', '2026-12-02', 'PUBLIEE', false),
    buildSeance(14, EDT_MATH_A_ID, SEC_MATH_A_ID, modules[5].id, null, teacherIds[7], 'AMPHI-B', 'CM', 'JEUDI', '08:00-09:30', '2026-12-03', 'PUBLIEE', false),
    buildSeance(15, EDT_MATH_A_ID, SEC_MATH_A_ID, modules[4].id, GRP_MATH_G1_ID, teacherIds[6], 'SALLE-M02', 'TD', 'DIMANCHE', '09:30-11:00', '2026-11-29', 'PUBLIEE', false),
    // Section A full weekly grid across F05, F06, F07 (IDs 16..34)
    buildSeance(16, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[0].id, GRP_INFO_G1_ID, teacherIds[0], 'SALLE-I01', 'TD', 'SAMEDI', '09:30-11:00', '2026-11-28', 'PUBLIEE', false),
    buildSeance(17, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[1].id, GRP_INFO_G2_ID, teacherIds[1], 'SALLE-TP1', 'TP', 'SAMEDI', '09:30-11:00', '2026-11-28', 'PUBLIEE', false),
    buildSeance(18, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[2].id, GRP_INFO_G4_ID, teacherIds[2], 'SALLE-I02', 'TD', 'SAMEDI', '09:30-11:00', '2026-11-28', 'PUBLIEE', false),
    buildSeance(19, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[0].id, GRP_INFO_G1_ID, teacherIds[0], 'SALLE-TP1', 'TP', 'SAMEDI', '11:00-12:30', '2026-11-28', 'PUBLIEE', false),
    buildSeance(20, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[1].id, GRP_INFO_G2_ID, teacherIds[1], 'SALLE-I01', 'TD', 'SAMEDI', '11:00-12:30', '2026-11-28', 'PUBLIEE', false),
    buildSeance(21, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[3].id, GRP_INFO_G4_ID, teacherIds[3], 'SALLE-TP2', 'TP', 'SAMEDI', '11:00-12:30', '2026-11-28', 'PUBLIEE', false),
    buildSeance(22, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[3].id, GRP_INFO_G1_ID, teacherIds[3], 'SALLE-I01', 'TD', 'DIMANCHE', '09:30-11:00', '2026-11-29', 'PUBLIEE', false),
    buildSeance(23, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[0].id, GRP_INFO_G2_ID, teacherIds[0], 'SALLE-I02', 'TD', 'DIMANCHE', '09:30-11:00', '2026-11-29', 'PUBLIEE', false),
    buildSeance(24, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[1].id, GRP_INFO_G4_ID, teacherIds[1], 'SALLE-TP1', 'TP', 'DIMANCHE', '09:30-11:00', '2026-11-29', 'PUBLIEE', false),
    buildSeance(25, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[1].id, GRP_INFO_G1_ID, teacherIds[1], 'SALLE-TP1', 'TP', 'DIMANCHE', '11:00-12:30', '2026-11-29', 'PUBLIEE', false),
    buildSeance(26, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[0].id, GRP_INFO_G2_ID, teacherIds[0], 'SALLE-TP2', 'TP', 'DIMANCHE', '11:00-12:30', '2026-11-29', 'PUBLIEE', false),
    buildSeance(27, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[3].id, GRP_INFO_G4_ID, teacherIds[3], 'SALLE-I01', 'TD', 'DIMANCHE', '11:00-12:30', '2026-11-29', 'PUBLIEE', false),
    buildSeance(28, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[2].id, GRP_INFO_G4_ID, teacherIds[2], 'SALLE-I02', 'TD', 'LUNDI', '08:00-09:30', '2026-11-30', 'PUBLIEE', false),
    buildSeance(29, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[3].id, GRP_INFO_G1_ID, teacherIds[3], 'SALLE-TP2', 'TP', 'LUNDI', '09:30-11:00', '2026-11-30', 'PUBLIEE', false),
    buildSeance(30, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[2].id, GRP_INFO_G2_ID, teacherIds[2], 'SALLE-I02', 'TD', 'LUNDI', '09:30-11:00', '2026-11-30', 'PUBLIEE', false),
    buildSeance(31, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[0].id, GRP_INFO_G4_ID, teacherIds[5], 'SALLE-I01', 'TD', 'LUNDI', '09:30-11:00', '2026-11-30', 'PUBLIEE', false),
    buildSeance(32, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[1].id, GRP_INFO_G1_ID, teacherIds[1], 'SALLE-I01', 'TD', 'LUNDI', '13:00-14:30', '2026-11-30', 'PUBLIEE', false),
    buildSeance(33, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[3].id, GRP_INFO_G2_ID, teacherIds[3], 'SALLE-I02', 'TD', 'LUNDI', '13:00-14:30', '2026-11-30', 'PUBLIEE', false),
    buildSeance(34, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[0].id, GRP_INFO_G4_ID, teacherIds[5], 'SALLE-TP1', 'TP', 'LUNDI', '13:00-14:30', '2026-11-30', 'PUBLIEE', false),
    buildSeance(35, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[0].id, GRP_INFO_G2_ID, teacherIds[5], 'SALLE-TP1', 'TP', 'MARDI', '11:00-12:30', '2026-12-01', 'PUBLIEE', false),
    buildSeance(36, EDT_SEC_A_ID, SEC_INFO_A_ID, modules[1].id, GRP_INFO_G4_ID, teacherIds[1], 'SALLE-I01', 'TD', 'MARDI', '11:00-12:30', '2026-12-01', 'PUBLIEE', false),
    // Section B full weekly grid across N07, N08, N09 (IDs 37..55)
    buildSeance(37, EDT_SEC_B_ID, SEC_INFO_B_ID, modules[1].id, null, teacherIds[1], 'AMPHI-A', 'CM', 'SAMEDI', '13:00-14:30', '2026-11-28', 'BROUILLON', false),
    buildSeance(38, EDT_SEC_B_ID, SEC_INFO_B_ID, modules[0].id, GRP_INFO_G3_ID, teacherIds[5], 'SALLE-I01', 'TD', 'SAMEDI', '14:30-16:00', '2026-11-28', 'BROUILLON', false),
    buildSeance(39, EDT_SEC_B_ID, SEC_INFO_B_ID, modules[1].id, GRP_INFO_G5_ID, teacherIds[1], 'SALLE-TP1', 'TP', 'SAMEDI', '14:30-16:00', '2026-11-28', 'BROUILLON', false),
    buildSeance(40, EDT_SEC_B_ID, SEC_INFO_B_ID, modules[3].id, GRP_INFO_G6_ID, teacherIds[3], 'SALLE-I02', 'TD', 'SAMEDI', '14:30-16:00', '2026-11-28', 'BROUILLON', false),
    buildSeance(41, EDT_SEC_B_ID, SEC_INFO_B_ID, modules[0].id, GRP_INFO_G5_ID, teacherIds[5], 'SALLE-I03', 'TD', 'DIMANCHE', '11:00-12:30', '2026-11-29', 'BROUILLON', false),
    buildSeance(42, EDT_SEC_B_ID, SEC_INFO_B_ID, modules[2].id, null, teacherIds[2], 'AMPHI-B', 'CM', 'DIMANCHE', '13:00-14:30', '2026-11-29', 'BROUILLON', false),
    buildSeance(43, EDT_SEC_B_ID, SEC_INFO_B_ID, modules[3].id, GRP_INFO_G3_ID, teacherIds[3], 'SALLE-TP1', 'TP', 'DIMANCHE', '14:30-16:00', '2026-11-29', 'BROUILLON', false),
    buildSeance(44, EDT_SEC_B_ID, SEC_INFO_B_ID, modules[2].id, GRP_INFO_G5_ID, teacherIds[2], 'SALLE-I01', 'TD', 'DIMANCHE', '14:30-16:00', '2026-11-29', 'BROUILLON', false),
    buildSeance(45, EDT_SEC_B_ID, SEC_INFO_B_ID, modules[0].id, GRP_INFO_G6_ID, teacherIds[5], 'SALLE-TP2', 'TP', 'DIMANCHE', '14:30-16:00', '2026-11-29', 'BROUILLON', false),
    buildSeance(46, EDT_SEC_B_ID, SEC_INFO_B_ID, modules[1].id, GRP_INFO_G3_ID, teacherIds[1], 'SALLE-I01', 'TD', 'LUNDI', '14:30-16:00', '2026-11-30', 'BROUILLON', false),
    buildSeance(47, EDT_SEC_B_ID, SEC_INFO_B_ID, modules[3].id, GRP_INFO_G5_ID, teacherIds[3], 'SALLE-TP1', 'TP', 'LUNDI', '14:30-16:00', '2026-11-30', 'BROUILLON', false),
    buildSeance(48, EDT_SEC_B_ID, SEC_INFO_B_ID, modules[2].id, GRP_INFO_G6_ID, teacherIds[2], 'SALLE-I02', 'TD', 'LUNDI', '14:30-16:00', '2026-11-30', 'BROUILLON', false),
    buildSeance(49, EDT_SEC_B_ID, SEC_INFO_B_ID, modules[3].id, GRP_INFO_G3_ID, teacherIds[3], 'SALLE-I01', 'TD', 'MARDI', '08:00-09:30', '2026-12-01', 'BROUILLON', false),
    buildSeance(50, EDT_SEC_B_ID, SEC_INFO_B_ID, modules[0].id, GRP_INFO_G5_ID, teacherIds[5], 'SALLE-TP1', 'TP', 'MARDI', '08:00-09:30', '2026-12-01', 'BROUILLON', false),
    buildSeance(51, EDT_SEC_B_ID, SEC_INFO_B_ID, modules[1].id, GRP_INFO_G6_ID, teacherIds[1], 'SALLE-I02', 'TD', 'MARDI', '08:00-09:30', '2026-12-01', 'BROUILLON', false),
    buildSeance(52, EDT_SEC_B_ID, SEC_INFO_B_ID, modules[3].id, GRP_INFO_G5_ID, teacherIds[3], 'SALLE-I01', 'TD', 'MARDI', '14:30-16:00', '2026-12-01', 'BROUILLON', false),
    buildSeance(53, EDT_SEC_B_ID, SEC_INFO_B_ID, modules[1].id, GRP_INFO_G6_ID, teacherIds[1], 'SALLE-TP1', 'TP', 'MARDI', '14:30-16:00', '2026-12-01', 'BROUILLON', false),
    buildSeance(54, EDT_SEC_B_ID, SEC_INFO_B_ID, modules[0].id, GRP_INFO_G6_ID, teacherIds[0], 'SALLE-I01', 'TD', 'MERCREDI', '09:30-11:00', '2026-12-02', 'BROUILLON', false),
    buildSeance(55, EDT_SEC_B_ID, SEC_INFO_B_ID, modules[2].id, GRP_INFO_G5_ID, teacherIds[2], 'SALLE-I02', 'TD', 'MERCREDI', '09:30-11:00', '2026-12-02', 'BROUILLON', false),
    buildSeance(56, EDT_SEC_B_ID, SEC_INFO_B_ID, modules[1].id, GRP_INFO_G3_ID, teacherIds[1], 'SALLE-TP1', 'TP', 'MERCREDI', '14:30-16:00', '2026-12-02', 'BROUILLON', false),
    buildSeance(57, EDT_SEC_B_ID, SEC_INFO_B_ID, modules[3].id, GRP_INFO_G6_ID, teacherIds[3], 'SALLE-TP2', 'TP', 'MERCREDI', '14:30-16:00', '2026-12-02', 'BROUILLON', false),
    // Section IA-A (PUBLIE) — PROG-PY taught by prof.algo (IDs 58..60)
    buildSeance(58, EDT_IA_A_ID, SEC_IA_A_ID, modules[7].id, null, teacherIds[0], 'AMPHI-E', 'CM', 'MARDI', '16:00-17:30', '2026-12-01', 'PUBLIEE', false),
    buildSeance(59, EDT_IA_A_ID, SEC_IA_A_ID, modules[7].id, GRP_IA_G1_ID, teacherIds[0], 'LABO-02', 'TP', 'MERCREDI', '16:00-17:30', '2026-12-02', 'PUBLIEE', false),
    buildSeance(60, EDT_IA_A_ID, SEC_IA_A_ID, modules[7].id, GRP_IA_G2_ID, teacherIds[0], 'LABO-02', 'TP', 'LUNDI', '16:00-17:30', '2026-11-30', 'PUBLIEE', false),
  ];

  // Generate semester occurrences for all PUBLIEE seances (skipping public holidays & vacations RG-20, applying Ramadan grid)
  const SEED_HOLIDAY_DATES = new Set(['2026-10-12', '2026-11-01']);
  const SEED_VACATION_START = '2026-12-20';
  const SEED_VACATION_END = '2026-12-24';
  const SEED_RAMADAN_START = '2026-11-23';
  const SEED_RAMADAN_END = '2026-12-19';
  const SEED_NORMAL_SLOTS = [
    '08:00-09:30',
    '09:30-11:00',
    '11:00-12:30',
    '13:00-14:30',
    '14:30-16:00',
    '16:00-17:30',
  ];
  const SEED_RAMADAN_SLOTS = [
    { debut: '08:30', fin: '09:30', label: '08:30-09:30' },
    { debut: '09:40', fin: '10:40', label: '09:40-10:40' },
    { debut: '10:50', fin: '11:50', label: '10:50-11:50' },
    { debut: '12:30', fin: '13:30', label: '12:30-13:30' },
    { debut: '13:40', fin: '14:40', label: '13:40-14:40' },
    { debut: '14:50', fin: '15:50', label: '14:50-15:50' },
  ];
  const seance_occurrences: SeanceOccurrence[] = [];
  let occSeq = 1;
  for (const s of seances) {
    if (s.statut !== 'PUBLIEE') continue;
    const dates = generateSemesterOccurrenceDates(
      SEMESTER_START_DATE,
      SEMESTER_END_DATE,
      s.jour_semaine ?? 'DIMANCHE'
    );
    const slotIdx = SEED_NORMAL_SLOTS.indexOf(s.creneau_horaire ?? '08:00-09:30');
    for (const dateStr of dates) {
      if (SEED_HOLIDAY_DATES.has(dateStr)) continue;
      if (dateStr >= SEED_VACATION_START && dateStr <= SEED_VACATION_END) continue;
      const inRamadan = dateStr >= SEED_RAMADAN_START && dateStr <= SEED_RAMADAN_END;
      const ramadanSlot = inRamadan && slotIdx >= 0 ? SEED_RAMADAN_SLOTS[slotIdx] : undefined;
      seance_occurrences.push({
        id: deterministicUuid(22, occSeq),
        seance_id: s.id,
        date_seance: dateStr,
        jour_semaine: s.jour_semaine ?? 'DIMANCHE',
        creneau_horaire: ramadanSlot?.label ?? s.creneau_horaire ?? '08:00-09:30',
        heure_debut: ramadanSlot?.debut ?? s.heure_debut,
        heure_fin: ramadanSlot?.fin ?? s.heure_fin,
        salle_code: s.salle_code,
        enseignant_id: s.enseignant_id,
        type_grille: inRamadan ? 'RAMADAN' : 'NORMALE',
        statut: dateStr <= '2026-12-03' ? 'EFFECTUEE' : 'PLANIFIEE',
      });
      occSeq += 1;
    }
  }

  // 10b. Active QR Session on seance 2 (ALGO3 TD G1)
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

  // 11. Sample Presences (linked to published seances 1 & 2)
  const g1Student1Id = deterministicUuid(4, 1);
  const g1Student2Id = deterministicUuid(4, 2);
  const g2Student1Id = deterministicUuid(4, 31);

  const presences: Presence[] = [
    {
      id: deterministicUuid(13, 1),
      seance_id: seances[0].id,
      etudiant_id: g1Student1Id,
      statut: 'PRESENT',
      mode: 'QR_CODE',
      mode_saisie: 'QR_DYNAMIQUE',
      horodatage: '2026-11-29T08:05:12.000Z',
    },
    {
      id: deterministicUuid(13, 2),
      seance_id: seances[0].id,
      etudiant_id: g1Student2Id,
      statut: 'ABSENT',
      mode: 'WEB',
      mode_saisie: 'APPEL_ENSEIGNANT',
      horodatage: '2026-11-29T08:10:00.000Z',
    },
    {
      id: deterministicUuid(13, 3),
      seance_id: seances[1].id,
      etudiant_id: g1Student1Id,
      statut: 'ABSENT',
      mode: 'WEB',
      mode_saisie: 'APPEL_ENSEIGNANT',
      horodatage: '2026-11-30T08:15:00.000Z',
    },
  ];

  // 12. Sample Justificatifs
  const justificatifs: Justificatif[] = [
    {
      id: deterministicUuid(14, 1),
      etudiant_id: g1Student2Id,
      presence_id: presences[1].id,
      seance_id: seances[0].id,
      motif: 'Certificat médical - consultation CHU Annaba',
      fichier_url: 'justifications/certificat-g1-02.pdf',
      fichier_path: 'justifications/certificat-g1-02.pdf',
      statut: 'EN_ATTENTE',
      soumis_le: '2026-11-30T09:15:00.000Z',
      soumis_a: '2026-11-30T09:15:00.000Z',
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
      fichier_path: 'justifications/convocation-g2-01.pdf',
      statut: 'ACCEPTE',
      soumis_le: '2026-12-01T14:20:00.000Z',
      soumis_a: '2026-12-01T14:20:00.000Z',
      traite_par: CHEF_DEPT_ID,
      commentaire_validation: 'Justificatif conforme',
      commentaire_decision: 'Justificatif conforme',
    },
  ];

  const buildSeedPdfBuffer = (
    moduleCode: string,
    title: string,
    subtitle: string
  ): Buffer => {
    const clean = (val: string) =>
      val.replace(/[^\x20-\x7E]/g, ' ').replace(/[()\\]/g, ' ').trim();
    const stream = [
      'BT',
      '/F1 18 Tf',
      '56 760 Td',
      `(ITTAR UBMA - ${clean(moduleCode)}) Tj`,
      '/F1 14 Tf',
      '0 -32 Td',
      `(${clean(title)}) Tj`,
      '/F1 11 Tf',
      '0 -24 Td',
      `(${clean(subtitle)}) Tj`,
      '0 -28 Td',
      '(Universite Badji Mokhtar - Annaba | Support Pedagogique Protege) Tj',
      'ET',
    ].join('\n');
    const objects = [
      '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
      '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
      '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
      `4 0 obj\n<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream\nendobj\n`,
      '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    ];
    const header = '%PDF-1.4\n';
    let offset = Buffer.byteLength(header, 'utf8');
    const offsets: number[] = [];
    let body = '';
    for (const obj of objects) {
      offsets.push(offset);
      body += obj;
      offset += Buffer.byteLength(obj, 'utf8');
    }
    const xrefStart = offset;
    let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (const o of offsets) {
      xref += `${String(o).padStart(10, '0')} 00000 n \n`;
    }
    return Buffer.from(
      `${header}${body}${xref}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`,
      'utf8'
    );
  };

  // 13. Sample Ressources + Versions + Private Files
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
    {
      id: deterministicUuid(15, 3),
      module_id: modules[2].id,
      enseignant_id: teacherIds[2],
      titre: 'TD 1 : Ordonnancement et Sémaphores POSIX',
      description: 'Série TD SYS2 — Section A (G1 & G2).',
      type: 'PDF',
      type_ressource: 'TD',
      storage_path: 'sys2/td1-ordonnancement-v1.pdf',
      taille_octets: 620400,
      version_courante: 1,
      visibilite: 'PUBLIEE',
      nombre_telechargements: 24,
      publie_le: '2026-11-22T09:00:00.000Z',
      created_at: '2026-11-22T09:00:00.000Z',
    },
    {
      id: deterministicUuid(15, 4),
      module_id: modules[0].id,
      enseignant_id: teacherIds[0],
      titre: 'TD 1 : Récurrences et Théorème Maître',
      description: 'Fiche d’exercices corrigés sur l’analyse asymptotique et les arbres de récurrence.',
      type: 'PDF',
      type_ressource: 'TD',
      storage_path: 'algo3/td1-recurrences-v1.pdf',
      taille_octets: 540200,
      version_courante: 1,
      visibilite: 'PUBLIEE',
      nombre_telechargements: 15,
      publie_le: '2026-11-24T14:00:00.000Z',
      created_at: '2026-11-24T14:00:00.000Z',
    },
    {
      id: deterministicUuid(15, 5),
      module_id: modules[0].id,
      enseignant_id: teacherIds[5],
      titre: 'TP 1 : Implémentation Tri Fusion & Quicksort',
      description: 'Énoncé de travaux pratiques avec banc de test et mesure empirique de complexité.',
      type: 'PDF',
      type_ressource: 'TP',
      storage_path: 'algo3/tp1-tri-fusion-v1.pdf',
      taille_octets: 712000,
      version_courante: 1,
      visibilite: 'PUBLIEE',
      nombre_telechargements: 11,
      publie_le: '2026-11-26T08:30:00.000Z',
      created_at: '2026-11-26T08:30:00.000Z',
    },
    {
      id: deterministicUuid(15, 6),
      module_id: modules[3].id,
      enseignant_id: teacherIds[3],
      titre: 'Chapitre 1 : Modèle OSI & Architecture TCP/IP',
      description: 'Introduction aux couches réseau, encapsulation et adressage IPv4/CIDR.',
      type: 'PDF',
      type_ressource: 'COURS',
      storage_path: 'res1/chapitre-1-osi-tcpip-v1.pdf',
      taille_octets: 980500,
      version_courante: 1,
      visibilite: 'PUBLIEE',
      nombre_telechargements: 19,
      publie_le: '2026-11-28T10:15:00.000Z',
      created_at: '2026-11-28T10:15:00.000Z',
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
    {
      id: deterministicUuid(19, 3),
      ressource_id: ressources[2].id,
      numero_version: 1,
      fichier_path: 'sys2/td1-ordonnancement-v1.pdf',
      fichier_nom: 'td1-ordonnancement-v1.pdf',
      fichier_mime: 'application/pdf',
      taille_octets: 620400,
      checksum_sha256: null,
      note_version: 'Série TD 1',
      televerse_par: teacherIds[2],
      created_at: '2026-11-22T09:00:00.000Z',
    },
    {
      id: deterministicUuid(19, 4),
      ressource_id: ressources[3].id,
      numero_version: 1,
      fichier_path: 'algo3/td1-recurrences-v1.pdf',
      fichier_nom: 'td1-recurrences-v1.pdf',
      fichier_mime: 'application/pdf',
      taille_octets: 540200,
      checksum_sha256: null,
      note_version: 'Série TD 1 — Exercices & indications',
      televerse_par: teacherIds[0],
      created_at: '2026-11-24T14:00:00.000Z',
    },
    {
      id: deterministicUuid(19, 5),
      ressource_id: ressources[4].id,
      numero_version: 1,
      fichier_path: 'algo3/tp1-tri-fusion-v1.pdf',
      fichier_nom: 'tp1-tri-fusion-v1.pdf',
      fichier_mime: 'application/pdf',
      taille_octets: 712000,
      checksum_sha256: null,
      note_version: 'Énoncé TP1 en C/Python',
      televerse_par: teacherIds[5],
      created_at: '2026-11-26T08:30:00.000Z',
    },
    {
      id: deterministicUuid(19, 6),
      ressource_id: ressources[5].id,
      numero_version: 1,
      fichier_path: 'res1/chapitre-1-osi-tcpip-v1.pdf',
      fichier_nom: 'chapitre-1-osi-tcpip-v1.pdf',
      fichier_mime: 'application/pdf',
      taille_octets: 980500,
      checksum_sha256: null,
      note_version: 'Support de cours Chapitre 1',
      televerse_par: teacherIds[3],
      created_at: '2026-11-28T10:15:00.000Z',
    },
  ];

  const privateFiles = new Map<string, PrivateFileEntry>([
    [
      'algo3/chapitre-1-complexite-v1.pdf',
      {
        buffer: buildSeedPdfBuffer(
          'ALGO3',
          'Chapitre 1 : Complexite et Diviser pour Regner',
          'Cours officiel L3 Informatique - Dr. Kamel Bouzid'
        ),
        mimeType: 'application/pdf',
        fileName: 'chapitre-1-complexite-v1.pdf',
      },
    ],
    [
      'bdd2/tp1-indexation-v1.pdf',
      {
        buffer: buildSeedPdfBuffer(
          'BDD2',
          'TP 1 : Indexation B-Tree et Plans d Execution',
          'Travaux Pratiques L3 Informatique - Dr. Nadia Khelifi'
        ),
        mimeType: 'application/pdf',
        fileName: 'tp1-indexation-v1.pdf',
      },
    ],
    [
      'sys2/td1-ordonnancement-v1.pdf',
      {
        buffer: buildSeedPdfBuffer(
          'SYS2',
          'TD 1 : Ordonnancement et Semaphores POSIX',
          'Travaux Diriges L3 Informatique - Dr. Mourad Zerrouki'
        ),
        mimeType: 'application/pdf',
        fileName: 'td1-ordonnancement-v1.pdf',
      },
    ],
    [
      'algo3/td1-recurrences-v1.pdf',
      {
        buffer: buildSeedPdfBuffer(
          'ALGO3',
          'TD 1 : Recurrences et Theoreme Maitre',
          'Fiche d exercices corriges - Dr. Kamel Bouzid'
        ),
        mimeType: 'application/pdf',
        fileName: 'td1-recurrences-v1.pdf',
      },
    ],
    [
      'algo3/tp1-tri-fusion-v1.pdf',
      {
        buffer: buildSeedPdfBuffer(
          'ALGO3',
          'TP 1 : Implementation Tri Fusion & Quicksort',
          'Enonce TP1 avec banc de test - Dr. Leila Messaoudi'
        ),
        mimeType: 'application/pdf',
        fileName: 'tp1-tri-fusion-v1.pdf',
      },
    ],
    [
      'res1/chapitre-1-osi-tcpip-v1.pdf',
      {
        buffer: buildSeedPdfBuffer(
          'RES1',
          'Chapitre 1 : Modele OSI & Architecture TCP/IP',
          'Cours officiel L3 Informatique - Dr. Samira Brahimi'
        ),
        mimeType: 'application/pdf',
        fileName: 'chapitre-1-osi-tcpip-v1.pdf',
      },
    ],
    [
      'justifications/certificat-g1-02.pdf',
      {
        buffer: buildSeedPdfBuffer('JUSTIF', 'Certificat medical - CHU Annaba', 'Piece justificative G1'),
        mimeType: 'application/pdf',
        fileName: 'certificat-g1-02.pdf',
      },
    ],
    [
      'justifications/convocation-g2-01.pdf',
      {
        buffer: buildSeedPdfBuffer('JUSTIF', 'Convocation Administrative Officielle', 'Piece justificative G2'),
        mimeType: 'application/pdf',
        fileName: 'convocation-g2-01.pdf',
      },
    ],
  ]);

  const audit_logs: AuditLog[] = [
    {
      id: deterministicUuid(16, 1),
      entite_type: 'EMPLOI_DU_TEMPS',
      entite_id: EDT_SEC_A_ID,
      action: 'PUBLISH_EDT',
      acteur_id: CHEF_DEPT_ID,
      acteur_role: ROLES.N1_CHEF_DEPT,
      details: { code: 'EDT-INFO-SECA-S5', message: 'Publication initiale Section A' },
      created_at: '2026-09-17T09:00:00.000Z',
    },
  ];

  const notifications: Notification[] = [
    {
      id: deterministicUuid(17, 1),
      destinataire_id: g1Student1Id,
      titre: 'Séance ALGO3 ouverte au scan QR',
      message: 'Le cours ALGO3 en SALLE-I01 est ouvert pour la prise de présence.',
      type: 'PRESENCE',
      severite: 'INFO',
      lu: false,
      lue: false,
      lien_action: '/portal?tab=attendance',
      created_at: '2026-12-03T08:30:00.000Z',
    },
    {
      id: deterministicUuid(17, 2),
      destinataire_id: CHEF_DEPT_ID,
      titre: 'Nouveau justificatif en attente',
      message: 'Un étudiant du groupe G1-INFO-L3 a soumis un certificat médical.',
      type: 'JUSTIFICATIF',
      severite: 'INFO',
      lu: false,
      lue: false,
      lien_action: '/portal?tab=attendance',
      created_at: '2026-12-02T09:16:00.000Z',
    },
  ];

  const demandes_rattrapage: DemandeRattrapage[] = [
    {
      id: deterministicUuid(23, 1),
      seance_origine_id: seances[1].id,
      emploi_du_temps_id: EDT_SEC_A_ID,
      departement_id: DEPT_INFO_ID,
      enseignant_id: teacherIds[0],
      type_demande: 'RATTRAPAGE',
      motif_absence: 'Participation à une soutenance de doctorat',
      jour_semaine: 'JEUDI',
      creneau_horaire: '09:30-11:00',
      date_proposee: '2026-12-10',
      salle_code: 'SALLE-I03',
      remplacant_id: null,
      statut: 'EN_ATTENTE',
      traite_par: null,
      commentaire_decision: null,
      nouvelle_seance_id: null,
      soumis_a: '2026-12-02T14:00:00.000Z',
      traite_a: null,
      created_at: '2026-12-02T14:00:00.000Z',
      updated_at: '2026-12-02T14:00:00.000Z',
    },
  ];

  const calendrier_universitaire: CalendrierUniversitaire = {
    id: deterministicUuid(24, 1),
    annee_universitaire: ANNEE_UNIVERSITAIRE,
    semestre_1_debut: SEMESTER_START_DATE,
    semestre_1_fin: SEMESTER_END_DATE,
    semestre_2_debut: '2027-01-17',
    semestre_2_fin: '2027-05-13',
    jours_feries: [
      { date: '2026-10-12', label: 'Journée Universitaire (Jour férié démo)' },
      { date: '2026-11-01', label: 'Fête de la Révolution (1er Novembre)' },
    ],
    vacances: [
      { debut: '2026-12-20', fin: '2026-12-24', label: 'Vacances d’hiver (fin de semestre)' },
    ],
    ramadan_debut: '2026-11-23',
    ramadan_fin: '2026-12-19',
    periode_emd_debut: '2026-12-06',
    periode_emd_fin: '2026-12-17',
    saisi_par: RECTORAT_ID,
    updated_at: '2026-09-01T08:00:00.000Z',
  };

  const infoRooms = [
    'AMPHI-A',
    'AMPHI-B',
    'AMPHI-C',
    'AMPHI-D',
    'AMPHI-E',
    'SALLE-I01',
    'SALLE-I02',
    'SALLE-I03',
    'SALLE-I05',
    'SALLE-I06',
    'SALLE-I07',
    'SALLE-I08',
    'SALLE-I09',
    'SALLE-I10',
    'SALLE-I11',
    'SALLE-I12',
    'SALLE-TP1',
    'SALLE-TP2',
    'LABO-01',
    'LABO-02',
    'LABO-03',
    'LABO-04',
    'LABO-05',
    'LABO-06',
    'LABO-07',
  ];
  const mathRooms = ['AMPHI-A', 'AMPHI-B', 'SALLE-M01', 'SALLE-M02', 'SALLE-M03', 'SALLE-M05', 'SALLE-M06'];
  const attributions_salles: AttributionSalle[] = [
    ...infoRooms.map((code, idx) => ({
      id: deterministicUuid(25, idx + 1),
      salle_code: code,
      departement_id: DEPT_INFO_ID,
      semestre: 'S5',
      annee_universitaire: ANNEE_UNIVERSITAIRE,
      attribuee_par: DOYEN_ID,
      created_at: '2026-09-05T09:00:00.000Z',
    })),
    ...mathRooms.map((code, idx) => ({
      id: deterministicUuid(25, 40 + idx + 1),
      salle_code: code,
      departement_id: DEPT_MATH_ID,
      semestre: 'S5',
      annee_universitaire: ANNEE_UNIVERSITAIRE,
      attribuee_par: DOYEN_ID,
      created_at: '2026-09-05T09:00:00.000Z',
    })),
    ...['AMPHI-C', 'SALLE-M01'].map((code, idx) => ({
      id: deterministicUuid(25, 60 + idx + 1),
      salle_code: code,
      departement_id: DEPT_PHYS_ID,
      semestre: 'S5',
      annee_universitaire: ANNEE_UNIVERSITAIRE,
      attribuee_par: DOYEN_FS_ID,
      created_at: '2026-09-05T09:00:00.000Z',
    })),
    ...['AMPHI-B', 'SALLE-M02'].map((code, idx) => ({
      id: deterministicUuid(25, 70 + idx + 1),
      salle_code: code,
      departement_id: DEPT_CHIM_ID,
      semestre: 'S5',
      annee_universitaire: ANNEE_UNIVERSITAIRE,
      attribuee_par: DOYEN_FS_ID,
      created_at: '2026-09-05T09:00:00.000Z',
    })),
  ];

  const DEFAULT_NORMAL_SLOTS = [
    { numero: 1, debut: '08:00', fin: '09:30', label: '08:00-09:30' },
    { numero: 2, debut: '09:30', fin: '11:00', label: '09:30-11:00' },
    { numero: 3, debut: '11:00', fin: '12:30', label: '11:00-12:30' },
    { numero: 4, debut: '13:00', fin: '14:30', label: '13:00-14:30' },
    { numero: 5, debut: '14:30', fin: '16:00', label: '14:30-16:00' },
    { numero: 6, debut: '16:00', fin: '17:30', label: '16:00-17:30' },
  ];
  const DEFAULT_RAMADAN_SLOTS = [
    { numero: 1, debut: '08:30', fin: '09:30', label: '08:30-09:30' },
    { numero: 2, debut: '09:40', fin: '10:40', label: '09:40-10:40' },
    { numero: 3, debut: '10:50', fin: '11:50', label: '10:50-11:50' },
    { numero: 4, debut: '12:30', fin: '13:30', label: '12:30-13:30' },
    { numero: 5, debut: '13:40', fin: '14:40', label: '13:40-14:40' },
    { numero: 6, debut: '14:50', fin: '15:50', label: '14:50-15:50' },
  ];
  const grilles_horaires: GrilleHoraire[] = [
    {
      id: deterministicUuid(26, 1),
      departement_id: DEPT_INFO_ID,
      type: 'NORMALE',
      creneaux: DEFAULT_NORMAL_SLOTS,
      pause_debut: '12:30',
      pause_duree_min: 30,
      updated_by: CHEF_DEPT_ID,
    },
    {
      id: deterministicUuid(26, 2),
      departement_id: DEPT_INFO_ID,
      type: 'RAMADAN',
      creneaux: DEFAULT_RAMADAN_SLOTS,
      pause_debut: '11:50',
      pause_duree_min: 40,
      updated_by: CHEF_DEPT_ID,
    },
    {
      id: deterministicUuid(26, 3),
      departement_id: DEPT_MATH_ID,
      type: 'NORMALE',
      creneaux: DEFAULT_NORMAL_SLOTS,
      pause_debut: '12:30',
      pause_duree_min: 30,
      updated_by: CHEF_MATH_ID,
    },
    {
      id: deterministicUuid(26, 4),
      departement_id: DEPT_MATH_ID,
      type: 'RAMADAN',
      creneaux: DEFAULT_RAMADAN_SLOTS,
      pause_debut: '11:50',
      pause_duree_min: 40,
      updated_by: CHEF_MATH_ID,
    },
  ];

  const parametres_departement: ParametreDepartement[] = [
    {
      id: deterministicUuid(27, 1),
      departement_id: DEPT_INFO_ID,
      seuil_absences: 5,
      compter_absences_cm: false,
      ponderation_td: 1.0,
      ponderation_tp: 0.75,
      charges_reference: { PR: 6, MCA: 9, MCB: 9, MAA: 9, MAB: 9, VACATAIRE: 6 },
      delai_justification_jours: 3,
      fenetre_appel_min: 15,
      delai_detection_absent_min: 15,
      updated_by: CHEF_DEPT_ID,
    },
    {
      id: deterministicUuid(27, 2),
      departement_id: DEPT_MATH_ID,
      seuil_absences: 5,
      compter_absences_cm: false,
      ponderation_td: 1.0,
      ponderation_tp: 0.75,
      charges_reference: { PR: 6, MCA: 9, MCB: 9, MAA: 9, MAB: 9, VACATAIRE: 6 },
      delai_justification_jours: 3,
      fenetre_appel_min: 15,
      delai_detection_absent_min: 15,
      updated_by: CHEF_MATH_ID,
    },
    {
      id: deterministicUuid(27, 3),
      departement_id: DEPT_PHYS_ID,
      seuil_absences: 4,
      compter_absences_cm: false,
      ponderation_td: 1.0,
      ponderation_tp: 0.75,
      charges_reference: { PR: 6, MCA: 9, MCB: 9, MAA: 9, MAB: 9, VACATAIRE: 6 },
      delai_justification_jours: 3,
      fenetre_appel_min: 15,
      delai_detection_absent_min: 15,
      updated_by: DOYEN_FS_ID,
    },
    {
      id: deterministicUuid(27, 4),
      departement_id: DEPT_CHIM_ID,
      seuil_absences: 5,
      compter_absences_cm: false,
      ponderation_td: 1.0,
      ponderation_tp: 0.75,
      charges_reference: { PR: 6, MCA: 9, MCB: 9, MAA: 9, MAB: 9, VACATAIRE: 6 },
      delai_justification_jours: 3,
      fenetre_appel_min: 15,
      delai_detection_absent_min: 15,
      updated_by: DOYEN_FS_ID,
    },
  ];

  // 3 indebted students (Sara Mansouri etudiant.g2 has a debt in ALGO3 G1 F05)
  const inscriptions_dettes: InscriptionDette[] = [
    {
      id: deterministicUuid(28, 1),
      etudiant_id: g2Student1Id, // Sara Mansouri (F06)
      module_id: modules[0].id, // ALGO3
      groupe_dette_id: GRP_INFO_G1_ID, // F05 (overlaps with G2 on LUNDI 08:00-09:30!)
      seance_choisie_id: null,
      annee_universitaire: ANNEE_UNIVERSITAIRE,
      created_at: '2026-09-20T10:00:00.000Z',
    },
    {
      id: deterministicUuid(28, 2),
      etudiant_id: deterministicUuid(4, 32),
      module_id: modules[2].id, // SYS2
      groupe_dette_id: GRP_INFO_G1_ID,
      seance_choisie_id: null,
      annee_universitaire: ANNEE_UNIVERSITAIRE,
      created_at: '2026-09-20T10:00:00.000Z',
    },
    {
      id: deterministicUuid(28, 3),
      etudiant_id: deterministicUuid(4, 92),
      module_id: modules[1].id, // BDD2
      groupe_dette_id: GRP_INFO_G2_ID,
      seance_choisie_id: null,
      annee_universitaire: ANNEE_UNIVERSITAIRE,
      created_at: '2026-09-20T10:00:00.000Z',
    },
  ];

  // Pre-seeded M0 campaigns (INFO & MATH) with 5/6 INFO permanent teachers submitted (teacherIds[5] retardataire!)
  const CAMP_INFO_ID = deterministicUuid(29, 1);
  const CAMP_MATH_ID = deterministicUuid(29, 2);
  const campagnes_voeux: CampagneVoeux[] = [
    {
      id: CAMP_INFO_ID,
      departement_id: DEPT_INFO_ID,
      titre: 'Campagne de vœux pédagogiques — Informatique S5',
      semestre: 'S5',
      annee_universitaire: ANNEE_UNIVERSITAIRE,
      date_ouverture: '2026-09-01T08:00:00.000Z',
      date_cloture: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
      statut: 'OUVERTE',
      besoins: [
        { module_id: modules[0].id, cm_sections: 2, td_groupes: 3, tp_groupes: 2 },
        { module_id: modules[1].id, cm_sections: 2, td_groupes: 2, tp_groupes: 2 },
        { module_id: modules[2].id, cm_sections: 2, td_groupes: 2, tp_groupes: 0 },
        { module_id: modules[3].id, cm_sections: 2, td_groupes: 0, tp_groupes: 3 },
      ],
      relance_j2_envoyee: false,
      relance_j2_envoyee_a: null,
      created_by: CHEF_DEPT_ID,
      created_at: '2026-09-01T08:00:00.000Z',
      updated_at: '2026-09-01T08:00:00.000Z',
    },
    {
      id: CAMP_MATH_ID,
      departement_id: DEPT_MATH_ID,
      titre: 'Campagne de vœux pédagogiques — Mathématiques S5',
      semestre: 'S5',
      annee_universitaire: ANNEE_UNIVERSITAIRE,
      date_ouverture: '2026-09-01T08:00:00.000Z',
      date_cloture: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
      statut: 'OUVERTE',
      besoins: [
        { module_id: modules[4].id, cm_sections: 1, td_groupes: 2, tp_groupes: 0 },
        { module_id: modules[5].id, cm_sections: 1, td_groupes: 1, tp_groupes: 0 },
      ],
      relance_j2_envoyee: false,
      relance_j2_envoyee_a: null,
      created_by: CHEF_MATH_ID,
      created_at: '2026-09-01T08:00:00.000Z',
      updated_at: '2026-09-01T08:00:00.000Z',
    },
  ];

  // 7 of 8 permanent teachers submitted (>= 3 ranked choices each); teacherIds[5] (prof.gl) is the retardataire!
  const voeux: VoeuEnseignant[] = [
    {
      id: deterministicUuid(30, 1),
      campagne_id: CAMP_INFO_ID,
      enseignant_id: teacherIds[0], // Dr. Kamel Bouzid
      choix: [
        { rang: 1, module_id: modules[0].id, specialite: 'Algorithmique', niveau: 'L3', type: 'CM', creneaux_preferes: ['DIMANCHE 08:00-09:30'], creneaux_indisponibles: ['JEUDI 16:00-17:30'], remarque: 'Priorité cours magistral' },
        { rang: 2, module_id: modules[0].id, specialite: 'Algorithmique', niveau: 'L3', type: 'TD', creneaux_preferes: ['LUNDI 08:00-09:30'], creneaux_indisponibles: ['JEUDI 16:00-17:30'] },
        { rang: 3, module_id: modules[0].id, specialite: 'Algorithmique', niveau: 'L3', type: 'TP', creneaux_preferes: ['MARDI 09:30-11:00'], creneaux_indisponibles: ['JEUDI 16:00-17:30'] },
      ],
      creneaux_preferes: ['DIMANCHE 08:00-09:30', 'LUNDI 08:00-09:30'],
      creneaux_indisponibles: ['JEUDI 16:00-17:30'],
      remarque: 'Disponible Dimanche à Mercredi matin',
      soumis_a: '2026-09-05T10:00:00.000Z',
    },
    {
      id: deterministicUuid(30, 2),
      campagne_id: CAMP_INFO_ID,
      enseignant_id: teacherIds[1], // Dr. Nadia Khelifi
      choix: [
        { rang: 1, module_id: modules[1].id, specialite: 'Bases de Données', niveau: 'L3', type: 'CM', creneaux_preferes: ['DIMANCHE 09:30-11:00'], creneaux_indisponibles: ['JEUDI 14:30-16:00'] },
        { rang: 2, module_id: modules[1].id, specialite: 'Bases de Données', niveau: 'L3', type: 'TD', creneaux_preferes: ['LUNDI 13:00-14:30'], creneaux_indisponibles: ['JEUDI 14:30-16:00'] },
        { rang: 3, module_id: modules[1].id, specialite: 'Bases de Données', niveau: 'L3', type: 'TP', creneaux_preferes: ['MARDI 14:30-16:00'], creneaux_indisponibles: ['JEUDI 14:30-16:00'] },
      ],
      creneaux_preferes: ['DIMANCHE 09:30-11:00', 'LUNDI 13:00-14:30'],
      creneaux_indisponibles: ['JEUDI 14:30-16:00'],
      remarque: 'Préférence pour les créneaux de matinée',
      soumis_a: '2026-09-06T09:30:00.000Z',
    },
    {
      id: deterministicUuid(30, 3),
      campagne_id: CAMP_INFO_ID,
      enseignant_id: teacherIds[2], // Dr. Mourad Zerrouki
      choix: [
        { rang: 1, module_id: modules[2].id, specialite: 'Systèmes', niveau: 'L3', type: 'CM', creneaux_preferes: ['MARDI 09:30-11:00'], creneaux_indisponibles: ['DIMANCHE 08:00-09:30'] },
        { rang: 2, module_id: modules[2].id, specialite: 'Systèmes', niveau: 'L3', type: 'TD', creneaux_preferes: ['MERCREDI 11:00-12:30'], creneaux_indisponibles: ['DIMANCHE 08:00-09:30'] },
        { rang: 3, module_id: modules[0].id, specialite: 'Algorithmique', niveau: 'L3', type: 'TD', creneaux_preferes: ['LUNDI 09:30-11:00'], creneaux_indisponibles: ['DIMANCHE 08:00-09:30'] },
      ],
      creneaux_preferes: ['MARDI 09:30-11:00', 'MERCREDI 11:00-12:30'],
      creneaux_indisponibles: ['DIMANCHE 08:00-09:30'],
      remarque: 'Réunion labo le dimanche matin',
      soumis_a: '2026-09-06T14:00:00.000Z',
    },
    {
      id: deterministicUuid(30, 4),
      campagne_id: CAMP_INFO_ID,
      enseignant_id: teacherIds[3], // Dr. Samira Brahimi
      choix: [
        { rang: 1, module_id: modules[3].id, specialite: 'Réseaux', niveau: 'L3', type: 'CM', creneaux_preferes: ['LUNDI 11:00-12:30'], creneaux_indisponibles: [] },
        { rang: 2, module_id: modules[3].id, specialite: 'Réseaux', niveau: 'L3', type: 'TP', creneaux_preferes: ['MERCREDI 11:00-12:30'], creneaux_indisponibles: [] },
        { rang: 3, module_id: modules[2].id, specialite: 'Systèmes', niveau: 'L3', type: 'TD', creneaux_preferes: ['JEUDI 09:30-11:00'], creneaux_indisponibles: [] },
      ],
      creneaux_preferes: ['LUNDI 11:00-12:30', 'MERCREDI 11:00-12:30'],
      creneaux_indisponibles: [],
      remarque: '2 TP maximum par semaine souhaités',
      soumis_a: '2026-09-07T11:20:00.000Z',
    },
    {
      id: deterministicUuid(30, 5),
      campagne_id: CAMP_INFO_ID,
      enseignant_id: teacherIds[4], // Pr. Farid Haddad
      choix: [
        { rang: 1, module_id: modules[0].id, specialite: 'Algorithmique', niveau: 'L3', type: 'CM', creneaux_preferes: ['DIMANCHE 11:00-12:30'], creneaux_indisponibles: ['JEUDI 08:00-09:30'] },
        { rang: 2, module_id: modules[1].id, specialite: 'Bases de Données', niveau: 'L3', type: 'CM', creneaux_preferes: ['LUNDI 11:00-12:30'], creneaux_indisponibles: ['JEUDI 08:00-09:30'] },
        { rang: 3, module_id: modules[0].id, specialite: 'Algorithmique', niveau: 'L3', type: 'TD', creneaux_preferes: ['MARDI 11:00-12:30'], creneaux_indisponibles: ['JEUDI 08:00-09:30'] },
      ],
      creneaux_preferes: ['DIMANCHE 11:00-12:30'],
      creneaux_indisponibles: ['JEUDI 08:00-09:30'],
      remarque: 'Grade Pr : charge de référence 6h',
      soumis_a: '2026-09-08T15:00:00.000Z',
    },
    {
      id: deterministicUuid(30, 6),
      campagne_id: CAMP_MATH_ID,
      enseignant_id: teacherIds[6], // Pr. Rachid Toumi
      choix: [
        { rang: 1, module_id: modules[4].id, specialite: 'Analyse Numérique', niveau: 'L3', type: 'CM', creneaux_preferes: ['MERCREDI 08:00-09:30'], creneaux_indisponibles: [] },
        { rang: 2, module_id: modules[4].id, specialite: 'Analyse Numérique', niveau: 'L3', type: 'TD', creneaux_preferes: ['DIMANCHE 09:30-11:00'], creneaux_indisponibles: [] },
        { rang: 3, module_id: modules[5].id, specialite: 'Probabilités', niveau: 'L3', type: 'TD', creneaux_preferes: ['LUNDI 09:30-11:00'], creneaux_indisponibles: [] },
      ],
      creneaux_preferes: ['MERCREDI 08:00-09:30', 'DIMANCHE 09:30-11:00'],
      creneaux_indisponibles: [],
      remarque: '',
      soumis_a: '2026-09-05T12:00:00.000Z',
    },
    {
      id: deterministicUuid(30, 7),
      campagne_id: CAMP_MATH_ID,
      enseignant_id: teacherIds[7], // Dr. Houda Belkacem
      choix: [
        { rang: 1, module_id: modules[5].id, specialite: 'Probabilités', niveau: 'L3', type: 'CM', creneaux_preferes: ['JEUDI 08:00-09:30'], creneaux_indisponibles: [] },
        { rang: 2, module_id: modules[5].id, specialite: 'Probabilités', niveau: 'L3', type: 'TD', creneaux_preferes: ['MARDI 09:30-11:00'], creneaux_indisponibles: [] },
        { rang: 3, module_id: modules[4].id, specialite: 'Analyse Numérique', niveau: 'L3', type: 'TD', creneaux_preferes: ['LUNDI 11:00-12:30'], creneaux_indisponibles: [] },
      ],
      creneaux_preferes: ['JEUDI 08:00-09:30'],
      creneaux_indisponibles: [],
      remarque: '',
      soumis_a: '2026-09-06T16:15:00.000Z',
    },
    {
      id: deterministicUuid(30, 8),
      campagne_id: CAMP_INFO_ID,
      enseignant_id: teacherIds[10], // M. Karim Mansouri (MAB)
      choix: [
        { rang: 1, module_id: modules[0].id, specialite: 'Algorithmique', niveau: 'L3', type: 'TD', creneaux_preferes: ['DIMANCHE 14:30-16:00'], creneaux_indisponibles: [] },
        { rang: 2, module_id: modules[0].id, specialite: 'Algorithmique', niveau: 'L3', type: 'TP', creneaux_preferes: ['LUNDI 14:30-16:00'], creneaux_indisponibles: [] },
        { rang: 3, module_id: modules[0].id, specialite: 'Algorithmique', niveau: 'L3', type: 'TD', creneaux_preferes: ['MERCREDI 08:00-09:30'], creneaux_indisponibles: [] },
      ],
      creneaux_preferes: ['DIMANCHE 14:30-16:00'],
      creneaux_indisponibles: [],
      remarque: 'Grade MAB : TD/TP uniquement',
      soumis_a: '2026-09-07T09:00:00.000Z',
    },
    {
      id: deterministicUuid(30, 9),
      campagne_id: CAMP_INFO_ID,
      enseignant_id: teacherIds[11], // Mme Salima Boudjemaa (MAA)
      choix: [
        { rang: 1, module_id: modules[0].id, specialite: 'Algorithmique', niveau: 'L3', type: 'TD', creneaux_preferes: ['MARDI 14:30-16:00'], creneaux_indisponibles: [] },
        { rang: 2, module_id: modules[0].id, specialite: 'Algorithmique', niveau: 'L3', type: 'TP', creneaux_preferes: ['JEUDI 09:30-11:00'], creneaux_indisponibles: [] },
        { rang: 3, module_id: modules[0].id, specialite: 'Algorithmique', niveau: 'L3', type: 'TD', creneaux_preferes: ['SAMEDI 11:00-12:30'], creneaux_indisponibles: [] },
      ],
      creneaux_preferes: ['MARDI 14:30-16:00'],
      creneaux_indisponibles: [],
      remarque: 'Grade MAA : TD/TP (CM sur dérogation)',
      soumis_a: '2026-09-07T09:30:00.000Z',
    },
    // Wishes for expanded permanent INFO teachers (indices 12..31 except vacataire idx 17)
    // Keeping teacherIds[5] (prof.gl@ubma.dz) as the ONLY unsubmitted INFO retardataire!
    ...[
      { idx: 12, mods: [7, 12, 13], types: ['CM', 'CM', 'TP'] as const, pref: ['DIMANCHE 08:00-09:30', 'LUNDI 09:30-11:00'], unavail: ['JEUDI 14:30-16:00'] },
      { idx: 13, mods: [10, 13, 7], types: ['CM', 'TP', 'TP'] as const, pref: ['LUNDI 08:00-09:30', 'MARDI 11:00-12:30'], unavail: ['SAMEDI 16:00-17:30'] },
      { idx: 14, mods: [14, 12, 10], types: ['CM', 'TD', 'TD'] as const, pref: ['DIMANCHE 11:00-12:30', 'MERCREDI 08:00-09:30'], unavail: [] },
      { idx: 15, mods: [7, 10, 12], types: ['CM', 'TD', 'TP'] as const, pref: ['MARDI 08:00-09:30', 'JEUDI 09:30-11:00'], unavail: ['DIMANCHE 16:00-17:30'] },
      { idx: 16, mods: [7, 12, 14], types: ['TP', 'TD', 'TP'] as const, pref: ['MERCREDI 09:30-11:00', 'JEUDI 11:00-12:30'], unavail: [] },
      { idx: 18, mods: [6, 6, 6], types: ['CM', 'TD', 'TP'] as const, pref: ['DIMANCHE 09:30-11:00', 'LUNDI 11:00-12:30'], unavail: ['JEUDI 16:00-17:30'] },
      { idx: 19, mods: [6, 6, 6], types: ['CM', 'TD', 'TP'] as const, pref: ['LUNDI 08:00-09:30', 'MARDI 09:30-11:00'], unavail: [] },
      { idx: 20, mods: [6, 6, 6], types: ['TD', 'TP', 'TD'] as const, pref: ['MARDI 14:30-16:00', 'MERCREDI 13:00-14:30'], unavail: ['SAMEDI 08:00-09:30'] },
      { idx: 21, mods: [8, 8, 8], types: ['CM', 'TD', 'TD'] as const, pref: ['DIMANCHE 13:00-14:30', 'LUNDI 14:30-16:00'], unavail: [] },
      { idx: 22, mods: [8, 8, 8], types: ['CM', 'TD', 'TD'] as const, pref: ['SAMEDI 09:30-11:00', 'MERCREDI 08:00-09:30'], unavail: [] },
      { idx: 23, mods: [8, 8, 8], types: ['TD', 'TD', 'TD'] as const, pref: ['JEUDI 08:00-09:30', 'DIMANCHE 14:30-16:00'], unavail: ['LUNDI 16:00-17:30'] },
      { idx: 24, mods: [11, 11, 11], types: ['CM', 'TD', 'TP'] as const, pref: ['LUNDI 09:30-11:00', 'MARDI 13:00-14:30'], unavail: [] },
      { idx: 25, mods: [11, 11, 11], types: ['TD', 'TP', 'TD'] as const, pref: ['MERCREDI 11:00-12:30', 'JEUDI 13:00-14:30'], unavail: [] },
      { idx: 26, mods: [16, 18, 16], types: ['CM', 'CM', 'TP'] as const, pref: ['DIMANCHE 11:00-12:30', 'MARDI 08:00-09:30'], unavail: [] },
      { idx: 27, mods: [16, 18, 16], types: ['TD', 'TP', 'CM'] as const, pref: ['SAMEDI 11:00-12:30', 'MERCREDI 14:30-16:00'], unavail: [] },
      { idx: 28, mods: [15, 17, 15], types: ['CM', 'CM', 'TP'] as const, pref: ['LUNDI 13:00-14:30', 'JEUDI 08:00-09:30'], unavail: [] },
      { idx: 29, mods: [15, 17, 15], types: ['TD', 'TP', 'CM'] as const, pref: ['MARDI 11:00-12:30', 'MERCREDI 09:30-11:00'], unavail: [] },
      { idx: 30, mods: [9, 9, 9], types: ['CM', 'TD', 'TD'] as const, pref: ['DIMANCHE 08:00-09:30', 'MERCREDI 11:00-12:30'], unavail: ['JEUDI 16:00-17:30'] },
      { idx: 31, mods: [9, 9, 9], types: ['TD', 'TD', 'TD'] as const, pref: ['LUNDI 14:30-16:00', 'SAMEDI 09:30-11:00'], unavail: [] },
    ].map((w, k) => ({
      id: deterministicUuid(30, 10 + k),
      campagne_id: CAMP_INFO_ID,
      enseignant_id: teacherIds[w.idx],
      choix: [
        {
          rang: 1,
          module_id: modules[w.mods[0]].id,
          specialite: modules[w.mods[0]].specialite ?? 'Informatique',
          niveau: modules[w.mods[0]].niveau ?? 'L1',
          type: w.types[0],
          creneaux_preferes: [w.pref[0]],
          creneaux_indisponibles: w.unavail,
        },
        {
          rang: 2,
          module_id: modules[w.mods[1]].id,
          specialite: modules[w.mods[1]].specialite ?? 'Informatique',
          niveau: modules[w.mods[1]].niveau ?? 'L1',
          type: w.types[1],
          creneaux_preferes: [w.pref[1]],
          creneaux_indisponibles: w.unavail,
        },
        {
          rang: 3,
          module_id: modules[w.mods[2]].id,
          specialite: modules[w.mods[2]].specialite ?? 'Informatique',
          niveau: modules[w.mods[2]].niveau ?? 'L1',
          type: w.types[2],
          creneaux_preferes: w.pref,
          creneaux_indisponibles: w.unavail,
        },
      ],
      creneaux_preferes: w.pref,
      creneaux_indisponibles: w.unavail,
      remarque: '',
      soumis_a: '2026-09-07T10:00:00.000Z',
    })),
  ];

  const affectations: AffectationCharge[] = [];
  const absences_enseignants: AbsenceEnseignant[] = [];
  // R2 starts with zero delegated permissions until N2 grants them explicitly.
  const delegations: DelegationRecord[] = [];

  return {
    facultes,
    departements,
    sections,
    groupes,
    utilisateurs,
    etudiant_groupes,
    semestres,
    semestre_modules,
    semestre_sections,
    modules,
    module_enseignants,
    module_groupes,
    salles,
    emplois_du_temps,
    seances,
    seance_occurrences,
    demandes_rattrapage,
    sessions_qr,
    presences,
    justificatifs,
    ressources,
    ressource_versions,
    privateFiles,
    audit_logs,
    notifications,
    calendrier_universitaire,
    attributions_salles,
    grilles_horaires,
    parametres_departement,
    inscriptions_dettes,
    campagnes_voeux: includeDefaultWishes ? campagnes_voeux : ([] as CampagneVoeux[]),
    voeux: includeDefaultWishes ? voeux : ([] as VoeuEnseignant[]),
    affectations,
    absences_enseignants,
    delegations,
  };
}
