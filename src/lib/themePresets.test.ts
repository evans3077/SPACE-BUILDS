import test from 'node:test';
import assert from 'node:assert/strict';
import type { ThemeKey } from '../types';
import {
  THEME_PRESETS,
  getContrastRatio,
  getThemePreset,
  isDarkCanvasTheme,
  mixHexColors,
  resolveBrandColorTokens,
} from './themePresets';
import { getPersonaProfile } from './personaProfiles';

const ALL_THEME_KEYS: ThemeKey[] = [
  'orbital-command',
  'studio-minimalist',
  'esports-rig-lab',
  'modular-blueprint',
  'warm-creator',
  'mobile-express',
];

test('all 6 themes define distinct visual mood, radius, spacing cadence, and motion timing', () => {
  const signatures = new Set<string>();

  for (const key of ALL_THEME_KEYS) {
    const preset = getThemePreset(key);
    assert.equal(preset.themeKey, key);
    assert.ok(preset.tokens.bgCanvas);
    assert.ok(preset.tokens.borderHairline);
    assert.ok(preset.tokens.sectionPy);
    assert.ok(preset.tokens.motionCardMs);

    const sig = [
      preset.mode,
      preset.heroMode,
      preset.densityProfile,
      preset.tokens.bgCanvas,
      preset.tokens.radiusCard,
      preset.tokens.sectionPy,
      preset.tokens.motionCardMs,
    ].join('|');
    signatures.add(sig);
  }

  assert.equal(signatures.size, 6);
  assert.equal(getThemePreset('unknown-theme').themeKey, 'orbital-command');
  assert.equal(isDarkCanvasTheme('esports-rig-lab'), true);
  assert.equal(isDarkCanvasTheme('orbital-command'), false);
  assert.equal(isDarkCanvasTheme('studio-minimalist'), false);
});

test('Orbital Command preserves high contrast on primary text, secondary text, and hero plane', () => {
  const orbital = THEME_PRESETS['orbital-command'];
  assert.equal(orbital.heroMode, 'dark');
  assert.ok(getContrastRatio(orbital.tokens.textPrimary, orbital.tokens.bgCanvas) >= 10);
  assert.ok(getContrastRatio(orbital.tokens.textSecondary, orbital.tokens.bgSurface) >= 4.5);
  assert.ok(getContrastRatio(orbital.tokens.textHero, orbital.tokens.bgHero) >= 12);
});

test('Studio Minimalist defines sunlit light hero, airy spacing, unhurried motion, and WCAG AA contrast', () => {
  const orbital = THEME_PRESETS['orbital-command'];
  const studio = THEME_PRESETS['studio-minimalist'];

  assert.equal(studio.mode, 'light');
  assert.equal(studio.heroMode, 'light');
  assert.equal(studio.densityProfile, 'airy');
  assert.equal(studio.tokens.cardShadow, 'none');
  assert.equal(studio.tokens.heroGridOpacity, '0');
  assert.ok(parseFloat(studio.tokens.sectionPy) > parseFloat(orbital.tokens.sectionPy));
  assert.ok(parseFloat(studio.tokens.gridGap) > parseFloat(orbital.tokens.gridGap));
  assert.ok(parseInt(studio.tokens.motionCardMs, 10) > parseInt(orbital.tokens.motionCardMs, 10));
  assert.ok(parseInt(studio.tokens.motionCarouselMs, 10) > parseInt(orbital.tokens.motionCarouselMs, 10));

  // Sunlit hero & gallery surface contrast checks
  assert.ok(getContrastRatio(studio.tokens.textPrimary, studio.tokens.bgCanvas) >= 12);
  assert.ok(getContrastRatio(studio.tokens.textSecondary, studio.tokens.bgSurface) >= 5.5);
  assert.ok(getContrastRatio(studio.tokens.textHero, studio.tokens.bgHero) >= 12);
  assert.ok(getContrastRatio(studio.tokens.textHeroMuted, studio.tokens.bgHero) >= 5.5);
  assert.ok(getContrastRatio(studio.tokens.textHero, studio.tokens.bgHeroCard) >= 12);

  // All 7 persona accent mixes (42% accent + 58% textHero) stay >= 4.5:1 on both Studio light hero and Orbital dark hero
  const personaSlugs = [
    'ai-workforce',
    'developers-dream',
    'home-office-setup',
    'gamer-setup',
    'graphic-designer',
    'content-creator',
    'mobile-ecosystem',
  ];
  for (const slug of personaSlugs) {
    const persona = getPersonaProfile(slug);
    const studioMixed = mixHexColors(persona.accentColor, studio.tokens.textHero, 0.42);
    const orbitalMixed = mixHexColors(persona.accentColor, orbital.tokens.textHero, 0.42);
    assert.ok(
      getContrastRatio(studioMixed, studio.tokens.bgHero) >= 4.5,
      `${slug} persona mix contrast on Studio Minimalist light hero failed (${studioMixed})`
    );
    assert.ok(
      getContrastRatio(orbitalMixed, orbital.tokens.bgHero) >= 4.5,
      `${slug} persona mix contrast on Orbital Command dark hero failed (${orbitalMixed})`
    );
  }
});

