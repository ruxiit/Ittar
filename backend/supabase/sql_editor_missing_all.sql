-- ============================================================================
-- Project Ittar (UBMA PUI R2) — Complete Idempotent SQL Editor Patch
-- Paste this entire script into the Supabase SQL Editor and click RUN.
-- Safe to run multiple times: adds any missing enums, columns, tables,
-- indexes, triggers, and the R2_ADJOINT demo user if not yet present.
-- ============================================================================

-- 1. Extend PostgreSQL ENUMs (keep outside explicit BEGIN/COMMIT for Supabase)
ALTER TYPE role_enum ADD VALUE IF NOT EXISTS 'R2_ADJOINT';
ALTER TYPE seance_type_enum ADD VALUE IF NOT EXISTS 'EMD';
ALTER TYPE exclusion_statut_enum ADD VALUE IF NOT EXISTS 'EN_ATTENTE_CHEF';
ALTER TYPE exclusion_statut_enum ADD VALUE IF NOT EXISTS 'EXONERE';

-- 2. Trigger helper (if missing)
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 3. Missing columns on existing core tables
ALTER TABLE utilisateurs
  ADD COLUMN IF NOT EXISTS grade VARCHAR(50) DEFAULT 'MCB',
  ADD COLUMN IF NOT EXISTS statut_enseignant VARCHAR(20) NOT NULL DEFAULT 'PERMANENT',
  ADD COLUMN IF NOT EXISTS departement_secondaire_id UUID REFERENCES departements(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS peut_assurer_cm_exception BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS unavailable_dates JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE salles
  ADD COLUMN IF NOT EXISTS unavailable_dates JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE sections
  ADD COLUMN IF NOT EXISTS default_amphi_id VARCHAR(50),
  ADD COLUMN IF NOT EXISTS student_count INTEGER;

ALTER TABLE groupes
  ADD COLUMN IF NOT EXISTS default_amphi_id VARCHAR(50),
  ADD COLUMN IF NOT EXISTS student_count INTEGER;

ALTER TABLE modules
  ADD COLUMN IF NOT EXISTS max_absences_non_justifiees INTEGER NOT NULL DEFAULT 3 CHECK (max_absences_non_justifiees >= 1),
  ADD COLUMN IF NOT EXISTS max_absences_totales INTEGER NOT NULL DEFAULT 5 CHECK (max_absences_totales >= 1),
  ADD COLUMN IF NOT EXISTS absences_comptees BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS nb_sections_cm INTEGER NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS nb_groupes_td INTEGER NOT NULL DEFAULT 6,
  ADD COLUMN IF NOT EXISTS nb_groupes_tp INTEGER NOT NULL DEFAULT 6,
  ADD COLUMN IF NOT EXISTS duration_minutes INTEGER NOT NULL DEFAULT 90,
  ADD COLUMN IF NOT EXISTS required_amphi_id VARCHAR(50);

ALTER TABLE module_enseignants
  ADD COLUMN IF NOT EXISTS peut_cm BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS peut_td BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS peut_tp BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE seances
  ADD COLUMN IF NOT EXISTS surveillants JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS est_ponctuelle BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE decisions_exclusion
  ADD COLUMN IF NOT EXISTS nb_absences_justifiees INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS nb_absences_totales INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS motif_depassement VARCHAR(40),
  ADD COLUMN IF NOT EXISTS pdf_verification_code VARCHAR(64) UNIQUE,
  ADD COLUMN IF NOT EXISTS progres_synced BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE audit_logs
  ADD COLUMN IF NOT EXISTS acteur_role VARCHAR(40),
  ADD COLUMN IF NOT EXISTS avant JSONB,
  ADD COLUMN IF NOT EXISTS apres JSONB,
  ADD COLUMN IF NOT EXISTS motif TEXT;

-- 4. Semestres & Links (v5)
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

ALTER TABLE emplois_du_temps
  ADD COLUMN IF NOT EXISTS semestre_id UUID REFERENCES semestres(id) ON DELETE SET NULL;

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
  ADD COLUMN IF NOT EXISTS type_grille VARCHAR(20) NOT NULL DEFAULT 'NORMALE',
  ADD COLUMN IF NOT EXISTS enseignant_remplacant_id UUID REFERENCES utilisateurs(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- 5. Teacher module reassignment approval workflow (v6)
CREATE TABLE IF NOT EXISTS demandes_affectation_modules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  departement_id UUID NOT NULL REFERENCES departements(id) ON DELETE CASCADE,
  enseignant_id UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  module_ids_actuels UUID[] NOT NULL DEFAULT '{}',
  module_ids_proposes UUID[] NOT NULL DEFAULT '{}',
  statut TEXT NOT NULL DEFAULT 'EN_ATTENTE_DOYEN'
    CHECK (statut IN ('EN_ATTENTE_DOYEN', 'APPROUVEE', 'REFUSEE')),
  motif TEXT,
  commentaire_decision TEXT,
  propose_par UUID NOT NULL REFERENCES utilisateurs(id),
  valide_par UUID REFERENCES utilisateurs(id),
  date_decision TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dem_aff_mod_dept_statut
  ON demandes_affectation_modules(departement_id, statut);
CREATE INDEX IF NOT EXISTS idx_dem_aff_mod_teacher
  ON demandes_affectation_modules(enseignant_id, created_at DESC);

-- 6. Automated Exam Schedules (v7)
CREATE TABLE IF NOT EXISTS exam_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  departement_id UUID NOT NULL REFERENCES departements(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  semestre VARCHAR(30),
  start_date DATE NOT NULL,
  include_saturday BOOLEAN NOT NULL DEFAULT TRUE,
  max_exams_per_class_per_day INTEGER NOT NULL DEFAULT 1 CHECK (max_exams_per_class_per_day >= 1),
  keep_blocks_contiguous BOOLEAN NOT NULL DEFAULT TRUE,
  scheduling_mode VARCHAR(40) NOT NULL,
  pattern_weights JSONB,
  time_slots JSONB NOT NULL DEFAULT '[]'::jsonb,
  seed INTEGER NOT NULL DEFAULT 1,
  quality_score NUMERIC(6, 2) NOT NULL DEFAULT 0,
  entries JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by UUID REFERENCES utilisateurs(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_exam_schedules_dept
  ON exam_schedules (departement_id, created_at DESC);

-- 7. N2 -> R2 Delegations (v8)
CREATE TABLE IF NOT EXISTS delegations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  delegator_id UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  delegator_role VARCHAR(40) NOT NULL DEFAULT 'N2_DOYEN',
  delegatee_id UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  delegatee_role VARCHAR(40) NOT NULL DEFAULT 'R2_ADJOINT',
  permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
  motif TEXT,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_by UUID REFERENCES utilisateurs(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (delegator_id, delegatee_id)
);

CREATE INDEX IF NOT EXISTS idx_delegations_delegatee_active
  ON delegations (delegatee_id, active);

DROP TRIGGER IF EXISTS trg_delegations_updated_at ON delegations;
CREATE TRIGGER trg_delegations_updated_at
  BEFORE UPDATE ON delegations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 8. Seed R2_ADJOINT user in utilisateurs if not already present (password: Ittar2026!)
INSERT INTO utilisateurs (
  id,
  email,
  mot_de_passe_hash,
  prenom,
  nom,
  role,
  matricule,
  departement_id,
  faculte_id,
  actif
)
SELECT
  '00000007-0000-4000-8000-000000000006'::uuid,
  'adjoint@ubma.dz',
  COALESCE(
    (SELECT mot_de_passe_hash FROM utilisateurs WHERE email = 'doyen@ubma.dz' LIMIT 1),
    crypt('Ittar2026!', gen_salt('bf', 8))
  ),
  'Kamel',
  'Bouzid',
  'R2_ADJOINT'::role_enum,
  'R2-ADJ-001',
  NULL,
  (SELECT id FROM facultes ORDER BY created_at ASC LIMIT 1),
  TRUE
WHERE NOT EXISTS (
  SELECT 1 FROM utilisateurs WHERE email = 'adjoint@ubma.dz'
);

-- 9. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
