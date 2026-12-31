import crypto from 'node:crypto';
import { Pool, type PoolClient } from 'pg';
import type {
  InventoryAdjustmentReason,
  InventoryAdjustmentRecord,
  InventoryItemRecord,
  MediaAssetBinaryRecord,
  MediaAssetRecord,
  Order,
  ReferralLedgerEntry,
  SavedBuild,
  StockReservationRecord,
} from '../../src/types';
import { runMigrations } from '../db/migrator';
import {
  buildPaginatedResult,
  ConcurrencyConflictError,
  normalizePageQuery,
  type AdminAuditLogEntry,
  type AdminAuditLogQuery,
  type CustomerListQuery,
  type CustomerRecord,
  type InventoryAdjustmentQuery,
  type OrderListQuery,
  type PageQuery,
  type PaginatedResult,
  type PasswordResetRecord,
  type ProcessedWebhookEvent,
  type ReferralLedgerListQuery,
  type SavedBuildListQuery,
  type SessionRecord,
  type SpaceBuildsDatabase,
  type StoreRepository,
  type StoreTransaction,
  type WebhookEventClaimResult,
  type WebhookEventStatus,
} from './types';
import {
  SNAPSHOT_DOC_KEY,
  TABLE_BACKED_KEYS,
  advanceOrderSequenceMonotonically,
  anonymizeOrdersForCustomerRows,
  attachEmptyCollections,
  claimWebhookEventRow,
  completeWebhookEventRow,
  consumeResetTokenRow,
  deleteSavedBuildsForCustomerRows,
  insertCustomerRow,
  insertOrderRow,
  insertReferralLedgerRow,
  insertResetTokenRow,
  insertSavedBuildRow,
  insertWebhookEventRow,
  queryCustomerByEmail,
  queryCustomerById,
  queryCustomerByReferralCode,
  queryNextOrderNumber,
  queryOrderByNumber,
  queryOrderByPaymentSession,
  queryOrderTrackingTokenHash,
  revokeSessionsForSubjectRows,
  setOrderTrackingTokenHashRow,
  stripTableBacked,
  updateCustomerRow,
  updateOrderRow,
  updateReferralLedgerRow,
  updateSavedBuildRow,
  voidPendingReferralsForOrderRows,
} from './postgres/entitySql';
import {
  consumeStockForOrderRows,
  insertInventoryAdjustmentRow,
  mapInventoryItemRow,
  releaseExpiredStockReservationsRows,
  releaseStockReservationsForOrderRows,
  reserveStockForOrderRows,
  restoreStockForOrderRows,
  upsertInventoryItemRow,
} from './postgres/inventorySql';

export { advanceOrderSequenceMonotonically };

function createTxHandle(client: PoolClient, orderNumberPrefix?: string): StoreTransaction {
  return {
    nextOrderNumber: () => queryNextOrderNumber(client, orderNumberPrefix),
    findOrderByNumber: (orderNumber) => queryOrderByNumber(client, orderNumber),
    findOrderByPaymentSession: (sessionId) => queryOrderByPaymentSession(client, sessionId),
    insertOrder: (order) => insertOrderRow(client, order),
    updateOrder: (order, expectedVersion) => updateOrderRow(client, order, expectedVersion),
    setOrderTrackingTokenHash: (orderNumber, tokenHash) =>
      setOrderTrackingTokenHashRow(client, orderNumber, tokenHash),
    findCustomerById: (id) => queryCustomerById(client, id),
    findCustomerByEmail: (email) => queryCustomerByEmail(client, email),
    findCustomerByReferralCode: (code) => queryCustomerByReferralCode(client, code),
    insertCustomer: (record) => insertCustomerRow(client, record),
    updateCustomer: (record, expectedVersion) =>
      updateCustomerRow(client, record, expectedVersion),
    anonymizeOrdersForCustomer: (customerId, customerEmail, anonymizedEmail) =>
      anonymizeOrdersForCustomerRows(client, customerId, customerEmail, anonymizedEmail),
    deleteSavedBuildsForCustomer: (customerId) =>
      deleteSavedBuildsForCustomerRows(client, customerId),
    consumePasswordResetToken: (id, consumedAt) => consumeResetTokenRow(client, id, consumedAt),
    revokeSessionsForSubject: (sub, role) => revokeSessionsForSubjectRows(client, sub, role),
    recordWebhookEvent: (event) => insertWebhookEventRow(client, event),
    claimWebhookEvent: (event) => claimWebhookEventRow(client, event),
    completeWebhookEvent: (eventId, status, details) =>
      completeWebhookEventRow(client, eventId, status, details),
    insertReferralLedgerEntry: (entry) => insertReferralLedgerRow(client, entry),
    updateReferralLedgerEntry: (entry, expectedVersion) =>
      updateReferralLedgerRow(client, entry, expectedVersion),
    voidPendingReferralsForOrder: (orderNumber) =>
      voidPendingReferralsForOrderRows(client, orderNumber),
    releaseExpiredStockReservations: (nowIso, targetSkus) =>
      releaseExpiredStockReservationsRows(client, nowIso || new Date().toISOString(), targetSkus),
    reserveStockForOrder: (params) => reserveStockForOrderRows(client, params),
    consumeStockForOrder: (params) => consumeStockForOrderRows(client, params),
    releaseStockReservationsForOrder: (params) =>
      releaseStockReservationsForOrderRows(client, params),
    restoreStockForOrder: (params) => restoreStockForOrderRows(client, params),
    upsertInventoryItem: (params) => upsertInventoryItemRow(client, params),
  };
}


export class PostgresStoreAdapter implements StoreRepository {
  public readonly adapterName = 'postgres' as const;
  public readonly isPersistent = true;

