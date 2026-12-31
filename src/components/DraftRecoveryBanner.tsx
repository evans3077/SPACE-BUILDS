import React from 'react';
import { ArrowRight, Bookmark, Trash2 } from 'lucide-react';
import type { CustomBuild } from '../types';
import {
  discardBuildDraft,
  formatRelativeDraftAge,
  listActiveBuildDrafts,
  type StoredBuildDraft,
} from '../lib/draftRecovery';

interface DraftRecoveryBannerProps {
  builds: CustomBuild[];
  onResumeBuild: (buildSlug: string) => void;
}

/**
 * Compact, accessible recovery bar surfaced on the storefront when a shopper
 * has an unexpired local configurator draft ready to resume.
 */
export const DraftRecoveryBanner: React.FC<DraftRecoveryBannerProps> = ({
  builds,
  onResumeBuild,
}) => {
  const [drafts, setDrafts] = React.useState<StoredBuildDraft[]>([]);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    setDrafts(listActiveBuildDrafts(window.localStorage));
  }, [builds]);

  const activeDraft = drafts[0];
  if (!activeDraft) return null;

  const matchedBuild = builds.find((b) => b.slug === activeDraft.buildSlug);
  const displayName = activeDraft.customName || matchedBuild?.name || activeDraft.buildSlug;
  const ageLabel = formatRelativeDraftAge(activeDraft.updatedAt);

  const handleDiscard = () => {
    discardBuildDraft(window.localStorage, activeDraft.buildSlug);
    setDrafts((prev) => prev.filter((d) => d.buildSlug !== activeDraft.buildSlug));
  };

  return (
    <section
      aria-label="Resume saved build draft"
      className="mx-auto max-w-[1440px] px-4 pt-6 sm:px-6 lg:px-10"
    >
      <div
        className="flex flex-col gap-3 border border-[var(--brand-primary)]/40 bg-[var(--bg-surface)] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
        style={{ borderRadius: 'var(--radius-card)' }}
      >
        <div className="flex min-w-0 items-start gap-3">
          <span
            className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center bg-[var(--brand-primary)]/12 text-[var(--brand-primary-ink)]"
            style={{ borderRadius: 'var(--radius-button)' }}
            aria-hidden="true"
          >
            <Bookmark className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--brand-primary-ink)]">
              Pick up where you left off · Saved {ageLabel}
            </p>
            <p className="truncate font-display text-sm font-bold text-[var(--text-primary)] sm:text-base">
              {displayName}
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              {activeDraft.slotCount} configured {activeDraft.slotCount === 1 ? 'slot' : 'slots'}
              {activeDraft.extraCount > 0
                ? ` · ${activeDraft.extraCount} extra ${activeDraft.extraCount === 1 ? 'item' : 'items'}`
                : ''}
              {drafts.length > 1 ? ` · +${drafts.length - 1} more saved draft` : ''}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={handleDiscard}
            className="inline-flex h-10 items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--status-danger-ink)] hover:text-[var(--status-danger-ink)]"
            style={{ borderRadius: 'var(--radius-button)' }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Discard
          </button>
          <button
            type="button"
            onClick={() => onResumeBuild(activeDraft.buildSlug)}
            className="inline-flex h-10 items-center gap-1.5 px-4 text-xs font-semibold transition-opacity hover:opacity-90"
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--on-primary)',
              borderRadius: 'var(--radius-button)',
            }}
          >
            Resume Build
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
};
