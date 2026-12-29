import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import Stripe from 'stripe';
import { EnvironmentConfigError, validateEnvConfig } from './env';
import {
  StripePaymentAdapter,
  StripeValidationError,
  toStrictMinorUnits,
  verifyPaymentMatchesOrder,
  type StripeClientLike,
} from './payments';
import {
  claimWebhookEvent,
  completeWebhookEvent,
  findOrderByNumber,
  listWebhookEvents,
  resetRepositoryForTesting,
} from './store';
import { loadMigrationsFromDisk } from './db/migrator';

const TEST_WEBHOOK_SECRET = 'whsec_phase4_test_secret_987654';
const TEST_ADMIN_PASSCODE = 'Phase4Admin!2026';

function signStripePayload(rawBody: string, secret = TEST_WEBHOOK_SECRET): string {
  const ts = Math.floor(Date.now() / 1000);
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`${ts}.${rawBody}`, 'utf8')
    .digest('hex');
  return `t=${ts},v1=${sig}`;
}

function resetPhase4Env() {
  delete process.env.DATABASE_URL;
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_WEBHOOK_SECRET;
  delete process.env.ADMIN_REQUIRE_2FA;
  process.env.STORAGE_ADAPTER = 'memory';
  process.env.APP_MODE = 'development';
  process.env.NODE_ENV = 'test';
  process.env.PAYMENT_PROVIDER = 'stripe';
  process.env.STRIPE_SECRET_KEY = 'sk_test_phase4_dummy';
  process.env.STRIPE_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;
  process.env.EMAIL_PROVIDER = 'console';
  process.env.APP_URL = 'http://127.0.0.1';
  process.env.ADMIN_PASSCODE = TEST_ADMIN_PASSCODE;
}

function createMockStripeSdk() {
  const realStripe = new Stripe('sk_test_phase4_dummy');
  const checkoutCalls: Array<{ params: Record<string, unknown>; options?: Record<string, unknown> }> = [];
  const refundCalls: Array<{ params: Record<string, unknown>; options?: Record<string, unknown> }> = [];
  let remoteSessionState: {
    id: string;
    status: string;
    payment_status: string;
    amount_total: number;
    currency: string;
    payment_intent: {
      id: string;
      status: string;
      amount_received: number;
      currency: string;
      latest_charge: { amount_refunded: number; disputed: boolean };
    };
  } | null = null;
  let refundSeq = 0;

  const client: StripeClientLike = {
    checkout: {
      sessions: {
        create: (async (params: unknown, options?: unknown) => {
          checkoutCalls.push({
            params: params as Record<string, unknown>,
            options: options as Record<string, unknown> | undefined,
          });
          const p = params as { client_reference_id?: string };
          return {
            id: `cs_test_${p.client_reference_id || 'order'}`,
            url: `https://checkout.stripe.test/c/pay/cs_test_${p.client_reference_id || 'order'}`,
          };
        }) as unknown as Stripe['checkout']['sessions']['create'],
        retrieve: (async () => {
          if (!remoteSessionState) {
            throw new Error('No mock remote session configured');
          }
          return remoteSessionState;
        }) as unknown as Stripe['checkout']['sessions']['retrieve'],
      },
    },
    paymentIntents: {
      retrieve: (async () => {
        if (!remoteSessionState) throw new Error('No mock remote PI configured');
        return remoteSessionState.payment_intent;
      }) as unknown as Stripe['paymentIntents']['retrieve'],
    },
    refunds: {
      create: (async (params: unknown, options?: unknown) => {
        refundSeq += 1;
        refundCalls.push({
          params: params as Record<string, unknown>,
          options: options as Record<string, unknown> | undefined,
        });
        const p = params as { amount?: number };
        return {
          id: `re_test_${refundSeq}`,
          status: 'succeeded',
          amount: p.amount ?? 0,
        };
      }) as unknown as Stripe['refunds']['create'],
    },
    webhooks: {
      constructEvent: realStripe.webhooks.constructEvent.bind(realStripe.webhooks),
    },
  };

  return {
    client,
    checkoutCalls,
    refundCalls,
    setRemoteSession(state: typeof remoteSessionState) {
      remoteSessionState = state;
    },
  };
}

