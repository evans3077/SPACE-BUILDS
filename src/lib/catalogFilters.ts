import type { CurrencyConfig } from '../types';
import { formatMoney } from './currency';

export interface PriceRangePreset {
  id: string;
  label: string;
  minUsd: string;
  maxUsd: string;
}

export interface ActiveFilterChip {
  id: string;
  field:
    | 'category'
    | 'subcategory'
    | 'build'
    | 'brand'
    | 'spec'
    | 'price'
    | 'deals'
    | 'inStock'
    | 'search';
  label: string;
  value?: string;
}

export interface CatalogFilterChipInput {
  categoryName?: string;
  subcategory?: string;
  buildName?: string;
  brand?: string;
  brands?: string[];
  spec?: string;
  minPriceUsd?: string;
  maxPriceUsd?: string;
  dealsOnly?: boolean;
  inStockOnly?: boolean;
  search?: string;
  currency: CurrencyConfig;
}

export function parseBrandFilterList(raw?: string | string[] | null): string[] {
  if (!raw) return [];
  const entries = Array.isArray(raw) ? raw : [raw];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const entry of entries) {
    for (const part of String(entry).split(',')) {
      const clean = part.trim();
      if (!clean) continue;
      const lower = clean.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        result.push(clean);
      }
    }
  }
  return result;
}

export function toggleBrandSelection(selectedBrands: string[], brand: string): string[] {
  const clean = brand.trim();
  if (!clean) return selectedBrands;
  const lower = clean.toLowerCase();
  const exists = selectedBrands.some((b) => b.toLowerCase() === lower);
  if (exists) {
    return selectedBrands.filter((b) => b.toLowerCase() !== lower);
  }
  return [...selectedBrands, clean];
}

export function serializeBrandFilterParam(selectedBrands: string[]): string {
  return parseBrandFilterList(selectedBrands).join(',');
}

const SIDEBAR_PREF_KEY = 'spacebuilds.catalogSidebarOpen';

function roundDisplayPrice(usdAmount: number, currency: CurrencyConfig): number {
  const rate = currency.exchangeRateFromUsd > 0 ? currency.exchangeRateFromUsd : 1;
  const converted = usdAmount * rate;
  if (currency.code === 'KES') {
    return Math.round(converted / 500) * 500;
  }
  return Math.round(converted);
}

function formatWholeCurrency(amount: number, currency: CurrencyConfig): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency.code,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return formatMoney(amount, currency);
  }
}

export function getCurrencyPricePresets(currency: CurrencyConfig): PriceRangePreset[] {
  const p250 = formatWholeCurrency(roundDisplayPrice(250, currency), currency);
  const p750 = formatWholeCurrency(roundDisplayPrice(750, currency), currency);
  const p1500 = formatWholeCurrency(roundDisplayPrice(1500, currency), currency);

  return [
    {
      id: 'under-250',
      label: `Under ${p250}`,
      minUsd: '',
      maxUsd: '250',
    },
    {
      id: '250-750',
      label: `${p250} – ${p750}`,
      minUsd: '250',
      maxUsd: '750',
    },
    {
      id: '750-1500',
      label: `${p750} – ${p1500}`,
      minUsd: '750',
      maxUsd: '1500',
    },
    {
      id: 'over-1500',
      label: `${p1500}+`,
      minUsd: '1500',
      maxUsd: '',
    },
  ];
}

export function usdStringToLocalDisplay(usdStr: string, currency: CurrencyConfig): string {
  const trimmed = usdStr.trim();
  if (!trimmed) return '';
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num <= 0) return '';
  const rate = currency.exchangeRateFromUsd > 0 ? currency.exchangeRateFromUsd : 1;
  return String(Math.round(num * rate));
}

export function localDisplayToUsdString(localStr: string, currency: CurrencyConfig): string {
  const trimmed = localStr.trim();
  if (!trimmed) return '';
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num <= 0) return '';
  const rate = currency.exchangeRateFromUsd > 0 ? currency.exchangeRateFromUsd : 1;
  const usd = num / rate;
  return String(Math.round(usd * 100) / 100);
}

