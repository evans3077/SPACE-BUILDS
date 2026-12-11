import type { CurrencyCode, ThemeKey, TopologyZone } from '../types';
import { spaceHardwareConfig } from './verticals/spaceHardware';
import { cameraRigsConfig } from './verticals/cameraRigs';
import { solarKitsConfig } from './verticals/solarKits';

export type StoreVerticalId = 'space-hardware' | 'camera-rigs' | 'solar-kits';

export interface StoreCompatibilityGroup {
  id: string;
  label: string;
  zone: TopologyZone;
}

export interface StoreConfiguratorZoneConfig {
  id: TopologyZone;
  label: string;
  keywords: string[];
}

export interface StoreConfig {
  verticalId: StoreVerticalId;
  identity: {
    storeName: string;
    tagline: string;
    aboutText: string;
    supportEmail: string;
    supportPhone: string;
    physicalAddress: string;
    city: string;
    country: string;
    logoUrl: string;
  };
  terminology: {
    bundleSingular: string;
    bundlePlural: string;
    bundleActionLabel: string;
    secondaryBundleActionLabel: string;
    itemPlural: string;
    catalogTitle: string;
    allItemsLabel: string;
    searchPlaceholder: string;
    slotSingular: string;
    slotPlural: string;
    bagLabel: string;
    bagTitle: string;
    communityTitle: string;
    communityNavLabel: string;
  };
  categories: Array<{
    slug: string;
    name: string;
  }>;
  compatibilityGroups: StoreCompatibilityGroup[];
  configuratorZones: StoreConfiguratorZoneConfig[];
  trust: {
    enabled: boolean;
    shipWindow: string;
    shortShipLabel: string;
    warrantyLabel: string;
    shortWarrantyLabel: string;
    returnSummary: string;
    shortReturnLabel: string;
    promoSampleCode: string;
    faqEyebrow: string;
    faqDescription: string;
    nextSteps: string[];
  };
  seo: {
    defaultTitleSuffix: string;
    defaultDescription: string;
    defaultOgImagePath: string;
    sampleOrderNumber: string;
    sameAsUrls: string[];
  };
  navigation: {
    links: Array<{
      label: string;
      path: string;
    }>;
  };
  features: {
    enableCommunityGallery: boolean;
    enableReferrals: boolean;
    enableProductComparison: boolean;
    enableMultiCurrency: boolean;
    enableFaqSection: boolean;
    enableTrackOrder: boolean;
    enableAdminDemo: boolean;
  };
  defaultCurrency: CurrencyCode;
  defaultThemeKey: ThemeKey;
}

export const STORE_VERTICALS: Record<StoreVerticalId, StoreConfig> = {
  'space-hardware': spaceHardwareConfig,
  'camera-rigs': cameraRigsConfig,
  'solar-kits': solarKitsConfig,
};

export function getVerticalConfig(verticalId?: string): StoreConfig {
  if (verticalId === 'camera-rigs') return cameraRigsConfig;
  if (verticalId === 'solar-kits') return solarKitsConfig;
  return spaceHardwareConfig;
}

/**
 * Active white-label storefront configuration.
 * Buyers can swap the active vertical here or override individual fields
 * without touching component code.
 */
export const storeConfig: StoreConfig = spaceHardwareConfig;
