import test from 'node:test';
import assert from 'node:assert/strict';
import { EnvironmentConfigError, validateEnvConfig, type ValidatedEnvConfig } from './env';
import { renderMaintenanceHtml } from './httpMaintenance';
import { createPaymentAdapter } from './payments';
import {
  createCleanProductionDatabase,
  createInitialSeedDatabase,
  createSeedDatabaseForMode,
  normalizeLoadedDatabase,
  resetRepositoryForTesting,
} from './store';

test('APP_MODE=production fails fast if PostgreSQL, Stripe, or live email delivery is missing', () => {
  assert.throws(
    () => validateEnvConfig({ APP_MODE: 'production' } as NodeJS.ProcessEnv),
    (err) => {
      assert.ok(err instanceof EnvironmentConfigError);
      assert.ok(err.missingVars.some((v) => v.includes('DATABASE_URL')));
      assert.ok(err.missingVars.some((v) => v.includes('STRIPE_SECRET_KEY')));
      assert.ok(err.missingVars.some((v) => v.includes('STRIPE_WEBHOOK_SECRET')));
      assert.ok(err.missingVars.some((v) => v.includes('EMAIL_PROVIDER')));
      return true;
    }
  );

  // Rejects manual_demo checkout in production
  assert.throws(
    () =>
      validateEnvConfig({
        APP_MODE: 'production',
        DATABASE_URL: 'postgresql://user:pass@db.example.com:5432/prod',
        PAYMENT_PROVIDER: 'manual_demo',
        EMAIL_PROVIDER: 'resend',
        RESEND_API_KEY: 're_live_123',
      } as NodeJS.ProcessEnv),
    (err) => {
      assert.ok(err instanceof EnvironmentConfigError);
      assert.ok(err.missingVars.some((v) => v.includes('PAYMENT_PROVIDER')));
      return true;
    }
  );

  // Rejects Stripe test key in production
  assert.throws(
    () =>
      validateEnvConfig({
        APP_MODE: 'production',
        DATABASE_URL: 'postgresql://user:pass@db.example.com:5432/prod',
        PAYMENT_PROVIDER: 'stripe',
        STRIPE_SECRET_KEY: 'sk_test_123456',
        STRIPE_WEBHOOK_SECRET: 'whsec_live_123456',
        EMAIL_PROVIDER: 'resend',
        RESEND_API_KEY: 're_live_123',
      } as NodeJS.ProcessEnv),
    (err) => {
      assert.ok(err instanceof EnvironmentConfigError);
      assert.ok(err.missingVars.some((v) => v.includes('STRIPE_SECRET_KEY')));
      return true;
    }
  );

  // Rejects console email in production
  assert.throws(
    () =>
      validateEnvConfig({
        APP_MODE: 'production',
        DATABASE_URL: 'postgresql://user:pass@db.example.com:5432/prod',
        PAYMENT_PROVIDER: 'stripe',
        STRIPE_SECRET_KEY: 'sk_live_123456',
        STRIPE_WEBHOOK_SECRET: 'whsec_live_123456',
        EMAIL_PROVIDER: 'console',
      } as NodeJS.ProcessEnv),
    (err) => {
      assert.ok(err instanceof EnvironmentConfigError);
      assert.ok(err.missingVars.some((v) => v.includes('EMAIL_PROVIDER')));
      return true;
    }
  );
});

test('createPaymentAdapter never falls back to simulated/manual payments in production', () => {
  const fakeProdWithManual: ValidatedEnvConfig = {
    appMode: 'production',
    nodeEnv: 'production',
    isProduction: true,
    isDemo: false,
    isServerless: false,
    allowSampleProducts: false,
    port: 3000,
    appUrl: 'https://store.example.com',
    allowedOrigins: ['https://store.example.com'],
    adminPasscode: '',
    adminSetupToken: '',
    adminTotpEncryptionKey: '',
    adminRequire2fa: false,
    storageAdapter: 'postgres',
    databaseUrl: 'postgresql://user:pass@db.example.com:5432/prod',
    paymentProvider: 'manual_demo',
    stripeSecretKey: '',
    stripeWebhookSecret: '',
    emailProvider: 'resend',
    emailFrom: 'orders@example.com',
    resendApiKey: 're_live_123',
    emailWebhookUrl: '',
  };

  assert.throws(() => createPaymentAdapter(fakeProdWithManual), EnvironmentConfigError);
});

