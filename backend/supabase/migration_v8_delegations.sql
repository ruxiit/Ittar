-- Migration v8: Role R2_ADJOINT & N2 -> R2 permission delegation with actor traceability
-- Safe/idempotent script for PostgreSQL / Supabase.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'role_enum') THEN
    ALTER TYPE role_enum ADD VALUE IF NOT EXISTS 'R2_ADJOINT';
  END IF;
END
$$;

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
  ON delegations(delegatee_id, active);

ALTER TABLE audit_logs
  ADD COLUMN IF NOT EXISTS acteur_role VARCHAR(40);
