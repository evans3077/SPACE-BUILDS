# Live Project Progress — Space Builds (`progress.md`)

> **Control File:** Per `rules.md`, this file holds the complete Space Builds roadmap from zero to finish plus the active short-term execution plan. Checked and updated before and after every milestone.

---

## Complete Master Project Plan (Zero to Finish)

### Stage 1: Discovery, Planning & Architecture Documentation *(Completed)*
- [x] Establish `rules.md` operational & commercial template standards
- [x] Define vision & goals in `project_overview.md`
- [x] Research 7 categories, cross-sells & 7 build personas in `categories_and_builds.md`
- [x] Specify mobile-first UX, 6 themes, dynamic build visualization & conditional UI in `design.md`
- [x] Define scope boundaries in `scope.md` and `FR-1`–`FR-7` / `NFR-1`–`NFR-3` in `requirements.md`
- [x] Specify frontend & backend architecture (`frontend.md`, `backend.md`, `plan.md`) and canonical JSON demo catalog (`space_builds_test_catalogs_space_builds_test_catalog_981b43a5.json`)

### Stage 2: Project Foundation, Theme System & Server-Driven Data Layer *(Completed)*
- [x] Install React, TypeScript, Vite, Tailwind CSS v4, Express, Lucide icons, and TSX runtime
- [x] Generate high-fidelity hardware visuals for the 6 Primary Hero Custom Builds
- [x] Configure `vite.config.ts`, `tsconfig.json`, `metadata.json`, `.env.example`, and `index.html` (synced SEO titles/meta)
- [x] Implement server-driven persistent JSON store (`server/store.ts`) seeded from `space_builds_test_catalogs_space_builds_test_catalog_981b43a5.json`

### Stage 3: Express Backend, Authoritative Engines & SEO/GEO/AEO Server (`server.ts`) *(Completed)*
- [x] Build REST APIs for Storefront Bootstrap, Home, Catalog + Related Items, Custom Builds, Strict Category-Matched Swap Validation, Unified Quote/Checkout Engine (separating Storefront Sales vs. Build Tier Discounts), Customer Auth/Tracking/Insights/Referrals, and Admin Management + First-Run Admin Claim Setup
- [x] Implement server-side `<head>` SEO/GEO/AEO metadata + JSON-LD injection (`Organization`, `Product`, `Offer`, `ItemList`, `FAQPage`), `/sitemap.xml`, and `/robots.txt`

### Stage 4: Mobile-First Storefront, Dynamic Build Configurator & 6 Themes *(Completed)*
- [x] Build 6-theme CSS token system (`Orbital Command` default) + validated runtime hex color injector
- [x] Build Top Bar (3-zone contract), Secondary Mobile Ecosystem section, Catalog + Faceted Filters, Product Detail Page with Related Add-Ons strip, Unified Cart/Checkout Drawer, Legal Policy pages, and Conditional Social Footer
- [x] Build Dynamic Build Configurator: Compact 5-zone Setup Topology Visualizer, Category-Grouped Slots with non-crowded multi-monitor (`x2`, `x3`) stacking, Inline Category-Locked Swap Bottom Sheet / Drawer, Sticky Tiered Discount Progress Meter, Build Naming/Saving, and SEO/GEO/AEO Spec & FAQ blocks
- [x] Hardware-First Command Center Hero: PC & workstation command center featuring `01`–`06` workload selector cards (each with concise specs, live starting build price, and an instant `Launch Build` CTA), a Hardware Snapshot + live multi-currency (`USD`/`GBP`/`KES`) build summary with distinct Tiered Bundle Discount progress, and a 6-theme switcher (*Orbital Command* default)

### Stage 5: Customer Portal, Admin Dashboard & Built-In Admin Guide *(Completed)*
- [x] Build Customer Portal: Sign-Up/Login, Order Tracking timeline, Saved/Named Builds, Personalized Promos, Savings/Activity Insights, and Open-Book Referral Dashboard
- [x] Build Admin Dashboard: First-run Admin Claim / Sign-In, Catalog & Related-Items Manager, Custom Builds & Strict Swap-Pool / Tiered Discount Editor, 6-Theme Switcher & Hex Color Picker, Store Profile & Multi-Currency & Conditional Socials, SEO/GEO/AEO Editor, Open-Book Referral Rules, Legal Policy Editor, Analytics/Pixel IDs, and Built-In Searchable Admin Guide

### Stage 6: Verification, Performance & Launch Readiness *(Completed)*
- [x] Re-verify compilation, linting, and command-center / single-hero / shop-dropdown / on-demand-filter UX on port 3000
- [x] Complete remaining spec parity verification across Admin Themes/CRUD/Help, Faceted Filters, Discount Precedence, Password Reset, Draft Persistence, Accessibility, and SSR SEO

---

