import type { StorefrontFaqItem, StorefrontFaqTopic } from '../types';

export type StorefrontFaqFilter = 'all' | StorefrontFaqTopic;

export const STOREFRONT_FAQ_TOPIC_OPTIONS: Array<{
  id: StorefrontFaqTopic;
  label: string;
}> = [
  { id: 'builds', label: 'Custom PC Builds' },
  { id: 'shipping', label: 'Shipping & Fulfillment' },
  { id: 'warranty', label: 'Warranty & Returns' },
  { id: 'general', label: 'General Store Policies' },
];

export function getTopicLabelForFaqTopic(topic: StorefrontFaqTopic): string {
  return (
    STOREFRONT_FAQ_TOPIC_OPTIONS.find((opt) => opt.id === topic)?.label ||
    'General Store Policies'
  );
}

export const DEFAULT_STOREFRONT_FAQS: StorefrontFaqItem[] = [
  {
    id: 'faq-build-compatibility',
    topic: 'builds',
    topicLabel: 'Custom PC Builds',
    question: 'How does the store guarantee parts in a custom PC build are compatible?',
    answer:
      'Every slot in our custom builds uses strict category-locked swap pools curated by hardware engineers. You can upgrade a GPU, monitor, dock, or keyboard freely within its matched category without risking incompatible form factors or disqualifying your bundle savings.',
    relatedLinkLabel: 'Explore Community Builds',
    relatedLinkPath: '/community',
    displayOrder: 1,
    isActive: true,
  },
  {
    id: 'faq-build-tiers',
    topic: 'builds',
    topicLabel: 'Custom PC Builds',
    question: 'How do tiered bundle discounts work compared to storefront sale prices?',
    answer:
      'Tiered bundle discounts scale with how many slots you keep active in your configuration: 3% off at 50%+ slots, 5% off at 60%+, 7% off at 80%+, and 10% off at 100% completion. Tier discounts are calculated transparently on the server and remain separate from individual product sale markdowns.',
    relatedLinkLabel: 'Open AI Workforce Configurator',
    relatedLinkPath: '/builds/ai-workforce',
    displayOrder: 2,
    isActive: true,
  },
  {
    id: 'faq-build-multiunit',
    topic: 'builds',
    topicLabel: 'Custom PC Builds',
    question: 'Can I add extra monitors, NVMe drives, or accessories to a custom build?',
    answer:
      'Yes. Supported display, storage, and accessory slots let you increment quantities (such as dual or triple monitors with matching monitor arms) right inside the configurator, or append any compatible standalone gear from the catalog directly into your saved setup.',
    displayOrder: 3,
    isActive: true,
  },
  {
    id: 'faq-shipping-timeline',
    topic: 'shipping',
    topicLabel: 'Shipping & Fulfillment',
    question: 'How long does bench testing and shipping take for a custom build?',
    answer:
      'Most custom builds and standalone hardware ship bench-tested within 2–4 business days after order verification. Before dispatch, technicians run thermal load checks, BIOS/firmware updates, and memory stability burn-in.',
    relatedLinkLabel: 'Track an Existing Order',
    relatedLinkPath: '/track',
    displayOrder: 4,
    isActive: true,
  },
  {
    id: 'faq-shipping-tracking',
    topic: 'shipping',
    topicLabel: 'Shipping & Fulfillment',
    question: 'Are shipments insured and how do I track assembly milestones?',
    answer:
      'Every workstation, monitor, and component order travels via priority insured courier with protective foam-in-place packaging. You can monitor assembly bench check-ins, burn-in completion, and courier handoff timestamps in real time on our Order Tracking page or in your Member Portal.',
    relatedLinkLabel: 'Go to Order Tracker',
    relatedLinkPath: '/track',
    displayOrder: 5,
    isActive: true,
  },
  {
    id: 'faq-shipping-currency',
    topic: 'shipping',
    topicLabel: 'Shipping & Fulfillment',
    question: 'Which currencies and regions are supported at checkout?',
    answer:
      'Our storefront supports configurable regional multi-currency pricing such as USD ($), GBP (£), and KES, switchable anytime from the storefront footer or inside the build configurator. All itemized hardware subtotals, sale savings, and bundle discounts stay synchronized at checkout.',
    displayOrder: 6,
    isActive: true,
  },
  {
    id: 'faq-warranty-coverage',
    topic: 'warranty',
    topicLabel: 'Warranty & Returns',
    question: 'What does the 3-Year Hardware & Assembly Warranty cover?',
    answer:
      'All custom workstation setups include a 3-Year Hardware & Assembly Warranty covering assembly workmanship, diagnostics, and parts-level manufacturer warranty coordination. Standalone retail components also retain full original manufacturer warranties.',
    relatedLinkLabel: 'Read Return & Warranty Policy',
    relatedLinkPath: '/policies/return-policy',
    displayOrder: 7,
    isActive: true,
  },
  {
    id: 'faq-warranty-doa',
    topic: 'warranty',
    topicLabel: 'Warranty & Returns',
    question: 'What happens if an item arrives damaged or dead-on-arrival (DOA)?',
    answer:
      'Report any transit damage or hardware defect within 7 days of delivery for priority courier replacement or a full refund with zero restocking fees. Support coordinates rapid swaps directly so your studio or engineering workflow is never stalled.',
    relatedLinkLabel: 'View Return & Warranty Policy',
    relatedLinkPath: '/policies/return-policy',
    displayOrder: 8,
    isActive: true,
  },
  {
    id: 'faq-warranty-returns',
    topic: 'warranty',
    topicLabel: 'Warranty & Returns',
    question: 'How does the 30-day return window work for custom bundles?',
    answer:
      'Unopened hardware and undamaged custom build components may be returned within 30 days of delivery. If you keep most of a custom build and return an individual component, bundle tier discounts adjust proportionally to reflect the retained slots.',
    displayOrder: 9,
    isActive: true,
  },
];

export function sortActiveStorefrontFaqs(faqs: StorefrontFaqItem[]): StorefrontFaqItem[] {
  return faqs
    .filter((item) => item.isActive)
    .slice()
    .sort((a, b) => a.displayOrder - b.displayOrder);
}

export function getAvailableFaqTopics(
  faqs: StorefrontFaqItem[]
): Array<{ id: StorefrontFaqFilter; label: string }> {
  const active = sortActiveStorefrontFaqs(faqs);
  const presentTopics = new Set(active.map((f) => f.topic));
  const topicTabs = STOREFRONT_FAQ_TOPIC_OPTIONS.filter((opt) => presentTopics.has(opt.id));
  if (topicTabs.length <= 1) {
    return [];
  }
  return [{ id: 'all', label: 'All Topics' }, ...topicTabs];
}

export function filterStorefrontFaqs(
  topic: StorefrontFaqFilter,
  faqs: StorefrontFaqItem[]
): StorefrontFaqItem[] {
  const active = sortActiveStorefrontFaqs(faqs);
  if (topic === 'all') {
    return active;
  }
  return active.filter((item) => item.topic === topic);
}

export function sanitizeFaqRelatedPath(rawPath?: string): string | undefined {
  const trimmed = (rawPath || '').trim();
  if (!trimmed) return undefined;
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return undefined;
  }
  return trimmed;
}

export function getNextFaqOpenId(currentOpenId: string | null, clickedId: string): string | null {
  return currentOpenId === clickedId ? null : clickedId;
}
