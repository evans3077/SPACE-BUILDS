# Backend Architecture & Data Specification — Space Builds (`backend.md`)

> **Documentation Rule:** This document defines the backend architecture, 100% server-driven data schema, business logic engines, API contracts, security guardrails, and integration boundaries in Markdown only. No application code belongs here.

---

## 1. Backend Architecture Philosophy

Space Builds uses a **100% server-driven, data-authoritative** backend so commercial template buyers can control every catalog item, custom build, discount tier, design theme, store profile detail, currency, legal policy, and referral rule from the database without editing source files.

### Core Architectural Principles
1. **Zero Hardcoded Storefront Data:** All builds, slots, swap pools, categories, themes, brand hex colors, store contacts, social handles, currencies, legal text, and analytics IDs reside in persistent backend storage.
2. **Server-Authoritative Pricing & Integrity:** The client never dictates final prices, bundle discounts, category-swap validity, or referral commissions. Every cart quote, swap, and checkout calculation is verified server-side.
3. **Fast SSR Payload Delivery (90%+ PageSpeed Support):** Public read endpoints provide pre-joined, cache-friendly payloads for Home, Catalog, Product Detail, and Custom Builds so server rendering produces complete HTML + SEO/GEO/AEO metadata with minimal TTFB.
4. **Template Portability & Clean Adapter Boundaries:** Payment gateways and shipping carriers sit behind clean service interfaces so template buyers can attach regional providers (e.g., Stripe, PayPal, M-Pesa, Paystack, or local couriers) without modifying core storefront logic.

### Recommended Reference Stack
- **Application Runtime & API:** Next.js (App Router) + TypeScript (server actions/route handlers running in standalone Node.js).
- **Database & ORM:** PostgreSQL + Drizzle ORM (relational integrity for strict swap locks, atomic single-active theme switching, integer minor-unit pricing, and auditable referral/order ledgers).
- **Auth & Payment Adapters:** DB-backed HTTP-only session auth (`customer` / `admin` RBAC) with pluggable payment adapters (**Stripe** for `USD`/`GBP`, **Paystack / M-Pesa** for `KES`, plus **PayPal**).

---

## 2. Core Data Model (Schema Specification)

### A. Catalog & Related-Item Graph
- **`Category`**
  - Attributes: `id`, `parentId` (supports 7 top-level categories + subcategories), `slug`, `name`, `description`, `displayOrder`, `isActive`, `seoTitle`, `seoDescription`.
- **`Product`**
  - Attributes: `id`, `sku`, `slug`, `name`, `brand`, `categoryId`, `basePriceMinor` (integer minor units in merchant base currency to prevent rounding drift), `salePriceMinor` (optional storefront sale price), `saleBadgeText`, `stockQuantity`, `specs` (structured hardware attributes: VRAM, RAM, CPU, refresh rate, color gamut, ports, etc.), `mediaAssets` (optimized image URLs + alt text + explicit dimensions), `isActive`, `seoMeta`, `geoSummary`, `aeoFaqs`.
- **`ProductRelation` (Cross-Sell / Related Add-Ons)**
  - Attributes: `id`, `sourceProductId`, `relatedProductId`, `relationType` (`accessory`, `companion`, `upgrade`), `displayOrder`.
  - Purpose: Powers the mandatory Related Add-Ons shelf on every standalone product listing (e.g., pairing a laptop with a 3-screen laptop extender, mouse, bag, and stylus pen).

