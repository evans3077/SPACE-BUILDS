import type {
  BrandColorScheme,
  CategorySummary,
  CustomBuild,
  Product,
  StorefrontBootstrap,
  StorefrontFaqItem,
  StoreProfile,
  StoreVerticalPresetId,
  ThemeConfig,
  ThemeKey,
} from '../types';
import { getThemePreset } from '../theme';

export const VERTICAL_PREVIEW_STORAGE_KEY = 'sb_preview_vertical_v1';

export interface PublicVerticalPreview {
  id: StoreVerticalPresetId;
  label: string;
  description: string;
  defaultStoreName: string;
  defaultTagline: string;
  defaultAboutText: string;
  defaultThemeKey: ThemeKey;
  primaryHex: string;
  accentHex: string;
  surfaceTintHex: string;
  orderNumberPrefix: string;
  terminology: StoreProfile['terminology'];
  categories: Array<{ slug: string; name: string }>;
  sampleProducts: Product[];
  sampleBuilds: CustomBuild[];
  faqs: StorefrontFaqItem[];
}

export interface PreviewHomePayload {
  primaryHeroBuilds: CustomBuild[];
  secondaryBuilds: CustomBuild[];
  categories: CategorySummary[];
  featuredDeals: Product[];
  featuredProducts: Product[];
  heroProductsBySku: Record<string, Product>;
  monthlyOrdersByBuild?: Record<string, number>;
}

export function loadPreviewVerticalId(storage: Pick<Storage, 'getItem'>): StoreVerticalPresetId | null {
  try {
    const raw = storage.getItem(VERTICAL_PREVIEW_STORAGE_KEY);
    if (!raw || typeof raw !== 'string') return null;
    return raw.trim() as StoreVerticalPresetId;
  } catch {
    return null;
  }
}

export function savePreviewVerticalId(
  storage: Pick<Storage, 'setItem' | 'removeItem'>,
  id: StoreVerticalPresetId | null
): void {
  try {
    if (!id) {
      storage.removeItem(VERTICAL_PREVIEW_STORAGE_KEY);
      return;
    }
    storage.setItem(VERTICAL_PREVIEW_STORAGE_KEY, id);
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Builds a completely non-destructive storefront preview overlay for a selected vertical preset.
 * Leaves the live backend database and merchant settings untouched.
 */
export function buildVerticalPreviewOverlay(
  baseBootstrap: StorefrontBootstrap,
  baseHome: PreviewHomePayload,
  preset: PublicVerticalPreview
): { bootstrap: StorefrontBootstrap; homeData: PreviewHomePayload } {
  const themePreset = getThemePreset(preset.defaultThemeKey);
  const activeTheme: ThemeConfig = {
    ...baseBootstrap.activeTheme,
    themeKey: preset.defaultThemeKey,
    displayName: themePreset.displayName,
    visualCharacter: themePreset.surfaceGrammar,
    isActive: true,
  };

  const brandColors: BrandColorScheme = {
    ...baseBootstrap.brandColors,
    primaryHex: preset.primaryHex,
    accentHex: preset.accentHex,
    surfaceTintHex: preset.surfaceTintHex,
  };

  const storeProfile: StoreProfile = {
    ...baseBootstrap.storeProfile,
    storeName: preset.defaultStoreName,
    tagline: preset.defaultTagline,
    aboutText: preset.defaultAboutText,
    orderNumberPrefix: preset.orderNumberPrefix,
    verticalId: preset.id,
    terminology: preset.terminology,
    categories: preset.categories,
  };

  const bootstrap: StorefrontBootstrap = {
    ...baseBootstrap,
    storeProfile,
    activeTheme,
    brandColors,
    storefrontFaqs: preset.faqs.length > 0 ? preset.faqs : baseBootstrap.storefrontFaqs,
  };

  // If the preset carries no sample catalog (e.g. blank custom or default hardware), keep live home cards.
  if (preset.sampleBuilds.length === 0 && preset.sampleProducts.length === 0) {
    return { bootstrap, homeData: baseHome };
  }

  const productBySku: Record<string, Product> = {};
  for (const prod of preset.sampleProducts) {
    productBySku[prod.sku] = prod;
  }

  const primaryHeroBuilds = preset.sampleBuilds.filter((b) => b.placementTier === 'primary_hero');
  const secondaryBuilds = preset.sampleBuilds.filter((b) => b.placementTier !== 'primary_hero');

  const categories: CategorySummary[] = preset.categories.map((cat) => {
    const matching = preset.sampleProducts.filter(
      (p) => p.category.toLowerCase() === cat.name.toLowerCase()
    );
    const subcategories = Array.from(
      new Set(matching.map((p) => p.subcategory).filter(Boolean))
    );
    return {
      slug: cat.slug,
      name: cat.name,
      productCount: matching.length,
      subcategories,
    };
  });

  const featuredDeals = preset.sampleProducts.filter(
    (p) => typeof p.salePriceUsd === 'number' && p.salePriceUsd < p.priceUsd
  );

  const homeData: PreviewHomePayload = {
    primaryHeroBuilds: primaryHeroBuilds.length > 0 ? primaryHeroBuilds : preset.sampleBuilds.slice(0, 1),
    secondaryBuilds: primaryHeroBuilds.length > 0 ? secondaryBuilds : preset.sampleBuilds.slice(1),
    categories,
    featuredDeals,
    featuredProducts: preset.sampleProducts,
    heroProductsBySku: productBySku,
    monthlyOrdersByBuild: {},
  };

  return { bootstrap, homeData };
}
