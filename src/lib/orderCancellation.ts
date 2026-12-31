import type { Order } from '../types';

export const RECENT_ORDERS_STORAGE_KEY = 'sb_recent_orders_v1';
const MAX_RECENT_ORDERS = 5;
const RECENT_ORDER_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export interface RecentOrderEntry {
  orderNumber: string;
  createdAt: string;
  grandTotalDisplay?: number;
  currencyCode?: string;
}

export interface CancellationReasonOption {
  id: string;
  label: string;
}

export const CANCELLATION_REASON_OPTIONS: CancellationReasonOption[] = [
  { id: 'ordered_by_mistake', label: 'Ordered by mistake' },
  { id: 'changed_configuration', label: 'Changed configuration or quantities' },
  { id: 'found_alternative', label: 'Found another option' },
  { id: 'delivery_timing', label: 'Delivery timing no longer works' },
  { id: 'other', label: 'Other reason' },
];

export interface CancellationEligibility {
  canCancel: boolean;
  tone: 'eligible' | 'cancelled' | 'contact_support';
  badgeLabel: string;
  explanation: string;
}

export function evaluateOrderCancellationEligibility(
  order: Pick<Order, 'status' | 'fulfillmentStatus' | 'paymentStatus'> | null
): CancellationEligibility | null {
  if (!order) return null;
  const effectiveStatus = order.fulfillmentStatus || order.status;

  if (effectiveStatus === 'Cancelled' || order.status === 'Cancelled' || order.paymentStatus === 'cancelled') {
    return {
      canCancel: false,
      tone: 'cancelled',
      badgeLabel: 'Cancelled',
      explanation: 'This order is already cancelled and any temporary stock reservation has been released.',
    };
  }

  if (effectiveStatus === 'Delivered' || order.status === 'Delivered') {
    return {
      canCancel: false,
      tone: 'contact_support',
      badgeLabel: 'Return via Support',
      explanation: 'Delivered orders cannot be cancelled online. Please contact support to start a return or exchange.',
    };
  }

  if (effectiveStatus === 'Shipped' || order.status === 'Shipped') {
    return {
      canCancel: false,
      tone: 'contact_support',
      badgeLabel: 'In Transit',
      explanation: 'This order has already shipped and cannot be cancelled online. Reach out to support for return instructions.',
    };
  }

  if (order.paymentStatus === 'paid' || order.paymentStatus === 'partially_refunded' || order.paymentStatus === 'refunded') {
    return {
      canCancel: false,
      tone: 'contact_support',
      badgeLabel: 'Paid — Support Required',
      explanation: 'Payment has already settled. Contact our support team so we can cancel fulfillment and process a refund safely.',
    };
  }

  return {
    canCancel: true,
    tone: 'eligible',
    badgeLabel: 'Eligible for Self-Serve Cancel',
    explanation: 'You can cancel this unpaid order right now. Any reserved stock will be released immediately with no charge.',
  };
}

/**
 * Loads non-sensitive recent order references from localStorage (never stores emails or tracking tokens).
 */
export function loadRecentOrders(
  storage: Pick<Storage, 'getItem'>,
  nowMs = Date.now()
): RecentOrderEntry[] {
  try {
    const raw = storage.getItem(RECENT_ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is RecentOrderEntry => {
        if (!item || typeof item !== 'object') return false;
        const entry = item as Partial<RecentOrderEntry>;
        if (typeof entry.orderNumber !== 'string' || !entry.orderNumber.trim()) return false;
        const ts = Date.parse(entry.createdAt || '');
        if (!Number.isFinite(ts) || nowMs - ts > RECENT_ORDER_MAX_AGE_MS) return false;
        return true;
      })
      .slice(0, MAX_RECENT_ORDERS);
  } catch {
    return [];
  }
}

export function rememberRecentOrder(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  entry: RecentOrderEntry
): RecentOrderEntry[] {
  const cleanNumber = entry.orderNumber.trim();
  if (!cleanNumber) return loadRecentOrders(storage);
  const existing = loadRecentOrders(storage).filter((o) => o.orderNumber !== cleanNumber);
  const next: RecentOrderEntry[] = [
    {
      orderNumber: cleanNumber,
      createdAt: entry.createdAt || new Date().toISOString(),
      grandTotalDisplay: typeof entry.grandTotalDisplay === 'number' ? entry.grandTotalDisplay : undefined,
      currencyCode: typeof entry.currencyCode === 'string' ? entry.currencyCode : undefined,
    },
    ...existing,
  ].slice(0, MAX_RECENT_ORDERS);
  try {
    storage.setItem(RECENT_ORDERS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}
