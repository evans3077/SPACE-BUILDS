import fs from 'node:fs';
import path from 'node:path';
import type {
  AdminGuideArticle,
  AnalyticsIntegration,
  BrandColorScheme,
  BuildDiscountTier,
  CategorySummary,
  CurrencyCode,
  CurrencyConfig,
  CustomBuild,
  CustomerPromotion,
  LegalDocument,
  MediaAssetBinaryRecord,
  MediaAssetRecord,
  Order,
  Product,
  ReferralLedgerEntry,
  ReferralRuleConfig,
  SavedBuild,
  SocialAccount,
  StorefrontFaqItem,
  StoreProfile,
  ThemeConfig,
  ThemeKey,
} from '../src/types';
import { DEFAULT_STOREFRONT_FAQS } from '../src/lib/storefrontFaqs';
import { LocalJsonStoreAdapter } from './adapters/localJsonAdapter';
import { PostgresStoreAdapter } from './adapters/postgresAdapter';
import {
  ConcurrencyConflictError,
  InsufficientStockError,
  type AdminAuditLogEntry,
  type AdminAuditLogQuery,
  type AdminTotpConfig,
  type CustomerListQuery,
  type CustomerRecord,
  type EmailVerificationRecord,
  type InventoryAdjustmentQuery,
  type OrderListQuery,
  type PaginatedResult,
  type PasswordResetRecord,
  type ProcessedWebhookEvent,
  type ReferralLedgerListQuery,
  type SavedBuildListQuery,
  type SessionRecord,
  type SpaceBuildsDatabase,
  type StockLineRequest,
  type StoreRepository,
  type StoreTransaction,
  type WebhookEventClaimResult,
  type WebhookEventStatus,
} from './adapters/types';
import { validateEnvConfig, type AppMode } from './env';
import { buildValidatedColorScheme, hashPassword } from './security';
import { SEED_CATALOG } from './seedCatalog';
import { createDefaultShippingRules } from './shipping';

export { ConcurrencyConflictError, InsufficientStockError };
export type {
  AdminAuditLogEntry,
  AdminAuditLogQuery,
  AdminTotpConfig,
  CustomerListQuery,
  CustomerRecord,
  EmailVerificationRecord,
  InventoryAdjustmentQuery,
  OrderListQuery,
  PaginatedResult,
  PasswordResetRecord,
  ProcessedWebhookEvent,
  ReferralLedgerListQuery,
  SavedBuildListQuery,
  SessionRecord,
  SpaceBuildsDatabase,
  StockLineRequest,
  StoreRepository,
  StoreTransaction,
  WebhookEventClaimResult,
  WebhookEventStatus,
};

const CURRENT_CATALOG_SEED_VERSION = 2;

interface RawSeedProduct {
  sku: string;
  brand?: string;
  name: string;
  category: string;
  subcategory: string;
  swap_group: string;
  builds: string;
  is_default_build_item: string;
  price_usd: number;
  price_gbp: number;
  price_kes: number;
  stock_qty: number;
  related_add_ons: string;
  key_specs: string;
  seo_keywords: string;
  image_url?: string;
}

interface RawSeedCatalog {
  store: string;
  supported_currencies: string[];
  default_theme: string;
  products: RawSeedProduct[];
}

