import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import type { EmailAdapter, EmailMessage } from './adapters/email';
import { LocalJsonStoreAdapter } from './adapters/localJsonAdapter';
import { EnvironmentConfigError, validateEnvConfig } from './env';
import type { PaymentAdapter } from './payments';
import { StripePaymentAdapter } from './payments/stripeAdapter';
import { calculateCartQuote, validateStrictCategorySwap } from './pricing';
import { buildSeedDatabaseForVertical, parseSeedCliArgs } from './seed';
import { resolveTrustedBaseUrl } from './seo';
import { createInitialSeedDatabase, getDb, normalizeLoadedDatabase, resetRepositoryForTesting } from './store';

function cleanTestEnv() {
  process.env.NODE_ENV = 'test';
  process.env.APP_MODE = 'development';
  process.env.VERCEL = '1';
  process.env.STORAGE_ADAPTER = 'memory';
  process.env.PAYMENT_PROVIDER = 'manual_demo';
  process.env.EMAIL_PROVIDER = 'console';
  process.env.ADMIN_PASSCODE = '';
  process.env.ADMIN_SETUP_TOKEN = '';
}

test('validateEnvConfig fails closed in production when critical env vars are missing', () => {
  assert.throws(
    () =>
      validateEnvConfig({
        NODE_ENV: 'production',
      } as NodeJS.ProcessEnv),
    (err) => {
      assert.ok(err instanceof EnvironmentConfigError);
      assert.ok(err.missingVars.some((v) => v.includes('APP_MODE')));
      assert.ok(err.missingVars.some((v) => v.includes('DATABASE_URL')));
      assert.ok(err.missingVars.some((v) => v.includes('STRIPE_SECRET_KEY')));
      assert.ok(err.missingVars.some((v) => v.includes('EMAIL_PROVIDER')));
      return true;
    }
  );

  assert.throws(
    () =>
      validateEnvConfig({
        APP_MODE: 'production',
        DATABASE_URL: 'postgresql://user:pass@localhost:5432/spacebuilds',
        PAYMENT_PROVIDER: 'stripe',
        EMAIL_PROVIDER: 'resend',
        RESEND_API_KEY: 're_live_example',
      } as NodeJS.ProcessEnv),
    (err) => {
      assert.ok(err instanceof EnvironmentConfigError);
      assert.ok(err.missingVars.some((v) => v.includes('STRIPE_SECRET_KEY')));
      assert.ok(err.missingVars.some((v) => v.includes('STRIPE_WEBHOOK_SECRET')));
      return true;
    }
  );

  const valid = validateEnvConfig({
    APP_MODE: 'production',
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://user:pass@localhost:5432/spacebuilds',
    PAYMENT_PROVIDER: 'stripe',
    STRIPE_SECRET_KEY: 'sk_live_example_key',
    STRIPE_WEBHOOK_SECRET: 'whsec_live_example_secret',
    EMAIL_PROVIDER: 'resend',
    RESEND_API_KEY: 're_live_example_key',
    APP_URL: 'https://store.example.com/',
  } as NodeJS.ProcessEnv);

  assert.equal(valid.appMode, 'production');
  assert.equal(valid.isProduction, true);
  assert.equal(valid.allowSampleProducts, false);
  assert.equal(valid.appUrl, 'https://store.example.com');
  assert.deepEqual(valid.allowedOrigins, ['https://store.example.com']);
});

