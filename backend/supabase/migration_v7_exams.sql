-- ============================================================================
-- Project Ittar (UBMA PUI R2) — Incremental Migration v7 (Idempotent)
-- Adds support for Automated University Exam Schedule Generator:
--   1. Unavailable dates on professors (`utilisateurs`) and rooms (`salles`)
--   2. Default amphitheatre & student count on `sections` and `groupes`
--   3. Duration & required amphitheatre on `modules`
--   4. Persisted `exam_schedules` table for generated exam timetables
-- ============================================================================

ALTER TABLE utilisateurs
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
  ADD COLUMN IF NOT EXISTS duration_minutes INTEGER NOT NULL DEFAULT 90,
  ADD COLUMN IF NOT EXISTS required_amphi_id VARCHAR(50);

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

CREATE INDEX IF NOT EXISTS idx_exam_schedules_dept ON exam_schedules (departement_id, created_at DESC);

NOTIFY pgrst, 'reload schema';
