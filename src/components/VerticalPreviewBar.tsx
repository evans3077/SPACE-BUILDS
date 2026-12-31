import React from 'react';
import { Eye, RotateCcw, ArrowRight } from 'lucide-react';
import type { StoreVerticalPresetId } from '../types';
import type { PublicVerticalPreview } from '../lib/verticalPreview';

export interface VerticalPreviewBarProps {
  previews: PublicVerticalPreview[];
  liveVerticalId: StoreVerticalPresetId;
  activePreviewId: StoreVerticalPresetId | null;
  onSelectPreview: (id: StoreVerticalPresetId | null) => void;
  onOpenAdminDemo: () => void;
}

export const VerticalPreviewBar: React.FC<VerticalPreviewBarProps> = ({
  previews,
  liveVerticalId,
  activePreviewId,
  onSelectPreview,
  onOpenAdminDemo,
}) => {
  // Show verticals that actually carry showcase bundles/products (plus the live vertical).
  const selectable = React.useMemo(
    () => previews.filter((p) => p.id === liveVerticalId || p.sampleBuilds.length > 0 || p.sampleProducts.length > 0),
    [previews, liveVerticalId]
  );

  if (selectable.length < 2) return null;

  const currentId = activePreviewId || liveVerticalId;
  const isPreviewingOther = Boolean(activePreviewId && activePreviewId !== liveVerticalId);
  const activePreset = selectable.find((p) => p.id === currentId);

  return (
    <aside
      aria-label="Storefront vertical preview switcher"
      className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6 lg:px-8">
        <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
          <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
            <Eye className="h-3.5 w-3.5 text-[var(--brand-primary-ink)]" aria-hidden="true" />
            <span>Vertical Preview</span>
          </span>

          {/* Desktop / tablet one-click tabs */}
          <div className="hidden flex-wrap items-center gap-1 sm:flex" role="group" aria-label="Choose storefront vertical preset">
            {selectable.map((preset) => {
              const isSelected = preset.id === currentId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectPreview(preset.id === liveVerticalId ? null : preset.id)}
                  className={`min-h-7 whitespace-nowrap border px-2.5 py-1 text-xs font-medium transition-colors ${
                    isSelected
                      ? 'border-[var(--brand-primary)] bg-[var(--bg-surface)] font-semibold text-[var(--brand-primary-ink)]'
                      : 'border-transparent text-[var(--text-secondary)] hover:border-[var(--border-hairline)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]'
                  }`}
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  {preset.label}
                  {preset.id === liveVerticalId ? ' (Live)' : ''}
                </button>
              );
            })}
          </div>

          {/* Mobile compact selector */}
          <select
            aria-label="Choose storefront vertical preset"
            value={currentId}
            onChange={(e) => {
              const next = e.target.value as StoreVerticalPresetId;
              onSelectPreview(next === liveVerticalId ? null : next);
            }}
            className="h-8 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs font-semibold text-[var(--text-primary)] sm:hidden"
            style={{ borderRadius: 'var(--radius-button)' }}
          >
            {selectable.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
                {preset.id === liveVerticalId ? ' (Live)' : ' (Demo)'}
              </option>
            ))}
          </select>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {isPreviewingOther && activePreset && (
            <>
              <span className="hidden text-xs text-[var(--text-secondary)] lg:inline">
                Read-only preview of <strong className="font-semibold text-[var(--text-primary)]">{activePreset.defaultStoreName}</strong>
              </span>
              <button
                type="button"
                onClick={onOpenAdminDemo}
                className="inline-flex min-h-7 items-center gap-1 whitespace-nowrap px-2.5 py-1 text-xs font-semibold text-[var(--brand-primary-ink)] hover:underline"
              >
                <span>Apply in Admin</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onSelectPreview(null)}
                className="inline-flex min-h-7 items-center gap-1 whitespace-nowrap border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Exit Preview</span>
              </button>
            </>
          )}
          {!isPreviewingOther && (
            <span className="hidden text-[11px] text-[var(--text-secondary)] md:inline">
              Switch presets to demo another store niche
            </span>
          )}
        </div>
      </div>
    </aside>
  );
};
