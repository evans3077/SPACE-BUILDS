import React from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Pause,
  Play,
  X,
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
  onLaunchBuild: (slug: string) => void;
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

export const HeroSection: React.FC<HeroSectionProps> = ({
  builds,
  heroProductsBySku,
  currencies,
  selectedCurrency,
  onLaunchBuild,
}) => {
  const [selectedSlug, setSelectedSlug] = React.useState<string>(builds[0]?.slug || '');
  const [failedImgs, setFailedImgs] = React.useState<Record<string, boolean>>({});
  const [detailsOpenSlug, setDetailsOpenSlug] = React.useState<string | null>(null);
  const [dragOffsetPx, setDragOffsetPx] = React.useState(0);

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
    Boolean(detailsOpenSlug) ||
    isTabHidden ||
    userPaused ||
    reducedMotion ||
    builds.length <= 1;

  React.useEffect(() => {
    if (isAutoPaused || builds.length <= 1) return;
    const AUTO_SLIDE_INTERVAL_MS = 6500;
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

  const selectBuildByIndex = (rawIndex: number) => {
    if (builds.length === 0) return;
    markActiveInteraction();
    const targetIdx = ((rawIndex % builds.length) + builds.length) % builds.length;
    if (targetIdx === activeBuildIndex) return;
    setDetailsOpenSlug(null);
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

  const inspectedBuild = detailsOpenSlug
    ? builds.find((b) => b.slug === detailsOpenSlug) || null
    : null;
  const inspectedSnapshot = inspectedBuild
    ? computeBuildSnapshot(inspectedBuild, heroProductsBySku, activeCurrency)
    : null;
  const inspectedTiers = inspectedBuild
    ? inspectedBuild.discountTiers
        .filter((t) => t.isActive)
        .sort((a, b) => a.minCompletionPercent - b.minCompletionPercent)
    : [];

  return (
    <section
      className="relative w-full overflow-hidden bg-[var(--bg-hero)] text-[var(--text-hero)]"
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
      {/* Full-Bleed Edge-to-Edge Dark Hardware Showcase */}
      <div
        className="w-full touch-pan-y overflow-hidden"
        role="region"
        aria-roledescription="carousel"
        aria-label="Featured custom PC builds"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={resetTouchState}
      >
        <div
          className="sb-slide-track"
          style={{
            transform: `translate3d(calc(-${activeBuildIndex * 100}% + ${dragOffsetPx}px), 0, 0)`,
            transition: dragOffsetPx !== 0 ? 'none' : undefined,
          }}
        >
          {builds.map((build, idx) => {
            const isCardVisible = idx === activeBuildIndex;
            const imgSrc =
              HERO_BUILD_IMAGES[build.heroImageKey] || HERO_BUILD_IMAGES['ai-workforce'];
            const snap = computeBuildSnapshot(build, heroProductsBySku, activeCurrency);
            const isDetailsOpen = detailsOpenSlug === build.slug;

            return (
              <article
                key={build.id}
                aria-hidden={!isCardVisible}
                className="relative flex min-h-[430px] w-full shrink-0 items-end overflow-hidden bg-[var(--bg-hero)] sm:min-h-[500px] lg:min-h-[560px]"
              >
                {failedImgs[build.slug] || !imgSrc ? (
                  <div
                    className="absolute inset-0 flex items-center justify-center bg-[var(--bg-hero-card)]"
                    aria-hidden="true"
                  >
                    <Cpu className="h-14 w-14 text-[var(--brand-accent)]/40" strokeWidth={1.4} />
                  </div>
                ) : (
                  <img
                    src={imgSrc}
                    alt={`${build.name} custom workstation hardware`}
                    referrerPolicy="no-referrer"
                    loading={isCardVisible ? 'eager' : 'lazy'}
                    onError={() => setFailedImgs((prev) => ({ ...prev, [build.slug]: true }))}
                    className="absolute inset-0 h-full w-full object-cover object-center"
                  />
                )}

                {/* Atmospheric Contrast Scrim */}
                <div
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#080c14]/95 via-[#080c14]/55 to-[#080c14]/15 sm:bg-gradient-to-r sm:from-[#080c14]/92 sm:via-[#080c14]/55 sm:to-transparent"
                  aria-hidden="true"
                />

                {/* Minimal Uncluttered Above-the-Fold Editorial Block */}
                <div className="relative z-10 mx-auto w-full max-w-7xl px-4 pb-10 pt-20 sm:px-6 sm:pb-14 lg:px-8">
                  <div className="max-w-xl">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--brand-accent)]">
                      {build.name} <span aria-hidden="true" className="mx-1.5 text-white/30">·</span>{' '}
                      <span className="text-slate-300">{build.personaTag}</span>
                    </p>

                    {isCardVisible ? (
                      <h1 className="font-display mt-2.5 text-3xl font-bold leading-[1.12] tracking-tight text-white sm:text-4xl lg:text-[2.85rem]">
                        {build.heroHeadline}
                      </h1>
                    ) : (
                      <p className="font-display mt-2.5 text-3xl font-bold leading-[1.12] tracking-tight text-white sm:text-4xl lg:text-[2.85rem]">
                        {build.heroHeadline}
                      </p>
                    )}

                    <p className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <span className="font-mono-num text-2xl font-bold tracking-tight text-white sm:text-3xl">
                        {formatMoney(snap.netBuildTotal, activeCurrency)}
                      </span>
                      <span className="text-xs font-medium text-emerald-400 sm:text-sm">
                        Includes {snap.fullTierPercent}% full-stack savings
                      </span>
                    </p>

                    <div className="mt-7 flex flex-wrap items-center gap-5">
                      <button
                        type="button"
                        tabIndex={isCardVisible ? 0 : -1}
                        onClick={() => onLaunchBuild(build.slug)}
                        className="inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap px-6 text-sm font-semibold transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.98]"
                        style={{
                          backgroundColor: 'var(--brand-primary)',
                          color: 'var(--on-primary)',
                          borderRadius: 'var(--radius-button)',
                        }}
                      >
                        <span>Configure Build</span>
                        <ArrowRight className="h-4 w-4 shrink-0" />
                      </button>

                      <button
                        type="button"
                        tabIndex={isCardVisible ? 0 : -1}
                        onClick={() => {
                          markActiveInteraction();
                          setDetailsOpenSlug((prev) => (prev === build.slug ? null : build.slug));
                        }}
                        aria-expanded={isDetailsOpen}
                        aria-controls="hero-build-details"
                        className="inline-flex h-11 items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-slate-300 transition-colors hover:text-white sm:text-sm"
                      >
                        <span>{isDetailsOpen ? 'Hide specs' : 'Specs & parts'}</span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 ${
                            isDetailsOpen ? 'rotate-180 text-[var(--brand-accent)]' : ''
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Ultra-Clean Borderless Switcher Rail (Zero Boxed Buttons or Currency Clutter) */}
      <div className="border-t border-white/10 bg-[#080c14]">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
          <div
            className="-mx-4 flex flex-1 items-center gap-6 overflow-x-auto px-4 sm:mx-0 sm:px-0"
            role="tablist"
            aria-label="Select featured custom build"
          >
            {builds.map((build, idx) => {
              const isSelected = build.slug === activeBuild.slug;
              return (
                <button
                  key={build.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => selectBuildByIndex(idx)}
                  className={`relative shrink-0 whitespace-nowrap border-b-2 py-3.5 text-xs font-medium transition-colors sm:text-sm ${
                    isSelected
                      ? 'border-[var(--brand-primary)] font-semibold text-white'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {build.name}
                </button>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-1 py-2">
            <span className="font-mono-num mr-2 hidden text-[11px] tracking-wider text-slate-500 sm:inline">
              0{activeBuildIndex + 1} / 0{builds.length}
            </span>

            <button
              type="button"
              onClick={() => setUserPaused((p) => !p)}
              className="inline-flex h-8 w-8 items-center justify-center text-slate-400 transition-colors hover:text-white active:scale-95"
              aria-label={userPaused ? 'Resume auto-sliding builds' : 'Pause auto-sliding builds'}
              aria-pressed={userPaused}
            >
              {userPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => selectBuildByIndex(activeBuildIndex - 1)}
              className="inline-flex h-8 w-8 items-center justify-center text-slate-400 transition-colors hover:text-white active:scale-95"
              aria-label="Previous workstation build"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => selectBuildByIndex(activeBuildIndex + 1)}
              className="inline-flex h-8 w-8 items-center justify-center text-slate-400 transition-colors hover:text-white active:scale-95"
              aria-label="Next workstation build"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* On-Demand Build Overview, Specs & Parts Inspector */}
      {inspectedBuild && inspectedSnapshot && (
        <div
          id="hero-build-details"
          className="sb-panel-reveal border-t border-white/10 bg-[#0b101b]"
        >
          <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
              <div className="max-w-2xl">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--brand-accent)]">
                  {inspectedBuild.name} · Included Hardware Stack
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-200">
                  {inspectedBuild.heroSubcopy}
                </p>
                <p className="mt-2 text-xs text-slate-400">
                  {inspectedBuild.highlightSpecs.join(' · ')}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => onLaunchBuild(inspectedBuild.slug)}
                  className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap px-4 text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--brand-primary)',
                    color: 'var(--on-primary)',
                    borderRadius: 'var(--radius-button)',
                  }}
                >
                  Open in Configurator
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDetailsOpenSlug(null)}
                  className="inline-flex h-9 w-9 items-center justify-center text-slate-400 transition-colors hover:text-white"
                  aria-label="Close specs and parts"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
              <ul className="divide-y divide-white/10 lg:col-span-8">
                {inspectedSnapshot.slotRows.map(({ slot, product, prices }) => (
                  <li
                    key={slot.id}
                    className="flex items-center justify-between gap-4 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="text-[11px] font-medium text-slate-400">
                        {slot.roleLabel}
                        {slot.allowMultiUnit ? ' · Multi-unit ready' : ''}
                      </span>
                      <p className="truncate font-semibold text-white">
                        {product ? product.name : slot.defaultSku}
                      </p>
                    </div>
                    <span className="font-mono-num shrink-0 font-semibold text-slate-200">
                      {prices ? formatMoney(prices.effective, activeCurrency) : '—'}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="flex flex-col justify-between gap-4 border-t border-white/10 pt-5 lg:col-span-4 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Bundle Tier Milestones
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
                    {inspectedTiers.map((tier) => (
                      <div
                        key={tier.id}
                        className="border border-white/10 bg-white/[0.02] px-3 py-2"
                        style={{ borderRadius: 'var(--radius-button)' }}
                      >
                        <span className="block font-mono-num text-[11px] text-slate-400">
                          {tier.minCompletionPercent}%+ stack
                        </span>
                        <span className="font-mono-num font-bold text-emerald-400">
                          -{tier.discountPercent}% off
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5 border-t border-white/10 pt-4 text-xs">
                  {inspectedSnapshot.storefrontSaleSavings > 0 && (
                    <div className="flex items-center justify-between text-amber-300">
                      <span>Storefront sale savings</span>
                      <span className="font-mono-num font-semibold">
                        -{formatMoney(inspectedSnapshot.storefrontSaleSavings, activeCurrency)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-emerald-400">
                    <span>Full-stack tier discount ({inspectedSnapshot.fullTierPercent}%)</span>
                    <span className="font-mono-num font-semibold">
                      -{formatMoney(inspectedSnapshot.buildTierDiscount, activeCurrency)}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between pt-1.5 text-white">
                    <span className="text-slate-400">Net full-stack total</span>
                    <span className="font-mono-num text-base font-bold">
                      {formatMoney(inspectedSnapshot.netBuildTotal, activeCurrency)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
