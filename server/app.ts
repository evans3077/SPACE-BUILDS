import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import type {
  CartQuoteRequest,
  CurrencyCode,
  CustomBuild,
  LegalDocument,
  Order,
  Product,
  ReferralRuleConfig,
  SavedBuild,
  SocialAccount,
  StorefrontFaqItem,
  StorefrontFaqTopic,
  ThemeKey,
} from '../src/types';
import {
  getTopicLabelForFaqTopic,
  sanitizeFaqRelatedPath,
  sortActiveStorefrontFaqs,
} from '../src/lib/storefrontFaqs';
import { storeConfig } from '../src/config/store.config';
import { createEmailAdapter, type EmailAdapter } from './adapters/email';
import { validateEnvConfig } from './env';
import {
  buildHealthPayload,
  renderMaintenanceHtml,
  type HealthDatabaseStatus,
  type HealthPaymentStatus,
} from './httpMaintenance';
import { applySecurityAndCorsMiddleware, createRateLimiter, getClientIp } from './httpSecurity';
import { createPaymentAdapter, type PaymentAdapter } from './payments';
import { calculateCartQuote, getAllowedSwapProductsForSlot, validateStrictCategorySwap } from './pricing';
import {
  buildValidatedColorScheme,
  generatePasswordResetToken,
  generateSessionToken,
  hashPassword,
  hashPasswordResetToken,
  hashSessionToken,
  sanitizeExternalUrl,
  SESSION_TTL_SECONDS,
  validateBrandColorInputs,
  verifyPassword,
  verifyPasswordResetHash,
  type SessionTokenPayload,
} from './security';
import { applyProductToSavedBuild } from '../src/lib/buildBridge';
import {
  buildCommunityBuildSummaries,
  computeMonthlyBuildCounts,
  formatAuthorDisplayName,
} from './community';
import {
  applySsrHeadToHtml,
  buildArdManifest,
  buildLlmsTxt,
  buildRobotsTxt,
  buildSitemapXml,
} from './seo';
import {
  activateTheme,
  ConcurrencyConflictError,
  createSession,
  deleteSavedBuild,
  deleteSession,
  findCustomerByEmail,
  findCustomerById,
  findCustomerByReferralCode,
  findOrderByNumber,
  findPublicSavedBuildByIdOrToken,
  findReferralLedgerEntryById,
  findSavedBuildById,
  findSavedBuildByShareToken,
  findSession,
  getActiveTheme,
  getCategorySummaries,
  getCustomerOrderInsights,
  getCustomerReferralEarningsUsd,
  getDb,
  getRepository,
  insertCustomer,
  insertSavedBuild,
  issuePasswordResetToken,
  listActivePasswordResetTokens,
  listCustomers,
  listOrders,
  listOrdersSince,
  listReferralLedger,
  listSavedBuilds,
  mutateDb,
  saveDb,
  updateOrder,
  updateReferralLedgerEntry,
  updateSavedBuild,
  withTransaction,
} from './store';

interface AuthenticatedRequest extends Request {
  auth?: SessionTokenPayload;
  rawBody?: Buffer;
}

export interface CreateApiAppOptions {
  emailAdapter?: EmailAdapter;
  paymentAdapter?: PaymentAdapter;
  enableSsrHtml?: boolean;
  htmlTemplatePath?: string;
}

function extractBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice(7).trim();
}

const SESSION_COOKIE_NAME = 'sb_session';

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const out: Record<string, string> = {};
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (key) out[key] = value;
  }
  return out;
}

function getSessionCookie(req: Request): string | undefined {
  const value = parseCookies(req)[SESSION_COOKIE_NAME];
  return value ? value : undefined;
}

function serializeSessionCookie(opts: {
  token?: string;
  secure: boolean;
  maxAgeSeconds: number;
}): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${opts.token || ''}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (opts.secure) parts.push('Secure');
  parts.push(opts.token ? `Max-Age=${opts.maxAgeSeconds}` : 'Max-Age=0');
  return parts.join('; ');
}

function setSessionCookie(res: Response, token: string, secure: boolean): void {
  res.setHeader('Set-Cookie', serializeSessionCookie({ token, secure, maxAgeSeconds: SESSION_TTL_SECONDS }));
}

function clearSessionCookie(res: Response, secure: boolean): void {
  res.setHeader('Set-Cookie', serializeSessionCookie({ secure, maxAgeSeconds: 0 }));
}

// Resolve the caller's session from the HttpOnly cookie first, then fall back to
// an `Authorization: Bearer` token for API clients and automated tests. Both
// forms carry the same opaque token and resolve through the revocable server-side
// session store (keyed by its SHA-256 hash).
async function resolveSession(req: Request): Promise<SessionTokenPayload | null> {
  const raw = getSessionCookie(req) || extractBearerToken(req);
  if (!raw) return null;
  const tokenHash = hashSessionToken(raw);
  let record;
  try {
    record = await findSession(tokenHash);
  } catch {
    return null;
  }
  if (!record) return null;
  const expiresMs = new Date(record.expiresAt).getTime();
  if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
    await deleteSession(tokenHash).catch(() => {});
    return null;
  }
  return {
    sub: record.sub,
    role: record.role,
    email: record.email,
    exp: Math.floor(expiresMs / 1000),
  };
}

async function issueSession(
  res: Response,
  payload: { sub: string; role: SessionTokenPayload['role']; email: string },
  secure: boolean
): Promise<string> {
  const token = generateSessionToken();
  const now = Date.now();
  await createSession({
    tokenHash: hashSessionToken(token),
    sub: payload.sub,
    role: payload.role,
    email: payload.email,
    expiresAt: new Date(now + SESSION_TTL_SECONDS * 1000).toISOString(),
    createdAt: new Date(now).toISOString(),
  });
  setSessionCookie(res, token, secure);
  return token;
}

async function requireCustomer(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const payload = await resolveSession(req);
  if (!payload || payload.role !== 'customer') {
    res.status(401).json({ error: 'Customer authentication required.' });
    return;
  }
  req.auth = payload;
  next();
}

async function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const payload = await resolveSession(req);
  if (!payload || payload.role !== 'admin') {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  req.auth = payload;
  next();
}

function timingSafeStringMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function resolveRequestBaseUrl(req: Request, configuredAppUrl: string): string {
  if (configuredAppUrl) return configuredAppUrl;
  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0] || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0] || req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

