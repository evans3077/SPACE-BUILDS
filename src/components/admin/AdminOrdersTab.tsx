import React from 'react';
import {
  AlertTriangle,
  ChevronRight,
  Download,
  MessageSquarePlus,
  Package,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Truck,
  X,
} from 'lucide-react';
import type { FulfillmentStatus, Order, ShippingRuleConfig } from '../../types';
import {
  FULFILLMENT_STATUS_OPTIONS,
  formatPaymentStatusLabel,
  getEffectiveFulfillmentStatus,
  toLegacyStatusFromFulfillment,
} from '../../lib/orderStatus';
import { useFocusTrap } from '../AccessibleModal';
import type { OrderStatusDraft } from './types';

export interface ReconciliationResultItem {
  orderNumber: string;
  localStatus: string;
  remoteStatus?: string;
  localAmountMinor: number | null;
  remoteAmountMinor?: number | null;
  localRefundedMinor?: number;
  remoteRefundedMinor?: number;
  currencyCode: string;
  state: 'in_sync' | 'mismatch' | 'stripe_error' | 'not_applicable_demo';
  issues: string[];
}

export interface ReconciliationReport {
  mode: 'demo_manual' | 'live_gateway';
  provider: string;
  summary: {
    checked: number;
    inSync: number;
    mismatches: number;
    errors: number;
    demoSkipped: number;
  };
  results: ReconciliationResultItem[];
}

interface AdminOrdersTabProps {
  orders: Order[];
  city: string;
  storeName?: string;
  shippingRules?: ShippingRuleConfig;
  orderStatusDrafts: Record<string, OrderStatusDraft>;
  isDemoMode: boolean;
  reconciliation?: ReconciliationReport | null;
  reconcileLoading?: boolean;
  refundingOrder?: string | null;
  onOrderStatusDraftsChange: React.Dispatch<React.SetStateAction<Record<string, OrderStatusDraft>>>;
  onUpdateOrder: (orderNumber: string) => void;
  onAddOrderNote?: (orderNumber: string, text: string) => Promise<void> | void;
  onExportOrdersCsv?: (filters: { search?: string; fulfillmentStatus?: string; paymentStatus?: string }) => Promise<void> | void;
  onSaveShippingRules?: (rules: ShippingRuleConfig) => Promise<void> | void;
  onRefundOrder?: (
    orderNumber: string,
    payload: {
      amountDisplay?: number;
      reason: 'duplicate' | 'fraudulent' | 'requested_by_customer';
    }
  ) => Promise<void> | void;
  onRunReconciliation?: () => Promise<void> | void;
  onSyncReconcileOrder?: (orderNumber: string) => Promise<void> | void;
}

function getFulfillmentBadgeClass(status: string): string {
  const s = status.toLowerCase();
  if (s === 'delivered' || s === 'payment confirmed') {
    return 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300';
  }
  if (s === 'cancelled' || s === 'payment failed') {
    return 'bg-rose-500/12 text-rose-700 dark:text-rose-300';
  }
  if (s === 'shipped' || s === 'ready for dispatch' || s === 'processing') {
    return 'bg-sky-500/12 text-sky-700 dark:text-sky-300';
  }
  return 'bg-amber-500/12 text-amber-700 dark:text-amber-300';
}

function getPaymentBadgeClass(status?: string): string {
  const s = (status || '').toLowerCase();
  if (s === 'paid') return 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300';
  if (s === 'failed' || s === 'cancelled' || s === 'disputed' || s === 'refunded') {
    return 'bg-rose-500/12 text-rose-700 dark:text-rose-300';
  }
  if (s === 'partially_refunded' || s === 'manual_demo') {
    return 'bg-sky-500/12 text-sky-700 dark:text-sky-300';
  }
  return 'bg-amber-500/12 text-amber-700 dark:text-amber-300';
}

