import path from 'node:path';
import type {
  MediaAssetBinaryRecord,
  MediaAssetRecord,
  Order,
  ReferralLedgerEntry,
  SavedBuild,
  ThemeConfig,
  ThemeKey,
} from '../src/types';
import { LocalJsonStoreAdapter } from './adapters/localJsonAdapter';
import { PostgresStoreAdapter } from './adapters/postgresAdapter';
import {
  ConcurrencyConflictError,
  InsufficientStockError,
  type AdminAuditLogEntry,
  type AdminAuditLogQuery,
  type AdminTotpConfig,
  type CustomerListQuery,
  type CustomerRecord,
  type EmailVerificationRecord,
  type InventoryAdjustmentQuery,
  type OrderListQuery,
  type PaginatedResult,
  type PasswordResetRecord,
  type ProcessedWebhookEvent,
  type ReferralLedgerListQuery,
  type SavedBuildListQuery,
  type SessionRecord,
  type SpaceBuildsDatabase,
  type StockLineRequest,
  type StoreRepository,
  type StoreTransaction,
  type WebhookEventClaimResult,
  type WebhookEventStatus,
} from './adapters/types';
import { validateEnvConfig } from './env';
import {
  CURRENT_CATALOG_SEED_VERSION,
  createCleanProductionDatabase,
  createInitialSeedDatabase,
  createSeedDatabaseForMode,
  type CleanProductionSeedOptions,
} from './store/seed';
import { normalizeLoadedDatabase } from './store/normalizer';
import {
  activateThemeRecord,
  getActiveTheme,
  getCategorySummaries,
  getCurrencyConfig,
} from './store/queries';

export {
  ConcurrencyConflictError,
  InsufficientStockError,
  CURRENT_CATALOG_SEED_VERSION,
  createInitialSeedDatabase,
  createCleanProductionDatabase,
  createSeedDatabaseForMode,
  normalizeLoadedDatabase,
  getCategorySummaries,
  getActiveTheme,
  getCurrencyConfig,
};
export type {
  AdminAuditLogEntry,
  AdminAuditLogQuery,
  AdminTotpConfig,
  CleanProductionSeedOptions,
  CustomerListQuery,
  CustomerRecord,
  EmailVerificationRecord,
  InventoryAdjustmentQuery,
  OrderListQuery,
  PaginatedResult,
  PasswordResetRecord,
  ProcessedWebhookEvent,
  ReferralLedgerListQuery,
  SavedBuildListQuery,
  SessionRecord,
  SpaceBuildsDatabase,
  StockLineRequest,
  StoreRepository,
  StoreTransaction,
  WebhookEventClaimResult,
  WebhookEventStatus,
};

const BUNDLED_DATA_DIR = path.resolve(process.cwd(), 'data');
const BUNDLED_DB_PATH = path.join(BUNDLED_DATA_DIR, 'space-builds-db.json');

let activeRepository: StoreRepository | null = null;

function createRepositoryFromEnv(): StoreRepository {
  const env = validateEnvConfig();
  const createSeed = () =>
    createSeedDatabaseForMode(env.appMode, {
      includeSampleProducts: env.allowSampleProducts,
    });
  const normalizeLoaded = (raw: SpaceBuildsDatabase) =>
    normalizeLoadedDatabase(raw, { isProduction: env.isProduction });

  if (env.storageAdapter === 'postgres') {
    const runMigrationsOnInit = (process.env.RUN_MIGRATIONS_ON_INIT || '').trim().toLowerCase() !== 'false';
    return new PostgresStoreAdapter({
      connectionString: env.databaseUrl,
      runMigrationsOnInit,
      createSeed,
      normalizeLoaded,
    });
  }

  const runtimeFilePath = env.isServerless
    ? '/tmp/space-builds-db.json'
    : BUNDLED_DB_PATH;
  return new LocalJsonStoreAdapter({
    filePath: runtimeFilePath,
    mode: env.storageAdapter === 'memory' ? 'memory' : 'local-json',
    isServerless: env.isServerless,
    createSeed,
    normalizeLoaded,
  });
}

export function getRepository(): StoreRepository {
  if (!activeRepository) {
    activeRepository = createRepositoryFromEnv();
  }
  return activeRepository;
}

export async function initStoreRepository(): Promise<StoreRepository> {
  const repo = getRepository();
  await repo.init();
  return repo;
}

export function resetRepositoryForTesting(): void {
  activeRepository = null;
}

export function getDb(): SpaceBuildsDatabase {
  return getRepository().getSnapshot();
}

