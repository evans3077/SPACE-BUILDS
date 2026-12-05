import type { CurrencyCode, CurrencyConfig, Product } from '../types';

export function detectDefaultCurrency(currencies: CurrencyConfig[]): CurrencyCode {
  try {
    const lang = (navigator.language || 'en-US').toLowerCase();
    if (lang.includes('ke')) {
      const kes = currencies.find((c) => c.code === 'KES' && c.isActive);
      if (kes) return 'KES';
    }
    if (lang.includes('gb')) {
      const gbp = currencies.find((c) => c.code === 'GBP' && c.isActive);
      if (gbp) return 'GBP';
    }
  } catch {
    // ignore
  }
  return currencies.find((c) => c.code === 'USD' && c.isActive)?.code || currencies[0]?.code || 'USD';
}

export function formatMoney(amount: number, currency: CurrencyConfig): string {
  const decimals = currency.code === 'KES' ? 0 : 2;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency.code,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(amount);
  } catch {
    return `${currency.symbol}${amount.toFixed(decimals)}`;
  }
}

export function getDisplayProductPrices(
  product: Product,
  currency: CurrencyConfig
): { base: number; effective: number; onSale: boolean } {
  let base = product.priceUsd * currency.exchangeRateFromUsd;
  if (currency.code === 'USD') base = product.priceUsd;
  else if (currency.code === 'GBP') base = product.priceGbp;
  else if (currency.code === 'KES') base = product.priceKes;

  const hasSale = typeof product.salePriceUsd === 'number' && product.salePriceUsd < product.priceUsd;
  let effective = base;
  if (hasSale && product.salePriceUsd !== undefined) {
    effective = base * (product.salePriceUsd / product.priceUsd);
  }

  const round = (v: number) => (currency.code === 'KES' ? Math.round(v) : Math.round(v * 100) / 100);
  return {
    base: round(base),
    effective: round(effective),
    onSale: hasSale,
  };
}
