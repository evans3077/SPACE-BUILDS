import type { Request } from 'express';
import { storeConfig } from '../src/config/store.config';
import { sortActiveStorefrontFaqs } from '../src/lib/storefrontFaqs';
import { resolveBrandColorTokens } from '../src/lib/themePresets';
import { escapeHtml } from './security';
import { getActiveTheme, getCategorySummaries, type SpaceBuildsDatabase } from './store';

function isValidHostnameWithOptionalPort(host: string): boolean {
  return /^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(host) && !host.includes('..');
}

function normalizeHostCandidate(raw?: string): string {
  if (!raw) return '';
  const first = raw.split(',')[0].trim();
  if (!isValidHostnameWithOptionalPort(first)) return '';
  return first.toLowerCase();
}

export function resolveTrustedBaseUrl(req: Request): string {
  const configuredAppUrl = (process.env.APP_URL || process.env.SITE_URL || '').trim().replace(/\/+$/, '');
  if (configuredAppUrl) {
    return configuredAppUrl;
  }

  const trustedHosts = new Set<string>([
    'localhost',
    '127.0.0.1',
    'localhost:3000',
    '127.0.0.1:3000',
    'spacebuilds.vercel.app',
  ]);
  const vercelUrl = (process.env.VERCEL_URL || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  if (vercelUrl && isValidHostnameWithOptionalPort(vercelUrl)) {
    trustedHosts.add(vercelUrl.toLowerCase());
  }

  const extraHosts = [
    ...(process.env.TRUSTED_HOSTS || '').split(','),
    ...(process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((o) => o.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '')),
  ];
  for (const h of extraHosts) {
    const clean = normalizeHostCandidate(h);
    if (clean) trustedHosts.add(clean);
  }

  const rawProto = ((req.headers['x-forwarded-proto'] as string) || req.protocol || 'http')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const proto = rawProto === 'https' ? 'https' : 'http';

  const forwardedHost = normalizeHostCandidate(req.headers['x-forwarded-host'] as string | undefined);
  const directHost = normalizeHostCandidate(req.get('host'));
  const candidate = forwardedHost || directHost;
  const candidateHostname = candidate.split(':')[0];

  if (candidate && (trustedHosts.has(candidate) || trustedHosts.has(candidateHostname))) {
    return `${proto}://${candidate}`;
  }

  if (vercelUrl && isValidHostnameWithOptionalPort(vercelUrl)) {
    return `https://${vercelUrl}`;
  }

  return 'http://localhost:3000';
}

function getBaseUrl(req: Request): string {
  return resolveTrustedBaseUrl(req);
}

function resolveAbsoluteAssetUrl(baseUrl: string, assetPath: string): string {
  if (!assetPath) return `${baseUrl}${storeConfig.seo.defaultOgImagePath}`;
  if (assetPath.startsWith('http://') || assetPath.startsWith('https://')) return assetPath;
  return `${baseUrl}${assetPath.startsWith('/') ? '' : '/'}${assetPath}`;
}

function buildRouteHeadModel(
  req: Request,
  db: SpaceBuildsDatabase,
  inventoryMap?: Map<string, { onHandQty: number; reservedQty: number }>
) {
  const baseUrl = getBaseUrl(req);
  const reqPath = (req.originalUrl || req.path || '/').split('?')[0] || '/';
  const storeName = db.storeProfile.storeName || storeConfig.identity.storeName;
  const activeTheme = getActiveTheme(db);

  const terms = db.storeProfile.terminology || storeConfig.terminology;
  let title = `${storeName} — ${db.storeProfile.tagline || storeConfig.identity.tagline}`;
  let description = (
    db.storeProfile.aboutText ||
    db.storeProfile.seoDefaultDescription ||
    storeConfig.seo.defaultDescription
  ).slice(0, 158);
  let canonical = `${baseUrl}${reqPath === '/' ? '' : reqPath}`;
  let ogType: 'website' | 'product' = 'website';
  let httpStatus: 200 | 404 = 200;
  let isNoIndex =
    reqPath === '/admin' ||
    reqPath.startsWith('/admin/') ||
    reqPath === '/account' ||
    reqPath.startsWith('/account/') ||
    reqPath === '/track' ||
    reqPath.startsWith('/track/') ||
    reqPath === '/cart';
  const effectiveLogo = db.storeProfile.logoUrl || storeConfig.identity.logoUrl;
  let ogImage = resolveAbsoluteAssetUrl(baseUrl, db.storeProfile.logoUrl || storeConfig.seo.defaultOgImagePath);
  const confirmedSocialUrls = (db.socialAccounts || [])
    .filter((s) => s.isConfirmed && s.handleOrUrl.startsWith('http'))
    .map((s) => s.handleOrUrl);
  const sameAs = Array.from(new Set([...storeConfig.seo.sameAsUrls, ...confirmedSocialUrls]));

  const jsonLdBlocks: Record<string, unknown>[] = [
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: storeName,
      url: baseUrl,
      logo: resolveAbsoluteAssetUrl(baseUrl, effectiveLogo),
      ...(sameAs.length > 0 ? { sameAs } : {}),
      email: db.storeProfile.supportEmail || storeConfig.identity.supportEmail,
      telephone: db.storeProfile.supportPhone || storeConfig.identity.supportPhone,
      contactPoint: {
        '@type': 'ContactPoint',
        contactType: 'customer support',
        email: db.storeProfile.supportEmail || storeConfig.identity.supportEmail,
        telephone: db.storeProfile.supportPhone || storeConfig.identity.supportPhone,
      },
      address: {
        '@type': 'PostalAddress',
        streetAddress: db.storeProfile.physicalAddress || storeConfig.identity.physicalAddress,
        addressLocality: db.storeProfile.city || storeConfig.identity.city,
        addressCountry: db.storeProfile.country || storeConfig.identity.country,
      },
    },
  ];

  const buildMatch = reqPath.match(/^\/builds\/([^/]+)$/);
  const prodMatch = reqPath.match(/^\/products\/([^/]+)$/);
  const catMatch = reqPath.match(/^\/categories\/([^/]+)$/);
  const policyMatch = reqPath.match(/^\/policies\/([^/]+)$/);

  if (buildMatch) {
    const build = db.builds.find((b) => b.slug === buildMatch[1] && b.isActive);
    if (build) {
      title = build.seo.title;
      description = build.seo.description;
      canonical = `${baseUrl}${build.seo.canonicalPath}`;
      jsonLdBlocks.push(
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: storeName, item: baseUrl },
            { '@type': 'ListItem', position: 2, name: build.name, item: canonical },
          ],
        },
        {
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: build.name,
          description: build.geoSummary,
          url: canonical,
          numberOfItems: build.slots.length,
        }
      );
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
    } else {
      httpStatus = 404;
      isNoIndex = true;
      title = `Bundle Not Found | ${storeName}`;
      description = `The requested configuration does not exist or is no longer active at ${storeName}.`;
    }
  } else if (prodMatch) {
    const prod = db.products.find(
      (p) => (p.slug === prodMatch[1] || p.sku === prodMatch[1]) && p.isActive
    );
    if (prod) {
      ogType = 'product';
      title = prod.seo.title;
      description = prod.seo.description;
      canonical = `${baseUrl}${prod.seo.canonicalPath}`;
      if (prod.imageUrl) {
        ogImage = resolveAbsoluteAssetUrl(baseUrl, prod.imageUrl);
      }
      const inv = inventoryMap?.get(prod.sku.toUpperCase());
      const availableQty = inv
        ? Math.max(0, inv.onHandQty - inv.reservedQty)
        : Math.max(0, prod.stockQty);
      jsonLdBlocks.push(
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: storeName, item: baseUrl },
            { '@type': 'ListItem', position: 2, name: prod.category, item: `${baseUrl}/categories/${prod.categorySlug}` },
            { '@type': 'ListItem', position: 3, name: prod.name, item: canonical },
          ],
        },
        {
          '@context': 'https://schema.org',
          '@type': 'Product',
          name: prod.name,
          sku: prod.sku,
          ...(prod.imageUrl
            ? {
                image: prod.imageUrl.startsWith('http')
                  ? prod.imageUrl
                  : `${baseUrl}${prod.imageUrl}`,
              }
            : {}),
          brand: { '@type': 'Brand', name: prod.brand },
          description: prod.geoSummary,
          offers: {
            '@type': 'Offer',
            priceCurrency: 'USD',
            price: String(prod.salePriceUsd ?? prod.priceUsd),
            itemCondition: 'https://schema.org/NewCondition',
            availability: availableQty > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
            url: canonical,
          },
        }
      );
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
    } else {
      httpStatus = 404;
      isNoIndex = true;
      title = `Product Not Found | ${storeName}`;
      description = `The requested product does not exist or is no longer available at ${storeName}.`;
    }
  } else if (catMatch) {
    const categories = getCategorySummaries(db);
    const cat = categories.find((c) => c.slug === catMatch[1]);
    if (cat) {
      title = `${cat.name} | ${storeName}`;
      description = `Browse ${cat.name} (${cat.subcategories.join(', ')}) at ${storeName}.`;
      canonical = `${baseUrl}/categories/${cat.slug}`;
      jsonLdBlocks.push({
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: storeName, item: baseUrl },
          { '@type': 'ListItem', position: 2, name: cat.name, item: canonical },
        ],
      });
    } else {
      httpStatus = 404;
      isNoIndex = true;
      title = `Category Not Found | ${storeName}`;
      description = `The requested category does not exist at ${storeName}.`;
    }
  } else if (policyMatch) {
    const doc = db.legalDocuments.find((d) => d.slug === policyMatch[1]);
    if (doc) {
      title = `${doc.title} | ${storeName}`;
      description = `${doc.title} for ${storeName}.`;
      canonical = `${baseUrl}/policies/${doc.slug}`;
    } else {
      httpStatus = 404;
      isNoIndex = true;
      title = `Policy Not Found | ${storeName}`;
      description = `The requested policy page does not exist at ${storeName}.`;
    }
  } else if (reqPath === '/shop') {
    title = `${terms.catalogTitle} | ${storeName}`;
    description = `Browse ${terms.itemPlural.toLowerCase()}, curated ${terms.bundlePlural.toLowerCase()}, and accessories at ${storeName}.`;
  } else if (reqPath === '/community') {
    title = `${terms.communityTitle} | ${storeName}`;
    description = `Browse verified ${terms.bundlePlural.toLowerCase()} on ${storeName} and clone any configuration.`;
  } else if (
    reqPath !== '/' &&
    reqPath !== '/cart' &&
    reqPath !== '/track' &&
    !reqPath.startsWith('/track/') &&
    reqPath !== '/account' &&
    !reqPath.startsWith('/account/') &&
    reqPath !== '/admin' &&
    !reqPath.startsWith('/admin/') &&
    reqPath !== '/builds'
  ) {
    httpStatus = 404;
    isNoIndex = true;
    title = `Page Not Found | ${storeName}`;
    description = `The requested page could not be found on ${storeName}.`;
  }

  const activeStorefrontFaqs = sortActiveStorefrontFaqs(db.storefrontFaqs || []);
  if ((reqPath === '/' || reqPath === '/shop' || reqPath === '/community') && activeStorefrontFaqs.length > 0) {
    jsonLdBlocks.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: activeStorefrontFaqs.map((faq) => ({
        '@type': 'Question',
        name: faq.question,
        acceptedAnswer: { '@type': 'Answer', text: faq.answer },
      })),
    });
  }

  const tags: string[] = [
    ...(isNoIndex ? [`<meta name="robots" content="noindex, nofollow" />`] : []),
    `<link rel="canonical" href="${escapeHtml(canonical)}" />`,
    `<link rel="ard" type="application/json" href="/.well-known/ard.json" />`,
    `<link rel="llms-txt" type="text/plain" href="/llms.txt" />`,
    `<meta property="og:url" content="${escapeHtml(canonical)}" />`,
    `<meta property="og:image" content="${escapeHtml(ogImage)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:image" content="${escapeHtml(ogImage)}" />`,
    `<meta name="theme-active" content="${escapeHtml(activeTheme.themeKey)}" />`,
    ...(db.storeProfile.faviconUrl
      ? [`<link rel="icon" href="${escapeHtml(db.storeProfile.faviconUrl)}" />`]
      : []),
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

  const resolvedTheme = resolveBrandColorTokens(activeTheme.themeKey, db.brandColors);
  const inlineThemeCss = Object.entries(resolvedTheme.cssVars)
    .map(([k, v]) => `${k}:${v}`)
    .join(';');
  tags.push(`<style id="sb-ssr-theme-vars">:root{${inlineThemeCss}}</style>`);

  for (const block of jsonLdBlocks) {
    const safeJson = JSON.stringify(block).replace(/</g, '\\u003c');
    tags.push(`<script type="application/ld+json">${safeJson}</script>`);
  }

  return {
    title,
    description,
    canonical,
    ogType,
    httpStatus,
    isNoIndex,
    themeKey: resolvedTheme.themeKey,
    themeMode: resolvedTheme.mode,
    heroMode: resolvedTheme.heroMode,
    layoutVariant: resolvedTheme.layoutVariant,
    extraHeadTags: tags.join('\n    '),
  };
}

