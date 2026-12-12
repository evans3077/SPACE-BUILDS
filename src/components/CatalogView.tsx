import React from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Layers,
  Plus,
  Search,
  SlidersHorizontal,
  Tag,
  X,
} from 'lucide-react';
import { storeConfig } from '../config/store.config';
import type { StorefrontLayoutVariant } from '../theme';
import type { CategorySummary, CurrencyConfig, CustomBuild, Product } from '../types';
import { apiRequest } from '../lib/api';
import { formatMoney, getDisplayProductPrices } from '../lib/currency';
import { getPersonaProfile } from '../lib/personaProfiles';
import { HardwareVisual } from './HardwareVisual';
import { Breadcrumbs } from './Breadcrumbs';
import { ScrollRevealSubnav } from './ScrollRevealSubnav';

interface CatalogViewProps {
  currency: CurrencyConfig;
  builds?: CustomBuild[];
  initialCategorySlug?: string;
  initialBuildName?: string;
  initialDealsOnly?: boolean;
  isStandalonePage?: boolean;
  layoutVariant?: StorefrontLayoutVariant;
  comparedSkus?: string[];
  onToggleCompare?: (product: Product) => void;
  onNavigate?: (path: string) => void;
  onOpenProduct: (slug: string) => void;
  onAddStandaloneItem: (product: Product) => void;
  onLaunchBuildSlug?: (slug: string) => void;
}

type SortMode = 'featured' | 'price-asc' | 'price-desc' | 'stock-desc';

const CATALOG_PAGE_SIZE = 12;

