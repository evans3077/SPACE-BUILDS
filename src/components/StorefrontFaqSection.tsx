import React from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { storeConfig } from '../config/store.config';
import type { StorefrontFaqItem } from '../types';
import {
  filterStorefrontFaqs,
  getAvailableFaqTopics,
  getNextFaqOpenId,
  sanitizeFaqRelatedPath,
  sortActiveStorefrontFaqs,
  type StorefrontFaqFilter,
} from '../lib/storefrontFaqs';

interface StorefrontFaqSectionProps {
  faqs: StorefrontFaqItem[];
  onNavigate: (path: string) => void;
  defaultOpenFirst?: boolean;
  extraBottomPadding?: boolean;
}

export const StorefrontFaqSection: React.FC<StorefrontFaqSectionProps> = ({
  faqs,
  onNavigate,
  defaultOpenFirst = true,
  extraBottomPadding = false,
}) => {
  const activeFaqs = React.useMemo(() => sortActiveStorefrontFaqs(faqs), [faqs]);
  const availableTopics = React.useMemo(() => getAvailableFaqTopics(activeFaqs), [activeFaqs]);

  const [activeTopic, setActiveTopic] = React.useState<StorefrontFaqFilter>('all');
  const [openId, setOpenId] = React.useState<string | null>(
    defaultOpenFirst ? activeFaqs[0]?.id ?? null : null
  );
  const tabButtonRefs = React.useRef<Array<HTMLButtonElement | null>>([]);

  React.useEffect(() => {
    if (
      activeTopic !== 'all' &&
      !availableTopics.some((topic) => topic.id === activeTopic)
    ) {
      setActiveTopic('all');
    }
  }, [activeTopic, availableTopics]);

  const visibleFaqs = React.useMemo(
    () => filterStorefrontFaqs(activeTopic, activeFaqs),
    [activeTopic, activeFaqs]
  );

  React.useEffect(() => {
    if (visibleFaqs.length === 0) {
      setOpenId(null);
      return;
    }
    if (openId && visibleFaqs.some((item) => item.id === openId)) {
      return;
    }
    setOpenId(defaultOpenFirst ? visibleFaqs[0].id : null);
  }, [defaultOpenFirst, visibleFaqs, openId]);

  if (activeFaqs.length === 0) {
    return null;
  }

  const handleSelectTopic = (topic: StorefrontFaqFilter) => {
    setActiveTopic(topic);
    const nextList = filterStorefrontFaqs(topic, activeFaqs);
    if (openId && !nextList.some((item) => item.id === openId)) {
      setOpenId(defaultOpenFirst ? nextList[0]?.id ?? null : null);
    } else if (!openId && defaultOpenFirst && nextList.length > 0) {
      setOpenId(nextList[0].id);
    }
  };

  return (
    <section
      id="storefront-faq"
      aria-labelledby="storefront-faq-heading"
      className="mt-12 scroll-mt-24 border-t border-[var(--border-hairline)] bg-[var(--bg-canvas)]"
    >
      <div
        className={`mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 ${
          extraBottomPadding ? 'pb-20 sm:pb-0' : ''
        }`}
        style={{
          paddingTop: 'var(--section-py, 3rem)',
          paddingBottom: extraBottomPadding ? undefined : 'var(--section-py, 3rem)',
        }}
      >
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Editorial Intro & Policy Bridges */}
          <div className="lg:col-span-4">
            <p className="text-xs font-semibold text-[var(--brand-primary-ink)]">
              {storeConfig.trust.faqEyebrow}
            </p>
            <h2
              id="storefront-faq-heading"
              className="font-display mt-2 text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl"
              style={{ textWrap: 'balance' }}
            >
              Frequently Asked Questions
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
              {storeConfig.trust.faqDescription}
            </p>

            {storeConfig.trust.enabled && (
              <div className="mt-6 space-y-2 border-t border-[var(--border-hairline)] pt-5 text-xs text-[var(--text-secondary)]">
                <p className="font-medium text-[var(--text-primary)]">
                  {storeConfig.trust.shipWindow}
                </p>
                <p>
                  {storeConfig.trust.warrantyLabel} · {storeConfig.trust.shortReturnLabel}
                </p>
              </div>
            )}

            <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs font-semibold">
              <button
                type="button"
                onClick={() => onNavigate('/policies/return-policy')}
                className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap text-[var(--brand-primary-ink)] transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)]"
              >
                <span>Return &amp; Warranty Policy</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/track')}
                className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap text-[var(--text-primary)] transition-colors hover:text-[var(--brand-primary-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)]"
              >
                <span>Track an Order</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" />
              </button>
            </div>
          </div>

          {/* Interactive Topic Tabs & Accessible Accordion List */}
          <div className="lg:col-span-8">
            {availableTopics.length > 0 && (
              <div
                role="tablist"
                aria-label="Filter storefront FAQ by topic"
                className="flex flex-wrap items-center gap-2"
              >
                {availableTopics.map((topic, idx) => {
                  const isSelected = activeTopic === topic.id;
                  const tabId = `storefront-faq-tab-${topic.id}`;
                  return (
                    <button
                      key={topic.id}
                      id={tabId}
                      ref={(el) => {
                        tabButtonRefs.current[idx] = el;
                      }}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      aria-controls="storefront-faq-tabpanel"
                      tabIndex={isSelected ? 0 : -1}
                      onClick={() => handleSelectTopic(topic.id)}
                      onKeyDown={(e) => {
                        const count = availableTopics.length;
                        if (count === 0) return;
                        let targetIdx: number | null = null;
                        if (e.key === 'ArrowRight') {
                          targetIdx = (idx + 1) % count;
                        } else if (e.key === 'ArrowLeft') {
                          targetIdx = (idx - 1 + count) % count;
                        } else if (e.key === 'Home') {
                          targetIdx = 0;
                        } else if (e.key === 'End') {
                          targetIdx = count - 1;
                        }
                        if (targetIdx !== null) {
                          e.preventDefault();
                          const nextTopic = availableTopics[targetIdx];
                          if (nextTopic) {
                            handleSelectTopic(nextTopic.id);
                            tabButtonRefs.current[targetIdx]?.focus();
                          }
                        }
                      }}
                      className={`inline-flex h-11 shrink-0 items-center whitespace-nowrap border px-4 text-xs font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)] ${
                        isSelected
                          ? 'border-transparent'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)]/60 hover:text-[var(--text-primary)]'
                      }`}
                      style={
                        isSelected
                          ? {
                              backgroundColor: 'var(--brand-primary)',
                              color: 'var(--on-primary)',
                              borderRadius: 'var(--radius-button)',
                            }
                          : { borderRadius: 'var(--radius-button)' }
                      }
                    >
                      {topic.label}
                    </button>
                  );
                })}
              </div>
            )}

            <div
              id="storefront-faq-tabpanel"
              role="tabpanel"
              aria-labelledby={
                availableTopics.length > 0 ? `storefront-faq-tab-${activeTopic}` : undefined
              }
              className={`sb-faq-list ${
                availableTopics.length > 0 ? 'mt-6' : ''
              } divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]`}
            >
              {visibleFaqs.map((faq) => {
                const isOpen = openId === faq.id;
                const triggerId = `storefront-faq-trigger-${faq.id}`;
                const panelId = `storefront-faq-panel-${faq.id}`;
                const safePath = sanitizeFaqRelatedPath(faq.relatedLinkPath);

                return (
                  <div key={faq.id} className="transition-colors">
                    <h3>
                      <button
                        id={triggerId}
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        onClick={() => setOpenId((prev) => getNextFaqOpenId(prev, faq.id))}
                        className="flex min-h-[56px] w-full items-center justify-between gap-4 py-4 text-left transition-colors hover:text-[var(--brand-primary-ink)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--brand-primary)] sm:py-5"
                      >
                        <span className="min-w-0 flex-1">
                          {activeTopic === 'all' && (
                            <span className="block text-xs font-medium text-[var(--text-secondary)]">
                              {faq.topicLabel}
                            </span>
                          )}
                          <span className="font-display mt-0.5 block text-sm font-semibold text-[var(--text-primary)] sm:text-base">
                            {faq.question}
                          </span>
                        </span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform duration-150 ${
                            isOpen ? 'rotate-180 text-[var(--brand-primary-ink)]' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                    </h3>

                    <div
                      id={panelId}
                      role="region"
                      aria-labelledby={triggerId}
                      hidden={!isOpen}
                      className="pb-5 pr-6"
                    >
                      {isOpen && (
                        <div className="sb-panel-reveal">
                          <p className="max-w-[68ch] text-sm leading-relaxed text-[var(--text-secondary)]">
                            {faq.answer}
                          </p>
                          {faq.relatedLinkLabel && safePath && (
                            <button
                              type="button"
                              onClick={() => onNavigate(safePath)}
                              className="mt-3 inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-[var(--brand-primary-ink)] underline-offset-4 hover:underline"
                            >
                              <span>{faq.relatedLinkLabel}</span>
                              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
