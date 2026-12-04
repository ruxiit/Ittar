-- ============================================================================
-- Project Ittar (UBMA PUI R2) — Incremental Migration v5 (Idempotent)
-- Adds:
--   1. Academic teacher ranks (PR, MCA, MCB, MAA, MAB, VACATAIRE) & CM exception
--   2. Module type constraints & per-module teacher permissions
--   3. Semestres, semestre_modules, semestre_sections (mandatory modules per semester)
--   4. Week-specific seance overrides (seance_occurrences) & ponctual seances
-- ============================================================================

-- 1. Teacher academic rank, status, secondary department, and MAA CM exception
ALTER TABLE utilisateurs
  ADD COLUMN IF NOT EXISTS grade VARCHAR(20) DEFAULT 'MCB',
  ADD COLUMN IF NOT EXISTS statut_enseignant VARCHAR(20) DEFAULT 'PERMANENT',
  ADD COLUMN IF NOT EXISTS departement_secondaire_id UUID REFERENCES departements(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS peut_assurer_cm_exception BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Module type integrity: at least one of CM, TD, TP must be enabled
ALTER TABLE modules DROP CONSTRAINT IF EXISTS chk_modules_at_least_one_type;
ALTER TABLE modules
  ADD CONSTRAINT chk_modules_at_least_one_type CHECK (has_cm OR has_td OR has_tp);

-- 3. Per-module teacher session-type capability flags
ALTER TABLE module_enseignants
  ADD COLUMN IF NOT EXISTS peut_cm BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS peut_td BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS peut_tp BOOLEAN NOT NULL DEFAULT TRUE;

-- 4. Semestres table & mandatory module / section links
CREATE TABLE IF NOT EXISTS semestres (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  departement_id UUID NOT NULL REFERENCES departements(id) ON DELETE CASCADE,
  code VARCHAR(50) NOT NULL,
  nom VARCHAR(150) NOT NULL,
  niveau VARCHAR(30) NOT NULL DEFAULT 'L3',
  periode VARCHAR(20) NOT NULL DEFAULT 'AUTOMNE',
  annee_universitaire VARCHAR(20) NOT NULL DEFAULT '2026-2027',
  date_debut DATE NOT NULL,
  date_fin DATE NOT NULL,
  statut VARCHAR(20) NOT NULL DEFAULT 'ACTIF' CHECK (statut IN ('ACTIF', 'ARCHIVE')),
  cree_par UUID REFERENCES utilisateurs(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (departement_id, code, annee_universitaire)
);

CREATE TABLE IF NOT EXISTS semestre_modules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  semestre_id UUID NOT NULL REFERENCES semestres(id) ON DELETE CASCADE,
  module_id UUID NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (semestre_id, module_id)
);

CREATE TABLE IF NOT EXISTS semestre_sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  semestre_id UUID NOT NULL REFERENCES semestres(id) ON DELETE CASCADE,
  section_id UUID NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (semestre_id, section_id)
);

-- 5. Link emplois_du_temps to semestres
ALTER TABLE emplois_du_temps
  ADD COLUMN IF NOT EXISTS semestre_id UUID REFERENCES semestres(id) ON DELETE SET NULL;

