import type { CartQuoteBuildGroupInput, CartQuoteLineInput } from '../types';

export const CART_STORAGE_KEY = 'sb_cart_v1';
export const CHECKOUT_PREFS_STORAGE_KEY = 'sb_checkout_prefs_v1';
export const DRAFT_PREFIX = 'sb_draft_';
export const DEFAULT_DRAFT_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

export interface PersistedCartState {
  standaloneItems: CartQuoteLineInput[];
  buildGroups: CartQuoteBuildGroupInput[];
  updatedAt: string;
}

export interface PersistedCheckoutPrefs {
  buyerName?: string;
  buyerEmail?: string;
  shippingAddress?: string;
  shippingCountry?: string;
  shippingMethodId?: string;
  updatedAt: string;
}

export interface StoredBuildDraft {
  buildSlug: string;
  customName: string;
  slotCount: number;
  extraCount: number;
  updatedAt: string;
  storageKey: string;
}

export function isDraftExpired(updatedAt: string | undefined, nowMs = Date.now(), maxAgeMs = DEFAULT_DRAFT_MAX_AGE_MS): boolean {
  if (!updatedAt) return true;
  const ts = Date.parse(updatedAt);
  if (!Number.isFinite(ts)) return true;
  return nowMs - ts > maxAgeMs;
}

export function formatRelativeDraftAge(updatedAt: string | undefined, nowMs = Date.now()): string {
  if (!updatedAt) return 'recently';
  const ts = Date.parse(updatedAt);
  if (!Number.isFinite(ts)) return 'recently';
  const diffMin = Math.max(0, Math.floor((nowMs - ts) / 60_000));
  if (diffMin < 1) return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'yesterday';
  return `${diffDays}d ago`;
}

/**
 * Scans localStorage-compatible storage for unexpired modular build drafts,
 * returning them ordered from most recently updated to oldest.
 */
export function listActiveBuildDrafts(
  storage: Pick<Storage, 'length' | 'key' | 'getItem'>,
  nowMs = Date.now(),
  maxAgeMs = DEFAULT_DRAFT_MAX_AGE_MS
): StoredBuildDraft[] {
  const results: StoredBuildDraft[] = [];
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (!key || !key.startsWith(DRAFT_PREFIX)) continue;
    const buildSlug = key.slice(DRAFT_PREFIX.length);
    if (!buildSlug) continue;
    try {
      const raw = storage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as {
        customName?: string;
        slotStates?: Array<{ sku?: string; qty?: number }>;
        extraItems?: Array<{ sku?: string; qty?: number }>;
        updatedAt?: string;
      };
      if (isDraftExpired(parsed.updatedAt, nowMs, maxAgeMs)) continue;
      const slotCount = Array.isArray(parsed.slotStates)
        ? parsed.slotStates.filter((s) => Boolean(s?.sku) && Number(s?.qty ?? 0) > 0).length
        : 0;
      const extraCount = Array.isArray(parsed.extraItems)
        ? parsed.extraItems.filter((e) => Boolean(e?.sku) && Number(e?.qty ?? 0) > 0).length
        : 0;
      if (slotCount === 0 && extraCount === 0) continue;
      results.push({
        buildSlug,
        customName: (parsed.customName || '').trim(),
        slotCount,
        extraCount,
        updatedAt: parsed.updatedAt || '',
        storageKey: key,
      });
    } catch {
      // Ignore corrupted entries
    }
  }
  return results.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

export function loadPersistedCart(storage: Pick<Storage, 'getItem'>): PersistedCartState | null {
  try {
    const raw = storage.getItem(CART_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedCartState>;
    if (!Array.isArray(parsed.standaloneItems) || !Array.isArray(parsed.buildGroups)) return null;
    if (isDraftExpired(parsed.updatedAt)) return null;
    return {
      standaloneItems: parsed.standaloneItems.filter((i) => i && typeof i.sku === 'string' && Number(i.qty) > 0),
      buildGroups: parsed.buildGroups.filter((g) => g && typeof g.buildSlug === 'string' && Array.isArray(g.items)),
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function savePersistedCart(
  storage: Pick<Storage, 'setItem' | 'removeItem'>,
  standaloneItems: CartQuoteLineInput[],
  buildGroups: CartQuoteBuildGroupInput[]
): void {
  try {
    if (standaloneItems.length === 0 && buildGroups.length === 0) {
      storage.removeItem(CART_STORAGE_KEY);
      return;
    }
    const payload: PersistedCartState = {
      standaloneItems,
      buildGroups,
      updatedAt: new Date().toISOString(),
    };
    storage.setItem(CART_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota errors
  }
}

export function loadCheckoutPrefs(storage: Pick<Storage, 'getItem'>): PersistedCheckoutPrefs | null {
  try {
    const raw = storage.getItem(CHECKOUT_PREFS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedCheckoutPrefs>;
    if (isDraftExpired(parsed.updatedAt)) return null;
    return {
      buyerName: typeof parsed.buyerName === 'string' ? parsed.buyerName : undefined,
      buyerEmail: typeof parsed.buyerEmail === 'string' ? parsed.buyerEmail : undefined,
      shippingAddress: typeof parsed.shippingAddress === 'string' ? parsed.shippingAddress : undefined,
      shippingCountry: typeof parsed.shippingCountry === 'string' ? parsed.shippingCountry : undefined,
      shippingMethodId: typeof parsed.shippingMethodId === 'string' ? parsed.shippingMethodId : undefined,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveCheckoutPrefs(
  storage: Pick<Storage, 'setItem'>,
  prefs: Omit<PersistedCheckoutPrefs, 'updatedAt'>
): void {
  try {
    storage.setItem(
      CHECKOUT_PREFS_STORAGE_KEY,
      JSON.stringify({ ...prefs, updatedAt: new Date().toISOString() })
    );
  } catch {
    // Ignore quota errors
  }
}

export function discardBuildDraft(storage: Pick<Storage, 'removeItem'>, buildSlug: string): void {
  try {
    storage.removeItem(`${DRAFT_PREFIX}${buildSlug}`);
  } catch {
    // Ignore storage errors
  }
}
