import type { BrandColorScheme } from '../types';
import { normalizeHex, pickContrastForeground } from '../theme/contrast';

export function buildValidatedColorSchemeFromPalette(input: {
  primaryHex: string;
  accentHex: string;
  surfaceTintHex: string;
}): BrandColorScheme {
  const primaryHex = normalizeHex(input.primaryHex, '#0284C7');
  const accentHex = normalizeHex(input.accentHex, '#38BDF8');
  const surfaceTintHex = normalizeHex(input.surfaceTintHex, '#F0F9FF');
  const onPrimaryHex = pickContrastForeground(primaryHex);
  const onAccentHex = pickContrastForeground(accentHex);

  return {
    primaryHex,
    accentHex,
    surfaceTintHex,
    onPrimaryHex,
    onAccentHex,
  };
}
