import React from 'react';
import {
  AlertTriangle,
  Download,
  MessageSquarePlus,
  Printer,
  RefreshCw,
  RotateCcw,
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
  const [refundAmounts, setRefundAmounts] = React.useState<Record<string, string>>({});
  const [refundReasons, setRefundReasons] = React.useState<
    Record<string, 'duplicate' | 'fraudulent' | 'requested_by_customer'>
  >({});
  const [noteDrafts, setNoteDrafts] = React.useState<Record<string, string>>({});
  const [expandedTimeline, setExpandedTimeline] = React.useState<Record<string, boolean>>({});
  const [invoiceOrder, setInvoiceOrder] = React.useState<Order | null>(null);
  const invoiceModalRef = React.useRef<HTMLDivElement | null>(null);
  useFocusTrap({
    isOpen: Boolean(invoiceOrder),
    containerRef: invoiceModalRef,
    onClose: () => setInvoiceOrder(null),
  });
  const [shippingPanelOpen, setShippingPanelOpen] = React.useState(false);
  const [shippingDraft, setShippingDraft] = React.useState<ShippingRuleConfig | null>(
    shippingRules || null
  );
  const [restrictedInput, setRestrictedInput] = React.useState(
    (shippingRules?.restrictedCountries || []).join(', ')
  );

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

  return (
    <div className="mt-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
          Orders &amp; Fulfillment Lifecycle ({filteredOrders.length} / {orders.length})
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {shippingDraft && onSaveShippingRules && (
            <button
              type="button"
              onClick={() => setShippingPanelOpen((prev) => !prev)}
              className="inline-flex h-9 items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
              style={{ borderRadius: 'var(--radius-button)' }}
            >
              <Truck className="h-3.5 w-3.5" />
              {shippingPanelOpen ? 'Hide Shipping Rules' : 'Shipping Rules'}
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
              className="inline-flex h-9 items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)] disabled:cursor-not-allowed disabled:opacity-55"
              style={{ borderRadius: 'var(--radius-button)' }}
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
              className="inline-flex h-9 items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)] disabled:cursor-not-allowed disabled:opacity-55"
              style={{ borderRadius: 'var(--radius-button)' }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${reconcileLoading ? 'animate-spin' : ''}`} />
              {reconcileLoading ? 'Reconciling...' : 'Reconcile with Stripe'}
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search order #, buyer, email, tracking #..."
          aria-label="Search orders"
          className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs sm:col-span-6"
          style={{ borderRadius: 'var(--radius-button)' }}
        />
        <select
          value={fulfillmentFilter}
          onChange={(e) => setFulfillmentFilter(e.target.value)}
          aria-label="Filter by fulfillment status"
          className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs sm:col-span-3"
          style={{ borderRadius: 'var(--radius-button)' }}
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
          className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs sm:col-span-3"
          style={{ borderRadius: 'var(--radius-button)' }}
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

      {/* Collapsible Shipping Rules Editor */}
      {shippingPanelOpen && shippingDraft && (
        <form
          onSubmit={handleSaveRulesSubmit}
          className="space-y-4 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 text-xs"
          style={{ borderRadius: 'var(--radius-card)' }}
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
            <label className="inline-flex items-center gap-1.5 font-semibold">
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
              <span className="font-semibold">Restricted Country Codes (comma-separated ISO-2)</span>
              <input
                type="text"
                value={restrictedInput}
                onChange={(e) => setRestrictedInput(e.target.value)}
                placeholder="e.g. KP, SY"
                className="mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
            </label>
            <label className="block">
              <span className="font-semibold">Checkout Reservation TTL (minutes)</span>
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
                className="font-mono-num mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
            </label>
          </div>

          <div className="space-y-2.5">
            {shippingDraft.zones.map((zone, idx) => (
              <div
                key={zone.id}
                className="grid grid-cols-1 gap-2 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-3 sm:grid-cols-12"
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                <div className="sm:col-span-3">
                  <p className="font-semibold text-[var(--text-primary)]">{zone.name}</p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Countries: {zone.countries.join(', ') || 'All'}
                  </p>
                </div>
                <label className="sm:col-span-2">
                  <span className="block text-[10px] text-[var(--text-secondary)]">Flat Rate ($)</span>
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
                    className="font-mono-num mt-0.5 h-8 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                </label>
                <label className="sm:col-span-2">
                  <span className="block text-[10px] text-[var(--text-secondary)]">Free Over ($)</span>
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
                    className="font-mono-num mt-0.5 h-8 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                </label>
                <label className="sm:col-span-3">
                  <span className="block text-[10px] text-[var(--text-secondary)]">Delivery Window</span>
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
                    className="mt-0.5 h-8 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                </label>
                <label className="flex items-end pb-1.5 font-semibold sm:col-span-2">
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
              className="h-9 px-4 text-xs font-semibold disabled:opacity-50"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--on-primary)',
                borderRadius: 'var(--radius-button)',
              }}
            >
              {isDemoMode ? 'Demo View' : 'Save Shipping Rules'}
            </button>
          </div>
        </form>
      )}

      {reconciliation && (
        <div
          className="border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-4 text-xs"
          style={{ borderRadius: 'var(--radius-card)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-[var(--text-primary)]">
              Payment Reconciliation ({reconciliation.mode === 'demo_manual' ? 'Manual / Demo Mode' : 'Stripe Live'})
            </span>
            <div className="font-mono-num flex flex-wrap gap-3 text-[11px] text-[var(--text-secondary)]">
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

      {filteredOrders.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">No orders match the current filters.</p>
      ) : (
        filteredOrders.map((order) => {
          const effectiveFulfillment = getEffectiveFulfillmentStatus(order);
          const draft = orderStatusDrafts[order.orderNumber] || {
            status: order.status,
            fulfillmentStatus: effectiveFulfillment,
            carrierName: order.carrierName || '',
            trackingNumber: order.trackingNumber || '',
            notifyCustomer: true,
            note: '',
            location: `${city} Hub`,
          };
          const rec = reconcileByOrder.get(order.orderNumber);
          const canRefund =
            !isDemoMode &&
            Boolean(onRefundOrder) &&
            order.paymentProvider === 'stripe' &&
            (order.paymentStatus === 'paid' || order.paymentStatus === 'partially_refunded');
          const refundedAmount = order.refundedAmountDisplay ?? 0;
          const remainingDisplay = Math.max(0, Math.round((order.grandTotalDisplay - refundedAmount) * 100) / 100);
          const isDisputed = order.paymentStatus === 'disputed';
          const hasMismatch = Boolean(order.paymentMismatchNote) || rec?.state === 'mismatch';
          const timelineOpen = Boolean(expandedTimeline[order.orderNumber]);

          return (
            <div
              key={order.orderNumber}
              className={`border bg-[var(--bg-surface)] p-5 text-xs ${
                isDisputed || hasMismatch
                  ? 'border-red-500/60'
                  : 'border-[var(--border-hairline)]'
              }`}
              style={{ borderRadius: 'var(--radius-card)' }}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono-num text-sm font-bold text-[var(--text-primary)]">
                    {order.orderNumber} · {effectiveFulfillment}
                  </p>
                  <p className="mt-0.5 text-[var(--text-secondary)]">
                    {order.customerName} ({order.customerEmail}) · Ship to: {order.shippingAddress}
                  </p>
                  <p className="mt-1 text-[11px] font-medium text-[var(--text-primary)]">
                    Payment: {formatPaymentStatusLabel(order.paymentStatus)}
                    {order.paymentProvider === 'stripe' ? ' · Stripe' : order.paymentProvider === 'manual_demo' ? ' · Demo' : ''}
                    {order.stockState ? ` · Stock: ${order.stockState}` : ''}
                    {refundedAmount > 0 && (
                      <span className="ml-2 font-mono-num text-[var(--status-danger-ink)]">
                        Refunded: {order.currencyCode} {refundedAmount.toLocaleString()}
                      </span>
                    )}
                  </p>
                  {(order.shippingMethodName || order.carrierName || order.trackingNumber) && (
                    <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                      {order.shippingMethodName ? `Shipping: ${order.shippingMethodName}` : ''}
                      {order.estimatedDeliveryWindow ? ` (${order.estimatedDeliveryWindow})` : ''}
                      {order.carrierName || order.trackingNumber
                        ? ` · Tracking: ${order.carrierName || 'Carrier'} ${order.trackingNumber || ''}`
                        : ''}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <p className="font-mono-num text-base font-bold text-[var(--text-primary)]">
                    {order.currencyCode} {order.grandTotalDisplay.toLocaleString()}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {order.itemsSummary.length} line items · {new Date(order.createdAt).toLocaleDateString()}
                  </p>
                  <div className="mt-1.5 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTimeline((prev) => ({
                          ...prev,
                          [order.orderNumber]: !timelineOpen,
                        }))
                      }
                      className="text-[11px] font-semibold text-[var(--brand-primary-ink)] hover:underline"
                    >
                      {timelineOpen ? 'Hide Timeline' : `Timeline (${order.trackingEvents.length})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => setInvoiceOrder(order)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-primary)] hover:text-[var(--brand-primary-ink)]"
                    >
                      <Printer className="h-3 w-3" />
                      Invoice
                    </button>
                  </div>
                </div>
              </div>

              {(isDisputed || order.paymentMismatchNote) && (
                <div
                  className="mt-3 flex items-start gap-2 border border-red-500/40 bg-red-500/10 p-2.5 text-[11px] text-[var(--status-danger-ink)]"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <div>
                    {isDisputed && (
                      <p>
                        <strong>Dispute / Chargeback:</strong> {order.disputeReason || 'Under review'} (status: {order.disputeStatus || 'open'}).
                      </p>
                    )}
                    {order.paymentMismatchNote && (
                      <p>
                        <strong>Verification Hold:</strong> {order.paymentMismatchNote}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {rec && rec.state === 'mismatch' && (
                <div
                  className="mt-3 flex flex-wrap items-center justify-between gap-2 border border-amber-500/40 bg-amber-500/10 p-2.5 text-[11px] text-[var(--text-primary)]"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  <span>
                    <strong>Stripe Reconciliation Mismatch:</strong> {rec.issues.join(' · ')}
                  </span>
                  {onSyncReconcileOrder && !isDemoMode && (
                    <button
                      type="button"
                      onClick={() => void onSyncReconcileOrder(order.orderNumber)}
                      className="inline-flex h-8 items-center border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 font-semibold hover:border-[var(--brand-primary)]"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    >
                      Sync from Stripe
                    </button>
                  )}
                </div>
              )}

              {/* Fulfillment & Dispatch Controls */}
              <div className="mt-4 space-y-2 border-t border-[var(--border-hairline)] pt-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <select
                    value={draft.fulfillmentStatus}
                    onChange={(e) => {
                      const nextFulfillment = e.target.value as FulfillmentStatus;
                      onOrderStatusDraftsChange((prev) => ({
                        ...prev,
                        [order.orderNumber]: {
                          ...draft,
                          fulfillmentStatus: nextFulfillment,
                          status: toLegacyStatusFromFulfillment(nextFulfillment),
                        },
                      }));
                    }}
                    aria-label={`Fulfillment status for ${order.orderNumber}`}
                    className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2 font-semibold sm:col-span-3"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    {FULFILLMENT_STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Carrier (e.g. DHL, UPS)"
                    value={draft.carrierName}
                    onChange={(e) =>
                      onOrderStatusDraftsChange((prev) => ({
                        ...prev,
                        [order.orderNumber]: { ...draft, carrierName: e.target.value },
                      }))
                    }
                    className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 sm:col-span-3"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                  <input
                    type="text"
                    placeholder="Tracking Number"
                    value={draft.trackingNumber}
                    onChange={(e) =>
                      onOrderStatusDraftsChange((prev) => ({
                        ...prev,
                        [order.orderNumber]: { ...draft, trackingNumber: e.target.value },
                      }))
                    }
                    className="font-mono-num h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 sm:col-span-3"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                  <input
                    type="text"
                    placeholder="Location (e.g. Austin Dispatch)"
                    value={draft.location}
                    onChange={(e) =>
                      onOrderStatusDraftsChange((prev) => ({
                        ...prev,
                        [order.orderNumber]: { ...draft, location: e.target.value },
                      }))
                    }
                    className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 sm:col-span-3"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <input
                    type="text"
                    placeholder="Optional tracking milestone note (e.g. Dispatched with courier)"
                    value={draft.note}
                    onChange={(e) =>
                      onOrderStatusDraftsChange((prev) => ({
                        ...prev,
                        [order.orderNumber]: { ...draft, note: e.target.value },
                      }))
                    }
                    className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 sm:col-span-7"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                  <label className="inline-flex items-center gap-1.5 px-1 text-[11px] font-semibold sm:col-span-3">
                    <input
                      type="checkbox"
                      checked={draft.notifyCustomer}
                      onChange={(e) =>
                        onOrderStatusDraftsChange((prev) => ({
                          ...prev,
                          [order.orderNumber]: { ...draft, notifyCustomer: e.target.checked },
                        }))
                      }
                    />
                    Email customer on dispatch/update
                  </label>
                  <button
                    type="button"
                    disabled={isDemoMode}
                    onClick={() => onUpdateOrder(order.orderNumber)}
                    className="h-9 font-semibold disabled:cursor-not-allowed disabled:opacity-55 sm:col-span-2"
                    style={{
                      backgroundColor: 'var(--brand-primary)',
                      color: 'var(--on-primary)',
                      borderRadius: 'var(--radius-button)',
                    }}
                  >
                    {isDemoMode ? 'Demo View' : 'Update Order'}
                  </button>
                </div>
              </div>

              {/* Internal Notes */}
              {onAddOrderNote && (
                <div className="mt-3 space-y-2 border-t border-[var(--border-hairline)] pt-3">
                  {order.internalNotes && order.internalNotes.length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                        Internal Notes ({order.internalNotes.length})
                      </p>
                      {order.internalNotes.map((n) => (
                        <div
                          key={n.id}
                          className="border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5 py-1.5 text-[11px]"
                          style={{ borderRadius: 'var(--radius-button)' }}
                        >
                          <span className="font-semibold text-[var(--text-primary)]">{n.author}:</span>{' '}
                          <span className="text-[var(--text-secondary)]">{n.text}</span>
                          <span className="ml-2 font-mono-num text-[10px] text-[var(--text-secondary)]">
                            {new Date(n.createdAt).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Add internal staff note (not visible to customer)..."
                      value={noteDrafts[order.orderNumber] || ''}
                      onChange={(e) =>
                        setNoteDrafts((prev) => ({ ...prev, [order.orderNumber]: e.target.value }))
                      }
                      aria-label={`Internal note for ${order.orderNumber}`}
                      className="h-8 flex-1 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    />
                    <button
                      type="button"
                      disabled={isDemoMode || !(noteDrafts[order.orderNumber] || '').trim()}
                      onClick={() => {
                        const text = (noteDrafts[order.orderNumber] || '').trim();
                        if (!text) return;
                        void onAddOrderNote(order.orderNumber, text);
                        setNoteDrafts((prev) => ({ ...prev, [order.orderNumber]: '' }));
                      }}
                      className="inline-flex h-8 items-center gap-1 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-[11px] font-semibold hover:border-[var(--brand-primary)] disabled:opacity-50"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    >
                      <MessageSquarePlus className="h-3 w-3" />
                      Add Note
                    </button>
                  </div>
                </div>
              )}

              {/* Activity Timeline */}
              {timelineOpen && (
                <ol className="mt-3 space-y-1.5 border-t border-[var(--border-hairline)] pt-3">
                  {order.trackingEvents.map((ev, idx) => (
                    <li
                      key={`${ev.statusLabel}-${idx}`}
                      className="flex flex-wrap items-baseline justify-between gap-2 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 py-2 text-[11px]"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    >
                      <div>
                        <span className="font-semibold text-[var(--text-primary)]">{ev.statusLabel}</span>
                        <span className="ml-2 text-[var(--brand-primary-ink)]">{ev.location}</span>
                        <p className="text-[var(--text-secondary)]">{ev.note}</p>
                      </div>
                      <span className="font-mono-num text-[10px] text-[var(--text-secondary)]">
                        {new Date(ev.timestamp).toLocaleString()}
                      </span>
                    </li>
                  ))}
                </ol>
              )}

              {canRefund && (
                <div className="mt-3 grid grid-cols-1 gap-2 border-t border-[var(--border-hairline)] pt-3 sm:grid-cols-12">
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    max={String(remainingDisplay)}
                    placeholder={`Partial amount (blank = full ${remainingDisplay})`}
                    value={refundAmounts[order.orderNumber] || ''}
                    onChange={(e) =>
                      setRefundAmounts((prev) => ({ ...prev, [order.orderNumber]: e.target.value }))
                    }
                    aria-label={`Refund amount for ${order.orderNumber}`}
                    className="font-mono-num h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 sm:col-span-5"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                  <select
                    value={refundReasons[order.orderNumber] || 'requested_by_customer'}
                    onChange={(e) =>
                      setRefundReasons((prev) => ({
                        ...prev,
                        [order.orderNumber]: e.target.value as
                          | 'duplicate'
                          | 'fraudulent'
                          | 'requested_by_customer',
                      }))
                    }
                    aria-label={`Refund reason for ${order.orderNumber}`}
                    className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2 sm:col-span-4"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    <option value="requested_by_customer">Requested by Customer</option>
                    <option value="duplicate">Duplicate Charge</option>
                    <option value="fraudulent">Fraudulent</option>
                  </select>
                  <button
                    type="button"
                    disabled={refundingOrder === order.orderNumber}
                    onClick={() => {
                      const rawAmt = (refundAmounts[order.orderNumber] || '').trim();
                      const parsed = rawAmt ? Number(rawAmt) : undefined;
                      void onRefundOrder?.(order.orderNumber, {
                        amountDisplay:
                          typeof parsed === 'number' && Number.isFinite(parsed) && parsed > 0
                            ? parsed
                            : undefined,
                        reason: refundReasons[order.orderNumber] || 'requested_by_customer',
                      });
                    }}
                    className="inline-flex h-9 items-center justify-center gap-1.5 border border-red-500/40 bg-[var(--bg-surface)] font-semibold text-[var(--status-danger-ink)] hover:border-red-500 disabled:opacity-55 sm:col-span-3"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {refundingOrder === order.orderNumber ? 'Refunding...' : 'Issue Stripe Refund'}
                  </button>
                </div>
              )}
            </div>
          );
        })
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
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-[var(--text-primary)] shadow-2xl"
            style={{ borderRadius: 'var(--radius-card)' }}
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
                  className="inline-flex h-9 items-center gap-1.5 px-3 text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--brand-primary)',
                    color: 'var(--on-primary)',
                    borderRadius: 'var(--radius-button)',
                  }}
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print
                </button>
                <button
                  type="button"
                  onClick={() => setInvoiceOrder(null)}
                  aria-label="Close invoice"
                  className="inline-flex h-9 w-9 items-center justify-center border border-[var(--border-hairline)]"
                  style={{ borderRadius: 'var(--radius-button)' }}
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
                    <td className="font-mono-num py-2 text-right">{line.qty}</td>
                    <td className="font-mono-num py-2 text-right">
                      {invoiceOrder.currencyCode} {line.unitDisplay.toLocaleString()}
                    </td>
                    <td className="font-mono-num py-2 text-right font-semibold">
                      {invoiceOrder.currencyCode} {(line.unitDisplay * line.qty).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <dl className="mt-4 space-y-1 border-t border-[var(--border-hairline)] pt-3 text-xs sm:ml-auto sm:w-64">
              <div className="flex justify-between">
                <dt className="text-[var(--text-secondary)]">Subtotal</dt>
                <dd className="font-mono-num">
                  {invoiceOrder.currencyCode} {invoiceOrder.subtotalDisplay.toLocaleString()}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--text-secondary)]">
                  Shipping ({invoiceOrder.shippingMethodName || 'Standard'})
                </dt>
                <dd className="font-mono-num">
                  {(invoiceOrder.shippingCostDisplay ?? 0) === 0
                    ? 'Free'
                    : `${invoiceOrder.currencyCode} ${(invoiceOrder.shippingCostDisplay ?? 0).toLocaleString()}`}
                </dd>
              </div>
              <div className="flex justify-between border-t border-[var(--border-hairline)] pt-2 text-sm font-bold">
                <dt>Grand Total</dt>
                <dd className="font-mono-num">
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

