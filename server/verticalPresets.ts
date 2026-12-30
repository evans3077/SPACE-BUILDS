import type {
  BuildDiscountTier,
  CompatibilityGroupRecord,
  CustomBuild,
  LegalDocument,
  Product,
  StoreCategoryRecord,
  StorefrontFaqItem,
  StoreTerminology,
  StoreVerticalPresetId,
  ThemeKey,
} from '../src/types';

export interface VerticalPresetDefinition {
  id: StoreVerticalPresetId;
  label: string;
  description: string;
  defaultStoreName: string;
  defaultTagline: string;
  defaultAboutText: string;
  defaultSupportEmail: string;
  orderNumberPrefix: string;
  sampleOrderNumber: string;
  defaultThemeKey: ThemeKey;
  primaryHex: string;
  accentHex: string;
  surfaceTintHex: string;
  terminology: StoreTerminology;
  categories: StoreCategoryRecord[];
  compatibilityGroups: CompatibilityGroupRecord[];
  sampleProducts: Product[];
  sampleBuilds: CustomBuild[];
  faqs: StorefrontFaqItem[];
}

function makeProduct(input: {
  sku: string;
  name: string;
  brand: string;
  category: string;
  categorySlug: string;
  subcategory: string;
  swapGroup: string;
  builds: string[];
  isDefaultBuildItem: boolean;
  priceUsd: number;
  salePriceUsd?: number;
  stockQty: number;
  keySpecs: string[];
  compatibilityTags?: string[];
  storeName: string;
}): Product {
  const slug = `${input.sku.toLowerCase()}-${input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48)}`;
  return {
    id: input.sku,
    sku: input.sku,
    slug,
    name: input.name,
    brand: input.brand,
    category: input.category,
    categorySlug: input.categorySlug,
    subcategory: input.subcategory,
    swapGroup: input.swapGroup,
    builds: input.builds,
    isDefaultBuildItem: input.isDefaultBuildItem,
    priceUsd: input.priceUsd,
    priceGbp: Math.round(input.priceUsd * 0.79 * 100) / 100,
    priceKes: Math.round(input.priceUsd * 129),
    salePriceUsd: input.salePriceUsd,
    saleBadgeText:
      typeof input.salePriceUsd === 'number'
        ? `Save $${Math.round(input.priceUsd - input.salePriceUsd)}`
        : undefined,
    stockQty: input.stockQty,
    relatedAddOnSkus: [],
    keySpecs: input.keySpecs,
    compatibilityTags: input.compatibilityTags,
    isActive: true,
    seo: {
      title: `${input.name} | ${input.storeName}`,
      description: `${input.name} featuring ${input.keySpecs.slice(0, 3).join(', ')}.`,
      keywords: `${input.name}, ${input.brand}, ${input.category}`,
      canonicalPath: `/products/${slug}`,
    },
    geoSummary: `${input.name} in ${input.category} (${input.subcategory}). ${input.keySpecs.join(', ')}.`,
    aeoFaqs: [
      {
        question: `What are the highlights of the ${input.name}?`,
        answer: input.keySpecs.join(' · '),
      },
    ],
  };
}

function defaultTiers(): BuildDiscountTier[] {
  return [
    { id: 'tier-50', minCompletionPercent: 50, discountPercent: 4, label: 'Starter Kit (50%+)', isActive: true },
    { id: 'tier-75', minCompletionPercent: 75, discountPercent: 7, label: 'Creator Kit (75%+)', isActive: true },
    { id: 'tier-100', minCompletionPercent: 100, discountPercent: 10, label: 'Complete Kit (100%)', isActive: true },
  ];
}

export function buildNeutralLegalDocuments(
  storeName: string,
  returnsWindowDays = 30
): LegalDocument[] {
  const nowIso = new Date().toISOString();
  return [
    {
      slug: 'return-policy',
      title: 'Return & Warranty Policy',
      isFinalized: false,
      updatedAt: nowIso,
      content: `# Return & Warranty Policy\n\n## ${returnsWindowDays}-Day Return Window\nItems returned to ${storeName} in original condition within ${returnsWindowDays} days of delivery are eligible for refund or exchange. Partial returns from discounted bundles recalculate tier discounts proportionally.\n\n## Damaged or Defective Items\nReport transit damage within 7 days of delivery for priority replacement.`,
    },
    {
      slug: 'privacy-policy',
      title: 'Privacy Policy',
      isFinalized: false,
      updatedAt: nowIso,
      content: `# Privacy Policy\n\n${storeName} collects account, shipping, and order details solely to fulfill orders, calculate regional pricing, and support saved configurations.`,
    },
    {
      slug: 'terms',
      title: 'Terms & Conditions',
      isFinalized: false,
      updatedAt: nowIso,
      content: `# Terms & Conditions\n\nOrders placed through ${storeName} are subject to live inventory confirmation, regional shipping eligibility, and bundle compatibility rules.`,
    },
  ];
}

export function sanitizeOrderPrefix(raw?: string, fallback = 'ORD'): string {
  const cleaned = String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
  if (cleaned.length >= 2) return cleaned;
  return fallback;
}