test('Esports & Rig Lab defines deep obsidian dark arena tokens, fastest motion cadence, and WCAG AA persona contrast', () => {
  const orbital = THEME_PRESETS['orbital-command'];
  const studio = THEME_PRESETS['studio-minimalist'];
  const esports = THEME_PRESETS['esports-rig-lab'];

  assert.equal(esports.mode, 'dark');
  assert.equal(esports.heroMode, 'dark');
  assert.equal(esports.densityProfile, 'high-energy');
  assert.ok(parseInt(esports.tokens.motionCardMs, 10) < parseInt(orbital.tokens.motionCardMs, 10));
  assert.ok(parseInt(orbital.tokens.motionCardMs, 10) < parseInt(studio.tokens.motionCardMs, 10));

  // Arena carbon/obsidian surface and ink contrast checks
  assert.ok(getContrastRatio(esports.tokens.textPrimary, esports.tokens.bgCanvas) >= 15);
  assert.ok(getContrastRatio(esports.tokens.textSecondary, esports.tokens.bgSurface) >= 6);
  assert.ok(getContrastRatio(esports.tokens.statusSuccessInk, esports.tokens.bgSurface) >= 7);
  assert.ok(getContrastRatio(esports.tokens.statusSaleInk, esports.tokens.bgSurface) >= 9);
  assert.ok(getContrastRatio(esports.tokens.statusDangerInk, esports.tokens.bgSurface) >= 4.5);

  const personaSlugs = [
    'ai-workforce',
    'developers-dream',
    'home-office-setup',
    'gamer-setup',
    'graphic-designer',
    'content-creator',
    'mobile-ecosystem',
  ];
  for (const slug of personaSlugs) {
    const persona = getPersonaProfile(slug);
    const heroMixed = mixHexColors(persona.accentColor, esports.tokens.textHero, 0.42);
    const cardMixed = mixHexColors(persona.accentColor, esports.tokens.textPrimary, 0.42);
    assert.ok(
      getContrastRatio(heroMixed, esports.tokens.bgHero) >= 4.5,
      `${slug} persona mix failed on Esports dark hero (${heroMixed})`
    );
    assert.ok(
      getContrastRatio(cardMixed, esports.tokens.bgSurface) >= 4.5,
      `${slug} persona mix failed on Esports dark surface (${cardMixed})`
    );
  }
});

