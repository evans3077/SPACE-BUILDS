import React from 'react';
import { createPortal } from 'react-dom';
import { ArrowUp } from 'lucide-react';
import {
  createInitialScrollRevealState,
  pickActiveFloatingSubnavId,
  stepScrollRevealState,
} from '../lib/scrollReveal';

export interface ScrollRevealSubnavHelpers {
  /** Smoothly scrolls back to just above this subnav's inline menu position. */
  scrollToInline: (extraOffsetPx?: number) => void;
}

interface ScrollRevealSubnavProps {
  ariaLabel: string;
  sectionLabel?: string;
  renderContent: (
    mode: 'inline' | 'floating',
    helpers: ScrollRevealSubnavHelpers
  ) => React.ReactNode;
  /** Optional compact secondary row shown only inside the floating scroll-up bar. */
  floatingSecondaryContent?: React.ReactNode;
  inlineClassName?: string;
  showBackToTop?: boolean;
  /** Reset reveal tracking when route/context key changes. */
  resetKey?: string;
}

function readHeaderHeightPx(): number {
  if (typeof window === 'undefined') return 64;
  const raw = window
    .getComputedStyle(document.documentElement)
    .getPropertyValue('--sb-header-height')
    .trim();
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 64;
}

interface SubnavRegistration {
  id: string;
  order: number;
  passed: boolean;
  visible: boolean;
  notify: () => void;
}

const subnavRegistry = new Map<string, SubnavRegistration>();

function syncGlobalSubnavOffset() {
  if (typeof document === 'undefined') return;
  const anyVisible = Array.from(subnavRegistry.values()).some((item) => item.visible);
  if (!anyVisible) {
    document.documentElement.style.setProperty('--sb-floating-subnav-height', '0px');
  }
}

function getActiveOwnerId(): string | null {
  return pickActiveFloatingSubnavId(
    Array.from(subnavRegistry.values()).map((entry) => ({
      id: entry.id,
      order: entry.order,
      passed: entry.passed,
    }))
  );
}

/**
 * Renders a page's secondary menu inline in natural document flow and
 * automatically reveals a compact floating bar right beneath StoreHeader
 * whenever the user scrolls upward while past the inline menu.
 */
