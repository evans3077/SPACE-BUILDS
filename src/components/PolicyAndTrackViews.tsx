import React from 'react';
import { AlertTriangle, CheckCircle2, FileText, PackageCheck, Search, ShieldCheck } from 'lucide-react';
import { storeConfig } from '../config/store.config';
import type { CurrencyConfig, LegalDocument, Order } from '../types';
import { apiRequest } from '../lib/api';
import { formatMoney } from '../lib/currency';
import {
  CANCELLATION_REASON_OPTIONS,
  evaluateOrderCancellationEligibility,
  loadRecentOrders,
  type RecentOrderEntry,
} from '../lib/orderCancellation';
import { formatPaymentStatusLabel, getEffectiveFulfillmentStatus, isOrderPaymentVerified } from '../lib/orderStatus';
import { resolveActiveSectionId } from '../lib/stickySubnav';
import { Breadcrumbs } from './Breadcrumbs';
import { StickySubnav, scrollElementBelowStickyNav } from './StickySubnav';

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
    <div className="w-full">
      <div className="mx-auto max-w-4xl px-4 pb-4 pt-10 sm:px-6 lg:px-8">
        <Breadcrumbs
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
      </div>

      {policyNavItems.length > 1 && (
        <StickySubnav
          ariaLabel="Store legal policies navigation"
          sectionLabel="Policies"
          maxWidthClass="max-w-4xl"
          activeId={slug}
          scrollToContentOnSelect
          items={policyNavItems.map((item) => ({
            id: item.slug,
            label: item.title,
            onSelect: () => openPolicy(item.slug),
          }))}
        />
      )}

      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8">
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
    </div>
  );
};

interface OrderTrackViewProps {
  currencies: CurrencyConfig[];
  initialOrderNumber?: string;
  supportEmail?: string;
  paymentCapabilities?: {
    provider: string;
    mode: 'demo_manual' | 'live_gateway';
    displayName: string;
    supportsRetry: boolean;
  };
  paymentRedirectHint?: string;
  onNavigate?: (path: string) => void;
}

