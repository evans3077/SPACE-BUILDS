import type { BuildSlot, ConfiguratorRule, CustomBuild, Product } from '../types';

export interface ConfiguratorSelectionItem {
  slotId: string;
  sku: string;
  qty: number;
  included: boolean;
}

export interface ConfiguratorRuleViolation {
  ruleId: string;
  code:
    | 'REQUIRED_SLOT_MISSING'
    | 'QTY_BELOW_MIN'
    | 'QTY_ABOVE_MAX'
    | 'MUTUALLY_EXCLUSIVE_SLOTS'
    | 'MUTUALLY_EXCLUSIVE_SKUS'
    | 'SLOT_REQUIRES_SLOT'
    | 'SLOT_EXCLUDES_SLOT'
    | 'TAG_MISMATCH'
    | 'GROUP_MAX_QTY_EXCEEDED';
  severity: 'error';
  message: string;
  slotIds: string[];
  skus?: string[];
}

export interface ConfiguratorRuleEvaluation {
  valid: boolean;
  violations: ConfiguratorRuleViolation[];
}

function getSlotMap(build: CustomBuild): Map<string, BuildSlot> {
  return new Map(build.slots.map((s) => [s.id, s]));
}

function extractTagsWithPrefix(product: Product | undefined, prefix: string): string[] {
  if (!product || !Array.isArray(product.compatibilityTags)) return [];
  const normPrefix = prefix.trim().toLowerCase();
  return product.compatibilityTags
    .map((t) => t.trim().toLowerCase())
    .filter((t) => (normPrefix ? t.startsWith(normPrefix) : true));
}

