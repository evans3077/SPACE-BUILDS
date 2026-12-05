import type { Request } from 'express';
import { escapeHtml } from './security';
import { getActiveTheme, type SpaceBuildsDatabase } from './store';

function getBaseUrl(req: Request): string {
  if (process.env.APP_URL) {
    return process.env.APP_URL.replace(/\/+$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0] || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0] || req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

export function buildSsrHeadTags(req: Request, db: SpaceBuildsDatabase): string {
  const baseUrl = getBaseUrl(req);
  const reqPath = req.path || '/';
  const storeName = db.storeProfile.storeName || 'Space Builds';
  const activeTheme = getActiveTheme(db);

  let title = `${storeName} — Custom PCs, Workstations, Laptops & Electronics`;
  let description = db.storeProfile.aboutText.slice(0, 158);
  let canonical = `${baseUrl}${reqPath === '/' ? '' : reqPath}`;
  const jsonLdBlocks: Record<string, unknown>[] = [
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: storeName,
      url: baseUrl,
      email: db.storeProfile.supportEmail,
      telephone: db.storeProfile.supportPhone,
      address: {
        '@type': 'PostalAddress',
        streetAddress: db.storeProfile.physicalAddress,
        addressLocality: db.storeProfile.city,
        addressCountry: db.storeProfile.country,
      },
    },
  ];

  const buildMatch = reqPath.match(/^\/builds\/([^/]+)$/);
  const prodMatch = reqPath.match(/^\/products\/([^/]+)$/);

  if (buildMatch) {
    const build = db.builds.find((b) => b.slug === buildMatch[1] && b.isActive);
    if (build) {
      title = build.seo.title;
      description = build.seo.description;
      canonical = `${baseUrl}${build.seo.canonicalPath}`;
      jsonLdBlocks.push({
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: build.name,
        description: build.geoSummary,
        url: canonical,
        numberOfItems: build.slots.length,
      });
      if (build.aeoFaqs.length > 0) {
        jsonLdBlocks.push({
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: build.aeoFaqs.map((faq) => ({
            '@type': 'Question',
            name: faq.question,
            acceptedAnswer: { '@type': 'Answer', text: faq.answer },
          })),
        });
      }
    }
  } else if (prodMatch) {
    const prod = db.products.find(
      (p) => (p.slug === prodMatch[1] || p.sku === prodMatch[1]) && p.isActive
    );
    if (prod) {
      title = prod.seo.title;
      description = prod.seo.description;
      canonical = `${baseUrl}${prod.seo.canonicalPath}`;
      jsonLdBlocks.push({
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: prod.name,
        sku: prod.sku,
        brand: { '@type': 'Brand', name: prod.brand },
        description: prod.geoSummary,
        offers: {
          '@type': 'Offer',
          priceCurrency: 'USD',
          price: String(prod.salePriceUsd ?? prod.priceUsd),
          availability: prod.stockQty > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
          url: canonical,
        },
      });
      if (prod.aeoFaqs.length > 0) {
        jsonLdBlocks.push({
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: prod.aeoFaqs.map((faq) => ({
            '@type': 'Question',
            name: faq.question,
            acceptedAnswer: { '@type': 'Answer', text: faq.answer },
          })),
        });
      }
    }
  }

  const tags: string[] = [
    `<link rel="canonical" href="${escapeHtml(canonical)}" />`,
    `<meta property="og:url" content="${escapeHtml(canonical)}" />`,
    `<meta name="theme-active" content="${escapeHtml(activeTheme.themeKey)}" />`,
  ];

  if (db.analytics.googleSearchConsoleMeta.trim()) {
    tags.push(
      `<meta name="google-site-verification" content="${escapeHtml(db.analytics.googleSearchConsoleMeta.trim())}" />`
    );
  }
  if (db.analytics.bingSearchConsoleMeta.trim()) {
    tags.push(
      `<meta name="msvalidate.01" content="${escapeHtml(db.analytics.bingSearchConsoleMeta.trim())}" />`
    );
  }

  for (const block of jsonLdBlocks) {
    const safeJson = JSON.stringify(block).replace(/</g, '\\u003c');
    tags.push(`<script type="application/ld+json">${safeJson}</script>`);
  }

  // Also inject dynamic title/description override comment marker cleanly
  tags.unshift(
    `<meta name="spacebuilds:seo-title" content="${escapeHtml(title)}" />`,
    `<meta name="spacebuilds:seo-description" content="${escapeHtml(description)}" />`
  );

  return tags.join('\n    ');
}

export function buildSitemapXml(req: Request, db: SpaceBuildsDatabase): string {
  const baseUrl = getBaseUrl(req);
  const urls: string[] = [
    `${baseUrl}/`,
    `${baseUrl}/shop`,
    ...db.builds.filter((b) => b.isActive).map((b) => `${baseUrl}/builds/${b.slug}`),
    ...db.products.filter((p) => p.isActive).map((p) => `${baseUrl}/products/${p.slug}`),
    ...db.legalDocuments.map((l) => `${baseUrl}/policies/${l.slug}`),
  ];

  const items = urls
    .map((u) => `  <url><loc>${escapeHtml(u)}</loc><changefreq>weekly</changefreq></url>`)
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items}\n</urlset>`;
}

export function buildRobotsTxt(req: Request): string {
  const baseUrl = getBaseUrl(req);
  return `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/admin\n\nSitemap: ${baseUrl}/sitemap.xml\n`;
}
