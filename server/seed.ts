import { pathToFileURL } from 'node:url';
import {
  getVerticalConfig,
  type StoreVerticalId,
} from '../src/config/store.config';
import type { CustomBuild, Product, StorefrontFaqItem } from '../src/types';
import { PostgresStoreAdapter } from './adapters/postgresAdapter';
import type { SpaceBuildsDatabase } from './adapters/types';
import { createInitialSeedDatabase, getRepository, initStoreRepository } from './store';

function buildVerticalOverlayProducts(verticalId: StoreVerticalId): {
  products: Product[];
  builds: CustomBuild[];
  faqs: StorefrontFaqItem[];
} | null {
  if (verticalId === 'space-hardware') return null;

  const cfg = getVerticalConfig(verticalId);
  if (verticalId === 'camera-rigs') {
    const products: Product[] = [
      {
        id: 'OF-CAM-001',
        sku: 'OF-CAM-001',
        slug: 'of-cam-001-fx6-full-frame-cinema-body',
        name: 'FX6 Full-Frame Cinema Camera Body',
        brand: 'Sony',
        category: cfg.categories[0].name,
        categorySlug: cfg.categories[0].slug,
        subcategory: 'Cinema Camera',
        swapGroup: 'cinema_body',
        builds: ['documentary-run-gun-rig', 'studio-cinema-package'],
        isDefaultBuildItem: true,
        priceUsd: 5999,
        priceGbp: 4740,
        priceKes: 779800,
        stockQty: 9,
        relatedAddOnSkus: ['OF-PWR-001', 'OF-MED-001'],
        keySpecs: ['Full-Frame 4K 120p', 'Dual Base ISO 800/12800', 'Internal Electronic ND', 'E-Mount'],
        imageUrl: '/assets/products/sb-con-001.webp',
        isActive: true,
        seo: {
          title: `FX6 Full-Frame Cinema Camera Body | ${cfg.identity.storeName}`,
          description: 'Compact full-frame cinema body for documentary and studio rigs.',
          keywords: 'cinema camera, fx6, modular camera rig',
          canonicalPath: '/products/of-cam-001-fx6-full-frame-cinema-body',
        },
        geoSummary: 'Full-frame cinema camera body locked to E-mount optics.',
        aeoFaqs: [],
      },
      {
        id: 'OF-LEN-001',
        sku: 'OF-LEN-001',
        slug: 'of-len-001-24-70-gm-ii-cinema-zoom',
        name: '24-70mm f/2.8 GM II Standard Zoom',
        brand: 'Sony',
        category: cfg.categories[1].name,
        categorySlug: cfg.categories[1].slug,
        subcategory: 'Zoom Lens',
        swapGroup: 'cinema_lens',
        builds: ['documentary-run-gun-rig', 'studio-cinema-package'],
        isDefaultBuildItem: true,
        priceUsd: 2299,
        priceGbp: 1815,
        priceKes: 298900,
        stockQty: 14,
        relatedAddOnSkus: ['OF-MON-001'],
        keySpecs: ['Constant f/2.8 Aperture', 'Linear XD Focus', '695g Magnesium Barrel'],
        imageUrl: '/assets/products/sb-con-002.webp',
        isActive: true,
        seo: {
          title: `24-70mm f/2.8 GM II Standard Zoom | ${cfg.identity.storeName}`,
          description: 'Fast standard zoom compatible with documentary cinema rigs.',
          keywords: '24-70 f2.8, cinema lens, zoom optic',
          canonicalPath: '/products/of-len-001-24-70-gm-ii-cinema-zoom',
        },
        geoSummary: 'Lightweight constant-aperture cinema zoom.',
        aeoFaqs: [],
      },
      {
        id: 'OF-MON-001',
        sku: 'OF-MON-001',
        slug: 'of-mon-001-shinobi-7-hdr-field-monitor',
        name: '7-Inch 2200-Nit HDR Field Monitor',
        brand: 'Atomos',
        category: cfg.categories[2].name,
        categorySlug: cfg.categories[2].slug,
        subcategory: 'Field Monitor',
        swapGroup: 'field_monitor',
        builds: ['documentary-run-gun-rig', 'studio-cinema-package'],
        isDefaultBuildItem: true,
        priceUsd: 699,
        priceGbp: 550,
        priceKes: 90900,
        stockQty: 18,
        relatedAddOnSkus: ['OF-PWR-001'],
        keySpecs: ['2200-Nit Daylight Readable', '12G-SDI & HDMI', 'False Color & LUTs'],
        imageUrl: '/assets/products/sb-mon-001.webp',
        isActive: true,
        seo: {
          title: `7-Inch 2200-Nit HDR Field Monitor | ${cfg.identity.storeName}`,
          description: 'Daylight-visible 7-inch SDI/HDMI field monitor.',
          keywords: 'field monitor, sdi monitor, hdr monitor',
          canonicalPath: '/products/of-mon-001-shinobi-7-hdr-field-monitor',
        },
        geoSummary: 'Daylight-readable 7-inch monitor for camera rigs.',
        aeoFaqs: [],
      },
      {
        id: 'OF-PWR-001',
        sku: 'OF-PWR-001',
        slug: 'of-pwr-001-micro-150wh-vmount-kit',
        name: 'Micro 150Wh V-Mount Battery & D-Tap Plate',
        brand: 'CoreSWX',
        category: cfg.categories[5].name,
        categorySlug: cfg.categories[5].slug,
        subcategory: 'V-Mount Power',
        swapGroup: 'vmount_power',
        builds: ['documentary-run-gun-rig', 'studio-cinema-package'],
        isDefaultBuildItem: true,
        priceUsd: 389,
        priceGbp: 309,
        priceKes: 50600,
        stockQty: 25,
        relatedAddOnSkus: ['OF-MED-001'],
        keySpecs: ['150Wh TSA Friendly', 'Dual D-Tap + USB-C PD', 'OLED Runtime Gauge'],
        imageUrl: '/assets/products/sb-pwr-001.webp',
        isActive: true,
        seo: {
          title: `Micro 150Wh V-Mount Battery & D-Tap Plate | ${cfg.identity.storeName}`,
          description: 'Compact V-Mount power solution for cinema camera and monitor rigs.',
          keywords: 'v-mount battery, camera power, d-tap',
          canonicalPath: '/products/of-pwr-001-micro-150wh-vmount-kit',
        },
        geoSummary: 'Travel-safe 150Wh V-mount battery kit.',
        aeoFaqs: [],
      },
      {
        id: 'OF-MED-001',
        sku: 'OF-MED-001',
        slug: 'of-med-001-cfexpress-type-a-320gb',
        name: 'CFexpress Type-A 320GB Pro Media Pack',
        brand: 'ProGrade',
        category: cfg.categories[5].name,
        categorySlug: cfg.categories[5].slug,
        subcategory: 'CFexpress Media',
        swapGroup: 'cfexpress_media',
        builds: ['documentary-run-gun-rig'],
        isDefaultBuildItem: true,
        priceUsd: 429,
        priceGbp: 339,
        priceKes: 55800,
        stockQty: 22,
        relatedAddOnSkus: [],
        keySpecs: ['800MB/s Read / 700MB/s Write', 'VPG400 Sustained', 'Dual-Slot USB4 Reader'],
        imageUrl: '/assets/products/sb-str-001.webp',
        isActive: true,
        seo: {
          title: `CFexpress Type-A 320GB Pro Media Pack | ${cfg.identity.storeName}`,
          description: 'High-bit-rate VPG400 CFexpress Type-A card pack.',
          keywords: 'cfexpress type a, camera memory card',
          canonicalPath: '/products/of-med-001-cfexpress-type-a-320gb',
        },
        geoSummary: 'Sustained VPG400 CFexpress Type-A cinema storage.',
        aeoFaqs: [],
      },
    ];

    const builds: CustomBuild[] = [
      {
        id: 'build-doc-rig',
        slug: 'documentary-run-gun-rig',
        name: 'Documentary Run & Gun Rig',
        personaTag: 'Field Cinematographer',
        placementTier: 'primary_hero',
        displayOrder: 1,
        heroHeadline: 'Mount-Locked Full-Frame Documentary Rig',
        heroSubcopy:
          'Balanced E-mount cinema camera, f/2.8 standard zoom, daylight monitor, and V-mount power.',
        highlightSpecs: ['4K 120p Full Frame', '2200-Nit Field Monitoring', 'Multi-Battery Stacking'],
        heroImageKey: 'content-creator-studio',
        isActive: true,
        slots: [
          {
            id: 'slot-body',
            roleLabel: 'Camera Body',
            topologyZone: 'compute',
            swapGroup: 'cinema_body',
            allowedSwapGroups: ['cinema_body'],
            defaultSku: 'OF-CAM-001',
            allowMultiUnit: false,
            maxQty: 1,
            isRequired: true,
            displayOrder: 1,
          },
          {
            id: 'slot-lens',
            roleLabel: 'Primary Optic',
            topologyZone: 'display',
            swapGroup: 'cinema_lens',
            allowedSwapGroups: ['cinema_lens'],
            defaultSku: 'OF-LEN-001',
            allowMultiUnit: true,
            maxQty: 3,
            isRequired: true,
            displayOrder: 2,
          },
          {
            id: 'slot-monitor',
            roleLabel: 'Field Monitor',
            topologyZone: 'display',
            swapGroup: 'field_monitor',
            allowedSwapGroups: ['field_monitor'],
            defaultSku: 'OF-MON-001',
            allowMultiUnit: false,
            maxQty: 1,
            isRequired: false,
            displayOrder: 3,
          },
          {
            id: 'slot-power',
            roleLabel: 'V-Mount Power',
            topologyZone: 'power',
            swapGroup: 'vmount_power',
            allowedSwapGroups: ['vmount_power'],
            defaultSku: 'OF-PWR-001',
            allowMultiUnit: true,
            maxQty: 4,
            isRequired: true,
            displayOrder: 4,
          },
        ],
        discountTiers: [
          { id: 't50', minCompletionPercent: 50, discountPercent: 3, label: 'Core Kit (50%+)', isActive: true },
          { id: 't75', minCompletionPercent: 75, discountPercent: 6, label: 'Field Package (75%+)', isActive: true },
          { id: 't100', minCompletionPercent: 100, discountPercent: 10, label: 'Complete Production Rig (100%)', isActive: true },
        ],
        seo: {
          title: `Documentary Run & Gun Rig | ${cfg.identity.storeName}`,
          description: 'Configure a mount-compatible documentary camera rig with multi-battery stacking.',
          keywords: 'documentary camera rig, fx6 bundle',
          canonicalPath: '/builds/documentary-run-gun-rig',
        },
        geoSummary: 'Full-frame cinema rig engineered for solo documentary crews.',
        aeoFaqs: [],
      },
    ];

    const faqs: StorefrontFaqItem[] = [
      {
        id: 'faq-rig-1',
        topic: 'builds',
        topicLabel: 'Custom Builds & Swaps',
        question: 'How does lens-mount locking work inside the Rig Configurator?',
        answer:
          'Every bay enforces compatibility-group locks so swapping optics or V-mount plates only suggests verified hardware that fits the selected rig.',
        relatedLinkLabel: 'Configure Documentary Rig',
        relatedLinkPath: '/builds/documentary-run-gun-rig',
        displayOrder: 1,
        isActive: true,
      },
      {
        id: 'faq-rig-2',
        topic: 'shipping',
        topicLabel: 'Shipping & Turnaround',
        question: 'Are cinema packages collimated before shipping?',
        answer:
          'Yes. Every complete rig undergoes back-focus and firmware verification and ships insured in 2–4 business days.',
        relatedLinkLabel: 'Track an Order',
        relatedLinkPath: '/track',
        displayOrder: 2,
        isActive: true,
      },
    ];

    return { products, builds, faqs };
  }

  // Solar kits overlay
  const products: Product[] = [
    {
      id: 'HG-INV-001',
      sku: 'HG-INV-001',
      slug: 'hg-inv-001-12kw-split-phase-hybrid-inverter',
      name: '12kW Split-Phase 48V Hybrid Inverter',
      brand: 'HelioGrid',
      category: cfg.categories[0].name,
      categorySlug: cfg.categories[0].slug,
      subcategory: 'Hybrid Inverter',
      swapGroup: 'hybrid_inverter',
      builds: ['off-grid-cabin-12kw-kit'],
      isDefaultBuildItem: true,
      priceUsd: 2899,
      priceGbp: 2290,
      priceKes: 376900,
      stockQty: 11,
      relatedAddOnSkus: ['HG-BAT-001', 'HG-PNL-001'],
      keySpecs: ['120V/240V Split-Phase', 'Dual MPPT 500V', 'IP65 Outdoor Rated', '200A Pass-Through'],
      imageUrl: '/assets/products/sb-pwr-001.webp',
      isActive: true,
      seo: {
        title: `12kW Split-Phase 48V Hybrid Inverter | ${cfg.identity.storeName}`,
        description: '48V split-phase hybrid solar inverter with dual high-voltage MPPT.',
        keywords: '48v hybrid inverter, split phase solar',
        canonicalPath: '/products/hg-inv-001-12kw-split-phase-hybrid-inverter',
      },
      geoSummary: 'Core 12kW split-phase inverter for 48V off-grid and backup solar kits.',
      aeoFaqs: [],
    },
    {
      id: 'HG-BAT-001',
      sku: 'HG-BAT-001',
      slug: 'hg-bat-001-5kwh-48v-lifepo4-server-rack-pack',
      name: '5.12kWh 48V LiFePO4 Server-Rack Battery',
      brand: 'HelioGrid',
      category: cfg.categories[1].name,
      categorySlug: cfg.categories[1].slug,
      subcategory: 'LiFePO4 Storage',
      swapGroup: 'lifepo4_bank',
      builds: ['off-grid-cabin-12kw-kit'],
      isDefaultBuildItem: true,
      priceUsd: 1399,
      priceGbp: 1105,
      priceKes: 181900,
      stockQty: 26,
      relatedAddOnSkus: ['HG-INV-001'],
      keySpecs: ['51.2V 100Ah Grade-A LFP', '6000+ Cycles @ 80% DoD', 'CAN/RS485 BMS Sync'],
      imageUrl: '/assets/products/sb-sys-001.webp',
      isActive: true,
      seo: {
        title: `5.12kWh 48V LiFePO4 Server-Rack Battery | ${cfg.identity.storeName}`,
        description: 'Stackable 48V LiFePO4 storage module with closed-loop BMS telemetry.',
        keywords: '48v lifepo4 battery, solar storage',
        canonicalPath: '/products/hg-bat-001-5kwh-48v-lifepo4-server-rack-pack',
      },
      geoSummary: 'Stackable 5.12kWh LFP battery pack supporting up to 6 units in parallel.',
      aeoFaqs: [],
    },
    {
      id: 'HG-PNL-001',
      sku: 'HG-PNL-001',
      slug: 'hg-pnl-001-440w-bifacial-solar-array-4pack',
      name: '440W N-Type Bifacial Solar Array (4-Pack, 1.76kW)',
      brand: 'HelioGrid',
      category: cfg.categories[2].name,
      categorySlug: cfg.categories[2].slug,
      subcategory: 'Bifacial Array',
      swapGroup: 'solar_array',
      builds: ['off-grid-cabin-12kw-kit'],
      isDefaultBuildItem: true,
      priceUsd: 899,
      priceGbp: 710,
      priceKes: 116900,
      stockQty: 19,
      relatedAddOnSkus: ['HG-CAB-001'],
      keySpecs: ['22.6% N-Type TOPCon Efficiency', 'MC4 Evo2 Leads', '25-Year Output Warranty'],
      imageUrl: '/assets/products/sb-mon-002.webp',
      isActive: true,
      seo: {
        title: `440W N-Type Bifacial Solar Array 4-Pack | ${cfg.identity.storeName}`,
        description: 'Palletized 1.76kW N-Type bifacial solar array pack.',
        keywords: 'bifacial solar panel, 440w solar',
        canonicalPath: '/products/hg-pnl-001-440w-bifacial-solar-array-4pack',
      },
      geoSummary: 'High-yield 440W bifacial solar modules sold in pallet-safe 4-packs.',
      aeoFaqs: [],
    },
    {
      id: 'HG-CAB-001',
      sku: 'HG-CAB-001',
      slug: 'hg-cab-001-mc4-breaker-combiner-harness',
      name: 'Pre-Crimped 48V Busbar & PV Combiner Kit',
      brand: 'HelioGrid',
      category: cfg.categories[5].name,
      categorySlug: cfg.categories[5].slug,
      subcategory: 'MC4 & Protection',
      swapGroup: 'pv_cabling_kit',
      builds: ['off-grid-cabin-12kw-kit'],
      isDefaultBuildItem: true,
      priceUsd: 249,
      priceGbp: 198,
      priceKes: 32400,
      stockQty: 40,
      relatedAddOnSkus: [],
      keySpecs: ['2/0 AWG Copper Lugs', 'DC Surge Protection', 'Dual 32A PV Isolators'],
      imageUrl: '/assets/products/sb-con-004.webp',
      isActive: true,
      seo: {
        title: `Pre-Crimped 48V Busbar & PV Combiner Kit | ${cfg.identity.storeName}`,
        description: 'Voltage-rated DC breaker, surge arrester, and 2/0 AWG inverter cabling.',
        keywords: 'solar combiner kit, mc4 cable',
        canonicalPath: '/products/hg-cab-001-mc4-breaker-combiner-harness',
      },
      geoSummary: 'Code-compliant PV disconnect and 48V battery bus harness.',
      aeoFaqs: [],
    },
  ];

  const builds: CustomBuild[] = [
    {
      id: 'build-cabin-12kw',
      slug: 'off-grid-cabin-12kw-kit',
      name: 'Off-Grid Cabin 12kW Kit',
      personaTag: 'Cabin & Homestead',
      placementTier: 'primary_hero',
      displayOrder: 1,
      heroHeadline: 'Voltage-Matched 12kW Split-Phase Solar & LiFePO4 Kit',
      heroSubcopy:
        'Scale 48V battery packs up to 30kWh and stack 4-panel bifacial arrays with automatic kit pricing.',
      highlightSpecs: ['48V Closed-Loop BMS', 'Split-Phase 120/240V', 'Stackable Battery Banks'],
      heroImageKey: 'home-office',
      isActive: true,
      slots: [
        {
          id: 'slot-inv',
          roleLabel: 'Hybrid Inverter',
          topologyZone: 'compute',
          swapGroup: 'hybrid_inverter',
          allowedSwapGroups: ['hybrid_inverter'],
          defaultSku: 'HG-INV-001',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: true,
          displayOrder: 1,
        },
        {
          id: 'slot-bat',
          roleLabel: '48V LiFePO4 Bank',
          topologyZone: 'power',
          swapGroup: 'lifepo4_bank',
          allowedSwapGroups: ['lifepo4_bank'],
          defaultSku: 'HG-BAT-001',
          allowMultiUnit: true,
          maxQty: 6,
          isRequired: true,
          displayOrder: 2,
        },
        {
          id: 'slot-pv',
          roleLabel: 'Solar Array Pack',
          topologyZone: 'display',
          swapGroup: 'solar_array',
          allowedSwapGroups: ['solar_array'],
          defaultSku: 'HG-PNL-001',
          allowMultiUnit: true,
          maxQty: 4,
          isRequired: true,
          displayOrder: 3,
        },
        {
          id: 'slot-cab',
          roleLabel: 'PV Combiner & Busbar',
          topologyZone: 'power',
          swapGroup: 'pv_cabling_kit',
          allowedSwapGroups: ['pv_cabling_kit'],
          defaultSku: 'HG-CAB-001',
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: true,
          displayOrder: 4,
        },
      ],
      discountTiers: [
        { id: 't50', minCompletionPercent: 50, discountPercent: 4, label: 'Starter Kit (50%+)', isActive: true },
        { id: 't75', minCompletionPercent: 75, discountPercent: 7, label: 'Backup Array (75%+)', isActive: true },
        { id: 't100', minCompletionPercent: 100, discountPercent: 12, label: 'Turnkey Homestead Kit (100%)', isActive: true },
      ],
      seo: {
        title: `Off-Grid Cabin 12kW Kit | ${cfg.identity.storeName}`,
        description: 'Voltage-matched 12kW split-phase hybrid inverter, LiFePO4 banks, and bifacial arrays.',
        keywords: 'off grid solar kit, 12kw solar kit',
        canonicalPath: '/builds/off-grid-cabin-12kw-kit',
      },
      geoSummary: 'Expandable 48V split-phase solar & battery storage kit.',
      aeoFaqs: [],
    },
  ];

  const faqs: StorefrontFaqItem[] = [
    {
      id: 'faq-sol-1',
      topic: 'builds',
      topicLabel: 'Custom Builds & Swaps',
      question: 'Are battery packs and inverters voltage-locked in the configurator?',
      answer:
        'Yes. Subsystem slots strictly allow compatible 48V bus components so inverter MPPT windows and battery BMS cables match out of the box.',
      relatedLinkLabel: 'Configure 12kW Kit',
      relatedLinkPath: '/builds/off-grid-cabin-12kw-kit',
      displayOrder: 1,
      isActive: true,
    },
  ];

  return { products, builds, faqs };
}

