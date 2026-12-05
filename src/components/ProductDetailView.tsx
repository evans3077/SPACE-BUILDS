import React from 'react';
import { ArrowLeft, CheckCircle2, ChevronDown, ChevronUp, Plus, Sparkles } from 'lucide-react';
import type { CurrencyConfig, Product } from '../types';
import { apiRequest } from '../lib/api';
import { formatMoney, getDisplayProductPrices } from '../lib/currency';
import { HardwareVisual } from './HardwareVisual';

interface ProductDetailViewProps {
  slug: string;
  currency: CurrencyConfig;
  onBackToShop: () => void;
  onOpenProduct: (slug: string) => void;
  onAddStandaloneItem: (product: Product) => void;
  onLaunchBuildByName: (buildName: string) => void;
}

export const ProductDetailView: React.FC<ProductDetailViewProps> = ({
  slug,
  currency,
  onBackToShop,
  onOpenProduct,
  onAddStandaloneItem,
  onLaunchBuildByName,
}) => {
  const [product, setProduct] = React.useState<Product | null>(null);
  const [relatedProducts, setRelatedProducts] = React.useState<Product[]>([]);
  const [openFaqIdx, setOpenFaqIdx] = React.useState<number | null>(0);
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    let active = true;
    setError('');
    apiRequest<{ product: Product; relatedProducts: Product[] }>(
      `/api/catalog/products/${encodeURIComponent(slug)}`
    )
      .then((res) => {
        if (!active) return;
        setProduct(res.product);
        setRelatedProducts(res.relatedProducts);
      })
      .catch((err) => {
        if (active) setError((err as Error).message);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  if (error) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onBackToShop}
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--brand-primary)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Catalog
        </button>
        <p className="mt-4 text-sm text-red-600">{error}</p>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 text-sm text-[var(--text-secondary)]">
        Loading product specifications...
      </div>
    );
  }

  const prices = getDisplayProductPrices(product, currency);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={onBackToShop}
        className="mb-6 inline-flex items-center gap-2 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Hardware Catalog
      </button>

      {/* Main Product Card */}
      <div
        className="grid grid-cols-1 gap-8 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8 lg:grid-cols-12"
        style={{ borderRadius: 'var(--radius-card)' }}
      >
        <div className="lg:sticky lg:top-20 lg:col-span-5 lg:self-start">
          <HardwareVisual
            swapGroup={product.swapGroup}
            category={product.category}
            className="h-72 w-full sm:h-80"
          />
          <p className="mt-3 text-xs text-[var(--text-secondary)]">
            SKU: <span className="font-mono-num font-semibold text-[var(--text-primary)]">{product.sku}</span> · Stock: {product.stockQty} units ready · Category Swap Group: {product.swapGroup}
          </p>
        </div>

        <div className="lg:col-span-7">
          <p className="text-xs font-semibold text-[var(--brand-primary)]">
            {product.category} · {product.subcategory} · {product.brand}
          </p>

          <h1 className="font-display mt-2 text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
            {product.name}
          </h1>

          <div className="mt-4 flex flex-wrap items-baseline gap-3">
            <span className="font-mono-num text-3xl font-bold text-[var(--text-primary)]">
              {formatMoney(prices.effective, currency)}
            </span>
            {prices.onSale && (
              <>
                <span className="font-mono-num text-base text-[var(--text-secondary)] line-through">
                  {formatMoney(prices.base, currency)}
                </span>
                <span className="text-xs font-semibold text-amber-600">
                  Storefront Sale · {product.saleBadgeText || 'Active Promotion'}
                </span>
              </>
            )}
          </div>

          <p className="mt-4 text-sm leading-relaxed text-[var(--text-secondary)]">
            {product.geoSummary}
          </p>

          {/* Key Hardware Specs */}
          <div className="mt-5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
              Verified Specifications
            </h2>
            <ul className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {product.keySpecs.map((spec) => (
                <li key={spec} className="flex items-center gap-2 text-sm text-[var(--text-primary)]">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--brand-primary)]" />
                  <span>{spec}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Primary Action */}
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={() => onAddStandaloneItem(product)}
              className="inline-flex h-12 items-center justify-center gap-2 px-6 text-sm font-semibold transition-transform active:scale-[0.98]"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--on-primary)',
                borderRadius: 'var(--radius-button)',
              }}
            >
              <Plus className="h-4 w-4" />
              Add {product.name} to Bag
            </button>

            {product.builds.length > 0 && (
              <button
                type="button"
                onClick={() => onLaunchBuildByName(product.builds[0])}
                className="inline-flex h-12 items-center justify-center gap-2 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-5 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                <Sparkles className="h-4 w-4 text-[var(--brand-primary)]" />
                Configure inside {product.builds[0]} (Tier Savings)
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Mandatory Related Add-Ons & Accessories Section */}
      <section className="mt-10" aria-labelledby="related-addons-heading">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--brand-primary)]">
              Essential Companions
            </p>
            <h2 id="related-addons-heading" className="font-display mt-1 text-xl font-bold text-[var(--text-primary)]">
              Recommended Add-Ons &amp; Compatible Accessories
            </h2>
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            Pair with extenders, input tools, sleeves, or power protection in one tap.
          </p>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {relatedProducts.map((addon) => {
            const addonPrices = getDisplayProductPrices(addon, currency);
            return (
              <div
                key={addon.sku}
                className="flex flex-col justify-between border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4"
                style={{ borderRadius: 'var(--radius-card)' }}
              >
                <div>
                  <button
                    type="button"
                    onClick={() => onOpenProduct(addon.slug)}
                    className="block w-full text-left"
                  >
                    <HardwareVisual
                      swapGroup={addon.swapGroup}
                      category={addon.category}
                      className="h-28 w-full"
                    />
                  </button>
                  <p className="mt-2.5 text-xs text-[var(--text-secondary)]">{addon.subcategory}</p>
                  <button
                    type="button"
                    onClick={() => onOpenProduct(addon.slug)}
                    className="mt-1 block text-left"
                  >
                    <h3 className="font-display line-clamp-2 text-sm font-bold text-[var(--text-primary)] hover:text-[var(--brand-primary)]">
                      {addon.name}
                    </h3>
                  </button>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3">
                  <span className="font-mono-num text-sm font-bold text-[var(--text-primary)]">
                    {formatMoney(addonPrices.effective, currency)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onAddStandaloneItem(addon)}
                    className="inline-flex h-8 items-center gap-1 px-3 text-xs font-semibold"
                    style={{
                      backgroundColor: 'var(--brand-primary)',
                      color: 'var(--on-primary)',
                      borderRadius: 'var(--radius-button)',
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* AEO FAQ Section */}
      {product.aeoFaqs.length > 0 && (
        <section className="mt-10 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6" style={{ borderRadius: 'var(--radius-card)' }}>
          <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
            Product Questions &amp; Compatibility Answers
          </h2>
          <div className="mt-4 divide-y divide-[var(--border-hairline)]">
            {product.aeoFaqs.map((faq, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div key={faq.question} className="py-3">
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-3 text-left text-sm font-semibold text-[var(--text-primary)]"
                    aria-expanded={isOpen}
                  >
                    <span>{faq.question}</span>
                    {isOpen ? <ChevronUp className="h-4 w-4 shrink-0" /> : <ChevronDown className="h-4 w-4 shrink-0" />}
                  </button>
                  {isOpen && (
                    <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
                      {faq.answer}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
