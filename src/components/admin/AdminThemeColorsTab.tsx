import React from 'react';
import { Check, Palette } from 'lucide-react';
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
    <div className="space-y-6">
      {/* Theme Gallery Card */}
      <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              Storefront Themes
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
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

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {themes.map((theme) => {
            const preset = getThemePreset(theme.themeKey);
            return (
              <div
                key={theme.themeKey}
                className={`flex flex-col justify-between overflow-hidden rounded-2xl border transition-colors ${
                  theme.isActive
                    ? 'border-[var(--brand-primary)] bg-[var(--surface-tint)]/55 ring-1 ring-[var(--brand-primary)]/25'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--brand-primary)]/40'
                }`}
              >
                {/* Mini Storefront Window Swatch */}
                <div
                  className="border-b border-[var(--border-hairline)] p-3"
                  style={{ backgroundColor: preset.tokens.bgCanvas }}
                  aria-hidden="true"
                >
                  <div
                    className="flex h-16 items-center justify-between rounded-xl border p-3"
                    style={{
                      backgroundColor: preset.tokens.bgHero,
                      borderColor: preset.tokens.borderHairline,
                    }}
                  >
                    <div className="space-y-1.5">
                      <span
                        className="block h-2 w-16 rounded-full opacity-85"
                        style={{ backgroundColor: preset.tokens.textHero }}
                      />
                      <span
                        className="block h-1.5 w-24 rounded-full opacity-45"
                        style={{ backgroundColor: preset.tokens.textHeroMuted }}
                      />
                      <span
                        className="mt-1 inline-block h-3.5 w-10 rounded-md"
                        style={{ backgroundColor: primaryHex }}
                      />
                    </div>
                    <div
                      className="h-10 w-12 rounded-lg border"
                      style={{
                        backgroundColor: preset.tokens.bgSurface,
                        borderColor: preset.tokens.borderHairline,
                      }}
                    />
                  </div>
                </div>

                {/* Details */}
                <div className="flex flex-1 flex-col justify-between p-4 text-xs">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold text-[var(--text-primary)]">
                        {theme.displayName}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                          theme.isActive
                            ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                            : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {theme.isActive && <Check className="h-3 w-3" />}
                        {theme.isActive ? 'Active' : theme.isDefault ? 'Default' : preset.mode}
                      </span>
                    </div>

                    <p className="mt-1.5 text-[var(--text-secondary)]">{theme.visualCharacter}</p>
                    <p className="mt-2 text-[11px] font-medium text-[var(--text-primary)]">
                      Best for: <span className="font-normal text-[var(--text-secondary)]">{theme.bestFit}</span>
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={theme.isActive}
                    onClick={() => onActivateTheme(theme.themeKey)}
                    className={`mt-4 inline-flex h-10 w-full items-center justify-center rounded-xl text-xs font-semibold transition-colors ${
                      theme.isActive ? 'cursor-default' : ''
                    }`}
                    style={
                      theme.isActive
                        ? {
                            backgroundColor: 'var(--bg-surface)',
                            color: 'var(--brand-primary-ink)',
                            border: '1px solid var(--brand-primary)',
                          }
                        : {
                            backgroundColor: 'var(--brand-primary)',
                            color: 'var(--on-primary)',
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
              </div>
            );
          })}
        </div>
      </section>

      {/* Validated Brand Colors Card */}
      <form
        onSubmit={onSaveColors}
        className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-surface-muted)] text-[var(--brand-primary-ink)]">
              <Palette className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                Brand Color Palette
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Enter valid 6-digit hex codes (#RRGGBB). Accessible foreground contrast is checked automatically to WCAG 2.2 AA (4.5:1+).
              </p>
            </div>
          </div>
          <AdminHelpTip
            article={findGuideArticle('color') || findGuideArticle('hex')}
            fallbackTitle="Brand Hex Validation"
            fallbackBody="Provide 6-digit hex values like #0284c7. Invalid hex codes are rejected cleanly before saving."
            onOpenFullGuide={onOpenFullGuide}
          />
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="hex-primary" className="block text-xs font-semibold text-[var(--text-primary)]">
              Primary CTA Hex
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="hex-primary"
                type="text"
                value={colorDraft.primaryHex}
                onChange={(e) => onColorDraftChange((p) => ({ ...p, primaryHex: e.target.value }))}
                className="font-mono-num h-11 flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/60 px-3 text-sm focus:border-[var(--brand-primary)] focus:outline-none"
              />
              <input
                type="color"
                value={/^#[0-9a-fA-F]{6}$/.test(colorDraft.primaryHex) ? colorDraft.primaryHex : '#0284c7'}
                onChange={(e) => onColorDraftChange((p) => ({ ...p, primaryHex: e.target.value }))}
                aria-label="Primary color picker"
                className="h-11 w-11 cursor-pointer rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5"
              />
            </div>
          </div>

          <div>
            <label htmlFor="hex-accent" className="block text-xs font-semibold text-[var(--text-primary)]">
              Accent Hex
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="hex-accent"
                type="text"
                value={colorDraft.accentHex}
                onChange={(e) => onColorDraftChange((p) => ({ ...p, accentHex: e.target.value }))}
                className="font-mono-num h-11 flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/60 px-3 text-sm focus:border-[var(--brand-primary)] focus:outline-none"
              />
              <input
                type="color"
                value={/^#[0-9a-fA-F]{6}$/.test(colorDraft.accentHex) ? colorDraft.accentHex : '#38bdf8'}
                onChange={(e) => onColorDraftChange((p) => ({ ...p, accentHex: e.target.value }))}
                aria-label="Accent color picker"
                className="h-11 w-11 cursor-pointer rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5"
              />
            </div>
          </div>

          <div>
            <label htmlFor="hex-tint" className="block text-xs font-semibold text-[var(--text-primary)]">
              Surface Tint Hex
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="hex-tint"
                type="text"
                value={colorDraft.surfaceTintHex}
                onChange={(e) => onColorDraftChange((p) => ({ ...p, surfaceTintHex: e.target.value }))}
                className="font-mono-num h-11 flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)]/60 px-3 text-sm focus:border-[var(--brand-primary)] focus:outline-none"
              />
              <input
                type="color"
                value={/^#[0-9a-fA-F]{6}$/.test(colorDraft.surfaceTintHex) ? colorDraft.surfaceTintHex : '#f0f9ff'}
                onChange={(e) => onColorDraftChange((p) => ({ ...p, surfaceTintHex: e.target.value }))}
                aria-label="Surface tint picker"
                className="h-11 w-11 cursor-pointer rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5"
              />
            </div>
          </div>
        </div>

        {/* Live Contrast Verification Cards */}
        <div className="mt-5 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
          <div
            className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] px-4 py-3"
            style={{ backgroundColor: primaryHex, color: onPrimaryHex }}
          >
            <span className="font-semibold">CTA Button Preview</span>
            <span className="tabular-nums font-bold">
              {ctaContrast.ratio}:1 · {ctaContrast.meetsAA ? 'WCAG AA' : 'Review'}
            </span>
          </div>

          <div
            className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] px-4 py-3"
            style={{ backgroundColor: balancedTintHex, color: onSurfaceTintHex }}
          >
            <span className="font-semibold">Tint Surface Text</span>
            <span className="tabular-nums font-bold">
              {tintContrast.ratio}:1 · {tintContrast.meetsAA ? 'WCAG AA' : 'Review'}
            </span>
          </div>

          <div
            className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] px-4 py-3"
            style={{
              backgroundColor: activePreset.tokens.bgSurface,
              color: primaryInkHex,
            }}
          >
            <span className="truncate font-semibold">Link / Eyebrow ({accentHex})</span>
            <span className="tabular-nums shrink-0 font-bold">
              {inkContrast.ratio}:1 · {inkContrast.meetsAA ? 'WCAG AA' : 'Review'}
            </span>
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="submit"
            className="inline-flex h-10 items-center rounded-xl px-5 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--on-primary)',
            }}
          >
            {isDemoMode ? 'Preview Brand Colors Locally' : 'Apply Brand Colors Live'}
          </button>
        </div>
      </form>
    </div>
  );
};
