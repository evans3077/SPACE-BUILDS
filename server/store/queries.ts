import type {
  CategorySummary,
  CurrencyCode,
  CurrencyConfig,
  ThemeConfig,
  ThemeKey,
} from '../../src/types';
import type { SpaceBuildsDatabase } from '../adapters/types';

export function getCategorySummaries(db: SpaceBuildsDatabase): CategorySummary[] {
  const map = new Map<string, { name: string; subcategories: Set<string>; count: number }>();
  for (const p of db.products) {
    if (!p.isActive) continue;
    const entry = map.get(p.categorySlug) || {
      name: p.category,
      subcategories: new Set<string>(),
      count: 0,
    };
    entry.subcategories.add(p.subcategory);
    entry.count += 1;
    map.set(p.categorySlug, entry);
  }
  return Array.from(map.entries()).map(([slug, val]) => ({
    slug,
    name: val.name,
    subcategories: Array.from(val.subcategories),
    productCount: val.count,
  }));
}

export function getActiveTheme(db: SpaceBuildsDatabase): ThemeConfig {
  return (
    db.themes.find((t) => t.isActive) ||
    db.themes.find((t) => t.themeKey === 'orbital-command') ||
    db.themes[0]
  );
}

export function activateThemeRecord(db: SpaceBuildsDatabase, themeKey: ThemeKey): ThemeConfig {
  const target = db.themes.find((t) => t.themeKey === themeKey);
  if (!target) {
    throw new Error(`Unknown theme: ${themeKey}`);
  }
  for (const t of db.themes) {
    t.isActive = t.themeKey === themeKey;
  }
  return target;
}

export function getCurrencyConfig(db: SpaceBuildsDatabase, code?: string): CurrencyConfig {
  const normalized = (code || db.storeProfile.baseCurrency || 'USD').toUpperCase() as CurrencyCode;
  return (
    db.currencies.find((c) => c.code === normalized && c.isActive) ||
    db.currencies.find((c) => c.code === 'USD') ||
    db.currencies[0]
  );
}
