import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_STOREFRONT_FAQS,
  STOREFRONT_FAQ_TOPIC_OPTIONS,
  filterStorefrontFaqs,
  getAvailableFaqTopics,
  getNextFaqOpenId,
  sanitizeFaqRelatedPath,
  sortActiveStorefrontFaqs,
} from './storefrontFaqs';
import type { StorefrontFaqItem } from '../types';

test('DEFAULT_STOREFRONT_FAQS covers custom PC builds, shipping, and warranty with ordered active entries', () => {
  const ids = new Set<string>();
  const topics = new Set<string>();

  for (const faq of DEFAULT_STOREFRONT_FAQS) {
    assert.ok(!ids.has(faq.id), `Duplicate FAQ id: ${faq.id}`);
    ids.add(faq.id);
    topics.add(faq.topic);
    assert.equal(faq.isActive, true);
    assert.ok(faq.question.trim().endsWith('?'));
    assert.ok(faq.answer.trim().length > 40);
  }

  assert.equal(topics.has('builds'), true);
  assert.equal(topics.has('shipping'), true);
  assert.equal(topics.has('warranty'), true);
});

test('sortActiveStorefrontFaqs hides inactive entries and sorts ascending by displayOrder', () => {
  const customFaqs: StorefrontFaqItem[] = [
    {
      id: 'b',
      topic: 'shipping',
      topicLabel: 'Shipping & Fulfillment',
      question: 'Second by order?',
      answer: 'Arrives second.',
      displayOrder: 2,
      isActive: true,
    },
    {
      id: 'hidden',
      topic: 'warranty',
      topicLabel: 'Warranty & Returns',
      question: 'Hidden question?',
      answer: 'Should not appear on storefront.',
      displayOrder: 0,
      isActive: false,
    },
    {
      id: 'a',
      topic: 'builds',
      topicLabel: 'Custom PC Builds',
      question: 'First by order?',
      answer: 'Arrives first.',
      displayOrder: 1,
      isActive: true,
    },
  ];

  const sorted = sortActiveStorefrontFaqs(customFaqs);
  assert.deepEqual(
    sorted.map((f) => f.id),
    ['a', 'b']
  );
  assert.equal(filterStorefrontFaqs('shipping', customFaqs).length, 1);
  assert.equal(filterStorefrontFaqs('warranty', customFaqs).length, 0);
});

test('getAvailableFaqTopics omits filter bar when <= 1 active topic exists and includes All Topics for 2+', () => {
  const singleTopicOnly = DEFAULT_STOREFRONT_FAQS.filter((f) => f.topic === 'builds');
  assert.deepEqual(getAvailableFaqTopics(singleTopicOnly), []);

  const multiTopic = getAvailableFaqTopics(DEFAULT_STOREFRONT_FAQS);
  assert.equal(multiTopic[0]?.id, 'all');
  assert.ok(multiTopic.length >= STOREFRONT_FAQ_TOPIC_OPTIONS.length);
});

test('sanitizeFaqRelatedPath allows internal paths and rejects unsafe or external URLs', () => {
  assert.equal(sanitizeFaqRelatedPath('/policies/return-policy'), '/policies/return-policy');
  assert.equal(sanitizeFaqRelatedPath('  /track  '), '/track');
  assert.equal(sanitizeFaqRelatedPath('javascript:alert(1)'), undefined);
  assert.equal(sanitizeFaqRelatedPath('//evil.example/path'), undefined);
  assert.equal(sanitizeFaqRelatedPath('https://example.com'), undefined);
});

test('getNextFaqOpenId toggles matching item closed and switches cleanly to new item', () => {
  assert.equal(getNextFaqOpenId(null, 'faq-build-compatibility'), 'faq-build-compatibility');
  assert.equal(getNextFaqOpenId('faq-build-compatibility', 'faq-build-compatibility'), null);
  assert.equal(getNextFaqOpenId('faq-build-compatibility', 'faq-shipping-timeline'), 'faq-shipping-timeline');
});
