-- ============================================================================
-- Project Ittar (UBMA PUI R2 Pédagogie) — Migration v5 (CDC Hackathon Ver 2.0)
-- Idempotent DDL script: safe to run multiple times in Supabase SQL Editor.
-- Covers:
--   - M0: campagnes_voeux, voeux, affectations, permanent/vacataire & grades
--   - M1: calendrier_universitaire, attributions_salles, grilles_horaires,
--         inscriptions_dettes, EMD support on seances, type_grille on occurrences
--   - M2/M3: parametres_departement, absences_comptees on modules,
--            absences_enseignants (RG-14 + AE-01..AE-05)
--   - RG-16: avant / apres / motif traceability on audit_logs
-- ============================================================================

-- 1. Extend enums safely
ALTER TYPE seance_type_enum ADD VALUE IF NOT EXISTS 'EMD';

-- 2. Extend utilisateurs (permanent/vacataire, grade, secondary department)
ALTER TABLE utilisateurs
  ADD COLUMN IF NOT EXISTS statut_enseignant VARCHAR(20) NOT NULL DEFAULT 'PERMANENT',
  ADD COLUMN IF NOT EXISTS grade VARCHAR(50) DEFAULT 'MCB',
  ADD COLUMN IF NOT EXISTS departement_secondaire_id UUID REFERENCES departements(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_utilisateurs_statut_enseignant'
  ) THEN
    ALTER TABLE utilisateurs
      ADD CONSTRAINT chk_utilisateurs_statut_enseignant
      CHECK (statut_enseignant IN ('PERMANENT', 'VACATAIRE'));
  END IF;
END
$$;

-- 3. Extend modules (absence counting toggle RG-11 + semester needs defaults)
ALTER TABLE modules
  ADD COLUMN IF NOT EXISTS absences_comptees BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS nb_sections_cm INTEGER NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS nb_groupes_td INTEGER NOT NULL DEFAULT 6,
  ADD COLUMN IF NOT EXISTS nb_groupes_tp INTEGER NOT NULL DEFAULT 6;

-- 4. Extend seances & seance_occurrences (EMD proctors, Ramadan grid, replacement)
ALTER TABLE seances
  ADD COLUMN IF NOT EXISTS surveillants JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE seance_occurrences
  ADD COLUMN IF NOT EXISTS type_grille VARCHAR(20) NOT NULL DEFAULT 'NORMALE',
  ADD COLUMN IF NOT EXISTS enseignant_remplacant_id UUID REFERENCES utilisateurs(id) ON DELETE SET NULL;

-- 5. Extend audit_logs (RG-16 before/after/motif)
ALTER TABLE audit_logs
  ADD COLUMN IF NOT EXISTS avant JSONB,
  ADD COLUMN IF NOT EXISTS apres JSONB,
  ADD COLUMN IF NOT EXISTS motif TEXT;

