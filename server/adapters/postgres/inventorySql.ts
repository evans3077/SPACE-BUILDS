import crypto from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type {
  InventoryAdjustmentReason,
  InventoryAdjustmentRecord,
  InventoryItemRecord,
  StockReservationRecord,
} from '../../../src/types';
import {
  InsufficientStockError,
  type InsufficientStockItem,
  type StockLineRequest,
} from '../types';

type Queryable = Pick<Pool | PoolClient, 'query'>;

export function aggregateStockLines(items: StockLineRequest[]): Array<{ sku: string; qty: number; name?: string }> {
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

export function mapInventoryItemRow(row: {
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

export async function insertInventoryAdjustmentRow(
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

export async function releaseExpiredStockReservationsRows(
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

export async function reserveStockForOrderRows(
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

export async function consumeStockForOrderRows(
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

export async function releaseStockReservationsForOrderRows(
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

export async function restoreStockForOrderRows(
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

export async function upsertInventoryItemRow(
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

