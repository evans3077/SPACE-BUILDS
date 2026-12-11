import React from 'react';
import type { Order } from '../../types';
import type { OrderStatusDraft } from './types';

interface AdminOrdersTabProps {
  orders: Order[];
  city: string;
  orderStatusDrafts: Record<string, OrderStatusDraft>;
  isDemoMode: boolean;
  onOrderStatusDraftsChange: React.Dispatch<React.SetStateAction<Record<string, OrderStatusDraft>>>;
  onUpdateOrder: (orderNumber: string) => void;
}

export const AdminOrdersTab: React.FC<AdminOrdersTabProps> = ({
  orders,
  city,
  orderStatusDrafts,
  isDemoMode,
  onOrderStatusDraftsChange,
  onUpdateOrder,
}) => (
  <div className="mt-6 space-y-4">
    <div className="flex items-center justify-between">
      <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
        Orders &amp; Delivery Milestone Updates ({orders.length})
      </h2>
    </div>

    {orders.length === 0 ? (
      <p className="text-sm text-[var(--text-secondary)]">No orders placed yet.</p>
    ) : (
      orders.map((order) => {
        const draft = orderStatusDrafts[order.orderNumber] || {
          status: order.status,
          note: '',
          location: `${city} Hub`,
        };
        return (
          <div
            key={order.orderNumber}
            className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 text-xs"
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
          </div>
        );
      })
    )}
  </div>
);
