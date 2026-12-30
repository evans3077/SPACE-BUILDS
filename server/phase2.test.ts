import test from 'node:test';
import assert from 'node:assert/strict';
import type { Pool, PoolClient } from 'pg';
import type { Order, ReferralLedgerEntry } from '../src/types';
import { LocalJsonStoreAdapter } from './adapters/localJsonAdapter';
import { advanceOrderSequenceMonotonically, PostgresStoreAdapter } from './adapters/postgresAdapter';
import { ConcurrencyConflictError } from './adapters/types';
import { getMigrationStatus, runMigrations } from './db/migrator';
import { createCleanProductionDatabase, createInitialSeedDatabase, normalizeLoadedDatabase } from './store';

interface FakeDbState {
  migrations: Map<string, { version: string; name: string; checksum: string; applied_at: Date }>;
  storeDoc: { payload: unknown; version: number } | null;
  orders: Map<string, { payload: Order; version: number; status: string; customerId: string | null; customerEmail: string; paymentSessionId: string | null; createdAt: string }>;
  customers: Map<string, { payload: Record<string, unknown>; version: number; email: string; referralCode: string; createdAt: string }>;
  referrals: Map<string, { payload: ReferralLedgerEntry; version: number; referrerCustomerId: string; orderNumber: string; status: string; createdAt: string }>;
  savedBuilds: Map<string, { payload: Record<string, unknown>; version: number; customerId: string | null; updatedAt: string }>;
  webhooks: Set<string>;
  seq: { last_value: number; is_called: boolean };
}

