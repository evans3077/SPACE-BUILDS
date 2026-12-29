import type { Order } from '../types';

export function formatPaymentStatusLabel(status?: Order['paymentStatus']): string {
  switch (status) {
    case 'paid':
      return 'Paid (Verified)';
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
  return status === 'paid';
}
