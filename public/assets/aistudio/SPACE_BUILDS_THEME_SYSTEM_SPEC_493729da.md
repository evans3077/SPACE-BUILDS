# Space Builds — Multi-Theme Design System Specification

**Version:** 2.0 (Redefined for Implementation)  
**Goal:** Make all 6 themes *unmistakably distinct* in surface language, elevation, spacing rhythm, motion feel, and overall atmosphere — while preserving 100% of existing functionality (admin hex colors, currencies, configurator, community builds, FAQs, hero carousel integrity).

This document replaces the previous long prompt. It is written as an actionable engineering + design contract.

---

## 1. Core Architecture Principles

### 1.1 Theme = Full Design System, Not Color Swap
Each theme must define its own complete token set:

| Token Category | What Must Differ |
|----------------|------------------|
| Surface hierarchy | Background, raised, sunken, overlay, card, input surfaces |
| Border / Hairline | Width, color, style (solid / dashed / technical grid) |
| Corner radius | Card, button, badge, input, modal radii |
| Elevation / Shadow | None / hairline / soft / hard / chamfered / layered |
| Spacing rhythm | Base unit, card padding, section gaps, density |
| Typography feel | Weight contrast, tracking, tabular-nums emphasis |
| Motion language | Duration, easing, hover intensity, theme-switch transition |
| Accent treatment | How admin Primary / Accent / Surface Tint are applied |

A theme that only changes `--bg` and `--text` is considered a failure.

### 1.2 Centralized Theme Preset Layer
All themes live in one source of truth (recommended structure):

```
theme/
  tokens/
    orbital-command.ts
    studio-minimalist.ts
    esports-rig-lab.ts
    modular-blueprint.ts
    warm-creator.ts
    compact-express.ts
  index.ts          // registry + type-safe selector
  applyTheme.ts     // runtime application + CSS variable injection
  contrast.ts       // accessible contrast helpers for admin hexes
```

Switching themes must:
- Update CSS custom properties in one atomic pass
- Preserve scroll position, open drawers, currency, selected build
- Use a short, intentional transition (see Motion System)
- Never cause layout shift or flash of unstyled content

### 1.3 Admin Hex Color Contract (Non-Negotiable)
Admin can set:
- Primary CTA
- Accent
- Surface Tint

Rules that apply to **every** theme:
1. Primary CTA always has accessible contrast against its background (≥ 4.5:1 for text, ≥ 3:1 for large UI).
2. If admin color would fail contrast on a theme’s surface, the system automatically darkens/lightens it (or uses a high-contrast variant) rather than producing unreadable text.
3. Surface Tint can subtly color backgrounds/cards but must never wash out photography or make text illegible.
4. Currency formatting, prices, and tier percentages remain readable in all themes.

---

## 2. Shared Motion System

All themes share a common motion vocabulary, but each theme chooses different *pacing and intensity*.

| Motion Token | Purpose | Recommended Values |
|--------------|---------|--------------------|
| `--motion-fast` | Micro interactions (hover, badge) | 120–180ms |
| `--motion-base` | Standard transitions | 220–320ms |
| `--motion-slow` | Theme switch, large reveals | 380–520ms |
| `--ease-out` | Default | cubic-bezier(0.16, 1, 0.3, 1) |
| `--ease-emphasized` | Impact moments | cubic-bezier(0.2, 0, 0, 1) |
| `--ease-soft` | Editorial / gallery feel | cubic-bezier(0.33, 1, 0.68, 1) |

**Theme Switch Behavior (Global)**
- Duration: 380–450ms
- Cross-fade surfaces + re-map elevation
- No layout jump
- Hero carousel must not flash or reset to slide 0

**Hover / Active Rules**
- Themes with high energy (Esports) may use stronger translate/scale
- Themes with restraint (Studio Minimalist, Warm Creator) use opacity + subtle lift only
- Never use pure flash or high-frequency animation

---

## 3. The Six Themes — Concrete Specifications

### Theme 1: Orbital Command
**Identity:** Precision aerospace / mission-control telemetry lookbook.

