import React from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Layers,
  Plus,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Truck,
} from 'lucide-react';
import { storeConfig } from '../config/store.config';
import type { StorefrontLayoutVariant } from '../theme';
import type { CurrencyConfig, CustomBuild, Product, SavedBuild } from '../types';
import { apiRequest } from '../lib/api';
import { resolveProductBuilds } from '../lib/buildBridge';
import { copyToClipboard } from '../lib/clipboard';
import { formatMoney, getDisplayProductPrices } from '../lib/currency';
import { getPersonaProfile, getPersonaSurfaceStyle, STOREFRONT_TRUST_STANDARD } from '../lib/personaProfiles';
import { buildTechnicalSpecBreakdown } from '../lib/productSpecs';
import { resolveActiveSectionId } from '../lib/stickySubnav';
import { trackEcommerceEvent } from './ClientSeoAndAnalytics';
import { Breadcrumbs } from './Breadcrumbs';
import { HardwareVisual } from './HardwareVisual';
import { StickySubnav, scrollElementBelowStickyNav } from './StickySubnav';

interface ProductDetailViewProps {
  slug: string;
  allBuilds?: CustomBuild[];
  currency: CurrencyConfig;
  layoutVariant?: StorefrontLayoutVariant;
  customerAuthenticated?: boolean;
  customerSavedBuilds?: SavedBuild[];
  onSavedBuildUpdated?: (savedBuild: SavedBuild) => void;
  onResumeSavedBuild?: (savedBuild: SavedBuild) => void;
  onBackToShop: () => void;
  onNavigate?: (path: string) => void;
  onOpenProduct: (slug: string) => void;
  onAddStandaloneItem: (product: Product) => void;
  onLaunchBuildByName: (buildName: string) => void;
  onLoadProductIntoBuild?: (buildSlug: string, productSku: string) => void;
  onOpenPolicy?: (slug: string) => void;
  onProductLoaded?: (product: Product) => void;
  comparedSkus?: string[];
  onToggleCompare?: (product: Product) => void;
}

