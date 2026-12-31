import assert from 'node:assert/strict';
import test from 'node:test';
import { createApiApp } from './app';
import { getDb, resetRepositoryForTesting, saveDb } from './store';

function resetPhase8Env(): void {
  process.env.APP_MODE = 'demo';
  process.env.STORAGE_ADAPTER = 'memory';
  process.env.PAYMENT_PROVIDER = 'manual_demo';
  process.env.EMAIL_PROVIDER = 'console';
  process.env.SESSION_SECRET = 'phase8-test-session-secret-0123456789abcdef0123456789';
  process.env.ADMIN_PASSCODE = 'Phase8Admin!2026';
}

test('SEO & discoverability: per-product meta, canonical, og:type=product, live stock JSON-LD, breadcrumbs, robots exclusions, HTTP 404s, and dynamic sitemap', async () => {
  resetPhase8Env();
  await resetRepositoryForTesting();
  const app = createApiApp({ enableSsrHtml: true });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const addr = server.address();
  assert(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const db = getDb();
    const activeProduct = db.products.find((p) => p.isActive && p.stockQty > 0);
    assert(activeProduct, 'Expected at least one active in-stock seed product');

    // 1. Dynamic per-product SSR metadata, og:type=product, canonical, BreadcrumbList, Product Offer
    const prodRes = await fetch(`${baseUrl}/products/${activeProduct.slug}`);
    assert.equal(prodRes.status, 200);
    const prodHtml = await prodRes.text();
    assert.match(prodHtml, /<meta property="og:type" content="product" \/>/);
    assert.match(prodHtml, new RegExp(`<link rel="canonical" href="[^"]*/products/${activeProduct.slug}" />`));
    assert.match(prodHtml, /"@type":"BreadcrumbList"/);
    assert.match(prodHtml, /"@type":"Product"/);
    assert.match(prodHtml, new RegExp(`"price":"${activeProduct.salePriceUsd ?? activeProduct.priceUsd}"`));
    assert.match(prodHtml, /"availability":"https:\/\/schema\.org\/InStock"/);
    assert.match(prodHtml, /"itemCondition":"https:\/\/schema\.org\/NewCondition"/);
    assert.doesNotMatch(prodHtml, /content="noindex, nofollow"/);

    // 2. Dynamic sitemap reflects live catalog additions and omits inactive products
    const inactiveSlug = 'phase8-hidden-test-item';
    db.products.push({
      ...activeProduct,
      sku: 'SB-P8-HIDDEN',
      slug: inactiveSlug,
      name: 'Hidden Test Item',
      isActive: false,
    });
    saveDb(db);
    const sitemapRes = await fetch(`${baseUrl}/sitemap.xml`);
    assert.equal(sitemapRes.status, 200);
    const sitemapXml = await sitemapRes.text();
    assert.match(sitemapXml, new RegExp(`/products/${activeProduct.slug}</loc>`));
    assert.match(sitemapXml, /<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
    assert.doesNotMatch(sitemapXml, new RegExp(inactiveSlug));

    // 3. Robots.txt excludes admin, account, track, cart, and private API routes
    const robotsRes = await fetch(`${baseUrl}/robots.txt`);
    assert.equal(robotsRes.status, 200);
    const robotsTxt = await robotsRes.text();
    for (const disallowed of ['/admin', '/account', '/track', '/cart', '/api/admin', '/api/account', '/api/auth', '/api/orders']) {
      assert(robotsTxt.includes(`Disallow: ${disallowed}`), `robots.txt missing Disallow: ${disallowed}`);
    }
    assert.match(robotsTxt, /Sitemap: .*\/sitemap\.xml/);

    // 4. Private/utility routes serve noindex, nofollow
    for (const privatePath of ['/admin', '/admin/demo', '/account', '/track']) {
      const privRes = await fetch(`${baseUrl}${privatePath}`);
      assert.equal(privRes.status, 200, `${privatePath} should serve SPA HTML with 200`);
      const privHtml = await privRes.text();
      assert.match(privHtml, /<meta name="robots" content="noindex, nofollow" \/>/, `${privatePath} must be noindex`);
    }

    // 5. Genuine HTTP 404s for missing products, bundles, categories, policies, and unknown routes
    for (const missingPath of [
      '/products/does-not-exist-phase8',
      '/builds/does-not-exist-phase8',
      '/categories/does-not-exist-phase8',
      '/policies/does-not-exist-phase8',
      '/completely-unknown-route-phase8',
    ]) {
      const missRes = await fetch(`${baseUrl}${missingPath}`);
      assert.equal(missRes.status, 404, `Expected HTTP 404 for ${missingPath}`);
      const missHtml = await missRes.text();
      assert.match(missHtml, /<meta name="robots" content="noindex, nofollow" \/>/);
    }
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
});