-- 6. Week-specific punctual seances & occurrence-level overrides
ALTER TABLE seances
  ADD COLUMN IF NOT EXISTS est_ponctuelle BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE seance_occurrences
  ADD COLUMN IF NOT EXISTS emploi_du_temps_id UUID REFERENCES emplois_du_temps(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS section_id UUID REFERENCES sections(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS module_id UUID REFERENCES modules(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS groupe_id UUID REFERENCES groupes(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS type seance_type_enum,
  ADD COLUMN IF NOT EXISTS est_modifiee BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS est_ajout_ponctuel BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS motif_modification TEXT,
  ADD COLUMN IF NOT EXISTS modifie_par UUID REFERENCES utilisateurs(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Exclude punctual (single-week) seances from global weekly unique indexes
DROP INDEX IF EXISTS uq_seance_salle_slot;
CREATE UNIQUE INDEX IF NOT EXISTS uq_seance_salle_slot
  ON seances (jour_semaine, creneau_horaire, salle_code)
  WHERE statut IN ('PUBLIEE', 'RATTRAPAGE') AND archivee = FALSE AND est_ponctuelle = FALSE;

DROP INDEX IF EXISTS uq_seance_enseignant_slot;
CREATE UNIQUE INDEX IF NOT EXISTS uq_seance_enseignant_slot
  ON seances (jour_semaine, creneau_horaire, enseignant_id)
  WHERE statut IN ('PUBLIEE', 'RATTRAPAGE') AND archivee = FALSE AND est_ponctuelle = FALSE;

DROP INDEX IF EXISTS uq_seance_groupe_slot;
CREATE UNIQUE INDEX IF NOT EXISTS uq_seance_groupe_slot
  ON seances (jour_semaine, creneau_horaire, groupe_id)
  WHERE statut IN ('PUBLIEE', 'RATTRAPAGE') AND archivee = FALSE AND est_ponctuelle = FALSE AND groupe_id IS NOT NULL;

DROP INDEX IF EXISTS uq_seance_section_cm_slot;
CREATE UNIQUE INDEX IF NOT EXISTS uq_seance_section_cm_slot
  ON seances (jour_semaine, creneau_horaire, section_id)
  WHERE statut IN ('PUBLIEE', 'RATTRAPAGE') AND archivee = FALSE AND est_ponctuelle = FALSE AND type = 'CM' AND section_id IS NOT NULL;

DROP INDEX IF EXISTS uq_edt_seance_salle_slot;
CREATE UNIQUE INDEX IF NOT EXISTS uq_edt_seance_salle_slot
  ON seances (emploi_du_temps_id, jour_semaine, creneau_horaire, salle_code)
  WHERE statut <> 'ANNULEE' AND archivee = FALSE AND est_ponctuelle = FALSE;

DROP INDEX IF EXISTS uq_edt_seance_enseignant_slot;
CREATE UNIQUE INDEX IF NOT EXISTS uq_edt_seance_enseignant_slot
  ON seances (emploi_du_temps_id, jour_semaine, creneau_horaire, enseignant_id)
  WHERE statut <> 'ANNULEE' AND archivee = FALSE AND est_ponctuelle = FALSE;

DROP INDEX IF EXISTS uq_edt_seance_groupe_slot;
CREATE UNIQUE INDEX IF NOT EXISTS uq_edt_seance_groupe_slot
  ON seances (emploi_du_temps_id, jour_semaine, creneau_horaire, groupe_id)
  WHERE statut <> 'ANNULEE' AND archivee = FALSE AND est_ponctuelle = FALSE AND groupe_id IS NOT NULL;

DROP INDEX IF EXISTS uq_edt_seance_section_cm_slot;
CREATE UNIQUE INDEX IF NOT EXISTS uq_edt_seance_section_cm_slot
  ON seances (emploi_du_temps_id, jour_semaine, creneau_horaire, section_id)
  WHERE statut <> 'ANNULEE' AND archivee = FALSE AND est_ponctuelle = FALSE AND type = 'CM' AND section_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_semestres_dept ON semestres (departement_id, annee_universitaire);
CREATE INDEX IF NOT EXISTS idx_occurrences_date ON seance_occurrences (date_seance, statut);

-- 7. Triggers
DROP TRIGGER IF EXISTS trg_semestres_updated_at ON semestres;
CREATE TRIGGER trg_semestres_updated_at
  BEFORE UPDATE ON semestres
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_seance_occurrences_updated_at ON seance_occurrences;
CREATE TRIGGER trg_seance_occurrences_updated_at
  BEFORE UPDATE ON seance_occurrences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 8. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