export const CatalogView: React.FC<CatalogViewProps> = ({
  currency,
  builds = [],
  initialCategorySlug = '',
  initialBuildName = '',
  initialDealsOnly = false,
  isStandalonePage = false,
  layoutVariant = 'command-deck',
  comparedSkus = [],
  onToggleCompare,
  onNavigate,
  onOpenProduct,
  onAddStandaloneItem,
  onLaunchBuildSlug,
}) => {
  const initialQuery = React.useMemo(() => {
    if (!isStandalonePage || typeof window === 'undefined') return new URLSearchParams();
    return new URLSearchParams(window.location.search);
  }, [isStandalonePage]);

  const [products, setProducts] = React.useState<Product[]>([]);
  const [totalCount, setTotalCount] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(1);
  const [page, setPage] = React.useState(() => {
    const p = Number(initialQuery.get('page'));
    return Number.isFinite(p) && p >= 1 ? Math.floor(p) : 1;
  });
  const [categories, setCategories] = React.useState<CategorySummary[]>([]);
  const [availableBrands, setAvailableBrands] = React.useState<string[]>([]);
  const [availableSpecs, setAvailableSpecs] = React.useState<string[]>([]);

  const [selectedCategory, setSelectedCategory] = React.useState(
    () => initialCategorySlug || initialQuery.get('category') || ''
  );
  const [selectedSubcategory, setSelectedSubcategory] = React.useState(
    () => initialQuery.get('subcategory') || ''
  );
  const [selectedBuildName, setSelectedBuildName] = React.useState(
    () => initialBuildName || initialQuery.get('build') || ''
  );
  const [selectedBrand, setSelectedBrand] = React.useState(() => initialQuery.get('brand') || '');
  const [selectedSpec, setSelectedSpec] = React.useState(() => initialQuery.get('spec') || '');
  const [minPriceUsd, setMinPriceUsd] = React.useState(() => initialQuery.get('minPriceUsd') || '');
  const [maxPriceUsd, setMaxPriceUsd] = React.useState(() => initialQuery.get('maxPriceUsd') || '');
  const [searchInput, setSearchInput] = React.useState(() => initialQuery.get('search') || '');
  const [debouncedSearch, setDebouncedSearch] = React.useState(
    () => initialQuery.get('search') || ''
  );
  const [dealsOnly, setDealsOnly] = React.useState(
    () => initialDealsOnly || initialQuery.get('deals') === 'true'
  );
  const [inStockOnly, setInStockOnly] = React.useState(
    () => initialQuery.get('inStock') === 'true'
  );
  const [sortMode, setSortMode] = React.useState<SortMode>(() => {
    const s = initialQuery.get('sort') as SortMode | null;
    return s && ['featured', 'price-asc', 'price-desc', 'stock-desc'].includes(s) ? s : 'featured';
  });
  const [filtersOpen, setFiltersOpen] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [catalogError, setCatalogError] = React.useState('');
  const [retryTick, setRetryTick] = React.useState(0);

  React.useEffect(() => {
    setSelectedCategory(initialCategorySlug);
    setSelectedSubcategory('');
    setPage(1);
  }, [initialCategorySlug]);

  React.useEffect(() => {
    setSelectedBuildName(initialBuildName);
    setPage(1);
  }, [initialBuildName]);

  React.useEffect(() => {
    setDealsOnly(initialDealsOnly);
    setPage(1);
  }, [initialDealsOnly]);

  // 300ms debounced search term update
  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch((prev) => {
        if (prev !== searchInput) {
          setPage(1);
        }
        return searchInput;
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Synchronize URL query parameters on standalone /shop or /categories/* views
  React.useEffect(() => {
    if (!isStandalonePage || typeof window === 'undefined') return;
    const params = new URLSearchParams();
    if (selectedCategory && !window.location.pathname.startsWith('/categories/')) {
      params.set('category', selectedCategory);
    }
    if (selectedSubcategory) params.set('subcategory', selectedSubcategory);
    if (selectedBuildName) params.set('build', selectedBuildName);
    if (selectedBrand) params.set('brand', selectedBrand);
    if (selectedSpec) params.set('spec', selectedSpec);
    if (minPriceUsd.trim()) params.set('minPriceUsd', minPriceUsd.trim());
    if (maxPriceUsd.trim()) params.set('maxPriceUsd', maxPriceUsd.trim());
    if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
    if (dealsOnly) params.set('deals', 'true');
    if (inStockOnly) params.set('inStock', 'true');
    if (sortMode !== 'featured') params.set('sort', sortMode);
    if (page > 1) params.set('page', String(page));

    const nextQs = params.toString();
    const nextUrl = `${window.location.pathname}${nextQs ? `?${nextQs}` : ''}`;
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (nextUrl !== currentUrl) {
      window.history.replaceState({}, '', nextUrl);
    }
  }, [
    isStandalonePage,
    selectedCategory,
    selectedSubcategory,
    selectedBuildName,
    selectedBrand,
    selectedSpec,
    minPriceUsd,
    maxPriceUsd,
    debouncedSearch,
    dealsOnly,
    inStockOnly,
    sortMode,
    page,
  ]);

  React.useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    setCatalogError('');
    const params = new URLSearchParams();
    if (selectedCategory) params.set('category', selectedCategory);
    if (selectedSubcategory) params.set('subcategory', selectedSubcategory);
    if (selectedBuildName) params.set('build', selectedBuildName);
    if (selectedBrand) params.set('brand', selectedBrand);
    if (selectedSpec) params.set('spec', selectedSpec);
    if (minPriceUsd.trim()) params.set('minPriceUsd', minPriceUsd.trim());
    if (maxPriceUsd.trim()) params.set('maxPriceUsd', maxPriceUsd.trim());
    if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim());
    if (dealsOnly) params.set('deals', 'true');
    if (inStockOnly) params.set('inStock', 'true');
    if (sortMode !== 'featured') params.set('sort', sortMode);
    params.set('page', String(page));
    params.set('limit', String(CATALOG_PAGE_SIZE));

    apiRequest<{
      products: Product[];
      totalCount?: number;
      page?: number;
      totalPages?: number;
      categories: CategorySummary[];
      brands?: string[];
      specFacets?: string[];
    }>(`/api/catalog/products?${params.toString()}`, { signal: controller.signal })
      .then((res) => {
        if (!active) return;
        setProducts(res.products);
        setTotalCount(typeof res.totalCount === 'number' ? res.totalCount : res.products.length);
        setTotalPages(typeof res.totalPages === 'number' ? res.totalPages : 1);
        setCategories(res.categories);
        if (Array.isArray(res.brands)) setAvailableBrands(res.brands);
        if (Array.isArray(res.specFacets)) setAvailableSpecs(res.specFacets);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        if ((err as Error).name === 'AbortError') return;
        setCatalogError((err as Error).message || 'Unable to load hardware catalog.');
        setLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    selectedCategory,
    selectedSubcategory,
    selectedBuildName,
    selectedBrand,
    selectedSpec,
    minPriceUsd,
    maxPriceUsd,
    debouncedSearch,
    dealsOnly,
    inStockOnly,
    sortMode,
    page,
    retryTick,
  ]);

  const sortedProducts = products;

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
    setSearchInput('');
    setDebouncedSearch('');
    setDealsOnly(false);
    setInStockOnly(false);
    setPage(1);
  };

  const HeadingTag = isStandalonePage ? 'h1' : 'h2';

  const catalogSectionRef = React.useRef<HTMLElement | null>(null);

  const showCatalogBreadcrumbs = isStandalonePage || activeFilterCount > 0;
  const hasFacetCrumbs = Boolean(
    activeCategoryObj || activeBuildObj || dealsOnly || selectedSubcategory || selectedBrand
  );

  return (
    <section ref={catalogSectionRef} className="sb-section-rhythm scroll-mt-36 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      {showCatalogBreadcrumbs && (
        <Breadcrumbs
          className="mb-4"
          items={[
            {
              label: 'Home',
              href: '/',
              onClick: () => {
                if (isStandalonePage && onNavigate) {
                  onNavigate('/');
                } else {
                  clearAllFilters();
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }
              },
            },
            hasFacetCrumbs
              ? {
                  label: storeConfig.terminology.catalogTitle,
                  href: '/shop',
                  onClick: () => {
                    clearAllFilters();
                    if (isStandalonePage && onNavigate) {
                      onNavigate('/shop');
                    }
                  },
                }
              : { label: storeConfig.terminology.catalogTitle },
            ...(activeCategoryObj
              ? [
                  selectedSubcategory
                    ? {
                        label: activeCategoryObj.name,
                        href: `/categories/${activeCategoryObj.slug}`,
                        onClick: () => setSelectedSubcategory(''),
                      }
                    : { label: activeCategoryObj.name },
                ]
              : []),
            ...(selectedSubcategory ? [{ label: selectedSubcategory }] : []),
            ...(activeBuildObj ? [{ label: `Used in ${activeBuildObj.name}` }] : []),
            ...(selectedBrand ? [{ label: selectedBrand }] : []),
            ...(dealsOnly ? [{ label: 'Storefront Sales' }] : []),
          ]}
        />
      )}

      {/* Clean Quiet Catalog Header & Controls */}
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-6 lg:flex-row lg:items-end">
        <div>
          <HeadingTag className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
            {activeCategoryObj
              ? activeCategoryObj.name
              : activeBuildObj
                ? `Used in ${activeBuildObj.name}`
                : dealsOnly
                  ? `Storefront ${storeConfig.terminology.itemPlural} Sales`
                  : storeConfig.terminology.catalogTitle}
          </HeadingTag>
          <p className="mt-1.5 text-xs text-[var(--text-secondary)] sm:text-sm">
            <span className="font-mono-num font-medium text-[var(--text-primary)]">
              {loading ? 'Loading...' : `${totalCount} items`}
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
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={storeConfig.terminology.searchPlaceholder}
              aria-label="Search catalog products"
              className="h-11 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-9 pr-3 text-sm text-[var(--text-primary)] outline-none transition-colors focus:border-[var(--brand-primary)]"
              style={{ borderRadius: 'var(--radius-button)' }}
            />
          </div>

          <label htmlFor="catalog-sort-select" className="sr-only">
            Sort catalog items
          </label>
          <select
            id="catalog-sort-select"
            value={sortMode}
            onChange={(e) => {
              setSortMode(e.target.value as SortMode);
              setPage(1);
            }}
            className="h-11 cursor-pointer border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] outline-none transition-colors hover:border-[var(--brand-primary)] focus:border-[var(--brand-primary)]"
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

      {/* Persona-Aware Quick Strip + Scroll-Up Subnav (Phase 2.1) */}
      <ScrollRevealSubnav
        ariaLabel="Quick Catalog Controls"
        sectionLabel="Catalog"
        inlineClassName={builds.length > 0 ? 'mt-4 space-y-3' : 'mt-2'}
        resetKey={`${initialCategorySlug}-${initialBuildName}-${initialDealsOnly}`}
        renderContent={(mode) => {
          if (mode === 'inline' && builds.length === 0) {
            return <div className="h-1" aria-hidden="true" />;
          }
          return (
            <div className={mode === 'floating' ? 'flex items-center justify-between gap-2' : 'space-y-3'}>
              {builds.length > 0 && (
                <div
                  className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto pb-0.5"
                  role="group"
                  aria-label="Filter hardware by build persona"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBuildName('');
                      setPage(1);
                      if (mode === 'floating') {
                        window.requestAnimationFrame(() =>
                          catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                        );
                      }
                    }}
                    className={`inline-flex shrink-0 items-center whitespace-nowrap border px-3 text-xs font-semibold transition-colors ${
                      mode === 'floating' ? 'h-9' : 'h-10'
                    } ${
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
                        key={`${mode}-${b.id}`}
                        type="button"
                        onClick={() => {
                          setSelectedBuildName((prev) =>
                            prev.toLowerCase() === b.name.toLowerCase() ? '' : b.name
                          );
                          setPage(1);
                          if (mode === 'floating') {
                            window.requestAnimationFrame(() =>
                              catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                            );
                          }
                        }}
                        className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border px-3 text-xs font-semibold transition-colors ${
                          mode === 'floating' ? 'h-9' : 'h-10'
                        } ${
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
                        <span>{mode === 'floating' ? b.name : `Used in ${b.name}`}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {mode === 'floating' && (
                <div className="flex shrink-0 items-center gap-2">
                  <select
                    value={sortMode}
                    onChange={(e) => {
                      setSortMode(e.target.value as SortMode);
                      setPage(1);
                    }}
                    className="hidden h-9 cursor-pointer border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--text-primary)] sm:inline-flex"
                    style={{ borderRadius: 'var(--radius-button)' }}
                    aria-label="Quick sort catalog"
                  >
                    <option value="featured">Featured</option>
                    <option value="price-asc">Price: Low-High</option>
                    <option value="price-desc">Price: High-Low</option>
                    <option value="stock-desc">In Stock</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setFiltersOpen(true);
                      catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className={`inline-flex h-9 shrink-0 items-center gap-1.5 border px-3 text-xs font-semibold ${
                      activeFilterCount > 0
                        ? 'border-[var(--brand-primary)] bg-[var(--surface-tint)] text-[var(--on-surface-tint)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]'
                    }`}
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
                  </button>
                </div>
              )}
            </div>
          );
        }}
      />
      {builds.length > 0 && (
        <div className="mt-3 space-y-3">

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
          className="sb-command-panel sb-panel-reveal mt-6 scroll-mt-36 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6"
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
                      setPage(1);
                    }}
                    className={`h-9 border px-3 text-xs font-semibold transition-colors ${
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
                          setPage(1);
                        }}
                        className={`h-9 border px-3 text-xs font-semibold transition-colors ${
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
      ) : catalogError ? (
        <div
          role="alert"
          className="mt-10 border border-red-500/40 bg-red-500/10 p-10 text-center"
          style={{ borderRadius: 'var(--radius-card)' }}
        >
          <p className="font-display text-base font-bold text-[var(--status-danger-ink)]">
            Unable to load hardware catalog
          </p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">{catalogError}</p>
          <button
            type="button"
            onClick={() => setRetryTick((n) => n + 1)}
            className="mt-4 inline-flex h-11 items-center px-5 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--on-primary)',
              borderRadius: 'var(--radius-button)',
            }}
          >
            Retry Catalog Request
          </button>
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
            className="mt-4 inline-flex h-11 items-center border border-[var(--border-hairline)] px-4 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
            style={{ borderRadius: 'var(--radius-button)' }}
          >
            Reset All Filters
          </button>
        </div>
      ) : (
        <>
        <div
          className={`mt-8 grid ${
            layoutVariant === 'express-mobile'
              ? 'grid-cols-2 gap-x-3 gap-y-5 sm:gap-y-7 lg:grid-cols-4'
              : layoutVariant === 'editorial-gallery'
                ? 'grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3'
                : 'grid-cols-2 gap-x-4 gap-y-9 sm:gap-y-12 lg:grid-cols-3'
          }`}
          style={{ columnGap: layoutVariant === 'express-mobile' ? undefined : 'var(--grid-gap, 1.75rem)' }}
        >
          {sortedProducts.map((product) => {
            const prices = getDisplayProductPrices(product, currency);
            const showPersistentFooterCta =
              layoutVariant === 'performance-lab' ||
              layoutVariant === 'blueprint-grid' ||
              layoutVariant === 'express-mobile';

            return (
              <article
                key={product.sku}
                className={`sb-gallery-card group relative flex flex-col ${
                  layoutVariant === 'editorial-gallery' ? 'border-0 bg-transparent p-0' : ''
                }`}
              >
                {layoutVariant === 'blueprint-grid' && (
                  <div className="mb-2 flex items-center justify-between border-b border-[var(--border-hairline)] pb-1.5 font-mono-num text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                    <span className="text-[var(--brand-primary-ink)]">[{product.sku}]</span>
                    <span className="truncate">{product.swapGroup}</span>
                  </div>
                )}

                {layoutVariant === 'performance-lab' && (
                  <div className="mb-2 flex items-center justify-between font-mono-num text-[10px] font-bold uppercase tracking-[0.12em]">
                    <span className="text-[var(--text-secondary)]">{product.brand}</span>
                    <span
                      style={{
                        color:
                          product.stockQty > 0
                            ? 'var(--status-success-ink)'
                            : 'var(--status-danger-ink)',
                      }}
                    >
                      {product.stockQty > 0 ? `${product.stockQty} IN STOCK` : 'BACKORDER'}
                    </span>
                  </div>
                )}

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

                  {!showPersistentFooterCta && (
                    <>
                      {/* Hover Reveal Quick-Add (Fine Pointer / Mouse Devices Only via index.css) */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onAddStandaloneItem(product);
                        }}
                        className="sb-hover-reveal-cta absolute bottom-3 right-3 h-9 items-center gap-1.5 whitespace-nowrap px-3.5 text-xs font-semibold shadow-sm transition-all duration-200 translate-y-1.5 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 focus-visible:translate-y-0 focus-visible:opacity-100 active:scale-[0.97]"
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

                      {/* Touch-First 1-Tap Quick-Add (>=44px hit target, shown on coarse/no-hover devices) */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onAddStandaloneItem(product);
                        }}
                        className="sb-touch-quick-add absolute bottom-2.5 right-2.5 h-11 w-11 items-center justify-center shadow-sm transition-transform active:scale-95"
                        style={{
                          backgroundColor: 'var(--brand-primary)',
                          color: 'var(--on-primary)',
                          borderRadius: 'var(--radius-button)',
                        }}
                        aria-label={`Add ${product.name} to bag`}
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>

                {/* Theme-Differentiated Below-Image Stack */}
                <button
                  type="button"
                  onClick={() => onOpenProduct(product.slug)}
                  className="mt-3.5 flex flex-1 flex-col text-left"
                >
                  {layoutVariant !== 'performance-lab' && (
                    <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                      {product.brand}
                    </p>
                  )}
                  <h3 className="font-display mt-1 line-clamp-2 text-sm font-semibold leading-snug text-[var(--text-primary)] transition-colors group-hover:text-[var(--brand-primary-ink)] sm:text-[15px]">
                    {product.name}
                  </h3>

                  {layoutVariant === 'blueprint-grid' && product.keySpecs.length > 0 && (
                    <dl className="mt-2 w-full divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/40 px-2 text-[11px]">
                      {product.keySpecs.slice(0, 2).map((spec, idx) => (
                        <div key={spec} className="flex items-center justify-between gap-2 py-1">
                          <dt className="font-mono-num text-[10px] text-[var(--text-secondary)]">
                            SPEC.{idx + 1}
                          </dt>
                          <dd className="truncate font-medium text-[var(--text-primary)]">{spec}</dd>
                        </div>
                      ))}
                    </dl>
                  )}

                  {layoutVariant === 'command-deck' && product.keySpecs[0] && (
                    <p className="mt-1 truncate font-mono-num text-[11px] text-[var(--text-secondary)]">
                      {product.keySpecs.slice(0, 2).join(' · ')}
                    </p>
                  )}

                  <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="font-mono-num text-sm font-bold text-[var(--text-primary)] sm:text-[15px]">
                      {formatMoney(prices.effective, currency)}
                    </span>
                    {prices.onSale && (
                      <span className="font-mono-num text-xs text-[var(--text-secondary)] line-through">
                        {formatMoney(prices.base, currency)}
                      </span>
                    )}
                  </div>

                  {product.builds.length > 0 && layoutVariant !== 'editorial-gallery' && (
                    <p className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)]">
                      <Layers className="h-3 w-3 shrink-0 text-[var(--brand-primary-ink)]" />
                      <span className="truncate">
                        {layoutVariant === 'creator-workspace'
                          ? `Studio match: ${product.builds[0]}`
                          : product.builds.length === 1
                            ? `In ${product.builds[0]}`
                            : `In ${product.builds.length} builds · ${product.builds[0]}`}
                      </span>
                    </p>
                  )}
                </button>

                {((storeConfig.features.enableProductComparison && onToggleCompare) || showPersistentFooterCta) && (
                  <div className="mt-3 flex items-center gap-2">
                    {showPersistentFooterCta && (
                      <button
                        type="button"
                        onClick={() => onAddStandaloneItem(product)}
                        className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 px-3 text-xs font-semibold transition-transform active:scale-[0.98]"
                        style={{
                          backgroundColor: 'var(--brand-primary)',
                          color: 'var(--on-primary)',
                          borderRadius: 'var(--radius-button)',
                        }}
                      >
                        <Plus className="h-3.5 w-3.5 shrink-0" />
                        <span>{layoutVariant === 'blueprint-grid' ? 'ADD MODULE TO BAG' : 'Add to Bag'}</span>
                      </button>
                    )}

                    {storeConfig.features.enableProductComparison && onToggleCompare && (() => {
                      const isCompared = comparedSkus.includes(product.sku);
                      return (
                        <button
                          type="button"
                          onClick={() => onToggleCompare(product)}
                          aria-pressed={isCompared}
                          aria-label={isCompared ? `Remove ${product.name} from comparison` : `Compare ${product.name}`}
                          className={`inline-flex h-11 items-center justify-center gap-1.5 border px-3 text-xs font-semibold transition-colors ${
                            showPersistentFooterCta ? 'shrink-0' : 'w-full'
                          } ${
                            isCompared
                              ? 'border-[var(--brand-primary)] bg-[var(--surface-tint)] text-[var(--on-surface-tint)]'
                              : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]'
                          }`}
                          style={{ borderRadius: 'var(--radius-button)' }}
                        >
                          {isCompared ? (
                            <Check className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" />
                          )}
                          <span>{isCompared ? 'Compared' : 'Compare'}</span>
                        </button>
                      );
                    })()}
                  </div>
                )}
              </article>
            );
          })}
        </div>

        {totalPages > 1 && (
          <nav
            aria-label="Catalog pagination"
            className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-6"
          >
            <p className="font-mono-num text-xs text-[var(--text-secondary)]">
              Page {page} of {totalPages} · Showing {sortedProducts.length} of {totalCount} items
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex h-11 items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)] disabled:cursor-not-allowed disabled:opacity-45"
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex h-11 items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)] disabled:cursor-not-allowed disabled:opacity-45"
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                <span>Next</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </nav>
        )}
        </>
      )}
    </section>
  );
};
