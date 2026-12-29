import Stripe from 'stripe';
import type { CurrencyCode, Order } from '../../src/types';
import type {
  PaymentAdapter,
  PaymentCheckoutInput,
  PaymentCheckoutResult,
  RefundRequestInput,
  RefundResult,
  RemotePaymentSnapshot,
  VerifiedPaymentEvent,
} from './types';

export class StripeValidationError extends Error {
  public readonly statusCode = 400;

  constructor(message: string) {
    super(message);
    this.name = 'StripeValidationError';
  }
}

const ZERO_DECIMAL_CURRENCIES = new Set([
  'BIF',
  'CLP',
  'DJF',
  'GNF',
  'JPY',
  'KMF',
  'KRW',
  'MGA',
  'PYG',
  'RWF',
  'UGX',
  'VND',
  'VUV',
  'XAF',
  'XOF',
  'XPF',
]);

// Stripe minimum charge amounts in minor units (never inflate charges to meet these).
const STRIPE_MIN_MINOR_UNITS: Record<string, number> = {
  USD: 50,
  GBP: 30,
  EUR: 50,
  CAD: 50,
  AUD: 50,
  KES: 5000,
  JPY: 50,
  KRW: 500,
  VND: 10000,
};

export function getCurrencyDecimals(currency: string): 0 | 2 {
  return ZERO_DECIMAL_CURRENCIES.has(currency.trim().toUpperCase()) ? 0 : 2;
}

export function getStripeMinimumMinorUnits(currency: string): number {
  const code = currency.trim().toUpperCase();
  return STRIPE_MIN_MINOR_UNITS[code] ?? 50;
}

export function minorUnitsToDisplay(amountMinor: number, currency: string): number {
  const decimals = getCurrencyDecimals(currency);
  if (decimals === 0) return Math.round(amountMinor);
  return Math.round((amountMinor / 100) * 100) / 100;
}

/**
 * Converts a display amount to strict Stripe integer minor units.
 * Throws StripeValidationError instead of silently inflating the customer's charge.
 */
export function toStrictMinorUnits(amountDisplay: number, currency: string): number {
  const code = currency.trim().toUpperCase();
  if (!Number.isFinite(amountDisplay) || amountDisplay <= 0) {
    throw new StripeValidationError(`Invalid payment amount for ${code}. Amount must be greater than zero.`);
  }
  const decimals = getCurrencyDecimals(code);
  const rawMinor = decimals === 0 ? Math.round(amountDisplay) : Math.round(amountDisplay * 100);
  const minMinor = getStripeMinimumMinorUnits(code);

  if (rawMinor < minMinor) {
    const minDisplay = minorUnitsToDisplay(minMinor, code);
    throw new StripeValidationError(
      `Order total (${decimals === 0 ? amountDisplay : amountDisplay.toFixed(2)} ${code}) is below the minimum chargeable Stripe amount of ${decimals === 0 ? minDisplay : minDisplay.toFixed(2)} ${code}.`
    );
  }
  return rawMinor;
}

