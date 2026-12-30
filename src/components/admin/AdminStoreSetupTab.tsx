import React from 'react';
import { DollarSign } from 'lucide-react';
import type {
  AdminGuideArticle,
  CurrencyConfig,
  DiscountPrecedenceRule,
  SocialAccount,
  StoreProfile,
} from '../../types';
import { AdminHelpTip } from './AdminHelpTip';

interface AdminStoreSetupTabProps {
  storeDraft: StoreProfile;
  currenciesDraft: CurrencyConfig[];
  socialsDraft: SocialAccount[];
  isDemoMode: boolean;
  onStoreDraftChange: React.Dispatch<React.SetStateAction<StoreProfile | null>>;
  onCurrenciesDraftChange: React.Dispatch<React.SetStateAction<CurrencyConfig[]>>;
  onSocialsDraftChange: React.Dispatch<React.SetStateAction<SocialAccount[]>>;
  onSubmit: (e: React.FormEvent) => void;
  findGuideArticle: (keyword: string) => AdminGuideArticle | undefined;
  onOpenFullGuide: () => void;
}

export const AdminStoreSetupTab: React.FC<AdminStoreSetupTabProps> = ({
  storeDraft,
  currenciesDraft,
  socialsDraft,
  isDemoMode,
  onStoreDraftChange,
  onCurrenciesDraftChange,
  onSocialsDraftChange,
  onSubmit,
  findGuideArticle,
  onOpenFullGuide,
}) => (
  <form onSubmit={onSubmit} className="mt-6 space-y-6">
    <div
      className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
      style={{ borderRadius: 'var(--radius-card)' }}
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-display text-lg font-bold">
          Store Identity, Physical Location &amp; Discount Rule
        </h2>
        <AdminHelpTip
          article={findGuideArticle('store')}
          fallbackTitle="Store Identity & Discount Precedence"
          fallbackBody="Configure store address/support info shown in footer schemas, and choose whether storefront sales stack with bundle tiers or use Best Discount Wins."
          onOpenFullGuide={onOpenFullGuide}
        />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold">Store Name</label>
          <input
            type="text"
            value={storeDraft.storeName}
            onChange={(e) => onStoreDraftChange({ ...storeDraft, storeName: e.target.value })}
            className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
            style={{ borderRadius: 'var(--radius-button)' }}
          />
        </div>
        <div>
          <label className="block text-xs font-semibold">Tagline</label>
          <input
            type="text"
            value={storeDraft.tagline}
            onChange={(e) => onStoreDraftChange({ ...storeDraft, tagline: e.target.value })}
            className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
            style={{ borderRadius: 'var(--radius-button)' }}
          />
        </div>
        <div>
          <label className="block text-xs font-semibold">City</label>
          <input
            type="text"
            value={storeDraft.city}
            onChange={(e) => onStoreDraftChange({ ...storeDraft, city: e.target.value })}
            className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
            style={{ borderRadius: 'var(--radius-button)' }}
          />
        </div>
        <div>
          <label className="block text-xs font-semibold">Country</label>
          <input
            type="text"
            value={storeDraft.country}
            onChange={(e) => onStoreDraftChange({ ...storeDraft, country: e.target.value })}
            className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
            style={{ borderRadius: 'var(--radius-button)' }}
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold">Physical Address</label>
          <input
            type="text"
            value={storeDraft.physicalAddress}
            onChange={(e) => onStoreDraftChange({ ...storeDraft, physicalAddress: e.target.value })}
            className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
            style={{ borderRadius: 'var(--radius-button)' }}
          />
        </div>
        <div>
          <label className="block text-xs font-semibold">Support Email</label>
          <input
            type="email"
            value={storeDraft.supportEmail}
            onChange={(e) => onStoreDraftChange({ ...storeDraft, supportEmail: e.target.value })}
            className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
            style={{ borderRadius: 'var(--radius-button)' }}
          />
        </div>
        <div>
          <label className="block text-xs font-semibold">Support Phone</label>
          <input
            type="text"
            value={storeDraft.supportPhone}
            onChange={(e) => onStoreDraftChange({ ...storeDraft, supportPhone: e.target.value })}
            className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
            style={{ borderRadius: 'var(--radius-button)' }}
          />
        </div>
        <div>
          <label htmlFor="discount-precedence-select" className="block text-xs font-semibold">
            Discount Stacking Precedence Rule
          </label>
          <select
            id="discount-precedence-select"
            value={storeDraft.discountPrecedence || 'stack_both'}
            onChange={(e) =>
              onStoreDraftChange({
                ...storeDraft,
                discountPrecedence: e.target.value as DiscountPrecedenceRule,
              })
            }
            className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs font-semibold"
            style={{ borderRadius: 'var(--radius-button)' }}
          >
            <option value="stack_both">Stack Both (Storefront Sales + Build Tiers + Promo)</option>
            <option value="best_discount_wins">Best Discount Wins (Strongest Single Rule Applies)</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold">About Store Description</label>
          <input
            type="text"
            value={storeDraft.aboutText}
            onChange={(e) => onStoreDraftChange({ ...storeDraft, aboutText: e.target.value })}
            className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
            style={{ borderRadius: 'var(--radius-button)' }}
          />
        </div>
        <div>
          <label className="block text-xs font-semibold">Order Number Prefix (2–6 chars)</label>
          <input
            type="text"
            maxLength={6}
            value={storeDraft.orderNumberPrefix || 'SB'}
            onChange={(e) =>
              onStoreDraftChange({
                ...storeDraft,
                orderNumberPrefix: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''),
              })
            }
            placeholder="e.g. PH, GM, ORD"
            className="font-mono-num mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm uppercase"
            style={{ borderRadius: 'var(--radius-button)' }}
          />
        </div>
        <div>
          <label className="block text-xs font-semibold">Logo URL</label>
          <input
            type="text"
            value={storeDraft.logoUrl || ''}
            onChange={(e) => onStoreDraftChange({ ...storeDraft, logoUrl: e.target.value })}
            placeholder="/api/media/med-... or https://..."
            className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
            style={{ borderRadius: 'var(--radius-button)' }}
          />
        </div>
        <div>
          <label className="block text-xs font-semibold">Favicon URL</label>
          <input
            type="text"
            value={storeDraft.faviconUrl || ''}
            onChange={(e) => onStoreDraftChange({ ...storeDraft, faviconUrl: e.target.value })}
            placeholder="/api/media/med-... or https://..."
            className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
            style={{ borderRadius: 'var(--radius-button)' }}
          />
        </div>
        <div>
          <label className="block text-xs font-semibold">Timezone</label>
          <input
            type="text"
            value={storeDraft.timezone || 'UTC'}
            onChange={(e) => onStoreDraftChange({ ...storeDraft, timezone: e.target.value })}
            placeholder="e.g. America/Chicago, Europe/London"
            className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
            style={{ borderRadius: 'var(--radius-button)' }}
          />
        </div>
      </div>
    </div>

    <div
      className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
      style={{ borderRadius: 'var(--radius-card)' }}
    >
      <h2 className="flex items-center gap-2 font-display text-lg font-bold">
        <DollarSign className="h-4 w-4 text-[var(--brand-primary-ink)]" />
        Multi-Currency Support (USD, GBP, KES)
      </h2>
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {currenciesDraft.map((cur) => (
          <div
            key={cur.code}
            className="border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-3 text-xs"
            style={{ borderRadius: 'var(--radius-button)' }}
          >
            <div className="flex items-center justify-between font-bold">
              <span>
                {cur.code} ({cur.symbol})
              </span>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={cur.isActive}
                  onChange={(e) =>
                    onCurrenciesDraftChange((prev) =>
                      prev.map((c) => (c.code === cur.code ? { ...c, isActive: e.target.checked } : c))
                    )
                  }
                />
                Active
              </label>
            </div>
            <label className="mt-2 block text-[var(--text-secondary)]">Rate from 1 USD</label>
            <input
              type="number"
              step="0.01"
              value={cur.exchangeRateFromUsd}
              onChange={(e) =>
                onCurrenciesDraftChange((prev) =>
                  prev.map((c) =>
                    c.code === cur.code ? { ...c, exchangeRateFromUsd: Number(e.target.value) } : c
                  )
                )
              }
              className="font-mono-num mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-xs"
              style={{ borderRadius: 'var(--radius-button)' }}
            />
          </div>
        ))}
      </div>
    </div>

    <div
      className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
      style={{ borderRadius: 'var(--radius-card)' }}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold">Conditional Footer Social Icons</h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Only confirmed accounts with a URL or handle appear in the public footer. Zero confirmed = zero icons shown; two confirmed = only those two icons shown.
          </p>
        </div>
        <AdminHelpTip
          article={findGuideArticle('social')}
          fallbackTitle="Conditional Social Links"
          fallbackBody="Unconfirmed or empty social rows are completely suppressed from the storefront footer — no fake # placeholder links."
          onOpenFullGuide={onOpenFullGuide}
        />
      </div>

      <div className="mt-4 space-y-2.5">
        {socialsDraft.map((soc) => (
          <div
            key={soc.id}
            className="grid grid-cols-1 items-center gap-2 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-3 text-xs sm:grid-cols-12"
            style={{ borderRadius: 'var(--radius-button)' }}
          >
            <span className="font-bold sm:col-span-2">{soc.label}</span>
            <input
              type="text"
              value={soc.handleOrUrl}
              placeholder={`https://... or @handle for ${soc.label}`}
              onChange={(e) =>
                onSocialsDraftChange((prev) =>
                  prev.map((s) => (s.id === soc.id ? { ...s, handleOrUrl: e.target.value } : s))
                )
              }
              className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 sm:col-span-7"
              style={{ borderRadius: 'var(--radius-button)' }}
            />
            <label className="inline-flex items-center gap-2 font-semibold sm:col-span-3">
              <input
                type="checkbox"
                checked={soc.isConfirmed}
                onChange={(e) =>
                  onSocialsDraftChange((prev) =>
                    prev.map((s) => (s.id === soc.id ? { ...s, isConfirmed: e.target.checked } : s))
                  )
                }
              />
              Confirm in Footer
            </label>
          </div>
        ))}
      </div>
    </div>

    <button
      type="submit"
      disabled={isDemoMode}
      title={isDemoMode ? 'Sign in as store owner to save changes' : undefined}
      className="inline-flex h-11 items-center px-6 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-55"
      style={{
        backgroundColor: 'var(--brand-primary)',
        color: 'var(--on-primary)',
        borderRadius: 'var(--radius-button)',
      }}
    >
      {isDemoMode
        ? 'Read-Only Demo (Saving Disabled)'
        : 'Save Store Identity, Currencies & Socials'}
    </button>
  </form>
);
