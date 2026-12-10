# Space Builds — Senior UI/UX Audit & Remediation Brief

**Project:** Space Builds  
**Live URL:** https://spacebuilds.vercel.app/  
**Date of Audit:** 10 December 2026  
**Prepared for:** Coding Agent / Development Team  
**Perspective:** Senior UI/UX for high-converting custom PC, workstation & electronics digital storefronts  

---

## 1. High-Level Project Description

Space Builds is a custom digital storefront and configurable theme/template designed for sellers of PCs, workstations, electronics, and related ecosystems. Unlike generic electronics or gaming shop templates, it is built around **persona-driven custom builds** rather than pure category browsing.

Core value proposition:
- Curated, high-trust computing setups for distinct professional and enthusiast personas.
- Progressive, transparent bundle discounts that reward completing a full stack.
- Secondary “ecosystem” bundles (mobile/phone) that extend the primary workstation purchase.
- A guided configurator with category-locked swaps, live topology visualization, and tiered savings.

**Primary personas currently supported:**
1. **AI Workforce** — Local LLMs, fine-tuning & inference (high VRAM, multi-GPU capable)
2. **Developer’s Dream** — Software engineering, Docker, multi-screen workflow
3. **Home Office Setup**
4. **Gamer Setup** — High-FPS competitive & AAA
5. **Graphic Designer**
6. **Content Creator**
7. **Mobile & Phone Ecosystem** (companion / secondary bundle)

The product is still in early stages. The conceptual foundation (persona builds + progressive discounts + topology-aware configurator) is strong and differentiated. The visual and interaction execution is clean but still largely conventional, and several high-leverage conversion and trust layers are missing or underdeveloped.

---

## 2. Current Site Map & Section-by-Section Findings

### 2.1 Global Navigation
- **Builds** (homepage / primary entry)
- **Shop** (dropdown)
  - All Hardware
  - Storefront Sales
  - Computers & Systems (10)
  - Core PC Components (3)
  - Monitors & Displays (8)
  - Input & Peripherals (6)
  - Streaming, Audio & Creator Gear (4)
  - Connectivity, Power & Workspace Accessories (5)
  - Mobile, Tablets & Wearables (6)
- **Track**
- **Account**
- **Admin**
- **Bag** (persistent)

**Observation:** Navigation is functional and clean. Shop dropdown is well-structured by category with item counts. “Builds” correctly acts as the primary homepage focus.

---

### 2.2 Homepage (`/`)

#### Hero Section (Persona Carousel)
- Full-bleed, high-quality lifestyle/product photography that changes per persona.
- Strong headline + sub-label (e.g. “AI WORKFORCE · LOCAL LLMS, FINE-TUNING & INFERENCE”).
- Large price with “Includes 10% full-stack savings” callout.
- Primary CTA: **Configure Build**
- Secondary: **Specs & parts** (expands inline panel)
- Horizontal tab bar for the 6 main builds + pagination (01/06)
- Dark overlay treatment with good contrast.

**Strengths:** Persona differentiation is visible. Imagery is purposeful. Price + savings language is transparent.

**Weaknesses:**
- Hero feels more like a marketing slide than a conversion surface.
- Minimal social proof, urgency, or outcome framing above the fold.
- Tabs are understated; switching is functional but not delightful or highly scannable.
- No clear “who this is for in one sentence” or key outcome bullets.

#### Companion Bundle Card
- Sits immediately below hero.
- “COMPANION BUNDLE · 5 SLOTS”
- Mobile & Phone Ecosystem with short description and **Build Mobile Bundle** CTA.

**Strength:** Smart secondary conversion path. Acknowledges that serious workstation buyers often want a matching mobile stack.

#### Hardware Catalog Section
- 42 items in a clean card grid.
- Search, Featured sort, Filters.
- Product cards: image, brand, title (with key specs), price, occasional “STOREFRONT DEAL” badge.
- No individual product detail pages currently (cards do not deep-link to PDP).

**Observation:** Catalog is competent but generic. After the strong persona-driven hero, the grid feels like a standard electronics shop. Persona context is lost.

#### Footer
- Brand statement, Storefront links, Policies, Contact & Region, Currency selector.
- Clean, professional, adequate.

---

### 2.3 Build Configurator Pages  
(`/builds/ai-workforce`, `/builds/developers-dream`, `/builds/mobile-ecosystem`, etc.)

**Structure:**
- Breadcrumb back to All Space Builds
- Build name + short positioning line
- Actions: named build save, Reset, Save Build
- **Live Setup Topology** — visual zones (Core Compute, Displays, Input & Control, Audio/Creative, Power & Protection) with unit counts and brands
- **Customize Build Components** — checklist of items with:
  - Category lock
  - Image + name + key specs
  - Price
  - Quantity controls
  - Swap button (category-constrained)