const PHOTO_STORE = 'Aperture Field Supply';
const PHOTO_PRODUCTS: Product[] = [
  makeProduct({
    sku: 'PH-BODY-001',
    name: 'Lumen R5 Full-Frame Mirrorless Body',
    brand: 'LumenOptic',
    category: 'Camera Bodies',
    categorySlug: 'camera-bodies',
    subcategory: 'Mirrorless Bodies',
    swapGroup: 'camera_body',
    builds: ['Wedding Kit', 'Portrait Studio Kit'],
    isDefaultBuildItem: true,
    priceUsd: 2899,
    salePriceUsd: 2699,
    stockQty: 14,
    keySpecs: ['45MP CMOS sensor', 'RF mount', '8K30 RAW', 'Dual CFexpress/SD'],
    compatibilityTags: ['mount:rf', 'sensor:ff'],
    storeName: PHOTO_STORE,
  }),
  makeProduct({
    sku: 'PH-BODY-002',
    name: 'Kino FX30 Cinema Body',
    brand: 'KinoFrame',
    category: 'Camera Bodies',
    categorySlug: 'camera-bodies',
    subcategory: 'Cinema Bodies',
    swapGroup: 'camera_body',
    builds: ['Wedding Kit'],
    isDefaultBuildItem: false,
    priceUsd: 1799,
    stockQty: 9,
    keySpecs: ['Super35 sensor', 'E mount', '4K120 10-bit', 'Active cooling'],
    compatibilityTags: ['mount:e', 'sensor:s35'],
    storeName: PHOTO_STORE,
  }),
  makeProduct({
    sku: 'PH-LENS-001',
    name: '24-70mm f/2.8 RF Standard Zoom',
    brand: 'LumenOptic',
    category: 'Lenses',
    categorySlug: 'lenses',
    subcategory: 'Zoom Lenses',
    swapGroup: 'camera_lens',
    builds: ['Wedding Kit', 'Portrait Studio Kit'],
    isDefaultBuildItem: true,
    priceUsd: 2199,
    stockQty: 11,
    keySpecs: ['RF mount', 'f/2.8 constant', '5-stop IS', '82mm filter thread'],
    compatibilityTags: ['mount:rf'],
    storeName: PHOTO_STORE,
  }),
  makeProduct({
    sku: 'PH-LENS-002',
    name: '35mm f/1.4 E-Mount Prime Lens',
    brand: 'KinoFrame',
    category: 'Lenses',
    categorySlug: 'lenses',
    subcategory: 'Prime Lenses',
    swapGroup: 'camera_lens',
    builds: ['Wedding Kit'],
    isDefaultBuildItem: false,
    priceUsd: 1399,
    stockQty: 8,
    keySpecs: ['E mount', 'f/1.4 fast aperture', 'De-clicked iris', '67mm filter thread'],
    compatibilityTags: ['mount:e'],
    storeName: PHOTO_STORE,
  }),
  makeProduct({
    sku: 'PH-STRB-001',
    name: 'AD600 ProTTL Studio Strobe',
    brand: 'HeliosFlash',
    category: 'Lighting',
    categorySlug: 'lighting',
    subcategory: 'Strobes',
    swapGroup: 'strobe_light',
    builds: ['Portrait Studio Kit'],
    isDefaultBuildItem: true,
    priceUsd: 899,
    stockQty: 16,
    keySpecs: ['600Ws output', '0.9s recycle', 'HSS 1/8000s', 'Bowens mount'],
    compatibilityTags: ['light:strobe'],
    storeName: PHOTO_STORE,
  }),
  makeProduct({
    sku: 'PH-LED-001',
    name: 'Bi-Color 300W Continuous LED',
    brand: 'HeliosFlash',
    category: 'Lighting',
    categorySlug: 'lighting',
    subcategory: 'Continuous LED',
    swapGroup: 'continuous_light',
    builds: ['Wedding Kit', 'Portrait Studio Kit'],
    isDefaultBuildItem: true,
    priceUsd: 649,
    stockQty: 10,
    keySpecs: ['2700K–6500K', 'CRI 97+', 'Silent fan mode', 'Bowens mount'],
    compatibilityTags: ['light:continuous'],
    storeName: PHOTO_STORE,
  }),
  makeProduct({
    sku: 'PH-SUP-001',
    name: 'Carbon Travel Tripod + Fluid Head',
    brand: 'ApexField',
    category: 'Support & Bags',
    categorySlug: 'support-bags',
    subcategory: 'Tripods',
    swapGroup: 'tripod_support',
    builds: ['Wedding Kit', 'Portrait Studio Kit'],
    isDefaultBuildItem: true,
    priceUsd: 429,
    stockQty: 20,
    keySpecs: ['Carbon fiber', '12kg payload', 'Arca quick release', '1.4kg weight'],
    storeName: PHOTO_STORE,
  }),
  makeProduct({
    sku: 'PH-MED-001',
    name: '512GB CFexpress Type B Card',
    brand: 'VaultMedia',
    category: 'Memory & Power',
    categorySlug: 'memory-power',
    subcategory: 'Memory Cards',
    swapGroup: 'memory_card',
    builds: ['Wedding Kit', 'Portrait Studio Kit'],
    isDefaultBuildItem: true,
    priceUsd: 249,
    stockQty: 30,
    keySpecs: ['1700 MB/s read', '1500 MB/s write', '8K RAW sustained'],
    storeName: PHOTO_STORE,
  }),
];

