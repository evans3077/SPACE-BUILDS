import React from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Eye,
  FileText,
  HelpCircle,
  Layers,
  Package,
  Palette,
  Share2,
  Sliders,
  Store,
  X,
} from 'lucide-react';
import type {
  AnalyticsIntegration,
  CurrencyConfig,
  CustomBuild,
  LegalDocument,
  Product,
  ReferralLedgerEntry,
  ReferralRuleConfig,
  SocialAccount,
  StorefrontFaqItem,
  StoreProfile,
  ThemeKey,
} from '../types';
import { storeConfig } from '../config/store.config';
import { apiRequest } from '../lib/api';
import { getTopicLabelForFaqTopic } from '../lib/storefrontFaqs';
import { applyThemeToDocument } from '../theme/applyTheme';
import { buildValidatedColorSchemeFromPalette } from '../lib/colorPreview';
import { AdminBuildsTab } from './admin/AdminBuildsTab';
import { AdminCatalogTab } from './admin/AdminCatalogTab';
import { AdminFaqsTab } from './admin/AdminFaqsTab';
import { AdminGuideTab } from './admin/AdminGuideTab';
import { AdminLegalTab } from './admin/AdminLegalTab';
import { AdminLoginPanel } from './admin/AdminLoginPanel';
import { AdminMarketingTab } from './admin/AdminMarketingTab';
import { AdminOrdersTab } from './admin/AdminOrdersTab';
import { AdminStoreSetupTab } from './admin/AdminStoreSetupTab';
import { AdminThemeColorsTab } from './admin/AdminThemeColorsTab';
import { Breadcrumbs } from './Breadcrumbs';
import { ScrollRevealSubnav } from './ScrollRevealSubnav';
import type {
  AdminAuthStatus,
  AdminOverviewPayload,
  AdminTab,
  ColorDraft,
  NewBuildFormState,
  NewFaqFormState,
  NewPromoFormState,
  NewSkuFormState,
  OrderStatusDraft,
  ProductEditDraft,
} from './admin/types';

