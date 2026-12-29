-- Phase 3: Customer Privacy, Authentication & Production Hardening
-- Idempotent migration adding immutable admin audit log, session revocation
-- index, and guest order tracking token hash column.

ALTER TABLE sb_orders
  ADD COLUMN IF NOT EXISTS tracking_token_hash TEXT;

CREATE INDEX IF NOT EXISTS idx_sb_orders_tracking_token_hash
  ON sb_orders (tracking_token_hash)
  WHERE tracking_token_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_sb_sessions_sub_role
  ON sb_sessions (sub, role);

CREATE TABLE IF NOT EXISTS sb_admin_audit_logs (
  id TEXT PRIMARY KEY,
  actor_sub TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  actor_email TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  before_json JSONB,
  after_json JSONB,
  metadata JSONB,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sb_audit_created
  ON sb_admin_audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sb_audit_action
  ON sb_admin_audit_logs (action, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sb_audit_target
  ON sb_admin_audit_logs (target_type, target_id, created_at DESC);