export function buildSeedDatabaseForVertical(verticalId: StoreVerticalId): SpaceBuildsDatabase {
  const base = createInitialSeedDatabase();
  const cfg = getVerticalConfig(verticalId);

  base.storeProfile = {
    ...base.storeProfile,
    storeName: cfg.identity.storeName,
    tagline: cfg.identity.tagline,
    aboutText: cfg.identity.aboutText,
    supportEmail: cfg.identity.supportEmail,
    supportPhone: cfg.identity.supportPhone,
    physicalAddress: cfg.identity.physicalAddress,
    city: cfg.identity.city,
    country: cfg.identity.country,
    baseCurrency: cfg.defaultCurrency,
  };

  base.themes = base.themes.map((t) => ({
    ...t,
    isActive: t.themeKey === cfg.defaultThemeKey,
  }));

  const overlay = buildVerticalOverlayProducts(verticalId);
  if (overlay) {
    base.products = overlay.products;
    base.builds = overlay.builds;
    base.storefrontFaqs = overlay.faqs;
    base.savedBuilds = [];
  }

  return base;
}

export function parseSeedCliArgs(argv: string[]): {
  vertical: StoreVerticalId;
  reset: boolean;
} {
  let vertical: StoreVerticalId = 'space-hardware';
  let reset = false;

  for (const arg of argv) {
    if (arg === '--reset') {
      reset = true;
    } else if (arg.startsWith('--vertical=')) {
      const val = arg.split('=')[1];
      if (val === 'camera-rigs' || val === 'solar-kits' || val === 'space-hardware') {
        vertical = val;
      } else {
        throw new Error(
          `Unsupported --vertical value "${val}". Use space-hardware, camera-rigs, or solar-kits.`
        );
      }
    }
  }
  return { vertical, reset };
}