  private readonly pool: Pool;
  private readonly createSeed: () => SpaceBuildsDatabase;
  private readonly normalizeLoaded: (raw: SpaceBuildsDatabase) => SpaceBuildsDatabase;
  private readonly runMigrationsOnInit: boolean;
  private configCache: SpaceBuildsDatabase | null = null;
  private configVersion = 1;
  private initialized = false;

  constructor(options: {
    connectionString?: string;
    pool?: Pool;
    runMigrationsOnInit?: boolean;
    createSeed: () => SpaceBuildsDatabase;
    normalizeLoaded: (raw: SpaceBuildsDatabase) => SpaceBuildsDatabase;
  }) {
    if (options.pool) {
      this.pool = options.pool;
    } else {
      const useInsecureSsl = process.env.PGSSL_REJECT_UNAUTHORIZED === 'false';
      this.pool = new Pool({
        connectionString: options.connectionString,
        ...(useInsecureSsl ? { ssl: { rejectUnauthorized: false } } : {}),
        max: 10,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 10_000,
      });
    }
    this.runMigrationsOnInit = options.runMigrationsOnInit ?? true;
    this.createSeed = options.createSeed;
    this.normalizeLoaded = options.normalizeLoaded;
  }

  async init(): Promise<void> {
    if (this.initialized) return;

    if (this.runMigrationsOnInit) {
      await runMigrations(this.pool);
    }

    const client = await this.pool.connect();
    let config: SpaceBuildsDatabase | null = null;
    let version = 1;

    try {
      await client.query('BEGIN');
      const res = await client.query<{ payload: SpaceBuildsDatabase; version: string | number }>(
        'SELECT payload, version FROM sb_store_documents WHERE doc_key = $1 FOR UPDATE',
        [SNAPSHOT_DOC_KEY]
      );

      if (res.rows.length > 0 && res.rows[0].payload) {
        const rawPayload = res.rows[0].payload;
        version = Number(res.rows[0].version ?? 1);
        const hasLegacyEmbeddedCollections = TABLE_BACKED_KEYS.some((key) => {
          const val = (rawPayload as unknown as Record<string, unknown>)[key];
          return Array.isArray(val) && val.length > 0;
        });

        const normalized = this.normalizeLoaded(rawPayload);
        config = stripTableBacked(normalized);

        if (hasLegacyEmbeddedCollections) {
          // One-time migration of legacy embedded collections out of sb_store_documents
          await this.seedInitialEntities(client, normalized);
          const updRes = await client.query<{ version: string | number }>(
            `UPDATE sb_store_documents
             SET payload = $2::jsonb, version = version + 1, updated_at = NOW()
             WHERE doc_key = $1
             RETURNING version`,
            [SNAPSHOT_DOC_KEY, JSON.stringify(config)]
          );
          if (updRes.rows[0]?.version !== undefined) {
            version = Number(updRes.rows[0].version);
          }
        }
      } else {
        const seeded = this.normalizeLoaded(this.createSeed());
        config = stripTableBacked(seeded);
        await this.seedInitialEntities(client, seeded);
        const insRes = await client.query<{ version: string | number }>(
          `INSERT INTO sb_store_documents (doc_key, payload, version, updated_at)
           VALUES ($1, $2::jsonb, 1, NOW())
           ON CONFLICT (doc_key) DO NOTHING
           RETURNING version`,
          [SNAPSHOT_DOC_KEY, JSON.stringify(config)]
        );
        if (insRes.rows[0]?.version !== undefined) {
          version = Number(insRes.rows[0].version);
        } else {
          // Another instance initialized concurrently — re-read authoritative config
          const refetch = await client.query<{ payload: SpaceBuildsDatabase; version: string | number }>(
            'SELECT payload, version FROM sb_store_documents WHERE doc_key = $1',
            [SNAPSHOT_DOC_KEY]
          );
          if (refetch.rows[0]?.payload) {
            config = stripTableBacked(this.normalizeLoaded(refetch.rows[0].payload));
            version = Number(refetch.rows[0].version ?? 1);
          }
        }
      }

      // Advance order sequence strictly forward — never regress backwards
      await advanceOrderSequenceMonotonically(client);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }

    this.configCache = config as SpaceBuildsDatabase;
    this.configVersion = version;
    this.initialized = true;
  }

  /**
   * Returns only the bounded store configuration snapshot with empty arrays for
   * table-backed collections. Unbounded entities must be fetched via targeted
   * SQL methods (`findOrderByNumber`, `listOrders`, `findCustomerByEmail`, etc.).
   */
  getSnapshot(): SpaceBuildsDatabase {
    if (!this.configCache) {
      throw new Error(
        'PostgresStoreAdapter has not finished initializing. Call await repository.init() at startup.'
      );
    }
    return attachEmptyCollections(this.configCache);
  }

  /**
   * Persists store configuration only using optimistic concurrency (`version`).
   * Never performs full-database diffs or overwrites table-backed entities.
   */
  async saveSnapshot(db: SpaceBuildsDatabase): Promise<void> {
    const nextConfig = stripTableBacked(db);
    const updated = await this.withTx(async (client) => {
      const res = await client.query<{ version: string | number }>(
        `UPDATE sb_store_documents
         SET payload = $2::jsonb, version = version + 1, updated_at = NOW()
         WHERE doc_key = $1 AND version = $3
         RETURNING version`,
        [SNAPSHOT_DOC_KEY, JSON.stringify(nextConfig), this.configVersion]
      );
      if ((res.rowCount ?? 0) === 0) {
        throw new ConcurrencyConflictError(
          'storeConfig',
          SNAPSHOT_DOC_KEY,
          'Store configuration was updated by another instance. Please reload and save again.'
        );
      }
      return Number(res.rows[0].version);
    });
    this.configCache = nextConfig;
    this.configVersion = updated;
  }

