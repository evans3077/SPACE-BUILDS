import React from 'react';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Gamepad2,
  Palette,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Terminal,
  Truck,
  Video,
  X,
} from 'lucide-react';
import { storeConfig } from '../config/store.config';
import type { StorefrontLayoutVariant } from '../theme';
import type {
  CurrencyCode,
  CurrencyConfig,
  CustomBuild,
  Product,
} from '../types';
import { HERO_BUILD_IMAGES } from '../lib/heroMedia';
import { formatMoney, getDisplayProductPrices } from '../lib/currency';
import {
  getPersonaProfile,
  getPersonaSurfaceStyle,
  type PersonaIconKey,
} from '../lib/personaProfiles';
import { trackEcommerceEvent } from './ClientSeoAndAnalytics';

function renderPersonaIcon(iconKey: PersonaIconKey, className = 'h-3.5 w-3.5') {
  switch (iconKey) {
    case 'brain-circuit':
      return <Cpu className={className} />;
    case 'terminal':
      return <Terminal className={className} />;
    case 'briefcase':
      return <Briefcase className={className} />;
    case 'gamepad':
      return <Gamepad2 className={className} />;
    case 'palette':
      return <Palette className={className} />;
    case 'video':
      return <Video className={className} />;
    case 'smartphone':
      return <Smartphone className={className} />;
    default:
      return <Cpu className={className} />;
  }
}

