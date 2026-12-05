import React from 'react';
import {
  ArrowRight,
  Bookmark,
  Check,
  Copy,
  Gift,
  LogOut,
  Package,
  Share2,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import type {
  CurrencyConfig,
  CustomerPromotion,
  Order,
  PublicCustomer,
  ReferralLedgerEntry,
  ReferralRuleConfig,
  SavedBuild,
} from '../types';
import { apiRequest } from '../lib/api';
import { formatMoney } from '../lib/currency';

interface CustomerPortalViewProps {
  customerToken: string | null;
  customer: PublicCustomer | null;
  currency: CurrencyConfig;
  onAuthSuccess: (token: string, customer: PublicCustomer) => void;
  onLogout: () => void;
  onResumeSavedBuild: (saved: SavedBuild) => void;
  onTrackOrder: (orderNumber: string) => void;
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
  customerToken,
  customer,
  currency,
  onAuthSuccess,
  onLogout,
  onResumeSavedBuild,
  onTrackOrder,
}) => {
  const [mode, setMode] = React.useState<'login' | 'register'>('login');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [fullName, setFullName] = React.useState('');
  const [referralCode, setReferralCode] = React.useState('');
  const [authError, setAuthError] = React.useState('');
  const [loading, setLoading] = React.useState(false);

  const [overview, setOverview] = React.useState<AccountOverviewPayload | null>(null);
  const [activeTab, setActiveTab] = React.useState<'orders' | 'builds' | 'promos' | 'referrals'>('orders');
  const [copiedRef, setCopiedRef] = React.useState(false);

  React.useEffect(() => {
    if (!customerToken) {
      setOverview(null);
      return;
    }
    let active = true;
    apiRequest<AccountOverviewPayload>('/api/account/me', { token: customerToken })
      .then((res) => {
        if (active) setOverview(res);
      })
      .catch(() => {
        // ignore
      });
    return () => {
      active = false;
    };
  }, [customerToken]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setAuthError('');
    try {
      if (mode === 'login') {
        const res = await apiRequest<{ token: string; customer: PublicCustomer }>('/api/auth/login', {
          method: 'POST',
          body: { email, password },
        });
        onAuthSuccess(res.token, res.customer);
      } else {
        const res = await apiRequest<{ token: string; customer: PublicCustomer }>('/api/auth/register', {
          method: 'POST',
          body: { email, password, fullName, referralCode: referralCode.trim() || undefined },
        });
        onAuthSuccess(res.token, res.customer);
      }
    } catch (err) {
      setAuthError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleFillDemoAccount = () => {
    setMode('login');
    setEmail('alex.creator@example.com');
    setPassword('SpaceDemo#2026');
  };

  if (!customerToken || !customer) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12 sm:px-6">
        <div
          className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8"
          style={{ borderRadius: 'var(--radius-card)' }}
        >
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--brand-primary)]">
            <UserCheck className="h-4 w-4" />
            <span>Space Builds Member Portal</span>
          </div>
          <h1 className="font-display mt-2 text-2xl font-bold text-[var(--text-primary)]">
            {mode === 'login' ? 'Sign In to Your Account' : 'Create Your Space Builds Account'}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Track builds, restore saved rigs, unlock member promos, and earn referral commissions.
          </p>

          <div className="mt-5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`h-9 border text-xs font-semibold ${
                mode === 'login'
                  ? 'border-transparent'
                  : 'border-[var(--border-hairline)] text-[var(--text-primary)]'
              }`}
              style={
                mode === 'login'
                  ? {
                      backgroundColor: 'var(--brand-primary)',
                      color: 'var(--on-primary)',
                      borderRadius: 'var(--radius-button)',
                    }
                  : { borderRadius: 'var(--radius-button)' }
              }
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={`h-9 border text-xs font-semibold ${
                mode === 'register'
                  ? 'border-transparent'
                  : 'border-[var(--border-hairline)] text-[var(--text-primary)]'
              }`}
              style={
                mode === 'register'
                  ? {
                      backgroundColor: 'var(--brand-primary)',
                      color: 'var(--on-primary)',
                      borderRadius: 'var(--radius-button)',
                    }
                  : { borderRadius: 'var(--radius-button)' }
              }
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleAuthSubmit} className="mt-5 space-y-3">
            {mode === 'register' && (
              <div>
                <label htmlFor="cust-name" className="block text-xs font-semibold text-[var(--text-primary)]">
                  Full Name
                </label>
                <input
                  id="cust-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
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
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
            </div>

            <div>
              <label htmlFor="cust-password" className="block text-xs font-semibold text-[var(--text-primary)]">
                Password
              </label>
              <input
                id="cust-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
            </div>

            {mode === 'register' && (
              <div>
                <label htmlFor="cust-ref" className="block text-xs font-semibold text-[var(--text-primary)]">
                  Invited By Referral Code (Optional)
                </label>
                <input
                  id="cust-ref"
                  type="text"
                  value={referralCode}
                  onChange={(e) => setReferralCode(e.target.value)}
                  placeholder="ALEX-SPACE"
                  className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
            )}

            {authError && <p className="text-xs font-semibold text-red-600">{authError}</p>}

            <button
              type="submit"
              disabled={loading}
              className="mt-2 inline-flex h-11 w-full items-center justify-center text-sm font-semibold"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--on-primary)',
                borderRadius: 'var(--radius-button)',
              }}
            >
              {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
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
              className="mt-2 inline-flex h-8 items-center border border-[var(--border-hairline)] px-3 font-semibold text-[var(--brand-primary)] hover:border-[var(--brand-primary)]"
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

  const handleCopyRefLink = () => {
    navigator.clipboard?.writeText(shareLink).catch(() => {});
    setCopiedRef(true);
    window.setTimeout(() => setCopiedRef(false), 2000);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--brand-primary)]">
            Member Account · Referral Code: <span className="font-mono-num">{customer.referralCode}</span>
          </p>
          <h1 className="font-display mt-1 text-2xl font-bold text-[var(--text-primary)]">
            Welcome back, {customer.fullName}
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">{customer.email}</p>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex h-10 items-center gap-2 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 text-xs font-semibold text-[var(--text-primary)] hover:border-red-500"
          style={{ borderRadius: 'var(--radius-button)' }}
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>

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
            <p className="font-mono-num mt-1 text-2xl font-bold text-emerald-600">
              {formatMoney(overview.insights.totalBundleSavings, currency)}
            </p>
          </div>
          <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4" style={{ borderRadius: 'var(--radius-card)' }}>
            <p className="text-xs text-[var(--text-secondary)]">Referral Earnings (USD)</p>
            <p className="font-mono-num mt-1 text-2xl font-bold text-[var(--brand-primary)]">
              ${overview.insights.totalReferralEarningsUsd.toFixed(2)}
            </p>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="mt-6 flex flex-wrap gap-2">
        {[
          { id: 'orders' as const, label: 'Orders & Tracking', icon: Package },
          { id: 'builds' as const, label: 'Saved Builds', icon: Bookmark },
          { id: 'promos' as const, label: 'Member Promos', icon: Gift },
          { id: 'referrals' as const, label: 'Refer & Earn (Open-Book)', icon: Share2 },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex h-10 items-center gap-2 border px-4 text-xs font-semibold ${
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

      {/* Tab Content */}
      {overview && (
        <div className="mt-6">
          {activeTab === 'orders' && (
            <div className="space-y-3">
              {overview.orders.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">No orders placed yet.</p>
              ) : (
                overview.orders.map((order) => (
                  <div
                    key={order.orderNumber}
                    className="flex flex-wrap items-center justify-between gap-4 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
                    style={{ borderRadius: 'var(--radius-card)' }}
                  >
                    <div>
                      <p className="font-mono-num text-sm font-bold text-[var(--text-primary)]">
                        {order.orderNumber} · {order.status}
                      </p>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        {order.itemsSummary.length} line items · Placed {new Date(order.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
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
                ))
              )}
            </div>
          )}

          {activeTab === 'builds' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {overview.savedBuilds.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">
                  No saved builds yet. Open any build configurator and click Save Build.
                </p>
              ) : (
                overview.savedBuilds.map((sb) => (
                  <div
                    key={sb.id}
                    className="flex flex-col justify-between border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
                    style={{ borderRadius: 'var(--radius-card)' }}
                  >
                    <div>
                      <p className="text-xs font-semibold uppercase text-[var(--brand-primary)]">
                        {sb.buildSlug}
                      </p>
                      <h2 className="font-display mt-1 text-base font-bold text-[var(--text-primary)]">
                        {sb.customName}
                      </h2>
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">
                        {sb.items.filter((i) => i.included).length} configured slots · {sb.extraSkus.length} extra items
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onResumeSavedBuild(sb)}
                      className="mt-4 inline-flex h-9 items-center justify-center gap-1.5 text-xs font-semibold"
                      style={{
                        backgroundColor: 'var(--brand-primary)',
                        color: 'var(--on-primary)',
                        borderRadius: 'var(--radius-button)',
                      }}
                    >
                      Resume in Configurator
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'promos' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {overview.promotions.map((promo) => (
                <div
                  key={promo.code}
                  className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
                  style={{ borderRadius: 'var(--radius-card)' }}
                >
                  <p className="font-mono-num text-sm font-bold text-[var(--brand-primary)]">
                    CODE: {promo.code}
                  </p>
                  <h2 className="font-display mt-1 text-base font-bold text-[var(--text-primary)]">
                    {promo.title} ({promo.discountPercent}% Off)
                  </h2>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Min spend: ${promo.minSpendUsd} USD · Valid through {promo.expiresAt}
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
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--brand-primary)]">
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
                    className="inline-flex h-10 items-center gap-1.5 px-4 text-xs font-semibold"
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
                          <span className="font-mono-num font-bold text-emerald-600">
                            +${entry.commissionUsd.toFixed(2)} USD
                          </span>
                          <span className="uppercase tracking-wide text-[var(--text-secondary)]">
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