const PHOTO_BUILDS: CustomBuild[] = [
  {
    id: 'build-wedding-kit',
    slug: 'wedding-photography-kit',
    name: 'Wedding Photography Kit',
    personaTag: 'Ceremony, Reception & Low-Light Coverage',
    placementTier: 'primary_hero',
    displayOrder: 1,
    heroHeadline: 'Capture Every Frame With Mount-Matched Bodies & Optics',
    heroSubcopy:
      'Pair a full-frame body, fast prime or zoom glass, continuous or strobe lighting, carbon support, and high-speed CFexpress media with automatic kit savings.',
    highlightSpecs: ['Mount-Matched Optics', 'Dual Card Reliability', 'Carbon Support', 'Up to 10% Kit Savings'],
    heroImageKey: 'wedding-photography-kit',
    isActive: true,
    slots: [
      {
        id: 'photo-slot-body',
        roleLabel: 'Primary Camera Body',
        topologyZone: 'compute',
        swapGroup: 'camera_body',
        allowedSwapGroups: ['camera_body'],
        defaultSku: 'PH-BODY-001',
        allowMultiUnit: false,
        minQty: 1,
        maxQty: 1,
        isRequired: true,
        displayOrder: 1,
      },
      {
        id: 'photo-slot-lens',
        roleLabel: 'Primary Lens',
        topologyZone: 'display',
        swapGroup: 'camera_lens',
        allowedSwapGroups: ['camera_lens'],
        defaultSku: 'PH-LENS-001',
        allowMultiUnit: true,
        minQty: 1,
        maxQty: 2,
        isRequired: true,
        displayOrder: 2,
      },
      {
        id: 'photo-slot-strobe',
        roleLabel: 'Studio Strobe Kit',
        topologyZone: 'studio',
        swapGroup: 'strobe_light',
        allowedSwapGroups: ['strobe_light'],
        defaultSku: 'PH-STRB-001',
        allowMultiUnit: true,
        minQty: 1,
        maxQty: 2,
        isRequired: false,
        mutuallyExclusiveSlotIds: ['photo-slot-led'],
        displayOrder: 3,
      },
      {
        id: 'photo-slot-led',
        roleLabel: 'Continuous LED Panel',
        topologyZone: 'studio',
        swapGroup: 'continuous_light',
        allowedSwapGroups: ['continuous_light'],
        defaultSku: 'PH-LED-001',
        allowMultiUnit: true,
        minQty: 1,
        maxQty: 2,
        isRequired: false,
        mutuallyExclusiveSlotIds: ['photo-slot-strobe'],
        displayOrder: 4,
      },
      {
        id: 'photo-slot-tripod',
        roleLabel: 'Carbon Tripod & Head',
        topologyZone: 'power',
        swapGroup: 'tripod_support',
        allowedSwapGroups: ['tripod_support'],
        defaultSku: 'PH-SUP-001',
        allowMultiUnit: false,
        minQty: 1,
        maxQty: 1,
        isRequired: false,
        displayOrder: 5,
      },
      {
        id: 'photo-slot-media',
        roleLabel: 'High-Speed Memory Card',
        topologyZone: 'compute',
        swapGroup: 'memory_card',
        allowedSwapGroups: ['memory_card'],
        defaultSku: 'PH-MED-001',
        allowMultiUnit: true,
        minQty: 1,
        maxQty: 4,
        isRequired: false,
        displayOrder: 6,
      },
    ],
    compatibilityRules: [
      {
        id: 'rule-lens-mount-match',
        type: 'require_tag_match',
        label: 'Lens Mount Compatibility',
        sourceSlotId: 'photo-slot-body',
        targetSlotId: 'photo-slot-lens',
        tagPrefix: 'mount:',
        message: 'Selected lens mount must match the camera body mount.',
      },
      {
        id: 'rule-max-lights',
        type: 'max_total_qty_in_group',
        label: 'Lighting Kit Limit',
        slotIds: ['photo-slot-strobe', 'photo-slot-led'],
        maxTotalQty: 2,
        message: 'A compact wedding bag supports at most 2 total lighting fixtures.',
      },
    ],
    discountTiers: defaultTiers(),
    seo: {
      title: `Wedding Photography Kit | ${PHOTO_STORE}`,
      description: 'Configure a mount-matched wedding camera kit with bodies, lenses, lighting, tripod, and memory cards.',
      keywords: 'wedding photography kit, mirrorless camera bundle, RF lenses, studio lighting',
      canonicalPath: '/builds/wedding-photography-kit',
    },
    geoSummary: 'A mount-validated photography kit combining full-frame bodies, matched lenses, lighting, support, and CFexpress storage.',
    aeoFaqs: [
      {
        question: 'Does the configurator verify lens mount compatibility?',
        answer: 'Yes. Selecting an RF body enforces RF-mount lenses, and switching to an E-mount body requires E-mount optics.',
      },
    ],
  },
];

