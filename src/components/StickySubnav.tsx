import React from 'react';
import {
  computeHorizontalScrollEdges,
  resolveHorizontalMaskImage,
  type HorizontalScrollEdges,
} from '../lib/stickySubnav';

export interface StickySubnavTab {
  id: string;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  dotColor?: string;
  badge?: string | number;
  ariaLabel?: string;
  onSelect: () => void;
}

interface StickySubnavProps {
  ariaLabel: string;
  items: StickySubnavTab[];
  activeId: string;
  /** Optional leading action (e.g. Back link on Product Detail) kept outside scroll rail. */
  leadingSlot?: React.ReactNode;
  /** Optional compact trailing action/status (e.g. Filters button or Add button). */
  trailingSlot?: React.ReactNode;
  /** Optional responsive/utility className applied to trailingSlot container. */
  trailingClassName?: string;
  /** Optional desktop-only section tag on the far left. */
  sectionLabel?: string;
  /** Container width matching host view ('max-w-7xl' | 'max-w-6xl' | 'max-w-4xl'). */
  maxWidthClass?: string;
  /** Role for tab strip ('tablist' for switching panels, 'navigation' for section jumps). */
  listRole?: 'tablist' | 'group';
  className?: string;
  /** Scroll back to top of content below this sticky bar when switching tabs mid-page. */
  scrollToContentOnSelect?: boolean;
}

