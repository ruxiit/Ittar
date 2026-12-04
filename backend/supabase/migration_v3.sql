-- ============================================================================
-- Project Ittar (UBMA PUI R2) — Incremental Migration v3 (Idempotent)
-- Adds EDT draft revision workflow, section/semester uniqueness, and archived seance isolation.
-- ============================================================================

-- 1. Link revision drafts to the published EDT they replace
ALTER TABLE emplois_du_temps
  ADD COLUMN IF NOT EXISTS replaces_edt_id UUID REFERENCES emplois_du_temps(id) ON DELETE SET NULL;

-- 2. Mark seances of archived EDT versions without losing historical attendance records
ALTER TABLE seances
  ADD COLUMN IF NOT EXISTS archivee BOOLEAN NOT NULL DEFAULT FALSE;

-- 3. Enforce at most one BROUILLON and one PUBLIE EDT per (section, semester, academic year)
DROP INDEX IF EXISTS uq_edt_section_semestre_brouillon;
CREATE UNIQUE INDEX IF NOT EXISTS uq_edt_section_semestre_brouillon
  ON emplois_du_temps (section_id, LOWER(semestre), annee_universitaire)
  WHERE statut = 'BROUILLON' AND section_id IS NOT NULL;

DROP INDEX IF EXISTS uq_edt_section_semestre_publie;
CREATE UNIQUE INDEX IF NOT EXISTS uq_edt_section_semestre_publie
  ON emplois_du_temps (section_id, LOWER(semestre), annee_universitaire)
  WHERE statut = 'PUBLIE' AND section_id IS NOT NULL;

-- 4. Scope conflict unique indexes to active published/rattrapage seances (not drafts or archived)
DROP INDEX IF EXISTS uq_seance_salle_slot;
CREATE UNIQUE INDEX IF NOT EXISTS uq_seance_salle_slot
  ON seances (jour_semaine, creneau_horaire, salle_code)
  WHERE statut IN ('PUBLIEE', 'RATTRAPAGE') AND archivee = FALSE;

DROP INDEX IF EXISTS uq_seance_enseignant_slot;
CREATE UNIQUE INDEX IF NOT EXISTS uq_seance_enseignant_slot
  ON seances (jour_semaine, creneau_horaire, enseignant_id)
  WHERE statut IN ('PUBLIEE', 'RATTRAPAGE') AND archivee = FALSE;

DROP INDEX IF EXISTS uq_seance_groupe_slot;
CREATE UNIQUE INDEX IF NOT EXISTS uq_seance_groupe_slot
  ON seances (jour_semaine, creneau_horaire, groupe_id)
  WHERE statut IN ('PUBLIEE', 'RATTRAPAGE') AND archivee = FALSE AND groupe_id IS NOT NULL;

DROP INDEX IF EXISTS uq_seance_section_cm_slot;
CREATE UNIQUE INDEX IF NOT EXISTS uq_seance_section_cm_slot
  ON seances (jour_semaine, creneau_horaire, section_id)
  WHERE statut IN ('PUBLIEE', 'RATTRAPAGE') AND archivee = FALSE AND type = 'CM' AND section_id IS NOT NULL;

-- 4b. Enforce intra-EDT uniqueness across ALL non-cancelled, non-archived seances (including BROUILLON drafts)
DROP INDEX IF EXISTS uq_edt_seance_salle_slot;
CREATE UNIQUE INDEX IF NOT EXISTS uq_edt_seance_salle_slot
  ON seances (emploi_du_temps_id, jour_semaine, creneau_horaire, salle_code)
  WHERE statut <> 'ANNULEE' AND archivee = FALSE;

DROP INDEX IF EXISTS uq_edt_seance_enseignant_slot;
CREATE UNIQUE INDEX IF NOT EXISTS uq_edt_seance_enseignant_slot
  ON seances (emploi_du_temps_id, jour_semaine, creneau_horaire, enseignant_id)
  WHERE statut <> 'ANNULEE' AND archivee = FALSE;

DROP INDEX IF EXISTS uq_edt_seance_groupe_slot;
CREATE UNIQUE INDEX IF NOT EXISTS uq_edt_seance_groupe_slot
  ON seances (emploi_du_temps_id, jour_semaine, creneau_horaire, groupe_id)
  WHERE statut <> 'ANNULEE' AND archivee = FALSE AND groupe_id IS NOT NULL;

DROP INDEX IF EXISTS uq_edt_seance_section_cm_slot;
CREATE UNIQUE INDEX IF NOT EXISTS uq_edt_seance_section_cm_slot
  ON seances (emploi_du_temps_id, jour_semaine, creneau_horaire, section_id)
  WHERE statut <> 'ANNULEE' AND archivee = FALSE AND type = 'CM' AND section_id IS NOT NULL;

-- 5. Reload PostgREST schema cache so Supabase API recognizes the new columns immediately
NOTIFY pgrst, 'reload schema';