function createFakePool(initialSeq = { last_value: 2000, is_called: false }) {
  const state: FakeDbState = {
    migrations: new Map(),
    storeDoc: null,
    orders: new Map(),
    customers: new Map(),
    referrals: new Map(),
    savedBuilds: new Map(),
    webhooks: new Set(),
    seq: { ...initialSeq },
  };

  const queryLog: Array<{ sql: string; params?: unknown[] }> = [];
  let setvalCalls: number[] = [];
  let failNextInsertTable: string | null = null;
  let failNextMigrationMatch: string | null = null;

  function cloneState(s: FakeDbState): FakeDbState {
    return {
      migrations: new Map(Array.from(s.migrations.entries()).map(([k, v]) => [k, { ...v }])),
      storeDoc: s.storeDoc ? structuredClone(s.storeDoc) : null,
      orders: new Map(Array.from(s.orders.entries()).map(([k, v]) => [k, structuredClone(v)])),
      customers: new Map(Array.from(s.customers.entries()).map(([k, v]) => [k, structuredClone(v)])),
      referrals: new Map(Array.from(s.referrals.entries()).map(([k, v]) => [k, structuredClone(v)])),
      savedBuilds: new Map(Array.from(s.savedBuilds.entries()).map(([k, v]) => [k, structuredClone(v)])),
      webhooks: new Set(s.webhooks),
      seq: { ...s.seq },
    };
  }

  function applyQuery(target: FakeDbState, rawSql: string, params: unknown[] = []): { rows: Record<string, unknown>[]; rowCount: number } {
    const sql = rawSql.replace(/\s+/g, ' ').trim();
    queryLog.push({ sql, params });

    if (/pg_advisory_xact_lock|CREATE TABLE IF NOT EXISTS schema_migrations/i.test(sql)) {
      return { rows: [], rowCount: 0 };
    }
    if (/SELECT version, name, checksum FROM schema_migrations/i.test(sql)) {
      return { rows: Array.from(target.migrations.values()), rowCount: target.migrations.size };
    }
    if (/SELECT version, name, applied_at FROM schema_migrations/i.test(sql)) {
      return { rows: Array.from(target.migrations.values()), rowCount: target.migrations.size };
    }
    if (/INSERT INTO schema_migrations/i.test(sql)) {
      const [version, name, checksum] = params as [string, string, string];
      target.migrations.set(version, { version, name, checksum, applied_at: new Date() });
      return { rows: [], rowCount: 1 };
    }
    if (failNextMigrationMatch && sql.includes(failNextMigrationMatch)) {
      failNextMigrationMatch = null;
      throw new Error('Simulated migration DDL failure');
    }
    if (/CREATE TABLE IF NOT EXISTS sb_|CREATE INDEX IF NOT EXISTS|ALTER TABLE sb_|CREATE SEQUENCE IF NOT EXISTS sb_order_seq/i.test(sql)) {
      return { rows: [], rowCount: 0 };
    }

    // Sequence queries
    if (/SELECT last_value, is_called FROM sb_order_seq/i.test(sql)) {
      return { rows: [{ last_value: String(target.seq.last_value), is_called: target.seq.is_called }], rowCount: 1 };
    }
    if (/SELECT nextval\('sb_order_seq'\)/i.test(sql)) {
      if (target.seq.is_called) {
        target.seq.last_value += 1;
      } else {
        target.seq.is_called = true;
      }
      return { rows: [{ seq: String(target.seq.last_value) }], rowCount: 1 };
    }
    if (/SELECT setval\('sb_order_seq'/i.test(sql)) {
      const nextVal = Number(params[0]);
      setvalCalls.push(nextVal);
      target.seq.last_value = nextVal;
      target.seq.is_called = true;
      return { rows: [{ setval: String(nextVal) }], rowCount: 1 };
    }
    if (/SELECT COALESCE\(MAX\(\(regexp_match\(order_number/i.test(sql)) {
      let maxNum = 0;
      for (const orderKey of target.orders.keys()) {
        const m = orderKey.match(/^SB-\d{4}-(\d+)$/i);
        if (m) maxNum = Math.max(maxNum, Number(m[1]));
      }
      return { rows: [{ max_num: String(maxNum) }], rowCount: 1 };
    }

    // Store document (config only)
    if (/SELECT payload, version FROM sb_store_documents/i.test(sql)) {
      if (!target.storeDoc) return { rows: [], rowCount: 0 };
      return { rows: [{ payload: structuredClone(target.storeDoc.payload), version: target.storeDoc.version }], rowCount: 1 };
    }
    if (/INSERT INTO sb_store_documents/i.test(sql)) {
      if (target.storeDoc) return { rows: [], rowCount: 0 };
      target.storeDoc = { payload: JSON.parse(String(params[1])), version: 1 };
      return { rows: [{ version: 1 }], rowCount: 1 };
    }
    if (/UPDATE sb_store_documents/i.test(sql)) {
      if (!target.storeDoc) return { rows: [], rowCount: 0 };
      if (params.length >= 3 && Number(params[2]) !== target.storeDoc.version) {
        return { rows: [], rowCount: 0 };
      }
      target.storeDoc.payload = JSON.parse(String(params[1]));
      target.storeDoc.version += 1;
      return { rows: [{ version: target.storeDoc.version }], rowCount: 1 };
    }

    // Orders
    if (/INSERT INTO sb_orders/i.test(sql)) {
      if (failNextInsertTable === 'sb_orders') {
        failNextInsertTable = null;
        throw new Error('Simulated order insert failure');
      }
      const payload = JSON.parse(String(params[9])) as Order;
      const existing = target.orders.get(payload.orderNumber);
      target.orders.set(payload.orderNumber, {
        payload,
        version: existing ? existing.version + 1 : 1,
        status: payload.status,
        customerId: payload.customerId ?? null,
        customerEmail: payload.customerEmail,
        paymentSessionId: payload.paymentSessionId ?? null,
        createdAt: payload.createdAt || new Date().toISOString(),
      });
      return { rows: [], rowCount: 1 };
    }
    if (/UPDATE sb_orders SET/i.test(sql)) {
      const targetNum = String(params[0]).toLowerCase();
      const entry = Array.from(target.orders.entries()).find(([k]) => k.toLowerCase() === targetNum);
      if (!entry) return { rows: [], rowCount: 0 };
      if (/AND version = \$\d+/.test(sql)) {
        const expected = Number(params[params.length - 1]);
        if (entry[1].version !== expected) return { rows: [], rowCount: 0 };
      }
      const nextPayload = JSON.parse(String(params[9])) as Order;
      target.orders.set(entry[0], {
        payload: nextPayload,
        version: entry[1].version + 1,
        status: nextPayload.status,
        customerId: nextPayload.customerId ?? null,
        customerEmail: nextPayload.customerEmail,
        paymentSessionId: nextPayload.paymentSessionId ?? null,
        createdAt: entry[1].createdAt,
      });
      return { rows: [], rowCount: 1 };
    }
    if (/SELECT payload FROM sb_orders WHERE LOWER\(order_number\) = LOWER\(\$1\)/i.test(sql)) {
      const needle = String(params[0]).toLowerCase();
      const found = Array.from(target.orders.values()).find((o) => o.payload.orderNumber.toLowerCase() === needle);
      return found ? { rows: [{ payload: structuredClone(found.payload) }], rowCount: 1 } : { rows: [], rowCount: 0 };
    }
    if (/SELECT payload FROM sb_orders WHERE payment_session_id = \$1/i.test(sql)) {
      const found = Array.from(target.orders.values()).find((o) => o.paymentSessionId === String(params[0]));
      return found ? { rows: [{ payload: structuredClone(found.payload) }], rowCount: 1 } : { rows: [], rowCount: 0 };
    }
    if (/SELECT COUNT\(\*\)::text AS total FROM sb_orders/i.test(sql)) {
      let rows = Array.from(target.orders.values());
      if (sql.includes('status = $') && params.length > 0) {
        const statusVal = params[params.length - 1];
        rows = rows.filter((o) => o.status === statusVal);
      }
      return { rows: [{ total: String(rows.length) }], rowCount: 1 };
    }
    if (/SELECT payload FROM sb_orders.*LIMIT \$\d+ OFFSET \$\d+/i.test(sql)) {
      let rows = Array.from(target.orders.values());
      if (sql.includes('status = $')) {
        const statusVal = params[0];
        rows = rows.filter((o) => o.status === statusVal);
      }
      rows.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      const limit = Number(params[params.length - 2]);
      const offset = Number(params[params.length - 1]);
      const slice = rows.slice(offset, offset + limit).map((r) => ({ payload: structuredClone(r.payload) }));
      return { rows: slice, rowCount: slice.length };
    }

    // Referrals
    if (/INSERT INTO sb_referral_ledger/i.test(sql)) {
      if (failNextInsertTable === 'sb_referral_ledger') {
        failNextInsertTable = null;
        throw new Error('Simulated referral insert failure');
      }
      const payload = JSON.parse(String(params[6])) as ReferralLedgerEntry;
      target.referrals.set(payload.id, {
        payload,
        version: 1,
        referrerCustomerId: payload.referrerCustomerId,
        orderNumber: payload.orderNumber,
        status: payload.status,
        createdAt: payload.createdAt,
      });
      return { rows: [], rowCount: 1 };
    }
    if (/UPDATE sb_referral_ledger SET status = 'voided'/i.test(sql)) {
      const orderNum = String(params[0]).toLowerCase();
      let count = 0;
      for (const rec of target.referrals.values()) {
        if (rec.orderNumber.toLowerCase() === orderNum && rec.status === 'pending_hold') {
          rec.status = 'voided';
          rec.payload = { ...rec.payload, status: 'voided' };
          rec.version += 1;
          count += 1;
        }
      }
      return { rows: [], rowCount: count };
    }

    // Webhooks
    if (/INSERT INTO sb_webhook_events/i.test(sql)) {
      const id = String(params[0]);
      if (target.webhooks.has(id)) return { rows: [], rowCount: 0 };
      target.webhooks.add(id);
      return { rows: [], rowCount: 1 };
    }

    // Health
    if (sql === 'SELECT 1') {
      return { rows: [{ '?column?': 1 }], rowCount: 1 };
    }

    // Fallback for seed inserts on customers/saved builds
    if (/INSERT INTO sb_customers/i.test(sql)) {
      const payload = JSON.parse(String(params[3])) as Record<string, unknown>;
      const id = String(params[0]);
      target.customers.set(id, {
        payload,
        version: 1,
        email: String(params[1]),
        referralCode: String(params[2]),
        createdAt: String(payload.createdAt || new Date().toISOString()),
      });
      return { rows: [], rowCount: 1 };
    }
    if (/SELECT COUNT\(\*\)::text AS total FROM sb_customers/i.test(sql)) {
      return { rows: [{ total: String(target.customers.size) }], rowCount: 1 };
    }
    if (/SELECT payload FROM sb_customers.*LIMIT \$\d+ OFFSET \$\d+/i.test(sql)) {
      const rows = Array.from(target.customers.values());
      const limit = Number(params[params.length - 2]);
      const offset = Number(params[params.length - 1]);
      return {
        rows: rows.slice(offset, offset + limit).map((r) => ({ payload: structuredClone(r.payload) })),
        rowCount: Math.min(limit, rows.length),
      };
    }

    return { rows: [], rowCount: 0 };
  }

  let txDepth = 0;
  let txSnapshot: FakeDbState | null = null;

  const pool = {
    async query(sql: string, params?: unknown[]) {
      return applyQuery(state, sql, params);
    },
    async connect(): Promise<PoolClient> {
      let working = state;
      return {
        async query(sql: string, params?: unknown[]) {
          const norm = sql.trim().toUpperCase();
          if (norm === 'BEGIN') {
            txDepth += 1;
            if (txDepth === 1) {
              txSnapshot = cloneState(state);
              working = state;
            }
            return { rows: [], rowCount: 0 };
          }
          if (norm === 'COMMIT') {
            txDepth = Math.max(0, txDepth - 1);
            if (txDepth === 0) txSnapshot = null;
            return { rows: [], rowCount: 0 };
          }
          if (norm === 'ROLLBACK') {
            if (txSnapshot) {
              state.migrations = txSnapshot.migrations;
              state.storeDoc = txSnapshot.storeDoc;
              state.orders = txSnapshot.orders;
              state.customers = txSnapshot.customers;
              state.referrals = txSnapshot.referrals;
              state.savedBuilds = txSnapshot.savedBuilds;
              state.webhooks = txSnapshot.webhooks;
              state.seq = txSnapshot.seq;
              txSnapshot = null;
            }
            txDepth = 0;
            return { rows: [], rowCount: 0 };
          }
          return applyQuery(working, sql, params);
        },
        release() {
          // noop
        },
      } as unknown as PoolClient;
    },
    async end() {
      // noop
    },
  } as unknown as Pool;

  return {
    pool,
    state,
    queryLog,
    getSetvalCalls: () => setvalCalls,
    clearSetvalCalls: () => {
      setvalCalls = [];
    },
    failNextInsert(table: string) {
      failNextInsertTable = table;
    },
    failNextMigrationSql(match: string) {
      failNextMigrationMatch = match;
    },
  };
}

function makeOrder(orderNumber: string, overrides: Partial<Order> = {}): Order {
  return {
    orderNumber,
    customerEmail: 'buyer@example.com',
    customerName: 'Test Buyer',
    shippingAddress: '100 Main St',
    currencyCode: 'USD',
    subtotalDisplay: 1000,
    storefrontSaleSavingsDisplay: 0,
    buildTierDiscountDisplay: 0,
    promoDiscountDisplay: 0,
    grandTotalDisplay: 1000,
    status: 'Pending Payment',
    paymentStatus: 'pending_payment',
    paymentProvider: 'stripe',
    itemsSummary: [{ sku: 'SB-SYS-001', name: 'Workstation', qty: 1, unitDisplay: 1000 }],
    trackingEvents: [],
    createdAt: '2026-12-10T10:00:00.000Z',
    ...overrides,
  };
}

test('versioned migrations initialize a fresh empty DB idempotently and roll back on failure', async () => {
  const fake = createFakePool();

  // First run applies 001 through 006
  const firstRun = await runMigrations(fake.pool);
  assert.deepEqual(firstRun.applied, [
    '001_init.sql',
    '002_phase2_scalability.sql',
    '003_phase3_security.sql',
    '004_phase4_stripe_payments.sql',
    '005_phase5_inventory_shipping_orders.sql',
    '006_phase6_whitelabel_media.sql',
  ]);
  assert.deepEqual(firstRun.skipped, []);

  // Second run skips all six cleanly
  const secondRun = await runMigrations(fake.pool);
  assert.deepEqual(secondRun.applied, []);
  assert.deepEqual(secondRun.skipped, [
    '001_init.sql',
    '002_phase2_scalability.sql',
    '003_phase3_security.sql',
    '004_phase4_stripe_payments.sql',
    '005_phase5_inventory_shipping_orders.sql',
    '006_phase6_whitelabel_media.sql',
  ]);

  const status = await getMigrationStatus(fake.pool);
  assert.equal(status.applied.length, 6);
  assert.equal(status.pending.length, 0);

  // Failing migration rolls back and never records partial version
  fake.failNextMigrationSql('BROKEN_SQL_MARKER');
  await assert.rejects(() =>
    runMigrations(fake.pool, {
      migrations: [
        { version: '007', name: '007_broken.sql', sql: 'SELECT BROKEN_SQL_MARKER;', checksum: 'abc' },
      ],
    })
  );
  assert.equal(fake.state.migrations.has('007'), false);
});

test('fresh empty PostgresStoreAdapter init stores config only (no full in-memory entity snapshots) and guards stale overwrites', async () => {
  const fake = createFakePool();
  const adapterA = new PostgresStoreAdapter({
    pool: fake.pool,
    createSeed: () => createCleanProductionDatabase({ includeSampleProducts: true }),
    normalizeLoaded: (raw) => normalizeLoadedDatabase(raw, { isProduction: true }),
  });

  await adapterA.init();
  assert.equal(fake.state.migrations.size, 6);

  // Add an order directly in Postgres
  await adapterA.insertOrder(makeOrder('SB-2026-2001'));

  // getSnapshot() must NOT cache or return unbounded entity collections
  const snap = adapterA.getSnapshot();
  assert.equal(snap.orders.length, 0);
  assert.equal(snap.customers.length, 0);
  assert.equal(snap.savedBuilds.length, 0);
  assert.equal(snap.referralLedger.length, 0);

  // Targeted lookup retrieves the order directly from Postgres
  const found = await adapterA.findOrderByNumber('sb-2026-2001');
  assert.equal(found?.orderNumber, 'SB-2026-2001');

  // Second instance reads version 1
  const adapterB = new PostgresStoreAdapter({
    pool: fake.pool,
    createSeed: () => createCleanProductionDatabase(),
    normalizeLoaded: (raw) => normalizeLoadedDatabase(raw, { isProduction: true }),
  });
  await adapterB.init();

  // Instance A saves config (version 1 -> 2)
  const nextA = adapterA.getSnapshot();
  nextA.storeProfile.storeName = 'Updated By Instance A';
  await adapterA.saveSnapshot(nextA);

  // Instance B is now stale (still version 1) -> must reject overwrite with ConcurrencyConflictError
  const nextB = adapterB.getSnapshot();
  nextB.storeProfile.storeName = 'Stale Overwrite From B';
  await assert.rejects(() => adapterB.saveSnapshot(nextB), ConcurrencyConflictError);

  assert.equal(
    (fake.state.storeDoc?.payload as { storeProfile: { storeName: string } }).storeProfile.storeName,
    'Updated By Instance A'
  );

  // Optimistic concurrency guard on entity update
  await assert.rejects(
    () => adapterA.updateOrder(makeOrder('SB-2026-2001', { status: 'Confirmed' }), 999),
    ConcurrencyConflictError
  );
  // Matching version succeeds
  await adapterA.updateOrder(makeOrder('SB-2026-2001', { status: 'Confirmed' }), 1);
  assert.equal(fake.state.orders.get('SB-2026-2001')?.version, 2);
});

test('order sequence never regresses on re-init and only advances when MAX(existing) > current_seq', async () => {
  // Case A: Sequence already advanced past max existing order -> NO setval call
  const fakeAdvanced = createFakePool({ last_value: 2500, is_called: true });
  fakeAdvanced.state.orders.set('SB-2026-2010', {
    payload: makeOrder('SB-2026-2010'),
    version: 1,
    status: 'Confirmed',
    customerId: null,
    customerEmail: 'a@example.com',
    paymentSessionId: null,
    createdAt: '2026-12-01T00:00:00Z',
  });

  const resA = await advanceOrderSequenceMonotonically(fakeAdvanced.pool);
  assert.equal(resA.advanced, false);
  assert.equal(resA.currentSeq, 2500);
  assert.deepEqual(fakeAdvanced.getSetvalCalls(), []);
  assert.equal(fakeAdvanced.state.seq.last_value, 2500);

  // Case B: Empty DB with initial sequence 2000 (is_called=false) -> NO setval call
  const fakeEmpty = createFakePool({ last_value: 2000, is_called: false });
  const resB = await advanceOrderSequenceMonotonically(fakeEmpty.pool);
  assert.equal(resB.advanced, false);
  assert.deepEqual(fakeEmpty.getSetvalCalls(), []);

  // Case C: Imported order higher than current sequence -> advances forward safely
  const fakeImported = createFakePool({ last_value: 2000, is_called: false });
  fakeImported.state.orders.set('SB-2026-3450', {
    payload: makeOrder('SB-2026-3450'),
    version: 1,
    status: 'Confirmed',
    customerId: null,
    customerEmail: 'b@example.com',
    paymentSessionId: null,
    createdAt: '2026-12-01T00:00:00Z',
  });
  const resC = await advanceOrderSequenceMonotonically(fakeImported.pool);
  assert.equal(resC.advanced, true);
  assert.equal(resC.currentSeq, 3450);
  assert.deepEqual(fakeImported.getSetvalCalls(), [3450]);
});

test('database-level pagination and status filtering return accurate slices and totals', async () => {
  const fake = createFakePool();
  const adapter = new PostgresStoreAdapter({
    pool: fake.pool,
    createSeed: () => createCleanProductionDatabase(),
    normalizeLoaded: (raw) => normalizeLoadedDatabase(raw, { isProduction: true }),
  });
  await adapter.init();

  for (let i = 1; i <= 5; i += 1) {
    await adapter.insertOrder(
      makeOrder(`SB-2026-200${i}`, {
        status: i <= 3 ? 'Confirmed' : 'Cancelled',
        createdAt: `2026-12-0${i}T12:00:00.000Z`,
      })
    );
  }

  const page1 = await adapter.listOrders({ page: 1, pageSize: 2 });
  assert.equal(page1.total, 5);
  assert.equal(page1.totalPages, 3);
  assert.equal(page1.items.length, 2);
  assert.equal(page1.items[0].orderNumber, 'SB-2026-2005');

  const page3 = await adapter.listOrders({ page: 3, pageSize: 2 });
  assert.equal(page3.items.length, 1);
  assert.equal(page3.items[0].orderNumber, 'SB-2026-2001');

  const confirmedOnly = await adapter.listOrders({ status: 'Confirmed', page: 1, pageSize: 10 });
  assert.equal(confirmedOnly.total, 3);
  assert.equal(confirmedOnly.items.length, 3);
});

test('multi-step checkout transaction rolls back order insert when referral ledger write fails', async () => {
  const fake = createFakePool();
  const adapter = new PostgresStoreAdapter({
    pool: fake.pool,
    createSeed: () => createCleanProductionDatabase(),
    normalizeLoaded: (raw) => normalizeLoadedDatabase(raw, { isProduction: true }),
  });
  await adapter.init();

  fake.failNextInsert('sb_referral_ledger');

  await assert.rejects(() =>
    adapter.withTransaction(async (tx) => {
      const orderNum = await tx.nextOrderNumber();
      await tx.insertOrder(makeOrder(orderNum));
      await tx.insertReferralLedgerEntry({
        id: 'ref-tx-fail',
        referrerCustomerId: 'cust-1',
        orderNumber: orderNum,
        orderTotalUsd: 1000,
        commissionUsd: 50,
        status: 'pending_hold',
        createdAt: '2026-12-10T10:00:00.000Z',
      });
    })
  );

  // Order must NOT exist after rollback
  assert.equal(fake.state.orders.size, 0);
  assert.equal(fake.state.referrals.size, 0);

  // LocalJsonStoreAdapter transaction also rolls back cleanly on failure
  const local = new LocalJsonStoreAdapter({
    filePath: null,
    mode: 'memory',
    isServerless: true,
    createSeed: createInitialSeedDatabase,
    normalizeLoaded: normalizeLoadedDatabase,
  });
  await local.init();
  const beforeCount = (await local.listOrders()).total;

  await assert.rejects(() =>
    local.withTransaction(async (tx) => {
      const orderNum = await tx.nextOrderNumber();
      await tx.insertOrder(makeOrder(orderNum));
      throw new Error('Abort local transaction');
    })
  );

  assert.equal((await local.listOrders()).total, beforeCount);
});
