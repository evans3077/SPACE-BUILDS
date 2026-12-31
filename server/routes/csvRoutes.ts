import type express from 'express';
import type { RequestHandler } from 'express';
import type { AuthenticatedRequest } from '../middleware/authCookies';
import { logAdminAudit } from '../middleware/authCookies';
import {
  exportCatalogCsv,
  getSampleCsv,
  validateCsvImport,
  type CsvImportKind,
} from '../csvCatalog';
import { ensureInventoryItems, getDb, saveDb } from '../store';

function parseCsvKind(raw: unknown): CsvImportKind {
  const val = String(raw || 'products').toLowerCase();
  if (val === 'categories' || val === 'compatibility_groups' || val === 'bulk_updates') {
    return val;
  }
  return 'products';
}

export function registerCsvRoutes(
  app: express.Express,
  deps: { requireAdmin: RequestHandler; requireAdminWith2fa: RequestHandler }
): void {
  const { requireAdmin, requireAdminWith2fa } = deps;
  app.get('/api/admin/catalog/csv/sample', requireAdmin, (req, res) => {
    const kind = parseCsvKind(req.query.kind);
    const db = getDb();
    const csv = getSampleCsv(kind, db.storeProfile.storeName || 'Store');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="sample-${kind}.csv"`);
    res.send(csv);
  });

  app.get('/api/admin/catalog/csv/export', requireAdmin, (req, res) => {
    const kind = parseCsvKind(req.query.kind);
    const db = getDb();
    const csv = exportCatalogCsv(db, kind);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="export-${kind}.csv"`);
    res.send(csv);
  });

  app.post('/api/admin/catalog/csv/preview', requireAdmin, (req, res) => {
    const db = getDb();
    const kind = parseCsvKind(req.body?.kind);
    const csvText = String(req.body?.csvText || '');
    const result = validateCsvImport(db, kind, csvText);
    res.json(result.preview);
  });

  app.post('/api/admin/catalog/csv/import', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const kind = parseCsvKind(req.body?.kind);
    const csvText = String(req.body?.csvText || '');
    const validated = validateCsvImport(db, kind, csvText);
    if (validated.preview.errorCount > 0) {
      res.status(422).json({
        error: `Import blocked: ${validated.preview.errorCount} validation error(s) found.`,
        preview: validated.preview,
      });
      return;
    }

    const syncStock: Array<{ sku: string; onHandQty: number; lowStockThreshold?: number }> = [];
    if (kind === 'products' && validated.productsToUpsert) {
      const idxBySku = new Map(db.products.map((p, idx) => [p.sku.toUpperCase(), idx]));
      for (const prod of validated.productsToUpsert) {
        const idx = idxBySku.get(prod.sku.toUpperCase());
        if (idx !== undefined) {
          db.products[idx] = prod;
        } else {
          db.products.push(prod);
        }
        syncStock.push({ sku: prod.sku, onHandQty: prod.stockQty, lowStockThreshold: prod.lowStockThreshold ?? 5 });
      }
    } else if (kind === 'categories' && validated.categoriesToUpsert) {
      const map = new Map((db.storeProfile.categories || []).map((c) => [c.slug, c]));
      for (const c of validated.categoriesToUpsert) map.set(c.slug, c);
      db.storeProfile.categories = Array.from(map.values());
    } else if (kind === 'compatibility_groups' && validated.groupsToUpsert) {
      const map = new Map((db.storeProfile.compatibilityGroups || []).map((g) => [g.id, g]));
      for (const g of validated.groupsToUpsert) map.set(g.id, g);
      db.storeProfile.compatibilityGroups = Array.from(map.values());
    } else if (kind === 'bulk_updates' && validated.bulkUpdates) {
      const gbpRate = db.currencies.find((c) => c.code === 'GBP')?.exchangeRateFromUsd || 0.79;
      const kesRate = db.currencies.find((c) => c.code === 'KES')?.exchangeRateFromUsd || 129;
      for (const patch of validated.bulkUpdates) {
        const target = db.products.find((p) => p.sku.toUpperCase() === patch.sku.toUpperCase());
        if (!target) continue;
        if (typeof patch.priceUsd === 'number') {
          target.priceUsd = patch.priceUsd;
          target.priceGbp = Math.round(patch.priceUsd * gbpRate * 100) / 100;
          target.priceKes = Math.round(patch.priceUsd * kesRate);
        }
        if (patch.salePriceUsd === null) {
          target.salePriceUsd = undefined;
          target.saleBadgeText = undefined;
        } else if (typeof patch.salePriceUsd === 'number') {
          target.salePriceUsd = patch.salePriceUsd;
          target.saleBadgeText = `Save $${Math.round(target.priceUsd - patch.salePriceUsd)}`;
        }
        if (typeof patch.stockQty === 'number') {
          target.stockQty = patch.stockQty;
          syncStock.push({ sku: target.sku, onHandQty: patch.stockQty, lowStockThreshold: target.lowStockThreshold ?? 5 });
        }
        if (typeof patch.isActive === 'boolean') {
          target.isActive = patch.isActive;
        }
      }
    }

    saveDb(db);
    if (syncStock.length > 0) {
      await ensureInventoryItems(syncStock);
    }
    await logAdminAudit(req, 'catalog.csv_imported', 'catalog', kind, {
      after: { toCreate: validated.preview.toCreate, toUpdate: validated.preview.toUpdate, totalRows: validated.preview.totalRows },
    });
    res.json({
      imported: true,
      summary: validated.preview,
      productCount: db.products.length,
    });
  });

  // 7-Step First-Run Setup Wizard & White-Label Controls
}
