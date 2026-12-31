import type express from 'express';
import type { RequestHandler } from 'express';
import type { AuthenticatedRequest } from '../middleware/authCookies';
import { logAdminAudit } from '../middleware/authCookies';
import type { EmailAdapter } from '../adapters/email';
import type { ValidatedEnvConfig } from '../env';
import type { SetupChecklistItem, SetupStatusPayload, StoreVerticalPresetId } from '../../src/types';
import { buildValidatedColorScheme } from '../security';
import {
  VERTICAL_PRESETS,
  VERTICAL_PRESET_LIST,
  buildNeutralLegalDocuments,
  sanitizeOrderPrefix,
} from '../verticalPresets';
import {
  activateTheme,
  createInitialSeedDatabase,
  ensureInventoryItems,
  getActiveTheme,
  getDb,
  getRepository,
  listOrders,
  saveDb,
} from '../store';

export function registerSetupRoutes(
  app: express.Express,
  deps: {
    requireAdmin: RequestHandler;
    requireAdminWith2fa: RequestHandler;
    env: ValidatedEnvConfig;
    emailAdapter: EmailAdapter;
  }
): void {
  const { requireAdmin, requireAdminWith2fa, env, emailAdapter } = deps;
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
}
