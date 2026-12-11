import test from 'node:test';
import assert from 'node:assert/strict';
import type { ThemeKey } from '../types';
import {
  THEME_PRESETS,
  WCAG_AA_NORMAL_RATIO,
  applyThemeToDocument,
  evaluateContrast,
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

const ALL_PERSONA_SLUGS = [
  'ai-workforce',
  'developers-dream',
  'home-office-setup',
  'gamer-setup',
  'graphic-designer',
  'content-creator',
  'mobile-ecosystem',
];

test('all 6 V2.0 themes define distinct surface language, layoutVariant, radius, density, and motion personality', () => {
  const signatures = new Set<string>();
  const radiusSignatures = new Set<string>();
  const layoutVariants = new Set<string>();

  for (const key of ALL_THEME_KEYS) {
    const preset = getThemePreset(key);
    assert.equal(preset.themeKey, key);
    assert.ok(preset.layoutVariant);
    assert.ok(preset.surfaceGrammar.length > 20);
    assert.ok(preset.tokens.bgCanvas);
    assert.ok(preset.tokens.bgSurfaceRaised);
    assert.ok(preset.tokens.borderHairline);
    assert.ok(preset.tokens.radiusBadge);
    assert.ok(preset.tokens.cardPad);
    assert.ok(preset.tokens.sectionPy);
    assert.ok(preset.tokens.motionFastMs);
    assert.ok(preset.tokens.motionBaseMs);
    assert.ok(preset.tokens.motionSlowMs);
    assert.ok(preset.tokens.motionCardMs);
    assert.ok(preset.tokens.motionEaseEmphasized);
    assert.ok(preset.tokens.motionEaseSoft);

    const sig = [
      preset.mode,
      preset.heroMode,
      preset.layoutVariant,
      preset.densityProfile,
      preset.tokens.bgCanvas,
      preset.tokens.radiusCard,
      preset.tokens.sectionPy,
      preset.tokens.motionCardMs,
    ].join('|');
    signatures.add(sig);
    layoutVariants.add(preset.layoutVariant);
    radiusSignatures.add(`${preset.tokens.radiusCard}|${preset.tokens.radiusBadge}`);
  }

  assert.equal(signatures.size, 6);
  assert.equal(layoutVariants.size, 6);
  assert.equal(radiusSignatures.size, 6);
  assert.equal(getThemePreset('unknown-theme').themeKey, 'orbital-command');
  assert.equal(isDarkCanvasTheme('orbital-command'), true);
  assert.equal(isDarkCanvasTheme('esports-rig-lab'), true);
  assert.equal(isDarkCanvasTheme('studio-minimalist'), false);
  assert.equal(isDarkCanvasTheme('modular-blueprint'), false);
  assert.equal(isDarkCanvasTheme('warm-creator'), false);
  assert.equal(isDarkCanvasTheme('mobile-express'), false);
});

test('Orbital Command defines reference dark telemetry deck tokens and WCAG AA contrast', () => {
  const orbital = THEME_PRESETS['orbital-command'];
  const studio = THEME_PRESETS['studio-minimalist'];

  assert.equal(orbital.mode, 'dark');
  assert.equal(orbital.heroMode, 'dark');
  assert.equal(orbital.densityProfile, 'balanced');
  assert.equal(orbital.tokens.bgCanvas, '#0B0F14');
  assert.equal(orbital.tokens.bgSurface, '#121821');
  assert.equal(orbital.tokens.bgSurfaceRaised, '#151B23');
  assert.equal(orbital.tokens.radiusCard, '0.375rem');
  assert.equal(orbital.tokens.radiusButton, '0.25rem');
  assert.equal(orbital.tokens.heroGridOpacity, '1');
  assert.ok(parseInt(orbital.tokens.motionFastMs, 10) < parseInt(studio.tokens.motionFastMs, 10));

  assert.ok(getContrastRatio(orbital.tokens.textPrimary, orbital.tokens.bgCanvas) >= 14);
  assert.ok(getContrastRatio(orbital.tokens.textSecondary, orbital.tokens.bgSurface) >= 6);
  assert.ok(getContrastRatio(orbital.tokens.textHero, orbital.tokens.bgHero) >= 15);
  assert.ok(getContrastRatio(orbital.tokens.statusSuccessInk, orbital.tokens.bgSurface) >= 7);
  assert.ok(getContrastRatio(orbital.tokens.statusSaleInk, orbital.tokens.bgSurface) >= 9);
  assert.ok(getContrastRatio(orbital.tokens.statusDangerInk, orbital.tokens.bgSurface) >= 5);
});

test('Studio Minimalist defines sunlit warm alabaster light gallery, restrained radii, unhurried motion, and WCAG AA contrast', () => {
  const orbital = THEME_PRESETS['orbital-command'];
  const studio = THEME_PRESETS['studio-minimalist'];

  assert.equal(studio.mode, 'light');
  assert.equal(studio.heroMode, 'light');
  assert.equal(studio.densityProfile, 'airy');
  assert.equal(studio.tokens.bgCanvas, '#F7F5F1');
  assert.equal(studio.tokens.bgHero, '#EFECE6');
  assert.equal(studio.tokens.radiusCard, '0.75rem');
  assert.equal(studio.tokens.radiusButton, '0.625rem');
  assert.equal(studio.tokens.cardShadow, 'none');
  assert.equal(studio.tokens.cardPad, '0rem');
  assert.equal(studio.tokens.heroGridOpacity, '0');
  assert.ok(parseFloat(studio.tokens.sectionPy) > parseFloat(orbital.tokens.sectionPy));
  assert.ok(parseFloat(studio.tokens.gridGap) > parseFloat(orbital.tokens.gridGap));
  assert.ok(parseInt(studio.tokens.motionCardMs, 10) > parseInt(orbital.tokens.motionCardMs, 10));
  assert.ok(parseInt(studio.tokens.motionSlowMs, 10) > parseInt(orbital.tokens.motionSlowMs, 10));

  // Sunlit hero & gallery surface contrast checks
  assert.ok(getContrastRatio(studio.tokens.textPrimary, studio.tokens.bgCanvas) >= 12);
  assert.ok(getContrastRatio(studio.tokens.textSecondary, studio.tokens.bgSurface) >= 5.5);
  assert.ok(getContrastRatio(studio.tokens.textHero, studio.tokens.bgHero) >= 12);
  assert.ok(getContrastRatio(studio.tokens.textHeroMuted, studio.tokens.bgHero) >= 5.5);
  assert.ok(getContrastRatio(studio.tokens.textHero, studio.tokens.bgHeroCard) >= 12);

  for (const slug of ALL_PERSONA_SLUGS) {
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

test('Esports & Rig Lab defines obsidian arena tokens, fastest snappy motion, and aggressive sharp geometry', () => {
  const orbital = THEME_PRESETS['orbital-command'];
  const studio = THEME_PRESETS['studio-minimalist'];
  const esports = THEME_PRESETS['esports-rig-lab'];

  assert.equal(esports.mode, 'dark');
  assert.equal(esports.heroMode, 'dark');
  assert.equal(esports.densityProfile, 'high-energy');
  assert.equal(esports.tokens.bgCanvas, '#050608');
  assert.equal(esports.tokens.bgSurfaceRaised, '#0F1115');
  assert.equal(esports.tokens.radiusCard, '0.1875rem');
  assert.ok(parseInt(esports.tokens.motionCardMs, 10) < parseInt(orbital.tokens.motionCardMs, 10));
  assert.ok(parseInt(orbital.tokens.motionCardMs, 10) < parseInt(studio.tokens.motionCardMs, 10));

  assert.ok(getContrastRatio(esports.tokens.textPrimary, esports.tokens.bgCanvas) >= 15);
  assert.ok(getContrastRatio(esports.tokens.textSecondary, esports.tokens.bgSurface) >= 6);
  assert.ok(getContrastRatio(esports.tokens.statusSuccessInk, esports.tokens.bgSurface) >= 7);
  assert.ok(getContrastRatio(esports.tokens.statusSaleInk, esports.tokens.bgSurface) >= 9);
  assert.ok(getContrastRatio(esports.tokens.statusDangerInk, esports.tokens.bgSurface) >= 4.5);

  for (const slug of ALL_PERSONA_SLUGS) {
    const persona = getPersonaProfile(slug);
    const heroMixed = mixHexColors(persona.accentColor, esports.tokens.textHero, 0.42);
    const cardMixed = mixHexColors(persona.accentColor, esports.tokens.textPrimary, 0.42);
    assert.ok(getContrastRatio(heroMixed, esports.tokens.bgHero) >= 4.5);
    assert.ok(getContrastRatio(cardMixed, esports.tokens.bgSurface) >= 4.5);
  }
});

test('Modular Grid / Blueprint defines slate-mist CAD drafting surfaces, 0-2px schematic radii, and WCAG AA contrast', () => {
  const studio = THEME_PRESETS['studio-minimalist'];
  const blueprint = THEME_PRESETS['modular-blueprint'];

  assert.equal(blueprint.mode, 'light');
  assert.equal(blueprint.heroMode, 'dark');
  assert.equal(blueprint.densityProfile, 'schematic');
  assert.equal(blueprint.tokens.bgCanvas, '#E8ECF0');
  assert.equal(blueprint.tokens.radiusCard, '0.125rem');
  assert.equal(blueprint.tokens.radiusBadge, '0px');
  assert.equal(blueprint.tokens.heroGridOpacity, '1');
  assert.ok(parseFloat(blueprint.tokens.gridGap) < parseFloat(studio.tokens.gridGap));

  assert.ok(getContrastRatio(blueprint.tokens.textPrimary, blueprint.tokens.bgCanvas) >= 12);
  assert.ok(getContrastRatio(blueprint.tokens.textSecondary, blueprint.tokens.bgSurfaceMuted) >= 5.0);
  assert.ok(getContrastRatio(blueprint.tokens.textHero, blueprint.tokens.bgHero) >= 15);
  assert.ok(getContrastRatio(blueprint.tokens.textHeroMuted, blueprint.tokens.bgHero) >= 7);
  assert.ok(getContrastRatio(blueprint.tokens.statusSuccessInk, blueprint.tokens.bgSurfaceMuted) >= 4.5);
  assert.ok(getContrastRatio(blueprint.tokens.statusSaleInk, blueprint.tokens.bgSurfaceMuted) >= 4.5);
  assert.ok(getContrastRatio(blueprint.tokens.statusDangerInk, blueprint.tokens.bgSurfaceMuted) >= 4.5);
});

test('Warm Creator & Workspace defines oat/sand/parchment surfaces, 16px radii, soft motion, and WCAG AA contrast', () => {
  const orbital = THEME_PRESETS['orbital-command'];
  const warm = THEME_PRESETS['warm-creator'];

  assert.equal(warm.mode, 'light');
  assert.equal(warm.heroMode, 'dark');
  assert.equal(warm.densityProfile, 'warm');
  assert.equal(warm.tokens.bgCanvas, '#F4EFE6');
  assert.equal(warm.tokens.bgSurfaceMuted, '#E8DFD0');
  assert.equal(warm.tokens.radiusCard, '1rem');
  assert.equal(warm.tokens.radiusButton, '0.75rem');
  assert.equal(warm.tokens.heroGridOpacity, '0');
  assert.ok(parseInt(warm.tokens.motionCardMs, 10) > parseInt(orbital.tokens.motionCardMs, 10));

  assert.ok(getContrastRatio(warm.tokens.textPrimary, warm.tokens.bgCanvas) >= 13);
  assert.ok(getContrastRatio(warm.tokens.textSecondary, warm.tokens.bgSurfaceMuted) >= 5.0);
  assert.ok(getContrastRatio(warm.tokens.textHero, warm.tokens.bgHero) >= 15);
  assert.ok(getContrastRatio(warm.tokens.textHeroMuted, warm.tokens.bgHero) >= 7.5);
  assert.ok(getContrastRatio(warm.tokens.statusSuccessInk, warm.tokens.bgSurfaceMuted) >= 4.5);
  assert.ok(getContrastRatio(warm.tokens.statusSaleInk, warm.tokens.bgSurfaceMuted) >= 4.5);
  assert.ok(getContrastRatio(warm.tokens.statusDangerInk, warm.tokens.bgSurfaceMuted) >= 4.5);
});

test('Compact Mobile-First Express defines tight vertical cadence, compact cards, fast responsive motion, and WCAG AA contrast', () => {
  const orbital = THEME_PRESETS['orbital-command'];
  const studio = THEME_PRESETS['studio-minimalist'];
  const express = THEME_PRESETS['mobile-express'];

  assert.equal(express.mode, 'light');
  assert.equal(express.heroMode, 'dark');
  assert.equal(express.densityProfile, 'compact');
  assert.equal(express.tokens.bgCanvas, '#FFFFFF');
  assert.equal(express.tokens.radiusCard, '0.5625rem');
  assert.equal(express.tokens.radiusButton, '0.5rem');
  assert.equal(express.tokens.sectionPy, '2rem');
  assert.equal(express.tokens.heroGridOpacity, '0');

  assert.ok(parseFloat(express.tokens.sectionPy) < parseFloat(orbital.tokens.sectionPy));
  assert.ok(parseFloat(express.tokens.sectionPy) < parseFloat(studio.tokens.sectionPy));
  assert.ok(parseFloat(express.tokens.gridGap) < parseFloat(orbital.tokens.gridGap));
  assert.ok(parseInt(express.tokens.motionFastMs, 10) < parseInt(studio.tokens.motionFastMs, 10));
  assert.ok(parseInt(express.tokens.motionCardMs, 10) < parseInt(orbital.tokens.motionCardMs, 10));
  assert.ok(parseInt(express.tokens.motionCarouselMs, 10) < parseInt(orbital.tokens.motionCarouselMs, 10));

  assert.ok(getContrastRatio(express.tokens.textPrimary, express.tokens.bgCanvas) >= 15);
  assert.ok(getContrastRatio(express.tokens.textSecondary, express.tokens.bgSurfaceMuted) >= 5.5);
  assert.ok(getContrastRatio(express.tokens.textHero, express.tokens.bgHero) >= 15);
  assert.ok(getContrastRatio(express.tokens.textHeroMuted, express.tokens.bgHero) >= 10);
});

test('persona ink mixes remain readable on all 6 theme card surfaces', () => {
  for (const key of ALL_THEME_KEYS) {
    const preset = getThemePreset(key);
    for (const slug of ALL_PERSONA_SLUGS) {
      const persona = getPersonaProfile(slug);
      const cardInk = mixHexColors(persona.accentColor, preset.tokens.textPrimary, 0.44);
      assert.ok(
        getContrastRatio(cardInk, preset.tokens.bgSurface) >= 4.5,
        `${key}/${slug} card ink contrast failed (${cardInk} on ${preset.tokens.bgSurface})`
      );
    }
  }
});

test('admin hex overrides remain WCAG AA legible across all 6 V2.0 themes', () => {
  const palettes = [
    {
      primaryHex: '#0369A1',
      accentHex: '#38BDF8',
      surfaceTintHex: '#F0F9FF',
      onPrimaryHex: '#FFFFFF',
      onAccentHex: '#0F172A',
    },
    {
      primaryHex: '#0284C7',
      accentHex: '#767676',
      surfaceTintHex: '#F0F9FF',
      onPrimaryHex: '#0B1220',
      onAccentHex: '#FFFFFF',
    },
    {
      primaryHex: '#EAB308',
      accentHex: '#38BDF8',
      surfaceTintHex: '#FEF9C3',
      onPrimaryHex: '#0F172A',
      onAccentHex: '#0F172A',
    },
    {
      primaryHex: '#10B981',
      accentHex: '#F472B6',
      surfaceTintHex: '#0F172A',
      onPrimaryHex: '#FFFFFF',
      onAccentHex: '#0F172A',
    },
    {
      primaryHex: '#1E293B',
      accentHex: '#0F172A',
      surfaceTintHex: '#FEF9C3',
      onPrimaryHex: '#FFFFFF',
      onAccentHex: '#FFFFFF',
    },
  ];

  for (const customBrand of palettes) {
    for (const key of ALL_THEME_KEYS) {
      const preset = getThemePreset(key);
      const resolved = resolveBrandColorTokens(key, customBrand);

      assert.ok(
        getContrastRatio(resolved.primaryHex, resolved.onPrimaryHex) >= 4.5,
        `${key} CTA contrast failed`
      );
      assert.ok(
        getContrastRatio(resolved.surfaceTintHex, resolved.onSurfaceTintHex) >= 4.5,
        `${key} surface tint text contrast failed`
      );
      assert.ok(
        getContrastRatio(resolved.primaryInkOnCanvas, preset.tokens.bgCanvas) >= 4.5,
        `${key} primary ink contrast on canvas failed`
      );
      assert.ok(
        getContrastRatio(resolved.accentInkOnCanvas, preset.tokens.bgCanvas) >= 4.5,
        `${key} accent ink contrast on canvas failed`
      );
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

      if (preset.mode === 'dark') {
        assert.ok(
          getContrastRatio('#F8FAFC', resolved.surfaceTintHex) >= 7,
          `${key} dark surface tint washed out`
        );
      }
    }
  }
});

test('Studio Minimalist restrains bold primary tinting on light surfaces', () => {
  const studio = resolveBrandColorTokens('studio-minimalist', {
    primaryHex: '#E11D48',
    accentHex: '#FB7185',
    surfaceTintHex: '#FFE4E6',
    onPrimaryHex: '#FFFFFF',
    onAccentHex: '#0F172A',
  });
  const warm = resolveBrandColorTokens('warm-creator', {
    primaryHex: '#E11D48',
    accentHex: '#FB7185',
    surfaceTintHex: '#FFE4E6',
    onPrimaryHex: '#FFFFFF',
    onAccentHex: '#0F172A',
  });

  // Studio Minimalist mixes less saturated tint into bgSurface than Warm Creator
  assert.ok(
    getContrastRatio('#171614', studio.surfaceTintHex) >=
      getContrastRatio('#171614', warm.surfaceTintHex)
  );
});

test('resolveBrandColorTokens produces complete V2.0 CSS var payload for SSR and runtime injection', () => {
  const orbital = resolveBrandColorTokens('orbital-command', {
    primaryHex: '#0284C7',
    accentHex: '#38BDF8',
    surfaceTintHex: '#F0F9FF',
    onPrimaryHex: '#FFFFFF',
    onAccentHex: '#0F172A',
  });

  assert.equal(orbital.mode, 'dark');
  assert.equal(orbital.heroMode, 'dark');
  assert.equal(orbital.cssVars['--bg-canvas'], '#0B0F14');
  assert.equal(orbital.cssVars['--bg-surface'], '#121821');
  assert.equal(orbital.cssVars['--radius-card'], '0.375rem');
  assert.equal(orbital.cssVars['--motion-base'], '220ms');
  assert.equal(orbital.cssVars['--motion-slow'], '400ms');
  assert.equal(orbital.cssVars['--ease-soft'], 'cubic-bezier(0.33, 1, 0.68, 1)');
  assert.ok(getContrastRatio(orbital.primaryInkOnCanvas, orbital.cssVars['--bg-canvas']) >= 4.5);

  const studio = resolveBrandColorTokens('studio-minimalist', {
    primaryHex: '#EAB308',
    accentHex: '#38BDF8',
    surfaceTintHex: '#FEF9C3',
    onPrimaryHex: '#0F172A',
    onAccentHex: '#0F172A',
  });

  assert.equal(studio.mode, 'light');
  assert.equal(studio.heroMode, 'light');
  assert.equal(studio.cssVars['--bg-canvas'], '#F7F5F1');
  assert.equal(studio.cssVars['--bg-hero'], '#EFECE6');
  assert.equal(studio.cssVars['--radius-card'], '0.75rem');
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
  assert.equal(esports.cssVars['--bg-canvas'], '#050608');
  assert.equal(esports.cssVars['--radius-card'], '0.1875rem');
  assert.equal(esports.cssVars['--hero-ambient-opacity'], '1.18');
});

test('strict WCAG AA foreground picker refuses 4.05 mid-tone exceptions and enforces >= 4.5:1', () => {
  const sky = resolveBrandColorTokens('orbital-command', {
    primaryHex: '#0284C7',
    accentHex: '#38BDF8',
    surfaceTintHex: '#F0F9FF',
    onPrimaryHex: '#FFFFFF',
    onAccentHex: '#0B1220',
  });
  assert.ok(getContrastRatio(sky.primaryHex, sky.onPrimaryHex) >= WCAG_AA_NORMAL_RATIO);
  assert.equal(sky.onPrimaryHex, '#0B1220');

  const deepSky = resolveBrandColorTokens('orbital-command', {
    primaryHex: '#0369A1',
    accentHex: '#38BDF8',
    surfaceTintHex: '#F0F9FF',
    onPrimaryHex: '#FFFFFF',
    onAccentHex: '#0B1220',
  });
  assert.equal(deepSky.onPrimaryHex, '#FFFFFF');
  assert.equal(evaluateContrast(deepSky.onPrimaryHex, deepSky.primaryHex).meetsAA, true);
});

test('applyThemeToDocument mounts silently first and enables cross-fade data-theme-switching on live theme changes', () => {
  const properties = new Map<string, string>();
  const mockRoot = {
    dataset: {} as Record<string, string | undefined>,
    style: {
      setProperty(k: string, v: string) {
        properties.set(k, v);
      },
    },
  } as unknown as HTMLElement;

  const brand = {
    primaryHex: '#0369A1',
    accentHex: '#38BDF8',
    surfaceTintHex: '#F0F9FF',
    onPrimaryHex: '#FFFFFF',
    onAccentHex: '#0F172A',
  };

  // Initial mount: no theme-switching flash
  applyThemeToDocument('orbital-command', brand, mockRoot);
  assert.equal(mockRoot.dataset.theme, 'orbital-command');
  assert.equal(mockRoot.dataset.themeMode, 'dark');
  assert.equal(mockRoot.dataset.heroMode, 'dark');
  assert.equal(mockRoot.dataset.layoutVariant, 'command-deck');
  assert.equal(mockRoot.dataset.themeSwitching, undefined);
  assert.equal(properties.get('--bg-canvas'), '#0B0F14');

  // Interactive theme switch: marks data-theme-switching="true" and updates tokens atomically
  applyThemeToDocument('studio-minimalist', brand, mockRoot);
  assert.equal(mockRoot.dataset.theme, 'studio-minimalist');
  assert.equal(mockRoot.dataset.themeMode, 'light');
  assert.equal(mockRoot.dataset.heroMode, 'light');
  assert.equal(mockRoot.dataset.layoutVariant, 'editorial-gallery');
  assert.equal(mockRoot.dataset.themeSwitching, 'true');
  assert.equal(properties.get('--bg-canvas'), '#F7F5F1');
});
