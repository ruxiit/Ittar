-- ============================================================================
-- Project Ittar (UBMA PUI R2) — Incremental Migration v2 (Idempotent)
-- Run once in Supabase SQL Editor if upgrading an existing v1 database.
-- ============================================================================

-- 1. New Table: sections (Promotion -> Section -> Groupes)
CREATE TABLE IF NOT EXISTS sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  departement_id UUID NOT NULL REFERENCES departements(id) ON DELETE CASCADE,
  code VARCHAR(50) NOT NULL UNIQUE,
  nom VARCHAR(150) NOT NULL,
  filiere VARCHAR(100) NOT NULL,
  niveau VARCHAR(30) NOT NULL,
  annee_universitaire VARCHAR(20) NOT NULL DEFAULT '2026-2027',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Extend groupes
ALTER TABLE groupes ADD COLUMN IF NOT EXISTS section_id UUID REFERENCES sections(id) ON DELETE CASCADE;
ALTER TABLE groupes ADD COLUMN IF NOT EXISTS section VARCHAR(30);

-- 3. Extend modules & utilisateurs + New Table: module_enseignants
ALTER TABLE utilisateurs ADD COLUMN IF NOT EXISTS specialite VARCHAR(100);
ALTER TABLE modules ADD COLUMN IF NOT EXISTS niveau VARCHAR(30) DEFAULT 'L3';
ALTER TABLE modules ADD COLUMN IF NOT EXISTS specialite VARCHAR(100);
ALTER TABLE modules ADD COLUMN IF NOT EXISTS has_cm BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE modules ADD COLUMN IF NOT EXISTS has_td BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE modules ADD COLUMN IF NOT EXISTS has_tp BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE modules ADD COLUMN IF NOT EXISTS volume_cm INTEGER NOT NULL DEFAULT 21;
ALTER TABLE modules ADD COLUMN IF NOT EXISTS volume_td INTEGER NOT NULL DEFAULT 21;
ALTER TABLE modules ADD COLUMN IF NOT EXISTS volume_tp INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS module_enseignants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id UUID NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
  enseignant_id UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (module_id, enseignant_id)
);

-- 4. Extend emplois_du_temps
ALTER TABLE emplois_du_temps ADD COLUMN IF NOT EXISTS periode VARCHAR(20) NOT NULL DEFAULT 'AUTOMNE';
ALTER TABLE emplois_du_temps ADD COLUMN IF NOT EXISTS section_id UUID REFERENCES sections(id) ON DELETE CASCADE;
ALTER TABLE emplois_du_temps ADD COLUMN IF NOT EXISTS publie_par UUID REFERENCES utilisateurs(id) ON DELETE SET NULL;
ALTER TABLE emplois_du_temps ADD COLUMN IF NOT EXISTS date_debut DATE;
ALTER TABLE emplois_du_temps ADD COLUMN IF NOT EXISTS date_fin DATE;

-- 5. Extend seances (nullable groupe_id for section-wide CM)
ALTER TABLE seances ALTER COLUMN groupe_id DROP NOT NULL;
ALTER TABLE seances ADD COLUMN IF NOT EXISTS section_id UUID REFERENCES sections(id) ON DELETE CASCADE;
ALTER TABLE seances ADD COLUMN IF NOT EXISTS heure_debut VARCHAR(10);
ALTER TABLE seances ADD COLUMN IF NOT EXISTS heure_fin VARCHAR(10);
ALTER TABLE seances ADD COLUMN IF NOT EXISTS r13_verifie BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE seances ADD COLUMN IF NOT EXISTS qr_actif BOOLEAN NOT NULL DEFAULT FALSE;

