import type { ThemeKey } from '../types';
import type { ThemePreset } from './types';
import { orbitalCommandPreset } from './tokens/orbital-command';
import { studioMinimalistPreset } from './tokens/studio-minimalist';
import { esportsRigLabPreset } from './tokens/esports-rig-lab';
import { modularBlueprintPreset } from './tokens/modular-blueprint';
import { warmCreatorPreset } from './tokens/warm-creator';
import { compactExpressPreset } from './tokens/compact-express';

export const THEME_PRESETS: Record<ThemeKey, ThemePreset> = {
  'orbital-command': orbitalCommandPreset,
  'studio-minimalist': studioMinimalistPreset,
  'esports-rig-lab': esportsRigLabPreset,
  'modular-blueprint': modularBlueprintPreset,
  'warm-creator': warmCreatorPreset,
  'mobile-express': compactExpressPreset,
};

export function getThemePreset(themeKey?: string): ThemePreset {
  if (themeKey && themeKey in THEME_PRESETS) {
    return THEME_PRESETS[themeKey as ThemeKey];
  }
  return THEME_PRESETS['orbital-command'];
}

export function isDarkCanvasTheme(themeKey?: string): boolean {
  return getThemePreset(themeKey).mode === 'dark';
}

export type {
  HeroSurfaceMode,
  ResolvedThemeBrandTokens,
  StorefrontLayoutVariant,
  ThemeBrandInput,
  ThemeCanvasMode,
  ThemePreset,
  ThemeTokens,
} from './types';

export {
  WCAG_AA_LARGE_RATIO,
  WCAG_AA_NORMAL_RATIO,
  balanceSurfaceTint,
  ensureInkContrast,
  evaluateContrast,
  getContrastRatio,
  getRelativeLuminance,
  mixHexColors,
  normalizeHex,
  parseHexRgb,
  pickContrastForeground,
  type ContrastEvaluation,
} from './contrast';

export {
  applyThemeToDocument,
  resolveBrandColorTokens,
} from './applyTheme';
