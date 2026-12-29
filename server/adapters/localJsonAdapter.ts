import fs from 'node:fs';
import path from 'node:path';
import type { Order, ReferralLedgerEntry, SavedBuild } from '../../src/types';
import {
  buildPaginatedResult,
  normalizePageQuery,
  type AdminAuditLogEntry,
  type AdminAuditLogQuery,
  type CustomerListQuery,
  type CustomerRecord,
  type OrderListQuery,
  type PageQuery,
  type PaginatedResult,
  type PasswordResetRecord,
  type ProcessedWebhookEvent,
  type ReferralLedgerListQuery,
  type SavedBuildListQuery,
  type SessionRecord,
  type SpaceBuildsDatabase,
  type StoreRepository,
  type StoreTransaction,
  type WebhookEventClaimResult,
  type WebhookEventStatus,
} from './types';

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
    const existingMax = db.orders.reduce((max, o) => {
      const match = o.orderNumber.match(/^SB-\d{4}-(\d+)$/);
      return match ? Math.max(max, Number(match[1])) : max;
    }, 1042);
    const seq = Math.max(db.orderSequence ?? 1042, existingMax) + 1;
    db.orderSequence = seq;
    return `SB-${year}-${seq}`;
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
    if (query.search?.trim()) {
      const needle = query.search.trim().toLowerCase();
      items = items.filter(
        (o) =>
          o.orderNumber.toLowerCase().includes(needle) ||
          o.customerEmail.toLowerCase().includes(needle) ||
          o.customerName.toLowerCase().includes(needle)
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

  async checkHealth(): Promise<boolean> {
    return Boolean(this.cache);
  }
}
