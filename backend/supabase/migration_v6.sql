-- Migration v6: Workflow de validation par le Doyen (N2) pour les changements de matières enseignées (N1 -> N2)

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
