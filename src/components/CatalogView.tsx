import React from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  ChevronDown,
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
import {
  buildActiveFilterChips,
  getCurrencyPricePresets,
  localDisplayToUsdString,
  parseBrandFilterList,
  serializeBrandFilterParam,
  shouldAutoCollapseSidebarOnScroll,
  toggleBrandSelection,
  usdStringToLocalDisplay,
  type ActiveFilterChip,
} from '../lib/catalogFilters';
import { formatMoney, getDisplayProductPrices } from '../lib/currency';
import { getPersonaProfile } from '../lib/personaProfiles';
import { useFocusTrap } from './AccessibleModal';
import { HardwareVisual } from './HardwareVisual';
import { Breadcrumbs } from './Breadcrumbs';
import { StickySubnav } from './StickySubnav';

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
type FilterGroupId = 'category' | 'brand' | 'price' | 'availability' | 'specs';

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
  const [brandCounts, setBrandCounts] = React.useState<Record<string, number>>({});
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
  const [selectedBrands, setSelectedBrands] = React.useState<string[]>(() =>
    parseBrandFilterList(initialQuery.getAll('brand'))
  );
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

  // Always visible on first load; collapses smoothly on downward scroll or manual click
  const [desktopSidebarOpen, setDesktopSidebarOpen] = React.useState(true);
  const [desktopSidebarClosing, setDesktopSidebarClosing] = React.useState(false);
  const [desktopSidebarAnimatingIn, setDesktopSidebarAnimatingIn] = React.useState(false);
  const manualSidebarLockRef = React.useRef(false);
  const splitLayoutRef = React.useRef<HTMLDivElement | null>(null);
  const prevScrollYRef = React.useRef(0);
  const desktopSidebarCloseTimerRef = React.useRef<number | null>(null);

  const [mobileDrawerOpen, setMobileDrawerOpen] = React.useState(false);
  const [mobileDrawerMounted, setMobileDrawerMounted] = React.useState(false);
  const [mobileDrawerClosing, setMobileDrawerClosing] = React.useState(false);
  const mobileDrawerCloseTimerRef = React.useRef<number | null>(null);
  const mobileDrawerPanelRef = React.useRef<HTMLDivElement | null>(null);

  const [expandedGroups, setExpandedGroups] = React.useState<Record<FilterGroupId, boolean>>({
    category: true,
    brand: true,
    price: true,
    availability: true,
    specs: false,
  });

  const [loading, setLoading] = React.useState(true);
  const [catalogError, setCatalogError] = React.useState('');
  const [retryTick, setRetryTick] = React.useState(0);

  const openMobileDrawer = React.useCallback(() => {
    if (mobileDrawerCloseTimerRef.current) {
      window.clearTimeout(mobileDrawerCloseTimerRef.current);
      mobileDrawerCloseTimerRef.current = null;
    }
    setMobileDrawerClosing(false);
    setMobileDrawerMounted(true);
    setMobileDrawerOpen(true);
  }, []);

  const finishCloseMobileDrawer = React.useCallback(() => {
    if (mobileDrawerCloseTimerRef.current) {
      window.clearTimeout(mobileDrawerCloseTimerRef.current);
      mobileDrawerCloseTimerRef.current = null;
    }
    setMobileDrawerMounted(false);
    setMobileDrawerClosing(false);
  }, []);

  const closeMobileDrawer = React.useCallback(() => {
    if (!mobileDrawerMounted || mobileDrawerClosing) return;
    setMobileDrawerOpen(false);
    setMobileDrawerClosing(true);
    mobileDrawerCloseTimerRef.current = window.setTimeout(() => {
      finishCloseMobileDrawer();
    }, 380);
  }, [finishCloseMobileDrawer, mobileDrawerClosing, mobileDrawerMounted]);

  React.useEffect(() => {
    return () => {
      if (mobileDrawerCloseTimerRef.current) {
        window.clearTimeout(mobileDrawerCloseTimerRef.current);
      }
      if (desktopSidebarCloseTimerRef.current) {
        window.clearTimeout(desktopSidebarCloseTimerRef.current);
      }
    };
  }, []);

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

  const finishDesktopSidebarCollapse = React.useCallback(() => {
    if (desktopSidebarCloseTimerRef.current) {
      window.clearTimeout(desktopSidebarCloseTimerRef.current);
      desktopSidebarCloseTimerRef.current = null;
    }
    setDesktopSidebarOpen(false);
    setDesktopSidebarClosing(false);
  }, []);

  const beginDesktopSidebarCollapse = React.useCallback(() => {
    if (!desktopSidebarOpen || desktopSidebarClosing) return;
    setDesktopSidebarAnimatingIn(false);
    setDesktopSidebarClosing(true);
    if (desktopSidebarCloseTimerRef.current) {
      window.clearTimeout(desktopSidebarCloseTimerRef.current);
    }
    desktopSidebarCloseTimerRef.current = window.setTimeout(() => {
      finishDesktopSidebarCollapse();
    }, 320);
  }, [desktopSidebarClosing, desktopSidebarOpen, finishDesktopSidebarCollapse]);

  const openDesktopSidebar = React.useCallback(() => {
    if (desktopSidebarCloseTimerRef.current) {
      window.clearTimeout(desktopSidebarCloseTimerRef.current);
      desktopSidebarCloseTimerRef.current = null;
    }
    setDesktopSidebarClosing(false);
    setDesktopSidebarOpen(true);
    setDesktopSidebarAnimatingIn(true);
  }, []);

  // Collapse desktop filter sidebar smoothly as users scroll downward into the catalog
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    prevScrollYRef.current = window.scrollY;
    let rafId = 0;

    const evaluateScroll = () => {
      rafId = 0;
      const scrollY = window.scrollY;
      const prevScrollY = prevScrollYRef.current;
      if (Math.abs(scrollY - prevScrollY) < 2) return;
      prevScrollYRef.current = scrollY;

      const splitEl = splitLayoutRef.current;
      if (!splitEl) return;

      const styles = window.getComputedStyle(document.documentElement);
      const headerH = Number.parseFloat(styles.getPropertyValue('--header-height')) || 64;
      const subnavH = Number.parseFloat(styles.getPropertyValue('--subnav-height')) || 44;
      const stickyPinTopPx = headerH + subnavH + 16;

      if (
        shouldAutoCollapseSidebarOnScroll({
          scrollY,
          prevScrollY,
          splitTopViewport: splitEl.getBoundingClientRect().top,
          stickyPinTopPx,
          isStandalonePage,
          isDesktopViewport: window.innerWidth >= 1024,
          sidebarOpen: desktopSidebarOpen && !desktopSidebarClosing,
          manualLock: manualSidebarLockRef.current,
        })
      ) {
        beginDesktopSidebarCollapse();
      }
    };

    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(evaluateScroll);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [beginDesktopSidebarCollapse, desktopSidebarClosing, desktopSidebarOpen, isStandalonePage]);

  useFocusTrap({
    isOpen: mobileDrawerMounted,
    containerRef: mobileDrawerPanelRef,
    onClose: closeMobileDrawer,
  });

  const toggleDesktopSidebar = () => {
    manualSidebarLockRef.current = true;
    if (desktopSidebarOpen && !desktopSidebarClosing) {
      beginDesktopSidebarCollapse();
    } else {
      openDesktopSidebar();
    }
  };

  const toggleFilterGroup = (group: FilterGroupId) => {
    setExpandedGroups((prev) => ({ ...prev, [group]: !prev[group] }));
  };

  // Synchronize URL query parameters on standalone /shop or /categories/* views
  React.useEffect(() => {
    if (!isStandalonePage || typeof window === 'undefined') return;
    const params = new URLSearchParams();
    if (selectedCategory && !window.location.pathname.startsWith('/categories/')) {
      params.set('category', selectedCategory);
    }
    if (selectedSubcategory) params.set('subcategory', selectedSubcategory);
    if (selectedBuildName) params.set('build', selectedBuildName);
    const serializedBrands = serializeBrandFilterParam(selectedBrands);
    if (serializedBrands) params.set('brand', serializedBrands);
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
    selectedBrands,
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
    const serializedBrands = serializeBrandFilterParam(selectedBrands);
    if (serializedBrands) params.set('brand', serializedBrands);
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
      brandCounts?: Record<string, number>;
      specFacets?: string[];
    }>(`/api/catalog/products?${params.toString()}`, { signal: controller.signal })
      .then((res) => {
        if (!active) return;
        setProducts(res.products);
        setTotalCount(typeof res.totalCount === 'number' ? res.totalCount : res.products.length);
        setTotalPages(typeof res.totalPages === 'number' ? res.totalPages : 1);
        setCategories(res.categories);
        if (Array.isArray(res.brands)) setAvailableBrands(res.brands);
        if (res.brandCounts && typeof res.brandCounts === 'object') setBrandCounts(res.brandCounts);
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
    selectedBrands,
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

  const activeChips = React.useMemo(
    () =>
      buildActiveFilterChips({
        categoryName: activeCategoryObj?.name,
        subcategory: selectedSubcategory || undefined,
        buildName: activeBuildObj?.name || selectedBuildName || undefined,
        brands: selectedBrands,
        spec: selectedSpec || undefined,
        minPriceUsd,
        maxPriceUsd,
        dealsOnly,
        inStockOnly,
        search: debouncedSearch,
        currency,
      }),
    [
      activeCategoryObj,
      selectedSubcategory,
      activeBuildObj,
      selectedBuildName,
      selectedBrands,
      selectedSpec,
      minPriceUsd,
      maxPriceUsd,
      dealsOnly,
      inStockOnly,
      debouncedSearch,
      currency,
    ]
  );

  const activeFilterCount =
    (selectedCategory ? 1 : 0) +
    (selectedSubcategory ? 1 : 0) +
    (selectedBuildName ? 1 : 0) +
    selectedBrands.length +
    (selectedSpec ? 1 : 0) +
    (minPriceUsd.trim() || maxPriceUsd.trim() ? 1 : 0) +
    (dealsOnly ? 1 : 0) +
    (inStockOnly ? 1 : 0);

  const clearAllFilters = () => {
    setSelectedCategory('');
    setSelectedSubcategory('');
    setSelectedBuildName('');
    setSelectedBrands([]);
    setSelectedSpec('');
    setMinPriceUsd('');
    setMaxPriceUsd('');
    setSearchInput('');
    setDebouncedSearch('');
    setDealsOnly(false);
    setInStockOnly(false);
    setPage(1);
  };

  const handleRemoveChip = (field: ActiveFilterChip['field'], value?: string) => {
    switch (field) {
      case 'category':
        setSelectedCategory('');
        setSelectedSubcategory('');
        break;
      case 'subcategory':
        setSelectedSubcategory('');
        break;
      case 'build':
        setSelectedBuildName('');
        break;
      case 'brand':
        if (value) {
          const target = value.toLowerCase();
          setSelectedBrands((prev) => prev.filter((b) => b.toLowerCase() !== target));
        } else {
          setSelectedBrands([]);
        }
        break;
      case 'spec':
        setSelectedSpec('');
        break;
      case 'price':
        setMinPriceUsd('');
        setMaxPriceUsd('');
        break;
      case 'deals':
        setDealsOnly(false);
        break;
      case 'inStock':
        setInStockOnly(false);
        break;
      case 'search':
        setSearchInput('');
        setDebouncedSearch('');
        break;
    }
    setPage(1);
  };

  const pricePresets = React.useMemo(() => getCurrencyPricePresets(currency), [currency]);
  const localMinDisplay = React.useMemo(
    () => usdStringToLocalDisplay(minPriceUsd, currency),
    [minPriceUsd, currency]
  );
  const localMaxDisplay = React.useMemo(
    () => usdStringToLocalDisplay(maxPriceUsd, currency),
    [maxPriceUsd, currency]
  );

  const HeadingTag = isStandalonePage ? 'h1' : 'h2';
  const catalogSectionRef = React.useRef<HTMLElement | null>(null);

  const showCatalogBreadcrumbs = isStandalonePage || activeFilterCount > 0 || Boolean(debouncedSearch.trim());
  const hasFacetCrumbs = Boolean(
    activeCategoryObj || activeBuildObj || dealsOnly || selectedSubcategory || selectedBrands.length > 0
  );

  const subnavItems = React.useMemo(
    () => [
      {
        id: '__all__',
        label: 'All Hardware',
        onSelect: () => {
          setSelectedCategory('');
          setSelectedSubcategory('');
          setDealsOnly(false);
          setPage(1);
        },
      },
      {
        id: '__deals__',
        label: 'On Sale',
        icon: Tag,
        onSelect: () => {
          setSelectedCategory('');
          setSelectedSubcategory('');
          setDealsOnly((prev) => !prev);
          setPage(1);
        },
      },
      ...categories.map((cat) => ({
        id: cat.slug,
        label: cat.name,
        badge: cat.productCount,
        onSelect: () => {
          setDealsOnly(false);
          setSelectedSubcategory('');
          setSelectedCategory((prev) => (prev === cat.slug ? '' : cat.slug));
          setPage(1);
        },
      })),
    ],
    [categories]
  );

  const subnavActiveId = selectedCategory || (dealsOnly ? '__deals__' : '__all__');

  const renderFilterGroups = (idPrefix: string) => (
    <div className="divide-y divide-[var(--border-hairline)]">
      {/* 1. Category / Slot Type */}
      <div className="py-3.5 first:pt-1">
        <button
          type="button"
          onClick={() => toggleFilterGroup('category')}
          aria-expanded={expandedGroups.category}
          className="flex w-full items-center justify-between gap-2 py-1 text-left text-xs font-bold uppercase tracking-[0.08em] text-[var(--text-primary)]"
        >
          <span>Category / Slot Type</span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform duration-150 ${
              expandedGroups.category ? 'rotate-180' : ''
            }`}
          />
        </button>

        <div
          className="sb-accordion-grid"
          data-open={expandedGroups.category ? 'true' : 'false'}
          aria-hidden={!expandedGroups.category}
          inert={!expandedGroups.category}
        >
          <div className="sb-accordion-inner">
            <div className="mt-2.5 space-y-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('');
                  setSelectedSubcategory('');
                  setPage(1);
                }}
                className={`flex w-full items-center justify-between px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${
                  selectedCategory === ''
                    ? 'font-semibold'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]'
                }`}
                style={
                  selectedCategory === ''
                    ? {
                        backgroundColor: 'var(--surface-tint)',
                        color: 'var(--on-surface-tint)',
                        borderRadius: 'var(--radius-button)',
                      }
                    : { borderRadius: 'var(--radius-button)' }
                }
              >
                <span>All Categories</span>
              </button>

              {categories.map((cat) => {
                const active = selectedCategory === cat.slug;
                return (
                  <div key={cat.slug}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory((prev) => (prev === cat.slug ? '' : cat.slug));
                        setSelectedSubcategory('');
                        setPage(1);
                      }}
                      className={`flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs transition-colors ${
                        active
                          ? 'font-semibold'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]'
                      }`}
                      style={
                        active
                          ? {
                              backgroundColor: 'var(--surface-tint)',
                              color: 'var(--on-surface-tint)',
                              borderRadius: 'var(--radius-button)',
                            }
                          : { borderRadius: 'var(--radius-button)' }
                      }
                    >
                      <span className="truncate">{cat.name}</span>
                      <span className="font-mono-num shrink-0 text-[11px] opacity-80">
                        {cat.productCount}
                      </span>
                    </button>

                    {active && cat.subcategories.length > 0 && (
                      <div className="ml-2.5 mt-1 space-y-0.5 border-l border-[var(--border-hairline)] pl-2.5">
                        {cat.subcategories.map((sub) => {
                          const subActive = selectedSubcategory === sub;
                          return (
                            <button
                              key={sub}
                              type="button"
                              onClick={() => {
                                setSelectedSubcategory((prev) => (prev === sub ? '' : sub));
                                setPage(1);
                              }}
                              className={`block w-full px-2 py-1 text-left text-[11px] transition-colors ${
                                subActive
                                  ? 'font-semibold text-[var(--brand-primary-ink)]'
                                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                              }`}
                              style={{ borderRadius: 'var(--radius-button)' }}
                            >
                              {sub}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* 2. Brand (Multi-Select) */}
      <div className="py-3.5">
        <button
          type="button"
          onClick={() => toggleFilterGroup('brand')}
          aria-expanded={expandedGroups.brand}
          className="flex w-full items-center justify-between gap-2 py-1 text-left text-xs font-bold uppercase tracking-[0.08em] text-[var(--text-primary)]"
        >
          <span>
            Brand{selectedBrands.length > 0 ? ` (${selectedBrands.length})` : ''}
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform duration-200 ${
              expandedGroups.brand ? 'rotate-180' : ''
            }`}
          />
        </button>

        <div
          className="sb-accordion-grid"
          data-open={expandedGroups.brand ? 'true' : 'false'}
          aria-hidden={!expandedGroups.brand}
          inert={!expandedGroups.brand}
        >
          <div className="sb-accordion-inner">
            {selectedBrands.length > 0 && (
              <div className="mt-2 flex items-center justify-between px-1 text-[11px]">
                <span className="font-medium text-[var(--text-secondary)]">
                  {selectedBrands.length} selected
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedBrands([]);
                    setPage(1);
                  }}
                  className="font-semibold text-[var(--brand-primary-ink)] hover:underline"
                >
                  Clear
                </button>
              </div>
            )}
            <div
              role="group"
              aria-label="Filter by manufacturer brand"
              className="mt-2 max-h-56 space-y-1 overflow-y-auto pr-1"
            >
              {availableBrands.map((brand) => {
                const active = selectedBrands.some(
                  (b) => b.toLowerCase() === brand.toLowerCase()
                );
                const count = brandCounts[brand];
                return (
                  <button
                    key={brand}
                    type="button"
                    role="checkbox"
                    aria-checked={active}
                    onClick={() => {
                      setSelectedBrands((prev) => toggleBrandSelection(prev, brand));
                      setPage(1);
                    }}
                    className={`flex min-h-[36px] w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs transition-colors ${
                      active
                        ? 'font-semibold'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]'
                    }`}
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--surface-tint)',
                            color: 'var(--on-surface-tint)',
                            borderRadius: 'var(--radius-button)',
                          }
                        : { borderRadius: 'var(--radius-button)' }
                    }
                  >
                    <span className="inline-flex min-w-0 items-center gap-2">
                      <span
                        className={`inline-flex h-4 w-4 shrink-0 items-center justify-center border ${
                          active
                            ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-[var(--on-primary)]'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-surface)]'
                        }`}
                        style={{ borderRadius: '4px' }}
                        aria-hidden="true"
                      >
                        {active && <Check className="h-3 w-3" />}
                      </span>
                      <span className="truncate">{brand}</span>
                    </span>
                    {typeof count === 'number' && (
                      <span className="font-mono-num shrink-0 text-[11px] opacity-80">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* 3. Price Range (Multi-Currency Aware) */}
      <div className="py-3.5">
        <button
          type="button"
          onClick={() => toggleFilterGroup('price')}
          aria-expanded={expandedGroups.price}
          className="flex w-full items-center justify-between gap-2 py-1 text-left text-xs font-bold uppercase tracking-[0.08em] text-[var(--text-primary)]"
        >
          <span>Price Range ({currency.code})</span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform duration-200 ${
              expandedGroups.price ? 'rotate-180' : ''
            }`}
          />
        </button>

        <div
          className="sb-accordion-grid"
          data-open={expandedGroups.price ? 'true' : 'false'}
          aria-hidden={!expandedGroups.price}
          inert={!expandedGroups.price}
        >
          <div className="sb-accordion-inner">
            <div className="mt-2.5 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor={`${idPrefix}-min-price`} className="sr-only">
                    Minimum price in {currency.code}
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 font-mono-num text-[11px] text-[var(--text-secondary)]">
                      {currency.symbol.trim()}
                    </span>
                    <input
                      id={`${idPrefix}-min-price`}
                      type="number"
                      min={0}
                      value={localMinDisplay}
                      onChange={(e) => {
                        setMinPriceUsd(localDisplayToUsdString(e.target.value, currency));
                        setPage(1);
                      }}
                      placeholder="Min"
                      className="font-mono-num h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] pl-7 pr-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--brand-primary)]"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor={`${idPrefix}-max-price`} className="sr-only">
                    Maximum price in {currency.code}
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 font-mono-num text-[11px] text-[var(--text-secondary)]">
                      {currency.symbol.trim()}
                    </span>
                    <input
                      id={`${idPrefix}-max-price`}
                      type="number"
                      min={0}
                      value={localMaxDisplay}
                      onChange={(e) => {
                        setMaxPriceUsd(localDisplayToUsdString(e.target.value, currency));
                        setPage(1);
                      }}
                      placeholder="Max"
                      className="font-mono-num h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] pl-7 pr-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--brand-primary)]"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                {pricePresets.map((preset) => {
                  const isSelected =
                    minPriceUsd === preset.minUsd && maxPriceUsd === preset.maxUsd;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        if (isSelected) {
                          setMinPriceUsd('');
                          setMaxPriceUsd('');
                        } else {
                          setMinPriceUsd(preset.minUsd);
                          setMaxPriceUsd(preset.maxUsd);
                        }
                        setPage(1);
                      }}
                      className={`flex w-full items-center justify-between border px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${
                        isSelected
                          ? 'border-[var(--brand-primary)] bg-[var(--surface-tint)] font-semibold text-[var(--on-surface-tint)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]'
                      }`}
                      style={{ borderRadius: 'var(--radius-button)' }}
                    >
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Availability & Deals */}
      <div className="py-3.5">
        <button
          type="button"
          onClick={() => toggleFilterGroup('availability')}
          aria-expanded={expandedGroups.availability}
          className="flex w-full items-center justify-between gap-2 py-1 text-left text-xs font-bold uppercase tracking-[0.08em] text-[var(--text-primary)]"
        >
          <span>Availability &amp; Deals</span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform duration-200 ${
              expandedGroups.availability ? 'rotate-180' : ''
            }`}
          />
        </button>

        <div
          className="sb-accordion-grid"
          data-open={expandedGroups.availability ? 'true' : 'false'}
          aria-hidden={!expandedGroups.availability}
          inert={!expandedGroups.availability}
        >
          <div className="sb-accordion-inner">
            <div className="mt-2.5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setInStockOnly((prev) => !prev);
                  setPage(1);
                }}
                aria-pressed={inStockOnly}
                className={`inline-flex h-9 items-center justify-between border px-2.5 text-xs font-semibold transition-colors ${
                  inStockOnly
                    ? 'border-[var(--brand-primary)] bg-[var(--surface-tint)] text-[var(--on-surface-tint)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]'
                }`}
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                <span>In Stock Only</span>
                <span className="font-mono-num text-[11px]">{inStockOnly ? 'On' : 'Off'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setDealsOnly((prev) => !prev);
                  setPage(1);
                }}
                aria-pressed={dealsOnly}
                className={`inline-flex h-9 items-center justify-between border px-2.5 text-xs font-semibold transition-colors ${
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
                  <Tag className="h-3.5 w-3.5 shrink-0" />
                  <span>Storefront Deals</span>
                </span>
                <span className="font-mono-num text-[11px]">{dealsOnly ? 'On' : 'Off'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 5. Hardware Spec Highlight (Collapsible) */}
      {availableSpecs.length > 0 && (
        <div className="py-3.5 last:pb-1">
          <button
            type="button"
            onClick={() => toggleFilterGroup('specs')}
            aria-expanded={expandedGroups.specs}
            className="flex w-full items-center justify-between gap-2 py-1 text-left text-xs font-bold uppercase tracking-[0.08em] text-[var(--text-primary)]"
          >
            <span>Key Specs</span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform duration-200 ${
                expandedGroups.specs ? 'rotate-180' : ''
              }`}
            />
          </button>

          <div
            className="sb-accordion-grid"
            data-open={expandedGroups.specs ? 'true' : 'false'}
            aria-hidden={!expandedGroups.specs}
            inert={!expandedGroups.specs}
          >
            <div className="sb-accordion-inner">
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {availableSpecs.map((spec) => {
                  const active = selectedSpec === spec;
                  return (
                    <button
                      key={spec}
                      type="button"
                      onClick={() => {
                        setSelectedSpec((prev) => (prev === spec ? '' : spec));
                        setPage(1);
                      }}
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
        </div>
      )}
    </div>
  );

  const gridColumnClass =
    layoutVariant === 'editorial-gallery'
      ? desktopSidebarOpen
        ? 'grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3'
        : 'grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4'
      : layoutVariant === 'express-mobile'
        ? desktopSidebarOpen
          ? 'grid-cols-2 gap-x-3 gap-y-5 sm:gap-y-7 lg:grid-cols-3'
          : 'grid-cols-2 gap-x-3 gap-y-5 sm:gap-y-7 lg:grid-cols-4'
        : desktopSidebarOpen
          ? 'grid-cols-2 gap-x-4 gap-y-9 sm:gap-y-12 lg:grid-cols-3'
          : 'grid-cols-2 gap-x-4 gap-y-9 sm:gap-y-12 lg:grid-cols-4';

  return (
    <section ref={catalogSectionRef} className="w-full scroll-mt-24">
      <div
        className={`mx-auto max-w-7xl px-4 pb-5 sm:px-6 lg:px-8 ${
          isStandalonePage ? 'pt-8' : 'pt-10'
        }`}
      >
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
              ...(activeBuildObj ? [{ label: activeBuildObj.name }] : []),
              ...(selectedBrands.length === 1
                ? [{ label: selectedBrands[0] }]
                : selectedBrands.length > 1
                  ? [{ label: `${selectedBrands.length} Brands` }]
                  : []),
              ...(dealsOnly ? [{ label: 'Storefront Sales' }] : []),
            ]}
          />
        )}

        {/* Minimal Catalog Header & Streamlined 3-Control Toolbar */}
        <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-6 lg:flex-row lg:items-end">
          <div>
            <HeadingTag className="font-display text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
              {activeCategoryObj
                ? activeCategoryObj.name
                : activeBuildObj
                  ? activeBuildObj.name
                  : dealsOnly
                    ? `Storefront ${storeConfig.terminology.itemPlural} Sales`
                    : storeConfig.terminology.catalogTitle}
            </HeadingTag>
            <p className="mt-1.5 text-xs text-[var(--text-secondary)] sm:text-sm">
              <span className="font-mono-num font-medium text-[var(--text-primary)]">
                {loading ? 'Loading...' : `${totalCount} ${totalCount === 1 ? 'item' : 'items'}`}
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
              {selectedBrands.length > 0 && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span>
                    {selectedBrands.length === 1
                      ? selectedBrands[0]
                      : `${selectedBrands.length} brands (${selectedBrands.join(', ')})`}
                  </span>
                </>
              )}
            </p>
          </div>

          {/* Search + Sort + Responsive Filter Toggle */}
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
            }}
            toolname="search_hardware_catalog"
            tooldescription="Search and sort custom workstations, laptops, monitors, GPUs, and peripherals in the Space Builds catalog."
            className="flex flex-wrap items-center gap-2.5 sm:flex-nowrap"
          >
            <div className="relative w-full sm:w-64 sm:flex-none">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
              <input
                type="search"
                name="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={storeConfig.terminology.searchPlaceholder}
                aria-label="Search catalog products"
                toolparamdescription="Keyword search for product name, SKU, manufacturer brand, category, or technical specification."
                className="h-11 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-9 pr-3 text-sm text-[var(--text-primary)] outline-none transition-colors focus:border-[var(--brand-primary)]"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
            </div>

            <label htmlFor="catalog-sort-select" className="sr-only">
              Sort catalog items
            </label>
            <select
              id="catalog-sort-select"
              name="sort"
              value={sortMode}
              onChange={(e) => {
                setSortMode(e.target.value as SortMode);
                setPage(1);
              }}
              toolparamdescription="Result sort order: featured, price-asc, price-desc, or stock-desc."
              className="h-11 min-w-0 flex-1 cursor-pointer border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] outline-none transition-colors hover:border-[var(--brand-primary)] focus:border-[var(--brand-primary)] sm:flex-none"
              style={{ borderRadius: 'var(--radius-button)' }}
              aria-label="Sort catalog"
            >
              <option value="featured">Featured</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="stock-desc">Highest Stock</option>
            </select>

            {/* Desktop Toolbar Filter Reopen Toggle when Collapsed (lg+) */}
            {!desktopSidebarOpen && (
              <button
                type="button"
                onClick={toggleDesktopSidebar}
                aria-expanded={false}
                aria-controls="catalog-desktop-sidebar"
                className={`hidden h-11 shrink-0 items-center gap-2 border px-3.5 text-xs font-semibold transition-colors lg:inline-flex ${
                  activeFilterCount > 0
                    ? 'border-[var(--brand-primary)] bg-[var(--surface-tint)] text-[var(--on-surface-tint)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]'
                }`}
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Show Filters</span>
                {activeFilterCount > 0 && (
                  <span className="font-mono-num">({activeFilterCount})</span>
                )}
              </button>
            )}

            {/* Mobile & Tablet Slide-Over Drawer Toggle (< lg) */}
            <button
              type="button"
              onClick={openMobileDrawer}
              aria-expanded={mobileDrawerOpen}
              aria-controls="catalog-mobile-filter-drawer"
              className={`inline-flex h-11 shrink-0 items-center gap-2 border px-3.5 text-xs font-semibold transition-colors lg:hidden ${
                mobileDrawerOpen || activeFilterCount > 0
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
          </form>
        </div>
      </div>

      {/* Predictable Single-Row Sticky Catalog Category & Filter Bar */}
      <StickySubnav
        ariaLabel="Catalog categories and filters"
        sectionLabel="Catalog"
        items={subnavItems}
        activeId={subnavActiveId}
        scrollToContentOnSelect
        trailingClassName={desktopSidebarOpen ? 'lg:hidden' : ''}
        trailingSlot={
          <>
            <button
              type="button"
              onClick={openMobileDrawer}
              aria-expanded={mobileDrawerOpen}
              aria-controls="catalog-mobile-filter-drawer"
              className={`inline-flex h-9 min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap border px-3 text-xs font-semibold transition-colors lg:hidden ${
                mobileDrawerOpen || activeFilterCount > 0
                  ? 'border-[var(--brand-primary)] bg-[var(--surface-tint)] text-[var(--on-surface-tint)]'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]'
              }`}
              style={{ borderRadius: 'var(--radius-button)' }}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
              <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
            </button>
            {!desktopSidebarOpen && (
              <button
                type="button"
                onClick={toggleDesktopSidebar}
                aria-expanded={false}
                aria-controls="catalog-desktop-sidebar"
                className={`hidden h-9 min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap border px-3 text-xs font-semibold transition-colors lg:inline-flex ${
                  activeFilterCount > 0
                    ? 'border-[var(--brand-primary)] bg-[var(--surface-tint)] text-[var(--on-surface-tint)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]'
                }`}
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
                <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
              </button>
            )}
          </>
        }
      />

      <div className="mx-auto max-w-7xl px-4 pb-12 pt-5 sm:px-6 lg:px-8">
        {/* Setup Filter Pills: Wrapped on Mobile/Tablet, Single-Line on Laptops & Desktops */}
        {builds.length > 0 && (
          <div className="space-y-3">
            <div
              className="flex flex-wrap items-center gap-2 lg:flex-nowrap lg:justify-between lg:gap-1 xl:gap-2"
              role="group"
              aria-label="Filter hardware by setup persona"
            >
              <button
                type="button"
                onClick={() => {
                  setSelectedBuildName('');
                  setPage(1);
                }}
                aria-pressed={selectedBuildName === ''}
                className={`sb-setup-pill inline-flex shrink-0 items-center whitespace-nowrap border px-3 py-1.5 text-xs font-semibold lg:px-1.5 lg:py-1.5 lg:text-[11px] xl:px-2.5 xl:text-xs 2xl:px-3 ${
                  selectedBuildName === ''
                    ? 'border-[var(--brand-primary)] bg-[var(--surface-tint)] text-[var(--on-surface-tint)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]'
                }`}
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
                    onClick={() => {
                      setSelectedBuildName((prev) =>
                        prev.toLowerCase() === b.name.toLowerCase() ? '' : b.name
                      );
                      setPage(1);
                    }}
                    aria-pressed={active}
                    className={`sb-setup-pill inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border px-3 py-1.5 text-xs font-semibold lg:gap-1 lg:px-1.5 lg:py-1.5 lg:text-[11px] xl:gap-1.5 xl:px-2.5 xl:text-xs 2xl:px-3 ${
                      active
                        ? 'text-[var(--text-primary)] shadow-xs'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]'
                    }`}
                    style={{
                      borderColor: active ? persona.accentColor : undefined,
                      backgroundColor: active
                        ? `color-mix(in srgb, ${persona.accentColor} 14%, var(--bg-surface))`
                        : undefined,
                    }}
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-full lg:h-1.5 lg:w-1.5 xl:h-2 xl:w-2"
                      style={{ backgroundColor: persona.accentColor }}
                      aria-hidden="true"
                    />
                    <span>{b.name}</span>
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

        {/* Main Split: Animated Collapsible Left Filter Sidebar (Desktop lg+) + Vertical Filter Rail + Product Grid */}
        <div
          ref={splitLayoutRef}
          className={`mt-6 flex flex-col gap-6 lg:flex-row lg:items-start ${
            desktopSidebarOpen ? 'lg:gap-6' : 'lg:gap-4'
          }`}
        >
          <div
            id="catalog-desktop-sidebar-shell"
            data-open={desktopSidebarOpen ? 'true' : 'false'}
            className="sb-sidebar-shell relative hidden shrink-0 lg:sticky lg:top-[calc(var(--header-height,64px)+var(--subnav-height,44px)+1rem)] lg:block"
          >
            {desktopSidebarOpen ? (
              <aside
                id="catalog-desktop-sidebar"
                aria-label="Catalog filters sidebar"
                onAnimationEnd={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (desktopSidebarClosing) {
                    finishDesktopSidebarCollapse();
                  } else if (desktopSidebarAnimatingIn) {
                    setDesktopSidebarAnimatingIn(false);
                  }
                }}
                className={`sb-sidebar-panel no-scrollbar w-[252px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 lg:max-h-[calc(100vh-var(--header-height,64px)-var(--subnav-height,44px)-2rem)] lg:overflow-y-auto ${
                  desktopSidebarClosing
                    ? 'sb-sidebar-leaving'
                    : desktopSidebarAnimatingIn
                      ? 'sb-sidebar-entering'
                      : ''
                }`}
                style={{ borderRadius: 'var(--radius-card)' }}
              >
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
                  <span className="font-display text-sm font-bold text-[var(--text-primary)]">
                    Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                  </span>
                  <div className="flex items-center gap-2">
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
                      id="catalog-desktop-sidebar-collapse"
                      onClick={toggleDesktopSidebar}
                      aria-expanded={desktopSidebarOpen && !desktopSidebarClosing}
                      aria-controls="catalog-desktop-sidebar"
                      aria-label="Hide filters"
                      title="Hide filters"
                      data-direction="collapse"
                      className="sb-filter-arrow-btn h-8 w-8 shrink-0"
                    >
                      <ChevronLeft className="sb-filter-arrow-icon h-4 w-4" />
                    </button>
                  </div>
                </div>

                {renderFilterGroups('desktop-sidebar')}
              </aside>
            ) : (
              <button
                type="button"
                id="catalog-desktop-sidebar-expand"
                onClick={toggleDesktopSidebar}
                aria-expanded={false}
                aria-controls="catalog-desktop-sidebar"
                aria-label="Show filters"
                title="Show filters"
                data-direction="expand"
                className="sb-filter-arrow-btn sb-rail-in relative flex w-11 flex-col items-center gap-2.5 px-1.5 py-3.5"
              >
                <SlidersHorizontal className="h-4 w-4 shrink-0" />
                <span
                  className="text-[10px] font-bold uppercase tracking-[0.16em]"
                  style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
                >
                  Filters
                </span>
                {activeFilterCount > 0 && (
                  <span
                    className="font-mono-num inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1 text-[10px] font-bold"
                    style={{
                      backgroundColor: 'var(--brand-primary)',
                      color: 'var(--on-primary)',
                    }}
                  >
                    {activeFilterCount}
                  </span>
                )}
                <ChevronRight className="sb-filter-arrow-icon h-4 w-4 shrink-0" />
              </button>
            )}
          </div>

          {/* Product Column */}
          <div className="min-w-0 flex-1">
            {/* Removable Active-Filter Chips Above Grid */}
            {activeChips.length > 0 && (
              <div
                className="mb-5 flex flex-wrap items-center gap-2"
                role="region"
                aria-label="Active catalog filters"
              >
                {activeChips.map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => handleRemoveChip(chip.field, chip.value)}
                    aria-label={`Remove ${chip.label} filter`}
                    className="inline-flex h-8 items-center gap-1.5 border border-[var(--brand-primary)] bg-[var(--surface-tint)] px-2.5 text-xs font-semibold text-[var(--on-surface-tint)] transition-colors hover:opacity-85"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    <span>{chip.label}</span>
                    <X className="h-3.5 w-3.5 shrink-0" />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="px-2 py-1 text-xs font-semibold text-[var(--brand-primary-ink)] hover:underline"
                >
                  Reset all
                </button>
              </div>
            )}

            {/* Gallery-Clean Studio Product Grid */}
            {loading ? (
              <div className={`grid ${gridColumnClass}`}>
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
                className="border border-red-500/40 bg-red-500/10 p-10 text-center"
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
                className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-12 text-center"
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
                  className={`grid ${gridColumnClass}`}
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
                                className="sb-hover-reveal-cta absolute bottom-3 right-3 h-9 items-center gap-1.5 whitespace-nowrap px-3.5 text-xs font-semibold shadow-sm transition-[transform,opacity] duration-200 translate-y-1.5 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 focus-visible:translate-y-0 focus-visible:opacity-100 active:scale-[0.97]"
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
                          <div
                            className={`mt-3 flex gap-2 ${
                              showPersistentFooterCta ? 'flex-col sm:flex-row sm:items-center' : 'items-center'
                            }`}
                          >
                            {showPersistentFooterCta && (
                              <button
                                type="button"
                                onClick={() => onAddStandaloneItem(product)}
                                className="inline-flex h-11 w-full items-center justify-center gap-1.5 whitespace-nowrap px-3 text-xs font-semibold transition-transform active:scale-[0.98] sm:flex-1"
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
                                  className={`inline-flex h-11 items-center justify-center gap-1.5 whitespace-nowrap border px-3 text-xs font-semibold transition-colors ${
                                    showPersistentFooterCta ? 'w-full sm:w-auto sm:shrink-0' : 'w-full'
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
          </div>
        </div>
      </div>

      {/* Mobile & Tablet Slide-Over Filter Drawer (< lg) */}
      {mobileDrawerMounted && (
        <div
          id="catalog-mobile-filter-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Filter Hardware"
          className="fixed inset-0 z-50 flex justify-end lg:hidden"
        >
          <div
            className={`fixed inset-0 bg-slate-950/60 backdrop-blur-xs ${
              mobileDrawerClosing ? 'sb-backdrop-out' : 'sb-backdrop-in'
            }`}
            onClick={closeMobileDrawer}
            aria-hidden="true"
          />
          <div
            ref={mobileDrawerPanelRef}
            onAnimationEnd={(e) => {
              if (e.target === e.currentTarget && mobileDrawerClosing) {
                finishCloseMobileDrawer();
              }
            }}
            className={`relative z-10 flex h-full w-full max-w-[340px] flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl ${
              mobileDrawerClosing ? 'sb-drawer-out' : 'sb-drawer-in'
            }`}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-4 py-3.5">
              <div className="flex items-center gap-2.5">
                <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                  Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                </h2>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="text-xs font-semibold text-[var(--brand-primary-ink)] hover:underline"
                  >
                    Reset all
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={closeMobileDrawer}
                aria-label="Close filters drawer"
                className="inline-flex h-11 w-11 items-center justify-center border border-[var(--border-hairline)] text-[var(--text-secondary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]"
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3">
              {renderFilterGroups('mobile-drawer')}
            </div>

            <div className="sb-safe-bottom sticky bottom-0 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 pt-3">
              <button
                type="button"
                onClick={closeMobileDrawer}
                className="inline-flex h-11 w-full items-center justify-center text-sm font-semibold transition-opacity hover:opacity-90"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--on-primary)',
                  borderRadius: 'var(--radius-button)',
                }}
              >
                {loading
                  ? 'Updating...'
                  : `Show ${totalCount} ${totalCount === 1 ? 'Item' : 'Items'}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
