import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { AdminGuideArticle, StorefrontFaqItem, StorefrontFaqTopic } from '../../types';
import { STOREFRONT_FAQ_TOPIC_OPTIONS, getTopicLabelForFaqTopic } from '../../lib/storefrontFaqs';
import { AdminHelpTip } from './AdminHelpTip';
import type { NewFaqFormState } from './types';

interface AdminFaqsTabProps {
  faqs: StorefrontFaqItem[];
  faqDrafts: Record<string, StorefrontFaqItem>;
  newFaqForm: NewFaqFormState;
  isDemoMode: boolean;
  onNewFaqFormChange: React.Dispatch<React.SetStateAction<NewFaqFormState>>;
  onFaqDraftsChange: React.Dispatch<React.SetStateAction<Record<string, StorefrontFaqItem>>>;
  onCreateFaq: (e: React.FormEvent) => void;
  onSaveFaq: (id: string) => void;
  onDeleteFaq: (id: string) => void;
  findGuideArticle: (keyword: string) => AdminGuideArticle | undefined;
  onOpenFullGuide: () => void;
}

export const AdminFaqsTab: React.FC<AdminFaqsTabProps> = ({
  faqs,
  faqDrafts,
  newFaqForm,
  isDemoMode,
  onNewFaqFormChange,
  onFaqDraftsChange,
  onCreateFaq,
  onSaveFaq,
  onDeleteFaq,
  findGuideArticle,
  onOpenFullGuide,
}) => (
  <div className="mt-6 space-y-6">
    <div
      className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
      style={{ borderRadius: 'var(--radius-card)' }}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
            Storefront FAQ Accordion Manager
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Every question shown in the public FAQ accordion and structured{' '}
            <code className="font-mono-num">FAQPage</code> search schema is controlled here. If all FAQs are hidden or deleted, the FAQ section disappears cleanly from the storefront.
          </p>
        </div>
        <AdminHelpTip
          article={findGuideArticle('faq')}
          fallbackTitle="Admin-Driven Storefront FAQs"
          fallbackBody="Customize questions, categories, display order, visibility, and optional internal action links. Changes sync live to the storefront accordion and SSR FAQ schema."
          onOpenFullGuide={onOpenFullGuide}
        />
      </div>

      <form
        onSubmit={onCreateFaq}
        className="mt-5 grid grid-cols-1 gap-3 border-t border-[var(--border-hairline)] pt-5 text-xs sm:grid-cols-12"
      >
        <div className="sm:col-span-12">
          <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-[var(--text-primary)]">
            <Plus className="h-4 w-4 text-[var(--brand-primary-ink)]" />
            Add New Storefront FAQ
          </h3>
        </div>

        <div className="sm:col-span-4">
          <label htmlFor="new-faq-topic" className="block font-semibold text-[var(--text-primary)]">
            Topic Category
          </label>
          <select
            id="new-faq-topic"
            value={newFaqForm.topic}
            onChange={(e) =>
              onNewFaqFormChange((p) => ({ ...p, topic: e.target.value as StorefrontFaqTopic }))
            }
            className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2.5 text-xs font-semibold"
            style={{ borderRadius: 'var(--radius-button)' }}
          >
            {STOREFRONT_FAQ_TOPIC_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-3">
          <label htmlFor="new-faq-order" className="block font-semibold text-[var(--text-primary)]">
            Display Order
          </label>
          <input
            id="new-faq-order"
            type="number"
            min={1}
            value={newFaqForm.displayOrder}
            onChange={(e) => onNewFaqFormChange((p) => ({ ...p, displayOrder: e.target.value }))}
            className="font-mono-num mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs"
            style={{ borderRadius: 'var(--radius-button)' }}
          />
        </div>

        <div className="flex items-end pb-2 sm:col-span-5">
          <label className="inline-flex items-center gap-2 font-semibold text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={newFaqForm.isActive}
              onChange={(e) => onNewFaqFormChange((p) => ({ ...p, isActive: e.target.checked }))}
            />
            Visible on Storefront Immediately
          </label>
        </div>

        <div className="sm:col-span-12">
          <label htmlFor="new-faq-question" className="block font-semibold text-[var(--text-primary)]">
            Question
          </label>
          <input
            id="new-faq-question"
            type="text"
            required
            placeholder="e.g. Do you offer custom fleet invoicing for studio teams?"
            value={newFaqForm.question}
            onChange={(e) => onNewFaqFormChange((p) => ({ ...p, question: e.target.value }))}
            className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
            style={{ borderRadius: 'var(--radius-button)' }}
          />
        </div>

        <div className="sm:col-span-12">
          <label htmlFor="new-faq-answer" className="block font-semibold text-[var(--text-primary)]">
            Answer
          </label>
          <textarea
            id="new-faq-answer"
            required
            rows={3}
            placeholder="Provide a concise, buyer-ready answer..."
            value={newFaqForm.answer}
            onChange={(e) => onNewFaqFormChange((p) => ({ ...p, answer: e.target.value }))}
            className="mt-1 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-3 text-sm"
            style={{ borderRadius: 'var(--radius-button)' }}
          />
        </div>

        <div className="sm:col-span-5">
          <label htmlFor="new-faq-link-label" className="block font-semibold text-[var(--text-primary)]">
            Optional Link Label
          </label>
          <input
            id="new-faq-link-label"
            type="text"
            placeholder="e.g. Read Return & Warranty Policy"
            value={newFaqForm.relatedLinkLabel}
            onChange={(e) => onNewFaqFormChange((p) => ({ ...p, relatedLinkLabel: e.target.value }))}
            className="mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs"
            style={{ borderRadius: 'var(--radius-button)' }}
          />
        </div>

        <div className="sm:col-span-5">
          <label htmlFor="new-faq-link-path" className="block font-semibold text-[var(--text-primary)]">
            Optional Internal Path (/...)
          </label>
          <input
            id="new-faq-link-path"
            type="text"
            placeholder="e.g. /policies/return-policy or /track"
            value={newFaqForm.relatedLinkPath}
            onChange={(e) => onNewFaqFormChange((p) => ({ ...p, relatedLinkPath: e.target.value }))}
            className="font-mono-num mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs"
            style={{ borderRadius: 'var(--radius-button)' }}
          />
        </div>

        <div className="flex items-end sm:col-span-2">
          <button
            type="submit"
            disabled={isDemoMode}
            className="h-9 w-full font-semibold disabled:cursor-not-allowed disabled:opacity-55"
            style={{
              backgroundColor: 'var(--brand-primary)',
              color: 'var(--on-primary)',
              borderRadius: 'var(--radius-button)',
            }}
          >
            {isDemoMode ? 'Demo View' : 'Create FAQ'}
          </button>
        </div>
      </form>
    </div>

    {faqs.length === 0 ? (
      <div
        className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 text-sm text-[var(--text-secondary)]"
        style={{ borderRadius: 'var(--radius-card)' }}
      >
        No storefront FAQs configured yet. Add an item above to display the FAQ accordion on public storefront pages.
      </div>
    ) : (
      <div className="space-y-4">
        {faqs.map((faq) => {
          const draft = faqDrafts[faq.id] || faq;
          return (
            <div
              key={faq.id}
              className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 text-xs"
              style={{ borderRadius: 'var(--radius-card)' }}
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="sm:col-span-6">
                  <label className="block font-semibold text-[var(--text-primary)]">Question</label>
                  <input
                    type="text"
                    value={draft.question}
                    onChange={(e) =>
                      onFaqDraftsChange((prev) => ({
                        ...prev,
                        [faq.id]: { ...draft, question: e.target.value },
                      }))
                    }
                    aria-label={`Question for ${faq.id}`}
                    className="mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm font-medium"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block font-semibold text-[var(--text-primary)]">Topic</label>
                  <select
                    value={draft.topic}
                    onChange={(e) => {
                      const nextTopic = e.target.value as StorefrontFaqTopic;
                      onFaqDraftsChange((prev) => ({
                        ...prev,
                        [faq.id]: {
                          ...draft,
                          topic: nextTopic,
                          topicLabel: getTopicLabelForFaqTopic(nextTopic),
                        },
                      }));
                    }}
                    aria-label={`Topic for ${faq.id}`}
                    className="mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2 font-semibold"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    {STOREFRONT_FAQ_TOPIC_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-1">
                  <label className="block font-semibold text-[var(--text-primary)]">Order</label>
                  <input
                    type="number"
                    min={1}
                    value={draft.displayOrder}
                    onChange={(e) =>
                      onFaqDraftsChange((prev) => ({
                        ...prev,
                        [faq.id]: {
                          ...draft,
                          displayOrder: Number(e.target.value) || 1,
                        },
                      }))
                    }
                    aria-label={`Order for ${faq.id}`}
                    className="font-mono-num mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2 text-center"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                </div>

                <div className="flex items-end pb-2 sm:col-span-2">
                  <label className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                    <input
                      type="checkbox"
                      checked={draft.isActive}
                      onChange={(e) =>
                        onFaqDraftsChange((prev) => ({
                          ...prev,
                          [faq.id]: { ...draft, isActive: e.target.checked },
                        }))
                      }
                    />
                    Visible
                  </label>
                </div>

                <div className="sm:col-span-12">
                  <label className="block font-semibold text-[var(--text-primary)]">Answer</label>
                  <textarea
                    rows={2}
                    value={draft.answer}
                    onChange={(e) =>
                      onFaqDraftsChange((prev) => ({
                        ...prev,
                        [faq.id]: { ...draft, answer: e.target.value },
                      }))
                    }
                    aria-label={`Answer for ${faq.id}`}
                    className="mt-1 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-3 text-sm"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                </div>

                <div className="sm:col-span-5">
                  <label className="block font-semibold text-[var(--text-secondary)]">
                    Optional Action Link Label
                  </label>
                  <input
                    type="text"
                    value={draft.relatedLinkLabel || ''}
                    onChange={(e) =>
                      onFaqDraftsChange((prev) => ({
                        ...prev,
                        [faq.id]: { ...draft, relatedLinkLabel: e.target.value },
                      }))
                    }
                    placeholder="e.g. Track an Existing Order"
                    className="mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="block font-semibold text-[var(--text-secondary)]">
                    Optional Internal Route Path (/...)
                  </label>
                  <input
                    type="text"
                    value={draft.relatedLinkPath || ''}
                    onChange={(e) =>
                      onFaqDraftsChange((prev) => ({
                        ...prev,
                        [faq.id]: { ...draft, relatedLinkPath: e.target.value },
                      }))
                    }
                    placeholder="/track or /policies/return-policy"
                    className="font-mono-num mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                </div>

                <div className="flex items-end justify-end gap-2 sm:col-span-3">
                  <button
                    type="button"
                    disabled={isDemoMode}
                    onClick={() => onSaveFaq(faq.id)}
                    className="inline-flex h-9 flex-1 items-center justify-center px-3 font-semibold disabled:cursor-not-allowed disabled:opacity-55"
                    style={{
                      backgroundColor: 'var(--brand-primary)',
                      color: 'var(--on-primary)',
                      borderRadius: 'var(--radius-button)',
                    }}
                  >
                    {isDemoMode ? 'Demo View' : 'Save FAQ'}
                  </button>
                  <button
                    type="button"
                    disabled={isDemoMode}
                    onClick={() => onDeleteFaq(faq.id)}
                    aria-label={`Delete FAQ ${faq.question}`}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:border-red-500 hover:text-[var(--status-danger-ink)] disabled:opacity-45"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    )}
  </div>
);
