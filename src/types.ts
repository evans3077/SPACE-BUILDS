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

export type StoreVerticalPresetId =
  | 'computer-hardware'
  | 'photography'
  | 'gaming'
  | 'studio-gear'
  | 'electronics'
  | 'custom';

export type TypographyPreset =
  | 'space-inter'
  | 'editorial-serif'
  | 'geometric-sans'
  | 'mono-tech';

export type ColorModePreference = 'auto' | 'light' | 'dark';

export interface ProductImageItem {
  mediaId?: string;
  url: string;
  thumbUrl?: string;
  alt: string;
  sortOrder: number;
  isPrimary?: boolean;
}

export interface MediaAssetRecord {
  id: string;
  url: string;
  thumbUrl?: string;
  originalName: string;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
  altText: string;
  createdAt: string;
}

export interface MediaAssetBinaryRecord extends MediaAssetRecord {
  dataBase64: string;
  thumbBase64?: string;
}

export interface CompatibilityGroupRecord {
  id: string;
  label: string;
  zone: TopologyZone;
  description?: string;
}

export interface StoreCategoryRecord {
  slug: string;
  name: string;
}

export interface StoreTerminology {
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
  reservedQty?: number;
  availableQty?: number;
  lowStockThreshold?: number;
  relatedAddOnSkus: string[];
  keySpecs: string[];
  compatibilityTags?: string[];
  imageUrl?: string;
  images?: ProductImageItem[];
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

export type ConfiguratorRuleType =
  | 'require_slot_if_selected'
  | 'exclude_slot_if_selected'
  | 'exclude_sku_pair'
  | 'require_tag_match'
  | 'max_total_qty_in_group';

export interface ConfiguratorRule {
  id: string;
  type: ConfiguratorRuleType;
  label: string;
  sourceSlotId?: string;
  targetSlotId?: string;
  skuA?: string;
  skuB?: string;
  tagPrefix?: string;
  slotIds?: string[];
  maxTotalQty?: number;
  message?: string;
}

export interface BuildSlot {
  id: string;
  roleLabel: string;
  topologyZone: TopologyZone;
  swapGroup: string;
  allowedSwapGroups: string[];
  defaultSku: string;
  allowMultiUnit: boolean;
  minQty?: number;
  maxQty: number;
  isRequired: boolean;
  mutuallyExclusiveSlotIds?: string[];
  mutuallyExclusiveSkus?: string[];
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
  compatibilityRules?: ConfiguratorRule[];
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
  orderNumberPrefix?: string;
  logoUrl?: string;
  faviconUrl?: string;
  typographyPreset?: TypographyPreset;
  colorMode?: ColorModePreference;
  timezone?: string;
  verticalId?: StoreVerticalPresetId;
  setupWizardCompleted?: boolean;
  demoDataActive?: boolean;
  returnsWindowDays?: number;
  seoDefaultDescription?: string;
  sampleOrderNumber?: string;
  terminology?: StoreTerminology;
  compatibilityGroups?: CompatibilityGroupRecord[];
  categories?: StoreCategoryRecord[];
}

export interface SetupChecklistItem {
  id: string;
  label: string;
  status: 'ready' | 'warning' | 'action_required';
  detail: string;
  actionTab?: string;
}

export interface SetupStatusPayload {
  appMode: string;
  setupWizardCompleted: boolean;
  demoDataActive: boolean;
  verticalId: StoreVerticalPresetId;
  orderNumberPrefix: string;
  productCount: number;
  buildCount: number;
  orderCount: number;
  stripeConfigured: boolean;
  stripeWebhookConfigured: boolean;
  emailProvider: string;
  adminTotpEnabled: boolean;
  checklist: SetupChecklistItem[];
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

export type FulfillmentStatus =
  | 'Pending Payment'
  | 'Payment Confirmed'
  | 'Processing'
  | 'Ready for Dispatch'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled'
  | 'Payment Failed'
  | 'Partially Refunded'
  | 'Refunded'
  | 'Returned'
  | 'Disputed';

export type OrderLegacyStatus =
  | 'Pending Payment'
  | 'Confirmed'
  | 'Payment Confirmed'
  | 'Processing'
  | 'Ready for Dispatch'
  | 'Shipped'
  | 'Delivered'
  | 'Cancelled'
  | 'Payment Failed'
  | 'Partially Refunded'
  | 'Refunded'
  | 'Returned'
  | 'Disputed';

export interface OrderInternalNote {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface Order {
  orderNumber: string;
  customerId?: string;
  customerEmail: string;
  customerName: string;
  shippingAddress: string;
  shippingCountry?: string;
  shippingRegion?: string;
  shippingZoneId?: string;
  shippingZoneName?: string;
  shippingMethodId?: string;
  shippingMethodName?: string;
  shippingCostDisplay?: number;
  estimatedDeliveryWindow?: string;
  isLocalPickup?: boolean;
  carrierName?: string;
  trackingNumber?: string;
  dispatchedAt?: string;
  deliveredAt?: string;
  currencyCode: CurrencyCode;
  subtotalDisplay: number;
  storefrontSaleSavingsDisplay: number;
  buildTierDiscountDisplay: number;
  promoDiscountDisplay: number;
  grandTotalDisplay: number;
  status: OrderLegacyStatus;
  fulfillmentStatus?: FulfillmentStatus;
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
  stockState?: 'reserved' | 'deducted' | 'released' | 'restored' | 'none';
  stockReservationIds?: string[];
  stockReservationExpiresAt?: string;
  internalNotes?: OrderInternalNote[];
  referralCodeUsed?: string;
  buildSlugs?: string[];
  itemsSummary: Array<{ sku: string; name: string; qty: number; buildName?: string; unitDisplay: number }>;
  trackingEvents: OrderTrackingEvent[];
  createdAt: string;
}

export type InventoryAdjustmentReason =
  | 'checkout_reserved'
  | 'payment_confirmed'
  | 'reservation_expired'
  | 'order_cancelled'
  | 'refund_restored'
  | 'admin_adjustment'
  | 'initial_seed';

export interface InventoryItemRecord {
  sku: string;
  onHandQty: number;
  reservedQty: number;
  lowStockThreshold: number;
  updatedAt: string;
}

export interface StockReservationRecord {
  id: string;
  orderNumber: string;
  sku: string;
  qty: number;
  status: 'active' | 'consumed' | 'released' | 'expired';
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryAdjustmentRecord {
  id: string;
  sku: string;
  deltaQty: number;
  reservedDelta: number;
  previousOnHand: number;
  newOnHand: number;
  reason: InventoryAdjustmentReason;
  orderNumber?: string;
  actor?: string;
  note?: string;
  createdAt: string;
}

export interface ShippingProductRule {
  sku: string;
  extraFeeUsd?: number;
  freeShippingEligible?: boolean;
  pickupOnly?: boolean;
  note?: string;
}

export interface ShippingZoneRule {
  id: string;
  name: string;
  countries: string[];
  regions?: string[];
  flatRateUsd: number;
  freeShippingThresholdUsd?: number;
  estimatedDeliveryWindow: string;
  isLocalPickup?: boolean;
  pickupLocation?: string;
  isActive: boolean;
}

export interface ShippingRuleConfig {
  enabled: boolean;
  restrictedCountries: string[];
  defaultZoneId: string;
  reservationTtlMinutes: number;
  zones: ShippingZoneRule[];
  productRules: ShippingProductRule[];
}

export interface ShippingMethodQuote {
  zoneId: string;
  zoneName: string;
  methodId: string;
  label: string;
  costDisplay: number;
  costUsd: number;
  isFree: boolean;
  isLocalPickup: boolean;
  freeShippingThresholdDisplay?: number;
  amountToFreeShippingDisplay?: number;
  estimatedDeliveryWindow: string;
  pickupLocation?: string;
}

export interface ShippingQuoteResult {
  allowed: boolean;
  restrictionReason?: string;
  countryCode: string;
  region?: string;
  methods: ShippingMethodQuote[];
  selectedMethod?: ShippingMethodQuote;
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
  shippingCountry?: string;
  shippingRegion?: string;
  shippingMethodId?: string;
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
  shippingCostDisplay?: number;
  shippingQuote?: ShippingQuoteResult;
  hardwareTotalDisplay?: number;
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
  verticalId?: StoreVerticalPresetId;
  terminology?: StoreTerminology;
  compatibilityGroups?: CompatibilityGroupRecord[];
  categories?: StoreCategoryRecord[];
  orderNumberPrefix?: string;
}
