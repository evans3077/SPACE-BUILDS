import test from 'node:test';
import assert from 'node:assert/strict';
import type { CurrencyConfig } from '../types';
import {
  buildActiveFilterChips,
  getCurrencyPricePresets,
  localDisplayToUsdString,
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
