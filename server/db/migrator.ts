import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Pool, type PoolClient } from 'pg';

export interface MigrationDefinition {
  version: string;
  name: string;
  sql: string;
  checksum: string;
}

export interface MigrationRunResult {
  applied: string[];
  skipped: string[];
}

export interface MigrationStatusResult {
  applied: Array<{ version: string; name: string; appliedAt: string }>;
  pending: string[];
}

// Stable advisory lock ID dedicated to Space Builds schema migrations
const MIGRATION_LOCK_KEY = 927410823;

const EMBEDDED_MIGRATIONS: Array<{ version: string; name: string; sql: string }> = [
  {
    version: '001',
    name: '001_init.sql',
    sql: `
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
`,
  },
  {
    version: '002',
    name: '002_phase2_scalability.sql',
    sql: `
ALTER TABLE sb_orders ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 1;
ALTER TABLE sb_customers ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 1;
ALTER TABLE sb_saved_builds ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 1;
ALTER TABLE sb_referral_ledger ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 1;
ALTER TABLE sb_referral_ledger ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_sb_orders_customer_id ON sb_orders (customer_id);
CREATE INDEX IF NOT EXISTS idx_sb_orders_status_created ON sb_orders (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sb_orders_created_order ON sb_orders (created_at DESC, order_number DESC);
CREATE INDEX IF NOT EXISTS idx_sb_orders_number_lower ON sb_orders (LOWER(order_number));

CREATE INDEX IF NOT EXISTS idx_sb_customers_email_lower ON sb_customers (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_sb_customers_referral_upper ON sb_customers (UPPER(referral_code));
CREATE INDEX IF NOT EXISTS idx_sb_customers_created ON sb_customers (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sb_saved_builds_share_token ON sb_saved_builds ((payload->>'shareToken'));
CREATE INDEX IF NOT EXISTS idx_sb_saved_builds_public ON sb_saved_builds (updated_at DESC)
  WHERE COALESCE((payload->>'isPublic')::boolean, false) = true;
CREATE INDEX IF NOT EXISTS idx_sb_saved_builds_slug ON sb_saved_builds ((payload->>'buildSlug'));

CREATE INDEX IF NOT EXISTS idx_sb_referral_ledger_referrer ON sb_referral_ledger (referrer_customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sb_referral_ledger_status_created ON sb_referral_ledger (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sb_reset_customer_active ON sb_password_reset_tokens (customer_id, LOWER(email))
  WHERE consumed_at IS NULL;
`,
  },
  {
    version: '003',
    name: '003_phase3_security.sql',
    sql: `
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
`,
  },
  {
    version: '004',
    name: '004_phase4_stripe_payments.sql',
    sql: `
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
`,
  },
  {
    version: '005',
    name: '005_phase5_inventory_shipping_orders.sql',
    sql: `
CREATE TABLE IF NOT EXISTS sb_inventory_items (
  sku TEXT PRIMARY KEY,
  on_hand_qty INTEGER NOT NULL CHECK (on_hand_qty >= 0),
  reserved_qty INTEGER NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sb_stock_reservations (
  id TEXT PRIMARY KEY,
  order_number TEXT NOT NULL,
  sku TEXT NOT NULL,
  qty INTEGER NOT NULL CHECK (qty > 0),
  status TEXT NOT NULL DEFAULT 'active',
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sb_stock_reservations_order_status
  ON sb_stock_reservations (order_number, status);

CREATE INDEX IF NOT EXISTS idx_sb_stock_reservations_status_expires
  ON sb_stock_reservations (status, expires_at)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_sb_stock_reservations_sku_status
  ON sb_stock_reservations (sku, status);

CREATE TABLE IF NOT EXISTS sb_inventory_adjustments (
  id TEXT PRIMARY KEY,
  sku TEXT NOT NULL,
  delta_qty INTEGER NOT NULL,
  reserved_delta INTEGER NOT NULL DEFAULT 0,
  previous_on_hand INTEGER NOT NULL,
  new_on_hand INTEGER NOT NULL,
  reason TEXT NOT NULL,
  order_number TEXT,
  actor TEXT,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sb_inventory_adjustments_sku_created
  ON sb_inventory_adjustments (sku, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sb_inventory_adjustments_created
  ON sb_inventory_adjustments (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sb_orders_fulfillment_status_created
  ON sb_orders ((COALESCE(payload->>'fulfillmentStatus', status)), created_at DESC);
`,
  },
  {
    version: '006',
    name: '006_phase6_whitelabel_media.sql',
    sql: `
CREATE TABLE IF NOT EXISTS sb_media_assets (
  id TEXT PRIMARY KEY,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'image/webp',
  width INTEGER NOT NULL DEFAULT 0,
  height INTEGER NOT NULL DEFAULT 0,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  alt_text TEXT NOT NULL DEFAULT '',
  data_base64 TEXT NOT NULL,
  thumb_base64 TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sb_media_assets_created
  ON sb_media_assets (created_at DESC);
`,
  },
];