  /**
   * Atomically mutates the store configuration document using row-level locking
   * (`FOR UPDATE`). Never loads or diffs orders, customers, or other entity tables.
   */
  async mutate<T>(fn: (db: SpaceBuildsDatabase) => T | Promise<T>): Promise<T> {
    return this.withTx(async (client) => {
      const { config, version } = await this.loadConfigForUpdate(client);
      const working = attachEmptyCollections(config);
      const result = await fn(working);
      const nextConfig = stripTableBacked(working);
      const updRes = await client.query<{ version: string | number }>(
        `UPDATE sb_store_documents
         SET payload = $2::jsonb, version = version + 1, updated_at = NOW()
         WHERE doc_key = $1 AND version = $3
         RETURNING version`,
        [SNAPSHOT_DOC_KEY, JSON.stringify(nextConfig), version]
      );
      if ((updRes.rowCount ?? 0) === 0) {
        throw new ConcurrencyConflictError('storeConfig', SNAPSHOT_DOC_KEY);
      }
      this.configCache = nextConfig;
      this.configVersion = Number(updRes.rows[0].version);
      return result;
    });
  }

  async withTransaction<T>(fn: (tx: StoreTransaction) => Promise<T>): Promise<T> {
    return this.withTx(async (client) =>
      fn(createTxHandle(client, this.configCache?.storeProfile?.orderNumberPrefix))
    );
  }

  async nextOrderNumber(): Promise<string> {
    return queryNextOrderNumber(this.pool, this.configCache?.storeProfile?.orderNumberPrefix);
  }

  // ---------------------------------------------------------------------------
  // Targeted Order queries & writes
  // ---------------------------------------------------------------------------
  async findOrderByNumber(orderNumber: string): Promise<Order | null> {
    return queryOrderByNumber(this.pool, orderNumber);
  }

  async findOrderByPaymentSession(sessionId: string): Promise<Order | null> {
    return queryOrderByPaymentSession(this.pool, sessionId);
  }

  async listOrders(query: OrderListQuery = {}): Promise<PaginatedResult<Order>> {
    const { page, pageSize, offset } = normalizePageQuery(query);
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (query.customerId || query.customerEmail) {
      const sub: string[] = [];
      if (query.customerId) {
        params.push(query.customerId);
        sub.push(`customer_id = $${params.length}`);
      }
      if (query.customerEmail) {
        params.push(query.customerEmail.trim().toLowerCase());
        sub.push(`LOWER(customer_email) = $${params.length}`);
      }
      clauses.push(`(${sub.join(' OR ')})`);
    }

    if (query.status?.trim()) {
      params.push(query.status.trim());
      clauses.push(`status = $${params.length}`);
    }

    if (query.fulfillmentStatus?.trim()) {
      params.push(query.fulfillmentStatus.trim());
      clauses.push(`COALESCE(payload->>'fulfillmentStatus', status) = $${params.length}`);
    }

    if (query.paymentStatus?.trim()) {
      params.push(query.paymentStatus.trim());
      clauses.push(`payment_status = $${params.length}`);
    }

    if (query.search?.trim()) {
      params.push(`%${query.search.trim().toLowerCase()}%`);
      const idx = params.length;
      clauses.push(
        `(LOWER(order_number) LIKE $${idx} OR LOWER(customer_email) LIKE $${idx} OR LOWER(COALESCE(payload->>'customerName', '')) LIKE $${idx} OR LOWER(COALESCE(payload->>'trackingNumber', '')) LIKE $${idx})`
      );
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const countRes = await this.pool.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM sb_orders ${whereSql}`,
      params
    );
    const total = Number(countRes.rows[0]?.total ?? 0);

    const listParams = [...params, pageSize, offset];
    const itemsRes = await this.pool.query<{ payload: Order }>(
      `SELECT payload FROM sb_orders ${whereSql}
       ORDER BY created_at DESC, order_number DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      listParams
    );
    return buildPaginatedResult(
      itemsRes.rows.map((r) => r.payload),
      total,
      page,
      pageSize
    );
  }

  async listOrdersSince(sinceIso: string): Promise<Order[]> {
    const res = await this.pool.query<{ payload: Order }>(
      `SELECT payload FROM sb_orders
       WHERE created_at >= $1::timestamptz AND status <> 'Cancelled'
       ORDER BY created_at DESC`,
      [sinceIso]
    );
    return res.rows.map((r) => r.payload);
  }

  async getCustomerOrderInsights(
    customerId: string,
    customerEmail: string
  ): Promise<{ totalOrders: number; totalBundleSavings: number }> {
    const res = await this.pool.query<{ total_orders: string; total_savings: string | null }>(
      `SELECT
         COUNT(*)::text AS total_orders,
         COALESCE(SUM(
           COALESCE((payload->>'buildTierDiscountDisplay')::numeric, 0) +
           COALESCE((payload->>'storefrontSaleSavingsDisplay')::numeric, 0)
         ), 0)::text AS total_savings
       FROM sb_orders
       WHERE customer_id = $1 OR LOWER(customer_email) = LOWER($2)`,
      [customerId, customerEmail.trim()]
    );
    return {
      totalOrders: Number(res.rows[0]?.total_orders ?? 0),
      totalBundleSavings: Math.round(Number(res.rows[0]?.total_savings ?? 0) * 100) / 100,
    };
  }

  async insertOrder(order: Order): Promise<void> {
    await insertOrderRow(this.pool, order);
  }

  async updateOrder(order: Order, expectedVersion?: number): Promise<void> {
    await updateOrderRow(this.pool, order, expectedVersion);
  }

