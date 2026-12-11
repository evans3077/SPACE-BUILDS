import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STOREFRONT_FAQS,
  STOREFRONT_FAQ_TOPICS,
  filterStorefrontFaqs,
  getNextFaqOpenId,
} from './storefrontFaqs';

test('STOREFRONT_FAQS covers custom PC builds, shipping, and warranty with unique IDs', () => {
  const ids = new Set<string>();
  const topics = new Set<string>();

  for (const faq of STOREFRONT_FAQS) {
    assert.ok(!ids.has(faq.id), `Duplicate FAQ id: ${faq.id}`);
    ids.add(faq.id);
    topics.add(faq.topic);
    assert.ok(faq.question.trim().endsWith('?'), `Expected question mark on ${faq.id}`);
    assert.ok(faq.answer.trim().length > 40, `Expected meaningful answer for ${faq.id}`);
  }

  assert.equal(topics.has('builds'), true);
  assert.equal(topics.has('shipping'), true);
  assert.equal(topics.has('warranty'), true);
});

test('filterStorefrontFaqs filters cleanly by topic and keeps all items for all topic', () => {
  const all = filterStorefrontFaqs('all');
  assert.equal(all.length, STOREFRONT_FAQS.length);

  for (const topic of STOREFRONT_FAQ_TOPICS) {
    if (topic.id === 'all') continue;
    const filtered = filterStorefrontFaqs(topic.id);
    assert.ok(filtered.length >= 2, `Expected >=2 FAQs for topic ${topic.id}`);
    assert.ok(filtered.every((item) => item.topic === topic.id));
  }
});

test('getNextFaqOpenId toggles matching item closed and switches cleanly to new item', () => {
  assert.equal(getNextFaqOpenId(null, 'faq-build-compatibility'), 'faq-build-compatibility');
  assert.equal(getNextFaqOpenId('faq-build-compatibility', 'faq-build-compatibility'), null);
  assert.equal(getNextFaqOpenId('faq-build-compatibility', 'faq-shipping-timeline'), 'faq-shipping-timeline');
});
