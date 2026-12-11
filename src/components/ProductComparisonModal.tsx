import React from 'react';
import { ArrowLeftRight, ArrowUp, Check, ExternalLink, Plus, X } from 'lucide-react';
import type { CurrencyConfig, Product } from '../types';
import { formatMoney, getDisplayProductPrices } from '../lib/currency';
import { buildTechnicalSpecBreakdown } from '../lib/productSpecs';
import { useFocusTrap } from './AccessibleModal';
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

function shortenModelName(name: string): string {
  const withoutParens = name.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  return withoutParens || name;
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
      allEqual: products.every(
        (p) => (p.stockQty > 0 ? p.stockQty : 0) === (products[0].stockQty > 0 ? products[0].stockQty : 0)
      ),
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
  const [showBackToTop, setShowBackToTop] = React.useState(false);
  const modalRef = React.useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = React.useRef<HTMLDivElement | null>(null);

  useFocusTrap({
    isOpen,
    containerRef: modalRef,
    onClose,
  });

  React.useEffect(() => {
    if (!isOpen || products.length < 2) {
      setDifferencesOnly(false);
      setShowBackToTop(false);
    }
  }, [isOpen, products.length]);

  React.useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || !isOpen) return;
    const handleScroll = () => {
      setShowBackToTop(el.scrollTop > 160);
    };
    handleScroll();
    el.addEventListener('scroll', handleScroll, { passive: true });
    return () => el.removeEventListener('scroll', handleScroll);
  }, [isOpen, products.length]);

  if (!isOpen) return null;

  const matrixRows = buildComparisonMatrix(products, currency);
  const diffCount = matrixRows.filter((r) => !r.allEqual).length;
  const visibleRows = differencesOnly ? matrixRows.filter((r) => !r.allEqual) : matrixRows;
  const overviewRows = visibleRows.filter((r) => r.section === 'overview');
  const specRows = visibleRows.filter((r) => r.section === 'specs');

  const desktopTableMinWidthClass =
    products.length >= 4
      ? 'min-w-[920px]'
      : products.length === 3
        ? 'min-w-[780px]'
        : 'min-w-[640px]';

  const renderSectionCardsMobile = (title: string, rows: ComparisonMatrixRow[]) => {
    if (rows.length === 0) return null;
    return (
      <section aria-label={title} className="space-y-2.5">
        <h3 className="px-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--brand-primary-ink)]">
          {title}
        </h3>
        <div className="space-y-2.5">
          {rows.map((row) => (
            <div
              key={`mobile-${row.id}`}
              className={`border px-3.5 py-3 ${
                !row.allEqual && products.length >= 2
                  ? 'border-[var(--brand-primary)]/40 bg-[var(--surface-tint)]/20'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-surface)]'
              }`}
              style={{ borderRadius: 'var(--radius-card)' }}
            >
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2">
                <span className="text-xs font-bold text-[var(--text-primary)]">{row.label}</span>
                {!row.allEqual && products.length >= 2 && (
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--brand-primary-ink)]">
                    Differs
                  </span>
                )}
              </div>

              <div className="mt-2 divide-y divide-[var(--border-hairline)]/70">
                {row.values.map((val, idx) => {
                  const p = products[idx];
                  return (
                    <div
                      key={`mobile-${row.id}-${p.sku}`}
                      className="flex items-baseline justify-between gap-3 py-2 first:pt-0.5 last:pb-0"
                    >
                      <span className="min-w-0 shrink-0 text-[11px] font-semibold text-[var(--text-secondary)]">
                        <span className="font-mono-num mr-1 text-[var(--brand-primary-ink)]">
                          #{idx + 1}
                        </span>
                        {p.brand}
                      </span>
                      <span
                        className={`min-w-0 text-right text-xs font-medium break-words ${
                          val.muted ? 'text-[var(--text-secondary)]/60' : 'text-[var(--text-primary)]'
                        } ${val.mono ? 'font-mono-num' : ''}`}
                      >
                        {val.text}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  };

  return (
    <div
      className="sb-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-2 backdrop-blur-xs sm:p-5"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="compare-modal-title"
        className="sb-panel-reveal relative flex max-h-[92dvh] w-full max-w-6xl flex-col overflow-hidden border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl sm:max-h-[90vh]"
        style={{ borderRadius: 'var(--radius-card)' }}
      >
        {/* Top Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--border-hairline)] px-4 py-3 sm:gap-4 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--brand-primary-ink)] sm:text-[11px]">
              Side-by-Side Hardware Matrix
            </p>
            <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h2
                id="compare-modal-title"
                className="font-display text-base font-bold text-[var(--text-primary)] sm:text-xl"
              >
                Product Comparison
              </h2>
              {products.length >= 2 && (
                <span className="font-mono-num text-xs text-[var(--text-secondary)]">
                  {products.length} models · {diffCount} differing
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {products.length >= 2 && (
              <button
                type="button"
                onClick={() => setDifferencesOnly((prev) => !prev)}
                aria-pressed={differencesOnly}
                className={`inline-flex h-10 items-center gap-1.5 whitespace-nowrap border px-3 text-xs font-semibold transition-colors sm:h-11 sm:px-3.5 ${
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
                <span>Differences Only ({diffCount})</span>
              </button>
            )}

            {products.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  onClose();
                }}
                className="inline-flex h-10 items-center whitespace-nowrap border border-[var(--border-hairline)] px-3 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] sm:h-11 sm:px-3.5"
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                Clear All
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close product comparison"
              className="inline-flex h-10 w-10 items-center justify-center border border-[var(--border-hairline)] text-[var(--text-secondary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)] sm:h-11 sm:w-11"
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
              className="mt-5 inline-flex h-11 items-center px-5 text-xs font-semibold"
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
          <div ref={scrollContainerRef} className="relative flex-1 overflow-auto overscroll-contain">
            {/* Desktop / Tablet Side-by-Side Table */}
            <div className="hidden md:block">
              <table className={`w-full ${desktopTableMinWidthClass} table-fixed border-separate border-spacing-0 text-left`}>
                <colgroup>
                  <col className="w-44 lg:w-52" />
                  {products.map((p) => (
                    <col key={`col-${p.sku}`} />
                  ))}
                </colgroup>

                {/* Slim Sticky Column Bar (~56px tall so tbody specs are always unobstructed) */}
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-xs">
                    <th
                      scope="col"
                      className="sticky left-0 top-0 z-30 border-b border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5 align-middle"
                    >
                      <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                        Attribute
                      </p>
                      <p className="font-mono-num mt-0.5 text-[11px] text-[var(--brand-primary-ink)]">
                        {visibleRows.length} {differencesOnly ? 'differing' : 'rows'}
                      </p>
                    </th>

                    {products.map((product) => {
                      const prices = getDisplayProductPrices(product, currency);
                      const shortTitle = shortenModelName(product.name);
                      return (
                        <th
                          key={product.sku}
                          scope="col"
                          className="sticky top-0 z-20 border-b border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5 align-middle last:border-r-0"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenProduct(product.slug);
                              }}
                              className="min-w-0 flex-1 text-left group"
                              title={product.name}
                            >
                              <p className="truncate text-xs font-bold text-[var(--text-primary)] group-hover:text-[var(--brand-primary-ink)]">
                                {shortTitle}
                              </p>
                              <p className="font-mono-num mt-0.5 text-xs font-semibold text-[var(--brand-primary-ink)]">
                                {formatMoney(prices.effective, currency)}
                              </p>
                            </button>

                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onAddStandaloneItem(product);
                                  onClose();
                                }}
                                aria-label={`Add ${product.name} to bag`}
                                className="inline-flex h-8 items-center gap-1 px-2.5 text-[11px] font-semibold transition-transform active:scale-[0.98]"
                                style={{
                                  backgroundColor: 'var(--brand-primary)',
                                  color: 'var(--on-primary)',
                                  borderRadius: 'var(--radius-button)',
                                }}
                              >
                                <Plus className="h-3 w-3 shrink-0" />
                                <span>Bag</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onRemoveProduct(product.sku)}
                                aria-label={`Remove ${product.name} from comparison`}
                                className="inline-flex h-8 w-8 items-center justify-center border border-transparent text-[var(--text-secondary)] transition-colors hover:border-[var(--border-hairline)] hover:text-[var(--text-primary)]"
                                style={{ borderRadius: 'var(--radius-button)' }}
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>

                <tbody className="text-sm">
                  {/* Scrollable Preview Row (scrolls out of view so specs get full height) */}
                  <tr className="bg-[var(--bg-canvas)]/40">
                    <th
                      scope="row"
                      className="sticky left-0 z-10 border-b border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 align-middle text-xs font-semibold text-[var(--text-secondary)]"
                    >
                      Model Preview
                    </th>
                    {products.map((product) => {
                      const prices = getDisplayProductPrices(product, currency);
                      return (
                        <td
                          key={`preview-${product.sku}`}
                          className="border-b border-r border-[var(--border-hairline)] px-4 py-3 align-top last:border-r-0"
                        >
                          <div className="flex items-start gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenProduct(product.slug);
                              }}
                              className="shrink-0 group"
                              aria-label={`Inspect ${product.name}`}
                            >
                              <HardwareVisual
                                swapGroup={product.swapGroup}
                                category={product.category}
                                subcategory={product.subcategory}
                                name={product.name}
                                imageUrl={product.imageUrl}
                                className="h-20 w-24 shrink-0"
                              />
                            </button>

                            <div className="min-w-0 flex-1">
                              <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                                {product.brand}
                              </p>
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onOpenProduct(product.slug);
                                }}
                                className="mt-0.5 block text-left text-xs font-semibold leading-snug text-[var(--text-primary)] hover:text-[var(--brand-primary-ink)] line-clamp-2"
                              >
                                {product.name}
                              </button>
                              <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
                                <span className="font-mono-num text-sm font-bold text-[var(--text-primary)]">
                                  {formatMoney(prices.effective, currency)}
                                </span>
                                {prices.onSale && (
                                  <span className="font-mono-num text-[11px] text-[var(--text-secondary)] line-through">
                                    {formatMoney(prices.base, currency)}
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onOpenProduct(product.slug);
                                }}
                                className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--brand-primary-ink)] hover:underline"
                              >
                                <span>Full product page</span>
                                <ExternalLink className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        </td>
                      );
                    })}
                  </tr>

                  {overviewRows.length > 0 && (
                    <tr className="bg-[var(--bg-surface-muted)]/60">
                      <th
                        colSpan={products.length + 1}
                        scope="colgroup"
                        className="border-b border-[var(--border-hairline)] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--brand-primary-ink)]"
                      >
                        <span className="sticky left-4 inline-block">Commercial Overview</span>
                      </th>
                    </tr>
                  )}

                  {overviewRows.map((row) => (
                    <tr
                      key={row.id}
                      className={`transition-colors hover:bg-[var(--bg-surface-muted)]/35 ${
                        !row.allEqual && products.length >= 2 ? 'bg-[var(--surface-tint)]/15' : ''
                      }`}
                    >
                      <th
                        scope="row"
                        className="sticky left-0 z-10 border-b border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 text-xs font-semibold text-[var(--text-secondary)]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span>{row.label}</span>
                          {!row.allEqual && products.length >= 2 && (
                            <span
                              className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--brand-primary)]"
                              title="Differs across compared models"
                              aria-label="Differs"
                            />
                          )}
                        </div>
                      </th>
                      {row.values.map((val, idx) => (
                        <td
                          key={`${row.id}-${products[idx].sku}`}
                          className={`border-b border-r border-[var(--border-hairline)] px-4 py-3 text-xs font-medium last:border-r-0 sm:text-[13px] ${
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
                        className="border-b border-[var(--border-hairline)] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--brand-primary-ink)]"
                      >
                        <span className="sticky left-4 inline-block">Technical Specifications</span>
                      </th>
                    </tr>
                  )}

                  {specRows.map((row) => (
                    <tr
                      key={row.id}
                      className={`transition-colors hover:bg-[var(--bg-surface-muted)]/35 ${
                        !row.allEqual && products.length >= 2 ? 'bg-[var(--surface-tint)]/15' : ''
                      }`}
                    >
                      <th
                        scope="row"
                        className="sticky left-0 z-10 border-b border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 text-xs font-semibold text-[var(--text-secondary)]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span>{row.label}</span>
                          {!row.allEqual && products.length >= 2 && (
                            <span
                              className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--brand-primary)]"
                              title="Differs across compared models"
                              aria-label="Differs"
                            />
                          )}
                        </div>
                      </th>
                      {row.values.map((val, idx) => (
                        <td
                          key={`${row.id}-${products[idx].sku}`}
                          className={`border-b border-r border-[var(--border-hairline)] px-4 py-3 text-xs font-medium last:border-r-0 sm:text-[13px] ${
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
                          Differences Only
                        </span>{' '}
                        to inspect every shared attribute.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Vertical Attribute Comparison View (< md) */}
            <div className="md:hidden">
              {/* Sticky Compact Model Legend Strip */}
              <div className="sticky top-0 z-20 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 px-3 py-2 backdrop-blur-md">
                <div className="grid grid-cols-2 gap-1.5">
                  {products.map((product, idx) => {
                    const price = getDisplayProductPrices(product, currency).effective;
                    return (
                      <div
                        key={`legend-${product.sku}`}
                        className="flex items-center justify-between gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/70 px-2 py-1 text-[11px]"
                        style={{ borderRadius: 'var(--radius-button)' }}
                      >
                        <span className="min-w-0 truncate font-semibold text-[var(--text-primary)]">
                          <span className="font-mono-num mr-1 text-[var(--brand-primary-ink)]">
                            #{idx + 1}
                          </span>
                          {shortenModelName(product.name)}
                        </span>
                        <span className="font-mono-num shrink-0 font-bold text-[var(--text-primary)]">
                          {formatMoney(price, currency)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Scrollable Model Summary Cards */}
              <div className="space-y-4 px-3 py-3.5">
                <div className="space-y-2">
                  {products.map((product, idx) => {
                    const prices = getDisplayProductPrices(product, currency);
                    return (
                      <div
                        key={`mobile-card-${product.sku}`}
                        className="flex items-center gap-3 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5"
                        style={{ borderRadius: 'var(--radius-card)' }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenProduct(product.slug);
                          }}
                          className="shrink-0"
                          aria-label={`Inspect ${product.name}`}
                        >
                          <HardwareVisual
                            swapGroup={product.swapGroup}
                            category={product.category}
                            subcategory={product.subcategory}
                            name={product.name}
                            imageUrl={product.imageUrl}
                            className="h-16 w-16 shrink-0"
                          />
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                            <span className="font-mono-num text-[var(--brand-primary-ink)]">
                              #{idx + 1}
                            </span>
                            <span>{product.brand}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenProduct(product.slug);
                            }}
                            className="mt-0.5 block text-left text-xs font-semibold leading-snug text-[var(--text-primary)] line-clamp-2"
                          >
                            {product.name}
                          </button>
                          <p className="font-mono-num mt-1 text-xs font-bold text-[var(--text-primary)]">
                            {formatMoney(prices.effective, currency)}
                          </p>
                        </div>

                        <div className="flex shrink-0 flex-col items-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onRemoveProduct(product.sku)}
                            aria-label={`Remove ${product.name} from comparison`}
                            className="inline-flex h-9 w-9 items-center justify-center border border-[var(--border-hairline)] text-[var(--text-secondary)]"
                            style={{ borderRadius: 'var(--radius-button)' }}
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onAddStandaloneItem(product);
                              onClose();
                            }}
                            className="inline-flex h-9 items-center gap-1 px-2.5 text-[11px] font-semibold"
                            style={{
                              backgroundColor: 'var(--brand-primary)',
                              color: 'var(--on-primary)',
                              borderRadius: 'var(--radius-button)',
                            }}
                          >
                            <Plus className="h-3 w-3 shrink-0" />
                            <span>Bag</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {renderSectionCardsMobile('Commercial Overview', overviewRows)}
                {renderSectionCardsMobile('Technical Specifications', specRows)}

                {visibleRows.length === 0 && (
                  <div
                    className="border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/40 px-4 py-8 text-center text-xs text-[var(--text-secondary)]"
                    style={{ borderRadius: 'var(--radius-card)' }}
                  >
                    All displayed specifications match across these models. Turn off{' '}
                    <span className="font-semibold text-[var(--text-primary)]">
                      Differences Only
                    </span>{' '}
                    to inspect every shared attribute.
                  </div>
                )}
              </div>
            </div>

            {showBackToTop && (
              <div className="pointer-events-none sticky bottom-3 z-30 flex justify-end px-4 pb-1">
                <button
                  type="button"
                  onClick={() => scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
                  className="pointer-events-auto inline-flex h-9 items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 px-3 text-xs font-semibold text-[var(--text-primary)] shadow-md backdrop-blur-md hover:border-[var(--brand-primary)]"
                  style={{ borderRadius: 'var(--radius-button)' }}
                  aria-label="Scroll back to top of comparison"
                >
                  <ArrowUp className="h-3.5 w-3.5 text-[var(--brand-primary-ink)]" />
                  <span>Top</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