## Active Short-Term Plan (Intentional Spec-Completion Pass)
1. [x] **Full Markdown & Codebase Audit (`progress.md`):** Audited all 10 `.md` files against `server/*` and `src/*`; logged exact gaps in `progress.md`.
2. [x] **Backend Engines, Validation & SSR SEO (`src/types.ts`, `server/store.ts`, `server/pricing.ts`, `server/security.ts`, `server/seo.ts`, `server.ts`):**
   - Added configurable storefront-vs-tier `discountPrecedence` (`stack_both` | `best_discount_wins`) with safe DB migration for existing `data/space-builds-db.json`.
   - Added customer password reset endpoints (`POST /api/auth/forgot`, `POST /api/auth/reset`), saved build deletion (`DELETE /api/account/builds/:id`), server-side catalog faceted filtering (`brand`, `minPriceUsd`, `maxPriceUsd`, `spec`, `inStock` + facet summaries), strict `#RRGGBB` rejection (`400`), and full Admin CRUD endpoints (builds create/edit, categories rename, promos CRUD, orders/tracking updates, referral ledger status).
   - Upgraded `server/seo.ts` & `server.ts` SSR head replacement so `<title>`, `<meta name="description">`, `og:*`, `twitter:*`, `BreadcrumbList`, `ItemList`, `Product`, `Offer`, and `FAQPage` JSON-LD render accurately per route.
3. [x] **Storefront Discovery, Accessibility & Analytics (`HeroSection.tsx`, `CatalogView.tsx`, `ProductDetailView.tsx`, `ClientSeoAndAnalytics.tsx`):**
   - Expanded `CatalogView`'s on-demand `Filters` drawer with Brand, Price Range, and Hardware Spec filters without cluttering the default catalog view.
   - Enforced single `<h1>` per route in `HeroSection.tsx`, synced canonical/OG/Twitter tags, and wired deferred e-commerce pixel events (`view_item`, `customize_build`, `add_to_cart`, `begin_checkout`, `purchase`).
4. [x] **Configurator Ownership, Draft Persistence & Drawers (`BuildConfiguratorView.tsx`, `CartDrawer.tsx`):**
   - Persisted working build drafts locally across refreshes (`Reset` included), added `Escape` key closing on drawers, added `aria-live="polite"` announcements for swaps & tier unlocks, and added clear promo validation & discount precedence feedback in `CartDrawer`.
5. [x] **Customer Auth Reset & Route Parity (`CustomerPortalView.tsx`, `App.tsx`):**
   - Added `/auth/login`, `/auth/register`, `/auth/reset`, and `/cart` route handling in `App.tsx` plus the 2-step Password Reset UI flow and Saved Build deletion in `CustomerPortalView.tsx`.
6. [x] **Admin Workspace Completeness & Theme Distinction (`AdminDashboardView.tsx`, `src/index.css`):**
   - Implemented the **6-Theme Switcher** UI alongside validated Hex Color editing (with clean server error surfacing), refined `[data-theme="..."]` visual patterns in `src/index.css`, added Admin Discount Precedence toggle, full Build/Slot/Tier & Product/Category editors, Orders/Tracking & Promos/Referral Ledger management, and inline `?` contextual `AdminHelpTip` popovers.
7. [x] **Verification & Close-Out:** Marked all items complete in `progress.md`, verified `compile_applet` and `lint_applet`, restarted the dev server, and passed live endpoint + SSR HTML checks on port `3000`.

---

## Active Short-Term Plan (Studio Visual Overhaul)
1. [x] **Studio Hardware Photography (`generate_image` + `src/assets/images/`):** Generate cohesive `4:3` commercial studio photos across workstations, PC components, laptops, monitors, keyboards, mice, pen displays, creator AV, power/docks, and mobile ecosystems.
2. [x] **Theme Tokens, Surface Polish & Motion (`src/index.css`):** Elevate default dark-hero-to-crisp-white-gallery canvas tokens (`Orbital Command`), sharpen the 5 switchable theme personalities, and refine gallery-hover / backdrop motion.
3. [x] **Header & Hero Spotlight Cleanup (`StoreHeader.tsx`, `HeroSection.tsx`):** Refine the 3-zone top bar & `Shop` flyout menu, strip boxy currency & playback button chrome from the hero bar, reduce hero copy/CTA crowding, and keep currency switching cleanly in the footer and configurator rail.
4. [x] **Gallery Product Cards & Studio Media Resolver (`HardwareVisual.tsx`, `CatalogView.tsx`, `SecondaryEcosystemSection.tsx`):** Replace SVG wireframe placeholders with real studio hardware photographs, adopt gallery-clean `4:3` product cards (Brand · Name · Tabular Price + subtle hover quick-add), and polish the secondary ecosystem banner and on-demand `Filters` drawer.
5. [x] **Product Detail, Configurator, Cart & Footer Polish (`ProductDetailView.tsx`, `BuildConfiguratorView.tsx`, `CartDrawer.tsx`, `ConditionalFooter.tsx`):** Convert dense nested card borders into calm hairline dividers, refine the sticky PDP gallery, streamline the 5-zone topology strip and slot rows, and polish drawer/footer proportions.
6. [x] **Verification & Close-Out:** Mark all items complete in `progress.md`, run `compile_applet` and `lint_applet` together, restart dev server, and verify live rendering on port `3000`.

