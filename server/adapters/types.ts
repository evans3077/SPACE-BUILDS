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

export interface SessionRecord {
  tokenHash: string;
  sub: string;
  role: 'customer' | 'admin' | 'admin_demo';
  email: string;
  expiresAt: string;
  createdAt: string;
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
  // Saved builds & referral ledger are also unbounded, high-write collections,
  // so they live in dedicated relational tables rather than the config document.
  insertSavedBuild(record: SavedBuild): Promise<void>;
  updateSavedBuild(record: SavedBuild): Promise<void>;
  deleteSavedBuild(id: string): Promise<void>;
  insertReferralLedgerEntry(entry: ReferralLedgerEntry): Promise<void>;
  updateReferralLedgerEntry(entry: ReferralLedgerEntry): Promise<void>;
  // Server-side sessions. Opaque tokens are hashed (SHA-256) before storage so a
  // database leak never exposes usable credentials. Revocation = row deletion.
  createSession(record: SessionRecord): Promise<void>;
  findSession(tokenHash: string): Promise<SessionRecord | null>;
  deleteSession(tokenHash: string): Promise<void>;
  checkHealth?(): Promise<boolean>;
  close?(): Promise<void>;
}
