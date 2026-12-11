import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import type { SpaceBuildsDatabase, StoreRepository } from './types';

const SNAPSHOT_DOC_KEY = 'primary_store';

export class PostgresStoreAdapter implements StoreRepository {
  public readonly adapterName = 'postgres' as const;
  public readonly isPersistent = true;

  private readonly pool: Pool;
  private readonly createSeed: () => SpaceBuildsDatabase;
  private readonly normalizeLoaded: (raw: SpaceBuildsDatabase) => SpaceBuildsDatabase;
  private cache: SpaceBuildsDatabase | null = null;
  private initialized = false;

  constructor(options: {
    connectionString: string;
    createSeed: () => SpaceBuildsDatabase;
    normalizeLoaded: (raw: SpaceBuildsDatabase) => SpaceBuildsDatabase;
  }) {
    this.pool = new Pool({
      connectionString: options.connectionString,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
    this.createSeed = options.createSeed;
    this.normalizeLoaded = options.normalizeLoaded;
  }

  async init(): Promise<void> {
    if (this.initialized) return;

    const migrationPath = path.resolve(process.cwd(), 'server/db/migrations/001_init.sql');
    if (fs.existsSync(migrationPath)) {
      const sql = fs.readFileSync(migrationPath, 'utf-8');
      await this.pool.query(sql);
    }

    const res = await this.pool.query<{ payload: SpaceBuildsDatabase }>(
      'SELECT payload FROM sb_store_documents WHERE doc_key = $1',
      [SNAPSHOT_DOC_KEY]
    );

    if (res.rows.length > 0 && res.rows[0].payload) {
      this.cache = this.normalizeLoaded(res.rows[0].payload);
    } else {
      const seeded = this.createSeed();
      await this.pool.query(
        `INSERT INTO sb_store_documents (doc_key, payload, version, updated_at)
         VALUES ($1, $2::jsonb, 1, NOW())
         ON CONFLICT (doc_key) DO NOTHING`,
        [SNAPSHOT_DOC_KEY, JSON.stringify(seeded)]
      );
      const afterInsert = await this.pool.query<{ payload: SpaceBuildsDatabase }>(
        'SELECT payload FROM sb_store_documents WHERE doc_key = $1',
        [SNAPSHOT_DOC_KEY]
      );
      this.cache = this.normalizeLoaded(afterInsert.rows[0]?.payload || seeded);
    }

    this.initialized = true;
  }

  getSnapshot(): SpaceBuildsDatabase {
    if (!this.cache) {
      throw new Error(
        'PostgresStoreAdapter has not finished initializing. Call await repository.init() at startup.'
      );
    }
    return this.cache;
  }

  async saveSnapshot(db: SpaceBuildsDatabase): Promise<void> {
    this.cache = db;
    await this.pool.query(
      `INSERT INTO sb_store_documents (doc_key, payload, version, updated_at)
       VALUES ($1, $2::jsonb, 1, NOW())
       ON CONFLICT (doc_key) DO UPDATE
       SET payload = EXCLUDED.payload,
           version = sb_store_documents.version + 1,
           updated_at = NOW()`,
      [SNAPSHOT_DOC_KEY, JSON.stringify(db)]
    );
  }

  async mutate<T>(fn: (db: SpaceBuildsDatabase) => T | Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const row = await client.query<{ payload: SpaceBuildsDatabase }>(
        'SELECT payload FROM sb_store_documents WHERE doc_key = $1 FOR UPDATE',
        [SNAPSHOT_DOC_KEY]
      );
      const current = row.rows[0]?.payload
        ? this.normalizeLoaded(row.rows[0].payload)
        : this.createSeed();
      const result = await fn(current);
      await client.query(
        `INSERT INTO sb_store_documents (doc_key, payload, version, updated_at)
         VALUES ($1, $2::jsonb, 1, NOW())
         ON CONFLICT (doc_key) DO UPDATE
         SET payload = EXCLUDED.payload,
             version = sb_store_documents.version + 1,
             updated_at = NOW()`,
        [SNAPSHOT_DOC_KEY, JSON.stringify(current)]
      );
      await client.query('COMMIT');
      this.cache = current;
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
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

  async close(): Promise<void> {
    await this.pool.end();
  }
}