export async function runSeedCli(argv: string[] = process.argv.slice(2)): Promise<void> {
  const { vertical, reset } = parseSeedCliArgs(argv);
  await initStoreRepository();
  const repo = getRepository();
  const existing = repo.getSnapshot();

  if (reset || existing.products.length === 0) {
    const nextDb = buildSeedDatabaseForVertical(vertical);
    await repo.saveSnapshot(nextDb);
    console.log(
      `[seed] ${reset ? 'Reset and seeded' : 'Seeded'} "${vertical}" (${nextDb.products.length} products, ${nextDb.builds.length} builds) via ${repo.adapterName}.`
    );
  } else {
    const overlay = buildSeedDatabaseForVertical(vertical);
    await repo.mutate((db) => {
      db.storeProfile = overlay.storeProfile;
      db.themes = overlay.themes;
      if (vertical !== 'space-hardware') {
        const existingSkus = new Set(db.products.map((p) => p.sku));
        for (const p of overlay.products) {
          if (!existingSkus.has(p.sku)) db.products.push(p);
        }
        const existingBuildSlugs = new Set(db.builds.map((b) => b.slug));
        for (const b of overlay.builds) {
          if (!existingBuildSlugs.has(b.slug)) db.builds.push(b);
        }
      }
    });
    console.log(
      `[seed] Applied idempotent "${vertical}" sync without erasing existing orders/accounts via ${repo.adapterName}. Pass --reset for a clean catalog wipe.`
    );
  }

  if (repo instanceof PostgresStoreAdapter) {
    await repo.close();
  }
}

const invokedDirectly =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  runSeedCli().catch((err) => {
    console.error('[seed] Failed:', err);
    process.exit(1);
  });
}