interface AdminDashboardViewProps {
  adminToken: string | null;
  isDemoRoute?: boolean;
  onNavigateAdminMode?: (demo: boolean) => void;
  onNavigate?: (path: string) => void;
  onAdminAuthenticated: (token: string) => void;
  onAdminLogout: () => void;
  onRefreshStorefront: () => Promise<void>;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  adminToken,
  isDemoRoute = false,
  onNavigateAdminMode,
  onNavigate,
  onAdminAuthenticated,
  onAdminLogout,
  onRefreshStorefront,
}) => {
  const [authStatus, setAuthStatus] = React.useState<AdminAuthStatus | null>(null);
  const [passcode, setPasscode] = React.useState('');
  const [setupToken, setSetupToken] = React.useState('');
  const [authError, setAuthError] = React.useState('');
  const [authLoading, setAuthLoading] = React.useState(false);

  const isDemoMode = Boolean(isDemoRoute && !adminToken && storeConfig.features.enableAdminDemo);

  const [data, setData] = React.useState<AdminOverviewPayload | null>(null);
  const [activeTab, setActiveTab] = React.useState<AdminTab>('colors');
  const [toast, setToast] = React.useState('');
  const [errorBanner, setErrorBanner] = React.useState('');

  const [colorDraft, setColorDraft] = React.useState<ColorDraft>({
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
  const [newFaqForm, setNewFaqForm] = React.useState<NewFaqFormState>({
    topic: 'builds',
    question: '',
    answer: '',
    relatedLinkLabel: '',
    relatedLinkPath: '',
    displayOrder: '10',
    isActive: true,
  });
  const [buildDrafts, setBuildDrafts] = React.useState<Record<string, CustomBuild>>({});
  const [addonDrafts, setAddonDrafts] = React.useState<Record<string, string>>({});
  const [productEditDrafts, setProductEditDrafts] = React.useState<Record<string, ProductEditDraft>>({});

  const [createBuildOpen, setCreateBuildOpen] = React.useState(false);
  const [newBuildForm, setNewBuildForm] = React.useState<NewBuildFormState>({
    name: '',
    personaTag: 'Custom Studio Setup',
    placementTier: 'secondary',
    heroHeadline: '',
    heroSubcopy: '',
  });

  const [newSkuForm, setNewSkuForm] = React.useState<NewSkuFormState>({
    sku: '',
    name: '',
    brand: '',
    category: storeConfig.categories[0]?.name || 'Monitors & Displays',
    subcategory: 'Hardware Component',
    swapGroup: storeConfig.compatibilityGroups[0]?.id || 'monitor_display',
    priceUsd: '449',
    stockQty: '15',
    imageUrl: '',
  });

  const [renameCatOldSlug, setRenameCatOldSlug] = React.useState('');
  const [renameCatNewName, setRenameCatNewName] = React.useState('');
  const [orderStatusDrafts, setOrderStatusDrafts] = React.useState<Record<string, OrderStatusDraft>>({});
  const [newPromoForm, setNewPromoForm] = React.useState<NewPromoFormState>({
    code: '',
    title: '',
    discountPercent: '10',
    minSpendUsd: '500',
    expiresAt: '2027-12-31',
  });

  const [guideSearch, setGuideSearch] = React.useState('');
  const [productSearch, setProductSearch] = React.useState('');

  React.useEffect(() => {
    apiRequest<AdminAuthStatus>('/api/admin/auth/status')
      .then((res) => setAuthStatus(res))
      .catch(() => {});
  }, []);

  const hydrateFromOverview = React.useCallback((res: AdminOverviewPayload) => {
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
    const pMap: Record<string, ProductEditDraft> = {};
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

    const oMap: Record<string, OrderStatusDraft> = {};
    res.orders.forEach((o) => {
      oMap[o.orderNumber] = {
        status: o.status,
        note: '',
        location: `${res.storeProfile.city} Dispatch`,
      };
    });
    setOrderStatusDrafts(oMap);
  }, []);

  const loadAdminOverview = React.useCallback(async () => {
    if (adminToken) {
      const res = await apiRequest<AdminOverviewPayload>('/api/admin/overview', {
        token: adminToken,
      });
      hydrateFromOverview(res);
      return;
    }
    if (isDemoMode) {
      const res = await apiRequest<AdminOverviewPayload>('/api/admin/demo/overview');
      hydrateFromOverview(res);
    }
  }, [adminToken, isDemoMode, hydrateFromOverview]);

  React.useEffect(() => {
    if (adminToken || isDemoMode) {
      loadAdminOverview().catch((err) => setErrorBanner((err as Error).message));
    } else {
      setData(null);
    }
  }, [adminToken, isDemoMode, loadAdminOverview]);

  const showNotice = (msg: string) => {
    setErrorBanner('');
    setToast(msg);
    window.setTimeout(() => setToast(''), 4000);
  };

  const guardDemoMutation = (actionName: string): boolean => {
    if (!isDemoMode) return false;
    setErrorBanner(
      `Preview mode — ${actionName} is disabled and changes are not saved. Sign in as store owner to persist changes.`
    );
    return true;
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
        body: authStatus?.needsClaim
          ? { passcode, setupToken: setupToken.trim() || undefined }
          : { passcode },
      });
      setPasscode('');
      setSetupToken('');
      onAdminAuthenticated(res.token);
    } catch (err) {
      setAuthError((err as Error).message);
    } finally {
      setAuthLoading(false);
    }
  };

  if (!adminToken && !isDemoMode) {
    return (
      <AdminLoginPanel
        authStatus={authStatus}
        passcode={passcode}
        setupToken={setupToken}
        authError={authError}
        authLoading={authLoading}
        onPasscodeChange={setPasscode}
        onSetupTokenChange={setSetupToken}
        onSubmit={handleAuthSubmit}
        onNavigate={onNavigate}
        onEnterDemo={() => {
          if (onNavigateAdminMode) {
            onNavigateAdminMode(true);
          }
        }}
      />
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-[var(--text-secondary)]">
        {errorBanner ? (
          <div
            className="border border-red-500/40 bg-red-500/10 p-4 text-xs font-semibold text-[var(--status-danger-ink)]"
            style={{ borderRadius: 'var(--radius-card)' }}
            role="alert"
          >
            {errorBanner}
          </div>
        ) : (
          'Loading Store Admin Workspace...'
        )}
      </div>
    );
  }

  const handleActivateTheme = async (themeKey: ThemeKey) => {
    if (isDemoMode) {
      const nextScheme = buildValidatedColorSchemeFromPalette(colorDraft);
      setData((prev) =>
        prev
          ? {
              ...prev,
              themes: prev.themes.map((t) => ({ ...t, isActive: t.themeKey === themeKey })),
            }
          : prev
      );
      applyThemeToDocument(themeKey, nextScheme);
      showNotice(`Previewing "${themeKey}" locally. Preview mode — changes are not saved.`);
      return;
    }
    setErrorBanner('');
    try {
      await apiRequest('/api/admin/themes/activate', {
        method: 'POST',
        token: adminToken!,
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
    if (isDemoMode) {
      const activeThemeKey = data.themes.find((t) => t.isActive)?.themeKey || 'orbital-command';
      const nextScheme = buildValidatedColorSchemeFromPalette(colorDraft);
      setData((prev) => (prev ? { ...prev, brandColors: nextScheme } : prev));
      applyThemeToDocument(activeThemeKey, nextScheme);
      showNotice('Previewing validated brand colors locally. Preview mode — changes are not saved.');
      return;
    }
    setErrorBanner('');
    try {
      await apiRequest('/api/admin/appearance/colors', {
        method: 'PUT',
        token: adminToken!,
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
    if (!storeDraft || guardDemoMutation('saving store settings')) return;
    setErrorBanner('');
    try {
      await Promise.all([
        apiRequest('/api/admin/store-profile', {
          method: 'PUT',
          token: adminToken!,
          body: storeDraft,
        }),
        apiRequest('/api/admin/currencies', {
          method: 'PUT',
          token: adminToken!,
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
          token: adminToken!,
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
    if (!draft || guardDemoMutation('saving build rules')) return;
    setErrorBanner('');
    try {
      await apiRequest(`/api/admin/builds/${encodeURIComponent(slug)}`, {
        method: 'PUT',
        token: adminToken!,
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
    if (guardDemoMutation('creating builds')) return;
    setErrorBanner('');
    try {
      await apiRequest('/api/admin/builds', {
        method: 'POST',
        token: adminToken!,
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
    if (!edit || guardDemoMutation('updating catalog SKUs')) return;
    setErrorBanner('');
    try {
      await apiRequest(`/api/admin/products/${encodeURIComponent(prod.sku)}`, {
        method: 'PUT',
        token: adminToken!,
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
    if (guardDemoMutation('updating product add-ons')) return;
    const raw = addonDrafts[sku] ?? '';
    const relatedAddOnSkus = raw
      .split(/[,;]/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    setErrorBanner('');
    try {
      await apiRequest(`/api/admin/products/${encodeURIComponent(sku)}`, {
        method: 'PUT',
        token: adminToken!,
        body: { relatedAddOnSkus },
      });
      await loadAdminOverview();
      showNotice(`Updated related add-ons for ${sku}.`);
    } catch (err) {
      setErrorBanner((err as Error).message);
    }
  };

  const handleToggleProductSale = async (product: Product) => {
    if (guardDemoMutation('toggling product sales')) return;
    const isCurrentlyOnSale = typeof product.salePriceUsd === 'number' && product.salePriceUsd < product.priceUsd;
    setErrorBanner('');
    try {
      await apiRequest(`/api/admin/products/${encodeURIComponent(product.sku)}`, {
        method: 'PUT',
        token: adminToken!,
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
    if (guardDemoMutation('creating products')) return;
    setErrorBanner('');
    try {
      await apiRequest('/api/admin/products', {
        method: 'POST',
        token: adminToken!,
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
        category: storeConfig.categories[0]?.name || 'Monitors & Displays',
        subcategory: 'Hardware Component',
        swapGroup: storeConfig.compatibilityGroups[0]?.id || 'monitor_display',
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
    if (!renameCatOldSlug || !renameCatNewName.trim() || guardDemoMutation('renaming categories')) return;
    setErrorBanner('');
    try {
      const res = await apiRequest<{ updatedCount: number }>('/api/admin/categories/rename', {
        method: 'POST',
        token: adminToken!,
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
    if (!draft || guardDemoMutation('updating order status')) return;
    setErrorBanner('');
    try {
      await apiRequest(`/api/admin/orders/${encodeURIComponent(orderNumber)}`, {
        method: 'PUT',
        token: adminToken!,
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
    if (!referralDraft || !analyticsDraft || guardDemoMutation('saving referral rules')) return;
    setErrorBanner('');
    try {
      await Promise.all([
        apiRequest('/api/admin/referrals/rules', {
          method: 'PUT',
          token: adminToken!,
          body: referralDraft,
        }),
        apiRequest('/api/admin/analytics', {
          method: 'PUT',
          token: adminToken!,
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
    if (guardDemoMutation('creating promo codes')) return;
    setErrorBanner('');
    try {
      await apiRequest('/api/admin/promotions', {
        method: 'POST',
        token: adminToken!,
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
    if (guardDemoMutation('deleting promo codes')) return;
    setErrorBanner('');
    try {
      await apiRequest(`/api/admin/promotions/${encodeURIComponent(code)}`, {
        method: 'DELETE',
        token: adminToken!,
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
    if (guardDemoMutation('updating payout status')) return;
    setErrorBanner('');
    try {
      await apiRequest(`/api/admin/referrals/ledger/${encodeURIComponent(entryId)}`, {
        method: 'PUT',
        token: adminToken!,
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
    if (!doc || guardDemoMutation('saving legal policies')) return;
    setErrorBanner('');
    try {
      await apiRequest(`/api/admin/legal/${encodeURIComponent(slug)}`, {
        method: 'PUT',
        token: adminToken!,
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
    if (guardDemoMutation('creating storefront FAQs')) return;
    setErrorBanner('');
    try {
      await apiRequest('/api/admin/faqs', {
        method: 'POST',
        token: adminToken!,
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
    if (!draft || guardDemoMutation('saving storefront FAQs')) return;
    setErrorBanner('');
    try {
      await apiRequest(`/api/admin/faqs/${encodeURIComponent(id)}`, {
        method: 'PUT',
        token: adminToken!,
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
    if (guardDemoMutation('deleting storefront FAQs')) return;
    setErrorBanner('');
    try {
      await apiRequest(`/api/admin/faqs/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        token: adminToken!,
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

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'colors', label: 'Themes & Brand Colors', icon: Palette },
    { id: 'store', label: 'Store, Currencies & Socials', icon: Store },
    { id: 'builds', label: 'Builds & Tiers', icon: Layers },
    { id: 'catalog', label: 'Catalog & Sales', icon: Sliders },
    { id: 'orders', label: `Orders (${data.orders.length})`, icon: Package },
    { id: 'marketing', label: 'Promos, Referrals & Pixels', icon: Share2 },
    { id: 'faqs', label: `Storefront FAQs (${data.storefrontFaqs?.length || 0})`, icon: HelpCircle },
    { id: 'legal', label: 'Legal Policies', icon: FileText },
    { id: 'guide', label: 'Built-In Admin Guide', icon: BookOpen },
  ];

  const activeTabLabel = tabs.find((t) => t.id === activeTab)?.label || 'Overview';

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Breadcrumbs
        className="mb-4"
        items={[
          { label: 'Home', href: '/', onClick: () => onNavigate?.('/') },
          {
            label: isDemoMode ? 'Admin Demo Preview' : 'Admin Console',
            href: isDemoMode ? '/admin/demo' : '/admin',
            onClick: () => setActiveTab('colors'),
          },
          { label: activeTabLabel },
        ]}
      />

      {isDemoMode && (
        <div
          className="mb-5 flex flex-wrap items-center justify-between gap-3 border border-[var(--brand-primary)] bg-[var(--surface-tint)] px-4 py-3 text-xs text-[var(--on-surface-tint)]"
          style={{ borderRadius: 'var(--radius-card)' }}
          role="region"
          aria-label="Read-only admin demo notice"
        >
          <span className="inline-flex items-center gap-2 font-semibold">
            <Eye className="h-4 w-4 shrink-0" />
            Preview mode — changes are not saved. You can test theme &amp; brand color previews locally.
          </span>
          {onNavigateAdminMode && (
            <button
              type="button"
              onClick={() => {
                void onRefreshStorefront();
                onNavigateAdminMode(false);
              }}
              className="inline-flex h-9 items-center px-3.5 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--on-primary)',
                borderRadius: 'var(--radius-button)',
              }}
            >
              Sign In as Store Owner
            </button>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-5">
        <div>
          <p className="text-xs font-semibold text-[var(--brand-primary-ink)]">
            Commercial Store Template Control Center
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold text-[var(--text-primary)]">
            {data.storeProfile.storeName} Admin Dashboard
          </h1>
        </div>

        {!isDemoMode && (
          <button
            type="button"
            onClick={onAdminLogout}
            className="h-10 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)] hover:border-red-500"
            style={{ borderRadius: 'var(--radius-button)' }}
          >
            Lock Admin Session
          </button>
        )}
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
          <button
            type="button"
            onClick={() => setErrorBanner('')}
            aria-label="Dismiss error"
            className="inline-flex h-8 w-8 items-center justify-center"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Scrollable Mobile Tab Rail / Desktop Wrap + Scroll-Up Floating Secondary Menu */}
      <ScrollRevealSubnav
        ariaLabel="Quick Admin Section Navigation"
        sectionLabel="Admin"
        inlineClassName="mt-5"
        resetKey={`${isDemoMode ? 'demo' : 'auth'}-${activeTab}`}
        floatingSecondaryContent={
          activeTab === 'builds' ? (
            <div className="flex items-center gap-1.5 overflow-x-auto text-[11px]">
              <span className="shrink-0 font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Jump to Build:
              </span>
              {data.builds.map((b) => (
                <button
                  key={`jump-${b.slug}`}
                  type="button"
                  onClick={() =>
                    document
                      .getElementById(`admin-build-${b.slug}`)
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                  className="inline-flex h-7 shrink-0 items-center whitespace-nowrap border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5 font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary-ink)]"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  {b.name}
                </button>
              ))}
            </div>
          ) : activeTab === 'catalog' ? (
            <div className="flex items-center gap-1.5 overflow-x-auto text-[11px]">
              <span className="shrink-0 font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Catalog Sections:
              </span>
              {[
                { id: 'admin-catalog-create', label: 'Add New SKU' },
                { id: 'admin-catalog-rename', label: 'Rename Category' },
                { id: 'admin-catalog-inventory', label: `Inventory (${filteredProducts.length})` },
              ].map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() =>
                    document
                      .getElementById(sec.id)
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                  className="inline-flex h-7 shrink-0 items-center whitespace-nowrap border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5 font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary-ink)]"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  {sec.label}
                </button>
              ))}
            </div>
          ) : activeTab === 'legal' ? (
            <div className="flex items-center gap-1.5 overflow-x-auto text-[11px]">
              <span className="shrink-0 font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Documents:
              </span>
              {Object.values(legalDrafts).map((doc) => (
                <button
                  key={`jump-legal-${doc.slug}`}
                  type="button"
                  onClick={() =>
                    document
                      .getElementById(`admin-legal-${doc.slug}`)
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                  className="inline-flex h-7 shrink-0 items-center whitespace-nowrap border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5 font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary-ink)]"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  {doc.title}
                </button>
              ))}
            </div>
          ) : undefined
        }
        renderContent={(mode, { scrollToInline }) => (
          <div
            className={`flex gap-2 overflow-x-auto ${
              mode === 'inline'
                ? 'pb-2 md:flex-wrap md:overflow-visible md:pb-0'
                : 'py-0.5'
            }`}
            role="tablist"
            aria-label={mode === 'inline' ? 'Admin workspace sections' : 'Admin quick workspace sections'}
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={`${mode}-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setActiveTab(tab.id);
                    if (mode === 'floating') {
                      window.requestAnimationFrame(() => scrollToInline(16));
                    }
                  }}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border px-3 text-xs font-semibold ${
                    mode === 'floating' ? 'min-h-[38px]' : 'min-h-[44px] px-3.5'
                  } ${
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
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        )}
      />

      {activeTab === 'colors' && (
        <AdminThemeColorsTab
          themes={data.themes}
          colorDraft={colorDraft}
          isDemoMode={isDemoMode}
          onColorDraftChange={setColorDraft}
          onActivateTheme={handleActivateTheme}
          onSaveColors={handleSaveColors}
          findGuideArticle={findGuideArticle}
          onOpenFullGuide={() => setActiveTab('guide')}
        />
      )}

      {activeTab === 'store' && storeDraft && (
        <AdminStoreSetupTab
          storeDraft={storeDraft}
          currenciesDraft={currenciesDraft}
          socialsDraft={socialsDraft}
          isDemoMode={isDemoMode}
          onStoreDraftChange={setStoreDraft}
          onCurrenciesDraftChange={setCurrenciesDraft}
          onSocialsDraftChange={setSocialsDraft}
          onSubmit={handleSaveStoreAndCurrencies}
          findGuideArticle={findGuideArticle}
          onOpenFullGuide={() => setActiveTab('guide')}
        />
      )}

      {activeTab === 'builds' && (
        <AdminBuildsTab
          builds={data.builds}
          buildDrafts={buildDrafts}
          createBuildOpen={createBuildOpen}
          newBuildForm={newBuildForm}
          isDemoMode={isDemoMode}
          onToggleCreateBuild={() => setCreateBuildOpen((p) => !p)}
          onNewBuildFormChange={setNewBuildForm}
          onBuildDraftsChange={setBuildDrafts}
          onCreateBuild={handleCreateBuild}
          onSaveBuildConfig={handleSaveBuildConfig}
          findGuideArticle={findGuideArticle}
          onOpenFullGuide={() => setActiveTab('guide')}
        />
      )}

      {activeTab === 'catalog' && (
        <AdminCatalogTab
          products={data.products}
          filteredProducts={filteredProducts}
          productSearch={productSearch}
          newSkuForm={newSkuForm}
          renameCatOldSlug={renameCatOldSlug}
          renameCatNewName={renameCatNewName}
          distinctCategories={distinctCategories}
          productEditDrafts={productEditDrafts}
          addonDrafts={addonDrafts}
          isDemoMode={isDemoMode}
          onProductSearchChange={setProductSearch}
          onNewSkuFormChange={setNewSkuForm}
          onRenameCatOldSlugChange={setRenameCatOldSlug}
          onRenameCatNewNameChange={setRenameCatNewName}
          onProductEditDraftsChange={setProductEditDrafts}
          onAddonDraftsChange={setAddonDrafts}
          onCreateProduct={handleCreateProduct}
          onRenameCategory={handleRenameCategory}
          onSaveProductRow={handleSaveProductRow}
          onSaveRelatedAddOns={handleSaveRelatedAddOns}
          onToggleProductSale={handleToggleProductSale}
          findGuideArticle={findGuideArticle}
          onOpenFullGuide={() => setActiveTab('guide')}
        />
      )}

      {activeTab === 'orders' && (
        <AdminOrdersTab
          orders={data.orders}
          city={data.storeProfile.city}
          orderStatusDrafts={orderStatusDrafts}
          isDemoMode={isDemoMode}
          onOrderStatusDraftsChange={setOrderStatusDrafts}
          onUpdateOrder={handleUpdateOrder}
        />
      )}

      {activeTab === 'marketing' && referralDraft && analyticsDraft && (
        <AdminMarketingTab
          promotions={data.promotions}
          newPromoForm={newPromoForm}
          referralDraft={referralDraft}
          analyticsDraft={analyticsDraft}
          referralLedger={data.referralLedger}
          isDemoMode={isDemoMode}
          onNewPromoFormChange={setNewPromoForm}
          onReferralDraftChange={setReferralDraft}
          onAnalyticsDraftChange={setAnalyticsDraft}
          onCreatePromo={handleCreatePromo}
          onDeletePromo={handleDeletePromo}
          onSaveMarketing={handleSaveMarketing}
          onUpdateLedgerStatus={handleUpdateLedgerStatus}
          findGuideArticle={findGuideArticle}
          onOpenFullGuide={() => setActiveTab('guide')}
        />
      )}

      {activeTab === 'faqs' && (
        <AdminFaqsTab
          faqs={data.storefrontFaqs || []}
          faqDrafts={faqDrafts}
          newFaqForm={newFaqForm}
          isDemoMode={isDemoMode}
          onNewFaqFormChange={setNewFaqForm}
          onFaqDraftsChange={setFaqDrafts}
          onCreateFaq={handleCreateFaq}
          onSaveFaq={handleSaveFaq}
          onDeleteFaq={handleDeleteFaq}
          findGuideArticle={findGuideArticle}
          onOpenFullGuide={() => setActiveTab('guide')}
        />
      )}

      {activeTab === 'legal' && (
        <AdminLegalTab
          legalDrafts={legalDrafts}
          isDemoMode={isDemoMode}
          onLegalDraftsChange={setLegalDrafts}
          onSaveLegalDoc={handleSaveLegalDoc}
        />
      )}

      {activeTab === 'guide' && (
        <AdminGuideTab
          guideSearch={guideSearch}
          filteredGuide={filteredGuide}
          onGuideSearchChange={setGuideSearch}
        />
      )}
    </div>
  );
};
