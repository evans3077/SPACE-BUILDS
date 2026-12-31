import assert from 'node:assert/strict';
import test from 'node:test';
import { clampSlotQty, evaluateConfiguratorRules } from '../src/lib/configuratorRules';
import type { CustomBuild, Product } from '../src/types';
import { createApiApp } from './app';
import { calculateCartQuote, getProductPriceInCurrency } from './pricing';
import { generateSessionToken, hashPasswordResetToken, hashSessionToken } from './security';
import {
  createInitialSeedDatabase,
  getCurrencyConfig,
  getDb,
  resetRepositoryForTesting,
  saveDb,
} from './store';

function resetPhase7Env() {
  delete process.env.DATABASE_URL;
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_WEBHOOK_SECRET;
  delete process.env.ADMIN_REQUIRE_2FA;
  process.env.STORAGE_ADAPTER = 'memory';
  process.env.APP_MODE = 'development';
  process.env.NODE_ENV = 'test';
  process.env.PAYMENT_PROVIDER = 'manual_demo';
  process.env.EMAIL_PROVIDER = 'console';
  process.env.APP_URL = 'http://127.0.0.1';
  process.env.SESSION_SECRET = 'phase7-test-session-secret-0123456789abcdef';
}

test('pricing unit: multi-currency conversion preserves KES integer rounding and proportional sale ratios', () => {
  const db = createInitialSeedDatabase();
  const baseProduct = db.products.find((p) => p.isActive)!;
  const testProd: Product = {
    ...baseProduct,
    priceUsd: 1000,
    priceGbp: 790.5,
    priceKes: 129000,
    salePriceUsd: 800,
  };

  const usd = getProductPriceInCurrency(testProd, getCurrencyConfig(db, 'USD'), true);
  assert.equal(usd.base, 1000);
  assert.equal(usd.effective, 800);
  assert.equal(usd.saleSavings, 200);

  const gbp = getProductPriceInCurrency(testProd, getCurrencyConfig(db, 'GBP'), true);
  assert.equal(gbp.base, 790.5);
  assert.equal(gbp.effective, 632.4);
  assert.equal(gbp.saleSavings, 158.1);

  const kes = getProductPriceInCurrency(testProd, getCurrencyConfig(db, 'KES'), true);
  assert.equal(kes.base, 129000);
  assert.equal(kes.effective, 103200);
  assert.equal(kes.saleSavings, 25800);
  assert.equal(Number.isInteger(kes.effective), true);
});

test('pricing unit: tiered completion discounts, stack_both vs best_discount_wins, and promo validation', () => {
  const db = createInitialSeedDatabase();
  const build = db.builds.find((b) => b.isActive && b.slots.length >= 4)!;
  const promoCode = 'PHASE7SAVE10';
  db.promotions = [
    {
      code: promoCode,
      title: 'Test 10% off',
      discountPercent: 10,
      minSpendUsd: 100,
      expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
    },
    {
      code: 'EXPIRED50',
      title: 'Expired promo',
      discountPercent: 50,
      minSpendUsd: 10,
      expiresAt: new Date(Date.now() - 86_400_000).toISOString(),
    },
  ];

  // Force a clear storefront sale on the first slot product so precedence differs measurably
  const firstDefault = db.products.find((p) => p.sku === build.slots[0].defaultSku)!;
  firstDefault.priceUsd = 2000;
  firstDefault.salePriceUsd = 1600; // $400 sale savings

  const fullItems = build.slots.map((s) => ({
    slotId: s.id,
    sku: s.defaultSku,
    qty: 1,
    included: true,
  }));

  // 1. stack_both applies sale savings AND completion tier AND promo
  db.storeProfile.discountPrecedence = 'stack_both';
  const stackedQuote = calculateCartQuote(db, {
    currency: 'USD',
    standaloneItems: [],
    buildGroups: [{ buildSlug: build.slug, items: fullItems, extraItems: [] }],
    promoCode,
  });
  assert.equal(stackedQuote.appliedPromoCode, promoCode);
  assert(stackedQuote.storefrontSaleSavingsDisplay >= 400);
  assert(stackedQuote.buildTierDiscountDisplay > 0);
  assert(stackedQuote.promoDiscountDisplay > 0);
  assert.equal(
    stackedQuote.hardwareTotalDisplay,
    Math.round(
      (stackedQuote.subtotalDisplay -
        stackedQuote.storefrontSaleSavingsDisplay -
        stackedQuote.buildTierDiscountDisplay -
        stackedQuote.promoDiscountDisplay) *
        100
    ) / 100
  );

  // 2. best_discount_wins never stacks storefront sale AND tier discount on the same build
  db.storeProfile.discountPrecedence = 'best_discount_wins';
  const bestQuote = calculateCartQuote(db, {
    currency: 'USD',
    standaloneItems: [],
    buildGroups: [{ buildSlug: build.slug, items: fullItems, extraItems: [] }],
  });
  const br = bestQuote.buildResults[0];
  assert.equal(br.storefrontSavingsDisplay > 0 && br.buildTierDiscountDisplay > 0, false);

  // 3. Partial completion yields strictly lower tier discount % than full completion
  const partialQuote = calculateCartQuote(db, {
    currency: 'USD',
    standaloneItems: [],
    buildGroups: [{ buildSlug: build.slug, items: fullItems.slice(0, 1), extraItems: [] }],
  });
  assert(partialQuote.buildResults[0].appliedTierPercent < stackedQuote.buildResults[0].appliedTierPercent);

  // 4. Expired & unknown promos return clear validation messages without applying discounts
  const expiredQuote = calculateCartQuote(db, {
    currency: 'USD',
    standaloneItems: [{ sku: firstDefault.sku, qty: 1 }],
    buildGroups: [],
    promoCode: 'EXPIRED50',
  });
  assert.equal(expiredQuote.promoDiscountDisplay, 0);
  assert.match(expiredQuote.promoError || '', /expired/i);

  const minSpendQuote = calculateCartQuote(db, {
    currency: 'USD',
    standaloneItems: [{ sku: firstDefault.sku, qty: 1 }],
    buildGroups: [],
    promoCode: 'DOESNOTEXIST',
  });
  assert.equal(minSpendQuote.promoDiscountDisplay, 0);
  assert.match(minSpendQuote.promoError || '', /not recognized/i);
});

