declare module 'react' {
  interface HTMLAttributes<T> {
    toolname?: string;
    tooldescription?: string;
    toolparamdescription?: string;
  }
  interface FormHTMLAttributes<T> {
    toolname?: string;
    tooldescription?: string;
  }
}

export type ThemeKey =
  | 'orbital-command'
  | 'studio-minimalist'
  | 'esports-rig-lab'
  | 'modular-blueprint'
  | 'warm-creator'
  | 'mobile-express';

export type CurrencyCode = 'USD' | 'GBP' | 'KES';

export interface SeoMeta {
  title: string;
  description: string;
  keywords: string;
  canonicalPath: string;
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface Product {
  id: string;
  sku: string;
  slug: string;
  name: string;
  brand: string;
  category: string;
  categorySlug: string;
  subcategory: string;
  swapGroup: string;
  builds: string[];
  isDefaultBuildItem: boolean;
  priceUsd: number;
  priceGbp: number;
  priceKes: number;
  salePriceUsd?: number;
  saleBadgeText?: string;
  stockQty: number;
  relatedAddOnSkus: string[];
  keySpecs: string[];
  imageUrl?: string;
  isActive: boolean;
  seo: SeoMeta;
  geoSummary: string;
  aeoFaqs: FaqItem[];
}

export interface CategorySummary {
  slug: string;
  name: string;
  subcategories: string[];
  productCount: number;
}

export type TopologyZone = 'compute' | 'display' | 'input' | 'studio' | 'power';

export interface BuildSlot {
  id: string;
  roleLabel: string;
  topologyZone: TopologyZone;
  swapGroup: string;
  allowedSwapGroups: string[];
  defaultSku: string;
  allowMultiUnit: boolean;
  maxQty: number;
  isRequired: boolean;
  displayOrder: number;
}

export interface BuildDiscountTier {
  id: string;
  minCompletionPercent: number;
  discountPercent: number;
  label: string;
  isActive: boolean;
}

export interface CustomBuild {
  id: string;
  slug: string;
  name: string;
  personaTag: string;
  placementTier: 'primary_hero' | 'secondary';
  displayOrder: number;
  heroHeadline: string;
  heroSubcopy: string;
  highlightSpecs: string[];
  heroImageKey: string;
  isActive: boolean;
  slots: BuildSlot[];
  discountTiers: BuildDiscountTier[];
  seo: SeoMeta;
  geoSummary: string;
  aeoFaqs: FaqItem[];
}

export interface ThemeConfig {
  themeKey: ThemeKey;
  displayName: string;
  visualCharacter: string;
  heroStyle: string;
  bestFit: string;
  isDefault: boolean;
  isActive: boolean;
}

export interface BrandColorScheme {
  primaryHex: string;
  accentHex: string;
  surfaceTintHex: string;
  onPrimaryHex: string;
  onAccentHex: string;
}

export type DiscountPrecedenceRule = 'stack_both' | 'best_discount_wins';

export interface StoreProfile {
  storeName: string;
  tagline: string;
  aboutText: string;
  country: string;
  city: string;
  physicalAddress: string;
  supportEmail: string;
  supportPhone: string;
  baseCurrency: CurrencyCode;
  discountPrecedence?: DiscountPrecedenceRule;
}

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  label: string;
  exchangeRateFromUsd: number;
  regionHints: string[];
  isActive: boolean;
}

export interface SocialAccount {
  id: string;
  platform: 'tiktok' | 'instagram' | 'facebook' | 'youtube' | 'x' | 'linkedin';
  label: string;
  handleOrUrl: string;
  isConfirmed: boolean;
  displayOrder: number;
}

export interface LegalDocument {
  slug: 'return-policy' | 'privacy-policy' | 'terms';
  title: string;
  content: string;
  isFinalized: boolean;
  updatedAt: string;
}

export interface AnalyticsIntegration {
  googleSearchConsoleMeta: string;
  bingSearchConsoleMeta: string;
  ga4MeasurementId: string;
  metaPixelId: string;
  tiktokPixelId: string;
  googleAdsId: string;
}

export interface ReferralRuleConfig {
  isEnabled: boolean;
  commissionModel: 'percentage' | 'flat' | 'tiered_order_value';
  baseRatePercent: number;
  flatBonusUsd: number;
  tieredBonusNotes: string;
  eligibleScope: 'all_orders' | 'custom_builds_only' | 'first_order_only';
  attributionWindowDays: number;
  returnHoldDays: number;
  minPayoutUsd: number;
}

export interface AdminGuideArticle {
  id: string;
  slug: string;
  section: string;
  title: string;
  summary: string;
  steps: string[];
}

export interface SavedBuildItem {
  slotId: string;
  sku: string;
  qty: number;
  included: boolean;
}

export interface SavedBuild {
  id: string;
  customerId?: string;
  buildSlug: string;
  customName: string;
  items: SavedBuildItem[];
  extraSkus: Array<{ sku: string; qty: number }>;
  shareToken: string;
  isPublic?: boolean;
  authorDisplayName?: string;
  notes?: string;
  cloneCount?: number;
  updatedAt: string;
}

export interface CommunityBuildSummary {
  id: string;
  buildSlug: string;
  buildName: string;
  customName: string;
  authorDisplayName: string;
  notes?: string;
  shareToken: string;
  cloneCount: number;
  updatedAt: string;
  itemCount: number;
  appliedTierPercent: number;
  appliedTierLabel: string;
  netTotalDisplay: number;
  storefrontSavingsDisplay: number;
  buildTierDiscountDisplay: number;
  currencyCode: CurrencyCode;
  slotsPreview: Array<{
    slotId: string;
    roleLabel: string;
    sku: string;
    productName: string;
    brand: string;
    qty: number;
    imageUrl?: string;
  }>;
}

