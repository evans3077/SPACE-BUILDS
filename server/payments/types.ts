import type { CurrencyCode, Order, PaymentProviderId, PaymentStatus } from '../../src/types';

export interface PaymentCheckoutInput {
  order: Order;
  currency: CurrencyCode;
  amountDisplay: number;
  successUrl: string;
  cancelUrl: string;
  idempotencyKey?: string;
}

export interface PaymentCheckoutResult {
  provider: PaymentProviderId;
  mode: 'demo_manual' | 'live_gateway';
  paymentStatus: PaymentStatus;
  sessionId?: string;
  checkoutUrl?: string;
  amountMinorExpected?: number;
  message: string;
}

export type VerifiedPaymentEventType =
  | 'payment_succeeded'
  | 'payment_processing'
  | 'payment_failed'
  | 'payment_expired'
  | 'charge_refunded'
  | 'dispute_opened'
  | 'dispute_closed'
  | 'ignored';

export interface VerifiedPaymentEvent {
  eventId: string;
  provider: PaymentProviderId;
  type: VerifiedPaymentEventType;
  rawEventType?: string;
  orderNumber?: string;
  sessionId?: string;
  paymentReference?: string;
  paymentIntentId?: string;
  currencyCode?: string;
  amountTotalMinor?: number;
  amountRefundedMinor?: number;
  paymentStatusRaw?: string;
  disputeId?: string;
  disputeStatus?: string;
  disputeReason?: string;
  reason?: string;
}

export interface RefundRequestInput {
  order: Order;
  amountMinor?: number;
  amountDisplay?: number;
  reason?: 'duplicate' | 'fraudulent' | 'requested_by_customer';
  idempotencyKey: string;
}

export interface RefundResult {
  refundId: string;
  status: string;
  amountMinor: number;
  amountDisplay: number;
  currencyCode: CurrencyCode;
  isFullRefund: boolean;
}

export interface RemotePaymentSnapshot {
  provider: PaymentProviderId;
  sessionId?: string;
  paymentIntentId?: string;
  sessionStatus?: string;
  paymentStatus: 'paid' | 'unpaid' | 'processing' | 'failed' | 'expired' | 'refunded' | 'partially_refunded' | 'disputed' | 'unknown';
  amountTotalMinor?: number;
  amountRefundedMinor?: number;
  currencyCode?: string;
  disputeId?: string;
  disputeStatus?: string;
  disputeReason?: string;
}

export interface PaymentAdapter {
  readonly providerId: PaymentProviderId;
  readonly mode: 'demo_manual' | 'live_gateway';
  readonly displayName: string;
  readonly supportsRetry: boolean;
  readonly supportsRefunds: boolean;
  readonly supportsReconciliation: boolean;
  validateCheckoutAmount(amountDisplay: number, currency: CurrencyCode): number;
  createCheckout(input: PaymentCheckoutInput): Promise<PaymentCheckoutResult>;
  verifyWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>
  ): Promise<VerifiedPaymentEvent>;
  createRefund(input: RefundRequestInput): Promise<RefundResult>;
  fetchPaymentState(order: Order): Promise<RemotePaymentSnapshot>;
}
