-- ============================================================================
-- Project Ittar (UBMA PUI R2 Pédagogie) — PostgreSQL / Supabase Schema
-- Idempotent DDL script: safe to re-run in Supabase SQL Editor.
-- ============================================================================

-- 1. Extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2. Enumerated Types (idempotent)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'role_enum' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE role_enum AS ENUM (
      'A1_ETUDIANT',
      'A2_ENSEIGNANT',
      'A3_ATS',
      'N1_CHEF_DEPT',
      'N2_DOYEN',
      'N3_RECTORAT'
    );
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'seance_type_enum' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE seance_type_enum AS ENUM ('CM', 'TD', 'TP');
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'seance_statut_enum' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE seance_statut_enum AS ENUM (
      'BROUILLON',
      'PUBLIEE',
      'RATTRAPAGE',
      'ANNULEE'
    );
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'presence_statut_enum' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE presence_statut_enum AS ENUM ('PRESENT', 'ABSENT', 'JUSTIFIE');
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'presence_mode_enum' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE presence_mode_enum AS ENUM ('WEB', 'QR_CODE');
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'justificatif_statut_enum' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE justificatif_statut_enum AS ENUM (
      'EN_ATTENTE',
      'ACCEPTE',
      'REFUSE'
    );
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'exclusion_statut_enum' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE exclusion_statut_enum AS ENUM (
      'EN_ATTENTE_CHEF',
      'PROPOSEE',
      'CONFIRMEE',
      'REFUSEE',
      'EXONERE'
    );
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'notification_severite_enum' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE notification_severite_enum AS ENUM ('INFO', 'WARNING', 'URGENT');
  END IF;
END
$$;

-- 3. Trigger Helper for updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 4. Core Tables + Join Tables (16 core + 2 join = 18 tables)

-- (1) facultes
CREATE TABLE IF NOT EXISTS facultes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(20) NOT NULL UNIQUE,
  nom VARCHAR(200) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- (2) departements
CREATE TABLE IF NOT EXISTS departements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  faculte_id UUID NOT NULL REFERENCES facultes(id) ON DELETE CASCADE,
  code VARCHAR(20) NOT NULL UNIQUE,
  nom VARCHAR(200) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- (3) utilisateurs
CREATE TABLE IF NOT EXISTS utilisateurs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(255) NOT NULL UNIQUE,
  mot_de_passe_hash TEXT NOT NULL,
  password_hash TEXT GENERATED ALWAYS AS (mot_de_passe_hash) STORED,
  nom VARCHAR(100) NOT NULL,
  prenom VARCHAR(100) NOT NULL,
  nom_complet VARCHAR(201) GENERATED ALWAYS AS (prenom || ' ' || nom) STORED,
  role role_enum NOT NULL,
  matricule VARCHAR(50) UNIQUE,
  departement_id UUID REFERENCES departements(id) ON DELETE SET NULL,
  faculte_id UUID REFERENCES facultes(id) ON DELETE SET NULL,
  specialite VARCHAR(100),
  actif BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- (4) sections (Promotion -> Section -> Groupes)
CREATE TABLE IF NOT EXISTS sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  departement_id UUID NOT NULL REFERENCES departements(id) ON DELETE CASCADE,
  code VARCHAR(50) NOT NULL UNIQUE,
  nom VARCHAR(150) NOT NULL,
  filiere VARCHAR(100) NOT NULL,
  niveau VARCHAR(30) NOT NULL,
  annee_universitaire VARCHAR(20) NOT NULL DEFAULT '2025-2026',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- (4b) groupes
