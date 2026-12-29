import type { Order } from '../types';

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

export function isOrderPaymentVerified(status?: Order['paymentStatus']): boolean {
  return status === 'paid' || status === 'partially_refunded';
}
