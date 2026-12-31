import React from 'react';
import type {
  CartQuoteBuildGroupInput,
  CartQuoteLineInput,
  CategorySummary,
  CurrencyCode,
  CustomBuild,
  Product,
  PublicCustomer,
  SavedBuild,
  StorefrontBootstrap,
  StoreVerticalPresetId,
} from './types';
import { apiRequest } from './lib/api';
import { detectDefaultCurrency, formatMoney } from './lib/currency';
import { loadPersistedCart, savePersistedCart } from './lib/draftRecovery';
import {
  buildVerticalPreviewOverlay,
  loadPreviewVerticalId,
  savePreviewVerticalId,
  type PublicVerticalPreview,
} from './lib/verticalPreview';
import { getThemePreset } from './theme';
import { useBrowserNavigation } from './hooks/useBrowserNavigation';
import { useProductComparison } from './hooks/useProductComparison';
import { CatalogView } from './components/CatalogView';
import { ClientSeoAndAnalytics, trackEcommerceEvent } from './components/ClientSeoAndAnalytics';
import { ComparisonTray } from './components/ComparisonTray';
import { ConditionalFooter } from './components/ConditionalFooter';
import type { CustomerAuthMode } from './components/CustomerPortalView';
import { DraftRecoveryBanner } from './components/DraftRecoveryBanner';
import { HeroSection } from './components/HeroSection';
import { SecondaryEcosystemSection } from './components/SecondaryEcosystemSection';
import { StorefrontFaqSection } from './components/StorefrontFaqSection';
import { StoreHeader } from './components/StoreHeader';
import { VerticalPreviewBar } from './components/VerticalPreviewBar';

const CartDrawer = React.lazy(() =>
  import('./components/CartDrawer').then((m) => ({ default: m.CartDrawer }))
);
const AdminDashboardView = React.lazy(() =>
  import('./components/AdminDashboardView').then((m) => ({ default: m.AdminDashboardView }))
);
const BuildConfiguratorView = React.lazy(() =>
  import('./components/BuildConfiguratorView').then((m) => ({ default: m.BuildConfiguratorView }))
);
const CommunityGalleryView = React.lazy(() =>
  import('./components/CommunityGalleryView').then((m) => ({ default: m.CommunityGalleryView }))
);
const CustomerPortalView = React.lazy(() =>
  import('./components/CustomerPortalView').then((m) => ({ default: m.CustomerPortalView }))
);
const OrderTrackView = React.lazy(() =>
  import('./components/PolicyAndTrackViews').then((m) => ({ default: m.OrderTrackView }))
);
const PolicyView = React.lazy(() =>
  import('./components/PolicyAndTrackViews').then((m) => ({ default: m.PolicyView }))
);
const ProductComparisonModal = React.lazy(() =>
  import('./components/ProductComparisonModal').then((m) => ({ default: m.ProductComparisonModal }))
);
const ProductDetailView = React.lazy(() =>
  import('./components/ProductDetailView').then((m) => ({ default: m.ProductDetailView }))
);

interface HomePayload {
  primaryHeroBuilds: CustomBuild[];
  secondaryBuilds: CustomBuild[];
  categories: CategorySummary[];
  featuredDeals: Product[];
  featuredProducts: Product[];
  heroProductsBySku: Record<string, Product>;
  monthlyOrdersByBuild?: Record<string, number>;
}

