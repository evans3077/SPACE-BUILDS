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
  ThemeKey,
} from './types';
import { apiRequest } from './lib/api';
import { detectDefaultCurrency } from './lib/currency';
import { AdminDashboardView } from './components/AdminDashboardView';
import { BuildConfiguratorView } from './components/BuildConfiguratorView';
import { CartDrawer } from './components/CartDrawer';
import { CatalogView } from './components/CatalogView';
import { ClientSeoAndAnalytics } from './components/ClientSeoAndAnalytics';
import { ConditionalFooter } from './components/ConditionalFooter';
import { CustomerPortalView } from './components/CustomerPortalView';
import { HeroSection } from './components/HeroSection';
import { OrderTrackView, PolicyView } from './components/PolicyAndTrackViews';
import { ProductDetailView } from './components/ProductDetailView';
import { SecondaryEcosystemSection } from './components/SecondaryEcosystemSection';
import { StoreHeader } from './components/StoreHeader';

interface HomePayload {
  primaryHeroBuilds: CustomBuild[];
  secondaryBuilds: CustomBuild[];
  categories: CategorySummary[];
  featuredDeals: Product[];
  featuredProducts: Product[];
  heroProductsBySku: Record<string, Product>;
}

function getLocationPath(): string {
  return window.location.pathname || '/';
}