  async setOrderTrackingTokenHash(orderNumber: string, tokenHash: string | null): Promise<void> {
    await setOrderTrackingTokenHashRow(this.pool, orderNumber, tokenHash);
  }

  async getOrderTrackingTokenHash(orderNumber: string): Promise<string | null> {
    return queryOrderTrackingTokenHash(this.pool, orderNumber);
  }

  // ---------------------------------------------------------------------------
  // Targeted Customer queries & writes
  // ---------------------------------------------------------------------------
  async findCustomerById(id: string): Promise<CustomerRecord | null> {
    return queryCustomerById(this.pool, id);
  }

  async findCustomerByEmail(email: string): Promise<CustomerRecord | null> {
    return queryCustomerByEmail(this.pool, email);
  }

  async findCustomerByReferralCode(code: string): Promise<CustomerRecord | null> {
    return queryCustomerByReferralCode(this.pool, code);
  }

  async listCustomers(query: CustomerListQuery = {}): Promise<PaginatedResult<CustomerRecord>> {
    const { page, pageSize, offset } = normalizePageQuery(query);
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (query.search?.trim()) {
      params.push(`%${query.search.trim().toLowerCase()}%`);
      const idx = params.length;
      clauses.push(
        `(LOWER(email) LIKE $${idx} OR LOWER(referral_code) LIKE $${idx} OR LOWER(COALESCE(payload->>'fullName', '')) LIKE $${idx})`
      );
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const countRes = await this.pool.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM sb_customers ${whereSql}`,
      params
    );
    const total = Number(countRes.rows[0]?.total ?? 0);

    const listParams = [...params, pageSize, offset];
    const itemsRes = await this.pool.query<{ payload: CustomerRecord }>(
      `SELECT payload FROM sb_customers ${whereSql}
       ORDER BY created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      listParams
    );
    return buildPaginatedResult(
      itemsRes.rows.map((r) => r.payload),
      total,
      page,
      pageSize
    );
  }

  async insertCustomer(record: CustomerRecord): Promise<void> {
    await insertCustomerRow(this.pool, record);
  }

  async updateCustomer(record: CustomerRecord, expectedVersion?: number): Promise<void> {
    await updateCustomerRow(this.pool, record, expectedVersion);
  }

  // ---------------------------------------------------------------------------
  // Targeted Password Reset Token queries & writes
  // ---------------------------------------------------------------------------
  async issuePasswordResetToken(record: PasswordResetRecord): Promise<void> {
    await this.withTx(async (client) => {
      await client.query(
        `UPDATE sb_password_reset_tokens
         SET consumed_at = $1::timestamptz
         WHERE customer_id = $2 AND consumed_at IS NULL`,
        [record.createdAt, record.customerId]
      );
      await insertResetTokenRow(client, record);
      const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      await client.query(
        `DELETE FROM sb_password_reset_tokens WHERE created_at < $1::timestamptz`,
        [cutoff]
      );
    });
  }

  async listActivePasswordResetTokens(
    customerId: string,
    email: string
  ): Promise<PasswordResetRecord[]> {
    const res = await this.pool.query<{
      id: string;
      customer_id: string;
      email: string;
      token_hash: string;
      expires_at: Date | string;
      consumed_at: Date | string | null;
      created_at: Date | string;
    }>(
      `SELECT id, customer_id, email, token_hash, expires_at, consumed_at, created_at
       FROM sb_password_reset_tokens
       WHERE customer_id = $1
         AND LOWER(email) = LOWER($2)
         AND consumed_at IS NULL
         AND expires_at > NOW()
       ORDER BY created_at DESC`,
      [customerId, email.trim()]
    );
    return res.rows.map((r) => ({
      id: r.id,
      customerId: r.customer_id,
      email: r.email,
      tokenHash: r.token_hash,
      expiresAt: r.expires_at instanceof Date ? r.expires_at.toISOString() : String(r.expires_at),
      consumedAt: r.consumed_at
        ? r.consumed_at instanceof Date
          ? r.consumed_at.toISOString()
          : String(r.consumed_at)
        : undefined,
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
    }));
  }

  async consumePasswordResetToken(id: string, consumedAt: string): Promise<boolean> {
    return consumeResetTokenRow(this.pool, id, consumedAt);
  }

  // ---------------------------------------------------------------------------
  // Webhook Idempotency
  // ---------------------------------------------------------------------------
  async recordWebhookEvent(event: ProcessedWebhookEvent): Promise<boolean> {
    return insertWebhookEventRow(this.pool, event);
  }

  async claimWebhookEvent(event: ProcessedWebhookEvent): Promise<WebhookEventClaimResult> {
    return claimWebhookEventRow(this.pool, event);
  }

  async completeWebhookEvent(
    eventId: string,
    status: Exclude<WebhookEventStatus, 'received'>,
    details?: { orderNumber?: string; errorMessage?: string }
  ): Promise<void> {
    await completeWebhookEventRow(this.pool, eventId, status, details);
  }

