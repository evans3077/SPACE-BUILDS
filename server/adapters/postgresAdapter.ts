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
  InsufficientStockError,
  normalizePageQuery,
  type AdminAuditLogEntry,
  type AdminAuditLogQuery,
  type CustomerListQuery,
  type CustomerRecord,
  type InsufficientStockItem,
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
  type StockLineRequest,
  type StoreRepository,
  type StoreTransaction,
  type WebhookEventClaimResult,
  type WebhookEventStatus,
} from './types';

const SNAPSHOT_DOC_KEY = 'primary_store';

// Collections persisted in dedicated relational tables rather than cached in memory
// or stored in the store configuration JSON document.
const TABLE_BACKED_KEYS = [
  'orders',
  'customers',
  'savedBuilds',
  'referralLedger',
  'passwordResetTokens',
  'processedWebhookEvents',
  'orderTrackingTokenHashes',
  'adminAuditLogs',
  'inventoryItems',
  'stockReservations',
  'inventoryAdjustments',
  'emailVerificationTokens',
  'mediaAssets',
] as const;

type Queryable = Pick<Pool | PoolClient, 'query'>;

function stripTableBacked(db: SpaceBuildsDatabase): SpaceBuildsDatabase {
  const config: Record<string, unknown> = { ...db };
  for (const key of TABLE_BACKED_KEYS) {
    delete config[key];
  }
  return config as unknown as SpaceBuildsDatabase;
}

function attachEmptyCollections(config: SpaceBuildsDatabase): SpaceBuildsDatabase {
  return {
    ...config,
    orders: [],
    customers: [],
    savedBuilds: [],
    referralLedger: [],
    passwordResetTokens: [],
    processedWebhookEvents: [],
    orderTrackingTokenHashes: {},
    adminAuditLogs: [],
    inventoryItems: [],
    stockReservations: [],
    inventoryAdjustments: [],
    emailVerificationTokens: [],
  };
}

function sanitizePrefix(raw?: string): string {
  const cleaned = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
  return cleaned.length >= 2 ? cleaned : 'SB';
}

function formatOrderNumber(seq: number | string, prefix?: string): string {
  const year = new Date().getFullYear();
  return `${sanitizePrefix(prefix)}-${year}-${Number(seq)}`;
}

async function queryNextOrderNumber(client: Queryable, prefix?: string): Promise<string> {
  const res = await client.query<{ seq: string }>(`SELECT nextval('sb_order_seq') AS seq`);
  return formatOrderNumber(res.rows[0].seq, prefix);
}

/**
 * Advances `sb_order_seq` monotonically only when an existing order number in
 * `sb_orders` exceeds the sequence's current value. Never calls `setval`
 * backwards, preventing order number reuse after restarts or deletions.
 */
export async function advanceOrderSequenceMonotonically(
  client: Queryable
): Promise<{ previousSeq: number; maxExisting: number; advanced: boolean; currentSeq: number }> {
  const seqRes = await client.query<{ last_value: string; is_called: boolean }>(
    `SELECT last_value, is_called FROM sb_order_seq`
  );
  const lastValue = Number(seqRes.rows[0]?.last_value ?? 2000);
  const isCalled = Boolean(seqRes.rows[0]?.is_called);

  const maxRes = await client.query<{ max_num: string | null }>(
    `SELECT COALESCE(MAX((regexp_match(order_number, '^[A-Z0-9]{2,6}-\\d{4}-(\\d+)$'))[1]::bigint), 0) AS max_num
     FROM sb_orders`
  );
  const maxExisting = Number(maxRes.rows[0]?.max_num ?? 0);

  if (maxExisting > lastValue || (maxExisting === lastValue && !isCalled && maxExisting > 0)) {
    await client.query(`SELECT setval('sb_order_seq', $1::bigint, true)`, [maxExisting]);
    return { previousSeq: lastValue, maxExisting, advanced: true, currentSeq: maxExisting };
  }

  return { previousSeq: lastValue, maxExisting, advanced: false, currentSeq: lastValue };
}

async function insertOrderRow(client: Queryable, order: Order): Promise<void> {
  await client.query(
    `INSERT INTO sb_orders (
       order_number, customer_id, customer_email, status, payment_status,
       payment_provider, payment_session_id, grand_total_display, currency_code,
       payload, version, created_at, updated_at
     ) VALUES (
       $1, $2, $3, $4, COALESCE($5, 'pending_payment'), COALESCE($6, 'manual_demo'),
       $7, $8, $9, $10::jsonb, 1,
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
       version = sb_orders.version + 1,
       updated_at = NOW()`,
    [
      order.orderNumber,
      order.customerId ?? null,
      order.customerEmail,
      order.status,
      order.paymentStatus ?? null,
      order.paymentProvider ?? null,
      order.paymentSessionId ?? null,
      order.grandTotalDisplay,
      order.currencyCode,
      JSON.stringify(order),
      order.createdAt ?? null,
    ]
  );
}