test('Modular Grid / Blueprint defines CAD drafting surfaces, schematic cadence, and WCAG AA contrast across light and dark zones', () => {
  const studio = THEME_PRESETS['studio-minimalist'];
  const blueprint = THEME_PRESETS['modular-blueprint'];

  assert.equal(blueprint.mode, 'light');
  assert.equal(blueprint.heroMode, 'dark');
  assert.equal(blueprint.densityProfile, 'schematic');
  assert.equal(blueprint.tokens.radiusCard, '0.125rem');
  assert.equal(blueprint.tokens.heroGridOpacity, '1');
  assert.ok(parseFloat(blueprint.tokens.gridGap) < parseFloat(studio.tokens.gridGap));

  // Drafting paper & muted cell surface contrast checks
  assert.ok(getContrastRatio(blueprint.tokens.textPrimary, blueprint.tokens.bgCanvas) >= 15);
  assert.ok(getContrastRatio(blueprint.tokens.textSecondary, blueprint.tokens.bgSurfaceMuted) >= 5.5);
  assert.ok(getContrastRatio(blueprint.tokens.textHero, blueprint.tokens.bgHero) >= 15);
  assert.ok(getContrastRatio(blueprint.tokens.textHeroMuted, blueprint.tokens.bgHero) >= 7);
  assert.ok(getContrastRatio(blueprint.tokens.statusSuccessInk, blueprint.tokens.bgSurfaceMuted) >= 4.5);
  assert.ok(getContrastRatio(blueprint.tokens.statusSaleInk, blueprint.tokens.bgSurfaceMuted) >= 4.5);
  assert.ok(getContrastRatio(blueprint.tokens.statusDangerInk, blueprint.tokens.bgSurfaceMuted) >= 4.5);

  const personaSlugs = [
    'ai-workforce',
    'developers-dream',
    'home-office-setup',
    'gamer-setup',
    'graphic-designer',
    'content-creator',
    'mobile-ecosystem',
  ];
  for (const slug of personaSlugs) {
    const persona = getPersonaProfile(slug);
    const heroMixed = mixHexColors(persona.accentColor, blueprint.tokens.textHero, 0.42);
    assert.ok(
      getContrastRatio(heroMixed, blueprint.tokens.bgHero) >= 4.5,
      `${slug} persona mix failed on Modular Blueprint dark cobalt hero (${heroMixed})`
    );
  }
});

test('Warm Creator & Workspace defines warm oat/parchment surfaces, generous radii, soft motion, and WCAG AA contrast', () => {
  const orbital = THEME_PRESETS['orbital-command'];
  const warm = THEME_PRESETS['warm-creator'];

  assert.equal(warm.mode, 'light');
  assert.equal(warm.heroMode, 'dark');
  assert.equal(warm.densityProfile, 'warm');
  assert.equal(warm.tokens.radiusCard, '1rem');
  assert.equal(warm.tokens.radiusButton, '0.625rem');
  assert.equal(warm.tokens.heroGridOpacity, '0');
  assert.ok(parseInt(warm.tokens.motionCardMs, 10) > parseInt(orbital.tokens.motionCardMs, 10));

  // Warm oat canvas, creamy parchment, muted sand, and espresso hero contrast checks
  assert.ok(getContrastRatio(warm.tokens.textPrimary, warm.tokens.bgCanvas) >= 14);
  assert.ok(getContrastRatio(warm.tokens.textSecondary, warm.tokens.bgSurfaceMuted) >= 5.0);
  assert.ok(getContrastRatio(warm.tokens.textHero, warm.tokens.bgHero) >= 15);
  assert.ok(getContrastRatio(warm.tokens.textHeroMuted, warm.tokens.bgHero) >= 7.5);
  assert.ok(getContrastRatio(warm.tokens.statusSuccessInk, warm.tokens.bgSurfaceMuted) >= 4.5);
  assert.ok(getContrastRatio(warm.tokens.statusSaleInk, warm.tokens.bgSurfaceMuted) >= 4.5);
  assert.ok(getContrastRatio(warm.tokens.statusDangerInk, warm.tokens.bgSurfaceMuted) >= 4.5);

  const personaSlugs = [
    'ai-workforce',
    'developers-dream',
    'home-office-setup',
    'gamer-setup',
    'graphic-designer',
    'content-creator',
    'mobile-ecosystem',
  ];
  for (const slug of personaSlugs) {
    const persona = getPersonaProfile(slug);
    const heroMixed = mixHexColors(persona.accentColor, warm.tokens.textHero, 0.42);
    assert.ok(
      getContrastRatio(heroMixed, warm.tokens.bgHero) >= 4.5,
      `${slug} persona mix failed on Warm Creator dark espresso hero (${heroMixed})`
    );
  }
});

