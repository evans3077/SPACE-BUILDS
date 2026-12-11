import React from 'react';
import { CheckCircle2, Layers, Minus, Plus, ShieldCheck, Tag, Trash2, X } from 'lucide-react';
import type {
  CartQuoteBuildGroupInput,
  CartQuoteLineInput,
  CartQuoteResponse,
  CurrencyConfig,
  Order,
} from '../types';
import { apiRequest } from '../lib/api';
import { formatMoney } from '../lib/currency';
import { trackEcommerceEvent } from './ClientSeoAndAnalytics';

interface CartDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currency: CurrencyConfig;
  standaloneItems: CartQuoteLineInput[];
  buildGroups: CartQuoteBuildGroupInput[];
  customerToken: string | null;
  customerEmail?: string;
  customerName?: string;
  capturedReferralCode: string;
  onUpdateStandaloneQty: (sku: string, delta: number) => void;
  onRemoveBuildGroup: (index: number) => void;
  onClearCartAfterOrder: () => void;
  onViewOrderTracking: (orderNumber: string) => void;
  onOpenPolicy?: (slug: string) => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  isOpen,
  onClose,
  currency,
  standaloneItems,
  buildGroups,
  customerToken,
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
  const [promoCode, setPromoCode] = React.useState('');
  const [appliedPromoInput, setAppliedPromoInput] = React.useState('');
  const [checkoutMode, setCheckoutMode] = React.useState(false);
  const [buyerName, setBuyerName] = React.useState(customerName);
  const [buyerEmail, setBuyerEmail] = React.useState(customerEmail);
  const [shippingAddress, setShippingAddress] = React.useState('');
  const [referralCodeUsed, setReferralCodeUsed] = React.useState(capturedReferralCode);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState('');
  const [confirmedOrder, setConfirmedOrder] = React.useState<Order | null>(null);
  const [isClosing, setIsClosing] = React.useState(false);

  const handleAnimatedClose = React.useCallback(() => {
    setIsClosing(true);
    window.setTimeout(() => {
      setConfirmedOrder(null);
      setIsClosing(false);
      onClose();
    }, 210);
  }, [onClose]);

  React.useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleAnimatedClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleAnimatedClose]);

  React.useEffect(() => {
    if (customerName && !buyerName) setBuyerName(customerName);
    if (customerEmail && !buyerEmail) setBuyerEmail(customerEmail);
  }, [customerName, customerEmail, buyerName, buyerEmail]);

  React.useEffect(() => {
    if (capturedReferralCode) setReferralCodeUsed(capturedReferralCode);
  }, [capturedReferralCode]);

  React.useEffect(() => {
    if (!isOpen) return;
    let active = true;
    apiRequest<CartQuoteResponse>('/api/cart/quote', {
      method: 'POST',
      body: {
        currency: currency.code,
        standaloneItems,
        buildGroups,
        promoCode: appliedPromoInput || undefined,
      },
    })
      .then((res) => {
        if (active) setQuote(res);
      })
      .catch(() => {
        // Ignore transient quote errors
      });
    return () => {
      active = false;
    };
  }, [isOpen, currency.code, standaloneItems, buildGroups, appliedPromoInput]);

  if (!isOpen) return null;

  const hasItems =
    (quote?.standaloneLines.length || 0) > 0 || (quote?.buildResults.length || 0) > 0;

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await apiRequest<{ order: Order; quote: CartQuoteResponse }>(
        '/api/orders/checkout',
        {
          method: 'POST',
          token: customerToken,
          body: {
            customerName: buyerName,
            customerEmail: buyerEmail,
            shippingAddress,
            referralCodeUsed: referralCodeUsed.trim() || undefined,
            quoteInput: {
              currency: currency.code,
              standaloneItems,
              buildGroups,
              promoCode: appliedPromoInput || undefined,
            },
          },
        }
      );
      setConfirmedOrder(res.order);
      setCheckoutMode(false);
      trackEcommerceEvent('purchase', {
        orderNumber: res.order.orderNumber,
        currency: currency.code,
        value: res.order.grandTotalDisplay,
      });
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
        className={`flex h-full w-full max-w-lg flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl ${
          isClosing ? 'sb-drawer-out' : 'sb-drawer-in'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-bold">
              {confirmedOrder ? 'Order Confirmed' : 'Your Hardware Bag'}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Storefront sales and custom build tier discounts calculated cleanly
            </p>
          </div>
          <button
            type="button"
            onClick={handleAnimatedClose}
            className="inline-flex h-9 w-9 items-center justify-center border border-[var(--border-hairline)] transition-colors hover:border-[var(--brand-primary)]"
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
                  <span className="font-display text-base font-bold">Order Confirmed</span>
                </div>
                <p className="mt-2 text-sm text-[var(--text-primary)]">
                  Order Number:{' '}
                  <span className="font-mono-num font-bold">{confirmedOrder.orderNumber}</span>
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Total charged: {formatMoney(confirmedOrder.grandTotalDisplay, currency)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  const num = confirmedOrder.orderNumber;
                  setConfirmedOrder(null);
                  onClose();
                  onViewOrderTracking(num);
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
          ) : !hasItems ? (
            <div className="py-16 text-center">
              <p className="font-display text-base font-bold">Your bag is empty</p>
              <p className="mt-1 text-sm text-[var(--text-secondary)]">
                Launch one of the 6 primary builds or add hardware items from the catalog.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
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
                      className="inline-flex h-8 w-8 items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--status-danger-ink)]"
                      style={{ borderRadius: 'var(--radius-button)' }}
                      aria-label="Remove build bundle"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <ul className="mt-3 space-y-1.5 border-t border-[var(--border-hairline)] pt-2.5 text-xs">
                    {bGroup.lines.map((line, lIdx) => (
                      <li key={`${line.sku}-${lIdx}`} className="flex items-center justify-between gap-2">
                        <span className="min-w-0 truncate text-[var(--text-primary)]">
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

                  <div className="mt-3 flex items-center justify-between border-t border-[var(--border-hairline)] pt-2 text-xs">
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
                      className="flex items-center justify-between gap-3 border border-[var(--border-hairline)] p-3"
                      style={{ borderRadius: 'var(--radius-card)' }}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{line.name}</p>
                        <p className="font-mono-num text-xs text-[var(--text-secondary)]">
                          {formatMoney(line.unitDisplay, currency)} each
                          {line.saleSavingsDisplay > 0 && (
                            <span className="ml-2 text-[var(--status-sale-ink)]">
                              (Saved {formatMoney(line.saleSavingsDisplay, currency)} on Sale)
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onUpdateStandaloneQty(line.sku, -1)}
                          className="inline-flex h-8 w-8 items-center justify-center border border-[var(--border-hairline)]"
                          style={{ borderRadius: 'var(--radius-button)' }}
                          aria-label={`Decrease ${line.name} quantity`}
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="font-mono-num w-6 text-center text-xs font-bold">
                          {line.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => onUpdateStandaloneQty(line.sku, 1)}
                          className="inline-flex h-8 w-8 items-center justify-center border border-[var(--border-hairline)]"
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
                  Promo Code (try SPACEMEMBER5)
                </label>
                <div className="mt-2 flex gap-2">
                  <input
                    id="bag-promo-code"
                    type="text"
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value)}
                    placeholder="SPACEMEMBER5"
                    className="h-9 flex-1 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                  {appliedPromoInput ? (
                    <button
                      type="button"
                      onClick={() => {
                        setPromoCode('');
                        setAppliedPromoInput('');
                      }}
                      className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--status-danger-ink)] hover:text-[var(--status-danger-ink)]"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    >
                      Clear
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setAppliedPromoInput(promoCode.trim())}
                    className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold hover:border-[var(--brand-primary)]"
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
                <form onSubmit={handleCheckout} className="space-y-3 border border-[var(--brand-primary)] bg-[var(--bg-surface-muted)] p-4" style={{ borderRadius: 'var(--radius-card)' }}>
                  <h3 className="font-display text-sm font-bold">Express Delivery Details</h3>
                  <div>
                    <label htmlFor="co-name" className="block text-xs font-semibold">Full Name</label>
                    <input
                      id="co-name"
                      type="text"
                      required
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    />
                  </div>
                  <div>
                    <label htmlFor="co-email" className="block text-xs font-semibold">Email Address</label>
                    <input
                      id="co-email"
                      type="email"
                      required
                      value={buyerEmail}
                      onChange={(e) => setBuyerEmail(e.target.value)}
                      className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    />
                  </div>
                  <div>
                    <label htmlFor="co-address" className="block text-xs font-semibold">Shipping Address</label>
                    <input
                      id="co-address"
                      type="text"
                      required
                      value={shippingAddress}
                      onChange={(e) => setShippingAddress(e.target.value)}
                      placeholder="Suite / Street, City, Country"
                      className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    />
                  </div>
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
                  {error && <p className="text-xs font-semibold text-[var(--status-danger-ink)]">{error}</p>}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex h-11 w-full items-center justify-center gap-2 text-sm font-semibold"
                    style={{
                      backgroundColor: 'var(--brand-primary)',
                      color: 'var(--on-primary)',
                      borderRadius: 'var(--radius-button)',
                    }}
                  >
                    <ShieldCheck className="h-4 w-4" />
                    {submitting ? 'Placing Order...' : `Confirm Order (${formatMoney(quote?.grandTotalDisplay || 0, currency)})`}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        {/* Footer Totals */}
        {quote && hasItems && !confirmedOrder && (
          <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-5">
            <dl className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-[var(--text-secondary)]">Hardware Subtotal</dt>
                <dd className="font-mono-num font-medium">{formatMoney(quote.subtotalDisplay, currency)}</dd>
              </div>
              {quote.storefrontSaleSavingsDisplay > 0 && (
                <div className="flex justify-between text-[var(--status-sale-ink)]">
                  <dt className="font-semibold">Storefront Sale Savings</dt>
                  <dd className="font-mono-num font-bold">
                    -{formatMoney(quote.storefrontSaleSavingsDisplay, currency)}
                  </dd>
                </div>
              )}
              {quote.buildTierDiscountDisplay > 0 && (
                <div className="flex justify-between text-[var(--status-success-ink)]">
                  <dt className="font-semibold">Build Tier Discount</dt>
                  <dd className="font-mono-num font-bold">
                    -{formatMoney(quote.buildTierDiscountDisplay, currency)}
                  </dd>
                </div>
              )}
              {quote.promoDiscountDisplay > 0 && (
                <div className="flex justify-between text-[var(--brand-primary-ink)]">
                  <dt className="font-semibold">Promo ({quote.appliedPromoCode})</dt>
                  <dd className="font-mono-num font-bold">
                    -{formatMoney(quote.promoDiscountDisplay, currency)}
                  </dd>
                </div>
              )}
              <div className="flex justify-between border-t border-[var(--border-hairline)] pt-2 text-base font-bold">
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
                  onClick={() => {
                    setCheckoutMode(true);
                    trackEcommerceEvent('begin_checkout', {
                      currency: currency.code,
                      value: quote.grandTotalDisplay,
                    });
                  }}
                  className="mt-4 inline-flex h-11 w-full items-center justify-center text-sm font-semibold"
                  style={{
                    backgroundColor: 'var(--brand-primary)',
                    color: 'var(--on-primary)',
                    borderRadius: 'var(--radius-button)',
                  }}
                >
                  Proceed to Checkout
                </button>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-[var(--status-success-ink)]" />
                    3-Year Warranty · Bench-Tested
                  </span>
                  {onOpenPolicy && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenPolicy('return-policy');
                      }}
                      className="font-semibold text-[var(--brand-primary-ink)] hover:underline"
                    >
                      30-Day Return Policy
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
