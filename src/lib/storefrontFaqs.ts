export type StorefrontFaqTopic = 'all' | 'builds' | 'shipping' | 'warranty';

export interface StorefrontFaqItem {
  id: string;
  topic: Exclude<StorefrontFaqTopic, 'all'>;
  topicLabel: string;
  question: string;
  answer: string;
  relatedLink?: {
    label: string;
    path: string;
  };
}

export const STOREFRONT_FAQ_TOPICS: Array<{ id: StorefrontFaqTopic; label: string }> = [
  { id: 'all', label: 'All Topics' },
  { id: 'builds', label: 'Custom PC Builds' },
  { id: 'shipping', label: 'Shipping & Fulfillment' },
  { id: 'warranty', label: 'Warranty & Returns' },
];

export const STOREFRONT_FAQS: StorefrontFaqItem[] = [
  {
    id: 'faq-build-compatibility',
    topic: 'builds',
    topicLabel: 'Custom PC Builds',
    question: 'How does Space Builds guarantee parts in a custom PC build are compatible?',
    answer:
      'Every slot in our custom builds uses strict category-locked swap pools curated by hardware engineers. You can upgrade a GPU, monitor, dock, or keyboard freely within its matched category without risking incompatible form factors or disqualifying your bundle savings.',
    relatedLink: {
      label: 'Explore Community Builds',
      path: '/community',
    },
  },
  {
    id: 'faq-build-tiers',
    topic: 'builds',
    topicLabel: 'Custom PC Builds',
    question: 'How do tiered bundle discounts work compared to storefront sale prices?',
    answer:
      'Tiered bundle discounts scale with how many slots you keep active in your configuration: 3% off at 50%+ slots, 5% off at 60%+, 7% off at 80%+, and 10% off at 100% completion. Tier discounts are calculated transparently on the server and remain separate from individual product sale markdowns.',
    relatedLink: {
      label: 'Open AI Workforce Configurator',
      path: '/builds/ai-workforce',
    },
  },
  {
    id: 'faq-build-multiunit',
    topic: 'builds',
    topicLabel: 'Custom PC Builds',
    question: 'Can I add extra monitors, NVMe drives, or accessories to a custom build?',
    answer:
      'Yes. Supported display, storage, and accessory slots let you increment quantities (such as dual or triple monitors with matching monitor arms) right inside the configurator, or append any compatible standalone gear from the catalog directly into your saved setup.',
  },
  {
    id: 'faq-shipping-timeline',
    topic: 'shipping',
    topicLabel: 'Shipping & Fulfillment',
    question: 'How long does bench testing and shipping take for a custom build?',
    answer:
      'Most custom builds and standalone hardware ship bench-tested within 2–4 business days after order verification. Before dispatch, technicians run thermal load checks, BIOS/firmware updates, and memory stability burn-in.',
    relatedLink: {
      label: 'Track an Existing Order',
      path: '/track',
    },
  },
  {
    id: 'faq-shipping-tracking',
    topic: 'shipping',
    topicLabel: 'Shipping & Fulfillment',
    question: 'Are shipments insured and how do I track assembly milestones?',
    answer:
      'Every workstation, monitor, and component order travels via priority insured courier with protective foam-in-place packaging. You can monitor assembly bench check-ins, burn-in completion, and courier handoff timestamps in real time on our Order Tracking page or in your Member Portal.',
    relatedLink: {
      label: 'Go to Order Tracker',
      path: '/track',
    },
  },
  {
    id: 'faq-shipping-currency',
    topic: 'shipping',
    topicLabel: 'Shipping & Fulfillment',
    question: 'Which currencies and regions are supported at checkout?',
    answer:
      'Space Builds supports regional multi-currency pricing in USD ($), GBP (£), and KES, switchable anytime from the storefront footer or inside the build configurator. All itemized hardware subtotals, sale savings, and bundle discounts stay synchronized at checkout.',
  },
  {
    id: 'faq-warranty-coverage',
    topic: 'warranty',
    topicLabel: 'Warranty & Returns',
    question: 'What does the 3-Year Hardware & Assembly Warranty cover?',
    answer:
      'All custom Space Builds setups include a 3-Year Hardware & Assembly Warranty covering assembly workmanship, diagnostics, and parts-level manufacturer warranty coordination. Standalone retail components also retain full original manufacturer warranties.',
    relatedLink: {
      label: 'Read Return & Warranty Policy',
      path: '/policies/return-policy',
    },
  },
  {
    id: 'faq-warranty-doa',
    topic: 'warranty',
    topicLabel: 'Warranty & Returns',
    question: 'What happens if an item arrives damaged or dead-on-arrival (DOA)?',
    answer:
      'Report any transit damage or hardware defect within 7 days of delivery for priority courier replacement or a full refund with zero restocking fees. Our support bench coordinates rapid swaps directly so your studio or engineering workflow is never stalled.',
    relatedLink: {
      label: 'View Return & Warranty Policy',
      path: '/policies/return-policy',
    },
  },
  {
    id: 'faq-warranty-returns',
    topic: 'warranty',
    topicLabel: 'Warranty & Returns',
    question: 'How does the 30-day return window work for custom bundles?',
    answer:
      'Unopened hardware and undamaged custom build components may be returned within 30 days of delivery. If you keep most of a custom build and return an individual component, bundle tier discounts adjust proportionally to reflect the retained slots.',
  },
];

export function filterStorefrontFaqs(
  topic: StorefrontFaqTopic,
  faqs: StorefrontFaqItem[] = STOREFRONT_FAQS
): StorefrontFaqItem[] {
  if (topic === 'all') {
    return faqs;
  }
  return faqs.filter((item) => item.topic === topic);
}

export function getNextFaqOpenId(currentOpenId: string | null, clickedId: string): string | null {
  return currentOpenId === clickedId ? null : clickedId;
}
