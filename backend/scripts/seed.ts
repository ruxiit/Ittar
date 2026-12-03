import bcrypt from 'bcryptjs';
import type { PostgrestError } from '@supabase/supabase-js';
import { supabaseAdmin, isSupabaseConfigured } from '../config/supabase.js';
import type {
  Departement,
  EmploiDuTemps,
  Faculte,
  Groupe,
  Module,
  Role,
  Seance,
  Utilisateur,
} from '../src/types/domain.js';

const DEMO_PASSWORD = 'Ittar2026!';
const ANNEE_UNIVERSITAIRE = '2025-2026';

function assertNoError(error: PostgrestError | null, context: string): void {
  if (error) {
    throw new Error(`[seed] ${context}: ${error.message}`);
  }
}

function assertData<T>(data: T | null, context: string): T {
  if (!data) {
    throw new Error(`[seed] ${context}: no data returned`);
  }
  return data;
}

interface StaffSeedInput {
  email: string;
  nom: string;
  prenom: string;
  role: Role;
  matricule: string;
  departement_id: string | null;
  faculte_id: string | null;
}

async function seed(): Promise<void> {
  if (!isSupabaseConfigured() || !supabaseAdmin) {
    console.log(
      '[seed] Supabase is not configured yet. Please set supabase.url, supabase.anonKey, and supabase.serviceRoleKey in backend/config/index.ts (no .env), then re-run `npm run seed`.'
    );
    process.exit(0);
  }

  console.log('[seed] Starting idempotent seed for Ittar (UBMA PUI R2)...');

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  // 1. Faculty (1)
  const { data: faculteRaw, error: facError } = await supabaseAdmin
    .from('facultes')
    .upsert(
      {
        code: 'FSI',
        nom: "Faculté des Sciences de l'Ingénieur",
      },
      { onConflict: 'code' }
    )
    .select()
    .single();
  assertNoError(facError, 'upsert facultes');
  const faculte = assertData(faculteRaw as Faculte | null, 'upsert facultes');

  // 2. Departments (2)
  const { data: departementsRaw, error: deptError } = await supabaseAdmin
    .from('departements')
    .upsert(
      [
        {
          code: 'INFO',
          nom: 'Informatique',
          faculte_id: faculte.id,
        },
        {
          code: 'MATH',
          nom: 'Mathématiques',
          faculte_id: faculte.id,
        },
      ],
      { onConflict: 'code' }
    )
    .select();
  assertNoError(deptError, 'upsert departements');
  const departements = assertData(departementsRaw as Departement[] | null, 'upsert departements');

  const deptByCode = Object.fromEntries(departements.map((d) => [d.code, d])) as Record<
    string,
    Departement
  >;
  const infoDept = deptByCode.INFO;
  const mathDept = deptByCode.MATH;

  // 3. Groups (3)
  const { data: groupesRaw, error: grpError } = await supabaseAdmin
    .from('groupes')
    .upsert(
      [
        {
          code: 'G1-INFO-L3',
          nom: 'Groupe 1 — Informatique L3',
          niveau: 'L3',
          filiere: 'Informatique',
          annee_universitaire: ANNEE_UNIVERSITAIRE,
          effectif_max: 35,
          departement_id: infoDept.id,
        },
        {
          code: 'G2-INFO-L3',
          nom: 'Groupe 2 — Informatique L3',
          niveau: 'L3',
          filiere: 'Informatique',
          annee_universitaire: ANNEE_UNIVERSITAIRE,
          effectif_max: 35,
          departement_id: infoDept.id,
        },
        {
          code: 'G1-MATH-L3',
          nom: 'Groupe 1 — Mathématiques L3',
          niveau: 'L3',
          filiere: 'Mathématiques',
          annee_universitaire: ANNEE_UNIVERSITAIRE,
          effectif_max: 35,
          departement_id: mathDept.id,
        },
      ],
      { onConflict: 'code' }
    )
    .select();
  assertNoError(grpError, 'upsert groupes');
  const groupes = assertData(groupesRaw as Groupe[] | null, 'upsert groupes');

  const groupByCode = Object.fromEntries(groupes.map((g) => [g.code, g])) as Record<
    string,
    Groupe
  >;

  // 4. Staff, Teachers (8), ATS (1), Chef Dept (1), Doyen (1), Rectorat (1)
  const staffSeeds: StaffSeedInput[] = [
    // 8 Teachers (A2_ENSEIGNANT)
    {
      email: 'prof.algo@ubma.dz',
      nom: 'Benali',
      prenom: 'Karim',
      role: 'A2_ENSEIGNANT',
      matricule: 'ENS-2026-001',
      departement_id: infoDept.id,
      faculte_id: faculte.id,
    },
    {
      email: 'prof.bdd@ubma.dz',
      nom: 'Mansouri',
      prenom: 'Samira',
      role: 'A2_ENSEIGNANT',
      matricule: 'ENS-2026-002',
      departement_id: infoDept.id,
      faculte_id: faculte.id,
    },
    {
      email: 'prof.gl@ubma.dz',
      nom: 'Khelifi',
      prenom: 'Nabil',
      role: 'A2_ENSEIGNANT',
      matricule: 'ENS-2026-003',
      departement_id: infoDept.id,
      faculte_id: faculte.id,
    },
    {
      email: 'prof.reseaux@ubma.dz',
      nom: 'Boudiaf',
      prenom: 'Yasmine',
      role: 'A2_ENSEIGNANT',
      matricule: 'ENS-2026-004',
      departement_id: infoDept.id,
      faculte_id: faculte.id,
    },
    {
      email: 'prof.se@ubma.dz',
      nom: 'Ziani',
      prenom: 'Mohamed',
      role: 'A2_ENSEIGNANT',
      matricule: 'ENS-2026-005',
      departement_id: infoDept.id,
      faculte_id: faculte.id,
    },
    {
      email: 'prof.ia@ubma.dz',
      nom: 'Haddad',
      prenom: 'Amira',
      role: 'A2_ENSEIGNANT',
      matricule: 'ENS-2026-006',
      departement_id: infoDept.id,
      faculte_id: faculte.id,
    },
    {
      email: 'prof.analyse@ubma.dz',
      nom: 'Toumi',
      prenom: 'Rachid',
      role: 'A2_ENSEIGNANT',
      matricule: 'ENS-2026-007',
      departement_id: mathDept.id,
      faculte_id: faculte.id,
    },
    {
      email: 'prof.algebre@ubma.dz',
      nom: 'Belkacem',
      prenom: 'Meriem',
      role: 'A2_ENSEIGNANT',
      matricule: 'ENS-2026-008',
      departement_id: mathDept.id,
      faculte_id: faculte.id,
    },
    // 1 ATS (A3_ATS)
    {
      email: 'ats@ubma.dz',
      nom: 'Cherif',
      prenom: 'Sofiane',
      role: 'A3_ATS',
      matricule: 'ATS-2026-001',
      departement_id: infoDept.id,
      faculte_id: faculte.id,
    },
    // 1 Chef de Département (N1_CHEF_DEPT)
    {
      email: 'chef.dept@ubma.dz',
      nom: 'Mebarki',
      prenom: 'Farid',
      role: 'N1_CHEF_DEPT',
      matricule: 'CD-2026-001',
      departement_id: infoDept.id,
      faculte_id: faculte.id,
    },
    // 1 Doyen (N2_DOYEN)
    {
      email: 'doyen@ubma.dz',
      nom: 'Rahmani',
      prenom: 'Abdelkader',
      role: 'N2_DOYEN',
      matricule: 'DOY-2026-001',
      departement_id: null,
      faculte_id: faculte.id,
    },
    // 1 Rectorat (N3_RECTORAT)
    {
      email: 'rectorat@ubma.dz',
      nom: 'Benabdallah',
      prenom: 'Salim',
      role: 'N3_RECTORAT',
      matricule: 'REC-2026-001',
      departement_id: null,
      faculte_id: null,
    },
  ];

  const staffPayload = staffSeeds.map((u) => ({
    ...u,
    mot_de_passe_hash: passwordHash,
    actif: true,
  }));

  const { data: staffUsersRaw, error: staffError } = await supabaseAdmin
    .from('utilisateurs')
    .upsert(staffPayload, { onConflict: 'email' })
    .select();
  assertNoError(staffError, 'upsert staff & teachers');
  const staffUsers = assertData(staffUsersRaw as Utilisateur[] | null, 'upsert staff & teachers');

  const userByEmail = Object.fromEntries(staffUsers.map((u) => [u.email, u])) as Record<
    string,
    Utilisateur
  >;

  // 5. Students: 30 per group = 90 total
  const groupStudentSpecs = [
    {
      groupCode: 'G1-INFO-L3',
      deptId: infoDept.id,
      firstEmail: 'etudiant.g1@ubma.dz',
      prefix: 'etudiant.g1',
      matriculePrefix: 'ETU-G1I',
    },
    {
      groupCode: 'G2-INFO-L3',
      deptId: infoDept.id,
      firstEmail: 'etudiant.g2@ubma.dz',
      prefix: 'etudiant.g2',
      matriculePrefix: 'ETU-G2I',
    },
    {
      groupCode: 'G1-MATH-L3',
      deptId: mathDept.id,
      firstEmail: 'etudiant.math.01@ubma.dz',
      prefix: 'etudiant.math',
      matriculePrefix: 'ETU-G1M',
    },
  ];

  const firstNames = [
    'Amine', 'Sara', 'Yacine', 'Lina', 'Mehdi', 'Ines', 'Walid', 'Nour',
    'Aymen', 'Chaima', 'Riad', 'Meriem', 'Billel', 'Manel', 'Fares', 'Rania',
    'Anis', 'Kenza', 'Iheb', 'Asma', 'Adel', 'Imane', 'Zaki', 'Hadjer',
    'Hamza', 'Wissam', 'Oussama', 'Nesrine', 'Tarek', 'Melissa',
  ];
  const lastNames = [
    'Benaissa', 'Kaci', 'Djabri', 'Bouzid', 'Hamdani', 'Slimani', 'Ferhat',
    'Guesmi', 'Zeroual', 'Mokhtari', 'Saadi', 'Lounis', 'Amrani', 'Bensalah',
    'Chabane', 'Derradji', 'Guendouz', 'Khelil', 'Mazari', 'Nacer', 'Ouali',
    'Rezki', 'Taleb', 'Yahiaoui', 'Ziane', 'Belhadj', 'Dali', 'Khoualed',
    'Larbi', 'Moussaoui',
  ];

  const studentPayload: Array<{
    email: string;
    mot_de_passe_hash: string;
    nom: string;
    prenom: string;
    role: Role;
    matricule: string;
    departement_id: string;
    faculte_id: string;
    actif: boolean;
  }> = [];
  const studentGroupByEmail = new Map<string, string>();

  for (const spec of groupStudentSpecs) {
    for (let i = 1; i <= 30; i += 1) {
      const idx = String(i).padStart(2, '0');
      const email = i === 1 ? spec.firstEmail : `${spec.prefix}.${idx}@ubma.dz`;
      studentGroupByEmail.set(email, groupByCode[spec.groupCode].id);
      studentPayload.push({
        email,
        mot_de_passe_hash: passwordHash,
        nom: lastNames[(i - 1) % lastNames.length],
        prenom: firstNames[(i - 1) % firstNames.length],
        role: 'A1_ETUDIANT',
        matricule: `${spec.matriculePrefix}-${idx}`,
        departement_id: spec.deptId,
        faculte_id: faculte.id,
        actif: true,
      });
    }
  }

  const { data: studentUsersRaw, error: studentError } = await supabaseAdmin
    .from('utilisateurs')
    .upsert(studentPayload, { onConflict: 'email' })
    .select();
  assertNoError(studentError, 'upsert 90 students');
  const studentUsers = assertData(studentUsersRaw as Utilisateur[] | null, 'upsert 90 students');

  // Enroll all 90 students in inscriptions_etudiants
  const inscriptionsPayload = studentUsers.map((student) => ({
    etudiant_id: student.id,
    groupe_id: studentGroupByEmail.get(student.email),
    annee_universitaire: ANNEE_UNIVERSITAIRE,
  }));

  const { error: inscError } = await supabaseAdmin
    .from('inscriptions_etudiants')
    .upsert(inscriptionsPayload, { onConflict: 'etudiant_id,groupe_id' });
  assertNoError(inscError, 'upsert inscriptions_etudiants');

  // 6. Modules (6 total: 4 Informatique, 2 Mathématiques) with seuil_absence_pct = 20
  const modulesPayload = [
    {
      code: 'ALGO-L3',
      nom: 'Algorithmique Avancée',
      credits: 6,
      coefficient: 3,
      semestre: 'S1',
      seuil_absence_pct: 20,
      departement_id: infoDept.id,
      responsable_id: userByEmail['prof.algo@ubma.dz'].id,
    },
    {
      code: 'BDD-L3',
      nom: 'Bases de Données',
      credits: 5,
      coefficient: 3,
      semestre: 'S1',
      seuil_absence_pct: 20,
      departement_id: infoDept.id,
      responsable_id: userByEmail['prof.bdd@ubma.dz'].id,
    },
    {
      code: 'GL-L3',
      nom: 'Génie Logiciel',
      credits: 5,
      coefficient: 2,
      semestre: 'S1',
      seuil_absence_pct: 20,
      departement_id: infoDept.id,
      responsable_id: userByEmail['prof.gl@ubma.dz'].id,
    },
    {
      code: 'RES-L3',
      nom: 'Réseaux et Télécommunications',
      credits: 4,
      coefficient: 2,
      semestre: 'S1',
      seuil_absence_pct: 20,
      departement_id: infoDept.id,
      responsable_id: userByEmail['prof.reseaux@ubma.dz'].id,
    },
    {
      code: 'ANA-L3',
      nom: 'Analyse Numérique',
      credits: 6,
      coefficient: 3,
      semestre: 'S1',
      seuil_absence_pct: 20,
      departement_id: mathDept.id,
      responsable_id: userByEmail['prof.analyse@ubma.dz'].id,
    },
    {
      code: 'ALG-L3',
      nom: 'Algèbre Linéaire',
      credits: 5,
      coefficient: 3,
      semestre: 'S1',
      seuil_absence_pct: 20,
      departement_id: mathDept.id,
      responsable_id: userByEmail['prof.algebre@ubma.dz'].id,
    },
  ];

  const { data: modulesRaw, error: modError } = await supabaseAdmin
    .from('modules')
    .upsert(modulesPayload, { onConflict: 'code' })
    .select();
  assertNoError(modError, 'upsert modules');
  const modules = assertData(modulesRaw as Module[] | null, 'upsert modules');

  const moduleByCode = Object.fromEntries(modules.map((m) => [m.code, m])) as Record<
    string,
    Module
  >;

  // Link modules to groups in module_groupes
  const moduleGroupesPayload = [
    { module: 'ALGO-L3', group: 'G1-INFO-L3', teacher: 'prof.algo@ubma.dz' },
    { module: 'BDD-L3', group: 'G2-INFO-L3', teacher: 'prof.bdd@ubma.dz' },
    { module: 'GL-L3', group: 'G1-INFO-L3', teacher: 'prof.gl@ubma.dz' },
    { module: 'GL-L3', group: 'G2-INFO-L3', teacher: 'prof.gl@ubma.dz' },
    { module: 'RES-L3', group: 'G1-INFO-L3', teacher: 'prof.reseaux@ubma.dz' },
    { module: 'RES-L3', group: 'G2-INFO-L3', teacher: 'prof.reseaux@ubma.dz' },
    { module: 'ANA-L3', group: 'G1-MATH-L3', teacher: 'prof.analyse@ubma.dz' },
    { module: 'ALG-L3', group: 'G1-MATH-L3', teacher: 'prof.algebre@ubma.dz' },
  ].map((link) => ({
    module_id: moduleByCode[link.module].id,
    groupe_id: groupByCode[link.group].id,
    enseignant_id: userByEmail[link.teacher].id,
  }));

  const { error: mgError } = await supabaseAdmin
    .from('module_groupes')
    .upsert(moduleGroupesPayload, { onConflict: 'module_id,groupe_id' });
  assertNoError(mgError, 'upsert module_groupes');

  // 7. Rooms (10 total: 9 DISPONIBLE, 1 MAINTENANCE = SALLE-M01)
  const sallesPayload = [
    { code: 'AMPHI-A', nom: 'Amphithéâtre A', type: 'AMPHI', capacite: 180, batiment: 'Bloc Central', statut: 'DISPONIBLE', equipements: ['videoprojecteur', 'sono'] },
    { code: 'AMPHI-B', nom: 'Amphithéâtre B', type: 'AMPHI', capacite: 150, batiment: 'Bloc Central', statut: 'DISPONIBLE', equipements: ['videoprojecteur', 'sono'] },
    { code: 'TD-101', nom: 'Salle TD 101', type: 'TD', capacite: 40, batiment: 'Bloc A', statut: 'DISPONIBLE', equipements: ['tableau_blanc'] },
    { code: 'TD-102', nom: 'Salle TD 102', type: 'TD', capacite: 40, batiment: 'Bloc A', statut: 'DISPONIBLE', equipements: ['tableau_blanc'] },
    { code: 'TD-103', nom: 'Salle TD 103', type: 'TD', capacite: 40, batiment: 'Bloc A', statut: 'DISPONIBLE', equipements: ['videoprojecteur'] },
    { code: 'TD-104', nom: 'Salle TD 104', type: 'TD', capacite: 40, batiment: 'Bloc B', statut: 'DISPONIBLE', equipements: ['tableau_blanc'] },
    { code: 'TP-INFO-01', nom: 'Laboratoire TP Info 01', type: 'TP', capacite: 35, batiment: 'Bloc Info', statut: 'DISPONIBLE', equipements: ['pc_postes', 'videoprojecteur'] },
    { code: 'TP-INFO-02', nom: 'Laboratoire TP Info 02', type: 'TP', capacite: 35, batiment: 'Bloc Info', statut: 'DISPONIBLE', equipements: ['pc_postes', 'videoprojecteur'] },
    { code: 'TP-MATH-01', nom: 'Salle TP Mathématiques 01', type: 'TP', capacite: 35, batiment: 'Bloc Math', statut: 'DISPONIBLE', equipements: ['pc_postes'] },
    { code: 'SALLE-M01', nom: 'Salle Maintenance M01', type: 'TD', capacite: 35, batiment: 'Bloc B', statut: 'MAINTENANCE', equipements: ['en_travaux'] },
  ];

  const { error: salleError } = await supabaseAdmin
    .from('salles')
    .upsert(sallesPayload, { onConflict: 'code' });
  assertNoError(salleError, 'upsert salles');

  // 8. EmploiDuTemps (1: S1-2026, Informatique)
  const { data: edtRaw, error: edtError } = await supabaseAdmin
    .from('emplois_du_temps')
    .upsert(
      {
        code: 'EDT-INFO-S1-2026',
        semestre: 'S1-2026',
        annee_universitaire: ANNEE_UNIVERSITAIRE,
        departement_id: infoDept.id,
        cree_par: userByEmail['chef.dept@ubma.dz'].id,
        statut: 'PUBLIE',
        date_publication: new Date().toISOString(),
      },
      { onConflict: 'code' }
    )
    .select()
    .single();
  assertNoError(edtError, 'upsert emplois_du_temps');
  const edt = assertData(edtRaw as EmploiDuTemps | null, 'upsert emplois_du_temps');

  // 9. Initial Seances (4 non-conflicting sessions)
  const initialSeances = [
    {
      emploi_du_temps_id: edt.id,
      module_id: moduleByCode['ALGO-L3'].id,
      groupe_id: groupByCode['G1-INFO-L3'].id,
      enseignant_id: userByEmail['prof.algo@ubma.dz'].id,
      salle_code: 'AMPHI-A',
      type: 'CM',
      statut: 'PUBLIEE',
      jour_semaine: 'DIMANCHE',
      creneau_horaire: '08:00-09:30',
    },
    {
      emploi_du_temps_id: edt.id,
      module_id: moduleByCode['ALGO-L3'].id,
      groupe_id: groupByCode['G2-INFO-L3'].id,
      enseignant_id: userByEmail['prof.algo@ubma.dz'].id,
      salle_code: 'TD-101',
      type: 'TD',
      statut: 'PUBLIEE',
      jour_semaine: 'DIMANCHE',
      creneau_horaire: '09:40-11:10',
    },
    {
      emploi_du_temps_id: edt.id,
      module_id: moduleByCode['BDD-L3'].id,
      groupe_id: groupByCode['G1-INFO-L3'].id,
      enseignant_id: userByEmail['prof.bdd@ubma.dz'].id,
      salle_code: 'TP-INFO-01',
      type: 'TP',
      statut: 'PUBLIEE',
      jour_semaine: 'LUNDI',
      creneau_horaire: '08:00-09:30',
    },
    {
      emploi_du_temps_id: edt.id,
      module_id: moduleByCode['GL-L3'].id,
      groupe_id: groupByCode['G2-INFO-L3'].id,
      enseignant_id: userByEmail['prof.gl@ubma.dz'].id,
      salle_code: 'TD-102',
      type: 'TD',
      statut: 'BROUILLON',
      jour_semaine: 'MARDI',
      creneau_horaire: '11:20-12:50',
    },
  ];

  // Fetch existing non-cancelled seances to keep insertion idempotent with partial unique indexes
  const { data: existingSeances, error: existingSeancesError } = await supabaseAdmin
    .from('seances')
    .select('id, jour_semaine, creneau_horaire, groupe_id')
    .eq('emploi_du_temps_id', edt.id)
    .neq('statut', 'ANNULEE');
  assertNoError(existingSeancesError, 'fetch existing seances');

  const typedExistingSeances = (existingSeances || []) as Pick<
    Seance,
    'id' | 'jour_semaine' | 'creneau_horaire' | 'groupe_id'
  >[];

  const existingSlotKeys = new Set(
    typedExistingSeances.map(
      (s) => `${s.jour_semaine}|${s.creneau_horaire}|${s.groupe_id}`
    )
  );

  const missingSeances = initialSeances.filter(
    (s) => !existingSlotKeys.has(`${s.jour_semaine}|${s.creneau_horaire}|${s.groupe_id}`)
  );

  if (missingSeances.length > 0) {
    const { error: seancesInsertError } = await supabaseAdmin
      .from('seances')
      .insert(missingSeances);
    assertNoError(seancesInsertError, 'insert initial seances');
  }

  console.log('[seed] Completed successfully:');
  console.log('  - 1 Faculty (FSI)');
  console.log('  - 2 Departments (INFO, MATH)');
  console.log('  - 3 Groups (G1-INFO-L3, G2-INFO-L3, G1-MATH-L3)');
  console.log(`  - ${studentUsers.length} Students enrolled (${inscriptionsPayload.length} enrollments)`);
  console.log(`  - ${staffUsers.length} Staff/Admin accounts (8 teachers, 1 ATS, 1 Chef Dept, 1 Doyen, 1 Rectorat)`);
  console.log(`  - ${modules.length} Modules + ${moduleGroupesPayload.length} module_groupes links`);
  console.log(`  - ${sallesPayload.length} Rooms (9 DISPONIBLE, 1 MAINTENANCE: SALLE-M01)`);
  console.log(`  - 1 Emploi du temps (${edt.semestre}) + ${initialSeances.length} initial seances (${missingSeances.length} newly inserted)`);
}

seed().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error('[seed] Failed:', message);
  process.exit(1);
});