export const App: React.FC = () => {
  const [bootstrap, setBootstrap] = React.useState<StorefrontBootstrap | null>(null);
  const [homeData, setHomeData] = React.useState<HomePayload | null>(null);
  const [currentPath, setCurrentPath] = React.useState<string>(getLocationPath);
  const [selectedCurrency, setSelectedCurrency] = React.useState<CurrencyCode>('USD');

  // Memory-held auth tokens (never localStorage)
  const [customerToken, setCustomerToken] = React.useState<string | null>(null);
  const [customer, setCustomer] = React.useState<PublicCustomer | null>(null);
  const [adminToken, setAdminToken] = React.useState<string | null>(null);

  // Shopping bag state
  const [standaloneItems, setStandaloneItems] = React.useState<CartQuoteLineInput[]>([]);
  const [buildGroups, setBuildGroups] = React.useState<CartQuoteBuildGroupInput[]>([]);
  const [cartOpen, setCartOpen] = React.useState(false);

  // Resume saved/shared build & referral code capture
  const [resumeBuild, setResumeBuild] = React.useState<SavedBuild | null>(null);
  const [capturedReferralCode, setCapturedReferralCode] = React.useState<string>('');
  const [trackOrderParam, setTrackOrderParam] = React.useState<string>('SB-2026-1042');
  const [previewThemeKey, setPreviewThemeKey] = React.useState<ThemeKey | null>(null);

  const fetchBootstrapAndHome = React.useCallback(async () => {
    const [boot, home] = await Promise.all([
      apiRequest<StorefrontBootstrap>('/api/storefront/bootstrap'),
      apiRequest<HomePayload>('/api/storefront/home'),
    ]);
    setBootstrap(boot);
    setHomeData(home);
    setSelectedCurrency((prev) =>
      boot.currencies.some((c) => c.code === prev) ? prev : detectDefaultCurrency(boot.currencies)
    );
  }, []);

  React.useEffect(() => {
    fetchBootstrapAndHome().catch(() => {});

    // Capture ?ref= or ?saved= on initial load
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('ref');
    if (ref) setCapturedReferralCode(ref.trim().toUpperCase());

    const savedToken = params.get('saved');
    if (savedToken) {
      apiRequest<{ savedBuild: SavedBuild }>(`/api/builds/shared/${encodeURIComponent(savedToken)}`)
        .then((res) => setResumeBuild(res.savedBuild))
        .catch(() => {});
    }

    const onPopState = () => {
      setCurrentPath(getLocationPath());
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [fetchBootstrapAndHome]);

  const navigate = React.useCallback((path: string) => {
    if (path !== currentPath) {
      window.history.pushState({}, '', path);
      setCurrentPath(path);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [currentPath]);

  const handleAddStandaloneItem = (product: Product) => {
    setStandaloneItems((prev) => {
      const existing = prev.find((i) => i.sku === product.sku);
      if (existing) {
        return prev.map((i) => (i.sku === product.sku ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...prev, { sku: product.sku, qty: 1 }];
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
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-300">
        Loading Space Builds storefront...
      </div>
    );
  }

  const activeCurrency =
    bootstrap.currencies.find((c) => c.code === selectedCurrency) ||
    bootstrap.currencies[0] || {
      code: 'USD',
      symbol: '$',
      label: 'US Dollar',
      exchangeRateFromUsd: 1,
      regionHints: [],
      isActive: true,
    };

  // Route matching
  const buildMatch = currentPath.match(/^\/builds\/([^/]+)$/);
  const productMatch = currentPath.match(/^\/products\/([^/]+)$/);
  const categoryMatch = currentPath.match(/^\/categories\/([^/]+)$/);
  const policyMatch = currentPath.match(/^\/policies\/([^/]+)$/);

  let pageTitle = `${bootstrap.storeProfile.storeName} — ${bootstrap.storeProfile.tagline}`;
  let pageDescription = bootstrap.storeProfile.aboutText;
  if (buildMatch) {
    const b = [...homeData.primaryHeroBuilds, ...homeData.secondaryBuilds].find(
      (item) => item.slug === buildMatch[1]
    );
    if (b) {
      pageTitle = b.seo.title;
      pageDescription = b.seo.description;
    }
  } else if (currentPath === '/shop') {
    pageTitle = `Shop Hardware Catalog | ${bootstrap.storeProfile.storeName}`;
  } else if (currentPath === '/admin') {
    pageTitle = `Admin Console | ${bootstrap.storeProfile.storeName}`;
  }

  const effectiveThemeKey: ThemeKey = previewThemeKey || bootstrap.activeTheme.themeKey;

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <ClientSeoAndAnalytics
        activeTheme={effectiveThemeKey}
        brandColors={bootstrap.brandColors}
        analytics={bootstrap.analytics}
        pageTitle={pageTitle}
        pageDescription={pageDescription}
      />

      <StoreHeader
        storeProfile={bootstrap.storeProfile}
        currentPath={currentPath}
        bagCount={totalBagCount}
        onNavigate={navigate}
        onOpenCart={() => setCartOpen(true)}
      />

      <main className="flex-1">
        {buildMatch ? (
          <BuildConfiguratorView
            slug={buildMatch[1]}
            currency={activeCurrency}
            customerToken={customerToken}
            initialResumeBuild={resumeBuild}
            onBackHome={() => navigate('/')}
            onAddBuildToBag={handleAddBuildToBag}
            onOpenProduct={(slug) => navigate(`/products/${slug}`)}
          />
        ) : productMatch ? (
          <ProductDetailView
            slug={productMatch[1]}
            currency={activeCurrency}
            onBackToShop={() => navigate('/shop')}
            onOpenProduct={(slug) => navigate(`/products/${slug}`)}
            onAddStandaloneItem={handleAddStandaloneItem}
            onLaunchBuildByName={handleLaunchBuildByName}
          />
        ) : policyMatch ? (
          <PolicyView slug={policyMatch[1]} onBackHome={() => navigate('/')} />
        ) : currentPath === '/track' ? (
          <OrderTrackView currencies={bootstrap.currencies} initialOrderNumber={trackOrderParam} />
        ) : currentPath === '/account' ? (
          <CustomerPortalView
            customerToken={customerToken}
            customer={customer}
            currency={activeCurrency}
            onAuthSuccess={(token, cust) => {
              setCustomerToken(token);
              setCustomer(cust);
            }}
            onLogout={() => {
              setCustomerToken(null);
              setCustomer(null);
            }}
            onResumeSavedBuild={(sb) => {
              setResumeBuild(sb);
              navigate(`/builds/${sb.buildSlug}`);
            }}
            onTrackOrder={(num) => {
              setTrackOrderParam(num);
              navigate('/track');
            }}
          />
        ) : currentPath === '/admin' ? (
          <AdminDashboardView
            adminToken={adminToken}
            onAdminAuthenticated={(token) => setAdminToken(token)}
            onAdminLogout={() => setAdminToken(null)}
            onRefreshStorefront={fetchBootstrapAndHome}
          />
        ) : currentPath === '/shop' || categoryMatch ? (
          <CatalogView
            currency={activeCurrency}
            initialCategorySlug={categoryMatch ? categoryMatch[1] : ''}
            onOpenProduct={(slug) => navigate(`/products/${slug}`)}
            onAddStandaloneItem={handleAddStandaloneItem}
          />
        ) : (
          <>
            <HeroSection
              builds={homeData.primaryHeroBuilds}
              heroProductsBySku={homeData.heroProductsBySku || {}}
              themes={bootstrap.themes}
              activeTheme={effectiveThemeKey}
              currencies={bootstrap.currencies}
              selectedCurrency={selectedCurrency}
              onSelectCurrency={setSelectedCurrency}
              onPreviewTheme={(key) => setPreviewThemeKey(key)}
              onLaunchBuild={(slug) => {
                setResumeBuild(null);
                navigate(`/builds/${slug}`);
              }}
              onBrowseShop={() => navigate('/shop')}
            />

            <SecondaryEcosystemSection
              builds={homeData.secondaryBuilds}
              onLaunchBuild={(slug) => {
                setResumeBuild(null);
                navigate(`/builds/${slug}`);
              }}
            />

            <CatalogView
              currency={activeCurrency}
              onOpenProduct={(slug) => navigate(`/products/${slug}`)}
              onAddStandaloneItem={handleAddStandaloneItem}
            />
          </>
        )}
      </main>

      <ConditionalFooter
        storeProfile={bootstrap.storeProfile}
        currencies={bootstrap.currencies}
        selectedCurrency={selectedCurrency}
        onSelectCurrency={setSelectedCurrency}
        confirmedSocials={bootstrap.confirmedSocials}
        legalDocs={bootstrap.legalDocs}
        onNavigate={navigate}
      />

      <CartDrawer
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        currency={activeCurrency}
        standaloneItems={standaloneItems}
        buildGroups={buildGroups}
        customerToken={customerToken}
        customerEmail={customer?.email}
        customerName={customer?.fullName}
        capturedReferralCode={capturedReferralCode}
        onUpdateStandaloneQty={handleUpdateStandaloneQty}
        onRemoveBuildGroup={handleRemoveBuildGroup}
        onClearCartAfterOrder={() => {
          setStandaloneItems([]);
          setBuildGroups([]);
        }}
        onViewOrderTracking={(num) => {
          setTrackOrderParam(num);
          navigate('/track');
        }}
      />
    </div>
  );
};

export default App;
