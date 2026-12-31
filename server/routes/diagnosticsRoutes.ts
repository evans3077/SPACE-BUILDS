import type express from 'express';
import type { RequestHandler } from 'express';
import { storeConfig } from '../../src/config/store.config';
import type { EmailAdapter } from '../adapters/email';
import type { ValidatedEnvConfig } from '../env';
import { EMAIL_TEMPLATE_KEYS, type EmailTemplateKey } from '../emailTemplates';
import {
  buildSampleEmailPreviews,
  simulateWebhookTransition,
  WEBHOOK_SIMULATION_SCENARIOS,
  type WebhookSimulationScenarioId,
} from '../diagnostics';
import { createRateLimiter } from '../httpSecurity';
import { VERTICAL_PRESET_LIST, sanitizeOrderPrefix } from '../verticalPresets';
import { findOrderByNumber, getDb } from '../store';
import { logAdminAudit, type AuthenticatedRequest } from '../middleware/authCookies';

export function registerDiagnosticsRoutes(
  app: express.Express,
  deps: {
    requireAdmin: RequestHandler;
    requireAdminWith2fa: RequestHandler;
    env: ValidatedEnvConfig;
    emailAdapter: EmailAdapter;
  }
): void {
  const { requireAdmin, requireAdminWith2fa, env, emailAdapter } = deps;

  const testEmailLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 5,
    message: 'Too many test emails sent. Wait a minute before retrying.',
  });

  /**
   * Public read-only vertical showcase presets for the non-destructive storefront preview switcher.
   * Exposes zero PII, zero secrets, and performs zero database writes.
   */
  app.get('/api/storefront/vertical-previews', (_req, res) => {
    const db = getDb();
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    res.json({
      liveVerticalId: db.storeProfile.verticalId || 'computer-hardware',
      previews: VERTICAL_PRESET_LIST.map((p) => ({
        id: p.id,
        label: p.label,
        description: p.description,
        defaultStoreName: p.defaultStoreName,
        defaultTagline: p.defaultTagline,
        defaultAboutText: p.defaultAboutText,
        defaultThemeKey: p.defaultThemeKey,
        primaryHex: p.primaryHex,
        accentHex: p.accentHex,
        surfaceTintHex: p.surfaceTintHex,
        orderNumberPrefix: p.orderNumberPrefix,
        terminology: p.terminology,
        categories: p.categories,
        sampleProducts: p.sampleProducts,
        sampleBuilds: p.sampleBuilds,
        faqs: p.faqs,
      })),
    });
  });

  /**
   * Read-only demo diagnostics for /admin/demo so prospective buyers can explore
   * branded email previews and the webhook simulator without signing in.
   */
  app.get('/api/admin/demo/diagnostics', (_req, res) => {
    if (!storeConfig.features.enableAdminDemo) {
      res.status(404).json({ error: 'Admin demo mode is disabled.' });
      return;
    }
    const db = getDb();
    const prefix = sanitizeOrderPrefix(db.storeProfile.orderNumberPrefix, 'SB');
    const year = new Date().getFullYear();
    const sampleOrderNumber = db.storeProfile.sampleOrderNumber || `${prefix}-${year}-1001`;
    const templates = buildSampleEmailPreviews(db.storeProfile, db.brandColors?.primaryHex, db.products);
    res.json({
      isDemo: true,
      provider: emailAdapter.providerId,
      mode: env.appMode,
      templates,
      scenarios: WEBHOOK_SIMULATION_SCENARIOS,
      sampleOrders: [
        {
          orderNumber: sampleOrderNumber,
          currencyCode: db.storeProfile.baseCurrency || 'USD',
          grandTotalDisplay: 849,
          paymentStatus: 'pending_payment',
          fulfillmentStatus: 'Pending Payment',
          status: 'Pending Payment',
          stockState: 'reserved',
        },
        {
          orderNumber: `${prefix}-${year}-1002`,
          currencyCode: db.storeProfile.baseCurrency || 'USD',
          grandTotalDisplay: 1299,
          paymentStatus: 'paid',
          fulfillmentStatus: 'Payment Confirmed',
          status: 'Confirmed',
          stockState: 'deducted',
        },
      ],
      webhookEvents: [
        {
          eventId: 'evt_demo_checkout_001',
          provider: 'stripe',
          eventType: 'checkout.session.completed',
          orderNumber: `${prefix}-${year}-1002`,
          status: 'processed',
          attempts: 1,
          processedAt: new Date(Date.now() - 18 * 60_000).toISOString(),
        },
        {
          eventId: 'evt_demo_failed_002',
          provider: 'stripe',
          eventType: 'payment_intent.payment_failed',
          orderNumber: sampleOrderNumber,
          status: 'processed',
          attempts: 1,
          processedAt: new Date(Date.now() - 75 * 60_000).toISOString(),
        },
      ],
    });
  });

  /**
   * Public demo-safe dry-run webhook simulator (read-only, zero DB writes).
   */
  app.post('/api/admin/demo/webhooks/simulate', (req, res) => {
    if (!storeConfig.features.enableAdminDemo) {
      res.status(404).json({ error: 'Admin demo mode is disabled.' });
      return;
    }
    const scenario = String(req.body?.scenario || 'payment_succeeded') as WebhookSimulationScenarioId;
    if (!WEBHOOK_SIMULATION_SCENARIOS.some((s) => s.id === scenario)) {
      res.status(400).json({ error: `Unsupported simulation scenario "${scenario}".` });
      return;
    }
    const db = getDb();
    const prefix = sanitizeOrderPrefix(db.storeProfile.orderNumberPrefix, 'SB');
    const year = new Date().getFullYear();
    const orderNumber =
      typeof req.body?.orderNumber === 'string' && req.body.orderNumber.trim()
        ? req.body.orderNumber.trim().slice(0, 48)
        : db.storeProfile.sampleOrderNumber || `${prefix}-${year}-1001`;
    const isPaidSample = orderNumber.endsWith('1002');
    const result = simulateWebhookTransition(
      scenario,
      {
        orderNumber,
        currencyCode: db.storeProfile.baseCurrency || 'USD',
        grandTotalDisplay: isPaidSample ? 1299 : 849,
        paymentStatus: isPaidSample ? 'paid' : 'pending_payment',
        fulfillmentStatus: isPaidSample ? 'Payment Confirmed' : 'Pending Payment',
        status: isPaidSample ? 'Confirmed' : 'Pending Payment',
        stockState: isPaidSample ? 'deducted' : 'reserved',
      },
      db.storeProfile.city || 'Primary'
    );
    res.json({ simulation: result });
  });

  app.get('/api/admin/email-templates', requireAdmin, (_req, res) => {
    const db = getDb();
    const templates = buildSampleEmailPreviews(db.storeProfile, db.brandColors?.primaryHex, db.products);
    res.json({
      provider: emailAdapter.providerId,
      mode: env.appMode,
      templates,
      scenarios: WEBHOOK_SIMULATION_SCENARIOS,
    });
  });

  app.post(
    '/api/admin/email-templates/send-test',
    requireAdminWith2fa,
    testEmailLimiter,
    async (req: AuthenticatedRequest, res) => {
      const template = String(req.body?.template || '').trim() as EmailTemplateKey;
      const to = String(req.body?.to || '').trim();
      if (!EMAIL_TEMPLATE_KEYS.includes(template)) {
        res.status(400).json({ error: `Unknown email template "${template}".` });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to) || to.length > 180) {
        res.status(400).json({ error: 'Enter a valid recipient email address.' });
        return;
      }

      const db = getDb();
      const previews = buildSampleEmailPreviews(db.storeProfile, db.brandColors?.primaryHex, db.products);
      const rendered = previews.find((p) => p.template === template);
      if (!rendered) {
        res.status(404).json({ error: 'Email template not found.' });
        return;
      }

      const dispatchResult = await emailAdapter.send({
        to,
        subject: `[TEST] ${rendered.subject}`,
        text: rendered.text,
        html: rendered.html,
      });

      await logAdminAudit(req, 'email.test_sent', 'email_template', template, {
        after: { to, provider: emailAdapter.providerId, delivered: dispatchResult.delivered },
      });

      res.json({
        sent: dispatchResult.delivered,
        provider: emailAdapter.providerId,
        messageId: dispatchResult.messageId,
        to,
        template,
      });
    }
  );

  app.post('/api/admin/webhooks/simulate', requireAdmin, async (req: AuthenticatedRequest, res) => {
    const scenario = String(req.body?.scenario || 'payment_succeeded') as WebhookSimulationScenarioId;
    if (!WEBHOOK_SIMULATION_SCENARIOS.some((s) => s.id === scenario)) {
      res.status(400).json({ error: `Unsupported simulation scenario "${scenario}".` });
      return;
    }
    const db = getDb();
    const rawOrderNum = typeof req.body?.orderNumber === 'string' ? req.body.orderNumber.trim() : '';
    const existing = rawOrderNum ? await findOrderByNumber(rawOrderNum) : null;
    const prefix = sanitizeOrderPrefix(db.storeProfile.orderNumberPrefix, 'SB');
    const year = new Date().getFullYear();

    const target = existing || {
      orderNumber: rawOrderNum || db.storeProfile.sampleOrderNumber || `${prefix}-${year}-1001`,
      currencyCode: db.storeProfile.baseCurrency || 'USD',
      grandTotalDisplay: 499,
      paymentStatus: 'pending_payment' as const,
      fulfillmentStatus: 'Pending Payment' as const,
      status: 'Pending Payment' as const,
      stockState: 'reserved' as const,
    };

    const simulation = simulateWebhookTransition(scenario, target, db.storeProfile.city || 'Primary');
    res.json({
      usedExistingOrder: Boolean(existing),
      simulation,
    });
  });
}