export function buildSsrHeadTags(req: Request, db: SpaceBuildsDatabase): string {
  return buildRouteHeadModel(req, db).extraHeadTags;
}

export function applySsrHeadToHtmlWithStatus(
  template: string,
  req: Request,
  db: SpaceBuildsDatabase,
  inventoryMap?: Map<string, { onHandQty: number; reservedQty: number }>
): { html: string; status: 200 | 404 } {
  const {
    title,
    description,
    ogType,
    httpStatus,
    themeKey,
    themeMode,
    heroMode,
    layoutVariant,
    extraHeadTags,
  } = buildRouteHeadModel(req, db, inventoryMap);
  const safeTitle = escapeHtml(title);
  const safeDesc = escapeHtml(description);

  const html = template
    .replace(/<link\s+rel="(?:ard|llms-txt)"[^>]*>\s*/gi, '')
    .replace(
      /<html\s+lang="([^"]*)"(?![^>]*data-theme=)/i,
      `<html lang="$1" data-theme="${escapeHtml(themeKey)}" data-theme-mode="${escapeHtml(themeMode)}" data-hero-mode="${escapeHtml(heroMode)}" data-layout-variant="${escapeHtml(layoutVariant)}"`
    )
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(
      /<meta\s+name="description"[\s\S]*?\/>/i,
      `<meta name="description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+property="og:type"[\s\S]*?\/>/i,
      `<meta property="og:type" content="${ogType}" />`
    )
    .replace(
      /<meta\s+property="og:title"[\s\S]*?\/>/i,
      `<meta property="og:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+property="og:description"[\s\S]*?\/>/i,
      `<meta property="og:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+name="twitter:title"[\s\S]*?\/>/i,
      `<meta name="twitter:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+name="twitter:description"[\s\S]*?\/>/i,
      `<meta name="twitter:description" content="${safeDesc}" />`
    )
    .replace('<!--SSR_HEAD-->', extraHeadTags);

  return { html, status: httpStatus };
}

