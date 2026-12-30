import type {
  AdminGuideArticle,
  AnalyticsIntegration,
  BrandColorScheme,
  CurrencyConfig,
  CustomBuild,
  CustomerPromotion,
  InventoryAdjustmentReason,
  InventoryAdjustmentRecord,
  InventoryItemRecord,
  LegalDocument,
  MediaAssetBinaryRecord,
  MediaAssetRecord,
  Order,
  Product,
  ReferralLedgerEntry,
  ReferralRuleConfig,
  SavedBuild,
  ShippingRuleConfig,
  SocialAccount,
  StockReservationRecord,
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
  isDeleted?: boolean;
  anonymizedAt?: string;
  createdAt: string;
}

export interface AdminTotpConfig {
  enabled: boolean;
  secretEncrypted: string;
  pendingSecretEncrypted?: string;
  pendingRecoveryCodeHashes?: string[];
  recoveryCodeHashes: string[];
  enabledAt?: string;
  updatedAt: string;
}

export interface AdminAuditLogEntry {
  id: string;
  actorSub: string;
  actorRole: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId?: string;
  before?: unknown;
  after?: unknown;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  createdAt: string;
}

export interface AdminAuditLogQuery extends PageQuery {
  action?: string;
  targetType?: string;
  targetId?: string;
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

export type WebhookEventStatus = 'received' | 'processed' | 'failed' | 'ignored';

export interface ProcessedWebhookEvent {
  eventId: string;
  provider: string;
  eventType: string;
  orderNumber?: string;
  status?: WebhookEventStatus;
  attempts?: number;
  errorMessage?: string;
  processedAt: string;
  updatedAt?: string;
}

export interface WebhookEventClaimResult {
  claimed: boolean;
  status?: WebhookEventStatus;
  attempts?: number;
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
  adminTotp?: AdminTotpConfig;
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
  orderTrackingTokenHashes?: Record<string, string>;
  adminAuditLogs?: AdminAuditLogEntry[];
  shippingRules?: ShippingRuleConfig;
  inventoryItems?: InventoryItemRecord[];
  stockReservations?: StockReservationRecord[];
  inventoryAdjustments?: InventoryAdjustmentRecord[];
  emailVerificationTokens?: EmailVerificationRecord[];
  mediaAssets?: MediaAssetBinaryRecord[];
}

export interface EmailVerificationRecord {
  id: string;
  customerId: string;
  email: string;
  tokenHash: string;
  expiresAt: string;
  verifiedAt?: string;
  createdAt: string;
}

export interface StockLineRequest {
  sku: string;
  qty: number;
  name?: string;
}

export interface InsufficientStockItem {
  sku: string;
  name?: string;
  requestedQty: number;
  availableQty: number;
}

export class InsufficientStockError extends Error {
  public readonly items: InsufficientStockItem[];

  constructor(items: InsufficientStockItem[], message?: string) {
    const summary = items
      .map((i) => `${i.name || i.sku} (requested ${i.requestedQty}, available ${Math.max(0, i.availableQty)})`)
      .join(', ');
    super(message || `Insufficient stock for: ${summary}`);
    this.name = 'InsufficientStockError';
    this.items = items;
  }
}

export interface InventoryAdjustmentQuery extends PageQuery {
  sku?: string;
  reason?: InventoryAdjustmentReason;
  orderNumber?: string;
}

export interface PageQuery {
  page?: number;
  pageSize?: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface OrderListQuery extends PageQuery {
  customerId?: string;
  customerEmail?: string;
  status?: string;
  fulfillmentStatus?: string;
  paymentStatus?: string;
  search?: string;
}

export interface CustomerListQuery extends PageQuery {
  search?: string;
}

export interface SavedBuildListQuery extends PageQuery {
  customerId?: string;
  isPublic?: boolean;
  buildSlug?: string;
}

export interface ReferralLedgerListQuery extends PageQuery {
  referrerCustomerId?: string;
  orderNumber?: string;
  status?: string;
}

export class ConcurrencyConflictError extends Error {
  public readonly resource: string;
  public readonly id: string;

