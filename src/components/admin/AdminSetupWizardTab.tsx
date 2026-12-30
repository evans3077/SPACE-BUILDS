import React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Circle,
  Loader2,
  Palette,
  Rocket,
  ShieldCheck,
  Store,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  ColorModePreference,
  CurrencyCode,
  CurrencyConfig,
  DiscountPrecedenceRule,
  ReferralRuleConfig,
  SetupStatusPayload,
  StoreProfile,
  StoreVerticalPresetId,
  ThemeConfig,
  ThemeKey,
  TypographyPreset,
} from '../../types';
import { apiRequest } from '../../lib/api';
import type { ColorDraft } from './types';

interface PresetSummary {
  id: StoreVerticalPresetId;
  label: string;
  description: string;
  defaultStoreName: string;
  defaultTagline: string;
  orderNumberPrefix: string;
  defaultThemeKey: ThemeKey;
  primaryHex: string;
  accentHex: string;
  surfaceTintHex: string;
  sampleProductCount: number;
  sampleBuildCount: number;
}

interface AdminSetupWizardTabProps {
  storeDraft: StoreProfile;
  colorDraft: ColorDraft;
  themes: ThemeConfig[];
  currencies: CurrencyConfig[];
  referralDraft: ReferralRuleConfig | null;
  isDemoMode: boolean;
  onStoreDraftChange: React.Dispatch<React.SetStateAction<StoreProfile | null>>;
  onColorDraftChange: React.Dispatch<React.SetStateAction<ColorDraft>>;
  onReferralDraftChange: React.Dispatch<React.SetStateAction<ReferralRuleConfig | null>>;
  onActivateTheme: (themeKey: ThemeKey) => Promise<void>;
  onSaveBrandingAndProfile: () => Promise<void>;
  onSaveReferralRules: () => Promise<void>;
  onOpenTab: (tab: 'catalog' | 'colors' | 'legal' | 'orders' | 'store') => void;
  onReloadOverview: () => Promise<void>;
  onRefreshStorefront: () => Promise<void>;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

const STEPS = [
  { id: 1, label: 'Business Info' },
  { id: 2, label: 'Branding' },
  { id: 3, label: 'Store Vertical' },
  { id: 4, label: 'Catalog Setup' },
  { id: 5, label: 'Stripe Readiness' },
  { id: 6, label: 'Shipping & Rules' },
  { id: 7, label: 'Launch Checklist' },
] as const;

const TIMEZONE_OPTIONS = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Africa/Nairobi',
  'Asia/Tokyo',
  'Australia/Sydney',
];

const TYPOGRAPHY_OPTIONS: Array<{ id: TypographyPreset; label: string; sample: string }> = [
  { id: 'space-inter', label: 'Space Grotesk + Inter', sample: 'Modern Technical' },
  { id: 'editorial-serif', label: 'Editorial Serif', sample: 'Studio & Optics' },
  { id: 'geometric-sans', label: 'Geometric Sans', sample: 'Clean Retail' },
  { id: 'mono-tech', label: 'Compact Technical', sample: 'Precision Lab' },
];

