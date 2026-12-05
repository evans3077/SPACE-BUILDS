import React from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Pause,
  Play,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  CurrencyCode,
  CurrencyConfig,
  CustomBuild,
  Product,
} from '../types';
import { HERO_BUILD_IMAGES } from '../lib/heroMedia';
import { formatMoney, getDisplayProductPrices } from '../lib/currency';

interface HeroSectionProps {
  builds: CustomBuild[];
  heroProductsBySku: Record<string, Product>;
  currencies: CurrencyConfig[];
  selectedCurrency: CurrencyCode;
  onSelectCurrency: (code: CurrencyCode) => void;
  onLaunchBuild: (slug: string) => void;
  onBrowseShop: () => void;
}

interface ComputedBuildSummary {
  baseSubtotal: number;
  storefrontSaleSavings: number;
  afterSaleSubtotal: number;
  fullTierPercent: number;
  buildTierDiscount: number;
  netBuildTotal: number;
  slotRows: Array<{
    slot: CustomBuild['slots'][number];
    product: Product | undefined;
    prices: ReturnType<typeof getDisplayProductPrices> | null;
  }>;
}

function computeBuildSnapshot(
  build: CustomBuild,
  heroProductsBySku: Record<string, Product>,
  currency: CurrencyConfig
): ComputedBuildSummary {
  const sortedSlots = build.slots.slice().sort((a, b) => a.displayOrder - b.displayOrder);
  let baseSubtotal = 0;
  let storefrontSaleSavings = 0;
  let afterSaleSubtotal = 0;

  const slotRows = sortedSlots.map((slot) => {
    const product = heroProductsBySku[slot.defaultSku];
    if (!product) {
      return { slot, product: undefined, prices: null };
    }
    const prices = getDisplayProductPrices(product, currency);
    baseSubtotal += prices.base;
    afterSaleSubtotal += prices.effective;
    if (prices.onSale) {
      storefrontSaleSavings += Math.max(0, prices.base - prices.effective);
    }
    return { slot, product, prices };
  });

  const activeTiers = build.discountTiers
    .filter((t) => t.isActive)
    .sort((a, b) => a.minCompletionPercent - b.minCompletionPercent);
  const fullTierPercent = activeTiers[activeTiers.length - 1]?.discountPercent ?? 10;
  const buildTierDiscount = afterSaleSubtotal * (fullTierPercent / 100);
  const netBuildTotal = Math.max(0, afterSaleSubtotal - buildTierDiscount);

  return {
    baseSubtotal,
    storefrontSaleSavings,
    afterSaleSubtotal,
    fullTierPercent,
    buildTierDiscount,
    netBuildTotal,
    slotRows,
  };
}