export function buildActiveFilterChips(input: CatalogFilterChipInput): ActiveFilterChip[] {
  const chips: ActiveFilterChip[] = [];

  if (input.categoryName) {
    chips.push({ id: 'category', field: 'category', label: input.categoryName });
  }
  if (input.subcategory) {
    chips.push({ id: 'subcategory', field: 'subcategory', label: input.subcategory });
  }
  if (input.buildName) {
    chips.push({ id: 'build', field: 'build', label: input.buildName });
  }
  const brandList = parseBrandFilterList(
    input.brands && input.brands.length > 0 ? input.brands : input.brand
  );
  for (const b of brandList) {
    chips.push({ id: `brand:${b.toLowerCase()}`, field: 'brand', value: b, label: b });
  }
  if (input.spec) {
    chips.push({ id: 'spec', field: 'spec', label: input.spec });
  }

  const minVal = input.minPriceUsd?.trim() ? Number(input.minPriceUsd) : undefined;
  const maxVal = input.maxPriceUsd?.trim() ? Number(input.maxPriceUsd) : undefined;
  const hasMin = typeof minVal === 'number' && Number.isFinite(minVal) && minVal > 0;
  const hasMax = typeof maxVal === 'number' && Number.isFinite(maxVal) && maxVal > 0;

  if (hasMin || hasMax) {
    const minFormatted = hasMin ? formatWholeCurrency(roundDisplayPrice(minVal!, input.currency), input.currency) : '';
    const maxFormatted = hasMax ? formatWholeCurrency(roundDisplayPrice(maxVal!, input.currency), input.currency) : '';
    const priceLabel =
      hasMin && hasMax
        ? `${minFormatted} – ${maxFormatted}`
        : hasMin
          ? `${minFormatted}+`
          : `Under ${maxFormatted}`;
    chips.push({ id: 'price', field: 'price', label: priceLabel });
  }

  if (input.dealsOnly) {
    chips.push({ id: 'deals', field: 'deals', label: 'Storefront Deals' });
  }
  if (input.inStockOnly) {
    chips.push({ id: 'inStock', field: 'inStock', label: 'In Stock Only' });
  }
  if (input.search?.trim()) {
    chips.push({ id: 'search', field: 'search', label: `"${input.search.trim()}"` });
  }

  return chips;
}

export function readDesktopSidebarPreference(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(SIDEBAR_PREF_KEY);
    if (raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function writeDesktopSidebarPreference(open: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SIDEBAR_PREF_KEY, open ? 'true' : 'false');
  } catch {
    // ignore storage errors in restricted contexts
  }
}

export interface SidebarScrollCollapseInput {
  scrollY: number;
  prevScrollY: number;
  splitTopViewport: number;
  stickyPinTopPx: number;
  isStandalonePage: boolean;
  isDesktopViewport: boolean;
  sidebarOpen: boolean;
  manualLock: boolean;
}

/**
 * Collapses the desktop catalog filter sidebar automatically once the user scrolls
 * downward into the product grid, while leaving it visible on first load (and upon
 * arriving at the catalog section on the home page). Manual user clicks lock out
 * surprise auto-collapses during that page visit.
 */
export function shouldAutoCollapseSidebarOnScroll(input: SidebarScrollCollapseInput): boolean {
  if (!input.isDesktopViewport || !input.sidebarOpen || input.manualLock) {
    return false;
  }

  // Only trigger when actively scrolling downward
  if (input.scrollY <= input.prevScrollY) {
    return false;
  }

  if (input.isStandalonePage) {
    return input.scrollY >= 200 && input.splitTopViewport <= input.stickyPinTopPx + 24;
  }

  // Home page: wait until user scrolls past catalog header and 120px beyond sticky pin
  return input.splitTopViewport <= input.stickyPinTopPx - 120;
}

