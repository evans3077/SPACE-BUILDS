import React from 'react';
import { Check, CheckCircle2, Copy, Layers, Minus, Plus, ShieldCheck, Tag, Trash2, X } from 'lucide-react';
import { storeConfig } from '../config/store.config';
import type {
  CartQuoteBuildGroupInput,
  CartQuoteLineInput,
  CartQuoteResponse,
  CurrencyConfig,
  Order,
  PaymentProviderId,
  PaymentStatus,
  StorefrontBootstrap,
} from '../types';
import { apiRequest } from '../lib/api';
import { copyToClipboard } from '../lib/clipboard';
import { formatMoney } from '../lib/currency';
import { loadCheckoutPrefs, saveCheckoutPrefs } from '../lib/draftRecovery';
import { rememberRecentOrder } from '../lib/orderCancellation';
import { useFocusTrap } from './AccessibleModal';
import { trackEcommerceEvent } from './ClientSeoAndAnalytics';

interface CheckoutPaymentResult {
  provider: PaymentProviderId;
  mode: 'demo_manual' | 'live_gateway';
  paymentStatus: PaymentStatus;
  sessionId?: string;
  checkoutUrl?: string;
  message: string;
}

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currency: CurrencyConfig;
  paymentCapabilities?: StorefrontBootstrap['paymentCapabilities'];
  standaloneItems: CartQuoteLineInput[];
  buildGroups: CartQuoteBuildGroupInput[];
  customerEmail?: string;
  customerName?: string;
  capturedReferralCode: string;
  onUpdateStandaloneQty: (sku: string, delta: number) => void;
  onRemoveBuildGroup: (index: number) => void;
  onClearCartAfterOrder: () => void;
  onViewOrderTracking: (orderNumber: string, trackingToken?: string) => void;
  onOpenPolicy?: (slug: string) => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  currency,
  paymentCapabilities,
  standaloneItems,
  buildGroups,
  customerEmail = '',
  customerName = '',
  capturedReferralCode,
  onUpdateStandaloneQty,
  onRemoveBuildGroup,
  onClearCartAfterOrder,
  onViewOrderTracking,
  onOpenPolicy,
}) => {
  const [quote, setQuote] = React.useState<CartQuoteResponse | null>(null);
  const [quoteStatus, setQuoteStatus] = React.useState<'idle' | 'loading' | 'error' | 'success'>('idle');
  const [quoteError, setQuoteError] = React.useState('');
  const [quoteRetryTick, setQuoteRetryTick] = React.useState(0);
  const [liveAnnouncement, setLiveAnnouncement] = React.useState('');
  const [promoCode, setPromoCode] = React.useState('');
  const [appliedPromoInput, setAppliedPromoInput] = React.useState('');
  const [checkoutMode, setCheckoutMode] = React.useState(false);
  const [buyerName, setBuyerName] = React.useState(customerName);
  const [buyerEmail, setBuyerEmail] = React.useState(customerEmail);
  const [shippingAddress, setShippingAddress] = React.useState('');
  const [shippingCountry, setShippingCountry] = React.useState('US');
  const [shippingMethodId, setShippingMethodId] = React.useState('');
  const [referralCodeUsed, setReferralCodeUsed] = React.useState(capturedReferralCode);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState('');
  const [fieldErrors, setFieldErrors] = React.useState<{
    buyerName?: string;
    buyerEmail?: string;
    shippingAddress?: string;
  }>({});
  const [copiedOrderNum, setCopiedOrderNum] = React.useState(false);
  const [copiedTrackUrl, setCopiedTrackUrl] = React.useState(false);
  const [confirmedOrder, setConfirmedOrder] = React.useState<Order | null>(null);
  const [confirmedTrackingToken, setConfirmedTrackingToken] = React.useState('');
  const [confirmedTrackingUrl, setConfirmedTrackingUrl] = React.useState('');
  const [isClosing, setIsClosing] = React.useState(false);
  const drawerRef = React.useRef<HTMLDivElement | null>(null);
  const closeTimerRef = React.useRef<number | null>(null);

  // Restore saved non-sensitive checkout prefs once on mount
  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const prefs = loadCheckoutPrefs(window.localStorage);
    if (!prefs) return;
    if (prefs.buyerName && !buyerName) setBuyerName(prefs.buyerName);
    if (prefs.buyerEmail && !buyerEmail) setBuyerEmail(prefs.buyerEmail);
    if (prefs.shippingAddress && !shippingAddress) setShippingAddress(prefs.shippingAddress);
    if (prefs.shippingCountry) setShippingCountry(prefs.shippingCountry);
    if (prefs.shippingMethodId) setShippingMethodId(prefs.shippingMethodId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    saveCheckoutPrefs(window.localStorage, {
      buyerName: buyerName || undefined,
      buyerEmail: buyerEmail || undefined,
      shippingAddress: shippingAddress || undefined,
      shippingCountry,
      shippingMethodId: shippingMethodId || undefined,
    });
  }, [buyerName, buyerEmail, shippingAddress, shippingCountry, shippingMethodId]);

  const finishAnimatedClose = React.useCallback(() => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setConfirmedOrder(null);
    setConfirmedTrackingToken('');
    setConfirmedTrackingUrl('');
    setIsClosing(false);
    onClose();
  }, [onClose]);

  const handleAnimatedClose = React.useCallback(() => {
    if (isClosing) return;
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      finishAnimatedClose();
    }, 380);
  }, [finishAnimatedClose, isClosing]);

  React.useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useFocusTrap({
    isOpen,
    containerRef: drawerRef,
    onClose: handleAnimatedClose,
  });

  React.useEffect(() => {
    if (customerName && !buyerName) setBuyerName(customerName);
    if (customerEmail && !buyerEmail) setBuyerEmail(customerEmail);
  }, [customerName, customerEmail, buyerName, buyerEmail]);

  React.useEffect(() => {
    if (capturedReferralCode) setReferralCodeUsed(capturedReferralCode);
  }, [capturedReferralCode]);

  React.useEffect(() => {
    if (!isOpen) return;
    if (standaloneItems.length === 0 && buildGroups.length === 0) {
      setQuote(null);
      setQuoteStatus('idle');
      setQuoteError('');
      return;
    }

    let active = true;
    setQuoteStatus('loading');
    setQuoteError('');
    apiRequest<CartQuoteResponse>('/api/cart/quote', {
      method: 'POST',
      body: {
        currency: currency.code,
        standaloneItems,
        buildGroups,
        promoCode: appliedPromoInput || undefined,
        shippingCountry,
        shippingMethodId: shippingMethodId || undefined,
      },
    })
      .then((res) => {
        if (!active) return;
        setQuote(res);
        setQuoteStatus('success');
        if (
          res.shippingQuote?.selectedMethod &&
          res.shippingQuote.selectedMethod.methodId !== shippingMethodId &&
          !res.shippingQuote.methods.some((m) => m.methodId === shippingMethodId)
        ) {
          setShippingMethodId(res.shippingQuote.selectedMethod.methodId);
        }
        if (res.appliedPromoCode && !res.promoError) {
          setLiveAnnouncement(
            `Promo code ${res.appliedPromoCode} applied. Bag total is now ${formatMoney(res.grandTotalDisplay, currency)}.`
          );
        } else {
          setLiveAnnouncement(`Bag total updated to ${formatMoney(res.grandTotalDisplay, currency)}.`);
        }
      })
      .catch((err) => {
        if (!active) return;
        setQuoteStatus('error');
        setQuoteError((err as Error).message || 'Unable to refresh bag totals. Please retry.');
      });
    return () => {
      active = false;
    };
  }, [isOpen, currency, standaloneItems, buildGroups, appliedPromoInput, shippingCountry, shippingMethodId, quoteRetryTick]);

  if (!isOpen) return null;

  const hasLocalItems = standaloneItems.length > 0 || buildGroups.length > 0;
  const hasItems =
    (quote?.standaloneLines.length || 0) > 0 || (quote?.buildResults.length || 0) > 0;

  const isLiveGateway = paymentCapabilities?.mode === 'live_gateway';

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextFieldErrors: { buyerName?: string; buyerEmail?: string; shippingAddress?: string } = {};
    if (buyerName.trim().length < 2) {
      nextFieldErrors.buyerName = 'Please enter your full name.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail.trim())) {
      nextFieldErrors.buyerEmail = 'Please enter a valid email address for receipts and tracking.';
    }
    if (shippingAddress.trim().length < 5) {
      nextFieldErrors.shippingAddress = 'Please enter a street address, city, and postal code.';
    }
    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setError('Please check the highlighted delivery details below.');
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    setError('');
    try {
      const res = await apiRequest<{
        order: Order;
        quote: CartQuoteResponse;
        payment?: CheckoutPaymentResult;
        trackingToken?: string;
        trackingUrl?: string;
      }>('/api/orders/checkout', {
        method: 'POST',
        body: {
          customerName: buyerName,
          customerEmail: buyerEmail,
          shippingAddress,
          shippingCountry,
          shippingMethodId: shippingMethodId || quote?.shippingQuote?.selectedMethod?.methodId || undefined,
          referralCodeUsed: referralCodeUsed.trim() || undefined,
          quoteInput: {
            currency: currency.code,
            standaloneItems,
            buildGroups,
            promoCode: appliedPromoInput || undefined,
            shippingCountry,
            shippingMethodId: shippingMethodId || quote?.shippingQuote?.selectedMethod?.methodId || undefined,
          },
        },
      });

      if (typeof window !== 'undefined') {
        rememberRecentOrder(window.localStorage, {
          orderNumber: res.order.orderNumber,
          createdAt: res.order.createdAt || new Date().toISOString(),
          grandTotalDisplay: res.order.grandTotalDisplay,
          currencyCode: res.order.currencyCode,
        });
      }

      if (res.payment?.checkoutUrl) {
        trackEcommerceEvent('add_payment_info', {
          orderNumber: res.order.orderNumber,
          currency: currency.code,
          value: res.order.grandTotalDisplay,
          provider: res.payment.provider,
        });
        onClearCartAfterOrder();
        window.location.assign(res.payment.checkoutUrl);
        return;
      }

      setConfirmedOrder(res.order);
      setConfirmedTrackingToken(res.trackingToken || '');
      setConfirmedTrackingUrl(res.trackingUrl || '');
      setCheckoutMode(false);
      if (res.order.paymentStatus === 'paid') {
        trackEcommerceEvent('purchase', {
          orderNumber: res.order.orderNumber,
          currency: currency.code,
          value: res.order.grandTotalDisplay,
        });
      }
      onClearCartAfterOrder();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs ${
        isClosing ? 'sb-backdrop-out' : 'sb-backdrop-in'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Bag and Checkout"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleAnimatedClose();
      }}
    >
      <div
        ref={drawerRef}
        onAnimationEnd={(e) => {
          if (e.target === e.currentTarget && isClosing) {
            finishAnimatedClose();
          }
        }}
        className={`flex h-full w-full max-w-lg flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl ${
          isClosing ? 'sb-drawer-out' : 'sb-drawer-in'
        }`}
      >
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {liveAnnouncement}
        </div>
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold">
              {confirmedOrder
                ? confirmedOrder.paymentStatus === 'paid'
                  ? 'Order Confirmed'
                  : confirmedOrder.paymentStatus === 'manual_demo'
                    ? 'Order Recorded (Demo)'
                    : 'Order Pending Payment'
                : storeConfig.terminology.bagTitle}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Storefront sales and custom build tier discounts calculated cleanly
            </p>
          </div>
          <button
            type="button"
            onClick={handleAnimatedClose}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center border border-[var(--border-hairline)] transition-colors hover:border-[var(--brand-primary)]"
            style={{ borderRadius: 'var(--radius-button)' }}
            aria-label="Close bag"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {confirmedOrder ? (
            <div className="space-y-4">
              <div className="border border-emerald-500/30 bg-emerald-500/10 p-5" style={{ borderRadius: 'var(--radius-card)' }}>
                <div className="flex items-center gap-2 text-[var(--status-success-ink)]">
                  <CheckCircle2 className="h-5 w-5" />
                  <span className="font-display text-base font-bold">
                    {confirmedOrder.paymentStatus === 'paid'
                      ? 'Order Confirmed & Paid'
                      : confirmedOrder.paymentStatus === 'manual_demo'
                        ? 'Order Recorded (Manual / Demo Mode — No Charge)'
                        : 'Order Recorded — Awaiting Payment Verification'}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="text-sm text-[var(--text-primary)]">
                    Order Number:{' '}
                    <span className="font-mono-num font-bold">{confirmedOrder.orderNumber}</span>
                  </p>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await copyToClipboard(confirmedOrder.orderNumber);
                      if (ok) {
                        setCopiedOrderNum(true);
                        window.setTimeout(() => setCopiedOrderNum(false), 1800);
                      }
                    }}
                    className="inline-flex h-8 items-center gap-1 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-semibold text-[var(--text-primary)]"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    {copiedOrderNum ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                    {copiedOrderNum ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  {confirmedOrder.paymentStatus === 'paid'
                    ? `Total charged: ${formatMoney(confirmedOrder.grandTotalDisplay, currency)}`
                    : confirmedOrder.paymentStatus === 'manual_demo'
                      ? `Order total (Demo — no online charge processed): ${formatMoney(confirmedOrder.grandTotalDisplay, currency)}`
                      : `Amount due: ${formatMoney(confirmedOrder.grandTotalDisplay, currency)}`}
                </p>
                {confirmedTrackingUrl && (
                  <div className="mt-3 border-t border-emerald-500/20 pt-2.5">
                    <p className="text-[11px] font-semibold text-[var(--text-primary)]">
                      Private Order Tracking Link (Save this link)
                    </p>
                    <div className="mt-1 flex gap-2">
                      <input
                        type="text"
                        readOnly
                        value={confirmedTrackingUrl}
                        aria-label="Private order tracking URL"
                        onFocus={(e) => e.currentTarget.select()}
                        className="font-mono-num h-9 min-w-0 flex-1 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-[11px] text-[var(--text-primary)]"
                        style={{ borderRadius: 'var(--radius-button)' }}
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await copyToClipboard(confirmedTrackingUrl);
                          if (ok) {
                            setCopiedTrackUrl(true);
                            window.setTimeout(() => setCopiedTrackUrl(false), 1800);
                          }
                        }}
                        className="inline-flex h-9 shrink-0 items-center gap-1 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-semibold text-[var(--text-primary)]"
                        style={{ borderRadius: 'var(--radius-button)' }}
                      >
                        {copiedTrackUrl ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                        {copiedTrackUrl ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  const num = confirmedOrder.orderNumber;
                  const token = confirmedTrackingToken || undefined;
                  setConfirmedOrder(null);
                  setConfirmedTrackingToken('');
                  setConfirmedTrackingUrl('');
                  onClose();
                  onViewOrderTracking(num, token);
                }}
                className="inline-flex h-11 w-full items-center justify-center font-semibold"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--on-primary)',
                  borderRadius: 'var(--radius-button)',
                }}
              >
                Track Order {confirmedOrder.orderNumber}
              </button>
            </div>
          ) : !hasLocalItems ? (
            <div className="py-16 text-center">
              <p className="font-display text-base font-bold">Your bag is empty</p>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Launch one of the 6 primary builds or add hardware items from the catalog.
              </p>
            </div>
          ) : !quote && quoteStatus === 'loading' ? (
            <div className="py-16 text-center text-sm text-[var(--text-secondary)]">
              Calculating live bag totals...
            </div>
          ) : !quote && quoteStatus === 'error' ? (
            <div
              role="alert"
              className="border border-red-500/40 bg-red-500/10 p-5 text-center"
              style={{ borderRadius: 'var(--radius-card)' }}
            >
              <p className="text-sm font-semibold text-[var(--status-danger-ink)]">
                Unable to calculate bag quote
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">{quoteError}</p>
              <button
                type="button"
                onClick={() => setQuoteRetryTick((n) => n + 1)}
                className="mt-4 inline-flex h-11 items-center px-4 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--brand-primary)',
                  color: 'var(--on-primary)',
                  borderRadius: 'var(--radius-button)',
                }}
              >
                Retry Quote
              </button>
            </div>
          ) : !hasItems ? (
            <div className="py-16 text-center">
              <p className="font-display text-base font-bold">Your bag is empty</p>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Launch one of the 6 primary builds or add hardware items from the catalog.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {quoteStatus === 'error' && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  <span className="font-medium text-[var(--status-danger-ink)]">
                    Totals may be outdated: {quoteError}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuoteRetryTick((n) => n + 1)}
                    className="inline-flex min-h-[36px] items-center border border-red-500/40 px-2.5 font-semibold text-[var(--status-danger-ink)] hover:bg-red-500/10"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    Retry Quote
                  </button>
                </div>
              )}
              {/* Custom Build Bundles */}
              {quote?.buildResults.map((bGroup, index) => (
                <div
                  key={`${bGroup.buildSlug}-${index}`}
                  className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
                  style={{ borderRadius: 'var(--radius-card)' }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--brand-primary-ink)]">
                        <Layers className="h-3.5 w-3.5" />
                        <span>
                          Custom Build Bundle · {bGroup.tierCompletionPercent ?? bGroup.completionPercent}% Tier Progress
                        </span>
                      </div>
                      <h3 className="font-display mt-0.5 text-sm font-bold">
                        {bGroup.customName || bGroup.buildName}
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)]">
                        Applied Tier: {bGroup.appliedTierPercent}% Off ({bGroup.appliedTierLabel})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveBuildGroup(index)}
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--status-danger-ink)]"
                      style={{ borderRadius: 'var(--radius-button)' }}
                      aria-label="Remove build bundle"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <ul className="mt-3 space-y-1.5 border-t border-[var(--border-hairline)] pt-2.5 text-xs">
                    {bGroup.lines.map((line, lIdx) => (
                      <li key={`${line.sku}-${lIdx}`} className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                        <span className="min-w-0 flex-1 truncate text-[var(--text-primary)]">
                          {line.name}{' '}
                          {line.qty > 1 && (
                            <span className="font-mono-num font-bold text-[var(--brand-primary-ink)]">
                              ×{line.qty}
                            </span>
                          )}
                        </span>
                        <span className="font-mono-num shrink-0 font-semibold">
                          {formatMoney(line.lineNetDisplay, currency)}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-2 text-xs">
                    <span className="font-semibold text-[var(--status-success-ink)]">
                      Build Tier Discount ({bGroup.appliedTierPercent}%)
                    </span>
                    <span className="font-mono-num font-bold text-[var(--status-success-ink)]">
                      -{formatMoney(bGroup.buildTierDiscountDisplay, currency)}
                    </span>
                  </div>
                </div>
              ))}

              {/* Standalone Products */}
              {quote && quote.standaloneLines.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-[var(--text-secondary)]">
                    Standalone Hardware &amp; Add-Ons
                  </h3>
                  {quote.standaloneLines.map((line) => (
                    <div
                      key={line.sku}
                      className="flex flex-wrap items-center justify-between gap-3 border border-[var(--border-hairline)] p-3"
                      style={{ borderRadius: 'var(--radius-card)' }}
                    >
                      <div className="min-w-0 flex-1 basis-40">
                        <p className="truncate text-sm font-semibold">{line.name}</p>
                        <p className="font-mono-num mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs text-[var(--text-secondary)]">
                          <span>{formatMoney(line.unitDisplay, currency)} each</span>
                          {line.saleSavingsDisplay > 0 && (
                            <span className="text-[var(--status-sale-ink)]">
                              (Saved {formatMoney(line.saleSavingsDisplay, currency)} on Sale)
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onUpdateStandaloneQty(line.sku, -1)}
                          className="inline-flex h-10 w-10 items-center justify-center border border-[var(--border-hairline)]"
                          style={{ borderRadius: 'var(--radius-button)' }}
                          aria-label={`Decrease ${line.name} quantity`}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="font-mono-num w-7 text-center text-xs font-bold">
                          {line.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateStandaloneQty(line.sku, 1)}
                          className="inline-flex h-10 w-10 items-center justify-center border border-[var(--border-hairline)]"
                          style={{ borderRadius: 'var(--radius-button)' }}
                          aria-label={`Increase ${line.name} quantity`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Promo Code Input */}
              <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-3.5" style={{ borderRadius: 'var(--radius-card)' }}>
                <label htmlFor="bag-promo-code" className="flex items-center gap-1.5 text-xs font-semibold">
                  <Tag className="h-3.5 w-3.5 text-[var(--brand-primary-ink)]" />
                  Promo Code (try {storeConfig.trust.promoSampleCode})
                </label>
                <div className="mt-2 flex gap-2">
                  <input
                    id="bag-promo-code"
                    type="text"
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        setAppliedPromoInput(promoCode.trim());
                      }
                    }}
                    placeholder={storeConfig.trust.promoSampleCode}
                    className="h-11 flex-1 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                  {appliedPromoInput ? (
                    <button
                      type="button"
                      onClick={() => {
                        setPromoCode('');
                        setAppliedPromoInput('');
                      }}
                      className="h-11 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--status-danger-ink)] hover:text-[var(--status-danger-ink)]"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    >
                      Clear
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setAppliedPromoInput(promoCode.trim())}
                    className="h-11 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold hover:border-[var(--brand-primary)]"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    Apply
                  </button>
                </div>
                {quote?.promoError && (
                  <p className="mt-2 text-xs font-medium text-[var(--status-danger-ink)]" role="alert">
                    {quote.promoError}
                  </p>
                )}
                {quote?.appliedPromoCode && !quote?.promoError && (
                  <p className="mt-2 text-xs font-semibold text-[var(--status-success-ink)]">
                    Code {quote.appliedPromoCode} applied.
                  </p>
                )}
              </div>

              {/* Checkout Form when toggled */}
              {checkoutMode && (
                <form noValidate onSubmit={handleCheckout} className="space-y-3 border border-[var(--brand-primary)] bg-[var(--bg-surface-muted)] p-4" style={{ borderRadius: 'var(--radius-card)' }}>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-bold">Express Delivery Details</h3>
                    <button
                      type="button"
                      onClick={() => setCheckoutMode(false)}
                      className="text-xs font-semibold text-[var(--text-secondary)] underline underline-offset-4 hover:text-[var(--text-primary)]"
                    >
                      Back to Bag
                    </button>
                  </div>
                  <div>
                    <label htmlFor="co-name" className="block text-xs font-semibold">Full Name</label>
                    <input
                      id="co-name"
                      type="text"
                      autoComplete="name"
                      aria-invalid={Boolean(fieldErrors.buyerName)}
                      aria-describedby={fieldErrors.buyerName ? 'co-name-err' : undefined}
                      value={buyerName}
                      onChange={(e) => {
                        setBuyerName(e.target.value);
                        if (fieldErrors.buyerName) setFieldErrors((p) => ({ ...p, buyerName: undefined }));
                      }}
                      className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    />
                    {fieldErrors.buyerName && (
                      <p id="co-name-err" role="alert" className="mt-1 text-[11px] font-medium text-[var(--status-danger-ink)]">
                        {fieldErrors.buyerName}
                      </p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="co-email" className="block text-xs font-semibold">Email Address</label>
                    <input
                      id="co-email"
                      type="email"
                      autoComplete="email"
                      aria-invalid={Boolean(fieldErrors.buyerEmail)}
                      aria-describedby={fieldErrors.buyerEmail ? 'co-email-err' : undefined}
                      value={buyerEmail}
                      onChange={(e) => {
                        setBuyerEmail(e.target.value);
                        if (fieldErrors.buyerEmail) setFieldErrors((p) => ({ ...p, buyerEmail: undefined }));
                      }}
                      className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    />
                    {fieldErrors.buyerEmail && (
                      <p id="co-email-err" role="alert" className="mt-1 text-[11px] font-medium text-[var(--status-danger-ink)]">
                        {fieldErrors.buyerEmail}
                      </p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="co-address" className="block text-xs font-semibold">Shipping Address</label>
                    <input
                      id="co-address"
                      type="text"
                      autoComplete="street-address"
                      aria-invalid={Boolean(fieldErrors.shippingAddress)}
                      aria-describedby={fieldErrors.shippingAddress ? 'co-address-err' : undefined}
                      value={shippingAddress}
                      onChange={(e) => {
                        setShippingAddress(e.target.value);
                        if (fieldErrors.shippingAddress) setFieldErrors((p) => ({ ...p, shippingAddress: undefined }));
                      }}
                      placeholder="Suite / Street, City, Postal Code"
                      className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    />
                    {fieldErrors.shippingAddress && (
                      <p id="co-address-err" role="alert" className="mt-1 text-[11px] font-medium text-[var(--status-danger-ink)]">
                        {fieldErrors.shippingAddress}
                      </p>
                    )}
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="co-country" className="block text-xs font-semibold">Destination Country</label>
                      <select
                        id="co-country"
                        value={shippingCountry}
                        onChange={(e) => {
                          setShippingCountry(e.target.value);
                          setShippingMethodId('');
                        }}
                        className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-sm"
                        style={{ borderRadius: 'var(--radius-button)' }}
                      >
                        <option value="US">United States (US)</option>
                        <option value="CA">Canada (CA)</option>
                        <option value="GB">United Kingdom (GB)</option>
                        <option value="KE">Kenya (KE)</option>
                        <option value="DE">Germany (DE)</option>
                        <option value="FR">France (FR)</option>
                        <option value="AU">Australia (AU)</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="co-method" className="block text-xs font-semibold">Delivery Method</label>
                      <select
                        id="co-method"
                        value={shippingMethodId || quote?.shippingQuote?.selectedMethod?.methodId || ''}
                        onChange={(e) => setShippingMethodId(e.target.value)}
                        className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-sm"
                        style={{ borderRadius: 'var(--radius-button)' }}
                      >
                        {(quote?.shippingQuote?.methods || []).map((m) => (
                          <option key={m.methodId} value={m.methodId}>
                            {m.label} ({m.costDisplay === 0 ? 'Free' : formatMoney(m.costDisplay, currency)})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  {quote?.shippingQuote && !quote.shippingQuote.allowed && (
                    <p className="text-xs font-semibold text-[var(--status-danger-ink)]" role="alert">
                      {quote.shippingQuote.restrictionReason || 'Shipping is not available to this destination.'}
                    </p>
                  )}
                  {quote?.shippingQuote?.selectedMethod && quote.shippingQuote.allowed && (
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {quote.shippingQuote.selectedMethod.zoneName} · Est. {quote.shippingQuote.selectedMethod.estimatedDeliveryWindow}
                      {quote.shippingQuote.selectedMethod.pickupLocation
                        ? ` · ${quote.shippingQuote.selectedMethod.pickupLocation}`
                        : ''}
                    </p>
                  )}
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Inventory is reserved atomically at checkout for a limited window while payment completes.
                  </p>
                  <div>
                    <label htmlFor="co-referral" className="block text-xs font-semibold">Referral Code (Optional)</label>
                    <input
                      id="co-referral"
                      type="text"
                      value={referralCodeUsed}
                      onChange={(e) => setReferralCodeUsed(e.target.value)}
                      placeholder="e.g. ALEX-SPACE"
                      className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    />
                  </div>
                  {!isLiveGateway && (
                    <p className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-[11px] text-[var(--text-secondary)]" style={{ borderRadius: 'var(--radius-button)' }}>
                      Manual / Demo checkout active: submitting records a pending order with no online card charge.
                    </p>
                  )}
                  {error && <p className="text-xs font-semibold text-[var(--status-danger-ink)]">{error}</p>}
                  <button
                    type="submit"
                    disabled={
                      submitting ||
                      quoteStatus === 'error' ||
                      quoteStatus === 'loading' ||
                      Boolean(quote?.shippingQuote && !quote.shippingQuote.allowed)
                    }
                    className="inline-flex h-11 w-full items-center justify-center gap-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--brand-primary)',
                      color: 'var(--on-primary)',
                      borderRadius: 'var(--radius-button)',
                    }}
                  >
                    <ShieldCheck className="h-4 w-4" />
                    {submitting
                      ? 'Submitting Order...'
                      : isLiveGateway
                        ? `Continue to ${paymentCapabilities?.displayName || 'Secure Payment'} (${formatMoney(quote?.grandTotalDisplay || 0, currency)})`
                        : `Place Demo Order — No Charge (${formatMoney(quote?.grandTotalDisplay || 0, currency)})`}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        {/* Footer Totals */}
        {quote && hasItems && !confirmedOrder && (
          <div className="sb-safe-bottom border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 pt-4">
            {quoteStatus === 'loading' && (
              <p className="mb-2 text-[11px] font-medium text-[var(--brand-primary-ink)]">
                Updating totals...
              </p>
            )}
            <dl className="space-y-1.5 text-xs">
              <div className="flex flex-wrap justify-between gap-2">
                <dt className="text-[var(--text-secondary)]">Items Subtotal</dt>
                <dd className="font-mono-num font-medium">{formatMoney(quote.subtotalDisplay, currency)}</dd>
              </div>
              {quote.storefrontSaleSavingsDisplay > 0 && (
                <div className="flex flex-wrap justify-between gap-2 text-[var(--status-sale-ink)]">
                  <dt className="font-semibold">Storefront Sale Savings</dt>
                  <dd className="font-mono-num font-bold">
                    -{formatMoney(quote.storefrontSaleSavingsDisplay, currency)}
                  </dd>
                </div>
              )}
              {quote.buildTierDiscountDisplay > 0 && (
                <div className="flex flex-wrap justify-between gap-2 text-[var(--status-success-ink)]">
                  <dt className="font-semibold">Build Tier Discount</dt>
                  <dd className="font-mono-num font-bold">
                    -{formatMoney(quote.buildTierDiscountDisplay, currency)}
                  </dd>
                </div>
              )}
              {quote.promoDiscountDisplay > 0 && (
                <div className="flex flex-wrap justify-between gap-2 text-[var(--brand-primary-ink)]">
                  <dt className="font-semibold">Promo ({quote.appliedPromoCode})</dt>
                  <dd className="font-mono-num font-bold">
                    -{formatMoney(quote.promoDiscountDisplay, currency)}
                  </dd>
                </div>
              )}
              <div className="flex flex-wrap justify-between gap-2">
                <dt className="text-[var(--text-secondary)]">
                  Shipping ({quote.shippingQuote?.selectedMethod?.label || 'Standard'})
                </dt>
                <dd className="font-mono-num font-medium">
                  {(quote.shippingCostDisplay ?? 0) === 0
                    ? 'Free'
                    : formatMoney(quote.shippingCostDisplay ?? 0, currency)}
                </dd>
              </div>
              {quote.shippingQuote?.selectedMethod?.freeShippingThresholdDisplay &&
                (quote.shippingCostDisplay ?? 0) > 0 &&
                !quote.shippingQuote.selectedMethod.isLocalPickup && (() => {
                  const threshold = quote.shippingQuote.selectedMethod.freeShippingThresholdDisplay;
                  const netMerchandise = Math.max(
                    0,
                    quote.subtotalDisplay -
                      quote.storefrontSaleSavingsDisplay -
                      quote.buildTierDiscountDisplay -
                      quote.promoDiscountDisplay
                  );
                  const remaining = Math.max(0, threshold - netMerchandise);
                  const pct = Math.min(100, Math.round((netMerchandise / threshold) * 100));
                  return (
                    <div className="pt-1">
                      <p className="text-[11px] font-medium text-[var(--status-success-ink)]">
                        {remaining > 0
                          ? `Add ${formatMoney(remaining, currency)} more to unlock free shipping`
                          : 'Free shipping unlocked!'}
                      </p>
                      <div className="mt-1 h-1.5 w-full overflow-hidden bg-[var(--bg-surface-muted)]" style={{ borderRadius: '999px' }}>
                        <div
                          className="h-full transition-all"
                          style={{ width: `${pct}%`, backgroundColor: 'var(--status-success-ink)' }}
                        />
                      </div>
                    </div>
                  );
                })()}
              <div className="flex flex-wrap justify-between gap-2 border-t border-[var(--border-hairline)] pt-2 text-base font-bold">
                <dt>Total</dt>
                <dd className="font-mono-num">{formatMoney(quote.grandTotalDisplay, currency)}</dd>
              </div>
              {quote.discountPrecedence === 'best_discount_wins' && (
                <p className="pt-1 text-[11px] text-[var(--text-secondary)]">
                  Best Discount Rule active: highest eligible tier or promo savings applied.
                </p>
              )}
            </dl>

            {!checkoutMode && (
              <>
                <button
                  type="button"
                  disabled={quoteStatus === 'error' || quoteStatus === 'loading'}
                  onClick={() => {
                    setCheckoutMode(true);
                    trackEcommerceEvent('begin_checkout', {
                      currency: currency.code,
                      value: quote.grandTotalDisplay,
                    });
                  }}
                  className="mt-4 inline-flex h-11 w-full items-center justify-center text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
                  style={{
                    backgroundColor: 'var(--brand-primary)',
                    color: 'var(--on-primary)',
                    borderRadius: 'var(--radius-button)',
                  }}
                >
                  Proceed to Checkout
                </button>
                {storeConfig.trust.enabled && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="h-3.5 w-3.5 text-[var(--status-success-ink)]" />
                      {storeConfig.trust.shortWarrantyLabel} · Bench-Tested
                    </span>
                    {onOpenPolicy && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenPolicy('return-policy');
                        }}
                        className="inline-flex min-h-[36px] items-center font-semibold text-[var(--brand-primary-ink)] hover:underline"
                      >
                        {storeConfig.trust.shortReturnLabel}
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
