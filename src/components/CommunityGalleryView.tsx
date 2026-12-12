import React from 'react';
import {
  ArrowRight,
  Briefcase,
  Check,
  Copy,
  Cpu,
  Gamepad2,
  Layers,
  Palette,
  Smartphone,
  Sparkles,
  Terminal,
  Users,
  Video,
} from 'lucide-react';
import type {
  CommunityBuildSummary,
  CurrencyConfig,
  CustomBuild,
  SavedBuild,
} from '../types';
import { apiRequest } from '../lib/api';
import { copyToClipboard } from '../lib/clipboard';
import { formatMoney } from '../lib/currency';
import {
  getPersonaProfile,
  getPersonaSurfaceStyle,
  type PersonaIconKey,
} from '../lib/personaProfiles';
import { trackEcommerceEvent } from './ClientSeoAndAnalytics';
import { Breadcrumbs } from './Breadcrumbs';
import { HardwareVisual } from './HardwareVisual';
import { ScrollRevealSubnav } from './ScrollRevealSubnav';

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

interface CommunityGalleryViewProps {
  allBuilds: CustomBuild[];
  currency: CurrencyConfig;
  initialBuildSlug?: string;
  onNavigate?: (path: string) => void;
  onCloneBuild: (savedBuild: SavedBuild) => void;
  onLaunchBuildSlug: (buildSlug: string) => void;
}