function getResponsiveVisibleCount(): number {
  if (typeof window === 'undefined') return 1;
  if (window.innerWidth >= 1024) return 3;
  if (window.innerWidth >= 768) return 2;
  return 1;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  builds,
  heroProductsBySku,
  currencies,
  selectedCurrency,
  onSelectCurrency,
  onLaunchBuild,
  onBrowseShop,
}) => {
  const [selectedSlug, setSelectedSlug] = React.useState<string>(builds[0]?.slug || '');
  const [failedImgs, setFailedImgs] = React.useState<Record<string, boolean>>({});
  const [expandedBuildSlug, setExpandedBuildSlug] = React.useState<string | null>(null);
  const [dragOffsetPx, setDragOffsetPx] = React.useState(0);
  const [visibleCount, setVisibleCount] = React.useState<number>(getResponsiveVisibleCount);

  // Hover, focus, active touch/click interaction, tab visibility, and reduced-motion pause logic
  const [isHovered, setIsHovered] = React.useState(false);
  const [isFocusedWithin, setIsFocusedWithin] = React.useState(false);
  const [isInteracting, setIsInteracting] = React.useState(false);
  const [isTabHidden, setIsTabHidden] = React.useState(
    () => typeof document !== 'undefined' && document.hidden
  );
  const [userPaused, setUserPaused] = React.useState(false);
  const [reducedMotion, setReducedMotion] = React.useState(() =>
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );

  const touchStartX = React.useRef<number | null>(null);
  const touchStartY = React.useRef<number | null>(null);
  const touchAxisLocked = React.useRef<'x' | 'y' | null>(null);
  const interactionTimerRef = React.useRef<number | null>(null);

  const markActiveInteraction = React.useCallback(() => {
    setIsInteracting(true);
    if (interactionTimerRef.current) {
      window.clearTimeout(interactionTimerRef.current);
    }
    interactionTimerRef.current = window.setTimeout(() => {
      setIsInteracting(false);
    }, 8000);
  }, []);

  React.useEffect(() => {
    return () => {
      if (interactionTimerRef.current) {
        window.clearTimeout(interactionTimerRef.current);
      }
    };
  }, []);

  React.useEffect(() => {
    const onResize = () => setVisibleCount(getResponsiveVisibleCount());
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  React.useEffect(() => {
    if (builds.length > 0 && !builds.some((b) => b.slug === selectedSlug)) {
      setSelectedSlug(builds[0].slug);
    }
  }, [builds, selectedSlug]);

  React.useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  React.useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibility = () => setIsTabHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const activeBuild = builds.find((b) => b.slug === selectedSlug) || builds[0];
  const activeBuildIndex = React.useMemo(
    () => (activeBuild ? Math.max(0, builds.findIndex((b) => b.slug === activeBuild.slug)) : 0),
    [builds, activeBuild]
  );

  const isAutoPaused =
    isHovered ||
    isFocusedWithin ||
    isInteracting ||
    Boolean(expandedBuildSlug) ||
    isTabHidden ||
    userPaused ||
    reducedMotion ||
    builds.length <= 1;

  // Smooth auto-sliding across primary builds every 6 seconds (within 5–7s), holding steady on hover or active interaction
  React.useEffect(() => {
    if (isAutoPaused || builds.length <= 1) return;
    const AUTO_SLIDE_INTERVAL_MS = 6000;
    const timer = window.setInterval(() => {
      setSelectedSlug((prev) => {
        const idx = builds.findIndex((b) => b.slug === prev);
        const nextIdx = ((idx === -1 ? 0 : idx) + 1) % builds.length;
        return builds[nextIdx].slug;
      });
    }, AUTO_SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [isAutoPaused, builds]);

  if (!activeBuild) return null;

  const maxOffset = Math.max(0, builds.length - visibleCount);
  const trackOffsetIndex = Math.min(activeBuildIndex, maxOffset);

  const selectBuildByIndex = (rawIndex: number) => {
    if (builds.length === 0) return;
    markActiveInteraction();
    const targetIdx = ((rawIndex % builds.length) + builds.length) % builds.length;
    if (targetIdx === activeBuildIndex) return;
    setExpandedBuildSlug(null);
    setSelectedSlug(builds[targetIdx].slug);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    markActiveInteraction();
    touchStartX.current = e.touches[0]?.clientX ?? null;
    touchStartY.current = e.touches[0]?.clientY ?? null;
    touchAxisLocked.current = null;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const currentX = e.touches[0]?.clientX;
    const currentY = e.touches[0]?.clientY;
    if (typeof currentX !== 'number' || typeof currentY !== 'number') return;

    const dx = currentX - touchStartX.current;
    const dy = currentY - touchStartY.current;

    if (!touchAxisLocked.current) {
      if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
        touchAxisLocked.current = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      }
    }

    if (touchAxisLocked.current === 'x') {
      const clamped = Math.max(-96, Math.min(96, dx));
      setDragOffsetPx(clamped);
    }
  };

  const resetTouchState = () => {
    touchStartX.current = null;
    touchStartY.current = null;
    touchAxisLocked.current = null;
    setDragOffsetPx(0);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) {
      resetTouchState();
      return;
    }
    const endX = e.changedTouches[0]?.clientX;
    const wasHorizontal = touchAxisLocked.current === 'x';
    const diff = typeof endX === 'number' ? touchStartX.current - endX : 0;
    resetTouchState();

    if (wasHorizontal && Math.abs(diff) >= 40) {
      if (diff > 0) {
        selectBuildByIndex(activeBuildIndex + 1);
      } else {
        selectBuildByIndex(activeBuildIndex - 1);
      }
    }
  };

  const availableCurrencies = currencies.filter((c) => c.isActive);
  const currencyOptions = availableCurrencies.length > 0 ? availableCurrencies : currencies;

  const activeCurrency =
    currencyOptions.find((c) => c.code === selectedCurrency) ||
    currencyOptions[0] || {
      code: 'USD',
      symbol: '$',
      label: 'US Dollar',
      exchangeRateFromUsd: 1,
      regionHints: [],
      isActive: true,
    };

  const renderHardwareImage = (key: string, src: string, alt: string, isVisible: boolean) => {
    if (failedImgs[key] || !src) {
      return (
        <div
          className="flex aspect-[16/9] w-full flex-col items-center justify-center bg-[var(--bg-surface-muted)] p-6 text-center"
          aria-label={alt}
        >
          <Cpu className="h-9 w-9 text-[var(--brand-primary)]" strokeWidth={1.6} />
          <p className="mt-2 font-display text-sm font-semibold text-[var(--text-primary)]">
            {alt}
          </p>
        </div>
      );
    }
    return (
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        loading={isVisible ? 'eager' : 'lazy'}
        onError={() => setFailedImgs((prev) => ({ ...prev, [key]: true }))}
        className="aspect-[16/9] w-full object-cover"
      />
    );
  };

  return (
    <section
      className="relative overflow-hidden border-b border-[var(--border-hero)] bg-[var(--bg-hero)] text-[var(--text-hero)]"
      aria-label="Custom Workstation Builds"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        setIsHovered(false);
        setIsInteracting(false);
      }}
      onFocusCapture={() => setIsFocusedWithin(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsFocusedWithin(false);
          setIsInteracting(false);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') {
          selectBuildByIndex(activeBuildIndex + 1);
        } else if (e.key === 'ArrowLeft') {
          selectBuildByIndex(activeBuildIndex - 1);
        }
      }}
    >
      <div className="sb-tech-grid pointer-events-none absolute inset-0" />

      <div className="relative mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
        {/* Clean Single-Row Header: Concise Storefront Title + Currency Dropdown + Slider Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-mono-num font-bold text-[var(--brand-accent)]">
                0{activeBuildIndex + 1} / 0{builds.length}
              </span>
              <span aria-hidden="true" className="text-white/30">
                ·
              </span>
              <span className="truncate font-medium text-[var(--text-hero-muted)]">
                {activeBuild.name}
              </span>
              <span className="hidden text-[11px] text-white/45 sm:inline">
                · {isAutoPaused ? 'Paused on focus' : 'Auto-sliding'}
              </span>
            </div>
            <h1 className="font-display mt-1 text-lg font-bold tracking-tight text-white sm:text-2xl">
              Custom PC &amp; Workstation Builds
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onBrowseShop}
              className="mr-1.5 hidden text-xs font-semibold text-[var(--text-hero-muted)] underline-offset-4 transition-colors hover:text-white hover:underline sm:inline-block"
            >
              Standalone Parts
            </button>

            <label htmlFor="hero-currency-select" className="sr-only">
              Select display currency
            </label>
            <select
              id="hero-currency-select"
              value={activeCurrency.code}
              onChange={(e) => {
                markActiveInteraction();
                onSelectCurrency(e.target.value as CurrencyCode);
              }}
              className="font-mono-num h-8 cursor-pointer border border-white/15 bg-slate-950/90 px-2 text-xs font-semibold text-white outline-none transition-colors hover:border-[var(--brand-accent)] focus:border-[var(--brand-primary)]"
              style={{ borderRadius: 'var(--radius-button)' }}
              aria-label="Active currency"
            >
              {currencyOptions.map((cur) => (
                <option key={cur.code} value={cur.code} className="bg-slate-900 text-white">
                  {cur.code} ({cur.symbol.trim()})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setUserPaused((p) => !p)}
              className="inline-flex h-8 w-8 items-center justify-center border border-white/15 bg-white/5 text-[var(--text-hero)] transition-colors hover:border-white/35 hover:bg-white/10 active:scale-95"
              style={{ borderRadius: 'var(--radius-button)' }}
              aria-label={userPaused ? 'Resume auto-sliding builds' : 'Pause auto-sliding builds'}
              aria-pressed={userPaused}
            >
              {userPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => selectBuildByIndex(activeBuildIndex - 1)}
              className="inline-flex h-8 w-8 items-center justify-center border border-white/15 bg-white/5 text-[var(--text-hero)] transition-colors hover:border-white/35 hover:bg-white/10 active:scale-95"
              style={{ borderRadius: 'var(--radius-button)' }}
              aria-label="Previous workstation build"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => selectBuildByIndex(activeBuildIndex + 1)}
              className="inline-flex h-8 w-8 items-center justify-center border border-white/15 bg-white/5 text-[var(--text-hero)] transition-colors hover:border-white/35 hover:bg-white/10 active:scale-95"
              style={{ borderRadius: 'var(--radius-button)' }}
              aria-label="Next workstation build"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Single Horizontal Build Card Slider (1-col Mobile Swipe, 2-col Tablet, 3-col Desktop) */}
        <div
          className="touch-pan-y overflow-hidden"
          role="region"
          aria-roledescription="carousel"
          aria-label="Featured custom PC builds"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={resetTouchState}
        >
          <div className="-mx-2">
            <div
              className="sb-slide-track items-start"
              style={{
                transform: `translate3d(calc(-${(trackOffsetIndex * 100) / visibleCount}% + ${dragOffsetPx}px), 0, 0)`,
                transition: dragOffsetPx !== 0 ? 'none' : undefined,
              }}
            >
              {builds.map((build, idx) => {
                const isSelected = build.slug === activeBuild.slug;
                const isCardVisible =
                  idx >= trackOffsetIndex && idx < trackOffsetIndex + visibleCount;
                const stepNum = `0${idx + 1}`;
                const imgSrc =
                  HERO_BUILD_IMAGES[build.heroImageKey] || HERO_BUILD_IMAGES['ai-workforce'];
                const snap = computeBuildSnapshot(build, heroProductsBySku, activeCurrency);
                const activeTiers = build.discountTiers
                  .filter((t) => t.isActive)
                  .sort((a, b) => a.minCompletionPercent - b.minCompletionPercent);
                const isDrawerOpen = expandedBuildSlug === build.slug;
                const drawerId = `hero-items-drawer-${build.slug}`;

                return (
                  <div
                    key={build.id}
                    aria-hidden={!isCardVisible}
                    className="w-full shrink-0 px-2 md:w-1/2 lg:w-1/3"
                  >
                    <article
                      onClick={() => {
                        markActiveInteraction();
                        setSelectedSlug(build.slug);
                      }}
                      className={`sb-card-hover flex h-full flex-col overflow-hidden border bg-slate-900/90 text-white ${
                        isSelected
                          ? 'border-[var(--brand-primary)] ring-1 ring-[var(--brand-primary)]/40'
                          : 'border-[var(--border-hero)] hover:border-white/25'
                      }`}
                      style={{ borderRadius: 'var(--radius-card)' }}
                    >
                      {/* Hardware Visual */}
                      <div className="relative overflow-hidden bg-slate-950">
                        {renderHardwareImage(
                          build.slug,
                          imgSrc,
                          `${build.name} workstation hardware`,
                          isCardVisible
                        )}
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent px-3.5 pb-2 pt-7">
                          <p className="font-mono-num text-[11px] font-semibold tracking-wide text-[var(--brand-accent)]">
                            {stepNum} · {build.personaTag} · {build.slots.length} slots
                          </p>
                        </div>
                      </div>

                      {/* Compact High-Legibility Build Summary & CTA */}
                      <div className="flex flex-1 flex-col justify-between p-4">
                        <div>
                          <div className="flex items-start justify-between gap-2.5">
                            <div className="min-w-0">
                              <h2 className="font-display truncate text-base font-bold tracking-tight text-white sm:text-lg">
                                {build.name}
                              </h2>
                              <p className="mt-0.5 line-clamp-1 text-xs text-[var(--text-hero-muted)]">
                                {build.highlightSpecs.slice(0, 2).join(' · ')}
                              </p>
                            </div>

                            <div className="shrink-0 text-right">
                              <span className="block text-[10px] text-[var(--text-hero-muted)]">
                                Total ({activeCurrency.code})
                              </span>
                              <span className="font-mono-num text-lg font-bold text-white">
                                {formatMoney(snap.netBuildTotal, activeCurrency)}
                              </span>
                            </div>
                          </div>

                          <p className="mt-2 truncate text-xs leading-snug">
                            <span className="font-semibold text-emerald-400">
                              {snap.fullTierPercent}% tier savings (-
                              {formatMoney(snap.buildTierDiscount, activeCurrency)})
                            </span>
                            {snap.storefrontSaleSavings > 0 && (
                              <span className="font-medium text-amber-400">
                                {' '}
                                · Sale -{formatMoney(snap.storefrontSaleSavings, activeCurrency)}
                              </span>
                            )}
                          </p>
                        </div>

                        <div className="mt-3.5">
                          <button
                            type="button"
                            tabIndex={isCardVisible ? 0 : -1}
                            onClick={(e) => {
                              e.stopPropagation();
                              onLaunchBuild(build.slug);
                            }}
                            className="inline-flex h-10 min-h-[42px] w-full items-center justify-center gap-2 whitespace-nowrap px-4 text-sm font-semibold shadow-sm transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.98]"
                            style={{
                              backgroundColor: 'var(--brand-primary)',
                              color: 'var(--on-primary)',
                              borderRadius: 'var(--radius-button)',
                            }}
                          >
                            <SlidersHorizontal className="h-4 w-4 shrink-0" />
                            <span>Configure {build.name}</span>
                            <ArrowRight className="h-4 w-4 shrink-0" />
                          </button>

                          <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-white/10 pt-2 text-xs">
                            <button
                              type="button"
                              tabIndex={isCardVisible ? 0 : -1}
                              onClick={(e) => {
                                e.stopPropagation();
                                markActiveInteraction();
                                setSelectedSlug(build.slug);
                                setExpandedBuildSlug((prev) =>
                                  prev === build.slug ? null : build.slug
                                );
                              }}
                              aria-expanded={isDrawerOpen}
                              aria-controls={drawerId}
                              className="inline-flex min-h-[30px] items-center gap-1.5 font-semibold text-[var(--text-hero)] transition-colors hover:text-[var(--brand-accent)]"
                            >
                              <span>
                                {isDrawerOpen
                                  ? 'Hide items & tiers'
                                  : `View ${snap.slotRows.length} items & tiers`}
                              </span>
                              <ChevronDown
                                className={`h-3.5 w-3.5 shrink-0 text-[var(--brand-accent)] transition-transform duration-200 ${
                                  isDrawerOpen ? 'rotate-180' : ''
                                }`}
                              />
                            </button>

                            <button
                              type="button"
                              tabIndex={isCardVisible ? 0 : -1}
                              onClick={(e) => {
                                e.stopPropagation();
                                onBrowseShop();
                              }}
                              className="min-h-[30px] shrink-0 font-semibold text-[var(--text-hero-muted)] underline-offset-4 transition-colors hover:text-white hover:underline sm:hidden"
                            >
                              Parts
                            </button>
                          </div>

                          {/* Collapsible Build Items & Tier Breakdown Drawer */}
                          <div
                            id={drawerId}
                            className="sb-accordion-grid"
                            data-open={isDrawerOpen ? 'true' : 'false'}
                          >
                            <div className="sb-accordion-inner">
                              <div className="mt-2 space-y-2 border-t border-white/10 pt-2 text-xs">
                                <ul className="max-h-44 divide-y divide-white/10 overflow-y-auto pr-1">
                                  {snap.slotRows.map(({ slot, product, prices }) => (
                                    <li
                                      key={slot.id}
                                      className="flex items-center justify-between gap-3 py-1.5"
                                    >
                                      <div className="min-w-0 flex-1">
                                        <p className="truncate text-[11px] text-[var(--text-hero-muted)]">
                                          {slot.roleLabel}
                                          {slot.allowMultiUnit ? ' · ×2/×3 ready' : ''}
                                        </p>
                                        <p className="truncate font-medium text-white">
                                          {product ? product.name : slot.defaultSku}
                                        </p>
                                      </div>
                                      <span className="font-mono-num shrink-0 font-semibold">
                                        {prices ? formatMoney(prices.effective, activeCurrency) : '—'}
                                      </span>
                                    </li>
                                  ))}
                                </ul>

                                <div className="grid grid-cols-4 gap-1.5 border-t border-white/10 pt-2 text-center text-[11px]">
                                  {activeTiers.map((tier) => (
                                    <div
                                      key={tier.id}
                                      className="bg-white/5 px-1 py-1"
                                      style={{ borderRadius: 'var(--radius-button)' }}
                                    >
                                      <span className="block font-mono-num text-[var(--text-hero-muted)]">
                                        {tier.minCompletionPercent}%
                                      </span>
                                      <span className="font-mono-num font-bold text-emerald-400">
                                        -{tier.discountPercent}%
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </article>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
