import type {
  CurrencyConfig,
  CustomBuild,
  CustomerPromotion,
  LegalDocument,
  Order,
  Product,
  ReferralLedgerEntry,
} from '../types';
import { getEffectiveFulfillmentStatus } from './orderStatus';

export interface MonthlyMetricPoint {
  monthIndex: number; // 0..11
  label: string;
  orderCount: number;
  revenue: number;
  paidRevenue: number;
  paidCount: number;
}

export interface CategoryBreakdownRow {
  category: string;
  count: number;
  sharePercent: number;
  lowStockCount: number;
}

export interface AdminAlertItem {
  id: string;
  severity: 'warning' | 'info';
  title: string;
  detail: string;
  targetTab: 'catalog' | 'orders' | 'legal' | 'setup';
}

export interface RecentOrderSummary {
  orderNumber: string;
  customerName: string;
  primaryItemLabel: string;
  itemCount: number;
  totalDisplay: number;
  currencyCode: string;
  statusLabel: string;
  statusTone: 'success' | 'warning' | 'danger' | 'info';
  createdAt: string;
}

export interface AdminDashboardMetrics {
  totalOrders: number;
  paidOrDemoOrders: number;
  pendingPaymentOrders: number;
  cancelledOrders: number;
  grossRevenue: number;
  baseCurrencyCode: string;
  averageOrderValue: number;
  totalProducts: number;
  activeProducts: number;
  lowStockProducts: number;
  outOfStockProducts: number;
  inStockHealthPercent: number;
  fulfillmentCompletionPercent: number;
  activeBuilds: number;
  activePromos: number;
  pendingReferrals: number;
  year: number;
  monthlySeries: MonthlyMetricPoint[];
  categoryBreakdown: CategoryBreakdownRow[];
  recentOrders: RecentOrderSummary[];
  alerts: AdminAlertItem[];
}

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function getOrderStatusTone(statusLabel: string): RecentOrderSummary['statusTone'] {
  const s = statusLabel.toLowerCase();
  if (s === 'delivered' || s === 'payment confirmed') return 'success';
  if (s === 'cancelled' || s === 'payment failed' || s === 'refunded' || s === 'disputed') return 'danger';
  if (s === 'shipped' || s === 'ready for dispatch' || s === 'processing') return 'info';
  return 'warning';
}

/**
 * Computes real, zero-fabricated analytics directly from the live AdminOverviewPayload records.
 */
