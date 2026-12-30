import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import Stripe from 'stripe';
import type { EmailAdapter, EmailMessage } from './adapters/email';
import { EMAIL_TEMPLATE_KEYS, renderTransactionalEmail } from './emailTemplates';
import { loadMigrationsFromDisk } from './db/migrator';
import { createDefaultShippingRules, quoteShippingForCart } from './shipping';
import type { StripeClientLike } from './payments';
import {
  findOrderByNumber,
  getDb,
  getInventoryItem,
  listInventoryAdjustments,
  releaseExpiredStockReservations,
  resetRepositoryForTesting,
  saveDb,
  setProductStockFromAdmin,
} from './store';

const TEST_ADMIN_PASSCODE = 'Phase5Admin!2026';
const TEST_WEBHOOK_SECRET = 'whsec_phase5_test_secret_123456';

function signStripePayload(rawBody: string, secret = TEST_WEBHOOK_SECRET): string {
  const ts = Math.floor(Date.now() / 1000);
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`${ts}.${rawBody}`, 'utf8')
    .digest('hex');
  return `t=${ts},v1=${sig}`;
}

function resetPhase5Env(paymentProvider: 'manual_demo' | 'stripe' = 'manual_demo') {
  delete process.env.DATABASE_URL;
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_WEBHOOK_SECRET;
  delete process.env.ADMIN_REQUIRE_2FA;
  process.env.STORAGE_ADAPTER = 'memory';
  process.env.APP_MODE = paymentProvider === 'stripe' ? 'development' : 'demo';
  process.env.NODE_ENV = 'test';
  process.env.PAYMENT_PROVIDER = paymentProvider;
  if (paymentProvider === 'stripe') {
    process.env.STRIPE_SECRET_KEY = 'sk_test_phase5_dummy';
    process.env.STRIPE_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;
  }
  process.env.EMAIL_PROVIDER = 'console';
  process.env.APP_URL = 'http://127.0.0.1';
  process.env.ADMIN_PASSCODE = TEST_ADMIN_PASSCODE;
}

function createCapturingEmailAdapter() {
  const sent: EmailMessage[] = [];
  const adapter: EmailAdapter = {
    providerId: 'console',
    async send(message) {
      sent.push(message);
      return { delivered: true, messageId: `sim-${sent.length}` };
    },
  };
  return { adapter, sent };
}

function createMockStripeSdk() {
  const realStripe = new Stripe('sk_test_phase5_dummy');
  let refundSeq = 0;
  const client: StripeClientLike = {
    checkout: {
      sessions: {
        create: (async (params: unknown) => {
          const p = params as { client_reference_id?: string };
          return {
            id: `cs_test_${p.client_reference_id || 'order'}`,
            url: `https://checkout.stripe.test/c/pay/cs_test_${p.client_reference_id || 'order'}`,
          };
        }) as unknown as Stripe['checkout']['sessions']['create'],
        retrieve: (async () => ({})) as unknown as Stripe['checkout']['sessions']['retrieve'],
      },
    },
    paymentIntents: {
      retrieve: (async () => ({})) as unknown as Stripe['paymentIntents']['retrieve'],
    },
    refunds: {
      create: (async (params: unknown) => {
        refundSeq += 1;
        const p = params as { amount?: number };
        return {
          id: `re_phase5_${refundSeq}`,
          status: 'succeeded',
          amount: p.amount ?? 0,
        };
      }) as unknown as Stripe['refunds']['create'],
    },
    webhooks: {
      constructEvent: realStripe.webhooks.constructEvent.bind(realStripe.webhooks),
    },
  };
  return { client };
}

