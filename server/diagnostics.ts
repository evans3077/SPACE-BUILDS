import type { Order, Product, StoreProfile } from '../src/types';
import {
  EMAIL_TEMPLATE_KEYS,
  renderTransactionalEmail,
  type RenderedEmail,
} from './emailTemplates';
import { sanitizeOrderPrefix } from './verticalPresets';

export type WebhookSimulationScenarioId =
  | 'payment_succeeded'
  | 'payment_failed'
  | 'charge_refunded'
  | 'amount_mismatch'
  | 'duplicate_replay';

export interface WebhookSimulationScenario {
  id: WebhookSimulationScenarioId;
  label: string;
  eventType: string;
  description: string;
}

export const WEBHOOK_SIMULATION_SCENARIOS: WebhookSimulationScenario[] = [
  {
    id: 'payment_succeeded',
    label: 'Payment Succeeded',
    eventType: 'checkout.session.completed',
    description: 'Verifies amount/currency match, confirms payment, commits reserved stock, and sends receipt.',
  },
  {
    id: 'payment_failed',
    label: 'Payment Failed',
    eventType: 'payment_intent.payment_failed',
    description: 'Marks payment failed, keeps order recoverable for retry, and sends failure notice.',
  },
  {
    id: 'charge_refunded',
    label: 'Full Refund Issued',
    eventType: 'charge.refunded',
    description: 'Records refund settlement, restores eligible stock, reverses pending referrals, and notifies buyer.',
  },
  {
    id: 'amount_mismatch',
    label: 'Amount Mismatch Guard',
    eventType: 'checkout.session.completed',
    description: 'Tests fraud protection when provider amount differs from order total — holds order for review.',
  },
  {
    id: 'duplicate_replay',
    label: 'Duplicate Replay (Idempotency)',
    eventType: 'checkout.session.completed',
    description: 'Simulates Stripe retrying an already-processed event ID to verify zero double-deductions.',
  },
];

export interface WebhookSimulationResult {
  dryRun: true;
  scenario: WebhookSimulationScenarioId;
  eventId: string;
  eventType: string;
  orderNumber: string;
  wouldMutate: boolean;
  idempotencyStatus: 'claimed_new' | 'duplicate_ignored';
  verification: {
    signatureCheck: 'simulated_valid';
    amountMatch: boolean;
    currencyMatch: boolean;
    reason?: string;
  };
  currentPaymentStatus: string;
  nextPaymentStatus: string;
  currentFulfillmentStatus: string;
  nextFulfillmentStatus: string;
  stockAction: string;
  referralAction: string;
  emailsTriggered: string[];
  steps: Array<{ label: string; status: 'pass' | 'warn' | 'skip'; detail: string }>;
  samplePayload: Record<string, unknown>;
}

/**
 * Removes control characters and caps length for customer-supplied cancellation reasons.
 */
export function sanitizeCancellationReason(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240);
}

