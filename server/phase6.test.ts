import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { evaluateConfiguratorRules } from '../src/lib/configuratorRules';
import { createApiApp } from './app';
import { neutralizeCsvCell } from './csvCatalog';
import { resetRepositoryForTesting } from './store';
import { VERTICAL_PRESETS } from './verticalPresets';

const TEST_ADMIN_PASSCODE = 'Phase6Admin!2026';

function resetPhase6Env(mode: 'demo' | 'development' = 'development') {
  delete process.env.DATABASE_URL;
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_WEBHOOK_SECRET;
  delete process.env.ADMIN_REQUIRE_2FA;
  process.env.STORAGE_ADAPTER = 'memory';
  process.env.APP_MODE = mode;
  process.env.NODE_ENV = 'test';
  process.env.PAYMENT_PROVIDER = 'manual_demo';
  process.env.EMAIL_PROVIDER = 'console';
  process.env.APP_URL = 'http://127.0.0.1';
  process.env.ADMIN_PASSCODE = TEST_ADMIN_PASSCODE;
}

async function startTestServer(mode: 'demo' | 'development' = 'development') {
  resetPhase6Env(mode);
  await resetRepositoryForTesting();
  const app = createApiApp({ enableSsrHtml: false });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address();
  assert(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;
  return {
    baseUrl,
    async close() {
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
    },
  };
}

async function loginAdmin(baseUrl: string): Promise<string> {
  const res = await fetch(`${baseUrl}/api/admin/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode: TEST_ADMIN_PASSCODE }),
  });
  assert.equal(res.status, 200, `Expected admin login 200, got ${res.status}`);
  const body = (await res.json()) as { token?: string };
  assert(body.token, 'Expected admin bearer token');
  return body.token;
}

async function makeTestPngBase64(width = 1800, height = 900): Promise<string> {
  const buf = await sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 22, g: 108, b: 148, alpha: 1 },
    },
  })
    .png()
    .toBuffer();
  return `data:image/png;base64,${buf.toString('base64')}`;
}

test('white-label switch to Photography removes Space Builds & PC hardware defaults everywhere', async () => {
  const { baseUrl, close } = await startTestServer('development');
  try {
    const adminToken = await loginAdmin(baseUrl);
    const authHeaders = {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    };

    // Unauthenticated setup/media/csv endpoints must reject with 401
    for (const protectedPath of [
      '/api/admin/setup/status',
      '/api/admin/media',
      '/api/admin/catalog/csv/sample?kind=products',
    ]) {
      const unauth = await fetch(`${baseUrl}${protectedPath}`);
      assert.equal(unauth.status, 401, `${protectedPath} must require admin auth`);
    }

    // Apply photography preset with custom brand & prefix
    const applyRes = await fetch(`${baseUrl}/api/admin/setup/apply-vertical`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        verticalId: 'photography',
        storeName: 'Aperture Field Supply',
        supportEmail: 'hello@aperturefield.example',
        orderNumberPrefix: 'PH',
        catalogMode: 'preset',
      }),
    });
    assert.equal(applyRes.status, 200);
    const applyJson = (await applyRes.json()) as {
      applied: boolean;
      storeProfile: { storeName: string; orderNumberPrefix: string };
      productCount: number;
      buildCount: number;
    };
    assert.equal(applyJson.applied, true);
    assert.equal(applyJson.storeProfile.storeName, 'Aperture Field Supply');
    assert.equal(applyJson.storeProfile.orderNumberPrefix, 'PH');
    assert(applyJson.productCount > 0);
    assert(applyJson.buildCount > 0);

    // Check every storefront/discovery/email payload for zero stray Space Builds or PC defaults
    const [bootstrapText, homeText, llmsText, ardText, emailTemplatesText] = await Promise.all([
      fetch(`${baseUrl}/api/storefront/bootstrap`).then((r) => r.text()),
      fetch(`${baseUrl}/api/storefront/home`).then((r) => r.text()),
      fetch(`${baseUrl}/llms.txt`).then((r) => r.text()),
      fetch(`${baseUrl}/.well-known/ard.json`).then((r) => r.text()),
      fetch(`${baseUrl}/api/admin/email-templates`, { headers: authHeaders }).then((r) => r.text()),
    ]);

    const forbidden = [/space\s*builds/i, /\bRTX\b/i, /\bVRAM\b/i, /\bworkstation/i, /\bSB-/i];
    const payloads = [
      ['bootstrap', bootstrapText],
      ['home', homeText],
      ['llms.txt', llmsText],
      ['ard.json', ardText],
      ['email-templates', emailTemplatesText],
    ] as const;

    for (const [label, body] of payloads) {
      assert(body.includes('Aperture Field Supply'), `${label} should mention Aperture Field Supply`);
      for (const rx of forbidden) {
        assert.equal(
          rx.test(body),
          false,
          `${label} must not contain ${rx.source} after switching to Photography`
        );
      }
    }

    // Place a simulated checkout order and confirm PH- order number prefix
    const orderRes = await fetch(`${baseUrl}/api/orders/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Maya Lin',
        customerEmail: 'maya@aperturefield.example',
        shippingAddress: '100 Studio Lane, Portland, OR',
        shippingCountry: 'United States',
        quoteInput: {
          currency: 'USD',
          standaloneItems: [{ sku: 'PH-BODY-001', qty: 1 }],
          builds: [],
        },
      }),
    });
    assert.equal(orderRes.status, 201, `Expected order 201, got ${orderRes.status}: ${await orderRes.clone().text()}`);
    const orderJson = (await orderRes.json()) as { order: { orderNumber: string } };
    assert.match(orderJson.order.orderNumber, /^PH-\d{4}-\d+$/);

    // Check setup wizard status, purge demo, and complete wizard
    const presetsRes = await fetch(`${baseUrl}/api/admin/setup/presets`, { headers: authHeaders });
    assert.equal(presetsRes.status, 200);
    const presetsJson = (await presetsRes.json()) as { presets: Array<{ id: string }> };
    assert.equal(presetsJson.presets.length, 6);

    const statusRes = await fetch(`${baseUrl}/api/admin/setup/status`, { headers: authHeaders });
    assert.equal(statusRes.status, 200);
    const statusJson = (await statusRes.json()) as { checklist: Array<{ id: string }>; demoDataActive: boolean };
    assert.equal(statusJson.demoDataActive, true);
    assert(statusJson.checklist.some((c) => c.id === 'branding'));
    assert(statusJson.checklist.some((c) => c.id === 'stripe'));

    const purgeRes = await fetch(`${baseUrl}/api/admin/setup/purge-demo`, {
      method: 'POST',
      headers: authHeaders,
    });
    assert.equal(purgeRes.status, 200);
    const purgeJson = (await purgeRes.json()) as { purged: boolean; demoDataActive: boolean };
    assert.equal(purgeJson.purged, true);
    assert.equal(purgeJson.demoDataActive, false);

    const completeRes = await fetch(`${baseUrl}/api/admin/setup/complete`, {
      method: 'POST',
      headers: authHeaders,
    });
    assert.equal(completeRes.status, 200);
    const completeJson = (await completeRes.json()) as { setupWizardCompleted: boolean };
    assert.equal(completeJson.setupWizardCompleted, true);
  } finally {
    await close();
  }
});

