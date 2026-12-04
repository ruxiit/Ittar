-- ============================================================================
-- Project Ittar (UBMA PUI R2) — Incremental Migration v4 (Idempotent)
-- Switches absence rules from percentage rates to Algerian university rules:
--   - Max 3 unjustified absences (ABSENT) OR max 5 total absences (ABSENT + JUSTIFIE)
--   - 2-stage referral: Auto-refer to Chef de Département (N1) -> Escalate to Doyen (N2)
-- ============================================================================

-- 1. Extend exclusion_statut_enum with Chef review (EN_ATTENTE_CHEF) & Cleared (EXONERE)
ALTER TYPE exclusion_statut_enum ADD VALUE IF NOT EXISTS 'EN_ATTENTE_CHEF';
ALTER TYPE exclusion_statut_enum ADD VALUE IF NOT EXISTS 'EXONERE';

-- 2. Add integer absence limit columns on modules (3 unjustified / 5 total)
ALTER TABLE modules
  ADD COLUMN IF NOT EXISTS max_absences_non_justifiees INTEGER NOT NULL DEFAULT 3 CHECK (max_absences_non_justifiees >= 1),
  ADD COLUMN IF NOT EXISTS max_absences_totales INTEGER NOT NULL DEFAULT 5 CHECK (max_absences_totales >= 1);

-- 3. Add absence breakdown counters & verification fields on decisions_exclusion and relax legacy taux_absence_pct
ALTER TABLE decisions_exclusion
  ADD COLUMN IF NOT EXISTS nb_absences_justifiees INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS nb_absences_totales INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS motif_depassement VARCHAR(40),
  ADD COLUMN IF NOT EXISTS pdf_verification_code VARCHAR(64) UNIQUE,
  ADD COLUMN IF NOT EXISTS progres_synced BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE decisions_exclusion
  ALTER COLUMN taux_absence_pct SET DEFAULT 0,
  ALTER COLUMN taux_absence_pct DROP NOT NULL;

-- 4. Index pending Chef de Département referrals cleanly
CREATE INDEX IF NOT EXISTS idx_decisions_exclusion_etudiant_module
  ON decisions_exclusion (etudiant_id, module_id, statut);

-- 5. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
