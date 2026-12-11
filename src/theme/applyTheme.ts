import type { BrandColorScheme } from '../types';
import {
  balanceSurfaceTint,
  ensureInkContrast,
  normalizeHex,
  parseHexRgb,
  pickContrastForeground,
} from './contrast';
import { getThemePreset } from './index';
import type { ResolvedThemeBrandTokens } from './types';

let themeSwitchTimer: ReturnType<typeof setTimeout> | null = null;

export function resolveBrandColorTokens(
  themeKey: string | undefined,
  brandColors: BrandColorScheme
): ResolvedThemeBrandTokens {
  const preset = getThemePreset(themeKey);
  const primaryHex = normalizeHex(brandColors.primaryHex, '#0369A1');
  const accentHex = normalizeHex(brandColors.accentHex, '#38BDF8');
  const rawSurfaceTint = normalizeHex(brandColors.surfaceTintHex, '#F0F9FF');

  const onPrimaryHex = pickContrastForeground(primaryHex);
  const onAccentHex = pickContrastForeground(accentHex);
  const primaryInkOnCanvas = ensureInkContrast(primaryHex, preset.tokens.bgCanvas, 4.5);
  const accentInkOnCanvas = ensureInkContrast(accentHex, preset.tokens.bgCanvas, 4.5);

  const surfaceTintHex = balanceSurfaceTint(preset, rawSurfaceTint, primaryHex);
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

  const cssVars: Record<string, string> = {
    '--bg-canvas': preset.tokens.bgCanvas,
    '--bg-surface': preset.tokens.bgSurface,
    '--bg-surface-raised': preset.tokens.bgSurfaceRaised,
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
    '--radius-badge': preset.tokens.radiusBadge,
    '--card-shadow': preset.tokens.cardShadow,
    '--card-shadow-hover': preset.tokens.cardShadowHover,
    '--section-py': preset.tokens.sectionPy,
    '--grid-gap': preset.tokens.gridGap,
    '--card-pad': preset.tokens.cardPad,
    '--motion-fast': preset.tokens.motionFastMs,
    '--motion-base': preset.tokens.motionBaseMs,
    '--motion-slow': preset.tokens.motionSlowMs,
    '--motion-card': preset.tokens.motionCardMs,
    '--motion-carousel': preset.tokens.motionCarouselMs,
    '--motion-ease': preset.tokens.motionEase,
    '--ease-out': preset.tokens.motionEase,
    '--ease-emphasized': preset.tokens.motionEaseEmphasized,
    '--ease-soft': preset.tokens.motionEaseSoft,
    '--display-tracking': preset.tokens.displayTracking,
    '--hero-grid-opacity': preset.tokens.heroGridOpacity,
    '--hero-ambient-opacity': preset.tokens.heroAmbientOpacity,
    '--status-success-ink': preset.tokens.statusSuccessInk,
    '--status-sale-ink': preset.tokens.statusSaleInk,
    '--on-status-sale': onStatusSaleHex,
    '--status-danger-ink': statusDangerInk,
    '--hero-status-success-ink': heroStatusSuccessInk,
    '--hero-status-sale-ink': heroStatusSaleInk,
    '--hero-surface-hover': isLightHero ? 'rgba(22, 21, 19, 0.04)' : 'rgba(255, 255, 255, 0.03)',
    '--hero-spec-bg': isLightHero ? 'rgba(22, 21, 19, 0.03)' : 'rgba(255, 255, 255, 0.03)',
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
    layoutVariant: preset.layoutVariant,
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

export function applyThemeToDocument(
  themeKey: string | undefined,
  brandColors: BrandColorScheme,
  targetRoot?: HTMLElement
): ResolvedThemeBrandTokens {
  const resolved = resolveBrandColorTokens(themeKey, brandColors);
  const root =
    targetRoot || (typeof document !== 'undefined' ? document.documentElement : null);

  if (!root) {
    return resolved;
  }

  const prevTheme = root.dataset.theme;
  const isInteractiveSwitch = Boolean(prevTheme && prevTheme !== resolved.themeKey);

  if (isInteractiveSwitch) {
    root.dataset.themeSwitching = 'true';
    if (themeSwitchTimer) {
      clearTimeout(themeSwitchTimer);
    }
    const slowMs = parseInt(resolved.cssVars['--motion-slow'] || '420', 10);
    themeSwitchTimer = setTimeout(() => {
      if (root.dataset.themeSwitching) {
        delete root.dataset.themeSwitching;
      }
      themeSwitchTimer = null;
    }, Math.max(380, Math.min(540, Number.isFinite(slowMs) ? slowMs + 20 : 440)));
  }

  root.dataset.theme = resolved.themeKey;
  root.dataset.themeMode = resolved.mode;
  root.dataset.heroMode = resolved.heroMode;
  root.dataset.layoutVariant = resolved.layoutVariant;
  for (const [cssVar, cssValue] of Object.entries(resolved.cssVars)) {
    root.style.setProperty(cssVar, cssValue);
  }

  return resolved;
}
