import type { BrandColorScheme, ThemeKey } from '../types';

export type ThemeCanvasMode = 'light' | 'dark';
export type HeroSurfaceMode = 'light' | 'dark';

export interface ThemeTokens {
  bgCanvas: string;
  bgSurface: string;
  bgSurfaceMuted: string;
  bgStudioPad: string;
  bgHero: string;
  bgHeroCard: string;
  textPrimary: string;
  textSecondary: string;
  textHero: string;
  textHeroMuted: string;
  borderHairline: string;
  borderHero: string;
  radiusCard: string;
  radiusButton: string;
  cardShadow: string;
  cardShadowHover: string;
  sectionPy: string;
  gridGap: string;
  motionFastMs: string;
  motionCardMs: string;
  motionCarouselMs: string;
  motionEase: string;
  displayTracking: string;
  heroGridOpacity: string;
  statusSuccessInk: string;
  statusSaleInk: string;
  statusDangerInk: string;
}

export interface ThemePreset {
  themeKey: ThemeKey;
  displayName: string;
  mode: ThemeCanvasMode;
  heroMode: HeroSurfaceMode;
  surfaceGrammar: string;
  densityProfile: 'balanced' | 'airy' | 'high-energy' | 'schematic' | 'warm' | 'compact';
  tokens: ThemeTokens;
}

