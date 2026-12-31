import type {
  AdminGuideArticle,
  AnalyticsIntegration,
  BrandColorScheme,
  CurrencyConfig,
  CustomBuild,
  CustomerPromotion,
  FulfillmentStatus,
  LegalDocument,
  Order,
  Product,
  ReferralLedgerEntry,
  ReferralRuleConfig,
  ShippingRuleConfig,
  SocialAccount,
  StorefrontFaqItem,
  StorefrontFaqTopic,
  StoreProfile,
  ThemeConfig,
} from '../../types';
import { storeConfig } from '../../config/store.config';

export interface AdminOverviewPayload {
  isDemo?: boolean;
  storeProfile: StoreProfile;
  themes: ThemeConfig[];
  brandColors: BrandColorScheme;
  currencies: CurrencyConfig[];
  socialAccounts: SocialAccount[];
  legalDocuments: LegalDocument[];
  storefrontFaqs: StorefrontFaqItem[];
  analytics: AnalyticsIntegration;
  referralRules: ReferralRuleConfig;
  referralLedger: ReferralLedgerEntry[];
  adminGuide: AdminGuideArticle[];
  products: Product[];
  builds: CustomBuild[];
  orders: Order[];
  promotions: CustomerPromotion[];
  shippingRules?: ShippingRuleConfig;
}

export type AdminTab =
  | 'overview'
  | 'setup'
  | 'colors'
  | 'store'
  | 'builds'
  | 'catalog'
  | 'media'
  | 'orders'
  | 'diagnostics'
  | 'marketing'
  | 'faqs'
  | 'legal'
  | 'guide';

export interface AdminAuthStatus {
  needsClaim: boolean;
  usesEnvPasscode: boolean;
  requiresSetupToken?: boolean;
  claimLocked?: boolean;
  demoAvailable?: boolean;
  totpRequired?: boolean;
}

export interface ColorDraft {
  primaryHex: string;
  accentHex: string;
  surfaceTintHex: string;
}

export interface NewFaqFormState {
  topic: StorefrontFaqTopic;
  question: string;
  answer: string;
  relatedLinkLabel: string;
  relatedLinkPath: string;
  displayOrder: string;
  isActive: boolean;
}

export interface NewBuildFormState {
  name: string;
  personaTag: string;
  placementTier: 'primary_hero' | 'secondary';
  heroHeadline: string;
  heroSubcopy: string;
}

export interface NewSkuFormState {
  sku: string;
  name: string;
  brand: string;
  category: string;
  subcategory: string;
  swapGroup: string;
  priceUsd: string;
  stockQty: string;
  imageUrl: string;
}

export interface ProductEditDraft {
  priceUsd: string;
  stockQty: string;
  imageUrl: string;
  isActive: boolean;
}

export interface OrderStatusDraft {
  status: Order['status'];
  fulfillmentStatus: FulfillmentStatus;
  carrierName: string;
  trackingNumber: string;
  notifyCustomer: boolean;
  note: string;
  location: string;
}

export interface NewPromoFormState {
  code: string;
  title: string;
  discountPercent: string;
  minSpendUsd: string;
  expiresAt: string;
}

export const SWAP_GROUP_OPTIONS = storeConfig.compatibilityGroups.map((g) => g.id);
export const CATEGORY_OPTIONS = storeConfig.categories.map((c) => c.name);