### B. Custom Builds, Strict Swap Pools & Tiered Bundle Discounts
- **`CustomBuild`**
  - Attributes: `id`, `slug`, `title`, `personaSummary`, `placementTier` (`primary_hero` | `secondary`), `displayOrder`, `heroHeadline`, `heroSubcopy`, `heroSpecHighlights`, `topologyLayoutType`, `isActive`, `seoMeta` (title, description, canonical, OG tags), `geoSummary` (AI-citation-ready rationale & spec comparisons), `aeoFaqs` (Q&A pairs for `FAQPage` schema).
  - Initial Seeded Structure: 6 `primary_hero` builds (*AI Workforce, Developer's Dream, Home Office Setup, Gamer Setup, Graphic Designer, Content Creator*) + 1 `secondary` build (*Mobile & Phone Ecosystem*).
- **`BuildSlot`**
  - Attributes: `id`, `buildId`, `roleLabel` (e.g., *Core Workstation*, *Primary Monitor*, *Webcam & Video*), `topologyZone` (`compute`, `display`, `input`, `studio`, `power`), `allowedCategoryIds` (strict category constraint), `defaultProductId`, `isRequired`, `allowMultiUnit` (enables `x2`, `x3` monitors/accessories), `minQty`, `maxQty`, `allowExtraItemsInCategory`, `displayOrder`.
- **`BuildSlotSwapOption`**
  - Attributes: `id`, `slotId`, `productId`, `isRecommended`, `displayOrder`.
  - Integrity Invariant: Every `productId` linked here **must** belong to `slot.allowedCategoryIds` (preventing cross-category swaps such as a keyboard inside a desktop slot).
- **`BuildDiscountTier`**
  - Attributes: `id`, `buildId`, `minCompletionPercent` (or `minItemCount`, e.g., `50%`, `60%`, `80%`, `100%`), `discountPercent` (e.g., `3%`, `5%`, `7%`, `10%`), `tierLabel`, `isActive`.
  - Separation Invariant: Stored and evaluated independently from `Product.salePriceMinor`.
- **`SavedBuild` (Customer Ownership & Anti-Abandonment)**
  - Attributes: `id`, `customerId` (nullable for guest drafts), `guestSessionToken`, `buildId`, `customName` (e.g., *"My 3-Screen Design Studio"*), `configurationSnapshot` (selected slot items, quantities, extra items), `shareToken`, `updatedAt`.

### C. Commercial Template Engine, Store Identity & Localization
- **`ThemeConfig`**
  - Attributes: `id`, `themeKey` (`orbital-command` | `studio-minimalist` | `esports-rig-lab` | `modular-blueprint` | `warm-creator` | `mobile-express`), `displayName`, `isDefault`, `isActive`, `updatedAt`.
  - Lifecycle Invariant: `orbital-command` has `isDefault = true` and `isActive = true` initially. Activating any theme runs an atomic update setting `isActive = false` on all other themes and `isActive = true` on the chosen theme.
- **`BrandColorScheme`**
  - Attributes: `id`, `primaryHex`, `accentHex`, `surfaceTintHex`, `computedOnPrimaryHex`, `computedOnAccentHex`, `updatedAt`.
  - Validation Invariant: Rejects invalid hex strings (`^#[0-9A-Fa-f]{6}$`) and auto-computes WCAG AA contrast foreground hex values.
- **`StoreProfile` (Separate from the 6 Design Themes)**
  - Attributes: `id`, `storeName`, `tagline`, `aboutStoreText`, `country`, `city`, `physicalAddress`, `supportEmail`, `supportPhone`, `baseCurrencyCode`, `updatedAt`.
- **`CurrencyConfig`**
  - Attributes: `code` (`USD`, `GBP`, `KES`, etc.), `symbol`, `exchangeRateFromBase`, `decimalPlaces`, `regionCountryCodes`, `isAutoDetectEnabled`, `isActive`.
- **`SocialAccount` (Conditional Footer)**
  - Attributes: `id`, `platform` (`tiktok`, `instagram`, `facebook`, `youtube`, `x`, `linkedin`, `other`), `handleOrUrl`, `isConfirmed`, `displayOrder`.
  - Visibility Invariant: Public storefront endpoints return **only** entries where `isConfirmed = true` and `handleOrUrl` is non-empty (0 confirmed = empty list = 0 footer icons rendered).
- **`LegalDocument`**
  - Attributes: `slug` (`return-policy` | `privacy-policy` | `terms`), `title`, `contentMarkdown`, `isCustomizedByAdmin`, `updatedAt`.
- **`AnalyticsIntegration`**
  - Attributes: `id`, `googleSearchConsoleMeta`, `bingSearchConsoleMeta`, `ga4MeasurementId`, `metaPixelId`, `tiktokPixelId`, `googleAdsId`, `updatedAt`.
- **`AdminGuideArticle`**
  - Attributes: `id`, `slug`, `category`, `title`, `contentMarkdown`, `relatedAdminRoute`, `displayOrder`.

### D. Customers, Orders, Promos & Open-Book Referral Engine
- **`Customer`**
  - Attributes: `id`, `email`, `passwordHash`, `fullName`, `phone`, `referralCode` (unique shareable code), `referredByCustomerId`, `preferredCurrency`, `createdAt`.
- **`CustomerPromotion`**
  - Attributes: `id`, `customerId` (nullable for targeted groups), `promoCode`, `discountType` (`percentage` | `fixed`), `discountValue`, `minSpendMinor`, `expiresAt`, `usageCount`, `maxUses`, `isActive`.
- **`ReferralRuleConfig` (Open-Book Commission Framework)**
  - Attributes: `id`, `isEnabled`, `commissionModel` (`percentage` | `flat` | `tiered_order_value` | `tiered_referral_volume`), `rulesPayload` (flexible JSON rules set by template buyer/admin), `eligibleScope` (`all_orders` | `custom_builds_only` | `first_referred_order_only`), `attributionWindowDays`, `returnHoldDays`, `minPayoutMinor`, `updatedAt`.
- **`ReferralLedger`**
  - Attributes: `id`, `referrerCustomerId`, `referredCustomerId`, `orderId`, `eligibleSubtotalMinor`, `commissionMinor`, `currencyCode`, `status` (`pending_hold` | `approved` | `paid` | `voided`), `createdAt`.
- **`Order`, `OrderItem` & `OrderTrackingEvent`**
  - `Order`: `id`, `orderNumber`, `customerId`, `currencyCode`, `exchangeRateSnapshot`, `itemsSubtotalMinor`, `storefrontSaleSavingsMinor`, `buildTierDiscountMinor`, `promoDiscountMinor`, `grandTotalMinor`, `status` (`pending`, `paid`, `processing`, `shipped`, `delivered`, `cancelled`, `returned`), `referralCodeUsed`, `createdAt`.
  - `OrderItem`: `id`, `orderId`, `productId`, `savedBuildGroupId` (links standalone vs. build items, including added extra monitors), `buildSlotId`, `quantity`, `unitPriceMinor`, `storefrontDiscountMinor`, `buildTierDiscountMinor`.
  - `OrderTrackingEvent`: `id`, `orderId`, `statusLabel`, `location`, `carrierName`, `trackingNumber`, `note`, `timestamp`.

---

## 3. Core Backend Engines & Validation Rules

### 1. Strict Category-Matched Swap Engine
- **Rule:** When a shopper requests to swap slot `S` from product `A` to product `B`:
  1. Verify `B` is active and in stock (or allow backorder if configured).
  2. Verify `B.categoryId` matches `S.allowedCategoryIds` (or is an explicitly approved same-category alternative in `BuildSlotSwapOption`).
  3. Reject any cross-category mismatch (e.g., keyboard into desktop slot) with a clear `422 Unprocessable Entity` error.

### 2. Dual-Discount Pricing & Multi-Unit Calculation Engine
All cart and build quotes execute server-side in deterministic order:
1. **Line-Item Resolution:** Fetch current `Product.basePriceMinor` and optional `Product.salePriceMinor`. Compute `storefrontSaleSavingsMinor` per item.
2. **Build Grouping & Extra Items:** Group cart items attached to a `CustomBuild` instance—including extra units (`x2`, `x3` monitors) and additional items added within allowed build categories.
3. **Completion & Tier Evaluation:** Calculate build completion percentage (`selectedQualifyingSlots / totalBuildBaselineSlots`) and select the highest matching `BuildDiscountTier` (e.g., 50% → 3%, 60% → 5%, 100% → 10%).
4. **Discount Separation & Admin Precedence:** Compute `buildTierDiscountMinor` cleanly apart from `storefrontSaleSavingsMinor` using admin-configured stacking rules (e.g., stackable or best-discount-wins), and return itemized savings breakdowns.
5. **Regional Currency Conversion:** Convert minor-unit totals using active `CurrencyConfig` rate + clean rounding rules.

### 3. Single-Active Theme & Hex Safety Engine
- **Theme Switch Transaction:** Database transaction ensures only **one** `ThemeConfig` row holds `isActive = true`; falls back automatically to `orbital-command` if state is ever unset.
- **Hex Color Validation:** Validates hex format and computes accessible contrast pairs (`computedOnPrimaryHex`, `computedOnAccentHex`) before saving.

### 4. Open-Book Referral Attribution & Lifecycle Engine
- Captures referral code on visit/sign-up/checkout; blocks self-referrals (matching customer ID, email, or payment identity).
- Evaluates `ReferralRuleConfig` dynamically upon payment confirmation and creates a `pending_hold` ledger entry.
- Automatically transitions commission to `approved` after `returnHoldDays` elapse without return/cancellation, or `voided` if the order is refunded/returned.

### 5. SEO, GEO, AEO & Cache Invalidation Engine
- **Dynamic Crawl Endpoints:** Generates `/sitemap.xml` (all active products, categories, builds, policies) and `/robots.txt`.
- **Structured Metadata Compiler:** Outputs clean JSON-LD blocks (`Organization`, `BreadcrumbList`, `Product`, `Offer`, `ItemList`, `FAQPage`) directly from DB fields.
- **Selective Cache Invalidation:** Any admin mutation (price change, build edit, theme switch, social handle confirmation, hex color update) immediately purges the affected SSR cache keys so PageSpeed stays fast without serving stale data.

---

## 4. API & Endpoint Surface

### Public Storefront APIs
| Endpoint Group | Purpose |
| :--- | :--- |
| `GET /api/storefront/bootstrap` | Returns active `ThemeConfig`, `BrandColorScheme`, `StoreProfile`, active `CurrencyConfig`, **confirmed** `SocialAccounts`, and non-secret `AnalyticsIntegration` public IDs |
| `GET /api/storefront/home` | Returns 6 `primary_hero` builds, secondary builds (*Mobile Ecosystem*), top categories, and featured storefront deals |
| `GET /api/catalog/products` & `/products/:slug` | Search/faceted catalog queries + product details with `ProductRelation` cross-sell add-ons and SEO/GEO/AEO payload |
| `GET /api/builds/:slug` | Full build definition, baseline slots, allowed swap pools, discount tiers, and SEO/GEO/AEO metadata |
| `POST /api/builds/:slug/validate-swap` | Validates strict category-matched swap and returns updated slot + recalculated tier progress |
| `POST /api/cart/quote` | Authoritative cart & checkout calculation (standalone + build items + extra monitors + storefront vs. tier discounts + promos + regional currency) |
| `POST /api/builds/save` & `GET /api/builds/shared/:token` | Persists and retrieves named customer/guest builds |
| `GET /api/policies/:slug` | Returns admin-editable Return Policy, Privacy Policy, or Terms |

### Customer Portal APIs *(Authenticated)*
| Endpoint Group | Purpose |
| :--- | :--- |
| `POST /api/auth/register`, `/login`, `/logout`, `/reset` | Customer account authentication & session management |
| `GET /api/account/orders` & `/orders/:orderNumber/tracking` | Order history and live shipment tracking timeline |
| `GET /api/account/builds` | Saved/named custom builds for one-tap resume |
| `GET /api/account/insights` & `/promotions` | Customer savings/activity insights and personalized promos |
| `GET /api/account/referrals` | Shareable referral code/link, active admin-configured bonus rules summary, and `ReferralLedger` earnings |

### Admin Management APIs *(Role-Protected)*
| Endpoint Group | Purpose |
| :--- | :--- |
| `/api/admin/categories`, `/products`, `/relations` | Full catalog & related-item pairing CRUD |
| `/api/admin/builds`, `/slots`, `/swap-pools`, `/tiers` | Custom build CRUD, Primary vs. Secondary placement, strict category swap rules, tiered discounts, and per-build SEO/GEO/AEO fields |
| `/api/admin/themes/activate` & `/appearance/colors` | Atomic single-active theme switching (6 patterns) & validated hex color customization |
| `/api/admin/store-profile`, `/currencies`, `/socials`, `/legal` | Store identity (separate from themes), regional currency rates, social handle confirmation, and legal/return policy editors |
| `/api/admin/marketing/analytics` & `/referrals/rules` | Search Console/GA4/Pixel ID inputs and open-book referral commission rule configuration |
| `GET /api/admin/guide` | Serves structured built-in Admin Guide articles and contextual field help |

---

## 5. Security, Payment & Shipping Adapter Boundaries

- **Auth & Authorization:** Password hashing (bcrypt/argon2), HTTP-only secure session cookies, strict RBAC (`customer` vs. `admin`) middleware on all `/api/admin/*` routes.
- **Input Validation & Abuse Prevention:** Schema validation on all payloads, strict hex regex checks, server-side swap/discount validation, and rate limiting on login, quote, and referral endpoints.
- **Pluggable Payment & Shipping Adapters:** Standardized `PaymentAdapter` (`createIntent`, `verifyWebhook`, `refund`) and `ShippingAdapter` (`calculateRates`, `createLabel`, `fetchTracking`) interfaces allow template buyers to drop in any regional provider without altering core orders, builds, or referral accounting.

---

## 6. Demo Seed Data & Local Test Catalog

A canonical local seed dataset (36 demo SKUs across all 7 categories, all 6 Primary Hero Builds, and the 7th Secondary Mobile Ecosystem bundle) is stored in the workspace for demo product seeding, multi-currency verification, and build-swap validation (duplicate CSV removed):

- **Canonical JSON Seed:** `public/assets/aistudio/space_builds_test_catalogs_space_builds_test_catalog_981b43a5.json`

### Seed Field Mapping to Backend Entities
| Seed Field | Target Backend Mapping & Purpose |
| :--- | :--- |
| `store`, `supported_currencies`, `default_theme` | Seeds `StoreProfile.storeName`, `CurrencyConfig` (`USD`, `GBP`, `KES`), and `ThemeConfig` (`Orbital Command` active by default) |
| `sku`, `name`, `stock_qty`, `key_specs` | Maps to `Product` records (`sku`, `name`, `stockQuantity`, `specs`) |
| `category`, `subcategory` | Maps to two-level `Category` hierarchy (`parentId` linkage across all 7 top-level categories) |
| `price_usd`, `price_gbp`, `price_kes` | Seeds base/localized currency pricing for multi-currency testing (`basePriceMinor` + regional rates) |
| `swap_group` | Maps to `BuildSlot` category-lock groups (`monitor_display`, `creator_system`, `gaming_system`, `keyboard_input`, `mouse_input`, `dock_hub`, etc.) for testing strict same-category inline swapping |
| `builds`, `is_default_build_item` | Links products to `CustomBuild` slots (`Primary Hero` vs. `Mobile Ecosystem (Secondary)`) and sets default active slot items (`Yes`) vs. swappable alternatives (`No`) |
| `related_add_ons` | Semicolon-delimited SKUs parsed into `ProductRelation` cross-sell edges (e.g., `SB-SYS-002` laptop → `SB-MON-006` 3-screen extender, dock, mouse, laptop bag) |
| `seo_keywords` | Seeds baseline `Product.seoMeta` / `geoSummary` keywords for search & AI indexing tests |