| Property | Specification |
|----------|---------------|
| Mood | Disciplined, high-trust, data-clean, authoritative |
| Base surfaces | Deep slate-charcoal (`#0B0F14` → `#151B23`) |
| Raised / Card | Cool high-contrast panels with slight blue-gray bias |
| Hairlines | 1px technical, low-opacity coordinate feel (`rgba(148,163,184,0.18–0.28)`) |
| Radius | Sharp to slightly rounded (`4px–8px`) — never soft |
| Elevation | Minimal / hard edge + very subtle top highlight |
| Spacing | Tight, information-dense, scannable |
| Typography | Strong weight contrast + `tabular-nums` on all prices/specs |
| Motion | Fast, precise, almost mechanical (`--motion-fast` dominant) |
| Hero treatment | Deep overlay, crisp text, no soft blur |
| Accent usage | Admin Primary used for CTAs and active states with high contrast |

**Differentiation test:** Should feel like a flight-control or satellite telemetry interface, not a generic dark mode.

---

### Theme 2: Studio Minimalist
**Identity:** Sunlit architectural & industrial-design gallery.

| Property | Specification |
|----------|---------------|
| Mood | Quiet, airy, unhurried, editorial |
| Base surfaces | Warm alabaster / gallery off-white (`#F7F5F1` → `#EFECE6`) |
| Raised / Card | Soft stone / warm white with generous breathing room |
| Hairlines | Whisper-thin 1px, very low contrast (`rgba(0,0,0,0.06–0.10)`) |
| Radius | Soft but controlled (`10px–14px`) |
| Elevation | Extremely soft, almost none — light edge or very diffused shadow |
| Spacing | Generous whitespace, larger section gaps |
| Typography | Light-to-medium weights, more editorial tracking |
| Motion | Unhurried, soft easing (`--ease-soft`, longer durations) |
| Hero treatment | Soft light blend into copy column, photography remains dominant |
| Accent usage | Admin colors appear restrained; never loud on light surfaces |

**Differentiation test:** Should feel like a high-end furniture or industrial design lookbook, not a typical light mode e-commerce site.

---

### Theme 3: Esports & Rig Lab
**Identity:** High-voltage competitive performance arena.

| Property | Specification |
|----------|---------------|
| Mood | Energetic, decisive, high-impact |
| Base surfaces | Deep carbon / obsidian (`#050608` → `#0F1115`) with slight cool or neutral bias |
| Raised / Card | High-contrast, slightly aggressive panels |
| Borders / Accents | Chamfered or angled feel where possible; stronger border contrast |
| Radius | Tighter, more aggressive (`2px–6px`) or deliberate chamfer language |
| Elevation | Harder edges + stronger hover lift |
| Spacing | Compact but punchy; prices and CTAs command attention |
| Typography | Bold headlines, strong `tabular-nums` impact |
| Motion | Snappy, energetic hover states (still smooth, never flashing) |
| Hero treatment | High contrast, bold price/demand callouts |
| Accent usage | Admin Primary can be more saturated and prominent |

**Differentiation test:** Should feel like a competitive gaming / pro-rig showcase, clearly more aggressive than Orbital Command.

---

### Theme 4: Modular Grid / Blueprint
**Identity:** Tactile CAD schematic & modular hardware matrix.

| Property | Specification |
|----------|---------------|
| Mood | Methodical, structured, systems-engineering |
| Base surfaces | Cool slate-mist or drafting paper (`#E8ECF0` / cool gray or soft blueprint blue-gray) |
| Structure | Visible 1px modular grid / cell language on cards and sections |
| Hairlines | Structural, consistent, blueprint-like |
| Radius | Near-zero to very small (`0–4px`) — schematic feel |
| Elevation | Flat or very subtle; hierarchy comes from grid and borders |
| Spacing | Regular, modular, predictable rhythm |
| Typography | Technical clarity, strong alignment |
| Motion | Precise, linear or slightly mechanical |
| Hero treatment | Clean framing, schematic labels where appropriate |
| Accent usage | Used for active module / selected state indicators |

**Differentiation test:** Should feel like looking at a CAD drawing or modular hardware matrix, not just another light or dark theme.

---

### Theme 5: Warm Creator & Workspace
**Identity:** Inviting creative desk & studio sanctuary.

