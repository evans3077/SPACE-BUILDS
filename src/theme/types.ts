import type { BrandColorScheme, ThemeKey } from '../types';

export type ThemeCanvasMode = 'light' | 'dark';
export type HeroSurfaceMode = 'light' | 'dark';
export type StorefrontLayoutVariant =
  | 'command-deck'
  | 'editorial-gallery'
  | 'performance-lab'
  | 'blueprint-grid'
  | 'creator-workspace'
  | 'express-mobile';

export interface ThemeTokens {
  bgCanvas: string;
  bgSurface: string;
  bgSurfaceRaised: string;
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
  radiusBadge: string;
  cardShadow: string;
  cardShadowHover: string;
  sectionPy: string;
  gridGap: string;
  cardPad: string;
  motionFastMs: string;
  motionBaseMs: string;
  motionSlowMs: string;
  motionCardMs: string;
  motionCarouselMs: string;
  motionEase: string;
  motionEaseEmphasized: string;
  motionEaseSoft: string;
  displayTracking: string;
  heroGridOpacity: string;
  heroAmbientOpacity: string;
  statusSuccessInk: string;
  statusSaleInk: string;
  statusDangerInk: string;
}

export interface ThemePreset {
  themeKey: ThemeKey;
  displayName: string;
  mode: ThemeCanvasMode;
  heroMode: HeroSurfaceMode;
  layoutVariant: StorefrontLayoutVariant;
  surfaceGrammar: string;
  densityProfile: 'balanced' | 'airy' | 'high-energy' | 'schematic' | 'warm' | 'compact';
  tokens: ThemeTokens;
}

export interface ResolvedThemeBrandTokens {
  themeKey: ThemeKey;
  mode: ThemeCanvasMode;
  heroMode: HeroSurfaceMode;
  layoutVariant: StorefrontLayoutVariant;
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

export type ThemeBrandInput = BrandColorScheme;
