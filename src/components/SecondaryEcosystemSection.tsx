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
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {builds.map((build) => (
        <div
          key={build.id}
          className="sb-card-hover flex flex-col justify-between gap-6 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8 lg:flex-row lg:items-center"
          style={{ borderRadius: 'var(--radius-card)' }}
        >
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--brand-primary)]">
              <Smartphone className="h-4 w-4" />
              <span>Companion Mobile Bundle · Secondary Showcase</span>
            </div>
            <h2 className="font-display mt-2 text-2xl font-bold text-[var(--text-primary)]">
              {build.name}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
              {build.heroSubcopy}
            </p>
            <p className="mt-3 text-xs font-medium text-[var(--text-secondary)]">
              {build.highlightSpecs.join(' · ')}
            </p>
          </div>

          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-4 py-3 text-xs text-[var(--text-secondary)]" style={{ borderRadius: 'var(--radius-card)' }}>
              <Smartphone className="h-5 w-5 text-[var(--brand-primary)]" />
              <Tablet className="h-5 w-5 text-[var(--brand-primary)]" />
              <Watch className="h-5 w-5 text-[var(--brand-primary)]" />
              <span className="font-semibold text-[var(--text-primary)]">{build.slots.length} Ecosystem Slots</span>
            </div>

            <button
              type="button"
              onClick={() => onLaunchBuild(build.slug)}
              className="inline-flex h-11 shrink-0 items-center gap-2 px-5 text-sm font-semibold transition-transform active:scale-[0.98]"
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
