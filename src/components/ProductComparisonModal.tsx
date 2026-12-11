import React from 'react';
import { ArrowLeftRight, Check, Plus, X } from 'lucide-react';
import type { CurrencyConfig, Product } from '../types';
import { formatMoney, getDisplayProductPrices } from '../lib/currency';
import { buildTechnicalSpecBreakdown } from '../lib/productSpecs';
import { HardwareVisual } from './HardwareVisual';

interface ProductComparisonModalProps {
  isOpen: boolean;
  products: Product[];
  currency: CurrencyConfig;
  onClose: () => void;
  onRemoveProduct: (sku: string) => void;
  onClearAll: () => void;
  onOpenProduct: (slug: string) => void;
  onAddStandaloneItem: (product: Product) => void;
}

interface ComparisonMatrixRow {
  id: string;
  section: 'overview' | 'specs';
  label: string;
  values: Array<{ text: string; mono?: boolean; muted?: boolean }>;
  allEqual: boolean;
}

function normalizeRowValue(value: string): string {
  return value.toLowerCase().replace(/\s+/g, ' ').trim();
}

function buildComparisonMatrix(products: Product[], currency: CurrencyConfig): ComparisonMatrixRow[] {
  const breakdowns = products.map((p) => buildTechnicalSpecBreakdown(p));
  const prices = products.map((p) => getDisplayProductPrices(p, currency));
  const minEffectivePrice = Math.min(...prices.map((p) => p.effective));

  const overviewRows: ComparisonMatrixRow[] = [
    {
      id: 'price',
      section: 'overview',
      label: 'Current Price',
      values: prices.map((pr) => {
        const isLowest = products.length > 1 && pr.effective === minEffectivePrice;
        const formatted = formatMoney(pr.effective, currency);
        return {
          text: isLowest ? `${formatted} (Lowest)` : formatted,
          mono: true,
        };
      }),
      allEqual: prices.every((pr) => pr.effective === prices[0]?.effective),
    },
    {
      id: 'brand',
      section: 'overview',
      label: 'Brand',
      values: products.map((p) => ({ text: p.brand })),
      allEqual: products.every((p) => normalizeRowValue(p.brand) === normalizeRowValue(products[0].brand)),
    },
    {
      id: 'category',
      section: 'overview',
      label: 'Category & Type',
      values: products.map((p) => ({ text: `${p.category} — ${p.subcategory}` })),
      allEqual: products.every(
        (p) =>
          normalizeRowValue(`${p.category} — ${p.subcategory}`) ===
          normalizeRowValue(`${products[0].category} — ${products[0].subcategory}`)
      ),
    },
    {
      id: 'stock',
      section: 'overview',
      label: 'Availability',
      values: products.map((p) => ({
        text: p.stockQty > 0 ? `${p.stockQty} in stock` : 'Backorder',
        mono: p.stockQty > 0,
      })),
      allEqual: products.every((p) => (p.stockQty > 0 ? p.stockQty : 0) === (products[0].stockQty > 0 ? products[0].stockQty : 0)),
    },
    {
      id: 'builds',
      section: 'overview',
      label: 'Compatible Builds',
      values: products.map((p) => ({
        text: p.builds.length > 0 ? p.builds.join(', ') : 'Standalone / Universal',
      })),
      allEqual: products.every(
        (p) => normalizeRowValue(p.builds.join(', ')) === normalizeRowValue(products[0].builds.join(', '))
      ),
    },
    {
      id: 'sku',
      section: 'overview',
      label: 'Catalog SKU',
      values: products.map((p) => ({ text: p.sku, mono: true })),
      allEqual: products.every((p) => p.sku === products[0].sku),
    },
  ];

  // Collect ordered technical spec labels across all non-ecosystem subsystem groups
  const orderedLabels: string[] = [];
  const labelMaps = breakdowns.map((bd) => {
    const map = new Map<string, { value: string; mono?: boolean }>();
    for (const group of bd.groups) {
      if (group.id === 'ecosystem') continue;
      for (const row of group.rows) {
        if (!orderedLabels.includes(row.label)) {
          orderedLabels.push(row.label);
        }
        map.set(row.label, { value: row.value, mono: row.mono });
      }
    }
    // Also surface Configurator Slot Class from ecosystem metadata
    const ecoGroup = bd.groups.find((g) => g.id === 'ecosystem');
    const slotRow = ecoGroup?.rows.find((r) => r.label === 'Configurator Slot Class');
    if (slotRow) {
      if (!orderedLabels.includes(slotRow.label)) {
        orderedLabels.push(slotRow.label);
      }
      map.set(slotRow.label, { value: slotRow.value, mono: slotRow.mono });
    }
    return map;
  });

  const specRows: ComparisonMatrixRow[] = orderedLabels.map((label) => {
    const values = labelMaps.map((m) => {
      const hit = m.get(label);
      return hit
        ? { text: hit.value, mono: hit.mono, muted: false }
        : { text: '—', mono: false, muted: true };
    });
    const firstNorm = normalizeRowValue(values[0]?.text ?? '');
    const allEqual = values.every((v) => normalizeRowValue(v.text) === firstNorm);
    return {
      id: `spec-${label}`,
      section: 'specs',
      label,
      values,
      allEqual,
    };
  });

  return [...overviewRows, ...specRows];
}