  constructor(resource: string, id: string, message?: string) {
    super(
      message ||
        `Concurrent modification conflict on ${resource} "${id}". Refresh and try again.`
    );
    this.name = 'ConcurrencyConflictError';
    this.resource = resource;
    this.id = id;
  }
}

export interface StoreTransaction {
  nextOrderNumber(): Promise<string>;
  findOrderByNumber(orderNumber: string): Promise<Order | null>;
  findOrderByPaymentSession(sessionId: string): Promise<Order | null>;
  insertOrder(order: Order): Promise<void>;
  updateOrder(order: Order, expectedVersion?: number): Promise<void>;
  setOrderTrackingTokenHash(orderNumber: string, tokenHash: string | null): Promise<void>;
  findCustomerById(id: string): Promise<CustomerRecord | null>;
  findCustomerByEmail(email: string): Promise<CustomerRecord | null>;
  findCustomerByReferralCode(code: string): Promise<CustomerRecord | null>;
  insertCustomer(record: CustomerRecord): Promise<void>;
  updateCustomer(record: CustomerRecord, expectedVersion?: number): Promise<void>;
  anonymizeOrdersForCustomer(
    customerId: string,
    customerEmail: string,
    anonymizedEmail: string
  ): Promise<number>;
  deleteSavedBuildsForCustomer(customerId: string): Promise<number>;
  consumePasswordResetToken(id: string, consumedAt: string): Promise<boolean>;
  revokeSessionsForSubject(sub: string, role?: SessionRecord['role']): Promise<number>;
  recordWebhookEvent(event: ProcessedWebhookEvent): Promise<boolean>;
  claimWebhookEvent(event: ProcessedWebhookEvent): Promise<WebhookEventClaimResult>;
  completeWebhookEvent(
    eventId: string,
    status: Exclude<WebhookEventStatus, 'received'>,
    details?: { orderNumber?: string; errorMessage?: string }
  ): Promise<void>;
  insertReferralLedgerEntry(entry: ReferralLedgerEntry): Promise<void>;
  updateReferralLedgerEntry(entry: ReferralLedgerEntry, expectedVersion?: number): Promise<void>;
  voidPendingReferralsForOrder(orderNumber: string): Promise<number>;

  // Transactional Inventory Reservations & Adjustments (Phase 5)
  releaseExpiredStockReservations(nowIso?: string, targetSkus?: string[]): Promise<number>;
  reserveStockForOrder(params: {
    orderNumber: string;
    items: StockLineRequest[];
    expiresAt: string;
    nowIso: string;
    actor?: string;
  }): Promise<{ reservationIds: string[]; expiresAt: string }>;
  consumeStockForOrder(params: {
    orderNumber: string;
    items: StockLineRequest[];
    nowIso: string;
    actor?: string;
  }): Promise<{ deducted: boolean; oversellSkus: string[]; lowStockSkus: Array<{ sku: string; onHandQty: number; availableQty: number; lowStockThreshold: number }> }>;
  releaseStockReservationsForOrder(params: {
    orderNumber: string;
    reason: 'order_cancelled' | 'reservation_expired';
    nowIso: string;
    actor?: string;
    note?: string;
  }): Promise<number>;
  restoreStockForOrder(params: {
    orderNumber: string;
    items: StockLineRequest[];
    reason: 'refund_restored' | 'order_cancelled';
    nowIso: string;
    actor?: string;
    note?: string;
  }): Promise<number>;
  upsertInventoryItem(params: {
    sku: string;
    onHandQty: number;
    lowStockThreshold?: number;
    reason: InventoryAdjustmentReason;
    actor?: string;
    note?: string;
    nowIso: string;
  }): Promise<InventoryItemRecord>;
}

export function normalizePageQuery(query?: PageQuery, defaultSize = 50, maxSize = 200): {
  page: number;
  pageSize: number;
  offset: number;
} {
  const rawPage = Number(query?.page);
  const rawSize = Number(query?.pageSize);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const pageSize =
    Number.isFinite(rawSize) && rawSize >= 1
      ? Math.min(maxSize, Math.floor(rawSize))
      : defaultSize;
  return { page, pageSize, offset: (page - 1) * pageSize };
}

export function buildPaginatedResult<T>(
  items: T[],
  total: number,
  page: number,
  pageSize: number
): PaginatedResult<T> {
  const safeTotal = Math.max(0, total);
  return {
    items,
    total: safeTotal,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(safeTotal / pageSize)),
  };
}

export interface StoreRepository {
  readonly adapterName: 'postgres' | 'local-json' | 'memory';
  readonly isPersistent: boolean;
  init(): Promise<void>;
  // Returns store configuration snapshot. For PostgreSQL, unbounded collections
  // (orders, customers, savedBuilds, referralLedger, operational records) are
  // intentionally NOT cached in memory — use the targeted query methods below.
  getSnapshot(): SpaceBuildsDatabase;
  saveSnapshot(db: SpaceBuildsDatabase): Promise<void>;
  mutate<T>(fn: (db: SpaceBuildsDatabase) => T | Promise<T>): Promise<T>;
  // Explicit atomic transaction boundary for multi-step related writes.
  withTransaction<T>(fn: (tx: StoreTransaction) => Promise<T>): Promise<T>;

  nextOrderNumber(): Promise<string>;

  // Targeted Order queries & writes
  findOrderByNumber(orderNumber: string): Promise<Order | null>;
  findOrderByPaymentSession(sessionId: string): Promise<Order | null>;
  listOrders(query?: OrderListQuery): Promise<PaginatedResult<Order>>;
  listOrdersSince(sinceIso: string): Promise<Order[]>;
  getCustomerOrderInsights(
    customerId: string,
    customerEmail: string
  ): Promise<{ totalOrders: number; totalBundleSavings: number }>;
  insertOrder(order: Order): Promise<void>;
  updateOrder(order: Order, expectedVersion?: number): Promise<void>;
  setOrderTrackingTokenHash(orderNumber: string, tokenHash: string | null): Promise<void>;
  getOrderTrackingTokenHash(orderNumber: string): Promise<string | null>;