---

## Active Short-Term Plan (Authentic Multi-Brand Catalog & Real Product Photography)
1. [x] **Verified Real Product Photo Cache (`public/assets/products/`):** Sourced and verified 42 distinct manufacturer and catalog hardware product photos across HP, Acer, Dell, Lenovo, Apple, ASUS, NVIDIA, Samsung, Corsair, LG, BenQ, Ergotron, Keychron, Wooting, Logitech, Wacom, Shure, Elgato, CalDigit, Anker, Tomtoc, and APC.
2. [x] **Canonical Seed Replacement (`space_builds_test_catalogs_space_builds_test_catalog_981b43a5.json`):** Replaced all fictional products with 42 real retail SKUs with authentic hardware specs, pricing, build mappings, and `image_url` paths.
3. [x] **Schema, Auto-Migration & SEO (`src/types.ts`, `server/store.ts`, `server/seo.ts`, `server.ts`):** Added `imageUrl` support, Product JSON-LD `image` tags, explicit multi-brand indexing, and `catalogSeedVersion: 2` automatic migration to upgrade legacy fictional databases while preserving owner theme, colors, currencies, and accounts.
4. [x] **Storefront, Configurator & Admin UI (`HardwareVisual.tsx`, `CatalogView.tsx`, `ProductDetailView.tsx`, `BuildConfiguratorView.tsx`, `AdminDashboardView.tsx`):** Wired per-product real photography with crisp `object-contain` studio padding, automatic studio/SVG fallback, and Admin image URL editing.
5. [x] **Verification & Close-Out:** Compile, lint, restart server, and verify live APIs and product image assets on port `3000`.

---

## Active Enhancement (Interactive Technical Specifications Breakdown)
1. [x] **Structured Hardware Breakdown Engine (`src/lib/productSpecs.ts` + `server/store.ts`):** Added domain-aware subsystem spec parser across all 42 hardware SKUs with numeric comma preservation, subset deduplication, and SKU compatibility metadata.
2. [x] **Interactive Expandable Retail Spec Sheet (`src/components/ProductDetailView.tsx`):** Added concise key-highlight jump link in the purchase module and an expandable multi-subsystem Technical Specifications & Component Breakdown section with Expand All / Collapse All and Copy Spec Sheet controls.
3. [x] **Verification:** Compiled, linted (`tsc --noEmit`), restarted dev server, and verified live product specs rendering on port `3000`.

---

## Active Short-Term Plan (Fix Vercel Node 26 Runtime 500 Error)
1. [x] **Diagnose & Document (`progress.md`):** Confirmed via Vercel dashboard logs (`ERR_MODULE_NOT_FOUND: Cannot find module '/var/task/server/app' imported from /var/task/api/index.js`) plus unattributed `.json` ESM import in `"type": "module"` runtime.
2. [x] **Self-Contained Vercel Serverless Bundle (`server/seedCatalog.ts`, `server/store.ts`, `server/vercel-entry.ts`, `server/build-vercel.mjs`, `api/index.mjs`, `vercel.json`, `package.json`):** Replaced `.json` ESM import in `server/store.ts` with generated TS seed fallback (`server/seedCatalog.ts`), bundled `api/index.mjs` via `esbuild` during `npm run build` (removing `api/index.ts`), and wrapped lazy handler initialization with diagnostic error handling.
3. [x] **Verify Build, Lint & Pure Node Execution:** Verified `compile_applet`, `lint_applet` (`tsc --noEmit`), direct `VERCEL=1 node` execution of `api/index.mjs` (both with `data/` and cold-start seed fallback), and live local server on port 3000.

---

## Senior UI/UX Audit & Remediation Roadmap (`SPACE_BUILDS_UX_AUDIT_AND_REMEDIATION`)