CREATE TABLE IF NOT EXISTS groupes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(50) NOT NULL UNIQUE,
  nom VARCHAR(150) NOT NULL,
  niveau VARCHAR(30) NOT NULL,
  section_id UUID REFERENCES sections(id) ON DELETE CASCADE,
  section VARCHAR(30),
  filiere VARCHAR(100),
  annee_universitaire VARCHAR(20) NOT NULL DEFAULT '2025-2026',
  effectif_max INTEGER NOT NULL DEFAULT 35 CHECK (effectif_max > 0),
  departement_id UUID NOT NULL REFERENCES departements(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE groupes ADD COLUMN IF NOT EXISTS section_id UUID REFERENCES sections(id) ON DELETE CASCADE;
ALTER TABLE groupes ADD COLUMN IF NOT EXISTS section VARCHAR(30);

-- (5) inscriptions_etudiants (join table: utilisateurs <-> groupes)
CREATE TABLE IF NOT EXISTS inscriptions_etudiants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  etudiant_id UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  groupe_id UUID NOT NULL REFERENCES groupes(id) ON DELETE CASCADE,
  annee_universitaire VARCHAR(20) NOT NULL DEFAULT '2025-2026',
  date_inscription TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (etudiant_id, groupe_id)
);

-- (6) modules
CREATE TABLE IF NOT EXISTS modules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(30) NOT NULL UNIQUE,
  nom VARCHAR(200) NOT NULL,
  credits INTEGER NOT NULL DEFAULT 4 CHECK (credits > 0),
  coefficient INTEGER NOT NULL DEFAULT 2 CHECK (coefficient > 0),
  niveau VARCHAR(30) DEFAULT 'L3',
  semestre VARCHAR(20) NOT NULL DEFAULT 'S5',
  seuil_absence_pct INTEGER NOT NULL DEFAULT 20 CHECK (seuil_absence_pct >= 0 AND seuil_absence_pct <= 100),
  max_absences_non_justifiees INTEGER NOT NULL DEFAULT 3 CHECK (max_absences_non_justifiees >= 1),
  max_absences_totales INTEGER NOT NULL DEFAULT 5 CHECK (max_absences_totales >= 1),
  has_cm BOOLEAN NOT NULL DEFAULT TRUE,
  has_td BOOLEAN NOT NULL DEFAULT TRUE,
  has_tp BOOLEAN NOT NULL DEFAULT FALSE,
  volume_cm INTEGER NOT NULL DEFAULT 21,
  volume_td INTEGER NOT NULL DEFAULT 21,
  volume_tp INTEGER NOT NULL DEFAULT 0,
  departement_id UUID NOT NULL REFERENCES departements(id) ON DELETE CASCADE,
  responsable_id UUID REFERENCES utilisateurs(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE modules ADD COLUMN IF NOT EXISTS niveau VARCHAR(30) DEFAULT 'L3';
ALTER TABLE modules ADD COLUMN IF NOT EXISTS specialite VARCHAR(100);
ALTER TABLE modules ADD COLUMN IF NOT EXISTS has_cm BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE modules ADD COLUMN IF NOT EXISTS has_td BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE modules ADD COLUMN IF NOT EXISTS has_tp BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE modules ADD COLUMN IF NOT EXISTS volume_cm INTEGER NOT NULL DEFAULT 21;
ALTER TABLE modules ADD COLUMN IF NOT EXISTS volume_td INTEGER NOT NULL DEFAULT 21;
ALTER TABLE modules ADD COLUMN IF NOT EXISTS volume_tp INTEGER NOT NULL DEFAULT 0;
ALTER TABLE modules ADD COLUMN IF NOT EXISTS max_absences_non_justifiees INTEGER NOT NULL DEFAULT 3;
ALTER TABLE modules ADD COLUMN IF NOT EXISTS max_absences_totales INTEGER NOT NULL DEFAULT 5;

-- (6b) module_enseignants (qualified instructors per module)
CREATE TABLE IF NOT EXISTS module_enseignants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id UUID NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
  enseignant_id UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (module_id, enseignant_id)
);

-- (7) module_groupes (join table: modules <-> groupes)
CREATE TABLE IF NOT EXISTS module_groupes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id UUID NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
  groupe_id UUID NOT NULL REFERENCES groupes(id) ON DELETE CASCADE,
  enseignant_id UUID REFERENCES utilisateurs(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (module_id, groupe_id)
);