test('production seed refuses demo customers, orders, financial records, and demo community builds', () => {
  const cleanDefault = createSeedDatabaseForMode('production');
  assert.equal(cleanDefault.customers.length, 0);
  assert.equal(cleanDefault.orders.length, 0);
  assert.equal(cleanDefault.referralLedger.length, 0);
  assert.equal(cleanDefault.savedBuilds.length, 0);
  assert.equal(cleanDefault.promotions.length, 0);
  assert.equal(cleanDefault.products.length, 0);
  assert.equal(cleanDefault.builds.length, 0);

  // Explicit sample product opt-in only adds products/builds, never customers/orders/financials
  const withOptInProducts = createCleanProductionDatabase({ includeSampleProducts: true });
  assert.ok(withOptInProducts.products.length > 0);
  assert.ok(withOptInProducts.builds.length > 0);
  assert.equal(withOptInProducts.customers.length, 0);
  assert.equal(withOptInProducts.orders.length, 0);
  assert.equal(withOptInProducts.referralLedger.length, 0);
  assert.equal(withOptInProducts.savedBuilds.length, 0);

  // normalizeLoadedDatabase in production never re-injects demo community builds
  const normalizedProd = normalizeLoadedDatabase(cleanDefault, { isProduction: true });
  assert.equal(normalizedProd.savedBuilds.length, 0);
  assert.equal(normalizedProd.customers.length, 0);
  assert.equal(normalizedProd.orders.length, 0);

  // Demo mode still contains sample data for guided evaluation
  const demoSeed = createInitialSeedDatabase();
  assert.ok(demoSeed.customers.length > 0);
  assert.ok(demoSeed.orders.length > 0);
  assert.ok(demoSeed.products.length > 0);
});

test('APP_MODE=demo boots cleanly with no DB or Stripe credentials and /api/health reports healthy demo status', async () => {
  const prevEnv = { ...process.env };
  process.env.APP_MODE = 'demo';
  process.env.NODE_ENV = 'test';
  process.env.STORAGE_ADAPTER = 'memory';
  delete process.env.DATABASE_URL;
  delete process.env.POSTGRES_URL;
  delete process.env.PAYMENT_PROVIDER;
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_WEBHOOK_SECRET;
  delete process.env.EMAIL_PROVIDER;
  delete process.env.RESEND_API_KEY;
  delete process.env.SESSION_SECRET;
  resetRepositoryForTesting();

  const env = validateEnvConfig();
  assert.equal(env.appMode, 'demo');
  assert.equal(env.isDemo, true);
  assert.equal(env.isProduction, false);
  assert.equal(env.paymentProvider, 'manual_demo');

  const { createApiApp } = await import('./app');
  const app = createApiApp();
  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const res = await fetch(`http://127.0.0.1:${addr.port}/api/health`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as {
      mode: string;
      database: string;
      payments: string;
      ready: boolean;
    };
    assert.deepEqual(body, {
      mode: 'demo',
      database: 'not_required',
      payments: 'simulated',
      ready: true,
    });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    process.env = prevEnv;
    resetRepositoryForTesting();
  }
});

test('production /api/health returns 503 safely when DB is unreachable and maintenance HTML leaks no internals', async () => {
  const prevEnv = { ...process.env };
  process.env.APP_MODE = 'production';
  process.env.NODE_ENV = 'production';
  process.env.STORAGE_ADAPTER = 'postgres';
  process.env.DATABASE_URL = 'postgresql://secretuser:supersecret@internal-db.local:5432/prod';
  process.env.PAYMENT_PROVIDER = 'stripe';
  process.env.STRIPE_SECRET_KEY = 'sk_live_test_placeholder_for_unit_test';
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_placeholder_for_unit_test';
  process.env.EMAIL_PROVIDER = 'resend';
  process.env.RESEND_API_KEY = 're_test_placeholder_for_unit_test';
  resetRepositoryForTesting();

  const { createApiApp } = await import('./app');
  const app = createApiApp();
  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const res = await fetch(`http://127.0.0.1:${addr.port}/api/health`);
    assert.equal(res.status, 503);
    const rawText = await res.text();
    assert.ok(!rawText.includes('supersecret'));
    assert.ok(!rawText.includes('internal-db.local'));
    assert.ok(!rawText.includes('sk_live_'));
    const body = JSON.parse(rawText) as {
      mode: string;
      database: string;
      payments: string;
      ready: boolean;
    };
    assert.deepEqual(body, {
      mode: 'production',
      database: 'error',
      payments: 'configured',
      ready: false,
    });

    // Demo admin overview must be blocked in production
    const demoRes = await fetch(`http://127.0.0.1:${addr.port}/api/admin/demo/overview`);
    assert.equal(demoRes.status, 403);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    process.env = prevEnv;
    resetRepositoryForTesting();
  }

  const maintenanceHtml = renderMaintenanceHtml({ mode: 'production' });
  assert.match(maintenanceHtml, /Online Store/i);
  assert.match(maintenanceHtml, /temporarily unavailable/i);
  const brandedHtml = renderMaintenanceHtml({ mode: 'production', storeName: 'Aperture Field Supply' });
  assert.match(brandedHtml, /Aperture Field Supply/i);
  assert.ok(!maintenanceHtml.includes('DATABASE_URL'));
  assert.ok(!maintenanceHtml.includes('STRIPE_SECRET_KEY'));
  assert.ok(!maintenanceHtml.includes('ALLOW_EPHEMERAL_DEMO_DB'));
  assert.ok(!maintenanceHtml.includes('SESSION_SECRET'));
});