export function evaluateConfiguratorRules(
  build: CustomBuild,
  selections: ConfiguratorSelectionItem[],
  productsBySku: Map<string, Product>
): ConfiguratorRuleEvaluation {
  const violations: ConfiguratorRuleViolation[] = [];
  const slotById = getSlotMap(build);
  const activeBySlot = new Map<string, ConfiguratorSelectionItem>();

  for (const item of selections) {
    if (!item.included || item.qty <= 0 || !item.sku) continue;
    activeBySlot.set(item.slotId, item);
  }

  // 1. Required slots & min/max quantities
  for (const slot of build.slots) {
    const selected = activeBySlot.get(slot.id);
    if (slot.isRequired && !selected) {
      violations.push({
        ruleId: `required:${slot.id}`,
        code: 'REQUIRED_SLOT_MISSING',
        severity: 'error',
        message: `"${slot.roleLabel}" is required for ${build.name}.`,
        slotIds: [slot.id],
      });
      continue;
    }

    if (!selected) continue;

    const minQty = Math.max(1, Math.floor(slot.minQty ?? 1));
    const maxQty = Math.max(minQty, slot.allowMultiUnit ? Math.floor(slot.maxQty || 1) : 1);

    if (selected.qty < minQty) {
      violations.push({
        ruleId: `min-qty:${slot.id}`,
        code: 'QTY_BELOW_MIN',
        severity: 'error',
        message: `"${slot.roleLabel}" requires at least ${minQty} unit${minQty === 1 ? '' : 's'}.`,
        slotIds: [slot.id],
        skus: [selected.sku],
      });
    }

    if (selected.qty > maxQty) {
      violations.push({
        ruleId: `max-qty:${slot.id}`,
        code: 'QTY_ABOVE_MAX',
        severity: 'error',
        message: `"${slot.roleLabel}" allows at most ${maxQty} unit${maxQty === 1 ? '' : 's'}.`,
        slotIds: [slot.id],
        skus: [selected.sku],
      });
    }
  }

  // 2. Slot-level mutually exclusive slots (deduplicated symmetrically)
  const seenExclusiveSlotPairs = new Set<string>();
  for (const slot of build.slots) {
    if (!activeBySlot.has(slot.id)) continue;
    for (const otherId of slot.mutuallyExclusiveSlotIds || []) {
      if (!activeBySlot.has(otherId) || otherId === slot.id) continue;
      const pairKey = [slot.id, otherId].sort().join('::');
      if (seenExclusiveSlotPairs.has(pairKey)) continue;
      seenExclusiveSlotPairs.add(pairKey);
      const otherSlot = slotById.get(otherId);
      violations.push({
        ruleId: `mutex-slot:${pairKey}`,
        code: 'MUTUALLY_EXCLUSIVE_SLOTS',
        severity: 'error',
        message: `"${slot.roleLabel}" cannot be combined with "${otherSlot?.roleLabel || otherId}".`,
        slotIds: [slot.id, otherId],
      });
    }
  }

  // 3. Slot-level mutually exclusive SKUs
  const allActiveSkus = new Map<string, string[]>();
  for (const item of activeBySlot.values()) {
    const list = allActiveSkus.get(item.sku) || [];
    list.push(item.slotId);
    allActiveSkus.set(item.sku, list);
  }

  const seenExclusiveSkuPairs = new Set<string>();
  for (const slot of build.slots) {
    const selected = activeBySlot.get(slot.id);
    if (!selected) continue;
    for (const blockedSku of slot.mutuallyExclusiveSkus || []) {
      const conflictingSlots = allActiveSkus.get(blockedSku);
      if (!conflictingSlots || conflictingSlots.length === 0) continue;
      const pairKey = [selected.sku, blockedSku].sort().join('::');
      if (seenExclusiveSkuPairs.has(pairKey)) continue;
      seenExclusiveSkuPairs.add(pairKey);
      const selectedProduct = productsBySku.get(selected.sku);
      const blockedProduct = productsBySku.get(blockedSku);
      violations.push({
        ruleId: `mutex-sku:${pairKey}`,
        code: 'MUTUALLY_EXCLUSIVE_SKUS',
        severity: 'error',
        message: `"${selectedProduct?.name || selected.sku}" cannot be selected together with "${blockedProduct?.name || blockedSku}".`,
        slotIds: Array.from(new Set([slot.id, ...conflictingSlots])),
        skus: [selected.sku, blockedSku],
      });
    }
  }

  // 4. Generic build-level compatibilityRules
  for (const rule of build.compatibilityRules || []) {
    evaluateCustomRule(rule, slotById, activeBySlot, productsBySku, violations);
  }

  return {
    valid: violations.length === 0,
    violations,
  };
}

