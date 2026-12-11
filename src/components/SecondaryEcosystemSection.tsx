import React from 'react';
import { ArrowRight } from 'lucide-react';
import { storeConfig } from '../config/store.config';
import { STUDIO_MEDIA_IMAGES } from '../lib/studioMedia';
import type { StorefrontLayoutVariant } from '../theme';
import type { CustomBuild } from '../types';

interface SecondaryEcosystemSectionProps {
  builds: CustomBuild[];
  layoutVariant?: StorefrontLayoutVariant;
  onLaunchBuild: (slug: string) => void;
}

export const SecondaryEcosystemSection: React.FC<SecondaryEcosystemSectionProps> = ({
  builds,
  layoutVariant = 'command-deck',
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
          className={`sb-command-panel sb-card-hover flex flex-col justify-between border border-[var(--border-hairline)] bg-[var(--bg-surface)] ${
            layoutVariant === 'editorial-gallery'
              ? 'gap-8 p-6 sm:flex-row sm:items-center sm:p-9'
              : layoutVariant === 'express-mobile'
                ? 'gap-4 p-4 sm:flex-row sm:items-center sm:p-5'
                : layoutVariant === 'blueprint-grid'
                  ? 'gap-5 p-5 sm:flex-row sm:items-center sm:p-6'
                  : 'gap-6 p-5 sm:flex-row sm:items-center sm:p-7'
          }`}
          style={{ borderRadius: 'var(--radius-card)' }}
        >
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <div
              className={`shrink-0 overflow-hidden bg-[var(--bg-studio-pad)] ${
                layoutVariant === 'express-mobile'
                  ? 'aspect-[4/3] w-24 sm:w-28'
                  : 'aspect-[4/3] w-28 sm:w-36'
              }`}
              style={{ borderRadius: 'var(--radius-button)' }}
            >
              <img
                src={STUDIO_MEDIA_IMAGES.mobile}
                alt={build.name}
                width={320}
                height={240}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover object-center"
              />
            </div>

            <div className="max-w-xl">
              {layoutVariant === 'blueprint-grid' && (
                <p className="font-mono-num mb-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--brand-primary-ink)]">
                  [ECOSYSTEM-02] // {build.slots.length} LINKED {storeConfig.terminology.slotPlural.toUpperCase()}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--brand-primary-ink)]">
                  Companion Bundle · {build.slots.length} {storeConfig.terminology.slotPlural}
                </p>
                {storeConfig.trust.enabled && (
                  <span
                    className="font-mono-num text-[11px] font-semibold"
                    style={{ color: 'var(--status-success-ink)' }}
                  >
                    · Save up to 10% · {storeConfig.trust.shortWarrantyLabel}
                  </span>
                )}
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
            className="inline-flex h-11 w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary-ink)] sm:w-auto sm:text-sm"
            style={{ borderRadius: 'var(--radius-button)' }}
          >
            <span>{storeConfig.terminology.secondaryBundleActionLabel}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      ))}
    </section>
  );
};
