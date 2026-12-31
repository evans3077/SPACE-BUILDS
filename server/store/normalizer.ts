import { DEFAULT_STOREFRONT_FAQS } from '../../src/lib/storefrontFaqs';
import type { SpaceBuildsDatabase } from '../adapters/types';
import { createDefaultShippingRules } from '../shipping';
import { CURRENT_CATALOG_SEED_VERSION, createInitialSeedDatabase } from './seed';

export function normalizeLoadedDatabase(
  parsed: SpaceBuildsDatabase,
  options: { isProduction?: boolean } = {}
): SpaceBuildsDatabase {
  const isProduction = Boolean(options.isProduction);

  if (!parsed.storeProfile.discountPrecedence) {
    parsed.storeProfile.discountPrecedence = 'stack_both';
  }
  if (!Array.isArray(parsed.orders)) {
    parsed.orders = [];
  }
  if (!Array.isArray(parsed.customers)) {
    parsed.customers = [];
  }
  if (!Array.isArray(parsed.referralLedger)) {
    parsed.referralLedger = [];
  }
  if (!Array.isArray(parsed.promotions)) {
    parsed.promotions = [];
  }
  if (!Array.isArray(parsed.passwordResetTokens)) {
    parsed.passwordResetTokens = [];
  }
  if (!Array.isArray(parsed.processedWebhookEvents)) {
    parsed.processedWebhookEvents = [];
  }
  if (!Array.isArray(parsed.savedBuilds)) {
    parsed.savedBuilds = [];
  }
  if (typeof parsed.orderSequence !== 'number') {
    parsed.orderSequence = isProduction ? 1000 : 1042;
  }

  // Refresh legacy PC-specific theme copy on persisted databases while preserving active/default state
  if (Array.isArray(parsed.themes)) {
    const neutralThemeCopy: Record<string, { visualCharacter: string; heroStyle: string; bestFit: string }> = {
      'orbital-command': {
        visualCharacter: 'Crisp dark-slate & high-contrast light surfaces, fine technical grid lines, high-clarity CTAs',
        heroStyle: 'Split hero with featured bundle spotlight + quick tabs & instant configurator CTAs',
        bestFit: 'Default flagship look—balanced for conversion, speed, and technical credibility',
      },
      'studio-minimalist': {
        visualCharacter: 'Bright daylight alabaster surfaces, generous whitespace, editorial typography, hairline dividers',
        heroStyle: 'Clean horizontal hero showcase with card-based collection selectors and calm spec summaries',
        bestFit: 'Shoppers preferring a calm, gallery-style editorial storefront feel',
      },
      'esports-rig-lab': {
        visualCharacter: 'High-energy dark mode, crisp angled structure, bold performance callouts',
        heroStyle: 'High-impact dark hero spotlighting flagship bundles and featured editions',
        bestFit: 'High-contrast performance-enthusiast storefronts',
      },
      'modular-blueprint': {
        visualCharacter: 'Technical schematic aesthetic with structured modular tiles, clear slot numbering, and spec blocks',
        heroStyle: 'Bento-style hero tiles mapping directly to each bundle configurator',
        bestFit: 'Power users, technical buyers, and modular kit shoppers',
      },
      'warm-creator': {
        visualCharacter: 'Warm neutral tones, inviting studio framing, soft elevation cards',
        heroStyle: 'Lifestyle-led hero pairing curated collections with direct bundle entry',
        bestFit: 'Design-forward studios, creators, and boutique specialty stores',
      },
    };
    parsed.themes = parsed.themes.map((t) => {
      const neutral = neutralThemeCopy[t.themeKey];
      return neutral ? { ...t, ...neutral } : t;
    });
  }

  const hasLegacyFictionalCatalog =
    !isProduction &&
    ((parsed.catalogSeedVersion ?? 1) < CURRENT_CATALOG_SEED_VERSION ||
      (parsed.products || []).some(
        (p) =>
          p.name.startsWith('Aether AI Pro') ||
          p.name.startsWith('DevCore Pro') ||
          p.name.startsWith('DeskLine 14')
      ));

  if (hasLegacyFictionalCatalog) {
    const fresh = createInitialSeedDatabase();
    const seedSkus = new Set(fresh.products.map((p) => p.sku));
    const customOwnerProducts = (parsed.products || []).filter((p) => !seedSkus.has(p.sku));

    const existingBuildMap = new Map((parsed.builds || []).map((b) => [b.slug, b]));
    const upgradedBuilds = fresh.builds.map((fb) => {
      const prev = existingBuildMap.get(fb.slug);
      return prev
        ? {
            ...fb,
            isActive: prev.isActive,
            placementTier: prev.placementTier,
            discountTiers: prev.discountTiers,
          }
        : fb;
    });
    const freshBuildSlugs = new Set(fresh.builds.map((b) => b.slug));
    const customOwnerBuilds = (parsed.builds || []).filter((b) => !freshBuildSlugs.has(b.slug));

    const freshProductBySku = new Map(fresh.products.map((p) => [p.sku, p]));
    const upgradedOrders = (Array.isArray(parsed.orders) ? parsed.orders : []).map((order) => ({
      ...order,
      itemsSummary: (Array.isArray(order.itemsSummary) ? order.itemsSummary : []).map((line) => {
        const matched = freshProductBySku.get(line.sku);
        return matched ? { ...line, name: matched.name } : line;
      }),
    }));

    parsed.catalogSeedVersion = CURRENT_CATALOG_SEED_VERSION;
    parsed.products = [...fresh.products, ...customOwnerProducts];
    parsed.builds = [...upgradedBuilds, ...customOwnerBuilds];
    parsed.orders = upgradedOrders;
    return parsed;
  }

  for (const prod of parsed.products || []) {
    if (prod.imageUrl) {
      prod.imageUrl = prod.imageUrl.replace(
        /^(\/assets\/products\/sb-[a-z0-9-]+)\.(?:png|jpe?g|avif)$/i,
        '$1.webp'
      );
    }
    if (prod.brand && prod.brand[0] !== prod.brand[0].toUpperCase()) {
      prod.brand = prod.brand.charAt(0).toUpperCase() + prod.brand.slice(1);
    }
    if (Array.isArray(prod.keySpecs) && prod.keySpecs.length > 1) {
      const stitched: string[] = [];
      for (let i = 0; i < prod.keySpecs.length; i += 1) {
        const cur = prod.keySpecs[i];
        const next = prod.keySpecs[i + 1];
        if (next && /(?:^|[\s(])\d{1,3}$/.test(cur) && /^\d{3}(\b|[^0-9])/.test(next)) {
          stitched.push(`${cur},${next}`);
          i += 1;
        } else {
          stitched.push(cur);
        }
      }
      prod.keySpecs = stitched;
    }
  }

  // Only inject demo community builds outside production mode
  if (!isProduction) {
    const existingSavedIds = new Set(parsed.savedBuilds.map((sb) => sb.id));
    const freshCommunitySeeds = createInitialSeedDatabase().savedBuilds;
    for (const seedSb of freshCommunitySeeds) {
      if (!existingSavedIds.has(seedSb.id) && seedSb.id.startsWith('saved-comm-')) {
        parsed.savedBuilds.push(seedSb);
      }
    }
    const alexSaved = parsed.savedBuilds.find((sb) => sb.id === 'saved-alex-studio');
    if (alexSaved && typeof alexSaved.isPublic !== 'boolean') {
      alexSaved.isPublic = true;
      alexSaved.authorDisplayName = alexSaved.authorDisplayName || 'Alex R.';
      alexSaved.notes =
        alexSaved.notes ||
        'Calibrated dual 27-inch BenQ 4K workflow + Wacom Cintiq 16 for brand and packaging sprints.';
      alexSaved.cloneCount = typeof alexSaved.cloneCount === 'number' ? alexSaved.cloneCount : 19;
    }
  }

  if (!Array.isArray(parsed.storefrontFaqs)) {
    parsed.storefrontFaqs = DEFAULT_STOREFRONT_FAQS.map((faq) => ({ ...faq }));
  }

  if (!parsed.shippingRules || !Array.isArray(parsed.shippingRules.zones) || parsed.shippingRules.zones.length === 0) {
    parsed.shippingRules = createDefaultShippingRules(parsed.storeProfile?.city || 'Austin, TX');
  }

  return parsed;
}
