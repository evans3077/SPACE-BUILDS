import type { PaymentAdapter, PaymentCheckoutInput, PaymentCheckoutResult, VerifiedPaymentEvent } from './types';

export class ManualDemoPaymentAdapter implements PaymentAdapter {
  public readonly providerId = 'manual_demo' as const;
  public readonly mode = 'demo_manual' as const;
  public readonly displayName = 'Manual / Demo Order (No Charge)';
  public readonly supportsRetry = false;

  async createCheckout(input: PaymentCheckoutInput): Promise<PaymentCheckoutResult> {
    return {
      provider: this.providerId,
      mode: this.mode,
      paymentStatus: 'manual_demo',
      sessionId: `demo-order-${input.order.orderNumber}`,
      message:
        'Order recorded in Manual / Demo mode. No online payment was processed or charged.',
    };
  }

  async verifyWebhook(): Promise<VerifiedPaymentEvent> {
    throw new Error('Manual / Demo payment mode does not accept external payment webhooks.');
  }
}
