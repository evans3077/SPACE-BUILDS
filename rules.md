# Project Rules & Collaboration Standards — Space Builds (`rules.md`)

> **Purpose:** This file defines the working rules, documentation standards, commercial template guardrails, progress-tracking protocol, and session discipline for the **Space Builds** project. Treat this file as the operational baseline across planning, design, and architecture sessions.

---

## 1. Documentation, `progress.md` & Scope Discipline
- **Markdown-First Planning & Design:** Keep project planning, UX/UI design, and system architecture documented in structured Markdown files (`project_overview.md`, `categories_and_builds.md`, `scope.md`, `requirements.md`, `design.md`, `frontend.md`, `backend.md`, `plan.md`, and `progress.md`) before writing production application code.
- **Dedicated `progress.md` Control File:** Maintain a `progress.md` file dedicated to showing the live progress of the project:
  - Always retain the complete project plan from zero to finish inside `progress.md`.
  - Update `progress.md` ASAP whenever a new instruction arrives: inspect where in the overall plan the project currently stands, create a focused short-term plan in `progress.md`, and mark short-term items as finished once completed.
  - Always treat `progress.md` as a reference point both **before** and **after** doing any work, and follow it consistently as the guiding path to success.
- **No Unrequested Code Bloat:** When working in documentation/planning mode, write clear specifications, schemas, flows, and rules in Markdown rather than dumping unrequested application code or scaffolding.
- **Single Source of Truth & File Hygiene:** Keep related specifications consistent across documents, remove redundant or duplicate seed/reference files when consolidating, and preserve clear version/progress tracking.

---

## 2. Storefront & Custom Build Product Rules
- **Conversion & AOV First:** Design the storefront and **6 Primary Hero Custom Builds** (*AI Workforce, Developer's Dream, Home Office Setup, Gamer Setup, Graphic Designer, Content Creator*) to drive high conversion, psychological ownership, and higher Average Order Value (AOV) with minimal cart abandonment.
- **Instant Hero-to-Build Entry:** Provide clear, immediate CTAs on hero custom builds that route shoppers straight into the exact build configurator without cluttering hero banners with full checkout forms.
- **Secondary Mobile Ecosystem Bundle:** Keep the **7th bundle** (*Mobile & Phone Ecosystem*: phones, tablets/pads, protective cases, smartwatches, charging/audio gear) in a secondary/lower-priority placement so the core PC/workstation hero stays focused.
- **Full Catalog + Related Add-Ons:** Support full standalone catalog browsing across all store categories, pairing every product with relevant add-on suggestions (e.g., pairing a laptop with a 3-screen laptop extender, mouse, bag, or stylus pen).
- **Strict Same-Category Item Swapping:** Restrict item swaps in a build strictly to **matching/compatible categories** (e.g., monitor for monitor, mouse for monitor? no—mouse for mouse, never a desktop for a keyboard) so bundle rules remain fair and cannot be gamed.
- **Frictionless Multi-Item & Extra Additions:** Allow shoppers to add extra items or multiple units of the same item/category (such as adding a 2nd or 3rd monitor in a Graphic Designer build) and include them cleanly in bundle pricing and checkout.
- **Tiered Bundle Discounts Separate from Storefront Sales:** Support admin-configured completion-based bundle discount tiers (e.g., 50% completion → 3% off, scaling up to 10% off at 100% completion), kept distinct from standard storefront sales and calculated authoritatively on the server.

---

## 3. Search, AI Discovery, Speed & Quality Standards
- **Server-Driven Data:** Keep catalog items, build slots, swap rules, discount tiers, store settings, and metadata server-driven so updates stay fast, reliable, and easy to index.
- **SEO, GEO & AEO Readiness:** Support per-build and per-product customization and structured metadata for **SEO** (Search Engine Optimization), **GEO** (Generative Engine Optimization), and **AEO** (Answer Engine Optimization).
- **Mobile-First & PageSpeed 90%+:** Build **mobile-first** across mobile, tablet, laptop, and desktop viewports, targeting **90%+** PageSpeed Insights scores across performance, accessibility, best practices, and SEO.
- **Performance-Safe Tech Animations:** Keep tech-inspired motion subtle, accessible (honoring reduced-motion preferences), and deferred/on-demand so heavy scripts never slow initial page loads.

---

## 4. Commercial Template, Admin Autonomy & Conditional UI Rules
- **100% Data-Driven & 5–7 Switchable Themes:** Nothing critical should be hardcoded. Provide **5 to 7 switchable design themes** with the **original/default theme active initially** and clean deactivation of the previous theme whenever a new theme is activated.
- **Separate Store Identity & Validated Hex Colors:** Store profile data (location, physical address, contact numbers/emails, store description) is stored separately from the 5–7 design themes, and admin brand hex colors must validate cleanly before applying.
- **Multi-Currency, Analytics Hooks, Open-Book Referrals & Legal Foundations:**
  - Support regional multi-currency (such as **USD**, **GBP**, **KES**) and customer accounts (order tracking, personalized promotions, insights, and referrals).
  - Provide clean, lightweight configuration hooks for **Google Search Console**, **Bing Search Console**, **Google Analytics 4**, **Meta Pixel**, **TikTok Pixel**, and **Google Ads**.
  - Keep **referral bonus rules** flexible/configurable ("open book") rather than hardcoded, and provide editable **return policy / legal compliance** structures plus a self-sufficient built-in **Admin Guide**.
- **Conditional Social Footer Icons:** Render social media icons in the footer **only** for accounts added and confirmed by the admin (0 confirmed accounts = 0 icons shown; 2 confirmed accounts = only those 2 icons shown).
