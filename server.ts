import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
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
  ThemeKey,
} from './src/types';
import { calculateCartQuote, getAllowedSwapProductsForSlot, validateStrictCategorySwap } from './server/pricing';
import {
  buildValidatedColorScheme,
  hashPassword,
  sanitizeExternalUrl,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
  type SessionTokenPayload,
} from './server/security';
import { buildRobotsTxt, buildSitemapXml, buildSsrHeadTags } from './server/seo';
import {
  activateTheme,
  getActiveTheme,
  getCategorySummaries,
  getCurrencyConfig,
  getDb,
  saveDb,
} from './server/store';

interface AuthenticatedRequest extends Request {
  auth?: SessionTokenPayload;
}

const PORT = 3000;
const HOST = '0.0.0.0';

function extractBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice(7).trim();
}

function requireCustomer(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const payload = verifySessionToken(extractBearerToken(req));
  if (!payload || payload.role !== 'customer') {
    res.status(401).json({ error: 'Customer authentication required.' });
    return;
  }
  req.auth = payload;
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const payload = verifySessionToken(extractBearerToken(req));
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

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Initialize DB early
  getDb();

  // Dynamic SEO crawl routes
  app.get('/sitemap.xml', (req, res) => {
    const db = getDb();
    res.type('application/xml').send(buildSitemapXml(req, db));
  });

  app.get('/robots.txt', (req, res) => {
    res.type('text/plain').send(buildRobotsTxt(req));
  });

  // ---------------------------------------------------------------------------
  // Public Storefront APIs
  // ---------------------------------------------------------------------------
  app.get('/api/storefront/bootstrap', (req, res) => {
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
    });
  });

  app.get('/api/storefront/home', (req, res) => {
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

    res.json({
      primaryHeroBuilds,
      secondaryBuilds,
      categories,
      featuredDeals,
      featuredProducts: activeProducts.slice(0, 8),
      heroProductsBySku,
    });
  });

  app.get('/api/catalog/products', (req, res) => {
    const db = getDb();
    const category = String(req.query.category || '').trim().toLowerCase();
    const subcategory = String(req.query.subcategory || '').trim().toLowerCase();
    const search = String(req.query.search || '').trim().toLowerCase();
    const swapGroup = String(req.query.swapGroup || '').trim().toLowerCase();
    const buildName = String(req.query.build || '').trim().toLowerCase();
    const dealsOnly = req.query.deals === 'true';

    let items = db.products.filter((p) => p.isActive);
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
    if (dealsOnly) {
      items = items.filter((p) => typeof p.salePriceUsd === 'number' && p.salePriceUsd < p.priceUsd);
    }
    if (search) {
      items = items.filter(
        (p) =>
          p.name.toLowerCase().includes(search) ||
          p.sku.toLowerCase().includes(search) ||
          p.category.toLowerCase().includes(search) ||
          p.subcategory.toLowerCase().includes(search) ||
          p.keySpecs.some((s) => s.toLowerCase().includes(search))
      );
    }

    res.json({
      products: items,
      categories: getCategorySummaries(db),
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

  app.get('/api/builds/:slug', (req, res) => {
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

    res.json({
      build,
      slotDefaults,
      swapPools,
      extraCandidates,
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

  app.post('/api/builds/save', (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const payload = verifySessionToken(extractBearerToken(req));
    const body = req.body as {
      buildSlug: string;
      customName: string;
      items: SavedBuild['items'];
      extraSkus: SavedBuild['extraSkus'];
    };
    if (!body.buildSlug || !body.customName?.trim()) {
      res.status(400).json({ error: 'buildSlug and customName are required.' });
      return;
    }
    const shareToken = crypto.randomBytes(6).toString('hex');
    const saved: SavedBuild = {
      id: `saved-${crypto.randomBytes(4).toString('hex')}`,
      customerId: payload?.role === 'customer' ? payload.sub : undefined,
      buildSlug: body.buildSlug,
      customName: body.customName.trim().slice(0, 80),
      items: Array.isArray(body.items) ? body.items : [],
      extraSkus: Array.isArray(body.extraSkus) ? body.extraSkus : [],
      shareToken,
      updatedAt: new Date().toISOString(),
    };
    db.savedBuilds.unshift(saved);
    saveDb(db);
    res.status(201).json({ savedBuild: saved });
  });

  app.get('/api/builds/shared/:token', (req, res) => {
    const db = getDb();
    const found = db.savedBuilds.find((s) => s.shareToken === req.params.token);
    if (!found) {
      res.status(404).json({ error: 'Saved build not found.' });
      return;
    }
    res.json({ savedBuild: found });
  });

  app.post('/api/orders/checkout', (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const auth = verifySessionToken(extractBearerToken(req));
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

    const quote = calculateCartQuote(db, body.quoteInput);
    const totalLinesCount =
      quote.standaloneLines.length +
      quote.buildResults.reduce((sum, b) => sum + b.lines.length, 0);

    if (totalLinesCount === 0) {
      res.status(400).json({ error: 'Your cart is empty.' });
      return;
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

    const orderNumber = `SB-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const nowIso = new Date().toISOString();

    const cleanReferralCode = (body.referralCodeUsed || '').trim().toUpperCase();
    let attributedReferrerId: string | undefined;
    if (cleanReferralCode && db.referralRules.isEnabled) {
      const referrer = db.customers.find((c) => c.referralCode.toUpperCase() === cleanReferralCode);
      // Self-referral check
      if (
        referrer &&
        referrer.email.toLowerCase() !== body.customerEmail.trim().toLowerCase() &&
        referrer.id !== auth?.sub
      ) {
        attributedReferrerId = referrer.id;
      }
    }

    const order: Order = {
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
      status: 'Confirmed',
      referralCodeUsed: attributedReferrerId ? cleanReferralCode : undefined,
      itemsSummary,
      trackingEvents: [
        {
          statusLabel: 'Order Confirmed',
          location: `${db.storeProfile.city} Hub`,
          note: 'Order received and queued for fulfillment',
          timestamp: nowIso,
        },
      ],
      createdAt: nowIso,
    };

    db.orders.unshift(order);

    // Open-book referral commission calculation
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
          commissionUsd = Math.round(orderUsd * ((db.referralRules.baseRatePercent * multiplier) / 100) * 100) / 100;
        } else {
          commissionUsd = Math.round(orderUsd * (db.referralRules.baseRatePercent / 100) * 100) / 100;
        }

        db.referralLedger.unshift({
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

    saveDb(db);
    res.status(201).json({ order, quote });
  });

  app.get('/api/orders/track/:orderNumber', (req, res) => {
    const db = getDb();
    const email = String(req.query.email || '').trim().toLowerCase();
    const order = db.orders.find(
      (o) => o.orderNumber.toLowerCase() === req.params.orderNumber.toLowerCase()
    );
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
  app.post('/api/auth/register', (req, res) => {
    const db = getDb();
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
    if (db.customers.some((c) => c.email.toLowerCase() === cleanEmail)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    const referrer = referralCode
      ? db.customers.find((c) => c.referralCode.toUpperCase() === referralCode.trim().toUpperCase())
      : undefined;

    const newCustomer = {
      id: `cust-${crypto.randomBytes(5).toString('hex')}`,
      email: cleanEmail,
      passwordHash: hashPassword(password),
      fullName: fullName.trim(),
      referralCode: `${fullName.trim().split(' ')[0].toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'SPACE'}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
      referredByCustomerId: referrer?.id,
      createdAt: new Date().toISOString(),
    };
    db.customers.push(newCustomer);
    saveDb(db);

    const token = signSessionToken({ sub: newCustomer.id, role: 'customer', email: newCustomer.email });
    res.status(201).json({
      token,
      customer: {
        id: newCustomer.id,
        email: newCustomer.email,
        fullName: newCustomer.fullName,
        referralCode: newCustomer.referralCode,
        createdAt: newCustomer.createdAt,
      },
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const db = getDb();
    const { email, password } = req.body as { email?: string; password?: string };
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    const customer = db.customers.find((c) => c.email.toLowerCase() === cleanEmail);
    if (!customer || !verifyPassword(password, customer.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const token = signSessionToken({ sub: customer.id, role: 'customer', email: customer.email });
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

  app.get('/api/account/me', requireCustomer, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const customer = db.customers.find((c) => c.id === req.auth!.sub);
    if (!customer) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }

    const orders = db.orders.filter(
      (o) => o.customerId === customer.id || o.customerEmail.toLowerCase() === customer.email.toLowerCase()
    );
    const savedBuilds = db.savedBuilds.filter((b) => b.customerId === customer.id);
    const referrals = db.referralLedger.filter((r) => r.referrerCustomerId === customer.id);

    const insights = {
      totalOrders: orders.length,
      totalSavedBuilds: savedBuilds.length,
      totalBundleSavings: Math.round(
        orders.reduce((sum, o) => sum + o.buildTierDiscountDisplay + o.storefrontSaleSavingsDisplay, 0) * 100
      ) / 100,
      totalReferralEarningsUsd: Math.round(
        referrals.reduce((sum, r) => sum + r.commissionUsd, 0) * 100
      ) / 100,
    };

    res.json({
      customer: {
        id: customer.id,
        email: customer.email,
        fullName: customer.fullName,
        referralCode: customer.referralCode,
        createdAt: customer.createdAt,
      },
      orders,
      savedBuilds,
      promotions: db.promotions,
      referrals,
      referralRules: db.referralRules,
      insights,
    });
  });

  // ---------------------------------------------------------------------------
  // Admin Auth (Env Passcode OR First-Run Atomic Claim) & Admin APIs
  // ---------------------------------------------------------------------------
  app.get('/api/admin/auth/status', (req, res) => {
    const db = getDb();
    const usesEnvPasscode = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    const needsClaim = !usesEnvPasscode && !db.adminCredentialHash;
    res.json({ needsClaim, usesEnvPasscode });
  });

  app.post('/api/admin/auth/claim', (req, res) => {
    const db = getDb();
    const usesEnvPasscode = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    if (usesEnvPasscode || db.adminCredentialHash) {
      res.status(403).json({ error: 'Admin access is already configured.' });
      return;
    }
    const { passcode } = req.body as { passcode?: string };
    if (!passcode || passcode.length < 8) {
      res.status(400).json({ error: 'Choose an admin password of at least 8 characters.' });
      return;
    }
    db.adminCredentialHash = hashPassword(passcode);
    saveDb(db);
    const token = signSessionToken({ sub: 'admin-owner', role: 'admin', email: 'admin@spacebuilds' });
    res.status(201).json({ token });
  });

  app.post('/api/admin/auth/login', (req, res) => {
    const db = getDb();
    const { passcode } = req.body as { passcode?: string };
    if (!passcode) {
      res.status(400).json({ error: 'Admin passcode is required.' });
      return;
    }
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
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
    const token = signSessionToken({ sub: 'admin-owner', role: 'admin', email: 'admin@spacebuilds' });
    res.json({ token });
  });

  app.get('/api/admin/overview', requireAdmin, (req, res) => {
    const db = getDb();
    res.json({
      storeProfile: db.storeProfile,
      themes: db.themes,
      brandColors: db.brandColors,
      currencies: db.currencies,
      socialAccounts: db.socialAccounts,
      legalDocuments: db.legalDocuments,
      analytics: db.analytics,
      referralRules: db.referralRules,
      adminGuide: db.adminGuide,
      products: db.products,
      builds: db.builds,
      orders: db.orders,
      promotions: db.promotions,
    });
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

  // ---------------------------------------------------------------------------
  // Vite Middleware (Dev) or Static Assets (Prod) + Server-Driven SEO Head Injection
  // ---------------------------------------------------------------------------
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.use('/{*splat}', async (req, res, next) => {
      if (req.originalUrl.startsWith('/api/')) {
        next();
        return;
      }
      try {
        const db = getDb();
        let template = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf-8');
        template = await vite.transformIndexHtml(req.originalUrl, template);
        const ssrTags = buildSsrHeadTags(req, db);
        const html = template.replace('<!--SSR_HEAD-->', ssrTags);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(html);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { index: false }));
    app.use('/{*splat}', (req, res, next) => {
      if (req.originalUrl.startsWith('/api/')) {
        next();
        return;
      }
      const db = getDb();
      const template = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8');
      const ssrTags = buildSsrHeadTags(req, db);
      res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(template.replace('<!--SSR_HEAD-->', ssrTags));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Space Builds server running at http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Space Builds server:', err);
  process.exit(1);
});
