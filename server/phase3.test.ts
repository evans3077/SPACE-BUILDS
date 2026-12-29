import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { getDb, issuePasswordResetToken, resetRepositoryForTesting } from './store';
import { generateTotpCode } from './totp';
import { hashPasswordResetToken } from './security';
import { loadMigrationsFromDisk } from './db/migrator';

const TEST_ADMIN_PASSCODE = 'Phase3Admin!2026';

function resetPhase3Env(overrides: Record<string, string | undefined> = {}) {
  delete process.env.DATABASE_URL;
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_WEBHOOK_SECRET;
  delete process.env.ADMIN_REQUIRE_2FA;
  delete process.env.ADMIN_TOTP_ENCRYPTION_KEY;
  process.env.STORAGE_ADAPTER = 'memory';
  process.env.APP_MODE = 'development';
  process.env.NODE_ENV = 'test';
  process.env.ALLOW_SAMPLE_PRODUCTS = 'true';
  process.env.PAYMENT_PROVIDER = 'manual_demo';
  process.env.EMAIL_PROVIDER = 'console';
  process.env.APP_URL = 'http://127.0.0.1';
  process.env.ADMIN_PASSCODE = TEST_ADMIN_PASSCODE;
  process.env.ADMIN_TOTP_ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
  for (const [k, v] of Object.entries(overrides)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

function extractCookies(res: Response): Record<string, string> {
  const out: Record<string, string> = {};
  const list =
    typeof (res.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie === 'function'
      ? (res.headers as unknown as { getSetCookie: () => string[] }).getSetCookie()
      : [];
  for (const header of list) {
    const firstPart = header.split(';')[0] || '';
    const eq = firstPart.indexOf('=');
    if (eq > 0) {
      out[firstPart.slice(0, eq).trim()] = firstPart.slice(eq + 1).trim();
    }
  }
  return out;
}

function cookieHeader(map: Record<string, string>): string {
  return Object.entries(map)
    .filter(([, v]) => v !== '')
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

async function withServer(
  fn: (baseUrl: string) => Promise<void>,
  envOverrides: Record<string, string | undefined> = {}
) {
  resetPhase3Env(envOverrides);
  resetRepositoryForTesting();
  const { createApiApp } = await import('./app');
  const app = createApiApp();
  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    await fn(`http://127.0.0.1:${addr.port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('Phase 3 migration 003_phase3_security.sql loads cleanly from disk', () => {
  const migrations = loadMigrationsFromDisk();
  const m3 = migrations.find((m) => m.version === '003' || m.name.includes('phase3_security'));
  assert.ok(m3 && m3.sql.includes('tracking_token_hash'));
  assert.ok(m3.sql.includes('CREATE TABLE IF NOT EXISTS sb_admin_audit_logs'));
});

test('Guest order tracking requires private token, owner session, or admin; order modifications require verification', async () => {
  await withServer(async (baseUrl) => {
    // Register buyer A and buyer B
    const regA = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'buyer-a@example.com',
        password: 'PasswordA!123',
        fullName: 'Buyer Alpha',
      }),
    });
    assert.equal(regA.status, 201);
    const jsonA = (await regA.json()) as { token: string; customer: { id: string } };

    const regB = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'buyer-b@example.com',
        password: 'PasswordB!123',
        fullName: 'Buyer Beta',
      }),
    });
    assert.equal(regB.status, 201);
    const jsonB = (await regB.json()) as { token: string };

    // Guest checkout (no Authorization header)
    const coRes = await fetch(`${baseUrl}/api/orders/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Guest Buyer',
        customerEmail: 'buyer-a@example.com',
        shippingAddress: '42 Harbor Way, Seattle WA',
        quoteInput: {
          currency: 'USD',
          standaloneItems: [{ sku: 'SB-MON-001', qty: 1 }],
          buildGroups: [],
        },
      }),
    });
    assert.equal(coRes.status, 201);
    const coJson = (await coRes.json()) as {
      order: { orderNumber: string };
      trackingToken: string;
      trackingUrl: string;
    };
    assert.ok(coJson.trackingToken.length >= 32);
    const orderNum = encodeURIComponent(coJson.order.orderNumber);

    // 1. Bare order number denied
    assert.equal((await fetch(`${baseUrl}/api/orders/track/${orderNum}`)).status, 403);

    // 2. Wrong tracking token denied
    assert.equal(
      (await fetch(`${baseUrl}/api/orders/track/${orderNum}?token=wrongtoken1234567890`)).status,
      403
    );

    // 3. Unrelated authenticated customer denied
    assert.equal(
      (
        await fetch(`${baseUrl}/api/orders/track/${orderNum}`, {
          headers: { Authorization: `Bearer ${jsonB.token}` },
        })
      ).status,
      403
    );

    // 4. Unrelated customer cannot cancel order
    assert.equal(
      (
        await fetch(`${baseUrl}/api/orders/${orderNum}/cancel`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${jsonB.token}`,
          },
          body: JSON.stringify({}),
        })
      ).status,
      403
    );

    // 5. Bare cancel without token/email/owner denied
    assert.equal(
      (
        await fetch(`${baseUrl}/api/orders/${orderNum}/cancel`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        })
      ).status,
      403
    );

    // 6. Valid guest tracking token succeeds
    const tokenTrack = await fetch(
      `${baseUrl}/api/orders/track/${orderNum}?token=${encodeURIComponent(coJson.trackingToken)}`
    );
    assert.equal(tokenTrack.status, 200);
    const tokenTrackJson = (await tokenTrack.json()) as { order: { orderNumber: string } };
    assert.equal(tokenTrackJson.order.orderNumber, coJson.order.orderNumber);

    // 7. Account order detail enforces ownership (returns 404 to non-owners to avoid leaking order existence)
    assert.equal(
      (
        await fetch(`${baseUrl}/api/account/orders/${orderNum}`, {
          headers: { Authorization: `Bearer ${jsonB.token}` },
        })
      ).status,
      404
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/account/orders/${orderNum}`, {
          headers: { Authorization: `Bearer ${jsonA.token}` },
        })
      ).status,
      200
    );

    // 8. Cancel succeeds with valid guest tracking token
    const cancelRes = await fetch(`${baseUrl}/api/orders/${orderNum}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trackingToken: coJson.trackingToken }),
    });
    assert.equal(cancelRes.status, 200);
    const cancelJson = (await cancelRes.json()) as { order: { status: string } };
    assert.equal(cancelJson.order.status, 'Cancelled');
  });
});

test('Password reset and logout-all immediately revoke existing customer sessions', async () => {
  await withServer(async (baseUrl) => {
    const reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'reset-user@example.com',
        password: 'OldPassword!123',
        fullName: 'Reset User',
      }),
    });
    assert.equal(reg.status, 201);
    const { token: session1, customer } = (await reg.json()) as {
      token: string;
      customer: { id: string; email: string };
    };

    const login2 = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'reset-user@example.com', password: 'OldPassword!123' }),
    });
    assert.equal(login2.status, 200);
    const { token: session2 } = (await login2.json()) as { token: string };

    // Both sessions work before reset
    assert.equal(
      (await fetch(`${baseUrl}/api/account/me`, { headers: { Authorization: `Bearer ${session1}` } }))
        .status,
      200
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/account/me`, { headers: { Authorization: `Bearer ${session2}` } }))
        .status,
      200
    );

    // Seed a deterministic single-use password reset token directly in store
    const plainResetToken = 'RESET-CODE-TEST-9988';
    await issuePasswordResetToken({
      id: 'prt-test-1',
      customerId: customer.id,
      email: customer.email,
      tokenHash: hashPasswordResetToken(plainResetToken),
      expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
      createdAt: new Date().toISOString(),
    });

    const resetRes = await fetch(`${baseUrl}/api/auth/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'reset-user@example.com',
        resetToken: plainResetToken,
        newPassword: 'NewPassword!456',
      }),
    });
    assert.equal(resetRes.status, 200);
    const { token: sessionAfterReset } = (await resetRes.json()) as { token: string };

    // Old sessions are immediately invalid
    assert.equal(
      (await fetch(`${baseUrl}/api/account/me`, { headers: { Authorization: `Bearer ${session1}` } }))
        .status,
      401
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/account/me`, { headers: { Authorization: `Bearer ${session2}` } }))
        .status,
      401
    );
    // Fresh session issued by reset works
    assert.equal(
      (
        await fetch(`${baseUrl}/api/account/me`, {
          headers: { Authorization: `Bearer ${sessionAfterReset}` },
        })
      ).status,
      200
    );

    // Logout of all devices revokes current session too
    const logoutAllRes = await fetch(`${baseUrl}/api/auth/logout-all`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${sessionAfterReset}` },
    });
    assert.equal(logoutAllRes.status, 200);
    assert.equal(
      (
        await fetch(`${baseUrl}/api/account/me`, {
          headers: { Authorization: `Bearer ${sessionAfterReset}` },
        })
      ).status,
      401
    );
  });
});

test('Separate admin and customer cookies isolate sessions and CSRF rejects cross-site cookie mutations', async () => {
  await withServer(async (baseUrl) => {
    const custRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'iso-cust@example.com',
        password: 'CustPassword!123',
        fullName: 'Iso Customer',
      }),
    });
    assert.equal(custRes.status, 201);
    const custCookies = extractCookies(custRes);
    assert.ok(custCookies.sb_customer_session, 'sb_customer_session cookie must be set');
    assert.ok(!custCookies.sb_admin_session, 'sb_admin_session must not be set on customer register');
    assert.ok(custCookies.sb_csrf, 'sb_csrf cookie must be set');

    const adminRes = await fetch(`${baseUrl}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: TEST_ADMIN_PASSCODE }),
    });
    assert.equal(adminRes.status, 200);
    const adminCookies = extractCookies(adminRes);
    assert.ok(adminCookies.sb_admin_session, 'sb_admin_session cookie must be set');
    assert.ok(adminCookies.sb_csrf, 'sb_csrf cookie must be set');

    // Customer cookie cannot access admin routes
    assert.equal(
      (
        await fetch(`${baseUrl}/api/admin/overview`, {
          headers: { Cookie: cookieHeader({ sb_customer_session: custCookies.sb_customer_session }) },
        })
      ).status,
      401
    );

    // Admin cookie cannot access customer account routes
    assert.equal(
      (
        await fetch(`${baseUrl}/api/account/me`, {
          headers: { Cookie: cookieHeader({ sb_admin_session: adminCookies.sb_admin_session }) },
        })
      ).status,
      401
    );

    // CSRF rejects cookie-authenticated mutation from disallowed Origin
    const csrfBlockedOrigin = await fetch(`${baseUrl}/api/admin/themes/activate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil.attacker.example',
        Cookie: cookieHeader(adminCookies),
      },
      body: JSON.stringify({ themeKey: 'studio-minimalist' }),
    });
    assert.equal(csrfBlockedOrigin.status, 403);

    // CSRF rejects cookie-authenticated mutation missing CSRF token and X-Requested-With
    const csrfMissingHeaders = await fetch(`${baseUrl}/api/admin/themes/activate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeader(adminCookies),
      },
      body: JSON.stringify({ themeKey: 'studio-minimalist' }),
    });
    assert.equal(csrfMissingHeaders.status, 403);

    // Valid X-CSRF-Token succeeds
    const csrfOk = await fetch(`${baseUrl}/api/admin/themes/activate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeader(adminCookies),
        'X-CSRF-Token': adminCookies.sb_csrf,
      },
      body: JSON.stringify({ themeKey: 'studio-minimalist' }),
    });
    assert.equal(csrfOk.status, 200);

    // Customer logout does not clear or invalidate admin session
    const combinedCookies = {
      sb_customer_session: custCookies.sb_customer_session,
      sb_admin_session: adminCookies.sb_admin_session,
      sb_csrf: adminCookies.sb_csrf,
    };
    await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: {
        Cookie: cookieHeader(combinedCookies),
        'X-CSRF-Token': combinedCookies.sb_csrf,
      },
    });
    assert.equal(
      (
        await fetch(`${baseUrl}/api/admin/auth/session`, {
          headers: { Cookie: cookieHeader({ sb_admin_session: adminCookies.sb_admin_session }) },
        })
      ).status,
      200
    );
    const adminSessionJson = (await (
      await fetch(`${baseUrl}/api/admin/auth/session`, {
        headers: { Cookie: cookieHeader({ sb_admin_session: adminCookies.sb_admin_session }) },
      })
    ).json()) as { authenticated: boolean };
    assert.equal(adminSessionJson.authenticated, true);
  });
});

test('Admin TOTP 2FA, recovery codes, ADMIN_REQUIRE_2FA enforcement, and immutable audit log redaction', async () => {
  await withServer(
    async (baseUrl) => {
      // Login as admin (no 2FA enrolled yet)
      const login1 = await fetch(`${baseUrl}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: TEST_ADMIN_PASSCODE }),
      });
      assert.equal(login1.status, 200);
      const { token: adminToken } = (await login1.json()) as { token: string };

      // Because ADMIN_REQUIRE_2FA=true, sensitive mutations are blocked until 2FA is enrolled
      const blockedMutation = await fetch(`${baseUrl}/api/admin/products/SB-MON-001`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ stockQty: 99 }),
      });
      assert.equal(blockedMutation.status, 403);
      const blockedJson = (await blockedMutation.json()) as { requiresTotpEnrollment?: boolean };
      assert.equal(blockedJson.requiresTotpEnrollment, true);

      // Setup 2FA
      const setupRes = await fetch(`${baseUrl}/api/admin/auth/2fa/setup`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(setupRes.status, 200);
      const setupJson = (await setupRes.json()) as {
        secret: string;
        otpauthUri: string;
        recoveryCodes: string[];
      };
      assert.ok(setupJson.secret.length >= 16);
      assert.ok(setupJson.otpauthUri.startsWith('otpauth://totp/'));
      assert.equal(setupJson.recoveryCodes.length, 8);

      // Enable 2FA with live TOTP code
      const validCode = generateTotpCode(setupJson.secret);
      const enableRes = await fetch(`${baseUrl}/api/admin/auth/2fa/enable`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ totpCode: validCode }),
      });
      assert.equal(enableRes.status, 200);

      // Login without TOTP must be rejected with requiresTotp: true
      const loginNoTotp = await fetch(`${baseUrl}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: TEST_ADMIN_PASSCODE }),
      });
      assert.equal(loginNoTotp.status, 401);
      const noTotpJson = (await loginNoTotp.json()) as { requiresTotp?: boolean };
      assert.equal(noTotpJson.requiresTotp, true);

      // Login with valid TOTP succeeds
      const loginWithTotp = await fetch(`${baseUrl}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          passcode: TEST_ADMIN_PASSCODE,
          totpCode: generateTotpCode(setupJson.secret),
        }),
      });
      assert.equal(loginWithTotp.status, 200);

      // Single-use recovery code works once, fails on reuse
      const rc = setupJson.recoveryCodes[0];
      const loginRecovery1 = await fetch(`${baseUrl}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: TEST_ADMIN_PASSCODE, recoveryCode: rc }),
      });
      assert.equal(loginRecovery1.status, 200);

      const loginRecovery2 = await fetch(`${baseUrl}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: TEST_ADMIN_PASSCODE, recoveryCode: rc }),
      });
      assert.equal(loginRecovery2.status, 401);

      // Now sensitive mutation succeeds and writes immutable audit log
      const prodUpdate = await fetch(`${baseUrl}/api/admin/products/SB-MON-001`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ stockQty: 42 }),
      });
      assert.equal(prodUpdate.status, 200);

      const faqCreate = await fetch(`${baseUrl}/api/admin/faqs`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          topic: 'general',
          question: 'Audit test FAQ?',
          answer: 'Yes, recorded in audit logs.',
        }),
      });
      assert.equal(faqCreate.status, 201);

      // Disable 2FA blocked while ADMIN_REQUIRE_2FA=true
      const disableBlocked = await fetch(`${baseUrl}/api/admin/auth/2fa/disable`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ totpCode: generateTotpCode(setupJson.secret) }),
      });
      assert.equal(disableBlocked.status, 403);

      // Audit logs contain expected actions and zero leaked secrets
      const auditRes = await fetch(`${baseUrl}/api/admin/audit-logs`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(auditRes.status, 200);
      const auditText = await auditRes.text();
      assert.ok(!auditText.includes(TEST_ADMIN_PASSCODE), 'Audit log must not contain admin passcode');
      assert.ok(!auditText.includes(setupJson.secret), 'Audit log must not contain TOTP secret');
      const auditJson = JSON.parse(auditText) as {
        items: Array<{ action: string; resourceType: string; resourceId: string }>;
      };
      const actions = new Set(auditJson.items.map((i) => i.action));
      assert.ok(actions.has('admin.2fa.enabled'));
      assert.ok(actions.has('product.updated'));
      assert.ok(actions.has('faq.created'));
    },
    { ADMIN_REQUIRE_2FA: 'true' }
  );
});

