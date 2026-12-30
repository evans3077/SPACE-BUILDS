import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  Image as ImageIcon,
  Loader2,
  Plus,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import type { MediaAssetRecord, Product, ProductImageItem } from '../../types';
import { apiRequest } from '../../lib/api';

interface AdminMediaLibraryTabProps {
  products: Product[];
  isDemoMode: boolean;
  onReloadOverview: () => Promise<void>;
  onRefreshStorefront: () => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

export const AdminMediaLibraryTab: React.FC<AdminMediaLibraryTabProps> = ({
  products,
  isDemoMode,
  onReloadOverview,
  onRefreshStorefront,
  onNotify,
  onError,
}) => {
  const [assets, setAssets] = React.useState<MediaAssetRecord[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [altDrafts, setAltDrafts] = React.useState<Record<string, string>>({});
  const [uploadAlt, setUploadAlt] = React.useState('');
  const [selectedSku, setSelectedSku] = React.useState(products[0]?.sku || '');

  const loadAssets = React.useCallback(async () => {
    if (isDemoMode) return;
    setLoading(true);
    try {
      const res = await apiRequest<{ items: MediaAssetRecord[] }>('/api/admin/media');
      setAssets(res.items || []);
      const drafts: Record<string, string> = {};
      (res.items || []).forEach((item) => {
        drafts[item.id] = item.altText || '';
      });
      setAltDrafts(drafts);
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [isDemoMode, onError]);

  React.useEffect(() => {
    loadAssets();
  }, [loadAssets]);

  React.useEffect(() => {
    if (!selectedSku && products[0]?.sku) {
      setSelectedSku(products[0].sku);
    }
  }, [products, selectedSku]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || isDemoMode) return;
    if (file.size > 5 * 1024 * 1024) {
      onError('Image must be 5 MB or smaller.');
      return;
    }
    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read selected file.'));
        reader.readAsDataURL(file);
      });
      await apiRequest('/api/admin/media/upload', {
        method: 'POST',
        body: {
          dataBase64: dataUrl,
          filename: file.name,
          altText: uploadAlt.trim(),
        },
      });
      setUploadAlt('');
      await loadAssets();
      onNotify(`Uploaded and converted "${file.name}" to WebP.`);
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const handleSaveAlt = async (id: string) => {
    if (isDemoMode) return;
    try {
      await apiRequest(`/api/admin/media/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: { altText: altDrafts[id] || '' },
      });
      await loadAssets();
      onNotify('Image alt text updated.');
    } catch (err) {
      onError((err as Error).message);
    }
  };

  const handleDeleteAsset = async (id: string) => {
    if (isDemoMode) return;
    try {
      await apiRequest(`/api/admin/media/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await loadAssets();
      await onReloadOverview();
      await onRefreshStorefront();
      onNotify('Media asset deleted.');
    } catch (err) {
      onError((err as Error).message);
    }
  };

  const selectedProduct = products.find((p) => p.sku === selectedSku);
  const gallery: ProductImageItem[] = selectedProduct?.images?.length
    ? [...selectedProduct.images].sort((a, b) => a.sortOrder - b.sortOrder)
    : selectedProduct?.imageUrl
    ? [{ url: selectedProduct.imageUrl, alt: selectedProduct.name, sortOrder: 0, isPrimary: true }]
    : [];

  const saveProductGallery = async (nextImages: ProductImageItem[]) => {
    if (!selectedProduct || isDemoMode) return;
    try {
      await apiRequest(`/api/admin/products/${encodeURIComponent(selectedProduct.sku)}/images`, {
        method: 'PUT',
        body: {
          images: nextImages.map((img, idx) => ({ ...img, sortOrder: idx })),
        },
      });
      await onReloadOverview();
      await onRefreshStorefront();
      onNotify(`Updated gallery for ${selectedProduct.sku}.`);
    } catch (err) {
      onError((err as Error).message);
    }
  };

  const attachAssetToProduct = (asset: MediaAssetRecord) => {
    if (!selectedProduct) return;
    if (gallery.some((g) => g.mediaId === asset.id || g.url === asset.url)) {
      onNotify('Image is already attached to this product.');
      return;
    }
    const next: ProductImageItem[] = [
      ...gallery,
      {
        mediaId: asset.id,
        url: asset.url,
        thumbUrl: asset.thumbUrl,
        alt: asset.altText || selectedProduct.name,
        sortOrder: gallery.length,
        isPrimary: gallery.length === 0,
      },
    ];
    saveProductGallery(next);
  };

  const moveImage = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= gallery.length) return;
    const copy = [...gallery];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    saveProductGallery(copy);
  };

  const setPrimaryImage = (index: number) => {
    saveProductGallery(gallery.map((img, idx) => ({ ...img, isPrimary: idx === index })));
  };

  const removeGalleryImage = (index: number) => {
    const next = gallery.filter((_, idx) => idx !== index);
    if (next.length > 0 && !next.some((img) => img.isPrimary)) {
      next[0] = { ...next[0], isPrimary: true };
    }
    saveProductGallery(next);
  };

  return (
    <div className="mt-6 space-y-6">
      <div
        className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
        style={{ borderRadius: 'var(--radius-card)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-display text-lg font-bold">
              <ImageIcon className="h-4 w-4 text-[var(--brand-primary-ink)]" />
              Media Library &amp; WebP Optimizer
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Upload PNG, JPEG, WebP, or GIF images (max 5 MB). Uploads are automatically resized, stripped of metadata, and converted to WebP with thumbnails.
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-end gap-3">
          <div className="min-w-[220px] flex-1">
            <label className="block text-xs font-semibold">Alt text for next upload (optional)</label>
            <input
              type="text"
              value={uploadAlt}
              onChange={(e) => setUploadAlt(e.target.value)}
              placeholder="e.g. Mirrorless body front angle"
              className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
              style={{ borderRadius: 'var(--radius-button)' }}
            />
          </div>
          <label
            className={`inline-flex h-10 cursor-pointer items-center gap-2 px-5 text-xs font-semibold ${
              isDemoMode || uploading ? 'cursor-not-allowed opacity-55' : ''
            }`}
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--on-primary)',
              borderRadius: 'var(--radius-button)',
            }}
          >
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            {uploading ? 'Optimizing...' : 'Upload Image'}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              disabled={isDemoMode || uploading}
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>
        </div>

        <div className="mt-5">
          {loading ? (
            <div className="py-6 text-xs text-[var(--text-secondary)]">Loading media assets...</div>
          ) : assets.length === 0 ? (
            <div
              className="border border-dashed border-[var(--border-hairline)] p-6 text-center text-xs text-[var(--text-secondary)]"
              style={{ borderRadius: 'var(--radius-card)' }}
            >
              No uploaded media assets yet. Upload an image above to build your library.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {assets.map((asset) => (
                <div
                  key={asset.id}
                  className="flex flex-col border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-3 text-xs"
                  style={{ borderRadius: 'var(--radius-card)' }}
                >
                  <div className="aspect-square w-full overflow-hidden border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
                    <img
                      src={asset.thumbUrl || asset.url}
                      alt={asset.altText || asset.originalName}
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <div className="mt-2 truncate font-semibold" title={asset.originalName}>
                    {asset.originalName}
                  </div>
                  <div className="font-mono-num text-[11px] text-[var(--text-secondary)]">
                    {asset.width}×{asset.height} · {Math.max(1, Math.round(asset.sizeBytes / 1024))} KB WebP
                  </div>
                  <input
                    type="text"
                    value={altDrafts[asset.id] ?? ''}
                    onChange={(e) => setAltDrafts((prev) => ({ ...prev, [asset.id]: e.target.value }))}
                    placeholder="Alt text"
                    className="mt-2 h-8 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                  <div className="mt-2 flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isDemoMode}
                      onClick={() => handleSaveAlt(asset.id)}
                      className="flex-1 border border-[var(--border-hairline)] bg-[var(--bg-surface)] py-1.5 font-semibold disabled:opacity-50"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    >
                      Save Alt
                    </button>
                    {selectedProduct && (
                      <button
                        type="button"
                        disabled={isDemoMode}
                        onClick={() => attachAssetToProduct(asset)}
                        title={`Attach to ${selectedProduct.sku}`}
                        className="inline-flex items-center justify-center border border-[var(--brand-primary)] px-2 py-1.5 font-semibold text-[var(--brand-primary-ink)] disabled:opacity-50"
                        style={{ borderRadius: 'var(--radius-button)' }}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isDemoMode}
                      onClick={() => handleDeleteAsset(asset.id)}
                      title="Delete asset"
                      className="inline-flex items-center justify-center border border-red-500/40 px-2 py-1.5 text-red-700 dark:text-red-300 disabled:opacity-50"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Product Multi-Image Gallery Manager */}
      <div
        className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
        style={{ borderRadius: 'var(--radius-card)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold">Product Multi-Image Gallery</h3>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Attach multiple images per product, reorder gallery display order, and choose the primary thumbnail.
            </p>
          </div>
          <select
            value={selectedSku}
            onChange={(e) => setSelectedSku(e.target.value)}
            className="h-9 min-w-[240px] border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs font-semibold"
            style={{ borderRadius: 'var(--radius-button)' }}
          >
            {products.map((p) => (
              <option key={p.sku} value={p.sku}>
                {p.sku} — {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-4 space-y-2">
          {gallery.length === 0 ? (
            <div className="text-xs text-[var(--text-secondary)]">
              No gallery images attached to {selectedSku || 'this product'} yet. Click + on any media asset above to attach it.
            </div>
          ) : (
            gallery.map((img, idx) => (
              <div
                key={`${img.url}-${idx}`}
                className="flex flex-wrap items-center gap-3 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-2.5 text-xs"
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                <img
                  src={img.thumbUrl || img.url}
                  alt={img.alt}
                  className="h-12 w-12 shrink-0 border border-[var(--border-hairline)] bg-[var(--bg-surface)] object-contain"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{img.alt || selectedProduct?.name}</div>
                  <div className="truncate font-mono-num text-[11px] text-[var(--text-secondary)]">
                    {img.url}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isDemoMode || idx === 0}
                    onClick={() => moveImage(idx, -1)}
                    className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 disabled:opacity-40"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isDemoMode || idx === gallery.length - 1}
                    onClick={() => moveImage(idx, 1)}
                    className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 disabled:opacity-40"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isDemoMode || img.isPrimary}
                    onClick={() => setPrimaryImage(idx)}
                    className={`inline-flex items-center gap-1 border px-2.5 py-1.5 font-semibold ${
                      img.isPrimary
                        ? 'border-[var(--brand-primary)] bg-[var(--surface-tint)] text-[var(--brand-primary-ink)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)]'
                    }`}
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    <Star className="h-3 w-3" /> {img.isPrimary ? 'Primary' : 'Set Primary'}
                  </button>
                  <button
                    type="button"
                    disabled={isDemoMode}
                    onClick={() => removeGalleryImage(idx)}
                    className="border border-red-500/40 p-1.5 text-red-700 dark:text-red-300 disabled:opacity-40"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
