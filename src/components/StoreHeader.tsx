import React from 'react';
import { ChevronDown, Menu, Search, ShoppingBag, X } from 'lucide-react';
import { storeConfig } from '../config/store.config';
import type { StorefrontLayoutVariant } from '../theme';
import type { CategorySummary, CurrencyCode, CurrencyConfig, StoreProfile } from '../types';
import { useFocusTrap } from './AccessibleModal';

export interface StoreHeaderProps {
  storeProfile: StoreProfile;
  currentPath: string;
  bagCount: number;
  categories?: CategorySummary[];
  currencies?: CurrencyConfig[];
  selectedCurrency?: CurrencyCode;
  onSelectCurrency?: (code: CurrencyCode) => void;
  layoutVariant?: StorefrontLayoutVariant;
  onNavigate: (path: string) => void;
  onOpenCart: () => void;
}

export const StoreHeader: React.FC<StoreHeaderProps> = ({
  storeProfile,
  currentPath,
  bagCount,
  categories = [],
  currencies = [],
  selectedCurrency,
  onSelectCurrency,
  layoutVariant = 'command-deck',
  onNavigate,
  onOpenCart,
}) => {
  const activeCurrencies = React.useMemo(
    () => (currencies.some((c) => c.isActive) ? currencies.filter((c) => c.isActive) : currencies),
    [currencies]
  );
  const showCurrencySwitcher =
    storeConfig.features.enableMultiCurrency &&
    activeCurrencies.length > 1 &&
    Boolean(selectedCurrency) &&
    Boolean(onSelectCurrency);
  const [mobileMenuMounted, setMobileMenuMounted] = React.useState(false);
  const [mobileMenuClosing, setMobileMenuClosing] = React.useState(false);
  const [shopDropdownOpen, setShopDropdownOpen] = React.useState(false);
  const [mobileShopOpen, setMobileShopOpen] = React.useState(false);
  const shopDropdownRef = React.useRef<HTMLDivElement | null>(null);
  const topBarRef = React.useRef<HTMLDivElement | null>(null);
  const headerRef = React.useRef<HTMLElement | null>(null);
  const hoverCloseTimer = React.useRef<number | null>(null);
  const mobileMenuPanelRef = React.useRef<HTMLDivElement | null>(null);
  const mobileMenuCloseTimerRef = React.useRef<number | null>(null);

  const openMobileMenu = React.useCallback(() => {
    if (mobileMenuCloseTimerRef.current) {
      window.clearTimeout(mobileMenuCloseTimerRef.current);
      mobileMenuCloseTimerRef.current = null;
    }
    setMobileMenuClosing(false);
    setMobileMenuMounted(true);
  }, []);

  const finishCloseMobileMenu = React.useCallback(() => {
    if (mobileMenuCloseTimerRef.current) {
      window.clearTimeout(mobileMenuCloseTimerRef.current);
      mobileMenuCloseTimerRef.current = null;
    }
    setMobileMenuMounted(false);
    setMobileMenuClosing(false);
  }, []);

  const closeMobileMenu = React.useCallback(() => {
    if (!mobileMenuMounted || mobileMenuClosing) return;
    setMobileMenuClosing(true);
    mobileMenuCloseTimerRef.current = window.setTimeout(() => {
      finishCloseMobileMenu();
    }, 380);
  }, [finishCloseMobileMenu, mobileMenuClosing, mobileMenuMounted]);

  useFocusTrap({
    isOpen: mobileMenuMounted,
    containerRef: mobileMenuPanelRef,
    onClose: closeMobileMenu,
  });

  React.useEffect(() => {
    if (typeof window === 'undefined' || !topBarRef.current) return;
    const el = topBarRef.current;
    const syncHeight = () => {
      const headerEl = headerRef.current;
      const computed = headerEl ? window.getComputedStyle(headerEl) : null;
      const borderTop = computed ? Number.parseFloat(computed.borderTopWidth) || 0 : 0;
      const borderBottom = computed ? Number.parseFloat(computed.borderBottomWidth) || 0 : 0;
      const heightPx = `${Math.round(el.offsetHeight + borderTop + borderBottom)}px`;
      document.documentElement.style.setProperty('--header-height', heightPx);
      document.documentElement.style.setProperty('--sb-header-height', heightPx);
    };
    syncHeight();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(syncHeight);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', syncHeight, { passive: true });
    return () => window.removeEventListener('resize', syncHeight);
  }, [layoutVariant]);

  const navLinks = React.useMemo(
    () =>
      storeConfig.navigation.links.filter((link) => {
        if (link.path === '/community' && !storeConfig.features.enableCommunityGallery) return false;
        if (link.path === '/track' && !storeConfig.features.enableTrackOrder) return false;
        return true;
      }),
    []
  );

  const handleNav = (path: string) => {
    closeMobileMenu();
    setShopDropdownOpen(false);
    onNavigate(path);
  };

  React.useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (shopDropdownRef.current && !shopDropdownRef.current.contains(e.target as Node)) {
        setShopDropdownOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShopDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      if (hoverCloseTimer.current) {
        window.clearTimeout(hoverCloseTimer.current);
      }
      if (mobileMenuCloseTimerRef.current) {
        window.clearTimeout(mobileMenuCloseTimerRef.current);
      }
    };
  }, []);

  const openShopDropdown = () => {
    if (hoverCloseTimer.current) {
      window.clearTimeout(hoverCloseTimer.current);
      hoverCloseTimer.current = null;
    }
    setShopDropdownOpen(true);
  };

  const scheduleCloseShopDropdown = () => {
    if (hoverCloseTimer.current) {
      window.clearTimeout(hoverCloseTimer.current);
    }
    hoverCloseTimer.current = window.setTimeout(() => {
      setShopDropdownOpen(false);
    }, 150);
  };

  const isShopActive =
    currentPath === '/shop' ||
    currentPath.startsWith('/shop/') ||
    currentPath.startsWith('/categories/') ||
    currentPath.startsWith('/products/');

  const headerBorderClass =
    layoutVariant === 'performance-lab'
      ? 'border-t-2 border-t-[var(--brand-primary)] border-b border-[var(--border-hairline)]'
      : layoutVariant === 'blueprint-grid'
        ? 'border-b-2 border-[var(--border-hairline)]'
        : 'border-b border-[var(--border-hairline)]';

  const headerHeightClass =
    layoutVariant === 'express-mobile'
      ? 'h-14'
      : layoutVariant === 'editorial-gallery'
        ? 'h-16 sm:h-[72px]'
        : 'h-16';

  const isMobileMenuOpen = mobileMenuMounted && !mobileMenuClosing;

  return (
    <>
      <header ref={headerRef} className={`sticky top-0 z-40 ${headerBorderClass} bg-[var(--bg-surface)]/95 backdrop-blur-md`}>
        <div ref={topBarRef} className={`mx-auto flex ${headerHeightClass} max-w-7xl items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6 lg:px-8`}>
        {/* Left Zone: Store Identity (Theme-Differentiated Chrome) */}
        <div className="flex min-w-0 items-center gap-3">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              handleNav('/');
            }}
            className={`font-display shrink-0 whitespace-nowrap font-bold tracking-tight text-[var(--text-primary)] transition-opacity hover:opacity-75 ${
              layoutVariant === 'editorial-gallery'
                ? 'text-lg tracking-[-0.03em] sm:text-xl'
                : layoutVariant === 'performance-lab'
                  ? 'text-base uppercase tracking-[0.04em] sm:text-lg'
                  : 'text-base sm:text-lg'
            }`}
          >
            {storeProfile.storeName}
          </a>

          {layoutVariant === 'command-deck' && (
            <span
              className="font-mono-num hidden border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-secondary)] lg:inline-flex"
              style={{ borderRadius: 'var(--radius-badge)' }}
            >
              DECK // LIVE
            </span>
          )}
          {layoutVariant === 'blueprint-grid' && (
            <span className="font-mono-num hidden border-l border-[var(--border-hairline)] pl-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--brand-primary-ink)] lg:inline-flex">
              SYS // SCHEMATIC
            </span>
          )}
        </div>

        {/* Center Zone: Single-Line Navigation Adapted to Layout Variant */}
        <nav
          className={`hidden items-center md:flex ${
            layoutVariant === 'editorial-gallery'
              ? 'gap-7 lg:gap-9'
              : layoutVariant === 'express-mobile'
                ? 'gap-4 lg:gap-5'
                : 'gap-5 lg:gap-7'
          }`}
          aria-label="Primary Navigation"
        >
          {navLinks.map((link, navIndex) => {
            const blueprintPrefix =
              layoutVariant === 'blueprint-grid' ? `${String(navIndex + 1).padStart(2, '0')}/ ` : '';

            if (link.path === '/shop') {
              return (
                <div
                  key={link.path}
                  ref={shopDropdownRef}
                  className="relative flex items-center gap-0.5"
                  onMouseEnter={openShopDropdown}
                  onMouseLeave={scheduleCloseShopDropdown}
                >
                  <a
                    href="/shop"
                    onClick={(e) => {
                      e.preventDefault();
                      handleNav('/shop');
                    }}
                    className={`inline-flex shrink-0 items-center whitespace-nowrap transition-colors duration-150 ${
                      layoutVariant === 'performance-lab'
                        ? 'py-1 text-xs font-bold uppercase tracking-[0.08em]'
                        : layoutVariant === 'creator-workspace'
                          ? `px-3 py-1.5 text-sm font-medium ${isShopActive ? 'bg-[var(--surface-tint)] text-[var(--on-surface-tint)]' : ''}`
                          : 'py-1 text-sm font-medium'
                    } ${
                      isShopActive
                        ? layoutVariant === 'creator-workspace'
                          ? 'font-semibold'
                          : 'font-semibold text-[var(--text-primary)] underline decoration-[var(--brand-primary)] decoration-2 underline-offset-8'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                    style={
                      layoutVariant === 'creator-workspace'
                        ? { borderRadius: 'var(--radius-button)' }
                        : undefined
                    }
                  >
                    {blueprintPrefix && (
                      <span className="font-mono-num text-[11px] text-[var(--brand-primary-ink)]">
                        {blueprintPrefix}
                      </span>
                    )}
                    <span>Shop</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setShopDropdownOpen((prev) => !prev)}
                    aria-expanded={shopDropdownOpen}
                    aria-haspopup="menu"
                    aria-label="Toggle Shop categories menu"
                    className={`inline-flex h-6 w-5 items-center justify-center transition-colors duration-150 ${
                      isShopActive
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform duration-150 ${
                        shopDropdownOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {shopDropdownOpen && (
                    <div
                      role="menu"
                      aria-label="Shop categories and filters"
                      className="sb-panel-reveal absolute left-0 top-full z-50 mt-3 w-72 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2 shadow-xl"
                      style={{ borderRadius: 'var(--radius-card)' }}
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleNav('/shop')}
                        className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-muted)]"
                        style={{ borderRadius: 'var(--radius-button)' }}
                      >
                        <span>{storeConfig.terminology.allItemsLabel}</span>
                        <span className="font-mono-num text-[var(--text-secondary)]">Catalog</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => handleNav('/shop?deals=true')}
                        className="flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold transition-colors hover:bg-[var(--bg-surface-muted)]"
                        style={{ borderRadius: 'var(--radius-button)', color: 'var(--status-sale-ink)' }}
                      >
                        <span>Storefront Sales</span>
                        <span className="text-[11px] font-medium">Active deals</span>
                      </button>

                      {categories.length > 0 && (
                        <div className="my-1.5 border-t border-[var(--border-hairline)] pt-1.5">
                          {categories.map((cat) => (
                            <button
                              key={cat.slug}
                              type="button"
                              role="menuitem"
                              onClick={() => handleNav(`/categories/${cat.slug}`)}
                              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-muted)] hover:text-[var(--brand-primary-ink)]"
                              style={{ borderRadius: 'var(--radius-button)' }}
                            >
                              <span className="truncate">{cat.name}</span>
                              <span className="font-mono-num shrink-0 text-[11px] text-[var(--text-secondary)]">
                                {cat.productCount}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            }

            const isActive =
              link.path === '/'
                ? currentPath === '/' || currentPath.startsWith('/builds/')
                : currentPath === link.path || currentPath.startsWith(`${link.path}/`);

            return (
              <a
                key={link.path}
                href={link.path}
                onClick={(e) => {
                  e.preventDefault();
                  handleNav(link.path);
                }}
                className={`shrink-0 whitespace-nowrap transition-colors duration-150 ${
                  layoutVariant === 'performance-lab'
                    ? 'py-1 text-xs font-bold uppercase tracking-[0.08em]'
                    : layoutVariant === 'creator-workspace'
                      ? `px-3 py-1.5 text-sm font-medium ${isActive ? 'bg-[var(--surface-tint)] text-[var(--on-surface-tint)]' : ''}`
                      : 'py-1 text-sm font-medium'
                } ${
                  isActive
                    ? layoutVariant === 'creator-workspace'
                      ? 'font-semibold'
                      : 'font-semibold text-[var(--text-primary)] underline decoration-[var(--brand-primary)] decoration-2 underline-offset-8'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
                style={
                  layoutVariant === 'creator-workspace'
                    ? { borderRadius: 'var(--radius-button)' }
                    : undefined
                }
              >
                {blueprintPrefix && (
                  <span className="font-mono-num text-[11px] text-[var(--brand-primary-ink)]">
                    {blueprintPrefix}
                  </span>
                )}
                {link.label}
              </a>
            );
          })}
        </nav>

        {/* Right Zone: Currency Switcher + Express Shortcut + Bag Action + Mobile Menu Trigger */}
        <div className="flex shrink-0 items-center gap-2">
          {showCurrencySwitcher && (
            <select
              value={selectedCurrency}
              onChange={(e) => onSelectCurrency?.(e.target.value as CurrencyCode)}
              aria-label="Storefront currency"
              className="font-mono-num hidden h-10 cursor-pointer border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5 text-xs font-semibold text-[var(--text-primary)] outline-none transition-colors hover:border-[var(--brand-primary)] focus:border-[var(--brand-primary)] md:inline-flex"
              style={{ borderRadius: 'var(--radius-button)' }}
            >
              {activeCurrencies.map((cur) => (
                <option key={cur.code} value={cur.code}>
                  {cur.code} ({cur.symbol})
                </option>
              ))}
            </select>
          )}

          {layoutVariant === 'express-mobile' && (
            <button
              type="button"
              onClick={() => handleNav('/shop')}
              className="inline-flex h-10 w-10 items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)] sm:w-auto sm:gap-1.5 sm:px-3"
              style={{ borderRadius: 'var(--radius-button)' }}
              aria-label="Browse quick catalog"
            >
              <Search className="h-4 w-4 shrink-0" />
              <span className="hidden text-xs font-semibold sm:inline">Catalog</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenCart}
            className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap px-3.5 text-xs font-semibold transition-transform duration-150 active:scale-[0.98] sm:px-4 sm:text-sm ${
              layoutVariant === 'express-mobile' ? 'h-10' : 'h-10'
            }`}
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--on-primary)',
              borderRadius: 'var(--radius-button)',
            }}
            aria-label={`Open ${storeConfig.terminology.bagLabel.toLowerCase()} with ${bagCount} items`}
          >
            <ShoppingBag className="h-4 w-4 shrink-0" strokeWidth={2} />
            <span className="tabular-nums">{storeConfig.terminology.bagLabel} ({bagCount})</span>
          </button>

          <button
            type="button"
            onClick={() => (isMobileMenuOpen ? closeMobileMenu() : openMobileMenu())}
            className="inline-flex h-11 w-11 items-center justify-center text-[var(--text-primary)] transition-opacity hover:opacity-75 md:hidden"
            aria-label="Toggle navigation menu"
            aria-expanded={isMobileMenuOpen}
            aria-controls="mobile-navigation-drawer"
          >
            {isMobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
    </header>

      {/* Mobile Slide-Over Navigation Drawer (rendered outside backdrop-blur header) */}
      {mobileMenuMounted && (
        <div
          id="mobile-navigation-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Navigation"
          className="fixed inset-0 z-50 flex justify-end md:hidden"
        >
          <div
            className={`fixed inset-0 bg-slate-950/60 backdrop-blur-xs ${
              mobileMenuClosing ? 'sb-backdrop-out' : 'sb-backdrop-in'
            }`}
            onClick={closeMobileMenu}
            aria-hidden="true"
          />

          <div
            ref={mobileMenuPanelRef}
            onAnimationEnd={(e) => {
              if (e.target === e.currentTarget && mobileMenuClosing) {
                finishCloseMobileMenu();
              }
            }}
            className={`relative z-10 flex h-full w-full max-w-[340px] flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl ${
              mobileMenuClosing ? 'sb-drawer-out' : 'sb-drawer-in'
            }`}
          >
            <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4 py-3.5">
              <div className="min-w-0">
                <p className="font-display truncate text-base font-bold text-[var(--text-primary)]">
                  {storeProfile.storeName}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Storefront Navigation
                </p>
              </div>
              <button
                type="button"
                onClick={closeMobileMenu}
                aria-label="Close navigation menu"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center border border-[var(--border-hairline)] text-[var(--text-secondary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]"
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-4 py-3" aria-label="Mobile Navigation">
              <div className="flex flex-col gap-1">
                {navLinks.map((link) => {
                  if (link.path === '/shop') {
                    return (
                      <div key={link.path} className="flex flex-col">
                        <div
                          className={`flex items-center justify-between gap-1 ${
                            isShopActive
                              ? 'bg-[var(--bg-surface-muted)] text-[var(--brand-primary-ink)]'
                              : 'text-[var(--text-primary)]'
                          }`}
                          style={{ borderRadius: 'var(--radius-button)' }}
                        >
                          <a
                            href="/shop"
                            onClick={(e) => {
                              e.preventDefault();
                              handleNav('/shop');
                            }}
                            className="flex min-h-[44px] flex-1 items-center px-3 text-sm font-medium"
                          >
                            Shop
                          </a>
                          <button
                            type="button"
                            onClick={() => setMobileShopOpen((prev) => !prev)}
                            aria-expanded={mobileShopOpen}
                            aria-label="Toggle Shop categories"
                            className="inline-flex h-11 w-11 shrink-0 items-center justify-center"
                          >
                            <ChevronDown
                              className={`h-4 w-4 transition-transform duration-200 ${
                                mobileShopOpen ? 'rotate-180' : ''
                              }`}
                            />
                          </button>
                        </div>

                        <div
                          className="sb-accordion-grid"
                          data-open={mobileShopOpen ? 'true' : 'false'}
                          aria-hidden={!mobileShopOpen}
                          inert={!mobileShopOpen}
                        >
                          <div className="sb-accordion-inner">
                            <div className="ml-3 mt-1 flex flex-col gap-0.5 border-l border-[var(--border-hairline)] pl-3">
                              <button
                                type="button"
                                onClick={() => handleNav('/shop')}
                                className="flex min-h-[44px] items-center text-left text-xs font-semibold text-[var(--text-primary)]"
                              >
                                {storeConfig.terminology.allItemsLabel}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleNav('/shop?deals=true')}
                                className="flex min-h-[44px] items-center text-left text-xs font-semibold"
                                style={{ color: 'var(--status-sale-ink)' }}
                              >
                                Storefront Sales
                              </button>
                              {categories.map((cat) => (
                                <button
                                  key={cat.slug}
                                  type="button"
                                  onClick={() => handleNav(`/categories/${cat.slug}`)}
                                  className="flex min-h-[44px] items-center justify-between text-left text-xs text-[var(--text-secondary)]"
                                >
                                  <span>{cat.name}</span>
                                  <span className="font-mono-num">{cat.productCount}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  }

                  const isActive =
                    link.path === '/'
                      ? currentPath === '/' || currentPath.startsWith('/builds/')
                      : currentPath === link.path || currentPath.startsWith(`${link.path}/`);

                  return (
                    <a
                      key={link.path}
                      href={link.path}
                      onClick={(e) => {
                        e.preventDefault();
                        handleNav(link.path);
                      }}
                      className={`flex min-h-[44px] items-center px-3 text-sm font-medium ${
                        isActive
                          ? 'bg-[var(--bg-surface-muted)] text-[var(--brand-primary-ink)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                      style={{ borderRadius: 'var(--radius-button)' }}
                    >
                      {link.label}
                    </a>
                  );
                })}

                {showCurrencySwitcher && (
                  <div className="mt-3 flex items-center justify-between gap-3 border-t border-[var(--border-hairline)] px-3 pt-3">
                    <label htmlFor="mobile-header-currency" className="text-xs font-semibold text-[var(--text-secondary)]">
                      Currency
                    </label>
                    <select
                      id="mobile-header-currency"
                      value={selectedCurrency}
                      onChange={(e) => onSelectCurrency?.(e.target.value as CurrencyCode)}
                      className="font-mono-num min-h-[44px] flex-1 max-w-[200px] border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs font-semibold text-[var(--text-primary)]"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    >
                      {activeCurrencies.map((cur) => (
                        <option key={cur.code} value={cur.code}>
                          {cur.code} ({cur.symbol}) · {cur.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </nav>

            <div className="sb-safe-bottom border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 pt-3">
              <button
                type="button"
                onClick={() => {
                  finishCloseMobileMenu();
                  onOpenCart();
                }}
                className="inline-flex h-11 w-full items-center justify-center gap-2 text-sm font-semibold transition-opacity hover:opacity-90"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--on-primary)',
                  borderRadius: 'var(--radius-button)',
                }}
              >
                <ShoppingBag className="h-4 w-4 shrink-0" />
                <span className="tabular-nums">
                  Open {storeConfig.terminology.bagLabel} ({bagCount})
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
