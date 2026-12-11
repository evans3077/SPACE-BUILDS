import type { CurrencyCode, Order, PaymentProviderId, PaymentStatus } from '../../src/types';

export interface PaymentCheckoutInput {
  order: Order;
  currency: CurrencyCode;
  amountDisplay: number;
  successUrl: string;
  cancelUrl: string;
}

export interface PaymentCheckoutResult {
  provider: PaymentProviderId;
  mode: 'demo_manual' | 'live_gateway';
  paymentStatus: PaymentStatus;
  sessionId?: string;
  checkoutUrl?: string;
  message: string;
}

export interface VerifiedPaymentEvent {
  eventId: string;
  provider: PaymentProviderId;
  type: 'payment_succeeded' | 'payment_failed' | 'payment_expired' | 'ignored';
  orderNumber?: string;
  sessionId?: string;
  paymentReference?: string;
  reason?: string;
}

export interface PaymentAdapter {
  readonly providerId: PaymentProviderId;
  readonly mode: 'demo_manual' | 'live_gateway';
  readonly displayName: string;
  readonly supportsRetry: boolean;
  createCheckout(input: PaymentCheckoutInput): Promise<PaymentCheckoutResult>;
  verifyWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>
  ): Promise<VerifiedPaymentEvent>;
}
