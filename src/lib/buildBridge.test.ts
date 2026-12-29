import test from 'node:test';
import assert from 'node:assert/strict';
import type { CustomBuild, Product } from '../types';
import {
  applyProductToBuildDraft,
  applyProductToSavedBuild,
  resolveProductBuilds,
} from './buildBridge';
import { computeMonthlyBuildCounts, formatAuthorDisplayName } from '../../server/community';

const makeProduct = (overrides: Partial<Product>): Product => ({
  id: 'prod-1',
  sku: 'SKU-1',
  slug: 'sku-1',
  name: 'Test Hardware Item',
  brand: 'Dell',
  category: 'Monitors & Displays',
  categorySlug: 'monitors-displays',
  subcategory: 'Creator Monitors',
  swapGroup: 'monitor_display',
  builds: ['AI Workforce', "Developer's Dream"],
  isDefaultBuildItem: true,
  priceUsd: 699,
  priceGbp: 549,
  priceKes: 90000,
  stockQty: 10,
  keySpecs: ['27-inch 4K'],
  relatedAddOnSkus: [],
  seo: { title: 'Test Item', description: 'Desc', keywords: 'test', canonicalPath: '/products/sku-1' },
  geoSummary: 'Summary',
  aeoFaqs: [],
  isActive: true,
  ...overrides,
});

const aiBuild: CustomBuild = {
  id: 'b-ai',
  slug: 'ai-workforce',
  name: 'AI Workforce',
  personaTag: 'Local LLMs',
  placementTier: 'primary_hero',
  displayOrder: 1,
  heroHeadline: 'Run Local LLMs',
  heroSubcopy: 'Subcopy',
  highlightSpecs: ['24GB VRAM'],
  heroImageKey: 'ai-workforce',
  isActive: true,
  slots: [
    {
      id: 'slot-pc',
      roleLabel: 'Core AI Workstation',
      topologyZone: 'compute',
      swapGroup: 'workstation_desktop',
      defaultSku: 'PC-1',
      allowedSwapGroups: ['workstation_desktop'],
      allowMultiUnit: false,
      maxQty: 1,
      isRequired: true,
      displayOrder: 1,
    },
    {
      id: 'slot-mon',
      roleLabel: 'Workstation 4K Display',
      topologyZone: 'display',
      swapGroup: 'monitor_display',
      defaultSku: 'MON-DEFAULT',
      allowedSwapGroups: ['monitor_display'],
      allowMultiUnit: true,
      maxQty: 4,
      isRequired: false,
      displayOrder: 2,
    },
  ],
  discountTiers: [
    { id: 't1', label: 'Full Stack', minCompletionPercent: 100, discountPercent: 10, isActive: true },
  ],
  seo: { title: 'AI', description: 'AI', keywords: 'ai', canonicalPath: '/builds/ai-workforce' },
  geoSummary: 'AI summary',
  aeoFaqs: [],
};

const devBuild: CustomBuild = {
  ...aiBuild,
  id: 'b-dev',
  slug: 'developers-dream',
  name: "Developer's Dream",
  displayOrder: 2,
  slots: [
    {
      id: 'slot-laptop',
      roleLabel: 'Engineering Laptop',
      topologyZone: 'compute',
      swapGroup: 'laptop_workstation',
      defaultSku: 'LAP-1',
      allowedSwapGroups: ['laptop_workstation'],
      allowMultiUnit: false,
      maxQty: 1,
      isRequired: true,
      displayOrder: 1,
    },
    {
      id: 'slot-mon-dev',
      roleLabel: 'Primary Display',
      topologyZone: 'display',
      swapGroup: 'monitor_display',
      defaultSku: 'MON-DEFAULT',
      allowedSwapGroups: ['monitor_display'],
      allowMultiUnit: true,
      maxQty: 4,
      isRequired: false,
      displayOrder: 2,
    },
  ],
};

test('resolveProductBuilds prioritizes default_slot then compatible_swap and preserves tier discount', () => {
  const monitorSwap = makeProduct({
    sku: 'MON-DEFAULT',
    builds: ["Developer's Dream"],
    swapGroup: 'monitor_display',
  });

  const matches = resolveProductBuilds(monitorSwap, [aiBuild, devBuild]);
  assert.equal(matches.length, 2);
  assert.equal(matches[0].build.slug, 'developers-dream');
  assert.equal(matches[0].matchType, 'default_slot');
  assert.equal(matches[0].maxDiscountPercent, 10);
  assert.equal(matches[1].build.slug, 'ai-workforce');
  assert.equal(matches[1].matchType, 'default_slot');
});

test('applyProductToBuildDraft swaps matching swapGroup slot cleanly without touching other slots', () => {
  const altMonitor = makeProduct({
    sku: 'MON-OLED',
    swapGroup: 'monitor_display',
    builds: ['AI Workforce'],
  });

  const result = applyProductToBuildDraft({
    build: aiBuild,
    product: altMonitor,
    currentSlotStates: [
      { slotId: 'slot-pc', sku: 'PC-1', qty: 1, included: true },
      { slotId: 'slot-mon', sku: 'MON-DEFAULT', qty: 2, included: false },
    ],
    currentExtraItems: [{ sku: 'EXTRA-1', qty: 1 }],
  });

  assert.equal(result.appliedAction, 'swapped_slot');
  assert.equal(result.targetSlotLabel, 'Workstation 4K Display');
  assert.equal(result.nextSlotStates[0].sku, 'PC-1');
  assert.equal(result.nextSlotStates[1].sku, 'MON-OLED');
  assert.equal(result.nextSlotStates[1].included, true);
  assert.equal(result.nextSlotStates[1].qty, 2);
  assert.equal(result.nextExtraItems.length, 1);
});