async function startServer(options?: {
  paymentProvider?: 'manual_demo' | 'stripe';
  stripeClient?: StripeClientLike;
  emailAdapter?: EmailAdapter;
}) {
  resetPhase5Env(options?.paymentProvider ?? 'manual_demo');
  resetRepositoryForTesting();
  const { createApiApp } = await import('./app');
  const { StripePaymentAdapter } = await import('./payments');

  const paymentAdapter =
    options?.paymentProvider === 'stripe'
      ? new StripePaymentAdapter('sk_test_phase5_dummy', TEST_WEBHOOK_SECRET, options.stripeClient)
      : undefined;

  const app = createApiApp({
    paymentAdapter,
    emailAdapter: options?.emailAdapter,
  });
  const server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const addr = server.address();
  assert(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return {
    baseUrl,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

async function loginAdmin(baseUrl: string): Promise<string> {
  const res = await fetch(`${baseUrl}/api/admin/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode: TEST_ADMIN_PASSCODE }),
  });
  assert.equal(res.status, 200);
  const body = (await res.json()) as { token: string };
  assert(body.token);
  return body.token;
}

test('migration 005_phase5_inventory_shipping_orders.sql loads cleanly from disk', () => {
  const migrations = loadMigrationsFromDisk();
  assert(migrations.some((m) => m.name === '005_phase5_inventory_shipping_orders.sql'));
});

test('concurrent checkouts for stockQty = 1 allow EXACTLY 1 order and reject 4 with 409 (zero overselling)', async () => {
  const { adapter, sent } = createCapturingEmailAdapter();
  const srv = await startServer({ emailAdapter: adapter });
  try {
    const db = getDb();
    const targetProduct = db.products.find((p) => p.isActive)!;
    assert(targetProduct);

    await setProductStockFromAdmin({
      sku: targetProduct.sku,
      onHandQty: 1,
      lowStockThreshold: 2,
      actor: 'test-setup',
      note: 'Set stockQty = 1 for concurrency race test',
    });

    const responses = await Promise.all(
      Array.from({ length: 5 }, (_, idx) =>
        fetch(`${srv.baseUrl}/api/orders/checkout`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerName: `Buyer ${idx + 1}`,
            customerEmail: `race${idx + 1}@example.com`,
            shippingAddress: '100 Test Way, Austin, TX',
            shippingCountry: 'US',
            quoteInput: {
              currency: 'USD',
              standaloneItems: [{ sku: targetProduct.sku, qty: 1 }],
              buildGroups: [],
              shippingCountry: 'US',
            },
          }),
        }).then(async (res) => ({ status: res.status, body: (await res.json()) as Record<string, unknown> }))
      )
    );

    const succeeded = responses.filter((r) => r.status === 201);
    const rejected = responses.filter((r) => r.status === 409);
    assert.equal(succeeded.length, 1, `Expected exactly 1 winning checkout, got ${succeeded.length}`);
    assert.equal(rejected.length, 4, `Expected exactly 4 rejected checkouts, got ${rejected.length}`);
    for (const fail of rejected) {
      assert.equal(fail.body.code, 'INSUFFICIENT_STOCK');
    }

    const inv = await getInventoryItem(targetProduct.sku);
    assert(inv);
    assert.equal(inv.onHandQty, 1);
    assert.equal(inv.reservedQty, 1);
    assert.equal(inv.onHandQty - inv.reservedQty, 0);

    // Order confirmation email dispatched only for the single winning order
    assert.equal(sent.filter((m) => m.to.startsWith('race')).length, 1);
  } finally {
    await srv.close();
  }
});

test('combined standalone + bundle component SKU aggregation blocks overselling across lines', async () => {
  const srv = await startServer();
  try {
    const db = getDb();
    const build = db.builds.find((b) => b.isActive && b.slots.length > 0)!;
    const slot = build.slots[0];
    const sku = slot.defaultSku;

    await setProductStockFromAdmin({
      sku,
      onHandQty: 1,
      lowStockThreshold: 2,
      actor: 'test-setup',
    });

    // Request 1 inside the build bundle + 1 standalone of the exact same SKU (total = 2 > 1)
    const res = await fetch(`${srv.baseUrl}/api/orders/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Bundle Aggregator',
        customerEmail: 'agg@example.com',
        shippingAddress: '200 Test Ave, Austin, TX',
        shippingCountry: 'US',
        quoteInput: {
          currency: 'USD',
          standaloneItems: [{ sku, qty: 1 }],
          buildGroups: [
            {
              buildSlug: build.slug,
              items: [{ slotId: slot.id, sku, qty: 1 }],
              extraItems: [],
            },
          ],
          shippingCountry: 'US',
        },
      }),
    });
    assert.equal(res.status, 409);
    const data = (await res.json()) as { code: string; items: Array<{ sku: string; requestedQty: number; availableQty: number }> };
    assert.equal(data.code, 'INSUFFICIENT_STOCK');
    assert.equal(data.items[0].sku, sku);
    assert.equal(data.items[0].requestedQty, 2);
    assert.equal(data.items[0].availableQty, 1);
  } finally {
    await srv.close();
  }
});

