import fs from 'node:fs';
import path from 'node:path';
import type { SpaceBuildsDatabase, StoreRepository } from './types';

export class LocalJsonStoreAdapter implements StoreRepository {
  public readonly adapterName: 'local-json' | 'memory';
  public readonly isPersistent: boolean;
  private readonly filePath: string | null;
  private readonly createSeed: () => SpaceBuildsDatabase;
  private readonly normalizeLoaded: (raw: SpaceBuildsDatabase) => SpaceBuildsDatabase;
  private cache: SpaceBuildsDatabase | null = null;
  private writeQueue: Promise<void> = Promise.resolve();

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

  nextOrderNumber(db: SpaceBuildsDatabase): string {
    const year = new Date().getFullYear();
    const existingMax = db.orders.reduce((max, o) => {
      const match = o.orderNumber.match(/^SB-\d{4}-(\d+)$/);
      return match ? Math.max(max, Number(match[1])) : max;
    }, 1042);
    const seq = Math.max(db.orderSequence ?? 1042, existingMax) + 1;
    db.orderSequence = seq;
    return `SB-${year}-${seq}`;
  }
}
