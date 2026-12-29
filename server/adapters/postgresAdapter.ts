import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import type { PoolClient } from 'pg';
import type { Order, ReferralLedgerEntry, SavedBuild } from '../../src/types';
import type {
  CustomerRecord,
  PasswordResetRecord,
  ProcessedWebhookEvent,
  SessionRecord,
  SpaceBuildsDatabase,
  StoreRepository,
} from './types';

const SNAPSHOT_DOC_KEY = 'primary_store';

// Entities that are stored in dedicated relational tables instead of the
// single config document. These are the unbounded, high-write collections:
// orders and customers grow without limit, and password reset tokens + webhook
// events are append-only operational data. Keeping them out of the config blob
// means a config write (theme edit, product edit) never rewrites order history.
const TABLE_BACKED_KEYS = [
  'orders',
  'customers',
  'savedBuilds',
  'referralLedger',
  'passwordResetTokens',
  'processedWebhookEvents',
] as const;

interface EntityState {
  orders: Order[];
  customers: CustomerRecord[];
  savedBuilds: SavedBuild[];
  referralLedger: ReferralLedgerEntry[];
  passwordResetTokens: PasswordResetRecord[];
  processedWebhookEvents: ProcessedWebhookEvent[];
}

function extractEntities(db: SpaceBuildsDatabase): EntityState {
  return {
    orders: Array.isArray(db.orders) ? db.orders : [],
    customers: Array.isArray(db.customers) ? db.customers : [],
    savedBuilds: Array.isArray(db.savedBuilds) ? db.savedBuilds : [],
    referralLedger: Array.isArray(db.referralLedger) ? db.referralLedger : [],
    passwordResetTokens: Array.isArray(db.passwordResetTokens) ? db.passwordResetTokens : [],
    processedWebhookEvents: Array.isArray(db.processedWebhookEvents)
      ? db.processedWebhookEvents
      : [],
  };
}

function stripTableBacked(db: SpaceBuildsDatabase): SpaceBuildsDatabase {
  const config: Record<string, unknown> = { ...db };
  for (const key of TABLE_BACKED_KEYS) {
    delete config[key];
  }
  return config as unknown as SpaceBuildsDatabase;
}

function cloneEntities(entities: EntityState): EntityState {
  return {
    orders: [...entities.orders],
    customers: [...entities.customers],
    savedBuilds: [...entities.savedBuilds],
    referralLedger: [...entities.referralLedger],
    passwordResetTokens: [...entities.passwordResetTokens],
    processedWebhookEvents: [...entities.processedWebhookEvents],
  };
}

function diffByKey<T>(
  before: T[],
  after: T[],
  key: (item: T) => string
): { upserts: T[]; deletes: string[] } {
  const beforeMap = new Map(before.map((item) => [key(item), item]));
  const afterKeys = new Set(after.map((item) => key(item)));
  const upserts: T[] = [];
  for (const item of after) {
    const prev = beforeMap.get(key(item));
    if (!prev || JSON.stringify(prev) !== JSON.stringify(item)) {
      upserts.push(item);
    }
  }
  const deletes = before.filter((item) => !afterKeys.has(key(item))).map(key);
  return { upserts, deletes };
}

async function upsertOrder(client: PoolClient, order: Order): Promise<void> {
  await client.query(
    `INSERT INTO sb_orders (
       order_number, customer_id, customer_email, status, payment_status,
       payment_provider, payment_session_id, grand_total_display, currency_code,
       payload, created_at, updated_at
     ) VALUES (
       $1, $2, $3, $4, COALESCE($5, 'pending_payment'), COALESCE($6, 'manual_demo'),
       $7, $8, $9, $10::jsonb,
       COALESCE($11::timestamptz, NOW()), NOW()
     )
     ON CONFLICT (order_number) DO UPDATE SET
       customer_id = EXCLUDED.customer_id,
       customer_email = EXCLUDED.customer_email,
       status = EXCLUDED.status,
       payment_status = EXCLUDED.payment_status,
       payment_provider = EXCLUDED.payment_provider,
       payment_session_id = EXCLUDED.payment_session_id,
       grand_total_display = EXCLUDED.grand_total_display,
       currency_code = EXCLUDED.currency_code,
       payload = EXCLUDED.payload,
       updated_at = NOW()`,
    [
      order.orderNumber,
      order.customerId ?? null,
      order.customerEmail,
      order.status,
      order.paymentStatus,
      order.paymentProvider,
      order.paymentSessionId ?? null,
      order.grandTotalDisplay,
      order.currencyCode,
      JSON.stringify(order),
      order.createdAt ?? null,
    ]
  );
}

