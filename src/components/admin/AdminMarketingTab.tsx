import React from 'react';
import { Trash2 } from 'lucide-react';
import type {
  AdminGuideArticle,
  AnalyticsIntegration,
  CustomerPromotion,
  ReferralLedgerEntry,
  ReferralRuleConfig,
} from '../../types';
import { AdminHelpTip } from './AdminHelpTip';
import type { NewPromoFormState } from './types';

interface AdminMarketingTabProps {
  promotions: CustomerPromotion[];
  newPromoForm: NewPromoFormState;
  referralDraft: ReferralRuleConfig;
  analyticsDraft: AnalyticsIntegration;
  referralLedger: ReferralLedgerEntry[];
  isDemoMode: boolean;
  onNewPromoFormChange: React.Dispatch<React.SetStateAction<NewPromoFormState>>;
  onReferralDraftChange: React.Dispatch<React.SetStateAction<ReferralRuleConfig | null>>;
  onAnalyticsDraftChange: React.Dispatch<React.SetStateAction<AnalyticsIntegration | null>>;
  onCreatePromo: (e: React.FormEvent) => void;
  onDeletePromo: (code: string) => void;
  onSaveMarketing: (e: React.FormEvent) => void;
  onUpdateLedgerStatus: (entryId: string, status: ReferralLedgerEntry['status']) => void;
  findGuideArticle: (keyword: string) => AdminGuideArticle | undefined;
  onOpenFullGuide: () => void;
}

