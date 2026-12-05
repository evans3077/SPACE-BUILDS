# Frontend Architecture Specification — Space Builds (`frontend.md`)

> **Documentation Rule:** This document defines the frontend architecture, rendering strategy, route map, component boundaries, theme/hex token system, performance/PageSpeed budget, and SEO/GEO/AEO/analytics integration structure in Markdown only. No application code belongs here.

---

## 1. Frontend Architecture Philosophy

Space Builds is engineered as a **server-driven, mobile-first** e-commerce frontend designed to maximize conversion, Average Order Value (AOV), template portability, and **90%+ Google PageSpeed Insights** scores.

### Core Architectural Principles
1. **Server-Driven Initial Render + Lightweight Hydration:** Primary storefront pages (Home, Category, Product Detail, Build Configurator, Policy Pages) render complete HTML and structured metadata on the server so search engines and AI crawlers (**SEO, GEO, AEO**) receive full content immediately. Only interactive islands (swap drawer, quantity steppers, cart drawer, currency switcher, admin editors) hydrate client-side.
2. **Zero Hardcoded Catalog or Brand Data:** Components consume server-provided payloads for categories, products, builds, swap pools, discount tiers, themes, hex colors, store identity, social links, currencies, and legal pages.
3. **Mobile-First Progressive Enhancement:** Built for `360px+` mobile viewports first, scaling cleanly across Tablet (`640px+`), Laptop (`1024px+`), and Large Desktop (`1280px+`) without horizontal overflow or layout shifts.
4. **Performance-Safe Motion:** Heavy scripts and enhanced tech animations stay **dormant / lazy-loaded until needed** so initial paint and Core Web Vitals stay fast.

### Recommended Reference Stack
- **Framework:** Next.js (App Router) + TypeScript (React Server Components for SEO/GEO/AEO and 90%+ PageSpeed Insights; focused Client Components only for interactive configurator drawers/steppers).
- **Styling & Theme Tokens:** Tailwind CSS + CSS Custom Properties (`data-theme` attribute for the 6 themes + server-injected validated hex variables).

---

## 2. Route & Page Architecture

### Public Storefront Routes
| Route | Purpose & Primary Responsibilities | Rendering Strategy |
| :--- | :--- | :--- |
| `/` | **Home:** Conversion-first Hero spotlighting the 6 Primary Builds with instant CTAs, Category Quick-Grid, Featured Storefront Deals, Secondary *Mobile & Phone Ecosystem* section, Trust Bar, and Conditional Footer | Server-Rendered + Interactive Hero Tabs |
| `/builds/[slug]` | **Custom Build Configurator:** Direct target from Hero CTAs—Dynamic Setup Visualizer, Category-Grouped Slots, Inline Same-Category Swap Sheet/Drawer, Multi-Item/Extra Additions, Sticky Tiered Discount Meter, Build Naming/Saving, plus SEO/GEO/AEO Spec & FAQ Sections | Server-Rendered Shell + Client Configurator Island |
| `/shop` & `/categories/[slug]` | **Catalog & Faceted Discovery:** Browsable 7-category electronics catalog with search, brand/price/spec filters (VRAM, RAM, refresh rate, color gamut, ports), and regional currency pricing | Server-Filtered + URL-Synced Client Filters |
| `/products/[slug]` | **Standalone Product Page:** Spec table, gallery, stock status, storefront promo pricing, `Add to Cart`, mandatory **Related Add-On Items** shelf (e.g., laptop → 3-screen extender, mouse, bag, stylus), plus Product SEO/GEO/AEO & FAQ blocks | Server-Rendered + Related Add-On Action Island |
| `/cart` & `/checkout` | **Unified Cart & Checkout:** Handles standalone items + grouped custom builds (including extra/multi-unit items), separates **Build Tier Discounts** from **Storefront Sale Discounts**, applies regional currency, and preserves referral attribution | Dynamic Client/Server-Validated Flow |
| `/policies/[slug]` | **Legal & Compliance Pages:** Admin-editable *Return Policy*, *Privacy Policy*, and *Terms of Service* rendered cleanly from DB templates | Server-Rendered |

### Customer Portal Routes
| Route | Purpose & Features |
| :--- | :--- |
| `/auth/login`, `/auth/register`, `/auth/reset` | Accessible mobile-first sign-up, login, and password recovery |
| `/account` | Tabbed portal: **Orders & Live Tracking**, **Saved/Named Builds** (one-tap resume), **Personalized Promos**, **Customer Insights & Savings**, and **Refer & Earn** (referral link/code, admin-defined commission rules summary, earnings ledger) |

