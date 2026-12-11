// server/app.ts
import crypto2 from "node:crypto";
import express from "express";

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

// server/store.ts
import fs from "node:fs";
import path from "node:path";

// server/security.ts
import crypto from "node:crypto";
var EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString("hex");
function getSessionSecret() {
  return process.env.SESSION_SECRET || EPHEMERAL_SESSION_SECRET;
}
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
function signSessionToken(payload, ttlSeconds = 60 * 60 * 24 * 7) {
  const fullPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1e3) + ttlSeconds
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", getSessionSecret()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}
function verifySessionToken(token) {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac("sha256", getSessionSecret()).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1e3)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
var HEX_REGEX = /^#[0-9A-Fa-f]{6}$/;
function isValidHex(hex) {
  return HEX_REGEX.test(hex.trim());
}
function relativeLuminance(hex) {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const toLinear = (c) => c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}
function pickAccessibleForeground(bgHex) {
  const lum = relativeLuminance(bgHex);
  const whiteContrast = (1 + 0.05) / (lum + 0.05);
  const darkContrast = (lum + 0.05) / (0.015 + 0.05);
  return whiteContrast >= darkContrast ? "#FFFFFF" : "#0F172A";
}
function buildValidatedColorScheme(input) {
  const primaryHex = isValidHex(input.primaryHex) ? input.primaryHex.trim().toUpperCase() : "#0284C7";
  const accentHex = isValidHex(input.accentHex) ? input.accentHex.trim().toUpperCase() : "#0EA5E9";
  const surfaceTintHex = isValidHex(input.surfaceTintHex) ? input.surfaceTintHex.trim().toUpperCase() : "#F0F9FF";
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
        error: `${label} must be a valid 6-digit hex code (for example #0284C7).`
      };
    }
  }
  return { valid: true };
}
function signPasswordResetToken(email, ttlSeconds = 900) {
  const payload = {
    purpose: "password_reset",
    email: email.trim().toLowerCase(),
    exp: Math.floor(Date.now() / 1e3) + ttlSeconds
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", getSessionSecret()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}
function verifyPasswordResetToken(token, expectedEmail) {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac("sha256", getSessionSecret()).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (parsed.purpose !== "password_reset") return false;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1e3)) return false;
    return parsed.email === expectedEmail.trim().toLowerCase();
  } catch {
    return false;
  }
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
      "image_url": "/assets/products/sb-sys-001.png"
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
      "image_url": "/assets/products/sb-sys-002.avif"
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
      "image_url": "/assets/products/sb-sys-006.png"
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
      "image_url": "/assets/products/sb-sys-009.avif"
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
      "image_url": "/assets/products/sb-sys-010.avif"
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
      "image_url": "/assets/products/sb-gpu-001.jpg"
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
      "image_url": "/assets/products/sb-ram-001.avif"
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
      "image_url": "/assets/products/sb-mon-001.jpg"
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
      "image_url": "/assets/products/sb-mon-003.avif"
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
      "image_url": "/assets/products/sb-mon-004.jpg"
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
      "image_url": "/assets/products/sb-mon-005.png"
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
      "image_url": "/assets/products/sb-mon-006.jpg"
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
      "image_url": "/assets/products/sb-mon-008.jpg"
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
      "image_url": "/assets/products/sb-mon-007.jpg"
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
      "image_url": "/assets/products/sb-aud-002.avif"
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
      "image_url": "/assets/products/sb-aud-003.avif"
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
      "image_url": "/assets/products/sb-aud-004.avif"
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
      "image_url": "/assets/products/sb-con-002.avif"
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
      "image_url": "/assets/products/sb-con-003.avif"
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
      "image_url": "/assets/products/sb-mob-006.jpg"
    }
  ]
};

