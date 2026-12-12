import React from 'react';
import { ArrowLeftRight, X } from 'lucide-react';
import type { CurrencyConfig, Product } from '../types';
import { formatMoney, getDisplayProductPrices } from '../lib/currency';

interface ComparisonTrayProps {
  products: Product[];
  maxItems?: number;
  limitNotice: string;
  currency: CurrencyConfig;
  onRemoveProduct: (sku: string) => void;
  onClearAll: () => void;
  onOpenCompare: () => void;
}

export const ComparisonTray: React.FC<ComparisonTrayProps> = ({
  products,
  maxItems = 4,
  limitNotice,
  currency,
  onRemoveProduct,
  onClearAll,
  onOpenCompare,
}) => {
  if (products.length === 0) return null;

  const canCompare = products.length >= 2;

  return (
    <aside
      aria-label="Product comparison tray"
      className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 z-40 w-[calc(100%-1rem)] max-w-5xl -translate-x-1/2 border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 px-3 py-2 shadow-xl backdrop-blur-md sm:w-[calc(100%-1.5rem)] sm:px-4 sm:py-2.5"
      style={{ borderRadius: 'var(--radius-card)' }}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3">
        {/* Selected items summary */}
        <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
          <div className="hidden shrink-0 items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] sm:inline-flex">
            <ArrowLeftRight className="h-3.5 w-3.5 text-[var(--brand-primary-ink)]" />
            <span>Compare</span>
            <span className="font-mono-num text-[var(--text-secondary)]">
              ({products.length}/{maxItems})
            </span>
          </div>

          <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-0.5">
            {products.map((product) => {
              const price = getDisplayProductPrices(product, currency).effective;
              return (
                <div
                  key={product.sku}
                  className="inline-flex max-w-[185px] shrink-0 items-center gap-1 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] pl-2.5 pr-1 text-xs sm:max-w-[220px] sm:gap-1.5"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  <span className="truncate py-2 font-medium text-[var(--text-primary)]" title={product.name}>
                    {product.brand} · {product.name}
                  </span>
                  <span className="font-mono-num hidden shrink-0 text-[11px] text-[var(--text-secondary)] lg:inline">
                    {formatMoney(price, currency)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveProduct(product.sku)}
                    aria-label={`Remove ${product.name} from comparison`}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] sm:h-10 sm:w-10"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Actions */}
        <div className="flex w-full shrink-0 items-center justify-between gap-2 sm:w-auto sm:justify-end sm:gap-2.5">
          <span className="font-mono-num text-[11px] font-semibold text-[var(--text-secondary)] sm:hidden">
            {products.length}/{maxItems} selected
          </span>

          {limitNotice && (
            <span role="status" className="hidden text-xs font-medium text-[var(--status-sale-ink)] md:inline">
              {limitNotice}
            </span>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex min-h-[44px] items-center whitespace-nowrap px-3 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            >
              Clear
            </button>

            <button
              type="button"
              onClick={onOpenCompare}
              disabled={!canCompare}
              className={`inline-flex h-11 items-center gap-1.5 whitespace-nowrap px-4 text-xs font-semibold transition-transform ${
                canCompare
                  ? 'cursor-pointer active:scale-[0.98]'
                  : 'cursor-not-allowed border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] opacity-80'
              }`}
              style={
                canCompare
                  ? {
                      backgroundColor: 'var(--brand-primary)',
                      color: 'var(--on-primary)',
                      borderRadius: 'var(--radius-button)',
                    }
                  : { borderRadius: 'var(--radius-button)' }
              }
            >
              <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" />
              <span>
                {canCompare
                  ? `Compare (${products.length})`
                  : 'Select 1 more'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