test('expired reservations release automatically and restore availability', async () => {
  const srv = await startServer();
  try {
    const db = getDb();
    const prod = db.products.find((p) => p.isActive)!;
    await setProductStockFromAdmin({ sku: prod.sku, onHandQty: 1, actor: 'test-setup' });

    const checkoutRes = await fetch(`${srv.baseUrl}/api/orders/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Expiry Tester',
        customerEmail: 'expiry@example.com',
        shippingAddress: '10 Hold Ln, Austin, TX',
        shippingCountry: 'US',
        quoteInput: {
          currency: 'USD',
          standaloneItems: [{ sku: prod.sku, qty: 1 }],
          buildGroups: [],
          shippingCountry: 'US',
        },
      }),
    });
    assert.equal(checkoutRes.status, 201);

    const beforeExpiry = await getInventoryItem(prod.sku);
    assert.equal(beforeExpiry?.reservedQty, 1);

    // Advance clock past default 30-minute reservation TTL
    const futureIso = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    const released = await releaseExpiredStockReservations(futureIso);
    assert.equal(released, 1);

    const afterExpiry = await getInventoryItem(prod.sku);
    assert.equal(afterExpiry?.reservedQty, 0);
    assert.equal(afterExpiry?.onHandQty, 1);
  } finally {
    await srv.close();
  }
});

test('confirmed Stripe payment deducts stock permanently, triggers low-stock alert, and full refund restores stock', async () => {
  const { client } = createMockStripeSdk();
  const { adapter, sent } = createCapturingEmailAdapter();
  const srv = await startServer({
    paymentProvider: 'stripe',
    stripeClient: client,
    emailAdapter: adapter,
  });
  try {
    const adminToken = await loginAdmin(srv.baseUrl);
    const db = getDb();
    const prod = db.products.find((p) => p.isActive && p.priceUsd >= 100)!;
    await setProductStockFromAdmin({
      sku: prod.sku,
      onHandQty: 2,
      lowStockThreshold: 2,
      actor: 'test-setup',
    });

    const checkoutRes = await fetch(`${srv.baseUrl}/api/orders/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Stripe Buyer',
        customerEmail: 'stripebuyer@example.com',
        shippingAddress: '500 Payment Blvd, Austin, TX',
        shippingCountry: 'US',
        quoteInput: {
          currency: 'USD',
          standaloneItems: [{ sku: prod.sku, qty: 1 }],
          buildGroups: [],
          shippingCountry: 'US',
        },
      }),
    });
    assert.equal(checkoutRes.status, 201);
    const checkoutData = (await checkoutRes.json()) as {
      order: { orderNumber: string; grandTotalDisplay: number; paymentSessionId: string };
    };
    const orderNum = checkoutData.order.orderNumber;
    const expectedMinor = Math.round(checkoutData.order.grandTotalDisplay * 100);

    // Deliver signed checkout.session.completed webhook (paid)
    const webhookPayload = JSON.stringify({
      id: `evt_phase5_paid_${Date.now()}`,
      type: 'checkout.session.completed',
      data: {
        object: {
          id: checkoutData.order.paymentSessionId,
          client_reference_id: orderNum,
          payment_status: 'paid',
          status: 'complete',
          amount_total: expectedMinor,
          currency: 'usd',
          payment_intent: 'pi_phase5_1',
          metadata: { orderNumber: orderNum },
        },
      },
    });
    const whRes = await fetch(`${srv.baseUrl}/api/payments/webhook/stripe`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'stripe-signature': signStripePayload(webhookPayload),
      },
      body: webhookPayload,
    });
    assert.equal(whRes.status, 200);

    const paidOrder = await findOrderByNumber(orderNum);
    assert.equal(paidOrder?.paymentStatus, 'paid');
    assert.equal(paidOrder?.fulfillmentStatus, 'Payment Confirmed');
    assert.equal(paidOrder?.status, 'Confirmed');
    assert.equal(paidOrder?.stockState, 'deducted');

    const afterPaidInv = await getInventoryItem(prod.sku);
    assert.equal(afterPaidInv?.onHandQty, 1);
    assert.equal(afterPaidInv?.reservedQty, 0);

    // Payment receipt + low-stock alert email sent
    assert(sent.some((m) => m.subject.toLowerCase().includes('receipt')));
    assert(sent.some((m) => m.subject.toLowerCase().includes('low-stock')));

    // Full refund restores stock automatically
    const refundRes = await fetch(`${srv.baseUrl}/api/admin/orders/${encodeURIComponent(orderNum)}/refund`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ reason: 'requested_by_customer', restock: true }),
    });
    assert.equal(refundRes.status, 200);

    const afterRefundInv = await getInventoryItem(prod.sku);
    assert.equal(afterRefundInv?.onHandQty, 2);

    const adjustments = await listInventoryAdjustments({ sku: prod.sku, pageSize: 20 });
    assert(adjustments.items.some((a) => a.reason === 'checkout_reserved'));
    assert(adjustments.items.some((a) => a.reason === 'payment_confirmed'));
    assert(adjustments.items.some((a) => a.reason === 'refund_restored'));
  } finally {
    await srv.close();
  }
});