export interface OrderTrackingEvent {
  statusLabel: string;
  location: string;
  note: string;
  timestamp: string;
}

export type PaymentProviderId = 'manual_demo' | 'stripe';

export type PaymentStatus =
  | 'unpaid'
  | 'pending_payment'
  | 'paid'
  | 'failed'
  | 'cancelled'
  | 'partially_refunded'
  | 'refunded'
  | 'disputed'
  | 'manual_demo';

export interface OrderRefundRecord {
  id: string;
  amountDisplay: number;
  amountMinor: number;
  currencyCode: CurrencyCode;
  reason?: string;
  status: string;
  createdAt: string;
}

export interface Order {
  orderNumber: string;
  customerId?: string;
  customerEmail: string;
  customerName: string;
  shippingAddress: string;
  currencyCode: CurrencyCode;
  subtotalDisplay: number;
  storefrontSaleSavingsDisplay: number;
  buildTierDiscountDisplay: number;
  promoDiscountDisplay: number;
  grandTotalDisplay: number;
  status: 'Pending Payment' | 'Confirmed' | 'Processing' | 'Shipped' | 'Delivered' | 'Cancelled';
  paymentStatus?: PaymentStatus;
  paymentProvider?: PaymentProviderId;
  paymentSessionId?: string;
  paymentReference?: string;
  paymentIntentId?: string;
  amountMinorExpected?: number;
  paidAmountMinor?: number;
  paidCurrencyCode?: string;
  paymentSettledAt?: string;
  refundedAmountDisplay?: number;
  refundedAmountMinor?: number;
  refunds?: OrderRefundRecord[];
  disputeId?: string;
  disputeStatus?: string;
  disputeReason?: string;
  disputedAt?: string;
  paymentMismatchNote?: string;
  referralCodeUsed?: string;
  buildSlugs?: string[];
  itemsSummary: Array<{ sku: string; name: string; qty: number; buildName?: string; unitDisplay: number }>;
  trackingEvents: OrderTrackingEvent[];
  createdAt: string;
}

export interface ReferralLedgerEntry {
  id: string;
  referrerCustomerId: string;
  orderNumber: string;
  orderTotalUsd: number;
  commissionUsd: number;
  status: 'pending_hold' | 'approved' | 'paid' | 'voided';
  createdAt: string;
}

export interface CustomerPromotion {
  code: string;
  title: string;
  discountPercent: number;
  minSpendUsd: number;
  expiresAt: string;
}

export interface PublicCustomer {
  id: string;
  email: string;
  fullName: string;
  referralCode: string;
  createdAt: string;
}

export interface CartQuoteLineInput {
  sku: string;
  qty: number;
}

export interface CartQuoteBuildGroupInput {
  buildSlug: string;
  customName?: string;
  items: Array<{ slotId: string; sku: string; qty: number }>;
  extraItems: Array<{ sku: string; qty: number }>;
}

export interface CartQuoteRequest {
  currency: CurrencyCode;
  standaloneItems: CartQuoteLineInput[];
  buildGroups: CartQuoteBuildGroupInput[];
  promoCode?: string;
}

export interface CartQuoteBuildResult {
  buildSlug: string;
  buildName: string;
  customName?: string;
  selectedSlotCount: number;
  totalSlotCount: number;
  completionPercent: number;
  tierCompletionPercent: number;
  appliedTierPercent: number;
  appliedTierLabel: string;
  nextTierPercent?: number;
  nextTierRemainingItems?: number;
  subtotalDisplay: number;
  storefrontSavingsDisplay: number;
  buildTierDiscountDisplay: number;
  netTotalDisplay: number;
  lines: Array<{
    slotId?: string;
    roleLabel: string;
    sku: string;
    name: string;
    qty: number;
    unitDisplay: number;
    saleSavingsDisplay: number;
    lineNetDisplay: number;
    isExtra: boolean;
  }>;
}

export interface CartQuoteResponse {
  currency: CurrencyConfig;
  standaloneLines: Array<{
    sku: string;
    name: string;
    qty: number;
    unitDisplay: number;
    saleSavingsDisplay: number;
    lineNetDisplay: number;
  }>;
  buildResults: CartQuoteBuildResult[];
  subtotalDisplay: number;
  storefrontSaleSavingsDisplay: number;
  buildTierDiscountDisplay: number;
  promoDiscountDisplay: number;
  appliedPromoCode?: string;
  promoError?: string;
  discountPrecedence?: DiscountPrecedenceRule;
  grandTotalDisplay: number;
  totalSavingsDisplay: number;
}

export type StorefrontFaqTopic = 'builds' | 'shipping' | 'warranty' | 'general';

export interface StorefrontFaqItem {
  id: string;
  topic: StorefrontFaqTopic;
  topicLabel: string;
  question: string;
  answer: string;
  relatedLinkLabel?: string;
  relatedLinkPath?: string;
  displayOrder: number;
  isActive: boolean;
}

export interface StorefrontBootstrap {
  storeProfile: StoreProfile;
  themes: ThemeConfig[];
  activeTheme: ThemeConfig;
  brandColors: BrandColorScheme;
  currencies: CurrencyConfig[];
  confirmedSocials: SocialAccount[];
  analytics: AnalyticsIntegration;
  referralRules: ReferralRuleConfig;
  legalDocs: Array<Pick<LegalDocument, 'slug' | 'title' | 'isFinalized'>>;
  storefrontFaqs: StorefrontFaqItem[];
  paymentCapabilities?: {
    provider: PaymentProviderId;
    mode: 'demo_manual' | 'live_gateway';
    displayName: string;
    supportsRetry: boolean;
  };
}
