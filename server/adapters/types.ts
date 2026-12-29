import type {
  AdminGuideArticle,
  AnalyticsIntegration,
  BrandColorScheme,
  CurrencyConfig,
  CustomBuild,
  CustomerPromotion,
  LegalDocument,
  Order,
  Product,
  ReferralLedgerEntry,
  ReferralRuleConfig,
  SavedBuild,
  SocialAccount,
  StorefrontFaqItem,
  StoreProfile,
  ThemeConfig,
} from '../../src/types';

export interface CustomerRecord {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  referralCode: string;
  referredByCustomerId?: string;
  createdAt: string;
}

export interface PasswordResetRecord {
  id: string;
  customerId: string;
  email: string;
  tokenHash: string;
  expiresAt: string;
  consumedAt?: string;
  createdAt: string;
}

export interface ProcessedWebhookEvent {
  eventId: string;
  provider: string;
  eventType: string;
  orderNumber?: string;
  processedAt: string;
}

export interface SpaceBuildsDatabase {
  catalogSeedVersion?: number;
  adminCredentialHash: string | null;
  adminSetupConsumed?: boolean;
  orderSequence?: number;
  storeProfile: StoreProfile;
  themes: ThemeConfig[];
  brandColors: BrandColorScheme;
  currencies: CurrencyConfig[];
  socialAccounts: SocialAccount[];
  legalDocuments: LegalDocument[];
  analytics: AnalyticsIntegration;
  referralRules: ReferralRuleConfig;
  adminGuide: AdminGuideArticle[];
  storefrontFaqs: StorefrontFaqItem[];
  products: Product[];
  builds: CustomBuild[];
  promotions: CustomerPromotion[];
  customers: CustomerRecord[];
  savedBuilds: SavedBuild[];
  orders: Order[];
  referralLedger: ReferralLedgerEntry[];
  passwordResetTokens?: PasswordResetRecord[];
  processedWebhookEvents?: ProcessedWebhookEvent[];
}

export interface StoreRepository {
  readonly adapterName: 'postgres' | 'local-json' | 'memory';
  readonly isPersistent: boolean;
  init(): Promise<void>;
  getSnapshot(): SpaceBuildsDatabase;
  saveSnapshot(db: SpaceBuildsDatabase): Promise<void>;
  mutate<T>(fn: (db: SpaceBuildsDatabase) => T | Promise<T>): Promise<T>;
  nextOrderNumber(): Promise<string>;
  // Granular, table-backed entity writes. Reads continue to flow through
  // getSnapshot()/getDb(), so these methods exist purely to move high-write,
  // unbounded data (orders, customers, reset tokens, webhook idempotency)
  // out of the single config document and into dedicated relational tables.
  insertOrder(order: Order): Promise<void>;
  updateOrder(order: Order): Promise<void>;
  insertCustomer(record: CustomerRecord): Promise<void>;
  updateCustomer(record: CustomerRecord): Promise<void>;
  issuePasswordResetToken(record: PasswordResetRecord): Promise<void>;
  consumePasswordResetToken(id: string, consumedAt: string): Promise<boolean>;
  recordWebhookEvent(event: ProcessedWebhookEvent): Promise<boolean>;
  close?(): Promise<void>;
}