test('Customer privacy data export omits secrets and account deletion anonymizes PII while preserving financials', async () => {
  await withServer(async (baseUrl) => {
    const reg = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'privacy-user@example.com',
        password: 'PrivacyPass!123',
        fullName: 'Priya Privacy',
      }),
    });
    assert.equal(reg.status, 201);
    const { token, customer } = (await reg.json()) as {
      token: string;
      customer: { id: string; email: string };
    };

    // Create an order and a saved build
    const coRes = await fetch(`${baseUrl}/api/orders/checkout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        customerName: 'Priya Privacy',
        customerEmail: 'privacy-user@example.com',
        shippingAddress: '77 Elm Street, Boston MA',
        quoteInput: {
          currency: 'USD',
          standaloneItems: [{ sku: 'SB-MON-001', qty: 1 }],
          buildGroups: [],
        },
      }),
    });
    assert.equal(coRes.status, 201);
    const { order } = (await coRes.json()) as {
      order: { orderNumber: string; grandTotalDisplay: number; subtotalDisplay: number };
    };

    const saveBuildRes = await fetch(`${baseUrl}/api/builds/save`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        buildSlug: 'ai-workforce',
        customName: 'Priya Private Build',
        items: [],
        extraSkus: [],
        isPublic: false,
      }),
    });
    assert.equal(saveBuildRes.status, 201);

    // Export data returns JSON with customer/orders/builds and NO passwordHash
    const exportRes = await fetch(`${baseUrl}/api/account/export`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(exportRes.status, 200);
    const exportText = await exportRes.text();
    assert.ok(!exportText.includes('passwordHash'), 'Export must never include passwordHash');
    const exportJson = JSON.parse(exportText) as {
      account: { email: string };
      orders: Array<{ orderNumber: string }>;
      savedBuilds: Array<{ customName: string }>;
    };
    assert.equal(exportJson.account.email, 'privacy-user@example.com');
    assert.equal(exportJson.orders.length, 1);
    assert.equal(exportJson.savedBuilds.length, 1);

    // Deletion requires correct password
    const badDelete = await fetch(`${baseUrl}/api/account/me`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ password: 'WrongPassword!' }),
    });
    assert.equal(badDelete.status, 401);

    // Correct password deletes/anonymizes account
    const delRes = await fetch(`${baseUrl}/api/account/me`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ password: 'PrivacyPass!123' }),
    });
    assert.equal(delRes.status, 200);

    // Session is revoked immediately
    assert.equal(
      (await fetch(`${baseUrl}/api/account/me`, { headers: { Authorization: `Bearer ${token}` } }))
        .status,
      401
    );

    // Verify customer & order anonymized while financial totals preserved and saved build removed
    const db = getDb();
    const deletedCust = db.customers.find((c) => c.id === customer.id);
    assert.ok(deletedCust?.isDeleted);
    assert.notEqual(deletedCust?.email, 'privacy-user@example.com');
    const storedOrder = db.orders.find((o) => o.orderNumber === order.orderNumber);
    assert.ok(storedOrder);
    assert.equal(storedOrder.grandTotalDisplay, order.grandTotalDisplay);
    assert.equal(storedOrder.subtotalDisplay, order.subtotalDisplay);
    assert.notEqual(storedOrder.customerEmail, 'privacy-user@example.com');
    assert.notEqual(storedOrder.shippingAddress, '77 Elm Street, Boston MA');
    assert.equal(db.savedBuilds.filter((b) => b.customerId === customer.id).length, 0);
  });
});
