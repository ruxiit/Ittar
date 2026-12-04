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
  const hasRankCols =
    (await hasColumn('utilisateurs', 'grade')) &&
    (await hasColumn('utilisateurs', 'statut_enseignant')) &&
    (await hasColumn('utilisateurs', 'departement_secondaire_id'));
  const hasCmExceptionCol = await hasColumn('utilisateurs', 'peut_assurer_cm_exception');
  const hasMeFlagsCol =
    (await hasColumn('module_enseignants', 'peut_cm')) &&
    (await hasColumn('module_enseignants', 'peut_td')) &&
    (await hasColumn('module_enseignants', 'peut_tp'));
  const hasV4ModuleCols =
    (await hasColumn('modules', 'max_absences_non_justifiees')) &&
    (await hasColumn('modules', 'max_absences_totales'));
  const hasCdc2ModuleCols =
    (await hasColumn('modules', 'absences_comptees')) &&
    (await hasColumn('modules', 'nb_sections_cm'));
  const hasV5Academic =
    (await hasTable('semestres')) &&
    (await hasTable('semestre_modules')) &&
    (await hasTable('semestre_sections'));
  const hasEdtSemestreIdCol = await hasColumn('emplois_du_temps', 'semestre_id');
  const hasSeancePonctuelleCol = await hasColumn('seances', 'est_ponctuelle');
  const hasCdc2Tables =
    (await hasTable('calendrier_universitaire')) &&
    (await hasTable('attributions_salles')) &&
    (await hasTable('grilles_horaires')) &&
    (await hasTable('parametres_departement')) &&
    (await hasTable('inscriptions_dettes')) &&
    (await hasTable('campagnes_voeux')) &&
    (await hasTable('voeux'));
  const hasV6Tables = await hasTable('demandes_affectation_modules');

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
    ...(hasRankCols
      ? {
          grade: u.grade ?? 'MCB',
          statut_enseignant: u.statut_enseignant ?? 'PERMANENT',
          departement_secondaire_id: u.departement_secondaire_id ?? null,
        }
      : {}),
    ...(hasCmExceptionCol
      ? { peut_assurer_cm_exception: Boolean(u.peut_assurer_cm_exception) }
      : {}),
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
        seuil_absence_pct: m.seuil_absence_pct,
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
              ...(hasV4ModuleCols
                ? {
                    max_absences_non_justifiees: m.max_absences_non_justifiees ?? 3,
                    max_absences_totales: m.max_absences_totales ?? 5,
                  }
                : {}),
              ...(hasCdc2ModuleCols
                ? {
                    absences_comptees: m.absences_comptees ?? true,
                    nb_sections_cm: m.nb_sections_cm ?? 2,
                    nb_groupes_td: m.nb_groupes_td ?? 6,
                    nb_groupes_tp: m.nb_groupes_tp ?? 6,
                  }
                : {}),
            }
          : {}),
      })),
      { onConflict: 'code' }
    );
  assertNoError(modError, 'upsert modules');

  // 7b. Semestres, Semestre <-> Modules & Semestre <-> Sections (v5)
  const dbSemestreIdMap = new Map<string, string>();
  if (hasV5Academic && data.semestres.length > 0) {
    const { data: upsertedSems, error: semError } = await supabaseAdmin
      .from('semestres')
      .upsert(
        data.semestres.map((sem) => ({
          departement_id: sem.departement_id,
          code: sem.code,
          nom: sem.nom,
          niveau: sem.niveau,
          periode: sem.periode,
          annee_universitaire: sem.annee_universitaire,
          date_debut: sem.date_debut,
          date_fin: sem.date_fin,
          statut: sem.statut ?? 'ACTIF',
          cree_par: sem.cree_par ?? null,
        })),
        { onConflict: 'departement_id,code,annee_universitaire' }
      )
      .select('id, departement_id, code, annee_universitaire');
    assertNoError(semError, 'upsert semestres');

    for (const seedSem of data.semestres) {
      const matched = (upsertedSems ?? []).find(
        (r) =>
          r.departement_id === seedSem.departement_id &&
          r.code === seedSem.code &&
          r.annee_universitaire === seedSem.annee_universitaire
      );
      if (matched?.id) {
        dbSemestreIdMap.set(seedSem.id, String(matched.id));
      }
    }

    if (data.semestre_modules.length > 0) {
      const { error: smError } = await supabaseAdmin
        .from('semestre_modules')
        .upsert(
          data.semestre_modules.map((sm) => ({
            semestre_id: dbSemestreIdMap.get(sm.semestre_id) ?? sm.semestre_id,
            module_id: sm.module_id,
          })),
          { onConflict: 'semestre_id,module_id' }
        );
      assertNoError(smError, 'upsert semestre_modules');
    }

    if (data.semestre_sections.length > 0) {
      const { error: ssError } = await supabaseAdmin
        .from('semestre_sections')
        .upsert(
          data.semestre_sections.map((ss) => ({
            semestre_id: dbSemestreIdMap.get(ss.semestre_id) ?? ss.semestre_id,
            section_id: ss.section_id,
          })),
          { onConflict: 'semestre_id,section_id' }
        );
      assertNoError(ssError, 'upsert semestre_sections');
    }
  }

  // 8. Module <-> Enseignants (v2 + v5 capabilities)
  if (v2Enabled) {
    const { error: meError } = await supabaseAdmin
      .from('module_enseignants')
      .upsert(
        data.module_enseignants.map((me) => ({
          module_id: me.module_id,
          enseignant_id: me.enseignant_id,
          ...(hasMeFlagsCol
            ? {
                peut_cm: Boolean(me.peut_cm),
                peut_td: me.peut_td !== false,
                peut_tp: Boolean(me.peut_tp),
              }
            : {}),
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

  // 11. Emplois du temps (archive conflicting slot rows before upserting canonical demo EDTs)
  const { data: existingEdts } = await supabaseAdmin
    .from('emplois_du_temps')
    .select('id, code, section_id, semestre, annee_universitaire, statut');

  for (const e of data.emplois_du_temps) {
    const conflicts = (existingEdts ?? []).filter(
      (ex) =>
        ex.id !== e.id &&
        (ex.code ?? '').toLowerCase() !== (e.code ?? '').toLowerCase() &&
        ex.section_id === (e.section_id ?? null) &&
        String(ex.semestre ?? '').toLowerCase() === (e.semestre ?? '').toLowerCase() &&
        (ex.annee_universitaire ?? ANNEE_UNIVERSITAIRE) === (e.annee_universitaire ?? ANNEE_UNIVERSITAIRE) &&
        (ex.statut === 'BROUILLON' || ex.statut === 'PUBLIE')
    );
    if (conflicts.length > 0) {
      await supabaseAdmin
        .from('emplois_du_temps')
        .update({ statut: 'ARCHIVE' })
        .in('id', conflicts.map((c) => c.id));
    }
  }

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
              ...(hasEdtSemestreIdCol
                ? {
                    semestre_id: e.semestre_id
                      ? (dbSemestreIdMap.get(e.semestre_id) ?? e.semestre_id)
                      : null,
                  }
                : {}),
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
          ...(hasSeancePonctuelleCol ? { est_ponctuelle: Boolean(s.est_ponctuelle) } : {}),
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

  // 13b. CDC2 / M0 Academic Planning & Teacher Wishes Tables
  if (hasCdc2Tables) {
    const cal = data.calendrier_universitaire;
    const { error: calErr } = await supabaseAdmin
      .from('calendrier_universitaire')
      .upsert(
        {
          annee_universitaire: cal.annee_universitaire,
          semestre_1_debut: cal.semestre_1_debut,
          semestre_1_fin: cal.semestre_1_fin,
          semestre_2_debut: cal.semestre_2_debut,
          semestre_2_fin: cal.semestre_2_fin,
          jours_feries: cal.jours_feries,
          vacances: cal.vacances,
          ramadan_debut: cal.ramadan_debut,
          ramadan_fin: cal.ramadan_fin,
          periode_emd_debut: cal.periode_emd_debut,
          periode_emd_fin: cal.periode_emd_fin,
          saisi_par: cal.saisi_par,
        },
        { onConflict: 'annee_universitaire' }
      );
    assertNoError(calErr, 'upsert calendrier_universitaire');

    if (data.attributions_salles.length > 0) {
      const { error: attrErr } = await supabaseAdmin
        .from('attributions_salles')
        .upsert(
          data.attributions_salles.map((a) => ({
            salle_code: a.salle_code,
            departement_id: a.departement_id,
            semestre: a.semestre,
            annee_universitaire: a.annee_universitaire,
            attribuee_par: a.attribuee_par,
          })),
          { onConflict: 'salle_code,departement_id,semestre,annee_universitaire' }
        );
      assertNoError(attrErr, 'upsert attributions_salles');
    }

    if (data.grilles_horaires.length > 0) {
      const { error: grErr } = await supabaseAdmin
        .from('grilles_horaires')
        .upsert(
          data.grilles_horaires.map((g) => ({
            departement_id: g.departement_id,
            type: g.type,
            creneaux: g.creneaux,
            pause_debut: g.pause_debut,
            pause_duree_min: g.pause_duree_min,
            updated_by: g.updated_by,
          })),
          { onConflict: 'departement_id,type' }
        );
      assertNoError(grErr, 'upsert grilles_horaires');
    }

    if (data.parametres_departement.length > 0) {
      const { error: paramErr } = await supabaseAdmin
        .from('parametres_departement')
        .upsert(
          data.parametres_departement.map((p) => ({
            departement_id: p.departement_id,
            seuil_absences: p.seuil_absences,
            compter_absences_cm: p.compter_absences_cm,
            ponderation_td: p.ponderation_td,
            ponderation_tp: p.ponderation_tp,
            charges_reference: p.charges_reference,
            delai_justification_jours: p.delai_justification_jours,
            fenetre_appel_min: p.fenetre_appel_min,
            delai_detection_absent_min: p.delai_detection_absent_min,
            updated_by: p.updated_by,
          })),
          { onConflict: 'departement_id' }
        );
      assertNoError(paramErr, 'upsert parametres_departement');
    }

    if (data.inscriptions_dettes.length > 0) {
      const { error: detteErr } = await supabaseAdmin
        .from('inscriptions_dettes')
        .upsert(
          data.inscriptions_dettes.map((d) => ({
            etudiant_id: d.etudiant_id,
            module_id: d.module_id,
            groupe_dette_id: d.groupe_dette_id,
            seance_choisie_id: d.seance_choisie_id,
            annee_universitaire: d.annee_universitaire,
          })),
          { onConflict: 'etudiant_id,module_id' }
        );
      assertNoError(detteErr, 'upsert inscriptions_dettes');
    }

    if (data.campagnes_voeux.length > 0) {
      const { error: campErr } = await supabaseAdmin
        .from('campagnes_voeux')
        .upsert(
          data.campagnes_voeux.map((c) => ({
            id: c.id,
            departement_id: c.departement_id,
            titre: c.titre,
            semestre: c.semestre,
            annee_universitaire: c.annee_universitaire,
            date_ouverture: c.date_ouverture,
            date_cloture: c.date_cloture,
            statut: c.statut,
            besoins: c.besoins,
            relance_j2_envoyee: c.relance_j2_envoyee,
            relance_j2_envoyee_a: c.relance_j2_envoyee_a,
            created_by: c.created_by,
          })),
          { onConflict: 'id' }
        );
      assertNoError(campErr, 'upsert campagnes_voeux');
    }

    if (data.voeux.length > 0) {
      const { error: voeuxErr } = await supabaseAdmin
        .from('voeux')
        .upsert(
          data.voeux.map((v) => ({
            campagne_id: v.campagne_id,
            enseignant_id: v.enseignant_id,
            choix: v.choix,
            creneaux_preferes: v.creneaux_preferes,
            creneaux_indisponibles: v.creneaux_indisponibles,
            remarque: v.remarque ?? null,
            soumis_a: v.soumis_a,
          })),
          { onConflict: 'campagne_id,enseignant_id' }
        );
      assertNoError(voeuxErr, 'upsert voeux');
    }
  }

  // 14. QR Sessions, Presences, Justificatifs (M2)
  const { error: qrError } = await supabaseAdmin
    .from('sessions_qr')
    .upsert(
      data.sessions_qr.map((q) => ({
        id: q.id,
        seance_id: q.seance_id,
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
    perPage: 500,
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
  console.log(`  - Schema mode: v2=${v2Enabled}, v5Academic=${hasV5Academic}, cdc2=${hasCdc2Tables}, v6DeanWorkflow=${hasV6Tables}`);
  console.log(`  - ${data.facultes.length} Faculty, ${data.departements.length} Departments, ${data.sections.length} Sections, ${data.groupes.length} Groups`);
  console.log(`  - ${data.utilisateurs.length} DB Users (${data.etudiant_groupes.length} student enrollments)`);
  console.log(`  - ${data.semestres.length} Semesters (${data.semestre_modules.length} module links), ${data.modules.length} Modules, ${data.salles.length} Rooms`);
  console.log(`  - ${data.attributions_salles.length} Room Allocations, ${data.campagnes_voeux.length} M0 Campaigns, ${data.voeux.length} Teacher Wishes`);
  console.log(`  - ${data.emplois_du_temps.length} EDTs, ${data.seances.length} Seances`);
  console.log(`  - ${data.presences.length} Presences, ${data.ressources.length} Resources (${storageUploaded} private PDFs uploaded)`);
  console.log(`  - Supabase Auth test accounts: ${authCreated} created, ${authExisting} already present`);
}

seed().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error('[seed] Failed:', message);
  process.exit(1);
});
