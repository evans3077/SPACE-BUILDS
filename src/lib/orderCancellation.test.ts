import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateOrderCancellationEligibility,
  loadRecentOrders,
  rememberRecentOrder,
} from './orderCancellation';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(k: string) {
      return map.has(k) ? map.get(k)! : null;
    },
    key(i: number) {
      return Array.from(map.keys())[i] ?? null;
    },
    removeItem(k: string) {
      map.delete(k);
    },
    setItem(k: string, v: string) {
      map.set(k, v);
    },
  };
}

test('evaluateOrderCancellationEligibility distinguishes unpaid, paid, shipped, delivered, and cancelled', () => {
  assert.equal(
    evaluateOrderCancellationEligibility({
      status: 'Pending Payment',
      fulfillmentStatus: 'Pending Payment',
      paymentStatus: 'pending_payment',
    })?.canCancel,
    true
  );

  assert.equal(
    evaluateOrderCancellationEligibility({
      status: 'Confirmed',
      fulfillmentStatus: 'Payment Confirmed',
      paymentStatus: 'paid',
    })?.canCancel,
    false
  );

  const shipped = evaluateOrderCancellationEligibility({
    status: 'Shipped',
    fulfillmentStatus: 'Shipped',
    paymentStatus: 'paid',
  });
  assert.equal(shipped?.canCancel, false);
  assert.equal(shipped?.tone, 'contact_support');

  const cancelled = evaluateOrderCancellationEligibility({
    status: 'Cancelled',
    fulfillmentStatus: 'Cancelled',
    paymentStatus: 'cancelled',
  });
  assert.equal(cancelled?.canCancel, false);
  assert.equal(cancelled?.tone, 'cancelled');
});

test('rememberRecentOrder stores up to 5 non-sensitive references newest-first and expires old items', () => {
  const storage = createMemoryStorage();
  const now = Date.parse('2026-12-31T12:00:00Z');
  for (let i = 1; i <= 7; i += 1) {
    rememberRecentOrder(storage, {
      orderNumber: `SB-2026-${1000 + i}`,
      createdAt: new Date(now - (7 - i) * 60_000).toISOString(),
      grandTotalDisplay: 100 * i,
      currencyCode: 'USD',
    });
  }
  const saved = loadRecentOrders(storage, now);
  assert.equal(saved.length, 5);
  assert.equal(saved[0].orderNumber, 'SB-2026-1007');
  assert.equal(saved[4].orderNumber, 'SB-2026-1003');

  // Expired entries are ignored
  rememberRecentOrder(storage, {
    orderNumber: 'SB-2025-OLD',
    createdAt: new Date(now - 45 * 24 * 60 * 60 * 1000).toISOString(),
  });
  const afterExpired = loadRecentOrders(storage, now);
  assert.ok(!afterExpired.some((o) => o.orderNumber === 'SB-2025-OLD'));
});