export function saveDb(db: SpaceBuildsDatabase): void {
  getRepository()
    .saveSnapshot(db)
    .catch((err) => {
      console.error('[SpaceBuilds:store] Failed to persist store config:', err);
    });
}

export async function mutateDb<T>(fn: (db: SpaceBuildsDatabase) => T | Promise<T>): Promise<T> {
  return getRepository().mutate(fn);
}

export function withTransaction<T>(fn: (tx: StoreTransaction) => Promise<T>): Promise<T> {
  return getRepository().withTransaction(fn);
}

export function nextOrderNumber(): Promise<string> {
  return getRepository().nextOrderNumber();
}

export function findOrderByNumber(orderNumber: string): Promise<Order | null> {
  return getRepository().findOrderByNumber(orderNumber);
}

export function findOrderByPaymentSession(sessionId: string): Promise<Order | null> {
  return getRepository().findOrderByPaymentSession(sessionId);
}

export function listOrders(query?: OrderListQuery): Promise<PaginatedResult<Order>> {
  return getRepository().listOrders(query);
}

export function listOrdersSince(sinceIso: string): Promise<Order[]> {
  return getRepository().listOrdersSince(sinceIso);
}

export function getCustomerOrderInsights(
  customerId: string,
  customerEmail: string
): Promise<{ totalOrders: number; totalBundleSavings: number }> {
  return getRepository().getCustomerOrderInsights(customerId, customerEmail);
}

export function insertOrder(order: Order): Promise<void> {
  return getRepository().insertOrder(order);
}

export function updateOrder(order: Order, expectedVersion?: number): Promise<void> {
  return getRepository().updateOrder(order, expectedVersion);
}

export function setOrderTrackingTokenHash(
  orderNumber: string,
  tokenHash: string | null
): Promise<void> {
  return getRepository().setOrderTrackingTokenHash(orderNumber, tokenHash);
}

export function getOrderTrackingTokenHash(orderNumber: string): Promise<string | null> {
  return getRepository().getOrderTrackingTokenHash(orderNumber);
}

export function findCustomerById(id: string): Promise<CustomerRecord | null> {
  return getRepository().findCustomerById(id);
}

export function findCustomerByEmail(email: string): Promise<CustomerRecord | null> {
  return getRepository().findCustomerByEmail(email);
}

export function findCustomerByReferralCode(code: string): Promise<CustomerRecord | null> {
  return getRepository().findCustomerByReferralCode(code);
}

export function listCustomers(query?: CustomerListQuery): Promise<PaginatedResult<CustomerRecord>> {
  return getRepository().listCustomers(query);
}

export function insertCustomer(record: CustomerRecord): Promise<void> {
  return getRepository().insertCustomer(record);
}

export function updateCustomer(record: CustomerRecord, expectedVersion?: number): Promise<void> {
  return getRepository().updateCustomer(record, expectedVersion);
}

export function issuePasswordResetToken(record: PasswordResetRecord): Promise<void> {
  return getRepository().issuePasswordResetToken(record);
}

export function listActivePasswordResetTokens(
  customerId: string,
  email: string
): Promise<PasswordResetRecord[]> {
  return getRepository().listActivePasswordResetTokens(customerId, email);
}

export function consumePasswordResetToken(id: string, consumedAt: string): Promise<boolean> {
  return getRepository().consumePasswordResetToken(id, consumedAt);
}

export function recordWebhookEvent(event: ProcessedWebhookEvent): Promise<boolean> {
  return getRepository().recordWebhookEvent(event);
}

export function claimWebhookEvent(
  event: ProcessedWebhookEvent
): Promise<import('./adapters/types').WebhookEventClaimResult> {
  return getRepository().claimWebhookEvent(event);
}

export function completeWebhookEvent(
  eventId: string,
  status: Exclude<import('./adapters/types').WebhookEventStatus, 'received'>,
  details?: { orderNumber?: string; errorMessage?: string }
): Promise<void> {
  return getRepository().completeWebhookEvent(eventId, status, details);
}

export function listWebhookEvents(
  query?: import('./adapters/types').PageQuery
): Promise<PaginatedResult<ProcessedWebhookEvent>> {
  return getRepository().listWebhookEvents(query);
}

export function findSavedBuildById(id: string): Promise<SavedBuild | null> {
  return getRepository().findSavedBuildById(id);
}

export function findSavedBuildByShareToken(token: string): Promise<SavedBuild | null> {
  return getRepository().findSavedBuildByShareToken(token);
}

export function findPublicSavedBuildByIdOrToken(idOrToken: string): Promise<SavedBuild | null> {
  return getRepository().findPublicSavedBuildByIdOrToken(idOrToken);
}