async function withStripeServer(
  fn: (baseUrl: string, mock: ReturnType<typeof createMockStripeSdk>) => Promise<void>
) {
  resetPhase4Env();
  resetRepositoryForTesting();
  const mock = createMockStripeSdk();
  const adapter = new StripePaymentAdapter('sk_test_phase4_dummy', TEST_WEBHOOK_SECRET, mock.client);
  const { createApiApp } = await import('./app');
  const app = createApiApp({ paymentAdapter: adapter });
  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    await fn(`http://127.0.0.1:${addr.port}`, mock);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('Phase 4 migration 004_phase4_stripe_payments.sql loads cleanly from disk', () => {
  const migrations = loadMigrationsFromDisk();
  const m4 = migrations.find((m) => m.version === '004' || m.name.includes('phase4_stripe_payments'));
  assert.ok(m4 && m4.sql.includes('ADD COLUMN IF NOT EXISTS status'));
  assert.ok(m4.sql.includes('ADD COLUMN IF NOT EXISTS attempts'));
});

test('Production Stripe validation rejects test keys, invalid prefixes, and malformed webhook secrets', () => {
  assert.throws(
    () =>
      validateEnvConfig({
        APP_MODE: 'production',
        DATABASE_URL: 'postgresql://u:p@db.example.com:5432/prod',
        PAYMENT_PROVIDER: 'stripe',
        STRIPE_SECRET_KEY: 'sk_test_12345',
        STRIPE_WEBHOOK_SECRET: 'whsec_live_123',
        EMAIL_PROVIDER: 'resend',
        RESEND_API_KEY: 're_123',
      } as NodeJS.ProcessEnv),
    EnvironmentConfigError
  );

  assert.throws(
    () =>
      validateEnvConfig({
        APP_MODE: 'production',
        DATABASE_URL: 'postgresql://u:p@db.example.com:5432/prod',
        PAYMENT_PROVIDER: 'stripe',
        STRIPE_SECRET_KEY: 'sk_live_12345',
        STRIPE_WEBHOOK_SECRET: 'not_a_whsec',
        EMAIL_PROVIDER: 'resend',
        RESEND_API_KEY: 're_123',
      } as NodeJS.ProcessEnv),
    EnvironmentConfigError
  );
});

test('toStrictMinorUnits never inflates amounts below Stripe minimums', () => {
  assert.equal(toStrictMinorUnits(19.99, 'USD'), 1999);
  assert.equal(toStrictMinorUnits(1200, 'JPY'), 1200);
  assert.throws(() => toStrictMinorUnits(0.25, 'USD'), StripeValidationError);
  assert.throws(() => toStrictMinorUnits(0.1, 'GBP'), StripeValidationError);
  assert.throws(() => toStrictMinorUnits(20, 'KES'), StripeValidationError);
  assert.throws(() => toStrictMinorUnits(0, 'USD'), StripeValidationError);
  assert.throws(() => toStrictMinorUnits(-5, 'USD'), StripeValidationError);

  assert.equal(
    verifyPaymentMatchesOrder(
      { orderNumber: 'SB-1', currencyCode: 'USD', amountTotalMinor: 999 },
      { orderNumber: 'SB-1', currencyCode: 'USD', grandTotalDisplay: 10, amountMinorExpected: 1000 }
    ).ok,
    false
  );
  assert.equal(
    verifyPaymentMatchesOrder(
      { orderNumber: 'SB-1', currencyCode: 'GBP', amountTotalMinor: 1000 },
      { orderNumber: 'SB-1', currencyCode: 'USD', grandTotalDisplay: 10, amountMinorExpected: 1000 }
    ).ok,
    false
  );
});

test('Checkout sends idempotency key, handles async settlement, rejects amount mismatch, and deduplicates replays', async () => {
  await withStripeServer(async (baseUrl, mock) => {
    const coRes = await fetch(`${baseUrl}/api/orders/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Stripe Phase4',
        customerEmail: 'phase4-buyer@example.com',
        shippingAddress: '10 Market St, San Francisco CA',
        quoteInput: {
          currency: 'USD',
          standaloneItems: [{ sku: 'SB-MON-001', qty: 1 }],
          buildGroups: [],
        },
      }),
    });
    assert.equal(coRes.status, 201);
    const coJson = (await coRes.json()) as {
      order: { orderNumber: string; amountMinorExpected: number; currencyCode: string };
      trackingToken: string;
    };
    const { orderNumber, amountMinorExpected } = coJson.order;
    assert.ok(amountMinorExpected >= 50);

    // Idempotency key was forwarded to Stripe SDK checkout.sessions.create
    assert.equal(mock.checkoutCalls.length, 1);
    assert.ok(
      typeof mock.checkoutCalls[0].options?.idempotencyKey === 'string' &&
        (mock.checkoutCalls[0].options.idempotencyKey as string).includes(orderNumber)
    );

    const postWebhook = async (payloadObj: Record<string, unknown>) => {
      const raw = JSON.stringify(payloadObj);
      return fetch(`${baseUrl}/api/payments/webhook/stripe`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Stripe-Signature': signStripePayload(raw),
        },
        body: raw,
      });
    };

    // 1. Delayed / async checkout completed (unpaid) must NOT mark order paid
    const asyncPendingRes = await postWebhook({
      id: 'evt_p4_async_pending',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: `cs_test_${orderNumber}`,
          client_reference_id: orderNumber,
          payment_intent: 'pi_p4_100',
          payment_status: 'unpaid',
          currency: 'usd',
          amount_total: amountMinorExpected,
          metadata: { orderNumber },
        },
      },
    });
    assert.equal(asyncPendingRes.status, 200);
    const pendingOrder = await findOrderByNumber(orderNumber);
    assert.equal(pendingOrder?.paymentStatus, 'pending_payment');
    assert.equal(pendingOrder?.status, 'Pending Payment');

    // 2. Amount mismatch MUST be rejected (422) and NEVER mark order paid
    const mismatchRes = await postWebhook({
      id: 'evt_p4_mismatch',
      type: 'checkout.session.async_payment_succeeded',
      data: {
        object: {
          id: `cs_test_${orderNumber}`,
          client_reference_id: orderNumber,
          payment_intent: 'pi_p4_100',
          payment_status: 'paid',
          currency: 'usd',
          amount_total: amountMinorExpected - 100, // underpaid by $1.00
          metadata: { orderNumber },
        },
      },
    });
    assert.equal(mismatchRes.status, 422);
    const heldOrder = await findOrderByNumber(orderNumber);
    assert.equal(heldOrder?.paymentStatus, 'pending_payment');
    assert.ok(heldOrder?.paymentMismatchNote?.includes('Amount mismatch'));

    // 3. Correct settled async payment confirms the order
    const settledPayload = {
      id: 'evt_p4_settled_ok',
      type: 'checkout.session.async_payment_succeeded',
      data: {
        object: {
          id: `cs_test_${orderNumber}`,
          client_reference_id: orderNumber,
          payment_intent: 'pi_p4_100',
          payment_status: 'paid',
          currency: 'usd',
          amount_total: amountMinorExpected,
          metadata: { orderNumber },
        },
      },
    };
    const settledRes = await postWebhook(settledPayload);
    assert.equal(settledRes.status, 200);
    const paidOrder = await findOrderByNumber(orderNumber);
    assert.equal(paidOrder?.paymentStatus, 'paid');
    assert.equal(paidOrder?.status, 'Confirmed');
    assert.equal(paidOrder?.paidAmountMinor, amountMinorExpected);
    assert.equal(paidOrder?.paymentMismatchNote, undefined);

    // 4. Duplicate delivery is ignored without duplicating tracking events
    const countBefore = paidOrder?.trackingEvents.length ?? 0;
    const dupRes = await postWebhook(settledPayload);
    assert.equal(dupRes.status, 200);
    const dupJson = (await dupRes.json()) as { duplicate: boolean };
    assert.equal(dupJson.duplicate, true);
    const afterDup = await findOrderByNumber(orderNumber);
    assert.equal(afterDup?.trackingEvents.length, countBefore);

    // 5. Failed webhook event can be reclaimed and completed on retry
    const c1 = await claimWebhookEvent({
      eventId: 'evt_p4_retry_recovery',
      provider: 'stripe',
      eventType: 'charge.refunded',
      orderNumber,
      processedAt: new Date().toISOString(),
    });
    assert.equal(c1.claimed, true);
    await completeWebhookEvent('evt_p4_retry_recovery', 'failed', { errorMessage: 'Transient DB reset' });
    const c2 = await claimWebhookEvent({
      eventId: 'evt_p4_retry_recovery',
      provider: 'stripe',
      eventType: 'charge.refunded',
      orderNumber,
      processedAt: new Date().toISOString(),
    });
    assert.equal(c2.claimed, true);
    assert.equal(c2.attempts, 2);
    await completeWebhookEvent('evt_p4_retry_recovery', 'processed', { orderNumber });
    const events = await listWebhookEvents({ page: 1, pageSize: 20 });
    const recovered = events.items.find((e) => e.eventId === 'evt_p4_retry_recovery');
    assert.equal(recovered?.status, 'processed');
  });
});

test('Partial/full refunds, disputes, and payment reconciliation work end-to-end with idempotency', async () => {
  await withStripeServer(async (baseUrl, mock) => {
    const adminLogin = await fetch(`${baseUrl}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: TEST_ADMIN_PASSCODE }),
    });
    assert.equal(adminLogin.status, 200);
    const { token: adminToken } = (await adminLogin.json()) as { token: string };

    // Checkout order
    const coRes = await fetch(`${baseUrl}/api/orders/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Refund Buyer',
        customerEmail: 'refund-buyer@example.com',
        shippingAddress: '20 Broadway, New York NY',
        quoteInput: {
          currency: 'USD',
          standaloneItems: [{ sku: 'SB-MON-001', qty: 1 }],
          buildGroups: [],
        },
      }),
    });
    const coJson = (await coRes.json()) as {
      order: { orderNumber: string; amountMinorExpected: number; grandTotalDisplay: number };
    };
    const { orderNumber, amountMinorExpected } = coJson.order;

    const postWebhook = async (payloadObj: Record<string, unknown>) => {
      const raw = JSON.stringify(payloadObj);
      return fetch(`${baseUrl}/api/payments/webhook/stripe`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Stripe-Signature': signStripePayload(raw),
        },
        body: raw,
      });
    };

    // Settle order via webhook
    assert.equal(
      (
        await postWebhook({
          id: 'evt_ref_settled',
          type: 'checkout.session.completed',
          data: {
            object: {
              id: `cs_test_${orderNumber}`,
              client_reference_id: orderNumber,
              payment_intent: 'pi_ref_200',
              payment_status: 'paid',
              currency: 'usd',
              amount_total: amountMinorExpected,
              metadata: { orderNumber },
            },
          },
        })
      ).status,
      200
    );

    // Partial refund ($50.00)
    const partialRes = await fetch(`${baseUrl}/api/admin/orders/${encodeURIComponent(orderNumber)}/refund`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ amountDisplay: 50, reason: 'requested_by_customer' }),
    });
    assert.equal(partialRes.status, 200);
    const partialJson = (await partialRes.json()) as {
      order: { paymentStatus: string; refundedAmountMinor: number; refundedAmountDisplay: number };
      refund: { refundId: string; isFullRefund: boolean };
    };
    assert.equal(partialJson.order.paymentStatus, 'partially_refunded');
    assert.equal(partialJson.order.refundedAmountMinor, 5000);
    assert.equal(partialJson.refund.isFullRefund, false);
    assert.ok(mock.refundCalls[0].options?.idempotencyKey);

    // Over-refund rejected
    const overRes = await fetch(`${baseUrl}/api/admin/orders/${encodeURIComponent(orderNumber)}/refund`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ amountMinor: amountMinorExpected, reason: 'requested_by_customer' }),
    });
    assert.equal(overRes.status, 400);

    // Remaining balance full refund
    const fullRes = await fetch(`${baseUrl}/api/admin/orders/${encodeURIComponent(orderNumber)}/refund`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ reason: 'requested_by_customer' }),
    });
    assert.equal(fullRes.status, 200);
    const fullJson = (await fullRes.json()) as { order: { paymentStatus: string; refundedAmountMinor: number } };
    assert.equal(fullJson.order.paymentStatus, 'refunded');
    assert.equal(fullJson.order.refundedAmountMinor, amountMinorExpected);

    // Dispute webhook flags order as disputed, then won restores refunded status (since fully refunded)
    assert.equal(
      (
        await postWebhook({
          id: 'evt_dispute_open',
          type: 'charge.dispute.created',
          data: {
            object: {
              id: 'dp_test_1',
              status: 'needs_response',
              reason: 'fraudulent',
              payment_intent: 'pi_ref_200',
              metadata: { orderNumber },
            },
          },
        })
      ).status,
      200
    );
    const disputed = await findOrderByNumber(orderNumber);
    assert.equal(disputed?.paymentStatus, 'disputed');
    assert.equal(disputed?.disputeId, 'dp_test_1');

    assert.equal(
      (
        await postWebhook({
          id: 'evt_dispute_won',
          type: 'charge.dispute.closed',
          data: {
            object: {
              id: 'dp_test_1',
              status: 'won',
              payment_intent: 'pi_ref_200',
              metadata: { orderNumber },
            },
          },
        })
      ).status,
      200
    );
    const resolved = await findOrderByNumber(orderNumber);
    assert.equal(resolved?.paymentStatus, 'refunded');

    // Reconciliation detects in_sync when Stripe matches
    mock.setRemoteSession({
      id: `cs_test_${orderNumber}`,
      status: 'complete',
      payment_status: 'paid',
      amount_total: amountMinorExpected,
      currency: 'usd',
      payment_intent: {
        id: 'pi_ref_200',
        status: 'succeeded',
        amount_received: amountMinorExpected,
        currency: 'usd',
        latest_charge: { amount_refunded: amountMinorExpected, disputed: false },
      },
    });
    const recRes = await fetch(`${baseUrl}/api/admin/payments/reconcile`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(recRes.status, 200);
    const recJson = (await recRes.json()) as {
      summary: { inSync: number; mismatches: number };
      results: Array<{ orderNumber: string; state: string }>;
    };
    const row = recJson.results.find((r) => r.orderNumber === orderNumber);
    assert.equal(row?.state, 'in_sync');
  });
});