### Admin Workspace Routes
| Route | Purpose & Features |
| :--- | :--- |
| `/admin` | Store overview & quick setup status checklist for template buyers |
| `/admin/catalog` | Categories, products, specs, storefront sales, and related-item cross-sell pairings |
| `/admin/builds` | Custom builds manager (Primary Hero vs. Secondary placement, slots, strict category-matched swap pools, completion discount tiers, per-build SEO/GEO/AEO fields) |
| `/admin/appearance` | **6-Theme Switcher** (*Orbital Command* default + 5 switchable patterns) and **Validated Hex Color Editor** |
| `/admin/store-setup` | DB-backed Store Profile (location, physical address, contacts, about copy), Multi-Currency rules (`USD`, `GBP`, `KES`, etc.), Conditional Social Media Handles, and Legal/Return Policy editors |
| `/admin/marketing` | Open-Book Referral Bonus Rule Editor + lightweight ID/key inputs for **GSC, Bing, GA4, Meta Pixel, TikTok Pixel, and Google Ads** |
| `/admin/guide` | **Built-In Comprehensive Admin Guide** (searchable operational documentation + step-by-step walkthroughs for zero-developer independence) |

---

## 3. Component Architecture & State Boundaries

### A. Shell & Conditional Chrome
- **`StoreHeader`:** Brand logo/title from Store Profile, responsive category navigation, instant search trigger, active currency badge/selector (`USD`/`GBP`/`KES`), account link, and cart counter.
- **`ConditionalFooter`:**
  - Displays Store Profile details (location, physical address, support phone/email, short store bio) and Policy links (`Return Policy`, `Privacy`, `Terms`).
  - **Conditional Social Bar:** Inspects confirmed social handles from server config. If `0` accounts are confirmed, the social bar does **not** render at all. If `N` accounts (e.g., `2`) are confirmed, renders **only** those `N` platform icons with accessible labels.