const BUNDLED_DATA_DIR = path.resolve(process.cwd(), 'data');
const BUNDLED_DB_PATH = path.join(BUNDLED_DATA_DIR, 'space-builds-db.json');
const SEED_PATH = path.resolve(
  process.cwd(),
  'public/assets/aistudio/space_builds_test_catalogs_space_builds_test_catalog_981b43a5.json'
);

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/['"]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function inferBrand(name: string): string {
  const raw = name.split(' ')[0] || 'Space';
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function defaultTiers(): BuildDiscountTier[] {
  return [
    { id: 'tier-50', minCompletionPercent: 50, discountPercent: 3, label: 'Starter Stack (50%+)', isActive: true },
    { id: 'tier-60', minCompletionPercent: 60, discountPercent: 5, label: 'Pro Momentum (60%+)', isActive: true },
    { id: 'tier-80', minCompletionPercent: 80, discountPercent: 7, label: 'Studio Ready (80%+)', isActive: true },
    { id: 'tier-100', minCompletionPercent: 100, discountPercent: 10, label: 'Full Build Mastery (100%)', isActive: true },
  ];
}

export function createInitialSeedDatabase(): SpaceBuildsDatabase {
  let seed: RawSeedCatalog;
  if (fs.existsSync(SEED_PATH)) {
    const rawJson = fs.readFileSync(SEED_PATH, 'utf-8');
    seed = JSON.parse(rawJson) as RawSeedCatalog;
  } else {
    seed = SEED_CATALOG as unknown as RawSeedCatalog;
  }

  const saleOverrides: Record<string, { saleUsd: number; badge: string }> = {
    'SB-SYS-003': { saleUsd: 999, badge: 'Storefront Deal -$150' },
    'SB-MON-002': { saleUsd: 799, badge: 'Storefront Deal -$100' },
    'SB-PER-001': { saleUsd: 179, badge: 'Storefront Deal -$20' },
    'SB-AUD-001': { saleUsd: 149, badge: 'Storefront Deal -$20' },
  };

  const products: Product[] = seed.products.map((item) => {
    const slug = `${item.sku.toLowerCase()}-${slugify(item.name).slice(0, 48)}`;
    const sale = saleOverrides[item.sku];
    const specsList = item.key_specs
      .split(/,(?!\d{3}\b)/)
      .map((s) => s.trim())
      .filter(Boolean);
    const related = item.related_add_ons
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);
    const builds = item.builds
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);

    return {
      id: item.sku,
      sku: item.sku,
      slug,
      name: item.name,
      brand: item.brand?.trim() || inferBrand(item.name),
      category: item.category,
      categorySlug: slugify(item.category),
      subcategory: item.subcategory,
      swapGroup: item.swap_group,
      builds,
      isDefaultBuildItem: item.is_default_build_item.toLowerCase() === 'yes',
      priceUsd: item.price_usd,
      priceGbp: item.price_gbp,
      priceKes: item.price_kes,
      salePriceUsd: sale?.saleUsd,
      saleBadgeText: sale?.badge,
      stockQty: item.stock_qty,
      relatedAddOnSkus: related,
      keySpecs: specsList,
      imageUrl: item.image_url?.trim() || undefined,
      isActive: true,
      seo: {
        title: `${item.name} | Space Builds`,
        description: `${item.name} featuring ${specsList.slice(0, 3).join(', ')}. Compatible with Space Builds custom setups and ready for fast shipping.`,
        keywords: item.seo_keywords,
        canonicalPath: `/products/${slug}`,
      },
      geoSummary: `${item.name} sits in ${item.category} (${item.subcategory}) and is engineered for ${builds.join(', ') || 'modern hardware setups'}. Core specifications include ${item.key_specs}.`,
      aeoFaqs: [
        {
          question: `What are the key specs of the ${item.name}?`,
          answer: `${item.name} delivers ${item.key_specs}.`,
        },
        {
          question: `Which custom builds pair best with the ${item.name}?`,
          answer: `It integrates directly with ${builds.join(', ')} and supports same-category inline swapping in the Space Builds configurator.`,
        },
      ],
    };
  });

  const builds: CustomBuild[] = [
    {
      id: 'build-ai-workforce',
      slug: 'ai-workforce',
      name: 'AI Workforce',
      personaTag: 'Local LLMs, Fine-Tuning & Inference',
      placementTier: 'primary_hero',
      displayOrder: 1,
      heroHeadline: 'Run Local LLMs & AI Workloads Without Cloud Bottlenecks',
      heroSubcopy:
        'High-VRAM GPU workstations, 64GB–128GB DDR5 memory, ultra-fast 4TB NVMe storage, and pure sine wave UPS protection—built for AI teams and indie researchers.',
      highlightSpecs: ['24GB+ GPU VRAM', '64GB–128GB DDR5', '4TB PCIe Gen4 NVMe', '1500VA Pure Sine UPS'],
      heroImageKey: 'ai-workforce',
      isActive: true,
      slots: [
        {
          id: 'ai-slot-core',
          roleLabel: 'Core AI Workstation',
          topologyZone: 'compute',
          swapGroup: 'workstation_desktop',
          allowedSwapGroups: ['workstation_desktop', 'creator_system'],
          defaultSku: 'SB-SYS-001',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: true,
          displayOrder: 1,
        },
        {
          id: 'ai-slot-gpu',
          roleLabel: 'Dedicated Compute GPU Add-On',
          topologyZone: 'compute',
          swapGroup: 'ai_gpu',
          allowedSwapGroups: ['ai_gpu'],
          defaultSku: 'SB-GPU-001',
          allowMultiUnit: true,
          maxQty: 2,
          isRequired: false,
          displayOrder: 2,
        },
        {
          id: 'ai-slot-storage',
          roleLabel: 'Model Weights NVMe Storage',
          topologyZone: 'compute',
          swapGroup: 'nvme_storage',
          allowedSwapGroups: ['nvme_storage'],
          defaultSku: 'SB-STR-001',
          allowMultiUnit: true,
          maxQty: 3,
          isRequired: false,
          displayOrder: 3,
        },
        {
          id: 'ai-slot-ram',
          roleLabel: 'Workstation DDR5 Memory Kit',
          topologyZone: 'compute',
          swapGroup: 'ddr5_kit',
          allowedSwapGroups: ['ddr5_kit'],
          defaultSku: 'SB-RAM-001',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 4,
        },
        {
          id: 'ai-slot-monitor',
          roleLabel: 'Workstation 4K Display',
          topologyZone: 'display',
          swapGroup: 'monitor_display',
          allowedSwapGroups: ['monitor_display'],
          defaultSku: 'SB-MON-005',
          allowMultiUnit: true,
          maxQty: 3,
          isRequired: false,
          displayOrder: 5,
        },
        {
          id: 'ai-slot-keyboard',
          roleLabel: 'Mechanical Keyboard',
          topologyZone: 'input',
          swapGroup: 'keyboard_input',
          allowedSwapGroups: ['keyboard_input'],
          defaultSku: 'SB-PER-001',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 6,
        },
        {
          id: 'ai-slot-ups',
          roleLabel: 'Training Run UPS Backup',
          topologyZone: 'power',
          swapGroup: 'ups_power',
          allowedSwapGroups: ['ups_power'],
          defaultSku: 'SB-PWR-001',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 7,
        },
      ],
      discountTiers: defaultTiers(),
      seo: {
        title: 'AI Workforce Custom Build — 24GB+ VRAM Workstations | Space Builds',
        description:
          'Configure a local AI workstation with 24GB VRAM GPUs, 4TB NVMe SSDs, 128GB DDR5 RAM, and UPS backup. Earn up to 10% tiered bundle savings.',
        keywords: 'AI workforce PC, local LLM workstation, 24GB VRAM GPU, AI training desktop',
        canonicalPath: '/builds/ai-workforce',
      },
      geoSummary:
        'The Space Builds AI Workforce setup solves VRAM bottlenecks for local 14B–70B LLM inference, RAG pipelines, and LoRA fine-tuning by pairing 24GB VRAM compute, 4TB NVMe storage, and pure sine wave power backup.',
      aeoFaqs: [
        {
          question: 'Why does the AI Workforce build prioritize 24GB+ VRAM and 4TB NVMe?',
          answer:
            'Open-weight LLMs and diffusion checkpoints must fit cleanly inside GPU VRAM for fast token generation, while 4TB PCIe 4.0 NVMe SSDs store large 40GB–150GB model files without constant swapping.',
        },
        {
          question: 'Can I add a second GPU or extra NVMe SSDs to the AI Workforce build?',
          answer:
            'Yes, you can adjust quantities on the GPU and NVMe storage slots inside the configurator, and extra items count directly toward your tiered bundle discount.',
        },
      ],
    },
    {
      id: 'build-developers-dream',
      slug: 'developers-dream',
      name: "Developer's Dream",
      personaTag: 'Software Engineering, Docker & Multi-Screen Flow',
      placementTier: 'primary_hero',
      displayOrder: 2,
      heroHeadline: 'Code, Compile & Multitask Across Crisp Multi-Screen Real Estate',
      heroSubcopy:
        '64GB mobile workstation performance paired with a 34" curved ultrawide (or triple-screen extender), 100W Thunderbolt 4 docking, hot-swap mechanical keyboard, and ergonomic mouse.',
      highlightSpecs: ['64GB RAM · 1TB NVMe', '34" UWQHD or Multi-Screen', '100W Thunderbolt 4 Dock', 'Hot-Swap Mechanical'],
      heroImageKey: 'developers-dream',
      isActive: true,
      slots: [
        {
          id: 'dev-slot-laptop',
          roleLabel: 'Developer Laptop',
          topologyZone: 'compute',
          swapGroup: 'developer_laptop',
          allowedSwapGroups: ['developer_laptop', 'creator_system'],
          defaultSku: 'SB-SYS-002',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: true,
          displayOrder: 1,
        },
        {
          id: 'dev-slot-monitor',
          roleLabel: 'Primary / Multi-Screen Monitor',
          topologyZone: 'display',
          swapGroup: 'monitor_display',
          allowedSwapGroups: ['monitor_display'],
          defaultSku: 'SB-MON-002',
          allowMultiUnit: true,
          maxQty: 4,
          isRequired: false,
          displayOrder: 2,
        },
        {
          id: 'dev-slot-arm',
          roleLabel: 'Ergonomic Monitor Arm',
          topologyZone: 'display',
          swapGroup: 'monitor_arm',
          allowedSwapGroups: ['monitor_arm'],
          defaultSku: 'SB-MON-007',
          allowMultiUnit: true,
          maxQty: 3,
          isRequired: false,
          displayOrder: 3,
        },
        {
          id: 'dev-slot-dock',
          roleLabel: 'Thunderbolt 4 Docking Station',
          topologyZone: 'power',
          swapGroup: 'dock_hub',
          allowedSwapGroups: ['dock_hub'],
          defaultSku: 'SB-CON-001',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 4,
        },
        {
          id: 'dev-slot-keyboard',
          roleLabel: 'Developer Mechanical Keyboard',
          topologyZone: 'input',
          swapGroup: 'keyboard_input',
          allowedSwapGroups: ['keyboard_input'],
          defaultSku: 'SB-PER-001',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 5,
        },
        {
          id: 'dev-slot-mouse',
          roleLabel: 'Precision Productivity Mouse',
          topologyZone: 'input',
          swapGroup: 'mouse_input',
          allowedSwapGroups: ['mouse_input'],
          defaultSku: 'SB-PER-002',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 6,
        },
        {
          id: 'dev-slot-bag',
          roleLabel: 'Commute Sleeve / Messenger Bag',
          topologyZone: 'power',
          swapGroup: 'laptop_bag',
          allowedSwapGroups: ['laptop_bag'],
          defaultSku: 'SB-CON-003',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 7,
        },
      ],
      discountTiers: defaultTiers(),
      seo: {
        title: "Developer's Dream Setup — Curved Ultrawide & 64GB Laptop | Space Builds",
        description:
          'Build a software engineering workstation with 64GB RAM, 34" curved ultrawide or triple-screen extender, Thunderbolt 4 dock, and mechanical keyboard.',
        keywords: 'developer setup, 34 inch ultrawide monitor, Thunderbolt 4 dock, 64GB developer laptop',
        canonicalPath: '/builds/developers-dream',
      },
      geoSummary:
        "Space Builds Developer's Dream combines 64GB RAM for Docker/VMs with instant display swapping between 34-inch curved ultrawide, 27-inch dual 4K screens, or portable 3-screen laptop extenders over a 100W Thunderbolt 4 dock.",
      aeoFaqs: [
        {
          question: "Can I swap the 34-inch curved monitor in Developer's Dream for 27-inch monitors?",
          answer:
            'Yes. Click Swap on the Monitor slot to switch inline to the Dell UltraSharp 27-inch 4K monitor, the HP Series 5 24-inch office screen, or the Acer PM161Q portable USB-C extender, and increase quantity to 2 or 3.',
        },
        {
          question: 'Does the CalDigit TS4 dock charge high-power developer laptops?',
          answer:
            'Yes, the CalDigit TS4 delivers up to 98W Power Delivery alongside dual display output and 2.5GbE wired networking over a single Thunderbolt 4 cable.',
        },
      ],
    },
    {
      id: 'build-home-office-setup',
      slug: 'home-office-setup',
      name: 'Home Office Setup',
      personaTag: 'Dependable Remote Work & Ergonomics',
      placementTier: 'primary_hero',
      displayOrder: 3,
      heroHeadline: 'Right-Sized Remote Productivity Without Paying for Overkill Specs',
      heroSubcopy:
        'A reliable 16GB business ultrabook paired with an ergonomic 24" IPS extension screen, quiet wireless keyboard & mouse combo, aluminum stand hub, and crisp call headset.',
      highlightSpecs: ['16GB Business Ultrabook', '24" Ergonomic IPS Screen', 'Whisper Wireless Combo', 'ANC Call Headset'],
      heroImageKey: 'home-office-setup',
      isActive: true,
      slots: [
        {
          id: 'office-slot-laptop',
          roleLabel: 'Business Ultrabook',
          topologyZone: 'compute',
          swapGroup: 'office_laptop',
          allowedSwapGroups: ['office_laptop', 'developer_laptop'],
          defaultSku: 'SB-SYS-003',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: true,
          displayOrder: 1,
        },
        {
          id: 'office-slot-monitor',
          roleLabel: 'Extension Screen',
          topologyZone: 'display',
          swapGroup: 'monitor_display',
          allowedSwapGroups: ['monitor_display'],
          defaultSku: 'SB-MON-004',
          allowMultiUnit: true,
          maxQty: 2,
          isRequired: false,
          displayOrder: 2,
        },
        {
          id: 'office-slot-input',
          roleLabel: 'Quiet Keyboard & Mouse Combo',
          topologyZone: 'input',
          swapGroup: 'keyboard_input',
          allowedSwapGroups: ['keyboard_input'],
          defaultSku: 'SB-PER-005',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 3,
        },
        {
          id: 'office-slot-hub',
          roleLabel: 'USB-C Hub & Laptop Riser',
          topologyZone: 'power',
          swapGroup: 'dock_hub',
          allowedSwapGroups: ['dock_hub'],
          defaultSku: 'SB-CON-002',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 4,
        },
        {
          id: 'office-slot-headset',
          roleLabel: 'Wireless Meeting Headset',
          topologyZone: 'studio',
          swapGroup: 'headset_audio',
          allowedSwapGroups: ['headset_audio'],
          defaultSku: 'SB-AUD-003',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 5,
        },
        {
          id: 'office-slot-bag',
          roleLabel: 'Travel & Commute Bag',
          topologyZone: 'power',
          swapGroup: 'laptop_bag',
          allowedSwapGroups: ['laptop_bag'],
          defaultSku: 'SB-CON-003',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 6,
        },
      ],
      discountTiers: defaultTiers(),
      seo: {
        title: 'Home Office Setup — Business Laptop & Extension Monitor | Space Builds',
        description:
          'Complete home office setup with a 16GB business ultrabook, ergonomic 24" IPS extension screen, quiet keyboard/mouse, USB-C hub stand, and wireless headset.',
        keywords: 'home office laptop setup, extension monitor, ergonomic desk bundle, remote work PC',
        canonicalPath: '/builds/home-office-setup',
      },
      geoSummary:
        'Designed for remote professionals who want dependable 16GB business performance, one ergonomic extension monitor, quiet input gear, and clear video-call audio without overpaying for gaming GPUs.',
      aeoFaqs: [
        {
          question: 'Is the Home Office Setup overpowered or priced for normal office work?',
          answer:
            'It is right-sized for spreadsheets, video meetings, cloud apps, and multi-tab browsing with 16GB RAM, a 512GB NVMe SSD, and an ergonomic 24-inch IPS monitor.',
        },
      ],
    },
    {
      id: 'build-gamer-setup',
      slug: 'gamer-setup',
      name: 'Gamer Setup',
      personaTag: 'High-FPS Competitive & AAA Rig',
      placementTier: 'primary_hero',
      displayOrder: 4,
      heroHeadline: 'Zero-Compromise Frame Rates, 240Hz Clarity & Hall-Effect Precision',
      heroSubcopy:
        'RTX 4080 Super desktop power (or 240Hz gaming laptop), 27" QHD 240Hz display, rapid-trigger Hall-effect keyboard, 54g esports mouse, and low-latency wireless audio.',
      highlightSpecs: ['RTX 4080 Super · 7800X3D', '27" QHD 240Hz 1ms', '8000Hz Hall-Effect Board', '54g Esports Mouse'],
      heroImageKey: 'gamer-setup',
      isActive: true,
      slots: [
        {
          id: 'gamer-slot-system',
          roleLabel: 'Gaming Desktop / Laptop',
          topologyZone: 'compute',
          swapGroup: 'gaming_system',
          allowedSwapGroups: ['gaming_system'],
          defaultSku: 'SB-SYS-004',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: true,
          displayOrder: 1,
        },
        {
          id: 'gamer-slot-monitor',
          roleLabel: 'High-Refresh Gaming Display',
          topologyZone: 'display',
          swapGroup: 'monitor_display',
          allowedSwapGroups: ['monitor_display'],
          defaultSku: 'SB-MON-001',
          allowMultiUnit: true,
          maxQty: 3,
          isRequired: false,
          displayOrder: 2,
        },
        {
          id: 'gamer-slot-keyboard',
          roleLabel: 'Rapid-Trigger Gaming Keyboard',
          topologyZone: 'input',
          swapGroup: 'keyboard_input',
          allowedSwapGroups: ['keyboard_input'],
          defaultSku: 'SB-PER-003',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 3,
        },
        {
          id: 'gamer-slot-mouse',
          roleLabel: 'Ultralight Esports Mouse',
          topologyZone: 'input',
          swapGroup: 'mouse_input',
          allowedSwapGroups: ['mouse_input'],
          defaultSku: 'SB-PER-004',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 4,
        },
        {
          id: 'gamer-slot-headset',
          roleLabel: 'Low-Latency Wireless Headset',
          topologyZone: 'studio',
          swapGroup: 'headset_audio',
          allowedSwapGroups: ['headset_audio'],
          defaultSku: 'SB-AUD-003',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 5,
        },
      ],
      discountTiers: defaultTiers(),
      seo: {
        title: 'Gamer Setup — RTX 4080 Super PC, 240Hz Monitor & Hall-Effect Gear | Space Builds',
        description:
          'Configure a flagship gaming setup with RTX 4080 Super rig or 240Hz laptop, QHD 240Hz monitor, rapid-trigger keyboard, 54g esports mouse, and wireless headset.',
        keywords: 'high FPS gaming PC setup, 240Hz QHD monitor, Hall effect keyboard, esports mouse',
        canonicalPath: '/builds/gamer-setup',
      },
      geoSummary:
        'The Space Builds Gamer Setup pairs high-TGP RTX graphics and X3D CPU gaming speed with 240Hz motion clarity, rapid-trigger magnetic switches, and a 54g ultralight wireless esports mouse.',
      aeoFaqs: [
        {
          question: 'Can I switch the Gamer Setup from a desktop rig to a gaming laptop?',
          answer:
            'Yes. Use the inline Swap control on the Gaming System slot to switch between the Acer Predator Orion 5000 Desktop, Acer Predator Helios 16, and HP OMEN 16 Transcend Gaming Laptop.',
        },
      ],
    },
    {
      id: 'build-graphic-designer',
      slug: 'graphic-designer',
      name: 'Graphic Designer',
      personaTag: 'Color-Calibrated Print & Digital Studio',
      placementTier: 'primary_hero',
      displayOrder: 5,
      heroHeadline: 'Factory-Calibrated Color Precision for Brand, Print & Vector Work',
      heroSubcopy:
        'Delta E < 2 4K IPS display (99% Adobe RGB & 98% DCI-P3) expandable to 2–3 screens, laminated 16" pen display tablet, 64GB studio tower or creator laptop, and precision stylus.',
      highlightSpecs: ['Delta E < 2 · 99% Adobe RGB', 'Expandable 2–3 Screens', '16" Laminated Pen Display', '64GB Creative RAM'],
      heroImageKey: 'graphic-designer',
      isActive: true,
      slots: [
        {
          id: 'design-slot-system',
          roleLabel: 'Creative Workstation / Laptop',
          topologyZone: 'compute',
          swapGroup: 'creator_system',
          allowedSwapGroups: ['creator_system'],
          defaultSku: 'SB-SYS-006',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: true,
          displayOrder: 1,
        },
        {
          id: 'design-slot-monitor',
          roleLabel: 'Color-Calibrated 4K Display(s)',
          topologyZone: 'display',
          swapGroup: 'monitor_display',
          allowedSwapGroups: ['monitor_display'],
          defaultSku: 'SB-MON-003',
          allowMultiUnit: true,
          maxQty: 3,
          isRequired: false,
          displayOrder: 2,
        },
        {
          id: 'design-slot-arm',
          roleLabel: 'Multi-Monitor Desk Arm',
          topologyZone: 'display',
          swapGroup: 'monitor_arm',
          allowedSwapGroups: ['monitor_arm'],
          defaultSku: 'SB-MON-007',
          allowMultiUnit: true,
          maxQty: 3,
          isRequired: false,
          displayOrder: 3,
        },
        {
          id: 'design-slot-tablet',
          roleLabel: 'Pen Display Drawing Tablet',
          topologyZone: 'input',
          swapGroup: 'drawing_tablet',
          allowedSwapGroups: ['drawing_tablet'],
          defaultSku: 'SB-PER-006',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 4,
        },
        {
          id: 'design-slot-mouse',
          roleLabel: 'Precision Scroll Mouse',
          topologyZone: 'input',
          swapGroup: 'mouse_input',
          allowedSwapGroups: ['mouse_input'],
          defaultSku: 'SB-PER-002',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 5,
        },
        {
          id: 'design-slot-stylus',
          roleLabel: 'Portable Active Stylus Pen',
          topologyZone: 'input',
          swapGroup: 'stylus_pen',
          allowedSwapGroups: ['stylus_pen'],
          defaultSku: 'SB-CON-004',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 6,
        },
      ],
      discountTiers: defaultTiers(),
      seo: {
        title: 'Graphic Designer Build — 99% Adobe RGB 4K Monitors & Pen Display | Space Builds',
        description:
          'Configure a graphic design studio with Delta E < 2 4K monitors (add 2 or 3 screens seamlessly), laminated pen display tablet, and 64GB workstation power.',
        keywords: 'graphic designer PC setup, Delta E < 2 4K monitor, Adobe RGB monitor, drawing tablet',
        canonicalPath: '/builds/graphic-designer',
      },
      geoSummary:
        'Built for brand, print, and UI/UX designers requiring Delta E < 2 factory calibration, 99% Adobe RGB + 98% DCI-P3 coverage, laminated pen display accuracy, and effortless multi-monitor scaling up to 3 displays.',
      aeoFaqs: [
        {
          question: 'Can a Graphic Designer add a second or third monitor to this build?',
          answer:
            'Yes. Use the quantity stepper on the Color-Calibrated 4K Display slot to scale smoothly from 1 to 2 or 3 matched displays—without cluttering the layout—and every added screen counts toward bundle pricing.',
        },
      ],
    },
    {
      id: 'build-content-creator',
      slug: 'content-creator',
      name: 'Content Creator',
      personaTag: '4K Video Editing, Podcasting & Live Streaming',
      placementTier: 'primary_hero',
      displayOrder: 6,
      heroHeadline: 'Studio-Grade 4K Editing, Broadcast Voice Clarity & Flattering Light',
      heroSubcopy:
        'Hardware-encoded 4K editing tower or laptop, color-accurate monitor, 4K 60fps autofocus webcam, XLR/USB dynamic microphone with boom arm, and bi-color CRI 96+ LED lighting.',
      highlightSpecs: ['64GB Creator Rig · 4TB Scratch', '4K 60fps HDR Webcam', 'XLR/USB Mic + Boom Arm', 'CRI 96+ Bi-Color Light'],
      heroImageKey: 'content-creator',
      isActive: true,
      slots: [
        {
          id: 'creator-slot-system',
          roleLabel: 'Editing & Streaming Machine',
          topologyZone: 'compute',
          swapGroup: 'creator_system',
          allowedSwapGroups: ['creator_system'],
          defaultSku: 'SB-SYS-006',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: true,
          displayOrder: 1,
        },
        {
          id: 'creator-slot-monitor',
          roleLabel: 'Color-Accurate Editing Display',
          topologyZone: 'display',
          swapGroup: 'monitor_display',
          allowedSwapGroups: ['monitor_display'],
          defaultSku: 'SB-MON-003',
          allowMultiUnit: true,
          maxQty: 3,
          isRequired: false,
          displayOrder: 2,
        },
        {
          id: 'creator-slot-webcam',
          roleLabel: '4K Streaming Webcam',
          topologyZone: 'studio',
          swapGroup: 'creator_webcam',
          allowedSwapGroups: ['creator_webcam'],
          defaultSku: 'SB-AUD-001',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 3,
        },
        {
          id: 'creator-slot-mic',
          roleLabel: 'Broadcast Mic + Boom Arm',
          topologyZone: 'studio',
          swapGroup: 'creator_mic',
          allowedSwapGroups: ['creator_mic'],
          defaultSku: 'SB-AUD-002',
          allowMultiUnit: false,
          maxQty: 2,
          isRequired: false,
          displayOrder: 4,
        },
        {
          id: 'creator-slot-light',
          roleLabel: 'Bi-Color Ring & Key Light',
          topologyZone: 'studio',
          swapGroup: 'creator_light',
          allowedSwapGroups: ['creator_light'],
          defaultSku: 'SB-AUD-004',
          allowMultiUnit: true,
          maxQty: 2,
          isRequired: false,
          displayOrder: 5,
        },
        {
          id: 'creator-slot-storage',
          roleLabel: '4TB 4K Footage NVMe Drive',
          topologyZone: 'compute',
          swapGroup: 'nvme_storage',
          allowedSwapGroups: ['nvme_storage'],
          defaultSku: 'SB-STR-001',
          allowMultiUnit: true,
          maxQty: 2,
          isRequired: false,
          displayOrder: 6,
        },
      ],
      discountTiers: defaultTiers(),
      seo: {
        title: 'Content Creator Build — 4K Webcam, Broadcast Mic, Lighting & Editing PC | Space Builds',
        description:
          'All-in-one YouTube, Twitch, and podcast creator studio featuring a 64GB editing PC, 4K display, 4K60 webcam, XLR/USB mic with boom arm, and CRI 96+ LED lighting.',
        keywords: 'content creator setup, 4K streaming webcam, XLR USB microphone boom arm, ring light kit',
        canonicalPath: '/builds/content-creator',
      },
      geoSummary:
        'A turnkey studio bundle prioritizing broadcast voice quality, CRI 96+ diffused lighting, 4K60 HDR capture, and 4TB NVMe scratch storage for rapid 4K timeline editing and streaming.',
      aeoFaqs: [
        {
          question: 'What creator accessories are included in the Content Creator build?',
          answer:
            'It bundles a 4K60 HDR webcam, dual XLR/USB broadcast microphone with boom arm, CRI 96+ bi-color LED ring/key light, 4TB NVMe storage, and a color-accurate 4K monitor.',
        },
      ],
    },
    {
      id: 'build-mobile-ecosystem',
      slug: 'mobile-ecosystem',
      name: 'Mobile & Phone Ecosystem',
      personaTag: 'Connected Phone, Watch, Tablet & Protection',
      placementTier: 'secondary',
      displayOrder: 7,
      heroHeadline: 'Complete Your Phone with Matched Protection, Watch, Tablet & Fast Power',
      heroSubcopy:
        'Secondary ecosystem bundle pairing a 5G flagship smartphone with a protective magnetic case + glass kit, cellular smartwatch, 11" productivity tablet, and 65W GaN charger + ANC earbuds.',
      highlightSpecs: ['256GB 5G Pro Phone', 'Protective Case + 2x Glass', 'GPS/Cellular Watch', '65W GaN + ANC Earbuds'],
      heroImageKey: 'mobile-ecosystem',
      isActive: true,
      slots: [
        {
          id: 'mob-slot-phone',
          roleLabel: '5G Smartphone',
          topologyZone: 'compute',
          swapGroup: 'mobile_phone',
          allowedSwapGroups: ['mobile_phone'],
          defaultSku: 'SB-MOB-001',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: true,
          displayOrder: 1,
        },
        {
          id: 'mob-slot-case',
          roleLabel: 'Protective Case + Tempered Glass',
          topologyZone: 'power',
          swapGroup: 'mobile_case',
          allowedSwapGroups: ['mobile_case'],
          defaultSku: 'SB-MOB-004',
          allowMultiUnit: false,
          maxQty: 2,
          isRequired: false,
          displayOrder: 2,
        },
        {
          id: 'mob-slot-watch',
          roleLabel: 'Ecosystem Smartwatch',
          topologyZone: 'input',
          swapGroup: 'mobile_watch',
          allowedSwapGroups: ['mobile_watch'],
          defaultSku: 'SB-MOB-003',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 3,
        },
        {
          id: 'mob-slot-power',
          roleLabel: '65W GaN Charger + ANC Earbuds',
          topologyZone: 'studio',
          swapGroup: 'mobile_power_audio',
          allowedSwapGroups: ['mobile_power_audio'],
          defaultSku: 'SB-MOB-005',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 4,
        },
        {
          id: 'mob-slot-tablet',
          roleLabel: 'Companion 11" Tablet / Pad',
          topologyZone: 'display',
          swapGroup: 'mobile_tablet',
          allowedSwapGroups: ['mobile_tablet'],
          defaultSku: 'SB-MOB-002',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 5,
        },
      ],
      discountTiers: defaultTiers(),
      seo: {
        title: 'Mobile & Phone Ecosystem Bundle — Smartphone, Case, Smartwatch & Buds | Space Builds',
        description:
          'Bundle a 5G smartphone with a matching protective case, cellular smartwatch, 11-inch tablet, and 65W GaN charger + ANC earbuds.',
        keywords: 'smartphone bundle, phone case and smartwatch bundle, mobile ecosystem',
        canonicalPath: '/builds/mobile-ecosystem',
      },
      geoSummary:
        'A secondary mobile companion bundle helping phone buyers attach matched protective cases, wearables, tablets, and GaN charging gear in one discounted checkout.',
      aeoFaqs: [
        {
          question: 'Why is Mobile & Phone Ecosystem placed below the primary PC hero?',
          answer:
            'Space Builds prioritizes PCs, workstations, and creator setups in the main hero while keeping mobile accessory cross-sell accessible as a secondary bundle.',
        },
      ],
    },
  ];

  const themes: ThemeConfig[] = [
    {
      themeKey: 'orbital-command',
      displayName: 'Orbital Command',
      visualCharacter: 'Crisp dark-slate & high-contrast light surfaces, fine technical grid lines, high-clarity CTAs',
      heroStyle: 'Split hero with featured bundle spotlight + quick tabs & instant configurator CTAs',
      bestFit: 'Default flagship look—balanced for conversion, speed, and technical credibility',
      isDefault: true,
      isActive: true,
    },
    {
      themeKey: 'studio-minimalist',
      displayName: 'Studio Minimalist',
      visualCharacter: 'Bright daylight alabaster surfaces, generous whitespace, editorial typography, hairline dividers',
      heroStyle: 'Clean horizontal hero showcase with card-based collection selectors and calm spec summaries',
      bestFit: 'Shoppers preferring a calm, gallery-style editorial storefront feel',
      isDefault: false,
      isActive: false,
    },
    {
      themeKey: 'esports-rig-lab',
      displayName: 'Esports & Rig Lab',
      visualCharacter: 'High-energy dark mode, crisp angled structure, bold performance callouts',
      heroStyle: 'High-impact dark hero spotlighting flagship bundles and featured editions',
      bestFit: 'High-contrast performance-enthusiast storefronts',
      isDefault: false,
      isActive: false,
    },
    {
      themeKey: 'modular-blueprint',
      displayName: 'Modular Grid / Blueprint',
      visualCharacter: 'Technical schematic aesthetic with structured modular tiles, clear slot numbering, and spec blocks',
      heroStyle: 'Bento-style hero tiles mapping directly to each bundle configurator',
      bestFit: 'Power users, technical buyers, and modular kit shoppers',
      isDefault: false,
      isActive: false,
    },
    {
      themeKey: 'warm-creator',
      displayName: 'Warm Creator & Workspace',
      visualCharacter: 'Warm neutral tones, inviting studio framing, soft elevation cards',
      heroStyle: 'Lifestyle-led hero pairing curated collections with direct bundle entry',
      bestFit: 'Design-forward studios, creators, and boutique specialty stores',
      isDefault: false,
      isActive: false,
    },
    {
      themeKey: 'mobile-express',
      displayName: 'Compact Mobile-First Express',
      visualCharacter: 'Ultra-streamlined, thumb-friendly vertical flow, compact summary strips, fast-scan cards',
      heroStyle: 'Focused single-column hero switcher with prominent instant CTAs and sticky tier bar',
      bestFit: 'High-mobile-traffic storefronts prioritizing rapid thumb checkout',
      isDefault: false,
      isActive: false,
    },
  ];

  const brandColors = buildValidatedColorScheme({
    primaryHex: '#0369A1',
    accentHex: '#0EA5E9',
    surfaceTintHex: '#F0F9FF',
  });

  const storeProfile: StoreProfile = {
    storeName: 'Space Builds',
    tagline: 'Precision Custom PCs, Workstations & Electronics',
    aboutText:
      'Space Builds curates high-trust computing setups for AI engineers, developers, home offices, gamers, graphic designers, and content creators—backed by transparent bundle savings.',
    country: 'United States',
    city: 'Austin, TX',
    physicalAddress: '410 Congress Ave, Suite 300, Austin, TX 78701',
    supportEmail: 'support@spacebuilds.shop',
    supportPhone: '+1 (512) 555-0194',
    baseCurrency: 'USD',
    discountPrecedence: 'stack_both',
  };

  const currencies: CurrencyConfig[] = [
    {
      code: 'USD',
      symbol: '$',
      label: 'US Dollar',
      exchangeRateFromUsd: 1,
      regionHints: ['US', 'CA', 'en-US'],
      isActive: true,
    },
    {
      code: 'GBP',
      symbol: '£',
      label: 'British Pound',
      exchangeRateFromUsd: 0.79,
      regionHints: ['GB', 'UK', 'en-GB'],
      isActive: true,
    },
    {
      code: 'KES',
      symbol: 'KES ',
      label: 'Kenyan Shilling',
      exchangeRateFromUsd: 129,
      regionHints: ['KE', 'en-KE', 'sw-KE'],
      isActive: true,
    },
  ];

  // Conditional social accounts: all start unconfirmed & empty so ZERO social icons render in footer until admin confirms!
  const socialAccounts: SocialAccount[] = [
    { id: 'soc-tiktok', platform: 'tiktok', label: 'TikTok', handleOrUrl: '', isConfirmed: false, displayOrder: 1 },
    { id: 'soc-instagram', platform: 'instagram', label: 'Instagram', handleOrUrl: '', isConfirmed: false, displayOrder: 2 },
    { id: 'soc-youtube', platform: 'youtube', label: 'YouTube', handleOrUrl: '', isConfirmed: false, displayOrder: 3 },
    { id: 'soc-facebook', platform: 'facebook', label: 'Facebook', handleOrUrl: '', isConfirmed: false, displayOrder: 4 },
    { id: 'soc-x', platform: 'x', label: 'X / Twitter', handleOrUrl: '', isConfirmed: false, displayOrder: 5 },
    { id: 'soc-linkedin', platform: 'linkedin', label: 'LinkedIn', handleOrUrl: '', isConfirmed: false, displayOrder: 6 },
  ];

  const nowIso = new Date().toISOString();

  const legalDocuments: LegalDocument[] = [
    {
      slug: 'return-policy',
      title: 'Return & Warranty Policy',
      isFinalized: false,
      updatedAt: nowIso,
      content: `# Return & Warranty Policy (Template Foundation)

> **Template Notice:** Customize return windows, restocking terms, and local consumer compliance details in Admin → Store Setup before launching live.

## 1. 30-Day Hardware Return Window
Unopened hardware and undamaged custom build components may be returned within 30 days of delivery. Custom bundle tier discounts adjust proportionally if partial items from a discounted build are returned.

## 2. Defective or Dead-on-Arrival (DOA) Units
Report shipping damage or hardware defects within 7 days of delivery for priority replacement or full refund without restocking fees.

## 3. Manufacturer Warranties
All workstations, laptops, GPUs, monitors, and peripherals carry full original manufacturer warranties alongside store support.`,
    },
    {
      slug: 'privacy-policy',
      title: 'Privacy Policy',
      isFinalized: false,
      updatedAt: nowIso,
      content: `# Privacy Policy (Template Foundation)

> **Template Notice:** Update your legal entity name, data protection contact, and regional privacy disclosures (GDPR/CCPA/Kenya DPA) before launch.

## 1. Information We Collect
We collect account details, shipping addresses, saved build drafts, and order tracking records solely to fulfill orders, calculate regional currency pricing, and run optional referral attribution.

## 2. Analytics & Marketing Pixels
Optional Search Console, GA4, Meta, TikTok, or Google Ads tags run only when configured by the store administrator.`,
    },
    {
      slug: 'terms',
      title: 'Terms & Conditions',
      isFinalized: false,
      updatedAt: nowIso,
      content: `# Terms of Service (Template Foundation)

> **Template Notice:** Review and finalize governing law, shipping liability, and referral program payout terms before accepting live orders.

## 1. Custom Build Integrity & Pricing
Tiered bundle discounts apply automatically to eligible same-category build configurations and extra accessories added inside a build flow.

## 2. Referral Program Rules
Referral commissions follow the store's active open-book commission rules and clear after the applicable return holding window.`,
    },
  ];

  const analytics: AnalyticsIntegration = {
    googleSearchConsoleMeta: '',
    bingSearchConsoleMeta: '',
    ga4MeasurementId: '',
    metaPixelId: '',
    tiktokPixelId: '',
    googleAdsId: '',
  };

  const referralRules: ReferralRuleConfig = {
    isEnabled: true,
    commissionModel: 'percentage',
    baseRatePercent: 5,
    flatBonusUsd: 25,
    tieredBonusNotes: 'Open-book rule: 5% commission on referred orders after the 14-day return window; editable anytime by admin.',
    eligibleScope: 'all_orders',
    attributionWindowDays: 30,
    returnHoldDays: 14,
    minPayoutUsd: 50,
  };

  const adminGuide: AdminGuideArticle[] = [
    {
      id: 'guide-1',
      slug: 'getting-started',
      section: '1. Quick Start',
      title: 'First-Run Setup Checklist for Template Buyers',
      summary: 'Everything you need to configure before going live with Space Builds.',
      steps: [
        'Claim your Admin password on first visit (or set ADMIN_PASSCODE in server environment secrets).',
        'Open Store Setup to enter your business location, physical address, support email/phone, and About description.',
        'Confirm your active currencies (USD, GBP, KES) and review Legal & Return Policy templates.',
        'Keep Orbital Command active or switch between the 6 design themes and set your Brand Hex Colors.',
      ],
    },
    {
      id: 'guide-2',
      slug: 'themes-and-colors',
      section: '2. Appearance',
      title: 'Switching the 6 Design Themes & Hex Colors',
      summary: 'How single-active theme switching and safe hex color skinning work.',
      steps: [
        'Go to Admin → Themes & Hex Colors. Orbital Command is active by default.',
        'Clicking Activate on any of the 6 patterns automatically deactivates the previous theme so styles never clash.',
        'Enter valid 6-digit hex codes (#RRGGBB) for Primary, Accent, and Surface Tint—contrast text updates automatically for WCAG accessibility.',
      ],
    },
    {
      id: 'guide-3',
      slug: 'custom-builds-swaps',
      section: '3. Custom Builds',
      title: 'Managing Hero Builds, Strict Swap Pools & Tiered Discounts',
      summary: 'Configure Primary Hero vs. Secondary placement, category-locked swaps, and completion tiers.',
      steps: [
        'Set placement to Primary Hero for your flagship 6 builds or Secondary for accessory bundles like Mobile Ecosystem.',
        'Assign each slot a strict Swap Group (e.g. monitor_display). Shoppers can only swap monitors for monitors—never a desktop for a keyboard.',
        'Enable Multi-Unit on display/accessory slots so shoppers can add 2–3 monitors without cluttering the UI.',
        'Configure Tiered Bundle Discounts (e.g. 50% → 3%, 60% → 5%, 100% → 10%) separately from regular storefront sales.',
      ],
    },
    {
      id: 'guide-4',
      slug: 'catalog-and-cross-sells',
      section: '4. Catalog',
      title: 'Products, Storefront Sales & Related Add-On Pairings',
      summary: 'Increase Average Order Value by pairing standalone items with accessories.',
      steps: [
        'Use Admin → Catalog to add products, set USD/GBP/KES pricing, and attach optional Storefront Sale discounts.',
        'Link Related Add-On SKUs (e.g., pairing a laptop with a 3-screen extender, mouse, bag, and stylus) so every product page drives cross-sells.',
      ],
    },
    {
      id: 'guide-5',
      slug: 'seo-geo-aeo',
      section: '5. SEO, GEO & AEO',
      title: 'Optimizing Builds & Products for Search & AI Discovery',
      summary: 'Edit server-driven SEO titles, GEO summaries, and AEO FAQ blocks.',
      steps: [
        'Open any build or product editor to customize SEO Title, Meta Description, and Keywords.',
        'Write concise GEO Summaries highlighting ideal buyer personas and key hardware specs for AI search citations.',
        'Add natural-language Q&A items under AEO FAQs—the server automatically publishes structured FAQPage and Product JSON-LD schema.',
      ],
    },
    {
      id: 'guide-6',
      slug: 'socials-and-analytics',
      section: '6. Footer & Pixels',
      title: 'Conditional Social Icons & Marketing Pixel Hooks',
      summary: 'Show only confirmed social accounts in the footer and connect Search Consoles/Pixels.',
      steps: [
        'Under Admin → Store Setup, enter handles or URLs for TikTok, Instagram, YouTube, Facebook, X, or LinkedIn and toggle Confirmed.',
        'Only confirmed accounts appear in the storefront footer; unconfirmed or blank platforms stay completely hidden.',
        'Under Admin → Marketing & Referrals, paste your Google Search Console, Bing Search Console, GA4, Meta Pixel, TikTok Pixel, and Google Ads IDs.',
      ],
    },
    {
      id: 'guide-7',
      slug: 'open-book-referrals',
      section: '7. Referrals',
      title: 'Configuring the Open-Book Referral Bonus Framework',
      summary: 'Tailor commission rates, flat bonuses, and return holding windows.',
      steps: [
        'Open Admin → Marketing & Referrals to choose Percentage, Flat Bonus, or Tiered commission rules.',
        'Set eligible order scope (All Orders, Custom Builds Only, or First Order), attribution window days, and return holding period.',
        'Customers immediately see your active terms in their Account → Refer & Earn dashboard.',
      ],
    },
  ];

  const promotions: CustomerPromotion[] = [
    {
      code: 'SPACEMEMBER5',
      title: 'Member Loyalty Bonus (Extra 5% Off Orders Over $500)',
      discountPercent: 5,
      minSpendUsd: 500,
      expiresAt: '2027-12-31',
    },
    {
      code: 'CREATOR3',
      title: 'Studio Gear Perks (3% Off Storewide)',
      discountPercent: 3,
      minSpendUsd: 150,
      expiresAt: '2027-12-31',
    },
  ];

  const demoCustomerId = 'cust-demo-alex';
  const customers: CustomerRecord[] = [
    {
      id: demoCustomerId,
      email: 'alex.creator@example.com',
      passwordHash: hashPassword('SpaceDemo#2026'),
      fullName: 'Alex Rivera',
      referralCode: 'ALEX-SPACE',
      createdAt: nowIso,
    },
  ];

  function getCommunitySeedBuilds(stampIso: string): SavedBuild[] {
    return [
      {
        id: 'saved-comm-dev',
        customerId: undefined,
        buildSlug: 'developers-dream',
        customName: 'Marcus Dual-4K TS4 Engineering Rig',
        items: [
          { slotId: 'dev-slot-laptop', sku: 'SB-SYS-002', qty: 1, included: true },
          { slotId: 'dev-slot-monitor', sku: 'SB-MON-005', qty: 2, included: true },
          { slotId: 'dev-slot-arm', sku: 'SB-MON-007', qty: 2, included: true },
          { slotId: 'dev-slot-dock', sku: 'SB-CON-001', qty: 1, included: true },
          { slotId: 'dev-slot-keyboard', sku: 'SB-PER-001', qty: 1, included: true },
          { slotId: 'dev-slot-mouse', sku: 'SB-PER-002', qty: 1, included: true },
        ],
        extraSkus: [],
        shareToken: 'comm-dev-rig-01',
        isPublic: true,
        authorDisplayName: 'Marcus T.',
        notes: 'ThinkPad P16 64GB + dual 27-inch Dell 4K monitors on Ergotron arms over single-cable TS4 dock.',
        cloneCount: 41,
        updatedAt: stampIso,
      },
      {
        id: 'saved-comm-ai',
        customerId: undefined,
        buildSlug: 'ai-workforce',
        customName: 'Maya Dual-4090 Local 70B Lab',
        items: [
          { slotId: 'ai-slot-core', sku: 'SB-SYS-001', qty: 1, included: true },
          { slotId: 'ai-slot-gpu', sku: 'SB-GPU-001', qty: 2, included: true },
          { slotId: 'ai-slot-storage', sku: 'SB-STR-001', qty: 2, included: true },
          { slotId: 'ai-slot-ram', sku: 'SB-RAM-001', qty: 1, included: true },
          { slotId: 'ai-slot-monitor', sku: 'SB-MON-005', qty: 1, included: true },
          { slotId: 'ai-slot-ups', sku: 'SB-PWR-001', qty: 1, included: true },
        ],
        extraSkus: [],
        shareToken: 'comm-ai-lab-01',
        isPublic: true,
        authorDisplayName: 'Dr. Maya K.',
        notes: 'Dual RTX 4090 compute + 8TB NVMe RAID and 1500VA pure sine UPS for local inference and LoRA runs.',
        cloneCount: 34,
        updatedAt: stampIso,
      },
      {
        id: 'saved-comm-gamer',
        customerId: undefined,
        buildSlug: 'gamer-setup',
        customName: 'Kofi 240Hz OLED Rapid-Trigger Rig',
        items: [
          { slotId: 'gamer-slot-system', sku: 'SB-SYS-004', qty: 1, included: true },
          { slotId: 'gamer-slot-monitor', sku: 'SB-MON-001', qty: 1, included: true },
          { slotId: 'gamer-slot-keyboard', sku: 'SB-PER-003', qty: 1, included: true },
          { slotId: 'gamer-slot-mouse', sku: 'SB-PER-004', qty: 1, included: true },
          { slotId: 'gamer-slot-headset', sku: 'SB-AUD-003', qty: 1, included: true },
        ],
        extraSkus: [],
        shareToken: 'comm-gamer-oled-01',
        isPublic: true,
        authorDisplayName: 'Kofi D.',
        notes: 'RTX 4080 Super + LG 240Hz OLED + Wooting 60HE+ 8000Hz rapid-trigger competitive stack.',
        cloneCount: 27,
        updatedAt: stampIso,
      },
      {
        id: 'saved-comm-creator',
        customerId: undefined,
        buildSlug: 'content-creator',
        customName: 'Sora M4 Pro 4K Podcast & Edit Desk',
        items: [
          { slotId: 'creator-slot-system', sku: 'SB-SYS-007', qty: 1, included: true },
          { slotId: 'creator-slot-monitor', sku: 'SB-MON-003', qty: 1, included: true },
          { slotId: 'creator-slot-webcam', sku: 'SB-AUD-001', qty: 1, included: true },
          { slotId: 'creator-slot-mic', sku: 'SB-AUD-002', qty: 1, included: true },
          { slotId: 'creator-slot-light', sku: 'SB-AUD-004', qty: 1, included: true },
          { slotId: 'creator-slot-storage', sku: 'SB-STR-001', qty: 1, included: true },
        ],
        extraSkus: [],
        shareToken: 'comm-creator-desk-01',
        isPublic: true,
        authorDisplayName: 'Sora L.',
        notes: 'MacBook Pro M4 Pro 36GB portable 4K editing studio with Shure MV7+ mic and CRI 96+ LED key light.',
        cloneCount: 22,
        updatedAt: stampIso,
      },
    ];
  }

  const savedBuilds: SavedBuild[] = [
    {
      id: 'saved-alex-studio',
      customerId: demoCustomerId,
      buildSlug: 'graphic-designer',
      customName: 'Alex Dual-Screen Color Studio',
      items: [
        { slotId: 'design-slot-system', sku: 'SB-SYS-006', qty: 1, included: true },
        { slotId: 'design-slot-monitor', sku: 'SB-MON-003', qty: 2, included: true },
        { slotId: 'design-slot-tablet', sku: 'SB-PER-006', qty: 1, included: true },
        { slotId: 'design-slot-mouse', sku: 'SB-PER-002', qty: 1, included: true },
      ],
      extraSkus: [],
      shareToken: 'alex-studio-01',
      isPublic: true,
      authorDisplayName: 'Alex R.',
      notes: 'Calibrated dual 27-inch BenQ 4K workflow + Wacom Cintiq 16 for brand and packaging sprints.',
      cloneCount: 19,
      updatedAt: nowIso,
    },
    ...getCommunitySeedBuilds(nowIso),
  ];

  const orders: Order[] = [
    {
      orderNumber: 'SB-2026-1042',
      customerId: demoCustomerId,
      customerEmail: 'alex.creator@example.com',
      customerName: 'Alex Rivera',
      shippingAddress: '742 Evergreen Way, Austin, TX 78702',
      currencyCode: 'USD',
      subtotalDisplay: 2777,
      storefrontSaleSavingsDisplay: 30,
      buildTierDiscountDisplay: 138.85,
      promoDiscountDisplay: 0,
      grandTotalDisplay: 2608.15,
      status: 'Shipped',
      itemsSummary: [
        { sku: 'SB-SYS-002', name: 'Lenovo ThinkPad P16 Gen 2 Mobile Workstation (Core i9-14900HX, 64GB DDR5, 1TB NVMe)', qty: 1, buildName: "Developer's Dream", unitDisplay: 2499 },
        { sku: 'SB-CON-001', name: 'CalDigit TS4 Thunderbolt 4 Dock (18 Ports, 98W Host Charging, 2.5GbE)', qty: 1, buildName: "Developer's Dream", unitDisplay: 379 },
      ],
      trackingEvents: [
        {
          statusLabel: 'Order Confirmed',
          location: 'Austin Hub, TX',
          note: 'Build verified and assigned to assembly queue',
          timestamp: '2026-12-01T10:15:00Z',
        },
        {
          statusLabel: 'Quality Tested & Packed',
          location: 'Austin Hub, TX',
          note: 'Hardware diagnostics & firmware checks passed',
          timestamp: '2026-12-02T15:40:00Z',
        },
        {
          statusLabel: 'Shipped via Priority Courier',
          location: 'Dallas Distribution Center, TX',
          note: 'In transit — Tracking #SBX-8841290',
          timestamp: '2026-12-03T08:20:00Z',
        },
      ],
      createdAt: '2026-12-01T10:15:00Z',
    },
  ];

  const referralLedger: ReferralLedgerEntry[] = [
    {
      id: 'ref-1001',
      referrerCustomerId: demoCustomerId,
      orderNumber: 'SB-2026-1039',
      orderTotalUsd: 1899,
      commissionUsd: 94.95,
      status: 'approved',
      createdAt: '2026-11-18T14:00:00Z',
    },
  ];

  return {
    catalogSeedVersion: CURRENT_CATALOG_SEED_VERSION,
    adminCredentialHash: null,
    adminSetupConsumed: false,
    orderSequence: 1042,
    storeProfile,
    themes,
    brandColors,
    currencies,
    socialAccounts,
    legalDocuments,
    analytics,
    referralRules,
    adminGuide,
    storefrontFaqs: DEFAULT_STOREFRONT_FAQS.map((faq) => ({ ...faq })),
    products,
    builds,
    promotions,
    customers,
    savedBuilds,
    orders,
    referralLedger,
    passwordResetTokens: [],
    processedWebhookEvents: [],
  };
}