export function applySsrHeadToHtml(template: string, req: Request, db: SpaceBuildsDatabase): string {
  return applySsrHeadToHtmlWithStatus(template, req, db).html;
}

export function buildSitemapXml(req: Request, db: SpaceBuildsDatabase): string {
  const baseUrl = getBaseUrl(req);
  const categories = getCategorySummaries(db);
  const today = new Date().toISOString().slice(0, 10);
  const entries: Array<{ loc: string; lastmod?: string; priority: string }> = [
    { loc: `${baseUrl}/`, lastmod: today, priority: '1.0' },
    { loc: `${baseUrl}/shop`, lastmod: today, priority: '0.9' },
    { loc: `${baseUrl}/community`, lastmod: today, priority: '0.7' },
    ...categories.map((c) => ({ loc: `${baseUrl}/categories/${c.slug}`, lastmod: today, priority: '0.8' })),
    ...db.builds
      .filter((b) => b.isActive)
      .map((b) => ({ loc: `${baseUrl}/builds/${b.slug}`, lastmod: today, priority: '0.9' })),
    ...db.products
      .filter((p) => p.isActive)
      .map((p) => ({ loc: `${baseUrl}/products/${p.slug}`, lastmod: today, priority: '0.8' })),
    ...db.legalDocuments.map((l) => ({
      loc: `${baseUrl}/policies/${l.slug}`,
      lastmod: (l.updatedAt || today).slice(0, 10),
      priority: '0.4',
    })),
  ];

  const items = entries
    .map(
      (e) =>
        `  <url><loc>${escapeHtml(e.loc)}</loc>${e.lastmod ? `<lastmod>${escapeHtml(e.lastmod)}</lastmod>` : ''}<changefreq>weekly</changefreq><priority>${e.priority}</priority></url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items}\n</urlset>`;
}

export function buildRobotsTxt(req: Request): string {
  const baseUrl = getBaseUrl(req);
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /account',
    'Disallow: /track',
    'Disallow: /cart',
    'Disallow: /api/admin',
    'Disallow: /api/account',
    'Disallow: /api/auth',
    'Disallow: /api/orders',
    '',
    `Sitemap: ${baseUrl}/sitemap.xml`,
    '',
  ].join('\n');
}

