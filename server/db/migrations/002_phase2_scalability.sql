-- Space Builds PostgreSQL Production Schema (Migration 002)
-- Adds targeted query indexes, pagination indexes, and optimistic concurrency columns.
-- Safe to run idempotently.

-- Optimistic concurrency & timestamp tracking for table-backed entities
ALTER TABLE sb_orders ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 1;
ALTER TABLE sb_customers ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 1;
ALTER TABLE sb_saved_builds ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 1;
ALTER TABLE sb_referral_ledger ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 1;
ALTER TABLE sb_referral_ledger ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Targeted order lookup & pagination indexes
CREATE INDEX IF NOT EXISTS idx_sb_orders_customer_id ON sb_orders (customer_id);
CREATE INDEX IF NOT EXISTS idx_sb_orders_status_created ON sb_orders (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sb_orders_created_order ON sb_orders (created_at DESC, order_number DESC);
CREATE INDEX IF NOT EXISTS idx_sb_orders_number_lower ON sb_orders (LOWER(order_number));

-- Targeted customer lookup & pagination indexes
CREATE INDEX IF NOT EXISTS idx_sb_customers_email_lower ON sb_customers (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_sb_customers_referral_upper ON sb_customers (UPPER(referral_code));
CREATE INDEX IF NOT EXISTS idx_sb_customers_created ON sb_customers (created_at DESC);

-- Saved builds lookup & public community gallery indexes
CREATE INDEX IF NOT EXISTS idx_sb_saved_builds_share_token ON sb_saved_builds ((payload->>'shareToken'));
CREATE INDEX IF NOT EXISTS idx_sb_saved_builds_public ON sb_saved_builds (updated_at DESC)
  WHERE COALESCE((payload->>'isPublic')::boolean, false) = true;
CREATE INDEX IF NOT EXISTS idx_sb_saved_builds_slug ON sb_saved_builds ((payload->>'buildSlug'));

-- Referral ledger lookup & pagination indexes
CREATE INDEX IF NOT EXISTS idx_sb_referral_ledger_referrer ON sb_referral_ledger (referrer_customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sb_referral_ledger_status_created ON sb_referral_ledger (status, created_at DESC);

-- Active password reset token lookup index
CREATE INDEX IF NOT EXISTS idx_sb_reset_customer_active ON sb_password_reset_tokens (customer_id, LOWER(email))
  WHERE consumed_at IS NULL;
