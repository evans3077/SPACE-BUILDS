import type express from 'express';
import type { RequestHandler } from 'express';
import type { ProductImageItem } from '../../src/types';
import type { AuthenticatedRequest } from '../middleware/authCookies';
import { logAdminAudit } from '../middleware/authCookies';
import {
  MediaValidationError,
  processUploadedImage,
  sanitizeSafeMediaUrl,
} from '../media';
import {
  deleteMediaAsset,
  getDb,
  getMediaAssetById,
  listMediaAssets,
  saveDb,
  saveMediaAsset,
  updateMediaAssetMeta,
} from '../store';

export function registerMediaRoutes(
  app: express.Express,
  deps: { requireAdmin: RequestHandler; requireAdminWith2fa: RequestHandler }
): void {
  const { requireAdmin, requireAdminWith2fa } = deps;
  app.get('/api/media/:id', async (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!/^med-[a-zA-Z0-9-]+$/.test(id)) {
      res.status(400).json({ error: 'Invalid media id.' });
      return;
    }
    const asset = await getMediaAssetById(id);
    if (!asset) {
      res.status(404).json({ error: 'Media asset not found.' });
      return;
    }
    const useThumb = req.query.variant === 'thumb' && asset.thumbBase64;
    const buffer = Buffer.from(useThumb ? asset.thumbBase64! : asset.dataBase64, 'base64');
    res.setHeader('Content-Type', asset.mimeType || 'image/webp');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(buffer);
  });

  app.get('/api/admin/media', requireAdmin, async (_req, res) => {
    const items = await listMediaAssets();
    res.json({ items });
  });

  app.post('/api/admin/media/upload', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const body = (req.body || {}) as {
      dataBase64?: string;
      filename?: string;
      altText?: string;
    };
    try {
      const processed = await processUploadedImage({
        base64Data: body.dataBase64 || '',
        originalName: body.filename || 'product-image',
        altText: body.altText,
      });
      const saved = await saveMediaAsset(processed);
      await logAdminAudit(req, 'media.uploaded', 'media_asset', saved.id, {
        after: { id: saved.id, originalName: saved.originalName, sizeBytes: saved.sizeBytes, width: saved.width, height: saved.height },
      });
      res.status(201).json({ asset: saved });
    } catch (err) {
      if (err instanceof MediaValidationError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      throw err;
    }
  });

  app.put('/api/admin/media/:id', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '');
    const altText = typeof req.body?.altText === 'string' ? req.body.altText : '';
    const updated = await updateMediaAssetMeta(id, { altText });
    if (!updated) {
      res.status(404).json({ error: 'Media asset not found.' });
      return;
    }
    await logAdminAudit(req, 'media.updated', 'media_asset', updated.id, {
      after: { altText: updated.altText },
    });
    res.json({ asset: updated });
  });

  app.delete('/api/admin/media/:id', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id || '');
    const deleted = await deleteMediaAsset(id);
    if (!deleted) {
      res.status(404).json({ error: 'Media asset not found.' });
      return;
    }
    // Remove deleted media references from product galleries safely
    const db = getDb();
    let detachedCount = 0;
    for (const prod of db.products) {
      if (Array.isArray(prod.images) && prod.images.some((img) => img.mediaId === id)) {
        prod.images = prod.images.filter((img) => img.mediaId !== id);
        if (prod.imageUrl === `/api/media/${id}`) {
          prod.imageUrl = prod.images[0]?.url;
        }
        detachedCount += 1;
      } else if (prod.imageUrl === `/api/media/${id}`) {
        prod.imageUrl = undefined;
        detachedCount += 1;
      }
    }
    if (detachedCount > 0) saveDb(db);
    await logAdminAudit(req, 'media.deleted', 'media_asset', id, { metadata: { detachedCount } });
    res.json({ deleted: true, detachedProducts: detachedCount });
  });

  app.put('/api/admin/products/:sku/images', requireAdminWith2fa, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const skuParam = String(req.params.sku || '').toUpperCase();
    const product = db.products.find((p) => p.sku.toUpperCase() === skuParam);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const rawImages = (req.body as { images?: ProductImageItem[] })?.images;
    if (!Array.isArray(rawImages)) {
      res.status(400).json({ error: 'images array is required.' });
      return;
    }
    const normalized: ProductImageItem[] = [];
    for (let i = 0; i < Math.min(12, rawImages.length); i += 1) {
      const item = rawImages[i];
      const safeUrl = sanitizeSafeMediaUrl(item.url);
      if (!safeUrl) {
        res.status(400).json({ error: `Invalid image URL at index ${i}.` });
        return;
      }
      normalized.push({
        ...(item.mediaId ? { mediaId: String(item.mediaId).slice(0, 80) } : {}),
        url: safeUrl,
        ...(item.thumbUrl && sanitizeSafeMediaUrl(item.thumbUrl)
          ? { thumbUrl: sanitizeSafeMediaUrl(item.thumbUrl) }
          : {}),
        alt: String(item.alt || product.name).trim().slice(0, 220),
        sortOrder: i,
        isPrimary: Boolean(item.isPrimary),
      });
    }
    if (normalized.length > 0 && !normalized.some((img) => img.isPrimary)) {
      normalized[0].isPrimary = true;
    }
    const primary = normalized.find((img) => img.isPrimary) || normalized[0];
    product.images = normalized;
    product.imageUrl = primary?.url;
    saveDb(db);
    await logAdminAudit(req, 'product.images_updated', 'product', product.sku, {
      after: { count: normalized.length, primaryUrl: product.imageUrl },
    });
    res.json({ product });
  });
}