const GAMING_STORE = 'Apex Arena Gear';
const GAMING_PRODUCTS: Product[] = [
  makeProduct({
    sku: 'GM-CON-001',
    name: 'Nova OLED Esports Monitor 360Hz',
    brand: 'NovaPlay',
    category: 'Displays',
    categorySlug: 'displays',
    subcategory: 'Esports Monitors',
    swapGroup: 'gaming_display',
    builds: ['Tournament Desk Kit'],
    isDefaultBuildItem: true,
    priceUsd: 799,
    stockQty: 12,
    keySpecs: ['27" OLED', '360Hz 0.03ms', 'Adaptive Sync'],
    storeName: GAMING_STORE,
  }),
  makeProduct({
    sku: 'GM-KEY-001',
    name: 'Magnetic 75% Rapid-Trigger Keyboard',
    brand: 'KeyStrike',
    category: 'Controllers & Input',
    categorySlug: 'controllers-input',
    subcategory: 'Keyboards',
    swapGroup: 'gaming_keyboard',
    builds: ['Tournament Desk Kit'],
    isDefaultBuildItem: true,
    priceUsd: 199,
    stockQty: 25,
    keySpecs: ['Hall-effect switches', '8000Hz polling', 'Aluminum frame'],
    storeName: GAMING_STORE,
  }),
  makeProduct({
    sku: 'GM-AUD-001',
    name: 'Wireless Zero-Lag Esports Headset',
    brand: 'SonicCore',
    category: 'Audio',
    categorySlug: 'audio',
    subcategory: 'Headsets',
    swapGroup: 'gaming_audio',
    builds: ['Tournament Desk Kit'],
    isDefaultBuildItem: true,
    priceUsd: 179,
    stockQty: 18,
    keySpecs: ['2.4GHz lossless', '40h battery', 'Broadcast boom mic'],
    storeName: GAMING_STORE,
  }),
];

const STUDIO_STORE = 'Harmonic Studio Gear';
const STUDIO_PRODUCTS: Product[] = [
  makeProduct({
    sku: 'SG-MIC-001',
    name: 'Broadcast Dynamic XLR Microphone',
    brand: 'ClearTone',
    category: 'Microphones',
    categorySlug: 'microphones',
    subcategory: 'Dynamic Mics',
    swapGroup: 'studio_mic',
    builds: ['Podcast Duo Kit'],
    isDefaultBuildItem: true,
    priceUsd: 349,
    stockQty: 20,
    keySpecs: ['Cardioid pattern', 'Built-in pop filter', 'Internal shockmount'],
    storeName: STUDIO_STORE,
  }),
  makeProduct({
    sku: 'SG-INT-001',
    name: '4-Channel USB Audio Interface',
    brand: 'WaveLab',
    category: 'Interfaces & Mixers',
    categorySlug: 'interfaces-mixers',
    subcategory: 'Audio Interfaces',
    swapGroup: 'audio_interface',
    builds: ['Podcast Duo Kit'],
    isDefaultBuildItem: true,
    priceUsd: 499,
    stockQty: 10,
    keySpecs: ['4 XLR preamps', '76dB gain', 'USB-C dual host'],
    storeName: STUDIO_STORE,
  }),
  makeProduct({
    sku: 'SG-MON-001',
    name: 'Nearfield Studio Reference Monitor',
    brand: 'WaveLab',
    category: 'Monitoring',
    categorySlug: 'monitoring',
    subcategory: 'Studio Monitors',
    swapGroup: 'studio_monitor',
    builds: ['Podcast Duo Kit'],
    isDefaultBuildItem: true,
    priceUsd: 299,
    stockQty: 14,
    keySpecs: ['5" Kevlar woofer', 'Bi-amped 80W', 'Room EQ switch'],
    storeName: STUDIO_STORE,
  }),
];

const ELECTRONICS_STORE = 'Circuit & Goods';
const ELECTRONICS_PRODUCTS: Product[] = [
  makeProduct({
    sku: 'EL-HUB-001',
    name: 'Smart Home Matter Bridge Hub',
    brand: 'NorthMesh',
    category: 'Smart Home',
    categorySlug: 'smart-home',
    subcategory: 'Hubs',
    swapGroup: 'smart_hub',
    builds: ['Smart Apartment Starter'],
    isDefaultBuildItem: true,
    priceUsd: 129,
    stockQty: 24,
    keySpecs: ['Matter & Thread', 'PoE/USB-C', 'Local automations'],
    storeName: ELECTRONICS_STORE,
  }),
  makeProduct({
    sku: 'EL-PWR-001',
    name: '140W GaN Multi-Port Charging Station',
    brand: 'VoltCraft',
    category: 'Power & Charging',
    categorySlug: 'power-charging',
    subcategory: 'Chargers',
    swapGroup: 'power_charger',
    builds: ['Smart Apartment Starter'],
    isDefaultBuildItem: true,
    priceUsd: 119,
    stockQty: 32,
    keySpecs: ['4x USB-C + 1x USB-A', 'PD 3.1', 'Thermal protection'],
    storeName: ELECTRONICS_STORE,
  }),
];