test('Compact Mobile-First Express defines tight vertical cadence, fastest responsive motion, and WCAG AA contrast', () => {
  const orbital = THEME_PRESETS['orbital-command'];
  const studio = THEME_PRESETS['studio-minimalist'];
  const express = THEME_PRESETS['mobile-express'];

  assert.equal(express.mode, 'light');
  assert.equal(express.heroMode, 'dark');
  assert.equal(express.densityProfile, 'compact');
  assert.equal(express.tokens.radiusCard, '0.625rem');
  assert.equal(express.tokens.radiusButton, '0.5rem');
  assert.equal(express.tokens.heroGridOpacity, '0');

  // Tightest vertical cadence and fastest micro-interaction timing of all presets
  assert.ok(parseFloat(express.tokens.sectionPy) < parseFloat(orbital.tokens.sectionPy));
  assert.ok(parseFloat(express.tokens.sectionPy) < parseFloat(studio.tokens.sectionPy));
  assert.ok(parseFloat(express.tokens.gridGap) < parseFloat(orbital.tokens.gridGap));
  assert.ok(parseInt(express.tokens.motionFastMs, 10) < parseInt(orbital.tokens.motionFastMs, 10));
  assert.ok(parseInt(express.tokens.motionCardMs, 10) < parseInt(orbital.tokens.motionCardMs, 10));
  assert.ok(parseInt(express.tokens.motionCarouselMs, 10) < parseInt(orbital.tokens.motionCarouselMs, 10));

  // Crisp high-scan contrast checks across white canvas, muted utility surface, and dark hero
  assert.ok(getContrastRatio(express.tokens.textPrimary, express.tokens.bgCanvas) >= 15);
  assert.ok(getContrastRatio(express.tokens.textSecondary, express.tokens.bgSurfaceMuted) >= 5.5);
  assert.ok(getContrastRatio(express.tokens.textHero, express.tokens.bgHero) >= 15);
  assert.ok(getContrastRatio(express.tokens.textHeroMuted, express.tokens.bgHero) >= 10);
  assert.ok(getContrastRatio(express.tokens.statusSuccessInk, express.tokens.bgSurfaceMuted) >= 4.5);
  assert.ok(getContrastRatio(express.tokens.statusSaleInk, express.tokens.bgSurfaceMuted) >= 4.5);
  assert.ok(getContrastRatio(express.tokens.statusDangerInk, express.tokens.bgSurfaceMuted) >= 4.5);

  const personaSlugs = [
    'ai-workforce',
    'developers-dream',
    'home-office-setup',
    'gamer-setup',
    'graphic-designer',
    'content-creator',
    'mobile-ecosystem',
  ];
  for (const slug of personaSlugs) {
    const persona = getPersonaProfile(slug);
    const heroMixed = mixHexColors(persona.accentColor, express.tokens.textHero, 0.42);
    assert.ok(
      getContrastRatio(heroMixed, express.tokens.bgHero) >= 4.5,
      `${slug} persona mix failed on Compact Express dark hero (${heroMixed})`
    );
  }
});