  async listWebhookEvents(query?: PageQuery): Promise<PaginatedResult<ProcessedWebhookEvent>> {
    const { page, pageSize, offset } = normalizePageQuery(query, 50, 200);
    const countRes = await this.pool.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM sb_webhook_events`
    );
    const rowsRes = await this.pool.query<{
      event_id: string;
      provider: string;
      event_type: string;
      order_number: string | null;
      status: WebhookEventStatus | null;
      attempts: number | null;
      last_error: string | null;
      processed_at: Date | string;
      updated_at: Date | string | null;
    }>(
      `SELECT event_id, provider, event_type, order_number, status, attempts, last_error, processed_at, updated_at
         FROM sb_webhook_events
        ORDER BY updated_at DESC NULLS LAST, processed_at DESC
        LIMIT $1 OFFSET $2`,
      [pageSize, offset]
    );
    const items: ProcessedWebhookEvent[] = rowsRes.rows.map((row) => ({
      eventId: row.event_id,
      provider: row.provider,
      eventType: row.event_type,
      orderNumber: row.order_number ?? undefined,
      status: row.status ?? 'processed',
      attempts: row.attempts ?? 1,
      errorMessage: row.last_error ?? undefined,
      processedAt:
        row.processed_at instanceof Date ? row.processed_at.toISOString() : String(row.processed_at),
      updatedAt: row.updated_at
        ? row.updated_at instanceof Date
          ? row.updated_at.toISOString()
          : String(row.updated_at)
        : undefined,
    }));
    return buildPaginatedResult(items, Number(countRes.rows[0]?.total || 0), page, pageSize);
  }

  // ---------------------------------------------------------------------------
  // Targeted Saved Build queries & writes
  // ---------------------------------------------------------------------------
  async findSavedBuildById(id: string): Promise<SavedBuild | null> {
    const res = await this.pool.query<{ payload: SavedBuild }>(
      `SELECT payload FROM sb_saved_builds WHERE id = $1 LIMIT 1`,
      [id]
    );
    return res.rows[0]?.payload ?? null;
  }

  async findSavedBuildByShareToken(token: string): Promise<SavedBuild | null> {
    const res = await this.pool.query<{ payload: SavedBuild }>(
      `SELECT payload FROM sb_saved_builds WHERE payload->>'shareToken' = $1 LIMIT 1`,
      [token.trim()]
    );
    return res.rows[0]?.payload ?? null;
  }

  async findPublicSavedBuildByIdOrToken(idOrToken: string): Promise<SavedBuild | null> {
    const res = await this.pool.query<{ payload: SavedBuild }>(
      `SELECT payload FROM sb_saved_builds
       WHERE COALESCE((payload->>'isPublic')::boolean, false) = true
         AND (id = $1 OR payload->>'shareToken' = $1)
       LIMIT 1`,
      [idOrToken.trim()]
    );
    return res.rows[0]?.payload ?? null;
  }

  async listSavedBuilds(query: SavedBuildListQuery = {}): Promise<PaginatedResult<SavedBuild>> {
    const { page, pageSize, offset } = normalizePageQuery(query);
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (query.customerId) {
      params.push(query.customerId);
      clauses.push(`customer_id = $${params.length}`);
    }
    if (typeof query.isPublic === 'boolean') {
      params.push(query.isPublic);
      clauses.push(`COALESCE((payload->>'isPublic')::boolean, false) = $${params.length}`);
    }
    if (query.buildSlug?.trim()) {
      params.push(query.buildSlug.trim().toLowerCase());
      clauses.push(`LOWER(COALESCE(payload->>'buildSlug', '')) = $${params.length}`);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const countRes = await this.pool.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM sb_saved_builds ${whereSql}`,
      params
    );
    const total = Number(countRes.rows[0]?.total ?? 0);

    const listParams = [...params, pageSize, offset];
    const itemsRes = await this.pool.query<{ payload: SavedBuild }>(
      `SELECT payload FROM sb_saved_builds ${whereSql}
       ORDER BY updated_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      listParams
    );
    return buildPaginatedResult(
      itemsRes.rows.map((r) => r.payload),
      total,
      page,
      pageSize
    );
  }

  async insertSavedBuild(record: SavedBuild): Promise<void> {
    await insertSavedBuildRow(this.pool, record);
  }

  async updateSavedBuild(record: SavedBuild, expectedVersion?: number): Promise<void> {
    await updateSavedBuildRow(this.pool, record, expectedVersion);
  }

  async deleteSavedBuild(id: string): Promise<void> {
    await this.pool.query('DELETE FROM sb_saved_builds WHERE id = $1', [id]);
  }

  // ---------------------------------------------------------------------------
  // Targeted Referral Ledger queries & writes
  // ---------------------------------------------------------------------------
  async findReferralLedgerEntryById(id: string): Promise<ReferralLedgerEntry | null> {
    const res = await this.pool.query<{ payload: ReferralLedgerEntry }>(
      `SELECT payload FROM sb_referral_ledger WHERE id = $1 LIMIT 1`,
      [id]
    );
    return res.rows[0]?.payload ?? null;
  }

  async listReferralLedger(
    query: ReferralLedgerListQuery = {}
  ): Promise<PaginatedResult<ReferralLedgerEntry>> {
    const { page, pageSize, offset } = normalizePageQuery(query);
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (query.referrerCustomerId) {
      params.push(query.referrerCustomerId);
      clauses.push(`referrer_customer_id = $${params.length}`);
    }
    if (query.orderNumber?.trim()) {
      params.push(query.orderNumber.trim().toLowerCase());
      clauses.push(`LOWER(order_number) = $${params.length}`);
    }
    if (query.status?.trim()) {
      params.push(query.status.trim());
      clauses.push(`status = $${params.length}`);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const countRes = await this.pool.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM sb_referral_ledger ${whereSql}`,
      params
    );
    const total = Number(countRes.rows[0]?.total ?? 0);