export const ScrollRevealSubnav: React.FC<ScrollRevealSubnavProps> = ({
  ariaLabel,
  sectionLabel,
  renderContent,
  floatingSecondaryContent,
  inlineClassName = '',
  showBackToTop = true,
  resetKey = '',
}) => {
  const id = React.useId();
  const inlineContainerRef = React.useRef<HTMLDivElement | null>(null);
  const floatingRef = React.useRef<HTMLDivElement | null>(null);
  const scrollStateRef = React.useRef(createInitialScrollRevealState(0));
  const [pastInlineMenu, setPastInlineMenu] = React.useState(false);
  const [scrollingUp, setScrollingUp] = React.useState(false);
  const [floatingFocusWithin, setFloatingFocusWithin] = React.useState(false);
  const [activeOwnerId, setActiveOwnerId] = React.useState<string | null>(null);

  const scrollToInline = React.useCallback((extraOffsetPx = 16) => {
    if (typeof window === 'undefined') return;
    const el = inlineContainerRef.current;
    if (!el) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const headerHeight = readHeaderHeightPx();
    const targetTop = Math.max(
      0,
      el.getBoundingClientRect().top + window.scrollY - headerHeight - extraOffsetPx
    );
    window.scrollTo({ top: targetTop, behavior: 'smooth' });
  }, []);

  const helpers = React.useMemo<ScrollRevealSubnavHelpers>(
    () => ({ scrollToInline }),
    [scrollToInline]
  );

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    scrollStateRef.current = createInitialScrollRevealState(window.scrollY);
    setScrollingUp(false);
    setFloatingFocusWithin(false);
  }, [resetKey]);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    scrollStateRef.current = createInitialScrollRevealState(window.scrollY);

    const notifyPeers = () => {
      for (const entry of subnavRegistry.values()) {
        entry.notify();
      }
    };

    const evaluate = () => {
      const currentY = window.scrollY;
      const el = inlineContainerRef.current;
      const headerHeight = readHeaderHeightPx();
      const rect = el?.getBoundingClientRect();
      const passed = rect ? rect.bottom <= headerHeight + 4 : false;
      const docOrder = rect ? rect.top + currentY : 0;

      const nextState = stepScrollRevealState(scrollStateRef.current, {
        currentY,
        pastInlineMenu: passed,
      });
      scrollStateRef.current = nextState;

      setPastInlineMenu(passed);
      setScrollingUp(nextState.revealed);

      const prevEntry = subnavRegistry.get(id);
      const prevOwner = getActiveOwnerId();
      subnavRegistry.set(id, {
        id,
        order: docOrder,
        passed,
        visible: prevEntry?.visible ?? false,
        notify: () => setActiveOwnerId(getActiveOwnerId()),
      });
      const nextOwner = getActiveOwnerId();
      setActiveOwnerId(nextOwner);
      if (prevOwner !== nextOwner) {
        notifyPeers();
      }
    };

    evaluate();
    window.addEventListener('scroll', evaluate, { passive: true });
    window.addEventListener('resize', evaluate, { passive: true });
    return () => {
      window.removeEventListener('scroll', evaluate);
      window.removeEventListener('resize', evaluate);
      subnavRegistry.delete(id);
      syncGlobalSubnavOffset();
      notifyPeers();
    };
  }, [id, resetKey]);

  const isOwner = activeOwnerId === null || activeOwnerId === id;
  const visible = isOwner && pastInlineMenu && (scrollingUp || floatingFocusWithin);

  React.useEffect(() => {
    const entry = subnavRegistry.get(id);
    if (entry) {
      entry.visible = visible;
    }

    const floatingEl = floatingRef.current;
    if (floatingEl) {
      floatingEl.inert = !visible;
    }

    if (typeof document !== 'undefined') {
      if (visible && floatingEl) {
        document.documentElement.style.setProperty(
          '--sb-floating-subnav-height',
          `${floatingEl.offsetHeight}px`
        );
      } else {
        syncGlobalSubnavOffset();
      }
    }
  }, [id, visible, floatingSecondaryContent]);

  React.useEffect(() => {
    if (typeof window === 'undefined' || !visible || !floatingRef.current) return;
    const el = floatingRef.current;
    const syncHeight = () => {
      if (el && visible) {
        document.documentElement.style.setProperty(
          '--sb-floating-subnav-height',
          `${el.offsetHeight}px`
        );
      }
    };
    syncHeight();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(syncHeight);
      ro.observe(el);
      return () => ro.disconnect();
    }
    return undefined;
  }, [visible]);

  const floatingBar = (
    <div
      ref={floatingRef}
      role="region"
      aria-label={ariaLabel}
      aria-hidden={!visible}
      data-floating-visible={visible ? 'true' : 'false'}
      onFocusCapture={() => setFloatingFocusWithin(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setFloatingFocusWithin(false);
        }
      }}
      className={`fixed left-0 right-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 shadow-md backdrop-blur-md transition-[opacity,transform,visibility] duration-200 ${
        visible
          ? 'visible pointer-events-auto translate-y-0 opacity-100'
          : 'invisible pointer-events-none -translate-y-2 opacity-0'
      }`}
      style={{ top: 'var(--sb-header-height, 64px)' }}
    >
      <div className="mx-auto max-w-7xl px-4 py-2 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-3">
          {sectionLabel && (
            <span className="hidden shrink-0 border-r border-[var(--border-hairline)] pr-3 text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--brand-primary-ink)] md:inline-block">
              {sectionLabel}
            </span>
          )}

          <div className="min-w-0 flex-1">{renderContent('floating', helpers)}</div>

          {showBackToTop && (
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5 text-[11px] font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]"
              style={{ borderRadius: 'var(--radius-button)' }}
              aria-label="Scroll back to top"
              title="Back to top"
            >
              <ArrowUp className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Top</span>
            </button>
          )}
        </div>

        {floatingSecondaryContent && (
          <div className="mt-1.5 hidden border-t border-[var(--border-hairline)]/80 pt-1.5 sm:block">
            {floatingSecondaryContent}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <div ref={inlineContainerRef} className={inlineClassName}>
        {renderContent('inline', helpers)}
      </div>

      {typeof document !== 'undefined' ? createPortal(floatingBar, document.body) : floatingBar}
    </>
  );
};
