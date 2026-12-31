import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CART_STORAGE_KEY,
  discardBuildDraft,
  formatRelativeDraftAge,
  listActiveBuildDrafts,
  loadCheckoutPrefs,
  loadPersistedCart,
  saveCheckoutPrefs,
  savePersistedCart,
} from './draftRecovery';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    removeItem: (k: string) => {
      map.delete(k);
    },
    setItem: (k: string, v: string) => {
      map.set(k, String(v));
    },
  };
}

test('listActiveBuildDrafts sorts unexpired drafts newest-first and ignores stale/empty/corrupt entries', () => {
  const storage = createMemoryStorage();
  const now = Date.parse('2026-12-31T12:00:00Z');
  storage.setItem(
    'sb_draft_ai-workforce',
    JSON.stringify({
      customName: 'Research Rig',
      slotStates: [{ sku: 'SB-SYS-001', qty: 1 }, { sku: 'SB-MON-001', qty: 1 }],
      extraItems: [{ sku: 'SB-PER-001', qty: 1 }],
      updatedAt: '2026-12-31T11:30:00Z',
    })
  );
  storage.setItem(
    'sb_draft_gamer-setup',
    JSON.stringify({
      customName: 'Weekend Rig',
      slotStates: [{ sku: 'SB-SYS-002', qty: 1 }],
      extraItems: [],
      updatedAt: '2026-12-31T11:55:00Z',
    })
  );
  storage.setItem(
    'sb_draft_expired-build',
    JSON.stringify({
      customName: 'Old Draft',
      slotStates: [{ sku: 'SB-SYS-003', qty: 1 }],
      updatedAt: '2026-11-01T00:00:00Z',
    })
  );
  storage.setItem('sb_draft_empty', JSON.stringify({ slotStates: [], updatedAt: '2026-12-31T11:59:00Z' }));
  storage.setItem('sb_draft_corrupt', '{not-json');

  const drafts = listActiveBuildDrafts(storage, now);
  assert.equal(drafts.length, 2);
  assert.equal(drafts[0].buildSlug, 'gamer-setup');
  assert.equal(drafts[0].slotCount, 1);
  assert.equal(drafts[1].buildSlug, 'ai-workforce');
  assert.equal(drafts[1].slotCount, 2);
  assert.equal(drafts[1].extraCount, 1);

  discardBuildDraft(storage, 'gamer-setup');
  assert.equal(listActiveBuildDrafts(storage, now).length, 1);
});

test('formatRelativeDraftAge returns concise human-readable intervals', () => {
  const now = Date.parse('2026-12-31T12:00:00Z');
  assert.equal(formatRelativeDraftAge('2026-12-31T11:59:45Z', now), 'just now');
  assert.equal(formatRelativeDraftAge('2026-12-31T11:45:00Z', now), '15m ago');
  assert.equal(formatRelativeDraftAge('2026-12-31T09:00:00Z', now), '3h ago');
  assert.equal(formatRelativeDraftAge('2026-12-30T11:00:00Z', now), 'yesterday');
  assert.equal(formatRelativeDraftAge('2026-12-27T11:00:00Z', now), '4d ago');
});

test('cart and checkout prefs persist, validate, and clear cleanly when empty', () => {
  const storage = createMemoryStorage();
  savePersistedCart(storage, [{ sku: 'SB-MON-001', qty: 2 }], []);
  const loaded = loadPersistedCart(storage);
  assert.equal(loaded?.standaloneItems.length, 1);
  assert.equal(loaded?.standaloneItems[0].qty, 2);

  savePersistedCart(storage, [], []);
  assert.equal(storage.getItem(CART_STORAGE_KEY), null);

  saveCheckoutPrefs(storage, {
    buyerName: 'Jordan Rivera',
    buyerEmail: 'jordan@example.com',
    shippingCountry: 'GB',
  });
  const prefs = loadCheckoutPrefs(storage);
  assert.equal(prefs?.buyerName, 'Jordan Rivera');
  assert.equal(prefs?.shippingCountry, 'GB');
});
