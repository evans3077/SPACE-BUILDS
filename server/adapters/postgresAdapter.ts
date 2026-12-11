import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import type { SpaceBuildsDatabase, StoreRepository } from './types';

const SNAPSHOT_DOC_KEY = 'primary_store';

const EMBEDDED_INIT_SCHEMA_SQL = `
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

CREATE SEQUENCE IF NOT EXISTS sb_order_seq START WITH 2000 INCREMENT BY 1;
`;

export class PostgresStoreAdapter implements StoreRepository {
  public readonly adapterName = 'postgres' as const;
  public readonly isPersistent = true;

  private readonly pool: Pool;
  private readonly createSeed: () => SpaceBuildsDatabase;
  private readonly normalizeLoaded: (raw: SpaceBuildsDatabase) => SpaceBuildsDatabase;
  private cache: SpaceBuildsDatabase | null = null;
  private initialized = false;

  constructor(options: {
    connectionString: string;
    createSeed: () => SpaceBuildsDatabase;
    normalizeLoaded: (raw: SpaceBuildsDatabase) => SpaceBuildsDatabase;
  }) {
    const useInsecureSsl = process.env.PGSSL_REJECT_UNAUTHORIZED === 'false';
    this.pool = new Pool({
      connectionString: options.connectionString,
      ...(useInsecureSsl ? { ssl: { rejectUnauthorized: false } } : {}),
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
    this.createSeed = options.createSeed;
    this.normalizeLoaded = options.normalizeLoaded;
  }

  async init(): Promise<void> {
    if (this.initialized) return;

    const migrationPath = path.resolve(process.cwd(), 'server/db/migrations/001_init.sql');
    const sql = fs.existsSync(migrationPath)
      ? fs.readFileSync(migrationPath, 'utf-8')
      : EMBEDDED_INIT_SCHEMA_SQL;
    await this.pool.query(sql);

    const res = await this.pool.query<{ payload: SpaceBuildsDatabase }>(
      'SELECT payload FROM sb_store_documents WHERE doc_key = $1',
      [SNAPSHOT_DOC_KEY]
    );

    if (res.rows.length > 0 && res.rows[0].payload) {
      this.cache = this.normalizeLoaded(res.rows[0].payload);
    } else {
      const seeded = this.createSeed();
      await this.pool.query(
        `INSERT INTO sb_store_documents (doc_key, payload, version, updated_at)
         VALUES ($1, $2::jsonb, 1, NOW())
         ON CONFLICT (doc_key) DO NOTHING`,
        [SNAPSHOT_DOC_KEY, JSON.stringify(seeded)]
      );
      const afterInsert = await this.pool.query<{ payload: SpaceBuildsDatabase }>(
        'SELECT payload FROM sb_store_documents WHERE doc_key = $1',
        [SNAPSHOT_DOC_KEY]
      );
      this.cache = this.normalizeLoaded(afterInsert.rows[0]?.payload || seeded);
    }

    this.initialized = true;
  }

  getSnapshot(): SpaceBuildsDatabase {
    if (!this.cache) {
      throw new Error(
        'PostgresStoreAdapter has not finished initializing. Call await repository.init() at startup.'
      );
    }
    return this.cache;
  }

  async saveSnapshot(db: SpaceBuildsDatabase): Promise<void> {
    this.cache = db;
    await this.pool.query(
      `INSERT INTO sb_store_documents (doc_key, payload, version, updated_at)
       VALUES ($1, $2::jsonb, 1, NOW())
       ON CONFLICT (doc_key) DO UPDATE
       SET payload = EXCLUDED.payload,
           version = sb_store_documents.version + 1,
           updated_at = NOW()`,
      [SNAPSHOT_DOC_KEY, JSON.stringify(db)]
    );
  }

  async mutate<T>(fn: (db: SpaceBuildsDatabase) => T | Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const row = await client.query<{ payload: SpaceBuildsDatabase }>(
        'SELECT payload FROM sb_store_documents WHERE doc_key = $1 FOR UPDATE',
        [SNAPSHOT_DOC_KEY]
      );
      const current = row.rows[0]?.payload
        ? this.normalizeLoaded(row.rows[0].payload)
        : this.createSeed();
      const result = await fn(current);
      await client.query(
        `INSERT INTO sb_store_documents (doc_key, payload, version, updated_at)
         VALUES ($1, $2::jsonb, 1, NOW())
         ON CONFLICT (doc_key) DO UPDATE
         SET payload = EXCLUDED.payload,
             version = sb_store_documents.version + 1,
             updated_at = NOW()`,
        [SNAPSHOT_DOC_KEY, JSON.stringify(current)]
      );
      await client.query('COMMIT');
      this.cache = current;
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  nextOrderNumber(db: SpaceBuildsDatabase): string {
    const year = new Date().getFullYear();
    const existingMax = db.orders.reduce((max, o) => {
      const match = o.orderNumber.match(/^SB-\d{4}-(\d+)$/);
      return match ? Math.max(max, Number(match[1])) : max;
    }, 1042);
    const seq = Math.max(db.orderSequence ?? 1042, existingMax) + 1;
    db.orderSequence = seq;
    return `SB-${year}-${seq}`;
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}