test('admin hex overrides remain WCAG AA legible across Studio Minimalist, Orbital Command, and dark Esports theme', () => {
  const palettes = [
    {
      primaryHex: '#EAB308', // bright yellow primary CTA
      accentHex: '#38BDF8', // pale sky accent
      surfaceTintHex: '#FEF9C3', // bright pale surface tint
      onPrimaryHex: '#0F172A',
      onAccentHex: '#0F172A',
    },
    {
      primaryHex: '#10B981', // bright mid-tone emerald
      accentHex: '#F472B6', // pastel pink accent
      surfaceTintHex: '#0F172A', // very dark tint pick tested against light canvas
      onPrimaryHex: '#FFFFFF',
      onAccentHex: '#0F172A',
    },
    {
      primaryHex: '#1E293B', // very dark slate CTA tested against dark canvas inks
      accentHex: '#0F172A', // deep midnight accent
      surfaceTintHex: '#FEF9C3', // pale tint
      onPrimaryHex: '#FFFFFF',
      onAccentHex: '#FFFFFF',
    },
  ];

  for (const customBrand of palettes) {
    for (const key of ALL_THEME_KEYS) {
      const preset = getThemePreset(key);
      const resolved = resolveBrandColorTokens(key, customBrand);

      // Button text on primary CTA meets >= 4.5:1
      assert.ok(
        getContrastRatio(resolved.primaryHex, resolved.onPrimaryHex) >= 4.5,
        `${key} CTA contrast failed`
      );

      // Surface tint remains balanced & readable even when admin picks light tint on dark theme or dark tint on light theme
      assert.ok(
        getContrastRatio(resolved.surfaceTintHex, resolved.onSurfaceTintHex) >= 4.5,
        `${key} surface tint text contrast failed`
      );

      // Canvas-safe primary & accent ink always meets >= 4.5:1 on that theme's canvas
      assert.ok(
        getContrastRatio(resolved.primaryInkOnCanvas, preset.tokens.bgCanvas) >= 4.5,
        `${key} primary ink contrast on canvas failed`
      );
      assert.ok(
        getContrastRatio(resolved.accentInkOnCanvas, preset.tokens.bgCanvas) >= 4.5,
        `${key} accent ink contrast on canvas failed`
      );

      // Hero badge & hero status inks always meet >= 4.5:1 on hero surface
      assert.ok(
        getContrastRatio(resolved.heroBadgeInk, preset.tokens.bgHero) >= 4.5,
        `${key} hero badge ink contrast on hero failed`
      );
      assert.ok(
        getContrastRatio(resolved.heroStatusSuccessInk, preset.tokens.bgHero) >= 4.5,
        `${key} hero success status contrast on hero failed`
      );
      assert.ok(
        getContrastRatio(resolved.heroStatusSaleInk, preset.tokens.bgHero) >= 4.5,
        `${key} hero sale status contrast on hero failed`
      );
      assert.ok(
        getContrastRatio(resolved.statusDangerInk, preset.tokens.bgSurface) >= 4.5,
        `${key} danger status contrast on surface failed`
      );
      assert.ok(
        getContrastRatio(preset.tokens.statusSaleInk, resolved.onStatusSaleHex) >= 4.5,
        `${key} sale button foreground contrast failed`
      );

      // Dark theme surface tint must stay dark rather than washing out into a bright card
      if (preset.mode === 'dark') {
        assert.ok(
          getContrastRatio('#F8FAFC', resolved.surfaceTintHex) >= 7,
          `${key} dark surface tint washed out`
        );
      }
    }
  }
});