-- (8) salles
CREATE TABLE IF NOT EXISTS salles (
  code VARCHAR(50) PRIMARY KEY,
  nom VARCHAR(150) NOT NULL,
  type VARCHAR(30) NOT NULL DEFAULT 'TD',
  capacite INTEGER NOT NULL DEFAULT 30 CHECK (capacite > 0),
  batiment VARCHAR(100),
  statut VARCHAR(30) NOT NULL DEFAULT 'DISPONIBLE' CHECK (statut IN ('DISPONIBLE', 'MAINTENANCE', 'INDISPONIBLE')),
  equipements JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- (9) emplois_du_temps
CREATE TABLE IF NOT EXISTS emplois_du_temps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(50) NOT NULL UNIQUE,
  semestre VARCHAR(30) NOT NULL,
  periode VARCHAR(20) NOT NULL DEFAULT 'AUTOMNE',
  annee_universitaire VARCHAR(20) NOT NULL DEFAULT '2025-2026',
  departement_id UUID NOT NULL REFERENCES departements(id) ON DELETE CASCADE,
  section_id UUID REFERENCES sections(id) ON DELETE CASCADE,
  cree_par UUID REFERENCES utilisateurs(id) ON DELETE SET NULL,
  publie_par UUID REFERENCES utilisateurs(id) ON DELETE SET NULL,
  replaces_edt_id UUID REFERENCES emplois_du_temps(id) ON DELETE SET NULL,
  statut VARCHAR(30) NOT NULL DEFAULT 'BROUILLON' CHECK (statut IN ('BROUILLON', 'PUBLIE', 'ARCHIVE')),
  date_debut DATE,
  date_fin DATE,
  date_publication TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE emplois_du_temps ADD COLUMN IF NOT EXISTS periode VARCHAR(20) NOT NULL DEFAULT 'AUTOMNE';
ALTER TABLE emplois_du_temps ADD COLUMN IF NOT EXISTS section_id UUID REFERENCES sections(id) ON DELETE CASCADE;
ALTER TABLE emplois_du_temps ADD COLUMN IF NOT EXISTS publie_par UUID REFERENCES utilisateurs(id) ON DELETE SET NULL;
ALTER TABLE emplois_du_temps ADD COLUMN IF NOT EXISTS date_debut DATE;
ALTER TABLE emplois_du_temps ADD COLUMN IF NOT EXISTS date_fin DATE;
ALTER TABLE emplois_du_temps ADD COLUMN IF NOT EXISTS replaces_edt_id UUID REFERENCES emplois_du_temps(id) ON DELETE SET NULL;

-- (10) seances (weekly template per section; groupe_id NULL for section-wide CM)
CREATE TABLE IF NOT EXISTS seances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  emploi_du_temps_id UUID NOT NULL REFERENCES emplois_du_temps(id) ON DELETE CASCADE,
  section_id UUID REFERENCES sections(id) ON DELETE CASCADE,
  module_id UUID NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
  groupe_id UUID REFERENCES groupes(id) ON DELETE CASCADE,
  enseignant_id UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE RESTRICT,
  salle_code VARCHAR(50) NOT NULL REFERENCES salles(code) ON UPDATE CASCADE ON DELETE RESTRICT,
  type seance_type_enum NOT NULL,
  statut seance_statut_enum NOT NULL DEFAULT 'BROUILLON',
  jour_semaine VARCHAR(20) NOT NULL,
  creneau_horaire VARCHAR(30) NOT NULL,
  heure_debut VARCHAR(10),
  heure_fin VARCHAR(10),
  date_seance DATE,
  r13_verifie BOOLEAN NOT NULL DEFAULT TRUE,
  qr_actif BOOLEAN NOT NULL DEFAULT FALSE,
  archivee BOOLEAN NOT NULL DEFAULT FALSE,
  motif_annulation TEXT,
  seance_origine_id UUID REFERENCES seances(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE seances ALTER COLUMN groupe_id DROP NOT NULL;
ALTER TABLE seances ADD COLUMN IF NOT EXISTS section_id UUID REFERENCES sections(id) ON DELETE CASCADE;
ALTER TABLE seances ADD COLUMN IF NOT EXISTS heure_debut VARCHAR(10);
ALTER TABLE seances ADD COLUMN IF NOT EXISTS heure_fin VARCHAR(10);
ALTER TABLE seances ADD COLUMN IF NOT EXISTS r13_verifie BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE seances ADD COLUMN IF NOT EXISTS qr_actif BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE seances ADD COLUMN IF NOT EXISTS archivee BOOLEAN NOT NULL DEFAULT FALSE;

-- (10b) seance_occurrences (dated semester instances for attendance & semester view)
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

-- (10c) demandes_rattrapage (Workflow W4: Teacher absence + makeup/replacement)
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

-- (11) sessions_qr
CREATE TABLE IF NOT EXISTS sessions_qr (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seance_id UUID NOT NULL REFERENCES seances(id) ON DELETE CASCADE,
  occurrence_id UUID REFERENCES seance_occurrences(id) ON DELETE SET NULL,
  enseignant_id UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  nonce_secret TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  demarre_a TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expire_a TIMESTAMPTZ NOT NULL,
  cloture_a TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE sessions_qr ADD COLUMN IF NOT EXISTS occurrence_id UUID REFERENCES seance_occurrences(id) ON DELETE SET NULL;

-- (12) presences
CREATE TABLE IF NOT EXISTS presences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seance_id UUID NOT NULL REFERENCES seances(id) ON DELETE CASCADE,
  occurrence_id UUID REFERENCES seance_occurrences(id) ON DELETE SET NULL,
  etudiant_id UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  statut presence_statut_enum NOT NULL DEFAULT 'ABSENT',
  mode presence_mode_enum NOT NULL DEFAULT 'WEB',
  session_qr_id UUID REFERENCES sessions_qr(id) ON DELETE SET NULL,
  horodatage TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  marque_par UUID REFERENCES utilisateurs(id) ON DELETE SET NULL,
  remarque TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE presences ADD COLUMN IF NOT EXISTS occurrence_id UUID REFERENCES seance_occurrences(id) ON DELETE SET NULL;

-- (13) justificatifs
CREATE TABLE IF NOT EXISTS justificatifs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  presence_id UUID NOT NULL REFERENCES presences(id) ON DELETE CASCADE,
  etudiant_id UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  motif TEXT NOT NULL,
  fichier_path TEXT NOT NULL,
  fichier_nom VARCHAR(255),
  fichier_mime VARCHAR(100),
  statut justificatif_statut_enum NOT NULL DEFAULT 'EN_ATTENTE',
  traite_par UUID REFERENCES utilisateurs(id) ON DELETE SET NULL,
  commentaire_decision TEXT,
  soumis_a TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  traite_a TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- (14) decisions_exclusion
CREATE TABLE IF NOT EXISTS decisions_exclusion (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  etudiant_id UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  module_id UUID NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
  taux_absence_pct NUMERIC(5, 2) DEFAULT 0 CHECK (taux_absence_pct >= 0 AND taux_absence_pct <= 100),
  nb_absences_non_justifiees INTEGER NOT NULL DEFAULT 0,
  nb_absences_justifiees INTEGER NOT NULL DEFAULT 0,
  nb_absences_totales INTEGER NOT NULL DEFAULT 0,
  nb_total_seances INTEGER NOT NULL DEFAULT 0,
  motif_depassement VARCHAR(40),
  statut exclusion_statut_enum NOT NULL DEFAULT 'EN_ATTENTE_CHEF',
  proposee_par UUID REFERENCES utilisateurs(id) ON DELETE SET NULL,
  validee_par UUID REFERENCES utilisateurs(id) ON DELETE SET NULL,
  motif TEXT,
  commentaire_decision TEXT,
  pdf_verification_code VARCHAR(64) UNIQUE,
  progres_synced BOOLEAN NOT NULL DEFAULT FALSE,
  date_proposition TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  date_decision TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- (15) ressources
CREATE TABLE IF NOT EXISTS ressources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id UUID NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
  enseignant_id UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  titre VARCHAR(255) NOT NULL,
  description TEXT,
  type_ressource VARCHAR(50) NOT NULL DEFAULT 'COURS',
  version_courante INTEGER NOT NULL DEFAULT 1,
  visibilite VARCHAR(30) NOT NULL DEFAULT 'PUBLIEE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- (16) ressource_versions
CREATE TABLE IF NOT EXISTS ressource_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ressource_id UUID NOT NULL REFERENCES ressources(id) ON DELETE CASCADE,
  numero_version INTEGER NOT NULL CHECK (numero_version > 0),
  fichier_path TEXT NOT NULL,
  fichier_nom VARCHAR(255) NOT NULL,
  fichier_mime VARCHAR(100),
  taille_octets BIGINT,
  checksum_sha256 VARCHAR(64),
  note_version TEXT,
  televerse_par UUID REFERENCES utilisateurs(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (ressource_id, numero_version)
);

-- (17) audit_logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  acteur_id UUID REFERENCES utilisateurs(id) ON DELETE SET NULL,
  acteur_role role_enum,
  action VARCHAR(100) NOT NULL,
  entite_type VARCHAR(100) NOT NULL,
  entite_id TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_adresse VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- (18) notifications
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  destinataire_id UUID NOT NULL REFERENCES utilisateurs(id) ON DELETE CASCADE,
  titre VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  type VARCHAR(50) DEFAULT 'SYSTEME',
  severite notification_severite_enum NOT NULL DEFAULT 'INFO',
  lue BOOLEAN NOT NULL DEFAULT FALSE,
  lien_action TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  lue_a TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS type VARCHAR(50) DEFAULT 'SYSTEME';

-- 5. Mandatory Partial Composite Unique Indexes on seances & emplois_du_temps
DROP INDEX IF EXISTS uq_edt_section_semestre_brouillon;
CREATE UNIQUE INDEX IF NOT EXISTS uq_edt_section_semestre_brouillon
  ON emplois_du_temps (section_id, LOWER(semestre), annee_universitaire)
  WHERE statut = 'BROUILLON' AND section_id IS NOT NULL;

DROP INDEX IF EXISTS uq_edt_section_semestre_publie;
CREATE UNIQUE INDEX IF NOT EXISTS uq_edt_section_semestre_publie
  ON emplois_du_temps (section_id, LOWER(semestre), annee_universitaire)
  WHERE statut = 'PUBLIE' AND section_id IS NOT NULL;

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

-- 6. Mandatory & Useful Performance Indexes
CREATE INDEX IF NOT EXISTS idx_audit_logs_entite
  ON audit_logs (entite_type, entite_id);

CREATE INDEX IF NOT EXISTS idx_notifications_destinataire_lue
  ON notifications (destinataire_id, lue);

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

CREATE INDEX IF NOT EXISTS idx_utilisateurs_role
  ON utilisateurs (role);

CREATE INDEX IF NOT EXISTS idx_seances_edt
  ON seances (emploi_du_temps_id);

CREATE INDEX IF NOT EXISTS idx_justificatifs_statut
  ON justificatifs (statut);

CREATE INDEX IF NOT EXISTS idx_decisions_exclusion_statut
  ON decisions_exclusion (statut);

-- 7. Automatic updated_at Triggers (idempotent)
DROP TRIGGER IF EXISTS trg_utilisateurs_updated_at ON utilisateurs;
CREATE TRIGGER trg_utilisateurs_updated_at
  BEFORE UPDATE ON utilisateurs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_emplois_du_temps_updated_at ON emplois_du_temps;
CREATE TRIGGER trg_emplois_du_temps_updated_at
  BEFORE UPDATE ON emplois_du_temps
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_seances_updated_at ON seances;
CREATE TRIGGER trg_seances_updated_at
  BEFORE UPDATE ON seances
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_presences_updated_at ON presences;
CREATE TRIGGER trg_presences_updated_at
  BEFORE UPDATE ON presences
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_justificatifs_updated_at ON justificatifs;
CREATE TRIGGER trg_justificatifs_updated_at
  BEFORE UPDATE ON justificatifs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_decisions_exclusion_updated_at ON decisions_exclusion;
CREATE TRIGGER trg_decisions_exclusion_updated_at
  BEFORE UPDATE ON decisions_exclusion
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_ressources_updated_at ON ressources;
CREATE TRIGGER trg_ressources_updated_at
  BEFORE UPDATE ON ressources
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_demandes_rattrapage_updated_at ON demandes_rattrapage;
CREATE TRIGGER trg_demandes_rattrapage_updated_at
  BEFORE UPDATE ON demandes_rattrapage
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
