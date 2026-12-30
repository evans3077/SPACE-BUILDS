import type {
  CartQuoteBuildResult,
  CartQuoteRequest,
  CartQuoteResponse,
  CurrencyConfig,
  CustomBuild,
  Product,
} from '../src/types';
import { evaluateConfiguratorRules, type ConfiguratorRuleEvaluation, type ConfiguratorSelectionItem } from '../src/lib/configuratorRules';
import { getCurrencyConfig, type SpaceBuildsDatabase } from './store';
import { quoteShippingForCart } from './shipping';

function roundMoney(value: number, currencyCode: string): number {
  if (currencyCode === 'KES') {
    return Math.round(value);
  }
  return Math.round(value * 100) / 100;
}

export function getProductPriceInCurrency(
  product: Product,
  currency: CurrencyConfig,
  useSalePrice = true
): { base: number; effective: number; saleSavings: number } {
  let base = product.priceUsd * currency.exchangeRateFromUsd;
  if (currency.code === 'USD') base = product.priceUsd;
  else if (currency.code === 'GBP') base = product.priceGbp;
  else if (currency.code === 'KES') base = product.priceKes;

  let effective = base;
  if (useSalePrice && typeof product.salePriceUsd === 'number' && product.salePriceUsd < product.priceUsd) {
    const ratio = product.salePriceUsd / product.priceUsd;
    effective = base * ratio;
  }

  base = roundMoney(base, currency.code);
  effective = roundMoney(effective, currency.code);
  const saleSavings = roundMoney(Math.max(0, base - effective), currency.code);
  return { base, effective, saleSavings };
}

export function validateStrictCategorySwap(
  db: SpaceBuildsDatabase,
  buildSlug: string,
  slotId: string,
  targetSku: string
): { valid: true; product: Product } | { valid: false; reason: string } {
  const build = db.builds.find((b) => b.slug === buildSlug && b.isActive);
  if (!build) return { valid: false, reason: 'Build not found.' };
  const slot = build.slots.find((s) => s.id === slotId);
  if (!slot) return { valid: false, reason: 'Build slot not found.' };

  const product = db.products.find((p) => p.sku === targetSku && p.isActive);
  if (!product) return { valid: false, reason: 'Target product is unavailable.' };

  if (!slot.allowedSwapGroups.includes(product.swapGroup)) {
    return {
      valid: false,
      reason: `Category lock violation: "${product.name}" (${product.subcategory}) cannot replace "${slot.roleLabel}". Swaps are strictly restricted to matching categories.`,
    };
  }

  return { valid: true, product };
}

export function validateBuildConfiguration(
  db: SpaceBuildsDatabase,
  buildSlug: string,
  items: ConfiguratorSelectionItem[]
): ConfiguratorRuleEvaluation & { build?: CustomBuild } {
  const build = db.builds.find((b) => b.slug === buildSlug && b.isActive);
  if (!build) {
    return {
      valid: false,
      violations: [
        {
          ruleId: 'build:not_found',
          code: 'REQUIRED_SLOT_MISSING',
          severity: 'error',
          message: 'Bundle configuration not found.',
          slotIds: [],
        },
      ],
    };
  }
  const productsBySku = new Map(db.products.filter((p) => p.isActive).map((p) => [p.sku, p]));
  const evaluation = evaluateConfiguratorRules(build, items, productsBySku);
  return { ...evaluation, build };
}

export function getAllowedSwapProductsForSlot(
  db: SpaceBuildsDatabase,
  build: CustomBuild,
  slotId: string
): Product[] {
  const slot = build.slots.find((s) => s.id === slotId);
  if (!slot) return [];
  return db.products.filter(
    (p) => p.isActive && slot.allowedSwapGroups.includes(p.swapGroup)
  );
}

