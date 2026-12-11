import React from 'react';
import type { AdminGuideArticle, ThemeConfig, ThemeKey } from '../../types';
import { getThemePreset } from '../../lib/themePresets';
import {
  balanceSurfaceTint,
  ensureInkContrast,
  evaluateContrast,
  normalizeHex,
  pickContrastForeground,
} from '../../theme/contrast';
import { AdminHelpTip } from './AdminHelpTip';
import type { ColorDraft } from './types';

interface AdminThemeColorsTabProps {
  themes: ThemeConfig[];
  colorDraft: ColorDraft;
  isDemoMode: boolean;
  onColorDraftChange: React.Dispatch<React.SetStateAction<ColorDraft>>;
  onActivateTheme: (themeKey: ThemeKey) => void;
  onSaveColors: (e: React.FormEvent) => void;
  findGuideArticle: (keyword: string) => AdminGuideArticle | undefined;
  onOpenFullGuide: () => void;
}

export const AdminThemeColorsTab: React.FC<AdminThemeColorsTabProps> = ({
  themes,
  colorDraft,
  isDemoMode,
  onColorDraftChange,
  onActivateTheme,
  onSaveColors,
  findGuideArticle,
  onOpenFullGuide,
}) => {
  const activeTheme = themes.find((t) => t.isActive) || themes[0];
  const activePreset = getThemePreset(activeTheme?.themeKey);

  const primaryHex = normalizeHex(colorDraft.primaryHex, '#0284C7');
  const accentHex = normalizeHex(colorDraft.accentHex, '#38BDF8');
  const onPrimaryHex = pickContrastForeground(primaryHex);
  const balancedTintHex = balanceSurfaceTint(activePreset, colorDraft.surfaceTintHex, primaryHex);
  const onSurfaceTintHex = pickContrastForeground(balancedTintHex);
  const primaryInkHex = ensureInkContrast(primaryHex, activePreset.tokens.bgSurface);

  const ctaContrast = evaluateContrast(onPrimaryHex, primaryHex);
  const tintContrast = evaluateContrast(onSurfaceTintHex, balancedTintHex);
  const inkContrast = evaluateContrast(primaryInkHex, activePreset.tokens.bgSurface);

  return (
    <div className="mt-6 space-y-6">
      <div
        className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
        style={{ borderRadius: 'var(--radius-card)' }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Storefront Layout Themes (1 Default + 5 Switchable)
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {isDemoMode
                ? 'Click any theme below to preview its layout geometry and surface tokens locally (changes are not saved in demo mode).'
                : 'Switch storefront visual geometry and surface tokens live while preserving your validated hex brand colors.'}
            </p>
          </div>
          <AdminHelpTip
            article={findGuideArticle('theme')}
            fallbackTitle="Switching Storefront Themes"
            fallbackBody="Orbital Command is active by default. Activate any theme below to update card geometry, hero surface tone, and contrast tokens."
            onOpenFullGuide={onOpenFullGuide}
          />
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {themes.map((theme) => {
            const preset = getThemePreset(theme.themeKey);
            return (
              <div
                key={theme.themeKey}
                className={`flex flex-col justify-between border p-4 text-xs transition-colors ${
                  theme.isActive
                    ? 'border-[var(--brand-primary)] bg-[var(--surface-tint)] text-[var(--on-surface-tint)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)]'
                }`}
                style={{ borderRadius: 'var(--radius-card)' }}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold">{theme.displayName}</span>
                    <span
                      className={`font-semibold ${
                        theme.isActive ? 'text-[var(--on-surface-tint)]' : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {theme.isActive ? 'Active' : theme.isDefault ? 'Default' : 'Available'}
                    </span>
                  </div>

                  <div
                    className="mt-2.5 flex items-center justify-between gap-2 border border-[var(--border-hairline)]/80 bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] text-[var(--text-secondary)]"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    <span className="font-mono-num uppercase tracking-wider">
                      {preset.mode} · {preset.layoutVariant}
                    </span>
                    <span className="flex items-center gap-1" aria-hidden="true">
                      <span
                        className="h-3.5 w-3.5 border border-black/15"
                        style={{ backgroundColor: preset.tokens.bgHero, borderRadius: '2px' }}
                        title="Hero plane"
                      />
                      <span
                        className="h-3.5 w-3.5 border border-black/15"
                        style={{ backgroundColor: preset.tokens.bgCanvas, borderRadius: '2px' }}
                        title="Page canvas"
                      />
                      <span
                        className="h-3.5 w-3.5 border border-black/15"
                        style={{ backgroundColor: preset.tokens.bgSurface, borderRadius: '2px' }}
                        title="Card surface"
                      />
                      <span
                        className="h-3.5 w-3.5 border border-black/15"
                        style={{ backgroundColor: preset.tokens.borderHairline, borderRadius: '2px' }}
                        title="Hairline border"
                      />
                    </span>
                  </div>

                  <p
                    className={`mt-2 ${
                      theme.isActive ? 'text-[var(--on-surface-tint)]/85' : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {theme.visualCharacter}
                  </p>
                  <p className="mt-1 text-[11px] font-medium">Best for: {theme.bestFit}</p>
                </div>

                <button
                  type="button"
                  disabled={theme.isActive}
                  onClick={() => onActivateTheme(theme.themeKey)}
                  className={`mt-4 inline-flex h-11 w-full items-center justify-center font-semibold ${
                    theme.isActive ? 'cursor-default opacity-80' : ''
                  }`}
                  style={
                    theme.isActive
                      ? {
                          backgroundColor: 'var(--bg-surface)',
                          color: 'var(--brand-primary-ink)',
                          border: '1px solid var(--brand-primary)',
                          borderRadius: 'var(--radius-button)',
                        }
                      : {
                          backgroundColor: 'var(--brand-primary)',
                          color: 'var(--on-primary)',
                          borderRadius: 'var(--radius-button)',
                        }
                  }
                >
                  {theme.isActive
                    ? 'Currently Active'
                    : isDemoMode
                      ? `Preview ${theme.displayName}`
                      : `Activate ${theme.displayName}`}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <form
        onSubmit={onSaveColors}
        className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
        style={{ borderRadius: 'var(--radius-card)' }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Validated Hex Brand Palette (WCAG AA Auto-Contrast)
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Enter valid 6-digit hex codes (#RRGGBB). Accessible foreground colors are verified to 4.5:1+ AA contrast automatically.
            </p>
          </div>
          <AdminHelpTip
            article={findGuideArticle('color') || findGuideArticle('hex')}
            fallbackTitle="Brand Hex Validation"
            fallbackBody="Provide 6-digit hex values like #0284c7. Invalid hex codes are rejected cleanly before saving."
            onOpenFullGuide={onOpenFullGuide}
          />
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="hex-primary" className="block text-xs font-semibold">
              Primary CTA Hex
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id="hex-primary"
                type="text"
                value={colorDraft.primaryHex}
                onChange={(e) => onColorDraftChange((p) => ({ ...p, primaryHex: e.target.value }))}
                className="font-mono-num h-11 flex-1 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
              <input
                type="color"
                value={/^#[0-9a-fA-F]{6}$/.test(colorDraft.primaryHex) ? colorDraft.primaryHex : '#0284c7'}
                onChange={(e) => onColorDraftChange((p) => ({ ...p, primaryHex: e.target.value }))}
                aria-label="Primary color picker"
                className="h-11 w-11 cursor-pointer border border-[var(--border-hairline)]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="hex-accent" className="block text-xs font-semibold">
              Accent Hex
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id="hex-accent"
                type="text"
                value={colorDraft.accentHex}
                onChange={(e) => onColorDraftChange((p) => ({ ...p, accentHex: e.target.value }))}
                className="font-mono-num h-11 flex-1 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
              <input
                type="color"
                value={/^#[0-9a-fA-F]{6}$/.test(colorDraft.accentHex) ? colorDraft.accentHex : '#38bdf8'}
                onChange={(e) => onColorDraftChange((p) => ({ ...p, accentHex: e.target.value }))}
                aria-label="Accent color picker"
                className="h-11 w-11 cursor-pointer border border-[var(--border-hairline)]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="hex-tint" className="block text-xs font-semibold">
              Surface Tint Hex
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id="hex-tint"
                type="text"
                value={colorDraft.surfaceTintHex}
                onChange={(e) => onColorDraftChange((p) => ({ ...p, surfaceTintHex: e.target.value }))}
                className="font-mono-num h-11 flex-1 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
              <input
                type="color"
                value={/^#[0-9a-fA-F]{6}$/.test(colorDraft.surfaceTintHex) ? colorDraft.surfaceTintHex : '#f0f9ff'}
                onChange={(e) => onColorDraftChange((p) => ({ ...p, surfaceTintHex: e.target.value }))}
                aria-label="Surface tint picker"
                className="h-11 w-11 cursor-pointer border border-[var(--border-hairline)]"
              />
            </div>
          </div>
        </div>

        {/* Live Contrast Verification Badges */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
          <div
            className="flex items-center justify-between gap-2 border border-[var(--border-hairline)] px-3 py-2.5"
            style={{ backgroundColor: primaryHex, color: onPrimaryHex, borderRadius: 'var(--radius-button)' }}
          >
            <span className="font-semibold">CTA Button Preview</span>
            <span className="font-mono-num font-bold">
              {ctaContrast.ratio}:1 · {ctaContrast.meetsAA ? 'WCAG AA' : 'Review'}
            </span>
          </div>

          <div
            className="flex items-center justify-between gap-2 border border-[var(--border-hairline)] px-3 py-2.5"
            style={{ backgroundColor: balancedTintHex, color: onSurfaceTintHex, borderRadius: 'var(--radius-button)' }}
          >
            <span className="font-semibold">Tint Surface Text</span>
            <span className="font-mono-num font-bold">
              {tintContrast.ratio}:1 · {tintContrast.meetsAA ? 'WCAG AA' : 'Review'}
            </span>
          </div>

          <div
            className="flex items-center justify-between gap-2 border border-[var(--border-hairline)] px-3 py-2.5"
            style={{
              backgroundColor: activePreset.tokens.bgSurface,
              color: primaryInkHex,
              borderRadius: 'var(--radius-button)',
            }}
          >
            <span className="font-semibold">Link / Eyebrow Ink ({accentHex})</span>
            <span className="font-mono-num font-bold">
              {inkContrast.ratio}:1 · {inkContrast.meetsAA ? 'WCAG AA' : 'Review'}
            </span>
          </div>
        </div>

        <button
          type="submit"
          className="mt-4 inline-flex h-11 items-center px-5 text-xs font-semibold"
          style={{
            backgroundColor: 'var(--brand-primary)',
            color: 'var(--on-primary)',
            borderRadius: 'var(--radius-button)',
          }}
        >
          {isDemoMode ? 'Preview Brand Colors Locally' : 'Apply Brand Colors Live'}
        </button>
      </form>
    </div>
  );
};