### Phase 1 — Foundation & High-ROI Conversion *(Completed & Verified)*
1. [x] **Persona Narrative & Trust Model (`src/lib/personaProfiles.ts` + `src/lib/personaProfiles.test.ts`):** Define structured per-persona positioning (`whoItIsFor`, `tabTagline`, `outcomeBullets`, `curatedRationale`, `accentColor`), slot-level soft recommendations, and trust/warranty constants with unit tests.
2. [x] **1.1 Hero System Upgrade (`src/components/HeroSection.tsx`):** Add compact 3-bullet outcome strips and 1-sentence buyer framing per persona, elevate CTA hierarchy + warranty/dispatch/return trust micro-copy, upgrade switcher tabs with larger hit targets, taglines, and subtle persona accent treatments.
3. [x] **1.2 & 1.3 Configurator Narrative & Trust Density (`src/components/BuildConfiguratorView.tsx`, `src/components/SecondaryEcosystemSection.tsx`, `src/components/CartDrawer.tsx`, `src/App.tsx`):** Add `"Designed for..."` narrative block (`who it is for`, key outcomes, stack curation rationale), surface Tiered Bundle Meter + mobile build-progress indicator early in mobile scroll, add soft recommendation prompts inside swap drawers/slots, reinforce trust/warranty/"what happens next" near high-value CTAs, and link Return & Warranty Policy visibly.
4. [x] **1.4 Mobile Experience Alignment (`HeroSection.tsx`, `BuildConfiguratorView.tsx`, `SecondaryEcosystemSection.tsx`):** Keep 6 persona builds first-class and swipe/tap scannable on mobile, preserve top + sticky build progress in configurator, and keep companion mobile bundle prominent.
5. [x] **Phase 1 Verification & Critique:** Ran `node:test` unit tests (`3/3`), `compile_applet`, `lint_applet`, `restart_dev_server`, inspected Desktop (`1440x900`) + Mobile (`390x844`) captures via `playwright-cli`, and refined mobile scrim contrast & eyebrow wrapping.

### Phase 2 — Catalog Integration & Product Depth *(Completed & Verified)*
1. [x] **2.1 Persona-Aware Catalog (`src/components/CatalogView.tsx`, `src/App.tsx`):** Added persona/build filter strip + drawer selector ("Used in AI Workforce", "Developer's Dream", etc.) with contextual configurator CTA banner, and subtle `"In X builds"` / persona badges on cards.
2. [x] **2.2 & 2.3 PDP & Catalog <-> Builds Bridge (`src/components/ProductDetailView.tsx`, `src/components/BuildConfiguratorView.tsx`, `src/App.tsx`, `src/lib/buildBridge.ts`, `src/lib/buildBridge.test.ts`):** Enriched PDPs with `"Featured in These Custom Builds"` 1-click configurator cards loading that SKU straight into its compatible slot (`/builds/:slug?sku=...`), `"Target setup"` build selector, plus trust/warranty micro-copy near `Add to Bag`.
3. [x] **Phase 2 Verification & Critique:** Passed `6/6` `node:test` specs, `compile_applet`, `lint_applet` (`tsc --noEmit`), and Desktop (`1440x900`) + Mobile (`390x844`) Playwright verification of persona filtering, PDP build selector, and SKU-to-slot loading.

### Phase 3 — Differentiation & Retention *(Completed & Verified)*
1. [x] **3.1 Visual System per Persona (`src/lib/personaProfiles.ts`, `HeroSection.tsx`, `BuildConfiguratorView.tsx`, `CustomerPortalView.tsx`):** Added `getPersonaSurfaceStyle` with subtle translucent surface tints, border accents, and theme-adaptive high-contrast `inkColor` labels across hero, configurator, and saved builds without breaking any of the 6 themes.
2. [x] **3.2 Saved Builds & Account Value (`src/components/CustomerPortalView.tsx`, `src/components/BuildConfiguratorView.tsx`, `src/App.tsx`):** Elevated `"Save Build"` / `"Saved"` feedback with guest sign-in/sync shortcuts, hydrated Account Saved Builds with full build names, persona accents, slot previews, 1-click Copy Share Link (`?saved=<token>`), empty-state CTAs, enriched order summaries, 1-click promo code copy buttons, and dynamic `?saved=` route restoration.
3. [x] **3.3 Social Proof & Community Seeds (`src/lib/personaProfiles.ts`, `HeroSection.tsx`, `BuildConfiguratorView.tsx`):** Added grounded configuration popularity cues on hero/configurator headers and verified buyer deployment quotes + initials/roles inside the configurator `"Designed for..."` card.
4. [x] **3.4 Educational Micro-Content (`src/lib/personaProfiles.ts`, `BuildConfiguratorView.tsx`):** Added concise, accessible expandable `"Why this matters"` hardware disclosures (`aria-expanded`) on key configurator slots (`24GB+ VRAM`, `pure sine-wave UPS`, `PCIe Gen4 NVMe`, `Delta E < 2`, `240Hz`, `Hall-effect rapid-trigger`, `98W Thunderbolt 4`, `laminated pen glass`, `XLR cardioid mic`, `CRI 96+`, `65W GaN`).
5. [x] **Phase 3 Verification & Final Close-Out:** Passed `7/7` `node:test` specs, `compile_applet`, `lint_applet` (`tsc --noEmit`), Desktop (`1440x900`) + Mobile (`390x844`) Playwright verification, and verified light-theme badge contrast & mobile Saved Build button layout fixes.

---