function makeSimpleBuild(input: {
  slug: string;
  name: string;
  personaTag: string;
  headline: string;
  subcopy: string;
  specs: string[];
  storeName: string;
  slots: Array<{
    id: string;
    roleLabel: string;
    zone: 'compute' | 'display' | 'input' | 'studio' | 'power';
    swapGroup: string;
    defaultSku: string;
    isRequired: boolean;
    allowMultiUnit?: boolean;
    maxQty?: number;
  }>;
}): CustomBuild {
  return {
    id: `build-${input.slug}`,
    slug: input.slug,
    name: input.name,
    personaTag: input.personaTag,
    placementTier: 'primary_hero',
    displayOrder: 1,
    heroHeadline: input.headline,
    heroSubcopy: input.subcopy,
    highlightSpecs: input.specs,
    heroImageKey: input.slug,
    isActive: true,
    slots: input.slots.map((s, idx) => ({
      id: s.id,
      roleLabel: s.roleLabel,
      topologyZone: s.zone,
      swapGroup: s.swapGroup,
      allowedSwapGroups: [s.swapGroup],
      defaultSku: s.defaultSku,
      allowMultiUnit: Boolean(s.allowMultiUnit),
      minQty: 1,
      maxQty: s.maxQty ?? (s.allowMultiUnit ? 3 : 1),
      isRequired: s.isRequired,
      displayOrder: idx + 1,
    })),
    compatibilityRules: [],
    discountTiers: defaultTiers(),
    seo: {
      title: `${input.name} | ${input.storeName}`,
      description: input.subcopy,
      keywords: `${input.name}, ${input.storeName}, modular bundle`,
      canonicalPath: `/builds/${input.slug}`,
    },
    geoSummary: input.subcopy,
    aeoFaqs: [
      {
        question: `Can I customize items inside the ${input.name}?`,
        answer: 'Yes. Swap compatible items per slot, adjust quantities where enabled, and unlock tiered bundle discounts automatically.',
      },
    ],
  };
}