export function listSavedBuilds(query?: SavedBuildListQuery): Promise<PaginatedResult<SavedBuild>> {
  return getRepository().listSavedBuilds(query);
}

export function insertSavedBuild(record: SavedBuild): Promise<void> {
  return getRepository().insertSavedBuild(record);
}

export function updateSavedBuild(record: SavedBuild, expectedVersion?: number): Promise<void> {
  return getRepository().updateSavedBuild(record, expectedVersion);
}

export function deleteSavedBuild(id: string): Promise<void> {
  return getRepository().deleteSavedBuild(id);
}

export function findReferralLedgerEntryById(id: string): Promise<ReferralLedgerEntry | null> {
  return getRepository().findReferralLedgerEntryById(id);
}

export function listReferralLedger(
  query?: ReferralLedgerListQuery
): Promise<PaginatedResult<ReferralLedgerEntry>> {
  return getRepository().listReferralLedger(query);
}

export function getCustomerReferralEarningsUsd(referrerCustomerId: string): Promise<number> {
  return getRepository().getCustomerReferralEarningsUsd(referrerCustomerId);
}

export function insertReferralLedgerEntry(entry: ReferralLedgerEntry): Promise<void> {
  return getRepository().insertReferralLedgerEntry(entry);
}

export function updateReferralLedgerEntry(
  entry: ReferralLedgerEntry,
  expectedVersion?: number
): Promise<void> {
  return getRepository().updateReferralLedgerEntry(entry, expectedVersion);
}

export function voidPendingReferralsForOrder(orderNumber: string): Promise<number> {
  return getRepository().voidPendingReferralsForOrder(orderNumber);
}

export function appendAdminAuditLog(entry: AdminAuditLogEntry): Promise<void> {
  return getRepository().appendAdminAuditLog(entry);
}

export function listAdminAuditLogs(
  query?: AdminAuditLogQuery
): Promise<PaginatedResult<AdminAuditLogEntry>> {
  return getRepository().listAdminAuditLogs(query);
}

export function createSession(record: SessionRecord): Promise<void> {
  return getRepository().createSession(record);
}

export function findSession(tokenHash: string): Promise<SessionRecord | null> {
  return getRepository().findSession(tokenHash);
}

export function deleteSession(tokenHash: string): Promise<void> {
  return getRepository().deleteSession(tokenHash);
}

export function revokeSessionsForSubject(
  sub: string,
  role?: SessionRecord['role']
): Promise<number> {
  return getRepository().revokeSessionsForSubject(sub, role);
}

export function ensureInventoryItems(
  items: Array<{ sku: string; onHandQty: number; lowStockThreshold?: number }>
): Promise<void> {
  return getRepository().ensureInventoryItems(items);
}

export function listInventoryItems() {
  return getRepository().listInventoryItems();
}

export function getInventoryItem(sku: string) {
  return getRepository().getInventoryItem(sku);
}

export function listStockReservationsForOrder(orderNumber: string) {
  return getRepository().listStockReservationsForOrder(orderNumber);
}

export function listInventoryAdjustments(query?: InventoryAdjustmentQuery) {
  return getRepository().listInventoryAdjustments(query);
}

export function releaseExpiredStockReservations(nowIso?: string): Promise<number> {
  return getRepository().releaseExpiredStockReservations(nowIso);
}

export function setProductStockFromAdmin(params: {
  sku: string;
  onHandQty: number;
  lowStockThreshold?: number;
  actor?: string;
  note?: string;
}) {
  return getRepository().setProductStockFromAdmin(params);
}

export function saveMediaAsset(record: MediaAssetBinaryRecord): Promise<MediaAssetRecord> {
  return getRepository().saveMediaAsset(record);
}

export function listMediaAssets(): Promise<MediaAssetRecord[]> {
  return getRepository().listMediaAssets();
}

export function getMediaAssetById(id: string): Promise<MediaAssetBinaryRecord | null> {
  return getRepository().getMediaAssetById(id);
}

export function updateMediaAssetMeta(
  id: string,
  patch: { altText?: string }
): Promise<MediaAssetRecord | null> {
  return getRepository().updateMediaAssetMeta(id, patch);
}

export function deleteMediaAsset(id: string): Promise<boolean> {
  return getRepository().deleteMediaAsset(id);
}


export function activateTheme(db: SpaceBuildsDatabase, themeKey: ThemeKey): ThemeConfig {
  const target = activateThemeRecord(db, themeKey);
  saveDb(db);
  return target;
}