test('compatibility rules unit: clampSlotQty, require_slot_if_selected, exclude_slot_if_selected, exclude_sku_pair', () => {
  const build: CustomBuild = {
    id: 'b-rule-test',
    slug: 'rule-test-kit',
    name: 'Rule Test Kit',
    personaTag: 'Test',
    placementTier: 'primary_hero',
    displayOrder: 1,
    heroHeadline: 'Test',
    heroSubcopy: 'Test',
    highlightSpecs: [],
    heroImageKey: 'test',
    isActive: true,
    discountTiers: [],
    seo: { title: '', description: '', keywords: '', canonicalPath: '/builds/rule-test-kit' },
    geoSummary: '',
    aeoFaqs: [],
    slots: [
      {
        id: 'slot-a',
        roleLabel: 'Slot A',
        topologyZone: 'compute',
        swapGroup: 'grp_a',
        allowedSwapGroups: ['grp_a'],
        defaultSku: 'SKU-A',
        allowMultiUnit: true,
        minQty: 1,
        maxQty: 3,
        isRequired: true,
        displayOrder: 1,
      },
      {
        id: 'slot-b',
        roleLabel: 'Slot B',
        topologyZone: 'display',
        swapGroup: 'grp_b',
        allowedSwapGroups: ['grp_b'],
        defaultSku: 'SKU-B',
        allowMultiUnit: false,
        minQty: 1,
        maxQty: 1,
        isRequired: false,
        displayOrder: 2,
      },
      {
        id: 'slot-c',
        roleLabel: 'Slot C',
        topologyZone: 'power',
        swapGroup: 'grp_c',
        allowedSwapGroups: ['grp_c'],
        defaultSku: 'SKU-C',
        allowMultiUnit: false,
        minQty: 1,
        maxQty: 1,
        isRequired: false,
        displayOrder: 3,
      },
    ],
    compatibilityRules: [
      {
        id: 'r-req',
        type: 'require_slot_if_selected',
        label: 'A needs B',
        sourceSlotId: 'slot-a',
        targetSlotId: 'slot-b',
        message: 'Slot A requires Slot B.',
      },
      {
        id: 'r-excl',
        type: 'exclude_slot_if_selected',
        label: 'B excludes C',
        sourceSlotId: 'slot-b',
        targetSlotId: 'slot-c',
        message: 'Slot B cannot be combined with Slot C.',
      },
      {
        id: 'r-sku',
        type: 'exclude_sku_pair',
        label: 'Bad SKU combo',
        skuA: 'SKU-A-BAD',
        skuB: 'SKU-B-BAD',
        message: 'These two SKUs are incompatible.',
      },
    ],
  };

  assert.equal(clampSlotQty(build.slots[0], 0), 1);
  assert.equal(clampSlotQty(build.slots[0], 99), 3);
  assert.equal(clampSlotQty(build.slots[1], 4), 1);

  const missingB = evaluateConfiguratorRules(
    build,
    [{ slotId: 'slot-a', sku: 'SKU-A', qty: 1, included: true }],
    new Map()
  );
  assert(missingB.violations.some((v) => v.code === 'SLOT_REQUIRES_SLOT'));

  const conflictBC = evaluateConfiguratorRules(
    build,
    [
      { slotId: 'slot-a', sku: 'SKU-A', qty: 1, included: true },
      { slotId: 'slot-b', sku: 'SKU-B', qty: 1, included: true },
      { slotId: 'slot-c', sku: 'SKU-C', qty: 1, included: true },
    ],
    new Map()
  );
  assert(conflictBC.violations.some((v) => v.code === 'SLOT_EXCLUDES_SLOT'));

  const badSkuPair = evaluateConfiguratorRules(
    build,
    [
      { slotId: 'slot-a', sku: 'SKU-A-BAD', qty: 1, included: true },
      { slotId: 'slot-b', sku: 'SKU-B-BAD', qty: 1, included: true },
    ],
    new Map()
  );
  assert(badSkuPair.violations.some((v) => v.code === 'MUTUALLY_EXCLUSIVE_SKUS'));
});

