# Theming & Extending Compatibility Rules

## Customizing Themes & WCAG AA Contrast

Theme token files live in `src/theme/tokens/` and contrast enforcement lives in `src/theme/contrast.ts`.

To add a new theme or customize an existing palette:

1. Add or edit a token definition in `src/theme/tokens/` defining background, surface, border, primary text, muted text, hero, and accent CSS custom properties.
2. Register it in `src/theme/index.ts` and `src/lib/themePresets.ts`.
3. Run `npm run test:unit` — `src/lib/themePresets.test.ts` automatically verifies WCAG AA (`>= 4.5:1`) contrast ratios across **all themes** before shipping.

At runtime, admin color overrides pass through `resolveBrandColorTokens()` so both SSR (`<style id="sb-ssr-theme-vars">`) and client hydration render identical accessible tokens with zero flash of unstyled content.

## Extending the Configurator Rule Engine

Pure compatibility rules live in `src/lib/compatibilityRules.ts` and are shared between the React configurator UI and server-side validation endpoints (`/api/builds/:slug/validate-swap`, `/api/builds/:slug/validate-config`).

Supported rule primitives:

- `isRequired` / `minQty` / `maxQty` on each `BuildSlot` (`clampSlotQty`)
- `require_slot_if_selected` — selecting a source slot/option requires another target slot
- `exclude_slot_if_selected` — selecting a source slot/option prevents selecting a target slot
- `exclude_sku_pair` — prevents incompatible SKU combinations
- Group quantity caps & required tag matches

### Adding a New Rule Type

1. Add the rule discriminated union member to `src/types.ts`.
2. Implement the pure evaluator in `src/lib/compatibilityRules.ts` returning human-readable violation objects `{ code, message, slotIds }`.
3. Add unit tests covering pass/fail edge cases in `src/lib/compatibilityRules.test.ts` (or `server/phase7.test.ts`).
4. Run `npm run typecheck && npm run test:unit && npm run test:integration`.