async function upsertCustomer(client: PoolClient, record: CustomerRecord): Promise<void> {
  await client.query(
    `INSERT INTO sb_customers (id, email, referral_code, payload, created_at, updated_at)
     VALUES ($1, $2, $3, $4::jsonb, COALESCE($5::timestamptz, NOW()), NOW())
     ON CONFLICT (id) DO UPDATE SET
       email = EXCLUDED.email,
       referral_code = EXCLUDED.referral_code,
       payload = EXCLUDED.payload,
       updated_at = NOW()`,
    [record.id, record.email, record.referralCode, JSON.stringify(record), record.createdAt ?? null]
  );
}

async function insertResetToken(client: PoolClient, record: PasswordResetRecord): Promise<void> {
  await client.query(
    `INSERT INTO sb_password_reset_tokens
       (id, customer_id, email, token_hash, expires_at, consumed_at, created_at)
     VALUES ($1, $2, $3, $4, $5::timestamptz, $6::timestamptz, $7::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [
      record.id,
      record.customerId,
      record.email,
      record.tokenHash,
      record.expiresAt,
      record.consumedAt ?? null,
      record.createdAt,
    ]
  );
}

async function insertWebhookEventIgnore(
  client: PoolClient,
  event: ProcessedWebhookEvent
): Promise<void> {
  await client.query(
    `INSERT INTO sb_webhook_events (event_id, provider, event_type, order_number, processed_at)
     VALUES ($1, $2, $3, $4, $5::timestamptz)
     ON CONFLICT (event_id) DO NOTHING`,
    [event.eventId, event.provider, event.eventType, event.orderNumber ?? null, event.processedAt]
  );
}

async function upsertSavedBuild(client: PoolClient, record: SavedBuild): Promise<void> {
  await client.query(
    `INSERT INTO sb_saved_builds (id, customer_id, payload, updated_at)
     VALUES ($1, $2, $3::jsonb, COALESCE($4::timestamptz, NOW()))
     ON CONFLICT (id) DO UPDATE SET
       customer_id = EXCLUDED.customer_id,
       payload = EXCLUDED.payload,
       updated_at = EXCLUDED.updated_at`,
    [record.id, record.customerId ?? null, JSON.stringify(record), record.updatedAt ?? null]
  );
}

async function upsertReferralLedgerEntry(
  client: PoolClient,
  record: ReferralLedgerEntry
): Promise<void> {
  await client.query(
    `INSERT INTO sb_referral_ledger
       (id, referrer_customer_id, order_number, order_total_usd, commission_usd, status, payload, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, COALESCE($8::timestamptz, NOW()))
     ON CONFLICT (id) DO UPDATE SET
       referrer_customer_id = EXCLUDED.referrer_customer_id,
       order_number = EXCLUDED.order_number,
       order_total_usd = EXCLUDED.order_total_usd,
       commission_usd = EXCLUDED.commission_usd,
       status = EXCLUDED.status,
       payload = EXCLUDED.payload`,
    [
      record.id,
      record.referrerCustomerId,
      record.orderNumber,
      record.orderTotalUsd,
      record.commissionUsd,
      record.status,
      JSON.stringify(record),
      record.createdAt ?? null,
    ]
  );
}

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

    const client = await this.pool.connect();
    let config: SpaceBuildsDatabase | null = null;
    try {
      await client.query('BEGIN');
      const res = await client.query<{ payload: SpaceBuildsDatabase }>(
        'SELECT payload FROM sb_store_documents WHERE doc_key = $1',
        [SNAPSHOT_DOC_KEY]
      );

      if (res.rows.length > 0 && res.rows[0].payload) {
        const normalized = this.normalizeLoaded(res.rows[0].payload);
        const entities = extractEntities(normalized);
        config = stripTableBacked(normalized);
        await this.backfillEntities(client, entities);
        // Shrink the legacy document so it no longer carries order history.
        await this.upsertConfig(client, config);
      } else {
        const seeded = this.normalizeLoaded(this.createSeed());
        const entities = extractEntities(seeded);
        config = stripTableBacked(seeded);
        await this.backfillEntities(client, entities);
        await client.query(
          `INSERT INTO sb_store_documents (doc_key, payload, version, updated_at)
           VALUES ($1, $2::jsonb, 1, NOW())
           ON CONFLICT (doc_key) DO NOTHING`,
          [SNAPSHOT_DOC_KEY, JSON.stringify(config)]
        );
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }

    const entities = await this.loadEntities(this.pool);
    this.cache = { ...(config as SpaceBuildsDatabase), ...entities } as SpaceBuildsDatabase;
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
    const normalizedEntities = extractEntities(db);
    const safeDb = { ...db, ...normalizedEntities } as SpaceBuildsDatabase;
    await this.withTx(async (client) => {
      const beforeConfig = await this.loadConfigForUpdate(client);
      const beforeEntities = await this.loadEntities(client);
      await this.persistChanges(client, beforeConfig, beforeEntities, safeDb);
      return undefined;
    });
    this.cache = safeDb;
  }

  async mutate<T>(fn: (db: SpaceBuildsDatabase) => T | Promise<T>): Promise<T> {
    return this.withTx(async (client) => {
      const beforeConfig = await this.loadConfigForUpdate(client);
      const beforeEntities = await this.loadEntities(client);
      const beforeEntitiesSnapshot = cloneEntities(beforeEntities);
      const db = { ...beforeConfig, ...beforeEntities } as SpaceBuildsDatabase;
      const result = await fn(db);
      await this.persistChanges(client, beforeConfig, beforeEntitiesSnapshot, db);
      this.cache = db;
      return result;
    });
  }

  async nextOrderNumber(): Promise<string> {
    const year = new Date().getFullYear();
    const res = await this.pool.query<{ seq: string }>(
      `SELECT nextval('sb_order_seq') AS seq`
    );
    return `SB-${year}-${Number(res.rows[0].seq)}`;
  }

  async insertOrder(order: Order): Promise<void> {
    await this.withTx(async (client) => {
      await upsertOrder(client, order);
    });
    this.applyOrderToCache(order, false);
  }

  async updateOrder(order: Order): Promise<void> {
    await this.withTx(async (client) => {
      await upsertOrder(client, order);
    });
    this.applyOrderToCache(order, true);
  }

  async insertCustomer(record: CustomerRecord): Promise<void> {
    await this.withTx(async (client) => {
      await upsertCustomer(client, record);
    });
    const db = this.getSnapshot();
    if (!db.customers.some((c) => c.id === record.id)) db.customers.push(record);
  }

  async updateCustomer(record: CustomerRecord): Promise<void> {
    await this.withTx(async (client) => {
      await upsertCustomer(client, record);
    });
    const db = this.getSnapshot();
    const idx = db.customers.findIndex((c) => c.id === record.id);
    if (idx >= 0) db.customers[idx] = record;
  }

  async issuePasswordResetToken(record: PasswordResetRecord): Promise<void> {
    await this.withTx(async (client) => {
      await client.query(
        `UPDATE sb_password_reset_tokens
         SET consumed_at = $1::timestamptz
         WHERE customer_id = $2 AND consumed_at IS NULL`,
        [record.createdAt, record.customerId]
      );
      await insertResetToken(client, record);
      const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      await client.query(
        `DELETE FROM sb_password_reset_tokens WHERE created_at < $1::timestamptz`,
        [cutoff]
      );
    });
    const db = this.getSnapshot();
    if (!Array.isArray(db.passwordResetTokens)) db.passwordResetTokens = [];
    for (const existing of db.passwordResetTokens) {
      if (existing.customerId === record.customerId && !existing.consumedAt) {
        existing.consumedAt = record.createdAt;
      }
    }
    db.passwordResetTokens.push(record);
    const cutoffMs = Date.now() - 24 * 60 * 60 * 1000;
    db.passwordResetTokens = db.passwordResetTokens.filter(
      (t) => new Date(t.createdAt).getTime() >= cutoffMs
    );
  }

  async consumePasswordResetToken(id: string, consumedAt: string): Promise<boolean> {
    const res = await this.pool.query(
      `UPDATE sb_password_reset_tokens
       SET consumed_at = $1::timestamptz
       WHERE id = $2 AND consumed_at IS NULL`,
      [consumedAt, id]
    );
    const consumed = (res.rowCount ?? 0) > 0;
    if (consumed) {
      const db = this.getSnapshot();
      const rec = (db.passwordResetTokens || []).find((r) => r.id === id);
      if (rec) rec.consumedAt = consumedAt;
    }
    return consumed;
  }

  async recordWebhookEvent(event: ProcessedWebhookEvent): Promise<boolean> {
    const res = await this.pool.query(
      `INSERT INTO sb_webhook_events (event_id, provider, event_type, order_number, processed_at)
       VALUES ($1, $2, $3, $4, $5::timestamptz)
       ON CONFLICT (event_id) DO NOTHING`,
      [event.eventId, event.provider, event.eventType, event.orderNumber ?? null, event.processedAt]
    );
    const isNew = (res.rowCount ?? 0) > 0;
    if (isNew) {
      const db = this.getSnapshot();
      if (!Array.isArray(db.processedWebhookEvents)) db.processedWebhookEvents = [];
      db.processedWebhookEvents.push(event);
      if (db.processedWebhookEvents.length > 500) {
        db.processedWebhookEvents = db.processedWebhookEvents.slice(-500);
      }
    }
    return isNew;
  }

  async insertSavedBuild(record: SavedBuild): Promise<void> {
    await this.withTx(async (client) => {
      await upsertSavedBuild(client, record);
    });
    const db = this.getSnapshot();
    if (!db.savedBuilds.some((s) => s.id === record.id)) db.savedBuilds.unshift(record);
  }

  async updateSavedBuild(record: SavedBuild): Promise<void> {
    await this.withTx(async (client) => {
      await upsertSavedBuild(client, record);
    });
    const db = this.getSnapshot();
    const idx = db.savedBuilds.findIndex((s) => s.id === record.id);
    if (idx >= 0) db.savedBuilds[idx] = record;
  }

  async deleteSavedBuild(id: string): Promise<void> {
    await this.withTx(async (client) => {
      await client.query('DELETE FROM sb_saved_builds WHERE id = $1', [id]);
    });
    const db = this.getSnapshot();
    const idx = db.savedBuilds.findIndex((s) => s.id === id);
    if (idx >= 0) db.savedBuilds.splice(idx, 1);
  }

  async insertReferralLedgerEntry(entry: ReferralLedgerEntry): Promise<void> {
    await this.withTx(async (client) => {
      await upsertReferralLedgerEntry(client, entry);
    });
    const db = this.getSnapshot();
    if (!db.referralLedger.some((e) => e.id === entry.id)) db.referralLedger.unshift(entry);
  }

  async updateReferralLedgerEntry(entry: ReferralLedgerEntry): Promise<void> {
    await this.withTx(async (client) => {
      await upsertReferralLedgerEntry(client, entry);
    });
    const db = this.getSnapshot();
    const idx = db.referralLedger.findIndex((e) => e.id === entry.id);
    if (idx >= 0) db.referralLedger[idx] = entry;
  }

  async createSession(record: SessionRecord): Promise<void> {
    await this.pool.query(
      `INSERT INTO sb_sessions (token_hash, sub, role, email, expires_at, created_at)
       VALUES ($1, $2, $3, $4, $5::timestamptz, $6::timestamptz)
       ON CONFLICT (token_hash) DO NOTHING`,
      [record.tokenHash, record.sub, record.role, record.email, record.expiresAt, record.createdAt]
    );
    // Opportunistically purge expired sessions so the table stays bounded.
    await this.pool
      .query(`DELETE FROM sb_sessions WHERE expires_at < NOW()`)
      .catch(() => {});
  }

  async findSession(tokenHash: string): Promise<SessionRecord | null> {
    const res = await this.pool.query<{
      token_hash: string;
      sub: string;
      role: string;
      email: string;
      expires_at: Date;
      created_at: Date;
    }>(
      `SELECT token_hash, sub, role, email, expires_at, created_at
       FROM sb_sessions WHERE token_hash = $1`,
      [tokenHash]
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      tokenHash: row.token_hash,
      sub: row.sub,
      role: row.role as SessionRecord['role'],
      email: row.email,
      expiresAt: row.expires_at.toISOString(),
      createdAt: row.created_at.toISOString(),
    };
  }

  async deleteSession(tokenHash: string): Promise<void> {
    await this.pool.query(`DELETE FROM sb_sessions WHERE token_hash = $1`, [tokenHash]);
  }

  async checkHealth(): Promise<boolean> {
    if (!this.initialized || !this.cache) return false;
    try {
      await this.pool.query('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  private async withTx<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  private async upsertConfig(client: PoolClient, config: SpaceBuildsDatabase): Promise<void> {
    await client.query(
      `INSERT INTO sb_store_documents (doc_key, payload, version, updated_at)
       VALUES ($1, $2::jsonb, 1, NOW())
       ON CONFLICT (doc_key) DO UPDATE
       SET payload = EXCLUDED.payload,
           version = sb_store_documents.version + 1,
           updated_at = NOW()`,
      [SNAPSHOT_DOC_KEY, JSON.stringify(config)]
    );
  }

  private async loadConfigForUpdate(client: PoolClient): Promise<SpaceBuildsDatabase> {
    const res = await client.query<{ payload: SpaceBuildsDatabase }>(
      'SELECT payload FROM sb_store_documents WHERE doc_key = $1 FOR UPDATE',
      [SNAPSHOT_DOC_KEY]
    );
    const raw = res.rows[0]?.payload ?? this.createSeed();
    return stripTableBacked(this.normalizeLoaded(raw));
  }

  private async loadEntities(client: Pool | PoolClient): Promise<EntityState> {
    const orders = await client.query<{ payload: Order }>(
      'SELECT payload FROM sb_orders ORDER BY created_at DESC, order_number DESC'
    );
    const customers = await client.query<{ payload: CustomerRecord }>(
      'SELECT payload FROM sb_customers ORDER BY created_at ASC'
    );
    const tokens = await client.query<{
      id: string;
      customer_id: string;
      email: string;
      token_hash: string;
      expires_at: Date;
      consumed_at: Date | null;
      created_at: Date;
    }>(
      `SELECT id, customer_id, email, token_hash, expires_at, consumed_at, created_at
       FROM sb_password_reset_tokens ORDER BY created_at ASC`
    );
    const events = await client.query<{
      event_id: string;
      provider: string;
      event_type: string;
      order_number: string | null;
      processed_at: Date;
    }>(
      `SELECT event_id, provider, event_type, order_number, processed_at
       FROM sb_webhook_events ORDER BY processed_at ASC`
    );

    const savedBuilds = await client.query<{ payload: SavedBuild }>(
      'SELECT payload FROM sb_saved_builds ORDER BY updated_at DESC'
    );
    const referralLedger = await client.query<{ payload: ReferralLedgerEntry }>(
      'SELECT payload FROM sb_referral_ledger ORDER BY created_at DESC'
    );

    return {
      orders: orders.rows.map((r) => r.payload),
      customers: customers.rows.map((r) => r.payload),
      savedBuilds: savedBuilds.rows.map((r) => r.payload),
      referralLedger: referralLedger.rows.map((r) => r.payload),
      passwordResetTokens: tokens.rows.map((r) => ({
        id: r.id,
        customerId: r.customer_id,
        email: r.email,
        tokenHash: r.token_hash,
        expiresAt: r.expires_at.toISOString(),
        consumedAt: r.consumed_at ? r.consumed_at.toISOString() : undefined,
        createdAt: r.created_at.toISOString(),
      })),
      processedWebhookEvents: events.rows.map((r) => ({
        eventId: r.event_id,
        provider: r.provider,
        eventType: r.event_type,
        orderNumber: r.order_number ?? undefined,
        processedAt: r.processed_at.toISOString(),
      })),
    };
  }

  private async persistChanges(
    client: PoolClient,
    beforeConfig: SpaceBuildsDatabase,
    beforeEntities: EntityState,
    after: SpaceBuildsDatabase
  ): Promise<void> {
    const afterConfig = stripTableBacked(after);
    if (JSON.stringify(beforeConfig) !== JSON.stringify(afterConfig)) {
      await this.upsertConfig(client, afterConfig);
    }

    const afterEntities = extractEntities(after);

    const orderDiff = diffByKey(beforeEntities.orders, afterEntities.orders, (o) => o.orderNumber);
    for (const order of orderDiff.upserts) await upsertOrder(client, order);
    if (orderDiff.deletes.length > 0) {
      await client.query('DELETE FROM sb_orders WHERE order_number = ANY($1::text[])', [
        orderDiff.deletes,
      ]);
    }

    const customerDiff = diffByKey(beforeEntities.customers, afterEntities.customers, (c) => c.id);
    for (const record of customerDiff.upserts) await upsertCustomer(client, record);
    if (customerDiff.deletes.length > 0) {
      await client.query('DELETE FROM sb_customers WHERE id = ANY($1::text[])', [
        customerDiff.deletes,
      ]);
    }

    const tokenDiff = diffByKey(
      beforeEntities.passwordResetTokens,
      afterEntities.passwordResetTokens,
      (t) => t.id
    );
    for (const record of tokenDiff.upserts) await insertResetToken(client, record);
    if (tokenDiff.deletes.length > 0) {
      await client.query('DELETE FROM sb_password_reset_tokens WHERE id = ANY($1::text[])', [
        tokenDiff.deletes,
      ]);
    }

    const eventDiff = diffByKey(
      beforeEntities.processedWebhookEvents,
      afterEntities.processedWebhookEvents,
      (e) => e.eventId
    );
    for (const event of eventDiff.upserts) await insertWebhookEventIgnore(client, event);
    if (eventDiff.deletes.length > 0) {
      await client.query('DELETE FROM sb_webhook_events WHERE event_id = ANY($1::text[])', [
        eventDiff.deletes,
      ]);
    }

    const savedBuildDiff = diffByKey(beforeEntities.savedBuilds, afterEntities.savedBuilds, (s) => s.id);
    for (const record of savedBuildDiff.upserts) await upsertSavedBuild(client, record);
    if (savedBuildDiff.deletes.length > 0) {
      await client.query('DELETE FROM sb_saved_builds WHERE id = ANY($1::text[])', [
        savedBuildDiff.deletes,
      ]);
    }

    const referralDiff = diffByKey(
      beforeEntities.referralLedger,
      afterEntities.referralLedger,
      (e) => e.id
    );
    for (const entry of referralDiff.upserts) await upsertReferralLedgerEntry(client, entry);
    if (referralDiff.deletes.length > 0) {
      await client.query('DELETE FROM sb_referral_ledger WHERE id = ANY($1::text[])', [
        referralDiff.deletes,
      ]);
    }
  }

  private async backfillEntities(client: PoolClient, entities: EntityState): Promise<void> {
    // Reset tokens reference customers, so seed customers first.
    for (const record of entities.customers) await upsertCustomer(client, record);
    for (const record of entities.passwordResetTokens) await insertResetToken(client, record);
    for (const order of entities.orders) await upsertOrder(client, order);
    for (const event of entities.processedWebhookEvents) await insertWebhookEventIgnore(client, event);
    for (const record of entities.savedBuilds) await upsertSavedBuild(client, record);
    for (const entry of entities.referralLedger) await upsertReferralLedgerEntry(client, entry);

    const maxSeq = entities.orders.reduce((max, o) => {
      const match = o.orderNumber.match(/^SB-\d{4}-(\d+)$/);
      return match ? Math.max(max, Number(match[1])) : max;
    }, 1042);
    await client.query(`SELECT setval('sb_order_seq', $1::bigint, true)`, [
      Math.max(2000, maxSeq),
    ]);
  }

  private applyOrderToCache(order: Order, replaceOnly: boolean): void {
    const db = this.getSnapshot();
    const idx = db.orders.findIndex((o) => o.orderNumber === order.orderNumber);
    if (idx >= 0) {
      db.orders[idx] = order;
    } else if (!replaceOnly) {
      db.orders.unshift(order);
    }
  }
}