// server/store.ts
var CURRENT_CATALOG_SEED_VERSION = 2;
var IS_SERVERLESS = Boolean(
  process.env.VERCEL || process.env.VERCEL_ENV || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.NOW_REGION
);
var BUNDLED_DATA_DIR = path.resolve(process.cwd(), "data");
var BUNDLED_DB_PATH = path.join(BUNDLED_DATA_DIR, "space-builds-db.json");
var RUNTIME_DATA_DIR = IS_SERVERLESS ? "/tmp" : BUNDLED_DATA_DIR;
var RUNTIME_DB_PATH = path.join(RUNTIME_DATA_DIR, "space-builds-db.json");
var SEED_PATH = path.resolve(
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
  if (fs.existsSync(SEED_PATH)) {
    const rawJson = fs.readFileSync(SEED_PATH, "utf-8");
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
      heroStyle: "Split hero with featured build spotlight + quick persona tabs & instant Launch Build CTAs",
      bestFit: "Default Space Builds flagship look\u2014balanced for conversion, speed, and technical credibility",
      isDefault: true,
      isActive: true
    },
    {
      themeKey: "studio-minimalist",
      displayName: "Studio Minimalist",
      visualCharacter: "Bright daylight alabaster surfaces, generous whitespace, editorial typography, hairline dividers",
      heroStyle: "Clean horizontal hero showcase with card-based persona selectors and calm spec summaries",
      bestFit: "Shoppers preferring an Apple/studio-like hardware storefront feel",
      isDefault: false,
      isActive: false
    },
    {
      themeKey: "esports-rig-lab",
      displayName: "Esports & Rig Lab",
      visualCharacter: "High-energy dark mode, crisp angled structure, bold performance/VRAM/FPS callouts",
      heroStyle: "High-impact dark hero spotlighting Gamer Setup, AI Workforce, and Content Creator builds",
      bestFit: "Gaming-heavy or performance-enthusiast storefronts",
      isDefault: false,
      isActive: false
    },
    {
      themeKey: "modular-blueprint",
      displayName: "Modular Grid / Blueprint",
      visualCharacter: "Technical schematic aesthetic with structured modular tiles, clear slot numbering, and spec blocks",
      heroStyle: "Bento-style hero tiles mapping directly to each build configurator",
      bestFit: "Power users, developers, and multi-monitor/component shoppers",
      isDefault: false,
      isActive: false
    },
    {
      themeKey: "warm-creator",
      displayName: "Warm Creator & Workspace",
      visualCharacter: "Warm neutral tones, inviting desk-setup framing, soft elevation cards",
      heroStyle: "Lifestyle-led hero pairing desks, lighting, audio, and displays with direct build entry",
      bestFit: "Content creators, graphic designers, and home-office-focused stores",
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
    primaryHex: "#0284C7",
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
    referralLedger
  };
}
var cachedDb = null;
function getDb() {
  if (cachedDb) return cachedDb;
  const candidatePaths = Array.from(/* @__PURE__ */ new Set([RUNTIME_DB_PATH, BUNDLED_DB_PATH]));
  try {
    const existingPath = candidatePaths.find((p) => fs.existsSync(p));
    if (existingPath) {
      const raw = fs.readFileSync(existingPath, "utf-8");
      const parsed = JSON.parse(raw);
      if (!parsed.storeProfile.discountPrecedence) {
        parsed.storeProfile.discountPrecedence = "stack_both";
      }
      if (!Array.isArray(parsed.referralLedger)) {
        parsed.referralLedger = [];
      }
      if (!Array.isArray(parsed.promotions)) {
        parsed.promotions = [];
      }
      const hasLegacyFictionalCatalog = (parsed.catalogSeedVersion ?? 1) < CURRENT_CATALOG_SEED_VERSION || (parsed.products || []).some(
        (p) => p.name.startsWith("Aether AI Pro") || p.name.startsWith("DevCore Pro") || p.name.startsWith("DeskLine 14")
      );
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
        const upgradedOrders = (parsed.orders || []).map((order) => ({
          ...order,
          itemsSummary: order.itemsSummary.map((line) => {
            const matched = freshProductBySku.get(line.sku);
            return matched ? { ...line, name: matched.name } : line;
          })
        }));
        parsed.catalogSeedVersion = CURRENT_CATALOG_SEED_VERSION;
        parsed.products = [...fresh.products, ...customOwnerProducts];
        parsed.builds = [...upgradedBuilds, ...customOwnerBuilds];
        parsed.orders = upgradedOrders;
        saveDb(parsed);
        return parsed;
      }
      let repairedNumericSpecs = false;
      for (const prod of parsed.products || []) {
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
              repairedNumericSpecs = true;
            } else {
              stitched.push(cur);
            }
          }
          prod.keySpecs = stitched;
        }
      }
      if (!Array.isArray(parsed.savedBuilds)) {
        parsed.savedBuilds = [];
      }
      const existingSavedIds = new Set(parsed.savedBuilds.map((sb) => sb.id));
      let updatedCommunitySeeds = false;
      const freshCommunitySeeds = createInitialSeedDatabase().savedBuilds;
      for (const seedSb of freshCommunitySeeds) {
        if (!existingSavedIds.has(seedSb.id) && seedSb.id.startsWith("saved-comm-")) {
          parsed.savedBuilds.push(seedSb);
          updatedCommunitySeeds = true;
        }
      }
      const alexSaved = parsed.savedBuilds.find((sb) => sb.id === "saved-alex-studio");
      if (alexSaved && typeof alexSaved.isPublic !== "boolean") {
        alexSaved.isPublic = true;
        alexSaved.authorDisplayName = alexSaved.authorDisplayName || "Alex R.";
        alexSaved.notes = alexSaved.notes || "Calibrated dual 27-inch BenQ 4K workflow + Wacom Cintiq 16 for brand and packaging sprints.";
        alexSaved.cloneCount = typeof alexSaved.cloneCount === "number" ? alexSaved.cloneCount : 19;
        updatedCommunitySeeds = true;
      }
      if (!Array.isArray(parsed.storefrontFaqs)) {
        parsed.storefrontFaqs = DEFAULT_STOREFRONT_FAQS.map((faq) => ({ ...faq }));
        updatedCommunitySeeds = true;
      }
      if (repairedNumericSpecs || updatedCommunitySeeds) {
        saveDb(parsed);
      }
      cachedDb = parsed;
      return cachedDb;
    }
  } catch (err) {
    console.warn("Reinitializing Space Builds DB from canonical seed due to read error:", err);
  }
  const initial = createInitialSeedDatabase();
  saveDb(initial);
  return initial;
}
function saveDb(db) {
  cachedDb = db;
  try {
    if (!fs.existsSync(RUNTIME_DATA_DIR)) {
      fs.mkdirSync(RUNTIME_DATA_DIR, { recursive: true });
    }
    const tmpPath = `${RUNTIME_DB_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), "utf-8");
    fs.renameSync(tmpPath, RUNTIME_DB_PATH);
  } catch (err) {
    console.warn("Space Builds DB disk persistence skipped (read-only runtime):", err);
  }
}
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
function activateTheme(db, themeKey) {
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
function getCurrencyConfig(db, code) {
  const normalized = (code || db.storeProfile.baseCurrency || "USD").toUpperCase();
  return db.currencies.find((c) => c.code === normalized && c.isActive) || db.currencies.find((c) => c.code === "USD") || db.currencies[0];
}

// server/pricing.ts
function roundMoney(value, currencyCode) {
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
  base = roundMoney(base, currency.code);
  effective = roundMoney(effective, currency.code);
  const saleSavings = roundMoney(Math.max(0, base - effective), currency.code);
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
    const lineBase = roundMoney(base * qty, currency.code);
    const lineSaleSavings = roundMoney(saleSavings * qty, currency.code);
    const lineNet = roundMoney(effective * qty, currency.code);
    totalSubtotal = roundMoney(totalSubtotal + lineBase, currency.code);
    totalStorefrontSavings = roundMoney(totalStorefrontSavings + lineSaleSavings, currency.code);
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
      const lineBase = roundMoney(base * qty, currency.code);
      const lineSaleSavings = roundMoney(saleSavings * qty, currency.code);
      const lineNet = roundMoney(effective * qty, currency.code);
      buildBaseTotal = roundMoney(buildBaseTotal + lineBase, currency.code);
      buildSaleSavings = roundMoney(buildSaleSavings + lineSaleSavings, currency.code);
      buildAfterSaleTotal = roundMoney(buildAfterSaleTotal + lineNet, currency.code);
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
      const lineBase = roundMoney(base * qty, currency.code);
      const lineSaleSavings = roundMoney(saleSavings * qty, currency.code);
      const lineNet = roundMoney(effective * qty, currency.code);
      buildBaseTotal = roundMoney(buildBaseTotal + lineBase, currency.code);
      buildSaleSavings = roundMoney(buildSaleSavings + lineSaleSavings, currency.code);
      buildAfterSaleTotal = roundMoney(buildAfterSaleTotal + lineNet, currency.code);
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
      const tierOnBase = roundMoney(buildBaseTotal * (appliedTierPercent / 100), currency.code);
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
      buildTierDiscount = roundMoney(
        buildAfterSaleTotal * (appliedTierPercent / 100),
        currency.code
      );
    }
    const buildNetTotal = roundMoney(
      Math.max(0, buildBaseTotal - effectiveBuildSaleSavings - buildTierDiscount),
      currency.code
    );
    totalSubtotal = roundMoney(totalSubtotal + buildBaseTotal, currency.code);
    totalStorefrontSavings = roundMoney(totalStorefrontSavings + effectiveBuildSaleSavings, currency.code);
    totalBuildTierDiscount = roundMoney(totalBuildTierDiscount + buildTierDiscount, currency.code);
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
  const netBeforePromo = roundMoney(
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
      const minSpendDisplay = roundMoney(
        promo.minSpendUsd * currency.exchangeRateFromUsd,
        currency.code
      );
      if (netBeforePromo >= minSpendDisplay) {
        promoDiscountDisplay = roundMoney(
          netBeforePromo * (promo.discountPercent / 100),
          currency.code
        );
        appliedPromoCode = promo.code;
      } else {
        promoError = `Promo "${promo.code}" requires a minimum spend of ${currency.symbol}${minSpendDisplay.toLocaleString()}.`;
      }
    }
  }
  const grandTotalDisplay = roundMoney(
    Math.max(0, netBeforePromo - promoDiscountDisplay),
    currency.code
  );
  const totalSavingsDisplay = roundMoney(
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
    grandTotalDisplay,
    totalSavingsDisplay
  };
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
  const activeBuilds = builds.filter((b) => b.isActive);
  for (const build of activeBuilds) {
    counts[build.slug] = MONTHLY_BASELINE_BY_SLUG[build.slug] ?? 12;
  }
  const cutoffMs = nowMs - THIRTY_DAYS_MS;
  for (const order of orders) {
    if (order.status === "Cancelled") continue;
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
  const publicBuilds = db.savedBuilds.filter((sb) => {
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

// server/seo.ts
function getBaseUrl(req) {
  if (process.env.APP_URL) {
    return process.env.APP_URL.replace(/\/+$/, "");
  }
  const proto = req.headers["x-forwarded-proto"]?.split(",")[0] || req.protocol || "http";
  const host = req.headers["x-forwarded-host"]?.split(",")[0] || req.get("host") || "localhost:3000";
  return `${proto}://${host}`;
}
function buildSitemapXml(req, db) {
  const baseUrl = getBaseUrl(req);
  const categories = getCategorySummaries(db);
  const urls = [
    `${baseUrl}/`,
    `${baseUrl}/shop`,
    `${baseUrl}/community`,
    ...categories.map((c) => `${baseUrl}/categories/${c.slug}`),
    ...db.builds.filter((b) => b.isActive).map((b) => `${baseUrl}/builds/${b.slug}`),
    ...db.products.filter((p) => p.isActive).map((p) => `${baseUrl}/products/${p.slug}`),
    ...db.legalDocuments.map((l) => `${baseUrl}/policies/${l.slug}`)
  ];
  const items = urls.map((u) => `  <url><loc>${escapeHtml(u)}</loc><changefreq>weekly</changefreq></url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${items}
</urlset>`;
}
function buildRobotsTxt(req) {
  const baseUrl = getBaseUrl(req);
  return `User-agent: *
Allow: /
Disallow: /admin
Disallow: /api/admin

Sitemap: ${baseUrl}/sitemap.xml
`;
}

// server/app.ts
function extractBearerToken(req) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) return void 0;
  return header.slice(7).trim();
}
function requireCustomer(req, res, next) {
  const payload = verifySessionToken(extractBearerToken(req));
  if (!payload || payload.role !== "customer") {
    res.status(401).json({ error: "Customer authentication required." });
    return;
  }
  req.auth = payload;
  next();
}
function requireAdmin(req, res, next) {
  const payload = verifySessionToken(extractBearerToken(req));
  if (!payload || payload.role !== "admin") {
    res.status(401).json({ error: "Admin authentication required." });
    return;
  }
  req.auth = payload;
  next();
}
function timingSafeStringMatch(a, b) {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto2.timingSafeEqual(bufA, bufB);
}
function createApiApp() {
  const app = express();
  app.use((req, _res, next) => {
    if (req.body !== void 0 && typeof req.body === "object" && !("_body" in req)) {
      req._body = true;
    }
    next();
  });
  app.use(express.json({ limit: "1mb" }));
  getDb();
  app.get("/sitemap.xml", (req, res) => {
    const db = getDb();
    res.type("application/xml").send(buildSitemapXml(req, db));
  });
  app.get("/robots.txt", (req, res) => {
    res.type("text/plain").send(buildRobotsTxt(req));
  });
  app.get("/api/storefront/bootstrap", (_req, res) => {
    const db = getDb();
    const activeTheme = getActiveTheme(db);
    const confirmedSocials = db.socialAccounts.filter((s) => s.isConfirmed && s.handleOrUrl.trim().length > 0).sort((a, b) => a.displayOrder - b.displayOrder).map((s) => ({
      ...s,
      handleOrUrl: sanitizeExternalUrl(s.handleOrUrl, s.platform)
    })).filter((s) => s.handleOrUrl.length > 0);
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
      storefrontFaqs: sortActiveStorefrontFaqs(db.storefrontFaqs || [])
    });
  });
  app.get("/api/storefront/home", (_req, res) => {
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
    const monthlyOrdersByBuild = computeMonthlyBuildCounts(db.builds, db.orders);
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
  app.get("/api/catalog/products", (req, res) => {
    const db = getDb();
    const category = String(req.query.category || "").trim().toLowerCase();
    const subcategory = String(req.query.subcategory || "").trim().toLowerCase();
    const search = String(req.query.search || "").trim().toLowerCase();
    const swapGroup = String(req.query.swapGroup || "").trim().toLowerCase();
    const buildName = String(req.query.build || "").trim().toLowerCase();
    const brand = String(req.query.brand || "").trim().toLowerCase();
    const spec = String(req.query.spec || "").trim().toLowerCase();
    const dealsOnly = req.query.deals === "true";
    const inStockOnly = req.query.inStock === "true";
    const minPriceUsd = req.query.minPriceUsd ? Number(req.query.minPriceUsd) : void 0;
    const maxPriceUsd = req.query.maxPriceUsd ? Number(req.query.maxPriceUsd) : void 0;
    const activeProducts = db.products.filter((p) => p.isActive);
    const brands = Array.from(new Set(activeProducts.map((p) => p.brand).filter(Boolean))).sort();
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
    if (brand) {
      items = items.filter((p) => p.brand.toLowerCase() === brand);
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
    if (search) {
      items = items.filter(
        (p) => p.name.toLowerCase().includes(search) || p.brand.toLowerCase().includes(search) || p.sku.toLowerCase().includes(search) || p.category.toLowerCase().includes(search) || p.subcategory.toLowerCase().includes(search) || p.keySpecs.some((s) => s.toLowerCase().includes(search))
      );
    }
    res.json({
      products: items,
      categories: getCategorySummaries(db),
      brands,
      specFacets
    });
  });
  app.get("/api/catalog/products/:slugOrSku", (req, res) => {
    const db = getDb();
    const key = req.params.slugOrSku;
    const product = db.products.find(
      (p) => p.isActive && (p.slug === key || p.sku.toLowerCase() === key.toLowerCase())
    );
    if (!product) {
      res.status(404).json({ error: "Product not found." });
      return;
    }
    const bySku = new Map(db.products.filter((p) => p.isActive).map((p) => [p.sku, p]));
    let relatedProducts = product.relatedAddOnSkus.map((sku) => bySku.get(sku)).filter((p) => Boolean(p && p.sku !== product.sku));
    if (relatedProducts.length === 0) {
      relatedProducts = db.products.filter((p) => p.isActive && p.sku !== product.sku && p.categorySlug !== product.categorySlug).slice(0, 4);
    }
    res.json({ product, relatedProducts });
  });
  app.get("/api/builds/:slug", (req, res) => {
    const db = getDb();
    const build = db.builds.find((b) => b.slug === req.params.slug && b.isActive);
    if (!build) {
      res.status(404).json({ error: "Custom build not found." });
      return;
    }
    const bySku = new Map(db.products.filter((p) => p.isActive).map((p) => [p.sku, p]));
    const swapPools = {};
    const slotDefaults = {};
    for (const slot of build.slots) {
      swapPools[slot.id] = getAllowedSwapProductsForSlot(db, build, slot.id);
      slotDefaults[slot.id] = bySku.get(slot.defaultSku) || swapPools[slot.id][0];
    }
    const allowedGroupSet = new Set(build.slots.flatMap((s) => s.allowedSwapGroups));
    const extraCandidates = db.products.filter(
      (p) => p.isActive && (allowedGroupSet.has(p.swapGroup) || p.builds.includes(build.name))
    );
    const monthlyOrdersByBuild = computeMonthlyBuildCounts(db.builds, db.orders);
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
  app.post("/api/cart/quote", (req, res) => {
    const db = getDb();
    const body = req.body;
    const quote = calculateCartQuote(db, body);
    res.json(quote);
  });
  app.post("/api/builds/save", (req, res) => {
    const db = getDb();
    const payload = verifySessionToken(extractBearerToken(req));
    const customer = payload?.role === "customer" ? db.customers.find((c) => c.id === payload.sub) : void 0;
    const body = req.body;
    if (!body.buildSlug || !body.customName?.trim()) {
      res.status(400).json({ error: "buildSlug and customName are required." });
      return;
    }
    const shareToken = crypto2.randomBytes(6).toString("hex");
    const isPublic = Boolean(body.isPublic);
    const saved = {
      id: `saved-${crypto2.randomBytes(4).toString("hex")}`,
      customerId: payload?.role === "customer" ? payload.sub : void 0,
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
    db.savedBuilds.unshift(saved);
    saveDb(db);
    res.status(201).json({ savedBuild: saved });
  });
  app.get("/api/builds/shared/:token", (req, res) => {
    const db = getDb();
    const found = db.savedBuilds.find((s) => s.shareToken === req.params.token);
    if (!found) {
      res.status(404).json({ error: "Saved build not found." });
      return;
    }
    res.json({ savedBuild: found });
  });
  app.get("/api/community/builds", (req, res) => {
    const db = getDb();
    const buildSlug = String(req.query.build || "").trim() || void 0;
    const currency = String(req.query.currency || "USD").trim().toUpperCase() || "USD";
    const communityBuilds = buildCommunityBuildSummaries(db, { buildSlug, currency });
    const monthlyOrdersByBuild = computeMonthlyBuildCounts(db.builds, db.orders);
    res.json({ communityBuilds, monthlyOrdersByBuild });
  });
  app.post("/api/community/builds/:id/clone", (req, res) => {
    const db = getDb();
    const found = db.savedBuilds.find(
      (s) => s.isPublic && (s.id === req.params.id || s.shareToken === req.params.id)
    );
    if (!found) {
      res.status(404).json({ error: "Public community build not found." });
      return;
    }
    found.cloneCount = (found.cloneCount ?? 0) + 1;
    saveDb(db);
    res.json({ savedBuild: found });
  });
  app.post("/api/orders/checkout", (req, res) => {
    const db = getDb();
    const auth = verifySessionToken(extractBearerToken(req));
    const body = req.body;
    if (!body.customerEmail?.trim() || !body.customerName?.trim() || !body.shippingAddress?.trim()) {
      res.status(400).json({ error: "Customer name, email, and shipping address are required." });
      return;
    }
    const quote = calculateCartQuote(db, body.quoteInput);
    const totalLinesCount = quote.standaloneLines.length + quote.buildResults.reduce((sum, b) => sum + b.lines.length, 0);
    if (totalLinesCount === 0) {
      res.status(400).json({ error: "Your cart is empty." });
      return;
    }
    const itemsSummary = [
      ...quote.standaloneLines.map((l) => ({
        sku: l.sku,
        name: l.name,
        qty: l.qty,
        unitDisplay: l.unitDisplay
      })),
      ...quote.buildResults.flatMap(
        (b) => b.lines.map((l) => ({
          sku: l.sku,
          name: l.name,
          qty: l.qty,
          buildName: b.customName || b.buildName,
          unitDisplay: l.unitDisplay
        }))
      )
    ];
    const orderNumber = `SB-${(/* @__PURE__ */ new Date()).getFullYear()}-${Math.floor(1e3 + Math.random() * 9e3)}`;
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const cleanReferralCode = (body.referralCodeUsed || "").trim().toUpperCase();
    let attributedReferrerId;
    if (cleanReferralCode && db.referralRules.isEnabled) {
      const referrer = db.customers.find((c) => c.referralCode.toUpperCase() === cleanReferralCode);
      if (referrer && referrer.email.toLowerCase() !== body.customerEmail.trim().toLowerCase() && referrer.id !== auth?.sub) {
        attributedReferrerId = referrer.id;
      }
    }
    const order = {
      orderNumber,
      customerId: auth?.role === "customer" ? auth.sub : void 0,
      customerEmail: body.customerEmail.trim(),
      customerName: body.customerName.trim(),
      shippingAddress: body.shippingAddress.trim(),
      currencyCode: quote.currency.code,
      subtotalDisplay: quote.subtotalDisplay,
      storefrontSaleSavingsDisplay: quote.storefrontSaleSavingsDisplay,
      buildTierDiscountDisplay: quote.buildTierDiscountDisplay,
      promoDiscountDisplay: quote.promoDiscountDisplay,
      grandTotalDisplay: quote.grandTotalDisplay,
      status: "Confirmed",
      referralCodeUsed: attributedReferrerId ? cleanReferralCode : void 0,
      buildSlugs: Array.from(new Set(quote.buildResults.map((b) => b.buildSlug))),
      itemsSummary,
      trackingEvents: [
        {
          statusLabel: "Order Confirmed",
          location: `${db.storeProfile.city} Hub`,
          note: "Order received and queued for fulfillment",
          timestamp: nowIso
        }
      ],
      createdAt: nowIso
    };
    db.orders.unshift(order);
    if (attributedReferrerId) {
      const rate = quote.currency.exchangeRateFromUsd || 1;
      const orderUsd = Math.round(quote.grandTotalDisplay / rate * 100) / 100;
      const eligible = db.referralRules.eligibleScope !== "custom_builds_only" || quote.buildResults.length > 0;
      if (eligible) {
        let commissionUsd = 0;
        if (db.referralRules.commissionModel === "flat") {
          commissionUsd = db.referralRules.flatBonusUsd;
        } else if (db.referralRules.commissionModel === "tiered_order_value") {
          const multiplier = orderUsd >= 2e3 ? 1.5 : 1;
          commissionUsd = Math.round(orderUsd * (db.referralRules.baseRatePercent * multiplier / 100) * 100) / 100;
        } else {
          commissionUsd = Math.round(orderUsd * (db.referralRules.baseRatePercent / 100) * 100) / 100;
        }
        db.referralLedger.unshift({
          id: `ref-${crypto2.randomBytes(4).toString("hex")}`,
          referrerCustomerId: attributedReferrerId,
          orderNumber,
          orderTotalUsd: orderUsd,
          commissionUsd,
          status: "pending_hold",
          createdAt: nowIso
        });
      }
    }
    saveDb(db);
    res.status(201).json({ order, quote });
  });
  app.get("/api/orders/track/:orderNumber", (req, res) => {
    const db = getDb();
    const email = String(req.query.email || "").trim().toLowerCase();
    const order = db.orders.find(
      (o) => o.orderNumber.toLowerCase() === req.params.orderNumber.toLowerCase()
    );
    if (!order) {
      res.status(404).json({ error: "Order not found." });
      return;
    }
    if (email && order.customerEmail.toLowerCase() !== email) {
      res.status(403).json({ error: "Email does not match order record." });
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
  app.post("/api/auth/register", (req, res) => {
    const db = getDb();
    const { email, password, fullName, referralCode } = req.body;
    if (!email?.trim() || !password || password.length < 6 || !fullName?.trim()) {
      res.status(400).json({ error: "Full name, valid email, and password (6+ chars) are required." });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (db.customers.some((c) => c.email.toLowerCase() === cleanEmail)) {
      res.status(409).json({ error: "An account with this email already exists." });
      return;
    }
    const referrer = referralCode ? db.customers.find((c) => c.referralCode.toUpperCase() === referralCode.trim().toUpperCase()) : void 0;
    const newCustomer = {
      id: `cust-${crypto2.randomBytes(5).toString("hex")}`,
      email: cleanEmail,
      passwordHash: hashPassword(password),
      fullName: fullName.trim(),
      referralCode: `${fullName.trim().split(" ")[0].toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6) || "SPACE"}-${crypto2.randomBytes(2).toString("hex").toUpperCase()}`,
      referredByCustomerId: referrer?.id,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    db.customers.push(newCustomer);
    saveDb(db);
    const token = signSessionToken({ sub: newCustomer.id, role: "customer", email: newCustomer.email });
    res.status(201).json({
      token,
      customer: {
        id: newCustomer.id,
        email: newCustomer.email,
        fullName: newCustomer.fullName,
        referralCode: newCustomer.referralCode,
        createdAt: newCustomer.createdAt
      }
    });
  });
  app.post("/api/auth/login", (req, res) => {
    const db = getDb();
    const { email, password } = req.body;
    if (!email || !password) {
      res.status(400).json({ error: "Email and password are required." });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    const customer = db.customers.find((c) => c.email.toLowerCase() === cleanEmail);
    if (!customer || !verifyPassword(password, customer.passwordHash)) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }
    const token = signSessionToken({ sub: customer.id, role: "customer", email: customer.email });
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
  app.post("/api/auth/forgot", (req, res) => {
    const db = getDb();
    const { email } = req.body;
    if (!email?.trim()) {
      res.status(400).json({ error: "Account email is required." });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    const customer = db.customers.find((c) => c.email.toLowerCase() === cleanEmail);
    if (!customer) {
      res.status(404).json({ error: "No customer account was found for that email address." });
      return;
    }
    const resetToken = signPasswordResetToken(cleanEmail);
    res.json({
      ok: true,
      message: "Verification code generated. Enter a new password to complete recovery.",
      resetToken
    });
  });
  app.post("/api/auth/reset", (req, res) => {
    const db = getDb();
    const { email, resetToken, newPassword } = req.body;
    if (!email?.trim() || !resetToken?.trim() || !newPassword || newPassword.length < 6) {
      res.status(400).json({ error: "Email, recovery code, and a new password (6+ chars) are required." });
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    if (!verifyPasswordResetToken(resetToken.trim(), cleanEmail)) {
      res.status(401).json({ error: "Invalid or expired password recovery code." });
      return;
    }
    const customer = db.customers.find((c) => c.email.toLowerCase() === cleanEmail);
    if (!customer) {
      res.status(404).json({ error: "Customer account not found." });
      return;
    }
    customer.passwordHash = hashPassword(newPassword);
    saveDb(db);
    const token = signSessionToken({ sub: customer.id, role: "customer", email: customer.email });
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
  app.get("/api/account/me", requireCustomer, (req, res) => {
    const db = getDb();
    const customer = db.customers.find((c) => c.id === req.auth.sub);
    if (!customer) {
      res.status(404).json({ error: "Customer not found." });
      return;
    }
    const orders = db.orders.filter(
      (o) => o.customerId === customer.id || o.customerEmail.toLowerCase() === customer.email.toLowerCase()
    );
    const savedBuilds = db.savedBuilds.filter((b) => b.customerId === customer.id);
    const referrals = db.referralLedger.filter((r) => r.referrerCustomerId === customer.id);
    const insights = {
      totalOrders: orders.length,
      totalSavedBuilds: savedBuilds.length,
      totalBundleSavings: Math.round(
        orders.reduce((sum, o) => sum + o.buildTierDiscountDisplay + o.storefrontSaleSavingsDisplay, 0) * 100
      ) / 100,
      totalReferralEarningsUsd: Math.round(
        referrals.reduce((sum, r) => sum + r.commissionUsd, 0) * 100
      ) / 100
    };
    res.json({
      customer: {
        id: customer.id,
        email: customer.email,
        fullName: customer.fullName,
        referralCode: customer.referralCode,
        createdAt: customer.createdAt
      },
      orders,
      savedBuilds,
      promotions: db.promotions,
      referrals,
      referralRules: db.referralRules,
      insights
    });
  });
  app.patch("/api/account/builds/:id", requireCustomer, (req, res) => {
    const db = getDb();
    const saved = db.savedBuilds.find(
      (b) => b.id === req.params.id && b.customerId === req.auth.sub
    );
    if (!saved) {
      res.status(404).json({ error: "Saved build not found." });
      return;
    }
    const customer = db.customers.find((c) => c.id === req.auth.sub);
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
    saveDb(db);
    res.json({ savedBuild: saved, appliedAction, targetSlotLabel });
  });
  app.delete("/api/account/builds/:id", requireCustomer, (req, res) => {
    const db = getDb();
    const idx = db.savedBuilds.findIndex(
      (b) => b.id === req.params.id && b.customerId === req.auth.sub
    );
    if (idx === -1) {
      res.status(404).json({ error: "Saved build not found." });
      return;
    }
    db.savedBuilds.splice(idx, 1);
    saveDb(db);
    res.json({ deleted: true });
  });
  app.get("/api/admin/auth/status", (_req, res) => {
    const db = getDb();
    const usesEnvPasscode = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    const needsClaim = !usesEnvPasscode && !db.adminCredentialHash;
    res.json({ needsClaim, usesEnvPasscode });
  });
  app.post("/api/admin/auth/claim", (req, res) => {
    const db = getDb();
    const usesEnvPasscode = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    if (usesEnvPasscode || db.adminCredentialHash) {
      res.status(403).json({ error: "Admin access is already configured." });
      return;
    }
    const { passcode } = req.body;
    if (!passcode || passcode.length < 8) {
      res.status(400).json({ error: "Choose an admin password of at least 8 characters." });
      return;
    }
    db.adminCredentialHash = hashPassword(passcode);
    saveDb(db);
    const token = signSessionToken({ sub: "admin-owner", role: "admin", email: "admin@spacebuilds" });
    res.status(201).json({ token });
  });
  app.post("/api/admin/auth/login", (req, res) => {
    const db = getDb();
    const { passcode } = req.body;
    if (!passcode) {
      res.status(400).json({ error: "Admin passcode is required." });
      return;
    }
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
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
    const token = signSessionToken({ sub: "admin-owner", role: "admin", email: "admin@spacebuilds" });
    res.json({ token });
  });
  app.get("/api/admin/overview", requireAdmin, (_req, res) => {
    const db = getDb();
    res.json({
      storeProfile: db.storeProfile,
      themes: db.themes,
      brandColors: db.brandColors,
      currencies: db.currencies,
      socialAccounts: db.socialAccounts,
      legalDocuments: db.legalDocuments,
      analytics: db.analytics,
      referralRules: db.referralRules,
      referralLedger: db.referralLedger,
      adminGuide: db.adminGuide,
      storefrontFaqs: (db.storefrontFaqs || []).slice().sort((a, b) => a.displayOrder - b.displayOrder),
      products: db.products,
      builds: db.builds,
      orders: db.orders,
      promotions: db.promotions
    });
  });
  app.post("/api/admin/themes/activate", requireAdmin, (req, res) => {
    const db = getDb();
    const { themeKey } = req.body;
    if (!themeKey) {
      res.status(400).json({ error: "themeKey is required." });
      return;
    }
    try {
      const activeTheme = activateTheme(db, themeKey);
      res.json({ activeTheme, themes: db.themes });
    } catch (err) {
      res.status(404).json({ error: err.message });
    }
  });
  app.put("/api/admin/appearance/colors", requireAdmin, (req, res) => {
    const db = getDb();
    const { primaryHex, accentHex, surfaceTintHex } = req.body;
    const check = validateBrandColorInputs({ primaryHex, accentHex, surfaceTintHex });
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }
    db.brandColors = buildValidatedColorScheme({
      primaryHex: primaryHex || db.brandColors.primaryHex,
      accentHex: accentHex || db.brandColors.accentHex,
      surfaceTintHex: surfaceTintHex || db.brandColors.surfaceTintHex
    });
    saveDb(db);
    res.json({ brandColors: db.brandColors });
  });
  app.put("/api/admin/store-profile", requireAdmin, (req, res) => {
    const db = getDb();
    const body = req.body;
    db.storeProfile = {
      ...db.storeProfile,
      ...body,
      storeName: (body.storeName ?? db.storeProfile.storeName).trim() || "Space Builds"
    };
    saveDb(db);
    res.json({ storeProfile: db.storeProfile });
  });
  app.put("/api/admin/currencies", requireAdmin, (req, res) => {
    const db = getDb();
    const { currencies } = req.body;
    if (!Array.isArray(currencies)) {
      res.status(400).json({ error: "currencies array is required." });
      return;
    }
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
    res.json({ currencies: db.currencies });
  });
  app.put("/api/admin/socials", requireAdmin, (req, res) => {
    const db = getDb();
    const { socialAccounts } = req.body;
    if (!Array.isArray(socialAccounts)) {
      res.status(400).json({ error: "socialAccounts array is required." });
      return;
    }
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
    res.json({ socialAccounts: db.socialAccounts });
  });
  app.put("/api/admin/legal/:slug", requireAdmin, (req, res) => {
    const db = getDb();
    const doc = db.legalDocuments.find((d) => d.slug === req.params.slug);
    if (!doc) {
      res.status(404).json({ error: "Legal document not found." });
      return;
    }
    const { title, content, isFinalized } = req.body;
    if (title) doc.title = title.trim();
    if (typeof content === "string") doc.content = content;
    if (typeof isFinalized === "boolean") doc.isFinalized = isFinalized;
    doc.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    saveDb(db);
    res.json({ policy: doc });
  });
  app.post("/api/admin/faqs", requireAdmin, (req, res) => {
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
      id: `faq-${crypto2.randomBytes(4).toString("hex")}`,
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
    res.status(201).json({ faq: item, storefrontFaqs: db.storefrontFaqs });
  });
  app.put("/api/admin/faqs/:id", requireAdmin, (req, res) => {
    const db = getDb();
    const faq = (db.storefrontFaqs || []).find((f) => f.id === req.params.id);
    if (!faq) {
      res.status(404).json({ error: "Storefront FAQ item not found." });
      return;
    }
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
    res.json({ faq, storefrontFaqs: db.storefrontFaqs });
  });
  app.delete("/api/admin/faqs/:id", requireAdmin, (req, res) => {
    const db = getDb();
    const before = (db.storefrontFaqs || []).length;
    db.storefrontFaqs = (db.storefrontFaqs || []).filter((f) => f.id !== req.params.id);
    if (db.storefrontFaqs.length === before) {
      res.status(404).json({ error: "Storefront FAQ item not found." });
      return;
    }
    saveDb(db);
    res.json({ deleted: true, storefrontFaqs: db.storefrontFaqs });
  });
  app.put("/api/admin/analytics", requireAdmin, (req, res) => {
    const db = getDb();
    const body = req.body;
    db.analytics = {
      googleSearchConsoleMeta: (body.googleSearchConsoleMeta ?? db.analytics.googleSearchConsoleMeta).trim(),
      bingSearchConsoleMeta: (body.bingSearchConsoleMeta ?? db.analytics.bingSearchConsoleMeta).trim(),
      ga4MeasurementId: (body.ga4MeasurementId ?? db.analytics.ga4MeasurementId).trim(),
      metaPixelId: (body.metaPixelId ?? db.analytics.metaPixelId).trim(),
      tiktokPixelId: (body.tiktokPixelId ?? db.analytics.tiktokPixelId).trim(),
      googleAdsId: (body.googleAdsId ?? db.analytics.googleAdsId).trim()
    };
    saveDb(db);
    res.json({ analytics: db.analytics });
  });
  app.put("/api/admin/referrals/rules", requireAdmin, (req, res) => {
    const db = getDb();
    const body = req.body;
    db.referralRules = {
      ...db.referralRules,
      ...body
    };
    saveDb(db);
    res.json({ referralRules: db.referralRules });
  });
  app.put("/api/admin/products/:sku", requireAdmin, (req, res) => {
    const db = getDb();
    const prod = db.products.find((p) => p.sku === req.params.sku);
    if (!prod) {
      res.status(404).json({ error: "Product not found." });
      return;
    }
    const body = req.body;
    Object.assign(prod, {
      ...body,
      sku: prod.sku,
      id: prod.id
    });
    saveDb(db);
    res.json({ product: prod });
  });
  app.post("/api/admin/products", requireAdmin, (req, res) => {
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
        title: `${body.name.trim()} | Space Builds`,
        description: `${body.name.trim()} available at Space Builds.`,
        keywords: body.name.trim(),
        canonicalPath: `/products/${slug}`
      },
      geoSummary: body.geoSummary || `${body.name.trim()} in ${body.category.trim()}.`,
      aeoFaqs: Array.isArray(body.aeoFaqs) ? body.aeoFaqs : []
    };
    db.products.unshift(product);
    saveDb(db);
    res.status(201).json({ product });
  });
  app.put("/api/admin/builds/:slug", requireAdmin, (req, res) => {
    const db = getDb();
    const build = db.builds.find((b) => b.slug === req.params.slug);
    if (!build) {
      res.status(404).json({ error: "Build not found." });
      return;
    }
    const body = req.body;
    Object.assign(build, {
      ...body,
      id: build.id,
      slug: build.slug
    });
    saveDb(db);
    res.json({ build });
  });
  app.post("/api/admin/builds", requireAdmin, (req, res) => {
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
      personaTag: body.personaTag?.trim() || "Custom Workstation Bundle",
      placementTier: body.placementTier === "secondary" ? "secondary" : "primary_hero",
      displayOrder: typeof body.displayOrder === "number" ? body.displayOrder : db.builds.length + 1,
      heroHeadline: body.heroHeadline.trim(),
      heroSubcopy: body.heroSubcopy?.trim() || "Curated modular setup with category-locked swaps and tiered savings.",
      highlightSpecs: Array.isArray(body.highlightSpecs) ? body.highlightSpecs : ["Modular Build", "Tier Savings"],
      heroImageKey: body.heroImageKey || "ai-workforce",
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
    res.status(201).json({ build: created });
  });
  app.post("/api/admin/categories/rename", requireAdmin, (req, res) => {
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
    res.json({ updatedCount, categories: getCategorySummaries(db) });
  });
  app.put("/api/admin/orders/:orderNumber", requireAdmin, (req, res) => {
    const db = getDb();
    const orderParam = String(req.params.orderNumber || "").toLowerCase();
    const order = db.orders.find((o) => o.orderNumber.toLowerCase() === orderParam);
    if (!order) {
      res.status(404).json({ error: "Order not found." });
      return;
    }
    const { status, statusLabel, location, note } = req.body;
    if (status) {
      order.status = status;
    }
    if (statusLabel?.trim()) {
      order.trackingEvents.push({
        statusLabel: statusLabel.trim(),
        location: location?.trim() || `${db.storeProfile.city} Hub`,
        note: note?.trim() || `Status updated to ${status || order.status}`,
        timestamp: (/* @__PURE__ */ new Date()).toISOString()
      });
    }
    saveDb(db);
    res.json({ order });
  });
  app.post("/api/admin/promotions", requireAdmin, (req, res) => {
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
    res.status(201).json({ promotions: db.promotions });
  });
  app.delete("/api/admin/promotions/:code", requireAdmin, (req, res) => {
    const db = getDb();
    const cleanCode = String(req.params.code || "").trim().toUpperCase();
    db.promotions = db.promotions.filter((p) => p.code.toUpperCase() !== cleanCode);
    saveDb(db);
    res.json({ promotions: db.promotions });
  });
  app.put("/api/admin/referrals/ledger/:id", requireAdmin, (req, res) => {
    const db = getDb();
    const entry = db.referralLedger.find((r) => r.id === req.params.id);
    if (!entry) {
      res.status(404).json({ error: "Referral ledger entry not found." });
      return;
    }
    const { status } = req.body;
    if (!status) {
      res.status(400).json({ error: "status is required." });
      return;
    }
    entry.status = status;
    saveDb(db);
    res.json({ entry });
  });
  app.use("/api/{*splat}", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
  });
  return app;
}

// server/vercel-entry.ts
var cachedApp = null;
function getApp() {
  if (!cachedApp) {
    cachedApp = createApiApp();
  }
  return cachedApp;
}
function handler(req, res) {
  try {
    const app = getApp();
    app(req, res);
  } catch (err) {
    console.error("Vercel API handler error:", err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(
        JSON.stringify({
          error: "Storefront API initialization failed.",
          detail: err instanceof Error ? err.message : String(err)
        })
      );
    }
  }
}
export {
  handler as default
};
