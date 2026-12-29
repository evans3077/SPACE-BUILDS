import React from 'react';
import {
  ArrowRight,
  Bookmark,
  Briefcase,
  Check,
  Copy,
  Cpu,
  Download,
  Gamepad2,
  Gift,
  KeyRound,
  LogOut,
  Package,
  Palette,
  Share2,
  Smartphone,
  Terminal,
  Trash2,
  TrendingUp,
  UserCheck,
  Video,
} from 'lucide-react';
import type {
  CurrencyConfig,
  CustomBuild,
  CustomerPromotion,
  Order,
  PublicCustomer,
  ReferralLedgerEntry,
  ReferralRuleConfig,
  SavedBuild,
} from '../types';
import { apiRequest } from '../lib/api';
import { copyToClipboard } from '../lib/clipboard';
import { formatMoney } from '../lib/currency';
import {
  getPersonaProfile,
  getPersonaSurfaceStyle,
  type PersonaIconKey,
} from '../lib/personaProfiles';
import { Breadcrumbs } from './Breadcrumbs';
import { StickySubnav } from './StickySubnav';

function renderAccountPersonaIcon(iconKey: PersonaIconKey, className = 'h-3.5 w-3.5') {
  switch (iconKey) {
    case 'brain-circuit':
      return <Cpu className={className} />;
    case 'terminal':
      return <Terminal className={className} />;
    case 'briefcase':
      return <Briefcase className={className} />;
    case 'gamepad':
      return <Gamepad2 className={className} />;
    case 'palette':
      return <Palette className={className} />;
    case 'video':
      return <Video className={className} />;
    case 'smartphone':
      return <Smartphone className={className} />;
    default:
      return <Cpu className={className} />;
  }
}

export type CustomerAuthMode = 'login' | 'register' | 'reset';

interface CustomerPortalViewProps {
  customer: PublicCustomer | null;
  currency: CurrencyConfig;
  allBuilds?: CustomBuild[];
  initialMode?: CustomerAuthMode;
  onAuthSuccess: (customer: PublicCustomer) => void;
  onLogout: () => void;
  onResumeSavedBuild: (saved: SavedBuild) => void;
  onTrackOrder: (orderNumber: string) => void;
  onBrowseBuilds?: () => void;
  onOpenCommunity?: () => void;
  onNavigate?: (path: string) => void;
  onSavedBuildsChanged?: (builds: SavedBuild[]) => void;
}

interface AccountOverviewPayload {
  customer: PublicCustomer;
  orders: Order[];
  savedBuilds: SavedBuild[];
  promotions: CustomerPromotion[];
  referrals: ReferralLedgerEntry[];
  referralRules: ReferralRuleConfig;
  insights: {
    totalOrders: number;
    totalSavedBuilds: number;
    totalBundleSavings: number;
    totalReferralEarningsUsd: number;
  };
}