function evaluateCustomRule(
  rule: ConfiguratorRule,
  slotById: Map<string, BuildSlot>,
  activeBySlot: Map<string, ConfiguratorSelectionItem>,
  productsBySku: Map<string, Product>,
  violations: ConfiguratorRuleViolation[]
): void {
  switch (rule.type) {
    case 'require_slot_if_selected': {
      if (!rule.sourceSlotId || !rule.targetSlotId) return;
      if (activeBySlot.has(rule.sourceSlotId) && !activeBySlot.has(rule.targetSlotId)) {
        const src = slotById.get(rule.sourceSlotId)?.roleLabel || rule.sourceSlotId;
        const tgt = slotById.get(rule.targetSlotId)?.roleLabel || rule.targetSlotId;
        violations.push({
          ruleId: rule.id,
          code: 'SLOT_REQUIRES_SLOT',
          severity: 'error',
          message: rule.message || `Selecting "${src}" requires "${tgt}" to be included.`,
          slotIds: [rule.sourceSlotId, rule.targetSlotId],
        });
      }
      return;
    }

    case 'exclude_slot_if_selected': {
      if (!rule.sourceSlotId || !rule.targetSlotId) return;
      if (activeBySlot.has(rule.sourceSlotId) && activeBySlot.has(rule.targetSlotId)) {
        const src = slotById.get(rule.sourceSlotId)?.roleLabel || rule.sourceSlotId;
        const tgt = slotById.get(rule.targetSlotId)?.roleLabel || rule.targetSlotId;
        violations.push({
          ruleId: rule.id,
          code: 'SLOT_EXCLUDES_SLOT',
          severity: 'error',
          message: rule.message || `"${src}" and "${tgt}" cannot be included together.`,
          slotIds: [rule.sourceSlotId, rule.targetSlotId],
        });
      }
      return;
    }

    case 'exclude_sku_pair': {
      if (!rule.skuA || !rule.skuB) return;
      const matchesA = Array.from(activeBySlot.values()).filter((i) => i.sku === rule.skuA);
      const matchesB = Array.from(activeBySlot.values()).filter((i) => i.sku === rule.skuB);
      if (matchesA.length > 0 && matchesB.length > 0) {
        const nameA = productsBySku.get(rule.skuA)?.name || rule.skuA;
        const nameB = productsBySku.get(rule.skuB)?.name || rule.skuB;
        violations.push({
          ruleId: rule.id,
          code: 'MUTUALLY_EXCLUSIVE_SKUS',
          severity: 'error',
          message: rule.message || `"${nameA}" and "${nameB}" are mutually exclusive.`,
          slotIds: Array.from(
            new Set([...matchesA.map((m) => m.slotId), ...matchesB.map((m) => m.slotId)])
          ),
          skus: [rule.skuA, rule.skuB],
        });
      }
      return;
    }

    case 'require_tag_match': {
      if (!rule.sourceSlotId || !rule.targetSlotId || !rule.tagPrefix) return;
      const srcItem = activeBySlot.get(rule.sourceSlotId);
      const tgtItem = activeBySlot.get(rule.targetSlotId);
      if (!srcItem || !tgtItem) return;
      const srcProd = productsBySku.get(srcItem.sku);
      const tgtProd = productsBySku.get(tgtItem.sku);
      const srcTags = extractTagsWithPrefix(srcProd, rule.tagPrefix);
      const tgtTags = extractTagsWithPrefix(tgtProd, rule.tagPrefix);
      if (srcTags.length === 0 || tgtTags.length === 0) return;
      const tgtSet = new Set(tgtTags);
      const hasShared = srcTags.some((t) => tgtSet.has(t));
      if (!hasShared) {
        violations.push({
          ruleId: rule.id,
          code: 'TAG_MISMATCH',
          severity: 'error',
          message:
            rule.message ||
            `"${srcProd?.name || srcItem.sku}" (${srcTags.join(', ')}) does not match "${tgtProd?.name || tgtItem.sku}" (${tgtTags.join(', ')}).`,
          slotIds: [rule.sourceSlotId, rule.targetSlotId],
          skus: [srcItem.sku, tgtItem.sku],
        });
      }
      return;
    }

    case 'max_total_qty_in_group': {
      if (!rule.slotIds?.length || typeof rule.maxTotalQty !== 'number') return;
      const limit = Math.max(1, Math.floor(rule.maxTotalQty));
      let total = 0;
      const contributingSlots: string[] = [];
      for (const slotId of rule.slotIds) {
        const item = activeBySlot.get(slotId);
        if (item) {
          total += item.qty;
          contributingSlots.push(slotId);
        }
      }
      if (total > limit) {
        violations.push({
          ruleId: rule.id,
          code: 'GROUP_MAX_QTY_EXCEEDED',
          severity: 'error',
          message:
            rule.message ||
            `${rule.label}: combined quantity (${total}) exceeds limit of ${limit}.`,
          slotIds: contributingSlots,
        });
      }
      return;
    }
  }
}

export function clampSlotQty(slot: BuildSlot, requestedQty: number): number {
  const minQty = Math.max(1, Math.floor(slot.minQty ?? 1));
  const maxQty = Math.max(minQty, slot.allowMultiUnit ? Math.floor(slot.maxQty || 1) : 1);
  if (!Number.isFinite(requestedQty)) return minQty;
  return Math.max(minQty, Math.min(maxQty, Math.floor(requestedQty)));
}