export const VERTICAL_PRESETS: Record<StoreVerticalPresetId, VerticalPresetDefinition> = {
  'computer-hardware': {
    id: 'computer-hardware',
    label: 'Computer Hardware',
    description: 'Custom computers, displays, components, and productivity desk bundles.',
    defaultStoreName: 'Space Builds',
    defaultTagline: 'Precision Custom PCs, Workstations & Electronics',
    defaultAboutText:
      'Modular computing bundles engineered for teams, developers, designers, and everyday workspaces with transparent tiered savings.',
    defaultSupportEmail: 'support@spacebuilds.shop',
    orderNumberPrefix: 'SB',
    sampleOrderNumber: 'SB-2026-1042',
    defaultThemeKey: 'orbital-command',
    primaryHex: '#0369A1',
    accentHex: '#0EA5E9',
    surfaceTintHex: '#F0F9FF',
    terminology: {
      bundleSingular: 'Custom Build',
      bundlePlural: 'Custom Builds',
      bundleActionLabel: 'Launch Build',
      secondaryBundleActionLabel: 'Configure Bundle',
      itemPlural: 'Products',
      catalogTitle: 'Hardware Catalog',
      allItemsLabel: 'All Hardware',
      searchPlaceholder: 'Search products & components...',
      slotSingular: 'Slot',
      slotPlural: 'Slots',
      bagLabel: 'Bag',
      bagTitle: 'Your Bag',
      communityTitle: 'Community Setups',
      communityNavLabel: 'Community',
    },
    categories: [
      { slug: 'workstations-laptops', name: 'Workstations & Laptops' },
      { slug: 'monitors-displays', name: 'Monitors & Displays' },
      { slug: 'peripherals-input', name: 'Peripherals & Input' },
      { slug: 'components-storage', name: 'Components & Storage' },
      { slug: 'audio-creator', name: 'Audio & Creator' },
      { slug: 'connectivity-power', name: 'Connectivity & Power' },
    ],
    compatibilityGroups: [
      { id: 'workstation_desktop', label: 'Core Desktop System', zone: 'compute' },
      { id: 'developer_laptop', label: 'Mobile System', zone: 'compute' },
      { id: 'monitor_display', label: 'Display', zone: 'display' },
      { id: 'keyboard_input', label: 'Keyboard', zone: 'input' },
      { id: 'mouse_input', label: 'Mouse', zone: 'input' },
      { id: 'headset_audio', label: 'Headset / Audio', zone: 'studio' },
      { id: 'dock_hub', label: 'Dock / Hub', zone: 'power' },
    ],
    sampleProducts: [],
    sampleBuilds: [],
    faqs: [],
  },
  photography: {
    id: 'photography',
    label: 'Photography',
    description: 'Cameras, mount-matched lenses, studio strobes, LED lighting, and tripods.',
    defaultStoreName: PHOTO_STORE,
    defaultTagline: 'Mount-Matched Cameras, Optics & Field Lighting Kits',
    defaultAboutText:
      'Aperture Field Supply helps photographers and filmmakers assemble verified camera kits with lens-mount matching, lighting control, and automatic bundle savings.',
    defaultSupportEmail: 'hello@aperturefield.example',
    orderNumberPrefix: 'PH',
    sampleOrderNumber: 'PH-2026-1001',
    defaultThemeKey: 'studio-minimalist',
    primaryHex: '#1F2937',
    accentHex: '#D97706',
    surfaceTintHex: '#FFFBEB',
    terminology: {
      bundleSingular: 'Camera Kit',
      bundlePlural: 'Camera Kits',
      bundleActionLabel: 'Configure Kit',
      secondaryBundleActionLabel: 'Build Studio Kit',
      itemPlural: 'Gear',
      catalogTitle: 'Photography Catalog',
      allItemsLabel: 'All Gear',
      searchPlaceholder: 'Search cameras, lenses, lighting...',
      slotSingular: 'Bay',
      slotPlural: 'Bays',
      bagLabel: 'Kit Bag',
      bagTitle: 'Your Camera Kit Bag',
      communityTitle: 'Community Camera Kits',
      communityNavLabel: 'Kit Gallery',
    },
    categories: [
      { slug: 'camera-bodies', name: 'Camera Bodies' },
      { slug: 'lenses', name: 'Lenses' },
      { slug: 'lighting', name: 'Lighting' },
      { slug: 'support-bags', name: 'Support & Bags' },
      { slug: 'memory-power', name: 'Memory & Power' },
    ],
    compatibilityGroups: [
      { id: 'camera_body', label: 'Camera Body', zone: 'compute' },
      { id: 'camera_lens', label: 'Lens', zone: 'display' },
      { id: 'strobe_light', label: 'Studio Strobe', zone: 'studio' },
      { id: 'continuous_light', label: 'Continuous LED', zone: 'studio' },
      { id: 'tripod_support', label: 'Tripod & Head', zone: 'power' },
      { id: 'memory_card', label: 'Memory Card', zone: 'compute' },
    ],
    sampleProducts: PHOTO_PRODUCTS,
    sampleBuilds: PHOTO_BUILDS,
    faqs: [
      {
        id: 'faq-photo-1',
        topic: 'builds',
        topicLabel: 'Kits',
        question: 'How does lens-mount verification work?',
        answer: 'Each camera body and lens carries a mount tag (such as RF or E). The kit builder checks that selected bodies and lenses match before checkout.',
        displayOrder: 1,
        isActive: true,
      },
      {
        id: 'faq-photo-2',
        topic: 'shipping',
        topicLabel: 'Shipping',
        question: 'Are optical lenses insured during transit?',
        answer: 'Yes, all camera bodies and lenses ship in shock-absorbent packaging with insured courier tracking.',
        displayOrder: 2,
        isActive: true,
      },
    ],
  },
  gaming: {
    id: 'gaming',
    label: 'Gaming',
    description: 'Esports displays, controllers, magnetic keyboards, and low-latency audio.',
    defaultStoreName: GAMING_STORE,
    defaultTagline: 'Competitive Gaming Kits & Esports Accessories',
    defaultAboutText:
      'Apex Arena Gear equips competitive players with matched OLED monitors, rapid-trigger keyboards, and wireless audio headsets.',
    defaultSupportEmail: 'support@apexarena.example',
    orderNumberPrefix: 'GM',
    sampleOrderNumber: 'GM-2026-1001',
    defaultThemeKey: 'esports-rig-lab',
    primaryHex: '#6D28D9',
    accentHex: '#22D3EE',
    surfaceTintHex: '#F5F3FF',
    terminology: {
      bundleSingular: 'Loadout',
      bundlePlural: 'Loadouts',
      bundleActionLabel: 'Build Loadout',
      secondaryBundleActionLabel: 'Customize Gear',
      itemPlural: 'Gear',
      catalogTitle: 'Gaming Gear Catalog',
      allItemsLabel: 'All Gear',
      searchPlaceholder: 'Search displays, keyboards, headsets...',
      slotSingular: 'Slot',
      slotPlural: 'Slots',
      bagLabel: 'Bag',
      bagTitle: 'Your Loadout Bag',
      communityTitle: 'Player Loadouts',
      communityNavLabel: 'Loadouts',
    },
    categories: [
      { slug: 'displays', name: 'Displays' },
      { slug: 'controllers-input', name: 'Controllers & Input' },
      { slug: 'audio', name: 'Audio' },
    ],
    compatibilityGroups: [
      { id: 'gaming_display', label: 'Esports Display', zone: 'display' },
      { id: 'gaming_keyboard', label: 'Gaming Keyboard', zone: 'input' },
      { id: 'gaming_audio', label: 'Headset', zone: 'studio' },
    ],
    sampleProducts: GAMING_PRODUCTS,
    sampleBuilds: [
      makeSimpleBuild({
        slug: 'tournament-desk-kit',
        name: 'Tournament Desk Kit',
        personaTag: 'High-Refresh Competitive Loadout',
        headline: 'Low-Latency Control From Screen to Sound',
        subcopy: 'Bundle a 360Hz OLED display, magnetic keyboard, and wireless headset with instant loadout savings.',
        specs: ['360Hz OLED', '8000Hz Rapid Trigger', 'Lossless Wireless Audio'],
        storeName: GAMING_STORE,
        slots: [
          { id: 'gm-display', roleLabel: 'Esports Display', zone: 'display', swapGroup: 'gaming_display', defaultSku: 'GM-CON-001', isRequired: true, allowMultiUnit: true, maxQty: 2 },
          { id: 'gm-keyboard', roleLabel: 'Keyboard', zone: 'input', swapGroup: 'gaming_keyboard', defaultSku: 'GM-KEY-001', isRequired: false },
          { id: 'gm-audio', roleLabel: 'Wireless Headset', zone: 'studio', swapGroup: 'gaming_audio', defaultSku: 'GM-AUD-001', isRequired: false },
        ],
      }),
    ],
    faqs: [
      {
        id: 'faq-gm-1',
        topic: 'builds',
        topicLabel: 'Loadouts',
        question: 'Can I swap individual accessories in a loadout?',
        answer: 'Yes. Every slot supports instant swapping within its compatibility group while keeping tier savings active.',
        displayOrder: 1,
        isActive: true,
      },
    ],
  },
  'studio-gear': {
    id: 'studio-gear',
    label: 'Studio Gear',
    description: 'Podcasting microphones, audio interfaces, studio monitors, and acoustic kits.',
    defaultStoreName: STUDIO_STORE,
    defaultTagline: 'Modular Podcast, Broadcast & Audio Production Kits',
    defaultAboutText:
      'Harmonic Studio Gear delivers plug-and-play recording bundles with matched microphones, USB audio interfaces, and reference monitors.',
    defaultSupportEmail: 'desk@harmonicstudio.example',
    orderNumberPrefix: 'SG',
    sampleOrderNumber: 'SG-2026-1001',
    defaultThemeKey: 'warm-creator',
    primaryHex: '#B45309',
    accentHex: '#F59E0B',
    surfaceTintHex: '#FFFBEB',
    terminology: {
      bundleSingular: 'Studio Kit',
      bundlePlural: 'Studio Kits',
      bundleActionLabel: 'Configure Studio',
      secondaryBundleActionLabel: 'Build Audio Kit',
      itemPlural: 'Gear',
      catalogTitle: 'Studio Gear Catalog',
      allItemsLabel: 'All Studio Gear',
      searchPlaceholder: 'Search mics, interfaces, monitors...',
      slotSingular: 'Channel',
      slotPlural: 'Channels',
      bagLabel: 'Bag',
      bagTitle: 'Your Studio Bag',
      communityTitle: 'Studio Setups',
      communityNavLabel: 'Setups',
    },
    categories: [
      { slug: 'microphones', name: 'Microphones' },
      { slug: 'interfaces-mixers', name: 'Interfaces & Mixers' },
      { slug: 'monitoring', name: 'Monitoring' },
    ],
    compatibilityGroups: [
      { id: 'studio_mic', label: 'Microphone', zone: 'studio' },
      { id: 'audio_interface', label: 'Audio Interface', zone: 'compute' },
      { id: 'studio_monitor', label: 'Reference Monitor', zone: 'display' },
    ],
    sampleProducts: STUDIO_PRODUCTS,
    sampleBuilds: [
      makeSimpleBuild({
        slug: 'podcast-duo-kit',
        name: 'Podcast Duo Kit',
        personaTag: 'Two-Host Recording & Monitoring Bundle',
        headline: 'Broadcast-Ready Sound Straight Out of the Box',
        subcopy: 'Combine dynamic XLR microphones, a 4-channel interface, and nearfield reference monitors with tiered studio savings.',
        specs: ['Clean 76dB Preamps', 'Broadcast Dynamic Mics', 'Accurate Nearfields'],
        storeName: STUDIO_STORE,
        slots: [
          { id: 'sg-interface', roleLabel: 'Audio Interface', zone: 'compute', swapGroup: 'audio_interface', defaultSku: 'SG-INT-001', isRequired: true },
          { id: 'sg-mic', roleLabel: 'Broadcast Microphones', zone: 'studio', swapGroup: 'studio_mic', defaultSku: 'SG-MIC-001', isRequired: true, allowMultiUnit: true, maxQty: 4 },
          { id: 'sg-monitor', roleLabel: 'Studio Monitors', zone: 'display', swapGroup: 'studio_monitor', defaultSku: 'SG-MON-001', isRequired: false, allowMultiUnit: true, maxQty: 2 },
        ],
      }),
    ],
    faqs: [
      {
        id: 'faq-sg-1',
        topic: 'builds',
        topicLabel: 'Studio Kits',
        question: 'Can I add extra microphones for guest hosts?',
        answer: 'Yes. Increase the quantity on the Broadcast Microphones channel up to 4 units per bundle.',
        displayOrder: 1,
        isActive: true,
      },
    ],
  },
  electronics: {
    id: 'electronics',
    label: 'Electronics',
    description: 'Smart home devices, charging stations, networking, and modular consumer tech.',
    defaultStoreName: ELECTRONICS_STORE,
    defaultTagline: 'Connected Home, Power & Everyday Modular Electronics',
    defaultAboutText:
      'Circuit & Goods pairs dependable smart home hubs, fast charging systems, and compatible accessories into straightforward starter kits.',
    defaultSupportEmail: 'support@circuitgoods.example',
    orderNumberPrefix: 'EL',
    sampleOrderNumber: 'EL-2026-1001',
    defaultThemeKey: 'modular-blueprint',
    primaryHex: '#0F766E',
    accentHex: '#14B8A6',
    surfaceTintHex: '#F0FDFA',
    terminology: {
      bundleSingular: 'Bundle',
      bundlePlural: 'Bundles',
      bundleActionLabel: 'Configure Bundle',
      secondaryBundleActionLabel: 'Customize Kit',
      itemPlural: 'Products',
      catalogTitle: 'Electronics Catalog',
      allItemsLabel: 'All Products',
      searchPlaceholder: 'Search smart home & power gear...',
      slotSingular: 'Module',
      slotPlural: 'Modules',
      bagLabel: 'Cart',
      bagTitle: 'Your Cart',
      communityTitle: 'Featured Bundles',
      communityNavLabel: 'Bundles',
    },
    categories: [
      { slug: 'smart-home', name: 'Smart Home' },
      { slug: 'power-charging', name: 'Power & Charging' },
    ],
    compatibilityGroups: [
      { id: 'smart_hub', label: 'Smart Hub', zone: 'compute' },
      { id: 'power_charger', label: 'Power & Charging', zone: 'power' },
    ],
    sampleProducts: ELECTRONICS_PRODUCTS,
    sampleBuilds: [
      makeSimpleBuild({
        slug: 'smart-apartment-starter',
        name: 'Smart Apartment Starter',
        personaTag: 'Matter Hub & Multi-Device Power Pack',
        headline: 'Simple Connected Living With Verified Compatibility',
        subcopy: 'Start with a Matter-compatible bridge hub and a 140W GaN charging station.',
        specs: ['Matter & Thread Ready', '140W Fast Charging', 'Modular Expansion'],
        storeName: ELECTRONICS_STORE,
        slots: [
          { id: 'el-hub', roleLabel: 'Smart Hub', zone: 'compute', swapGroup: 'smart_hub', defaultSku: 'EL-HUB-001', isRequired: true },
          { id: 'el-power', roleLabel: 'Charging Station', zone: 'power', swapGroup: 'power_charger', defaultSku: 'EL-PWR-001', isRequired: false, allowMultiUnit: true, maxQty: 3 },
        ],
      }),
    ],
    faqs: [
      {
        id: 'faq-el-1',
        topic: 'general',
        topicLabel: 'General',
        question: 'Do these bundles support third-party smart home ecosystems?',
        answer: 'Yes, Matter-certified hubs integrate directly with major smart home controllers.',
        displayOrder: 1,
        isActive: true,
      },
    ],
  },
  custom: {
    id: 'custom',
    label: 'Custom',
    description: 'Clean white-label store ready for any product vertical, CSV import, or custom bundles.',
    defaultStoreName: 'My Modular Store',
    defaultTagline: 'Curated Products & Configurable Bundles',
    defaultAboutText:
      'A modular storefront with flexible product bundles, live inventory tracking, multi-currency pricing, and configurable shipping rules.',
    defaultSupportEmail: 'support@mystore.example',
    orderNumberPrefix: 'ST',
    sampleOrderNumber: 'ST-2026-1001',
    defaultThemeKey: 'studio-minimalist',
    primaryHex: '#334155',
    accentHex: '#0284C7',
    surfaceTintHex: '#F8FAFC',
    terminology: {
      bundleSingular: 'Bundle',
      bundlePlural: 'Bundles',
      bundleActionLabel: 'Configure Bundle',
      secondaryBundleActionLabel: 'Explore Bundle',
      itemPlural: 'Products',
      catalogTitle: 'Product Catalog',
      allItemsLabel: 'All Products',
      searchPlaceholder: 'Search products...',
      slotSingular: 'Option',
      slotPlural: 'Options',
      bagLabel: 'Bag',
      bagTitle: 'Your Bag',
      communityTitle: 'Shared Bundles',
      communityNavLabel: 'Gallery',
    },
    categories: [{ slug: 'featured', name: 'Featured Products' }],
    compatibilityGroups: [
      { id: 'core_item', label: 'Core Item', zone: 'compute' },
      { id: 'addon_item', label: 'Add-On Item', zone: 'input' },
    ],
    sampleProducts: [],
    sampleBuilds: [],
    faqs: [
      {
        id: 'faq-custom-1',
        topic: 'general',
        topicLabel: 'General',
        question: 'How do I customize my store catalog?',
        answer: 'Use the Admin Catalog CSV importer or add products and bundles directly inside your Admin dashboard.',
        displayOrder: 1,
        isActive: true,
      },
    ],
  },
};

export const VERTICAL_PRESET_LIST = Object.values(VERTICAL_PRESETS);