test('media library optimizes PNG uploads to WebP + thumb, blocks SVG/spoofed files, manages product galleries, and cleans up on delete', async () => {
  const { baseUrl, close } = await startTestServer('development');
  try {
    const adminToken = await loginAdmin(baseUrl);
    const authHeaders = {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    };

    // Switch to photography so PH-BODY-001 exists
    await fetch(`${baseUrl}/api/admin/setup/apply-vertical`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ verticalId: 'photography', storeName: 'Aperture Field Supply', orderNumberPrefix: 'PH' }),
    });

    // Reject SVG uploads
    const svgBase64 = `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').toString('base64')}`;
    const svgRes = await fetch(`${baseUrl}/api/admin/media/upload`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ dataBase64: svgBase64, filename: 'bad.svg' }),
    });
    assert.equal(svgRes.status, 400);

    // Reject fake magic bytes claiming to be PNG
    const spoofRes = await fetch(`${baseUrl}/api/admin/media/upload`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        dataBase64: `data:image/png;base64,${Buffer.from('NOT_A_REAL_PNG_FILE').toString('base64')}`,
        filename: 'spoof.png',
      }),
    });
    assert.equal(spoofRes.status, 400);

    // Valid oversized PNG resizes to max 1600px WebP with thumbnail
    const pngBase64 = await makeTestPngBase64(1800, 900);
    const uploadRes1 = await fetch(`${baseUrl}/api/admin/media/upload`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ dataBase64: pngBase64, filename: 'camera-hero.png', altText: 'Front angle' }),
    });
    assert.equal(uploadRes1.status, 201);
    const { asset: asset1 } = (await uploadRes1.json()) as {
      asset: { id: string; url: string; thumbUrl: string; mimeType: string; width: number; height: number; altText: string };
    };
    assert.equal(asset1.mimeType, 'image/webp');
    assert.equal(asset1.width, 1600);
    assert.equal(asset1.height, 800);
    assert.equal(asset1.altText, 'Front angle');

    const uploadRes2 = await fetch(`${baseUrl}/api/admin/media/upload`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ dataBase64: pngBase64, filename: 'camera-back.png', altText: 'Rear controls' }),
    });
    assert.equal(uploadRes2.status, 201);
    const { asset: asset2 } = (await uploadRes2.json()) as {
      asset: { id: string; url: string; thumbUrl: string; altText: string };
    };

    // Public media serving includes WebP content-type and nosniff header
    const serveRes = await fetch(`${baseUrl}${asset1.url}`);
    assert.equal(serveRes.status, 200);
    assert.equal(serveRes.headers.get('content-type'), 'image/webp');
    assert.equal(serveRes.headers.get('x-content-type-options'), 'nosniff');

    const thumbRes = await fetch(`${baseUrl}${asset1.thumbUrl}`);
    assert.equal(thumbRes.status, 200);
    assert.equal(thumbRes.headers.get('content-type'), 'image/webp');

    // Update alt text
    const updateMeta = await fetch(`${baseUrl}/api/admin/media/${asset1.id}`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ altText: 'Updated front studio shot' }),
    });
    assert.equal(updateMeta.status, 200);
    const updatedMetaJson = (await updateMeta.json()) as { asset: { altText: string } };
    assert.equal(updatedMetaJson.asset.altText, 'Updated front studio shot');

    // Attach, reorder, and set primary image on PH-BODY-001
    const attachRes = await fetch(`${baseUrl}/api/admin/products/PH-BODY-001/images`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        images: [
          { mediaId: asset2.id, url: asset2.url, thumbUrl: asset2.thumbUrl, alt: 'Rear controls', sortOrder: 0, isPrimary: false },
          { mediaId: asset1.id, url: asset1.url, thumbUrl: asset1.thumbUrl, alt: 'Updated front studio shot', sortOrder: 1, isPrimary: true },
        ],
      }),
    });
    assert.equal(attachRes.status, 200);
    const attachJson = (await attachRes.json()) as {
      product: { imageUrl?: string; images?: Array<{ mediaId?: string; isPrimary?: boolean }> };
    };
    assert.equal(attachJson.product.imageUrl, asset1.url);
    assert.equal(attachJson.product.images?.length, 2);

    // Delete asset1 and confirm it detaches cleanly from PH-BODY-001
    const deleteRes = await fetch(`${baseUrl}/api/admin/media/${asset1.id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    assert.equal(deleteRes.status, 200);
    const deleteJson = (await deleteRes.json()) as { deleted: boolean; detachedProducts: number };
    assert.equal(deleteJson.deleted, true);
    assert.equal(deleteJson.detachedProducts, 1);

    const checkServed = await fetch(`${baseUrl}${asset1.url}`);
    assert.equal(checkServed.status, 404);
  } finally {
    await close();
  }
});

test('CSV import/export neutralizes spreadsheet formulas, reports row errors, and supports all 4 import kinds', async () => {
  // Direct unit check on formula neutralization
  assert.equal(neutralizeCsvCell('=CMD|\' /C calc\'!A0'), '\'=CMD|\' /C calc\'!A0');
  assert.equal(neutralizeCsvCell('+1+1'), '\'+1+1');
  assert.equal(neutralizeCsvCell('Normal Product'), 'Normal Product');

  const { baseUrl, close } = await startTestServer('development');
  try {
    const adminToken = await loginAdmin(baseUrl);
    const authHeaders = {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    };

    // Sample download works
    const sampleRes = await fetch(`${baseUrl}/api/admin/catalog/csv/sample?kind=products`, { headers: authHeaders });
    assert.equal(sampleRes.status, 200);
    const sampleText = await sampleRes.text();
    assert(sampleText.includes('sku,name,brand'));

    // Preview detects row-specific validation errors & blocks import with 422
    const badCsv = [
      'sku,name,brand,category,swap_group,price_usd,stock_qty',
      'CSV-BAD-1,,BrandX,Lenses,camera_lens,-50,3',
    ].join('\n');
    const previewBad = await fetch(`${baseUrl}/api/admin/catalog/csv/preview`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ kind: 'products', csvText: badCsv }),
    });
    assert.equal(previewBad.status, 200);
    const previewBadJson = (await previewBad.json()) as { errorCount: number; errors: Array<{ rowNumber: number }> };
    assert(previewBadJson.errorCount >= 2);
    assert(previewBadJson.errors.every((e) => e.rowNumber === 2));

    const blockedImport = await fetch(`${baseUrl}/api/admin/catalog/csv/import`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ kind: 'products', csvText: badCsv }),
    });
    assert.equal(blockedImport.status, 422);

    // Valid import for products (including formula-like name to verify export neutralization)
    const validProductCsv = [
      'sku,name,brand,category,subcategory,swap_group,price_usd,stock_qty,is_active,compatibility_tags',
      'CSV-PROD-1,=FormulaLens 50mm,OpticLab,Lenses,Primes,camera_lens,599,12,true,mount:rf',
    ].join('\n');
    const importProd = await fetch(`${baseUrl}/api/admin/catalog/csv/import`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ kind: 'products', csvText: validProductCsv }),
    });
    assert.equal(importProd.status, 200);

    const exportProd = await fetch(`${baseUrl}/api/admin/catalog/csv/export?kind=products`, { headers: authHeaders });
    assert.equal(exportProd.status, 200);
    const exportedText = await exportProd.text();
    assert(exportedText.includes("'=FormulaLens 50mm"), 'Export must neutralize leading = formulas');

    // Valid import for categories
    const catCsv = 'slug,name\ntripods,Tripods & Support';
    const importCat = await fetch(`${baseUrl}/api/admin/catalog/csv/import`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ kind: 'categories', csvText: catCsv }),
    });
    assert.equal(importCat.status, 200);

    // Valid import for compatibility_groups
    const groupCsv = 'id,label,zone,description\ncamera_mount,Lens Mount,compute,Bayonet mount compatibility';
    const importGroup = await fetch(`${baseUrl}/api/admin/catalog/csv/import`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ kind: 'compatibility_groups', csvText: groupCsv }),
    });
    assert.equal(importGroup.status, 200);

    // Valid bulk_updates
    const bulkCsv = 'sku,price_usd,sale_price_usd,stock_qty,is_active\nCSV-PROD-1,549,499,25,true';
    const importBulk = await fetch(`${baseUrl}/api/admin/catalog/csv/import`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ kind: 'bulk_updates', csvText: bulkCsv }),
    });
    assert.equal(importBulk.status, 200);
  } finally {
    await close();
  }
});

test('generic configurator rule engine enforces required slots, min/max qty, mutual exclusion, tag match, and group qty cap', async () => {
  const photoPreset = VERTICAL_PRESETS.photography;
  const weddingKit = photoPreset.sampleBuilds[0];
  const productsBySku = new Map(photoPreset.sampleProducts.map((p) => [p.sku, p]));

  // 1. Valid RF body + RF lens + 1 strobe
  const validRes = evaluateConfiguratorRules(
    weddingKit,
    [
      { slotId: 'photo-slot-body', sku: 'PH-BODY-001', qty: 1, included: true },
      { slotId: 'photo-slot-lens', sku: 'PH-LENS-001', qty: 1, included: true },
      { slotId: 'photo-slot-strobe', sku: 'PH-STRB-001', qty: 1, included: true },
    ],
    productsBySku
  );
  assert.equal(validRes.valid, true);
  assert.equal(validRes.violations.length, 0);

  // 2. Missing required lens slot
  const missingReq = evaluateConfiguratorRules(
    weddingKit,
    [{ slotId: 'photo-slot-body', sku: 'PH-BODY-001', qty: 1, included: true }],
    productsBySku
  );
  assert.equal(missingReq.valid, false);
  assert(missingReq.violations.some((v) => v.code === 'REQUIRED_SLOT_MISSING'));

  // 3. Exceeds maxQty on lens slot (max 2)
  const overMax = evaluateConfiguratorRules(
    weddingKit,
    [
      { slotId: 'photo-slot-body', sku: 'PH-BODY-001', qty: 1, included: true },
      { slotId: 'photo-slot-lens', sku: 'PH-LENS-001', qty: 3, included: true },
    ],
    productsBySku
  );
  assert.equal(overMax.valid, false);
  assert(overMax.violations.some((v) => v.code === 'QTY_ABOVE_MAX'));

  // 4. Mutually exclusive strobe + continuous LED + group total qty > 2
  const mutexAndGroupCap = evaluateConfiguratorRules(
    weddingKit,
    [
      { slotId: 'photo-slot-body', sku: 'PH-BODY-001', qty: 1, included: true },
      { slotId: 'photo-slot-lens', sku: 'PH-LENS-001', qty: 1, included: true },
      { slotId: 'photo-slot-strobe', sku: 'PH-STRB-001', qty: 2, included: true },
      { slotId: 'photo-slot-led', sku: 'PH-LED-001', qty: 1, included: true },
    ],
    productsBySku
  );
  assert.equal(mutexAndGroupCap.valid, false);
  assert(mutexAndGroupCap.violations.some((v) => v.code === 'MUTUALLY_EXCLUSIVE_SLOTS'));
  assert(mutexAndGroupCap.violations.some((v) => v.code === 'GROUP_MAX_QTY_EXCEEDED'));

  // 5. Server endpoint validates mount tag compatibility (RF body + E lens fails; E body + E lens passes)
  const { baseUrl, close } = await startTestServer('development');
  try {
    const adminToken = await loginAdmin(baseUrl);
    await fetch(`${baseUrl}/api/admin/setup/apply-vertical`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ verticalId: 'photography', storeName: 'Aperture Field Supply', orderNumberPrefix: 'PH' }),
    });

    const mismatchRes = await fetch(`${baseUrl}/api/builds/wedding-photography-kit/validate-config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: [
          { slotId: 'photo-slot-body', sku: 'PH-BODY-001', qty: 1, included: true }, // mount:rf
          { slotId: 'photo-slot-lens', sku: 'PH-LENS-002', qty: 1, included: true }, // mount:e
        ],
      }),
    });
    assert.equal(mismatchRes.status, 422);
    const mismatchJson = (await mismatchRes.json()) as { valid: boolean; violations: Array<{ code: string }> };
    assert.equal(mismatchJson.valid, false);
    assert(mismatchJson.violations.some((v) => v.code === 'TAG_MISMATCH'));

    const matchRes = await fetch(`${baseUrl}/api/builds/wedding-photography-kit/validate-config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: [
          { slotId: 'photo-slot-body', sku: 'PH-BODY-002', qty: 1, included: true }, // mount:e
          { slotId: 'photo-slot-lens', sku: 'PH-LENS-002', qty: 1, included: true }, // mount:e
        ],
      }),
    });
    assert.equal(matchRes.status, 200);
    const matchJson = (await matchRes.json()) as { valid: boolean };
    assert.equal(matchJson.valid, true);
  } finally {
    await close();
  }
});
