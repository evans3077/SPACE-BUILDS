import React from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Eye,
  FileText,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  Mail,
  Package,
  Palette,
  Rocket,
  Share2,
  Sliders,
  Store,
  X,
} from 'lucide-react';
import { useAdminAuthState } from '../hooks/useAdminAuthState';
import type {
  AnalyticsIntegration,
  CurrencyConfig,
  CustomBuild,
  InventoryAdjustmentRecord,
  LegalDocument,
  Product,
  ReferralLedgerEntry,
  ReferralRuleConfig,
  ShippingRuleConfig,
  SocialAccount,
  StorefrontFaqItem,
  StoreProfile,
  ThemeKey,
} from '../types';
import { storeConfig } from '../config/store.config';
import { ApiError, apiRequest } from '../lib/api';
import { getEffectiveFulfillmentStatus } from '../lib/orderStatus';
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
import { AdminMediaLibraryTab } from './admin/AdminMediaLibraryTab';
import { AdminOrdersTab, type ReconciliationReport } from './admin/AdminOrdersTab';
import { AdminDiagnosticsTab } from './admin/AdminDiagnosticsTab';
import { AdminSetupWizardTab } from './admin/AdminSetupWizardTab';
import { AdminStoreSetupTab } from './admin/AdminStoreSetupTab';
import { AdminThemeColorsTab } from './admin/AdminThemeColorsTab';
import { Breadcrumbs } from './Breadcrumbs';
import { StickySubnav } from './StickySubnav';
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
  adminAuthenticated: boolean;
  isDemoRoute?: boolean;
  onNavigateAdminMode?: (demo: boolean) => void;
  onNavigate?: (path: string) => void;
  onAdminAuthenticated: () => void;
  onAdminLogout: () => void;
  onRefreshStorefront: () => Promise<void>;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  adminAuthenticated,
  isDemoRoute = false,
  onNavigateAdminMode,
  onNavigate,
  onAdminAuthenticated,
  onAdminLogout,
  onRefreshStorefront,
}) => {
  const {
    authStatus,
    setAuthStatus,
    passcode,
    setPasscode,
    setupToken,
    setSetupToken,
    totpChallenge,
    setTotpChallenge,
    totpCode,
    setTotpCode,
    recoveryCode,
    setRecoveryCode,
    authError,
    setAuthError,
    authLoading,
    setAuthLoading,
  } = useAdminAuthState();

  const isDemoMode = Boolean(isDemoRoute && !adminAuthenticated && storeConfig.features.enableAdminDemo);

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
  const [inventoryAdjustments, setInventoryAdjustments] = React.useState<InventoryAdjustmentRecord[]>([]);
  const [adjustmentsLoading, setAdjustmentsLoading] = React.useState(false);
  const [reconciliation, setReconciliation] = React.useState<ReconciliationReport | null>(null);
  const [reconcileLoading, setReconcileLoading] = React.useState(false);
  const [refundingOrder, setRefundingOrder] = React.useState<string | null>(null);
  const [newPromoForm, setNewPromoForm] = React.useState<NewPromoFormState>({
    code: '',
    title: '',
    discountPercent: '10',
    minSpendUsd: '500',
    expiresAt: '2027-12-31',
  });

  const [guideSearch, setGuideSearch] = React.useState('');
  const [productSearch, setProductSearch] = React.useState('');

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
        fulfillmentStatus: getEffectiveFulfillmentStatus(o),
        carrierName: o.carrierName || '',
        trackingNumber: o.trackingNumber || '',
        notifyCustomer: true,
        note: '',
        location: `${res.storeProfile.city} Dispatch`,
      };
    });
    setOrderStatusDrafts(oMap);
  }, []);

  const loadAdminOverview = React.useCallback(async () => {
    if (adminAuthenticated) {
      const res = await apiRequest<AdminOverviewPayload>('/api/admin/overview');
      hydrateFromOverview(res);
      return;
    }
    if (isDemoMode) {
      const res = await apiRequest<AdminOverviewPayload>('/api/admin/demo/overview');
      hydrateFromOverview(res);
    }
  }, [adminAuthenticated, isDemoMode, hydrateFromOverview]);

  React.useEffect(() => {
    if (adminAuthenticated || isDemoMode) {
      loadAdminOverview().catch((err) => setErrorBanner((err as Error).message));
    } else {
      setData(null);
    }
  }, [adminAuthenticated, isDemoMode, loadAdminOverview]);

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
      await apiRequest<{ token: string }>(endpoint, {
        method: 'POST',
        body: authStatus?.needsClaim
          ? { passcode, setupToken: setupToken.trim() || undefined }
          : {
              passcode,
              totpCode: totpCode.trim() || undefined,
              recoveryCode: recoveryCode.trim() || undefined,
            },
      });
      setPasscode('');
      setSetupToken('');
      setTotpChallenge(false);
      setTotpCode('');
      setRecoveryCode('');
      onAdminAuthenticated();
    } catch (err) {
      if (err instanceof ApiError && err.data.requiresTotp) {
        setTotpChallenge(true);
      }
      setAuthError((err as Error).message);
    } finally {
      setAuthLoading(false);
    }
  };

  if (!adminAuthenticated && !isDemoMode) {
    return (
      <AdminLoginPanel
        authStatus={authStatus}
        passcode={passcode}
        setupToken={setupToken}
        totpRequired={totpChallenge}
        totpCode={totpCode}
        recoveryCode={recoveryCode}
        authError={authError}
        authLoading={authLoading}
        onPasscodeChange={setPasscode}
        onSetupTokenChange={setSetupToken}
        onTotpCodeChange={setTotpCode}
        onRecoveryCodeChange={setRecoveryCode}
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
          body: storeDraft,
        }),
        apiRequest('/api/admin/currencies', {
          method: 'PUT',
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
        body: { oldSlug: renameCatOldSlug, newName: renameCatNewName.trim() },
      });
      setRenameCatNewName('');
      await Promise.all([loadAdminOverview(), onRefreshStorefront()]);
      showNotice(`Renamed category across ${res.updatedCount} SKUs.`);
    } catch (err) {
      setErrorBanner((err as Error).message);
    }
  };

  const handleLoadInventoryAdjustments = async () => {
    if (guardDemoMutation('viewing inventory adjustments')) return;
    setAdjustmentsLoading(true);
    try {
      const res = await apiRequest<{ items: InventoryAdjustmentRecord[] }>(
        '/api/admin/inventory/adjustments?page=1&pageSize=50'
      );
      setInventoryAdjustments(res.items || []);
    } catch (err) {
      setErrorBanner((err as Error).message);
    } finally {
      setAdjustmentsLoading(false);
    }
  };

  const handleReleaseExpiredReservations = async () => {
    if (guardDemoMutation('releasing expired stock holds')) return;
    setErrorBanner('');
    try {
      const res = await apiRequest<{ releasedCount: number }>(
        '/api/admin/inventory/release-expired',
        { method: 'POST' }
      );
      await Promise.all([loadAdminOverview(), onRefreshStorefront()]);
      showNotice(`Released ${res.releasedCount} expired stock reservation(s).`);
    } catch (err) {
      setErrorBanner((err as Error).message);
    }
  };

  const handleSaveShippingRules = async (rules: ShippingRuleConfig) => {
    if (guardDemoMutation('saving shipping rules')) return;
    setErrorBanner('');
    try {
      await apiRequest('/api/admin/shipping-rules', {
        method: 'PUT',
        body: rules,
      });
      await loadAdminOverview();
      showNotice('Updated configurable shipping zones and stock hold window.');
    } catch (err) {
      setErrorBanner((err as Error).message);
    }
  };

  const handleAddOrderNote = async (orderNumber: string, text: string) => {
    if (guardDemoMutation('adding internal notes')) return;
    setErrorBanner('');
    try {
      await apiRequest(`/api/admin/orders/${encodeURIComponent(orderNumber)}/notes`, {
        method: 'POST',
        body: { text },
      });
      await loadAdminOverview();
      showNotice(`Added internal note to ${orderNumber}.`);
    } catch (err) {
      setErrorBanner((err as Error).message);
    }
  };

  const handleExportOrdersCsv = async (filters: {
    search?: string;
    fulfillmentStatus?: string;
    paymentStatus?: string;
  }) => {
    if (guardDemoMutation('exporting orders CSV')) return;
    setErrorBanner('');
    try {
      const params = new URLSearchParams();
      if (filters.search) params.set('search', filters.search);
      if (filters.fulfillmentStatus) params.set('fulfillmentStatus', filters.fulfillmentStatus);
      if (filters.paymentStatus) params.set('paymentStatus', filters.paymentStatus);
      const q = params.toString() ? `?${params.toString()}` : '';
      const response = await fetch(`/api/admin/orders/export.csv${q}`, {
        credentials: 'include',
      });
      if (!response.ok) {
        throw new Error('Failed to export orders CSV.');
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `orders-export-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showNotice('Downloaded orders CSV export.');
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
        body: {
          status: draft.status,
          fulfillmentStatus: draft.fulfillmentStatus,
          carrierName: draft.carrierName.trim() || undefined,
          trackingNumber: draft.trackingNumber.trim() || undefined,
          notifyCustomer: draft.notifyCustomer,
          statusLabel: draft.note.trim() ? `Order ${draft.fulfillmentStatus}` : undefined,
          location: draft.location,
          note: draft.note,
        },
      });
      await loadAdminOverview();
      showNotice(`Updated order ${orderNumber} to ${draft.fulfillmentStatus}.`);
    } catch (err) {
      setErrorBanner((err as Error).message);
    }
  };

  const handleRefundOrder = async (
    orderNumber: string,
    payload: {
      amountDisplay?: number;
      reason: 'duplicate' | 'fraudulent' | 'requested_by_customer';
    }
  ) => {
    if (guardDemoMutation('issuing refunds')) return;
    setRefundingOrder(orderNumber);
    setErrorBanner('');
    try {
      const res = await apiRequest<{ refund: { amountDisplay: number; currencyCode: string; isFullRefund: boolean } }>(
        `/api/admin/orders/${encodeURIComponent(orderNumber)}/refund`,
        {
          method: 'POST',
          body: payload,
        }
      );
      await loadAdminOverview();
      showNotice(
        `${res.refund.isFullRefund ? 'Full' : 'Partial'} refund of ${res.refund.amountDisplay} ${res.refund.currencyCode} issued for ${orderNumber}.`
      );
    } catch (err) {
      setErrorBanner((err as Error).message);
    } finally {
      setRefundingOrder(null);
    }
  };

  const handleRunReconciliation = async () => {
    if (guardDemoMutation('reconciling payments')) return;
    setReconcileLoading(true);
    setErrorBanner('');
    try {
      const report = await apiRequest<ReconciliationReport>('/api/admin/payments/reconcile');
      setReconciliation(report);
      showNotice(
        `Reconciled ${report.summary.checked} orders (${report.summary.inSync} in sync, ${report.summary.mismatches} mismatches).`
      );
    } catch (err) {
      setErrorBanner((err as Error).message);
    } finally {
      setReconcileLoading(false);
    }
  };

  const handleSyncReconcileOrder = async (orderNumber: string) => {
    if (guardDemoMutation('syncing order payment status')) return;
    setErrorBanner('');
    try {
      await apiRequest(`/api/admin/payments/reconcile/${encodeURIComponent(orderNumber)}/sync`, {
        method: 'POST',
      });
      await Promise.all([loadAdminOverview(), handleRunReconciliation()]);
      showNotice(`Synced order ${orderNumber} payment status from Stripe.`);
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
          body: referralDraft,
        }),
        apiRequest('/api/admin/analytics', {
          method: 'PUT',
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
    { id: 'setup', label: 'Setup', icon: Rocket },
    { id: 'colors', label: 'Themes', icon: Palette },
    { id: 'store', label: 'Store & Socials', icon: Store },
    { id: 'builds', label: 'Builds & Rules', icon: Layers },
    { id: 'catalog', label: 'Catalog & CSV', icon: Sliders },
    { id: 'media', label: 'Media', icon: ImageIcon },
    { id: 'orders', label: `Orders (${data.orders.length})`, icon: Package },
    { id: 'diagnostics', label: 'Emails & Webhooks', icon: Mail },
    { id: 'marketing', label: 'Promos & Refs', icon: Share2 },
    { id: 'faqs', label: `FAQs (${data.storefrontFaqs?.length || 0})`, icon: HelpCircle },
    { id: 'legal', label: 'Legal', icon: FileText },
    { id: 'guide', label: 'Guide', icon: BookOpen },
  ];

  const activeTabLabel = tabs.find((t) => t.id === activeTab)?.label || 'Overview';

  const subnavItems = [
    { id: 'setup', label: 'Setup', icon: Rocket, onSelect: () => setActiveTab('setup') },
    { id: 'colors', label: 'Themes', icon: Palette, onSelect: () => setActiveTab('colors') },
    { id: 'store', label: 'Store & Socials', icon: Store, onSelect: () => setActiveTab('store') },
    { id: 'builds', label: 'Builds & Rules', icon: Layers, onSelect: () => setActiveTab('builds') },
    { id: 'catalog', label: 'Catalog & CSV', icon: Sliders, onSelect: () => setActiveTab('catalog') },
    { id: 'media', label: 'Media', icon: ImageIcon, onSelect: () => setActiveTab('media') },
    { id: 'orders', label: 'Orders', badge: data.orders.length, icon: Package, onSelect: () => setActiveTab('orders') },
    { id: 'diagnostics', label: 'Emails & Webhooks', icon: Mail, onSelect: () => setActiveTab('diagnostics') },
    { id: 'marketing', label: 'Promos & Refs', icon: Share2, onSelect: () => setActiveTab('marketing') },
    { id: 'faqs', label: 'FAQs', badge: data.storefrontFaqs?.length || 0, icon: HelpCircle, onSelect: () => setActiveTab('faqs') },
    { id: 'legal', label: 'Legal', icon: FileText, onSelect: () => setActiveTab('legal') },
    { id: 'guide', label: 'Guide', icon: BookOpen, onSelect: () => setActiveTab('guide') },
  ];

  return (
    <div className="w-full">
      <div className="mx-auto max-w-7xl px-4 pb-5 pt-8 sm:px-6 lg:px-8">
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
            onClick={() => {
              void apiRequest('/api/admin/auth/logout', { method: 'POST' }).catch(() => {});
              onAdminLogout();
            }}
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

      </div>

      {/* Predictable Single-Row Sticky Admin Workspace Navigation */}
      <StickySubnav
        ariaLabel="Admin workspace sections"
        sectionLabel="Admin"
        items={subnavItems}
        activeId={activeTab}
        scrollToContentOnSelect
      />

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {activeTab === 'setup' && storeDraft && (
        <AdminSetupWizardTab
          storeDraft={storeDraft}
          colorDraft={colorDraft}
          themes={data.themes}
          currencies={currenciesDraft}
          referralDraft={referralDraft}
          isDemoMode={isDemoMode}
          onStoreDraftChange={setStoreDraft}
          onColorDraftChange={setColorDraft}
          onReferralDraftChange={setReferralDraft}
          onActivateTheme={handleActivateTheme}
          onSaveBrandingAndProfile={async () => {
            try {
              await apiRequest('/api/admin/store-profile', { method: 'PUT', body: storeDraft });
              await apiRequest('/api/admin/colors', { method: 'PUT', body: colorDraft });
              await loadAdminOverview();
              await onRefreshStorefront();
              showNotice('Saved store identity & branding.');
            } catch (err) {
              setErrorBanner((err as Error).message);
            }
          }}
          onSaveReferralRules={async () => {
            if (!referralDraft) return;
            try {
              await apiRequest('/api/admin/referrals/rules', { method: 'PUT', body: referralDraft });
              await loadAdminOverview();
              showNotice('Saved referral rules.');
            } catch (err) {
              setErrorBanner((err as Error).message);
            }
          }}
          onOpenTab={(tab) => setActiveTab(tab)}
          onReloadOverview={loadAdminOverview}
          onRefreshStorefront={onRefreshStorefront}
          onNotify={showNotice}
          onError={setErrorBanner}
        />
      )}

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
          inventoryAdjustments={inventoryAdjustments}
          adjustmentsLoading={adjustmentsLoading}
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
          onReleaseExpiredReservations={handleReleaseExpiredReservations}
          onLoadInventoryAdjustments={handleLoadInventoryAdjustments}
          onReloadOverview={loadAdminOverview}
          onRefreshStorefront={onRefreshStorefront}
          onNotify={showNotice}
          onError={setErrorBanner}
          findGuideArticle={findGuideArticle}
          onOpenFullGuide={() => setActiveTab('guide')}
        />
      )}

      {activeTab === 'media' && (
        <AdminMediaLibraryTab
          products={data.products}
          isDemoMode={isDemoMode}
          onReloadOverview={loadAdminOverview}
          onRefreshStorefront={onRefreshStorefront}
          onNotify={showNotice}
          onError={setErrorBanner}
        />
      )}

      {activeTab === 'orders' && (
        <AdminOrdersTab
          orders={data.orders}
          city={data.storeProfile.city}
          storeName={data.storeProfile.storeName}
          shippingRules={data.shippingRules}
          orderStatusDrafts={orderStatusDrafts}
          isDemoMode={isDemoMode}
          reconciliation={reconciliation}
          reconcileLoading={reconcileLoading}
          refundingOrder={refundingOrder}
          onOrderStatusDraftsChange={setOrderStatusDrafts}
          onUpdateOrder={handleUpdateOrder}
          onAddOrderNote={handleAddOrderNote}
          onExportOrdersCsv={handleExportOrdersCsv}
          onSaveShippingRules={handleSaveShippingRules}
          onRefundOrder={handleRefundOrder}
          onRunReconciliation={handleRunReconciliation}
          onSyncReconcileOrder={handleSyncReconcileOrder}
        />
      )}

      {activeTab === 'diagnostics' && (
        <AdminDiagnosticsTab
          orders={data.orders}
          supportEmail={data.storeProfile.supportEmail}
          isDemoMode={isDemoMode}
          onNotify={showNotice}
          onError={setErrorBanner}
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
    </div>
  );
};
