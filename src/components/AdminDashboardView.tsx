import React from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  DollarSign,
  FileText,
  HelpCircle,
  Layers,
  Lock,
  Package,
  Palette,
  Plus,
  Search,
  Share2,
  Shield,
  Sliders,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AdminGuideArticle,
  AnalyticsIntegration,
  BrandColorScheme,
  CurrencyConfig,
  CustomBuild,
  CustomerPromotion,
  DiscountPrecedenceRule,
  LegalDocument,
  Order,
  Product,
  ReferralLedgerEntry,
  ReferralRuleConfig,
  SocialAccount,
  StorefrontFaqItem,
  StorefrontFaqTopic,
  StoreProfile,
  ThemeConfig,
  ThemeKey,
} from '../types';
import { apiRequest } from '../lib/api';
import { STOREFRONT_FAQ_TOPIC_OPTIONS, getTopicLabelForFaqTopic } from '../lib/storefrontFaqs';
import { getThemePreset } from '../lib/themePresets';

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
  storefrontFaqs: StorefrontFaqItem[];
  analytics: AnalyticsIntegration;
  referralRules: ReferralRuleConfig;
  referralLedger: ReferralLedgerEntry[];
  adminGuide: AdminGuideArticle[];
  products: Product[];
  builds: CustomBuild[];
  orders: Order[];
  promotions: CustomerPromotion[];
}

type AdminTab =
  | 'colors'
  | 'store'
  | 'builds'
  | 'catalog'
  | 'orders'
  | 'marketing'
  | 'faqs'
  | 'legal'
  | 'guide';

const SWAP_GROUP_OPTIONS = [
  'workstation_desktop',
  'developer_laptop',
  'office_laptop',
  'gaming_system',
  'creator_system',
  'ai_gpu',
  'nvme_storage',
  'ddr5_kit',
  'monitor_display',
  'monitor_arm',
  'keyboard_input',
  'mouse_input',
  'drawing_tablet',
  'creator_webcam',
  'creator_mic',
  'headset_audio',
  'creator_light',
  'dock_hub',
  'laptop_bag',
  'stylus_pen',
  'ups_power',
  'mobile_phone',
  'mobile_tablet',
  'mobile_watch',
  'mobile_case',
  'mobile_power_audio',
];

const CATEGORY_OPTIONS = [
  'Workstations & Desktops',
  'Laptops & Mobile Workstations',
  'Monitors & Displays',
  'Input & Creative Tools',
  'Audio & Creator Gear',
  'GPUs & Storage Hardware',
  'Power, Docks & Accessories',
  'Mobile Ecosystem',
];

interface AdminHelpTipProps {
  article?: AdminGuideArticle;
  fallbackTitle: string;
  fallbackBody: string;
  onOpenFullGuide?: () => void;
}