export const CommunityGalleryView: React.FC<CommunityGalleryViewProps> = ({
  allBuilds,
  currency,
  initialBuildSlug = '',
  onNavigate,
  onCloneBuild,
  onLaunchBuildSlug,
}) => {
  const [selectedPersona, setSelectedPersona] = React.useState<string>(initialBuildSlug);
  const [communityBuilds, setCommunityBuilds] = React.useState<CommunityBuildSummary[]>([]);
  const [monthlyOrdersByBuild, setMonthlyOrdersByBuild] = React.useState<Record<string, number>>({});
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  const [cloningId, setCloningId] = React.useState<string | null>(null);
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [copyFallback, setCopyFallback] = React.useState<{ id: string; url: string } | null>(null);

  React.useEffect(() => {
    setSelectedPersona(initialBuildSlug);
  }, [initialBuildSlug]);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const params = new URLSearchParams();
    params.set('currency', currency.code);
    if (selectedPersona) {
      params.set('build', selectedPersona);
    }

    apiRequest<{
      communityBuilds: CommunityBuildSummary[];
      monthlyOrdersByBuild: Record<string, number>;
    }>(`/api/community/builds?${params.toString()}`)
      .then((res) => {
        if (!active) return;
        setCommunityBuilds(res.communityBuilds);
        setMonthlyOrdersByBuild(res.monthlyOrdersByBuild || {});
      })
      .catch((err) => {
        if (active) setError((err as Error).message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [currency.code, selectedPersona]);

  const handleCloneClick = async (item: CommunityBuildSummary) => {
    setCloningId(item.id);
    try {
      const res = await apiRequest<{ savedBuild: SavedBuild }>(
        `/api/community/builds/${encodeURIComponent(item.id)}/clone`,
        { method: 'POST' }
      );
      trackEcommerceEvent('community_build_clone', {
        communityBuildId: item.id,
        buildSlug: item.buildSlug,
        customName: item.customName,
      });
      onCloneBuild({
        ...res.savedBuild,
        customName: `${res.savedBuild.customName} (Copy)`,
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setCloningId(null);
    }
  };

  const handleCopyShare = async (item: CommunityBuildSummary) => {
    const shareUrl = `${window.location.origin}/builds/${encodeURIComponent(
      item.buildSlug
    )}?saved=${encodeURIComponent(item.shareToken)}`;
    const ok = await copyToClipboard(shareUrl);
    if (ok) {
      setCopyFallback(null);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } else {
      setCopiedId(null);
      setCopyFallback({ id: item.id, url: shareUrl });
    }
  };

  const totalMonthlyOrders = Object.values(monthlyOrdersByBuild).reduce((sum, n) => sum + n, 0);
  const selectedBuildMeta = allBuilds.find((b) => b.slug === selectedPersona);

  return (
    <div className="sb-section-rhythm mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <Breadcrumbs
        className="mb-4"
        items={[
          { label: 'Home', href: '/', onClick: () => onNavigate?.('/') },
          selectedBuildMeta
            ? {
                label: 'Community Builds',
                href: '/community',
                onClick: () => setSelectedPersona(''),
              }
            : { label: 'Community Builds' },
          ...(selectedBuildMeta ? [{ label: selectedBuildMeta.name }] : []),
        ]}
      />

      {/* Page Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-hairline)] pb-6 md:flex-row md:items-end">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--brand-primary-ink)]">
            <Users className="h-3.5 w-3.5" />
            <span>Verified Customer Stacks</span>
          </p>
          <h1 className="font-display mt-1.5 text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
            Community Custom Builds
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)]">
            Explore real multi-monitor, AI lab, gaming, and studio configurations shared by Space Builds buyers—priced live in{' '}
            <span className="font-mono-num font-semibold text-[var(--text-primary)]">{currency.code}</span> with 1-click configurator cloning.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs"
            style={{ borderRadius: 'var(--radius-button)' }}
          >
            <span className="text-[var(--text-secondary)]">30-day orders: </span>
            <span className="font-mono-num font-bold text-[var(--text-primary)]">
              {selectedPersona
                ? monthlyOrdersByBuild[selectedPersona] ?? 0
                : totalMonthlyOrders}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onLaunchBuildSlug(selectedPersona || allBuilds[0]?.slug || 'ai-workforce')}
            className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap px-4 text-xs font-semibold shadow-xs transition-transform active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--on-primary)',
              borderRadius: 'var(--radius-button)',
            }}
          >
            <span>Build Your Own</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Persona Filter Rail + Scroll-Up Subnav */}
      <ScrollRevealSubnav
        ariaLabel="Quick Community Setup Filter"
        sectionLabel="Community"
        inlineClassName="mt-6"
        resetKey={selectedPersona}
        renderContent={(mode, { scrollToInline }) => (
          <div className="flex items-center justify-between gap-2">
            <div
              className={`flex min-w-0 flex-1 items-center gap-2 overflow-x-auto ${mode === 'inline' ? 'pb-2' : 'py-0.5'}`}
              role="tablist"
              aria-label={mode === 'inline' ? 'Filter community builds by setup type' : 'Quick filter community builds'}
            >
              <button
                type="button"
                role="tab"
                aria-selected={selectedPersona === ''}
                onClick={() => {
                  setSelectedPersona('');
                  if (mode === 'floating') {
                    window.requestAnimationFrame(() => scrollToInline(16));
                  }
                }}
                className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap border px-3.5 text-xs font-semibold transition-colors ${
                  selectedPersona === ''
                    ? 'border-transparent'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
                style={
                  selectedPersona === ''
                    ? {
                        backgroundColor: 'var(--brand-primary)',
                        color: 'var(--on-primary)',
                        borderRadius: 'var(--radius-button)',
                      }
                    : { borderRadius: 'var(--radius-button)' }
                }
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>All Setups</span>
              </button>

              {allBuilds.map((b) => {
                const isSelected = selectedPersona === b.slug;
                const bPersona = getPersonaProfile(b.slug, b.name);
                const bSurface = getPersonaSurfaceStyle(b.slug, b.name);
                return (
                  <button
                    key={`${mode}-${b.id}`}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => {
                      setSelectedPersona((prev) => (prev === b.slug ? '' : b.slug));
                      if (mode === 'floating') {
                        window.requestAnimationFrame(() => scrollToInline(16));
                      }
                    }}
                    className={`inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap border px-3.5 text-xs font-semibold transition-colors ${
                      isSelected
                        ? 'text-[var(--text-primary)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                    style={{
                      borderRadius: 'var(--radius-button)',
                      borderColor: isSelected ? bSurface.accentColor : undefined,
                      backgroundColor: isSelected ? bSurface.tintBg : undefined,
                    }}
                  >
                    <span style={{ color: bSurface.inkColor }}>
                      {renderPersonaIcon(bPersona.iconKey, 'h-3.5 w-3.5')}
                    </span>
                    <span>{b.name}</span>
                  </button>
                );
              })}
            </div>

            {mode === 'floating' && (
              <button
                type="button"
                onClick={() => onLaunchBuildSlug(selectedPersona || allBuilds[0]?.slug || 'ai-workforce')}
                className="hidden h-9 shrink-0 items-center gap-1.5 whitespace-nowrap px-3 text-xs font-semibold sm:inline-flex"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--on-primary)',
                  borderRadius: 'var(--radius-button)',
                }}
              >
                <span>Build Your Own</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
      />

      {error && (
        <p className="mt-4 border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs font-semibold text-[var(--status-danger-ink)]" style={{ borderRadius: 'var(--radius-button)' }}>
          {error}
        </p>
      )}

      {loading ? (
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-96 animate-pulse border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]"
              style={{ borderRadius: 'var(--radius-card)' }}
            />
          ))}
        </div>
      ) : communityBuilds.length === 0 ? (
        <div
          className="mt-8 border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center"
          style={{ borderRadius: 'var(--radius-card)' }}
        >
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            No public {selectedBuildMeta ? `${selectedBuildMeta.name} ` : ''}community configurations published yet.
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Configure this setup, click Save Build, and enable “Publish to Community Gallery” to feature your rig here.
          </p>
          <button
            type="button"
            onClick={() => onLaunchBuildSlug(selectedPersona || 'ai-workforce')}
            className="mt-4 inline-flex h-10 items-center gap-1.5 px-4 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--on-primary)',
              borderRadius: 'var(--radius-button)',
            }}
          >
            <span>Configure {selectedBuildMeta?.name || 'Custom Build'}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <div
          className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
          style={{ gap: 'var(--grid-gap, 1.5rem)' }}
        >
          {communityBuilds.map((item) => {
            const persona = getPersonaProfile(item.buildSlug, item.buildName);
            const surface = getPersonaSurfaceStyle(item.buildSlug, item.buildName);
            const monthlyCount = monthlyOrdersByBuild[item.buildSlug] ?? 0;

            return (
              <article
                key={item.id}
                className="sb-command-panel sb-community-card sb-card-hover flex flex-col justify-between border border-[var(--border-hairline)] border-t-4 bg-[var(--bg-surface)] p-5"
                style={{
                  borderRadius: 'var(--radius-card)',
                  borderTopColor: surface.accentColor,
                }}
              >
                <div>
                  {/* Persona Tag + Monthly Order/Clone Metadata */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 border px-2 py-0.5 text-[11px] font-semibold"
                      style={{
                        backgroundColor: surface.tintBg,
                        borderColor: surface.borderTint,
                        color: surface.inkColor,
                        borderRadius: 'var(--radius-button)',
                      }}
                    >
                      {renderPersonaIcon(persona.iconKey, 'h-3 w-3 shrink-0')}
                      <span>{item.buildName}</span>
                    </span>
                    <span className="font-mono-num text-[11px] font-medium text-[var(--text-secondary)]">
                      {item.cloneCount} clones · {monthlyCount}/mo
                    </span>
                  </div>

                  {/* Build Name + Builder Attribution */}
                  <h2 className="font-display mt-3 text-lg font-bold leading-snug text-[var(--text-primary)]">
                    {item.customName}
                  </h2>
                  <p className="mt-0.5 text-xs font-medium text-[var(--text-secondary)]">
                    Configured by <span className="text-[var(--text-primary)]">{item.authorDisplayName}</span>
                  </p>

                  {item.notes && (
                    <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                      “{item.notes}”
                    </p>
                  )}

                  {/* Hardware Stack Preview */}
                  <div className="mt-4 space-y-2 border-t border-[var(--border-hairline)] pt-3">
                    {item.slotsPreview.slice(0, 4).map((slot) => (
                      <div key={`${item.id}-${slot.slotId}-${slot.sku}`} className="flex items-center gap-2.5 text-xs">
                        <HardwareVisual
                          swapGroup="monitor_display"
                          category={slot.roleLabel}
                          subcategory={slot.brand}
                          name={slot.productName}
                          imageUrl={slot.imageUrl}
                          compact
                          className="h-9 w-12 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11px] text-[var(--text-secondary)]">
                            {slot.roleLabel}
                          </p>
                          <p className="truncate font-semibold text-[var(--text-primary)]">
                            {slot.productName}
                          </p>
                        </div>
                        {slot.qty > 1 && (
                          <span className="font-mono-num shrink-0 font-bold text-[var(--brand-primary-ink)]">
                            ×{slot.qty}
                          </span>
                        )}
                      </div>
                    ))}
                    {item.slotsPreview.length > 4 && (
                      <p className="pl-14 text-[11px] font-medium text-[var(--text-secondary)]">
                        +{item.slotsPreview.length - 4} more compatible hardware slots ({item.itemCount} units total)
                      </p>
                    )}
                  </div>
                </div>

                {/* Authoritative Pricing + 1-Click Clone Footer */}
                <div className="mt-5 border-t border-[var(--border-hairline)] pt-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <span className="font-mono-num text-xl font-bold text-[var(--text-primary)]">
                        {formatMoney(item.netTotalDisplay, currency)}
                      </span>
                      <p
                        className="font-mono-num text-[11px] font-semibold"
                        style={{ color: 'var(--status-success-ink)' }}
                      >
                        Includes {item.appliedTierPercent}% Bundle Tier (-{formatMoney(item.buildTierDiscountDisplay, currency)})
                      </p>
                    </div>
                    <span className="font-mono-num inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] font-semibold text-[var(--brand-primary-ink)]">
                      <Layers className="h-3.5 w-3.5 shrink-0" />
                      <span>{item.itemCount} items</span>
                    </span>
                  </div>

                  <div className="mt-3.5 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={cloningId === item.id}
                      onClick={() => handleCloneClick(item)}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap px-4 text-xs font-semibold transition-transform active:scale-[0.98]"
                      style={{
                        backgroundColor: 'var(--brand-primary)',
                        color: 'var(--on-primary)',
                        borderRadius: 'var(--radius-button)',
                      }}
                    >
                      <span>{cloningId === item.id ? 'Cloning...' : 'Clone & Customize'}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopyShare(item)}
                      aria-label={`Copy share link for ${item.customName}`}
                      className="inline-flex h-11 items-center justify-center gap-1 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)]"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    >
                      {copiedId === item.id ? (
                        <Check
                          className="h-3.5 w-3.5"
                          style={{ color: 'var(--status-success-ink)' }}
                        />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copiedId === item.id ? 'Copied' : 'Share'}</span>
                    </button>
                  </div>
                  {copyFallback?.id === item.id && (
                    <div className="mt-2 space-y-1">
                      <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                        Copy link manually:
                      </p>
                      <input
                        type="text"
                        readOnly
                        value={copyFallback.url}
                        aria-label={`Manual share URL for ${item.customName}`}
                        onFocus={(e) => e.currentTarget.select()}
                        className="font-mono-num h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5 text-[11px] text-[var(--text-primary)]"
                        style={{ borderRadius: 'var(--radius-button)' }}
                      />
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