export const AdminSetupWizardTab: React.FC<AdminSetupWizardTabProps> = ({
  storeDraft,
  colorDraft,
  themes,
  currencies,
  referralDraft,
  isDemoMode,
  onStoreDraftChange,
  onColorDraftChange,
  onReferralDraftChange,
  onActivateTheme,
  onSaveBrandingAndProfile,
  onSaveReferralRules,
  onOpenTab,
  onReloadOverview,
  onRefreshStorefront,
  onNotify,
  onError,
}) => {
  const [step, setStep] = React.useState<number>(1);
  const [presets, setPresets] = React.useState<PresetSummary[]>([]);
  const [status, setStatus] = React.useState<SetupStatusPayload | null>(null);
  const [selectedVertical, setSelectedVertical] = React.useState<StoreVerticalPresetId>(
    storeDraft.verticalId || 'computer-hardware'
  );
  const [catalogMode, setCatalogMode] = React.useState<'preset' | 'empty'>('preset');
  const [busy, setBusy] = React.useState(false);

  const loadWizardData = React.useCallback(async () => {
    if (isDemoMode) return;
    try {
      const [presetRes, statusRes] = await Promise.all([
        apiRequest<{ presets: PresetSummary[] }>('/api/admin/setup/presets'),
        apiRequest<SetupStatusPayload>('/api/admin/setup/status'),
      ]);
      setPresets(presetRes.presets || []);
      setStatus(statusRes);
      setSelectedVertical(statusRes.verticalId || storeDraft.verticalId || 'computer-hardware');
    } catch (err) {
      onError((err as Error).message);
    }
  }, [isDemoMode, onError, storeDraft.verticalId]);

  React.useEffect(() => {
    loadWizardData();
  }, [loadWizardData]);

  const handleApplyVertical = async () => {
    if (isDemoMode) return;
    setBusy(true);
    try {
      await apiRequest('/api/admin/setup/apply-vertical', {
        method: 'POST',
        body: {
          verticalId: selectedVertical,
          catalogMode,
          storeName:
            selectedVertical === (storeDraft.verticalId || 'computer-hardware')
              ? storeDraft.storeName
              : undefined,
          orderNumberPrefix:
            selectedVertical === (storeDraft.verticalId || 'computer-hardware')
              ? storeDraft.orderNumberPrefix
              : undefined,
        },
      });
      await onReloadOverview();
      await onRefreshStorefront();
      await loadWizardData();
      onNotify(`Applied "${selectedVertical}" vertical (${catalogMode} catalog).`);
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handlePurgeDemo = async () => {
    if (isDemoMode) return;
    setBusy(true);
    try {
      await apiRequest('/api/admin/setup/purge-demo', { method: 'POST' });
      await onReloadOverview();
      await onRefreshStorefront();
      await loadWizardData();
      onNotify('Demo catalog and sample bundles cleared.');
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteWizard = async () => {
    if (isDemoMode) return;
    setBusy(true);
    try {
      await apiRequest('/api/admin/setup/complete', { method: 'POST' });
      await onReloadOverview();
      await loadWizardData();
      onNotify('Setup wizard marked complete — store is ready for launch.');
    } catch (err) {
      onError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const activeTheme = themes.find((t) => t.isActive) || themes[0];

  return (
    <div className="mt-6 space-y-6">
      <div
        className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
        style={{ borderRadius: 'var(--radius-card)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold flex items-center gap-2">
              <Rocket className="h-4 w-4 text-[var(--brand-primary-ink)]" />
              7-Step First-Run Setup Wizard
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Rebrand and configure this storefront for any product vertical without editing source files.
            </p>
          </div>
          {status && (
            <span
              className="border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 py-1 text-xs font-semibold"
              style={{ borderRadius: 'var(--radius-badge)' }}
            >
              {status.setupWizardCompleted ? 'Setup Complete' : `Mode: ${status.appMode}`}
            </span>
          )}
        </div>

        {/* Stepper */}
        <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {STEPS.map((item) => {
            const isActive = step === item.id;
            const isDone = step > item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setStep(item.id)}
                className={`flex items-center gap-1.5 border px-2.5 py-2 text-left text-xs font-semibold transition ${
                  isActive
                    ? 'border-[var(--brand-primary)] bg-[var(--surface-tint)] text-[var(--brand-primary-ink)]'
                    : isDone
                    ? 'border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                <span className="font-mono-num shrink-0 text-[11px]">{item.id}.</span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step Content */}
      <div
        className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6"
        style={{ borderRadius: 'var(--radius-card)' }}
      >
        {isDemoMode && (
          <div
            className="mb-4 border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200"
            style={{ borderRadius: 'var(--radius-button)' }}
          >
            Read-only demo preview: sign in as store owner to save changes, switch verticals, or run launch actions.
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <h3 className="flex items-center gap-2 font-display text-base font-bold">
              <Store className="h-4 w-4" /> Step 1: Business Information
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold">Store Name</label>
                <input
                  type="text"
                  value={storeDraft.storeName}
                  onChange={(e) => onStoreDraftChange({ ...storeDraft, storeName: e.target.value })}
                  className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold">Support Email</label>
                <input
                  type="email"
                  value={storeDraft.supportEmail}
                  onChange={(e) => onStoreDraftChange({ ...storeDraft, supportEmail: e.target.value })}
                  className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold">Country</label>
                <input
                  type="text"
                  value={storeDraft.country}
                  onChange={(e) => onStoreDraftChange({ ...storeDraft, country: e.target.value })}
                  className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold">City</label>
                <input
                  type="text"
                  value={storeDraft.city}
                  onChange={(e) => onStoreDraftChange({ ...storeDraft, city: e.target.value })}
                  className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold">Business Address</label>
                <input
                  type="text"
                  value={storeDraft.physicalAddress}
                  onChange={(e) => onStoreDraftChange({ ...storeDraft, physicalAddress: e.target.value })}
                  className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold">Default Currency</label>
                <select
                  value={storeDraft.baseCurrency}
                  onChange={(e) =>
                    onStoreDraftChange({ ...storeDraft, baseCurrency: e.target.value as CurrencyCode })
                  }
                  className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  {currencies.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold">Timezone</label>
                <select
                  value={storeDraft.timezone || 'UTC'}
                  onChange={(e) => onStoreDraftChange({ ...storeDraft, timezone: e.target.value })}
                  className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  {TIMEZONE_OPTIONS.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold">Order Number Prefix (2–6 chars)</label>
                <input
                  type="text"
                  maxLength={6}
                  value={storeDraft.orderNumberPrefix || 'SB'}
                  onChange={(e) =>
                    onStoreDraftChange({
                      ...storeDraft,
                      orderNumberPrefix: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''),
                    })
                  }
                  placeholder="e.g. PH, GM, ORD"
                  className="font-mono-num mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm uppercase"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
            </div>
            <button
              type="button"
              disabled={isDemoMode || busy}
              onClick={onSaveBrandingAndProfile}
              className="mt-2 inline-flex h-10 items-center px-5 text-xs font-semibold disabled:opacity-50"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--on-primary)',
                borderRadius: 'var(--radius-button)',
              }}
            >
              Save Business Info
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h3 className="flex items-center gap-2 font-display text-base font-bold">
              <Palette className="h-4 w-4" /> Step 2: Branding, Theme &amp; Typography
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold">Logo URL (or uploaded /api/media/... URL)</label>
                <input
                  type="text"
                  value={storeDraft.logoUrl || ''}
                  onChange={(e) => onStoreDraftChange({ ...storeDraft, logoUrl: e.target.value })}
                  placeholder="/api/media/med-... or https://..."
                  className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold">Favicon URL</label>
                <input
                  type="text"
                  value={storeDraft.faviconUrl || ''}
                  onChange={(e) => onStoreDraftChange({ ...storeDraft, faviconUrl: e.target.value })}
                  placeholder="/api/media/med-... or https://..."
                  className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold">Primary Color (Hex)</label>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="color"
                    value={colorDraft.primaryHex}
                    onChange={(e) => onColorDraftChange({ ...colorDraft, primaryHex: e.target.value })}
                    className="h-10 w-12 cursor-pointer border border-[var(--border-hairline)]"
                  />
                  <input
                    type="text"
                    value={colorDraft.primaryHex}
                    onChange={(e) => onColorDraftChange({ ...colorDraft, primaryHex: e.target.value })}
                    className="font-mono-num h-10 flex-1 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold">Accent Color (Hex)</label>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="color"
                    value={colorDraft.accentHex}
                    onChange={(e) => onColorDraftChange({ ...colorDraft, accentHex: e.target.value })}
                    className="h-10 w-12 cursor-pointer border border-[var(--border-hairline)]"
                  />
                  <input
                    type="text"
                    value={colorDraft.accentHex}
                    onChange={(e) => onColorDraftChange({ ...colorDraft, accentHex: e.target.value })}
                    className="font-mono-num h-10 flex-1 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold">Typography Preset</label>
                <select
                  value={storeDraft.typographyPreset || 'space-inter'}
                  onChange={(e) =>
                    onStoreDraftChange({
                      ...storeDraft,
                      typographyPreset: e.target.value as TypographyPreset,
                    })
                  }
                  className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  {TYPOGRAPHY_OPTIONS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label} — {t.sample}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold">Light / Dark Color Mode</label>
                <select
                  value={storeDraft.colorMode || 'auto'}
                  onChange={(e) =>
                    onStoreDraftChange({
                      ...storeDraft,
                      colorMode: e.target.value as ColorModePreference,
                    })
                  }
                  className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  <option value="auto">Theme Default</option>
                  <option value="light">Force Light Mode</option>
                  <option value="dark">Force Dark Mode</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold">Built-In Theme ({activeTheme?.displayName})</label>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {themes.map((t) => (
                  <button
                    key={t.themeKey}
                    type="button"
                    disabled={isDemoMode}
                    onClick={() => onActivateTheme(t.themeKey)}
                    className={`border p-3 text-left text-xs transition ${
                      t.isActive
                        ? 'border-[var(--brand-primary)] bg-[var(--surface-tint)] font-bold'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]'
                    }`}
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    <div>{t.displayName}</div>
                    <div className="mt-0.5 text-[11px] font-normal text-[var(--text-secondary)]">
                      {t.isActive ? 'Active theme' : 'Click to activate'}
                    </div>
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              disabled={isDemoMode || busy}
              onClick={onSaveBrandingAndProfile}
              className="mt-2 inline-flex h-10 items-center px-5 text-xs font-semibold disabled:opacity-50"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--on-primary)',
                borderRadius: 'var(--radius-button)',
              }}
            >
              Save Branding &amp; Colors
            </button>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <h3 className="font-display text-base font-bold">Step 3: Choose Store Vertical Preset</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Select a vertical to configure categories, compatibility groups, terminology, order prefix, SEO metadata, and optional sample bundles.
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(presets.length > 0
                ? presets
                : [
                    { id: 'computer-hardware' as const, label: 'Computer Hardware', description: 'Computers & desk bundles', orderNumberPrefix: 'SB', defaultStoreName: 'Space Builds', defaultTagline: '', defaultThemeKey: 'orbital-command' as ThemeKey, primaryHex: '#0369A1', accentHex: '#0EA5E9', surfaceTintHex: '#F0F9FF', sampleProductCount: 25, sampleBuildCount: 7 },
                    { id: 'photography' as const, label: 'Photography', description: 'Cameras, lenses & lighting kits', orderNumberPrefix: 'PH', defaultStoreName: 'Aperture Field Supply', defaultTagline: '', defaultThemeKey: 'studio-minimalist' as ThemeKey, primaryHex: '#1F2937', accentHex: '#D97706', surfaceTintHex: '#FFFBEB', sampleProductCount: 8, sampleBuildCount: 1 },
                    { id: 'gaming' as const, label: 'Gaming', description: 'Displays, input & esports loadouts', orderNumberPrefix: 'GM', defaultStoreName: 'Apex Arena Gear', defaultTagline: '', defaultThemeKey: 'esports-rig-lab' as ThemeKey, primaryHex: '#6D28D9', accentHex: '#22D3EE', surfaceTintHex: '#F5F3FF', sampleProductCount: 3, sampleBuildCount: 1 },
                    { id: 'studio-gear' as const, label: 'Studio Gear', description: 'Mics, interfaces & acoustic kits', orderNumberPrefix: 'SG', defaultStoreName: 'Harmonic Studio Gear', defaultTagline: '', defaultThemeKey: 'warm-creator' as ThemeKey, primaryHex: '#B45309', accentHex: '#F59E0B', surfaceTintHex: '#FFFBEB', sampleProductCount: 3, sampleBuildCount: 1 },
                    { id: 'electronics' as const, label: 'Electronics', description: 'Smart home & modular power gear', orderNumberPrefix: 'EL', defaultStoreName: 'Circuit & Goods', defaultTagline: '', defaultThemeKey: 'modular-blueprint' as ThemeKey, primaryHex: '#0F766E', accentHex: '#14B8A6', surfaceTintHex: '#F0FDFA', sampleProductCount: 2, sampleBuildCount: 1 },
                    { id: 'custom' as const, label: 'Custom', description: 'Blank white-label storefront', orderNumberPrefix: 'ST', defaultStoreName: 'My Modular Store', defaultTagline: '', defaultThemeKey: 'studio-minimalist' as ThemeKey, primaryHex: '#334155', accentHex: '#0284C7', surfaceTintHex: '#F8FAFC', sampleProductCount: 0, sampleBuildCount: 0 },
                  ]
              ).map((preset) => {
                const selected = selectedVertical === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setSelectedVertical(preset.id)}
                    className={`border p-4 text-left transition ${
                      selected
                        ? 'border-[var(--brand-primary)] bg-[var(--surface-tint)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]'
                    }`}
                    style={{ borderRadius: 'var(--radius-card)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold">{preset.label}</span>
                      <span className="font-mono-num text-[11px] text-[var(--text-secondary)]">
                        {preset.orderNumberPrefix}-
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">{preset.description}</p>
                    <div className="mt-2 flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                      <span
                        className="inline-block h-3 w-3 rounded-full border border-black/10"
                        style={{ backgroundColor: preset.primaryHex }}
                      />
                      <span>{preset.sampleProductCount} sample items</span>
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                disabled={isDemoMode || busy}
                onClick={handleApplyVertical}
                className="inline-flex h-10 items-center gap-2 px-5 text-xs font-semibold disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--on-primary)',
                  borderRadius: 'var(--radius-button)',
                }}
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Apply Vertical Preset
              </button>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <h3 className="font-display text-base font-bold">Step 4: Initial Catalog Setup</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <button
                type="button"
                onClick={() => setCatalogMode('preset')}
                className={`border p-4 text-left text-xs ${
                  catalogMode === 'preset'
                    ? 'border-[var(--brand-primary)] bg-[var(--surface-tint)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]'
                }`}
                style={{ borderRadius: 'var(--radius-card)' }}
              >
                <div className="font-bold text-sm">Demo / Preset Catalog</div>
                <p className="mt-1 text-[var(--text-secondary)]">
                  Populate sample products and configurable bundles for the selected vertical.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setCatalogMode('empty')}
                className={`border p-4 text-left text-xs ${
                  catalogMode === 'empty'
                    ? 'border-[var(--brand-primary)] bg-[var(--surface-tint)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]'
                }`}
                style={{ borderRadius: 'var(--radius-card)' }}
              >
                <div className="font-bold text-sm">Empty Store</div>
                <p className="mt-1 text-[var(--text-secondary)]">
                  Start clean with zero demo items and add real SKUs manually or via CSV.
                </p>
              </button>
              <button
                type="button"
                onClick={() => onOpenTab('catalog')}
                className="border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-4 text-left text-xs hover:border-[var(--brand-primary)]"
                style={{ borderRadius: 'var(--radius-card)' }}
              >
                <div className="flex items-center gap-1.5 font-bold text-sm">
                  <Upload className="h-4 w-4" /> Import CSV Catalog
                </div>
                <p className="mt-1 text-[var(--text-secondary)]">
                  Open the Catalog tab to download a sample CSV, preview rows, and import.
                </p>
              </button>
            </div>
            <button
              type="button"
              disabled={isDemoMode || busy}
              onClick={handleApplyVertical}
              className="inline-flex h-10 items-center gap-2 px-5 text-xs font-semibold disabled:opacity-50"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--on-primary)',
                borderRadius: 'var(--radius-button)',
              }}
            >
              Apply Catalog Selection ({catalogMode === 'empty' ? 'Empty Store' : 'Preset Catalog'})
            </button>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-4">
            <h3 className="flex items-center gap-2 font-display text-base font-bold">
              <ShieldCheck className="h-4 w-4" /> Step 5: Stripe Connection &amp; Webhook Readiness
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Payments use Stripe exclusively in live mode. Configure secrets in your hosting environment variables — never commit keys into source files.
            </p>
            <div className="space-y-2.5 text-xs">
              <div
                className="flex items-center justify-between border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-3"
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                <span className="font-semibold">STRIPE_SECRET_KEY</span>
                <span className={status?.stripeConfigured ? 'font-bold text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                  {status?.stripeConfigured ? 'Configured' : 'Not detected'}
                </span>
              </div>
              <div
                className="flex items-center justify-between border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-3"
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                <span className="font-semibold">STRIPE_WEBHOOK_SECRET</span>
                <span className={status?.stripeWebhookConfigured ? 'font-bold text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}>
                  {status?.stripeWebhookConfigured ? 'Configured' : 'Not detected'}
                </span>
              </div>
              <div
                className="border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-3 text-[var(--text-secondary)]"
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                Webhook endpoint URL:{' '}
                <code className="font-mono-num text-[var(--text-primary)]">
                  /api/webhooks/stripe
                </code>
              </div>
            </div>
          </div>
        )}

        {step === 6 && (
          <div className="space-y-4">
            <h3 className="font-display text-base font-bold">Step 6: Shipping &amp; Business Rules</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold">Return Window (Days)</label>
                <input
                  type="number"
                  min={0}
                  max={365}
                  value={storeDraft.returnsWindowDays ?? 30}
                  onChange={(e) =>
                    onStoreDraftChange({
                      ...storeDraft,
                      returnsWindowDays: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="font-mono-num mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold">Discount Stacking Rule</label>
                <select
                  value={storeDraft.discountPrecedence || 'stack_both'}
                  onChange={(e) =>
                    onStoreDraftChange({
                      ...storeDraft,
                      discountPrecedence: e.target.value as DiscountPrecedenceRule,
                    })
                  }
                  className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  <option value="stack_both">Stack Sales + Bundle Tiers + Promo</option>
                  <option value="best_discount_wins">Best Single Discount Wins</option>
                </select>
              </div>
              {referralDraft && (
                <>
                  <div>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold mt-2">
                      <input
                        type="checkbox"
                        checked={referralDraft.isEnabled}
                        onChange={(e) =>
                          onReferralDraftChange({ ...referralDraft, isEnabled: e.target.checked })
                        }
                      />
                      Enable Referral Commission Program
                    </label>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold">Referral Commission Rate (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      step="0.5"
                      value={referralDraft.baseRatePercent}
                      onChange={(e) =>
                        onReferralDraftChange({
                          ...referralDraft,
                          baseRatePercent: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="font-mono-num mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    />
                  </div>
                </>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={isDemoMode || busy}
                onClick={async () => {
                  await onSaveBrandingAndProfile();
                  if (referralDraft) await onSaveReferralRules();
                }}
                className="inline-flex h-10 items-center px-5 text-xs font-semibold disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--on-primary)',
                  borderRadius: 'var(--radius-button)',
                }}
              >
                Save Business Rules
              </button>
              <button
                type="button"
                onClick={() => onOpenTab('orders')}
                className="inline-flex h-10 items-center border border-[var(--border-hairline)] px-4 text-xs font-semibold"
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                Configure Shipping Zones
              </button>
            </div>
          </div>
        )}

        {step === 7 && (
          <div className="space-y-4">
            <h3 className="flex items-center gap-2 font-display text-base font-bold">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Step 7: Launch Checklist
            </h3>
            <div className="space-y-2">
              {(status?.checklist || []).map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-3 text-xs"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  <div className="flex items-start gap-2.5">
                    {item.status === 'ready' ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    ) : item.status === 'warning' ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    ) : (
                      <Circle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                    )}
                    <div>
                      <div className="font-bold">{item.label}</div>
                      <div className="text-[var(--text-secondary)]">{item.detail}</div>
                    </div>
                  </div>
                  {item.actionTab && item.actionTab !== 'setup' && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenTab(item.actionTab as 'catalog' | 'colors' | 'legal' | 'orders' | 'store')
                      }
                      className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    >
                      Open
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              {status?.demoDataActive && (
                <button
                  type="button"
                  disabled={isDemoMode || busy}
                  onClick={handlePurgeDemo}
                  className="inline-flex h-10 items-center gap-1.5 border border-red-500/40 bg-red-500/10 px-4 text-xs font-semibold text-red-700 dark:text-red-300 disabled:opacity-50"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove Demo Catalog Data
                </button>
              )}
              <button
                type="button"
                disabled={isDemoMode || busy}
                onClick={handleCompleteWizard}
                className="inline-flex h-10 items-center gap-2 px-5 text-xs font-semibold disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--on-primary)',
                  borderRadius: 'var(--radius-button)',
                }}
              >
                <Rocket className="h-3.5 w-3.5" /> Mark Store Setup Complete
              </button>
            </div>
          </div>
        )}

        {/* Navigation footer */}
        <div className="mt-6 flex items-center justify-between border-t border-[var(--border-hairline)] pt-4">
          <button
            type="button"
            disabled={step <= 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="inline-flex h-9 items-center gap-1.5 border border-[var(--border-hairline)] px-3.5 text-xs font-semibold disabled:opacity-40"
            style={{ borderRadius: 'var(--radius-button)' }}
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Previous
          </button>
          <span className="font-mono-num text-xs text-[var(--text-secondary)]">
            Step {step} of {STEPS.length}
          </span>
          <button
            type="button"
            disabled={step >= STEPS.length}
            onClick={() => setStep((s) => Math.min(STEPS.length, s + 1))}
            className="inline-flex h-9 items-center gap-1.5 px-3.5 text-xs font-semibold disabled:opacity-40"
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--on-primary)',
              borderRadius: 'var(--radius-button)',
            }}
          >
            Next <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
