import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Layers,
  ShieldCheck,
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
  const [slideDirection, setSlideDirection] = React.useState<'next' | 'prev'>('next');
  const [failedImgs, setFailedImgs] = React.useState<Record<string, boolean>>({});
  const touchStartX = React.useRef<number | null>(null);

  React.useEffect(() => {
    if (builds.length > 0 && !builds.some((b) => b.slug === selectedSlug)) {
      setSelectedSlug(builds[0].slug);
    }
  }, [builds, selectedSlug]);

  const activeBuild = builds.find((b) => b.slug === selectedSlug) || builds[0];
  if (!activeBuild) return null;

  const activeBuildIndex = Math.max(
    0,
    builds.findIndex((b) => b.slug === activeBuild.slug)
  );

  const selectBuildByIndex = (rawIndex: number, explicitDir?: 'next' | 'prev') => {
    if (builds.length === 0) return;
    const targetIdx = ((rawIndex % builds.length) + builds.length) % builds.length;
    if (targetIdx === activeBuildIndex) return;
    setSlideDirection(explicitDir || (targetIdx > activeBuildIndex ? 'next' : 'prev'));
    setSelectedSlug(builds[targetIdx].slug);
  };

  const selectBuildBySlug = (slug: string) => {
    const targetIdx = builds.findIndex((b) => b.slug === slug);
    if (targetIdx === -1 || targetIdx === activeBuildIndex) return;
    setSlideDirection(targetIdx > activeBuildIndex ? 'next' : 'prev');
    setSelectedSlug(slug);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX;
    if (typeof endX !== 'number') return;
    const diff = touchStartX.current - endX;
    touchStartX.current = null;
    if (Math.abs(diff) >= 48) {
      if (diff > 0) {
        selectBuildByIndex(activeBuildIndex + 1, 'next');
      } else {
        selectBuildByIndex(activeBuildIndex - 1, 'prev');
      }
    }
  };

  const activeCurrency =
    currencies.find((c) => c.code === selectedCurrency) ||
    currencies[0] || {
      code: 'USD',
      symbol: '$',
      label: 'US Dollar',
      exchangeRateFromUsd: 1,
      regionHints: [],
      isActive: true,
    };

  const activeSnapshot = computeBuildSnapshot(activeBuild, heroProductsBySku, activeCurrency);
  const activeTiers = activeBuild.discountTiers
    .filter((t) => t.isActive)
    .sort((a, b) => a.minCompletionPercent - b.minCompletionPercent);

  const renderHardwareImage = (key: string, src: string, alt: string, isCurrent: boolean) => {
    if (failedImgs[key] || !src) {
      return (
        <div
          className="flex aspect-[16/10] w-full flex-col items-center justify-center bg-[var(--bg-surface-muted)] p-6 text-center"
          aria-label={alt}
        >
          <Cpu className="h-10 w-10 text-[var(--brand-primary)]" strokeWidth={1.6} />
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
        loading={isCurrent ? 'eager' : 'lazy'}
        onError={() => setFailedImgs((prev) => ({ ...prev, [key]: true }))}
        className="aspect-[16/10] w-full object-cover transition-transform duration-500 ease-out"
      />
    );
  };

  return (
    <section
      className="relative overflow-hidden border-b border-[var(--border-hero)] bg-[var(--bg-hero)] text-[var(--text-hero)]"
      aria-label="PC and Workstation Command Center"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') {
          selectBuildByIndex(activeBuildIndex + 1, 'next');
        } else if (e.key === 'ArrowLeft') {
          selectBuildByIndex(activeBuildIndex - 1, 'prev');
        }
      }}
    >
      <div className="sb-tech-grid pointer-events-none absolute inset-0" />

      <div className="relative mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
        {/* Top Command Bar: Hardware Identity + Smooth Build Slide Controls */}
        <div className="flex flex-col gap-3 border-b border-white/10 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--brand-accent)]">
            <Cpu className="h-4 w-4 shrink-0" />
            <span>PC &amp; Workstation Hardware Command Center</span>
            <span aria-hidden="true">·</span>
            <span className="text-[var(--text-hero-muted)]">
              {builds.length} Primary Workloads
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 sm:justify-end">
            <div className="flex items-center gap-1" aria-label="Quick workload slide jump">
              {builds.map((b, i) => {
                const isSelected = b.slug === activeBuild.slug;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => selectBuildByIndex(i)}
                    className={`font-mono-num inline-flex h-8 min-w-[2rem] items-center justify-center border px-2 text-[11px] font-semibold transition-all duration-200 ${
                      isSelected
                        ? 'border-[var(--brand-accent)] bg-white/15 text-white'
                        : 'border-white/10 bg-white/5 text-[var(--text-hero-muted)] hover:border-white/30 hover:text-white'
                    }`}
                    style={{ borderRadius: 'var(--radius-button)' }}
                    aria-label={`Slide to build 0${i + 1}: ${b.name}`}
                    aria-current={isSelected ? 'true' : undefined}
                  >
                    0{i + 1}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 pl-1">
              <button
                type="button"
                onClick={() => selectBuildByIndex(activeBuildIndex - 1, 'prev')}
                className="inline-flex h-8 w-8 items-center justify-center border border-white/15 bg-white/5 text-[var(--text-hero)] transition-colors hover:border-white/35 hover:bg-white/10 active:scale-95"
                style={{ borderRadius: 'var(--radius-button)' }}
                aria-label="Previous workstation build"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => selectBuildByIndex(activeBuildIndex + 1, 'next')}
                className="inline-flex h-8 w-8 items-center justify-center border border-white/15 bg-white/5 text-[var(--text-hero)] transition-colors hover:border-white/35 hover:bg-white/10 active:scale-95"
                style={{ borderRadius: 'var(--radius-button)' }}
                aria-label="Next workstation build"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Main Split Hardware Stage: Left Sliding Track (7 cols) + Synchronized Snapshot (5 cols) */}
        <div className="mt-6 grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12 lg:gap-8">
          {/* Left 7 Columns: Continuous Horizontal Sliding Carousel Track */}
          <div className="overflow-hidden lg:col-span-7">
            <div
              className="sb-slide-track"
              style={{ transform: `translate3d(-${activeBuildIndex * 100}%, 0, 0)` }}
            >
              {builds.map((build, idx) => {
                const isCurrent = build.slug === activeBuild.slug;
                const stepNum = `0${idx + 1}`;
                const imgSrc =
                  HERO_BUILD_IMAGES[build.heroImageKey] || HERO_BUILD_IMAGES['ai-workforce'];

                return (
                  <div
                    key={build.id}
                    aria-hidden={!isCurrent}
                    className={`flex w-full shrink-0 flex-col justify-between transition-opacity duration-300 ${
                      isCurrent ? 'opacity-100' : 'pointer-events-none opacity-35'
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--brand-accent)]">
                        <span className="font-mono-num">Workload {stepNum}</span>
                        <span aria-hidden="true">·</span>
                        <span>{build.personaTag}</span>
                        <span aria-hidden="true">·</span>
                        <span>{build.slots.length} Category-Locked Slots</span>
                      </div>

                      <h1 className="font-display mt-2 text-3xl font-bold tracking-tight sm:text-4xl lg:text-[2.65rem] lg:leading-[1.12]">
                        {build.heroHeadline}
                      </h1>

                      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--text-hero-muted)] sm:text-base">
                        {build.heroSubcopy}
                      </p>
                    </div>

                    <div
                      className="mt-5 overflow-hidden border border-[var(--border-hero)] bg-slate-900/80 text-white"
                      style={{ borderRadius: 'var(--radius-card)' }}
                    >
                      {renderHardwareImage(
                        build.slug,
                        imgSrc,
                        `${build.name} workstation hardware`,
                        isCurrent
                      )}

                      <div className="border-t border-white/10 px-4 py-3.5">
                        <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                          {build.highlightSpecs.map((spec) => (
                            <div key={spec} className="flex items-center gap-2 font-medium">
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--brand-accent)]" />
                              <span>{spec}</span>
                            </div>
                          ))}
                        </div>

                        <div className="mt-3.5 flex flex-wrap items-center gap-3 border-t border-white/10 pt-3">
                          <button
                            type="button"
                            tabIndex={isCurrent ? 0 : -1}
                            onClick={() => onLaunchBuild(build.slug)}
                            className="inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap px-5 text-sm font-semibold shadow-sm transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.98]"
                            style={{
                              backgroundColor: 'var(--brand-primary)',
                              color: 'var(--on-primary)',
                              borderRadius: 'var(--radius-button)',
                            }}
                          >
                            <SlidersHorizontal className="h-4 w-4" />
                            Configure {build.name}
                            <ArrowRight className="h-4 w-4" />
                          </button>

                          <button
                            type="button"
                            tabIndex={isCurrent ? 0 : -1}
                            onClick={onBrowseShop}
                            className="inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap border border-white/15 bg-white/5 px-4 text-xs font-semibold text-[var(--text-hero)] transition-colors hover:bg-white/10"
                            style={{ borderRadius: 'var(--radius-button)' }}
                          >
                            <Layers className="h-3.5 w-3.5" />
                            Shop Standalone Parts
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right 5 Columns: Directionally Sliding Hardware Snapshot & Tiered Bundle Cue */}
          <aside
            className="flex flex-col justify-between overflow-hidden border border-[var(--border-hero)] bg-slate-900/80 p-5 text-white sm:p-6 lg:col-span-5"
            style={{ borderRadius: 'var(--radius-card)' }}
            aria-label={`Hardware Snapshot for ${activeBuild.name}`}
          >
            <div
              key={activeBuild.slug}
              className={`flex h-full flex-col justify-between ${
                slideDirection === 'next' ? 'sb-slide-in-right' : 'sb-slide-in-left'
              }`}
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3.5">
                  <div>
                    <p className="text-xs font-semibold text-[var(--brand-accent)]">
                      Hardware Snapshot · {activeBuild.slots.length} Slots
                    </p>
                    <h2 className="font-display mt-0.5 text-lg font-bold">
                      {activeBuild.name} Spec &amp; Bundle Price
                    </h2>
                  </div>

                  {/* Active Currency Switcher (USD / GBP / KES) */}
                  <div className="flex items-center gap-1" aria-label="Select display currency">
                    {currencies.map((cur) => {
                      const active = cur.code === activeCurrency.code;
                      return (
                        <button
                          key={cur.code}
                          type="button"
                          onClick={() => onSelectCurrency(cur.code)}
                          className={`h-8 border px-2 text-[11px] font-semibold transition-colors ${
                            active
                              ? 'border-transparent'
                              : 'border-white/15 text-[var(--text-hero-muted)] hover:text-white'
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
                          {cur.code}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Core Included Hardware Slots */}
                <ul className="mt-3 divide-y divide-white/10 text-xs">
                  {activeSnapshot.slotRows.map(({ slot, product, prices }) => (
                    <li key={slot.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11px] text-[var(--text-hero-muted)]">
                          {slot.roleLabel}
                          {slot.allowMultiUnit ? ' · Stackable ×2/×3' : ''}
                        </p>
                        <p className="truncate font-medium">
                          {product ? product.name : slot.defaultSku}
                        </p>
                      </div>
                      <div className="shrink-0 text-right font-mono-num">
                        {prices ? (
                          <>
                            <span className="font-semibold">
                              {formatMoney(prices.effective, activeCurrency)}
                            </span>
                            {prices.onSale && (
                              <span className="ml-1.5 text-[11px] text-amber-400 line-through">
                                {formatMoney(prices.base, activeCurrency)}
                              </span>
                            )}
                          </>
                        ) : (
                          <span>—</span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Tiered Bundle Discount Progress + Live Multi-Currency Breakdown */}
              <div className="mt-4 border-t border-white/10 pt-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--brand-accent)]">
                    <ShieldCheck className="h-4 w-4" />
                    Tiered Bundle Progress
                  </span>
                  <span className="font-mono-num font-bold">
                    100% ({activeSnapshot.fullTierPercent}% Off)
                  </span>
                </div>

                <div className="mt-2 grid grid-cols-4 gap-1.5 text-center text-[11px]">
                  {activeTiers.map((tier) => (
                    <div
                      key={tier.id}
                      className="border border-white/10 px-1.5 py-1 transition-colors"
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

                <dl className="mt-3.5 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-[var(--text-hero-muted)]">Parts Subtotal</dt>
                    <dd className="font-mono-num">
                      {formatMoney(activeSnapshot.baseSubtotal, activeCurrency)}
                    </dd>
                  </div>

                  {activeSnapshot.storefrontSaleSavings > 0 && (
                    <div className="flex justify-between text-amber-400">
                      <dt className="font-semibold">Storefront Sale Savings</dt>
                      <dd className="font-mono-num font-bold">
                        -{formatMoney(activeSnapshot.storefrontSaleSavings, activeCurrency)}
                      </dd>
                    </div>
                  )}

                  <div className="flex justify-between text-emerald-400">
                    <dt className="font-semibold">
                      Build Tier Discount ({activeSnapshot.fullTierPercent}%)
                    </dt>
                    <dd className="font-mono-num font-bold">
                      -{formatMoney(activeSnapshot.buildTierDiscount, activeCurrency)}
                    </dd>
                  </div>

                  <div className="flex items-baseline justify-between border-t border-white/10 pt-2.5 text-base font-bold">
                    <dt>Build Total ({activeCurrency.code})</dt>
                    <dd className="font-mono-num text-lg">
                      {formatMoney(activeSnapshot.netBuildTotal, activeCurrency)}
                    </dd>
                  </div>
                </dl>

                <button
                  type="button"
                  onClick={() => onLaunchBuild(activeBuild.slug)}
                  className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap px-5 text-sm font-semibold shadow-sm transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.98]"
                  style={{
                    backgroundColor: 'var(--brand-primary)',
                    color: 'var(--on-primary)',
                    borderRadius: 'var(--radius-button)',
                  }}
                >
                  Launch {activeBuild.name} Build
                  <ArrowRight className="h-4 w-4" />
                </button>

                <p className="mt-2 text-center text-[11px] text-[var(--text-hero-muted)]">
                  Same-category swaps · Stack ×2/×3 monitors without clutter
                </p>
              </div>
            </div>
          </aside>
        </div>

        {/* 6 Primary Workload Selector Cards (01–06) — Slide & Inspect or Instant CTA */}
        <div className="mt-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[var(--brand-accent)]">
              Select a Workstation Workload (01–06)
            </span>
            <span className="text-[var(--text-hero-muted)]">
              Select any workload card to slide into its specs, or launch straight into its configurator
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {builds.map((build, idx) => {
              const selected = build.slug === activeBuild.slug;
              const num = `0${idx + 1}`;
              const snap = computeBuildSnapshot(build, heroProductsBySku, activeCurrency);
              return (
                <article
                  key={build.id}
                  className={`sb-card-hover flex flex-col justify-between border p-4 ${
                    selected
                      ? 'border-[var(--brand-primary)] bg-white/[0.09] text-white'
                      : 'border-[var(--border-hero)] bg-white/5 text-[var(--text-hero)] hover:border-white/25'
                  }`}
                  style={{ borderRadius: 'var(--radius-card)' }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => selectBuildBySlug(build.slug)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono-num font-bold text-[var(--brand-accent)]">
                          {num}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate text-[var(--text-hero-muted)]">
                          {build.personaTag}
                        </span>
                      </div>
                      <h3 className="font-display mt-1 truncate text-base font-bold">
                        {build.name}
                      </h3>
                      <p className="mt-1 line-clamp-1 text-xs text-[var(--text-hero-muted)]">
                        {build.highlightSpecs.slice(0, 2).join(' · ')}
                      </p>
                    </button>

                    <div className="shrink-0 text-right">
                      <span className="block text-[11px] text-[var(--text-hero-muted)]">
                        Complete
                      </span>
                      <span className="font-mono-num text-sm font-bold">
                        {formatMoney(snap.netBuildTotal, activeCurrency)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-white/10 pt-3">
                    <button
                      type="button"
                      onClick={() => selectBuildBySlug(build.slug)}
                      className={`text-xs font-medium transition-colors hover:underline ${
                        selected ? 'text-[var(--brand-accent)]' : 'text-[var(--text-hero-muted)]'
                      }`}
                    >
                      {selected ? 'Active Slide' : 'Slide to Specs'}
                    </button>

                    <button
                      type="button"
                      onClick={() => onLaunchBuild(build.slug)}
                      className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap px-3.5 text-xs font-semibold transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.98]"
                      style={{
                        backgroundColor: selected ? 'var(--brand-primary)' : 'var(--brand-accent)',
                        color: selected ? 'var(--on-primary)' : 'var(--on-accent)',
                        borderRadius: 'var(--radius-button)',
                      }}
                    >
                      Launch Build
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
