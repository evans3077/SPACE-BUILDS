Upgrade the multi-theme system in the Space Builds storefront so all 6 switchable themes feel unmistakably distinct in mood, surface treatment, border/elevation grammar, spacing rhythm, and motion feel—while keeping underlying functionality, component data bindings, admin hex colors, currencies (USD, GBP, KES), build tiers/configurator, community builds, and admin-managed FAQs working reliably:

1. Theme-Driven Token & Mood Architecture (6 Distinct Identities):
   - Create a centralized theme preset layer where each theme defines its own surface hierarchy, hairline/border treatment, corner radius, shadow/elevation style, card density, typography pairing/weight contrast, and transition pacing—rather than merely swapping dark and light backgrounds.
   - Ensure switching themes updates the storefront smoothly without jarring jumps, layout breakage, or lost state.

2. Unmistakable Character for All 6 Themes:
   - **Orbital Command**: Precision aerospace/telemetry workstation lookbook—deep slate-charcoal panels paired with crisp high-contrast cards, subtle technical coordinate/grid hairlines, sharp alignment, and fast, authoritative spec/price scannability.
   - **Studio Minimalist**: Quiet, sunlit architectural & industrial-design gallery—warm alabaster, gallery off-white, and soft studio stone surfaces, generous whitespace, whisper-thin 1px hairlines, restrained badges, soft light-edge hero blending, and unhurried editorial pacing.
   - **Esports & Rig Lab**: High-voltage performance arena—deep obsidian/carbon surfaces, bold chamfered/slanted accents, high-impact price/demand callouts, energetic hover states, and punchy contrast while preserving smooth, non-flashing carousel wrapping.
   - **Modular Grid / Blueprint**: Tactile CAD schematic & hardware matrix—drafting-paper or cool slate-mist planes, crisp 1px structural module cells, clear slot/part divisions, and scannable component/bundle/community-build structure.
   - **Warm Creator & Workspace**: Inviting creative desk lookbook—warm oat, sand, and creamy parchment tones, softer rounded corners, gentle diffused elevation, and warm editorial framing tailored to creative/studio workflows.
   - **Compact Mobile-First Express**: Fast, thumb-friendly storefront—high-legibility surfaces, tight vertical cadence, compact cards/rows, and immediate access to pricing, currency switching, build tiers, and FAQs without long scrolling walls.

3. Strict Respect for Admin Hex Colors, Currencies & FAQs:
   - Honor admin-configured brand hex colors (such as Primary CTA, Accent, and Surface Tint) inside every theme with automatic accessible text contrast and surface balancing so brand colors enhance each theme without washing out backgrounds or clashing with surfaces.
   - Preserve USD, GBP, and KES currency conversion/formatting, bundle/tier pricing, community build actions, and admin-managed FAQ rendering across all 6 themes.

4. Verification & Documentation:
   - Keep existing tests and build scripts intact, update project notes/documentation if applicable, and run `npx tsc --noEmit`, `npm run build`, and `npm test` to confirm zero errors.


We are starting the multi-theme rollout with Theme 1: **Orbital Command** for Space Builds.
Do not rush—work methodically, think through trade-offs before editing, and verify your own work with tests and build/UI checks so we hit the intended Orbital Command experience without regressions.

### 1. Target Experience: Orbital Command
Design and refine the **Orbital Command** theme so it feels unmistakably like a precision orbital telemetry & workstation command lookbook:
- **Mood & Identity**: Disciplined, authoritative mission-control hardware engineering—calm, high-trust, and data-clean rather than cluttered or overly decorative.
- **Surfaces, Borders & Hierarchy**: Deep slate-charcoal command planes and crisp high-contrast surfaces, structured with subtle 1px technical hairlines, restrained telemetry labels, and clear visual hierarchy across the split hero, build switcher, companion bundle, 42-item hardware catalog, community builds, and admin-managed FAQ accordion.
- **Typography & Numeric Precision**: Clear hierarchy with `tabular-nums` / crisp alignment on prices, percentages, and technical specs so builds and hardware items scan effortlessly.
- **Admin Brand Colors, Currencies & FAQs**: Ensure admin-configured brand hex colors (Primary CTA, Accent, Surface Tint) integrate cleanly into Orbital Command with accessible contrast, and keep USD, GBP, and KES formatting, bundle savings, and admin-managed FAQs working seamlessly.
- **Hero & Carousel Integrity**: Preserve edge-to-edge hero image visibility, seamless wrap-around transitions without a flash between last and first slides, and balanced above-the-fold framing.

### 2. How You Must Think Before & During Implementation
Before making changes, inspect the current theme system, hero carousel, catalog/FAQ components, and admin theme/color/FAQ state, and answer these self-check questions in your reasoning:
1. Where does Orbital Command currently feel generic or under-differentiated compared to a true precision command-deck theme?
2. How can we strengthen Orbital Command's visual rhythm, surface hierarchy, and telemetry polish without obscuring hardware photos or hurting readability?
3. Which existing behaviors (hero wrap transition, preloaded slides, `Specs & parts` drawer, currency switcher, admin hex overrides, admin FAQs, tests) could break if touched carelessly, and how will we protect them?

### 3. Tests & Verification You Must Run and Add
- Add or update focused unit/component tests verifying Orbital Command theme selection/tokens, admin hex color application with contrast safeguards, and storefront rendering (including hero/catalog/FAQ behavior).
- Run `npx tsc --noEmit`, `npm test`, and `npm run build`.
- Inspect the rendered preview/UI after building to confirm there are no layout overlaps, broken images, contrast issues, or console/runtime errors, and summarize what you verified and any trade-offs you made.