  // Targeted Customer queries & writes
  findCustomerById(id: string): Promise<CustomerRecord | null>;
  findCustomerByEmail(email: string): Promise<CustomerRecord | null>;
  findCustomerByReferralCode(code: string): Promise<CustomerRecord | null>;
  listCustomers(query?: CustomerListQuery): Promise<PaginatedResult<CustomerRecord>>;
  insertCustomer(record: CustomerRecord): Promise<void>;
  updateCustomer(record: CustomerRecord, expectedVersion?: number): Promise<void>;

  // Targeted Password Reset Token queries & writes
  issuePasswordResetToken(record: PasswordResetRecord): Promise<void>;
  listActivePasswordResetTokens(
    customerId: string,
    email: string
  ): Promise<PasswordResetRecord[]>;
  consumePasswordResetToken(id: string, consumedAt: string): Promise<boolean>;

  // Webhook idempotency & recoverable lifecycle
  recordWebhookEvent(event: ProcessedWebhookEvent): Promise<boolean>;
  claimWebhookEvent(event: ProcessedWebhookEvent): Promise<WebhookEventClaimResult>;
  completeWebhookEvent(
    eventId: string,
    status: Exclude<WebhookEventStatus, 'received'>,
    details?: { orderNumber?: string; errorMessage?: string }
  ): Promise<void>;
  listWebhookEvents(query?: PageQuery): Promise<PaginatedResult<ProcessedWebhookEvent>>;

  // Targeted Saved Build queries & writes
  findSavedBuildById(id: string): Promise<SavedBuild | null>;
  findSavedBuildByShareToken(token: string): Promise<SavedBuild | null>;
  findPublicSavedBuildByIdOrToken(idOrToken: string): Promise<SavedBuild | null>;
  listSavedBuilds(query?: SavedBuildListQuery): Promise<PaginatedResult<SavedBuild>>;
  insertSavedBuild(record: SavedBuild): Promise<void>;
  updateSavedBuild(record: SavedBuild, expectedVersion?: number): Promise<void>;
  deleteSavedBuild(id: string): Promise<void>;

  // Targeted Referral Ledger queries & writes
  findReferralLedgerEntryById(id: string): Promise<ReferralLedgerEntry | null>;
  listReferralLedger(
    query?: ReferralLedgerListQuery
  ): Promise<PaginatedResult<ReferralLedgerEntry>>;
  getCustomerReferralEarningsUsd(referrerCustomerId: string): Promise<number>;
  insertReferralLedgerEntry(entry: ReferralLedgerEntry): Promise<void>;
  updateReferralLedgerEntry(entry: ReferralLedgerEntry, expectedVersion?: number): Promise<void>;
  voidPendingReferralsForOrder(orderNumber: string): Promise<number>;

  // Immutable admin audit logs (append + paginated read only)
  appendAdminAuditLog(entry: AdminAuditLogEntry): Promise<void>;
  listAdminAuditLogs(query?: AdminAuditLogQuery): Promise<PaginatedResult<AdminAuditLogEntry>>;

  // Inventory queries & lifecycle (Phase 5)
  ensureInventoryItems(items: Array<{ sku: string; onHandQty: number; lowStockThreshold?: number }>): Promise<void>;
  listInventoryItems(): Promise<InventoryItemRecord[]>;
  getInventoryItem(sku: string): Promise<InventoryItemRecord | null>;
  listStockReservationsForOrder(orderNumber: string): Promise<StockReservationRecord[]>;
  listInventoryAdjustments(query?: InventoryAdjustmentQuery): Promise<PaginatedResult<InventoryAdjustmentRecord>>;
  releaseExpiredStockReservations(nowIso?: string): Promise<number>;
  setProductStockFromAdmin(params: {
    sku: string;
    onHandQty: number;
    lowStockThreshold?: number;
    actor?: string;
    note?: string;
  }): Promise<InventoryItemRecord>;

  // Server-side sessions (hashed opaque tokens)
  createSession(record: SessionRecord): Promise<void>;
  findSession(tokenHash: string): Promise<SessionRecord | null>;
  deleteSession(tokenHash: string): Promise<void>;
  revokeSessionsForSubject(sub: string, role?: SessionRecord['role']): Promise<number>;

  // Media library storage adapter (Phase 6)
  saveMediaAsset(record: MediaAssetBinaryRecord): Promise<MediaAssetRecord>;
  listMediaAssets(): Promise<MediaAssetRecord[]>;
  getMediaAssetById(id: string): Promise<MediaAssetBinaryRecord | null>;
  updateMediaAssetMeta(id: string, patch: { altText?: string }): Promise<MediaAssetRecord | null>;
  deleteMediaAsset(id: string): Promise<boolean>;

  checkHealth?(): Promise<boolean>;
  close?(): Promise<void>;
}