export const THEME_PRESETS: Record<ThemeKey, ThemePreset> = {
  'orbital-command': {
    themeKey: 'orbital-command',
    displayName: 'Orbital Command',
    mode: 'light',
    heroMode: 'dark',
    surfaceGrammar: 'Telemetry command-deck slate hero with razor-hairline precision gallery cards',
    densityProfile: 'balanced',
    tokens: {
      bgCanvas: '#F5F7FA',
      bgSurface: '#FFFFFF',
      bgSurfaceMuted: '#EBF0F6',
      bgStudioPad: '#E6ECF3',
      bgHero: '#070B13',
      bgHeroCard: '#0E1523',
      textPrimary: '#0B1220',
      textSecondary: '#4E5D73',
      textHero: '#F8FAFC',
      textHeroMuted: '#94A3B8',
      borderHairline: '#D3DCE6',
      borderHero: '#1F2C42',
      radiusCard: '0.25rem',
      radiusButton: '0.1875rem',
      cardShadow: '0 1px 2px rgba(7, 11, 19, 0.04)',
      cardShadowHover: '0 10px 24px -14px rgba(7, 11, 19, 0.16)',
      sectionPy: '3rem',
      gridGap: '1.75rem',
      motionFastMs: '140ms',
      motionCardMs: '180ms',
      motionCarouselMs: '260ms',
      motionEase: 'cubic-bezier(0.2, 0.9, 0.3, 1)',
      displayTracking: '-0.02em',
      heroGridOpacity: '1',
      statusSuccessInk: '#047857',
      statusSaleInk: '#B45309',
      statusDangerInk: '#DC2626',
    },
  },
  'studio-minimalist': {
    themeKey: 'studio-minimalist',
    displayName: 'Studio Minimalist',
    mode: 'light',
    heroMode: 'light',
    surfaceGrammar: 'Sunlit alabaster & warm stone gallery planes with whisper 1px hairlines and unhurried whitespace',
    densityProfile: 'airy',
    tokens: {
      bgCanvas: '#FAF9F6',
      bgSurface: '#FFFFFF',
      bgSurfaceMuted: '#F3F1EC',
      bgStudioPad: '#EDEAE2',
      bgHero: '#F1EFE9',
      bgHeroCard: '#FAF9F5',
      textPrimary: '#161513',
      textSecondary: '#5F5D57',
      textHero: '#161513',
      textHeroMuted: '#5C5953',
      borderHairline: '#E3E0D7',
      borderHero: '#DBD7CC',
      radiusCard: '0.125rem',
      radiusButton: '0.125rem',
      cardShadow: 'none',
      cardShadowHover: '0 12px 28px -20px rgba(22, 21, 19, 0.14)',
      sectionPy: '4.25rem',
      gridGap: '2.25rem',
      motionFastMs: '220ms',
      motionCardMs: '300ms',
      motionCarouselMs: '360ms',
      motionEase: 'cubic-bezier(0.16, 1, 0.3, 1)',
      displayTracking: '-0.025em',
      heroGridOpacity: '0',
      statusSuccessInk: '#047857',
      statusSaleInk: '#9A450A',
      statusDangerInk: '#DC2626',
    },
  },
  'esports-rig-lab': {
    themeKey: 'esports-rig-lab',
    displayName: 'Esports & Rig Lab',
    mode: 'dark',
    heroMode: 'dark',
    surfaceGrammar: 'Deep obsidian carbon arena with sharp edge definition, high-voltage contrast, and rapid response feel',
    densityProfile: 'high-energy',
    tokens: {
      bgCanvas: '#070A12',
      bgSurface: '#0E1422',
      bgSurfaceMuted: '#151E30',
      bgStudioPad: '#1A2438',
      bgHero: '#04060B',
      bgHeroCard: '#0A101D',
      textPrimary: '#F8FAFC',
      textSecondary: '#A3B1C6',
      textHero: '#F8FAFC',
      textHeroMuted: '#A3B1C6',
      borderHairline: '#23314B',
      borderHero: '#1E2B42',
      radiusCard: '0.25rem',
      radiusButton: '0.1875rem',
      cardShadow: '0 4px 18px -8px rgba(0, 0, 0, 0.62)',
      cardShadowHover: '0 16px 32px -12px rgba(0, 0, 0, 0.8)',
      sectionPy: '2.75rem',
      gridGap: '1.5rem',
      motionFastMs: '120ms',
      motionCardMs: '160ms',
      motionCarouselMs: '220ms',
      motionEase: 'cubic-bezier(0.25, 1, 0.35, 1)',
      displayTracking: '-0.015em',
      heroGridOpacity: '0.9',
      statusSuccessInk: '#34D399',
      statusSaleInk: '#FBBF24',
      statusDangerInk: '#F87171',
    },
  },
  'modular-blueprint': {
    themeKey: 'modular-blueprint',
    displayName: 'Modular Grid / Blueprint',
    mode: 'light',
    heroMode: 'dark',
    surfaceGrammar: 'Tactile CAD drafting grid with crisp 1px module cells, cobalt blueprint hero, and structural borders',
    densityProfile: 'schematic',
    tokens: {
      bgCanvas: '#F2F6FC',
      bgSurface: '#FFFFFF',
      bgSurfaceMuted: '#E7EFF9',
      bgStudioPad: '#DFEAF7',
      bgHero: '#071426',
      bgHeroCard: '#0D203B',
      textPrimary: '#0B192C',
      textSecondary: '#465D78',
      textHero: '#F8FAFC',
      textHeroMuted: '#99B4D4',
      borderHairline: '#C3D4EA',
      borderHero: '#1D3C66',
      radiusCard: '0.125rem',
      radiusButton: '0.125rem',
      cardShadow: '0 1px 0 rgba(11, 25, 44, 0.06)',
      cardShadowHover: '0 8px 20px -12px rgba(7, 20, 38, 0.18)',
      sectionPy: '3rem',
      gridGap: '1.5rem',
      motionFastMs: '140ms',
      motionCardMs: '180ms',
      motionCarouselMs: '240ms',
      motionEase: 'cubic-bezier(0.2, 0.9, 0.3, 1)',
      displayTracking: '-0.01em',
      heroGridOpacity: '1',
      statusSuccessInk: '#047857',
      statusSaleInk: '#9A450A',
      statusDangerInk: '#B91C1C',
    },
  },
  'warm-creator': {
    themeKey: 'warm-creator',
    displayName: 'Warm Creator & Workspace',
    mode: 'light',
    heroMode: 'dark',
    surfaceGrammar: 'Warm oat & creamy parchment desk lookbook with generous radii and gentle lift',
    densityProfile: 'warm',
    tokens: {
      bgCanvas: '#F9F5EE',
      bgSurface: '#FFFDF9',
      bgSurfaceMuted: '#F1EADF',
      bgStudioPad: '#EBE2D4',
      bgHero: '#1B1612',
      bgHeroCard: '#27201B',
      textPrimary: '#1F1A17',
      textSecondary: '#655B52',
      textHero: '#FAF8F5',
      textHeroMuted: '#BEB3A7',
      borderHairline: '#E3D9CA',
      borderHero: '#3B322A',
      radiusCard: '1rem',
      radiusButton: '0.625rem',
      cardShadow: '0 4px 16px -10px rgba(42, 30, 18, 0.08)',
      cardShadowHover: '0 14px 28px -14px rgba(42, 30, 18, 0.16)',
      sectionPy: '3.5rem',
      gridGap: '1.875rem',
      motionFastMs: '200ms',
      motionCardMs: '260ms',
      motionCarouselMs: '300ms',
      motionEase: 'cubic-bezier(0.16, 1, 0.3, 1)',
      displayTracking: '-0.02em',
      heroGridOpacity: '0',
      statusSuccessInk: '#047857',
      statusSaleInk: '#9A450A',
      statusDangerInk: '#B91C1C',
    },
  },
  'mobile-express': {
    themeKey: 'mobile-express',
    displayName: 'Compact Mobile-First Express',
    mode: 'light',
    heroMode: 'dark',
    surfaceGrammar: 'Tight vertical cadence with high-legibility borders and fast thumb-reach rhythm',
    densityProfile: 'compact',
    tokens: {
      bgCanvas: '#FFFFFF',
      bgSurface: '#FFFFFF',
      bgSurfaceMuted: '#F2F4F8',
      bgStudioPad: '#EAEEF4',
      bgHero: '#0B111E',
      bgHeroCard: '#151F32',
      textPrimary: '#0B1220',
      textSecondary: '#4B586E',
      textHero: '#F8FAFC',
      textHeroMuted: '#CBD5E1',
      borderHairline: '#CBD5E1',
      borderHero: '#273449',
      radiusCard: '0.625rem',
      radiusButton: '0.5rem',
      cardShadow: '0 1px 3px rgba(15, 23, 42, 0.06)',
      cardShadowHover: '0 8px 18px -12px rgba(15, 23, 42, 0.14)',
      sectionPy: '2.125rem',
      gridGap: '1.125rem',
      motionFastMs: '110ms',
      motionCardMs: '150ms',
      motionCarouselMs: '200ms',
      motionEase: 'cubic-bezier(0.2, 0.9, 0.3, 1)',
      displayTracking: '-0.015em',
      heroGridOpacity: '0',
      statusSuccessInk: '#047857',
      statusSaleInk: '#9A450A',
      statusDangerInk: '#B91C1C',
    },
  },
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

export function normalizeHex(raw: string | undefined, fallback: string): string {
  const trimmed = (raw || '').trim();
  if (/^#[0-9A-Fa-f]{6}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  return fallback.toUpperCase();
}

export function parseHexRgb(hex: string): [number, number, number] {
  const clean = normalizeHex(hex, '#0284C7').slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

export function getRelativeLuminance(hex: string): number {
  const [r8, g8, b8] = parseHexRgb(hex);
  const toLinear = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r8) + 0.7152 * toLinear(g8) + 0.0722 * toLinear(b8);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const bright = Math.max(lumA, lumB);
  const dark = Math.min(lumA, lumB);
  return (bright + 0.05) / (dark + 0.05);
}

export function mixHexColors(hexA: string, hexB: string, weightA: number): string {
  const w = Math.max(0, Math.min(1, weightA));
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const mix = (a: number, b: number) => Math.round(a * w + b * (1 - w));
  const toHex = (n: number) => n.toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(mix(r1, r2))}${toHex(mix(g1, g2))}${toHex(mix(b1, b2))}`;
}

export function pickContrastForeground(
  bgHex: string,
  lightHex = '#FFFFFF',
  darkHex = '#0B1220'
): string {
  const lightRatio = getContrastRatio(bgHex, lightHex);
  const darkRatio = getContrastRatio(bgHex, darkHex);
  // Saturated mid-tone brand primaries (e.g. #0284C7 at 4.10:1) read cleaner with white bold button labels
  if (lightRatio >= 4.05 && lightHex.toUpperCase() === '#FFFFFF' && darkHex.toUpperCase() === '#0B1220') {
    return lightHex;
  }
  return lightRatio >= darkRatio ? lightHex : darkHex;
}

export function ensureInkContrast(
  inkHex: string,
  bgHex: string,
  minRatio = 4.5
): string {
  const cleanInk = normalizeHex(inkHex, '#0284C7');
  if (getContrastRatio(cleanInk, bgHex) >= minRatio) {
    return cleanInk;
  }
  const bgLum = getRelativeLuminance(bgHex);
  const target = bgLum < 0.35 ? '#F8FAFC' : '#0B1220';
  for (let step = 1; step <= 10; step++) {
    const candidate = mixHexColors(target, cleanInk, step / 10);
    if (getContrastRatio(candidate, bgHex) >= minRatio) {
      return candidate;
    }
  }
  return target;
}

export function balanceSurfaceTint(
  themeKey: string | undefined,
  rawSurfaceTintHex: string,
  primaryHex: string
): string {
  const preset = getThemePreset(themeKey);
  const cleanTint = normalizeHex(rawSurfaceTintHex, '#F0F9FF');
  const cleanPrimary = normalizeHex(primaryHex, '#0284C7');

  if (preset.mode === 'dark') {
    const baseDark = mixHexColors(preset.tokens.bgSurface, cleanPrimary, 0.84);
    return mixHexColors(baseDark, cleanTint, 0.9);
  }

  // Keep light-theme surfaces subtle so strong/dark admin surfaceTint picks never wash out text
  if (getRelativeLuminance(cleanTint) < 0.72) {
    return mixHexColors(preset.tokens.bgSurface, cleanTint, 0.82);
  }
  return mixHexColors(cleanTint, preset.tokens.bgSurface, 0.85);
}

export interface ResolvedThemeBrandTokens {
  themeKey: ThemeKey;
  mode: ThemeCanvasMode;
  heroMode: HeroSurfaceMode;
  primaryHex: string;
  onPrimaryHex: string;
  primaryInkOnCanvas: string;
  accentHex: string;
  onAccentHex: string;
  accentInkOnCanvas: string;
  surfaceTintHex: string;
  onSurfaceTintHex: string;
  heroBadgeBg: string;
  heroBadgeBorder: string;
  heroBadgeInk: string;
  heroStatusSuccessInk: string;
  heroStatusSaleInk: string;
  statusDangerInk: string;
  onStatusSaleHex: string;
  cssVars: Record<string, string>;
}

export function resolveBrandColorTokens(
  themeKey: string | undefined,
  brandColors: BrandColorScheme
): ResolvedThemeBrandTokens {
  const preset = getThemePreset(themeKey);
  const primaryHex = normalizeHex(brandColors.primaryHex, '#0284C7');
  const accentHex = normalizeHex(brandColors.accentHex, '#38BDF8');
  const rawSurfaceTint = normalizeHex(brandColors.surfaceTintHex, '#F0F9FF');

  const onPrimaryHex = pickContrastForeground(primaryHex);
  const onAccentHex = pickContrastForeground(accentHex);
  const primaryInkOnCanvas = ensureInkContrast(primaryHex, preset.tokens.bgCanvas, 4.5);
  const accentInkOnCanvas = ensureInkContrast(accentHex, preset.tokens.bgCanvas, 4.5);

  const surfaceTintHex = balanceSurfaceTint(preset.themeKey, rawSurfaceTint, primaryHex);
  const onSurfaceTintHex = pickContrastForeground(surfaceTintHex, '#F8FAFC', preset.tokens.textPrimary);

  const isLightHero = preset.heroMode === 'light';
  const [pr, pg, pb] = parseHexRgb(primaryHex);
  const heroBadgeBg = isLightHero
    ? `rgba(${pr}, ${pg}, ${pb}, 0.08)`
    : `rgba(${pr}, ${pg}, ${pb}, 0.14)`;
  const heroBadgeBorder = isLightHero
    ? `rgba(${pr}, ${pg}, ${pb}, 0.28)`
    : `rgba(${pr}, ${pg}, ${pb}, 0.42)`;
  const heroBadgeInk = ensureInkContrast(accentHex, preset.tokens.bgHero, 4.5);
  const heroStatusSuccessInk = isLightHero
    ? ensureInkContrast(preset.tokens.statusSuccessInk, preset.tokens.bgHero, 4.5)
    : '#34D399';
  const heroStatusSaleInk = isLightHero
    ? ensureInkContrast(preset.tokens.statusSaleInk, preset.tokens.bgHero, 4.5)
    : '#FBBF24';
  const statusDangerInk = ensureInkContrast(preset.tokens.statusDangerInk, preset.tokens.bgSurface, 4.5);
  const onStatusSaleHex = pickContrastForeground(preset.tokens.statusSaleInk);
  const heroAmbientOpacity =
    preset.themeKey === 'esports-rig-lab'
      ? '1.15'
      : preset.themeKey === 'modular-blueprint'
        ? '0.85'
        : preset.themeKey === 'warm-creator'
          ? '0.72'
          : preset.themeKey === 'mobile-express'
            ? '0.6'
            : isLightHero
              ? '0.42'
              : '1';

  const cssVars: Record<string, string> = {
    '--bg-canvas': preset.tokens.bgCanvas,
    '--bg-surface': preset.tokens.bgSurface,
    '--bg-surface-muted': preset.tokens.bgSurfaceMuted,
    '--bg-studio-pad': preset.tokens.bgStudioPad,
    '--bg-hero': preset.tokens.bgHero,
    '--bg-hero-card': preset.tokens.bgHeroCard,
    '--text-primary': preset.tokens.textPrimary,
    '--text-secondary': preset.tokens.textSecondary,
    '--text-hero': preset.tokens.textHero,
    '--text-hero-muted': preset.tokens.textHeroMuted,
    '--border-hairline': preset.tokens.borderHairline,
    '--border-hero': preset.tokens.borderHero,
    '--radius-card': preset.tokens.radiusCard,
    '--radius-button': preset.tokens.radiusButton,
    '--card-shadow': preset.tokens.cardShadow,
    '--card-shadow-hover': preset.tokens.cardShadowHover,
    '--section-py': preset.tokens.sectionPy,
    '--grid-gap': preset.tokens.gridGap,
    '--motion-fast': preset.tokens.motionFastMs,
    '--motion-card': preset.tokens.motionCardMs,
    '--motion-carousel': preset.tokens.motionCarouselMs,
    '--motion-ease': preset.tokens.motionEase,
    '--display-tracking': preset.tokens.displayTracking,
    '--hero-grid-opacity': preset.tokens.heroGridOpacity,
    '--status-success-ink': preset.tokens.statusSuccessInk,
    '--status-sale-ink': preset.tokens.statusSaleInk,
    '--on-status-sale': onStatusSaleHex,
    '--status-danger-ink': statusDangerInk,
    '--hero-status-success-ink': heroStatusSuccessInk,
    '--hero-status-sale-ink': heroStatusSaleInk,
    '--hero-surface-hover': isLightHero ? 'rgba(22, 21, 19, 0.04)' : 'rgba(255, 255, 255, 0.025)',
    '--hero-spec-bg': isLightHero ? 'rgba(22, 21, 19, 0.03)' : 'rgba(255, 255, 255, 0.025)',
    '--hero-ambient-opacity': heroAmbientOpacity,
    '--brand-primary': primaryHex,
    '--on-primary': onPrimaryHex,
    '--brand-primary-ink': primaryInkOnCanvas,
    '--brand-accent': accentHex,
    '--on-accent': onAccentHex,
    '--brand-accent-ink': accentInkOnCanvas,
    '--surface-tint': surfaceTintHex,
    '--on-surface-tint': onSurfaceTintHex,
    '--hero-badge-bg': heroBadgeBg,
    '--hero-badge-border': heroBadgeBorder,
    '--hero-badge-ink': heroBadgeInk,
  };

  return {
    themeKey: preset.themeKey,
    mode: preset.mode,
    heroMode: preset.heroMode,
    primaryHex,
    onPrimaryHex,
    primaryInkOnCanvas,
    accentHex,
    onAccentHex,
    accentInkOnCanvas,
    surfaceTintHex,
    onSurfaceTintHex,
    heroBadgeBg,
    heroBadgeBorder,
    heroBadgeInk,
    heroStatusSuccessInk,
    heroStatusSaleInk,
    statusDangerInk,
    onStatusSaleHex,
    cssVars,
  };
}