## Active Refinement — Compact Split Hero Showcase & Slider Responsiveness *(Completed & Verified)*
1. [x] **Edge-to-Edge Split Hardware Showcase (`src/components/HeroSection.tsx`):** Eliminated outer boxed margins so every custom workstation build photo stretches flush edge-to-edge on top, bottom, and right (`lg:w-[58%] xl:w-[57%]`, ~500px total height on laptops) with a smooth left-edge blend into the conversion copy column and full-width flush-top framing on mobile.
2. [x] **Immediate Slider Transitions, Preloading & Seamless Wrap (`src/components/HeroSection.tsx`, `src/index.css`):** Preloaded all 6 hero build photos (`loading="eager"` + `decoding="sync"`), tightened track transitions to `260ms`, added looped edge clones so wrapping from the last build (`06 / 06`) back to the first (`01 / 06`) glides forward without flashing/rewinding, removed outer-section hover and click-focus locks, shortened auto-advance to `4.2s` with a live active-tab progress bar, tightened mobile swipe thresholds (`28px`), and added `ResizeObserver`-synced tab centering + mobile quick prev/next chevrons.

---

### Phase 4 — Remaining Audit Proposals: Community Gallery, Live Counts, Funnel Analytics & Direct PDP Build Updates *(Completed & Verified)*
1. [x] **Schema, Seed & Backend APIs (`src/types.ts`, `server/store.ts`, `server/app.ts`, `server/seo.ts`):**
   - Extend `SavedBuild` with `isPublic`, `authorDisplayName`, `notes`, and `cloneCount`, and seed rich public builds across personas.
   - Compute real + seeded 30-day `monthlyOrdersByBuild` counts (`GET /api/storefront/home`, `GET /api/builds/:slug`, and `GET /api/community/builds`), incrementing dynamically on completed custom build checkouts.
   - Add `GET /api/community/builds`, `POST /api/community/builds/:id/clone`, `PATCH /api/account/builds/:id` (publish toggle, rename, or category-locked part update), and `/community` SSR SEO metadata.
2. [x] **Public Community Builds Gallery (`src/components/CommunityGalleryView.tsx`, `StoreHeader.tsx`, `ConditionalFooter.tsx`, `CustomerPortalView.tsx`, `BuildConfiguratorView.tsx`):**
   - Build `/community` gallery with persona filtering, multi-currency live pricing & tier badges, component stack previews, share link copy, and 1-click `Clone & Customize` into the configurator.
   - Add opt-in `"Share to Community Gallery"` publishing controls in Configurator Save & Account Saved Builds.
3. [x] **Direct Saved-Build Updates from PDP & Granular Funnel Analytics (`src/lib/buildBridge.ts`, `ProductDetailView.tsx`, `HeroSection.tsx`, `BuildConfiguratorView.tsx`, `ClientSeoAndAnalytics.tsx`, `src/App.tsx`):**
   - Add `applyProductToSavedBuild` pure helper + unit tests enforcing strict category-locked swaps when updating an existing Saved Build directly from a PDP.
   - Wire `hero_persona_interact`, `hero_configure_click` (with time-to-first-interaction), `configurator_milestone_reached` (`80%` / `100%` + viewport bucket), `community_build_clone`, and `pdp_update_saved_build` telemetry events.
4. [x] **Phase 4 Verification & Critique:** Passed `9/9` `node:test` specs, `compile_applet`, `lint_applet` (`tsc --noEmit`), and live Desktop (`1440x900`) + Mobile (`390x844`) Playwright verification & critique (including fixing the header Shop hover+click menu toggle guard).

---

## Active Enhancement — Interactive Storefront FAQ Accordion (Builds, Shipping & Warranty) *(Completed & Verified)*
1. [x] **Shared FAQ Knowledge Base & Unit Tests (`src/lib/storefrontFaqs.ts`, `src/lib/storefrontFaqs.test.ts`, `server/seo.ts`):** Define structured Q&A coverage for Custom PC Builds, Shipping & Fulfillment, and Warranty & Returns backed by `FAQPage` JSON-LD on key storefront routes and `node:test` verification.
2. [x] **Storefront FAQ Accordion Section (`src/components/StorefrontFaqSection.tsx`, `src/App.tsx`):** Render a clean, theme-adaptive, topic-filterable interactive accordion section at the bottom of the Home page (`/`) and public storefront pages (`/shop`, `/categories/*`, `/community`, `/builds/*`, `/products/*`, `/track`, `/policies/*`, `/account`) just above the footer.
3. [x] **Verification & Close-Out:** Passed `12/12` `node:test` specs, `compile_applet`, `lint_applet` (`tsc --noEmit`), and live Desktop (`1440x900`) + Mobile (`390x844`) Playwright verification across `/`, `/shop`, `/community`, `/track`, `/policies/return-policy`, and `/admin` exclusion.

---

