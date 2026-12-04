-- Optional migration for M3 R-05 (downloads & views) and R-06 (e-learning comments)
-- Safe to run multiple times in Supabase SQL Editor.

ALTER TABLE ressources
  ADD COLUMN IF NOT EXISTS nombre_telechargements INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS ressource_vues (
  ressource_id UUID NOT NULL REFERENCES ressources(id) ON DELETE CASCADE,
  etudiant_id UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  viewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (ressource_id, etudiant_id)
);

CREATE TABLE IF NOT EXISTS ressource_commentaires (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ressource_id UUID NOT NULL REFERENCES ressources(id) ON DELETE CASCADE,
  parent_id UUID REFERENCES ressource_commentaires(id) ON DELETE CASCADE,
  auteur_id UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  contenu TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ressource_commentaires_ressource
  ON ressource_commentaires(ressource_id, created_at);
