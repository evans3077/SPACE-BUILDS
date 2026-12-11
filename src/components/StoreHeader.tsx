import React from 'react';
import { ChevronDown, Menu, ShoppingBag, X } from 'lucide-react';
import type { CategorySummary, StoreProfile } from '../types';

export interface StoreHeaderProps {
  storeProfile: StoreProfile;
  currentPath: string;
  bagCount: number;
  categories?: CategorySummary[];
  onNavigate: (path: string) => void;
  onOpenCart: () => void;
}

export const StoreHeader: React.FC<StoreHeaderProps> = ({
  storeProfile,
  currentPath,
  bagCount,
  categories = [],
  onNavigate,
  onOpenCart,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [shopDropdownOpen, setShopDropdownOpen] = React.useState(false);
  const [mobileShopOpen, setMobileShopOpen] = React.useState(false);
  const shopDropdownRef = React.useRef<HTMLDivElement | null>(null);
  const hoverCloseTimer = React.useRef<number | null>(null);
  const lastHoverOpenAtRef = React.useRef<number>(0);

  const navLinks = [
    { label: 'Builds', path: '/' },
    { label: 'Shop', path: '/shop' },
    { label: 'Community', path: '/community' },
    { label: 'Track', path: '/track' },
    { label: 'Account', path: '/account' },
    { label: 'Admin', path: '/admin' },
  ];

  const handleNav = (path: string) => {
    setMobileMenuOpen(false);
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
        setMobileMenuOpen(false);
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
    };
  }, []);

  const openShopDropdown = () => {
    if (hoverCloseTimer.current) {
      window.clearTimeout(hoverCloseTimer.current);
      hoverCloseTimer.current = null;
    }
    lastHoverOpenAtRef.current = Date.now();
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

  const handleShopTriggerClick = () => {
    if (Date.now() - lastHoverOpenAtRef.current < 450) {
      setShopDropdownOpen(true);
      return;
    }
    setShopDropdownOpen((prev) => !prev);
  };

  const isShopActive =
    currentPath === '/shop' ||
    currentPath.startsWith('/shop/') ||
    currentPath.startsWith('/categories/') ||
    currentPath.startsWith('/products/');

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Left Zone: Store Identity */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleNav('/');
          }}
          className="font-display shrink-0 whitespace-nowrap text-base font-bold tracking-tight text-[var(--text-primary)] transition-opacity hover:opacity-75 sm:text-lg"
        >
          {storeProfile.storeName}
        </a>

        {/* Center Zone: Clean Single-Line Navigation */}
        <nav className="hidden items-center gap-5 md:flex lg:gap-7" aria-label="Primary Navigation">
          {navLinks.map((link) => {
            if (link.path === '/shop') {
              return (
                <div
                  key={link.path}
                  ref={shopDropdownRef}
                  className="relative"
                  onMouseEnter={openShopDropdown}
                  onMouseLeave={scheduleCloseShopDropdown}
                >
                  <button
                    type="button"
                    onClick={handleShopTriggerClick}
                    aria-expanded={shopDropdownOpen}
                    aria-haspopup="menu"
                    className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap py-1 text-sm font-medium transition-colors duration-150 ${
                      isShopActive
                        ? 'font-semibold text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>Shop</span>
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
                        <span>All Hardware</span>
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
                className={`shrink-0 whitespace-nowrap py-1 text-sm font-medium transition-colors duration-150 ${
                  isActive
                    ? 'font-semibold text-[var(--text-primary)] underline decoration-[var(--brand-primary)] decoration-2 underline-offset-8'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {link.label}
              </a>
            );
          })}
        </nav>

        {/* Right Zone: Quiet Primary Bag Action + Mobile Menu Trigger */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap px-3.5 text-xs font-semibold transition-transform duration-150 active:scale-[0.98] sm:h-10 sm:px-4 sm:text-sm"
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--on-primary)',
              borderRadius: 'var(--radius-button)',
            }}
            aria-label={`Open shopping bag with ${bagCount} items`}
          >
            <ShoppingBag className="h-4 w-4 shrink-0" strokeWidth={2} />
            <span className="tabular-nums">Bag ({bagCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center text-[var(--text-primary)] transition-opacity hover:opacity-75 md:hidden"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Nav */}
      {mobileMenuOpen && (
        <nav
          className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 md:hidden"
          aria-label="Mobile Navigation"
        >
          <div className="flex flex-col gap-1">
            {navLinks.map((link) => {
              if (link.path === '/shop') {
                return (
                  <div key={link.path} className="flex flex-col">
                    <button
                      type="button"
                      onClick={() => setMobileShopOpen((prev) => !prev)}
                      aria-expanded={mobileShopOpen}
                      className={`flex min-h-[44px] items-center justify-between px-3 text-sm font-medium ${
                        isShopActive
                          ? 'bg-[var(--bg-surface-muted)] text-[var(--brand-primary-ink)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                      style={{ borderRadius: 'var(--radius-button)' }}
                    >
                      <span>Shop</span>
                      <ChevronDown
                        className={`h-4 w-4 transition-transform duration-150 ${
                          mobileShopOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {mobileShopOpen && (
                      <div className="ml-3 mt-1 flex flex-col gap-0.5 border-l border-[var(--border-hairline)] pl-3">
                        <button
                          type="button"
                          onClick={() => handleNav('/shop')}
                          className="flex min-h-[44px] items-center text-left text-xs font-semibold text-[var(--text-primary)]"
                        >
                          All Hardware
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
          </div>
        </nav>
      )}
    </header>
  );
};