const AdminHelpTip: React.FC<AdminHelpTipProps> = ({
  article,
  fallbackTitle,
  fallbackBody,
  onOpenFullGuide,
}) => {
  const [open, setOpen] = React.useState(false);

  return (
    <div className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        className="inline-flex h-7 w-7 items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary-ink)]"
        style={{ borderRadius: 'var(--radius-button)' }}
        aria-label={`Help: ${article?.title || fallbackTitle}`}
        aria-expanded={open}
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>

      {open && (
        <div
          className="sb-panel-reveal absolute right-0 top-8 z-30 w-72 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 text-xs shadow-lg sm:w-80"
          style={{ borderRadius: 'var(--radius-card)' }}
          role="dialog"
          aria-label="Admin contextual guidance"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="font-display font-bold text-[var(--text-primary)]">
              {article?.title || fallbackTitle}
            </p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              aria-label="Close help"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-1 leading-relaxed text-[var(--text-secondary)]">
            {article?.summary || fallbackBody}
          </p>
          {article?.steps && article.steps.length > 0 && (
            <ol className="mt-2 list-inside list-decimal space-y-1 text-[11px] text-[var(--text-primary)]">
              {article.steps.slice(0, 3).map((st) => (
                <li key={st}>{st}</li>
              ))}
            </ol>
          )}
          {onOpenFullGuide && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenFullGuide();
              }}
              className="mt-2.5 text-[11px] font-semibold text-[var(--brand-primary-ink)] hover:underline"
            >
              View full Admin Guide →
            </button>
          )}
        </div>
      )}
    </div>
  );
};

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
  const [activeTab, setActiveTab] = React.useState<AdminTab>('colors');
  const [toast, setToast] = React.useState('');
  const [errorBanner, setErrorBanner] = React.useState('');

  // Editable form drafts
  const [colorDraft, setColorDraft] = React.useState({
    primaryHex: '#0284c7',
    accentHex: '#38bdf8',
    surfaceTintHex: '#f0f9ff',
  });
  const [storeDraft, setStoreDraft] = React.useState<StoreProfile | null>(null);
  const [currenciesDraft, setCurrenciesDraft] = React.useState<CurrencyConfig[]>([]);
  const [socialsDraft, setSocialsDraft] = React.useState<SocialAccount[]>([]);
  const [analyticsDraft, setAnalyticsDraft] = React.useState<AnalyticsIntegration | null>(null);
  const [referralDraft, setReferralDraft] = React.useState<ReferralRuleConfig | null>(null);
  const [legalDrafts, setLegalDrafts] = React.useState<Record<string, LegalDocument>>({});
  const [faqDrafts, setFaqDrafts] = React.useState<Record<string, StorefrontFaqItem>>({});
  const [newFaqForm, setNewFaqForm] = React.useState({
    topic: 'builds' as StorefrontFaqTopic,
    question: '',
    answer: '',
    relatedLinkLabel: '',
    relatedLinkPath: '',
    displayOrder: '10',
    isActive: true,
  });
  const [buildDrafts, setBuildDrafts] = React.useState<Record<string, CustomBuild>>({});
  const [addonDrafts, setAddonDrafts] = React.useState<Record<string, string>>({});
  const [productEditDrafts, setProductEditDrafts] = React.useState<
    Record<string, { priceUsd: string; stockQty: string; imageUrl: string; isActive: boolean }>
  >({});

  // Create Build & Create SKU & Category Rename
  const [createBuildOpen, setCreateBuildOpen] = React.useState(false);
  const [newBuildForm, setNewBuildForm] = React.useState({
    name: '',
    personaTag: 'Custom Studio Setup',
    placementTier: 'secondary' as 'primary_hero' | 'secondary',
    heroHeadline: '',
    heroSubcopy: '',
  });

  const [newSkuForm, setNewSkuForm] = React.useState({
    sku: '',
    name: '',
    brand: '',
    category: 'Monitors & Displays',
    subcategory: '4K Monitor',
    swapGroup: 'monitor_display',
    priceUsd: '449',
    stockQty: '15',
    imageUrl: '',
  });

  const [renameCatOldSlug, setRenameCatOldSlug] = React.useState('');
  const [renameCatNewName, setRenameCatNewName] = React.useState('');

  // Orders & Promos
  const [orderStatusDrafts, setOrderStatusDrafts] = React.useState<
    Record<string, { status: Order['status']; note: string; location: string }>
  >({});
  const [newPromoForm, setNewPromoForm] = React.useState({
    code: '',
    title: '',
    discountPercent: '10',
    minSpendUsd: '500',
    expiresAt: '2027-12-31',
  });

  const [guideSearch, setGuideSearch] = React.useState('');
  const [productSearch, setProductSearch] = React.useState('');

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
    setStoreDraft({
      ...res.storeProfile,
      discountPrecedence: res.storeProfile.discountPrecedence || 'stack_both',
    });
    setCurrenciesDraft(res.currencies);
    setSocialsDraft(res.socialAccounts);
    setAnalyticsDraft(res.analytics);
    setReferralDraft(res.referralRules);

    const lMap: Record<string, LegalDocument> = {};
    res.legalDocuments.forEach((doc) => {
      lMap[doc.slug] = doc;
    });
    setLegalDrafts(lMap);

    const fMap: Record<string, StorefrontFaqItem> = {};
    (res.storefrontFaqs || []).forEach((faq) => {
      fMap[faq.id] = faq;
    });
    setFaqDrafts(fMap);
    setNewFaqForm((prev) => ({
      ...prev,
      displayOrder: String((res.storefrontFaqs?.length || 0) + 1),
    }));

    const bMap: Record<string, CustomBuild> = {};
    res.builds.forEach((b) => {
      bMap[b.slug] = b;
    });
    setBuildDrafts(bMap);

    const aMap: Record<string, string> = {};
    const pMap: Record<string, { priceUsd: string; stockQty: string; imageUrl: string; isActive: boolean }> = {};
    res.products.forEach((p) => {
      aMap[p.sku] = p.relatedAddOnSkus.join(', ');
      pMap[p.sku] = {
        priceUsd: String(p.priceUsd),
        stockQty: String(p.stockQty),
        imageUrl: p.imageUrl || '',
        isActive: p.isActive,
      };
    });
    setAddonDrafts(aMap);
    setProductEditDrafts(pMap);

    const oMap: Record<string, { status: Order['status']; note: string; location: string }> = {};
    res.orders.forEach((o) => {
      oMap[o.orderNumber] = {
        status: o.status,
        note: '',
        location: `${res.storeProfile.city} Dispatch`,
      };
    });
    setOrderStatusDrafts(oMap);
  }, [adminToken]);

  React.useEffect(() => {
    if (adminToken) {
      loadAdminOverview().catch((err) => setErrorBanner((err as Error).message));
    }
  }, [adminToken, loadAdminOverview]);

  const showNotice = (msg: string) => {
    setErrorBanner('');
    setToast(msg);
    window.setTimeout(() => setToast(''), 3500);
  };

  const findGuideArticle = (keyword: string) =>
    data?.adminGuide.find(
      (g) =>
        g.section.toLowerCase().includes(keyword.toLowerCase()) ||
        g.title.toLowerCase().includes(keyword.toLowerCase()) ||
        g.slug.toLowerCase().includes(keyword.toLowerCase())
    );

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
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--brand-primary-ink)]">
            <Shield className="h-4 w-4" />
            <span>{authStatus?.needsClaim ? 'First-Run Admin Setup' : 'Store Admin Console'}</span>
          </div>
          <h1 className="font-display mt-2 text-2xl font-bold text-[var(--text-primary)]">
            {authStatus?.needsClaim ? 'Claim Store Owner Access' : 'Sign In to Admin Workspace'}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {authStatus?.needsClaim
              ? 'Set your private store owner password (minimum 8 characters) to unlock themes, hex colors, store setup, builds, orders, and legal policies.'
              : 'Enter your store owner passcode to manage themes, storefront setup, builds, catalog, orders, brand colors, and referrals.'}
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

            {authError && <p className="text-xs font-semibold text-[var(--status-danger-ink)]">{authError}</p>}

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

  // Admin mutation helpers (all guarded by try/catch for clean error surfacing)
  const handleActivateTheme = async (themeKey: ThemeKey) => {
    setErrorBanner('');
    try {
      await apiRequest('/api/admin/themes/activate', {
        method: 'POST',
        token: adminToken,
        body: { themeKey },
      });
      await Promise.all([loadAdminOverview(), onRefreshStorefront()]);
      showNotice(`Activated storefront theme "${themeKey}".`);
    } catch (err) {
      setErrorBanner((err as Error).message);
    }
  };

  const handleSaveColors = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner('');
    try {
      await apiRequest('/api/admin/appearance/colors', {
        method: 'PUT',
        token: adminToken,
        body: colorDraft,
      });
      await Promise.all([loadAdminOverview(), onRefreshStorefront()]);
      showNotice('Validated hex brand colors applied across the storefront.');
    } catch (err) {
      setErrorBanner((err as Error).message);
    }
  };

  const handleSaveStoreAndCurrencies = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeDraft) return;
    setErrorBanner('');
    try {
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
      showNotice('Saved store identity, discount rule, currencies, and conditional socials.');
    } catch (err) {
      setErrorBanner((err as Error).message);
    }
  };

  const handleSaveBuildConfig = async (slug: string) => {
    const draft = buildDrafts[slug];
    if (!draft) return;
    setErrorBanner('');
    try {
      await apiRequest(`/api/admin/builds/${encodeURIComponent(slug)}`, {
        method: 'PUT',
        token: adminToken,
        body: {
          placementTier: draft.placementTier,
          isActive: draft.isActive,
          heroHeadline: draft.heroHeadline,
          heroSubcopy: draft.heroSubcopy,
          slots: draft.slots,
          discountTiers: draft.discountTiers,
          seo: draft.seo,
          geoSummary: draft.geoSummary,
        },
      });
      await Promise.all([loadAdminOverview(), onRefreshStorefront()]);
      showNotice(`Saved placement, slot rules, tier percentages, and SEO/GEO for ${draft.name}.`);
    } catch (err) {
      setErrorBanner((err as Error).message);
    }
  };

  const handleCreateBuild = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner('');
    try {
      await apiRequest('/api/admin/builds', {
        method: 'POST',
        token: adminToken,
        body: newBuildForm,
      });
      setNewBuildForm({
        name: '',
        personaTag: 'Custom Studio Setup',
        placementTier: 'secondary',
        heroHeadline: '',
        heroSubcopy: '',
      });
      setCreateBuildOpen(false);
      await Promise.all([loadAdminOverview(), onRefreshStorefront()]);
      showNotice('Created new modular custom build.');
    } catch (err) {
      setErrorBanner((err as Error).message);
    }
  };

  const handleSaveProductRow = async (prod: Product) => {
    const edit = productEditDrafts[prod.sku];
    if (!edit) return;
    setErrorBanner('');
    try {
      await apiRequest(`/api/admin/products/${encodeURIComponent(prod.sku)}`, {
        method: 'PUT',
        token: adminToken,
        body: {
          priceUsd: Math.max(1, Number(edit.priceUsd) || prod.priceUsd),
          stockQty: Math.max(0, Number(edit.stockQty) || 0),
          imageUrl: edit.imageUrl.trim() || undefined,
          isActive: edit.isActive,
        },
      });
      await Promise.all([loadAdminOverview(), onRefreshStorefront()]);
      showNotice(`Updated pricing, stock, and media for ${prod.sku}.`);
    } catch (err) {
      setErrorBanner((err as Error).message);
    }
  };

  const handleSaveRelatedAddOns = async (sku: string) => {
    const raw = addonDrafts[sku] ?? '';
    const relatedAddOnSkus = raw
      .split(/[,;]/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    setErrorBanner('');
    try {
      await apiRequest(`/api/admin/products/${encodeURIComponent(sku)}`, {
        method: 'PUT',
        token: adminToken,
        body: { relatedAddOnSkus },
      });
      await loadAdminOverview();
      showNotice(`Updated related add-ons for ${sku}.`);
    } catch (err) {
      setErrorBanner((err as Error).message);
    }
  };

  const handleToggleProductSale = async (product: Product) => {
    const isCurrentlyOnSale = typeof product.salePriceUsd === 'number' && product.salePriceUsd < product.priceUsd;
    setErrorBanner('');
    try {
      await apiRequest(`/api/admin/products/${encodeURIComponent(product.sku)}`, {
        method: 'PUT',
        token: adminToken,
        body: {
          salePriceUsd: isCurrentlyOnSale ? undefined : Math.round(product.priceUsd * 0.9),
          saleBadgeText: isCurrentlyOnSale ? undefined : '10% Storefront Sale',
        },
      });
      await Promise.all([loadAdminOverview(), onRefreshStorefront()]);
      showNotice(
        isCurrentlyOnSale
          ? `Cleared storefront sale on ${product.sku}.`
          : `Enabled 10% storefront sale on ${product.sku}.`
      );
    } catch (err) {
      setErrorBanner((err as Error).message);
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner('');
    try {
      await apiRequest('/api/admin/products', {
        method: 'POST',
        token: adminToken,
        body: {
          sku: newSkuForm.sku,
          name: newSkuForm.name,
          brand: newSkuForm.brand || undefined,
          category: newSkuForm.category,
          subcategory: newSkuForm.subcategory,
          swapGroup: newSkuForm.swapGroup,
          priceUsd: Number(newSkuForm.priceUsd),
          stockQty: Number(newSkuForm.stockQty),
          imageUrl: newSkuForm.imageUrl.trim() || undefined,
        },
      });
      setNewSkuForm({
        sku: '',
        name: '',
        brand: '',
        category: 'Monitors & Displays',
        subcategory: '4K Monitor',
        swapGroup: 'monitor_display',
        priceUsd: '449',
        stockQty: '15',
        imageUrl: '',
      });
      await Promise.all([loadAdminOverview(), onRefreshStorefront()]);
      showNotice('Created new hardware SKU in catalog.');
    } catch (err) {
      setErrorBanner((err as Error).message);
    }
  };

  const handleRenameCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameCatOldSlug || !renameCatNewName.trim()) return;
    setErrorBanner('');
    try {
      const res = await apiRequest<{ updatedCount: number }>('/api/admin/categories/rename', {
        method: 'POST',
        token: adminToken,
        body: { oldSlug: renameCatOldSlug, newName: renameCatNewName.trim() },
      });
      setRenameCatNewName('');
      await Promise.all([loadAdminOverview(), onRefreshStorefront()]);
      showNotice(`Renamed category across ${res.updatedCount} SKUs.`);
    } catch (err) {
      setErrorBanner((err as Error).message);
    }
  };

  const handleUpdateOrder = async (orderNumber: string) => {
    const draft = orderStatusDrafts[orderNumber];
    if (!draft) return;
    setErrorBanner('');
    try {
      await apiRequest(`/api/admin/orders/${encodeURIComponent(orderNumber)}`, {
        method: 'PUT',
        token: adminToken,
        body: {
          status: draft.status,
          statusLabel: draft.note.trim() ? `Order ${draft.status}` : undefined,
          location: draft.location,
          note: draft.note,
        },
      });
      await loadAdminOverview();
      showNotice(`Updated order ${orderNumber} to ${draft.status}.`);
    } catch (err) {
      setErrorBanner((err as Error).message);
    }
  };

  const handleSaveMarketing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!referralDraft || !analyticsDraft) return;
    setErrorBanner('');
    try {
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
    } catch (err) {
      setErrorBanner((err as Error).message);
    }
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner('');
    try {
      await apiRequest('/api/admin/promotions', {
        method: 'POST',
        token: adminToken,
        body: {
          code: newPromoForm.code,
          title: newPromoForm.title,
          discountPercent: Number(newPromoForm.discountPercent),
          minSpendUsd: Number(newPromoForm.minSpendUsd),
          expiresAt: newPromoForm.expiresAt,
        },
      });
      setNewPromoForm({
        code: '',
        title: '',
        discountPercent: '10',
        minSpendUsd: '500',
        expiresAt: '2027-12-31',
      });
      await loadAdminOverview();
      showNotice('Saved customer promotion code.');
    } catch (err) {
      setErrorBanner((err as Error).message);
    }
  };

  const handleDeletePromo = async (code: string) => {
    setErrorBanner('');
    try {
      await apiRequest(`/api/admin/promotions/${encodeURIComponent(code)}`, {
        method: 'DELETE',
        token: adminToken,
      });
      await loadAdminOverview();
      showNotice(`Removed promo code ${code}.`);
    } catch (err) {
      setErrorBanner((err as Error).message);
    }
  };

  const handleUpdateLedgerStatus = async (
    entryId: string,
    status: ReferralLedgerEntry['status']
  ) => {
    setErrorBanner('');
    try {
      await apiRequest(`/api/admin/referrals/ledger/${encodeURIComponent(entryId)}`, {
        method: 'PUT',
        token: adminToken,
        body: { status },
      });
      await loadAdminOverview();
      showNotice(`Marked referral payout entry ${entryId} as ${status}.`);
    } catch (err) {
      setErrorBanner((err as Error).message);
    }
  };

  const handleSaveLegalDoc = async (slug: string) => {
    const doc = legalDrafts[slug];
    if (!doc) return;
    setErrorBanner('');
    try {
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
    } catch (err) {
      setErrorBanner((err as Error).message);
    }
  };

  const handleCreateFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner('');
    try {
      await apiRequest('/api/admin/faqs', {
        method: 'POST',
        token: adminToken,
        body: {
          topic: newFaqForm.topic,
          topicLabel: getTopicLabelForFaqTopic(newFaqForm.topic),
          question: newFaqForm.question,
          answer: newFaqForm.answer,
          relatedLinkLabel: newFaqForm.relatedLinkLabel.trim() || undefined,
          relatedLinkPath: newFaqForm.relatedLinkPath.trim() || undefined,
          displayOrder: Number(newFaqForm.displayOrder) || 1,
          isActive: newFaqForm.isActive,
        },
      });
      setNewFaqForm({
        topic: 'builds',
        question: '',
        answer: '',
        relatedLinkLabel: '',
        relatedLinkPath: '',
        displayOrder: String((data.storefrontFaqs?.length || 0) + 2),
        isActive: true,
      });
      await Promise.all([loadAdminOverview(), onRefreshStorefront()]);
      showNotice('Created new storefront FAQ item.');
    } catch (err) {
      setErrorBanner((err as Error).message);
    }
  };

  const handleSaveFaq = async (id: string) => {
    const draft = faqDrafts[id];
    if (!draft) return;
    setErrorBanner('');
    try {
      await apiRequest(`/api/admin/faqs/${encodeURIComponent(id)}`, {
        method: 'PUT',
        token: adminToken,
        body: {
          topic: draft.topic,
          topicLabel: getTopicLabelForFaqTopic(draft.topic),
          question: draft.question,
          answer: draft.answer,
          relatedLinkLabel: draft.relatedLinkLabel ?? '',
          relatedLinkPath: draft.relatedLinkPath ?? '',
          displayOrder: Number(draft.displayOrder) || 1,
          isActive: draft.isActive,
        },
      });
      await Promise.all([loadAdminOverview(), onRefreshStorefront()]);
      showNotice(`Saved FAQ "${draft.question.slice(0, 48)}${draft.question.length > 48 ? '...' : ''}".`);
    } catch (err) {
      setErrorBanner((err as Error).message);
    }
  };

  const handleDeleteFaq = async (id: string) => {
    setErrorBanner('');
    try {
      await apiRequest(`/api/admin/faqs/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        token: adminToken,
      });
      await Promise.all([loadAdminOverview(), onRefreshStorefront()]);
      showNotice('Removed storefront FAQ item.');
    } catch (err) {
      setErrorBanner((err as Error).message);
    }
  };

  const distinctCategories = Array.from(
    new Map(data.products.map((p) => [p.categorySlug, p.category])).entries()
  );

  const filteredProducts = data.products.filter(
    (p) =>
      !productSearch.trim() ||
      p.name.toLowerCase().includes(productSearch.toLowerCase()) ||
      p.sku.toLowerCase().includes(productSearch.toLowerCase()) ||
      p.brand.toLowerCase().includes(productSearch.toLowerCase())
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
          <p className="text-xs font-semibold text-[var(--brand-primary-ink)]">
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
          className="mt-4 flex items-center gap-2 border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs font-semibold text-[var(--status-success-ink)]"
          style={{ borderRadius: 'var(--radius-card)' }}
          role="status"
        >
          <Check className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {errorBanner && (
        <div
          className="mt-4 flex items-center justify-between gap-2 border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs font-semibold text-[var(--status-danger-ink)]"
          style={{ borderRadius: 'var(--radius-card)' }}
          role="alert"
        >
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {errorBanner}
          </span>
          <button type="button" onClick={() => setErrorBanner('')} aria-label="Dismiss error">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Admin Navigation Tabs */}
      <div className="mt-5 flex flex-wrap gap-2">
        {[
          { id: 'colors' as const, label: 'Themes & Brand Colors', icon: Palette },
          { id: 'store' as const, label: 'Store, Currencies & Socials', icon: Store },
          { id: 'builds' as const, label: 'Builds & Tiers', icon: Layers },
          { id: 'catalog' as const, label: 'Catalog & Sales', icon: Sliders },
          { id: 'orders' as const, label: `Orders (${data.orders.length})`, icon: Package },
          { id: 'marketing' as const, label: 'Promos, Referrals & Pixels', icon: Share2 },
          { id: 'faqs' as const, label: `Storefront FAQs (${data.storefrontFaqs?.length || 0})`, icon: HelpCircle },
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
              className={`inline-flex h-9 items-center gap-1.5 whitespace-nowrap border px-3.5 text-xs font-semibold ${
                active
                  ? 'border-transparent'
                  : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]'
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

      {/* Tab 1: 6 Switchable Storefront Themes + Validated Hex Brand Colors */}
      {activeTab === 'colors' && (
        <div className="mt-6 space-y-6">
          {/* 6-Theme Switcher */}
          <div
            className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
            style={{ borderRadius: 'var(--radius-card)' }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  Storefront Layout Themes (1 Default + 5 Switchable)
                </h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Switch storefront visual geometry and surface tokens live while preserving your validated hex brand colors.
                </p>
              </div>
              <AdminHelpTip
                article={findGuideArticle('theme')}
                fallbackTitle="Switching Storefront Themes"
                fallbackBody="Orbital Command is active by default. Activate any theme below to update card geometry, hero surface tone, and contrast tokens."
                onOpenFullGuide={() => setActiveTab('guide')}
              />
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.themes.map((theme) => {
                const preset = getThemePreset(theme.themeKey);
                return (
                  <div
                    key={theme.themeKey}
                    className={`flex flex-col justify-between border p-4 text-xs transition-colors ${
                      theme.isActive
                        ? 'border-[var(--brand-primary)] bg-[var(--surface-tint)] text-[var(--on-surface-tint)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)]'
                    }`}
                    style={{ borderRadius: 'var(--radius-card)' }}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-bold">
                          {theme.displayName}
                        </span>
                        <span
                          className={`font-semibold ${
                            theme.isActive
                              ? 'text-[var(--on-surface-tint)]'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          {theme.isActive ? 'Active' : theme.isDefault ? 'Default' : 'Available'}
                        </span>
                      </div>

                      {/* Theme Surface & Mood Swatch Preview */}
                      <div
                        className="mt-2.5 flex items-center justify-between gap-2 border border-[var(--border-hairline)]/80 bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] text-[var(--text-secondary)]"
                        style={{ borderRadius: 'var(--radius-button)' }}
                      >
                        <span className="font-mono-num uppercase tracking-wider">
                          {preset.mode} · {preset.densityProfile}
                        </span>
                        <span className="flex items-center gap-1" aria-hidden="true">
                          <span
                            className="h-3.5 w-3.5 border border-black/15"
                            style={{ backgroundColor: preset.tokens.bgHero, borderRadius: '2px' }}
                            title="Hero plane"
                          />
                          <span
                            className="h-3.5 w-3.5 border border-black/15"
                            style={{ backgroundColor: preset.tokens.bgCanvas, borderRadius: '2px' }}
                            title="Page canvas"
                          />
                          <span
                            className="h-3.5 w-3.5 border border-black/15"
                            style={{ backgroundColor: preset.tokens.bgSurface, borderRadius: '2px' }}
                            title="Card surface"
                          />
                          <span
                            className="h-3.5 w-3.5 border border-black/15"
                            style={{ backgroundColor: preset.tokens.borderHairline, borderRadius: '2px' }}
                            title="Hairline border"
                          />
                        </span>
                      </div>

                      <p
                        className={`mt-2 ${
                          theme.isActive
                            ? 'text-[var(--on-surface-tint)]/85'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {theme.visualCharacter}
                      </p>
                      <p className="mt-1 text-[11px] font-medium">
                        Best for: {theme.bestFit}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={theme.isActive}
                      onClick={() => handleActivateTheme(theme.themeKey)}
                      className={`mt-4 inline-flex h-8 w-full items-center justify-center font-semibold ${
                        theme.isActive ? 'cursor-default opacity-80' : ''
                      }`}
                      style={
                        theme.isActive
                          ? {
                              backgroundColor: 'var(--bg-surface)',
                              color: 'var(--brand-primary-ink)',
                              border: '1px solid var(--brand-primary)',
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
                );
              })}
            </div>
          </div>

          {/* Validated Hex Brand Palette */}
          <form
            onSubmit={handleSaveColors}
            className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
            style={{ borderRadius: 'var(--radius-card)' }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  Validated Hex Brand Palette (Auto Contrast-Checked)
                </h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Enter valid 6-digit hex codes (#RRGGBB). Accessible foreground text colors are computed automatically.
                </p>
              </div>
              <AdminHelpTip
                article={findGuideArticle('color') || findGuideArticle('hex')}
                fallbackTitle="Brand Hex Validation"
                fallbackBody="Provide 6-digit hex values like #0284c7. Invalid hex codes are rejected cleanly by the server before saving."
                onOpenFullGuide={() => setActiveTab('guide')}
              />
            </div>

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
                    value={/^#[0-9a-fA-F]{6}$/.test(colorDraft.primaryHex) ? colorDraft.primaryHex : '#0284c7'}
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
                    value={/^#[0-9a-fA-F]{6}$/.test(colorDraft.accentHex) ? colorDraft.accentHex : '#38bdf8'}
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
                    value={/^#[0-9a-fA-F]{6}$/.test(colorDraft.surfaceTintHex) ? colorDraft.surfaceTintHex : '#f0f9ff'}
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

      {/* Tab 2: Store Profile, Discount Precedence, Currencies & Conditional Footer Socials */}
      {activeTab === 'store' && storeDraft && (
        <form onSubmit={handleSaveStoreAndCurrencies} className="mt-6 space-y-6">
          <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5" style={{ borderRadius: 'var(--radius-card)' }}>
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-display text-lg font-bold">Store Identity, Physical Location &amp; Discount Rule</h2>
              <AdminHelpTip
                article={findGuideArticle('store')}
                fallbackTitle="Store Identity & Discount Precedence"
                fallbackBody="Configure store address/support info shown in footer schemas, and choose whether storefront sales stack with bundle tiers or use Best Discount Wins."
                onOpenFullGuide={() => setActiveTab('guide')}
              />
            </div>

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
              <div>
                <label htmlFor="discount-precedence-select" className="block text-xs font-semibold">
                  Discount Stacking Precedence Rule
                </label>
                <select
                  id="discount-precedence-select"
                  value={storeDraft.discountPrecedence || 'stack_both'}
                  onChange={(e) =>
                    setStoreDraft({
                      ...storeDraft,
                      discountPrecedence: e.target.value as DiscountPrecedenceRule,
                    })
                  }
                  className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs font-semibold"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  <option value="stack_both">Stack Both (Storefront Sales + Build Tiers + Promo)</option>
                  <option value="best_discount_wins">Best Discount Wins (Strongest Single Rule Applies)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold">About Store Description</label>
                <input
                  type="text"
                  value={storeDraft.aboutText}
                  onChange={(e) => setStoreDraft({ ...storeDraft, aboutText: e.target.value })}
                  className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
            </div>
          </div>

          {/* Multi-Currency Exchange Rates */}
          <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5" style={{ borderRadius: 'var(--radius-card)' }}>
            <h2 className="flex items-center gap-2 font-display text-lg font-bold">
              <DollarSign className="h-4 w-4 text-[var(--brand-primary-ink)]" />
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
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold">Conditional Footer Social Icons</h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Only confirmed accounts with a URL or handle appear in the public footer. Zero confirmed = zero icons shown; two confirmed = only those two icons shown.
                </p>
              </div>
              <AdminHelpTip
                article={findGuideArticle('social')}
                fallbackTitle="Conditional Social Links"
                fallbackBody="Unconfirmed or empty social rows are completely suppressed from the storefront footer — no fake # placeholder links."
                onOpenFullGuide={() => setActiveTab('guide')}
              />
            </div>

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

      {/* Tab 3: Builds, Tiered Discounts, Multi-Unit Slots & Per-Build SEO/GEO */}
      {activeTab === 'builds' && (
        <div className="mt-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                Custom Builds, Tiers &amp; SEO ({data.builds.length})
              </h2>
              <AdminHelpTip
                article={findGuideArticle('swap') || findGuideArticle('build')}
                fallbackTitle="Managing Builds & Category Locks"
                fallbackBody="Each slot enforces same-category swap locking and optional multi-unit stacking (e.g. dual/triple monitors). Tier discounts reward bundle completion."
                onOpenFullGuide={() => setActiveTab('guide')}
              />
            </div>

            <button
              type="button"
              onClick={() => setCreateBuildOpen((p) => !p)}
              className="inline-flex h-9 items-center gap-1.5 px-3.5 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--on-primary)',
                borderRadius: 'var(--radius-button)',
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              {createBuildOpen ? 'Close New Build Form' : 'Create Custom Build'}
            </button>
          </div>

          {createBuildOpen && (
            <form
              onSubmit={handleCreateBuild}
              className="sb-panel-reveal grid grid-cols-1 gap-3 border border-[var(--brand-primary)] bg-[var(--bg-surface)] p-5 text-xs sm:grid-cols-2"
              style={{ borderRadius: 'var(--radius-card)' }}
            >
              <div>
                <label className="block font-semibold">Build Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Audio Mastering Suite"
                  value={newBuildForm.name}
                  onChange={(e) => setNewBuildForm((p) => ({ ...p, name: e.target.value }))}
                  className="mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
              <div>
                <label className="block font-semibold">Persona Tag &amp; Placement</label>
                <div className="mt-1 flex gap-2">
                  <input
                    type="text"
                    value={newBuildForm.personaTag}
                    onChange={(e) => setNewBuildForm((p) => ({ ...p, personaTag: e.target.value }))}
                    className="h-9 flex-1 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                  <select
                    value={newBuildForm.placementTier}
                    onChange={(e) =>
                      setNewBuildForm((p) => ({
                        ...p,
                        placementTier: e.target.value as 'primary_hero' | 'secondary',
                      }))
                    }
                    className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2 font-semibold"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    <option value="secondary">Secondary Ecosystem</option>
                    <option value="primary_hero">Primary Hero</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold">Hero Headline</label>
                <input
                  type="text"
                  required
                  placeholder="Precision Acoustic Mixing & Mastering Stack"
                  value={newBuildForm.heroHeadline}
                  onChange={(e) => setNewBuildForm((p) => ({ ...p, heroHeadline: e.target.value }))}
                  className="mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
              <div>
                <label className="block font-semibold">Hero Subcopy</label>
                <input
                  type="text"
                  value={newBuildForm.heroSubcopy}
                  onChange={(e) => setNewBuildForm((p) => ({ ...p, heroSubcopy: e.target.value }))}
                  placeholder="Short editorial summary..."
                  className="mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="inline-flex h-9 items-center px-4 font-semibold"
                  style={{
                    backgroundColor: 'var(--brand-primary)',
                    color: 'var(--on-primary)',
                    borderRadius: 'var(--radius-button)',
                  }}
                >
                  Publish New Custom Build
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {data.builds.map((build) => {
              const draft = buildDrafts[build.slug] || build;
              return (
                <div
                  key={build.id}
                  className="space-y-4 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
                  style={{ borderRadius: 'var(--radius-card)' }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[var(--brand-primary-ink)]">
                        {build.personaTag}
                      </p>
                      <h3 className="font-display text-lg font-bold">{build.name}</h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold">
                        <input
                          type="checkbox"
                          checked={draft.isActive}
                          onChange={(e) =>
                            setBuildDrafts((prev) => ({
                              ...prev,
                              [build.slug]: { ...draft, isActive: e.target.checked },
                            }))
                          }
                        />
                        Active
                      </label>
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
                  </div>

                  {/* Hero Copy */}
                  <div className="space-y-2 text-xs">
                    <div>
                      <label className="block font-semibold text-[var(--text-primary)]">Hero Headline</label>
                      <input
                        type="text"
                        value={draft.heroHeadline}
                        onChange={(e) =>
                          setBuildDrafts((prev) => ({
                            ...prev,
                            [build.slug]: { ...draft, heroHeadline: e.target.value },
                          }))
                        }
                        className="mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
                        style={{ borderRadius: 'var(--radius-button)' }}
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[var(--text-primary)]">Hero Subcopy</label>
                      <input
                        type="text"
                        value={draft.heroSubcopy}
                        onChange={(e) =>
                          setBuildDrafts((prev) => ({
                            ...prev,
                            [build.slug]: { ...draft, heroSubcopy: e.target.value },
                          }))
                        }
                        className="mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
                        style={{ borderRadius: 'var(--radius-button)' }}
                      />
                    </div>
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

                  {/* Slot Multi-Unit Stacking Permissions */}
                  <div>
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      Slot Rules &amp; Multi-Unit Limits
                    </p>
                    <div className="mt-1.5 space-y-1.5 text-xs">
                      {draft.slots.map((slot, sIdx) => (
                        <div
                          key={slot.id}
                          className="flex flex-wrap items-center justify-between gap-2 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5 py-1.5"
                          style={{ borderRadius: 'var(--radius-button)' }}
                        >
                          <span className="font-medium text-[var(--text-primary)]">
                            {slot.roleLabel} <span className="text-[11px] text-[var(--text-secondary)]">({slot.swapGroup})</span>
                          </span>
                          <div className="flex items-center gap-2">
                            <label className="inline-flex items-center gap-1 text-[11px]">
                              <input
                                type="checkbox"
                                checked={slot.allowMultiUnit}
                                onChange={(e) =>
                                  setBuildDrafts((prev) => ({
                                    ...prev,
                                    [build.slug]: {
                                      ...draft,
                                      slots: draft.slots.map((sl, idx) =>
                                        idx === sIdx
                                          ? {
                                              ...sl,
                                              allowMultiUnit: e.target.checked,
                                              maxQty: e.target.checked ? Math.max(2, sl.maxQty) : 1,
                                            }
                                          : sl
                                      ),
                                    },
                                  }))
                                }
                              />
                              Multi-Unit
                            </label>
                            {slot.allowMultiUnit && (
                              <input
                                type="number"
                                min={2}
                                max={8}
                                value={slot.maxQty}
                                aria-label={`Max quantity for ${slot.roleLabel}`}
                                onChange={(e) =>
                                  setBuildDrafts((prev) => ({
                                    ...prev,
                                    [build.slug]: {
                                      ...draft,
                                      slots: draft.slots.map((sl, idx) =>
                                        idx === sIdx ? { ...sl, maxQty: Number(e.target.value) || 2 } : sl
                                      ),
                                    },
                                  }))
                                }
                                className="font-mono-num h-7 w-12 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 text-center text-[11px]"
                                style={{ borderRadius: 'var(--radius-button)' }}
                              />
                            )}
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
                      <label className="block font-semibold text-[var(--text-primary)]">SEO Meta Description</label>
                      <input
                        type="text"
                        value={draft.seo.description}
                        onChange={(e) =>
                          setBuildDrafts((prev) => ({
                            ...prev,
                            [build.slug]: {
                              ...draft,
                              seo: { ...draft.seo, description: e.target.value },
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
        </div>
      )}

      {/* Tab 4: Catalog, Category Rename & Storefront Sales */}
      {activeTab === 'catalog' && (
        <div className="mt-6 space-y-6">
          <form
            onSubmit={handleCreateProduct}
            className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
            style={{ borderRadius: 'var(--radius-card)' }}
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="flex items-center gap-2 font-display text-base font-bold">
                <Plus className="h-4 w-4 text-[var(--brand-primary-ink)]" />
                Add New Hardware SKU
              </h2>
              <AdminHelpTip
                article={findGuideArticle('catalog') || findGuideArticle('sale')}
                fallbackTitle="Adding SKUs & Storefront Sales"
                fallbackBody="Assign an accurate swapGroup so the item can participate in compatible build slot swaps cleanly."
                onOpenFullGuide={() => setActiveTab('guide')}
              />
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-4 lg:grid-cols-8">
              <input
                type="text"
                required
                placeholder="SKU (e.g. SB-MON-099)"
                value={newSkuForm.sku}
                onChange={(e) => setNewSkuForm((p) => ({ ...p, sku: e.target.value }))}
                className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs lg:col-span-1"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
              <input
                type="text"
                required
                placeholder="Product Name"
                value={newSkuForm.name}
                onChange={(e) => setNewSkuForm((p) => ({ ...p, name: e.target.value }))}
                className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs sm:col-span-2 lg:col-span-2"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
              <input
                type="text"
                placeholder="Brand (e.g. Dell)"
                value={newSkuForm.brand}
                onChange={(e) => setNewSkuForm((p) => ({ ...p, brand: e.target.value }))}
                className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs lg:col-span-1"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
              <select
                value={newSkuForm.category}
                onChange={(e) => setNewSkuForm((p) => ({ ...p, category: e.target.value }))}
                aria-label="Category"
                className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2 text-xs lg:col-span-1"
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <select
                value={newSkuForm.swapGroup}
                onChange={(e) => setNewSkuForm((p) => ({ ...p, swapGroup: e.target.value }))}
                aria-label="SwapGroup"
                className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2 text-xs lg:col-span-1"
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                {SWAP_GROUP_OPTIONS.map((sg) => (
                  <option key={sg} value={sg}>{sg}</option>
                ))}
              </select>
              <input
                type="number"
                required
                min={1}
                placeholder="USD Price"
                value={newSkuForm.priceUsd}
                onChange={(e) => setNewSkuForm((p) => ({ ...p, priceUsd: e.target.value }))}
                className="font-mono-num h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs lg:col-span-1"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
              <button
                type="submit"
                className="h-9 text-xs font-semibold lg:col-span-1"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--on-primary)',
                  borderRadius: 'var(--radius-button)',
                }}
              >
                Create SKU
              </button>
              <input
                type="text"
                placeholder="Optional Product Image URL (/assets/products/... or https://...)"
                value={newSkuForm.imageUrl}
                onChange={(e) => setNewSkuForm((p) => ({ ...p, imageUrl: e.target.value }))}
                className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs sm:col-span-4 lg:col-span-8"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
            </div>
          </form>

          {/* Category Rename Tool */}
          <form
            onSubmit={handleRenameCategory}
            className="flex flex-wrap items-center gap-3 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-xs"
            style={{ borderRadius: 'var(--radius-card)' }}
          >
            <span className="font-display font-bold text-[var(--text-primary)]">Rename Storefront Category:</span>
            <select
              value={renameCatOldSlug}
              onChange={(e) => setRenameCatOldSlug(e.target.value)}
              className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5"
              style={{ borderRadius: 'var(--radius-button)' }}
            >
              <option value="">Select Category...</option>
              {distinctCategories.map(([slug, name]) => (
                <option key={slug} value={slug}>{name}</option>
              ))}
            </select>
            <input
              type="text"
              placeholder="New Category Display Name"
              value={renameCatNewName}
              onChange={(e) => setRenameCatNewName(e.target.value)}
              className="h-9 w-56 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
              style={{ borderRadius: 'var(--radius-button)' }}
            />
            <button
              type="submit"
              disabled={!renameCatOldSlug || !renameCatNewName.trim()}
              className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3.5 font-semibold hover:border-[var(--brand-primary)] disabled:opacity-50"
              style={{ borderRadius: 'var(--radius-button)' }}
            >
              Rename Across SKUs
            </button>
          </form>

          <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5" style={{ borderRadius: 'var(--radius-card)' }}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-bold">
                Catalog Inventory, Pricing &amp; Storefront Sales ({filteredProducts.length} SKUs)
              </h2>
              <input
                type="search"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Filter SKUs, name, brand..."
                className="h-9 w-60 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
            </div>

            <div className="mt-4 divide-y divide-[var(--border-hairline)] text-xs">
              {filteredProducts.map((prod) => {
                const onSale = typeof prod.salePriceUsd === 'number' && prod.salePriceUsd < prod.priceUsd;
                const edit = productEditDrafts[prod.sku] || {
                  priceUsd: String(prod.priceUsd),
                  stockQty: String(prod.stockQty),
                  imageUrl: prod.imageUrl || '',
                  isActive: prod.isActive,
                };
                return (
                  <div key={prod.sku} className="space-y-2 py-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        {prod.imageUrl && (
                          <img
                            src={prod.imageUrl}
                            alt={prod.name}
                            referrerPolicy="no-referrer"
                            className="h-11 w-14 shrink-0 border border-[var(--border-hairline)] bg-white object-contain p-1"
                            style={{ borderRadius: 'var(--radius-button)' }}
                          />
                        )}
                        <div>
                          <p className="font-bold text-[var(--text-primary)]">
                            {prod.name} <span className="font-mono-num text-[var(--text-secondary)]">({prod.sku})</span>
                          </p>
                          <p className="text-[var(--text-secondary)]">
                            {prod.brand} · {prod.category} · SwapGroup: {prod.swapGroup}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-1 text-[11px]">
                          USD $
                          <input
                            type="number"
                            min={1}
                            value={edit.priceUsd}
                            onChange={(e) =>
                              setProductEditDrafts((prev) => ({
                                ...prev,
                                [prod.sku]: { ...edit, priceUsd: e.target.value },
                              }))
                            }
                            aria-label={`Price USD for ${prod.sku}`}
                            className="font-mono-num h-8 w-20 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2 text-xs"
                            style={{ borderRadius: 'var(--radius-button)' }}
                          />
                        </label>
                        <label className="inline-flex items-center gap-1 text-[11px]">
                          Stock
                          <input
                            type="number"
                            min={0}
                            value={edit.stockQty}
                            onChange={(e) =>
                              setProductEditDrafts((prev) => ({
                                ...prev,
                                [prod.sku]: { ...edit, stockQty: e.target.value },
                              }))
                            }
                            aria-label={`Stock qty for ${prod.sku}`}
                            className="font-mono-num h-8 w-16 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2 text-xs"
                            style={{ borderRadius: 'var(--radius-button)' }}
                          />
                        </label>
                        <label className="inline-flex items-center gap-1 text-[11px] font-semibold">
                          <input
                            type="checkbox"
                            checked={edit.isActive}
                            onChange={(e) =>
                              setProductEditDrafts((prev) => ({
                                ...prev,
                                [prod.sku]: { ...edit, isActive: e.target.checked },
                              }))
                            }
                          />
                          Active
                        </label>
                        <button
                          type="button"
                          onClick={() => handleSaveProductRow(prod)}
                          className="h-8 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5 text-[11px] font-semibold hover:border-[var(--brand-primary)]"
                          style={{ borderRadius: 'var(--radius-button)' }}
                        >
                          Save Row
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleProductSale(prod)}
                          className={`h-8 border px-3 font-semibold ${
                            onSale
                              ? 'border-[var(--status-sale-ink)] text-[var(--status-sale-ink)]'
                              : 'border-[var(--border-hairline)] text-[var(--text-primary)]'
                          }`}
                          style={{ borderRadius: 'var(--radius-button)' }}
                        >
                          {onSale ? `Clear Sale ($${prod.salePriceUsd})` : 'Enable 10% Sale'}
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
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
                          placeholder="e.g. SB-PER-002, SB-CON-001"
                          className="font-mono-num h-8 flex-1 min-w-[160px] border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5 text-xs"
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
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
                          Image URL:
                        </span>
                        <input
                          type="text"
                          value={edit.imageUrl}
                          onChange={(e) =>
                            setProductEditDrafts((prev) => ({
                              ...prev,
                              [prod.sku]: { ...edit, imageUrl: e.target.value },
                            }))
                          }
                          aria-label={`Image URL for ${prod.sku}`}
                          placeholder="/assets/products/..."
                          className="font-mono-num h-8 flex-1 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5 text-xs"
                          style={{ borderRadius: 'var(--radius-button)' }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Tab 5: Orders & Fulfillment Milestones */}
      {activeTab === 'orders' && (
        <div className="mt-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Orders &amp; Delivery Milestone Updates ({data.orders.length})
            </h2>
          </div>

          {data.orders.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">No orders placed yet.</p>
          ) : (
            data.orders.map((order) => {
              const draft = orderStatusDrafts[order.orderNumber] || {
                status: order.status,
                note: '',
                location: `${data.storeProfile.city} Hub`,
              };
              return (
                <div
                  key={order.orderNumber}
                  className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 text-xs"
                  style={{ borderRadius: 'var(--radius-card)' }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-mono-num text-sm font-bold text-[var(--text-primary)]">
                        {order.orderNumber} · {order.status}
                      </p>
                      <p className="mt-0.5 text-[var(--text-secondary)]">
                        {order.customerName} ({order.customerEmail}) · Ship to: {order.shippingAddress}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono-num text-base font-bold text-[var(--text-primary)]">
                        {order.currencyCode} {order.grandTotalDisplay.toLocaleString()}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {order.itemsSummary.length} line items · {new Date(order.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-2 border-t border-[var(--border-hairline)] pt-3 sm:grid-cols-12">
                    <select
                      value={draft.status}
                      onChange={(e) =>
                        setOrderStatusDrafts((prev) => ({
                          ...prev,
                          [order.orderNumber]: {
                            ...draft,
                            status: e.target.value as Order['status'],
                          },
                        }))
                      }
                      aria-label={`Order status for ${order.orderNumber}`}
                      className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2 font-semibold sm:col-span-3"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    >
                      <option value="Confirmed">Confirmed</option>
                      <option value="Processing">Processing</option>
                      <option value="Shipped">Shipped</option>
                      <option value="Delivered">Delivered</option>
                      <option value="Cancelled">Cancelled</option>
                    </select>
                    <input
                      type="text"
                      placeholder="Location (e.g. Austin Dispatch)"
                      value={draft.location}
                      onChange={(e) =>
                        setOrderStatusDrafts((prev) => ({
                          ...prev,
                          [order.orderNumber]: { ...draft, location: e.target.value },
                        }))
                      }
                      className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 sm:col-span-3"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    />
                    <input
                      type="text"
                      placeholder="Optional tracking milestone note (e.g. Dispatched with courier)"
                      value={draft.note}
                      onChange={(e) =>
                        setOrderStatusDrafts((prev) => ({
                          ...prev,
                          [order.orderNumber]: { ...draft, note: e.target.value },
                        }))
                      }
                      className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 sm:col-span-4"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    />
                    <button
                      type="button"
                      onClick={() => handleUpdateOrder(order.orderNumber)}
                      className="h-9 font-semibold sm:col-span-2"
                      style={{
                        backgroundColor: 'var(--brand-primary)',
                        color: 'var(--on-primary)',
                        borderRadius: 'var(--radius-button)',
                      }}
                    >
                      Update Order
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Tab 6: Promos, Open-Book Referrals & Analytics Pixels */}
      {activeTab === 'marketing' && referralDraft && analyticsDraft && (
        <div className="mt-6 space-y-6">
          {/* Promo Codes CRUD */}
          <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5" style={{ borderRadius: 'var(--radius-card)' }}>
            <h2 className="font-display text-lg font-bold">Customer Promo Codes ({data.promotions.length})</h2>
            <form onSubmit={handleCreatePromo} className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-6">
              <input
                type="text"
                required
                placeholder="CODE (e.g. CREATOR10)"
                value={newPromoForm.code}
                onChange={(e) => setNewPromoForm((p) => ({ ...p, code: e.target.value }))}
                className="font-mono-num h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 uppercase sm:col-span-1"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
              <input
                type="text"
                required
                placeholder="Title (e.g. Creator Studio Offer)"
                value={newPromoForm.title}
                onChange={(e) => setNewPromoForm((p) => ({ ...p, title: e.target.value }))}
                className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 sm:col-span-2"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
              <input
                type="number"
                min={1}
                max={75}
                required
                placeholder="% Off"
                value={newPromoForm.discountPercent}
                onChange={(e) => setNewPromoForm((p) => ({ ...p, discountPercent: e.target.value }))}
                className="font-mono-num h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 sm:col-span-1"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
              <input
                type="number"
                min={0}
                required
                placeholder="Min Spend USD"
                value={newPromoForm.minSpendUsd}
                onChange={(e) => setNewPromoForm((p) => ({ ...p, minSpendUsd: e.target.value }))}
                className="font-mono-num h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 sm:col-span-1"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
              <button
                type="submit"
                className="h-9 font-semibold sm:col-span-1"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--on-primary)',
                  borderRadius: 'var(--radius-button)',
                }}
              >
                Save Promo
              </button>
            </form>

            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {data.promotions.map((promo) => (
                <div
                  key={promo.code}
                  className="flex items-center justify-between gap-2 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 py-2 text-xs"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  <div>
                    <span className="font-mono-num font-bold text-[var(--brand-primary-ink)]">{promo.code}</span>
                    <span className="ml-2 font-semibold">{promo.title}</span>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {promo.discountPercent}% off · Min ${promo.minSpendUsd} USD · Expires {promo.expiresAt}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeletePromo(promo.code)}
                    aria-label={`Delete promo ${promo.code}`}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-red-500 hover:text-[var(--status-danger-ink)]"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={handleSaveMarketing} className="space-y-6">
            <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5" style={{ borderRadius: 'var(--radius-card)' }}>
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-display text-lg font-bold">Open-Book Referral Commission Rules</h2>
                <AdminHelpTip
                  article={findGuideArticle('referral')}
                  fallbackTitle="Open-Book Referral Program"
                  fallbackBody="Commission model, rate, return-hold window, and minimum payout threshold are displayed transparently inside customer portals."
                  onOpenFullGuide={() => setActiveTab('guide')}
                />
              </div>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-4 text-xs">
                <label className="flex items-center gap-2 font-semibold sm:col-span-4">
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
                  <label className="block font-semibold">Flat Bonus (USD)</label>
                  <input
                    type="number"
                    value={referralDraft.flatBonusUsd}
                    onChange={(e) =>
                      setReferralDraft({ ...referralDraft, flatBonusUsd: Number(e.target.value) })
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
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-display text-lg font-bold">
                  Lightweight Search Verification &amp; Ad Tracking Inputs
                </h2>
                <AdminHelpTip
                  article={findGuideArticle('seo') || findGuideArticle('pixel') || findGuideArticle('analytics')}
                  fallbackTitle="SEO & Deferred Analytics Pixels"
                  fallbackBody="Add GA4, Meta Pixel, TikTok Pixel, or Search Console verification tags. Scripts defer loading until after page idle."
                  onOpenFullGuide={() => setActiveTab('guide')}
                />
              </div>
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

          {/* Referral Payout Approval Ledger */}
          <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5" style={{ borderRadius: 'var(--radius-card)' }}>
            <h2 className="font-display text-lg font-bold">
              Referral Commission Payout Ledger ({data.referralLedger.length})
            </h2>
            {data.referralLedger.length === 0 ? (
              <p className="mt-2 text-xs text-[var(--text-secondary)]">No referral commissions recorded yet.</p>
            ) : (
              <div className="mt-3 divide-y divide-[var(--border-hairline)] text-xs">
                {data.referralLedger.map((entry) => (
                  <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div>
                      <span className="font-mono-num font-bold text-[var(--text-primary)]">{entry.orderNumber}</span>
                      <span className="ml-2 text-[var(--text-secondary)]">
                        Order ${entry.orderTotalUsd.toFixed(2)} · Commission:{' '}
                        <strong className="font-mono-num text-[var(--status-success-ink)]">+${entry.commissionUsd.toFixed(2)}</strong>
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold capitalize text-[var(--text-secondary)]">
                        {entry.status.replace('_', ' ')}
                      </span>
                      {(['approved', 'paid', 'voided'] as const).map((nextStatus) => (
                        <button
                          key={nextStatus}
                          type="button"
                          disabled={entry.status === nextStatus}
                          onClick={() => handleUpdateLedgerStatus(entry.id, nextStatus)}
                          className="h-7 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5 text-[11px] font-semibold capitalize hover:border-[var(--brand-primary)] disabled:opacity-40"
                          style={{ borderRadius: 'var(--radius-button)' }}
                        >
                          {nextStatus}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 7: Storefront FAQs (100% Admin-Managed) */}
      {activeTab === 'faqs' && (
        <div className="mt-6 space-y-6">
          <div
            className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
            style={{ borderRadius: 'var(--radius-card)' }}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  Storefront FAQ Accordion Manager
                </h2>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Every question shown in the public FAQ accordion and structured <code className="font-mono-num">FAQPage</code> search schema is controlled here. If all FAQs are hidden or deleted, the FAQ section disappears cleanly from the storefront.
                </p>
              </div>
              <AdminHelpTip
                article={findGuideArticle('faq')}
                fallbackTitle="Admin-Driven Storefront FAQs"
                fallbackBody="Customize questions, categories, display order, visibility, and optional internal action links. Changes sync live to the storefront accordion and SSR FAQ schema."
                onOpenFullGuide={() => setActiveTab('guide')}
              />
            </div>

            <form onSubmit={handleCreateFaq} className="mt-5 grid grid-cols-1 gap-3 border-t border-[var(--border-hairline)] pt-5 text-xs sm:grid-cols-12">
              <div className="sm:col-span-12">
                <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-[var(--text-primary)]">
                  <Plus className="h-4 w-4 text-[var(--brand-primary-ink)]" />
                  Add New Storefront FAQ
                </h3>
              </div>

              <div className="sm:col-span-4">
                <label htmlFor="new-faq-topic" className="block font-semibold text-[var(--text-primary)]">
                  Topic Category
                </label>
                <select
                  id="new-faq-topic"
                  value={newFaqForm.topic}
                  onChange={(e) =>
                    setNewFaqForm((p) => ({ ...p, topic: e.target.value as StorefrontFaqTopic }))
                  }
                  className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5 text-xs font-semibold"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  {STOREFRONT_FAQ_TOPIC_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-3">
                <label htmlFor="new-faq-order" className="block font-semibold text-[var(--text-primary)]">
                  Display Order
                </label>
                <input
                  id="new-faq-order"
                  type="number"
                  min={1}
                  value={newFaqForm.displayOrder}
                  onChange={(e) => setNewFaqForm((p) => ({ ...p, displayOrder: e.target.value }))}
                  className="font-mono-num mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>

              <div className="flex items-end pb-2 sm:col-span-5">
                <label className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={newFaqForm.isActive}
                    onChange={(e) => setNewFaqForm((p) => ({ ...p, isActive: e.target.checked }))}
                  />
                  Visible on Storefront Immediately
                </label>
              </div>

              <div className="sm:col-span-12">
                <label htmlFor="new-faq-question" className="block font-semibold text-[var(--text-primary)]">
                  Question
                </label>
                <input
                  id="new-faq-question"
                  type="text"
                  required
                  placeholder="e.g. Do you offer custom fleet invoicing for studio teams?"
                  value={newFaqForm.question}
                  onChange={(e) => setNewFaqForm((p) => ({ ...p, question: e.target.value }))}
                  className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>

              <div className="sm:col-span-12">
                <label htmlFor="new-faq-answer" className="block font-semibold text-[var(--text-primary)]">
                  Answer
                </label>
                <textarea
                  id="new-faq-answer"
                  required
                  rows={3}
                  placeholder="Provide a concise, buyer-ready answer..."
                  value={newFaqForm.answer}
                  onChange={(e) => setNewFaqForm((p) => ({ ...p, answer: e.target.value }))}
                  className="mt-1 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>

              <div className="sm:col-span-5">
                <label htmlFor="new-faq-link-label" className="block font-semibold text-[var(--text-primary)]">
                  Optional Link Label
                </label>
                <input
                  id="new-faq-link-label"
                  type="text"
                  placeholder="e.g. Read Return & Warranty Policy"
                  value={newFaqForm.relatedLinkLabel}
                  onChange={(e) => setNewFaqForm((p) => ({ ...p, relatedLinkLabel: e.target.value }))}
                  className="mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>

              <div className="sm:col-span-5">
                <label htmlFor="new-faq-link-path" className="block font-semibold text-[var(--text-primary)]">
                  Optional Internal Path (/...)
                </label>
                <input
                  id="new-faq-link-path"
                  type="text"
                  placeholder="e.g. /policies/return-policy or /track"
                  value={newFaqForm.relatedLinkPath}
                  onChange={(e) => setNewFaqForm((p) => ({ ...p, relatedLinkPath: e.target.value }))}
                  className="font-mono-num mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>

              <div className="flex items-end sm:col-span-2">
                <button
                  type="submit"
                  className="h-9 w-full font-semibold"
                  style={{
                    backgroundColor: 'var(--brand-primary)',
                    color: 'var(--on-primary)',
                    borderRadius: 'var(--radius-button)',
                  }}
                >
                  Create FAQ
                </button>
              </div>
            </form>
          </div>

          {(data.storefrontFaqs || []).length === 0 ? (
            <div
              className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-sm text-[var(--text-secondary)]"
              style={{ borderRadius: 'var(--radius-card)' }}
            >
              No storefront FAQs configured yet. Add an item above to display the FAQ accordion on public storefront pages.
            </div>
          ) : (
            <div className="space-y-4">
              {(data.storefrontFaqs || []).map((faq) => {
                const draft = faqDrafts[faq.id] || faq;
                return (
                  <div
                    key={faq.id}
                    className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 text-xs"
                    style={{ borderRadius: 'var(--radius-card)' }}
                  >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                      <div className="sm:col-span-6">
                        <label className="block font-semibold text-[var(--text-primary)]">
                          Question
                        </label>
                        <input
                          type="text"
                          value={draft.question}
                          onChange={(e) =>
                            setFaqDrafts((prev) => ({
                              ...prev,
                              [faq.id]: { ...draft, question: e.target.value },
                            }))
                          }
                          aria-label={`Question for ${faq.id}`}
                          className="mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm font-medium"
                          style={{ borderRadius: 'var(--radius-button)' }}
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label className="block font-semibold text-[var(--text-primary)]">
                          Topic
                        </label>
                        <select
                          value={draft.topic}
                          onChange={(e) => {
                            const nextTopic = e.target.value as StorefrontFaqTopic;
                            setFaqDrafts((prev) => ({
                              ...prev,
                              [faq.id]: {
                                ...draft,
                                topic: nextTopic,
                                topicLabel: getTopicLabelForFaqTopic(nextTopic),
                              },
                            }));
                          }}
                          aria-label={`Topic for ${faq.id}`}
                          className="mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2 font-semibold"
                          style={{ borderRadius: 'var(--radius-button)' }}
                        >
                          {STOREFRONT_FAQ_TOPIC_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-1">
                        <label className="block font-semibold text-[var(--text-primary)]">
                          Order
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={draft.displayOrder}
                          onChange={(e) =>
                            setFaqDrafts((prev) => ({
                              ...prev,
                              [faq.id]: {
                                ...draft,
                                displayOrder: Number(e.target.value) || 1,
                              },
                            }))
                          }
                          aria-label={`Order for ${faq.id}`}
                          className="font-mono-num mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2 text-center"
                          style={{ borderRadius: 'var(--radius-button)' }}
                        />
                      </div>

                      <div className="flex items-end pb-2 sm:col-span-2">
                        <label className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                          <input
                            type="checkbox"
                            checked={draft.isActive}
                            onChange={(e) =>
                              setFaqDrafts((prev) => ({
                                ...prev,
                                [faq.id]: { ...draft, isActive: e.target.checked },
                              }))
                            }
                          />
                          Visible
                        </label>
                      </div>

                      <div className="sm:col-span-12">
                        <label className="block font-semibold text-[var(--text-primary)]">
                          Answer
                        </label>
                        <textarea
                          rows={2}
                          value={draft.answer}
                          onChange={(e) =>
                            setFaqDrafts((prev) => ({
                              ...prev,
                              [faq.id]: { ...draft, answer: e.target.value },
                            }))
                          }
                          aria-label={`Answer for ${faq.id}`}
                          className="mt-1 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-3 text-sm"
                          style={{ borderRadius: 'var(--radius-button)' }}
                        />
                      </div>

                      <div className="sm:col-span-5">
                        <label className="block font-semibold text-[var(--text-secondary)]">
                          Optional Action Link Label
                        </label>
                        <input
                          type="text"
                          value={draft.relatedLinkLabel || ''}
                          onChange={(e) =>
                            setFaqDrafts((prev) => ({
                              ...prev,
                              [faq.id]: { ...draft, relatedLinkLabel: e.target.value },
                            }))
                          }
                          placeholder="e.g. Track an Existing Order"
                          className="mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
                          style={{ borderRadius: 'var(--radius-button)' }}
                        />
                      </div>

                      <div className="sm:col-span-4">
                        <label className="block font-semibold text-[var(--text-secondary)]">
                          Optional Internal Route Path (/...)
                        </label>
                        <input
                          type="text"
                          value={draft.relatedLinkPath || ''}
                          onChange={(e) =>
                            setFaqDrafts((prev) => ({
                              ...prev,
                              [faq.id]: { ...draft, relatedLinkPath: e.target.value },
                            }))
                          }
                          placeholder="/track or /policies/return-policy"
                          className="font-mono-num mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
                          style={{ borderRadius: 'var(--radius-button)' }}
                        />
                      </div>

                      <div className="flex items-end justify-end gap-2 sm:col-span-3">
                        <button
                          type="button"
                          onClick={() => handleSaveFaq(faq.id)}
                          className="inline-flex h-9 flex-1 items-center justify-center px-3 font-semibold"
                          style={{
                            backgroundColor: 'var(--brand-primary)',
                            color: 'var(--on-primary)',
                            borderRadius: 'var(--radius-button)',
                          }}
                        >
                          Save FAQ
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteFaq(faq.id)}
                          aria-label={`Delete FAQ ${faq.question}`}
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:border-red-500 hover:text-[var(--status-danger-ink)]"
                          style={{ borderRadius: 'var(--radius-button)' }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 8: Editable Legal & Return Policies */}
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

      {/* Tab 9: Built-In Searchable Admin Guide */}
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
                <p className="text-xs font-semibold text-[var(--brand-primary-ink)]">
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
