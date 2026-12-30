import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  InventoryAdjustmentReason,
  InventoryAdjustmentRecord,
  InventoryItemRecord,
  MediaAssetBinaryRecord,
  MediaAssetRecord,
  Order,
  ReferralLedgerEntry,
  SavedBuild,
  StockReservationRecord,
} from '../../src/types';
import {
  buildPaginatedResult,
  InsufficientStockError,
  normalizePageQuery,
  type AdminAuditLogEntry,
  type AdminAuditLogQuery,
  type CustomerListQuery,
  type CustomerRecord,
  type InsufficientStockItem,
  type InventoryAdjustmentQuery,
  type OrderListQuery,
  type PageQuery,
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
} from './types';

function aggregateLines(items: StockLineRequest[]): Array<{ sku: string; qty: number; name?: string }> {
  const map = new Map<string, { sku: string; qty: number; name?: string }>();
  for (const item of items) {
    const sku = item.sku.trim().toUpperCase();
    const qty = Math.max(0, Math.floor(item.qty || 0));
    if (!sku || qty <= 0) continue;
    const prev = map.get(sku);
    if (prev) {
      prev.qty += qty;
      if (!prev.name && item.name) prev.name = item.name;
    } else {
      map.set(sku, { sku, qty, name: item.name });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.sku.localeCompare(b.sku));
}

export class LocalJsonStoreAdapter implements StoreRepository {
  public readonly adapterName: 'local-json' | 'memory';
  public readonly isPersistent: boolean;
  private readonly filePath: string | null;
  private readonly createSeed: () => SpaceBuildsDatabase;
  private readonly normalizeLoaded: (raw: SpaceBuildsDatabase) => SpaceBuildsDatabase;
  private cache: SpaceBuildsDatabase | null = null;
  private writeQueue: Promise<void> = Promise.resolve();
  // Sessions are ephemeral by design: never serialized to the JSON document so a
  // config snapshot can never resurrect a revoked session after a cold reload.
  private readonly sessions = new Map<string, SessionRecord>();

  constructor(options: {
    filePath: string | null;
    mode: 'local-json' | 'memory';
    isServerless: boolean;
    createSeed: () => SpaceBuildsDatabase;
    normalizeLoaded: (raw: SpaceBuildsDatabase) => SpaceBuildsDatabase;
  }) {
    this.adapterName = options.mode;
    this.filePath = options.mode === 'memory' ? null : options.filePath;
    this.isPersistent = options.mode === 'local-json' && !options.isServerless;
    this.createSeed = options.createSeed;
    this.normalizeLoaded = options.normalizeLoaded;
  }

  async init(): Promise<void> {
    this.getSnapshot();
  }

  getSnapshot(): SpaceBuildsDatabase {
    if (this.cache) return this.cache;

    if (this.filePath && fs.existsSync(this.filePath)) {
      try {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        const parsed = JSON.parse(raw) as SpaceBuildsDatabase;
        this.cache = this.normalizeLoaded(parsed);
        return this.cache;
      } catch (err) {
        console.warn('[LocalJsonStoreAdapter] Reinitializing DB from canonical seed due to read error:', err);
      }
    }

    const seeded = this.createSeed();
    this.cache = seeded;
    this.persistSync(seeded);
    return seeded;
  }

  private persistSync(db: SpaceBuildsDatabase): void {
    this.cache = db;
    if (!this.filePath) return;
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const tmpPath = `${this.filePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf-8');
      fs.renameSync(tmpPath, this.filePath);
    } catch (err) {
      console.warn('[LocalJsonStoreAdapter] Disk write skipped:', err);
    }
  }

  async saveSnapshot(db: SpaceBuildsDatabase): Promise<void> {
    const task = this.writeQueue.then(() => {
      this.persistSync(db);
    });
    this.writeQueue = task.then(
      () => undefined,
      () => undefined
    );
    return task;
  }

  async mutate<T>(fn: (db: SpaceBuildsDatabase) => T | Promise<T>): Promise<T> {
    const task = this.writeQueue.then(async () => {
      const db = this.getSnapshot();
      const result = await fn(db);
      this.persistSync(db);
      return result;
    });
    this.writeQueue = task.then(
      () => undefined,
      () => undefined
    );
    return task;
  }

  async withTransaction<T>(fn: (tx: StoreTransaction) => Promise<T>): Promise<T> {
    const task = this.writeQueue.then(async () => {
      const current = this.getSnapshot();
      const backup = structuredClone(current);
      const tx: StoreTransaction = {
        nextOrderNumber: async () => this.computeNextOrderNumber(current),
        findOrderByNumber: async (orderNumber) => {
          const target = orderNumber.trim().toLowerCase();
          return current.orders.find((o) => o.orderNumber.toLowerCase() === target) ?? null;
        },
        findOrderByPaymentSession: async (sessionId) => {
          const target = sessionId.trim();
          return current.orders.find((o) => o.paymentSessionId === target) ?? null;
        },
        insertOrder: async (order) => {
          current.orders.unshift(order);
        },
        updateOrder: async (order) => {
          const idx = current.orders.findIndex(
            (o) => o.orderNumber.toLowerCase() === order.orderNumber.toLowerCase()
          );
          if (idx >= 0) current.orders[idx] = order;
        },
        setOrderTrackingTokenHash: async (orderNumber, tokenHash) => {
          if (!current.orderTrackingTokenHashes) current.orderTrackingTokenHashes = {};
          const key = orderNumber.trim().toLowerCase();
          if (tokenHash) current.orderTrackingTokenHashes[key] = tokenHash;
          else delete current.orderTrackingTokenHashes[key];
        },
        findCustomerById: async (id) => current.customers.find((c) => c.id === id) ?? null,
        findCustomerByEmail: async (email) => {
          const target = email.trim().toLowerCase();
          return current.customers.find((c) => c.email.toLowerCase() === target) ?? null;
        },
        findCustomerByReferralCode: async (code) => {
          const target = code.trim().toUpperCase();
          return current.customers.find((c) => c.referralCode.toUpperCase() === target) ?? null;
        },
        insertCustomer: async (record) => {
          current.customers.push(record);
        },
        updateCustomer: async (record) => {
          const idx = current.customers.findIndex((c) => c.id === record.id);
          if (idx >= 0) current.customers[idx] = record;
        },
        anonymizeOrdersForCustomer: async (customerId, customerEmail, anonymizedEmail) => {
          const targetEmail = customerEmail.trim().toLowerCase();
          let count = 0;
          for (const order of current.orders) {
            if (order.customerId === customerId || order.customerEmail.toLowerCase() === targetEmail) {
              order.customerEmail = anonymizedEmail;
              order.customerName = 'Deleted Customer';
              order.shippingAddress = 'Redacted (Account Deleted)';
              if (current.orderTrackingTokenHashes) {
                delete current.orderTrackingTokenHashes[order.orderNumber.toLowerCase()];
              }
              count += 1;
            }
          }
          return count;
        },
        deleteSavedBuildsForCustomer: async (customerId) => {
          const before = current.savedBuilds.length;
          current.savedBuilds = current.savedBuilds.filter((b) => b.customerId !== customerId);
          return before - current.savedBuilds.length;
        },
        consumePasswordResetToken: async (id, consumedAt) => {
          const rec = (current.passwordResetTokens || []).find((r) => r.id === id);
          if (rec && !rec.consumedAt) {
            rec.consumedAt = consumedAt;
            return true;
          }
          return false;
        },
        revokeSessionsForSubject: async (sub, role) => this.revokeSessionsSync(sub, role),
        recordWebhookEvent: async (event) => {
          if (!Array.isArray(current.processedWebhookEvents)) {
            current.processedWebhookEvents = [];
          }
          if (current.processedWebhookEvents.some((e) => e.eventId === event.eventId)) {
            return false;
          }
          current.processedWebhookEvents.push({
            ...event,
            status: event.status || 'processed',
            attempts: event.attempts ?? 1,
            updatedAt: event.updatedAt || event.processedAt,
          });
          if (current.processedWebhookEvents.length > 500) {
            current.processedWebhookEvents = current.processedWebhookEvents.slice(-500);
          }
          return true;
        },
        claimWebhookEvent: async (event) => this.claimWebhookEventInDb(current, event),
        completeWebhookEvent: async (eventId, status, details) =>
          this.completeWebhookEventInDb(current, eventId, status, details),
        insertReferralLedgerEntry: async (entry) => {
          if (!current.referralLedger.some((e) => e.id === entry.id)) {
            current.referralLedger.unshift(entry);
          }
        },
        updateReferralLedgerEntry: async (entry) => {
          const idx = current.referralLedger.findIndex((e) => e.id === entry.id);
          if (idx >= 0) current.referralLedger[idx] = entry;
        },
        voidPendingReferralsForOrder: async (orderNumber) => {
          const target = orderNumber.trim().toLowerCase();
          let count = 0;
          for (const entry of current.referralLedger) {
            if (entry.orderNumber.toLowerCase() === target && entry.status === 'pending_hold') {
              entry.status = 'voided';
              count += 1;
            }
          }
          return count;
        },
        releaseExpiredStockReservations: async (nowIso, targetSkus) =>
          this.releaseExpiredInDb(current, nowIso || new Date().toISOString(), targetSkus),
        reserveStockForOrder: async (params) => this.reserveStockInDb(current, params),
        consumeStockForOrder: async (params) => this.consumeStockInDb(current, params),
        releaseStockReservationsForOrder: async (params) =>
          this.releaseOrderReservationsInDb(current, params),
        restoreStockForOrder: async (params) => this.restoreStockInDb(current, params),
        upsertInventoryItem: async (params) => this.upsertInventoryInDb(current, params),
      };

      try {
        const result = await fn(tx);
        this.persistSync(current);
        return result;
      } catch (err) {
        this.cache = backup;
        throw err;
      }
    });

    this.writeQueue = task.then(
      () => undefined,
      () => undefined
    );
    return task;
  }

  private computeNextOrderNumber(db: SpaceBuildsDatabase): string {
    const year = new Date().getFullYear();
    const rawPrefix = String(db.storeProfile?.orderNumberPrefix || '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 6);
    const prefix = rawPrefix.length >= 2 ? rawPrefix : 'SB';
    const existingMax = db.orders.reduce((max, o) => {
      const match = o.orderNumber.match(/^[A-Z0-9]{2,6}-\d{4}-(\d+)$/i);
      return match ? Math.max(max, Number(match[1])) : max;
    }, 1042);
    const seq = Math.max(db.orderSequence ?? 1042, existingMax) + 1;
    db.orderSequence = seq;
    return `${prefix}-${year}-${seq}`;
  }

  async nextOrderNumber(): Promise<string> {
    const db = this.getSnapshot();
    return this.computeNextOrderNumber(db);
  }

  // ---------------------------------------------------------------------------
  // Targeted Order queries & writes
  // ---------------------------------------------------------------------------
  async findOrderByNumber(orderNumber: string): Promise<Order | null> {
    const target = orderNumber.trim().toLowerCase();
    return this.getSnapshot().orders.find((o) => o.orderNumber.toLowerCase() === target) ?? null;
  }

  async findOrderByPaymentSession(sessionId: string): Promise<Order | null> {
    const target = sessionId.trim();
    return this.getSnapshot().orders.find((o) => o.paymentSessionId === target) ?? null;
  }

  async listOrders(query: OrderListQuery = {}): Promise<PaginatedResult<Order>> {
    const { page, pageSize, offset } = normalizePageQuery(query);
    let items = [...this.getSnapshot().orders];

    if (query.customerId || query.customerEmail) {
      const email = query.customerEmail?.trim().toLowerCase();
      items = items.filter(
        (o) =>
          (query.customerId && o.customerId === query.customerId) ||
          (email && o.customerEmail.toLowerCase() === email)
      );
    }
    if (query.status?.trim()) {
      const status = query.status.trim();
      items = items.filter((o) => o.status === status);
    }
    if (query.fulfillmentStatus?.trim()) {
      const target = query.fulfillmentStatus.trim();
      items = items.filter((o) => {
        const eff = o.fulfillmentStatus || (o.status === 'Confirmed' ? 'Payment Confirmed' : o.status);
        return eff === target;
      });
    }
    if (query.paymentStatus?.trim()) {
      const target = query.paymentStatus.trim();
      items = items.filter((o) => o.paymentStatus === target);
    }
    if (query.search?.trim()) {
      const needle = query.search.trim().toLowerCase();
      items = items.filter(
        (o) =>
          o.orderNumber.toLowerCase().includes(needle) ||
          o.customerEmail.toLowerCase().includes(needle) ||
          o.customerName.toLowerCase().includes(needle) ||
          (o.trackingNumber || '').toLowerCase().includes(needle)
      );
    }

    items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return buildPaginatedResult(items.slice(offset, offset + pageSize), items.length, page, pageSize);
  }

  async listOrdersSince(sinceIso: string): Promise<Order[]> {
    const cutoffMs = Date.parse(sinceIso);
    return this.getSnapshot().orders.filter(
      (o) => o.status !== 'Cancelled' && Date.parse(o.createdAt) >= cutoffMs
    );
  }

  async getCustomerOrderInsights(
    customerId: string,
    customerEmail: string
  ): Promise<{ totalOrders: number; totalBundleSavings: number }> {
    const email = customerEmail.trim().toLowerCase();
    const orders = this.getSnapshot().orders.filter(
      (o) => o.customerId === customerId || o.customerEmail.toLowerCase() === email
    );
    return {
      totalOrders: orders.length,
      totalBundleSavings:
        Math.round(
          orders.reduce(
            (sum, o) => sum + o.buildTierDiscountDisplay + o.storefrontSaleSavingsDisplay,
            0
          ) * 100
        ) / 100,
    };
  }

  async insertOrder(order: Order): Promise<void> {
    await this.mutate((db) => {
      db.orders.unshift(order);
    });
  }

  async updateOrder(order: Order): Promise<void> {
    await this.mutate((db) => {
      const idx = db.orders.findIndex(
        (o) => o.orderNumber.toLowerCase() === order.orderNumber.toLowerCase()
      );
      if (idx >= 0) db.orders[idx] = order;
    });
  }

  // ---------------------------------------------------------------------------
  // Targeted Customer queries & writes
  // ---------------------------------------------------------------------------
  async findCustomerById(id: string): Promise<CustomerRecord | null> {
    return this.getSnapshot().customers.find((c) => c.id === id) ?? null;
  }

  async findCustomerByEmail(email: string): Promise<CustomerRecord | null> {
    const target = email.trim().toLowerCase();
    return this.getSnapshot().customers.find((c) => c.email.toLowerCase() === target) ?? null;
  }

  async findCustomerByReferralCode(code: string): Promise<CustomerRecord | null> {
    const target = code.trim().toUpperCase();
    return this.getSnapshot().customers.find((c) => c.referralCode.toUpperCase() === target) ?? null;
  }

  async listCustomers(query: CustomerListQuery = {}): Promise<PaginatedResult<CustomerRecord>> {
    const { page, pageSize, offset } = normalizePageQuery(query);
    let items = [...this.getSnapshot().customers];
    if (query.search?.trim()) {
      const needle = query.search.trim().toLowerCase();
      items = items.filter(
        (c) =>
          c.email.toLowerCase().includes(needle) ||
          c.referralCode.toLowerCase().includes(needle) ||
          c.fullName.toLowerCase().includes(needle)
      );
    }
    items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return buildPaginatedResult(items.slice(offset, offset + pageSize), items.length, page, pageSize);
  }

  async insertCustomer(record: CustomerRecord): Promise<void> {
    await this.mutate((db) => {
      db.customers.push(record);
    });
  }

  async updateCustomer(record: CustomerRecord): Promise<void> {
    await this.mutate((db) => {
      const idx = db.customers.findIndex((c) => c.id === record.id);
      if (idx >= 0) db.customers[idx] = record;
    });
  }

  // ---------------------------------------------------------------------------
  // Targeted Password Reset Token queries & writes
  // ---------------------------------------------------------------------------
  async issuePasswordResetToken(record: PasswordResetRecord): Promise<void> {
    await this.mutate((db) => {
      if (!Array.isArray(db.passwordResetTokens)) db.passwordResetTokens = [];
      for (const existing of db.passwordResetTokens) {
        if (existing.customerId === record.customerId && !existing.consumedAt) {
          existing.consumedAt = record.createdAt;
        }
      }
      db.passwordResetTokens.push(record);
      const cutoff = Date.now() - 24 * 60 * 60 * 1000;
      db.passwordResetTokens = db.passwordResetTokens.filter(
        (t) => new Date(t.createdAt).getTime() >= cutoff
      );
    });
  }

  async listActivePasswordResetTokens(
    customerId: string,
    email: string
  ): Promise<PasswordResetRecord[]> {
    const cleanEmail = email.trim().toLowerCase();
    const nowMs = Date.now();
    return (this.getSnapshot().passwordResetTokens || []).filter(
      (r) =>
        r.customerId === customerId &&
        r.email.toLowerCase() === cleanEmail &&
        !r.consumedAt &&
        new Date(r.expiresAt).getTime() > nowMs
    );
  }

  async consumePasswordResetToken(id: string, consumedAt: string): Promise<boolean> {
    let consumed = false;
    await this.mutate((db) => {
      const rec = (db.passwordResetTokens || []).find((r) => r.id === id);
      if (rec && !rec.consumedAt) {
        rec.consumedAt = consumedAt;
        consumed = true;
      }
    });
    return consumed;
  }

  private claimWebhookEventInDb(
    db: SpaceBuildsDatabase,
    event: ProcessedWebhookEvent
  ): WebhookEventClaimResult {
    if (!Array.isArray(db.processedWebhookEvents)) db.processedWebhookEvents = [];
    const nowIso = new Date().toISOString();
    const existing = db.processedWebhookEvents.find((e) => e.eventId === event.eventId);
    if (!existing) {
      db.processedWebhookEvents.push({
        ...event,
        status: 'received',
        attempts: 1,
        errorMessage: undefined,
        processedAt: event.processedAt || nowIso,
        updatedAt: nowIso,
      });
      if (db.processedWebhookEvents.length > 500) {
        db.processedWebhookEvents = db.processedWebhookEvents.slice(-500);
      }
      return { claimed: true, status: 'received', attempts: 1 };
    }

    const existingStatus: WebhookEventStatus = existing.status || 'processed';
    const updatedMs = existing.updatedAt ? Date.parse(existing.updatedAt) : Date.parse(existing.processedAt);
    const isStaleReceived =
      existingStatus === 'received' &&
      Number.isFinite(updatedMs) &&
      Date.now() - updatedMs > 120_000;

    if (existingStatus === 'failed' || isStaleReceived) {
      existing.status = 'received';
      existing.attempts = (existing.attempts ?? 1) + 1;
      existing.errorMessage = undefined;
      existing.orderNumber = event.orderNumber ?? existing.orderNumber;
      existing.updatedAt = nowIso;
      return { claimed: true, status: 'received', attempts: existing.attempts };
    }

    return {
      claimed: false,
      status: existingStatus,
      attempts: existing.attempts ?? 1,
    };
  }

  private completeWebhookEventInDb(
    db: SpaceBuildsDatabase,
    eventId: string,
    status: Exclude<WebhookEventStatus, 'received'>,
    details?: { orderNumber?: string; errorMessage?: string }
  ): void {
    if (!Array.isArray(db.processedWebhookEvents)) return;
    const existing = db.processedWebhookEvents.find((e) => e.eventId === eventId);
    if (!existing) return;
    const nowIso = new Date().toISOString();
    existing.status = status;
    if (details?.orderNumber) existing.orderNumber = details.orderNumber;
    existing.errorMessage = details?.errorMessage;
    existing.processedAt = nowIso;
    existing.updatedAt = nowIso;
  }

  async recordWebhookEvent(event: ProcessedWebhookEvent): Promise<boolean> {
    let isNew = false;
    await this.mutate((db) => {
      if (!Array.isArray(db.processedWebhookEvents)) db.processedWebhookEvents = [];
      if (!db.processedWebhookEvents.some((e) => e.eventId === event.eventId)) {
        db.processedWebhookEvents.push({
          ...event,
          status: event.status || 'processed',
          attempts: event.attempts ?? 1,
          updatedAt: event.updatedAt || event.processedAt,
        });
        if (db.processedWebhookEvents.length > 500) {
          db.processedWebhookEvents = db.processedWebhookEvents.slice(-500);
        }
        isNew = true;
      }
    });
    return isNew;
  }

  async claimWebhookEvent(event: ProcessedWebhookEvent): Promise<WebhookEventClaimResult> {
    let result: WebhookEventClaimResult = { claimed: false };
    await this.mutate((db) => {
      result = this.claimWebhookEventInDb(db, event);
    });
    return result;
  }

  async completeWebhookEvent(
    eventId: string,
    status: Exclude<WebhookEventStatus, 'received'>,
    details?: { orderNumber?: string; errorMessage?: string }
  ): Promise<void> {
    await this.mutate((db) => {
      this.completeWebhookEventInDb(db, eventId, status, details);
    });
  }

  async listWebhookEvents(query?: PageQuery): Promise<PaginatedResult<ProcessedWebhookEvent>> {
    const { page, pageSize, offset } = normalizePageQuery(query, 50, 200);
    const all = [...(this.getSnapshot().processedWebhookEvents || [])].sort((a, b) =>
      String(b.updatedAt || b.processedAt).localeCompare(String(a.updatedAt || a.processedAt))
    );
    return buildPaginatedResult(all.slice(offset, offset + pageSize), all.length, page, pageSize);
  }

  // ---------------------------------------------------------------------------
  // Targeted Saved Build queries & writes
  // ---------------------------------------------------------------------------
  async findSavedBuildById(id: string): Promise<SavedBuild | null> {
    return this.getSnapshot().savedBuilds.find((s) => s.id === id) ?? null;
  }

  async findSavedBuildByShareToken(token: string): Promise<SavedBuild | null> {
    const target = token.trim();
    return this.getSnapshot().savedBuilds.find((s) => s.shareToken === target) ?? null;
  }

  async findPublicSavedBuildByIdOrToken(idOrToken: string): Promise<SavedBuild | null> {
    const target = idOrToken.trim();
    return (
      this.getSnapshot().savedBuilds.find(
        (s) => s.isPublic && (s.id === target || s.shareToken === target)
      ) ?? null
    );
  }

  async listSavedBuilds(query: SavedBuildListQuery = {}): Promise<PaginatedResult<SavedBuild>> {
    const { page, pageSize, offset } = normalizePageQuery(query);
    let items = [...this.getSnapshot().savedBuilds];
    if (query.customerId) {
      items = items.filter((b) => b.customerId === query.customerId);
    }
    if (typeof query.isPublic === 'boolean') {
      items = items.filter((b) => Boolean(b.isPublic) === query.isPublic);
    }
    if (query.buildSlug?.trim()) {
      const slug = query.buildSlug.trim().toLowerCase();
      items = items.filter((b) => b.buildSlug.toLowerCase() === slug);
    }
    items.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    return buildPaginatedResult(items.slice(offset, offset + pageSize), items.length, page, pageSize);
  }

  async insertSavedBuild(record: SavedBuild): Promise<void> {
    await this.mutate((db) => {
      if (!db.savedBuilds.some((s) => s.id === record.id)) db.savedBuilds.unshift(record);
    });
  }

  async updateSavedBuild(record: SavedBuild): Promise<void> {
    await this.mutate((db) => {
      const idx = db.savedBuilds.findIndex((s) => s.id === record.id);
      if (idx >= 0) db.savedBuilds[idx] = record;
    });
  }

  async deleteSavedBuild(id: string): Promise<void> {
    await this.mutate((db) => {
      const idx = db.savedBuilds.findIndex((s) => s.id === id);
      if (idx >= 0) db.savedBuilds.splice(idx, 1);
    });
  }

  // ---------------------------------------------------------------------------
  // Targeted Referral Ledger queries & writes
  // ---------------------------------------------------------------------------
  async findReferralLedgerEntryById(id: string): Promise<ReferralLedgerEntry | null> {
    return this.getSnapshot().referralLedger.find((r) => r.id === id) ?? null;
  }

  async listReferralLedger(
    query: ReferralLedgerListQuery = {}
  ): Promise<PaginatedResult<ReferralLedgerEntry>> {
    const { page, pageSize, offset } = normalizePageQuery(query);
    let items = [...this.getSnapshot().referralLedger];
    if (query.referrerCustomerId) {
      items = items.filter((r) => r.referrerCustomerId === query.referrerCustomerId);
    }
    if (query.orderNumber?.trim()) {
      const orderNum = query.orderNumber.trim().toLowerCase();
      items = items.filter((r) => r.orderNumber.toLowerCase() === orderNum);
    }
    if (query.status?.trim()) {
      const status = query.status.trim();
      items = items.filter((r) => r.status === status);
    }
    items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return buildPaginatedResult(items.slice(offset, offset + pageSize), items.length, page, pageSize);
  }

  async getCustomerReferralEarningsUsd(referrerCustomerId: string): Promise<number> {
    const sum = this.getSnapshot()
      .referralLedger.filter((r) => r.referrerCustomerId === referrerCustomerId)
      .reduce((acc, r) => acc + r.commissionUsd, 0);
    return Math.round(sum * 100) / 100;
  }

  async insertReferralLedgerEntry(entry: ReferralLedgerEntry): Promise<void> {
    await this.mutate((db) => {
      if (!db.referralLedger.some((e) => e.id === entry.id)) db.referralLedger.unshift(entry);
    });
  }

  async updateReferralLedgerEntry(entry: ReferralLedgerEntry): Promise<void> {
    await this.mutate((db) => {
      const idx = db.referralLedger.findIndex((e) => e.id === entry.id);
      if (idx >= 0) db.referralLedger[idx] = entry;
    });
  }

  async voidPendingReferralsForOrder(orderNumber: string): Promise<number> {
    const target = orderNumber.trim().toLowerCase();
    let count = 0;
    await this.mutate((db) => {
      for (const entry of db.referralLedger) {
        if (entry.orderNumber.toLowerCase() === target && entry.status === 'pending_hold') {
          entry.status = 'voided';
          count += 1;
        }
      }
    });
    return count;
  }

  async setOrderTrackingTokenHash(orderNumber: string, tokenHash: string | null): Promise<void> {
    await this.mutate((db) => {
      if (!db.orderTrackingTokenHashes) db.orderTrackingTokenHashes = {};
      const key = orderNumber.trim().toLowerCase();
      if (tokenHash) db.orderTrackingTokenHashes[key] = tokenHash;
      else delete db.orderTrackingTokenHashes[key];
    });
  }

  async getOrderTrackingTokenHash(orderNumber: string): Promise<string | null> {
    const key = orderNumber.trim().toLowerCase();
    return this.getSnapshot().orderTrackingTokenHashes?.[key] ?? null;
  }

  async appendAdminAuditLog(entry: AdminAuditLogEntry): Promise<void> {
    await this.mutate((db) => {
      if (!Array.isArray(db.adminAuditLogs)) db.adminAuditLogs = [];
      db.adminAuditLogs.unshift(entry);
      if (db.adminAuditLogs.length > 5000) {
        db.adminAuditLogs = db.adminAuditLogs.slice(0, 5000);
      }
    });
  }

  async listAdminAuditLogs(
    query: AdminAuditLogQuery = {}
  ): Promise<PaginatedResult<AdminAuditLogEntry>> {
    const { page, pageSize, offset } = normalizePageQuery(query);
    let items = [...(this.getSnapshot().adminAuditLogs || [])];
    if (query.action?.trim()) {
      const action = query.action.trim();
      items = items.filter((e) => e.action === action);
    }
    if (query.targetType?.trim()) {
      const targetType = query.targetType.trim();
      items = items.filter((e) => e.targetType === targetType);
    }
    if (query.targetId?.trim()) {
      const targetId = query.targetId.trim();
      items = items.filter((e) => e.targetId === targetId);
    }
    items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return buildPaginatedResult(items.slice(offset, offset + pageSize), items.length, page, pageSize);
  }

  private revokeSessionsSync(sub: string, role?: SessionRecord['role']): number {
    let count = 0;
    for (const [hash, record] of this.sessions) {
      if (record.sub === sub && (!role || record.role === role)) {
        this.sessions.delete(hash);
        count += 1;
      }
    }
    return count;
  }

  async createSession(record: SessionRecord): Promise<void> {
    const now = Date.now();
    for (const [hash, existing] of this.sessions) {
      if (new Date(existing.expiresAt).getTime() <= now) {
        this.sessions.delete(hash);
      }
    }
    this.sessions.set(record.tokenHash, record);
  }

  async findSession(tokenHash: string): Promise<SessionRecord | null> {
    const record = this.sessions.get(tokenHash);
    if (!record) return null;
    if (new Date(record.expiresAt).getTime() <= Date.now()) {
      this.sessions.delete(tokenHash);
      return null;
    }
    return record;
  }

  async deleteSession(tokenHash: string): Promise<void> {
    this.sessions.delete(tokenHash);
  }

  async revokeSessionsForSubject(sub: string, role?: SessionRecord['role']): Promise<number> {
    return this.revokeSessionsSync(sub, role);
  }

  private ensureInventoryCollections(db: SpaceBuildsDatabase): void {
    if (!Array.isArray(db.inventoryItems)) db.inventoryItems = [];
    if (!Array.isArray(db.stockReservations)) db.stockReservations = [];
    if (!Array.isArray(db.inventoryAdjustments)) db.inventoryAdjustments = [];
    // Ensure every catalog product has an inventory record initialized
    const bySku = new Map(db.inventoryItems.map((i) => [i.sku.toUpperCase(), i]));
    const nowIso = new Date().toISOString();
    for (const prod of db.products || []) {
      const sku = prod.sku.toUpperCase();
      if (!bySku.has(sku)) {
        const rec: InventoryItemRecord = {
          sku,
          onHandQty: Math.max(0, Math.floor(prod.stockQty ?? 0)),
          reservedQty: 0,
          lowStockThreshold: prod.lowStockThreshold ?? 5,
          updatedAt: nowIso,
        };
        db.inventoryItems.push(rec);
        bySku.set(sku, rec);
      }
    }
  }

  private pushAdjustment(db: SpaceBuildsDatabase, entry: InventoryAdjustmentRecord): void {
    if (!Array.isArray(db.inventoryAdjustments)) db.inventoryAdjustments = [];
    db.inventoryAdjustments.unshift(entry);
    if (db.inventoryAdjustments.length > 5000) {
      db.inventoryAdjustments = db.inventoryAdjustments.slice(0, 5000);
    }
  }

  private syncProductStockQty(db: SpaceBuildsDatabase, sku: string, onHandQty: number): void {
    const prod = (db.products || []).find((p) => p.sku.toUpperCase() === sku.toUpperCase());
    if (prod) {
      prod.stockQty = Math.max(0, onHandQty);
    }
  }

  private releaseExpiredInDb(db: SpaceBuildsDatabase, nowIso: string, targetSkus?: string[]): number {
    this.ensureInventoryCollections(db);
    const nowMs = Date.parse(nowIso);
    const skuFilter = targetSkus && targetSkus.length > 0 ? new Set(targetSkus.map((s) => s.toUpperCase())) : null;
    let released = 0;

    for (const res of db.stockReservations!) {
      if (res.status !== 'active') continue;
      if (skuFilter && !skuFilter.has(res.sku.toUpperCase())) continue;
      if (Date.parse(res.expiresAt) > nowMs) continue;

      res.status = 'expired';
      res.updatedAt = nowIso;
      const item = db.inventoryItems!.find((i) => i.sku.toUpperCase() === res.sku.toUpperCase());
      if (item) {
        item.reservedQty = Math.max(0, item.reservedQty - res.qty);
        item.updatedAt = nowIso;
        this.pushAdjustment(db, {
          id: `adj-${crypto.randomBytes(6).toString('hex')}`,
          sku: item.sku,
          deltaQty: 0,
          reservedDelta: -res.qty,
          previousOnHand: item.onHandQty,
          newOnHand: item.onHandQty,
          reason: 'reservation_expired',
          orderNumber: res.orderNumber,
          actor: 'system',
          note: 'Expired reservation released automatically.',
          createdAt: nowIso,
        });
      }
      released += 1;
    }
    return released;
  }

  private reserveStockInDb(
    db: SpaceBuildsDatabase,
    params: { orderNumber: string; items: StockLineRequest[]; expiresAt: string; nowIso: string; actor?: string }
  ): { reservationIds: string[]; expiresAt: string } {
    this.ensureInventoryCollections(db);
    const aggregated = aggregateLines(params.items);
    if (aggregated.length === 0) return { reservationIds: [], expiresAt: params.expiresAt };

    this.releaseExpiredInDb(
      db,
      params.nowIso,
      aggregated.map((a) => a.sku)
    );

    const bySku = new Map(db.inventoryItems!.map((i) => [i.sku.toUpperCase(), i]));
    const shortItems: InsufficientStockItem[] = [];
    for (const line of aggregated) {
      const inv = bySku.get(line.sku);
      const available = inv ? inv.onHandQty - inv.reservedQty : 0;
      if (!inv || available < line.qty) {
        shortItems.push({
          sku: line.sku,
          name: line.name,
          requestedQty: line.qty,
          availableQty: Math.max(0, available),
        });
      }
    }
    if (shortItems.length > 0) {
      throw new InsufficientStockError(shortItems);
    }

    const reservationIds: string[] = [];
    for (const line of aggregated) {
      const inv = bySku.get(line.sku)!;
      const id = `res-${crypto.randomBytes(6).toString('hex')}`;
      reservationIds.push(id);
      inv.reservedQty += line.qty;
      inv.updatedAt = params.nowIso;
      db.stockReservations!.push({
        id,
        orderNumber: params.orderNumber,
        sku: line.sku,
        qty: line.qty,
        status: 'active',
        expiresAt: params.expiresAt,
        createdAt: params.nowIso,
        updatedAt: params.nowIso,
      });
      this.pushAdjustment(db, {
        id: `adj-${crypto.randomBytes(6).toString('hex')}`,
        sku: line.sku,
        deltaQty: 0,
        reservedDelta: line.qty,
        previousOnHand: inv.onHandQty,
        newOnHand: inv.onHandQty,
        reason: 'checkout_reserved',
        orderNumber: params.orderNumber,
        actor: params.actor || 'customer',
        note: `Reserved ${line.qty} unit(s) until ${params.expiresAt}.`,
        createdAt: params.nowIso,
      });
    }
    return { reservationIds, expiresAt: params.expiresAt };
  }

  private consumeStockInDb(
    db: SpaceBuildsDatabase,
    params: { orderNumber: string; items: StockLineRequest[]; nowIso: string; actor?: string }
  ): {
    deducted: boolean;
    oversellSkus: string[];
    lowStockSkus: Array<{ sku: string; onHandQty: number; availableQty: number; lowStockThreshold: number }>;
  } {
    this.ensureInventoryCollections(db);
    const reservedBySku = new Map<string, number>();
    for (const res of db.stockReservations!) {
      if (res.orderNumber === params.orderNumber && res.status === 'active') {
        res.status = 'consumed';
        res.updatedAt = params.nowIso;
        const sku = res.sku.toUpperCase();
        reservedBySku.set(sku, (reservedBySku.get(sku) ?? 0) + res.qty);
      }
    }

    const aggregated = aggregateLines(params.items);
    if (aggregated.length === 0 && reservedBySku.size === 0) {
      return { deducted: false, oversellSkus: [], lowStockSkus: [] };
    }

    const skus = Array.from(new Set([...aggregated.map((a) => a.sku), ...reservedBySku.keys()])).sort();
    const bySku = new Map(db.inventoryItems!.map((i) => [i.sku.toUpperCase(), i]));
    const reqBySku = new Map(aggregated.map((a) => [a.sku, a.qty]));
    const oversellSkus: string[] = [];
    const lowStockSkus: Array<{ sku: string; onHandQty: number; availableQty: number; lowStockThreshold: number }> = [];

    for (const sku of skus) {
      const inv = bySku.get(sku);
      if (!inv) continue;
      const prevOnHand = inv.onHandQty;
      const prevReserved = inv.reservedQty;
      const qtyToDeduct = reqBySku.get(sku) ?? reservedBySku.get(sku) ?? 0;
      const reservedRelease = reservedBySku.get(sku) ?? 0;
      if (prevOnHand < qtyToDeduct) {
        oversellSkus.push(sku);
      }
      inv.onHandQty = Math.max(0, prevOnHand - qtyToDeduct);
      inv.reservedQty = Math.max(0, prevReserved - reservedRelease);
      inv.updatedAt = params.nowIso;
      this.syncProductStockQty(db, sku, inv.onHandQty);
      this.pushAdjustment(db, {
        id: `adj-${crypto.randomBytes(6).toString('hex')}`,
        sku,
        deltaQty: inv.onHandQty - prevOnHand,
        reservedDelta: inv.reservedQty - prevReserved,
        previousOnHand: prevOnHand,
        newOnHand: inv.onHandQty,
        reason: 'payment_confirmed',
        orderNumber: params.orderNumber,
        actor: params.actor || 'stripe_webhook',
        note:
          prevOnHand < qtyToDeduct
            ? `Payment settled after reservation expiry; clamped on-hand stock at 0 (requested ${qtyToDeduct}, had ${prevOnHand}).`
            : `Permanently deducted ${qtyToDeduct} unit(s) upon payment confirmation.`,
        createdAt: params.nowIso,
      });
      const availableQty = Math.max(0, inv.onHandQty - inv.reservedQty);
      if (availableQty <= inv.lowStockThreshold) {
        lowStockSkus.push({
          sku,
          onHandQty: inv.onHandQty,
          availableQty,
          lowStockThreshold: inv.lowStockThreshold,
        });
      }
    }
    return { deducted: true, oversellSkus, lowStockSkus };
  }

  private releaseOrderReservationsInDb(
    db: SpaceBuildsDatabase,
    params: {
      orderNumber: string;
      reason: 'order_cancelled' | 'reservation_expired';
      nowIso: string;
      actor?: string;
      note?: string;
    }
  ): number {
    this.ensureInventoryCollections(db);
    const nextStatus = params.reason === 'reservation_expired' ? 'expired' : 'released';
    let count = 0;
    for (const res of db.stockReservations!) {
      if (res.orderNumber === params.orderNumber && res.status === 'active') {
        res.status = nextStatus;
        res.updatedAt = params.nowIso;
        const inv = db.inventoryItems!.find((i) => i.sku.toUpperCase() === res.sku.toUpperCase());
        if (inv) {
          inv.reservedQty = Math.max(0, inv.reservedQty - res.qty);
          inv.updatedAt = params.nowIso;
          this.pushAdjustment(db, {
            id: `adj-${crypto.randomBytes(6).toString('hex')}`,
            sku: inv.sku,
            deltaQty: 0,
            reservedDelta: -res.qty,
            previousOnHand: inv.onHandQty,
            newOnHand: inv.onHandQty,
            reason: params.reason,
            orderNumber: params.orderNumber,
            actor: params.actor || 'system',
            note: params.note || `Released ${res.qty} reserved unit(s).`,
            createdAt: params.nowIso,
          });
        }
        count += 1;
      }
    }
    return count;
  }

  private restoreStockInDb(
    db: SpaceBuildsDatabase,
    params: {
      orderNumber: string;
      items: StockLineRequest[];
      reason: 'refund_restored' | 'order_cancelled';
      nowIso: string;
      actor?: string;
      note?: string;
    }
  ): number {
    this.ensureInventoryCollections(db);
    const aggregated = aggregateLines(params.items);
    let restored = 0;
    for (const line of aggregated) {
      const inv = db.inventoryItems!.find((i) => i.sku.toUpperCase() === line.sku);
      if (!inv) continue;
      const prev = inv.onHandQty;
      inv.onHandQty += line.qty;
      inv.updatedAt = params.nowIso;
      this.syncProductStockQty(db, line.sku, inv.onHandQty);
      this.pushAdjustment(db, {
        id: `adj-${crypto.randomBytes(6).toString('hex')}`,
        sku: line.sku,
        deltaQty: line.qty,
        reservedDelta: 0,
        previousOnHand: prev,
        newOnHand: inv.onHandQty,
        reason: params.reason,
        orderNumber: params.orderNumber,
        actor: params.actor || 'admin',
        note: params.note || `Restored ${line.qty} unit(s) back to inventory.`,
        createdAt: params.nowIso,
      });
      restored += line.qty;
    }
    return restored;
  }

  private upsertInventoryInDb(
    db: SpaceBuildsDatabase,
    params: {
      sku: string;
      onHandQty: number;
      lowStockThreshold?: number;
      reason: InventoryAdjustmentReason;
      actor?: string;
      note?: string;
      nowIso: string;
    }
  ): InventoryItemRecord {
    this.ensureInventoryCollections(db);
    const sku = params.sku.trim().toUpperCase();
    const nextQty = Math.max(0, Math.floor(params.onHandQty));
    const existing = db.inventoryItems!.find((i) => i.sku.toUpperCase() === sku);

    if (!existing) {
      const rec: InventoryItemRecord = {
        sku,
        onHandQty: nextQty,
        reservedQty: 0,
        lowStockThreshold:
          typeof params.lowStockThreshold === 'number' && params.lowStockThreshold >= 0
            ? Math.floor(params.lowStockThreshold)
            : 5,
        updatedAt: params.nowIso,
      };
      db.inventoryItems!.push(rec);
      this.syncProductStockQty(db, sku, nextQty);
      this.pushAdjustment(db, {
        id: `adj-${crypto.randomBytes(6).toString('hex')}`,
        sku,
        deltaQty: nextQty,
        reservedDelta: 0,
        previousOnHand: 0,
        newOnHand: nextQty,
        reason: params.reason,
        actor: params.actor || 'admin',
        note: params.note || 'Inventory item initialized.',
        createdAt: params.nowIso,
      });
      return rec;
    }

    const prev = existing.onHandQty;
    existing.onHandQty = nextQty;
    if (typeof params.lowStockThreshold === 'number' && params.lowStockThreshold >= 0) {
      existing.lowStockThreshold = Math.floor(params.lowStockThreshold);
    }
    existing.updatedAt = params.nowIso;
    this.syncProductStockQty(db, sku, nextQty);
    if (nextQty !== prev) {
      this.pushAdjustment(db, {
        id: `adj-${crypto.randomBytes(6).toString('hex')}`,
        sku,
        deltaQty: nextQty - prev,
        reservedDelta: 0,
        previousOnHand: prev,
        newOnHand: nextQty,
        reason: params.reason,
        actor: params.actor || 'admin',
        note: params.note || `Admin stock adjustment (${prev} -> ${nextQty}).`,
        createdAt: params.nowIso,
      });
    }
    return existing;
  }

  async ensureInventoryItems(
    items: Array<{ sku: string; onHandQty: number; lowStockThreshold?: number }>
  ): Promise<void> {
    await this.mutate((db) => {
      this.ensureInventoryCollections(db);
      const bySku = new Map(db.inventoryItems!.map((i) => [i.sku.toUpperCase(), i]));
      const nowIso = new Date().toISOString();
      for (const item of items) {
        const sku = item.sku.trim().toUpperCase();
        if (!bySku.has(sku)) {
          const rec: InventoryItemRecord = {
            sku,
            onHandQty: Math.max(0, Math.floor(item.onHandQty || 0)),
            reservedQty: 0,
            lowStockThreshold: Math.max(0, Math.floor(item.lowStockThreshold ?? 5)),
            updatedAt: nowIso,
          };
          db.inventoryItems!.push(rec);
          bySku.set(sku, rec);
        }
      }
    });
  }

  async listInventoryItems(): Promise<InventoryItemRecord[]> {
    const db = this.getSnapshot();
    this.ensureInventoryCollections(db);
    return [...(db.inventoryItems || [])].sort((a, b) => a.sku.localeCompare(b.sku));
  }

  async getInventoryItem(sku: string): Promise<InventoryItemRecord | null> {
    const db = this.getSnapshot();
    this.ensureInventoryCollections(db);
    return (db.inventoryItems || []).find((i) => i.sku.toUpperCase() === sku.trim().toUpperCase()) ?? null;
  }

  async listStockReservationsForOrder(orderNumber: string): Promise<StockReservationRecord[]> {
    const db = this.getSnapshot();
    this.ensureInventoryCollections(db);
    return (db.stockReservations || [])
      .filter((r) => r.orderNumber === orderNumber)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }

  async listInventoryAdjustments(
    query: InventoryAdjustmentQuery = {}
  ): Promise<PaginatedResult<InventoryAdjustmentRecord>> {
    const { page, pageSize, offset } = normalizePageQuery(query);
    const db = this.getSnapshot();
    this.ensureInventoryCollections(db);
    let items = [...(db.inventoryAdjustments || [])];
    if (query.sku?.trim()) {
      const target = query.sku.trim().toUpperCase();
      items = items.filter((a) => a.sku.toUpperCase() === target);
    }
    if (query.reason?.trim()) {
      items = items.filter((a) => a.reason === query.reason);
    }
    if (query.orderNumber?.trim()) {
      items = items.filter((a) => a.orderNumber === query.orderNumber);
    }
    items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return buildPaginatedResult(items.slice(offset, offset + pageSize), items.length, page, pageSize);
  }

  async releaseExpiredStockReservations(nowIso?: string): Promise<number> {
    return this.mutate((db) => this.releaseExpiredInDb(db, nowIso || new Date().toISOString()));
  }

  async setProductStockFromAdmin(params: {
    sku: string;
    onHandQty: number;
    lowStockThreshold?: number;
    actor?: string;
    note?: string;
  }): Promise<InventoryItemRecord> {
    return this.mutate((db) =>
      this.upsertInventoryInDb(db, {
        ...params,
        reason: 'admin_adjustment',
        nowIso: new Date().toISOString(),
      })
    );
  }

  async saveMediaAsset(record: MediaAssetBinaryRecord): Promise<MediaAssetRecord> {
    return this.mutate((db) => {
      if (!Array.isArray(db.mediaAssets)) db.mediaAssets = [];
      const idx = db.mediaAssets.findIndex((m) => m.id === record.id);
      if (idx >= 0) db.mediaAssets[idx] = { ...record };
      else db.mediaAssets.unshift({ ...record });
      return {
        id: record.id,
        url: record.url,
        thumbUrl: record.thumbUrl,
        originalName: record.originalName,
        mimeType: record.mimeType,
        width: record.width,
        height: record.height,
        sizeBytes: record.sizeBytes,
        altText: record.altText,
        createdAt: record.createdAt,
      };
    });
  }

  async listMediaAssets(): Promise<MediaAssetRecord[]> {
    const db = this.getSnapshot();
    const list = Array.isArray(db.mediaAssets) ? db.mediaAssets : [];
    return [...list]
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .map((m) => ({
        id: m.id,
        url: m.url,
        thumbUrl: m.thumbUrl,
        originalName: m.originalName,
        mimeType: m.mimeType,
        width: m.width,
        height: m.height,
        sizeBytes: m.sizeBytes,
        altText: m.altText,
        createdAt: m.createdAt,
      }));
  }

  async getMediaAssetById(id: string): Promise<MediaAssetBinaryRecord | null> {
    const db = this.getSnapshot();
    const list = Array.isArray(db.mediaAssets) ? db.mediaAssets : [];
    return list.find((m) => m.id === id) ?? null;
  }

  async updateMediaAssetMeta(
    id: string,
    patch: { altText?: string }
  ): Promise<MediaAssetRecord | null> {
    return this.mutate((db) => {
      if (!Array.isArray(db.mediaAssets)) return null;
      const target = db.mediaAssets.find((m) => m.id === id);
      if (!target) return null;
      if (typeof patch.altText === 'string') {
        target.altText = patch.altText.slice(0, 220);
      }
      return {
        id: target.id,
        url: target.url,
        thumbUrl: target.thumbUrl,
        originalName: target.originalName,
        mimeType: target.mimeType,
        width: target.width,
        height: target.height,
        sizeBytes: target.sizeBytes,
        altText: target.altText,
        createdAt: target.createdAt,
      };
    });
  }

  async deleteMediaAsset(id: string): Promise<boolean> {
    return this.mutate((db) => {
      if (!Array.isArray(db.mediaAssets)) return false;
      const prevLen = db.mediaAssets.length;
      db.mediaAssets = db.mediaAssets.filter((m) => m.id !== id);
      return db.mediaAssets.length < prevLen;
    });
  }

  async checkHealth(): Promise<boolean> {
    return Boolean(this.cache);
  }
}