test('session lifecycle: login, session check, expiry rejection, password-reset revocation, and logout-all', async () => {
  resetPhase7Env();
  await resetRepositoryForTesting();
  const app = createApiApp({ enableSsrHtml: false });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const addr = server.address();
  assert(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    // Opaque random session tokens are SHA-256 hashed server-side; forged/expired tokens must never authenticate
    const forgedToken = generateSessionToken();
    assert.notEqual(hashSessionToken(forgedToken), forgedToken);

    // Register user
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Elena Park',
        email: 'elena.phase7@example.com',
        password: 'OldPassword!2026',
      }),
    });
    assert.equal(regRes.status, 201);
    const { token: device1Token } = (await regRes.json()) as { token: string };

    // Second login simulates device 2
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'elena.phase7@example.com',
        password: 'OldPassword!2026',
      }),
    });
    assert.equal(loginRes.status, 200);
    const { token: device2Token } = (await loginRes.json()) as { token: string };

    // Both devices have active sessions
    const sess1 = await fetch(`${baseUrl}/api/auth/session`, {
      headers: { Authorization: `Bearer ${device1Token}` },
    });
    const sess1Body = (await sess1.json()) as { customer: { email: string } | null };
    assert.equal(sess1Body.customer?.email, 'elena.phase7@example.com');

    // Requesting logout-all from device 1 revokes device 1 AND device 2
    const logoutAll = await fetch(`${baseUrl}/api/auth/logout-all`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${device1Token}` },
    });
    assert.equal(logoutAll.status, 200);

    const afterLogout1 = (await (
      await fetch(`${baseUrl}/api/auth/session`, { headers: { Authorization: `Bearer ${device1Token}` } })
    ).json()) as { authenticated: boolean; customer?: unknown };
    const afterLogout2 = (await (
      await fetch(`${baseUrl}/api/auth/session`, { headers: { Authorization: `Bearer ${device2Token}` } })
    ).json()) as { authenticated: boolean; customer?: unknown };
    assert.equal(afterLogout1.authenticated, false);
    assert.equal(afterLogout2.authenticated, false);
    assert.equal(afterLogout1.customer, undefined);
    assert.equal(afterLogout2.customer, undefined);

    // Verify an unrecognized/expired session token returns unauthenticated session
    const expiredSess = (await (
      await fetch(`${baseUrl}/api/auth/session`, { headers: { Authorization: `Bearer ${forgedToken}` } })
    ).json()) as { authenticated: boolean; customer?: unknown };
    assert.equal(expiredSess.authenticated, false);
    assert.equal(expiredSess.customer, undefined);

    // Verify password reset revokes active tokens issued prior to reset
    const loginBeforeReset = (await (
      await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'elena.phase7@example.com',
          password: 'OldPassword!2026',
        }),
      })
    ).json()) as { token: string };

    const forgotRes = await fetch(`${baseUrl}/api/auth/forgot`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'elena.phase7@example.com' }),
    });
    assert.equal(forgotRes.status, 200);
    const forgotJson = (await forgotRes.json()) as Record<string, unknown>;
    assert.equal('resetToken' in forgotJson, false, 'Reset token must never leak in API response');

    // Inject known reset token hash directly in memory store to simulate clicking emailed link
    const db = getDb();
    const rawResetToken = 'phase7_known_reset_token_abc123';
    const tokenHash = hashPasswordResetToken(rawResetToken);
    const customer = db.customers.find((c) => c.email === 'elena.phase7@example.com')!;
    if (!Array.isArray(db.passwordResetTokens)) {
      db.passwordResetTokens = [];
    }
    db.passwordResetTokens.push({
      id: `rst-phase7-${Date.now()}`,
      tokenHash,
      customerId: customer.id,
      email: customer.email,
      expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
      createdAt: new Date().toISOString(),
    });
    saveDb(db);

    const resetRes = await fetch(`${baseUrl}/api/auth/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'elena.phase7@example.com',
        resetToken: rawResetToken,
        newPassword: 'NewPassword!2027',
      }),
    });
    assert.equal(resetRes.status, 200);

    const postResetSess = (await (
      await fetch(`${baseUrl}/api/auth/session`, {
        headers: { Authorization: `Bearer ${loginBeforeReset.token}` },
      })
    ).json()) as { authenticated: boolean; customer?: unknown };
    assert.equal(postResetSess.authenticated, false, 'Sessions created before password reset must be revoked');
    assert.equal(postResetSess.customer, undefined);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
});