- Right rail:
  - **Tiered Bundle Meter** (50% / 60% / 80% / 100% slots → 3% / 5% / 7% / 10% off)
  - Subtotal, Storefront Sale Savings, Build Tier Discount, **Build Total**
  - **Add Complete Build to Bag**

**This is the strongest product surface in the entire project.** The combination of topology visualization + category-locked swaps + progressive discount meter is sophisticated and conversion-oriented.

**Gaps:**
- Limited narrative or “why these parts” guidance.
- Swap experience and recommendations can be richer.
- No soft upsell / “most users also add” layer.
- Trust elements (warranty, ship time, support) are thin near the final CTA.

---

### 2.4 Track Page (`/track`)
- Real-time order & build fulfillment tracker.
- Order number + optional email verification.
- Demo order pre-filled (SB-2026-1042) showing clear milestones:
  - Order Confirmed
  - Quality Tested & Packed
  - Shipped via Priority Courier
- Items in order listed with build association.

**Strength:** High-trust, professional, and differentiated from generic “enter tracking number” pages. Demonstrates operational maturity.

---

### 2.5 Account / Member Portal (`/account`)
- Sign In / Register / Reset.
- Positioning: “Track builds, restore saved rigs, unlock member promos, and earn referral commissions.”
- Sample customer credentials provided for demo.

**Observation:** Good foundation for retention and referral loops. Currently thin; the real power will come from saved builds, order history, and referral UX.

---

### 2.6 Admin (`/admin`)
- First-run owner access claim.
- Password setup to unlock themes, colors, store setup, builds, orders, legal policies.

**Observation:** Sensible for a template/theme product. Indicates the system is designed to be configurable by the store owner.

---

### 2.7 Shop / Hardware Catalog (`/shop`)
- Essentially the same catalog experience as the homepage section.
- Category filtering available via Shop dropdown.

**Gap:** No deep product detail pages (PDP) observed. This limits SEO, shareability, and detailed specification storytelling.

---

## 3. Strengths Summary (Do Not Dilute)

1. **Persona-first merchandising** is the correct strategic differentiator for this category.
2. **Tiered Bundle Meter + category-locked configurator** is advanced and high-conversion potential.
3. **Transparent savings language** builds trust for high-ticket purchases.
4. **Companion mobile ecosystem** is smart secondary monetization.
5. **Track page** demonstrates operational credibility.
6. Clean modern visual foundation (Manrope, good spacing, solid photography).
7. Admin + Account surfaces show the product is designed as a real storefront system, not just a marketing site.

---

## 4. Key Gaps & Conversion Risks

| Priority | Gap | Impact |
|----------|-----|--------|
| P0 | Hero is beautiful but passive — lacks outcome framing, proof, and strong hierarchy | Lost high-intent conversions |
| P0 | Configurator lacks narrative / “why this stack” layer | Users understand the *what* but not the *why* |
| P0 | Trust density too low for $3k–$7k purchases | Friction and abandonment |
| P1 | Catalog feels disconnected from persona system | Breaks guided experience |
| P1 | No product detail pages | Limits SEO, share, and deep consideration |
| P1 | Mobile experience loses the guided persona feel | High bounce / lower conversion on mobile |
| P2 | Limited visual differentiation between personas beyond photo + headline | Brand feels less proprietary |
| P2 | Weak social / community / social-proof layer | Harder to build long-term trust |

---

## 5. Remediation Plan (Actionable for Coding Agent)

### Phase 1 — Foundation & High-ROI Conversion (Do First)

#### 1.1 Hero System Upgrade
- Keep the persona carousel architecture.
- For each persona, add a compact “outcome strip” or 3–4 benefit bullets under the headline (before price).
- Elevate primary CTA hierarchy and add a secondary trust line (e.g. “Ships assembled & tested · 3-year warranty · Free returns on defects”).
- Improve tab design: larger hit targets, clearer active state, optional icons or short labels under the name.
- Consider a subtle persona-specific accent color or lighting treatment so switching feels intentional.

#### 1.2 Configurator Narrative Layer
- Above or beside the component list, add a short “Designed for…” block:
  - Who it is for
  - Key outcomes (e.g. “Compile large monorepos without thermal throttling”)
  - Why these parts were curated
- Surface the Tiered Bundle Meter more prominently (or earlier in the scroll).
- Add soft recommendation prompts on swap (“Most AI users also include a pure sine UPS”).
- Near **Add Complete Build to Bag**, reinforce trust: warranty, estimated ship window, “What happens next”.

#### 1.3 Trust Density Everywhere
- Add consistent trust badges / micro-copy near all high-value CTAs.
- Surface Return & Warranty Policy more visibly (not only in footer).
- On Track page and post-purchase flows, keep the high standard already established.