export function buildLlmsTxt(req: Request, db: SpaceBuildsDatabase): string {
  const baseUrl = getBaseUrl(req);
  const storeName = db.storeProfile.storeName || storeConfig.identity.storeName;
  const tagline = db.storeProfile.tagline || storeConfig.identity.tagline;
  const about = (
    db.storeProfile.aboutText ||
    db.storeProfile.seoDefaultDescription ||
    storeConfig.seo.defaultDescription
  )
    .replace(/\s+/g, ' ')
    .trim();
  const terms = db.storeProfile.terminology || storeConfig.terminology;
  const categories = getCategorySummaries(db);
  const activeBuilds = db.builds
    .filter((b) => b.isActive)
    .sort((a, b) => a.displayOrder - b.displayOrder);
  const currencies = db.currencies.filter((c) => c.isActive).map((c) => c.code);

  const lines: string[] = [
    `# ${storeName}`,
    '',
    `> ${tagline}. ${about} Multi-currency pricing supported (${currencies.join(', ') || 'USD, GBP, KES'}) with modular ${terms.bundlePlural.toLowerCase()} and live inventory.`,
    '',
    '## Storefront Navigation',
    `- [Storefront Home](${baseUrl}/): Featured ${terms.bundlePlural.toLowerCase()}, compatibility highlights, and curated ${terms.itemPlural.toLowerCase()}.`,
    `- [${terms.catalogTitle}](${baseUrl}/shop): Filterable catalog by category, brand, specs, stock availability, deals, and price range.`,
    `- [${terms.communityTitle}](${baseUrl}/community): Browse community-published ${terms.bundlePlural.toLowerCase()} and clone any configuration.`,
    `- [Track Order](${baseUrl}/track): Live order verification, fulfillment status, and courier delivery milestones.`,
    `- [Member Portal](${baseUrl}/account): Customer sign-in, saved ${terms.bundlePlural.toLowerCase()}, promo codes, and referral tracking.`,
    '',
    `## ${terms.bundlePlural}`,
    ...activeBuilds.map(
      (b) =>
        `- [${b.name}](${baseUrl}/builds/${b.slug}): ${b.personaTag}. ${b.geoSummary || b.heroHeadline}`
    ),
    '',
    `## ${terms.itemPlural} Categories`,
    ...categories.map(
      (c) =>
        `- [${c.name}](${baseUrl}/categories/${c.slug}): ${c.productCount} ${terms.itemPlural.toLowerCase()} (${c.subcategories.slice(0, 5).join(', ')})`
    ),
    '',
    '## Policies & Trust',
    ...db.legalDocuments.map(
      (doc) => `- [${doc.title}](${baseUrl}/policies/${doc.slug}): Official ${storeName} ${doc.title.toLowerCase()}.`
    ),
    '',
    '## Machine-Readable Discovery & APIs',
    `- [Agentic Resource Discovery (ARD)](${baseUrl}/.well-known/ard.json): JSON manifest of storefront endpoints, schemas, and WebMCP actions.`,
    `- [XML Sitemap](${baseUrl}/sitemap.xml): Canonical URL index across ${terms.bundlePlural.toLowerCase()}, categories, products, and policies.`,
    `- [Catalog Search API](${baseUrl}/api/catalog/products): JSON catalog search with category, brand, spec, deals, stock, sort, and price filters.`,
    `- [Storefront Home API](${baseUrl}/api/storefront/home): Active ${terms.bundlePlural.toLowerCase()}, default ${terms.slotSingular.toLowerCase()} selections, and category summaries.`,
    '',
  ];

  return lines.join('\n');
}

