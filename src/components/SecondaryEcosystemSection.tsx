import React from 'react';
import { ArrowRight, Smartphone, Tablet, Watch } from 'lucide-react';
import type { CustomBuild } from '../types';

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
    <section className="mx-auto max-w-7xl px-4 py-7 sm:px-6 sm:py-10 lg:px-8">
      {builds.map((build) => (
        <div
          key={build.id}
          className="sb-card-hover flex flex-col justify-between gap-5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-7 lg:flex-row lg:items-center"
          style={{ borderRadius: 'var(--radius-card)' }}
        >
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--brand-primary)]">
              <Smartphone className="h-4 w-4 shrink-0" />
              <span>Companion Mobile Bundle</span>
            </div>
            <h2 className="font-display mt-1.5 text-xl font-bold text-[var(--text-primary)] sm:text-2xl">
              {build.name}
            </h2>
            <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              {build.heroSubcopy}
            </p>
            <p className="mt-2.5 text-xs font-medium text-[var(--text-secondary)]">
              {build.highlightSpecs.join(' · ')}
            </p>
          </div>

          <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center justify-center gap-3 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-4 py-2.5 text-xs text-[var(--text-secondary)] sm:justify-start sm:py-3" style={{ borderRadius: 'var(--radius-card)' }}>
              <Smartphone className="h-4 w-4 text-[var(--brand-primary)] sm:h-5 sm:w-5" />
              <Tablet className="h-4 w-4 text-[var(--brand-primary)] sm:h-5 sm:w-5" />
              <Watch className="h-4 w-4 text-[var(--brand-primary)] sm:h-5 sm:w-5" />
              <span className="font-semibold text-[var(--text-primary)]">{build.slots.length} Ecosystem Slots</span>
            </div>

            <button
              type="button"
              onClick={() => onLaunchBuild(build.slug)}
              className="inline-flex h-11 w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap px-5 text-sm font-semibold transition-transform active:scale-[0.98] sm:w-auto"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--on-primary)',
                borderRadius: 'var(--radius-button)',
              }}
            >
              Build Mobile Bundle
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      ))}
    </section>
  );
};