async function updateOrderRow(
  client: Queryable,
  order: Order,
  expectedVersion?: number
): Promise<void> {
  const params: unknown[] = [
    order.orderNumber,
    order.customerId ?? null,
    order.customerEmail,
    order.status,
    order.paymentStatus ?? null,
    order.paymentProvider ?? null,
    order.paymentSessionId ?? null,
    order.grandTotalDisplay,
    order.currencyCode,
    JSON.stringify(order),
  ];
  let whereClause = `WHERE LOWER(order_number) = LOWER($1)`;
  if (typeof expectedVersion === 'number') {
    params.push(expectedVersion);
    whereClause += ` AND version = $${params.length}`;
  }

  const res = await client.query(
    `UPDATE sb_orders SET
       customer_id = $2,
       customer_email = $3,
       status = $4,
       payment_status = COALESCE($5, payment_status),
       payment_provider = COALESCE($6, payment_provider),
       payment_session_id = $7,
       grand_total_display = $8,
       currency_code = $9,
       payload = $10::jsonb,
       version = version + 1,
       updated_at = NOW()
     ${whereClause}`,
    params
  );

  if (typeof expectedVersion === 'number' && (res.rowCount ?? 0) === 0) {
    throw new ConcurrencyConflictError('order', order.orderNumber);
  }
}

async function insertCustomerRow(client: Queryable, record: CustomerRecord): Promise<void> {
  await client.query(
    `INSERT INTO sb_customers (id, email, referral_code, payload, version, created_at, updated_at)
     VALUES ($1, $2, $3, $4::jsonb, 1, COALESCE($5::timestamptz, NOW()), NOW())
     ON CONFLICT (id) DO UPDATE SET
       email = EXCLUDED.email,
       referral_code = EXCLUDED.referral_code,
       payload = EXCLUDED.payload,
       version = sb_customers.version + 1,
       updated_at = NOW()`,
    [record.id, record.email, record.referralCode, JSON.stringify(record), record.createdAt ?? null]
  );
}

async function updateCustomerRow(
  client: Queryable,
  record: CustomerRecord,
  expectedVersion?: number
): Promise<void> {
  const params: unknown[] = [record.id, record.email, record.referralCode, JSON.stringify(record)];
  let whereClause = `WHERE id = $1`;
  if (typeof expectedVersion === 'number') {
    params.push(expectedVersion);
    whereClause += ` AND version = $${params.length}`;
  }

  const res = await client.query(
    `UPDATE sb_customers SET
       email = $2,
       referral_code = $3,
       payload = $4::jsonb,
       version = version + 1,
       updated_at = NOW()
     ${whereClause}`,
    params
  );

  if (typeof expectedVersion === 'number' && (res.rowCount ?? 0) === 0) {
    throw new ConcurrencyConflictError('customer', record.id);
  }
}