export const OrderTrackView: React.FC<OrderTrackViewProps> = ({
  currencies,
  initialOrderNumber = '',
  supportEmail = '',
  paymentCapabilities,
  paymentRedirectHint = '',
  onNavigate,
}) => {
  const initialToken = React.useMemo(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('token') || '';
  }, []);
  const [orderNumber, setOrderNumber] = React.useState(initialOrderNumber || storeConfig.seo.sampleOrderNumber);
  const [trackingToken, setTrackingToken] = React.useState(initialToken);
  const [email, setEmail] = React.useState('');
  const [order, setOrder] = React.useState<Order | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [actionLoading, setActionLoading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [lookupValidationError, setLookupValidationError] = React.useState('');
  const [actionNotice, setActionNotice] = React.useState('');
  const [cancelConfirmOpen, setCancelConfirmOpen] = React.useState(false);
  const [cancelReason, setCancelReason] = React.useState(CANCELLATION_REASON_OPTIONS[0].label);
  const [recentOrders, setRecentOrders] = React.useState<RecentOrderEntry[]>(() => {
    if (typeof window === 'undefined') return [];
    return loadRecentOrders(window.localStorage);
  });
  const [activeTrackSection, setActiveTrackSection] = React.useState('track-lookup');
  const orderInputRef = React.useRef<HTMLInputElement | null>(null);
  const emailInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (!order || typeof window === 'undefined') return;
    const ids = ['track-lookup', 'track-summary', 'track-timeline', 'track-items'];
    const onScroll = () => {
      const positions = ids
        .map((id) => {
          const el = document.getElementById(id);
          return el ? { id, top: el.getBoundingClientRect().top } : null;
        })
        .filter((x): x is { id: string; top: number } => Boolean(x));
      if (positions.length > 0) {
        const nextId = resolveActiveSectionId(positions, 148);
        setActiveTrackSection((prev) => (prev === nextId ? prev : nextId));
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [order?.orderNumber]);

  const handleLookup = async (
    e?: React.FormEvent,
    overrideOrderNum?: string,
    overrideToken?: string
  ) => {
    if (e) e.preventDefault();
    const targetNum = (overrideOrderNum ?? orderNumber).trim();
    if (!targetNum) {
      setLookupValidationError('Please enter your order number to look up delivery status.');
      orderInputRef.current?.focus();
      return;
    }
    const cleanEmail = email.trim();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setLookupValidationError('Enter a valid email address matching your order receipt.');
      emailInputRef.current?.focus();
      return;
    }
    setLookupValidationError('');
    const activeToken = (overrideToken ?? trackingToken).trim();
    setLoading(true);
    setError('');
    setActionNotice('');
    setCancelConfirmOpen(false);
    try {
      const params = new URLSearchParams();
      if (cleanEmail) params.set('email', cleanEmail);
      if (activeToken) params.set('token', activeToken);
      const q = params.toString() ? `?${params.toString()}` : '';
      const res = await apiRequest<{ order: Order }>(
        `/api/orders/track/${encodeURIComponent(targetNum)}${q}`
      );
      setOrder(res.order);
      if (typeof window !== 'undefined') {
        setRecentOrders(loadRecentOrders(window.localStorage));
      }
    } catch (err) {
      setOrder(null);
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  React.useEffect(() => {
    if (typeof window !== 'undefined') {
      const urlToken = new URLSearchParams(window.location.search).get('token') || '';
      if (urlToken) {
        setTrackingToken(urlToken);
      }
      if (initialOrderNumber) {
        setOrderNumber(initialOrderNumber);
        void handleLookup(undefined, initialOrderNumber, urlToken);
      }
      return;
    }
    if (initialOrderNumber) {
      setOrderNumber(initialOrderNumber);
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
        body: {
          email: email.trim() || undefined,
          trackingToken: trackingToken.trim() || undefined,
        },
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
          body: {
            email: email.trim() || undefined,
            trackingToken: trackingToken.trim() || undefined,
            reason: cancelReason || undefined,
          },
        }
      );
      setOrder(res.order);
      setCancelConfirmOpen(false);
      setActionNotice(
        `Order ${res.order.orderNumber} has been cancelled and any active stock hold has been released.`
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleResetTrackSearch = () => {
    setOrder(null);
    setTrackingToken('');
    setError('');
    setLookupValidationError('');
    setActionNotice('');
    setCancelConfirmOpen(false);
    if (typeof window !== 'undefined' && window.location.search) {
      onNavigate?.('/track');
    }
    window.setTimeout(() => orderInputRef.current?.focus(), 0);
  };

  const orderCurrency =
    currencies.find((c) => c.code === order?.currencyCode) ||
    currencies[0] || { code: 'USD', symbol: '$', label: 'US Dollar', exchangeRateFromUsd: 1, regionHints: [], isActive: true };

  const isPaid = isOrderPaymentVerified(order?.paymentStatus);
  const cancellationEligibility = evaluateOrderCancellationEligibility(order);
  const canCancel = Boolean(cancellationEligibility?.canCancel);
  const canRetryPayment =
    Boolean(order) &&
    Boolean(paymentCapabilities?.supportsRetry) &&
    paymentCapabilities?.mode === 'live_gateway' &&
    (order?.paymentStatus === 'pending_payment' ||
      order?.paymentStatus === 'failed' ||
      order?.paymentStatus === 'cancelled') &&
    order?.status !== 'Cancelled';

  return (
    <div className="w-full">
      <div className="mx-auto max-w-4xl px-4 pb-5 pt-10 sm:px-6 lg:px-8">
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
          For your privacy, view order milestones by opening your private tracking link, signing in to your account, or verifying your order number with the email address used at checkout.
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

        <form
          onSubmit={handleLookup}
          noValidate
          toolname="track_customer_order"
          tooldescription="Look up real-time order fulfillment status and delivery milestones by order number."
          className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-12"
        >
          <div className="sm:col-span-5">
            <label htmlFor="track-order-num" className="block text-xs font-semibold text-[var(--text-primary)]">
              Order Number
            </label>
            <input
              ref={orderInputRef}
              id="track-order-num"
              name="orderNumber"
              type="text"
              value={orderNumber}
              aria-invalid={Boolean(lookupValidationError && !orderNumber.trim())}
              aria-describedby={lookupValidationError ? 'track-lookup-error' : undefined}
              onChange={(e) => {
                setOrderNumber(e.target.value);
                if (lookupValidationError) setLookupValidationError('');
              }}
              placeholder={storeConfig.seo.sampleOrderNumber || 'SB-2026-1042'}
              toolparamdescription="Customer order reference number."
              className="mt-1 h-11 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm text-[var(--text-primary)]"
              style={{ borderRadius: 'var(--radius-button)' }}
              required
            />
          </div>

          <div className="sm:col-span-5">
            <label htmlFor="track-order-email" className="block text-xs font-semibold text-[var(--text-primary)]">
              Order Email (Required if signed out without a link)
            </label>
            <input
              ref={emailInputRef}
              id="track-order-email"
              name="email"
              type="email"
              value={email}
              aria-invalid={Boolean(lookupValidationError && email.trim())}
              aria-describedby={lookupValidationError ? 'track-lookup-error' : undefined}
              onChange={(e) => {
                setEmail(e.target.value);
                if (lookupValidationError) setLookupValidationError('');
              }}
              placeholder="alex.buyer@example.com"
              toolparamdescription="Optional customer email address associated with the order for verification."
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
              <Search className="h-4 w-4" aria-hidden="true" />
              {loading ? '...' : 'Track'}
            </button>
          </div>
        </form>

        {recentOrders.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-[var(--text-secondary)]">Recent orders on this browser:</span>
            {recentOrders.map((entry) => (
              <button
                key={entry.orderNumber}
                type="button"
                onClick={() => {
                  setOrderNumber(entry.orderNumber);
                  setLookupValidationError('');
                  setError('');
                  emailInputRef.current?.focus();
                }}
                className="font-mono-num min-h-7 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                {entry.orderNumber}
              </button>
            ))}
          </div>
        )}

        {lookupValidationError && (
          <p id="track-lookup-error" role="alert" className="mt-3 text-sm font-medium text-[var(--status-danger-ink)]">
            {lookupValidationError}
          </p>
        )}
        {error && (
          <p role="alert" className="mt-4 text-sm font-medium text-[var(--status-danger-ink)]">{error}</p>
        )}
        {actionNotice && (
          <p role="status" className="mt-4 text-sm font-medium text-[var(--status-success-ink)]">{actionNotice}</p>
        )}
      </div>
      </div>

      {order && (
        <StickySubnav
          ariaLabel="Order tracking sections"
          sectionLabel={`Order ${order.orderNumber}`}
          maxWidthClass="max-w-4xl"
          listRole="group"
          activeId={activeTrackSection}
          items={[
            { id: 'track-lookup', label: 'Order Lookup' },
            { id: 'track-summary', label: 'Status Summary' },
            { id: 'track-timeline', label: 'Timeline', badge: order.trackingEvents.length },
            { id: 'track-items', label: 'Items', badge: order.itemsSummary.length },
          ].map((sec) => ({
            id: sec.id,
            label: sec.label,
            badge: sec.badge,
            onSelect: () => {
              setActiveTrackSection(sec.id);
              scrollElementBelowStickyNav(document.getElementById(sec.id));
            },
          }))}
          trailingSlot={
            <span className="font-mono-num hidden shrink-0 whitespace-nowrap text-xs font-semibold text-[var(--brand-primary-ink)] sm:inline">
              {order.status} · {formatMoney(order.grandTotalDisplay, orderCurrency)}
            </span>
          }
        />
      )}

      {order && (
        <div className="mx-auto max-w-4xl px-4 pb-10 pt-5 sm:px-6 lg:px-8">
          <div id="track-summary" className="scroll-mt-36 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8" style={{ borderRadius: 'var(--radius-card)' }}>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[var(--text-secondary)]">
                  Order #{order.orderNumber} · Fulfillment:{' '}
                  <span className="text-[var(--text-primary)]">
                    {getEffectiveFulfillmentStatus(order)}
                  </span>{' '}
                  · Payment:{' '}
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
                {(order.shippingMethodName || order.estimatedDeliveryWindow || order.carrierName || order.trackingNumber) && (
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    {order.shippingMethodName ? `Method: ${order.shippingMethodName}` : ''}
                    {order.estimatedDeliveryWindow ? `${order.shippingMethodName ? ' · ' : ''}Est. ${order.estimatedDeliveryWindow}` : ''}
                    {order.carrierName || order.trackingNumber
                      ? ` · Tracking: ${order.carrierName || 'Carrier'} ${order.trackingNumber || ''}`
                      : ''}
                  </p>
                )}
              </div>
              <div className="text-right">
                <p className="text-xs text-[var(--text-secondary)]">
                  {isPaid
                    ? 'Total Paid'
                    : order.paymentStatus === 'manual_demo'
                      ? 'Order Total (Manual / Demo)'
                      : !order.paymentStatus
                        ? 'Order Total (Unknown / Legacy)'
                        : 'Amount Due'}
                </p>
                <p className="font-mono-num text-xl font-bold text-[var(--text-primary)]">
                  {formatMoney(order.grandTotalDisplay, orderCurrency)}
                </p>
                {typeof order.shippingCostDisplay === 'number' && (
                  <p className="font-mono-num text-[11px] text-[var(--text-secondary)]">
                    Includes shipping:{' '}
                    {order.shippingCostDisplay === 0
                      ? 'Free'
                      : formatMoney(order.shippingCostDisplay, orderCurrency)}
                  </p>
                )}
              </div>
            </div>

            {cancellationEligibility && (
              <div
                className={`mt-5 border p-4 ${
                  cancellationEligibility.tone === 'eligible'
                    ? 'border-[var(--brand-primary)]/40 bg-[var(--bg-surface-muted)]'
                    : cancellationEligibility.tone === 'cancelled'
                      ? 'border-red-500/30 bg-red-500/5'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]'
                }`}
                style={{ borderRadius: 'var(--radius-card)' }}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    {cancellationEligibility.tone === 'eligible' ? (
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-primary-ink)]" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
                    )}
                    <div>
                      <p className="text-xs font-bold text-[var(--text-primary)]">
                        {cancellationEligibility.badgeLabel}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                        {cancellationEligibility.explanation}
                        {cancellationEligibility.tone === 'contact_support' && supportEmail && (
                          <>
                            {' '}
                            <a
                              href={`mailto:${supportEmail}?subject=${encodeURIComponent(`Order Support: ${order.orderNumber}`)}`}
                              className="font-semibold text-[var(--brand-primary-ink)] underline"
                            >
                              Email {supportEmail}
                            </a>
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  {(canRetryPayment || (canCancel && !cancelConfirmOpen)) && (
                    <div className="flex flex-wrap gap-2">
                      {canRetryPayment && (
                        <button
                          type="button"
                          disabled={actionLoading}
                          onClick={handleRetryPayment}
                          className="inline-flex h-9 items-center justify-center px-3.5 text-xs font-semibold"
                          style={{
                            backgroundColor: 'var(--brand-primary)',
                            color: 'var(--on-primary)',
                            borderRadius: 'var(--radius-button)',
                          }}
                        >
                          {actionLoading ? 'Please wait...' : 'Retry Secure Payment'}
                        </button>
                      )}
                      {canCancel && !cancelConfirmOpen && (
                        <button
                          type="button"
                          disabled={actionLoading}
                          onClick={() => setCancelConfirmOpen(true)}
                          className="inline-flex h-9 items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--status-danger-ink)] hover:border-red-500"
                          style={{ borderRadius: 'var(--radius-button)' }}
                        >
                          Cancel Order
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {canCancel && cancelConfirmOpen && (
                  <div className="mt-4 border-t border-[var(--border-hairline)] pt-4">
                    <p className="text-xs font-bold text-[var(--text-primary)]">
                      Confirm Self-Serve Cancellation for {order.orderNumber}
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-end gap-3">
                      <div className="min-w-[220px] flex-1">
                        <label htmlFor="cancel-order-reason" className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                          Reason for cancelling (optional)
                        </label>
                        <select
                          id="cancel-order-reason"
                          value={cancelReason}
                          onChange={(e) => setCancelReason(e.target.value)}
                          className="mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)]"
                          style={{ borderRadius: 'var(--radius-button)' }}
                        >
                          {CANCELLATION_REASON_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.label}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={() => setCancelConfirmOpen(false)}
                        className="inline-flex h-9 items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--text-primary)]"
                        style={{ borderRadius: 'var(--radius-button)' }}
                      >
                        Keep Order
                      </button>
                      <button
                        type="button"
                        disabled={actionLoading}
                        onClick={handleCancelOrder}
                        className="inline-flex h-9 items-center justify-center bg-red-600 px-3.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                        style={{ borderRadius: 'var(--radius-button)' }}
                      >
                        {actionLoading ? 'Cancelling...' : 'Confirm Cancellation'}
                      </button>
                    </div>
                  </div>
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
        </div>
      )}
    </div>
  );
};
