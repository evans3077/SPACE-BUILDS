import assert from 'node:assert/strict';
import test from 'node:test';
import pg from 'pg';
import { advanceOrderSequenceMonotonically, PostgresStoreAdapter } from './adapters/postgresAdapter';
import { getMigrationStatus, runMigrations } from './db/migrator';
import { createCleanProductionDatabase, normalizeLoadedDatabase } from './store';
import type { Order } from '../src/types';

const DATABASE_URL = process.env.DATABASE_URL?.trim();

function makeOrder(orderNumber: string, overrides: Partial<Order> = {}): Order {
  return {
    orderNumber,
    createdAt: new Date().toISOString(),
    customerName: 'Integration Buyer',
    customerEmail: 'pg-test@example.com',
    shippingAddress: '100 Postgres Way, Austin, TX',
    currencyCode: 'USD',
    subtotalDisplay: 1000,
    storefrontSaleSavingsDisplay: 0,
    buildTierDiscountDisplay: 0,
    promoDiscountDisplay: 0,
    grandTotalDisplay: 1000,
    status: 'Pending Payment',
    paymentStatus: 'pending_payment',
    paymentProvider: 'stripe',
    itemsSummary: [{ sku: 'PG-SKU-1', name: 'Test Item', qty: 1, unitDisplay: 1000 }],
    trackingEvents: [],
    ...overrides,
  };
}

test(
  'real PostgreSQL integration: fresh DB migrations, persistence, pagination, inventory concurrency, and monotonic order sequence',
  { skip: !DATABASE_URL && 'DATABASE_URL not set; runs against live Postgres in CI' },
  async () => {
    const pool = new pg.Pool({ connectionString: DATABASE_URL });
    try {
      // 1. Fresh empty-DB migrations (001 through 006)
      const first = await runMigrations(pool);
      assert(first.applied.length >= 6 || first.skipped.length >= 6);
      const status = await getMigrationStatus(pool);
      assert.equal(status.pending.length, 0);
      assert(status.applied.length >= 6);

      // Idempotent second run
      const second = await runMigrations(pool);
      assert.equal(second.applied.length, 0);

      // 2. Initialize adapter A, persist records, verify adapter B sees them cleanly
      const adapterA = new PostgresStoreAdapter({
        pool,
        createSeed: () => createCleanProductionDatabase({ includeSampleProducts: true }),
        normalizeLoaded: (raw) => normalizeLoadedDatabase(raw, { isProduction: true }),
      });
      await adapterA.init();

      const stamp = Date.now();
      const orderNums: string[] = [];
      for (let i = 0; i < 4; i += 1) {
        const num = await adapterA.withTransaction(async (tx) => {
          const nextNum = await tx.nextOrderNumber();
          await tx.insertOrder(
            makeOrder(nextNum, {
              customerEmail: `pg-${stamp}-${i}@example.com`,
              status: i % 2 === 0 ? 'Confirmed' : 'Pending Payment',
            })
          );
          return nextNum;
        });
        orderNums.push(num);
      }

      const adapterB = new PostgresStoreAdapter({
        pool,
        createSeed: () => createCleanProductionDatabase({ includeSampleProducts: true }),
        normalizeLoaded: (raw) => normalizeLoadedDatabase(raw, { isProduction: true }),
      });
      await adapterB.init();

      const page1 = await adapterB.listOrders({ page: 1, pageSize: 2 });
      assert(page1.total >= 4);
      assert.equal(page1.items.length, 2);

      // 3. Monotonic order sequence never regresses
      const beforeSeq = await advanceOrderSequenceMonotonically(pool);
      assert.equal(beforeSeq.advanced, false);

      // 4. Atomic stock reservation concurrency test (last unit)
      const testSku = `PG-CONC-${stamp}`;
      await pool.query(
        `INSERT INTO sb_inventory_items (sku, on_hand_qty, reserved_qty, low_stock_threshold, updated_at)
         VALUES ($1, 1, 0, 1, NOW())`,
        [testSku]
      );

      const attemptReservation = async (idx: number): Promise<boolean> => {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          const res = await client.query(
            `UPDATE sb_inventory_items
             SET reserved_qty = reserved_qty + 1, updated_at = NOW()
             WHERE sku = $1 AND (on_hand_qty - reserved_qty) >= 1
             RETURNING sku`,
            [testSku]
          );
          if (res.rowCount !== 1) {
            await client.query('ROLLBACK');
            return false;
          }
          await client.query('COMMIT');
          return true;
        } catch {
          await client.query('ROLLBACK');
          return false;
        } finally {
          client.release();
        }
      };

      const outcomes = await Promise.all([1, 2, 3, 4, 5].map((i) => attemptReservation(i)));
      const winners = outcomes.filter(Boolean).length;
      assert.equal(winners, 1, 'Exactly one concurrent buyer may reserve the final unit');

      // Clean up test SKU & test orders
      await pool.query('DELETE FROM sb_inventory_items WHERE sku = $1', [testSku]);
      for (const n of orderNums) {
        await pool.query('DELETE FROM sb_orders WHERE order_number = $1', [n]);
      }
    } finally {
      await pool.end();
    }
  }
);
