import type { BuildSlot, CustomBuild, Product } from '../types';
import type { WorkingBuildSlotState } from '../components/BuildConfiguratorView';

export type BuildMatchType = 'default_slot' | 'compatible_swap' | 'extra_addon';

export interface ProductBuildMatch {
  build: CustomBuild;
  matchType: BuildMatchType;
  matchedSlot?: BuildSlot;
  maxDiscountPercent: number;
}

export interface AppliedBuildDraftResult {
  nextSlotStates: WorkingBuildSlotState[];
  nextExtraItems: Array<{ sku: string; qty: number }>;
  appliedAction: 'slot_already_selected' | 'swapped_slot' | 'enabled_slot' | 'added_extra' | 'not_compatible';
  targetSlotLabel?: string;
}

export function getMaxBuildTierDiscount(build: CustomBuild): number {
  const active = build.discountTiers.filter((t) => t.isActive);
  if (active.length === 0) return 0;
  return Math.max(...active.map((t) => t.discountPercent));
}

export function resolveProductBuilds(
  product: Product,
  allBuilds: CustomBuild[]
): ProductBuildMatch[] {
  const listedBuildNames = new Set(product.builds.map((b) => b.trim().toLowerCase()));
  const matches: ProductBuildMatch[] = [];

  for (const build of allBuilds) {
    if (!build.isActive) continue;
    const isExplicitlyListed = listedBuildNames.has(build.name.trim().toLowerCase());
    const defaultSlot = build.slots.find((s) => s.defaultSku === product.sku);
    const compatibleSlot =
      defaultSlot ||
      build.slots.find((s) =>
        s.allowedSwapGroups.some((grp) => grp.toLowerCase() === product.swapGroup.toLowerCase())
      );

    if (defaultSlot) {
      matches.push({
        build,
        matchType: 'default_slot',
        matchedSlot: defaultSlot,
        maxDiscountPercent: getMaxBuildTierDiscount(build),
      });
    } else if (compatibleSlot) {
      matches.push({
        build,
        matchType: 'compatible_swap',
        matchedSlot: compatibleSlot,
        maxDiscountPercent: getMaxBuildTierDiscount(build),
      });
    } else if (isExplicitlyListed) {
      matches.push({
        build,
        matchType: 'extra_addon',
        maxDiscountPercent: getMaxBuildTierDiscount(build),
      });
    }
  }

  const rank: Record<BuildMatchType, number> = {
    default_slot: 0,
    compatible_swap: 1,
    extra_addon: 2,
  };

  matches.sort((a, b) => {
    const aListed = listedBuildNames.has(a.build.name.trim().toLowerCase()) ? 0 : 1;
    const bListed = listedBuildNames.has(b.build.name.trim().toLowerCase()) ? 0 : 1;
    if (aListed !== bListed) return aListed - bListed;
    if (rank[a.matchType] !== rank[b.matchType]) return rank[a.matchType] - rank[b.matchType];
    return a.build.displayOrder - b.build.displayOrder;
  });

  return matches;
}

export function applyProductToBuildDraft(params: {
  build: CustomBuild;
  product: Product;
  currentSlotStates: WorkingBuildSlotState[];
  currentExtraItems: Array<{ sku: string; qty: number }>;
}): AppliedBuildDraftResult {
  const { build, product, currentSlotStates, currentExtraItems } = params;
  const nextSlotStates = currentSlotStates.map((s) => ({ ...s }));
  const nextExtraItems = currentExtraItems.map((e) => ({ ...e }));

  // 1. Check if product SKU is already assigned to any slot
  const existingIdx = nextSlotStates.findIndex((s) => s.sku === product.sku);
  if (existingIdx !== -1) {
    const matchedSlot = build.slots.find((sl) => sl.id === nextSlotStates[existingIdx].slotId);
    if (!nextSlotStates[existingIdx].included) {
      nextSlotStates[existingIdx].included = true;
      nextSlotStates[existingIdx].qty = Math.max(1, nextSlotStates[existingIdx].qty);
      return {
        nextSlotStates,
        nextExtraItems,
        appliedAction: 'enabled_slot',
        targetSlotLabel: matchedSlot?.roleLabel,
      };
    }
    return {
      nextSlotStates,
      nextExtraItems,
      appliedAction: 'slot_already_selected',
      targetSlotLabel: matchedSlot?.roleLabel,
    };
  }

  // 2. Otherwise find the first slot whose allowedSwapGroups accepts product.swapGroup
  const compatibleSlots = build.slots
    .slice()
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .filter((slot) =>
      slot.allowedSwapGroups.some((grp) => grp.toLowerCase() === product.swapGroup.toLowerCase())
    );

  if (compatibleSlots.length > 0) {
    const targetSlot = compatibleSlots[0];
    const stateIdx = nextSlotStates.findIndex((s) => s.slotId === targetSlot.id);
    if (stateIdx !== -1) {
      nextSlotStates[stateIdx] = {
        ...nextSlotStates[stateIdx],
        sku: product.sku,
        included: true,
        qty: Math.max(1, nextSlotStates[stateIdx].qty),
      };
      return {
        nextSlotStates,
        nextExtraItems,
        appliedAction: 'swapped_slot',
        targetSlotLabel: targetSlot.roleLabel,
      };
    }
  }

  // 3. Fallback: add/keep in compatible extraItems if listed for this build
  const listedForBuild = product.builds.some(
    (b) => b.trim().toLowerCase() === build.name.trim().toLowerCase()
  );
  const slotSupportsGroup = compatibleSlots.length > 0;
  if (listedForBuild || slotSupportsGroup) {
    const existingExtraIdx = nextExtraItems.findIndex((e) => e.sku === product.sku);
    if (existingExtraIdx === -1) {
      nextExtraItems.push({ sku: product.sku, qty: 1 });
    }
    return {
      nextSlotStates,
      nextExtraItems,
      appliedAction: 'added_extra',
      targetSlotLabel: 'Additional Compatible Gear',
    };
  }

  return {
    nextSlotStates,
    nextExtraItems,
    appliedAction: 'not_compatible',
  };
}
