# Functional & Non-Functional Requirements — Space Builds (`requirements.md`)

> **Documentation Rule:** This document specifies testable functional and non-functional requirements for Space Builds in Markdown only. No application code belongs here.

---

## Part 1: Functional Requirements

### FR-1: Full E-Commerce Catalog & Related Add-Ons
- **FR-1.1 Dynamic Categories:** The system shall support hierarchical, server-driven product categories and subcategories (starting with the 7 core categories in `categories_and_builds.md`), fully manageable by admins without code changes.
- **FR-1.2 Catalog Browsing & Filtering:** Shoppers shall be able to browse categories, search products, and filter by brand, price range, availability, and hardware specifications (e.g., VRAM, RAM, refresh rate, color gamut, connectivity).
- **FR-1.3 Mandatory Related Add-On Cross-Sells:** Every product listing page shall display contextually related add-on items (e.g., a laptop displaying a 3-screen laptop extender, wireless mouse, protective bag, and stylus pen) with one-tap Add-to-Cart capability.
- **FR-1.4 Standalone & Unified Checkout:** Shoppers shall be able to purchase standalone catalog items, customized builds, or both in a single unified cart and checkout flow.

### FR-2: Conversion-First Hero & Custom Build Discovery
- **FR-2.1 Primary Hero Builds:** The hero section shall spotlight admin-prioritized primary builds (initially the 6 core builds: *AI Workforce, Developer's Dream, Home Office Setup, Gamer Setup, Graphic Designer, Content Creator*).
- **FR-2.2 Instant Direct CTAs:** Each hero build shall provide a direct CTA that routes the shopper straight to that exact build's configurator page without intermediate redirects or cramped checkout forms inside the hero banner.
- **FR-2.3 Secondary Bundle Placement:** Builds marked as `Secondary` priority by the admin (such as the 7th *Mobile & Phone Ecosystem* bundle) shall render in a dedicated secondary storefront section rather than competing inside the primary hero spotlight.
- **FR-2.4 Zero Hardcoding:** Admins shall be able to create, edit, reorder, toggle visibility, and change placement tier (`Primary Hero` vs. `Secondary`) of any build dynamically through data.

### FR-3: Interactive Build Configurator & Anti-Gaming Integrity
- **FR-3.1 Slot-Based Configuration:** Each build shall consist of admin-defined hardware/accessory slots (e.g., Core Machine, Primary Display, Keyboard, Mouse, Audio/Lighting).
- **FR-3.2 Strict Category-Matched Swapping:** Shoppers shall be able to swap any slot's suggested item inline for another alternative **strictly within the same or admin-approved matching category** (e.g., 34" MSI monitor ↔ 27" HP or Dell monitor). Cross-category swaps (e.g., desktop PC ↔ keyboard) shall be blocked both in the UI and server-side validation.
- **FR-3.3 Multi-Unit & Extra Item Additions:** Shoppers shall be able to increase item quantities or add extra items within supported categories (e.g., a Graphic Designer adding a 2nd or 3rd monitor) without leaving the configurator, with clean grouped UI representation.
- **FR-3.4 Ownership Controls:** Shoppers shall be able to name their custom build, save/bookmark builds to their account, and resume or share configurations to reduce cart abandonment.

### FR-4: Pricing, Tiered Bundle Discounts & Multi-Currency
- **FR-4.1 Admin-Configured Tiered Discounts:** Admins shall be able to define completion-based discount tiers per custom build (e.g., `50%` of build items → `3%` off; `60%` → `4%–5%` off; `100%` → `10%` off).
- **FR-4.2 Checkout Inclusion of Added Items:** Extra items and multi-unit additions attached to a build shall remain part of that build and factor into completion/bundle pricing at checkout.
- **FR-4.3 Separation from Storefront Sales:** Build tier discounts shall be tracked, calculated, and displayed independently from regular catalog/storefront sales discounts, with clear admin rules governing precedence/stacking.
- **FR-4.4 Regional Multi-Currency:** Prices, discounts, and checkout totals shall display in the shopper's regional currency (e.g., **USD, GBP, KES**) with region detection and manual currency switching backed by admin-configured rates/rules.

### FR-5: Customer Accounts, Insights & Open-Book Referrals
- **FR-5.1 Authentication:** Shoppers shall be able to sign up, log in, reset passwords, and manage their profile securely.
- **FR-5.2 Order Tracking & History:** Authenticated customers shall view order history and live fulfillment/tracking updates.
- **FR-5.3 Personalized Promotions & Insights:** Authenticated customers shall receive personalized discount codes/offers and view personal activity/savings insights (orders placed, bundle savings earned).
- **FR-5.4 Open-Book Referral Commission System:** Customers shall receive shareable referral links/codes to earn commissions on referred orders, while admins retain open-book control to configure commission types (percentage/flat), rates, tiers, attribution windows, and eligibility rules in the database.

### FR-6: Commercial Template Controls, Store Identity & Admin Guide
- **FR-6.1 6 Switchable Design Themes:** The system shall ship with 6 distinct themes (*Orbital Command [Default], Studio Minimalist, Esports & Rig Lab, Modular Grid / Blueprint, Warm Creator & Workspace, Compact Mobile-First Express*).
- **FR-6.2 Single-Active Theme Lifecycle:** *Orbital Command* shall remain active by default; activating another theme shall cleanly deactivate the previously active theme so only one theme is active at a time.
- **FR-6.3 Validated Hex Color Customization:** Admins shall be able to set brand hex colors (`#RRGGBB`) with input validation and automatic accessible foreground contrast pairing so custom colors never cause visual breakage or runtime errors.
- **FR-6.4 Separate DB Store Profile:** Admins shall manage store name, location, physical address, contact phone numbers/emails, and "About the Store" content in the database independently of the 6 design themes.
- **FR-6.5 Conditional Social Media Footer Icons:** Admins shall enter and confirm social media handles/URLs (e.g., TikTok, Instagram, Facebook, YouTube). The footer shall display **only** confirmed accounts (0 confirmed = 0 icons rendered; 2 confirmed = only those 2 icons rendered).
- **FR-6.6 Legal & Return Policy Foundations:** The template shall provide admin-editable Return Policy, Privacy Policy, and Terms & Compliance pages with clear pre-launch placeholder templates.
- **FR-6.7 Built-In Admin Guide:** The Admin Dashboard shall include a comprehensive, structured **Admin Guide** covering all storefront, build, discount, theme, SEO/GEO/AEO, currency, referral, analytics, and policy workflows so store owners need no permanent developer support.

### FR-7: SEO, GEO, AEO & Analytics/Pixel Hooks
- **FR-7.1 Per-Build & Per-Product SEO / GEO / AEO:** Every custom build and product shall expose admin-editable fields for:
  - **SEO:** Custom slug, meta title, meta description, canonical URL, OpenGraph/Twitter metadata, structured `Product`/`Offer`/`ItemList` JSON-LD.
  - **GEO:** Authoritative use-case summary, entity context, structured spec comparison attributes for AI search synthesis/citations.
  - **AEO:** Structured FAQ / Q&A pairs (`FAQPage` JSON-LD) and direct-answer snippets.
- **FR-7.2 Lightweight Analytics & Marketing Pixel Hooks:** Admin settings shall provide simple, non-over-engineered input fields for IDs/verification keys for:
  - **Google Search Console**
  - **Bing Search Console**
  - **Google Analytics 4 (GA4)**
  - **Meta Pixel**
  - **TikTok Pixel**
  - **Google Ads**

---

## Part 2: Non-Functional Requirements

### NFR-1: Performance & Google PageSpeed Insights (90%+ Target)
- **NFR-1.1 PageSpeed Threshold:** Primary storefront pages (Home, Category, Product Detail, Build Configurator) shall target **≥ 90% scores** across all four Google PageSpeed Insights categories: **Performance, Accessibility, Best Practices, and SEO**.
- **NFR-1.2 Core Web Vitals:**
  - **LCP (Largest Contentful Paint):** ≤ 2.5s on mobile (hero media prioritized, explicit dimensions, WebP/AVIF delivery).
  - **INP (Interaction to Next Paint):** ≤ 200ms (snappy inline swaps, quantity steppers, and tier recalculations).
  - **CLS (Cumulative Layout Shift):** ≤ 0.1 (strictly reserved space for images, badges, and sticky bars).
  - **FCP & TTFB:** Fast server-driven initial HTML response and non-blocking CSS/font delivery (`font-display: swap`).
- **NFR-1.3 Deferred & Performance-Safe Animations:** Technology-themed animations shall use GPU-composited properties (`transform`, `opacity`), and heavy/non-essential scripts shall remain dormant/lazy-loaded until user interaction or viewport entry.

### NFR-2: Mobile-First Responsiveness & Accessibility
- **NFR-2.1 Multi-Device Support:** UI shall be designed mobile-first (`360px+`) and scale smoothly across mobile, tablet, laptop, and large desktop (`1440px+`) without horizontal overflow.
- **NFR-2.2 Accessibility (WCAG 2.1 AA):** Semantic HTML landmarks, keyboard navigability, visible focus states, screen-reader labels on dynamic swap/stepper controls, minimum 4.5:1 text contrast (enforced even with custom admin hex colors), ≥ 44×44px mobile touch targets, and `prefers-reduced-motion` support.

### NFR-3: Server-Driven Architecture, Security & Integrity
- **NFR-3.1 Server-Driven Delivery:** Catalog, build definitions, store profile, themes, SEO/GEO/AEO metadata, and policies shall be server-driven so updates propagate immediately and crawlers receive complete HTML/JSON-LD.
- **NFR-3.2 Server-Side Validation:** All category-matched swap checks, tiered bundle discount calculations, referral commission attribution, and admin hex color inputs shall be validated server-side to prevent tampering or invalid state.
- **NFR-3.3 Multi-Tenant / Template Portability:** All merchant-specific config lives in database/environment configuration rather than hardcoded source files, enabling clean resale and deployment across different buyers.
