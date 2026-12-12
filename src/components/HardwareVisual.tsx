import React from 'react';
import {
  resolveStudioVisualKind,
  STUDIO_MEDIA_IMAGES,
  type StudioVisualKind,
} from '../lib/studioMedia';

interface HardwareVisualProps {
  swapGroup: string;
  category?: string;
  subcategory?: string;
  name?: string;
  imageUrl?: string;
  compact?: boolean;
  priority?: boolean;
  hoverZoom?: boolean;
  className?: string;
}

const FallbackHardwareSvg: React.FC<{ kind: StudioVisualKind }> = ({ kind }) => {
  switch (kind) {
    case 'monitor':
      return (
        <svg viewBox="0 0 160 110" className="h-full w-full max-h-24 max-w-[140px]" fill="none">
          <rect x="20" y="18" width="120" height="60" rx="3" className="fill-[var(--bg-surface)] stroke-[var(--text-primary)]/40" strokeWidth="1.5" />
          <path d="M74 78 L86 78 L88 92 L72 92 Z" className="stroke-[var(--text-primary)]/40" strokeWidth="1.2" />
          <rect x="56" y="92" width="48" height="3" rx="1.5" className="fill-[var(--text-primary)]/40" />
        </svg>
      );
    case 'laptop':
      return (
        <svg viewBox="0 0 160 110" className="h-full w-full max-h-24 max-w-[140px]" fill="none">
          <rect x="34" y="20" width="92" height="54" rx="3" className="fill-[var(--bg-surface)] stroke-[var(--text-primary)]/40" strokeWidth="1.5" />
          <path d="M22 76 L138 76 L130 88 L30 88 Z" className="fill-[var(--bg-surface)] stroke-[var(--text-primary)]/40" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 160 110" className="h-full w-full max-h-24 max-w-[140px]" fill="none">
          <rect x="44" y="16" width="72" height="78" rx="4" className="fill-[var(--bg-surface)] stroke-[var(--text-primary)]/40" strokeWidth="1.5" />
          <rect x="54" y="26" width="52" height="44" rx="2" className="fill-[var(--bg-surface-muted)] stroke-[var(--brand-primary)]/40" strokeWidth="1.2" />
        </svg>
      );
  }
};

export const HardwareVisual: React.FC<HardwareVisualProps> = ({
  swapGroup,
  category = '',
  subcategory = '',
  name = '',
  imageUrl,
  compact = false,
  priority = false,
  hoverZoom = false,
  className = '',
}) => {
  const kind = resolveStudioVisualKind(swapGroup, category, subcategory, name);
  const rawProductSrc = imageUrl?.trim() || '';
  const cleanProductSrc = rawProductSrc.replace(
    /^(\/assets\/products\/sb-[a-z0-9-]+)\.(?:png|jpe?g|avif)$/i,
    '$1.webp'
  );
  const fallbackStudioSrc = STUDIO_MEDIA_IMAGES[kind];

  const [productImgFailed, setProductImgFailed] = React.useState(false);
  const [fallbackImgFailed, setFallbackImgFailed] = React.useState(false);

  React.useEffect(() => {
    setProductImgFailed(false);
    setFallbackImgFailed(false);
  }, [cleanProductSrc, fallbackStudioSrc]);

  const useRealProductPhoto = Boolean(cleanProductSrc && !productImgFailed);
  const activeSrc = useRealProductPhoto ? cleanProductSrc : fallbackStudioSrc;
  const showSvgFallback = !activeSrc || (!useRealProductPhoto && fallbackImgFailed);

  return (
    <div
      className={`sb-visual-frame relative overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-hairline)]/80 transition-colors ${
        useRealProductPhoto ? 'bg-white' : 'bg-[var(--bg-studio-pad)]'
      } ${className}`}
    >
      {showSvgFallback ? (
        <div className="flex h-full w-full items-center justify-center p-4" aria-hidden="true">
          <FallbackHardwareSvg kind={kind} />
        </div>
      ) : (
        <img
          src={activeSrc}
          alt={name || `${category || swapGroup} hardware product`}
          width={640}
          height={480}
          referrerPolicy="no-referrer"
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : undefined}
          decoding="async"
          onError={() => {
            if (useRealProductPhoto) {
              setProductImgFailed(true);
            } else {
              setFallbackImgFailed(true);
            }
          }}
          className={`h-full w-full ${
            useRealProductPhoto
              ? `object-contain object-center ${compact ? 'p-1.5' : 'p-4 sm:p-5'}`
              : 'object-cover object-center'
          } ${hoverZoom ? 'sb-gallery-img' : ''}`}
        />
      )}
    </div>
  );
};
