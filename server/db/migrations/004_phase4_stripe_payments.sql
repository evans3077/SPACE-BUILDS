-- Phase 4: Stripe-Only Production Payments, Recoverable Webhooks, Refunds & Disputes
-- Idempotent migration safe to run on existing or freshly initialized PostgreSQL databases.

ALTER TABLE sb_webhook_events
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'processed',
  ADD COLUMN IF NOT EXISTS attempts INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS last_error TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_sb_webhook_events_status
  ON sb_webhook_events (status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_sb_orders_payment_session
  ON sb_orders (payment_session_id)
  WHERE payment_session_id IS NOT NULL;
