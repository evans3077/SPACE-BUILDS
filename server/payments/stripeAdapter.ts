import crypto from 'node:crypto';
import type { PaymentAdapter, PaymentCheckoutInput, PaymentCheckoutResult, VerifiedPaymentEvent } from './types';

function toMinorUnits(amountDisplay: number, currency: string): number {
  const zeroDecimal = ['JPY', 'KRW', 'VND'].includes(currency.toUpperCase());
  return Math.max(50, Math.round(zeroDecimal ? amountDisplay : amountDisplay * 100));
}

function getHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string | undefined {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) {
      return Array.isArray(v) ? v[0] : v;
    }
  }
  return undefined;
}

export class StripePaymentAdapter implements PaymentAdapter {
  public readonly providerId = 'stripe' as const;
  public readonly mode = 'live_gateway' as const;
  public readonly displayName = 'Stripe Checkout';
  public readonly supportsRetry = true;

  private readonly secretKey: string;
  private readonly webhookSecret: string;

  constructor(secretKey: string, webhookSecret: string) {
    this.secretKey = secretKey;
    this.webhookSecret = webhookSecret;
  }

  async createCheckout(input: PaymentCheckoutInput): Promise<PaymentCheckoutResult> {
    const params = new URLSearchParams();
    params.set('mode', 'payment');
    params.set('success_url', input.successUrl);
    params.set('cancel_url', input.cancelUrl);
    params.set('client_reference_id', input.order.orderNumber);
    params.set('customer_email', input.order.customerEmail);
    params.set('metadata[orderNumber]', input.order.orderNumber);
    params.set('line_items[0][quantity]', '1');
    params.set('line_items[0][price_data][currency]', input.currency.toLowerCase());
    params.set(
      'line_items[0][price_data][unit_amount]',
      String(toMinorUnits(input.amountDisplay, input.currency))
    );
    params.set(
      'line_items[0][price_data][product_data][name]',
      `Order ${input.order.orderNumber}`
    );

    const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.secretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });

    const data = (await response.json()) as {
      id?: string;
      url?: string;
      error?: { message?: string };
    };

    if (!response.ok || !data.id || !data.url) {
      throw new Error(
        data.error?.message || `Stripe Checkout session creation failed (HTTP ${response.status}).`
      );
    }

    return {
      provider: this.providerId,
      mode: this.mode,
      paymentStatus: 'pending_payment',
      sessionId: data.id,
      checkoutUrl: data.url,
      message: 'Redirecting to Stripe Checkout for secure payment confirmation.',
    };
  }

  async verifyWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>
  ): Promise<VerifiedPaymentEvent> {
    const signatureHeader = getHeader(headers, 'stripe-signature');
    if (!signatureHeader) {
      throw new Error('Missing Stripe-Signature header.');
    }

    const parts = signatureHeader.split(',').map((p) => p.trim());
    let timestamp = '';
    const v1Signatures: string[] = [];
    for (const part of parts) {
      const [key, val] = part.split('=');
      if (key === 't' && val) timestamp = val;
      if (key === 'v1' && val) v1Signatures.push(val);
    }

    if (!timestamp || v1Signatures.length === 0) {
      throw new Error('Malformed Stripe-Signature header.');
    }

    const tsNum = Number(timestamp);
    const nowSec = Math.floor(Date.now() / 1000);
    if (!Number.isFinite(tsNum) || Math.abs(nowSec - tsNum) > 300) {
      throw new Error('Stripe webhook timestamp is outside the allowed tolerance window.');
    }

    const signedPayload = `${timestamp}.${rawBody.toString('utf8')}`;
    const expectedSig = crypto
      .createHmac('sha256', this.webhookSecret)
      .update(signedPayload, 'utf8')
      .digest('hex');

    const expectedBuf = Buffer.from(expectedSig, 'hex');
    const valid = v1Signatures.some((sig) => {
      try {
        const sigBuf = Buffer.from(sig, 'hex');
        return sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf);
      } catch {
        return false;
      }
    });

    if (!valid) {
      throw new Error('Invalid Stripe webhook signature.');
    }

    const event = JSON.parse(rawBody.toString('utf8')) as {
      id: string;
      type: string;
      data?: {
        object?: {
          id?: string;
          client_reference_id?: string;
          payment_intent?: string;
          metadata?: Record<string, string>;
          last_payment_error?: { message?: string };
        };
      };
    };

    const obj = event.data?.object;
    const orderNumber = obj?.metadata?.orderNumber || obj?.client_reference_id;

    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      return {
        eventId: event.id,
        provider: this.providerId,
        type: 'payment_succeeded',
        orderNumber,
        sessionId: obj?.id,
        paymentReference: obj?.payment_intent || obj?.id,
      };
    }

    if (event.type === 'checkout.session.expired') {
      return {
        eventId: event.id,
        provider: this.providerId,
        type: 'payment_expired',
        orderNumber,
        sessionId: obj?.id,
        reason: 'Checkout session expired before payment completion.',
      };
    }

    if (event.type === 'checkout.session.async_payment_failed' || event.type === 'payment_intent.payment_failed') {
      return {
        eventId: event.id,
        provider: this.providerId,
        type: 'payment_failed',
        orderNumber,
        sessionId: obj?.id,
        reason: obj?.last_payment_error?.message || 'Payment authorization declined.',
      };
    }

    return {
      eventId: event.id,
      provider: this.providerId,
      type: 'ignored',
      orderNumber,
      sessionId: obj?.id,
    };
  }
}