-- 6. New Table: seance_occurrences
CREATE TABLE IF NOT EXISTS seance_occurrences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seance_id UUID NOT NULL REFERENCES seances(id) ON DELETE CASCADE,
  date_seance DATE NOT NULL,
  jour_semaine VARCHAR(20) NOT NULL,
  creneau_horaire VARCHAR(30) NOT NULL,
  heure_debut VARCHAR(10),
  heure_fin VARCHAR(10),
  salle_code VARCHAR(50) NOT NULL REFERENCES salles(code) ON UPDATE CASCADE ON DELETE RESTRICT,
  enseignant_id UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE RESTRICT,
  statut VARCHAR(30) NOT NULL DEFAULT 'PLANIFIEE',
  motif_annulation TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (seance_id, date_seance)
);

-- 7. New Table: demandes_rattrapage (Workflow W4)
CREATE TABLE IF NOT EXISTS demandes_rattrapage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seance_origine_id UUID NOT NULL REFERENCES seances(id) ON DELETE CASCADE,
  emploi_du_temps_id UUID NOT NULL REFERENCES emplois_du_temps(id) ON DELETE CASCADE,
  departement_id UUID NOT NULL REFERENCES departements(id) ON DELETE CASCADE,
  enseignant_id UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  type_demande VARCHAR(30) NOT NULL CHECK (type_demande IN ('RATTRAPAGE', 'REMPLACEMENT')),
  motif_absence TEXT NOT NULL,
  jour_semaine VARCHAR(20),
  creneau_horaire VARCHAR(30),
  date_proposee DATE,
  salle_code VARCHAR(50) REFERENCES salles(code) ON UPDATE CASCADE ON DELETE SET NULL,
  remplacant_id UUID REFERENCES utilisateurs(id) ON DELETE SET NULL,
  statut VARCHAR(30) NOT NULL DEFAULT 'EN_ATTENTE' CHECK (statut IN ('EN_ATTENTE', 'APPROUVEE', 'REFUSEE')),
  traite_par UUID REFERENCES utilisateurs(id) ON DELETE SET NULL,
  commentaire_decision TEXT,
  nouvelle_seance_id UUID REFERENCES seances(id) ON DELETE SET NULL,
  soumis_a TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  traite_a TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Extend sessions_qr, presences & notifications
ALTER TABLE sessions_qr ADD COLUMN IF NOT EXISTS occurrence_id UUID REFERENCES seance_occurrences(id) ON DELETE SET NULL;
ALTER TABLE presences ADD COLUMN IF NOT EXISTS occurrence_id UUID REFERENCES seance_occurrences(id) ON DELETE SET NULL;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS type VARCHAR(50) DEFAULT 'SYSTEME';

-- 9. Updated Partial Unique Indexes
DROP INDEX IF EXISTS uq_seance_groupe_slot;
CREATE UNIQUE INDEX IF NOT EXISTS uq_seance_groupe_slot
  ON seances (jour_semaine, creneau_horaire, groupe_id)
  WHERE statut != 'ANNULEE' AND groupe_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_seance_section_cm_slot
  ON seances (jour_semaine, creneau_horaire, section_id)
  WHERE statut != 'ANNULEE' AND type = 'CM' AND section_id IS NOT NULL;

DROP INDEX IF EXISTS idx_presences_etudiant_seance;
CREATE UNIQUE INDEX IF NOT EXISTS idx_presences_etudiant_seance
  ON presences (etudiant_id, seance_id)
  WHERE occurrence_id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_presences_etudiant_occurrence
  ON presences (etudiant_id, occurrence_id)
  WHERE occurrence_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_seance_occurrences_seance
  ON seance_occurrences (seance_id, date_seance);

CREATE INDEX IF NOT EXISTS idx_demandes_rattrapage_dept
  ON demandes_rattrapage (departement_id, statut);

-- 10. Trigger for demandes_rattrapage
DROP TRIGGER IF EXISTS trg_demandes_rattrapage_updated_at ON demandes_rattrapage;
CREATE TRIGGER trg_demandes_rattrapage_updated_at
  BEFORE UPDATE ON demandes_rattrapage
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