interface HeroSectionProps {
  builds: CustomBuild[];
  heroProductsBySku: Record<string, Product>;
  monthlyOrdersByBuild?: Record<string, number>;
  currencies: CurrencyConfig[];
  selectedCurrency: CurrencyCode;
  layoutVariant?: StorefrontLayoutVariant;
  verticalPreviewLabel?: string;
  onLaunchBuild: (slug: string) => void;
  onOpenPolicy?: (slug: string) => void;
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
  monthlyOrdersByBuild = {},
  currencies,
  selectedCurrency,
  layoutVariant = 'command-deck',
  verticalPreviewLabel,
  onLaunchBuild,
  onOpenPolicy,
}) => {
  const [selectedSlug, setSelectedSlug] = React.useState<string>(builds[0]?.slug || '');
  const hasLoopClones = builds.length > 1;
  const [trackIndex, setTrackIndex] = React.useState<number>(() => (builds.length > 1 ? 1 : 0));
  const [disableTrackTransition, setDisableTrackTransition] = React.useState(false);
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
  const wrapSnapTimerRef = React.useRef<number | null>(null);
  const tablistRef = React.useRef<HTMLDivElement | null>(null);
  const tabButtonRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const mountTimestampRef = React.useRef<number>(Date.now());
  const firstInteractionMsRef = React.useRef<number | null>(null);

  const recordFirstInteractionMs = React.useCallback((): number => {
    if (firstInteractionMsRef.current === null) {
      firstInteractionMsRef.current = Math.max(0, Date.now() - mountTimestampRef.current);
    }
    return firstInteractionMsRef.current;
  }, []);

  const markActiveInteraction = React.useCallback(() => {
    setIsInteracting(true);
    if (interactionTimerRef.current) {
      window.clearTimeout(interactionTimerRef.current);
    }
    interactionTimerRef.current = window.setTimeout(() => {
      setIsInteracting(false);
    }, 3200);
  }, []);

  React.useEffect(() => {
    return () => {
      if (interactionTimerRef.current) {
        window.clearTimeout(interactionTimerRef.current);
      }
      if (wrapSnapTimerRef.current) {
        window.clearTimeout(wrapSnapTimerRef.current);
      }
    };
  }, []);

  React.useEffect(() => {
    if (builds.length > 0 && !builds.some((b) => b.slug === selectedSlug)) {
      setSelectedSlug(builds[0].slug);
      setDisableTrackTransition(true);
      setTrackIndex(builds.length > 1 ? 1 : 0);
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

  // Re-enable CSS transition smoothly after an invisible clone-to-real snap commits
  React.useEffect(() => {
    if (!disableTrackTransition) return;
    let raf1 = 0;
    let raf2 = 0;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setDisableTrackTransition(false);
      });
    });
    return () => {
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [disableTrackTransition]);

  const finalizeWrapSnap = React.useCallback(() => {
    if (!hasLoopClones) return;
    if (wrapSnapTimerRef.current) {
      window.clearTimeout(wrapSnapTimerRef.current);
      wrapSnapTimerRef.current = null;
    }
    if (trackIndex === builds.length + 1) {
      setDisableTrackTransition(true);
      setTrackIndex(1);
    } else if (trackIndex === 0) {
      setDisableTrackTransition(true);
      setTrackIndex(builds.length);
    }
  }, [hasLoopClones, trackIndex, builds.length]);

  React.useEffect(() => {
    if (!hasLoopClones) return;
    if (trackIndex === 0 || trackIndex === builds.length + 1) {
      if (wrapSnapTimerRef.current) {
        window.clearTimeout(wrapSnapTimerRef.current);
      }
      wrapSnapTimerRef.current = window.setTimeout(() => {
        finalizeWrapSnap();
      }, reducedMotion ? 20 : 300);
      return () => {
        if (wrapSnapTimerRef.current) {
          window.clearTimeout(wrapSnapTimerRef.current);
          wrapSnapTimerRef.current = null;
        }
      };
    }
  }, [hasLoopClones, trackIndex, builds.length, reducedMotion, finalizeWrapSnap]);

  const scrollActiveTabIntoView = React.useCallback(
    (behavior: ScrollBehavior = 'smooth') => {
      const container = tablistRef.current;
      const btn = tabButtonRefs.current[activeBuildIndex];
      if (!container || !btn) return;
      if (container.scrollWidth <= container.clientWidth) return;
      const targetLeft = btn.offsetLeft - container.clientWidth / 2 + btn.clientWidth / 2;
      container.scrollTo({
        left: Math.max(0, targetLeft),
        behavior: reducedMotion ? 'auto' : behavior,
      });
    },
    [activeBuildIndex, reducedMotion]
  );

  React.useEffect(() => {
    scrollActiveTabIntoView('smooth');
  }, [scrollActiveTabIntoView]);

  React.useEffect(() => {
    const container = tablistRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      scrollActiveTabIntoView('auto');
    });
    ro.observe(container);
    return () => ro.disconnect();
  }, [scrollActiveTabIntoView]);

  const isAutoPaused =
    isHovered ||
    isFocusedWithin ||
    isInteracting ||
    Boolean(detailsOpenSlug) ||
    isTabHidden ||
    userPaused ||
    reducedMotion ||
    builds.length <= 1;

  const stepToNextRef = React.useRef<() => void>(() => {});
  stepToNextRef.current = () => {
    if (builds.length <= 1) return;
    const nextIdx = (activeBuildIndex + 1) % builds.length;
    setDisableTrackTransition(false);
    setTrackIndex(activeBuildIndex === builds.length - 1 ? builds.length + 1 : nextIdx + 1);
    setSelectedSlug(builds[nextIdx].slug);
  };

  React.useEffect(() => {
    if (isAutoPaused || builds.length <= 1) return;
    const AUTO_SLIDE_INTERVAL_MS = 4200;
    const timer = window.setInterval(() => {
      stepToNextRef.current();
    }, AUTO_SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [isAutoPaused, builds.length]);

  if (!activeBuild) return null;

  const selectBuildByIndex = (rawIndex: number, source: 'tab' | 'arrow' | 'swipe' = 'tab') => {
    if (builds.length === 0) return;
    markActiveInteraction();
    const ttfi = recordFirstInteractionMs();
    if (builds.length === 1) {
      setDetailsOpenSlug(null);
      setSelectedSlug(builds[0].slug);
      setTrackIndex(0);
      return;
    }

    const targetIdx = ((rawIndex % builds.length) + builds.length) % builds.length;
    if (targetIdx === activeBuildIndex) return;

    setDetailsOpenSlug(null);
    setDisableTrackTransition(false);

    if (rawIndex >= builds.length || (activeBuildIndex === builds.length - 1 && targetIdx === 0 && builds.length > 2)) {
      setTrackIndex(builds.length + 1);
    } else if (rawIndex < 0 || (activeBuildIndex === 0 && targetIdx === builds.length - 1 && builds.length > 2)) {
      setTrackIndex(0);
    } else {
      setTrackIndex(targetIdx + 1);
    }
    const targetBuild = builds[targetIdx];
    setSelectedSlug(targetBuild.slug);
    trackEcommerceEvent('hero_persona_interact', {
      buildSlug: targetBuild.slug,
      buildName: targetBuild.name,
      source,
      timeToFirstInteractionMs: ttfi,
    });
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

    if (wasHorizontal && Math.abs(diff) >= 28) {
      if (diff > 0) {
        selectBuildByIndex(activeBuildIndex + 1, 'swipe');
      } else {
        selectBuildByIndex(activeBuildIndex - 1, 'swipe');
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
      className="relative w-full overflow-hidden border-b border-[var(--border-hero)] bg-[var(--bg-hero)] text-[var(--text-hero)]"
      aria-label="Custom Workstation Builds"
      onFocusCapture={(e) => {
        const target = e.target as HTMLElement | null;
        if (target?.matches?.(':focus-visible')) {
          setIsFocusedWithin(true);
        }
      }}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsFocusedWithin(false);
          setIsInteracting(false);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') {
          selectBuildByIndex(activeBuildIndex + 1, 'arrow');
        } else if (e.key === 'ArrowLeft') {
          selectBuildByIndex(activeBuildIndex - 1, 'arrow');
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
            transform: `translate3d(calc(-${trackIndex * 100}% + ${dragOffsetPx}px), 0, 0)`,
            transition: disableTrackTransition || dragOffsetPx !== 0 ? 'none' : undefined,
          }}
          onTransitionEnd={(e) => {
            if (e.target === e.currentTarget && e.propertyName === 'transform') {
              finalizeWrapSnap();
            }
          }}
        >
          {(hasLoopClones
            ? [
                {
                  build: builds[builds.length - 1],
                  realIdx: builds.length - 1,
                  isClone: true,
                  renderKey: `${builds[builds.length - 1].id}-clone-prev`,
                },
                ...builds.map((build, idx) => ({
                  build,
                  realIdx: idx,
                  isClone: false,
                  renderKey: build.id,
                })),
                {
                  build: builds[0],
                  realIdx: 0,
                  isClone: true,
                  renderKey: `${builds[0].id}-clone-next`,
                },
              ]
            : builds.map((build, idx) => ({
                build,
                realIdx: idx,
                isClone: false,
                renderKey: build.id,
              }))
          ).map(({ build, realIdx, isClone, renderKey }) => {
            const isCardVisible = !isClone && realIdx === activeBuildIndex;
            const imgSrc =
              HERO_BUILD_IMAGES[build.heroImageKey] || HERO_BUILD_IMAGES['ai-workforce'];
            const snap = computeBuildSnapshot(build, heroProductsBySku, activeCurrency);
            const persona = getPersonaProfile(build.slug, build.name);
            const surface = getPersonaSurfaceStyle(build.slug, build.name);
            const isDetailsOpen = detailsOpenSlug === build.slug;

            return (
              <article
                key={renderKey}
                aria-hidden={!isCardVisible}
                className="relative w-full shrink-0 overflow-hidden bg-[var(--bg-hero)]"
              >
                {/* Subtle Per-Persona Ambient Backdrop Glow */}
                <div
                  className="pointer-events-none absolute inset-0 z-0"
                  style={{
                    background: `radial-gradient(640px circle at 24% 50%, ${surface.glowBg}, transparent 68%)`,
                    opacity: 'var(--hero-ambient-opacity, 1)',
                  }}
                  aria-hidden="true"
                />

                {/* Orbital Command & Blueprint Coordinate Grid (Strictly Masked on Copy Plane) */}
                <div
                  className="sb-hero-command-grid pointer-events-none absolute inset-0 z-0"
                  aria-hidden="true"
                />

                {/* Hardware Photography Container — Structurally Adapted to Theme Layout Variant */}
                <div
                  className={
                    layoutVariant === 'editorial-gallery'
                      ? 'relative z-[1] mx-4 mt-4 aspect-[16/10] overflow-hidden border border-[var(--border-hero)] bg-[var(--bg-hero-card)] sm:mx-6 sm:aspect-[16/9] lg:absolute lg:inset-y-8 lg:right-8 lg:mx-0 lg:mt-0 lg:aspect-auto lg:w-[48%]'
                      : layoutVariant === 'blueprint-grid'
                        ? 'relative z-[1] mx-4 mt-4 flex aspect-[16/10] flex-col overflow-hidden border border-[var(--border-hero)] bg-[var(--bg-hero-card)] sm:mx-6 sm:aspect-[16/9] lg:absolute lg:inset-y-6 lg:right-8 lg:mx-0 lg:mt-0 lg:aspect-auto lg:w-[49%]'
                        : layoutVariant === 'creator-workspace'
                          ? 'relative z-[1] mx-4 mt-4 aspect-[16/10] overflow-hidden border border-[var(--border-hero)] bg-[var(--bg-hero-card)] shadow-xl sm:mx-6 sm:aspect-[16/9] lg:absolute lg:inset-y-6 lg:right-8 lg:mx-0 lg:mt-0 lg:aspect-auto lg:w-[50%]'
                          : layoutVariant === 'express-mobile'
                            ? 'relative z-[1] aspect-[16/9] w-full overflow-hidden bg-[var(--bg-hero-card)] lg:absolute lg:inset-y-0 lg:right-0 lg:aspect-auto lg:w-[53%]'
                            : 'relative z-[1] aspect-[16/10] w-full overflow-hidden bg-[var(--bg-hero-card)] sm:aspect-[16/9] lg:absolute lg:inset-y-0 lg:right-0 lg:aspect-auto lg:w-[58%] xl:w-[57%]'
                  }
                  style={
                    layoutVariant === 'editorial-gallery' || layoutVariant === 'creator-workspace' || layoutVariant === 'blueprint-grid'
                      ? { borderRadius: 'var(--radius-card)' }
                      : undefined
                  }
                >
                  {layoutVariant === 'blueprint-grid' && (
                    <div className="flex shrink-0 items-center justify-between border-b border-[var(--border-hero)] bg-[var(--bg-hero)]/95 px-3 py-1.5 font-mono-num text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-hero-muted)]">
                      <span>VIEWPORT // {build.slug.toUpperCase()}</span>
                      <span className="text-[var(--hero-badge-ink)]">
                        {build.slots.length} MODULES
                      </span>
                    </div>
                  )}

                  {layoutVariant === 'performance-lab' && (
                    <>
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-3 top-3 z-10 h-5 w-5 border-l-2 border-t-2"
                        style={{ borderColor: surface.accentColor }}
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute right-3 top-3 z-10 h-5 w-5 border-r-2 border-t-2"
                        style={{ borderColor: surface.accentColor }}
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-3 left-3 z-10 h-5 w-5 border-b-2 border-l-2"
                        style={{ borderColor: surface.accentColor }}
                      />
                    </>
                  )}

                  <div className="relative h-full w-full flex-1 overflow-hidden">
                    {verticalPreviewLabel ? (
                      <div className="flex h-full min-h-[320px] w-full flex-col justify-between bg-[var(--bg-surface)] p-6 sm:p-8">
                        <div>
                          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
                            <span className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--brand-primary-ink)]">
                              {verticalPreviewLabel} Preset Blueprint
                            </span>
                            <span className="font-mono-num text-[11px] font-semibold text-[var(--text-secondary)]">
                              {build.slots.length} Slots Included
                            </span>
                          </div>
                          <ul className="mt-4 divide-y divide-[var(--border-hairline)]">
                            {build.slots.slice(0, 6).map((slot, sIdx) => {
                              const defaultProd = heroProductsBySku[slot.defaultSku];
                              return (
                                <li key={slot.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                                  <div className="min-w-0">
                                    <p className="font-semibold text-[var(--text-primary)]">
                                      <span className="font-mono-num mr-2 text-[var(--brand-primary-ink)]">
                                        {String(sIdx + 1).padStart(2, '0')}
                                      </span>
                                      {slot.roleLabel}
                                    </p>
                                    {defaultProd && (
                                      <p className="truncate pl-6 text-[11px] text-[var(--text-secondary)]">
                                        {defaultProd.name}
                                      </p>
                                    )}
                                  </div>
                                  {defaultProd && (
                                    <span className="font-mono-num shrink-0 text-[11px] font-semibold text-[var(--text-primary)]">
                                      {formatMoney(defaultProd.salePriceUsd ?? defaultProd.priceUsd, activeCurrency)}
                                    </span>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                        <p className="mt-4 border-t border-[var(--border-hairline)] pt-3 text-[11px] text-[var(--text-secondary)]">
                          Replace placeholder visuals with your own studio photography anytime in Admin &rarr; Media.
                        </p>
                      </div>
                    ) : failedImgs[build.slug] || !imgSrc ? (
                      <div
                        className="flex h-full w-full items-center justify-center bg-[var(--bg-hero-card)]"
                        aria-hidden="true"
                      >
                        <Cpu className="h-14 w-14 text-[var(--brand-accent)]/40" strokeWidth={1.4} />
                      </div>
                    ) : (
                      <img
                        src={imgSrc}
                        alt={isClone ? '' : `${build.name} custom workstation hardware`}
                        width={1376}
                        height={768}
                        referrerPolicy="no-referrer"
                        loading={isCardVisible ? 'eager' : 'lazy'}
                        fetchPriority={isCardVisible ? 'high' : 'low'}
                        decoding={isCardVisible ? 'sync' : 'async'}
                        onError={() => setFailedImgs((prev) => ({ ...prev, [build.slug]: true }))}
                        className="h-full w-full object-cover object-center"
                      />
                    )}
                    {/* Edge Blend Masks Only on Full-Bleed Variants */}
                    {(layoutVariant === 'command-deck' ||
                      layoutVariant === 'performance-lab' ||
                      layoutVariant === 'express-mobile') && (
                      <>
                        <div
                          className="pointer-events-none absolute inset-y-0 left-0 hidden w-32 bg-gradient-to-r from-[var(--bg-hero)] via-[var(--bg-hero)]/65 to-transparent lg:block"
                          aria-hidden="true"
                        />
                        <div
                          className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[var(--bg-hero)] via-[var(--bg-hero)]/50 to-transparent lg:hidden"
                          aria-hidden="true"
                        />
                      </>
                    )}
                    {!verticalPreviewLabel && (
                      <span
                        className="font-mono-num pointer-events-none absolute bottom-3 right-4 border border-[var(--border-hero)] bg-[var(--bg-hero)]/90 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-hero)] backdrop-blur-xs"
                        style={{ borderRadius: 'var(--radius-button)' }}
                      >
                        {layoutVariant === 'performance-lab'
                          ? `ACTIVE RIG · ${build.slots.length} SLOTS`
                          : `${build.slots.length} ${storeConfig.terminology.slotPlural} · Category-Locked`}
                      </span>
                    )}
                  </div>
                </div>

                {/* Copy & Conversion Action Column */}
                <div
                  className={`relative z-10 mx-auto flex w-full max-w-7xl items-center px-4 sm:px-6 lg:px-8 ${
                    layoutVariant === 'editorial-gallery'
                      ? 'pb-6 pt-5 sm:pb-8 lg:min-h-[480px] lg:py-12'
                      : layoutVariant === 'express-mobile'
                        ? 'pb-4 pt-3 sm:pb-5 lg:min-h-[380px] lg:py-6'
                        : 'pb-5 pt-3 sm:pb-6 sm:pt-4 lg:min-h-[455px] lg:py-8 xl:min-h-[490px]'
                  }`}
                >
                  <div
                    className={`w-full min-w-0 lg:pr-8 ${
                      layoutVariant === 'editorial-gallery' ||
                      layoutVariant === 'blueprint-grid' ||
                      layoutVariant === 'creator-workspace'
                        ? 'lg:w-[46%] xl:w-[45%]'
                        : 'lg:w-[44%] xl:w-[42%]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em]"
                        style={{
                          backgroundColor: surface.tintBg,
                          borderColor: surface.borderTint,
                          color: `color-mix(in srgb, ${surface.accentColor} 42%, var(--text-hero))`,
                          borderRadius: 'var(--radius-button)',
                        }}
                      >
                        {renderPersonaIcon(persona.iconKey, 'h-3 w-3 shrink-0')}
                        <span>{build.name}</span>
                      </span>
                      <span className="truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-hero-muted)]">
                        {persona.tabTagline}
                      </span>
                    </div>

                    {isCardVisible ? (
                      <h1
                        className={`font-display mt-2.5 font-bold leading-[1.12] tracking-tight text-[var(--text-hero)] ${
                          layoutVariant === 'performance-lab'
                            ? 'text-2xl uppercase sm:text-3xl lg:text-[2.1rem]'
                            : layoutVariant === 'editorial-gallery'
                              ? 'text-2xl sm:text-3xl lg:text-[2.3rem]'
                              : layoutVariant === 'express-mobile'
                                ? 'text-xl sm:text-2xl lg:text-[1.9rem]'
                                : 'text-2xl sm:text-3xl lg:text-[2.15rem]'
                        }`}
                      >
                        {build.heroHeadline}
                      </h1>
                    ) : (
                      <p
                        className={`font-display mt-2.5 font-bold leading-[1.12] tracking-tight text-[var(--text-hero)] ${
                          layoutVariant === 'performance-lab'
                            ? 'text-2xl uppercase sm:text-3xl lg:text-[2.1rem]'
                            : layoutVariant === 'editorial-gallery'
                              ? 'text-2xl sm:text-3xl lg:text-[2.3rem]'
                              : layoutVariant === 'express-mobile'
                                ? 'text-xl sm:text-2xl lg:text-[1.9rem]'
                                : 'text-2xl sm:text-3xl lg:text-[2.15rem]'
                        }`}
                      >
                        {build.heroHeadline}
                      </p>
                    )}

                    <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[var(--text-hero)]/85 sm:text-[13px]">
                      {persona.whoItIsFor}
                    </p>

                    {layoutVariant === 'performance-lab' && build.highlightSpecs.length > 0 && (
                      <ul className="mt-3 grid grid-cols-2 gap-2 text-[11px] font-semibold text-[var(--text-hero)] sm:grid-cols-3">
                        {build.highlightSpecs.slice(0, 3).map((spec) => (
                          <li
                            key={spec}
                            className="font-mono-num truncate border-l-2 bg-[var(--hero-spec-bg)] px-2.5 py-1.5"
                            style={{ borderLeftColor: surface.accentColor }}
                          >
                            {spec}
                          </li>
                        ))}
                      </ul>
                    )}

                    {layoutVariant === 'blueprint-grid' && (
                      <div className="mt-3 grid grid-cols-3 gap-1.5 border border-[var(--border-hero)] bg-[var(--bg-hero-card)] p-2 font-mono-num text-[10px]">
                        {snap.slotRows.slice(0, 3).map(({ slot }, slotIdx) => (
                          <div key={slot.id} className="min-w-0 border-r border-[var(--border-hero)] pr-1.5 last:border-r-0 last:pr-0">
                            <span className="block text-[var(--hero-badge-ink)]">
                              [{String(slotIdx + 1).padStart(2, '0')}]
                            </span>
                            <span className="block truncate font-semibold text-[var(--text-hero)]">
                              {slot.roleLabel}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {layoutVariant === 'creator-workspace' && persona.outcomeBullets[0] && (
                      <div
                        className="mt-3 border border-[var(--border-hero)] bg-[var(--bg-hero-card)] px-3 py-2 text-xs text-[var(--text-hero)]/90"
                        style={{ borderRadius: 'var(--radius-button)' }}
                      >
                        {persona.outcomeBullets[0]}
                      </div>
                    )}

                    <div className="mt-3.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <span className="font-mono-num text-2xl font-bold tracking-tight text-[var(--text-hero)] sm:text-[1.75rem]">
                        {formatMoney(snap.netBuildTotal, activeCurrency)}
                      </span>
                      <span
                        className="font-mono-num text-xs font-medium"
                        style={{ color: 'var(--hero-status-success-ink, #34D399)' }}
                      >
                        Includes {snap.fullTierPercent}% full-stack savings
                      </span>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-3 sm:gap-4">
                      <button
                        type="button"
                        tabIndex={isCardVisible ? 0 : -1}
                        onClick={() => {
                          const ttfi = recordFirstInteractionMs();
                          trackEcommerceEvent('hero_configure_click', {
                            buildSlug: build.slug,
                            buildName: build.name,
                            source: 'hero_cta',
                            timeToFirstInteractionMs: ttfi,
                          });
                          onLaunchBuild(build.slug);
                        }}
                        className="inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap px-5 text-xs font-semibold shadow-sm transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.98] sm:h-11 sm:px-6 sm:text-sm"
                        style={{
                          backgroundColor: 'var(--brand-primary)',
                          color: 'var(--on-primary)',
                          borderRadius: 'var(--radius-button)',
                        }}
                      >
                        <span>{storeConfig.terminology.bundleActionLabel}</span>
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
                        className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-[var(--text-hero)]/85 transition-colors hover:text-[var(--text-hero)] sm:h-11 sm:text-sm"
                      >
                        <span>{isDetailsOpen ? 'Hide specs' : 'Specs & parts'}</span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-[var(--text-hero-muted)] transition-transform duration-200 ${
                            isDetailsOpen ? 'rotate-180 text-[var(--hero-badge-ink)]' : ''
                          }`}
                        />
                      </button>
                    </div>

                    {/* Single Compact Trust Strip */}
                    {storeConfig.trust.enabled && (
                      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-hero-muted)]">
                        <span className="inline-flex items-center gap-1">
                          <Truck className="h-3 w-3 shrink-0" />
                          <span>{storeConfig.trust.shortShipLabel}</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <ShieldCheck
                            className="h-3 w-3 shrink-0"
                            style={{ color: 'var(--hero-status-success-ink, #34D399)' }}
                          />
                          <span>{storeConfig.trust.shortWarrantyLabel}</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        {onOpenPolicy ? (
                          <button
                            type="button"
                            tabIndex={isCardVisible ? 0 : -1}
                            onClick={() => onOpenPolicy('return-policy')}
                            className="inline-flex min-h-6 items-center gap-1 py-1 text-[var(--text-hero)]/85 underline decoration-[var(--border-hero)] underline-offset-4 transition-colors hover:text-[var(--text-hero)]"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>{storeConfig.trust.shortReturnLabel}</span>
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <RotateCcw className="h-3 w-3" />
                            <span>{storeConfig.trust.shortReturnLabel}</span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Compact Single-Row Persona Switcher Rail */}
      <div
        className="border-t border-[var(--border-hero)] bg-[var(--bg-hero)]"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => {
          setIsHovered(false);
          setIsInteracting(false);
        }}
      >
        <div className="mx-auto flex max-w-7xl flex-col sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between border-b border-[var(--border-hero)] px-4 py-1.5 text-[11px] text-[var(--text-hero-muted)] sm:hidden">
            <span className="font-medium uppercase tracking-wider">Swipe or Pick Build</span>
            <div className="flex items-center gap-2">
              <span className="font-mono-num">
                {String(activeBuildIndex + 1).padStart(2, '0')} / {String(builds.length).padStart(2, '0')}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => selectBuildByIndex(activeBuildIndex - 1, 'arrow')}
                  className="inline-flex h-11 w-11 items-center justify-center rounded border border-[var(--border-hero)] text-[var(--text-hero)]/85 active:scale-95"
                  aria-label="Previous build"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => selectBuildByIndex(activeBuildIndex + 1, 'arrow')}
                  className="inline-flex h-11 w-11 items-center justify-center rounded border border-[var(--border-hero)] text-[var(--text-hero)]/85 active:scale-95"
                  aria-label="Next build"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          <div
            ref={tablistRef}
            className="flex flex-1 items-stretch gap-1 overflow-x-auto px-3 sm:px-0"
            role="tablist"
            aria-label="Select featured custom build"
          >
            {builds.map((build, idx) => {
              const isSelected = build.slug === activeBuild.slug;
              const persona = getPersonaProfile(build.slug, build.name);
              const tabSurface = getPersonaSurfaceStyle(build.slug, build.name);
              return (
                <button
                  key={build.id}
                  ref={(el) => {
                    tabButtonRefs.current[idx] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => selectBuildByIndex(idx, 'tab')}
                  className={`group relative flex h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-left transition-colors sm:px-3.5 ${
                    isSelected
                      ? 'text-[var(--text-hero)]'
                      : 'border-transparent text-[var(--text-hero-muted)] hover:bg-[var(--hero-surface-hover)] hover:text-[var(--text-hero)]'
                  }`}
                  style={
                    isSelected
                      ? {
                          borderBottomColor: 'var(--border-hero)',
                          backgroundColor: tabSurface.tintBg,
                        }
                      : undefined
                  }
                >
                  <span
                    className="inline-flex h-5 w-5 items-center justify-center border transition-colors"
                    style={
                      isSelected
                        ? {
                            color: `color-mix(in srgb, ${tabSurface.accentColor} 42%, var(--text-hero))`,
                            borderColor: tabSurface.borderTint,
                            backgroundColor: 'var(--bg-hero)',
                            borderRadius: 'var(--radius-button)',
                          }
                        : {
                            borderColor: 'transparent',
                            borderRadius: 'var(--radius-button)',
                          }
                    }
                  >
                    {renderPersonaIcon(persona.iconKey, 'h-3.5 w-3.5 shrink-0')}
                  </span>
                  <span className="whitespace-nowrap text-xs font-semibold sm:text-[13px]">
                    {build.name}
                  </span>
                  {isSelected && (
                    <span
                      key={isAutoPaused ? `${build.slug}-paused` : `${build.slug}-live`}
                      className={`pointer-events-none absolute -bottom-[2px] left-0 right-0 h-[2px] ${
                        isAutoPaused ? '' : 'sb-hero-progress-bar'
                      }`}
                      style={{ backgroundColor: tabSurface.accentColor }}
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="hidden shrink-0 items-center gap-1 py-1.5 sm:flex">
            <span className="font-mono-num mr-2 text-[11px] tracking-wider text-[var(--text-hero-muted)]">
              {String(activeBuildIndex + 1).padStart(2, '0')} / {String(builds.length).padStart(2, '0')}
            </span>

            <button
              type="button"
              onClick={() => setUserPaused((p) => !p)}
              className="inline-flex h-10 w-10 items-center justify-center text-[var(--text-hero-muted)] transition-colors hover:text-[var(--text-hero)] active:scale-95"
              aria-label={userPaused ? 'Resume auto-sliding builds' : 'Pause auto-sliding builds'}
              aria-pressed={userPaused}
            >
              {userPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => selectBuildByIndex(activeBuildIndex - 1, 'arrow')}
              className="inline-flex h-10 w-10 items-center justify-center text-[var(--text-hero-muted)] transition-colors hover:text-[var(--text-hero)] active:scale-95"
              aria-label="Previous workstation build"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => selectBuildByIndex(activeBuildIndex + 1, 'arrow')}
              className="inline-flex h-10 w-10 items-center justify-center text-[var(--text-hero-muted)] transition-colors hover:text-[var(--text-hero)] active:scale-95"
              aria-label="Next workstation build"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* On-Demand Build Overview, Outcomes, Specs & Parts Inspector */}
      {inspectedBuild && inspectedSnapshot && (
        <div
          id="hero-build-details"
          className="sb-panel-reveal border-t border-[var(--border-hero)] bg-[var(--bg-hero-card)]"
        >
          <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
            {(() => {
              const inspectedPersona = getPersonaProfile(inspectedBuild.slug, inspectedBuild.name);
              return (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-hero)] pb-5">
                    <div className="max-w-3xl">
                      <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--hero-badge-ink)]">
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>{inspectedPersona.popularityCue}</span>
                        {(monthlyOrdersByBuild[inspectedBuild.slug] ?? 0) > 0 && (
                          <span className="font-mono-num text-[var(--text-hero)]/85">
                            · {monthlyOrdersByBuild[inspectedBuild.slug]} built this month
                          </span>
                        )}
                      </p>
                      <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-hero)]/90">
                        {inspectedBuild.heroSubcopy}
                      </p>
                      <ul className="mt-3 grid grid-cols-1 gap-2 text-xs text-[var(--text-hero)]/80 sm:grid-cols-3">
                        {inspectedPersona.outcomeBullets.slice(0, 3).map((bullet) => (
                          <li key={bullet} className="flex items-start gap-1.5">
                            <CheckCircle2
                              className="mt-0.5 h-3.5 w-3.5 shrink-0"
                              style={{
                                color: `color-mix(in srgb, ${inspectedPersona.accentColor} 48%, var(--text-hero))`,
                              }}
                            />
                            <span>{bullet}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          const ttfi = recordFirstInteractionMs();
                          trackEcommerceEvent('hero_configure_click', {
                            buildSlug: inspectedBuild.slug,
                            buildName: inspectedBuild.name,
                            source: 'specs_inspector_cta',
                            timeToFirstInteractionMs: ttfi,
                          });
                          onLaunchBuild(inspectedBuild.slug);
                        }}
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
                        className="inline-flex h-9 w-9 items-center justify-center text-[var(--text-hero-muted)] transition-colors hover:text-[var(--text-hero)]"
                        aria-label="Close specs and parts"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </>
              );
            })()}

            <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
              <ul className="divide-y divide-[var(--border-hero)] lg:col-span-8">
                {inspectedSnapshot.slotRows.map(({ slot, product, prices }) => (
                  <li
                    key={slot.id}
                    className="flex items-center justify-between gap-4 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="text-[11px] font-medium text-[var(--text-hero-muted)]">
                        {slot.roleLabel}
                        {slot.allowMultiUnit ? ' · Multi-unit ready' : ''}
                      </span>
                      <p className="truncate font-semibold text-[var(--text-hero)]">
                        {product ? product.name : slot.defaultSku}
                      </p>
                    </div>
                    <span className="font-mono-num shrink-0 font-semibold text-[var(--text-hero)]/90">
                      {prices ? formatMoney(prices.effective, activeCurrency) : '—'}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="flex flex-col justify-between gap-4 border-t border-[var(--border-hero)] pt-5 lg:col-span-4 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-hero-muted)]">
                    Bundle Tier Milestones
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
                    {inspectedTiers.map((tier) => (
                      <div
                        key={tier.id}
                        className="border border-[var(--border-hero)] bg-[var(--hero-spec-bg)] px-3 py-2"
                        style={{ borderRadius: 'var(--radius-button)' }}
                      >
                        <span className="block font-mono-num text-[11px] text-[var(--text-hero-muted)]">
                          {tier.minCompletionPercent}%+ stack
                        </span>
                        <span
                          className="font-mono-num font-bold"
                          style={{ color: 'var(--hero-status-success-ink, #34D399)' }}
                        >
                          -{tier.discountPercent}% off
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5 border-t border-[var(--border-hero)] pt-4 text-xs">
                  {inspectedSnapshot.storefrontSaleSavings > 0 && (
                    <div
                      className="flex items-center justify-between"
                      style={{ color: 'var(--hero-status-sale-ink, #FBBF24)' }}
                    >
                      <span>Storefront sale savings</span>
                      <span className="font-mono-num font-semibold">
                        -{formatMoney(inspectedSnapshot.storefrontSaleSavings, activeCurrency)}
                      </span>
                    </div>
                  )}
                  <div
                    className="flex items-center justify-between"
                    style={{ color: 'var(--hero-status-success-ink, #34D399)' }}
                  >
                    <span>Full-stack tier discount ({inspectedSnapshot.fullTierPercent}%)</span>
                    <span className="font-mono-num font-semibold">
                      -{formatMoney(inspectedSnapshot.buildTierDiscount, activeCurrency)}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between pt-1.5 text-[var(--text-hero)]">
                    <span className="text-[var(--text-hero-muted)]">Net full-stack total</span>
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
