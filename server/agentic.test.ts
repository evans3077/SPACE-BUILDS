import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Request } from 'express';

process.env.NODE_ENV = 'test';
process.env.VERCEL = '1';
process.env.STORAGE_ADAPTER = 'memory';
process.env.SESSION_SECRET = 'agentic-test-session-secret-0123456789abcdef';
delete process.env.APP_URL;
delete process.env.SITE_URL;

test('Agentic endpoints (/llms.txt, /.well-known/ard.json) and SSR head tags conform to standards', async () => {
  const { createApiApp } = await import('./app');
  const { applySsrHeadToHtml, resolveTrustedBaseUrl } = await import('./seo');
  const { createInitialSeedDatabase, getDb, normalizeLoadedDatabase } = await import('./store');

  const app = createApiApp();
  const server = await new Promise<import('node:http').Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const addr = server.address();
    assert.ok(addr && typeof addr === 'object');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    // 1. /llms.txt check
    const llmsRes = await fetch(`${baseUrl}/llms.txt`);
    assert.equal(llmsRes.status, 200);
    assert.match(llmsRes.headers.get('content-type') || '', /^text\/plain/i);
    assert.equal(llmsRes.headers.get('access-control-allow-origin'), '*');
    const llmsBody = await llmsRes.text();
    assert.ok(llmsBody.startsWith('# Space Builds'), 'llms.txt must start with H1 header');
    assert.match(llmsBody, /^>\s+.+/m, 'llms.txt must include summary blockquote');
    assert.match(llmsBody, /\[[^\]]+\]\(https?:\/\/[^)]+\/shop\)/);
    assert.match(llmsBody, /\[[^\]]+\]\(https?:\/\/[^)]+\/builds\/ai-workforce\)/);
    assert.match(llmsBody, /\[[^\]]+\]\(https?:\/\/[^)]+\/community\)/);
    assert.match(llmsBody, /\[[^\]]+\]\(https?:\/\/[^)]+\/track\)/);
    assert.match(llmsBody, /\/\.well-known\/ard\.json/);

    // 2. /.well-known/ard.json check
    const ardRes = await fetch(`${baseUrl}/.well-known/ard.json`);
    assert.equal(ardRes.status, 200);
    assert.match(ardRes.headers.get('content-type') || '', /^application\/json/i);
    assert.equal(ardRes.headers.get('access-control-allow-origin'), '*');
    const ardJson = (await ardRes.json()) as {
      schema_version: string;
      name: string;
      url: string;
      llms_txt: string;
      sitemap: string;
      capabilities: string[];
      endpoints: Record<string, unknown>;
      actions: Array<{ name: string; endpoint: string }>;
      featured_builds: Array<{ slug: string }>;
      categories: Array<{ slug: string }>;
    };
    assert.equal(ardJson.schema_version, '1.0');
    assert.equal(ardJson.name, 'Space Builds');
    assert.ok(ardJson.llms_txt.endsWith('/llms.txt'));
    assert.ok(ardJson.sitemap.endsWith('/sitemap.xml'));
    assert.ok(ardJson.capabilities.includes('webmcp'));
    assert.ok(ardJson.endpoints.catalog_search);
    assert.ok(ardJson.endpoints.order_tracking);
    assert.ok(ardJson.actions.some((a) => a.name === 'search_hardware_catalog'));
    assert.ok(ardJson.actions.some((a) => a.name === 'inspect_custom_build'));
    assert.ok(ardJson.actions.some((a) => a.name === 'track_customer_order'));
    assert.ok(ardJson.featured_builds.length >= 1);
    assert.ok(ardJson.categories.length >= 1);

    // 3. SSR head injection + deduplication + trusted host resolution
    const indexHtml = fs.readFileSync('index.html', 'utf-8');
    const mockReq = {
      originalUrl: '/',
      path: '/',
      protocol: 'https',
      headers: { 'x-forwarded-host': 'spacebuilds.vercel.app', 'x-forwarded-proto': 'https' },
      get: (h: string) => (h.toLowerCase() === 'host' ? 'spacebuilds.vercel.app' : undefined),
    } as unknown as Request;
    assert.equal(resolveTrustedBaseUrl(mockReq), 'https://spacebuilds.vercel.app');

    const db = getDb();
    const ssrHtml = applySsrHeadToHtml(indexHtml, mockReq, db);
    assert.equal(
      (ssrHtml.match(/rel="ard"/g) || []).length,
      1,
      'SSR head should deduplicate ard discovery link'
    );
    assert.equal(
      (ssrHtml.match(/rel="llms-txt"/g) || []).length,
      1,
      'SSR head should deduplicate llms-txt discovery link'
    );
    assert.match(ssrHtml, /<style id="sb-ssr-theme-vars">/);
    assert.match(ssrHtml, /href="https:\/\/spacebuilds\.vercel\.app"/);

    // 4. Legacy product image path normalization (.png/.jpg/.avif -> .webp)
    const sampleDb = createInitialSeedDatabase();
    sampleDb.products[0].imageUrl = '/assets/products/sb-sys-001.png';
    sampleDb.products[1].imageUrl = '/assets/products/sb-sys-002.avif';
    sampleDb.products[2].imageUrl = 'https://cdn.example.com/custom-photo.png';
    const normalized = normalizeLoadedDatabase(sampleDb);
    assert.equal(normalized.products[0].imageUrl, '/assets/products/sb-sys-001.webp');
    assert.equal(normalized.products[1].imageUrl, '/assets/products/sb-sys-002.webp');
    assert.equal(normalized.products[2].imageUrl, 'https://cdn.example.com/custom-photo.png');

    // 5. Multi-brand catalog filtering (?brand=A,B and ?brand=A&brand=B)
    const allCatalogRes = await fetch(`${baseUrl}/api/catalog/products?limit=50`);
    assert.equal(allCatalogRes.status, 200);
    const allCatalog = (await allCatalogRes.json()) as {
      brands: string[];
      brandCounts: Record<string, number>;
    };
    assert.ok(allCatalog.brands.length >= 2, 'Catalog must contain at least 2 active brands');
    const [b1, b2] = allCatalog.brands;
    const expectedB1Count = allCatalog.brandCounts[b1] || 0;
    const expectedB2Count = allCatalog.brandCounts[b2] || 0;

    const commaBrandRes = await fetch(
      `${baseUrl}/api/catalog/products?limit=100&brand=${encodeURIComponent(`${b1},${b2}`)}`
    );
    assert.equal(commaBrandRes.status, 200);
    const commaBrandData = (await commaBrandRes.json()) as {
      totalCount: number;
      products: Array<{ brand: string }>;
      brandCounts: Record<string, number>;
    };
    assert.equal(commaBrandData.totalCount, expectedB1Count + expectedB2Count);
    assert.ok(
      commaBrandData.products.every((p) => p.brand === b1 || p.brand === b2),
      'All returned products must match one of the selected brands'
    );
    assert.equal(
      Object.keys(commaBrandData.brandCounts).length,
      Object.keys(allCatalog.brandCounts).length,
      'brandCounts facet totals should remain available across all active brands'
    );

    const repeatedBrandRes = await fetch(
      `${baseUrl}/api/catalog/products?limit=100&brand=${encodeURIComponent(b1)}&brand=${encodeURIComponent(b2)}`
    );
    assert.equal(repeatedBrandRes.status, 200);
    const repeatedBrandData = (await repeatedBrandRes.json()) as { totalCount: number };
    assert.equal(repeatedBrandData.totalCount, expectedB1Count + expectedB2Count);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
});
