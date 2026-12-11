import React from 'react';
import { ArrowRight, Layers, Plus, Search, SlidersHorizontal, Tag, X } from 'lucide-react';
import type { CategorySummary, CurrencyConfig, CustomBuild, Product } from '../types';
import { apiRequest } from '../lib/api';
import { formatMoney, getDisplayProductPrices } from '../lib/currency';
import { getPersonaProfile } from '../lib/personaProfiles';
import { HardwareVisual } from './HardwareVisual';

interface CatalogViewProps {
  currency: CurrencyConfig;
  builds?: CustomBuild[];
  initialCategorySlug?: string;
  initialBuildName?: string;
  initialDealsOnly?: boolean;
  isStandalonePage?: boolean;
  onOpenProduct: (slug: string) => void;
  onAddStandaloneItem: (product: Product) => void;
  onLaunchBuildSlug?: (slug: string) => void;
}

type SortMode = 'featured' | 'price-asc' | 'price-desc' | 'stock-desc';

export const CatalogView: React.FC<CatalogViewProps> = ({
  currency,
  builds = [],
  initialCategorySlug = '',
  initialBuildName = '',
  initialDealsOnly = false,
  isStandalonePage = false,
  onOpenProduct,
  onAddStandaloneItem,
  onLaunchBuildSlug,
}) => {
  const [products, setProducts] = React.useState<Product[]>([]);
  const [categories, setCategories] = React.useState<CategorySummary[]>([]);
  const [availableBrands, setAvailableBrands] = React.useState<string[]>([]);
  const [availableSpecs, setAvailableSpecs] = React.useState<string[]>([]);

  const [selectedCategory, setSelectedCategory] = React.useState(initialCategorySlug);
  const [selectedSubcategory, setSelectedSubcategory] = React.useState('');
  const [selectedBuildName, setSelectedBuildName] = React.useState(initialBuildName);
  const [selectedBrand, setSelectedBrand] = React.useState('');
  const [selectedSpec, setSelectedSpec] = React.useState('');
  const [minPriceUsd, setMinPriceUsd] = React.useState('');
  const [maxPriceUsd, setMaxPriceUsd] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [dealsOnly, setDealsOnly] = React.useState(initialDealsOnly);
  const [inStockOnly, setInStockOnly] = React.useState(false);
  const [sortMode, setSortMode] = React.useState<SortMode>('featured');
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    setSelectedCategory(initialCategorySlug);
    setSelectedSubcategory('');
  }, [initialCategorySlug]);

  React.useEffect(() => {
    setSelectedBuildName(initialBuildName);
  }, [initialBuildName]);

  React.useEffect(() => {
    setDealsOnly(initialDealsOnly);
  }, [initialDealsOnly]);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (selectedCategory) params.set('category', selectedCategory);
    if (selectedSubcategory) params.set('subcategory', selectedSubcategory);
    if (selectedBuildName) params.set('build', selectedBuildName);
    if (selectedBrand) params.set('brand', selectedBrand);
    if (selectedSpec) params.set('spec', selectedSpec);
    if (minPriceUsd.trim()) params.set('minPriceUsd', minPriceUsd.trim());
    if (maxPriceUsd.trim()) params.set('maxPriceUsd', maxPriceUsd.trim());
    if (search.trim()) params.set('search', search.trim());
    if (dealsOnly) params.set('deals', 'true');
    if (inStockOnly) params.set('inStock', 'true');

    apiRequest<{
      products: Product[];
      categories: CategorySummary[];
      brands?: string[];
      specFacets?: string[];
    }>(`/api/catalog/products?${params.toString()}`)
      .then((res) => {
        if (!active) return;
        setProducts(res.products);
        setCategories(res.categories);
        if (Array.isArray(res.brands)) setAvailableBrands(res.brands);
        if (Array.isArray(res.specFacets)) setAvailableSpecs(res.specFacets);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    selectedCategory,
    selectedSubcategory,
    selectedBuildName,
    selectedBrand,
    selectedSpec,
    minPriceUsd,
    maxPriceUsd,
    search,
    dealsOnly,
    inStockOnly,
  ]);

  const sortedProducts = React.useMemo(() => {
    if (sortMode === 'featured') return products;
    const copy = [...products];
    if (sortMode === 'price-asc') {
      copy.sort(
        (a, b) =>
          getDisplayProductPrices(a, currency).effective -
          getDisplayProductPrices(b, currency).effective
      );
    } else if (sortMode === 'price-desc') {
      copy.sort(
        (a, b) =>
          getDisplayProductPrices(b, currency).effective -
          getDisplayProductPrices(a, currency).effective
      );
    } else if (sortMode === 'stock-desc') {
      copy.sort((a, b) => b.stockQty - a.stockQty);
    }
    return copy;
  }, [products, sortMode, currency]);

  const activeCategoryObj = categories.find((c) => c.slug === selectedCategory);
  const activeBuildObj = builds.find(
    (b) => b.name.toLowerCase() === selectedBuildName.toLowerCase() || b.slug === selectedBuildName.toLowerCase()
  );
  const activeFilterCount =
    (selectedCategory ? 1 : 0) +
    (selectedSubcategory ? 1 : 0) +
    (selectedBuildName ? 1 : 0) +
    (selectedBrand ? 1 : 0) +
    (selectedSpec ? 1 : 0) +
    (minPriceUsd.trim() ? 1 : 0) +
    (maxPriceUsd.trim() ? 1 : 0) +
    (dealsOnly ? 1 : 0) +
    (inStockOnly ? 1 : 0);

  const clearAllFilters = () => {
    setSelectedCategory('');
    setSelectedSubcategory('');
    setSelectedBuildName('');
    setSelectedBrand('');
    setSelectedSpec('');
    setMinPriceUsd('');
    setMaxPriceUsd('');
    setSearch('');
    setDealsOnly(false);
    setInStockOnly(false);
  };

  const HeadingTag = isStandalonePage ? 'h1' : 'h2';

  return (
    <section className="sb-section-rhythm mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      {/* Clean Quiet Catalog Header & Controls */}
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-6 lg:flex-row lg:items-end">
        <div>
          <HeadingTag className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
            {activeCategoryObj
              ? activeCategoryObj.name
              : activeBuildObj
                ? `Used in ${activeBuildObj.name}`
                : dealsOnly
                  ? 'Storefront Hardware Sales'
                  : 'Hardware Catalog'}
          </HeadingTag>
          <p className="mt-1.5 text-xs text-[var(--text-secondary)] sm:text-sm">
            <span className="font-mono-num font-medium text-[var(--text-primary)]">
              {loading ? 'Loading...' : `${sortedProducts.length} items`}
            </span>
            {activeBuildObj && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="font-medium text-[var(--brand-primary-ink)]">{activeBuildObj.name}</span>
              </>
            )}
            {activeCategoryObj && (
              <>
                <span aria-hidden="true"> · </span>
                <span>{activeCategoryObj.name}</span>
              </>
            )}
            {selectedSubcategory && (
              <>
                <span aria-hidden="true"> · </span>
                <span>{selectedSubcategory}</span>
              </>
            )}
            {selectedBrand && (
              <>
                <span aria-hidden="true"> · </span>
                <span>{selectedBrand}</span>
              </>
            )}
            {selectedSpec && (
              <>
                <span aria-hidden="true"> · </span>
                <span>{selectedSpec}</span>
              </>
            )}
            {dealsOnly && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="font-semibold" style={{ color: 'var(--status-sale-ink)' }}>
                  Storefront Sales
                </span>
              </>
            )}
            {activeFilterCount > 0 && (
              <>
                <span aria-hidden="true"> · </span>
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="font-semibold text-[var(--brand-primary-ink)] underline-offset-4 hover:underline"
                >
                  Clear filters
                </button>
              </>
            )}
          </p>
        </div>

        {/* Search + Sort + On-Demand Filters Trigger */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1 sm:w-64 sm:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search hardware..."
              aria-label="Search catalog products"
              className="h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-9 pr-3 text-sm text-[var(--text-primary)] outline-none transition-colors focus:border-[var(--brand-primary)]"
              style={{ borderRadius: 'var(--radius-button)' }}
            />
          </div>

          <label htmlFor="catalog-sort-select" className="sr-only">
            Sort catalog items
          </label>
          <select
            id="catalog-sort-select"
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            className="h-10 cursor-pointer border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] outline-none transition-colors hover:border-[var(--brand-primary)] focus:border-[var(--brand-primary)]"
            style={{ borderRadius: 'var(--radius-button)' }}
            aria-label="Sort catalog"
          >
            <option value="featured">Featured</option>
            <option value="price-asc">Price: Low to High</option>
            <option value="price-desc">Price: High to Low</option>
            <option value="stock-desc">Highest Stock</option>
          </select>

          <button
            type="button"
            onClick={() => setFiltersOpen((prev) => !prev)}
            aria-expanded={filtersOpen}
            aria-controls="catalog-filter-drawer"
            className={`inline-flex h-10 shrink-0 items-center gap-2 border px-3.5 text-xs font-semibold transition-colors ${
              filtersOpen || activeFilterCount > 0
                ? 'border-[var(--brand-primary)] bg-[var(--surface-tint)] text-[var(--on-surface-tint)]'
                : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]'
            }`}
            style={{ borderRadius: 'var(--radius-button)' }}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="font-mono-num">({activeFilterCount})</span>
            )}
          </button>
        </div>
      </div>

      {/* Persona-Aware Quick Strip (Phase 2.1) */}
      {builds.length > 0 && (
        <div className="mt-4 space-y-3">
          <div
            className="flex items-center gap-2 overflow-x-auto pb-1"
            role="group"
            aria-label="Filter hardware by build persona"
          >
            <button
              type="button"
              onClick={() => setSelectedBuildName('')}
              className={`inline-flex h-8 shrink-0 items-center whitespace-nowrap border px-3 text-xs font-semibold transition-colors ${
                selectedBuildName === ''
                  ? 'border-[var(--brand-primary)] bg-[var(--surface-tint)] text-[var(--on-surface-tint)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]'
              }`}
              style={{ borderRadius: 'var(--radius-button)' }}
            >
              All Setups
            </button>
            {builds.map((b) => {
              const active = selectedBuildName.toLowerCase() === b.name.toLowerCase();
              const persona = getPersonaProfile(b.slug, b.name);
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSelectedBuildName((prev) => (prev.toLowerCase() === b.name.toLowerCase() ? '' : b.name))}
                  className={`inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap border px-3 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]'
                  }`}
                  style={{
                    borderRadius: 'var(--radius-button)',
                    borderColor: active ? persona.accentColor : undefined,
                  }}
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: persona.accentColor }}
                    aria-hidden="true"
                  />
                  <span>Used in {b.name}</span>
                </button>
              );
            })}
          </div>

          {activeBuildObj && onLaunchBuildSlug && (
            <div
              className="sb-command-panel flex flex-col justify-between gap-3 border border-[var(--border-hairline)] bg-[var(--surface-tint)] px-4 py-3 sm:flex-row sm:items-center"
              style={{ borderRadius: 'var(--radius-card)' }}
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--on-surface-tint)]">
                  Showing hardware compatible with {activeBuildObj.name}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--on-surface-tint)]/80">
                  Bundle parts together in the configurator to save up to{' '}
                  {Math.max(...activeBuildObj.discountTiers.filter((t) => t.isActive).map((t) => t.discountPercent), 10)}% on your full stack.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onLaunchBuildSlug(activeBuildObj.slug)}
                className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap px-3.5 text-xs font-semibold transition-opacity hover:opacity-90"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--on-primary)',
                  borderRadius: 'var(--radius-button)',
                }}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Configure {activeBuildObj.name}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* On-Demand Filter Section (Hidden Until User Opens It) */}
      {filtersOpen && (
        <div
          id="catalog-filter-drawer"
          className="sb-command-panel sb-panel-reveal mt-6 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6"
          style={{ borderRadius: 'var(--radius-card)' }}
        >
          <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-4">
            <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
              Filter Hardware
            </h3>
            <div className="flex items-center gap-3">
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="text-xs font-semibold text-[var(--brand-primary-ink)] hover:underline"
                >
                  Reset all
                </button>
              )}
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                aria-label="Close filters"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Column 1: Categories & Subcategories */}
            <div className="space-y-4 lg:col-span-5">
              <div>
                <p className="text-xs font-semibold text-[var(--text-secondary)]">Category</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('');
                      setSelectedSubcategory('');
                    }}
                    className={`h-8 border px-3 text-xs font-semibold transition-colors ${
                      selectedCategory === ''
                        ? 'border-transparent'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]'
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
                        className={`h-8 border px-3 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-transparent'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]'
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
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-[var(--text-secondary)]">Subcategory</p>
                {activeCategoryObj && activeCategoryObj.subcategories.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedSubcategory('')}
                      className={`h-8 border px-2.5 text-xs font-medium transition-colors ${
                        selectedSubcategory === ''
                          ? 'border-[var(--brand-primary)] text-[var(--brand-primary-ink)]'
                          : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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
                        className={`h-8 border px-2.5 text-xs font-medium transition-colors ${
                          selectedSubcategory === sub
                            ? 'border-[var(--brand-primary)] text-[var(--brand-primary-ink)]'
                            : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                        style={{ borderRadius: 'var(--radius-button)' }}
                      >
                        {sub}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="mt-1.5 text-xs text-[var(--text-secondary)]">
                    Select a category to narrow by subcategory.
                  </p>
                )}
              </div>
            </div>

            {/* Column 2: Build Persona, Brand & Spec Facets */}
            <div className="space-y-4 lg:col-span-4">
              {builds.length > 0 && (
                <div>
                  <label htmlFor="catalog-build-select" className="block text-xs font-semibold text-[var(--text-secondary)]">
                    Build Setup
                  </label>
                  <select
                    id="catalog-build-select"
                    value={selectedBuildName}
                    onChange={(e) => setSelectedBuildName(e.target.value)}
                    className="mt-2 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs font-medium text-[var(--text-primary)] outline-none focus:border-[var(--brand-primary)]"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    <option value="">All Custom Builds</option>
                    {builds.map((b) => (
                      <option key={b.id} value={b.name}>
                        Used in {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label htmlFor="catalog-brand-select" className="block text-xs font-semibold text-[var(--text-secondary)]">
                  Brand
                </label>
                <select
                  id="catalog-brand-select"
                  value={selectedBrand}
                  onChange={(e) => setSelectedBrand(e.target.value)}
                  className="mt-2 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs font-medium text-[var(--text-primary)] outline-none focus:border-[var(--brand-primary)]"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  <option value="">All Hardware Brands</option>
                  {availableBrands.map((brand) => (
                    <option key={brand} value={brand}>
                      {brand}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <p className="text-xs font-semibold text-[var(--text-secondary)]">
                  Hardware Spec Highlight
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {availableSpecs.map((spec) => {
                    const active = selectedSpec === spec;
                    return (
                      <button
                        key={spec}
                        type="button"
                        onClick={() => setSelectedSpec((prev) => (prev === spec ? '' : spec))}
                        className={`h-7 border px-2.5 text-[11px] font-semibold transition-colors ${
                          active
                            ? 'border-[var(--brand-primary)] bg-[var(--surface-tint)] text-[var(--on-surface-tint)]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]'
                        }`}
                        style={{ borderRadius: 'var(--radius-button)' }}
                      >
                        {spec}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Column 3: Price Bounds (USD), Deals & Availability */}
            <div className="space-y-4 lg:col-span-3">
              <div>
                <p className="text-xs font-semibold text-[var(--text-secondary)]">
                  Price Range (USD Base)
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={0}
                    value={minPriceUsd}
                    onChange={(e) => setMinPriceUsd(e.target.value)}
                    placeholder="Min $"
                    aria-label="Minimum price USD"
                    className="font-mono-num h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--brand-primary)]"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                  <input
                    type="number"
                    min={0}
                    value={maxPriceUsd}
                    onChange={(e) => setMaxPriceUsd(e.target.value)}
                    placeholder="Max $"
                    aria-label="Maximum price USD"
                    className="font-mono-num h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--brand-primary)]"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setMinPriceUsd('');
                      setMaxPriceUsd('250');
                    }}
                    className="border border-[var(--border-hairline)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    Under $250
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMinPriceUsd('250');
                      setMaxPriceUsd('1000');
                    }}
                    className="border border-[var(--border-hairline)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    $250–$1,000
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMinPriceUsd('1000');
                      setMaxPriceUsd('');
                    }}
                    className="border border-[var(--border-hairline)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    $1,000+
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => setDealsOnly((prev) => !prev)}
                  className={`inline-flex h-9 items-center justify-between border px-3 text-xs font-semibold transition-colors ${
                    dealsOnly
                      ? 'border-transparent'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)] hover:border-[var(--status-sale-ink)]'
                  }`}
                  style={{
                    borderRadius: 'var(--radius-button)',
                    backgroundColor: dealsOnly ? 'var(--status-sale-ink)' : undefined,
                    color: dealsOnly ? 'var(--on-status-sale)' : undefined,
                  }}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Tag className="h-3.5 w-3.5" />
                    Storefront Sales Only
                  </span>
                  <span>{dealsOnly ? 'On' : 'Off'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setInStockOnly((prev) => !prev)}
                  className={`inline-flex h-9 items-center justify-between border px-3 text-xs font-semibold transition-colors ${
                    inStockOnly
                      ? 'border-[var(--brand-primary)] bg-[var(--surface-tint)] text-[var(--on-surface-tint)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]'
                  }`}
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  <span>In Stock Ready to Ship</span>
                  <span>{inStockOnly ? 'On' : 'Off'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Gallery-Clean Studio Product Grid */}
      {loading ? (
        <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-8 sm:gap-x-7 sm:gap-y-12 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="space-y-3 opacity-60">
              <div
                className="aspect-[4/3] w-full bg-[var(--bg-studio-pad)]"
                style={{ borderRadius: 'var(--radius-card)' }}
              />
              <div className="h-3 w-20 bg-[var(--bg-surface-muted)]" />
              <div className="h-4 w-4/5 bg-[var(--bg-surface-muted)]" />
              <div className="h-4 w-24 bg-[var(--bg-surface-muted)]" />
            </div>
          ))}
        </div>
      ) : sortedProducts.length === 0 ? (
        <div
          className="mt-10 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-12 text-center"
          style={{ borderRadius: 'var(--radius-card)' }}
        >
          <p className="font-display text-base font-bold text-[var(--text-primary)]">
            No matching hardware found
          </p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Try clearing a filter or searching by category, brand, or spec.
          </p>
          <button
            type="button"
            onClick={clearAllFilters}
            className="mt-4 inline-flex h-9 items-center border border-[var(--border-hairline)] px-4 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
            style={{ borderRadius: 'var(--radius-button)' }}
          >
            Reset All Filters
          </button>
        </div>
      ) : (
        <div
          className="mt-8 grid grid-cols-2 gap-x-4 gap-y-9 sm:gap-y-12 lg:grid-cols-3"
          style={{ columnGap: 'var(--grid-gap, 1.75rem)' }}
        >
          {sortedProducts.map((product) => {
            const prices = getDisplayProductPrices(product, currency);
            return (
              <article
                key={product.sku}
                className="sb-gallery-card group relative flex flex-col"
              >
                {/* Studio Hardware Image Frame + Subtle Hover/Tap Quick Add */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => onOpenProduct(product.slug)}
                    className="block w-full text-left"
                    aria-label={`View ${product.name}`}
                  >
                    <HardwareVisual
                      swapGroup={product.swapGroup}
                      category={product.category}
                      subcategory={product.subcategory}
                      name={product.name}
                      imageUrl={product.imageUrl}
                      hoverZoom
                      className="aspect-[4/3] w-full"
                    />
                  </button>

                  {prices.onSale && (
                    <span
                      className="font-mono-num pointer-events-none absolute left-2.5 top-2.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider backdrop-blur-xs"
                      style={{
                        color: 'var(--status-sale-ink)',
                        borderRadius: 'var(--radius-button)',
                      }}
                    >
                      {product.saleBadgeText || 'Sale'}
                    </span>
                  )}

                  {/* Desktop Hover Reveal Quick-Add */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddStandaloneItem(product);
                    }}
                    className="hidden h-9 items-center gap-1.5 whitespace-nowrap px-3.5 text-xs font-semibold shadow-sm transition-all duration-200 md:inline-flex md:absolute md:bottom-3 md:right-3 md:translate-y-1.5 md:opacity-0 md:group-hover:translate-y-0 md:group-hover:opacity-100 md:focus-visible:translate-y-0 md:focus-visible:opacity-100 active:scale-[0.97]"
                    style={{
                      backgroundColor: 'var(--brand-primary)',
                      color: 'var(--on-primary)',
                      borderRadius: 'var(--radius-button)',
                    }}
                    aria-label={`Quick add ${product.name} to bag`}
                  >
                    <Plus className="h-3.5 w-3.5 shrink-0" />
                    <span>Add to Bag</span>
                  </button>

                  {/* Compact Mobile 1-Tap Quick-Add */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddStandaloneItem(product);
                    }}
                    className="absolute bottom-2.5 right-2.5 inline-flex h-10 w-10 items-center justify-center shadow-sm transition-transform active:scale-95 md:hidden"
                    style={{
                      backgroundColor: 'var(--brand-primary)',
                      color: 'var(--on-primary)',
                      borderRadius: 'var(--radius-button)',
                    }}
                    aria-label={`Add ${product.name} to bag`}
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                {/* Minimal Below-Image Stack: Brand · Title · Tabular Price · Build Context */}
                <button
                  type="button"
                  onClick={() => onOpenProduct(product.slug)}
                  className="mt-3.5 flex flex-1 flex-col text-left"
                >
                  <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                    {product.brand}
                  </p>
                  <h3 className="font-display mt-1 line-clamp-2 text-sm font-semibold leading-snug text-[var(--text-primary)] transition-colors group-hover:text-[var(--brand-primary-ink)] sm:text-[15px]">
                    {product.name}
                  </h3>
                  <p className="mt-1.5 flex items-baseline gap-2">
                    <span className="font-mono-num text-sm font-bold text-[var(--text-primary)] sm:text-[15px]">
                      {formatMoney(prices.effective, currency)}
                    </span>
                    {prices.onSale && (
                      <span className="font-mono-num text-xs text-[var(--text-secondary)] line-through">
                        {formatMoney(prices.base, currency)}
                      </span>
                    )}
                  </p>
                  {product.builds.length > 0 && (
                    <p className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)]">
                      <Layers className="h-3 w-3 shrink-0 text-[var(--brand-primary-ink)]" />
                      <span className="truncate">
                        {product.builds.length === 1
                          ? `In ${product.builds[0]}`
                          : `In ${product.builds.length} builds · ${product.builds[0]}`}
                      </span>
                    </p>
                  )}
                </button>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
