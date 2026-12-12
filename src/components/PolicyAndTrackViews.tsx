import React from 'react';
import { CheckCircle2, FileText, PackageCheck, Search } from 'lucide-react';
import { storeConfig } from '../config/store.config';
import type { CurrencyConfig, LegalDocument, Order } from '../types';
import { apiRequest } from '../lib/api';
import { formatMoney } from '../lib/currency';
import { Breadcrumbs } from './Breadcrumbs';
import { ScrollRevealSubnav } from './ScrollRevealSubnav';

const FALLBACK_POLICY_NAV: Array<{ slug: string; title: string }> = [
  { slug: 'return-policy', title: 'Return & Warranty Policy' },
  { slug: 'privacy-policy', title: 'Privacy Policy' },
  { slug: 'terms', title: 'Terms & Conditions' },
];

interface PolicyViewProps {
  slug: string;
  legalDocs?: Array<Pick<LegalDocument, 'slug' | 'title' | 'isFinalized'>>;
  onNavigate?: (path: string) => void;
  onBackHome: () => void;
}

export const PolicyView: React.FC<PolicyViewProps> = ({
  slug,
  legalDocs = [],
  onNavigate,
  onBackHome,
}) => {
  const [policy, setPolicy] = React.useState<LegalDocument | null>(null);
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    let active = true;
    setError('');
    apiRequest<{ policy: LegalDocument }>(`/api/policies/${encodeURIComponent(slug)}`)
      .then((res) => {
        if (active) setPolicy(res.policy);
      })
      .catch((err) => {
        if (active) setError((err as Error).message);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const policyNavItems = React.useMemo(() => {
    if (legalDocs.length > 0) {
      return legalDocs.map((d) => ({ slug: d.slug, title: d.title }));
    }
    return FALLBACK_POLICY_NAV;
  }, [legalDocs]);

  const defaultPolicySlug = policyNavItems[0]?.slug || 'return-policy';
  const openPolicy = (targetSlug: string) => {
    if (onNavigate) {
      onNavigate(`/policies/${targetSlug}`);
    } else {
      window.location.assign(`/policies/${targetSlug}`);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <Breadcrumbs
        className="mb-4"
        items={[
          { label: 'Home', href: '/', onClick: onBackHome },
          slug !== defaultPolicySlug && onNavigate
            ? {
                label: 'Store Policies',
                href: `/policies/${defaultPolicySlug}`,
                onClick: () => openPolicy(defaultPolicySlug),
              }
            : { label: 'Store Policies' },
          { label: policy?.title || slug },
        ]}
      />

      {policyNavItems.length > 1 && (
        <ScrollRevealSubnav
          ariaLabel="Store Legal Policies Navigation"
          sectionLabel="Policies"
          inlineClassName="mb-5"
          resetKey={slug}
          renderContent={(mode, { scrollToInline }) => (
            <div
              className={`flex gap-2 overflow-x-auto ${mode === 'inline' ? 'flex-wrap' : 'py-0.5'}`}
              role="tablist"
              aria-label={mode === 'inline' ? 'Store legal documents' : 'Quick switch legal document'}
            >
              {policyNavItems.map((item) => {
                const active = item.slug === slug;
                return (
                  <button
                    key={`${mode}-${item.slug}`}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      openPolicy(item.slug);
                      if (mode === 'floating') {
                        window.requestAnimationFrame(() => scrollToInline(16));
                      }
                    }}
                    className={`inline-flex shrink-0 items-center whitespace-nowrap border px-3.5 text-xs font-semibold transition-colors ${
                      mode === 'floating' ? 'min-h-[38px]' : 'h-10'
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
                    {item.title}
                  </button>
                );
              })}
            </div>
          )}
        />
      )}

      {error && (
        <div className="border border-red-500/30 bg-red-500/10 p-4 text-sm text-[var(--status-danger-ink)]" style={{ borderRadius: 'var(--radius-card)' }}>
          {error}
        </div>
      )}

      {policy && (
        <article
          className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-10"
          style={{ borderRadius: 'var(--radius-card)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--brand-primary-ink)]">
              <FileText className="h-4 w-4" />
              Store Legal Document
            </span>
            <span>
              Status: {policy.isFinalized ? 'Published' : 'Store Template Draft (Editable in Admin)'} · Updated{' '}
              {new Date(policy.updatedAt).toLocaleDateString()}
            </span>
          </div>

          <h1 className="font-display mt-3 text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
            {policy.title}
          </h1>

          <div className="mt-6 whitespace-pre-line text-sm leading-relaxed text-[var(--text-secondary)]">
            {policy.content}
          </div>
        </article>
      )}
    </div>
  );
};

interface OrderTrackViewProps {
  currencies: CurrencyConfig[];
  initialOrderNumber?: string;
  paymentCapabilities?: {
    provider: string;
    mode: 'demo_manual' | 'live_gateway';
    displayName: string;
    supportsRetry: boolean;
  };
  paymentRedirectHint?: string;
  customerToken?: string | null;
  onNavigate?: (path: string) => void;
}

function formatPaymentStatusLabel(status?: Order['paymentStatus']): string {
  switch (status) {
    case 'paid':
      return 'Paid (Verified)';
    case 'manual_demo':
      return 'Manual / Demo (No Online Charge)';
    case 'pending_payment':
      return 'Awaiting Payment';
    case 'failed':
      return 'Payment Failed';
    case 'cancelled':
      return 'Cancelled';
    default:
      return 'Verified';
  }
}

export const OrderTrackView: React.FC<OrderTrackViewProps> = ({
  currencies,
  initialOrderNumber = storeConfig.seo.sampleOrderNumber,
  paymentCapabilities,
  paymentRedirectHint = '',
  customerToken = null,
  onNavigate,
}) => {
  const [orderNumber, setOrderNumber] = React.useState(initialOrderNumber);
  const [email, setEmail] = React.useState('');
  const [order, setOrder] = React.useState<Order | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [actionLoading, setActionLoading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [actionNotice, setActionNotice] = React.useState('');
  const orderInputRef = React.useRef<HTMLInputElement | null>(null);

  const handleLookup = async (e?: React.FormEvent, overrideOrderNum?: string) => {
    if (e) e.preventDefault();
    const targetNum = (overrideOrderNum ?? orderNumber).trim();
    if (!targetNum) return;
    setLoading(true);
    setError('');
    setActionNotice('');
    try {
      const q = email.trim() ? `?email=${encodeURIComponent(email.trim())}` : '';
      const res = await apiRequest<{ order: Order }>(
        `/api/orders/track/${encodeURIComponent(targetNum)}${q}`
      );
      setOrder(res.order);
    } catch (err) {
      setOrder(null);
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    setOrderNumber(initialOrderNumber);
    if (initialOrderNumber) {
      void handleLookup(undefined, initialOrderNumber);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialOrderNumber]);

  const handleRetryPayment = async () => {
    if (!order) return;
    setActionLoading(true);
    setError('');
    setActionNotice('');
    try {
      const res = await apiRequest<{
        payment: { checkoutUrl?: string; message: string };
      }>(`/api/orders/${encodeURIComponent(order.orderNumber)}/retry-payment`, {
        method: 'POST',
        token: customerToken,
        body: { email: email.trim() || undefined },
      });
      if (res.payment.checkoutUrl) {
        window.location.assign(res.payment.checkoutUrl);
        return;
      }
      setActionNotice(res.payment.message);
      await handleLookup(undefined, order.orderNumber);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancelOrder = async () => {
    if (!order) return;
    setActionLoading(true);
    setError('');
    setActionNotice('');
    try {
      const res = await apiRequest<{ order: Order }>(
        `/api/orders/${encodeURIComponent(order.orderNumber)}/cancel`,
        {
          method: 'POST',
          token: customerToken,
          body: { email: email.trim() || undefined },
        }
      );
      setOrder(res.order);
      setActionNotice(`Order ${res.order.orderNumber} has been cancelled.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleResetTrackSearch = () => {
    setOrder(null);
    setError('');
    setActionNotice('');
    if (typeof window !== 'undefined' && window.location.search) {
      onNavigate?.('/track');
    }
    window.setTimeout(() => orderInputRef.current?.focus(), 0);
  };

  const orderCurrency =
    currencies.find((c) => c.code === order?.currencyCode) ||
    currencies[0] || { code: 'USD', symbol: '$', label: 'US Dollar', exchangeRateFromUsd: 1, regionHints: [], isActive: true };

  const isPaid = !order?.paymentStatus || order.paymentStatus === 'paid';
  const canCancel =
    Boolean(order) &&
    order?.paymentStatus !== 'paid' &&
    order?.status !== 'Cancelled' &&
    order?.status !== 'Shipped' &&
    order?.status !== 'Delivered';
  const canRetryPayment =
    Boolean(order) &&
    Boolean(paymentCapabilities?.supportsRetry) &&
    paymentCapabilities?.mode === 'live_gateway' &&
    (order?.paymentStatus === 'pending_payment' ||
      order?.paymentStatus === 'failed' ||
      order?.paymentStatus === 'cancelled') &&
    order?.status !== 'Cancelled';

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <Breadcrumbs
        className="mb-4"
        items={[
          { label: 'Home', href: '/', onClick: () => onNavigate?.('/') },
          order
            ? { label: 'Track Order', href: '/track', onClick: handleResetTrackSearch }
            : { label: 'Track Order' },
          ...(order ? [{ label: order.orderNumber }] : []),
        ]}
      />

      {order && (
        <ScrollRevealSubnav
          ariaLabel="Quick Order Tracking Sections"
          sectionLabel={`Order ${order.orderNumber}`}
          inlineClassName="mb-4"
          resetKey={order.orderNumber}
          renderContent={(mode) => {
            if (mode === 'inline') {
              return <div className="h-0.5" aria-hidden="true" />;
            }
            return (
              <div className="flex items-center justify-between gap-2 overflow-x-auto py-0.5">
                <div className="flex shrink-0 items-center gap-1.5">
                  {[
                    { id: 'track-lookup', label: 'Order Lookup' },
                    { id: 'track-summary', label: 'Status Summary' },
                    { id: 'track-timeline', label: `Timeline (${order.trackingEvents.length})` },
                    { id: 'track-items', label: `Items (${order.itemsSummary.length})` },
                  ].map((sec) => (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() =>
                        document
                          .getElementById(sec.id)
                          ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                      }
                      className="inline-flex h-9 shrink-0 items-center border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    >
                      {sec.label}
                    </button>
                  ))}
                </div>
                <span className="font-mono-num hidden shrink-0 text-xs font-semibold text-[var(--brand-primary-ink)] sm:inline">
                  {order.status} · {formatMoney(order.grandTotalDisplay, orderCurrency)}
                </span>
              </div>
            );
          }}
        />
      )}

      <div
        id="track-lookup"
        className="scroll-mt-36 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8"
        style={{ borderRadius: 'var(--radius-card)' }}
      >
        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--brand-primary-ink)]">
          <PackageCheck className="h-4 w-4" />
          <span>Real-Time Order &amp; Build Fulfillment Tracker</span>
        </div>
        <h1 className="font-display mt-2 text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
          Track Your Order
        </h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          Enter your order number (for example, <span className="font-mono-num font-semibold text-[var(--text-primary)]">SB-2026-1042</span>) to view build bench verification and dispatch milestones.
        </p>

        {paymentRedirectHint === 'submitted' && order && !isPaid && (
          <div className="mt-4 border border-[var(--brand-primary)]/40 bg-[var(--bg-surface-muted)] p-3 text-xs text-[var(--text-primary)]" style={{ borderRadius: 'var(--radius-card)' }}>
            Checkout completed in your browser — awaiting webhook confirmation from the payment provider before marking payment as Paid.
          </div>
        )}
        {paymentRedirectHint === 'cancelled' && (
          <div className="mt-4 border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-[var(--text-primary)]" style={{ borderRadius: 'var(--radius-card)' }}>
            Checkout was cancelled before payment completed. Enter your order email below to retry payment or cancel the order.
          </div>
        )}

        <form onSubmit={handleLookup} className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-5">
            <label htmlFor="track-order-num" className="block text-xs font-semibold text-[var(--text-primary)]">
              Order Number
            </label>
            <input
              ref={orderInputRef}
              id="track-order-num"
              type="text"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              placeholder="SB-2026-1042"
              className="mt-1 h-11 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)]"
              style={{ borderRadius: 'var(--radius-button)' }}
              required
            />
          </div>

          <div className="sm:col-span-5">
            <label htmlFor="track-order-email" className="block text-xs font-semibold text-[var(--text-primary)]">
              Order Email (Required for retry/cancel if signed out)
            </label>
            <input
              id="track-order-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="alex.creator@example.com"
              className="mt-1 h-11 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)]"
              style={{ borderRadius: 'var(--radius-button)' }}
            />
          </div>

          <div className="flex items-end sm:col-span-2">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-11 w-full items-center justify-center gap-1.5 px-4 text-sm font-semibold"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--on-primary)',
                borderRadius: 'var(--radius-button)',
              }}
            >
              <Search className="h-4 w-4" />
              {loading ? '...' : 'Track'}
            </button>
          </div>
        </form>

        {error && (
          <p className="mt-4 text-sm font-medium text-[var(--status-danger-ink)]">{error}</p>
        )}
        {actionNotice && (
          <p className="mt-4 text-sm font-medium text-[var(--status-success-ink)]">{actionNotice}</p>
        )}

        {order && (
          <div id="track-summary" className="mt-8 scroll-mt-36 border-t border-[var(--border-hairline)] pt-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[var(--text-secondary)]">
                  Order #{order.orderNumber} · Status: {order.status} · Payment:{' '}
                  <span className="text-[var(--text-primary)]">
                    {formatPaymentStatusLabel(order.paymentStatus)}
                  </span>
                </p>
                <h2 className="font-display mt-1 text-xl font-bold text-[var(--text-primary)]">
                  {order.customerName}
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Shipping to: {order.shippingAddress}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-[var(--text-secondary)]">
                  {isPaid
                    ? 'Total Paid'
                    : order.paymentStatus === 'manual_demo'
                      ? 'Order Total (Manual / Demo)'
                      : 'Amount Due'}
                </p>
                <p className="font-mono-num text-xl font-bold text-[var(--text-primary)]">
                  {formatMoney(order.grandTotalDisplay, orderCurrency)}
                </p>
              </div>
            </div>

            {(canRetryPayment || canCancel) && (
              <div className="mt-4 flex flex-wrap gap-2.5">
                {canRetryPayment && (
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={handleRetryPayment}
                    className="inline-flex h-10 items-center justify-center px-4 text-xs font-semibold"
                    style={{
                      backgroundColor: 'var(--brand-primary)',
                      color: 'var(--on-primary)',
                      borderRadius: 'var(--radius-button)',
                    }}
                  >
                    {actionLoading ? 'Please wait...' : 'Retry Secure Payment'}
                  </button>
                )}
                {canCancel && (
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={handleCancelOrder}
                    className="inline-flex h-10 items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-4 text-xs font-semibold text-[var(--status-danger-ink)] hover:border-red-500"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    Cancel Unpaid Order
                  </button>
                )}
              </div>
            )}

            {/* Timeline */}
            <ol id="track-timeline" className="mt-6 scroll-mt-36 space-y-4">
              {order.trackingEvents.map((ev, index) => (
                <li
                  key={`${ev.statusLabel}-${index}`}
                  className="flex gap-3 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-4"
                  style={{ borderRadius: 'var(--radius-card)' }}
                >
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--brand-primary-ink)]" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-[var(--text-primary)]">{ev.statusLabel}</p>
                      <span className="font-mono-num text-xs text-[var(--text-secondary)]">
                        {new Date(ev.timestamp).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-[var(--brand-primary-ink)]">{ev.location}</p>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">{ev.note}</p>
                  </div>
                </li>
              ))}
            </ol>

            {/* Items */}
            <div id="track-items" className="mt-6 scroll-mt-36">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">
                Items in Order
              </h3>
              <ul className="mt-2 divide-y divide-[var(--border-hairline)] border border-[var(--border-hairline)]" style={{ borderRadius: 'var(--radius-card)' }}>
                {order.itemsSummary.map((item, idx) => (
                  <li key={`${item.sku}-${idx}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <div>
                      <p className="font-medium text-[var(--text-primary)]">
                        {item.name} <span className="font-mono-num text-xs text-[var(--text-secondary)]">×{item.qty}</span>
                      </p>
                      {item.buildName && (
                        <p className="text-xs text-[var(--brand-primary-ink)]">Build: {item.buildName}</p>
                      )}
                    </div>
                    <span className="font-mono-num font-semibold text-[var(--text-primary)]">
                      {formatMoney(item.unitDisplay * item.qty, orderCurrency)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
