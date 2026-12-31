import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import type {
  CartQuoteRequest,
  CurrencyCode,
  CustomBuild,
  FulfillmentStatus,
  InventoryAdjustmentReason,
  LegalDocument,
  Order,
  Product,
  ProductImageItem,
  ReferralRuleConfig,
  SavedBuild,
  SetupChecklistItem,
  SetupStatusPayload,
  ShippingRuleConfig,
  SocialAccount,
  StorefrontFaqItem,
  StorefrontFaqTopic,
  StoreVerticalPresetId,
  ThemeKey,
} from '../src/types';
import {
  getEffectiveFulfillmentStatus,
  toLegacyStatusFromFulfillment,
} from '../src/lib/orderStatus';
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
import {
  createPaymentAdapter,
  minorUnitsToDisplay,
  StripeValidationError,
  verifyPaymentMatchesOrder,
  type PaymentAdapter,
} from './payments';
import {
  calculateCartQuote,
  getAllowedSwapProductsForSlot,
  validateBuildConfiguration,
  validateStrictCategorySwap,
} from './pricing';
import {
  exportCatalogCsv,
  getSampleCsv,
  validateCsvImport,
  type CsvImportKind,
} from './csvCatalog';
import {
  MediaValidationError,
  processUploadedImage,
  sanitizeSafeMediaUrl,
} from './media';
import {
  buildNeutralLegalDocuments,
  sanitizeOrderPrefix,
  VERTICAL_PRESET_LIST,
  VERTICAL_PRESETS,
} from './verticalPresets';
import { createDefaultShippingRules, quoteShippingForCart, validateShippingRulesInput } from './shipping';
import {
  EMAIL_TEMPLATE_KEYS,
  renderTransactionalEmail,
  type EmailTemplateKey,
  type EmailTemplatePayloadMap,
} from './emailTemplates';
import {
  buildValidatedColorScheme,
  generateCsrfToken,
  generateOrderTrackingToken,
  generatePasswordResetToken,
  generateSessionToken,
  hashOrderTrackingToken,
  hashPassword,
  hashPasswordResetToken,
  hashSessionToken,
  redactSensitiveValue,
  sanitizeExternalUrl,
  SESSION_TTL_SECONDS,
  validateBrandColorInputs,
  verifyOrderTrackingToken,
  verifyPassword,
  verifyPasswordResetHash,
  type SessionTokenPayload,
} from './security';
import {
  buildOtpAuthUri,
  decryptTotpSecret,
  encryptTotpSecret,
  generateRecoveryCodes,
  generateTotpSecret,
  verifyAndConsumeRecoveryCode,
  verifyTotpCode,
} from './totp';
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
  appendAdminAuditLog,
  claimWebhookEvent,
  completeWebhookEvent,
  ConcurrencyConflictError,
  createSession,
  deleteMediaAsset,
  deleteSavedBuild,
  deleteSession,
  ensureInventoryItems,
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
  getMediaAssetById,
  getOrderTrackingTokenHash,
  getRepository,
  insertCustomer,
  insertSavedBuild,
  InsufficientStockError,
  issuePasswordResetToken,
  listActivePasswordResetTokens,
  listAdminAuditLogs,
  listCustomers,
  listInventoryAdjustments,
  listInventoryItems,
  listMediaAssets,
  listOrders,
  listOrdersSince,
  listReferralLedger,
  listSavedBuilds,
  listStockReservationsForOrder,
  listWebhookEvents,
  mutateDb,
  releaseExpiredStockReservations,
  revokeSessionsForSubject,
  saveDb,
  saveMediaAsset,
  setProductStockFromAdmin,
  updateMediaAssetMeta,
  updateOrder,
  updateReferralLedgerEntry,
  updateSavedBuild,
  withTransaction,
} from './store';
import { createInitialSeedDatabase } from './store';
import { isOriginAllowed } from './httpSecurity';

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

const CUSTOMER_SESSION_COOKIE = 'sb_customer_session';
const ADMIN_SESSION_COOKIE = 'sb_admin_session';
const CSRF_COOKIE_NAME = 'sb_csrf';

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

function getCookie(req: Request, name: string): string | undefined {
  const value = parseCookies(req)[name];
  return value ? value : undefined;
}

function isSecureCookieContext(req: Request, isProduction: boolean): boolean {
  if (isProduction) return true;
  if (req.secure) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return proto === 'https';
}

function serializeCookie(opts: {
  name: string;
  value?: string;
  secure: boolean;
  httpOnly: boolean;
  maxAgeSeconds: number;
}): string {
  const parts = [
    `${opts.name}=${opts.value || ''}`,
    'Path=/',
  ];
  if (opts.httpOnly) parts.push('HttpOnly');
  if (opts.secure) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  parts.push(opts.value ? `Max-Age=${opts.maxAgeSeconds}` : 'Max-Age=0');
  return parts.join('; ');
}

function appendSetCookie(res: Response, cookieHeader: string): void {
  const prev = res.getHeader('Set-Cookie');
  if (!prev) {
    res.setHeader('Set-Cookie', cookieHeader);
  } else if (Array.isArray(prev)) {
    res.setHeader('Set-Cookie', [...prev, cookieHeader]);
  } else {
    res.setHeader('Set-Cookie', [String(prev), cookieHeader]);
  }
}

function setRoleSessionCookie(
  req: Request,
  res: Response,
  role: SessionTokenPayload['role'],
  token: string,
  isProduction: boolean
): void {
  const name = role === 'admin' ? ADMIN_SESSION_COOKIE : CUSTOMER_SESSION_COOKIE;
  const secure = isSecureCookieContext(req, isProduction);
  appendSetCookie(
    res,
    serializeCookie({ name, value: token, secure, httpOnly: true, maxAgeSeconds: SESSION_TTL_SECONDS })
  );
  if (!getCookie(req, CSRF_COOKIE_NAME)) {
    appendSetCookie(
      res,
      serializeCookie({
        name: CSRF_COOKIE_NAME,
        value: generateCsrfToken(),
        secure,
        httpOnly: false,
        maxAgeSeconds: SESSION_TTL_SECONDS,
      })
    );
  }
}

function clearRoleSessionCookie(
  req: Request,
  res: Response,
  role: SessionTokenPayload['role'],
  isProduction: boolean
): void {
  const name = role === 'admin' ? ADMIN_SESSION_COOKIE : CUSTOMER_SESSION_COOKIE;
  const secure = isSecureCookieContext(req, isProduction);
  appendSetCookie(
    res,
    serializeCookie({ name, value: '', secure, httpOnly: true, maxAgeSeconds: 0 })
  );
}

async function resolveSessionToken(raw: string | undefined): Promise<SessionTokenPayload | null> {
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

// Strict role-cookie isolation: customer cookies never satisfy admin auth,
// and admin cookies never impersonate customer sessions.
async function resolveCustomerSession(req: Request): Promise<SessionTokenPayload | null> {
  const cookieToken = getCookie(req, CUSTOMER_SESSION_COOKIE);
  const bearerToken = extractBearerToken(req);
  const resolved = await resolveSessionToken(cookieToken || bearerToken);
  if (!resolved || resolved.role !== 'customer') return null;
  return resolved;
}

async function resolveAdminSession(req: Request): Promise<SessionTokenPayload | null> {
  const cookieToken = getCookie(req, ADMIN_SESSION_COOKIE);
  const bearerToken = extractBearerToken(req);
  const resolved = await resolveSessionToken(cookieToken || bearerToken);
  if (!resolved || resolved.role !== 'admin') return null;
  return resolved;
}

async function issueSession(
  req: Request,
  res: Response,
  payload: { sub: string; role: SessionTokenPayload['role']; email: string },
  isProduction: boolean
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
  setRoleSessionCookie(req, res, payload.role, token, isProduction);
  return token;
}

async function requireCustomer(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const payload = await resolveCustomerSession(req);
  if (!payload) {
    res.status(401).json({ error: 'Customer authentication required.' });
    return;
  }
  req.auth = payload;
  next();
}

async function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const payload = await resolveAdminSession(req);
  if (!payload) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  req.auth = payload;
  next();
}

function extractGuestTrackingToken(req: Request): string | undefined {
  const headerToken = req.headers['x-order-tracking-token'];
  if (typeof headerToken === 'string' && headerToken.trim()) return headerToken.trim();
  const queryToken = req.query.token;
  if (typeof queryToken === 'string' && queryToken.trim()) return queryToken.trim();
  const bodyToken = (req.body as { trackingToken?: unknown } | undefined)?.trackingToken;
  if (typeof bodyToken === 'string' && bodyToken.trim()) return bodyToken.trim();
  return undefined;
}

async function verifyOrderAccess(
  req: Request,
  order: Order,
  options: { customerEmail?: string } = {}
): Promise<boolean> {
  const adminAuth = await resolveAdminSession(req);
  if (adminAuth) return true;

  const customerAuth = await resolveCustomerSession(req);
  if (
    customerAuth &&
    (order.customerId === customerAuth.sub ||
      order.customerEmail.toLowerCase() === customerAuth.email.toLowerCase())
  ) {
    return true;
  }

  const storedHash = await getOrderTrackingTokenHash(order.orderNumber);
  const candidateToken = extractGuestTrackingToken(req);
  if (storedHash) {
    return verifyOrderTrackingToken(candidateToken, storedHash);
  }

  // Legacy orders created before Phase 3 lack a tracking token hash; still
  // require matching verified email rather than exposing data by order number alone.
  const email = (options.customerEmail || '').trim().toLowerCase();
  return Boolean(email && order.customerEmail.toLowerCase() === email);
}