## Active Enhancement — 100% Admin-Dependent Storefront FAQs (Commercial Template Control) *(Completed & Verified)*
1. [x] **Database, Seed & API CRUD (`src/types.ts`, `src/lib/storefrontFaqs.ts`, `server/store.ts`, `server/app.ts`, `server/seo.ts`):** Store `storefrontFaqs` in persistent DB with safe migration, expose active ordered FAQs via `/api/storefront/bootstrap` + `FAQPage` SSR JSON-LD, and add authenticated Admin `POST`/`PUT`/`DELETE /api/admin/faqs` endpoints.
2. [x] **Storefront & Admin UI (`src/components/StorefrontFaqSection.tsx`, `src/App.tsx`, `src/components/AdminDashboardView.tsx`):** Drive the storefront FAQ accordion strictly from server bootstrap (auto-hiding when empty), and add a dedicated `Storefront FAQs` management tab in the Admin Dashboard to create, edit, reorder, categorize, toggle visibility, and delete FAQs.
3. [x] **Verification & Close-Out:** Passed 15/15 unit & API integration tests, `compile_applet`, `lint_applet` (`tsc --noEmit`), and live Desktop (`1440x900`) + Mobile (`390x844`) Playwright verification with interactive topic filtering and SSR `FAQPage` schema parity.

---

## Active Enhancement — Multi-Theme Preset Architecture & Theme 1: Orbital Command Focus *(Completed & Verified)*
1. [x] **Centralized Theme Presets & Contrast-Safe Hex Engine (`src/lib/themePresets.ts`, `src/lib/themePresets.test.ts`):** Defined complete theme token presets across all 6 themes (surfaces, borders, radius, elevation, spacing cadence, motion pacing, typography rhythm) plus theme-aware admin hex color balancing (`resolveBrandColorTokens`) ensuring WCAG AA legibility on both light and dark canvases.
2. [x] **6-Theme CSS Mood & Orbital Command Command-Deck Styling (`src/index.css`, `src/components/ClientSeoAndAnalytics.tsx`, `server/seo.ts`):** Implemented distinct structural, hairline, grid, density, shadow, and motion personalities across all 6 themes with zero-flash SSR `data-theme` + brand color injection, spotlighting Orbital Command's precision telemetry command-deck hierarchy.
3. [x] **Storefront & Admin Token Alignment (`HeroSection.tsx`, `SecondaryEcosystemSection.tsx`, `CatalogView.tsx`, `HardwareVisual.tsx`, `CommunityGalleryView.tsx`, `StorefrontFaqSection.tsx`, `StoreHeader.tsx`, `ConditionalFooter.tsx`, `AdminDashboardView.tsx`):** Replaced remaining hardcoded surface/status colors with theme-adaptive tokens (`--brand-primary-ink`, `--on-surface-tint`, `--status-success-ink`, `--status-sale-ink`), added subtle non-obstructive coordinate grid depth on Orbital Command's hero copy plane, added surface swatch previews in Admin, and preserved hero loop wrap, preloaded slides, `Specs & parts`, currencies, and admin FAQs.
4. [x] **Verification & Close-Out (`package.json` `test` script, `npx tsc --noEmit`, `npm test`, `npm run build`, `playwright-cli`):** Verified `20/20` unit & API/SSR integration tests, `tsc --noEmit`, `npm run build`, `compile_applet`, `lint_applet`, and live Chromium Desktop (`1440x900`) + Mobile (`390x844`) inspection with zero broken images (`51/51`), zero console/runtime errors, and `0px` horizontal overflow.

---

## Synced Milestone — V2.0 Multi-Theme Differentiation & Marketplace Readiness (`Completed`)
1. [x] **6-Theme V2.0 Visual & Layout Architecture (`src/lib/themePresets.ts`, `src/index.css`, `HeroSection.tsx`, `CatalogView.tsx`, `ProductDetailView.tsx`, `StoreHeader.tsx`, `AdminDashboardView.tsx`):** Completed architectural layout differentiation, contrast-validated hex tokens, and dark/light surface parity across all 6 switchable themes (*Orbital Command*, *Studio Minimalist*, *Esports & Rig Lab*, *Modular Grid / Blueprint*, *Warm Creator & Workspace*, *Compact Mobile-First Express*).
2. [x] **Marketplace White-Label & Persistence Adapters (`src/config/store.config.ts`, `src/config/verticals/*`, `server/adapters/*`, `server/payments/*`, `server/db/migrations/001_init.sql`, `server/httpSecurity.ts`, `server/env.ts`, `README.md`, `MARKETPLACE_IMPLEMENTATION_REPORT.md`):** Extracted white-label store configuration and industry presets, PostgreSQL + JSON storage adapters, pluggable Stripe/manual demo payment adapters, HTTP security/rate-limit middleware, and automated test coverage (`server/marketplace.test.ts`).
3. [x] **Product Comparison & Modular Admin Tabs (`src/components/ComparisonTray.tsx`, `src/components/ProductComparisonModal.tsx`, `src/components/admin/*`):** Added side-by-side multi-product hardware comparison (up to 4 items), split `AdminDashboardView` into clean per-tab modules, and introduced initial `Breadcrumbs.tsx` and `ScrollRevealSubnav.tsx` primitives.