#### 1.4 Mobile Experience Alignment
- Make the 6 persona builds first-class on mobile (horizontal scrollable persona cards or bottom-sheet picker).
- Keep a persistent or easily accessible build-progress indicator when configuring.
- Ensure the companion mobile bundle remains highly visible.

---

### Phase 2 — Catalog Integration & Product Depth

#### 2.1 Persona-Aware Catalog
- Allow filtering / highlighting of products that appear in specific builds (“Used in Developer’s Dream”, “AI-optimized”, etc.).
- On product cards, optionally show “Appears in X builds”.
- Keep the category structure, but always offer a path back into a relevant build.

#### 2.2 Product Detail Pages (PDP)
- Create proper PDPs for individual hardware items.
- Include: full specs, key features, which builds use this item, related accessories, and clear “Add to Bag” + “Add to existing build” actions.
- This unlocks SEO and deeper consideration journeys.

#### 2.3 Bridge Catalog ↔ Builds
- From any product, user should be able to see “Also featured in these builds” with one-click entry into the configurator with that item selected/swapped.

---

### Phase 3 — Differentiation & Retention

#### 3.1 Visual System per Persona
- Introduce subtle but consistent visual language differences (accent, icon set, or photography treatment) so the experience feels more proprietary.
- Do not overdo it — maintain a coherent overall brand.

#### 3.2 Saved Builds & Account Value
- Make “Save Build” and “My [Persona]” fully functional and prominent.
- In Account: order history, saved configurations, referral dashboard, member promos.
- Enable easy restoration of a previous build into the configurator.

#### 3.3 Social Proof & Community Seeds
- Even lightweight: “X of these builds sold this month”, customer initials + short quote, or “Popular configuration”.
- Later: public build gallery or shareable build links.

#### 3.4 Educational Micro-Content
- Light “why this matters” tooltips or expandable notes inside the configurator (Hall-effect switches, VRAM for local LLMs, pure sine UPS, etc.).
- Avoid turning the store into a blog.

---

## 6. Design & UX Principles for the Coding Agent

1. **Persona is the primary navigation mental model.** Category browsing is secondary.
2. **Every high-ticket CTA must be accompanied by trust signals.**
3. **Progressive disclosure:** show the story and the key outcomes first; details and swaps second.
4. **The configurator is a guided experience, not a parts list.** Topology + meter + recommendations should feel like a system helping the user succeed.
5. **Savings must always feel transparent and earned**, never manipulative.
6. **Mobile must preserve the guided persona experience**, not collapse into a generic catalog.
7. **Visual consistency with purposeful variation** — one brand system, clear persona signals.
8. **Admin and Account are part of the product**, not afterthoughts. Keep them clean and powerful.

---

## 7. Suggested Implementation Order

| Order | Item | Why |
|-------|------|-----|
| 1 | Hero outcome bullets + trust micro-copy | Highest visibility, lowest engineering cost, immediate conversion lift |
| 2 | Configurator narrative block + CTA trust reinforcement | Protects the strongest surface |
| 3 | Mobile persona picker & progress indicator | Prevent mobile drop-off |
| 4 | Persona badges / “Used in” on catalog cards | Reconnects catalog to the core idea |
| 5 | Product Detail Pages | Enables depth, SEO, and shareability |
| 6 | Saved builds + Account enrichment | Retention and repeat purchase |
| 7 | Visual persona differentiation + social proof seeds | Long-term brand strength |

---

## 8. Success Metrics to Watch

- Configure Build click-through rate from hero
- % of users who reach 80%+ or 100% slots in configurator
- Add Complete Build to Bag rate
- Mobile vs desktop conversion differential
- Time to first meaningful interaction with a persona
- Return visitor rate (especially via saved builds / Account)

---

## 9. Final Notes for the Coding Agent

This is a high-potential project. The conceptual core (persona builds + progressive, transparent discounts + topology-aware configurator) is already more sophisticated than most custom PC and electronics storefronts on the market.

The job is **not** to rebuild from scratch. The job is to:

1. Protect and amplify the existing differentiators.
2. Layer in the missing narrative, trust, and guided-experience elements.
3. Keep the catalog and secondary surfaces coherent with the persona system.
4. Make the mobile experience feel intentional rather than a collapsed version of desktop.

Work deliberately. Prefer clear, high-signal improvements over decorative complexity. Every addition should either increase conversion confidence, reduce perceived risk, or strengthen the “this was curated for someone like me” feeling.

When in doubt, ask:  
**“Does this make the buyer feel more guided, more certain, and more rewarded for completing a full stack?”**

If the answer is yes, it belongs. If not, question it.

---

**Document status:** Ready for development handoff  
**Next recommended action:** Begin Phase 1.1 (Hero System Upgrade) and 1.2 (Configurator Narrative Layer) in parallel.

---

*End of Audit & Remediation Brief*
