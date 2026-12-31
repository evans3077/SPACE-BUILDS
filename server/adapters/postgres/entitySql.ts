import crypto from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type {
  Order,
  ReferralLedgerEntry,
  SavedBuild,
} from '../../../src/types';
import {
  ConcurrencyConflictError,
  type CustomerRecord,
  type PasswordResetRecord,
  type ProcessedWebhookEvent,
  type SessionRecord,
  type SpaceBuildsDatabase,
  type WebhookEventClaimResult,
  type WebhookEventStatus,
} from '../types';

export const SNAPSHOT_DOC_KEY = 'primary_store';

// Collections persisted in dedicated relational tables rather than cached in memory
// or stored in the store configuration JSON document.
export const TABLE_BACKED_KEYS = [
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

export type Queryable = Pick<Pool | PoolClient, 'query'>;

export function stripTableBacked(db: SpaceBuildsDatabase): SpaceBuildsDatabase {
  const config: Record<string, unknown> = { ...db };
  for (const key of TABLE_BACKED_KEYS) {
    delete config[key];
  }
  return config as unknown as SpaceBuildsDatabase;
}

export function attachEmptyCollections(config: SpaceBuildsDatabase): SpaceBuildsDatabase {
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

export function sanitizePrefix(raw?: string): string {
  const cleaned = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
  return cleaned.length >= 2 ? cleaned : 'SB';
}

export function formatOrderNumber(seq: number | string, prefix?: string): string {
  const year = new Date().getFullYear();
  return `${sanitizePrefix(prefix)}-${year}-${Number(seq)}`;
}

export async function queryNextOrderNumber(client: Queryable, prefix?: string): Promise<string> {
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

export async function insertOrderRow(client: Queryable, order: Order): Promise<void> {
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

export async function updateOrderRow(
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

export async function insertCustomerRow(client: Queryable, record: CustomerRecord): Promise<void> {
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

export async function updateCustomerRow(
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

export async function insertResetTokenRow(client: Queryable, record: PasswordResetRecord): Promise<void> {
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

export async function insertWebhookEventRow(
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

export const STALE_RECEIVED_LEASE_SECONDS = 120;

export async function claimWebhookEventRow(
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

export async function completeWebhookEventRow(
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

export async function insertSavedBuildRow(client: Queryable, record: SavedBuild): Promise<void> {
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

export async function updateSavedBuildRow(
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

export async function insertReferralLedgerRow(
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

export async function updateReferralLedgerRow(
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

export async function voidPendingReferralsForOrderRows(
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

export async function queryOrderByNumber(client: Queryable, orderNumber: string): Promise<Order | null> {
  const res = await client.query<{ payload: Order }>(
    `SELECT payload FROM sb_orders WHERE LOWER(order_number) = LOWER($1) LIMIT 1`,
    [orderNumber.trim()]
  );
  return res.rows[0]?.payload ?? null;
}

export async function queryOrderByPaymentSession(
  client: Queryable,
  sessionId: string
): Promise<Order | null> {
  const res = await client.query<{ payload: Order }>(
    `SELECT payload FROM sb_orders WHERE payment_session_id = $1 LIMIT 1`,
    [sessionId.trim()]
  );
  return res.rows[0]?.payload ?? null;
}

export async function queryCustomerById(
  client: Queryable,
  id: string
): Promise<CustomerRecord | null> {
  const res = await client.query<{ payload: CustomerRecord }>(
    `SELECT payload FROM sb_customers WHERE id = $1 LIMIT 1`,
    [id]
  );
  return res.rows[0]?.payload ?? null;
}

export async function queryCustomerByEmail(
  client: Queryable,
  email: string
): Promise<CustomerRecord | null> {
  const res = await client.query<{ payload: CustomerRecord }>(
    `SELECT payload FROM sb_customers WHERE LOWER(email) = LOWER($1) LIMIT 1`,
    [email.trim()]
  );
  return res.rows[0]?.payload ?? null;
}

export async function queryCustomerByReferralCode(
  client: Queryable,
  code: string
): Promise<CustomerRecord | null> {
  const res = await client.query<{ payload: CustomerRecord }>(
    `SELECT payload FROM sb_customers WHERE UPPER(referral_code) = UPPER($1) LIMIT 1`,
    [code.trim()]
  );
  return res.rows[0]?.payload ?? null;
}

export async function consumeResetTokenRow(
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

export async function setOrderTrackingTokenHashRow(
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

export async function queryOrderTrackingTokenHash(
  client: Queryable,
  orderNumber: string
): Promise<string | null> {
  const res = await client.query<{ tracking_token_hash: string | null }>(
    `SELECT tracking_token_hash FROM sb_orders WHERE LOWER(order_number) = LOWER($1) LIMIT 1`,
    [orderNumber.trim()]
  );
  return res.rows[0]?.tracking_token_hash ?? null;
}

export async function anonymizeOrdersForCustomerRows(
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

export async function deleteSavedBuildsForCustomerRows(
  client: Queryable,
  customerId: string
): Promise<number> {
  const res = await client.query(`DELETE FROM sb_saved_builds WHERE customer_id = $1`, [customerId]);
  return res.rowCount ?? 0;
}

export async function revokeSessionsForSubjectRows(
  client: Queryable,
  sub: string,
  role?: SessionRecord['role']
): Promise<number> {
  const res = role
    ? await client.query(`DELETE FROM sb_sessions WHERE sub = $1 AND role = $2`, [sub, role])
    : await client.query(`DELETE FROM sb_sessions WHERE sub = $1`, [sub]);
  return res.rowCount ?? 0;
}

