# Project Scope — Space Builds (`scope.md`)

> **Documentation Rule:** This document defines project boundaries, deliverables, template buyer responsibilities, and out-of-scope constraints in Markdown only. No application code belongs here.

---

## 1. Scope Summary
**Space Builds** is a commercial, resellable, **server-driven**, **mobile-first** e-commerce website template for electronics, PCs, workstations, laptops, monitors, components, creator gear, and mobile accessories. The product scope covers the customer storefront, conversion-first Hero Custom Builds, full catalog with cross-sells, customer portal with open-book referrals, an admin management suite with a built-in Admin Guide, and multi-theme/localization controls.

---

## 2. In-Scope Deliverables

### A. Storefront & Product Catalog
- **7 Data-Driven Top-Level Categories** (*Computers & Systems; Core PC Components; Monitors & Displays; Input & Peripherals; Streaming, Audio & Creator Gear; Connectivity, Power & Workspace Accessories; Mobile, Tablets & Wearables*) and nested subcategories.
- **Full Product Listings:** Search, category/spec filtering, stock status, pricing in active regional currency, and **Related / Cross-Sell Add-On Items** displayed on every product listing (e.g., laptop → 3-screen laptop extender, wireless mouse, bag, stylus pen).
- **Cart & Checkout Flow:** Unified cart supporting standalone catalog products, customized builds, multi-unit additions, and transparent discount/currency breakdowns.

### B. Conversion-First Hero & Custom Builds Engine
- **Primary Hero Spotlight (6 Core Builds):** *AI Workforce, Developer's Dream, Home Office Setup, Gamer Setup, Graphic Designer, Content Creator*—with instant CTAs routing directly into each exact build configurator (without cramming checkout forms into the hero).
- **Secondary Placement (7th Bundle):** *Mobile & Phone Ecosystem* (phones, tablets/pads, protective cases, smartwatches, chargers/audio) positioned below primary hero priority.
- **Dynamic Build Configurator:**
  - **Strict Same-Category Inline Swapping** (e.g., monitor ↔ monitor, mouse ↔ mouse; never desktop ↔ keyboard).
  - **Multi-Item & Extra Additions** (e.g., Graphic Designer adding a 2nd or 3rd monitor), visually grouped without clutter and factored into bundle pricing at checkout.
  - **Admin-Configured Tiered Bundle Discounts** (e.g., 50% completion → 3% off, up to 100% → 10% off), strictly separate from standard storefront sales discounts.
  - **Ownership & Anti-Abandonment Features:** Build naming, saving/resuming, live tier-completion meter, and transparent savings summary.

### C. Customer Accounts, Tracking & Open-Book Referrals
- Customer sign-up and login.
- Real-time order tracking and order history.
- Personalized discounts and member promotions.
- Customer activity & savings insights dashboard.
- **Open-Book Referral Program:** Shareable referral links/codes with flexible commission/bonus structures configured by each template buyer/admin.

### D. Commercial Template Engine & Admin Operations
- **100% Data-Driven & Server-Driven Architecture:** Zero hardcoded catalog items, builds, categories, swap pools, discount tiers, or store details.
- **6 Switchable Design Themes:** *Orbital Command* (active by default), *Studio Minimalist*, *Esports & Rig Lab*, *Modular Grid / Blueprint*, *Warm Creator & Workspace*, and *Compact Mobile-First Express*—with clean single-active-theme switching (deactivating the previous theme).
- **Validated Hex Color Customization:** Admin-entered brand hex colors safely applied across the active theme.
- **Separate DB Store Profile:** Location, physical address, contact numbers/emails, and store bio (not counted among the 6 themes).
- **Regional Multi-Currency:** Automatic/selectable currency localization (e.g., **USD, GBP, KES**).
- **Conditional Social Media Footer Icons:** Render strictly for confirmed admin social accounts (0 confirmed = 0 icons; 2 confirmed = only those 2 icons).
- **Legal & Return Policy Foundations:** Admin-editable templates/placeholders for Return Policy, Privacy Policy, and Terms & Compliance.
- **Built-In Comprehensive Admin Guide:** Integrated operational documentation empowering template buyers to run the store without permanent developer support.

### E. Discovery (SEO, GEO, AEO), Performance & Analytics Hooks
- **Google Standards & 90%+ PageSpeed Insights Target:** Performance, Accessibility, Best Practices, and SEO optimization (LCP, INP, CLS, FCP, TTFB) including **performance-safe tech animations** (heavy scripts kept inactive/deferred until needed).
- **Per-Build & Per-Product SEO / GEO / AEO:** Admin-editable metadata, FAQ/Q&A blocks, AI-citation-ready summaries, and JSON-LD structured data.
- **Lightweight Admin-Ready Analytics & Pixel Hooks:** Clean ID/key fields for **Google Search Console**, **Bing Search Console**, **Google Analytics 4 (GA4)**, **Meta Pixel**, **TikTok Pixel**, and **Google Ads**.

---

## 3. Out-of-Scope / Explicit Exclusions

1. **No Hardcoded Store Content:** No single-merchant branding, fixed prices, hardcoded social links, or uneditable builds baked into code.
2. **No Locked Payment/Shipping Vendor Coupling:** Template provides clean checkout and order-state boundaries rather than hardcoding proprietary merchant accounts or regional courier contracts; buyers connect their preferred payment processor at deployment.
3. **No Heavy Always-On 3D/WebGL Configurators:** No heavy 3D CAD/game-engine rendering loops or bloated animation libraries that degrade mobile load speed below the **90%+ PageSpeed Insights** target.
4. **No Cross-Category Build Swapping:** Swapping incompatible categories inside a build slot (e.g., swapping a desktop PC for a keyboard) is explicitly prohibited to protect bundle discount integrity.
5. **No Hardcoded Referral Payout Model:** Referral payouts/commissions will never be locked to a single fixed percentage or rule—must remain open-book/admin-configurable.
6. **No Unrequested Storefront AI Chatbots:** Unless explicitly requested later, no AI assistant widgets or chatbot overlays will be added to the shopper UI.
7. **No Application Code During Planning:** Per `rules.md`, all work remains strictly in Markdown planning and design documents until design and architecture are complete.

---

## 4. Template Buyer Pre-Launch Responsibilities
Because Space Builds is delivered as a turnkey commercial template, each template buyer/store admin is responsible before launch for:
1. Populating/importing their store profile (address, contacts, about copy) and finalizing Return Policy & Legal Terms.
2. Selecting one of the 6 design themes (or keeping *Orbital Command*) and setting their brand hex colors.
3. Configuring regional currencies, payment/shipping integrations, and referral commission rules.
4. Adding products, category-matched swap pools, custom builds, SEO/GEO/AEO content, and optional Search Console / GA4 / Pixel IDs.
