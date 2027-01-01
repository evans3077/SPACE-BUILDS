import test from 'node:test';
import assert from 'node:assert/strict';
import { computeAdminDashboardMetrics } from './adminAnalytics';
import type { CustomBuild, LegalDocument, Order, Product } from '../types';

test('computeAdminDashboardMetrics aggregates real orders, revenue, low stock, categories, and alerts', () => {
  const products = [
    { sku: 'A', name: 'Monitor 1', category: 'Displays', stockQty: 12, lowStockThreshold: 5, isActive: true },
    { sku: 'B', name: 'Monitor 2', category: 'Displays', stockQty: 2, lowStockThreshold: 5, isActive: true },
    { sku: 'C', name: 'Mouse 1', category: 'Input', stockQty: 0, lowStockThreshold: 3, isActive: true },
  ] as Product[];

  const orders = [
    {
      orderNumber: 'SB-1001',
      customerName: 'Sam',
      customerEmail: 'sam@example.com',
      shippingAddress: '1 Main',
      currencyCode: 'USD',
      subtotalDisplay: 500,
      storefrontSaleSavingsDisplay: 0,
      buildTierDiscountDisplay: 0,
      promoDiscountDisplay: 0,
      grandTotalDisplay: 500,
      status: 'Delivered',
      fulfillmentStatus: 'Delivered',
      paymentStatus: 'paid',
      itemsSummary: [{ sku: 'A', name: 'Monitor 1', qty: 1, unitDisplay: 500 }],
      trackingEvents: [],
      createdAt: '2026-03-10T10:00:00Z',
    },
    {
      orderNumber: 'SB-1002',
      customerName: 'Lee',
      customerEmail: 'lee@example.com',
      shippingAddress: '2 Main',
      currencyCode: 'USD',
      subtotalDisplay: 300,
      storefrontSaleSavingsDisplay: 0,
      buildTierDiscountDisplay: 0,
      promoDiscountDisplay: 0,
      grandTotalDisplay: 300,
      status: 'Cancelled',
      fulfillmentStatus: 'Cancelled',
      paymentStatus: 'cancelled',
      itemsSummary: [{ sku: 'B', name: 'Monitor 2', qty: 2, unitDisplay: 150 }],
      trackingEvents: [],
      createdAt: '2026-03-12T10:00:00Z',
    },
    {
      orderNumber: 'SB-1003',
      customerName: 'Mia',
      customerEmail: 'mia@example.com',
      shippingAddress: '3 Main',
      currencyCode: 'USD',
      subtotalDisplay: 200,
      storefrontSaleSavingsDisplay: 0,
      buildTierDiscountDisplay: 0,
      promoDiscountDisplay: 0,
      grandTotalDisplay: 200,
      status: 'Pending Payment',
      fulfillmentStatus: 'Pending Payment',
      paymentStatus: 'pending_payment',
      itemsSummary: [{ sku: 'A', name: 'Monitor 1', qty: 1, unitDisplay: 200 }],
      trackingEvents: [],
      createdAt: '2026-04-02T10:00:00Z',
    },
  ] as Order[];

  const m = computeAdminDashboardMetrics({
    orders,
    products,
    builds: [{ id: 'b1', isActive: true } as CustomBuild],
    promotions: [],
    referralLedger: [],
    legalDocuments: [{ slug: 'terms', title: 'Terms', content: '', isFinalized: false, updatedAt: '' } as LegalDocument],
    baseCurrencyCode: 'USD',
    referenceYear: 2026,
  });

  assert.equal(m.totalOrders, 3);
  assert.equal(m.paidOrDemoOrders, 1);
  assert.equal(m.pendingPaymentOrders, 1);
  assert.equal(m.cancelledOrders, 1);
  assert.equal(m.grossRevenue, 700); // cancelled excluded
  assert.equal(m.averageOrderValue, 350);
  assert.equal(m.lowStockProducts, 1);
  assert.equal(m.outOfStockProducts, 1);
  assert.equal(m.inStockHealthPercent, 66.67);
  assert.equal(m.monthlySeries[2].orderCount, 2); // March
  assert.equal(m.monthlySeries[2].revenue, 500);
  assert.equal(m.monthlySeries[2].paidRevenue, 500);
  assert.equal(m.monthlySeries[3].orderCount, 1); // April
  assert.equal(m.monthlySeries[3].paidRevenue, 0); // pending payment
  assert.equal(m.categoryBreakdown[0].category, 'Displays');
  assert.equal(m.categoryBreakdown[0].count, 2);
  assert.equal(m.recentOrders[0].orderNumber, 'SB-1003');
  assert.ok(m.alerts.some((a) => a.id === 'out-of-stock'));
  assert.ok(m.alerts.some((a) => a.id === 'low-stock'));
  assert.ok(m.alerts.some((a) => a.id === 'pending-orders'));
  assert.ok(m.alerts.some((a) => a.id === 'draft-legal'));
});