export function createApiApp(options: CreateApiAppOptions = {}): express.Express {
  const env = validateEnvConfig();
  const emailAdapter = options.emailAdapter || createEmailAdapter(env);
  const paymentAdapter = options.paymentAdapter || createPaymentAdapter(env);
  const app = express();

  app.set('trust proxy', 1);
  app.use(applySecurityAndCorsMiddleware(env));

  // Compatibility guard for serverless platforms (like Vercel) that may pre-parse req.body
  app.use((req, _res, next) => {
    if (req.body !== undefined && typeof req.body === 'object' && !('_body' in req)) {
      (req as Request & { _body?: boolean })._body = true;
    }
    next();
  });
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as AuthenticatedRequest).rawBody = buf;
      },
    })
  );

  // Initialize DB snapshot when local-json/memory adapter is active
  if (env.storageAdapter !== 'postgres') {
    getDb();
  }

  const authLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 25,
    message: 'Too many authentication attempts. Please wait 15 minutes and try again.',
  });

  const resetLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 6,
    keyGenerator: (req) => {
      const email = String((req.body as { email?: string })?.email || '').trim().toLowerCase();
      return `${getClientIp(req)}:${email}`;
    },
    message: 'Too many password recovery requests. Please wait before trying again.',
  });

  const adminAuthLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 12,
    message: 'Too many admin sign-in attempts. Please wait 15 minutes and try again.',
  });

  const checkoutLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 25,
    message: 'Too many checkout requests. Please try again shortly.',
  });

  // Dynamic SEO crawl routes
  app.get('/sitemap.xml', (req, res) => {
    const db = getDb();
    res.type('application/xml').send(buildSitemapXml(req, db));
  });

  app.get('/robots.txt', (req, res) => {
    res.type('text/plain').send(buildRobotsTxt(req));
  });

  app.get('/llms.txt', (req, res) => {
    const db = getDb();
    res
      .status(200)
      .set('Access-Control-Allow-Origin', '*')
      .set('Cache-Control', 'public, max-age=300')
      .type('text/plain; charset=utf-8')
      .send(buildLlmsTxt(req, db));
  });

  app.get('/.well-known/ard.json', (req, res) => {
    const db = getDb();
    res
      .status(200)
      .set('Access-Control-Allow-Origin', '*')
      .set('Cache-Control', 'public, max-age=300')
      .type('application/json; charset=utf-8')
      .send(JSON.stringify(buildArdManifest(req, db), null, 2));
  });

  // ---------------------------------------------------------------------------
  // Public Health Check API (no secrets, connection strings, or raw errors)
  // ---------------------------------------------------------------------------
  app.get('/api/health', async (_req, res) => {
    let database: HealthDatabaseStatus;
    try {
      const repo = getRepository();
      if (repo.adapterName === 'postgres') {
        const healthy = repo.checkHealth ? await repo.checkHealth() : Boolean(getDb());
        database = healthy ? 'connected' : 'error';
      } else {
        database = env.isProduction ? 'error' : 'not_required';
      }
    } catch {
      database = 'error';
    }

    const payments: HealthPaymentStatus =
      paymentAdapter.providerId === 'stripe'
        ? 'configured'
        : env.isProduction
          ? 'missing'
          : 'simulated';

    const ready = env.isProduction
      ? database === 'connected' && payments === 'configured'
      : database !== 'error' && payments !== 'missing';

    const payload = buildHealthPayload({
      mode: env.appMode,
      database,
      payments,
      ready,
    });
    res.status(ready ? 200 : 503).json(payload);
  });

  // Public Storefront APIs
  // ---------------------------------------------------------------------------
  app.get('/api/storefront/bootstrap', (_req, res) => {
    const db = getDb();
    const activeTheme = getActiveTheme(db);
    const confirmedSocials = db.socialAccounts
      .filter((s) => s.isConfirmed && s.handleOrUrl.trim().length > 0)
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map((s) => ({
        ...s,
        handleOrUrl: sanitizeExternalUrl(s.handleOrUrl, s.platform),
      }))
      .filter((s) => s.handleOrUrl.length > 0);

    res.json({
      storeProfile: db.storeProfile,
      themes: db.themes,
      activeTheme,
      brandColors: db.brandColors,
      currencies: db.currencies.filter((c) => c.isActive),
      confirmedSocials,
      analytics: db.analytics,
      referralRules: db.referralRules,
      legalDocs: db.legalDocuments.map((l) => ({
        slug: l.slug,
        title: l.title,
        isFinalized: l.isFinalized,
      })),
      storefrontFaqs: sortActiveStorefrontFaqs(db.storefrontFaqs || []),
      paymentCapabilities: {
        provider: paymentAdapter.providerId,
        mode: paymentAdapter.mode,
        displayName: paymentAdapter.displayName,
        supportsRetry: paymentAdapter.supportsRetry,
      },
    });
  });

  app.get('/api/storefront/home', async (_req, res) => {
    const db = getDb();
    const activeBuilds = db.builds
      .filter((b) => b.isActive)
      .sort((a, b) => a.displayOrder - b.displayOrder);

    const primaryHeroBuilds = activeBuilds.filter((b) => b.placementTier === 'primary_hero');
    const secondaryBuilds = activeBuilds.filter((b) => b.placementTier === 'secondary');
    const categories = getCategorySummaries(db);
    const activeProducts = db.products.filter((p) => p.isActive);
    const featuredDeals = activeProducts.filter(
      (p) => typeof p.salePriceUsd === 'number' && p.salePriceUsd < p.priceUsd
    );

    const defaultSkuSet = new Set(
      activeBuilds.flatMap((b) => b.slots.map((s) => s.defaultSku))
    );
    const heroProductsBySku: Record<string, Product> = {};
    for (const prod of activeProducts) {
      if (defaultSkuSet.has(prod.sku)) {
        heroProductsBySku[prod.sku] = prod;
      }
    }

    const sinceIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const recentOrders = await listOrdersSince(sinceIso);
    const monthlyOrdersByBuild = computeMonthlyBuildCounts(db.builds, recentOrders);

    res.json({
      primaryHeroBuilds,
      secondaryBuilds,
      categories,
      featuredDeals,
      featuredProducts: activeProducts.slice(0, 8),
      heroProductsBySku,
      monthlyOrdersByBuild,
    });
  });

  app.get('/api/catalog/products', (req, res) => {
    const db = getDb();
    const category = String(req.query.category || '').trim().toLowerCase();
    const subcategory = String(req.query.subcategory || '').trim().toLowerCase();
    const search = String(req.query.search || '').trim().toLowerCase();
    const swapGroup = String(req.query.swapGroup || '').trim().toLowerCase();
    const buildName = String(req.query.build || '').trim().toLowerCase();
    const rawBrandParams = Array.isArray(req.query.brand)
      ? req.query.brand.map((v) => String(v))
      : [String(req.query.brand || '')];
    const selectedBrandsLower = new Set(
      rawBrandParams
        .flatMap((entry) => entry.split(','))
        .map((b) => b.trim().toLowerCase())
        .filter(Boolean)
    );
    const spec = String(req.query.spec || '').trim().toLowerCase();
    const dealsOnly = req.query.deals === 'true';
    const inStockOnly = req.query.inStock === 'true';
    const minPriceUsd = req.query.minPriceUsd ? Number(req.query.minPriceUsd) : undefined;
    const maxPriceUsd = req.query.maxPriceUsd ? Number(req.query.maxPriceUsd) : undefined;

    const activeProducts = db.products.filter((p) => p.isActive);
    const brandCountsMap: Record<string, number> = {};
    for (const p of activeProducts) {
      if (p.brand) {
        brandCountsMap[p.brand] = (brandCountsMap[p.brand] || 0) + 1;
      }
    }
    const brands = Object.keys(brandCountsMap).sort();
    const specKeywords = ['24GB', '64GB', '32GB', '16GB', '4K', '240Hz', 'OLED', 'Thunderbolt 4', 'NVMe'];
    const specFacets = specKeywords.filter((kw) =>
      activeProducts.some(
        (p) =>
          p.keySpecs.some((s) => s.toLowerCase().includes(kw.toLowerCase())) ||
          p.name.toLowerCase().includes(kw.toLowerCase())
      )
    );

    let items = activeProducts;
    if (category) {
      items = items.filter((p) => p.categorySlug === category || p.category.toLowerCase() === category);
    }
    if (subcategory) {
      items = items.filter((p) => p.subcategory.toLowerCase() === subcategory);
    }
    if (swapGroup) {
      items = items.filter((p) => p.swapGroup.toLowerCase() === swapGroup);
    }
    if (buildName) {
      items = items.filter((p) => p.builds.some((b) => b.toLowerCase() === buildName));
    }
    if (selectedBrandsLower.size > 0) {
      items = items.filter((p) => selectedBrandsLower.has(p.brand.toLowerCase()));
    }
    if (spec) {
      items = items.filter(
        (p) =>
          p.keySpecs.some((s) => s.toLowerCase().includes(spec)) ||
          p.name.toLowerCase().includes(spec)
      );
    }
    if (dealsOnly) {
      items = items.filter((p) => typeof p.salePriceUsd === 'number' && p.salePriceUsd < p.priceUsd);
    }
    if (inStockOnly) {
      items = items.filter((p) => p.stockQty > 0);
    }
    if (typeof minPriceUsd === 'number' && !Number.isNaN(minPriceUsd) && minPriceUsd > 0) {
      items = items.filter((p) => (p.salePriceUsd ?? p.priceUsd) >= minPriceUsd);
    }
    if (typeof maxPriceUsd === 'number' && !Number.isNaN(maxPriceUsd) && maxPriceUsd > 0) {
      items = items.filter((p) => (p.salePriceUsd ?? p.priceUsd) <= maxPriceUsd);
    }
    const sortMode = String(req.query.sort || 'featured').trim().toLowerCase();
    const rawLimit = Number(req.query.limit);
    const rawPage = Number(req.query.page);
    const limit =
      Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(100, Math.floor(rawLimit)) : 0;

    if (search) {
      items = items.filter(
        (p) =>
          p.name.toLowerCase().includes(search) ||
          p.brand.toLowerCase().includes(search) ||
          p.sku.toLowerCase().includes(search) ||
          p.category.toLowerCase().includes(search) ||
          p.subcategory.toLowerCase().includes(search) ||
          p.keySpecs.some((s) => s.toLowerCase().includes(search))
      );
    }

    if (sortMode === 'price-asc') {
      items = items
        .slice()
        .sort((a, b) => (a.salePriceUsd ?? a.priceUsd) - (b.salePriceUsd ?? b.priceUsd));
    } else if (sortMode === 'price-desc') {
      items = items
        .slice()
        .sort((a, b) => (b.salePriceUsd ?? b.priceUsd) - (a.salePriceUsd ?? a.priceUsd));
    } else if (sortMode === 'stock-desc') {
      items = items.slice().sort((a, b) => b.stockQty - a.stockQty);
    }

    const totalCount = items.length;
    const effectiveLimit = limit > 0 ? limit : Math.max(1, totalCount);
    const totalPages = Math.max(1, Math.ceil(totalCount / effectiveLimit));
    const page =
      Number.isFinite(rawPage) && rawPage >= 1
        ? Math.min(totalPages, Math.floor(rawPage))
        : 1;
    const pagedItems =
      limit > 0
        ? items.slice((page - 1) * limit, page * limit)
        : items;

    res.json({
      products: pagedItems,
      totalCount,
      page,
      totalPages,
      limit: limit > 0 ? limit : totalCount,
      categories: getCategorySummaries(db),
      brands,
      brandCounts: brandCountsMap,
      specFacets,
    });
  });

  app.get('/api/catalog/products/:slugOrSku', (req, res) => {
    const db = getDb();
    const key = req.params.slugOrSku;
    const product = db.products.find(
      (p) => p.isActive && (p.slug === key || p.sku.toLowerCase() === key.toLowerCase())
    );
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const bySku = new Map(db.products.filter((p) => p.isActive).map((p) => [p.sku, p]));
    let relatedProducts = product.relatedAddOnSkus
      .map((sku) => bySku.get(sku))
      .filter((p): p is Product => Boolean(p && p.sku !== product.sku));

    // Guarantee every product listing surfaces helpful related add-ons
    if (relatedProducts.length === 0) {
      relatedProducts = db.products
        .filter((p) => p.isActive && p.sku !== product.sku && p.categorySlug !== product.categorySlug)
        .slice(0, 4);
    }

    res.json({ product, relatedProducts });
  });

  app.get('/api/builds/:slug', async (req, res) => {
    const db = getDb();
    const build = db.builds.find((b) => b.slug === req.params.slug && b.isActive);
    if (!build) {
      res.status(404).json({ error: 'Custom build not found.' });
      return;
    }

    const bySku = new Map(db.products.filter((p) => p.isActive).map((p) => [p.sku, p]));
    const swapPools: Record<string, Product[]> = {};
    const slotDefaults: Record<string, Product | undefined> = {};

    for (const slot of build.slots) {
      swapPools[slot.id] = getAllowedSwapProductsForSlot(db, build, slot.id);
      slotDefaults[slot.id] = bySku.get(slot.defaultSku) || swapPools[slot.id][0];
    }

    const allowedGroupSet = new Set(build.slots.flatMap((s) => s.allowedSwapGroups));
    const extraCandidates = db.products.filter(
      (p) => p.isActive && (allowedGroupSet.has(p.swapGroup) || p.builds.includes(build.name))
    );

    const sinceIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const recentOrders = await listOrdersSince(sinceIso);
    const monthlyOrdersByBuild = computeMonthlyBuildCounts(db.builds, recentOrders);

    res.json({
      build,
      slotDefaults,
      swapPools,
      extraCandidates,
      monthlyOrderCount: monthlyOrdersByBuild[build.slug] ?? 0,
    });
  });

  app.post('/api/builds/:slug/validate-swap', (req, res) => {
    const db = getDb();
    const { slotId, targetSku } = req.body as { slotId?: string; targetSku?: string };
    if (!slotId || !targetSku) {
      res.status(400).json({ error: 'slotId and targetSku are required.' });
      return;
    }
    const result = validateStrictCategorySwap(db, req.params.slug, slotId, targetSku);
    if (!result.valid) {
      res.status(422).json({ error: result.reason });
      return;
    }
    res.json({ valid: true, product: result.product });
  });

  app.post('/api/cart/quote', (req, res) => {
    const db = getDb();
    const body = req.body as CartQuoteRequest;
    const quote = calculateCartQuote(db, body);
    res.json(quote);
  });

  app.post('/api/builds/save', async (req: AuthenticatedRequest, res) => {
    const payload = await resolveSession(req);
    const customer =
      payload?.role === 'customer' ? await findCustomerById(payload.sub) : null;

    const body = req.body as {
      buildSlug: string;
      customName: string;
      items: SavedBuild['items'];
      extraSkus: SavedBuild['extraSkus'];
      isPublic?: boolean;
      notes?: string;
    };
    if (!body.buildSlug || !body.customName?.trim()) {
      res.status(400).json({ error: 'buildSlug and customName are required.' });
      return;
    }
    const shareToken = crypto.randomBytes(6).toString('hex');
    const isPublic = Boolean(body.isPublic);
    const saved: SavedBuild = {
      id: `saved-${crypto.randomBytes(4).toString('hex')}`,
      customerId: payload?.role === 'customer' ? payload.sub : undefined,
      buildSlug: body.buildSlug,
      customName: body.customName.trim().slice(0, 80),
      items: Array.isArray(body.items) ? body.items : [],
      extraSkus: Array.isArray(body.extraSkus) ? body.extraSkus : [],
      shareToken,
      isPublic,
      authorDisplayName: isPublic ? formatAuthorDisplayName(customer?.fullName) : undefined,
      notes: body.notes?.trim() ? body.notes.trim().slice(0, 220) : undefined,
      cloneCount: 0,
      updatedAt: new Date().toISOString(),
    };
    await insertSavedBuild(saved);
    res.status(201).json({ savedBuild: saved });
  });

  app.get('/api/builds/shared/:token', async (req, res) => {
    const found = await findSavedBuildByShareToken(String(req.params.token || ''));
    if (!found) {
      res.status(404).json({ error: 'Saved build not found.' });
      return;
    }
    res.json({ savedBuild: found });
  });

  app.get('/api/community/builds', async (req, res) => {
    const db = getDb();
    const buildSlug = String(req.query.build || '').trim() || undefined;
    const currency = (String(req.query.currency || 'USD').trim().toUpperCase() || 'USD') as CurrencyCode;
    const sinceIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const [publicPage, recentOrders] = await Promise.all([
      listSavedBuilds({ isPublic: true, buildSlug, page: 1, pageSize: 100 }),
      listOrdersSince(sinceIso),
    ]);
    const communityBuilds = buildCommunityBuildSummaries(db, {
      buildSlug,
      currency,
      savedBuilds: publicPage.items,
    });
    const monthlyOrdersByBuild = computeMonthlyBuildCounts(db.builds, recentOrders);
    res.json({ communityBuilds, monthlyOrdersByBuild });
  });

  app.post('/api/community/builds/:id/clone', async (req, res) => {
    const found = await findPublicSavedBuildByIdOrToken(String(req.params.id || ''));
    if (!found) {
      res.status(404).json({ error: 'Public community build not found.' });
      return;
    }
    found.cloneCount = (found.cloneCount ?? 0) + 1;
    await updateSavedBuild(found);
    res.json({ savedBuild: found });
  });

  app.post('/api/orders/checkout', checkoutLimiter, async (req: AuthenticatedRequest, res) => {
    const auth = await resolveSession(req);
    const body = req.body as {
      customerEmail: string;
      customerName: string;
      shippingAddress: string;
      referralCodeUsed?: string;
      quoteInput: CartQuoteRequest;
    };

    if (!body.customerEmail?.trim() || !body.customerName?.trim() || !body.shippingAddress?.trim()) {
      res.status(400).json({ error: 'Customer name, email, and shipping address are required.' });
      return;
    }

    let createdOrder: Order | null = null;
    let computedQuote: ReturnType<typeof calculateCartQuote> | null = null;

    try {
      const db = getDb();
      const quote = calculateCartQuote(db, body.quoteInput);
      const totalLinesCount =
        quote.standaloneLines.length +
        quote.buildResults.reduce((sum, b) => sum + b.lines.length, 0);

      if (totalLinesCount === 0) {
        throw new Error('EMPTY_CART');
      }

      const itemsSummary: Order['itemsSummary'] = [
        ...quote.standaloneLines.map((l) => ({
          sku: l.sku,
          name: l.name,
          qty: l.qty,
          unitDisplay: l.unitDisplay,
        })),
        ...quote.buildResults.flatMap((b) =>
          b.lines.map((l) => ({
            sku: l.sku,
            name: l.name,
            qty: l.qty,
            buildName: b.customName || b.buildName,
            unitDisplay: l.unitDisplay,
          }))
        ),
      ];

      const cleanReferralCode = (body.referralCodeUsed || '').trim().toUpperCase();
      const isDemoMode = paymentAdapter.mode === 'demo_manual';
      const nowIso = new Date().toISOString();

      // Wrap order sequence, order insert, and optional referral ledger entry in one atomic transaction
      const order = await withTransaction(async (tx) => {
        const orderNumber = await tx.nextOrderNumber();

        let attributedReferrerId: string | undefined;
        if (cleanReferralCode && db.referralRules.isEnabled) {
          const referrer = await tx.findCustomerByReferralCode(cleanReferralCode);
          if (
            referrer &&
            referrer.email.toLowerCase() !== body.customerEmail.trim().toLowerCase() &&
            referrer.id !== auth?.sub
          ) {
            attributedReferrerId = referrer.id;
          }
        }

        const nextOrder: Order = {
          orderNumber,
          customerId: auth?.role === 'customer' ? auth.sub : undefined,
          customerEmail: body.customerEmail.trim(),
          customerName: body.customerName.trim(),
          shippingAddress: body.shippingAddress.trim(),
          currencyCode: quote.currency.code,
          subtotalDisplay: quote.subtotalDisplay,
          storefrontSaleSavingsDisplay: quote.storefrontSaleSavingsDisplay,
          buildTierDiscountDisplay: quote.buildTierDiscountDisplay,
          promoDiscountDisplay: quote.promoDiscountDisplay,
          grandTotalDisplay: quote.grandTotalDisplay,
          status: 'Pending Payment',
          paymentStatus: isDemoMode ? 'manual_demo' : 'pending_payment',
          paymentProvider: paymentAdapter.providerId,
          referralCodeUsed: attributedReferrerId ? cleanReferralCode : undefined,
          buildSlugs: Array.from(new Set(quote.buildResults.map((b) => b.buildSlug))),
          itemsSummary,
          trackingEvents: [
            {
              statusLabel: isDemoMode ? 'Order Recorded (Manual / Demo)' : 'Awaiting Payment',
              location: `${db.storeProfile.city} Hub`,
              note: isDemoMode
                ? 'Order recorded in Manual / Demo mode. No online payment was processed.'
                : 'Checkout session initiated — awaiting verified payment webhook confirmation.',
              timestamp: nowIso,
            },
          ],
          createdAt: nowIso,
        };

        await tx.insertOrder(nextOrder);

        if (attributedReferrerId) {
          const rate = quote.currency.exchangeRateFromUsd || 1;
          const orderUsd = Math.round((quote.grandTotalDisplay / rate) * 100) / 100;
          const eligible =
            db.referralRules.eligibleScope !== 'custom_builds_only' || quote.buildResults.length > 0;
          if (eligible) {
            let commissionUsd = 0;
            if (db.referralRules.commissionModel === 'flat') {
              commissionUsd = db.referralRules.flatBonusUsd;
            } else if (db.referralRules.commissionModel === 'tiered_order_value') {
              const multiplier = orderUsd >= 2000 ? 1.5 : 1;
              commissionUsd =
                Math.round(
                  orderUsd * ((db.referralRules.baseRatePercent * multiplier) / 100) * 100
                ) / 100;
            } else {
              commissionUsd =
                Math.round(orderUsd * (db.referralRules.baseRatePercent / 100) * 100) / 100;
            }

            await tx.insertReferralLedgerEntry({
              id: `ref-${crypto.randomBytes(4).toString('hex')}`,
              referrerCustomerId: attributedReferrerId,
              orderNumber,
              orderTotalUsd: orderUsd,
              commissionUsd,
              status: 'pending_hold',
              createdAt: nowIso,
            });
          }
        }

        return nextOrder;
      });

      createdOrder = order;
      computedQuote = quote;
    } catch (err) {
      if ((err as Error).message === 'EMPTY_CART') {
        res.status(400).json({ error: 'Your cart is empty.' });
        return;
      }
      throw err;
    }

    const order = createdOrder!;
    const quote = computedQuote!;
    const baseUrl = resolveRequestBaseUrl(req, env.appUrl);

    try {
      const payment = await paymentAdapter.createCheckout({
        order,
        currency: quote.currency.code,
        amountDisplay: quote.grandTotalDisplay,
        successUrl: `${baseUrl}/track?order=${encodeURIComponent(order.orderNumber)}&payment=submitted`,
        cancelUrl: `${baseUrl}/track?order=${encodeURIComponent(order.orderNumber)}&payment=cancelled`,
      });

      const createdTarget = await findOrderByNumber(order.orderNumber);
      if (createdTarget) {
        createdTarget.paymentSessionId = payment.sessionId;
        createdTarget.paymentStatus = payment.paymentStatus;
        createdOrder = createdTarget;
        await updateOrder(createdTarget);
      }

      res.status(201).json({ order: createdOrder, quote, payment });
    } catch (err) {
      const failedTarget = await findOrderByNumber(order.orderNumber);
      if (failedTarget) {
        failedTarget.paymentStatus = 'failed';
        failedTarget.trackingEvents.push({
          statusLabel: 'Payment Initialization Failed',
          location: `${getDb().storeProfile.city} Hub`,
          note: (err as Error).message,
          timestamp: new Date().toISOString(),
        });
        await updateOrder(failedTarget);
      }
      res.status(502).json({
        error: (err as Error).message || 'Unable to initialize payment session.',
        orderNumber: order.orderNumber,
      });
    }
  });

  app.post('/api/orders/:orderNumber/retry-payment', checkoutLimiter, async (req: AuthenticatedRequest, res) => {
    if (!paymentAdapter.supportsRetry || paymentAdapter.mode === 'demo_manual') {
      res.status(400).json({ error: 'Online payment retry is not active in Manual / Demo mode.' });
      return;
    }

    const auth = await resolveSession(req);
    const email = String((req.body as { email?: string })?.email || '').trim().toLowerCase();
    const order = await findOrderByNumber(String(req.params.orderNumber || ''));
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const ownsOrder =
      (auth?.role === 'customer' &&
        (order.customerId === auth.sub || order.customerEmail.toLowerCase() === auth.email.toLowerCase())) ||
      (email && order.customerEmail.toLowerCase() === email);
    if (!ownsOrder) {
      res.status(403).json({ error: 'Order verification required to retry payment.' });
      return;
    }
    if (order.paymentStatus === 'paid' || order.status === 'Confirmed') {
      res.status(409).json({ error: 'This order has already been paid.' });
      return;
    }

    const baseUrl = resolveRequestBaseUrl(req, env.appUrl);
    const payment = await paymentAdapter.createCheckout({
      order,
      currency: order.currencyCode,
      amountDisplay: order.grandTotalDisplay,
      successUrl: `${baseUrl}/track?order=${encodeURIComponent(order.orderNumber)}&payment=submitted`,
      cancelUrl: `${baseUrl}/track?order=${encodeURIComponent(order.orderNumber)}&payment=cancelled`,
    });

    const retryTarget = await findOrderByNumber(order.orderNumber);
    if (retryTarget) {
      retryTarget.status = 'Pending Payment';
      retryTarget.paymentStatus = 'pending_payment';
      retryTarget.paymentSessionId = payment.sessionId;
      retryTarget.trackingEvents.push({
        statusLabel: 'Payment Retry Initiated',
        location: `${getDb().storeProfile.city} Hub`,
        note: 'A new payment checkout session was generated.',
        timestamp: new Date().toISOString(),
      });
      await updateOrder(retryTarget);
    }

    res.json({ payment });
  });

  app.post('/api/orders/:orderNumber/cancel', async (req: AuthenticatedRequest, res) => {
    const auth = await resolveSession(req);
    const email = String((req.body as { email?: string })?.email || '').trim().toLowerCase();

    try {
      const db = getDb();
      const targetOrderNumber = String(req.params.orderNumber || '').trim();
      const updatedOrder = await withTransaction(async (tx) => {
        const order = await tx.findOrderByNumber(targetOrderNumber);
        if (!order) throw new Error('NOT_FOUND');

        const ownsOrder =
          (auth?.role === 'customer' &&
            (order.customerId === auth.sub || order.customerEmail.toLowerCase() === auth.email.toLowerCase())) ||
          (email && order.customerEmail.toLowerCase() === email);
        if (!ownsOrder) throw new Error('FORBIDDEN');
        if (order.paymentStatus === 'paid' || order.status === 'Shipped' || order.status === 'Delivered') {
          throw new Error('CANNOT_CANCEL');
        }

        order.status = 'Cancelled';
        order.paymentStatus = 'cancelled';
        order.trackingEvents.push({
          statusLabel: 'Order Cancelled',
          location: `${db.storeProfile.city} Hub`,
          note: 'Order cancelled prior to payment settlement.',
          timestamp: new Date().toISOString(),
        });
        await tx.updateOrder(order);
        await tx.voidPendingReferralsForOrder(order.orderNumber);
        return order;
      });

      res.json({ order: updatedOrder });
    } catch (err) {
      const code = (err as Error).message;
      if (code === 'NOT_FOUND') {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      if (code === 'FORBIDDEN') {
        res.status(403).json({ error: 'Order verification required to cancel.' });
        return;
      }
      if (code === 'CANNOT_CANCEL') {
        res.status(409).json({ error: 'Paid or fulfilled orders cannot be cancelled online.' });
        return;
      }
      throw err;
    }
  });

  app.post('/api/payments/webhook/:provider', async (req: AuthenticatedRequest, res) => {
    const providerParam = String(req.params.provider || '').trim().toLowerCase();
    if (providerParam !== paymentAdapter.providerId) {
      res.status(400).json({ error: `Unsupported or inactive payment provider "${providerParam}".` });
      return;
    }

    const rawBody =
      req.rawBody ||
      Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}), 'utf8');

    let event;
    try {
      event = await paymentAdapter.verifyWebhook(
        rawBody,
        req.headers as Record<string, string | string[] | undefined>
      );
    } catch (err) {
      res.status(400).json({ error: (err as Error).message || 'Invalid webhook signature.' });
      return;
    }

    const db = getDb();
    // Atomic idempotency + order state transition + referral voiding
    const outcome = await withTransaction(async (tx) => {
      const isNew = await tx.recordWebhookEvent({
        eventId: event.eventId,
        provider: event.provider,
        eventType: event.type,
        orderNumber: event.orderNumber,
        processedAt: new Date().toISOString(),
      });
      if (!isNew) {
        return { duplicate: true, orderNumber: event.orderNumber };
      }

      const order =
        (event.orderNumber ? await tx.findOrderByNumber(event.orderNumber) : null) ||
        (event.sessionId ? await tx.findOrderByPaymentSession(event.sessionId) : null);

      if (order) {
        const nowIso = new Date().toISOString();
        if (event.type === 'payment_succeeded') {
          order.paymentStatus = 'paid';
          order.status = 'Confirmed';
          order.paymentReference = event.paymentReference;
          order.trackingEvents.push({
            statusLabel: 'Payment Confirmed',
            location: `${db.storeProfile.city} Hub`,
            note: 'Payment verified via payment provider webhook. Order queued for fulfillment.',
            timestamp: nowIso,
          });
        } else if (event.type === 'payment_failed' || event.type === 'payment_expired') {
          order.paymentStatus = event.type === 'payment_expired' ? 'cancelled' : 'failed';
          order.trackingEvents.push({
            statusLabel: event.type === 'payment_expired' ? 'Checkout Session Expired' : 'Payment Failed',
            location: `${db.storeProfile.city} Hub`,
            note: event.reason || 'Payment did not complete.',
            timestamp: nowIso,
          });
          await tx.voidPendingReferralsForOrder(order.orderNumber);
        }
        await tx.updateOrder(order);
      }

      return { duplicate: false, orderNumber: order?.orderNumber };
    });

    res.json({ received: true, duplicate: outcome.duplicate, orderNumber: outcome.orderNumber });
  });

  app.get('/api/orders/track/:orderNumber', async (req, res) => {
    const email = String(req.query.email || '').trim().toLowerCase();
    const order = await findOrderByNumber(String(req.params.orderNumber || ''));
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (email && order.customerEmail.toLowerCase() !== email) {
      res.status(403).json({ error: 'Email does not match order record.' });
      return;
    }
    res.json({ order });
  });

  app.get('/api/policies/:slug', (req, res) => {
    const db = getDb();
    const doc = db.legalDocuments.find((d) => d.slug === req.params.slug);
    if (!doc) {
      res.status(404).json({ error: 'Policy document not found.' });
      return;
    }
    res.json({ policy: doc });
  });

  // ---------------------------------------------------------------------------
  // Customer Auth & Account APIs
  // ---------------------------------------------------------------------------
  app.post('/api/auth/register', authLimiter, async (req, res) => {
    const { email, password, fullName, referralCode } = req.body as {
      email?: string;
      password?: string;
      fullName?: string;
      referralCode?: string;
    };
    if (!email?.trim() || !password || password.length < 6 || !fullName?.trim()) {
      res.status(400).json({ error: 'Full name, valid email, and password (6+ chars) are required.' });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();

    try {
      const existing = await findCustomerByEmail(cleanEmail);
      if (existing) {
        throw new Error('EMAIL_EXISTS');
      }
      const referrer = referralCode
        ? await findCustomerByReferralCode(referralCode.trim())
        : null;

      const newCustomer = {
        id: `cust-${crypto.randomBytes(5).toString('hex')}`,
        email: cleanEmail,
        passwordHash: hashPassword(password),
        fullName: fullName.trim(),
        referralCode: `${fullName.trim().split(' ')[0].toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'SPACE'}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        referredByCustomerId: referrer?.id,
        createdAt: new Date().toISOString(),
      };
      await insertCustomer(newCustomer);
      const created = newCustomer;

      const token = await issueSession(res, { sub: created.id, role: 'customer', email: created.email }, env.isProduction);
      res.status(201).json({
        token,
        customer: {
          id: created.id,
          email: created.email,
          fullName: created.fullName,
          referralCode: created.referralCode,
          createdAt: created.createdAt,
        },
      });
    } catch (err) {
      if ((err as Error).message === 'EMAIL_EXISTS') {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }
      throw err;
    }
  });

  app.post('/api/auth/login', authLimiter, async (req, res) => {
    const { email, password } = req.body as { email?: string; password?: string };
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    const customer = await findCustomerByEmail(cleanEmail);
    if (!customer || !verifyPassword(password, customer.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const token = await issueSession(res, { sub: customer.id, role: 'customer', email: customer.email }, env.isProduction);
    res.json({
      token,
      customer: {
        id: customer.id,
        email: customer.email,
        fullName: customer.fullName,
        referralCode: customer.referralCode,
        createdAt: customer.createdAt,
      },
    });
  });

  app.post('/api/auth/forgot', resetLimiter, async (req, res) => {
    const { email } = req.body as { email?: string };
    if (!email?.trim()) {
      res.status(400).json({ error: 'Account email is required.' });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    const genericMessage =
      'If an account matches that email address, password recovery instructions have been dispatched.';

    let rawTokenToSend: string | null = null;
    let recipientEmail = cleanEmail;
    let storeName = 'Space Builds';

    const db = getDb();
    storeName = db.storeProfile.storeName || 'Space Builds';
    const customer = await findCustomerByEmail(cleanEmail);
    if (customer) {
      const nowIso = new Date().toISOString();
      const rawToken = generatePasswordResetToken();
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      await issuePasswordResetToken({
        id: `rst-${crypto.randomBytes(4).toString('hex')}`,
        customerId: customer.id,
        email: cleanEmail,
        tokenHash: hashPasswordResetToken(rawToken),
        expiresAt,
        createdAt: nowIso,
      });

      rawTokenToSend = rawToken;
      recipientEmail = customer.email;
    }

    if (rawTokenToSend) {
      try {
        await emailAdapter.send({
          to: recipientEmail,
          subject: `${storeName} Password Recovery Code`,
          text: `Use this single-use recovery code within 15 minutes to reset your ${storeName} password:\n\n${rawTokenToSend}\n\nIf you did not request this reset, you can safely ignore this message.`,
        });
      } catch (err) {
        console.error('Failed to dispatch password recovery email:', err);
      }
    }

    // Never leak account existence or the reset token in the public HTTP response
    res.json({
      ok: true,
      message: genericMessage,
    });
  });

  app.post('/api/auth/reset', resetLimiter, async (req, res) => {
    const { email, resetToken, newPassword } = req.body as {
      email?: string;
      resetToken?: string;
      newPassword?: string;
    };
    if (!email?.trim() || !resetToken?.trim() || !newPassword || newPassword.length < 6) {
      res.status(400).json({ error: 'Email, recovery code, and a new password (6+ chars) are required.' });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();

    try {
      const customer = await findCustomerByEmail(cleanEmail);
      if (!customer) {
        throw new Error('INVALID_TOKEN');
      }

      const records = await listActivePasswordResetTokens(customer.id, cleanEmail);
      const matchedRecord = records.find((r) =>
        verifyPasswordResetHash(resetToken.trim(), r.tokenHash)
      );
      if (!matchedRecord) {
        throw new Error('INVALID_TOKEN');
      }

      const consumedAt = new Date().toISOString();
      const updatedCustomer = await withTransaction(async (tx) => {
        const consumed = await tx.consumePasswordResetToken(matchedRecord.id, consumedAt);
        if (!consumed) {
          throw new Error('INVALID_TOKEN');
        }
        const nextCustomer = { ...customer, passwordHash: hashPassword(newPassword) };
        await tx.updateCustomer(nextCustomer);
        return nextCustomer;
      });

      const token = await issueSession(
        res,
        { sub: updatedCustomer.id, role: 'customer', email: updatedCustomer.email },
        env.isProduction
      );
      res.json({
        token,
        customer: {
          id: updatedCustomer.id,
          email: updatedCustomer.email,
          fullName: updatedCustomer.fullName,
          referralCode: updatedCustomer.referralCode,
          createdAt: updatedCustomer.createdAt,
        },
      });
    } catch (err) {
      if ((err as Error).message === 'INVALID_TOKEN') {
        res.status(401).json({ error: 'Invalid or expired password recovery code.' });
        return;
      }
      throw err;
    }
  });

  app.get('/api/auth/session', async (req, res) => {
    const payload = await resolveSession(req);
    if (payload?.role !== 'customer') {
      res.json({ authenticated: false });
      return;
    }
    const customer = await findCustomerById(payload.sub);
    if (!customer) {
      res.json({ authenticated: false });
      return;
    }
    res.json({
      authenticated: true,
      role: 'customer',
      customer: {
        id: customer.id,
        email: customer.email,
        fullName: customer.fullName,
        referralCode: customer.referralCode,
        createdAt: customer.createdAt,
      },
    });
  });

  app.post('/api/auth/logout', async (req, res) => {
    const raw = getSessionCookie(req) || extractBearerToken(req);
    if (raw) {
      await deleteSession(hashSessionToken(raw)).catch(() => {});
    }
    clearSessionCookie(res, env.isProduction);
    res.json({ ok: true });
  });

  app.get('/api/account/me', requireCustomer, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const customer = await findCustomerById(req.auth!.sub);
    if (!customer) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }

    const [ordersPage, savedBuildsPage, referralsPage, orderInsights, referralEarningsUsd] =
      await Promise.all([
        listOrders({ customerId: customer.id, customerEmail: customer.email, page: 1, pageSize: 100 }),
        listSavedBuilds({ customerId: customer.id, page: 1, pageSize: 100 }),
        listReferralLedger({ referrerCustomerId: customer.id, page: 1, pageSize: 100 }),
        getCustomerOrderInsights(customer.id, customer.email),
        getCustomerReferralEarningsUsd(customer.id),
      ]);

    const insights = {
      totalOrders: orderInsights.totalOrders,
      totalSavedBuilds: savedBuildsPage.total,
      totalBundleSavings: orderInsights.totalBundleSavings,
      totalReferralEarningsUsd: referralEarningsUsd,
    };

    res.json({
      customer: {
        id: customer.id,
        email: customer.email,
        fullName: customer.fullName,
        referralCode: customer.referralCode,
        createdAt: customer.createdAt,
      },
      orders: ordersPage.items,
      savedBuilds: savedBuildsPage.items,
      promotions: db.promotions,
      referrals: referralsPage.items,
      referralRules: db.referralRules,
      insights,
    });
  });

  app.patch('/api/account/builds/:id', requireCustomer, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const saved = await findSavedBuildById(String(req.params.id || ''));
    if (!saved || saved.customerId !== req.auth!.sub) {
      res.status(404).json({ error: 'Saved build not found.' });
      return;
    }

    const customer = await findCustomerById(req.auth!.sub);
    const body = req.body as {
      isPublic?: boolean;
      customName?: string;
      notes?: string;
      addProductSku?: string;
    };

    if (typeof body.customName === 'string' && body.customName.trim()) {
      saved.customName = body.customName.trim().slice(0, 80);
    }
    if (typeof body.notes === 'string') {
      saved.notes = body.notes.trim() ? body.notes.trim().slice(0, 220) : undefined;
    }
    if (typeof body.isPublic === 'boolean') {
      saved.isPublic = body.isPublic;
      if (body.isPublic && !saved.authorDisplayName) {
        saved.authorDisplayName = formatAuthorDisplayName(customer?.fullName);
      }
    }

    let appliedAction: string | undefined;
    let targetSlotLabel: string | undefined;

    if (typeof body.addProductSku === 'string' && body.addProductSku.trim()) {
      const targetSku = body.addProductSku.trim();
      const build = db.builds.find((b) => b.slug === saved.buildSlug && b.isActive);
      const product = db.products.find((p) => p.sku === targetSku && p.isActive);
      if (!build || !product) {
        res.status(404).json({ error: 'Target build or product is unavailable.' });
        return;
      }
      const applied = applyProductToSavedBuild({
        savedBuild: saved,
        build,
        product,
      });
      if (applied.appliedAction === 'not_compatible') {
        res.status(422).json({
          error: `Category lock protection: "${product.name}" cannot be inserted into "${build.name}".`,
        });
        return;
      }
      saved.items = applied.nextSavedBuild.items;
      saved.extraSkus = applied.nextSavedBuild.extraSkus;
      appliedAction = applied.appliedAction;
      targetSlotLabel = applied.targetSlotLabel;
    }

    saved.updatedAt = new Date().toISOString();
    await updateSavedBuild(saved);
    res.json({ savedBuild: saved, appliedAction, targetSlotLabel });
  });

  app.delete('/api/account/builds/:id', requireCustomer, async (req: AuthenticatedRequest, res) => {
    const saved = await findSavedBuildById(String(req.params.id || ''));
    if (!saved || saved.customerId !== req.auth!.sub) {
      res.status(404).json({ error: 'Saved build not found.' });
      return;
    }
    await deleteSavedBuild(String(req.params.id));
    res.json({ deleted: true });
  });

  // ---------------------------------------------------------------------------
  // Admin Auth (Env Passcode OR Token-Gated Claim) & Admin APIs
  // ---------------------------------------------------------------------------
  app.get('/api/admin/auth/status', (_req, res) => {
    const db = getDb();
    const usesEnvPasscode = Boolean(env.adminPasscode);
    const hasPersistedAdmin = Boolean(db.adminCredentialHash);
    const requiresSetupToken = Boolean(env.isProduction || env.adminSetupToken);
    const claimLocked = Boolean(
      env.isProduction && !usesEnvPasscode && !hasPersistedAdmin && !env.adminSetupToken
    );
    const needsClaim = !usesEnvPasscode && !hasPersistedAdmin && !db.adminSetupConsumed && !claimLocked;
    res.json({
      needsClaim,
      usesEnvPasscode,
      requiresSetupToken,
      claimLocked,
      demoAvailable: true,
    });
  });

  app.post('/api/admin/auth/claim', adminAuthLimiter, async (req, res) => {
    const { passcode, setupToken } = req.body as { passcode?: string; setupToken?: string };
    if (!passcode || passcode.length < 8) {
      res.status(400).json({ error: 'Choose an admin password of at least 8 characters.' });
      return;
    }

    if (env.adminPasscode) {
      res.status(403).json({ error: 'Admin access is managed via ADMIN_PASSCODE.' });
      return;
    }

    if (env.isProduction && !env.adminSetupToken) {
      res.status(403).json({
        error:
          'First-run browser claiming is disabled in production without ADMIN_SETUP_TOKEN or ADMIN_PASSCODE.',
      });
      return;
    }

    if (env.adminSetupToken) {
      if (!setupToken || !timingSafeStringMatch(setupToken.trim(), env.adminSetupToken)) {
        res.status(403).json({ error: 'Valid ADMIN_SETUP_TOKEN is required to claim owner access.' });
        return;
      }
    }

    try {
      await mutateDb((db) => {
        if (db.adminCredentialHash || db.adminSetupConsumed) {
          throw new Error('ALREADY_CLAIMED');
        }
        db.adminCredentialHash = hashPassword(passcode);
        db.adminSetupConsumed = true;
      });
      const token = await issueSession(
        res,
        { sub: 'admin-owner', role: 'admin', email: 'admin@spacebuilds' },
        env.isProduction
      );
      res.status(201).json({ token });
    } catch (err) {
      if ((err as Error).message === 'ALREADY_CLAIMED') {
        res.status(403).json({ error: 'Admin access is already configured.' });
        return;
      }
      throw err;
    }
  });

  app.post('/api/admin/auth/login', adminAuthLimiter, async (req, res) => {
    const db = getDb();
    const { passcode } = req.body as { passcode?: string };
    if (!passcode) {
      res.status(400).json({ error: 'Admin passcode is required.' });
      return;
    }
    const envPasscode = env.adminPasscode;
    let authorized = false;
    if (envPasscode) {
      authorized = timingSafeStringMatch(passcode, envPasscode);
    } else if (db.adminCredentialHash) {
      authorized = verifyPassword(passcode, db.adminCredentialHash);
    }
    if (!authorized) {
      res.status(401).json({ error: 'Invalid admin credentials.' });
      return;
    }
    const token = await issueSession(
      res,
      { sub: 'admin-owner', role: 'admin', email: 'admin@spacebuilds' },
      env.isProduction
    );
    res.json({ token });
  });

  app.get('/api/admin/auth/session', async (req, res) => {
    const payload = await resolveSession(req);
    if (payload?.role !== 'admin') {
      res.json({ authenticated: false });
      return;
    }
    res.json({ authenticated: true, role: 'admin' });
  });

  app.post('/api/admin/auth/logout', async (req, res) => {
    const raw = getSessionCookie(req) || extractBearerToken(req);
    if (raw) {
      await deleteSession(hashSessionToken(raw)).catch(() => {});
    }
    clearSessionCookie(res, env.isProduction);
    res.json({ ok: true });
  });

  app.get('/api/admin/demo/overview', async (_req, res) => {
    if (env.isProduction || !storeConfig.features.enableAdminDemo) {
      res.status(403).json({ error: 'Read-only admin demo mode is disabled for this storefront.' });
      return;
    }
    const db = getDb();
    const [ordersPage, referralsPage] = await Promise.all([
      listOrders({ page: 1, pageSize: 50 }),
      listReferralLedger({ page: 1, pageSize: 50 }),
    ]);
    res.json({
      isDemo: true,
      storeProfile: db.storeProfile,
      themes: db.themes,
      brandColors: db.brandColors,
      currencies: db.currencies,
      socialAccounts: db.socialAccounts,
      legalDocuments: db.legalDocuments,
      analytics: {
        googleSearchConsoleMeta: '',
        bingSearchConsoleMeta: '',
        ga4MeasurementId: db.analytics.ga4MeasurementId ? 'G-DEMOXXXX' : '',
        metaPixelId: '',
        tiktokPixelId: '',
        googleAdsId: '',
      },
      referralRules: db.referralRules,
      referralLedger: referralsPage.items.map((entry, idx) => ({
        ...entry,
        referrerCustomerId: `demo-partner-${idx + 1}`,
        referralCode: 'DEMO-REF',
      })),
      referralLedgerTotal: referralsPage.total,
      adminGuide: db.adminGuide,
      storefrontFaqs: (db.storefrontFaqs || []).slice().sort((a, b) => a.displayOrder - b.displayOrder),
      products: db.products,
      builds: db.builds,
      orders: ordersPage.items.map((o, idx) => ({
        ...o,
        customerId: undefined,
        customerName: `Demo Buyer #${idx + 1}`,
        customerEmail: `buyer${idx + 1}@example.com`,
        shippingAddress: `${db.storeProfile.city || 'Austin'}, ${db.storeProfile.country || 'USA'} (Sample Address)`,
      })),
      ordersTotal: ordersPage.total,
      promotions: db.promotions,
    });
  });

  app.get('/api/admin/overview', requireAdmin, async (req, res) => {
    const db = getDb();
    const page = Number(req.query.page || 1);
    const pageSize = Number(req.query.pageSize || 100);
    const [ordersPage, referralsPage] = await Promise.all([
      listOrders({ page, pageSize }),
      listReferralLedger({ page, pageSize }),
    ]);
    res.json({
      storeProfile: db.storeProfile,
      themes: db.themes,
      brandColors: db.brandColors,
      currencies: db.currencies,
      socialAccounts: db.socialAccounts,
      legalDocuments: db.legalDocuments,
      analytics: db.analytics,
      referralRules: db.referralRules,
      referralLedger: referralsPage.items,
      referralLedgerTotal: referralsPage.total,
      adminGuide: db.adminGuide,
      storefrontFaqs: (db.storefrontFaqs || []).slice().sort((a, b) => a.displayOrder - b.displayOrder),
      products: db.products,
      builds: db.builds,
      orders: ordersPage.items,
      ordersTotal: ordersPage.total,
      promotions: db.promotions,
    });
  });

  app.get('/api/admin/orders', requireAdmin, async (req, res) => {
    const result = await listOrders({
      page: req.query.page ? Number(req.query.page) : undefined,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
    });
    res.json(result);
  });

  app.get('/api/admin/customers', requireAdmin, async (req, res) => {
    const result = await listCustomers({
      page: req.query.page ? Number(req.query.page) : undefined,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : undefined,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
    });
    res.json({
      ...result,
      items: result.items.map((c) => ({
        id: c.id,
        email: c.email,
        fullName: c.fullName,
        referralCode: c.referralCode,
        referredByCustomerId: c.referredByCustomerId,
        createdAt: c.createdAt,
      })),
    });
  });

  app.get('/api/admin/referrals/ledger', requireAdmin, async (req, res) => {
    const result = await listReferralLedger({
      page: req.query.page ? Number(req.query.page) : undefined,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      orderNumber: typeof req.query.orderNumber === 'string' ? req.query.orderNumber : undefined,
      referrerCustomerId:
        typeof req.query.referrerCustomerId === 'string' ? req.query.referrerCustomerId : undefined,
    });
    res.json(result);
  });

  app.post('/api/admin/themes/activate', requireAdmin, (req, res) => {
    const db = getDb();
    const { themeKey } = req.body as { themeKey?: ThemeKey };
    if (!themeKey) {
      res.status(400).json({ error: 'themeKey is required.' });
      return;
    }
    try {
      const activeTheme = activateTheme(db, themeKey);
      res.json({ activeTheme, themes: db.themes });
    } catch (err) {
      res.status(404).json({ error: (err as Error).message });
    }
  });

  app.put('/api/admin/appearance/colors', requireAdmin, (req, res) => {
    const db = getDb();
    const { primaryHex, accentHex, surfaceTintHex } = req.body as {
      primaryHex?: string;
      accentHex?: string;
      surfaceTintHex?: string;
    };
    const check = validateBrandColorInputs({ primaryHex, accentHex, surfaceTintHex });
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }
    db.brandColors = buildValidatedColorScheme({
      primaryHex: primaryHex || db.brandColors.primaryHex,
      accentHex: accentHex || db.brandColors.accentHex,
      surfaceTintHex: surfaceTintHex || db.brandColors.surfaceTintHex,
    });
    saveDb(db);
    res.json({ brandColors: db.brandColors });
  });

  app.put('/api/admin/store-profile', requireAdmin, (req, res) => {
    const db = getDb();
    const body = req.body as Partial<typeof db.storeProfile>;
    db.storeProfile = {
      ...db.storeProfile,
      ...body,
      storeName: (body.storeName ?? db.storeProfile.storeName).trim() || 'Space Builds',
    };
    saveDb(db);
    res.json({ storeProfile: db.storeProfile });
  });

  app.put('/api/admin/currencies', requireAdmin, (req, res) => {
    const db = getDb();
    const { currencies } = req.body as {
      currencies?: Array<{ code: CurrencyCode; exchangeRateFromUsd: number; isActive: boolean }>;
    };
    if (!Array.isArray(currencies)) {
      res.status(400).json({ error: 'currencies array is required.' });
      return;
    }
    for (const patch of currencies) {
      const target = db.currencies.find((c) => c.code === patch.code);
      if (target) {
        if (typeof patch.exchangeRateFromUsd === 'number' && patch.exchangeRateFromUsd > 0) {
          target.exchangeRateFromUsd = patch.exchangeRateFromUsd;
        }
        if (typeof patch.isActive === 'boolean') {
          target.isActive = patch.isActive;
        }
      }
    }
    saveDb(db);
    res.json({ currencies: db.currencies });
  });

  app.put('/api/admin/socials', requireAdmin, (req, res) => {
    const db = getDb();
    const { socialAccounts } = req.body as { socialAccounts?: SocialAccount[] };
    if (!Array.isArray(socialAccounts)) {
      res.status(400).json({ error: 'socialAccounts array is required.' });
      return;
    }
    db.socialAccounts = socialAccounts.map((s, idx) => {
      const cleanUrl = sanitizeExternalUrl(s.handleOrUrl || '', s.platform);
      return {
        ...s,
        handleOrUrl: s.handleOrUrl?.trim() || '',
        isConfirmed: Boolean(s.isConfirmed && cleanUrl.length > 0),
        displayOrder: typeof s.displayOrder === 'number' ? s.displayOrder : idx + 1,
      };
    });
    saveDb(db);
    res.json({ socialAccounts: db.socialAccounts });
  });

  app.put('/api/admin/legal/:slug', requireAdmin, (req, res) => {
    const db = getDb();
    const doc = db.legalDocuments.find((d) => d.slug === req.params.slug);
    if (!doc) {
      res.status(404).json({ error: 'Legal document not found.' });
      return;
    }
    const { title, content, isFinalized } = req.body as Partial<LegalDocument>;
    if (title) doc.title = title.trim();
    if (typeof content === 'string') doc.content = content;
    if (typeof isFinalized === 'boolean') doc.isFinalized = isFinalized;
    doc.updatedAt = new Date().toISOString();
    saveDb(db);
    res.json({ policy: doc });
  });

  app.post('/api/admin/faqs', requireAdmin, (req, res) => {
    const db = getDb();
    const body = req.body as Partial<StorefrontFaqItem>;
    const question = (body.question || '').trim();
    const answer = (body.answer || '').trim();
    if (!question || !answer) {
      res.status(400).json({ error: 'Both question and answer are required.' });
      return;
    }
    const validTopics: StorefrontFaqTopic[] = ['builds', 'shipping', 'warranty', 'general'];
    const topic: StorefrontFaqTopic = validTopics.includes(body.topic as StorefrontFaqTopic)
      ? (body.topic as StorefrontFaqTopic)
      : 'general';
    const nextOrder =
      typeof body.displayOrder === 'number' && Number.isFinite(body.displayOrder)
        ? body.displayOrder
        : (db.storefrontFaqs || []).length + 1;
    const cleanPath = sanitizeFaqRelatedPath(body.relatedLinkPath);
    const cleanLabel = cleanPath ? (body.relatedLinkLabel || '').trim() || undefined : undefined;

    const item: StorefrontFaqItem = {
      id: `faq-${crypto.randomBytes(4).toString('hex')}`,
      topic,
      topicLabel: (body.topicLabel || '').trim() || getTopicLabelForFaqTopic(topic),
      question: question.slice(0, 240),
      answer: answer.slice(0, 1500),
      ...(cleanLabel && cleanPath
        ? { relatedLinkLabel: cleanLabel.slice(0, 80), relatedLinkPath: cleanPath }
        : {}),
      displayOrder: nextOrder,
      isActive: body.isActive ?? true,
    };

    if (!Array.isArray(db.storefrontFaqs)) {
      db.storefrontFaqs = [];
    }
    db.storefrontFaqs.push(item);
    db.storefrontFaqs.sort((a, b) => a.displayOrder - b.displayOrder);
    saveDb(db);
    res.status(201).json({ faq: item, storefrontFaqs: db.storefrontFaqs });
  });

  app.put('/api/admin/faqs/:id', requireAdmin, (req, res) => {
    const db = getDb();
    const faq = (db.storefrontFaqs || []).find((f) => f.id === req.params.id);
    if (!faq) {
      res.status(404).json({ error: 'Storefront FAQ item not found.' });
      return;
    }
    const body = req.body as Partial<StorefrontFaqItem>;
    if (typeof body.question === 'string') {
      const q = body.question.trim();
      if (!q) {
        res.status(400).json({ error: 'FAQ question cannot be empty.' });
        return;
      }
      faq.question = q.slice(0, 240);
    }
    if (typeof body.answer === 'string') {
      const a = body.answer.trim();
      if (!a) {
        res.status(400).json({ error: 'FAQ answer cannot be empty.' });
        return;
      }
      faq.answer = a.slice(0, 1500);
    }
    const validTopics: StorefrontFaqTopic[] = ['builds', 'shipping', 'warranty', 'general'];
    if (body.topic && validTopics.includes(body.topic as StorefrontFaqTopic)) {
      faq.topic = body.topic as StorefrontFaqTopic;
      faq.topicLabel = (body.topicLabel || '').trim() || getTopicLabelForFaqTopic(faq.topic);
    } else if (typeof body.topicLabel === 'string' && body.topicLabel.trim()) {
      faq.topicLabel = body.topicLabel.trim().slice(0, 60);
    }
    if (typeof body.displayOrder === 'number' && Number.isFinite(body.displayOrder)) {
      faq.displayOrder = body.displayOrder;
    }
    if (typeof body.isActive === 'boolean') {
      faq.isActive = body.isActive;
    }
    if (body.relatedLinkPath !== undefined || body.relatedLinkLabel !== undefined) {
      const nextPath =
        body.relatedLinkPath !== undefined
          ? sanitizeFaqRelatedPath(body.relatedLinkPath)
          : faq.relatedLinkPath;
      const nextLabel =
        body.relatedLinkLabel !== undefined
          ? body.relatedLinkLabel.trim()
          : faq.relatedLinkLabel || '';
      if (nextPath && nextLabel) {
        faq.relatedLinkPath = nextPath;
        faq.relatedLinkLabel = nextLabel.slice(0, 80);
      } else {
        delete faq.relatedLinkPath;
        delete faq.relatedLinkLabel;
      }
    }
    db.storefrontFaqs.sort((a, b) => a.displayOrder - b.displayOrder);
    saveDb(db);
    res.json({ faq, storefrontFaqs: db.storefrontFaqs });
  });

  app.delete('/api/admin/faqs/:id', requireAdmin, (req, res) => {
    const db = getDb();
    const before = (db.storefrontFaqs || []).length;
    db.storefrontFaqs = (db.storefrontFaqs || []).filter((f) => f.id !== req.params.id);
    if (db.storefrontFaqs.length === before) {
      res.status(404).json({ error: 'Storefront FAQ item not found.' });
      return;
    }
    saveDb(db);
    res.json({ deleted: true, storefrontFaqs: db.storefrontFaqs });
  });

  app.put('/api/admin/analytics', requireAdmin, (req, res) => {
    const db = getDb();
    const body = req.body as Partial<typeof db.analytics>;
    db.analytics = {
      googleSearchConsoleMeta: (body.googleSearchConsoleMeta ?? db.analytics.googleSearchConsoleMeta).trim(),
      bingSearchConsoleMeta: (body.bingSearchConsoleMeta ?? db.analytics.bingSearchConsoleMeta).trim(),
      ga4MeasurementId: (body.ga4MeasurementId ?? db.analytics.ga4MeasurementId).trim(),
      metaPixelId: (body.metaPixelId ?? db.analytics.metaPixelId).trim(),
      tiktokPixelId: (body.tiktokPixelId ?? db.analytics.tiktokPixelId).trim(),
      googleAdsId: (body.googleAdsId ?? db.analytics.googleAdsId).trim(),
    };
    saveDb(db);
    res.json({ analytics: db.analytics });
  });

  app.put('/api/admin/referrals/rules', requireAdmin, (req, res) => {
    const db = getDb();
    const body = req.body as Partial<ReferralRuleConfig>;
    db.referralRules = {
      ...db.referralRules,
      ...body,
    };
    saveDb(db);
    res.json({ referralRules: db.referralRules });
  });

  app.put('/api/admin/products/:sku', requireAdmin, (req, res) => {
    const db = getDb();
    const prod = db.products.find((p) => p.sku === req.params.sku);
    if (!prod) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const body = req.body as Partial<Product>;
    Object.assign(prod, {
      ...body,
      sku: prod.sku,
      id: prod.id,
    });
    saveDb(db);
    res.json({ product: prod });
  });

  app.post('/api/admin/products', requireAdmin, (req, res) => {
    const db = getDb();
    const body = req.body as Partial<Product>;
    if (!body.sku?.trim() || !body.name?.trim() || !body.category?.trim() || !body.swapGroup?.trim()) {
      res.status(400).json({ error: 'sku, name, category, and swapGroup are required.' });
      return;
    }
    const cleanSku = body.sku.trim().toUpperCase();
    if (db.products.some((p) => p.sku === cleanSku)) {
      res.status(409).json({ error: 'A product with that SKU already exists.' });
      return;
    }
    const slug = `${cleanSku.toLowerCase()}-${body.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}`;
    const product: Product = {
      id: cleanSku,
      sku: cleanSku,
      slug,
      name: body.name.trim(),
      brand: body.brand?.trim() || body.name.trim().split(' ')[0] || 'Space',
      category: body.category.trim(),
      categorySlug: body.category.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      subcategory: body.subcategory?.trim() || body.category.trim(),
      swapGroup: body.swapGroup.trim(),
      builds: Array.isArray(body.builds) ? body.builds : [],
      isDefaultBuildItem: Boolean(body.isDefaultBuildItem),
      priceUsd: Number(body.priceUsd || 99),
      priceGbp: Number(body.priceGbp || Math.round((Number(body.priceUsd || 99) * 0.79) * 100) / 100),
      priceKes: Number(body.priceKes || Math.round(Number(body.priceUsd || 99) * 129)),
      salePriceUsd: typeof body.salePriceUsd === 'number' ? body.salePriceUsd : undefined,
      saleBadgeText: body.saleBadgeText,
      stockQty: Number(body.stockQty ?? 10),
      relatedAddOnSkus: Array.isArray(body.relatedAddOnSkus) ? body.relatedAddOnSkus : [],
      keySpecs: Array.isArray(body.keySpecs) ? body.keySpecs : [],
      imageUrl: body.imageUrl?.trim() || undefined,
      isActive: body.isActive ?? true,
      seo: body.seo || {
        title: `${body.name.trim()} | Space Builds`,
        description: `${body.name.trim()} available at Space Builds.`,
        keywords: body.name.trim(),
        canonicalPath: `/products/${slug}`,
      },
      geoSummary: body.geoSummary || `${body.name.trim()} in ${body.category.trim()}.`,
      aeoFaqs: Array.isArray(body.aeoFaqs) ? body.aeoFaqs : [],
    };
    db.products.unshift(product);
    saveDb(db);
    res.status(201).json({ product });
  });

  app.put('/api/admin/builds/:slug', requireAdmin, (req, res) => {
    const db = getDb();
    const build = db.builds.find((b) => b.slug === req.params.slug);
    if (!build) {
      res.status(404).json({ error: 'Build not found.' });
      return;
    }
    const body = req.body as Partial<CustomBuild>;
    Object.assign(build, {
      ...body,
      id: build.id,
      slug: build.slug,
    });
    saveDb(db);
    res.json({ build });
  });

  app.post('/api/admin/builds', requireAdmin, (req, res) => {
    const db = getDb();
    const body = req.body as Partial<CustomBuild>;
    if (!body.name?.trim() || !body.heroHeadline?.trim()) {
      res.status(400).json({ error: 'Build name and heroHeadline are required.' });
      return;
    }
    const rawSlug = (body.slug || body.name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (!rawSlug || db.builds.some((b) => b.slug === rawSlug)) {
      res.status(409).json({ error: 'A custom build with that slug already exists.' });
      return;
    }
    const defaultSlotProd = db.products.find((p) => p.isActive);
    const created: CustomBuild = {
      id: `build-${rawSlug}`,
      slug: rawSlug,
      name: body.name.trim(),
      personaTag: body.personaTag?.trim() || 'Custom Workstation Bundle',
      placementTier: body.placementTier === 'secondary' ? 'secondary' : 'primary_hero',
      displayOrder: typeof body.displayOrder === 'number' ? body.displayOrder : db.builds.length + 1,
      heroHeadline: body.heroHeadline.trim(),
      heroSubcopy: body.heroSubcopy?.trim() || 'Curated modular setup with category-locked swaps and tiered savings.',
      highlightSpecs: Array.isArray(body.highlightSpecs) ? body.highlightSpecs : ['Modular Build', 'Tier Savings'],
      heroImageKey: body.heroImageKey || 'ai-workforce',
      isActive: body.isActive ?? true,
      slots: Array.isArray(body.slots) && body.slots.length > 0
        ? body.slots
        : defaultSlotProd
          ? [
              {
                id: `${rawSlug}-slot-core`,
                roleLabel: 'Core System',
                topologyZone: 'compute',
                swapGroup: defaultSlotProd.swapGroup,
                allowedSwapGroups: [defaultSlotProd.swapGroup],
                defaultSku: defaultSlotProd.sku,
                allowMultiUnit: false,
                maxQty: 1,
                isRequired: true,
                displayOrder: 1,
              },
            ]
          : [],
      discountTiers: [
        { id: 'tier-50', minCompletionPercent: 50, discountPercent: 3, label: 'Starter Stack (50%+)', isActive: true },
        { id: 'tier-60', minCompletionPercent: 60, discountPercent: 5, label: 'Pro Momentum (60%+)', isActive: true },
        { id: 'tier-80', minCompletionPercent: 80, discountPercent: 7, label: 'Studio Ready (80%+)', isActive: true },
        { id: 'tier-100', minCompletionPercent: 100, discountPercent: 10, label: 'Full Build Mastery (100%)', isActive: true },
      ],
      seo: {
        title: `${body.name.trim()} | ${db.storeProfile.storeName}`,
        description: body.heroSubcopy?.trim() || body.heroHeadline.trim(),
        keywords: body.name.trim(),
        canonicalPath: `/builds/${rawSlug}`,
      },
      geoSummary: `${body.name.trim()}: ${body.heroHeadline.trim()}`,
      aeoFaqs: [],
    };
    db.builds.push(created);
    saveDb(db);
    res.status(201).json({ build: created });
  });

  app.post('/api/admin/categories/rename', requireAdmin, (req, res) => {
    const db = getDb();
    const { oldSlug, newName } = req.body as { oldSlug?: string; newName?: string };
    if (!oldSlug?.trim() || !newName?.trim()) {
      res.status(400).json({ error: 'oldSlug and newName are required.' });
      return;
    }
    const newSlug = newName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    let updatedCount = 0;
    for (const prod of db.products) {
      if (prod.categorySlug === oldSlug.trim()) {
        prod.category = newName.trim();
        prod.categorySlug = newSlug;
        updatedCount += 1;
      }
    }
    saveDb(db);
    res.json({ updatedCount, categories: getCategorySummaries(db) });
  });

  app.put('/api/admin/orders/:orderNumber', requireAdmin, async (req, res) => {
    const db = getDb();
    const order = await findOrderByNumber(String(req.params.orderNumber || ''));
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const { status, statusLabel, location, note } = req.body as {
      status?: Order['status'];
      statusLabel?: string;
      location?: string;
      note?: string;
    };
    if (status) {
      order.status = status;
    }
    if (statusLabel?.trim()) {
      order.trackingEvents.push({
        statusLabel: statusLabel.trim(),
        location: location?.trim() || `${db.storeProfile.city} Hub`,
        note: note?.trim() || `Status updated to ${status || order.status}`,
        timestamp: new Date().toISOString(),
      });
    }
    await updateOrder(order);
    res.json({ order });
  });

  app.post('/api/admin/promotions', requireAdmin, (req, res) => {
    const db = getDb();
    const { code, title, discountPercent, minSpendUsd, expiresAt } = req.body as {
      code?: string;
      title?: string;
      discountPercent?: number;
      minSpendUsd?: number;
      expiresAt?: string;
    };
    if (!code?.trim() || !title?.trim() || typeof discountPercent !== 'number') {
      res.status(400).json({ error: 'code, title, and discountPercent are required.' });
      return;
    }
    const cleanCode = code.trim().toUpperCase();
    const existingIdx = db.promotions.findIndex((p) => p.code.toUpperCase() === cleanCode);
    const entry = {
      code: cleanCode,
      title: title.trim(),
      discountPercent: Math.max(1, Math.min(75, discountPercent)),
      minSpendUsd: Math.max(0, Number(minSpendUsd || 0)),
      expiresAt: expiresAt?.trim() || '2027-12-31',
    };
    if (existingIdx >= 0) {
      db.promotions[existingIdx] = entry;
    } else {
      db.promotions.unshift(entry);
    }
    saveDb(db);
    res.status(201).json({ promotions: db.promotions });
  });

  app.delete('/api/admin/promotions/:code', requireAdmin, (req, res) => {
    const db = getDb();
    const cleanCode = String(req.params.code || '').trim().toUpperCase();
    db.promotions = db.promotions.filter((p) => p.code.toUpperCase() !== cleanCode);
    saveDb(db);
    res.json({ promotions: db.promotions });
  });

  app.put('/api/admin/referrals/ledger/:id', requireAdmin, async (req, res) => {
    const entry = await findReferralLedgerEntryById(String(req.params.id || ''));
    if (!entry) {
      res.status(404).json({ error: 'Referral ledger entry not found.' });
      return;
    }
    const { status } = req.body as { status?: 'pending_hold' | 'approved' | 'paid' | 'voided' };
    if (!status) {
      res.status(400).json({ error: 'status is required.' });
      return;
    }
    entry.status = status;
    await updateReferralLedgerEntry(entry);
    res.json({ entry });
  });

  // Consistent JSON 404 for unknown API routes
  app.use('/api/{*splat}', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (options.enableSsrHtml) {
    const templateCandidates = [
      options.htmlTemplatePath,
      path.resolve(process.cwd(), 'api/ssr-template.html'),
      path.resolve(process.cwd(), 'dist/index.html'),
      path.resolve(process.cwd(), 'index.html'),
    ].filter((p): p is string => Boolean(p));

    app.get('/{*splat}', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/assets/')) {
        next();
        return;
      }
      const templatePath = templateCandidates.find((p) => fs.existsSync(p));
      if (!templatePath) {
        res.status(404).send('Storefront HTML template not found.');
        return;
      }
      const template = fs.readFileSync(templatePath, 'utf-8');
      const html = applySsrHeadToHtml(template, req, getDb());
      res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(html);
    });
  }

  // Safe global error handler: log full details server-side, never leak internals publicly
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ConcurrencyConflictError) {
      res.status(409).json({ error: err.message });
      return;
    }
    console.error('[SpaceBuilds:server] Unhandled request error:', err);
    if (res.headersSent) return;
    if (req.path.startsWith('/api/')) {
      res.status(500).json({ error: 'An unexpected server error occurred.' });
      return;
    }
    res
      .status(503)
      .set({ 'Content-Type': 'text/html; charset=utf-8' })
      .end(renderMaintenanceHtml({ mode: env.appMode }));
  });

  return app;
}