test('resolveBrandColorTokens produces complete CSS var payload for SSR and runtime injection', () => {
  const orbital = resolveBrandColorTokens('orbital-command', {
    primaryHex: '#0284C7',
    accentHex: '#38BDF8',
    surfaceTintHex: '#F0F9FF',
    onPrimaryHex: '#FFFFFF',
    onAccentHex: '#0F172A',
  });

  assert.equal(orbital.heroMode, 'dark');
  assert.equal(orbital.cssVars['--brand-primary'], '#0284C7');
  assert.equal(orbital.cssVars['--on-primary'], '#FFFFFF');
  assert.equal(orbital.cssVars['--hero-grid-opacity'], '1');
  assert.ok(orbital.cssVars['--motion-carousel']);

  const studio = resolveBrandColorTokens('studio-minimalist', {
    primaryHex: '#EAB308',
    accentHex: '#38BDF8',
    surfaceTintHex: '#FEF9C3',
    onPrimaryHex: '#0F172A',
    onAccentHex: '#0F172A',
  });

  assert.equal(studio.heroMode, 'light');
  assert.equal(studio.cssVars['--bg-hero'], '#F1EFE9');
  assert.equal(studio.cssVars['--bg-hero-card'], '#FAF9F5');
  assert.equal(studio.cssVars['--hero-grid-opacity'], '0');
  assert.equal(studio.cssVars['--card-shadow'], 'none');
  assert.ok(getContrastRatio(studio.heroBadgeInk, studio.cssVars['--bg-hero']) >= 4.5);

  const esports = resolveBrandColorTokens('esports-rig-lab', {
    primaryHex: '#EAB308',
    accentHex: '#38BDF8',
    surfaceTintHex: '#FEF9C3',
    onPrimaryHex: '#0F172A',
    onAccentHex: '#0F172A',
  });

  assert.equal(esports.mode, 'dark');
  assert.equal(esports.heroMode, 'dark');
  assert.equal(esports.cssVars['--bg-canvas'], '#070A12');
  assert.equal(esports.cssVars['--on-status-sale'], '#0B1220');
  assert.equal(esports.cssVars['--status-danger-ink'], '#F87171');
  assert.equal(esports.cssVars['--hero-ambient-opacity'], '1.15');
  assert.ok(getContrastRatio(esports.primaryInkOnCanvas, esports.cssVars['--bg-canvas']) >= 4.5);

  const blueprint = resolveBrandColorTokens('modular-blueprint', {
    primaryHex: '#0284C7',
    accentHex: '#38BDF8',
    surfaceTintHex: '#E0F2FE',
    onPrimaryHex: '#FFFFFF',
    onAccentHex: '#0F172A',
  });

  assert.equal(blueprint.mode, 'light');
  assert.equal(blueprint.heroMode, 'dark');
  assert.equal(blueprint.cssVars['--bg-canvas'], '#F2F6FC');
  assert.equal(blueprint.cssVars['--bg-hero'], '#071426');
  assert.equal(blueprint.cssVars['--border-hairline'], '#C3D4EA');
  assert.equal(blueprint.cssVars['--hero-grid-opacity'], '1');
  assert.equal(blueprint.cssVars['--hero-ambient-opacity'], '0.85');
  assert.ok(getContrastRatio(blueprint.primaryInkOnCanvas, blueprint.cssVars['--bg-canvas']) >= 4.5);

  const warm = resolveBrandColorTokens('warm-creator', {
    primaryHex: '#B45309',
    accentHex: '#F59E0B',
    surfaceTintHex: '#FEF3C7',
    onPrimaryHex: '#FFFFFF',
    onAccentHex: '#0F172A',
  });

  assert.equal(warm.mode, 'light');
  assert.equal(warm.heroMode, 'dark');
  assert.equal(warm.cssVars['--bg-canvas'], '#F9F5EE');
  assert.equal(warm.cssVars['--bg-surface'], '#FFFDF9');
  assert.equal(warm.cssVars['--bg-surface-muted'], '#F1EADF');
  assert.equal(warm.cssVars['--bg-hero'], '#1B1612');
  assert.equal(warm.cssVars['--radius-card'], '1rem');
  assert.equal(warm.cssVars['--radius-button'], '0.625rem');
  assert.equal(warm.cssVars['--hero-grid-opacity'], '0');
  assert.equal(warm.cssVars['--hero-ambient-opacity'], '0.72');
  assert.equal(warm.cssVars['--status-sale-ink'], '#9A450A');
  assert.equal(warm.cssVars['--status-danger-ink'], '#B91C1C');
  assert.ok(getContrastRatio(warm.primaryInkOnCanvas, warm.cssVars['--bg-canvas']) >= 4.5);

  const express = resolveBrandColorTokens('mobile-express', {
    primaryHex: '#EAB308',
    accentHex: '#38BDF8',
    surfaceTintHex: '#FEF9C3',
    onPrimaryHex: '#0F172A',
    onAccentHex: '#0F172A',
  });

  assert.equal(express.mode, 'light');
  assert.equal(express.heroMode, 'dark');
  assert.equal(express.cssVars['--bg-canvas'], '#FFFFFF');
  assert.equal(express.cssVars['--bg-surface-muted'], '#F2F4F8');
  assert.equal(express.cssVars['--bg-hero'], '#0B111E');
  assert.equal(express.cssVars['--radius-card'], '0.625rem');
  assert.equal(express.cssVars['--radius-button'], '0.5rem');
  assert.equal(express.cssVars['--section-py'], '2.125rem');
  assert.equal(express.cssVars['--grid-gap'], '1.125rem');
  assert.equal(express.cssVars['--hero-grid-opacity'], '0');
  assert.equal(express.cssVars['--hero-ambient-opacity'], '0.6');
  assert.equal(express.cssVars['--status-sale-ink'], '#9A450A');
  assert.equal(express.cssVars['--status-danger-ink'], '#B91C1C');
  assert.equal(express.onPrimaryHex, '#0B1220');
  assert.ok(getContrastRatio(express.primaryInkOnCanvas, express.cssVars['--bg-canvas']) >= 4.5);
});