export function buildArdManifest(req: Request, db: SpaceBuildsDatabase): Record<string, unknown> {
  const baseUrl = getBaseUrl(req);
  const storeName = db.storeProfile.storeName || storeConfig.identity.storeName;
  const description = (db.storeProfile.aboutText || storeConfig.seo.defaultDescription).trim();
  const categories = getCategorySummaries(db);
  const activeBuilds = db.builds
    .filter((b) => b.isActive)
    .sort((a, b) => a.displayOrder - b.displayOrder);
  const activeCurrencies = db.currencies.filter((c) => c.isActive).map((c) => c.code);

  const firstBuildSlug = activeBuilds[0]?.slug || '';
  const terms = db.storeProfile.terminology || storeConfig.terminology;

  return {
    schema_version: '1.0',
    name: storeName,
    description,
    url: baseUrl,
    llms_txt: `${baseUrl}/llms.txt`,
    sitemap: `${baseUrl}/sitemap.xml`,
    robots: `${baseUrl}/robots.txt`,
    capabilities: [
      'catalog-search',
      'modular-bundle-configuration',
      'order-tracking',
      'multi-currency-pricing',
      'webmcp',
    ],
    supported_currencies: activeCurrencies.length > 0 ? activeCurrencies : ['USD', 'GBP', 'KES'],
    endpoints: {
      storefront_bootstrap: {
        method: 'GET',
        url: `${baseUrl}/api/storefront/bootstrap`,
        content_type: 'application/json',
      },
      storefront_home: {
        method: 'GET',
        url: `${baseUrl}/api/storefront/home`,
        content_type: 'application/json',
      },
      catalog_search: {
        method: 'GET',
        url: `${baseUrl}/api/catalog/products`,
        content_type: 'application/json',
        query_parameters: [
          'search',
          'category',
          'subcategory',
          'brand',
          'build',
          'spec',
          'deals',
          'inStock',
          'minPriceUsd',
          'maxPriceUsd',
          'sort',
          'page',
          'limit',
        ],
      },
      product_detail: {
        method: 'GET',
        url: `${baseUrl}/api/catalog/products/{slugOrSku}`,
        content_type: 'application/json',
      },
      custom_build_detail: {
        method: 'GET',
        url: `${baseUrl}/api/builds/{slug}`,
        content_type: 'application/json',
      },
      cart_quote: {
        method: 'POST',
        url: `${baseUrl}/api/cart/quote`,
        content_type: 'application/json',
      },
      order_tracking: {
        method: 'GET',
        url: `${baseUrl}/api/orders/track/{orderNumber}`,
        content_type: 'application/json',
        query_parameters: ['token'],
      },
    },
    actions: [
      {
        name: 'search_catalog',
        description: `Search and filter ${storeName} ${terms.itemPlural.toLowerCase()}, categories, brands, and pricing.`,
        method: 'GET',
        endpoint: `${baseUrl}/api/catalog/products`,
        page_url: `${baseUrl}/shop`,
      },
      {
        name: 'inspect_bundle',
        description: `Inspect ${terms.slotSingular.toLowerCase()} options, compatibility rules, and tiered bundle discounts for a ${terms.bundleSingular.toLowerCase()}.`,
        method: 'GET',
        endpoint: `${baseUrl}/api/builds/{slug}`,
        page_url: firstBuildSlug ? `${baseUrl}/builds/${firstBuildSlug}` : `${baseUrl}/shop`,
      },
      {
        name: 'track_customer_order',
        description: 'Look up order fulfillment status and delivery milestones using a secure tracking token.',
        method: 'GET',
        endpoint: `${baseUrl}/api/orders/track/{orderNumber}`,
        page_url: `${baseUrl}/track`,
      },
    ],
    featured_builds: activeBuilds.map((b) => ({
      slug: b.slug,
      name: b.name,
      url: `${baseUrl}/builds/${b.slug}`,
      api_url: `${baseUrl}/api/builds/${b.slug}`,
    })),
    categories: categories.map((c) => ({
      slug: c.slug,
      name: c.name,
      url: `${baseUrl}/categories/${c.slug}`,
      product_count: c.productCount,
    })),
  };
}