async function logAdminAudit(
  req: AuthenticatedRequest,
  action: string,
  targetType: string,
  targetId: string | undefined,
  details: { before?: unknown; after?: unknown; metadata?: Record<string, unknown> } = {}
): Promise<void> {
  try {
    await appendAdminAuditLog({
      id: `aud-${crypto.randomBytes(6).toString('hex')}`,
      actorSub: req.auth?.sub || 'admin-owner',
      actorRole: req.auth?.role || 'admin',
      actorEmail: req.auth?.email || 'admin@spacebuilds',
      action,
      targetType,
      targetId,
      before: details.before !== undefined ? redactSensitiveValue(details.before) : undefined,
      after: details.after !== undefined ? redactSensitiveValue(details.after) : undefined,
      metadata: details.metadata
        ? (redactSensitiveValue(details.metadata) as Record<string, unknown>)
        : undefined,
      ipAddress: getClientIp(req),
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[SpaceBuilds:audit] Failed to persist admin audit log:', err);
  }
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

  const sendBrandedEmail = async <K extends EmailTemplateKey>(
    to: string,
    template: K,
    data: EmailTemplatePayloadMap[K]
  ): Promise<void> => {
    const db = getDb();
    const rendered = renderTransactionalEmail(
      template,
      { storeProfile: db.storeProfile, primaryHex: db.brandColors?.primaryHex },
      data
    );
    await emailAdapter.send({
      to,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
    });
  };

  const getInventoryOverlay = async () => {
    const db = getDb();
    await ensureInventoryItems(
      db.products.map((p) => ({
        sku: p.sku,
        onHandQty: Math.max(0, Math.floor(p.stockQty ?? 0)),
        lowStockThreshold: p.lowStockThreshold ?? 5,
      }))
    );
    const items = await listInventoryItems();
    return new Map(items.map((i) => [i.sku.toUpperCase(), i]));
  };

  const enrichProductsWithStock = async (products: Product[]): Promise<Product[]> => {
    const map = await getInventoryOverlay();
    return products.map((p) => {
      const inv = map.get(p.sku.toUpperCase());
      if (!inv) return p;
      const availableQty = Math.max(0, inv.onHandQty - inv.reservedQty);
      return {
        ...p,
        stockQty: inv.onHandQty,
        reservedQty: inv.reservedQty,
        availableQty,
        lowStockThreshold: inv.lowStockThreshold,
      };
    });
  };

  // Safe CSV cell escaper that prevents spreadsheet formula execution
  const csvCell = (raw: unknown): string => {
    let str = String(raw ?? '');
    if (/^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    return `"${str.replace(/"/g, '""')}"`;
  };

  app.set('trust proxy', 1);
  app.use(applySecurityAndCorsMiddleware(env));

  // Compatibility guard for serverless platforms (like Vercel) that may pre-parse req.body
  app.use((req, _res, next) => {
    if (req.body !== undefined && typeof req.body === 'object' && !('_body' in req)) {
      (req as Request & { _body?: boolean })._body = true;
    }
    next();
  });
  app.use('/api/admin/media/upload', express.json({ limit: '8mb' }));
  app.use('/api/admin/catalog/csv', express.json({ limit: '4mb' }));
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as AuthenticatedRequest).rawBody = buf;
      },
    })
  );

  // CSRF protection for cookie-authenticated mutating API requests
  app.use((req, res, next) => {
    const method = req.method.toUpperCase();
    if (
      !req.path.startsWith('/api/') ||
      req.path.startsWith('/api/payments/webhook/') ||
      method === 'GET' ||
      method === 'HEAD' ||
      method === 'OPTIONS'
    ) {
      next();
      return;
    }

    const cookies = parseCookies(req);
    const hasSessionCookie = Boolean(
      cookies[CUSTOMER_SESSION_COOKIE] || cookies[ADMIN_SESSION_COOKIE]
    );
    if (!hasSessionCookie) {
      next();
      return;
    }

    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    if (origin && !isOriginAllowed(origin, req, env)) {
      res.status(403).json({ error: 'Cross-site request blocked by CSRF policy.' });
      return;
    }

    const csrfCookie = cookies[CSRF_COOKIE_NAME];
    const csrfHeader =
      typeof req.headers['x-csrf-token'] === 'string' ? req.headers['x-csrf-token'].trim() : '';
    const hasValidDoubleSubmit = Boolean(
      csrfCookie && csrfHeader && timingSafeStringMatch(csrfHeader, csrfCookie)
    );
    const requestedWith =
      typeof req.headers['x-requested-with'] === 'string'
        ? req.headers['x-requested-with'].trim()
        : '';
    const hasCustomHeader = requestedWith === 'SpaceBuilds' || requestedWith === 'XMLHttpRequest';
    const hasAllowedOrigin = Boolean(origin && isOriginAllowed(origin, req, env));

    const secFetchSite =
      typeof req.headers['sec-fetch-site'] === 'string'
        ? req.headers['sec-fetch-site'].toLowerCase()
        : '';
    if (secFetchSite === 'cross-site' && !hasValidDoubleSubmit && !hasAllowedOrigin) {
      res.status(403).json({ error: 'Cross-site request blocked by CSRF policy.' });
      return;
    }

    if (!hasValidDoubleSubmit && !hasCustomHeader && !hasAllowedOrigin) {
      res.status(403).json({ error: 'CSRF verification failed. Refresh and try again.' });
      return;
    }

    next();
  });

  // Enforce optional ADMIN_REQUIRE_2FA for non-auth admin mutations
  const requireAdminWith2fa: express.RequestHandler = async (req, res, next) => {
    await requireAdmin(req as AuthenticatedRequest, res, () => {
      if (env.adminRequire2fa && !getDb().adminTotp?.enabled) {
        res.status(403).json({
          error: 'Two-factor authentication enrollment is required before performing admin actions.',
          requiresTotpEnrollment: true,
        });
        return;
      }
      next();
    });
  };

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

    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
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
      verticalId: db.storeProfile.verticalId || 'computer-hardware',
      terminology: db.storeProfile.terminology || storeConfig.terminology,
      compatibilityGroups: db.storeProfile.compatibilityGroups || storeConfig.compatibilityGroups,
      categories: db.storeProfile.categories || storeConfig.categories,
      orderNumberPrefix: sanitizeOrderPrefix(db.storeProfile.orderNumberPrefix, 'SB'),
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

    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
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

  app.get('/api/catalog/products', async (req, res) => {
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

    const enrichedItems = await enrichProductsWithStock(pagedItems);

    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
    res.json({
      products: enrichedItems,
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

  app.get('/api/catalog/products/:slugOrSku', async (req, res) => {
    const db = getDb();
    const key = req.params.slugOrSku;
    const rawProduct = db.products.find(
      (p) => p.isActive && (p.slug === key || p.sku.toLowerCase() === key.toLowerCase())
    );
    if (!rawProduct) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const bySku = new Map(db.products.filter((p) => p.isActive).map((p) => [p.sku, p]));
    let rawRelatedProducts = rawProduct.relatedAddOnSkus
      .map((sku) => bySku.get(sku))
      .filter((p): p is Product => Boolean(p && p.sku !== rawProduct.sku));

    // Guarantee every product listing surfaces helpful related add-ons
    if (rawRelatedProducts.length === 0) {
      rawRelatedProducts = db.products
        .filter((p) => p.isActive && p.sku !== rawProduct.sku && p.categorySlug !== rawProduct.categorySlug)
        .slice(0, 4);
    }

    const [product, ...relatedProducts] = await enrichProductsWithStock([rawProduct, ...rawRelatedProducts]);
    res.json({ product, relatedProducts });
  });

  app.get('/api/builds/:slug', async (req, res) => {
    const db = getDb();
    const build = db.builds.find((b) => b.slug === req.params.slug && b.isActive);
    if (!build) {
      res.status(404).json({ error: 'Custom build not found.' });
      return;
    }

    const enrichedActive = await enrichProductsWithStock(db.products.filter((p) => p.isActive));
    const bySku = new Map(enrichedActive.map((p) => [p.sku, p]));
    const swapPools: Record<string, Product[]> = {};
    const slotDefaults: Record<string, Product | undefined> = {};

    for (const slot of build.slots) {
      swapPools[slot.id] = getAllowedSwapProductsForSlot(db, build, slot.id).map(
        (p) => bySku.get(p.sku) || p
      );
      slotDefaults[slot.id] = bySku.get(slot.defaultSku) || swapPools[slot.id][0];
    }

    const allowedGroupSet = new Set(build.slots.flatMap((s) => s.allowedSwapGroups));
    const extraCandidates = enrichedActive.filter(
      (p) => allowedGroupSet.has(p.swapGroup) || p.builds.includes(build.name)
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

  app.post('/api/builds/:slug/validate-config', (req, res) => {
    const db = getDb();
    const { items } = (req.body || {}) as {
      items?: Array<{ slotId: string; sku: string; qty: number; included: boolean }>;
    };
    if (!Array.isArray(items)) {
      res.status(400).json({ error: 'items array is required.' });
      return;
    }
    const evaluation = validateBuildConfiguration(db, req.params.slug, items);
    res.status(evaluation.valid ? 200 : 422).json({
      valid: evaluation.valid,
      violations: evaluation.violations,
    });
  });

  app.get('/api/shipping/methods', (_req, res) => {
    const db = getDb();
    const rules = db.shippingRules || createDefaultShippingRules(db.storeProfile.city);
    res.json({
      enabled: rules.enabled,
      restrictedCountries: rules.restrictedCountries,
      defaultZoneId: rules.defaultZoneId,
      reservationTtlMinutes: rules.reservationTtlMinutes,
      zones: rules.zones.filter((z) => z.isActive),
      productRules: rules.productRules,
    });
  });

  app.post('/api/shipping/quote', (req, res) => {
    const db = getDb();
    const body = (req.body || {}) as {
      currency?: CurrencyCode;
      countryCode?: string;
      region?: string;
      shippingMethodId?: string;
      subtotalDisplay?: number;
      items?: Array<{ sku: string; qty: number }>;
    };
    const currency =
      db.currencies.find((c) => c.code === (body.currency || db.storeProfile.baseCurrency)) ||
      db.currencies[0];
    const quote = quoteShippingForCart(
      db.shippingRules,
      currency,
      {
        countryCode: body.countryCode || 'US',
        region: body.region,
        shippingMethodId: body.shippingMethodId,
        subtotalAfterDiscountsDisplay: Math.max(0, Number(body.subtotalDisplay) || 0),
        items: Array.isArray(body.items) ? body.items : [],
      },
      db.storeProfile.city
    );
    res.json(quote);
  });

  app.post('/api/cart/quote', (req, res) => {
    const db = getDb();
    const body = req.body as CartQuoteRequest;
    const quote = calculateCartQuote(db, body);
    res.json(quote);
  });

  app.post('/api/builds/save', async (req: AuthenticatedRequest, res) => {
    const payload = await resolveCustomerSession(req);
    const customer = payload ? await findCustomerById(payload.sub) : null;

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
    const shareToken = crypto.randomBytes(16).toString('hex');
    const isPublic = Boolean(body.isPublic);
    const saved: SavedBuild = {
      id: `saved-${crypto.randomBytes(4).toString('hex')}`,
      customerId: payload ? payload.sub : undefined,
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
    const caller = await resolveCustomerSession(req);
    const isOwner = Boolean(caller && found.customerId && caller.sub === found.customerId);
    res.json({
      savedBuild: isOwner ? found : { ...found, customerId: undefined },
    });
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
    const auth = await resolveCustomerSession(req);
    const body = req.body as {
      customerEmail: string;
      customerName: string;
      shippingAddress: string;
      shippingCountry?: string;
      shippingRegion?: string;
      shippingMethodId?: string;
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
      const mergedQuoteInput: CartQuoteRequest = {
        ...body.quoteInput,
        shippingCountry: body.shippingCountry || body.quoteInput?.shippingCountry,
        shippingRegion: body.shippingRegion || body.quoteInput?.shippingRegion,
        shippingMethodId: body.shippingMethodId || body.quoteInput?.shippingMethodId,
      };
      const quote = calculateCartQuote(db, mergedQuoteInput);
      const totalLinesCount =
        quote.standaloneLines.length +
        quote.buildResults.reduce((sum, b) => sum + b.lines.length, 0);

      if (totalLinesCount === 0) {
        throw new Error('EMPTY_CART');
      }

      if (quote.shippingQuote && !quote.shippingQuote.allowed) {
        res.status(400).json({
          error: quote.shippingQuote.restrictionReason || 'Shipping is unavailable for this destination.',
        });
        return;
      }

      // Pre-validate exact chargeable minor units BEFORE creating an order row (never inflate charges)
      const expectedMinor = paymentAdapter.validateCheckoutAmount(
        quote.grandTotalDisplay,
        quote.currency.code
      );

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

      // Ensure relational inventory items exist for every product in the catalog before locking
      await ensureInventoryItems(
        db.products.map((p) => ({
          sku: p.sku,
          onHandQty: Math.max(0, Math.floor(p.stockQty ?? 0)),
          lowStockThreshold: p.lowStockThreshold ?? 5,
        }))
      );

      const cleanReferralCode = (body.referralCodeUsed || '').trim().toUpperCase();
      const isDemoMode = paymentAdapter.mode === 'demo_manual';
      const nowIso = new Date().toISOString();
      const reservationTtlMinutes = Math.max(
        5,
        Math.min(120, db.shippingRules?.reservationTtlMinutes ?? 15)
      );
      const reservationExpiresAt = new Date(
        Date.now() + reservationTtlMinutes * 60 * 1000
      ).toISOString();
      const guestTrackingToken = generateOrderTrackingToken();
      const guestTrackingTokenHash = hashOrderTrackingToken(guestTrackingToken);
      const selectedShipping = quote.shippingQuote?.selectedMethod;

      // Wrap order sequence, atomic stock reservation, order insert, tracking hash, and referral ledger in ONE transaction
      const order = await withTransaction(async (tx) => {
        const orderNumber = await tx.nextOrderNumber();

        // Atomically check & reserve stock across standalone products AND bundle components combined
        const reservation = await tx.reserveStockForOrder({
          orderNumber,
          items: itemsSummary.map((i) => ({ sku: i.sku, qty: i.qty, name: i.name })),
          expiresAt: reservationExpiresAt,
          nowIso,
          actor: auth?.email || body.customerEmail.trim(),
        });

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
          customerId: auth ? auth.sub : undefined,
          customerEmail: body.customerEmail.trim(),
          customerName: body.customerName.trim(),
          shippingAddress: body.shippingAddress.trim(),
          shippingCountry: quote.shippingQuote?.countryCode,
          shippingRegion: quote.shippingQuote?.region,
          shippingZoneId: selectedShipping?.zoneId,
          shippingZoneName: selectedShipping?.zoneName,
          shippingMethodId: selectedShipping?.methodId,
          shippingMethodName: selectedShipping?.label,
          shippingCostDisplay: quote.shippingCostDisplay ?? 0,
          estimatedDeliveryWindow: selectedShipping?.estimatedDeliveryWindow,
          isLocalPickup: selectedShipping?.isLocalPickup,
          currencyCode: quote.currency.code,
          subtotalDisplay: quote.subtotalDisplay,
          storefrontSaleSavingsDisplay: quote.storefrontSaleSavingsDisplay,
          buildTierDiscountDisplay: quote.buildTierDiscountDisplay,
          promoDiscountDisplay: quote.promoDiscountDisplay,
          grandTotalDisplay: quote.grandTotalDisplay,
          status: 'Pending Payment',
          fulfillmentStatus: 'Pending Payment',
          paymentStatus: isDemoMode ? 'manual_demo' : 'pending_payment',
          paymentProvider: paymentAdapter.providerId,
          amountMinorExpected: expectedMinor,
          stockState: reservation.reservationIds.length > 0 ? 'reserved' : 'none',
          stockReservationIds: reservation.reservationIds,
          stockReservationExpiresAt: reservation.expiresAt,
          internalNotes: [],
          referralCodeUsed: attributedReferrerId ? cleanReferralCode : undefined,
          buildSlugs: Array.from(new Set(quote.buildResults.map((b) => b.buildSlug))),
          itemsSummary,
          trackingEvents: [
            {
              statusLabel: isDemoMode ? 'Order Recorded (Manual / Demo)' : 'Awaiting Payment',
              location: `${db.storeProfile.city} Hub`,
              note: isDemoMode
                ? `Order recorded in Manual / Demo mode (no online charge). Stock held for ${reservationTtlMinutes} minutes.`
                : `Checkout session initiated. Stock reserved for ${reservationTtlMinutes} minutes pending payment settlement.`,
              timestamp: nowIso,
            },
          ],
          createdAt: nowIso,
        };

        await tx.insertOrder(nextOrder);
        await tx.setOrderTrackingTokenHash(orderNumber, guestTrackingTokenHash);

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
      (req as AuthenticatedRequest & { _trackingToken?: string })._trackingToken = guestTrackingToken;
    } catch (err) {
      if ((err as Error).message === 'EMPTY_CART') {
        res.status(400).json({ error: 'Your cart is empty.' });
        return;
      }
      if (err instanceof InsufficientStockError) {
        res.status(409).json({
          error: err.message,
          code: 'INSUFFICIENT_STOCK',
          items: err.items,
        });
        return;
      }
      if (err instanceof StripeValidationError) {
        res.status(400).json({ error: err.message });
        return;
      }
      throw err;
    }

    const order = createdOrder!;
    const quote = computedQuote!;
    const baseUrl = resolveRequestBaseUrl(req, env.appUrl);
    const trackingToken = (req as AuthenticatedRequest & { _trackingToken?: string })._trackingToken!;
    const trackingUrl = `${baseUrl}/track?order=${encodeURIComponent(order.orderNumber)}&token=${encodeURIComponent(trackingToken)}`;

    try {
      const payment = await paymentAdapter.createCheckout({
        order,
        currency: quote.currency.code,
        amountDisplay: quote.grandTotalDisplay,
        successUrl: `${trackingUrl}&payment=submitted`,
        cancelUrl: `${trackingUrl}&payment=cancelled`,
        idempotencyKey: `checkout-${order.orderNumber}-${order.amountMinorExpected ?? 0}-${quote.currency.code}`,
      });

      const createdTarget = await findOrderByNumber(order.orderNumber);
      if (createdTarget) {
        createdTarget.paymentSessionId = payment.sessionId;
        createdTarget.paymentStatus = payment.paymentStatus;
        if (typeof payment.amountMinorExpected === 'number') {
          createdTarget.amountMinorExpected = payment.amountMinorExpected;
        }
        createdOrder = createdTarget;
        await updateOrder(createdTarget);
      }

      // Merchant-branded confirmation email with private guest tracking link
      sendBrandedEmail(order.customerEmail, 'order_confirmation', {
        order: createdOrder || order,
        trackingUrl,
      }).catch(() => {});

      res.status(201).json({ order: createdOrder, quote, payment, trackingToken, trackingUrl });
    } catch (err) {
      const failedTarget = await withTransaction(async (tx) => {
        const target = await tx.findOrderByNumber(order.orderNumber);
        if (target) {
          target.paymentStatus = 'failed';
          target.fulfillmentStatus = 'Payment Failed';
          target.stockState = 'released';
          target.trackingEvents.push({
            statusLabel: 'Payment Initialization Failed',
            location: `${getDb().storeProfile.city} Hub`,
            note: (err as Error).message,
            timestamp: new Date().toISOString(),
          });
          await tx.releaseStockReservationsForOrder({
            orderNumber: target.orderNumber,
            reason: 'order_cancelled',
            nowIso: new Date().toISOString(),
            actor: 'system',
            note: 'Payment session failed to initialize; stock reservation released.',
          });
          await tx.updateOrder(target);
        }
        return target;
      });
      if (failedTarget) {
        sendBrandedEmail(failedTarget.customerEmail, 'payment_failure', {
          order: failedTarget,
          reason: (err as Error).message,
          retryUrl: trackingUrl,
        }).catch(() => {});
      }
      res.status(502).json({
        error: (err as Error).message || 'Unable to initialize payment session.',
        orderNumber: order.orderNumber,
        trackingToken,
        trackingUrl,
      });
    }
  });

  app.post('/api/orders/:orderNumber/retry-payment', checkoutLimiter, async (req: AuthenticatedRequest, res) => {
    if (!paymentAdapter.supportsRetry || paymentAdapter.mode === 'demo_manual') {
      res.status(400).json({ error: 'Online payment retry is not active in Manual / Demo mode.' });
      return;
    }

    const email = String((req.body as { email?: string })?.email || '').trim().toLowerCase();
    const order = await findOrderByNumber(String(req.params.orderNumber || ''));
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const ownsOrder = await verifyOrderAccess(req, order, { customerEmail: email });
    if (!ownsOrder) {
      res.status(403).json({
        error: 'Order verification required. Sign in as the order owner or use your private tracking link.',
      });
      return;
    }
    if (order.paymentStatus === 'paid' || order.status === 'Confirmed') {
      res.status(409).json({ error: 'This order has already been paid.' });
      return;
    }

    const baseUrl = resolveRequestBaseUrl(req, env.appUrl);
    const guestToken = extractGuestTrackingToken(req);
    const tokenQuery = guestToken ? `&token=${encodeURIComponent(guestToken)}` : '';
    const retryBucket = Math.floor(Date.now() / 60_000);
    let payment;
    try {
      payment = await paymentAdapter.createCheckout({
        order,
        currency: order.currencyCode,
        amountDisplay: order.grandTotalDisplay,
        successUrl: `${baseUrl}/track?order=${encodeURIComponent(order.orderNumber)}${tokenQuery}&payment=submitted`,
        cancelUrl: `${baseUrl}/track?order=${encodeURIComponent(order.orderNumber)}${tokenQuery}&payment=cancelled`,
        idempotencyKey: `checkout-retry-${order.orderNumber}-${retryBucket}`,
      });
    } catch (err) {
      if (err instanceof StripeValidationError) {
        res.status(400).json({ error: err.message });
        return;
      }
      res.status(502).json({ error: (err as Error).message || 'Unable to retry payment session.' });
      return;
    }

    const retryTarget = await findOrderByNumber(order.orderNumber);
    if (retryTarget) {
      retryTarget.status = 'Pending Payment';
      retryTarget.paymentStatus = 'pending_payment';
      retryTarget.paymentSessionId = payment.sessionId;
      if (typeof payment.amountMinorExpected === 'number') {
        retryTarget.amountMinorExpected = payment.amountMinorExpected;
      }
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
    const email = String((req.body as { email?: string })?.email || '').trim().toLowerCase();

    try {
      const db = getDb();
      const targetOrderNumber = String(req.params.orderNumber || '').trim();
      const existingOrder = await findOrderByNumber(targetOrderNumber);
      if (!existingOrder) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      const ownsOrder = await verifyOrderAccess(req, existingOrder, { customerEmail: email });
      if (!ownsOrder) {
        res.status(403).json({
          error: 'Order verification required. Sign in as the order owner or use your private tracking link.',
        });
        return;
      }

      const updatedOrder = await withTransaction(async (tx) => {
        const order = await tx.findOrderByNumber(targetOrderNumber);
        if (!order) throw new Error('NOT_FOUND');
        if (order.paymentStatus === 'paid' || order.status === 'Shipped' || order.status === 'Delivered') {
          throw new Error('CANNOT_CANCEL');
        }

        order.status = 'Cancelled';
        order.fulfillmentStatus = 'Cancelled';
        order.paymentStatus = 'cancelled';
        const nowCancel = new Date().toISOString();
        if (order.stockState === 'reserved') {
          await tx.releaseStockReservationsForOrder({
            orderNumber: order.orderNumber,
            reason: 'order_cancelled',
            nowIso: nowCancel,
            actor: req.auth?.email || existingOrder.customerEmail,
            note: 'Customer cancelled order before payment settlement.',
          });
          order.stockState = 'released';
        }
        order.trackingEvents.push({
          statusLabel: 'Order Cancelled',
          location: `${db.storeProfile.city} Hub`,
          note: 'Order cancelled prior to payment settlement. Stock reservation released.',
          timestamp: nowCancel,
        });
        await tx.updateOrder(order);
        await tx.voidPendingReferralsForOrder(order.orderNumber);
        return order;
      });

      sendBrandedEmail(updatedOrder.customerEmail, 'order_cancelled', {
        order: updatedOrder,
        reason: 'Your order was cancelled prior to payment settlement and any stock hold has been released.',
      }).catch(() => {});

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
    const nowIso = new Date().toISOString();

    // Stage 1: Claim event as 'received' (NEVER mark 'processed' before business work succeeds).
    // Already-processed/ignored events return 200 duplicate immediately; failed or stale events retry cleanly.
    const claim = await claimWebhookEvent({
      eventId: event.eventId,
      provider: event.provider,
      eventType: event.rawEventType || event.type,
      orderNumber: event.orderNumber,
      processedAt: nowIso,
    });
    if (!claim.claimed) {
      if (claim.status === 'received') {
        res.status(409).json({
          received: false,
          inProgress: true,
          error: 'Webhook event is currently being processed by another worker.',
        });
        return;
      }
      res.json({
        received: true,
        duplicate: true,
        status: claim.status,
        orderNumber: event.orderNumber,
      });
      return;
    }

    // Stage 2: Execute order/payment/referral updates AND final event completion atomically.
    try {
      const outcome = await withTransaction(async (tx) => {
        const order =
          (event.orderNumber ? await tx.findOrderByNumber(event.orderNumber) : null) ||
          (event.sessionId ? await tx.findOrderByPaymentSession(event.sessionId) : null);

        if (event.type === 'ignored') {
          await tx.completeWebhookEvent(event.eventId, 'ignored', { orderNumber: order?.orderNumber });
          return { status: 'ignored' as const, mismatch: false, orderNumber: order?.orderNumber };
        }

        if (!order) {
          await tx.completeWebhookEvent(event.eventId, 'processed', { orderNumber: event.orderNumber });
          return { status: 'processed' as const, mismatch: false, orderNumber: event.orderNumber };
        }

        const eventTs = new Date().toISOString();
        const pushUniqueEvent = (label: string, note: string) => {
          const exists = order.trackingEvents.some(
            (ev) => ev.statusLabel === label && ev.note === note
          );
          if (!exists) {
            order.trackingEvents.push({
              statusLabel: label,
              location: `${db.storeProfile.city} Hub`,
              note,
              timestamp: eventTs,
            });
          }
        };

        if (event.type === 'payment_succeeded') {
          const verification = verifyPaymentMatchesOrder(event, order);
          if (!verification.ok) {
            order.paymentMismatchNote = verification.reason;
            pushUniqueEvent(
              'Payment Verification Mismatch',
              `${verification.reason} Order held pending manual review.`
            );
            await tx.updateOrder(order);
            await tx.completeWebhookEvent(event.eventId, 'failed', {
              orderNumber: order.orderNumber,
              errorMessage: verification.reason,
            });
            return {
              status: 'failed' as const,
              mismatch: true,
              reason: verification.reason,
              orderNumber: order.orderNumber,
            };
          }

          const alreadyPaid =
            order.paymentStatus === 'paid' ||
            order.paymentStatus === 'partially_refunded' ||
            order.paymentStatus === 'refunded';
          if (!alreadyPaid) {
            order.paymentStatus = 'paid';
            order.status = order.status === 'Pending Payment' ? 'Confirmed' : order.status;
            order.fulfillmentStatus =
              !order.fulfillmentStatus || order.fulfillmentStatus === 'Pending Payment' || order.fulfillmentStatus === 'Payment Failed'
                ? 'Payment Confirmed'
                : order.fulfillmentStatus;
            order.paymentSettledAt = eventTs;
            order.paymentMismatchNote = undefined;
            if (typeof event.amountTotalMinor === 'number') {
              order.paidAmountMinor = event.amountTotalMinor;
            }
            if (event.currencyCode) {
              order.paidCurrencyCode = event.currencyCode;
            }
            if (event.paymentIntentId) order.paymentIntentId = event.paymentIntentId;
            if (event.paymentReference) order.paymentReference = event.paymentReference;

            // Permanently deduct inventory inside the same transaction
            let lowStockAlerts: Array<{ sku: string; onHandQty: number; availableQty: number; lowStockThreshold: number }> = [];
            if (order.stockState !== 'deducted') {
              const consumed = await tx.consumeStockForOrder({
                orderNumber: order.orderNumber,
                items: order.itemsSummary.map((i) => ({ sku: i.sku, qty: i.qty, name: i.name })),
                nowIso: eventTs,
                actor: 'stripe_webhook',
              });
              if (consumed.deducted) {
                order.stockState = 'deducted';
                lowStockAlerts = consumed.lowStockSkus;
                if (consumed.oversellSkus.length > 0) {
                  pushUniqueEvent(
                    'Inventory Review Required',
                    `Payment settled after hold expiry for SKU(s): ${consumed.oversellSkus.join(', ')}.`
                  );
                }
              }
            }

            pushUniqueEvent(
              'Payment Confirmed',
              'Payment settled and verified (amount, currency, and order ID matched) via Stripe webhook.'
            );
            await tx.updateOrder(order);
            await tx.completeWebhookEvent(event.eventId, 'processed', { orderNumber: order.orderNumber });
            return {
              status: 'processed' as const,
              mismatch: false,
              orderNumber: order.orderNumber,
              emailAction: { type: 'payment_receipt' as const, order: { ...order }, lowStockAlerts },
            };
          }
        } else if (event.type === 'payment_processing') {
          // Checkout completed, but async payment method (ACH/SEPA/Bacs) has NOT settled yet.
          if (order.paymentStatus !== 'paid' && order.paymentStatus !== 'partially_refunded' && order.paymentStatus !== 'refunded') {
            order.paymentStatus = 'pending_payment';
            if (event.paymentIntentId) order.paymentIntentId = event.paymentIntentId;
            if (event.paymentReference) order.paymentReference = event.paymentReference;
            pushUniqueEvent(
              'Checkout Completed — Awaiting Settlement',
              event.reason || 'Customer completed checkout with a delayed payment method. Waiting for final settlement.'
            );
            await tx.updateOrder(order);
          }
        } else if (event.type === 'payment_failed' || event.type === 'payment_expired') {
          if (
            order.paymentStatus !== 'paid' &&
            order.paymentStatus !== 'partially_refunded' &&
            order.paymentStatus !== 'refunded'
          ) {
            order.paymentStatus = event.type === 'payment_expired' ? 'cancelled' : 'failed';
            order.fulfillmentStatus = event.type === 'payment_expired' ? 'Cancelled' : 'Payment Failed';
            if (order.stockState === 'reserved') {
              await tx.releaseStockReservationsForOrder({
                orderNumber: order.orderNumber,
                reason: event.type === 'payment_expired' ? 'reservation_expired' : 'order_cancelled',
                nowIso: eventTs,
                actor: 'stripe_webhook',
                note: event.reason || 'Payment failed or checkout expired; stock released.',
              });
              order.stockState = 'released';
            }
            pushUniqueEvent(
              event.type === 'payment_expired' ? 'Checkout Session Expired' : 'Payment Failed',
              event.reason || 'Payment did not complete.'
            );
            await tx.voidPendingReferralsForOrder(order.orderNumber);
            await tx.updateOrder(order);
            await tx.completeWebhookEvent(event.eventId, 'processed', { orderNumber: order.orderNumber });
            return {
              status: 'processed' as const,
              mismatch: false,
              orderNumber: order.orderNumber,
              emailAction: { type: 'payment_failure' as const, order: { ...order }, reason: event.reason },
            };
          }
        } else if (event.type === 'charge_refunded') {
          const expectedMinor =
            order.paidAmountMinor ??
            order.amountMinorExpected ??
            Math.round(order.grandTotalDisplay * 100);
          const refundedMinor = event.amountRefundedMinor ?? 0;
          order.refundedAmountMinor = Math.max(order.refundedAmountMinor ?? 0, refundedMinor);
          order.refundedAmountDisplay = minorUnitsToDisplay(
            order.refundedAmountMinor,
            order.currencyCode
          );
          const isFull = expectedMinor > 0 && order.refundedAmountMinor >= expectedMinor;
          if (order.paymentStatus !== 'disputed') {
            order.paymentStatus = isFull ? 'refunded' : 'partially_refunded';
            order.fulfillmentStatus = isFull ? 'Refunded' : 'Partially Refunded';
          }
          if (isFull) {
            await tx.voidPendingReferralsForOrder(order.orderNumber);
          }
          pushUniqueEvent(
            isFull ? 'Payment Fully Refunded' : 'Partial Refund Recorded',
            `Stripe reported total refunded amount of ${order.refundedAmountDisplay} ${order.currencyCode}.`
          );
          await tx.updateOrder(order);
        } else if (event.type === 'dispute_opened') {
          order.paymentStatus = 'disputed';
          order.fulfillmentStatus = 'Disputed';
          order.disputeId = event.disputeId || order.disputeId;
          order.disputeStatus = event.disputeStatus || 'open';
          order.disputeReason = event.disputeReason || order.disputeReason;
          order.disputedAt = order.disputedAt || eventTs;
          await tx.voidPendingReferralsForOrder(order.orderNumber);
          pushUniqueEvent(
            'Payment Dispute Opened',
            `Chargeback/dispute flagged by Stripe (${order.disputeReason || 'under review'}).`
          );
          await tx.updateOrder(order);
        } else if (event.type === 'dispute_closed') {
          order.disputeStatus = event.disputeStatus || 'closed';
          if (event.disputeStatus === 'won') {
            const expectedMinor =
              order.paidAmountMinor ??
              order.amountMinorExpected ??
              Math.round(order.grandTotalDisplay * 100);
            const refundedMinor = order.refundedAmountMinor ?? 0;
            order.paymentStatus =
              refundedMinor >= expectedMinor && expectedMinor > 0
                ? 'refunded'
                : refundedMinor > 0
                  ? 'partially_refunded'
                  : 'paid';
            order.fulfillmentStatus =
              order.paymentStatus === 'refunded'
                ? 'Refunded'
                : order.paymentStatus === 'partially_refunded'
                  ? 'Partially Refunded'
                  : 'Payment Confirmed';
          }
          pushUniqueEvent(
            `Payment Dispute Closed (${order.disputeStatus})`,
            event.disputeStatus === 'won'
              ? 'Dispute resolved in merchant favor.'
              : `Dispute closed with status: ${order.disputeStatus}.`
          );
          await tx.updateOrder(order);
        }

        await tx.completeWebhookEvent(event.eventId, 'processed', { orderNumber: order.orderNumber });
        return { status: 'processed' as const, mismatch: false, orderNumber: order.orderNumber };
      });

      if (outcome.mismatch) {
        res.status(422).json({
          received: true,
          mismatch: true,
          error: outcome.reason,
          orderNumber: outcome.orderNumber,
        });
        return;
      }

      if ('emailAction' in outcome && outcome.emailAction) {
        const ea = outcome.emailAction;
        if (ea.type === 'payment_receipt') {
          sendBrandedEmail(ea.order.customerEmail, 'payment_receipt', {
            order: ea.order,
            paymentRef: ea.order.paymentReference || ea.order.paymentIntentId,
          }).catch(() => {});
          if (ea.lowStockAlerts && ea.lowStockAlerts.length > 0 && db.storeProfile.supportEmail) {
            const bySku = new Map(db.products.map((p) => [p.sku.toUpperCase(), p.name]));
            sendBrandedEmail(db.storeProfile.supportEmail, 'low_stock_alert', {
              items: ea.lowStockAlerts.map((item) => ({
                ...item,
                name: bySku.get(item.sku.toUpperCase()),
              })),
            }).catch(() => {});
          }
        } else if (ea.type === 'payment_failure') {
          sendBrandedEmail(ea.order.customerEmail, 'payment_failure', {
            order: ea.order,
            reason: ea.reason,
          }).catch(() => {});
        }
      }

      res.json({
        received: true,
        duplicate: false,
        status: outcome.status,
        orderNumber: outcome.orderNumber,
      });
    } catch (err) {
      const msg = (err as Error).message || 'Webhook processing error.';
      try {
        await completeWebhookEvent(event.eventId, 'failed', {
          orderNumber: event.orderNumber,
          errorMessage: msg.slice(0, 500),
        });
      } catch {
        // Keep original error response so Stripe retries safely
      }
      res.status(500).json({ error: 'Temporary error processing webhook event. Will retry.' });
    }
  });

  app.get('/api/orders/track/:orderNumber', async (req, res) => {
    const email = String(req.query.email || '').trim().toLowerCase();
    const order = await findOrderByNumber(String(req.params.orderNumber || ''));
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const authorized = await verifyOrderAccess(req, order, { customerEmail: email });
    if (!authorized) {
      res.status(403).json({
        error: 'Verification required to view this order. Sign in as the order owner or open your private tracking link.',
      });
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

      // Send merchant-branded Welcome + Email Verification emails (non-blocking)
      const baseUrl = resolveRequestBaseUrl(req, env.appUrl);
      const verificationCode = crypto.randomBytes(4).toString('hex').toUpperCase();
      sendBrandedEmail(created.email, 'welcome', {
        fullName: created.fullName,
        accountUrl: `${baseUrl}/account`,
      }).catch(() => {});
      sendBrandedEmail(created.email, 'email_verification', {
        fullName: created.fullName,
        verificationCode,
      }).catch(() => {});

      const token = await issueSession(req, res, { sub: created.id, role: 'customer', email: created.email }, env.isProduction);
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
    const token = await issueSession(req, res, { sub: customer.id, role: 'customer', email: customer.email }, env.isProduction);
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
        await sendBrandedEmail(recipientEmail, 'password_reset', {
          resetCode: rawTokenToSend,
          expiresMinutes: 15,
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
        // Immediately revoke all existing customer sessions on password reset
        await tx.revokeSessionsForSubject(customer.id, 'customer');
        return nextCustomer;
      });

      const token = await issueSession(
        req,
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
    const payload = await resolveCustomerSession(req);
    if (!payload) {
      res.json({ authenticated: false });
      return;
    }
    const customer = await findCustomerById(payload.sub);
    if (!customer || customer.isDeleted) {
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
    const raw = getCookie(req, CUSTOMER_SESSION_COOKIE) || extractBearerToken(req);
    if (raw) {
      const existing = await resolveSessionToken(raw);
      if (existing?.role === 'customer') {
        await deleteSession(hashSessionToken(raw)).catch(() => {});
      }
    }
    clearRoleSessionCookie(req, res, 'customer', env.isProduction);
    res.json({ ok: true });
  });

  app.post('/api/auth/logout-all', requireCustomer, async (req: AuthenticatedRequest, res) => {
    const revokedCount = await revokeSessionsForSubject(req.auth!.sub, 'customer');
    clearRoleSessionCookie(req, res, 'customer', env.isProduction);
    res.json({ ok: true, revokedCount });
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

  app.get('/api/account/orders/:orderNumber', requireCustomer, async (req: AuthenticatedRequest, res) => {
    const order = await findOrderByNumber(String(req.params.orderNumber || ''));
    if (
      !order ||
      (order.customerId !== req.auth!.sub &&
        order.customerEmail.toLowerCase() !== req.auth!.email.toLowerCase())
    ) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    res.json({ order });
  });

  app.get('/api/account/referrals', requireCustomer, async (req: AuthenticatedRequest, res) => {
    const result = await listReferralLedger({
      referrerCustomerId: req.auth!.sub,
      page: req.query.page ? Number(req.query.page) : 1,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : 100,
    });
    res.json(result);
  });

  app.get('/api/account/export', requireCustomer, async (req: AuthenticatedRequest, res) => {
    const customer = await findCustomerById(req.auth!.sub);
    if (!customer || customer.isDeleted) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }
    const [ordersPage, savedBuildsPage, referralsPage] = await Promise.all([
      listOrders({ customerId: customer.id, customerEmail: customer.email, page: 1, pageSize: 200 }),
      listSavedBuilds({ customerId: customer.id, page: 1, pageSize: 200 }),
      listReferralLedger({ referrerCustomerId: customer.id, page: 1, pageSize: 200 }),
    ]);

    const exportPayload = {
      formatVersion: '1.0',
      exportedAt: new Date().toISOString(),
      account: {
        id: customer.id,
        email: customer.email,
        fullName: customer.fullName,
        referralCode: customer.referralCode,
        createdAt: customer.createdAt,
      },
      orders: ordersPage.items,
      savedBuilds: savedBuildsPage.items,
      referrals: referralsPage.items,
    };

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="space-builds-data-export.json"');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(exportPayload, null, 2));
  });

  const handleAccountDeletion = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    const { password } = (req.body || {}) as { password?: string };
    const customer = await findCustomerById(req.auth!.sub);
    if (!customer || customer.isDeleted) {
      res.status(404).json({ error: 'Customer account not found.' });
      return;
    }
    if (!password || !verifyPassword(password, customer.passwordHash)) {
      res.status(401).json({ error: 'Current password confirmation is required to delete your account.' });
      return;
    }

    const anonymizedAt = new Date().toISOString();
    const anonymizedEmail = `deleted-${customer.id}@anonymized.local`;
    const randomUnrecoverable = hashPassword(crypto.randomBytes(32).toString('hex'));

    const outcome = await withTransaction(async (tx) => {
      const preservedOrderCount = await tx.anonymizeOrdersForCustomer(
        customer.id,
        customer.email,
        anonymizedEmail
      );
      const deletedBuildsCount = await tx.deleteSavedBuildsForCustomer(customer.id);
      await tx.updateCustomer({
        ...customer,
        email: anonymizedEmail,
        fullName: 'Deleted Customer',
        passwordHash: randomUnrecoverable,
        referralCode: `DEL-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        referredByCustomerId: undefined,
        isDeleted: true,
        anonymizedAt,
      });
      await tx.revokeSessionsForSubject(customer.id, 'customer');
      return { preservedOrderCount, deletedBuildsCount };
    });

    clearRoleSessionCookie(req, res, 'customer', env.isProduction);
    res.json({
      deleted: true,
      anonymizedAt,
      preservedOrderCount: outcome.preservedOrderCount,
      deletedBuildsCount: outcome.deletedBuildsCount,
    });
  };

  app.delete('/api/account/me', requireCustomer, handleAccountDeletion);
  app.post('/api/account/delete', requireCustomer, handleAccountDeletion);

  // ---------------------------------------------------------------------------
  // Admin Auth (Env Passcode OR Token-Gated Claim) & Admin APIs
  // ---------------------------------------------------------------------------
  const getTotpKeyMaterial = () => env.adminTotpEncryptionKey || env.adminPasscode || undefined;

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
      demoAvailable: !env.isProduction,
      totpEnabled: Boolean(db.adminTotp?.enabled),
      totpRequired: Boolean(env.adminRequire2fa || db.adminTotp?.enabled),
      totpRecommended: env.isProduction,
    });
  });

  app.post('/api/admin/auth/claim', adminAuthLimiter, async (req: AuthenticatedRequest, res) => {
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
        req,
        res,
        { sub: 'admin-owner', role: 'admin', email: 'admin@spacebuilds' },
        env.isProduction
      );
      await logAdminAudit(req, 'admin.auth.claim', 'admin', 'admin-owner');
      res.status(201).json({
        token,
        totpEnrollmentRecommended: env.isProduction,
        totpEnrollmentRequired: env.adminRequire2fa,
      });
    } catch (err) {
      if ((err as Error).message === 'ALREADY_CLAIMED') {
        res.status(403).json({ error: 'Admin access is already configured.' });
        return;
      }
      throw err;
    }
  });

  app.post('/api/admin/auth/login', adminAuthLimiter, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const { passcode, totpCode, recoveryCode } = req.body as {
      passcode?: string;
      totpCode?: string;
      recoveryCode?: string;
    };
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

    let usedRecoveryCode = false;
    if (db.adminTotp?.enabled) {
      const cleanTotp = (totpCode || '').trim();
      const cleanRecovery = (recoveryCode || '').trim();

      if (!cleanTotp && !cleanRecovery) {
        res.status(401).json({
          error: 'Two-factor authentication code is required.',
          requiresTotp: true,
        });
        return;
      }

      if (cleanTotp) {
        const secret = decryptTotpSecret(db.adminTotp.secretEncrypted, getTotpKeyMaterial());
        if (!secret || !verifyTotpCode(secret, cleanTotp)) {
          res.status(401).json({
            error: 'Invalid two-factor authentication code.',
            requiresTotp: true,
          });
          return;
        }
      } else if (cleanRecovery) {
        const check = verifyAndConsumeRecoveryCode(cleanRecovery, db.adminTotp.recoveryCodeHashes || []);
        if (!check.valid) {
          res.status(401).json({
            error: 'Invalid or already-used recovery code.',
            requiresTotp: true,
          });
          return;
        }
        await mutateDb((draft) => {
          if (draft.adminTotp) {
            draft.adminTotp.recoveryCodeHashes = check.remainingHashes;
            draft.adminTotp.updatedAt = new Date().toISOString();
          }
        });
        usedRecoveryCode = true;
      }
    }

    const token = await issueSession(
      req,
      res,
      { sub: 'admin-owner', role: 'admin', email: 'admin@spacebuilds' },
      env.isProduction
    );
    await logAdminAudit(
      req,
      usedRecoveryCode ? 'admin.2fa.recovery_used' : 'admin.auth.login',
      'admin',
      'admin-owner',
      { metadata: { usedRecoveryCode, totpEnabled: Boolean(db.adminTotp?.enabled) } }
    );
    res.json({
      token,
      totpEnabled: Boolean(db.adminTotp?.enabled),
      totpEnrollmentRequired: Boolean(env.adminRequire2fa && !db.adminTotp?.enabled),
    });
  });

  app.get('/api/admin/auth/session', async (req, res) => {
    const payload = await resolveAdminSession(req);
    if (!payload) {
      res.json({ authenticated: false });
      return;
    }
    const db = getDb();
    res.json({
      authenticated: true,
      role: 'admin',
      totpEnabled: Boolean(db.adminTotp?.enabled),
      totpEnrollmentRequired: Boolean(env.adminRequire2fa && !db.adminTotp?.enabled),
    });
  });

  app.post('/api/admin/auth/logout', async (req, res) => {
    const raw = getCookie(req, ADMIN_SESSION_COOKIE) || extractBearerToken(req);
    if (raw) {
      const existing = await resolveSessionToken(raw);
      if (existing?.role === 'admin') {
        await deleteSession(hashSessionToken(raw)).catch(() => {});
      }
    }
    clearRoleSessionCookie(req, res, 'admin', env.isProduction);
    res.json({ ok: true });
  });

  app.post('/api/admin/auth/logout-all', requireAdmin, async (req: AuthenticatedRequest, res) => {
    const revokedCount = await revokeSessionsForSubject(req.auth!.sub, 'admin');
    clearRoleSessionCookie(req, res, 'admin', env.isProduction);
    await logAdminAudit(req, 'admin.auth.logout_all', 'admin', req.auth!.sub, {
      metadata: { revokedCount },
    });
    res.json({ ok: true, revokedCount });
  });

  app.get('/api/admin/auth/2fa/status', requireAdmin, (_req, res) => {
    const totp = getDb().adminTotp;
    res.json({
      enabled: Boolean(totp?.enabled),
      recommended: env.isProduction,
      required: env.adminRequire2fa,
      remainingRecoveryCodes: totp?.enabled ? (totp.recoveryCodeHashes || []).length : 0,
      enabledAt: totp?.enabledAt,
    });
  });

  app.post('/api/admin/auth/2fa/setup', requireAdmin, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const secret = generateTotpSecret();
    const { plainCodes, codeHashes } = generateRecoveryCodes(8);
    const nowIso = new Date().toISOString();
    const keyMaterial = getTotpKeyMaterial();

    await mutateDb((draft) => {
      draft.adminTotp = {
        enabled: Boolean(draft.adminTotp?.enabled),
        secretEncrypted: draft.adminTotp?.secretEncrypted || '',
        recoveryCodeHashes: draft.adminTotp?.recoveryCodeHashes || [],
        enabledAt: draft.adminTotp?.enabledAt,
        pendingSecretEncrypted: encryptTotpSecret(secret, keyMaterial),
        pendingRecoveryCodeHashes: codeHashes,
        updatedAt: nowIso,
      };
    });

    const issuer = db.storeProfile.storeName || 'Online Store';
    res.json({
      secret,
      otpauthUri: buildOtpAuthUri({
        secret,
        issuer,
        accountName: req.auth!.email,
      }),
      recoveryCodes: plainCodes,
    });
  });

  app.post('/api/admin/auth/2fa/enable', requireAdmin, async (req: AuthenticatedRequest, res) => {
    const { totpCode } = (req.body || {}) as { totpCode?: string };
    const db = getDb();
    const pendingEnc = db.adminTotp?.pendingSecretEncrypted;
    if (!pendingEnc) {
      res.status(400).json({ error: 'Run 2FA setup first before enabling.' });
      return;
    }
    const secret = decryptTotpSecret(pendingEnc, getTotpKeyMaterial());
    if (!secret || !totpCode || !verifyTotpCode(secret, totpCode)) {
      res.status(401).json({ error: 'Invalid 6-digit authenticator code.' });
      return;
    }

    const nowIso = new Date().toISOString();
    await mutateDb((draft) => {
      if (!draft.adminTotp?.pendingSecretEncrypted) return;
      draft.adminTotp = {
        enabled: true,
        secretEncrypted: draft.adminTotp.pendingSecretEncrypted,
        recoveryCodeHashes: draft.adminTotp.pendingRecoveryCodeHashes || [],
        enabledAt: nowIso,
        updatedAt: nowIso,
      };
    });

    await logAdminAudit(req, 'admin.2fa.enabled', 'admin', req.auth!.sub);
    res.json({
      enabled: true,
      enabledAt: nowIso,
      remainingRecoveryCodes: (db.adminTotp?.pendingRecoveryCodeHashes || []).length,
    });
  });

  app.post('/api/admin/auth/2fa/disable', requireAdmin, async (req: AuthenticatedRequest, res) => {
    if (env.adminRequire2fa) {
      res.status(403).json({
        error: 'Two-factor authentication cannot be disabled while ADMIN_REQUIRE_2FA=true.',
      });
      return;
    }
    const { totpCode, recoveryCode } = (req.body || {}) as {
      totpCode?: string;
      recoveryCode?: string;
    };
    const db = getDb();
    if (!db.adminTotp?.enabled) {
      res.json({ enabled: false });
      return;
    }
    let valid = false;
    if (totpCode?.trim()) {
      const secret = decryptTotpSecret(db.adminTotp.secretEncrypted, getTotpKeyMaterial());
      valid = Boolean(secret && verifyTotpCode(secret, totpCode.trim()));
    } else if (recoveryCode?.trim()) {
      valid = verifyAndConsumeRecoveryCode(recoveryCode.trim(), db.adminTotp.recoveryCodeHashes || []).valid;
    }
    if (!valid) {
      res.status(401).json({ error: 'Valid TOTP or recovery code required to disable 2FA.' });
      return;
    }

    await mutateDb((draft) => {
      draft.adminTotp = {
        enabled: false,
        secretEncrypted: '',
        recoveryCodeHashes: [],
        updatedAt: new Date().toISOString(),
      };
    });
    await logAdminAudit(req, 'admin.2fa.disabled', 'admin', req.auth!.sub);
    res.json({ enabled: false });
  });

  app.get('/api/admin/demo/overview', async (_req, res) => {
    if (env.isProduction || !storeConfig.features.enableAdminDemo) {
      res.status(403).json({ error: 'Read-only admin demo mode is disabled for this storefront.' });
      return;
    }
    const db = getDb();
    const [ordersPage, referralsPage, enrichedProducts] = await Promise.all([
      listOrders({ page: 1, pageSize: 50 }),
      listReferralLedger({ page: 1, pageSize: 50 }),
      enrichProductsWithStock(db.products),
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
      products: enrichedProducts,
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
      shippingRules: db.shippingRules || createDefaultShippingRules(db.storeProfile.city),
    });
  });

  app.get('/api/admin/overview', requireAdmin, async (req, res) => {
    const db = getDb();
    const page = Number(req.query.page || 1);
    const pageSize = Number(req.query.pageSize || 100);
    const [ordersPage, referralsPage, enrichedProducts] = await Promise.all([
      listOrders({ page, pageSize }),
      listReferralLedger({ page, pageSize }),
      enrichProductsWithStock(db.products),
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
      products: enrichedProducts,
      builds: db.builds,
      orders: ordersPage.items,
      ordersTotal: ordersPage.total,
      promotions: db.promotions,
      shippingRules: db.shippingRules || createDefaultShippingRules(db.storeProfile.city),
    });
  });

  app.get('/api/admin/orders', requireAdmin, async (req, res) => {
    const result = await listOrders({
      page: req.query.page ? Number(req.query.page) : undefined,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      fulfillmentStatus:
        typeof req.query.fulfillmentStatus === 'string' ? req.query.fulfillmentStatus : undefined,
      paymentStatus:
        typeof req.query.paymentStatus === 'string' ? req.query.paymentStatus : undefined,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
    });
    res.json(result);
  });

  app.get('/api/admin/orders/export.csv', requireAdmin, async (req, res) => {
    const result = await listOrders({
      page: 1,
      pageSize: 500,
      fulfillmentStatus:
        typeof req.query.fulfillmentStatus === 'string' ? req.query.fulfillmentStatus : undefined,
      paymentStatus:
        typeof req.query.paymentStatus === 'string' ? req.query.paymentStatus : undefined,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
    });
    const header = [
      'Order Number',
      'Created At',
      'Customer Name',
      'Customer Email',
      'Fulfillment Status',
      'Payment Status',
      'Payment Provider',
      'Currency',
      'Subtotal',
      'Shipping Cost',
      'Grand Total',
      'Refunded Amount',
      'Shipping Method',
      'Carrier',
      'Tracking Number',
      'Shipping Address',
    ];
    const rows = result.items.map((o) => [
      o.orderNumber,
      o.createdAt,
      o.customerName,
      o.customerEmail,
      getEffectiveFulfillmentStatus(o),
      o.paymentStatus || '',
      o.paymentProvider || '',
      o.currencyCode,
      o.subtotalDisplay,
      o.shippingCostDisplay ?? 0,
      o.grandTotalDisplay,
      o.refundedAmountDisplay ?? 0,
      o.shippingMethodName || '',
      o.carrierName || '',
      o.trackingNumber || '',
      o.shippingAddress,
    ]);
    const csv = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
    res
      .status(200)
      .set({
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="space-builds-orders.csv"',
      })
      .end(csv);
  });

  app.get('/api/admin/orders/:orderNumber/details', requireAdmin, async (req, res) => {
    const order = await findOrderByNumber(String(req.params.orderNumber || ''));
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const reservations = await listStockReservationsForOrder(order.orderNumber);
    res.json({ order, reservations });
  });

  app.get('/api/admin/shipping-rules', requireAdmin, (_req, res) => {
    const db = getDb();
    res.json({
      shippingRules: db.shippingRules || createDefaultShippingRules(db.storeProfile.city),
    });
  });

  app.put('/api/admin/shipping-rules', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const before = db.shippingRules;
    let nextRules: ShippingRuleConfig;
    try {
      nextRules = validateShippingRulesInput((req.body || {}) as Partial<ShippingRuleConfig>);
    } catch (err) {
      res.status(400).json({ error: (err as Error).message || 'Invalid shipping rules.' });
      return;
    }
    db.shippingRules = nextRules;
    saveDb(db);
    await logAdminAudit(req, 'shipping_rules.updated', 'shipping_rules', 'primary', {
      before,
      after: nextRules,
    });
    res.json({ shippingRules: nextRules });
  });

  app.get('/api/admin/inventory', requireAdmin, async (_req, res) => {
    const db = getDb();
    const items = await enrichProductsWithStock(db.products);
    const lowStock = items.filter(
      (p) => (p.availableQty ?? p.stockQty) <= (p.lowStockThreshold ?? 5)
    );
    res.json({ items, lowStockCount: lowStock.length, lowStock });
  });

  app.get('/api/admin/inventory/low-stock', requireAdmin, async (_req, res) => {
    const db = getDb();
    const items = await enrichProductsWithStock(db.products);
    const lowStock = items.filter(
      (p) => (p.availableQty ?? p.stockQty) <= (p.lowStockThreshold ?? 5)
    );
    res.json({ items: lowStock, count: lowStock.length });
  });

  app.get('/api/admin/inventory/adjustments', requireAdmin, async (req, res) => {
    const result = await listInventoryAdjustments({
      page: req.query.page ? Number(req.query.page) : undefined,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : undefined,
      sku: typeof req.query.sku === 'string' ? req.query.sku : undefined,
      reason:
        typeof req.query.reason === 'string'
          ? (req.query.reason as InventoryAdjustmentReason)
          : undefined,
      orderNumber: typeof req.query.orderNumber === 'string' ? req.query.orderNumber : undefined,
    });
    res.json(result);
  });

  app.post('/api/admin/inventory/release-expired', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const releasedCount = await releaseExpiredStockReservations();
    await logAdminAudit(req, 'inventory.expired_released', 'inventory', 'all', {
      metadata: { releasedCount },
    });
    res.json({ releasedCount });
  });

  app.post('/api/admin/inventory/:sku/adjust', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const sku = String(req.params.sku || '').trim().toUpperCase();
    const prod = db.products.find((p) => p.sku.toUpperCase() === sku);
    if (!prod) {
      res.status(404).json({ error: 'Product SKU not found.' });
      return;
    }
    const body = (req.body || {}) as {
      onHandQty?: number;
      lowStockThreshold?: number;
      note?: string;
    };
    const nextQty = Number(body.onHandQty);
    if (!Number.isFinite(nextQty) || nextQty < 0) {
      res.status(400).json({ error: 'Valid non-negative onHandQty is required.' });
      return;
    }
    const updated = await setProductStockFromAdmin({
      sku,
      onHandQty: Math.floor(nextQty),
      lowStockThreshold:
        typeof body.lowStockThreshold === 'number' ? Math.max(0, Math.floor(body.lowStockThreshold)) : undefined,
      actor: req.auth?.email || 'admin',
      note: body.note?.trim() || undefined,
    });
    prod.stockQty = updated.onHandQty;
    prod.lowStockThreshold = updated.lowStockThreshold;
    saveDb(db);
    await logAdminAudit(req, 'inventory.adjusted', 'product', sku, {
      after: updated,
      metadata: body.note?.trim() ? { note: body.note.trim() } : undefined,
    });
    res.json({ inventory: updated });
  });

  app.get('/api/admin/email-templates', requireAdmin, (_req, res) => {
    const db = getDb();
    const prefix = sanitizeOrderPrefix(db.storeProfile.orderNumberPrefix, 'SB');
    const year = new Date().getFullYear();
    const sampleOrderNumber = db.storeProfile.sampleOrderNumber || `${prefix}-${year}-1001`;
    const sampleProduct = db.products.find((p) => p.isActive) || {
      sku: 'ITEM-001',
      name: 'Sample Catalog Item',
      priceUsd: 299,
    };
    const emailDomain = (db.storeProfile.supportEmail || 'support@store.example').split('@')[1] || 'store.example';
    const sampleBaseUrl = `https://${emailDomain}`;
    const sampleOrder: Order = {
      orderNumber: sampleOrderNumber,
      customerEmail: 'customer@example.com',
      customerName: 'Alex Buyer',
      shippingAddress: db.storeProfile.physicalAddress || db.storeProfile.city || '123 Main St',
      currencyCode: db.storeProfile.baseCurrency || 'USD',
      subtotalDisplay: sampleProduct.priceUsd,
      storefrontSaleSavingsDisplay: 0,
      buildTierDiscountDisplay: 0,
      promoDiscountDisplay: 0,
      grandTotalDisplay: sampleProduct.priceUsd,
      status: 'Confirmed',
      fulfillmentStatus: 'Shipped',
      paymentStatus: 'paid',
      carrierName: 'Express Courier',
      trackingNumber: 'TRK-1012345678',
      estimatedDeliveryWindow: '3–5 business days',
      itemsSummary: [
        { sku: sampleProduct.sku, name: sampleProduct.name, qty: 1, unitDisplay: sampleProduct.priceUsd },
      ],
      trackingEvents: [],
      createdAt: new Date().toISOString(),
    };
    const branding = { storeProfile: db.storeProfile, primaryHex: db.brandColors?.primaryHex };
    const previews = EMAIL_TEMPLATE_KEYS.map((key) => {
      switch (key) {
        case 'welcome':
          return renderTransactionalEmail(key, branding, { fullName: 'Alex Buyer', accountUrl: `${sampleBaseUrl}/account` });
        case 'email_verification':
          return renderTransactionalEmail(key, branding, { fullName: 'Alex Buyer', verificationCode: 'VERIFY-84A2' });
        case 'password_reset':
          return renderTransactionalEmail(key, branding, { resetCode: 'RESET-91K4', expiresMinutes: 15 });
        case 'order_confirmation':
          return renderTransactionalEmail(key, branding, { order: sampleOrder, trackingUrl: `${sampleBaseUrl}/track?order=${encodeURIComponent(sampleOrderNumber)}` });
        case 'payment_receipt':
          return renderTransactionalEmail(key, branding, { order: sampleOrder, paymentRef: 'pi_sample_123' });
        case 'payment_failure':
          return renderTransactionalEmail(key, branding, { order: sampleOrder, reason: 'Card declined by issuer' });
        case 'order_dispatched':
          return renderTransactionalEmail(key, branding, { order: sampleOrder, carrierName: 'Express Courier', trackingNumber: 'TRK-1012345678' });
        case 'order_delivered':
          return renderTransactionalEmail(key, branding, { order: sampleOrder });
        case 'order_cancelled':
          return renderTransactionalEmail(key, branding, { order: sampleOrder, reason: 'Cancelled by request' });
        case 'refund_confirmation':
          return renderTransactionalEmail(key, branding, { order: sampleOrder, refundAmountDisplay: sampleProduct.priceUsd, refundId: 're_sample_1', isFullRefund: true });
        case 'low_stock_alert':
          return renderTransactionalEmail(key, branding, { items: [{ sku: sampleProduct.sku, name: sampleProduct.name, onHandQty: 2, availableQty: 1, lowStockThreshold: 5 }] });
      }
    });
    res.json({ provider: emailAdapter.providerId, mode: env.appMode, templates: previews });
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

  app.get('/api/admin/audit-logs', requireAdmin, async (req, res) => {
    const result = await listAdminAuditLogs({
      page: req.query.page ? Number(req.query.page) : undefined,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : undefined,
      action: typeof req.query.action === 'string' ? req.query.action : undefined,
      targetType: typeof req.query.targetType === 'string' ? req.query.targetType : undefined,
      targetId: typeof req.query.targetId === 'string' ? req.query.targetId : undefined,
    });
    res.json(result);
  });

  app.post('/api/admin/themes/activate', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const { themeKey } = req.body as { themeKey?: ThemeKey };
    if (!themeKey) {
      res.status(400).json({ error: 'themeKey is required.' });
      return;
    }
    try {
      const before = getActiveTheme(db)?.themeKey;
      const activeTheme = activateTheme(db, themeKey);
      await logAdminAudit(req, 'theme.activated', 'theme', themeKey, {
        before: { themeKey: before },
        after: { themeKey: activeTheme.themeKey },
      });
      res.json({ activeTheme, themes: db.themes });
    } catch (err) {
      res.status(404).json({ error: (err as Error).message });
    }
  });

  app.put('/api/admin/appearance/colors', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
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
    const before = { ...db.brandColors };
    db.brandColors = buildValidatedColorScheme({
      primaryHex: primaryHex || db.brandColors.primaryHex,
      accentHex: accentHex || db.brandColors.accentHex,
      surfaceTintHex: surfaceTintHex || db.brandColors.surfaceTintHex,
    });
    saveDb(db);
    await logAdminAudit(req, 'appearance.colors.updated', 'brand_colors', 'primary', {
      before,
      after: db.brandColors,
    });
    res.json({ brandColors: db.brandColors });
  });

  app.put('/api/admin/store-profile', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const body = req.body as Partial<typeof db.storeProfile>;
    const before = { ...db.storeProfile };
    const safeLogo = body.logoUrl !== undefined ? sanitizeSafeMediaUrl(body.logoUrl) : db.storeProfile.logoUrl;
    const safeFavicon = body.faviconUrl !== undefined ? sanitizeSafeMediaUrl(body.faviconUrl) : db.storeProfile.faviconUrl;
    const nextPrefix = body.orderNumberPrefix !== undefined
      ? sanitizeOrderPrefix(body.orderNumberPrefix, sanitizeOrderPrefix(db.storeProfile.orderNumberPrefix, 'ORD'))
      : db.storeProfile.orderNumberPrefix;

    db.storeProfile = {
      ...db.storeProfile,
      ...body,
      storeName: (body.storeName ?? db.storeProfile.storeName).trim() || 'Online Store',
      ...(safeLogo !== undefined ? { logoUrl: safeLogo } : body.logoUrl === '' ? { logoUrl: undefined } : {}),
      ...(safeFavicon !== undefined ? { faviconUrl: safeFavicon } : body.faviconUrl === '' ? { faviconUrl: undefined } : {}),
      ...(nextPrefix ? { orderNumberPrefix: nextPrefix } : {}),
    };
    saveDb(db);
    await logAdminAudit(req, 'store_profile.updated', 'store_profile', 'primary', {
      before,
      after: db.storeProfile,
    });
    res.json({ storeProfile: db.storeProfile });
  });

  app.put('/api/admin/currencies', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const { currencies } = req.body as {
      currencies?: Array<{ code: CurrencyCode; exchangeRateFromUsd: number; isActive: boolean }>;
    };
    if (!Array.isArray(currencies)) {
      res.status(400).json({ error: 'currencies array is required.' });
      return;
    }
    const before = db.currencies.map((c) => ({ ...c }));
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
    await logAdminAudit(req, 'currencies.updated', 'currencies', 'all', {
      before,
      after: db.currencies,
    });
    res.json({ currencies: db.currencies });
  });

  app.put('/api/admin/socials', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const { socialAccounts } = req.body as { socialAccounts?: SocialAccount[] };
    if (!Array.isArray(socialAccounts)) {
      res.status(400).json({ error: 'socialAccounts array is required.' });
      return;
    }
    const before = db.socialAccounts.map((s) => ({ ...s }));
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
    await logAdminAudit(req, 'socials.updated', 'social_accounts', 'all', {
      before,
      after: db.socialAccounts,
    });
    res.json({ socialAccounts: db.socialAccounts });
  });

  app.put('/api/admin/legal/:slug', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const doc = db.legalDocuments.find((d) => d.slug === req.params.slug);
    if (!doc) {
      res.status(404).json({ error: 'Legal document not found.' });
      return;
    }
    const before = { title: doc.title, isFinalized: doc.isFinalized };
    const { title, content, isFinalized } = req.body as Partial<LegalDocument>;
    if (title) doc.title = title.trim();
    if (typeof content === 'string') doc.content = content;
    if (typeof isFinalized === 'boolean') doc.isFinalized = isFinalized;
    doc.updatedAt = new Date().toISOString();
    saveDb(db);
    await logAdminAudit(req, 'legal.updated', 'legal_document', doc.slug, {
      before,
      after: { title: doc.title, isFinalized: doc.isFinalized },
    });
    res.json({ policy: doc });
  });

  app.post('/api/admin/faqs', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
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
    await logAdminAudit(req, 'faq.created', 'faq', item.id, { after: item });
    res.status(201).json({ faq: item, storefrontFaqs: db.storefrontFaqs });
  });

  app.put('/api/admin/faqs/:id', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const faq = (db.storefrontFaqs || []).find((f) => f.id === req.params.id);
    if (!faq) {
      res.status(404).json({ error: 'Storefront FAQ item not found.' });
      return;
    }
    const before = { ...faq };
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
    await logAdminAudit(req, 'faq.updated', 'faq', faq.id, { before, after: faq });
    res.json({ faq, storefrontFaqs: db.storefrontFaqs });
  });

  app.delete('/api/admin/faqs/:id', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const beforeList = db.storefrontFaqs || [];
    const removed = beforeList.find((f) => f.id === req.params.id);
    db.storefrontFaqs = beforeList.filter((f) => f.id !== req.params.id);
    if (!removed) {
      res.status(404).json({ error: 'Storefront FAQ item not found.' });
      return;
    }
    saveDb(db);
    await logAdminAudit(req, 'faq.deleted', 'faq', removed.id, { before: removed });
    res.json({ deleted: true, storefrontFaqs: db.storefrontFaqs });
  });

  app.put('/api/admin/analytics', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const body = req.body as Partial<typeof db.analytics>;
    const before = { ...db.analytics };
    db.analytics = {
      googleSearchConsoleMeta: (body.googleSearchConsoleMeta ?? db.analytics.googleSearchConsoleMeta).trim(),
      bingSearchConsoleMeta: (body.bingSearchConsoleMeta ?? db.analytics.bingSearchConsoleMeta).trim(),
      ga4MeasurementId: (body.ga4MeasurementId ?? db.analytics.ga4MeasurementId).trim(),
      metaPixelId: (body.metaPixelId ?? db.analytics.metaPixelId).trim(),
      tiktokPixelId: (body.tiktokPixelId ?? db.analytics.tiktokPixelId).trim(),
      googleAdsId: (body.googleAdsId ?? db.analytics.googleAdsId).trim(),
    };
    saveDb(db);
    await logAdminAudit(req, 'analytics.updated', 'analytics', 'primary', {
      before,
      after: db.analytics,
    });
    res.json({ analytics: db.analytics });
  });

  app.put('/api/admin/referrals/rules', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const body = req.body as Partial<ReferralRuleConfig>;
    const before = { ...db.referralRules };
    db.referralRules = {
      ...db.referralRules,
      ...body,
    };
    saveDb(db);
    await logAdminAudit(req, 'referral_rules.updated', 'referral_rules', 'primary', {
      before,
      after: db.referralRules,
    });
    res.json({ referralRules: db.referralRules });
  });

  app.put('/api/admin/products/:sku', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const prod = db.products.find((p) => p.sku === req.params.sku);
    if (!prod) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const before = {
      name: prod.name,
      priceUsd: prod.priceUsd,
      priceGbp: prod.priceGbp,
      priceKes: prod.priceKes,
      salePriceUsd: prod.salePriceUsd,
      stockQty: prod.stockQty,
      isActive: prod.isActive,
    };
    const body = req.body as Partial<Product>;
    const prevStock = prod.stockQty;
    Object.assign(prod, {
      ...body,
      sku: prod.sku,
      id: prod.id,
    });
    saveDb(db);
    if (
      (typeof body.stockQty === 'number' && Number.isFinite(body.stockQty) && Math.floor(body.stockQty) !== prevStock) ||
      typeof body.lowStockThreshold === 'number'
    ) {
      await setProductStockFromAdmin({
        sku: prod.sku,
        onHandQty: Math.max(0, Math.floor(prod.stockQty)),
        lowStockThreshold:
          typeof body.lowStockThreshold === 'number' ? Math.max(0, Math.floor(body.lowStockThreshold)) : undefined,
        actor: req.auth?.email || 'admin',
        note: `Updated via catalog editor (${prevStock} -> ${prod.stockQty}).`,
      });
    }
    await logAdminAudit(req, 'product.updated', 'product', prod.sku, {
      before,
      after: {
        name: prod.name,
        priceUsd: prod.priceUsd,
        priceGbp: prod.priceGbp,
        priceKes: prod.priceKes,
        salePriceUsd: prod.salePriceUsd,
        stockQty: prod.stockQty,
        isActive: prod.isActive,
      },
    });
    res.json({ product: prod });
  });

  app.post('/api/admin/products', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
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
        title: `${body.name.trim()} | ${db.storeProfile.storeName || 'Online Store'}`,
        description: `${body.name.trim()} available at ${db.storeProfile.storeName || 'Online Store'}.`,
        keywords: body.name.trim(),
        canonicalPath: `/products/${slug}`,
      },
      geoSummary: body.geoSummary || `${body.name.trim()} in ${body.category.trim()}.`,
      aeoFaqs: Array.isArray(body.aeoFaqs) ? body.aeoFaqs : [],
    };
    db.products.unshift(product);
    saveDb(db);
    await setProductStockFromAdmin({
      sku: product.sku,
      onHandQty: Math.max(0, Math.floor(product.stockQty)),
      lowStockThreshold:
        typeof body.lowStockThreshold === 'number' ? Math.max(0, Math.floor(body.lowStockThreshold)) : 5,
      actor: req.auth?.email || 'admin',
      note: 'Initial stock set on SKU creation.',
    });
    await logAdminAudit(req, 'product.created', 'product', product.sku, {
      after: {
        sku: product.sku,
        name: product.name,
        category: product.category,
        priceUsd: product.priceUsd,
        stockQty: product.stockQty,
        isActive: product.isActive,
      },
    });
    res.status(201).json({ product });
  });

  app.put('/api/admin/builds/:slug', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const build = db.builds.find((b) => b.slug === req.params.slug);
    if (!build) {
      res.status(404).json({ error: 'Build not found.' });
      return;
    }
    const before = {
      name: build.name,
      placementTier: build.placementTier,
      displayOrder: build.displayOrder,
      isActive: build.isActive,
      heroHeadline: build.heroHeadline,
    };
    const body = req.body as Partial<CustomBuild>;
    Object.assign(build, {
      ...body,
      id: build.id,
      slug: build.slug,
    });
    saveDb(db);
    await logAdminAudit(req, 'build.updated', 'build', build.slug, {
      before,
      after: {
        name: build.name,
        placementTier: build.placementTier,
        displayOrder: build.displayOrder,
        isActive: build.isActive,
        heroHeadline: build.heroHeadline,
      },
    });
    res.json({ build });
  });

  app.post('/api/admin/builds', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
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
      personaTag: body.personaTag?.trim() || 'Custom Bundle',
      placementTier: body.placementTier === 'secondary' ? 'secondary' : 'primary_hero',
      displayOrder: typeof body.displayOrder === 'number' ? body.displayOrder : db.builds.length + 1,
      heroHeadline: body.heroHeadline.trim(),
      heroSubcopy: body.heroSubcopy?.trim() || 'Curated modular setup with category-locked swaps and tiered savings.',
      highlightSpecs: Array.isArray(body.highlightSpecs) ? body.highlightSpecs : ['Modular Build', 'Tier Savings'],
      heroImageKey: body.heroImageKey || 'custom-bundle',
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
    await logAdminAudit(req, 'build.created', 'build', created.slug, {
      after: {
        slug: created.slug,
        name: created.name,
        placementTier: created.placementTier,
        isActive: created.isActive,
      },
    });
    res.status(201).json({ build: created });
  });

  app.post('/api/admin/categories/rename', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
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
    await logAdminAudit(req, 'category.renamed', 'category', oldSlug.trim(), {
      metadata: {
        oldSlug: oldSlug.trim(),
        newSlug,
        newName: newName.trim(),
        updatedCount,
      },
    });
    res.json({ updatedCount, categories: getCategorySummaries(db) });
  });

  app.put('/api/admin/orders/:orderNumber', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const order = await findOrderByNumber(String(req.params.orderNumber || ''));
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const before = {
      status: order.status,
      fulfillmentStatus: getEffectiveFulfillmentStatus(order),
      paymentStatus: order.paymentStatus,
      carrierName: order.carrierName,
      trackingNumber: order.trackingNumber,
    };
    const {
      status,
      fulfillmentStatus,
      paymentStatus,
      carrierName,
      trackingNumber,
      notifyCustomer,
      statusLabel,
      location,
      note,
    } = req.body as {
      status?: Order['status'];
      fulfillmentStatus?: FulfillmentStatus;
      paymentStatus?: Order['paymentStatus'];
      carrierName?: string;
      trackingNumber?: string;
      notifyCustomer?: boolean;
      statusLabel?: string;
      location?: string;
      note?: string;
    };
    const nowIso = new Date().toISOString();
    const nextFulfillment: FulfillmentStatus | undefined =
      fulfillmentStatus ||
      (status ? getEffectiveFulfillmentStatus({ status, fulfillmentStatus: undefined }) : undefined);

    if (nextFulfillment) {
      order.fulfillmentStatus = nextFulfillment;
      order.status = toLegacyStatusFromFulfillment(nextFulfillment);
      if (nextFulfillment === 'Shipped' && !order.dispatchedAt) {
        order.dispatchedAt = nowIso;
      }
      if (nextFulfillment === 'Delivered' && !order.deliveredAt) {
        order.deliveredAt = nowIso;
      }
    } else if (status) {
      order.status = status;
    }

    if (paymentStatus) {
      order.paymentStatus = paymentStatus;
    }
    if (typeof carrierName === 'string') {
      order.carrierName = carrierName.trim() || undefined;
    }
    if (typeof trackingNumber === 'string') {
      order.trackingNumber = trackingNumber.trim() || undefined;
    }

    // If admin cancels an order, release active reservations or restock if already deducted
    const movedToCancelled =
      nextFulfillment === 'Cancelled' && before.fulfillmentStatus !== 'Cancelled';
    if (movedToCancelled) {
      await withTransaction(async (tx) => {
        const target = await tx.findOrderByNumber(order.orderNumber);
        if (!target) return;
        if (target.stockState === 'reserved') {
          await tx.releaseStockReservationsForOrder({
            orderNumber: target.orderNumber,
            reason: 'order_cancelled',
            nowIso,
            actor: req.auth?.email || 'admin',
            note: note?.trim() || 'Cancelled by administrator.',
          });
          order.stockState = 'released';
        }
        await tx.voidPendingReferralsForOrder(target.orderNumber);
      });
    }

    if (
      statusLabel?.trim() ||
      (nextFulfillment && nextFulfillment !== before.fulfillmentStatus) ||
      note?.trim()
    ) {
      order.trackingEvents.push({
        statusLabel: statusLabel?.trim() || `Order ${order.fulfillmentStatus || order.status}`,
        location: location?.trim() || `${db.storeProfile.city} Hub`,
        note:
          note?.trim() ||
          (order.trackingNumber
            ? `Carrier: ${order.carrierName || 'Assigned Courier'} · Tracking: ${order.trackingNumber}`
            : `Fulfillment status updated to ${order.fulfillmentStatus || order.status}`),
        timestamp: nowIso,
      });
    }

    await updateOrder(order);

    const shouldNotify = notifyCustomer !== false;
    if (shouldNotify && nextFulfillment && nextFulfillment !== before.fulfillmentStatus) {
      if (nextFulfillment === 'Shipped') {
        sendBrandedEmail(order.customerEmail, 'order_dispatched', {
          order,
          carrierName: order.carrierName,
          trackingNumber: order.trackingNumber,
        }).catch(() => {});
      } else if (nextFulfillment === 'Delivered') {
        sendBrandedEmail(order.customerEmail, 'order_delivered', { order }).catch(() => {});
      } else if (nextFulfillment === 'Cancelled') {
        sendBrandedEmail(order.customerEmail, 'order_cancelled', {
          order,
          reason: note?.trim() || undefined,
        }).catch(() => {});
      }
    }

    const isRefund = paymentStatus === 'refunded' && before.paymentStatus !== 'refunded';
    await logAdminAudit(
      req,
      isRefund ? 'order.refunded' : 'order.updated',
      'order',
      order.orderNumber,
      {
        before,
        after: {
          status: order.status,
          fulfillmentStatus: order.fulfillmentStatus,
          paymentStatus: order.paymentStatus,
          carrierName: order.carrierName,
          trackingNumber: order.trackingNumber,
        },
        metadata: note?.trim() ? { note: note.trim() } : undefined,
      }
    );
    res.json({ order });
  });

  app.post('/api/admin/orders/:orderNumber/notes', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const order = await findOrderByNumber(String(req.params.orderNumber || ''));
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const text = String((req.body as { text?: string })?.text || '').trim();
    if (!text) {
      res.status(400).json({ error: 'Internal note text is required.' });
      return;
    }
    const entry = {
      id: `note-${crypto.randomBytes(4).toString('hex')}`,
      author: req.auth?.email || 'admin',
      text: text.slice(0, 1000),
      createdAt: new Date().toISOString(),
    };
    order.internalNotes = Array.isArray(order.internalNotes) ? [...order.internalNotes, entry] : [entry];
    await updateOrder(order);
    await logAdminAudit(req, 'order.note_added', 'order', order.orderNumber, {
      metadata: { noteId: entry.id },
    });
    res.status(201).json({ note: entry, order });
  });

  app.post('/api/admin/orders/:orderNumber/refund', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    if (!paymentAdapter.supportsRefunds) {
      res.status(400).json({
        error: 'Live refunds require PAYMENT_PROVIDER=stripe to be active.',
      });
      return;
    }

    const order = await findOrderByNumber(String(req.params.orderNumber || ''));
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (order.paymentStatus !== 'paid' && order.paymentStatus !== 'partially_refunded') {
      res.status(409).json({
        error: `Only paid or partially refunded orders can be refunded (current status: ${order.paymentStatus || 'unknown'}).`,
      });
      return;
    }

    const body = (req.body || {}) as {
      amountDisplay?: number;
      amountMinor?: number;
      reason?: 'duplicate' | 'fraudulent' | 'requested_by_customer';
      idempotencyKey?: string;
      restock?: boolean;
    };
    const allowedReasons = new Set(['duplicate', 'fraudulent', 'requested_by_customer']);
    const cleanReason =
      body.reason && allowedReasons.has(body.reason) ? body.reason : 'requested_by_customer';
    const headerIdem = String(req.headers['idempotency-key'] || '').trim();
    const idempotencyKey =
      (body.idempotencyKey || headerIdem || '').trim() ||
      `refund-${order.orderNumber}-${body.amountMinor ?? body.amountDisplay ?? 'full'}-${order.refundedAmountMinor ?? 0}`;

    let refundResult;
    try {
      refundResult = await paymentAdapter.createRefund({
        order,
        amountDisplay: typeof body.amountDisplay === 'number' ? body.amountDisplay : undefined,
        amountMinor: typeof body.amountMinor === 'number' ? body.amountMinor : undefined,
        reason: cleanReason,
        idempotencyKey,
      });
    } catch (err) {
      if (err instanceof StripeValidationError) {
        res.status(400).json({ error: err.message });
        return;
      }
      res.status(502).json({ error: (err as Error).message || 'Stripe refund request failed.' });
      return;
    }

    const db = getDb();
    const before = {
      paymentStatus: order.paymentStatus,
      fulfillmentStatus: getEffectiveFulfillmentStatus(order),
      refundedAmountMinor: order.refundedAmountMinor ?? 0,
      refundedAmountDisplay: order.refundedAmountDisplay ?? 0,
    };
    const nowIso = new Date().toISOString();
    const shouldRestock =
      typeof body.restock === 'boolean' ? body.restock : refundResult.isFullRefund;

    const updatedOrder = await withTransaction(async (tx) => {
      const target = await tx.findOrderByNumber(order.orderNumber);
      if (!target) throw new Error('NOT_FOUND');
      const refunds = Array.isArray(target.refunds) ? [...target.refunds] : [];
      if (!refunds.some((r) => r.id === refundResult.refundId)) {
        refunds.push({
          id: refundResult.refundId,
          amountDisplay: refundResult.amountDisplay,
          amountMinor: refundResult.amountMinor,
          currencyCode: refundResult.currencyCode,
          reason: cleanReason,
          status: refundResult.status,
          createdAt: nowIso,
        });
        target.refunds = refunds;
        target.refundedAmountMinor = (target.refundedAmountMinor ?? 0) + refundResult.amountMinor;
        target.refundedAmountDisplay = minorUnitsToDisplay(
          target.refundedAmountMinor,
          target.currencyCode
        );
      }
      target.paymentStatus = refundResult.isFullRefund ? 'refunded' : 'partially_refunded';
      target.fulfillmentStatus = refundResult.isFullRefund ? 'Refunded' : 'Partially Refunded';
      target.trackingEvents.push({
        statusLabel: refundResult.isFullRefund ? 'Full Refund Issued' : 'Partial Refund Issued',
        location: `${db.storeProfile.city} Hub`,
        note: `Refund ${refundResult.refundId} for ${refundResult.amountDisplay} ${refundResult.currencyCode} (${cleanReason}).`,
        timestamp: nowIso,
      });
      if (refundResult.isFullRefund) {
        await tx.voidPendingReferralsForOrder(target.orderNumber);
      }
      if (shouldRestock && target.stockState === 'deducted') {
        await tx.restoreStockForOrder({
          orderNumber: target.orderNumber,
          items: target.itemsSummary.map((i) => ({ sku: i.sku, qty: i.qty, name: i.name })),
          reason: 'refund_restored',
          nowIso,
          actor: req.auth?.email || 'admin',
          note: `Inventory restored upon refund ${refundResult.refundId}.`,
        });
        target.stockState = 'restored';
      }
      await tx.updateOrder(target);
      return target;
    });

    sendBrandedEmail(updatedOrder.customerEmail, 'refund_confirmation', {
      order: updatedOrder,
      refundAmountDisplay: refundResult.amountDisplay,
      refundId: refundResult.refundId,
      isFullRefund: refundResult.isFullRefund,
    }).catch(() => {});

    await logAdminAudit(
      req,
      refundResult.isFullRefund ? 'order.refunded' : 'order.partially_refunded',
      'order',
      order.orderNumber,
      {
        before,
        after: {
          paymentStatus: updatedOrder.paymentStatus,
          fulfillmentStatus: updatedOrder.fulfillmentStatus,
          refundedAmountMinor: updatedOrder.refundedAmountMinor,
          refundedAmountDisplay: updatedOrder.refundedAmountDisplay,
          stockState: updatedOrder.stockState,
        },
        metadata: {
          refundId: refundResult.refundId,
          amountMinor: refundResult.amountMinor,
          reason: cleanReason,
          restocked: shouldRestock,
          idempotencyKey,
        },
      }
    );

    res.json({ order: updatedOrder, refund: refundResult });
  });

  app.get('/api/admin/payments/reconcile', requireAdmin, async (req, res) => {
    const page = req.query.page ? Number(req.query.page) : 1;
    const pageSize = Math.min(50, req.query.pageSize ? Number(req.query.pageSize) : 25);
    const ordersPage = await listOrders({ page, pageSize });

    if (!paymentAdapter.supportsReconciliation) {
      res.json({
        mode: paymentAdapter.mode,
        provider: paymentAdapter.providerId,
        summary: { checked: ordersPage.items.length, inSync: 0, mismatches: 0, errors: 0, demoSkipped: ordersPage.items.length },
        results: ordersPage.items.map((o) => ({
          orderNumber: o.orderNumber,
          localStatus: o.paymentStatus || 'unknown',
          localAmountMinor: o.amountMinorExpected ?? null,
          currencyCode: o.currencyCode,
          state: 'not_applicable_demo',
          issues: [],
        })),
      });
      return;
    }

    const results = await Promise.all(
      ordersPage.items.map(async (order) => {
        if (order.paymentProvider === 'manual_demo') {
          return {
            orderNumber: order.orderNumber,
            localStatus: order.paymentStatus || 'manual_demo',
            localAmountMinor: order.amountMinorExpected ?? null,
            currencyCode: order.currencyCode,
            state: 'not_applicable_demo' as const,
            issues: [] as string[],
          };
        }
        if (!order.paymentSessionId && !order.paymentIntentId && !order.paymentReference?.startsWith('pi_')) {
          return {
            orderNumber: order.orderNumber,
            localStatus: order.paymentStatus || 'unknown',
            localAmountMinor: order.amountMinorExpected ?? null,
            currencyCode: order.currencyCode,
            state: 'stripe_error' as const,
            issues: ['No Stripe session or PaymentIntent reference stored on order.'],
          };
        }
        try {
          const remote = await paymentAdapter.fetchPaymentState(order);
          const issues: string[] = [];
          const normalizedLocal =
            order.paymentStatus === 'cancelled'
              ? 'expired'
              : order.paymentStatus === 'pending_payment'
                ? 'unpaid'
                : order.paymentStatus || 'unknown';
          const normalizedRemote =
            remote.paymentStatus === 'processing' ? 'unpaid' : remote.paymentStatus;

          if (normalizedLocal !== normalizedRemote) {
            issues.push(`Status differs: local="${order.paymentStatus}" vs stripe="${remote.paymentStatus}"`);
          }
          if (
            typeof remote.amountTotalMinor === 'number' &&
            typeof order.amountMinorExpected === 'number' &&
            remote.amountTotalMinor !== order.amountMinorExpected
          ) {
            issues.push(
              `Amount differs: local=${order.amountMinorExpected} vs stripe=${remote.amountTotalMinor} minor units`
            );
          }
          if (
            typeof remote.amountRefundedMinor === 'number' &&
            remote.amountRefundedMinor !== (order.refundedAmountMinor ?? 0)
          ) {
            issues.push(
              `Refund total differs: local=${order.refundedAmountMinor ?? 0} vs stripe=${remote.amountRefundedMinor} minor units`
            );
          }
          if (
            remote.currencyCode &&
            remote.currencyCode.toUpperCase() !== order.currencyCode.toUpperCase()
          ) {
            issues.push(`Currency differs: local=${order.currencyCode} vs stripe=${remote.currencyCode}`);
          }

          return {
            orderNumber: order.orderNumber,
            localStatus: order.paymentStatus || 'unknown',
            remoteStatus: remote.paymentStatus,
            localAmountMinor: order.amountMinorExpected ?? null,
            remoteAmountMinor: remote.amountTotalMinor ?? null,
            localRefundedMinor: order.refundedAmountMinor ?? 0,
            remoteRefundedMinor: remote.amountRefundedMinor ?? 0,
            currencyCode: order.currencyCode,
            state: issues.length === 0 ? ('in_sync' as const) : ('mismatch' as const),
            issues,
          };
        } catch (err) {
          return {
            orderNumber: order.orderNumber,
            localStatus: order.paymentStatus || 'unknown',
            localAmountMinor: order.amountMinorExpected ?? null,
            currencyCode: order.currencyCode,
            state: 'stripe_error' as const,
            issues: [(err as Error).message || 'Unable to fetch payment state from Stripe.'],
          };
        }
      })
    );

    const summary = {
      checked: results.length,
      inSync: results.filter((r) => r.state === 'in_sync').length,
      mismatches: results.filter((r) => r.state === 'mismatch').length,
      errors: results.filter((r) => r.state === 'stripe_error').length,
      demoSkipped: results.filter((r) => r.state === 'not_applicable_demo').length,
    };

    res.json({ mode: paymentAdapter.mode, provider: paymentAdapter.providerId, summary, results });
  });

  app.post('/api/admin/payments/reconcile/:orderNumber/sync', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    if (!paymentAdapter.supportsReconciliation) {
      res.status(400).json({ error: 'Stripe reconciliation sync requires PAYMENT_PROVIDER=stripe.' });
      return;
    }
    const order = await findOrderByNumber(String(req.params.orderNumber || ''));
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    let remote;
    try {
      remote = await paymentAdapter.fetchPaymentState(order);
    } catch (err) {
      res.status(502).json({ error: (err as Error).message || 'Unable to reach Stripe.' });
      return;
    }

    // Never mark an order paid if Stripe amount or currency disagrees with local expected totals
    if (remote.paymentStatus === 'paid' || remote.paymentStatus === 'partially_refunded') {
      const check = verifyPaymentMatchesOrder(
        {
          orderNumber: order.orderNumber,
          currencyCode: remote.currencyCode,
          amountTotalMinor: remote.amountTotalMinor,
        },
        order
      );
      if (!check.ok) {
        order.paymentMismatchNote = check.reason;
        await updateOrder(order);
        res.status(422).json({ error: check.reason, order });
        return;
      }
    }

    const before = {
      paymentStatus: order.paymentStatus,
      refundedAmountMinor: order.refundedAmountMinor ?? 0,
    };
    const nowIso = new Date().toISOString();
    if (remote.paymentIntentId) order.paymentIntentId = remote.paymentIntentId;
    if (typeof remote.amountRefundedMinor === 'number') {
      order.refundedAmountMinor = remote.amountRefundedMinor;
      order.refundedAmountDisplay = minorUnitsToDisplay(remote.amountRefundedMinor, order.currencyCode);
    }
    if (remote.paymentStatus === 'paid') {
      order.paymentStatus = 'paid';
      order.paidAmountMinor = remote.amountTotalMinor ?? order.paidAmountMinor;
      order.paidCurrencyCode = remote.currencyCode ?? order.paidCurrencyCode;
      order.paymentSettledAt = order.paymentSettledAt || nowIso;
      if (order.status === 'Pending Payment') order.status = 'Confirmed';
    } else if (remote.paymentStatus === 'partially_refunded' || remote.paymentStatus === 'refunded' || remote.paymentStatus === 'disputed') {
      order.paymentStatus = remote.paymentStatus;
    } else if (remote.paymentStatus === 'expired') {
      order.paymentStatus = 'cancelled';
    } else if (remote.paymentStatus === 'failed') {
      order.paymentStatus = 'failed';
    } else if (remote.paymentStatus === 'processing' || remote.paymentStatus === 'unpaid') {
      order.paymentStatus = 'pending_payment';
    }
    order.trackingEvents.push({
      statusLabel: 'Reconciled with Stripe',
      location: `${getDb().storeProfile.city} Hub`,
      note: `Admin synced payment status from Stripe (${remote.paymentStatus}).`,
      timestamp: nowIso,
    });
    await updateOrder(order);
    await logAdminAudit(req, 'payment.reconciled', 'order', order.orderNumber, {
      before,
      after: {
        paymentStatus: order.paymentStatus,
        refundedAmountMinor: order.refundedAmountMinor ?? 0,
      },
      metadata: { remoteStatus: remote.paymentStatus },
    });
    res.json({ order, remote });
  });

  app.get('/api/admin/webhooks', requireAdmin, async (req, res) => {
    const page = req.query.page ? Number(req.query.page) : 1;
    const pageSize = req.query.pageSize ? Number(req.query.pageSize) : 50;
    const result = await listWebhookEvents({ page, pageSize });
    res.json(result);
  });

  app.post('/api/admin/promotions', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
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
    await logAdminAudit(req, 'promotion.upserted', 'promotion', cleanCode, { after: entry });
    res.status(201).json({ promotions: db.promotions });
  });

  app.delete('/api/admin/promotions/:code', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const cleanCode = String(req.params.code || '').trim().toUpperCase();
    db.promotions = db.promotions.filter((p) => p.code.toUpperCase() !== cleanCode);
    saveDb(db);
    await logAdminAudit(req, 'promotion.deleted', 'promotion', cleanCode);
    res.json({ promotions: db.promotions });
  });

  app.put('/api/admin/referrals/ledger/:id', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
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
    const before = { status: entry.status };
    entry.status = status;
    await updateReferralLedgerEntry(entry);
    await logAdminAudit(req, 'referral_ledger.updated', 'referral_ledger', entry.id, {
      before,
      after: { status: entry.status },
      metadata: { orderNumber: entry.orderNumber, commissionUsd: entry.commissionUsd },
    });
    res.json({ entry });
  });

  // ---------------------------------------------------------------------------
  // Phase 6: White-Label Setup Wizard, Media Library & CSV Import/Export
  // ---------------------------------------------------------------------------

  // Public WebP media serving (storage-adapter backed, nosniff + immutable cache)
  app.get('/api/media/:id', async (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!/^med-[a-zA-Z0-9-]+$/.test(id)) {
      res.status(400).json({ error: 'Invalid media id.' });
      return;
    }
    const asset = await getMediaAssetById(id);
    if (!asset) {
      res.status(404).json({ error: 'Media asset not found.' });
      return;
    }
    const useThumb = req.query.variant === 'thumb' && asset.thumbBase64;
    const buffer = Buffer.from(useThumb ? asset.thumbBase64! : asset.dataBase64, 'base64');
    res.setHeader('Content-Type', asset.mimeType || 'image/webp');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(buffer);
  });

  app.get('/api/admin/media', requireAdmin, async (_req, res) => {
    const items = await listMediaAssets();
    res.json({ items });
  });

  app.post('/api/admin/media/upload', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const body = (req.body || {}) as {
      dataBase64?: string;
      filename?: string;
      altText?: string;
    };
    try {
      const processed = await processUploadedImage({
        base64Data: body.dataBase64 || '',
        originalName: body.filename || 'product-image',
        altText: body.altText,
      });
      const saved = await saveMediaAsset(processed);
      await logAdminAudit(req, 'media.uploaded', 'media_asset', saved.id, {
        after: { id: saved.id, originalName: saved.originalName, sizeBytes: saved.sizeBytes, width: saved.width, height: saved.height },
      });
      res.status(201).json({ asset: saved });
    } catch (err) {
      if (err instanceof MediaValidationError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      throw err;
    }
  });

  app.put('/api/admin/media/:id', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '');
    const altText = typeof req.body?.altText === 'string' ? req.body.altText : '';
    const updated = await updateMediaAssetMeta(id, { altText });
    if (!updated) {
      res.status(404).json({ error: 'Media asset not found.' });
      return;
    }
    await logAdminAudit(req, 'media.updated', 'media_asset', updated.id, {
      after: { altText: updated.altText },
    });
    res.json({ asset: updated });
  });

  app.delete('/api/admin/media/:id', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '');
    const deleted = await deleteMediaAsset(id);
    if (!deleted) {
      res.status(404).json({ error: 'Media asset not found.' });
      return;
    }
    // Remove deleted media references from product galleries safely
    const db = getDb();
    let detachedCount = 0;
    for (const prod of db.products) {
      if (Array.isArray(prod.images) && prod.images.some((img) => img.mediaId === id)) {
        prod.images = prod.images.filter((img) => img.mediaId !== id);
        if (prod.imageUrl === `/api/media/${id}`) {
          prod.imageUrl = prod.images[0]?.url;
        }
        detachedCount += 1;
      } else if (prod.imageUrl === `/api/media/${id}`) {
        prod.imageUrl = undefined;
        detachedCount += 1;
      }
    }
    if (detachedCount > 0) saveDb(db);
    await logAdminAudit(req, 'media.deleted', 'media_asset', id, { metadata: { detachedCount } });
    res.json({ deleted: true, detachedProducts: detachedCount });
  });

  app.put('/api/admin/products/:sku/images', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const skuParam = String(req.params.sku || '').toUpperCase();
    const product = db.products.find((p) => p.sku.toUpperCase() === skuParam);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const rawImages = (req.body as { images?: ProductImageItem[] })?.images;
    if (!Array.isArray(rawImages)) {
      res.status(400).json({ error: 'images array is required.' });
      return;
    }
    const normalized: ProductImageItem[] = [];
    for (let i = 0; i < Math.min(12, rawImages.length); i += 1) {
      const item = rawImages[i];
      const safeUrl = sanitizeSafeMediaUrl(item.url);
      if (!safeUrl) {
        res.status(400).json({ error: `Invalid image URL at index ${i}.` });
        return;
      }
      normalized.push({
        ...(item.mediaId ? { mediaId: String(item.mediaId).slice(0, 80) } : {}),
        url: safeUrl,
        ...(item.thumbUrl && sanitizeSafeMediaUrl(item.thumbUrl)
          ? { thumbUrl: sanitizeSafeMediaUrl(item.thumbUrl) }
          : {}),
        alt: String(item.alt || product.name).trim().slice(0, 220),
        sortOrder: i,
        isPrimary: Boolean(item.isPrimary),
      });
    }
    if (normalized.length > 0 && !normalized.some((img) => img.isPrimary)) {
      normalized[0].isPrimary = true;
    }
    const primary = normalized.find((img) => img.isPrimary) || normalized[0];
    product.images = normalized;
    product.imageUrl = primary?.url;
    saveDb(db);
    await logAdminAudit(req, 'product.images_updated', 'product', product.sku, {
      after: { count: normalized.length, primaryUrl: product.imageUrl },
    });
    res.json({ product });
  });

  // Catalog CSV Import & Export
  const parseCsvKind = (raw: unknown): CsvImportKind => {
    const val = String(raw || 'products').toLowerCase();
    if (val === 'categories' || val === 'compatibility_groups' || val === 'bulk_updates') {
      return val;
    }
    return 'products';
  };

  app.get('/api/admin/catalog/csv/sample', requireAdmin, (req, res) => {
    const kind = parseCsvKind(req.query.kind);
    const db = getDb();
    const csv = getSampleCsv(kind, db.storeProfile.storeName || 'Store');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="sample-${kind}.csv"`);
    res.send(csv);
  });

  app.get('/api/admin/catalog/csv/export', requireAdmin, (req, res) => {
    const kind = parseCsvKind(req.query.kind);
    const db = getDb();
    const csv = exportCatalogCsv(db, kind);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="export-${kind}.csv"`);
    res.send(csv);
  });

  app.post('/api/admin/catalog/csv/preview', requireAdmin, (req, res) => {
    const db = getDb();
    const kind = parseCsvKind(req.body?.kind);
    const csvText = String(req.body?.csvText || '');
    const result = validateCsvImport(db, kind, csvText);
    res.json(result.preview);
  });

  app.post('/api/admin/catalog/csv/import', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const kind = parseCsvKind(req.body?.kind);
    const csvText = String(req.body?.csvText || '');
    const validated = validateCsvImport(db, kind, csvText);
    if (validated.preview.errorCount > 0) {
      res.status(422).json({
        error: `Import blocked: ${validated.preview.errorCount} validation error(s) found.`,
        preview: validated.preview,
      });
      return;
    }

    const syncStock: Array<{ sku: string; onHandQty: number; lowStockThreshold?: number }> = [];
    if (kind === 'products' && validated.productsToUpsert) {
      const idxBySku = new Map(db.products.map((p, idx) => [p.sku.toUpperCase(), idx]));
      for (const prod of validated.productsToUpsert) {
        const idx = idxBySku.get(prod.sku.toUpperCase());
        if (idx !== undefined) {
          db.products[idx] = prod;
        } else {
          db.products.push(prod);
        }
        syncStock.push({ sku: prod.sku, onHandQty: prod.stockQty, lowStockThreshold: prod.lowStockThreshold ?? 5 });
      }
    } else if (kind === 'categories' && validated.categoriesToUpsert) {
      const map = new Map((db.storeProfile.categories || []).map((c) => [c.slug, c]));
      for (const c of validated.categoriesToUpsert) map.set(c.slug, c);
      db.storeProfile.categories = Array.from(map.values());
    } else if (kind === 'compatibility_groups' && validated.groupsToUpsert) {
      const map = new Map((db.storeProfile.compatibilityGroups || []).map((g) => [g.id, g]));
      for (const g of validated.groupsToUpsert) map.set(g.id, g);
      db.storeProfile.compatibilityGroups = Array.from(map.values());
    } else if (kind === 'bulk_updates' && validated.bulkUpdates) {
      const gbpRate = db.currencies.find((c) => c.code === 'GBP')?.exchangeRateFromUsd || 0.79;
      const kesRate = db.currencies.find((c) => c.code === 'KES')?.exchangeRateFromUsd || 129;
      for (const patch of validated.bulkUpdates) {
        const target = db.products.find((p) => p.sku.toUpperCase() === patch.sku.toUpperCase());
        if (!target) continue;
        if (typeof patch.priceUsd === 'number') {
          target.priceUsd = patch.priceUsd;
          target.priceGbp = Math.round(patch.priceUsd * gbpRate * 100) / 100;
          target.priceKes = Math.round(patch.priceUsd * kesRate);
        }
        if (patch.salePriceUsd === null) {
          target.salePriceUsd = undefined;
          target.saleBadgeText = undefined;
        } else if (typeof patch.salePriceUsd === 'number') {
          target.salePriceUsd = patch.salePriceUsd;
          target.saleBadgeText = `Save $${Math.round(target.priceUsd - patch.salePriceUsd)}`;
        }
        if (typeof patch.stockQty === 'number') {
          target.stockQty = patch.stockQty;
          syncStock.push({ sku: target.sku, onHandQty: patch.stockQty, lowStockThreshold: target.lowStockThreshold ?? 5 });
        }
        if (typeof patch.isActive === 'boolean') {
          target.isActive = patch.isActive;
        }
      }
    }

    saveDb(db);
    if (syncStock.length > 0) {
      await ensureInventoryItems(syncStock);
    }
    await logAdminAudit(req, 'catalog.csv_imported', 'catalog', kind, {
      after: { toCreate: validated.preview.toCreate, toUpdate: validated.preview.toUpdate, totalRows: validated.preview.totalRows },
    });
    res.json({
      imported: true,
      summary: validated.preview,
      productCount: db.products.length,
    });
  });

  // 7-Step First-Run Setup Wizard & White-Label Controls
  app.get('/api/admin/setup/presets', requireAdmin, (_req, res) => {
    res.json({
      presets: VERTICAL_PRESET_LIST.map((p) => ({
        id: p.id,
        label: p.label,
        description: p.description,
        defaultStoreName: p.defaultStoreName,
        defaultTagline: p.defaultTagline,
        orderNumberPrefix: p.orderNumberPrefix,
        defaultThemeKey: p.defaultThemeKey,
        primaryHex: p.primaryHex,
        accentHex: p.accentHex,
        surfaceTintHex: p.surfaceTintHex,
        sampleProductCount: p.sampleProducts.length,
        sampleBuildCount: p.sampleBuilds.length,
      })),
    });
  });

  app.get('/api/admin/setup/status', requireAdmin, async (_req, res) => {
    const db = getDb();
    const repo = getRepository();
    const dbHealthy = repo.checkHealth ? await repo.checkHealth() : true;
    const ordersRes = await listOrders({ page: 1, pageSize: 1 });
    const stripeConfigured = Boolean(process.env.STRIPE_SECRET_KEY?.trim());
    const stripeWebhookConfigured = Boolean(process.env.STRIPE_WEBHOOK_SECRET?.trim());
    const finalizedLegal = db.legalDocuments.filter((d) => d.isFinalized).length;
    const allLegalFinalized = db.legalDocuments.length > 0 && finalizedLegal === db.legalDocuments.length;
    const demoDataActive = Boolean(db.storeProfile.demoDataActive ?? (env.appMode === 'demo'));
    const hasBranding = Boolean(
      db.storeProfile.storeName?.trim() &&
        db.storeProfile.supportEmail?.trim() &&
        db.brandColors?.primaryHex
    );

    const checklist: SetupChecklistItem[] = [
      {
        id: 'database',
        label: 'Database connection & migrations',
        status: dbHealthy ? 'ready' : 'action_required',
        detail: dbHealthy
          ? `Connected using ${repo.adapterName} storage adapter.`
          : 'Database health check failed. Verify DATABASE_URL.',
      },
      {
        id: 'admin_security',
        label: 'Administrator account & 2FA',
        status: db.adminTotp?.enabled ? 'ready' : env.isProduction ? 'action_required' : 'warning',
        detail: db.adminTotp?.enabled
          ? 'Administrator credentials and TOTP two-factor authentication are enabled.'
          : 'Admin account active. Enable TOTP 2FA before going live in production.',
        actionTab: 'setup',
      },
      {
        id: 'stripe',
        label: 'Stripe payments & webhook readiness',
        status:
          stripeConfigured && stripeWebhookConfigured
            ? 'ready'
            : env.isProduction
            ? 'action_required'
            : 'warning',
        detail:
          stripeConfigured && stripeWebhookConfigured
            ? 'Stripe API key and webhook signing secret are configured.'
            : env.appMode === 'demo'
            ? 'Running in simulated demo checkout mode. Add Stripe keys before accepting live payments.'
            : 'STRIPE_SECRET_KEY and/or STRIPE_WEBHOOK_SECRET are not configured yet.',
        actionTab: 'setup',
      },
      {
        id: 'email',
        label: 'Transactional email delivery',
        status: emailAdapter.providerId === 'simulated' ? (env.isProduction ? 'warning' : 'ready') : 'ready',
        detail:
          emailAdapter.providerId === 'simulated'
            ? 'Using simulated email delivery for preview/testing.'
            : `Email provider active: ${emailAdapter.providerId}.`,
        actionTab: 'orders',
      },
      {
        id: 'branding',
        label: 'Store identity & branding',
        status: hasBranding ? 'ready' : 'action_required',
        detail: hasBranding
          ? `Active brand: ${db.storeProfile.storeName} (${db.storeProfile.orderNumberPrefix || 'SB'} orders).`
          : 'Complete store name, support email, and brand colors.',
        actionTab: 'colors',
      },
      {
        id: 'legal',
        label: 'Legal & policy pages finalized',
        status: allLegalFinalized ? 'ready' : 'warning',
        detail: `${finalizedLegal} of ${db.legalDocuments.length} legal pages marked finalized.`,
        actionTab: 'legal',
      },
      {
        id: 'demo_data',
        label: 'Demo data cleanup',
        status: demoDataActive ? (env.isProduction ? 'action_required' : 'warning') : 'ready',
        detail: demoDataActive
          ? 'Sample/demo catalog records are currently active. Purge before production launch.'
          : 'Clean store data — no demo catalog flag active.',
        actionTab: 'setup',
      },
    ];

    const payload: SetupStatusPayload = {
      appMode: env.appMode,
      setupWizardCompleted: Boolean(db.storeProfile.setupWizardCompleted),
      demoDataActive,
      verticalId: db.storeProfile.verticalId || 'computer-hardware',
      orderNumberPrefix: sanitizeOrderPrefix(db.storeProfile.orderNumberPrefix, 'SB'),
      productCount: db.products.length,
      buildCount: db.builds.length,
      orderCount: ordersRes.total,
      stripeConfigured,
      stripeWebhookConfigured,
      emailProvider: emailAdapter.providerId,
      adminTotpEnabled: Boolean(db.adminTotp?.enabled),
      checklist,
    };
    res.json(payload);
  });

  app.post('/api/admin/setup/apply-vertical', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const rawId = String(req.body?.verticalId || '').trim() as StoreVerticalPresetId;
    const preset = VERTICAL_PRESETS[rawId];
    if (!preset) {
      res.status(400).json({ error: `Unknown vertical preset "${rawId}".` });
      return;
    }
    const catalogMode: 'preset' | 'empty' = req.body?.catalogMode === 'empty' ? 'empty' : 'preset';
    const overrideName = typeof req.body?.storeName === 'string' && req.body.storeName.trim()
      ? req.body.storeName.trim()
      : preset.defaultStoreName;
    const overrideEmail = typeof req.body?.supportEmail === 'string' && req.body.supportEmail.trim()
      ? req.body.supportEmail.trim()
      : preset.defaultSupportEmail;
    const prefix = sanitizeOrderPrefix(req.body?.orderNumberPrefix, preset.orderNumberPrefix);

    const beforeVertical = db.storeProfile.verticalId || 'computer-hardware';

    db.storeProfile = {
      ...db.storeProfile,
      storeName: overrideName,
      tagline: preset.defaultTagline,
      aboutText: preset.defaultAboutText,
      supportEmail: overrideEmail,
      verticalId: preset.id,
      orderNumberPrefix: prefix,
      sampleOrderNumber: `${prefix}-${new Date().getFullYear()}-1001`,
      seoDefaultDescription: preset.defaultAboutText,
      terminology: { ...preset.terminology },
      categories: preset.categories.map((c) => ({ ...c })),
      compatibilityGroups: preset.compatibilityGroups.map((g) => ({ ...g })),
      demoDataActive: catalogMode === 'preset' && (preset.id === 'computer-hardware' || preset.sampleProducts.length > 0),
    };

    activateTheme(db, preset.defaultThemeKey);
    db.brandColors = buildValidatedColorScheme({
      primaryHex: preset.primaryHex,
      accentHex: preset.accentHex,
      surfaceTintHex: preset.surfaceTintHex,
    });

    if (catalogMode === 'empty') {
      db.products = [];
      db.builds = [];
      db.storefrontFaqs = [];
    } else if (preset.id === 'computer-hardware') {
      const seed = createInitialSeedDatabase();
      db.products = seed.products;
      db.builds = seed.builds;
      db.storefrontFaqs = seed.storefrontFaqs;
    } else {
      db.products = preset.sampleProducts.map((p) => ({
        ...p,
        seo: { ...p.seo, title: `${p.name} | ${overrideName}` },
      }));
      db.builds = preset.sampleBuilds.map((b) => ({
        ...b,
        seo: { ...b.seo, title: `${b.name} | ${overrideName}` },
      }));
      db.storefrontFaqs = preset.faqs.map((f) => ({ ...f }));
    }

    db.legalDocuments = buildNeutralLegalDocuments(overrideName, db.storeProfile.returnsWindowDays || 30);
    // Clear saved builds from prior vertical to avoid stale SKUs in community/saved gallery
    if (beforeVertical !== preset.id) {
      db.savedBuilds = [];
    }
    saveDb(db);

    if (db.products.length > 0) {
      await ensureInventoryItems(
        db.products.map((p) => ({ sku: p.sku, onHandQty: p.stockQty, lowStockThreshold: p.lowStockThreshold ?? 5 }))
      );
    }

    await logAdminAudit(req, 'setup.vertical_applied', 'store_profile', preset.id, {
      before: { verticalId: beforeVertical },
      after: { verticalId: preset.id, storeName: overrideName, orderNumberPrefix: prefix, catalogMode, products: db.products.length },
    });

    res.json({
      applied: true,
      verticalId: preset.id,
      storeProfile: db.storeProfile,
      brandColors: db.brandColors,
      activeTheme: getActiveTheme(db),
      productCount: db.products.length,
      buildCount: db.builds.length,
    });
  });

  app.post('/api/admin/setup/purge-demo', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const removedProducts = db.products.length;
    const removedBuilds = db.builds.length;
    db.products = [];
    db.builds = [];
    db.promotions = [];
    db.savedBuilds = [];
    db.storeProfile.demoDataActive = false;
    saveDb(db);
    await logAdminAudit(req, 'setup.demo_purged', 'store_profile', 'demo', {
      after: { removedProducts, removedBuilds },
    });
    res.json({ purged: true, removedProducts, removedBuilds, demoDataActive: false });
  });

  app.post('/api/admin/setup/complete', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    db.storeProfile.setupWizardCompleted = true;
    saveDb(db);
    await logAdminAudit(req, 'setup.completed', 'store_profile', 'wizard', {
      after: { setupWizardCompleted: true, verticalId: db.storeProfile.verticalId },
    });
    res.json({ setupWizardCompleted: true, storeProfile: db.storeProfile });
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
