import test from 'node:test';
import assert from 'node:assert/strict';
import type { ThemeKey } from '../types';
import {
  THEME_PRESETS,
  getContrastRatio,
  getThemePreset,
  isDarkCanvasTheme,
  resolveBrandColorTokens,
} from './themePresets';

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
});

test('Orbital Command preserves high contrast on primary text, secondary text, and hero plane', () => {
  const orbital = THEME_PRESETS['orbital-command'];
  assert.ok(getContrastRatio(orbital.tokens.textPrimary, orbital.tokens.bgCanvas) >= 10);
  assert.ok(getContrastRatio(orbital.tokens.textSecondary, orbital.tokens.bgSurface) >= 4.5);
  assert.ok(getContrastRatio(orbital.tokens.textHero, orbital.tokens.bgHero) >= 12);
});

test('admin hex overrides remain WCAG AA legible across Orbital Command and dark Esports theme', () => {
  const customBrand = {
    primaryHex: '#EAB308', // bright yellow primary CTA
    accentHex: '#38BDF8', // pale sky accent
    surfaceTintHex: '#FEF9C3', // bright pale surface tint
    onPrimaryHex: '#0F172A',
    onAccentHex: '#0F172A',
  };

  for (const key of ALL_THEME_KEYS) {
    const preset = getThemePreset(key);
    const resolved = resolveBrandColorTokens(key, customBrand);

    // Button text on primary CTA meets >= 4.5:1
    assert.ok(
      getContrastRatio(resolved.primaryHex, resolved.onPrimaryHex) >= 4.5,
      `${key} CTA contrast failed`
    );

    // Surface tint remains balanced & readable even when admin picks light tint on dark theme
    assert.ok(
      getContrastRatio(resolved.surfaceTintHex, resolved.onSurfaceTintHex) >= 4.5,
      `${key} surface tint text contrast failed`
    );

    // Canvas-safe accent ink always meets >= 4.5:1 on that theme's canvas
    assert.ok(
      getContrastRatio(resolved.accentInkOnCanvas, preset.tokens.bgCanvas) >= 4.5,
      `${key} accent ink contrast on canvas failed`
    );

    // Dark theme surface tint must stay dark rather than washing out into a bright card
    if (preset.mode === 'dark') {
      assert.ok(
        getContrastRatio('#F8FAFC', resolved.surfaceTintHex) >= 7,
        `${key} dark surface tint washed out`
      );
    }
  }
});

test('resolveBrandColorTokens produces complete CSS var payload for SSR and runtime injection', () => {
  const resolved = resolveBrandColorTokens('orbital-command', {
    primaryHex: '#0284C7',
    accentHex: '#38BDF8',
    surfaceTintHex: '#F0F9FF',
    onPrimaryHex: '#FFFFFF',
    onAccentHex: '#0F172A',
  });

  assert.equal(resolved.cssVars['--brand-primary'], '#0284C7');
  assert.equal(resolved.cssVars['--on-primary'], '#FFFFFF');
  assert.equal(resolved.cssVars['--hero-grid-opacity'], '1');
  assert.ok(resolved.cssVars['--motion-carousel']);
});
