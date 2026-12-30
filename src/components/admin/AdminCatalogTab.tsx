import React from 'react';
import { AlertTriangle, History, Plus, RefreshCw } from 'lucide-react';
import type { AdminGuideArticle, InventoryAdjustmentRecord, Product } from '../../types';
import { AdminHelpTip } from './AdminHelpTip';
import { AdminCsvImportPanel } from './AdminCsvImportPanel';
import {
  CATEGORY_OPTIONS,
  SWAP_GROUP_OPTIONS,
  type NewSkuFormState,
  type ProductEditDraft,
} from './types';

interface AdminCatalogTabProps {
  products: Product[];
  filteredProducts: Product[];
  productSearch: string;
  newSkuForm: NewSkuFormState;
  renameCatOldSlug: string;
  renameCatNewName: string;
  distinctCategories: Array<[string, string]>;
  productEditDrafts: Record<string, ProductEditDraft>;
  addonDrafts: Record<string, string>;
  inventoryAdjustments?: InventoryAdjustmentRecord[];
  adjustmentsLoading?: boolean;
  isDemoMode: boolean;
  onProductSearchChange: (val: string) => void;
  onNewSkuFormChange: React.Dispatch<React.SetStateAction<NewSkuFormState>>;
  onRenameCatOldSlugChange: (val: string) => void;
  onRenameCatNewNameChange: (val: string) => void;
  onProductEditDraftsChange: React.Dispatch<React.SetStateAction<Record<string, ProductEditDraft>>>;
  onAddonDraftsChange: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  onCreateProduct: (e: React.FormEvent) => void;
  onRenameCategory: (e: React.FormEvent) => void;
  onSaveProductRow: (prod: Product) => void;
  onSaveRelatedAddOns: (sku: string) => void;
  onToggleProductSale: (prod: Product) => void;
  onReleaseExpiredReservations?: () => Promise<void> | void;
  onLoadInventoryAdjustments?: () => Promise<void> | void;
  onReloadOverview?: () => Promise<void>;
  onRefreshStorefront?: () => Promise<void>;
  onNotify?: (msg: string) => void;
  onError?: (msg: string) => void;
  findGuideArticle: (keyword: string) => AdminGuideArticle | undefined;
  onOpenFullGuide: () => void;
}

