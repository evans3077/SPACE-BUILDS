import type {
  CommunityBuildSummary,
  CurrencyCode,
  CustomBuild,
  Order,
  SavedBuild,
} from '../src/types';
import { calculateCartQuote } from './pricing';
import { getCurrencyConfig, type SpaceBuildsDatabase } from './store';

const MONTHLY_BASELINE_BY_SLUG: Record<string, number> = {
  'ai-workforce': 28,
  'developers-dream': 42,
  'home-office-setup': 35,
  'gamer-setup': 39,
  'graphic-designer': 24,
  'content-creator': 31,
  'mobile-ecosystem': 18,
};

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export function formatAuthorDisplayName(fullName?: string): string {
  const clean = (fullName || '').trim();
  if (!clean) return 'Community Builder';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 24);
  const first = parts[0];
  const lastInitial = parts[parts.length - 1].charAt(0).toUpperCase();
  return `${first} ${lastInitial}.`;
}

export function computeMonthlyBuildCounts(
  builds: CustomBuild[],
  orders: Order[],
  nowMs = Date.now()
): Record<string, number> {
  const counts: Record<string, number> = {};
  const activeBuilds = (Array.isArray(builds) ? builds : []).filter((b) => b.isActive);

  for (const build of activeBuilds) {
    counts[build.slug] = MONTHLY_BASELINE_BY_SLUG[build.slug] ?? 12;
  }

  const cutoffMs = nowMs - THIRTY_DAYS_MS;
  const orderList = Array.isArray(orders) ? orders : [];
  for (const order of orderList) {
    if (!order || order.status === 'Cancelled') continue;
    const createdMs = Date.parse(order.createdAt);
    if (!Number.isFinite(createdMs) || createdMs < cutoffMs) continue;

    const matchedSlugs = new Set<string>();
    if (Array.isArray(order.buildSlugs)) {
      for (const slug of order.buildSlugs) {
        if (slug in counts) {
          matchedSlugs.add(slug);
        }
      }
    }

    if (matchedSlugs.size === 0 && Array.isArray(order.itemsSummary)) {
      for (const line of order.itemsSummary) {
        const lineBuild = (line.buildName || '').trim().toLowerCase();
        if (!lineBuild) continue;
        for (const build of activeBuilds) {
          if (
            lineBuild === build.name.toLowerCase() ||
            lineBuild === build.slug.toLowerCase() ||
            lineBuild.includes(build.name.toLowerCase())
          ) {
            matchedSlugs.add(build.slug);
          }
        }
      }
    }

    for (const slug of matchedSlugs) {
      counts[slug] = (counts[slug] || 0) + 1;
    }
  }

  return counts;
}

export function buildCommunityBuildSummaries(
  db: SpaceBuildsDatabase,
  options: {
    buildSlug?: string;
    currency?: CurrencyCode;
    savedBuilds?: SavedBuild[];
  } = {}
): CommunityBuildSummary[] {
  const buildBySlug = new Map(db.builds.filter((b) => b.isActive).map((b) => [b.slug, b]));
  const productBySku = new Map(db.products.filter((p) => p.isActive).map((p) => [p.sku, p]));
  const currency = getCurrencyConfig(db, options.currency);
  const filterSlug = (options.buildSlug || '').trim().toLowerCase();
  const sourceBuilds = Array.isArray(options.savedBuilds)
    ? options.savedBuilds
    : Array.isArray(db.savedBuilds)
      ? db.savedBuilds
      : [];

  const publicBuilds = sourceBuilds.filter((sb: SavedBuild) => {
    if (!sb.isPublic) return false;
    if (!buildBySlug.has(sb.buildSlug)) return false;
    if (filterSlug && sb.buildSlug.toLowerCase() !== filterSlug) return false;
    return true;
  });

  const summaries: CommunityBuildSummary[] = [];

  for (const sb of publicBuilds) {
    const build = buildBySlug.get(sb.buildSlug);
    if (!build) continue;

    const includedSlots = sb.items.filter((i) => i.included);
    const quote = calculateCartQuote(db, {
      currency: currency.code,
      standaloneItems: [],
      buildGroups: [
        {
          buildSlug: sb.buildSlug,
          customName: sb.customName,
          items: includedSlots.map((i) => ({ slotId: i.slotId, sku: i.sku, qty: i.qty })),
          extraItems: sb.extraSkus,
        },
      ],
    });
    const buildQuote = quote.buildResults[0];
    if (!buildQuote) continue;

    const slotsPreview: CommunityBuildSummary['slotsPreview'] = [];
    for (const item of includedSlots) {
      const slotMeta = build.slots.find((s) => s.id === item.slotId);
      const prod = productBySku.get(item.sku);
      if (!prod) continue;
      slotsPreview.push({
        slotId: item.slotId,
        roleLabel: slotMeta?.roleLabel || prod.category,
        sku: prod.sku,
        productName: prod.name,
        brand: prod.brand,
        qty: item.qty,
        imageUrl: prod.imageUrl,
      });
    }

    for (const extra of sb.extraSkus) {
      const prod = productBySku.get(extra.sku);
      if (!prod) continue;
      slotsPreview.push({
        slotId: `extra-${extra.sku}`,
        roleLabel: `Add-On · ${prod.subcategory}`,
        sku: prod.sku,
        productName: prod.name,
        brand: prod.brand,
        qty: extra.qty,
        imageUrl: prod.imageUrl,
      });
    }

    const totalItemCount =
      includedSlots.reduce((sum, i) => sum + Math.max(1, i.qty), 0) +
      sb.extraSkus.reduce((sum, x) => sum + Math.max(1, x.qty), 0);

    summaries.push({
      id: sb.id,
      buildSlug: sb.buildSlug,
      buildName: build.name,
      customName: sb.customName,
      authorDisplayName: sb.authorDisplayName || 'Community Builder',
      notes: sb.notes,
      shareToken: sb.shareToken,
      cloneCount: typeof sb.cloneCount === 'number' ? sb.cloneCount : 0,
      updatedAt: sb.updatedAt,
      itemCount: totalItemCount,
      appliedTierPercent: buildQuote.appliedTierPercent,
      appliedTierLabel: buildQuote.appliedTierLabel,
      netTotalDisplay: buildQuote.netTotalDisplay,
      storefrontSavingsDisplay: buildQuote.storefrontSavingsDisplay,
      buildTierDiscountDisplay: buildQuote.buildTierDiscountDisplay,
      currencyCode: currency.code,
      slotsPreview,
    });
  }

  summaries.sort((a, b) => {
    const scoreA = a.cloneCount;
    const scoreB = b.cloneCount;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
  });

  return summaries;
}
