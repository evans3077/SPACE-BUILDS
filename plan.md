# Brainstorming & Planning Roadmap — Space Builds

This file tracks our structured brainstorming and documentation progress according to `rules.md`. No application code is written during this phase.

## Phases

### Phase 1: Store Categories, Personas & Core Pillars *(Completed)*
- [x] Capture Space Builds commercial template vision, conversion-first hero + instant CTAs, server-driven principle, and 100% data-driven architecture in `project_overview.md`
- [x] Define 7 top-level e-commerce categories and standalone product **related-item pairings** (e.g., laptop → 3-screen extender, mouse, bag, stylus) in `categories_and_builds.md`
- [x] Research hardware, display, peripheral, and accessory needs for all **6 Primary Hero Builds** (*AI Workforce, Developer's Dream, Home Office Setup, Gamer Setup, Graphic Designer, Content Creator*) plus the **7th Secondary Bundle** (*Mobile & Phone Ecosystem*)

### Phase 2: Overall UX & Visual Design (`design.md`) *(Completed)*
- [x] Define Space Builds mobile-first visual philosophy and responsive breakpoint strategy across mobile, tablet, laptop, and desktop
- [x] Design Conversion-First Hero with instant build CTAs and secondary placement for the Mobile Ecosystem bundle
- [x] **Dynamic Build Visualization:** Define non-crowded setup visualization, multi-unit grouping (`x2`, `x3` monitors), and strict same-category inline swap sheets/drawers
- [x] **Performance-Safe Tech Animations:** Specify subtle GPU-composited transitions, dormant/on-demand heavy script loading, and reduced-motion respect
- [x] Document all **6 Switchable Design Themes** (*Orbital Command [Default], Studio Minimalist, Esports & Rig Lab, Modular Grid / Blueprint, Warm Creator & Workspace, Compact Mobile-First Express*), clean deactivation on switch, hex color skinning, and conditional footer social icons

### Phase 3: Scope & Requirements (`scope.md`, `requirements.md`) *(Completed)*
- [x] Define explicit in-scope deliverables, out-of-scope boundaries, and template buyer pre-launch responsibilities in `scope.md`
- [x] Document formal functional (`FR-1` to `FR-7`) and non-functional (`NFR-1` to `NFR-3`) requirements in `requirements.md`

### Phase 4: Frontend Architecture (`frontend.md`) *(Completed)*
- [x] Document server-driven SSR + lightweight hydration strategy for PageSpeed 90%+ and SEO/GEO/AEO crawlability in `frontend.md`
- [x] Define complete public, customer portal, and admin route map
- [x] Specify mobile-first component architecture (`HeroBuildSpotlight`, `BuildTopologyVisualizer`, `BuildSlotGroupList`, `CategoryLockedSwapDrawer`, `TierProgressMeter`, `RelatedAddOnsStrip`, `ConditionalFooter`)
- [x] Define 6-theme single-active switcher, validated hex color contrast pipeline, deferred animation/pixel loading, multi-currency display, and built-in Admin Guide UI patterns

### Phase 5: Backend Architecture (`backend.md`) *(Completed)*
- [x] Document 100% server-driven database schema across Catalog/Cross-Sells, Custom Builds/Slots/Swap Pools/Discount Tiers, Template Engine (6 themes, hex colors, store profile, currencies, conditional socials, legal policies, analytics IDs, Admin Guide), and Customer/Order/Open-Book Referral entities in `backend.md`
- [x] Define authoritative server-side engines: Strict Category-Matched Swap Validator, Dual-Discount Pricing Engine (Storefront Sales vs. Build Tiers), Atomic Theme Switcher, Open-Book Referral Lifecycle, and SEO/GEO/AEO + Cache Invalidation service
- [x] Specify public storefront, customer portal, and admin API contracts alongside security and payment/shipping adapter boundaries

## Documentation Suite Complete
All core planning and design Markdown files requested in `rules.md` are now drafted and ready for stakeholder review:
- `rules.md`
- `project_overview.md`
- `categories_and_builds.md`
- `design.md`
- `scope.md`
- `requirements.md`
- `frontend.md`
- `backend.md`
- `plan.md`

## Local Demo & Test Assets
- `public/assets/aistudio/space_builds_test_catalogs_space_builds_test_catalog_981b43a5.json` (36-SKU JSON seed covering all 7 categories, 6 primary builds + secondary mobile ecosystem, swap groups, multi-currency USD/GBP/KES, related add-ons, and SEO keywords)
- `public/assets/aistudio/space_builds_test_catalogs_space_builds_test_catalog_2bbbee97.csv` (matching CSV dataset for bulk import testing)

