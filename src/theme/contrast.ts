import type { ThemePreset } from './types';

export const WCAG_AA_NORMAL_RATIO = 4.5;
export const WCAG_AA_LARGE_RATIO = 3.0;

export interface ContrastEvaluation {
  ratio: number;
  meetsAA: boolean;
  meetsAALarge: boolean;
}

export function normalizeHex(raw: string | undefined, fallback: string): string {
  const trimmed = (raw || '').trim();
  if (/^#[0-9A-Fa-f]{6}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  return fallback.toUpperCase();
}

export function parseHexRgb(hex: string): [number, number, number] {
  const clean = normalizeHex(hex, '#0369A1').slice(1);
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

export function evaluateContrast(fgHex: string, bgHex: string): ContrastEvaluation {
  const ratio = Number(getContrastRatio(fgHex, bgHex).toFixed(2));
  return {
    ratio,
    meetsAA: ratio >= WCAG_AA_NORMAL_RATIO,
    meetsAALarge: ratio >= WCAG_AA_LARGE_RATIO,
  };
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

  if (lightRatio >= WCAG_AA_NORMAL_RATIO && darkRatio >= WCAG_AA_NORMAL_RATIO) {
    return lightRatio >= darkRatio ? lightHex : darkHex;
  }
  if (lightRatio >= WCAG_AA_NORMAL_RATIO) {
    return lightHex;
  }
  if (darkRatio >= WCAG_AA_NORMAL_RATIO) {
    return darkHex;
  }

  // Fallback for mid-luminance backgrounds where custom darkHex falls just short of 4.5:1
  const pureWhiteRatio = getContrastRatio(bgHex, '#FFFFFF');
  const pureBlackRatio = getContrastRatio(bgHex, '#000000');
  return pureWhiteRatio >= pureBlackRatio ? '#FFFFFF' : '#000000';
}

export function ensureInkContrast(
  inkHex: string,
  bgHex: string,
  minRatio = WCAG_AA_NORMAL_RATIO
): string {
  const cleanInk = normalizeHex(inkHex, '#0369A1');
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
  return getContrastRatio(target, bgHex) >= minRatio ? target : bgLum < 0.35 ? '#FFFFFF' : '#000000';
}

export function balanceSurfaceTint(
  preset: ThemePreset,
  rawSurfaceTintHex: string,
  primaryHex: string
): string {
  const cleanTint = normalizeHex(rawSurfaceTintHex, '#F0F9FF');
  const cleanPrimary = normalizeHex(primaryHex, '#0369A1');

  if (preset.mode === 'dark') {
    const baseDark = mixHexColors(preset.tokens.bgSurface, cleanPrimary, 0.84);
    return mixHexColors(baseDark, cleanTint, 0.9);
  }

  // Keep light-theme surfaces restrained so strong/dark admin picks never wash out content or gallery photography
  const tintCap = preset.themeKey === 'studio-minimalist' ? 0.65 : 0.85;
  if (getRelativeLuminance(cleanTint) < 0.72) {
    return mixHexColors(preset.tokens.bgSurface, cleanTint, 0.84);
  }
  return mixHexColors(cleanTint, preset.tokens.bgSurface, tintCap);
}