test('computeAdminDashboardMetrics handles empty store cleanly with zero NaN values', () => {
  const m = computeAdminDashboardMetrics({
    orders: [],
    products: [],
    builds: [],
    promotions: [],
    referralLedger: [],
    legalDocuments: [],
    referenceYear: 2026,
  });
  assert.equal(m.grossRevenue, 0);
  assert.equal(m.averageOrderValue, 0);
  assert.equal(m.inStockHealthPercent, 100);
  assert.equal(m.fulfillmentCompletionPercent, 100);
  assert.equal(m.categoryBreakdown.length, 0);
  assert.equal(m.recentOrders.length, 0);
  assert.equal(m.alerts.length, 0);
});

test('filterOrdersByDateRange filters by 7d, 30d, 90d, year, and all', async () => {
  const { filterOrdersByDateRange } = await import('./adminAnalytics');
  const now = Date.parse('2026-06-15T12:00:00Z');
  const sample = [
    { orderNumber: 'O-1', createdAt: '2026-06-12T10:00:00Z' }, // 3d ago
    { orderNumber: 'O-2', createdAt: '2026-05-25T10:00:00Z' }, // 21d ago
    { orderNumber: 'O-3', createdAt: '2026-04-01T10:00:00Z' }, // 75d ago
    { orderNumber: 'O-4', createdAt: '2025-12-20T10:00:00Z' }, // prior year
  ] as Order[];

  assert.deepEqual(filterOrdersByDateRange(sample, '7d', now, 2026).map((o) => o.orderNumber), ['O-1']);
  assert.deepEqual(filterOrdersByDateRange(sample, '30d', now, 2026).map((o) => o.orderNumber), ['O-1', 'O-2']);
  assert.deepEqual(filterOrdersByDateRange(sample, '90d', now, 2026).map((o) => o.orderNumber), ['O-1', 'O-2', 'O-3']);
  assert.deepEqual(filterOrdersByDateRange(sample, 'year', now, 2026).map((o) => o.orderNumber), ['O-1', 'O-2', 'O-3']);
  assert.equal(filterOrdersByDateRange(sample, 'all', now, 2026).length, 4);
});

test('buildOverviewMetricsCsv neutralizes spreadsheet formulas and includes sections', async () => {
  const { buildOverviewMetricsCsv } = await import('./adminAnalytics');
  const m = computeAdminDashboardMetrics({
    orders: [
      {
        orderNumber: 'SB-9001',
        customerName: '=HYPERLINK("http://evil")',
        customerEmail: 'a@example.com',
        shippingAddress: '1 Main',
        currencyCode: 'USD',
        subtotalDisplay: 100,
        storefrontSaleSavingsDisplay: 0,
        buildTierDiscountDisplay: 0,
        promoDiscountDisplay: 0,
        grandTotalDisplay: 100,
        status: 'Shipped',
        fulfillmentStatus: 'Shipped',
        paymentStatus: 'paid',
        itemsSummary: [{ sku: 'X', name: 'Test Item', qty: 1, unitDisplay: 100 }],
        trackingEvents: [],
        createdAt: '2026-05-01T10:00:00Z',
      } as Order,
    ],
    products: [],
    builds: [],
    promotions: [],
    referralLedger: [],
    legalDocuments: [],
    referenceYear: 2026,
  });

  const csv = buildOverviewMetricsCsv(m, 'Last 30 Days');
  assert.ok(csv.includes('Last 30 Days'));
  assert.ok(csv.includes('SB-9001'));
  assert.ok(csv.includes("'=HYPERLINK"));
  assert.ok(csv.includes('Monthly Series'));
});