export const App: React.FC = () => {
  const [bootstrap, setBootstrap] = React.useState<StorefrontBootstrap | null>(null);
  const [homeData, setHomeData] = React.useState<HomePayload | null>(null);
  const [verticalPreviews, setVerticalPreviews] = React.useState<PublicVerticalPreview[]>([]);
  const [liveVerticalId, setLiveVerticalId] = React.useState<StoreVerticalPresetId>('computer-hardware');
  const [previewVerticalId, setPreviewVerticalId] = React.useState<StoreVerticalPresetId | null>(() => {
    if (typeof window === 'undefined') return null;
    return loadPreviewVerticalId(window.sessionStorage);
  });
  const { locationKey, navigate, hasNavigatedRef } = useBrowserNavigation();
  const [selectedCurrency, setSelectedCurrency] = React.useState<CurrencyCode>('USD');

  // Auth state is restored from the HttpOnly session cookie on load; no token is
  // ever held in memory or persisted to localStorage.
  const [customer, setCustomer] = React.useState<PublicCustomer | null>(null);
  const [customerSavedBuilds, setCustomerSavedBuilds] = React.useState<SavedBuild[]>([]);
  const [adminAuthenticated, setAdminAuthenticated] = React.useState(false);

  // Shopping bag state (persisted locally so page reloads never drop a configured build)
  const [standaloneItems, setStandaloneItems] = React.useState<CartQuoteLineInput[]>(() => {
    if (typeof window === 'undefined') return [];
    return loadPersistedCart(window.localStorage)?.standaloneItems || [];
  });
  const [buildGroups, setBuildGroups] = React.useState<CartQuoteBuildGroupInput[]>(() => {
    if (typeof window === 'undefined') return [];
    return loadPersistedCart(window.localStorage)?.buildGroups || [];
  });
  const [cartOpen, setCartOpen] = React.useState(false);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    savePersistedCart(window.localStorage, standaloneItems, buildGroups);
  }, [standaloneItems, buildGroups]);

  // Resume saved/shared build & referral code capture
  const [resumeBuild, setResumeBuild] = React.useState<SavedBuild | null>(null);
  const [capturedReferralCode, setCapturedReferralCode] = React.useState<string>('');
  const [trackOrderParam, setTrackOrderParam] = React.useState<string>('');
  const [loadedProduct, setLoadedProduct] = React.useState<Product | null>(null);
  const [loadError, setLoadError] = React.useState<string>('');
  const {
    comparedProducts,
    compareLimitNotice,
    compareModalOpen,
    setCompareModalOpen,
    handleToggleCompare,
    handleRemoveCompare,
    handleClearCompare,
  } = useProductComparison(4);

  const upsertCustomerSavedBuild = React.useCallback((saved: SavedBuild) => {
    setCustomerSavedBuilds((prev) => {
      const idx = prev.findIndex((b) => b.id === saved.id);
      if (idx === -1) return [saved, ...prev];
      const next = prev.slice();
      next[idx] = saved;
      return next;
    });
  }, []);

  React.useEffect(() => {
    if (!customer) {
      setCustomerSavedBuilds([]);
      return;
    }
    apiRequest<{ savedBuilds: SavedBuild[] }>('/api/account/me')
      .then((res) => setCustomerSavedBuilds(res.savedBuilds || []))
      .catch(() => {});
  }, [customer?.id]);

  // Restore any existing customer/admin session from the HttpOnly cookie.
  React.useEffect(() => {
    apiRequest<{ authenticated: boolean; customer?: PublicCustomer }>('/api/auth/session')
      .then((res) => {
        if (res.authenticated && res.customer) setCustomer(res.customer);
      })
      .catch(() => {});
    apiRequest<{ authenticated: boolean }>('/api/admin/auth/session')
      .then((res) => setAdminAuthenticated(Boolean(res.authenticated)))
      .catch(() => {});
  }, []);

  const fetchBootstrapAndHome = React.useCallback(async () => {
    setLoadError('');
    const [boot, home] = await Promise.all([
      apiRequest<StorefrontBootstrap>('/api/storefront/bootstrap'),
      apiRequest<HomePayload>('/api/storefront/home'),
    ]);
    setBootstrap(boot);
    setHomeData(home);
    if (typeof document !== 'undefined') {
      const root = document.documentElement;
      if (boot.storeProfile.typographyPreset) {
        root.dataset.typography = boot.storeProfile.typographyPreset;
      } else {
        delete root.dataset.typography;
      }
      if (boot.storeProfile.colorMode && boot.storeProfile.colorMode !== 'auto') {
        root.dataset.colorMode = boot.storeProfile.colorMode;
      } else {
        delete root.dataset.colorMode;
      }
      if (boot.storeProfile.faviconUrl) {
        let iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
        if (!iconLink) {
          iconLink = document.createElement('link');
          iconLink.rel = 'icon';
          document.head.appendChild(iconLink);
        }
        iconLink.href = boot.storeProfile.faviconUrl;
      }
    }
    setSelectedCurrency((prev) =>
      boot.currencies.some((c) => c.code === prev) ? prev : detectDefaultCurrency(boot.currencies)
    );
  }, []);

  React.useEffect(() => {
    fetchBootstrapAndHome().catch((err) => {
      setLoadError((err as Error).message || 'Unable to connect to Space Builds API.');
    });

    apiRequest<{ liveVerticalId: StoreVerticalPresetId; previews: PublicVerticalPreview[] }>(
      '/api/storefront/vertical-previews'
    )
      .then((res) => {
        setLiveVerticalId(res.liveVerticalId || 'computer-hardware');
        setVerticalPreviews(res.previews || []);
        setPreviewVerticalId((prev) => (prev && prev === res.liveVerticalId ? null : prev));
      })
      .catch(() => {});

    // Capture ?ref= on initial load
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('ref');
    if (ref) setCapturedReferralCode(ref.trim().toUpperCase());

    let cancelled = false;
    const registerTools = () => {
      if (cancelled) return;
      import('./lib/webmcp')
        .then((m) => m.registerStorefrontWebMcpTools())
        .catch(() => {});
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const idleId =
      typeof w.requestIdleCallback === 'function'
        ? w.requestIdleCallback(registerTools, { timeout: 1500 })
        : window.setTimeout(registerTools, 120);

    return () => {
      cancelled = true;
      if (typeof w.requestIdleCallback === 'function' && typeof w.cancelIdleCallback === 'function') {
        w.cancelIdleCallback(idleId);
      } else {
        window.clearTimeout(idleId);
      }
    };
  }, [fetchBootstrapAndHome]);

  React.useEffect(() => {
    const [pathOnly, searchOnly = ''] = locationKey.split('?');
    if (pathOnly === '/cart') {
      setCartOpen(true);
    }
    const params = new URLSearchParams(searchOnly);
    const savedToken = params.get('saved')?.trim();
    if (savedToken && resumeBuild?.shareToken !== savedToken) {
      apiRequest<{ savedBuild: SavedBuild }>(`/api/builds/shared/${encodeURIComponent(savedToken)}`)
        .then((res) => {
          setResumeBuild(res.savedBuild);
          if (pathOnly === '/') {
            navigate(`/builds/${res.savedBuild.buildSlug}?saved=${encodeURIComponent(savedToken)}`);
          }
        })
        .catch(() => {});
    }
  }, [locationKey, navigate, resumeBuild?.shareToken]);

  const handleAddStandaloneItem = (product: Product) => {
    setStandaloneItems((prev) => {
      const existing = prev.find((i) => i.sku === product.sku);
      if (existing) {
        return prev.map((i) => (i.sku === product.sku ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...prev, { sku: product.sku, qty: 1 }];
    });
    trackEcommerceEvent('add_to_cart', {
      type: 'standalone',
      sku: product.sku,
      name: product.name,
      priceUsd: product.salePriceUsd ?? product.priceUsd,
    });
    setCartOpen(true);
  };

  const handleUpdateStandaloneQty = (sku: string, delta: number) => {
    setStandaloneItems((prev) =>
      prev
        .map((i) => (i.sku === sku ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0)
    );
  };

  const handleAddBuildToBag = (group: CartQuoteBuildGroupInput) => {
    setBuildGroups((prev) => [...prev, group]);
    trackEcommerceEvent('add_to_cart', {
      type: 'custom_build',
      buildSlug: group.buildSlug,
      itemCount: group.items.length + group.extraItems.length,
    });
    setCartOpen(true);
  };

  const handleRemoveBuildGroup = (index: number) => {
    setBuildGroups((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleLaunchBuildByName = (buildName: string) => {
    const allBuilds = [...(homeData?.primaryHeroBuilds || []), ...(homeData?.secondaryBuilds || [])];
    const match = allBuilds.find(
      (b) => b.name.toLowerCase() === buildName.toLowerCase() || b.slug === buildName.toLowerCase()
    );
    navigate(match ? `/builds/${match.slug}` : '/builds/ai-workforce');
  };

  const totalBagCount =
    standaloneItems.reduce((sum, i) => sum + i.qty, 0) +
    buildGroups.reduce(
      (sum, g) =>
        sum +
        g.items.reduce((s, x) => s + x.qty, 0) +
        g.extraItems.reduce((s, x) => s + x.qty, 0),
      0
    );

  if (!bootstrap || !homeData) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-center text-sm text-slate-300">
        {loadError ? (
          <div className="max-w-md rounded-xl border border-slate-800 bg-slate-900/90 p-6">
            <h1 className="font-display text-base font-bold text-white">
              Unable to load Space Builds storefront
            </h1>
            <p className="mt-2 text-xs text-slate-400">{loadError}</p>
            <button
              type="button"
              onClick={() => {
                fetchBootstrapAndHome().catch((err) => {
                  setLoadError((err as Error).message || 'Unable to connect to Space Builds API.');
                });
              }}
              className="mt-4 inline-flex h-10 items-center justify-center rounded-lg bg-sky-600 px-4 text-xs font-semibold text-white hover:bg-sky-500"
            >
              Retry Loading Storefront
            </button>
          </div>
        ) : (
          <span>Loading Space Builds storefront...</span>
        )}
      </div>
    );
  }

  const activePreviewPreset =
    previewVerticalId && previewVerticalId !== liveVerticalId
      ? verticalPreviews.find((p) => p.id === previewVerticalId) || null
      : null;

  // Route matching
  const [currentPath, currentSearch = ''] = locationKey.split('?');
  const searchParams = new URLSearchParams(currentSearch);
  const initialDealsOnly = searchParams.get('deals') === 'true';
  const initialBuildName = searchParams.get('build') || '';
  const initialPreselectedSku = searchParams.get('sku') || '';
  const initialOrderQuery = searchParams.get('order') || '';
  const initialPaymentHint = searchParams.get('payment') || '';
  const isAdminRoute = currentPath === '/admin' || currentPath === '/admin/demo';

  // Apply non-destructive vertical preview only on storefront routes
  const effectiveStore =
    activePreviewPreset && !isAdminRoute
      ? buildVerticalPreviewOverlay(bootstrap, homeData, activePreviewPreset)
      : { bootstrap, homeData };
  const activeBootstrap = effectiveStore.bootstrap;
  const activeHomeData = effectiveStore.homeData;
  const isPreviewingOtherVertical = Boolean(activePreviewPreset && !isAdminRoute);

  const activeLayoutVariant = getThemePreset(activeBootstrap.activeTheme?.themeKey).layoutVariant;

  const activeCurrency =
    activeBootstrap.currencies.find((c) => c.code === selectedCurrency) ||
    activeBootstrap.currencies[0] || {
      code: 'USD',
      symbol: '$',
      label: 'US Dollar',
      exchangeRateFromUsd: 1,
      regionHints: [],
      isActive: true,
    };

  const handleSelectPreviewVertical = (nextId: StoreVerticalPresetId | null) => {
    const clean = nextId && nextId !== liveVerticalId ? nextId : null;
    setPreviewVerticalId(clean);
    if (typeof window !== 'undefined') {
      savePreviewVerticalId(window.sessionStorage, clean);
    }
    if (clean && currentPath !== '/') {
      navigate('/');
    }
  };

  const allBuilds = [...activeHomeData.primaryHeroBuilds, ...activeHomeData.secondaryBuilds];
  const buildMatch = currentPath.match(/^\/builds\/([^/]+)$/);
  const productMatch = currentPath.match(/^\/products\/([^/]+)$/);
  const categoryMatch = currentPath.match(/^\/categories\/([^/]+)$/);
  const policyMatch = currentPath.match(/^\/policies\/([^/]+)$/);
  const isAdminDemo =
    currentPath === '/admin/demo' ||
    (currentPath === '/admin' && searchParams.get('demo') === '1');
  const isAccountOrAuthRoute =
    currentPath === '/account' ||
    currentPath === '/auth/login' ||
    currentPath === '/auth/register' ||
    currentPath === '/auth/reset';
  const initialAuthMode: CustomerAuthMode =
    currentPath === '/auth/register'
      ? 'register'
      : currentPath === '/auth/reset'
        ? 'reset'
        : 'login';

  let pageTitle = `${bootstrap.storeProfile.storeName} — ${bootstrap.storeProfile.tagline}`;
  let pageDescription = bootstrap.storeProfile.aboutText;
  if (buildMatch) {
    const b = allBuilds.find((item) => item.slug === buildMatch[1]);
    if (b) {
      pageTitle = b.seo.title;
      pageDescription = b.seo.description;
    }
  } else if (productMatch && loadedProduct && (loadedProduct.slug === productMatch[1] || loadedProduct.sku === productMatch[1])) {
    pageTitle = `${loadedProduct.name} | ${bootstrap.storeProfile.storeName}`;
    pageDescription = loadedProduct.geoSummary || pageDescription;
  } else if (categoryMatch) {
    const cat = homeData.categories.find((c) => c.slug === categoryMatch[1]);
    if (cat) {
      pageTitle = `${cat.name} | ${bootstrap.storeProfile.storeName}`;
      pageDescription = `Browse ${cat.name} hardware with live multi-currency pricing and same-category swap support.`;
    }
  } else if (currentPath === '/shop') {
    pageTitle = `Shop Hardware Catalog | ${bootstrap.storeProfile.storeName}`;
  } else if (currentPath === '/community') {
    pageTitle = `Community Custom Builds Gallery | ${bootstrap.storeProfile.storeName}`;
    pageDescription = `Browse customer workstation, developer, creator, and gaming rigs on ${bootstrap.storeProfile.storeName} and clone any stack in one click.`;
  } else if (policyMatch) {
    const doc = bootstrap.legalDocs.find((d) => d.slug === policyMatch[1]);
    if (doc) {
      pageTitle = `${doc.title} | ${bootstrap.storeProfile.storeName}`;
    }
  } else if (currentPath === '/track') {
    pageTitle = `Track Order & Delivery Milestones | ${bootstrap.storeProfile.storeName}`;
  } else if (isAccountOrAuthRoute) {
    pageTitle = `Member Portal | ${bootstrap.storeProfile.storeName}`;
  } else if (isAdminRoute) {
    pageTitle = isAdminDemo
      ? `Admin Demo Preview | ${bootstrap.storeProfile.storeName}`
      : `Admin Console | ${bootstrap.storeProfile.storeName}`;
  }
  const storefrontFaqs = activeBootstrap.storefrontFaqs || [];
  const showStorefrontFaq = !isAdminRoute && storefrontFaqs.length > 0;
  const faqDefaultOpenFirst = !buildMatch && !productMatch;
  const isFullScreenAdminShell = isAdminRoute && (adminAuthenticated || isAdminDemo);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <ClientSeoAndAnalytics
        activeTheme={activeBootstrap.activeTheme}
        brandColors={activeBootstrap.brandColors}
        analytics={activeBootstrap.analytics}
        pageTitle={pageTitle}
        pageDescription={pageDescription}
        canonicalPath={currentPath}
      />

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:shadow-lg"
        style={{
          backgroundColor: 'var(--brand-primary)',
          color: 'var(--on-primary)',
          borderRadius: 'var(--radius-button)',
        }}
      >
        Skip to main content
      </a>

      {!isFullScreenAdminShell && (
        <StoreHeader
          storeProfile={activeBootstrap.storeProfile}
          currentPath={currentPath}
          bagCount={totalBagCount}
          categories={activeHomeData.categories}
          currencies={activeBootstrap.currencies}
          selectedCurrency={selectedCurrency}
          onSelectCurrency={setSelectedCurrency}
          layoutVariant={activeLayoutVariant}
          onNavigate={navigate}
          onOpenCart={() => setCartOpen(true)}
        />
      )}

      {!isAdminRoute && !isAccountOrAuthRoute && currentPath !== '/track' && verticalPreviews.length > 1 && (
        <VerticalPreviewBar
          previews={verticalPreviews}
          liveVerticalId={liveVerticalId}
          activePreviewId={previewVerticalId}
          onSelectPreview={handleSelectPreviewVertical}
          onOpenAdminDemo={() => navigate('/admin/demo')}
        />
      )}

      {React.createElement(
        isFullScreenAdminShell ? 'div' : 'main',
        {
          id: 'main-content',
          tabIndex: -1,
          key: locationKey,
          className: hasNavigatedRef.current
            ? 'sb-view-enter flex-1 focus:outline-none'
            : 'flex-1 focus:outline-none',
        },
        <React.Suspense
          fallback={
            <div className="mx-auto max-w-7xl px-4 py-16 text-sm text-[var(--text-secondary)] sm:px-6 lg:px-8">
              Loading storefront view...
            </div>
          }
        >
        {buildMatch ? (
          <BuildConfiguratorView
            slug={buildMatch[1]}
            allBuilds={allBuilds}
            currency={activeCurrency}
            currencies={bootstrap.currencies}
            onSelectCurrency={setSelectedCurrency}
            onSelectBuildSlug={(nextSlug) => {
              setResumeBuild(null);
              navigate(`/builds/${nextSlug}`);
            }}
            onOpenPolicy={(policySlug) => navigate(`/policies/${policySlug}`)}
            onOpenAccount={() => navigate('/account')}
            onOpenCommunity={(bSlug) =>
              navigate(bSlug ? `/community?build=${encodeURIComponent(bSlug)}` : '/community')
            }
            onSavedBuildCreated={(saved) => {
              if (customer && saved.customerId) {
                upsertCustomerSavedBuild(saved);
              }
            }}
            customerAuthenticated={Boolean(customer)}
            initialResumeBuild={resumeBuild}
            preselectedSku={initialPreselectedSku}
            onBackHome={() => navigate('/')}
            onAddBuildToBag={handleAddBuildToBag}
            onOpenProduct={(slug) => navigate(`/products/${slug}`)}
          />
        ) : productMatch ? (
          <ProductDetailView
            slug={productMatch[1]}
            allBuilds={allBuilds}
            currency={activeCurrency}
            layoutVariant={activeLayoutVariant}
            customerAuthenticated={Boolean(customer)}
            customerSavedBuilds={customerSavedBuilds}
            onSavedBuildUpdated={upsertCustomerSavedBuild}
            onResumeSavedBuild={(sb) => {
              setResumeBuild(sb);
              navigate(`/builds/${sb.buildSlug}`);
            }}
            onBackToShop={() => navigate('/shop')}
            onNavigate={navigate}
            onOpenProduct={(slug) => navigate(`/products/${slug}`)}
            onAddStandaloneItem={handleAddStandaloneItem}
            onLaunchBuildByName={handleLaunchBuildByName}
            onLoadProductIntoBuild={(buildSlug, sku) => {
              setResumeBuild(null);
              navigate(`/builds/${buildSlug}?sku=${encodeURIComponent(sku)}`);
            }}
            onOpenPolicy={(policySlug) => navigate(`/policies/${policySlug}`)}
            onProductLoaded={setLoadedProduct}
            comparedSkus={comparedProducts.map((p) => p.sku)}
            onToggleCompare={handleToggleCompare}
          />
        ) : policyMatch ? (
          <PolicyView
            slug={policyMatch[1]}
            legalDocs={bootstrap.legalDocs}
            onNavigate={navigate}
            onBackHome={() => navigate('/')}
          />
        ) : currentPath === '/community' ? (
          <CommunityGalleryView
            allBuilds={allBuilds}
            currency={activeCurrency}
            initialBuildSlug={initialBuildName}
            onNavigate={navigate}
            onCloneBuild={(cloned) => {
              setResumeBuild(cloned);
              navigate(`/builds/${cloned.buildSlug}?saved=${encodeURIComponent(cloned.shareToken)}`);
            }}
            onLaunchBuildSlug={(buildSlug) => {
              setResumeBuild(null);
              navigate(`/builds/${buildSlug}`);
            }}
          />
        ) : currentPath === '/track' ? (
          <OrderTrackView
            currencies={bootstrap.currencies}
            initialOrderNumber={initialOrderQuery || trackOrderParam}
            supportEmail={bootstrap.storeProfile.supportEmail}
            paymentCapabilities={bootstrap.paymentCapabilities}
            paymentRedirectHint={initialPaymentHint}
            onNavigate={navigate}
          />
        ) : isAccountOrAuthRoute ? (
          <CustomerPortalView
            customer={customer}
            currency={activeCurrency}
            allBuilds={allBuilds}
            initialMode={initialAuthMode}
            onAuthSuccess={(cust) => {
              setCustomer(cust);
            }}
            onLogout={() => {
              setCustomer(null);
              setCustomerSavedBuilds([]);
            }}
            onResumeSavedBuild={(sb) => {
              setResumeBuild(sb);
              navigate(`/builds/${sb.buildSlug}`);
            }}
            onTrackOrder={(num) => {
              setTrackOrderParam(num);
              navigate('/track');
            }}
            onBrowseBuilds={() => navigate('/')}
            onOpenCommunity={() => navigate('/community')}
            onNavigate={navigate}
            onSavedBuildsChanged={setCustomerSavedBuilds}
          />
        ) : isAdminRoute ? (
          <AdminDashboardView
            adminAuthenticated={adminAuthenticated}
            isDemoRoute={isAdminDemo}
            onNavigateAdminMode={(demo) => navigate(demo ? '/admin/demo' : '/admin')}
            onNavigate={navigate}
            onAdminAuthenticated={() => setAdminAuthenticated(true)}
            onAdminLogout={() => setAdminAuthenticated(false)}
            onRefreshStorefront={fetchBootstrapAndHome}
          />
        ) : currentPath === '/shop' || categoryMatch ? (
          <CatalogView
            currency={activeCurrency}
            builds={allBuilds}
            initialCategorySlug={categoryMatch ? categoryMatch[1] : ''}
            initialBuildName={initialBuildName}
            initialDealsOnly={initialDealsOnly}
            isStandalonePage
            layoutVariant={activeLayoutVariant}
            comparedSkus={comparedProducts.map((p) => p.sku)}
            onToggleCompare={handleToggleCompare}
            onNavigate={navigate}
            onOpenProduct={(slug) => navigate(`/products/${slug}`)}
            onAddStandaloneItem={handleAddStandaloneItem}
            onLaunchBuildSlug={(buildSlug) => {
              setResumeBuild(null);
              navigate(`/builds/${buildSlug}`);
            }}
          />
        ) : (
          <>
            <HeroSection
              builds={activeHomeData.primaryHeroBuilds}
              heroProductsBySku={activeHomeData.heroProductsBySku || {}}
              monthlyOrdersByBuild={activeHomeData.monthlyOrdersByBuild || {}}
              currencies={activeBootstrap.currencies}
              selectedCurrency={selectedCurrency}
              layoutVariant={activeLayoutVariant}
              verticalPreviewLabel={isPreviewingOtherVertical && activePreviewPreset ? activePreviewPreset.label : undefined}
              onLaunchBuild={(slug) => {
                if (isPreviewingOtherVertical) {
                  navigate('/admin/demo');
                  return;
                }
                setResumeBuild(null);
                navigate(`/builds/${slug}`);
              }}
              onOpenPolicy={(policySlug) => navigate(`/policies/${policySlug}`)}
            />

            {!isPreviewingOtherVertical && (
              <DraftRecoveryBanner
                builds={allBuilds}
                onResumeBuild={(slug) => {
                  setResumeBuild(null);
                  navigate(`/builds/${slug}`);
                }}
              />
            )}

            <SecondaryEcosystemSection
              builds={activeHomeData.secondaryBuilds}
              layoutVariant={activeLayoutVariant}
              onLaunchBuild={(slug) => {
                if (isPreviewingOtherVertical) {
                  navigate('/admin/demo');
                  return;
                }
                setResumeBuild(null);
                navigate(`/builds/${slug}`);
              }}
            />

            {isPreviewingOtherVertical && activePreviewPreset ? (
              <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8" aria-label="Vertical preset sample catalog">
                <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--brand-primary-ink)]">
                      {activePreviewPreset.label} Preset Sample Catalog
                    </p>
                    <h2 className="font-display mt-1 text-2xl font-bold text-[var(--text-primary)]">
                      {activePreviewPreset.terminology?.catalogTitle || `${activePreviewPreset.label} Catalog`}
                    </h2>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => navigate('/admin/demo')}
                      className="inline-flex h-10 items-center justify-center px-4 text-xs font-semibold"
                      style={{
                        backgroundColor: 'var(--brand-primary)',
                        color: 'var(--on-primary)',
                        borderRadius: 'var(--radius-button)',
                      }}
                    >
                      Try Setup Wizard in Admin
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectPreviewVertical(null)}
                      className="inline-flex h-10 items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 text-xs font-semibold text-[var(--text-primary)]"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    >
                      Return to Live Store
                    </button>
                  </div>
                </div>

                <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {activeHomeData.featuredProducts.map((item) => (
                    <article
                      key={item.sku}
                      className="flex flex-col justify-between border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
                      style={{ borderRadius: 'var(--radius-card)' }}
                    >
                      <div>
                        <p className="font-mono-num text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--brand-primary-ink)]">
                          {item.category} · {item.sku}
                        </p>
                        <h3 className="font-display mt-1.5 text-base font-bold text-[var(--text-primary)]">
                          {item.name}
                        </h3>
                        <p className="mt-1 text-xs text-[var(--text-secondary)]">
                          {item.brand} · {item.subcategory}
                        </p>
                      </div>
                      <div className="mt-4 flex items-center justify-between border-t border-[var(--border-hairline)] pt-3">
                        <span className="font-mono-num text-sm font-bold text-[var(--text-primary)]">
                          {formatMoney(item.salePriceUsd ?? item.priceUsd, activeCurrency)}
                        </span>
                        <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                          Sample SKU
                        </span>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            ) : (
              <CatalogView
                currency={activeCurrency}
                builds={allBuilds}
                layoutVariant={activeLayoutVariant}
                comparedSkus={comparedProducts.map((p) => p.sku)}
                onToggleCompare={handleToggleCompare}
                onNavigate={navigate}
                onOpenProduct={(slug) => navigate(`/products/${slug}`)}
                onAddStandaloneItem={handleAddStandaloneItem}
                onLaunchBuildSlug={(buildSlug) => {
                  setResumeBuild(null);
                  navigate(`/builds/${buildSlug}`);
                }}
              />
            )}
          </>
        )}
        </React.Suspense>
      )}

      {showStorefrontFaq && (
        <StorefrontFaqSection
          faqs={storefrontFaqs}
          onNavigate={navigate}
          defaultOpenFirst={faqDefaultOpenFirst}
          extraBottomPadding={Boolean(buildMatch)}
        />
      )}

      {!isFullScreenAdminShell && (
        <ConditionalFooter
          storeProfile={activeBootstrap.storeProfile}
          currencies={activeBootstrap.currencies}
          selectedCurrency={selectedCurrency}
          onSelectCurrency={setSelectedCurrency}
          confirmedSocials={activeBootstrap.confirmedSocials}
          legalDocs={activeBootstrap.legalDocs}
          onNavigate={navigate}
          noTopMargin={showStorefrontFaq}
        />
      )}

      {(cartOpen || totalBagCount > 0) && (
        <React.Suspense fallback={null}>
          <CartDrawer
            isOpen={cartOpen}
            onClose={() => setCartOpen(false)}
            currency={activeCurrency}
            paymentCapabilities={bootstrap.paymentCapabilities}
            standaloneItems={standaloneItems}
            buildGroups={buildGroups}
            customerEmail={customer?.email}
            customerName={customer?.fullName}
            capturedReferralCode={capturedReferralCode}
            onUpdateStandaloneQty={handleUpdateStandaloneQty}
            onRemoveBuildGroup={handleRemoveBuildGroup}
            onClearCartAfterOrder={() => {
              setStandaloneItems([]);
              setBuildGroups([]);
              fetchBootstrapAndHome().catch(() => {});
            }}
            onViewOrderTracking={(num, trackingToken) => {
              setTrackOrderParam(num);
              const tokenQuery = trackingToken
                ? `&token=${encodeURIComponent(trackingToken)}`
                : '';
              navigate(`/track?order=${encodeURIComponent(num)}${tokenQuery}`);
            }}
            onOpenPolicy={(policySlug) => navigate(`/policies/${policySlug}`)}
          />
        </React.Suspense>
      )}

      {!cartOpen && !compareModalOpen && !currentPath.startsWith('/admin') && !buildMatch && (
        <ComparisonTray
          products={comparedProducts}
          limitNotice={compareLimitNotice}
          currency={activeCurrency}
          onRemoveProduct={handleRemoveCompare}
          onClearAll={handleClearCompare}
          onOpenCompare={() => setCompareModalOpen(true)}
        />
      )}

      {compareModalOpen && (
        <React.Suspense fallback={null}>
          <ProductComparisonModal
            isOpen={compareModalOpen}
            products={comparedProducts}
            currency={activeCurrency}
            onClose={() => setCompareModalOpen(false)}
            onRemoveProduct={handleRemoveCompare}
            onClearAll={handleClearCompare}
            onOpenProduct={(slug) => navigate(`/products/${slug}`)}
            onAddStandaloneItem={handleAddStandaloneItem}
          />
        </React.Suspense>
      )}
    </div>
  );
};

export default App;
