-- Space Builds PostgreSQL Production Schema (Migration 001)
-- Safe to run idempotently via CREATE TABLE IF NOT EXISTS.

CREATE TABLE IF NOT EXISTS sb_store_documents (
  doc_key TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  version BIGINT NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sb_orders (
  order_number TEXT PRIMARY KEY,
  customer_id TEXT,
  customer_email TEXT NOT NULL,
  status TEXT NOT NULL,
  payment_status TEXT NOT NULL DEFAULT 'pending_payment',
  payment_provider TEXT NOT NULL DEFAULT 'manual_demo',
  payment_session_id TEXT,
  grand_total_display NUMERIC(14, 2) NOT NULL,
  currency_code TEXT NOT NULL,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sb_orders_customer_email ON sb_orders (LOWER(customer_email));
CREATE INDEX IF NOT EXISTS idx_sb_orders_payment_session ON sb_orders (payment_session_id);

CREATE TABLE IF NOT EXISTS sb_customers (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  referral_code TEXT NOT NULL UNIQUE,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sb_password_reset_tokens (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES sb_customers(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sb_reset_email ON sb_password_reset_tokens (LOWER(email));

CREATE TABLE IF NOT EXISTS sb_webhook_events (
  event_id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  event_type TEXT NOT NULL,
  order_number TEXT,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sb_saved_builds (
  id TEXT PRIMARY KEY,
  customer_id TEXT,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sb_saved_builds_customer ON sb_saved_builds (customer_id);

CREATE TABLE IF NOT EXISTS sb_referral_ledger (
  id TEXT PRIMARY KEY,
  referrer_customer_id TEXT NOT NULL,
  order_number TEXT NOT NULL,
  order_total_usd NUMERIC(14, 2) NOT NULL,
  commission_usd NUMERIC(14, 2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_hold',
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sb_referral_ledger_order ON sb_referral_ledger (order_number);

CREATE TABLE IF NOT EXISTS sb_sessions (
  token_hash TEXT PRIMARY KEY,
  sub TEXT NOT NULL,
  role TEXT NOT NULL,
  email TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sb_sessions_expires ON sb_sessions (expires_at);

CREATE SEQUENCE IF NOT EXISTS sb_order_seq START WITH 2000 INCREMENT BY 1;