export const AdminMarketingTab: React.FC<AdminMarketingTabProps> = ({
  promotions,
  newPromoForm,
  referralDraft,
  analyticsDraft,
  referralLedger,
  isDemoMode,
  onNewPromoFormChange,
  onReferralDraftChange,
  onAnalyticsDraftChange,
  onCreatePromo,
  onDeletePromo,
  onSaveMarketing,
  onUpdateLedgerStatus,
  findGuideArticle,
  onOpenFullGuide,
}) => (
  <div className="mt-6 space-y-6">
    <div
      className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
      style={{ borderRadius: 'var(--radius-card)' }}
    >
      <h2 className="font-display text-lg font-bold">
        Customer Promo Codes ({promotions.length})
      </h2>
      <form onSubmit={onCreatePromo} className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-6">
        <input
          type="text"
          required
          placeholder="CODE (e.g. CREATOR10)"
          value={newPromoForm.code}
          onChange={(e) => onNewPromoFormChange((p) => ({ ...p, code: e.target.value }))}
          className="font-mono-num h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 uppercase sm:col-span-1"
          style={{ borderRadius: 'var(--radius-button)' }}
        />
        <input
          type="text"
          required
          placeholder="Title (e.g. Creator Studio Offer)"
          value={newPromoForm.title}
          onChange={(e) => onNewPromoFormChange((p) => ({ ...p, title: e.target.value }))}
          className="h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 sm:col-span-2"
          style={{ borderRadius: 'var(--radius-button)' }}
        />
        <input
          type="number"
          min={1}
          max={75}
          required
          placeholder="% Off"
          value={newPromoForm.discountPercent}
          onChange={(e) => onNewPromoFormChange((p) => ({ ...p, discountPercent: e.target.value }))}
          className="font-mono-num h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 sm:col-span-1"
          style={{ borderRadius: 'var(--radius-button)' }}
        />
        <input
          type="number"
          min={0}
          required
          placeholder="Min Spend USD"
          value={newPromoForm.minSpendUsd}
          onChange={(e) => onNewPromoFormChange((p) => ({ ...p, minSpendUsd: e.target.value }))}
          className="font-mono-num h-9 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 sm:col-span-1"
          style={{ borderRadius: 'var(--radius-button)' }}
        />
        <button
          type="submit"
          disabled={isDemoMode}
          className="h-9 font-semibold disabled:cursor-not-allowed disabled:opacity-55 sm:col-span-1"
          style={{
            backgroundColor: 'var(--brand-primary)',
            color: 'var(--on-primary)',
            borderRadius: 'var(--radius-button)',
          }}
        >
          {isDemoMode ? 'Demo' : 'Save Promo'}
        </button>
      </form>

      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {promotions.map((promo) => (
          <div
            key={promo.code}
            className="flex items-center justify-between gap-2 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 py-2 text-xs"
            style={{ borderRadius: 'var(--radius-button)' }}
          >
            <div>
              <span className="font-mono-num font-bold text-[var(--brand-primary-ink)]">
                {promo.code}
              </span>
              <span className="ml-2 font-semibold">{promo.title}</span>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {promo.discountPercent}% off · Min ${promo.minSpendUsd} USD · Expires {promo.expiresAt}
              </p>
            </div>
            <button
              type="button"
              disabled={isDemoMode}
              onClick={() => onDeletePromo(promo.code)}
              aria-label={`Delete promo ${promo.code}`}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-red-500 hover:text-[var(--status-danger-ink)] disabled:opacity-45"
              style={{ borderRadius: 'var(--radius-button)' }}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>

    <form onSubmit={onSaveMarketing} className="space-y-6">
      <div
        className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
        style={{ borderRadius: 'var(--radius-card)' }}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-display text-lg font-bold">Open-Book Referral Commission Rules</h2>
          <AdminHelpTip
            article={findGuideArticle('referral')}
            fallbackTitle="Open-Book Referral Program"
            fallbackBody="Commission model, rate, return-hold window, and minimum payout threshold are displayed transparently inside customer portals."
            onOpenFullGuide={onOpenFullGuide}
          />
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-4 text-xs">
          <label className="flex items-center gap-2 font-semibold sm:col-span-4">
            <input
              type="checkbox"
              checked={referralDraft.isEnabled}
              onChange={(e) =>
                onReferralDraftChange({ ...referralDraft, isEnabled: e.target.checked })
              }
            />
            Enable Customer Referral Program
          </label>
          <div>
            <label className="block font-semibold">Commission Model</label>
            <select
              value={referralDraft.commissionModel}
              onChange={(e) =>
                onReferralDraftChange({
                  ...referralDraft,
                  commissionModel: e.target.value as ReferralRuleConfig['commissionModel'],
                })
              }
              className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2"
              style={{ borderRadius: 'var(--radius-button)' }}
            >
              <option value="percentage">Percentage</option>
              <option value="flat">Flat USD Bonus</option>
              <option value="tiered_order_value">Tiered Order Value</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold">Base Rate (%)</label>
            <input
              type="number"
              step="0.5"
              value={referralDraft.baseRatePercent}
              onChange={(e) =>
                onReferralDraftChange({
                  ...referralDraft,
                  baseRatePercent: Number(e.target.value),
                })
              }
              className="font-mono-num mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
              style={{ borderRadius: 'var(--radius-button)' }}
            />
          </div>
          <div>
            <label className="block font-semibold">Flat Bonus (USD)</label>
            <input
              type="number"
              value={referralDraft.flatBonusUsd}
              onChange={(e) =>
                onReferralDraftChange({
                  ...referralDraft,
                  flatBonusUsd: Number(e.target.value),
                })
              }
              className="font-mono-num mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
              style={{ borderRadius: 'var(--radius-button)' }}
            />
          </div>
          <div>
            <label className="block font-semibold">Return Hold Window (Days)</label>
            <input
              type="number"
              value={referralDraft.returnHoldDays}
              onChange={(e) =>
                onReferralDraftChange({
                  ...referralDraft,
                  returnHoldDays: Number(e.target.value),
                })
              }
              className="font-mono-num mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
              style={{ borderRadius: 'var(--radius-button)' }}
            />
          </div>
        </div>
      </div>

      <div
        className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
        style={{ borderRadius: 'var(--radius-card)' }}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-display text-lg font-bold">
            Lightweight Search Verification &amp; Ad Tracking Inputs
          </h2>
          <AdminHelpTip
            article={findGuideArticle('seo') || findGuideArticle('pixel') || findGuideArticle('analytics')}
            fallbackTitle="SEO & Deferred Analytics Pixels"
            fallbackBody="Add GA4, Meta Pixel, TikTok Pixel, or Search Console verification tags. Scripts only initialize when shopper consent is granted."
            onOpenFullGuide={onOpenFullGuide}
          />
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
          <div>
            <label className="block font-semibold">Google Search Console Verification Meta</label>
            <input
              type="text"
              value={analyticsDraft.googleSearchConsoleMeta}
              onChange={(e) =>
                onAnalyticsDraftChange({
                  ...analyticsDraft,
                  googleSearchConsoleMeta: e.target.value,
                })
              }
              className="font-mono-num mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
              style={{ borderRadius: 'var(--radius-button)' }}
            />
          </div>
          <div>
            <label className="block font-semibold">Bing Webmaster Verification Meta</label>
            <input
              type="text"
              value={analyticsDraft.bingSearchConsoleMeta}
              onChange={(e) =>
                onAnalyticsDraftChange({
                  ...analyticsDraft,
                  bingSearchConsoleMeta: e.target.value,
                })
              }
              className="font-mono-num mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
              style={{ borderRadius: 'var(--radius-button)' }}
            />
          </div>
          <div>
            <label className="block font-semibold">Google Analytics 4 (G-XXXX)</label>
            <input
              type="text"
              value={analyticsDraft.ga4MeasurementId}
              onChange={(e) =>
                onAnalyticsDraftChange({
                  ...analyticsDraft,
                  ga4MeasurementId: e.target.value,
                })
              }
              className="font-mono-num mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
              style={{ borderRadius: 'var(--radius-button)' }}
            />
          </div>
          <div>
            <label className="block font-semibold">Meta Pixel ID</label>
            <input
              type="text"
              value={analyticsDraft.metaPixelId}
              onChange={(e) =>
                onAnalyticsDraftChange({ ...analyticsDraft, metaPixelId: e.target.value })
              }
              className="font-mono-num mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
              style={{ borderRadius: 'var(--radius-button)' }}
            />
          </div>
          <div>
            <label className="block font-semibold">TikTok Pixel ID</label>
            <input
              type="text"
              value={analyticsDraft.tiktokPixelId}
              onChange={(e) =>
                onAnalyticsDraftChange({ ...analyticsDraft, tiktokPixelId: e.target.value })
              }
              className="font-mono-num mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
              style={{ borderRadius: 'var(--radius-button)' }}
            />
          </div>
          <div>
            <label className="block font-semibold">Google Ads Tag ID</label>
            <input
              type="text"
              value={analyticsDraft.googleAdsId}
              onChange={(e) =>
                onAnalyticsDraftChange({ ...analyticsDraft, googleAdsId: e.target.value })
              }
              className="font-mono-num mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
              style={{ borderRadius: 'var(--radius-button)' }}
            />
          </div>
        </div>
      </div>

      <button
        type="submit"
        disabled={isDemoMode}
        className="inline-flex h-11 items-center px-6 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-55"
        style={{
          backgroundColor: 'var(--brand-primary)',
          color: 'var(--on-primary)',
          borderRadius: 'var(--radius-button)',
        }}
      >
        {isDemoMode ? 'Read-Only Demo (Saving Disabled)' : 'Save Referrals & Tracking'}
      </button>
    </form>

    <div
      className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
      style={{ borderRadius: 'var(--radius-card)' }}
    >
      <h2 className="font-display text-lg font-bold">
        Referral Commission Payout Ledger ({referralLedger.length})
      </h2>
      {referralLedger.length === 0 ? (
        <p className="mt-2 text-xs text-[var(--text-secondary)]">No referral commissions recorded yet.</p>
      ) : (
        <div className="mt-3 divide-y divide-[var(--border-hairline)] text-xs">
          {referralLedger.map((entry) => (
            <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div>
                <span className="font-mono-num font-bold text-[var(--text-primary)]">
                  {entry.orderNumber}
                </span>
                <span className="ml-2 text-[var(--text-secondary)]">
                  Order ${entry.orderTotalUsd.toFixed(2)} · Commission:{' '}
                  <strong className="font-mono-num text-[var(--status-success-ink)]">
                    +${entry.commissionUsd.toFixed(2)}
                  </strong>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-semibold capitalize text-[var(--text-secondary)]">
                  {entry.status.replace('_', ' ')}
                </span>
                {(['approved', 'paid', 'voided'] as const).map((nextStatus) => (
                  <button
                    key={nextStatus}
                    type="button"
                    disabled={isDemoMode || entry.status === nextStatus}
                    onClick={() => onUpdateLedgerStatus(entry.id, nextStatus)}
                    className="h-7 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5 text-[11px] font-semibold capitalize hover:border-[var(--brand-primary)] disabled:opacity-40"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    {nextStatus}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  </div>
);