export function computeAdminDashboardMetrics(input: {
  orders: Order[];
  products: Product[];
  builds: CustomBuild[];
  promotions: CustomerPromotion[];
  referralLedger: ReferralLedgerEntry[];
  legalDocuments: LegalDocument[];
  currencies?: CurrencyConfig[];
  baseCurrencyCode?: string;
  referenceYear?: number;
}): AdminDashboardMetrics {
  const {
    orders,
    products,
    builds,
    promotions,
    referralLedger,
    legalDocuments,
    baseCurrencyCode = 'USD',
    referenceYear,
  } = input;

  const currentYear = new Date().getUTCFullYear();
  let latestOrderYear = 0;
  for (const o of orders) {
    const ts = Date.parse(o.createdAt || '');
    if (Number.isFinite(ts)) {
      const y = new Date(ts).getUTCFullYear();
      if (y > latestOrderYear) latestOrderYear = y;
    }
  }
  const resolvedYear = referenceYear ?? (latestOrderYear > 0 ? latestOrderYear : currentYear);

  const totalProducts = products.length;
  const activeProducts = products.filter((p) => p.isActive).length;
  const lowStockProducts = products.filter((p) => {
    const threshold = p.lowStockThreshold ?? 5;
    return p.isActive && p.stockQty > 0 && p.stockQty <= threshold;
  }).length;
  const outOfStockProducts = products.filter((p) => p.isActive && p.stockQty <= 0).length;
  const healthyActiveProducts = Math.max(0, activeProducts - outOfStockProducts);
  const inStockHealthPercent =
    activeProducts > 0 ? Math.round((healthyActiveProducts / activeProducts) * 10000) / 100 : 100;

  let paidOrDemoOrders = 0;
  let pendingPaymentOrders = 0;
  let cancelledOrders = 0;
  let completedFulfillments = 0;
  let grossRevenue = 0;

  const monthlySeries: MonthlyMetricPoint[] = MONTH_LABELS.map((label, monthIndex) => ({
    monthIndex,
    label,
    orderCount: 0,
    revenue: 0,
    paidRevenue: 0,
    paidCount: 0,
  }));

  for (const order of orders) {
    const effective = getEffectiveFulfillmentStatus(order);
    const isCancelled = effective === 'Cancelled' || order.status === 'Cancelled' || order.paymentStatus === 'cancelled';
    const isRefunded = order.paymentStatus === 'refunded';
    const isPaidOrDemo = order.paymentStatus === 'paid' || order.paymentStatus === 'manual_demo';

    if (isCancelled) {
      cancelledOrders += 1;
    } else if (isPaidOrDemo) {
      paidOrDemoOrders += 1;
    } else if (order.paymentStatus === 'pending_payment' || effective === 'Pending Payment') {
      pendingPaymentOrders += 1;
    }

    if (effective === 'Delivered' || effective === 'Shipped' || effective === 'Payment Confirmed') {
      completedFulfillments += 1;
    }

    if (!isCancelled && !isRefunded) {
      grossRevenue += Number(order.grandTotalDisplay || 0);
    }

    const parsedTs = Date.parse(order.createdAt || '');
    if (Number.isFinite(parsedTs)) {
      const dt = new Date(parsedTs);
      if (dt.getUTCFullYear() === resolvedYear) {
        const pt = monthlySeries[dt.getUTCMonth()];
        pt.orderCount += 1;
        if (!isCancelled && !isRefunded) {
          pt.revenue += Number(order.grandTotalDisplay || 0);
        }
        if (isPaidOrDemo) {
          pt.paidCount += 1;
          if (!isCancelled && !isRefunded) {
            pt.paidRevenue += Number(order.grandTotalDisplay || 0);
          }
        }
      }
    }
  }

  const nonCancelledOrders = Math.max(0, orders.length - cancelledOrders);
  const averageOrderValue = nonCancelledOrders > 0 ? grossRevenue / nonCancelledOrders : 0;
  const fulfillmentCompletionPercent =
    nonCancelledOrders > 0
      ? Math.round((completedFulfillments / nonCancelledOrders) * 10000) / 100
      : 100;

  // Category distribution from real catalog
  const catMap = new Map<string, { count: number; lowStockCount: number }>();
  for (const prod of products) {
    const key = prod.category?.trim() || 'Uncategorized';
    const prev = catMap.get(key) || { count: 0, lowStockCount: 0 };
    prev.count += 1;
    if (prod.isActive && prod.stockQty <= (prod.lowStockThreshold ?? 5)) {
      prev.lowStockCount += 1;
    }
    catMap.set(key, prev);
  }
  const categoryBreakdown: CategoryBreakdownRow[] = Array.from(catMap.entries())
    .map(([category, stats]) => ({
      category,
      count: stats.count,
      sharePercent: totalProducts > 0 ? Math.round((stats.count / totalProducts) * 1000) / 10 : 0,
      lowStockCount: stats.lowStockCount,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  // Recent orders newest first
  const recentOrders: RecentOrderSummary[] = [...orders]
    .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''))
    .slice(0, 6)
    .map((o) => {
      const effectiveStatus = getEffectiveFulfillmentStatus(o);
      const first = o.itemsSummary?.[0];
      const totalItems = (o.itemsSummary || []).reduce((acc, i) => acc + Math.max(1, i.qty || 1), 0);
      return {
        orderNumber: o.orderNumber,
        customerName: o.customerName,
        primaryItemLabel: first ? first.name : o.orderNumber,
        itemCount: totalItems,
        totalDisplay: o.grandTotalDisplay,
        currencyCode: o.currencyCode || baseCurrencyCode,
        statusLabel: effectiveStatus,
        statusTone: getOrderStatusTone(effectiveStatus),
        createdAt: o.createdAt,
      };
    });

  // Actionable alerts derived from live state
  const alerts: AdminAlertItem[] = [];
  if (outOfStockProducts > 0) {
    alerts.push({
      id: 'out-of-stock',
      severity: 'warning',
      title: `${outOfStockProducts} out-of-stock SKU${outOfStockProducts === 1 ? '' : 's'}`,
      detail: 'Restock or deactivate depleted items in Catalog & CSV.',
      targetTab: 'catalog',
    });
  }
  if (lowStockProducts > 0) {
    alerts.push({
      id: 'low-stock',
      severity: 'warning',
      title: `${lowStockProducts} low-stock SKU${lowStockProducts === 1 ? '' : 's'}`,
      detail: 'Inventory has reached the configured reorder threshold.',
      targetTab: 'catalog',
    });
  }
  if (pendingPaymentOrders > 0) {
    alerts.push({
      id: 'pending-orders',
      severity: 'info',
      title: `${pendingPaymentOrders} pending payment order${pendingPaymentOrders === 1 ? '' : 's'}`,
      detail: 'Review awaiting-payment orders or active stock holds.',
      targetTab: 'orders',
    });
  }
  const unfinalizedLegal = legalDocuments.filter((d) => !d.isFinalized).length;
  if (unfinalizedLegal > 0) {
    alerts.push({
      id: 'draft-legal',
      severity: 'info',
      title: `${unfinalizedLegal} draft legal page${unfinalizedLegal === 1 ? '' : 's'}`,
      detail: 'Finalize policy pages before production launch.',
      targetTab: 'legal',
    });
  }

  return {
    totalOrders: orders.length,
    paidOrDemoOrders,
    pendingPaymentOrders,
    cancelledOrders,
    grossRevenue,
    baseCurrencyCode,
    averageOrderValue,
    totalProducts,
    activeProducts,
    lowStockProducts,
    outOfStockProducts,
    inStockHealthPercent,
    fulfillmentCompletionPercent,
    activeBuilds: builds.filter((b) => b.isActive).length,
    activePromos: promotions.length,
    pendingReferrals: referralLedger.filter((r) => r.status === 'pending_hold').length,
    year: resolvedYear,
    monthlySeries,
    categoryBreakdown,
    recentOrders,
    alerts,
  };
}

export type OverviewDateRange = 'year' | '90d' | '30d' | '7d' | 'all';

export const OVERVIEW_DATE_RANGE_OPTIONS: Array<{ id: OverviewDateRange; label: string }> = [
  { id: 'year', label: 'This Year' },
  { id: '90d', label: 'Last 90 Days' },
  { id: '30d', label: 'Last 30 Days' },
  { id: '7d', label: 'Last 7 Days' },
  { id: 'all', label: 'All Time' },
];

export function filterOrdersByDateRange(
  orders: Order[],
  range: OverviewDateRange,
  nowMs: number = Date.now(),
  referenceYear: number = new Date(nowMs).getUTCFullYear()
): Order[] {
  if (range === 'all') return orders;
  const dayMs = 24 * 60 * 60 * 1000;
  return orders.filter((order) => {
    const ts = Date.parse(order.createdAt || '');
    if (!Number.isFinite(ts)) return false;
    if (range === 'year') {
      return new Date(ts).getUTCFullYear() === referenceYear;
    }
    const days = range === '90d' ? 90 : range === '30d' ? 30 : 7;
    return ts >= nowMs - days * dayMs && ts <= nowMs + dayMs;
  });
}

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function buildOverviewMetricsCsv(
  metrics: AdminDashboardMetrics,
  rangeLabel: string
): string {
  const lines: string[] = [];
  const pushRow = (cols: unknown[]) => {
    lines.push(cols.map(escapeCsvCell).join(','));
  };

  pushRow(['Section', 'Metric', 'Value', 'Notes']);
  pushRow(['Summary', 'Date Range', rangeLabel, `Reference Year ${metrics.year}`]);
  pushRow(['Summary', 'Active Catalog SKUs', metrics.activeProducts, `${metrics.totalProducts} total`]);
  pushRow(['Summary', 'Total Orders', metrics.totalOrders, `${metrics.paidOrDemoOrders} settled / recorded`]);
  pushRow(['Summary', 'Pending Payment Orders', metrics.pendingPaymentOrders, '']);
  pushRow(['Summary', 'Cancelled Orders', metrics.cancelledOrders, '']);
  pushRow(['Summary', `Gross Revenue (${metrics.baseCurrencyCode})`, metrics.grossRevenue.toFixed(2), 'Excludes cancelled & refunded']);
  pushRow(['Summary', `Average Order Value (${metrics.baseCurrencyCode})`, metrics.averageOrderValue.toFixed(2), '']);
  pushRow(['Summary', 'Inventory Health (%)', metrics.inStockHealthPercent.toFixed(2), `${metrics.outOfStockProducts} out of stock, ${metrics.lowStockProducts} low stock`]);
  pushRow(['Summary', 'Order Completion (%)', metrics.fulfillmentCompletionPercent.toFixed(2), '']);
  lines.push('');
  pushRow(['Monthly Series', 'Month', 'Orders', 'Settled Orders', `Revenue (${metrics.baseCurrencyCode})`, `Settled Revenue (${metrics.baseCurrencyCode})`]);
  for (const pt of metrics.monthlySeries) {
    pushRow([
      'Monthly',
      `${pt.label} ${metrics.year}`,
      pt.orderCount,
      pt.paidCount,
      pt.revenue.toFixed(2),
      pt.paidRevenue.toFixed(2),
    ]);
  }
  lines.push('');
  pushRow(['Recent Orders', 'Order Number', 'Customer', 'Primary Item', 'Items', 'Total', 'Currency', 'Status']);
  for (const row of metrics.recentOrders) {
    pushRow([
      'Order',
      row.orderNumber,
      row.customerName,
      row.primaryItemLabel,
      row.itemCount,
      row.totalDisplay.toFixed(2),
      row.currencyCode,
      row.statusLabel,
    ]);
  }
  return lines.join('\r\n');
}