---

## Active Short-Term Plan — Sitewide Breadcrumbs & Scroll-Up Secondary Menus *(Completed & Verified)*
1. [x] **Track Synced Workspace Changes (`progress.md`):** Audited and recorded the synced V2.0 multi-theme overhaul, white-label marketplace architecture, modular admin components, and initial navigation primitives.
2. [x] **Reliable Scroll-Reveal Engine & Sticky Coordination (`src/lib/scrollReveal.ts`, `src/lib/scrollReveal.test.ts`, `src/components/ScrollRevealSubnav.tsx`):** Fixed incremental trackpad/wheel scroll detection via directional turning-point accumulation, enforced real `inert` state when hidden, added multi-subnav priority ownership, synced `--sb-floating-subnav-height` so sticky panels offset cleanly, portaled floating bar to `document.body` (plus `.sb-view-enter` `backwards` animation fill), and added `scrollToInline` helpers for floating tab switches.
3. [x] **Sitewide Breadcrumbs & Scroll-Reveal Subnav Coverage (`AdminLoginPanel.tsx`, `AdminDashboardView.tsx`, `AdminBuildsTab.tsx`, `AdminCatalogTab.tsx`, `AdminLegalTab.tsx`, `PolicyAndTrackViews.tsx`, `CatalogView.tsx`, `BuildConfiguratorView.tsx`, `ProductDetailView.tsx`, `CustomerPortalView.tsx`, `CommunityGalleryView.tsx`, `App.tsx`):** Added missing breadcrumbs on unauthenticated Admin (`/admin`) and filtered Home catalog views, made Policy/Order-Track/Portal parent crumbs interactive, added Policy switcher & Order Track section subnavs, added configurator & admin inner-section jump links inside floating submenus, added `scroll-mt-36`/`scroll-mt-44` clearance on all anchor targets, and cleared sticky sidebars below floating bars.
4. [x] **Automated Tests, Build & Live Browser Verification:** Passed `41/41` `node:test` specs, `tsc --noEmit`, `npm run build`, `compile_applet`, `lint_applet`, and Round 2 headless Chromium Desktop (`1440x900`) & Mobile (`390x844`) verification across Admin, Build Configurator, Product Detail, Catalog, Policies, Track Order, Community, and Account views with zero overlap or console errors.

---

## Active Short-Term Plan — Predictable Sticky Secondary Navigation *(Completed & Verified)*
1. [x] **Sticky Sub-Nav Architecture & CSS Utilities (`src/lib/stickySubnav.ts`, `src/lib/stickySubnav.test.ts`, `src/components/StickySubnav.tsx`, `src/components/StoreHeader.tsx`, `src/index.css`):** Removed scroll-direction show/hide trigger (`ScrollRevealSubnav`, `scrollReveal.ts`); built compact (`44px`) single-row `StickySubnav` pinned via `sticky top-[var(--header-height)] z-30` with backdrop blur, `.no-scrollbar` horizontal mobile pill rail (`snap-x`), dynamic edge fade indicators, `>= 40px` touch height, active tab auto-centering (`scrollIntoView`), active section scroll-spy, and exact border-inclusive `--header-height` / `--subnav-height` CSS coordination.
2. [x] **Sitewide View Updates & Sticky Sidebar Offsets (`AdminDashboardView.tsx`, `CatalogView.tsx`, `BuildConfiguratorView.tsx`, `ProductDetailView.tsx`, `CustomerPortalView.tsx`, `CommunityGalleryView.tsx`, `PolicyAndTrackViews.tsx`):** Kept static `<Breadcrumbs>` above `<h1>`, wired crisp single-row `<StickySubnav>` bars across all multi-section views (Admin tabs, Catalog category/filter bar, Configurator section jumps, Account tabs, Product section jumps, Community filter, Policy switcher, Track Order sections), fixed mobile 2-column catalog card button stacking, and aligned sticky sidebars/galleries cleanly below `header + sub-nav` across themes.
3. [x] **Verification Across Viewports & Themes:** Passed `npm run lint`, `40/40` `node:test` specs, `npm run build`, `compile_applet`, `lint_applet`, and headless Chromium verification of `/admin/demo`, `/shop`, `/builds/ai-workforce`, and `/account` on mobile (`390px`) and desktop (`1440px`) across dark & light themes with `0px` overlap, `0px` horizontal overflow, and zero console errors.

---

