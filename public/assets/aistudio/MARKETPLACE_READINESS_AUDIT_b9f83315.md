# Space Builds — Marketplace Readiness Audit

**Repository:** [`evans3077/SPACE-BUILDS`](https://github.com/evans3077/SPACE-BUILDS)  
**Repository homepage metadata:** `https://space-builds.vercel.app`  
**Deployment URL supplied in the brief:** `https://spacebuilds.vercel.app`  
**Audit date:** 11 December 2026  
**Assessment type:** Source-code architecture, UI, accessibility, SEO, and deployment-readiness review  
**Intended product:** Commercial React/TypeScript storefront template priced in the $79–$249 range

---

## Executive assessment

Space Builds has a stronger foundation than a typical starter storefront. It includes six theme token sets, server-calculated cart quotes, category-constrained product swaps, a configurable catalog, customer accounts, an admin console, a community gallery, FAQ management, currency-aware pricing, analytics event helpers, server-generated SEO metadata, and a Vercel build entry point.

It is **not yet ready to be marketed as a production-ready, payment-enabled, multi-tenant e-commerce template**. Five P0 issues should be resolved before release:

1. The password-reset endpoint returns the reset token directly to the requester.
2. Session signing silently falls back to a process-local random secret, which breaks authentication across serverless instances/restarts.
3. The JSON-file database writes to Vercel `/tmp`, which is not durable or shared between function instances.
4. Checkout records an order as confirmed without taking or verifying payment; the interface can misleadingly say the total was charged.
5. First-run admin claiming can be taken by an unauthorised visitor when no environment passcode or persisted admin credential exists.

There are also important marketplace issues: the six themes mostly share the same page compositions; the comparison UI is currently orphaned; white-label configuration is scattered through PC/workstation-specific copy and taxonomy; Vercel's current rewrite path bypasses the HTML SSR head builder; mobile touch sizes and sticky overlays need work; and the demo, setup, adapter, and seed workflows need to be made buyer-friendly.

### Readiness by area

| Area | Current assessment | Release consequence |
|---|---|---|
| Security and identity | **Not ready** | P0 remediation required |
| Data persistence on Vercel | **Not ready** | P0 remediation required |
| Payments and order lifecycle | **Demo order capture, not payment checkout** | P0 remediation required before claiming payment support |
| Theme system | Good token groundwork; weak layout-level differentiation | P1 marketplace-quality work |
| Responsive UI | Reasonable Tailwind baseline; touch and overlay risks remain | P1 remediation and device QA |
| White-labeling | Admin can edit store identity and products, but domain language remains PC-specific | P1 architecture work |
| SEO | Good server-side SEO implementation exists, but Vercel rewrites currently bypass it | P1 deployment fix |
| Documentation and onboarding | `.env.example` exists but is incomplete; no `README.md` or seed command | P1 buyer-readiness work |

---

## Audit scope, method, and limitations

The review inspected the requested files and followed their relevant dependencies. In particular:

- `src/lib/themePresets.ts` is a one-line re-export. The real registry is `src/theme/index.ts`, with the six definitions in `src/theme/tokens/` and runtime application in `src/theme/applyTheme.ts` / `src/theme/contrast.ts`.
- `server/` was traced through `server/app.ts`, `store.ts`, `security.ts`, `seo.ts`, `pricing.ts`, `community.ts`, `vercel-entry.ts`, and `build-vercel.mjs`, along with `server.ts`, `vercel.json`, `package.json`, and `index.html`.
- The configurator, cart, comparison tray/modal, shared image component, currency helper, header, and footer were inspected because they directly affect the requested mobile and conversion flows.

**Important verification boundary:** this is a source-code audit, not a claim that a real-browser visual regression suite was run. The requested viewport widths (375, 390, 768, and 1440 CSS pixels) were assessed against the responsive classes and layout logic in source; screenshots, device emulation, keyboard automation, Lighthouse, axe, and live checkout tests were not run. The findings below identify source-grounded risks and prescribe those tests as acceptance criteria.

**Deployment hostname discrepancy:** the GitHub repository metadata currently identifies `https://space-builds.vercel.app`, while the brief supplies `https://spacebuilds.vercel.app`. A direct web open of both supplied hostnames was not available to the inspection tool, so no live-page screenshot or runtime behavior is claimed. Confirm which hostname is canonical, redirect the other, and set it explicitly in the deployment environment. The audit does not assume either supplied domain is the active production host.

---

# 1. Visual and functional differentiation across all six themes

## 1.1 Theme system: what exists today

`src/lib/themePresets.ts` re-exports the theme module; `src/theme/index.ts` maps the six `ThemeKey` values to six token objects. The presets are not merely renamed colour palettes: their spacing, corner radii, shadows, motion timings, density labels, and surface treatments differ.

| Theme | Existing strengths | Current limitation | Recommended storefront archetype |
|---|---|---|---|
| `orbital-command` | Dark slate surfaces, telemetry-like borders, balanced spacing, command-panel styling, subtle hero grid | Still uses the shared split hero and standard product grid | **Technical command deck:** instrument-style hero, performance readouts, compact product data, high-contrast actions |
| `studio-minimalist` | Alabaster palette, airy section rhythm, larger grid gap, no default card shadow, softer motion | Main catalog and PDP structure remain shared; most difference is spacing and surface styling | **Editorial design studio:** oversized product imagery, restrained metadata, editorial split layouts, generous whitespace, fewer visible borders |
| `esports-rig-lab` | Deep obsidian palette, tight geometry, aggressive shadows and high-energy surfaces | Does not yet get a substantially different data hierarchy or grid composition | **Competitive performance lab:** dense stat-led cards, benchmark/refresh-rate emphasis, bold badges, high-energy bento blocks |
| `modular-blueprint` | Cool drafting palette, square geometry, dark hero, schematic grid treatments | The grid motif is mostly a skin over the same content structure | **Engineering blueprint:** topology diagrams, numbered component zones, tabular specifications, schematic callouts |
| `warm-creator` | Warm parchment surfaces, rounded cards, diffused shadows, softer spacing and motion | Shared product card and PDP layout limits its creator-workspace character | **Creator workspace:** editorial mosaic, workflow bundles, warm photography, creator proof/testimonials, guided use cases |
| `mobile-express` | Compact spacing, useful mobile density, strong border clarity, reduced section rhythm | It is not a distinct mobile information architecture; it still inherits the normal two-column mobile catalog | **Thumb-first express store:** single-column or adaptive list cards, sticky bottom purchase actions, compact filters, minimal navigation depth |

### Structural similarity findings

The same `HeroSection` is used regardless of theme. It is built around one shared carousel composition with image/copy proportions and responsive behavior (`src/components/HeroSection.tsx`, notably the common slide rendering around lines 510–587). The same `CatalogView` card composition is rendered for all themes: image frame, sale badge, hover quick-add, title, price, and build context (`src/components/CatalogView.tsx`, around lines 684–825). `ProductDetailView` likewise keeps a consistent image/details two-column structure (`src/components/ProductDetailView.tsx`, around lines 200–330).

The theme tokens materially improve visual tone, but a buyer previewing six demos can still perceive the same information architecture with six surface treatments. `surfaceGrammar` and `densityProfile` are descriptive metadata; they do not, by themselves, switch the layout grammar.

**Recommendation:** add an explicit layout variant to the preset schema rather than continuing to grow CSS-only overrides. For example:

```ts
export type StorefrontLayoutVariant =
  | 'command-deck'
  | 'editorial-gallery'
  | 'performance-lab'
  | 'blueprint-grid'
  | 'creator-workspace'
  | 'express-mobile';

export interface ThemePreset {
  themeKey: ThemeKey;
  layoutVariant: StorefrontLayoutVariant;
  // existing tokens and descriptive fields...
}
```

Use the same product/build data and event handlers, but select real layout components at the composition layer: `HeroCommandDeck`, `HeroEditorial`, `HeroPerformance`, `HeroBlueprint`, `HeroCreator`, and `HeroExpress`; likewise vary catalog card composition and product-detail hierarchy. Avoid six duplicated business-logic implementations—extract data hooks and shared primitives, then vary the presentation.

## 1.2 WCAG AA contrast and dynamic Admin colors

The base theme status inks are generally well chosen against their corresponding `bgSurface` colours. A spot check of the declared palette values shows the fixed success/sale/danger text pairs in the six presets exceed 4.5:1 against the primary surface. That is a positive baseline; it does **not** establish AA compliance for every component, hero state, tinted surface, overlay, or user-selected Admin colour.

A concrete failure exists in the dynamic CTA foreground logic:

- `src/theme/contrast.ts`, `pickContrastForeground()` around lines 46–58, intentionally accepts white text at a 4.05:1 threshold for the default saturated blue.
- The default `#0284C7` against white is approximately **4.10:1**, below the WCAG AA 4.5:1 requirement for normal-size text. The helper's special case therefore chooses an attractive but non-compliant foreground for ordinary button labels.
- The server-side helper `pickAccessibleForeground()` in `server/security.ts` selects whichever of white or dark has the better ratio but does not independently enforce a 4.5:1 floor.
- `resolveBrandColorTokens()` in `src/theme/applyTheme.ts` applies the foreground helpers to `--brand-primary`, `--brand-accent`, and `--surface-tint`. `--on-surface-tint` chooses the better of two foregrounds but does not reject a tint/background pair that still falls short. `--status-success-ink` and `--status-sale-ink` are passed through as fixed preset values, so any new tinted/background use needs to be checked against the actual surface where it is rendered.

Other contrast considerations:

- The Admin palette editor in `src/components/AdminDashboardView.tsx` accepts arbitrary six-digit hex values and describes the output as auto contrast-checked. Current validation is syntactic (`#RRGGBB`), not a complete per-surface accessibility guarantee.
- `src/index.css` defines a global focus ring at approximately lines 347–349 using `--brand-primary`. Its visual contrast against every surrounding surface is not verified when the Admin changes that token.
- Several components use raw Tailwind feedback colours such as slate, emerald, and red overlays. Those are reasonable in a fixed design, but they bypass the semantic status token layer and are harder to adapt consistently across all six themes.

**Required implementation:** build one shared contrast utility used by both browser and server code. It must calculate WCAG relative luminance, return the selected foreground and its ratio, enforce **4.5:1 for normal text** and **3:1 for large text/UI graphics where applicable**, and either adjust the foreground/background or block the save with a useful explanation. Verify foregrounds against the final composited colour, not only the unblended hex input. Add a contrast matrix test for each theme's canvas, surface, raised surface, muted surface, hero surface, tinted surface, badge, sale/success/danger text, CTA text, and focus ring.

## 1.3 Theme flash, SSR hydration, and hardcoded colours

There is an intended SSR theme path: `server/seo.ts` builds route head metadata and inline CSS variables; `applySsrHeadToHtml()` writes `data-theme`, `data-theme-mode`, `data-hero-mode`, and the inline theme style into HTML. The self-hosted server in `server.ts` invokes it for non-API requests.

However, the current Vercel deployment path does **not** invoke that HTML handler:

- `server/vercel-entry.ts` creates `createApiApp()` and exports it as the Vercel function.
- `vercel.json` rewrites `/api/*`, `/sitemap.xml`, and `/robots.txt` to that function, but rewrites other page paths to static `/index.html`.
- The result is that Vercel storefront routes receive the generic static HTML from `index.html`, not the route-specific HTML emitted by `server.ts`/`server/seo.ts`.
- `ClientSeoAndAnalytics.tsx` applies `applyThemeToDocument()` in a React `useEffect`, after initial hydration. On Vercel, the static root starts with the default `:root` token values in `src/index.css`; a non-default saved theme can therefore flash the default theme before the effect updates the root.

`src/index.css` includes a transition mode (`data-theme-switching`) for interactive theme changes. That is useful for user-initiated theme switching, but it does not solve the initial-load flash. SSR token hydration is effectively correct only where `server.ts` is the HTML-serving path.

There are also direct colours that should be reviewed for tokenization: the shared CSS contains some intentional per-theme decoration, but UI components also use hard-coded feedback overlays and fixed dark backdrops. Keep deliberate decorative colours where they are part of the archetype; move user-facing status, border, backdrop, focus, and overlay colours into semantic tokens.

**Acceptance target:** a hard refresh on every route under each of the six themes must display the correct theme before the first paint, with no default-theme flash or server/client mismatch warning.

---

# 2. Mobile-first UX, touch ergonomics, and responsiveness

## 2.1 Breakpoint review matrix

This matrix is a source-based risk assessment, not a claim of completed physical-device/browser testing.

| Viewport | Hero carousel | Catalog and filters | Configurator / swap sheet | Comparison UI | Currency / Admin |
|---|---|---|---|---|---|
| **375 px** | Hero image stacks at 16:10; long build names and tab labels need wrapping checks. Secondary controls below 44 px are a concern. | Two-column product cards leave little title/price width. Long KES strings plus sale prices can collide or wrap poorly. Filter chips are horizontally scrollable in places. | Sticky bottom total/action consumes vertical space; 88vh swap sheet can cover most of the viewport. Candidate text, price, and 32 px action may be crowded. | Table deliberately has `min-w-[680px]` inside its own scroll region; comparison remains horizontally scrollable, but the first column and controls are narrow. | Footer-only currency selector is far from the shopping decision. Admin tabs wrap into a tall stack; several controls are 28–40 px high. |
| **390 px** | Similar to 375 px; small extra width does not resolve a two-column title/price problem for long names. | Same two-column trade-off; verify 3–5 digit KES totals and old/new price pairs. | Same fixed bottom bar and safe-area considerations. | Internal table scroll still required. Remove buttons are only 24 px. | Currency selector remains footer-bound; admin density remains high. |
| **768 px** | Tailwind `md` breakpoint is active. Hero carousel image/copy and slide tabs should be checked for tablet proportions. | A touch tablet enters `md` behavior: desktop quick-add is present but hidden until hover, while mobile quick-add is `md:hidden`. A touch user may not discover quick-add. | The main layout may still be in its pre-`lg` stacked mode, while the mobile fixed action bar remains visible. Ensure there is no sticky summary collision. | Modal switches to a larger shell, but the comparison table still requires horizontal scrolling. | Footer currency and narrow admin forms should be checked at tablet landscape/portrait. |
| **1440 px** | 58% hero image region and text region should retain deliberate balance; check extremely wide image crops. | 3-column catalog at `lg`; image and card text align, but ensure no awkward empty bands from different titles. | Right-hand summary sticks at `top-20`; verify it does not overlap the sticky header or become taller than the viewport. | Wide matrix should be comfortable; sticky first row/column stacking order needs validation. | Admin multi-column forms become dense; inspect label/input alignment and long tab rows. |

## 2.2 Specific source findings

### Hero Carousel — `src/components/HeroSection.tsx`

- The carousel auto-advances every 4,200 ms (around lines 320–327). The file includes pause behavior and the CSS honours `prefers-reduced-motion`, which is positive; ensure all interaction and keyboard states remain discoverable when motion is reduced.
- The slide image uses `aspect-[16/10]` on small screens and `sm:aspect-[16/9]`, then becomes an absolutely positioned 58%-wide desktop image (around lines 549–565).
- Each rendered slide image is currently marked `loading="eager"` with `decoding="sync"`. With multiple carousel slides this can force unnecessary image fetch/decode work and compete with the actual LCP image.
- Images use `object-cover`; this may crop product/build photography differently across source aspect ratios. There is no intrinsic width/height or visible focal-point metadata in this component.
- Hero primary actions are around 40 px on small screens and 44 px at larger widths; some secondary controls are 36 px.

**Fix:** only the initially active/visible slide should be eager and high priority. Use `loading="lazy"`, `decoding="async"` for inactive slides. Provide `width`/`height`, `sizes`, responsive `srcset` where source images permit, and configurable `object-position`. Make secondary hero controls 44 px on touch devices.

### Catalog and the 42-item collection — `src/components/CatalogView.tsx`, `server/app.ts`

- Product grid uses two columns by default and three at `lg` (around lines 684–719); each image frame is 4:3. This is workable but becomes cramped with long product titles, sale prices, and KES formatting at 375/390 px.
- `formatMoney()` in `src/lib/currency.ts` uses `Intl.NumberFormat('en-US', { style: 'currency', currency })` and rounds KES to zero decimal places. Large KES values are therefore full currency strings; the card's price group uses a baseline flex row with gap and no explicit narrow-screen stacking/wrapping (around `CatalogView.tsx:810–816`).
- A mobile quick-add is 40×40 px; the desktop quick-add is 36 px high and becomes visible on hover/focus. At 768 px, a touch-enabled tablet is classified as `md`, so the mobile button is hidden while the desktop quick-add remains hover-reveal. Use pointer/hover capability—not just viewport width—to choose the quick-add interaction.
- Several filter chips/buttons are 32 px high. Horizontally scrolling chips are acceptable when they retain clear affordances, but there must be a visible way to discover and reset active filters.
- The catalog fetch chain uses `.then(...).finally(...)` without a `.catch()` (around lines 81–100). A failed request can end loading while leaving no products, which then looks like the legitimate empty-filter result. Users cannot tell “no products match” from “the API failed”.
- The catalog API in `server/app.ts` filters the full active product set and returns all matches. There is no page/cursor limit or virtualization. Forty-two cards are not inherently too many, but image and DOM work can grow linearly as buyers add products.
- Search changes request immediately; there is no debounce or cancellation of in-flight network work beyond ignoring stale component updates.

**Fix:** add explicit loading/error/empty/success states, a 250–350 ms debounce or submit-based search, `AbortController` cancellation, and pagination/cursor support. At 375/390 px stack price rows when necessary, allow title and price to wrap without card overflow, and make touch quick-add at least 44×44 px. At 768 px, use `(hover: hover) and (pointer: fine)` before relying on hover-only affordances.

### Configurator and Swap Drawer — `src/components/BuildConfiguratorView.tsx`

- A sticky right-side tier summary uses `sticky top-20` around line 1397. Confirm it clears the sticky site header and does not become taller than the available viewport.
- The currency selector is only 28 px high around line 1411.
- The compact quantity buttons are 32×32 px around lines 1202–1214; the extra-item quantity buttons are 28×28 px around lines 1290–1300.
- The mobile sticky action bar is fixed to the bottom at z-index 30 around lines 1571–1594. It does not show an explicit safe-area inset in the inspected class/style, so iPhone home-indicator overlap should be checked.
- The Swap Drawer is a bottom sheet on small screens with `max-h-[88vh]` and internal scrolling, changing to a side drawer at `sm` around lines 1599–1613. It sets `role="dialog"` and `aria-modal`, and Escape closes it; the inspected flow does not implement a focus trap, focus restoration, or explicit body scroll lock.
- Swap candidate action buttons are 32 px high around line 1729. The product image is hidden below `sm`, increasing density of text and price in the narrow sheet.
- The configurator's mobile action bar and the shared comparison tray (if later wired) would need a deliberate z-index/offset contract. The comparison tray is fixed at z-40; the action bar is z-30.

**Fix:** add bottom padding using `env(safe-area-inset-bottom)`, reserve scroll space below the configurator content, move controls to 44×44 px on touch, and implement a reusable accessible dialog/bottom-sheet primitive with focus trap, initial focus, Escape, focus restoration, body scroll lock, and correct `aria-labelledby`. Ensure the sticky summary uses a viewport-aware `max-height` with its own scroll area.

### Product Comparison — `src/components/ProductComparisonModal.tsx`, `src/components/ComparisonTray.tsx`, `src/App.tsx`

- The modal has a useful internal horizontal scroll region, a 90vh maximum height, Escape handling, and body scroll lock. The table has `min-w-[680px]`; this is an intentional inner scroll surface, not necessarily document-wide overflow.
- The comparison row remove buttons are 24×24 px; modal header controls are 36 px high. The modal does not trap focus or restore focus to the invoking control.
- The tray is fixed at bottom 3 and z-40; its remove buttons are only 16×16 px.
- **Important functional finding:** `App.tsx` does not import/render the tray or modal and does not maintain comparison selection state. `CatalogView` does not wire a comparison selection action. The components exist in the repository but are currently orphaned, so the end-to-end comparison feature is not available through the normal storefront flow.

**Fix:** either finish the feature end-to-end (selection limit, tray count, compare modal, empty state, remove/clear actions, accessible keyboard control) or remove it from feature claims until complete. If wired, test z-index against the configurator action bar and cart drawer at mobile widths.

### Currency Selector and KES — `src/lib/currency.ts`, `src/components/ConditionalFooter.tsx`, `src/components/StoreHeader.tsx`

- Currency detection checks `navigator.language` for `ke`/`gb`, then defaults to USD. Currency selection is exposed in the footer; it is not a persistent header-level control.
- The footer select is 40 px high, but it can be far below the product list and purchase action.
- The configurator selector is 28 px high. Currency changes can alter price widths substantially.

**Fix:** expose currency in a persistent header/compact menu and keep the selected code near the product price/checkout summary. Add a narrow-width price style (for example, price on its own line, currency code/symbol grouped separately, tabular numerals, and `min-width: 0`). Do not silently shrink price text until unreadable.

### Admin Console — `src/components/AdminDashboardView.tsx`

- The Admin component is over 3,000 lines and combines auth, data loading, editor state, and nine tab sections in one view. This makes responsive review and maintenance difficult for a buyer.
- Tabs use a wrapping flex layout and are 36 px high around lines 996–1005. Theme cards change from one to two to three columns at responsive breakpoints.
- Many form inputs are 36–40 px, color pickers 40×40 px, and the help affordance is 28×28 px. The Admin screen has a high information density; the wrapping tab row can push content far down on narrow devices.

**Fix:** split Admin into tab components and shared form controls. On mobile, use a horizontally scrollable tab rail with clear selected state or a labelled section selector; keep controls at least 44 px where they are touch targets; use a compact read-only preview mode for buyers.

### FAQ and Community ergonomics

- `StorefrontFaqSection.tsx` accordion triggers are 56 px min-height, which is good. Topic tabs are 40 px, but the `tablist`/`tab` roles lack a complete `aria-controls`/`tabpanel` relationship and keyboard arrow navigation. Related links are 36 px high.
- `CommunityGalleryView.tsx` has a proper loading skeleton and an error state, which is good; topic filter controls are around 36 px. Share and clone actions are around 40 px.
- Community copy/share calls update the UI without robustly surfacing clipboard permission failure; ensure the UI says “Copied” only after the clipboard promise resolves.

---

# 3. Marketplace buyer and white-label readiness

## 3.1 How difficult is it to rebrand this for another niche?

The admin dashboard allows editing of store name, tagline, location, contact data, currency, social links, FAQ content, products, and builds. This is useful for an owner operating the existing Space Builds store. It does not yet constitute a clean white-label abstraction.

The domain assumptions remain in presentation and taxonomy:

- `src/components/AdminDashboardView.tsx` includes fixed category options such as “Workstations & Desktops”, “Laptops & Mobile Workstations”, “GPUs & Storage Hardware”, fixed swap-group keys such as `workstation_desktop`, `ai_gpu`, `monitor_display`, `creator_mic`, and build-oriented UI language.
- `src/components/BuildConfiguratorView.tsx` uses labels such as “Core Compute”, “Displays”, “Input & Control”, “Audio / Creative”, and “Power & Protection”. The swap zones and component terminology assume workstation/PC products.
- `src/components/HeroSection.tsx`, `CatalogView.tsx`, `CartDrawer.tsx`, `CommunityGalleryView.tsx`, and `StorefrontFaqSection.tsx` include copy such as “hardware”, “builds”, “components”, “bench-tested”, “3-year hardware warranty”, and Space Builds-specific reassurance.
- `src/App.tsx`, `index.html`, and `server/seo.ts` have default Space Builds / PC-and-workstation title and description assumptions.
- `server/store.ts` infers brand from the product name and contains SKU-specific sale overrides. The initial data and schema are workstation/hardware-oriented.

For a developer paying $79–$249, changing the store name and logo is not enough. Rebranding for custom bicycles, camera rigs, solar kits, audio systems, or industrial components would require hunting down copy, enums, slot zones, filters, seed content, and SEO descriptions.

## 3.2 Proposed `store.config.ts` abstraction

Create a typed top-level configuration which separates the reusable engine from vertical-specific language, categories, and feature decisions. Keep the file static and version-controlled for default branding; let runtime Admin settings override only the values meant to be editable in the database.

```ts
// src/config/store.config.ts
export type StoreVertical = 'pc-hardware' | 'custom-bikes' | 'camera-rigs' | 'solar-kits' | 'generic';

export interface StoreConfig {
  brand: {
    name: string;
    tagline: string;
    siteUrl: string;
    logoUrl?: string;
    defaultTheme: ThemeKey;
    defaultCurrency: CurrencyCode;
  };
  vertical: {
    id: StoreVertical;
    nouns: {
      item: string; itemPlural: string;
      bundle: string; bundlePlural: string;
      category: string; categoryPlural: string;
      slot: string; slotPlural: string;
    };
    categories: Array<{ id: string; label: string; icon?: string }>;
    compatibilityGroups: Array<{ id: string; label: string; allowedCategoryIds: string[] }>;
    configuratorZones: Array<{ id: string; label: string; displayOrder: number }>;
  };
  copy: {
    heroEyebrow: string;
    shippingPromise: string;
    warrantyLabel: string;
    returnsLabel: string;
    emptyCart: string;
    catalogEmpty: string;
  };
  seo: {
    titleTemplate: string;
    defaultDescription: string;
    organizationType: string;
    sameAs: string[];
  };
  features: {
    configurator: boolean;
    comparison: boolean;
    community: boolean;
    referrals: boolean;
    currencies: CurrencyCode[];
    readOnlyAdminDemo: boolean;
  };
}

export const storeConfig = {
  // Space Builds defaults here
} satisfies StoreConfig;
```

Implementation rules:

1. `store.config.ts` owns brand defaults, vertical vocabulary, category definitions, compatibility groups, navigation, trust copy, SEO defaults, and feature flags.
2. Seed data references stable IDs from this config; do not infer product taxonomy from labels or product-name prefixes.
3. Admin category and compatibility dropdowns are generated from config rather than constants embedded in `AdminDashboardView.tsx`.
4. Configurator zone labels are derived from vertical configuration, not fixed `TopologyZone` labels.
5. Product, category, and build copy uses the configured nouns and pluralisation helpers.
6. Runtime `storeProfile` can override name, tagline, contact details, colours, and policy text, but should not mutate core schema IDs or code enums.
7. Add at least three sample vertical configurations (Space Builds / camera rigs / solar kits) to prove the abstraction is real rather than Space Builds terminology moved into another file.

## 3.3 Missing marketplace essentials

| Buyer expectation | Repository status | Required work |
|---|---|---|
| Read-only `/admin` live-preview demo | Not found. `/admin` follows normal admin auth / first-claim path. | Add a separate demo mode backed by fixture data, with server-side read-only enforcement. |
| `npm run seed` | No `seed` script in `package.json`. | Add an idempotent seed/migration command, with a non-destructive default and explicit reset flag. |
| `.env.example` | Exists, but contains only blank `ADMIN_PASSCODE`, `SESSION_SECRET`, `APP_URL`. | Document required secrets, DB provider, payment adapter, public URL, email, and optional analytics settings. Never include real values. |
| Swappable DB adapter | `server/store.ts` owns file JSON read/write and global cache. | Introduce repository/data adapter interface; provide Postgres reference adapter and a local dev adapter. |
| Swappable payment adapter | No actual payment provider or webhook path was found. | Introduce provider-neutral checkout/session and webhook interface; provide at least one real provider adapter and a no-charge demo adapter. |
| Setup and deploy documentation | No root `README.md`; several internal `.md` planning docs exist. | Add buyer-first setup, rebrand, env, seed, demo, deployment, upgrade, and troubleshooting docs. |
| White-label demo content | Store seed and admin taxonomy assume PC hardware. | Include alternative niche seed/config examples and neutral fixture brand data. |

### Recommended adapter contracts

```ts
export interface StoreRepository {
  getStorefrontBootstrap(): Promise<StorefrontBootstrap>;
  listProducts(query: ProductQuery): Promise<PaginatedResult<Product>>;
  getProductBySlug(slug: string): Promise<Product | null>;
  createPendingOrder(input: CreateOrderInput): Promise<Order>;
  markOrderPaid(providerRef: string, eventId: string): Promise<void>;
}

export interface PaymentAdapter {
  createCheckout(input: PaymentCheckoutInput): Promise<PaymentCheckoutResult>;
  verifyWebhook(rawBody: Buffer, headers: Headers): Promise<VerifiedPaymentEvent>;
  refund?(input: RefundInput): Promise<RefundResult>;
}
```

A local JSON adapter may remain for disposable development, but must be explicitly labelled non-production. A production Vercel deployment must use a persistent external database and the selected payment provider. Payment status must only transition to paid after a verified provider event; never trust a browser redirect as proof of payment.

## 3.4 Read-only Admin demo design

Create a `/admin?demo=1` mode or distinct `/admin/demo` route that:

- Loads sanitized, deterministic fixture data, not the buyer's live store data or customer PII.
- Displays a persistent “Preview mode — changes are not saved” banner.
- Allows theme selection, palette changes, catalog browsing, FAQ editing previews, and store identity previews in client memory only.
- Disables all server mutation endpoints for demo sessions. Hiding buttons is not sufficient; server-side middleware must reject write requests.
- Cannot claim the production admin owner, write a customer, create or update orders, alter a real DB, or change live analytics integrations.
- Has a clear “Open setup guide” CTA for buyers.

---

# 4. Conversion UX and storefront polish

## 4.1 Current strengths worth preserving

- `CatalogView` has an understandable card anatomy, sale state, image frame, price, and quick-add action.
- `HardwareVisual` uses `object-contain` for real product photography and a vector fallback when images fail, reducing accidental stretching and giving broken-image states a designed fallback.
- `ProductDetailView` has a 4:3 image frame, sticky desktop image, product stock/SKU metadata, price hierarchy, and a strong 48 px primary purchase action.
- `CartDrawer` separates bundle lines, standalone products, discount rows, promo code, checkout form, and total summary.
- The configurator server-quotes the build as selections change, and `server/pricing.ts` enforces pricing and swap validation server-side. This is better than trusting client-submitted prices.
- `CommunityGalleryView` has skeleton/loading and error states; FAQ content is administered and has working accordion semantics.

## 4.2 Conversion gaps and fixes

### Product trust and purchase confidence

The FAQ section carries a clear warranty/returns message, and the configurator includes a shipping/warranty/next-steps layer. However, trust statements such as “3-Year Warranty”, “Bench-Tested”, and “2–4 business days” are fixed copy in components rather than a fully configurable, evidence-backed trust system. They may be false for another buyer's niche, region, fulfilment model, or supplier.

**Fix:** put all trust and delivery claims into `store.config.ts` / Admin settings and allow them to be disabled when not configured. A template must not ship with a buyer unknowingly promising a specific warranty or dispatch SLA.

### Cart loading, empty, and error states

`CartDrawer` requests a quote when opened and updates the quote when cart contents, currency, or promo input changes. The quote request currently catches errors without surfacing a dedicated error state. This can leave a stale/absent quote without clearly telling the buyer whether the cart is empty, still calculating, or failed.

**Fix:** distinguish `idle`, `loading`, `success`, and `error` quote states. Keep the cart lines visible while repricing, display the last successful quote with a “Updating…” indicator where safe, disable checkout on quote failure, and provide a retry action. Empty cart should have a browse CTA and not look like an API failure.

### Checkout semantics and order lifecycle

The checkout UI uses labels such as “Confirm Order” and displays “Total charged”, while `server/app.ts` stores the order with a confirmed status without an actual provider payment. This is not just polish; it is a buyer-trust and financial-integrity defect. The P0 payment adapter section above is a release gate.

**Fix:** show “Place order” only for true pay-on-delivery/manual invoice flows. For card/mobile wallet checkout show “Continue to secure payment”, use a pending order state, and show “Payment received” only after verified settlement. Include retry, cancellation, and payment-failed recovery paths.

### Bundle discount progress

The configurator has a visible tier meter, upcoming-tier hint, and price breakdown. This is useful conversion feedback. The mobile compact progress meter and sticky purchase bar should use the same progress value and label, and the cart should clearly explain how the saved amount was calculated. Avoid communicating a discount tier that the current server quote has not yet confirmed.

**Fix:** add `aria-valuenow`, `aria-valuemin`, `aria-valuemax`, and a text equivalent to the visual meter. Debounce or sequence quote updates so stale responses cannot overwrite newer selections. In the cart, show the threshold, current completion, and exact remaining units/eligible parts in plain language.

### Specs and parts discovery

The product detail view uses expandable technical spec groups and the configurator uses a replacement bottom sheet. There is no distinct, universally available “Specs & Parts drawer” in the inspected flow; avoid describing it as a completed drawer feature unless a separate implementation is added. On mobile, technical details can become a long vertical accordion, while the swap sheet prioritises text/price and hides the candidate image below `sm`.

**Fix:** keep a clear “Key specs” summary close to the price, then provide a labelled spec accordion or sheet with section anchors. In the swap sheet, retain a small thumbnail even on mobile, keep price and delta readable, and make each candidate action 44 px high.

### Image ratio, cropping, and visual consistency

`HardwareVisual` is a good foundation: real product photos use `object-contain`, and the card/detail layouts reserve a 4:3 frame. The hero intentionally uses `object-cover`, but has no per-image focal point and marks all slides eager. The product images do not expose `width`/`height` attributes in the shared component, so CSS aspect containers are doing the CLS prevention rather than intrinsic dimensions.

**Fix:** add image metadata (`width`, `height`, `alt`, `focalPoint`, optional `srcSet`) to product and hero records; render intrinsic dimensions; keep `object-contain` for packshots and only use `object-cover` for lifestyle/editorial imagery with configurable object position. Use a consistent fallback and avoid layout changes on error.

### Micro-interactions and feedback

Some clipboard actions optimistically show “Copied” even when the clipboard call is rejected (community share helper; configurator share handler also catches failure silently). Hover-first catalog quick-add and tiny close/remove controls are not ideal for touch.

**Fix:** make all success feedback dependent on the awaited operation; add a visible fallback “Copy link manually” path, `aria-live` messages for meaningful quote/discount events, and consistent pressed/focus/loading states for buttons.

---

# 5. Technical SEO, AEO, and Core Web Vitals

## 5.1 SEO implementation found

`server/seo.ts` is more complete than the static frontend alone suggests:

- It generates route-specific titles, descriptions, and canonical URLs.
- It creates `Organization` JSON-LD (with contact/address data).
- Product routes can receive `Product`, `Offer`, and `BreadcrumbList` JSON-LD; product-specific AEO FAQs can generate `FAQPage` JSON-LD.
- Build pages and storefront FAQ pages can generate FAQ structured data.
- It builds `sitemap.xml` from active categories, builds, products, and policy documents, and `robots.txt` disallows admin paths and advertises the sitemap.
- It injects theme CSS variables and the active theme key/mode into server-rendered HTML.

These are valuable features and should be retained.

## 5.2 Critical Vercel routing gap

The HTML SEO/SSR implementation is not on the Vercel request path currently described by the repository:

- `server.ts` invokes `applySsrHeadToHtml()` in its HTML catch-all, both in dev and self-hosted production.
- `server/vercel-entry.ts` only wraps `createApiApp()`; it does not serve the application HTML or call `applySsrHeadToHtml()`.
- `vercel.json` rewrites non-API page routes to `/index.html`, while API and sitemap/robots routes go to the function.
- `index.html` therefore remains the static metadata source for public Vercel routes. `ClientSeoAndAnalytics` updates title, description, and canonical after hydration, but client-side effects do not substitute for route-specific HTML metadata for crawlers and social previews.

**Impact:** product/category/build URLs can share generic static title/description/social metadata on Vercel; product `Product` JSON-LD and FAQ JSON-LD from `server/seo.ts` are not inserted into page HTML; a non-default theme can flash the default theme until React runs.

**Fix:** route public HTML through a Vercel-compatible SSR/prerender handler that calls `applySsrHeadToHtml()` for each request, or generate per-route HTML at build time for a controlled static catalogue. Keep `/api/*`, `/sitemap.xml`, and `/robots.txt` on the API handler. Add an automated test that fetches a product route from the production-like Vercel handler and asserts a route-specific title, canonical, Product JSON-LD, OG image, and theme token values are present in the initial HTML response.

## 5.3 Structured-data improvements

- Product `Offer.priceCurrency` is hard-coded to `USD` in `server/seo.ts`. That may be appropriate if the canonical price is USD, but the page must clearly expose the same canonical offer price/currency. If buyer-configured primary currency is supported, schema generation needs to use the configured canonical currency/value consistently.
- Organization schema would benefit from `logo`, verified `sameAs` profiles, and `contactPoint` where configured. Do not emit placeholders or invented ratings.
- Add `shippingDetails`, `hasMerchantReturnPolicy`, and `itemCondition` only when the buyer supplies valid values and the deployed store actually supports the policy.
- `aggregateRating` is not emitted. That is correct unless real review data exists; do not add fabricated ratings just to embellish rich results.
- Ensure FAQPage structured data represents visible, current FAQ content on the page and is not injected for hidden/inactive questions.

## 5.4 Client metadata and social sharing

`ClientSeoAndAnalytics.tsx` updates title, description, `og:title`, `og:description`, `twitter:title`, `twitter:description`, and canonical URL after navigation. It does not update an OG/Twitter image. `index.html` likewise has no `og:image`/`twitter:image` metadata.

**Fix:** add per-product and per-route social images with absolute URLs, dimensions, and alt text. Add a default brand-wide share image in `store.config.ts`; use product-specific images where available. Set `og:type` appropriately for product pages when supported.

## 5.5 Core Web Vitals and code splitting

- `HeroSection` uses eager/synchronous image loading for all carousel slides; change to one high-priority active image and lazy asynchronous decode for offscreen slides.
- `HardwareVisual` lazy-loads non-priority imagery and uses decoding async, which is a good base. Add intrinsic dimensions and responsive image delivery to eliminate layout uncertainty and reduce transfer size.
- Catalog filtering currently fetches every matched product without page limits. Add pagination/cursor support and avoid mounting all product cards as catalog size grows.
- `App.tsx` statically imports the Admin dashboard, configurator, product detail, gallery, and other large views. `AdminDashboardView.tsx` alone is roughly 3,000 lines. There is no route-level `React.lazy()`/dynamic import strategy visible in the inspected app composition.
- Defer Admin-only and comparison-only code until the route/feature is opened. Split product detail and configurator chunks; prefetch the next likely route on user intent rather than shipping all heavy views in the initial storefront bundle.
- Analytics scripts are deferred by a 1.5-second timeout, but this is not a consent manager. GA/Google Ads are inserted; Meta/TikTok IDs are placed on a global object, while event helpers only call existing `fbq`/`ttq` globals. The inspected component does not itself initialise the Meta/TikTok libraries. Add explicit adapter loaders and a consent-aware opt-in/opt-out lifecycle.

**Performance acceptance targets:** establish a reproducible Lighthouse baseline on mobile and desktop, then aim for Core Web Vitals “Good” thresholds in the field: LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1 at the 75th percentile. Also set route and asset budgets for initial JS, CSS, hero image transfer, and font loading; measure rather than assuming the 1.5-second analytics delay guarantees a fast page.

---

# 6. Prioritized remediation roadmap

The backlog below is ordered by launch risk. The issue IDs are stable labels intended to be pasted into a coding agent one phase at a time. Complete the acceptance criteria before moving an issue to Done.

## P0 — Critical: release blockers

### `P0-01` Stop exposing password-reset tokens

**Files:** `server/app.ts` (`POST /api/auth/forgot`, approximately lines 641–660); `server/security.ts` (`signPasswordResetToken`, `verifyPasswordResetToken`, approximately lines 131–178).

**Fix instructions:** remove `resetToken` from the public response. Generate a single-use, cryptographically random reset secret; store only a hashed token, customer ID, expiry, and consumed timestamp in persistent storage; send the token through a configured email/SMS provider; make responses generic to prevent email enumeration; throttle requests by account and IP; invalidate the token after a successful reset. Never return the secret to the requesting browser as proof of identity.

**Acceptance criteria:**
- [ ] `POST /api/auth/forgot` never returns a token or verification secret.
- [ ] Existing and non-existing emails receive indistinguishable public responses.
- [ ] A reset requires the separately delivered token and that token works once only.
- [ ] Expired, reused, malformed, and wrong-account tokens are rejected.
- [ ] Rate limits and security tests cover enumeration and token abuse.

### `P0-02` Replace Vercel `/tmp` JSON persistence with a durable database

**Files:** `server/store.ts` (`IS_SERVERLESS`, `RUNTIME_DATA_DIR`, `getDb()`, `saveDb()` around lines 80–99 and 1435–1579); `vercel.json`; new `server/adapters/*`.

**Fix instructions:** define a `StoreRepository` interface; implement a persistent database adapter (PostgreSQL recommended for hosted Vercel deployments); add migrations and transactions for orders, inventory, users, admin configuration, saved builds, FAQ data, and promotions. Keep JSON storage only as an explicitly named local/demo adapter. Do not use Vercel `/tmp` for durable state. Replace process-local global object mutations with atomic repository operations, concurrency controls, and transaction-safe order number generation.

**Acceptance criteria:**
- [ ] An Admin change written by one serverless invocation is visible to another invocation.
- [ ] A deployment/cold start does not reset orders, customers, catalogue edits, theme choices, or FAQs.
- [ ] Concurrent checkout/admin writes cannot silently overwrite one another.
- [ ] Database schema migration and seed commands are repeatable and tested.
- [ ] Production startup fails clearly when the required persistent DB configuration is missing; it does not quietly fall back to ephemeral JSON.

### `P0-03` Require a stable production session secret

**Files:** `server/security.ts` (lines 4–8 and session token signing/verification); `.env.example`; production startup in `server.ts` / `server/app.ts`.

**Fix instructions:** remove `EPHEMERAL_SESSION_SECRET` as a production fallback. Validate that `SESSION_SECRET` is present and sufficiently random (at least 32 bytes of entropy) during production startup. Use a secret manager for deployment; fail closed with a clear startup error. Keep a deliberately generated dev-only secret only in local development. Consider short-lived access tokens plus refresh/session revocation records in the persistent DB.

**Acceptance criteria:**
- [ ] Production refuses to start when `SESSION_SECRET` is absent or invalid.
- [ ] Tokens remain verifiable across independent function instances and cold starts.
- [ ] Secret rotation has a documented invalidation strategy.
- [ ] Tests prove that no random per-process secret is used in production.

### `P0-04` Implement real payment lifecycle or relabel checkout as a demo/manual order flow

**Files:** `server/app.ts` (`POST /api/orders/checkout`, around lines 416–530); `src/components/CartDrawer.tsx`; new `server/payments/*`.

**Fix instructions:** create a `PaymentAdapter` interface and implement at least one actual provider integration. Create orders as `pending_payment`; create a provider checkout session; verify provider-signed webhooks against the raw request body; make webhook handling idempotent; only then mark the order paid/confirmed and start fulfilment. Implement payment failure, cancellation, retry, and refund handling. Never tell users “Total charged” before verified payment. If the template intentionally ships with no provider, rename the action to a clearly labelled demo/manual-order action and do not claim payment readiness.

**Acceptance criteria:**
- [ ] No order is marked paid/confirmed solely because a browser posts the checkout request.
- [ ] Only a verified webhook can transition an order to paid.
- [ ] Replayed webhook events do not duplicate payment or order updates.
- [ ] Checkout UI accurately describes payment state and never says “charged” before provider confirmation.
- [ ] Test-mode purchase, decline, cancel, webhook replay, and retry flows pass.

### `P0-05` Close the first-admin-claim takeover window

**Files:** `server/app.ts` (`/api/admin/auth/status`, `/api/admin/auth/claim`, `/api/admin/auth/login`, around lines 821–852); `.env.example`; `server/store.ts` persistence.

**Fix instructions:** production must require a pre-provisioned admin passcode or a one-time, out-of-band setup secret; do not allow arbitrary public first-visitor claiming. If a claim flow is retained for local/demo use, make it development-only or gate it behind a high-entropy setup token, atomically consume that token in the persistent database, and disable it permanently after the first claim. Add distributed rate limiting to login/claim.

**Acceptance criteria:**
- [ ] A fresh production deployment cannot be claimed by an anonymous visitor.
- [ ] First-admin setup requires the deployment owner's secret or out-of-band action.
- [ ] Concurrent claims cannot create more than one owner.
- [ ] Claim endpoint is disabled after setup and after production bootstrap.

## P1 — High: required for a credible $79–$249 marketplace product

### `P1-01` Restore route-specific SSR metadata and theme tokens on Vercel

**Files:** `vercel.json`; `server/vercel-entry.ts`; `server/seo.ts`; `server.ts`; `index.html`; `src/components/ClientSeoAndAnalytics.tsx`.

**Fix instructions:** make all public HTML requests pass through a Vercel-compatible render/prerender handler that calls `applySsrHeadToHtml()`. Do not route public pages straight to static `index.html` unless each route is prerendered. Preserve API/sitemap/robots routing. Ensure the request hostname is canonicalized from a configured allowlisted `APP_URL`/`SITE_URL` rather than blindly trusting forwarded headers. Add the active theme's inline variables to the first response.

**Acceptance criteria:**
- [ ] Initial HTML for home, product, category, build, and FAQ routes contains route-specific title, description, canonical, schema, social image, and theme attributes.
- [ ] View-source (not only hydrated DOM) contains Product/Organization/FAQ structured data as applicable.
- [ ] Hard refresh on a non-default theme has no theme flash or React hydration warning.
- [ ] The non-canonical hostname redirects to the chosen canonical hostname.

### `P1-02` Enforce WCAG contrast for Admin-defined brand colors

**Files:** `src/theme/contrast.ts`; `src/theme/applyTheme.ts`; `server/security.ts`; `src/components/AdminDashboardView.tsx`; `src/index.css`.

**Fix instructions:** remove the 4.05 white-on-primary exception. Return a foreground with a measured ratio, enforce 4.5:1 for normal text, and validate actual combinations for primary CTA, accent text, tint panels, status badges, hero labels, borders, and focus rings. Share the same utility/fixtures between server and client. Add an Admin live contrast preview that reports ratios and offers a compliant alternative before saving.

**Acceptance criteria:**
- [ ] `#0284C7` does not use white normal-sized text when the measured ratio is below 4.5:1.
- [ ] Automated tests cover dark/light themes and extreme primary/accent/tint hex values.
- [ ] No saved brand palette can produce a known AA failure for supported semantic component pairs.
- [ ] The Admin editor shows the measured foreground ratio and the final chosen foreground.

### `P1-03` Introduce true layout variants for all six themes

**Files:** `src/theme/types.ts`; `src/theme/index.ts`; all six `src/theme/tokens/*.ts`; `src/components/HeroSection.tsx`; `src/components/CatalogView.tsx`; `src/components/ProductDetailView.tsx`; `src/index.css`.

**Fix instructions:** add `layoutVariant` to the preset type and map it to distinct visual compositions. Implement the six archetypes defined in Section 1.1 while sharing business logic, product data, and accessible base primitives. Make the catalogue card composition, hero hierarchy, and PDP details layout change in meaningful ways—not just radii, shadows, colour, and gaps.

**Acceptance criteria:**
- [ ] A six-theme visual comparison shows at least three visibly distinct layout primitives per theme (hero, catalogue card/grid, and PDP hierarchy).
- [ ] No duplicate business logic or copy-pasted pricing/cart logic is introduced.
- [ ] Each theme can be switched at runtime and on first server render.
- [ ] Each theme passes the same responsive and accessibility test suite.

### `P1-04` Add a typed white-label configuration layer

**Files:** new `src/config/store.config.ts`; `src/components/AdminDashboardView.tsx`; `src/components/BuildConfiguratorView.tsx`; `src/components/HeroSection.tsx`; `src/components/CatalogView.tsx`; `src/components/CartDrawer.tsx`; `src/components/CommunityGalleryView.tsx`; `src/components/StorefrontFaqSection.tsx`; `src/App.tsx`; `src/types.ts`; `server/store.ts`.

**Fix instructions:** implement the `StoreConfig` contract in Section 3.2. Move vertical nouns, category IDs, compatibility groups, configurator zone labels, navigation labels, trust claims, default SEO, and feature toggles out of hardcoded components. Replace fixed PC-only Admin options with config-derived options. Include camera-rig and solar-kit sample configs and seed examples.

**Acceptance criteria:**
- [ ] A buyer can rebrand a demo from PC hardware to camera rigs or solar kits by changing config and seed data, without editing React components.
- [ ] No Space Builds or PC-specific customer-facing wording remains outside the Space Builds sample config/seed.
- [ ] Stable config IDs are used for filtering and compatibility; visible labels can be translated/renamed safely.
- [ ] Build and type checks pass for at least three vertical configurations.

### `P1-05` Add read-only Admin demo mode

**Files:** `src/App.tsx`; `src/components/AdminDashboardView.tsx`; `server/app.ts`; new `server/demo/*` or demo adapter.

**Fix instructions:** add a separate demo route/mode using sanitized fixture data. Show a persistent unsaved-preview banner. Permit local preview changes in client memory, but enforce read-only server behavior for demo sessions. The demo must never call the production mutation endpoints.

**Acceptance criteria:**
- [ ] A marketplace buyer can preview Admin without creating/claiming an owner account.
- [ ] Theme/color/product/FAQ edits preview in the demo but reset on refresh.
- [ ] All demo write requests are rejected server-side, even if manually invoked.
- [ ] No real customer, order, email, or credential data appears in demo fixtures.

### `P1-06` Add persistent-store/payment adapter contracts and a complete environment guide

**Files:** `server/store.ts`; new `server/adapters/*`; `.env.example`; `package.json`; new `README.md`.

**Fix instructions:** add provider-neutral repository and payment interfaces, an environment schema validated on startup, and documentation for local/dev versus production adapters. Expand `.env.example` with comments and every supported setting: `APP_URL`/`SITE_URL`, `SESSION_SECRET`, `DATABASE_URL`, admin bootstrap secret, payment provider and credentials, webhook secret, email provider settings, and analytics IDs/consent options. Keep secrets blank or use visibly fake placeholders.

**Acceptance criteria:**
- [ ] Production environment validation lists all missing required variables before serving traffic.
- [ ] A buyer can follow README from clone to local boot, DB migration, seed, demo, and deployment without guessing.
- [ ] A provider can be swapped without editing cart or Admin UI components.
- [ ] No production deployment writes durable state to a local JSON file or `/tmp`.

### `P1-07` Fix touch targets and mobile overlay ergonomics

**Files:** `src/components/StoreHeader.tsx`; `src/components/CatalogView.tsx`; `src/components/BuildConfiguratorView.tsx`; `src/components/ProductComparisonModal.tsx`; `src/components/ComparisonTray.tsx`; `src/components/AdminDashboardView.tsx`; `src/components/StorefrontFaqSection.tsx`; `src/index.css`.

**Fix instructions:** raise all primary touch controls to 44×44 px or provide equivalent hit-area padding; make close/remove/quantity controls easier to hit; use pointer capability for hover-only quick-add; add safe-area bottom padding; coordinate sticky summary, mobile action bar, tray, cart, and modal z-index layers; implement proper dialog focus handling and scroll lock.

**Acceptance criteria:**
- [ ] At 375 and 390 px, there is no page-level horizontal overflow on home, catalog, PDP, configurator, cart, community, FAQ, or Admin.
- [ ] At 768 px touch mode, all important catalog actions are reachable without hover.
- [ ] At 1440 px, sticky summary and header never overlap.
- [ ] Bottom actions clear the iOS safe area and remain reachable with the virtual keyboard open.
- [ ] Modal/sheet focus enters, stays, and returns correctly; Escape and backdrop behavior are consistent.

### `P1-08` Make catalog fetch failure distinct from a true empty result

**Files:** `src/components/CatalogView.tsx`; `server/app.ts` (`GET /api/catalog/products`).

**Fix instructions:** add a fetch error state, retry button, request cancellation, debounce or explicit search submit, and server cursor/limit parameters. Keep filter state in the URL where useful so searches can be shared and navigated back to. Add pagination or incremental loading for larger catalogues.

**Acceptance criteria:**
- [ ] API failure shows an error message and retry action, not “No matching hardware found”.
- [ ] A legitimate zero-result filter has a separate empty state and reset action.
- [ ] Fast typing does not fire an unbounded request per keystroke.
- [ ] Catalogues larger than 42 products load incrementally without rendering every card at once.

### `P1-09` Finish or remove the product comparison feature

**Files:** `src/App.tsx`; `src/components/CatalogView.tsx`; `src/components/ComparisonTray.tsx`; `src/components/ProductComparisonModal.tsx`.

**Fix instructions:** wire comparison selection state into `App`, expose Compare controls on catalog cards, mount the tray/modal, implement a max-four selection policy, and fix focus/accessibility and touch targets. If the feature is not in the intended package scope, remove its unused components and do not advertise it.

**Acceptance criteria:**
- [ ] A shopper can select two to four products from catalog, open comparison, filter differences, remove one, clear all, and return to the same catalog state.
- [ ] The feature works with keyboard and touch and has a clear empty/minimum-product state.
- [ ] The tray does not collide with mobile sticky purchase controls or the cart.

### `P1-10` Correct FAQ tab semantics and clipboard feedback

**Files:** `src/components/StorefrontFaqSection.tsx`; `src/components/CommunityGalleryView.tsx`; `src/components/BuildConfiguratorView.tsx`.

**Fix instructions:** complete the FAQ tab pattern with `id`, `aria-controls`, `aria-labelledby`, and `role="tabpanel"`, and support arrow/Home/End keyboard navigation. Make clipboard success messages conditional on the awaited clipboard operation; provide a manual-copy fallback when permission is denied.

**Acceptance criteria:**
- [ ] FAQ filters pass keyboard and screen-reader interaction tests.
- [ ] Every tab controls exactly one associated panel.
- [ ] “Copied” only appears after a successful clipboard write.
- [ ] Clipboard denial produces a useful fallback rather than silent failure.

## P2 — Polish: raise perceived quality and long-term maintainability

### `P2-01` Improve hero and product image delivery

**Files:** `src/components/HeroSection.tsx`; `src/components/HardwareVisual.tsx`; product/hero seed data; `src/index.css`.

**Fix instructions:** use active-slide priority loading only, add source dimensions, `sizes`/`srcset`, focal point metadata, and consistent image fallback styling. Use `object-contain` for product packshots and `object-cover` only where the image is intended to crop.

**Acceptance criteria:**
- [ ] No visible CLS occurs when hero/catalog/detail images load or fail.
- [ ] Inactive carousel images do not compete with the LCP image.
- [ ] Mobile downloads receive appropriately sized assets.
- [ ] Every meaningful image has accurate alt text or is marked decorative.

### `P2-02` Improve price wrapping and persistent currency access

**Files:** `src/lib/currency.ts`; `src/components/StoreHeader.tsx`; `src/components/ConditionalFooter.tsx`; `src/components/CatalogView.tsx`; `src/components/ProductDetailView.tsx`; `src/components/CartDrawer.tsx`.

**Fix instructions:** provide a compact global currency control and a reusable price display that handles large KES values and old/new sale prices across 320–400 px widths. Consider locale config rather than hardcoding `en-US` formatting for every store.

**Acceptance criteria:**
- [ ] KES and other long-form currency labels never overlap, clip, or cause horizontal page overflow at 375/390 px.
- [ ] Currency is discoverable without scrolling to the footer.
- [ ] Currency formatting is tested for zero-decimal and two-decimal currencies.

### `P2-03` Add structured Open Graph images and expand Organization schema safely

**Files:** `index.html`; `src/components/ClientSeoAndAnalytics.tsx`; `server/seo.ts`; `store.config.ts`.

**Fix instructions:** provide a default share image, per-product Open Graph/Twitter image, image dimensions/alt fields, and verified Organization `logo`, `sameAs`, and `contactPoint` data. Use only real customer review data for ratings.

**Acceptance criteria:**
- [ ] Product and category share previews show the intended image, title, and URL.
- [ ] All JSON-LD validates against visible page content and contains no fabricated data.
- [ ] Canonical host is consistent across sitemap, canonical tags, and social URLs.

### `P2-04` Split route bundles and set performance budgets

**Files:** `src/App.tsx`; `vite.config.ts`; `package.json`; large component modules.

**Fix instructions:** use `React.lazy()`/dynamic import for Admin, configurator, PDP, community, policies, and comparison features; add suspense fallbacks; split admin tab components; add bundle analysis and budget checks in CI.

**Acceptance criteria:**
- [ ] Initial home storefront bundle does not include the full Admin editor or all secondary route components.
- [ ] Route chunks load only when needed and show stable loading fallbacks.
- [ ] Production build reports gzip/brotli JS and CSS budgets and fails when agreed thresholds are exceeded.

### `P2-05` Add analytics consent and implement configured pixel loaders

**Files:** `src/components/ClientSeoAndAnalytics.tsx`; analytics types; Admin analytics section.

**Fix instructions:** add a configurable consent mechanism for non-essential analytics/ads, explicit GA4/Google Ads/Meta/TikTok loaders, event deduplication, and an opt-out path. The current component defers GA/Google Ads but does not itself initialise the Meta/TikTok scripts whose IDs it publishes to a global object.

**Acceptance criteria:**
- [ ] Non-essential tags do not load before required consent is granted.
- [ ] Each configured provider is actually initialised once and can be disabled.
- [ ] Ecommerce events are not duplicated on route changes/re-renders.
- [ ] A buyer can test analytics in a non-production/test mode.

### `P2-06` Make the Admin dashboard easier to extend

**Files:** `src/components/AdminDashboardView.tsx`; new `src/components/admin/*`.

**Fix instructions:** split auth, overview loading, theme editor, store settings, currency/social, builds, catalog, orders, marketing, FAQ, legal, and guide into focused components. Extract typed form fields and mutation hooks. Do not change API contracts unnecessarily while refactoring.

**Acceptance criteria:**
- [ ] Each Admin tab is independently understandable/testable.
- [ ] API mutation state (loading/success/error) is consistent across sections.
- [ ] No existing Admin capability is lost in the refactor.
- [ ] Typecheck and API tests pass.

### `P2-07` Add accessibility, responsive, and end-to-end regression suites

**Files:** `package.json`; new `tests/e2e/*`; test configuration; relevant component tests.

**Fix instructions:** add Playwright (or equivalent) for the four required viewport widths and an axe-core accessibility pass. Include theme-switch coverage for all six presets, long KES prices, 42+ catalog items, modal/drawer interactions, form validation, offline/API-error paths, and keyboard navigation.

**Acceptance criteria:**
- [ ] CI runs 375×812, 390×844, 768×1024, and 1440×900 viewports on the key routes.
- [ ] Automated checks fail on page-level horizontal overflow.
- [ ] No serious/critical axe violations remain in tested routes.
- [ ] Contrast tests cover all supported theme and admin colour combinations.
- [ ] At least one full successful payment sandbox flow and one failed-payment recovery flow are covered after P0-04.

### `P2-08` Replace remaining hardcoded store copy with configurable, verifiable claims

**Files:** `src/components/HeroSection.tsx`; `src/components/CartDrawer.tsx`; `src/components/BuildConfiguratorView.tsx`; `src/components/StorefrontFaqSection.tsx`; `src/components/CommunityGalleryView.tsx`; `src/components/ConditionalFooter.tsx`; `store.config.ts`.

**Fix instructions:** move shipping windows, warranty durations, returns, stock language, “bench-tested” statements, and support availability into the buyer's configuration. Render a claim only when configured and verified by the owner.

**Acceptance criteria:**
- [ ] A niche demo can remove warranty/shipping statements without editing JSX.
- [ ] No default seed promises a delivery window, warranty, or return term that the demo store cannot substantiate.
- [ ] All trust copy is editable, optional, and reflected consistently across cart, FAQ, PDP, and footer.

---

## Recommended delivery phases for a coding agent

Use the following order to reduce rework:

1. **Phase A — Production safety:** complete `P0-01` through `P0-05`. Do not connect real customers/payments or advertise production readiness until tests pass.
2. **Phase B — Deployment correctness:** complete `P1-01`, `P1-06`, and `P1-08`. Make Vercel page routing, persistent storage, env validation, and catalog failure behavior deterministic.
3. **Phase C — Marketplace foundations:** complete `P1-04`, `P1-05`, and `P1-09`. Prove the product can be rebranded, previewed, and understood by a buyer who is not selling PCs.
4. **Phase D — Visual and mobile quality:** complete `P1-02`, `P1-03`, `P1-07`, and `P1-10`; then run `P2-07` at all four viewports and all six themes.
5. **Phase E — Polish and performance:** complete the P2 items for image delivery, SEO social images/schema, bundle splitting, analytics consent, Admin refactoring, and configurable claims.

## Marketplace launch gate checklist

- [ ] Password reset no longer discloses a reset secret.
- [ ] Production session keys are stable and required.
- [ ] Database state persists across serverless instances and deployments.
- [ ] Checkout has a real provider-backed payment lifecycle or is accurately labelled as a demo/manual-order flow.
- [ ] Admin cannot be claimed by an anonymous first visitor.
- [ ] Vercel serves route-specific metadata, JSON-LD, canonical links, and active theme tokens in the initial HTML.
- [ ] All six themes have genuine layout-level differentiation and pass contrast validation.
- [ ] White-label config supports at least Space Builds, camera rigs, and solar kits without JSX edits.
- [ ] Read-only Admin demo is available and cannot mutate production state.
- [ ] `npm run seed`, `.env.example`, migrations, and buyer-first README are complete.
- [ ] Mobile flows pass 375, 390, 768, and 1440 px responsive checks with no page overflow or touch-target blockers.
- [ ] Comparison is either fully wired and tested or removed from advertised features.
- [ ] Lighthouse/Core Web Vitals, accessibility, and payment sandbox checks are captured as release evidence.

---

## Final recommendation

Position the current repository as a **feature-rich storefront prototype / advanced starter**, not yet as a production-ready turnkey e-commerce template. The design-token work and commerce/configurator concepts are worth keeping. The first priority is to fix security, persistence, admin bootstrap, and the payment lifecycle; the second is to correct the Vercel SSR/SEO route; the third is to turn the current PC-specific application into a configurable multi-vertical product and make the six theme demos feel like genuinely different templates.

Once the P0 blockers are closed and the P1 acceptance criteria have automated evidence, the product will be in a much stronger position to justify a $79–$249 marketplace price. A buyer should be able to clone it, configure a new niche, seed a clean demo, preview the Admin safely, connect a database/payment provider, and deploy without editing business logic or discovering undocumented infrastructure assumptions.
