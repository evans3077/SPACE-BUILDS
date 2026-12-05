import React from 'react';
import {
  BookOpen,
  Check,
  DollarSign,
  FileText,
  Layers,
  Lock,
  Palette,
  Plus,
  Search,
  Share2,
  Shield,
  Sliders,
  Store,
} from 'lucide-react';
import type {
  AdminGuideArticle,
  AnalyticsIntegration,
  BrandColorScheme,
  CurrencyConfig,
  CustomBuild,
  LegalDocument,
  Order,
  Product,
  ReferralRuleConfig,
  SocialAccount,
  StoreProfile,
  ThemeConfig,
  ThemeKey,
} from '../types';
import { apiRequest } from '../lib/api';

interface AdminDashboardViewProps {
  adminToken: string | null;
  onAdminAuthenticated: (token: string) => void;
  onAdminLogout: () => void;
  onRefreshStorefront: () => Promise<void>;
}

interface AdminOverviewPayload {
  storeProfile: StoreProfile;
  themes: ThemeConfig[];
  brandColors: BrandColorScheme;
  currencies: CurrencyConfig[];
  socialAccounts: SocialAccount[];
  legalDocuments: LegalDocument[];
  analytics: AnalyticsIntegration;
  referralRules: ReferralRuleConfig;
  adminGuide: AdminGuideArticle[];
  products: Product[];
  builds: CustomBuild[];
  orders: Order[];
}