export function buildSampleEmailPreviews(
  storeProfile: StoreProfile,
  primaryHex: string | undefined,
  products: Array<Pick<Product, 'sku' | 'name' | 'priceUsd' | 'isActive'>>
): RenderedEmail[] {
  const prefix = sanitizeOrderPrefix(storeProfile.orderNumberPrefix, 'SB');
  const year = new Date().getFullYear();
  const sampleOrderNumber = storeProfile.sampleOrderNumber || `${prefix}-${year}-1001`;
  const sampleProduct = products.find((p) => p.isActive) || {
    sku: 'ITEM-001',
    name: 'Sample Catalog Item',
    priceUsd: 299,
  };
  const emailDomain = (storeProfile.supportEmail || 'support@store.example').split('@')[1] || 'store.example';
  const sampleBaseUrl = `https://${emailDomain}`;
  const sampleOrder: Order = {
    orderNumber: sampleOrderNumber,
    customerEmail: 'customer@example.com',
    customerName: 'Alex Buyer',
    shippingAddress: storeProfile.physicalAddress || storeProfile.city || '123 Main St',
    currencyCode: storeProfile.baseCurrency || 'USD',
    subtotalDisplay: sampleProduct.priceUsd,
    storefrontSaleSavingsDisplay: 0,
    buildTierDiscountDisplay: 0,
    promoDiscountDisplay: 0,
    grandTotalDisplay: sampleProduct.priceUsd,
    status: 'Confirmed',
    fulfillmentStatus: 'Shipped',
    paymentStatus: 'paid',
    carrierName: 'Express Courier',
    trackingNumber: 'TRK-1012345678',
    estimatedDeliveryWindow: '3–5 business days',
    itemsSummary: [
      { sku: sampleProduct.sku, name: sampleProduct.name, qty: 1, unitDisplay: sampleProduct.priceUsd },
    ],
    trackingEvents: [],
    createdAt: new Date().toISOString(),
  };
  const branding = { storeProfile, primaryHex };

  return EMAIL_TEMPLATE_KEYS.map((key) => {
    switch (key) {
      case 'welcome':
        return renderTransactionalEmail(key, branding, {
          fullName: 'Alex Buyer',
          accountUrl: `${sampleBaseUrl}/account`,
        });
      case 'email_verification':
        return renderTransactionalEmail(key, branding, {
          fullName: 'Alex Buyer',
          verificationCode: 'VERIFY-84A2',
        });
      case 'password_reset':
        return renderTransactionalEmail(key, branding, {
          resetCode: 'RESET-91K4',
          expiresMinutes: 15,
        });
      case 'order_confirmation':
        return renderTransactionalEmail(key, branding, {
          order: sampleOrder,
          trackingUrl: `${sampleBaseUrl}/track?order=${encodeURIComponent(sampleOrderNumber)}`,
        });
      case 'payment_receipt':
        return renderTransactionalEmail(key, branding, {
          order: sampleOrder,
          paymentRef: 'pi_sample_123',
        });
      case 'payment_failure':
        return renderTransactionalEmail(key, branding, {
          order: sampleOrder,
          reason: 'Card declined by issuer',
        });
      case 'order_dispatched':
        return renderTransactionalEmail(key, branding, {
          order: sampleOrder,
          carrierName: 'Express Courier',
          trackingNumber: 'TRK-1012345678',
        });
      case 'order_delivered':
        return renderTransactionalEmail(key, branding, { order: sampleOrder });
      case 'order_cancelled':
        return renderTransactionalEmail(key, branding, {
          order: sampleOrder,
          reason: 'Cancelled by request',
        });
      case 'refund_confirmation':
        return renderTransactionalEmail(key, branding, {
          order: sampleOrder,
          refundAmountDisplay: sampleProduct.priceUsd,
          refundId: 're_sample_1',
          isFullRefund: true,
        });
      case 'low_stock_alert':
        return renderTransactionalEmail(key, branding, {
          items: [
            {
              sku: sampleProduct.sku,
              name: sampleProduct.name,
              onHandQty: 2,
              availableQty: 1,
              lowStockThreshold: 5,
            },
          ],
        });
    }
  });
}