export function verifyPaymentMatchesOrder(
  event: Pick<VerifiedPaymentEvent, 'orderNumber' | 'currencyCode' | 'amountTotalMinor'>,
  order: Pick<Order, 'orderNumber' | 'currencyCode' | 'grandTotalDisplay' | 'amountMinorExpected'>
): { ok: boolean; reason?: string } {
  if (
    event.orderNumber &&
    event.orderNumber.trim().toLowerCase() !== order.orderNumber.trim().toLowerCase()
  ) {
    return {
      ok: false,
      reason: `Order ID mismatch: Stripe event referenced "${event.orderNumber}" instead of "${order.orderNumber}".`,
    };
  }

  if (
    event.currencyCode &&
    event.currencyCode.trim().toUpperCase() !== order.currencyCode.trim().toUpperCase()
  ) {
    return {
      ok: false,
      reason: `Currency mismatch: Stripe charged ${event.currencyCode.toUpperCase()} but order ${order.orderNumber} expects ${order.currencyCode.toUpperCase()}.`,
    };
  }

  if (typeof event.amountTotalMinor === 'number' && Number.isFinite(event.amountTotalMinor)) {
    const expectedMinor =
      typeof order.amountMinorExpected === 'number' && order.amountMinorExpected > 0
        ? order.amountMinorExpected
        : toStrictMinorUnits(order.grandTotalDisplay, order.currencyCode);
    if (event.amountTotalMinor !== expectedMinor) {
      return {
        ok: false,
        reason: `Amount mismatch: Stripe reported ${event.amountTotalMinor} minor units but order ${order.orderNumber} expects ${expectedMinor} minor units (${order.currencyCode.toUpperCase()}).`,
      };
    }
  }

  return { ok: true };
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

export interface StripeClientLike {
  checkout: {
    sessions: {
      create: Stripe['checkout']['sessions']['create'];
      retrieve: Stripe['checkout']['sessions']['retrieve'];
    };
  };
  paymentIntents: {
    retrieve: Stripe['paymentIntents']['retrieve'];
  };
  refunds: {
    create: Stripe['refunds']['create'];
  };
  webhooks: {
    constructEvent: Stripe['webhooks']['constructEvent'];
  };
}

export class StripePaymentAdapter implements PaymentAdapter {
  public readonly providerId = 'stripe' as const;
  public readonly mode = 'live_gateway' as const;
  public readonly displayName = 'Stripe Checkout';
  public readonly supportsRetry = true;
  public readonly supportsRefunds = true;
  public readonly supportsReconciliation = true;

  private readonly webhookSecret: string;
  private readonly stripe: StripeClientLike;

  constructor(secretKey: string, webhookSecret: string, stripeClient?: StripeClientLike) {
    this.webhookSecret = webhookSecret;
    this.stripe =
      stripeClient ||
      new Stripe(secretKey, {
        maxNetworkRetries: 2,
        timeout: 15_000,
      });
  }

  validateCheckoutAmount(amountDisplay: number, currency: CurrencyCode): number {
    return toStrictMinorUnits(amountDisplay, currency);
  }

  async createCheckout(input: PaymentCheckoutInput): Promise<PaymentCheckoutResult> {
    const unitAmount = toStrictMinorUnits(input.amountDisplay, input.currency);
    const idempotencyKey =
      input.idempotencyKey ||
      `checkout-${input.order.orderNumber}-${unitAmount}-${input.currency.toUpperCase()}`;

    const session = await this.stripe.checkout.sessions.create(
      {
        mode: 'payment',
        success_url: input.successUrl,
        cancel_url: input.cancelUrl,
        client_reference_id: input.order.orderNumber,
        customer_email: input.order.customerEmail,
        metadata: {
          orderNumber: input.order.orderNumber,
          expectedCurrency: input.currency.toUpperCase(),
          expectedAmountMinor: String(unitAmount),
        },
        payment_intent_data: {
          metadata: {
            orderNumber: input.order.orderNumber,
            expectedCurrency: input.currency.toUpperCase(),
            expectedAmountMinor: String(unitAmount),
          },
        },
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: input.currency.toLowerCase(),
              unit_amount: unitAmount,
              product_data: {
                name: `Order ${input.order.orderNumber}`,
              },
            },
          },
        ],
      },
      { idempotencyKey }
    );

    if (!session.id || !session.url) {
      throw new Error('Stripe Checkout session response did not include a session ID and URL.');
    }

    return {
      provider: this.providerId,
      mode: this.mode,
      paymentStatus: 'pending_payment',
      sessionId: session.id,
      checkoutUrl: session.url,
      amountMinorExpected: unitAmount,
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

    const event = this.stripe.webhooks.constructEvent(rawBody, signatureHeader, this.webhookSecret);
    const obj = (event.data?.object || {}) as unknown as Record<string, unknown>;
    const metadata = (obj.metadata || {}) as Record<string, string | undefined>;
    const orderNumber =
      (typeof metadata.orderNumber === 'string' && metadata.orderNumber) ||
      (typeof obj.client_reference_id === 'string' && obj.client_reference_id) ||
      undefined;

    const paymentIntentField = obj.payment_intent;
    const paymentIntentId =
      typeof paymentIntentField === 'string'
        ? paymentIntentField
        : typeof paymentIntentField === 'object' && paymentIntentField && 'id' in paymentIntentField
          ? String((paymentIntentField as { id?: string }).id || '') || undefined
          : event.type.startsWith('payment_intent.') && typeof obj.id === 'string'
            ? obj.id
            : undefined;

    const currencyCode =
      typeof obj.currency === 'string' ? obj.currency.toUpperCase() : undefined;
    const amountTotalMinor =
      typeof obj.amount_total === 'number'
        ? obj.amount_total
        : typeof obj.amount === 'number'
          ? obj.amount
          : undefined;
    const amountRefundedMinor =
      typeof obj.amount_refunded === 'number' ? obj.amount_refunded : undefined;
    const paymentStatusRaw =
      typeof obj.payment_status === 'string' ? obj.payment_status : undefined;

    if (event.type === 'checkout.session.completed') {
      const sessionId = typeof obj.id === 'string' ? obj.id : undefined;
      if (paymentStatusRaw === 'paid') {
        return {
          eventId: event.id,
          provider: this.providerId,
          type: 'payment_succeeded',
          rawEventType: event.type,
          orderNumber,
          sessionId,
          paymentIntentId,
          paymentReference: paymentIntentId || sessionId,
          currencyCode,
          amountTotalMinor,
          paymentStatusRaw,
        };
      }
      // Delayed / async payment methods (ACH, SEPA, Bacs, etc.) complete checkout before settlement.
      return {
        eventId: event.id,
        provider: this.providerId,
        type: 'payment_processing',
        rawEventType: event.type,
        orderNumber,
        sessionId,
        paymentIntentId,
        paymentReference: paymentIntentId || sessionId,
        currencyCode,
        amountTotalMinor,
        paymentStatusRaw: paymentStatusRaw || 'unpaid',
        reason: 'Checkout completed; awaiting asynchronous payment settlement.',
      };
    }

    if (event.type === 'checkout.session.async_payment_succeeded') {
      const sessionId = typeof obj.id === 'string' ? obj.id : undefined;
      return {
        eventId: event.id,
        provider: this.providerId,
        type: 'payment_succeeded',
        rawEventType: event.type,
        orderNumber,
        sessionId,
        paymentIntentId,
        paymentReference: paymentIntentId || sessionId,
        currencyCode,
        amountTotalMinor,
        paymentStatusRaw: 'paid',
      };
    }

    if (event.type === 'checkout.session.expired') {
      return {
        eventId: event.id,
        provider: this.providerId,
        type: 'payment_expired',
        rawEventType: event.type,
        orderNumber,
        sessionId: typeof obj.id === 'string' ? obj.id : undefined,
        paymentIntentId,
        reason: 'Checkout session expired before payment completion.',
      };
    }

    if (
      event.type === 'checkout.session.async_payment_failed' ||
      event.type === 'payment_intent.payment_failed'
    ) {
      const lastErr = (obj.last_payment_error || {}) as { message?: string };
      return {
        eventId: event.id,
        provider: this.providerId,
        type: 'payment_failed',
        rawEventType: event.type,
        orderNumber,
        sessionId: event.type.startsWith('checkout.session.') && typeof obj.id === 'string' ? obj.id : undefined,
        paymentIntentId,
        reason: lastErr.message || 'Payment authorization declined or async payment failed.',
      };
    }

    if (event.type === 'charge.refunded') {
      return {
        eventId: event.id,
        provider: this.providerId,
        type: 'charge_refunded',
        rawEventType: event.type,
        orderNumber,
        paymentIntentId,
        paymentReference: paymentIntentId || (typeof obj.id === 'string' ? obj.id : undefined),
        currencyCode,
        amountTotalMinor,
        amountRefundedMinor,
      };
    }

    if (event.type === 'charge.dispute.created' || event.type === 'charge.dispute.updated') {
      return {
        eventId: event.id,
        provider: this.providerId,
        type: 'dispute_opened',
        rawEventType: event.type,
        orderNumber,
        paymentIntentId,
        paymentReference: paymentIntentId || (typeof obj.charge === 'string' ? obj.charge : undefined),
        disputeId: typeof obj.id === 'string' ? obj.id : undefined,
        disputeStatus: typeof obj.status === 'string' ? obj.status : 'open',
        disputeReason: typeof obj.reason === 'string' ? obj.reason : undefined,
        amountTotalMinor,
        currencyCode,
      };
    }

    if (event.type === 'charge.dispute.closed') {
      return {
        eventId: event.id,
        provider: this.providerId,
        type: 'dispute_closed',
        rawEventType: event.type,
        orderNumber,
        paymentIntentId,
        paymentReference: paymentIntentId || (typeof obj.charge === 'string' ? obj.charge : undefined),
        disputeId: typeof obj.id === 'string' ? obj.id : undefined,
        disputeStatus: typeof obj.status === 'string' ? obj.status : 'closed',
        disputeReason: typeof obj.reason === 'string' ? obj.reason : undefined,
      };
    }

    return {
      eventId: event.id,
      provider: this.providerId,
      type: 'ignored',
      rawEventType: event.type,
      orderNumber,
      sessionId: typeof obj.id === 'string' ? obj.id : undefined,
      paymentIntentId,
    };
  }

  async createRefund(input: RefundRequestInput): Promise<RefundResult> {
    const order = input.order;
    const paymentIntentId =
      order.paymentIntentId ||
      (order.paymentReference?.startsWith('pi_') ? order.paymentReference : undefined);

    if (!paymentIntentId) {
      throw new StripeValidationError(
        `Order ${order.orderNumber} does not have a Stripe PaymentIntent ID eligible for refund.`
      );
    }

    const totalMinor =
      typeof order.paidAmountMinor === 'number' && order.paidAmountMinor > 0
        ? order.paidAmountMinor
        : typeof order.amountMinorExpected === 'number' && order.amountMinorExpected > 0
          ? order.amountMinorExpected
          : toStrictMinorUnits(order.grandTotalDisplay, order.currencyCode);
    const alreadyRefundedMinor = order.refundedAmountMinor ?? 0;
    const remainingMinor = Math.max(0, totalMinor - alreadyRefundedMinor);

    if (remainingMinor <= 0) {
      throw new StripeValidationError(`Order ${order.orderNumber} has already been fully refunded.`);
    }

    let refundMinor: number;
    if (typeof input.amountMinor === 'number') {
      refundMinor = Math.round(input.amountMinor);
    } else if (typeof input.amountDisplay === 'number') {
      const decimals = getCurrencyDecimals(order.currencyCode);
      refundMinor =
        decimals === 0 ? Math.round(input.amountDisplay) : Math.round(input.amountDisplay * 100);
    } else {
      refundMinor = remainingMinor;
    }

    if (!Number.isFinite(refundMinor) || refundMinor <= 0) {
      throw new StripeValidationError('Refund amount must be greater than zero.');
    }
    if (refundMinor > remainingMinor) {
      const maxDisplay = minorUnitsToDisplay(remainingMinor, order.currencyCode);
      throw new StripeValidationError(
        `Refund amount exceeds remaining refundable balance of ${maxDisplay.toFixed(getCurrencyDecimals(order.currencyCode))} ${order.currencyCode}.`
      );
    }

    const refund = await this.stripe.refunds.create(
      {
        payment_intent: paymentIntentId,
        amount: refundMinor,
        reason: input.reason || 'requested_by_customer',
        metadata: {
          orderNumber: order.orderNumber,
        },
      },
      { idempotencyKey: input.idempotencyKey }
    );

    const newRefundedTotal = alreadyRefundedMinor + refundMinor;
    return {
      refundId: refund.id,
      status: refund.status || 'succeeded',
      amountMinor: refundMinor,
      amountDisplay: minorUnitsToDisplay(refundMinor, order.currencyCode),
      currencyCode: order.currencyCode,
      isFullRefund: newRefundedTotal >= totalMinor,
    };
  }

  async fetchPaymentState(order: Order): Promise<RemotePaymentSnapshot> {
    if (order.paymentSessionId && order.paymentSessionId.startsWith('cs_')) {
      const session = await this.stripe.checkout.sessions.retrieve(order.paymentSessionId, {
        expand: ['payment_intent'],
      });
      const pi =
        session.payment_intent && typeof session.payment_intent === 'object'
          ? (session.payment_intent as Stripe.PaymentIntent)
          : null;
      const paymentIntentId =
        pi?.id || (typeof session.payment_intent === 'string' ? session.payment_intent : undefined);
      const latestCharge =
        pi?.latest_charge && typeof pi.latest_charge === 'object'
          ? (pi.latest_charge as Stripe.Charge)
          : null;

      let amountRefundedMinor = latestCharge?.amount_refunded ?? 0;
      const amountTotalMinor =
        typeof session.amount_total === 'number'
          ? session.amount_total
          : typeof pi?.amount_received === 'number'
            ? pi.amount_received
            : undefined;
      const currencyCode = (session.currency || pi?.currency || '').toUpperCase() || undefined;

      // If latest_charge wasn't expanded on session retrieve, fetch PI directly for refund/dispute visibility
      let disputed = Boolean(latestCharge?.disputed);
      if (paymentIntentId && !latestCharge && (session.payment_status === 'paid' || pi?.status === 'succeeded')) {
        try {
          const fullPi = await this.stripe.paymentIntents.retrieve(paymentIntentId, {
            expand: ['latest_charge'],
          });
          if (fullPi.latest_charge && typeof fullPi.latest_charge === 'object') {
            amountRefundedMinor = fullPi.latest_charge.amount_refunded ?? 0;
            disputed = Boolean(fullPi.latest_charge.disputed);
          }
        } catch {
          // Non-fatal; proceed with session snapshot
        }
      }

      let mappedStatus: RemotePaymentSnapshot['paymentStatus'] = 'unknown';
      if (disputed) {
        mappedStatus = 'disputed';
      } else if (
        typeof amountTotalMinor === 'number' &&
        amountTotalMinor > 0 &&
        amountRefundedMinor >= amountTotalMinor
      ) {
        mappedStatus = 'refunded';
      } else if (amountRefundedMinor > 0) {
        mappedStatus = 'partially_refunded';
      } else if (session.status === 'expired') {
        mappedStatus = 'expired';
      } else if (session.payment_status === 'paid' || pi?.status === 'succeeded') {
        mappedStatus = 'paid';
      } else if (pi?.status === 'processing') {
        mappedStatus = 'processing';
      } else if (pi?.status === 'requires_payment_method' && pi.last_payment_error) {
        mappedStatus = 'failed';
      } else {
        mappedStatus = 'unpaid';
      }

      return {
        provider: this.providerId,
        sessionId: session.id,
        paymentIntentId,
        sessionStatus: session.status || undefined,
        paymentStatus: mappedStatus,
        amountTotalMinor,
        amountRefundedMinor,
        currencyCode,
      };
    }

    const piId =
      order.paymentIntentId ||
      (order.paymentReference?.startsWith('pi_') ? order.paymentReference : undefined);
    if (!piId) {
      throw new StripeValidationError(
        `Order ${order.orderNumber} has no Stripe Checkout Session or PaymentIntent reference.`
      );
    }

    const pi = await this.stripe.paymentIntents.retrieve(piId, {
      expand: ['latest_charge'],
    });
    const latestCharge =
      pi.latest_charge && typeof pi.latest_charge === 'object'
        ? (pi.latest_charge as Stripe.Charge)
        : null;
    const amountTotalMinor = pi.amount_received || pi.amount;
    const amountRefundedMinor = latestCharge?.amount_refunded ?? 0;

    let mappedStatus: RemotePaymentSnapshot['paymentStatus'] = 'unknown';
    if (latestCharge?.disputed) {
      mappedStatus = 'disputed';
    } else if (amountTotalMinor > 0 && amountRefundedMinor >= amountTotalMinor) {
      mappedStatus = 'refunded';
    } else if (amountRefundedMinor > 0) {
      mappedStatus = 'partially_refunded';
    } else if (pi.status === 'succeeded') {
      mappedStatus = 'paid';
    } else if (pi.status === 'processing') {
      mappedStatus = 'processing';
    } else if (pi.status === 'canceled') {
      mappedStatus = 'expired';
    } else if (pi.last_payment_error) {
      mappedStatus = 'failed';
    } else {
      mappedStatus = 'unpaid';
    }

    return {
      provider: this.providerId,
      paymentIntentId: pi.id,
      paymentStatus: mappedStatus,
      amountTotalMinor,
      amountRefundedMinor,
      currencyCode: pi.currency.toUpperCase(),
    };
  }
}