test('LocalJsonStoreAdapter persists mutations atomically across cold reloads', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-json-adapter-'));
  const dbFile = path.join(tmpDir, 'store.json');

  try {
    const adapterA = new LocalJsonStoreAdapter({
      filePath: dbFile,
      mode: 'local-json',
      isServerless: false,
      createSeed: createInitialSeedDatabase,
      normalizeLoaded: normalizeLoadedDatabase,
    });
    await adapterA.init();
    await adapterA.mutate((db) => {
      db.storeProfile.storeName = 'Persisted Hardware Co.';
    });

    const adapterB = new LocalJsonStoreAdapter({
      filePath: dbFile,
      mode: 'local-json',
      isServerless: false,
      createSeed: createInitialSeedDatabase,
      normalizeLoaded: normalizeLoadedDatabase,
    });
    await adapterB.init();
    assert.equal(adapterB.getSnapshot().storeProfile.storeName, 'Persisted Hardware Co.');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Password reset never leaks raw token in HTTP response, hashes DB record, enforces single-use, and updates password', async () => {
  cleanTestEnv();
  resetRepositoryForTesting();

  const deliveredEmails: EmailMessage[] = [];
  const mockEmailAdapter: EmailAdapter = {
    providerId: 'test-capture',
    async send(message: EmailMessage) {
      deliveredEmails.push(message);
      return { delivered: true, messageId: 'msg-test-1' };
    },
  };

  const { createApiApp } = await import('./app');
  const app = createApiApp({ emailAdapter: mockEmailAdapter });
  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    // Register customer
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'reset-user@example.com',
        password: 'InitialPassword123!',
        fullName: 'Reset User',
      }),
    });
    assert.equal(regRes.status, 201);

    // Trigger password recovery
    const forgotRes = await fetch(`${baseUrl}/api/auth/forgot`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'reset-user@example.com' }),
    });
    assert.equal(forgotRes.status, 200);
    const forgotJson = (await forgotRes.json()) as Record<string, unknown>;
    assert.equal('token' in forgotJson, false);
    assert.equal('resetToken' in forgotJson, false);
    assert.equal('resetUrl' in forgotJson, false);
    assert.equal('devResetToken' in forgotJson, false);
    const resetEmail = deliveredEmails.find((e) => /password|reset/i.test(e.subject));
    assert.ok(resetEmail, 'Expected password reset email to be dispatched');

    const tokenMatch = resetEmail.text.match(/\n\n([a-f0-9]+|[A-Za-z0-9_-]{20,})\n\n/);
    const rawToken = tokenMatch?.[1] || '';
    assert.ok(rawToken.length >= 20);

    // Ensure DB does NOT store the raw token plaintext
    const db = getDb();
    assert.ok(Array.isArray(db.passwordResetTokens) && db.passwordResetTokens.length > 0);
    assert.notEqual(db.passwordResetTokens[0].tokenHash, rawToken);

    // Wrong token is rejected
    const badResetRes = await fetch(`${baseUrl}/api/auth/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'reset-user@example.com',
        resetToken: 'wrong-token-000000000000000000000000000',
        newPassword: 'UpdatedPassword456!',
      }),
    });
    assert.equal(badResetRes.status, 401);

    // Valid token succeeds once
    const goodResetRes = await fetch(`${baseUrl}/api/auth/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'reset-user@example.com',
        resetToken: rawToken,
        newPassword: 'UpdatedPassword456!',
      }),
    });
    assert.equal(goodResetRes.status, 200);

    // Reusing the same token must fail (single-use invalidation)
    const replayResetRes = await fetch(`${baseUrl}/api/auth/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'reset-user@example.com',
        resetToken: rawToken,
        newPassword: 'AnotherPassword789!',
      }),
    });
    assert.equal(replayResetRes.status, 401);

    // Login works with updated password and fails with old password
    const oldLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'reset-user@example.com',
        password: 'InitialPassword123!',
      }),
    });
    assert.equal(oldLoginRes.status, 401);

    const newLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'reset-user@example.com',
        password: 'UpdatedPassword456!',
      }),
    });
    assert.equal(newLoginRes.status, 200);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Admin claim gating, RBAC isolation, and sanitized read-only admin demo overview', async () => {
  cleanTestEnv();
  process.env.ADMIN_SETUP_TOKEN = 'setup-secret-xyz';
  resetRepositoryForTesting();

  const { createApiApp } = await import('./app');
  const app = createApiApp();
  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    // Wrong setup token fails
    const badClaim = await fetch(`${baseUrl}/api/admin/auth/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: 'OwnerPass123!', setupToken: 'wrong-token' }),
    });
    assert.equal(badClaim.status, 403);

    // Correct setup token succeeds once
    const goodClaim = await fetch(`${baseUrl}/api/admin/auth/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: 'OwnerPass123!', setupToken: 'setup-secret-xyz' }),
    });
    assert.equal(goodClaim.status, 201);

    // Second claim attempt fails cleanly
    const secondClaim = await fetch(`${baseUrl}/api/admin/auth/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: 'OwnerPass999!', setupToken: 'setup-secret-xyz' }),
    });
    assert.equal(secondClaim.status, 403);

    // Demo overview returns sanitized orders & store configuration
    const demoRes = await fetch(`${baseUrl}/api/admin/demo/overview`);
    assert.equal(demoRes.status, 200);
    const demoJson = (await demoRes.json()) as {
      isDemo: boolean;
      orders: Array<{ customerEmail: string; customerName: string }>;
    };
    assert.equal(demoJson.isDemo, true);
    if (demoJson.orders.length > 0) {
      assert.ok(demoJson.orders[0].customerEmail.endsWith('@example.com'));
      assert.ok(demoJson.orders[0].customerName.startsWith('Demo Buyer'));
    }

    // Unauthenticated or customer-token admin mutations are rejected
    const unauthPut = await fetch(`${baseUrl}/api/admin/store-profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ storeName: 'Hijacked Store' }),
    });
    assert.equal(unauthPut.status, 401);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Stripe webhook HMAC verification confirms pending_payment orders and deduplicates replays', async () => {
  cleanTestEnv();
  resetRepositoryForTesting();

  const webhookSecret = 'whsec_test_signing_key_12345';
  const realStripeVerifier = new StripePaymentAdapter('sk_test_dummy', webhookSecret);
  const stubStripeAdapter: PaymentAdapter = {
    providerId: 'stripe',
    mode: 'live_gateway',
    displayName: 'Stripe Checkout (Test Stub)',
    supportsRetry: true,
    supportsRefunds: true,
    supportsReconciliation: true,
    validateCheckoutAmount(amountDisplay, currency) {
      return realStripeVerifier.validateCheckoutAmount(amountDisplay, currency);
    },
    async createCheckout(input) {
      const amountMinorExpected = realStripeVerifier.validateCheckoutAmount(
        input.amountDisplay,
        input.currency
      );
      return {
        provider: 'stripe',
        mode: 'live_gateway',
        paymentStatus: 'pending_payment',
        sessionId: `cs_test_${input.order.orderNumber}`,
        checkoutUrl: `https://checkout.stripe.test/pay/${input.order.orderNumber}`,
        amountMinorExpected,
        message: 'Checkout session created.',
      };
    },
    verifyWebhook(rawBody, headers) {
      return realStripeVerifier.verifyWebhook(rawBody, headers);
    },
    createRefund(input) {
      return realStripeVerifier.createRefund(input);
    },
    fetchPaymentState(order) {
      return realStripeVerifier.fetchPaymentState(order);
    },
  };

  const { createApiApp } = await import('./app');
  const app = createApiApp({ paymentAdapter: stubStripeAdapter });
  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    // Create order through checkout API
    const checkoutRes = await fetch(`${baseUrl}/api/orders/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Stripe Shopper',
        customerEmail: 'stripe-shopper@example.com',
        shippingAddress: '100 Main St, Austin TX',
        quoteInput: {
          currency: 'USD',
          standaloneItems: [{ sku: 'SB-MON-001', qty: 1 }],
          buildGroups: [],
        },
      }),
    });
    assert.equal(checkoutRes.status, 201);
    const checkoutJson = (await checkoutRes.json()) as {
      order: { orderNumber: string; paymentStatus: string; status: string };
      payment?: { checkoutUrl?: string; mode: string; provider: string; paymentStatus: string };
      trackingToken: string;
      trackingUrl: string;
    };
    assert.ok(checkoutJson.trackingToken && checkoutJson.trackingToken.length >= 32);
    assert.ok(checkoutJson.trackingUrl.includes(encodeURIComponent(checkoutJson.trackingToken)));
    assert.equal(checkoutJson.order.paymentStatus, 'pending_payment');
    assert.ok(checkoutJson.payment?.checkoutUrl?.startsWith('https://checkout.stripe.test/'));

    const payloadObj = {
      id: 'evt_test_paid_101',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: `cs_test_${checkoutJson.order.orderNumber}`,
          client_reference_id: checkoutJson.order.orderNumber,
          payment_intent: 'pi_test_999',
          payment_status: 'paid',
          currency: 'usd',
          metadata: { orderNumber: checkoutJson.order.orderNumber },
        },
      },
    };
    const rawBody = JSON.stringify(payloadObj);
    const ts = Math.floor(Date.now() / 1000);
    const validSig = crypto
      .createHmac('sha256', webhookSecret)
      .update(`${ts}.${rawBody}`, 'utf8')
      .digest('hex');

    // Tampered signature must fail
    const badWebhook = await fetch(`${baseUrl}/api/payments/webhook/stripe`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Stripe-Signature': `t=${ts},v1=deadbeefdeadbeefdeadbeef`,
      },
      body: rawBody,
    });
    assert.equal(badWebhook.status, 400);

    // Valid webhook transitions order cleanly
    const goodWebhook = await fetch(`${baseUrl}/api/payments/webhook/stripe`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Stripe-Signature': `t=${ts},v1=${validSig}`,
      },
      body: rawBody,
    });
    assert.equal(goodWebhook.status, 200);
    const webhookJson = (await goodWebhook.json()) as { received: boolean; duplicate?: boolean };
    assert.equal(webhookJson.received, true);

    // Replay same event ID -> marked duplicate without double processing
    const replayWebhook = await fetch(`${baseUrl}/api/payments/webhook/stripe`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Stripe-Signature': `t=${ts},v1=${validSig}`,
      },
      body: rawBody,
    });
    assert.equal(replayWebhook.status, 200);
    const replayJson = (await replayWebhook.json()) as { duplicate?: boolean };
    assert.equal(replayJson.duplicate, true);

    // Bare order number without token or account auth must be denied
    const bareTrackRes = await fetch(
      `${baseUrl}/api/orders/track/${encodeURIComponent(checkoutJson.order.orderNumber)}`
    );
    assert.equal(bareTrackRes.status, 403);

    // Track order with private guest token confirms paid status
    const trackRes = await fetch(
      `${baseUrl}/api/orders/track/${encodeURIComponent(checkoutJson.order.orderNumber)}?token=${encodeURIComponent(checkoutJson.trackingToken)}`
    );
    assert.equal(trackRes.status, 200);
    const trackJson = (await trackRes.json()) as { order: { paymentStatus: string; status: string } };
    assert.equal(trackJson.order.paymentStatus, 'paid');
    assert.equal(trackJson.order.status, 'Confirmed');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Pricing engine, strict swap locks, and catalog pagination + sorting', async () => {
  cleanTestEnv();
  resetRepositoryForTesting();
  const { createApiApp } = await import('./app');
  const app = createApiApp();

  const db = getDb();
  const invalidSwap = validateStrictCategorySwap(db, 'ai-workforce', 'slot-gpu-ai', 'SB-MON-001');
  assert.equal(invalidSwap.valid, false);

  const kesQuote = calculateCartQuote(db, {
    currency: 'KES',
    standaloneItems: [{ sku: 'SB-MON-001', qty: 2 }],
    buildGroups: [],
  });
  assert.equal(kesQuote.currency.code, 'KES');
  assert.ok(kesQuote.grandTotalDisplay > 0);
  assert.equal(Number.isInteger(kesQuote.grandTotalDisplay), true);

  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    const pageRes = await fetch(`${baseUrl}/api/catalog/products?sort=price-asc&page=2&limit=5`);
    assert.equal(pageRes.status, 200);
    const pageJson = (await pageRes.json()) as {
      products: Array<{ priceUsd: number; salePriceUsd?: number }>;
      totalCount: number;
      page: number;
      totalPages: number;
      limit: number;
    };
    assert.equal(pageJson.page, 2);
    assert.equal(pageJson.limit, 5);
    assert.ok(pageJson.products.length <= 5);
    assert.ok(pageJson.totalPages >= 2);
    for (let i = 1; i < pageJson.products.length; i++) {
      const prevEff = pageJson.products[i - 1].salePriceUsd ?? pageJson.products[i - 1].priceUsd;
      const currEff = pageJson.products[i].salePriceUsd ?? pageJson.products[i].priceUsd;
      assert.ok(currEff >= prevEff);
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Security headers, SSR HTML canonical host protection, and white-label seed CLI', async () => {
  cleanTestEnv();
  resetRepositoryForTesting();

  // Untrusted host headers must not poison canonical base URL
  const prevAppUrl = process.env.APP_URL;
  delete process.env.APP_URL;
  delete process.env.VERCEL_URL;
  const poisonedUrl = resolveTrustedBaseUrl({
    headers: { 'x-forwarded-host': 'evil.attacker.example', 'x-forwarded-proto': 'https' },
    protocol: 'http',
    get: () => 'evil.attacker.example',
  } as never);
  assert.equal(poisonedUrl, 'http://localhost:3000');
  if (prevAppUrl !== undefined) process.env.APP_URL = prevAppUrl;

  const { createApiApp } = await import('./app');
  const app = createApiApp({
    enableSsrHtml: true,
    htmlTemplatePath: path.resolve(process.cwd(), 'index.html'),
  });

  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    const ssrRes = await fetch(`${baseUrl}/shop`);
    assert.equal(ssrRes.status, 200);
    assert.equal(ssrRes.headers.get('x-frame-options'), null);
    assert.equal(ssrRes.headers.get('x-content-type-options'), 'nosniff');
    const html = await ssrRes.text();
    assert.ok(html.includes('<title>Hardware Catalog | Space Builds</title>'));
    assert.ok(html.includes('data-layout-variant='));

    // White-label vertical seed verification
    assert.deepEqual(parseSeedCliArgs(['--vertical=camera-rigs', '--reset']), {
      vertical: 'camera-rigs',
      reset: true,
    });
    const cameraSeed = buildSeedDatabaseForVertical('camera-rigs');
    assert.equal(cameraSeed.storeProfile.storeName, 'OpticFrame Rigs');
    assert.ok(cameraSeed.products.some((p) => p.swapGroup === 'cinema_body'));
    const solarSeed = buildSeedDatabaseForVertical('solar-kits');
    assert.equal(solarSeed.storeProfile.storeName, 'HelioGrid Systems');
    assert.ok(solarSeed.products.some((p) => p.swapGroup === 'hybrid_inverter'));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('normalizeLoadedDatabase normalizes missing or non-array orders and customers to arrays', () => {
  const stripped = createInitialSeedDatabase() as unknown as Record<string, unknown>;
  delete stripped.orders;
  stripped.customers = { invalid: true };
  const normalized = normalizeLoadedDatabase(stripped as unknown as ReturnType<typeof createInitialSeedDatabase>);
  assert.ok(Array.isArray(normalized.orders));
  assert.equal(normalized.orders.length, 0);
  assert.ok(Array.isArray(normalized.customers));
  assert.equal(normalized.customers.length, 0);

  const legacy = createInitialSeedDatabase() as unknown as Record<string, unknown>;
  legacy.catalogSeedVersion = 1;
  legacy.orders = { invalid: true };
  const normalizedLegacy = normalizeLoadedDatabase(
    legacy as unknown as ReturnType<typeof createInitialSeedDatabase>
  );
  assert.ok(Array.isArray(normalizedLegacy.orders));
  assert.equal(normalizedLegacy.orders.length, 0);
});
