import React from 'react';
import { Plus } from 'lucide-react';
import type { AdminGuideArticle, CustomBuild } from '../../types';
import { AdminHelpTip } from './AdminHelpTip';
import type { NewBuildFormState } from './types';

interface AdminBuildsTabProps {
  builds: CustomBuild[];
  buildDrafts: Record<string, CustomBuild>;
  createBuildOpen: boolean;
  newBuildForm: NewBuildFormState;
  isDemoMode: boolean;
  onToggleCreateBuild: () => void;
  onNewBuildFormChange: React.Dispatch<React.SetStateAction<NewBuildFormState>>;
  onBuildDraftsChange: React.Dispatch<React.SetStateAction<Record<string, CustomBuild>>>;
  onCreateBuild: (e: React.FormEvent) => void;
  onSaveBuildConfig: (slug: string) => void;
  findGuideArticle: (keyword: string) => AdminGuideArticle | undefined;
  onOpenFullGuide: () => void;
}

export const AdminBuildsTab: React.FC<AdminBuildsTabProps> = ({
  builds,
  buildDrafts,
  createBuildOpen,
  newBuildForm,
  isDemoMode,
  onToggleCreateBuild,
  onNewBuildFormChange,
  onBuildDraftsChange,
  onCreateBuild,
  onSaveBuildConfig,
  findGuideArticle,
  onOpenFullGuide,
}) => (
  <div className="mt-6 space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
          Custom Builds, Tiers &amp; SEO ({builds.length})
        </h2>
        <AdminHelpTip
          article={findGuideArticle('swap') || findGuideArticle('build')}
          fallbackTitle="Managing Builds & Category Locks"
          fallbackBody="Each slot enforces same-category swap locking and optional multi-unit stacking (e.g. dual/triple monitors). Tier discounts reward bundle completion."
          onOpenFullGuide={onOpenFullGuide}
        />
      </div>

      <button
        type="button"
        onClick={onToggleCreateBuild}
        className="inline-flex h-10 items-center gap-1.5 px-3.5 text-xs font-semibold"
        style={{
          backgroundColor: 'var(--brand-primary)',
          color: 'var(--on-primary)',
          borderRadius: 'var(--radius-button)',
        }}
      >
        <Plus className="h-3.5 w-3.5" />
        {createBuildOpen ? 'Close New Build Form' : 'Create Custom Build'}
      </button>
    </div>

    {builds.length > 1 && (
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="mr-1 font-semibold text-[var(--text-secondary)]">Builds:</span>
        {builds.map((b) => (
          <button
            key={`inline-jump-${b.slug}`}
            type="button"
            onClick={() =>
              document
                .getElementById(`admin-build-${b.slug}`)
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
            className="inline-flex h-8 items-center border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary-ink)]"
            style={{ borderRadius: 'var(--radius-button)' }}
          >
            {b.name}
          </button>
        ))}
      </div>
    )}

    {createBuildOpen && (
      <form
        onSubmit={onCreateBuild}
        className="sb-panel-reveal grid grid-cols-1 gap-3 border border-[var(--brand-primary)] bg-[var(--bg-surface)] p-5 text-xs sm:grid-cols-2"
        style={{ borderRadius: 'var(--radius-card)' }}
      >
        <div>
          <label className="block font-semibold">Build Name</label>
          <input
            type="text"
            required
            placeholder="e.g. Audio Mastering Suite"
            value={newBuildForm.name}
            onChange={(e) => onNewBuildFormChange((p) => ({ ...p, name: e.target.value }))}
            className="mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
            style={{ borderRadius: 'var(--radius-button)' }}
          />
        </div>
        <div>
          <label className="block font-semibold">Persona Tag &amp; Placement</label>
          <div className="mt-1 flex gap-2">
            <input
              type="text"
              value={newBuildForm.personaTag}
              onChange={(e) => onNewBuildFormChange((p) => ({ ...p, personaTag: e.target.value }))}
              className="h-9 flex-1 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
              style={{ borderRadius: 'var(--radius-button)' }}
            />
            <select
              value={newBuildForm.placementTier}
              onChange={(e) =>
                onNewBuildFormChange((p) => ({
                  ...p,
                  placementTier: e.target.value as 'primary_hero' | 'secondary',
                }))
              }
              className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2 font-semibold"
              style={{ borderRadius: 'var(--radius-button)' }}
            >
              <option value="secondary">Secondary Ecosystem</option>
              <option value="primary_hero">Primary Hero</option>
            </select>
          </div>
        </div>
        <div>
          <label className="block font-semibold">Hero Headline</label>
          <input
            type="text"
            required
            placeholder="Precision Acoustic Mixing & Mastering Stack"
            value={newBuildForm.heroHeadline}
            onChange={(e) => onNewBuildFormChange((p) => ({ ...p, heroHeadline: e.target.value }))}
            className="mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
            style={{ borderRadius: 'var(--radius-button)' }}
          />
        </div>
        <div>
          <label className="block font-semibold">Hero Subcopy</label>
          <input
            type="text"
            value={newBuildForm.heroSubcopy}
            onChange={(e) => onNewBuildFormChange((p) => ({ ...p, heroSubcopy: e.target.value }))}
            placeholder="Short editorial summary..."
            className="mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
            style={{ borderRadius: 'var(--radius-button)' }}
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={isDemoMode}
            className="inline-flex h-10 items-center px-4 font-semibold disabled:cursor-not-allowed disabled:opacity-55"
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--on-primary)',
              borderRadius: 'var(--radius-button)',
            }}
          >
            {isDemoMode ? 'Disabled in Demo Preview' : 'Publish New Custom Build'}
          </button>
        </div>
      </form>
    )}

    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {builds.map((build) => {
        const draft = buildDrafts[build.slug] || build;
        return (
          <div
            key={build.id}
            id={`admin-build-${build.slug}`}
            className="scroll-mt-44 space-y-4 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
            style={{ borderRadius: 'var(--radius-card)' }}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[var(--brand-primary-ink)]">
                  {build.personaTag}
                </p>
                <h3 className="font-display text-lg font-bold">{build.name}</h3>
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={draft.isActive}
                    onChange={(e) =>
                      onBuildDraftsChange((prev) => ({
                        ...prev,
                        [build.slug]: { ...draft, isActive: e.target.checked },
                      }))
                    }
                  />
                  Active
                </label>
                <select
                  value={draft.placementTier}
                  onChange={(e) =>
                    onBuildDraftsChange((prev) => ({
                      ...prev,
                      [build.slug]: {
                        ...draft,
                        placementTier: e.target.value as 'primary_hero' | 'secondary',
                      },
                    }))
                  }
                  aria-label={`Placement tier for ${build.name}`}
                  className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2 text-xs font-semibold"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  <option value="primary_hero">Primary Hero</option>
                  <option value="secondary">Secondary Ecosystem</option>
                </select>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div>
                <label className="block font-semibold text-[var(--text-primary)]">Hero Headline</label>
                <input
                  type="text"
                  value={draft.heroHeadline}
                  onChange={(e) =>
                    onBuildDraftsChange((prev) => ({
                      ...prev,
                      [build.slug]: { ...draft, heroHeadline: e.target.value },
                    }))
                  }
                  className="mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-primary)]">Hero Subcopy</label>
                <input
                  type="text"
                  value={draft.heroSubcopy}
                  onChange={(e) =>
                    onBuildDraftsChange((prev) => ({
                      ...prev,
                      [build.slug]: { ...draft, heroSubcopy: e.target.value },
                    }))
                  }
                  className="mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Tiered Bundle Discounts ({build.slots.length} slots)
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {draft.discountTiers.map((tier, tIdx) => (
                  <div
                    key={tier.id}
                    className="border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-2 text-xs"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    <span className="block text-[11px] text-[var(--text-secondary)]">
                      {tier.minCompletionPercent}%+ Slots
                    </span>
                    <div className="mt-1 flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        max={50}
                        step={0.5}
                        value={tier.discountPercent}
                        aria-label={`${build.name} ${tier.minCompletionPercent}% tier discount`}
                        onChange={(e) => {
                          const nextVal = Number(e.target.value);
                          onBuildDraftsChange((prev) => ({
                            ...prev,
                            [build.slug]: {
                              ...draft,
                              discountTiers: draft.discountTiers.map((t, i) =>
                                i === tIdx ? { ...t, discountPercent: nextVal } : t
                              ),
                            },
                          }));
                        }}
                        className="font-mono-num h-8 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs font-bold"
                        style={{ borderRadius: 'var(--radius-button)' }}
                      />
                      <span className="font-bold">%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                Slot Rules &amp; Multi-Unit Limits
              </p>
              <div className="mt-1.5 space-y-1.5 text-xs">
                {draft.slots.map((slot, sIdx) => (
                  <div
                    key={slot.id}
                    className="flex flex-wrap items-center justify-between gap-2 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5 py-1.5"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    <span className="font-medium text-[var(--text-primary)]">
                      {slot.roleLabel}{' '}
                      <span className="text-[11px] text-[var(--text-secondary)]">({slot.swapGroup})</span>
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1 text-[11px]">
                        <input
                          type="checkbox"
                          checked={slot.isRequired}
                          onChange={(e) =>
                            onBuildDraftsChange((prev) => ({
                              ...prev,
                              [build.slug]: {
                                ...draft,
                                slots: draft.slots.map((sl, idx) =>
                                  idx === sIdx ? { ...sl, isRequired: e.target.checked } : sl
                                ),
                              },
                            }))
                          }
                        />
                        Req
                      </label>
                      <label className="inline-flex items-center gap-1 text-[11px]">
                        <span>Min</span>
                        <input
                          type="number"
                          min={0}
                          max={Math.max(1, slot.maxQty)}
                          value={slot.minQty ?? (slot.isRequired ? 1 : 0)}
                          aria-label={`Min quantity for ${slot.roleLabel}`}
                          onChange={(e) =>
                            onBuildDraftsChange((prev) => ({
                              ...prev,
                              [build.slug]: {
                                ...draft,
                                slots: draft.slots.map((sl, idx) =>
                                  idx === sIdx ? { ...sl, minQty: Math.max(0, Number(e.target.value) || 0) } : sl
                                ),
                              },
                            }))
                          }
                          className="font-mono-num h-7 w-12 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 text-center text-[11px]"
                          style={{ borderRadius: 'var(--radius-button)' }}
                        />
                      </label>
                      <label className="inline-flex items-center gap-1 text-[11px]">
                        <input
                          type="checkbox"
                          checked={slot.allowMultiUnit}
                          onChange={(e) =>
                            onBuildDraftsChange((prev) => ({
                              ...prev,
                              [build.slug]: {
                                ...draft,
                                slots: draft.slots.map((sl, idx) =>
                                  idx === sIdx
                                    ? {
                                        ...sl,
                                        allowMultiUnit: e.target.checked,
                                        maxQty: e.target.checked ? Math.max(2, sl.maxQty) : 1,
                                      }
                                    : sl
                                ),
                              },
                            }))
                          }
                        />
                        Multi-Unit
                      </label>
                      {slot.allowMultiUnit && (
                        <input
                          type="number"
                          min={2}
                          max={12}
                          value={slot.maxQty}
                          aria-label={`Max quantity for ${slot.roleLabel}`}
                          onChange={(e) =>
                            onBuildDraftsChange((prev) => ({
                              ...prev,
                              [build.slug]: {
                                ...draft,
                                slots: draft.slots.map((sl, idx) =>
                                  idx === sIdx ? { ...sl, maxQty: Number(e.target.value) || 2 } : sl
                                ),
                              },
                            }))
                          }
                          className="font-mono-num h-7 w-12 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 text-center text-[11px]"
                          style={{ borderRadius: 'var(--radius-button)' }}
                        />
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-3 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-2.5 text-xs" style={{ borderRadius: 'var(--radius-button)' }}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)]">
                    Compatibility Rules ({(draft.compatibilityRules || []).length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onBuildDraftsChange((prev) => ({
                        ...prev,
                        [build.slug]: {
                          ...draft,
                          compatibilityRules: [
                            ...(draft.compatibilityRules || []),
                            {
                              id: `rule-${Date.now()}`,
                              type: 'require_tag_match',
                              label: 'Matching compatibility tag required',
                              sourceSlotId: draft.slots[0]?.id,
                              targetSlotId: draft.slots[1]?.id,
                              tagPrefix: '',
                              message: 'Selected items must share a matching compatibility tag.',
                            },
                          ],
                        },
                      }))
                    }
                    className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-semibold hover:border-[var(--brand-primary)]"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    + Add Rule
                  </button>
                </div>
                {(draft.compatibilityRules || []).length > 0 && (
                  <div className="mt-2 space-y-1.5">
                    {(draft.compatibilityRules || []).map((rule, rIdx) => (
                      <div key={rule.id} className="grid grid-cols-1 gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2 sm:grid-cols-12" style={{ borderRadius: 'var(--radius-button)' }}>
                        <select
                          aria-label={`Rule type ${rIdx + 1}`}
                          value={rule.type}
                          onChange={(e) =>
                            onBuildDraftsChange((prev) => ({
                              ...prev,
                              [build.slug]: {
                                ...draft,
                                compatibilityRules: (draft.compatibilityRules || []).map((r, i) =>
                                  i === rIdx ? { ...r, type: e.target.value as typeof rule.type } : r
                                ),
                              },
                            }))
                          }
                          className="h-7 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-1.5 text-[11px] sm:col-span-4"
                        >
                          <option value="require_slot_if_selected">Require Slot If Selected</option>
                          <option value="exclude_slot_if_selected">Exclude Slot If Selected</option>
                          <option value="exclude_sku_pair">Exclude SKU Pair</option>
                          <option value="require_tag_match">Require Tag Match</option>
                          <option value="max_total_qty_in_group">Max Total Qty In Group</option>
                        </select>
                        <input
                          type="text"
                          value={rule.label}
                          aria-label={`Rule label ${rIdx + 1}`}
                          placeholder="Rule description"
                          onChange={(e) =>
                            onBuildDraftsChange((prev) => ({
                              ...prev,
                              [build.slug]: {
                                ...draft,
                                compatibilityRules: (draft.compatibilityRules || []).map((r, i) =>
                                  i === rIdx ? { ...r, label: e.target.value } : r
                                ),
                              },
                            }))
                          }
                          className="h-7 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2 text-[11px] sm:col-span-6"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onBuildDraftsChange((prev) => ({
                              ...prev,
                              [build.slug]: {
                                ...draft,
                                compatibilityRules: (draft.compatibilityRules || []).filter((_, i) => i !== rIdx),
                              },
                            }))
                          }
                          className="h-7 border border-[var(--border-hairline)] px-2 text-[11px] font-semibold text-[var(--status-danger-ink)] sm:col-span-2"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div>
                <label className="block font-semibold text-[var(--text-primary)]">SEO Title</label>
                <input
                  type="text"
                  value={draft.seo.title}
                  onChange={(e) =>
                    onBuildDraftsChange((prev) => ({
                      ...prev,
                      [build.slug]: {
                        ...draft,
                        seo: { ...draft.seo, title: e.target.value },
                      },
                    }))
                  }
                  className="mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-primary)]">
                  SEO Meta Description
                </label>
                <input
                  type="text"
                  value={draft.seo.description}
                  onChange={(e) =>
                    onBuildDraftsChange((prev) => ({
                      ...prev,
                      [build.slug]: {
                        ...draft,
                        seo: { ...draft.seo, description: e.target.value },
                      },
                    }))
                  }
                  className="mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-primary)]">
                  GEO Summary (Generative Engine Optimization)
                </label>
                <textarea
                  rows={2}
                  value={draft.geoSummary}
                  onChange={(e) =>
                    onBuildDraftsChange((prev) => ({
                      ...prev,
                      [build.slug]: { ...draft, geoSummary: e.target.value },
                    }))
                  }
                  className="mt-1 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-2.5 text-xs"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
            </div>

            <button
              type="button"
              disabled={isDemoMode}
              onClick={() => onSaveBuildConfig(build.slug)}
              className="inline-flex h-10 items-center px-4 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-55"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--on-primary)',
                borderRadius: 'var(--radius-button)',
              }}
            >
              {isDemoMode ? `Demo View Only (${build.name})` : `Save ${build.name} Settings`}
            </button>
          </div>
        );
      })}
    </div>
  </div>
);
