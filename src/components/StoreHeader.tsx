import React from 'react';
import { ShoppingBag, Menu, X } from 'lucide-react';
import type { StoreProfile } from '../types';

export interface StoreHeaderProps {
  storeProfile: StoreProfile;
  currentPath: string;
  bagCount: number;
  onNavigate: (path: string) => void;
  onOpenCart: () => void;
}

export const StoreHeader: React.FC<StoreHeaderProps> = ({
  storeProfile,
  currentPath,
  bagCount,
  onNavigate,
  onOpenCart,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  const navLinks = [
    { label: 'Builds', path: '/' },
    { label: 'Shop', path: '/shop' },
    { label: 'Track', path: '/track' },
    { label: 'Account', path: '/account' },
    { label: 'Admin', path: '/admin' },
  ];

  const handleNav = (path: string) => {
    setMobileMenuOpen(false);
    onNavigate(path);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Left Zone: Single-element Store Name */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleNav('/');
          }}
          className="font-display shrink-0 whitespace-nowrap text-lg font-bold tracking-tight text-[var(--text-primary)] hover:opacity-85"
        >
          {storeProfile.storeName}
        </a>

        {/* Center Zone: Single-line Navigation */}
        <nav className="hidden items-center gap-6 md:flex" aria-label="Primary Navigation">
          {navLinks.map((link) => {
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
                className={`shrink-0 whitespace-nowrap text-sm font-medium underline-offset-4 transition-colors hover:underline ${
                  isActive
                    ? 'text-[var(--brand-primary)] underline'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {link.label}
              </a>
            );
          })}
        </nav>

        {/* Right Zone: Single Primary Action + Mobile Menu Trigger */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex h-10 items-center gap-2 whitespace-nowrap px-4 text-sm font-semibold transition-transform active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--on-primary)',
              borderRadius: 'var(--radius-button)',
            }}
            aria-label={`Open shopping bag with ${bagCount} items`}
          >
            <ShoppingBag className="h-4 w-4" strokeWidth={2} />
            <span className="tabular-nums">Bag ({bagCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center border border-[var(--border-hairline)] text-[var(--text-primary)] md:hidden"
            style={{ borderRadius: 'var(--radius-button)' }}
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
                      ? 'bg-[var(--bg-surface-muted)] text-[var(--brand-primary)]'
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
