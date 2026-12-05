import React from 'react';
import { ArrowLeft, CheckCircle2, FileText, PackageCheck, Search } from 'lucide-react';
import type { CurrencyConfig, LegalDocument, Order } from '../types';
import { apiRequest } from '../lib/api';
import { formatMoney } from '../lib/currency';

interface PolicyViewProps {
  slug: string;
  onBackHome: () => void;
}

export const PolicyView: React.FC<PolicyViewProps> = ({ slug, onBackHome }) => {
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

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={onBackHome}
        className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Storefront
      </button>

      {error && (
        <div className="border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-600" style={{ borderRadius: 'var(--radius-card)' }}>
          {error}
        </div>
      )}

      {policy && (
        <article
          className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-10"
          style={{ borderRadius: 'var(--radius-card)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[var(--brand-primary)]">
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
}

export const OrderTrackView: React.FC<OrderTrackViewProps> = ({
  currencies,
  initialOrderNumber = 'SB-2026-1042',
}) => {
  const [orderNumber, setOrderNumber] = React.useState(initialOrderNumber);
  const [email, setEmail] = React.useState('');
  const [order, setOrder] = React.useState<Order | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');

  const handleLookup = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!orderNumber.trim()) return;
    setLoading(true);
    setError('');
    try {
      const q = email.trim() ? `?email=${encodeURIComponent(email.trim())}` : '';
      const res = await apiRequest<{ order: Order }>(
        `/api/orders/track/${encodeURIComponent(orderNumber.trim())}${q}`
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
    if (initialOrderNumber) {
      void handleLookup();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const orderCurrency =
    currencies.find((c) => c.code === order?.currencyCode) ||
    currencies[0] || { code: 'USD', symbol: '$', label: 'US Dollar', exchangeRateFromUsd: 1, regionHints: [], isActive: true };

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <div
        className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8"
        style={{ borderRadius: 'var(--radius-card)' }}
      >
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--brand-primary)]">
          <PackageCheck className="h-4 w-4" />
          <span>Real-Time Order &amp; Build Fulfillment Tracker</span>
        </div>
        <h1 className="font-display mt-2 text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
          Track Your Space Builds Order
        </h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          Enter your order number (for example, <span className="font-mono-num font-semibold text-[var(--text-primary)]">SB-2026-1042</span>) to view build bench verification and dispatch milestones.
        </p>

        <form onSubmit={handleLookup} className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-5">
            <label htmlFor="track-order-num" className="block text-xs font-semibold text-[var(--text-primary)]">
              Order Number
            </label>
            <input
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
              Order Email (Optional verification)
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
          <p className="mt-4 text-sm font-medium text-red-600">{error}</p>
        )}

        {order && (
          <div className="mt-8 border-t border-[var(--border-hairline)] pt-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Order #{order.orderNumber} · Status: {order.status}
                </p>
                <h2 className="font-display mt-1 text-xl font-bold text-[var(--text-primary)]">
                  {order.customerName}
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Shipping to: {order.shippingAddress}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-[var(--text-secondary)]">Total Paid</p>
                <p className="font-mono-num text-xl font-bold text-[var(--text-primary)]">
                  {formatMoney(order.grandTotalDisplay, orderCurrency)}
                </p>
              </div>
            </div>

            {/* Timeline */}
            <ol className="mt-6 space-y-4">
              {order.trackingEvents.map((ev, index) => (
                <li
                  key={`${ev.statusLabel}-${index}`}
                  className="flex gap-3 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-4"
                  style={{ borderRadius: 'var(--radius-card)' }}
                >
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--brand-primary)]" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-[var(--text-primary)]">{ev.statusLabel}</p>
                      <span className="font-mono-num text-xs text-[var(--text-secondary)]">
                        {new Date(ev.timestamp).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs font-medium text-[var(--brand-primary)]">{ev.location}</p>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">{ev.note}</p>
                  </div>
                </li>
              ))}
            </ol>

            {/* Items */}
            <div className="mt-6">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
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
                        <p className="text-xs text-[var(--brand-primary)]">Build: {item.buildName}</p>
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
