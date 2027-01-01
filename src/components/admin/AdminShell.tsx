import React from 'react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  ChevronDown,
  ExternalLink,
  Eye,
  FileText,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Moon,
  Package,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Rocket,
  Search,
  Settings,
  Share2,
  Sliders,
  Store,
  Sun,
  X,
} from 'lucide-react';
import type { Order, Product, StoreProfile } from '../../types';
import type { AdminAlertItem } from '../../lib/adminAnalytics';
import { useFocusTrap } from '../AccessibleModal';
import type { AdminTab } from './types';

interface NavGroup {
  label: string;
  items: Array<{
    id: AdminTab;
    label: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    badge?: number;
  }>;
}

export interface AdminShellProps {
  storeProfile: StoreProfile;
  activeTab: AdminTab;
  isDemoMode: boolean;
  orders: Order[];
  products: Product[];
  faqsCount: number;
  alerts: AdminAlertItem[];
  onSelectTab: (tab: AdminTab, options?: { productSearch?: string }) => void;
  onNavigateStorefront: () => void;
  onSignOut: () => void;
  onEnterOwnerLogin?: () => void;
  toast?: string;
  errorBanner?: string;
  onDismissError?: () => void;
  children: React.ReactNode;
}

export const AdminShell: React.FC<AdminShellProps> = ({
  storeProfile,
  activeTab,
  isDemoMode,
  orders,
  products,
  faqsCount,
  alerts,
  onSelectTab,
  onNavigateStorefront,
  onSignOut,
  onEnterOwnerLogin,
  toast,
  errorBanner,
  onDismissError,
  children,
}) => {
  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = React.useState(false);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [alertsOpen, setAlertsOpen] = React.useState(false);
  const [profileOpen, setProfileOpen] = React.useState(false);
  const [adminMode, setAdminMode] = React.useState<'auto' | 'light' | 'dark'>(() => {
    if (typeof window === 'undefined') return 'auto';
    const saved = window.localStorage.getItem('sb_admin_color_mode');
    return saved === 'light' || saved === 'dark' ? saved : 'auto';
  });

  const handleToggleAdminMode = () => {
    setAdminMode((prev) => {
      const resolvedDark =
        prev === 'dark' ||
        (prev === 'auto' &&
          typeof document !== 'undefined' &&
          document.documentElement.classList.contains('dark'));
      const next = resolvedDark ? 'light' : 'dark';
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('sb_admin_color_mode', next);
      }
      return next;
    });
  };

  const isExplicitDark = adminMode === 'dark';

  const searchInputRef = React.useRef<HTMLInputElement | null>(null);
  const searchBoxRef = React.useRef<HTMLDivElement | null>(null);
  const alertsRef = React.useRef<HTMLDivElement | null>(null);
  const profileRef = React.useRef<HTMLDivElement | null>(null);
  const mobileDrawerRef = React.useRef<HTMLDivElement | null>(null);

  useFocusTrap({
    isOpen: mobileDrawerOpen,
    containerRef: mobileDrawerRef,
    onClose: () => setMobileDrawerOpen(false),
  });

  // Only real sections that exist in Space Builds
  const navGroups: NavGroup[] = React.useMemo(
    () => [
      {
        label: 'Menu',
        items: [
          { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
          { id: 'orders', label: 'Orders', icon: Package, badge: orders.length },
          { id: 'catalog', label: 'Catalog & CSV', icon: Sliders, badge: products.length },
          { id: 'builds', label: 'Builds & Rules', icon: Layers },
          { id: 'media', label: 'Media Library', icon: ImageIcon },
        ],
      },
      {
        label: 'Store',
        items: [
          { id: 'setup', label: 'Setup Wizard', icon: Rocket },
          { id: 'colors', label: 'Themes & Colors', icon: Palette },
          { id: 'store', label: 'Store & Socials', icon: Store },
          { id: 'marketing', label: 'Promos & Refs', icon: Share2 },
          { id: 'faqs', label: 'FAQs', icon: HelpCircle, badge: faqsCount },
          { id: 'legal', label: 'Legal Pages', icon: FileText },
        ],
      },
      {
        label: 'System',
        items: [
          { id: 'diagnostics', label: 'Emails & Webhooks', icon: Mail },
          { id: 'guide', label: 'Guide', icon: BookOpen },
        ],
      },
    ],
    [orders.length, products.length, faqsCount]
  );

  const flatNavItems = React.useMemo(
    () => navGroups.flatMap((g) => g.items),
    [navGroups]
  );

  // Keyboard shortcut Cmd/Ctrl+K to focus command search
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setAlertsOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Outside click closes popovers
  React.useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchBoxRef.current && !searchBoxRef.current.contains(target)) setSearchOpen(false);
      if (alertsRef.current && !alertsRef.current.contains(target)) setAlertsOpen(false);
      if (profileRef.current && !profileRef.current.contains(target)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, []);

  const commandResults = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matchedTabs = flatNavItems
      .filter((item) => !q || item.label.toLowerCase().includes(q) || item.id.includes(q))
      .slice(0, 6);
    const matchedProducts = q
      ? products
          .filter(
            (p) =>
              p.name.toLowerCase().includes(q) ||
              p.sku.toLowerCase().includes(q) ||
              p.category.toLowerCase().includes(q)
          )
          .slice(0, 4)
      : [];
    const matchedOrders = q
      ? orders
          .filter(
            (o) =>
              o.orderNumber.toLowerCase().includes(q) ||
              o.customerName.toLowerCase().includes(q)
          )
          .slice(0, 3)
      : [];
    return { matchedTabs, matchedProducts, matchedOrders };
  }, [searchQuery, flatNavItems, products, orders]);

  const activeNavLabel =
    flatNavItems.find((item) => item.id === activeTab)?.label || 'Dashboard';

  const handleSelectNav = (tab: AdminTab, options?: { productSearch?: string }) => {
    onSelectTab(tab, options);
    setMobileDrawerOpen(false);
    setSearchOpen(false);
    setAlertsOpen(false);
    setProfileOpen(false);
  };

  const brandInitials = React.useMemo(() => {
    const parts = (storeProfile.storeName || 'SB').trim().split(/\s+/);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return (parts[0] || 'SB').slice(0, 2).toUpperCase();
  }, [storeProfile.storeName]);

  const renderSidebarContent = (collapsed: boolean) => (
    <div className="flex h-full flex-col">
      {/* Brand header */}
      <div className={`flex h-16 shrink-0 items-center border-b border-[var(--border-hairline)] ${collapsed ? 'justify-center px-2' : 'justify-between px-5'}`}>
        <button
          type="button"
          onClick={() => handleSelectNav('overview')}
          className="flex min-w-0 items-center gap-2.5 text-left"
        >
          <span
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold tracking-tight shadow-xs"
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--on-primary)',
            }}
          >
            {brandInitials}
          </span>
          {!collapsed && (
            <span className="min-w-0">
              <span className="font-display block truncate text-[15px] font-bold leading-tight text-[var(--text-primary)]">
                {storeProfile.storeName}
              </span>
              <span className="block text-[11px] font-medium text-[var(--text-secondary)]">
                {isDemoMode ? 'Admin Demo' : 'Admin Console'}
              </span>
            </span>
          )}
        </button>
        {!collapsed && (
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            aria-label="Close admin sidebar"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Grouped nav links */}
      <nav
        aria-label="Admin sidebar navigation"
        className="flex-1 space-y-5 overflow-y-auto px-3 py-5"
      >
        {navGroups.map((group) => (
          <div key={group.label}>
            {!collapsed && (
              <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                {group.label}
              </p>
            )}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      title={collapsed ? item.label : undefined}
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => handleSelectNav(item.id)}
                      className={`group flex w-full items-center rounded-xl text-[13.5px] font-medium transition-colors ${
                        collapsed ? 'justify-center px-0 py-2.5' : 'justify-between px-3 py-2.5'
                      } ${
                        isActive
                          ? 'bg-[var(--surface-tint)] font-semibold text-[var(--brand-primary-ink)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <Icon
                          className={`h-[18px] w-[18px] shrink-0 ${
                            isActive
                              ? 'text-[var(--brand-primary-ink)]'
                              : 'text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]'
                          }`}
                          strokeWidth={isActive ? 2.2 : 1.8}
                        />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </span>
                      {!collapsed && typeof item.badge === 'number' && (
                        <span
                          className={`font-mono-num shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            isActive
                              ? 'bg-[var(--brand-primary)] text-[var(--on-primary)]'
                              : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Bottom Storefront Link */}
      <div className="shrink-0 border-t border-[var(--border-hairline)] p-3">
        <button
          type="button"
          title={collapsed ? 'View Storefront' : undefined}
          onClick={onNavigateStorefront}
          className={`flex w-full items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] py-2.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)] ${
            collapsed ? 'justify-center px-0' : 'justify-center gap-2 px-3'
          }`}
        >
          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[var(--brand-primary-ink)]" />
          {!collapsed && <span>View Storefront</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div
      data-admin-mode={adminMode === 'auto' ? undefined : adminMode}
      className={`flex min-h-screen w-full bg-[var(--bg-canvas)] text-[var(--text-primary)] ${
        isExplicitDark ? 'dark' : ''
      }`}
    >
      {/* Desktop persistent collapsible sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] transition-[width] duration-200 lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col ${
          sidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-[256px]'
        }`}
      >
        {renderSidebarContent(sidebarCollapsed)}
      </aside>

      {/* Mobile slide-over sidebar drawer */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Admin navigation drawer"
        >
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
            aria-hidden="true"
          />
          <div
            ref={mobileDrawerRef}
            className="relative z-10 flex h-full w-[268px] flex-col border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl"
          >
            {renderSidebarContent(false)}
          </div>
        </div>
      )}

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 sm:px-6">
          {/* Left: Collapse / Menu toggle + Command search */}
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarCollapsed((p) => !p)}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)] lg:inline-flex"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open admin navigation menu"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            {/* Command Search */}
            <div ref={searchBoxRef} className="relative w-full max-w-md">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search tabs, SKUs, or orders..."
                aria-label="Search admin workspace"
                className="h-10 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/60 pl-10 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--brand-primary)] focus:bg-[var(--bg-surface)] focus:outline-none sm:pr-14"
              />
              <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-secondary)] sm:inline-block">
                ⌘K
              </kbd>

              {searchOpen && (
                <div
                  role="listbox"
                  aria-label="Quick navigation results"
                  className="absolute left-0 right-0 top-full z-40 mt-2 overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2 shadow-xl"
                >
                  {commandResults.matchedTabs.length === 0 &&
                  commandResults.matchedProducts.length === 0 &&
                  commandResults.matchedOrders.length === 0 ? (
                    <p className="px-3 py-3 text-xs text-[var(--text-secondary)]">
                      No matching tabs, products, or orders.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {commandResults.matchedTabs.length > 0 && (
                        <div>
                          <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                            Sections
                          </p>
                          {commandResults.matchedTabs.map((t) => {
                            const Icon = t.icon;
                            return (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => {
                                  setSearchQuery('');
                                  handleSelectNav(t.id);
                                }}
                                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
                              >
                                <Icon className="h-3.5 w-3.5 text-[var(--brand-primary-ink)]" />
                                <span>{t.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {commandResults.matchedProducts.length > 0 && (
                        <div className="border-t border-[var(--border-hairline)] pt-1.5">
                          <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                            Products
                          </p>
                          {commandResults.matchedProducts.map((p) => (
                            <button
                              key={p.sku}
                              type="button"
                              onClick={() => {
                                setSearchQuery('');
                                handleSelectNav('catalog', { productSearch: p.sku });
                              }}
                              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs hover:bg-[var(--bg-surface-muted)]"
                            >
                              <span className="truncate font-medium text-[var(--text-primary)]">
                                {p.name}
                              </span>
                              <span className="font-mono-num ml-2 shrink-0 text-[10px] text-[var(--text-secondary)]">
                                {p.sku}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      {commandResults.matchedOrders.length > 0 && (
                        <div className="border-t border-[var(--border-hairline)] pt-1.5">
                          <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                            Orders
                          </p>
                          {commandResults.matchedOrders.map((o) => (
                            <button
                              key={o.orderNumber}
                              type="button"
                              onClick={() => {
                                setSearchQuery('');
                                handleSelectNav('orders');
                              }}
                              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs hover:bg-[var(--bg-surface-muted)]"
                            >
                              <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                                {o.orderNumber}
                              </span>
                              <span className="text-[11px] text-[var(--text-secondary)]">
                                {o.customerName}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right utility icons + Profile dropdown */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleToggleAdminMode}
              title={isExplicitDark ? 'Switch admin to light mode' : 'Switch admin to dark mode'}
              aria-label={isExplicitDark ? 'Switch admin to light mode' : 'Switch admin to dark mode'}
              aria-pressed={isExplicitDark}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]"
            >
              {isExplicitDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onNavigateStorefront}
              title="Open live storefront"
              aria-label="Open live storefront"
              className="hidden h-10 w-10 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)] sm:inline-flex"
            >
              <ExternalLink className="h-4 w-4" />
            </button>

            {/* Real Alerts Bell */}
            <div ref={alertsRef} className="relative">
              <button
                type="button"
                aria-label={`Store alerts (${alerts.length})`}
                aria-expanded={alertsOpen}
                onClick={() => {
                  setAlertsOpen((p) => !p);
                  setProfileOpen(false);
                }}
                className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]"
              >
                <Bell className="h-4 w-4" />
                {alerts.length > 0 && (
                  <span
                    className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-[var(--bg-surface)]"
                    aria-hidden="true"
                  />
                )}
              </button>

              {alertsOpen && (
                <div
                  role="region"
                  aria-label="Store notifications"
                  className="absolute right-0 top-full z-40 mt-2 w-80 overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-xl"
                >
                  <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-4 py-3">
                    <p className="text-xs font-bold text-[var(--text-primary)]">Store Alerts</p>
                    <span className="font-mono-num text-[11px] font-semibold text-[var(--text-secondary)]">
                      {alerts.length} active
                    </span>
                  </div>
                  <div className="max-h-72 divide-y divide-[var(--border-hairline)] overflow-y-auto">
                    {alerts.length === 0 ? (
                      <p className="px-4 py-6 text-center text-xs text-[var(--text-secondary)]">
                        Everything looks healthy. No inventory or order alerts right now.
                      </p>
                    ) : (
                      alerts.map((al) => (
                        <button
                          key={al.id}
                          type="button"
                          onClick={() => handleSelectNav(al.targetTab)}
                          className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-surface-muted)]"
                        >
                          <AlertTriangle
                            className={`mt-0.5 h-4 w-4 shrink-0 ${
                              al.severity === 'warning' ? 'text-amber-500' : 'text-[var(--brand-primary-ink)]'
                            }`}
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[var(--text-primary)]">{al.title}</p>
                            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{al.detail}</p>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Dropdown (mirrors reference screenshot layout) */}
            <div ref={profileRef} className="relative">
              <button
                type="button"
                aria-expanded={profileOpen}
                aria-haspopup="menu"
                onClick={() => {
                  setProfileOpen((p) => !p);
                  setAlertsOpen(false);
                }}
                className="inline-flex h-10 items-center gap-2.5 rounded-full border border-transparent px-1.5 py-1 transition-colors hover:bg-[var(--bg-surface-muted)]"
              >
                <span
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold"
                  style={{
                    backgroundColor: 'var(--surface-tint)',
                    color: 'var(--brand-primary-ink)',
                  }}
                >
                  {isDemoMode ? 'DP' : 'SO'}
                </span>
                <span className="hidden text-left text-xs font-semibold text-[var(--text-primary)] sm:inline">
                  {isDemoMode ? 'Demo Preview' : 'Store Owner'}
                </span>
                <ChevronDown className="hidden h-3.5 w-3.5 text-[var(--text-secondary)] sm:inline" />
              </button>

              {profileOpen && (
                <div
                  role="menu"
                  aria-label="Admin account menu"
                  className="absolute right-0 top-full z-40 mt-2 w-60 overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2 shadow-xl"
                >
                  <div className="border-b border-[var(--border-hairline)] px-3 py-2.5">
                    <p className="text-xs font-bold text-[var(--text-primary)]">
                      {isDemoMode ? 'Read-Only Demo' : 'Store Owner'}
                    </p>
                    <p className="truncate text-[11px] text-[var(--text-secondary)]">
                      {storeProfile.supportEmail || storeProfile.storeName}
                    </p>
                  </div>
                  <div className="py-1.5">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleSelectNav('setup')}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
                    >
                      <Rocket className="h-4 w-4 text-[var(--text-secondary)]" />
                      <span>Setup Wizard</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleSelectNav('store')}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
                    >
                      <Settings className="h-4 w-4 text-[var(--text-secondary)]" />
                      <span>Store Settings</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => handleSelectNav('guide')}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
                    >
                      <HelpCircle className="h-4 w-4 text-[var(--text-secondary)]" />
                      <span>Admin Guide</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={onNavigateStorefront}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
                    >
                      <ExternalLink className="h-4 w-4 text-[var(--text-secondary)]" />
                      <span>View Storefront</span>
                    </button>
                  </div>
                  <div className="border-t border-[var(--border-hairline)] pt-1.5">
                    {isDemoMode && onEnterOwnerLogin ? (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={onEnterOwnerLogin}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-[var(--brand-primary-ink)] hover:bg-[var(--bg-surface-muted)]"
                      >
                        <LogOut className="h-4 w-4" />
                        <span>Sign In as Store Owner</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={onSignOut}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-[var(--status-danger-ink)] hover:bg-red-500/10"
                      >
                        <LogOut className="h-4 w-4" />
                        <span>Sign out</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable main canvas */}
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {/* Demo Mode Notice Strip */}
          {isDemoMode && (
            <div
              className="mb-5 flex flex-col gap-3 rounded-2xl border border-[var(--brand-primary)]/40 bg-[var(--surface-tint)] px-4 py-3 text-xs text-[var(--on-surface-tint)] sm:flex-row sm:items-center sm:justify-between"
              role="region"
              aria-label="Read-only admin demo notice"
            >
              <span className="inline-flex items-start gap-2 font-semibold sm:items-center">
                <Eye className="mt-0.5 h-4 w-4 shrink-0 sm:mt-0" />
                <span>Preview mode — changes are not saved. You can test theme colors, email previews, and dry-run webhooks safely.</span>
              </span>
              {onEnterOwnerLogin && (
                <button
                  type="button"
                  onClick={onEnterOwnerLogin}
                  className="inline-flex h-8 shrink-0 items-center justify-center rounded-lg px-3 text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--brand-primary)',
                    color: 'var(--on-primary)',
                  }}
                >
                  Sign In as Store Owner
                </button>
              )}
            </div>
          )}

          {/* Contextual header breadcrumb when not on Overview */}
          {activeTab !== 'overview' && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
              <h1 className="font-display text-xl font-bold text-[var(--text-primary)] sm:text-2xl">
                {activeNavLabel}
              </h1>
              <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                <button
                  type="button"
                  onClick={() => handleSelectNav('overview')}
                  className="hover:text-[var(--text-primary)]"
                >
                  Dashboard
                </button>
                <span aria-hidden="true">/</span>
                <span className="font-semibold text-[var(--text-primary)]">{activeNavLabel}</span>
              </nav>
            </div>
          )}

          {toast && (
            <div
              role="status"
              className="mb-4 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-[var(--status-success-ink)]"
            >
              {toast}
            </div>
          )}

          {errorBanner && (
            <div
              role="alert"
              className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-red-500/35 bg-red-500/10 px-4 py-3 text-xs font-semibold text-[var(--status-danger-ink)]"
            >
              <span>{errorBanner}</span>
              {onDismissError && (
                <button
                  type="button"
                  onClick={onDismissError}
                  aria-label="Dismiss error"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg hover:bg-red-500/15"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          )}

          {children}
        </main>
      </div>
    </div>
  );
};
