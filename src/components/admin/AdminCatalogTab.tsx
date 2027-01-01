import React from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  History,
  Plus,
  RefreshCw,
  Search,
  Tag,
} from 'lucide-react';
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
  const [createOpen, setCreateOpen] = React.useState(false);
  const [renameOpen, setRenameOpen] = React.useState(false);
  const [expandedSku, setExpandedSku] = React.useState<string | null>(null);

  const stats = React.useMemo(() => {
    const active = products.filter((p) => p.isActive).length;
    const lowStock = products.filter((p) => (p.availableQty ?? p.stockQty) <= (p.lowStockThreshold ?? 5));
    const reserved = products.reduce((sum, p) => sum + (p.reservedQty ?? 0), 0);
    const onSale = products.filter(
      (p) => typeof p.salePriceUsd === 'number' && p.salePriceUsd < p.priceUsd
    ).length;
    return { total: products.length, active, lowStock, reserved, onSale };
  }, [products]);

  return (
    <div className="space-y-6">
      {/* Compact TailAdmin Inventory Stats */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <p className="text-xs font-medium text-[var(--text-secondary)]">Total SKUs</p>
          <p className="font-display tabular-nums mt-2 text-2xl font-bold text-[var(--text-primary)]">
            {stats.total}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <p className="text-xs font-medium text-[var(--text-secondary)]">Active Live</p>
          <p className="font-display tabular-nums mt-2 text-2xl font-bold text-emerald-600 dark:text-emerald-300">
            {stats.active}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <p className="text-xs font-medium text-[var(--text-secondary)]">Low / Out of Stock</p>
          <p className="font-display tabular-nums mt-2 text-2xl font-bold text-amber-600 dark:text-amber-300">
            {stats.lowStock.length}
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5">
          <p className="text-xs font-medium text-[var(--text-secondary)]">Active Holds / On Sale</p>
          <p className="font-display tabular-nums mt-2 text-2xl font-bold text-[var(--text-primary)]">
            {stats.reserved}{' '}
            <span className="text-sm font-medium text-[var(--text-secondary)]">
              / {stats.onSale} on sale
            </span>
          </p>
        </div>
      </div>

      {stats.lowStock.length > 0 && (
        <div
          className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-5 py-4 text-xs text-[var(--text-primary)]"
          role="region"
          aria-label="Low stock warnings"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
            <div>
              <p className="font-semibold">
                Low-Stock Alert: {stats.lowStock.length} SKU{stats.lowStock.length === 1 ? '' : 's'} at or below threshold
              </p>
              <p className="mt-0.5 text-[var(--text-secondary)]">
                {stats.lowStock
                  .slice(0, 6)
                  .map((p) => `${p.sku} (${p.availableQty ?? p.stockQty} avail)`)
                  .join(' · ')}
                {stats.lowStock.length > 6 ? ` · +${stats.lowStock.length - 6} more` : ''}
              </p>
            </div>
          </div>
          <span className="tabular-nums text-[11px] font-semibold text-[var(--text-secondary)]">
            Active Holds: {stats.reserved}
          </span>
        </div>
      )}

      {/* Main Catalog Table Card */}
      <section
        id="admin-catalog-inventory"
        className="scroll-mt-24 overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
      >
        <div className="flex flex-col gap-3 border-b border-[var(--border-hairline)] p-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Catalog Inventory &amp; Pricing
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Showing {filteredProducts.length} of {products.length} SKUs · Inline price, stock, sale, and add-on controls
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCreateOpen((p) => !p);
                setRenameOpen(false);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--on-primary)',
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              {createOpen ? 'Close Form' : 'Add SKU'}
            </button>
            <button
              type="button"
              onClick={() => {
                setRenameOpen((p) => !p);
                setCreateOpen(false);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
            >
              <Tag className="h-3.5 w-3.5" />
              Rename Category
            </button>
            {onReleaseExpiredReservations && (
              <button
                type="button"
                disabled={isDemoMode}
                onClick={() => void onReleaseExpiredReservations()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)] disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Release Holds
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
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)] disabled:opacity-50"
              >
                <History className="h-3.5 w-3.5" />
                {historyOpen ? 'Hide History' : 'History'}
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Create SKU Panel */}
        {createOpen && (
          <form
            id="admin-catalog-create"
            onSubmit={onCreateProduct}
            className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/40 p-5"
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                Add New Hardware SKU
              </h3>
              <AdminHelpTip
                article={findGuideArticle('catalog') || findGuideArticle('sale')}
                fallbackTitle="Adding SKUs & Storefront Sales"
                fallbackBody="Assign an accurate swapGroup so the item can participate in compatible build slot swaps cleanly."
                onOpenFullGuide={onOpenFullGuide}
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4 lg:grid-cols-8">
              <input
                type="text"
                required
                placeholder="SKU (e.g. SB-MON-099)"
                value={newSkuForm.sku}
                onChange={(e) => onNewSkuFormChange((p) => ({ ...p, sku: e.target.value }))}
                className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs lg:col-span-1"
              />
              <input
                type="text"
                required
                placeholder="Product Name"
                value={newSkuForm.name}
                onChange={(e) => onNewSkuFormChange((p) => ({ ...p, name: e.target.value }))}
                className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs sm:col-span-2 lg:col-span-2"
              />
              <input
                type="text"
                placeholder="Brand"
                value={newSkuForm.brand}
                onChange={(e) => onNewSkuFormChange((p) => ({ ...p, brand: e.target.value }))}
                className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs lg:col-span-1"
              />
              <select
                value={newSkuForm.category}
                onChange={(e) => onNewSkuFormChange((p) => ({ ...p, category: e.target.value }))}
                aria-label="Category"
                className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs lg:col-span-1"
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
                className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs lg:col-span-1"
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
                className="tabular-nums h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs lg:col-span-1"
              />
              <button
                type="submit"
                disabled={isDemoMode}
                className="h-9 rounded-xl text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-55 lg:col-span-1"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--on-primary)',
                }}
              >
                {isDemoMode ? 'Demo View' : 'Create SKU'}
              </button>
              <input
                type="text"
                placeholder="Optional Product Image URL (/assets/products/... or https://...)"
                value={newSkuForm.imageUrl}
                onChange={(e) => onNewSkuFormChange((p) => ({ ...p, imageUrl: e.target.value }))}
                className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs sm:col-span-4 lg:col-span-8"
              />
            </div>
          </form>
        )}

        {/* Collapsible Rename Category Panel */}
        {renameOpen && (
          <form
            id="admin-catalog-rename"
            onSubmit={onRenameCategory}
            className="flex flex-wrap items-center gap-3 border-b border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/40 px-5 py-4 text-xs"
          >
            <span className="font-display font-bold text-[var(--text-primary)]">
              Rename Category:
            </span>
            <select
              value={renameCatOldSlug}
              onChange={(e) => onRenameCatOldSlugChange(e.target.value)}
              className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3"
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
              className="h-9 w-56 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3"
            />
            <button
              type="submit"
              disabled={isDemoMode || !renameCatOldSlug || !renameCatNewName.trim()}
              className="h-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 font-semibold hover:border-[var(--brand-primary)] disabled:opacity-50"
            >
              {isDemoMode ? 'Read-Only Demo' : 'Rename Across SKUs'}
            </button>
          </form>
        )}

        {/* Inventory Adjustment History Drawer */}
        {historyOpen && (
          <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/40 px-5 py-4 text-xs">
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
              <div className="mt-2 max-h-56 divide-y divide-[var(--border-hairline)] overflow-y-auto">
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
                    <div className="tabular-nums text-right text-[11px]">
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

        {/* Search Strip */}
        <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/25 px-5 py-3">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
            <input
              type="search"
              value={productSearch}
              onChange={(e) => onProductSearchChange(e.target.value)}
              placeholder="Filter SKUs, product name, or brand..."
              aria-label="Filter catalog products"
              className="h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-9 pr-3 text-xs text-[var(--text-primary)] focus:border-[var(--brand-primary)] focus:outline-none"
            />
          </div>
        </div>

        {/* Scannable Product Rows */}
        <div className="divide-y divide-[var(--border-hairline)] text-xs">
          {filteredProducts.map((prod) => {
            const onSale = typeof prod.salePriceUsd === 'number' && prod.salePriceUsd < prod.priceUsd;
            const avail = prod.availableQty ?? prod.stockQty;
            const reserved = prod.reservedQty ?? 0;
            const threshold = prod.lowStockThreshold ?? 5;
            const isLow = avail <= threshold;
            const isExpanded = expandedSku === prod.sku;
            const edit = productEditDrafts[prod.sku] || {
              priceUsd: String(prod.priceUsd),
              stockQty: String(prod.stockQty),
              imageUrl: prod.imageUrl || '',
              isActive: prod.isActive,
            };

            return (
              <div key={prod.sku} className="px-5 py-3.5 transition-colors hover:bg-[var(--bg-surface-muted)]/30">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  {/* Product identity */}
                  <div className="flex min-w-0 items-center gap-3.5">
                    {prod.imageUrl ? (
                      <img
                        src={prod.imageUrl}
                        alt={prod.name}
                        width={52}
                        height={44}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-11 w-[52px] shrink-0 rounded-xl border border-[var(--border-hairline)] bg-white object-contain p-1"
                      />
                    ) : (
                      <span className="inline-flex h-11 w-[52px] shrink-0 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[10px] font-semibold text-[var(--text-secondary)]">
                        NO IMG
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate font-bold text-[var(--text-primary)]">{prod.name}</p>
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            !prod.isActive
                              ? 'bg-slate-500/15 text-[var(--text-secondary)]'
                              : avail <= 0
                                ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                                : isLow
                                  ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                                  : 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {!prod.isActive
                            ? 'Hidden'
                            : avail <= 0
                              ? 'Out of Stock'
                              : isLow
                                ? `Low (${avail})`
                                : `In Stock (${avail})`}
                        </span>
                        {onSale && (
                          <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                            Sale ${prod.salePriceUsd}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-[var(--text-secondary)]">
                        <span className="font-mono-num">{prod.sku}</span> · {prod.brand} · {prod.category}
                        {reserved > 0 ? ` · ${reserved} held` : ''}
                      </p>
                    </div>
                  </div>

                  {/* Inline quick controls */}
                  <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                    <label className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                      $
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
                        className="tabular-nums h-8 w-20 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/60 px-2 text-xs font-semibold text-[var(--text-primary)]"
                      />
                    </label>
                    <label className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
                      Qty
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
                        className="tabular-nums h-8 w-16 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/60 px-2 text-xs font-semibold text-[var(--text-primary)]"
                      />
                    </label>
                    <label className="inline-flex items-center gap-1 px-1 text-[11px] font-medium">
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
                      Live
                    </label>
                    <button
                      type="button"
                      disabled={isDemoMode}
                      onClick={() => onSaveProductRow(prod)}
                      className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-semibold hover:border-[var(--brand-primary)] disabled:opacity-50"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      disabled={isDemoMode}
                      onClick={() => onToggleProductSale(prod)}
                      className={`h-8 rounded-lg border px-2.5 text-[11px] font-semibold disabled:opacity-50 ${
                        onSale
                          ? 'border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                      }`}
                    >
                      {onSale ? 'Clear Sale' : '10% Sale'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedSku(isExpanded ? null : prod.sku)}
                      aria-expanded={isExpanded}
                      aria-label={`More options for ${prod.sku}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                </div>

                {/* Expandable Add-Ons & Image URL drawer */}
                {isExpanded && (
                  <div className="mt-3 grid grid-cols-1 gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/40 p-3.5 sm:grid-cols-2">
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
                        className="font-mono-num h-8 min-w-[160px] flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs"
                      />
                      <button
                        type="button"
                        disabled={isDemoMode}
                        onClick={() => onSaveRelatedAddOns(prod.sku)}
                        className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-[11px] font-semibold hover:border-[var(--brand-primary)] disabled:opacity-50"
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
                        className="font-mono-num h-8 flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Bulk CSV Import / Export Panel below table for cleaner hierarchy */}
      {onReloadOverview && onRefreshStorefront && onNotify && onError && (
        <AdminCsvImportPanel
          isDemoMode={isDemoMode}
          onReloadOverview={onReloadOverview}
          onRefreshStorefront={onRefreshStorefront}
          onNotify={onNotify}
          onError={onError}
        />
      )}
    </div>
  );
};