export function simulateWebhookTransition(
  scenario: WebhookSimulationScenarioId,
  target: Pick<
    Order,
    'orderNumber' | 'currencyCode' | 'grandTotalDisplay' | 'paymentStatus' | 'fulfillmentStatus' | 'status' | 'stockState'
  >,
  city: string
): WebhookSimulationResult {
  const eventId = `evt_sim_${scenario}_${Date.now().toString(36)}`;
  const expectedAmountMinor = Math.max(0, Math.round(target.grandTotalDisplay * 100));
  const currentPaymentStatus = target.paymentStatus || 'pending_payment';
  const currentFulfillmentStatus = target.fulfillmentStatus || target.status || 'Pending Payment';
  const currency = (target.currencyCode || 'USD').toLowerCase();

  if (scenario === 'duplicate_replay') {
    return {
      dryRun: true,
      scenario,
      eventId,
      eventType: 'checkout.session.completed',
      orderNumber: target.orderNumber,
      wouldMutate: false,
      idempotencyStatus: 'duplicate_ignored',
      verification: {
        signatureCheck: 'simulated_valid',
        amountMatch: true,
        currencyMatch: true,
      },
      currentPaymentStatus,
      nextPaymentStatus: currentPaymentStatus,
      currentFulfillmentStatus,
      nextFulfillmentStatus: currentFulfillmentStatus,
      stockAction: 'None — duplicate event skipped before transaction.',
      referralAction: 'None — already processed.',
      emailsTriggered: [],
      steps: [
        { label: 'HMAC Signature Check', status: 'pass', detail: 'Simulated Stripe-Signature header accepted.' },
        { label: 'Idempotency Claim', status: 'skip', detail: 'Event ID already marked processed in sb_webhook_events; returned HTTP 200 duplicate: true.' },
        { label: 'Order & Stock Mutation', status: 'skip', detail: 'Skipped cleanly to prevent double stock deduction or duplicate receipts.' },
      ],
      samplePayload: {
        id: eventId,
        type: 'checkout.session.completed',
        data: {
          object: {
            metadata: { orderNumber: target.orderNumber },
            currency,
            amount_total: expectedAmountMinor,
            payment_status: 'paid',
          },
        },
      },
    };
  }

  if (scenario === 'amount_mismatch') {
    const tamperedAmount = Math.max(100, expectedAmountMinor - 5000);
    return {
      dryRun: true,
      scenario,
      eventId,
      eventType: 'checkout.session.completed',
      orderNumber: target.orderNumber,
      wouldMutate: false,
      idempotencyStatus: 'claimed_new',
      verification: {
        signatureCheck: 'simulated_valid',
        amountMatch: false,
        currencyMatch: true,
        reason: `Expected ${expectedAmountMinor} minor units (${target.currencyCode}), received ${tamperedAmount}.`,
      },
      currentPaymentStatus,
      nextPaymentStatus: currentPaymentStatus,
      currentFulfillmentStatus,
      nextFulfillmentStatus: currentFulfillmentStatus,
      stockAction: 'None — stock remains held pending manual admin review.',
      referralAction: 'Blocked — pending referral not approved.',
      emailsTriggered: [],
      steps: [
        { label: 'HMAC Signature Check', status: 'pass', detail: 'Simulated Stripe-Signature header accepted.' },
        { label: 'Idempotency Claim', status: 'pass', detail: 'Claimed event as received in sb_webhook_events.' },
        { label: 'Amount & Currency Check', status: 'warn', detail: `Mismatch detected (${tamperedAmount} != ${expectedAmountMinor}). Order flagged for manual review.` },
        { label: 'Webhook Completion', status: 'warn', detail: 'Event marked failed with diagnostic reason; zero funds/stock finalized.' },
      ],
      samplePayload: {
        id: eventId,
        type: 'checkout.session.completed',
        data: {
          object: {
            metadata: { orderNumber: target.orderNumber },
            currency,
            amount_total: tamperedAmount,
            payment_status: 'paid',
          },
        },
      },
    };
  }

  if (scenario === 'payment_failed') {
    return {
      dryRun: true,
      scenario,
      eventId,
      eventType: 'payment_intent.payment_failed',
      orderNumber: target.orderNumber,
      wouldMutate: false,
      idempotencyStatus: 'claimed_new',
      verification: {
        signatureCheck: 'simulated_valid',
        amountMatch: true,
        currencyMatch: true,
      },
      currentPaymentStatus,
      nextPaymentStatus: 'failed',
      currentFulfillmentStatus,
      nextFulfillmentStatus: 'Payment Failed',
      stockAction: 'Retains temporary reservation until expiry window, then releases automatically.',
      referralAction: 'No referral reward settled.',
      emailsTriggered: ['payment_failure'],
      steps: [
        { label: 'HMAC Signature Check', status: 'pass', detail: 'Simulated Stripe-Signature header accepted.' },
        { label: 'Idempotency Claim', status: 'pass', detail: 'Claimed event as received in sb_webhook_events.' },
        { label: 'Order State Transition', status: 'warn', detail: `Payment status -> failed; fulfillment -> Payment Failed at ${city} Hub.` },
        { label: 'Notification Dispatch', status: 'pass', detail: 'Queues branded payment_failure email with retry link.' },
      ],
      samplePayload: {
        id: eventId,
        type: 'payment_intent.payment_failed',
        data: {
          object: {
            metadata: { orderNumber: target.orderNumber },
            currency,
            amount: expectedAmountMinor,
            last_payment_error: { message: 'Your card was declined.' },
          },
        },
      },
    };
  }

  if (scenario === 'charge_refunded') {
    return {
      dryRun: true,
      scenario,
      eventId,
      eventType: 'charge.refunded',
      orderNumber: target.orderNumber,
      wouldMutate: false,
      idempotencyStatus: 'claimed_new',
      verification: {
        signatureCheck: 'simulated_valid',
        amountMatch: true,
        currencyMatch: true,
      },
      currentPaymentStatus,
      nextPaymentStatus: 'refunded',
      currentFulfillmentStatus,
      nextFulfillmentStatus: 'Refunded',
      stockAction: 'Restores deducted quantities to on-hand inventory inside DB transaction.',
      referralAction: 'Voids or reverses associated referral ledger entry.',
      emailsTriggered: ['refund_confirmation'],
      steps: [
        { label: 'HMAC Signature Check', status: 'pass', detail: 'Simulated Stripe-Signature header accepted.' },
        { label: 'Idempotency Claim', status: 'pass', detail: 'Claimed event as received in sb_webhook_events.' },
        { label: 'Refund Ledger Update', status: 'pass', detail: `Sets refundedAmountMinor=${expectedAmountMinor} and paymentStatus=refunded.` },
        { label: 'Inventory Restoration', status: 'pass', detail: 'Writes inventory adjustment record with reason refund_restored.' },
        { label: 'Notification Dispatch', status: 'pass', detail: 'Queues branded refund_confirmation email.' },
      ],
      samplePayload: {
        id: eventId,
        type: 'charge.refunded',
        data: {
          object: {
            metadata: { orderNumber: target.orderNumber },
            currency,
            amount: expectedAmountMinor,
            amount_refunded: expectedAmountMinor,
            refunded: true,
          },
        },
      },
    };
  }

  // payment_succeeded
  return {
    dryRun: true,
    scenario: 'payment_succeeded',
    eventId,
    eventType: 'checkout.session.completed',
    orderNumber: target.orderNumber,
    wouldMutate: false,
    idempotencyStatus: 'claimed_new',
    verification: {
      signatureCheck: 'simulated_valid',
      amountMatch: true,
      currencyMatch: true,
    },
    currentPaymentStatus,
    nextPaymentStatus: 'paid',
    currentFulfillmentStatus,
    nextFulfillmentStatus:
      currentFulfillmentStatus === 'Pending Payment' || currentFulfillmentStatus === 'Payment Failed'
        ? 'Payment Confirmed'
        : currentFulfillmentStatus,
    stockAction:
      target.stockState === 'reserved'
        ? 'Converts reserved stock hold to permanent on-hand deduction.'
        : 'Deducts sold SKUs and checks low-stock threshold alerts.',
    referralAction: 'Approves any pending referral commission linked to this order.',
    emailsTriggered: ['payment_receipt', 'low_stock_alert (if threshold crossed)'],
    steps: [
      { label: 'HMAC Signature Check', status: 'pass', detail: 'Simulated Stripe-Signature header accepted.' },
      { label: 'Idempotency Claim', status: 'pass', detail: 'Claimed event as received in sb_webhook_events.' },
      { label: 'Amount & Currency Check', status: 'pass', detail: `Verified exact match: ${expectedAmountMinor} minor units (${target.currencyCode}).` },
      { label: 'Atomic DB Transaction', status: 'pass', detail: 'Marks paymentStatus=paid, commits stock deduction, and completes webhook event.' },
      { label: 'Notification Dispatch', status: 'pass', detail: 'Queues payment_receipt email (plus low_stock_alert if needed).' },
    ],
    samplePayload: {
      id: eventId,
      type: 'checkout.session.completed',
      data: {
        object: {
          metadata: { orderNumber: target.orderNumber },
          currency,
          amount_total: expectedAmountMinor,
          payment_status: 'paid',
        },
      },
    },
  };
}
