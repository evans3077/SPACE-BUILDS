import test from 'node:test';
import assert from 'node:assert/strict';
import type { CurrencyConfig } from '../types';
import {
  buildActiveFilterChips,
  getCurrencyPricePresets,
  localDisplayToUsdString,
  parseBrandFilterList,
  serializeBrandFilterParam,
  shouldAutoCollapseSidebarOnScroll,
  toggleBrandSelection,
  usdStringToLocalDisplay,
} from './catalogFilters';

const USD: CurrencyConfig = {
  code: 'USD',
  symbol: '$',
  label: 'US Dollar',
  exchangeRateFromUsd: 1,
  isActive: true,
  regionHints: ['US'],
};

const GBP: CurrencyConfig = {
  code: 'GBP',
  symbol: '£',
  label: 'British Pound',
  exchangeRateFromUsd: 0.79,
  isActive: true,
  regionHints: ['GB'],
};

const KES: CurrencyConfig = {
  code: 'KES',
  symbol: 'KES ',
  label: 'Kenyan Shilling',
  exchangeRateFromUsd: 129,
  isActive: true,
  regionHints: ['KE'],
};

test('getCurrencyPricePresets formats price brackets in active USD, GBP, and KES currencies', () => {
  const usdPresets = getCurrencyPricePresets(USD);
  assert.equal(usdPresets.length, 4);
  assert.equal(usdPresets[0]?.label, 'Under $250');
  assert.equal(usdPresets[1]?.label, '$250 – $750');
  assert.equal(usdPresets[3]?.label, '$1,500+');

  const gbpPresets = getCurrencyPricePresets(GBP);
  assert.ok(gbpPresets[0]?.label.startsWith('Under £'));
  assert.equal(gbpPresets[0]?.maxUsd, '250');

  const kesPresets = getCurrencyPricePresets(KES);
  assert.ok(kesPresets[0]?.label.includes('KES'));
  assert.equal(kesPresets[2]?.minUsd, '750');
  assert.equal(kesPresets[2]?.maxUsd, '1500');
});

test('localDisplayToUsdString and usdStringToLocalDisplay round-trip across currencies safely', () => {
  const localGbp = usdStringToLocalDisplay('1000', GBP);
  assert.equal(localGbp, '790');
  assert.equal(localDisplayToUsdString(localGbp, GBP), '1000');

  const localKes = usdStringToLocalDisplay('200', KES);
  assert.equal(localKes, '25800');
  assert.equal(localDisplayToUsdString(localKes, KES), '200');

  assert.equal(localDisplayToUsdString('-15', USD), '');
  assert.equal(usdStringToLocalDisplay('abc', USD), '');
});

test('buildActiveFilterChips emits concise removable chip descriptors including multi-currency price bounds', () => {
  const chips = buildActiveFilterChips({
    categoryName: 'Monitors & Displays',
    buildName: 'AI Workforce',
    brand: 'Dell',
    minPriceUsd: '250',
    maxPriceUsd: '750',
    dealsOnly: true,
    inStockOnly: true,
    currency: GBP,
  });

  assert.deepEqual(
    chips.map((c) => c.field),
    ['category', 'build', 'brand', 'price', 'deals', 'inStock']
  );
  assert.ok(chips.find((c) => c.field === 'price')?.label.includes('£'));
});

test('shouldAutoCollapseSidebarOnScroll keeps sidebar open on load and collapses cleanly on downward catalog scroll', () => {
  const base = {
    scrollY: 120,
    prevScrollY: 0,
    splitTopViewport: 190,
    stickyPinTopPx: 124,
    isStandalonePage: true,
    isDesktopViewport: true,
    sidebarOpen: true,
    manualLock: false,
  };

  // Near top of /shop: stays open on initial arrival
  assert.equal(shouldAutoCollapseSidebarOnScroll(base), false);

  // Scrolled downward past /shop catalog header: collapses
  assert.equal(
    shouldAutoCollapseSidebarOnScroll({
      ...base,
      scrollY: 230,
      prevScrollY: 180,
      splitTopViewport: 80,
    }),
    true
  );

  // Scrolling upward does not trigger auto-collapse
  assert.equal(
    shouldAutoCollapseSidebarOnScroll({
      ...base,
      scrollY: 230,
      prevScrollY: 280,
      splitTopViewport: 80,
    }),
    false
  );

  // Manual user click lock prevents surprise scroll auto-collapse
  assert.equal(
    shouldAutoCollapseSidebarOnScroll({
      ...base,
      scrollY: 360,
      prevScrollY: 260,
      splitTopViewport: -40,
      manualLock: true,
    }),
    false
  );

  // Home page: stays open while user first arrives at Hardware Catalog, collapses deeper down
  assert.equal(
    shouldAutoCollapseSidebarOnScroll({
      ...base,
      isStandalonePage: false,
      scrollY: 980,
      prevScrollY: 880,
      splitTopViewport: 200,
    }),
    false
  );
  assert.equal(
    shouldAutoCollapseSidebarOnScroll({
      ...base,
      isStandalonePage: false,
      scrollY: 1300,
      prevScrollY: 1200,
      splitTopViewport: -20,
    }),
    true
  );

  // Mobile viewports (< lg) ignore desktop sidebar auto-collapse
  assert.equal(
    shouldAutoCollapseSidebarOnScroll({
      ...base,
      isDesktopViewport: false,
      scrollY: 400,
      prevScrollY: 250,
      splitTopViewport: -50,
    }),
    false
  );
});

test('multi-brand helpers parse, toggle, serialize, and emit individual removable brand chips', () => {
  assert.deepEqual(parseBrandFilterList('Dell, Apple , dell, '), ['Dell', 'Apple']);
  assert.deepEqual(parseBrandFilterList(['Apple', 'Dell,Logitech']), ['Apple', 'Dell', 'Logitech']);
  assert.deepEqual(parseBrandFilterList(null), []);

  let selected = toggleBrandSelection([], 'Dell');
  selected = toggleBrandSelection(selected, 'Apple');
  assert.deepEqual(selected, ['Dell', 'Apple']);
  assert.equal(serializeBrandFilterParam(selected), 'Dell,Apple');

  selected = toggleBrandSelection(selected, 'dell');
  assert.deepEqual(selected, ['Apple']);

  const chips = buildActiveFilterChips({
    brands: ['Dell', 'Apple'],
    currency: USD,
  });
  assert.deepEqual(
    chips.map((c) => ({ id: c.id, field: c.field, value: c.value, label: c.label })),
    [
      { id: 'brand:dell', field: 'brand', value: 'Dell', label: 'Dell' },
      { id: 'brand:apple', field: 'brand', value: 'Apple', label: 'Apple' },
    ]
  );
});

