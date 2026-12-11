import React from 'react';
import { ArrowUp } from 'lucide-react';

interface ScrollRevealSubnavProps {
  ariaLabel: string;
  sectionLabel?: string;
  renderContent: (mode: 'inline' | 'floating') => React.ReactNode;
  inlineClassName?: string;
  showBackToTop?: boolean;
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

/**
 * Renders a page's secondary menu inline in natural document flow and
 * automatically reveals a compact sticky bar right beneath the main StoreHeader
 * whenever the user scrolls upward while below the inline menu.
 */
export const ScrollRevealSubnav: React.FC<ScrollRevealSubnavProps> = ({
  ariaLabel,
  sectionLabel,
  renderContent,
  inlineClassName = '',
  showBackToTop = true,
}) => {
  const inlineContainerRef = React.useRef<HTMLDivElement | null>(null);
  const lastScrollYRef = React.useRef<number>(0);
  const [pastInlineMenu, setPastInlineMenu] = React.useState(false);
  const [scrollingUp, setScrollingUp] = React.useState(false);
  const [floatingFocusWithin, setFloatingFocusWithin] = React.useState(false);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    lastScrollYRef.current = window.scrollY;

    const evaluate = () => {
      const currentY = window.scrollY;
      const delta = currentY - lastScrollYRef.current;

      const el = inlineContainerRef.current;
      const headerHeight = readHeaderHeightPx();
      const passed = el ? el.getBoundingClientRect().bottom <= headerHeight + 4 : false;
      setPastInlineMenu(passed);

      if (!passed || currentY <= 24) {
        setScrollingUp(false);
      } else if (delta < -6) {
        setScrollingUp(true);
      } else if (delta > 8) {
        setScrollingUp(false);
      }

      if (Math.abs(delta) > 3) {
        lastScrollYRef.current = currentY;
      }
    };

    evaluate();
    window.addEventListener('scroll', evaluate, { passive: true });
    window.addEventListener('resize', evaluate, { passive: true });
    return () => {
      window.removeEventListener('scroll', evaluate);
      window.removeEventListener('resize', evaluate);
    };
  }, []);

  const visible = pastInlineMenu && (scrollingUp || floatingFocusWithin);

  return (
    <>
      <div ref={inlineContainerRef} className={inlineClassName}>
        {renderContent('inline')}
      </div>

      <div
        role="region"
        aria-label={ariaLabel}
        aria-hidden={!visible}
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
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2 sm:px-6 lg:px-8">
          {sectionLabel && (
            <span className="hidden shrink-0 border-r border-[var(--border-hairline)] pr-3 text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--brand-primary-ink)] md:inline-block">
              {sectionLabel}
            </span>
          )}

          <div className="min-w-0 flex-1">{renderContent('floating')}</div>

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
      </div>
    </>
  );
};