export function calculateCartQuote(
  db: SpaceBuildsDatabase,
  input: CartQuoteRequest
): CartQuoteResponse {
  const currency = getCurrencyConfig(db, input.currency);
  const precedence = db.storeProfile.discountPrecedence || 'stack_both';
  const productBySku = new Map(db.products.filter((p) => p.isActive).map((p) => [p.sku, p]));

  const standaloneLines: CartQuoteResponse['standaloneLines'] = [];
  let totalSubtotal = 0;
  let totalStorefrontSavings = 0;
  let totalBuildTierDiscount = 0;

  for (const line of input.standaloneItems || []) {
    const product = productBySku.get(line.sku);
    const qty = Math.max(1, Math.min(20, Math.floor(line.qty || 1)));
    if (!product) continue;
    const { base, effective, saleSavings } = getProductPriceInCurrency(product, currency, true);
    const lineBase = roundMoney(base * qty, currency.code);
    const lineSaleSavings = roundMoney(saleSavings * qty, currency.code);
    const lineNet = roundMoney(effective * qty, currency.code);

    totalSubtotal = roundMoney(totalSubtotal + lineBase, currency.code);
    totalStorefrontSavings = roundMoney(totalStorefrontSavings + lineSaleSavings, currency.code);

    standaloneLines.push({
      sku: product.sku,
      name: product.name,
      qty,
      unitDisplay: effective,
      saleSavingsDisplay: lineSaleSavings,
      lineNetDisplay: lineNet,
    });
  }

  const buildResults: CartQuoteBuildResult[] = [];

  for (const group of input.buildGroups || []) {
    const build = db.builds.find((b) => b.slug === group.buildSlug && b.isActive);
    if (!build) continue;

    const lines: CartQuoteBuildResult['lines'] = [];
    const coveredSlotIds = new Set<string>();
    let buildBaseTotal = 0;
    let buildSaleSavings = 0;
    let buildAfterSaleTotal = 0;

    for (const slotItem of group.items || []) {
      const slot = build.slots.find((s) => s.id === slotItem.slotId);
      const product = productBySku.get(slotItem.sku);
      if (!slot || !product) continue;
      if (!slot.allowedSwapGroups.includes(product.swapGroup)) continue;

      const maxQty = slot.allowMultiUnit ? slot.maxQty : 1;
      const qty = Math.max(1, Math.min(maxQty, Math.floor(slotItem.qty || 1)));
      coveredSlotIds.add(slot.id);

      const { base, effective, saleSavings } = getProductPriceInCurrency(product, currency, true);
      const lineBase = roundMoney(base * qty, currency.code);
      const lineSaleSavings = roundMoney(saleSavings * qty, currency.code);
      const lineNet = roundMoney(effective * qty, currency.code);

      buildBaseTotal = roundMoney(buildBaseTotal + lineBase, currency.code);
      buildSaleSavings = roundMoney(buildSaleSavings + lineSaleSavings, currency.code);
      buildAfterSaleTotal = roundMoney(buildAfterSaleTotal + lineNet, currency.code);

      lines.push({
        slotId: slot.id,
        roleLabel: slot.roleLabel,
        sku: product.sku,
        name: product.name,
        qty,
        unitDisplay: effective,
        saleSavingsDisplay: lineSaleSavings,
        lineNetDisplay: lineNet,
        isExtra: false,
      });
    }

    const allowedGroupSet = new Set(build.slots.flatMap((s) => s.allowedSwapGroups));
    for (const extra of group.extraItems || []) {
      const product = productBySku.get(extra.sku);
      if (!product) continue;
      const isBuildCompatible =
        allowedGroupSet.has(product.swapGroup) || product.builds.includes(build.name);
      if (!isBuildCompatible) continue;

      const qty = Math.max(1, Math.min(10, Math.floor(extra.qty || 1)));
      const { base, effective, saleSavings } = getProductPriceInCurrency(product, currency, true);
      const lineBase = roundMoney(base * qty, currency.code);
      const lineSaleSavings = roundMoney(saleSavings * qty, currency.code);
      const lineNet = roundMoney(effective * qty, currency.code);

      buildBaseTotal = roundMoney(buildBaseTotal + lineBase, currency.code);
      buildSaleSavings = roundMoney(buildSaleSavings + lineSaleSavings, currency.code);
      buildAfterSaleTotal = roundMoney(buildAfterSaleTotal + lineNet, currency.code);

      lines.push({
        roleLabel: `Added ${product.subcategory}`,
        sku: product.sku,
        name: product.name,
        qty,
        unitDisplay: effective,
        saleSavingsDisplay: lineSaleSavings,
        lineNetDisplay: lineNet,
        isExtra: true,
      });
    }

    const totalSlotCount = Math.max(1, build.slots.length);
    const extraCount = (group.extraItems || []).reduce((acc, x) => acc + (x.qty > 0 ? 1 : 0), 0);
    const effectiveCompletedCount = Math.min(totalSlotCount, coveredSlotIds.size + (extraCount > 0 ? 1 : 0));
    const completionPercent = Math.round((coveredSlotIds.size / totalSlotCount) * 100);
    const tierCompletionPercent = Math.min(100, Math.round((effectiveCompletedCount / totalSlotCount) * 100));

    const activeTiers = build.discountTiers
      .filter((t) => t.isActive)
      .sort((a, b) => a.minCompletionPercent - b.minCompletionPercent);

    const matchedTier = [...activeTiers]
      .reverse()
      .find((t) => tierCompletionPercent >= t.minCompletionPercent);

    const nextTier = activeTiers.find((t) => t.minCompletionPercent > tierCompletionPercent);
    const nextTierRemainingItems = nextTier
      ? Math.max(
          1,
          Math.ceil((nextTier.minCompletionPercent / 100) * totalSlotCount) - effectiveCompletedCount
        )
      : undefined;

    let appliedTierPercent = matchedTier ? matchedTier.discountPercent : 0;
    let appliedTierLabel = matchedTier ? matchedTier.label : 'Add items to unlock build savings';

    let effectiveBuildSaleSavings = buildSaleSavings;
    let buildTierDiscount = 0;

    if (precedence === 'best_discount_wins') {
      const tierOnBase = roundMoney(buildBaseTotal * (appliedTierPercent / 100), currency.code);
      if (tierOnBase >= buildSaleSavings) {
        effectiveBuildSaleSavings = 0;
        buildTierDiscount = tierOnBase;
      } else {
        effectiveBuildSaleSavings = buildSaleSavings;
        buildTierDiscount = 0;
        if (buildSaleSavings > 0) {
          appliedTierLabel = `Best Discount Applied (Storefront Sale Beats ${appliedTierPercent}% Tier)`;
          appliedTierPercent = 0;
        }
      }
    } else {
      buildTierDiscount = roundMoney(
        buildAfterSaleTotal * (appliedTierPercent / 100),
        currency.code
      );
    }

    const buildNetTotal = roundMoney(
      Math.max(0, buildBaseTotal - effectiveBuildSaleSavings - buildTierDiscount),
      currency.code
    );

    totalSubtotal = roundMoney(totalSubtotal + buildBaseTotal, currency.code);
    totalStorefrontSavings = roundMoney(totalStorefrontSavings + effectiveBuildSaleSavings, currency.code);
    totalBuildTierDiscount = roundMoney(totalBuildTierDiscount + buildTierDiscount, currency.code);

    buildResults.push({
      buildSlug: build.slug,
      buildName: build.name,
      customName: group.customName,
      selectedSlotCount: coveredSlotIds.size,
      totalSlotCount,
      completionPercent,
      tierCompletionPercent,
      appliedTierPercent,
      appliedTierLabel,
      nextTierPercent: nextTier?.discountPercent,
      nextTierRemainingItems,
      subtotalDisplay: buildBaseTotal,
      storefrontSavingsDisplay: effectiveBuildSaleSavings,
      buildTierDiscountDisplay: buildTierDiscount,
      netTotalDisplay: buildNetTotal,
      lines,
    });
  }

  const netBeforePromo = roundMoney(
    Math.max(0, totalSubtotal - totalStorefrontSavings - totalBuildTierDiscount),
    currency.code
  );

  let promoDiscountDisplay = 0;
  let appliedPromoCode: string | undefined;
  let promoError: string | undefined;
  const cleanPromo = (input.promoCode || '').trim().toUpperCase();
  if (cleanPromo) {
    const promo = db.promotions.find((p) => p.code.toUpperCase() === cleanPromo);
    if (!promo) {
      promoError = `Promo code "${cleanPromo}" was not recognized.`;
    } else if (promo.expiresAt && new Date(promo.expiresAt).getTime() < Date.now()) {
      promoError = `Promo code "${promo.code}" has expired.`;
    } else {
      const minSpendDisplay = roundMoney(
        promo.minSpendUsd * currency.exchangeRateFromUsd,
        currency.code
      );
      if (netBeforePromo >= minSpendDisplay) {
        promoDiscountDisplay = roundMoney(
          netBeforePromo * (promo.discountPercent / 100),
          currency.code
        );
        appliedPromoCode = promo.code;
      } else {
        promoError = `Promo "${promo.code}" requires a minimum spend of ${currency.symbol}${minSpendDisplay.toLocaleString()}.`;
      }
    }
  }

  const hardwareTotalDisplay = roundMoney(
    Math.max(0, netBeforePromo - promoDiscountDisplay),
    currency.code
  );
  const aggregatedShippingItems = [
    ...standaloneLines.map((l) => ({ sku: l.sku, qty: l.qty })),
    ...buildResults.flatMap((b) => b.lines.map((l) => ({ sku: l.sku, qty: l.qty }))),
  ];
  const hasExplicitShippingInput = Boolean(
    input.shippingCountry?.trim() || input.shippingMethodId?.trim()
  );
  const shippingQuote =
    aggregatedShippingItems.length > 0
      ? quoteShippingForCart(
          db.shippingRules,
          currency,
          {
            countryCode: input.shippingCountry || 'US',
            region: input.shippingRegion,
            shippingMethodId: input.shippingMethodId,
            subtotalAfterDiscountsDisplay: hardwareTotalDisplay,
            items: aggregatedShippingItems,
          },
          db.storeProfile.city
        )
      : undefined;

  const shippingCostDisplay =
    hasExplicitShippingInput && shippingQuote?.allowed && shippingQuote.selectedMethod
      ? shippingQuote.selectedMethod.costDisplay
      : 0;

  const grandTotalDisplay = roundMoney(hardwareTotalDisplay + shippingCostDisplay, currency.code);
  const totalSavingsDisplay = roundMoney(
    totalStorefrontSavings + totalBuildTierDiscount + promoDiscountDisplay,
    currency.code
  );

  return {
    currency,
    standaloneLines,
    buildResults,
    subtotalDisplay: totalSubtotal,
    storefrontSaleSavingsDisplay: totalStorefrontSavings,
    buildTierDiscountDisplay: totalBuildTierDiscount,
    promoDiscountDisplay,
    appliedPromoCode,
    promoError,
    discountPrecedence: precedence,
    hardwareTotalDisplay,
    shippingCostDisplay,
    shippingQuote,
    grandTotalDisplay,
    totalSavingsDisplay,
  };
}