export const CustomerPortalView: React.FC<CustomerPortalViewProps> = ({
  customer,
  currency,
  allBuilds = [],
  initialMode = 'login',
  onAuthSuccess,
  onLogout,
  onResumeSavedBuild,
  onTrackOrder,
  onBrowseBuilds,
  onOpenCommunity,
  onNavigate,
  onSavedBuildsChanged,
}) => {
  const [mode, setMode] = React.useState<CustomerAuthMode>(initialMode);
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [fullName, setFullName] = React.useState('');
  const [referralCode, setReferralCode] = React.useState('');

  // Password recovery state
  const [resetRequested, setResetRequested] = React.useState(false);
  const [resetTokenInput, setResetTokenInput] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [authNotice, setAuthNotice] = React.useState('');

  const [authError, setAuthError] = React.useState('');
  const [loading, setLoading] = React.useState(false);

  const [overview, setOverview] = React.useState<AccountOverviewPayload | null>(null);
  const [activeTab, setActiveTab] = React.useState<'orders' | 'builds' | 'promos' | 'referrals'>('orders');
  const [copiedRef, setCopiedRef] = React.useState(false);
  const [copyRefFailed, setCopyRefFailed] = React.useState(false);
  const [copiedBuildId, setCopiedBuildId] = React.useState<string | null>(null);
  const [copyBuildFallback, setCopyBuildFallback] = React.useState<{ id: string; url: string } | null>(null);
  const [copiedPromoCode, setCopiedPromoCode] = React.useState<string | null>(null);
  const [copyPromoFailed, setCopyPromoFailed] = React.useState<string | null>(null);
  const [privacyNotice, setPrivacyNotice] = React.useState('');
  const [privacyError, setPrivacyError] = React.useState('');
  const [privacyBusy, setPrivacyBusy] = React.useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
  const [deletePassword, setDeletePassword] = React.useState('');

  React.useEffect(() => {
    setMode(initialMode);
    setAuthError('');
    setAuthNotice('');
  }, [initialMode]);

  const loadAccountOverview = React.useCallback(async () => {
    const res = await apiRequest<AccountOverviewPayload>('/api/account/me');
    setOverview(res);
    onSavedBuildsChanged?.(res.savedBuilds);
  }, [onSavedBuildsChanged]);

  React.useEffect(() => {
    if (!customer) {
      setOverview(null);
      return;
    }
    loadAccountOverview().catch(() => {
      // ignore
    });
  }, [customer, loadAccountOverview]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setAuthError('');
    setAuthNotice('');
    try {
      if (mode === 'login') {
        const res = await apiRequest<{ token: string; customer: PublicCustomer }>('/api/auth/login', {
          method: 'POST',
          body: { email, password },
        });
        onAuthSuccess(res.customer);
      } else if (mode === 'register') {
        const res = await apiRequest<{ token: string; customer: PublicCustomer }>('/api/auth/register', {
          method: 'POST',
          body: { email, password, fullName, referralCode: referralCode.trim() || undefined },
        });
        onAuthSuccess(res.customer);
      } else if (mode === 'reset') {
        if (!resetRequested) {
          const res = await apiRequest<{ ok: true; message: string }>(
            '/api/auth/forgot',
            {
              method: 'POST',
              body: { email },
            }
          );
          setResetRequested(true);
          setResetTokenInput('');
          setAuthNotice(res.message);
        } else {
          const res = await apiRequest<{ token: string; customer: PublicCustomer }>(
            '/api/auth/reset',
            {
              method: 'POST',
              body: {
                email,
                resetToken: resetTokenInput.trim(),
                newPassword,
              },
            }
          );
          setResetRequested(false);
          setResetTokenInput('');
          setNewPassword('');
          onAuthSuccess(res.customer);
        }
      }
    } catch (err) {
      setAuthError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleBuildPublic = async (sb: SavedBuild) => {
    try {
      await apiRequest<{ savedBuild: SavedBuild }>(`/api/account/builds/${encodeURIComponent(sb.id)}`, {
        method: 'PATCH',
        body: { isPublic: !sb.isPublic },
      });
      await loadAccountOverview();
    } catch {
      // ignore
    }
  };

  const handleDeleteSavedBuild = async (buildId: string) => {
    try {
      await apiRequest<{ deleted: boolean }>(`/api/account/builds/${encodeURIComponent(buildId)}`, {
        method: 'DELETE',
      });
      await loadAccountOverview();
    } catch {
      // ignore
    }
  };

  const handleFillDemoAccount = () => {
    setMode('login');
    setAuthError('');
    setAuthNotice('');
    setEmail('alex.creator@example.com');
    setPassword('SpaceDemo#2026');
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore network errors; the cookie is cleared server-side when possible
    }
    onLogout();
  };

  const handleLogoutAllDevices = async () => {
    setPrivacyBusy(true);
    setPrivacyError('');
    setPrivacyNotice('');
    try {
      await apiRequest('/api/auth/logout-all', { method: 'POST' });
      onLogout();
    } catch (err) {
      setPrivacyError((err as Error).message);
    } finally {
      setPrivacyBusy(false);
    }
  };

  const handleExportMyData = async () => {
    setPrivacyBusy(true);
    setPrivacyError('');
    setPrivacyNotice('');
    try {
      const payload = await apiRequest<Record<string, unknown>>('/api/account/export');
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `space-builds-account-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setPrivacyNotice('Your account data export (JSON) has been downloaded.');
    } catch (err) {
      setPrivacyError((err as Error).message);
    } finally {
      setPrivacyBusy(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deletePassword) {
      setPrivacyError('Enter your current password to confirm account deletion.');
      return;
    }
    setPrivacyBusy(true);
    setPrivacyError('');
    setPrivacyNotice('');
    try {
      await apiRequest('/api/account/me', {
        method: 'DELETE',
        body: { password: deletePassword },
      });
      setDeleteDialogOpen(false);
      setDeletePassword('');
      onLogout();
    } catch (err) {
      setPrivacyError((err as Error).message);
    } finally {
      setPrivacyBusy(false);
    }
  };

  if (!customer) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12 sm:px-6">
        <Breadcrumbs
          className="mb-4"
          items={[
            { label: 'Home', href: '/', onClick: () => onNavigate?.('/') },
            mode !== 'login'
              ? {
                  label: 'Member Portal',
                  href: '/auth/login',
                  onClick: () => {
                    setMode('login');
                    setAuthError('');
                    setAuthNotice('');
                  },
                }
              : { label: 'Member Portal' },
            {
              label:
                mode === 'login'
                  ? 'Sign In'
                  : mode === 'register'
                    ? 'Register'
                    : 'Reset Password',
            },
          ]}
        />
        <div
          className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8"
          style={{ borderRadius: 'var(--radius-card)' }}
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--brand-primary-ink)]">
            <UserCheck className="h-4 w-4" />
            <span>Space Builds Member Portal</span>
          </div>
          <h1 className="font-display mt-2 text-2xl font-bold text-[var(--text-primary)]">
            {mode === 'login'
              ? 'Sign In to Your Account'
              : mode === 'register'
                ? 'Create Your Space Builds Account'
                : 'Reset Account Password'}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {mode === 'reset'
              ? 'Request a timed verification token to recover account access securely.'
              : 'Track builds, restore saved rigs, unlock member promos, and earn referral commissions.'}
          </p>

          <div className="mt-5 grid grid-cols-3 gap-2">
            {(
              [
                { id: 'login', label: 'Sign In' },
                { id: 'register', label: 'Register' },
                { id: 'reset', label: 'Reset' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setMode(tab.id);
                  setAuthError('');
                  setAuthNotice('');
                }}
                className={`h-9 border text-xs font-semibold ${
                  mode === tab.id
                    ? 'border-transparent'
                    : 'border-[var(--border-hairline)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]'
                }`}
                style={
                  mode === tab.id
                    ? {
                        backgroundColor: 'var(--brand-primary)',
                        color: 'var(--on-primary)',
                        borderRadius: 'var(--radius-button)',
                      }
                    : { borderRadius: 'var(--radius-button)' }
                }
              >
                {tab.label}
              </button>
            ))}
          </div>

          <form
            onSubmit={handleAuthSubmit}
            toolname={
              mode === 'login'
                ? 'sign_in_member_account'
                : mode === 'register'
                  ? 'register_member_account'
                  : 'reset_member_password'
            }
            tooldescription={
              mode === 'login'
                ? 'Sign in to the Space Builds member portal to access saved custom builds, order tracking, and referral commissions.'
                : mode === 'register'
                  ? 'Create a Space Builds member account to save custom builds and unlock member discounts.'
                  : 'Request or confirm a single-use password recovery code for a Space Builds member account.'
            }
            className="mt-5 space-y-3"
          >
            {mode === 'register' && (
              <div>
                <label htmlFor="cust-name" className="block text-xs font-semibold text-[var(--text-primary)]">
                  Full Name
                </label>
                <input
                  id="cust-name"
                  name="fullName"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  toolparamdescription="Customer full name for account creation."
                  className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
            )}

            <div>
              <label htmlFor="cust-email" className="block text-xs font-semibold text-[var(--text-primary)]">
                Email Address
              </label>
              <input
                id="cust-email"
                name="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                toolparamdescription="Member email address associated with the Space Builds account."
                className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
            </div>

            {mode !== 'reset' && (
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="cust-password" className="block text-xs font-semibold text-[var(--text-primary)]">
                    Password
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('reset');
                        setAuthError('');
                        setAuthNotice('');
                      }}
                      className="text-[11px] font-semibold text-[var(--brand-primary-ink)] hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <input
                  id="cust-password"
                  name="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  toolparamdescription="Account password (at least 6 characters)."
                  className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
            )}

            {mode === 'reset' && resetRequested && (
              <>
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="reset-code" className="block text-xs font-semibold text-[var(--text-primary)]">
                      Single-Use Recovery Code
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setResetRequested(false);
                        setResetTokenInput('');
                        setAuthNotice('');
                      }}
                      className="text-[11px] font-semibold text-[var(--brand-primary-ink)] hover:underline"
                    >
                      Request a new code
                    </button>
                  </div>
                  <input
                    id="reset-code"
                    name="resetToken"
                    type="text"
                    required
                    value={resetTokenInput}
                    onChange={(e) => setResetTokenInput(e.target.value)}
                    placeholder="Paste the code sent to your email"
                    toolparamdescription="Single-use password recovery token sent to the member email."
                    className="font-mono-num mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                  <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                    Enter the 15-minute single-use recovery code sent to your configured email provider (or server console in local development).
                  </p>
                </div>

                <div>
                  <label htmlFor="reset-new-password" className="block text-xs font-semibold text-[var(--text-primary)]">
                    New Password (6+ characters)
                  </label>
                  <input
                    id="reset-new-password"
                    name="newPassword"
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    toolparamdescription="New account password with at least 6 characters."
                    className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                </div>
              </>
            )}

            {mode === 'register' && (
              <div>
                <label htmlFor="cust-ref" className="block text-xs font-semibold text-[var(--text-primary)]">
                  Invited By Referral Code (Optional)
                </label>
                <input
                  id="cust-ref"
                  name="referralCode"
                  type="text"
                  value={referralCode}
                  onChange={(e) => setReferralCode(e.target.value)}
                  placeholder="ALEX-SPACE"
                  toolparamdescription="Optional member referral code."
                  className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
            )}

            {authNotice && (
              <p className="border border-emerald-500/40 bg-emerald-500/10 p-2.5 text-xs font-medium text-[var(--status-success-ink)]" style={{ borderRadius: 'var(--radius-button)' }}>
                {authNotice}
              </p>
            )}
            {authError && <p className="text-xs font-semibold text-[var(--status-danger-ink)]">{authError}</p>}

            <button
              type="submit"
              disabled={loading}
              className="mt-2 inline-flex h-11 w-full items-center justify-center gap-2 text-sm font-semibold"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--on-primary)',
                borderRadius: 'var(--radius-button)',
              }}
            >
              {mode === 'reset' && <KeyRound className="h-4 w-4" />}
              {loading
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Sign In'
                  : mode === 'register'
                    ? 'Create Account'
                    : resetRequested
                      ? 'Confirm New Password'
                      : 'Send Recovery Code'}
            </button>
          </form>

          <div className="mt-5 border-t border-[var(--border-hairline)] pt-4 text-xs text-[var(--text-secondary)]">
            <p className="font-semibold text-[var(--text-primary)]">Sample Customer Account</p>
            <p className="mt-1">
              Email: <span className="font-mono-num">alex.creator@example.com</span> · Password:{' '}
              <span className="font-mono-num">SpaceDemo#2026</span>
            </p>
            <button
              type="button"
              onClick={handleFillDemoAccount}
              className="mt-2 inline-flex h-8 items-center border border-[var(--border-hairline)] px-3 font-semibold text-[var(--brand-primary-ink)] hover:border-[var(--brand-primary)]"
              style={{ borderRadius: 'var(--radius-button)' }}
            >
              Fill Sample Customer Credentials
            </button>
          </div>
        </div>
      </div>
    );
  }

  const shareLink = `${window.location.origin}/?ref=${encodeURIComponent(customer.referralCode)}`;

  const handleCopyRefLink = async () => {
    const ok = await copyToClipboard(shareLink);
    if (ok) {
      setCopyRefFailed(false);
      setCopiedRef(true);
      window.setTimeout(() => setCopiedRef(false), 2000);
    } else {
      setCopiedRef(false);
      setCopyRefFailed(true);
    }
  };

  const portalTabs = [
    { id: 'orders' as const, label: 'Orders & Tracking', icon: Package },
    { id: 'builds' as const, label: 'Saved Builds', icon: Bookmark },
    { id: 'promos' as const, label: 'Member Promos', icon: Gift },
    { id: 'referrals' as const, label: 'Refer & Earn (Open-Book)', icon: Share2 },
  ];
  const activeTabLabel = portalTabs.find((t) => t.id === activeTab)?.label || 'Overview';

  return (
    <div className="w-full">
      <div className="mx-auto max-w-6xl px-4 pb-6 pt-8 sm:px-6 lg:px-8">
        <Breadcrumbs
        className="mb-4"
        items={[
          { label: 'Home', href: '/', onClick: () => onNavigate?.('/') },
          {
            label: 'Member Portal',
            href: '/account',
            onClick: () => setActiveTab('orders'),
          },
          { label: activeTabLabel },
        ]}
      />

      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-5">
        <div>
          <p className="text-xs font-semibold text-[var(--brand-primary-ink)]">
            Member Account · Referral Code: <span className="font-mono-num">{customer.referralCode}</span>
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold text-[var(--text-primary)]">
            Welcome back, {customer.fullName}
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">{customer.email}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={privacyBusy}
            onClick={handleExportMyData}
            className="inline-flex h-10 items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)] disabled:opacity-60"
            style={{ borderRadius: 'var(--radius-button)' }}
          >
            <Download className="h-3.5 w-3.5" />
            Export Data
          </button>
          <button
            type="button"
            disabled={privacyBusy}
            onClick={handleLogoutAllDevices}
            className="inline-flex h-10 items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)] disabled:opacity-60"
            style={{ borderRadius: 'var(--radius-button)' }}
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out All Devices
          </button>
          <button
            type="button"
            disabled={privacyBusy}
            onClick={handleLogout}
            className="inline-flex h-10 items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-red-500 disabled:opacity-60"
            style={{ borderRadius: 'var(--radius-button)' }}
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
          <button
            type="button"
            disabled={privacyBusy}
            onClick={() => {
              setDeleteDialogOpen((prev) => !prev);
              setPrivacyError('');
              setPrivacyNotice('');
            }}
            className="inline-flex h-10 items-center gap-1.5 border border-red-500/40 bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--status-danger-ink)] hover:border-red-500 disabled:opacity-60"
            style={{ borderRadius: 'var(--radius-button)' }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete Account
          </button>
        </div>
      </div>

      {privacyNotice && (
        <p className="mt-3 text-xs font-medium text-[var(--status-success-ink)]">{privacyNotice}</p>
      )}
      {privacyError && (
        <p className="mt-3 text-xs font-medium text-[var(--status-danger-ink)]" role="alert">
          {privacyError}
        </p>
      )}
      {deleteDialogOpen && (
        <form
          onSubmit={handleDeleteAccount}
          className="mt-4 border border-red-500/40 bg-red-500/5 p-4"
          style={{ borderRadius: 'var(--radius-card)' }}
        >
          <p className="text-xs font-semibold text-[var(--status-danger-ink)]">
            Confirm Account Deletion
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            This permanently anonymizes your profile and removes your saved builds while retaining legally required financial order totals. Enter your password to confirm.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input
              type="password"
              required
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              placeholder="Current password"
              aria-label="Current password to confirm account deletion"
              className="h-10 flex-1 min-w-[200px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs"
              style={{ borderRadius: 'var(--radius-button)' }}
            />
            <button
              type="submit"
              disabled={privacyBusy}
              className="inline-flex h-10 items-center px-4 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60"
              style={{ borderRadius: 'var(--radius-button)' }}
            >
              {privacyBusy ? 'Deleting...' : 'Permanently Delete'}
            </button>
            <button
              type="button"
              onClick={() => {
                setDeleteDialogOpen(false);
                setDeletePassword('');
              }}
              className="inline-flex h-10 items-center border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold"
              style={{ borderRadius: 'var(--radius-button)' }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Activity & Savings Insights */}
      {overview && (
        <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4" style={{ borderRadius: 'var(--radius-card)' }}>
            <p className="text-xs text-[var(--text-secondary)]">Orders Placed</p>
            <p className="font-mono-num mt-1 text-2xl font-bold text-[var(--text-primary)]">
              {overview.insights.totalOrders}
            </p>
          </div>
          <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4" style={{ borderRadius: 'var(--radius-card)' }}>
            <p className="text-xs text-[var(--text-secondary)]">Saved Custom Builds</p>
            <p className="font-mono-num mt-1 text-2xl font-bold text-[var(--text-primary)]">
              {overview.insights.totalSavedBuilds}
            </p>
          </div>
          <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4" style={{ borderRadius: 'var(--radius-card)' }}>
            <p className="text-xs text-[var(--text-secondary)]">Bundle &amp; Sale Savings</p>
            <p className="font-mono-num mt-1 text-2xl font-bold text-[var(--status-success-ink)]">
              {formatMoney(overview.insights.totalBundleSavings, currency)}
            </p>
          </div>
          <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4" style={{ borderRadius: 'var(--radius-card)' }}>
            <p className="text-xs text-[var(--text-secondary)]">Referral Earnings (USD)</p>
            <p className="font-mono-num mt-1 text-2xl font-bold text-[var(--brand-primary-ink)]">
              ${overview.insights.totalReferralEarningsUsd.toFixed(2)}
            </p>
          </div>
        </div>
      )}

      </div>

      {/* Predictable Sticky Portal Tab Rail */}
      <StickySubnav
        ariaLabel="Member portal sections"
        sectionLabel="Account"
        maxWidthClass="max-w-6xl"
        items={portalTabs.map((tab) => ({
          id: tab.id,
          label: tab.label,
          icon: tab.icon,
          onSelect: () => setActiveTab(tab.id),
        }))}
        activeId={activeTab}
        scrollToContentOnSelect
      />

      {/* Tab Content */}
      {overview && (
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
          {activeTab === 'orders' && (
            <div className="space-y-3">
              {overview.orders.length === 0 ? (
                <div
                  className="border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-center"
                  style={{ borderRadius: 'var(--radius-card)' }}
                >
                  <p className="text-sm font-medium text-[var(--text-primary)]">No orders placed yet.</p>
                  {onBrowseBuilds && (
                    <button
                      type="button"
                      onClick={onBrowseBuilds}
                      className="mt-3 inline-flex h-9 items-center gap-1.5 px-4 text-xs font-semibold"
                      style={{
                        backgroundColor: 'var(--brand-primary)',
                        color: 'var(--on-primary)',
                        borderRadius: 'var(--radius-button)',
                      }}
                    >
                      Explore 6 Curated Builds
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ) : (
                overview.orders.map((order) => {
                  const totalSavings =
                    (order.buildTierDiscountDisplay || 0) + (order.storefrontSaleSavingsDisplay || 0);
                  const previewItems = order.itemsSummary.slice(0, 3);
                  const extraCount = Math.max(0, order.itemsSummary.length - previewItems.length);
                  return (
                    <div
                      key={order.orderNumber}
                      className="flex flex-col justify-between gap-4 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:flex-row sm:items-center"
                      style={{ borderRadius: 'var(--radius-card)' }}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-mono-num text-sm font-bold text-[var(--text-primary)]">
                            {order.orderNumber}
                          </p>
                          <span
                            className="border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-primary)]"
                            style={{ borderRadius: 'var(--radius-button)' }}
                          >
                            {order.status}
                          </span>
                          {totalSavings > 0 && (
                            <span className="text-[11px] font-semibold text-[var(--status-success-ink)]">
                              Saved {order.currencyCode} {totalSavings.toLocaleString()}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-[var(--text-secondary)]">
                          {order.itemsSummary.length} line items · Placed{' '}
                          {new Date(order.createdAt).toLocaleDateString()}
                        </p>
                        {previewItems.length > 0 && (
                          <p className="mt-1.5 truncate text-xs text-[var(--text-primary)]">
                            {previewItems.map((item) => `${item.qty}× ${item.name}`).join(' · ')}
                            {extraCount > 0 ? ` · +${extraCount} more` : ''}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center justify-between gap-4 sm:justify-end">
                        <span className="font-mono-num text-base font-bold text-[var(--text-primary)]">
                          {order.currencyCode} {order.grandTotalDisplay.toLocaleString()}
                        </span>
                        <button
                          type="button"
                          onClick={() => onTrackOrder(order.orderNumber)}
                          className="inline-flex h-9 items-center gap-1 border border-[var(--border-hairline)] px-3 text-xs font-semibold hover:border-[var(--brand-primary)]"
                          style={{ borderRadius: 'var(--radius-button)' }}
                        >
                          Track Milestones
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {activeTab === 'builds' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {overview.savedBuilds.length === 0 ? (
                <div
                  className="col-span-full border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-center"
                  style={{ borderRadius: 'var(--radius-card)' }}
                >
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    No saved builds yet. Open any configurator and click Save Build to keep custom hardware stacks here.
                  </p>
                  {onBrowseBuilds && (
                    <button
                      type="button"
                      onClick={onBrowseBuilds}
                      className="mt-3 inline-flex h-9 items-center gap-1.5 px-4 text-xs font-semibold"
                      style={{
                        backgroundColor: 'var(--brand-primary)',
                        color: 'var(--on-primary)',
                        borderRadius: 'var(--radius-button)',
                      }}
                    >
                      Explore 6 Curated Builds
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ) : (
                overview.savedBuilds.map((sb) => {
                  const matchedBuild = allBuilds.find((b) => b.slug === sb.buildSlug);
                  const persona = getPersonaProfile(sb.buildSlug, matchedBuild?.name);
                  const surface = getPersonaSurfaceStyle(sb.buildSlug, matchedBuild?.name);
                  const includedItems = sb.items.filter((i) => i.included);
                  const shareBuildUrl = `${window.location.origin}/builds/${encodeURIComponent(
                    sb.buildSlug
                  )}?saved=${encodeURIComponent(sb.shareToken)}`;
                  const slotPreview = includedItems
                    .slice(0, 3)
                    .map((item) => {
                      const slotMeta = matchedBuild?.slots.find((s) => s.id === item.slotId);
                      return `${slotMeta ? slotMeta.roleLabel : item.sku}${item.qty > 1 ? ` ×${item.qty}` : ''}`;
                    });

                  return (
                    <div
                      key={sb.id}
                      className="sb-command-panel flex flex-col justify-between border border-[var(--border-hairline)] border-t-2 bg-[var(--bg-surface)] p-4"
                      style={{
                        borderRadius: 'var(--radius-card)',
                        borderTopColor: surface.accentColor,
                      }}
                    >
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className="inline-flex items-center gap-1.5 border px-2 py-0.5 text-[11px] font-semibold"
                            style={{
                              backgroundColor: surface.tintBg,
                              borderColor: surface.borderTint,
                              color: surface.inkColor,
                              borderRadius: 'var(--radius-button)',
                            }}
                          >
                            {renderAccountPersonaIcon(persona.iconKey, 'h-3 w-3 shrink-0')}
                            <span>{matchedBuild?.name || sb.buildSlug}</span>
                          </span>
                          <span className="text-[11px] text-[var(--text-secondary)]">
                            Saved {new Date(sb.updatedAt).toLocaleDateString()}
                          </span>
                        </div>

                        <h2 className="font-display mt-2 text-base font-bold text-[var(--text-primary)]">
                          {sb.customName}
                        </h2>
                        <p className="mt-1 text-xs text-[var(--text-secondary)]">
                          {includedItems.length} configured slots · {sb.extraSkus.length} extra items
                        </p>
                        {slotPreview.length > 0 && (
                          <p className="mt-1.5 truncate text-[11px] text-[var(--text-secondary)]">
                            Includes: {slotPreview.join(' · ')}
                            {includedItems.length > 3 ? ` · +${includedItems.length - 3} slots` : ''}
                          </p>
                        )}
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onResumeSavedBuild(sb)}
                          className="inline-flex h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap px-3 text-xs font-semibold sm:w-auto sm:flex-1"
                          style={{
                            backgroundColor: 'var(--brand-primary)',
                            color: 'var(--on-primary)',
                            borderRadius: 'var(--radius-button)',
                          }}
                        >
                          Resume in Configurator
                          <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleBuildPublic(sb)}
                          aria-pressed={Boolean(sb.isPublic)}
                          className={`inline-flex h-9 items-center justify-center gap-1 whitespace-nowrap border px-3 text-xs font-semibold transition-colors ${
                            sb.isPublic
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-[var(--status-success-ink)]'
                              : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--text-primary)]'
                          }`}
                          style={{ borderRadius: 'var(--radius-button)' }}
                        >
                          <span>{sb.isPublic ? 'Public in Community' : 'Make Public'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await copyToClipboard(shareBuildUrl);
                            if (ok) {
                              setCopyBuildFallback(null);
                              setCopiedBuildId(sb.id);
                              window.setTimeout(() => setCopiedBuildId(null), 2000);
                            } else {
                              setCopiedBuildId(null);
                              setCopyBuildFallback({ id: sb.id, url: shareBuildUrl });
                            }
                          }}
                          className="inline-flex h-10 flex-1 items-center justify-center gap-1 whitespace-nowrap border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)] sm:flex-none"
                          style={{ borderRadius: 'var(--radius-button)' }}
                          aria-label={`Copy share link for ${sb.customName}`}
                        >
                          {copiedBuildId === sb.id ? (
                            <Check className="h-3.5 w-3.5 text-[var(--status-success-ink)]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>{copiedBuildId === sb.id ? 'Copied' : 'Share Link'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSavedBuild(sb.id)}
                          aria-label={`Delete saved build ${sb.customName}`}
                          className="inline-flex h-10 w-10 shrink-0 items-center justify-center border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:border-red-500 hover:text-[var(--status-danger-ink)]"
                          style={{ borderRadius: 'var(--radius-button)' }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      {copyBuildFallback?.id === sb.id && (
                        <input
                          type="text"
                          readOnly
                          value={copyBuildFallback.url}
                          aria-label={`Manual share URL for ${sb.customName}`}
                          onFocus={(e) => e.currentTarget.select()}
                          className="font-mono-num mt-2 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5 text-[11px] text-[var(--text-primary)]"
                          style={{ borderRadius: 'var(--radius-button)' }}
                        />
                      )}
                      {sb.isPublic && onOpenCommunity && (
                        <button
                          type="button"
                          onClick={onOpenCommunity}
                          className="mt-2 self-start text-[11px] font-semibold text-[var(--brand-primary-ink)] hover:underline"
                        >
                          View in Community Gallery →
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {activeTab === 'promos' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {overview.promotions.map((promo) => (
                <div
                  key={promo.code}
                  className="flex flex-col justify-between border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
                  style={{ borderRadius: 'var(--radius-card)' }}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-mono-num text-sm font-bold text-[var(--brand-primary-ink)]">
                        CODE: {promo.code}
                      </p>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await copyToClipboard(promo.code);
                          if (ok) {
                            setCopyPromoFailed(null);
                            setCopiedPromoCode(promo.code);
                            window.setTimeout(() => setCopiedPromoCode(null), 2000);
                          } else {
                            setCopiedPromoCode(null);
                            setCopyPromoFailed(promo.code);
                          }
                        }}
                        className="inline-flex h-9 items-center gap-1 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
                        style={{ borderRadius: 'var(--radius-button)' }}
                      >
                        {copiedPromoCode === promo.code ? (
                          <Check className="h-3 w-3 text-[var(--status-success-ink)]" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>{copiedPromoCode === promo.code ? 'Copied' : 'Copy Code'}</span>
                      </button>
                    </div>
                    {copyPromoFailed === promo.code && (
                      <p className="mt-1.5 text-[11px] text-[var(--text-secondary)]">
                        Copy manually: <span className="font-mono-num select-all font-bold text-[var(--text-primary)]">{promo.code}</span>
                      </p>
                    )}
                    <h2 className="font-display mt-1.5 text-base font-bold text-[var(--text-primary)]">
                      {promo.title} ({promo.discountPercent}% Off)
                    </h2>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">
                      Min spend: ${promo.minSpendUsd} USD · Valid through {promo.expiresAt}
                    </p>
                  </div>
                  <p className="mt-3 border-t border-[var(--border-hairline)] pt-2.5 text-[11px] text-[var(--text-secondary)]">
                    Enter this code inside your Shopping Bag drawer at checkout.
                  </p>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'referrals' && (
            <div className="space-y-6">
              {/* Open-Book Referral Terms */}
              <div
                className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
                style={{ borderRadius: 'var(--radius-card)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-primary-ink)]">
                      <TrendingUp className="h-4 w-4" />
                      Open-Book Referral Commission Rules
                    </p>
                    <h2 className="font-display mt-1 text-lg font-bold text-[var(--text-primary)]">
                      {overview.referralRules.isEnabled
                        ? overview.referralRules.commissionModel === 'flat'
                          ? `Earn $${overview.referralRules.flatBonusUsd} USD Flat Per Eligible Referral`
                          : `Earn ${overview.referralRules.baseRatePercent}% Commission (${overview.referralRules.commissionModel.replace(/_/g, ' ')})`
                        : 'Referral Program Currently Paused by Store Admin'}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyRefLink}
                    className="inline-flex h-11 items-center gap-1.5 px-4 text-xs font-semibold"
                    style={{
                      backgroundColor: 'var(--brand-primary)',
                      color: 'var(--on-primary)',
                      borderRadius: 'var(--radius-button)',
                    }}
                  >
                    {copiedRef ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedRef ? 'Copied Referral Link' : 'Copy Referral Link'}
                  </button>
                </div>
                {copyRefFailed && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                      Copy referral link manually:
                    </span>
                    <input
                      type="text"
                      readOnly
                      value={shareLink}
                      aria-label="Referral link manual copy fallback"
                      onFocus={(e) => e.currentTarget.select()}
                      className="font-mono-num h-9 flex-1 min-w-[200px] border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5 text-[11px] text-[var(--text-primary)]"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    />
                  </div>
                )}

                <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[var(--border-hairline)] pt-4 text-xs sm:grid-cols-3">
                  <div>
                    <span className="text-[var(--text-secondary)]">Eligible Orders:</span>{' '}
                    <span className="font-semibold text-[var(--text-primary)]">
                      {overview.referralRules.eligibleScope.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--text-secondary)]">Return Hold Window:</span>{' '}
                    <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                      {overview.referralRules.returnHoldDays} days
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--text-secondary)]">Payout Threshold:</span>{' '}
                    <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                      ${overview.referralRules.minPayoutUsd} USD
                    </span>
                  </div>
                </div>
                <p className="mt-3 text-xs text-[var(--text-secondary)]">
                  {overview.referralRules.tieredBonusNotes}
                </p>
              </div>

              {/* Ledger */}
              <div
                className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
                style={{ borderRadius: 'var(--radius-card)' }}
              >
                <h3 className="font-display text-base font-bold text-[var(--text-primary)]">
                  Referral Attribution Ledger
                </h3>
                {overview.referrals.length === 0 ? (
                  <p className="mt-2 text-xs text-[var(--text-secondary)]">
                    No referred orders attributed yet. Share your link above to start earning.
                  </p>
                ) : (
                  <ul className="mt-3 divide-y divide-[var(--border-hairline)] text-xs">
                    {overview.referrals.map((entry) => (
                      <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                        <div>
                          <span className="font-mono-num font-bold text-[var(--text-primary)]">
                            Order {entry.orderNumber}
                          </span>
                          <span className="ml-2 text-[var(--text-secondary)]">
                            (${entry.orderTotalUsd.toFixed(2)} USD)
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono-num font-bold text-[var(--status-success-ink)]">
                            +${entry.commissionUsd.toFixed(2)} USD
                          </span>
                          <span className="capitalize text-[var(--text-secondary)]">
                            {entry.status.replace('_', ' ')}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