-- 6. New Table: calendrier_universitaire (C-01 / RG-19 / RG-20)
CREATE TABLE IF NOT EXISTS calendrier_universitaire (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  annee_universitaire VARCHAR(20) NOT NULL UNIQUE,
  semestre_1_debut DATE NOT NULL,
  semestre_1_fin DATE NOT NULL,
  semestre_2_debut DATE,
  semestre_2_fin DATE,
  jours_feries JSONB NOT NULL DEFAULT '[]'::jsonb,
  vacances JSONB NOT NULL DEFAULT '[]'::jsonb,
  ramadan_debut DATE,
  ramadan_fin DATE,
  periode_emd_debut DATE,
  periode_emd_fin DATE,
  saisi_par UUID REFERENCES utilisateurs(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. New Table: attributions_salles (C-02 / RG-05 — N2 Faculty allocates rooms to N1 Depts)
CREATE TABLE IF NOT EXISTS attributions_salles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  salle_code VARCHAR(50) NOT NULL REFERENCES salles(code) ON UPDATE CASCADE ON DELETE CASCADE,
  departement_id UUID NOT NULL REFERENCES departements(id) ON DELETE CASCADE,
  semestre VARCHAR(30) NOT NULL DEFAULT 'S5',
  annee_universitaire VARCHAR(20) NOT NULL DEFAULT '2026-2027',
  attribuee_par UUID REFERENCES utilisateurs(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (salle_code, departement_id, semestre, annee_universitaire)
);

-- 8. New Table: grilles_horaires (E-00 / RG-02 — Normal & Ramadan time grids per dept)
CREATE TABLE IF NOT EXISTS grilles_horaires (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  departement_id UUID NOT NULL REFERENCES departements(id) ON DELETE CASCADE,
  type VARCHAR(20) NOT NULL CHECK (type IN ('NORMALE', 'RAMADAN')),
  creneaux JSONB NOT NULL DEFAULT '[]'::jsonb,
  pause_debut VARCHAR(10) NOT NULL DEFAULT '12:50',
  pause_duree_min INTEGER NOT NULL DEFAULT 10 CHECK (pause_duree_min >= 0),
  updated_by UUID REFERENCES utilisateurs(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (departement_id, type)
);

-- 9. New Table: parametres_departement (P-00, RG-11..RG-15, RG-18)
CREATE TABLE IF NOT EXISTS parametres_departement (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  departement_id UUID NOT NULL UNIQUE REFERENCES departements(id) ON DELETE CASCADE,
  seuil_absences INTEGER NOT NULL DEFAULT 5 CHECK (seuil_absences >= 1),
  compter_absences_cm BOOLEAN NOT NULL DEFAULT FALSE,
  ponderation_td NUMERIC(4, 2) NOT NULL DEFAULT 1.00 CHECK (ponderation_td > 0),
  ponderation_tp NUMERIC(4, 2) NOT NULL DEFAULT 0.75 CHECK (ponderation_tp > 0),
  charges_reference JSONB NOT NULL DEFAULT '{"PR": 6, "MCA": 9, "MCB": 9, "MAA": 9, "MAB": 9, "VACATAIRE": 6}'::jsonb,
  delai_justification_jours INTEGER NOT NULL DEFAULT 3 CHECK (delai_justification_jours >= 1),
  fenetre_appel_min INTEGER NOT NULL DEFAULT 15 CHECK (fenetre_appel_min >= 1),
  delai_detection_absent_min INTEGER NOT NULL DEFAULT 15 CHECK (delai_detection_absent_min >= 1),
  updated_by UUID REFERENCES utilisateurs(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. New Table: inscriptions_dettes (RG-21 / E-03 / E-10 — Indebted students)
CREATE TABLE IF NOT EXISTS inscriptions_dettes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  etudiant_id UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  module_id UUID NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
  groupe_dette_id UUID NOT NULL REFERENCES groupes(id) ON DELETE CASCADE,
  seance_choisie_id UUID REFERENCES seances(id) ON DELETE SET NULL,
  annee_universitaire VARCHAR(20) NOT NULL DEFAULT '2026-2027',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (etudiant_id, module_id)
);

-- 11. New Table: campagnes_voeux (M0 — V-01 / V-03)
CREATE TABLE IF NOT EXISTS campagnes_voeux (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  departement_id UUID NOT NULL REFERENCES departements(id) ON DELETE CASCADE,
  titre VARCHAR(255) NOT NULL,
  semestre VARCHAR(30) NOT NULL DEFAULT 'S5',
  annee_universitaire VARCHAR(20) NOT NULL DEFAULT '2026-2027',
  date_ouverture TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  date_cloture TIMESTAMPTZ NOT NULL,
  statut VARCHAR(20) NOT NULL DEFAULT 'OUVERTE' CHECK (statut IN ('OUVERTE', 'CLOTUREE', 'VALIDEE')),
  besoins JSONB NOT NULL DEFAULT '[]'::jsonb,
  relance_j2_envoyee BOOLEAN NOT NULL DEFAULT FALSE,
  relance_j2_envoyee_a TIMESTAMPTZ,
  created_by UUID REFERENCES utilisateurs(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. New Table: voeux (M0 — V-02 / RG-17)
CREATE TABLE IF NOT EXISTS voeux (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campagne_id UUID NOT NULL REFERENCES campagnes_voeux(id) ON DELETE CASCADE,
  enseignant_id UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  choix JSONB NOT NULL DEFAULT '[]'::jsonb,
  creneaux_preferes JSONB NOT NULL DEFAULT '[]'::jsonb,
  creneaux_indisponibles JSONB NOT NULL DEFAULT '[]'::jsonb,
  remarque TEXT,
  soumis_a TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (campagne_id, enseignant_id)
);

-- 13. New Table: affectations (M0 — V-04 / V-05 / V-06 / V-07)
CREATE TABLE IF NOT EXISTS affectations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campagne_id UUID NOT NULL REFERENCES campagnes_voeux(id) ON DELETE CASCADE,
  enseignant_id UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  module_id UUID NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
  type seance_type_enum NOT NULL,
  section_id UUID REFERENCES sections(id) ON DELETE SET NULL,
  groupe_id UUID REFERENCES groupes(id) ON DELETE SET NULL,
  cible_label VARCHAR(100),
  origine VARCHAR(30) NOT NULL DEFAULT 'VOEU_AUTO'
    CHECK (origine IN ('VOEU_AUTO', 'MANUEL_CHEF', 'DIRECTE_VACATAIRE')),
  statut VARCHAR(20) NOT NULL DEFAULT 'PROPOSEE'
    CHECK (statut IN ('PROPOSEE', 'VALIDEE')),
  rang_voeu INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. New Table: absences_enseignants (M3 — AE-01..AE-05 / RG-14)
CREATE TABLE IF NOT EXISTS absences_enseignants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seance_id UUID NOT NULL REFERENCES seances(id) ON DELETE CASCADE,
  occurrence_id UUID REFERENCES seance_occurrences(id) ON DELETE CASCADE,
  enseignant_id UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  departement_id UUID NOT NULL REFERENCES departements(id) ON DELETE CASCADE,
  module_id UUID NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
  date_seance DATE NOT NULL,
  jour_semaine VARCHAR(20),
  creneau_horaire VARCHAR(30) NOT NULL,
  salle_code VARCHAR(50),
  origine VARCHAR(20) NOT NULL CHECK (origine IN ('DECLAREE', 'DETECTEE')),
  statut VARCHAR(30) NOT NULL DEFAULT 'PRESUMEE'
    CHECK (statut IN ('PRESUMEE', 'DECLAREE', 'REGULARISEE', 'CONFIRMEE', 'LEVEE', 'REMPLACEE', 'RATTRAPAGE')),
  motif TEXT,
  motif_regularisation TEXT,
  piece_jointe_nom VARCHAR(255),
  decideur_id UUID REFERENCES utilisateurs(id) ON DELETE SET NULL,
  remplacant_id UUID REFERENCES utilisateurs(id) ON DELETE SET NULL,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. Performance & lookup indexes
CREATE INDEX IF NOT EXISTS idx_attributions_salles_dept_sem
  ON attributions_salles (departement_id, semestre, annee_universitaire);

CREATE INDEX IF NOT EXISTS idx_campagnes_voeux_dept
  ON campagnes_voeux (departement_id, statut);

CREATE INDEX IF NOT EXISTS idx_voeux_campagne
  ON voeux (campagne_id);

CREATE INDEX IF NOT EXISTS idx_affectations_campagne
  ON affectations (campagne_id, statut);

CREATE INDEX IF NOT EXISTS idx_affectations_enseignant
  ON affectations (enseignant_id, module_id, type);

CREATE INDEX IF NOT EXISTS idx_inscriptions_dettes_etudiant
  ON inscriptions_dettes (etudiant_id);

CREATE INDEX IF NOT EXISTS idx_absences_enseignants_dept
  ON absences_enseignants (departement_id, statut);

-- 16. Automatic updated_at Triggers (idempotent)
DROP TRIGGER IF EXISTS trg_calendrier_universitaire_updated_at ON calendrier_universitaire;
CREATE TRIGGER trg_calendrier_universitaire_updated_at
  BEFORE UPDATE ON calendrier_universitaire
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_grilles_horaires_updated_at ON grilles_horaires;
CREATE TRIGGER trg_grilles_horaires_updated_at
  BEFORE UPDATE ON grilles_horaires
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_parametres_departement_updated_at ON parametres_departement;
CREATE TRIGGER trg_parametres_departement_updated_at
  BEFORE UPDATE ON parametres_departement
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_inscriptions_dettes_updated_at ON inscriptions_dettes;
CREATE TRIGGER trg_inscriptions_dettes_updated_at
  BEFORE UPDATE ON inscriptions_dettes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_campagnes_voeux_updated_at ON campagnes_voeux;
CREATE TRIGGER trg_campagnes_voeux_updated_at
  BEFORE UPDATE ON campagnes_voeux
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_voeux_updated_at ON voeux;
CREATE TRIGGER trg_voeux_updated_at
  BEFORE UPDATE ON voeux
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_affectations_updated_at ON affectations;
CREATE TRIGGER trg_affectations_updated_at
  BEFORE UPDATE ON affectations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_absences_enseignants_updated_at ON absences_enseignants;
CREATE TRIGGER trg_absences_enseignants_updated_at
  BEFORE UPDATE ON absences_enseignants
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 17. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
