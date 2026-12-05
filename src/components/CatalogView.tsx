import React from 'react';
import { ArrowRight, Plus, Search, Tag } from 'lucide-react';
import type { CategorySummary, CurrencyCode, CurrencyConfig, Product } from '../types';
import { apiRequest } from '../lib/api';
import { formatMoney, getDisplayProductPrices } from '../lib/currency';
import { HardwareVisual } from './HardwareVisual';

interface CatalogViewProps {
  currency: CurrencyConfig;
  currencies?: CurrencyConfig[];
  onSelectCurrency?: (code: CurrencyCode) => void;
  initialCategorySlug?: string;
  onOpenProduct: (slug: string) => void;
  onAddStandaloneItem: (product: Product) => void;
}

export const CatalogView: React.FC<CatalogViewProps> = ({
  currency,
  currencies = [],
  onSelectCurrency,
  initialCategorySlug = '',
  onOpenProduct,
  onAddStandaloneItem,
}) => {
  const [products, setProducts] = React.useState<Product[]>([]);
  const [categories, setCategories] = React.useState<CategorySummary[]>([]);
  const [selectedCategory, setSelectedCategory] = React.useState(initialCategorySlug);
  const [selectedSubcategory, setSelectedSubcategory] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [dealsOnly, setDealsOnly] = React.useState(false);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    setSelectedCategory(initialCategorySlug);
    setSelectedSubcategory('');
  }, [initialCategorySlug]);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (selectedCategory) params.set('category', selectedCategory);
    if (selectedSubcategory) params.set('subcategory', selectedSubcategory);
    if (search.trim()) params.set('search', search.trim());
    if (dealsOnly) params.set('deals', 'true');

    apiRequest<{ products: Product[]; categories: CategorySummary[] }>(
      `/api/catalog/products?${params.toString()}`
    )
      .then((res) => {
        if (!active) return;
        setProducts(res.products);
        setCategories(res.categories);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedCategory, selectedSubcategory, search, dealsOnly]);

  const activeCategoryObj = categories.find((c) => c.slug === selectedCategory);

  return (
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--brand-primary)]">
            Full Hardware Catalog · 7 Categories
          </p>
          <h2 className="font-display mt-1 text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
            Standalone PCs, Monitors, Peripherals &amp; Mobile Gear
          </h2>
        </div>

        {/* Search Input + Active Currency Dropdown */}
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SKUs, monitors, laptops..."
              aria-label="Search catalog products"
              className="h-11 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-9 pr-3 text-sm text-[var(--text-primary)]"
              style={{ borderRadius: 'var(--radius-button)' }}
            />
          </div>

          {currencies.length > 0 && onSelectCurrency && (
            <select
              value={currency.code}
              onChange={(e) => onSelectCurrency(e.target.value as CurrencyCode)}
              aria-label="Catalog display currency"
              className="font-mono-num h-11 shrink-0 cursor-pointer border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--brand-primary)]"
              style={{ borderRadius: 'var(--radius-button)' }}
            >
              {(currencies.some((c) => c.isActive)
                ? currencies.filter((c) => c.isActive)
                : currencies
              ).map((cur) => (
                <option key={cur.code} value={cur.code}>
                  {cur.code} ({cur.symbol})
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Category & Deals Filter Bar (Single-row scroll on mobile, wrapped on desktop) */}
      <div className="-mx-4 mt-5 flex items-center gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:mt-6 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
        <button
          type="button"
          onClick={() => {
            setSelectedCategory('');
            setSelectedSubcategory('');
          }}
          className={`h-9 shrink-0 whitespace-nowrap border px-3.5 text-xs font-semibold transition-colors ${
            selectedCategory === ''
              ? 'border-transparent'
              : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]'
          }`}
          style={
            selectedCategory === ''
              ? {
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--on-primary)',
                  borderRadius: 'var(--radius-button)',
                }
              : { borderRadius: 'var(--radius-button)' }
          }
        >
          All Categories
        </button>

        {categories.map((cat) => {
          const active = selectedCategory === cat.slug;
          return (
            <button
              key={cat.slug}
              type="button"
              onClick={() => {
                setSelectedCategory(cat.slug);
                setSelectedSubcategory('');
              }}
              className={`h-9 shrink-0 whitespace-nowrap border px-3.5 text-xs font-semibold transition-colors ${
                active
                  ? 'border-transparent'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]'
              }`}
              style={
                active
                  ? {
                      backgroundColor: 'var(--brand-primary)',
                      color: 'var(--on-primary)',
                      borderRadius: 'var(--radius-button)',
                    }
                  : { borderRadius: 'var(--radius-button)' }
              }
            >
              {cat.name} ({cat.productCount})
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setDealsOnly((prev) => !prev)}
          className={`inline-flex h-9 shrink-0 whitespace-nowrap items-center gap-1.5 border px-3.5 text-xs font-semibold transition-colors ${
            dealsOnly
              ? 'border-transparent bg-amber-600 text-white'
              : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-amber-600'
          }`}
          style={{ borderRadius: 'var(--radius-button)' }}
        >
          <Tag className="h-3.5 w-3.5" />
          Storefront Sales Only
        </button>
      </div>

      {/* Subcategory Filters when a category is chosen */}
      {activeCategoryObj && activeCategoryObj.subcategories.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[var(--text-secondary)]">Subcategory:</span>
          <button
            type="button"
            onClick={() => setSelectedSubcategory('')}
            className={`h-8 border px-3 text-xs font-medium ${
              selectedSubcategory === ''
                ? 'border-[var(--brand-primary)] text-[var(--brand-primary)]'
                : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'
            }`}
            style={{ borderRadius: 'var(--radius-button)' }}
          >
            All
          </button>
          {activeCategoryObj.subcategories.map((sub) => (
            <button
              key={sub}
              type="button"
              onClick={() => setSelectedSubcategory(sub)}
              className={`h-8 border px-3 text-xs font-medium ${
                selectedSubcategory === sub
                  ? 'border-[var(--brand-primary)] text-[var(--brand-primary)]'
                  : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'
              }`}
              style={{ borderRadius: 'var(--radius-button)' }}
            >
              {sub}
            </button>
          ))}
        </div>
      )}

      {/* Product Grid */}
      {loading ? (
        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-72 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 opacity-60"
              style={{ borderRadius: 'var(--radius-card)' }}
            />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div
          className="mt-8 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center"
          style={{ borderRadius: 'var(--radius-card)' }}
        >
          <p className="font-display text-base font-bold text-[var(--text-primary)]">
            No matching hardware found
          </p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Try clearing a filter or searching by category (e.g., Monitor, Laptop, UPS, Mouse).
          </p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((product) => {
            const prices = getDisplayProductPrices(product, currency);
            return (
              <article
                key={product.sku}
                className="sb-card-hover flex flex-col justify-between border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
                style={{ borderRadius: 'var(--radius-card)' }}
              >
                <div>
                  <button
                    type="button"
                    onClick={() => onOpenProduct(product.slug)}
                    className="block w-full text-left"
                  >
                    <HardwareVisual
                      swapGroup={product.swapGroup}
                      category={product.category}
                      className="h-36 w-full"
                    />
                  </button>

                  <div className="mt-3 flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
                    <span className="truncate">{product.subcategory}</span>
                    <span className="font-mono-num shrink-0">{product.sku}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenProduct(product.slug)}
                    className="mt-1 block text-left"
                  >
                    <h3 className="font-display line-clamp-2 text-sm font-bold text-[var(--text-primary)] hover:text-[var(--brand-primary)]">
                      {product.name}
                    </h3>
                  </button>

                  <p className="mt-1.5 line-clamp-1 text-xs text-[var(--text-secondary)]">
                    {product.keySpecs.slice(0, 2).join(' · ')}
                  </p>

                  {prices.onSale && (
                    <p className="mt-2 text-xs font-semibold text-amber-600">
                      Storefront Sale · {product.saleBadgeText || 'Limited Offer'}
                    </p>
                  )}
                </div>

                <div className="mt-4 border-t border-[var(--border-hairline)] pt-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <span className="font-mono-num text-base font-bold text-[var(--text-primary)]">
                        {formatMoney(prices.effective, currency)}
                      </span>
                      {prices.onSale && (
                        <span className="font-mono-num ml-2 text-xs text-[var(--text-secondary)] line-through">
                          {formatMoney(prices.base, currency)}
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-[var(--text-secondary)]">
                      {product.relatedAddOnSkus.length} add-ons
                    </span>
                  </div>

                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onAddStandaloneItem(product)}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 text-xs font-semibold transition-transform active:scale-[0.98]"
                      style={{
                        backgroundColor: 'var(--brand-primary)',
                        color: 'var(--on-primary)',
                        borderRadius: 'var(--radius-button)',
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add to Bag
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenProduct(product.slug)}
                      className="inline-flex h-9 items-center justify-center border border-[var(--border-hairline)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
                      style={{ borderRadius: 'var(--radius-button)' }}
                      aria-label={`View details for ${product.name}`}
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