async function insertResetTokenRow(client: Queryable, record: PasswordResetRecord): Promise<void> {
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

async function insertWebhookEventRow(
  client: Queryable,
  event: ProcessedWebhookEvent
): Promise<boolean> {
  const status: WebhookEventStatus = event.status || 'processed';
  const res = await client.query(
    `INSERT INTO sb_webhook_events (event_id, provider, event_type, order_number, status, attempts, last_error, processed_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz, NOW())
     ON CONFLICT (event_id) DO NOTHING`,
    [
      event.eventId,
      event.provider,
      event.eventType,
      event.orderNumber ?? null,
      status,
      event.attempts ?? 1,
      event.errorMessage ?? null,
      event.processedAt,
    ]
  );
  return (res.rowCount ?? 0) > 0;
}

const STALE_RECEIVED_LEASE_SECONDS = 120;

async function claimWebhookEventRow(
  client: Queryable,
  event: ProcessedWebhookEvent
): Promise<WebhookEventClaimResult> {
  const insertRes = await client.query<{ status: WebhookEventStatus; attempts: number }>(
    `INSERT INTO sb_webhook_events (event_id, provider, event_type, order_number, status, attempts, last_error, processed_at, updated_at)
     VALUES ($1, $2, $3, $4, 'received', 1, NULL, $5::timestamptz, NOW())
     ON CONFLICT (event_id) DO NOTHING
     RETURNING status, attempts`,
    [event.eventId, event.provider, event.eventType, event.orderNumber ?? null, event.processedAt]
  );
  if ((insertRes.rowCount ?? 0) > 0) {
    return { claimed: true, status: 'received', attempts: insertRes.rows[0]?.attempts ?? 1 };
  }

  // Reclaim if previous attempt failed or its 'received' lease went stale (process crash/timeout).
  const reclaimRes = await client.query<{ status: WebhookEventStatus; attempts: number }>(
    `UPDATE sb_webhook_events
        SET status = 'received',
            attempts = attempts + 1,
            order_number = COALESCE($2, order_number),
            updated_at = NOW()
      WHERE event_id = $1
        AND (
          status = 'failed'
          OR (status = 'received' AND updated_at < NOW() - ($3::int * INTERVAL '1 second'))
        )
      RETURNING status, attempts`,
    [event.eventId, event.orderNumber ?? null, STALE_RECEIVED_LEASE_SECONDS]
  );
  if ((reclaimRes.rowCount ?? 0) > 0) {
    return { claimed: true, status: 'received', attempts: reclaimRes.rows[0]?.attempts ?? 1 };
  }

  const existing = await client.query<{ status: WebhookEventStatus; attempts: number }>(
    `SELECT status, attempts FROM sb_webhook_events WHERE event_id = $1 LIMIT 1`,
    [event.eventId]
  );
  return {
    claimed: false,
    status: existing.rows[0]?.status ?? 'processed',
    attempts: existing.rows[0]?.attempts ?? 1,
  };
}

async function completeWebhookEventRow(
  client: Queryable,
  eventId: string,
  status: Exclude<WebhookEventStatus, 'received'>,
  details?: { orderNumber?: string; errorMessage?: string }
): Promise<void> {
  await client.query(
    `UPDATE sb_webhook_events
        SET status = $2,
            order_number = COALESCE($3, order_number),
            last_error = $4,
            processed_at = NOW(),
            updated_at = NOW()
      WHERE event_id = $1`,
    [eventId, status, details?.orderNumber ?? null, details?.errorMessage ?? null]
  );
}

async function insertSavedBuildRow(client: Queryable, record: SavedBuild): Promise<void> {
  await client.query(
    `INSERT INTO sb_saved_builds (id, customer_id, payload, version, updated_at)
     VALUES ($1, $2, $3::jsonb, 1, COALESCE($4::timestamptz, NOW()))
     ON CONFLICT (id) DO UPDATE SET
       customer_id = EXCLUDED.customer_id,
       payload = EXCLUDED.payload,
       version = sb_saved_builds.version + 1,
       updated_at = EXCLUDED.updated_at`,
    [record.id, record.customerId ?? null, JSON.stringify(record), record.updatedAt ?? null]
  );
}

async function updateSavedBuildRow(
  client: Queryable,
  record: SavedBuild,
  expectedVersion?: number
): Promise<void> {
  const params: unknown[] = [
    record.id,
    record.customerId ?? null,
    JSON.stringify(record),
    record.updatedAt ?? null,
  ];
  let whereClause = `WHERE id = $1`;
  if (typeof expectedVersion === 'number') {
    params.push(expectedVersion);
    whereClause += ` AND version = $${params.length}`;
  }

  const res = await client.query(
    `UPDATE sb_saved_builds SET
       customer_id = $2,
       payload = $3::jsonb,
       version = version + 1,
       updated_at = COALESCE($4::timestamptz, NOW())
     ${whereClause}`,
    params
  );

  if (typeof expectedVersion === 'number' && (res.rowCount ?? 0) === 0) {
    throw new ConcurrencyConflictError('savedBuild', record.id);
  }
}

async function insertReferralLedgerRow(
  client: Queryable,
  record: ReferralLedgerEntry
): Promise<void> {
  await client.query(
    `INSERT INTO sb_referral_ledger
       (id, referrer_customer_id, order_number, order_total_usd, commission_usd, status, payload, version, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, 1, COALESCE($8::timestamptz, NOW()), NOW())
     ON CONFLICT (id) DO UPDATE SET
       referrer_customer_id = EXCLUDED.referrer_customer_id,
       order_number = EXCLUDED.order_number,
       order_total_usd = EXCLUDED.order_total_usd,
       commission_usd = EXCLUDED.commission_usd,
       status = EXCLUDED.status,
       payload = EXCLUDED.payload,
       version = sb_referral_ledger.version + 1,
       updated_at = NOW()`,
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

async function updateReferralLedgerRow(
  client: Queryable,
  record: ReferralLedgerEntry,
  expectedVersion?: number
): Promise<void> {
  const params: unknown[] = [
    record.id,
    record.referrerCustomerId,
    record.orderNumber,
    record.orderTotalUsd,
    record.commissionUsd,
    record.status,
    JSON.stringify(record),
  ];
  let whereClause = `WHERE id = $1`;
  if (typeof expectedVersion === 'number') {
    params.push(expectedVersion);
    whereClause += ` AND version = $${params.length}`;
  }

  const res = await client.query(
    `UPDATE sb_referral_ledger SET
       referrer_customer_id = $2,
       order_number = $3,
       order_total_usd = $4,
       commission_usd = $5,
       status = $6,
       payload = $7::jsonb,
       version = version + 1,
       updated_at = NOW()
     ${whereClause}`,
    params
  );

  if (typeof expectedVersion === 'number' && (res.rowCount ?? 0) === 0) {
    throw new ConcurrencyConflictError('referralLedgerEntry', record.id);
  }
}

async function voidPendingReferralsForOrderRows(
  client: Queryable,
  orderNumber: string
): Promise<number> {
  const res = await client.query(
    `UPDATE sb_referral_ledger
     SET status = 'voided',
         payload = jsonb_set(payload, '{status}', '"voided"'::jsonb, true),
         version = version + 1,
         updated_at = NOW()
     WHERE LOWER(order_number) = LOWER($1) AND status = 'pending_hold'`,
    [orderNumber]
  );
  return res.rowCount ?? 0;
}

async function queryOrderByNumber(client: Queryable, orderNumber: string): Promise<Order | null> {
  const res = await client.query<{ payload: Order }>(
    `SELECT payload FROM sb_orders WHERE LOWER(order_number) = LOWER($1) LIMIT 1`,
    [orderNumber.trim()]
  );
  return res.rows[0]?.payload ?? null;
}

async function queryOrderByPaymentSession(
  client: Queryable,
  sessionId: string
): Promise<Order | null> {
  const res = await client.query<{ payload: Order }>(
    `SELECT payload FROM sb_orders WHERE payment_session_id = $1 LIMIT 1`,
    [sessionId.trim()]
  );
  return res.rows[0]?.payload ?? null;
}

async function queryCustomerById(
  client: Queryable,
  id: string
): Promise<CustomerRecord | null> {
  const res = await client.query<{ payload: CustomerRecord }>(
    `SELECT payload FROM sb_customers WHERE id = $1 LIMIT 1`,
    [id]
  );
  return res.rows[0]?.payload ?? null;
}

async function queryCustomerByEmail(
  client: Queryable,
  email: string
): Promise<CustomerRecord | null> {
  const res = await client.query<{ payload: CustomerRecord }>(
    `SELECT payload FROM sb_customers WHERE LOWER(email) = LOWER($1) LIMIT 1`,
    [email.trim()]
  );
  return res.rows[0]?.payload ?? null;
}

async function queryCustomerByReferralCode(
  client: Queryable,
  code: string
): Promise<CustomerRecord | null> {
  const res = await client.query<{ payload: CustomerRecord }>(
    `SELECT payload FROM sb_customers WHERE UPPER(referral_code) = UPPER($1) LIMIT 1`,
    [code.trim()]
  );
  return res.rows[0]?.payload ?? null;
}

async function consumeResetTokenRow(
  client: Queryable,
  id: string,
  consumedAt: string
): Promise<boolean> {
  const res = await client.query(
    `UPDATE sb_password_reset_tokens
     SET consumed_at = $1::timestamptz
     WHERE id = $2 AND consumed_at IS NULL`,
    [consumedAt, id]
  );
  return (res.rowCount ?? 0) > 0;
}

async function setOrderTrackingTokenHashRow(
  client: Queryable,
  orderNumber: string,
  tokenHash: string | null
): Promise<void> {
  await client.query(
    `UPDATE sb_orders SET tracking_token_hash = $2, updated_at = NOW()
     WHERE LOWER(order_number) = LOWER($1)`,
    [orderNumber.trim(), tokenHash]
  );
}

async function queryOrderTrackingTokenHash(
  client: Queryable,
  orderNumber: string
): Promise<string | null> {
  const res = await client.query<{ tracking_token_hash: string | null }>(
    `SELECT tracking_token_hash FROM sb_orders WHERE LOWER(order_number) = LOWER($1) LIMIT 1`,
    [orderNumber.trim()]
  );
  return res.rows[0]?.tracking_token_hash ?? null;
}

async function anonymizeOrdersForCustomerRows(
  client: Queryable,
  customerId: string,
  customerEmail: string,
  anonymizedEmail: string
): Promise<number> {
  const res = await client.query(
    `UPDATE sb_orders
     SET customer_email = $3,
         tracking_token_hash = NULL,
         payload = jsonb_set(
           jsonb_set(
             jsonb_set(payload, '{customerEmail}', to_jsonb($3::text), true),
             '{customerName}', '"Deleted Customer"'::jsonb, true
           ),
           '{shippingAddress}', '"Redacted (Account Deleted)"'::jsonb, true
         ),
         version = version + 1,
         updated_at = NOW()
     WHERE customer_id = $1 OR LOWER(customer_email) = LOWER($2)`,
    [customerId, customerEmail.trim(), anonymizedEmail]
  );
  return res.rowCount ?? 0;
}

async function deleteSavedBuildsForCustomerRows(
  client: Queryable,
  customerId: string
): Promise<number> {
  const res = await client.query(`DELETE FROM sb_saved_builds WHERE customer_id = $1`, [customerId]);
  return res.rowCount ?? 0;
}

async function revokeSessionsForSubjectRows(
  client: Queryable,
  sub: string,
  role?: SessionRecord['role']
): Promise<number> {
  const res = role
    ? await client.query(`DELETE FROM sb_sessions WHERE sub = $1 AND role = $2`, [sub, role])
    : await client.query(`DELETE FROM sb_sessions WHERE sub = $1`, [sub]);
  return res.rowCount ?? 0;
}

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

function aggregateStockLines(items: StockLineRequest[]): Array<{ sku: string; qty: number; name?: string }> {
  const map = new Map<string, { sku: string; qty: number; name?: string }>();
  for (const item of items) {
    const sku = item.sku.trim().toUpperCase();
    const qty = Math.max(0, Math.floor(item.qty || 0));
    if (!sku || qty <= 0) continue;
    const prev = map.get(sku);
    if (prev) {
      prev.qty += qty;
      if (!prev.name && item.name) prev.name = item.name;
    } else {
      map.set(sku, { sku, qty, name: item.name });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.sku.localeCompare(b.sku));
}

function mapInventoryItemRow(row: {
  sku: string;
  on_hand_qty: number | string;
  reserved_qty: number | string;
  low_stock_threshold: number | string;
  updated_at: Date | string;
}): InventoryItemRecord {
  return {
    sku: row.sku,
    onHandQty: Number(row.on_hand_qty),
    reservedQty: Number(row.reserved_qty),
    lowStockThreshold: Number(row.low_stock_threshold),
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
  };
}

async function insertInventoryAdjustmentRow(
  client: Queryable,
  entry: InventoryAdjustmentRecord
): Promise<void> {
  await client.query(
    `INSERT INTO sb_inventory_adjustments
       (id, sku, delta_qty, reserved_delta, previous_on_hand, new_on_hand, reason, order_number, actor, note, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::timestamptz)`,
    [
      entry.id,
      entry.sku,
      entry.deltaQty,
      entry.reservedDelta,
      entry.previousOnHand,
      entry.newOnHand,
      entry.reason,
      entry.orderNumber ?? null,
      entry.actor ?? null,
      entry.note ?? null,
      entry.createdAt,
    ]
  );
}

async function releaseExpiredStockReservationsRows(
  client: Queryable,
  nowIso: string,
  targetSkus?: string[]
): Promise<number> {
  const hasFilter = Array.isArray(targetSkus) && targetSkus.length > 0;
  const expiredRes = hasFilter
    ? await client.query<{ id: string; order_number: string; sku: string; qty: number }>(
        `UPDATE sb_stock_reservations
         SET status = 'expired', updated_at = $1::timestamptz
         WHERE status = 'active'
           AND expires_at <= $1::timestamptz
           AND sku = ANY($2::text[])
         RETURNING id, order_number, sku, qty`,
        [nowIso, targetSkus]
      )
    : await client.query<{ id: string; order_number: string; sku: string; qty: number }>(
        `UPDATE sb_stock_reservations
         SET status = 'expired', updated_at = $1::timestamptz
         WHERE status = 'active' AND expires_at <= $1::timestamptz
         RETURNING id, order_number, sku, qty`,
        [nowIso]
      );

  for (const row of expiredRes.rows) {
    const invRes = await client.query<{ on_hand_qty: number }>(
      `UPDATE sb_inventory_items
       SET reserved_qty = GREATEST(0, reserved_qty - $2), updated_at = $3::timestamptz
       WHERE sku = $1
       RETURNING on_hand_qty`,
      [row.sku, row.qty, nowIso]
    );
    const onHand = Number(invRes.rows[0]?.on_hand_qty ?? 0);
    await insertInventoryAdjustmentRow(client, {
      id: `adj-${crypto.randomBytes(6).toString('hex')}`,
      sku: row.sku,
      deltaQty: 0,
      reservedDelta: -row.qty,
      previousOnHand: onHand,
      newOnHand: onHand,
      reason: 'reservation_expired',
      orderNumber: row.order_number,
      actor: 'system',
      note: 'Expired reservation released automatically.',
      createdAt: nowIso,
    });
  }
  return expiredRes.rows.length;
}

async function reserveStockForOrderRows(
  client: Queryable,
  params: {
    orderNumber: string;
    items: StockLineRequest[];
    expiresAt: string;
    nowIso: string;
    actor?: string;
  }
): Promise<{ reservationIds: string[]; expiresAt: string }> {
  const aggregated = aggregateStockLines(params.items);
  if (aggregated.length === 0) {
    return { reservationIds: [], expiresAt: params.expiresAt };
  }
  const skus = aggregated.map((a) => a.sku);
  await releaseExpiredStockReservationsRows(client, params.nowIso, skus);

  // Lock rows in sorted SKU order to prevent deadlocks and overselling under concurrent checkouts.
  const lockedRes = await client.query<{
    sku: string;
    on_hand_qty: number;
    reserved_qty: number;
    low_stock_threshold: number;
  }>(
    `SELECT sku, on_hand_qty, reserved_qty, low_stock_threshold
     FROM sb_inventory_items
     WHERE sku = ANY($1::text[])
     ORDER BY sku ASC
     FOR UPDATE`,
    [skus]
  );

  const bySku = new Map(lockedRes.rows.map((r) => [r.sku, r]));
  const shortItems: InsufficientStockItem[] = [];
  for (const reqLine of aggregated) {
    const inv = bySku.get(reqLine.sku);
    const available = inv ? Number(inv.on_hand_qty) - Number(inv.reserved_qty) : 0;
    if (!inv || available < reqLine.qty) {
      shortItems.push({
        sku: reqLine.sku,
        name: reqLine.name,
        requestedQty: reqLine.qty,
        availableQty: Math.max(0, available),
      });
    }
  }
  if (shortItems.length > 0) {
    throw new InsufficientStockError(shortItems);
  }

  const reservationIds: string[] = [];
  for (const reqLine of aggregated) {
    const inv = bySku.get(reqLine.sku)!;
    const resId = `res-${crypto.randomBytes(6).toString('hex')}`;
    reservationIds.push(resId);
    await client.query(
      `UPDATE sb_inventory_items
       SET reserved_qty = reserved_qty + $2, updated_at = $3::timestamptz
       WHERE sku = $1`,
      [reqLine.sku, reqLine.qty, params.nowIso]
    );
    await client.query(
      `INSERT INTO sb_stock_reservations (id, order_number, sku, qty, status, expires_at, created_at, updated_at)
       VALUES ($1, $2, $3, $4, 'active', $5::timestamptz, $6::timestamptz, $6::timestamptz)`,
      [resId, params.orderNumber, reqLine.sku, reqLine.qty, params.expiresAt, params.nowIso]
    );
    await insertInventoryAdjustmentRow(client, {
      id: `adj-${crypto.randomBytes(6).toString('hex')}`,
      sku: reqLine.sku,
      deltaQty: 0,
      reservedDelta: reqLine.qty,
      previousOnHand: Number(inv.on_hand_qty),
      newOnHand: Number(inv.on_hand_qty),
      reason: 'checkout_reserved',
      orderNumber: params.orderNumber,
      actor: params.actor || 'customer',
      note: `Reserved ${reqLine.qty} unit(s) until ${params.expiresAt}.`,
      createdAt: params.nowIso,
    });
  }
  return { reservationIds, expiresAt: params.expiresAt };
}

async function consumeStockForOrderRows(
  client: Queryable,
  params: {
    orderNumber: string;
    items: StockLineRequest[];
    nowIso: string;
    actor?: string;
  }
): Promise<{
  deducted: boolean;
  oversellSkus: string[];
  lowStockSkus: Array<{ sku: string; onHandQty: number; availableQty: number; lowStockThreshold: number }>;
}> {
  const activeRes = await client.query<{ id: string; sku: string; qty: number }>(
    `UPDATE sb_stock_reservations
     SET status = 'consumed', updated_at = $2::timestamptz
     WHERE order_number = $1 AND status = 'active'
     RETURNING id, sku, qty`,
    [params.orderNumber, params.nowIso]
  );

  const reservedBySku = new Map<string, number>();
  for (const row of activeRes.rows) {
    reservedBySku.set(row.sku, (reservedBySku.get(row.sku) ?? 0) + Number(row.qty));
  }

  const aggregated = aggregateStockLines(params.items);
  if (aggregated.length === 0 && reservedBySku.size === 0) {
    return { deducted: false, oversellSkus: [], lowStockSkus: [] };
  }

  const skus = Array.from(new Set([...aggregated.map((a) => a.sku), ...reservedBySku.keys()])).sort();
  const lockedRes = await client.query<{
    sku: string;
    on_hand_qty: number;
    reserved_qty: number;
    low_stock_threshold: number;
  }>(
    `SELECT sku, on_hand_qty, reserved_qty, low_stock_threshold
     FROM sb_inventory_items
     WHERE sku = ANY($1::text[])
     ORDER BY sku ASC
     FOR UPDATE`,
    [skus]
  );
  const bySku = new Map(lockedRes.rows.map((r) => [r.sku, r]));
  const reqBySku = new Map(aggregated.map((a) => [a.sku, a.qty]));
  const oversellSkus: string[] = [];
  const lowStockSkus: Array<{ sku: string; onHandQty: number; availableQty: number; lowStockThreshold: number }> = [];

  for (const sku of skus) {
    const inv = bySku.get(sku);
    if (!inv) continue;
    const prevOnHand = Number(inv.on_hand_qty);
    const prevReserved = Number(inv.reserved_qty);
    const qtyToDeduct = reqBySku.get(sku) ?? reservedBySku.get(sku) ?? 0;
    const reservedRelease = reservedBySku.get(sku) ?? 0;
    if (prevOnHand < qtyToDeduct) {
      oversellSkus.push(sku);
    }
    const newOnHand = Math.max(0, prevOnHand - qtyToDeduct);
    const newReserved = Math.max(0, prevReserved - reservedRelease);
    await client.query(
      `UPDATE sb_inventory_items
       SET on_hand_qty = $2, reserved_qty = $3, updated_at = $4::timestamptz
       WHERE sku = $1`,
      [sku, newOnHand, newReserved, params.nowIso]
    );
    await insertInventoryAdjustmentRow(client, {
      id: `adj-${crypto.randomBytes(6).toString('hex')}`,
      sku,
      deltaQty: newOnHand - prevOnHand,
      reservedDelta: newReserved - prevReserved,
      previousOnHand: prevOnHand,
      newOnHand,
      reason: 'payment_confirmed',
      orderNumber: params.orderNumber,
      actor: params.actor || 'stripe_webhook',
      note:
        prevOnHand < qtyToDeduct
          ? `Payment settled after reservation expiry; clamped on-hand stock at 0 (requested ${qtyToDeduct}, had ${prevOnHand}).`
          : `Permanently deducted ${qtyToDeduct} unit(s) upon payment confirmation.`,
      createdAt: params.nowIso,
    });
    const availableQty = Math.max(0, newOnHand - newReserved);
    if (availableQty <= Number(inv.low_stock_threshold)) {
      lowStockSkus.push({
        sku,
        onHandQty: newOnHand,
        availableQty,
        lowStockThreshold: Number(inv.low_stock_threshold),
      });
    }
  }
  return { deducted: true, oversellSkus, lowStockSkus };
}

async function releaseStockReservationsForOrderRows(
  client: Queryable,
  params: {
    orderNumber: string;
    reason: 'order_cancelled' | 'reservation_expired';
    nowIso: string;
    actor?: string;
    note?: string;
  }
): Promise<number> {
  const nextStatus = params.reason === 'reservation_expired' ? 'expired' : 'released';
  const res = await client.query<{ id: string; sku: string; qty: number }>(
    `UPDATE sb_stock_reservations
     SET status = $2, updated_at = $3::timestamptz
     WHERE order_number = $1 AND status = 'active'
     RETURNING id, sku, qty`,
    [params.orderNumber, nextStatus, params.nowIso]
  );
  for (const row of res.rows) {
    const invRes = await client.query<{ on_hand_qty: number }>(
      `UPDATE sb_inventory_items
       SET reserved_qty = GREATEST(0, reserved_qty - $2), updated_at = $3::timestamptz
       WHERE sku = $1
       RETURNING on_hand_qty`,
      [row.sku, row.qty, params.nowIso]
    );
    const onHand = Number(invRes.rows[0]?.on_hand_qty ?? 0);
    await insertInventoryAdjustmentRow(client, {
      id: `adj-${crypto.randomBytes(6).toString('hex')}`,
      sku: row.sku,
      deltaQty: 0,
      reservedDelta: -row.qty,
      previousOnHand: onHand,
      newOnHand: onHand,
      reason: params.reason,
      orderNumber: params.orderNumber,
      actor: params.actor || 'system',
      note: params.note || `Released ${row.qty} reserved unit(s).`,
      createdAt: params.nowIso,
    });
  }
  return res.rows.length;
}

async function restoreStockForOrderRows(
  client: Queryable,
  params: {
    orderNumber: string;
    items: StockLineRequest[];
    reason: 'refund_restored' | 'order_cancelled';
    nowIso: string;
    actor?: string;
    note?: string;
  }
): Promise<number> {
  const aggregated = aggregateStockLines(params.items);
  let restoredCount = 0;
  for (const line of aggregated) {
    const locked = await client.query<{ on_hand_qty: number }>(
      `SELECT on_hand_qty FROM sb_inventory_items WHERE sku = $1 FOR UPDATE`,
      [line.sku]
    );
    if (!locked.rows[0]) continue;
    const prev = Number(locked.rows[0].on_hand_qty);
    const next = prev + line.qty;
    await client.query(
      `UPDATE sb_inventory_items SET on_hand_qty = $2, updated_at = $3::timestamptz WHERE sku = $1`,
      [line.sku, next, params.nowIso]
    );
    await insertInventoryAdjustmentRow(client, {
      id: `adj-${crypto.randomBytes(6).toString('hex')}`,
      sku: line.sku,
      deltaQty: line.qty,
      reservedDelta: 0,
      previousOnHand: prev,
      newOnHand: next,
      reason: params.reason,
      orderNumber: params.orderNumber,
      actor: params.actor || 'admin',
      note: params.note || `Restored ${line.qty} unit(s) back to inventory.`,
      createdAt: params.nowIso,
    });
    restoredCount += line.qty;
  }
  return restoredCount;
}

async function upsertInventoryItemRow(
  client: Queryable,
  params: {
    sku: string;
    onHandQty: number;
    lowStockThreshold?: number;
    reason: InventoryAdjustmentReason;
    actor?: string;
    note?: string;
    nowIso: string;
  }
): Promise<InventoryItemRecord> {
  const sku = params.sku.trim().toUpperCase();
  const nextQty = Math.max(0, Math.floor(params.onHandQty));
  const threshold =
    typeof params.lowStockThreshold === 'number' && params.lowStockThreshold >= 0
      ? Math.floor(params.lowStockThreshold)
      : 5;

  const existing = await client.query<{
    on_hand_qty: number;
    reserved_qty: number;
    low_stock_threshold: number;
  }>(
    `SELECT on_hand_qty, reserved_qty, low_stock_threshold FROM sb_inventory_items WHERE sku = $1 FOR UPDATE`,
    [sku]
  );

  if (!existing.rows[0]) {
    const ins = await client.query<{
      sku: string;
      on_hand_qty: number;
      reserved_qty: number;
      low_stock_threshold: number;
      updated_at: Date | string;
    }>(
      `INSERT INTO sb_inventory_items (sku, on_hand_qty, reserved_qty, low_stock_threshold, updated_at)
       VALUES ($1, $2, 0, $3, $4::timestamptz)
       RETURNING sku, on_hand_qty, reserved_qty, low_stock_threshold, updated_at`,
      [sku, nextQty, threshold, params.nowIso]
    );
    await insertInventoryAdjustmentRow(client, {
      id: `adj-${crypto.randomBytes(6).toString('hex')}`,
      sku,
      deltaQty: nextQty,
      reservedDelta: 0,
      previousOnHand: 0,
      newOnHand: nextQty,
      reason: params.reason,
      actor: params.actor || 'admin',
      note: params.note || 'Inventory item initialized.',
      createdAt: params.nowIso,
    });
    return mapInventoryItemRow(ins.rows[0]);
  }

  const prevQty = Number(existing.rows[0].on_hand_qty);
  const nextThreshold =
    typeof params.lowStockThreshold === 'number' && params.lowStockThreshold >= 0
      ? threshold
      : Number(existing.rows[0].low_stock_threshold);

  const upd = await client.query<{
    sku: string;
    on_hand_qty: number;
    reserved_qty: number;
    low_stock_threshold: number;
    updated_at: Date | string;
  }>(
    `UPDATE sb_inventory_items
     SET on_hand_qty = $2, low_stock_threshold = $3, updated_at = $4::timestamptz
     WHERE sku = $1
     RETURNING sku, on_hand_qty, reserved_qty, low_stock_threshold, updated_at`,
    [sku, nextQty, nextThreshold, params.nowIso]
  );

  if (nextQty !== prevQty) {
    await insertInventoryAdjustmentRow(client, {
      id: `adj-${crypto.randomBytes(6).toString('hex')}`,
      sku,
      deltaQty: nextQty - prevQty,
      reservedDelta: 0,
      previousOnHand: prevQty,
      newOnHand: nextQty,
      reason: params.reason,
      actor: params.actor || 'admin',
      note: params.note || `Admin stock adjustment (${prevQty} -> ${nextQty}).`,
      createdAt: params.nowIso,
    });
  }
  return mapInventoryItemRow(upd.rows[0]);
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
