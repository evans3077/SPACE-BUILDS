import type { CurrencyCode } from '../../src/types';
import type {
  PaymentAdapter,
  PaymentCheckoutInput,
  PaymentCheckoutResult,
  RefundResult,
  RemotePaymentSnapshot,
  VerifiedPaymentEvent,
} from './types';

export class ManualDemoPaymentAdapter implements PaymentAdapter {
  public readonly providerId = 'manual_demo' as const;
  public readonly mode = 'demo_manual' as const;
  public readonly displayName = 'Manual / Demo Order (No Charge)';
  public readonly supportsRetry = false;
  public readonly supportsRefunds = false;
  public readonly supportsReconciliation = false;

  validateCheckoutAmount(amountDisplay: number, currency: CurrencyCode): number {
    if (!Number.isFinite(amountDisplay) || amountDisplay <= 0) {
      throw new Error(`Invalid order amount for ${currency}.`);
    }
    const zeroDecimal = ['JPY', 'KRW', 'VND'].includes(currency.toUpperCase());
    return Math.round(zeroDecimal ? amountDisplay : amountDisplay * 100);
  }

  async createCheckout(input: PaymentCheckoutInput): Promise<PaymentCheckoutResult> {
    const expectedMinor = this.validateCheckoutAmount(input.amountDisplay, input.currency);
    return {
      provider: this.providerId,
      mode: this.mode,
      paymentStatus: 'manual_demo',
      sessionId: `demo-order-${input.order.orderNumber}`,
      amountMinorExpected: expectedMinor,
      message:
        'Order recorded in Manual / Demo mode. No online payment was processed or charged.',
    };
  }

  async verifyWebhook(): Promise<VerifiedPaymentEvent> {
    throw new Error('Manual / Demo payment mode does not accept external payment webhooks.');
  }

  async createRefund(): Promise<RefundResult> {
    throw new Error('Live refunds are only available when PAYMENT_PROVIDER=stripe is active.');
  }

  async fetchPaymentState(): Promise<RemotePaymentSnapshot> {
    throw new Error('Stripe reconciliation is only available when PAYMENT_PROVIDER=stripe is active.');
  }
}