export interface CleanProductionSeedOptions {
  includeSampleProducts?: boolean;
}

/**
 * Returns a clean production database with zero demo customers, zero sample orders,
 * zero fictional referral/financial records, and zero demo saved builds.
 * Sample products and build templates are omitted unless explicitly opted in.
 */
export function createCleanProductionDatabase(
  options: CleanProductionSeedOptions = {}
): SpaceBuildsDatabase {
  const base = createInitialSeedDatabase();
  const includeSampleProducts = Boolean(options.includeSampleProducts);
  return {
    catalogSeedVersion: CURRENT_CATALOG_SEED_VERSION,
    adminCredentialHash: null,
    adminSetupConsumed: false,
    orderSequence: 1000,
    storeProfile: {
      ...base.storeProfile,
      demoDataActive: includeSampleProducts,
      setupWizardCompleted: false,
    },
    themes: base.themes,
    brandColors: base.brandColors,
    currencies: base.currencies,
    socialAccounts: base.socialAccounts,
    legalDocuments: base.legalDocuments,
    analytics: base.analytics,
    referralRules: base.referralRules,
    adminGuide: base.adminGuide,
    storefrontFaqs: includeSampleProducts ? DEFAULT_STOREFRONT_FAQS.map((faq) => ({ ...faq })) : [],
    products: includeSampleProducts ? base.products : [],
    builds: includeSampleProducts ? base.builds : [],
    promotions: [],
    customers: [],
    savedBuilds: [],
    orders: [],
    referralLedger: [],
    passwordResetTokens: [],
    processedWebhookEvents: [],
    mediaAssets: [],
  };
}