    const listParams = [...params, pageSize, offset];
    const itemsRes = await this.pool.query<{ payload: ReferralLedgerEntry }>(
      `SELECT payload FROM sb_referral_ledger ${whereSql}
       ORDER BY created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      listParams
    );
    return buildPaginatedResult(
      itemsRes.rows.map((r) => r.payload),
      total,
      page,
      pageSize
    );
  }

  async getCustomerReferralEarningsUsd(referrerCustomerId: string): Promise<number> {
    const res = await this.pool.query<{ total_usd: string | null }>(
      `SELECT COALESCE(SUM(commission_usd), 0)::text AS total_usd
       FROM sb_referral_ledger
       WHERE referrer_customer_id = $1`,
      [referrerCustomerId]
    );
    return Math.round(Number(res.rows[0]?.total_usd ?? 0) * 100) / 100;
  }

  async insertReferralLedgerEntry(entry: ReferralLedgerEntry): Promise<void> {
    await insertReferralLedgerRow(this.pool, entry);
  }

  async updateReferralLedgerEntry(
    entry: ReferralLedgerEntry,
    expectedVersion?: number
  ): Promise<void> {
    await updateReferralLedgerRow(this.pool, entry, expectedVersion);
  }

  async voidPendingReferralsForOrder(orderNumber: string): Promise<number> {
    return voidPendingReferralsForOrderRows(this.pool, orderNumber);
  }

  // ---------------------------------------------------------------------------
  // Immutable Admin Audit Logs (append + paginated read only)
  // ---------------------------------------------------------------------------
  async appendAdminAuditLog(entry: AdminAuditLogEntry): Promise<void> {
    await this.pool.query(
      `INSERT INTO sb_admin_audit_logs (
         id, actor_sub, actor_role, actor_email, action, target_type, target_id,
         before_json, after_json, metadata, ip_address, created_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10::jsonb, $11, $12::timestamptz)`,
      [
        entry.id,
        entry.actorSub,
        entry.actorRole,
        entry.actorEmail,
        entry.action,
        entry.targetType,
        entry.targetId ?? null,
        entry.before !== undefined ? JSON.stringify(entry.before) : null,
        entry.after !== undefined ? JSON.stringify(entry.after) : null,
        entry.metadata !== undefined ? JSON.stringify(entry.metadata) : null,
        entry.ipAddress ?? null,
        entry.createdAt,
      ]
    );
  }

  async listAdminAuditLogs(
    query: AdminAuditLogQuery = {}
  ): Promise<PaginatedResult<AdminAuditLogEntry>> {
    const { page, pageSize, offset } = normalizePageQuery(query);
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (query.action?.trim()) {
      params.push(query.action.trim());
      clauses.push(`action = $${params.length}`);
    }
    if (query.targetType?.trim()) {
      params.push(query.targetType.trim());
      clauses.push(`target_type = $${params.length}`);
    }
    if (query.targetId?.trim()) {
      params.push(query.targetId.trim());
      clauses.push(`target_id = $${params.length}`);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const countRes = await this.pool.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM sb_admin_audit_logs ${whereSql}`,
      params
    );
    const total = Number(countRes.rows[0]?.total ?? 0);

