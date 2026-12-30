import type { FulfillmentStatus, Order } from '../types';

export const FULFILLMENT_STATUS_OPTIONS: FulfillmentStatus[] = [
  'Pending Payment',
  'Payment Confirmed',
  'Processing',
  'Ready for Dispatch',
  'Shipped',
  'Delivered',
  'Cancelled',
  'Payment Failed',
  'Partially Refunded',
  'Refunded',
  'Returned',
  'Disputed',
];

export const PRIMARY_FULFILLMENT_FLOW: FulfillmentStatus[] = [
  'Pending Payment',
  'Payment Confirmed',
  'Processing',
  'Ready for Dispatch',
  'Shipped',
  'Delivered',
];

export function formatPaymentStatusLabel(status?: Order['paymentStatus']): string {
  switch (status) {
    case 'paid':
      return 'Paid (Verified)';
    case 'partially_refunded':
      return 'Partially Refunded';
    case 'refunded':
      return 'Refunded';
    case 'disputed':
      return 'Disputed / Chargeback';
    case 'manual_demo':
      return 'Manual / Demo (No Online Charge)';
    case 'pending_payment':
      return 'Awaiting Payment';
    case 'failed':
      return 'Payment Failed';
    case 'cancelled':
      return 'Cancelled';
    default:
      return 'Unknown / Legacy';
  }
}

export function getEffectiveFulfillmentStatus(order: Pick<Order, 'status' | 'fulfillmentStatus'>): FulfillmentStatus {
  if (order.fulfillmentStatus) return order.fulfillmentStatus;
  if (order.status === 'Confirmed') return 'Payment Confirmed';
  if (FULFILLMENT_STATUS_OPTIONS.includes(order.status as FulfillmentStatus)) {
    return order.status as FulfillmentStatus;
  }
  return 'Pending Payment';
}

export function toLegacyStatusFromFulfillment(status: FulfillmentStatus): Order['status'] {
  if (status === 'Payment Confirmed') return 'Confirmed';
  return status;
}

export function isOrderPaymentVerified(status?: Order['paymentStatus']): boolean {
  return status === 'paid' || status === 'partially_refunded';
}

export function getFulfillmentTone(status: FulfillmentStatus): 'neutral' | 'info' | 'success' | 'warning' | 'danger' {
  switch (status) {
    case 'Delivered':
    case 'Payment Confirmed':
      return 'success';
    case 'Processing':
    case 'Ready for Dispatch':
    case 'Shipped':
      return 'info';
    case 'Pending Payment':
    case 'Partially Refunded':
    case 'Returned':
      return 'warning';
    case 'Cancelled':
    case 'Payment Failed':
    case 'Refunded':
    case 'Disputed':
      return 'danger';
    default:
      return 'neutral';
  }
}

