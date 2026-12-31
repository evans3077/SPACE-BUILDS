import React from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Bookmark,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Cpu,
  Gamepad2,
  Info,
  Layers,
  Minus,
  Palette,
  Plus,
  Quote,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Terminal,
  Trash2,
  Truck,
  Video,
  X,
} from 'lucide-react';
import { useScrollSpy } from '../hooks/useScrollSpy';
import { formatRelativeDraftAge } from '../lib/draftRecovery';
import { storeConfig } from '../config/store.config';
import type {
  BuildSlot,
  CartQuoteBuildGroupInput,
  CartQuoteResponse,
  CurrencyCode,
  CurrencyConfig,
  CustomBuild,
  Product,
  SavedBuild,
  TopologyZone,
} from '../types';
import { apiRequest } from '../lib/api';
import { applyProductToBuildDraft } from '../lib/buildBridge';
import { evaluateConfiguratorRules } from '../lib/configuratorRules';
import { formatMoney, getDisplayProductPrices } from '../lib/currency';
import { HERO_BUILD_IMAGES } from '../lib/heroMedia';
import {
  getPersonaProfile,
  getPersonaSurfaceStyle,
  getSlotEducationNote,
  getSlotRecommendation,
  STOREFRONT_TRUST_STANDARD,
  type PersonaIconKey,
} from '../lib/personaProfiles';
import { copyToClipboard } from '../lib/clipboard';
import { getViewportBucket, trackEcommerceEvent } from './ClientSeoAndAnalytics';
import { useFocusTrap } from './AccessibleModal';
import { resolveActiveSectionId } from '../lib/stickySubnav';
import { Breadcrumbs } from './Breadcrumbs';
import { HardwareVisual } from './HardwareVisual';
import { StickySubnav, scrollElementBelowStickyNav } from './StickySubnav';