    const listParams = [...params, pageSize, offset];
    const itemsRes = await this.pool.query<{
      id: string;
      actor_sub: string;
      actor_role: string;
      actor_email: string;
      action: string;
      target_type: string;
      target_id: string | null;
      before_json: unknown;
      after_json: unknown;
      metadata: Record<string, unknown> | null;
      ip_address: string | null;
      created_at: Date | string;
    }>(
      `SELECT id, actor_sub, actor_role, actor_email, action, target_type, target_id,
              before_json, after_json, metadata, ip_address, created_at
       FROM sb_admin_audit_logs ${whereSql}
       ORDER BY created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      listParams
    );

    return buildPaginatedResult(
      itemsRes.rows.map((r) => ({
        id: r.id,
        actorSub: r.actor_sub,
        actorRole: r.actor_role,
        actorEmail: r.actor_email,
        action: r.action,
        targetType: r.target_type,
        targetId: r.target_id ?? undefined,
        before: r.before_json ?? undefined,
        after: r.after_json ?? undefined,
        metadata: r.metadata ?? undefined,
        ipAddress: r.ip_address ?? undefined,
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
      })),
      total,
      page,
      pageSize
    );
  }

  // ---------------------------------------------------------------------------
  // Server-side Sessions
  // ---------------------------------------------------------------------------
  async createSession(record: SessionRecord): Promise<void> {
    await this.pool.query(
      `INSERT INTO sb_sessions (token_hash, sub, role, email, expires_at, created_at)
       VALUES ($1, $2, $3, $4, $5::timestamptz, $6::timestamptz)
       ON CONFLICT (token_hash) DO NOTHING`,
      [record.tokenHash, record.sub, record.role, record.email, record.expiresAt, record.createdAt]
    );
    await this.pool.query(`DELETE FROM sb_sessions WHERE expires_at < NOW()`).catch(() => {});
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

  async revokeSessionsForSubject(sub: string, role?: SessionRecord['role']): Promise<number> {
    return revokeSessionsForSubjectRows(this.pool, sub, role);
  }

  async ensureInventoryItems(
    items: Array<{ sku: string; onHandQty: number; lowStockThreshold?: number }>
  ): Promise<void> {
    if (items.length === 0) return;
    const nowIso = new Date().toISOString();
    await this.withTx(async (client) => {
      for (const item of items) {
        const sku = item.sku.trim().toUpperCase();
        const ins = await client.query<{ sku: string }>(
          `INSERT INTO sb_inventory_items (sku, on_hand_qty, reserved_qty, low_stock_threshold, updated_at)
           VALUES ($1, $2, 0, $3, $4::timestamptz)
           ON CONFLICT (sku) DO NOTHING
           RETURNING sku`,
          [sku, Math.max(0, Math.floor(item.onHandQty || 0)), Math.max(0, Math.floor(item.lowStockThreshold ?? 5)), nowIso]
        );
        if ((ins.rowCount ?? 0) > 0) {
          await insertInventoryAdjustmentRow(client, {
            id: `adj-${crypto.randomBytes(6).toString('hex')}`,
            sku,
            deltaQty: Math.max(0, Math.floor(item.onHandQty || 0)),
            reservedDelta: 0,
            previousOnHand: 0,
            newOnHand: Math.max(0, Math.floor(item.onHandQty || 0)),
            reason: 'initial_seed',
            actor: 'system',
            note: 'Initial inventory baseline synced from catalog.',
            createdAt: nowIso,
          });
        }
      }
    });
  }

  async listInventoryItems(): Promise<InventoryItemRecord[]> {
    const res = await this.pool.query<{
      sku: string;
      on_hand_qty: number;
      reserved_qty: number;
      low_stock_threshold: number;
      updated_at: Date | string;
    }>(`SELECT sku, on_hand_qty, reserved_qty, low_stock_threshold, updated_at FROM sb_inventory_items ORDER BY sku ASC`);
    return res.rows.map(mapInventoryItemRow);
  }

  async getInventoryItem(sku: string): Promise<InventoryItemRecord | null> {
    const res = await this.pool.query<{
      sku: string;
      on_hand_qty: number;
      reserved_qty: number;
      low_stock_threshold: number;
      updated_at: Date | string;
    }>(
      `SELECT sku, on_hand_qty, reserved_qty, low_stock_threshold, updated_at FROM sb_inventory_items WHERE sku = $1 LIMIT 1`,
      [sku.trim().toUpperCase()]
    );
    return res.rows[0] ? mapInventoryItemRow(res.rows[0]) : null;
  }

  async listStockReservationsForOrder(orderNumber: string): Promise<StockReservationRecord[]> {
    const res = await this.pool.query<{
      id: string;
      order_number: string;
      sku: string;
      qty: number;
      status: StockReservationRecord['status'];
      expires_at: Date | string;
      created_at: Date | string;
      updated_at: Date | string;
    }>(
      `SELECT id, order_number, sku, qty, status, expires_at, created_at, updated_at
       FROM sb_stock_reservations
       WHERE order_number = $1
       ORDER BY created_at DESC`,
      [orderNumber]
    );
    return res.rows.map((r) => ({
      id: r.id,
      orderNumber: r.order_number,
      sku: r.sku,
      qty: Number(r.qty),
      status: r.status,
      expiresAt: r.expires_at instanceof Date ? r.expires_at.toISOString() : String(r.expires_at),
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
      updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at),
    }));
  }

  async listInventoryAdjustments(
    query: InventoryAdjustmentQuery = {}
  ): Promise<PaginatedResult<InventoryAdjustmentRecord>> {
    const { page, pageSize, offset } = normalizePageQuery(query);
    const clauses: string[] = [];
    const params: unknown[] = [];

    if (query.sku?.trim()) {
      params.push(query.sku.trim().toUpperCase());
      clauses.push(`sku = $${params.length}`);
    }
    if (query.reason?.trim()) {
      params.push(query.reason.trim());
      clauses.push(`reason = $${params.length}`);
    }
    if (query.orderNumber?.trim()) {
      params.push(query.orderNumber.trim());
      clauses.push(`order_number = $${params.length}`);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const countRes = await this.pool.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM sb_inventory_adjustments ${whereSql}`,
      params
    );
    const total = Number(countRes.rows[0]?.total ?? 0);
    const itemsRes = await this.pool.query<{
      id: string;
      sku: string;
      delta_qty: number;
      reserved_delta: number;
      previous_on_hand: number;
      new_on_hand: number;
      reason: InventoryAdjustmentReason;
      order_number: string | null;
      actor: string | null;
      note: string | null;
      created_at: Date | string;
    }>(
      `SELECT id, sku, delta_qty, reserved_delta, previous_on_hand, new_on_hand, reason, order_number, actor, note, created_at
       FROM sb_inventory_adjustments ${whereSql}
       ORDER BY created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, pageSize, offset]
    );
    return buildPaginatedResult(
      itemsRes.rows.map((r) => ({
        id: r.id,
        sku: r.sku,
        deltaQty: Number(r.delta_qty),
        reservedDelta: Number(r.reserved_delta),
        previousOnHand: Number(r.previous_on_hand),
        newOnHand: Number(r.new_on_hand),
        reason: r.reason,
        orderNumber: r.order_number ?? undefined,
        actor: r.actor ?? undefined,
        note: r.note ?? undefined,
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
      })),
      total,
      page,
      pageSize
    );
  }

  async releaseExpiredStockReservations(nowIso?: string): Promise<number> {
    return this.withTx((client) =>
      releaseExpiredStockReservationsRows(client, nowIso || new Date().toISOString())
    );
  }

  async setProductStockFromAdmin(params: {
    sku: string;
    onHandQty: number;
    lowStockThreshold?: number;
    actor?: string;
    note?: string;
  }): Promise<InventoryItemRecord> {
    return this.withTx((client) =>
      upsertInventoryItemRow(client, {
        ...params,
        reason: 'admin_adjustment',
        nowIso: new Date().toISOString(),
      })
    );
  }

  async saveMediaAsset(record: MediaAssetBinaryRecord): Promise<MediaAssetRecord> {
    await this.pool.query(
      `INSERT INTO sb_media_assets (
         id, original_name, mime_type, width, height, size_bytes, alt_text,
         data_base64, thumb_base64, created_at, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, COALESCE($10::timestamptz, NOW()), NOW())
       ON CONFLICT (id) DO UPDATE SET
         original_name = EXCLUDED.original_name,
         mime_type = EXCLUDED.mime_type,
         width = EXCLUDED.width,
         height = EXCLUDED.height,
         size_bytes = EXCLUDED.size_bytes,
         alt_text = EXCLUDED.alt_text,
         data_base64 = EXCLUDED.data_base64,
         thumb_base64 = EXCLUDED.thumb_base64,
         updated_at = NOW()`,
      [
        record.id,
        record.originalName,
        record.mimeType,
        record.width,
        record.height,
        record.sizeBytes,
        record.altText,
        record.dataBase64,
        record.thumbBase64 ?? null,
        record.createdAt,
      ]
    );
    return {
      id: record.id,
      url: record.url,
      thumbUrl: record.thumbUrl,
      originalName: record.originalName,
      mimeType: record.mimeType,
      width: record.width,
      height: record.height,
      sizeBytes: record.sizeBytes,
      altText: record.altText,
      createdAt: record.createdAt,
    };
  }

  async listMediaAssets(): Promise<MediaAssetRecord[]> {
    const res = await this.pool.query<{
      id: string;
      original_name: string;
      mime_type: string;
      width: number;
      height: number;
      size_bytes: number;
      alt_text: string;
      created_at: Date | string;
    }>(
      `SELECT id, original_name, mime_type, width, height, size_bytes, alt_text, created_at
       FROM sb_media_assets
       ORDER BY created_at DESC`
    );
    return res.rows.map((r) => ({
      id: r.id,
      url: `/api/media/${r.id}`,
      thumbUrl: `/api/media/${r.id}?variant=thumb`,
      originalName: r.original_name,
      mimeType: r.mime_type,
      width: Number(r.width),
      height: Number(r.height),
      sizeBytes: Number(r.size_bytes),
      altText: r.alt_text || '',
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
    }));
  }

  async getMediaAssetById(id: string): Promise<MediaAssetBinaryRecord | null> {
    const res = await this.pool.query<{
      id: string;
      original_name: string;
      mime_type: string;
      width: number;
      height: number;
      size_bytes: number;
      alt_text: string;
      data_base64: string;
      thumb_base64: string | null;
      created_at: Date | string;
    }>(
      `SELECT id, original_name, mime_type, width, height, size_bytes, alt_text,
              data_base64, thumb_base64, created_at
       FROM sb_media_assets
       WHERE id = $1`,
      [id]
    );
    const r = res.rows[0];
    if (!r) return null;
    return {
      id: r.id,
      url: `/api/media/${r.id}`,
      thumbUrl: `/api/media/${r.id}?variant=thumb`,
      originalName: r.original_name,
      mimeType: r.mime_type,
      width: Number(r.width),
      height: Number(r.height),
      sizeBytes: Number(r.size_bytes),
      altText: r.alt_text || '',
      dataBase64: r.data_base64,
      thumbBase64: r.thumb_base64 || undefined,
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
    };
  }

  async updateMediaAssetMeta(
    id: string,
    patch: { altText?: string }
  ): Promise<MediaAssetRecord | null> {
    const res = await this.pool.query<{
      id: string;
      original_name: string;
      mime_type: string;
      width: number;
      height: number;
      size_bytes: number;
      alt_text: string;
      created_at: Date | string;
    }>(
      `UPDATE sb_media_assets
       SET alt_text = COALESCE($2, alt_text), updated_at = NOW()
       WHERE id = $1
       RETURNING id, original_name, mime_type, width, height, size_bytes, alt_text, created_at`,
      [id, typeof patch.altText === 'string' ? patch.altText.slice(0, 220) : null]
    );
    const r = res.rows[0];
    if (!r) return null;
    return {
      id: r.id,
      url: `/api/media/${r.id}`,
      thumbUrl: `/api/media/${r.id}?variant=thumb`,
      originalName: r.original_name,
      mimeType: r.mime_type,
      width: Number(r.width),
      height: Number(r.height),
      sizeBytes: Number(r.size_bytes),
      altText: r.alt_text || '',
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
    };
  }

  async deleteMediaAsset(id: string): Promise<boolean> {
    const res = await this.pool.query(`DELETE FROM sb_media_assets WHERE id = $1`, [id]);
    return (res.rowCount ?? 0) > 0;
  }

  async checkHealth(): Promise<boolean> {
    if (!this.initialized || !this.configCache) return false;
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

  private async loadConfigForUpdate(
    client: PoolClient
  ): Promise<{ config: SpaceBuildsDatabase; version: number }> {
    const res = await client.query<{ payload: SpaceBuildsDatabase; version: string | number }>(
      'SELECT payload, version FROM sb_store_documents WHERE doc_key = $1 FOR UPDATE',
      [SNAPSHOT_DOC_KEY]
    );
    if (res.rows[0]?.payload) {
      return {
        config: stripTableBacked(this.normalizeLoaded(res.rows[0].payload)),
        version: Number(res.rows[0].version ?? 1),
      };
    }
    const seeded = stripTableBacked(this.normalizeLoaded(this.createSeed()));
    return { config: seeded, version: this.configVersion };
  }

  private async seedInitialEntities(client: PoolClient, db: SpaceBuildsDatabase): Promise<void> {
    const customers = Array.isArray(db.customers) ? db.customers : [];
    const tokens = Array.isArray(db.passwordResetTokens) ? db.passwordResetTokens : [];
    const orders = Array.isArray(db.orders) ? db.orders : [];
    const events = Array.isArray(db.processedWebhookEvents) ? db.processedWebhookEvents : [];
    const savedBuilds = Array.isArray(db.savedBuilds) ? db.savedBuilds : [];
    const referrals = Array.isArray(db.referralLedger) ? db.referralLedger : [];

    // Customers must be inserted before reset tokens due to FK constraint
    for (const record of customers) await insertCustomerRow(client, record);
    for (const record of tokens) await insertResetTokenRow(client, record);
    for (const order of orders) await insertOrderRow(client, order);
    for (const event of events) await insertWebhookEventRow(client, event);
    for (const build of savedBuilds) await insertSavedBuildRow(client, build);
    for (const entry of referrals) await insertReferralLedgerRow(client, entry);
  }
}
