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

test('6-Theme switching, admin hex overrides, and SSR HTML token injection preserve multi-currency storefront state', async () => {
  if (fs.existsSync('/tmp/space-builds-db.json')) {
    fs.unlinkSync('/tmp/space-builds-db.json');
  }
  const { createApiApp } = await import('./app');
  const { applySsrHeadToHtml } = await import('./seo');
  const { getDb } = await import('./store');

  const app = createApiApp();
  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    const loginRes = await fetch(`${baseUrl}/api/admin/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: 'admin-faq-test-passcode' }),
    });
    assert.equal(loginRes.status, 200);
    const { token } = (await loginRes.json()) as { token: string };

    const templateHtml =
      '<!doctype html><html lang="en"><head><title>x</title><meta name="description" content="x" /><!--SSR_HEAD--></head><body></body></html>';
    const fakeReq = {
      headers: {},
      originalUrl: '/',
      path: '/',
      protocol: 'http',
      get: () => 'localhost:3000',
    } as never;

    // 1. Explicitly activate default Orbital Command theme and ensure an active FAQ exists for SSR assertions
    const activateOrbital = await fetch(`${baseUrl}/api/admin/themes/activate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ themeKey: 'orbital-command' }),
    });
    assert.equal(activateOrbital.status, 200);

    const faqSeedRes = await fetch(`${baseUrl}/api/admin/faqs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        topic: 'builds',
        question: 'Can Studio Minimalist keep custom workstation slots synchronized?',
        answer: 'Yes, all 6 themes share identical slot locks, pricing, and tier discounts.',
        displayOrder: 1,
        isActive: true,
      }),
    });
    assert.equal(faqSeedRes.status, 201);

    const orbitalHtml = applySsrHeadToHtml(templateHtml, fakeReq, getDb());
    assert.ok(orbitalHtml.includes('data-theme="orbital-command"'));
    assert.ok(orbitalHtml.includes('data-theme-mode="dark"'));
    assert.ok(orbitalHtml.includes('data-hero-mode="dark"'));
    assert.ok(orbitalHtml.includes('id="sb-ssr-theme-vars"'));
    assert.ok(orbitalHtml.includes('--bg-canvas:#0B0F14'));
    assert.ok(orbitalHtml.includes('--hero-grid-opacity:1'));

    // 2. Apply bright custom hexes and verify invalid hex is cleanly rejected
    const badColorRes = await fetch(`${baseUrl}/api/admin/appearance/colors`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ primaryHex: 'not-a-hex' }),
    });
    assert.equal(badColorRes.status, 400);

    const goodColorRes = await fetch(`${baseUrl}/api/admin/appearance/colors`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        primaryHex: '#EAB308',
        accentHex: '#38BDF8',
        surfaceTintHex: '#FEF9C3',
      }),
    });
    assert.equal(goodColorRes.status, 200);

    // 3. Switch to dark Esports & Rig Lab theme and verify SSR HTML injects dark surface vars + contrasting primary ink
    const switchEsports = await fetch(`${baseUrl}/api/admin/themes/activate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ themeKey: 'esports-rig-lab' }),
    });
    assert.equal(switchEsports.status, 200);

    const esportsHtml = applySsrHeadToHtml(templateHtml, fakeReq, getDb());
    assert.ok(esportsHtml.includes('data-theme="esports-rig-lab"'));
    assert.ok(esportsHtml.includes('data-theme-mode="dark"'));
    assert.ok(esportsHtml.includes('data-hero-mode="dark"'));
    assert.ok(esportsHtml.includes('--bg-canvas:#050608'));
    assert.ok(esportsHtml.includes('--status-danger-ink:#F87171'));
    assert.ok(esportsHtml.includes('--on-status-sale:#0B1220'));
    assert.ok(esportsHtml.includes('--hero-ambient-opacity:1.18'));
    assert.ok(esportsHtml.includes('--brand-primary:#EAB308'));
    assert.ok(esportsHtml.includes('--on-primary:#0B1220'));
    assert.ok(esportsHtml.includes('"@type":"FAQPage"'));

    const esportsBoot = await fetch(`${baseUrl}/api/storefront/bootstrap`).then((r) => r.json());
    assert.equal(esportsBoot.activeTheme.themeKey, 'esports-rig-lab');
    const esportsCurrencies = (esportsBoot.currencies as Array<{ code: string; isActive: boolean }>)
      .filter((c) => c.isActive)
      .map((c) => c.code);
    assert.ok(esportsCurrencies.includes('USD'));
    assert.ok(esportsCurrencies.includes('GBP'));
    assert.ok(esportsCurrencies.includes('KES'));

    // 4. Switch to Studio Minimalist and verify sunlit light-hero vars, zero hero grid, FAQs, and USD/GBP/KES remain active
    const switchStudio = await fetch(`${baseUrl}/api/admin/themes/activate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ themeKey: 'studio-minimalist' }),
    });
    assert.equal(switchStudio.status, 200);

    const studioHtml = applySsrHeadToHtml(templateHtml, fakeReq, getDb());
    assert.ok(studioHtml.includes('data-theme="studio-minimalist"'));
    assert.ok(studioHtml.includes('data-theme-mode="light"'));
    assert.ok(studioHtml.includes('data-hero-mode="light"'));
    assert.ok(studioHtml.includes('--bg-canvas:#F7F5F1'));
    assert.ok(studioHtml.includes('--bg-hero:#EFECE6'));
    assert.ok(studioHtml.includes('--radius-card:0.75rem'));
    assert.ok(studioHtml.includes('--hero-status-success-ink:'));
    assert.ok(studioHtml.includes('--hero-grid-opacity:0'));
    assert.ok(studioHtml.includes('"@type":"FAQPage"'));

    const boot = await fetch(`${baseUrl}/api/storefront/bootstrap`).then((r) => r.json());
    const currencyCodes = (boot.currencies as Array<{ code: string; isActive: boolean }>)
      .filter((c) => c.isActive)
      .map((c) => c.code);
    assert.ok(currencyCodes.includes('USD'));
    assert.ok(currencyCodes.includes('GBP'));
    assert.ok(currencyCodes.includes('KES'));
    assert.ok(Array.isArray(boot.storefrontFaqs) && boot.storefrontFaqs.length > 0);
    assert.equal(boot.activeTheme.themeKey, 'studio-minimalist');
    assert.equal(boot.brandColors.primaryHex, '#EAB308');

    // 5. Switch to Modular Grid / Blueprint and verify CAD drafting SSR tokens, bright hex contrast, FAQs, and USD/GBP/KES
    const switchBlueprint = await fetch(`${baseUrl}/api/admin/themes/activate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ themeKey: 'modular-blueprint' }),
    });
    assert.equal(switchBlueprint.status, 200);

    const blueprintHtml = applySsrHeadToHtml(templateHtml, fakeReq, getDb());
    assert.ok(blueprintHtml.includes('data-theme="modular-blueprint"'));
    assert.ok(blueprintHtml.includes('data-theme-mode="light"'));
    assert.ok(blueprintHtml.includes('data-hero-mode="dark"'));
    assert.ok(blueprintHtml.includes('--bg-canvas:#E8ECF0'));
    assert.ok(blueprintHtml.includes('--bg-hero:#071426'));
    assert.ok(blueprintHtml.includes('--border-hairline:#B6C5D8'));
    assert.ok(blueprintHtml.includes('--status-danger-ink:#B91C1C'));
    assert.ok(blueprintHtml.includes('--hero-grid-opacity:1'));
    assert.ok(blueprintHtml.includes('--brand-primary:#EAB308'));
    assert.ok(blueprintHtml.includes('--on-primary:#0B1220'));
    assert.ok(blueprintHtml.includes('"@type":"FAQPage"'));

    const blueprintBoot = await fetch(`${baseUrl}/api/storefront/bootstrap`).then((r) => r.json());
    assert.equal(blueprintBoot.activeTheme.themeKey, 'modular-blueprint');
    const blueprintCurrencies = (blueprintBoot.currencies as Array<{ code: string; isActive: boolean }>)
      .filter((c) => c.isActive)
      .map((c) => c.code);
    assert.ok(blueprintCurrencies.includes('USD'));
    assert.ok(blueprintCurrencies.includes('GBP'));
    assert.ok(blueprintCurrencies.includes('KES'));

    // 6. Switch to Warm Creator & Workspace and verify warm oat/espresso SSR tokens, generous radii, FAQs, and USD/GBP/KES
    const switchWarm = await fetch(`${baseUrl}/api/admin/themes/activate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ themeKey: 'warm-creator' }),
    });
    assert.equal(switchWarm.status, 200);

    const warmHtml = applySsrHeadToHtml(templateHtml, fakeReq, getDb());
    assert.ok(warmHtml.includes('data-theme="warm-creator"'));
    assert.ok(warmHtml.includes('data-theme-mode="light"'));
    assert.ok(warmHtml.includes('data-hero-mode="dark"'));
    assert.ok(warmHtml.includes('--bg-canvas:#F4EFE6'));
    assert.ok(warmHtml.includes('--bg-hero:#1C1612'));
    assert.ok(warmHtml.includes('--radius-card:1rem'));
    assert.ok(warmHtml.includes('--hero-grid-opacity:0'));
    assert.ok(warmHtml.includes('--brand-primary:#EAB308'));
    assert.ok(warmHtml.includes('--on-primary:#0B1220'));
    assert.ok(warmHtml.includes('"@type":"FAQPage"'));

    const warmBoot = await fetch(`${baseUrl}/api/storefront/bootstrap`).then((r) => r.json());
    assert.equal(warmBoot.activeTheme.themeKey, 'warm-creator');
    const warmCurrencies = (warmBoot.currencies as Array<{ code: string; isActive: boolean }>)
      .filter((c) => c.isActive)
      .map((c) => c.code);
    assert.ok(warmCurrencies.includes('USD'));
    assert.ok(warmCurrencies.includes('GBP'));
    assert.ok(warmCurrencies.includes('KES'));
    assert.ok(Array.isArray(warmBoot.storefrontFaqs) && warmBoot.storefrontFaqs.length > 0);

    // 7. Switch to Compact Mobile-First Express and verify compact SSR tokens, bright hex contrast, FAQs, and USD/GBP/KES
    const switchExpress = await fetch(`${baseUrl}/api/admin/themes/activate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ themeKey: 'mobile-express' }),
    });
    assert.equal(switchExpress.status, 200);

    const expressHtml = applySsrHeadToHtml(templateHtml, fakeReq, getDb());
    assert.ok(expressHtml.includes('data-theme="mobile-express"'));
    assert.ok(expressHtml.includes('data-theme-mode="light"'));
    assert.ok(expressHtml.includes('data-hero-mode="dark"'));
    assert.ok(expressHtml.includes('--bg-canvas:#FFFFFF'));
    assert.ok(expressHtml.includes('--bg-hero:#0B111E'));
    assert.ok(expressHtml.includes('--section-py:2rem'));
    assert.ok(expressHtml.includes('--grid-gap:1rem'));
    assert.ok(expressHtml.includes('--hero-grid-opacity:0'));
    assert.ok(expressHtml.includes('--hero-ambient-opacity:0.58'));
    assert.ok(expressHtml.includes('--brand-primary:#EAB308'));
    assert.ok(expressHtml.includes('--on-primary:#0B1220'));
    assert.ok(expressHtml.includes('"@type":"FAQPage"'));

    const expressBoot = await fetch(`${baseUrl}/api/storefront/bootstrap`).then((r) => r.json());
    assert.equal(expressBoot.activeTheme.themeKey, 'mobile-express');
    const expressCurrencies = (expressBoot.currencies as Array<{ code: string; isActive: boolean }>)
      .filter((c) => c.isActive)
      .map((c) => c.code);
    assert.ok(expressCurrencies.includes('USD'));
    assert.ok(expressCurrencies.includes('GBP'));
    assert.ok(expressCurrencies.includes('KES'));
    assert.ok(Array.isArray(expressBoot.storefrontFaqs) && expressBoot.storefrontFaqs.length > 0);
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
