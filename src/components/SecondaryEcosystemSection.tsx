import React from 'react';
import { ArrowRight } from 'lucide-react';
import type { CustomBuild } from '../types';
import { STUDIO_MEDIA_IMAGES } from '../lib/studioMedia';

interface SecondaryEcosystemSectionProps {
  builds: CustomBuild[];
  onLaunchBuild: (slug: string) => void;
}

export const SecondaryEcosystemSection: React.FC<SecondaryEcosystemSectionProps> = ({
  builds,
  onLaunchBuild,
}) => {
  if (builds.length === 0) return null;

  return (
    <section
      className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8"
      style={{ paddingTop: 'var(--section-py, 3rem)' }}
    >
      {builds.map((build) => (
        <div
          key={build.id}
          className="sb-command-panel sb-card-hover flex flex-col justify-between gap-6 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:flex-row sm:items-center sm:p-7"
          style={{ borderRadius: 'var(--radius-card)' }}
        >
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <div
              className="aspect-[4/3] w-28 shrink-0 overflow-hidden bg-[var(--bg-studio-pad)] sm:w-36"
              style={{ borderRadius: 'var(--radius-button)' }}
            >
              <img
                src={STUDIO_MEDIA_IMAGES.mobile}
                alt={build.name}
                loading="lazy"
                className="h-full w-full object-cover object-center"
              />
            </div>

            <div className="max-w-xl">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--brand-primary-ink)]">
                  Companion Bundle · {build.slots.length} Slots
                </p>
                <span
                  className="font-mono-num text-[11px] font-semibold"
                  style={{ color: 'var(--status-success-ink)' }}
                >
                  · Save up to 10% · 3-Year Warranty
                </span>
              </div>
              <h2 className="font-display mt-1 text-lg font-bold tracking-tight text-[var(--text-primary)] sm:text-xl">
                {build.name}
              </h2>
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
                {build.heroSubcopy}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onLaunchBuild(build.slug)}
            className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary-ink)] sm:w-auto sm:text-sm"
            style={{ borderRadius: 'var(--radius-button)' }}
          >
            <span>Build Mobile Bundle</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      ))}
    </section>
  );
};
