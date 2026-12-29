import React from 'react';
import { AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react';
import type { Order } from '../../types';
import { formatPaymentStatusLabel } from '../../lib/orderStatus';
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
  orderStatusDrafts: Record<string, OrderStatusDraft>;
  isDemoMode: boolean;
  reconciliation?: ReconciliationReport | null;
  reconcileLoading?: boolean;
  refundingOrder?: string | null;
  onOrderStatusDraftsChange: React.Dispatch<React.SetStateAction<Record<string, OrderStatusDraft>>>;
  onUpdateOrder: (orderNumber: string) => void;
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
  orderStatusDrafts,
  isDemoMode,
  reconciliation = null,
  reconcileLoading = false,
  refundingOrder = null,
  onOrderStatusDraftsChange,
  onUpdateOrder,
  onRefundOrder,
  onRunReconciliation,
  onSyncReconcileOrder,
}) => {
  const [refundAmounts, setRefundAmounts] = React.useState<Record<string, string>>({});
  const [refundReasons, setRefundReasons] = React.useState<
    Record<string, 'duplicate' | 'fraudulent' | 'requested_by_customer'>
  >({});

  const reconcileByOrder = React.useMemo(() => {
    const map = new Map<string, ReconciliationResultItem>();
    reconciliation?.results.forEach((r) => map.set(r.orderNumber, r));
    return map;
  }, [reconciliation]);

  return (
    <div className="mt-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
          Orders &amp; Delivery Milestone Updates ({orders.length})
        </h2>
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

      {orders.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">No orders placed yet.</p>
      ) : (
        orders.map((order) => {
          const draft = orderStatusDrafts[order.orderNumber] || {
            status: order.status,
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
                    {order.orderNumber} · {order.status}
                  </p>
                  <p className="mt-0.5 text-[var(--text-secondary)]">
                    {order.customerName} ({order.customerEmail}) · Ship to: {order.shippingAddress}
                  </p>
                  <p className="mt-1 text-[11px] font-medium text-[var(--text-primary)]">
                    Payment: {formatPaymentStatusLabel(order.paymentStatus)}
                    {order.paymentProvider === 'stripe' ? ' · Stripe' : order.paymentProvider === 'manual_demo' ? ' · Demo' : ''}
                    {refundedAmount > 0 && (
                      <span className="ml-2 font-mono-num text-[var(--status-danger-ink)]">
                        Refunded: {order.currencyCode} {refundedAmount.toLocaleString()}
                      </span>
                    )}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono-num text-base font-bold text-[var(--text-primary)]">
                    {order.currencyCode} {order.grandTotalDisplay.toLocaleString()}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {order.itemsSummary.length} line items · {new Date(order.createdAt).toLocaleDateString()}
                  </p>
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

              <div className="mt-4 grid grid-cols-1 gap-2 border-t border-[var(--border-hairline)] pt-3 sm:grid-cols-12">
                <select
                  value={draft.status}
                  onChange={(e) =>
                    onOrderStatusDraftsChange((prev) => ({
                      ...prev,
                      [order.orderNumber]: {
                        ...draft,
                        status: e.target.value as Order['status'],
                      },
                    }))
                  }
                  aria-label={`Order status for ${order.orderNumber}`}
                  className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2 font-semibold sm:col-span-3"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  <option value="Confirmed">Confirmed</option>
                  <option value="Processing">Processing</option>
                  <option value="Shipped">Shipped</option>
                  <option value="Delivered">Delivered</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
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
                  className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 sm:col-span-4"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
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
    </div>
  );
};