test('configurable shipping rules enforce zones, free threshold, pickup-only, surcharges, and restricted countries', () => {
  const rules = createDefaultShippingRules('Austin');
  rules.restrictedCountries = ['KP'];
  rules.productRules = [
    { sku: 'SKU-HEAVY', extraFeeUsd: 25, freeShippingEligible: false },
    { sku: 'SKU-PICKUP', pickupOnly: true },
  ];
  const usd = {
    code: 'USD' as const,
    symbol: '$',
    label: 'US Dollar',
    exchangeRateFromUsd: 1,
    regionHints: [],
    isActive: true,
  };

  // Restricted country rejected
  const restricted = quoteShippingForCart(rules, usd, {
    countryCode: 'KP',
    subtotalAfterDiscountsDisplay: 500,
    items: [{ sku: 'SKU-STD', qty: 1 }],
  });
  assert.equal(restricted.allowed, false);
  assert(restricted.restrictionReason);

  // US free shipping threshold met
  const usFree = quoteShippingForCart(rules, usd, {
    countryCode: 'US',
    subtotalAfterDiscountsDisplay: 3000,
    items: [{ sku: 'SKU-STD', qty: 1 }],
  });
  assert.equal(usFree.selectedMethod?.costDisplay, 0);

  // Heavy product surcharge adds fee even when subtotal exceeds threshold
  const heavy = quoteShippingForCart(rules, usd, {
    countryCode: 'US',
    shippingMethodId: 'us_domestic',
    subtotalAfterDiscountsDisplay: 3000,
    items: [{ sku: 'SKU-HEAVY', qty: 1 }],
  });
  assert(heavy.selectedMethod && heavy.selectedMethod.costDisplay >= 25);

  // Pickup-only item forces pickup options
  const pickupOnly = quoteShippingForCart(rules, usd, {
    countryCode: 'US',
    subtotalAfterDiscountsDisplay: 500,
    items: [{ sku: 'SKU-PICKUP', qty: 1 }],
  });
  assert.equal(pickupOnly.allowed, true);
  assert.equal(pickupOnly.selectedMethod?.isLocalPickup, true);
  assert.equal(pickupOnly.selectedMethod?.costDisplay, 0);
});