### B. Hero & Storefront Conversion Modules
- **`HeroBuildSpotlight`:** Renders the 6 Primary Builds (*AI Workforce, Developer's Dream, Home Office Setup, Gamer Setup, Graphic Designer, Content Creator*) with concise spec pills, max tier savings indicator, and an **instant CTA** (`Launch Build`) navigating directly to `/builds/[slug]`. Zero cramped checkout controls inside the hero banner.
- **`SecondaryMobileEcosystemBand`:** Lower-priority storefront section presenting the 7th *Mobile & Phone Ecosystem* bundle cleanly below the PC/workstation hero fold.
- **`RelatedAddOnsStrip`:** Attached to every standalone product view; displays cross-sell accessories (e.g., 3-screen laptop extender, mouse, bag, stylus) with one-tap `+ Add` feedback.

### C. Dynamic Build Configurator Components
- **`BuildTopologyVisualizer`:**
  - Compact role-based visual summary organized into 5 hardware zones: *Compute*, *Display Array*, *Input & Desk*, *Audio/Lighting/Studio*, *Power & Protection*.
  - **Zero-Clutter Multi-Unit Scaling:** When a shopper adds a 2nd or 3rd monitor (e.g., in *Graphic Designer*), the *Display Array* zone renders a compact multi-display stack badge (`×2`, `×3` or grouped mini-tiles) rather than duplicating full-height product cards.
- **`BuildSlotGroupList`:**
  - Groups build items cleanly by category slot (collapsible on mobile).
  - Each slot row displays: Role title, active product thumbnail/name/1-line spec, unit price, **`Swap`** trigger, and **`- / +` quantity or `+ Add Extra`** controls (where multi-unit is enabled).
- **`CategoryLockedSwapDrawer`:**
  - Renders as a **Bottom Sheet** on mobile and a **Slide-Over Drawer** on desktop.
  - Fetches/displays **only** products belonging to that slot's matching/compatible category pool (e.g., monitors only for a monitor slot—never keyboards for a desktop slot).
  - Applies swaps immediately into active build state with optimistic UI feedback and instant server/pricing sync.
- **`TierProgressMeter`:**
  - Sticky bottom bar on mobile; sticky summary rail on desktop.
  - Visualizes completion ratio (`5 / 10 items · 50%`), active tier badge (`3% Bundle Discount`), next-tier prompt (`Add 1 more item for 5% off`), and separate breakdown lines for **Storefront Sale Savings** vs. **Build Tier Discount**.
- **`BuildOwnershipBar`:**
  - Inline custom build naming input, **Save Build** (persists locally for guests and to account when logged in to reduce cart abandonment), **Share Build Link**, and **Add Complete Build to Cart**.

### D. State Management Separation
| State Type | Where Managed | Purpose |
| :--- | :--- | :--- |
| **Server / Authoritative Data** | Server-side fetch + cache revalidation | Catalog, build definitions, swap pools, tier rules, active theme, hex palette, store profile, currencies, policies, SEO/GEO/AEO |
| **Working Build Draft** | Lightweight client store + URL/local persistence | Instant swap responsiveness, multi-monitor quantity updates, custom build naming, zero-loss return across refreshes |
| **Cart & Checkout State** | Client sync + server-validated pricing endpoint | Preserves build groupings, extra items, regional currency, and distinct Storefront vs. Tier Discount calculations |
| **UI Ephemeral State** | Local component state | Swap drawer open/closed, mobile nav drawer, active filter chips, inline `?` Admin Guide popovers |

---

## 4. Theme Engine (6 Patterns) & Hex Color Token Pipeline

### Single-Active Theme Switching
- The frontend supports the **6 design patterns** defined in `design.md`:
  1. `orbital-command` (**Default Active**)
  2. `studio-minimalist`
  3. `esports-rig-lab`
  4. `modular-blueprint`
  5. `warm-creator`
  6. `mobile-express`
- **Zero Style Collision:** Only the **single currently active theme** from server config is mounted/applied (via scoped `data-theme` attribute and theme-specific layout/token bundle). Activating a new theme in Admin cleanly replaces and deactivates the previous theme.

### Validated Admin Hex Color Skinning
- Admin-defined hex colors (`primaryHex`, `accentHex`, `surfaceTintHex`) are validated (`#RRGGBB`) and injected as root CSS custom properties during server render.
- **Automatic Contrast Safety:** A lightweight contrast helper calculates relative luminance for each custom hex and assigns `--on-primary` / `--on-accent` (`#FFFFFF` or `#0F172A`) automatically, guaranteeing WCAG AA legibility regardless of the buyer's chosen brand colors.

---

## 5. Performance, PageSpeed Insights (90%+) & Tech Animations

Every frontend decision is governed by a strict **90%+ PageSpeed Insights** budget across **Performance, Accessibility, Best Practices, and SEO**.

### Core Web Vitals Guardrails
- **LCP (≤ 2.5s):** Hero build spotlight media uses `fetchpriority="high"`, eager loading, responsive `srcset`, and WebP/AVIF formats; below-the-fold catalog/ecosystem images use `loading="lazy"`.
- **CLS (≤ 0.1):** Explicit `width`/`height` or `aspect-ratio` containers on every card image, reserved height for sticky tier bars, and `font-display: swap` with metric-matched fallback fonts.
- **INP (≤ 200ms):** Minimal hydration footprint, debounced search inputs, non-blocking optimistic swap state updates, and zero heavy main-thread work during user taps.
- **FCP & TTFB:** Server-rendered HTML with clean critical CSS inlined and non-critical chunks code-split per route.

### Performance-Safe Tech Animations
- **CSS-First GPU Transitions:** Card elevation, swap highlight pulses, drawer slide transitions, and tier progress bar fills use `transform` and `opacity` only.
- **Dormant Heavy Motion:** Any enhanced tech animation (e.g., subtle hero grid pulse, topology connection glow, or tier-milestone celebration) stays **inactive and unbundled until user interaction or viewport entry**, and is skipped entirely when `prefers-reduced-motion: reduce` is active.

### Accessibility Essentials
- Semantic HTML landmarks (`header`, `nav`, `main`, `section`, `footer`), single `<h1>` per route, accessible `aria-label` attributes on swap/stepper buttons, focus trapping inside drawers/modals, keyboard Esc/Tab support, `aria-live="polite"` announcements when swapping items or unlocking a discount tier, and ≥ `44×44px` tap targets on mobile.

---

## 6. SEO, GEO, AEO & Lightweight Analytics Injection

### Server-Rendered Discovery Layers
- **SEO:** Server-rendered `<title>`, `<meta name="description">`, canonical `<link>`, OpenGraph/Twitter tags, dynamic XML sitemap & `robots.txt` consumption, and JSON-LD (`Organization`, `BreadcrumbList`, `Product`, `Offer`, `ItemList`).
- **GEO (Generative Engine Optimization):** Clean semantic spec tables, structured use-case summaries ("Who this build is for", "Key hardware rationale"), and comparison blocks rendered as plain crawlable HTML so AI search engines cite Space Builds accurately.
- **AEO (Answer Engine Optimization):** Direct-answer spec highlights and collapsible Q&A / FAQ blocks per build and product paired with `FAQPage` JSON-LD schema.

### Admin-Ready Analytics & Pixel Loader
- Reads configured IDs/keys from server store settings—rendering **nothing** for unconfigured providers:
  - **Search Console Meta Verification:** Injects `<meta name="google-site-verification">` (Google Search Console) and `<meta name="msvalidate.01">` (Bing Search Console) directly in server `<head>` when present.
  - **Deferred Marketing & Analytics Tags:** Loads **GA4**, **Meta Pixel**, **TikTok Pixel**, and **Google Ads** scripts asynchronously/deferred after initial paint so PageSpeed LCP/INP are preserved, dispatching clean e-commerce events (`view_item`, `customize_build`, `add_to_cart`, `begin_checkout`, `purchase`).

---

## 7. Multi-Currency & Built-In Admin Guide Frontend Patterns

- **Multi-Currency Display:** A lightweight currency context formats all catalog prices, build subtotals, tier savings, and checkout totals using `Intl.NumberFormat` according to the active region/selected currency (`USD`, `GBP`, `KES`, etc.) with consistent tabular numerals (`tabular-nums`) to prevent layout jitter.
- **Built-In Admin Guide UI:**
  - Dedicated `/admin/guide` documentation center organized by merchant workflow (*Getting Started, Store Profile & Currencies, Managing Products & Related Items, Creating Custom Builds & Swap Pools, Tiered Discounts vs. Sales, Themes & Hex Colors, SEO/GEO/AEO, Analytics & Pixels, Open-Book Referrals, Legal Policies*).
  - Contextual `?` help triggers embedded directly next to complex admin form fields, opening slide-over instructions without forcing the store owner to leave their active edit screen.
