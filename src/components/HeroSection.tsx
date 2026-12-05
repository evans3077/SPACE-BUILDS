import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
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
  ThemeConfig,
  ThemeKey,
} from '../types';
import { HERO_BUILD_IMAGES } from '../lib/heroMedia';
import { formatMoney, getDisplayProductPrices } from '../lib/currency';

interface HeroSectionProps {
  builds: CustomBuild[];
  heroProductsBySku: Record<string, Product>;
  themes: ThemeConfig[];
  activeTheme: ThemeKey;
  currencies: CurrencyConfig[];
  selectedCurrency: CurrencyCode;
  onSelectCurrency: (code: CurrencyCode) => void;
  onPreviewTheme: (themeKey: ThemeKey) => void;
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
  themes,
  activeTheme,
  currencies,
  selectedCurrency,
  onSelectCurrency,
  onPreviewTheme,
  onLaunchBuild,
  onBrowseShop,
}) => {
  const [selectedSlug, setSelectedSlug] = React.useState<string>(builds[0]?.slug || '');
  const [failedImgs, setFailedImgs] = React.useState<Record<string, boolean>>({});

  React.useEffect(() => {
    if (builds.length > 0 && !builds.some((b) => b.slug === selectedSlug)) {
      setSelectedSlug(builds[0].slug);
    }
  }, [builds, selectedSlug]);

  const activeBuild = builds.find((b) => b.slug === selectedSlug) || builds[0];
  if (!activeBuild) return null;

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

  const isLightHero = activeTheme === 'studio-minimalist';
  const isModularGrid = activeTheme === 'modular-blueprint';
  const isMobileExpress = activeTheme === 'mobile-express';
  const isEsports = activeTheme === 'esports-rig-lab';
  const isWarmCreator = activeTheme === 'warm-creator';

  const activeBuildIndex = Math.max(
    0,
    builds.findIndex((b) => b.slug === activeBuild.slug)
  );
  const activeStepNumber = `0${activeBuildIndex + 1}`;
  const activeImage =
    HERO_BUILD_IMAGES[activeBuild.heroImageKey] || HERO_BUILD_IMAGES['ai-workforce'];

  const activeSnapshot = computeBuildSnapshot(activeBuild, heroProductsBySku, activeCurrency);
  const activeTiers = activeBuild.discountTiers
    .filter((t) => t.isActive)
    .sort((a, b) => a.minCompletionPercent - b.minCompletionPercent);

  const panelSurfaceClass = isLightHero
    ? 'border-[var(--border-hairline)] bg-white text-[var(--text-primary)]'
    : 'border-[var(--border-hero)] bg-slate-900/80 text-white';

  const subtleCardClass = isLightHero
    ? 'border-[var(--border-hairline)] bg-white text-[var(--text-primary)]'
    : 'border-[var(--border-hero)] bg-white/5 text-[var(--text-hero)]';

  const mutedTextClass = isLightHero
    ? 'text-[var(--text-secondary)]'
    : 'text-[var(--text-hero-muted)]';

  const dividerClass = isLightHero ? 'border-[var(--border-hairline)]' : 'border-white/10';
  const divideClass = isLightHero ? 'divide-[var(--border-hairline)]' : 'divide-white/10';
  const saleTextClass = isLightHero ? 'text-amber-700' : 'text-amber-400';
  const tierTextClass = isLightHero ? 'text-emerald-700' : 'text-emerald-400';

  const renderHardwareImage = (key: string, src: string, alt: string) => {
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
        loading="eager"
        onError={() => setFailedImgs((prev) => ({ ...prev, [key]: true }))}
        className="aspect-[16/10] w-full object-cover"
      />
    );
  };

  return (
    <section
      className={`relative overflow-hidden border-b ${
        isLightHero
          ? 'border-[var(--border-hairline)] bg-[var(--bg-hero)] text-[var(--text-hero)]'
          : 'border-[var(--border-hero)] bg-[var(--bg-hero)] text-[var(--text-hero)]'
      }`}
      aria-label="PC and Workstation Command Center"
    >
      {!isLightHero && !isWarmCreator && (
        <div className="sb-tech-grid pointer-events-none absolute inset-0" />
      )}

      <div
        className={`relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 ${
          isMobileExpress ? 'py-6 lg:py-8' : 'py-8 lg:py-10'
        }`}
      >
        {/* Top Command Bar: Hardware Context + Live 6-Theme Switcher */}
        <div
          className={`flex flex-col gap-3 border-b pb-4 lg:flex-row lg:items-center lg:justify-between ${dividerClass}`}
        >
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--brand-accent)]">
            <Cpu className="h-4 w-4 shrink-0" />
            <span>
              {isEsports
                ? 'Performance Rig & Workstation Command Center'
                : isModularGrid
                  ? 'Modular Systems Blueprint Command Center'
                  : isWarmCreator
                    ? 'Creator & Workstation Hardware Center'
                    : 'PC & Workstation Hardware Command Center'}
            </span>
            <span aria-hidden="true">·</span>
            <span className={mutedTextClass}>6 Primary Workloads</span>
          </div>

          {/* 6 Switchable Storefront Themes */}
          <div
            className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0"
            aria-label="Storefront Theme Switcher"
          >
            <span className={`shrink-0 text-[11px] font-medium ${mutedTextClass}`}>Theme:</span>
            {themes.map((theme) => {
              const active = theme.themeKey === activeTheme;
              return (
                <button
                  key={theme.themeKey}
                  type="button"
                  onClick={() => onPreviewTheme(theme.themeKey)}
                  className={`h-8 shrink-0 whitespace-nowrap border px-2.5 text-[11px] font-medium transition-colors ${
                    active
                      ? 'border-[var(--brand-accent)] text-[var(--brand-accent)]'
                      : isLightHero
                        ? 'border-[var(--border-hairline)] bg-white text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        : 'border-white/10 bg-white/5 text-[var(--text-hero-muted)] hover:border-white/25 hover:text-white'
                  }`}
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  {theme.displayName}
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Hardware Command Split: Active Rig Deck (7 cols) + Hardware Snapshot & Tier Cue (5 cols) */}
        <div className="mt-6 grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12 lg:gap-8">
          {/* Left 7 Columns: Active Workload Visual + Core Hardware Callouts */}
          <div className="flex flex-col justify-between lg:col-span-7">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--brand-accent)]">
                <span className="font-mono-num">Workload {activeStepNumber}</span>
                <span aria-hidden="true">·</span>
                <span>{activeBuild.personaTag}</span>
                <span aria-hidden="true">·</span>
                <span>{activeBuild.slots.length} Category-Locked Slots</span>
              </div>

              <h1 className="font-display mt-2 text-3xl font-bold tracking-tight sm:text-4xl lg:text-[2.65rem] lg:leading-[1.12]">
                {activeBuild.heroHeadline}
              </h1>

              <p className={`mt-3 max-w-2xl text-sm leading-relaxed sm:text-base ${mutedTextClass}`}>
                {activeBuild.heroSubcopy}
              </p>
            </div>

            {/* Hardware Visual + Concise Spec Readout */}
            <div
              className={`mt-5 overflow-hidden border ${panelSurfaceClass}`}
              style={{ borderRadius: 'var(--radius-card)' }}
            >
              {renderHardwareImage(
                activeBuild.slug,
                activeImage,
                `${activeBuild.name} workstation hardware`
              )}

              <div className={`border-t px-4 py-3.5 ${dividerClass}`}>
                <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                  {activeBuild.highlightSpecs.map((spec) => (
                    <div key={spec} className="flex items-center gap-2 font-medium">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--brand-accent)]" />
                      <span>{spec}</span>
                    </div>
                  ))}
                </div>

                <div className={`mt-3.5 flex flex-wrap items-center gap-3 border-t pt-3 ${dividerClass}`}>
                  <button
                    type="button"
                    onClick={() => onLaunchBuild(activeBuild.slug)}
                    className="inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap px-5 text-sm font-semibold shadow-sm transition-transform active:scale-[0.98]"
                    style={{
                      backgroundColor: 'var(--brand-primary)',
                      color: 'var(--on-primary)',
                      borderRadius: 'var(--radius-button)',
                    }}
                  >
                    <SlidersHorizontal className="h-4 w-4" />
                    Configure {activeBuild.name}
                    <ArrowRight className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={onBrowseShop}
                    className={`inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap border px-4 text-xs font-semibold transition-colors ${
                      isLightHero
                        ? 'border-[var(--border-hairline)] bg-white text-[var(--text-primary)] hover:border-[var(--brand-primary)]'
                        : 'border-white/15 bg-white/5 text-[var(--text-hero)] hover:bg-white/10'
                    }`}
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    Shop Standalone Parts
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right 5 Columns: Hardware Snapshot & Tiered Bundle Discount Cue */}
          <aside
            className={`flex flex-col justify-between border p-5 sm:p-6 lg:col-span-5 ${panelSurfaceClass}`}
            style={{ borderRadius: 'var(--radius-card)' }}
            aria-label={`Hardware Snapshot for ${activeBuild.name}`}
          >
            <div>
              <div className={`flex flex-wrap items-center justify-between gap-2 border-b pb-3.5 ${dividerClass}`}>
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
                            : isLightHero
                              ? 'border-[var(--border-hairline)] text-[var(--text-secondary)]'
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
              <ul className={`mt-3 divide-y text-xs ${divideClass}`}>
                {activeSnapshot.slotRows.map(({ slot, product, prices }) => (
                  <li key={slot.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className={`truncate text-[11px] ${mutedTextClass}`}>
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
                            <span className={`ml-1.5 text-[11px] line-through ${saleTextClass}`}>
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
            <div className={`mt-4 border-t pt-4 ${dividerClass}`}>
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--brand-accent)]">
                  <ShieldCheck className="h-4 w-4" />
                  Tiered Bundle Progress
                </span>
                <span className="font-mono-num font-bold">
                  100% ({activeSnapshot.fullTierPercent}% Off)
                </span>
              </div>

              {/* Tier Milestones Strip */}
              <div className="mt-2 grid grid-cols-4 gap-1.5 text-center text-[11px]">
                {activeTiers.map((tier) => (
                  <div
                    key={tier.id}
                    className={`border px-1.5 py-1 ${dividerClass}`}
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    <span className={`block font-mono-num ${mutedTextClass}`}>
                      {tier.minCompletionPercent}%
                    </span>
                    <span className={`font-mono-num font-bold ${tierTextClass}`}>
                      -{tier.discountPercent}%
                    </span>
                  </div>
                ))}
              </div>

              <dl className="mt-3.5 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <dt className={mutedTextClass}>Parts Subtotal</dt>
                  <dd className="font-mono-num">
                    {formatMoney(activeSnapshot.baseSubtotal, activeCurrency)}
                  </dd>
                </div>

                {activeSnapshot.storefrontSaleSavings > 0 && (
                  <div className={`flex justify-between ${saleTextClass}`}>
                    <dt className="font-semibold">Storefront Sale Savings</dt>
                    <dd className="font-mono-num font-bold">
                      -{formatMoney(activeSnapshot.storefrontSaleSavings, activeCurrency)}
                    </dd>
                  </div>
                )}

                <div className={`flex justify-between ${tierTextClass}`}>
                  <dt className="font-semibold">
                    Build Tier Discount ({activeSnapshot.fullTierPercent}%)
                  </dt>
                  <dd className="font-mono-num font-bold">
                    -{formatMoney(activeSnapshot.buildTierDiscount, activeCurrency)}
                  </dd>
                </div>

                <div className={`flex items-baseline justify-between border-t pt-2.5 text-base font-bold ${dividerClass}`}>
                  <dt>Build Total ({activeCurrency.code})</dt>
                  <dd className="font-mono-num text-lg">
                    {formatMoney(activeSnapshot.netBuildTotal, activeCurrency)}
                  </dd>
                </div>
              </dl>

              <button
                type="button"
                onClick={() => onLaunchBuild(activeBuild.slug)}
                className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap px-5 text-sm font-semibold shadow-sm transition-transform active:scale-[0.98]"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--on-primary)',
                  borderRadius: 'var(--radius-button)',
                }}
              >
                Launch {activeBuild.name} Build
                <ArrowRight className="h-4 w-4" />
              </button>

              <p className={`mt-2 text-center text-[11px] ${mutedTextClass}`}>
                Same-category swaps · Stack ×2/×3 monitors without clutter
              </p>
            </div>
          </aside>
        </div>

        {/* 6 Primary Workload Selector Cards (01–06) — Each With Specs, Price & Instant CTA */}
        <div className="mt-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[var(--brand-accent)]">
              Select a Workstation Workload (01–06)
            </span>
            <span className={mutedTextClass}>
              Click any card to inspect specs above, or launch straight into its configurator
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
                  className={`flex flex-col justify-between border p-4 transition-colors ${
                    selected
                      ? 'border-[var(--brand-primary)]'
                      : subtleCardClass
                  }`}
                  style={{ borderRadius: 'var(--radius-card)' }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedSlug(build.slug)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono-num font-bold text-[var(--brand-accent)]">
                          {num}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={`truncate ${mutedTextClass}`}>{build.personaTag}</span>
                      </div>
                      <h3 className="font-display mt-1 truncate text-base font-bold">
                        {build.name}
                      </h3>
                      <p className={`mt-1 line-clamp-1 text-xs ${mutedTextClass}`}>
                        {build.highlightSpecs.slice(0, 2).join(' · ')}
                      </p>
                    </button>

                    <div className="shrink-0 text-right">
                      <span className={`block text-[11px] ${mutedTextClass}`}>Complete</span>
                      <span className="font-mono-num text-sm font-bold">
                        {formatMoney(snap.netBuildTotal, activeCurrency)}
                      </span>
                    </div>
                  </div>

                  <div className={`mt-3.5 flex items-center justify-between gap-2 border-t pt-3 ${dividerClass}`}>
                    <button
                      type="button"
                      onClick={() => setSelectedSlug(build.slug)}
                      className={`text-xs font-medium hover:underline ${
                        selected ? 'text-[var(--brand-accent)]' : mutedTextClass
                      }`}
                    >
                      {selected ? 'Inspecting Snapshot' : 'Inspect Specs'}
                    </button>

                    <button
                      type="button"
                      onClick={() => onLaunchBuild(build.slug)}
                      className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap px-3.5 text-xs font-semibold transition-transform active:scale-[0.98]"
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