## Active Short-Term Plan — Hardware Catalog Filtering & Wrapped Setup Pills *(Completed & Verified)*
1. [x] **Catalog Filter Helpers & Brand Counts (`src/lib/catalogFilters.ts`, `src/lib/catalogFilters.test.ts`, `server/app.ts`):** Added `brandCounts` to `/api/catalog/products`, currency-aware price preset/conversion helpers (`USD`/`GBP`/`KES`), removable active-filter chip builder, sidebar preference persistence, and `node:test` unit coverage.
2. [x] **Wrapped Setup Pills, Desktop Left Sidebar & Mobile Slide-Over Drawer (`src/components/CatalogView.tsx`):** Removed `"Used in "` prefix and wrapped all 8 setup pills cleanly (`flex-wrap gap-2`), streamlined top toolbar to Search + Sort + Hide/Show Filters toggle, added collapsible sticky left filter sidebar (`252px`) expanding grid from `3` to `4` columns when collapsed, added removable active-filter chips, and added mobile slide-over drawer with sticky `"Show X Items"` CTA.
3. [x] **Verification Across Viewports & Themes:** Passed `npm run lint`, `43/43` `node:test` specs, `npm run build`, `compile_applet`, `lint_applet`, and headless Chromium verification of desktop (`1440px`, sidebar expanded + collapsed, dark & Studio Minimalist themes) and mobile (`390px`, wrapped setup pills, balanced toolbar, slide-over drawer) with `0px` horizontal overflow and zero console errors.

---

## Active Short-Term Plan — In-Place Filter Arrows, Theme Animations, Single-Line Laptop Setups & Clickable `Shop` Nav *(Completed & Verified)*
1. [x] **Theme-Varied Filter Arrow & Setup Pill Styles (`src/index.css`):** Added `.sb-filter-arrow-btn` and `.sb-setup-pill` variants with theme-specific border shapes, shadows, directional arrow glide (`-2px`/`+2px` or `-3px`/`+3px` scale), and transition curves/timings across all 6 themes plus `prefers-reduced-motion` support.
2. [x] **Clickable & Collapsible `Shop` Main Navigation (`src/components/StoreHeader.tsx`):** Split `Shop` on both desktop and mobile navigation into a directly clickable link navigating to `/shop` paired with an adjacent category dropdown/drawer chevron button (preserving hover-open on desktop).
3. [x] **In-Place Filter Toggle Arrow & Laptop Single-Line Setups (`src/components/CatalogView.tsx`, `src/components/StickySubnav.tsx`):** Removed top `"Hide Filters"` / `"Show Filters"` buttons and desktop `StickySubnav` filter divider, moved collapse/expand arrows inline inside the filter sidebar header (`#catalog-desktop-sidebar-collapse`) and collapsed left column edge (`#catalog-desktop-sidebar-expand`), and tuned `lg` pill spacing so all 8 setups sit on one aligned line across `>= 1024px` viewports while wrapping cleanly on mobile/tablet.
4. [x] **Verification Across Desktop, Laptop (`1024px`) & Mobile (`390px`):** Passed `npm run lint`, `43/43` `node:test` specs, `npm run build`, and live headless Chromium verification across all 6 themes at `1024x768` (`rows === 1`, `rightGap === 0`), `1440x900` (expanded & collapsed sidebar), and `390x844` mobile menu/catalog drawer.

---

## Active Short-Term Plan — First-Load Open Sidebar, Scroll-Collapse & Upgraded Drawer Motion *(Completed & Verified)*
1. [x] **Scroll-Collapse Rule & Unit Tests (`src/lib/catalogFilters.ts`, `src/lib/catalogFilters.test.ts`):** Added `shouldAutoCollapseSidebarOnScroll` keeping the collapsible filter menu open on initial arrival across both `/shop` and `/`, collapsing smoothly when scrolling downward into the catalog grid, while respecting manual expand/collapse clicks.
2. [x] **Theme-Matched Drawer & Sidebar Animations (`src/index.css`):** Upgraded slide-over drawer, bottom sheet, backdrop fade, and inner-content stagger keyframes with per-theme `--drawer-in-duration`, `--drawer-out-duration`, and `--drawer-in-ease` tokens plus smooth `.sb-sidebar-shell` / `.sb-sidebar-panel` / `.sb-sidebar-expand-slot` width-and-slide choreography and `prefers-reduced-motion` parity.
3. [x] **Animated Catalog, Header & Cart Drawers (`src/components/CatalogView.tsx`, `src/components/StoreHeader.tsx`, `src/components/CartDrawer.tsx`):** Defaulted desktop sidebar open on first load, wired animated accordion filter groups, animated `#catalog-mobile-filter-drawer` enter/exit mounting, added smooth mobile nav & category accordion transitions, and added staggered drawer reveals.
4. [x] **Verification & Close-Out:** Passed `npm run lint`, `44/44` `node:test` specs, `npm run build`, `compile_applet`, `lint_applet`, and headless Chromium video/DOM verification across `/shop`, `/`, and mobile (`390px`).

