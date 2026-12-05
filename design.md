# Space Builds — Visual & UX Design Specification (`design.md`)

> **Documentation Rule:** This document defines visual hierarchy, layout structure, interaction states, and UX design specifications in Markdown only. No application code or implementation scripts belong here.

---

## 1. Design Philosophy & Mobile-First System

Space Builds is designed **mobile-first** for electronics, PC, workstation, and peripheral shoppers who browse and buy on phones as well as tablets, laptops, and wide desktop displays.

### Core UX Pillars
1. **Conversion & AOV First:** Every screen prioritizes clarity, trust, momentum, and low friction from discovery to bundle completion—minimizing drop-off and cart abandonment.
2. **Instant Hero-to-Build Entry:** The hero highlights the **6 primary custom builds** (*AI Workforce, Developer's Dream, Home Office Setup, Gamer Setup, Graphic Designer, Content Creator*) with immediate CTAs that take shoppers straight into the selected build configurator without forcing multi-step detours or cramming checkout forms into the hero banner.
3. **Secondary Mobile Ecosystem Placement:** The **Mobile & Phone Ecosystem** bundle (*phones, tablets/pads, protective cases, smartwatches, and related accessories*) sits in a secondary/lower-priority section so the core PC/workstation hero remains crisp and focused.
4. **Full Catalog + Related Add-Ons:** Standard storefront product views remain prominent alongside custom builds, pairing every item with contextually relevant add-ons (e.g., a laptop paired with a 3-screen laptop extender, wireless mouse, protective bag, or stylus pen).
5. **Ownership & Tiered Bundle Clarity:** Shoppers can personalize and track their setup while seeing clear progress toward admin-configured **tiered bundle discounts** (e.g., 50% of build items = 3% discount, scaling up to 10% at 100% completion), visually separated from standard storefront sale badges so the value of adding more items is unmistakable.
6. **Performance & Accessibility Standards:** Layouts follow accessible contrast, 44×44px minimum mobile tap-target sizing, semantic hierarchy, and speed-conscious visual rules aligned with Core Web Vitals (**LCP, INP, CLS, FCP, TTFB**) and **90%+ PageSpeed Insights** targets.

### Responsive Breakpoint Behavior

| Breakpoint | Navigation & Hero | Build Configurator Layout | Product Grid & Related Items |
| :--- | :--- | :--- | :--- |
| **Mobile (Default / Base)** | Compact top bar + search/cart/currency; single-column hero spotlight with thumb-reachable persona tabs & instant CTAs | Vertical slot stack + **sticky bottom tier-progress bar**; inline swaps open in a **bottom sheet**; collapsible detail accordions | 2-column compact cards or 1-column spec cards; horizontal swipeable related add-ons |
| **Tablet** | Expanded top bar; hero spotlight with 2×3 persona selector grid | Balanced side-by-side build preview and slot list where space allows; slide-over swap drawer | 2–3 column adaptive grid for catalog & related items |
| **Laptop & Large Desktop** | Full category bar + search + currency/account/cart; split hero spotlight + 6 persona selector cards | **2-column split:** Sticky Dynamic Setup Visualizer + Tier Summary Panel on one side; Category-Grouped Build Slots on the other | 3–4 column catalog grid, richer spec comparison views, and uncrowded add-on shelves |

---

## 2. The 6 Switchable Design Patterns (Theme System)

Space Builds includes **6 distinct design patterns/themes** so template buyers and admins can adapt the storefront's visual personality without rebuilding the store.

### Theme Switching & Default State Rules
* **Default Active Theme:** **Theme 1 (*Orbital Command*)** is always active by default on initial setup until an admin explicitly activates another theme.
* **Clean Theme Deactivation:** Activating any theme cleanly deactivates the previously active theme so styles, layout rules, and visual tokens never collide or stack unintentionally.
* **Separate from Store Identity & Hex Colors:** Admin store profile details (location, physical address, contact numbers/emails, store description) live in store setup rather than counting as theme options, while **brand hex color customization** (`#RRGGBB` validated and paired with WCAG-compliant contrast text) applies cleanly across whichever theme is active.

### Overview of the 6 Design Patterns

| # | Theme Name | Default State | Visual Mood & Surface Style | Hero & Build Layout Character | Best Suited For |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1** | **Orbital Command** | **Active by Default** | Crisp dark-slate and high-contrast light surfaces, fine technical grid lines, clean telemetry/spec pills | Split/spotlight hero with fast persona switching and direct `"Launch Build"` CTAs | Flagship Space Builds look; balanced conversion, clarity, and speed |
| **2** | **Studio Minimalist** | Inactive (Switchable) | Bright light surfaces, generous whitespace, calm editorial typography, subtle hairline dividers | Clean horizontal hero showcase with structured build cards and quiet spec tags | Minimalist hardware stores and clean productivity setups |
| **3** | **Esports & Rig Lab** | Inactive (Switchable) | High-contrast dark mode, angled/chamfered accents, bold performance/FPS/VRAM callouts | High-impact hero spotlight highlighting *Gamer Setup*, *AI Workforce*, and *Content Creator* | Gaming rigs, high-wattage systems, and enthusiast gear |
| **4** | **Modular Grid / Blueprint** | Inactive (Switchable) | Technical schematic/grid aesthetic, numbered build slots, structured spec blocks | Bento-style hero tiles linking straight to each build's slot configurator | Power users, developers, and multi-component shoppers |
| **5** | **Warm Creator & Workspace** | Inactive (Switchable) | Warm neutral tones, inviting desk-environment framing, soft rounded elevation cards | Lifestyle-oriented hero connecting desks, lighting, audio, and displays to builds | Creators, graphic designers, and home-office buyers |
| **6** | **Compact Mobile-First Express** | Inactive (Switchable) | Ultra-streamlined vertical flow, compact tier/summary strip, fast-scan cards | Focused mobile-first hero switcher with prominent instant CTAs and minimal chrome | Mobile-heavy traffic and rapid, low-friction build-to-cart flows |

---

## 3. Dynamic Build Visualization (Swapping & Multiple Monitors Without Clutter)

A central UX challenge in custom PC and workstation builders is keeping the interface **clean, scannable, and uncrowded** when shoppers customize their setup—especially when swapping components or adding multiple units of the same item/category (such as a **Graphic Designer** adding a **2nd or 3rd monitor**).

### Rules for Non-Crowded Build Visualization
1. **Strict Same-Category Swapping:** A shopper can swap a suggested item only for another item in a **matching/compatible category** (e.g., swapping a 34" MSI monitor for a 27" HP or Dell monitor—never swapping a desktop for a keyboard). Swap actions open inline via a **Bottom Sheet (Mobile)** or **Slide-Over Drawer (Desktop)** without losing place in the build.
2. **Multi-Unit Grouping & Quantity Badges (`x2`, `x3`):** When a shopper adds extra items or multiples of the same item/category (e.g., 2 or 3 monitors), the UI **groups or stacks them cleanly** inside one collapsible category group (e.g., `Displays & Screens · 3 selected`) with clear quantity badges and unit/line totals rather than flooding the screen with giant duplicate cards or stretching the page endlessly.
3. **Compact Slot & Visual Zone Summary:**
   * Each build slot clearly shows: **Category/Slot Role**, **Selected Item**, **Swap Trigger**, **Quantity / `+ Add Extra` Controls**, and **Price**.
   * A compact **Hardware Topology Visualizer** (Core Compute, Display Array, Input & Desk, Audio/Lighting/Studio, Power & Protection) adapts smoothly—for instance, switching a Display Zone from a single screen to a compact Dual/Triple-Screen array chip row without exploding layout height.
4. **Live Tiered Bundle Discount Meter:** Displays current build completion percentage, unlocked or next tier threshold (e.g., `5 of 10 items · 50% → 3% off`, scaling up to `100% → 10% off`), and motivating next-item prompts in a concise sticky bar/panel that updates immediately as items are added, swapped, or removed.
5. **Clear Separation of Discounts:** Clearly labels **Build Tier Discounts** (earned by build completion) separately from **Storefront Sale / Promotional Discounts** so shoppers understand why adding another item increases their bundle savings.
6. **Build Ownership & Continuity:** Shoppers can name their build (e.g., *"Alex's 3-Screen Studio"*), save it to their account, or resume seamlessly—keeping engagement high and reducing cart abandonment.

---

## 4. Performance-Safe Tech Animations

Visual motion should reinforce Space Builds' modern hardware/tech identity while protecting fast load times and **90%+ PageSpeed Insights** performance.

* **Purposeful & Subtle:** Use light, GPU-composited transitions (`transform` and `opacity` only—such as smooth drawer/panel reveals, subtle state highlights when selecting a build, swapping an item, or hitting a tier milestone, and clean tab/theme transitions) rather than heavy continuous animations or layout-shifting effects.
* **Deferred / On-Demand Activation:** Heavy or non-essential scripts/animations stay dormant until needed, triggered by user interaction, or activated on viewport intersection so initial page load, LCP, INP, CLS, and mobile responsiveness stay fast.
* **Reduced-Motion Respect:** Honor `prefers-reduced-motion: reduce` so users who prefer minimal motion experience clean, immediate state changes.

---

## 5. Conditional UI States

Several interface elements adapt dynamically based on server-driven configuration and confirmed admin data—never showing empty placeholders or broken icons.

### Conditional Social Media Footer Icons
* **Zero Confirmed Accounts:** If no social media accounts are added and confirmed in the admin panel, **no social media icons appear** in the footer.
* **Partial / Specific Accounts (e.g., 2 Accounts):** If an admin enters and confirms handles for specific platforms (such as TikTok and Instagram, or YouTube and Facebook), **only those confirmed icons render** in the footer—unconfigured platforms remain hidden.

### Multi-Currency & Store Identity States
* **Active Currency Display:** Prices and tier savings reflect the active currency (e.g., **USD, GBP, KES**) resolved by shopper region/selection with consistent formatting across cards, configurator slots, and checkout summaries.
* **Admin Store Profile & Legal Links:** Header/contact/footer sections display the admin-configured store identity (location, physical address, phone/email, and store summary) alongside editable **Return Policy**, **Privacy Policy**, and **Terms & Compliance** links without interfering with theme selection.

---

## 6. Standalone Catalog, Customer Portal & Built-In Admin Guide UX

* **Product Listings & Related Add-Ons:** Every standard product page presents clean specs, pricing, stock/delivery clarity, and a **"Complete This Setup / Related Add-Ons"** strip (e.g., pairing a laptop with a 3-screen extender, wireless mouse, bag, and stylus pen) with one-tap `+ Add` actions.
* **Customer Account Portal:** Mobile-friendly tabs for **Order Tracking**, **Saved Builds**, **Personalized Discounts**, **Shopping Insights**, and **Refer & Earn** (shareable referral link/code and flexible commission status).
* **Built-In Admin Guide UX:** Integrated inside the Admin Dashboard as a searchable **Admin Guide** hub plus inline `?` help tips beside key settings (tier rules, strict swap pools, SEO/GEO/AEO fields, theme switcher, hex colors, Search Console/GA4/pixel IDs, and open-book referral settings) so template buyers operate independently.

---

## 7. Visual Art-Direction Reference (Theme Mockup Guide)

> *Modern e-commerce website UI design for "Space Builds", a PC, workstation, laptop, monitor, and electronics store, styled in the `[Orbital Command / Studio Minimalist / Esports & Rig Lab / Modular Grid / Warm Creator & Workspace / Compact Mobile-First Express]` theme. Show a desktop and mobile responsive view featuring a conversion-first hero section with 6 persona custom builds (AI Workforce, Developer's Dream, Home Office Setup, Gamer Setup, Graphic Designer, Content Creator) and clear instant CTAs leading to each build, plus a clean build configurator view showing category-matched item swapping (e.g., swapping a 34-inch monitor for a 27-inch display), multi-item additions (such as 2 to 3 monitors grouped cleanly without clutter), and a bundle discount progress bar. Crisp typography, clean hierarchy, high legibility, no watermark or lorem ipsum clutter.*
