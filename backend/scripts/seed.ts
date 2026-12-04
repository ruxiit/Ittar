import type { PostgrestError } from '@supabase/supabase-js';
import config from '../config/index.js';
import { supabaseAdmin, isSupabaseConfigured } from '../config/supabase.js';
import { ANNEE_UNIVERSITAIRE, DEMO_PASSWORD, createDemoDataset } from '../src/data/demo-dataset.js';

function assertNoError(error: PostgrestError | null, context: string): void {
  if (error) {
    throw new Error(`[seed] ${context}: ${error.message}`);
  }
}

async function hasTable(tableName: string): Promise<boolean> {
  if (!supabaseAdmin) return false;
  const { error } = await supabaseAdmin.from(tableName).select('id').limit(1);
  if (!error) return true;
  if (
    error.code === 'PGRST205' ||
    error.message.includes('Could not find the table') ||
    error.message.includes('does not exist')
  ) {
    return false;
  }
  return true;
}

async function hasColumn(tableName: string, columnName: string): Promise<boolean> {
  if (!supabaseAdmin) return false;
  const { error } = await supabaseAdmin.from(tableName).select(columnName).limit(1);
  return !error;
}

async function seed(): Promise<void> {
  if (!isSupabaseConfigured() || !supabaseAdmin) {
    console.log(
      '[seed] Supabase is not configured yet. Please set supabase.url, supabase.anonKey, and supabase.serviceRoleKey in backend/config/index.ts (no .env), then re-run `npm run seed`.'
    );
    process.exit(0);
  }

  console.log('[seed] Starting idempotent seed for Ittar (UBMA PUI R2)...');
  const data = createDemoDataset(10);
  const v2Enabled =
    (await hasTable('sections')) &&
    (await hasTable('module_enseignants')) &&
    (await hasTable('seance_occurrences')) &&
    (await hasTable('demandes_rattrapage'));

  const hasSpecialiteCols =
    (await hasColumn('utilisateurs', 'specialite')) &&
    (await hasColumn('modules', 'specialite'));
  const hasAbsenceLimitCols =
    (await hasColumn('modules', 'max_absences_non_justifiees')) &&
    (await hasColumn('modules', 'max_absences_totales'));

  if (!v2Enabled) {
    console.warn(
      '[seed] WARNING: v2 tables (sections, module_enseignants, seance_occurrences, demandes_rattrapage) are not yet created in Supabase.'
    );
    console.warn(
      '[seed] Seeding core v1 tables + Storage + Auth now. Run backend/supabase/migration_v2.sql in Supabase SQL Editor and re-run `npm run seed` to populate v2 tables too.'
    );
  }

  // 1. Faculty
  const { error: facError } = await supabaseAdmin
    .from('facultes')
    .upsert(
      data.facultes.map((f) => ({ id: f.id, code: f.code, nom: f.nom })),
      { onConflict: 'code' }
    );
  assertNoError(facError, 'upsert facultes');

  // 2. Departments
  const { error: deptError } = await supabaseAdmin
    .from('departements')
    .upsert(
      data.departements.map((d) => ({
        id: d.id,
        code: d.code,
        nom: d.nom,
        faculte_id: d.faculte_id,
      })),
      { onConflict: 'code' }
    );
  assertNoError(deptError, 'upsert departements');

  // 3. Sections (v2)
  if (v2Enabled) {
    const { error: secError } = await supabaseAdmin
      .from('sections')
      .upsert(
        data.sections.map((s) => ({
          id: s.id,
          departement_id: s.departement_id,
          code: s.code,
          nom: s.nom,
          filiere: s.filiere,
          niveau: s.niveau,
          annee_universitaire: s.annee_universitaire,
        })),
        { onConflict: 'code' }
      );
    assertNoError(secError, 'upsert sections');
  }

  // 4. Groups
  const { error: grpError } = await supabaseAdmin
    .from('groupes')
    .upsert(
      data.groupes.map((g) => ({
        id: g.id,
        code: g.code,
        nom: g.nom,
        niveau: g.niveau,
        ...(v2Enabled ? { section_id: g.section_id, section: g.section ?? null } : {}),
        filiere: g.filiere ?? null,
        annee_universitaire: g.annee_universitaire ?? ANNEE_UNIVERSITAIRE,
        effectif_max: g.effectif_max,
        departement_id: g.departement_id,
      })),
      { onConflict: 'id' }
    );
  assertNoError(grpError, 'upsert groupes');

  // 5. Users (staff + teachers + students)
  const usersPayload = data.utilisateurs.map((u) => ({
    id: u.id,
    email: u.email,
    mot_de_passe_hash: u.mot_de_passe_hash ?? u.password_hash ?? '',
    nom: u.nom ?? u.nom_complet.split(' ').slice(-1)[0] ?? 'UBMA',
    prenom: u.prenom ?? u.nom_complet.split(' ')[0] ?? 'User',
    role: u.role,
    matricule: u.matricule,
    departement_id: u.departement_id,
    faculte_id: u.faculte_id,
    actif: u.actif,
    ...(hasSpecialiteCols ? { specialite: u.specialite ?? null } : {}),
  }));

  const { error: usersError } = await supabaseAdmin
    .from('utilisateurs')
    .upsert(usersPayload, { onConflict: 'email' });
  assertNoError(usersError, 'upsert utilisateurs');

  // 6. Student enrollments
  const { error: inscError } = await supabaseAdmin
    .from('inscriptions_etudiants')
    .upsert(
      data.etudiant_groupes.map((eg) => ({
        id: eg.id,
        etudiant_id: eg.etudiant_id,
        groupe_id: eg.groupe_id,
        annee_universitaire: eg.annee_universitaire ?? ANNEE_UNIVERSITAIRE,
      })),
      { onConflict: 'etudiant_id,groupe_id' }
    );
  assertNoError(inscError, 'upsert inscriptions_etudiants');

  // 7. Modules
  const { error: modError } = await supabaseAdmin
    .from('modules')
    .upsert(
      data.modules.map((m) => ({
        id: m.id,
        code: m.code,
        nom: m.nom ?? m.intitule ?? m.code,
        credits: m.credits,
        coefficient: m.coefficient,
        semestre: m.semestre,
        seuil_absence_pct: m.seuil_absence_pct ?? 20,
        ...(hasAbsenceLimitCols
          ? {
              max_absences_non_justifiees: m.max_absences_non_justifiees ?? 3,
              max_absences_totales: m.max_absences_totales ?? 5,
            }
          : {}),
        departement_id: m.departement_id,
        responsable_id: m.responsable_id ?? m.enseignant_id ?? null,
        ...(v2Enabled
          ? {
              niveau: m.niveau ?? 'L3',
              has_cm: m.has_cm ?? true,
              has_td: m.has_td ?? true,
              has_tp: m.has_tp ?? false,
              volume_cm: m.volume_cm ?? 21,
              volume_td: m.volume_td ?? 21,
              volume_tp: m.volume_tp ?? 0,
              ...(hasSpecialiteCols ? { specialite: m.specialite ?? null } : {}),
            }
          : {}),
      })),
      { onConflict: 'code' }
    );
  assertNoError(modError, 'upsert modules');

  // 8. Module <-> Enseignants (v2)
  if (v2Enabled) {
    const { error: meError } = await supabaseAdmin
      .from('module_enseignants')
      .upsert(
        data.module_enseignants.map((me) => ({
          id: me.id,
          module_id: me.module_id,
          enseignant_id: me.enseignant_id,
        })),
        { onConflict: 'module_id,enseignant_id' }
      );
    assertNoError(meError, 'upsert module_enseignants');
  }

  // 9. Module <-> Groupes
  const { error: mgError } = await supabaseAdmin
    .from('module_groupes')
    .upsert(
      data.module_groupes.map((mg) => ({
        id: mg.id,
        module_id: mg.module_id,
        groupe_id: mg.groupe_id,
        enseignant_id: mg.enseignant_id ?? null,
      })),
      { onConflict: 'module_id,groupe_id' }
    );
  assertNoError(mgError, 'upsert module_groupes');

  // 10. Rooms
  const { error: salleError } = await supabaseAdmin
    .from('salles')
    .upsert(
      data.salles.map((s) => ({
        code: s.code,
        nom: s.nom,
        type: s.type,
        capacite: s.capacite,
        batiment: s.batiment,
        statut: s.statut ?? s.statut_r13 ?? 'DISPONIBLE',
        equipements: s.equipements,
      })),
      { onConflict: 'code' }
    );
  assertNoError(salleError, 'upsert salles');

  // 11. Emplois du temps
  const { error: edtError } = await supabaseAdmin
    .from('emplois_du_temps')
    .upsert(
      data.emplois_du_temps.map((e) => ({
        id: e.id,
        code: e.code,
        semestre: e.semestre,
        annee_universitaire: e.annee_universitaire ?? ANNEE_UNIVERSITAIRE,
        departement_id: e.departement_id,
        cree_par: e.cree_par ?? null,
        statut: e.statut,
        date_publication: e.date_publication ?? null,
        ...(v2Enabled
          ? {
              periode: e.periode ?? 'AUTOMNE',
              section_id: e.section_id ?? null,
              publie_par: e.publie_par ?? null,
              date_debut: e.date_debut ?? null,
              date_fin: e.date_fin ?? null,
            }
          : {}),
      })),
      { onConflict: 'code' }
    );
  assertNoError(edtError, 'upsert emplois_du_temps');

  // 12. Seances
  const fallbackGroupBySection = new Map<string, string>();
  for (const g of data.groupes) {
    if (!fallbackGroupBySection.has(g.section_id)) {
      fallbackGroupBySection.set(g.section_id, g.id);
    }
  }

  const seancesPayload = data.seances.map((s) => ({
    id: s.id,
    emploi_du_temps_id: s.emploi_du_temps_id ?? s.emploi_id,
    module_id: s.module_id,
    groupe_id: v2Enabled ? s.groupe_id : (s.groupe_id ?? fallbackGroupBySection.get(s.section_id) ?? data.groupes[0].id),
    enseignant_id: s.enseignant_id,
    salle_code: s.salle_code,
    type: s.type ?? 'CM',
    statut: s.statut,
    jour_semaine: s.jour_semaine,
    creneau_horaire: s.creneau_horaire,
    date_seance: s.date_seance,
    ...(v2Enabled
      ? {
          section_id: s.section_id,
          heure_debut: s.heure_debut ?? null,
          heure_fin: s.heure_fin ?? null,
          r13_verifie: s.r13_verifie ?? true,
          qr_actif: s.qr_actif ?? false,
        }
      : {}),
  }));

  // Temporarily mark all existing demo-EDT seances (including old rattrapages)
  // ANNULEE so partial unique indexes never collide and re-seeded EN_ATTENTE
  // rattrapage demands never duplicate an already-approved rattrapage card.
  await supabaseAdmin
    .from('seances')
    .update({ statut: 'ANNULEE' })
    .in(
      'emploi_du_temps_id',
      data.emplois_du_temps.map((e) => e.id)
    );

  const { error: seanceError } = await supabaseAdmin
    .from('seances')
    .upsert(seancesPayload, { onConflict: 'id' });
  assertNoError(seanceError, 'upsert seances');

  // 13. Seance Occurrences & Demandes Rattrapage (v2)
  if (v2Enabled && data.seance_occurrences.length > 0) {
    const { error: occError } = await supabaseAdmin
      .from('seance_occurrences')
      .upsert(
        data.seance_occurrences.map((o) => ({
          id: o.id,
          seance_id: o.seance_id,
          date_seance: o.date_seance,
          jour_semaine: o.jour_semaine,
          creneau_horaire: o.creneau_horaire,
          heure_debut: o.heure_debut ?? null,
          heure_fin: o.heure_fin ?? null,
          salle_code: o.salle_code,
          enseignant_id: o.enseignant_id,
          statut: o.statut,
        })),
        { onConflict: 'seance_id,date_seance' }
      );
    assertNoError(occError, 'upsert seance_occurrences');
  }

  if (v2Enabled && data.demandes_rattrapage.length > 0) {
    const { error: ratError } = await supabaseAdmin
      .from('demandes_rattrapage')
      .upsert(data.demandes_rattrapage, { onConflict: 'id' });
    assertNoError(ratError, 'upsert demandes_rattrapage');
  }

  // 14. QR Sessions, Presences, Justificatifs (M2)
  const { error: qrError } = await supabaseAdmin
    .from('sessions_qr')
    .upsert(
      data.sessions_qr.map((q) => ({
        id: q.id,
        seance_id: q.seance_id,
        ...(v2Enabled ? { occurrence_id: q.occurrence_id ?? null } : {}),
        enseignant_id: q.enseignant_id,
        nonce_secret: q.nonce_secret,
        active: q.active,
        demarre_a: q.demarre_a,
        expire_a: q.expire_a,
        cloture_a: q.cloture_a,
      })),
      { onConflict: 'id' }
    );
  assertNoError(qrError, 'upsert sessions_qr');

  const { error: presError } = await supabaseAdmin
    .from('presences')
    .upsert(
      data.presences.map((p) => ({
        id: p.id,
        seance_id: p.seance_id,
        ...(v2Enabled ? { occurrence_id: p.occurrence_id ?? null } : {}),
        etudiant_id: p.etudiant_id,
        statut: p.statut,
        mode: p.mode ?? 'WEB',
        horodatage: p.horodatage,
      })),
      { onConflict: 'id' }
    );
  assertNoError(presError, 'upsert presences');

  const { error: justifError } = await supabaseAdmin
    .from('justificatifs')
    .upsert(
      data.justificatifs
        .filter((j) => Boolean(j.presence_id))
        .map((j) => ({
          id: j.id,
          presence_id: j.presence_id!,
          etudiant_id: j.etudiant_id,
          motif: j.motif,
          fichier_path: j.fichier_path ?? j.fichier_url ?? 'justifications/sample.pdf',
          fichier_nom: 'certificat-g1-02.pdf',
          fichier_mime: 'application/pdf',
          statut: j.statut === 'VALIDE' ? 'ACCEPTE' : j.statut,
          traite_par: j.traite_par,
          commentaire_decision: j.commentaire_decision ?? j.commentaire_validation ?? null,
          soumis_a: j.soumis_a ?? j.soumis_le ?? new Date().toISOString(),
        })),
      { onConflict: 'id' }
    );
  assertNoError(justifError, 'upsert justificatifs');

  // 15. Ressources & Versions (M3)
  const { error: resError } = await supabaseAdmin
    .from('ressources')
    .upsert(
      data.ressources.map((r) => ({
        id: r.id,
        module_id: r.module_id,
        enseignant_id: r.enseignant_id,
        titre: r.titre,
        description: r.description ?? null,
        type_ressource: r.type_ressource ?? 'COURS',
        version_courante: r.version_courante ?? 1,
        visibilite: r.visibilite ?? 'PUBLIEE',
      })),
      { onConflict: 'id' }
    );
  assertNoError(resError, 'upsert ressources');

  const { error: rvError } = await supabaseAdmin
    .from('ressource_versions')
    .upsert(
      data.ressource_versions.map((rv) => ({
        id: rv.id,
        ressource_id: rv.ressource_id,
        numero_version: rv.numero_version,
        fichier_path: rv.fichier_path,
        fichier_nom: rv.fichier_nom,
        fichier_mime: rv.fichier_mime,
        taille_octets: rv.taille_octets,
        note_version: rv.note_version,
        televerse_par: rv.televerse_par,
      })),
      { onConflict: 'id' }
    );
  assertNoError(rvError, 'upsert ressource_versions');

  // 16. Audit Logs & Notifications
  const { error: auditError } = await supabaseAdmin
    .from('audit_logs')
    .upsert(
      data.audit_logs.map((a) => ({
        id: a.id,
        acteur_id: a.acteur_id,
        acteur_role: a.acteur_role ?? null,
        action: a.action,
        entite_type: a.entite_type,
        entite_id: a.entite_id,
        details: a.details,
        created_at: a.created_at,
      })),
      { onConflict: 'id' }
    );
  assertNoError(auditError, 'upsert audit_logs');

  const { error: notifError } = await supabaseAdmin
    .from('notifications')
    .upsert(
      data.notifications.map((n) => ({
        id: n.id,
        destinataire_id: n.destinataire_id,
        titre: n.titre,
        message: n.message,
        ...(v2Enabled ? { type: n.type ?? 'SYSTEME' } : {}),
        severite: n.severite ?? 'INFO',
        lue: Boolean(n.lue ?? n.lu),
        lien_action: n.lien_action ?? null,
        metadata: n.metadata ?? {},
        created_at: n.created_at,
      })),
      { onConflict: 'id' }
    );
  assertNoError(notifError, 'upsert notifications');

  // 17. Upload Private Storage Sample Files
  let storageUploaded = 0;
  for (const [filePath, entry] of data.privateFiles.entries()) {
    const bucket = filePath.startsWith('justifications/')
      ? config.storage.justificationsBucket
      : config.storage.resourcesBucket;
    const { error: upErr } = await supabaseAdmin.storage
      .from(bucket)
      .upload(filePath, entry.buffer, {
        contentType: entry.mimeType,
        upsert: true,
      });
    if (upErr) {
      console.warn(`[seed] Storage upload warning (${bucket}/${filePath}): ${upErr.message}`);
    } else {
      storageUploaded += 1;
    }
  }

  // 18. Create / Sync Supabase Auth Accounts for all key role test users
  const keyEmails = new Set([
    'chef.dept@ubma.dz',
    'chef.math@ubma.dz',
    'doyen@ubma.dz',
    'rectorat@ubma.dz',
    'ats@ubma.dz',
    'etudiant.g1@ubma.dz',
    'etudiant.g2@ubma.dz',
    'etudiant.g3@ubma.dz',
    'etudiant.math.01@ubma.dz',
    ...data.utilisateurs.filter((u) => u.role === 'A2_ENSEIGNANT').map((u) => u.email),
  ]);

  const { data: existingAuthList } = await supabaseAdmin.auth.admin.listUsers({
    page: 1,
    perPage: 200,
  });
  const existingAuthEmails = new Set(
    (existingAuthList?.users ?? [])
      .map((u) => u.email?.toLowerCase())
      .filter((e): e is string => Boolean(e))
  );

  let authCreated = 0;
  let authExisting = 0;
  for (const user of data.utilisateurs) {
    if (!keyEmails.has(user.email)) continue;
    if (existingAuthEmails.has(user.email.toLowerCase())) {
      authExisting += 1;
      continue;
    }
    const { error: authErr } = await supabaseAdmin.auth.admin.createUser({
      id: user.id,
      email: user.email,
      password: DEMO_PASSWORD,
      email_confirm: true,
      user_metadata: {
        role: user.role,
        nom_complet: user.nom_complet,
        matricule: user.matricule,
      },
    });
    if (authErr) {
      console.warn(`[seed] Supabase Auth user warning (${user.email}): ${authErr.message}`);
    } else {
      authCreated += 1;
    }
  }

  console.log('[seed] Completed successfully:');
  console.log(`  - Schema mode: ${v2Enabled ? 'v2 (full 22 tables)' : 'v1 (18 core tables — run migration_v2.sql for v2)'}`);
  console.log(`  - ${data.facultes.length} Faculty, ${data.departements.length} Departments, ${data.groupes.length} Groups`);
  console.log(`  - ${data.utilisateurs.length} DB Users (${data.etudiant_groupes.length} student enrollments)`);
  console.log(`  - ${data.modules.length} Modules, ${data.salles.length} Rooms`);
  console.log(`  - ${data.emplois_du_temps.length} EDTs, ${data.seances.length} Seances`);
  console.log(`  - ${data.presences.length} Presences, ${data.ressources.length} Resources (${storageUploaded} private PDFs uploaded)`);
  console.log(`  - Supabase Auth test accounts: ${authCreated} created, ${authExisting} already present`);
}

seed().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error('[seed] Failed:', message);
  process.exit(1);
});
