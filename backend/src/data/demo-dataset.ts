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
}

export function createDemoDataset(passwordRounds = 8): DemoDataset {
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

  // 2. Departments
  const DEPT_INFO_ID = deterministicUuid(2, 1);
  const DEPT_MATH_ID = deterministicUuid(2, 2);
  const departements: Departement[] = [
    { id: DEPT_INFO_ID, faculte_id: FACULTE_ID, code: 'INFO', nom: 'Informatique' },
    { id: DEPT_MATH_ID, faculte_id: FACULTE_ID, code: 'MATH', nom: 'Mathématiques' },
  ];

  // 3. Sections (L3 Info has 2 sections with independent CM schedules; L3 Math has 1 section)
  const SEC_INFO_A_ID = deterministicUuid(20, 1);
  const SEC_INFO_B_ID = deterministicUuid(20, 2);
  const SEC_MATH_A_ID = deterministicUuid(20, 3);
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
  ];

  // 4. Groups inside Sections (Algerian university naming: F05..F07 for Sec A, N07..N09 for Sec B)
  const GRP_INFO_G1_ID = deterministicUuid(3, 1);
  const GRP_INFO_G2_ID = deterministicUuid(3, 2);
  const GRP_MATH_G1_ID = deterministicUuid(3, 3);
  const GRP_INFO_G3_ID = deterministicUuid(3, 4);
  const GRP_INFO_G4_ID = deterministicUuid(3, 5);
  const GRP_INFO_G5_ID = deterministicUuid(3, 6);
  const GRP_INFO_G6_ID = deterministicUuid(3, 7);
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

  // 8 Permanent Teachers (teacherIds[5] teaches across INFO & MATH) + 2 Vacataires
  const TEACHERS_SEED = [
    { email: 'prof.algo@ubma.dz', prenom: 'Kamel', nom: 'Bouzid', nom_complet: 'Dr. Kamel Bouzid', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Algorithmique', statut_enseignant: 'PERMANENT' as const, grade: 'MCA' as const },
    { email: 'prof.bdd@ubma.dz', prenom: 'Nadia', nom: 'Khelifi', nom_complet: 'Dr. Nadia Khelifi', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Bases de Données', statut_enseignant: 'PERMANENT' as const, grade: 'MCB' as const },
    { email: 'prof.sys@ubma.dz', prenom: 'Mourad', nom: 'Zerrouki', nom_complet: 'Dr. Mourad Zerrouki', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Systèmes', statut_enseignant: 'PERMANENT' as const, grade: 'MCB' as const },
    { email: 'prof.res@ubma.dz', prenom: 'Samira', nom: 'Brahimi', nom_complet: 'Dr. Samira Brahimi', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Réseaux', statut_enseignant: 'PERMANENT' as const, grade: 'MAA' as const },
    { email: 'prof.ia@ubma.dz', prenom: 'Farid', nom: 'Haddad', nom_complet: 'Pr. Farid Haddad', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Intelligence Artificielle', statut_enseignant: 'PERMANENT' as const, grade: 'PR' as const },
    { email: 'prof.gl@ubma.dz', prenom: 'Leila', nom: 'Messaoudi', nom_complet: 'Dr. Leila Messaoudi', departement_id: DEPT_INFO_ID, departement_secondaire_id: DEPT_MATH_ID, specialite: 'Algorithmique', statut_enseignant: 'PERMANENT' as const, grade: 'MCB' as const },
    { email: 'prof.analyse@ubma.dz', prenom: 'Rachid', nom: 'Toumi', nom_complet: 'Pr. Rachid Toumi', departement_id: DEPT_MATH_ID, departement_secondaire_id: null as string | null, specialite: 'Analyse Numérique', statut_enseignant: 'PERMANENT' as const, grade: 'PR' as const },
    { email: 'prof.proba@ubma.dz', prenom: 'Houda', nom: 'Belkacem', nom_complet: 'Dr. Houda Belkacem', departement_id: DEPT_MATH_ID, departement_secondaire_id: null as string | null, specialite: 'Probabilités', statut_enseignant: 'PERMANENT' as const, grade: 'MCA' as const },
    { email: 'vac.info@ubma.dz', prenom: 'Youssef', nom: 'Guendouz', nom_complet: 'M. Youssef Guendouz (Vacataire)', departement_id: DEPT_INFO_ID, departement_secondaire_id: null as string | null, specialite: 'Réseaux', statut_enseignant: 'VACATAIRE' as const, grade: 'VACATAIRE' as const },
    { email: 'vac.math@ubma.dz', prenom: 'Amira', nom: 'Ferhat', nom_complet: 'Mme Amira Ferhat (Vacataire)', departement_id: DEPT_MATH_ID, departement_secondaire_id: null as string | null, specialite: 'Analyse Numérique', statut_enseignant: 'VACATAIRE' as const, grade: 'VACATAIRE' as const },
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
      actif: true,
    });
  });

  // Staff accounts
  const ATS_ID = deterministicUuid(7, 1);
  const CHEF_DEPT_ID = deterministicUuid(7, 2);
  const DOYEN_ID = deterministicUuid(7, 3);
  const RECTORAT_ID = deterministicUuid(7, 4);
  const CHEF_MATH_ID = deterministicUuid(7, 5);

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
  ];

  // 6b. Qualified Teachers per Module (strictly matching teacher specialty/domain!)
  const moduleTeacherPairs: Array<[number, number]> = [
    [0, 0], [0, 5], // ALGO3 (Algorithmique): Bouzid, Messaoudi
    [1, 1],         // BDD2 (Bases de Données): Khelifi
    [2, 2],         // SYS2 (Systèmes): Zerrouki
    [3, 3],         // RES1 (Réseaux): Brahimi
    [4, 6],         // ANA3 (Analyse Numérique): Toumi
    [5, 7],         // PROB2 (Probabilités): Belkacem
  ];
  const module_enseignants: ModuleEnseignant[] = moduleTeacherPairs.map(([mIdx, tIdx], idx) => ({
    id: deterministicUuid(21, idx + 1),
    module_id: modules[mIdx].id,
    enseignant_id: teacherIds[tIdx],
  }));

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
  ];

  // 9. Emplois du temps (Section B is BROUILLON for N1 demo; Section A & Math A are PUBLIE)
  const EDT_SEC_B_ID = deterministicUuid(11, 1);
  const EDT_SEC_A_ID = deterministicUuid(11, 2);
  const EDT_MATH_A_ID = deterministicUuid(11, 3);

  const emplois_du_temps: EmploiDuTemps[] = [
    {
      id: EDT_SEC_B_ID,
      code: 'EDT-INFO-SECB-S5',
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
  ];

  // Generate semester occurrences for all PUBLIEE seances (skipping public holidays RG-20)
  const SEED_HOLIDAY_DATES = new Set(['2026-10-12', '2026-11-01']);
  const seance_occurrences: SeanceOccurrence[] = [];
  let occSeq = 1;
  for (const s of seances) {
    if (s.statut !== 'PUBLIEE') continue;
    const dates = generateSemesterOccurrenceDates(
      SEMESTER_START_DATE,
      SEMESTER_END_DATE,
      s.jour_semaine ?? 'DIMANCHE'
    );
    for (const dateStr of dates) {
      if (SEED_HOLIDAY_DATES.has(dateStr)) continue;
      seance_occurrences.push({
        id: deterministicUuid(22, occSeq),
        seance_id: s.id,
        date_seance: dateStr,
        jour_semaine: s.jour_semaine ?? 'DIMANCHE',
        creneau_horaire: s.creneau_horaire ?? '08:00-09:30',
        heure_debut: s.heure_debut,
        heure_fin: s.heure_fin,
        salle_code: s.salle_code,
        enseignant_id: s.enseignant_id,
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

  const infoRooms = ['AMPHI-A', 'AMPHI-B', 'SALLE-I01', 'SALLE-I02', 'SALLE-I03', 'SALLE-TP1', 'SALLE-TP2'];
  const mathRooms = ['AMPHI-A', 'AMPHI-B', 'SALLE-M01', 'SALLE-M02', 'SALLE-M03'];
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
      id: deterministicUuid(25, 20 + idx + 1),
      salle_code: code,
      departement_id: DEPT_MATH_ID,
      semestre: 'S5',
      annee_universitaire: ANNEE_UNIVERSITAIRE,
      attribuee_par: DOYEN_ID,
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
  ];

  const affectations: AffectationCharge[] = [];
  const absences_enseignants: AbsenceEnseignant[] = [];

  return {
    facultes,
    departements,
    sections,
    groupes,
    utilisateurs,
    etudiant_groupes,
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
    campagnes_voeux,
    voeux,
    affectations,
    absences_enseignants,
  };
}