export const AdminOrdersTab: React.FC<AdminOrdersTabProps> = ({
  orders,
  city,
  storeName = 'Online Store',
  shippingRules,
  orderStatusDrafts,
  isDemoMode,
  reconciliation = null,
  reconcileLoading = false,
  refundingOrder = null,
  onOrderStatusDraftsChange,
  onUpdateOrder,
  onAddOrderNote,
  onExportOrdersCsv,
  onSaveShippingRules,
  onRefundOrder,
  onRunReconciliation,
  onSyncReconcileOrder,
}) => {
  const [searchQuery, setSearchQuery] = React.useState('');
  const [fulfillmentFilter, setFulfillmentFilter] = React.useState('');
  const [paymentFilter, setPaymentFilter] = React.useState('');
  const [selectedOrderNumber, setSelectedOrderNumber] = React.useState<string | null>(null);
  const [refundAmounts, setRefundAmounts] = React.useState<Record<string, string>>({});
  const [refundReasons, setRefundReasons] = React.useState<
    Record<string, 'duplicate' | 'fraudulent' | 'requested_by_customer'>
  >({});
  const [noteDrafts, setNoteDrafts] = React.useState<Record<string, string>>({});
  const [invoiceOrder, setInvoiceOrder] = React.useState<Order | null>(null);
  const [shippingPanelOpen, setShippingPanelOpen] = React.useState(false);
  const [shippingDraft, setShippingDraft] = React.useState<ShippingRuleConfig | null>(
    shippingRules || null
  );
  const [restrictedInput, setRestrictedInput] = React.useState(
    (shippingRules?.restrictedCountries || []).join(', ')
  );

  const drawerRef = React.useRef<HTMLDivElement | null>(null);
  const invoiceModalRef = React.useRef<HTMLDivElement | null>(null);

  useFocusTrap({
    isOpen: Boolean(selectedOrderNumber) && !invoiceOrder,
    containerRef: drawerRef,
    onClose: () => setSelectedOrderNumber(null),
  });

  useFocusTrap({
    isOpen: Boolean(invoiceOrder),
    containerRef: invoiceModalRef,
    onClose: () => setInvoiceOrder(null),
  });

  React.useEffect(() => {
    if (shippingRules) {
      setShippingDraft(shippingRules);
      setRestrictedInput((shippingRules.restrictedCountries || []).join(', '));
    }
  }, [shippingRules]);

  const reconcileByOrder = React.useMemo(() => {
    const map = new Map<string, ReconciliationResultItem>();
    reconciliation?.results.forEach((r) => map.set(r.orderNumber, r));
    return map;
  }, [reconciliation]);

  const orderStats = React.useMemo(() => {
    let awaitingPayment = 0;
    let inFulfillment = 0;
    let cancelledOrRefunded = 0;
    for (const o of orders) {
      const f = getEffectiveFulfillmentStatus(o);
      if (f === 'Cancelled' || o.paymentStatus === 'cancelled' || o.paymentStatus === 'refunded') {
        cancelledOrRefunded += 1;
      } else if (o.paymentStatus === 'pending_payment' || f === 'Pending Payment') {
        awaitingPayment += 1;
      } else {
        inFulfillment += 1;
      }
    }
    return { total: orders.length, awaitingPayment, inFulfillment, cancelledOrRefunded };
  }, [orders]);

  const filteredOrders = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      const fStatus = getEffectiveFulfillmentStatus(order);
      if (fulfillmentFilter && fStatus !== fulfillmentFilter) return false;
      if (paymentFilter && (order.paymentStatus || '') !== paymentFilter) return false;
      if (!q) return true;
      return (
        order.orderNumber.toLowerCase().includes(q) ||
        order.customerName.toLowerCase().includes(q) ||
        order.customerEmail.toLowerCase().includes(q) ||
        (order.trackingNumber || '').toLowerCase().includes(q) ||
        (order.carrierName || '').toLowerCase().includes(q)
      );
    });
  }, [orders, searchQuery, fulfillmentFilter, paymentFilter]);

  const selectedOrder = React.useMemo(
    () => (selectedOrderNumber ? orders.find((o) => o.orderNumber === selectedOrderNumber) || null : null),
    [orders, selectedOrderNumber]
  );

  const handleSaveRulesSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!shippingDraft || !onSaveShippingRules) return;
    const restrictedCountries = restrictedInput
      .split(/[,;\s]+/)
      .map((c) => c.trim().toUpperCase())
      .filter((c) => /^[A-Z]{2}$/.test(c));
    void onSaveShippingRules({
      ...shippingDraft,
      restrictedCountries,
    });
  };

  const activeDraft = selectedOrder
    ? orderStatusDrafts[selectedOrder.orderNumber] || {
        status: selectedOrder.status,
        fulfillmentStatus: getEffectiveFulfillmentStatus(selectedOrder),
        carrierName: selectedOrder.carrierName || '',
        trackingNumber: selectedOrder.trackingNumber || '',
        notifyCustomer: true,
        note: '',
        location: `${city} Hub`,
      }
    : null;

  const activeRec = selectedOrder ? reconcileByOrder.get(selectedOrder.orderNumber) : undefined;
  const activeCanRefund =
    selectedOrder &&
    !isDemoMode &&
    Boolean(onRefundOrder) &&
    selectedOrder.paymentProvider === 'stripe' &&
    (selectedOrder.paymentStatus === 'paid' || selectedOrder.paymentStatus === 'partially_refunded');
  const activeRefunded = selectedOrder?.refundedAmountDisplay ?? 0;
  const activeRemaining = selectedOrder
    ? Math.max(0, Math.round((selectedOrder.grandTotalDisplay - activeRefunded) * 100) / 100)
    : 0;

  return (
    <div className="space-y-6">
      {/* Compact TailAdmin Stats Row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <p className="text-xs font-medium text-[var(--text-secondary)]">Total Orders</p>
          <p className="font-display tabular-nums mt-2 text-2xl font-bold text-[var(--text-primary)]">
            {orderStats.total}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <p className="text-xs font-medium text-[var(--text-secondary)]">Awaiting Payment</p>
          <p className="font-display tabular-nums mt-2 text-2xl font-bold text-amber-600 dark:text-amber-300">
            {orderStats.awaitingPayment}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <p className="text-xs font-medium text-[var(--text-secondary)]">Active / Fulfilled</p>
          <p className="font-display tabular-nums mt-2 text-2xl font-bold text-emerald-600 dark:text-emerald-300">
            {orderStats.inFulfillment}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <p className="text-xs font-medium text-[var(--text-secondary)]">Cancelled / Refunded</p>
          <p className="font-display tabular-nums mt-2 text-2xl font-bold text-rose-600 dark:text-rose-300">
            {orderStats.cancelledOrRefunded}
          </p>
        </div>
      </div>

      {/* Collapsible Shipping Rules Panel */}
      {shippingPanelOpen && shippingDraft && (
        <form
          onSubmit={handleSaveRulesSubmit}
          className="space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                Configurable Shipping Zones &amp; Stock Hold Window
              </h3>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Applies across cart quotes, checkout validation, and delivery windows.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={shippingDraft.enabled}
                onChange={(e) =>
                  setShippingDraft((prev) => (prev ? { ...prev, enabled: e.target.checked } : prev))
                }
              />
              Shipping Rules Enabled
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="font-semibold text-[var(--text-primary)]">Restricted Country Codes (ISO-2)</span>
              <input
                type="text"
                value={restrictedInput}
                onChange={(e) => setRestrictedInput(e.target.value)}
                placeholder="e.g. KP, SY"
                className="mt-1 h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/60 px-3 text-xs focus:border-[var(--brand-primary)] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="font-semibold text-[var(--text-primary)]">Checkout Reservation TTL (minutes)</span>
              <input
                type="number"
                min={5}
                max={1440}
                value={shippingDraft.reservationTtlMinutes}
                onChange={(e) =>
                  setShippingDraft((prev) =>
                    prev ? { ...prev, reservationTtlMinutes: Math.max(5, Number(e.target.value) || 30) } : prev
                  )
                }
                className="tabular-nums mt-1 h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/60 px-3 text-xs focus:border-[var(--brand-primary)] focus:outline-none"
              />
            </label>
          </div>

          <div className="space-y-2.5">
            {shippingDraft.zones.map((zone, idx) => (
              <div
                key={zone.id}
                className="grid grid-cols-1 gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/50 p-3 sm:grid-cols-12"
              >
                <div className="sm:col-span-3">
                  <p className="font-semibold text-[var(--text-primary)]">{zone.name}</p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Countries: {zone.countries.join(', ') || 'All'}
                  </p>
                </div>
                <label className="sm:col-span-2">
                  <span className="block text-[10px] font-medium text-[var(--text-secondary)]">Flat Rate ($)</span>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={zone.flatRateUsd}
                    onChange={(e) => {
                      const val = Math.max(0, Number(e.target.value) || 0);
                      setShippingDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              zones: prev.zones.map((z, i) => (i === idx ? { ...z, flatRateUsd: val } : z)),
                            }
                          : prev
                      );
                    }}
                    className="tabular-nums mt-0.5 h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5"
                  />
                </label>
                <label className="sm:col-span-2">
                  <span className="block text-[10px] font-medium text-[var(--text-secondary)]">Free Over ($)</span>
                  <input
                    type="number"
                    min={0}
                    value={zone.freeShippingThresholdUsd ?? ''}
                    placeholder="None"
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      setShippingDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              zones: prev.zones.map((z, i) =>
                                i === idx
                                  ? { ...z, freeShippingThresholdUsd: raw ? Math.max(0, Number(raw)) : undefined }
                                  : z
                              ),
                            }
                          : prev
                      );
                    }}
                    className="tabular-nums mt-0.5 h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5"
                  />
                </label>
                <label className="sm:col-span-3">
                  <span className="block text-[10px] font-medium text-[var(--text-secondary)]">Delivery Window</span>
                  <input
                    type="text"
                    value={zone.estimatedDeliveryWindow}
                    onChange={(e) => {
                      const val = e.target.value;
                      setShippingDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              zones: prev.zones.map((z, i) =>
                                i === idx ? { ...z, estimatedDeliveryWindow: val } : z
                              ),
                            }
                          : prev
                      );
                    }}
                    className="mt-0.5 h-9 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5"
                  />
                </label>
                <label className="flex items-end pb-2 font-semibold sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={zone.isActive}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setShippingDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              zones: prev.zones.map((z, i) =>
                                i === idx ? { ...z, isActive: checked } : z
                              ),
                            }
                          : prev
                      );
                    }}
                    className="mr-1.5"
                  />
                  Active
                </label>
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isDemoMode}
              className="h-9 rounded-xl px-4 text-xs font-semibold disabled:opacity-50"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--on-primary)',
              }}
            >
              {isDemoMode ? 'Demo View' : 'Save Shipping Rules'}
            </button>
          </div>
        </form>
      )}

      {reconciliation && (
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[var(--text-primary)]">
              Payment Reconciliation ({reconciliation.mode === 'demo_manual' ? 'Manual / Demo Mode' : 'Stripe Live'})
            </span>
            <div className="tabular-nums flex flex-wrap gap-3 text-[11px] text-[var(--text-secondary)]">
              <span>Checked: {reconciliation.summary.checked}</span>
              <span className="text-[var(--status-success-ink)]">In Sync: {reconciliation.summary.inSync}</span>
              <span className={reconciliation.summary.mismatches > 0 ? 'font-bold text-[var(--status-danger-ink)]' : ''}>
                Mismatches: {reconciliation.summary.mismatches}
              </span>
              {reconciliation.summary.errors > 0 && (
                <span className="font-bold text-[var(--status-danger-ink)]">
                  Errors: {reconciliation.summary.errors}
                </span>
              )}
              {reconciliation.summary.demoSkipped > 0 && (
                <span>Demo Skipped: {reconciliation.summary.demoSkipped}</span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main TailAdmin Data Table Card */}
      <section
        aria-label="Orders table"
        className="overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
      >
        {/* Header & Action Toolbar */}
        <div className="flex flex-col gap-3 border-b border-[var(--border-hairline)] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Orders &amp; Fulfillment
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Showing {filteredOrders.length} of {orders.length} orders · Click any row to manage fulfillment, tracking, notes, or refunds
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {shippingDraft && onSaveShippingRules && (
              <button
                type="button"
                onClick={() => setShippingPanelOpen((prev) => !prev)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
              >
                <Truck className="h-3.5 w-3.5" />
                {shippingPanelOpen ? 'Hide Shipping' : 'Shipping Rules'}
              </button>
            )}
            {onExportOrdersCsv && (
              <button
                type="button"
                disabled={isDemoMode}
                onClick={() =>
                  void onExportOrdersCsv({
                    search: searchQuery.trim() || undefined,
                    fulfillmentStatus: fulfillmentFilter || undefined,
                    paymentStatus: paymentFilter || undefined,
                  })
                }
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)] disabled:cursor-not-allowed disabled:opacity-55"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            )}
            {onRunReconciliation && (
              <button
                type="button"
                disabled={isDemoMode || reconcileLoading}
                onClick={() => void onRunReconciliation()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)] disabled:cursor-not-allowed disabled:opacity-55"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${reconcileLoading ? 'animate-spin' : ''}`} />
                {reconcileLoading ? 'Reconciling...' : 'Reconcile Stripe'}
              </button>
            )}
          </div>
        </div>

        {/* Compact Filter Row */}
        <div className="grid grid-cols-1 gap-2.5 border-b border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/35 p-4 sm:grid-cols-12">
          <div className="relative sm:col-span-6">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search order #, buyer, email, tracking #..."
              aria-label="Search orders"
              className="h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-9 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--brand-primary)] focus:outline-none"
            />
          </div>
          <select
            value={fulfillmentFilter}
            onChange={(e) => setFulfillmentFilter(e.target.value)}
            aria-label="Filter by fulfillment status"
            className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--brand-primary)] focus:outline-none sm:col-span-3"
          >
            <option value="">All Fulfillment Statuses</option>
            {FULFILLMENT_STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            aria-label="Filter by payment status"
            className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--brand-primary)] focus:outline-none sm:col-span-3"
          >
            <option value="">All Payment Statuses</option>
            <option value="pending_payment">Awaiting Payment</option>
            <option value="paid">Paid (Verified)</option>
            <option value="manual_demo">Manual / Demo</option>
            <option value="partially_refunded">Partially Refunded</option>
            <option value="refunded">Refunded</option>
            <option value="failed">Payment Failed</option>
            <option value="cancelled">Cancelled</option>
            <option value="disputed">Disputed</option>
          </select>
        </div>

        {/* Orders Table */}
        {filteredOrders.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-[var(--text-secondary)]">
            No orders match the current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] table-fixed text-left text-xs">
              <colgroup>
                <col className="w-[24%]" />
                <col className="w-[20%]" />
                <col className="w-[10%]" />
                <col className="w-[12%]" />
                <col className="w-[14%]" />
                <col className="w-[13%]" />
                <col className="w-[7%]" />
              </colgroup>
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/20 text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--text-secondary)]">
                  <th className="px-5 py-3">Order &amp; Date</th>
                  <th className="px-3 py-3">Customer</th>
                  <th className="px-3 py-3">Items</th>
                  <th className="px-3 py-3">Total</th>
                  <th className="px-3 py-3">Payment</th>
                  <th className="px-3 py-3">Fulfillment</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {filteredOrders.map((order) => {
                  const effectiveFulfillment = getEffectiveFulfillmentStatus(order);
                  const rec = reconcileByOrder.get(order.orderNumber);
                  const hasAlert =
                    order.paymentStatus === 'disputed' ||
                    Boolean(order.paymentMismatchNote) ||
                    rec?.state === 'mismatch';
                  const isSelected = selectedOrderNumber === order.orderNumber;
                  const itemCount = order.itemsSummary.reduce(
                    (sum, item) => sum + Math.max(1, item.qty || 1),
                    0
                  );

                  return (
                    <tr
                      key={order.orderNumber}
                      onClick={() => setSelectedOrderNumber(order.orderNumber)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[var(--surface-tint)]/65'
                          : 'hover:bg-[var(--bg-surface-muted)]/45'
                      }`}
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <span
                            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                              hasAlert
                                ? 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300'
                                : 'border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]'
                            }`}
                          >
                            {hasAlert ? (
                              <AlertTriangle className="h-4 w-4" />
                            ) : (
                              <Package className="h-4 w-4" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="font-mono-num truncate font-bold text-[var(--text-primary)]">
                              {order.orderNumber}
                            </p>
                            <p className="truncate text-[11px] text-[var(--text-secondary)]">
                              {new Date(order.createdAt).toLocaleDateString()}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        <p className="truncate font-semibold text-[var(--text-primary)]">
                          {order.customerName}
                        </p>
                        <p className="truncate text-[11px] text-[var(--text-secondary)]">
                          {order.customerEmail}
                        </p>
                      </td>
                      <td className="tabular-nums px-3 py-3.5 text-[var(--text-secondary)]">
                        {itemCount} item{itemCount === 1 ? '' : 's'}
                      </td>
                      <td className="tabular-nums px-3 py-3.5 font-bold text-[var(--text-primary)]">
                        {order.currencyCode} {order.grandTotalDisplay.toLocaleString()}
                      </td>
                      <td className="px-3 py-3.5">
                        <span
                          className={`inline-flex max-w-full truncate whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ${getPaymentBadgeClass(
                            order.paymentStatus
                          )}`}
                        >
                          {order.paymentStatus === 'manual_demo'
                            ? 'Demo'
                            : formatPaymentStatusLabel(order.paymentStatus).split(' ')[0]}
                        </span>
                      </td>
                      <td className="px-3 py-3.5">
                        <span
                          className={`inline-flex max-w-full truncate whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ${getFulfillmentBadgeClass(
                            effectiveFulfillment
                          )}`}
                        >
                          {effectiveFulfillment}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedOrderNumber(order.orderNumber);
                          }}
                          aria-label={`Manage order ${order.orderNumber}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Slide-Over Order Detail Drawer */}
      {selectedOrder && activeDraft && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={`Order details for ${selectedOrder.orderNumber}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedOrderNumber(null);
          }}
        >
          <div
            ref={drawerRef}
            className="flex h-full w-full max-w-xl flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl"
          >
            {/* Drawer Header */}
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--border-hairline)] px-6 py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-mono-num text-lg font-bold text-[var(--text-primary)]">
                    {selectedOrder.orderNumber}
                  </h3>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getFulfillmentBadgeClass(
                      getEffectiveFulfillmentStatus(selectedOrder)
                    )}`}
                  >
                    {getEffectiveFulfillmentStatus(selectedOrder)}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Placed {new Date(selectedOrder.createdAt).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setInvoiceOrder(selectedOrder)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Invoice
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedOrderNumber(null)}
                  aria-label="Close order details drawer"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Drawer Body */}
            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5 text-xs">
              {(selectedOrder.paymentStatus === 'disputed' || selectedOrder.paymentMismatchNote) && (
                <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-[var(--status-danger-ink)]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div className="space-y-1">
                    {selectedOrder.paymentStatus === 'disputed' && (
                      <p>
                        <strong>Dispute / Chargeback:</strong>{' '}
                        {selectedOrder.disputeReason || 'Under review'} (status:{' '}
                        {selectedOrder.disputeStatus || 'open'}).
                      </p>
                    )}
                    {selectedOrder.paymentMismatchNote && (
                      <p>
                        <strong>Verification Hold:</strong> {selectedOrder.paymentMismatchNote}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {activeRec && activeRec.state === 'mismatch' && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-[var(--text-primary)]">
                  <span>
                    <strong>Stripe Mismatch:</strong> {activeRec.issues.join(' · ')}
                  </span>
                  {onSyncReconcileOrder && !isDemoMode && (
                    <button
                      type="button"
                      onClick={() => void onSyncReconcileOrder(selectedOrder.orderNumber)}
                      className="inline-flex h-8 items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 font-semibold"
                    >
                      Sync from Stripe
                    </button>
                  )}
                </div>
              )}

              {/* Customer & Summary Grid */}
              <div className="grid grid-cols-1 gap-3 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/45 p-4 sm:grid-cols-2">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--text-secondary)]">
                    Customer
                  </p>
                  <p className="mt-1 font-bold text-[var(--text-primary)]">{selectedOrder.customerName}</p>
                  <p className="text-[var(--text-secondary)]">{selectedOrder.customerEmail}</p>
                  <p className="mt-1 text-[var(--text-secondary)]">{selectedOrder.shippingAddress}</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--text-secondary)]">
                    Payment &amp; Total
                  </p>
                  <p className="tabular-nums mt-1 text-base font-bold text-[var(--text-primary)]">
                    {selectedOrder.currencyCode} {selectedOrder.grandTotalDisplay.toLocaleString()}
                  </p>
                  <p className="mt-0.5 text-[var(--text-secondary)]">
                    {formatPaymentStatusLabel(selectedOrder.paymentStatus)}
                    {selectedOrder.stockState ? ` · Stock: ${selectedOrder.stockState}` : ''}
                  </p>
                  {activeRefunded > 0 && (
                    <p className="tabular-nums mt-0.5 font-semibold text-[var(--status-danger-ink)]">
                      Refunded: {selectedOrder.currencyCode} {activeRefunded.toLocaleString()}
                    </p>
                  )}
                </div>
              </div>

              {/* Line Items */}
              <div>
                <h4 className="font-display text-xs font-bold uppercase tracking-[0.04em] text-[var(--text-secondary)]">
                  Order Items ({selectedOrder.itemsSummary.length})
                </h4>
                <ul className="mt-2 divide-y divide-[var(--border-hairline)] rounded-2xl border border-[var(--border-hairline)]">
                  {selectedOrder.itemsSummary.map((line, idx) => (
                    <li key={`${line.sku}-${idx}`} className="flex items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[var(--text-primary)]">{line.name}</p>
                        <p className="font-mono-num text-[11px] text-[var(--text-secondary)]">
                          {line.sku} · Qty {line.qty}
                        </p>
                      </div>
                      <span className="tabular-nums shrink-0 font-semibold text-[var(--text-primary)]">
                        {selectedOrder.currencyCode} {(line.unitDisplay * line.qty).toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Fulfillment & Dispatch Form */}
              <div className="space-y-3 rounded-2xl border border-[var(--border-hairline)] p-4">
                <h4 className="font-display text-sm font-bold text-[var(--text-primary)]">
                  Fulfillment &amp; Tracking
                </h4>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-[11px] font-medium text-[var(--text-secondary)]">Fulfillment Status</span>
                    <select
                      value={activeDraft.fulfillmentStatus}
                      onChange={(e) => {
                        const nextFulfillment = e.target.value as FulfillmentStatus;
                        onOrderStatusDraftsChange((prev) => ({
                          ...prev,
                          [selectedOrder.orderNumber]: {
                            ...activeDraft,
                            fulfillmentStatus: nextFulfillment,
                            status: toLegacyStatusFromFulfillment(nextFulfillment),
                          },
                        }));
                      }}
                      aria-label={`Fulfillment status for ${selectedOrder.orderNumber}`}
                      className="mt-1 h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/60 px-2.5 font-semibold"
                    >
                      {FULFILLMENT_STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-medium text-[var(--text-secondary)]">Location</span>
                    <input
                      type="text"
                      placeholder="e.g. Austin Dispatch"
                      value={activeDraft.location}
                      onChange={(e) =>
                        onOrderStatusDraftsChange((prev) => ({
                          ...prev,
                          [selectedOrder.orderNumber]: { ...activeDraft, location: e.target.value },
                        }))
                      }
                      className="mt-1 h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/60 px-3"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-medium text-[var(--text-secondary)]">Carrier</span>
                    <input
                      type="text"
                      placeholder="e.g. DHL, UPS"
                      value={activeDraft.carrierName}
                      onChange={(e) =>
                        onOrderStatusDraftsChange((prev) => ({
                          ...prev,
                          [selectedOrder.orderNumber]: { ...activeDraft, carrierName: e.target.value },
                        }))
                      }
                      className="mt-1 h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/60 px-3"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-medium text-[var(--text-secondary)]">Tracking #</span>
                    <input
                      type="text"
                      placeholder="Tracking Number"
                      value={activeDraft.trackingNumber}
                      onChange={(e) =>
                        onOrderStatusDraftsChange((prev) => ({
                          ...prev,
                          [selectedOrder.orderNumber]: { ...activeDraft, trackingNumber: e.target.value },
                        }))
                      }
                      className="font-mono-num mt-1 h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/60 px-3"
                    />
                  </label>
                </div>
                <label className="block">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">Tracking Milestone Note</span>
                  <input
                    type="text"
                    placeholder="Optional note (e.g. Dispatched with courier)"
                    value={activeDraft.note}
                    onChange={(e) =>
                      onOrderStatusDraftsChange((prev) => ({
                        ...prev,
                        [selectedOrder.orderNumber]: { ...activeDraft, note: e.target.value },
                      }))
                    }
                    className="mt-1 h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/60 px-3"
                  />
                </label>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <label className="inline-flex items-center gap-2 text-[11px] font-semibold">
                    <input
                      type="checkbox"
                      checked={activeDraft.notifyCustomer}
                      onChange={(e) =>
                        onOrderStatusDraftsChange((prev) => ({
                          ...prev,
                          [selectedOrder.orderNumber]: { ...activeDraft, notifyCustomer: e.target.checked },
                        }))
                      }
                    />
                    Email customer on update
                  </label>
                  <button
                    type="button"
                    disabled={isDemoMode}
                    onClick={() => onUpdateOrder(selectedOrder.orderNumber)}
                    className="h-9 rounded-xl px-4 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-55"
                    style={{
                      backgroundColor: 'var(--brand-primary)',
                      color: 'var(--on-primary)',
                    }}
                  >
                    {isDemoMode ? 'Demo View' : 'Update Order'}
                  </button>
                </div>
              </div>

              {/* Refund Panel (Stripe Live Eligible) */}
              {activeCanRefund && (
                <div className="space-y-3 rounded-2xl border border-rose-500/30 bg-rose-500/5 p-4">
                  <h4 className="font-display text-sm font-bold text-[var(--status-danger-ink)]">
                    Issue Stripe Refund
                  </h4>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      max={String(activeRemaining)}
                      placeholder={`Blank = full (${activeRemaining})`}
                      value={refundAmounts[selectedOrder.orderNumber] || ''}
                      onChange={(e) =>
                        setRefundAmounts((prev) => ({ ...prev, [selectedOrder.orderNumber]: e.target.value }))
                      }
                      aria-label={`Refund amount for ${selectedOrder.orderNumber}`}
                      className="tabular-nums h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3"
                    />
                    <select
                      value={refundReasons[selectedOrder.orderNumber] || 'requested_by_customer'}
                      onChange={(e) =>
                        setRefundReasons((prev) => ({
                          ...prev,
                          [selectedOrder.orderNumber]: e.target.value as
                            | 'duplicate'
                            | 'fraudulent'
                            | 'requested_by_customer',
                        }))
                      }
                      aria-label={`Refund reason for ${selectedOrder.orderNumber}`}
                      className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5"
                    >
                      <option value="requested_by_customer">Requested by Customer</option>
                      <option value="duplicate">Duplicate Charge</option>
                      <option value="fraudulent">Fraudulent</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    disabled={refundingOrder === selectedOrder.orderNumber}
                    onClick={() => {
                      const rawAmt = (refundAmounts[selectedOrder.orderNumber] || '').trim();
                      const parsed = rawAmt ? Number(rawAmt) : undefined;
                      void onRefundOrder?.(selectedOrder.orderNumber, {
                        amountDisplay:
                          typeof parsed === 'number' && Number.isFinite(parsed) && parsed > 0
                            ? parsed
                            : undefined,
                        reason: refundReasons[selectedOrder.orderNumber] || 'requested_by_customer',
                      });
                    }}
                    className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-rose-500/40 bg-[var(--bg-surface)] font-semibold text-[var(--status-danger-ink)] hover:border-rose-500 disabled:opacity-55"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {refundingOrder === selectedOrder.orderNumber ? 'Refunding...' : 'Issue Stripe Refund'}
                  </button>
                </div>
              )}

              {/* Internal Staff Notes */}
              {onAddOrderNote && (
                <div className="space-y-2.5 rounded-2xl border border-[var(--border-hairline)] p-4">
                  <h4 className="font-display text-sm font-bold text-[var(--text-primary)]">
                    Internal Notes ({selectedOrder.internalNotes?.length || 0})
                  </h4>
                  {selectedOrder.internalNotes && selectedOrder.internalNotes.length > 0 && (
                    <div className="space-y-1.5">
                      {selectedOrder.internalNotes.map((n) => (
                        <div
                          key={n.id}
                          className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/50 px-3 py-2 text-[11px]"
                        >
                          <p>
                            <span className="font-semibold text-[var(--text-primary)]">{n.author}:</span>{' '}
                            <span className="text-[var(--text-secondary)]">{n.text}</span>
                          </p>
                          <p className="mt-0.5 text-[10px] text-[var(--text-secondary)]">
                            {new Date(n.createdAt).toLocaleString()}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Add internal staff note..."
                      value={noteDrafts[selectedOrder.orderNumber] || ''}
                      onChange={(e) =>
                        setNoteDrafts((prev) => ({ ...prev, [selectedOrder.orderNumber]: e.target.value }))
                      }
                      aria-label={`Internal note for ${selectedOrder.orderNumber}`}
                      className="h-9 flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/60 px-3 text-xs"
                    />
                    <button
                      type="button"
                      disabled={isDemoMode || !(noteDrafts[selectedOrder.orderNumber] || '').trim()}
                      onClick={() => {
                        const text = (noteDrafts[selectedOrder.orderNumber] || '').trim();
                        if (!text) return;
                        void onAddOrderNote(selectedOrder.orderNumber, text);
                        setNoteDrafts((prev) => ({ ...prev, [selectedOrder.orderNumber]: '' }));
                      }}
                      className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold hover:border-[var(--brand-primary)] disabled:opacity-50"
                    >
                      <MessageSquarePlus className="h-3.5 w-3.5" />
                      Add
                    </button>
                  </div>
                </div>
              )}

              {/* Activity Timeline */}
              <div>
                <h4 className="font-display text-xs font-bold uppercase tracking-[0.04em] text-[var(--text-secondary)]">
                  Activity Timeline ({selectedOrder.trackingEvents.length})
                </h4>
                <ol className="mt-2 space-y-2">
                  {selectedOrder.trackingEvents.map((ev, idx) => (
                    <li
                      key={`${ev.statusLabel}-${idx}`}
                      className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/40 px-3.5 py-2.5 text-[11px]"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="font-semibold text-[var(--text-primary)]">{ev.statusLabel}</span>
                        <span className="text-[10px] text-[var(--text-secondary)]">
                          {new Date(ev.timestamp).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-[var(--brand-primary-ink)]">{ev.location}</p>
                      <p className="text-[var(--text-secondary)]">{ev.note}</p>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Printable Order Summary / Invoice Modal */}
      {invoiceOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={`Invoice for ${invoiceOrder.orderNumber}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setInvoiceOrder(null);
          }}
        >
          <div
            ref={invoiceModalRef}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-[var(--text-primary)] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
              <div>
                <p className="text-xs font-semibold text-[var(--brand-primary-ink)]">{storeName}</p>
                <h3 className="font-display text-xl font-bold">Order Summary &amp; Invoice</h3>
                <p className="font-mono-num text-xs text-[var(--text-secondary)]">
                  #{invoiceOrder.orderNumber} · {new Date(invoiceOrder.createdAt).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-2 print:hidden">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--brand-primary)',
                    color: 'var(--on-primary)',
                  }}
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print
                </button>
                <button
                  type="button"
                  onClick={() => setInvoiceOrder(null)}
                  aria-label="Close invoice"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-hairline)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
              <div>
                <p className="font-semibold text-[var(--text-secondary)]">Customer</p>
                <p className="mt-0.5 font-bold">{invoiceOrder.customerName}</p>
                <p>{invoiceOrder.customerEmail}</p>
                <p className="mt-1 text-[var(--text-secondary)]">{invoiceOrder.shippingAddress}</p>
              </div>
              <div className="sm:text-right">
                <p className="font-semibold text-[var(--text-secondary)]">Status</p>
                <p className="mt-0.5 font-bold">Fulfillment: {getEffectiveFulfillmentStatus(invoiceOrder)}</p>
                <p>Payment: {formatPaymentStatusLabel(invoiceOrder.paymentStatus)}</p>
                {(invoiceOrder.carrierName || invoiceOrder.trackingNumber) && (
                  <p className="font-mono-num mt-1">
                    {invoiceOrder.carrierName || 'Carrier'} {invoiceOrder.trackingNumber || ''}
                  </p>
                )}
              </div>
            </div>

            <table className="mt-5 w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-left text-[var(--text-secondary)]">
                  <th className="py-2">Item</th>
                  <th className="py-2 text-right">Qty</th>
                  <th className="py-2 text-right">Unit</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {invoiceOrder.itemsSummary.map((line, idx) => (
                  <tr key={`${line.sku}-${idx}`}>
                    <td className="py-2">
                      <p className="font-medium">{line.name}</p>
                      <p className="font-mono-num text-[10px] text-[var(--text-secondary)]">
                        {line.sku}
                        {line.buildName ? ` · ${line.buildName}` : ''}
                      </p>
                    </td>
                    <td className="tabular-nums py-2 text-right">{line.qty}</td>
                    <td className="tabular-nums py-2 text-right">
                      {invoiceOrder.currencyCode} {line.unitDisplay.toLocaleString()}
                    </td>
                    <td className="tabular-nums py-2 text-right font-semibold">
                      {invoiceOrder.currencyCode} {(line.unitDisplay * line.qty).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <dl className="mt-4 space-y-1 border-t border-[var(--border-hairline)] pt-3 text-xs sm:ml-auto sm:w-64">
              <div className="flex justify-between">
                <dt className="text-[var(--text-secondary)]">Subtotal</dt>
                <dd className="tabular-nums">
                  {invoiceOrder.currencyCode} {invoiceOrder.subtotalDisplay.toLocaleString()}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--text-secondary)]">
                  Shipping ({invoiceOrder.shippingMethodName || 'Standard'})
                </dt>
                <dd className="tabular-nums">
                  {(invoiceOrder.shippingCostDisplay ?? 0) === 0
                    ? 'Free'
                    : `${invoiceOrder.currencyCode} ${(invoiceOrder.shippingCostDisplay ?? 0).toLocaleString()}`}
                </dd>
              </div>
              <div className="flex justify-between border-t border-[var(--border-hairline)] pt-2 text-sm font-bold">
                <dt>Grand Total</dt>
                <dd className="tabular-nums">
                  {invoiceOrder.currencyCode} {invoiceOrder.grandTotalDisplay.toLocaleString()}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}
    </div>
  );
};