export const AdminCatalogTab: React.FC<AdminCatalogTabProps> = ({
  products,
  filteredProducts,
  productSearch,
  newSkuForm,
  renameCatOldSlug,
  renameCatNewName,
  distinctCategories,
  productEditDrafts,
  addonDrafts,
  inventoryAdjustments = [],
  adjustmentsLoading = false,
  isDemoMode,
  onProductSearchChange,
  onNewSkuFormChange,
  onRenameCatOldSlugChange,
  onRenameCatNewNameChange,
  onProductEditDraftsChange,
  onAddonDraftsChange,
  onCreateProduct,
  onRenameCategory,
  onSaveProductRow,
  onSaveRelatedAddOns,
  onToggleProductSale,
  onReleaseExpiredReservations,
  onLoadInventoryAdjustments,
  onReloadOverview,
  onRefreshStorefront,
  onNotify,
  onError,
  findGuideArticle,
  onOpenFullGuide,
}) => {
  const [historyOpen, setHistoryOpen] = React.useState(false);

  const lowStockItems = React.useMemo(
    () => products.filter((p) => (p.availableQty ?? p.stockQty) <= (p.lowStockThreshold ?? 5)),
    [products]
  );

  const totalReserved = React.useMemo(
    () => products.reduce((sum, p) => sum + (p.reservedQty ?? 0), 0),
    [products]
  );

  return (
    <div className="mt-6 space-y-6">
      {onReloadOverview && onRefreshStorefront && onNotify && onError && (
        <AdminCsvImportPanel
          isDemoMode={isDemoMode}
          onReloadOverview={onReloadOverview}
          onRefreshStorefront={onRefreshStorefront}
          onNotify={onNotify}
          onError={onError}
        />
      )}
      {lowStockItems.length > 0 && (
        <div
          className="flex flex-wrap items-start justify-between gap-3 border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-[var(--text-primary)]"
          style={{ borderRadius: 'var(--radius-card)' }}
          role="region"
          aria-label="Low stock warnings"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
            <div>
              <p className="font-semibold">
                Low-Stock Alert: {lowStockItems.length} SKU{lowStockItems.length === 1 ? '' : 's'} at or below threshold
              </p>
              <p className="mt-0.5 text-[var(--text-secondary)]">
                {lowStockItems
                  .slice(0, 6)
                  .map((p) => `${p.sku} (${p.availableQty ?? p.stockQty} avail)`)
                  .join(' · ')}
                {lowStockItems.length > 6 ? ` · +${lowStockItems.length - 6} more` : ''}
              </p>
            </div>
          </div>
          <span className="font-mono-num text-[11px] font-semibold text-[var(--text-secondary)]">
            Active Holds: {totalReserved}
          </span>
        </div>
      )}

      <form
        id="admin-catalog-create"
        onSubmit={onCreateProduct}
        className="scroll-mt-44 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
        style={{ borderRadius: 'var(--radius-card)' }}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="flex items-center gap-2 font-display text-base font-bold">
            <Plus className="h-4 w-4 text-[var(--brand-primary-ink)]" />
            Add New Hardware SKU
          </h2>
          <AdminHelpTip
            article={findGuideArticle('catalog') || findGuideArticle('sale')}
            fallbackTitle="Adding SKUs & Storefront Sales"
            fallbackBody="Assign an accurate swapGroup so the item can participate in compatible build slot swaps cleanly."
            onOpenFullGuide={onOpenFullGuide}
          />
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          <input
            type="text"
            required
            placeholder="SKU (e.g. SB-MON-099)"
            value={newSkuForm.sku}
            onChange={(e) => onNewSkuFormChange((p) => ({ ...p, sku: e.target.value }))}
            className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs lg:col-span-1"
            style={{ borderRadius: 'var(--radius-button)' }}
          />
          <input
            type="text"
            required
            placeholder="Product Name"
            value={newSkuForm.name}
            onChange={(e) => onNewSkuFormChange((p) => ({ ...p, name: e.target.value }))}
            className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs sm:col-span-2 lg:col-span-2"
            style={{ borderRadius: 'var(--radius-button)' }}
          />
          <input
            type="text"
            placeholder="Brand (e.g. Dell)"
            value={newSkuForm.brand}
            onChange={(e) => onNewSkuFormChange((p) => ({ ...p, brand: e.target.value }))}
            className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs lg:col-span-1"
            style={{ borderRadius: 'var(--radius-button)' }}
          />
          <select
            value={newSkuForm.category}
            onChange={(e) => onNewSkuFormChange((p) => ({ ...p, category: e.target.value }))}
            aria-label="Category"
            className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2 text-xs lg:col-span-1"
            style={{ borderRadius: 'var(--radius-button)' }}
          >
            {CATEGORY_OPTIONS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={newSkuForm.swapGroup}
            onChange={(e) => onNewSkuFormChange((p) => ({ ...p, swapGroup: e.target.value }))}
            aria-label="SwapGroup"
            className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2 text-xs lg:col-span-1"
            style={{ borderRadius: 'var(--radius-button)' }}
          >
            {SWAP_GROUP_OPTIONS.map((sg) => (
              <option key={sg} value={sg}>
                {sg}
              </option>
            ))}
          </select>
          <input
            type="number"
            required
            min={1}
            placeholder="USD Price"
            value={newSkuForm.priceUsd}
            onChange={(e) => onNewSkuFormChange((p) => ({ ...p, priceUsd: e.target.value }))}
            className="font-mono-num h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs lg:col-span-1"
            style={{ borderRadius: 'var(--radius-button)' }}
          />
          <button
            type="submit"
            disabled={isDemoMode}
            className="h-9 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-55 lg:col-span-1"
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--on-primary)',
              borderRadius: 'var(--radius-button)',
            }}
          >
            {isDemoMode ? 'Demo View' : 'Create SKU'}
          </button>
          <input
            type="text"
            placeholder="Optional Product Image URL (/assets/products/... or https://...)"
            value={newSkuForm.imageUrl}
            onChange={(e) => onNewSkuFormChange((p) => ({ ...p, imageUrl: e.target.value }))}
            className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs sm:col-span-4 lg:col-span-8"
            style={{ borderRadius: 'var(--radius-button)' }}
          />
        </div>
      </form>

      <form
        id="admin-catalog-rename"
        onSubmit={onRenameCategory}
        className="scroll-mt-44 flex flex-wrap items-center gap-3 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-xs"
        style={{ borderRadius: 'var(--radius-card)' }}
      >
        <span className="font-display font-bold text-[var(--text-primary)]">
          Rename Storefront Category:
        </span>
        <select
          value={renameCatOldSlug}
          onChange={(e) => onRenameCatOldSlugChange(e.target.value)}
          className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5"
          style={{ borderRadius: 'var(--radius-button)' }}
        >
          <option value="">Select Category...</option>
          {distinctCategories.map(([slug, name]) => (
            <option key={slug} value={slug}>
              {name}
            </option>
          ))}
        </select>
        <input
          type="text"
          placeholder="New Category Display Name"
          value={renameCatNewName}
          onChange={(e) => onRenameCatNewNameChange(e.target.value)}
          className="h-9 w-56 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
          style={{ borderRadius: 'var(--radius-button)' }}
        />
        <button
          type="submit"
          disabled={isDemoMode || !renameCatOldSlug || !renameCatNewName.trim()}
          className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3.5 font-semibold hover:border-[var(--brand-primary)] disabled:opacity-50"
          style={{ borderRadius: 'var(--radius-button)' }}
        >
          {isDemoMode ? 'Read-Only Demo' : 'Rename Across SKUs'}
        </button>
      </form>

      <div
        id="admin-catalog-inventory"
        className="scroll-mt-44 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
        style={{ borderRadius: 'var(--radius-card)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-base font-bold">
            Catalog Inventory, Pricing &amp; Storefront Sales ({filteredProducts.length} SKUs)
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {onReleaseExpiredReservations && (
              <button
                type="button"
                disabled={isDemoMode}
                onClick={() => void onReleaseExpiredReservations()}
                className="inline-flex h-9 items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs font-semibold hover:border-[var(--brand-primary)] disabled:opacity-50"
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Release Expired Holds
              </button>
            )}
            {onLoadInventoryAdjustments && (
              <button
                type="button"
                disabled={isDemoMode}
                onClick={() => {
                  const next = !historyOpen;
                  setHistoryOpen(next);
                  if (next) void onLoadInventoryAdjustments();
                }}
                className="inline-flex h-9 items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs font-semibold hover:border-[var(--brand-primary)] disabled:opacity-50"
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                <History className="h-3.5 w-3.5" />
                {historyOpen ? 'Hide History' : 'Adjustment History'}
              </button>
            )}
            <input
              type="search"
              value={productSearch}
              onChange={(e) => onProductSearchChange(e.target.value)}
              placeholder="Filter SKUs, name, brand..."
              className="h-9 w-60 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs"
              style={{ borderRadius: 'var(--radius-button)' }}
            />
          </div>
        </div>

        {historyOpen && (
          <div
            className="mt-4 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-3.5 text-xs"
            style={{ borderRadius: 'var(--radius-card)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-[var(--text-primary)]">
                Recent Inventory Adjustments ({inventoryAdjustments.length})
              </p>
              {onLoadInventoryAdjustments && (
                <button
                  type="button"
                  onClick={() => void onLoadInventoryAdjustments()}
                  className="text-[11px] font-semibold text-[var(--brand-primary-ink)] hover:underline"
                >
                  {adjustmentsLoading ? 'Refreshing...' : 'Refresh'}
                </button>
              )}
            </div>
            {inventoryAdjustments.length === 0 ? (
              <p className="mt-2 text-[var(--text-secondary)]">No inventory adjustments recorded yet.</p>
            ) : (
              <div className="mt-2 max-h-56 overflow-y-auto divide-y divide-[var(--border-hairline)]">
                {inventoryAdjustments.slice(0, 30).map((adj) => (
                  <div key={adj.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <span className="font-mono-num font-bold text-[var(--text-primary)]">{adj.sku}</span>
                      <span className="ml-2 text-[var(--text-secondary)]">
                        {adj.reason.replace(/_/g, ' ')}
                        {adj.orderNumber ? ` · ${adj.orderNumber}` : ''}
                      </span>
                      {adj.note && (
                        <p className="text-[11px] text-[var(--text-secondary)]">{adj.note}</p>
                      )}
                    </div>
                    <div className="font-mono-num text-right text-[11px]">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {adj.deltaQty >= 0 ? `+${adj.deltaQty}` : adj.deltaQty} on-hand
                        {adj.reservedDelta ? ` / ${adj.reservedDelta >= 0 ? `+${adj.reservedDelta}` : adj.reservedDelta} held` : ''}
                      </span>
                      <p className="text-[var(--text-secondary)]">
                        {adj.actor} · {new Date(adj.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="mt-4 divide-y divide-[var(--border-hairline)] text-xs">
          {filteredProducts.map((prod) => {
            const onSale = typeof prod.salePriceUsd === 'number' && prod.salePriceUsd < prod.priceUsd;
            const avail = prod.availableQty ?? prod.stockQty;
            const reserved = prod.reservedQty ?? 0;
            const threshold = prod.lowStockThreshold ?? 5;
            const isLow = avail <= threshold;
            const edit = productEditDrafts[prod.sku] || {
              priceUsd: String(prod.priceUsd),
              stockQty: String(prod.stockQty),
              imageUrl: prod.imageUrl || '',
              isActive: prod.isActive,
            };
            return (
              <div key={prod.sku} className="space-y-2 py-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {prod.imageUrl && (
                      <img
                        src={prod.imageUrl}
                        alt={prod.name}
                        width={56}
                        height={44}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-11 w-14 shrink-0 border border-[var(--border-hairline)] bg-white object-contain p-1"
                        style={{ borderRadius: 'var(--radius-button)' }}
                      />
                    )}
                    <div>
                      <p className="font-bold text-[var(--text-primary)]">
                        {prod.name}{' '}
                        <span className="font-mono-num text-[var(--text-secondary)]">({prod.sku})</span>
                      </p>
                      <p className="text-[var(--text-secondary)]">
                        {prod.brand} · {prod.category} · SwapGroup: {prod.swapGroup}
                      </p>
                      <p className="font-mono-num mt-0.5 text-[11px]">
                        <span className={avail <= 0 ? 'font-bold text-[var(--status-danger-ink)]' : isLow ? 'font-bold text-amber-700 dark:text-amber-300' : 'text-[var(--status-success-ink)]'}>
                          {avail <= 0 ? 'Out of Stock' : isLow ? `Low Stock (${avail} avail)` : `Available: ${avail}`}
                        </span>
                        <span className="ml-2 text-[var(--text-secondary)]">
                          Reserved: {reserved} · Low threshold: {threshold}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1 text-[11px]">
                      USD $
                      <input
                        type="number"
                        min={1}
                        value={edit.priceUsd}
                        onChange={(e) =>
                          onProductEditDraftsChange((prev) => ({
                            ...prev,
                            [prod.sku]: { ...edit, priceUsd: e.target.value },
                          }))
                        }
                        aria-label={`Price USD for ${prod.sku}`}
                        className="font-mono-num h-8 w-20 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2 text-xs"
                        style={{ borderRadius: 'var(--radius-button)' }}
                      />
                    </label>
                    <label className="inline-flex items-center gap-1 text-[11px]">
                      Stock
                      <input
                        type="number"
                        min={0}
                        value={edit.stockQty}
                        onChange={(e) =>
                          onProductEditDraftsChange((prev) => ({
                            ...prev,
                            [prod.sku]: { ...edit, stockQty: e.target.value },
                          }))
                        }
                        aria-label={`Stock qty for ${prod.sku}`}
                        className="font-mono-num h-8 w-16 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2 text-xs"
                        style={{ borderRadius: 'var(--radius-button)' }}
                      />
                    </label>
                    <label className="inline-flex items-center gap-1 text-[11px] font-semibold">
                      <input
                        type="checkbox"
                        checked={edit.isActive}
                        onChange={(e) =>
                          onProductEditDraftsChange((prev) => ({
                            ...prev,
                            [prod.sku]: { ...edit, isActive: e.target.checked },
                          }))
                        }
                      />
                      Active
                    </label>
                    <button
                      type="button"
                      disabled={isDemoMode}
                      onClick={() => onSaveProductRow(prod)}
                      className="h-8 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5 text-[11px] font-semibold hover:border-[var(--brand-primary)] disabled:opacity-50"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    >
                      Save Row
                    </button>
                    <button
                      type="button"
                      disabled={isDemoMode}
                      onClick={() => onToggleProductSale(prod)}
                      className={`h-8 border px-3 font-semibold disabled:opacity-50 ${
                        onSale
                          ? 'border-[var(--status-sale-ink)] text-[var(--status-sale-ink)]'
                          : 'border-[var(--border-hairline)] text-[var(--text-primary)]'
                      }`}
                      style={{ borderRadius: 'var(--radius-button)' }}
                    >
                      {onSale ? `Clear Sale ($${prod.salePriceUsd})` : 'Enable 10% Sale'}
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                      Related Add-On SKUs:
                    </span>
                    <input
                      type="text"
                      value={addonDrafts[prod.sku] ?? ''}
                      onChange={(e) =>
                        onAddonDraftsChange((prev) => ({ ...prev, [prod.sku]: e.target.value }))
                      }
                      aria-label={`Related add-ons for ${prod.sku}`}
                      placeholder="e.g. SB-PER-002, SB-CON-001"
                      className="font-mono-num h-8 flex-1 min-w-[160px] border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5 text-xs"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    />
                    <button
                      type="button"
                      disabled={isDemoMode}
                      onClick={() => onSaveRelatedAddOns(prod.sku)}
                      className="h-8 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-[11px] font-semibold hover:border-[var(--brand-primary)] disabled:opacity-50"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    >
                      Save Add-Ons
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                      Image URL:
                    </span>
                    <input
                      type="text"
                      value={edit.imageUrl}
                      onChange={(e) =>
                        onProductEditDraftsChange((prev) => ({
                          ...prev,
                          [prod.sku]: { ...edit, imageUrl: e.target.value },
                        }))
                      }
                      aria-label={`Image URL for ${prod.sku}`}
                      placeholder="/assets/products/..."
                      className="font-mono-num h-8 flex-1 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5 text-xs"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