test('order lifecycle separation, dispatch carrier/tracking email, internal notes, and CSV formula neutralization', async () => {
  const { adapter, sent } = createCapturingEmailAdapter();
  const srv = await startServer({ emailAdapter: adapter });
  try {
    const adminToken = await loginAdmin(srv.baseUrl);
    const db = getDb();
    const prod = db.products.find((p) => p.isActive)!;
    await setProductStockFromAdmin({ sku: prod.sku, onHandQty: 5, actor: 'test-setup' });

    // Create order with formula-like customer name to verify CSV injection neutralization
    const checkoutRes = await fetch(`${srv.baseUrl}/api/orders/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: '=CMD("calc")',
        customerEmail: 'lifecycle@example.com',
        shippingAddress: '1 Lifecycle Dr, Austin, TX',
        shippingCountry: 'US',
        quoteInput: {
          currency: 'USD',
          standaloneItems: [{ sku: prod.sku, qty: 1 }],
          buildGroups: [],
          shippingCountry: 'US',
        },
      }),
    });
    assert.equal(checkoutRes.status, 201);
    const { order } = (await checkoutRes.json()) as { order: { orderNumber: string } };

    // Update fulfillment status to Shipped with carrier/tracking without altering paymentStatus
    const shipRes = await fetch(`${srv.baseUrl}/api/admin/orders/${encodeURIComponent(order.orderNumber)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        fulfillmentStatus: 'Shipped',
        carrierName: 'DHL Express',
        trackingNumber: 'DHL-998877',
        notifyCustomer: true,
        location: 'Austin Hub',
        note: 'Left warehouse',
      }),
    });
    assert.equal(shipRes.status, 200);
    const shippedData = (await shipRes.json()) as {
      order: { fulfillmentStatus: string; paymentStatus: string; carrierName: string; trackingNumber: string };
    };
    assert.equal(shippedData.order.fulfillmentStatus, 'Shipped');
    assert.equal(shippedData.order.paymentStatus, 'manual_demo');
    assert.equal(shippedData.order.carrierName, 'DHL Express');
    assert.equal(shippedData.order.trackingNumber, 'DHL-998877');
    assert(sent.some((m) => m.text.includes('DHL-998877')));

    // Add internal note
    const noteRes = await fetch(`${srv.baseUrl}/api/admin/orders/${encodeURIComponent(order.orderNumber)}/notes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ text: 'Verified packaging photo before pickup.' }),
    });
    assert.equal(noteRes.status, 201);

    // Export CSV and confirm formula neutralization
    const csvRes = await fetch(`${srv.baseUrl}/api/admin/orders/export.csv`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(csvRes.status, 200);
    const csvText = await csvRes.text();
    assert(csvText.includes("'=CMD"), 'Expected formula prefix to be neutralized in CSV export');
    assert(csvText.includes('DHL-998877'));

    // Also test saving shipping rules via API
    const rulesRes = await fetch(`${srv.baseUrl}/api/admin/shipping-rules`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        ...createDefaultShippingRules('Austin'),
        reservationTtlMinutes: 45,
      }),
    });
    assert.equal(rulesRes.status, 200);
    saveDb(getDb());
  } finally {
    await srv.close();
  }
});

test('all 11 merchant-branded email templates render safely with HTML escaping', () => {
  assert.equal(EMAIL_TEMPLATE_KEYS.length, 11);
  const branding = {
    storeProfile: {
      storeName: 'Space Builds <Test>',
      supportEmail: 'support@spacebuilds.test',
      city: 'Austin',
      physicalAddress: '100 Main St, Austin, TX',
    },
    primaryHex: '#0369A1',
  };
  const sampleOrder = {
    orderNumber: 'SB-2026-9999',
    customerName: '<script>alert(1)</script>',
    customerEmail: 'buyer@example.com',
    shippingAddress: '100 Main St, Austin, TX',
    currencyCode: 'USD' as const,
    subtotalDisplay: 1000,
    storefrontSaleSavingsDisplay: 0,
    buildTierDiscountDisplay: 0,
    promoDiscountDisplay: 0,
    shippingCostDisplay: 25,
    grandTotalDisplay: 1025,
    status: 'Confirmed' as const,
    fulfillmentStatus: 'Payment Confirmed' as const,
    paymentStatus: 'paid' as const,
    shippingMethodName: 'Domestic Standard',
    carrierName: 'UPS',
    trackingNumber: '1Z999AA101',
    estimatedDeliveryWindow: '3-5 business days',
    itemsSummary: [{ sku: 'SB-1', name: '<b>Monitor</b>', qty: 1, unitDisplay: 1000 }],
    trackingEvents: [],
    createdAt: new Date().toISOString(),
  };

  const payloads = {
    welcome: { fullName: '<img src=x onerror=alert(1)>', accountUrl: 'https://spacebuilds.test/account' },
    email_verification: { fullName: 'Buyer', verificationCode: 'VERIFY-123', verifyUrl: 'https://spacebuilds.test/verify' },
    password_reset: { resetCode: '654321', expiresMinutes: 15 },
    order_confirmation: { order: sampleOrder, trackingUrl: 'https://spacebuilds.test/track/SB-2026-9999?token=abc' },
    payment_receipt: { order: sampleOrder, trackingUrl: 'https://spacebuilds.test/track/SB-2026-9999', paymentRef: 'pi_123' },
    payment_failure: { order: sampleOrder, reason: 'Card <b>declined</b>', retryUrl: 'https://spacebuilds.test/track/SB-2026-9999' },
    order_dispatched: { order: sampleOrder, carrierName: 'UPS', trackingNumber: '1Z999AA101', trackingUrl: 'https://spacebuilds.test/track/SB-2026-9999' },
    order_delivered: { order: sampleOrder, trackingUrl: 'https://spacebuilds.test/track/SB-2026-9999' },
    order_cancelled: { order: sampleOrder, reason: 'Customer <b>request</b>' },
    refund_confirmation: { order: sampleOrder, refundAmountDisplay: 1025, refundId: 're_123', isFullRefund: true },
    low_stock_alert: { items: [{ sku: 'SB-LOW-1', name: 'GPU', onHandQty: 2, availableQty: 1, lowStockThreshold: 5 }] },
  };

  for (const key of EMAIL_TEMPLATE_KEYS) {
    const rendered = renderTransactionalEmail(
      key,
      branding,
      payloads[key] as Parameters<typeof renderTransactionalEmail>[2]
    );
    assert(rendered.subject.length > 0, `Missing subject for ${key}`);
    assert(rendered.text.length > 0, `Missing text body for ${key}`);
    assert(rendered.html.length > 0, `Missing html body for ${key}`);
    assert(!rendered.html.includes('<script>'), `Unescaped script tag in ${key}`);
    assert(!rendered.html.includes('<img src=x'), `Unescaped img tag in ${key}`);
  }
});
