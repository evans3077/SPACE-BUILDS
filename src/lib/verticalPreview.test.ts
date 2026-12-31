import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVerticalPreviewOverlay,
  loadPreviewVerticalId,
  savePreviewVerticalId,
  type PublicVerticalPreview,
} from './verticalPreview';
import type { StorefrontBootstrap } from '../types';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(k: string) {
      return map.has(k) ? map.get(k)! : null;
    },
    key(i: number) {
      return Array.from(map.keys())[i] ?? null;
    },
    removeItem(k: string) {
      map.delete(k);
    },
    setItem(k: string, v: string) {
      map.set(k, v);
    },
  };
}

test('buildVerticalPreviewOverlay overrides branding, theme, and sample builds without mutating base state', () => {
  const baseBootstrap = {
    storeProfile: {
      storeName: 'Space Builds',
      tagline: 'PC Hardware',
      aboutText: 'About PC',
      orderNumberPrefix: 'SB',
      verticalId: 'computer-hardware',
      terminology: {
        bundleSingular: 'Setup',
        bundlePlural: 'Setups',
        bundleActionLabel: 'Customize',
        secondaryBundleActionLabel: 'Explore',
        itemPlural: 'Hardware',
        catalogTitle: 'Catalog',
        allItemsLabel: 'All Hardware',
        searchPlaceholder: 'Search...',
        slotSingular: 'Slot',
        slotPlural: 'Slots',
        bagLabel: 'Bag',
        bagTitle: 'Bag',
        communityTitle: 'Community',
        communityNavLabel: 'Community',
      },
      categories: [{ slug: 'displays', name: 'Displays' }],
    },
    activeTheme: {
      themeKey: 'orbital-command',
      displayName: 'Orbital Command',
      visualCharacter: 'Dark deck',
      heroStyle: 'Split hero',
      bestFit: 'Tech',
      isDefault: true,
      isActive: true,
    },
    brandColors: { primaryHex: '#0369A1', accentHex: '#0EA5E9', surfaceTintHex: '#F0F9FF', onPrimaryHex: '#FFFFFF', onAccentHex: '#0F172A' },
    currencies: [],
    socialAccounts: [],
    legalDocs: [],
    storefrontFaqs: [],
  } as unknown as StorefrontBootstrap;

  const baseHome = {
    primaryHeroBuilds: [],
    secondaryBuilds: [],
    categories: [{ slug: 'displays', name: 'Displays', productCount: 5, subcategories: [] }],
    featuredDeals: [],
    featuredProducts: [],
    heroProductsBySku: {},
  };

  const photoPreset: PublicVerticalPreview = {
    id: 'photography',
    label: 'Photography',
    description: 'Cameras & Optics',
    defaultStoreName: 'Aperture Studio',
    defaultTagline: 'Mount-matched camera kits',
    defaultAboutText: 'Optics storefront',
    defaultThemeKey: 'studio-minimalist',
    primaryHex: '#1F2937',
    accentHex: '#D97706',
    surfaceTintHex: '#FFFBEB',
    orderNumberPrefix: 'AP',
    terminology: {
      bundleSingular: 'Kit',
      bundlePlural: 'Kits',
      bundleActionLabel: 'Configure Kit',
      secondaryBundleActionLabel: 'Explore Kit',
      itemPlural: 'Gear',
      catalogTitle: 'Camera Catalog',
      allItemsLabel: 'All Gear',
      searchPlaceholder: 'Search cameras...',
      slotSingular: 'Item',
      slotPlural: 'Items',
      bagLabel: 'Bag',
      bagTitle: 'Your Bag',
      communityTitle: 'Creator Kits',
      communityNavLabel: 'Gallery',
    },
    categories: [{ slug: 'cameras', name: 'Cameras' }],
    sampleProducts: [
      {
        sku: 'CAM-1',
        slug: 'cam-1',
        name: 'Mirrorless Body',
        brand: 'Aperture',
        category: 'Cameras',
        subcategory: 'Bodies',
        swapGroup: 'camera_body',
        priceUsd: 1999,
        stockQty: 5,
        isActive: true,
      } as PublicVerticalPreview['sampleProducts'][number],
    ],
    sampleBuilds: [
      {
        id: 'b-1',
        slug: 'wedding-kit',
        name: 'Wedding Kit',
        placementTier: 'primary_hero',
      } as PublicVerticalPreview['sampleBuilds'][number],
    ],
    faqs: [],
  };

  const overlaid = buildVerticalPreviewOverlay(baseBootstrap, baseHome, photoPreset);
  assert.equal(overlaid.bootstrap.storeProfile.storeName, 'Aperture Studio');
  assert.equal(overlaid.bootstrap.activeTheme.themeKey, 'studio-minimalist');
  assert.equal(overlaid.homeData.primaryHeroBuilds[0].slug, 'wedding-kit');
  assert.equal(overlaid.homeData.categories[0].productCount, 1);
  // Base object remains untouched
  assert.equal(baseBootstrap.storeProfile.storeName, 'Space Builds');
  assert.equal(baseBootstrap.activeTheme.themeKey, 'orbital-command');
});

test('savePreviewVerticalId and loadPreviewVerticalId round-trip cleanly', () => {
  const storage = createMemoryStorage();
  assert.equal(loadPreviewVerticalId(storage), null);
  savePreviewVerticalId(storage, 'photography');
  assert.equal(loadPreviewVerticalId(storage), 'photography');
  savePreviewVerticalId(storage, null);
  assert.equal(loadPreviewVerticalId(storage), null);
});