function computeChecksum(sql: string): string {
  return crypto.createHash('sha256').update(sql.trim(), 'utf8').digest('hex');
}

export function loadMigrationsFromDisk(migrationsDir?: string): MigrationDefinition[] {
  const dir = migrationsDir || path.resolve(process.cwd(), 'server/db/migrations');
  if (!fs.existsSync(dir)) {
    return EMBEDDED_MIGRATIONS.map((m) => ({
      ...m,
      checksum: computeChecksum(m.sql),
    }));
  }

  const files = fs
    .readdirSync(dir)
    .filter((f) => /^\d+_[a-zA-Z0-9_-]+\.sql$/.test(f))
    .sort((a, b) => a.localeCompare(b));

  if (files.length === 0) {
    return EMBEDDED_MIGRATIONS.map((m) => ({
      ...m,
      checksum: computeChecksum(m.sql),
    }));
  }

  return files.map((file) => {
    const version = file.split('_')[0];
    const sql = fs.readFileSync(path.join(dir, file), 'utf-8');
    return {
      version,
      name: file,
      sql,
      checksum: computeChecksum(sql),
    };
  });
}

async function ensureMigrationsTable(client: PoolClient): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      checksum TEXT NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

export async function runMigrations(
  pool: Pick<Pool, 'connect'>,
  options: { migrationsDir?: string; migrations?: MigrationDefinition[] } = {}
): Promise<MigrationRunResult> {
  const migrations = options.migrations || loadMigrationsFromDisk(options.migrationsDir);
  const client = await pool.connect();
  const applied: string[] = [];
  const skipped: string[] = [];

  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [MIGRATION_LOCK_KEY]);
    await ensureMigrationsTable(client);

    const existingRes = await client.query<{
      version: string;
      name: string;
      checksum: string;
    }>('SELECT version, name, checksum FROM schema_migrations ORDER BY version ASC');

    const existingByVersion = new Map(existingRes.rows.map((r) => [r.version, r]));

    for (const migration of migrations) {
      const existing = existingByVersion.get(migration.version);
      if (existing) {
        if (existing.checksum && existing.checksum !== migration.checksum) {
          console.warn(
            `[migrations] Warning: applied migration ${migration.name} checksum differs from local file.`
          );
        }
        skipped.push(migration.name);
        continue;
      }

      await client.query(migration.sql);
      await client.query(
        `INSERT INTO schema_migrations (version, name, checksum, applied_at)
         VALUES ($1, $2, $3, NOW())`,
        [migration.version, migration.name, migration.checksum]
      );
      applied.push(migration.name);
    }

    await client.query('COMMIT');
    return { applied, skipped };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function getMigrationStatus(
  pool: Pick<Pool, 'connect'>,
  options: { migrationsDir?: string; migrations?: MigrationDefinition[] } = {}
): Promise<MigrationStatusResult> {
  const migrations = options.migrations || loadMigrationsFromDisk(options.migrationsDir);
  const client = await pool.connect();

  try {
    await ensureMigrationsTable(client);
    const existingRes = await client.query<{
      version: string;
      name: string;
      applied_at: Date | string;
    }>('SELECT version, name, applied_at FROM schema_migrations ORDER BY version ASC');

    const appliedSet = new Set(existingRes.rows.map((r) => r.version));
    return {
      applied: existingRes.rows.map((r) => ({
        version: r.version,
        name: r.name,
        appliedAt:
          r.applied_at instanceof Date ? r.applied_at.toISOString() : String(r.applied_at),
      })),
      pending: migrations.filter((m) => !appliedSet.has(m.version)).map((m) => m.name),
    };
  } finally {
    client.release();
  }
}

async function runCli(): Promise<void> {
  const connectionString = (process.env.DATABASE_URL || process.env.POSTGRES_URL || '').trim();
  if (!connectionString) {
    console.error('[migrations] DATABASE_URL (or POSTGRES_URL) is required to run migrations.');
    process.exit(1);
  }
  const statusOnly = process.argv.includes('--status');
  const useInsecureSsl = process.env.PGSSL_REJECT_UNAUTHORIZED === 'false';
  const pool = new Pool({
    connectionString,
    ...(useInsecureSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    max: 2,
    connectionTimeoutMillis: 10_000,
  });

  try {
    if (statusOnly) {
      const status = await getMigrationStatus(pool);
      console.log(JSON.stringify(status, null, 2));
      return;
    }
    const result = await runMigrations(pool);
    console.log(
      `[migrations] Done. Applied: ${result.applied.length ? result.applied.join(', ') : 'none'}. Skipped: ${result.skipped.length}.`
    );
  } finally {
    await pool.end();
  }
}

const invokedDirectly =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  runCli().catch((err) => {
    console.error('[migrations] Failed:', err);
    process.exit(1);
  });
}