function readCssPxVar(name: string, fallback: number): number {
  if (typeof window === 'undefined') return fallback;
  const raw = window.getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function scrollElementBelowStickyNav(el: HTMLElement | null, extraGapPx = 16): void {
  if (typeof window === 'undefined' || !el) return;
  const headerH = readCssPxVar('--header-height', 64);
  const subnavH = readCssPxVar('--subnav-height', 45);
  const targetTop = Math.max(
    0,
    el.getBoundingClientRect().top + window.scrollY - headerH - subnavH - extraGapPx
  );
  window.scrollTo({ top: targetTop, behavior: 'smooth' });
}

/**
 * Predictable, always-accessible horizontal sticky sub-navigation pinned directly
 * beneath StoreHeader (`sticky top-[var(--header-height)] z-30`).
 * Supports smooth mobile pill scrolling with dynamic edge fades, >= 40px touch
 * targets, auto-centering active tabs, and automatic `--subnav-height` syncing.
 */
export const StickySubnav: React.FC<StickySubnavProps> = ({
  ariaLabel,
  items,
  activeId,
  leadingSlot,
  trailingSlot,
  trailingClassName = '',
  sectionLabel,
  maxWidthClass = 'max-w-7xl',
  listRole = 'tablist',
  className = '',
  scrollToContentOnSelect = false,
}) => {
  const navRef = React.useRef<HTMLElement | null>(null);
  const railRef = React.useRef<HTMLDivElement | null>(null);
  const itemRefs = React.useRef<Map<string, HTMLButtonElement>>(new Map());
  const [edges, setEdges] = React.useState<HorizontalScrollEdges>({
    canScrollLeft: false,
    canScrollRight: false,
  });

  // Publish live sub-nav height so sticky sidebars/galleries sit cleanly underneath
  React.useEffect(() => {
    if (typeof window === 'undefined' || !navRef.current) return;
    const el = navRef.current;
    const syncHeight = () => {
      const val = `${el.offsetHeight}px`;
      document.documentElement.style.setProperty('--subnav-height', val);
      document.documentElement.style.setProperty('--sb-subnav-height', val);
    };
    syncHeight();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(syncHeight);
      ro.observe(el);
    } else {
      window.addEventListener('resize', syncHeight, { passive: true });
    }

    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', syncHeight);
      document.documentElement.style.setProperty('--subnav-height', '0px');
      document.documentElement.style.setProperty('--sb-subnav-height', '0px');
    };
  }, []);

  // Measure horizontal overflow edges for mobile/narrow-screen fade indicators
  const updateEdges = React.useCallback(() => {
    const rail = railRef.current;
    if (!rail) return;
    const next = computeHorizontalScrollEdges({
      scrollLeft: rail.scrollLeft,
      scrollWidth: rail.scrollWidth,
      clientWidth: rail.clientWidth,
    });
    setEdges((prev) =>
      prev.canScrollLeft === next.canScrollLeft && prev.canScrollRight === next.canScrollRight
        ? prev
        : next
    );
  }, []);

  React.useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    updateEdges();

    const onScroll = () => updateEdges();
    rail.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', updateEdges, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateEdges);
      ro.observe(rail);
    }

    return () => {
      rail.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', updateEdges);
      ro?.disconnect();
    };
  }, [updateEdges, items]);

  // Auto-center active tab inside horizontal rail without moving vertical page scroll
  React.useEffect(() => {
    const rail = railRef.current;
    const activeEl = itemRefs.current.get(activeId);
    if (!rail || !activeEl) return;
    if (rail.scrollWidth <= rail.clientWidth + 4) return;

    const raf = window.requestAnimationFrame(() => {
      const railRect = rail.getBoundingClientRect();
      const activeRect = activeEl.getBoundingClientRect();
      const delta =
        activeRect.left - railRect.left - railRect.width / 2 + activeRect.width / 2;
      if (Math.abs(delta) > 2) {
        rail.scrollTo({
          left: Math.max(0, rail.scrollLeft + delta),
          behavior: 'smooth',
        });
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [activeId, items.length]);

  const maskImage = React.useMemo(() => resolveHorizontalMaskImage(edges, 28), [edges]);

  const handleItemClick = (item: StickySubnavTab) => {
    item.onSelect();
    if (scrollToContentOnSelect && navRef.current) {
      const headerH = readCssPxVar('--header-height', 64);
      const navRect = navRef.current.getBoundingClientRect();
      // Only scroll back up to start of tab content if user was scrolled below sticky bar
      if (navRect.top <= headerH + 6) {
        const contentTop = Math.max(0, window.scrollY + navRect.bottom - headerH - navRef.current.offsetHeight);
        if (window.scrollY > contentTop + 24) {
          window.scrollTo({ top: contentTop, behavior: 'smooth' });
        }
      }
    }
  };

  if (items.length === 0 && !leadingSlot && !trailingSlot) {
    return null;
  }

  return (
    <nav
      ref={navRef}
      aria-label={ariaLabel}
      data-sticky-subnav="true"
      className={`sticky top-[var(--header-height,64px)] z-30 w-full border-y border-[var(--border-hairline)] bg-[var(--bg-surface)]/92 backdrop-blur-md ${className}`}
    >
      <div className={`mx-auto flex h-11 ${maxWidthClass} items-center gap-2 px-4 sm:px-6 lg:px-8`}>
        {leadingSlot && <div className="flex shrink-0 items-center">{leadingSlot}</div>}

        {sectionLabel && (
          <span className="hidden shrink-0 border-r border-[var(--border-hairline)] pr-3 text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--brand-primary-ink)] lg:inline-flex">
            {sectionLabel}
          </span>
        )}

        <div className="relative min-w-0 flex-1">
          <div
            ref={railRef}
            role={listRole}
            aria-label={ariaLabel}
            data-can-scroll-left={edges.canScrollLeft ? 'true' : 'false'}
            data-can-scroll-right={edges.canScrollRight ? 'true' : 'false'}
            className="no-scrollbar flex items-center gap-1.5 overflow-x-auto snap-x snap-mandatory py-0.5"
            style={
              maskImage
                ? { maskImage, WebkitMaskImage: maskImage }
                : undefined
            }
          >
            {items.map((item) => {
              const Icon = item.icon;
              const isActive = item.id === activeId;
              return (
                <button
                  key={item.id}
                  ref={(node) => {
                    if (node) {
                      itemRefs.current.set(item.id, node);
                    } else {
                      itemRefs.current.delete(item.id);
                    }
                  }}
                  type="button"
                  role={listRole === 'tablist' ? 'tab' : undefined}
                  aria-selected={listRole === 'tablist' ? isActive : undefined}
                  aria-current={listRole === 'group' && isActive ? 'location' : undefined}
                  aria-label={item.ariaLabel || item.label}
                  data-subnav-active={isActive ? 'true' : 'false'}
                  onClick={() => handleItemClick(item)}
                  className={`inline-flex h-10 min-h-[40px] shrink-0 snap-center items-center gap-1.5 whitespace-nowrap px-3 text-xs font-semibold transition-colors duration-150 ${
                    isActive
                      ? 'shadow-xs'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]'
                  }`}
                  style={
                    isActive
                      ? {
                          backgroundColor: 'var(--brand-primary)',
                          color: 'var(--on-primary)',
                          borderRadius: 'var(--radius-button)',
                        }
                      : { borderRadius: 'var(--radius-button)' }
                  }
                >
                  {item.dotColor && (
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{
                        backgroundColor: isActive ? 'var(--on-primary)' : item.dotColor,
                      }}
                      aria-hidden="true"
                    />
                  )}
                  {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}
                  <span>{item.label}</span>
                  {item.badge !== undefined && (
                    <span
                      className={`font-mono-num text-[11px] ${
                        isActive ? 'opacity-90' : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      ({item.badge})
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {trailingSlot && (
          <div className={`flex shrink-0 items-center gap-1.5 border-l border-[var(--border-hairline)] pl-2 ${trailingClassName}`}>
            {trailingSlot}
          </div>
        )}
      </div>
    </nav>
  );
};