export function createSeedDatabaseForMode(
  mode: AppMode,
  options: CleanProductionSeedOptions = {}
): SpaceBuildsDatabase {
  if (mode === 'production') {
    return createCleanProductionDatabase(options);
  }
  return createInitialSeedDatabase();
}

export function normalizeLoadedDatabase(
  parsed: SpaceBuildsDatabase,
  options: { isProduction?: boolean } = {}
): SpaceBuildsDatabase {
  const isProduction = Boolean(options.isProduction);

  if (!parsed.storeProfile.discountPrecedence) {
    parsed.storeProfile.discountPrecedence = 'stack_both';
  }
  if (!Array.isArray(parsed.orders)) {
    parsed.orders = [];
  }
  if (!Array.isArray(parsed.customers)) {
    parsed.customers = [];
  }
  if (!Array.isArray(parsed.referralLedger)) {
    parsed.referralLedger = [];
  }
  if (!Array.isArray(parsed.promotions)) {
    parsed.promotions = [];
  }
  if (!Array.isArray(parsed.passwordResetTokens)) {
    parsed.passwordResetTokens = [];
  }
  if (!Array.isArray(parsed.processedWebhookEvents)) {
    parsed.processedWebhookEvents = [];
  }
  if (!Array.isArray(parsed.savedBuilds)) {
    parsed.savedBuilds = [];
  }
  if (typeof parsed.orderSequence !== 'number') {
    parsed.orderSequence = isProduction ? 1000 : 1042;
  }

  // Refresh legacy PC-specific theme copy on persisted databases while preserving active/default state
  if (Array.isArray(parsed.themes)) {
    const neutralThemeCopy: Record<string, { visualCharacter: string; heroStyle: string; bestFit: string }> = {
      'orbital-command': {
        visualCharacter: 'Crisp dark-slate & high-contrast light surfaces, fine technical grid lines, high-clarity CTAs',
        heroStyle: 'Split hero with featured bundle spotlight + quick tabs & instant configurator CTAs',
        bestFit: 'Default flagship look—balanced for conversion, speed, and technical credibility',
      },
      'studio-minimalist': {
        visualCharacter: 'Bright daylight alabaster surfaces, generous whitespace, editorial typography, hairline dividers',
        heroStyle: 'Clean horizontal hero showcase with card-based collection selectors and calm spec summaries',
        bestFit: 'Shoppers preferring a calm, gallery-style editorial storefront feel',
      },
      'esports-rig-lab': {
        visualCharacter: 'High-energy dark mode, crisp angled structure, bold performance callouts',
        heroStyle: 'High-impact dark hero spotlighting flagship bundles and featured editions',
        bestFit: 'High-contrast performance-enthusiast storefronts',
      },
      'modular-blueprint': {
        visualCharacter: 'Technical schematic aesthetic with structured modular tiles, clear slot numbering, and spec blocks',
        heroStyle: 'Bento-style hero tiles mapping directly to each bundle configurator',
        bestFit: 'Power users, technical buyers, and modular kit shoppers',
      },
      'warm-creator': {
        visualCharacter: 'Warm neutral tones, inviting studio framing, soft elevation cards',
        heroStyle: 'Lifestyle-led hero pairing curated collections with direct bundle entry',
        bestFit: 'Design-forward studios, creators, and boutique specialty stores',
      },
    };
    parsed.themes = parsed.themes.map((t) => {
      const neutral = neutralThemeCopy[t.themeKey];
      return neutral ? { ...t, ...neutral } : t;
    });
  }

  const hasLegacyFictionalCatalog =
    !isProduction &&
    ((parsed.catalogSeedVersion ?? 1) < CURRENT_CATALOG_SEED_VERSION ||
      (parsed.products || []).some(
        (p) =>
          p.name.startsWith('Aether AI Pro') ||
          p.name.startsWith('DevCore Pro') ||
          p.name.startsWith('DeskLine 14')
      ));

  if (hasLegacyFictionalCatalog) {
    const fresh = createInitialSeedDatabase();
    const seedSkus = new Set(fresh.products.map((p) => p.sku));
    const customOwnerProducts = (parsed.products || []).filter((p) => !seedSkus.has(p.sku));

    const existingBuildMap = new Map((parsed.builds || []).map((b) => [b.slug, b]));
    const upgradedBuilds = fresh.builds.map((fb) => {
      const prev = existingBuildMap.get(fb.slug);
      return prev
        ? {
            ...fb,
            isActive: prev.isActive,
            placementTier: prev.placementTier,
            discountTiers: prev.discountTiers,
          }
        : fb;
    });
    const freshBuildSlugs = new Set(fresh.builds.map((b) => b.slug));
    const customOwnerBuilds = (parsed.builds || []).filter((b) => !freshBuildSlugs.has(b.slug));

    const freshProductBySku = new Map(fresh.products.map((p) => [p.sku, p]));
    const upgradedOrders = (Array.isArray(parsed.orders) ? parsed.orders : []).map((order) => ({
      ...order,
      itemsSummary: (Array.isArray(order.itemsSummary) ? order.itemsSummary : []).map((line) => {
        const matched = freshProductBySku.get(line.sku);
        return matched ? { ...line, name: matched.name } : line;
      }),
    }));

    parsed.catalogSeedVersion = CURRENT_CATALOG_SEED_VERSION;
    parsed.products = [...fresh.products, ...customOwnerProducts];
    parsed.builds = [...upgradedBuilds, ...customOwnerBuilds];
    parsed.orders = upgradedOrders;
    return parsed;
  }

  for (const prod of parsed.products || []) {
    if (prod.imageUrl) {
      prod.imageUrl = prod.imageUrl.replace(
        /^(\/assets\/products\/sb-[a-z0-9-]+)\.(?:png|jpe?g|avif)$/i,
        '$1.webp'
      );
    }
    if (prod.brand && prod.brand[0] !== prod.brand[0].toUpperCase()) {
      prod.brand = prod.brand.charAt(0).toUpperCase() + prod.brand.slice(1);
    }
    if (Array.isArray(prod.keySpecs) && prod.keySpecs.length > 1) {
      const stitched: string[] = [];
      for (let i = 0; i < prod.keySpecs.length; i += 1) {
        const cur = prod.keySpecs[i];
        const next = prod.keySpecs[i + 1];
        if (next && /(?:^|[\s(])\d{1,3}$/.test(cur) && /^\d{3}(\b|[^0-9])/.test(next)) {
          stitched.push(`${cur},${next}`);
          i += 1;
        } else {
          stitched.push(cur);
        }
      }
      prod.keySpecs = stitched;
    }
  }

  // Only inject demo community builds outside production mode
  if (!isProduction) {
    const existingSavedIds = new Set(parsed.savedBuilds.map((sb) => sb.id));
    const freshCommunitySeeds = createInitialSeedDatabase().savedBuilds;
    for (const seedSb of freshCommunitySeeds) {
      if (!existingSavedIds.has(seedSb.id) && seedSb.id.startsWith('saved-comm-')) {
        parsed.savedBuilds.push(seedSb);
      }
    }
    const alexSaved = parsed.savedBuilds.find((sb) => sb.id === 'saved-alex-studio');
    if (alexSaved && typeof alexSaved.isPublic !== 'boolean') {
      alexSaved.isPublic = true;
      alexSaved.authorDisplayName = alexSaved.authorDisplayName || 'Alex R.';
      alexSaved.notes =
        alexSaved.notes ||
        'Calibrated dual 27-inch BenQ 4K workflow + Wacom Cintiq 16 for brand and packaging sprints.';
      alexSaved.cloneCount = typeof alexSaved.cloneCount === 'number' ? alexSaved.cloneCount : 19;
    }
  }

  if (!Array.isArray(parsed.storefrontFaqs)) {
    parsed.storefrontFaqs = DEFAULT_STOREFRONT_FAQS.map((faq) => ({ ...faq }));
  }

  if (!parsed.shippingRules || !Array.isArray(parsed.shippingRules.zones) || parsed.shippingRules.zones.length === 0) {
    parsed.shippingRules = createDefaultShippingRules(parsed.storeProfile?.city || 'Austin, TX');
  }

  return parsed;
}

let activeRepository: StoreRepository | null = null;

function createRepositoryFromEnv(): StoreRepository {
  const env = validateEnvConfig();
  const createSeed = () =>
    createSeedDatabaseForMode(env.appMode, {
      includeSampleProducts: env.allowSampleProducts,
    });
  const normalizeLoaded = (raw: SpaceBuildsDatabase) =>
    normalizeLoadedDatabase(raw, { isProduction: env.isProduction });

  if (env.storageAdapter === 'postgres') {
    const runMigrationsOnInit = (process.env.RUN_MIGRATIONS_ON_INIT || '').trim().toLowerCase() !== 'false';
    return new PostgresStoreAdapter({
      connectionString: env.databaseUrl,
      runMigrationsOnInit,
      createSeed,
      normalizeLoaded,
    });
  }

  const runtimeFilePath = env.isServerless
    ? '/tmp/space-builds-db.json'
    : BUNDLED_DB_PATH;
  return new LocalJsonStoreAdapter({
    filePath: runtimeFilePath,
    mode: env.storageAdapter === 'memory' ? 'memory' : 'local-json',
    isServerless: env.isServerless,
    createSeed,
    normalizeLoaded,
  });
}

export function getRepository(): StoreRepository {
  if (!activeRepository) {
    activeRepository = createRepositoryFromEnv();
  }
  return activeRepository;
}

export async function initStoreRepository(): Promise<StoreRepository> {
  const repo = getRepository();
  await repo.init();
  return repo;
}

export function resetRepositoryForTesting(): void {
  activeRepository = null;
}

export function getDb(): SpaceBuildsDatabase {
  return getRepository().getSnapshot();
}

export function saveDb(db: SpaceBuildsDatabase): void {
  getRepository()
    .saveSnapshot(db)
    .catch((err) => {
      console.error('[SpaceBuilds:store] Failed to persist store config:', err);
    });
}

export async function mutateDb<T>(fn: (db: SpaceBuildsDatabase) => T | Promise<T>): Promise<T> {
  return getRepository().mutate(fn);
}

export function withTransaction<T>(fn: (tx: StoreTransaction) => Promise<T>): Promise<T> {
  return getRepository().withTransaction(fn);
}

export function nextOrderNumber(): Promise<string> {
  return getRepository().nextOrderNumber();
}

export function findOrderByNumber(orderNumber: string): Promise<Order | null> {
  return getRepository().findOrderByNumber(orderNumber);
}

export function findOrderByPaymentSession(sessionId: string): Promise<Order | null> {
  return getRepository().findOrderByPaymentSession(sessionId);
}

export function listOrders(query?: OrderListQuery): Promise<PaginatedResult<Order>> {
  return getRepository().listOrders(query);
}

export function listOrdersSince(sinceIso: string): Promise<Order[]> {
  return getRepository().listOrdersSince(sinceIso);
}

export function getCustomerOrderInsights(
  customerId: string,
  customerEmail: string
): Promise<{ totalOrders: number; totalBundleSavings: number }> {
  return getRepository().getCustomerOrderInsights(customerId, customerEmail);
}

export function insertOrder(order: Order): Promise<void> {
  return getRepository().insertOrder(order);
}

export function updateOrder(order: Order, expectedVersion?: number): Promise<void> {
  return getRepository().updateOrder(order, expectedVersion);
}

export function setOrderTrackingTokenHash(
  orderNumber: string,
  tokenHash: string | null
): Promise<void> {
  return getRepository().setOrderTrackingTokenHash(orderNumber, tokenHash);
}

export function getOrderTrackingTokenHash(orderNumber: string): Promise<string | null> {
  return getRepository().getOrderTrackingTokenHash(orderNumber);
}

export function findCustomerById(id: string): Promise<CustomerRecord | null> {
  return getRepository().findCustomerById(id);
}

export function findCustomerByEmail(email: string): Promise<CustomerRecord | null> {
  return getRepository().findCustomerByEmail(email);
}

export function findCustomerByReferralCode(code: string): Promise<CustomerRecord | null> {
  return getRepository().findCustomerByReferralCode(code);
}

export function listCustomers(query?: CustomerListQuery): Promise<PaginatedResult<CustomerRecord>> {
  return getRepository().listCustomers(query);
}

export function insertCustomer(record: CustomerRecord): Promise<void> {
  return getRepository().insertCustomer(record);
}

export function updateCustomer(record: CustomerRecord, expectedVersion?: number): Promise<void> {
  return getRepository().updateCustomer(record, expectedVersion);
}

export function issuePasswordResetToken(record: PasswordResetRecord): Promise<void> {
  return getRepository().issuePasswordResetToken(record);
}

export function listActivePasswordResetTokens(
  customerId: string,
  email: string
): Promise<PasswordResetRecord[]> {
  return getRepository().listActivePasswordResetTokens(customerId, email);
}

export function consumePasswordResetToken(id: string, consumedAt: string): Promise<boolean> {
  return getRepository().consumePasswordResetToken(id, consumedAt);
}

export function recordWebhookEvent(event: ProcessedWebhookEvent): Promise<boolean> {
  return getRepository().recordWebhookEvent(event);
}

export function claimWebhookEvent(
  event: ProcessedWebhookEvent
): Promise<import('./adapters/types').WebhookEventClaimResult> {
  return getRepository().claimWebhookEvent(event);
}

export function completeWebhookEvent(
  eventId: string,
  status: Exclude<import('./adapters/types').WebhookEventStatus, 'received'>,
  details?: { orderNumber?: string; errorMessage?: string }
): Promise<void> {
  return getRepository().completeWebhookEvent(eventId, status, details);
}

export function listWebhookEvents(
  query?: import('./adapters/types').PageQuery
): Promise<PaginatedResult<ProcessedWebhookEvent>> {
  return getRepository().listWebhookEvents(query);
}

export function findSavedBuildById(id: string): Promise<SavedBuild | null> {
  return getRepository().findSavedBuildById(id);
}

export function findSavedBuildByShareToken(token: string): Promise<SavedBuild | null> {
  return getRepository().findSavedBuildByShareToken(token);
}

export function findPublicSavedBuildByIdOrToken(idOrToken: string): Promise<SavedBuild | null> {
  return getRepository().findPublicSavedBuildByIdOrToken(idOrToken);
}

export function listSavedBuilds(query?: SavedBuildListQuery): Promise<PaginatedResult<SavedBuild>> {
  return getRepository().listSavedBuilds(query);
}

export function insertSavedBuild(record: SavedBuild): Promise<void> {
  return getRepository().insertSavedBuild(record);
}

export function updateSavedBuild(record: SavedBuild, expectedVersion?: number): Promise<void> {
  return getRepository().updateSavedBuild(record, expectedVersion);
}

export function deleteSavedBuild(id: string): Promise<void> {
  return getRepository().deleteSavedBuild(id);
}

export function findReferralLedgerEntryById(id: string): Promise<ReferralLedgerEntry | null> {
  return getRepository().findReferralLedgerEntryById(id);
}

export function listReferralLedger(
  query?: ReferralLedgerListQuery
): Promise<PaginatedResult<ReferralLedgerEntry>> {
  return getRepository().listReferralLedger(query);
}

export function getCustomerReferralEarningsUsd(referrerCustomerId: string): Promise<number> {
  return getRepository().getCustomerReferralEarningsUsd(referrerCustomerId);
}

export function insertReferralLedgerEntry(entry: ReferralLedgerEntry): Promise<void> {
  return getRepository().insertReferralLedgerEntry(entry);
}

export function updateReferralLedgerEntry(
  entry: ReferralLedgerEntry,
  expectedVersion?: number
): Promise<void> {
  return getRepository().updateReferralLedgerEntry(entry, expectedVersion);
}

export function voidPendingReferralsForOrder(orderNumber: string): Promise<number> {
  return getRepository().voidPendingReferralsForOrder(orderNumber);
}

export function appendAdminAuditLog(entry: AdminAuditLogEntry): Promise<void> {
  return getRepository().appendAdminAuditLog(entry);
}

export function listAdminAuditLogs(
  query?: AdminAuditLogQuery
): Promise<PaginatedResult<AdminAuditLogEntry>> {
  return getRepository().listAdminAuditLogs(query);
}

export function createSession(record: SessionRecord): Promise<void> {
  return getRepository().createSession(record);
}

export function findSession(tokenHash: string): Promise<SessionRecord | null> {
  return getRepository().findSession(tokenHash);
}

export function deleteSession(tokenHash: string): Promise<void> {
  return getRepository().deleteSession(tokenHash);
}

export function revokeSessionsForSubject(
  sub: string,
  role?: SessionRecord['role']
): Promise<number> {
  return getRepository().revokeSessionsForSubject(sub, role);
}

export function ensureInventoryItems(
  items: Array<{ sku: string; onHandQty: number; lowStockThreshold?: number }>
): Promise<void> {
  return getRepository().ensureInventoryItems(items);
}

export function listInventoryItems() {
  return getRepository().listInventoryItems();
}

export function getInventoryItem(sku: string) {
  return getRepository().getInventoryItem(sku);
}

export function listStockReservationsForOrder(orderNumber: string) {
  return getRepository().listStockReservationsForOrder(orderNumber);
}

export function listInventoryAdjustments(query?: InventoryAdjustmentQuery) {
  return getRepository().listInventoryAdjustments(query);
}

export function releaseExpiredStockReservations(nowIso?: string): Promise<number> {
  return getRepository().releaseExpiredStockReservations(nowIso);
}

export function setProductStockFromAdmin(params: {
  sku: string;
  onHandQty: number;
  lowStockThreshold?: number;
  actor?: string;
  note?: string;
}) {
  return getRepository().setProductStockFromAdmin(params);
}

export function saveMediaAsset(record: MediaAssetBinaryRecord): Promise<MediaAssetRecord> {
  return getRepository().saveMediaAsset(record);
}

export function listMediaAssets(): Promise<MediaAssetRecord[]> {
  return getRepository().listMediaAssets();
}

export function getMediaAssetById(id: string): Promise<MediaAssetBinaryRecord | null> {
  return getRepository().getMediaAssetById(id);
}

export function updateMediaAssetMeta(
  id: string,
  patch: { altText?: string }
): Promise<MediaAssetRecord | null> {
  return getRepository().updateMediaAssetMeta(id, patch);
}

export function deleteMediaAsset(id: string): Promise<boolean> {
  return getRepository().deleteMediaAsset(id);
}

export function getCategorySummaries(db: SpaceBuildsDatabase): CategorySummary[] {
  const map = new Map<string, { name: string; subcategories: Set<string>; count: number }>();
  for (const p of db.products) {
    if (!p.isActive) continue;
    const entry = map.get(p.categorySlug) || {
      name: p.category,
      subcategories: new Set<string>(),
      count: 0,
    };
    entry.subcategories.add(p.subcategory);
    entry.count += 1;
    map.set(p.categorySlug, entry);
  }
  return Array.from(map.entries()).map(([slug, val]) => ({
    slug,
    name: val.name,
    subcategories: Array.from(val.subcategories),
    productCount: val.count,
  }));
}

export function getActiveTheme(db: SpaceBuildsDatabase): ThemeConfig {
  return (
    db.themes.find((t) => t.isActive) ||
    db.themes.find((t) => t.themeKey === 'orbital-command') ||
    db.themes[0]
  );
}

export function activateTheme(db: SpaceBuildsDatabase, themeKey: ThemeKey): ThemeConfig {
  const target = db.themes.find((t) => t.themeKey === themeKey);
  if (!target) {
    throw new Error(`Unknown theme: ${themeKey}`);
  }
  for (const t of db.themes) {
    t.isActive = t.themeKey === themeKey;
  }
  saveDb(db);
  return target;
}

export function getCurrencyConfig(db: SpaceBuildsDatabase, code?: string): CurrencyConfig {
  const normalized = (code || db.storeProfile.baseCurrency || 'USD').toUpperCase() as CurrencyCode;
  return (
    db.currencies.find((c) => c.code === normalized && c.isActive) ||
    db.currencies.find((c) => c.code === 'USD') ||
    db.currencies[0]
  );
}