function renderConfiguratorPersonaIcon(iconKey: PersonaIconKey, className = 'h-3.5 w-3.5') {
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

export interface WorkingBuildSlotState {
  slotId: string;
  sku: string;
  qty: number;
  included: boolean;
}

interface BuildConfiguratorViewProps {
  slug: string;
  allBuilds?: CustomBuild[];
  currency: CurrencyConfig;
  currencies?: CurrencyConfig[];
  onSelectCurrency?: (code: CurrencyCode) => void;
  onSelectBuildSlug?: (slug: string) => void;
  onOpenPolicy?: (slug: string) => void;
  onOpenAccount?: () => void;
  onOpenCommunity?: (buildSlug?: string) => void;
  onSavedBuildCreated?: (saved: SavedBuild) => void;
  customerAuthenticated: boolean;
  initialResumeBuild?: SavedBuild | null;
  preselectedSku?: string;
  onBackHome: () => void;
  onAddBuildToBag: (group: CartQuoteBuildGroupInput) => void;
  onOpenProduct: (slug: string) => void;
}

const ZONE_LABELS: Record<TopologyZone, string> = storeConfig.configuratorZones.reduce(
  (acc, zone) => {
    acc[zone.id] = zone.label;
    return acc;
  },
  {
    compute: 'Core Compute',
    display: 'Displays',
    input: 'Input & Control',
    studio: 'Audio / Creative',
    power: 'Power & Protection',
  } as Record<TopologyZone, string>
);

const ZONE_ORDER: TopologyZone[] = storeConfig.configuratorZones.map((z) => z.id);

function inferZoneFromProduct(product: Product): TopologyZone {
  const configuredGroup = storeConfig.compatibilityGroups.find(
    (g) => g.id === product.swapGroup
  );
  if (configuredGroup) return configuredGroup.zone;
  const key = `${product.swapGroup} ${product.category} ${product.subcategory}`.toLowerCase();
  for (const zone of storeConfig.configuratorZones) {
    if (zone.keywords.some((kw) => key.includes(kw.toLowerCase()))) {
      return zone.id;
    }
  }
  return 'compute';
}

export const BuildConfiguratorView: React.FC<BuildConfiguratorViewProps> = ({
  slug,
  allBuilds = [],
  currency,
  currencies = [],
  onSelectCurrency,
  onSelectBuildSlug,
  onOpenPolicy,
  onOpenAccount,
  onOpenCommunity,
  onSavedBuildCreated,
  customerAuthenticated,
  initialResumeBuild,
  preselectedSku,
  onBackHome,
  onAddBuildToBag,
  onOpenProduct,
}) => {
  const [build, setBuild] = React.useState<CustomBuild | null>(null);
  const [monthlyOrderCount, setMonthlyOrderCount] = React.useState<number>(0);
  const [swapPools, setSwapPools] = React.useState<Record<string, Product[]>>({});
  const [extraCandidates, setExtraCandidates] = React.useState<Product[]>([]);
  const [slotStates, setSlotStates] = React.useState<WorkingBuildSlotState[]>([]);
  const [extraItems, setExtraItems] = React.useState<Array<{ sku: string; qty: number }>>([]);
  const [customName, setCustomName] = React.useState('');
  const [liveQuote, setLiveQuote] = React.useState<CartQuoteResponse | null>(null);

  const [swapDrawerSlot, setSwapDrawerSlot] = React.useState<BuildSlot | null>(null);
  const [swapDrawerClosing, setSwapDrawerClosing] = React.useState(false);
  const [extrasPanelOpen, setExtrasPanelOpen] = React.useState(false);
  const [savePanelOpen, setSavePanelOpen] = React.useState(false);
  const [publishToCommunity, setPublishToCommunity] = React.useState(false);
  const [buildNotes, setBuildNotes] = React.useState('');
  const [savingBuild, setSavingBuild] = React.useState(false);
  const [openFaqIdx, setOpenFaqIdx] = React.useState<number | null>(0);
  const [expandedNoteSlots, setExpandedNoteSlots] = React.useState<Record<string, boolean>>({});
  const [swapError, setSwapError] = React.useState('');
  const [saveMessage, setSaveMessage] = React.useState('');
  const [savedWasPublic, setSavedWasPublic] = React.useState(false);
  const [preloadedNotice, setPreloadedNotice] = React.useState('');
  const [restoredDraftNotice, setRestoredDraftNotice] = React.useState('');
  const [shareUrl, setShareUrl] = React.useState('');
  const [copiedShare, setCopiedShare] = React.useState(false);
  const [copyShareFailed, setCopyShareFailed] = React.useState(false);
  const [slotDefaultsMap, setSlotDefaultsMap] = React.useState<Record<string, Product | undefined>>({});
  const [liveAnnouncement, setLiveAnnouncement] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState('');
  const [activeSectionId, setActiveSectionId] = useScrollSpy(
    [
      'configurator-overview',
      'configurator-topology',
      'configurator-slots',
      'configurator-extras',
      'configurator-faq',
    ],
    'configurator-overview',
    [slug, loading],
    148
  );
  const prevAppliedTierRef = React.useRef<number | null>(null);
  const milestonesLoggedRef = React.useRef<Set<number>>(new Set());
  const draftHydratedRef = React.useRef(false);
  const swapDrawerRef = React.useRef<HTMLDivElement | null>(null);

  // Fetch build details from server & restore draft / preselected catalog SKU
  React.useEffect(() => {
    let active = true;
    draftHydratedRef.current = false;
    prevAppliedTierRef.current = null;
    milestonesLoggedRef.current = new Set();
    setLoading(true);
    setLoadError('');
    setSaveMessage('');
    setSavedWasPublic(false);
    setSavePanelOpen(false);
    setPreloadedNotice('');
    setShareUrl('');

    apiRequest<{
      build: CustomBuild;
      slotDefaults: Record<string, Product | undefined>;
      swapPools: Record<string, Product[]>;
      extraCandidates: Product[];
      monthlyOrderCount?: number;
    }>(`/api/builds/${encodeURIComponent(slug)}`)
      .then((res) => {
        if (!active) return;
        setBuild(res.build);
        setMonthlyOrderCount(typeof res.monthlyOrderCount === 'number' ? res.monthlyOrderCount : 0);
        setSlotDefaultsMap(res.slotDefaults);
        setSwapPools(res.swapPools);
        setExtraCandidates(res.extraCandidates);

        const defaultStates: WorkingBuildSlotState[] = res.build.slots
          .slice()
          .sort((a, b) => a.displayOrder - b.displayOrder)
          .map((slot) => ({
            slotId: slot.id,
            sku: res.slotDefaults[slot.id]?.sku || slot.defaultSku,
            qty: 1,
            included: true,
          }));

        let workingName = `My ${res.build.name}`;
        let workingSlotStates: WorkingBuildSlotState[] = defaultStates;
        let workingExtraItems: Array<{ sku: string; qty: number }> = [];

        if (initialResumeBuild && initialResumeBuild.buildSlug === res.build.slug) {
          workingName = initialResumeBuild.customName;
          workingSlotStates = initialResumeBuild.items;
          workingExtraItems = initialResumeBuild.extraSkus;
        } else {
          try {
            const rawDraft = window.localStorage.getItem(`sb_draft_${res.build.slug}`);
            if (rawDraft) {
              const parsed = JSON.parse(rawDraft) as {
                customName?: string;
                slotStates?: WorkingBuildSlotState[];
                extraItems?: Array<{ sku: string; qty: number }>;
                updatedAt?: string;
              };
              const validSlotIds = new Set(res.build.slots.map((s) => s.id));
              if (
                Array.isArray(parsed.slotStates) &&
                parsed.slotStates.length > 0 &&
                parsed.slotStates.every((st) => validSlotIds.has(st.slotId) && typeof st.sku === 'string')
              ) {
                workingName = parsed.customName || `My ${res.build.name}`;
                workingSlotStates = parsed.slotStates;
                workingExtraItems = Array.isArray(parsed.extraItems) ? parsed.extraItems : [];
                const defaultMap = new Map(defaultStates.map((d) => [d.slotId, `${d.sku}:${d.qty}`]));
                const modified =
                  workingExtraItems.length > 0 ||
                  workingSlotStates.some((st) => defaultMap.get(st.slotId) !== `${st.sku}:${st.qty}`);
                if (modified) {
                  setRestoredDraftNotice(
                    `Restored your saved draft (${formatRelativeDraftAge(parsed.updatedAt)}).`
                  );
                } else {
                  setRestoredDraftNotice('');
                }
              }
            } else {
              setRestoredDraftNotice('');
            }
          } catch {
            // Ignore malformed local draft
          }
        }

        const cleanSku = preselectedSku?.trim();
        if (cleanSku) {
          const catalogLookup = new Map<string, Product>();
          Object.values(res.swapPools).forEach((list) => {
            list.forEach((item) => catalogLookup.set(item.sku.toLowerCase(), item));
          });
          res.extraCandidates.forEach((item) => catalogLookup.set(item.sku.toLowerCase(), item));
          const targetProduct = catalogLookup.get(cleanSku.toLowerCase());
          if (targetProduct) {
            const applied = applyProductToBuildDraft({
              build: res.build,
              product: targetProduct,
              currentSlotStates: workingSlotStates,
              currentExtraItems: workingExtraItems,
            });
            workingSlotStates = applied.nextSlotStates;
            workingExtraItems = applied.nextExtraItems;
            if (applied.appliedAction !== 'not_compatible') {
              const notice = applied.targetSlotLabel
                ? `Loaded ${targetProduct.name} into ${applied.targetSlotLabel}.`
                : `Loaded ${targetProduct.name} into ${res.build.name}.`;
              setPreloadedNotice(notice);
              setLiveAnnouncement(notice);
            }
          }
        }

        setCustomName(workingName);
        setSlotStates(workingSlotStates);
        setExtraItems(workingExtraItems);

        draftHydratedRef.current = true;
        trackEcommerceEvent('customize_build', {
          buildSlug: res.build.slug,
          buildName: res.build.name,
        });
      })
      .catch((err) => {
        if (active) setLoadError((err as Error).message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug, initialResumeBuild, preselectedSku]);

  // Persist working configurator draft to localStorage
  React.useEffect(() => {
    if (!build || !draftHydratedRef.current || slotStates.length === 0) return;
    try {
      window.localStorage.setItem(
        `sb_draft_${build.slug}`,
        JSON.stringify({ customName, slotStates, extraItems, updatedAt: new Date().toISOString() })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [build, customName, slotStates, extraItems]);

  // Product lookup map across pools & extras
  const productBySku = React.useMemo(() => {
    const map = new Map<string, Product>();
    Object.values(swapPools).forEach((list) => {
      list.forEach((p) => map.set(p.sku, p));
    });
    extraCandidates.forEach((p) => map.set(p.sku, p));
    return map;
  }, [swapPools, extraCandidates]);

  // Live server quote whenever configuration changes
  React.useEffect(() => {
    if (!build || slotStates.length === 0) return;
    let active = true;
    const includedSlots = slotStates
      .filter((s) => s.included)
      .map((s) => ({ slotId: s.slotId, sku: s.sku, qty: s.qty }));

    apiRequest<CartQuoteResponse>('/api/cart/quote', {
      method: 'POST',
      body: {
        currency: currency.code,
        standaloneItems: [],
        buildGroups: [
          {
            buildSlug: build.slug,
            customName: customName.trim() || build.name,
            items: includedSlots,
            extraItems,
          },
        ],
      },
    })
      .then((res) => {
        if (!active) return;
        setLiveQuote(res);
        const bResult = res.buildResults[0];
        const tierPct = bResult?.appliedTierPercent ?? 0;
        const effectiveCompletion = bResult?.tierCompletionPercent ?? bResult?.completionPercent ?? 0;
        if (prevAppliedTierRef.current !== null && tierPct > prevAppliedTierRef.current) {
          setLiveAnnouncement(`Build tier updated: ${tierPct}% bundle discount unlocked.`);
        }
        prevAppliedTierRef.current = tierPct;

        for (const threshold of [80, 100]) {
          if (effectiveCompletion >= threshold && !milestonesLoggedRef.current.has(threshold)) {
            milestonesLoggedRef.current.add(threshold);
            trackEcommerceEvent('configurator_milestone_reached', {
              buildSlug: build.slug,
              milestonePercent: threshold,
              tierCompletionPercent: effectiveCompletion,
              appliedTierPercent: tierPct,
              viewportBucket: getViewportBucket(),
            });
          }
        }
      })
      .catch(() => {
        // Ignore transient quote failure
      });

    return () => {
      active = false;
    };
  }, [build, slotStates, extraItems, customName, currency.code]);

  const closeSwapDrawer = React.useCallback(() => {
    setSwapDrawerClosing(true);
    window.setTimeout(() => {
      setSwapDrawerSlot(null);
      setSwapDrawerClosing(false);
    }, 210);
  }, []);

  useFocusTrap({
    isOpen: Boolean(swapDrawerSlot),
    containerRef: swapDrawerRef,
    onClose: closeSwapDrawer,
  });

  const handleConfirmSwap = async (slot: BuildSlot, targetProduct: Product) => {
    if (!build) return;
    setSwapError('');
    try {
      await apiRequest<{ valid: true; product: Product }>(
        `/api/builds/${encodeURIComponent(build.slug)}/validate-swap`,
        {
          method: 'POST',
          body: { slotId: slot.id, targetSku: targetProduct.sku },
        }
      );
      setSlotStates((prev) =>
        prev.map((item) =>
          item.slotId === slot.id
            ? { ...item, sku: targetProduct.sku, included: true }
            : item
        )
      );
      setLiveAnnouncement(`Swapped ${slot.roleLabel} to ${targetProduct.name}.`);
      trackEcommerceEvent('customize_build', {
        buildSlug: build.slug,
        slotId: slot.id,
        sku: targetProduct.sku,
      });
      closeSwapDrawer();
    } catch (err) {
      setSwapError((err as Error).message);
    }
  };

  const handleResetDefaults = () => {
    if (!build) return;
    try {
      window.localStorage.removeItem(`sb_draft_${build.slug}`);
    } catch {
      // ignore
    }
    setCustomName(`My ${build.name}`);
    setSlotStates(
      build.slots
        .slice()
        .sort((a, b) => a.displayOrder - b.displayOrder)
        .map((slot) => ({
          slotId: slot.id,
          sku: slotDefaultsMap[slot.id]?.sku || slot.defaultSku,
          qty: 1,
          included: true,
        }))
    );
    setExtraItems([]);
    setSaveMessage('');
    setShareUrl('');
    setLiveAnnouncement(`${build.name} configurator reset to default stack.`);
  };

  const handleSlotQtyChange = (slot: BuildSlot, delta: number) => {
    setSlotStates((prev) =>
      prev.map((item) => {
        if (item.slotId !== slot.id) return item;
        const max = slot.allowMultiUnit ? slot.maxQty : 1;
        const nextQty = Math.max(1, Math.min(max, item.qty + delta));
        return { ...item, qty: nextQty, included: true };
      })
    );
  };

  const handleToggleSlotIncluded = (slot: BuildSlot) => {
    setSlotStates((prev) =>
      prev.map((item) =>
        item.slotId === slot.id ? { ...item, included: !item.included } : item
      )
    );
  };

  const handleAddExtraProduct = (sku: string) => {
    setExtraItems((prev) => {
      const existing = prev.find((x) => x.sku === sku);
      if (existing) {
        return prev.map((x) => (x.sku === sku ? { ...x, qty: Math.min(6, x.qty + 1) } : x));
      }
      return [...prev, { sku, qty: 1 }];
    });
  };

  const handleUpdateExtraQty = (sku: string, delta: number) => {
    setExtraItems((prev) =>
      prev
        .map((x) => (x.sku === sku ? { ...x, qty: x.qty + delta } : x))
        .filter((x) => x.qty > 0)
    );
  };

  const handleSaveBuild = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!build || savingBuild) return;
    setSavingBuild(true);
    setSaveMessage('');
    try {
      const res = await apiRequest<{ savedBuild: SavedBuild }>('/api/builds/save', {
        method: 'POST',
        body: {
          buildSlug: build.slug,
          customName: customName.trim() || build.name,
          items: slotStates,
          extraSkus: extraItems,
          isPublic: publishToCommunity,
          notes: buildNotes.trim() || undefined,
        },
      });
      const url = `${window.location.origin}/builds/${build.slug}?saved=${res.savedBuild.shareToken}`;
      setShareUrl(url);
      setSavedWasPublic(Boolean(res.savedBuild.isPublic));
      setSavePanelOpen(false);
      onSavedBuildCreated?.(res.savedBuild);
      setSaveMessage(
        res.savedBuild.isPublic
          ? `Published "${res.savedBuild.customName}" to the Community Gallery.`
          : customerAuthenticated
            ? `Saved "${res.savedBuild.customName}" to your account.`
            : `Snapshot saved! Copy your share link below or sign in to keep it in your portal.`
      );
    } catch (err) {
      setSaveMessage((err as Error).message);
    } finally {
      setSavingBuild(false);
    }
  };

  const handleCopyShare = async () => {
    if (!shareUrl) return;
    const ok = await copyToClipboard(shareUrl);
    if (ok) {
      setCopyShareFailed(false);
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 2000);
    } else {
      setCopiedShare(false);
      setCopyShareFailed(true);
    }
  };

  const handleAddBuildToBagClick = () => {
    if (!build) return;
    const outOfStockSlots = slotStates
      .filter((s) => s.included)
      .map((s) => {
        const p = productBySku.get(s.sku);
        const avail = p ? (p.availableQty ?? p.stockQty) : 0;
        return p && avail < s.qty ? `${p.name} (${avail} left)` : null;
      })
      .filter((x): x is string => Boolean(x));
    if (outOfStockSlots.length > 0) {
      setSwapError(`Insufficient stock for: ${outOfStockSlots.join(', ')}. Swap or uncheck the unavailable component.`);
      return;
    }
    const ruleCheck = evaluateConfiguratorRules(build, slotStates, productBySku);
    if (!ruleCheck.valid) {
      setSwapError(ruleCheck.violations.map((v) => v.message).join(' '));
      return;
    }
    setSwapError('');
    onAddBuildToBag({
      buildSlug: build.slug,
      customName: customName.trim() || build.name,
      items: slotStates
        .filter((s) => s.included)
        .map((s) => ({ slotId: s.slotId, sku: s.sku, qty: s.qty })),
      extraItems,
    });
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-[var(--text-secondary)]">
        Loading {slug} build configurator...
      </div>
    );
  }

  if (loadError || !build) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--brand-primary-ink)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Storefront
        </button>
        <p className="mt-4 text-sm text-[var(--status-danger-ink)]">{loadError || 'Build not found.'}</p>
      </div>
    );
  }

  const buildQuote = liveQuote?.buildResults[0];
  const heroImg = HERO_BUILD_IMAGES[build.heroImageKey];
  const persona = getPersonaProfile(build.slug, build.name);
  const surface = getPersonaSurfaceStyle(build.slug, build.name);
  const activeTiers = build.discountTiers
    .filter((t) => t.isActive)
    .sort((a, b) => a.minCompletionPercent - b.minCompletionPercent);

  const totalUnitsInBuild =
    slotStates.filter((s) => s.included).reduce((sum, s) => sum + s.qty, 0) +
    extraItems.reduce((sum, x) => sum + x.qty, 0);

  const sectionNavItems = [
    { id: 'configurator-overview', label: 'Overview' },
    { id: 'configurator-topology', label: 'Topology' },
    { id: 'configurator-slots', label: 'Hardware Slots', badge: build.slots.length },
    { id: 'configurator-extras', label: 'Extra Gear' },
    { id: 'configurator-faq', label: 'Guide & FAQs' },
  ].map((sec) => ({
    id: sec.id,
    label: sec.label,
    badge: sec.badge,
    onSelect: () => {
      setActiveSectionId(sec.id);
      scrollElementBelowStickyNav(document.getElementById(sec.id));
    },
  }));

  return (
    <div className="w-full">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      <div className="mx-auto max-w-7xl px-4 pb-4 pt-6 sm:px-6 lg:px-8">
        {/* Top Breadcrumb & Ownership Name Input */}
        <Breadcrumbs
        className="mb-3"
        items={[
          { label: 'Home', href: '/', onClick: onBackHome },
          { label: storeConfig.terminology.bundlePlural, href: '/', onClick: onBackHome },
          { label: build.name },
        ]}
      />

      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-5 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex items-center gap-1 border px-2 py-0.5 text-[11px] font-semibold"
              style={{
                backgroundColor: surface.tintBg,
                borderColor: surface.borderTint,
                color: surface.inkColor,
                borderRadius: 'var(--radius-button)',
              }}
            >
              {renderConfiguratorPersonaIcon(persona.iconKey, 'h-3 w-3 shrink-0')}
              <span>{persona.popularityCue}</span>
            </span>
          </div>
          <h1 className="font-display mt-1.5 text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
            {build.name} Configurator
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            {build.personaTag}
            {monthlyOrderCount > 0 ? ` · ${monthlyOrderCount} ordered this month` : ''}
            {' '}· Strict Same-Category Swap Protection · Multi-Unit Stacking
          </p>
          {restoredDraftNotice && (
            <div
              className="mt-2 inline-flex flex-wrap items-center gap-2 border border-[var(--brand-primary)]/35 bg-[var(--bg-surface-muted)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)]"
              style={{ borderRadius: 'var(--radius-button)' }}
              role="status"
            >
              <Bookmark className="h-3 w-3 text-[var(--brand-primary-ink)]" />
              <span>{restoredDraftNotice}</span>
              <button
                type="button"
                onClick={() => {
                  setRestoredDraftNotice('');
                  handleResetDefaults();
                }}
                className="font-semibold text-[var(--brand-primary-ink)] underline underline-offset-2"
              >
                Reset to Default
              </button>
              <button
                type="button"
                aria-label="Dismiss draft notice"
                onClick={() => setRestoredDraftNotice('')}
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>

        {/* Custom Build Naming + Reset + Save */}
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={customName}
            onChange={(e) => setCustomName(e.target.value)}
            aria-label="Name your custom build"
            placeholder={`My ${build.name}`}
            className="h-10 w-48 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm font-medium text-[var(--text-primary)] sm:w-52"
            style={{ borderRadius: 'var(--radius-button)' }}
          />
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]"
            style={{ borderRadius: 'var(--radius-button)' }}
            title="Restore recommended stack defaults"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
          <button
            type="button"
            onClick={() => setSavePanelOpen((prev) => !prev)}
            aria-expanded={savePanelOpen}
            className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap border px-3.5 text-xs font-semibold transition-colors"
            style={{
              borderRadius: 'var(--radius-button)',
              borderColor: shareUrl ? surface.accentColor : 'var(--brand-primary)',
              backgroundColor: shareUrl ? surface.tintBg : 'var(--bg-surface)',
              color: 'var(--text-primary)',
            }}
          >
            {shareUrl ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--status-success-ink)]" />
            ) : (
              <Bookmark className="h-3.5 w-3.5" style={{ color: surface.inkColor }} />
            )}
            <span>{shareUrl ? 'Saved' : 'Save Build'}</span>
          </button>
        </div>
      </div>

      {savePanelOpen && (
        <form
          onSubmit={handleSaveBuild}
          className="sb-panel-reveal mt-4 flex flex-col justify-between gap-3 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:flex-row sm:items-end"
          style={{ borderRadius: 'var(--radius-card)' }}
        >
          <div className="flex-1 space-y-2.5">
            <div>
              <label htmlFor="save-build-notes" className="block text-xs font-semibold text-[var(--text-primary)]">
                Setup Notes (Optional)
              </label>
              <input
                id="save-build-notes"
                type="text"
                maxLength={220}
                value={buildNotes}
                onChange={(e) => setBuildNotes(e.target.value)}
                placeholder="e.g. Dual 27-inch workflow for Docker, Figma & light video edits"
                className="mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs text-[var(--text-primary)]"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={publishToCommunity}
                onChange={(e) => setPublishToCommunity(e.target.checked)}
                className="h-4 w-4 accent-[var(--brand-primary)]"
              />
              <span>Publish to public Community Builds Gallery (displays first name &amp; stack specs)</span>
            </label>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setSavePanelOpen(false)}
              className="inline-flex h-9 items-center border border-[var(--border-hairline)] px-3 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              style={{ borderRadius: 'var(--radius-button)' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingBuild}
              className="inline-flex h-9 items-center gap-1.5 px-4 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--on-primary)',
                borderRadius: 'var(--radius-button)',
              }}
            >
              <Bookmark className="h-3.5 w-3.5" />
              <span>{savingBuild ? 'Saving...' : publishToCommunity ? 'Save & Publish' : 'Save Snapshot'}</span>
            </button>
          </div>
        </form>
      )}

      {preloadedNotice && (
        <div
          className="mt-4 flex items-center justify-between gap-3 border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-[var(--text-primary)]"
          style={{ borderRadius: 'var(--radius-card)' }}
          role="status"
        >
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--status-success-ink)]" />
            <span>{preloadedNotice}</span>
          </span>
          <button
            type="button"
            onClick={() => setPreloadedNotice('')}
            aria-label="Dismiss loaded item banner"
            className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {saveMessage && (
        <div
          className="mt-4 flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-xs text-[var(--text-primary)]"
          style={{
            borderRadius: 'var(--radius-card)',
            backgroundColor: surface.tintBg,
            borderColor: surface.borderTint,
          }}
          role="status"
        >
          <span className="font-medium">{saveMessage}</span>
          <div className="flex flex-wrap items-center gap-2">
            {shareUrl && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyShare}
                  className="inline-flex h-10 items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 font-semibold text-[var(--text-primary)]"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  {copiedShare ? <Check className="h-3.5 w-3.5 text-[var(--status-success-ink)]" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedShare ? 'Copied Link' : 'Copy Share Link'}
                </button>
                {copyShareFailed && (
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    aria-label="Share link fallback — copy manually"
                    onFocus={(e) => e.currentTarget.select()}
                    className="font-mono-num h-10 w-56 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-[11px] text-[var(--text-primary)]"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                )}
              </div>
            )}
            {savedWasPublic && onOpenCommunity && (
              <button
                type="button"
                onClick={() => onOpenCommunity(build.slug)}
                className="inline-flex h-8 items-center gap-1 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 font-semibold text-[var(--brand-primary-ink)] hover:border-[var(--brand-primary)]"
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                View in Community
              </button>
            )}
            {onOpenAccount && (
              <button
                type="button"
                onClick={onOpenAccount}
                className="inline-flex h-8 items-center gap-1 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 font-semibold text-[var(--brand-primary-ink)] hover:border-[var(--brand-primary)]"
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                {customerAuthenticated ? 'View in My Builds' : 'Sign In to Sync'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Static Quick Persona Switcher Strip (Scrolls naturally above sticky section nav) */}
      {allBuilds.length > 1 && onSelectBuildSlug && (
        <div
          className="no-scrollbar mt-4 flex items-center gap-2 overflow-x-auto pb-1"
          aria-label="Switch persona setup"
        >
          {allBuilds.map((b) => {
            const isCurrent = b.slug === build.slug;
            const bPersona = getPersonaProfile(b.slug, b.name);
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => onSelectBuildSlug(b.slug)}
                className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap border px-3 text-xs font-semibold transition-colors ${
                  isCurrent
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/60 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
                style={{
                  borderRadius: 'var(--radius-button)',
                  borderColor: isCurrent ? bPersona.accentColor : undefined,
                }}
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: bPersona.accentColor }}
                  aria-hidden="true"
                />
                <span>{b.name}</span>
              </button>
            );
          })}
        </div>
      )}
      </div>

      {/* Predictable Sticky Section-Jump Sub-Nav */}
      <StickySubnav
        ariaLabel="Build configurator sections"
        sectionLabel="Sections"
        listRole="group"
        items={sectionNavItems}
        activeId={activeSectionId}
        trailingSlot={
          buildQuote ? (
            <span className="font-mono-num hidden shrink-0 whitespace-nowrap text-[11px] font-semibold text-[var(--status-success-ink)] sm:inline">
              {buildQuote.tierCompletionPercent ?? buildQuote.completionPercent}% · {buildQuote.appliedTierPercent}% Off
            </span>
          ) : undefined
        }
      />

      <div className="mx-auto max-w-7xl px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-12">
      {/* Early Mobile Tiered Bundle Progress Meter (Above Component Scroll on Mobile) */}
      <section
        className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 lg:hidden"
        style={{ borderRadius: 'var(--radius-card)' }}
        aria-label="Mobile build progress"
      >
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--brand-primary-ink)]">
            <Layers className="h-3.5 w-3.5" />
            Tiered Bundle Meter
          </span>
          <span className="font-mono-num font-bold text-[var(--text-primary)]">
            {buildQuote?.tierCompletionPercent ?? buildQuote?.completionPercent ?? 100}% Complete ·{' '}
            <span className="text-[var(--status-success-ink)]">{buildQuote?.appliedTierPercent ?? 0}% Off</span>
          </span>
        </div>
        <div
          className="mt-2 h-2 w-full overflow-hidden bg-[var(--bg-surface-muted)]"
          style={{ borderRadius: 'var(--radius-button)' }}
        >
          <div
            className="h-full w-full origin-left transition-transform duration-300 ease-out"
            style={{
              transform: `scaleX(${Math.max(0, Math.min(100, buildQuote?.tierCompletionPercent ?? buildQuote?.completionPercent ?? 100)) / 100})`,
              backgroundColor: 'var(--brand-primary)',
            }}
          />
        </div>
        <p className="mt-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
          {buildQuote?.nextTierPercent
            ? `Add ${buildQuote.nextTierRemainingItems || 1} more item to unlock ${buildQuote.nextTierPercent}% bundle savings.`
            : `Maximum ${buildQuote?.appliedTierPercent ?? 0}% full-stack savings unlocked.`}
        </p>
      </section>

      {/* Main Layout: Left 8 cols Narrative + Topology + Slots, Right 4 cols Sticky Tier Summary */}
      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {/* Phase 1.2 + 3.3 Configurator Narrative Layer: Designed For + Outcomes + Buyer Proof */}
          <section
            id="configurator-overview"
            className="sb-command-panel scroll-mt-44 border border-[var(--border-hairline)] border-t-2 bg-[var(--bg-surface)] p-5"
            style={{
              borderRadius: 'var(--radius-card)',
              borderTopColor: surface.accentColor,
            }}
            aria-label={`Designed for ${build.name}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p
                className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em]"
                style={{ color: surface.inkColor }}
              >
                {renderConfiguratorPersonaIcon(persona.iconKey, 'h-3.5 w-3.5 shrink-0')}
                <span>Designed for {build.name}</span>
              </p>
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                {build.slots.length} Curated Hardware Slots
              </span>
            </div>

            <p className="mt-1.5 text-sm font-medium leading-relaxed text-[var(--text-primary)]">
              {persona.whoItIsFor}
            </p>

            <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {persona.outcomeBullets.slice(0, 3).map((outcome) => (
                <li
                  key={outcome}
                  className="flex items-start gap-2 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/55 px-3 py-2 text-xs text-[var(--text-primary)]"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  <CheckCircle2
                    className="mt-0.5 h-3.5 w-3.5 shrink-0"
                    style={{ color: surface.inkColor }}
                  />
                  <span>{outcome}</span>
                </li>
              ))}
            </ul>

            <p className="mt-3 border-t border-[var(--border-hairline)] pt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
              <strong className="font-semibold text-[var(--text-primary)]">Why these parts were curated:</strong>{' '}
              {persona.curatedRationale}
            </p>

            <div
              className="mt-3 flex flex-col gap-1.5 border px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
              style={{
                borderRadius: 'var(--radius-button)',
                backgroundColor: surface.tintBg,
                borderColor: surface.borderTint,
              }}
            >
              <p className="flex items-start gap-2 italic text-[var(--text-primary)]">
                <Quote
                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                  style={{ color: surface.inkColor }}
                />
                <span>“{persona.communityProof.quote}”</span>
              </p>
              <span className="shrink-0 pl-5 text-[11px] font-semibold not-italic text-[var(--text-secondary)] sm:pl-3">
                — {persona.communityProof.authorInitials} · {persona.communityProof.authorRole}
              </span>
            </div>
          </section>

          {/* Compact 5-Zone Setup Topology Visualizer (Zero Clutter When Stacking Multiples) */}
          <section
            id="configurator-topology"
            className="scroll-mt-44 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
            style={{ borderRadius: 'var(--radius-card)' }}
            aria-label="Dynamic Setup Topology"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[var(--brand-primary-ink)]">
                  Live Setup Topology
                </p>
                <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                  {totalUnitsInBuild} Total Hardware Units Grouped Across 5 Desk Zones
                </h2>
              </div>
              {heroImg && (
                <img
                  src={heroImg}
                  alt={build.name}
                  width={96}
                  height={48}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="hidden h-12 w-24 border border-[var(--border-hairline)] object-cover sm:block"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              )}
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-5">
              {ZONE_ORDER.map((zone) => {
                const slotsInZone = build.slots.filter((s) => s.topologyZone === zone);
                const activeInZone = slotsInZone
                  .map((s) => ({
                    slot: s,
                    state: slotStates.find((st) => st.slotId === s.id),
                  }))
                  .filter((entry) => entry.state?.included);

                const extrasInZone = extraItems
                  .map((ex) => ({ extra: ex, prod: productBySku.get(ex.sku) }))
                  .filter((entry): entry is { extra: { sku: string; qty: number }; prod: Product } =>
                    Boolean(entry.prod && inferZoneFromProduct(entry.prod) === zone)
                  );

                const zoneUnits =
                  activeInZone.reduce((acc, e) => acc + (e.state?.qty || 0), 0) +
                  extrasInZone.reduce((acc, e) => acc + e.extra.qty, 0);

                return (
                  <div
                    key={zone}
                    className={`border p-3 transition-colors ${
                      zoneUnits > 0
                        ? 'border-[var(--brand-primary)]/45 bg-[var(--bg-surface)]'
                        : 'border-dashed border-[var(--border-hairline)] bg-transparent opacity-65'
                    }`}
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                        {ZONE_LABELS[zone]}
                      </span>
                      {zoneUnits > 0 && (
                        <span
                          key={`${zone}-${zoneUnits}`}
                          className="font-mono-num sb-qty-pop text-xs font-bold text-[var(--brand-primary-ink)]"
                        >
                          ×{zoneUnits}
                        </span>
                      )}
                    </div>

                    <div className="mt-2 space-y-1">
                      {activeInZone.length === 0 && extrasInZone.length === 0 ? (
                        <p className="text-xs text-[var(--text-secondary)]">Optional</p>
                      ) : (
                        <>
                          {activeInZone.map(({ slot, state }) => {
                            const prod = state ? productBySku.get(state.sku) : undefined;
                            return (
                              <div key={slot.id} className="flex items-center justify-between gap-1 text-xs">
                                <span className="truncate font-medium text-[var(--text-primary)]">
                                  {prod?.brand || slot.roleLabel}
                                </span>
                                {(state?.qty || 1) > 1 && (
                                  <span className="font-mono-num shrink-0 font-bold text-[var(--brand-primary-ink)]">
                                    ×{state?.qty}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                          {extrasInZone.map(({ extra, prod }) => (
                            <div key={extra.sku} className="flex items-center justify-between gap-1 text-xs">
                              <span className="truncate font-medium text-[var(--brand-primary-ink)]">
                                +{prod.brand}
                              </span>
                              <span className="font-mono-num shrink-0 font-bold text-[var(--brand-primary-ink)]">
                                ×{extra.qty}
                              </span>
                            </div>
                          ))}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Category-Grouped Slots List */}
          <section id="configurator-slots" className="scroll-mt-44 space-y-3" aria-label="Build Slots">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                Customize Build Components
              </h2>
              <span className="text-xs text-[var(--text-secondary)]">
                Swaps lock automatically to the same hardware category
              </span>
            </div>

            {build.slots
              .slice()
              .sort((a, b) => a.displayOrder - b.displayOrder)
              .map((slot) => {
                const state = slotStates.find((s) => s.slotId === slot.id);
                const product = state ? productBySku.get(state.sku) : undefined;
                const pool = swapPools[slot.id] || [];
                const prices = product ? getDisplayProductPrices(product, currency) : null;
                const included = state?.included ?? true;
                const qty = state?.qty ?? 1;

                return (
                  <article
                    key={slot.id}
                    className={`border p-4 transition-colors ${
                      included
                        ? 'border-[var(--border-hairline)] bg-[var(--bg-surface)]'
                        : 'border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] opacity-75'
                    }`}
                    style={{ borderRadius: 'var(--radius-card)' }}
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 items-start gap-3.5">
                        <input
                          type="checkbox"
                          checked={included}
                          onChange={() => handleToggleSlotIncluded(slot)}
                          aria-label={`Include ${slot.roleLabel} in build`}
                          className="mt-1 h-4 w-4 shrink-0 accent-[var(--brand-primary)]"
                        />

                        {product && (
                          <HardwareVisual
                            swapGroup={product.swapGroup}
                            category={product.category}
                            subcategory={product.subcategory}
                            name={product.name}
                            imageUrl={product.imageUrl}
                            compact
                            className="hidden aspect-[4/3] w-20 shrink-0 sm:block"
                          />
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                            <span className="font-semibold text-[var(--brand-primary-ink)]">
                              {slot.roleLabel}
                            </span>
                            <span>· Category Lock: {slot.allowedSwapGroups.join(', ')}</span>
                          </div>

                          {product ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onOpenProduct(product.slug)}
                                className="mt-0.5 block text-left"
                              >
                                <h3 className="font-display text-sm font-bold text-[var(--text-primary)] hover:text-[var(--brand-primary-ink)]">
                                  {product.name}
                                  {qty > 1 && (
                                    <span
                                      key={`${slot.id}-${qty}`}
                                      className="font-mono-num sb-qty-pop ml-2 text-xs font-bold text-[var(--brand-primary-ink)]"
                                    >
                                      (×{qty} Stacked)
                                    </span>
                                  )}
                                </h3>
                              </button>
                              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                                {product.keySpecs.slice(0, 3).join(' · ')}
                              </p>
                              {(() => {
                                const avail = product.availableQty ?? product.stockQty;
                                const lowThreshold = product.lowStockThreshold ?? 5;
                                if (avail <= 0) {
                                  return (
                                    <p className="mt-1 text-xs font-semibold text-[var(--status-danger-ink)]">
                                      Out of Stock — swap component or uncheck slot before checkout
                                    </p>
                                  );
                                }
                                if (avail < qty) {
                                  return (
                                    <p className="mt-1 text-xs font-semibold text-[var(--status-danger-ink)]">
                                      Only {avail} available (need {qty})
                                    </p>
                                  );
                                }
                                if (avail <= lowThreshold) {
                                  return (
                                    <p className="mt-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                                      Low Stock · {avail} available
                                    </p>
                                  );
                                }
                                return (
                                  <p className="mt-1 text-[11px] font-medium text-[var(--status-success-ink)]">
                                    In Stock · {avail} available
                                  </p>
                                );
                              })()}
                              {prices?.onSale && (
                                <p className="mt-1 text-xs font-semibold text-[var(--status-sale-ink)]">
                                  Storefront Sale Active · {product.saleBadgeText}
                                </p>
                              )}
                              {(() => {
                                const rec = getSlotRecommendation(build.slug, slot.swapGroup, slot.roleLabel);
                                const eduNote = getSlotEducationNote(build.slug, slot.swapGroup, slot.roleLabel);
                                const isNoteOpen = Boolean(expandedNoteSlots[slot.id]);
                                return (
                                  <>
                                    {rec && (
                                      <p className="mt-1.5 flex items-start gap-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
                                        <Sparkles className="mt-0.5 h-3 w-3 shrink-0" style={{ color: surface.inkColor }} />
                                        <span>{rec}</span>
                                      </p>
                                    )}
                                    {eduNote && (
                                      <div className="mt-2">
                                        <button
                                          type="button"
                                          aria-expanded={isNoteOpen}
                                          onClick={() =>
                                            setExpandedNoteSlots((prev) => ({
                                              ...prev,
                                              [slot.id]: !prev[slot.id],
                                            }))
                                          }
                                          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--brand-primary-ink)] transition-colors hover:underline"
                                        >
                                          <Info className="h-3 w-3 shrink-0" />
                                          <span>Why this matters: {eduNote.title}</span>
                                          <ChevronDown
                                            className={`h-3 w-3 shrink-0 transition-transform duration-150 ${
                                              isNoteOpen ? 'rotate-180' : ''
                                            }`}
                                          />
                                        </button>
                                        {isNoteOpen && (
                                          <p
                                            className="sb-panel-reveal mt-1.5 border px-3 py-2 text-[11px] leading-relaxed text-[var(--text-primary)]"
                                            style={{
                                              borderRadius: 'var(--radius-button)',
                                              backgroundColor: surface.tintBg,
                                              borderColor: surface.borderTint,
                                            }}
                                          >
                                            {eduNote.summary}
                                          </p>
                                        )}
                                      </div>
                                    )}
                                  </>
                                );
                              })()}
                            </>
                          ) : (
                            <p className="mt-1 text-sm text-[var(--text-secondary)]">Select component</p>
                          )}
                        </div>
                      </div>

                      {/* Right Controls: Unit Pricing + Multi-Unit Stepper + Strict Swap Button */}
                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-3 sm:justify-end sm:border-t-0 sm:pt-0">
                        {prices && (
                          <div className="text-left sm:text-right">
                            <p className="font-mono-num text-sm font-bold text-[var(--text-primary)]">
                              {formatMoney(prices.effective * qty, currency)}
                            </p>
                            {prices.onSale && (
                              <p className="font-mono-num text-xs text-[var(--text-secondary)] line-through">
                                {formatMoney(prices.base * qty, currency)}
                              </p>
                            )}
                          </div>
                        )}

                        {slot.allowMultiUnit && included && (
                          <div className="flex items-center gap-1 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-0.5" style={{ borderRadius: 'var(--radius-button)' }}>
                            <button
                              type="button"
                              onClick={() => handleSlotQtyChange(slot, -1)}
                              disabled={qty <= 1}
                              className="inline-flex h-10 w-10 items-center justify-center disabled:opacity-40"
                              aria-label={`Decrease quantity for ${slot.roleLabel}`}
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="font-mono-num w-6 text-center text-xs font-bold">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleSlotQtyChange(slot, 1)}
                              disabled={qty >= slot.maxQty}
                              className="inline-flex h-10 w-10 items-center justify-center disabled:opacity-40"
                              aria-label={`Increase quantity for ${slot.roleLabel}`}
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setSwapError('');
                            setSwapDrawerClosing(false);
                            setSwapDrawerSlot(slot);
                          }}
                          className="inline-flex h-11 items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)]"
                          style={{ borderRadius: 'var(--radius-button)' }}
                        >
                          <ArrowLeftRight className="h-3.5 w-3.5 text-[var(--brand-primary-ink)]" />
                          Swap ({pool.length})
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}

            {/* Clean Collapsible Extra Additions Panel (Zero Clutter) */}
            <div
              id="configurator-extras"
              className="scroll-mt-44 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
              style={{ borderRadius: 'var(--radius-card)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
                    Additional Multi-Monitor &amp; Compatible Gear ({extraItems.length} extra models added)
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Add a secondary monitor model, drawing tablet, or dock cleanly inside this bundle.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setExtrasPanelOpen((prev) => !prev)}
                  className="inline-flex h-9 items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  <Plus className="h-3.5 w-3.5 text-[var(--brand-primary-ink)]" />
                  {extrasPanelOpen ? 'Hide Compatible Gear' : 'Add Extra Compatible Item'}
                </button>
              </div>

              {/* Active Extra Items */}
              {extraItems.length > 0 && (
                <ul className="mt-3 space-y-2 border-t border-[var(--border-hairline)] pt-3">
                  {extraItems.map((extra) => {
                    const p = productBySku.get(extra.sku);
                    if (!p) return null;
                    const pr = getDisplayProductPrices(p, currency);
                    return (
                      <li
                        key={extra.sku}
                        className="flex flex-wrap items-center justify-between gap-2 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 py-2 text-xs"
                        style={{ borderRadius: 'var(--radius-button)' }}
                      >
                        <div>
                          <span className="font-semibold text-[var(--text-primary)]">{p.name}</span>
                          <span className="ml-2 text-[var(--text-secondary)]">({p.subcategory})</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num font-bold text-[var(--text-primary)]">
                            {formatMoney(pr.effective * extra.qty, currency)}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleUpdateExtraQty(extra.sku, -1)}
                            className="inline-flex h-7 w-7 items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
                            style={{ borderRadius: 'var(--radius-button)' }}
                            aria-label={`Remove one ${p.name}`}
                          >
                            {extra.qty <= 1 ? <Trash2 className="h-3 w-3" /> : <Minus className="h-3 w-3" />}
                          </button>
                          <span className="font-mono-num w-5 text-center font-bold">×{extra.qty}</span>
                          <button
                            type="button"
                            onClick={() => handleUpdateExtraQty(extra.sku, 1)}
                            className="inline-flex h-7 w-7 items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
                            style={{ borderRadius: 'var(--radius-button)' }}
                            aria-label={`Add one ${p.name}`}
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {/* Compatible Candidates Drawer */}
              {extrasPanelOpen && (
                <div className="sb-panel-reveal mt-4 grid grid-cols-1 gap-2.5 border-t border-[var(--border-hairline)] pt-4 sm:grid-cols-2">
                  {extraCandidates.map((cand) => {
                    const pr = getDisplayProductPrices(cand, currency);
                    return (
                      <div
                        key={cand.sku}
                        className="flex items-center justify-between gap-3 border border-[var(--border-hairline)] p-3 text-xs"
                        style={{ borderRadius: 'var(--radius-button)' }}
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[var(--text-primary)]">{cand.name}</p>
                          <p className="text-[var(--text-secondary)]">
                            {cand.subcategory} ·{' '}
                            <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                              {formatMoney(pr.effective, currency)}
                            </span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleAddExtraProduct(cand.sku)}
                          className="inline-flex h-8 shrink-0 items-center gap-1 px-2.5 font-semibold"
                          style={{
                            backgroundColor: 'var(--brand-primary)',
                            color: 'var(--on-primary)',
                            borderRadius: 'var(--radius-button)',
                          }}
                        >
                          <Plus className="h-3 w-3" />
                          Add
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* GEO Summary & Interactive AEO FAQs */}
          <section
            id="configurator-faq"
            className="scroll-mt-44 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
            style={{ borderRadius: 'var(--radius-card)' }}
          >
            <p className="text-xs font-semibold text-[var(--brand-primary-ink)]">
              System Architecture &amp; Buyer Guidance
            </p>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              {build.geoSummary}
            </p>

            {build.aeoFaqs.length > 0 && (
              <div className="mt-5 divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)] pt-2">
                {build.aeoFaqs.map((faq, idx) => {
                  const open = openFaqIdx === idx;
                  return (
                    <div key={faq.question} className="py-3">
                      <button
                        type="button"
                        onClick={() => setOpenFaqIdx(open ? null : idx)}
                        className="flex w-full items-center justify-between gap-3 text-left text-sm font-semibold text-[var(--text-primary)]"
                        aria-expanded={open}
                      >
                        <span>{faq.question}</span>
                        {open ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
                      </button>
                      {open && (
                        <p className="sb-panel-reveal mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                          {faq.answer}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right 4 Columns: Sticky Tiered Discount Progress & Bundle Total */}
        <aside className="lg:col-span-4">
          <div
            className="sticky border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-sm lg:overflow-y-auto"
            style={{
              borderRadius: 'var(--radius-card)',
              top: 'calc(var(--header-height, 64px) + var(--subnav-height, 44px) + 1rem)',
              maxHeight: 'calc(100vh - var(--header-height, 64px) - var(--subnav-height, 44px) - 2rem)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-primary-ink)]">
                <Layers className="h-4 w-4" />
                Tiered Bundle Meter
              </span>
              <div className="flex items-center gap-2">
                {currencies.length > 0 && onSelectCurrency && (
                  <select
                    value={currency.code}
                    onChange={(e) => onSelectCurrency(e.target.value as CurrencyCode)}
                    aria-label="Build configurator currency"
                    className="font-mono-num h-7 cursor-pointer border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2 text-[11px] font-semibold text-[var(--text-primary)] outline-none focus:border-[var(--brand-primary)]"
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
                <span className="font-mono-num text-xs font-bold text-[var(--text-primary)]">
                  {buildQuote?.tierCompletionPercent ?? buildQuote?.completionPercent ?? 100}% Complete
                </span>
              </div>
            </div>

            {/* Segmented Tier Progress Bar (GPU scaleX transition) */}
            <div className="mt-3 h-2.5 w-full overflow-hidden bg-[var(--bg-surface-muted)]" style={{ borderRadius: 'var(--radius-button)' }}>
              <div
                className="h-full w-full origin-left transition-transform duration-300 ease-out"
                style={{
                  transform: `scaleX(${Math.max(0, Math.min(100, buildQuote?.tierCompletionPercent ?? buildQuote?.completionPercent ?? 100)) / 100})`,
                  backgroundColor: 'var(--brand-primary)',
                }}
              />
            </div>

            {/* Active & Upcoming Tier Steps */}
            <div className="mt-4 grid grid-cols-2 gap-2">
              {activeTiers.map((tier) => {
                const effectivePct = buildQuote?.tierCompletionPercent ?? buildQuote?.completionPercent ?? 0;
                const unlocked = effectivePct >= tier.minCompletionPercent;
                return (
                  <div
                    key={tier.id}
                    className={`border p-2.5 text-xs transition-colors duration-200 ${
                      unlocked
                        ? 'border-emerald-500/50 bg-emerald-500/10 text-[var(--text-primary)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]'
                    }`}
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span>{tier.minCompletionPercent}%+ Slots</span>
                      <span className="font-mono-num text-[var(--status-success-ink)]">{tier.discountPercent}% Off</span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px]">{tier.label}</p>
                  </div>
                );
              })}
            </div>

            {buildQuote?.nextTierPercent ? (
              <p className="mt-3 text-xs font-semibold text-[var(--brand-primary-ink)]">
                Add {buildQuote.nextTierRemainingItems || 1} more slot item to unlock{' '}
                {buildQuote.nextTierPercent}% Build Tier Discount!
              </p>
            ) : (
              <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-[var(--status-success-ink)]">
                <CheckCircle2 className="h-4 w-4" />
                Maximum {buildQuote?.appliedTierPercent ?? 0}% Build Tier Discount Unlocked
              </p>
            )}

            {/* Clear Separation of Storefront Sales vs. Build Tier Discounts */}
            {buildQuote && (
              <dl className="mt-5 space-y-2 border-t border-[var(--border-hairline)] pt-4 text-xs">
                <div className="flex justify-between">
                  <dt className="text-[var(--text-secondary)]">
                    Components Subtotal ({totalUnitsInBuild} units)
                  </dt>
                  <dd className="font-mono-num font-medium text-[var(--text-primary)]">
                    {formatMoney(buildQuote.subtotalDisplay, currency)}
                  </dd>
                </div>

                {buildQuote.storefrontSavingsDisplay > 0 && (
                  <div className="flex justify-between text-[var(--status-sale-ink)]">
                    <dt className="font-semibold">Storefront Sale Savings</dt>
                    <dd className="font-mono-num font-bold">
                      -{formatMoney(buildQuote.storefrontSavingsDisplay, currency)}
                    </dd>
                  </div>
                )}

                <div className="flex justify-between text-[var(--status-success-ink)]">
                  <dt className="font-semibold">
                    Build Tier Discount ({buildQuote.appliedTierPercent}%)
                  </dt>
                  <dd className="font-mono-num font-bold">
                    -{formatMoney(buildQuote.buildTierDiscountDisplay, currency)}
                  </dd>
                </div>

                <div className="flex justify-between border-t border-[var(--border-hairline)] pt-3 text-lg font-bold text-[var(--text-primary)]">
                  <dt>Build Total</dt>
                  <dd className="font-mono-num">
                    {formatMoney(buildQuote.netTotalDisplay, currency)}
                  </dd>
                </div>
              </dl>
            )}

            {swapError && !swapDrawerSlot && (
              <p
                role="alert"
                className="mt-4 border border-red-500/40 bg-red-500/10 p-2.5 text-xs font-semibold text-[var(--status-danger-ink)]"
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                {swapError}
              </p>
            )}

            <button
              type="button"
              onClick={handleAddBuildToBagClick}
              className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 text-sm font-semibold shadow-sm transition-transform active:scale-[0.98]"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--on-primary)',
                borderRadius: 'var(--radius-button)',
              }}
            >
              <ShoppingBag className="h-4 w-4" />
              Add Complete Build to Bag
            </button>

            {/* High-Ticket CTA Trust & What-Happens-Next Layer */}
            <div
              className="mt-4 space-y-2.5 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/60 p-3.5 text-xs"
              style={{ borderRadius: 'var(--radius-button)' }}
            >
              <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                <Truck className="h-3.5 w-3.5 shrink-0 text-[var(--brand-primary-ink)]" />
                <span>{persona.shipWindow}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-medium text-[var(--text-primary)]">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--status-success-ink)]" />
                  <span>{persona.warrantyLabel}</span>
                </span>
                {onOpenPolicy && (
                  <button
                    type="button"
                    onClick={() => onOpenPolicy('return-policy')}
                    className="shrink-0 text-[11px] font-semibold text-[var(--brand-primary-ink)] underline-offset-2 hover:underline"
                  >
                    Return Policy
                  </button>
                )}
              </div>

              <div className="border-t border-[var(--border-hairline)] pt-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  What happens next
                </p>
                <ol className="mt-1.5 space-y-1 text-[11px] text-[var(--text-secondary)]">
                  {STOREFRONT_TRUST_STANDARD.nextSteps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Slim Mobile Sticky Action Bar (capped well under 15% mobile height + safe-area inset) */}
      <div className="sb-safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 px-4 pt-2.5 backdrop-blur-sm lg:hidden">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-[11px] font-semibold text-[var(--status-success-ink)]">
              {buildQuote?.completionPercent ?? 100}% Build · {buildQuote?.appliedTierPercent ?? 0}% Tier Off
            </p>
            <p className="font-mono-num truncate text-base font-bold text-[var(--text-primary)]">
              {formatMoney(buildQuote?.netTotalDisplay ?? 0, currency)}
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddBuildToBagClick}
            className="inline-flex h-11 shrink-0 items-center gap-1.5 px-4 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--on-primary)',
              borderRadius: 'var(--radius-button)',
            }}
          >
            <Layers className="h-3.5 w-3.5" />
            Add Build
          </button>
        </div>
      </div>

      {/* Category-Locked Slide-In/Out Swap Drawer (Side Drawer on Desktop, Bottom Sheet on Mobile) */}
      {swapDrawerSlot && (
        <div
          className={`fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs sm:items-stretch sm:justify-end ${
            swapDrawerClosing ? 'sb-backdrop-out' : 'sb-backdrop-in'
          }`}
          role="dialog"
          aria-modal="true"
          aria-label={`Swap ${swapDrawerSlot.roleLabel}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) closeSwapDrawer();
          }}
        >
          <div
            ref={swapDrawerRef}
            className={`sb-safe-bottom max-h-[88vh] w-full max-w-xl overflow-y-auto border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 text-[var(--text-primary)] shadow-2xl sm:h-full sm:max-h-none sm:max-w-lg sm:border-y-0 sm:border-r-0 ${
              swapDrawerClosing ? 'sb-sheet-out' : 'sb-sheet-in'
            }`}
            style={{ borderRadius: 'var(--radius-card)' }}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
              <div>
                <p className="text-xs font-semibold text-[var(--brand-primary-ink)]">
                  Category-Locked Swap · {swapDrawerSlot.allowedSwapGroups.join(', ')}
                </p>
                <h2 className="font-display mt-0.5 text-lg font-bold">
                  Select Replacement for {swapDrawerSlot.roleLabel}
                </h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Swaps stay strictly within compatible categories so your bundle tier stays valid.
                </p>
              </div>
              <button
                type="button"
                onClick={closeSwapDrawer}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center border border-[var(--border-hairline)] transition-colors hover:border-[var(--brand-primary)]"
                style={{ borderRadius: 'var(--radius-button)' }}
                aria-label="Close swap drawer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {(() => {
              const drawerRec = getSlotRecommendation(
                build.slug,
                swapDrawerSlot.swapGroup,
                swapDrawerSlot.roleLabel
              );
              if (!drawerRec) return null;
              return (
                <div
                  className="mt-3 flex items-start gap-2 border border-[var(--brand-primary)]/30 bg-[var(--surface-tint)] px-3 py-2.5 text-xs text-[var(--on-surface-tint)]"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--brand-primary-ink)]" />
                  <span>{drawerRec}</span>
                </div>
              );
            })()}

            {swapError && (
              <p className="mt-3 border border-red-500/40 bg-red-500/10 p-3 text-xs font-semibold text-[var(--status-danger-ink)]" style={{ borderRadius: 'var(--radius-button)' }}>
                {swapError}
              </p>
            )}

            <div className="mt-4 space-y-2.5">
              {(swapPools[swapDrawerSlot.id] || []).map((candidate) => {
                const currentState = slotStates.find((s) => s.slotId === swapDrawerSlot.id);
                const currentProd = currentState ? productBySku.get(currentState.sku) : undefined;
                const currentPrices = currentProd ? getDisplayProductPrices(currentProd, currency) : null;
                const isSelected = currentState?.sku === candidate.sku;
                const prices = getDisplayProductPrices(candidate, currency);
                const delta = currentPrices ? prices.effective - currentPrices.effective : 0;

                return (
                  <div
                    key={candidate.sku}
                    className={`flex items-center justify-between gap-3.5 border p-3.5 transition-colors ${
                      isSelected
                        ? 'border-[var(--brand-primary)] bg-[var(--surface-tint)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--brand-primary)]/50'
                    }`}
                    style={{ borderRadius: 'var(--radius-card)' }}
                  >
                    <HardwareVisual
                      swapGroup={candidate.swapGroup}
                      category={candidate.category}
                      subcategory={candidate.subcategory}
                      name={candidate.name}
                      imageUrl={candidate.imageUrl}
                      compact
                      className="hidden aspect-[4/3] w-16 shrink-0 sm:block"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
                        <span className="font-semibold text-[var(--text-primary)]">{candidate.brand}</span>
                        <span>· {candidate.subcategory}</span>
                      </div>
                      <h3 className="font-display mt-0.5 text-sm font-bold text-[var(--text-primary)]">
                        {candidate.name}
                      </h3>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        {candidate.keySpecs.slice(0, 3).join(' · ')}
                      </p>
                      {(() => {
                        const avail = candidate.availableQty ?? candidate.stockQty;
                        const lowThreshold = candidate.lowStockThreshold ?? 5;
                        if (avail <= 0) {
                          return (
                            <p className="mt-1 text-[11px] font-semibold text-[var(--status-danger-ink)]">
                              Out of Stock
                            </p>
                          );
                        }
                        if (avail <= lowThreshold) {
                          return (
                            <p className="mt-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                              Low Stock ({avail} left)
                            </p>
                          );
                        }
                        return (
                          <p className="mt-1 text-[11px] font-medium text-[var(--status-success-ink)]">
                            In Stock ({avail})
                          </p>
                        );
                      })()}
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="font-mono-num text-sm font-bold text-[var(--text-primary)]">
                        {formatMoney(prices.effective, currency)}
                      </p>
                      {!isSelected && currentPrices && (
                        <p
                          className={`font-mono-num text-[11px] font-semibold ${
                            delta > 0
                              ? 'text-[var(--text-secondary)]'
                              : delta < 0
                                ? 'text-[var(--status-success-ink)]'
                                : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          {delta > 0
                            ? `+${formatMoney(delta, currency)}`
                            : delta < 0
                              ? `-${formatMoney(Math.abs(delta), currency)}`
                              : 'Same price'}
                        </p>
                      )}
                      {(() => {
                        const outOfStock = (candidate.availableQty ?? candidate.stockQty) <= 0;
                        return (
                          <button
                            type="button"
                            disabled={outOfStock && !isSelected}
                            onClick={() => handleConfirmSwap(swapDrawerSlot, candidate)}
                            className="mt-2 inline-flex h-8 items-center px-3 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
                            style={
                              isSelected
                                ? {
                                    backgroundColor: 'var(--bg-surface)',
                                    color: 'var(--brand-primary-ink)',
                                    border: '1px solid var(--brand-primary)',
                                    borderRadius: 'var(--radius-button)',
                                  }
                                : {
                                    backgroundColor: 'var(--brand-primary)',
                                    color: 'var(--on-primary)',
                                    borderRadius: 'var(--radius-button)',
                                  }
                            }
                          >
                            {isSelected ? 'Selected' : outOfStock ? 'Out of Stock' : 'Use This Item'}
                          </button>
                        );
                      })()}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
};
