import fs from 'node:fs';
import path from 'node:path';
import type { Order, ReferralLedgerEntry, SavedBuild } from '../../src/types';
import type {
  CustomerRecord,
  PasswordResetRecord,
  ProcessedWebhookEvent,
  SessionRecord,
  SpaceBuildsDatabase,
  StoreRepository,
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

  async nextOrderNumber(): Promise<string> {
    const db = this.getSnapshot();
    const year = new Date().getFullYear();
    const existingMax = db.orders.reduce((max, o) => {
      const match = o.orderNumber.match(/^SB-\d{4}-(\d+)$/);
      return match ? Math.max(max, Number(match[1])) : max;
    }, 1042);
    const seq = Math.max(db.orderSequence ?? 1042, existingMax) + 1;
    db.orderSequence = seq;
    return `SB-${year}-${seq}`;
  }

  async insertOrder(order: Order): Promise<void> {
    await this.mutate((db) => {
      db.orders.unshift(order);
    });
  }

  async updateOrder(order: Order): Promise<void> {
    await this.mutate((db) => {
      const idx = db.orders.findIndex((o) => o.orderNumber === order.orderNumber);
      if (idx >= 0) db.orders[idx] = order;
    });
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

  async recordWebhookEvent(event: ProcessedWebhookEvent): Promise<boolean> {
    let isNew = false;
    await this.mutate((db) => {
      if (!Array.isArray(db.processedWebhookEvents)) db.processedWebhookEvents = [];
      if (!db.processedWebhookEvents.some((e) => e.eventId === event.eventId)) {
        db.processedWebhookEvents.push(event);
        if (db.processedWebhookEvents.length > 500) {
          db.processedWebhookEvents = db.processedWebhookEvents.slice(-500);
        }
        isNew = true;
      }
    });
    return isNew;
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

  async checkHealth(): Promise<boolean> {
    return Boolean(this.cache);
  }
}