export const ProductComparisonModal: React.FC<ProductComparisonModalProps> = ({
  isOpen,
  products,
  currency,
  onClose,
  onRemoveProduct,
  onClearAll,
  onOpenProduct,
  onAddStandaloneItem,
}) => {
  const [differencesOnly, setDifferencesOnly] = React.useState(false);

  React.useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const matrixRows = buildComparisonMatrix(products, currency);
  const visibleRows = differencesOnly ? matrixRows.filter((r) => !r.allEqual) : matrixRows;
  const overviewRows = visibleRows.filter((r) => r.section === 'overview');
  const specRows = visibleRows.filter((r) => r.section === 'specs');

  return (
    <div
      className="sb-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-xs sm:p-6"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="compare-modal-title"
        className="sb-panel-reveal flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl"
        style={{ borderRadius: 'var(--radius-card)' }}
      >
        {/* Top Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] px-5 py-4 sm:px-6">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--brand-primary-ink)]">
              Side-by-Side Hardware Matrix
            </p>
            <h2
              id="compare-modal-title"
              className="font-display mt-0.5 text-lg font-bold text-[var(--text-primary)] sm:text-xl"
            >
              Product Comparison
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {products.length >= 2 && (
              <button
                type="button"
                onClick={() => setDifferencesOnly((prev) => !prev)}
                aria-pressed={differencesOnly}
                className={`inline-flex h-9 items-center gap-1.5 whitespace-nowrap border px-3 text-xs font-semibold transition-colors ${
                  differencesOnly
                    ? 'border-[var(--brand-primary)] bg-[var(--surface-tint)] text-[var(--on-surface-tint)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]'
                }`}
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                {differencesOnly ? (
                  <Check className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ArrowLeftRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
                )}
                <span>Highlight Differences Only</span>
              </button>
            )}

            {products.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  onClose();
                }}
                className="inline-flex h-9 items-center whitespace-nowrap border border-[var(--border-hairline)] px-3 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                Clear All
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close product comparison"
              className="inline-flex h-9 w-9 items-center justify-center border border-[var(--border-hairline)] text-[var(--text-secondary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]"
              style={{ borderRadius: 'var(--radius-button)' }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {products.length < 2 ? (
          <div className="px-6 py-16 text-center">
            <p className="font-display text-base font-bold text-[var(--text-primary)]">
              Select at least 2 products to compare side-by-side
            </p>
            <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
              Use the Compare toggle on catalog cards to pick up to 4 hardware items.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 inline-flex h-10 items-center px-5 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--on-primary)',
                borderRadius: 'var(--radius-button)',
              }}
            >
              Return to Catalog
            </button>
          </div>
        ) : (
          <div className="flex-1 overflow-auto">
            <table className="w-full min-w-[680px] table-fixed border-collapse text-left">
              <colgroup>
                <col className="w-44 sm:w-52" />
                {products.map((p) => (
                  <col key={`col-${p.sku}`} />
                ))}
              </colgroup>

              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
                  <th
                    scope="col"
                    className="sticky left-0 top-0 z-20 border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 align-bottom"
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      Comparing {products.length} Models
                    </p>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      {differencesOnly
                        ? `${visibleRows.length} differing specs`
                        : `${visibleRows.length} total attributes`}
                    </p>
                  </th>

                  {products.map((product) => {
                    const prices = getDisplayProductPrices(product, currency);
                    return (
                      <th
                        key={product.sku}
                        scope="col"
                        className="sticky top-0 z-10 border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 align-top last:border-r-0"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                            {product.brand}
                          </span>
                          <button
                            type="button"
                            onClick={() => onRemoveProduct(product.sku)}
                            aria-label={`Remove ${product.name} from comparison`}
                            className="inline-flex h-6 w-6 shrink-0 items-center justify-center text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenProduct(product.slug);
                          }}
                          className="mt-2 block w-full text-left group"
                        >
                          <HardwareVisual
                            swapGroup={product.swapGroup}
                            category={product.category}
                            subcategory={product.subcategory}
                            name={product.name}
                            imageUrl={product.imageUrl}
                            className="aspect-[4/3] w-full"
                          />
                          <h3 className="font-display mt-3 line-clamp-2 text-sm font-semibold leading-snug text-[var(--text-primary)] group-hover:text-[var(--brand-primary-ink)]">
                            {product.name}
                          </h3>
                        </button>

                        <div className="mt-2 flex flex-wrap items-baseline gap-2">
                          <span className="font-mono-num text-base font-bold text-[var(--text-primary)]">
                            {formatMoney(prices.effective, currency)}
                          </span>
                          {prices.onSale && (
                            <span className="font-mono-num text-xs text-[var(--text-secondary)] line-through">
                              {formatMoney(prices.base, currency)}
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            onAddStandaloneItem(product);
                            onClose();
                          }}
                          className="mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap px-3 text-xs font-semibold transition-transform active:scale-[0.98]"
                          style={{
                            backgroundColor: 'var(--brand-primary)',
                            color: 'var(--on-primary)',
                            borderRadius: 'var(--radius-button)',
                          }}
                        >
                          <Plus className="h-3.5 w-3.5 shrink-0" />
                          <span>Add to Bag</span>
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody className="divide-y divide-[var(--border-hairline)] text-sm">
                {overviewRows.length > 0 && (
                  <tr className="bg-[var(--bg-surface-muted)]/60">
                    <th
                      colSpan={products.length + 1}
                      scope="colgroup"
                      className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--brand-primary-ink)]"
                    >
                      Commercial Overview
                    </th>
                  </tr>
                )}

                {overviewRows.map((row) => (
                  <tr key={row.id} className="transition-colors hover:bg-[var(--bg-surface-muted)]/35">
                    <th
                      scope="row"
                      className="sticky left-0 z-10 border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 text-xs font-semibold text-[var(--text-secondary)]"
                    >
                      {row.label}
                    </th>
                    {row.values.map((val, idx) => (
                      <td
                        key={`${row.id}-${products[idx].sku}`}
                        className={`border-r border-[var(--border-hairline)] px-4 py-3 text-xs font-medium last:border-r-0 sm:text-[13px] ${
                          val.muted ? 'text-[var(--text-secondary)]/60' : 'text-[var(--text-primary)]'
                        } ${val.mono ? 'font-mono-num' : ''}`}
                      >
                        {val.text}
                      </td>
                    ))}
                  </tr>
                ))}

                {specRows.length > 0 && (
                  <tr className="bg-[var(--bg-surface-muted)]/60">
                    <th
                      colSpan={products.length + 1}
                      scope="colgroup"
                      className="px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--brand-primary-ink)]"
                    >
                      Technical Specifications
                    </th>
                  </tr>
                )}

                {specRows.map((row) => (
                  <tr key={row.id} className="transition-colors hover:bg-[var(--bg-surface-muted)]/35">
                    <th
                      scope="row"
                      className="sticky left-0 z-10 border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 text-xs font-semibold text-[var(--text-secondary)]"
                    >
                      {row.label}
                    </th>
                    {row.values.map((val, idx) => (
                      <td
                        key={`${row.id}-${products[idx].sku}`}
                        className={`border-r border-[var(--border-hairline)] px-4 py-3 text-xs font-medium last:border-r-0 sm:text-[13px] ${
                          val.muted ? 'text-[var(--text-secondary)]/60' : 'text-[var(--text-primary)]'
                        } ${val.mono ? 'font-mono-num' : ''}`}
                      >
                        {val.text}
                      </td>
                    ))}
                  </tr>
                ))}

                {visibleRows.length === 0 && (
                  <tr>
                    <td
                      colSpan={products.length + 1}
                      className="px-6 py-10 text-center text-sm text-[var(--text-secondary)]"
                    >
                      All displayed specifications match across these models. Turn off{' '}
                      <span className="font-semibold text-[var(--text-primary)]">
                        Highlight Differences Only
                      </span>{' '}
                      to inspect every shared attribute.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