export const ProductDetailView: React.FC<ProductDetailViewProps> = ({
  slug,
  allBuilds = [],
  currency,
  layoutVariant = 'command-deck',
  customerAuthenticated = false,
  customerSavedBuilds = [],
  onSavedBuildUpdated,
  onResumeSavedBuild,
  onBackToShop,
  onNavigate,
  onOpenProduct,
  onAddStandaloneItem,
  onLaunchBuildByName,
  onLoadProductIntoBuild,
  onOpenPolicy,
  onProductLoaded,
  comparedSkus = [],
  onToggleCompare,
}) => {
  const [product, setProduct] = React.useState<Product | null>(null);
  const [relatedProducts, setRelatedProducts] = React.useState<Product[]>([]);
  const [openSpecGroups, setOpenSpecGroups] = React.useState<Record<string, boolean>>({});
  const [copiedSpecs, setCopiedSpecs] = React.useState(false);
  const [specCopyFallback, setSpecCopyFallback] = React.useState('');
  const [selectedBuildSlug, setSelectedBuildSlug] = React.useState('');
  const [selectedImageIdx, setSelectedImageIdx] = React.useState(0);
  const [selectedSavedIdByBuild, setSelectedSavedIdByBuild] = React.useState<Record<string, string>>({});
  const [savedUpdateStatus, setSavedUpdateStatus] = React.useState<
    Record<string, { message: string; isError?: boolean; updatedBuild?: SavedBuild }>
  >({});
  const [updatingSavedBuildSlug, setUpdatingSavedBuildSlug] = React.useState<string | null>(null);
  const [openFaqIdx, setOpenFaqIdx] = React.useState<number | null>(0);
  const [error, setError] = React.useState('');
  const [activeSectionId, setActiveSectionId] = React.useState('overview');
  const overviewSectionRef = React.useRef<HTMLDivElement | null>(null);
  const buildsSectionRef = React.useRef<HTMLElement | null>(null);
  const specsSectionRef = React.useRef<HTMLElement | null>(null);
  const addonsSectionRef = React.useRef<HTMLElement | null>(null);
  const faqsSectionRef = React.useRef<HTMLElement | null>(null);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const onScroll = () => {
      const candidateRefs: Array<{ id: string; el: HTMLElement | null }> = [
        { id: 'overview', el: overviewSectionRef.current },
        { id: 'builds', el: buildsSectionRef.current },
        { id: 'specs', el: specsSectionRef.current },
        { id: 'addons', el: addonsSectionRef.current },
        { id: 'faqs', el: faqsSectionRef.current },
      ];
      const positions = candidateRefs
        .map((c) => (c.el ? { id: c.id, top: c.el.getBoundingClientRect().top } : null))
        .filter((x): x is { id: string; top: number } => Boolean(x));
      if (positions.length > 0) {
        const nextId = resolveActiveSectionId(positions, 148);
        setActiveSectionId((prev) => (prev === nextId ? prev : nextId));
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [slug, product?.sku]);

  React.useEffect(() => {
    let active = true;
    setError('');
    setCopiedSpecs(false);
    apiRequest<{ product: Product; relatedProducts: Product[] }>(
      `/api/catalog/products/${encodeURIComponent(slug)}`
    )
      .then((res) => {
        if (!active) return;
        setProduct(res.product);
        setSelectedImageIdx(0);
        setRelatedProducts(res.relatedProducts);
        const initialBreakdown = buildTechnicalSpecBreakdown(res.product);
        const firstGroupId = initialBreakdown.groups[0]?.id;
        setOpenSpecGroups(firstGroupId ? { [firstGroupId]: true } : {});
        setOpenFaqIdx(0);
        onProductLoaded?.(res.product);
        trackEcommerceEvent('view_item', {
          sku: res.product.sku,
          name: res.product.name,
          category: res.product.category,
          priceUsd: res.product.salePriceUsd ?? res.product.priceUsd,
        });
      })
      .catch((err) => {
        if (active) setError((err as Error).message);
      });
    return () => {
      active = false;
    };
  }, [slug, onProductLoaded]);

  const buildMatches = React.useMemo(
    () => (product ? resolveProductBuilds(product, allBuilds) : []),
    [product, allBuilds]
  );

  React.useEffect(() => {
    if (buildMatches.length > 0 && !buildMatches.some((m) => m.build.slug === selectedBuildSlug)) {
      setSelectedBuildSlug(buildMatches[0].build.slug);
    }
  }, [buildMatches, selectedBuildSlug]);

  if (error) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onBackToShop}
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--brand-primary-ink)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Catalog
        </button>
        <p className="mt-4 text-sm text-[var(--status-danger-ink)]">{error}</p>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-16 text-sm text-[var(--text-secondary)]">
        Loading product specifications...
      </div>
    );
  }

  const prices = getDisplayProductPrices(product, currency);
  const breakdown = buildTechnicalSpecBreakdown(product);
  const allSpecGroupsExpanded =
    breakdown.groups.length > 0 && breakdown.groups.every((group) => Boolean(openSpecGroups[group.id]));
  const expandedCount = breakdown.groups.filter((group) => Boolean(openSpecGroups[group.id])).length;
  const targetBuildSlug = selectedBuildSlug || buildMatches[0]?.build.slug || '';
  const targetBuildMatch = buildMatches.find((m) => m.build.slug === targetBuildSlug) || buildMatches[0];

  const toggleSpecGroup = (groupId: string) => {
    setOpenSpecGroups((prev) => ({
      ...prev,
      [groupId]: !prev[groupId],
    }));
  };

  const setAllSpecGroups = (open: boolean) => {
    const next: Record<string, boolean> = {};
    for (const group of breakdown.groups) {
      next[group.id] = open;
    }
    setOpenSpecGroups(next);
  };

  const handleOpenFullSpecsAndScroll = () => {
    setAllSpecGroups(true);
    scrollElementBelowStickyNav(specsSectionRef.current);
  };

  const handleCopySpecSheet = async () => {
    const lines: string[] = [
      `${product.name} (${product.sku})`,
      `Brand: ${product.brand} | Category: ${product.category} — ${product.subcategory}`,
      '',
    ];
    for (const group of breakdown.groups) {
      lines.push(`[${group.title}]`);
      for (const row of group.rows) {
        lines.push(`- ${row.label}: ${row.value}`);
      }
      lines.push('');
    }
    const text = lines.join('\n');
    const ok = await copyToClipboard(text);
    if (ok) {
      setSpecCopyFallback('');
      setCopiedSpecs(true);
      window.setTimeout(() => setCopiedSpecs(false), 2000);
    } else {
      setCopiedSpecs(false);
      setSpecCopyFallback(text);
    }
  };

  const subnavItems = [
    {
      id: 'overview',
      label: 'Overview',
      onSelect: () => {
        setActiveSectionId('overview');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
    },
    ...(buildMatches.length > 0
      ? [
          {
            id: 'builds',
            label: 'Builds',
            badge: buildMatches.length,
            onSelect: () => {
              setActiveSectionId('builds');
              scrollElementBelowStickyNav(buildsSectionRef.current);
            },
          },
        ]
      : []),
    {
      id: 'specs',
      label: 'Specs',
      onSelect: () => {
        setActiveSectionId('specs');
        scrollElementBelowStickyNav(specsSectionRef.current);
      },
    },
    {
      id: 'addons',
      label: 'Add-Ons',
      onSelect: () => {
        setActiveSectionId('addons');
        scrollElementBelowStickyNav(addonsSectionRef.current);
      },
    },
    ...(product.aeoFaqs.length > 0
      ? [
          {
            id: 'faqs',
            label: 'FAQs',
            onSelect: () => {
              setActiveSectionId('faqs');
              scrollElementBelowStickyNav(faqsSectionRef.current);
            },
          },
        ]
      : []),
  ];

  return (
    <div className="w-full">
      <div
        className={`mx-auto max-w-7xl px-4 pb-3 sm:px-6 lg:px-8 ${
          layoutVariant === 'express-mobile' ? 'pt-5 sm:pt-6' : 'pt-8'
        }`}
      >
        <Breadcrumbs
          items={[
            { label: 'Home', href: '/', onClick: () => onNavigate?.('/') },
            { label: storeConfig.terminology.catalogTitle, href: '/shop', onClick: onBackToShop },
            {
              label: product.category,
              href: `/categories/${product.categorySlug}`,
              onClick: () =>
                onNavigate ? onNavigate(`/categories/${product.categorySlug}`) : onBackToShop(),
            },
            { label: product.name },
          ]}
        />
      </div>

      <StickySubnav
        ariaLabel="Product detail sections"
        listRole="group"
        items={subnavItems}
        activeId={activeSectionId}
        leadingSlot={
          <button
            type="button"
            onClick={onBackToShop}
            className="inline-flex h-10 min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap pr-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            aria-label="Back to Catalog"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Catalog</span>
          </button>
        }
        trailingSlot={
          <button
            type="button"
            onClick={() => onAddStandaloneItem(product)}
            className="inline-flex h-9 min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap px-3 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--on-primary)',
              borderRadius: 'var(--radius-button)',
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add · {formatMoney(prices.effective, currency)}</span>
          </button>
        }
      />

      <div
        ref={overviewSectionRef}
        className={`mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 ${
          layoutVariant === 'express-mobile' ? 'py-5 sm:py-7' : 'py-8'
        }`}
      >

      {layoutVariant === 'performance-lab' && (
        <div
          className="mb-6 grid grid-cols-2 gap-3 border border-[var(--border-hairline)] border-t-2 border-t-[var(--brand-primary)] bg-[var(--bg-surface)] px-4 py-3 font-mono-num text-[11px] sm:grid-cols-4"
          style={{ borderRadius: 'var(--radius-card)' }}
        >
          <div>
            <span className="block text-[10px] uppercase text-[var(--text-secondary)]">SKU</span>
            <span className="font-bold text-[var(--text-primary)]">{product.sku}</span>
          </div>
          <div>
            <span className="block text-[10px] uppercase text-[var(--text-secondary)]">Category</span>
            <span className="truncate font-bold text-[var(--text-primary)]">{product.subcategory}</span>
          </div>
          <div>
            <span className="block text-[10px] uppercase text-[var(--text-secondary)]">Swap Pool</span>
            <span className="font-bold text-[var(--brand-primary-ink)]">{product.swapGroup}</span>
          </div>
          <div>
            <span className="block text-[10px] uppercase text-[var(--text-secondary)]">Availability</span>
            <span
              className="font-bold"
              style={{
                color: product.stockQty > 0 ? 'var(--status-success-ink)' : 'var(--status-danger-ink)',
              }}
            >
              {product.stockQty > 0 ? `${product.stockQty} IN STOCK` : 'BACKORDER'}
            </span>
          </div>
        </div>
      )}

      {layoutVariant === 'blueprint-grid' && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 font-mono-num text-[11px] uppercase tracking-[0.12em]">
          <span className="text-[var(--brand-primary-ink)]">DOC // PART SHEET · {product.sku}</span>
          <span className="text-[var(--text-secondary)]">SLOT: {product.swapGroup}</span>
        </div>
      )}

      {/* Theme-Differentiated Two-Column Gallery Purchase Module */}
      <div
        className={`grid grid-cols-1 gap-8 lg:grid-cols-12 ${
          layoutVariant === 'editorial-gallery' ? 'lg:gap-16' : 'lg:gap-12'
        }`}
      >
        <div
          className={`lg:sticky lg:self-start ${
            layoutVariant === 'editorial-gallery' ? 'lg:col-span-7' : 'lg:col-span-6'
          }`}
          style={{
            top: 'calc(var(--header-height, 64px) + var(--subnav-height, 44px) + 1rem)',
          }}
        >
          {(() => {
            const gallery = product.images && product.images.length > 0
              ? [...product.images].sort((a, b) => a.sortOrder - b.sortOrder)
              : [];
            const activeImg = gallery[selectedImageIdx] || gallery.find((g) => g.isPrimary) || gallery[0];
            return (
              <>
                <HardwareVisual
                  swapGroup={product.swapGroup}
                  category={product.category}
                  subcategory={product.subcategory}
                  name={activeImg?.alt || product.name}
                  imageUrl={activeImg?.url || product.imageUrl}
                  priority
                  className="aspect-[4/3] w-full"
                />
                {gallery.length > 1 && (
                  <div className="mt-3 grid grid-cols-5 gap-2" role="list" aria-label="Product gallery">
                    {gallery.map((img, idx) => (
                      <button
                        key={`${img.url}-${idx}`}
                        type="button"
                        onClick={() => setSelectedImageIdx(idx)}
                        className={`aspect-square overflow-hidden border bg-[var(--bg-surface)] p-1 transition ${
                          idx === selectedImageIdx
                            ? 'border-[var(--brand-primary)] ring-1 ring-[var(--brand-primary)]'
                            : 'border-[var(--border-hairline)] hover:border-[var(--brand-primary)]'
                        }`}
                        style={{ borderRadius: 'var(--radius-button)' }}
                        aria-label={img.alt || `View image ${idx + 1}`}
                      >
                        <img
                          src={img.thumbUrl || img.url}
                          alt={img.alt || product.name}
                          className="h-full w-full object-contain"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </>
            );
          })()}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
            <span>
              SKU <span className="font-mono-num font-medium text-[var(--text-primary)]">{product.sku}</span>
            </span>
            <span>
              {product.stockQty > 0 ? `${product.stockQty} in stock` : 'Backorder'} · {product.swapGroup}
            </span>
          </div>
        </div>

        <div className={layoutVariant === 'editorial-gallery' ? 'lg:col-span-5' : 'lg:col-span-6'}>
          <div className="flex flex-col">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--brand-primary-ink)]">
              {product.brand} · {product.subcategory}
            </p>

            <h1 className="font-display mt-2 text-2xl font-bold leading-tight tracking-tight text-[var(--text-primary)] sm:text-3xl">
              {product.name}
            </h1>

            <div className="mt-4 flex flex-wrap items-baseline gap-3 border-b border-[var(--border-hairline)] pb-5">
              <span className="font-mono-num text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
                {formatMoney(prices.effective, currency)}
              </span>
              {prices.onSale && (
                <>
                  <span className="font-mono-num text-base text-[var(--text-secondary)] line-through">
                    {formatMoney(prices.base, currency)}
                  </span>
                  <span className="text-xs font-semibold text-[var(--status-sale-ink)]">
                    {product.saleBadgeText || 'Storefront Sale'}
                  </span>
                </>
              )}
            </div>

            {layoutVariant === 'creator-workspace' ? (
              <div
                className="mt-5 border border-[var(--border-hairline)] bg-[var(--surface-tint)] p-4 text-sm leading-relaxed text-[var(--on-surface-tint)]"
                style={{ borderRadius: 'var(--radius-card)' }}
              >
                {product.geoSummary}
              </div>
            ) : (
              <p className="mt-5 text-sm leading-relaxed text-[var(--text-secondary)]">
                {product.geoSummary}
              </p>
            )}
          </div>

          {/* Concise At-a-Glance Hardware Highlights */}
          <div className="mt-6 border-t border-[var(--border-hairline)] pt-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                Key Specifications
              </h2>
              <button
                type="button"
                onClick={handleOpenFullSpecsAndScroll}
                className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-[var(--brand-primary-ink)] transition-colors hover:opacity-80"
              >
                <span>Full Component Breakdown</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </div>
            <dl className="mt-3 divide-y divide-[var(--border-hairline)] text-sm">
              {breakdown.highlights.map((row) => (
                <div key={row.label} className="grid grid-cols-1 gap-1 py-2.5 sm:grid-cols-12 sm:gap-4">
                  <dt className="text-xs font-medium text-[var(--text-secondary)] sm:col-span-5 sm:text-[13px]">
                    {row.label}
                  </dt>
                  <dd
                    className={`font-medium text-[var(--text-primary)] sm:col-span-7 ${
                      row.mono ? 'font-mono-num text-[13px]' : ''
                    }`}
                  >
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Primary Contiguous Actions + Build Bridge Selector */}
          <div className="mt-7 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <button
                type="button"
                onClick={() => onAddStandaloneItem(product)}
                className="inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap px-6 text-sm font-semibold transition-transform active:scale-[0.98]"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--on-primary)',
                  borderRadius: 'var(--radius-button)',
                }}
              >
                <Plus className="h-4 w-4 shrink-0" />
                <span>Add to Bag</span>
              </button>

              {targetBuildMatch ? (
                onLoadProductIntoBuild ? (
                  <button
                    type="button"
                    onClick={() => onLoadProductIntoBuild(targetBuildMatch.build.slug, product.sku)}
                    className="inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary-ink)]"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    <SlidersHorizontal className="h-4 w-4 shrink-0 text-[var(--brand-primary-ink)]" />
                    <span>Add to {targetBuildMatch.build.name} Build</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onLaunchBuildByName(targetBuildMatch.build.name)}
                    className="inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary-ink)]"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    <SlidersHorizontal className="h-4 w-4 shrink-0 text-[var(--brand-primary-ink)]" />
                    <span>Configure in {targetBuildMatch.build.name}</span>
                  </button>
                )
              ) : (
                product.builds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onLaunchBuildByName(product.builds[0])}
                    className="inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary-ink)]"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    <SlidersHorizontal className="h-4 w-4 shrink-0 text-[var(--brand-primary-ink)]" />
                    <span>Configure in {product.builds[0]}</span>
                  </button>
                )
              )}
              {storeConfig.features.enableProductComparison && onToggleCompare && (() => {
                const isCompared = comparedSkus.includes(product.sku);
                return (
                  <button
                    type="button"
                    onClick={() => onToggleCompare(product)}
                    aria-pressed={isCompared}
                    className={`inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap border px-4 text-sm font-semibold transition-colors ${
                      isCompared
                        ? 'border-[var(--brand-primary)] bg-[var(--surface-tint)] text-[var(--on-surface-tint)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]'
                    }`}
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    {isCompared ? <Check className="h-4 w-4 shrink-0" /> : <ArrowLeftRight className="h-4 w-4 shrink-0" />}
                    <span>{isCompared ? 'In Comparison' : 'Compare'}</span>
                  </button>
                );
              })()}
            </div>

            {buildMatches.length > 1 && onLoadProductIntoBuild && (
              <div
                className="flex flex-wrap items-center gap-2 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/60 px-3.5 py-2.5 text-xs"
                style={{ borderRadius: 'var(--radius-card)' }}
              >
                <label htmlFor="pdp-target-build" className="font-semibold text-[var(--text-primary)]">
                  Target setup:
                </label>
                <select
                  id="pdp-target-build"
                  value={targetBuildSlug}
                  onChange={(e) => setSelectedBuildSlug(e.target.value)}
                  className="h-8 flex-1 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] outline-none focus:border-[var(--brand-primary)]"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  {buildMatches.map((m) => (
                    <option key={m.build.id} value={m.build.slug}>
                      {m.build.name}
                      {m.matchedSlot ? ` (${m.matchedSlot.roleLabel})` : ' (Compatible Add-On)'}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => onLoadProductIntoBuild(targetBuildSlug, product.sku)}
                  className="inline-flex h-8 items-center gap-1 font-semibold text-[var(--brand-primary-ink)] hover:underline"
                >
                  <span>Load in Configurator</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Trust & Warranty Micro-Copy */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--border-hairline)] pt-3.5 text-xs text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <Truck className="h-3.5 w-3.5 text-[var(--brand-primary-ink)]" />
                <span>{STOREFRONT_TRUST_STANDARD.shipWindow}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--status-success-ink)]" />
                <span>{STOREFRONT_TRUST_STANDARD.warrantyLabel}</span>
              </span>
              {onOpenPolicy && (
                <button
                  type="button"
                  onClick={() => onOpenPolicy('return-policy')}
                  className="inline-flex items-center gap-1 font-semibold text-[var(--brand-primary-ink)] underline-offset-4 hover:underline"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>30-Day Return Policy</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Featured in Custom Builds — Catalog <-> Builds Bidirectional Bridge (Phase 2.3) */}
      {buildMatches.length > 0 && (
        <section
          id="featured-builds"
          ref={buildsSectionRef}
          className="mt-14 scroll-mt-36 border-t border-[var(--border-hairline)] pt-10"
          aria-labelledby="featured-builds-heading"
        >
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--brand-primary-ink)]">
                Bundle Compatibility &amp; Full-Stack Savings
              </p>
              <h2
                id="featured-builds-heading"
                className="font-display mt-1 text-xl font-bold text-[var(--text-primary)] sm:text-2xl"
              >
                Featured in These Custom Builds
              </h2>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Open any matching build with this item loaded directly into its compatible slot.
            </p>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {buildMatches.map((match) => {
              const bPersona = getPersonaProfile(match.build.slug, match.build.name);
              const bSurface = getPersonaSurfaceStyle(match.build.slug, match.build.name);
              const roleBadge =
                match.matchType === 'default_slot' && match.matchedSlot
                  ? `Curated default · ${match.matchedSlot.roleLabel}`
                  : match.matchType === 'compatible_swap' && match.matchedSlot
                    ? `Compatible swap · ${match.matchedSlot.roleLabel}`
                    : 'Compatible companion add-on';
              const matchingSavedBuilds = customerAuthenticated
                ? customerSavedBuilds.filter((sb) => sb.buildSlug === match.build.slug)
                : [];
              const targetSavedId =
                selectedSavedIdByBuild[match.build.slug] || matchingSavedBuilds[0]?.id || '';
              const targetSaved = matchingSavedBuilds.find((sb) => sb.id === targetSavedId);
              const cardFeedback = savedUpdateStatus[match.build.slug];

              const handleUpdateSavedBuild = async () => {
                if (!customerAuthenticated || !targetSaved || !product) return;
                setUpdatingSavedBuildSlug(match.build.slug);
                setSavedUpdateStatus((prev) => {
                  const next = { ...prev };
                  delete next[match.build.slug];
                  return next;
                });
                try {
                  const res = await apiRequest<{
                    savedBuild: SavedBuild;
                    appliedAction?: string;
                    targetSlotLabel?: string;
                  }>(`/api/account/builds/${encodeURIComponent(targetSaved.id)}`, {
                    method: 'PATCH',
                    body: { addProductSku: product.sku },
                  });
                  onSavedBuildUpdated?.(res.savedBuild);
                  trackEcommerceEvent('pdp_update_saved_build', {
                    savedBuildId: res.savedBuild.id,
                    buildSlug: match.build.slug,
                    sku: product.sku,
                    appliedAction: res.appliedAction,
                  });
                  setSavedUpdateStatus((prev) => ({
                    ...prev,
                    [match.build.slug]: {
                      message: `Updated "${res.savedBuild.customName}" (${
                        res.targetSlotLabel || 'compatible slot'
                      }).`,
                      updatedBuild: res.savedBuild,
                    },
                  }));
                } catch (err) {
                  setSavedUpdateStatus((prev) => ({
                    ...prev,
                    [match.build.slug]: {
                      message: (err as Error).message,
                      isError: true,
                    },
                  }));
                } finally {
                  setUpdatingSavedBuildSlug(null);
                }
              };

              return (
                <article
                  key={match.build.id}
                  className="sb-command-panel flex flex-col justify-between border border-[var(--border-hairline)] border-t-2 bg-[var(--bg-surface)] p-5"
                  style={{
                    borderRadius: 'var(--radius-card)',
                    borderTopColor: bSurface.accentColor,
                  }}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
                        style={{ color: bSurface.inkColor }}
                      >
                        <Layers className="h-3.5 w-3.5" />
                        <span>{match.build.name}</span>
                      </span>
                      <span className="font-mono-num text-[11px] font-semibold text-[var(--status-success-ink)]">
                        Up to {match.maxDiscountPercent}% off
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs font-semibold text-[var(--text-primary)]">
                      {roleBadge}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {bPersona.whoItIsFor}
                    </p>
                  </div>

                  <div className="mt-4 space-y-2">
                    <button
                      type="button"
                      onClick={() =>
                        onLoadProductIntoBuild
                          ? onLoadProductIntoBuild(match.build.slug, product.sku)
                          : onLaunchBuildByName(match.build.name)
                      }
                      className="inline-flex h-10 w-full items-center justify-center gap-2 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-4 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary-ink)]"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    >
                      <span>Load into {match.build.name}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>

                    {targetSaved && (
                      <div className="space-y-1.5 border-t border-[var(--border-hairline)] pt-2">
                        {matchingSavedBuilds.length > 1 && (
                          <select
                            aria-label={`Select saved ${match.build.name} build`}
                            value={targetSaved.id}
                            onChange={(e) =>
                              setSelectedSavedIdByBuild((prev) => ({
                                ...prev,
                                [match.build.slug]: e.target.value,
                              }))
                            }
                            className="h-8 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs text-[var(--text-primary)]"
                            style={{ borderRadius: 'var(--radius-button)' }}
                          >
                            {matchingSavedBuilds.map((sb) => (
                              <option key={sb.id} value={sb.id}>
                                {sb.customName}
                              </option>
                            ))}
                          </select>
                        )}
                        <button
                          type="button"
                          disabled={updatingSavedBuildSlug === match.build.slug}
                          onClick={handleUpdateSavedBuild}
                          className="inline-flex h-9 w-full items-center justify-center gap-1.5 border border-[var(--brand-primary)]/40 bg-[var(--surface-tint)] px-3 text-xs font-semibold text-[var(--brand-primary-ink)] transition-colors hover:border-[var(--brand-primary)]"
                          style={{ borderRadius: 'var(--radius-button)' }}
                        >
                          <span>
                            {updatingSavedBuildSlug === match.build.slug
                              ? 'Updating Saved Build...'
                              : `Update Saved: ${targetSaved.customName}`}
                          </span>
                        </button>
                      </div>
                    )}

                    {cardFeedback && (
                      <div
                        className={`flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 text-[11px] font-medium ${
                          cardFeedback.isError
                            ? 'bg-red-500/10 text-[var(--status-danger-ink)]'
                            : 'bg-emerald-500/10 text-[var(--status-success-ink)]'
                        }`}
                        style={{ borderRadius: 'var(--radius-button)' }}
                        role="status"
                      >
                        <span>{cardFeedback.message}</span>
                        {cardFeedback.updatedBuild && onResumeSavedBuild && (
                          <button
                            type="button"
                            onClick={() => onResumeSavedBuild(cardFeedback.updatedBuild!)}
                            className="font-bold underline underline-offset-2"
                          >
                            Resume
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Interactive Technical Specifications & Component Breakdown */}
      <section
        id="technical-specifications"
        ref={specsSectionRef}
        className="mt-16 scroll-mt-36 border-t border-[var(--border-hairline)] pt-12"
        aria-labelledby="tech-specs-heading"
      >
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--brand-primary-ink)]">
              Hardware Architecture &amp; Subsystem Matrix
            </p>
            <h2
              id="tech-specs-heading"
              className="font-display mt-1 text-xl font-bold text-[var(--text-primary)] sm:text-2xl"
            >
              Technical Specifications &amp; Component Breakdown
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              <span className="font-mono-num">{breakdown.groups.length}</span> subsystem sections ·{' '}
              <span className="font-mono-num">{breakdown.totalSpecCount}</span> verified specifications ·{' '}
              <span className="font-mono-num">{expandedCount}/{breakdown.groups.length}</span> expanded
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleCopySpecSheet}
              className="inline-flex h-11 items-center gap-1.5 whitespace-nowrap border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary-ink)]"
              style={{ borderRadius: 'var(--radius-button)' }}
            >
              {copiedSpecs ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[var(--status-success-ink)]" />
                  <span>Specs Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                  <span>Copy Spec Sheet</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setAllSpecGroups(!allSpecGroupsExpanded)}
              aria-expanded={allSpecGroupsExpanded}
              className="inline-flex h-11 items-center gap-1.5 whitespace-nowrap border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary-ink)]"
              style={{ borderRadius: 'var(--radius-button)' }}
            >
              <Layers className="h-3.5 w-3.5 text-[var(--brand-primary-ink)]" />
              <span>{allSpecGroupsExpanded ? 'Collapse All Subsystems' : 'Expand All Subsystems'}</span>
            </button>
          </div>
        </div>

        {specCopyFallback && (
          <div className="mt-4 space-y-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-3" style={{ borderRadius: 'var(--radius-button)' }}>
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              Clipboard access unavailable — copy specification sheet manually:
            </p>
            <textarea
              readOnly
              rows={4}
              value={specCopyFallback}
              aria-label="Manual specification sheet copy fallback"
              onFocus={(e) => e.currentTarget.select()}
              className="font-mono-num w-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2 text-xs text-[var(--text-primary)]"
              style={{ borderRadius: 'var(--radius-button)' }}
            />
          </div>
        )}

        <div className="mt-6 border-y border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)]">
          {breakdown.groups.map((group, index) => {
            const isOpen = Boolean(openSpecGroups[group.id]);
            const panelId = `spec-panel-${group.id}`;
            const headerId = `spec-header-${group.id}`;

            return (
              <div key={group.id} className="bg-[var(--bg-surface)]">
                <button
                  id={headerId}
                  type="button"
                  onClick={() => toggleSpecGroup(group.id)}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  className="flex w-full items-center justify-between gap-4 px-1 py-4 text-left transition-colors hover:bg-[var(--bg-surface-muted)]/60 sm:px-3"
                >
                  <div className="min-w-0 flex items-baseline gap-3">
                    <span className="font-mono-num shrink-0 text-[11px] font-semibold text-[var(--text-secondary)]">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="font-display text-sm font-semibold text-[var(--text-primary)] sm:text-[15px]">
                      {group.title}
                    </span>
                  </div>

                  <div className="flex min-w-0 items-center gap-3">
                    {!isOpen && (
                      <span className="hidden max-w-md truncate text-xs text-[var(--text-secondary)] md:block">
                        {group.summary}
                      </span>
                    )}
                    <span className="font-mono-num shrink-0 text-[11px] text-[var(--text-secondary)]">
                      {group.rows.length} {group.rows.length === 1 ? 'spec' : 'specs'}
                    </span>
                    {isOpen ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-[var(--brand-primary-ink)]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                    )}
                  </div>
                </button>

                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={headerId}
                  className="sb-accordion-grid"
                  data-open={isOpen ? 'true' : 'false'}
                >
                  <div className="sb-accordion-inner">
                    <dl className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/35 divide-y divide-[var(--border-hairline)] px-1 sm:px-3">
                      {group.rows.map((row) => (
                        <div
                          key={`${group.id}-${row.label}`}
                          className="grid grid-cols-1 gap-1 py-3 sm:grid-cols-12 sm:items-baseline sm:gap-6"
                        >
                          <dt className="text-xs font-medium text-[var(--text-secondary)] sm:col-span-4 sm:text-[13px]">
                            {row.label}
                          </dt>
                          <dd
                            className={`text-sm font-medium text-[var(--text-primary)] sm:col-span-8 ${
                              row.mono ? 'font-mono-num text-[13px]' : ''
                            }`}
                          >
                            {row.value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Essential Companions / Related Add-Ons Strip */}
      <section ref={addonsSectionRef} className="mt-16 scroll-mt-36 border-t border-[var(--border-hairline)] pt-12" aria-labelledby="related-addons-heading">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--brand-primary-ink)]">
              Essential Companions
            </p>
            <h2 id="related-addons-heading" className="font-display mt-1 text-xl font-bold text-[var(--text-primary)]">
              Recommended Add-Ons
            </h2>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Compatible extenders, input tools, sleeves, and power protection.
          </p>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-2 sm:gap-x-6 lg:grid-cols-4">
          {relatedProducts.map((addon) => {
            const addonPrices = getDisplayProductPrices(addon, currency);
            return (
              <article key={addon.sku} className="sb-gallery-card group flex flex-col">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => onOpenProduct(addon.slug)}
                    className="block w-full text-left"
                  >
                    <HardwareVisual
                      swapGroup={addon.swapGroup}
                      category={addon.category}
                      subcategory={addon.subcategory}
                      name={addon.name}
                      imageUrl={addon.imageUrl}
                      hoverZoom
                      className="aspect-[4/3] w-full"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => onAddStandaloneItem(addon)}
                    className="sb-hover-reveal-cta absolute bottom-2.5 right-2.5 h-9 items-center gap-1 px-3 text-xs font-semibold shadow-sm transition-[transform,opacity] duration-200 translate-y-1 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 focus-visible:translate-y-0 focus-visible:opacity-100"
                    style={{
                      backgroundColor: 'var(--brand-primary)',
                      color: 'var(--on-primary)',
                      borderRadius: 'var(--radius-button)',
                    }}
                    aria-label={`Add ${addon.name} to bag`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddStandaloneItem(addon)}
                    className="sb-touch-quick-add absolute bottom-2 right-2 h-11 w-11 items-center justify-center shadow-sm transition-transform active:scale-95"
                    style={{
                      backgroundColor: 'var(--brand-primary)',
                      color: 'var(--on-primary)',
                      borderRadius: 'var(--radius-button)',
                    }}
                    aria-label={`Add ${addon.name} to bag`}
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenProduct(addon.slug)}
                  className="mt-3 text-left"
                >
                  <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                    {addon.brand}
                  </p>
                  <h3 className="font-display mt-0.5 line-clamp-2 text-sm font-semibold text-[var(--text-primary)] group-hover:text-[var(--brand-primary-ink)]">
                    {addon.name}
                  </h3>
                  <p className="font-mono-num mt-1 text-sm font-bold text-[var(--text-primary)]">
                    {formatMoney(addonPrices.effective, currency)}
                  </p>
                </button>
              </article>
            );
          })}
        </div>
      </section>

      {/* AEO FAQ Section */}
      {product.aeoFaqs.length > 0 && (
        <section ref={faqsSectionRef} className="mt-14 scroll-mt-36 border-t border-[var(--border-hairline)] pt-10">
          <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
            Product Questions &amp; Compatibility
          </h2>
          <div className="mt-4 divide-y divide-[var(--border-hairline)]">
            {product.aeoFaqs.map((faq, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div key={faq.question} className="py-3.5">
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-3 text-left text-sm font-semibold text-[var(--text-primary)]"
                    aria-expanded={isOpen}
                  >
                    <span>{faq.question}</span>
                    {isOpen ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
                  </button>
                  {isOpen && (
                    <p className="sb-panel-reveal mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                      {faq.answer}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
      </div>
    </div>
  );
};
