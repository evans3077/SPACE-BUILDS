import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

// Isolate writes to /tmp and set deterministic admin passcode before importing server modules.
process.env.VERCEL = '1';
process.env.ADMIN_PASSCODE = 'admin-faq-test-passcode';
if (fs.existsSync('/tmp/space-builds-db.json')) {
  fs.unlinkSync('/tmp/space-builds-db.json');
}

test('Admin FAQ CRUD lifecycle controls /api/storefront/bootstrap and SSR FAQPage schema', async () => {
  const { createApiApp } = await import('./app');
  const { buildSsrHeadTags } = await import('./seo');
  const { getDb } = await import('./store');

  const app = createApiApp();
  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    // 1. Authenticate as Admin
    const loginRes = await fetch(`${baseUrl}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: 'admin-faq-test-passcode' }),
    });
    assert.equal(loginRes.status, 200);
    const { token } = (await loginRes.json()) as { token: string };
    assert.ok(token);

    // 2. Verify validation rejects empty question/answer
    const badRes = await fetch(`${baseUrl}/api/admin/faqs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ topic: 'builds', question: '   ', answer: '' }),
    });
    assert.equal(badRes.status, 400);

    // 3. Create custom FAQ with unsafe external link (must be stripped server-side)
    const createRes = await fetch(`${baseUrl}/api/admin/faqs`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        topic: 'general',
        question: 'Do you support enterprise PO invoicing?',
        answer: 'Yes, net-30 corporate invoicing is supported for qualified workstation fleets.',
        relatedLinkLabel: 'Browse Catalog',
        relatedLinkPath: '/shop',
        displayOrder: 0,
        isActive: true,
      }),
    });
    assert.equal(createRes.status, 201);
    const createdJson = (await createRes.json()) as {
      faq: { id: string; question: string; relatedLinkPath?: string };
    };
    assert.equal(createdJson.faq.relatedLinkPath, '/shop');

    // 4. Verify storefront bootstrap immediately serves the newly created first FAQ
    const boot1 = await fetch(`${baseUrl}/api/storefront/bootstrap`).then((r) => r.json());
    assert.equal(boot1.storefrontFaqs[0].id, createdJson.faq.id);

    // 5. Verify SSR JSON-LD includes the new FAQ
    const fakeReq = {
      headers: {},
      originalUrl: '/',
      path: '/',
      protocol: 'http',
      get: () => 'localhost:3000',
    } as never;
    const seo1 = buildSsrHeadTags(fakeReq, getDb());
    assert.ok(seo1.includes('Do you support enterprise PO invoicing?'));

    // 6. Toggle FAQ inactive and confirm external links are rejected on PUT
    const hideRes = await fetch(`${baseUrl}/api/admin/faqs/${createdJson.faq.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        isActive: false,
        relatedLinkPath: 'https://evil.example/phish',
        relatedLinkLabel: 'Phish',
      }),
    });
    assert.equal(hideRes.status, 200);
    const hiddenJson = (await hideRes.json()) as {
      faq: { isActive: boolean; relatedLinkPath?: string };
    };
    assert.equal(hiddenJson.faq.isActive, false);
    assert.equal(hiddenJson.faq.relatedLinkPath, undefined);

    const boot2 = await fetch(`${baseUrl}/api/storefront/bootstrap`).then((r) => r.json());
    assert.equal(
      boot2.storefrontFaqs.some((f: { id: string }) => f.id === createdJson.faq.id),
      false
    );

    // 7. Admin overview still preserves hidden FAQs so owners can re-enable them
    const overviewRes = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${token}` },
    }).then((r) => r.json());
    assert.equal(
      overviewRes.storefrontFaqs.some((f: { id: string }) => f.id === createdJson.faq.id),
      true
    );

    // 8. Delete all active FAQs -> bootstrap storefrontFaqs becomes [] and SSR omits FAQPage schema
    for (const item of overviewRes.storefrontFaqs as Array<{ id: string }>) {
      const delRes = await fetch(`${baseUrl}/api/admin/faqs/${item.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(delRes.status, 200);
    }

    const bootEmpty = await fetch(`${baseUrl}/api/storefront/bootstrap`).then((r) => r.json());
    assert.equal(bootEmpty.storefrontFaqs.length, 0);

    const seoEmpty = buildSsrHeadTags(fakeReq, getDb());
    assert.equal(seoEmpty.includes('"@type":"FAQPage"'), false);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    try {
      if (fs.existsSync('/tmp/space-builds-db.json')) {
        fs.unlinkSync('/tmp/space-builds-db.json');
      }
    } catch {
      // Ignore cleanup failures in ephemeral /tmp
    }
  }
});