type AdminTab =
  | 'themes'
  | 'store'
  | 'builds'
  | 'catalog'
  | 'marketing'
  | 'legal'
  | 'guide';

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  adminToken,
  onAdminAuthenticated,
  onAdminLogout,
  onRefreshStorefront,
}) => {
  const [authStatus, setAuthStatus] = React.useState<{
    needsClaim: boolean;
    usesEnvPasscode: boolean;
  } | null>(null);
  const [passcode, setPasscode] = React.useState('');
  const [authError, setAuthError] = React.useState('');
  const [authLoading, setAuthLoading] = React.useState(false);

  const [data, setData] = React.useState<AdminOverviewPayload | null>(null);
  const [activeTab, setActiveTab] = React.useState<AdminTab>('themes');
  const [toast, setToast] = React.useState('');

  // Local editable form drafts
  const [colorDraft, setColorDraft] = React.useState({
    primaryHex: '#0284c7',
    accentHex: '#0ea5e9',
    surfaceTintHex: '#f0f9ff',
  });
  const [storeDraft, setStoreDraft] = React.useState<StoreProfile | null>(null);
  const [currenciesDraft, setCurrenciesDraft] = React.useState<CurrencyConfig[]>([]);
  const [socialsDraft, setSocialsDraft] = React.useState<SocialAccount[]>([]);
  const [analyticsDraft, setAnalyticsDraft] = React.useState<AnalyticsIntegration | null>(null);
  const [referralDraft, setReferralDraft] = React.useState<ReferralRuleConfig | null>(null);
  const [legalDrafts, setLegalDrafts] = React.useState<Record<string, LegalDocument>>({});
  const [buildDrafts, setBuildDrafts] = React.useState<Record<string, CustomBuild>>({});
  const [addonDrafts, setAddonDrafts] = React.useState<Record<string, string>>({});
  const [guideSearch, setGuideSearch] = React.useState('');
  const [productSearch, setProductSearch] = React.useState('');
  const [newSkuForm, setNewSkuForm] = React.useState({
    sku: '',
    name: '',
    category: 'Monitors & Displays',
    subcategory: '4K Monitor',
    swapGroup: 'monitor',
    priceUsd: '449',
    stockQty: '15',
  });

  React.useEffect(() => {
    apiRequest<{ needsClaim: boolean; usesEnvPasscode: boolean }>('/api/admin/auth/status')
      .then((res) => setAuthStatus(res))
      .catch(() => {});
  }, []);

  const loadAdminOverview = React.useCallback(async () => {
    if (!adminToken) return;
    const res = await apiRequest<AdminOverviewPayload>('/api/admin/overview', {
      token: adminToken,
    });
    setData(res);
    setColorDraft({
      primaryHex: res.brandColors.primaryHex,
      accentHex: res.brandColors.accentHex,
      surfaceTintHex: res.brandColors.surfaceTintHex,
    });
    setStoreDraft(res.storeProfile);
    setCurrenciesDraft(res.currencies);
    setSocialsDraft(res.socialAccounts);
    setAnalyticsDraft(res.analytics);
    setReferralDraft(res.referralRules);
    const lMap: Record<string, LegalDocument> = {};
    res.legalDocuments.forEach((doc) => {
      lMap[doc.slug] = doc;
    });
    setLegalDrafts(lMap);

    const bMap: Record<string, CustomBuild> = {};
    res.builds.forEach((b) => {
      bMap[b.slug] = b;
    });
    setBuildDrafts(bMap);

    const aMap: Record<string, string> = {};
    res.products.forEach((p) => {
      aMap[p.sku] = p.relatedAddOnSkus.join(', ');
    });
    setAddonDrafts(aMap);
  }, [adminToken]);

  React.useEffect(() => {
    if (adminToken) {
      loadAdminOverview().catch(() => {});
    }
  }, [adminToken, loadAdminOverview]);

  const showNotice = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3200);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError('');
    try {
      const endpoint = authStatus?.needsClaim ? '/api/admin/auth/claim' : '/api/admin/auth/login';
      const res = await apiRequest<{ token: string }>(endpoint, {
        method: 'POST',
        body: { passcode },
      });
      setPasscode('');
      onAdminAuthenticated(res.token);
    } catch (err) {
      setAuthError((err as Error).message);
    } finally {
      setAuthLoading(false);
    }
  };

  // Auth Gate (First-Run Claim or Admin Sign-In)
  if (!adminToken) {
    return (
      <div className="mx-auto max-w-md px-4 py-12 sm:px-6">
        <div
          className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8"
          style={{ borderRadius: 'var(--radius-card)' }}
        >
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--brand-primary)]">
            <Shield className="h-4 w-4" />
            <span>{authStatus?.needsClaim ? 'First-Run Admin Setup' : 'Store Admin Console'}</span>
          </div>
          <h1 className="font-display mt-2 text-2xl font-bold text-[var(--text-primary)]">
            {authStatus?.needsClaim ? 'Claim Store Owner Access' : 'Sign In to Admin Workspace'}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {authStatus?.needsClaim
              ? 'Set your private store owner password (minimum 8 characters) to unlock theme switching, hex colors, store setup, catalog, and legal policies.'
              : 'Enter your store owner passcode to manage themes, storefront setup, builds, catalog, and referrals.'}
          </p>

          <form onSubmit={handleAuthSubmit} className="mt-5 space-y-3">
            <div>
              <label htmlFor="admin-passcode" className="block text-xs font-semibold text-[var(--text-primary)]">
                {authStatus?.needsClaim ? 'Create Owner Password (8+ chars)' : 'Admin Passcode'}
              </label>
              <input
                id="admin-passcode"
                type="password"
                required
                minLength={authStatus?.needsClaim ? 8 : 1}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                className="mt-1 h-11 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
            </div>

            {authError && <p className="text-xs font-semibold text-red-600">{authError}</p>}

            <button
              type="submit"
              disabled={authLoading}
              className="inline-flex h-11 w-full items-center justify-center gap-2 text-sm font-semibold"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--on-primary)',
                borderRadius: 'var(--radius-button)',
              }}
            >
              <Lock className="h-4 w-4" />
              {authLoading
                ? 'Verifying...'
                : authStatus?.needsClaim
                  ? 'Set Password & Enter Admin'
                  : 'Unlock Admin Workspace'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-[var(--text-secondary)]">
        Loading Store Admin Workspace...
      </div>
    );
  }

  // Admin mutation helpers
  const handleActivateTheme = async (themeKey: ThemeKey) => {
    await apiRequest('/api/admin/themes/activate', {
      method: 'POST',
      token: adminToken,
      body: { themeKey },
    });
    await Promise.all([loadAdminOverview(), onRefreshStorefront()]);
    showNotice(`Activated theme "${themeKey}" and cleanly deactivated previous theme.`);
  };

  const handleSaveColors = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/admin/appearance/colors', {
      method: 'PUT',
      token: adminToken,
      body: colorDraft,
    });
    await Promise.all([loadAdminOverview(), onRefreshStorefront()]);
    showNotice('Validated hex brand colors applied across the active theme.');
  };

  const handleSaveStoreAndCurrencies = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeDraft) return;
    await Promise.all([
      apiRequest('/api/admin/store-profile', {
        method: 'PUT',
        token: adminToken,
        body: storeDraft,
      }),
      apiRequest('/api/admin/currencies', {
        method: 'PUT',
        token: adminToken,
        body: {
          currencies: currenciesDraft.map((c) => ({
            code: c.code,
            exchangeRateFromUsd: Number(c.exchangeRateFromUsd),
            isActive: c.isActive,
          })),
        },
      }),
      apiRequest('/api/admin/socials', {
        method: 'PUT',
        token: adminToken,
        body: { socialAccounts: socialsDraft },
      }),
    ]);
    await Promise.all([loadAdminOverview(), onRefreshStorefront()]);
    showNotice('Saved store identity, currencies, and conditional footer social icons.');
  };

  const handleSaveBuildConfig = async (slug: string) => {
    const draft = buildDrafts[slug];
    if (!draft) return;
    await apiRequest(`/api/admin/builds/${encodeURIComponent(slug)}`, {
      method: 'PUT',
      token: adminToken,
      body: {
        placementTier: draft.placementTier,
        discountTiers: draft.discountTiers,
        seo: draft.seo,
        geoSummary: draft.geoSummary,
      },
    });
    await Promise.all([loadAdminOverview(), onRefreshStorefront()]);
    showNotice(`Saved placement, tier percentages, and SEO/GEO metadata for ${draft.name}.`);
  };

  const handleSaveRelatedAddOns = async (sku: string) => {
    const raw = addonDrafts[sku] ?? '';
    const relatedAddOnSkus = raw
      .split(/[,;]/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    await apiRequest(`/api/admin/products/${encodeURIComponent(sku)}`, {
      method: 'PUT',
      token: adminToken,
      body: { relatedAddOnSkus },
    });
    await loadAdminOverview();
    showNotice(`Updated related add-ons for ${sku}.`);
  };

  const handleToggleProductSale = async (product: Product) => {
    const isCurrentlyOnSale = typeof product.salePriceUsd === 'number' && product.salePriceUsd < product.priceUsd;
    await apiRequest(`/api/admin/products/${encodeURIComponent(product.sku)}`, {
      method: 'PUT',
      token: adminToken,
      body: {
        salePriceUsd: isCurrentlyOnSale ? undefined : Math.round(product.priceUsd * 0.9),
        saleBadgeText: isCurrentlyOnSale ? undefined : '10% Storefront Sale',
      },
    });
    await loadAdminOverview();
    showNotice(
      isCurrentlyOnSale
        ? `Cleared storefront sale on ${product.sku}.`
        : `Enabled 10% storefront sale on ${product.sku}.`
    );
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/admin/products', {
      method: 'POST',
      token: adminToken,
      body: {
        sku: newSkuForm.sku,
        name: newSkuForm.name,
        category: newSkuForm.category,
        subcategory: newSkuForm.subcategory,
        swapGroup: newSkuForm.swapGroup,
        priceUsd: Number(newSkuForm.priceUsd),
        stockQty: Number(newSkuForm.stockQty),
      },
    });
    setNewSkuForm({
      sku: '',
      name: '',
      category: 'Monitors & Displays',
      subcategory: '4K Monitor',
      swapGroup: 'monitor',
      priceUsd: '449',
      stockQty: '15',
    });
    await loadAdminOverview();
    showNotice('Created new hardware SKU in catalog.');
  };

  const handleSaveMarketing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!referralDraft || !analyticsDraft) return;
    await Promise.all([
      apiRequest('/api/admin/referrals/rules', {
        method: 'PUT',
        token: adminToken,
        body: referralDraft,
      }),
      apiRequest('/api/admin/analytics', {
        method: 'PUT',
        token: adminToken,
        body: analyticsDraft,
      }),
    ]);
    await Promise.all([loadAdminOverview(), onRefreshStorefront()]);
    showNotice('Updated open-book referral rules & lightweight pixel integrations.');
  };

  const handleSaveLegalDoc = async (slug: string) => {
    const doc = legalDrafts[slug];
    if (!doc) return;
    await apiRequest(`/api/admin/legal/${encodeURIComponent(slug)}`, {
      method: 'PUT',
      token: adminToken,
      body: {
        title: doc.title,
        content: doc.content,
        isFinalized: doc.isFinalized,
      },
    });
    await Promise.all([loadAdminOverview(), onRefreshStorefront()]);
    showNotice(`Saved ${doc.title}.`);
  };

  const filteredProducts = data.products.filter(
    (p) =>
      !productSearch.trim() ||
      p.name.toLowerCase().includes(productSearch.toLowerCase()) ||
      p.sku.toLowerCase().includes(productSearch.toLowerCase())
  );

  const filteredGuide = data.adminGuide.filter(
    (g) =>
      !guideSearch.trim() ||
      g.title.toLowerCase().includes(guideSearch.toLowerCase()) ||
      g.summary.toLowerCase().includes(guideSearch.toLowerCase()) ||
      g.section.toLowerCase().includes(guideSearch.toLowerCase())
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--brand-primary)]">
            Commercial Store Template Control Center
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold text-[var(--text-primary)]">
            Space Builds Admin Dashboard
          </h1>
        </div>

        <button
          type="button"
          onClick={onAdminLogout}
          className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:border-red-500"
          style={{ borderRadius: 'var(--radius-button)' }}
        >
          Lock Admin Session
        </button>
      </div>

      {toast && (
        <div
          className="mt-4 flex items-center gap-2 border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-emerald-700"
          style={{ borderRadius: 'var(--radius-card)' }}
        >
          <Check className="h-4 w-4" />
          <span>{toast}</span>
        </div>
      )}

      {/* Admin Navigation Tabs */}
      <div className="mt-5 flex flex-wrap gap-2">
        {[
          { id: 'themes' as const, label: 'Themes & Hex Colors', icon: Palette },
          { id: 'store' as const, label: 'Store, Currencies & Socials', icon: Store },
          { id: 'builds' as const, label: 'Builds & Tiers', icon: Layers },
          { id: 'catalog' as const, label: 'Catalog & Sales', icon: Sliders },
          { id: 'marketing' as const, label: 'Referrals & Pixels', icon: Share2 },
          { id: 'legal' as const, label: 'Legal Policies', icon: FileText },
          { id: 'guide' as const, label: 'Built-In Admin Guide', icon: BookOpen },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex h-9 items-center gap-1.5 border px-3.5 text-xs font-semibold ${
                active
                  ? 'border-transparent'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
              }`}
              style={
                active
                  ? {
                      backgroundColor: 'var(--brand-primary)',
                      color: 'var(--on-primary)',
                      borderRadius: 'var(--radius-button)',
                    }
                  : { borderRadius: 'var(--radius-button)' }
              }
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: 6 Switchable Themes + Validated Hex Colors */}
      {activeTab === 'themes' && (
        <div className="mt-6 space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {data.themes.map((theme) => (
              <div
                key={theme.themeKey}
                className={`flex flex-col justify-between border p-5 ${
                  theme.isActive
                    ? 'border-[var(--brand-primary)] bg-[var(--surface-tint)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)]'
                }`}
                style={{ borderRadius: 'var(--radius-card)' }}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                    <span className="text-[var(--brand-primary)]">
                      {theme.isActive ? 'ACTIVE THEME' : theme.isDefault ? 'Default Blueprint' : 'Available Pattern'}
                    </span>
                    <span className="font-mono-num text-[var(--text-secondary)]">{theme.themeKey}</span>
                  </div>
                  <h2 className="font-display mt-1.5 text-lg font-bold text-[var(--text-primary)]">
                    {theme.displayName}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {theme.visualCharacter}
                  </p>
                  <p className="mt-2 text-xs text-[var(--text-primary)]">
                    <span className="font-semibold">Hero:</span> {theme.heroStyle}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={theme.isActive}
                  onClick={() => handleActivateTheme(theme.themeKey)}
                  className="mt-4 inline-flex h-10 w-full items-center justify-center text-xs font-semibold disabled:opacity-60"
                  style={
                    theme.isActive
                      ? {
                          backgroundColor: 'var(--bg-surface-muted)',
                          color: 'var(--text-primary)',
                          borderRadius: 'var(--radius-button)',
                        }
                      : {
                          backgroundColor: 'var(--brand-primary)',
                          color: 'var(--on-primary)',
                          borderRadius: 'var(--radius-button)',
                        }
                  }
                >
                  {theme.isActive ? 'Currently Active' : `Activate ${theme.displayName}`}
                </button>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleSaveColors}
            className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
            style={{ borderRadius: 'var(--radius-card)' }}
          >
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Validated Hex Brand Palette (Auto Contrast-Checked)
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Enter valid 6-digit hex codes (#RRGGBB). Accessible foreground text colors are computed automatically.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="hex-primary" className="block text-xs font-semibold">Primary CTA Hex</label>
                <div className="mt-1 flex gap-2">
                  <input
                    id="hex-primary"
                    type="text"
                    value={colorDraft.primaryHex}
                    onChange={(e) => setColorDraft((p) => ({ ...p, primaryHex: e.target.value }))}
                    className="font-mono-num h-10 flex-1 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                  <input
                    type="color"
                    value={colorDraft.primaryHex}
                    onChange={(e) => setColorDraft((p) => ({ ...p, primaryHex: e.target.value }))}
                    aria-label="Primary color picker"
                    className="h-10 w-10 cursor-pointer border border-[var(--border-hairline)]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="hex-accent" className="block text-xs font-semibold">Accent Hex</label>
                <div className="mt-1 flex gap-2">
                  <input
                    id="hex-accent"
                    type="text"
                    value={colorDraft.accentHex}
                    onChange={(e) => setColorDraft((p) => ({ ...p, accentHex: e.target.value }))}
                    className="font-mono-num h-10 flex-1 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                  <input
                    type="color"
                    value={colorDraft.accentHex}
                    onChange={(e) => setColorDraft((p) => ({ ...p, accentHex: e.target.value }))}
                    aria-label="Accent color picker"
                    className="h-10 w-10 cursor-pointer border border-[var(--border-hairline)]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="hex-tint" className="block text-xs font-semibold">Surface Tint Hex</label>
                <div className="mt-1 flex gap-2">
                  <input
                    id="hex-tint"
                    type="text"
                    value={colorDraft.surfaceTintHex}
                    onChange={(e) => setColorDraft((p) => ({ ...p, surfaceTintHex: e.target.value }))}
                    className="font-mono-num h-10 flex-1 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                  <input
                    type="color"
                    value={colorDraft.surfaceTintHex}
                    onChange={(e) => setColorDraft((p) => ({ ...p, surfaceTintHex: e.target.value }))}
                    aria-label="Surface tint picker"
                    className="h-10 w-10 cursor-pointer border border-[var(--border-hairline)]"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="mt-4 inline-flex h-10 items-center px-5 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--on-primary)',
                borderRadius: 'var(--radius-button)',
              }}
            >
              Apply Brand Colors Live
            </button>
          </form>
        </div>
      )}

      {/* Tab 2: Store Profile, Currencies & Conditional Footer Socials */}
      {activeTab === 'store' && storeDraft && (
        <form onSubmit={handleSaveStoreAndCurrencies} className="mt-6 space-y-6">
          <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5" style={{ borderRadius: 'var(--radius-card)' }}>
            <h2 className="font-display text-lg font-bold">Store Identity &amp; Physical Presence</h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold">Store Name</label>
                <input
                  type="text"
                  value={storeDraft.storeName}
                  onChange={(e) => setStoreDraft({ ...storeDraft, storeName: e.target.value })}
                  className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold">Tagline</label>
                <input
                  type="text"
                  value={storeDraft.tagline}
                  onChange={(e) => setStoreDraft({ ...storeDraft, tagline: e.target.value })}
                  className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold">City</label>
                <input
                  type="text"
                  value={storeDraft.city}
                  onChange={(e) => setStoreDraft({ ...storeDraft, city: e.target.value })}
                  className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold">Country</label>
                <input
                  type="text"
                  value={storeDraft.country}
                  onChange={(e) => setStoreDraft({ ...storeDraft, country: e.target.value })}
                  className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold">Physical Address</label>
                <input
                  type="text"
                  value={storeDraft.physicalAddress}
                  onChange={(e) => setStoreDraft({ ...storeDraft, physicalAddress: e.target.value })}
                  className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold">Support Email</label>
                <input
                  type="email"
                  value={storeDraft.supportEmail}
                  onChange={(e) => setStoreDraft({ ...storeDraft, supportEmail: e.target.value })}
                  className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold">Support Phone</label>
                <input
                  type="text"
                  value={storeDraft.supportPhone}
                  onChange={(e) => setStoreDraft({ ...storeDraft, supportPhone: e.target.value })}
                  className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold">About Store Description</label>
                <textarea
                  rows={2}
                  value={storeDraft.aboutText}
                  onChange={(e) => setStoreDraft({ ...storeDraft, aboutText: e.target.value })}
                  className="mt-1 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
            </div>
          </div>

          {/* Multi-Currency Exchange Rates */}
          <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5" style={{ borderRadius: 'var(--radius-card)' }}>
            <h2 className="flex items-center gap-2 font-display text-lg font-bold">
              <DollarSign className="h-4 w-4 text-[var(--brand-primary)]" />
              Multi-Currency Support (USD, GBP, KES)
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {currenciesDraft.map((cur) => (
                <div key={cur.code} className="border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-3 text-xs" style={{ borderRadius: 'var(--radius-button)' }}>
                  <div className="flex items-center justify-between font-bold">
                    <span>{cur.code} ({cur.symbol})</span>
                    <label className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={cur.isActive}
                        onChange={(e) =>
                          setCurrenciesDraft((prev) =>
                            prev.map((c) => (c.code === cur.code ? { ...c, isActive: e.target.checked } : c))
                          )
                        }
                      />
                      Active
                    </label>
                  </div>
                  <label className="mt-2 block text-[var(--text-secondary)]">Rate from 1 USD</label>
                  <input
                    type="number"
                    step="0.01"
                    value={cur.exchangeRateFromUsd}
                    onChange={(e) =>
                      setCurrenciesDraft((prev) =>
                        prev.map((c) =>
                          c.code === cur.code ? { ...c, exchangeRateFromUsd: Number(e.target.value) } : c
                        )
                      )
                    }
                    className="font-mono-num mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Conditional Footer Social Icons */}
          <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5" style={{ borderRadius: 'var(--radius-card)' }}>
            <h2 className="font-display text-lg font-bold">
              Conditional Footer Social Icons
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Only confirmed accounts with a URL or handle appear in the public footer. Zero confirmed = zero icons shown; two confirmed = only those two icons shown.
            </p>
            <div className="mt-4 space-y-2.5">
              {socialsDraft.map((soc) => (
                <div
                  key={soc.id}
                  className="grid grid-cols-1 items-center gap-2 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-3 text-xs sm:grid-cols-12"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  <span className="font-bold sm:col-span-2">{soc.label}</span>
                  <input
                    type="text"
                    value={soc.handleOrUrl}
                    placeholder={`https://... or @handle for ${soc.label}`}
                    onChange={(e) =>
                      setSocialsDraft((prev) =>
                        prev.map((s) => (s.id === soc.id ? { ...s, handleOrUrl: e.target.value } : s))
                      )
                    }
                    className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 sm:col-span-7"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                  <label className="inline-flex items-center gap-2 font-semibold sm:col-span-3">
                    <input
                      type="checkbox"
                      checked={soc.isConfirmed}
                      onChange={(e) =>
                        setSocialsDraft((prev) =>
                          prev.map((s) => (s.id === soc.id ? { ...s, isConfirmed: e.target.checked } : s))
                        )
                      }
                    />
                    Confirm in Footer
                  </label>
                </div>
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex h-11 items-center px-6 text-sm font-semibold"
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--on-primary)',
              borderRadius: 'var(--radius-button)',
            }}
          >
            Save Store Identity, Currencies &amp; Socials
          </button>
        </form>
      )}

      {/* Tab 3: Builds, Tiered Discounts & Per-Build SEO/GEO */}
      {activeTab === 'builds' && (
        <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {data.builds.map((build) => {
            const draft = buildDrafts[build.slug] || build;
            return (
              <div
                key={build.id}
                className="space-y-4 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
                style={{ borderRadius: 'var(--radius-card)' }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[var(--brand-primary)]">
                      {build.personaTag}
                    </p>
                    <h2 className="font-display text-lg font-bold">{build.name}</h2>
                  </div>
                  <select
                    value={draft.placementTier}
                    onChange={(e) =>
                      setBuildDrafts((prev) => ({
                        ...prev,
                        [build.slug]: {
                          ...draft,
                          placementTier: e.target.value as 'primary_hero' | 'secondary',
                        },
                      }))
                    }
                    aria-label={`Placement tier for ${build.name}`}
                    className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2 text-xs font-semibold"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    <option value="primary_hero">Primary Hero</option>
                    <option value="secondary">Secondary Ecosystem</option>
                  </select>
                </div>

                {/* Tiered Bundle Discount Percentages */}
                <div>
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    Tiered Bundle Discounts ({build.slots.length} slots)
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {draft.discountTiers.map((tier, tIdx) => (
                      <div
                        key={tier.id}
                        className="border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-2 text-xs"
                        style={{ borderRadius: 'var(--radius-button)' }}
                      >
                        <span className="block text-[11px] text-[var(--text-secondary)]">
                          {tier.minCompletionPercent}%+ Slots
                        </span>
                        <div className="mt-1 flex items-center gap-1">
                          <input
                            type="number"
                            min={0}
                            max={50}
                            step={0.5}
                            value={tier.discountPercent}
                            aria-label={`${build.name} ${tier.minCompletionPercent}% tier discount`}
                            onChange={(e) => {
                              const nextVal = Number(e.target.value);
                              setBuildDrafts((prev) => ({
                                ...prev,
                                [build.slug]: {
                                  ...draft,
                                  discountTiers: draft.discountTiers.map((t, i) =>
                                    i === tIdx ? { ...t, discountPercent: nextVal } : t
                                  ),
                                },
                              }));
                            }}
                            className="font-mono-num h-8 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs font-bold"
                            style={{ borderRadius: 'var(--radius-button)' }}
                          />
                          <span className="font-bold">%</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Per-Build SEO & GEO Editor */}
                <div className="space-y-2 text-xs">
                  <div>
                    <label className="block font-semibold text-[var(--text-primary)]">SEO Title</label>
                    <input
                      type="text"
                      value={draft.seo.title}
                      onChange={(e) =>
                        setBuildDrafts((prev) => ({
                          ...prev,
                          [build.slug]: {
                            ...draft,
                            seo: { ...draft.seo, title: e.target.value },
                          },
                        }))
                      }
                      className="mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[var(--text-primary)]">
                      GEO Summary (Generative Engine Optimization)
                    </label>
                    <textarea
                      rows={2}
                      value={draft.geoSummary}
                      onChange={(e) =>
                        setBuildDrafts((prev) => ({
                          ...prev,
                          [build.slug]: { ...draft, geoSummary: e.target.value },
                        }))
                      }
                      className="mt-1 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-2.5 text-xs"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleSaveBuildConfig(build.slug)}
                  className="inline-flex h-9 items-center px-4 text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--brand-primary)',
                    color: 'var(--on-primary)',
                    borderRadius: 'var(--radius-button)',
                  }}
                >
                  Save {build.name} Settings
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Tab 4: Catalog & Storefront Sales */}
      {activeTab === 'catalog' && (
        <div className="mt-6 space-y-6">
          <form
            onSubmit={handleCreateProduct}
            className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
            style={{ borderRadius: 'var(--radius-card)' }}
          >
            <h2 className="flex items-center gap-2 font-display text-base font-bold">
              <Plus className="h-4 w-4 text-[var(--brand-primary)]" />
              Add New Hardware SKU
            </h2>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-6">
              <input
                type="text"
                required
                placeholder="SKU (e.g. SB-MON-099)"
                value={newSkuForm.sku}
                onChange={(e) => setNewSkuForm((p) => ({ ...p, sku: e.target.value }))}
                className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs sm:col-span-1"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
              <input
                type="text"
                required
                placeholder="Product Name"
                value={newSkuForm.name}
                onChange={(e) => setNewSkuForm((p) => ({ ...p, name: e.target.value }))}
                className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs sm:col-span-2"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
              <input
                type="text"
                required
                placeholder="SwapGroup (monitor, laptop...)"
                value={newSkuForm.swapGroup}
                onChange={(e) => setNewSkuForm((p) => ({ ...p, swapGroup: e.target.value }))}
                className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs sm:col-span-1"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
              <input
                type="number"
                required
                placeholder="USD Price"
                value={newSkuForm.priceUsd}
                onChange={(e) => setNewSkuForm((p) => ({ ...p, priceUsd: e.target.value }))}
                className="font-mono-num h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs sm:col-span-1"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
              <button
                type="submit"
                className="h-9 text-xs font-semibold sm:col-span-1"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--on-primary)',
                  borderRadius: 'var(--radius-button)',
                }}
              >
                Create SKU
              </button>
            </div>
          </form>

          <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5" style={{ borderRadius: 'var(--radius-card)' }}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-bold">
                Catalog Inventory &amp; Storefront Sale Toggles ({filteredProducts.length} SKUs)
              </h2>
              <input
                type="search"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Filter SKUs..."
                className="h-9 w-56 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
            </div>

            <div className="mt-4 divide-y divide-[var(--border-hairline)] text-xs">
              {filteredProducts.map((prod) => {
                const onSale = typeof prod.salePriceUsd === 'number' && prod.salePriceUsd < prod.priceUsd;
                return (
                  <div key={prod.sku} className="space-y-2 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-bold text-[var(--text-primary)]">
                          {prod.name} <span className="font-mono-num text-[var(--text-secondary)]">({prod.sku})</span>
                        </p>
                        <p className="text-[var(--text-secondary)]">
                          {prod.category} · SwapGroup: {prod.swapGroup} · Stock: {prod.stockQty}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono-num font-bold">
                          ${prod.priceUsd} USD
                          {onSale && <span className="ml-1.5 text-amber-600">(Sale ${prod.salePriceUsd})</span>}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleToggleProductSale(prod)}
                          className={`h-8 border px-3 font-semibold ${
                            onSale
                              ? 'border-amber-600 text-amber-600'
                              : 'border-[var(--border-hairline)] text-[var(--text-primary)]'
                          }`}
                          style={{ borderRadius: 'var(--radius-button)' }}
                        >
                          {onSale ? 'Clear Sale' : 'Enable 10% Sale'}
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                        Related Add-On SKUs:
                      </span>
                      <input
                        type="text"
                        value={addonDrafts[prod.sku] ?? ''}
                        onChange={(e) =>
                          setAddonDrafts((prev) => ({ ...prev, [prod.sku]: e.target.value }))
                        }
                        aria-label={`Related add-ons for ${prod.sku}`}
                        placeholder="e.g. SB-PER-002, SB-ACC-001"
                        className="font-mono-num h-8 flex-1 min-w-[200px] border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5 text-xs"
                        style={{ borderRadius: 'var(--radius-button)' }}
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveRelatedAddOns(prod.sku)}
                        className="h-8 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-[11px] font-semibold hover:border-[var(--brand-primary)]"
                        style={{ borderRadius: 'var(--radius-button)' }}
                      >
                        Save Add-Ons
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Tab 5: Open-Book Referrals & Analytics Pixels */}
      {activeTab === 'marketing' && referralDraft && analyticsDraft && (
        <form onSubmit={handleSaveMarketing} className="mt-6 space-y-6">
          <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5" style={{ borderRadius: 'var(--radius-card)' }}>
            <h2 className="font-display text-lg font-bold">Open-Book Referral Commission Rules</h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3 text-xs">
              <label className="flex items-center gap-2 font-semibold sm:col-span-3">
                <input
                  type="checkbox"
                  checked={referralDraft.isEnabled}
                  onChange={(e) => setReferralDraft({ ...referralDraft, isEnabled: e.target.checked })}
                />
                Enable Customer Referral Program
              </label>
              <div>
                <label className="block font-semibold">Commission Model</label>
                <select
                  value={referralDraft.commissionModel}
                  onChange={(e) =>
                    setReferralDraft({
                      ...referralDraft,
                      commissionModel: e.target.value as ReferralRuleConfig['commissionModel'],
                    })
                  }
                  className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  <option value="percentage">Percentage</option>
                  <option value="flat">Flat USD Bonus</option>
                  <option value="tiered_order_value">Tiered Order Value</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold">Base Rate (%)</label>
                <input
                  type="number"
                  step="0.5"
                  value={referralDraft.baseRatePercent}
                  onChange={(e) =>
                    setReferralDraft({ ...referralDraft, baseRatePercent: Number(e.target.value) })
                  }
                  className="font-mono-num mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
              <div>
                <label className="block font-semibold">Return Hold Window (Days)</label>
                <input
                  type="number"
                  value={referralDraft.returnHoldDays}
                  onChange={(e) =>
                    setReferralDraft({ ...referralDraft, returnHoldDays: Number(e.target.value) })
                  }
                  className="font-mono-num mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
            </div>
          </div>

          <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5" style={{ borderRadius: 'var(--radius-card)' }}>
            <h2 className="font-display text-lg font-bold">
              Lightweight Search Verification &amp; Ad Tracking Inputs
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
              <div>
                <label className="block font-semibold">Google Search Console Verification Meta</label>
                <input
                  type="text"
                  value={analyticsDraft.googleSearchConsoleMeta}
                  onChange={(e) =>
                    setAnalyticsDraft({ ...analyticsDraft, googleSearchConsoleMeta: e.target.value })
                  }
                  className="font-mono-num mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
              <div>
                <label className="block font-semibold">Bing Webmaster Verification Meta</label>
                <input
                  type="text"
                  value={analyticsDraft.bingSearchConsoleMeta}
                  onChange={(e) =>
                    setAnalyticsDraft({ ...analyticsDraft, bingSearchConsoleMeta: e.target.value })
                  }
                  className="font-mono-num mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
              <div>
                <label className="block font-semibold">Google Analytics 4 (G-XXXX)</label>
                <input
                  type="text"
                  value={analyticsDraft.ga4MeasurementId}
                  onChange={(e) =>
                    setAnalyticsDraft({ ...analyticsDraft, ga4MeasurementId: e.target.value })
                  }
                  className="font-mono-num mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
              <div>
                <label className="block font-semibold">Meta Pixel ID</label>
                <input
                  type="text"
                  value={analyticsDraft.metaPixelId}
                  onChange={(e) =>
                    setAnalyticsDraft({ ...analyticsDraft, metaPixelId: e.target.value })
                  }
                  className="font-mono-num mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
              <div>
                <label className="block font-semibold">TikTok Pixel ID</label>
                <input
                  type="text"
                  value={analyticsDraft.tiktokPixelId}
                  onChange={(e) =>
                    setAnalyticsDraft({ ...analyticsDraft, tiktokPixelId: e.target.value })
                  }
                  className="font-mono-num mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
              <div>
                <label className="block font-semibold">Google Ads Tag ID</label>
                <input
                  type="text"
                  value={analyticsDraft.googleAdsId}
                  onChange={(e) =>
                    setAnalyticsDraft({ ...analyticsDraft, googleAdsId: e.target.value })
                  }
                  className="font-mono-num mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex h-11 items-center px-6 text-sm font-semibold"
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--on-primary)',
              borderRadius: 'var(--radius-button)',
            }}
          >
            Save Referrals &amp; Tracking
          </button>
        </form>
      )}

      {/* Tab 6: Editable Legal & Return Policies */}
      {activeTab === 'legal' && (
        <div className="mt-6 space-y-6">
          {Object.values(legalDrafts).map((doc) => (
            <div
              key={doc.slug}
              className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
              style={{ borderRadius: 'var(--radius-card)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold">{doc.title}</h2>
                <label className="inline-flex items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={doc.isFinalized}
                    onChange={(e) =>
                      setLegalDrafts((prev) => ({
                        ...prev,
                        [doc.slug]: { ...doc, isFinalized: e.target.checked },
                      }))
                    }
                  />
                  Published (Uncheck for Store Draft Notice)
                </label>
              </div>
              <textarea
                rows={4}
                value={doc.content}
                onChange={(e) =>
                  setLegalDrafts((prev) => ({
                    ...prev,
                    [doc.slug]: { ...doc, content: e.target.value },
                  }))
                }
                className="mt-3 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-3 text-sm"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
              <button
                type="button"
                onClick={() => handleSaveLegalDoc(doc.slug)}
                className="mt-3 inline-flex h-9 items-center px-4 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--on-primary)',
                  borderRadius: 'var(--radius-button)',
                }}
              >
                Save {doc.title}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Tab 7: Built-In Searchable Admin Guide */}
      {activeTab === 'guide' && (
        <div className="mt-6 space-y-4">
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
            <input
              type="search"
              value={guideSearch}
              onChange={(e) => setGuideSearch(e.target.value)}
              placeholder="Search operational guide (themes, swaps, hex, socials...)"
              className="h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-9 pr-3 text-sm"
              style={{ borderRadius: 'var(--radius-button)' }}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredGuide.map((article) => (
              <article
                key={article.id}
                className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
                style={{ borderRadius: 'var(--radius-card)' }}
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--brand-primary)]">
                  {article.section}
                </p>
                <h2 className="font-display mt-1 text-base font-bold text-[var(--text-primary)]">
                  {article.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {article.summary}
                </p>
                <ol className="mt-3 list-inside list-decimal space-y-1 text-xs text-[var(--text-primary)]">
                  {article.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </article>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