test('applyProductToBuildDraft adds non-slot listed gear to extraItems once without duplicating', () => {
  const armAddon = makeProduct({
    sku: 'ARM-1',
    swapGroup: 'desk_arm',
    builds: ['AI Workforce'],
  });

  const first = applyProductToBuildDraft({
    build: aiBuild,
    product: armAddon,
    currentSlotStates: [
      { slotId: 'slot-pc', sku: 'PC-1', qty: 1, included: true },
      { slotId: 'slot-mon', sku: 'MON-DEFAULT', qty: 1, included: true },
    ],
    currentExtraItems: [],
  });

  assert.equal(first.appliedAction, 'added_extra');
  assert.deepEqual(first.nextExtraItems, [{ sku: 'ARM-1', qty: 1 }]);

  const second = applyProductToBuildDraft({
    build: aiBuild,
    product: armAddon,
    currentSlotStates: first.nextSlotStates,
    currentExtraItems: first.nextExtraItems,
  });

  assert.equal(second.nextExtraItems.length, 1);
});

test('applyProductToSavedBuild enforces strict category lock and fills compatible slot cleanly', () => {
  const baseSaved = {
    id: 'saved-1',
    buildSlug: 'ai-workforce',
    customName: 'My AI Rig',
    items: [{ slotId: 'slot-pc', sku: 'PC-1', qty: 1, included: true }],
    extraSkus: [],
    shareToken: 'tok-1',
    updatedAt: '2026-12-01T00:00:00Z',
  };

  const compatibleMonitor = makeProduct({
    sku: 'MON-NEW',
    swapGroup: 'monitor_display',
    builds: ['AI Workforce'],
  });

  const ok = applyProductToSavedBuild({
    savedBuild: baseSaved,
    build: aiBuild,
    product: compatibleMonitor,
    nowIso: '2026-12-10T00:00:00Z',
  });

  assert.equal(ok.appliedAction, 'swapped_slot');
  assert.equal(ok.nextSavedBuild.items.length, 2);
  assert.equal(ok.nextSavedBuild.items[1].sku, 'MON-NEW');
  assert.equal(ok.nextSavedBuild.items[1].included, true);

  const incompatiblePhone = makeProduct({
    sku: 'MOB-1',
    swapGroup: 'mobile_phone',
    builds: ['Mobile & Phone Ecosystem'],
  });

  const blocked = applyProductToSavedBuild({
    savedBuild: baseSaved,
    build: aiBuild,
    product: incompatiblePhone,
  });

  assert.equal(blocked.appliedAction, 'not_compatible');
  assert.equal(blocked.nextSavedBuild.items.length, 1);
});

test('computeMonthlyBuildCounts counts orders from last 30 days once per build per order', () => {
  const nowMs = Date.parse('2026-12-11T12:00:00Z');
  const counts = computeMonthlyBuildCounts(
    [aiBuild, devBuild],
    [
      {
        orderNumber: 'SB-1',
        customerEmail: 'a@example.com',
        customerName: 'A',
        shippingAddress: '123',
        currencyCode: 'USD',
        subtotalDisplay: 100,
        storefrontSaleSavingsDisplay: 0,
        buildTierDiscountDisplay: 10,
        promoDiscountDisplay: 0,
        grandTotalDisplay: 90,
        status: 'Confirmed',
        buildSlugs: ['ai-workforce'],
        itemsSummary: [
          { sku: 'PC-1', name: 'PC', qty: 1, buildName: 'Custom Lab', unitDisplay: 100 },
          { sku: 'MON-DEFAULT', name: 'Mon', qty: 1, buildName: 'Custom Lab', unitDisplay: 50 },
        ],
        trackingEvents: [],
        createdAt: '2026-12-05T12:00:00Z',
      },
      {
        orderNumber: 'SB-2-OLD',
        customerEmail: 'b@example.com',
        customerName: 'B',
        shippingAddress: '123',
        currencyCode: 'USD',
        subtotalDisplay: 100,
        storefrontSaleSavingsDisplay: 0,
        buildTierDiscountDisplay: 10,
        promoDiscountDisplay: 0,
        grandTotalDisplay: 90,
        status: 'Delivered',
        buildSlugs: ['ai-workforce'],
        itemsSummary: [],
        trackingEvents: [],
        createdAt: '2026-10-01T12:00:00Z',
      },
    ],
    nowMs
  );

  assert.equal(counts['ai-workforce'], 29);
  assert.equal(counts['developers-dream'], 42);
  assert.equal(formatAuthorDisplayName('Alex Rivera'), 'Alex R.');
});

test('computeMonthlyBuildCounts gracefully handles missing or non-array orders', () => {
  const fromUndefined = computeMonthlyBuildCounts([aiBuild], undefined as unknown as []);
  assert.equal(fromUndefined['ai-workforce'], 28);

  const fromNull = computeMonthlyBuildCounts([aiBuild], null as unknown as []);
  assert.equal(fromNull['ai-workforce'], 28);

  const fromObject = computeMonthlyBuildCounts([aiBuild], {} as unknown as []);
  assert.equal(fromObject['ai-workforce'], 28);
});
