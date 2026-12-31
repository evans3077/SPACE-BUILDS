// server/app.ts
import crypto9 from "node:crypto";
import fs4 from "node:fs";
import path5 from "node:path";
import express from "express";

// src/lib/orderStatus.ts
var FULFILLMENT_STATUS_OPTIONS = [
  "Pending Payment",
  "Payment Confirmed",
  "Processing",
  "Ready for Dispatch",
  "Shipped",
  "Delivered",
  "Cancelled",
  "Payment Failed",
  "Partially Refunded",
  "Refunded",
  "Returned",
  "Disputed"
];
function getEffectiveFulfillmentStatus(order) {
  if (order.fulfillmentStatus) return order.fulfillmentStatus;
  if (order.status === "Confirmed") return "Payment Confirmed";
  if (FULFILLMENT_STATUS_OPTIONS.includes(order.status)) {
    return order.status;
  }
  return "Pending Payment";
}
function toLegacyStatusFromFulfillment(status) {
  if (status === "Payment Confirmed") return "Confirmed";
  return status;
}

// src/lib/storefrontFaqs.ts
var STOREFRONT_FAQ_TOPIC_OPTIONS = [
  { id: "builds", label: "Custom PC Builds" },
  { id: "shipping", label: "Shipping & Fulfillment" },
  { id: "warranty", label: "Warranty & Returns" },
  { id: "general", label: "General Store Policies" }
];
function getTopicLabelForFaqTopic(topic) {
  return STOREFRONT_FAQ_TOPIC_OPTIONS.find((opt) => opt.id === topic)?.label || "General Store Policies";
}
var DEFAULT_STOREFRONT_FAQS = [
  {
    id: "faq-build-compatibility",
    topic: "builds",
    topicLabel: "Custom PC Builds",
    question: "How does the store guarantee parts in a custom PC build are compatible?",
    answer: "Every slot in our custom builds uses strict category-locked swap pools curated by hardware engineers. You can upgrade a GPU, monitor, dock, or keyboard freely within its matched category without risking incompatible form factors or disqualifying your bundle savings.",
    relatedLinkLabel: "Explore Community Builds",
    relatedLinkPath: "/community",
    displayOrder: 1,
    isActive: true
  },
  {
    id: "faq-build-tiers",
    topic: "builds",
    topicLabel: "Custom PC Builds",
    question: "How do tiered bundle discounts work compared to storefront sale prices?",
    answer: "Tiered bundle discounts scale with how many slots you keep active in your configuration: 3% off at 50%+ slots, 5% off at 60%+, 7% off at 80%+, and 10% off at 100% completion. Tier discounts are calculated transparently on the server and remain separate from individual product sale markdowns.",
    relatedLinkLabel: "Open AI Workforce Configurator",
    relatedLinkPath: "/builds/ai-workforce",
    displayOrder: 2,
    isActive: true
  },
  {
    id: "faq-build-multiunit",
    topic: "builds",
    topicLabel: "Custom PC Builds",
    question: "Can I add extra monitors, NVMe drives, or accessories to a custom build?",
    answer: "Yes. Supported display, storage, and accessory slots let you increment quantities (such as dual or triple monitors with matching monitor arms) right inside the configurator, or append any compatible standalone gear from the catalog directly into your saved setup.",
    displayOrder: 3,
    isActive: true
  },
  {
    id: "faq-shipping-timeline",
    topic: "shipping",
    topicLabel: "Shipping & Fulfillment",
    question: "How long does bench testing and shipping take for a custom build?",
    answer: "Most custom builds and standalone hardware ship bench-tested within 2\u20134 business days after order verification. Before dispatch, technicians run thermal load checks, BIOS/firmware updates, and memory stability burn-in.",
    relatedLinkLabel: "Track an Existing Order",
    relatedLinkPath: "/track",
    displayOrder: 4,
    isActive: true
  },
  {
    id: "faq-shipping-tracking",
    topic: "shipping",
    topicLabel: "Shipping & Fulfillment",
    question: "Are shipments insured and how do I track assembly milestones?",
    answer: "Every workstation, monitor, and component order travels via priority insured courier with protective foam-in-place packaging. You can monitor assembly bench check-ins, burn-in completion, and courier handoff timestamps in real time on our Order Tracking page or in your Member Portal.",
    relatedLinkLabel: "Go to Order Tracker",
    relatedLinkPath: "/track",
    displayOrder: 5,
    isActive: true
  },
  {
    id: "faq-shipping-currency",
    topic: "shipping",
    topicLabel: "Shipping & Fulfillment",
    question: "Which currencies and regions are supported at checkout?",
    answer: "Our storefront supports configurable regional multi-currency pricing such as USD ($), GBP (\xA3), and KES, switchable anytime from the storefront footer or inside the build configurator. All itemized hardware subtotals, sale savings, and bundle discounts stay synchronized at checkout.",
    displayOrder: 6,
    isActive: true
  },
  {
    id: "faq-warranty-coverage",
    topic: "warranty",
    topicLabel: "Warranty & Returns",
    question: "What does the 3-Year Hardware & Assembly Warranty cover?",
    answer: "All custom workstation setups include a 3-Year Hardware & Assembly Warranty covering assembly workmanship, diagnostics, and parts-level manufacturer warranty coordination. Standalone retail components also retain full original manufacturer warranties.",
    relatedLinkLabel: "Read Return & Warranty Policy",
    relatedLinkPath: "/policies/return-policy",
    displayOrder: 7,
    isActive: true
  },
  {
    id: "faq-warranty-doa",
    topic: "warranty",
    topicLabel: "Warranty & Returns",
    question: "What happens if an item arrives damaged or dead-on-arrival (DOA)?",
    answer: "Report any transit damage or hardware defect within 7 days of delivery for priority courier replacement or a full refund with zero restocking fees. Support coordinates rapid swaps directly so your studio or engineering workflow is never stalled.",
    relatedLinkLabel: "View Return & Warranty Policy",
    relatedLinkPath: "/policies/return-policy",
    displayOrder: 8,
    isActive: true
  },
  {
    id: "faq-warranty-returns",
    topic: "warranty",
    topicLabel: "Warranty & Returns",
    question: "How does the 30-day return window work for custom bundles?",
    answer: "Unopened hardware and undamaged custom build components may be returned within 30 days of delivery. If you keep most of a custom build and return an individual component, bundle tier discounts adjust proportionally to reflect the retained slots.",
    displayOrder: 9,
    isActive: true
  }
];
function sortActiveStorefrontFaqs(faqs) {
  return faqs.filter((item) => item.isActive).slice().sort((a, b) => a.displayOrder - b.displayOrder);
}
function sanitizeFaqRelatedPath(rawPath) {
  const trimmed = (rawPath || "").trim();
  if (!trimmed) return void 0;
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return void 0;
  }
  return trimmed;
}

// src/config/verticals/spaceHardware.ts
var spaceHardwareConfig = {
  verticalId: "space-hardware",
  identity: {
    storeName: "Space Builds",
    tagline: "Custom Workstations, Hardware & Electronics",
    aboutText: "Space Builds engineers category-locked custom workstations, developer rigs, creator studios, and mobile ecosystems backed by verified swap compatibility, transparent tiered bundle savings, and global multi-currency pricing.",
    supportEmail: "support@spacebuilds.example",
    supportPhone: "+1 (415) 555-0194",
    physicalAddress: "480 Townsend St, Suite 210",
    city: "San Francisco",
    country: "United States",
    logoUrl: "/assets/products/sb-sys-001.webp"
  },
  terminology: {
    bundleSingular: "Custom Build",
    bundlePlural: "Custom Builds",
    bundleActionLabel: "Configure Build",
    secondaryBundleActionLabel: "Build Companion Stack",
    itemPlural: "Hardware",
    catalogTitle: "Hardware Catalog",
    allItemsLabel: "All Hardware",
    searchPlaceholder: "Search hardware...",
    slotSingular: "Slot",
    slotPlural: "Slots",
    bagLabel: "Bag",
    bagTitle: "Your Hardware Bag",
    communityTitle: "Community Custom Builds",
    communityNavLabel: "Community"
  },
  categories: [
    { slug: "workstations-desktops", name: "Workstations & Desktops" },
    { slug: "laptops-mobile-workstations", name: "Laptops & Mobile Workstations" },
    { slug: "monitors-displays", name: "Monitors & Displays" },
    { slug: "input-creative-tools", name: "Input & Creative Tools" },
    { slug: "audio-creator-gear", name: "Audio & Creator Gear" },
    { slug: "gpus-storage-hardware", name: "GPUs & Storage Hardware" },
    { slug: "power-docks-accessories", name: "Power, Docks & Accessories" },
    { slug: "mobile-ecosystem", name: "Mobile Ecosystem" }
  ],
  compatibilityGroups: [
    { id: "workstation_desktop", label: "Workstation Desktop", zone: "compute" },
    { id: "developer_laptop", label: "Developer Laptop", zone: "compute" },
    { id: "office_laptop", label: "Office Laptop", zone: "compute" },
    { id: "gaming_system", label: "Gaming System", zone: "compute" },
    { id: "creator_system", label: "Creator System", zone: "compute" },
    { id: "ai_gpu", label: "AI / Compute GPU", zone: "compute" },
    { id: "nvme_storage", label: "NVMe Storage", zone: "compute" },
    { id: "ddr5_kit", label: "DDR5 Memory Kit", zone: "compute" },
    { id: "monitor_display", label: "Monitor / Display", zone: "display" },
    { id: "monitor_arm", label: "Monitor Arm / Mount", zone: "display" },
    { id: "keyboard_input", label: "Keyboard", zone: "input" },
    { id: "mouse_input", label: "Mouse / Pointer", zone: "input" },
    { id: "drawing_tablet", label: "Pen Display / Tablet", zone: "input" },
    { id: "creator_webcam", label: "Studio Camera / Webcam", zone: "studio" },
    { id: "creator_mic", label: "Microphone", zone: "studio" },
    { id: "headset_audio", label: "Headset / Audio", zone: "studio" },
    { id: "creator_light", label: "Studio Lighting", zone: "studio" },
    { id: "dock_hub", label: "Thunderbolt / USB-C Dock", zone: "power" },
    { id: "laptop_bag", label: "Carry Sleeve / Bag", zone: "power" },
    { id: "stylus_pen", label: "Stylus / Pen", zone: "input" },
    { id: "ups_power", label: "UPS / Surge Protection", zone: "power" },
    { id: "mobile_phone", label: "Mobile Phone", zone: "compute" },
    { id: "mobile_tablet", label: "Tablet", zone: "display" },
    { id: "mobile_watch", label: "Smartwatch", zone: "input" },
    { id: "mobile_case", label: "Case / Screen Armor", zone: "studio" },
    { id: "mobile_power_audio", label: "GaN Charger & Audio", zone: "power" }
  ],
  configuratorZones: [
    { id: "compute", label: "Core Compute", keywords: ["gpu", "nvme", "storage", "ddr5", "ram", "workstation", "laptop", "phone"] },
    { id: "display", label: "Displays", keywords: ["monitor", "display", "arm", "extender", "tablet"] },
    { id: "input", label: "Input & Control", keywords: ["mouse", "keyboard", "tablet", "stylus", "pen", "watch"] },
    { id: "studio", label: "Audio / Creative", keywords: ["audio", "mic", "headset", "webcam", "light", "camera", "case"] },
    { id: "power", label: "Power & Protection", keywords: ["ups", "power", "dock", "bag", "charger"] }
  ],
  trust: {
    enabled: true,
    shipWindow: "Ships bench-tested in 2\u20134 business days",
    shortShipLabel: "Ships in 2\u20134 days",
    warrantyLabel: "3-Year Hardware & Assembly Warranty",
    shortWarrantyLabel: "3-Yr Warranty",
    returnSummary: "30-Day Returns \xB7 Free DOA Replacement",
    shortReturnLabel: "30-Day Returns",
    promoSampleCode: "SPACEMEMBER5",
    faqEyebrow: "Builds, Shipping & Warranty Guide",
    faqDescription: "Clear answers on custom workstation compatibility, tiered bundle discounts, bench-tested dispatch, and store warranty coverage.",
    nextSteps: [
      "1. Bench Assembly & Burn-In Diagnostics",
      "2. Priority Insured Courier Dispatch",
      "3. Live Milestone & Courier Tracking"
    ]
  },
  seo: {
    defaultTitleSuffix: "Space Builds",
    defaultDescription: "Configure custom workstations, AI labs, creator studios, and modular electronics bundles with live compatibility locks and multi-currency pricing.",
    defaultOgImagePath: "/assets/products/sb-sys-001.webp",
    sampleOrderNumber: "SB-2026-1042",
    sameAsUrls: []
  },
  navigation: {
    links: [
      { label: "Builds", path: "/" },
      { label: "Shop", path: "/shop" },
      { label: "Community", path: "/community" },
      { label: "Track", path: "/track" },
      { label: "Account", path: "/account" },
      { label: "Admin", path: "/admin" }
    ]
  },
  features: {
    enableCommunityGallery: true,
    enableReferrals: true,
    enableProductComparison: true,
    enableMultiCurrency: true,
    enableFaqSection: true,
    enableTrackOrder: true,
    enableAdminDemo: true
  },
  defaultCurrency: "USD",
  defaultThemeKey: "orbital-command"
};

// src/config/store.config.ts
var storeConfig = spaceHardwareConfig;

// server/adapters/email.ts
var ConsoleEmailAdapter = class {
  providerId = "console";
  async send(message) {
    if (process.env.NODE_ENV === "production") {
      console.info(`[Email:console] Dispatching "${message.subject}" to ${message.to}`);
    } else {
      console.info(
        `[Email:console] To: ${message.to} | Subject: ${message.subject}
${message.text}`
      );
    }
    return { delivered: true, messageId: `console-${Date.now()}` };
  }
};
var ResendEmailAdapter = class {
  providerId = "resend";
  apiKey;
  from;
  constructor(apiKey, from) {
    this.apiKey = apiKey;
    this.from = from;
  }
  async send(message) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`
      },
      body: JSON.stringify({
        from: this.from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        ...message.html ? { html: message.html } : {}
      })
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`Resend email delivery failed (${res.status}): ${errText}`);
    }
    const payload = await res.json();
    return { delivered: true, messageId: payload.id };
  }
};
var WebhookEmailAdapter = class {
  providerId = "webhook";
  webhookUrl;
  from;
  constructor(webhookUrl, from) {
    this.webhookUrl = webhookUrl;
    this.from = from;
  }
  async send(message) {
    const parsed = new URL(this.webhookUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error("Invalid EMAIL_WEBHOOK_URL protocol.");
    }
    const res = await fetch(parsed.toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        from: this.from,
        ...message
      })
    });
    if (!res.ok) {
      throw new Error(`Email webhook returned HTTP ${res.status}`);
    }
    return { delivered: true };
  }
};
function createEmailAdapter(env) {
  if (env.emailProvider === "resend") {
    return new ResendEmailAdapter(env.resendApiKey, env.emailFrom);
  }
  if (env.emailProvider === "webhook") {
    return new WebhookEmailAdapter(env.emailWebhookUrl, env.emailFrom);
  }
  return new ConsoleEmailAdapter();
}

// server/env.ts
var EnvironmentConfigError = class extends Error {
  missingVars;
  constructor(message, missingVars = []) {
    super(message);
    this.name = "EnvironmentConfigError";
    this.missingVars = missingVars;
  }
};
function isServerlessRuntime(env = process.env) {
  return Boolean(
    env.VERCEL || env.VERCEL_ENV || env.AWS_LAMBDA_FUNCTION_NAME || env.NOW_REGION
  );
}
function parseBooleanFlag(value) {
  return (value || "").trim().toLowerCase() === "true";
}
function resolveAppMode(env, nodeEnv, missingOrInvalid) {
  const rawMode = (env.APP_MODE || "").trim().toLowerCase();
  if (!rawMode) {
    if (nodeEnv === "production") {
      missingOrInvalid.push(
        'APP_MODE (must be explicitly set to "demo", "development", or "production" when NODE_ENV=production)'
      );
      return "production";
    }
    return "development";
  }
  if (rawMode === "demo" || rawMode === "development" || rawMode === "production") {
    return rawMode;
  }
  missingOrInvalid.push(
    `APP_MODE (invalid value "${rawMode}"; must be "demo", "development", or "production")`
  );
  return nodeEnv === "production" ? "production" : "development";
}
function validateEnvConfig(env = process.env) {
  const rawNodeEnv = (env.NODE_ENV || "development").trim().toLowerCase();
  const nodeEnv = rawNodeEnv === "production" ? "production" : rawNodeEnv === "test" ? "test" : "development";
  const isServerless = isServerlessRuntime(env);
  const missingOrInvalid = [];
  const appMode = resolveAppMode(env, nodeEnv, missingOrInvalid);
  const isProduction = appMode === "production";
  const isDemo = appMode === "demo";
  const allowSampleProducts = isProduction ? parseBooleanFlag(env.SEED_SAMPLE_PRODUCTS) : true;
  const databaseUrl = (env.DATABASE_URL || env.POSTGRES_URL || "").trim();
  const rawAdapter = (env.STORAGE_ADAPTER || "").trim().toLowerCase();
  let storageAdapter;
  if (rawAdapter === "postgres" || rawAdapter === "local-json" || rawAdapter === "memory") {
    storageAdapter = rawAdapter;
  } else if (databaseUrl) {
    storageAdapter = "postgres";
  } else {
    storageAdapter = "local-json";
  }
  if (storageAdapter === "postgres" && !databaseUrl) {
    missingOrInvalid.push("DATABASE_URL (required when STORAGE_ADAPTER=postgres)");
  }
  if (isProduction) {
    if (storageAdapter !== "postgres" || !databaseUrl) {
      missingOrInvalid.push(
        "DATABASE_URL (APP_MODE=production requires PostgreSQL via DATABASE_URL; use APP_MODE=demo for database-free demos)"
      );
    }
  }
  const rawPayment = (env.PAYMENT_PROVIDER || "").trim().toLowerCase();
  let paymentProvider;
  if (!rawPayment) {
    paymentProvider = isProduction ? "stripe" : "manual_demo";
  } else if (rawPayment === "stripe" || rawPayment === "manual_demo") {
    paymentProvider = rawPayment;
  } else {
    missingOrInvalid.push(
      `PAYMENT_PROVIDER (invalid value "${rawPayment}"; must be "stripe" or "manual_demo")`
    );
    paymentProvider = isProduction ? "stripe" : "manual_demo";
  }
  const stripeSecretKey = (env.STRIPE_SECRET_KEY || "").trim();
  const stripeWebhookSecret = (env.STRIPE_WEBHOOK_SECRET || "").trim();
  if (isProduction && paymentProvider !== "stripe") {
    missingOrInvalid.push(
      "PAYMENT_PROVIDER (APP_MODE=production requires live PAYMENT_PROVIDER=stripe; simulated checkout is forbidden)"
    );
  }
  if (paymentProvider === "stripe") {
    if (!stripeSecretKey) {
      missingOrInvalid.push("STRIPE_SECRET_KEY (required when PAYMENT_PROVIDER=stripe)");
    } else if (isProduction && !stripeSecretKey.startsWith("sk_live_") && !stripeSecretKey.startsWith("rk_live_")) {
      missingOrInvalid.push(
        "STRIPE_SECRET_KEY (APP_MODE=production requires a live Stripe secret key starting with sk_live_ or rk_live_)"
      );
    }
    if (!stripeWebhookSecret) {
      missingOrInvalid.push("STRIPE_WEBHOOK_SECRET (required when PAYMENT_PROVIDER=stripe)");
    } else if (isProduction && !stripeWebhookSecret.startsWith("whsec_")) {
      missingOrInvalid.push(
        "STRIPE_WEBHOOK_SECRET (must be a valid Stripe webhook signing secret starting with whsec_)"
      );
    }
  }
  const rawEmail = (env.EMAIL_PROVIDER || "").trim().toLowerCase();
  let emailProvider;
  if (!rawEmail) {
    emailProvider = "console";
  } else if (rawEmail === "console" || rawEmail === "resend" || rawEmail === "webhook") {
    emailProvider = rawEmail;
  } else {
    missingOrInvalid.push(
      `EMAIL_PROVIDER (invalid value "${rawEmail}"; must be "console", "resend", or "webhook")`
    );
    emailProvider = "console";
  }
  const emailFrom = (env.EMAIL_FROM || "no-reply@spacebuilds.local").trim();
  const resendApiKey = (env.RESEND_API_KEY || "").trim();
  const emailWebhookUrl = (env.EMAIL_WEBHOOK_URL || "").trim();
  if (isProduction && emailProvider === "console") {
    missingOrInvalid.push(
      'EMAIL_PROVIDER (APP_MODE=production requires a real email delivery provider: "resend" or "webhook")'
    );
  }
  if (emailProvider === "resend" && !resendApiKey) {
    missingOrInvalid.push("RESEND_API_KEY (required when EMAIL_PROVIDER=resend)");
  }
  if (emailProvider === "webhook" && !emailWebhookUrl) {
    missingOrInvalid.push("EMAIL_WEBHOOK_URL (required when EMAIL_PROVIDER=webhook)");
  }
  if (missingOrInvalid.length > 0) {
    throw new EnvironmentConfigError(
      `Invalid or missing environment configuration for APP_MODE=${appMode}:
- ${missingOrInvalid.join("\n- ")}`,
      missingOrInvalid
    );
  }
  const appUrl = (env.APP_URL || env.SITE_URL || "").trim().replace(/\/+$/, "");
  const allowedOriginsRaw = (env.ALLOWED_ORIGINS || "").split(",").map((o) => o.trim().replace(/\/+$/, "")).filter(Boolean);
  if (appUrl && !allowedOriginsRaw.includes(appUrl)) {
    allowedOriginsRaw.unshift(appUrl);
  }
  const port = Number(env.PORT || 3e3);
  return {
    appMode,
    nodeEnv,
    isProduction,
    isDemo,
    isServerless,
    allowSampleProducts,
    port: Number.isFinite(port) && port > 0 ? port : 3e3,
    appUrl,
    allowedOrigins: allowedOriginsRaw,
    adminPasscode: (env.ADMIN_PASSCODE || "").trim(),
    adminSetupToken: (env.ADMIN_SETUP_TOKEN || "").trim(),
    adminTotpEncryptionKey: (env.ADMIN_TOTP_ENCRYPTION_KEY || "").trim(),
    adminRequire2fa: parseBooleanFlag(env.ADMIN_REQUIRE_2FA),
    storageAdapter,
    databaseUrl,
    paymentProvider,
    stripeSecretKey,
    stripeWebhookSecret,
    emailProvider,
    emailFrom,
    resendApiKey,
    emailWebhookUrl
  };
}

// server/security.ts
import crypto from "node:crypto";

// src/theme/contrast.ts
var WCAG_AA_NORMAL_RATIO = 4.5;
var WCAG_AA_LARGE_RATIO = 3;
function normalizeHex(raw, fallback) {
  const trimmed = (raw || "").trim();
  if (/^#[0-9A-Fa-f]{6}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  return fallback.toUpperCase();
}
function parseHexRgb(hex) {
  const clean = normalizeHex(hex, "#0369A1").slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16)
  ];
}
function getRelativeLuminance(hex) {
  const [r8, g8, b8] = parseHexRgb(hex);
  const toLinear = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r8) + 0.7152 * toLinear(g8) + 0.0722 * toLinear(b8);
}
function getContrastRatio(hexA, hexB) {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const bright = Math.max(lumA, lumB);
  const dark = Math.min(lumA, lumB);
  return (bright + 0.05) / (dark + 0.05);
}
function evaluateContrast(fgHex, bgHex) {
  const ratio = Number(getContrastRatio(fgHex, bgHex).toFixed(2));
  return {
    ratio,
    meetsAA: ratio >= WCAG_AA_NORMAL_RATIO,
    meetsAALarge: ratio >= WCAG_AA_LARGE_RATIO
  };
}
function mixHexColors(hexA, hexB, weightA) {
  const w = Math.max(0, Math.min(1, weightA));
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const mix = (a, b) => Math.round(a * w + b * (1 - w));
  const toHex = (n) => n.toString(16).padStart(2, "0").toUpperCase();
  return `#${toHex(mix(r1, r2))}${toHex(mix(g1, g2))}${toHex(mix(b1, b2))}`;
}
function pickContrastForeground(bgHex, lightHex = "#FFFFFF", darkHex = "#0B1220") {
  const lightRatio = getContrastRatio(bgHex, lightHex);
  const darkRatio = getContrastRatio(bgHex, darkHex);
  if (lightRatio >= WCAG_AA_NORMAL_RATIO && darkRatio >= WCAG_AA_NORMAL_RATIO) {
    return lightRatio >= darkRatio ? lightHex : darkHex;
  }
  if (lightRatio >= WCAG_AA_NORMAL_RATIO) {
    return lightHex;
  }
  if (darkRatio >= WCAG_AA_NORMAL_RATIO) {
    return darkHex;
  }
  const pureWhiteRatio = getContrastRatio(bgHex, "#FFFFFF");
  const pureBlackRatio = getContrastRatio(bgHex, "#000000");
  return pureWhiteRatio >= pureBlackRatio ? "#FFFFFF" : "#000000";
}
function ensureInkContrast(inkHex, bgHex, minRatio = WCAG_AA_NORMAL_RATIO) {
  const cleanInk = normalizeHex(inkHex, "#0369A1");
  if (getContrastRatio(cleanInk, bgHex) >= minRatio) {
    return cleanInk;
  }
  const bgLum = getRelativeLuminance(bgHex);
  const target = bgLum < 0.35 ? "#F8FAFC" : "#0B1220";
  for (let step = 1; step <= 10; step++) {
    const candidate = mixHexColors(target, cleanInk, step / 10);
    if (getContrastRatio(candidate, bgHex) >= minRatio) {
      return candidate;
    }
  }
  return getContrastRatio(target, bgHex) >= minRatio ? target : bgLum < 0.35 ? "#FFFFFF" : "#000000";
}
function balanceSurfaceTint(preset, rawSurfaceTintHex, primaryHex) {
  const cleanTint = normalizeHex(rawSurfaceTintHex, "#F0F9FF");
  const cleanPrimary = normalizeHex(primaryHex, "#0369A1");
  if (preset.mode === "dark") {
    const baseDark = mixHexColors(preset.tokens.bgSurface, cleanPrimary, 0.84);
    return mixHexColors(baseDark, cleanTint, 0.9);
  }
  const tintCap = preset.themeKey === "studio-minimalist" ? 0.65 : 0.85;
  if (getRelativeLuminance(cleanTint) < 0.72) {
    return mixHexColors(preset.tokens.bgSurface, cleanTint, 0.84);
  }
  return mixHexColors(cleanTint, preset.tokens.bgSurface, tintCap);
}

// server/security.ts
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifyPassword(password, storedHash) {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const expected = Buffer.from(keyHex, "hex");
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}
var SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;
function generateSessionToken() {
  return crypto.randomBytes(32).toString("base64url");
}
function hashSessionToken(rawToken) {
  return crypto.createHash("sha256").update(rawToken.trim(), "utf8").digest("hex");
}
var HEX_REGEX = /^#[0-9A-Fa-f]{6}$/;
function isValidHex(hex) {
  return HEX_REGEX.test(hex.trim());
}
function pickAccessibleForeground(bgHex) {
  return pickContrastForeground(bgHex);
}
function buildValidatedColorScheme(input) {
  const primaryHex = normalizeHex(input.primaryHex, "#0369A1");
  const accentHex = normalizeHex(input.accentHex, "#0EA5E9");
  const surfaceTintHex = normalizeHex(input.surfaceTintHex, "#F0F9FF");
  return {
    primaryHex,
    accentHex,
    surfaceTintHex,
    onPrimaryHex: pickAccessibleForeground(primaryHex),
    onAccentHex: pickAccessibleForeground(accentHex)
  };
}
function validateBrandColorInputs(input) {
  const checks = [
    ["Primary CTA hex", input.primaryHex],
    ["Accent hex", input.accentHex],
    ["Surface tint hex", input.surfaceTintHex]
  ];
  for (const [label, value] of checks) {
    if (value !== void 0 && !isValidHex(value)) {
      return {
        valid: false,
        error: `${label} must be a valid 6-digit hex code (for example #0369A1).`
      };
    }
  }
  const scheme = buildValidatedColorScheme({
    primaryHex: input.primaryHex || "#0369A1",
    accentHex: input.accentHex || "#0EA5E9",
    surfaceTintHex: input.surfaceTintHex || "#F0F9FF"
  });
  const primaryEval = evaluateContrast(scheme.onPrimaryHex, scheme.primaryHex);
  const accentEval = evaluateContrast(scheme.onAccentHex, scheme.accentHex);
  if (!primaryEval.meetsAA || !accentEval.meetsAA) {
    return {
      valid: false,
      error: "Selected brand hex colors failed minimum 4.5:1 WCAG AA foreground contrast validation."
    };
  }
  return { valid: true };
}
function generatePasswordResetToken() {
  return crypto.randomBytes(32).toString("base64url");
}
function hashPasswordResetToken(rawToken) {
  return crypto.createHash("sha256").update(rawToken.trim(), "utf8").digest("hex");
}
function verifyPasswordResetHash(rawToken, storedHashHex) {
  if (!rawToken || !storedHashHex) return false;
  const candidateHex = hashPasswordResetToken(rawToken);
  const a = Buffer.from(candidateHex, "hex");
  const b = Buffer.from(storedHashHex, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
function sanitizeExternalUrl(rawUrl, platform) {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.toString();
      }
    } catch {
      return "";
    }
  }
  const cleanHandle = trimmed.replace(/^@+/, "").replace(/[^a-zA-Z0-9._-]/g, "");
  if (!cleanHandle) return "";
  const platformBases = {
    tiktok: `https://www.tiktok.com/@${cleanHandle}`,
    instagram: `https://www.instagram.com/${cleanHandle}`,
    facebook: `https://www.facebook.com/${cleanHandle}`,
    youtube: `https://www.youtube.com/@${cleanHandle}`,
    x: `https://x.com/${cleanHandle}`,
    linkedin: `https://www.linkedin.com/company/${cleanHandle}`
  };
  return platformBases[platform] || "";
}
function escapeHtml(str) {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function generateOrderTrackingToken() {
  return crypto.randomBytes(32).toString("base64url");
}
function hashOrderTrackingToken(rawToken) {
  return crypto.createHash("sha256").update(rawToken.trim(), "utf8").digest("hex");
}
function verifyOrderTrackingToken(rawToken, storedHashHex) {
  if (!rawToken || !storedHashHex) return false;
  const candidateHex = hashOrderTrackingToken(rawToken);
  if (candidateHex.length !== storedHashHex.length) return false;
  const a = Buffer.from(candidateHex, "hex");
  const b = Buffer.from(storedHashHex, "hex");
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
function generateCsrfToken() {
  return crypto.randomBytes(24).toString("base64url");
}
var SENSITIVE_KEY_PATTERN = /(password|passcode|secret|token|hash|authorization|cookie|apiKey|api_key|recoveryCode)/i;
function redactSensitiveValue(value, depth = 0) {
  if (depth > 6 || value === null || value === void 0) return value;
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => redactSensitiveValue(item, depth + 1));
  }
  if (typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = redactSensitiveValue(v, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

// server/httpMaintenance.ts
function inferSafeAppMode(env = process.env) {
  const raw = (env.APP_MODE || "").trim().toLowerCase();
  if (raw === "demo" || raw === "development" || raw === "production") {
    return raw;
  }
  const nodeEnv = (env.NODE_ENV || "").trim().toLowerCase();
  return nodeEnv === "production" ? "production" : "development";
}
function inferPaymentHealthOnError(env = process.env) {
  const mode = inferSafeAppMode(env);
  const rawProvider = (env.PAYMENT_PROVIDER || "").trim().toLowerCase();
  const hasStripe = Boolean((env.STRIPE_SECRET_KEY || "").trim()) && Boolean((env.STRIPE_WEBHOOK_SECRET || "").trim()) && !(mode === "production" && (env.STRIPE_SECRET_KEY || "").trim().startsWith("sk_test_"));
  if (rawProvider === "stripe") {
    return hasStripe ? "configured" : "missing";
  }
  if (mode === "production") {
    return "missing";
  }
  return "simulated";
}
function buildHealthPayload(input) {
  return {
    mode: input.mode,
    database: input.database,
    payments: input.payments,
    ready: input.ready
  };
}
function renderMaintenanceHtml(options) {
  const isProd = options.mode === "production";
  const brandName = (options.storeName || "").trim() || "Online Store";
  const initials = brandName.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() || "").join("") || "OS";
  const badge = isProd ? "Scheduled Maintenance" : "Setup Incomplete";
  const title = options.title || (isProd ? "We are temporarily unavailable" : "Storefront setup is incomplete");
  const subtitle = options.subtitle || (isProd ? `${brandName} is currently undergoing maintenance while we restore full storefront availability. Please check back shortly.` : "The storefront server could not finish initializing. Review the server logs to complete environment or database configuration.");
  const supportNote = options.supportNote || (isProd ? "No orders have been charged during this interruption. Thank you for your patience." : "Check server startup logs for detailed configuration diagnostics.");
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)} | ${escapeHtml(brandName)}</title>
</head>
<body style="margin:0;background:#0a0e17;color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;">
  <main style="max-width:560px;width:100%;background:#111827;border:1px solid #233046;border-radius:14px;padding:36px 32px;box-sizing:border-box;box-shadow:0 20px 50px rgba(0,0,0,0.45);">
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:20px;">
      <span style="display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:8px;background:#1e293b;border:1px solid #334155;font-weight:700;font-size:13px;letter-spacing:0.06em;color:#f8fafc;">${escapeHtml(initials)}</span>
      <span style="font-size:14px;font-weight:600;letter-spacing:0.04em;color:#e2e8f0;">${escapeHtml(brandName)}</span>
    </div>
    <p style="margin:0 0 10px;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#38bdf8;font-weight:700;">${escapeHtml(badge)}</p>
    <h1 style="margin:0 0 12px;font-size:24px;line-height:1.25;font-weight:700;color:#f8fafc;">${escapeHtml(title)}</h1>
    <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#cbd5e1;">${escapeHtml(subtitle)}</p>
    <div style="border-top:1px solid #1e293b;padding-top:18px;font-size:13px;line-height:1.55;color:#94a3b8;">
      <p style="margin:0 0 16px;">${escapeHtml(supportNote)}</p>
      <a href="/" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#e2e8f0;color:#0f172a;text-decoration:none;font-weight:600;font-size:13px;">Try Again</a>
    </div>
  </main>
</body>
</html>`;
}

// server/httpSecurity.ts
function getClientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return req.ip || req.socket.remoteAddress || "unknown";
}
function createRateLimiter(options) {
  const buckets = /* @__PURE__ */ new Map();
  const message = options.message || "Too many requests. Please wait a moment before trying again.";
  const cleanup = (now) => {
    if (buckets.size < 500) return;
    for (const [k, b] of buckets.entries()) {
      if (b.resetAt <= now) {
        buckets.delete(k);
      }
    }
  };
  return (req, res, next) => {
    const now = Date.now();
    cleanup(now);
    const key = options.keyGenerator ? options.keyGenerator(req) : getClientIp(req);
    const existing = buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      const resetAt = now + options.windowMs;
      buckets.set(key, { count: 1, resetAt });
      res.setHeader("RateLimit-Limit", String(options.maxRequests));
      res.setHeader("RateLimit-Remaining", String(Math.max(0, options.maxRequests - 1)));
      next();
      return;
    }
    existing.count += 1;
    const remaining = Math.max(0, options.maxRequests - existing.count);
    res.setHeader("RateLimit-Limit", String(options.maxRequests));
    res.setHeader("RateLimit-Remaining", String(remaining));
    if (existing.count > options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1e3));
      res.setHeader("Retry-After", String(retryAfterSec));
      res.status(429).json({ error: message, retryAfterSeconds: retryAfterSec });
      return;
    }
    next();
  };
}
function isOriginAllowed(origin, req, env) {
  if (!origin) return true;
  let parsed;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  const normalized = `${parsed.protocol}//${parsed.host}`;
  if (env.allowedOrigins.includes(normalized)) {
    return true;
  }
  const reqHost = (typeof req.headers["x-forwarded-host"] === "string" ? req.headers["x-forwarded-host"].split(",")[0].trim() : void 0) || req.get("host");
  if (reqHost && parsed.host === reqHost) {
    return true;
  }
  if (!env.isProduction && (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")) {
    return true;
  }
  return false;
}
function applySecurityAndCorsMiddleware(env) {
  return (req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
    if (env.isProduction) {
      res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    const origin = typeof req.headers.origin === "string" ? req.headers.origin : void 0;
    if (origin) {
      res.setHeader("Vary", "Origin");
      if (isOriginAllowed(origin, req, env)) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Access-Control-Allow-Credentials", "true");
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
        res.setHeader(
          "Access-Control-Allow-Headers",
          "Content-Type, Authorization, X-CSRF-Token, X-Requested-With, X-Order-Tracking-Token"
        );
        res.setHeader("Access-Control-Max-Age", "600");
      } else if (req.method === "OPTIONS") {
        res.status(403).json({ error: "Origin not allowed by CORS policy." });
        return;
      }
    }
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }
    next();
  };
}

// server/payments/manualDemoAdapter.ts
var ManualDemoPaymentAdapter = class {
  providerId = "manual_demo";
  mode = "demo_manual";
  displayName = "Manual / Demo Order (No Charge)";
  supportsRetry = false;
  supportsRefunds = false;
  supportsReconciliation = false;
  validateCheckoutAmount(amountDisplay, currency) {
    if (!Number.isFinite(amountDisplay) || amountDisplay <= 0) {
      throw new Error(`Invalid order amount for ${currency}.`);
    }
    const zeroDecimal = ["JPY", "KRW", "VND"].includes(currency.toUpperCase());
    return Math.round(zeroDecimal ? amountDisplay : amountDisplay * 100);
  }
  async createCheckout(input) {
    const expectedMinor = this.validateCheckoutAmount(input.amountDisplay, input.currency);
    return {
      provider: this.providerId,
      mode: this.mode,
      paymentStatus: "manual_demo",
      sessionId: `demo-order-${input.order.orderNumber}`,
      amountMinorExpected: expectedMinor,
      message: "Order recorded in Manual / Demo mode. No online payment was processed or charged."
    };
  }
  async verifyWebhook() {
    throw new Error("Manual / Demo payment mode does not accept external payment webhooks.");
  }
  async createRefund() {
    throw new Error("Live refunds are only available when PAYMENT_PROVIDER=stripe is active.");
  }
  async fetchPaymentState() {
    throw new Error("Stripe reconciliation is only available when PAYMENT_PROVIDER=stripe is active.");
  }
};

// server/payments/stripeAdapter.ts
import Stripe from "stripe";
var StripeValidationError = class extends Error {
  statusCode = 400;
  constructor(message) {
    super(message);
    this.name = "StripeValidationError";
  }
};
var ZERO_DECIMAL_CURRENCIES = /* @__PURE__ */ new Set([
  "BIF",
  "CLP",
  "DJF",
  "GNF",
  "JPY",
  "KMF",
  "KRW",
  "MGA",
  "PYG",
  "RWF",
  "UGX",
  "VND",
  "VUV",
  "XAF",
  "XOF",
  "XPF"
]);
var STRIPE_MIN_MINOR_UNITS = {
  USD: 50,
  GBP: 30,
  EUR: 50,
  CAD: 50,
  AUD: 50,
  KES: 5e3,
  JPY: 50,
  KRW: 500,
  VND: 1e4
};
function getCurrencyDecimals(currency) {
  return ZERO_DECIMAL_CURRENCIES.has(currency.trim().toUpperCase()) ? 0 : 2;
}
function getStripeMinimumMinorUnits(currency) {
  const code = currency.trim().toUpperCase();
  return STRIPE_MIN_MINOR_UNITS[code] ?? 50;
}
function minorUnitsToDisplay(amountMinor, currency) {
  const decimals = getCurrencyDecimals(currency);
  if (decimals === 0) return Math.round(amountMinor);
  return Math.round(amountMinor / 100 * 100) / 100;
}
function toStrictMinorUnits(amountDisplay, currency) {
  const code = currency.trim().toUpperCase();
  if (!Number.isFinite(amountDisplay) || amountDisplay <= 0) {
    throw new StripeValidationError(`Invalid payment amount for ${code}. Amount must be greater than zero.`);
  }
  const decimals = getCurrencyDecimals(code);
  const rawMinor = decimals === 0 ? Math.round(amountDisplay) : Math.round(amountDisplay * 100);
  const minMinor = getStripeMinimumMinorUnits(code);
  if (rawMinor < minMinor) {
    const minDisplay = minorUnitsToDisplay(minMinor, code);
    throw new StripeValidationError(
      `Order total (${decimals === 0 ? amountDisplay : amountDisplay.toFixed(2)} ${code}) is below the minimum chargeable Stripe amount of ${decimals === 0 ? minDisplay : minDisplay.toFixed(2)} ${code}.`
    );
  }
  return rawMinor;
}
function verifyPaymentMatchesOrder(event, order) {
  if (event.orderNumber && event.orderNumber.trim().toLowerCase() !== order.orderNumber.trim().toLowerCase()) {
    return {
      ok: false,
      reason: `Order ID mismatch: Stripe event referenced "${event.orderNumber}" instead of "${order.orderNumber}".`
    };
  }
  if (event.currencyCode && event.currencyCode.trim().toUpperCase() !== order.currencyCode.trim().toUpperCase()) {
    return {
      ok: false,
      reason: `Currency mismatch: Stripe charged ${event.currencyCode.toUpperCase()} but order ${order.orderNumber} expects ${order.currencyCode.toUpperCase()}.`
    };
  }
  if (typeof event.amountTotalMinor === "number" && Number.isFinite(event.amountTotalMinor)) {
    const expectedMinor = typeof order.amountMinorExpected === "number" && order.amountMinorExpected > 0 ? order.amountMinorExpected : toStrictMinorUnits(order.grandTotalDisplay, order.currencyCode);
    if (event.amountTotalMinor !== expectedMinor) {
      return {
        ok: false,
        reason: `Amount mismatch: Stripe reported ${event.amountTotalMinor} minor units but order ${order.orderNumber} expects ${expectedMinor} minor units (${order.currencyCode.toUpperCase()}).`
      };
    }
  }
  return { ok: true };
}
function getHeader(headers, name) {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) {
      return Array.isArray(v) ? v[0] : v;
    }
  }
  return void 0;
}
var StripePaymentAdapter = class {
  providerId = "stripe";
  mode = "live_gateway";
  displayName = "Stripe Checkout";
  supportsRetry = true;
  supportsRefunds = true;
  supportsReconciliation = true;
  webhookSecret;
  stripe;
  constructor(secretKey, webhookSecret, stripeClient) {
    this.webhookSecret = webhookSecret;
    this.stripe = stripeClient || new Stripe(secretKey, {
      maxNetworkRetries: 2,
      timeout: 15e3
    });
  }
  validateCheckoutAmount(amountDisplay, currency) {
    return toStrictMinorUnits(amountDisplay, currency);
  }
  async createCheckout(input) {
    const unitAmount = toStrictMinorUnits(input.amountDisplay, input.currency);
    const idempotencyKey = input.idempotencyKey || `checkout-${input.order.orderNumber}-${unitAmount}-${input.currency.toUpperCase()}`;
    const session = await this.stripe.checkout.sessions.create(
      {
        mode: "payment",
        success_url: input.successUrl,
        cancel_url: input.cancelUrl,
        client_reference_id: input.order.orderNumber,
        customer_email: input.order.customerEmail,
        metadata: {
          orderNumber: input.order.orderNumber,
          expectedCurrency: input.currency.toUpperCase(),
          expectedAmountMinor: String(unitAmount)
        },
        payment_intent_data: {
          metadata: {
            orderNumber: input.order.orderNumber,
            expectedCurrency: input.currency.toUpperCase(),
            expectedAmountMinor: String(unitAmount)
          }
        },
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: input.currency.toLowerCase(),
              unit_amount: unitAmount,
              product_data: {
                name: `Order ${input.order.orderNumber}`
              }
            }
          }
        ]
      },
      { idempotencyKey }
    );
    if (!session.id || !session.url) {
      throw new Error("Stripe Checkout session response did not include a session ID and URL.");
    }
    return {
      provider: this.providerId,
      mode: this.mode,
      paymentStatus: "pending_payment",
      sessionId: session.id,
      checkoutUrl: session.url,
      amountMinorExpected: unitAmount,
      message: "Redirecting to Stripe Checkout for secure payment confirmation."
    };
  }
  async verifyWebhook(rawBody, headers) {
    const signatureHeader = getHeader(headers, "stripe-signature");
    if (!signatureHeader) {
      throw new Error("Missing Stripe-Signature header.");
    }
    const event = this.stripe.webhooks.constructEvent(rawBody, signatureHeader, this.webhookSecret);
    const obj = event.data?.object || {};
    const metadata = obj.metadata || {};
    const orderNumber = typeof metadata.orderNumber === "string" && metadata.orderNumber || typeof obj.client_reference_id === "string" && obj.client_reference_id || void 0;
    const paymentIntentField = obj.payment_intent;
    const paymentIntentId = typeof paymentIntentField === "string" ? paymentIntentField : typeof paymentIntentField === "object" && paymentIntentField && "id" in paymentIntentField ? String(paymentIntentField.id || "") || void 0 : event.type.startsWith("payment_intent.") && typeof obj.id === "string" ? obj.id : void 0;
    const currencyCode = typeof obj.currency === "string" ? obj.currency.toUpperCase() : void 0;
    const amountTotalMinor = typeof obj.amount_total === "number" ? obj.amount_total : typeof obj.amount === "number" ? obj.amount : void 0;
    const amountRefundedMinor = typeof obj.amount_refunded === "number" ? obj.amount_refunded : void 0;
    const paymentStatusRaw = typeof obj.payment_status === "string" ? obj.payment_status : void 0;
    if (event.type === "checkout.session.completed") {
      const sessionId = typeof obj.id === "string" ? obj.id : void 0;
      if (paymentStatusRaw === "paid") {
        return {
          eventId: event.id,
          provider: this.providerId,
          type: "payment_succeeded",
          rawEventType: event.type,
          orderNumber,
          sessionId,
          paymentIntentId,
          paymentReference: paymentIntentId || sessionId,
          currencyCode,
          amountTotalMinor,
          paymentStatusRaw
        };
      }
      return {
        eventId: event.id,
        provider: this.providerId,
        type: "payment_processing",
        rawEventType: event.type,
        orderNumber,
        sessionId,
        paymentIntentId,
        paymentReference: paymentIntentId || sessionId,
        currencyCode,
        amountTotalMinor,
        paymentStatusRaw: paymentStatusRaw || "unpaid",
        reason: "Checkout completed; awaiting asynchronous payment settlement."
      };
    }
    if (event.type === "checkout.session.async_payment_succeeded") {
      const sessionId = typeof obj.id === "string" ? obj.id : void 0;
      return {
        eventId: event.id,
        provider: this.providerId,
        type: "payment_succeeded",
        rawEventType: event.type,
        orderNumber,
        sessionId,
        paymentIntentId,
        paymentReference: paymentIntentId || sessionId,
        currencyCode,
        amountTotalMinor,
        paymentStatusRaw: "paid"
      };
    }
    if (event.type === "checkout.session.expired") {
      return {
        eventId: event.id,
        provider: this.providerId,
        type: "payment_expired",
        rawEventType: event.type,
        orderNumber,
        sessionId: typeof obj.id === "string" ? obj.id : void 0,
        paymentIntentId,
        reason: "Checkout session expired before payment completion."
      };
    }
    if (event.type === "checkout.session.async_payment_failed" || event.type === "payment_intent.payment_failed") {
      const lastErr = obj.last_payment_error || {};
      return {
        eventId: event.id,
        provider: this.providerId,
        type: "payment_failed",
        rawEventType: event.type,
        orderNumber,
        sessionId: event.type.startsWith("checkout.session.") && typeof obj.id === "string" ? obj.id : void 0,
        paymentIntentId,
        reason: lastErr.message || "Payment authorization declined or async payment failed."
      };
    }
    if (event.type === "charge.refunded") {
      return {
        eventId: event.id,
        provider: this.providerId,
        type: "charge_refunded",
        rawEventType: event.type,
        orderNumber,
        paymentIntentId,
        paymentReference: paymentIntentId || (typeof obj.id === "string" ? obj.id : void 0),
        currencyCode,
        amountTotalMinor,
        amountRefundedMinor
      };
    }
    if (event.type === "charge.dispute.created" || event.type === "charge.dispute.updated") {
      return {
        eventId: event.id,
        provider: this.providerId,
        type: "dispute_opened",
        rawEventType: event.type,
        orderNumber,
        paymentIntentId,
        paymentReference: paymentIntentId || (typeof obj.charge === "string" ? obj.charge : void 0),
        disputeId: typeof obj.id === "string" ? obj.id : void 0,
        disputeStatus: typeof obj.status === "string" ? obj.status : "open",
        disputeReason: typeof obj.reason === "string" ? obj.reason : void 0,
        amountTotalMinor,
        currencyCode
      };
    }
    if (event.type === "charge.dispute.closed") {
      return {
        eventId: event.id,
        provider: this.providerId,
        type: "dispute_closed",
        rawEventType: event.type,
        orderNumber,
        paymentIntentId,
        paymentReference: paymentIntentId || (typeof obj.charge === "string" ? obj.charge : void 0),
        disputeId: typeof obj.id === "string" ? obj.id : void 0,
        disputeStatus: typeof obj.status === "string" ? obj.status : "closed",
        disputeReason: typeof obj.reason === "string" ? obj.reason : void 0
      };
    }
    return {
      eventId: event.id,
      provider: this.providerId,
      type: "ignored",
      rawEventType: event.type,
      orderNumber,
      sessionId: typeof obj.id === "string" ? obj.id : void 0,
      paymentIntentId
    };
  }
  async createRefund(input) {
    const order = input.order;
    const paymentIntentId = order.paymentIntentId || (order.paymentReference?.startsWith("pi_") ? order.paymentReference : void 0);
    if (!paymentIntentId) {
      throw new StripeValidationError(
        `Order ${order.orderNumber} does not have a Stripe PaymentIntent ID eligible for refund.`
      );
    }
    const totalMinor = typeof order.paidAmountMinor === "number" && order.paidAmountMinor > 0 ? order.paidAmountMinor : typeof order.amountMinorExpected === "number" && order.amountMinorExpected > 0 ? order.amountMinorExpected : toStrictMinorUnits(order.grandTotalDisplay, order.currencyCode);
    const alreadyRefundedMinor = order.refundedAmountMinor ?? 0;
    const remainingMinor = Math.max(0, totalMinor - alreadyRefundedMinor);
    if (remainingMinor <= 0) {
      throw new StripeValidationError(`Order ${order.orderNumber} has already been fully refunded.`);
    }
    let refundMinor;
    if (typeof input.amountMinor === "number") {
      refundMinor = Math.round(input.amountMinor);
    } else if (typeof input.amountDisplay === "number") {
      const decimals = getCurrencyDecimals(order.currencyCode);
      refundMinor = decimals === 0 ? Math.round(input.amountDisplay) : Math.round(input.amountDisplay * 100);
    } else {
      refundMinor = remainingMinor;
    }
    if (!Number.isFinite(refundMinor) || refundMinor <= 0) {
      throw new StripeValidationError("Refund amount must be greater than zero.");
    }
    if (refundMinor > remainingMinor) {
      const maxDisplay = minorUnitsToDisplay(remainingMinor, order.currencyCode);
      throw new StripeValidationError(
        `Refund amount exceeds remaining refundable balance of ${maxDisplay.toFixed(getCurrencyDecimals(order.currencyCode))} ${order.currencyCode}.`
      );
    }
    const refund = await this.stripe.refunds.create(
      {
        payment_intent: paymentIntentId,
        amount: refundMinor,
        reason: input.reason || "requested_by_customer",
        metadata: {
          orderNumber: order.orderNumber
        }
      },
      { idempotencyKey: input.idempotencyKey }
    );
    const newRefundedTotal = alreadyRefundedMinor + refundMinor;
    return {
      refundId: refund.id,
      status: refund.status || "succeeded",
      amountMinor: refundMinor,
      amountDisplay: minorUnitsToDisplay(refundMinor, order.currencyCode),
      currencyCode: order.currencyCode,
      isFullRefund: newRefundedTotal >= totalMinor
    };
  }
  async fetchPaymentState(order) {
    if (order.paymentSessionId && order.paymentSessionId.startsWith("cs_")) {
      const session = await this.stripe.checkout.sessions.retrieve(order.paymentSessionId, {
        expand: ["payment_intent"]
      });
      const pi2 = session.payment_intent && typeof session.payment_intent === "object" ? session.payment_intent : null;
      const paymentIntentId = pi2?.id || (typeof session.payment_intent === "string" ? session.payment_intent : void 0);
      const latestCharge2 = pi2?.latest_charge && typeof pi2.latest_charge === "object" ? pi2.latest_charge : null;
      let amountRefundedMinor2 = latestCharge2?.amount_refunded ?? 0;
      const amountTotalMinor2 = typeof session.amount_total === "number" ? session.amount_total : typeof pi2?.amount_received === "number" ? pi2.amount_received : void 0;
      const currencyCode = (session.currency || pi2?.currency || "").toUpperCase() || void 0;
      let disputed = Boolean(latestCharge2?.disputed);
      if (paymentIntentId && !latestCharge2 && (session.payment_status === "paid" || pi2?.status === "succeeded")) {
        try {
          const fullPi = await this.stripe.paymentIntents.retrieve(paymentIntentId, {
            expand: ["latest_charge"]
          });
          if (fullPi.latest_charge && typeof fullPi.latest_charge === "object") {
            amountRefundedMinor2 = fullPi.latest_charge.amount_refunded ?? 0;
            disputed = Boolean(fullPi.latest_charge.disputed);
          }
        } catch {
        }
      }
      let mappedStatus2 = "unknown";
      if (disputed) {
        mappedStatus2 = "disputed";
      } else if (typeof amountTotalMinor2 === "number" && amountTotalMinor2 > 0 && amountRefundedMinor2 >= amountTotalMinor2) {
        mappedStatus2 = "refunded";
      } else if (amountRefundedMinor2 > 0) {
        mappedStatus2 = "partially_refunded";
      } else if (session.status === "expired") {
        mappedStatus2 = "expired";
      } else if (session.payment_status === "paid" || pi2?.status === "succeeded") {
        mappedStatus2 = "paid";
      } else if (pi2?.status === "processing") {
        mappedStatus2 = "processing";
      } else if (pi2?.status === "requires_payment_method" && pi2.last_payment_error) {
        mappedStatus2 = "failed";
      } else {
        mappedStatus2 = "unpaid";
      }
      return {
        provider: this.providerId,
        sessionId: session.id,
        paymentIntentId,
        sessionStatus: session.status || void 0,
        paymentStatus: mappedStatus2,
        amountTotalMinor: amountTotalMinor2,
        amountRefundedMinor: amountRefundedMinor2,
        currencyCode
      };
    }
    const piId = order.paymentIntentId || (order.paymentReference?.startsWith("pi_") ? order.paymentReference : void 0);
    if (!piId) {
      throw new StripeValidationError(
        `Order ${order.orderNumber} has no Stripe Checkout Session or PaymentIntent reference.`
      );
    }
    const pi = await this.stripe.paymentIntents.retrieve(piId, {
      expand: ["latest_charge"]
    });
    const latestCharge = pi.latest_charge && typeof pi.latest_charge === "object" ? pi.latest_charge : null;
    const amountTotalMinor = pi.amount_received || pi.amount;
    const amountRefundedMinor = latestCharge?.amount_refunded ?? 0;
    let mappedStatus = "unknown";
    if (latestCharge?.disputed) {
      mappedStatus = "disputed";
    } else if (amountTotalMinor > 0 && amountRefundedMinor >= amountTotalMinor) {
      mappedStatus = "refunded";
    } else if (amountRefundedMinor > 0) {
      mappedStatus = "partially_refunded";
    } else if (pi.status === "succeeded") {
      mappedStatus = "paid";
    } else if (pi.status === "processing") {
      mappedStatus = "processing";
    } else if (pi.status === "canceled") {
      mappedStatus = "expired";
    } else if (pi.last_payment_error) {
      mappedStatus = "failed";
    } else {
      mappedStatus = "unpaid";
    }
    return {
      provider: this.providerId,
      paymentIntentId: pi.id,
      paymentStatus: mappedStatus,
      amountTotalMinor,
      amountRefundedMinor,
      currencyCode: pi.currency.toUpperCase()
    };
  }
};

// server/payments/index.ts
function createPaymentAdapter(env, options) {
  if (env.paymentProvider === "stripe") {
    if (!env.stripeSecretKey || !env.stripeWebhookSecret) {
      throw new EnvironmentConfigError(
        "Stripe payment adapter requires STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET.",
        ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"]
      );
    }
    return new StripePaymentAdapter(
      env.stripeSecretKey,
      env.stripeWebhookSecret,
      options?.stripeClient
    );
  }
  if (env.appMode === "production") {
    throw new EnvironmentConfigError(
      "Simulated / manual payments are forbidden when APP_MODE=production. Configure PAYMENT_PROVIDER=stripe with live Stripe credentials.",
      ["PAYMENT_PROVIDER"]
    );
  }
  return new ManualDemoPaymentAdapter();
}

// src/lib/configuratorRules.ts
function getSlotMap(build) {
  return new Map(build.slots.map((s) => [s.id, s]));
}
function extractTagsWithPrefix(product, prefix) {
  if (!product || !Array.isArray(product.compatibilityTags)) return [];
  const normPrefix = prefix.trim().toLowerCase();
  return product.compatibilityTags.map((t) => t.trim().toLowerCase()).filter((t) => normPrefix ? t.startsWith(normPrefix) : true);
}
function evaluateConfiguratorRules(build, selections, productsBySku) {
  const violations = [];
  const slotById = getSlotMap(build);
  const activeBySlot = /* @__PURE__ */ new Map();
  for (const item of selections) {
    if (!item.included || item.qty <= 0 || !item.sku) continue;
    activeBySlot.set(item.slotId, item);
  }
  for (const slot of build.slots) {
    const selected = activeBySlot.get(slot.id);
    if (slot.isRequired && !selected) {
      violations.push({
        ruleId: `required:${slot.id}`,
        code: "REQUIRED_SLOT_MISSING",
        severity: "error",
        message: `"${slot.roleLabel}" is required for ${build.name}.`,
        slotIds: [slot.id]
      });
      continue;
    }
    if (!selected) continue;
    const minQty = Math.max(1, Math.floor(slot.minQty ?? 1));
    const maxQty = Math.max(minQty, slot.allowMultiUnit ? Math.floor(slot.maxQty || 1) : 1);
    if (selected.qty < minQty) {
      violations.push({
        ruleId: `min-qty:${slot.id}`,
        code: "QTY_BELOW_MIN",
        severity: "error",
        message: `"${slot.roleLabel}" requires at least ${minQty} unit${minQty === 1 ? "" : "s"}.`,
        slotIds: [slot.id],
        skus: [selected.sku]
      });
    }
    if (selected.qty > maxQty) {
      violations.push({
        ruleId: `max-qty:${slot.id}`,
        code: "QTY_ABOVE_MAX",
        severity: "error",
        message: `"${slot.roleLabel}" allows at most ${maxQty} unit${maxQty === 1 ? "" : "s"}.`,
        slotIds: [slot.id],
        skus: [selected.sku]
      });
    }
  }
  const seenExclusiveSlotPairs = /* @__PURE__ */ new Set();
  for (const slot of build.slots) {
    if (!activeBySlot.has(slot.id)) continue;
    for (const otherId of slot.mutuallyExclusiveSlotIds || []) {
      if (!activeBySlot.has(otherId) || otherId === slot.id) continue;
      const pairKey = [slot.id, otherId].sort().join("::");
      if (seenExclusiveSlotPairs.has(pairKey)) continue;
      seenExclusiveSlotPairs.add(pairKey);
      const otherSlot = slotById.get(otherId);
      violations.push({
        ruleId: `mutex-slot:${pairKey}`,
        code: "MUTUALLY_EXCLUSIVE_SLOTS",
        severity: "error",
        message: `"${slot.roleLabel}" cannot be combined with "${otherSlot?.roleLabel || otherId}".`,
        slotIds: [slot.id, otherId]
      });
    }
  }
  const allActiveSkus = /* @__PURE__ */ new Map();
  for (const item of activeBySlot.values()) {
    const list = allActiveSkus.get(item.sku) || [];
    list.push(item.slotId);
    allActiveSkus.set(item.sku, list);
  }
  const seenExclusiveSkuPairs = /* @__PURE__ */ new Set();
  for (const slot of build.slots) {
    const selected = activeBySlot.get(slot.id);
    if (!selected) continue;
    for (const blockedSku of slot.mutuallyExclusiveSkus || []) {
      const conflictingSlots = allActiveSkus.get(blockedSku);
      if (!conflictingSlots || conflictingSlots.length === 0) continue;
      const pairKey = [selected.sku, blockedSku].sort().join("::");
      if (seenExclusiveSkuPairs.has(pairKey)) continue;
      seenExclusiveSkuPairs.add(pairKey);
      const selectedProduct = productsBySku.get(selected.sku);
      const blockedProduct = productsBySku.get(blockedSku);
      violations.push({
        ruleId: `mutex-sku:${pairKey}`,
        code: "MUTUALLY_EXCLUSIVE_SKUS",
        severity: "error",
        message: `"${selectedProduct?.name || selected.sku}" cannot be selected together with "${blockedProduct?.name || blockedSku}".`,
        slotIds: Array.from(/* @__PURE__ */ new Set([slot.id, ...conflictingSlots])),
        skus: [selected.sku, blockedSku]
      });
    }
  }
  for (const rule of build.compatibilityRules || []) {
    evaluateCustomRule(rule, slotById, activeBySlot, productsBySku, violations);
  }
  return {
    valid: violations.length === 0,
    violations
  };
}
function evaluateCustomRule(rule, slotById, activeBySlot, productsBySku, violations) {
  switch (rule.type) {
    case "require_slot_if_selected": {
      if (!rule.sourceSlotId || !rule.targetSlotId) return;
      if (activeBySlot.has(rule.sourceSlotId) && !activeBySlot.has(rule.targetSlotId)) {
        const src = slotById.get(rule.sourceSlotId)?.roleLabel || rule.sourceSlotId;
        const tgt = slotById.get(rule.targetSlotId)?.roleLabel || rule.targetSlotId;
        violations.push({
          ruleId: rule.id,
          code: "SLOT_REQUIRES_SLOT",
          severity: "error",
          message: rule.message || `Selecting "${src}" requires "${tgt}" to be included.`,
          slotIds: [rule.sourceSlotId, rule.targetSlotId]
        });
      }
      return;
    }
    case "exclude_slot_if_selected": {
      if (!rule.sourceSlotId || !rule.targetSlotId) return;
      if (activeBySlot.has(rule.sourceSlotId) && activeBySlot.has(rule.targetSlotId)) {
        const src = slotById.get(rule.sourceSlotId)?.roleLabel || rule.sourceSlotId;
        const tgt = slotById.get(rule.targetSlotId)?.roleLabel || rule.targetSlotId;
        violations.push({
          ruleId: rule.id,
          code: "SLOT_EXCLUDES_SLOT",
          severity: "error",
          message: rule.message || `"${src}" and "${tgt}" cannot be included together.`,
          slotIds: [rule.sourceSlotId, rule.targetSlotId]
        });
      }
      return;
    }
    case "exclude_sku_pair": {
      if (!rule.skuA || !rule.skuB) return;
      const matchesA = Array.from(activeBySlot.values()).filter((i) => i.sku === rule.skuA);
      const matchesB = Array.from(activeBySlot.values()).filter((i) => i.sku === rule.skuB);
      if (matchesA.length > 0 && matchesB.length > 0) {
        const nameA = productsBySku.get(rule.skuA)?.name || rule.skuA;
        const nameB = productsBySku.get(rule.skuB)?.name || rule.skuB;
        violations.push({
          ruleId: rule.id,
          code: "MUTUALLY_EXCLUSIVE_SKUS",
          severity: "error",
          message: rule.message || `"${nameA}" and "${nameB}" are mutually exclusive.`,
          slotIds: Array.from(
            /* @__PURE__ */ new Set([...matchesA.map((m) => m.slotId), ...matchesB.map((m) => m.slotId)])
          ),
          skus: [rule.skuA, rule.skuB]
        });
      }
      return;
    }
    case "require_tag_match": {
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
          code: "TAG_MISMATCH",
          severity: "error",
          message: rule.message || `"${srcProd?.name || srcItem.sku}" (${srcTags.join(", ")}) does not match "${tgtProd?.name || tgtItem.sku}" (${tgtTags.join(", ")}).`,
          slotIds: [rule.sourceSlotId, rule.targetSlotId],
          skus: [srcItem.sku, tgtItem.sku]
        });
      }
      return;
    }
    case "max_total_qty_in_group": {
      if (!rule.slotIds?.length || typeof rule.maxTotalQty !== "number") return;
      const limit = Math.max(1, Math.floor(rule.maxTotalQty));
      let total = 0;
      const contributingSlots = [];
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
          code: "GROUP_MAX_QTY_EXCEEDED",
          severity: "error",
          message: rule.message || `${rule.label}: combined quantity (${total}) exceeds limit of ${limit}.`,
          slotIds: contributingSlots
        });
      }
      return;
    }
  }
}

// server/store.ts
import path4 from "node:path";

// server/adapters/localJsonAdapter.ts
import crypto2 from "node:crypto";
import fs from "node:fs";
import path from "node:path";

// server/adapters/types.ts
var InsufficientStockError = class extends Error {
  items;
  constructor(items, message) {
    const summary = items.map((i) => `${i.name || i.sku} (requested ${i.requestedQty}, available ${Math.max(0, i.availableQty)})`).join(", ");
    super(message || `Insufficient stock for: ${summary}`);
    this.name = "InsufficientStockError";
    this.items = items;
  }
};
var ConcurrencyConflictError = class extends Error {
  resource;
  id;
  constructor(resource, id, message) {
    super(
      message || `Concurrent modification conflict on ${resource} "${id}". Refresh and try again.`
    );
    this.name = "ConcurrencyConflictError";
    this.resource = resource;
    this.id = id;
  }
};
function normalizePageQuery(query, defaultSize = 50, maxSize = 200) {
  const rawPage = Number(query?.page);
  const rawSize = Number(query?.pageSize);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const pageSize = Number.isFinite(rawSize) && rawSize >= 1 ? Math.min(maxSize, Math.floor(rawSize)) : defaultSize;
  return { page, pageSize, offset: (page - 1) * pageSize };
}
function buildPaginatedResult(items, total, page, pageSize) {
  const safeTotal = Math.max(0, total);
  return {
    items,
    total: safeTotal,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(safeTotal / pageSize))
  };
}

// server/adapters/localJsonAdapter.ts
function aggregateLines(items) {
  const map = /* @__PURE__ */ new Map();
  for (const item of items) {
    const sku = item.sku.trim().toUpperCase();
    const qty = Math.max(0, Math.floor(item.qty || 0));
    if (!sku || qty <= 0) continue;
    const prev = map.get(sku);
    if (prev) {
      prev.qty += qty;
      if (!prev.name && item.name) prev.name = item.name;
    } else {
      map.set(sku, { sku, qty, name: item.name });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.sku.localeCompare(b.sku));
}
var LocalJsonStoreAdapter = class {
  adapterName;
  isPersistent;
  filePath;
  createSeed;
  normalizeLoaded;
  cache = null;
  writeQueue = Promise.resolve();
  // Sessions are ephemeral by design: never serialized to the JSON document so a
  // config snapshot can never resurrect a revoked session after a cold reload.
  sessions = /* @__PURE__ */ new Map();
  constructor(options) {
    this.adapterName = options.mode;
    this.filePath = options.mode === "memory" ? null : options.filePath;
    this.isPersistent = options.mode === "local-json" && !options.isServerless;
    this.createSeed = options.createSeed;
    this.normalizeLoaded = options.normalizeLoaded;
  }
  async init() {
    this.getSnapshot();
  }
  getSnapshot() {
    if (this.cache) return this.cache;
    if (this.filePath && fs.existsSync(this.filePath)) {
      try {
        const raw = fs.readFileSync(this.filePath, "utf-8");
        const parsed = JSON.parse(raw);
        this.cache = this.normalizeLoaded(parsed);
        return this.cache;
      } catch (err) {
        console.warn("[LocalJsonStoreAdapter] Reinitializing DB from canonical seed due to read error:", err);
      }
    }
    const seeded = this.createSeed();
    this.cache = seeded;
    this.persistSync(seeded);
    return seeded;
  }
  persistSync(db) {
    this.cache = db;
    if (!this.filePath) return;
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const tmpPath = `${this.filePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), "utf-8");
      fs.renameSync(tmpPath, this.filePath);
    } catch (err) {
      console.warn("[LocalJsonStoreAdapter] Disk write skipped:", err);
    }
  }
  async saveSnapshot(db) {
    const task = this.writeQueue.then(() => {
      this.persistSync(db);
    });
    this.writeQueue = task.then(
      () => void 0,
      () => void 0
    );
    return task;
  }
  async mutate(fn) {
    const task = this.writeQueue.then(async () => {
      const db = this.getSnapshot();
      const result = await fn(db);
      this.persistSync(db);
      return result;
    });
    this.writeQueue = task.then(
      () => void 0,
      () => void 0
    );
    return task;
  }
  async withTransaction(fn) {
    const task = this.writeQueue.then(async () => {
      const current = this.getSnapshot();
      const backup = structuredClone(current);
      const tx = {
        nextOrderNumber: async () => this.computeNextOrderNumber(current),
        findOrderByNumber: async (orderNumber) => {
          const target = orderNumber.trim().toLowerCase();
          return current.orders.find((o) => o.orderNumber.toLowerCase() === target) ?? null;
        },
        findOrderByPaymentSession: async (sessionId) => {
          const target = sessionId.trim();
          return current.orders.find((o) => o.paymentSessionId === target) ?? null;
        },
        insertOrder: async (order) => {
          current.orders.unshift(order);
        },
        updateOrder: async (order) => {
          const idx = current.orders.findIndex(
            (o) => o.orderNumber.toLowerCase() === order.orderNumber.toLowerCase()
          );
          if (idx >= 0) current.orders[idx] = order;
        },
        setOrderTrackingTokenHash: async (orderNumber, tokenHash) => {
          if (!current.orderTrackingTokenHashes) current.orderTrackingTokenHashes = {};
          const key = orderNumber.trim().toLowerCase();
          if (tokenHash) current.orderTrackingTokenHashes[key] = tokenHash;
          else delete current.orderTrackingTokenHashes[key];
        },
        findCustomerById: async (id) => current.customers.find((c) => c.id === id) ?? null,
        findCustomerByEmail: async (email) => {
          const target = email.trim().toLowerCase();
          return current.customers.find((c) => c.email.toLowerCase() === target) ?? null;
        },
        findCustomerByReferralCode: async (code) => {
          const target = code.trim().toUpperCase();
          return current.customers.find((c) => c.referralCode.toUpperCase() === target) ?? null;
        },
        insertCustomer: async (record) => {
          current.customers.push(record);
        },
        updateCustomer: async (record) => {
          const idx = current.customers.findIndex((c) => c.id === record.id);
          if (idx >= 0) current.customers[idx] = record;
        },
        anonymizeOrdersForCustomer: async (customerId, customerEmail, anonymizedEmail) => {
          const targetEmail = customerEmail.trim().toLowerCase();
          let count = 0;
          for (const order of current.orders) {
            if (order.customerId === customerId || order.customerEmail.toLowerCase() === targetEmail) {
              order.customerEmail = anonymizedEmail;
              order.customerName = "Deleted Customer";
              order.shippingAddress = "Redacted (Account Deleted)";
              if (current.orderTrackingTokenHashes) {
                delete current.orderTrackingTokenHashes[order.orderNumber.toLowerCase()];
              }
              count += 1;
            }
          }
          return count;
        },
        deleteSavedBuildsForCustomer: async (customerId) => {
          const before = current.savedBuilds.length;
          current.savedBuilds = current.savedBuilds.filter((b) => b.customerId !== customerId);
          return before - current.savedBuilds.length;
        },
        consumePasswordResetToken: async (id, consumedAt) => {
          const rec = (current.passwordResetTokens || []).find((r) => r.id === id);
          if (rec && !rec.consumedAt) {
            rec.consumedAt = consumedAt;
            return true;
          }
          return false;
        },
        revokeSessionsForSubject: async (sub, role) => this.revokeSessionsSync(sub, role),
        recordWebhookEvent: async (event) => {
          if (!Array.isArray(current.processedWebhookEvents)) {
            current.processedWebhookEvents = [];
          }
          if (current.processedWebhookEvents.some((e) => e.eventId === event.eventId)) {
            return false;
          }
          current.processedWebhookEvents.push({
            ...event,
            status: event.status || "processed",
            attempts: event.attempts ?? 1,
            updatedAt: event.updatedAt || event.processedAt
          });
          if (current.processedWebhookEvents.length > 500) {
            current.processedWebhookEvents = current.processedWebhookEvents.slice(-500);
          }
          return true;
        },
        claimWebhookEvent: async (event) => this.claimWebhookEventInDb(current, event),
        completeWebhookEvent: async (eventId, status, details) => this.completeWebhookEventInDb(current, eventId, status, details),
        insertReferralLedgerEntry: async (entry) => {
          if (!current.referralLedger.some((e) => e.id === entry.id)) {
            current.referralLedger.unshift(entry);
          }
        },
        updateReferralLedgerEntry: async (entry) => {
          const idx = current.referralLedger.findIndex((e) => e.id === entry.id);
          if (idx >= 0) current.referralLedger[idx] = entry;
        },
        voidPendingReferralsForOrder: async (orderNumber) => {
          const target = orderNumber.trim().toLowerCase();
          let count = 0;
          for (const entry of current.referralLedger) {
            if (entry.orderNumber.toLowerCase() === target && entry.status === "pending_hold") {
              entry.status = "voided";
              count += 1;
            }
          }
          return count;
        },
        releaseExpiredStockReservations: async (nowIso, targetSkus) => this.releaseExpiredInDb(current, nowIso || (/* @__PURE__ */ new Date()).toISOString(), targetSkus),
        reserveStockForOrder: async (params) => this.reserveStockInDb(current, params),
        consumeStockForOrder: async (params) => this.consumeStockInDb(current, params),
        releaseStockReservationsForOrder: async (params) => this.releaseOrderReservationsInDb(current, params),
        restoreStockForOrder: async (params) => this.restoreStockInDb(current, params),
        upsertInventoryItem: async (params) => this.upsertInventoryInDb(current, params)
      };
      try {
        const result = await fn(tx);
        this.persistSync(current);
        return result;
      } catch (err) {
        this.cache = backup;
        throw err;
      }
    });
    this.writeQueue = task.then(
      () => void 0,
      () => void 0
    );
    return task;
  }
  computeNextOrderNumber(db) {
    const year = (/* @__PURE__ */ new Date()).getFullYear();
    const rawPrefix = String(db.storeProfile?.orderNumberPrefix || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
    const prefix = rawPrefix.length >= 2 ? rawPrefix : "SB";
    const existingMax = db.orders.reduce((max, o) => {
      const match = o.orderNumber.match(/^[A-Z0-9]{2,6}-\d{4}-(\d+)$/i);
      return match ? Math.max(max, Number(match[1])) : max;
    }, 1042);
    const seq = Math.max(db.orderSequence ?? 1042, existingMax) + 1;
    db.orderSequence = seq;
    return `${prefix}-${year}-${seq}`;
  }
  async nextOrderNumber() {
    const db = this.getSnapshot();
    return this.computeNextOrderNumber(db);
  }
  // ---------------------------------------------------------------------------
  // Targeted Order queries & writes
  // ---------------------------------------------------------------------------
  async findOrderByNumber(orderNumber) {
    const target = orderNumber.trim().toLowerCase();
    return this.getSnapshot().orders.find((o) => o.orderNumber.toLowerCase() === target) ?? null;
  }
  async findOrderByPaymentSession(sessionId) {
    const target = sessionId.trim();
    return this.getSnapshot().orders.find((o) => o.paymentSessionId === target) ?? null;
  }
  async listOrders(query = {}) {
    const { page, pageSize, offset } = normalizePageQuery(query);
    let items = [...this.getSnapshot().orders];
    if (query.customerId || query.customerEmail) {
      const email = query.customerEmail?.trim().toLowerCase();
      items = items.filter(
        (o) => query.customerId && o.customerId === query.customerId || email && o.customerEmail.toLowerCase() === email
      );
    }
    if (query.status?.trim()) {
      const status = query.status.trim();
      items = items.filter((o) => o.status === status);
    }
    if (query.fulfillmentStatus?.trim()) {
      const target = query.fulfillmentStatus.trim();
      items = items.filter((o) => {
        const eff = o.fulfillmentStatus || (o.status === "Confirmed" ? "Payment Confirmed" : o.status);
        return eff === target;
      });
    }
    if (query.paymentStatus?.trim()) {
      const target = query.paymentStatus.trim();
      items = items.filter((o) => o.paymentStatus === target);
    }
    if (query.search?.trim()) {
      const needle = query.search.trim().toLowerCase();
      items = items.filter(
        (o) => o.orderNumber.toLowerCase().includes(needle) || o.customerEmail.toLowerCase().includes(needle) || o.customerName.toLowerCase().includes(needle) || (o.trackingNumber || "").toLowerCase().includes(needle)
      );
    }
    items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return buildPaginatedResult(items.slice(offset, offset + pageSize), items.length, page, pageSize);
  }
  async listOrdersSince(sinceIso) {
    const cutoffMs = Date.parse(sinceIso);
    return this.getSnapshot().orders.filter(
      (o) => o.status !== "Cancelled" && Date.parse(o.createdAt) >= cutoffMs
    );
  }
  async getCustomerOrderInsights(customerId, customerEmail) {
    const email = customerEmail.trim().toLowerCase();
    const orders = this.getSnapshot().orders.filter(
      (o) => o.customerId === customerId || o.customerEmail.toLowerCase() === email
    );
    return {
      totalOrders: orders.length,
      totalBundleSavings: Math.round(
        orders.reduce(
          (sum, o) => sum + o.buildTierDiscountDisplay + o.storefrontSaleSavingsDisplay,
          0
        ) * 100
      ) / 100
    };
  }
  async insertOrder(order) {
    await this.mutate((db) => {
      db.orders.unshift(order);
    });
  }
  async updateOrder(order) {
    await this.mutate((db) => {
      const idx = db.orders.findIndex(
        (o) => o.orderNumber.toLowerCase() === order.orderNumber.toLowerCase()
      );
      if (idx >= 0) db.orders[idx] = order;
    });
  }
  // ---------------------------------------------------------------------------
  // Targeted Customer queries & writes
  // ---------------------------------------------------------------------------
  async findCustomerById(id) {
    return this.getSnapshot().customers.find((c) => c.id === id) ?? null;
  }
  async findCustomerByEmail(email) {
    const target = email.trim().toLowerCase();
    return this.getSnapshot().customers.find((c) => c.email.toLowerCase() === target) ?? null;
  }
  async findCustomerByReferralCode(code) {
    const target = code.trim().toUpperCase();
    return this.getSnapshot().customers.find((c) => c.referralCode.toUpperCase() === target) ?? null;
  }
  async listCustomers(query = {}) {
    const { page, pageSize, offset } = normalizePageQuery(query);
    let items = [...this.getSnapshot().customers];
    if (query.search?.trim()) {
      const needle = query.search.trim().toLowerCase();
      items = items.filter(
        (c) => c.email.toLowerCase().includes(needle) || c.referralCode.toLowerCase().includes(needle) || c.fullName.toLowerCase().includes(needle)
      );
    }
    items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return buildPaginatedResult(items.slice(offset, offset + pageSize), items.length, page, pageSize);
  }
  async insertCustomer(record) {
    await this.mutate((db) => {
      db.customers.push(record);
    });
  }
  async updateCustomer(record) {
    await this.mutate((db) => {
      const idx = db.customers.findIndex((c) => c.id === record.id);
      if (idx >= 0) db.customers[idx] = record;
    });
  }
  // ---------------------------------------------------------------------------
  // Targeted Password Reset Token queries & writes
  // ---------------------------------------------------------------------------
  async issuePasswordResetToken(record) {
    await this.mutate((db) => {
      if (!Array.isArray(db.passwordResetTokens)) db.passwordResetTokens = [];
      for (const existing of db.passwordResetTokens) {
        if (existing.customerId === record.customerId && !existing.consumedAt) {
          existing.consumedAt = record.createdAt;
        }
      }
      db.passwordResetTokens.push(record);
      const cutoff = Date.now() - 24 * 60 * 60 * 1e3;
      db.passwordResetTokens = db.passwordResetTokens.filter(
        (t) => new Date(t.createdAt).getTime() >= cutoff
      );
    });
  }
  async listActivePasswordResetTokens(customerId, email) {
    const cleanEmail = email.trim().toLowerCase();
    const nowMs = Date.now();
    return (this.getSnapshot().passwordResetTokens || []).filter(
      (r) => r.customerId === customerId && r.email.toLowerCase() === cleanEmail && !r.consumedAt && new Date(r.expiresAt).getTime() > nowMs
    );
  }
  async consumePasswordResetToken(id, consumedAt) {
    let consumed = false;
    await this.mutate((db) => {
      const rec = (db.passwordResetTokens || []).find((r) => r.id === id);
      if (rec && !rec.consumedAt) {
        rec.consumedAt = consumedAt;
        consumed = true;
      }
    });
    return consumed;
  }
  claimWebhookEventInDb(db, event) {
    if (!Array.isArray(db.processedWebhookEvents)) db.processedWebhookEvents = [];
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const existing = db.processedWebhookEvents.find((e) => e.eventId === event.eventId);
    if (!existing) {
      db.processedWebhookEvents.push({
        ...event,
        status: "received",
        attempts: 1,
        errorMessage: void 0,
        processedAt: event.processedAt || nowIso,
        updatedAt: nowIso
      });
      if (db.processedWebhookEvents.length > 500) {
        db.processedWebhookEvents = db.processedWebhookEvents.slice(-500);
      }
      return { claimed: true, status: "received", attempts: 1 };
    }
    const existingStatus = existing.status || "processed";
    const updatedMs = existing.updatedAt ? Date.parse(existing.updatedAt) : Date.parse(existing.processedAt);
    const isStaleReceived = existingStatus === "received" && Number.isFinite(updatedMs) && Date.now() - updatedMs > 12e4;
    if (existingStatus === "failed" || isStaleReceived) {
      existing.status = "received";
      existing.attempts = (existing.attempts ?? 1) + 1;
      existing.errorMessage = void 0;
      existing.orderNumber = event.orderNumber ?? existing.orderNumber;
      existing.updatedAt = nowIso;
      return { claimed: true, status: "received", attempts: existing.attempts };
    }
    return {
      claimed: false,
      status: existingStatus,
      attempts: existing.attempts ?? 1
    };
  }
  completeWebhookEventInDb(db, eventId, status, details) {
    if (!Array.isArray(db.processedWebhookEvents)) return;
    const existing = db.processedWebhookEvents.find((e) => e.eventId === eventId);
    if (!existing) return;
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    existing.status = status;
    if (details?.orderNumber) existing.orderNumber = details.orderNumber;
    existing.errorMessage = details?.errorMessage;
    existing.processedAt = nowIso;
    existing.updatedAt = nowIso;
  }
  async recordWebhookEvent(event) {
    let isNew = false;
    await this.mutate((db) => {
      if (!Array.isArray(db.processedWebhookEvents)) db.processedWebhookEvents = [];
      if (!db.processedWebhookEvents.some((e) => e.eventId === event.eventId)) {
        db.processedWebhookEvents.push({
          ...event,
          status: event.status || "processed",
          attempts: event.attempts ?? 1,
          updatedAt: event.updatedAt || event.processedAt
        });
        if (db.processedWebhookEvents.length > 500) {
          db.processedWebhookEvents = db.processedWebhookEvents.slice(-500);
        }
        isNew = true;
      }
    });
    return isNew;
  }
  async claimWebhookEvent(event) {
    let result = { claimed: false };
    await this.mutate((db) => {
      result = this.claimWebhookEventInDb(db, event);
    });
    return result;
  }
  async completeWebhookEvent(eventId, status, details) {
    await this.mutate((db) => {
      this.completeWebhookEventInDb(db, eventId, status, details);
    });
  }
  async listWebhookEvents(query) {
    const { page, pageSize, offset } = normalizePageQuery(query, 50, 200);
    const all = [...this.getSnapshot().processedWebhookEvents || []].sort(
      (a, b) => String(b.updatedAt || b.processedAt).localeCompare(String(a.updatedAt || a.processedAt))
    );
    return buildPaginatedResult(all.slice(offset, offset + pageSize), all.length, page, pageSize);
  }
  // ---------------------------------------------------------------------------
  // Targeted Saved Build queries & writes
  // ---------------------------------------------------------------------------
  async findSavedBuildById(id) {
    return this.getSnapshot().savedBuilds.find((s) => s.id === id) ?? null;
  }
  async findSavedBuildByShareToken(token) {
    const target = token.trim();
    return this.getSnapshot().savedBuilds.find((s) => s.shareToken === target) ?? null;
  }
  async findPublicSavedBuildByIdOrToken(idOrToken) {
    const target = idOrToken.trim();
    return this.getSnapshot().savedBuilds.find(
      (s) => s.isPublic && (s.id === target || s.shareToken === target)
    ) ?? null;
  }
  async listSavedBuilds(query = {}) {
    const { page, pageSize, offset } = normalizePageQuery(query);
    let items = [...this.getSnapshot().savedBuilds];
    if (query.customerId) {
      items = items.filter((b) => b.customerId === query.customerId);
    }
    if (typeof query.isPublic === "boolean") {
      items = items.filter((b) => Boolean(b.isPublic) === query.isPublic);
    }
    if (query.buildSlug?.trim()) {
      const slug = query.buildSlug.trim().toLowerCase();
      items = items.filter((b) => b.buildSlug.toLowerCase() === slug);
    }
    items.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    return buildPaginatedResult(items.slice(offset, offset + pageSize), items.length, page, pageSize);
  }
  async insertSavedBuild(record) {
    await this.mutate((db) => {
      if (!db.savedBuilds.some((s) => s.id === record.id)) db.savedBuilds.unshift(record);
    });
  }
  async updateSavedBuild(record) {
    await this.mutate((db) => {
      const idx = db.savedBuilds.findIndex((s) => s.id === record.id);
      if (idx >= 0) db.savedBuilds[idx] = record;
    });
  }
  async deleteSavedBuild(id) {
    await this.mutate((db) => {
      const idx = db.savedBuilds.findIndex((s) => s.id === id);
      if (idx >= 0) db.savedBuilds.splice(idx, 1);
    });
  }
  // ---------------------------------------------------------------------------
  // Targeted Referral Ledger queries & writes
  // ---------------------------------------------------------------------------
  async findReferralLedgerEntryById(id) {
    return this.getSnapshot().referralLedger.find((r) => r.id === id) ?? null;
  }
  async listReferralLedger(query = {}) {
    const { page, pageSize, offset } = normalizePageQuery(query);
    let items = [...this.getSnapshot().referralLedger];
    if (query.referrerCustomerId) {
      items = items.filter((r) => r.referrerCustomerId === query.referrerCustomerId);
    }
    if (query.orderNumber?.trim()) {
      const orderNum = query.orderNumber.trim().toLowerCase();
      items = items.filter((r) => r.orderNumber.toLowerCase() === orderNum);
    }
    if (query.status?.trim()) {
      const status = query.status.trim();
      items = items.filter((r) => r.status === status);
    }
    items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return buildPaginatedResult(items.slice(offset, offset + pageSize), items.length, page, pageSize);
  }
  async getCustomerReferralEarningsUsd(referrerCustomerId) {
    const sum = this.getSnapshot().referralLedger.filter((r) => r.referrerCustomerId === referrerCustomerId).reduce((acc, r) => acc + r.commissionUsd, 0);
    return Math.round(sum * 100) / 100;
  }
  async insertReferralLedgerEntry(entry) {
    await this.mutate((db) => {
      if (!db.referralLedger.some((e) => e.id === entry.id)) db.referralLedger.unshift(entry);
    });
  }
  async updateReferralLedgerEntry(entry) {
    await this.mutate((db) => {
      const idx = db.referralLedger.findIndex((e) => e.id === entry.id);
      if (idx >= 0) db.referralLedger[idx] = entry;
    });
  }
  async voidPendingReferralsForOrder(orderNumber) {
    const target = orderNumber.trim().toLowerCase();
    let count = 0;
    await this.mutate((db) => {
      for (const entry of db.referralLedger) {
        if (entry.orderNumber.toLowerCase() === target && entry.status === "pending_hold") {
          entry.status = "voided";
          count += 1;
        }
      }
    });
    return count;
  }
  async setOrderTrackingTokenHash(orderNumber, tokenHash) {
    await this.mutate((db) => {
      if (!db.orderTrackingTokenHashes) db.orderTrackingTokenHashes = {};
      const key = orderNumber.trim().toLowerCase();
      if (tokenHash) db.orderTrackingTokenHashes[key] = tokenHash;
      else delete db.orderTrackingTokenHashes[key];
    });
  }
  async getOrderTrackingTokenHash(orderNumber) {
    const key = orderNumber.trim().toLowerCase();
    return this.getSnapshot().orderTrackingTokenHashes?.[key] ?? null;
  }
  async appendAdminAuditLog(entry) {
    await this.mutate((db) => {
      if (!Array.isArray(db.adminAuditLogs)) db.adminAuditLogs = [];
      db.adminAuditLogs.unshift(entry);
      if (db.adminAuditLogs.length > 5e3) {
        db.adminAuditLogs = db.adminAuditLogs.slice(0, 5e3);
      }
    });
  }
  async listAdminAuditLogs(query = {}) {
    const { page, pageSize, offset } = normalizePageQuery(query);
    let items = [...this.getSnapshot().adminAuditLogs || []];
    if (query.action?.trim()) {
      const action = query.action.trim();
      items = items.filter((e) => e.action === action);
    }
    if (query.targetType?.trim()) {
      const targetType = query.targetType.trim();
      items = items.filter((e) => e.targetType === targetType);
    }
    if (query.targetId?.trim()) {
      const targetId = query.targetId.trim();
      items = items.filter((e) => e.targetId === targetId);
    }
    items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return buildPaginatedResult(items.slice(offset, offset + pageSize), items.length, page, pageSize);
  }
  revokeSessionsSync(sub, role) {
    let count = 0;
    for (const [hash, record] of this.sessions) {
      if (record.sub === sub && (!role || record.role === role)) {
        this.sessions.delete(hash);
        count += 1;
      }
    }
    return count;
  }
  async createSession(record) {
    const now = Date.now();
    for (const [hash, existing] of this.sessions) {
      if (new Date(existing.expiresAt).getTime() <= now) {
        this.sessions.delete(hash);
      }
    }
    this.sessions.set(record.tokenHash, record);
  }
  async findSession(tokenHash) {
    const record = this.sessions.get(tokenHash);
    if (!record) return null;
    if (new Date(record.expiresAt).getTime() <= Date.now()) {
      this.sessions.delete(tokenHash);
      return null;
    }
    return record;
  }
  async deleteSession(tokenHash) {
    this.sessions.delete(tokenHash);
  }
  async revokeSessionsForSubject(sub, role) {
    return this.revokeSessionsSync(sub, role);
  }
  ensureInventoryCollections(db) {
    if (!Array.isArray(db.inventoryItems)) db.inventoryItems = [];
    if (!Array.isArray(db.stockReservations)) db.stockReservations = [];
    if (!Array.isArray(db.inventoryAdjustments)) db.inventoryAdjustments = [];
    const bySku = new Map(db.inventoryItems.map((i) => [i.sku.toUpperCase(), i]));
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    for (const prod of db.products || []) {
      const sku = prod.sku.toUpperCase();
      if (!bySku.has(sku)) {
        const rec = {
          sku,
          onHandQty: Math.max(0, Math.floor(prod.stockQty ?? 0)),
          reservedQty: 0,
          lowStockThreshold: prod.lowStockThreshold ?? 5,
          updatedAt: nowIso
        };
        db.inventoryItems.push(rec);
        bySku.set(sku, rec);
      }
    }
  }
  pushAdjustment(db, entry) {
    if (!Array.isArray(db.inventoryAdjustments)) db.inventoryAdjustments = [];
    db.inventoryAdjustments.unshift(entry);
    if (db.inventoryAdjustments.length > 5e3) {
      db.inventoryAdjustments = db.inventoryAdjustments.slice(0, 5e3);
    }
  }
  syncProductStockQty(db, sku, onHandQty) {
    const prod = (db.products || []).find((p) => p.sku.toUpperCase() === sku.toUpperCase());
    if (prod) {
      prod.stockQty = Math.max(0, onHandQty);
    }
  }
  releaseExpiredInDb(db, nowIso, targetSkus) {
    this.ensureInventoryCollections(db);
    const nowMs = Date.parse(nowIso);
    const skuFilter = targetSkus && targetSkus.length > 0 ? new Set(targetSkus.map((s) => s.toUpperCase())) : null;
    let released = 0;
    for (const res of db.stockReservations) {
      if (res.status !== "active") continue;
      if (skuFilter && !skuFilter.has(res.sku.toUpperCase())) continue;
      if (Date.parse(res.expiresAt) > nowMs) continue;
      res.status = "expired";
      res.updatedAt = nowIso;
      const item = db.inventoryItems.find((i) => i.sku.toUpperCase() === res.sku.toUpperCase());
      if (item) {
        item.reservedQty = Math.max(0, item.reservedQty - res.qty);
        item.updatedAt = nowIso;
        this.pushAdjustment(db, {
          id: `adj-${crypto2.randomBytes(6).toString("hex")}`,
          sku: item.sku,
          deltaQty: 0,
          reservedDelta: -res.qty,
          previousOnHand: item.onHandQty,
          newOnHand: item.onHandQty,
          reason: "reservation_expired",
          orderNumber: res.orderNumber,
          actor: "system",
          note: "Expired reservation released automatically.",
          createdAt: nowIso
        });
      }
      released += 1;
    }
    return released;
  }
  reserveStockInDb(db, params) {
    this.ensureInventoryCollections(db);
    const aggregated = aggregateLines(params.items);
    if (aggregated.length === 0) return { reservationIds: [], expiresAt: params.expiresAt };
    this.releaseExpiredInDb(
      db,
      params.nowIso,
      aggregated.map((a) => a.sku)
    );
    const bySku = new Map(db.inventoryItems.map((i) => [i.sku.toUpperCase(), i]));
    const shortItems = [];
    for (const line of aggregated) {
      const inv = bySku.get(line.sku);
      const available = inv ? inv.onHandQty - inv.reservedQty : 0;
      if (!inv || available < line.qty) {
        shortItems.push({
          sku: line.sku,
          name: line.name,
          requestedQty: line.qty,
          availableQty: Math.max(0, available)
        });
      }
    }
    if (shortItems.length > 0) {
      throw new InsufficientStockError(shortItems);
    }
    const reservationIds = [];
    for (const line of aggregated) {
      const inv = bySku.get(line.sku);
      const id = `res-${crypto2.randomBytes(6).toString("hex")}`;
      reservationIds.push(id);
      inv.reservedQty += line.qty;
      inv.updatedAt = params.nowIso;
      db.stockReservations.push({
        id,
        orderNumber: params.orderNumber,
        sku: line.sku,
        qty: line.qty,
        status: "active",
        expiresAt: params.expiresAt,
        createdAt: params.nowIso,
        updatedAt: params.nowIso
      });
      this.pushAdjustment(db, {
        id: `adj-${crypto2.randomBytes(6).toString("hex")}`,
        sku: line.sku,
        deltaQty: 0,
        reservedDelta: line.qty,
        previousOnHand: inv.onHandQty,
        newOnHand: inv.onHandQty,
        reason: "checkout_reserved",
        orderNumber: params.orderNumber,
        actor: params.actor || "customer",
        note: `Reserved ${line.qty} unit(s) until ${params.expiresAt}.`,
        createdAt: params.nowIso
      });
    }
    return { reservationIds, expiresAt: params.expiresAt };
  }
  consumeStockInDb(db, params) {
    this.ensureInventoryCollections(db);
    const reservedBySku = /* @__PURE__ */ new Map();
    for (const res of db.stockReservations) {
      if (res.orderNumber === params.orderNumber && res.status === "active") {
        res.status = "consumed";
        res.updatedAt = params.nowIso;
        const sku = res.sku.toUpperCase();
        reservedBySku.set(sku, (reservedBySku.get(sku) ?? 0) + res.qty);
      }
    }
    const aggregated = aggregateLines(params.items);
    if (aggregated.length === 0 && reservedBySku.size === 0) {
      return { deducted: false, oversellSkus: [], lowStockSkus: [] };
    }
    const skus = Array.from(/* @__PURE__ */ new Set([...aggregated.map((a) => a.sku), ...reservedBySku.keys()])).sort();
    const bySku = new Map(db.inventoryItems.map((i) => [i.sku.toUpperCase(), i]));
    const reqBySku = new Map(aggregated.map((a) => [a.sku, a.qty]));
    const oversellSkus = [];
    const lowStockSkus = [];
    for (const sku of skus) {
      const inv = bySku.get(sku);
      if (!inv) continue;
      const prevOnHand = inv.onHandQty;
      const prevReserved = inv.reservedQty;
      const qtyToDeduct = reqBySku.get(sku) ?? reservedBySku.get(sku) ?? 0;
      const reservedRelease = reservedBySku.get(sku) ?? 0;
      if (prevOnHand < qtyToDeduct) {
        oversellSkus.push(sku);
      }
      inv.onHandQty = Math.max(0, prevOnHand - qtyToDeduct);
      inv.reservedQty = Math.max(0, prevReserved - reservedRelease);
      inv.updatedAt = params.nowIso;
      this.syncProductStockQty(db, sku, inv.onHandQty);
      this.pushAdjustment(db, {
        id: `adj-${crypto2.randomBytes(6).toString("hex")}`,
        sku,
        deltaQty: inv.onHandQty - prevOnHand,
        reservedDelta: inv.reservedQty - prevReserved,
        previousOnHand: prevOnHand,
        newOnHand: inv.onHandQty,
        reason: "payment_confirmed",
        orderNumber: params.orderNumber,
        actor: params.actor || "stripe_webhook",
        note: prevOnHand < qtyToDeduct ? `Payment settled after reservation expiry; clamped on-hand stock at 0 (requested ${qtyToDeduct}, had ${prevOnHand}).` : `Permanently deducted ${qtyToDeduct} unit(s) upon payment confirmation.`,
        createdAt: params.nowIso
      });
      const availableQty = Math.max(0, inv.onHandQty - inv.reservedQty);
      if (availableQty <= inv.lowStockThreshold) {
        lowStockSkus.push({
          sku,
          onHandQty: inv.onHandQty,
          availableQty,
          lowStockThreshold: inv.lowStockThreshold
        });
      }
    }
    return { deducted: true, oversellSkus, lowStockSkus };
  }
  releaseOrderReservationsInDb(db, params) {
    this.ensureInventoryCollections(db);
    const nextStatus = params.reason === "reservation_expired" ? "expired" : "released";
    let count = 0;
    for (const res of db.stockReservations) {
      if (res.orderNumber === params.orderNumber && res.status === "active") {
        res.status = nextStatus;
        res.updatedAt = params.nowIso;
        const inv = db.inventoryItems.find((i) => i.sku.toUpperCase() === res.sku.toUpperCase());
        if (inv) {
          inv.reservedQty = Math.max(0, inv.reservedQty - res.qty);
          inv.updatedAt = params.nowIso;
          this.pushAdjustment(db, {
            id: `adj-${crypto2.randomBytes(6).toString("hex")}`,
            sku: inv.sku,
            deltaQty: 0,
            reservedDelta: -res.qty,
            previousOnHand: inv.onHandQty,
            newOnHand: inv.onHandQty,
            reason: params.reason,
            orderNumber: params.orderNumber,
            actor: params.actor || "system",
            note: params.note || `Released ${res.qty} reserved unit(s).`,
            createdAt: params.nowIso
          });
        }
        count += 1;
      }
    }
    return count;
  }
  restoreStockInDb(db, params) {
    this.ensureInventoryCollections(db);
    const aggregated = aggregateLines(params.items);
    let restored = 0;
    for (const line of aggregated) {
      const inv = db.inventoryItems.find((i) => i.sku.toUpperCase() === line.sku);
      if (!inv) continue;
      const prev = inv.onHandQty;
      inv.onHandQty += line.qty;
      inv.updatedAt = params.nowIso;
      this.syncProductStockQty(db, line.sku, inv.onHandQty);
      this.pushAdjustment(db, {
        id: `adj-${crypto2.randomBytes(6).toString("hex")}`,
        sku: line.sku,
        deltaQty: line.qty,
        reservedDelta: 0,
        previousOnHand: prev,
        newOnHand: inv.onHandQty,
        reason: params.reason,
        orderNumber: params.orderNumber,
        actor: params.actor || "admin",
        note: params.note || `Restored ${line.qty} unit(s) back to inventory.`,
        createdAt: params.nowIso
      });
      restored += line.qty;
    }
    return restored;
  }
  upsertInventoryInDb(db, params) {
    this.ensureInventoryCollections(db);
    const sku = params.sku.trim().toUpperCase();
    const nextQty = Math.max(0, Math.floor(params.onHandQty));
    const existing = db.inventoryItems.find((i) => i.sku.toUpperCase() === sku);
    if (!existing) {
      const rec = {
        sku,
        onHandQty: nextQty,
        reservedQty: 0,
        lowStockThreshold: typeof params.lowStockThreshold === "number" && params.lowStockThreshold >= 0 ? Math.floor(params.lowStockThreshold) : 5,
        updatedAt: params.nowIso
      };
      db.inventoryItems.push(rec);
      this.syncProductStockQty(db, sku, nextQty);
      this.pushAdjustment(db, {
        id: `adj-${crypto2.randomBytes(6).toString("hex")}`,
        sku,
        deltaQty: nextQty,
        reservedDelta: 0,
        previousOnHand: 0,
        newOnHand: nextQty,
        reason: params.reason,
        actor: params.actor || "admin",
        note: params.note || "Inventory item initialized.",
        createdAt: params.nowIso
      });
      return rec;
    }
    const prev = existing.onHandQty;
    existing.onHandQty = nextQty;
    if (typeof params.lowStockThreshold === "number" && params.lowStockThreshold >= 0) {
      existing.lowStockThreshold = Math.floor(params.lowStockThreshold);
    }
    existing.updatedAt = params.nowIso;
    this.syncProductStockQty(db, sku, nextQty);
    if (nextQty !== prev) {
      this.pushAdjustment(db, {
        id: `adj-${crypto2.randomBytes(6).toString("hex")}`,
        sku,
        deltaQty: nextQty - prev,
        reservedDelta: 0,
        previousOnHand: prev,
        newOnHand: nextQty,
        reason: params.reason,
        actor: params.actor || "admin",
        note: params.note || `Admin stock adjustment (${prev} -> ${nextQty}).`,
        createdAt: params.nowIso
      });
    }
    return existing;
  }
  async ensureInventoryItems(items) {
    await this.mutate((db) => {
      this.ensureInventoryCollections(db);
      const bySku = new Map(db.inventoryItems.map((i) => [i.sku.toUpperCase(), i]));
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      for (const item of items) {
        const sku = item.sku.trim().toUpperCase();
        if (!bySku.has(sku)) {
          const rec = {
            sku,
            onHandQty: Math.max(0, Math.floor(item.onHandQty || 0)),
            reservedQty: 0,
            lowStockThreshold: Math.max(0, Math.floor(item.lowStockThreshold ?? 5)),
            updatedAt: nowIso
          };
          db.inventoryItems.push(rec);
          bySku.set(sku, rec);
        }
      }
    });
  }
  async listInventoryItems() {
    const db = this.getSnapshot();
    this.ensureInventoryCollections(db);
    return [...db.inventoryItems || []].sort((a, b) => a.sku.localeCompare(b.sku));
  }
  async getInventoryItem(sku) {
    const db = this.getSnapshot();
    this.ensureInventoryCollections(db);
    return (db.inventoryItems || []).find((i) => i.sku.toUpperCase() === sku.trim().toUpperCase()) ?? null;
  }
  async listStockReservationsForOrder(orderNumber) {
    const db = this.getSnapshot();
    this.ensureInventoryCollections(db);
    return (db.stockReservations || []).filter((r) => r.orderNumber === orderNumber).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }
  async listInventoryAdjustments(query = {}) {
    const { page, pageSize, offset } = normalizePageQuery(query);
    const db = this.getSnapshot();
    this.ensureInventoryCollections(db);
    let items = [...db.inventoryAdjustments || []];
    if (query.sku?.trim()) {
      const target = query.sku.trim().toUpperCase();
      items = items.filter((a) => a.sku.toUpperCase() === target);
    }
    if (query.reason?.trim()) {
      items = items.filter((a) => a.reason === query.reason);
    }
    if (query.orderNumber?.trim()) {
      items = items.filter((a) => a.orderNumber === query.orderNumber);
    }
    items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return buildPaginatedResult(items.slice(offset, offset + pageSize), items.length, page, pageSize);
  }
  async releaseExpiredStockReservations(nowIso) {
    return this.mutate((db) => this.releaseExpiredInDb(db, nowIso || (/* @__PURE__ */ new Date()).toISOString()));
  }
  async setProductStockFromAdmin(params) {
    return this.mutate(
      (db) => this.upsertInventoryInDb(db, {
        ...params,
        reason: "admin_adjustment",
        nowIso: (/* @__PURE__ */ new Date()).toISOString()
      })
    );
  }
  async saveMediaAsset(record) {
    return this.mutate((db) => {
      if (!Array.isArray(db.mediaAssets)) db.mediaAssets = [];
      const idx = db.mediaAssets.findIndex((m) => m.id === record.id);
      if (idx >= 0) db.mediaAssets[idx] = { ...record };
      else db.mediaAssets.unshift({ ...record });
      return {
        id: record.id,
        url: record.url,
        thumbUrl: record.thumbUrl,
        originalName: record.originalName,
        mimeType: record.mimeType,
        width: record.width,
        height: record.height,
        sizeBytes: record.sizeBytes,
        altText: record.altText,
        createdAt: record.createdAt
      };
    });
  }
  async listMediaAssets() {
    const db = this.getSnapshot();
    const list = Array.isArray(db.mediaAssets) ? db.mediaAssets : [];
    return [...list].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).map((m) => ({
      id: m.id,
      url: m.url,
      thumbUrl: m.thumbUrl,
      originalName: m.originalName,
      mimeType: m.mimeType,
      width: m.width,
      height: m.height,
      sizeBytes: m.sizeBytes,
      altText: m.altText,
      createdAt: m.createdAt
    }));
  }
  async getMediaAssetById(id) {
    const db = this.getSnapshot();
    const list = Array.isArray(db.mediaAssets) ? db.mediaAssets : [];
    return list.find((m) => m.id === id) ?? null;
  }
  async updateMediaAssetMeta(id, patch) {
    return this.mutate((db) => {
      if (!Array.isArray(db.mediaAssets)) return null;
      const target = db.mediaAssets.find((m) => m.id === id);
      if (!target) return null;
      if (typeof patch.altText === "string") {
        target.altText = patch.altText.slice(0, 220);
      }
      return {
        id: target.id,
        url: target.url,
        thumbUrl: target.thumbUrl,
        originalName: target.originalName,
        mimeType: target.mimeType,
        width: target.width,
        height: target.height,
        sizeBytes: target.sizeBytes,
        altText: target.altText,
        createdAt: target.createdAt
      };
    });
  }
  async deleteMediaAsset(id) {
    return this.mutate((db) => {
      if (!Array.isArray(db.mediaAssets)) return false;
      const prevLen = db.mediaAssets.length;
      db.mediaAssets = db.mediaAssets.filter((m) => m.id !== id);
      return db.mediaAssets.length < prevLen;
    });
  }
  async checkHealth() {
    return Boolean(this.cache);
  }
};

// server/adapters/postgresAdapter.ts
import crypto5 from "node:crypto";
import { Pool as Pool2 } from "pg";

// server/db/migrator.ts
import crypto3 from "node:crypto";
import fs2 from "node:fs";
import path2 from "node:path";
import { pathToFileURL } from "node:url";
import { Pool } from "pg";
var MIGRATION_LOCK_KEY = 927410823;
var EMBEDDED_MIGRATIONS = [
  {
    version: "001",
    name: "001_init.sql",
    sql: `
CREATE TABLE IF NOT EXISTS sb_store_documents (
  doc_key TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  version BIGINT NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sb_orders (
  order_number TEXT PRIMARY KEY,
  customer_id TEXT,
  customer_email TEXT NOT NULL,
  status TEXT NOT NULL,
  payment_status TEXT NOT NULL DEFAULT 'pending_payment',
  payment_provider TEXT NOT NULL DEFAULT 'manual_demo',
  payment_session_id TEXT,
  grand_total_display NUMERIC(14, 2) NOT NULL,
  currency_code TEXT NOT NULL,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sb_orders_customer_email ON sb_orders (LOWER(customer_email));
CREATE INDEX IF NOT EXISTS idx_sb_orders_payment_session ON sb_orders (payment_session_id);

CREATE TABLE IF NOT EXISTS sb_customers (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  referral_code TEXT NOT NULL UNIQUE,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sb_password_reset_tokens (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL REFERENCES sb_customers(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sb_reset_email ON sb_password_reset_tokens (LOWER(email));

CREATE TABLE IF NOT EXISTS sb_webhook_events (
  event_id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  event_type TEXT NOT NULL,
  order_number TEXT,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sb_saved_builds (
  id TEXT PRIMARY KEY,
  customer_id TEXT,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sb_saved_builds_customer ON sb_saved_builds (customer_id);

CREATE TABLE IF NOT EXISTS sb_referral_ledger (
  id TEXT PRIMARY KEY,
  referrer_customer_id TEXT NOT NULL,
  order_number TEXT NOT NULL,
  order_total_usd NUMERIC(14, 2) NOT NULL,
  commission_usd NUMERIC(14, 2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_hold',
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sb_referral_ledger_order ON sb_referral_ledger (order_number);

CREATE TABLE IF NOT EXISTS sb_sessions (
  token_hash TEXT PRIMARY KEY,
  sub TEXT NOT NULL,
  role TEXT NOT NULL,
  email TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sb_sessions_expires ON sb_sessions (expires_at);

CREATE SEQUENCE IF NOT EXISTS sb_order_seq START WITH 2000 INCREMENT BY 1;
`
  },
  {
    version: "002",
    name: "002_phase2_scalability.sql",
    sql: `
ALTER TABLE sb_orders ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 1;
ALTER TABLE sb_customers ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 1;
ALTER TABLE sb_saved_builds ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 1;
ALTER TABLE sb_referral_ledger ADD COLUMN IF NOT EXISTS version BIGINT NOT NULL DEFAULT 1;
ALTER TABLE sb_referral_ledger ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_sb_orders_customer_id ON sb_orders (customer_id);
CREATE INDEX IF NOT EXISTS idx_sb_orders_status_created ON sb_orders (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sb_orders_created_order ON sb_orders (created_at DESC, order_number DESC);
CREATE INDEX IF NOT EXISTS idx_sb_orders_number_lower ON sb_orders (LOWER(order_number));

CREATE INDEX IF NOT EXISTS idx_sb_customers_email_lower ON sb_customers (LOWER(email));
CREATE INDEX IF NOT EXISTS idx_sb_customers_referral_upper ON sb_customers (UPPER(referral_code));
CREATE INDEX IF NOT EXISTS idx_sb_customers_created ON sb_customers (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sb_saved_builds_share_token ON sb_saved_builds ((payload->>'shareToken'));
CREATE INDEX IF NOT EXISTS idx_sb_saved_builds_public ON sb_saved_builds (updated_at DESC)
  WHERE COALESCE((payload->>'isPublic')::boolean, false) = true;
CREATE INDEX IF NOT EXISTS idx_sb_saved_builds_slug ON sb_saved_builds ((payload->>'buildSlug'));

CREATE INDEX IF NOT EXISTS idx_sb_referral_ledger_referrer ON sb_referral_ledger (referrer_customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sb_referral_ledger_status_created ON sb_referral_ledger (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sb_reset_customer_active ON sb_password_reset_tokens (customer_id, LOWER(email))
  WHERE consumed_at IS NULL;
`
  },
  {
    version: "003",
    name: "003_phase3_security.sql",
    sql: `
ALTER TABLE sb_orders
  ADD COLUMN IF NOT EXISTS tracking_token_hash TEXT;

CREATE INDEX IF NOT EXISTS idx_sb_orders_tracking_token_hash
  ON sb_orders (tracking_token_hash)
  WHERE tracking_token_hash IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_sb_sessions_sub_role
  ON sb_sessions (sub, role);

CREATE TABLE IF NOT EXISTS sb_admin_audit_logs (
  id TEXT PRIMARY KEY,
  actor_sub TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  actor_email TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  before_json JSONB,
  after_json JSONB,
  metadata JSONB,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sb_audit_created
  ON sb_admin_audit_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sb_audit_action
  ON sb_admin_audit_logs (action, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sb_audit_target
  ON sb_admin_audit_logs (target_type, target_id, created_at DESC);
`
  },
  {
    version: "004",
    name: "004_phase4_stripe_payments.sql",
    sql: `
ALTER TABLE sb_webhook_events
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'processed',
  ADD COLUMN IF NOT EXISTS attempts INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS last_error TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_sb_webhook_events_status
  ON sb_webhook_events (status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_sb_orders_payment_session
  ON sb_orders (payment_session_id)
  WHERE payment_session_id IS NOT NULL;
`
  },
  {
    version: "005",
    name: "005_phase5_inventory_shipping_orders.sql",
    sql: `
CREATE TABLE IF NOT EXISTS sb_inventory_items (
  sku TEXT PRIMARY KEY,
  on_hand_qty INTEGER NOT NULL CHECK (on_hand_qty >= 0),
  reserved_qty INTEGER NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sb_stock_reservations (
  id TEXT PRIMARY KEY,
  order_number TEXT NOT NULL,
  sku TEXT NOT NULL,
  qty INTEGER NOT NULL CHECK (qty > 0),
  status TEXT NOT NULL DEFAULT 'active',
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sb_stock_reservations_order_status
  ON sb_stock_reservations (order_number, status);

CREATE INDEX IF NOT EXISTS idx_sb_stock_reservations_status_expires
  ON sb_stock_reservations (status, expires_at)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_sb_stock_reservations_sku_status
  ON sb_stock_reservations (sku, status);

CREATE TABLE IF NOT EXISTS sb_inventory_adjustments (
  id TEXT PRIMARY KEY,
  sku TEXT NOT NULL,
  delta_qty INTEGER NOT NULL,
  reserved_delta INTEGER NOT NULL DEFAULT 0,
  previous_on_hand INTEGER NOT NULL,
  new_on_hand INTEGER NOT NULL,
  reason TEXT NOT NULL,
  order_number TEXT,
  actor TEXT,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sb_inventory_adjustments_sku_created
  ON sb_inventory_adjustments (sku, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sb_inventory_adjustments_created
  ON sb_inventory_adjustments (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_sb_orders_fulfillment_status_created
  ON sb_orders ((COALESCE(payload->>'fulfillmentStatus', status)), created_at DESC);
`
  },
  {
    version: "006",
    name: "006_phase6_whitelabel_media.sql",
    sql: `
CREATE TABLE IF NOT EXISTS sb_media_assets (
  id TEXT PRIMARY KEY,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'image/webp',
  width INTEGER NOT NULL DEFAULT 0,
  height INTEGER NOT NULL DEFAULT 0,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  alt_text TEXT NOT NULL DEFAULT '',
  data_base64 TEXT NOT NULL,
  thumb_base64 TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sb_media_assets_created
  ON sb_media_assets (created_at DESC);
`
  }
];
function computeChecksum(sql) {
  return crypto3.createHash("sha256").update(sql.trim(), "utf8").digest("hex");
}
function loadMigrationsFromDisk(migrationsDir) {
  const dir = migrationsDir || path2.resolve(process.cwd(), "server/db/migrations");
  if (!fs2.existsSync(dir)) {
    return EMBEDDED_MIGRATIONS.map((m) => ({
      ...m,
      checksum: computeChecksum(m.sql)
    }));
  }
  const files = fs2.readdirSync(dir).filter((f) => /^\d+_[a-zA-Z0-9_-]+\.sql$/.test(f)).sort((a, b) => a.localeCompare(b));
  if (files.length === 0) {
    return EMBEDDED_MIGRATIONS.map((m) => ({
      ...m,
      checksum: computeChecksum(m.sql)
    }));
  }
  return files.map((file) => {
    const version = file.split("_")[0];
    const sql = fs2.readFileSync(path2.join(dir, file), "utf-8");
    return {
      version,
      name: file,
      sql,
      checksum: computeChecksum(sql)
    };
  });
}
async function ensureMigrationsTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      checksum TEXT NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}
async function runMigrations(pool, options = {}) {
  const migrations = options.migrations || loadMigrationsFromDisk(options.migrationsDir);
  const client = await pool.connect();
  const applied = [];
  const skipped = [];
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1)", [MIGRATION_LOCK_KEY]);
    await ensureMigrationsTable(client);
    const existingRes = await client.query("SELECT version, name, checksum FROM schema_migrations ORDER BY version ASC");
    const existingByVersion = new Map(existingRes.rows.map((r) => [r.version, r]));
    for (const migration of migrations) {
      const existing = existingByVersion.get(migration.version);
      if (existing) {
        if (existing.checksum && existing.checksum !== migration.checksum) {
          console.warn(
            `[migrations] Warning: applied migration ${migration.name} checksum differs from local file.`
          );
        }
        skipped.push(migration.name);
        continue;
      }
      await client.query(migration.sql);
      await client.query(
        `INSERT INTO schema_migrations (version, name, checksum, applied_at)
         VALUES ($1, $2, $3, NOW())`,
        [migration.version, migration.name, migration.checksum]
      );
      applied.push(migration.name);
    }
    await client.query("COMMIT");
    return { applied, skipped };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {
    });
    throw err;
  } finally {
    client.release();
  }
}
async function getMigrationStatus(pool, options = {}) {
  const migrations = options.migrations || loadMigrationsFromDisk(options.migrationsDir);
  const client = await pool.connect();
  try {
    await ensureMigrationsTable(client);
    const existingRes = await client.query("SELECT version, name, applied_at FROM schema_migrations ORDER BY version ASC");
    const appliedSet = new Set(existingRes.rows.map((r) => r.version));
    return {
      applied: existingRes.rows.map((r) => ({
        version: r.version,
        name: r.name,
        appliedAt: r.applied_at instanceof Date ? r.applied_at.toISOString() : String(r.applied_at)
      })),
      pending: migrations.filter((m) => !appliedSet.has(m.version)).map((m) => m.name)
    };
  } finally {
    client.release();
  }
}
async function runCli() {
  const connectionString = (process.env.DATABASE_URL || process.env.POSTGRES_URL || "").trim();
  if (!connectionString) {
    console.error("[migrations] DATABASE_URL (or POSTGRES_URL) is required to run migrations.");
    process.exit(1);
  }
  const statusOnly = process.argv.includes("--status");
  const useInsecureSsl = process.env.PGSSL_REJECT_UNAUTHORIZED === "false";
  const pool = new Pool({
    connectionString,
    ...useInsecureSsl ? { ssl: { rejectUnauthorized: false } } : {},
    max: 2,
    connectionTimeoutMillis: 1e4
  });
  try {
    if (statusOnly) {
      const status = await getMigrationStatus(pool);
      console.log(JSON.stringify(status, null, 2));
      return;
    }
    const result = await runMigrations(pool);
    console.log(
      `[migrations] Done. Applied: ${result.applied.length ? result.applied.join(", ") : "none"}. Skipped: ${result.skipped.length}.`
    );
  } finally {
    await pool.end();
  }
}
var invokedDirectly = typeof process !== "undefined" && process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  runCli().catch((err) => {
    console.error("[migrations] Failed:", err);
    process.exit(1);
  });
}

// server/adapters/postgres/entitySql.ts
var SNAPSHOT_DOC_KEY = "primary_store";
var TABLE_BACKED_KEYS = [
  "orders",
  "customers",
  "savedBuilds",
  "referralLedger",
  "passwordResetTokens",
  "processedWebhookEvents",
  "orderTrackingTokenHashes",
  "adminAuditLogs",
  "inventoryItems",
  "stockReservations",
  "inventoryAdjustments",
  "emailVerificationTokens",
  "mediaAssets"
];
function stripTableBacked(db) {
  const config = { ...db };
  for (const key of TABLE_BACKED_KEYS) {
    delete config[key];
  }
  return config;
}
function attachEmptyCollections(config) {
  return {
    ...config,
    orders: [],
    customers: [],
    savedBuilds: [],
    referralLedger: [],
    passwordResetTokens: [],
    processedWebhookEvents: [],
    orderTrackingTokenHashes: {},
    adminAuditLogs: [],
    inventoryItems: [],
    stockReservations: [],
    inventoryAdjustments: [],
    emailVerificationTokens: []
  };
}
function sanitizePrefix(raw) {
  const cleaned = String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  return cleaned.length >= 2 ? cleaned : "SB";
}
function formatOrderNumber(seq, prefix) {
  const year = (/* @__PURE__ */ new Date()).getFullYear();
  return `${sanitizePrefix(prefix)}-${year}-${Number(seq)}`;
}
async function queryNextOrderNumber(client, prefix) {
  const res = await client.query(`SELECT nextval('sb_order_seq') AS seq`);
  return formatOrderNumber(res.rows[0].seq, prefix);
}
async function advanceOrderSequenceMonotonically(client) {
  const seqRes = await client.query(
    `SELECT last_value, is_called FROM sb_order_seq`
  );
  const lastValue = Number(seqRes.rows[0]?.last_value ?? 2e3);
  const isCalled = Boolean(seqRes.rows[0]?.is_called);
  const maxRes = await client.query(
    `SELECT COALESCE(MAX((regexp_match(order_number, '^[A-Z0-9]{2,6}-\\d{4}-(\\d+)$'))[1]::bigint), 0) AS max_num
     FROM sb_orders`
  );
  const maxExisting = Number(maxRes.rows[0]?.max_num ?? 0);
  if (maxExisting > lastValue || maxExisting === lastValue && !isCalled && maxExisting > 0) {
    await client.query(`SELECT setval('sb_order_seq', $1::bigint, true)`, [maxExisting]);
    return { previousSeq: lastValue, maxExisting, advanced: true, currentSeq: maxExisting };
  }
  return { previousSeq: lastValue, maxExisting, advanced: false, currentSeq: lastValue };
}
async function insertOrderRow(client, order) {
  await client.query(
    `INSERT INTO sb_orders (
       order_number, customer_id, customer_email, status, payment_status,
       payment_provider, payment_session_id, grand_total_display, currency_code,
       payload, version, created_at, updated_at
     ) VALUES (
       $1, $2, $3, $4, COALESCE($5, 'pending_payment'), COALESCE($6, 'manual_demo'),
       $7, $8, $9, $10::jsonb, 1,
       COALESCE($11::timestamptz, NOW()), NOW()
     )
     ON CONFLICT (order_number) DO UPDATE SET
       customer_id = EXCLUDED.customer_id,
       customer_email = EXCLUDED.customer_email,
       status = EXCLUDED.status,
       payment_status = EXCLUDED.payment_status,
       payment_provider = EXCLUDED.payment_provider,
       payment_session_id = EXCLUDED.payment_session_id,
       grand_total_display = EXCLUDED.grand_total_display,
       currency_code = EXCLUDED.currency_code,
       payload = EXCLUDED.payload,
       version = sb_orders.version + 1,
       updated_at = NOW()`,
    [
      order.orderNumber,
      order.customerId ?? null,
      order.customerEmail,
      order.status,
      order.paymentStatus ?? null,
      order.paymentProvider ?? null,
      order.paymentSessionId ?? null,
      order.grandTotalDisplay,
      order.currencyCode,
      JSON.stringify(order),
      order.createdAt ?? null
    ]
  );
}
async function updateOrderRow(client, order, expectedVersion) {
  const params = [
    order.orderNumber,
    order.customerId ?? null,
    order.customerEmail,
    order.status,
    order.paymentStatus ?? null,
    order.paymentProvider ?? null,
    order.paymentSessionId ?? null,
    order.grandTotalDisplay,
    order.currencyCode,
    JSON.stringify(order)
  ];
  let whereClause = `WHERE LOWER(order_number) = LOWER($1)`;
  if (typeof expectedVersion === "number") {
    params.push(expectedVersion);
    whereClause += ` AND version = $${params.length}`;
  }
  const res = await client.query(
    `UPDATE sb_orders SET
       customer_id = $2,
       customer_email = $3,
       status = $4,
       payment_status = COALESCE($5, payment_status),
       payment_provider = COALESCE($6, payment_provider),
       payment_session_id = $7,
       grand_total_display = $8,
       currency_code = $9,
       payload = $10::jsonb,
       version = version + 1,
       updated_at = NOW()
     ${whereClause}`,
    params
  );
  if (typeof expectedVersion === "number" && (res.rowCount ?? 0) === 0) {
    throw new ConcurrencyConflictError("order", order.orderNumber);
  }
}
async function insertCustomerRow(client, record) {
  await client.query(
    `INSERT INTO sb_customers (id, email, referral_code, payload, version, created_at, updated_at)
     VALUES ($1, $2, $3, $4::jsonb, 1, COALESCE($5::timestamptz, NOW()), NOW())
     ON CONFLICT (id) DO UPDATE SET
       email = EXCLUDED.email,
       referral_code = EXCLUDED.referral_code,
       payload = EXCLUDED.payload,
       version = sb_customers.version + 1,
       updated_at = NOW()`,
    [record.id, record.email, record.referralCode, JSON.stringify(record), record.createdAt ?? null]
  );
}
async function updateCustomerRow(client, record, expectedVersion) {
  const params = [record.id, record.email, record.referralCode, JSON.stringify(record)];
  let whereClause = `WHERE id = $1`;
  if (typeof expectedVersion === "number") {
    params.push(expectedVersion);
    whereClause += ` AND version = $${params.length}`;
  }
  const res = await client.query(
    `UPDATE sb_customers SET
       email = $2,
       referral_code = $3,
       payload = $4::jsonb,
       version = version + 1,
       updated_at = NOW()
     ${whereClause}`,
    params
  );
  if (typeof expectedVersion === "number" && (res.rowCount ?? 0) === 0) {
    throw new ConcurrencyConflictError("customer", record.id);
  }
}
async function insertResetTokenRow(client, record) {
  await client.query(
    `INSERT INTO sb_password_reset_tokens
       (id, customer_id, email, token_hash, expires_at, consumed_at, created_at)
     VALUES ($1, $2, $3, $4, $5::timestamptz, $6::timestamptz, $7::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [
      record.id,
      record.customerId,
      record.email,
      record.tokenHash,
      record.expiresAt,
      record.consumedAt ?? null,
      record.createdAt
    ]
  );
}
async function insertWebhookEventRow(client, event) {
  const status = event.status || "processed";
  const res = await client.query(
    `INSERT INTO sb_webhook_events (event_id, provider, event_type, order_number, status, attempts, last_error, processed_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz, NOW())
     ON CONFLICT (event_id) DO NOTHING`,
    [
      event.eventId,
      event.provider,
      event.eventType,
      event.orderNumber ?? null,
      status,
      event.attempts ?? 1,
      event.errorMessage ?? null,
      event.processedAt
    ]
  );
  return (res.rowCount ?? 0) > 0;
}
var STALE_RECEIVED_LEASE_SECONDS = 120;
async function claimWebhookEventRow(client, event) {
  const insertRes = await client.query(
    `INSERT INTO sb_webhook_events (event_id, provider, event_type, order_number, status, attempts, last_error, processed_at, updated_at)
     VALUES ($1, $2, $3, $4, 'received', 1, NULL, $5::timestamptz, NOW())
     ON CONFLICT (event_id) DO NOTHING
     RETURNING status, attempts`,
    [event.eventId, event.provider, event.eventType, event.orderNumber ?? null, event.processedAt]
  );
  if ((insertRes.rowCount ?? 0) > 0) {
    return { claimed: true, status: "received", attempts: insertRes.rows[0]?.attempts ?? 1 };
  }
  const reclaimRes = await client.query(
    `UPDATE sb_webhook_events
        SET status = 'received',
            attempts = attempts + 1,
            order_number = COALESCE($2, order_number),
            updated_at = NOW()
      WHERE event_id = $1
        AND (
          status = 'failed'
          OR (status = 'received' AND updated_at < NOW() - ($3::int * INTERVAL '1 second'))
        )
      RETURNING status, attempts`,
    [event.eventId, event.orderNumber ?? null, STALE_RECEIVED_LEASE_SECONDS]
  );
  if ((reclaimRes.rowCount ?? 0) > 0) {
    return { claimed: true, status: "received", attempts: reclaimRes.rows[0]?.attempts ?? 1 };
  }
  const existing = await client.query(
    `SELECT status, attempts FROM sb_webhook_events WHERE event_id = $1 LIMIT 1`,
    [event.eventId]
  );
  return {
    claimed: false,
    status: existing.rows[0]?.status ?? "processed",
    attempts: existing.rows[0]?.attempts ?? 1
  };
}
async function completeWebhookEventRow(client, eventId, status, details) {
  await client.query(
    `UPDATE sb_webhook_events
        SET status = $2,
            order_number = COALESCE($3, order_number),
            last_error = $4,
            processed_at = NOW(),
            updated_at = NOW()
      WHERE event_id = $1`,
    [eventId, status, details?.orderNumber ?? null, details?.errorMessage ?? null]
  );
}
async function insertSavedBuildRow(client, record) {
  await client.query(
    `INSERT INTO sb_saved_builds (id, customer_id, payload, version, updated_at)
     VALUES ($1, $2, $3::jsonb, 1, COALESCE($4::timestamptz, NOW()))
     ON CONFLICT (id) DO UPDATE SET
       customer_id = EXCLUDED.customer_id,
       payload = EXCLUDED.payload,
       version = sb_saved_builds.version + 1,
       updated_at = EXCLUDED.updated_at`,
    [record.id, record.customerId ?? null, JSON.stringify(record), record.updatedAt ?? null]
  );
}
async function updateSavedBuildRow(client, record, expectedVersion) {
  const params = [
    record.id,
    record.customerId ?? null,
    JSON.stringify(record),
    record.updatedAt ?? null
  ];
  let whereClause = `WHERE id = $1`;
  if (typeof expectedVersion === "number") {
    params.push(expectedVersion);
    whereClause += ` AND version = $${params.length}`;
  }
  const res = await client.query(
    `UPDATE sb_saved_builds SET
       customer_id = $2,
       payload = $3::jsonb,
       version = version + 1,
       updated_at = COALESCE($4::timestamptz, NOW())
     ${whereClause}`,
    params
  );
  if (typeof expectedVersion === "number" && (res.rowCount ?? 0) === 0) {
    throw new ConcurrencyConflictError("savedBuild", record.id);
  }
}
async function insertReferralLedgerRow(client, record) {
  await client.query(
    `INSERT INTO sb_referral_ledger
       (id, referrer_customer_id, order_number, order_total_usd, commission_usd, status, payload, version, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, 1, COALESCE($8::timestamptz, NOW()), NOW())
     ON CONFLICT (id) DO UPDATE SET
       referrer_customer_id = EXCLUDED.referrer_customer_id,
       order_number = EXCLUDED.order_number,
       order_total_usd = EXCLUDED.order_total_usd,
       commission_usd = EXCLUDED.commission_usd,
       status = EXCLUDED.status,
       payload = EXCLUDED.payload,
       version = sb_referral_ledger.version + 1,
       updated_at = NOW()`,
    [
      record.id,
      record.referrerCustomerId,
      record.orderNumber,
      record.orderTotalUsd,
      record.commissionUsd,
      record.status,
      JSON.stringify(record),
      record.createdAt ?? null
    ]
  );
}
async function updateReferralLedgerRow(client, record, expectedVersion) {
  const params = [
    record.id,
    record.referrerCustomerId,
    record.orderNumber,
    record.orderTotalUsd,
    record.commissionUsd,
    record.status,
    JSON.stringify(record)
  ];
  let whereClause = `WHERE id = $1`;
  if (typeof expectedVersion === "number") {
    params.push(expectedVersion);
    whereClause += ` AND version = $${params.length}`;
  }
  const res = await client.query(
    `UPDATE sb_referral_ledger SET
       referrer_customer_id = $2,
       order_number = $3,
       order_total_usd = $4,
       commission_usd = $5,
       status = $6,
       payload = $7::jsonb,
       version = version + 1,
       updated_at = NOW()
     ${whereClause}`,
    params
  );
  if (typeof expectedVersion === "number" && (res.rowCount ?? 0) === 0) {
    throw new ConcurrencyConflictError("referralLedgerEntry", record.id);
  }
}
async function voidPendingReferralsForOrderRows(client, orderNumber) {
  const res = await client.query(
    `UPDATE sb_referral_ledger
     SET status = 'voided',
         payload = jsonb_set(payload, '{status}', '"voided"'::jsonb, true),
         version = version + 1,
         updated_at = NOW()
     WHERE LOWER(order_number) = LOWER($1) AND status = 'pending_hold'`,
    [orderNumber]
  );
  return res.rowCount ?? 0;
}
async function queryOrderByNumber(client, orderNumber) {
  const res = await client.query(
    `SELECT payload FROM sb_orders WHERE LOWER(order_number) = LOWER($1) LIMIT 1`,
    [orderNumber.trim()]
  );
  return res.rows[0]?.payload ?? null;
}
async function queryOrderByPaymentSession(client, sessionId) {
  const res = await client.query(
    `SELECT payload FROM sb_orders WHERE payment_session_id = $1 LIMIT 1`,
    [sessionId.trim()]
  );
  return res.rows[0]?.payload ?? null;
}
async function queryCustomerById(client, id) {
  const res = await client.query(
    `SELECT payload FROM sb_customers WHERE id = $1 LIMIT 1`,
    [id]
  );
  return res.rows[0]?.payload ?? null;
}
async function queryCustomerByEmail(client, email) {
  const res = await client.query(
    `SELECT payload FROM sb_customers WHERE LOWER(email) = LOWER($1) LIMIT 1`,
    [email.trim()]
  );
  return res.rows[0]?.payload ?? null;
}
async function queryCustomerByReferralCode(client, code) {
  const res = await client.query(
    `SELECT payload FROM sb_customers WHERE UPPER(referral_code) = UPPER($1) LIMIT 1`,
    [code.trim()]
  );
  return res.rows[0]?.payload ?? null;
}
async function consumeResetTokenRow(client, id, consumedAt) {
  const res = await client.query(
    `UPDATE sb_password_reset_tokens
     SET consumed_at = $1::timestamptz
     WHERE id = $2 AND consumed_at IS NULL`,
    [consumedAt, id]
  );
  return (res.rowCount ?? 0) > 0;
}
async function setOrderTrackingTokenHashRow(client, orderNumber, tokenHash) {
  await client.query(
    `UPDATE sb_orders SET tracking_token_hash = $2, updated_at = NOW()
     WHERE LOWER(order_number) = LOWER($1)`,
    [orderNumber.trim(), tokenHash]
  );
}
async function queryOrderTrackingTokenHash(client, orderNumber) {
  const res = await client.query(
    `SELECT tracking_token_hash FROM sb_orders WHERE LOWER(order_number) = LOWER($1) LIMIT 1`,
    [orderNumber.trim()]
  );
  return res.rows[0]?.tracking_token_hash ?? null;
}
async function anonymizeOrdersForCustomerRows(client, customerId, customerEmail, anonymizedEmail) {
  const res = await client.query(
    `UPDATE sb_orders
     SET customer_email = $3,
         tracking_token_hash = NULL,
         payload = jsonb_set(
           jsonb_set(
             jsonb_set(payload, '{customerEmail}', to_jsonb($3::text), true),
             '{customerName}', '"Deleted Customer"'::jsonb, true
           ),
           '{shippingAddress}', '"Redacted (Account Deleted)"'::jsonb, true
         ),
         version = version + 1,
         updated_at = NOW()
     WHERE customer_id = $1 OR LOWER(customer_email) = LOWER($2)`,
    [customerId, customerEmail.trim(), anonymizedEmail]
  );
  return res.rowCount ?? 0;
}
async function deleteSavedBuildsForCustomerRows(client, customerId) {
  const res = await client.query(`DELETE FROM sb_saved_builds WHERE customer_id = $1`, [customerId]);
  return res.rowCount ?? 0;
}
async function revokeSessionsForSubjectRows(client, sub, role) {
  const res = role ? await client.query(`DELETE FROM sb_sessions WHERE sub = $1 AND role = $2`, [sub, role]) : await client.query(`DELETE FROM sb_sessions WHERE sub = $1`, [sub]);
  return res.rowCount ?? 0;
}

// server/adapters/postgres/inventorySql.ts
import crypto4 from "node:crypto";
function aggregateStockLines(items) {
  const map = /* @__PURE__ */ new Map();
  for (const item of items) {
    const sku = item.sku.trim().toUpperCase();
    const qty = Math.max(0, Math.floor(item.qty || 0));
    if (!sku || qty <= 0) continue;
    const prev = map.get(sku);
    if (prev) {
      prev.qty += qty;
      if (!prev.name && item.name) prev.name = item.name;
    } else {
      map.set(sku, { sku, qty, name: item.name });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.sku.localeCompare(b.sku));
}
function mapInventoryItemRow(row) {
  return {
    sku: row.sku,
    onHandQty: Number(row.on_hand_qty),
    reservedQty: Number(row.reserved_qty),
    lowStockThreshold: Number(row.low_stock_threshold),
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at)
  };
}
async function insertInventoryAdjustmentRow(client, entry) {
  await client.query(
    `INSERT INTO sb_inventory_adjustments
       (id, sku, delta_qty, reserved_delta, previous_on_hand, new_on_hand, reason, order_number, actor, note, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::timestamptz)`,
    [
      entry.id,
      entry.sku,
      entry.deltaQty,
      entry.reservedDelta,
      entry.previousOnHand,
      entry.newOnHand,
      entry.reason,
      entry.orderNumber ?? null,
      entry.actor ?? null,
      entry.note ?? null,
      entry.createdAt
    ]
  );
}
async function releaseExpiredStockReservationsRows(client, nowIso, targetSkus) {
  const hasFilter = Array.isArray(targetSkus) && targetSkus.length > 0;
  const expiredRes = hasFilter ? await client.query(
    `UPDATE sb_stock_reservations
         SET status = 'expired', updated_at = $1::timestamptz
         WHERE status = 'active'
           AND expires_at <= $1::timestamptz
           AND sku = ANY($2::text[])
         RETURNING id, order_number, sku, qty`,
    [nowIso, targetSkus]
  ) : await client.query(
    `UPDATE sb_stock_reservations
         SET status = 'expired', updated_at = $1::timestamptz
         WHERE status = 'active' AND expires_at <= $1::timestamptz
         RETURNING id, order_number, sku, qty`,
    [nowIso]
  );
  for (const row of expiredRes.rows) {
    const invRes = await client.query(
      `UPDATE sb_inventory_items
       SET reserved_qty = GREATEST(0, reserved_qty - $2), updated_at = $3::timestamptz
       WHERE sku = $1
       RETURNING on_hand_qty`,
      [row.sku, row.qty, nowIso]
    );
    const onHand = Number(invRes.rows[0]?.on_hand_qty ?? 0);
    await insertInventoryAdjustmentRow(client, {
      id: `adj-${crypto4.randomBytes(6).toString("hex")}`,
      sku: row.sku,
      deltaQty: 0,
      reservedDelta: -row.qty,
      previousOnHand: onHand,
      newOnHand: onHand,
      reason: "reservation_expired",
      orderNumber: row.order_number,
      actor: "system",
      note: "Expired reservation released automatically.",
      createdAt: nowIso
    });
  }
  return expiredRes.rows.length;
}
async function reserveStockForOrderRows(client, params) {
  const aggregated = aggregateStockLines(params.items);
  if (aggregated.length === 0) {
    return { reservationIds: [], expiresAt: params.expiresAt };
  }
  const skus = aggregated.map((a) => a.sku);
  await releaseExpiredStockReservationsRows(client, params.nowIso, skus);
  const lockedRes = await client.query(
    `SELECT sku, on_hand_qty, reserved_qty, low_stock_threshold
     FROM sb_inventory_items
     WHERE sku = ANY($1::text[])
     ORDER BY sku ASC
     FOR UPDATE`,
    [skus]
  );
  const bySku = new Map(lockedRes.rows.map((r) => [r.sku, r]));
  const shortItems = [];
  for (const reqLine of aggregated) {
    const inv = bySku.get(reqLine.sku);
    const available = inv ? Number(inv.on_hand_qty) - Number(inv.reserved_qty) : 0;
    if (!inv || available < reqLine.qty) {
      shortItems.push({
        sku: reqLine.sku,
        name: reqLine.name,
        requestedQty: reqLine.qty,
        availableQty: Math.max(0, available)
      });
    }
  }
  if (shortItems.length > 0) {
    throw new InsufficientStockError(shortItems);
  }
  const reservationIds = [];
  for (const reqLine of aggregated) {
    const inv = bySku.get(reqLine.sku);
    const resId = `res-${crypto4.randomBytes(6).toString("hex")}`;
    reservationIds.push(resId);
    await client.query(
      `UPDATE sb_inventory_items
       SET reserved_qty = reserved_qty + $2, updated_at = $3::timestamptz
       WHERE sku = $1`,
      [reqLine.sku, reqLine.qty, params.nowIso]
    );
    await client.query(
      `INSERT INTO sb_stock_reservations (id, order_number, sku, qty, status, expires_at, created_at, updated_at)
       VALUES ($1, $2, $3, $4, 'active', $5::timestamptz, $6::timestamptz, $6::timestamptz)`,
      [resId, params.orderNumber, reqLine.sku, reqLine.qty, params.expiresAt, params.nowIso]
    );
    await insertInventoryAdjustmentRow(client, {
      id: `adj-${crypto4.randomBytes(6).toString("hex")}`,
      sku: reqLine.sku,
      deltaQty: 0,
      reservedDelta: reqLine.qty,
      previousOnHand: Number(inv.on_hand_qty),
      newOnHand: Number(inv.on_hand_qty),
      reason: "checkout_reserved",
      orderNumber: params.orderNumber,
      actor: params.actor || "customer",
      note: `Reserved ${reqLine.qty} unit(s) until ${params.expiresAt}.`,
      createdAt: params.nowIso
    });
  }
  return { reservationIds, expiresAt: params.expiresAt };
}
async function consumeStockForOrderRows(client, params) {
  const activeRes = await client.query(
    `UPDATE sb_stock_reservations
     SET status = 'consumed', updated_at = $2::timestamptz
     WHERE order_number = $1 AND status = 'active'
     RETURNING id, sku, qty`,
    [params.orderNumber, params.nowIso]
  );
  const reservedBySku = /* @__PURE__ */ new Map();
  for (const row of activeRes.rows) {
    reservedBySku.set(row.sku, (reservedBySku.get(row.sku) ?? 0) + Number(row.qty));
  }
  const aggregated = aggregateStockLines(params.items);
  if (aggregated.length === 0 && reservedBySku.size === 0) {
    return { deducted: false, oversellSkus: [], lowStockSkus: [] };
  }
  const skus = Array.from(/* @__PURE__ */ new Set([...aggregated.map((a) => a.sku), ...reservedBySku.keys()])).sort();
  const lockedRes = await client.query(
    `SELECT sku, on_hand_qty, reserved_qty, low_stock_threshold
     FROM sb_inventory_items
     WHERE sku = ANY($1::text[])
     ORDER BY sku ASC
     FOR UPDATE`,
    [skus]
  );
  const bySku = new Map(lockedRes.rows.map((r) => [r.sku, r]));
  const reqBySku = new Map(aggregated.map((a) => [a.sku, a.qty]));
  const oversellSkus = [];
  const lowStockSkus = [];
  for (const sku of skus) {
    const inv = bySku.get(sku);
    if (!inv) continue;
    const prevOnHand = Number(inv.on_hand_qty);
    const prevReserved = Number(inv.reserved_qty);
    const qtyToDeduct = reqBySku.get(sku) ?? reservedBySku.get(sku) ?? 0;
    const reservedRelease = reservedBySku.get(sku) ?? 0;
    if (prevOnHand < qtyToDeduct) {
      oversellSkus.push(sku);
    }
    const newOnHand = Math.max(0, prevOnHand - qtyToDeduct);
    const newReserved = Math.max(0, prevReserved - reservedRelease);
    await client.query(
      `UPDATE sb_inventory_items
       SET on_hand_qty = $2, reserved_qty = $3, updated_at = $4::timestamptz
       WHERE sku = $1`,
      [sku, newOnHand, newReserved, params.nowIso]
    );
    await insertInventoryAdjustmentRow(client, {
      id: `adj-${crypto4.randomBytes(6).toString("hex")}`,
      sku,
      deltaQty: newOnHand - prevOnHand,
      reservedDelta: newReserved - prevReserved,
      previousOnHand: prevOnHand,
      newOnHand,
      reason: "payment_confirmed",
      orderNumber: params.orderNumber,
      actor: params.actor || "stripe_webhook",
      note: prevOnHand < qtyToDeduct ? `Payment settled after reservation expiry; clamped on-hand stock at 0 (requested ${qtyToDeduct}, had ${prevOnHand}).` : `Permanently deducted ${qtyToDeduct} unit(s) upon payment confirmation.`,
      createdAt: params.nowIso
    });
    const availableQty = Math.max(0, newOnHand - newReserved);
    if (availableQty <= Number(inv.low_stock_threshold)) {
      lowStockSkus.push({
        sku,
        onHandQty: newOnHand,
        availableQty,
        lowStockThreshold: Number(inv.low_stock_threshold)
      });
    }
  }
  return { deducted: true, oversellSkus, lowStockSkus };
}
async function releaseStockReservationsForOrderRows(client, params) {
  const nextStatus = params.reason === "reservation_expired" ? "expired" : "released";
  const res = await client.query(
    `UPDATE sb_stock_reservations
     SET status = $2, updated_at = $3::timestamptz
     WHERE order_number = $1 AND status = 'active'
     RETURNING id, sku, qty`,
    [params.orderNumber, nextStatus, params.nowIso]
  );
  for (const row of res.rows) {
    const invRes = await client.query(
      `UPDATE sb_inventory_items
       SET reserved_qty = GREATEST(0, reserved_qty - $2), updated_at = $3::timestamptz
       WHERE sku = $1
       RETURNING on_hand_qty`,
      [row.sku, row.qty, params.nowIso]
    );
    const onHand = Number(invRes.rows[0]?.on_hand_qty ?? 0);
    await insertInventoryAdjustmentRow(client, {
      id: `adj-${crypto4.randomBytes(6).toString("hex")}`,
      sku: row.sku,
      deltaQty: 0,
      reservedDelta: -row.qty,
      previousOnHand: onHand,
      newOnHand: onHand,
      reason: params.reason,
      orderNumber: params.orderNumber,
      actor: params.actor || "system",
      note: params.note || `Released ${row.qty} reserved unit(s).`,
      createdAt: params.nowIso
    });
  }
  return res.rows.length;
}
async function restoreStockForOrderRows(client, params) {
  const aggregated = aggregateStockLines(params.items);
  let restoredCount = 0;
  for (const line of aggregated) {
    const locked = await client.query(
      `SELECT on_hand_qty FROM sb_inventory_items WHERE sku = $1 FOR UPDATE`,
      [line.sku]
    );
    if (!locked.rows[0]) continue;
    const prev = Number(locked.rows[0].on_hand_qty);
    const next = prev + line.qty;
    await client.query(
      `UPDATE sb_inventory_items SET on_hand_qty = $2, updated_at = $3::timestamptz WHERE sku = $1`,
      [line.sku, next, params.nowIso]
    );
    await insertInventoryAdjustmentRow(client, {
      id: `adj-${crypto4.randomBytes(6).toString("hex")}`,
      sku: line.sku,
      deltaQty: line.qty,
      reservedDelta: 0,
      previousOnHand: prev,
      newOnHand: next,
      reason: params.reason,
      orderNumber: params.orderNumber,
      actor: params.actor || "admin",
      note: params.note || `Restored ${line.qty} unit(s) back to inventory.`,
      createdAt: params.nowIso
    });
    restoredCount += line.qty;
  }
  return restoredCount;
}
async function upsertInventoryItemRow(client, params) {
  const sku = params.sku.trim().toUpperCase();
  const nextQty = Math.max(0, Math.floor(params.onHandQty));
  const threshold = typeof params.lowStockThreshold === "number" && params.lowStockThreshold >= 0 ? Math.floor(params.lowStockThreshold) : 5;
  const existing = await client.query(
    `SELECT on_hand_qty, reserved_qty, low_stock_threshold FROM sb_inventory_items WHERE sku = $1 FOR UPDATE`,
    [sku]
  );
  if (!existing.rows[0]) {
    const ins = await client.query(
      `INSERT INTO sb_inventory_items (sku, on_hand_qty, reserved_qty, low_stock_threshold, updated_at)
       VALUES ($1, $2, 0, $3, $4::timestamptz)
       RETURNING sku, on_hand_qty, reserved_qty, low_stock_threshold, updated_at`,
      [sku, nextQty, threshold, params.nowIso]
    );
    await insertInventoryAdjustmentRow(client, {
      id: `adj-${crypto4.randomBytes(6).toString("hex")}`,
      sku,
      deltaQty: nextQty,
      reservedDelta: 0,
      previousOnHand: 0,
      newOnHand: nextQty,
      reason: params.reason,
      actor: params.actor || "admin",
      note: params.note || "Inventory item initialized.",
      createdAt: params.nowIso
    });
    return mapInventoryItemRow(ins.rows[0]);
  }
  const prevQty = Number(existing.rows[0].on_hand_qty);
  const nextThreshold = typeof params.lowStockThreshold === "number" && params.lowStockThreshold >= 0 ? threshold : Number(existing.rows[0].low_stock_threshold);
  const upd = await client.query(
    `UPDATE sb_inventory_items
     SET on_hand_qty = $2, low_stock_threshold = $3, updated_at = $4::timestamptz
     WHERE sku = $1
     RETURNING sku, on_hand_qty, reserved_qty, low_stock_threshold, updated_at`,
    [sku, nextQty, nextThreshold, params.nowIso]
  );
  if (nextQty !== prevQty) {
    await insertInventoryAdjustmentRow(client, {
      id: `adj-${crypto4.randomBytes(6).toString("hex")}`,
      sku,
      deltaQty: nextQty - prevQty,
      reservedDelta: 0,
      previousOnHand: prevQty,
      newOnHand: nextQty,
      reason: params.reason,
      actor: params.actor || "admin",
      note: params.note || `Admin stock adjustment (${prevQty} -> ${nextQty}).`,
      createdAt: params.nowIso
    });
  }
  return mapInventoryItemRow(upd.rows[0]);
}

// server/adapters/postgresAdapter.ts
function createTxHandle(client, orderNumberPrefix) {
  return {
    nextOrderNumber: () => queryNextOrderNumber(client, orderNumberPrefix),
    findOrderByNumber: (orderNumber) => queryOrderByNumber(client, orderNumber),
    findOrderByPaymentSession: (sessionId) => queryOrderByPaymentSession(client, sessionId),
    insertOrder: (order) => insertOrderRow(client, order),
    updateOrder: (order, expectedVersion) => updateOrderRow(client, order, expectedVersion),
    setOrderTrackingTokenHash: (orderNumber, tokenHash) => setOrderTrackingTokenHashRow(client, orderNumber, tokenHash),
    findCustomerById: (id) => queryCustomerById(client, id),
    findCustomerByEmail: (email) => queryCustomerByEmail(client, email),
    findCustomerByReferralCode: (code) => queryCustomerByReferralCode(client, code),
    insertCustomer: (record) => insertCustomerRow(client, record),
    updateCustomer: (record, expectedVersion) => updateCustomerRow(client, record, expectedVersion),
    anonymizeOrdersForCustomer: (customerId, customerEmail, anonymizedEmail) => anonymizeOrdersForCustomerRows(client, customerId, customerEmail, anonymizedEmail),
    deleteSavedBuildsForCustomer: (customerId) => deleteSavedBuildsForCustomerRows(client, customerId),
    consumePasswordResetToken: (id, consumedAt) => consumeResetTokenRow(client, id, consumedAt),
    revokeSessionsForSubject: (sub, role) => revokeSessionsForSubjectRows(client, sub, role),
    recordWebhookEvent: (event) => insertWebhookEventRow(client, event),
    claimWebhookEvent: (event) => claimWebhookEventRow(client, event),
    completeWebhookEvent: (eventId, status, details) => completeWebhookEventRow(client, eventId, status, details),
    insertReferralLedgerEntry: (entry) => insertReferralLedgerRow(client, entry),
    updateReferralLedgerEntry: (entry, expectedVersion) => updateReferralLedgerRow(client, entry, expectedVersion),
    voidPendingReferralsForOrder: (orderNumber) => voidPendingReferralsForOrderRows(client, orderNumber),
    releaseExpiredStockReservations: (nowIso, targetSkus) => releaseExpiredStockReservationsRows(client, nowIso || (/* @__PURE__ */ new Date()).toISOString(), targetSkus),
    reserveStockForOrder: (params) => reserveStockForOrderRows(client, params),
    consumeStockForOrder: (params) => consumeStockForOrderRows(client, params),
    releaseStockReservationsForOrder: (params) => releaseStockReservationsForOrderRows(client, params),
    restoreStockForOrder: (params) => restoreStockForOrderRows(client, params),
    upsertInventoryItem: (params) => upsertInventoryItemRow(client, params)
  };
}
var PostgresStoreAdapter = class {
  adapterName = "postgres";
  isPersistent = true;
  pool;
  createSeed;
  normalizeLoaded;
  runMigrationsOnInit;
  configCache = null;
  configVersion = 1;
  initialized = false;
  constructor(options) {
    if (options.pool) {
      this.pool = options.pool;
    } else {
      const useInsecureSsl = process.env.PGSSL_REJECT_UNAUTHORIZED === "false";
      this.pool = new Pool2({
        connectionString: options.connectionString,
        ...useInsecureSsl ? { ssl: { rejectUnauthorized: false } } : {},
        max: 10,
        idleTimeoutMillis: 3e4,
        connectionTimeoutMillis: 1e4
      });
    }
    this.runMigrationsOnInit = options.runMigrationsOnInit ?? true;
    this.createSeed = options.createSeed;
    this.normalizeLoaded = options.normalizeLoaded;
  }
  async init() {
    if (this.initialized) return;
    if (this.runMigrationsOnInit) {
      await runMigrations(this.pool);
    }
    const client = await this.pool.connect();
    let config = null;
    let version = 1;
    try {
      await client.query("BEGIN");
      const res = await client.query(
        "SELECT payload, version FROM sb_store_documents WHERE doc_key = $1 FOR UPDATE",
        [SNAPSHOT_DOC_KEY]
      );
      if (res.rows.length > 0 && res.rows[0].payload) {
        const rawPayload = res.rows[0].payload;
        version = Number(res.rows[0].version ?? 1);
        const hasLegacyEmbeddedCollections = TABLE_BACKED_KEYS.some((key) => {
          const val = rawPayload[key];
          return Array.isArray(val) && val.length > 0;
        });
        const normalized = this.normalizeLoaded(rawPayload);
        config = stripTableBacked(normalized);
        if (hasLegacyEmbeddedCollections) {
          await this.seedInitialEntities(client, normalized);
          const updRes = await client.query(
            `UPDATE sb_store_documents
             SET payload = $2::jsonb, version = version + 1, updated_at = NOW()
             WHERE doc_key = $1
             RETURNING version`,
            [SNAPSHOT_DOC_KEY, JSON.stringify(config)]
          );
          if (updRes.rows[0]?.version !== void 0) {
            version = Number(updRes.rows[0].version);
          }
        }
      } else {
        const seeded = this.normalizeLoaded(this.createSeed());
        config = stripTableBacked(seeded);
        await this.seedInitialEntities(client, seeded);
        const insRes = await client.query(
          `INSERT INTO sb_store_documents (doc_key, payload, version, updated_at)
           VALUES ($1, $2::jsonb, 1, NOW())
           ON CONFLICT (doc_key) DO NOTHING
           RETURNING version`,
          [SNAPSHOT_DOC_KEY, JSON.stringify(config)]
        );
        if (insRes.rows[0]?.version !== void 0) {
          version = Number(insRes.rows[0].version);
        } else {
          const refetch = await client.query(
            "SELECT payload, version FROM sb_store_documents WHERE doc_key = $1",
            [SNAPSHOT_DOC_KEY]
          );
          if (refetch.rows[0]?.payload) {
            config = stripTableBacked(this.normalizeLoaded(refetch.rows[0].payload));
            version = Number(refetch.rows[0].version ?? 1);
          }
        }
      }
      await advanceOrderSequenceMonotonically(client);
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {
      });
      throw err;
    } finally {
      client.release();
    }
    this.configCache = config;
    this.configVersion = version;
    this.initialized = true;
  }
  /**
   * Returns only the bounded store configuration snapshot with empty arrays for
   * table-backed collections. Unbounded entities must be fetched via targeted
   * SQL methods (`findOrderByNumber`, `listOrders`, `findCustomerByEmail`, etc.).
   */
  getSnapshot() {
    if (!this.configCache) {
      throw new Error(
        "PostgresStoreAdapter has not finished initializing. Call await repository.init() at startup."
      );
    }
    return attachEmptyCollections(this.configCache);
  }
  /**
   * Persists store configuration only using optimistic concurrency (`version`).
   * Never performs full-database diffs or overwrites table-backed entities.
   */
  async saveSnapshot(db) {
    const nextConfig = stripTableBacked(db);
    const updated = await this.withTx(async (client) => {
      const res = await client.query(
        `UPDATE sb_store_documents
         SET payload = $2::jsonb, version = version + 1, updated_at = NOW()
         WHERE doc_key = $1 AND version = $3
         RETURNING version`,
        [SNAPSHOT_DOC_KEY, JSON.stringify(nextConfig), this.configVersion]
      );
      if ((res.rowCount ?? 0) === 0) {
        throw new ConcurrencyConflictError(
          "storeConfig",
          SNAPSHOT_DOC_KEY,
          "Store configuration was updated by another instance. Please reload and save again."
        );
      }
      return Number(res.rows[0].version);
    });
    this.configCache = nextConfig;
    this.configVersion = updated;
  }
  /**
   * Atomically mutates the store configuration document using row-level locking
   * (`FOR UPDATE`). Never loads or diffs orders, customers, or other entity tables.
   */
  async mutate(fn) {
    return this.withTx(async (client) => {
      const { config, version } = await this.loadConfigForUpdate(client);
      const working = attachEmptyCollections(config);
      const result = await fn(working);
      const nextConfig = stripTableBacked(working);
      const updRes = await client.query(
        `UPDATE sb_store_documents
         SET payload = $2::jsonb, version = version + 1, updated_at = NOW()
         WHERE doc_key = $1 AND version = $3
         RETURNING version`,
        [SNAPSHOT_DOC_KEY, JSON.stringify(nextConfig), version]
      );
      if ((updRes.rowCount ?? 0) === 0) {
        throw new ConcurrencyConflictError("storeConfig", SNAPSHOT_DOC_KEY);
      }
      this.configCache = nextConfig;
      this.configVersion = Number(updRes.rows[0].version);
      return result;
    });
  }
  async withTransaction(fn) {
    return this.withTx(
      async (client) => fn(createTxHandle(client, this.configCache?.storeProfile?.orderNumberPrefix))
    );
  }
  async nextOrderNumber() {
    return queryNextOrderNumber(this.pool, this.configCache?.storeProfile?.orderNumberPrefix);
  }
  // ---------------------------------------------------------------------------
  // Targeted Order queries & writes
  // ---------------------------------------------------------------------------
  async findOrderByNumber(orderNumber) {
    return queryOrderByNumber(this.pool, orderNumber);
  }
  async findOrderByPaymentSession(sessionId) {
    return queryOrderByPaymentSession(this.pool, sessionId);
  }
  async listOrders(query = {}) {
    const { page, pageSize, offset } = normalizePageQuery(query);
    const clauses = [];
    const params = [];
    if (query.customerId || query.customerEmail) {
      const sub = [];
      if (query.customerId) {
        params.push(query.customerId);
        sub.push(`customer_id = $${params.length}`);
      }
      if (query.customerEmail) {
        params.push(query.customerEmail.trim().toLowerCase());
        sub.push(`LOWER(customer_email) = $${params.length}`);
      }
      clauses.push(`(${sub.join(" OR ")})`);
    }
    if (query.status?.trim()) {
      params.push(query.status.trim());
      clauses.push(`status = $${params.length}`);
    }
    if (query.fulfillmentStatus?.trim()) {
      params.push(query.fulfillmentStatus.trim());
      clauses.push(`COALESCE(payload->>'fulfillmentStatus', status) = $${params.length}`);
    }
    if (query.paymentStatus?.trim()) {
      params.push(query.paymentStatus.trim());
      clauses.push(`payment_status = $${params.length}`);
    }
    if (query.search?.trim()) {
      params.push(`%${query.search.trim().toLowerCase()}%`);
      const idx = params.length;
      clauses.push(
        `(LOWER(order_number) LIKE $${idx} OR LOWER(customer_email) LIKE $${idx} OR LOWER(COALESCE(payload->>'customerName', '')) LIKE $${idx} OR LOWER(COALESCE(payload->>'trackingNumber', '')) LIKE $${idx})`
      );
    }
    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const countRes = await this.pool.query(
      `SELECT COUNT(*)::text AS total FROM sb_orders ${whereSql}`,
      params
    );
    const total = Number(countRes.rows[0]?.total ?? 0);
    const listParams = [...params, pageSize, offset];
    const itemsRes = await this.pool.query(
      `SELECT payload FROM sb_orders ${whereSql}
       ORDER BY created_at DESC, order_number DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      listParams
    );
    return buildPaginatedResult(
      itemsRes.rows.map((r) => r.payload),
      total,
      page,
      pageSize
    );
  }
  async listOrdersSince(sinceIso) {
    const res = await this.pool.query(
      `SELECT payload FROM sb_orders
       WHERE created_at >= $1::timestamptz AND status <> 'Cancelled'
       ORDER BY created_at DESC`,
      [sinceIso]
    );
    return res.rows.map((r) => r.payload);
  }
  async getCustomerOrderInsights(customerId, customerEmail) {
    const res = await this.pool.query(
      `SELECT
         COUNT(*)::text AS total_orders,
         COALESCE(SUM(
           COALESCE((payload->>'buildTierDiscountDisplay')::numeric, 0) +
           COALESCE((payload->>'storefrontSaleSavingsDisplay')::numeric, 0)
         ), 0)::text AS total_savings
       FROM sb_orders
       WHERE customer_id = $1 OR LOWER(customer_email) = LOWER($2)`,
      [customerId, customerEmail.trim()]
    );
    return {
      totalOrders: Number(res.rows[0]?.total_orders ?? 0),
      totalBundleSavings: Math.round(Number(res.rows[0]?.total_savings ?? 0) * 100) / 100
    };
  }
  async insertOrder(order) {
    await insertOrderRow(this.pool, order);
  }
  async updateOrder(order, expectedVersion) {
    await updateOrderRow(this.pool, order, expectedVersion);
  }
  async setOrderTrackingTokenHash(orderNumber, tokenHash) {
    await setOrderTrackingTokenHashRow(this.pool, orderNumber, tokenHash);
  }
  async getOrderTrackingTokenHash(orderNumber) {
    return queryOrderTrackingTokenHash(this.pool, orderNumber);
  }
  // ---------------------------------------------------------------------------
  // Targeted Customer queries & writes
  // ---------------------------------------------------------------------------
  async findCustomerById(id) {
    return queryCustomerById(this.pool, id);
  }
  async findCustomerByEmail(email) {
    return queryCustomerByEmail(this.pool, email);
  }
  async findCustomerByReferralCode(code) {
    return queryCustomerByReferralCode(this.pool, code);
  }
  async listCustomers(query = {}) {
    const { page, pageSize, offset } = normalizePageQuery(query);
    const clauses = [];
    const params = [];
    if (query.search?.trim()) {
      params.push(`%${query.search.trim().toLowerCase()}%`);
      const idx = params.length;
      clauses.push(
        `(LOWER(email) LIKE $${idx} OR LOWER(referral_code) LIKE $${idx} OR LOWER(COALESCE(payload->>'fullName', '')) LIKE $${idx})`
      );
    }
    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const countRes = await this.pool.query(
      `SELECT COUNT(*)::text AS total FROM sb_customers ${whereSql}`,
      params
    );
    const total = Number(countRes.rows[0]?.total ?? 0);
    const listParams = [...params, pageSize, offset];
    const itemsRes = await this.pool.query(
      `SELECT payload FROM sb_customers ${whereSql}
       ORDER BY created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      listParams
    );
    return buildPaginatedResult(
      itemsRes.rows.map((r) => r.payload),
      total,
      page,
      pageSize
    );
  }
  async insertCustomer(record) {
    await insertCustomerRow(this.pool, record);
  }
  async updateCustomer(record, expectedVersion) {
    await updateCustomerRow(this.pool, record, expectedVersion);
  }
  // ---------------------------------------------------------------------------
  // Targeted Password Reset Token queries & writes
  // ---------------------------------------------------------------------------
  async issuePasswordResetToken(record) {
    await this.withTx(async (client) => {
      await client.query(
        `UPDATE sb_password_reset_tokens
         SET consumed_at = $1::timestamptz
         WHERE customer_id = $2 AND consumed_at IS NULL`,
        [record.createdAt, record.customerId]
      );
      await insertResetTokenRow(client, record);
      const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1e3).toISOString();
      await client.query(
        `DELETE FROM sb_password_reset_tokens WHERE created_at < $1::timestamptz`,
        [cutoff]
      );
    });
  }
  async listActivePasswordResetTokens(customerId, email) {
    const res = await this.pool.query(
      `SELECT id, customer_id, email, token_hash, expires_at, consumed_at, created_at
       FROM sb_password_reset_tokens
       WHERE customer_id = $1
         AND LOWER(email) = LOWER($2)
         AND consumed_at IS NULL
         AND expires_at > NOW()
       ORDER BY created_at DESC`,
      [customerId, email.trim()]
    );
    return res.rows.map((r) => ({
      id: r.id,
      customerId: r.customer_id,
      email: r.email,
      tokenHash: r.token_hash,
      expiresAt: r.expires_at instanceof Date ? r.expires_at.toISOString() : String(r.expires_at),
      consumedAt: r.consumed_at ? r.consumed_at instanceof Date ? r.consumed_at.toISOString() : String(r.consumed_at) : void 0,
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at)
    }));
  }
  async consumePasswordResetToken(id, consumedAt) {
    return consumeResetTokenRow(this.pool, id, consumedAt);
  }
  // ---------------------------------------------------------------------------
  // Webhook Idempotency
  // ---------------------------------------------------------------------------
  async recordWebhookEvent(event) {
    return insertWebhookEventRow(this.pool, event);
  }
  async claimWebhookEvent(event) {
    return claimWebhookEventRow(this.pool, event);
  }
  async completeWebhookEvent(eventId, status, details) {
    await completeWebhookEventRow(this.pool, eventId, status, details);
  }
  async listWebhookEvents(query) {
    const { page, pageSize, offset } = normalizePageQuery(query, 50, 200);
    const countRes = await this.pool.query(
      `SELECT COUNT(*)::text AS total FROM sb_webhook_events`
    );
    const rowsRes = await this.pool.query(
      `SELECT event_id, provider, event_type, order_number, status, attempts, last_error, processed_at, updated_at
         FROM sb_webhook_events
        ORDER BY updated_at DESC NULLS LAST, processed_at DESC
        LIMIT $1 OFFSET $2`,
      [pageSize, offset]
    );
    const items = rowsRes.rows.map((row) => ({
      eventId: row.event_id,
      provider: row.provider,
      eventType: row.event_type,
      orderNumber: row.order_number ?? void 0,
      status: row.status ?? "processed",
      attempts: row.attempts ?? 1,
      errorMessage: row.last_error ?? void 0,
      processedAt: row.processed_at instanceof Date ? row.processed_at.toISOString() : String(row.processed_at),
      updatedAt: row.updated_at ? row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at) : void 0
    }));
    return buildPaginatedResult(items, Number(countRes.rows[0]?.total || 0), page, pageSize);
  }
  // ---------------------------------------------------------------------------
  // Targeted Saved Build queries & writes
  // ---------------------------------------------------------------------------
  async findSavedBuildById(id) {
    const res = await this.pool.query(
      `SELECT payload FROM sb_saved_builds WHERE id = $1 LIMIT 1`,
      [id]
    );
    return res.rows[0]?.payload ?? null;
  }
  async findSavedBuildByShareToken(token) {
    const res = await this.pool.query(
      `SELECT payload FROM sb_saved_builds WHERE payload->>'shareToken' = $1 LIMIT 1`,
      [token.trim()]
    );
    return res.rows[0]?.payload ?? null;
  }
  async findPublicSavedBuildByIdOrToken(idOrToken) {
    const res = await this.pool.query(
      `SELECT payload FROM sb_saved_builds
       WHERE COALESCE((payload->>'isPublic')::boolean, false) = true
         AND (id = $1 OR payload->>'shareToken' = $1)
       LIMIT 1`,
      [idOrToken.trim()]
    );
    return res.rows[0]?.payload ?? null;
  }
  async listSavedBuilds(query = {}) {
    const { page, pageSize, offset } = normalizePageQuery(query);
    const clauses = [];
    const params = [];
    if (query.customerId) {
      params.push(query.customerId);
      clauses.push(`customer_id = $${params.length}`);
    }
    if (typeof query.isPublic === "boolean") {
      params.push(query.isPublic);
      clauses.push(`COALESCE((payload->>'isPublic')::boolean, false) = $${params.length}`);
    }
    if (query.buildSlug?.trim()) {
      params.push(query.buildSlug.trim().toLowerCase());
      clauses.push(`LOWER(COALESCE(payload->>'buildSlug', '')) = $${params.length}`);
    }
    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const countRes = await this.pool.query(
      `SELECT COUNT(*)::text AS total FROM sb_saved_builds ${whereSql}`,
      params
    );
    const total = Number(countRes.rows[0]?.total ?? 0);
    const listParams = [...params, pageSize, offset];
    const itemsRes = await this.pool.query(
      `SELECT payload FROM sb_saved_builds ${whereSql}
       ORDER BY updated_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      listParams
    );
    return buildPaginatedResult(
      itemsRes.rows.map((r) => r.payload),
      total,
      page,
      pageSize
    );
  }
  async insertSavedBuild(record) {
    await insertSavedBuildRow(this.pool, record);
  }
  async updateSavedBuild(record, expectedVersion) {
    await updateSavedBuildRow(this.pool, record, expectedVersion);
  }
  async deleteSavedBuild(id) {
    await this.pool.query("DELETE FROM sb_saved_builds WHERE id = $1", [id]);
  }
  // ---------------------------------------------------------------------------
  // Targeted Referral Ledger queries & writes
  // ---------------------------------------------------------------------------
  async findReferralLedgerEntryById(id) {
    const res = await this.pool.query(
      `SELECT payload FROM sb_referral_ledger WHERE id = $1 LIMIT 1`,
      [id]
    );
    return res.rows[0]?.payload ?? null;
  }
  async listReferralLedger(query = {}) {
    const { page, pageSize, offset } = normalizePageQuery(query);
    const clauses = [];
    const params = [];
    if (query.referrerCustomerId) {
      params.push(query.referrerCustomerId);
      clauses.push(`referrer_customer_id = $${params.length}`);
    }
    if (query.orderNumber?.trim()) {
      params.push(query.orderNumber.trim().toLowerCase());
      clauses.push(`LOWER(order_number) = $${params.length}`);
    }
    if (query.status?.trim()) {
      params.push(query.status.trim());
      clauses.push(`status = $${params.length}`);
    }
    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const countRes = await this.pool.query(
      `SELECT COUNT(*)::text AS total FROM sb_referral_ledger ${whereSql}`,
      params
    );
    const total = Number(countRes.rows[0]?.total ?? 0);
    const listParams = [...params, pageSize, offset];
    const itemsRes = await this.pool.query(
      `SELECT payload FROM sb_referral_ledger ${whereSql}
       ORDER BY created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      listParams
    );
    return buildPaginatedResult(
      itemsRes.rows.map((r) => r.payload),
      total,
      page,
      pageSize
    );
  }
  async getCustomerReferralEarningsUsd(referrerCustomerId) {
    const res = await this.pool.query(
      `SELECT COALESCE(SUM(commission_usd), 0)::text AS total_usd
       FROM sb_referral_ledger
       WHERE referrer_customer_id = $1`,
      [referrerCustomerId]
    );
    return Math.round(Number(res.rows[0]?.total_usd ?? 0) * 100) / 100;
  }
  async insertReferralLedgerEntry(entry) {
    await insertReferralLedgerRow(this.pool, entry);
  }
  async updateReferralLedgerEntry(entry, expectedVersion) {
    await updateReferralLedgerRow(this.pool, entry, expectedVersion);
  }
  async voidPendingReferralsForOrder(orderNumber) {
    return voidPendingReferralsForOrderRows(this.pool, orderNumber);
  }
  // ---------------------------------------------------------------------------
  // Immutable Admin Audit Logs (append + paginated read only)
  // ---------------------------------------------------------------------------
  async appendAdminAuditLog(entry) {
    await this.pool.query(
      `INSERT INTO sb_admin_audit_logs (
         id, actor_sub, actor_role, actor_email, action, target_type, target_id,
         before_json, after_json, metadata, ip_address, created_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10::jsonb, $11, $12::timestamptz)`,
      [
        entry.id,
        entry.actorSub,
        entry.actorRole,
        entry.actorEmail,
        entry.action,
        entry.targetType,
        entry.targetId ?? null,
        entry.before !== void 0 ? JSON.stringify(entry.before) : null,
        entry.after !== void 0 ? JSON.stringify(entry.after) : null,
        entry.metadata !== void 0 ? JSON.stringify(entry.metadata) : null,
        entry.ipAddress ?? null,
        entry.createdAt
      ]
    );
  }
  async listAdminAuditLogs(query = {}) {
    const { page, pageSize, offset } = normalizePageQuery(query);
    const clauses = [];
    const params = [];
    if (query.action?.trim()) {
      params.push(query.action.trim());
      clauses.push(`action = $${params.length}`);
    }
    if (query.targetType?.trim()) {
      params.push(query.targetType.trim());
      clauses.push(`target_type = $${params.length}`);
    }
    if (query.targetId?.trim()) {
      params.push(query.targetId.trim());
      clauses.push(`target_id = $${params.length}`);
    }
    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const countRes = await this.pool.query(
      `SELECT COUNT(*)::text AS total FROM sb_admin_audit_logs ${whereSql}`,
      params
    );
    const total = Number(countRes.rows[0]?.total ?? 0);
    const listParams = [...params, pageSize, offset];
    const itemsRes = await this.pool.query(
      `SELECT id, actor_sub, actor_role, actor_email, action, target_type, target_id,
              before_json, after_json, metadata, ip_address, created_at
       FROM sb_admin_audit_logs ${whereSql}
       ORDER BY created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      listParams
    );
    return buildPaginatedResult(
      itemsRes.rows.map((r) => ({
        id: r.id,
        actorSub: r.actor_sub,
        actorRole: r.actor_role,
        actorEmail: r.actor_email,
        action: r.action,
        targetType: r.target_type,
        targetId: r.target_id ?? void 0,
        before: r.before_json ?? void 0,
        after: r.after_json ?? void 0,
        metadata: r.metadata ?? void 0,
        ipAddress: r.ip_address ?? void 0,
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at)
      })),
      total,
      page,
      pageSize
    );
  }
  // ---------------------------------------------------------------------------
  // Server-side Sessions
  // ---------------------------------------------------------------------------
  async createSession(record) {
    await this.pool.query(
      `INSERT INTO sb_sessions (token_hash, sub, role, email, expires_at, created_at)
       VALUES ($1, $2, $3, $4, $5::timestamptz, $6::timestamptz)
       ON CONFLICT (token_hash) DO NOTHING`,
      [record.tokenHash, record.sub, record.role, record.email, record.expiresAt, record.createdAt]
    );
    await this.pool.query(`DELETE FROM sb_sessions WHERE expires_at < NOW()`).catch(() => {
    });
  }
  async findSession(tokenHash) {
    const res = await this.pool.query(
      `SELECT token_hash, sub, role, email, expires_at, created_at
       FROM sb_sessions WHERE token_hash = $1`,
      [tokenHash]
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      tokenHash: row.token_hash,
      sub: row.sub,
      role: row.role,
      email: row.email,
      expiresAt: row.expires_at.toISOString(),
      createdAt: row.created_at.toISOString()
    };
  }
  async deleteSession(tokenHash) {
    await this.pool.query(`DELETE FROM sb_sessions WHERE token_hash = $1`, [tokenHash]);
  }
  async revokeSessionsForSubject(sub, role) {
    return revokeSessionsForSubjectRows(this.pool, sub, role);
  }
  async ensureInventoryItems(items) {
    if (items.length === 0) return;
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    await this.withTx(async (client) => {
      for (const item of items) {
        const sku = item.sku.trim().toUpperCase();
        const ins = await client.query(
          `INSERT INTO sb_inventory_items (sku, on_hand_qty, reserved_qty, low_stock_threshold, updated_at)
           VALUES ($1, $2, 0, $3, $4::timestamptz)
           ON CONFLICT (sku) DO NOTHING
           RETURNING sku`,
          [sku, Math.max(0, Math.floor(item.onHandQty || 0)), Math.max(0, Math.floor(item.lowStockThreshold ?? 5)), nowIso]
        );
        if ((ins.rowCount ?? 0) > 0) {
          await insertInventoryAdjustmentRow(client, {
            id: `adj-${crypto5.randomBytes(6).toString("hex")}`,
            sku,
            deltaQty: Math.max(0, Math.floor(item.onHandQty || 0)),
            reservedDelta: 0,
            previousOnHand: 0,
            newOnHand: Math.max(0, Math.floor(item.onHandQty || 0)),
            reason: "initial_seed",
            actor: "system",
            note: "Initial inventory baseline synced from catalog.",
            createdAt: nowIso
          });
        }
      }
    });
  }
  async listInventoryItems() {
    const res = await this.pool.query(`SELECT sku, on_hand_qty, reserved_qty, low_stock_threshold, updated_at FROM sb_inventory_items ORDER BY sku ASC`);
    return res.rows.map(mapInventoryItemRow);
  }
  async getInventoryItem(sku) {
    const res = await this.pool.query(
      `SELECT sku, on_hand_qty, reserved_qty, low_stock_threshold, updated_at FROM sb_inventory_items WHERE sku = $1 LIMIT 1`,
      [sku.trim().toUpperCase()]
    );
    return res.rows[0] ? mapInventoryItemRow(res.rows[0]) : null;
  }
  async listStockReservationsForOrder(orderNumber) {
    const res = await this.pool.query(
      `SELECT id, order_number, sku, qty, status, expires_at, created_at, updated_at
       FROM sb_stock_reservations
       WHERE order_number = $1
       ORDER BY created_at DESC`,
      [orderNumber]
    );
    return res.rows.map((r) => ({
      id: r.id,
      orderNumber: r.order_number,
      sku: r.sku,
      qty: Number(r.qty),
      status: r.status,
      expiresAt: r.expires_at instanceof Date ? r.expires_at.toISOString() : String(r.expires_at),
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
      updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at)
    }));
  }
  async listInventoryAdjustments(query = {}) {
    const { page, pageSize, offset } = normalizePageQuery(query);
    const clauses = [];
    const params = [];
    if (query.sku?.trim()) {
      params.push(query.sku.trim().toUpperCase());
      clauses.push(`sku = $${params.length}`);
    }
    if (query.reason?.trim()) {
      params.push(query.reason.trim());
      clauses.push(`reason = $${params.length}`);
    }
    if (query.orderNumber?.trim()) {
      params.push(query.orderNumber.trim());
      clauses.push(`order_number = $${params.length}`);
    }
    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const countRes = await this.pool.query(
      `SELECT COUNT(*)::text AS total FROM sb_inventory_adjustments ${whereSql}`,
      params
    );
    const total = Number(countRes.rows[0]?.total ?? 0);
    const itemsRes = await this.pool.query(
      `SELECT id, sku, delta_qty, reserved_delta, previous_on_hand, new_on_hand, reason, order_number, actor, note, created_at
       FROM sb_inventory_adjustments ${whereSql}
       ORDER BY created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, pageSize, offset]
    );
    return buildPaginatedResult(
      itemsRes.rows.map((r) => ({
        id: r.id,
        sku: r.sku,
        deltaQty: Number(r.delta_qty),
        reservedDelta: Number(r.reserved_delta),
        previousOnHand: Number(r.previous_on_hand),
        newOnHand: Number(r.new_on_hand),
        reason: r.reason,
        orderNumber: r.order_number ?? void 0,
        actor: r.actor ?? void 0,
        note: r.note ?? void 0,
        createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at)
      })),
      total,
      page,
      pageSize
    );
  }
  async releaseExpiredStockReservations(nowIso) {
    return this.withTx(
      (client) => releaseExpiredStockReservationsRows(client, nowIso || (/* @__PURE__ */ new Date()).toISOString())
    );
  }
  async setProductStockFromAdmin(params) {
    return this.withTx(
      (client) => upsertInventoryItemRow(client, {
        ...params,
        reason: "admin_adjustment",
        nowIso: (/* @__PURE__ */ new Date()).toISOString()
      })
    );
  }
  async saveMediaAsset(record) {
    await this.pool.query(
      `INSERT INTO sb_media_assets (
         id, original_name, mime_type, width, height, size_bytes, alt_text,
         data_base64, thumb_base64, created_at, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, COALESCE($10::timestamptz, NOW()), NOW())
       ON CONFLICT (id) DO UPDATE SET
         original_name = EXCLUDED.original_name,
         mime_type = EXCLUDED.mime_type,
         width = EXCLUDED.width,
         height = EXCLUDED.height,
         size_bytes = EXCLUDED.size_bytes,
         alt_text = EXCLUDED.alt_text,
         data_base64 = EXCLUDED.data_base64,
         thumb_base64 = EXCLUDED.thumb_base64,
         updated_at = NOW()`,
      [
        record.id,
        record.originalName,
        record.mimeType,
        record.width,
        record.height,
        record.sizeBytes,
        record.altText,
        record.dataBase64,
        record.thumbBase64 ?? null,
        record.createdAt
      ]
    );
    return {
      id: record.id,
      url: record.url,
      thumbUrl: record.thumbUrl,
      originalName: record.originalName,
      mimeType: record.mimeType,
      width: record.width,
      height: record.height,
      sizeBytes: record.sizeBytes,
      altText: record.altText,
      createdAt: record.createdAt
    };
  }
  async listMediaAssets() {
    const res = await this.pool.query(
      `SELECT id, original_name, mime_type, width, height, size_bytes, alt_text, created_at
       FROM sb_media_assets
       ORDER BY created_at DESC`
    );
    return res.rows.map((r) => ({
      id: r.id,
      url: `/api/media/${r.id}`,
      thumbUrl: `/api/media/${r.id}?variant=thumb`,
      originalName: r.original_name,
      mimeType: r.mime_type,
      width: Number(r.width),
      height: Number(r.height),
      sizeBytes: Number(r.size_bytes),
      altText: r.alt_text || "",
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at)
    }));
  }
  async getMediaAssetById(id) {
    const res = await this.pool.query(
      `SELECT id, original_name, mime_type, width, height, size_bytes, alt_text,
              data_base64, thumb_base64, created_at
       FROM sb_media_assets
       WHERE id = $1`,
      [id]
    );
    const r = res.rows[0];
    if (!r) return null;
    return {
      id: r.id,
      url: `/api/media/${r.id}`,
      thumbUrl: `/api/media/${r.id}?variant=thumb`,
      originalName: r.original_name,
      mimeType: r.mime_type,
      width: Number(r.width),
      height: Number(r.height),
      sizeBytes: Number(r.size_bytes),
      altText: r.alt_text || "",
      dataBase64: r.data_base64,
      thumbBase64: r.thumb_base64 || void 0,
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at)
    };
  }
  async updateMediaAssetMeta(id, patch) {
    const res = await this.pool.query(
      `UPDATE sb_media_assets
       SET alt_text = COALESCE($2, alt_text), updated_at = NOW()
       WHERE id = $1
       RETURNING id, original_name, mime_type, width, height, size_bytes, alt_text, created_at`,
      [id, typeof patch.altText === "string" ? patch.altText.slice(0, 220) : null]
    );
    const r = res.rows[0];
    if (!r) return null;
    return {
      id: r.id,
      url: `/api/media/${r.id}`,
      thumbUrl: `/api/media/${r.id}?variant=thumb`,
      originalName: r.original_name,
      mimeType: r.mime_type,
      width: Number(r.width),
      height: Number(r.height),
      sizeBytes: Number(r.size_bytes),
      altText: r.alt_text || "",
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at)
    };
  }
  async deleteMediaAsset(id) {
    const res = await this.pool.query(`DELETE FROM sb_media_assets WHERE id = $1`, [id]);
    return (res.rowCount ?? 0) > 0;
  }
  async checkHealth() {
    if (!this.initialized || !this.configCache) return false;
    try {
      await this.pool.query("SELECT 1");
      return true;
    } catch {
      return false;
    }
  }
  async close() {
    await this.pool.end();
  }
  async withTx(work) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await work(client);
      await client.query("COMMIT");
      return result;
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {
      });
      throw err;
    } finally {
      client.release();
    }
  }
  async loadConfigForUpdate(client) {
    const res = await client.query(
      "SELECT payload, version FROM sb_store_documents WHERE doc_key = $1 FOR UPDATE",
      [SNAPSHOT_DOC_KEY]
    );
    if (res.rows[0]?.payload) {
      return {
        config: stripTableBacked(this.normalizeLoaded(res.rows[0].payload)),
        version: Number(res.rows[0].version ?? 1)
      };
    }
    const seeded = stripTableBacked(this.normalizeLoaded(this.createSeed()));
    return { config: seeded, version: this.configVersion };
  }
  async seedInitialEntities(client, db) {
    const customers = Array.isArray(db.customers) ? db.customers : [];
    const tokens = Array.isArray(db.passwordResetTokens) ? db.passwordResetTokens : [];
    const orders = Array.isArray(db.orders) ? db.orders : [];
    const events = Array.isArray(db.processedWebhookEvents) ? db.processedWebhookEvents : [];
    const savedBuilds = Array.isArray(db.savedBuilds) ? db.savedBuilds : [];
    const referrals = Array.isArray(db.referralLedger) ? db.referralLedger : [];
    for (const record of customers) await insertCustomerRow(client, record);
    for (const record of tokens) await insertResetTokenRow(client, record);
    for (const order of orders) await insertOrderRow(client, order);
    for (const event of events) await insertWebhookEventRow(client, event);
    for (const build of savedBuilds) await insertSavedBuildRow(client, build);
    for (const entry of referrals) await insertReferralLedgerRow(client, entry);
  }
};

// server/store/seed.ts
import fs3 from "node:fs";
import path3 from "node:path";

// server/seedCatalog.ts
var SEED_CATALOG = {
  "store": "Space Builds",
  "supported_currencies": [
    "USD",
    "GBP",
    "KES"
  ],
  "default_theme": "Orbital Command",
  "products": [
    {
      "sku": "SB-SYS-001",
      "brand": "HP",
      "name": "HP Z2 Tower G9 AI Workstation (Core i9-14900K, RTX 4090 24GB, 64GB DDR5, 2TB NVMe)",
      "category": "Computers & Systems",
      "subcategory": "Desktops & Workstations",
      "swap_group": "workstation_desktop",
      "builds": "AI Workforce",
      "is_default_build_item": "Yes",
      "price_usd": 3699,
      "price_gbp": 2922,
      "price_kes": 477171,
      "stock_qty": 14,
      "related_add_ons": "SB-PWR-001;SB-STR-001;SB-MON-005;SB-PER-001",
      "key_specs": "24GB GDDR6X RTX 4090, 64GB DDR5-5600, 2TB PCIe Gen4 NVMe, ISV-Certified Chassis",
      "seo_keywords": "HP Z2 Tower G9 workstation RTX 4090 24GB local LLM AI PC",
      "image_url": "/assets/products/sb-sys-001.webp"
    },
    {
      "sku": "SB-SYS-002",
      "brand": "Lenovo",
      "name": "Lenovo ThinkPad P16 Gen 2 Mobile Workstation (Core i9-14900HX, 64GB DDR5, 1TB NVMe)",
      "category": "Computers & Systems",
      "subcategory": "Laptops",
      "swap_group": "developer_laptop",
      "builds": "Developer's Dream",
      "is_default_build_item": "Yes",
      "price_usd": 2499,
      "price_gbp": 1974,
      "price_kes": 322371,
      "stock_qty": 18,
      "related_add_ons": "SB-MON-006;SB-CON-001;SB-PER-002;SB-CON-003",
      "key_specs": "64GB DDR5-5600 RAM, 1TB PCIe Gen4 NVMe, 16-inch WQUXGA IPS, Dual Thunderbolt 4",
      "seo_keywords": "Lenovo ThinkPad P16 Gen 2 developer mobile workstation 64GB RAM",
      "image_url": "/assets/products/sb-sys-002.webp"
    },
    {
      "sku": "SB-SYS-003",
      "brand": "HP",
      "name": "HP EliteBook 840 G11 Business Ultrabook (Core Ultra 7 155U, 16GB RAM, 512GB NVMe)",
      "category": "Computers & Systems",
      "subcategory": "Laptops",
      "swap_group": "office_laptop",
      "builds": "Home Office Setup",
      "is_default_build_item": "Yes",
      "price_usd": 1149,
      "price_gbp": 908,
      "price_kes": 148221,
      "stock_qty": 32,
      "related_add_ons": "SB-MON-004;SB-PER-005;SB-CON-002;SB-CON-003",
      "key_specs": "Intel Core Ultra 7 155U, 16GB DDR5, 512GB NVMe SSD, 14-inch WUXGA Anti-Glare",
      "seo_keywords": "HP EliteBook 840 G11 business laptop 16GB RAM home office ultrabook",
      "image_url": "/assets/products/sb-sys-003.webp"
    },
    {
      "sku": "SB-SYS-004",
      "brand": "Acer",
      "name": "Acer Predator Orion 5000 Gaming Desktop (Core i7-14700F, RTX 4080 Super, 32GB DDR5, 2TB NVMe)",
      "category": "Computers & Systems",
      "subcategory": "Desktops & Workstations",
      "swap_group": "gaming_system",
      "builds": "Gamer Setup",
      "is_default_build_item": "Yes",
      "price_usd": 2299,
      "price_gbp": 1816,
      "price_kes": 296571,
      "stock_qty": 12,
      "related_add_ons": "SB-MON-001;SB-PER-003;SB-PER-004;SB-AUD-003",
      "key_specs": "RTX 4080 Super 16GB, Core i7-14700F, 32GB DDR5-5600, 2TB PCIe 4.0 NVMe",
      "seo_keywords": "Acer Predator Orion 5000 RTX 4080 Super gaming desktop PC",
      "image_url": "/assets/products/sb-sys-004.webp"
    },
    {
      "sku": "SB-SYS-005",
      "brand": "Acer",
      "name": "Acer Predator Helios 16 Gaming Laptop (Core i9-14900HX, RTX 4070 8GB, 240Hz WQXGA, 32GB)",
      "category": "Computers & Systems",
      "subcategory": "Laptops",
      "swap_group": "gaming_system",
      "builds": "Gamer Setup",
      "is_default_build_item": "No",
      "price_usd": 1849,
      "price_gbp": 1461,
      "price_kes": 238521,
      "stock_qty": 16,
      "related_add_ons": "SB-MON-008;SB-PER-004;SB-CON-003;SB-AUD-003",
      "key_specs": "RTX 4070 140W TGP, 16-inch 240Hz WQXGA IPS, 32GB DDR5, 1TB PCIe 4.0 NVMe",
      "seo_keywords": "Acer Predator Helios 16 gaming laptop RTX 4070 240Hz QHD+",
      "image_url": "/assets/products/sb-sys-005.webp"
    },
    {
      "sku": "SB-SYS-006",
      "brand": "ASUS",
      "name": "ASUS ProArt Station PD5 Creative Tower (Core i9-14900, RTX 4070 Ti Super, 64GB DDR5, 2TB NVMe)",
      "category": "Computers & Systems",
      "subcategory": "Desktops & Workstations",
      "swap_group": "creator_system",
      "builds": "Graphic Designer;Content Creator",
      "is_default_build_item": "Yes",
      "price_usd": 2599,
      "price_gbp": 2053,
      "price_kes": 335271,
      "stock_qty": 15,
      "related_add_ons": "SB-MON-003;SB-PER-006;SB-AUD-001;SB-AUD-002",
      "key_specs": "Core i9-14900, RTX 4070 Ti Super 16GB, 64GB DDR5, Dual 2TB NVMe Tool-Free Chassis",
      "seo_keywords": "ASUS ProArt Station PD5 creator workstation 4K editing graphic design PC",
      "image_url": "/assets/products/sb-sys-006.webp"
    },
    {
      "sku": "SB-SYS-007",
      "brand": "Apple",
      "name": 'Apple MacBook Pro 14" M4 Pro (14-Core CPU, 36GB Unified Memory, 1TB SSD, Liquid Retina XDR)',
      "category": "Computers & Systems",
      "subcategory": "Laptops",
      "swap_group": "creator_system",
      "builds": "Graphic Designer;Content Creator;Developer's Dream",
      "is_default_build_item": "No",
      "price_usd": 2399,
      "price_gbp": 1895,
      "price_kes": 309471,
      "stock_qty": 19,
      "related_add_ons": "SB-MON-003;SB-PER-006;SB-CON-001;SB-CON-003",
      "key_specs": "M4 Pro 14-Core Silicon, 36GB Unified RAM, 1TB NVMe SSD, 1600-nit XDR P3 Display",
      "seo_keywords": "Apple MacBook Pro 14 M4 Pro studio laptop 36GB creator laptop",
      "image_url": "/assets/products/sb-sys-007.webp"
    },
    {
      "sku": "SB-SYS-008",
      "brand": "Acer",
      "name": 'Acer Swift Go 14 AI Ultrabook (Core Ultra 7 155H, 16GB LPDDR5X, 1TB NVMe, 14" OLED)',
      "category": "Computers & Systems",
      "subcategory": "Laptops",
      "swap_group": "office_laptop",
      "builds": "Home Office Setup",
      "is_default_build_item": "No",
      "price_usd": 899,
      "price_gbp": 710,
      "price_kes": 115971,
      "stock_qty": 29,
      "related_add_ons": "SB-MON-004;SB-PER-005;SB-CON-002;SB-CON-003",
      "key_specs": "Core Ultra 7 155H NPU, 16GB LPDDR5X, 1TB PCIe 4.0 SSD, 14-inch 2.8K 90Hz OLED",
      "seo_keywords": "Acer Swift Go 14 AI ultrabook OLED laptop remote office computer",
      "image_url": "/assets/products/sb-sys-008.webp"
    },
    {
      "sku": "SB-SYS-009",
      "brand": "Dell",
      "name": "Dell XPS 15 9530 Performance Laptop (Core i7-13700H, 32GB DDR5, 1TB NVMe, RTX 4060)",
      "category": "Computers & Systems",
      "subcategory": "Laptops",
      "swap_group": "developer_laptop",
      "builds": "Developer's Dream",
      "is_default_build_item": "No",
      "price_usd": 1799,
      "price_gbp": 1421,
      "price_kes": 232071,
      "stock_qty": 17,
      "related_add_ons": "SB-MON-005;SB-CON-001;SB-PER-001;SB-CON-003",
      "key_specs": "Intel Core i7-13700H, 32GB DDR5-4800, 1TB NVMe SSD, 15.6-inch InfinityEdge FHD+",
      "seo_keywords": "Dell XPS 15 9530 developer laptop 32GB DDR5 InfinityEdge display",
      "image_url": "/assets/products/sb-sys-009.webp"
    },
    {
      "sku": "SB-SYS-010",
      "brand": "HP",
      "name": "HP OMEN 16 Transcend Gaming Laptop (Core i7-14700HX, RTX 4070 8GB, 240Hz QHD+, 32GB)",
      "category": "Computers & Systems",
      "subcategory": "Laptops",
      "swap_group": "gaming_system",
      "builds": "Gamer Setup",
      "is_default_build_item": "No",
      "price_usd": 1699,
      "price_gbp": 1342,
      "price_kes": 219171,
      "stock_qty": 15,
      "related_add_ons": "SB-MON-001;SB-PER-003;SB-AUD-003;SB-CON-003",
      "key_specs": "RTX 4070 8GB, Core i7-14700HX, 240Hz QHD+ Anti-Glare, 32GB DDR5, 1TB NVMe",
      "seo_keywords": "HP OMEN 16 gaming laptop RTX 4070 240Hz QHD+ HyperX audio",
      "image_url": "/assets/products/sb-sys-010.webp"
    },
    {
      "sku": "SB-GPU-001",
      "brand": "NVIDIA",
      "name": "NVIDIA GeForce RTX 4090 Founders Edition (24GB GDDR6X, Ada Lovelace, PCIe 4.0 x16)",
      "category": "Core PC Components",
      "subcategory": "Graphics Cards (GPUs)",
      "swap_group": "ai_gpu",
      "builds": "AI Workforce",
      "is_default_build_item": "No",
      "price_usd": 1899,
      "price_gbp": 1500,
      "price_kes": 244971,
      "stock_qty": 9,
      "related_add_ons": "SB-PWR-001;SB-STR-001",
      "key_specs": "24GB GDDR6X, 16,384 CUDA Cores, 4th-Gen Tensor Cores, Dual-Axial Flow Cooling",
      "seo_keywords": "NVIDIA GeForce RTX 4090 Founders Edition 24GB VRAM AI compute GPU",
      "image_url": "/assets/products/sb-gpu-001.webp"
    },
    {
      "sku": "SB-STR-001",
      "brand": "Samsung",
      "name": "Samsung 990 PRO 4TB PCIe Gen4 x4 NVMe M.2 SSD (7,450 MB/s)",
      "category": "Core PC Components",
      "subcategory": "Storage (SSDs & Drives)",
      "swap_group": "nvme_storage",
      "builds": "AI Workforce;Content Creator",
      "is_default_build_item": "Yes",
      "price_usd": 319,
      "price_gbp": 252,
      "price_kes": 41151,
      "stock_qty": 45,
      "related_add_ons": "SB-SYS-001;SB-SYS-006",
      "key_specs": "4TB Capacity, 7,450 MB/s Sequential Read, 6,900 MB/s Write, V-NAND 3-bit MLC",
      "seo_keywords": "Samsung 990 PRO 4TB NVMe SSD PCIe 4.0 AI weights 4K footage drive",
      "image_url": "/assets/products/sb-str-001.webp"
    },
    {
      "sku": "SB-RAM-001",
      "brand": "Corsair",
      "name": "Corsair Vengeance DDR5 64GB (2x32GB) 5600MHz Workstation Memory Kit",
      "category": "Core PC Components",
      "subcategory": "Memory (RAM)",
      "swap_group": "ddr5_kit",
      "builds": "AI Workforce",
      "is_default_build_item": "No",
      "price_usd": 219,
      "price_gbp": 173,
      "price_kes": 28251,
      "stock_qty": 34,
      "related_add_ons": "SB-SYS-001",
      "key_specs": "64GB (2x32GB) DDR5, 5600MT/s CL40, Onboard Voltage Regulation, Intel XMP 3.0",
      "seo_keywords": "Corsair Vengeance DDR5 64GB workstation memory kit AI RAM upgrade",
      "image_url": "/assets/products/sb-ram-001.webp"
    },
    {
      "sku": "SB-MON-001",
      "brand": "LG",
      "name": 'LG UltraGear 27GS95QE 27" QHD 240Hz OLED Gaming Monitor (0.03ms, G-Sync)',
      "category": "Monitors & Displays",
      "subcategory": "Gaming Monitors",
      "swap_group": "monitor_display",
      "builds": "Gamer Setup",
      "is_default_build_item": "Yes",
      "price_usd": 699,
      "price_gbp": 552,
      "price_kes": 90171,
      "stock_qty": 20,
      "related_add_ons": "SB-MON-007;SB-CON-004",
      "key_specs": "27-inch QHD 2560x1440 OLED, 240Hz Refresh, 0.03ms GtG, Anti-Glare Low Reflection",
      "seo_keywords": "LG UltraGear 27GS95QE 27 inch 240Hz OLED gaming monitor",
      "image_url": "/assets/products/sb-mon-001.webp"
    },
    {
      "sku": "SB-MON-002",
      "brand": "Samsung",
      "name": 'Samsung Odyssey OLED G8/G9 Series 34" UWQHD 175Hz Curved Ultrawide Monitor',
      "category": "Monitors & Displays",
      "subcategory": "Ultrawide & Curved Productivity Monitors",
      "swap_group": "monitor_display",
      "builds": "Developer's Dream",
      "is_default_build_item": "Yes",
      "price_usd": 899,
      "price_gbp": 710,
      "price_kes": 115971,
      "stock_qty": 16,
      "related_add_ons": "SB-MON-007;SB-CON-001",
      "key_specs": "1800R Curved QD-OLED, 3440x1440 UWQHD, 175Hz Refresh, DisplayHDR True Black 400",
      "seo_keywords": "Samsung Odyssey OLED ultrawide curved monitor developer coding display",
      "image_url": "/assets/products/sb-mon-002.webp"
    },
    {
      "sku": "SB-MON-003",
      "brand": "BenQ",
      "name": 'BenQ DesignVue PD2706U 27" 4K UHD IPS Creator Monitor (95% P3, 90W USB-C)',
      "category": "Monitors & Displays",
      "subcategory": "Color-Accurate & Creator Monitors",
      "swap_group": "monitor_display",
      "builds": "Graphic Designer;Content Creator",
      "is_default_build_item": "Yes",
      "price_usd": 579,
      "price_gbp": 457,
      "price_kes": 74691,
      "stock_qty": 24,
      "related_add_ons": "SB-MON-007;SB-CON-004",
      "key_specs": "27-inch 4K UHD IPS, Pantone Validated Delta E <= 3, 95% DCI-P3, 90W USB-C KVM",
      "seo_keywords": "BenQ PD2706U 27 inch 4K creator monitor Pantone calibrated designer display",
      "image_url": "/assets/products/sb-mon-003.webp"
    },
    {
      "sku": "SB-MON-004",
      "brand": "HP",
      "name": 'HP Series 5 24" FHD IPS Ergonomic Office Monitor (100Hz, Anti-Glare)',
      "category": "Monitors & Displays",
      "subcategory": "Office & Extension Monitors",
      "swap_group": "monitor_display",
      "builds": "Home Office Setup",
      "is_default_build_item": "Yes",
      "price_usd": 169,
      "price_gbp": 134,
      "price_kes": 21801,
      "stock_qty": 48,
      "related_add_ons": "SB-MON-007;SB-CON-002",
      "key_specs": "23.8-inch FHD 1920x1080 IPS, 100Hz Smooth Refresh, 99% sRGB, HP Eye Ease",
      "seo_keywords": "HP Series 5 24 inch FHD IPS office monitor home office display",
      "image_url": "/assets/products/sb-mon-004.webp"
    },
    {
      "sku": "SB-MON-005",
      "brand": "Dell",
      "name": 'Dell UltraSharp U2725QE 27" 4K UHD Thunderbolt 4 Hub Monitor (IPS Black, 140W PD)',
      "category": "Monitors & Displays",
      "subcategory": "Color-Accurate & Creator Monitors",
      "swap_group": "monitor_display",
      "builds": "AI Workforce;Developer's Dream",
      "is_default_build_item": "Yes",
      "price_usd": 699,
      "price_gbp": 552,
      "price_kes": 90171,
      "stock_qty": 21,
      "related_add_ons": "SB-MON-007;SB-CON-004",
      "key_specs": "27-inch 4K IPS Black 3000:1, 120Hz Refresh, Thunderbolt 4 140W PD, Integrated KVM",
      "seo_keywords": "Dell UltraSharp U2725QE 4K Thunderbolt 4 hub workstation monitor",
      "image_url": "/assets/products/sb-mon-005.webp"
    },
    {
      "sku": "SB-MON-006",
      "brand": "Acer",
      "name": 'Acer PM161Q 15.6" Full HD IPS Portable Dual-Display Monitor (USB-C)',
      "category": "Monitors & Displays",
      "subcategory": "Office & Extension Monitors",
      "swap_group": "monitor_display",
      "builds": "Developer's Dream;Home Office Setup",
      "is_default_build_item": "No",
      "price_usd": 169,
      "price_gbp": 134,
      "price_kes": 21801,
      "stock_qty": 30,
      "related_add_ons": "SB-SYS-002;SB-SYS-003;SB-CON-003",
      "key_specs": "15.6-inch 1080p IPS Portable Panel, Single-Cable USB-C + Mini HDMI, Slim Kickstand",
      "seo_keywords": "Acer PM161Q portable USB-C laptop extension monitor travel dual display",
      "image_url": "/assets/products/sb-mon-006.webp"
    },
    {
      "sku": "SB-MON-008",
      "brand": "Acer",
      "name": 'Acer Predator X27U 27" WQHD 240Hz OLED Gaming Monitor (0.03ms, KVM USB-C 90W)',
      "category": "Monitors & Displays",
      "subcategory": "Gaming Monitors",
      "swap_group": "monitor_display",
      "builds": "Gamer Setup",
      "is_default_build_item": "No",
      "price_usd": 649,
      "price_gbp": 513,
      "price_kes": 83721,
      "stock_qty": 14,
      "related_add_ons": "SB-MON-007;SB-SYS-004;SB-SYS-005",
      "key_specs": "27-inch 2560x1440 OLED, 240Hz Refresh, 99% DCI-P3, Built-In KVM + 90W USB-C",
      "seo_keywords": "Acer Predator X27U 27 inch OLED 240Hz gaming monitor",
      "image_url": "/assets/products/sb-mon-008.webp"
    },
    {
      "sku": "SB-MON-007",
      "brand": "Ergotron",
      "name": "Ergotron LX Single Monitor Arm Desk Mount (Aluminum, VESA 75/100)",
      "category": "Monitors & Displays",
      "subcategory": "Monitor Arms & Mounts",
      "swap_group": "monitor_arm",
      "builds": "Graphic Designer;Developer's Dream",
      "is_default_build_item": "No",
      "price_usd": 179,
      "price_gbp": 141,
      "price_kes": 23091,
      "stock_qty": 36,
      "related_add_ons": "SB-MON-001;SB-MON-002;SB-MON-003",
      "key_specs": "Supports Displays up to 34-inch / 25 lbs, Constant Force Lift, 360-Degree Rotation",
      "seo_keywords": "Ergotron LX monitor arm ergonomic VESA desk mount",
      "image_url": "/assets/products/sb-mon-007.webp"
    },
    {
      "sku": "SB-PER-001",
      "brand": "Keychron",
      "name": "Keychron Q1 Pro QMK/VIA Wireless Custom Mechanical Keyboard (CNC Aluminum)",
      "category": "Input & Peripherals",
      "subcategory": "Keyboards",
      "swap_group": "keyboard_input",
      "builds": "Developer's Dream;AI Workforce",
      "is_default_build_item": "Yes",
      "price_usd": 199,
      "price_gbp": 157,
      "price_kes": 25671,
      "stock_qty": 38,
      "related_add_ons": "SB-PER-002;SB-CON-004",
      "key_specs": "75% Full CNC Aluminum Body, Hot-Swappable PCB, QMK/VIA Programmable Knob",
      "seo_keywords": "Keychron Q1 Pro wireless mechanical keyboard programmer keyboard",
      "image_url": "/assets/products/sb-per-001.webp"
    },
    {
      "sku": "SB-PER-002",
      "brand": "Logitech",
      "name": "Logitech MX Master 3S Performance Wireless Mouse (8K DPI, Quiet Clicks, MagSpeed)",
      "category": "Input & Peripherals",
      "subcategory": "Mice & Pointing Devices",
      "swap_group": "mouse_input",
      "builds": "Developer's Dream;Graphic Designer",
      "is_default_build_item": "Yes",
      "price_usd": 99,
      "price_gbp": 78,
      "price_kes": 12771,
      "stock_qty": 54,
      "related_add_ons": "SB-PER-001;SB-SYS-002",
      "key_specs": "8,000 DPI Darkfield Sensor, Electromagnetic MagSpeed Wheel, 3-Device Flow Switch",
      "seo_keywords": "Logitech MX Master 3S wireless ergonomic productivity mouse",
      "image_url": "/assets/products/sb-per-002.webp"
    },
    {
      "sku": "SB-PER-003",
      "brand": "Wooting",
      "name": "Wooting 60HE+ Rapid-Trigger Hall-Effect Gaming Keyboard (8000Hz Polling)",
      "category": "Input & Peripherals",
      "subcategory": "Keyboards",
      "swap_group": "keyboard_input",
      "builds": "Gamer Setup",
      "is_default_build_item": "Yes",
      "price_usd": 189,
      "price_gbp": 149,
      "price_kes": 24381,
      "stock_qty": 26,
      "related_add_ons": "SB-PER-004;SB-MON-001",
      "key_specs": "Lekker Magnetic Hall-Effect Switches, 0.1mm Rapid Trigger Actuation, USB-C Braided",
      "seo_keywords": "Wooting 60HE+ rapid trigger magnetic esports gaming keyboard",
      "image_url": "/assets/products/sb-per-003.webp"
    },
    {
      "sku": "SB-PER-004",
      "brand": "Logitech",
      "name": "Logitech G Pro X Superlight 2 Lightspeed Wireless Gaming Mouse (60g, HERO 2)",
      "category": "Input & Peripherals",
      "subcategory": "Mice & Pointing Devices",
      "swap_group": "mouse_input",
      "builds": "Gamer Setup",
      "is_default_build_item": "Yes",
      "price_usd": 159,
      "price_gbp": 126,
      "price_kes": 20511,
      "stock_qty": 33,
      "related_add_ons": "SB-PER-003;SB-MON-001",
      "key_specs": "60g Ultralight Chassis, HERO 2 44K Sensor, 4KHz Wireless Polling, 95h Battery",
      "seo_keywords": "Logitech G Pro X Superlight 2 wireless esports mouse 60g",
      "image_url": "/assets/products/sb-per-004.webp"
    },
    {
      "sku": "SB-PER-005",
      "brand": "Logitech",
      "name": "Logitech MX Keys S Wireless Illuminated Keyboard & Precision Productivity Combo",
      "category": "Input & Peripherals",
      "subcategory": "Keyboards",
      "swap_group": "keyboard_input",
      "builds": "Home Office Setup",
      "is_default_build_item": "Yes",
      "price_usd": 119,
      "price_gbp": 94,
      "price_kes": 15351,
      "stock_qty": 60,
      "related_add_ons": "SB-SYS-003;SB-MON-004",
      "key_specs": "Low-Profile Scissor Keys, Smart Backlighting, Logi Bolt + Bluetooth Multi-Host",
      "seo_keywords": "Logitech MX Keys S quiet wireless office keyboard home office",
      "image_url": "/assets/products/sb-per-005.webp"
    },
    {
      "sku": "SB-PER-006",
      "brand": "Wacom",
      "name": "Wacom Cintiq 16 Creative Pen Display (Full HD IPS, Pro Pen 2, 8,192 Levels)",
      "category": "Input & Peripherals",
      "subcategory": "Drawing Tablets & Pen Displays",
      "swap_group": "drawing_tablet",
      "builds": "Graphic Designer",
      "is_default_build_item": "Yes",
      "price_usd": 649,
      "price_gbp": 513,
      "price_kes": 83721,
      "stock_qty": 17,
      "related_add_ons": "SB-MON-003;SB-SYS-006",
      "key_specs": "15.6-inch Anti-Glare FHD Display, Wacom Pro Pen 2 (8,192 Pressure Levels), Fold-Out Legs",
      "seo_keywords": "Wacom Cintiq 16 drawing pen display graphic designer tablet",
      "image_url": "/assets/products/sb-per-006.webp"
    },
    {
      "sku": "SB-AUD-001",
      "brand": "Logitech",
      "name": "Logitech Brio 4K Ultra HD Pro Streaming Webcam (HDR, RightLight 3, Windows Hello)",
      "category": "Streaming, Audio & Creator Gear",
      "subcategory": "Webcams & Cameras",
      "swap_group": "creator_webcam",
      "builds": "Content Creator",
      "is_default_build_item": "Yes",
      "price_usd": 169,
      "price_gbp": 134,
      "price_kes": 21801,
      "stock_qty": 29,
      "related_add_ons": "SB-AUD-002;SB-AUD-004",
      "key_specs": "4K Ultra HD 30fps / 1080p 60fps, RightLight 3 HDR, Adjustable FOV 65/78/90-Deg",
      "seo_keywords": "Logitech Brio 4K streaming webcam creator HDR camera",
      "image_url": "/assets/products/sb-aud-001.webp"
    },
    {
      "sku": "SB-AUD-002",
      "brand": "Shure",
      "name": "Shure MV7+ Podcast XLR/USB-C Dynamic Microphone (Auto Level Mode, Real-Time Denoiser)",
      "category": "Streaming, Audio & Creator Gear",
      "subcategory": "Microphones & Audio Interfaces",
      "swap_group": "creator_mic",
      "builds": "Content Creator",
      "is_default_build_item": "Yes",
      "price_usd": 279,
      "price_gbp": 220,
      "price_kes": 35991,
      "stock_qty": 22,
      "related_add_ons": "SB-AUD-001;SB-AUD-003",
      "key_specs": "Dual XLR & USB-C Outputs, Voice Isolation Tech, LED Touch Mute Panel, 5/8-in Thread",
      "seo_keywords": "Shure MV7+ XLR USB-C podcast broadcast microphone",
      "image_url": "/assets/products/sb-aud-002.webp"
    },
    {
      "sku": "SB-AUD-003",
      "brand": "HP",
      "name": "HP HyperX Cloud III Wireless Gaming & Studio Headset (120h Battery, DTS Headphone:X)",
      "category": "Streaming, Audio & Creator Gear",
      "subcategory": "Headsets, Headphones & Speakers",
      "swap_group": "headset_audio",
      "builds": "Gamer Setup;Home Office Setup",
      "is_default_build_item": "Yes",
      "price_usd": 149,
      "price_gbp": 118,
      "price_kes": 19221,
      "stock_qty": 34,
      "related_add_ons": "SB-SYS-003;SB-SYS-004",
      "key_specs": "53mm Angled Drivers, 120-Hour Battery Life, Ultra-Clear 10mm Boom Mic, USB-C Dongle",
      "seo_keywords": "HP HyperX Cloud III wireless headset gaming home office audio",
      "image_url": "/assets/products/sb-aud-003.webp"
    },
    {
      "sku": "SB-AUD-004",
      "brand": "Elgato",
      "name": "Elgato Ring Light Wi-Fi Bi-Color Studio LED Light (2500 Lumens, CRI 96+)",
      "category": "Streaming, Audio & Creator Gear",
      "subcategory": "Lighting",
      "swap_group": "creator_light",
      "builds": "Content Creator",
      "is_default_build_item": "Yes",
      "price_usd": 199,
      "price_gbp": 157,
      "price_kes": 25671,
      "stock_qty": 25,
      "related_add_ons": "SB-AUD-001;SB-AUD-002",
      "key_specs": "2,500 Lumens Edge-Lit Osram LEDs, 2900\u20137000K Bi-Color, Desk Clamp & Ball Mount",
      "seo_keywords": "Elgato Ring Light CRI 96 streaming creator studio LED lighting",
      "image_url": "/assets/products/sb-aud-004.webp"
    },
    {
      "sku": "SB-CON-001",
      "brand": "CalDigit",
      "name": "CalDigit TS4 Thunderbolt 4 Dock (18 Ports, 98W Host Charging, 2.5GbE)",
      "category": "Connectivity, Power & Workspace Accessories",
      "subcategory": "Docking Stations & Hubs",
      "swap_group": "dock_hub",
      "builds": "Developer's Dream",
      "is_default_build_item": "Yes",
      "price_usd": 379,
      "price_gbp": 299,
      "price_kes": 48891,
      "stock_qty": 20,
      "related_add_ons": "SB-SYS-002;SB-MON-002",
      "key_specs": "18 Total Connectivity Ports, 98W PD Single-Cable Charging, 2.5GbE LAN, Dual 4K60",
      "seo_keywords": "CalDigit TS4 Thunderbolt 4 dock 98W charging developer workstation hub",
      "image_url": "/assets/products/sb-con-001.webp"
    },
    {
      "sku": "SB-CON-002",
      "brand": "Anker",
      "name": "Anker 577 Thunderbolt Docking Station (13-in-1, 85W Charging, Dual 4K Display)",
      "category": "Connectivity, Power & Workspace Accessories",
      "subcategory": "Docking Stations & Hubs",
      "swap_group": "dock_hub",
      "builds": "Home Office Setup",
      "is_default_build_item": "Yes",
      "price_usd": 179,
      "price_gbp": 141,
      "price_kes": 23091,
      "stock_qty": 40,
      "related_add_ons": "SB-SYS-003;SB-MON-004",
      "key_specs": "13-in-1 Port Array, 85W Upstream Laptop PD + 18W Phone USB-C, SD 4.0 Reader, GbE",
      "seo_keywords": "Anker 577 13-in-1 Thunderbolt dock home office laptop hub",
      "image_url": "/assets/products/sb-con-002.webp"
    },
    {
      "sku": "SB-CON-003",
      "brand": "Tomtoc",
      "name": 'Tomtoc 360 Protective 16" Laptop Shoulder Sleeve & Accessory Organizer',
      "category": "Connectivity, Power & Workspace Accessories",
      "subcategory": "Laptop Stands, Bags & Ergonomics",
      "swap_group": "laptop_bag",
      "builds": "Home Office Setup;Developer's Dream",
      "is_default_build_item": "No",
      "price_usd": 49,
      "price_gbp": 39,
      "price_kes": 6321,
      "stock_qty": 75,
      "related_add_ons": "SB-SYS-002;SB-SYS-003;SB-SYS-007",
      "key_specs": "CornerArmor Military Protection, Fits 14\u201316-inch Laptops, Spill-Resistant Cordura",
      "seo_keywords": "Tomtoc 360 laptop bag 16 inch padded messenger sleeve",
      "image_url": "/assets/products/sb-con-003.webp"
    },
    {
      "sku": "SB-CON-004",
      "brand": "Wacom",
      "name": "Wacom Pro Pen 2 Active Creative Stylus (8,192 Pressure Levels, Battery-Free)",
      "category": "Connectivity, Power & Workspace Accessories",
      "subcategory": "Laptop Stands, Bags & Ergonomics",
      "swap_group": "stylus_pen",
      "builds": "Graphic Designer",
      "is_default_build_item": "No",
      "price_usd": 79,
      "price_gbp": 62,
      "price_kes": 10191,
      "stock_qty": 44,
      "related_add_ons": "SB-PER-006;SB-SYS-007;SB-MOB-002",
      "key_specs": "8,192 Pressure Sensitivity Levels, 60-Level Tilt Recognition, Protective Case + Nibs",
      "seo_keywords": "Wacom Pro Pen 2 digital stylus pen graphic designer tool",
      "image_url": "/assets/products/sb-con-004.webp"
    },
    {
      "sku": "SB-PWR-001",
      "brand": "APC",
      "name": "APC Back-UPS Pro 1500VA / 900W Pure Sine Wave Battery Backup (BR1500MS2)",
      "category": "Connectivity, Power & Workspace Accessories",
      "subcategory": "Networking & Backup Power",
      "swap_group": "ups_power",
      "builds": "AI Workforce",
      "is_default_build_item": "Yes",
      "price_usd": 319,
      "price_gbp": 252,
      "price_kes": 41151,
      "stock_qty": 19,
      "related_add_ons": "SB-SYS-001",
      "key_specs": "1500VA / 900W Pure Sine Wave, 10 NEMA Outlets, AVR + USB-C & USB-A Charging",
      "seo_keywords": "APC Back-UPS Pro BR1500MS2 1500VA pure sine wave UPS workstation backup",
      "image_url": "/assets/products/sb-pwr-001.webp"
    },
    {
      "sku": "SB-MOB-001",
      "brand": "Apple",
      "name": "Apple iPhone 16 Pro 256GB 5G Smartphone (A18 Pro, Titanium)",
      "category": "Mobile, Tablets & Wearables",
      "subcategory": "Smartphones",
      "swap_group": "mobile_phone",
      "builds": "Mobile Ecosystem (Secondary)",
      "is_default_build_item": "Yes",
      "price_usd": 1099,
      "price_gbp": 868,
      "price_kes": 141771,
      "stock_qty": 25,
      "related_add_ons": "SB-MOB-003;SB-MOB-004;SB-MOB-005",
      "key_specs": "6.3-inch Super Retina XDR 120Hz, A18 Pro Chip, 256GB NVMe, ProRAW Camera System",
      "seo_keywords": "Apple iPhone 16 Pro 256GB 5G smartphone mobile ecosystem",
      "image_url": "/assets/products/sb-mob-001.webp"
    },
    {
      "sku": "SB-MOB-002",
      "brand": "Samsung",
      "name": 'Samsung Galaxy Tab S9 11" 256GB Wi-Fi Tablet (Dynamic AMOLED 2X, S Pen Included)',
      "category": "Mobile, Tablets & Wearables",
      "subcategory": "Tablets & Pads",
      "swap_group": "mobile_tablet",
      "builds": "Mobile Ecosystem (Secondary)",
      "is_default_build_item": "No",
      "price_usd": 799,
      "price_gbp": 631,
      "price_kes": 103071,
      "stock_qty": 18,
      "related_add_ons": "SB-CON-004;SB-MOB-005",
      "key_specs": "11-inch 120Hz AMOLED 2X, Snapdragon 8 Gen 2, IP68 S Pen Included, 256GB Storage",
      "seo_keywords": "Samsung Galaxy Tab S9 11 inch tablet S Pen productivity",
      "image_url": "/assets/products/sb-mob-002.webp"
    },
    {
      "sku": "SB-MOB-003",
      "brand": "Apple",
      "name": "Apple Watch Series 10 GPS + Cellular 46mm Smartwatch (Aluminum)",
      "category": "Mobile, Tablets & Wearables",
      "subcategory": "Smartwatches & Fitness Wearables",
      "swap_group": "mobile_watch",
      "builds": "Mobile Ecosystem (Secondary)",
      "is_default_build_item": "Yes",
      "price_usd": 499,
      "price_gbp": 394,
      "price_kes": 64371,
      "stock_qty": 27,
      "related_add_ons": "SB-MOB-001;SB-MOB-005",
      "key_specs": "Wide-Angle Always-On OLED, GPS + Cellular LTE, ECG & Sleep Tracking, 50m Water-Resistant",
      "seo_keywords": "Apple Watch Series 10 GPS cellular 46mm smartwatch",
      "image_url": "/assets/products/sb-mob-003.webp"
    },
    {
      "sku": "SB-MOB-004",
      "brand": "Apple",
      "name": "Apple MagSafe Protective Silicone Case + Tempered Glass Screen Kit",
      "category": "Mobile, Tablets & Wearables",
      "subcategory": "Cases & Screen Protection",
      "swap_group": "mobile_case",
      "builds": "Mobile Ecosystem (Secondary)",
      "is_default_build_item": "Yes",
      "price_usd": 49,
      "price_gbp": 39,
      "price_kes": 6321,
      "stock_qty": 95,
      "related_add_ons": "SB-MOB-001;SB-MOB-005",
      "key_specs": "Precision MagSafe Alignment Ring, Microfiber Lining, 9H Tempered Glass Alignment Kit",
      "seo_keywords": "Apple MagSafe phone case tempered glass screen protector kit",
      "image_url": "/assets/products/sb-mob-004.webp"
    },
    {
      "sku": "SB-MOB-005",
      "brand": "Apple",
      "name": "Apple AirPods Max Wireless Over-Ear ANC Headphones + 65W Fast Charge Bundle",
      "category": "Mobile, Tablets & Wearables",
      "subcategory": "Mobile Audio & Charging",
      "swap_group": "mobile_power_audio",
      "builds": "Mobile Ecosystem (Secondary)",
      "is_default_build_item": "Yes",
      "price_usd": 549,
      "price_gbp": 434,
      "price_kes": 70821,
      "stock_qty": 24,
      "related_add_ons": "SB-MOB-001;SB-MOB-002;SB-MOB-003",
      "key_specs": "Pro-Level Active Noise Cancellation, Spatial Audio, USB-C Fast Charging + 65W Adapter",
      "seo_keywords": "Apple AirPods Max ANC wireless headphones fast charger bundle",
      "image_url": "/assets/products/sb-mob-005.webp"
    },
    {
      "sku": "SB-MOB-006",
      "brand": "Samsung",
      "name": "Samsung Galaxy S24 Ultra 256GB 5G Smartphone (Titanium, Integrated S Pen)",
      "category": "Mobile, Tablets & Wearables",
      "subcategory": "Smartphones",
      "swap_group": "mobile_phone",
      "builds": "Mobile Ecosystem (Secondary)",
      "is_default_build_item": "No",
      "price_usd": 1199,
      "price_gbp": 947,
      "price_kes": 154671,
      "stock_qty": 19,
      "related_add_ons": "SB-MOB-002;SB-MOB-004;SB-MOB-005",
      "key_specs": "6.8-inch QHD+ AMOLED 120Hz, 200MP Quad Telephoto, Built-In S Pen, Titanium Frame",
      "seo_keywords": "Samsung Galaxy S24 Ultra 256GB 5G smartphone S Pen",
      "image_url": "/assets/products/sb-mob-006.webp"
    }
  ]
};

// server/store/seed.ts
var CURRENT_CATALOG_SEED_VERSION = 2;
var BUNDLED_DATA_DIR = path3.resolve(process.cwd(), "data");
var BUNDLED_DB_PATH = path3.join(BUNDLED_DATA_DIR, "space-builds-db.json");
var SEED_PATH = path3.resolve(
  process.cwd(),
  "public/assets/aistudio/space_builds_test_catalogs_space_builds_test_catalog_981b43a5.json"
);
function slugify(value) {
  return value.toLowerCase().replace(/['"]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
function inferBrand(name) {
  const raw = name.split(" ")[0] || "Space";
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}
function defaultTiers() {
  return [
    { id: "tier-50", minCompletionPercent: 50, discountPercent: 3, label: "Starter Stack (50%+)", isActive: true },
    { id: "tier-60", minCompletionPercent: 60, discountPercent: 5, label: "Pro Momentum (60%+)", isActive: true },
    { id: "tier-80", minCompletionPercent: 80, discountPercent: 7, label: "Studio Ready (80%+)", isActive: true },
    { id: "tier-100", minCompletionPercent: 100, discountPercent: 10, label: "Full Build Mastery (100%)", isActive: true }
  ];
}
function createInitialSeedDatabase() {
  let seed;
  if (fs3.existsSync(SEED_PATH)) {
    const rawJson = fs3.readFileSync(SEED_PATH, "utf-8");
    seed = JSON.parse(rawJson);
  } else {
    seed = SEED_CATALOG;
  }
  const saleOverrides = {
    "SB-SYS-003": { saleUsd: 999, badge: "Storefront Deal -$150" },
    "SB-MON-002": { saleUsd: 799, badge: "Storefront Deal -$100" },
    "SB-PER-001": { saleUsd: 179, badge: "Storefront Deal -$20" },
    "SB-AUD-001": { saleUsd: 149, badge: "Storefront Deal -$20" }
  };
  const products = seed.products.map((item) => {
    const slug = `${item.sku.toLowerCase()}-${slugify(item.name).slice(0, 48)}`;
    const sale = saleOverrides[item.sku];
    const specsList = item.key_specs.split(/,(?!\d{3}\b)/).map((s) => s.trim()).filter(Boolean);
    const related = item.related_add_ons.split(";").map((s) => s.trim()).filter(Boolean);
    const builds2 = item.builds.split(";").map((s) => s.trim()).filter(Boolean);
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
      builds: builds2,
      isDefaultBuildItem: item.is_default_build_item.toLowerCase() === "yes",
      priceUsd: item.price_usd,
      priceGbp: item.price_gbp,
      priceKes: item.price_kes,
      salePriceUsd: sale?.saleUsd,
      saleBadgeText: sale?.badge,
      stockQty: item.stock_qty,
      relatedAddOnSkus: related,
      keySpecs: specsList,
      imageUrl: item.image_url?.trim() || void 0,
      isActive: true,
      seo: {
        title: `${item.name} | Space Builds`,
        description: `${item.name} featuring ${specsList.slice(0, 3).join(", ")}. Compatible with Space Builds custom setups and ready for fast shipping.`,
        keywords: item.seo_keywords,
        canonicalPath: `/products/${slug}`
      },
      geoSummary: `${item.name} sits in ${item.category} (${item.subcategory}) and is engineered for ${builds2.join(", ") || "modern hardware setups"}. Core specifications include ${item.key_specs}.`,
      aeoFaqs: [
        {
          question: `What are the key specs of the ${item.name}?`,
          answer: `${item.name} delivers ${item.key_specs}.`
        },
        {
          question: `Which custom builds pair best with the ${item.name}?`,
          answer: `It integrates directly with ${builds2.join(", ")} and supports same-category inline swapping in the Space Builds configurator.`
        }
      ]
    };
  });
  const builds = [
    {
      id: "build-ai-workforce",
      slug: "ai-workforce",
      name: "AI Workforce",
      personaTag: "Local LLMs, Fine-Tuning & Inference",
      placementTier: "primary_hero",
      displayOrder: 1,
      heroHeadline: "Run Local LLMs & AI Workloads Without Cloud Bottlenecks",
      heroSubcopy: "High-VRAM GPU workstations, 64GB\u2013128GB DDR5 memory, ultra-fast 4TB NVMe storage, and pure sine wave UPS protection\u2014built for AI teams and indie researchers.",
      highlightSpecs: ["24GB+ GPU VRAM", "64GB\u2013128GB DDR5", "4TB PCIe Gen4 NVMe", "1500VA Pure Sine UPS"],
      heroImageKey: "ai-workforce",
      isActive: true,
      slots: [
        {
          id: "ai-slot-core",
          roleLabel: "Core AI Workstation",
          topologyZone: "compute",
          swapGroup: "workstation_desktop",
          allowedSwapGroups: ["workstation_desktop", "creator_system"],
          defaultSku: "SB-SYS-001",
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: true,
          displayOrder: 1
        },
        {
          id: "ai-slot-gpu",
          roleLabel: "Dedicated Compute GPU Add-On",
          topologyZone: "compute",
          swapGroup: "ai_gpu",
          allowedSwapGroups: ["ai_gpu"],
          defaultSku: "SB-GPU-001",
          allowMultiUnit: true,
          maxQty: 2,
          isRequired: false,
          displayOrder: 2
        },
        {
          id: "ai-slot-storage",
          roleLabel: "Model Weights NVMe Storage",
          topologyZone: "compute",
          swapGroup: "nvme_storage",
          allowedSwapGroups: ["nvme_storage"],
          defaultSku: "SB-STR-001",
          allowMultiUnit: true,
          maxQty: 3,
          isRequired: false,
          displayOrder: 3
        },
        {
          id: "ai-slot-ram",
          roleLabel: "Workstation DDR5 Memory Kit",
          topologyZone: "compute",
          swapGroup: "ddr5_kit",
          allowedSwapGroups: ["ddr5_kit"],
          defaultSku: "SB-RAM-001",
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 4
        },
        {
          id: "ai-slot-monitor",
          roleLabel: "Workstation 4K Display",
          topologyZone: "display",
          swapGroup: "monitor_display",
          allowedSwapGroups: ["monitor_display"],
          defaultSku: "SB-MON-005",
          allowMultiUnit: true,
          maxQty: 3,
          isRequired: false,
          displayOrder: 5
        },
        {
          id: "ai-slot-keyboard",
          roleLabel: "Mechanical Keyboard",
          topologyZone: "input",
          swapGroup: "keyboard_input",
          allowedSwapGroups: ["keyboard_input"],
          defaultSku: "SB-PER-001",
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 6
        },
        {
          id: "ai-slot-ups",
          roleLabel: "Training Run UPS Backup",
          topologyZone: "power",
          swapGroup: "ups_power",
          allowedSwapGroups: ["ups_power"],
          defaultSku: "SB-PWR-001",
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 7
        }
      ],
      discountTiers: defaultTiers(),
      seo: {
        title: "AI Workforce Custom Build \u2014 24GB+ VRAM Workstations | Space Builds",
        description: "Configure a local AI workstation with 24GB VRAM GPUs, 4TB NVMe SSDs, 128GB DDR5 RAM, and UPS backup. Earn up to 10% tiered bundle savings.",
        keywords: "AI workforce PC, local LLM workstation, 24GB VRAM GPU, AI training desktop",
        canonicalPath: "/builds/ai-workforce"
      },
      geoSummary: "The Space Builds AI Workforce setup solves VRAM bottlenecks for local 14B\u201370B LLM inference, RAG pipelines, and LoRA fine-tuning by pairing 24GB VRAM compute, 4TB NVMe storage, and pure sine wave power backup.",
      aeoFaqs: [
        {
          question: "Why does the AI Workforce build prioritize 24GB+ VRAM and 4TB NVMe?",
          answer: "Open-weight LLMs and diffusion checkpoints must fit cleanly inside GPU VRAM for fast token generation, while 4TB PCIe 4.0 NVMe SSDs store large 40GB\u2013150GB model files without constant swapping."
        },
        {
          question: "Can I add a second GPU or extra NVMe SSDs to the AI Workforce build?",
          answer: "Yes, you can adjust quantities on the GPU and NVMe storage slots inside the configurator, and extra items count directly toward your tiered bundle discount."
        }
      ]
    },
    {
      id: "build-developers-dream",
      slug: "developers-dream",
      name: "Developer's Dream",
      personaTag: "Software Engineering, Docker & Multi-Screen Flow",
      placementTier: "primary_hero",
      displayOrder: 2,
      heroHeadline: "Code, Compile & Multitask Across Crisp Multi-Screen Real Estate",
      heroSubcopy: '64GB mobile workstation performance paired with a 34" curved ultrawide (or triple-screen extender), 100W Thunderbolt 4 docking, hot-swap mechanical keyboard, and ergonomic mouse.',
      highlightSpecs: ["64GB RAM \xB7 1TB NVMe", '34" UWQHD or Multi-Screen', "100W Thunderbolt 4 Dock", "Hot-Swap Mechanical"],
      heroImageKey: "developers-dream",
      isActive: true,
      slots: [
        {
          id: "dev-slot-laptop",
          roleLabel: "Developer Laptop",
          topologyZone: "compute",
          swapGroup: "developer_laptop",
          allowedSwapGroups: ["developer_laptop", "creator_system"],
          defaultSku: "SB-SYS-002",
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: true,
          displayOrder: 1
        },
        {
          id: "dev-slot-monitor",
          roleLabel: "Primary / Multi-Screen Monitor",
          topologyZone: "display",
          swapGroup: "monitor_display",
          allowedSwapGroups: ["monitor_display"],
          defaultSku: "SB-MON-002",
          allowMultiUnit: true,
          maxQty: 4,
          isRequired: false,
          displayOrder: 2
        },
        {
          id: "dev-slot-arm",
          roleLabel: "Ergonomic Monitor Arm",
          topologyZone: "display",
          swapGroup: "monitor_arm",
          allowedSwapGroups: ["monitor_arm"],
          defaultSku: "SB-MON-007",
          allowMultiUnit: true,
          maxQty: 3,
          isRequired: false,
          displayOrder: 3
        },
        {
          id: "dev-slot-dock",
          roleLabel: "Thunderbolt 4 Docking Station",
          topologyZone: "power",
          swapGroup: "dock_hub",
          allowedSwapGroups: ["dock_hub"],
          defaultSku: "SB-CON-001",
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 4
        },
        {
          id: "dev-slot-keyboard",
          roleLabel: "Developer Mechanical Keyboard",
          topologyZone: "input",
          swapGroup: "keyboard_input",
          allowedSwapGroups: ["keyboard_input"],
          defaultSku: "SB-PER-001",
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 5
        },
        {
          id: "dev-slot-mouse",
          roleLabel: "Precision Productivity Mouse",
          topologyZone: "input",
          swapGroup: "mouse_input",
          allowedSwapGroups: ["mouse_input"],
          defaultSku: "SB-PER-002",
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 6
        },
        {
          id: "dev-slot-bag",
          roleLabel: "Commute Sleeve / Messenger Bag",
          topologyZone: "power",
          swapGroup: "laptop_bag",
          allowedSwapGroups: ["laptop_bag"],
          defaultSku: "SB-CON-003",
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 7
        }
      ],
      discountTiers: defaultTiers(),
      seo: {
        title: "Developer's Dream Setup \u2014 Curved Ultrawide & 64GB Laptop | Space Builds",
        description: 'Build a software engineering workstation with 64GB RAM, 34" curved ultrawide or triple-screen extender, Thunderbolt 4 dock, and mechanical keyboard.',
        keywords: "developer setup, 34 inch ultrawide monitor, Thunderbolt 4 dock, 64GB developer laptop",
        canonicalPath: "/builds/developers-dream"
      },
      geoSummary: "Space Builds Developer's Dream combines 64GB RAM for Docker/VMs with instant display swapping between 34-inch curved ultrawide, 27-inch dual 4K screens, or portable 3-screen laptop extenders over a 100W Thunderbolt 4 dock.",
      aeoFaqs: [
        {
          question: "Can I swap the 34-inch curved monitor in Developer's Dream for 27-inch monitors?",
          answer: "Yes. Click Swap on the Monitor slot to switch inline to the Dell UltraSharp 27-inch 4K monitor, the HP Series 5 24-inch office screen, or the Acer PM161Q portable USB-C extender, and increase quantity to 2 or 3."
        },
        {
          question: "Does the CalDigit TS4 dock charge high-power developer laptops?",
          answer: "Yes, the CalDigit TS4 delivers up to 98W Power Delivery alongside dual display output and 2.5GbE wired networking over a single Thunderbolt 4 cable."
        }
      ]
    },
    {
      id: "build-home-office-setup",
      slug: "home-office-setup",
      name: "Home Office Setup",
      personaTag: "Dependable Remote Work & Ergonomics",
      placementTier: "primary_hero",
      displayOrder: 3,
      heroHeadline: "Right-Sized Remote Productivity Without Paying for Overkill Specs",
      heroSubcopy: 'A reliable 16GB business ultrabook paired with an ergonomic 24" IPS extension screen, quiet wireless keyboard & mouse combo, aluminum stand hub, and crisp call headset.',
      highlightSpecs: ["16GB Business Ultrabook", '24" Ergonomic IPS Screen', "Whisper Wireless Combo", "ANC Call Headset"],
      heroImageKey: "home-office-setup",
      isActive: true,
      slots: [
        {
          id: "office-slot-laptop",
          roleLabel: "Business Ultrabook",
          topologyZone: "compute",
          swapGroup: "office_laptop",
          allowedSwapGroups: ["office_laptop", "developer_laptop"],
          defaultSku: "SB-SYS-003",
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: true,
          displayOrder: 1
        },
        {
          id: "office-slot-monitor",
          roleLabel: "Extension Screen",
          topologyZone: "display",
          swapGroup: "monitor_display",
          allowedSwapGroups: ["monitor_display"],
          defaultSku: "SB-MON-004",
          allowMultiUnit: true,
          maxQty: 2,
          isRequired: false,
          displayOrder: 2
        },
        {
          id: "office-slot-input",
          roleLabel: "Quiet Keyboard & Mouse Combo",
          topologyZone: "input",
          swapGroup: "keyboard_input",
          allowedSwapGroups: ["keyboard_input"],
          defaultSku: "SB-PER-005",
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 3
        },
        {
          id: "office-slot-hub",
          roleLabel: "USB-C Hub & Laptop Riser",
          topologyZone: "power",
          swapGroup: "dock_hub",
          allowedSwapGroups: ["dock_hub"],
          defaultSku: "SB-CON-002",
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 4
        },
        {
          id: "office-slot-headset",
          roleLabel: "Wireless Meeting Headset",
          topologyZone: "studio",
          swapGroup: "headset_audio",
          allowedSwapGroups: ["headset_audio"],
          defaultSku: "SB-AUD-003",
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 5
        },
        {
          id: "office-slot-bag",
          roleLabel: "Travel & Commute Bag",
          topologyZone: "power",
          swapGroup: "laptop_bag",
          allowedSwapGroups: ["laptop_bag"],
          defaultSku: "SB-CON-003",
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 6
        }
      ],
      discountTiers: defaultTiers(),
      seo: {
        title: "Home Office Setup \u2014 Business Laptop & Extension Monitor | Space Builds",
        description: 'Complete home office setup with a 16GB business ultrabook, ergonomic 24" IPS extension screen, quiet keyboard/mouse, USB-C hub stand, and wireless headset.',
        keywords: "home office laptop setup, extension monitor, ergonomic desk bundle, remote work PC",
        canonicalPath: "/builds/home-office-setup"
      },
      geoSummary: "Designed for remote professionals who want dependable 16GB business performance, one ergonomic extension monitor, quiet input gear, and clear video-call audio without overpaying for gaming GPUs.",
      aeoFaqs: [
        {
          question: "Is the Home Office Setup overpowered or priced for normal office work?",
          answer: "It is right-sized for spreadsheets, video meetings, cloud apps, and multi-tab browsing with 16GB RAM, a 512GB NVMe SSD, and an ergonomic 24-inch IPS monitor."
        }
      ]
    },
    {
      id: "build-gamer-setup",
      slug: "gamer-setup",
      name: "Gamer Setup",
      personaTag: "High-FPS Competitive & AAA Rig",
      placementTier: "primary_hero",
      displayOrder: 4,
      heroHeadline: "Zero-Compromise Frame Rates, 240Hz Clarity & Hall-Effect Precision",
      heroSubcopy: 'RTX 4080 Super desktop power (or 240Hz gaming laptop), 27" QHD 240Hz display, rapid-trigger Hall-effect keyboard, 54g esports mouse, and low-latency wireless audio.',
      highlightSpecs: ["RTX 4080 Super \xB7 7800X3D", '27" QHD 240Hz 1ms', "8000Hz Hall-Effect Board", "54g Esports Mouse"],
      heroImageKey: "gamer-setup",
      isActive: true,
      slots: [
        {
          id: "gamer-slot-system",
          roleLabel: "Gaming Desktop / Laptop",
          topologyZone: "compute",
          swapGroup: "gaming_system",
          allowedSwapGroups: ["gaming_system"],
          defaultSku: "SB-SYS-004",
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: true,
          displayOrder: 1
        },
        {
          id: "gamer-slot-monitor",
          roleLabel: "High-Refresh Gaming Display",
          topologyZone: "display",
          swapGroup: "monitor_display",
          allowedSwapGroups: ["monitor_display"],
          defaultSku: "SB-MON-001",
          allowMultiUnit: true,
          maxQty: 3,
          isRequired: false,
          displayOrder: 2
        },
        {
          id: "gamer-slot-keyboard",
          roleLabel: "Rapid-Trigger Gaming Keyboard",
          topologyZone: "input",
          swapGroup: "keyboard_input",
          allowedSwapGroups: ["keyboard_input"],
          defaultSku: "SB-PER-003",
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 3
        },
        {
          id: "gamer-slot-mouse",
          roleLabel: "Ultralight Esports Mouse",
          topologyZone: "input",
          swapGroup: "mouse_input",
          allowedSwapGroups: ["mouse_input"],
          defaultSku: "SB-PER-004",
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 4
        },
        {
          id: "gamer-slot-headset",
          roleLabel: "Low-Latency Wireless Headset",
          topologyZone: "studio",
          swapGroup: "headset_audio",
          allowedSwapGroups: ["headset_audio"],
          defaultSku: "SB-AUD-003",
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 5
        }
      ],
      discountTiers: defaultTiers(),
      seo: {
        title: "Gamer Setup \u2014 RTX 4080 Super PC, 240Hz Monitor & Hall-Effect Gear | Space Builds",
        description: "Configure a flagship gaming setup with RTX 4080 Super rig or 240Hz laptop, QHD 240Hz monitor, rapid-trigger keyboard, 54g esports mouse, and wireless headset.",
        keywords: "high FPS gaming PC setup, 240Hz QHD monitor, Hall effect keyboard, esports mouse",
        canonicalPath: "/builds/gamer-setup"
      },
      geoSummary: "The Space Builds Gamer Setup pairs high-TGP RTX graphics and X3D CPU gaming speed with 240Hz motion clarity, rapid-trigger magnetic switches, and a 54g ultralight wireless esports mouse.",
      aeoFaqs: [
        {
          question: "Can I switch the Gamer Setup from a desktop rig to a gaming laptop?",
          answer: "Yes. Use the inline Swap control on the Gaming System slot to switch between the Acer Predator Orion 5000 Desktop, Acer Predator Helios 16, and HP OMEN 16 Transcend Gaming Laptop."
        }
      ]
    },
    {
      id: "build-graphic-designer",
      slug: "graphic-designer",
      name: "Graphic Designer",
      personaTag: "Color-Calibrated Print & Digital Studio",
      placementTier: "primary_hero",
      displayOrder: 5,
      heroHeadline: "Factory-Calibrated Color Precision for Brand, Print & Vector Work",
      heroSubcopy: 'Delta E < 2 4K IPS display (99% Adobe RGB & 98% DCI-P3) expandable to 2\u20133 screens, laminated 16" pen display tablet, 64GB studio tower or creator laptop, and precision stylus.',
      highlightSpecs: ["Delta E < 2 \xB7 99% Adobe RGB", "Expandable 2\u20133 Screens", '16" Laminated Pen Display', "64GB Creative RAM"],
      heroImageKey: "graphic-designer",
      isActive: true,
      slots: [
        {
          id: "design-slot-system",
          roleLabel: "Creative Workstation / Laptop",
          topologyZone: "compute",
          swapGroup: "creator_system",
          allowedSwapGroups: ["creator_system"],
          defaultSku: "SB-SYS-006",
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: true,
          displayOrder: 1
        },
        {
          id: "design-slot-monitor",
          roleLabel: "Color-Calibrated 4K Display(s)",
          topologyZone: "display",
          swapGroup: "monitor_display",
          allowedSwapGroups: ["monitor_display"],
          defaultSku: "SB-MON-003",
          allowMultiUnit: true,
          maxQty: 3,
          isRequired: false,
          displayOrder: 2
        },
        {
          id: "design-slot-arm",
          roleLabel: "Multi-Monitor Desk Arm",
          topologyZone: "display",
          swapGroup: "monitor_arm",
          allowedSwapGroups: ["monitor_arm"],
          defaultSku: "SB-MON-007",
          allowMultiUnit: true,
          maxQty: 3,
          isRequired: false,
          displayOrder: 3
        },
        {
          id: "design-slot-tablet",
          roleLabel: "Pen Display Drawing Tablet",
          topologyZone: "input",
          swapGroup: "drawing_tablet",
          allowedSwapGroups: ["drawing_tablet"],
          defaultSku: "SB-PER-006",
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 4
        },
        {
          id: "design-slot-mouse",
          roleLabel: "Precision Scroll Mouse",
          topologyZone: "input",
          swapGroup: "mouse_input",
          allowedSwapGroups: ["mouse_input"],
          defaultSku: "SB-PER-002",
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 5
        },
        {
          id: "design-slot-stylus",
          roleLabel: "Portable Active Stylus Pen",
          topologyZone: "input",
          swapGroup: "stylus_pen",
          allowedSwapGroups: ["stylus_pen"],
          defaultSku: "SB-CON-004",
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 6
        }
      ],
      discountTiers: defaultTiers(),
      seo: {
        title: "Graphic Designer Build \u2014 99% Adobe RGB 4K Monitors & Pen Display | Space Builds",
        description: "Configure a graphic design studio with Delta E < 2 4K monitors (add 2 or 3 screens seamlessly), laminated pen display tablet, and 64GB workstation power.",
        keywords: "graphic designer PC setup, Delta E < 2 4K monitor, Adobe RGB monitor, drawing tablet",
        canonicalPath: "/builds/graphic-designer"
      },
      geoSummary: "Built for brand, print, and UI/UX designers requiring Delta E < 2 factory calibration, 99% Adobe RGB + 98% DCI-P3 coverage, laminated pen display accuracy, and effortless multi-monitor scaling up to 3 displays.",
      aeoFaqs: [
        {
          question: "Can a Graphic Designer add a second or third monitor to this build?",
          answer: "Yes. Use the quantity stepper on the Color-Calibrated 4K Display slot to scale smoothly from 1 to 2 or 3 matched displays\u2014without cluttering the layout\u2014and every added screen counts toward bundle pricing."
        }
      ]
    },
    {
      id: "build-content-creator",
      slug: "content-creator",
      name: "Content Creator",
      personaTag: "4K Video Editing, Podcasting & Live Streaming",
      placementTier: "primary_hero",
      displayOrder: 6,
      heroHeadline: "Studio-Grade 4K Editing, Broadcast Voice Clarity & Flattering Light",
      heroSubcopy: "Hardware-encoded 4K editing tower or laptop, color-accurate monitor, 4K 60fps autofocus webcam, XLR/USB dynamic microphone with boom arm, and bi-color CRI 96+ LED lighting.",
      highlightSpecs: ["64GB Creator Rig \xB7 4TB Scratch", "4K 60fps HDR Webcam", "XLR/USB Mic + Boom Arm", "CRI 96+ Bi-Color Light"],
      heroImageKey: "content-creator",
      isActive: true,
      slots: [
        {
          id: "creator-slot-system",
          roleLabel: "Editing & Streaming Machine",
          topologyZone: "compute",
          swapGroup: "creator_system",
          allowedSwapGroups: ["creator_system"],
          defaultSku: "SB-SYS-006",
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: true,
          displayOrder: 1
        },
        {
          id: "creator-slot-monitor",
          roleLabel: "Color-Accurate Editing Display",
          topologyZone: "display",
          swapGroup: "monitor_display",
          allowedSwapGroups: ["monitor_display"],
          defaultSku: "SB-MON-003",
          allowMultiUnit: true,
          maxQty: 3,
          isRequired: false,
          displayOrder: 2
        },
        {
          id: "creator-slot-webcam",
          roleLabel: "4K Streaming Webcam",
          topologyZone: "studio",
          swapGroup: "creator_webcam",
          allowedSwapGroups: ["creator_webcam"],
          defaultSku: "SB-AUD-001",
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 3
        },
        {
          id: "creator-slot-mic",
          roleLabel: "Broadcast Mic + Boom Arm",
          topologyZone: "studio",
          swapGroup: "creator_mic",
          allowedSwapGroups: ["creator_mic"],
          defaultSku: "SB-AUD-002",
          allowMultiUnit: false,
          maxQty: 2,
          isRequired: false,
          displayOrder: 4
        },
        {
          id: "creator-slot-light",
          roleLabel: "Bi-Color Ring & Key Light",
          topologyZone: "studio",
          swapGroup: "creator_light",
          allowedSwapGroups: ["creator_light"],
          defaultSku: "SB-AUD-004",
          allowMultiUnit: true,
          maxQty: 2,
          isRequired: false,
          displayOrder: 5
        },
        {
          id: "creator-slot-storage",
          roleLabel: "4TB 4K Footage NVMe Drive",
          topologyZone: "compute",
          swapGroup: "nvme_storage",
          allowedSwapGroups: ["nvme_storage"],
          defaultSku: "SB-STR-001",
          allowMultiUnit: true,
          maxQty: 2,
          isRequired: false,
          displayOrder: 6
        }
      ],
      discountTiers: defaultTiers(),
      seo: {
        title: "Content Creator Build \u2014 4K Webcam, Broadcast Mic, Lighting & Editing PC | Space Builds",
        description: "All-in-one YouTube, Twitch, and podcast creator studio featuring a 64GB editing PC, 4K display, 4K60 webcam, XLR/USB mic with boom arm, and CRI 96+ LED lighting.",
        keywords: "content creator setup, 4K streaming webcam, XLR USB microphone boom arm, ring light kit",
        canonicalPath: "/builds/content-creator"
      },
      geoSummary: "A turnkey studio bundle prioritizing broadcast voice quality, CRI 96+ diffused lighting, 4K60 HDR capture, and 4TB NVMe scratch storage for rapid 4K timeline editing and streaming.",
      aeoFaqs: [
        {
          question: "What creator accessories are included in the Content Creator build?",
          answer: "It bundles a 4K60 HDR webcam, dual XLR/USB broadcast microphone with boom arm, CRI 96+ bi-color LED ring/key light, 4TB NVMe storage, and a color-accurate 4K monitor."
        }
      ]
    },
    {
      id: "build-mobile-ecosystem",
      slug: "mobile-ecosystem",
      name: "Mobile & Phone Ecosystem",
      personaTag: "Connected Phone, Watch, Tablet & Protection",
      placementTier: "secondary",
      displayOrder: 7,
      heroHeadline: "Complete Your Phone with Matched Protection, Watch, Tablet & Fast Power",
      heroSubcopy: 'Secondary ecosystem bundle pairing a 5G flagship smartphone with a protective magnetic case + glass kit, cellular smartwatch, 11" productivity tablet, and 65W GaN charger + ANC earbuds.',
      highlightSpecs: ["256GB 5G Pro Phone", "Protective Case + 2x Glass", "GPS/Cellular Watch", "65W GaN + ANC Earbuds"],
      heroImageKey: "mobile-ecosystem",
      isActive: true,
      slots: [
        {
          id: "mob-slot-phone",
          roleLabel: "5G Smartphone",
          topologyZone: "compute",
          swapGroup: "mobile_phone",
          allowedSwapGroups: ["mobile_phone"],
          defaultSku: "SB-MOB-001",
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: true,
          displayOrder: 1
        },
        {
          id: "mob-slot-case",
          roleLabel: "Protective Case + Tempered Glass",
          topologyZone: "power",
          swapGroup: "mobile_case",
          allowedSwapGroups: ["mobile_case"],
          defaultSku: "SB-MOB-004",
          allowMultiUnit: false,
          maxQty: 2,
          isRequired: false,
          displayOrder: 2
        },
        {
          id: "mob-slot-watch",
          roleLabel: "Ecosystem Smartwatch",
          topologyZone: "input",
          swapGroup: "mobile_watch",
          allowedSwapGroups: ["mobile_watch"],
          defaultSku: "SB-MOB-003",
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 3
        },
        {
          id: "mob-slot-power",
          roleLabel: "65W GaN Charger + ANC Earbuds",
          topologyZone: "studio",
          swapGroup: "mobile_power_audio",
          allowedSwapGroups: ["mobile_power_audio"],
          defaultSku: "SB-MOB-005",
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 4
        },
        {
          id: "mob-slot-tablet",
          roleLabel: 'Companion 11" Tablet / Pad',
          topologyZone: "display",
          swapGroup: "mobile_tablet",
          allowedSwapGroups: ["mobile_tablet"],
          defaultSku: "SB-MOB-002",
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: false,
          displayOrder: 5
        }
      ],
      discountTiers: defaultTiers(),
      seo: {
        title: "Mobile & Phone Ecosystem Bundle \u2014 Smartphone, Case, Smartwatch & Buds | Space Builds",
        description: "Bundle a 5G smartphone with a matching protective case, cellular smartwatch, 11-inch tablet, and 65W GaN charger + ANC earbuds.",
        keywords: "smartphone bundle, phone case and smartwatch bundle, mobile ecosystem",
        canonicalPath: "/builds/mobile-ecosystem"
      },
      geoSummary: "A secondary mobile companion bundle helping phone buyers attach matched protective cases, wearables, tablets, and GaN charging gear in one discounted checkout.",
      aeoFaqs: [
        {
          question: "Why is Mobile & Phone Ecosystem placed below the primary PC hero?",
          answer: "Space Builds prioritizes PCs, workstations, and creator setups in the main hero while keeping mobile accessory cross-sell accessible as a secondary bundle."
        }
      ]
    }
  ];
  const themes = [
    {
      themeKey: "orbital-command",
      displayName: "Orbital Command",
      visualCharacter: "Crisp dark-slate & high-contrast light surfaces, fine technical grid lines, high-clarity CTAs",
      heroStyle: "Split hero with featured bundle spotlight + quick tabs & instant configurator CTAs",
      bestFit: "Default flagship look\u2014balanced for conversion, speed, and technical credibility",
      isDefault: true,
      isActive: true
    },
    {
      themeKey: "studio-minimalist",
      displayName: "Studio Minimalist",
      visualCharacter: "Bright daylight alabaster surfaces, generous whitespace, editorial typography, hairline dividers",
      heroStyle: "Clean horizontal hero showcase with card-based collection selectors and calm spec summaries",
      bestFit: "Shoppers preferring a calm, gallery-style editorial storefront feel",
      isDefault: false,
      isActive: false
    },
    {
      themeKey: "esports-rig-lab",
      displayName: "Esports & Rig Lab",
      visualCharacter: "High-energy dark mode, crisp angled structure, bold performance callouts",
      heroStyle: "High-impact dark hero spotlighting flagship bundles and featured editions",
      bestFit: "High-contrast performance-enthusiast storefronts",
      isDefault: false,
      isActive: false
    },
    {
      themeKey: "modular-blueprint",
      displayName: "Modular Grid / Blueprint",
      visualCharacter: "Technical schematic aesthetic with structured modular tiles, clear slot numbering, and spec blocks",
      heroStyle: "Bento-style hero tiles mapping directly to each bundle configurator",
      bestFit: "Power users, technical buyers, and modular kit shoppers",
      isDefault: false,
      isActive: false
    },
    {
      themeKey: "warm-creator",
      displayName: "Warm Creator & Workspace",
      visualCharacter: "Warm neutral tones, inviting studio framing, soft elevation cards",
      heroStyle: "Lifestyle-led hero pairing curated collections with direct bundle entry",
      bestFit: "Design-forward studios, creators, and boutique specialty stores",
      isDefault: false,
      isActive: false
    },
    {
      themeKey: "mobile-express",
      displayName: "Compact Mobile-First Express",
      visualCharacter: "Ultra-streamlined, thumb-friendly vertical flow, compact summary strips, fast-scan cards",
      heroStyle: "Focused single-column hero switcher with prominent instant CTAs and sticky tier bar",
      bestFit: "High-mobile-traffic storefronts prioritizing rapid thumb checkout",
      isDefault: false,
      isActive: false
    }
  ];
  const brandColors = buildValidatedColorScheme({
    primaryHex: "#0369A1",
    accentHex: "#0EA5E9",
    surfaceTintHex: "#F0F9FF"
  });
  const storeProfile = {
    storeName: "Space Builds",
    tagline: "Precision Custom PCs, Workstations & Electronics",
    aboutText: "Space Builds curates high-trust computing setups for AI engineers, developers, home offices, gamers, graphic designers, and content creators\u2014backed by transparent bundle savings.",
    country: "United States",
    city: "Austin, TX",
    physicalAddress: "410 Congress Ave, Suite 300, Austin, TX 78701",
    supportEmail: "support@spacebuilds.shop",
    supportPhone: "+1 (512) 555-0194",
    baseCurrency: "USD",
    discountPrecedence: "stack_both"
  };
  const currencies = [
    {
      code: "USD",
      symbol: "$",
      label: "US Dollar",
      exchangeRateFromUsd: 1,
      regionHints: ["US", "CA", "en-US"],
      isActive: true
    },
    {
      code: "GBP",
      symbol: "\xA3",
      label: "British Pound",
      exchangeRateFromUsd: 0.79,
      regionHints: ["GB", "UK", "en-GB"],
      isActive: true
    },
    {
      code: "KES",
      symbol: "KES ",
      label: "Kenyan Shilling",
      exchangeRateFromUsd: 129,
      regionHints: ["KE", "en-KE", "sw-KE"],
      isActive: true
    }
  ];
  const socialAccounts = [
    { id: "soc-tiktok", platform: "tiktok", label: "TikTok", handleOrUrl: "", isConfirmed: false, displayOrder: 1 },
    { id: "soc-instagram", platform: "instagram", label: "Instagram", handleOrUrl: "", isConfirmed: false, displayOrder: 2 },
    { id: "soc-youtube", platform: "youtube", label: "YouTube", handleOrUrl: "", isConfirmed: false, displayOrder: 3 },
    { id: "soc-facebook", platform: "facebook", label: "Facebook", handleOrUrl: "", isConfirmed: false, displayOrder: 4 },
    { id: "soc-x", platform: "x", label: "X / Twitter", handleOrUrl: "", isConfirmed: false, displayOrder: 5 },
    { id: "soc-linkedin", platform: "linkedin", label: "LinkedIn", handleOrUrl: "", isConfirmed: false, displayOrder: 6 }
  ];
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const legalDocuments = [
    {
      slug: "return-policy",
      title: "Return & Warranty Policy",
      isFinalized: false,
      updatedAt: nowIso,
      content: `# Return & Warranty Policy (Template Foundation)

> **Template Notice:** Customize return windows, restocking terms, and local consumer compliance details in Admin \u2192 Store Setup before launching live.

## 1. 30-Day Hardware Return Window
Unopened hardware and undamaged custom build components may be returned within 30 days of delivery. Custom bundle tier discounts adjust proportionally if partial items from a discounted build are returned.

## 2. Defective or Dead-on-Arrival (DOA) Units
Report shipping damage or hardware defects within 7 days of delivery for priority replacement or full refund without restocking fees.

## 3. Manufacturer Warranties
All workstations, laptops, GPUs, monitors, and peripherals carry full original manufacturer warranties alongside store support.`
    },
    {
      slug: "privacy-policy",
      title: "Privacy Policy",
      isFinalized: false,
      updatedAt: nowIso,
      content: `# Privacy Policy (Template Foundation)

> **Template Notice:** Update your legal entity name, data protection contact, and regional privacy disclosures (GDPR/CCPA/Kenya DPA) before launch.

## 1. Information We Collect
We collect account details, shipping addresses, saved build drafts, and order tracking records solely to fulfill orders, calculate regional currency pricing, and run optional referral attribution.

## 2. Analytics & Marketing Pixels
Optional Search Console, GA4, Meta, TikTok, or Google Ads tags run only when configured by the store administrator.`
    },
    {
      slug: "terms",
      title: "Terms & Conditions",
      isFinalized: false,
      updatedAt: nowIso,
      content: `# Terms of Service (Template Foundation)

> **Template Notice:** Review and finalize governing law, shipping liability, and referral program payout terms before accepting live orders.

## 1. Custom Build Integrity & Pricing
Tiered bundle discounts apply automatically to eligible same-category build configurations and extra accessories added inside a build flow.

## 2. Referral Program Rules
Referral commissions follow the store's active open-book commission rules and clear after the applicable return holding window.`
    }
  ];
  const analytics = {
    googleSearchConsoleMeta: "",
    bingSearchConsoleMeta: "",
    ga4MeasurementId: "",
    metaPixelId: "",
    tiktokPixelId: "",
    googleAdsId: ""
  };
  const referralRules = {
    isEnabled: true,
    commissionModel: "percentage",
    baseRatePercent: 5,
    flatBonusUsd: 25,
    tieredBonusNotes: "Open-book rule: 5% commission on referred orders after the 14-day return window; editable anytime by admin.",
    eligibleScope: "all_orders",
    attributionWindowDays: 30,
    returnHoldDays: 14,
    minPayoutUsd: 50
  };
  const adminGuide = [
    {
      id: "guide-1",
      slug: "getting-started",
      section: "1. Quick Start",
      title: "First-Run Setup Checklist for Template Buyers",
      summary: "Everything you need to configure before going live with Space Builds.",
      steps: [
        "Claim your Admin password on first visit (or set ADMIN_PASSCODE in server environment secrets).",
        "Open Store Setup to enter your business location, physical address, support email/phone, and About description.",
        "Confirm your active currencies (USD, GBP, KES) and review Legal & Return Policy templates.",
        "Keep Orbital Command active or switch between the 6 design themes and set your Brand Hex Colors."
      ]
    },
    {
      id: "guide-2",
      slug: "themes-and-colors",
      section: "2. Appearance",
      title: "Switching the 6 Design Themes & Hex Colors",
      summary: "How single-active theme switching and safe hex color skinning work.",
      steps: [
        "Go to Admin \u2192 Themes & Hex Colors. Orbital Command is active by default.",
        "Clicking Activate on any of the 6 patterns automatically deactivates the previous theme so styles never clash.",
        "Enter valid 6-digit hex codes (#RRGGBB) for Primary, Accent, and Surface Tint\u2014contrast text updates automatically for WCAG accessibility."
      ]
    },
    {
      id: "guide-3",
      slug: "custom-builds-swaps",
      section: "3. Custom Builds",
      title: "Managing Hero Builds, Strict Swap Pools & Tiered Discounts",
      summary: "Configure Primary Hero vs. Secondary placement, category-locked swaps, and completion tiers.",
      steps: [
        "Set placement to Primary Hero for your flagship 6 builds or Secondary for accessory bundles like Mobile Ecosystem.",
        "Assign each slot a strict Swap Group (e.g. monitor_display). Shoppers can only swap monitors for monitors\u2014never a desktop for a keyboard.",
        "Enable Multi-Unit on display/accessory slots so shoppers can add 2\u20133 monitors without cluttering the UI.",
        "Configure Tiered Bundle Discounts (e.g. 50% \u2192 3%, 60% \u2192 5%, 100% \u2192 10%) separately from regular storefront sales."
      ]
    },
    {
      id: "guide-4",
      slug: "catalog-and-cross-sells",
      section: "4. Catalog",
      title: "Products, Storefront Sales & Related Add-On Pairings",
      summary: "Increase Average Order Value by pairing standalone items with accessories.",
      steps: [
        "Use Admin \u2192 Catalog to add products, set USD/GBP/KES pricing, and attach optional Storefront Sale discounts.",
        "Link Related Add-On SKUs (e.g., pairing a laptop with a 3-screen extender, mouse, bag, and stylus) so every product page drives cross-sells."
      ]
    },
    {
      id: "guide-5",
      slug: "seo-geo-aeo",
      section: "5. SEO, GEO & AEO",
      title: "Optimizing Builds & Products for Search & AI Discovery",
      summary: "Edit server-driven SEO titles, GEO summaries, and AEO FAQ blocks.",
      steps: [
        "Open any build or product editor to customize SEO Title, Meta Description, and Keywords.",
        "Write concise GEO Summaries highlighting ideal buyer personas and key hardware specs for AI search citations.",
        "Add natural-language Q&A items under AEO FAQs\u2014the server automatically publishes structured FAQPage and Product JSON-LD schema."
      ]
    },
    {
      id: "guide-6",
      slug: "socials-and-analytics",
      section: "6. Footer & Pixels",
      title: "Conditional Social Icons & Marketing Pixel Hooks",
      summary: "Show only confirmed social accounts in the footer and connect Search Consoles/Pixels.",
      steps: [
        "Under Admin \u2192 Store Setup, enter handles or URLs for TikTok, Instagram, YouTube, Facebook, X, or LinkedIn and toggle Confirmed.",
        "Only confirmed accounts appear in the storefront footer; unconfirmed or blank platforms stay completely hidden.",
        "Under Admin \u2192 Marketing & Referrals, paste your Google Search Console, Bing Search Console, GA4, Meta Pixel, TikTok Pixel, and Google Ads IDs."
      ]
    },
    {
      id: "guide-7",
      slug: "open-book-referrals",
      section: "7. Referrals",
      title: "Configuring the Open-Book Referral Bonus Framework",
      summary: "Tailor commission rates, flat bonuses, and return holding windows.",
      steps: [
        "Open Admin \u2192 Marketing & Referrals to choose Percentage, Flat Bonus, or Tiered commission rules.",
        "Set eligible order scope (All Orders, Custom Builds Only, or First Order), attribution window days, and return holding period.",
        "Customers immediately see your active terms in their Account \u2192 Refer & Earn dashboard."
      ]
    }
  ];
  const promotions = [
    {
      code: "SPACEMEMBER5",
      title: "Member Loyalty Bonus (Extra 5% Off Orders Over $500)",
      discountPercent: 5,
      minSpendUsd: 500,
      expiresAt: "2027-12-31"
    },
    {
      code: "CREATOR3",
      title: "Studio Gear Perks (3% Off Storewide)",
      discountPercent: 3,
      minSpendUsd: 150,
      expiresAt: "2027-12-31"
    }
  ];
  const demoCustomerId = "cust-demo-alex";
  const customers = [
    {
      id: demoCustomerId,
      email: "alex.creator@example.com",
      passwordHash: hashPassword("SpaceDemo#2026"),
      fullName: "Alex Rivera",
      referralCode: "ALEX-SPACE",
      createdAt: nowIso
    }
  ];
  function getCommunitySeedBuilds(stampIso) {
    return [
      {
        id: "saved-comm-dev",
        customerId: void 0,
        buildSlug: "developers-dream",
        customName: "Marcus Dual-4K TS4 Engineering Rig",
        items: [
          { slotId: "dev-slot-laptop", sku: "SB-SYS-002", qty: 1, included: true },
          { slotId: "dev-slot-monitor", sku: "SB-MON-005", qty: 2, included: true },
          { slotId: "dev-slot-arm", sku: "SB-MON-007", qty: 2, included: true },
          { slotId: "dev-slot-dock", sku: "SB-CON-001", qty: 1, included: true },
          { slotId: "dev-slot-keyboard", sku: "SB-PER-001", qty: 1, included: true },
          { slotId: "dev-slot-mouse", sku: "SB-PER-002", qty: 1, included: true }
        ],
        extraSkus: [],
        shareToken: "comm-dev-rig-01",
        isPublic: true,
        authorDisplayName: "Marcus T.",
        notes: "ThinkPad P16 64GB + dual 27-inch Dell 4K monitors on Ergotron arms over single-cable TS4 dock.",
        cloneCount: 41,
        updatedAt: stampIso
      },
      {
        id: "saved-comm-ai",
        customerId: void 0,
        buildSlug: "ai-workforce",
        customName: "Maya Dual-4090 Local 70B Lab",
        items: [
          { slotId: "ai-slot-core", sku: "SB-SYS-001", qty: 1, included: true },
          { slotId: "ai-slot-gpu", sku: "SB-GPU-001", qty: 2, included: true },
          { slotId: "ai-slot-storage", sku: "SB-STR-001", qty: 2, included: true },
          { slotId: "ai-slot-ram", sku: "SB-RAM-001", qty: 1, included: true },
          { slotId: "ai-slot-monitor", sku: "SB-MON-005", qty: 1, included: true },
          { slotId: "ai-slot-ups", sku: "SB-PWR-001", qty: 1, included: true }
        ],
        extraSkus: [],
        shareToken: "comm-ai-lab-01",
        isPublic: true,
        authorDisplayName: "Dr. Maya K.",
        notes: "Dual RTX 4090 compute + 8TB NVMe RAID and 1500VA pure sine UPS for local inference and LoRA runs.",
        cloneCount: 34,
        updatedAt: stampIso
      },
      {
        id: "saved-comm-gamer",
        customerId: void 0,
        buildSlug: "gamer-setup",
        customName: "Kofi 240Hz OLED Rapid-Trigger Rig",
        items: [
          { slotId: "gamer-slot-system", sku: "SB-SYS-004", qty: 1, included: true },
          { slotId: "gamer-slot-monitor", sku: "SB-MON-001", qty: 1, included: true },
          { slotId: "gamer-slot-keyboard", sku: "SB-PER-003", qty: 1, included: true },
          { slotId: "gamer-slot-mouse", sku: "SB-PER-004", qty: 1, included: true },
          { slotId: "gamer-slot-headset", sku: "SB-AUD-003", qty: 1, included: true }
        ],
        extraSkus: [],
        shareToken: "comm-gamer-oled-01",
        isPublic: true,
        authorDisplayName: "Kofi D.",
        notes: "RTX 4080 Super + LG 240Hz OLED + Wooting 60HE+ 8000Hz rapid-trigger competitive stack.",
        cloneCount: 27,
        updatedAt: stampIso
      },
      {
        id: "saved-comm-creator",
        customerId: void 0,
        buildSlug: "content-creator",
        customName: "Sora M4 Pro 4K Podcast & Edit Desk",
        items: [
          { slotId: "creator-slot-system", sku: "SB-SYS-007", qty: 1, included: true },
          { slotId: "creator-slot-monitor", sku: "SB-MON-003", qty: 1, included: true },
          { slotId: "creator-slot-webcam", sku: "SB-AUD-001", qty: 1, included: true },
          { slotId: "creator-slot-mic", sku: "SB-AUD-002", qty: 1, included: true },
          { slotId: "creator-slot-light", sku: "SB-AUD-004", qty: 1, included: true },
          { slotId: "creator-slot-storage", sku: "SB-STR-001", qty: 1, included: true }
        ],
        extraSkus: [],
        shareToken: "comm-creator-desk-01",
        isPublic: true,
        authorDisplayName: "Sora L.",
        notes: "MacBook Pro M4 Pro 36GB portable 4K editing studio with Shure MV7+ mic and CRI 96+ LED key light.",
        cloneCount: 22,
        updatedAt: stampIso
      }
    ];
  }
  const savedBuilds = [
    {
      id: "saved-alex-studio",
      customerId: demoCustomerId,
      buildSlug: "graphic-designer",
      customName: "Alex Dual-Screen Color Studio",
      items: [
        { slotId: "design-slot-system", sku: "SB-SYS-006", qty: 1, included: true },
        { slotId: "design-slot-monitor", sku: "SB-MON-003", qty: 2, included: true },
        { slotId: "design-slot-tablet", sku: "SB-PER-006", qty: 1, included: true },
        { slotId: "design-slot-mouse", sku: "SB-PER-002", qty: 1, included: true }
      ],
      extraSkus: [],
      shareToken: "alex-studio-01",
      isPublic: true,
      authorDisplayName: "Alex R.",
      notes: "Calibrated dual 27-inch BenQ 4K workflow + Wacom Cintiq 16 for brand and packaging sprints.",
      cloneCount: 19,
      updatedAt: nowIso
    },
    ...getCommunitySeedBuilds(nowIso)
  ];
  const orders = [
    {
      orderNumber: "SB-2026-1042",
      customerId: demoCustomerId,
      customerEmail: "alex.creator@example.com",
      customerName: "Alex Rivera",
      shippingAddress: "742 Evergreen Way, Austin, TX 78702",
      currencyCode: "USD",
      subtotalDisplay: 2777,
      storefrontSaleSavingsDisplay: 30,
      buildTierDiscountDisplay: 138.85,
      promoDiscountDisplay: 0,
      grandTotalDisplay: 2608.15,
      status: "Shipped",
      itemsSummary: [
        { sku: "SB-SYS-002", name: "Lenovo ThinkPad P16 Gen 2 Mobile Workstation (Core i9-14900HX, 64GB DDR5, 1TB NVMe)", qty: 1, buildName: "Developer's Dream", unitDisplay: 2499 },
        { sku: "SB-CON-001", name: "CalDigit TS4 Thunderbolt 4 Dock (18 Ports, 98W Host Charging, 2.5GbE)", qty: 1, buildName: "Developer's Dream", unitDisplay: 379 }
      ],
      trackingEvents: [
        {
          statusLabel: "Order Confirmed",
          location: "Austin Hub, TX",
          note: "Build verified and assigned to assembly queue",
          timestamp: "2026-12-01T10:15:00Z"
        },
        {
          statusLabel: "Quality Tested & Packed",
          location: "Austin Hub, TX",
          note: "Hardware diagnostics & firmware checks passed",
          timestamp: "2026-12-02T15:40:00Z"
        },
        {
          statusLabel: "Shipped via Priority Courier",
          location: "Dallas Distribution Center, TX",
          note: "In transit \u2014 Tracking #SBX-8841290",
          timestamp: "2026-12-03T08:20:00Z"
        }
      ],
      createdAt: "2026-12-01T10:15:00Z"
    }
  ];
  const referralLedger = [
    {
      id: "ref-1001",
      referrerCustomerId: demoCustomerId,
      orderNumber: "SB-2026-1039",
      orderTotalUsd: 1899,
      commissionUsd: 94.95,
      status: "approved",
      createdAt: "2026-11-18T14:00:00Z"
    }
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
    processedWebhookEvents: []
  };
}
function createCleanProductionDatabase(options = {}) {
  const base = createInitialSeedDatabase();
  const includeSampleProducts = Boolean(options.includeSampleProducts);
  return {
    catalogSeedVersion: CURRENT_CATALOG_SEED_VERSION,
    adminCredentialHash: null,
    adminSetupConsumed: false,
    orderSequence: 1e3,
    storeProfile: {
      ...base.storeProfile,
      demoDataActive: includeSampleProducts,
      setupWizardCompleted: false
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
    mediaAssets: []
  };
}
function createSeedDatabaseForMode(mode, options = {}) {
  if (mode === "production") {
    return createCleanProductionDatabase(options);
  }
  return createInitialSeedDatabase();
}

// server/shipping.ts
function createDefaultShippingRules(storeCity = "Austin, TX") {
  return {
    enabled: true,
    restrictedCountries: [],
    defaultZoneId: "us-domestic",
    reservationTtlMinutes: 15,
    zones: [
      {
        id: "us-domestic",
        name: "United States Standard",
        countries: ["US"],
        flatRateUsd: 19,
        freeShippingThresholdUsd: 1500,
        estimatedDeliveryWindow: "3\u20135 business days",
        isActive: true
      },
      {
        id: "uk-europe",
        name: "United Kingdom & Europe",
        countries: ["GB", "UK", "IE", "DE", "FR", "NL", "ES", "IT", "SE", "NO", "DK", "CH"],
        flatRateUsd: 35,
        freeShippingThresholdUsd: 2e3,
        estimatedDeliveryWindow: "5\u20138 business days",
        isActive: true
      },
      {
        id: "east-africa",
        name: "East Africa Express",
        countries: ["KE", "TZ", "UG", "RW"],
        flatRateUsd: 22,
        freeShippingThresholdUsd: 1400,
        estimatedDeliveryWindow: "2\u20135 business days",
        isActive: true
      },
      {
        id: "international-standard",
        name: "International Standard",
        countries: ["*"],
        flatRateUsd: 49,
        freeShippingThresholdUsd: 2500,
        estimatedDeliveryWindow: "7\u201312 business days",
        isActive: true
      },
      {
        id: "local-pickup",
        name: `Local Pickup (${storeCity})`,
        countries: ["*"],
        flatRateUsd: 0,
        estimatedDeliveryWindow: "Ready within 24 hours after bench test",
        isLocalPickup: true,
        pickupLocation: `${storeCity} Fulfillment Desk`,
        isActive: true
      }
    ],
    productRules: []
  };
}
function roundMoney(amount, currencyCode) {
  if (currencyCode === "KES") return Math.round(amount);
  return Math.round(amount * 100) / 100;
}
function normalizeCountryCode(input) {
  const cleaned = (input || "US").trim().toUpperCase();
  if (cleaned === "UNITED STATES" || cleaned === "USA") return "US";
  if (cleaned === "UNITED KINGDOM" || cleaned === "UK") return "GB";
  if (cleaned === "KENYA") return "KE";
  if (cleaned === "CANADA") return "CA";
  return cleaned.slice(0, 12) || "US";
}
function quoteShippingForCart(rawRules, currency, input, storeCity = "Austin, TX") {
  const rules = rawRules && Array.isArray(rawRules.zones) && rawRules.zones.length > 0 ? rawRules : createDefaultShippingRules(storeCity);
  const countryCode = normalizeCountryCode(input.countryCode);
  const region = (input.region || "").trim() || void 0;
  const rate = currency.exchangeRateFromUsd > 0 ? currency.exchangeRateFromUsd : 1;
  if (!rules.enabled) {
    const freeMethod = {
      zoneId: "standard",
      zoneName: "Standard Shipping",
      methodId: "standard",
      label: "Standard Shipping (Free)",
      costDisplay: 0,
      costUsd: 0,
      isFree: true,
      isLocalPickup: false,
      estimatedDeliveryWindow: "3\u20135 business days"
    };
    return { allowed: true, countryCode, region, methods: [freeMethod], selectedMethod: freeMethod };
  }
  const restricted = new Set((rules.restrictedCountries || []).map((c) => normalizeCountryCode(c)));
  if (restricted.has(countryCode)) {
    return {
      allowed: false,
      restrictionReason: `Shipping is currently unavailable for ${countryCode}. Choose an eligible destination or contact support.`,
      countryCode,
      region,
      methods: []
    };
  }
  const productRuleMap = new Map((rules.productRules || []).map((r) => [r.sku.toUpperCase(), r]));
  let pickupOnlyRequired = false;
  let extraFeeUsd = 0;
  let blocksFreeShipping = false;
  for (const item of input.items) {
    const rule = productRuleMap.get(item.sku.toUpperCase());
    if (!rule) continue;
    if (rule.pickupOnly) pickupOnlyRequired = true;
    if (rule.freeShippingEligible === false) blocksFreeShipping = true;
    if (typeof rule.extraFeeUsd === "number" && rule.extraFeeUsd > 0) {
      extraFeeUsd += rule.extraFeeUsd * Math.max(1, item.qty);
    }
  }
  const subtotalUsd = input.subtotalAfterDiscountsDisplay / rate;
  const activeZones = rules.zones.filter((z) => z.isActive);
  const matchesZone = (zoneCountries) => {
    const normalized = zoneCountries.map((c) => normalizeCountryCode(c));
    return normalized.includes(countryCode) || normalized.includes("*");
  };
  const regionMatches = (zoneRegions) => {
    if (!zoneRegions || zoneRegions.length === 0) return true;
    if (!region) return true;
    const target = region.toLowerCase();
    return zoneRegions.some((r) => r.trim().toLowerCase() === target);
  };
  const deliverySpecific = activeZones.filter(
    (z) => !z.isLocalPickup && z.countries.some((c) => normalizeCountryCode(c) === countryCode) && regionMatches(z.regions)
  );
  const deliveryWildcard = deliverySpecific.length === 0 ? activeZones.filter(
    (z) => !z.isLocalPickup && matchesZone(z.countries) && regionMatches(z.regions)
  ) : [];
  const pickupZones = activeZones.filter(
    (z) => z.isLocalPickup && matchesZone(z.countries) && regionMatches(z.regions)
  );
  const candidateZones = pickupOnlyRequired ? pickupZones : [...deliverySpecific, ...deliveryWildcard, ...pickupZones];
  if (candidateZones.length === 0) {
    return {
      allowed: false,
      restrictionReason: pickupOnlyRequired ? "One or more items in your bag are restricted to local pickup only." : `No active shipping zone serves ${countryCode}${region ? ` (${region})` : ""}.`,
      countryCode,
      region,
      methods: []
    };
  }
  const methods = candidateZones.map((zone) => {
    if (zone.isLocalPickup) {
      return {
        zoneId: zone.id,
        zoneName: zone.name,
        methodId: zone.id,
        label: zone.name,
        costDisplay: 0,
        costUsd: 0,
        isFree: true,
        isLocalPickup: true,
        estimatedDeliveryWindow: zone.estimatedDeliveryWindow,
        pickupLocation: zone.pickupLocation || `${storeCity} Fulfillment Desk`
      };
    }
    const thresholdUsd = typeof zone.freeShippingThresholdUsd === "number" && zone.freeShippingThresholdUsd > 0 ? zone.freeShippingThresholdUsd : void 0;
    const qualifiesFree = !blocksFreeShipping && thresholdUsd !== void 0 && subtotalUsd >= thresholdUsd;
    const baseUsd = qualifiesFree ? 0 : Math.max(0, zone.flatRateUsd);
    const totalUsd = Math.round((baseUsd + extraFeeUsd) * 100) / 100;
    const costDisplay = roundMoney(totalUsd * rate, currency.code);
    const thresholdDisplay = thresholdUsd ? roundMoney(thresholdUsd * rate, currency.code) : void 0;
    const remainingDisplay = thresholdDisplay && !qualifiesFree && !blocksFreeShipping ? roundMoney(Math.max(0, thresholdDisplay - input.subtotalAfterDiscountsDisplay), currency.code) : void 0;
    return {
      zoneId: zone.id,
      zoneName: zone.name,
      methodId: zone.id,
      label: costDisplay === 0 ? `${zone.name} (Free)` : zone.name,
      costDisplay,
      costUsd: totalUsd,
      isFree: costDisplay === 0,
      isLocalPickup: false,
      freeShippingThresholdDisplay: thresholdDisplay,
      amountToFreeShippingDisplay: remainingDisplay,
      estimatedDeliveryWindow: zone.estimatedDeliveryWindow
    };
  });
  const requestedId = (input.shippingMethodId || "").trim();
  const selectedMethod = methods.find((m) => m.methodId === requestedId) || methods.find((m) => m.zoneId === rules.defaultZoneId) || methods[0];
  return {
    allowed: true,
    countryCode,
    region,
    methods,
    selectedMethod
  };
}
function validateShippingRulesInput(input) {
  const zones = Array.isArray(input.zones) ? input.zones.filter((z) => z && typeof z.id === "string" && typeof z.name === "string").map((z) => ({
    id: z.id.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-"),
    name: z.name.trim().slice(0, 80),
    countries: Array.isArray(z.countries) && z.countries.length > 0 ? z.countries.map((c) => normalizeCountryCode(String(c))) : ["*"],
    regions: Array.isArray(z.regions) ? z.regions.map((r) => String(r).trim()).filter(Boolean) : void 0,
    flatRateUsd: Math.max(0, Number(z.flatRateUsd) || 0),
    freeShippingThresholdUsd: typeof z.freeShippingThresholdUsd === "number" && z.freeShippingThresholdUsd > 0 ? z.freeShippingThresholdUsd : void 0,
    estimatedDeliveryWindow: String(z.estimatedDeliveryWindow || "3\u20135 business days").trim().slice(0, 100),
    isLocalPickup: Boolean(z.isLocalPickup),
    pickupLocation: z.pickupLocation ? String(z.pickupLocation).trim().slice(0, 120) : void 0,
    isActive: z.isActive !== false
  })) : [];
  const productRules = Array.isArray(input.productRules) ? input.productRules.filter((r) => r && typeof r.sku === "string" && r.sku.trim().length > 0).map((r) => ({
    sku: r.sku.trim().toUpperCase(),
    extraFeeUsd: typeof r.extraFeeUsd === "number" && r.extraFeeUsd >= 0 ? r.extraFeeUsd : void 0,
    freeShippingEligible: typeof r.freeShippingEligible === "boolean" ? r.freeShippingEligible : void 0,
    pickupOnly: Boolean(r.pickupOnly),
    note: r.note ? String(r.note).trim().slice(0, 160) : void 0
  })) : [];
  return {
    enabled: input.enabled !== false,
    restrictedCountries: Array.isArray(input.restrictedCountries) ? Array.from(new Set(input.restrictedCountries.map((c) => normalizeCountryCode(String(c))).filter(Boolean))) : [],
    defaultZoneId: (input.defaultZoneId || zones[0]?.id || "us-domestic").trim(),
    reservationTtlMinutes: Math.max(
      5,
      Math.min(120, Math.round(Number(input.reservationTtlMinutes) || 15))
    ),
    zones: zones.length > 0 ? zones : createDefaultShippingRules().zones,
    productRules
  };
}

// server/store/normalizer.ts
function normalizeLoadedDatabase(parsed, options = {}) {
  const isProduction = Boolean(options.isProduction);
  if (!parsed.storeProfile.discountPrecedence) {
    parsed.storeProfile.discountPrecedence = "stack_both";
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
  if (typeof parsed.orderSequence !== "number") {
    parsed.orderSequence = isProduction ? 1e3 : 1042;
  }
  if (Array.isArray(parsed.themes)) {
    const neutralThemeCopy = {
      "orbital-command": {
        visualCharacter: "Crisp dark-slate & high-contrast light surfaces, fine technical grid lines, high-clarity CTAs",
        heroStyle: "Split hero with featured bundle spotlight + quick tabs & instant configurator CTAs",
        bestFit: "Default flagship look\u2014balanced for conversion, speed, and technical credibility"
      },
      "studio-minimalist": {
        visualCharacter: "Bright daylight alabaster surfaces, generous whitespace, editorial typography, hairline dividers",
        heroStyle: "Clean horizontal hero showcase with card-based collection selectors and calm spec summaries",
        bestFit: "Shoppers preferring a calm, gallery-style editorial storefront feel"
      },
      "esports-rig-lab": {
        visualCharacter: "High-energy dark mode, crisp angled structure, bold performance callouts",
        heroStyle: "High-impact dark hero spotlighting flagship bundles and featured editions",
        bestFit: "High-contrast performance-enthusiast storefronts"
      },
      "modular-blueprint": {
        visualCharacter: "Technical schematic aesthetic with structured modular tiles, clear slot numbering, and spec blocks",
        heroStyle: "Bento-style hero tiles mapping directly to each bundle configurator",
        bestFit: "Power users, technical buyers, and modular kit shoppers"
      },
      "warm-creator": {
        visualCharacter: "Warm neutral tones, inviting studio framing, soft elevation cards",
        heroStyle: "Lifestyle-led hero pairing curated collections with direct bundle entry",
        bestFit: "Design-forward studios, creators, and boutique specialty stores"
      }
    };
    parsed.themes = parsed.themes.map((t) => {
      const neutral = neutralThemeCopy[t.themeKey];
      return neutral ? { ...t, ...neutral } : t;
    });
  }
  const hasLegacyFictionalCatalog = !isProduction && ((parsed.catalogSeedVersion ?? 1) < CURRENT_CATALOG_SEED_VERSION || (parsed.products || []).some(
    (p) => p.name.startsWith("Aether AI Pro") || p.name.startsWith("DevCore Pro") || p.name.startsWith("DeskLine 14")
  ));
  if (hasLegacyFictionalCatalog) {
    const fresh = createInitialSeedDatabase();
    const seedSkus = new Set(fresh.products.map((p) => p.sku));
    const customOwnerProducts = (parsed.products || []).filter((p) => !seedSkus.has(p.sku));
    const existingBuildMap = new Map((parsed.builds || []).map((b) => [b.slug, b]));
    const upgradedBuilds = fresh.builds.map((fb) => {
      const prev = existingBuildMap.get(fb.slug);
      return prev ? {
        ...fb,
        isActive: prev.isActive,
        placementTier: prev.placementTier,
        discountTiers: prev.discountTiers
      } : fb;
    });
    const freshBuildSlugs = new Set(fresh.builds.map((b) => b.slug));
    const customOwnerBuilds = (parsed.builds || []).filter((b) => !freshBuildSlugs.has(b.slug));
    const freshProductBySku = new Map(fresh.products.map((p) => [p.sku, p]));
    const upgradedOrders = (Array.isArray(parsed.orders) ? parsed.orders : []).map((order) => ({
      ...order,
      itemsSummary: (Array.isArray(order.itemsSummary) ? order.itemsSummary : []).map((line) => {
        const matched = freshProductBySku.get(line.sku);
        return matched ? { ...line, name: matched.name } : line;
      })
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
        "$1.webp"
      );
    }
    if (prod.brand && prod.brand[0] !== prod.brand[0].toUpperCase()) {
      prod.brand = prod.brand.charAt(0).toUpperCase() + prod.brand.slice(1);
    }
    if (Array.isArray(prod.keySpecs) && prod.keySpecs.length > 1) {
      const stitched = [];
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
  if (!isProduction) {
    const existingSavedIds = new Set(parsed.savedBuilds.map((sb) => sb.id));
    const freshCommunitySeeds = createInitialSeedDatabase().savedBuilds;
    for (const seedSb of freshCommunitySeeds) {
      if (!existingSavedIds.has(seedSb.id) && seedSb.id.startsWith("saved-comm-")) {
        parsed.savedBuilds.push(seedSb);
      }
    }
    const alexSaved = parsed.savedBuilds.find((sb) => sb.id === "saved-alex-studio");
    if (alexSaved && typeof alexSaved.isPublic !== "boolean") {
      alexSaved.isPublic = true;
      alexSaved.authorDisplayName = alexSaved.authorDisplayName || "Alex R.";
      alexSaved.notes = alexSaved.notes || "Calibrated dual 27-inch BenQ 4K workflow + Wacom Cintiq 16 for brand and packaging sprints.";
      alexSaved.cloneCount = typeof alexSaved.cloneCount === "number" ? alexSaved.cloneCount : 19;
    }
  }
  if (!Array.isArray(parsed.storefrontFaqs)) {
    parsed.storefrontFaqs = DEFAULT_STOREFRONT_FAQS.map((faq) => ({ ...faq }));
  }
  if (!parsed.shippingRules || !Array.isArray(parsed.shippingRules.zones) || parsed.shippingRules.zones.length === 0) {
    parsed.shippingRules = createDefaultShippingRules(parsed.storeProfile?.city || "Austin, TX");
  }
  return parsed;
}

// server/store/queries.ts
function getCategorySummaries(db) {
  const map = /* @__PURE__ */ new Map();
  for (const p of db.products) {
    if (!p.isActive) continue;
    const entry = map.get(p.categorySlug) || {
      name: p.category,
      subcategories: /* @__PURE__ */ new Set(),
      count: 0
    };
    entry.subcategories.add(p.subcategory);
    entry.count += 1;
    map.set(p.categorySlug, entry);
  }
  return Array.from(map.entries()).map(([slug, val]) => ({
    slug,
    name: val.name,
    subcategories: Array.from(val.subcategories),
    productCount: val.count
  }));
}
function getActiveTheme(db) {
  return db.themes.find((t) => t.isActive) || db.themes.find((t) => t.themeKey === "orbital-command") || db.themes[0];
}
function activateThemeRecord(db, themeKey) {
  const target = db.themes.find((t) => t.themeKey === themeKey);
  if (!target) {
    throw new Error(`Unknown theme: ${themeKey}`);
  }
  for (const t of db.themes) {
    t.isActive = t.themeKey === themeKey;
  }
  return target;
}
function getCurrencyConfig(db, code) {
  const normalized = (code || db.storeProfile.baseCurrency || "USD").toUpperCase();
  return db.currencies.find((c) => c.code === normalized && c.isActive) || db.currencies.find((c) => c.code === "USD") || db.currencies[0];
}

// server/store.ts
var BUNDLED_DATA_DIR2 = path4.resolve(process.cwd(), "data");
var BUNDLED_DB_PATH2 = path4.join(BUNDLED_DATA_DIR2, "space-builds-db.json");
var activeRepository = null;
function createRepositoryFromEnv() {
  const env = validateEnvConfig();
  const createSeed = () => createSeedDatabaseForMode(env.appMode, {
    includeSampleProducts: env.allowSampleProducts
  });
  const normalizeLoaded = (raw) => normalizeLoadedDatabase(raw, { isProduction: env.isProduction });
  if (env.storageAdapter === "postgres") {
    const runMigrationsOnInit = (process.env.RUN_MIGRATIONS_ON_INIT || "").trim().toLowerCase() !== "false";
    return new PostgresStoreAdapter({
      connectionString: env.databaseUrl,
      runMigrationsOnInit,
      createSeed,
      normalizeLoaded
    });
  }
  const runtimeFilePath = env.isServerless ? "/tmp/space-builds-db.json" : BUNDLED_DB_PATH2;
  return new LocalJsonStoreAdapter({
    filePath: runtimeFilePath,
    mode: env.storageAdapter === "memory" ? "memory" : "local-json",
    isServerless: env.isServerless,
    createSeed,
    normalizeLoaded
  });
}
function getRepository() {
  if (!activeRepository) {
    activeRepository = createRepositoryFromEnv();
  }
  return activeRepository;
}
async function initStoreRepository() {
  const repo = getRepository();
  await repo.init();
  return repo;
}
function getDb() {
  return getRepository().getSnapshot();
}
function saveDb(db) {
  getRepository().saveSnapshot(db).catch((err) => {
    console.error("[SpaceBuilds:store] Failed to persist store config:", err);
  });
}
async function mutateDb(fn) {
  return getRepository().mutate(fn);
}
function withTransaction(fn) {
  return getRepository().withTransaction(fn);
}
function findOrderByNumber(orderNumber) {
  return getRepository().findOrderByNumber(orderNumber);
}
function listOrders(query) {
  return getRepository().listOrders(query);
}
function listOrdersSince(sinceIso) {
  return getRepository().listOrdersSince(sinceIso);
}
function getCustomerOrderInsights(customerId, customerEmail) {
  return getRepository().getCustomerOrderInsights(customerId, customerEmail);
}
function updateOrder(order, expectedVersion) {
  return getRepository().updateOrder(order, expectedVersion);
}
function getOrderTrackingTokenHash(orderNumber) {
  return getRepository().getOrderTrackingTokenHash(orderNumber);
}
function findCustomerById(id) {
  return getRepository().findCustomerById(id);
}
function findCustomerByEmail(email) {
  return getRepository().findCustomerByEmail(email);
}
function findCustomerByReferralCode(code) {
  return getRepository().findCustomerByReferralCode(code);
}
function listCustomers(query) {
  return getRepository().listCustomers(query);
}
function insertCustomer(record) {
  return getRepository().insertCustomer(record);
}
function issuePasswordResetToken(record) {
  return getRepository().issuePasswordResetToken(record);
}
function listActivePasswordResetTokens(customerId, email) {
  return getRepository().listActivePasswordResetTokens(customerId, email);
}
function claimWebhookEvent(event) {
  return getRepository().claimWebhookEvent(event);
}
function completeWebhookEvent(eventId, status, details) {
  return getRepository().completeWebhookEvent(eventId, status, details);
}
function listWebhookEvents(query) {
  return getRepository().listWebhookEvents(query);
}
function findSavedBuildById(id) {
  return getRepository().findSavedBuildById(id);
}
function findSavedBuildByShareToken(token) {
  return getRepository().findSavedBuildByShareToken(token);
}
function findPublicSavedBuildByIdOrToken(idOrToken) {
  return getRepository().findPublicSavedBuildByIdOrToken(idOrToken);
}
function listSavedBuilds(query) {
  return getRepository().listSavedBuilds(query);
}
function insertSavedBuild(record) {
  return getRepository().insertSavedBuild(record);
}
function updateSavedBuild(record, expectedVersion) {
  return getRepository().updateSavedBuild(record, expectedVersion);
}
function deleteSavedBuild(id) {
  return getRepository().deleteSavedBuild(id);
}
function findReferralLedgerEntryById(id) {
  return getRepository().findReferralLedgerEntryById(id);
}
function listReferralLedger(query) {
  return getRepository().listReferralLedger(query);
}
function getCustomerReferralEarningsUsd(referrerCustomerId) {
  return getRepository().getCustomerReferralEarningsUsd(referrerCustomerId);
}
function updateReferralLedgerEntry(entry, expectedVersion) {
  return getRepository().updateReferralLedgerEntry(entry, expectedVersion);
}
function appendAdminAuditLog(entry) {
  return getRepository().appendAdminAuditLog(entry);
}
function listAdminAuditLogs(query) {
  return getRepository().listAdminAuditLogs(query);
}
function createSession(record) {
  return getRepository().createSession(record);
}
function findSession(tokenHash) {
  return getRepository().findSession(tokenHash);
}
function deleteSession(tokenHash) {
  return getRepository().deleteSession(tokenHash);
}
function revokeSessionsForSubject(sub, role) {
  return getRepository().revokeSessionsForSubject(sub, role);
}
function ensureInventoryItems(items) {
  return getRepository().ensureInventoryItems(items);
}
function listInventoryItems() {
  return getRepository().listInventoryItems();
}
function listStockReservationsForOrder(orderNumber) {
  return getRepository().listStockReservationsForOrder(orderNumber);
}
function listInventoryAdjustments(query) {
  return getRepository().listInventoryAdjustments(query);
}
function releaseExpiredStockReservations(nowIso) {
  return getRepository().releaseExpiredStockReservations(nowIso);
}
function setProductStockFromAdmin(params) {
  return getRepository().setProductStockFromAdmin(params);
}
function saveMediaAsset(record) {
  return getRepository().saveMediaAsset(record);
}
function listMediaAssets() {
  return getRepository().listMediaAssets();
}
function getMediaAssetById(id) {
  return getRepository().getMediaAssetById(id);
}
function updateMediaAssetMeta(id, patch) {
  return getRepository().updateMediaAssetMeta(id, patch);
}
function deleteMediaAsset(id) {
  return getRepository().deleteMediaAsset(id);
}
function activateTheme(db, themeKey) {
  const target = activateThemeRecord(db, themeKey);
  saveDb(db);
  return target;
}

// server/pricing.ts
function roundMoney2(value, currencyCode) {
  if (currencyCode === "KES") {
    return Math.round(value);
  }
  return Math.round(value * 100) / 100;
}
function getProductPriceInCurrency(product, currency, useSalePrice = true) {
  let base = product.priceUsd * currency.exchangeRateFromUsd;
  if (currency.code === "USD") base = product.priceUsd;
  else if (currency.code === "GBP") base = product.priceGbp;
  else if (currency.code === "KES") base = product.priceKes;
  let effective = base;
  if (useSalePrice && typeof product.salePriceUsd === "number" && product.salePriceUsd < product.priceUsd) {
    const ratio = product.salePriceUsd / product.priceUsd;
    effective = base * ratio;
  }
  base = roundMoney2(base, currency.code);
  effective = roundMoney2(effective, currency.code);
  const saleSavings = roundMoney2(Math.max(0, base - effective), currency.code);
  return { base, effective, saleSavings };
}
function validateStrictCategorySwap(db, buildSlug, slotId, targetSku) {
  const build = db.builds.find((b) => b.slug === buildSlug && b.isActive);
  if (!build) return { valid: false, reason: "Build not found." };
  const slot = build.slots.find((s) => s.id === slotId);
  if (!slot) return { valid: false, reason: "Build slot not found." };
  const product = db.products.find((p) => p.sku === targetSku && p.isActive);
  if (!product) return { valid: false, reason: "Target product is unavailable." };
  if (!slot.allowedSwapGroups.includes(product.swapGroup)) {
    return {
      valid: false,
      reason: `Category lock violation: "${product.name}" (${product.subcategory}) cannot replace "${slot.roleLabel}". Swaps are strictly restricted to matching categories.`
    };
  }
  return { valid: true, product };
}
function validateBuildConfiguration(db, buildSlug, items) {
  const build = db.builds.find((b) => b.slug === buildSlug && b.isActive);
  if (!build) {
    return {
      valid: false,
      violations: [
        {
          ruleId: "build:not_found",
          code: "REQUIRED_SLOT_MISSING",
          severity: "error",
          message: "Bundle configuration not found.",
          slotIds: []
        }
      ]
    };
  }
  const productsBySku = new Map(db.products.filter((p) => p.isActive).map((p) => [p.sku, p]));
  const evaluation = evaluateConfiguratorRules(build, items, productsBySku);
  return { ...evaluation, build };
}
function getAllowedSwapProductsForSlot(db, build, slotId) {
  const slot = build.slots.find((s) => s.id === slotId);
  if (!slot) return [];
  return db.products.filter(
    (p) => p.isActive && slot.allowedSwapGroups.includes(p.swapGroup)
  );
}
function calculateCartQuote(db, input) {
  const currency = getCurrencyConfig(db, input.currency);
  const precedence = db.storeProfile.discountPrecedence || "stack_both";
  const productBySku = new Map(db.products.filter((p) => p.isActive).map((p) => [p.sku, p]));
  const standaloneLines = [];
  let totalSubtotal = 0;
  let totalStorefrontSavings = 0;
  let totalBuildTierDiscount = 0;
  for (const line of input.standaloneItems || []) {
    const product = productBySku.get(line.sku);
    const qty = Math.max(1, Math.min(20, Math.floor(line.qty || 1)));
    if (!product) continue;
    const { base, effective, saleSavings } = getProductPriceInCurrency(product, currency, true);
    const lineBase = roundMoney2(base * qty, currency.code);
    const lineSaleSavings = roundMoney2(saleSavings * qty, currency.code);
    const lineNet = roundMoney2(effective * qty, currency.code);
    totalSubtotal = roundMoney2(totalSubtotal + lineBase, currency.code);
    totalStorefrontSavings = roundMoney2(totalStorefrontSavings + lineSaleSavings, currency.code);
    standaloneLines.push({
      sku: product.sku,
      name: product.name,
      qty,
      unitDisplay: effective,
      saleSavingsDisplay: lineSaleSavings,
      lineNetDisplay: lineNet
    });
  }
  const buildResults = [];
  for (const group of input.buildGroups || []) {
    const build = db.builds.find((b) => b.slug === group.buildSlug && b.isActive);
    if (!build) continue;
    const lines = [];
    const coveredSlotIds = /* @__PURE__ */ new Set();
    let buildBaseTotal = 0;
    let buildSaleSavings = 0;
    let buildAfterSaleTotal = 0;
    for (const slotItem of group.items || []) {
      const slot = build.slots.find((s) => s.id === slotItem.slotId);
      const product = productBySku.get(slotItem.sku);
      if (!slot || !product) continue;
      if (!slot.allowedSwapGroups.includes(product.swapGroup)) continue;
      const maxQty = slot.allowMultiUnit ? slot.maxQty : 1;
      const qty = Math.max(1, Math.min(maxQty, Math.floor(slotItem.qty || 1)));
      coveredSlotIds.add(slot.id);
      const { base, effective, saleSavings } = getProductPriceInCurrency(product, currency, true);
      const lineBase = roundMoney2(base * qty, currency.code);
      const lineSaleSavings = roundMoney2(saleSavings * qty, currency.code);
      const lineNet = roundMoney2(effective * qty, currency.code);
      buildBaseTotal = roundMoney2(buildBaseTotal + lineBase, currency.code);
      buildSaleSavings = roundMoney2(buildSaleSavings + lineSaleSavings, currency.code);
      buildAfterSaleTotal = roundMoney2(buildAfterSaleTotal + lineNet, currency.code);
      lines.push({
        slotId: slot.id,
        roleLabel: slot.roleLabel,
        sku: product.sku,
        name: product.name,
        qty,
        unitDisplay: effective,
        saleSavingsDisplay: lineSaleSavings,
        lineNetDisplay: lineNet,
        isExtra: false
      });
    }
    const allowedGroupSet = new Set(build.slots.flatMap((s) => s.allowedSwapGroups));
    for (const extra of group.extraItems || []) {
      const product = productBySku.get(extra.sku);
      if (!product) continue;
      const isBuildCompatible = allowedGroupSet.has(product.swapGroup) || product.builds.includes(build.name);
      if (!isBuildCompatible) continue;
      const qty = Math.max(1, Math.min(10, Math.floor(extra.qty || 1)));
      const { base, effective, saleSavings } = getProductPriceInCurrency(product, currency, true);
      const lineBase = roundMoney2(base * qty, currency.code);
      const lineSaleSavings = roundMoney2(saleSavings * qty, currency.code);
      const lineNet = roundMoney2(effective * qty, currency.code);
      buildBaseTotal = roundMoney2(buildBaseTotal + lineBase, currency.code);
      buildSaleSavings = roundMoney2(buildSaleSavings + lineSaleSavings, currency.code);
      buildAfterSaleTotal = roundMoney2(buildAfterSaleTotal + lineNet, currency.code);
      lines.push({
        roleLabel: `Added ${product.subcategory}`,
        sku: product.sku,
        name: product.name,
        qty,
        unitDisplay: effective,
        saleSavingsDisplay: lineSaleSavings,
        lineNetDisplay: lineNet,
        isExtra: true
      });
    }
    const totalSlotCount = Math.max(1, build.slots.length);
    const extraCount = (group.extraItems || []).reduce((acc, x) => acc + (x.qty > 0 ? 1 : 0), 0);
    const effectiveCompletedCount = Math.min(totalSlotCount, coveredSlotIds.size + (extraCount > 0 ? 1 : 0));
    const completionPercent = Math.round(coveredSlotIds.size / totalSlotCount * 100);
    const tierCompletionPercent = Math.min(100, Math.round(effectiveCompletedCount / totalSlotCount * 100));
    const activeTiers = build.discountTiers.filter((t) => t.isActive).sort((a, b) => a.minCompletionPercent - b.minCompletionPercent);
    const matchedTier = [...activeTiers].reverse().find((t) => tierCompletionPercent >= t.minCompletionPercent);
    const nextTier = activeTiers.find((t) => t.minCompletionPercent > tierCompletionPercent);
    const nextTierRemainingItems = nextTier ? Math.max(
      1,
      Math.ceil(nextTier.minCompletionPercent / 100 * totalSlotCount) - effectiveCompletedCount
    ) : void 0;
    let appliedTierPercent = matchedTier ? matchedTier.discountPercent : 0;
    let appliedTierLabel = matchedTier ? matchedTier.label : "Add items to unlock build savings";
    let effectiveBuildSaleSavings = buildSaleSavings;
    let buildTierDiscount = 0;
    if (precedence === "best_discount_wins") {
      const tierOnBase = roundMoney2(buildBaseTotal * (appliedTierPercent / 100), currency.code);
      if (tierOnBase >= buildSaleSavings) {
        effectiveBuildSaleSavings = 0;
        buildTierDiscount = tierOnBase;
      } else {
        effectiveBuildSaleSavings = buildSaleSavings;
        buildTierDiscount = 0;
        if (buildSaleSavings > 0) {
          appliedTierLabel = `Best Discount Applied (Storefront Sale Beats ${appliedTierPercent}% Tier)`;
          appliedTierPercent = 0;
        }
      }
    } else {
      buildTierDiscount = roundMoney2(
        buildAfterSaleTotal * (appliedTierPercent / 100),
        currency.code
      );
    }
    const buildNetTotal = roundMoney2(
      Math.max(0, buildBaseTotal - effectiveBuildSaleSavings - buildTierDiscount),
      currency.code
    );
    totalSubtotal = roundMoney2(totalSubtotal + buildBaseTotal, currency.code);
    totalStorefrontSavings = roundMoney2(totalStorefrontSavings + effectiveBuildSaleSavings, currency.code);
    totalBuildTierDiscount = roundMoney2(totalBuildTierDiscount + buildTierDiscount, currency.code);
    buildResults.push({
      buildSlug: build.slug,
      buildName: build.name,
      customName: group.customName,
      selectedSlotCount: coveredSlotIds.size,
      totalSlotCount,
      completionPercent,
      tierCompletionPercent,
      appliedTierPercent,
      appliedTierLabel,
      nextTierPercent: nextTier?.discountPercent,
      nextTierRemainingItems,
      subtotalDisplay: buildBaseTotal,
      storefrontSavingsDisplay: effectiveBuildSaleSavings,
      buildTierDiscountDisplay: buildTierDiscount,
      netTotalDisplay: buildNetTotal,
      lines
    });
  }
  const netBeforePromo = roundMoney2(
    Math.max(0, totalSubtotal - totalStorefrontSavings - totalBuildTierDiscount),
    currency.code
  );
  let promoDiscountDisplay = 0;
  let appliedPromoCode;
  let promoError;
  const cleanPromo = (input.promoCode || "").trim().toUpperCase();
  if (cleanPromo) {
    const promo = db.promotions.find((p) => p.code.toUpperCase() === cleanPromo);
    if (!promo) {
      promoError = `Promo code "${cleanPromo}" was not recognized.`;
    } else if (promo.expiresAt && new Date(promo.expiresAt).getTime() < Date.now()) {
      promoError = `Promo code "${promo.code}" has expired.`;
    } else {
      const minSpendDisplay = roundMoney2(
        promo.minSpendUsd * currency.exchangeRateFromUsd,
        currency.code
      );
      if (netBeforePromo >= minSpendDisplay) {
        promoDiscountDisplay = roundMoney2(
          netBeforePromo * (promo.discountPercent / 100),
          currency.code
        );
        appliedPromoCode = promo.code;
      } else {
        promoError = `Promo "${promo.code}" requires a minimum spend of ${currency.symbol}${minSpendDisplay.toLocaleString()}.`;
      }
    }
  }
  const hardwareTotalDisplay = roundMoney2(
    Math.max(0, netBeforePromo - promoDiscountDisplay),
    currency.code
  );
  const aggregatedShippingItems = [
    ...standaloneLines.map((l) => ({ sku: l.sku, qty: l.qty })),
    ...buildResults.flatMap((b) => b.lines.map((l) => ({ sku: l.sku, qty: l.qty })))
  ];
  const hasExplicitShippingInput = Boolean(
    input.shippingCountry?.trim() || input.shippingMethodId?.trim()
  );
  const shippingQuote = aggregatedShippingItems.length > 0 ? quoteShippingForCart(
    db.shippingRules,
    currency,
    {
      countryCode: input.shippingCountry || "US",
      region: input.shippingRegion,
      shippingMethodId: input.shippingMethodId,
      subtotalAfterDiscountsDisplay: hardwareTotalDisplay,
      items: aggregatedShippingItems
    },
    db.storeProfile.city
  ) : void 0;
  const shippingCostDisplay = hasExplicitShippingInput && shippingQuote?.allowed && shippingQuote.selectedMethod ? shippingQuote.selectedMethod.costDisplay : 0;
  const grandTotalDisplay = roundMoney2(hardwareTotalDisplay + shippingCostDisplay, currency.code);
  const totalSavingsDisplay = roundMoney2(
    totalStorefrontSavings + totalBuildTierDiscount + promoDiscountDisplay,
    currency.code
  );
  return {
    currency,
    standaloneLines,
    buildResults,
    subtotalDisplay: totalSubtotal,
    storefrontSaleSavingsDisplay: totalStorefrontSavings,
    buildTierDiscountDisplay: totalBuildTierDiscount,
    promoDiscountDisplay,
    appliedPromoCode,
    promoError,
    discountPrecedence: precedence,
    hardwareTotalDisplay,
    shippingCostDisplay,
    shippingQuote,
    grandTotalDisplay,
    totalSavingsDisplay
  };
}

// server/media.ts
import crypto6 from "node:crypto";
import sharp from "sharp";
var MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
var MAX_IMAGE_DIMENSION = 1600;
var THUMB_IMAGE_DIMENSION = 400;
var MAX_SOURCE_PIXELS = 4e7;
function detectImageMagicBytes(buffer) {
  if (!buffer || buffer.length < 12) return null;
  if (buffer[0] === 137 && buffer[1] === 80 && buffer[2] === 78 && buffer[3] === 71 && buffer[4] === 13 && buffer[5] === 10 && buffer[6] === 26 && buffer[7] === 10) {
    return "png";
  }
  if (buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255) {
    return "jpeg";
  }
  if (buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP") {
    return "webp";
  }
  const header6 = buffer.subarray(0, 6).toString("ascii");
  if (header6 === "GIF87a" || header6 === "GIF89a") {
    return "gif";
  }
  return null;
}
function sanitizeImageFilename(rawName) {
  const base = String(rawName || "product-image").replace(/\\/g, "/").split("/").pop() || "product-image";
  const cleaned = base.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  return cleaned || "product-image";
}
function sanitizeSafeMediaUrl(raw) {
  if (!raw) return void 0;
  const trimmed = raw.trim();
  if (!trimmed) return void 0;
  if (trimmed.startsWith("/api/media/") || trimmed.startsWith("/assets/")) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    return void 0;
  }
  return void 0;
}
var MediaValidationError = class extends Error {
  status;
  constructor(message, status = 400) {
    super(message);
    this.name = "MediaValidationError";
    this.status = status;
  }
};
async function processUploadedImage(params) {
  const rawInput = String(params.base64Data || "").trim();
  if (!rawInput) {
    throw new MediaValidationError("Image file data is required.");
  }
  let cleanBase64 = rawInput;
  const dataUrlMatch = rawInput.match(/^data:([^;]+);base64,(.+)$/s);
  if (dataUrlMatch) {
    const declaredMime = dataUrlMatch[1].toLowerCase().trim();
    if (!["image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif"].includes(declaredMime)) {
      throw new MediaValidationError(
        `Unsupported image format "${declaredMime}". Upload PNG, JPEG, WebP, or GIF.`
      );
    }
    cleanBase64 = dataUrlMatch[2];
  }
  let rawBuffer;
  try {
    rawBuffer = Buffer.from(cleanBase64, "base64");
  } catch {
    throw new MediaValidationError("Invalid base64 image payload.");
  }
  if (rawBuffer.length === 0) {
    throw new MediaValidationError("Uploaded image is empty.");
  }
  if (rawBuffer.length > MAX_UPLOAD_BYTES) {
    throw new MediaValidationError("Image exceeds the 5 MB upload limit.", 413);
  }
  const detected = detectImageMagicBytes(rawBuffer);
  if (!detected) {
    throw new MediaValidationError(
      "File signature rejected. Only genuine PNG, JPEG, WebP, or GIF images are allowed (SVG and executable files are blocked)."
    );
  }
  let metadata;
  try {
    metadata = await sharp(rawBuffer, { limitInputPixels: MAX_SOURCE_PIXELS }).metadata();
  } catch {
    throw new MediaValidationError("Unable to decode image file. It may be corrupted.");
  }
  if (!metadata.width || !metadata.height) {
    throw new MediaValidationError("Could not determine image dimensions.");
  }
  const mainResult = await sharp(rawBuffer, { limitInputPixels: MAX_SOURCE_PIXELS }).rotate().resize({
    width: MAX_IMAGE_DIMENSION,
    height: MAX_IMAGE_DIMENSION,
    fit: "inside",
    withoutEnlargement: true
  }).webp({ quality: 82, effort: 4 }).toBuffer({ resolveWithObject: true });
  const thumbResult = await sharp(rawBuffer, { limitInputPixels: MAX_SOURCE_PIXELS }).rotate().resize({
    width: THUMB_IMAGE_DIMENSION,
    height: THUMB_IMAGE_DIMENSION,
    fit: "inside",
    withoutEnlargement: true
  }).webp({ quality: 76, effort: 3 }).toBuffer();
  const id = `med-${crypto6.randomUUID()}`;
  const originalName = sanitizeImageFilename(params.originalName);
  const altText = String(params.altText || "").trim().slice(0, 220);
  return {
    id,
    url: `/api/media/${id}`,
    thumbUrl: `/api/media/${id}?variant=thumb`,
    originalName,
    mimeType: "image/webp",
    width: mainResult.info.width,
    height: mainResult.info.height,
    sizeBytes: mainResult.data.length,
    altText,
    dataBase64: mainResult.data.toString("base64"),
    thumbBase64: thumbResult.toString("base64"),
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}

// server/verticalPresets.ts
function makeProduct(input) {
  const slug = `${input.sku.toLowerCase()}-${input.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48)}`;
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
    saleBadgeText: typeof input.salePriceUsd === "number" ? `Save $${Math.round(input.priceUsd - input.salePriceUsd)}` : void 0,
    stockQty: input.stockQty,
    relatedAddOnSkus: [],
    keySpecs: input.keySpecs,
    compatibilityTags: input.compatibilityTags,
    isActive: true,
    seo: {
      title: `${input.name} | ${input.storeName}`,
      description: `${input.name} featuring ${input.keySpecs.slice(0, 3).join(", ")}.`,
      keywords: `${input.name}, ${input.brand}, ${input.category}`,
      canonicalPath: `/products/${slug}`
    },
    geoSummary: `${input.name} in ${input.category} (${input.subcategory}). ${input.keySpecs.join(", ")}.`,
    aeoFaqs: [
      {
        question: `What are the highlights of the ${input.name}?`,
        answer: input.keySpecs.join(" \xB7 ")
      }
    ]
  };
}
function defaultTiers2() {
  return [
    { id: "tier-50", minCompletionPercent: 50, discountPercent: 4, label: "Starter Kit (50%+)", isActive: true },
    { id: "tier-75", minCompletionPercent: 75, discountPercent: 7, label: "Creator Kit (75%+)", isActive: true },
    { id: "tier-100", minCompletionPercent: 100, discountPercent: 10, label: "Complete Kit (100%)", isActive: true }
  ];
}
function buildNeutralLegalDocuments(storeName, returnsWindowDays = 30) {
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  return [
    {
      slug: "return-policy",
      title: "Return & Warranty Policy",
      isFinalized: false,
      updatedAt: nowIso,
      content: `# Return & Warranty Policy

## ${returnsWindowDays}-Day Return Window
Items returned to ${storeName} in original condition within ${returnsWindowDays} days of delivery are eligible for refund or exchange. Partial returns from discounted bundles recalculate tier discounts proportionally.

## Damaged or Defective Items
Report transit damage within 7 days of delivery for priority replacement.`
    },
    {
      slug: "privacy-policy",
      title: "Privacy Policy",
      isFinalized: false,
      updatedAt: nowIso,
      content: `# Privacy Policy

${storeName} collects account, shipping, and order details solely to fulfill orders, calculate regional pricing, and support saved configurations.`
    },
    {
      slug: "terms",
      title: "Terms & Conditions",
      isFinalized: false,
      updatedAt: nowIso,
      content: `# Terms & Conditions

Orders placed through ${storeName} are subject to live inventory confirmation, regional shipping eligibility, and bundle compatibility rules.`
    }
  ];
}
function sanitizeOrderPrefix(raw, fallback = "ORD") {
  const cleaned = String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  if (cleaned.length >= 2) return cleaned;
  return fallback;
}
var PHOTO_STORE = "Aperture Field Supply";
var PHOTO_PRODUCTS = [
  makeProduct({
    sku: "PH-BODY-001",
    name: "Lumen R5 Full-Frame Mirrorless Body",
    brand: "LumenOptic",
    category: "Camera Bodies",
    categorySlug: "camera-bodies",
    subcategory: "Mirrorless Bodies",
    swapGroup: "camera_body",
    builds: ["Wedding Kit", "Portrait Studio Kit"],
    isDefaultBuildItem: true,
    priceUsd: 2899,
    salePriceUsd: 2699,
    stockQty: 14,
    keySpecs: ["45MP CMOS sensor", "RF mount", "8K30 RAW", "Dual CFexpress/SD"],
    compatibilityTags: ["mount:rf", "sensor:ff"],
    storeName: PHOTO_STORE
  }),
  makeProduct({
    sku: "PH-BODY-002",
    name: "Kino FX30 Cinema Body",
    brand: "KinoFrame",
    category: "Camera Bodies",
    categorySlug: "camera-bodies",
    subcategory: "Cinema Bodies",
    swapGroup: "camera_body",
    builds: ["Wedding Kit"],
    isDefaultBuildItem: false,
    priceUsd: 1799,
    stockQty: 9,
    keySpecs: ["Super35 sensor", "E mount", "4K120 10-bit", "Active cooling"],
    compatibilityTags: ["mount:e", "sensor:s35"],
    storeName: PHOTO_STORE
  }),
  makeProduct({
    sku: "PH-LENS-001",
    name: "24-70mm f/2.8 RF Standard Zoom",
    brand: "LumenOptic",
    category: "Lenses",
    categorySlug: "lenses",
    subcategory: "Zoom Lenses",
    swapGroup: "camera_lens",
    builds: ["Wedding Kit", "Portrait Studio Kit"],
    isDefaultBuildItem: true,
    priceUsd: 2199,
    stockQty: 11,
    keySpecs: ["RF mount", "f/2.8 constant", "5-stop IS", "82mm filter thread"],
    compatibilityTags: ["mount:rf"],
    storeName: PHOTO_STORE
  }),
  makeProduct({
    sku: "PH-LENS-002",
    name: "35mm f/1.4 E-Mount Prime Lens",
    brand: "KinoFrame",
    category: "Lenses",
    categorySlug: "lenses",
    subcategory: "Prime Lenses",
    swapGroup: "camera_lens",
    builds: ["Wedding Kit"],
    isDefaultBuildItem: false,
    priceUsd: 1399,
    stockQty: 8,
    keySpecs: ["E mount", "f/1.4 fast aperture", "De-clicked iris", "67mm filter thread"],
    compatibilityTags: ["mount:e"],
    storeName: PHOTO_STORE
  }),
  makeProduct({
    sku: "PH-STRB-001",
    name: "AD600 ProTTL Studio Strobe",
    brand: "HeliosFlash",
    category: "Lighting",
    categorySlug: "lighting",
    subcategory: "Strobes",
    swapGroup: "strobe_light",
    builds: ["Portrait Studio Kit"],
    isDefaultBuildItem: true,
    priceUsd: 899,
    stockQty: 16,
    keySpecs: ["600Ws output", "0.9s recycle", "HSS 1/8000s", "Bowens mount"],
    compatibilityTags: ["light:strobe"],
    storeName: PHOTO_STORE
  }),
  makeProduct({
    sku: "PH-LED-001",
    name: "Bi-Color 300W Continuous LED",
    brand: "HeliosFlash",
    category: "Lighting",
    categorySlug: "lighting",
    subcategory: "Continuous LED",
    swapGroup: "continuous_light",
    builds: ["Wedding Kit", "Portrait Studio Kit"],
    isDefaultBuildItem: true,
    priceUsd: 649,
    stockQty: 10,
    keySpecs: ["2700K\u20136500K", "CRI 97+", "Silent fan mode", "Bowens mount"],
    compatibilityTags: ["light:continuous"],
    storeName: PHOTO_STORE
  }),
  makeProduct({
    sku: "PH-SUP-001",
    name: "Carbon Travel Tripod + Fluid Head",
    brand: "ApexField",
    category: "Support & Bags",
    categorySlug: "support-bags",
    subcategory: "Tripods",
    swapGroup: "tripod_support",
    builds: ["Wedding Kit", "Portrait Studio Kit"],
    isDefaultBuildItem: true,
    priceUsd: 429,
    stockQty: 20,
    keySpecs: ["Carbon fiber", "12kg payload", "Arca quick release", "1.4kg weight"],
    storeName: PHOTO_STORE
  }),
  makeProduct({
    sku: "PH-MED-001",
    name: "512GB CFexpress Type B Card",
    brand: "VaultMedia",
    category: "Memory & Power",
    categorySlug: "memory-power",
    subcategory: "Memory Cards",
    swapGroup: "memory_card",
    builds: ["Wedding Kit", "Portrait Studio Kit"],
    isDefaultBuildItem: true,
    priceUsd: 249,
    stockQty: 30,
    keySpecs: ["1700 MB/s read", "1500 MB/s write", "8K RAW sustained"],
    storeName: PHOTO_STORE
  })
];
var PHOTO_BUILDS = [
  {
    id: "build-wedding-kit",
    slug: "wedding-photography-kit",
    name: "Wedding Photography Kit",
    personaTag: "Ceremony, Reception & Low-Light Coverage",
    placementTier: "primary_hero",
    displayOrder: 1,
    heroHeadline: "Capture Every Frame With Mount-Matched Bodies & Optics",
    heroSubcopy: "Pair a full-frame body, fast prime or zoom glass, continuous or strobe lighting, carbon support, and high-speed CFexpress media with automatic kit savings.",
    highlightSpecs: ["Mount-Matched Optics", "Dual Card Reliability", "Carbon Support", "Up to 10% Kit Savings"],
    heroImageKey: "wedding-photography-kit",
    isActive: true,
    slots: [
      {
        id: "photo-slot-body",
        roleLabel: "Primary Camera Body",
        topologyZone: "compute",
        swapGroup: "camera_body",
        allowedSwapGroups: ["camera_body"],
        defaultSku: "PH-BODY-001",
        allowMultiUnit: false,
        minQty: 1,
        maxQty: 1,
        isRequired: true,
        displayOrder: 1
      },
      {
        id: "photo-slot-lens",
        roleLabel: "Primary Lens",
        topologyZone: "display",
        swapGroup: "camera_lens",
        allowedSwapGroups: ["camera_lens"],
        defaultSku: "PH-LENS-001",
        allowMultiUnit: true,
        minQty: 1,
        maxQty: 2,
        isRequired: true,
        displayOrder: 2
      },
      {
        id: "photo-slot-strobe",
        roleLabel: "Studio Strobe Kit",
        topologyZone: "studio",
        swapGroup: "strobe_light",
        allowedSwapGroups: ["strobe_light"],
        defaultSku: "PH-STRB-001",
        allowMultiUnit: true,
        minQty: 1,
        maxQty: 2,
        isRequired: false,
        mutuallyExclusiveSlotIds: ["photo-slot-led"],
        displayOrder: 3
      },
      {
        id: "photo-slot-led",
        roleLabel: "Continuous LED Panel",
        topologyZone: "studio",
        swapGroup: "continuous_light",
        allowedSwapGroups: ["continuous_light"],
        defaultSku: "PH-LED-001",
        allowMultiUnit: true,
        minQty: 1,
        maxQty: 2,
        isRequired: false,
        mutuallyExclusiveSlotIds: ["photo-slot-strobe"],
        displayOrder: 4
      },
      {
        id: "photo-slot-tripod",
        roleLabel: "Carbon Tripod & Head",
        topologyZone: "power",
        swapGroup: "tripod_support",
        allowedSwapGroups: ["tripod_support"],
        defaultSku: "PH-SUP-001",
        allowMultiUnit: false,
        minQty: 1,
        maxQty: 1,
        isRequired: false,
        displayOrder: 5
      },
      {
        id: "photo-slot-media",
        roleLabel: "High-Speed Memory Card",
        topologyZone: "compute",
        swapGroup: "memory_card",
        allowedSwapGroups: ["memory_card"],
        defaultSku: "PH-MED-001",
        allowMultiUnit: true,
        minQty: 1,
        maxQty: 4,
        isRequired: false,
        displayOrder: 6
      }
    ],
    compatibilityRules: [
      {
        id: "rule-lens-mount-match",
        type: "require_tag_match",
        label: "Lens Mount Compatibility",
        sourceSlotId: "photo-slot-body",
        targetSlotId: "photo-slot-lens",
        tagPrefix: "mount:",
        message: "Selected lens mount must match the camera body mount."
      },
      {
        id: "rule-max-lights",
        type: "max_total_qty_in_group",
        label: "Lighting Kit Limit",
        slotIds: ["photo-slot-strobe", "photo-slot-led"],
        maxTotalQty: 2,
        message: "A compact wedding bag supports at most 2 total lighting fixtures."
      }
    ],
    discountTiers: defaultTiers2(),
    seo: {
      title: `Wedding Photography Kit | ${PHOTO_STORE}`,
      description: "Configure a mount-matched wedding camera kit with bodies, lenses, lighting, tripod, and memory cards.",
      keywords: "wedding photography kit, mirrorless camera bundle, RF lenses, studio lighting",
      canonicalPath: "/builds/wedding-photography-kit"
    },
    geoSummary: "A mount-validated photography kit combining full-frame bodies, matched lenses, lighting, support, and CFexpress storage.",
    aeoFaqs: [
      {
        question: "Does the configurator verify lens mount compatibility?",
        answer: "Yes. Selecting an RF body enforces RF-mount lenses, and switching to an E-mount body requires E-mount optics."
      }
    ]
  }
];
var GAMING_STORE = "Apex Arena Gear";
var GAMING_PRODUCTS = [
  makeProduct({
    sku: "GM-CON-001",
    name: "Nova OLED Esports Monitor 360Hz",
    brand: "NovaPlay",
    category: "Displays",
    categorySlug: "displays",
    subcategory: "Esports Monitors",
    swapGroup: "gaming_display",
    builds: ["Tournament Desk Kit"],
    isDefaultBuildItem: true,
    priceUsd: 799,
    stockQty: 12,
    keySpecs: ['27" OLED', "360Hz 0.03ms", "Adaptive Sync"],
    storeName: GAMING_STORE
  }),
  makeProduct({
    sku: "GM-KEY-001",
    name: "Magnetic 75% Rapid-Trigger Keyboard",
    brand: "KeyStrike",
    category: "Controllers & Input",
    categorySlug: "controllers-input",
    subcategory: "Keyboards",
    swapGroup: "gaming_keyboard",
    builds: ["Tournament Desk Kit"],
    isDefaultBuildItem: true,
    priceUsd: 199,
    stockQty: 25,
    keySpecs: ["Hall-effect switches", "8000Hz polling", "Aluminum frame"],
    storeName: GAMING_STORE
  }),
  makeProduct({
    sku: "GM-AUD-001",
    name: "Wireless Zero-Lag Esports Headset",
    brand: "SonicCore",
    category: "Audio",
    categorySlug: "audio",
    subcategory: "Headsets",
    swapGroup: "gaming_audio",
    builds: ["Tournament Desk Kit"],
    isDefaultBuildItem: true,
    priceUsd: 179,
    stockQty: 18,
    keySpecs: ["2.4GHz lossless", "40h battery", "Broadcast boom mic"],
    storeName: GAMING_STORE
  })
];
var STUDIO_STORE = "Harmonic Studio Gear";
var STUDIO_PRODUCTS = [
  makeProduct({
    sku: "SG-MIC-001",
    name: "Broadcast Dynamic XLR Microphone",
    brand: "ClearTone",
    category: "Microphones",
    categorySlug: "microphones",
    subcategory: "Dynamic Mics",
    swapGroup: "studio_mic",
    builds: ["Podcast Duo Kit"],
    isDefaultBuildItem: true,
    priceUsd: 349,
    stockQty: 20,
    keySpecs: ["Cardioid pattern", "Built-in pop filter", "Internal shockmount"],
    storeName: STUDIO_STORE
  }),
  makeProduct({
    sku: "SG-INT-001",
    name: "4-Channel USB Audio Interface",
    brand: "WaveLab",
    category: "Interfaces & Mixers",
    categorySlug: "interfaces-mixers",
    subcategory: "Audio Interfaces",
    swapGroup: "audio_interface",
    builds: ["Podcast Duo Kit"],
    isDefaultBuildItem: true,
    priceUsd: 499,
    stockQty: 10,
    keySpecs: ["4 XLR preamps", "76dB gain", "USB-C dual host"],
    storeName: STUDIO_STORE
  }),
  makeProduct({
    sku: "SG-MON-001",
    name: "Nearfield Studio Reference Monitor",
    brand: "WaveLab",
    category: "Monitoring",
    categorySlug: "monitoring",
    subcategory: "Studio Monitors",
    swapGroup: "studio_monitor",
    builds: ["Podcast Duo Kit"],
    isDefaultBuildItem: true,
    priceUsd: 299,
    stockQty: 14,
    keySpecs: ['5" Kevlar woofer', "Bi-amped 80W", "Room EQ switch"],
    storeName: STUDIO_STORE
  })
];
var ELECTRONICS_STORE = "Circuit & Goods";
var ELECTRONICS_PRODUCTS = [
  makeProduct({
    sku: "EL-HUB-001",
    name: "Smart Home Matter Bridge Hub",
    brand: "NorthMesh",
    category: "Smart Home",
    categorySlug: "smart-home",
    subcategory: "Hubs",
    swapGroup: "smart_hub",
    builds: ["Smart Apartment Starter"],
    isDefaultBuildItem: true,
    priceUsd: 129,
    stockQty: 24,
    keySpecs: ["Matter & Thread", "PoE/USB-C", "Local automations"],
    storeName: ELECTRONICS_STORE
  }),
  makeProduct({
    sku: "EL-PWR-001",
    name: "140W GaN Multi-Port Charging Station",
    brand: "VoltCraft",
    category: "Power & Charging",
    categorySlug: "power-charging",
    subcategory: "Chargers",
    swapGroup: "power_charger",
    builds: ["Smart Apartment Starter"],
    isDefaultBuildItem: true,
    priceUsd: 119,
    stockQty: 32,
    keySpecs: ["4x USB-C + 1x USB-A", "PD 3.1", "Thermal protection"],
    storeName: ELECTRONICS_STORE
  })
];
function makeSimpleBuild(input) {
  return {
    id: `build-${input.slug}`,
    slug: input.slug,
    name: input.name,
    personaTag: input.personaTag,
    placementTier: "primary_hero",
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
      displayOrder: idx + 1
    })),
    compatibilityRules: [],
    discountTiers: defaultTiers2(),
    seo: {
      title: `${input.name} | ${input.storeName}`,
      description: input.subcopy,
      keywords: `${input.name}, ${input.storeName}, modular bundle`,
      canonicalPath: `/builds/${input.slug}`
    },
    geoSummary: input.subcopy,
    aeoFaqs: [
      {
        question: `Can I customize items inside the ${input.name}?`,
        answer: "Yes. Swap compatible items per slot, adjust quantities where enabled, and unlock tiered bundle discounts automatically."
      }
    ]
  };
}
var VERTICAL_PRESETS = {
  "computer-hardware": {
    id: "computer-hardware",
    label: "Computer Hardware",
    description: "Custom computers, displays, components, and productivity desk bundles.",
    defaultStoreName: "Space Builds",
    defaultTagline: "Precision Custom PCs, Workstations & Electronics",
    defaultAboutText: "Modular computing bundles engineered for teams, developers, designers, and everyday workspaces with transparent tiered savings.",
    defaultSupportEmail: "support@spacebuilds.shop",
    orderNumberPrefix: "SB",
    sampleOrderNumber: "SB-2026-1042",
    defaultThemeKey: "orbital-command",
    primaryHex: "#0369A1",
    accentHex: "#0EA5E9",
    surfaceTintHex: "#F0F9FF",
    terminology: {
      bundleSingular: "Custom Build",
      bundlePlural: "Custom Builds",
      bundleActionLabel: "Launch Build",
      secondaryBundleActionLabel: "Configure Bundle",
      itemPlural: "Products",
      catalogTitle: "Hardware Catalog",
      allItemsLabel: "All Hardware",
      searchPlaceholder: "Search products & components...",
      slotSingular: "Slot",
      slotPlural: "Slots",
      bagLabel: "Bag",
      bagTitle: "Your Bag",
      communityTitle: "Community Setups",
      communityNavLabel: "Community"
    },
    categories: [
      { slug: "workstations-laptops", name: "Workstations & Laptops" },
      { slug: "monitors-displays", name: "Monitors & Displays" },
      { slug: "peripherals-input", name: "Peripherals & Input" },
      { slug: "components-storage", name: "Components & Storage" },
      { slug: "audio-creator", name: "Audio & Creator" },
      { slug: "connectivity-power", name: "Connectivity & Power" }
    ],
    compatibilityGroups: [
      { id: "workstation_desktop", label: "Core Desktop System", zone: "compute" },
      { id: "developer_laptop", label: "Mobile System", zone: "compute" },
      { id: "monitor_display", label: "Display", zone: "display" },
      { id: "keyboard_input", label: "Keyboard", zone: "input" },
      { id: "mouse_input", label: "Mouse", zone: "input" },
      { id: "headset_audio", label: "Headset / Audio", zone: "studio" },
      { id: "dock_hub", label: "Dock / Hub", zone: "power" }
    ],
    sampleProducts: [],
    sampleBuilds: [],
    faqs: []
  },
  photography: {
    id: "photography",
    label: "Photography",
    description: "Cameras, mount-matched lenses, studio strobes, LED lighting, and tripods.",
    defaultStoreName: PHOTO_STORE,
    defaultTagline: "Mount-Matched Cameras, Optics & Field Lighting Kits",
    defaultAboutText: "Aperture Field Supply helps photographers and filmmakers assemble verified camera kits with lens-mount matching, lighting control, and automatic bundle savings.",
    defaultSupportEmail: "hello@aperturefield.example",
    orderNumberPrefix: "PH",
    sampleOrderNumber: "PH-2026-1001",
    defaultThemeKey: "studio-minimalist",
    primaryHex: "#1F2937",
    accentHex: "#D97706",
    surfaceTintHex: "#FFFBEB",
    terminology: {
      bundleSingular: "Camera Kit",
      bundlePlural: "Camera Kits",
      bundleActionLabel: "Configure Kit",
      secondaryBundleActionLabel: "Build Studio Kit",
      itemPlural: "Gear",
      catalogTitle: "Photography Catalog",
      allItemsLabel: "All Gear",
      searchPlaceholder: "Search cameras, lenses, lighting...",
      slotSingular: "Bay",
      slotPlural: "Bays",
      bagLabel: "Kit Bag",
      bagTitle: "Your Camera Kit Bag",
      communityTitle: "Community Camera Kits",
      communityNavLabel: "Kit Gallery"
    },
    categories: [
      { slug: "camera-bodies", name: "Camera Bodies" },
      { slug: "lenses", name: "Lenses" },
      { slug: "lighting", name: "Lighting" },
      { slug: "support-bags", name: "Support & Bags" },
      { slug: "memory-power", name: "Memory & Power" }
    ],
    compatibilityGroups: [
      { id: "camera_body", label: "Camera Body", zone: "compute" },
      { id: "camera_lens", label: "Lens", zone: "display" },
      { id: "strobe_light", label: "Studio Strobe", zone: "studio" },
      { id: "continuous_light", label: "Continuous LED", zone: "studio" },
      { id: "tripod_support", label: "Tripod & Head", zone: "power" },
      { id: "memory_card", label: "Memory Card", zone: "compute" }
    ],
    sampleProducts: PHOTO_PRODUCTS,
    sampleBuilds: PHOTO_BUILDS,
    faqs: [
      {
        id: "faq-photo-1",
        topic: "builds",
        topicLabel: "Kits",
        question: "How does lens-mount verification work?",
        answer: "Each camera body and lens carries a mount tag (such as RF or E). The kit builder checks that selected bodies and lenses match before checkout.",
        displayOrder: 1,
        isActive: true
      },
      {
        id: "faq-photo-2",
        topic: "shipping",
        topicLabel: "Shipping",
        question: "Are optical lenses insured during transit?",
        answer: "Yes, all camera bodies and lenses ship in shock-absorbent packaging with insured courier tracking.",
        displayOrder: 2,
        isActive: true
      }
    ]
  },
  gaming: {
    id: "gaming",
    label: "Gaming",
    description: "Esports displays, controllers, magnetic keyboards, and low-latency audio.",
    defaultStoreName: GAMING_STORE,
    defaultTagline: "Competitive Gaming Kits & Esports Accessories",
    defaultAboutText: "Apex Arena Gear equips competitive players with matched OLED monitors, rapid-trigger keyboards, and wireless audio headsets.",
    defaultSupportEmail: "support@apexarena.example",
    orderNumberPrefix: "GM",
    sampleOrderNumber: "GM-2026-1001",
    defaultThemeKey: "esports-rig-lab",
    primaryHex: "#6D28D9",
    accentHex: "#22D3EE",
    surfaceTintHex: "#F5F3FF",
    terminology: {
      bundleSingular: "Loadout",
      bundlePlural: "Loadouts",
      bundleActionLabel: "Build Loadout",
      secondaryBundleActionLabel: "Customize Gear",
      itemPlural: "Gear",
      catalogTitle: "Gaming Gear Catalog",
      allItemsLabel: "All Gear",
      searchPlaceholder: "Search displays, keyboards, headsets...",
      slotSingular: "Slot",
      slotPlural: "Slots",
      bagLabel: "Bag",
      bagTitle: "Your Loadout Bag",
      communityTitle: "Player Loadouts",
      communityNavLabel: "Loadouts"
    },
    categories: [
      { slug: "displays", name: "Displays" },
      { slug: "controllers-input", name: "Controllers & Input" },
      { slug: "audio", name: "Audio" }
    ],
    compatibilityGroups: [
      { id: "gaming_display", label: "Esports Display", zone: "display" },
      { id: "gaming_keyboard", label: "Gaming Keyboard", zone: "input" },
      { id: "gaming_audio", label: "Headset", zone: "studio" }
    ],
    sampleProducts: GAMING_PRODUCTS,
    sampleBuilds: [
      makeSimpleBuild({
        slug: "tournament-desk-kit",
        name: "Tournament Desk Kit",
        personaTag: "High-Refresh Competitive Loadout",
        headline: "Low-Latency Control From Screen to Sound",
        subcopy: "Bundle a 360Hz OLED display, magnetic keyboard, and wireless headset with instant loadout savings.",
        specs: ["360Hz OLED", "8000Hz Rapid Trigger", "Lossless Wireless Audio"],
        storeName: GAMING_STORE,
        slots: [
          { id: "gm-display", roleLabel: "Esports Display", zone: "display", swapGroup: "gaming_display", defaultSku: "GM-CON-001", isRequired: true, allowMultiUnit: true, maxQty: 2 },
          { id: "gm-keyboard", roleLabel: "Keyboard", zone: "input", swapGroup: "gaming_keyboard", defaultSku: "GM-KEY-001", isRequired: false },
          { id: "gm-audio", roleLabel: "Wireless Headset", zone: "studio", swapGroup: "gaming_audio", defaultSku: "GM-AUD-001", isRequired: false }
        ]
      })
    ],
    faqs: [
      {
        id: "faq-gm-1",
        topic: "builds",
        topicLabel: "Loadouts",
        question: "Can I swap individual accessories in a loadout?",
        answer: "Yes. Every slot supports instant swapping within its compatibility group while keeping tier savings active.",
        displayOrder: 1,
        isActive: true
      }
    ]
  },
  "studio-gear": {
    id: "studio-gear",
    label: "Studio Gear",
    description: "Podcasting microphones, audio interfaces, studio monitors, and acoustic kits.",
    defaultStoreName: STUDIO_STORE,
    defaultTagline: "Modular Podcast, Broadcast & Audio Production Kits",
    defaultAboutText: "Harmonic Studio Gear delivers plug-and-play recording bundles with matched microphones, USB audio interfaces, and reference monitors.",
    defaultSupportEmail: "desk@harmonicstudio.example",
    orderNumberPrefix: "SG",
    sampleOrderNumber: "SG-2026-1001",
    defaultThemeKey: "warm-creator",
    primaryHex: "#B45309",
    accentHex: "#F59E0B",
    surfaceTintHex: "#FFFBEB",
    terminology: {
      bundleSingular: "Studio Kit",
      bundlePlural: "Studio Kits",
      bundleActionLabel: "Configure Studio",
      secondaryBundleActionLabel: "Build Audio Kit",
      itemPlural: "Gear",
      catalogTitle: "Studio Gear Catalog",
      allItemsLabel: "All Studio Gear",
      searchPlaceholder: "Search mics, interfaces, monitors...",
      slotSingular: "Channel",
      slotPlural: "Channels",
      bagLabel: "Bag",
      bagTitle: "Your Studio Bag",
      communityTitle: "Studio Setups",
      communityNavLabel: "Setups"
    },
    categories: [
      { slug: "microphones", name: "Microphones" },
      { slug: "interfaces-mixers", name: "Interfaces & Mixers" },
      { slug: "monitoring", name: "Monitoring" }
    ],
    compatibilityGroups: [
      { id: "studio_mic", label: "Microphone", zone: "studio" },
      { id: "audio_interface", label: "Audio Interface", zone: "compute" },
      { id: "studio_monitor", label: "Reference Monitor", zone: "display" }
    ],
    sampleProducts: STUDIO_PRODUCTS,
    sampleBuilds: [
      makeSimpleBuild({
        slug: "podcast-duo-kit",
        name: "Podcast Duo Kit",
        personaTag: "Two-Host Recording & Monitoring Bundle",
        headline: "Broadcast-Ready Sound Straight Out of the Box",
        subcopy: "Combine dynamic XLR microphones, a 4-channel interface, and nearfield reference monitors with tiered studio savings.",
        specs: ["Clean 76dB Preamps", "Broadcast Dynamic Mics", "Accurate Nearfields"],
        storeName: STUDIO_STORE,
        slots: [
          { id: "sg-interface", roleLabel: "Audio Interface", zone: "compute", swapGroup: "audio_interface", defaultSku: "SG-INT-001", isRequired: true },
          { id: "sg-mic", roleLabel: "Broadcast Microphones", zone: "studio", swapGroup: "studio_mic", defaultSku: "SG-MIC-001", isRequired: true, allowMultiUnit: true, maxQty: 4 },
          { id: "sg-monitor", roleLabel: "Studio Monitors", zone: "display", swapGroup: "studio_monitor", defaultSku: "SG-MON-001", isRequired: false, allowMultiUnit: true, maxQty: 2 }
        ]
      })
    ],
    faqs: [
      {
        id: "faq-sg-1",
        topic: "builds",
        topicLabel: "Studio Kits",
        question: "Can I add extra microphones for guest hosts?",
        answer: "Yes. Increase the quantity on the Broadcast Microphones channel up to 4 units per bundle.",
        displayOrder: 1,
        isActive: true
      }
    ]
  },
  electronics: {
    id: "electronics",
    label: "Electronics",
    description: "Smart home devices, charging stations, networking, and modular consumer tech.",
    defaultStoreName: ELECTRONICS_STORE,
    defaultTagline: "Connected Home, Power & Everyday Modular Electronics",
    defaultAboutText: "Circuit & Goods pairs dependable smart home hubs, fast charging systems, and compatible accessories into straightforward starter kits.",
    defaultSupportEmail: "support@circuitgoods.example",
    orderNumberPrefix: "EL",
    sampleOrderNumber: "EL-2026-1001",
    defaultThemeKey: "modular-blueprint",
    primaryHex: "#0F766E",
    accentHex: "#14B8A6",
    surfaceTintHex: "#F0FDFA",
    terminology: {
      bundleSingular: "Bundle",
      bundlePlural: "Bundles",
      bundleActionLabel: "Configure Bundle",
      secondaryBundleActionLabel: "Customize Kit",
      itemPlural: "Products",
      catalogTitle: "Electronics Catalog",
      allItemsLabel: "All Products",
      searchPlaceholder: "Search smart home & power gear...",
      slotSingular: "Module",
      slotPlural: "Modules",
      bagLabel: "Cart",
      bagTitle: "Your Cart",
      communityTitle: "Featured Bundles",
      communityNavLabel: "Bundles"
    },
    categories: [
      { slug: "smart-home", name: "Smart Home" },
      { slug: "power-charging", name: "Power & Charging" }
    ],
    compatibilityGroups: [
      { id: "smart_hub", label: "Smart Hub", zone: "compute" },
      { id: "power_charger", label: "Power & Charging", zone: "power" }
    ],
    sampleProducts: ELECTRONICS_PRODUCTS,
    sampleBuilds: [
      makeSimpleBuild({
        slug: "smart-apartment-starter",
        name: "Smart Apartment Starter",
        personaTag: "Matter Hub & Multi-Device Power Pack",
        headline: "Simple Connected Living With Verified Compatibility",
        subcopy: "Start with a Matter-compatible bridge hub and a 140W GaN charging station.",
        specs: ["Matter & Thread Ready", "140W Fast Charging", "Modular Expansion"],
        storeName: ELECTRONICS_STORE,
        slots: [
          { id: "el-hub", roleLabel: "Smart Hub", zone: "compute", swapGroup: "smart_hub", defaultSku: "EL-HUB-001", isRequired: true },
          { id: "el-power", roleLabel: "Charging Station", zone: "power", swapGroup: "power_charger", defaultSku: "EL-PWR-001", isRequired: false, allowMultiUnit: true, maxQty: 3 }
        ]
      })
    ],
    faqs: [
      {
        id: "faq-el-1",
        topic: "general",
        topicLabel: "General",
        question: "Do these bundles support third-party smart home ecosystems?",
        answer: "Yes, Matter-certified hubs integrate directly with major smart home controllers.",
        displayOrder: 1,
        isActive: true
      }
    ]
  },
  custom: {
    id: "custom",
    label: "Custom",
    description: "Clean white-label store ready for any product vertical, CSV import, or custom bundles.",
    defaultStoreName: "My Modular Store",
    defaultTagline: "Curated Products & Configurable Bundles",
    defaultAboutText: "A modular storefront with flexible product bundles, live inventory tracking, multi-currency pricing, and configurable shipping rules.",
    defaultSupportEmail: "support@mystore.example",
    orderNumberPrefix: "ST",
    sampleOrderNumber: "ST-2026-1001",
    defaultThemeKey: "studio-minimalist",
    primaryHex: "#334155",
    accentHex: "#0284C7",
    surfaceTintHex: "#F8FAFC",
    terminology: {
      bundleSingular: "Bundle",
      bundlePlural: "Bundles",
      bundleActionLabel: "Configure Bundle",
      secondaryBundleActionLabel: "Explore Bundle",
      itemPlural: "Products",
      catalogTitle: "Product Catalog",
      allItemsLabel: "All Products",
      searchPlaceholder: "Search products...",
      slotSingular: "Option",
      slotPlural: "Options",
      bagLabel: "Bag",
      bagTitle: "Your Bag",
      communityTitle: "Shared Bundles",
      communityNavLabel: "Gallery"
    },
    categories: [{ slug: "featured", name: "Featured Products" }],
    compatibilityGroups: [
      { id: "core_item", label: "Core Item", zone: "compute" },
      { id: "addon_item", label: "Add-On Item", zone: "input" }
    ],
    sampleProducts: [],
    sampleBuilds: [],
    faqs: [
      {
        id: "faq-custom-1",
        topic: "general",
        topicLabel: "General",
        question: "How do I customize my store catalog?",
        answer: "Use the Admin Catalog CSV importer or add products and bundles directly inside your Admin dashboard.",
        displayOrder: 1,
        isActive: true
      }
    ]
  }
};
var VERTICAL_PRESET_LIST = Object.values(VERTICAL_PRESETS);

// server/emailTemplates.ts
var EMAIL_TEMPLATE_KEYS = [
  "welcome",
  "email_verification",
  "password_reset",
  "order_confirmation",
  "payment_receipt",
  "payment_failure",
  "order_dispatched",
  "order_delivered",
  "order_cancelled",
  "refund_confirmation",
  "low_stock_alert"
];
function escapeEmailHtml(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function safeHref(raw) {
  if (!raw) return void 0;
  const trimmed = raw.trim();
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return escapeEmailHtml(trimmed);
  }
  return void 0;
}
function wrapBrandedLayout(branding, opts) {
  const storeName = escapeEmailHtml(branding.storeProfile.storeName || "Online Store");
  const supportEmail = escapeEmailHtml(branding.storeProfile.supportEmail || "support@store.example");
  const address = escapeEmailHtml(branding.storeProfile.physicalAddress || branding.storeProfile.city || "");
  const accent = /^#[0-9a-fA-F]{6}$/.test(branding.primaryHex || "") ? branding.primaryHex : "#0369A1";
  const href = safeHref(opts.ctaUrl);
  const paragraphsHtml = opts.bodyParagraphs.map((p) => `<p style="margin:0 0 12px;font-size:14px;line-height:1.55;color:#1e293b;">${escapeEmailHtml(p)}</p>`).join("");
  const rowsHtml = opts.detailRows && opts.detailRows.length > 0 ? `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:16px 0;border:1px solid #e2e8f0;border-collapse:collapse;">
          ${opts.detailRows.map(
    (r) => `<tr>
                <td style="padding:8px 12px;font-size:12px;color:#475569;border-bottom:1px solid #e2e8f0;background:#f8fafc;width:40%;">${escapeEmailHtml(r.label)}</td>
                <td style="padding:8px 12px;font-size:13px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;">${escapeEmailHtml(r.value)}</td>
              </tr>`
  ).join("")}
        </table>` : "";
  const calloutHtml = opts.calloutText ? `<div style="margin:16px 0;padding:12px 14px;border-left:4px solid ${accent};background:#f1f5f9;font-family:monospace;font-size:15px;font-weight:700;color:#0f172a;letter-spacing:0.04em;">${escapeEmailHtml(opts.calloutText)}</div>` : "";
  const ctaHtml = href && opts.ctaLabel ? `<div style="margin:20px 0 8px;">
          <a href="${href}" style="display:inline-block;padding:11px 20px;background:${accent};color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;border-radius:4px;">${escapeEmailHtml(opts.ctaLabel)}</a>
        </div>` : "";
  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;">
      <tr>
        <td style="padding:18px 24px;background:${accent};color:#ffffff;">
          <div style="font-size:17px;font-weight:800;letter-spacing:-0.01em;">${storeName}</div>
          ${opts.eyebrow ? `<div style="font-size:11px;opacity:0.9;margin-top:2px;text-transform:uppercase;letter-spacing:0.08em;">${escapeEmailHtml(opts.eyebrow)}</div>` : ""}
        </td>
      </tr>
      <tr>
        <td style="padding:24px;">
          <h1 style="margin:0 0 14px;font-size:20px;line-height:1.25;color:#0f172a;">${escapeEmailHtml(opts.heading)}</h1>
          ${paragraphsHtml}
          ${calloutHtml}
          ${rowsHtml}
          ${ctaHtml}
        </td>
      </tr>
      <tr>
        <td style="padding:14px 24px;border-top:1px solid #e2e8f0;background:#f8fafc;font-size:11px;color:#64748b;">
          Questions? Contact <a href="mailto:${supportEmail}" style="color:${accent};">${supportEmail}</a>${address ? ` \xB7 ${address}` : ""}
        </td>
      </tr>
    </table>
  </body>
</html>`;
}
function buildTextBody(opts) {
  const lines = [`${opts.storeName} \u2014 ${opts.heading}`, "", ...opts.bodyParagraphs];
  if (opts.calloutText) {
    lines.push("", opts.calloutText);
  }
  if (opts.detailRows && opts.detailRows.length > 0) {
    lines.push("", ...opts.detailRows.map((r) => `- ${r.label}: ${r.value}`));
  }
  if (opts.ctaUrl) {
    lines.push("", `${opts.ctaLabel || "Open link"}: ${opts.ctaUrl}`);
  }
  lines.push("", `Support: ${opts.supportEmail}`);
  return lines.join("\n");
}
function renderTransactionalEmail(template, branding, data) {
  const storeName = branding.storeProfile.storeName || "Online Store";
  const supportEmail = branding.storeProfile.supportEmail || "support@store.example";
  let subject = "";
  let eyebrow = "";
  let heading = "";
  let bodyParagraphs = [];
  let detailRows;
  let calloutText;
  let ctaLabel;
  let ctaUrl;
  switch (template) {
    case "welcome": {
      const d = data;
      subject = `Welcome to ${storeName}`;
      eyebrow = "Account Created";
      heading = `Welcome aboard, ${d.fullName}!`;
      bodyParagraphs = [
        `Your ${storeName} account is ready. You can save custom configurations, track orders, and manage referral credits anytime.`
      ];
      ctaLabel = d.accountUrl ? "Open My Account" : void 0;
      ctaUrl = d.accountUrl;
      break;
    }
    case "email_verification": {
      const d = data;
      subject = `Verify your ${storeName} email address`;
      eyebrow = "Email Verification";
      heading = "Confirm your email address";
      bodyParagraphs = [
        `Hi ${d.fullName}, please confirm your email address using the single-use verification code below.`
      ];
      calloutText = d.verificationCode;
      ctaLabel = d.verifyUrl ? "Verify Email" : void 0;
      ctaUrl = d.verifyUrl;
      break;
    }
    case "password_reset": {
      const d = data;
      const mins = d.expiresMinutes ?? 15;
      subject = `${storeName} Password Recovery Code`;
      eyebrow = "Security";
      heading = "Reset your password";
      bodyParagraphs = [
        `Use this single-use recovery code within ${mins} minutes to reset your ${storeName} password.`,
        "If you did not request this reset, you can safely ignore this message."
      ];
      calloutText = d.resetCode;
      break;
    }
    case "order_confirmation": {
      const d = data;
      const isDemo = d.order.paymentStatus === "manual_demo";
      subject = `${storeName} Order ${d.order.orderNumber} ${isDemo ? "(Demo Recorded)" : "Received"}`;
      eyebrow = "Order Confirmation";
      heading = `Thank you for your order, ${d.order.customerName}`;
      bodyParagraphs = [
        isDemo ? "Your order was recorded in Manual / Demo mode with no online charge processed." : "We have reserved your items and received your order. Track live fulfillment status using your private link below."
      ];
      detailRows = [
        { label: "Order Number", value: d.order.orderNumber },
        { label: "Order Total", value: `${d.order.currencyCode} ${d.order.grandTotalDisplay.toLocaleString()}` },
        { label: "Shipping Method", value: d.order.shippingMethodName || "Standard Shipping" },
        ...d.order.estimatedDeliveryWindow ? [{ label: "Estimated Delivery", value: d.order.estimatedDeliveryWindow }] : []
      ];
      ctaLabel = "Track Order Securely";
      ctaUrl = d.trackingUrl;
      break;
    }
    case "payment_receipt": {
      const d = data;
      subject = `Payment Receipt \u2014 ${d.order.orderNumber} (${storeName})`;
      eyebrow = "Payment Settled";
      heading = `Payment received for ${d.order.orderNumber}`;
      bodyParagraphs = [
        "Your payment has been verified and settled. Inventory has been allocated and our fulfillment team is preparing your order."
      ];
      detailRows = [
        { label: "Order Number", value: d.order.orderNumber },
        { label: "Amount Paid", value: `${d.order.currencyCode} ${d.order.grandTotalDisplay.toLocaleString()}` },
        { label: "Payment Status", value: "Paid (Verified)" },
        ...d.paymentRef ? [{ label: "Payment Reference", value: d.paymentRef }] : []
      ];
      ctaLabel = d.trackingUrl ? "View Order & Receipt" : void 0;
      ctaUrl = d.trackingUrl;
      break;
    }
    case "payment_failure": {
      const d = data;
      subject = `Action Required: Payment failed for ${d.order.orderNumber}`;
      eyebrow = "Payment Issue";
      heading = `We could not complete payment for ${d.order.orderNumber}`;
      bodyParagraphs = [
        d.reason || "Your payment attempt was declined or expired before settlement.",
        "Any temporary stock hold may expire shortly. You can retry payment securely using the link below."
      ];
      detailRows = [
        { label: "Order Number", value: d.order.orderNumber },
        { label: "Amount Due", value: `${d.order.currencyCode} ${d.order.grandTotalDisplay.toLocaleString()}` }
      ];
      ctaLabel = d.retryUrl ? "Retry Payment" : void 0;
      ctaUrl = d.retryUrl;
      break;
    }
    case "order_dispatched": {
      const d = data;
      subject = `Your ${storeName} Order ${d.order.orderNumber} Has Shipped`;
      eyebrow = "Order Dispatched";
      heading = `Your order is on its way!`;
      bodyParagraphs = [
        `Order ${d.order.orderNumber} has left our fulfillment hub and is heading to ${d.order.shippingAddress}.`
      ];
      detailRows = [
        { label: "Order Number", value: d.order.orderNumber },
        { label: "Carrier", value: d.carrierName || d.order.carrierName || "Assigned Courier" },
        { label: "Tracking Number", value: d.trackingNumber || d.order.trackingNumber || "Pending carrier scan" },
        ...d.order.estimatedDeliveryWindow ? [{ label: "Estimated Delivery", value: d.order.estimatedDeliveryWindow }] : []
      ];
      ctaLabel = d.trackingUrl ? "Track Shipment" : void 0;
      ctaUrl = d.trackingUrl;
      break;
    }
    case "order_delivered": {
      const d = data;
      subject = `Delivered: ${storeName} Order ${d.order.orderNumber}`;
      eyebrow = "Order Delivered";
      heading = `Your order has been delivered`;
      bodyParagraphs = [
        `Order ${d.order.orderNumber} is marked as delivered. If you need setup support or warranty assistance, reply or contact our team.`
      ];
      detailRows = [
        { label: "Order Number", value: d.order.orderNumber },
        { label: "Status", value: "Delivered" }
      ];
      ctaLabel = d.trackingUrl ? "View Order Summary" : void 0;
      ctaUrl = d.trackingUrl;
      break;
    }
    case "order_cancelled": {
      const d = data;
      subject = `Order ${d.order.orderNumber} Cancelled (${storeName})`;
      eyebrow = "Order Cancelled";
      heading = `Order ${d.order.orderNumber} has been cancelled`;
      bodyParagraphs = [
        d.reason || "This order was cancelled and any active stock reservations have been released."
      ];
      detailRows = [
        { label: "Order Number", value: d.order.orderNumber },
        { label: "Status", value: "Cancelled" }
      ];
      break;
    }
    case "refund_confirmation": {
      const d = data;
      subject = `${d.isFullRefund ? "Full" : "Partial"} Refund Issued \u2014 ${d.order.orderNumber}`;
      eyebrow = "Refund Confirmation";
      heading = `Your refund has been processed`;
      bodyParagraphs = [
        `A ${d.isFullRefund ? "full" : "partial"} refund has been issued back to your original payment method. Most banks post funds within 5\u201310 business days.`
      ];
      detailRows = [
        { label: "Order Number", value: d.order.orderNumber },
        { label: "Refund Amount", value: `${d.order.currencyCode} ${d.refundAmountDisplay.toLocaleString()}` },
        ...d.refundId ? [{ label: "Refund Reference", value: d.refundId }] : []
      ];
      break;
    }
    case "low_stock_alert": {
      const d = data;
      subject = `[${storeName}] Low-Stock Alert (${d.items.length} SKU${d.items.length === 1 ? "" : "s"})`;
      eyebrow = "Inventory Warning";
      heading = "Low-stock threshold reached";
      bodyParagraphs = [
        "The following products are at or below their configured low-stock threshold after recent order activity."
      ];
      detailRows = d.items.map((item) => ({
        label: item.name ? `${item.name} (${item.sku})` : item.sku,
        value: `${item.availableQty} available (${item.onHandQty} on hand, threshold ${item.lowStockThreshold})`
      }));
      break;
    }
  }
  return {
    template,
    subject,
    text: buildTextBody({
      storeName,
      heading,
      bodyParagraphs,
      detailRows,
      calloutText,
      ctaLabel,
      ctaUrl,
      supportEmail
    }),
    html: wrapBrandedLayout(branding, {
      eyebrow,
      heading,
      bodyParagraphs,
      detailRows,
      calloutText,
      ctaLabel,
      ctaUrl
    })
  };
}

// server/totp.ts
import crypto7 from "node:crypto";
var BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function base32Encode(buffer) {
  let bits = 0;
  let value = 0;
  let output = "";
  for (let i = 0; i < buffer.length; i += 1) {
    value = value << 8 | buffer[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[value >>> bits - 5 & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[value << 5 - bits & 31];
  }
  return output;
}
function base32Decode(input) {
  const cleaned = input.toUpperCase().replace(/=+$/g, "").replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (let i = 0; i < cleaned.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) continue;
    value = value << 5 | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push(value >>> bits - 8 & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}
function generateTotpSecret(byteLength = 20) {
  return base32Encode(crypto7.randomBytes(byteLength));
}
function buildOtpAuthUri(options) {
  const issuer = encodeURIComponent(options.issuer);
  const label = encodeURIComponent(`${options.issuer}:${options.accountName}`);
  return `otpauth://totp/${label}?secret=${encodeURIComponent(options.secret)}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
}
function generateTotpCode(secret, timeMs = Date.now(), stepSeconds = 30) {
  const key = base32Decode(secret);
  const counter = Math.floor(timeMs / 1e3 / stepSeconds);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeUInt32BE(Math.floor(counter / 4294967296), 0);
  counterBuf.writeUInt32BE(counter >>> 0, 4);
  const hmac = crypto7.createHmac("sha1", key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 15;
  const code = (hmac[offset] & 127) << 24 | (hmac[offset + 1] & 255) << 16 | (hmac[offset + 2] & 255) << 8 | hmac[offset + 3] & 255;
  return String(code % 1e6).padStart(6, "0");
}
function verifyTotpCode(secret, candidate, options = {}) {
  const clean = candidate.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(clean)) return false;
  const nowMs = options.nowMs ?? Date.now();
  const windowSteps = options.window ?? 1;
  const stepSeconds = options.stepSeconds ?? 30;
  const candidateBuf = Buffer.from(clean, "utf8");
  let matched = false;
  for (let delta = -windowSteps; delta <= windowSteps; delta += 1) {
    const expected = generateTotpCode(secret, nowMs + delta * stepSeconds * 1e3, stepSeconds);
    const expectedBuf = Buffer.from(expected, "utf8");
    if (expectedBuf.length === candidateBuf.length && crypto7.timingSafeEqual(expectedBuf, candidateBuf)) {
      matched = true;
    }
  }
  return matched;
}
function hashRecoveryCode(rawCode) {
  const normalized = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  return crypto7.createHash("sha256").update(normalized, "utf8").digest("hex");
}
function generateRecoveryCodes(count = 8) {
  const plainCodes = [];
  const codeHashes = [];
  for (let i = 0; i < count; i += 1) {
    const raw = crypto7.randomBytes(5).toString("hex").toUpperCase();
    const formatted = `${raw.slice(0, 5)}-${raw.slice(5, 10)}`;
    plainCodes.push(formatted);
    codeHashes.push(hashRecoveryCode(formatted));
  }
  return { plainCodes, codeHashes };
}
function verifyAndConsumeRecoveryCode(candidate, storedHashes) {
  const normalized = candidate.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (normalized.length < 8) {
    return { valid: false, remainingHashes: storedHashes };
  }
  const candidateHash = Buffer.from(hashRecoveryCode(normalized), "hex");
  let matchedIndex = -1;
  for (let i = 0; i < storedHashes.length; i += 1) {
    const storedBuf = Buffer.from(storedHashes[i], "hex");
    if (storedBuf.length === candidateHash.length && crypto7.timingSafeEqual(storedBuf, candidateHash)) {
      matchedIndex = i;
    }
  }
  if (matchedIndex === -1) {
    return { valid: false, remainingHashes: storedHashes };
  }
  const remainingHashes = storedHashes.filter((_, idx) => idx !== matchedIndex);
  return { valid: true, remainingHashes };
}
var EPHEMERAL_FALLBACK_KEY = crypto7.randomBytes(32);
function deriveEncryptionKey(keyMaterial) {
  const trimmed = (keyMaterial || "").trim();
  if (!trimmed) return EPHEMERAL_FALLBACK_KEY;
  return crypto7.createHash("sha256").update(`sb-totp:${trimmed}`, "utf8").digest();
}
function encryptTotpSecret(secret, keyMaterial) {
  const key = deriveEncryptionKey(keyMaterial);
  const iv = crypto7.randomBytes(12);
  const cipher = crypto7.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}
function decryptTotpSecret(payload, keyMaterial) {
  const parts = payload.split(".");
  if (parts.length !== 3) return null;
  try {
    const [ivB64, tagB64, dataB64] = parts;
    const key = deriveEncryptionKey(keyMaterial);
    const iv = Buffer.from(ivB64, "base64url");
    const tag = Buffer.from(tagB64, "base64url");
    const data = Buffer.from(dataB64, "base64url");
    const decipher = crypto7.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

// src/lib/buildBridge.ts
function applyProductToBuildDraft(params) {
  const { build, product, currentSlotStates, currentExtraItems } = params;
  const nextSlotStates = currentSlotStates.map((s) => ({ ...s }));
  const nextExtraItems = currentExtraItems.map((e) => ({ ...e }));
  const existingIdx = nextSlotStates.findIndex((s) => s.sku === product.sku);
  if (existingIdx !== -1) {
    const matchedSlot = build.slots.find((sl) => sl.id === nextSlotStates[existingIdx].slotId);
    if (!nextSlotStates[existingIdx].included) {
      nextSlotStates[existingIdx].included = true;
      nextSlotStates[existingIdx].qty = Math.max(1, nextSlotStates[existingIdx].qty);
      return {
        nextSlotStates,
        nextExtraItems,
        appliedAction: "enabled_slot",
        targetSlotLabel: matchedSlot?.roleLabel
      };
    }
    return {
      nextSlotStates,
      nextExtraItems,
      appliedAction: "slot_already_selected",
      targetSlotLabel: matchedSlot?.roleLabel
    };
  }
  const compatibleSlots = build.slots.slice().sort((a, b) => a.displayOrder - b.displayOrder).filter(
    (slot) => slot.allowedSwapGroups.some((grp) => grp.toLowerCase() === product.swapGroup.toLowerCase())
  );
  if (compatibleSlots.length > 0) {
    const targetSlot = compatibleSlots[0];
    const stateIdx = nextSlotStates.findIndex((s) => s.slotId === targetSlot.id);
    if (stateIdx !== -1) {
      nextSlotStates[stateIdx] = {
        ...nextSlotStates[stateIdx],
        sku: product.sku,
        included: true,
        qty: Math.max(1, nextSlotStates[stateIdx].qty)
      };
      return {
        nextSlotStates,
        nextExtraItems,
        appliedAction: "swapped_slot",
        targetSlotLabel: targetSlot.roleLabel
      };
    }
  }
  const listedForBuild = product.builds.some(
    (b) => b.trim().toLowerCase() === build.name.trim().toLowerCase()
  );
  const slotSupportsGroup = compatibleSlots.length > 0;
  if (listedForBuild || slotSupportsGroup) {
    const existingExtraIdx = nextExtraItems.findIndex((e) => e.sku === product.sku);
    if (existingExtraIdx === -1) {
      nextExtraItems.push({ sku: product.sku, qty: 1 });
    }
    return {
      nextSlotStates,
      nextExtraItems,
      appliedAction: "added_extra",
      targetSlotLabel: "Additional Compatible Gear"
    };
  }
  return {
    nextSlotStates,
    nextExtraItems,
    appliedAction: "not_compatible"
  };
}
function applyProductToSavedBuild(params) {
  const { savedBuild, build, product, nowIso } = params;
  const itemBySlot = new Map(
    savedBuild.items.map((item) => [item.slotId, item])
  );
  const normalizedSlotStates = build.slots.slice().sort((a, b) => a.displayOrder - b.displayOrder).map((slot) => {
    const existing = itemBySlot.get(slot.id);
    return existing ? {
      slotId: existing.slotId,
      sku: existing.sku,
      qty: Math.max(1, existing.qty || 1),
      included: Boolean(existing.included)
    } : {
      slotId: slot.id,
      sku: slot.defaultSku,
      qty: 1,
      included: false
    };
  });
  const applied = applyProductToBuildDraft({
    build,
    product,
    currentSlotStates: normalizedSlotStates,
    currentExtraItems: savedBuild.extraSkus
  });
  if (applied.appliedAction === "not_compatible") {
    return {
      nextSavedBuild: savedBuild,
      appliedAction: "not_compatible"
    };
  }
  const originalSlotIds = new Set(savedBuild.items.map((i) => i.slotId));
  const nextItems = applied.nextSlotStates.filter((st) => originalSlotIds.has(st.slotId) || st.included).map((st) => ({
    slotId: st.slotId,
    sku: st.sku,
    qty: st.qty,
    included: st.included
  }));
  return {
    nextSavedBuild: {
      ...savedBuild,
      items: nextItems,
      extraSkus: applied.nextExtraItems,
      updatedAt: nowIso || (/* @__PURE__ */ new Date()).toISOString()
    },
    appliedAction: applied.appliedAction,
    targetSlotLabel: applied.targetSlotLabel
  };
}

// server/community.ts
var MONTHLY_BASELINE_BY_SLUG = {
  "ai-workforce": 28,
  "developers-dream": 42,
  "home-office-setup": 35,
  "gamer-setup": 39,
  "graphic-designer": 24,
  "content-creator": 31,
  "mobile-ecosystem": 18
};
var THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1e3;
function formatAuthorDisplayName(fullName) {
  const clean = (fullName || "").trim();
  if (!clean) return "Community Builder";
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 24);
  const first = parts[0];
  const lastInitial = parts[parts.length - 1].charAt(0).toUpperCase();
  return `${first} ${lastInitial}.`;
}
function computeMonthlyBuildCounts(builds, orders, nowMs = Date.now()) {
  const counts = {};
  const activeBuilds = (Array.isArray(builds) ? builds : []).filter((b) => b.isActive);
  for (const build of activeBuilds) {
    counts[build.slug] = MONTHLY_BASELINE_BY_SLUG[build.slug] ?? 12;
  }
  const cutoffMs = nowMs - THIRTY_DAYS_MS;
  const orderList = Array.isArray(orders) ? orders : [];
  for (const order of orderList) {
    if (!order || order.status === "Cancelled") continue;
    const createdMs = Date.parse(order.createdAt);
    if (!Number.isFinite(createdMs) || createdMs < cutoffMs) continue;
    const matchedSlugs = /* @__PURE__ */ new Set();
    if (Array.isArray(order.buildSlugs)) {
      for (const slug of order.buildSlugs) {
        if (slug in counts) {
          matchedSlugs.add(slug);
        }
      }
    }
    if (matchedSlugs.size === 0 && Array.isArray(order.itemsSummary)) {
      for (const line of order.itemsSummary) {
        const lineBuild = (line.buildName || "").trim().toLowerCase();
        if (!lineBuild) continue;
        for (const build of activeBuilds) {
          if (lineBuild === build.name.toLowerCase() || lineBuild === build.slug.toLowerCase() || lineBuild.includes(build.name.toLowerCase())) {
            matchedSlugs.add(build.slug);
          }
        }
      }
    }
    for (const slug of matchedSlugs) {
      counts[slug] = (counts[slug] || 0) + 1;
    }
  }
  return counts;
}
function buildCommunityBuildSummaries(db, options = {}) {
  const buildBySlug = new Map(db.builds.filter((b) => b.isActive).map((b) => [b.slug, b]));
  const productBySku = new Map(db.products.filter((p) => p.isActive).map((p) => [p.sku, p]));
  const currency = getCurrencyConfig(db, options.currency);
  const filterSlug = (options.buildSlug || "").trim().toLowerCase();
  const sourceBuilds = Array.isArray(options.savedBuilds) ? options.savedBuilds : Array.isArray(db.savedBuilds) ? db.savedBuilds : [];
  const publicBuilds = sourceBuilds.filter((sb) => {
    if (!sb.isPublic) return false;
    if (!buildBySlug.has(sb.buildSlug)) return false;
    if (filterSlug && sb.buildSlug.toLowerCase() !== filterSlug) return false;
    return true;
  });
  const summaries = [];
  for (const sb of publicBuilds) {
    const build = buildBySlug.get(sb.buildSlug);
    if (!build) continue;
    const includedSlots = sb.items.filter((i) => i.included);
    const quote = calculateCartQuote(db, {
      currency: currency.code,
      standaloneItems: [],
      buildGroups: [
        {
          buildSlug: sb.buildSlug,
          customName: sb.customName,
          items: includedSlots.map((i) => ({ slotId: i.slotId, sku: i.sku, qty: i.qty })),
          extraItems: sb.extraSkus
        }
      ]
    });
    const buildQuote = quote.buildResults[0];
    if (!buildQuote) continue;
    const slotsPreview = [];
    for (const item of includedSlots) {
      const slotMeta = build.slots.find((s) => s.id === item.slotId);
      const prod = productBySku.get(item.sku);
      if (!prod) continue;
      slotsPreview.push({
        slotId: item.slotId,
        roleLabel: slotMeta?.roleLabel || prod.category,
        sku: prod.sku,
        productName: prod.name,
        brand: prod.brand,
        qty: item.qty,
        imageUrl: prod.imageUrl
      });
    }
    for (const extra of sb.extraSkus) {
      const prod = productBySku.get(extra.sku);
      if (!prod) continue;
      slotsPreview.push({
        slotId: `extra-${extra.sku}`,
        roleLabel: `Add-On \xB7 ${prod.subcategory}`,
        sku: prod.sku,
        productName: prod.name,
        brand: prod.brand,
        qty: extra.qty,
        imageUrl: prod.imageUrl
      });
    }
    const totalItemCount = includedSlots.reduce((sum, i) => sum + Math.max(1, i.qty), 0) + sb.extraSkus.reduce((sum, x) => sum + Math.max(1, x.qty), 0);
    summaries.push({
      id: sb.id,
      buildSlug: sb.buildSlug,
      buildName: build.name,
      customName: sb.customName,
      authorDisplayName: sb.authorDisplayName || "Community Builder",
      notes: sb.notes,
      shareToken: sb.shareToken,
      cloneCount: typeof sb.cloneCount === "number" ? sb.cloneCount : 0,
      updatedAt: sb.updatedAt,
      itemCount: totalItemCount,
      appliedTierPercent: buildQuote.appliedTierPercent,
      appliedTierLabel: buildQuote.appliedTierLabel,
      netTotalDisplay: buildQuote.netTotalDisplay,
      storefrontSavingsDisplay: buildQuote.storefrontSavingsDisplay,
      buildTierDiscountDisplay: buildQuote.buildTierDiscountDisplay,
      currencyCode: currency.code,
      slotsPreview
    });
  }
  summaries.sort((a, b) => {
    const scoreA = a.cloneCount;
    const scoreB = b.cloneCount;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
  });
  return summaries;
}

// src/theme/tokens/orbital-command.ts
var orbitalCommandPreset = {
  themeKey: "orbital-command",
  displayName: "Orbital Command",
  mode: "dark",
  heroMode: "dark",
  layoutVariant: "command-deck",
  surfaceGrammar: "Precision aerospace slate-charcoal command deck with 1px telemetry hairlines and top specular rim",
  densityProfile: "balanced",
  tokens: {
    bgCanvas: "#0B0F14",
    bgSurface: "#121821",
    bgSurfaceRaised: "#151B23",
    bgSurfaceMuted: "#1A222D",
    bgStudioPad: "#1E2734",
    bgHero: "#070A0F",
    bgHeroCard: "#0E141D",
    textPrimary: "#F1F5F9",
    textSecondary: "#94A3B8",
    textHero: "#F8FAFC",
    textHeroMuted: "#94A3B8",
    borderHairline: "#243040",
    borderHero: "#1F2A3A",
    radiusCard: "0.375rem",
    radiusButton: "0.25rem",
    radiusBadge: "0.25rem",
    cardShadow: "inset 0 1px 0 rgba(226, 232, 240, 0.08), 0 1px 2px rgba(0, 0, 0, 0.32)",
    cardShadowHover: "inset 0 1px 0 rgba(226, 232, 240, 0.14), 0 12px 26px -14px rgba(0, 0, 0, 0.65)",
    sectionPy: "2.75rem",
    gridGap: "1.5rem",
    cardPad: "0.875rem",
    motionFastMs: "130ms",
    motionBaseMs: "220ms",
    motionSlowMs: "400ms",
    motionCardMs: "170ms",
    motionCarouselMs: "240ms",
    motionEase: "cubic-bezier(0.2, 0, 0, 1)",
    motionEaseEmphasized: "cubic-bezier(0.2, 0, 0, 1)",
    motionEaseSoft: "cubic-bezier(0.33, 1, 0.68, 1)",
    displayTracking: "-0.02em",
    heroGridOpacity: "1",
    heroAmbientOpacity: "0.95",
    statusSuccessInk: "#34D399",
    statusSaleInk: "#FBBF24",
    statusDangerInk: "#F87171"
  }
};

// src/theme/tokens/studio-minimalist.ts
var studioMinimalistPreset = {
  themeKey: "studio-minimalist",
  displayName: "Studio Minimalist",
  mode: "light",
  heroMode: "light",
  layoutVariant: "editorial-gallery",
  surfaceGrammar: "Sunlit warm alabaster gallery planes with whisper hairlines, controlled 10\u201312px radii, and unhurried pacing",
  densityProfile: "airy",
  tokens: {
    bgCanvas: "#F7F5F1",
    bgSurface: "#FFFFFF",
    bgSurfaceRaised: "#FCFAF6",
    bgSurfaceMuted: "#EFECE6",
    bgStudioPad: "#E8E3DA",
    bgHero: "#EFECE6",
    bgHeroCard: "#F7F5F1",
    textPrimary: "#171614",
    textSecondary: "#5E5B55",
    textHero: "#171614",
    textHeroMuted: "#5C5852",
    borderHairline: "#E4E0D8",
    borderHero: "#DCD7CC",
    radiusCard: "0.75rem",
    radiusButton: "0.625rem",
    radiusBadge: "0.5rem",
    cardShadow: "none",
    cardShadowHover: "0 14px 32px -22px rgba(23, 22, 20, 0.12)",
    sectionPy: "4.5rem",
    gridGap: "2.25rem",
    cardPad: "0rem",
    motionFastMs: "180ms",
    motionBaseMs: "300ms",
    motionSlowMs: "480ms",
    motionCardMs: "320ms",
    motionCarouselMs: "380ms",
    motionEase: "cubic-bezier(0.33, 1, 0.68, 1)",
    motionEaseEmphasized: "cubic-bezier(0.16, 1, 0.3, 1)",
    motionEaseSoft: "cubic-bezier(0.33, 1, 0.68, 1)",
    displayTracking: "-0.025em",
    heroGridOpacity: "0",
    heroAmbientOpacity: "0.42",
    statusSuccessInk: "#047857",
    statusSaleInk: "#9A450A",
    statusDangerInk: "#B91C1C"
  }
};

// src/theme/tokens/esports-rig-lab.ts
var esportsRigLabPreset = {
  themeKey: "esports-rig-lab",
  displayName: "Esports & Rig Lab",
  mode: "dark",
  heroMode: "dark",
  layoutVariant: "performance-lab",
  surfaceGrammar: "Deep obsidian competitive arena with sharp 2\u20133px geometry, corner ticks, strong lift, and bold primary punch",
  densityProfile: "high-energy",
  tokens: {
    bgCanvas: "#050608",
    bgSurface: "#0B0D11",
    bgSurfaceRaised: "#0F1115",
    bgSurfaceMuted: "#14171F",
    bgStudioPad: "#181C26",
    bgHero: "#040507",
    bgHeroCard: "#0A0C11",
    textPrimary: "#F8FAFC",
    textSecondary: "#A3AEC2",
    textHero: "#F8FAFC",
    textHeroMuted: "#A3AEC2",
    borderHairline: "#282E3B",
    borderHero: "#232936",
    radiusCard: "0.1875rem",
    radiusButton: "0.125rem",
    radiusBadge: "0.125rem",
    cardShadow: "0 4px 16px -6px rgba(0, 0, 0, 0.72)",
    cardShadowHover: "0 18px 34px -10px rgba(0, 0, 0, 0.88)",
    sectionPy: "2.5rem",
    gridGap: "1.375rem",
    cardPad: "0.875rem",
    motionFastMs: "120ms",
    motionBaseMs: "210ms",
    motionSlowMs: "390ms",
    motionCardMs: "145ms",
    motionCarouselMs: "210ms",
    motionEase: "cubic-bezier(0.2, 0, 0, 1)",
    motionEaseEmphasized: "cubic-bezier(0.2, 0, 0, 1)",
    motionEaseSoft: "cubic-bezier(0.16, 1, 0.3, 1)",
    displayTracking: "-0.015em",
    heroGridOpacity: "0.85",
    heroAmbientOpacity: "1.18",
    statusSuccessInk: "#34D399",
    statusSaleInk: "#FBBF24",
    statusDangerInk: "#F87171"
  }
};

// src/theme/tokens/modular-blueprint.ts
var modularBlueprintPreset = {
  themeKey: "modular-blueprint",
  displayName: "Modular Grid / Blueprint",
  mode: "light",
  heroMode: "dark",
  layoutVariant: "blueprint-grid",
  surfaceGrammar: "Cool slate-mist drafting plane with 1px structural schematic cells and near-zero 0\u20132px corner geometry",
  densityProfile: "schematic",
  tokens: {
    bgCanvas: "#E8ECF0",
    bgSurface: "#F8FAFC",
    bgSurfaceRaised: "#FFFFFF",
    bgSurfaceMuted: "#DCE3EC",
    bgStudioPad: "#D5DEE9",
    bgHero: "#071426",
    bgHeroCard: "#0D203B",
    textPrimary: "#0B192C",
    textSecondary: "#435872",
    textHero: "#F8FAFC",
    textHeroMuted: "#99B4D4",
    borderHairline: "#B6C5D8",
    borderHero: "#1D3C66",
    radiusCard: "0.125rem",
    radiusButton: "0.125rem",
    radiusBadge: "0px",
    cardShadow: "0 1px 0 rgba(11, 25, 44, 0.08)",
    cardShadowHover: "0 8px 18px -12px rgba(7, 20, 38, 0.18)",
    sectionPy: "2.875rem",
    gridGap: "1.25rem",
    cardPad: "0.875rem",
    motionFastMs: "140ms",
    motionBaseMs: "220ms",
    motionSlowMs: "400ms",
    motionCardMs: "175ms",
    motionCarouselMs: "230ms",
    motionEase: "cubic-bezier(0.2, 0, 0, 1)",
    motionEaseEmphasized: "cubic-bezier(0.2, 0, 0, 1)",
    motionEaseSoft: "cubic-bezier(0.16, 1, 0.3, 1)",
    displayTracking: "-0.01em",
    heroGridOpacity: "1",
    heroAmbientOpacity: "0.82",
    statusSuccessInk: "#065F46",
    statusSaleInk: "#9A450A",
    statusDangerInk: "#B91C1C"
  }
};

// src/theme/tokens/warm-creator.ts
var warmCreatorPreset = {
  themeKey: "warm-creator",
  displayName: "Warm Creator & Workspace",
  mode: "light",
  heroMode: "dark",
  layoutVariant: "creator-workspace",
  surfaceGrammar: "Warm oat, sand & creamy parchment desk lookbook with friendly 12\u201316px radii and diffused soft elevation",
  densityProfile: "warm",
  tokens: {
    bgCanvas: "#F4EFE6",
    bgSurface: "#FCF9F3",
    bgSurfaceRaised: "#FFFDF9",
    bgSurfaceMuted: "#E8DFD0",
    bgStudioPad: "#E2D6C3",
    bgHero: "#1C1612",
    bgHeroCard: "#28201A",
    textPrimary: "#1E1814",
    textSecondary: "#5B4F45",
    textHero: "#FAF7F2",
    textHeroMuted: "#C2B7AB",
    borderHairline: "#DDD1C0",
    borderHero: "#3D3229",
    radiusCard: "1rem",
    radiusButton: "0.75rem",
    radiusBadge: "0.5rem",
    cardShadow: "0 6px 20px -12px rgba(42, 30, 18, 0.10)",
    cardShadowHover: "0 16px 32px -14px rgba(42, 30, 18, 0.18)",
    sectionPy: "3.5rem",
    gridGap: "1.875rem",
    cardPad: "0.875rem",
    motionFastMs: "170ms",
    motionBaseMs: "290ms",
    motionSlowMs: "440ms",
    motionCardMs: "280ms",
    motionCarouselMs: "320ms",
    motionEase: "cubic-bezier(0.33, 1, 0.68, 1)",
    motionEaseEmphasized: "cubic-bezier(0.16, 1, 0.3, 1)",
    motionEaseSoft: "cubic-bezier(0.33, 1, 0.68, 1)",
    displayTracking: "-0.02em",
    heroGridOpacity: "0",
    heroAmbientOpacity: "0.78",
    statusSuccessInk: "#065F46",
    statusSaleInk: "#92400E",
    statusDangerInk: "#B91C1C"
  }
};

// src/theme/tokens/compact-express.ts
var compactExpressPreset = {
  themeKey: "mobile-express",
  displayName: "Compact Mobile-First Express",
  mode: "light",
  heroMode: "dark",
  layoutVariant: "express-mobile",
  surfaceGrammar: "Tight vertical cadence with high-legibility borders, practical 8\u20139px radii, and fast thumb-reach rhythm",
  densityProfile: "compact",
  tokens: {
    bgCanvas: "#FFFFFF",
    bgSurface: "#FFFFFF",
    bgSurfaceRaised: "#FFFFFF",
    bgSurfaceMuted: "#F2F4F8",
    bgStudioPad: "#EAEEF4",
    bgHero: "#0B111E",
    bgHeroCard: "#151F32",
    textPrimary: "#0B1220",
    textSecondary: "#4B586E",
    textHero: "#F8FAFC",
    textHeroMuted: "#CBD5E1",
    borderHairline: "#CBD5E1",
    borderHero: "#273449",
    radiusCard: "0.5625rem",
    radiusButton: "0.5rem",
    radiusBadge: "0.375rem",
    cardShadow: "0 1px 2px rgba(15, 23, 42, 0.05)",
    cardShadowHover: "0 6px 14px -10px rgba(15, 23, 42, 0.14)",
    sectionPy: "2rem",
    gridGap: "1rem",
    cardPad: "0.5rem",
    motionFastMs: "120ms",
    motionBaseMs: "190ms",
    motionSlowMs: "380ms",
    motionCardMs: "140ms",
    motionCarouselMs: "190ms",
    motionEase: "cubic-bezier(0.16, 1, 0.3, 1)",
    motionEaseEmphasized: "cubic-bezier(0.2, 0, 0, 1)",
    motionEaseSoft: "cubic-bezier(0.33, 1, 0.68, 1)",
    displayTracking: "-0.015em",
    heroGridOpacity: "0",
    heroAmbientOpacity: "0.58",
    statusSuccessInk: "#047857",
    statusSaleInk: "#9A450A",
    statusDangerInk: "#B91C1C"
  }
};

// src/theme/applyTheme.ts
function resolveBrandColorTokens(themeKey, brandColors) {
  const preset = getThemePreset(themeKey);
  const primaryHex = normalizeHex(brandColors.primaryHex, "#0369A1");
  const accentHex = normalizeHex(brandColors.accentHex, "#38BDF8");
  const rawSurfaceTint = normalizeHex(brandColors.surfaceTintHex, "#F0F9FF");
  const onPrimaryHex = pickContrastForeground(primaryHex);
  const onAccentHex = pickContrastForeground(accentHex);
  const primaryInkOnCanvas = ensureInkContrast(primaryHex, preset.tokens.bgCanvas, 4.5);
  const accentInkOnCanvas = ensureInkContrast(accentHex, preset.tokens.bgCanvas, 4.5);
  const surfaceTintHex = balanceSurfaceTint(preset, rawSurfaceTint, primaryHex);
  const onSurfaceTintHex = pickContrastForeground(surfaceTintHex, "#F8FAFC", preset.tokens.textPrimary);
  const isLightHero = preset.heroMode === "light";
  const [pr, pg, pb] = parseHexRgb(primaryHex);
  const heroBadgeBg = isLightHero ? `rgba(${pr}, ${pg}, ${pb}, 0.08)` : `rgba(${pr}, ${pg}, ${pb}, 0.14)`;
  const heroBadgeBorder = isLightHero ? `rgba(${pr}, ${pg}, ${pb}, 0.28)` : `rgba(${pr}, ${pg}, ${pb}, 0.42)`;
  const heroBadgeInk = ensureInkContrast(accentHex, preset.tokens.bgHero, 4.5);
  const heroStatusSuccessInk = isLightHero ? ensureInkContrast(preset.tokens.statusSuccessInk, preset.tokens.bgHero, 4.5) : "#34D399";
  const heroStatusSaleInk = isLightHero ? ensureInkContrast(preset.tokens.statusSaleInk, preset.tokens.bgHero, 4.5) : "#FBBF24";
  const statusDangerInk = ensureInkContrast(preset.tokens.statusDangerInk, preset.tokens.bgSurface, 4.5);
  const onStatusSaleHex = pickContrastForeground(preset.tokens.statusSaleInk);
  const cssVars = {
    "--bg-canvas": preset.tokens.bgCanvas,
    "--bg-surface": preset.tokens.bgSurface,
    "--bg-surface-raised": preset.tokens.bgSurfaceRaised,
    "--bg-surface-muted": preset.tokens.bgSurfaceMuted,
    "--bg-studio-pad": preset.tokens.bgStudioPad,
    "--bg-hero": preset.tokens.bgHero,
    "--bg-hero-card": preset.tokens.bgHeroCard,
    "--text-primary": preset.tokens.textPrimary,
    "--text-secondary": preset.tokens.textSecondary,
    "--text-hero": preset.tokens.textHero,
    "--text-hero-muted": preset.tokens.textHeroMuted,
    "--border-hairline": preset.tokens.borderHairline,
    "--border-hero": preset.tokens.borderHero,
    "--radius-card": preset.tokens.radiusCard,
    "--radius-button": preset.tokens.radiusButton,
    "--radius-badge": preset.tokens.radiusBadge,
    "--card-shadow": preset.tokens.cardShadow,
    "--card-shadow-hover": preset.tokens.cardShadowHover,
    "--section-py": preset.tokens.sectionPy,
    "--grid-gap": preset.tokens.gridGap,
    "--card-pad": preset.tokens.cardPad,
    "--motion-fast": preset.tokens.motionFastMs,
    "--motion-base": preset.tokens.motionBaseMs,
    "--motion-slow": preset.tokens.motionSlowMs,
    "--motion-card": preset.tokens.motionCardMs,
    "--motion-carousel": preset.tokens.motionCarouselMs,
    "--motion-ease": preset.tokens.motionEase,
    "--ease-out": preset.tokens.motionEase,
    "--ease-emphasized": preset.tokens.motionEaseEmphasized,
    "--ease-soft": preset.tokens.motionEaseSoft,
    "--display-tracking": preset.tokens.displayTracking,
    "--hero-grid-opacity": preset.tokens.heroGridOpacity,
    "--hero-ambient-opacity": preset.tokens.heroAmbientOpacity,
    "--status-success-ink": preset.tokens.statusSuccessInk,
    "--status-sale-ink": preset.tokens.statusSaleInk,
    "--on-status-sale": onStatusSaleHex,
    "--status-danger-ink": statusDangerInk,
    "--hero-status-success-ink": heroStatusSuccessInk,
    "--hero-status-sale-ink": heroStatusSaleInk,
    "--hero-surface-hover": isLightHero ? "rgba(22, 21, 19, 0.04)" : "rgba(255, 255, 255, 0.03)",
    "--hero-spec-bg": isLightHero ? "rgba(22, 21, 19, 0.03)" : "rgba(255, 255, 255, 0.03)",
    "--brand-primary": primaryHex,
    "--on-primary": onPrimaryHex,
    "--brand-primary-ink": primaryInkOnCanvas,
    "--brand-accent": accentHex,
    "--on-accent": onAccentHex,
    "--brand-accent-ink": accentInkOnCanvas,
    "--surface-tint": surfaceTintHex,
    "--on-surface-tint": onSurfaceTintHex,
    "--hero-badge-bg": heroBadgeBg,
    "--hero-badge-border": heroBadgeBorder,
    "--hero-badge-ink": heroBadgeInk
  };
  return {
    themeKey: preset.themeKey,
    mode: preset.mode,
    heroMode: preset.heroMode,
    layoutVariant: preset.layoutVariant,
    primaryHex,
    onPrimaryHex,
    primaryInkOnCanvas,
    accentHex,
    onAccentHex,
    accentInkOnCanvas,
    surfaceTintHex,
    onSurfaceTintHex,
    heroBadgeBg,
    heroBadgeBorder,
    heroBadgeInk,
    heroStatusSuccessInk,
    heroStatusSaleInk,
    statusDangerInk,
    onStatusSaleHex,
    cssVars
  };
}

// src/theme/index.ts
var THEME_PRESETS = {
  "orbital-command": orbitalCommandPreset,
  "studio-minimalist": studioMinimalistPreset,
  "esports-rig-lab": esportsRigLabPreset,
  "modular-blueprint": modularBlueprintPreset,
  "warm-creator": warmCreatorPreset,
  "mobile-express": compactExpressPreset
};
function getThemePreset(themeKey) {
  if (themeKey && themeKey in THEME_PRESETS) {
    return THEME_PRESETS[themeKey];
  }
  return THEME_PRESETS["orbital-command"];
}

// server/seo.ts
function isValidHostnameWithOptionalPort(host) {
  return /^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(host) && !host.includes("..");
}
function normalizeHostCandidate(raw) {
  if (!raw) return "";
  const first = raw.split(",")[0].trim();
  if (!isValidHostnameWithOptionalPort(first)) return "";
  return first.toLowerCase();
}
function resolveTrustedBaseUrl(req) {
  const configuredAppUrl = (process.env.APP_URL || process.env.SITE_URL || "").trim().replace(/\/+$/, "");
  if (configuredAppUrl) {
    return configuredAppUrl;
  }
  const trustedHosts = /* @__PURE__ */ new Set([
    "localhost",
    "127.0.0.1",
    "localhost:3000",
    "127.0.0.1:3000",
    "spacebuilds.vercel.app"
  ]);
  const vercelUrl = (process.env.VERCEL_URL || "").trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  if (vercelUrl && isValidHostnameWithOptionalPort(vercelUrl)) {
    trustedHosts.add(vercelUrl.toLowerCase());
  }
  const extraHosts = [
    ...(process.env.TRUSTED_HOSTS || "").split(","),
    ...(process.env.ALLOWED_ORIGINS || "").split(",").map((o) => o.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, ""))
  ];
  for (const h of extraHosts) {
    const clean = normalizeHostCandidate(h);
    if (clean) trustedHosts.add(clean);
  }
  const rawProto = (req.headers["x-forwarded-proto"] || req.protocol || "http").split(",")[0].trim().toLowerCase();
  const proto = rawProto === "https" ? "https" : "http";
  const forwardedHost = normalizeHostCandidate(req.headers["x-forwarded-host"]);
  const directHost = normalizeHostCandidate(req.get("host"));
  const candidate = forwardedHost || directHost;
  const candidateHostname = candidate.split(":")[0];
  if (candidate && (trustedHosts.has(candidate) || trustedHosts.has(candidateHostname))) {
    return `${proto}://${candidate}`;
  }
  if (vercelUrl && isValidHostnameWithOptionalPort(vercelUrl)) {
    return `https://${vercelUrl}`;
  }
  return "http://localhost:3000";
}
function getBaseUrl(req) {
  return resolveTrustedBaseUrl(req);
}
function resolveAbsoluteAssetUrl(baseUrl, assetPath) {
  if (!assetPath) return `${baseUrl}${storeConfig.seo.defaultOgImagePath}`;
  if (assetPath.startsWith("http://") || assetPath.startsWith("https://")) return assetPath;
  return `${baseUrl}${assetPath.startsWith("/") ? "" : "/"}${assetPath}`;
}
function buildRouteHeadModel(req, db, inventoryMap) {
  const baseUrl = getBaseUrl(req);
  const reqPath = (req.originalUrl || req.path || "/").split("?")[0] || "/";
  const storeName = db.storeProfile.storeName || storeConfig.identity.storeName;
  const activeTheme = getActiveTheme(db);
  const terms = db.storeProfile.terminology || storeConfig.terminology;
  let title = `${storeName} \u2014 ${db.storeProfile.tagline || storeConfig.identity.tagline}`;
  let description = (db.storeProfile.aboutText || db.storeProfile.seoDefaultDescription || storeConfig.seo.defaultDescription).slice(0, 158);
  let canonical = `${baseUrl}${reqPath === "/" ? "" : reqPath}`;
  let ogType = "website";
  let httpStatus = 200;
  let isNoIndex = reqPath === "/admin" || reqPath.startsWith("/admin/") || reqPath === "/account" || reqPath.startsWith("/account/") || reqPath === "/track" || reqPath.startsWith("/track/") || reqPath === "/cart";
  const effectiveLogo = db.storeProfile.logoUrl || storeConfig.identity.logoUrl;
  let ogImage = resolveAbsoluteAssetUrl(baseUrl, db.storeProfile.logoUrl || storeConfig.seo.defaultOgImagePath);
  const confirmedSocialUrls = (db.socialAccounts || []).filter((s) => s.isConfirmed && s.handleOrUrl.startsWith("http")).map((s) => s.handleOrUrl);
  const sameAs = Array.from(/* @__PURE__ */ new Set([...storeConfig.seo.sameAsUrls, ...confirmedSocialUrls]));
  const jsonLdBlocks = [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: storeName,
      url: baseUrl,
      logo: resolveAbsoluteAssetUrl(baseUrl, effectiveLogo),
      ...sameAs.length > 0 ? { sameAs } : {},
      email: db.storeProfile.supportEmail || storeConfig.identity.supportEmail,
      telephone: db.storeProfile.supportPhone || storeConfig.identity.supportPhone,
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "customer support",
        email: db.storeProfile.supportEmail || storeConfig.identity.supportEmail,
        telephone: db.storeProfile.supportPhone || storeConfig.identity.supportPhone
      },
      address: {
        "@type": "PostalAddress",
        streetAddress: db.storeProfile.physicalAddress || storeConfig.identity.physicalAddress,
        addressLocality: db.storeProfile.city || storeConfig.identity.city,
        addressCountry: db.storeProfile.country || storeConfig.identity.country
      }
    }
  ];
  const buildMatch = reqPath.match(/^\/builds\/([^/]+)$/);
  const prodMatch = reqPath.match(/^\/products\/([^/]+)$/);
  const catMatch = reqPath.match(/^\/categories\/([^/]+)$/);
  const policyMatch = reqPath.match(/^\/policies\/([^/]+)$/);
  if (buildMatch) {
    const build = db.builds.find((b) => b.slug === buildMatch[1] && b.isActive);
    if (build) {
      title = build.seo.title;
      description = build.seo.description;
      canonical = `${baseUrl}${build.seo.canonicalPath}`;
      jsonLdBlocks.push(
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: storeName, item: baseUrl },
            { "@type": "ListItem", position: 2, name: build.name, item: canonical }
          ]
        },
        {
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: build.name,
          description: build.geoSummary,
          url: canonical,
          numberOfItems: build.slots.length
        }
      );
      if (build.aeoFaqs.length > 0) {
        jsonLdBlocks.push({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: build.aeoFaqs.map((faq) => ({
            "@type": "Question",
            name: faq.question,
            acceptedAnswer: { "@type": "Answer", text: faq.answer }
          }))
        });
      }
    } else {
      httpStatus = 404;
      isNoIndex = true;
      title = `Bundle Not Found | ${storeName}`;
      description = `The requested configuration does not exist or is no longer active at ${storeName}.`;
    }
  } else if (prodMatch) {
    const prod = db.products.find(
      (p) => (p.slug === prodMatch[1] || p.sku === prodMatch[1]) && p.isActive
    );
    if (prod) {
      ogType = "product";
      title = prod.seo.title;
      description = prod.seo.description;
      canonical = `${baseUrl}${prod.seo.canonicalPath}`;
      if (prod.imageUrl) {
        ogImage = resolveAbsoluteAssetUrl(baseUrl, prod.imageUrl);
      }
      const inv = inventoryMap?.get(prod.sku.toUpperCase());
      const availableQty = inv ? Math.max(0, inv.onHandQty - inv.reservedQty) : Math.max(0, prod.stockQty);
      jsonLdBlocks.push(
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: storeName, item: baseUrl },
            { "@type": "ListItem", position: 2, name: prod.category, item: `${baseUrl}/categories/${prod.categorySlug}` },
            { "@type": "ListItem", position: 3, name: prod.name, item: canonical }
          ]
        },
        {
          "@context": "https://schema.org",
          "@type": "Product",
          name: prod.name,
          sku: prod.sku,
          ...prod.imageUrl ? {
            image: prod.imageUrl.startsWith("http") ? prod.imageUrl : `${baseUrl}${prod.imageUrl}`
          } : {},
          brand: { "@type": "Brand", name: prod.brand },
          description: prod.geoSummary,
          offers: {
            "@type": "Offer",
            priceCurrency: "USD",
            price: String(prod.salePriceUsd ?? prod.priceUsd),
            itemCondition: "https://schema.org/NewCondition",
            availability: availableQty > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
            url: canonical
          }
        }
      );
      if (prod.aeoFaqs.length > 0) {
        jsonLdBlocks.push({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: prod.aeoFaqs.map((faq) => ({
            "@type": "Question",
            name: faq.question,
            acceptedAnswer: { "@type": "Answer", text: faq.answer }
          }))
        });
      }
    } else {
      httpStatus = 404;
      isNoIndex = true;
      title = `Product Not Found | ${storeName}`;
      description = `The requested product does not exist or is no longer available at ${storeName}.`;
    }
  } else if (catMatch) {
    const categories = getCategorySummaries(db);
    const cat = categories.find((c) => c.slug === catMatch[1]);
    if (cat) {
      title = `${cat.name} | ${storeName}`;
      description = `Browse ${cat.name} (${cat.subcategories.join(", ")}) at ${storeName}.`;
      canonical = `${baseUrl}/categories/${cat.slug}`;
      jsonLdBlocks.push({
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: storeName, item: baseUrl },
          { "@type": "ListItem", position: 2, name: cat.name, item: canonical }
        ]
      });
    } else {
      httpStatus = 404;
      isNoIndex = true;
      title = `Category Not Found | ${storeName}`;
      description = `The requested category does not exist at ${storeName}.`;
    }
  } else if (policyMatch) {
    const doc = db.legalDocuments.find((d) => d.slug === policyMatch[1]);
    if (doc) {
      title = `${doc.title} | ${storeName}`;
      description = `${doc.title} for ${storeName}.`;
      canonical = `${baseUrl}/policies/${doc.slug}`;
    } else {
      httpStatus = 404;
      isNoIndex = true;
      title = `Policy Not Found | ${storeName}`;
      description = `The requested policy page does not exist at ${storeName}.`;
    }
  } else if (reqPath === "/shop") {
    title = `${terms.catalogTitle} | ${storeName}`;
    description = `Browse ${terms.itemPlural.toLowerCase()}, curated ${terms.bundlePlural.toLowerCase()}, and accessories at ${storeName}.`;
  } else if (reqPath === "/community") {
    title = `${terms.communityTitle} | ${storeName}`;
    description = `Browse verified ${terms.bundlePlural.toLowerCase()} on ${storeName} and clone any configuration.`;
  } else if (reqPath !== "/" && reqPath !== "/cart" && reqPath !== "/track" && !reqPath.startsWith("/track/") && reqPath !== "/account" && !reqPath.startsWith("/account/") && reqPath !== "/admin" && !reqPath.startsWith("/admin/") && reqPath !== "/builds") {
    httpStatus = 404;
    isNoIndex = true;
    title = `Page Not Found | ${storeName}`;
    description = `The requested page could not be found on ${storeName}.`;
  }
  const activeStorefrontFaqs = sortActiveStorefrontFaqs(db.storefrontFaqs || []);
  if ((reqPath === "/" || reqPath === "/shop" || reqPath === "/community") && activeStorefrontFaqs.length > 0) {
    jsonLdBlocks.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: activeStorefrontFaqs.map((faq) => ({
        "@type": "Question",
        name: faq.question,
        acceptedAnswer: { "@type": "Answer", text: faq.answer }
      }))
    });
  }
  const tags = [
    ...isNoIndex ? [`<meta name="robots" content="noindex, nofollow" />`] : [],
    `<link rel="canonical" href="${escapeHtml(canonical)}" />`,
    `<link rel="ard" type="application/json" href="/.well-known/ard.json" />`,
    `<link rel="llms-txt" type="text/plain" href="/llms.txt" />`,
    `<meta property="og:url" content="${escapeHtml(canonical)}" />`,
    `<meta property="og:image" content="${escapeHtml(ogImage)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:image" content="${escapeHtml(ogImage)}" />`,
    `<meta name="theme-active" content="${escapeHtml(activeTheme.themeKey)}" />`,
    ...db.storeProfile.faviconUrl ? [`<link rel="icon" href="${escapeHtml(db.storeProfile.faviconUrl)}" />`] : []
  ];
  if (db.analytics.googleSearchConsoleMeta.trim()) {
    tags.push(
      `<meta name="google-site-verification" content="${escapeHtml(db.analytics.googleSearchConsoleMeta.trim())}" />`
    );
  }
  if (db.analytics.bingSearchConsoleMeta.trim()) {
    tags.push(
      `<meta name="msvalidate.01" content="${escapeHtml(db.analytics.bingSearchConsoleMeta.trim())}" />`
    );
  }
  const resolvedTheme = resolveBrandColorTokens(activeTheme.themeKey, db.brandColors);
  const inlineThemeCss = Object.entries(resolvedTheme.cssVars).map(([k, v]) => `${k}:${v}`).join(";");
  tags.push(`<style id="sb-ssr-theme-vars">:root{${inlineThemeCss}}</style>`);
  for (const block of jsonLdBlocks) {
    const safeJson = JSON.stringify(block).replace(/</g, "\\u003c");
    tags.push(`<script type="application/ld+json">${safeJson}</script>`);
  }
  return {
    title,
    description,
    canonical,
    ogType,
    httpStatus,
    isNoIndex,
    themeKey: resolvedTheme.themeKey,
    themeMode: resolvedTheme.mode,
    heroMode: resolvedTheme.heroMode,
    layoutVariant: resolvedTheme.layoutVariant,
    extraHeadTags: tags.join("\n    ")
  };
}
function applySsrHeadToHtmlWithStatus(template, req, db, inventoryMap) {
  const {
    title,
    description,
    ogType,
    httpStatus,
    themeKey,
    themeMode,
    heroMode,
    layoutVariant,
    extraHeadTags
  } = buildRouteHeadModel(req, db, inventoryMap);
  const safeTitle = escapeHtml(title);
  const safeDesc = escapeHtml(description);
  const html = template.replace(/<link\s+rel="(?:ard|llms-txt)"[^>]*>\s*/gi, "").replace(
    /<html\s+lang="([^"]*)"(?![^>]*data-theme=)/i,
    `<html lang="$1" data-theme="${escapeHtml(themeKey)}" data-theme-mode="${escapeHtml(themeMode)}" data-hero-mode="${escapeHtml(heroMode)}" data-layout-variant="${escapeHtml(layoutVariant)}"`
  ).replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`).replace(
    /<meta\s+name="description"[\s\S]*?\/>/i,
    `<meta name="description" content="${safeDesc}" />`
  ).replace(
    /<meta\s+property="og:type"[\s\S]*?\/>/i,
    `<meta property="og:type" content="${ogType}" />`
  ).replace(
    /<meta\s+property="og:title"[\s\S]*?\/>/i,
    `<meta property="og:title" content="${safeTitle}" />`
  ).replace(
    /<meta\s+property="og:description"[\s\S]*?\/>/i,
    `<meta property="og:description" content="${safeDesc}" />`
  ).replace(
    /<meta\s+name="twitter:title"[\s\S]*?\/>/i,
    `<meta name="twitter:title" content="${safeTitle}" />`
  ).replace(
    /<meta\s+name="twitter:description"[\s\S]*?\/>/i,
    `<meta name="twitter:description" content="${safeDesc}" />`
  ).replace("<!--SSR_HEAD-->", extraHeadTags);
  return { html, status: httpStatus };
}
function buildSitemapXml(req, db) {
  const baseUrl = getBaseUrl(req);
  const categories = getCategorySummaries(db);
  const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  const entries = [
    { loc: `${baseUrl}/`, lastmod: today, priority: "1.0" },
    { loc: `${baseUrl}/shop`, lastmod: today, priority: "0.9" },
    { loc: `${baseUrl}/community`, lastmod: today, priority: "0.7" },
    ...categories.map((c) => ({ loc: `${baseUrl}/categories/${c.slug}`, lastmod: today, priority: "0.8" })),
    ...db.builds.filter((b) => b.isActive).map((b) => ({ loc: `${baseUrl}/builds/${b.slug}`, lastmod: today, priority: "0.9" })),
    ...db.products.filter((p) => p.isActive).map((p) => ({ loc: `${baseUrl}/products/${p.slug}`, lastmod: today, priority: "0.8" })),
    ...db.legalDocuments.map((l) => ({
      loc: `${baseUrl}/policies/${l.slug}`,
      lastmod: (l.updatedAt || today).slice(0, 10),
      priority: "0.4"
    }))
  ];
  const items = entries.map(
    (e) => `  <url><loc>${escapeHtml(e.loc)}</loc>${e.lastmod ? `<lastmod>${escapeHtml(e.lastmod)}</lastmod>` : ""}<changefreq>weekly</changefreq><priority>${e.priority}</priority></url>`
  ).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${items}
</urlset>`;
}
function buildRobotsTxt(req) {
  const baseUrl = getBaseUrl(req);
  return [
    "User-agent: *",
    "Allow: /",
    "Disallow: /admin",
    "Disallow: /account",
    "Disallow: /track",
    "Disallow: /cart",
    "Disallow: /api/admin",
    "Disallow: /api/account",
    "Disallow: /api/auth",
    "Disallow: /api/orders",
    "",
    `Sitemap: ${baseUrl}/sitemap.xml`,
    ""
  ].join("\n");
}
function buildLlmsTxt(req, db) {
  const baseUrl = getBaseUrl(req);
  const storeName = db.storeProfile.storeName || storeConfig.identity.storeName;
  const tagline = db.storeProfile.tagline || storeConfig.identity.tagline;
  const about = (db.storeProfile.aboutText || db.storeProfile.seoDefaultDescription || storeConfig.seo.defaultDescription).replace(/\s+/g, " ").trim();
  const terms = db.storeProfile.terminology || storeConfig.terminology;
  const categories = getCategorySummaries(db);
  const activeBuilds = db.builds.filter((b) => b.isActive).sort((a, b) => a.displayOrder - b.displayOrder);
  const currencies = db.currencies.filter((c) => c.isActive).map((c) => c.code);
  const lines = [
    `# ${storeName}`,
    "",
    `> ${tagline}. ${about} Multi-currency pricing supported (${currencies.join(", ") || "USD, GBP, KES"}) with modular ${terms.bundlePlural.toLowerCase()} and live inventory.`,
    "",
    "## Storefront Navigation",
    `- [Storefront Home](${baseUrl}/): Featured ${terms.bundlePlural.toLowerCase()}, compatibility highlights, and curated ${terms.itemPlural.toLowerCase()}.`,
    `- [${terms.catalogTitle}](${baseUrl}/shop): Filterable catalog by category, brand, specs, stock availability, deals, and price range.`,
    `- [${terms.communityTitle}](${baseUrl}/community): Browse community-published ${terms.bundlePlural.toLowerCase()} and clone any configuration.`,
    `- [Track Order](${baseUrl}/track): Live order verification, fulfillment status, and courier delivery milestones.`,
    `- [Member Portal](${baseUrl}/account): Customer sign-in, saved ${terms.bundlePlural.toLowerCase()}, promo codes, and referral tracking.`,
    "",
    `## ${terms.bundlePlural}`,
    ...activeBuilds.map(
      (b) => `- [${b.name}](${baseUrl}/builds/${b.slug}): ${b.personaTag}. ${b.geoSummary || b.heroHeadline}`
    ),
    "",
    `## ${terms.itemPlural} Categories`,
    ...categories.map(
      (c) => `- [${c.name}](${baseUrl}/categories/${c.slug}): ${c.productCount} ${terms.itemPlural.toLowerCase()} (${c.subcategories.slice(0, 5).join(", ")})`
    ),
    "",
    "## Policies & Trust",
    ...db.legalDocuments.map(
      (doc) => `- [${doc.title}](${baseUrl}/policies/${doc.slug}): Official ${storeName} ${doc.title.toLowerCase()}.`
    ),
    "",
    "## Machine-Readable Discovery & APIs",
    `- [Agentic Resource Discovery (ARD)](${baseUrl}/.well-known/ard.json): JSON manifest of storefront endpoints, schemas, and WebMCP actions.`,
    `- [XML Sitemap](${baseUrl}/sitemap.xml): Canonical URL index across ${terms.bundlePlural.toLowerCase()}, categories, products, and policies.`,
    `- [Catalog Search API](${baseUrl}/api/catalog/products): JSON catalog search with category, brand, spec, deals, stock, sort, and price filters.`,
    `- [Storefront Home API](${baseUrl}/api/storefront/home): Active ${terms.bundlePlural.toLowerCase()}, default ${terms.slotSingular.toLowerCase()} selections, and category summaries.`,
    ""
  ];
  return lines.join("\n");
}
function buildArdManifest(req, db) {
  const baseUrl = getBaseUrl(req);
  const storeName = db.storeProfile.storeName || storeConfig.identity.storeName;
  const description = (db.storeProfile.aboutText || storeConfig.seo.defaultDescription).trim();
  const categories = getCategorySummaries(db);
  const activeBuilds = db.builds.filter((b) => b.isActive).sort((a, b) => a.displayOrder - b.displayOrder);
  const activeCurrencies = db.currencies.filter((c) => c.isActive).map((c) => c.code);
  const firstBuildSlug = activeBuilds[0]?.slug || "";
  const terms = db.storeProfile.terminology || storeConfig.terminology;
  return {
    schema_version: "1.0",
    name: storeName,
    description,
    url: baseUrl,
    llms_txt: `${baseUrl}/llms.txt`,
    sitemap: `${baseUrl}/sitemap.xml`,
    robots: `${baseUrl}/robots.txt`,
    capabilities: [
      "catalog-search",
      "modular-bundle-configuration",
      "order-tracking",
      "multi-currency-pricing",
      "webmcp"
    ],
    supported_currencies: activeCurrencies.length > 0 ? activeCurrencies : ["USD", "GBP", "KES"],
    endpoints: {
      storefront_bootstrap: {
        method: "GET",
        url: `${baseUrl}/api/storefront/bootstrap`,
        content_type: "application/json"
      },
      storefront_home: {
        method: "GET",
        url: `${baseUrl}/api/storefront/home`,
        content_type: "application/json"
      },
      catalog_search: {
        method: "GET",
        url: `${baseUrl}/api/catalog/products`,
        content_type: "application/json",
        query_parameters: [
          "search",
          "category",
          "subcategory",
          "brand",
          "build",
          "spec",
          "deals",
          "inStock",
          "minPriceUsd",
          "maxPriceUsd",
          "sort",
          "page",
          "limit"
        ]
      },
      product_detail: {
        method: "GET",
        url: `${baseUrl}/api/catalog/products/{slugOrSku}`,
        content_type: "application/json"
      },
      custom_build_detail: {
        method: "GET",
        url: `${baseUrl}/api/builds/{slug}`,
        content_type: "application/json"
      },
      cart_quote: {
        method: "POST",
        url: `${baseUrl}/api/cart/quote`,
        content_type: "application/json"
      },
      order_tracking: {
        method: "GET",
        url: `${baseUrl}/api/orders/track/{orderNumber}`,
        content_type: "application/json",
        query_parameters: ["token"]
      }
    },
    actions: [
      {
        name: "search_catalog",
        description: `Search and filter ${storeName} ${terms.itemPlural.toLowerCase()}, categories, brands, and pricing.`,
        method: "GET",
        endpoint: `${baseUrl}/api/catalog/products`,
        page_url: `${baseUrl}/shop`
      },
      {
        name: "inspect_bundle",
        description: `Inspect ${terms.slotSingular.toLowerCase()} options, compatibility rules, and tiered bundle discounts for a ${terms.bundleSingular.toLowerCase()}.`,
        method: "GET",
        endpoint: `${baseUrl}/api/builds/{slug}`,
        page_url: firstBuildSlug ? `${baseUrl}/builds/${firstBuildSlug}` : `${baseUrl}/shop`
      },
      {
        name: "track_customer_order",
        description: "Look up order fulfillment status and delivery milestones using a secure tracking token.",
        method: "GET",
        endpoint: `${baseUrl}/api/orders/track/{orderNumber}`,
        page_url: `${baseUrl}/track`
      }
    ],
    featured_builds: activeBuilds.map((b) => ({
      slug: b.slug,
      name: b.name,
      url: `${baseUrl}/builds/${b.slug}`,
      api_url: `${baseUrl}/api/builds/${b.slug}`
    })),
    categories: categories.map((c) => ({
      slug: c.slug,
      name: c.name,
      url: `${baseUrl}/categories/${c.slug}`,
      product_count: c.productCount
    }))
  };
}

// server/middleware/authCookies.ts
import crypto8 from "node:crypto";
function extractBearerToken(req) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return void 0;
  return header.slice(7).trim();
}
var CUSTOMER_SESSION_COOKIE = "sb_customer_session";
var ADMIN_SESSION_COOKIE = "sb_admin_session";
var CSRF_COOKIE_NAME = "sb_csrf";
function parseCookies(req) {
  const header = req.headers.cookie;
  if (!header) return {};
  const out = {};
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (key) out[key] = value;
  }
  return out;
}
function getCookie(req, name) {
  const value = parseCookies(req)[name];
  return value ? value : void 0;
}
function isSecureCookieContext(req, isProduction) {
  if (isProduction) return true;
  if (req.secure) return true;
  const proto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim().toLowerCase();
  return proto === "https";
}
function serializeCookie(opts) {
  const parts = [
    `${opts.name}=${opts.value || ""}`,
    "Path=/"
  ];
  if (opts.httpOnly) parts.push("HttpOnly");
  if (opts.secure) {
    parts.push("SameSite=None", "Secure", "Partitioned");
  } else {
    parts.push("SameSite=Lax");
  }
  parts.push(opts.value ? `Max-Age=${opts.maxAgeSeconds}` : "Max-Age=0");
  return parts.join("; ");
}
function appendSetCookie(res, cookieHeader) {
  const prev = res.getHeader("Set-Cookie");
  if (!prev) {
    res.setHeader("Set-Cookie", cookieHeader);
  } else if (Array.isArray(prev)) {
    res.setHeader("Set-Cookie", [...prev, cookieHeader]);
  } else {
    res.setHeader("Set-Cookie", [String(prev), cookieHeader]);
  }
}
function setRoleSessionCookie(req, res, role, token, isProduction) {
  const name = role === "admin" ? ADMIN_SESSION_COOKIE : CUSTOMER_SESSION_COOKIE;
  const secure = isSecureCookieContext(req, isProduction);
  appendSetCookie(
    res,
    serializeCookie({ name, value: token, secure, httpOnly: true, maxAgeSeconds: SESSION_TTL_SECONDS })
  );
  if (!getCookie(req, CSRF_COOKIE_NAME)) {
    appendSetCookie(
      res,
      serializeCookie({
        name: CSRF_COOKIE_NAME,
        value: generateCsrfToken(),
        secure,
        httpOnly: false,
        maxAgeSeconds: SESSION_TTL_SECONDS
      })
    );
  }
}
function clearRoleSessionCookie(req, res, role, isProduction) {
  const name = role === "admin" ? ADMIN_SESSION_COOKIE : CUSTOMER_SESSION_COOKIE;
  const secure = isSecureCookieContext(req, isProduction);
  appendSetCookie(
    res,
    serializeCookie({ name, value: "", secure, httpOnly: true, maxAgeSeconds: 0 })
  );
}
async function resolveSessionToken(raw) {
  if (!raw) return null;
  const tokenHash = hashSessionToken(raw);
  let record;
  try {
    record = await findSession(tokenHash);
  } catch {
    return null;
  }
  if (!record) return null;
  const expiresMs = new Date(record.expiresAt).getTime();
  if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
    await deleteSession(tokenHash).catch(() => {
    });
    return null;
  }
  return {
    sub: record.sub,
    role: record.role,
    email: record.email,
    exp: Math.floor(expiresMs / 1e3)
  };
}
async function resolveCustomerSession(req) {
  const cookieToken = getCookie(req, CUSTOMER_SESSION_COOKIE);
  const bearerToken = extractBearerToken(req);
  const resolved = await resolveSessionToken(cookieToken || bearerToken);
  if (!resolved || resolved.role !== "customer") return null;
  return resolved;
}
async function resolveAdminSession(req) {
  const cookieToken = getCookie(req, ADMIN_SESSION_COOKIE);
  const bearerToken = extractBearerToken(req);
  const resolved = await resolveSessionToken(cookieToken || bearerToken);
  if (!resolved || resolved.role !== "admin") return null;
  return resolved;
}
async function issueSession(req, res, payload, isProduction) {
  const token = generateSessionToken();
  const now = Date.now();
  await createSession({
    tokenHash: hashSessionToken(token),
    sub: payload.sub,
    role: payload.role,
    email: payload.email,
    expiresAt: new Date(now + SESSION_TTL_SECONDS * 1e3).toISOString(),
    createdAt: new Date(now).toISOString()
  });
  setRoleSessionCookie(req, res, payload.role, token, isProduction);
  return token;
}
async function requireCustomer(req, res, next) {
  const payload = await resolveCustomerSession(req);
  if (!payload) {
    res.status(401).json({ error: "Customer authentication required." });
    return;
  }
  req.auth = payload;
  next();
}
async function requireAdmin(req, res, next) {
  const payload = await resolveAdminSession(req);
  if (!payload) {
    res.status(401).json({ error: "Admin authentication required." });
    return;
  }
  req.auth = payload;
  next();
}
function extractGuestTrackingToken(req) {
  const headerToken = req.headers["x-order-tracking-token"];
  if (typeof headerToken === "string" && headerToken.trim()) return headerToken.trim();
  const queryToken = req.query.token;
  if (typeof queryToken === "string" && queryToken.trim()) return queryToken.trim();
  const bodyToken = req.body?.trackingToken;
  if (typeof bodyToken === "string" && bodyToken.trim()) return bodyToken.trim();
  return void 0;
}
async function verifyOrderAccess(req, order, options = {}) {
  const adminAuth = await resolveAdminSession(req);
  if (adminAuth) return true;
  const customerAuth = await resolveCustomerSession(req);
  if (customerAuth && (order.customerId === customerAuth.sub || order.customerEmail.toLowerCase() === customerAuth.email.toLowerCase())) {
    return true;
  }
  const storedHash = await getOrderTrackingTokenHash(order.orderNumber);
  const candidateToken = extractGuestTrackingToken(req);
  if (storedHash) {
    return verifyOrderTrackingToken(candidateToken, storedHash);
  }
  const email = (options.customerEmail || "").trim().toLowerCase();
  return Boolean(email && order.customerEmail.toLowerCase() === email);
}
async function logAdminAudit(req, action, targetType, targetId, details = {}) {
  try {
    await appendAdminAuditLog({
      id: `aud-${crypto8.randomBytes(6).toString("hex")}`,
      actorSub: req.auth?.sub || "admin-owner",
      actorRole: req.auth?.role || "admin",
      actorEmail: req.auth?.email || "admin@spacebuilds",
      action,
      targetType,
      targetId,
      before: details.before !== void 0 ? redactSensitiveValue(details.before) : void 0,
      after: details.after !== void 0 ? redactSensitiveValue(details.after) : void 0,
      metadata: details.metadata ? redactSensitiveValue(details.metadata) : void 0,
      ipAddress: getClientIp(req),
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    });
  } catch (err) {
    console.error("[SpaceBuilds:audit] Failed to persist admin audit log:", err);
  }
}
function timingSafeStringMatch(a, b) {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto8.timingSafeEqual(bufA, bufB);
}
function resolveRequestBaseUrl(req, configuredAppUrl) {
  if (configuredAppUrl) return configuredAppUrl;
  const proto = req.headers["x-forwarded-proto"]?.split(",")[0] || req.protocol || "http";
  const host = req.headers["x-forwarded-host"]?.split(",")[0] || req.get("host") || "localhost:3000";
  return `${proto}://${host}`;
}

// server/routes/seoRoutes.ts
function registerSeoRoutes(app) {
  app.get("/sitemap.xml", (req, res) => {
    const db = getDb();
    res.type("application/xml").send(buildSitemapXml(req, db));
  });
  app.get("/robots.txt", (req, res) => {
    res.type("text/plain").send(buildRobotsTxt(req));
  });
  app.get("/llms.txt", (req, res) => {
    const db = getDb();
    res.status(200).set("Access-Control-Allow-Origin", "*").set("Cache-Control", "public, max-age=300").type("text/plain; charset=utf-8").send(buildLlmsTxt(req, db));
  });
  app.get("/.well-known/ard.json", (req, res) => {
    const db = getDb();
    res.status(200).set("Access-Control-Allow-Origin", "*").set("Cache-Control", "public, max-age=300").type("application/json; charset=utf-8").send(JSON.stringify(buildArdManifest(req, db), null, 2));
  });
}

// server/routes/mediaRoutes.ts
function registerMediaRoutes(app, deps) {
  const { requireAdmin: requireAdmin2, requireAdminWith2fa } = deps;
  app.get("/api/media/:id", async (req, res) => {
    const id = String(req.params.id || "").trim();
    if (!/^med-[a-zA-Z0-9-]+$/.test(id)) {
      res.status(400).json({ error: "Invalid media id." });
      return;
    }
    const asset = await getMediaAssetById(id);
    if (!asset) {
      res.status(404).json({ error: "Media asset not found." });
      return;
    }
    const useThumb = req.query.variant === "thumb" && asset.thumbBase64;
    const buffer = Buffer.from(useThumb ? asset.thumbBase64 : asset.dataBase64, "base64");
    res.setHeader("Content-Type", asset.mimeType || "image/webp");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.send(buffer);
  });
  app.get("/api/admin/media", requireAdmin2, async (_req, res) => {
    const items = await listMediaAssets();
    res.json({ items });
  });
  app.post("/api/admin/media/upload", requireAdminWith2fa, async (req, res) => {
    const body = req.body || {};
    try {
      const processed = await processUploadedImage({
        base64Data: body.dataBase64 || "",
        originalName: body.filename || "product-image",
        altText: body.altText
      });
      const saved = await saveMediaAsset(processed);
      await logAdminAudit(req, "media.uploaded", "media_asset", saved.id, {
        after: { id: saved.id, originalName: saved.originalName, sizeBytes: saved.sizeBytes, width: saved.width, height: saved.height }
      });
      res.status(201).json({ asset: saved });
    } catch (err) {
      if (err instanceof MediaValidationError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      throw err;
    }
  });
  app.put("/api/admin/media/:id", requireAdminWith2fa, async (req, res) => {
    const id = String(req.params.id || "");
    const altText = typeof req.body?.altText === "string" ? req.body.altText : "";
    const updated = await updateMediaAssetMeta(id, { altText });
    if (!updated) {
      res.status(404).json({ error: "Media asset not found." });
      return;
    }
    await logAdminAudit(req, "media.updated", "media_asset", updated.id, {
      after: { altText: updated.altText }
    });
    res.json({ asset: updated });
  });
  app.delete("/api/admin/media/:id", requireAdminWith2fa, async (req, res) => {
    const id = String(req.params.id || "");
    const deleted = await deleteMediaAsset(id);
    if (!deleted) {
      res.status(404).json({ error: "Media asset not found." });
      return;
    }
    const db = getDb();
    let detachedCount = 0;
    for (const prod of db.products) {
      if (Array.isArray(prod.images) && prod.images.some((img) => img.mediaId === id)) {
        prod.images = prod.images.filter((img) => img.mediaId !== id);
        if (prod.imageUrl === `/api/media/${id}`) {
          prod.imageUrl = prod.images[0]?.url;
        }
        detachedCount += 1;
      } else if (prod.imageUrl === `/api/media/${id}`) {
        prod.imageUrl = void 0;
        detachedCount += 1;
      }
    }
    if (detachedCount > 0) saveDb(db);
    await logAdminAudit(req, "media.deleted", "media_asset", id, { metadata: { detachedCount } });
    res.json({ deleted: true, detachedProducts: detachedCount });
  });
  app.put("/api/admin/products/:sku/images", requireAdminWith2fa, async (req, res) => {
    const db = getDb();
    const skuParam = String(req.params.sku || "").toUpperCase();
    const product = db.products.find((p) => p.sku.toUpperCase() === skuParam);
    if (!product) {
      res.status(404).json({ error: "Product not found." });
      return;
    }
    const rawImages = req.body?.images;
    if (!Array.isArray(rawImages)) {
      res.status(400).json({ error: "images array is required." });
      return;
    }
    const normalized = [];
    for (let i = 0; i < Math.min(12, rawImages.length); i += 1) {
      const item = rawImages[i];
      const safeUrl = sanitizeSafeMediaUrl(item.url);
      if (!safeUrl) {
        res.status(400).json({ error: `Invalid image URL at index ${i}.` });
        return;
      }
      normalized.push({
        ...item.mediaId ? { mediaId: String(item.mediaId).slice(0, 80) } : {},
        url: safeUrl,
        ...item.thumbUrl && sanitizeSafeMediaUrl(item.thumbUrl) ? { thumbUrl: sanitizeSafeMediaUrl(item.thumbUrl) } : {},
        alt: String(item.alt || product.name).trim().slice(0, 220),
        sortOrder: i,
        isPrimary: Boolean(item.isPrimary)
      });
    }
    if (normalized.length > 0 && !normalized.some((img) => img.isPrimary)) {
      normalized[0].isPrimary = true;
    }
    const primary = normalized.find((img) => img.isPrimary) || normalized[0];
    product.images = normalized;
    product.imageUrl = primary?.url;
    saveDb(db);
    await logAdminAudit(req, "product.images_updated", "product", product.sku, {
      after: { count: normalized.length, primaryUrl: product.imageUrl }
    });
    res.json({ product });
  });
}

// server/csvCatalog.ts
var VALID_ZONES = /* @__PURE__ */ new Set(["compute", "display", "input", "studio", "power"]);
function slugify2(value) {
  return value.toLowerCase().replace(/['"]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}
function neutralizeCsvCell(value) {
  const str = String(value ?? "");
  const trimmed = str.replace(/\r\n/g, " ").replace(/[\r\n]/g, " ");
  const safe = /^[=+\-@\t]/.test(trimmed) ? `'${trimmed}` : trimmed;
  if (/[",]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}
function serializeCsv(headers, rows) {
  const lines = [headers.map((h) => neutralizeCsvCell(h)).join(",")];
  for (const row of rows) {
    lines.push(row.map((cell) => neutralizeCsvCell(cell)).join(","));
  }
  return `${lines.join("\n")}
`;
}
function parseCsv(rawText) {
  const text = String(rawText || "").replace(/^\uFEFF/, "");
  const records = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(field.trim());
      records.push(row);
      row = [];
      field = "";
      i += 1;
    } else if (ch === "\n" || ch === "\r") {
      row.push(field.trim());
      records.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    records.push(row);
  }
  const nonEmpty = records.filter((r) => r.some((cell) => cell !== ""));
  if (nonEmpty.length === 0) {
    return { headers: [], rows: [] };
  }
  const headers = nonEmpty[0].map((h) => h.trim().toLowerCase());
  const rows = nonEmpty.slice(1).map((cols, idx) => {
    const values = {};
    headers.forEach((header, colIdx) => {
      let val = cols[colIdx] ?? "";
      if (/^'[=+\-@\t]/.test(val)) {
        val = val.slice(1);
      }
      values[header] = val;
    });
    return { rowNumber: idx + 2, values };
  });
  return { headers, rows };
}
function parseBoolCell(raw, fallback) {
  if (raw === void 0 || raw === "") return fallback;
  const v = raw.trim().toLowerCase();
  if (["true", "1", "yes", "y", "active"].includes(v)) return true;
  if (["false", "0", "no", "n", "inactive"].includes(v)) return false;
  return null;
}
function parsePositiveNumber(raw) {
  if (raw === void 0 || raw === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}
function getSampleCsv(kind, storeName = "Your Store") {
  switch (kind) {
    case "products":
      return serializeCsv(
        [
          "sku",
          "name",
          "brand",
          "category",
          "subcategory",
          "swap_group",
          "price_usd",
          "sale_price_usd",
          "stock_qty",
          "key_specs",
          "compatibility_tags",
          "image_url",
          "is_active"
        ],
        [
          [
            "CAM-BODY-001",
            "Mirrorless Full-Frame Body 45MP",
            "LumenOptic",
            "Camera Bodies",
            "Full-Frame Mirrorless",
            "camera_body",
            2499,
            2299,
            12,
            "45MP sensor; 8K30 video; Dual CFexpress slots",
            "mount:rf;voltage:usb-pd",
            "",
            "true"
          ],
          [
            "CAM-LENS-001",
            "24-70mm f/2.8 Standard Zoom Lens",
            "LumenOptic",
            "Lenses",
            "Zoom Lens",
            "camera_lens",
            1899,
            "",
            9,
            "f/2.8 constant aperture; Weather-sealed; Optical IS",
            "mount:rf;filter:82mm",
            "",
            "true"
          ]
        ]
      );
    case "categories":
      return serializeCsv(
        ["slug", "name"],
        [
          ["camera-bodies", "Camera Bodies"],
          ["lenses", "Lenses & Optics"],
          ["lighting", "Studio Lighting"],
          ["tripods-support", `${storeName} Support & Tripods`]
        ]
      );
    case "compatibility_groups":
      return serializeCsv(
        ["id", "label", "zone", "description"],
        [
          ["camera_body", "Camera Body", "compute", "Primary photo or video body"],
          ["camera_lens", "Lens", "display", "Mount-matched prime or zoom optics"],
          ["field_light", "Lighting Kit", "studio", "Continuous LED or strobe fixtures"],
          ["tripod_support", "Tripod & Head", "power", "Support legs and fluid/ball heads"]
        ]
      );
    case "bulk_updates":
      return serializeCsv(
        ["sku", "price_usd", "sale_price_usd", "stock_qty", "is_active"],
        [
          ["CAM-BODY-001", 2399, 2199, 18, "true"],
          ["CAM-LENS-001", 1849, "", 6, "true"]
        ]
      );
  }
}
function exportCatalogCsv(db, kind) {
  switch (kind) {
    case "products":
      return serializeCsv(
        [
          "sku",
          "name",
          "brand",
          "category",
          "subcategory",
          "swap_group",
          "price_usd",
          "sale_price_usd",
          "stock_qty",
          "key_specs",
          "compatibility_tags",
          "image_url",
          "is_active"
        ],
        db.products.map((p) => [
          p.sku,
          p.name,
          p.brand,
          p.category,
          p.subcategory,
          p.swapGroup,
          p.priceUsd,
          p.salePriceUsd ?? "",
          p.stockQty,
          (p.keySpecs || []).join("; "),
          (p.compatibilityTags || []).join("; "),
          p.imageUrl || "",
          p.isActive ? "true" : "false"
        ])
      );
    case "categories": {
      const cats = db.storeProfile.categories?.length ? db.storeProfile.categories : Array.from(
        new Map(db.products.map((p) => [p.categorySlug, { slug: p.categorySlug, name: p.category }])).values()
      );
      return serializeCsv(
        ["slug", "name"],
        cats.map((c) => [c.slug, c.name])
      );
    }
    case "compatibility_groups": {
      const groups = db.storeProfile.compatibilityGroups || [];
      return serializeCsv(
        ["id", "label", "zone", "description"],
        groups.map((g) => [g.id, g.label, g.zone, g.description || ""])
      );
    }
    case "bulk_updates":
      return serializeCsv(
        ["sku", "price_usd", "sale_price_usd", "stock_qty", "is_active"],
        db.products.map((p) => [
          p.sku,
          p.priceUsd,
          p.salePriceUsd ?? "",
          p.stockQty,
          p.isActive ? "true" : "false"
        ])
      );
  }
}
function validateCsvImport(db, kind, csvText) {
  const { headers, rows } = parseCsv(csvText);
  const errors = [];
  const previewRows = [];
  let toCreate = 0;
  let toUpdate = 0;
  if (headers.length === 0 || rows.length === 0) {
    return {
      preview: {
        kind,
        totalRows: 0,
        validRows: 0,
        errorCount: 1,
        errors: [{ rowNumber: 1, message: "CSV is empty or missing data rows." }],
        previewRows: [],
        toCreate: 0,
        toUpdate: 0
      }
    };
  }
  if (rows.length > 500) {
    return {
      preview: {
        kind,
        totalRows: rows.length,
        validRows: 0,
        errorCount: 1,
        errors: [{ rowNumber: 1, message: "CSV exceeds maximum of 500 rows per import." }],
        previewRows: [],
        toCreate: 0,
        toUpdate: 0
      }
    };
  }
  const existingBySku = new Map(db.products.map((p) => [p.sku.toUpperCase(), p]));
  const storeName = db.storeProfile.storeName || "Store";
  const gbpRate = db.currencies.find((c) => c.code === "GBP")?.exchangeRateFromUsd || 0.79;
  const kesRate = db.currencies.find((c) => c.code === "KES")?.exchangeRateFromUsd || 129;
  if (kind === "products") {
    const required = ["sku", "name", "category", "swap_group", "price_usd"];
    for (const col of required) {
      if (!headers.includes(col)) {
        errors.push({ rowNumber: 1, field: col, message: `Missing required column "${col}".` });
      }
    }
    const productsToUpsert = [];
    const seenSkus = /* @__PURE__ */ new Set();
    if (errors.length === 0) {
      for (const row of rows) {
        const sku = (row.values.sku || "").trim().toUpperCase();
        const name = (row.values.name || "").trim();
        const category = (row.values.category || "").trim();
        const swapGroup = (row.values.swap_group || "").trim();
        const priceUsd = parsePositiveNumber(row.values.price_usd);
        const saleRaw = row.values.sale_price_usd;
        const salePriceUsd = saleRaw ? parsePositiveNumber(saleRaw) : void 0;
        const stockRaw = row.values.stock_qty;
        const stockQty = stockRaw ? parsePositiveNumber(stockRaw) : 10;
        const isActive = parseBoolCell(row.values.is_active, true);
        const rowErrStart = errors.length;
        if (!sku || !/^[A-Z0-9_-]{2,40}$/.test(sku)) {
          errors.push({ rowNumber: row.rowNumber, field: "sku", message: "SKU must be 2\u201340 alphanumeric/dash characters." });
        } else if (seenSkus.has(sku)) {
          errors.push({ rowNumber: row.rowNumber, field: "sku", message: `Duplicate SKU "${sku}" inside CSV.` });
        }
        if (!name) errors.push({ rowNumber: row.rowNumber, field: "name", message: "Product name is required." });
        if (!category) errors.push({ rowNumber: row.rowNumber, field: "category", message: "Category is required." });
        if (!swapGroup) errors.push({ rowNumber: row.rowNumber, field: "swap_group", message: "swap_group is required." });
        if (priceUsd === null || priceUsd <= 0) {
          errors.push({ rowNumber: row.rowNumber, field: "price_usd", message: "price_usd must be a positive number." });
        }
        if (saleRaw && (salePriceUsd === null || salePriceUsd === void 0 || priceUsd !== null && salePriceUsd >= priceUsd)) {
          errors.push({ rowNumber: row.rowNumber, field: "sale_price_usd", message: "sale_price_usd must be lower than price_usd." });
        }
        if (stockQty === null || !Number.isInteger(stockQty)) {
          errors.push({ rowNumber: row.rowNumber, field: "stock_qty", message: "stock_qty must be a non-negative integer." });
        }
        if (isActive === null) {
          errors.push({ rowNumber: row.rowNumber, field: "is_active", message: "is_active must be true/false or yes/no." });
        }
        if (errors.length === rowErrStart && priceUsd !== null && stockQty !== null && isActive !== null) {
          seenSkus.add(sku);
          const existing = existingBySku.get(sku);
          const slug = existing?.slug || `${sku.toLowerCase()}-${slugify2(name).slice(0, 48)}`;
          const keySpecs = (row.values.key_specs || "").split(";").map((s) => s.trim()).filter(Boolean);
          const compatibilityTags = (row.values.compatibility_tags || "").split(";").map((s) => s.trim()).filter(Boolean);
          const safeImg = sanitizeSafeMediaUrl(row.values.image_url);
          const brand = (row.values.brand || existing?.brand || name.split(" ")[0] || storeName).trim();
          const subcategory = (row.values.subcategory || existing?.subcategory || category).trim();
          const prod = {
            ...existing || {},
            id: existing?.id || sku,
            sku,
            slug,
            name,
            brand,
            category,
            categorySlug: slugify2(category),
            subcategory,
            swapGroup,
            builds: existing?.builds || [],
            isDefaultBuildItem: existing?.isDefaultBuildItem ?? false,
            priceUsd: Math.round(priceUsd * 100) / 100,
            priceGbp: Math.round(priceUsd * gbpRate * 100) / 100,
            priceKes: Math.round(priceUsd * kesRate),
            salePriceUsd: typeof salePriceUsd === "number" ? Math.round(salePriceUsd * 100) / 100 : void 0,
            saleBadgeText: typeof salePriceUsd === "number" ? `Save $${Math.round(priceUsd - salePriceUsd)}` : void 0,
            stockQty,
            relatedAddOnSkus: existing?.relatedAddOnSkus || [],
            keySpecs: keySpecs.length > 0 ? keySpecs : existing?.keySpecs || [],
            compatibilityTags: compatibilityTags.length > 0 ? compatibilityTags : existing?.compatibilityTags,
            imageUrl: safeImg ?? existing?.imageUrl,
            images: existing?.images,
            isActive,
            seo: existing?.seo || {
              title: `${name} | ${storeName}`,
              description: `${name} \u2014 ${keySpecs.slice(0, 3).join(", ") || category}.`,
              keywords: `${name}, ${category}, ${brand}`,
              canonicalPath: `/products/${slug}`
            },
            geoSummary: existing?.geoSummary || `${name} in ${category} (${subcategory}).`,
            aeoFaqs: existing?.aeoFaqs || []
          };
          productsToUpsert.push(prod);
          if (existing) toUpdate += 1;
          else toCreate += 1;
          previewRows.push({
            rowNumber: row.rowNumber,
            action: existing ? "update" : "create",
            sku,
            name,
            category,
            priceUsd: prod.priceUsd,
            stockQty: prod.stockQty,
            isActive: prod.isActive
          });
        }
      }
    }
    return {
      preview: {
        kind,
        totalRows: rows.length,
        validRows: productsToUpsert.length,
        errorCount: errors.length,
        errors,
        previewRows: previewRows.slice(0, 50),
        toCreate,
        toUpdate
      },
      productsToUpsert
    };
  }
  if (kind === "categories") {
    const existingCats = new Set((db.storeProfile.categories || []).map((c) => c.slug));
    const categoriesToUpsert = [];
    for (const row of rows) {
      const name = (row.values.name || "").trim();
      const slug = slugify2(row.values.slug || name);
      if (!name) {
        errors.push({ rowNumber: row.rowNumber, field: "name", message: "Category name is required." });
        continue;
      }
      if (!slug) {
        errors.push({ rowNumber: row.rowNumber, field: "slug", message: "Category slug is invalid." });
        continue;
      }
      categoriesToUpsert.push({ slug, name });
      if (existingCats.has(slug)) toUpdate += 1;
      else toCreate += 1;
      previewRows.push({ rowNumber: row.rowNumber, action: existingCats.has(slug) ? "update" : "create", slug, name });
    }
    return {
      preview: {
        kind,
        totalRows: rows.length,
        validRows: categoriesToUpsert.length,
        errorCount: errors.length,
        errors,
        previewRows: previewRows.slice(0, 50),
        toCreate,
        toUpdate
      },
      categoriesToUpsert
    };
  }
  if (kind === "compatibility_groups") {
    const existingGroups = new Set((db.storeProfile.compatibilityGroups || []).map((g) => g.id));
    const groupsToUpsert = [];
    for (const row of rows) {
      const id = (row.values.id || "").trim().toLowerCase().replace(/[^a-z0-9_]+/g, "_");
      const label = (row.values.label || "").trim();
      const zone = (row.values.zone || "compute").trim().toLowerCase();
      const description = (row.values.description || "").trim() || void 0;
      if (!id) {
        errors.push({ rowNumber: row.rowNumber, field: "id", message: "Compatibility group id is required." });
        continue;
      }
      if (!label) {
        errors.push({ rowNumber: row.rowNumber, field: "label", message: "Compatibility group label is required." });
        continue;
      }
      if (!VALID_ZONES.has(zone)) {
        errors.push({
          rowNumber: row.rowNumber,
          field: "zone",
          message: `zone must be one of: ${Array.from(VALID_ZONES).join(", ")}.`
        });
        continue;
      }
      groupsToUpsert.push({ id, label, zone, description });
      if (existingGroups.has(id)) toUpdate += 1;
      else toCreate += 1;
      previewRows.push({ rowNumber: row.rowNumber, action: existingGroups.has(id) ? "update" : "create", id, label, zone });
    }
    return {
      preview: {
        kind,
        totalRows: rows.length,
        validRows: groupsToUpsert.length,
        errorCount: errors.length,
        errors,
        previewRows: previewRows.slice(0, 50),
        toCreate,
        toUpdate
      },
      groupsToUpsert
    };
  }
  const bulkUpdates = [];
  for (const row of rows) {
    const sku = (row.values.sku || "").trim().toUpperCase();
    const existing = existingBySku.get(sku);
    if (!sku || !existing) {
      errors.push({ rowNumber: row.rowNumber, field: "sku", message: `SKU "${sku || "(blank)"}" not found in catalog.` });
      continue;
    }
    const update = { sku: existing.sku };
    const rowErrStart = errors.length;
    if (row.values.price_usd !== void 0 && row.values.price_usd !== "") {
      const priceUsd = parsePositiveNumber(row.values.price_usd);
      if (priceUsd === null || priceUsd <= 0) {
        errors.push({ rowNumber: row.rowNumber, field: "price_usd", message: "price_usd must be a positive number." });
      } else {
        update.priceUsd = Math.round(priceUsd * 100) / 100;
      }
    }
    if (row.values.sale_price_usd !== void 0) {
      if (row.values.sale_price_usd === "") {
        update.salePriceUsd = null;
      } else {
        const sale = parsePositiveNumber(row.values.sale_price_usd);
        const refPrice = update.priceUsd ?? existing.priceUsd;
        if (sale === null || sale >= refPrice) {
          errors.push({ rowNumber: row.rowNumber, field: "sale_price_usd", message: "sale_price_usd must be lower than price_usd." });
        } else {
          update.salePriceUsd = Math.round(sale * 100) / 100;
        }
      }
    }
    if (row.values.stock_qty !== void 0 && row.values.stock_qty !== "") {
      const stock = parsePositiveNumber(row.values.stock_qty);
      if (stock === null || !Number.isInteger(stock)) {
        errors.push({ rowNumber: row.rowNumber, field: "stock_qty", message: "stock_qty must be a non-negative integer." });
      } else {
        update.stockQty = stock;
      }
    }
    if (row.values.is_active !== void 0 && row.values.is_active !== "") {
      const active = parseBoolCell(row.values.is_active, existing.isActive);
      if (active === null) {
        errors.push({ rowNumber: row.rowNumber, field: "is_active", message: "is_active must be true/false or yes/no." });
      } else {
        update.isActive = active;
      }
    }
    if (errors.length === rowErrStart) {
      bulkUpdates.push(update);
      toUpdate += 1;
      previewRows.push({
        rowNumber: row.rowNumber,
        action: "update",
        sku: existing.sku,
        priceUsd: update.priceUsd ?? existing.priceUsd,
        stockQty: update.stockQty ?? existing.stockQty,
        isActive: update.isActive ?? existing.isActive
      });
    }
  }
  return {
    preview: {
      kind,
      totalRows: rows.length,
      validRows: bulkUpdates.length,
      errorCount: errors.length,
      errors,
      previewRows: previewRows.slice(0, 50),
      toCreate: 0,
      toUpdate
    },
    bulkUpdates
  };
}

// server/routes/csvRoutes.ts
function parseCsvKind(raw) {
  const val = String(raw || "products").toLowerCase();
  if (val === "categories" || val === "compatibility_groups" || val === "bulk_updates") {
    return val;
  }
  return "products";
}
function registerCsvRoutes(app, deps) {
  const { requireAdmin: requireAdmin2, requireAdminWith2fa } = deps;
  app.get("/api/admin/catalog/csv/sample", requireAdmin2, (req, res) => {
    const kind = parseCsvKind(req.query.kind);
    const db = getDb();
    const csv = getSampleCsv(kind, db.storeProfile.storeName || "Store");
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="sample-${kind}.csv"`);
    res.send(csv);
  });
  app.get("/api/admin/catalog/csv/export", requireAdmin2, (req, res) => {
    const kind = parseCsvKind(req.query.kind);
    const db = getDb();
    const csv = exportCatalogCsv(db, kind);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="export-${kind}.csv"`);
    res.send(csv);
  });
  app.post("/api/admin/catalog/csv/preview", requireAdmin2, (req, res) => {
    const db = getDb();
    const kind = parseCsvKind(req.body?.kind);
    const csvText = String(req.body?.csvText || "");
    const result = validateCsvImport(db, kind, csvText);
    res.json(result.preview);
  });
  app.post("/api/admin/catalog/csv/import", requireAdminWith2fa, async (req, res) => {
    const db = getDb();
    const kind = parseCsvKind(req.body?.kind);
    const csvText = String(req.body?.csvText || "");
    const validated = validateCsvImport(db, kind, csvText);
    if (validated.preview.errorCount > 0) {
      res.status(422).json({
        error: `Import blocked: ${validated.preview.errorCount} validation error(s) found.`,
        preview: validated.preview
      });
      return;
    }
    const syncStock = [];
    if (kind === "products" && validated.productsToUpsert) {
      const idxBySku = new Map(db.products.map((p, idx) => [p.sku.toUpperCase(), idx]));
      for (const prod of validated.productsToUpsert) {
        const idx = idxBySku.get(prod.sku.toUpperCase());
        if (idx !== void 0) {
          db.products[idx] = prod;
        } else {
          db.products.push(prod);
        }
        syncStock.push({ sku: prod.sku, onHandQty: prod.stockQty, lowStockThreshold: prod.lowStockThreshold ?? 5 });
      }
    } else if (kind === "categories" && validated.categoriesToUpsert) {
      const map = new Map((db.storeProfile.categories || []).map((c) => [c.slug, c]));
      for (const c of validated.categoriesToUpsert) map.set(c.slug, c);
      db.storeProfile.categories = Array.from(map.values());
    } else if (kind === "compatibility_groups" && validated.groupsToUpsert) {
      const map = new Map((db.storeProfile.compatibilityGroups || []).map((g) => [g.id, g]));
      for (const g of validated.groupsToUpsert) map.set(g.id, g);
      db.storeProfile.compatibilityGroups = Array.from(map.values());
    } else if (kind === "bulk_updates" && validated.bulkUpdates) {
      const gbpRate = db.currencies.find((c) => c.code === "GBP")?.exchangeRateFromUsd || 0.79;
      const kesRate = db.currencies.find((c) => c.code === "KES")?.exchangeRateFromUsd || 129;
      for (const patch of validated.bulkUpdates) {
        const target = db.products.find((p) => p.sku.toUpperCase() === patch.sku.toUpperCase());
        if (!target) continue;
        if (typeof patch.priceUsd === "number") {
          target.priceUsd = patch.priceUsd;
          target.priceGbp = Math.round(patch.priceUsd * gbpRate * 100) / 100;
          target.priceKes = Math.round(patch.priceUsd * kesRate);
        }
        if (patch.salePriceUsd === null) {
          target.salePriceUsd = void 0;
          target.saleBadgeText = void 0;
        } else if (typeof patch.salePriceUsd === "number") {
          target.salePriceUsd = patch.salePriceUsd;
          target.saleBadgeText = `Save $${Math.round(target.priceUsd - patch.salePriceUsd)}`;
        }
        if (typeof patch.stockQty === "number") {
          target.stockQty = patch.stockQty;
          syncStock.push({ sku: target.sku, onHandQty: patch.stockQty, lowStockThreshold: target.lowStockThreshold ?? 5 });
        }
        if (typeof patch.isActive === "boolean") {
          target.isActive = patch.isActive;
        }
      }
    }
    saveDb(db);
    if (syncStock.length > 0) {
      await ensureInventoryItems(syncStock);
    }
    await logAdminAudit(req, "catalog.csv_imported", "catalog", kind, {
      after: { toCreate: validated.preview.toCreate, toUpdate: validated.preview.toUpdate, totalRows: validated.preview.totalRows }
    });
    res.json({
      imported: true,
      summary: validated.preview,
      productCount: db.products.length
    });
  });
}

// server/routes/setupRoutes.ts
function registerSetupRoutes(app, deps) {
  const { requireAdmin: requireAdmin2, requireAdminWith2fa, env, emailAdapter } = deps;
  app.get("/api/admin/setup/presets", requireAdmin2, (_req, res) => {
    res.json({
      presets: VERTICAL_PRESET_LIST.map((p) => ({
        id: p.id,
        label: p.label,
        description: p.description,
        defaultStoreName: p.defaultStoreName,
        defaultTagline: p.defaultTagline,
        orderNumberPrefix: p.orderNumberPrefix,
        defaultThemeKey: p.defaultThemeKey,
        primaryHex: p.primaryHex,
        accentHex: p.accentHex,
        surfaceTintHex: p.surfaceTintHex,
        sampleProductCount: p.sampleProducts.length,
        sampleBuildCount: p.sampleBuilds.length
      }))
    });
  });
  app.get("/api/admin/setup/status", requireAdmin2, async (_req, res) => {
    const db = getDb();
    const repo = getRepository();
    const dbHealthy = repo.checkHealth ? await repo.checkHealth() : true;
    const ordersRes = await listOrders({ page: 1, pageSize: 1 });
    const stripeConfigured = Boolean(process.env.STRIPE_SECRET_KEY?.trim());
    const stripeWebhookConfigured = Boolean(process.env.STRIPE_WEBHOOK_SECRET?.trim());
    const finalizedLegal = db.legalDocuments.filter((d) => d.isFinalized).length;
    const allLegalFinalized = db.legalDocuments.length > 0 && finalizedLegal === db.legalDocuments.length;
    const demoDataActive = Boolean(db.storeProfile.demoDataActive ?? env.appMode === "demo");
    const hasBranding = Boolean(
      db.storeProfile.storeName?.trim() && db.storeProfile.supportEmail?.trim() && db.brandColors?.primaryHex
    );
    const checklist = [
      {
        id: "database",
        label: "Database connection & migrations",
        status: dbHealthy ? "ready" : "action_required",
        detail: dbHealthy ? `Connected using ${repo.adapterName} storage adapter.` : "Database health check failed. Verify DATABASE_URL."
      },
      {
        id: "admin_security",
        label: "Administrator account & 2FA",
        status: db.adminTotp?.enabled ? "ready" : env.isProduction ? "action_required" : "warning",
        detail: db.adminTotp?.enabled ? "Administrator credentials and TOTP two-factor authentication are enabled." : "Admin account active. Enable TOTP 2FA before going live in production.",
        actionTab: "setup"
      },
      {
        id: "stripe",
        label: "Stripe payments & webhook readiness",
        status: stripeConfigured && stripeWebhookConfigured ? "ready" : env.isProduction ? "action_required" : "warning",
        detail: stripeConfigured && stripeWebhookConfigured ? "Stripe API key and webhook signing secret are configured." : env.appMode === "demo" ? "Running in simulated demo checkout mode. Add Stripe keys before accepting live payments." : "STRIPE_SECRET_KEY and/or STRIPE_WEBHOOK_SECRET are not configured yet.",
        actionTab: "setup"
      },
      {
        id: "email",
        label: "Transactional email delivery",
        status: emailAdapter.providerId === "simulated" ? env.isProduction ? "warning" : "ready" : "ready",
        detail: emailAdapter.providerId === "simulated" ? "Using simulated email delivery for preview/testing." : `Email provider active: ${emailAdapter.providerId}.`,
        actionTab: "orders"
      },
      {
        id: "branding",
        label: "Store identity & branding",
        status: hasBranding ? "ready" : "action_required",
        detail: hasBranding ? `Active brand: ${db.storeProfile.storeName} (${db.storeProfile.orderNumberPrefix || "SB"} orders).` : "Complete store name, support email, and brand colors.",
        actionTab: "colors"
      },
      {
        id: "legal",
        label: "Legal & policy pages finalized",
        status: allLegalFinalized ? "ready" : "warning",
        detail: `${finalizedLegal} of ${db.legalDocuments.length} legal pages marked finalized.`,
        actionTab: "legal"
      },
      {
        id: "demo_data",
        label: "Demo data cleanup",
        status: demoDataActive ? env.isProduction ? "action_required" : "warning" : "ready",
        detail: demoDataActive ? "Sample/demo catalog records are currently active. Purge before production launch." : "Clean store data \u2014 no demo catalog flag active.",
        actionTab: "setup"
      }
    ];
    const payload = {
      appMode: env.appMode,
      setupWizardCompleted: Boolean(db.storeProfile.setupWizardCompleted),
      demoDataActive,
      verticalId: db.storeProfile.verticalId || "computer-hardware",
      orderNumberPrefix: sanitizeOrderPrefix(db.storeProfile.orderNumberPrefix, "SB"),
      productCount: db.products.length,
      buildCount: db.builds.length,
      orderCount: ordersRes.total,
      stripeConfigured,
      stripeWebhookConfigured,
      emailProvider: emailAdapter.providerId,
      adminTotpEnabled: Boolean(db.adminTotp?.enabled),
      checklist
    };
    res.json(payload);
  });
  app.post("/api/admin/setup/apply-vertical", requireAdminWith2fa, async (req, res) => {
    const db = getDb();
    const rawId = String(req.body?.verticalId || "").trim();
    const preset = VERTICAL_PRESETS[rawId];
    if (!preset) {
      res.status(400).json({ error: `Unknown vertical preset "${rawId}".` });
      return;
    }
    const catalogMode = req.body?.catalogMode === "empty" ? "empty" : "preset";
    const overrideName = typeof req.body?.storeName === "string" && req.body.storeName.trim() ? req.body.storeName.trim() : preset.defaultStoreName;
    const overrideEmail = typeof req.body?.supportEmail === "string" && req.body.supportEmail.trim() ? req.body.supportEmail.trim() : preset.defaultSupportEmail;
    const prefix = sanitizeOrderPrefix(req.body?.orderNumberPrefix, preset.orderNumberPrefix);
    const beforeVertical = db.storeProfile.verticalId || "computer-hardware";
    db.storeProfile = {
      ...db.storeProfile,
      storeName: overrideName,
      tagline: preset.defaultTagline,
      aboutText: preset.defaultAboutText,
      supportEmail: overrideEmail,
      verticalId: preset.id,
      orderNumberPrefix: prefix,
      sampleOrderNumber: `${prefix}-${(/* @__PURE__ */ new Date()).getFullYear()}-1001`,
      seoDefaultDescription: preset.defaultAboutText,
      terminology: { ...preset.terminology },
      categories: preset.categories.map((c) => ({ ...c })),
      compatibilityGroups: preset.compatibilityGroups.map((g) => ({ ...g })),
      demoDataActive: catalogMode === "preset" && (preset.id === "computer-hardware" || preset.sampleProducts.length > 0)
    };
    activateTheme(db, preset.defaultThemeKey);
    db.brandColors = buildValidatedColorScheme({
      primaryHex: preset.primaryHex,
      accentHex: preset.accentHex,
      surfaceTintHex: preset.surfaceTintHex
    });
    if (catalogMode === "empty") {
      db.products = [];
      db.builds = [];
      db.storefrontFaqs = [];
    } else if (preset.id === "computer-hardware") {
      const seed = createInitialSeedDatabase();
      db.products = seed.products;
      db.builds = seed.builds;
      db.storefrontFaqs = seed.storefrontFaqs;
    } else {
      db.products = preset.sampleProducts.map((p) => ({
        ...p,
        seo: { ...p.seo, title: `${p.name} | ${overrideName}` }
      }));
      db.builds = preset.sampleBuilds.map((b) => ({
        ...b,
        seo: { ...b.seo, title: `${b.name} | ${overrideName}` }
      }));
      db.storefrontFaqs = preset.faqs.map((f) => ({ ...f }));
    }
    db.legalDocuments = buildNeutralLegalDocuments(overrideName, db.storeProfile.returnsWindowDays || 30);
    if (beforeVertical !== preset.id) {
      db.savedBuilds = [];
    }
    saveDb(db);
    if (db.products.length > 0) {
      await ensureInventoryItems(
        db.products.map((p) => ({ sku: p.sku, onHandQty: p.stockQty, lowStockThreshold: p.lowStockThreshold ?? 5 }))
      );
    }
    await logAdminAudit(req, "setup.vertical_applied", "store_profile", preset.id, {
      before: { verticalId: beforeVertical },
      after: { verticalId: preset.id, storeName: overrideName, orderNumberPrefix: prefix, catalogMode, products: db.products.length }
    });
    res.json({
      applied: true,
      verticalId: preset.id,
      storeProfile: db.storeProfile,
      brandColors: db.brandColors,
      activeTheme: getActiveTheme(db),
      productCount: db.products.length,
      buildCount: db.builds.length
    });
  });
  app.post("/api/admin/setup/purge-demo", requireAdminWith2fa, async (req, res) => {
    const db = getDb();
    const removedProducts = db.products.length;
    const removedBuilds = db.builds.length;
    db.products = [];
    db.builds = [];
    db.promotions = [];
    db.savedBuilds = [];
    db.storeProfile.demoDataActive = false;
    saveDb(db);
    await logAdminAudit(req, "setup.demo_purged", "store_profile", "demo", {
      after: { removedProducts, removedBuilds }
    });
    res.json({ purged: true, removedProducts, removedBuilds, demoDataActive: false });
  });
  app.post("/api/admin/setup/complete", requireAdminWith2fa, async (req, res) => {
    const db = getDb();
    db.storeProfile.setupWizardCompleted = true;
    saveDb(db);
    await logAdminAudit(req, "setup.completed", "store_profile", "wizard", {
      after: { setupWizardCompleted: true, verticalId: db.storeProfile.verticalId }
    });
    res.json({ setupWizardCompleted: true, storeProfile: db.storeProfile });
  });
}

// server/diagnostics.ts
var WEBHOOK_SIMULATION_SCENARIOS = [
  {
    id: "payment_succeeded",
    label: "Payment Succeeded",
    eventType: "checkout.session.completed",
    description: "Verifies amount/currency match, confirms payment, commits reserved stock, and sends receipt."
  },
  {
    id: "payment_failed",
    label: "Payment Failed",
    eventType: "payment_intent.payment_failed",
    description: "Marks payment failed, keeps order recoverable for retry, and sends failure notice."
  },
  {
    id: "charge_refunded",
    label: "Full Refund Issued",
    eventType: "charge.refunded",
    description: "Records refund settlement, restores eligible stock, reverses pending referrals, and notifies buyer."
  },
  {
    id: "amount_mismatch",
    label: "Amount Mismatch Guard",
    eventType: "checkout.session.completed",
    description: "Tests fraud protection when provider amount differs from order total \u2014 holds order for review."
  },
  {
    id: "duplicate_replay",
    label: "Duplicate Replay (Idempotency)",
    eventType: "checkout.session.completed",
    description: "Simulates Stripe retrying an already-processed event ID to verify zero double-deductions."
  }
];
function sanitizeCancellationReason(raw) {
  if (typeof raw !== "string") return "";
  return raw.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, 240);
}
function buildSampleEmailPreviews(storeProfile, primaryHex, products) {
  const prefix = sanitizeOrderPrefix(storeProfile.orderNumberPrefix, "SB");
  const year = (/* @__PURE__ */ new Date()).getFullYear();
  const sampleOrderNumber = storeProfile.sampleOrderNumber || `${prefix}-${year}-1001`;
  const sampleProduct = products.find((p) => p.isActive) || {
    sku: "ITEM-001",
    name: "Sample Catalog Item",
    priceUsd: 299
  };
  const emailDomain = (storeProfile.supportEmail || "support@store.example").split("@")[1] || "store.example";
  const sampleBaseUrl = `https://${emailDomain}`;
  const sampleOrder = {
    orderNumber: sampleOrderNumber,
    customerEmail: "customer@example.com",
    customerName: "Alex Buyer",
    shippingAddress: storeProfile.physicalAddress || storeProfile.city || "123 Main St",
    currencyCode: storeProfile.baseCurrency || "USD",
    subtotalDisplay: sampleProduct.priceUsd,
    storefrontSaleSavingsDisplay: 0,
    buildTierDiscountDisplay: 0,
    promoDiscountDisplay: 0,
    grandTotalDisplay: sampleProduct.priceUsd,
    status: "Confirmed",
    fulfillmentStatus: "Shipped",
    paymentStatus: "paid",
    carrierName: "Express Courier",
    trackingNumber: "TRK-1012345678",
    estimatedDeliveryWindow: "3\u20135 business days",
    itemsSummary: [
      { sku: sampleProduct.sku, name: sampleProduct.name, qty: 1, unitDisplay: sampleProduct.priceUsd }
    ],
    trackingEvents: [],
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  const branding = { storeProfile, primaryHex };
  return EMAIL_TEMPLATE_KEYS.map((key) => {
    switch (key) {
      case "welcome":
        return renderTransactionalEmail(key, branding, {
          fullName: "Alex Buyer",
          accountUrl: `${sampleBaseUrl}/account`
        });
      case "email_verification":
        return renderTransactionalEmail(key, branding, {
          fullName: "Alex Buyer",
          verificationCode: "VERIFY-84A2"
        });
      case "password_reset":
        return renderTransactionalEmail(key, branding, {
          resetCode: "RESET-91K4",
          expiresMinutes: 15
        });
      case "order_confirmation":
        return renderTransactionalEmail(key, branding, {
          order: sampleOrder,
          trackingUrl: `${sampleBaseUrl}/track?order=${encodeURIComponent(sampleOrderNumber)}`
        });
      case "payment_receipt":
        return renderTransactionalEmail(key, branding, {
          order: sampleOrder,
          paymentRef: "pi_sample_123"
        });
      case "payment_failure":
        return renderTransactionalEmail(key, branding, {
          order: sampleOrder,
          reason: "Card declined by issuer"
        });
      case "order_dispatched":
        return renderTransactionalEmail(key, branding, {
          order: sampleOrder,
          carrierName: "Express Courier",
          trackingNumber: "TRK-1012345678"
        });
      case "order_delivered":
        return renderTransactionalEmail(key, branding, { order: sampleOrder });
      case "order_cancelled":
        return renderTransactionalEmail(key, branding, {
          order: sampleOrder,
          reason: "Cancelled by request"
        });
      case "refund_confirmation":
        return renderTransactionalEmail(key, branding, {
          order: sampleOrder,
          refundAmountDisplay: sampleProduct.priceUsd,
          refundId: "re_sample_1",
          isFullRefund: true
        });
      case "low_stock_alert":
        return renderTransactionalEmail(key, branding, {
          items: [
            {
              sku: sampleProduct.sku,
              name: sampleProduct.name,
              onHandQty: 2,
              availableQty: 1,
              lowStockThreshold: 5
            }
          ]
        });
    }
  });
}
function simulateWebhookTransition(scenario, target, city) {
  const eventId = `evt_sim_${scenario}_${Date.now().toString(36)}`;
  const expectedAmountMinor = Math.max(0, Math.round(target.grandTotalDisplay * 100));
  const currentPaymentStatus = target.paymentStatus || "pending_payment";
  const currentFulfillmentStatus = target.fulfillmentStatus || target.status || "Pending Payment";
  const currency = (target.currencyCode || "USD").toLowerCase();
  if (scenario === "duplicate_replay") {
    return {
      dryRun: true,
      scenario,
      eventId,
      eventType: "checkout.session.completed",
      orderNumber: target.orderNumber,
      wouldMutate: false,
      idempotencyStatus: "duplicate_ignored",
      verification: {
        signatureCheck: "simulated_valid",
        amountMatch: true,
        currencyMatch: true
      },
      currentPaymentStatus,
      nextPaymentStatus: currentPaymentStatus,
      currentFulfillmentStatus,
      nextFulfillmentStatus: currentFulfillmentStatus,
      stockAction: "None \u2014 duplicate event skipped before transaction.",
      referralAction: "None \u2014 already processed.",
      emailsTriggered: [],
      steps: [
        { label: "HMAC Signature Check", status: "pass", detail: "Simulated Stripe-Signature header accepted." },
        { label: "Idempotency Claim", status: "skip", detail: "Event ID already marked processed in sb_webhook_events; returned HTTP 200 duplicate: true." },
        { label: "Order & Stock Mutation", status: "skip", detail: "Skipped cleanly to prevent double stock deduction or duplicate receipts." }
      ],
      samplePayload: {
        id: eventId,
        type: "checkout.session.completed",
        data: {
          object: {
            metadata: { orderNumber: target.orderNumber },
            currency,
            amount_total: expectedAmountMinor,
            payment_status: "paid"
          }
        }
      }
    };
  }
  if (scenario === "amount_mismatch") {
    const tamperedAmount = Math.max(100, expectedAmountMinor - 5e3);
    return {
      dryRun: true,
      scenario,
      eventId,
      eventType: "checkout.session.completed",
      orderNumber: target.orderNumber,
      wouldMutate: false,
      idempotencyStatus: "claimed_new",
      verification: {
        signatureCheck: "simulated_valid",
        amountMatch: false,
        currencyMatch: true,
        reason: `Expected ${expectedAmountMinor} minor units (${target.currencyCode}), received ${tamperedAmount}.`
      },
      currentPaymentStatus,
      nextPaymentStatus: currentPaymentStatus,
      currentFulfillmentStatus,
      nextFulfillmentStatus: currentFulfillmentStatus,
      stockAction: "None \u2014 stock remains held pending manual admin review.",
      referralAction: "Blocked \u2014 pending referral not approved.",
      emailsTriggered: [],
      steps: [
        { label: "HMAC Signature Check", status: "pass", detail: "Simulated Stripe-Signature header accepted." },
        { label: "Idempotency Claim", status: "pass", detail: "Claimed event as received in sb_webhook_events." },
        { label: "Amount & Currency Check", status: "warn", detail: `Mismatch detected (${tamperedAmount} != ${expectedAmountMinor}). Order flagged for manual review.` },
        { label: "Webhook Completion", status: "warn", detail: "Event marked failed with diagnostic reason; zero funds/stock finalized." }
      ],
      samplePayload: {
        id: eventId,
        type: "checkout.session.completed",
        data: {
          object: {
            metadata: { orderNumber: target.orderNumber },
            currency,
            amount_total: tamperedAmount,
            payment_status: "paid"
          }
        }
      }
    };
  }
  if (scenario === "payment_failed") {
    return {
      dryRun: true,
      scenario,
      eventId,
      eventType: "payment_intent.payment_failed",
      orderNumber: target.orderNumber,
      wouldMutate: false,
      idempotencyStatus: "claimed_new",
      verification: {
        signatureCheck: "simulated_valid",
        amountMatch: true,
        currencyMatch: true
      },
      currentPaymentStatus,
      nextPaymentStatus: "failed",
      currentFulfillmentStatus,
      nextFulfillmentStatus: "Payment Failed",
      stockAction: "Retains temporary reservation until expiry window, then releases automatically.",
      referralAction: "No referral reward settled.",
      emailsTriggered: ["payment_failure"],
      steps: [
        { label: "HMAC Signature Check", status: "pass", detail: "Simulated Stripe-Signature header accepted." },
        { label: "Idempotency Claim", status: "pass", detail: "Claimed event as received in sb_webhook_events." },
        { label: "Order State Transition", status: "warn", detail: `Payment status -> failed; fulfillment -> Payment Failed at ${city} Hub.` },
        { label: "Notification Dispatch", status: "pass", detail: "Queues branded payment_failure email with retry link." }
      ],
      samplePayload: {
        id: eventId,
        type: "payment_intent.payment_failed",
        data: {
          object: {
            metadata: { orderNumber: target.orderNumber },
            currency,
            amount: expectedAmountMinor,
            last_payment_error: { message: "Your card was declined." }
          }
        }
      }
    };
  }
  if (scenario === "charge_refunded") {
    return {
      dryRun: true,
      scenario,
      eventId,
      eventType: "charge.refunded",
      orderNumber: target.orderNumber,
      wouldMutate: false,
      idempotencyStatus: "claimed_new",
      verification: {
        signatureCheck: "simulated_valid",
        amountMatch: true,
        currencyMatch: true
      },
      currentPaymentStatus,
      nextPaymentStatus: "refunded",
      currentFulfillmentStatus,
      nextFulfillmentStatus: "Refunded",
      stockAction: "Restores deducted quantities to on-hand inventory inside DB transaction.",
      referralAction: "Voids or reverses associated referral ledger entry.",
      emailsTriggered: ["refund_confirmation"],
      steps: [
        { label: "HMAC Signature Check", status: "pass", detail: "Simulated Stripe-Signature header accepted." },
        { label: "Idempotency Claim", status: "pass", detail: "Claimed event as received in sb_webhook_events." },
        { label: "Refund Ledger Update", status: "pass", detail: `Sets refundedAmountMinor=${expectedAmountMinor} and paymentStatus=refunded.` },
        { label: "Inventory Restoration", status: "pass", detail: "Writes inventory adjustment record with reason refund_restored." },
        { label: "Notification Dispatch", status: "pass", detail: "Queues branded refund_confirmation email." }
      ],
      samplePayload: {
        id: eventId,
        type: "charge.refunded",
        data: {
          object: {
            metadata: { orderNumber: target.orderNumber },
            currency,
            amount: expectedAmountMinor,
            amount_refunded: expectedAmountMinor,
            refunded: true
          }
        }
      }
    };
  }
  return {
    dryRun: true,
    scenario: "payment_succeeded",
    eventId,
    eventType: "checkout.session.completed",
    orderNumber: target.orderNumber,
    wouldMutate: false,
    idempotencyStatus: "claimed_new",
    verification: {
      signatureCheck: "simulated_valid",
      amountMatch: true,
      currencyMatch: true
    },
    currentPaymentStatus,
    nextPaymentStatus: "paid",
    currentFulfillmentStatus,
    nextFulfillmentStatus: currentFulfillmentStatus === "Pending Payment" || currentFulfillmentStatus === "Payment Failed" ? "Payment Confirmed" : currentFulfillmentStatus,
    stockAction: target.stockState === "reserved" ? "Converts reserved stock hold to permanent on-hand deduction." : "Deducts sold SKUs and checks low-stock threshold alerts.",
    referralAction: "Approves any pending referral commission linked to this order.",
    emailsTriggered: ["payment_receipt", "low_stock_alert (if threshold crossed)"],
    steps: [
      { label: "HMAC Signature Check", status: "pass", detail: "Simulated Stripe-Signature header accepted." },
      { label: "Idempotency Claim", status: "pass", detail: "Claimed event as received in sb_webhook_events." },
      { label: "Amount & Currency Check", status: "pass", detail: `Verified exact match: ${expectedAmountMinor} minor units (${target.currencyCode}).` },
      { label: "Atomic DB Transaction", status: "pass", detail: "Marks paymentStatus=paid, commits stock deduction, and completes webhook event." },
      { label: "Notification Dispatch", status: "pass", detail: "Queues payment_receipt email (plus low_stock_alert if needed)." }
    ],
    samplePayload: {
      id: eventId,
      type: "checkout.session.completed",
      data: {
        object: {
          metadata: { orderNumber: target.orderNumber },
          currency,
          amount_total: expectedAmountMinor,
          payment_status: "paid"
        }
      }
    }
  };
}

// server/routes/diagnosticsRoutes.ts
function registerDiagnosticsRoutes(app, deps) {
  const { requireAdmin: requireAdmin2, requireAdminWith2fa, env, emailAdapter } = deps;
  const testEmailLimiter = createRateLimiter({
    windowMs: 60 * 1e3,
    maxRequests: 5,
    message: "Too many test emails sent. Wait a minute before retrying."
  });
  app.get("/api/storefront/vertical-previews", (_req, res) => {
    const db = getDb();
    res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    res.json({
      liveVerticalId: db.storeProfile.verticalId || "computer-hardware",
      previews: VERTICAL_PRESET_LIST.map((p) => ({
        id: p.id,
        label: p.label,
        description: p.description,
        defaultStoreName: p.defaultStoreName,
        defaultTagline: p.defaultTagline,
        defaultAboutText: p.defaultAboutText,
        defaultThemeKey: p.defaultThemeKey,
        primaryHex: p.primaryHex,
        accentHex: p.accentHex,
        surfaceTintHex: p.surfaceTintHex,
        orderNumberPrefix: p.orderNumberPrefix,
        terminology: p.terminology,
        categories: p.categories,
        sampleProducts: p.sampleProducts,
        sampleBuilds: p.sampleBuilds,
        faqs: p.faqs
      }))
    });
  });
  app.get("/api/admin/demo/diagnostics", (_req, res) => {
    if (!storeConfig.features.enableAdminDemo) {
      res.status(404).json({ error: "Admin demo mode is disabled." });
      return;
    }
    const db = getDb();
    const prefix = sanitizeOrderPrefix(db.storeProfile.orderNumberPrefix, "SB");
    const year = (/* @__PURE__ */ new Date()).getFullYear();
    const sampleOrderNumber = db.storeProfile.sampleOrderNumber || `${prefix}-${year}-1001`;
    const templates = buildSampleEmailPreviews(db.storeProfile, db.brandColors?.primaryHex, db.products);
    res.json({
      isDemo: true,
      provider: emailAdapter.providerId,
      mode: env.appMode,
      templates,
      scenarios: WEBHOOK_SIMULATION_SCENARIOS,
      sampleOrders: [
        {
          orderNumber: sampleOrderNumber,
          currencyCode: db.storeProfile.baseCurrency || "USD",
          grandTotalDisplay: 849,
          paymentStatus: "pending_payment",
          fulfillmentStatus: "Pending Payment",
          status: "Pending Payment",
          stockState: "reserved"
        },
        {
          orderNumber: `${prefix}-${year}-1002`,
          currencyCode: db.storeProfile.baseCurrency || "USD",
          grandTotalDisplay: 1299,
          paymentStatus: "paid",
          fulfillmentStatus: "Payment Confirmed",
          status: "Confirmed",
          stockState: "deducted"
        }
      ],
      webhookEvents: [
        {
          eventId: "evt_demo_checkout_001",
          provider: "stripe",
          eventType: "checkout.session.completed",
          orderNumber: `${prefix}-${year}-1002`,
          status: "processed",
          attempts: 1,
          processedAt: new Date(Date.now() - 18 * 6e4).toISOString()
        },
        {
          eventId: "evt_demo_failed_002",
          provider: "stripe",
          eventType: "payment_intent.payment_failed",
          orderNumber: sampleOrderNumber,
          status: "processed",
          attempts: 1,
          processedAt: new Date(Date.now() - 75 * 6e4).toISOString()
        }
      ]
    });
  });
  app.post("/api/admin/demo/webhooks/simulate", (req, res) => {
    if (!storeConfig.features.enableAdminDemo) {
      res.status(404).json({ error: "Admin demo mode is disabled." });
      return;
    }
    const scenario = String(req.body?.scenario || "payment_succeeded");
    if (!WEBHOOK_SIMULATION_SCENARIOS.some((s) => s.id === scenario)) {
      res.status(400).json({ error: `Unsupported simulation scenario "${scenario}".` });
      return;
    }
    const db = getDb();
    const prefix = sanitizeOrderPrefix(db.storeProfile.orderNumberPrefix, "SB");
    const year = (/* @__PURE__ */ new Date()).getFullYear();
    const orderNumber = typeof req.body?.orderNumber === "string" && req.body.orderNumber.trim() ? req.body.orderNumber.trim().slice(0, 48) : db.storeProfile.sampleOrderNumber || `${prefix}-${year}-1001`;
    const isPaidSample = orderNumber.endsWith("1002");
    const result = simulateWebhookTransition(
      scenario,
      {
        orderNumber,
        currencyCode: db.storeProfile.baseCurrency || "USD",
        grandTotalDisplay: isPaidSample ? 1299 : 849,
        paymentStatus: isPaidSample ? "paid" : "pending_payment",
        fulfillmentStatus: isPaidSample ? "Payment Confirmed" : "Pending Payment",
        status: isPaidSample ? "Confirmed" : "Pending Payment",
        stockState: isPaidSample ? "deducted" : "reserved"
      },
      db.storeProfile.city || "Primary"
    );
    res.json({ simulation: result });
  });
  app.get("/api/admin/email-templates", requireAdmin2, (_req, res) => {
    const db = getDb();
    const templates = buildSampleEmailPreviews(db.storeProfile, db.brandColors?.primaryHex, db.products);
    res.json({
      provider: emailAdapter.providerId,
      mode: env.appMode,
      templates,
      scenarios: WEBHOOK_SIMULATION_SCENARIOS
    });
  });
  app.post(
    "/api/admin/email-templates/send-test",
    requireAdminWith2fa,
    testEmailLimiter,
    async (req, res) => {
      const template = String(req.body?.template || "").trim();
      const to = String(req.body?.to || "").trim();
      if (!EMAIL_TEMPLATE_KEYS.includes(template)) {
        res.status(400).json({ error: `Unknown email template "${template}".` });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to) || to.length > 180) {
        res.status(400).json({ error: "Enter a valid recipient email address." });
        return;
      }
      const db = getDb();
      const previews = buildSampleEmailPreviews(db.storeProfile, db.brandColors?.primaryHex, db.products);
      const rendered = previews.find((p) => p.template === template);
      if (!rendered) {
        res.status(404).json({ error: "Email template not found." });
        return;
      }
      const dispatchResult = await emailAdapter.send({
        to,
        subject: `[TEST] ${rendered.subject}`,
        text: rendered.text,
        html: rendered.html
      });
      await logAdminAudit(req, "email.test_sent", "email_template", template, {
        after: { to, provider: emailAdapter.providerId, delivered: dispatchResult.delivered }
      });
      res.json({
        sent: dispatchResult.delivered,
        provider: emailAdapter.providerId,
        messageId: dispatchResult.messageId,
        to,
        template
      });
    }
  );
  app.post("/api/admin/webhooks/simulate", requireAdmin2, async (req, res) => {
    const scenario = String(req.body?.scenario || "payment_succeeded");
    if (!WEBHOOK_SIMULATION_SCENARIOS.some((s) => s.id === scenario)) {
      res.status(400).json({ error: `Unsupported simulation scenario "${scenario}".` });
      return;
    }
    const db = getDb();
    const rawOrderNum = typeof req.body?.orderNumber === "string" ? req.body.orderNumber.trim() : "";
    const existing = rawOrderNum ? await findOrderByNumber(rawOrderNum) : null;
    const prefix = sanitizeOrderPrefix(db.storeProfile.orderNumberPrefix, "SB");
    const year = (/* @__PURE__ */ new Date()).getFullYear();
    const target = existing || {
      orderNumber: rawOrderNum || db.storeProfile.sampleOrderNumber || `${prefix}-${year}-1001`,
      currencyCode: db.storeProfile.baseCurrency || "USD",
      grandTotalDisplay: 499,
      paymentStatus: "pending_payment",
      fulfillmentStatus: "Pending Payment",
      status: "Pending Payment",
      stockState: "reserved"
    };
    const simulation = simulateWebhookTransition(scenario, target, db.storeProfile.city || "Primary");
    res.json({
      usedExistingOrder: Boolean(existing),
      simulation
    });
  });
}

// server/app.ts
function createApiApp(options = {}) {
  const env = validateEnvConfig();
  const emailAdapter = options.emailAdapter || createEmailAdapter(env);
  const paymentAdapter = options.paymentAdapter || createPaymentAdapter(env);
  const app = express();
  const sendBrandedEmail = async (to, template, data) => {
    const db = getDb();
    const rendered = renderTransactionalEmail(
      template,
      { storeProfile: db.storeProfile, primaryHex: db.brandColors?.primaryHex },
      data
    );
    await emailAdapter.send({
      to,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html
    });
  };
  const getInventoryOverlay = async () => {
    const db = getDb();
    await ensureInventoryItems(
      db.products.map((p) => ({
        sku: p.sku,
        onHandQty: Math.max(0, Math.floor(p.stockQty ?? 0)),
        lowStockThreshold: p.lowStockThreshold ?? 5
      }))
    );
    const items = await listInventoryItems();
    return new Map(items.map((i) => [i.sku.toUpperCase(), i]));
  };
  const enrichProductsWithStock = async (products) => {
    const map = await getInventoryOverlay();
    return products.map((p) => {
      const inv = map.get(p.sku.toUpperCase());
      if (!inv) return p;
      const availableQty = Math.max(0, inv.onHandQty - inv.reservedQty);
      return {
        ...p,
        stockQty: inv.onHandQty,
        reservedQty: inv.reservedQty,
        availableQty,
        lowStockThreshold: inv.lowStockThreshold
      };
    });
  };
  const csvCell = (raw) => {
    let str = String(raw ?? "");
    if (/^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    return `"${str.replace(/"/g, '""')}"`;
  };
  app.set("trust proxy", 1);
  app.use(applySecurityAndCorsMiddleware(env));
  app.use((req, _res, next) => {
    if (req.body !== void 0 && typeof req.body === "object" && !("_body" in req)) {
      req._body = true;
    }
    next();
  });
  app.use("/api/admin/media/upload", express.json({ limit: "8mb" }));
  app.use("/api/admin/catalog/csv", express.json({ limit: "4mb" }));
  app.use(
    express.json({
      limit: "1mb",
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      }
    })
  );
  app.use((req, res, next) => {
    const method = req.method.toUpperCase();
    if (!req.path.startsWith("/api/") || req.path.startsWith("/api/payments/webhook/") || method === "GET" || method === "HEAD" || method === "OPTIONS") {
      next();
      return;
    }
    const cookies = parseCookies(req);
    const hasSessionCookie = Boolean(
      cookies[CUSTOMER_SESSION_COOKIE] || cookies[ADMIN_SESSION_COOKIE]
    );
    if (!hasSessionCookie) {
      next();
      return;
    }
    const origin = typeof req.headers.origin === "string" ? req.headers.origin : void 0;
    if (origin && !isOriginAllowed(origin, req, env)) {
      res.status(403).json({ error: "Cross-site request blocked by CSRF policy." });
      return;
    }
    const csrfCookie = cookies[CSRF_COOKIE_NAME];
    const csrfHeader = typeof req.headers["x-csrf-token"] === "string" ? req.headers["x-csrf-token"].trim() : "";
    const hasValidDoubleSubmit = Boolean(
      csrfCookie && csrfHeader && timingSafeStringMatch(csrfHeader, csrfCookie)
    );
    const requestedWith = typeof req.headers["x-requested-with"] === "string" ? req.headers["x-requested-with"].trim() : "";
    const hasCustomHeader = requestedWith === "SpaceBuilds" || requestedWith === "XMLHttpRequest";
    const hasAllowedOrigin = Boolean(origin && isOriginAllowed(origin, req, env));
    const secFetchSite = typeof req.headers["sec-fetch-site"] === "string" ? req.headers["sec-fetch-site"].toLowerCase() : "";
    if (secFetchSite === "cross-site" && !hasValidDoubleSubmit && !hasAllowedOrigin) {
      res.status(403).json({ error: "Cross-site request blocked by CSRF policy." });
      return;
    }
    if (!hasValidDoubleSubmit && !hasCustomHeader && !hasAllowedOrigin) {
      res.status(403).json({ error: "CSRF verification failed. Refresh and try again." });
      return;
    }
    next();
  });
  const requireAdminWith2fa = async (req, res, next) => {
    await requireAdmin(req, res, () => {
      if (env.adminRequire2fa && !getDb().adminTotp?.enabled) {
        res.status(403).json({
          error: "Two-factor authentication enrollment is required before performing admin actions.",
          requiresTotpEnrollment: true
        });
        return;
      }
      next();
    });
  };
  if (env.storageAdapter !== "postgres") {
    getDb();
  }
  const authLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1e3,
    maxRequests: 25,
    message: "Too many authentication attempts. Please wait 15 minutes and try again."
  });
  const resetLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1e3,
    maxRequests: 6,
    keyGenerator: (req) => {
      const email = String(req.body?.email || "").trim().toLowerCase();
      return `${getClientIp(req)}:${email}`;
    },
    message: "Too many password recovery requests. Please wait before trying again."
  });
  const adminAuthLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1e3,
    maxRequests: 12,
    message: "Too many admin sign-in attempts. Please wait 15 minutes and try again."
  });
  const checkoutLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1e3,
    maxRequests: 25,
    message: "Too many checkout requests. Please try again shortly."
  });
  registerSeoRoutes(app);
  app.get("/api/health", async (_req, res) => {
    let database;
    try {
      const repo = getRepository();
      if (repo.adapterName === "postgres") {
        const healthy = repo.checkHealth ? await repo.checkHealth() : Boolean(getDb());
        database = healthy ? "connected" : "error";
      } else {
        database = env.isProduction ? "error" : "not_required";
      }
    } catch {
      database = "error";
    }
    const payments = paymentAdapter.providerId === "stripe" ? "configured" : env.isProduction ? "missing" : "simulated";
    const ready = env.isProduction ? database === "connected" && payments === "configured" : database !== "error" && payments !== "missing";
    const payload = buildHealthPayload({
      mode: env.appMode,
      database,
      payments,
      ready
    });
    res.status(ready ? 200 : 503).json(payload);
  });
  app.get("/api/storefront/bootstrap", (_req, res) => {
    const db = getDb();
    const activeTheme = getActiveTheme(db);
    const confirmedSocials = db.socialAccounts.filter((s) => s.isConfirmed && s.handleOrUrl.trim().length > 0).sort((a, b) => a.displayOrder - b.displayOrder).map((s) => ({
      ...s,
      handleOrUrl: sanitizeExternalUrl(s.handleOrUrl, s.platform)
    })).filter((s) => s.handleOrUrl.length > 0);
    res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=120");
    res.json({
      storeProfile: db.storeProfile,
      themes: db.themes,
      activeTheme,
      brandColors: db.brandColors,
      currencies: db.currencies.filter((c) => c.isActive),
      confirmedSocials,
      analytics: db.analytics,
      referralRules: db.referralRules,
      legalDocs: db.legalDocuments.map((l) => ({
        slug: l.slug,
        title: l.title,
        isFinalized: l.isFinalized
      })),
      storefrontFaqs: sortActiveStorefrontFaqs(db.storefrontFaqs || []),
      paymentCapabilities: {
        provider: paymentAdapter.providerId,
        mode: paymentAdapter.mode,
        displayName: paymentAdapter.displayName,
        supportsRetry: paymentAdapter.supportsRetry
      },
      verticalId: db.storeProfile.verticalId || "computer-hardware",
      terminology: db.storeProfile.terminology || storeConfig.terminology,
      compatibilityGroups: db.storeProfile.compatibilityGroups || storeConfig.compatibilityGroups,
      categories: db.storeProfile.categories || storeConfig.categories,
      orderNumberPrefix: sanitizeOrderPrefix(db.storeProfile.orderNumberPrefix, "SB")
    });
  });
  app.get("/api/storefront/home", async (_req, res) => {
    const db = getDb();
    const activeBuilds = db.builds.filter((b) => b.isActive).sort((a, b) => a.displayOrder - b.displayOrder);
    const primaryHeroBuilds = activeBuilds.filter((b) => b.placementTier === "primary_hero");
    const secondaryBuilds = activeBuilds.filter((b) => b.placementTier === "secondary");
    const categories = getCategorySummaries(db);
    const activeProducts = db.products.filter((p) => p.isActive);
    const featuredDeals = activeProducts.filter(
      (p) => typeof p.salePriceUsd === "number" && p.salePriceUsd < p.priceUsd
    );
    const defaultSkuSet = new Set(
      activeBuilds.flatMap((b) => b.slots.map((s) => s.defaultSku))
    );
    const heroProductsBySku = {};
    for (const prod of activeProducts) {
      if (defaultSkuSet.has(prod.sku)) {
        heroProductsBySku[prod.sku] = prod;
      }
    }
    const sinceIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1e3).toISOString();
    const recentOrders = await listOrdersSince(sinceIso);
    const monthlyOrdersByBuild = computeMonthlyBuildCounts(db.builds, recentOrders);
    res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=120");
    res.json({
      primaryHeroBuilds,
      secondaryBuilds,
      categories,
      featuredDeals,
      featuredProducts: activeProducts.slice(0, 8),
      heroProductsBySku,
      monthlyOrdersByBuild
    });
  });
  app.get("/api/catalog/products", async (req, res) => {
    const db = getDb();
    const category = String(req.query.category || "").trim().toLowerCase();
    const subcategory = String(req.query.subcategory || "").trim().toLowerCase();
    const search = String(req.query.search || "").trim().toLowerCase();
    const swapGroup = String(req.query.swapGroup || "").trim().toLowerCase();
    const buildName = String(req.query.build || "").trim().toLowerCase();
    const rawBrandParams = Array.isArray(req.query.brand) ? req.query.brand.map((v) => String(v)) : [String(req.query.brand || "")];
    const selectedBrandsLower = new Set(
      rawBrandParams.flatMap((entry) => entry.split(",")).map((b) => b.trim().toLowerCase()).filter(Boolean)
    );
    const spec = String(req.query.spec || "").trim().toLowerCase();
    const dealsOnly = req.query.deals === "true";
    const inStockOnly = req.query.inStock === "true";
    const minPriceUsd = req.query.minPriceUsd ? Number(req.query.minPriceUsd) : void 0;
    const maxPriceUsd = req.query.maxPriceUsd ? Number(req.query.maxPriceUsd) : void 0;
    const activeProducts = db.products.filter((p) => p.isActive);
    const brandCountsMap = {};
    for (const p of activeProducts) {
      if (p.brand) {
        brandCountsMap[p.brand] = (brandCountsMap[p.brand] || 0) + 1;
      }
    }
    const brands = Object.keys(brandCountsMap).sort();
    const specKeywords = ["24GB", "64GB", "32GB", "16GB", "4K", "240Hz", "OLED", "Thunderbolt 4", "NVMe"];
    const specFacets = specKeywords.filter(
      (kw) => activeProducts.some(
        (p) => p.keySpecs.some((s) => s.toLowerCase().includes(kw.toLowerCase())) || p.name.toLowerCase().includes(kw.toLowerCase())
      )
    );
    let items = activeProducts;
    if (category) {
      items = items.filter((p) => p.categorySlug === category || p.category.toLowerCase() === category);
    }
    if (subcategory) {
      items = items.filter((p) => p.subcategory.toLowerCase() === subcategory);
    }
    if (swapGroup) {
      items = items.filter((p) => p.swapGroup.toLowerCase() === swapGroup);
    }
    if (buildName) {
      items = items.filter((p) => p.builds.some((b) => b.toLowerCase() === buildName));
    }
    if (selectedBrandsLower.size > 0) {
      items = items.filter((p) => selectedBrandsLower.has(p.brand.toLowerCase()));
    }
    if (spec) {
      items = items.filter(
        (p) => p.keySpecs.some((s) => s.toLowerCase().includes(spec)) || p.name.toLowerCase().includes(spec)
      );
    }
    if (dealsOnly) {
      items = items.filter((p) => typeof p.salePriceUsd === "number" && p.salePriceUsd < p.priceUsd);
    }
    if (inStockOnly) {
      items = items.filter((p) => p.stockQty > 0);
    }
    if (typeof minPriceUsd === "number" && !Number.isNaN(minPriceUsd) && minPriceUsd > 0) {
      items = items.filter((p) => (p.salePriceUsd ?? p.priceUsd) >= minPriceUsd);
    }
    if (typeof maxPriceUsd === "number" && !Number.isNaN(maxPriceUsd) && maxPriceUsd > 0) {
      items = items.filter((p) => (p.salePriceUsd ?? p.priceUsd) <= maxPriceUsd);
    }
    const sortMode = String(req.query.sort || "featured").trim().toLowerCase();
    const rawLimit = Number(req.query.limit);
    const rawPage = Number(req.query.page);
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(100, Math.floor(rawLimit)) : 0;
    if (search) {
      items = items.filter(
        (p) => p.name.toLowerCase().includes(search) || p.brand.toLowerCase().includes(search) || p.sku.toLowerCase().includes(search) || p.category.toLowerCase().includes(search) || p.subcategory.toLowerCase().includes(search) || p.keySpecs.some((s) => s.toLowerCase().includes(search))
      );
    }
    if (sortMode === "price-asc") {
      items = items.slice().sort((a, b) => (a.salePriceUsd ?? a.priceUsd) - (b.salePriceUsd ?? b.priceUsd));
    } else if (sortMode === "price-desc") {
      items = items.slice().sort((a, b) => (b.salePriceUsd ?? b.priceUsd) - (a.salePriceUsd ?? a.priceUsd));
    } else if (sortMode === "stock-desc") {
      items = items.slice().sort((a, b) => b.stockQty - a.stockQty);
    }
    const totalCount = items.length;
    const effectiveLimit = limit > 0 ? limit : Math.max(1, totalCount);
    const totalPages = Math.max(1, Math.ceil(totalCount / effectiveLimit));
    const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.min(totalPages, Math.floor(rawPage)) : 1;
    const pagedItems = limit > 0 ? items.slice((page - 1) * limit, page * limit) : items;
    const enrichedItems = await enrichProductsWithStock(pagedItems);
    res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=60");
    res.json({
      products: enrichedItems,
      totalCount,
      page,
      totalPages,
      limit: limit > 0 ? limit : totalCount,
      categories: getCategorySummaries(db),
      brands,
      brandCounts: brandCountsMap,
      specFacets
    });
  });
  app.get("/api/catalog/products/:slugOrSku", async (req, res) => {
    const db = getDb();
    const key = req.params.slugOrSku;
    const rawProduct = db.products.find(
      (p) => p.isActive && (p.slug === key || p.sku.toLowerCase() === key.toLowerCase())
    );
    if (!rawProduct) {
      res.status(404).json({ error: "Product not found." });
      return;
    }
    const bySku = new Map(db.products.filter((p) => p.isActive).map((p) => [p.sku, p]));
    let rawRelatedProducts = rawProduct.relatedAddOnSkus.map((sku) => bySku.get(sku)).filter((p) => Boolean(p && p.sku !== rawProduct.sku));
    if (rawRelatedProducts.length === 0) {
      rawRelatedProducts = db.products.filter((p) => p.isActive && p.sku !== rawProduct.sku && p.categorySlug !== rawProduct.categorySlug).slice(0, 4);
    }
    const [product, ...relatedProducts] = await enrichProductsWithStock([rawProduct, ...rawRelatedProducts]);
    res.json({ product, relatedProducts });
  });
  app.get("/api/builds/:slug", async (req, res) => {
    const db = getDb();
    const build = db.builds.find((b) => b.slug === req.params.slug && b.isActive);
    if (!build) {
      res.status(404).json({ error: "Custom build not found." });
      return;
    }
    const enrichedActive = await enrichProductsWithStock(db.products.filter((p) => p.isActive));
    const bySku = new Map(enrichedActive.map((p) => [p.sku, p]));
    const swapPools = {};
    const slotDefaults = {};
    for (const slot of build.slots) {
      swapPools[slot.id] = getAllowedSwapProductsForSlot(db, build, slot.id).map(
        (p) => bySku.get(p.sku) || p
      );
      slotDefaults[slot.id] = bySku.get(slot.defaultSku) || swapPools[slot.id][0];
    }
    const allowedGroupSet = new Set(build.slots.flatMap((s) => s.allowedSwapGroups));
    const extraCandidates = enrichedActive.filter(
      (p) => allowedGroupSet.has(p.swapGroup) || p.builds.includes(build.name)
    );
    const sinceIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1e3).toISOString();
    const recentOrders = await listOrdersSince(sinceIso);
    const monthlyOrdersByBuild = computeMonthlyBuildCounts(db.builds, recentOrders);
    res.json({
      build,
      slotDefaults,
      swapPools,
      extraCandidates,
      monthlyOrderCount: monthlyOrdersByBuild[build.slug] ?? 0
    });
  });
  app.post("/api/builds/:slug/validate-swap", (req, res) => {
    const db = getDb();
    const { slotId, targetSku } = req.body;
    if (!slotId || !targetSku) {
      res.status(400).json({ error: "slotId and targetSku are required." });
      return;
    }
    const result = validateStrictCategorySwap(db, req.params.slug, slotId, targetSku);
    if (!result.valid) {
      res.status(422).json({ error: result.reason });
      return;
    }
    res.json({ valid: true, product: result.product });
  });
  app.post("/api/builds/:slug/validate-config", (req, res) => {
    const db = getDb();
    const { items } = req.body || {};
    if (!Array.isArray(items)) {
      res.status(400).json({ error: "items array is required." });
      return;
    }
    const evaluation = validateBuildConfiguration(db, req.params.slug, items);
    res.status(evaluation.valid ? 200 : 422).json({
      valid: evaluation.valid,
      violations: evaluation.violations
    });
  });
  app.get("/api/shipping/methods", (_req, res) => {
    const db = getDb();
    const rules = db.shippingRules || createDefaultShippingRules(db.storeProfile.city);
    res.json({
      enabled: rules.enabled,
      restrictedCountries: rules.restrictedCountries,
      defaultZoneId: rules.defaultZoneId,
      reservationTtlMinutes: rules.reservationTtlMinutes,
      zones: rules.zones.filter((z) => z.isActive),
      productRules: rules.productRules
    });
  });
  app.post("/api/shipping/quote", (req, res) => {
    const db = getDb();
    const body = req.body || {};
    const currency = db.currencies.find((c) => c.code === (body.currency || db.storeProfile.baseCurrency)) || db.currencies[0];
    const quote = quoteShippingForCart(
      db.shippingRules,
      currency,
      {
        countryCode: body.countryCode || "US",
        region: body.region,
        shippingMethodId: body.shippingMethodId,
        subtotalAfterDiscountsDisplay: Math.max(0, Number(body.subtotalDisplay) || 0),
        items: Array.isArray(body.items) ? body.items : []
      },
      db.storeProfile.city
    );
    res.json(quote);
  });
  app.post("/api/cart/quote", (req, res) => {
    const db = getDb();
    const body = req.body;
    const quote = calculateCartQuote(db, body);
    res.json(quote);
  });
  app.post("/api/builds/save", async (req, res) => {
    const payload = await resolveCustomerSession(req);
    const customer = payload ? await findCustomerById(payload.sub) : null;
    const body = req.body;
    if (!body.buildSlug || !body.customName?.trim()) {
      res.status(400).json({ error: "buildSlug and customName are required." });
      return;
    }
    const shareToken = crypto9.randomBytes(16).toString("hex");
    const isPublic = Boolean(body.isPublic);
    const saved = {
      id: `saved-${crypto9.randomBytes(4).toString("hex")}`,
      customerId: payload ? payload.sub : void 0,
      buildSlug: body.buildSlug,
      customName: body.customName.trim().slice(0, 80),
      items: Array.isArray(body.items) ? body.items : [],
      extraSkus: Array.isArray(body.extraSkus) ? body.extraSkus : [],
      shareToken,
      isPublic,
      authorDisplayName: isPublic ? formatAuthorDisplayName(customer?.fullName) : void 0,
      notes: body.notes?.trim() ? body.notes.trim().slice(0, 220) : void 0,
      cloneCount: 0,
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    await insertSavedBuild(saved);
    res.status(201).json({ savedBuild: saved });
  });
  app.get("/api/builds/shared/:token", async (req, res) => {
    const found = await findSavedBuildByShareToken(String(req.params.token || ""));
    if (!found) {
      res.status(404).json({ error: "Saved build not found." });
      return;
    }
    const caller = await resolveCustomerSession(req);
    const isOwner = Boolean(caller && found.customerId && caller.sub === found.customerId);
    res.json({
      savedBuild: isOwner ? found : { ...found, customerId: void 0 }
    });
  });
  app.get("/api/community/builds", async (req, res) => {
    const db = getDb();
    const buildSlug = String(req.query.build || "").trim() || void 0;
    const currency = String(req.query.currency || "USD").trim().toUpperCase() || "USD";
    const sinceIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1e3).toISOString();
    const [publicPage, recentOrders] = await Promise.all([
      listSavedBuilds({ isPublic: true, buildSlug, page: 1, pageSize: 100 }),
      listOrdersSince(sinceIso)
    ]);
    const communityBuilds = buildCommunityBuildSummaries(db, {
      buildSlug,
      currency,
      savedBuilds: publicPage.items
    });
    const monthlyOrdersByBuild = computeMonthlyBuildCounts(db.builds, recentOrders);
    res.json({ communityBuilds, monthlyOrdersByBuild });
  });
  app.post("/api/community/builds/:id/clone", async (req, res) => {
    const found = await findPublicSavedBuildByIdOrToken(String(req.params.id || ""));
    if (!found) {
      res.status(404).json({ error: "Public community build not found." });
      return;
    }
    found.cloneCount = (found.cloneCount ?? 0) + 1;
    await updateSavedBuild(found);
    res.json({ savedBuild: found });
  });
  app.post("/api/orders/checkout", checkoutLimiter, async (req, res) => {
    const auth = await resolveCustomerSession(req);
    const body = req.body;
    if (!body.customerEmail?.trim() || !body.customerName?.trim() || !body.shippingAddress?.trim()) {
      res.status(400).json({ error: "Customer name, email, and shipping address are required." });
      return;
    }
    let createdOrder = null;
    let computedQuote = null;
    try {
      const db = getDb();
      const mergedQuoteInput = {
        ...body.quoteInput,
        shippingCountry: body.shippingCountry || body.quoteInput?.shippingCountry,
        shippingRegion: body.shippingRegion || body.quoteInput?.shippingRegion,
        shippingMethodId: body.shippingMethodId || body.quoteInput?.shippingMethodId
      };
      const quote2 = calculateCartQuote(db, mergedQuoteInput);
      const totalLinesCount = quote2.standaloneLines.length + quote2.buildResults.reduce((sum, b) => sum + b.lines.length, 0);
      if (totalLinesCount === 0) {
        throw new Error("EMPTY_CART");
      }
      if (quote2.shippingQuote && !quote2.shippingQuote.allowed) {
        res.status(400).json({
          error: quote2.shippingQuote.restrictionReason || "Shipping is unavailable for this destination."
        });
        return;
      }
      const expectedMinor = paymentAdapter.validateCheckoutAmount(
        quote2.grandTotalDisplay,
        quote2.currency.code
      );
      const itemsSummary = [
        ...quote2.standaloneLines.map((l) => ({
          sku: l.sku,
          name: l.name,
          qty: l.qty,
          unitDisplay: l.unitDisplay
        })),
        ...quote2.buildResults.flatMap(
          (b) => b.lines.map((l) => ({
            sku: l.sku,
            name: l.name,
            qty: l.qty,
            buildName: b.customName || b.buildName,
            unitDisplay: l.unitDisplay
          }))
        )
      ];
      await ensureInventoryItems(
        db.products.map((p) => ({
          sku: p.sku,
          onHandQty: Math.max(0, Math.floor(p.stockQty ?? 0)),
          lowStockThreshold: p.lowStockThreshold ?? 5
        }))
      );
      const cleanReferralCode = (body.referralCodeUsed || "").trim().toUpperCase();
      const isDemoMode = paymentAdapter.mode === "demo_manual";
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const reservationTtlMinutes = Math.max(
        5,
        Math.min(120, db.shippingRules?.reservationTtlMinutes ?? 15)
      );
      const reservationExpiresAt = new Date(
        Date.now() + reservationTtlMinutes * 60 * 1e3
      ).toISOString();
      const guestTrackingToken = generateOrderTrackingToken();
      const guestTrackingTokenHash = hashOrderTrackingToken(guestTrackingToken);
      const selectedShipping = quote2.shippingQuote?.selectedMethod;
      const order2 = await withTransaction(async (tx) => {
        const orderNumber = await tx.nextOrderNumber();
        const reservation = await tx.reserveStockForOrder({
          orderNumber,
          items: itemsSummary.map((i) => ({ sku: i.sku, qty: i.qty, name: i.name })),
          expiresAt: reservationExpiresAt,
          nowIso,
          actor: auth?.email || body.customerEmail.trim()
        });
        let attributedReferrerId;
        if (cleanReferralCode && db.referralRules.isEnabled) {
          const referrer = await tx.findCustomerByReferralCode(cleanReferralCode);
          if (referrer && referrer.email.toLowerCase() !== body.customerEmail.trim().toLowerCase() && referrer.id !== auth?.sub) {
            attributedReferrerId = referrer.id;
          }
        }
        const nextOrder = {
          orderNumber,
          customerId: auth ? auth.sub : void 0,
          customerEmail: body.customerEmail.trim(),
          customerName: body.customerName.trim(),
          shippingAddress: body.shippingAddress.trim(),
          shippingCountry: quote2.shippingQuote?.countryCode,
          shippingRegion: quote2.shippingQuote?.region,
          shippingZoneId: selectedShipping?.zoneId,
          shippingZoneName: selectedShipping?.zoneName,
          shippingMethodId: selectedShipping?.methodId,
          shippingMethodName: selectedShipping?.label,
          shippingCostDisplay: quote2.shippingCostDisplay ?? 0,
          estimatedDeliveryWindow: selectedShipping?.estimatedDeliveryWindow,
          isLocalPickup: selectedShipping?.isLocalPickup,
          currencyCode: quote2.currency.code,
          subtotalDisplay: quote2.subtotalDisplay,
          storefrontSaleSavingsDisplay: quote2.storefrontSaleSavingsDisplay,
          buildTierDiscountDisplay: quote2.buildTierDiscountDisplay,
          promoDiscountDisplay: quote2.promoDiscountDisplay,
          grandTotalDisplay: quote2.grandTotalDisplay,
          status: "Pending Payment",
          fulfillmentStatus: "Pending Payment",
          paymentStatus: isDemoMode ? "manual_demo" : "pending_payment",
          paymentProvider: paymentAdapter.providerId,
          amountMinorExpected: expectedMinor,
          stockState: reservation.reservationIds.length > 0 ? "reserved" : "none",
          stockReservationIds: reservation.reservationIds,
          stockReservationExpiresAt: reservation.expiresAt,
          internalNotes: [],
          referralCodeUsed: attributedReferrerId ? cleanReferralCode : void 0,
          buildSlugs: Array.from(new Set(quote2.buildResults.map((b) => b.buildSlug))),
          itemsSummary,
          trackingEvents: [
            {
              statusLabel: isDemoMode ? "Order Recorded (Manual / Demo)" : "Awaiting Payment",
              location: `${db.storeProfile.city} Hub`,
              note: isDemoMode ? `Order recorded in Manual / Demo mode (no online charge). Stock held for ${reservationTtlMinutes} minutes.` : `Checkout session initiated. Stock reserved for ${reservationTtlMinutes} minutes pending payment settlement.`,
              timestamp: nowIso
            }
          ],
          createdAt: nowIso
        };
        await tx.insertOrder(nextOrder);
        await tx.setOrderTrackingTokenHash(orderNumber, guestTrackingTokenHash);
        if (attributedReferrerId) {
          const rate = quote2.currency.exchangeRateFromUsd || 1;
          const orderUsd = Math.round(quote2.grandTotalDisplay / rate * 100) / 100;
          const eligible = db.referralRules.eligibleScope !== "custom_builds_only" || quote2.buildResults.length > 0;
          if (eligible) {
            let commissionUsd = 0;
            if (db.referralRules.commissionModel === "flat") {
              commissionUsd = db.referralRules.flatBonusUsd;
            } else if (db.referralRules.commissionModel === "tiered_order_value") {
              const multiplier = orderUsd >= 2e3 ? 1.5 : 1;
              commissionUsd = Math.round(
                orderUsd * (db.referralRules.baseRatePercent * multiplier / 100) * 100
              ) / 100;
            } else {
              commissionUsd = Math.round(orderUsd * (db.referralRules.baseRatePercent / 100) * 100) / 100;
            }
            await tx.insertReferralLedgerEntry({
              id: `ref-${crypto9.randomBytes(4).toString("hex")}`,
              referrerCustomerId: attributedReferrerId,
              orderNumber,
              orderTotalUsd: orderUsd,
              commissionUsd,
              status: "pending_hold",
              createdAt: nowIso
            });
          }
        }
        return nextOrder;
      });
      createdOrder = order2;
      computedQuote = quote2;
      req._trackingToken = guestTrackingToken;
    } catch (err) {
      if (err.message === "EMPTY_CART") {
        res.status(400).json({ error: "Your cart is empty." });
        return;
      }
      if (err instanceof InsufficientStockError) {
        res.status(409).json({
          error: err.message,
          code: "INSUFFICIENT_STOCK",
          items: err.items
        });
        return;
      }
      if (err instanceof StripeValidationError) {
        res.status(400).json({ error: err.message });
        return;
      }
      throw err;
    }
    const order = createdOrder;
    const quote = computedQuote;
    const baseUrl = resolveRequestBaseUrl(req, env.appUrl);
    const trackingToken = req._trackingToken;
    const trackingUrl = `${baseUrl}/track?order=${encodeURIComponent(order.orderNumber)}&token=${encodeURIComponent(trackingToken)}`;
    try {
      const payment = await paymentAdapter.createCheckout({
        order,
        currency: quote.currency.code,
        amountDisplay: quote.grandTotalDisplay,
        successUrl: `${trackingUrl}&payment=submitted`,
        cancelUrl: `${trackingUrl}&payment=cancelled`,
        idempotencyKey: `checkout-${order.orderNumber}-${order.amountMinorExpected ?? 0}-${quote.currency.code}`
      });
      const createdTarget = await findOrderByNumber(order.orderNumber);
      if (createdTarget) {
        createdTarget.paymentSessionId = payment.sessionId;
        createdTarget.paymentStatus = payment.paymentStatus;
        if (typeof payment.amountMinorExpected === "number") {
          createdTarget.amountMinorExpected = payment.amountMinorExpected;
        }
        createdOrder = createdTarget;
        await updateOrder(createdTarget);
      }
      sendBrandedEmail(order.customerEmail, "order_confirmation", {
        order: createdOrder || order,
        trackingUrl
      }).catch(() => {
      });
      res.status(201).json({ order: createdOrder, quote, payment, trackingToken, trackingUrl });
    } catch (err) {
      const failedTarget = await withTransaction(async (tx) => {
        const target = await tx.findOrderByNumber(order.orderNumber);
        if (target) {
          target.paymentStatus = "failed";
          target.fulfillmentStatus = "Payment Failed";
          target.stockState = "released";
          target.trackingEvents.push({
            statusLabel: "Payment Initialization Failed",
            location: `${getDb().storeProfile.city} Hub`,
            note: err.message,
            timestamp: (/* @__PURE__ */ new Date()).toISOString()
          });
          await tx.releaseStockReservationsForOrder({
            orderNumber: target.orderNumber,
            reason: "order_cancelled",
            nowIso: (/* @__PURE__ */ new Date()).toISOString(),
            actor: "system",
            note: "Payment session failed to initialize; stock reservation released."
          });
          await tx.updateOrder(target);
        }
        return target;
      });
      if (failedTarget) {
        sendBrandedEmail(failedTarget.customerEmail, "payment_failure", {
          order: failedTarget,
          reason: err.message,
          retryUrl: trackingUrl
        }).catch(() => {
        });
      }
      res.status(502).json({
        error: err.message || "Unable to initialize payment session.",
        orderNumber: order.orderNumber,
        trackingToken,
        trackingUrl
      });
    }
  });
  app.post("/api/orders/:orderNumber/retry-payment", checkoutLimiter, async (req, res) => {
    if (!paymentAdapter.supportsRetry || paymentAdapter.mode === "demo_manual") {
      res.status(400).json({ error: "Online payment retry is not active in Manual / Demo mode." });
      return;
    }
    const email = String(req.body?.email || "").trim().toLowerCase();
    const order = await findOrderByNumber(String(req.params.orderNumber || ""));
    if (!order) {
      res.status(404).json({ error: "Order not found." });
      return;
    }
    const ownsOrder = await verifyOrderAccess(req, order, { customerEmail: email });
    if (!ownsOrder) {
      res.status(403).json({
        error: "Order verification required. Sign in as the order owner or use your private tracking link."
      });
      return;
    }
    if (order.paymentStatus === "paid" || order.status === "Confirmed") {
      res.status(409).json({ error: "This order has already been paid." });
      return;
    }
    const baseUrl = resolveRequestBaseUrl(req, env.appUrl);
    const guestToken = extractGuestTrackingToken(req);
    const tokenQuery = guestToken ? `&token=${encodeURIComponent(guestToken)}` : "";
    const retryBucket = Math.floor(Date.now() / 6e4);
    let payment;
    try {
      payment = await paymentAdapter.createCheckout({
        order,
        currency: order.currencyCode,
        amountDisplay: order.grandTotalDisplay,
        successUrl: `${baseUrl}/track?order=${encodeURIComponent(order.orderNumber)}${tokenQuery}&payment=submitted`,
        cancelUrl: `${baseUrl}/track?order=${encodeURIComponent(order.orderNumber)}${tokenQuery}&payment=cancelled`,
        idempotencyKey: `checkout-retry-${order.orderNumber}-${retryBucket}`
      });
    } catch (err) {
      if (err instanceof StripeValidationError) {
        res.status(400).json({ error: err.message });
        return;
      }
      res.status(502).json({ error: err.message || "Unable to retry payment session." });
      return;
    }
    const retryTarget = await findOrderByNumber(order.orderNumber);
    if (retryTarget) {
      retryTarget.status = "Pending Payment";
      retryTarget.paymentStatus = "pending_payment";
      retryTarget.paymentSessionId = payment.sessionId;
      if (typeof payment.amountMinorExpected === "number") {
        retryTarget.amountMinorExpected = payment.amountMinorExpected;
      }
      retryTarget.trackingEvents.push({
        statusLabel: "Payment Retry Initiated",
        location: `${getDb().storeProfile.city} Hub`,
        note: "A new payment checkout session was generated.",
        timestamp: (/* @__PURE__ */ new Date()).toISOString()
      });
      await updateOrder(retryTarget);
    }
    res.json({ payment });
  });
  app.post("/api/orders/:orderNumber/cancel", async (req, res) => {
    const body = req.body || {};
    const email = String(body.email || "").trim().toLowerCase();
    const cancelReason = sanitizeCancellationReason(body.reason);
    try {
      const db = getDb();
      const targetOrderNumber = String(req.params.orderNumber || "").trim();
      const existingOrder = await findOrderByNumber(targetOrderNumber);
      if (!existingOrder) {
        res.status(404).json({ error: "Order not found." });
        return;
      }
      const ownsOrder = await verifyOrderAccess(req, existingOrder, { customerEmail: email });
      if (!ownsOrder) {
        res.status(403).json({
          error: "Order verification required. Sign in as the order owner or use your private tracking link."
        });
        return;
      }
      const updatedOrder = await withTransaction(async (tx) => {
        const order = await tx.findOrderByNumber(targetOrderNumber);
        if (!order) throw new Error("NOT_FOUND");
        if (order.paymentStatus === "paid" || order.status === "Shipped" || order.status === "Delivered") {
          throw new Error("CANNOT_CANCEL");
        }
        order.status = "Cancelled";
        order.fulfillmentStatus = "Cancelled";
        order.paymentStatus = "cancelled";
        const nowCancel = (/* @__PURE__ */ new Date()).toISOString();
        if (order.stockState === "reserved") {
          await tx.releaseStockReservationsForOrder({
            orderNumber: order.orderNumber,
            reason: "order_cancelled",
            nowIso: nowCancel,
            actor: req.auth?.email || existingOrder.customerEmail,
            note: cancelReason ? `Customer cancelled order before payment settlement (${cancelReason}).` : "Customer cancelled order before payment settlement."
          });
          order.stockState = "released";
        }
        order.trackingEvents.push({
          statusLabel: "Order Cancelled",
          location: `${db.storeProfile.city} Hub`,
          note: cancelReason ? `Order cancelled prior to payment settlement. Reason: ${cancelReason}. Stock reservation released.` : "Order cancelled prior to payment settlement. Stock reservation released.",
          timestamp: nowCancel
        });
        await tx.updateOrder(order);
        await tx.voidPendingReferralsForOrder(order.orderNumber);
        return order;
      });
      sendBrandedEmail(updatedOrder.customerEmail, "order_cancelled", {
        order: updatedOrder,
        reason: cancelReason ? `Your order was cancelled prior to payment settlement (Reason: ${cancelReason}) and any stock hold has been released.` : "Your order was cancelled prior to payment settlement and any stock hold has been released."
      }).catch(() => {
      });
      res.json({ order: updatedOrder });
    } catch (err) {
      const code = err.message;
      if (code === "NOT_FOUND") {
        res.status(404).json({ error: "Order not found." });
        return;
      }
      if (code === "FORBIDDEN") {
        res.status(403).json({ error: "Order verification required to cancel." });
        return;
      }
      if (code === "CANNOT_CANCEL") {
        res.status(409).json({ error: "Paid or fulfilled orders cannot be cancelled online." });
        return;
      }
      throw err;
    }
  });
  app.post("/api/payments/webhook/:provider", async (req, res) => {
    const providerParam = String(req.params.provider || "").trim().toLowerCase();
    if (providerParam !== paymentAdapter.providerId) {
      res.status(400).json({ error: `Unsupported or inactive payment provider "${providerParam}".` });
      return;
    }
    const rawBody = req.rawBody || Buffer.from(typeof req.body === "string" ? req.body : JSON.stringify(req.body || {}), "utf8");
    let event;
    try {
      event = await paymentAdapter.verifyWebhook(
        rawBody,
        req.headers
      );
    } catch (err) {
      res.status(400).json({ error: err.message || "Invalid webhook signature." });
      return;
    }
    const db = getDb();
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const claim = await claimWebhookEvent({
      eventId: event.eventId,
      provider: event.provider,
      eventType: event.rawEventType || event.type,
      orderNumber: event.orderNumber,
      processedAt: nowIso
    });
    if (!claim.claimed) {
      if (claim.status === "received") {
        res.status(409).json({
          received: false,
          inProgress: true,
          error: "Webhook event is currently being processed by another worker."
        });
        return;
      }
      res.json({
        received: true,
        duplicate: true,
        status: claim.status,
        orderNumber: event.orderNumber
      });
      return;
    }
    try {
      const outcome = await withTransaction(async (tx) => {
        const order = (event.orderNumber ? await tx.findOrderByNumber(event.orderNumber) : null) || (event.sessionId ? await tx.findOrderByPaymentSession(event.sessionId) : null);
        if (event.type === "ignored") {
          await tx.completeWebhookEvent(event.eventId, "ignored", { orderNumber: order?.orderNumber });
          return { status: "ignored", mismatch: false, orderNumber: order?.orderNumber };
        }
        if (!order) {
          await tx.completeWebhookEvent(event.eventId, "processed", { orderNumber: event.orderNumber });
          return { status: "processed", mismatch: false, orderNumber: event.orderNumber };
        }
        const eventTs = (/* @__PURE__ */ new Date()).toISOString();
        const pushUniqueEvent = (label, note) => {
          const exists = order.trackingEvents.some(
            (ev) => ev.statusLabel === label && ev.note === note
          );
          if (!exists) {
            order.trackingEvents.push({
              statusLabel: label,
              location: `${db.storeProfile.city} Hub`,
              note,
              timestamp: eventTs
            });
          }
        };
        if (event.type === "payment_succeeded") {
          const verification = verifyPaymentMatchesOrder(event, order);
          if (!verification.ok) {
            order.paymentMismatchNote = verification.reason;
            pushUniqueEvent(
              "Payment Verification Mismatch",
              `${verification.reason} Order held pending manual review.`
            );
            await tx.updateOrder(order);
            await tx.completeWebhookEvent(event.eventId, "failed", {
              orderNumber: order.orderNumber,
              errorMessage: verification.reason
            });
            return {
              status: "failed",
              mismatch: true,
              reason: verification.reason,
              orderNumber: order.orderNumber
            };
          }
          const alreadyPaid = order.paymentStatus === "paid" || order.paymentStatus === "partially_refunded" || order.paymentStatus === "refunded";
          if (!alreadyPaid) {
            order.paymentStatus = "paid";
            order.status = order.status === "Pending Payment" ? "Confirmed" : order.status;
            order.fulfillmentStatus = !order.fulfillmentStatus || order.fulfillmentStatus === "Pending Payment" || order.fulfillmentStatus === "Payment Failed" ? "Payment Confirmed" : order.fulfillmentStatus;
            order.paymentSettledAt = eventTs;
            order.paymentMismatchNote = void 0;
            if (typeof event.amountTotalMinor === "number") {
              order.paidAmountMinor = event.amountTotalMinor;
            }
            if (event.currencyCode) {
              order.paidCurrencyCode = event.currencyCode;
            }
            if (event.paymentIntentId) order.paymentIntentId = event.paymentIntentId;
            if (event.paymentReference) order.paymentReference = event.paymentReference;
            let lowStockAlerts = [];
            if (order.stockState !== "deducted") {
              const consumed = await tx.consumeStockForOrder({
                orderNumber: order.orderNumber,
                items: order.itemsSummary.map((i) => ({ sku: i.sku, qty: i.qty, name: i.name })),
                nowIso: eventTs,
                actor: "stripe_webhook"
              });
              if (consumed.deducted) {
                order.stockState = "deducted";
                lowStockAlerts = consumed.lowStockSkus;
                if (consumed.oversellSkus.length > 0) {
                  pushUniqueEvent(
                    "Inventory Review Required",
                    `Payment settled after hold expiry for SKU(s): ${consumed.oversellSkus.join(", ")}.`
                  );
                }
              }
            }
            pushUniqueEvent(
              "Payment Confirmed",
              "Payment settled and verified (amount, currency, and order ID matched) via Stripe webhook."
            );
            await tx.updateOrder(order);
            await tx.completeWebhookEvent(event.eventId, "processed", { orderNumber: order.orderNumber });
            return {
              status: "processed",
              mismatch: false,
              orderNumber: order.orderNumber,
              emailAction: { type: "payment_receipt", order: { ...order }, lowStockAlerts }
            };
          }
        } else if (event.type === "payment_processing") {
          if (order.paymentStatus !== "paid" && order.paymentStatus !== "partially_refunded" && order.paymentStatus !== "refunded") {
            order.paymentStatus = "pending_payment";
            if (event.paymentIntentId) order.paymentIntentId = event.paymentIntentId;
            if (event.paymentReference) order.paymentReference = event.paymentReference;
            pushUniqueEvent(
              "Checkout Completed \u2014 Awaiting Settlement",
              event.reason || "Customer completed checkout with a delayed payment method. Waiting for final settlement."
            );
            await tx.updateOrder(order);
          }
        } else if (event.type === "payment_failed" || event.type === "payment_expired") {
          if (order.paymentStatus !== "paid" && order.paymentStatus !== "partially_refunded" && order.paymentStatus !== "refunded") {
            order.paymentStatus = event.type === "payment_expired" ? "cancelled" : "failed";
            order.fulfillmentStatus = event.type === "payment_expired" ? "Cancelled" : "Payment Failed";
            if (order.stockState === "reserved") {
              await tx.releaseStockReservationsForOrder({
                orderNumber: order.orderNumber,
                reason: event.type === "payment_expired" ? "reservation_expired" : "order_cancelled",
                nowIso: eventTs,
                actor: "stripe_webhook",
                note: event.reason || "Payment failed or checkout expired; stock released."
              });
              order.stockState = "released";
            }
            pushUniqueEvent(
              event.type === "payment_expired" ? "Checkout Session Expired" : "Payment Failed",
              event.reason || "Payment did not complete."
            );
            await tx.voidPendingReferralsForOrder(order.orderNumber);
            await tx.updateOrder(order);
            await tx.completeWebhookEvent(event.eventId, "processed", { orderNumber: order.orderNumber });
            return {
              status: "processed",
              mismatch: false,
              orderNumber: order.orderNumber,
              emailAction: { type: "payment_failure", order: { ...order }, reason: event.reason }
            };
          }
        } else if (event.type === "charge_refunded") {
          const expectedMinor = order.paidAmountMinor ?? order.amountMinorExpected ?? Math.round(order.grandTotalDisplay * 100);
          const refundedMinor = event.amountRefundedMinor ?? 0;
          order.refundedAmountMinor = Math.max(order.refundedAmountMinor ?? 0, refundedMinor);
          order.refundedAmountDisplay = minorUnitsToDisplay(
            order.refundedAmountMinor,
            order.currencyCode
          );
          const isFull = expectedMinor > 0 && order.refundedAmountMinor >= expectedMinor;
          if (order.paymentStatus !== "disputed") {
            order.paymentStatus = isFull ? "refunded" : "partially_refunded";
            order.fulfillmentStatus = isFull ? "Refunded" : "Partially Refunded";
          }
          if (isFull) {
            await tx.voidPendingReferralsForOrder(order.orderNumber);
          }
          pushUniqueEvent(
            isFull ? "Payment Fully Refunded" : "Partial Refund Recorded",
            `Stripe reported total refunded amount of ${order.refundedAmountDisplay} ${order.currencyCode}.`
          );
          await tx.updateOrder(order);
        } else if (event.type === "dispute_opened") {
          order.paymentStatus = "disputed";
          order.fulfillmentStatus = "Disputed";
          order.disputeId = event.disputeId || order.disputeId;
          order.disputeStatus = event.disputeStatus || "open";
          order.disputeReason = event.disputeReason || order.disputeReason;
          order.disputedAt = order.disputedAt || eventTs;
          await tx.voidPendingReferralsForOrder(order.orderNumber);
          pushUniqueEvent(
            "Payment Dispute Opened",
            `Chargeback/dispute flagged by Stripe (${order.disputeReason || "under review"}).`
          );
          await tx.updateOrder(order);
        } else if (event.type === "dispute_closed") {
          order.disputeStatus = event.disputeStatus || "closed";
          if (event.disputeStatus === "won") {
            const expectedMinor = order.paidAmountMinor ?? order.amountMinorExpected ?? Math.round(order.grandTotalDisplay * 100);
            const refundedMinor = order.refundedAmountMinor ?? 0;
            order.paymentStatus = refundedMinor >= expectedMinor && expectedMinor > 0 ? "refunded" : refundedMinor > 0 ? "partially_refunded" : "paid";
            order.fulfillmentStatus = order.paymentStatus === "refunded" ? "Refunded" : order.paymentStatus === "partially_refunded" ? "Partially Refunded" : "Payment Confirmed";
          }
          pushUniqueEvent(
            `Payment Dispute Closed (${order.disputeStatus})`,
            event.disputeStatus === "won" ? "Dispute resolved in merchant favor." : `Dispute closed with status: ${order.disputeStatus}.`
          );
          await tx.updateOrder(order);
        }
        await tx.completeWebhookEvent(event.eventId, "processed", { orderNumber: order.orderNumber });
        return { status: "processed", mismatch: false, orderNumber: order.orderNumber };
      });
      if (outcome.mismatch) {
        res.status(422).json({
          received: true,
          mismatch: true,
          error: outcome.reason,
          orderNumber: outcome.orderNumber
        });
        return;
      }
      if ("emailAction" in outcome && outcome.emailAction) {
        const ea = outcome.emailAction;
        if (ea.type === "payment_receipt") {
          sendBrandedEmail(ea.order.customerEmail, "payment_receipt", {
            order: ea.order,
            paymentRef: ea.order.paymentReference || ea.order.paymentIntentId
          }).catch(() => {
          });
          if (ea.lowStockAlerts && ea.lowStockAlerts.length > 0 && db.storeProfile.supportEmail) {
            const bySku = new Map(db.products.map((p) => [p.sku.toUpperCase(), p.name]));
            sendBrandedEmail(db.storeProfile.supportEmail, "low_stock_alert", {
              items: ea.lowStockAlerts.map((item) => ({
                ...item,
                name: bySku.get(item.sku.toUpperCase())
              }))
            }).catch(() => {
            });
          }
        } else if (ea.type === "payment_failure") {
          sendBrandedEmail(ea.order.customerEmail, "payment_failure", {
            order: ea.order,
            reason: ea.reason
          }).catch(() => {
          });
        }
      }
      res.json({
        received: true,
        duplicate: false,
        status: outcome.status,
        orderNumber: outcome.orderNumber
      });
    } catch (err) {
      const msg = err.message || "Webhook processing error.";
      try {
        await completeWebhookEvent(event.eventId, "failed", {
          orderNumber: event.orderNumber,
          errorMessage: msg.slice(0, 500)
        });
      } catch {
      }
      res.status(500).json({ error: "Temporary error processing webhook event. Will retry." });
    }
  });
  app.get("/api/orders/track/:orderNumber", async (req, res) => {
    const email = String(req.query.email || "").trim().toLowerCase();
    const order = await findOrderByNumber(String(req.params.orderNumber || ""));
    if (!order) {
      res.status(404).json({ error: "Order not found." });
      return;
    }
    const authorized = await verifyOrderAccess(req, order, { customerEmail: email });
    if (!authorized) {
      res.status(403).json({
        error: "Verification required to view this order. Sign in as the order owner or open your private tracking link."
      });
      return;
    }
    res.json({ order });
  });
  app.get("/api/policies/:slug", (req, res) => {
    const db = getDb();
    const doc = db.legalDocuments.find((d) => d.slug === req.params.slug);
    if (!doc) {
      res.status(404).json({ error: "Policy document not found." });
      return;
    }
    res.json({ policy: doc });
  });
  app.post("/api/auth/register", authLimiter, async (req, res) => {
    const { email, password, fullName, referralCode } = req.body;
    if (!email?.trim() || !password || password.length < 6 || !fullName?.trim()) {
      res.status(400).json({ error: "Full name, valid email, and password (6+ chars) are required." });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    try {
      const existing = await findCustomerByEmail(cleanEmail);
      if (existing) {
        throw new Error("EMAIL_EXISTS");
      }
      const referrer = referralCode ? await findCustomerByReferralCode(referralCode.trim()) : null;
      const newCustomer = {
        id: `cust-${crypto9.randomBytes(5).toString("hex")}`,
        email: cleanEmail,
        passwordHash: hashPassword(password),
        fullName: fullName.trim(),
        referralCode: `${fullName.trim().split(" ")[0].toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6) || "SPACE"}-${crypto9.randomBytes(2).toString("hex").toUpperCase()}`,
        referredByCustomerId: referrer?.id,
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      await insertCustomer(newCustomer);
      const created = newCustomer;
      const baseUrl = resolveRequestBaseUrl(req, env.appUrl);
      const verificationCode = crypto9.randomBytes(4).toString("hex").toUpperCase();
      sendBrandedEmail(created.email, "welcome", {
        fullName: created.fullName,
        accountUrl: `${baseUrl}/account`
      }).catch(() => {
      });
      sendBrandedEmail(created.email, "email_verification", {
        fullName: created.fullName,
        verificationCode
      }).catch(() => {
      });
      const token = await issueSession(req, res, { sub: created.id, role: "customer", email: created.email }, env.isProduction);
      res.status(201).json({
        token,
        customer: {
          id: created.id,
          email: created.email,
          fullName: created.fullName,
          referralCode: created.referralCode,
          createdAt: created.createdAt
        }
      });
    } catch (err) {
      if (err.message === "EMAIL_EXISTS") {
        res.status(409).json({ error: "An account with this email already exists." });
        return;
      }
      throw err;
    }
  });
  app.post("/api/auth/login", authLimiter, async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) {
      res.status(400).json({ error: "Email and password are required." });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    const customer = await findCustomerByEmail(cleanEmail);
    if (!customer || !verifyPassword(password, customer.passwordHash)) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }
    const token = await issueSession(req, res, { sub: customer.id, role: "customer", email: customer.email }, env.isProduction);
    res.json({
      token,
      customer: {
        id: customer.id,
        email: customer.email,
        fullName: customer.fullName,
        referralCode: customer.referralCode,
        createdAt: customer.createdAt
      }
    });
  });
  app.post("/api/auth/forgot", resetLimiter, async (req, res) => {
    const { email } = req.body;
    if (!email?.trim()) {
      res.status(400).json({ error: "Account email is required." });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    const genericMessage = "If an account matches that email address, password recovery instructions have been dispatched.";
    let rawTokenToSend = null;
    let recipientEmail = cleanEmail;
    const customer = await findCustomerByEmail(cleanEmail);
    if (customer) {
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      const rawToken = generatePasswordResetToken();
      const expiresAt = new Date(Date.now() + 15 * 60 * 1e3).toISOString();
      await issuePasswordResetToken({
        id: `rst-${crypto9.randomBytes(4).toString("hex")}`,
        customerId: customer.id,
        email: cleanEmail,
        tokenHash: hashPasswordResetToken(rawToken),
        expiresAt,
        createdAt: nowIso
      });
      rawTokenToSend = rawToken;
      recipientEmail = customer.email;
    }
    if (rawTokenToSend) {
      try {
        await sendBrandedEmail(recipientEmail, "password_reset", {
          resetCode: rawTokenToSend,
          expiresMinutes: 15
        });
      } catch (err) {
        console.error("Failed to dispatch password recovery email:", err);
      }
    }
    res.json({
      ok: true,
      message: genericMessage
    });
  });
  app.post("/api/auth/reset", resetLimiter, async (req, res) => {
    const { email, resetToken, newPassword } = req.body;
    if (!email?.trim() || !resetToken?.trim() || !newPassword || newPassword.length < 6) {
      res.status(400).json({ error: "Email, recovery code, and a new password (6+ chars) are required." });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    try {
      const customer = await findCustomerByEmail(cleanEmail);
      if (!customer) {
        throw new Error("INVALID_TOKEN");
      }
      const records = await listActivePasswordResetTokens(customer.id, cleanEmail);
      const matchedRecord = records.find(
        (r) => verifyPasswordResetHash(resetToken.trim(), r.tokenHash)
      );
      if (!matchedRecord) {
        throw new Error("INVALID_TOKEN");
      }
      const consumedAt = (/* @__PURE__ */ new Date()).toISOString();
      const updatedCustomer = await withTransaction(async (tx) => {
        const consumed = await tx.consumePasswordResetToken(matchedRecord.id, consumedAt);
        if (!consumed) {
          throw new Error("INVALID_TOKEN");
        }
        const nextCustomer = { ...customer, passwordHash: hashPassword(newPassword) };
        await tx.updateCustomer(nextCustomer);
        await tx.revokeSessionsForSubject(customer.id, "customer");
        return nextCustomer;
      });
      const token = await issueSession(
        req,
        res,
        { sub: updatedCustomer.id, role: "customer", email: updatedCustomer.email },
        env.isProduction
      );
      res.json({
        token,
        customer: {
          id: updatedCustomer.id,
          email: updatedCustomer.email,
          fullName: updatedCustomer.fullName,
          referralCode: updatedCustomer.referralCode,
          createdAt: updatedCustomer.createdAt
        }
      });
    } catch (err) {
      if (err.message === "INVALID_TOKEN") {
        res.status(401).json({ error: "Invalid or expired password recovery code." });
        return;
      }
      throw err;
    }
  });
  app.get("/api/auth/session", async (req, res) => {
    const payload = await resolveCustomerSession(req);
    if (!payload) {
      res.json({ authenticated: false });
      return;
    }
    const customer = await findCustomerById(payload.sub);
    if (!customer || customer.isDeleted) {
      res.json({ authenticated: false });
      return;
    }
    res.json({
      authenticated: true,
      role: "customer",
      customer: {
        id: customer.id,
        email: customer.email,
        fullName: customer.fullName,
        referralCode: customer.referralCode,
        createdAt: customer.createdAt
      }
    });
  });
  app.post("/api/auth/logout", async (req, res) => {
    const raw = getCookie(req, CUSTOMER_SESSION_COOKIE) || extractBearerToken(req);
    if (raw) {
      const existing = await resolveSessionToken(raw);
      if (existing?.role === "customer") {
        await deleteSession(hashSessionToken(raw)).catch(() => {
        });
      }
    }
    clearRoleSessionCookie(req, res, "customer", env.isProduction);
    res.json({ ok: true });
  });
  app.post("/api/auth/logout-all", requireCustomer, async (req, res) => {
    const revokedCount = await revokeSessionsForSubject(req.auth.sub, "customer");
    clearRoleSessionCookie(req, res, "customer", env.isProduction);
    res.json({ ok: true, revokedCount });
  });
  app.get("/api/account/me", requireCustomer, async (req, res) => {
    const db = getDb();
    const customer = await findCustomerById(req.auth.sub);
    if (!customer) {
      res.status(404).json({ error: "Customer not found." });
      return;
    }
    const [ordersPage, savedBuildsPage, referralsPage, orderInsights, referralEarningsUsd] = await Promise.all([
      listOrders({ customerId: customer.id, customerEmail: customer.email, page: 1, pageSize: 100 }),
      listSavedBuilds({ customerId: customer.id, page: 1, pageSize: 100 }),
      listReferralLedger({ referrerCustomerId: customer.id, page: 1, pageSize: 100 }),
      getCustomerOrderInsights(customer.id, customer.email),
      getCustomerReferralEarningsUsd(customer.id)
    ]);
    const insights = {
      totalOrders: orderInsights.totalOrders,
      totalSavedBuilds: savedBuildsPage.total,
      totalBundleSavings: orderInsights.totalBundleSavings,
      totalReferralEarningsUsd: referralEarningsUsd
    };
    res.json({
      customer: {
        id: customer.id,
        email: customer.email,
        fullName: customer.fullName,
        referralCode: customer.referralCode,
        createdAt: customer.createdAt
      },
      orders: ordersPage.items,
      savedBuilds: savedBuildsPage.items,
      promotions: db.promotions,
      referrals: referralsPage.items,
      referralRules: db.referralRules,
      insights
    });
  });
  app.patch("/api/account/builds/:id", requireCustomer, async (req, res) => {
    const db = getDb();
    const saved = await findSavedBuildById(String(req.params.id || ""));
    if (!saved || saved.customerId !== req.auth.sub) {
      res.status(404).json({ error: "Saved build not found." });
      return;
    }
    const customer = await findCustomerById(req.auth.sub);
    const body = req.body;
    if (typeof body.customName === "string" && body.customName.trim()) {
      saved.customName = body.customName.trim().slice(0, 80);
    }
    if (typeof body.notes === "string") {
      saved.notes = body.notes.trim() ? body.notes.trim().slice(0, 220) : void 0;
    }
    if (typeof body.isPublic === "boolean") {
      saved.isPublic = body.isPublic;
      if (body.isPublic && !saved.authorDisplayName) {
        saved.authorDisplayName = formatAuthorDisplayName(customer?.fullName);
      }
    }
    let appliedAction;
    let targetSlotLabel;
    if (typeof body.addProductSku === "string" && body.addProductSku.trim()) {
      const targetSku = body.addProductSku.trim();
      const build = db.builds.find((b) => b.slug === saved.buildSlug && b.isActive);
      const product = db.products.find((p) => p.sku === targetSku && p.isActive);
      if (!build || !product) {
        res.status(404).json({ error: "Target build or product is unavailable." });
        return;
      }
      const applied = applyProductToSavedBuild({
        savedBuild: saved,
        build,
        product
      });
      if (applied.appliedAction === "not_compatible") {
        res.status(422).json({
          error: `Category lock protection: "${product.name}" cannot be inserted into "${build.name}".`
        });
        return;
      }
      saved.items = applied.nextSavedBuild.items;
      saved.extraSkus = applied.nextSavedBuild.extraSkus;
      appliedAction = applied.appliedAction;
      targetSlotLabel = applied.targetSlotLabel;
    }
    saved.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    await updateSavedBuild(saved);
    res.json({ savedBuild: saved, appliedAction, targetSlotLabel });
  });
  app.delete("/api/account/builds/:id", requireCustomer, async (req, res) => {
    const saved = await findSavedBuildById(String(req.params.id || ""));
    if (!saved || saved.customerId !== req.auth.sub) {
      res.status(404).json({ error: "Saved build not found." });
      return;
    }
    await deleteSavedBuild(String(req.params.id));
    res.json({ deleted: true });
  });
  app.get("/api/account/orders/:orderNumber", requireCustomer, async (req, res) => {
    const order = await findOrderByNumber(String(req.params.orderNumber || ""));
    if (!order || order.customerId !== req.auth.sub && order.customerEmail.toLowerCase() !== req.auth.email.toLowerCase()) {
      res.status(404).json({ error: "Order not found." });
      return;
    }
    res.json({ order });
  });
  app.get("/api/account/referrals", requireCustomer, async (req, res) => {
    const result = await listReferralLedger({
      referrerCustomerId: req.auth.sub,
      page: req.query.page ? Number(req.query.page) : 1,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : 100
    });
    res.json(result);
  });
  app.get("/api/account/export", requireCustomer, async (req, res) => {
    const customer = await findCustomerById(req.auth.sub);
    if (!customer || customer.isDeleted) {
      res.status(404).json({ error: "Customer not found." });
      return;
    }
    const [ordersPage, savedBuildsPage, referralsPage] = await Promise.all([
      listOrders({ customerId: customer.id, customerEmail: customer.email, page: 1, pageSize: 200 }),
      listSavedBuilds({ customerId: customer.id, page: 1, pageSize: 200 }),
      listReferralLedger({ referrerCustomerId: customer.id, page: 1, pageSize: 200 })
    ]);
    const exportPayload = {
      formatVersion: "1.0",
      exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
      account: {
        id: customer.id,
        email: customer.email,
        fullName: customer.fullName,
        referralCode: customer.referralCode,
        createdAt: customer.createdAt
      },
      orders: ordersPage.items,
      savedBuilds: savedBuildsPage.items,
      referrals: referralsPage.items
    };
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="space-builds-data-export.json"');
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify(exportPayload, null, 2));
  });
  const handleAccountDeletion = async (req, res) => {
    const { password } = req.body || {};
    const customer = await findCustomerById(req.auth.sub);
    if (!customer || customer.isDeleted) {
      res.status(404).json({ error: "Customer account not found." });
      return;
    }
    if (!password || !verifyPassword(password, customer.passwordHash)) {
      res.status(401).json({ error: "Current password confirmation is required to delete your account." });
      return;
    }
    const anonymizedAt = (/* @__PURE__ */ new Date()).toISOString();
    const anonymizedEmail = `deleted-${customer.id}@anonymized.local`;
    const randomUnrecoverable = hashPassword(crypto9.randomBytes(32).toString("hex"));
    const outcome = await withTransaction(async (tx) => {
      const preservedOrderCount = await tx.anonymizeOrdersForCustomer(
        customer.id,
        customer.email,
        anonymizedEmail
      );
      const deletedBuildsCount = await tx.deleteSavedBuildsForCustomer(customer.id);
      await tx.updateCustomer({
        ...customer,
        email: anonymizedEmail,
        fullName: "Deleted Customer",
        passwordHash: randomUnrecoverable,
        referralCode: `DEL-${crypto9.randomBytes(4).toString("hex").toUpperCase()}`,
        referredByCustomerId: void 0,
        isDeleted: true,
        anonymizedAt
      });
      await tx.revokeSessionsForSubject(customer.id, "customer");
      return { preservedOrderCount, deletedBuildsCount };
    });
    clearRoleSessionCookie(req, res, "customer", env.isProduction);
    res.json({
      deleted: true,
      anonymizedAt,
      preservedOrderCount: outcome.preservedOrderCount,
      deletedBuildsCount: outcome.deletedBuildsCount
    });
  };
  app.delete("/api/account/me", requireCustomer, handleAccountDeletion);
  app.post("/api/account/delete", requireCustomer, handleAccountDeletion);
  const getTotpKeyMaterial = () => env.adminTotpEncryptionKey || env.adminPasscode || void 0;
  app.get("/api/admin/auth/status", (_req, res) => {
    const db = getDb();
    const usesEnvPasscode = Boolean(env.adminPasscode);
    const hasPersistedAdmin = Boolean(db.adminCredentialHash);
    const requiresSetupToken = Boolean(env.isProduction || env.adminSetupToken);
    const claimLocked = Boolean(
      env.isProduction && !usesEnvPasscode && !hasPersistedAdmin && !env.adminSetupToken
    );
    const needsClaim = !usesEnvPasscode && !hasPersistedAdmin && !db.adminSetupConsumed && !claimLocked;
    res.json({
      needsClaim,
      usesEnvPasscode,
      requiresSetupToken,
      claimLocked,
      demoAvailable: !env.isProduction,
      totpEnabled: Boolean(db.adminTotp?.enabled),
      totpRequired: Boolean(env.adminRequire2fa || db.adminTotp?.enabled),
      totpRecommended: env.isProduction
    });
  });
  app.post("/api/admin/auth/claim", adminAuthLimiter, async (req, res) => {
    const { passcode, setupToken } = req.body;
    if (!passcode || passcode.length < 8) {
      res.status(400).json({ error: "Choose an admin password of at least 8 characters." });
      return;
    }
    if (env.adminPasscode) {
      res.status(403).json({ error: "Admin access is managed via ADMIN_PASSCODE." });
      return;
    }
    if (env.isProduction && !env.adminSetupToken) {
      res.status(403).json({
        error: "First-run browser claiming is disabled in production without ADMIN_SETUP_TOKEN or ADMIN_PASSCODE."
      });
      return;
    }
    if (env.adminSetupToken) {
      if (!setupToken || !timingSafeStringMatch(setupToken.trim(), env.adminSetupToken)) {
        res.status(403).json({ error: "Valid ADMIN_SETUP_TOKEN is required to claim owner access." });
        return;
      }
    }
    try {
      await mutateDb((db) => {
        if (db.adminCredentialHash || db.adminSetupConsumed) {
          throw new Error("ALREADY_CLAIMED");
        }
        db.adminCredentialHash = hashPassword(passcode);
        db.adminSetupConsumed = true;
      });
      const token = await issueSession(
        req,
        res,
        { sub: "admin-owner", role: "admin", email: "admin@spacebuilds" },
        env.isProduction
      );
      await logAdminAudit(req, "admin.auth.claim", "admin", "admin-owner");
      res.status(201).json({
        token,
        totpEnrollmentRecommended: env.isProduction,
        totpEnrollmentRequired: env.adminRequire2fa
      });
    } catch (err) {
      if (err.message === "ALREADY_CLAIMED") {
        res.status(403).json({ error: "Admin access is already configured." });
        return;
      }
      throw err;
    }
  });
  app.post("/api/admin/auth/login", adminAuthLimiter, async (req, res) => {
    const db = getDb();
    const { passcode, totpCode, recoveryCode } = req.body;
    if (!passcode) {
      res.status(400).json({ error: "Admin passcode is required." });
      return;
    }
    const envPasscode = env.adminPasscode;
    let authorized = false;
    if (envPasscode) {
      authorized = timingSafeStringMatch(passcode, envPasscode);
    } else if (db.adminCredentialHash) {
      authorized = verifyPassword(passcode, db.adminCredentialHash);
    }
    if (!authorized) {
      res.status(401).json({ error: "Invalid admin credentials." });
      return;
    }
    let usedRecoveryCode = false;
    if (db.adminTotp?.enabled) {
      const cleanTotp = (totpCode || "").trim();
      const cleanRecovery = (recoveryCode || "").trim();
      if (!cleanTotp && !cleanRecovery) {
        res.status(401).json({
          error: "Two-factor authentication code is required.",
          requiresTotp: true
        });
        return;
      }
      if (cleanTotp) {
        const secret = decryptTotpSecret(db.adminTotp.secretEncrypted, getTotpKeyMaterial());
        if (!secret || !verifyTotpCode(secret, cleanTotp)) {
          res.status(401).json({
            error: "Invalid two-factor authentication code.",
            requiresTotp: true
          });
          return;
        }
      } else if (cleanRecovery) {
        const check = verifyAndConsumeRecoveryCode(cleanRecovery, db.adminTotp.recoveryCodeHashes || []);
        if (!check.valid) {
          res.status(401).json({
            error: "Invalid or already-used recovery code.",
            requiresTotp: true
          });
          return;
        }
        await mutateDb((draft) => {
          if (draft.adminTotp) {
            draft.adminTotp.recoveryCodeHashes = check.remainingHashes;
            draft.adminTotp.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
          }
        });
        usedRecoveryCode = true;
      }
    }
    const token = await issueSession(
      req,
      res,
      { sub: "admin-owner", role: "admin", email: "admin@spacebuilds" },
      env.isProduction
    );
    await logAdminAudit(
      req,
      usedRecoveryCode ? "admin.2fa.recovery_used" : "admin.auth.login",
      "admin",
      "admin-owner",
      { metadata: { usedRecoveryCode, totpEnabled: Boolean(db.adminTotp?.enabled) } }
    );
    res.json({
      token,
      totpEnabled: Boolean(db.adminTotp?.enabled),
      totpEnrollmentRequired: Boolean(env.adminRequire2fa && !db.adminTotp?.enabled)
    });
  });
  app.get("/api/admin/auth/session", async (req, res) => {
    const payload = await resolveAdminSession(req);
    if (!payload) {
      res.json({ authenticated: false });
      return;
    }
    const db = getDb();
    res.json({
      authenticated: true,
      role: "admin",
      totpEnabled: Boolean(db.adminTotp?.enabled),
      totpEnrollmentRequired: Boolean(env.adminRequire2fa && !db.adminTotp?.enabled)
    });
  });
  app.post("/api/admin/auth/logout", async (req, res) => {
    const raw = getCookie(req, ADMIN_SESSION_COOKIE) || extractBearerToken(req);
    if (raw) {
      const existing = await resolveSessionToken(raw);
      if (existing?.role === "admin") {
        await deleteSession(hashSessionToken(raw)).catch(() => {
        });
      }
    }
    clearRoleSessionCookie(req, res, "admin", env.isProduction);
    res.json({ ok: true });
  });
  app.post("/api/admin/auth/logout-all", requireAdmin, async (req, res) => {
    const revokedCount = await revokeSessionsForSubject(req.auth.sub, "admin");
    clearRoleSessionCookie(req, res, "admin", env.isProduction);
    await logAdminAudit(req, "admin.auth.logout_all", "admin", req.auth.sub, {
      metadata: { revokedCount }
    });
    res.json({ ok: true, revokedCount });
  });
  app.get("/api/admin/auth/2fa/status", requireAdmin, (_req, res) => {
    const totp = getDb().adminTotp;
    res.json({
      enabled: Boolean(totp?.enabled),
      recommended: env.isProduction,
      required: env.adminRequire2fa,
      remainingRecoveryCodes: totp?.enabled ? (totp.recoveryCodeHashes || []).length : 0,
      enabledAt: totp?.enabledAt
    });
  });
  app.post("/api/admin/auth/2fa/setup", requireAdmin, async (req, res) => {
    const db = getDb();
    const secret = generateTotpSecret();
    const { plainCodes, codeHashes } = generateRecoveryCodes(8);
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const keyMaterial = getTotpKeyMaterial();
    await mutateDb((draft) => {
      draft.adminTotp = {
        enabled: Boolean(draft.adminTotp?.enabled),
        secretEncrypted: draft.adminTotp?.secretEncrypted || "",
        recoveryCodeHashes: draft.adminTotp?.recoveryCodeHashes || [],
        enabledAt: draft.adminTotp?.enabledAt,
        pendingSecretEncrypted: encryptTotpSecret(secret, keyMaterial),
        pendingRecoveryCodeHashes: codeHashes,
        updatedAt: nowIso
      };
    });
    const issuer = db.storeProfile.storeName || "Online Store";
    res.json({
      secret,
      otpauthUri: buildOtpAuthUri({
        secret,
        issuer,
        accountName: req.auth.email
      }),
      recoveryCodes: plainCodes
    });
  });
  app.post("/api/admin/auth/2fa/enable", requireAdmin, async (req, res) => {
    const { totpCode } = req.body || {};
    const db = getDb();
    const pendingEnc = db.adminTotp?.pendingSecretEncrypted;
    if (!pendingEnc) {
      res.status(400).json({ error: "Run 2FA setup first before enabling." });
      return;
    }
    const secret = decryptTotpSecret(pendingEnc, getTotpKeyMaterial());
    if (!secret || !totpCode || !verifyTotpCode(secret, totpCode)) {
      res.status(401).json({ error: "Invalid 6-digit authenticator code." });
      return;
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    await mutateDb((draft) => {
      if (!draft.adminTotp?.pendingSecretEncrypted) return;
      draft.adminTotp = {
        enabled: true,
        secretEncrypted: draft.adminTotp.pendingSecretEncrypted,
        recoveryCodeHashes: draft.adminTotp.pendingRecoveryCodeHashes || [],
        enabledAt: nowIso,
        updatedAt: nowIso
      };
    });
    await logAdminAudit(req, "admin.2fa.enabled", "admin", req.auth.sub);
    res.json({
      enabled: true,
      enabledAt: nowIso,
      remainingRecoveryCodes: (db.adminTotp?.pendingRecoveryCodeHashes || []).length
    });
  });
  app.post("/api/admin/auth/2fa/disable", requireAdmin, async (req, res) => {
    if (env.adminRequire2fa) {
      res.status(403).json({
        error: "Two-factor authentication cannot be disabled while ADMIN_REQUIRE_2FA=true."
      });
      return;
    }
    const { totpCode, recoveryCode } = req.body || {};
    const db = getDb();
    if (!db.adminTotp?.enabled) {
      res.json({ enabled: false });
      return;
    }
    let valid = false;
    if (totpCode?.trim()) {
      const secret = decryptTotpSecret(db.adminTotp.secretEncrypted, getTotpKeyMaterial());
      valid = Boolean(secret && verifyTotpCode(secret, totpCode.trim()));
    } else if (recoveryCode?.trim()) {
      valid = verifyAndConsumeRecoveryCode(recoveryCode.trim(), db.adminTotp.recoveryCodeHashes || []).valid;
    }
    if (!valid) {
      res.status(401).json({ error: "Valid TOTP or recovery code required to disable 2FA." });
      return;
    }
    await mutateDb((draft) => {
      draft.adminTotp = {
        enabled: false,
        secretEncrypted: "",
        recoveryCodeHashes: [],
        updatedAt: (/* @__PURE__ */ new Date()).toISOString()
      };
    });
    await logAdminAudit(req, "admin.2fa.disabled", "admin", req.auth.sub);
    res.json({ enabled: false });
  });
  app.get("/api/admin/demo/overview", async (_req, res) => {
    if (env.isProduction || !storeConfig.features.enableAdminDemo) {
      res.status(403).json({ error: "Read-only admin demo mode is disabled for this storefront." });
      return;
    }
    const db = getDb();
    const [ordersPage, referralsPage, enrichedProducts] = await Promise.all([
      listOrders({ page: 1, pageSize: 50 }),
      listReferralLedger({ page: 1, pageSize: 50 }),
      enrichProductsWithStock(db.products)
    ]);
    res.json({
      isDemo: true,
      storeProfile: db.storeProfile,
      themes: db.themes,
      brandColors: db.brandColors,
      currencies: db.currencies,
      socialAccounts: db.socialAccounts,
      legalDocuments: db.legalDocuments,
      analytics: {
        googleSearchConsoleMeta: "",
        bingSearchConsoleMeta: "",
        ga4MeasurementId: db.analytics.ga4MeasurementId ? "G-DEMOXXXX" : "",
        metaPixelId: "",
        tiktokPixelId: "",
        googleAdsId: ""
      },
      referralRules: db.referralRules,
      referralLedger: referralsPage.items.map((entry, idx) => ({
        ...entry,
        referrerCustomerId: `demo-partner-${idx + 1}`,
        referralCode: "DEMO-REF"
      })),
      referralLedgerTotal: referralsPage.total,
      adminGuide: db.adminGuide,
      storefrontFaqs: (db.storefrontFaqs || []).slice().sort((a, b) => a.displayOrder - b.displayOrder),
      products: enrichedProducts,
      builds: db.builds,
      orders: ordersPage.items.map((o, idx) => ({
        ...o,
        customerId: void 0,
        customerName: `Demo Buyer #${idx + 1}`,
        customerEmail: `buyer${idx + 1}@example.com`,
        shippingAddress: `${db.storeProfile.city || "Austin"}, ${db.storeProfile.country || "USA"} (Sample Address)`
      })),
      ordersTotal: ordersPage.total,
      promotions: db.promotions,
      shippingRules: db.shippingRules || createDefaultShippingRules(db.storeProfile.city)
    });
  });
  app.get("/api/admin/overview", requireAdmin, async (req, res) => {
    const db = getDb();
    const page = Number(req.query.page || 1);
    const pageSize = Number(req.query.pageSize || 100);
    const [ordersPage, referralsPage, enrichedProducts] = await Promise.all([
      listOrders({ page, pageSize }),
      listReferralLedger({ page, pageSize }),
      enrichProductsWithStock(db.products)
    ]);
    res.json({
      storeProfile: db.storeProfile,
      themes: db.themes,
      brandColors: db.brandColors,
      currencies: db.currencies,
      socialAccounts: db.socialAccounts,
      legalDocuments: db.legalDocuments,
      analytics: db.analytics,
      referralRules: db.referralRules,
      referralLedger: referralsPage.items,
      referralLedgerTotal: referralsPage.total,
      adminGuide: db.adminGuide,
      storefrontFaqs: (db.storefrontFaqs || []).slice().sort((a, b) => a.displayOrder - b.displayOrder),
      products: enrichedProducts,
      builds: db.builds,
      orders: ordersPage.items,
      ordersTotal: ordersPage.total,
      promotions: db.promotions,
      shippingRules: db.shippingRules || createDefaultShippingRules(db.storeProfile.city)
    });
  });
  app.get("/api/admin/orders", requireAdmin, async (req, res) => {
    const result = await listOrders({
      page: req.query.page ? Number(req.query.page) : void 0,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : void 0,
      status: typeof req.query.status === "string" ? req.query.status : void 0,
      fulfillmentStatus: typeof req.query.fulfillmentStatus === "string" ? req.query.fulfillmentStatus : void 0,
      paymentStatus: typeof req.query.paymentStatus === "string" ? req.query.paymentStatus : void 0,
      search: typeof req.query.search === "string" ? req.query.search : void 0
    });
    res.json(result);
  });
  app.get("/api/admin/orders/export.csv", requireAdmin, async (req, res) => {
    const result = await listOrders({
      page: 1,
      pageSize: 500,
      fulfillmentStatus: typeof req.query.fulfillmentStatus === "string" ? req.query.fulfillmentStatus : void 0,
      paymentStatus: typeof req.query.paymentStatus === "string" ? req.query.paymentStatus : void 0,
      search: typeof req.query.search === "string" ? req.query.search : void 0
    });
    const header = [
      "Order Number",
      "Created At",
      "Customer Name",
      "Customer Email",
      "Fulfillment Status",
      "Payment Status",
      "Payment Provider",
      "Currency",
      "Subtotal",
      "Shipping Cost",
      "Grand Total",
      "Refunded Amount",
      "Shipping Method",
      "Carrier",
      "Tracking Number",
      "Shipping Address"
    ];
    const rows = result.items.map((o) => [
      o.orderNumber,
      o.createdAt,
      o.customerName,
      o.customerEmail,
      getEffectiveFulfillmentStatus(o),
      o.paymentStatus || "",
      o.paymentProvider || "",
      o.currencyCode,
      o.subtotalDisplay,
      o.shippingCostDisplay ?? 0,
      o.grandTotalDisplay,
      o.refundedAmountDisplay ?? 0,
      o.shippingMethodName || "",
      o.carrierName || "",
      o.trackingNumber || "",
      o.shippingAddress
    ]);
    const csv = [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
    res.status(200).set({
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="space-builds-orders.csv"'
    }).end(csv);
  });
  app.get("/api/admin/orders/:orderNumber/details", requireAdmin, async (req, res) => {
    const order = await findOrderByNumber(String(req.params.orderNumber || ""));
    if (!order) {
      res.status(404).json({ error: "Order not found." });
      return;
    }
    const reservations = await listStockReservationsForOrder(order.orderNumber);
    res.json({ order, reservations });
  });
  app.get("/api/admin/shipping-rules", requireAdmin, (_req, res) => {
    const db = getDb();
    res.json({
      shippingRules: db.shippingRules || createDefaultShippingRules(db.storeProfile.city)
    });
  });
  app.put("/api/admin/shipping-rules", requireAdminWith2fa, async (req, res) => {
    const db = getDb();
    const before = db.shippingRules;
    let nextRules;
    try {
      nextRules = validateShippingRulesInput(req.body || {});
    } catch (err) {
      res.status(400).json({ error: err.message || "Invalid shipping rules." });
      return;
    }
    db.shippingRules = nextRules;
    saveDb(db);
    await logAdminAudit(req, "shipping_rules.updated", "shipping_rules", "primary", {
      before,
      after: nextRules
    });
    res.json({ shippingRules: nextRules });
  });
  app.get("/api/admin/inventory", requireAdmin, async (_req, res) => {
    const db = getDb();
    const items = await enrichProductsWithStock(db.products);
    const lowStock = items.filter(
      (p) => (p.availableQty ?? p.stockQty) <= (p.lowStockThreshold ?? 5)
    );
    res.json({ items, lowStockCount: lowStock.length, lowStock });
  });
  app.get("/api/admin/inventory/low-stock", requireAdmin, async (_req, res) => {
    const db = getDb();
    const items = await enrichProductsWithStock(db.products);
    const lowStock = items.filter(
      (p) => (p.availableQty ?? p.stockQty) <= (p.lowStockThreshold ?? 5)
    );
    res.json({ items: lowStock, count: lowStock.length });
  });
  app.get("/api/admin/inventory/adjustments", requireAdmin, async (req, res) => {
    const result = await listInventoryAdjustments({
      page: req.query.page ? Number(req.query.page) : void 0,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : void 0,
      sku: typeof req.query.sku === "string" ? req.query.sku : void 0,
      reason: typeof req.query.reason === "string" ? req.query.reason : void 0,
      orderNumber: typeof req.query.orderNumber === "string" ? req.query.orderNumber : void 0
    });
    res.json(result);
  });
  app.post("/api/admin/inventory/release-expired", requireAdminWith2fa, async (req, res) => {
    const releasedCount = await releaseExpiredStockReservations();
    await logAdminAudit(req, "inventory.expired_released", "inventory", "all", {
      metadata: { releasedCount }
    });
    res.json({ releasedCount });
  });
  app.post("/api/admin/inventory/:sku/adjust", requireAdminWith2fa, async (req, res) => {
    const db = getDb();
    const sku = String(req.params.sku || "").trim().toUpperCase();
    const prod = db.products.find((p) => p.sku.toUpperCase() === sku);
    if (!prod) {
      res.status(404).json({ error: "Product SKU not found." });
      return;
    }
    const body = req.body || {};
    const nextQty = Number(body.onHandQty);
    if (!Number.isFinite(nextQty) || nextQty < 0) {
      res.status(400).json({ error: "Valid non-negative onHandQty is required." });
      return;
    }
    const updated = await setProductStockFromAdmin({
      sku,
      onHandQty: Math.floor(nextQty),
      lowStockThreshold: typeof body.lowStockThreshold === "number" ? Math.max(0, Math.floor(body.lowStockThreshold)) : void 0,
      actor: req.auth?.email || "admin",
      note: body.note?.trim() || void 0
    });
    prod.stockQty = updated.onHandQty;
    prod.lowStockThreshold = updated.lowStockThreshold;
    saveDb(db);
    await logAdminAudit(req, "inventory.adjusted", "product", sku, {
      after: updated,
      metadata: body.note?.trim() ? { note: body.note.trim() } : void 0
    });
    res.json({ inventory: updated });
  });
  app.get("/api/admin/customers", requireAdmin, async (req, res) => {
    const result = await listCustomers({
      page: req.query.page ? Number(req.query.page) : void 0,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : void 0,
      search: typeof req.query.search === "string" ? req.query.search : void 0
    });
    res.json({
      ...result,
      items: result.items.map((c) => ({
        id: c.id,
        email: c.email,
        fullName: c.fullName,
        referralCode: c.referralCode,
        referredByCustomerId: c.referredByCustomerId,
        createdAt: c.createdAt
      }))
    });
  });
  app.get("/api/admin/referrals/ledger", requireAdmin, async (req, res) => {
    const result = await listReferralLedger({
      page: req.query.page ? Number(req.query.page) : void 0,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : void 0,
      status: typeof req.query.status === "string" ? req.query.status : void 0,
      orderNumber: typeof req.query.orderNumber === "string" ? req.query.orderNumber : void 0,
      referrerCustomerId: typeof req.query.referrerCustomerId === "string" ? req.query.referrerCustomerId : void 0
    });
    res.json(result);
  });
  app.get("/api/admin/audit-logs", requireAdmin, async (req, res) => {
    const result = await listAdminAuditLogs({
      page: req.query.page ? Number(req.query.page) : void 0,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : void 0,
      action: typeof req.query.action === "string" ? req.query.action : void 0,
      targetType: typeof req.query.targetType === "string" ? req.query.targetType : void 0,
      targetId: typeof req.query.targetId === "string" ? req.query.targetId : void 0
    });
    res.json(result);
  });
  app.post("/api/admin/themes/activate", requireAdminWith2fa, async (req, res) => {
    const db = getDb();
    const { themeKey } = req.body;
    if (!themeKey) {
      res.status(400).json({ error: "themeKey is required." });
      return;
    }
    try {
      const before = getActiveTheme(db)?.themeKey;
      const activeTheme = activateTheme(db, themeKey);
      await logAdminAudit(req, "theme.activated", "theme", themeKey, {
        before: { themeKey: before },
        after: { themeKey: activeTheme.themeKey }
      });
      res.json({ activeTheme, themes: db.themes });
    } catch (err) {
      res.status(404).json({ error: err.message });
    }
  });
  app.put("/api/admin/appearance/colors", requireAdminWith2fa, async (req, res) => {
    const db = getDb();
    const { primaryHex, accentHex, surfaceTintHex } = req.body;
    const check = validateBrandColorInputs({ primaryHex, accentHex, surfaceTintHex });
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }
    const before = { ...db.brandColors };
    db.brandColors = buildValidatedColorScheme({
      primaryHex: primaryHex || db.brandColors.primaryHex,
      accentHex: accentHex || db.brandColors.accentHex,
      surfaceTintHex: surfaceTintHex || db.brandColors.surfaceTintHex
    });
    saveDb(db);
    await logAdminAudit(req, "appearance.colors.updated", "brand_colors", "primary", {
      before,
      after: db.brandColors
    });
    res.json({ brandColors: db.brandColors });
  });
  app.put("/api/admin/store-profile", requireAdminWith2fa, async (req, res) => {
    const db = getDb();
    const body = req.body;
    const before = { ...db.storeProfile };
    const safeLogo = body.logoUrl !== void 0 ? sanitizeSafeMediaUrl(body.logoUrl) : db.storeProfile.logoUrl;
    const safeFavicon = body.faviconUrl !== void 0 ? sanitizeSafeMediaUrl(body.faviconUrl) : db.storeProfile.faviconUrl;
    const nextPrefix = body.orderNumberPrefix !== void 0 ? sanitizeOrderPrefix(body.orderNumberPrefix, sanitizeOrderPrefix(db.storeProfile.orderNumberPrefix, "ORD")) : db.storeProfile.orderNumberPrefix;
    db.storeProfile = {
      ...db.storeProfile,
      ...body,
      storeName: (body.storeName ?? db.storeProfile.storeName).trim() || "Online Store",
      ...safeLogo !== void 0 ? { logoUrl: safeLogo } : body.logoUrl === "" ? { logoUrl: void 0 } : {},
      ...safeFavicon !== void 0 ? { faviconUrl: safeFavicon } : body.faviconUrl === "" ? { faviconUrl: void 0 } : {},
      ...nextPrefix ? { orderNumberPrefix: nextPrefix } : {}
    };
    saveDb(db);
    await logAdminAudit(req, "store_profile.updated", "store_profile", "primary", {
      before,
      after: db.storeProfile
    });
    res.json({ storeProfile: db.storeProfile });
  });
  app.put("/api/admin/currencies", requireAdminWith2fa, async (req, res) => {
    const db = getDb();
    const { currencies } = req.body;
    if (!Array.isArray(currencies)) {
      res.status(400).json({ error: "currencies array is required." });
      return;
    }
    const before = db.currencies.map((c) => ({ ...c }));
    for (const patch of currencies) {
      const target = db.currencies.find((c) => c.code === patch.code);
      if (target) {
        if (typeof patch.exchangeRateFromUsd === "number" && patch.exchangeRateFromUsd > 0) {
          target.exchangeRateFromUsd = patch.exchangeRateFromUsd;
        }
        if (typeof patch.isActive === "boolean") {
          target.isActive = patch.isActive;
        }
      }
    }
    saveDb(db);
    await logAdminAudit(req, "currencies.updated", "currencies", "all", {
      before,
      after: db.currencies
    });
    res.json({ currencies: db.currencies });
  });
  app.put("/api/admin/socials", requireAdminWith2fa, async (req, res) => {
    const db = getDb();
    const { socialAccounts } = req.body;
    if (!Array.isArray(socialAccounts)) {
      res.status(400).json({ error: "socialAccounts array is required." });
      return;
    }
    const before = db.socialAccounts.map((s) => ({ ...s }));
    db.socialAccounts = socialAccounts.map((s, idx) => {
      const cleanUrl = sanitizeExternalUrl(s.handleOrUrl || "", s.platform);
      return {
        ...s,
        handleOrUrl: s.handleOrUrl?.trim() || "",
        isConfirmed: Boolean(s.isConfirmed && cleanUrl.length > 0),
        displayOrder: typeof s.displayOrder === "number" ? s.displayOrder : idx + 1
      };
    });
    saveDb(db);
    await logAdminAudit(req, "socials.updated", "social_accounts", "all", {
      before,
      after: db.socialAccounts
    });
    res.json({ socialAccounts: db.socialAccounts });
  });
  app.put("/api/admin/legal/:slug", requireAdminWith2fa, async (req, res) => {
    const db = getDb();
    const doc = db.legalDocuments.find((d) => d.slug === req.params.slug);
    if (!doc) {
      res.status(404).json({ error: "Legal document not found." });
      return;
    }
    const before = { title: doc.title, isFinalized: doc.isFinalized };
    const { title, content, isFinalized } = req.body;
    if (title) doc.title = title.trim();
    if (typeof content === "string") doc.content = content;
    if (typeof isFinalized === "boolean") doc.isFinalized = isFinalized;
    doc.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    saveDb(db);
    await logAdminAudit(req, "legal.updated", "legal_document", doc.slug, {
      before,
      after: { title: doc.title, isFinalized: doc.isFinalized }
    });
    res.json({ policy: doc });
  });
  app.post("/api/admin/faqs", requireAdminWith2fa, async (req, res) => {
    const db = getDb();
    const body = req.body;
    const question = (body.question || "").trim();
    const answer = (body.answer || "").trim();
    if (!question || !answer) {
      res.status(400).json({ error: "Both question and answer are required." });
      return;
    }
    const validTopics = ["builds", "shipping", "warranty", "general"];
    const topic = validTopics.includes(body.topic) ? body.topic : "general";
    const nextOrder = typeof body.displayOrder === "number" && Number.isFinite(body.displayOrder) ? body.displayOrder : (db.storefrontFaqs || []).length + 1;
    const cleanPath = sanitizeFaqRelatedPath(body.relatedLinkPath);
    const cleanLabel = cleanPath ? (body.relatedLinkLabel || "").trim() || void 0 : void 0;
    const item = {
      id: `faq-${crypto9.randomBytes(4).toString("hex")}`,
      topic,
      topicLabel: (body.topicLabel || "").trim() || getTopicLabelForFaqTopic(topic),
      question: question.slice(0, 240),
      answer: answer.slice(0, 1500),
      ...cleanLabel && cleanPath ? { relatedLinkLabel: cleanLabel.slice(0, 80), relatedLinkPath: cleanPath } : {},
      displayOrder: nextOrder,
      isActive: body.isActive ?? true
    };
    if (!Array.isArray(db.storefrontFaqs)) {
      db.storefrontFaqs = [];
    }
    db.storefrontFaqs.push(item);
    db.storefrontFaqs.sort((a, b) => a.displayOrder - b.displayOrder);
    saveDb(db);
    await logAdminAudit(req, "faq.created", "faq", item.id, { after: item });
    res.status(201).json({ faq: item, storefrontFaqs: db.storefrontFaqs });
  });
  app.put("/api/admin/faqs/:id", requireAdminWith2fa, async (req, res) => {
    const db = getDb();
    const faq = (db.storefrontFaqs || []).find((f) => f.id === req.params.id);
    if (!faq) {
      res.status(404).json({ error: "Storefront FAQ item not found." });
      return;
    }
    const before = { ...faq };
    const body = req.body;
    if (typeof body.question === "string") {
      const q = body.question.trim();
      if (!q) {
        res.status(400).json({ error: "FAQ question cannot be empty." });
        return;
      }
      faq.question = q.slice(0, 240);
    }
    if (typeof body.answer === "string") {
      const a = body.answer.trim();
      if (!a) {
        res.status(400).json({ error: "FAQ answer cannot be empty." });
        return;
      }
      faq.answer = a.slice(0, 1500);
    }
    const validTopics = ["builds", "shipping", "warranty", "general"];
    if (body.topic && validTopics.includes(body.topic)) {
      faq.topic = body.topic;
      faq.topicLabel = (body.topicLabel || "").trim() || getTopicLabelForFaqTopic(faq.topic);
    } else if (typeof body.topicLabel === "string" && body.topicLabel.trim()) {
      faq.topicLabel = body.topicLabel.trim().slice(0, 60);
    }
    if (typeof body.displayOrder === "number" && Number.isFinite(body.displayOrder)) {
      faq.displayOrder = body.displayOrder;
    }
    if (typeof body.isActive === "boolean") {
      faq.isActive = body.isActive;
    }
    if (body.relatedLinkPath !== void 0 || body.relatedLinkLabel !== void 0) {
      const nextPath = body.relatedLinkPath !== void 0 ? sanitizeFaqRelatedPath(body.relatedLinkPath) : faq.relatedLinkPath;
      const nextLabel = body.relatedLinkLabel !== void 0 ? body.relatedLinkLabel.trim() : faq.relatedLinkLabel || "";
      if (nextPath && nextLabel) {
        faq.relatedLinkPath = nextPath;
        faq.relatedLinkLabel = nextLabel.slice(0, 80);
      } else {
        delete faq.relatedLinkPath;
        delete faq.relatedLinkLabel;
      }
    }
    db.storefrontFaqs.sort((a, b) => a.displayOrder - b.displayOrder);
    saveDb(db);
    await logAdminAudit(req, "faq.updated", "faq", faq.id, { before, after: faq });
    res.json({ faq, storefrontFaqs: db.storefrontFaqs });
  });
  app.delete("/api/admin/faqs/:id", requireAdminWith2fa, async (req, res) => {
    const db = getDb();
    const beforeList = db.storefrontFaqs || [];
    const removed = beforeList.find((f) => f.id === req.params.id);
    db.storefrontFaqs = beforeList.filter((f) => f.id !== req.params.id);
    if (!removed) {
      res.status(404).json({ error: "Storefront FAQ item not found." });
      return;
    }
    saveDb(db);
    await logAdminAudit(req, "faq.deleted", "faq", removed.id, { before: removed });
    res.json({ deleted: true, storefrontFaqs: db.storefrontFaqs });
  });
  app.put("/api/admin/analytics", requireAdminWith2fa, async (req, res) => {
    const db = getDb();
    const body = req.body;
    const before = { ...db.analytics };
    db.analytics = {
      googleSearchConsoleMeta: (body.googleSearchConsoleMeta ?? db.analytics.googleSearchConsoleMeta).trim(),
      bingSearchConsoleMeta: (body.bingSearchConsoleMeta ?? db.analytics.bingSearchConsoleMeta).trim(),
      ga4MeasurementId: (body.ga4MeasurementId ?? db.analytics.ga4MeasurementId).trim(),
      metaPixelId: (body.metaPixelId ?? db.analytics.metaPixelId).trim(),
      tiktokPixelId: (body.tiktokPixelId ?? db.analytics.tiktokPixelId).trim(),
      googleAdsId: (body.googleAdsId ?? db.analytics.googleAdsId).trim()
    };
    saveDb(db);
    await logAdminAudit(req, "analytics.updated", "analytics", "primary", {
      before,
      after: db.analytics
    });
    res.json({ analytics: db.analytics });
  });
  app.put("/api/admin/referrals/rules", requireAdminWith2fa, async (req, res) => {
    const db = getDb();
    const body = req.body;
    const before = { ...db.referralRules };
    db.referralRules = {
      ...db.referralRules,
      ...body
    };
    saveDb(db);
    await logAdminAudit(req, "referral_rules.updated", "referral_rules", "primary", {
      before,
      after: db.referralRules
    });
    res.json({ referralRules: db.referralRules });
  });
  app.put("/api/admin/products/:sku", requireAdminWith2fa, async (req, res) => {
    const db = getDb();
    const prod = db.products.find((p) => p.sku === req.params.sku);
    if (!prod) {
      res.status(404).json({ error: "Product not found." });
      return;
    }
    const before = {
      name: prod.name,
      priceUsd: prod.priceUsd,
      priceGbp: prod.priceGbp,
      priceKes: prod.priceKes,
      salePriceUsd: prod.salePriceUsd,
      stockQty: prod.stockQty,
      isActive: prod.isActive
    };
    const body = req.body;
    const prevStock = prod.stockQty;
    Object.assign(prod, {
      ...body,
      sku: prod.sku,
      id: prod.id
    });
    saveDb(db);
    if (typeof body.stockQty === "number" && Number.isFinite(body.stockQty) && Math.floor(body.stockQty) !== prevStock || typeof body.lowStockThreshold === "number") {
      await setProductStockFromAdmin({
        sku: prod.sku,
        onHandQty: Math.max(0, Math.floor(prod.stockQty)),
        lowStockThreshold: typeof body.lowStockThreshold === "number" ? Math.max(0, Math.floor(body.lowStockThreshold)) : void 0,
        actor: req.auth?.email || "admin",
        note: `Updated via catalog editor (${prevStock} -> ${prod.stockQty}).`
      });
    }
    await logAdminAudit(req, "product.updated", "product", prod.sku, {
      before,
      after: {
        name: prod.name,
        priceUsd: prod.priceUsd,
        priceGbp: prod.priceGbp,
        priceKes: prod.priceKes,
        salePriceUsd: prod.salePriceUsd,
        stockQty: prod.stockQty,
        isActive: prod.isActive
      }
    });
    res.json({ product: prod });
  });
  app.post("/api/admin/products", requireAdminWith2fa, async (req, res) => {
    const db = getDb();
    const body = req.body;
    if (!body.sku?.trim() || !body.name?.trim() || !body.category?.trim() || !body.swapGroup?.trim()) {
      res.status(400).json({ error: "sku, name, category, and swapGroup are required." });
      return;
    }
    const cleanSku = body.sku.trim().toUpperCase();
    if (db.products.some((p) => p.sku === cleanSku)) {
      res.status(409).json({ error: "A product with that SKU already exists." });
      return;
    }
    const slug = `${cleanSku.toLowerCase()}-${body.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}`;
    const product = {
      id: cleanSku,
      sku: cleanSku,
      slug,
      name: body.name.trim(),
      brand: body.brand?.trim() || body.name.trim().split(" ")[0] || "Space",
      category: body.category.trim(),
      categorySlug: body.category.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      subcategory: body.subcategory?.trim() || body.category.trim(),
      swapGroup: body.swapGroup.trim(),
      builds: Array.isArray(body.builds) ? body.builds : [],
      isDefaultBuildItem: Boolean(body.isDefaultBuildItem),
      priceUsd: Number(body.priceUsd || 99),
      priceGbp: Number(body.priceGbp || Math.round(Number(body.priceUsd || 99) * 0.79 * 100) / 100),
      priceKes: Number(body.priceKes || Math.round(Number(body.priceUsd || 99) * 129)),
      salePriceUsd: typeof body.salePriceUsd === "number" ? body.salePriceUsd : void 0,
      saleBadgeText: body.saleBadgeText,
      stockQty: Number(body.stockQty ?? 10),
      relatedAddOnSkus: Array.isArray(body.relatedAddOnSkus) ? body.relatedAddOnSkus : [],
      keySpecs: Array.isArray(body.keySpecs) ? body.keySpecs : [],
      imageUrl: body.imageUrl?.trim() || void 0,
      isActive: body.isActive ?? true,
      seo: body.seo || {
        title: `${body.name.trim()} | ${db.storeProfile.storeName || "Online Store"}`,
        description: `${body.name.trim()} available at ${db.storeProfile.storeName || "Online Store"}.`,
        keywords: body.name.trim(),
        canonicalPath: `/products/${slug}`
      },
      geoSummary: body.geoSummary || `${body.name.trim()} in ${body.category.trim()}.`,
      aeoFaqs: Array.isArray(body.aeoFaqs) ? body.aeoFaqs : []
    };
    db.products.unshift(product);
    saveDb(db);
    await setProductStockFromAdmin({
      sku: product.sku,
      onHandQty: Math.max(0, Math.floor(product.stockQty)),
      lowStockThreshold: typeof body.lowStockThreshold === "number" ? Math.max(0, Math.floor(body.lowStockThreshold)) : 5,
      actor: req.auth?.email || "admin",
      note: "Initial stock set on SKU creation."
    });
    await logAdminAudit(req, "product.created", "product", product.sku, {
      after: {
        sku: product.sku,
        name: product.name,
        category: product.category,
        priceUsd: product.priceUsd,
        stockQty: product.stockQty,
        isActive: product.isActive
      }
    });
    res.status(201).json({ product });
  });
  app.put("/api/admin/builds/:slug", requireAdminWith2fa, async (req, res) => {
    const db = getDb();
    const build = db.builds.find((b) => b.slug === req.params.slug);
    if (!build) {
      res.status(404).json({ error: "Build not found." });
      return;
    }
    const before = {
      name: build.name,
      placementTier: build.placementTier,
      displayOrder: build.displayOrder,
      isActive: build.isActive,
      heroHeadline: build.heroHeadline
    };
    const body = req.body;
    Object.assign(build, {
      ...body,
      id: build.id,
      slug: build.slug
    });
    saveDb(db);
    await logAdminAudit(req, "build.updated", "build", build.slug, {
      before,
      after: {
        name: build.name,
        placementTier: build.placementTier,
        displayOrder: build.displayOrder,
        isActive: build.isActive,
        heroHeadline: build.heroHeadline
      }
    });
    res.json({ build });
  });
  app.post("/api/admin/builds", requireAdminWith2fa, async (req, res) => {
    const db = getDb();
    const body = req.body;
    if (!body.name?.trim() || !body.heroHeadline?.trim()) {
      res.status(400).json({ error: "Build name and heroHeadline are required." });
      return;
    }
    const rawSlug = (body.slug || body.name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    if (!rawSlug || db.builds.some((b) => b.slug === rawSlug)) {
      res.status(409).json({ error: "A custom build with that slug already exists." });
      return;
    }
    const defaultSlotProd = db.products.find((p) => p.isActive);
    const created = {
      id: `build-${rawSlug}`,
      slug: rawSlug,
      name: body.name.trim(),
      personaTag: body.personaTag?.trim() || "Custom Bundle",
      placementTier: body.placementTier === "secondary" ? "secondary" : "primary_hero",
      displayOrder: typeof body.displayOrder === "number" ? body.displayOrder : db.builds.length + 1,
      heroHeadline: body.heroHeadline.trim(),
      heroSubcopy: body.heroSubcopy?.trim() || "Curated modular setup with category-locked swaps and tiered savings.",
      highlightSpecs: Array.isArray(body.highlightSpecs) ? body.highlightSpecs : ["Modular Build", "Tier Savings"],
      heroImageKey: body.heroImageKey || "custom-bundle",
      isActive: body.isActive ?? true,
      slots: Array.isArray(body.slots) && body.slots.length > 0 ? body.slots : defaultSlotProd ? [
        {
          id: `${rawSlug}-slot-core`,
          roleLabel: "Core System",
          topologyZone: "compute",
          swapGroup: defaultSlotProd.swapGroup,
          allowedSwapGroups: [defaultSlotProd.swapGroup],
          defaultSku: defaultSlotProd.sku,
          allowMultiUnit: false,
          maxQty: 1,
          isRequired: true,
          displayOrder: 1
        }
      ] : [],
      discountTiers: [
        { id: "tier-50", minCompletionPercent: 50, discountPercent: 3, label: "Starter Stack (50%+)", isActive: true },
        { id: "tier-60", minCompletionPercent: 60, discountPercent: 5, label: "Pro Momentum (60%+)", isActive: true },
        { id: "tier-80", minCompletionPercent: 80, discountPercent: 7, label: "Studio Ready (80%+)", isActive: true },
        { id: "tier-100", minCompletionPercent: 100, discountPercent: 10, label: "Full Build Mastery (100%)", isActive: true }
      ],
      seo: {
        title: `${body.name.trim()} | ${db.storeProfile.storeName}`,
        description: body.heroSubcopy?.trim() || body.heroHeadline.trim(),
        keywords: body.name.trim(),
        canonicalPath: `/builds/${rawSlug}`
      },
      geoSummary: `${body.name.trim()}: ${body.heroHeadline.trim()}`,
      aeoFaqs: []
    };
    db.builds.push(created);
    saveDb(db);
    await logAdminAudit(req, "build.created", "build", created.slug, {
      after: {
        slug: created.slug,
        name: created.name,
        placementTier: created.placementTier,
        isActive: created.isActive
      }
    });
    res.status(201).json({ build: created });
  });
  app.post("/api/admin/categories/rename", requireAdminWith2fa, async (req, res) => {
    const db = getDb();
    const { oldSlug, newName } = req.body;
    if (!oldSlug?.trim() || !newName?.trim()) {
      res.status(400).json({ error: "oldSlug and newName are required." });
      return;
    }
    const newSlug = newName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    let updatedCount = 0;
    for (const prod of db.products) {
      if (prod.categorySlug === oldSlug.trim()) {
        prod.category = newName.trim();
        prod.categorySlug = newSlug;
        updatedCount += 1;
      }
    }
    saveDb(db);
    await logAdminAudit(req, "category.renamed", "category", oldSlug.trim(), {
      metadata: {
        oldSlug: oldSlug.trim(),
        newSlug,
        newName: newName.trim(),
        updatedCount
      }
    });
    res.json({ updatedCount, categories: getCategorySummaries(db) });
  });
  app.put("/api/admin/orders/:orderNumber", requireAdminWith2fa, async (req, res) => {
    const db = getDb();
    const order = await findOrderByNumber(String(req.params.orderNumber || ""));
    if (!order) {
      res.status(404).json({ error: "Order not found." });
      return;
    }
    const before = {
      status: order.status,
      fulfillmentStatus: getEffectiveFulfillmentStatus(order),
      paymentStatus: order.paymentStatus,
      carrierName: order.carrierName,
      trackingNumber: order.trackingNumber
    };
    const {
      status,
      fulfillmentStatus,
      paymentStatus,
      carrierName,
      trackingNumber,
      notifyCustomer,
      statusLabel,
      location,
      note
    } = req.body;
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const nextFulfillment = fulfillmentStatus || (status ? getEffectiveFulfillmentStatus({ status, fulfillmentStatus: void 0 }) : void 0);
    if (nextFulfillment) {
      order.fulfillmentStatus = nextFulfillment;
      order.status = toLegacyStatusFromFulfillment(nextFulfillment);
      if (nextFulfillment === "Shipped" && !order.dispatchedAt) {
        order.dispatchedAt = nowIso;
      }
      if (nextFulfillment === "Delivered" && !order.deliveredAt) {
        order.deliveredAt = nowIso;
      }
    } else if (status) {
      order.status = status;
    }
    if (paymentStatus) {
      order.paymentStatus = paymentStatus;
    }
    if (typeof carrierName === "string") {
      order.carrierName = carrierName.trim() || void 0;
    }
    if (typeof trackingNumber === "string") {
      order.trackingNumber = trackingNumber.trim() || void 0;
    }
    const movedToCancelled = nextFulfillment === "Cancelled" && before.fulfillmentStatus !== "Cancelled";
    if (movedToCancelled) {
      await withTransaction(async (tx) => {
        const target = await tx.findOrderByNumber(order.orderNumber);
        if (!target) return;
        if (target.stockState === "reserved") {
          await tx.releaseStockReservationsForOrder({
            orderNumber: target.orderNumber,
            reason: "order_cancelled",
            nowIso,
            actor: req.auth?.email || "admin",
            note: note?.trim() || "Cancelled by administrator."
          });
          order.stockState = "released";
        }
        await tx.voidPendingReferralsForOrder(target.orderNumber);
      });
    }
    if (statusLabel?.trim() || nextFulfillment && nextFulfillment !== before.fulfillmentStatus || note?.trim()) {
      order.trackingEvents.push({
        statusLabel: statusLabel?.trim() || `Order ${order.fulfillmentStatus || order.status}`,
        location: location?.trim() || `${db.storeProfile.city} Hub`,
        note: note?.trim() || (order.trackingNumber ? `Carrier: ${order.carrierName || "Assigned Courier"} \xB7 Tracking: ${order.trackingNumber}` : `Fulfillment status updated to ${order.fulfillmentStatus || order.status}`),
        timestamp: nowIso
      });
    }
    await updateOrder(order);
    const shouldNotify = notifyCustomer !== false;
    if (shouldNotify && nextFulfillment && nextFulfillment !== before.fulfillmentStatus) {
      if (nextFulfillment === "Shipped") {
        sendBrandedEmail(order.customerEmail, "order_dispatched", {
          order,
          carrierName: order.carrierName,
          trackingNumber: order.trackingNumber
        }).catch(() => {
        });
      } else if (nextFulfillment === "Delivered") {
        sendBrandedEmail(order.customerEmail, "order_delivered", { order }).catch(() => {
        });
      } else if (nextFulfillment === "Cancelled") {
        sendBrandedEmail(order.customerEmail, "order_cancelled", {
          order,
          reason: note?.trim() || void 0
        }).catch(() => {
        });
      }
    }
    const isRefund = paymentStatus === "refunded" && before.paymentStatus !== "refunded";
    await logAdminAudit(
      req,
      isRefund ? "order.refunded" : "order.updated",
      "order",
      order.orderNumber,
      {
        before,
        after: {
          status: order.status,
          fulfillmentStatus: order.fulfillmentStatus,
          paymentStatus: order.paymentStatus,
          carrierName: order.carrierName,
          trackingNumber: order.trackingNumber
        },
        metadata: note?.trim() ? { note: note.trim() } : void 0
      }
    );
    res.json({ order });
  });
  app.post("/api/admin/orders/:orderNumber/notes", requireAdminWith2fa, async (req, res) => {
    const order = await findOrderByNumber(String(req.params.orderNumber || ""));
    if (!order) {
      res.status(404).json({ error: "Order not found." });
      return;
    }
    const text = String(req.body?.text || "").trim();
    if (!text) {
      res.status(400).json({ error: "Internal note text is required." });
      return;
    }
    const entry = {
      id: `note-${crypto9.randomBytes(4).toString("hex")}`,
      author: req.auth?.email || "admin",
      text: text.slice(0, 1e3),
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    order.internalNotes = Array.isArray(order.internalNotes) ? [...order.internalNotes, entry] : [entry];
    await updateOrder(order);
    await logAdminAudit(req, "order.note_added", "order", order.orderNumber, {
      metadata: { noteId: entry.id }
    });
    res.status(201).json({ note: entry, order });
  });
  app.post("/api/admin/orders/:orderNumber/refund", requireAdminWith2fa, async (req, res) => {
    if (!paymentAdapter.supportsRefunds) {
      res.status(400).json({
        error: "Live refunds require PAYMENT_PROVIDER=stripe to be active."
      });
      return;
    }
    const order = await findOrderByNumber(String(req.params.orderNumber || ""));
    if (!order) {
      res.status(404).json({ error: "Order not found." });
      return;
    }
    if (order.paymentStatus !== "paid" && order.paymentStatus !== "partially_refunded") {
      res.status(409).json({
        error: `Only paid or partially refunded orders can be refunded (current status: ${order.paymentStatus || "unknown"}).`
      });
      return;
    }
    const body = req.body || {};
    const allowedReasons = /* @__PURE__ */ new Set(["duplicate", "fraudulent", "requested_by_customer"]);
    const cleanReason = body.reason && allowedReasons.has(body.reason) ? body.reason : "requested_by_customer";
    const headerIdem = String(req.headers["idempotency-key"] || "").trim();
    const idempotencyKey = (body.idempotencyKey || headerIdem || "").trim() || `refund-${order.orderNumber}-${body.amountMinor ?? body.amountDisplay ?? "full"}-${order.refundedAmountMinor ?? 0}`;
    let refundResult;
    try {
      refundResult = await paymentAdapter.createRefund({
        order,
        amountDisplay: typeof body.amountDisplay === "number" ? body.amountDisplay : void 0,
        amountMinor: typeof body.amountMinor === "number" ? body.amountMinor : void 0,
        reason: cleanReason,
        idempotencyKey
      });
    } catch (err) {
      if (err instanceof StripeValidationError) {
        res.status(400).json({ error: err.message });
        return;
      }
      res.status(502).json({ error: err.message || "Stripe refund request failed." });
      return;
    }
    const db = getDb();
    const before = {
      paymentStatus: order.paymentStatus,
      fulfillmentStatus: getEffectiveFulfillmentStatus(order),
      refundedAmountMinor: order.refundedAmountMinor ?? 0,
      refundedAmountDisplay: order.refundedAmountDisplay ?? 0
    };
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const shouldRestock = typeof body.restock === "boolean" ? body.restock : refundResult.isFullRefund;
    const updatedOrder = await withTransaction(async (tx) => {
      const target = await tx.findOrderByNumber(order.orderNumber);
      if (!target) throw new Error("NOT_FOUND");
      const refunds = Array.isArray(target.refunds) ? [...target.refunds] : [];
      if (!refunds.some((r) => r.id === refundResult.refundId)) {
        refunds.push({
          id: refundResult.refundId,
          amountDisplay: refundResult.amountDisplay,
          amountMinor: refundResult.amountMinor,
          currencyCode: refundResult.currencyCode,
          reason: cleanReason,
          status: refundResult.status,
          createdAt: nowIso
        });
        target.refunds = refunds;
        target.refundedAmountMinor = (target.refundedAmountMinor ?? 0) + refundResult.amountMinor;
        target.refundedAmountDisplay = minorUnitsToDisplay(
          target.refundedAmountMinor,
          target.currencyCode
        );
      }
      target.paymentStatus = refundResult.isFullRefund ? "refunded" : "partially_refunded";
      target.fulfillmentStatus = refundResult.isFullRefund ? "Refunded" : "Partially Refunded";
      target.trackingEvents.push({
        statusLabel: refundResult.isFullRefund ? "Full Refund Issued" : "Partial Refund Issued",
        location: `${db.storeProfile.city} Hub`,
        note: `Refund ${refundResult.refundId} for ${refundResult.amountDisplay} ${refundResult.currencyCode} (${cleanReason}).`,
        timestamp: nowIso
      });
      if (refundResult.isFullRefund) {
        await tx.voidPendingReferralsForOrder(target.orderNumber);
      }
      if (shouldRestock && target.stockState === "deducted") {
        await tx.restoreStockForOrder({
          orderNumber: target.orderNumber,
          items: target.itemsSummary.map((i) => ({ sku: i.sku, qty: i.qty, name: i.name })),
          reason: "refund_restored",
          nowIso,
          actor: req.auth?.email || "admin",
          note: `Inventory restored upon refund ${refundResult.refundId}.`
        });
        target.stockState = "restored";
      }
      await tx.updateOrder(target);
      return target;
    });
    sendBrandedEmail(updatedOrder.customerEmail, "refund_confirmation", {
      order: updatedOrder,
      refundAmountDisplay: refundResult.amountDisplay,
      refundId: refundResult.refundId,
      isFullRefund: refundResult.isFullRefund
    }).catch(() => {
    });
    await logAdminAudit(
      req,
      refundResult.isFullRefund ? "order.refunded" : "order.partially_refunded",
      "order",
      order.orderNumber,
      {
        before,
        after: {
          paymentStatus: updatedOrder.paymentStatus,
          fulfillmentStatus: updatedOrder.fulfillmentStatus,
          refundedAmountMinor: updatedOrder.refundedAmountMinor,
          refundedAmountDisplay: updatedOrder.refundedAmountDisplay,
          stockState: updatedOrder.stockState
        },
        metadata: {
          refundId: refundResult.refundId,
          amountMinor: refundResult.amountMinor,
          reason: cleanReason,
          restocked: shouldRestock,
          idempotencyKey
        }
      }
    );
    res.json({ order: updatedOrder, refund: refundResult });
  });
  app.get("/api/admin/payments/reconcile", requireAdmin, async (req, res) => {
    const page = req.query.page ? Number(req.query.page) : 1;
    const pageSize = Math.min(50, req.query.pageSize ? Number(req.query.pageSize) : 25);
    const ordersPage = await listOrders({ page, pageSize });
    if (!paymentAdapter.supportsReconciliation) {
      res.json({
        mode: paymentAdapter.mode,
        provider: paymentAdapter.providerId,
        summary: { checked: ordersPage.items.length, inSync: 0, mismatches: 0, errors: 0, demoSkipped: ordersPage.items.length },
        results: ordersPage.items.map((o) => ({
          orderNumber: o.orderNumber,
          localStatus: o.paymentStatus || "unknown",
          localAmountMinor: o.amountMinorExpected ?? null,
          currencyCode: o.currencyCode,
          state: "not_applicable_demo",
          issues: []
        }))
      });
      return;
    }
    const results = await Promise.all(
      ordersPage.items.map(async (order) => {
        if (order.paymentProvider === "manual_demo") {
          return {
            orderNumber: order.orderNumber,
            localStatus: order.paymentStatus || "manual_demo",
            localAmountMinor: order.amountMinorExpected ?? null,
            currencyCode: order.currencyCode,
            state: "not_applicable_demo",
            issues: []
          };
        }
        if (!order.paymentSessionId && !order.paymentIntentId && !order.paymentReference?.startsWith("pi_")) {
          return {
            orderNumber: order.orderNumber,
            localStatus: order.paymentStatus || "unknown",
            localAmountMinor: order.amountMinorExpected ?? null,
            currencyCode: order.currencyCode,
            state: "stripe_error",
            issues: ["No Stripe session or PaymentIntent reference stored on order."]
          };
        }
        try {
          const remote = await paymentAdapter.fetchPaymentState(order);
          const issues = [];
          const normalizedLocal = order.paymentStatus === "cancelled" ? "expired" : order.paymentStatus === "pending_payment" ? "unpaid" : order.paymentStatus || "unknown";
          const normalizedRemote = remote.paymentStatus === "processing" ? "unpaid" : remote.paymentStatus;
          if (normalizedLocal !== normalizedRemote) {
            issues.push(`Status differs: local="${order.paymentStatus}" vs stripe="${remote.paymentStatus}"`);
          }
          if (typeof remote.amountTotalMinor === "number" && typeof order.amountMinorExpected === "number" && remote.amountTotalMinor !== order.amountMinorExpected) {
            issues.push(
              `Amount differs: local=${order.amountMinorExpected} vs stripe=${remote.amountTotalMinor} minor units`
            );
          }
          if (typeof remote.amountRefundedMinor === "number" && remote.amountRefundedMinor !== (order.refundedAmountMinor ?? 0)) {
            issues.push(
              `Refund total differs: local=${order.refundedAmountMinor ?? 0} vs stripe=${remote.amountRefundedMinor} minor units`
            );
          }
          if (remote.currencyCode && remote.currencyCode.toUpperCase() !== order.currencyCode.toUpperCase()) {
            issues.push(`Currency differs: local=${order.currencyCode} vs stripe=${remote.currencyCode}`);
          }
          return {
            orderNumber: order.orderNumber,
            localStatus: order.paymentStatus || "unknown",
            remoteStatus: remote.paymentStatus,
            localAmountMinor: order.amountMinorExpected ?? null,
            remoteAmountMinor: remote.amountTotalMinor ?? null,
            localRefundedMinor: order.refundedAmountMinor ?? 0,
            remoteRefundedMinor: remote.amountRefundedMinor ?? 0,
            currencyCode: order.currencyCode,
            state: issues.length === 0 ? "in_sync" : "mismatch",
            issues
          };
        } catch (err) {
          return {
            orderNumber: order.orderNumber,
            localStatus: order.paymentStatus || "unknown",
            localAmountMinor: order.amountMinorExpected ?? null,
            currencyCode: order.currencyCode,
            state: "stripe_error",
            issues: [err.message || "Unable to fetch payment state from Stripe."]
          };
        }
      })
    );
    const summary = {
      checked: results.length,
      inSync: results.filter((r) => r.state === "in_sync").length,
      mismatches: results.filter((r) => r.state === "mismatch").length,
      errors: results.filter((r) => r.state === "stripe_error").length,
      demoSkipped: results.filter((r) => r.state === "not_applicable_demo").length
    };
    res.json({ mode: paymentAdapter.mode, provider: paymentAdapter.providerId, summary, results });
  });
  app.post("/api/admin/payments/reconcile/:orderNumber/sync", requireAdminWith2fa, async (req, res) => {
    if (!paymentAdapter.supportsReconciliation) {
      res.status(400).json({ error: "Stripe reconciliation sync requires PAYMENT_PROVIDER=stripe." });
      return;
    }
    const order = await findOrderByNumber(String(req.params.orderNumber || ""));
    if (!order) {
      res.status(404).json({ error: "Order not found." });
      return;
    }
    let remote;
    try {
      remote = await paymentAdapter.fetchPaymentState(order);
    } catch (err) {
      res.status(502).json({ error: err.message || "Unable to reach Stripe." });
      return;
    }
    if (remote.paymentStatus === "paid" || remote.paymentStatus === "partially_refunded") {
      const check = verifyPaymentMatchesOrder(
        {
          orderNumber: order.orderNumber,
          currencyCode: remote.currencyCode,
          amountTotalMinor: remote.amountTotalMinor
        },
        order
      );
      if (!check.ok) {
        order.paymentMismatchNote = check.reason;
        await updateOrder(order);
        res.status(422).json({ error: check.reason, order });
        return;
      }
    }
    const before = {
      paymentStatus: order.paymentStatus,
      refundedAmountMinor: order.refundedAmountMinor ?? 0
    };
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    if (remote.paymentIntentId) order.paymentIntentId = remote.paymentIntentId;
    if (typeof remote.amountRefundedMinor === "number") {
      order.refundedAmountMinor = remote.amountRefundedMinor;
      order.refundedAmountDisplay = minorUnitsToDisplay(remote.amountRefundedMinor, order.currencyCode);
    }
    if (remote.paymentStatus === "paid") {
      order.paymentStatus = "paid";
      order.paidAmountMinor = remote.amountTotalMinor ?? order.paidAmountMinor;
      order.paidCurrencyCode = remote.currencyCode ?? order.paidCurrencyCode;
      order.paymentSettledAt = order.paymentSettledAt || nowIso;
      if (order.status === "Pending Payment") order.status = "Confirmed";
    } else if (remote.paymentStatus === "partially_refunded" || remote.paymentStatus === "refunded" || remote.paymentStatus === "disputed") {
      order.paymentStatus = remote.paymentStatus;
    } else if (remote.paymentStatus === "expired") {
      order.paymentStatus = "cancelled";
    } else if (remote.paymentStatus === "failed") {
      order.paymentStatus = "failed";
    } else if (remote.paymentStatus === "processing" || remote.paymentStatus === "unpaid") {
      order.paymentStatus = "pending_payment";
    }
    order.trackingEvents.push({
      statusLabel: "Reconciled with Stripe",
      location: `${getDb().storeProfile.city} Hub`,
      note: `Admin synced payment status from Stripe (${remote.paymentStatus}).`,
      timestamp: nowIso
    });
    await updateOrder(order);
    await logAdminAudit(req, "payment.reconciled", "order", order.orderNumber, {
      before,
      after: {
        paymentStatus: order.paymentStatus,
        refundedAmountMinor: order.refundedAmountMinor ?? 0
      },
      metadata: { remoteStatus: remote.paymentStatus }
    });
    res.json({ order, remote });
  });
  app.get("/api/admin/webhooks", requireAdmin, async (req, res) => {
    const page = req.query.page ? Number(req.query.page) : 1;
    const pageSize = req.query.pageSize ? Number(req.query.pageSize) : 50;
    const result = await listWebhookEvents({ page, pageSize });
    res.json(result);
  });
  app.post("/api/admin/promotions", requireAdminWith2fa, async (req, res) => {
    const db = getDb();
    const { code, title, discountPercent, minSpendUsd, expiresAt } = req.body;
    if (!code?.trim() || !title?.trim() || typeof discountPercent !== "number") {
      res.status(400).json({ error: "code, title, and discountPercent are required." });
      return;
    }
    const cleanCode = code.trim().toUpperCase();
    const existingIdx = db.promotions.findIndex((p) => p.code.toUpperCase() === cleanCode);
    const entry = {
      code: cleanCode,
      title: title.trim(),
      discountPercent: Math.max(1, Math.min(75, discountPercent)),
      minSpendUsd: Math.max(0, Number(minSpendUsd || 0)),
      expiresAt: expiresAt?.trim() || "2027-12-31"
    };
    if (existingIdx >= 0) {
      db.promotions[existingIdx] = entry;
    } else {
      db.promotions.unshift(entry);
    }
    saveDb(db);
    await logAdminAudit(req, "promotion.upserted", "promotion", cleanCode, { after: entry });
    res.status(201).json({ promotions: db.promotions });
  });
  app.delete("/api/admin/promotions/:code", requireAdminWith2fa, async (req, res) => {
    const db = getDb();
    const cleanCode = String(req.params.code || "").trim().toUpperCase();
    db.promotions = db.promotions.filter((p) => p.code.toUpperCase() !== cleanCode);
    saveDb(db);
    await logAdminAudit(req, "promotion.deleted", "promotion", cleanCode);
    res.json({ promotions: db.promotions });
  });
  app.put("/api/admin/referrals/ledger/:id", requireAdminWith2fa, async (req, res) => {
    const entry = await findReferralLedgerEntryById(String(req.params.id || ""));
    if (!entry) {
      res.status(404).json({ error: "Referral ledger entry not found." });
      return;
    }
    const { status } = req.body;
    if (!status) {
      res.status(400).json({ error: "status is required." });
      return;
    }
    const before = { status: entry.status };
    entry.status = status;
    await updateReferralLedgerEntry(entry);
    await logAdminAudit(req, "referral_ledger.updated", "referral_ledger", entry.id, {
      before,
      after: { status: entry.status },
      metadata: { orderNumber: entry.orderNumber, commissionUsd: entry.commissionUsd }
    });
    res.json({ entry });
  });
  registerMediaRoutes(app, { requireAdmin, requireAdminWith2fa });
  registerCsvRoutes(app, { requireAdmin, requireAdminWith2fa });
  registerSetupRoutes(app, { requireAdmin, requireAdminWith2fa, env, emailAdapter });
  registerDiagnosticsRoutes(app, { requireAdmin, requireAdminWith2fa, env, emailAdapter });
  app.use("/api/{*splat}", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
  });
  if (options.enableSsrHtml) {
    const templateCandidates = [
      options.htmlTemplatePath,
      path5.resolve(process.cwd(), "api/ssr-template.html"),
      path5.resolve(process.cwd(), "dist/index.html"),
      path5.resolve(process.cwd(), "index.html")
    ].filter((p) => Boolean(p));
    app.get("/{*splat}", async (req, res, next) => {
      if (req.path.startsWith("/api/") || req.path.startsWith("/assets/")) {
        next();
        return;
      }
      const templatePath = templateCandidates.find((p) => fs4.existsSync(p));
      if (!templatePath) {
        res.status(404).send("Storefront HTML template not found.");
        return;
      }
      const template = fs4.readFileSync(templatePath, "utf-8");
      const inventoryMap = req.path.startsWith("/products/") ? await getInventoryOverlay().catch(() => void 0) : void 0;
      const { html, status } = applySsrHeadToHtmlWithStatus(template, req, getDb(), inventoryMap);
      res.status(status).set({ "Content-Type": "text/html; charset=utf-8" }).end(html);
    });
  }
  app.use((err, req, res, _next) => {
    if (err instanceof ConcurrencyConflictError) {
      res.status(409).json({ error: err.message });
      return;
    }
    console.error("[SpaceBuilds:server] Unhandled request error:", err);
    if (res.headersSent) return;
    if (req.path.startsWith("/api/")) {
      res.status(500).json({ error: "An unexpected server error occurred." });
      return;
    }
    res.status(503).set({ "Content-Type": "text/html; charset=utf-8" }).end(renderMaintenanceHtml({ mode: env.appMode }));
  });
  return app;
}

// server/vercel-entry.ts
var cachedApp = null;
var initPromise = null;
async function getInitializedApp() {
  if (cachedApp) return cachedApp;
  if (!initPromise) {
    initPromise = (async () => {
      await initStoreRepository();
      cachedApp = createApiApp({ enableSsrHtml: true });
      return cachedApp;
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}
function getRequestPath(req) {
  return (req.url || "/").split("?")[0];
}
function wantsHtmlResponse(req) {
  const url = getRequestPath(req);
  if (url.startsWith("/api/") || url === "/sitemap.xml" || url === "/robots.txt" || url === "/llms.txt" || url === "/.well-known/ard.json") {
    return false;
  }
  const accept = String(req.headers.accept || "");
  return accept.includes("text/html") || !accept.includes("application/json");
}
async function handler(req, res) {
  try {
    const app = await getInitializedApp();
    app(req, res);
  } catch (err) {
    console.error("[SpaceBuilds:vercel] Initialization error:", err);
    if (res.headersSent) return;
    const mode = inferSafeAppMode();
    const isConfigError = err instanceof EnvironmentConfigError;
    const reqPath = getRequestPath(req);
    res.statusCode = 503;
    if (reqPath === "/api/health") {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(
        JSON.stringify(
          buildHealthPayload({
            mode,
            database: "error",
            payments: inferPaymentHealthOnError(),
            ready: false
          })
        )
      );
      return;
    }
    if (wantsHtmlResponse(req)) {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(
        renderMaintenanceHtml({
          mode,
          ...isConfigError && mode !== "production" ? {
            title: "Storefront setup incomplete",
            subtitle: "Required environment configuration is missing or invalid. Check the server logs for full details, update your project environment variables, and redeploy."
          } : {}
        })
      );
      return;
    }
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(
      JSON.stringify({
        error: isConfigError && mode !== "production" ? "Storefront environment configuration is incomplete. Check server logs for details." : "Storefront is temporarily unavailable. Please try again shortly."
      })
    );
  }
}
export {
  handler as default
};