| Property | Specification |
|----------|---------------|
| Mood | Warm, human, approachable, focused |
| Base surfaces | Oat, sand, soft parchment (`#F4EFE6` → `#E8DFD0`) |
| Raised / Card | Creamy, soft, tactile |
| Radius | Softer, friendlier (`12px–16px`) |
| Elevation | Gentle diffused shadows |
| Spacing | Comfortable, not cramped, not sparse |
| Typography | Friendly editorial hierarchy |
| Motion | Soft, natural, slightly slower |
| Hero treatment | Warm overlay / soft blend, photography feels lived-in |
| Accent usage | Admin colors should feel integrated into a warm palette |

**Differentiation test:** Should feel like a creative’s desk or warm studio, clearly different from Studio Minimalist’s cooler gallery tone.

---

### Theme 6: Compact Mobile-First Express
**Identity:** Fast, thumb-first, zero-fluff commerce.

| Property | Specification |
|----------|---------------|
| Mood | Immediate, nimble, high legibility |
| Surfaces | High contrast, clean, optimized for small screens |
| Spacing | Tight vertical cadence, reduced section padding |
| Cards | Compact height, dense but readable |
| Radius | Practical (`8px–10px`) |
| Elevation | Minimal to keep performance and clarity |
| Typography | Slightly larger base sizes on mobile, strong hierarchy |
| Motion | Fast and direct |
| Layout bias | Optimized first for mobile, then desktop |
| Accent usage | High visibility CTAs and currency switcher |

**Differentiation test:** On mobile it should feel noticeably denser and faster to scan than the other five themes. On desktop it still works but carries a more compact, efficient personality.

---

## 4. Implementation Rules for the Coding Agent

### 4.1 Do Not
- Simply invert light/dark colors
- Tint product photography
- Break the hero carousel wrap (no flash between last → first)
- Lose admin FAQ content or currency state on theme switch
- Introduce layout shift or horizontal overflow
- Make any theme fail WCAG contrast on primary actions

### 4.2 Must Do
- Create distinct token files for each theme
- Apply tokens via CSS custom properties (or equivalent atomic system)
- Make theme switch feel intentional (short cross-fade + surface remapping)
- Keep `tabular-nums` on all monetary and percentage values
- Preserve existing tests and add focused theme-token + contrast tests
- Run and pass:
  - `npx tsc --noEmit`
  - `npm test`
  - `npm run build`

### 4.3 Recommended Implementation Order
1. Build / harden the shared token architecture + theme registry
2. Fully realize **Orbital Command** as the reference dark theme
3. Fully realize **Studio Minimalist** as the reference light theme
4. Then implement Esports, Modular Blueprint, Warm Creator, Compact Express
5. After each theme: visual inspection + contrast check + regression on carousel / FAQs / currency

---

## 5. Success Criteria (How We Know It Worked)

A theme is considered successful only when:

1. **Blind test**: Someone who has never seen the product can identify the intended mood within 3–5 seconds.
2. **Side-by-side**: Switching between any two themes produces a clear change in surface language, density, and motion feel — not just background color.
3. **Functionality**: Currency (USD/GBP/KES), configurator, community builds, admin FAQs, and hero carousel all continue to work without visual or state regressions.
4. **Admin colors**: Changing Primary / Accent / Surface Tint in admin visibly affects the theme while remaining accessible.
5. **No regressions**: `tsc`, tests, and production build pass cleanly.

---

## 6. Motion & Transition Specific Guidance

| Interaction | Expected Feel Across Themes |
|-------------|-----------------------------|
| Theme switch | 380–450ms cross-fade of surfaces. No jump. |
| Hero carousel | Zero-flash wrap. Preload adjacent slides. |
| Card hover | Theme-dependent intensity (stronger in Esports, softer in Studio/Warm) |
| Specs & parts drawer | Smooth open/close, consistent across themes |
| Currency switch | Instant or very fast update, no layout shift |
| Build tier meter | Smooth fill animation, theme-colored |

---

## 7. Final Instruction to Coding Agent

Treat each theme as a distinct design system with its own surface grammar, density, and motion personality.

Do not settle for “dark mode / light mode / colorful mode.”

When in doubt, ask:
> “If I took a screenshot of this theme and showed it next to the other five, would a designer immediately recognize which identity this is supposed to be?”

If the answer is no, the theme is not finished.

Work methodically. Verify after every theme. Protect existing behavior. Make the differences real.

---

**Document status:** Ready for implementation  
**Primary goal:** Unmistakable visual & motion differentiation across all 6 themes while zero functional regression.
