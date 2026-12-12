import React from 'react';
import type { LegalDocument } from '../../types';

interface AdminLegalTabProps {
  legalDrafts: Record<string, LegalDocument>;
  isDemoMode: boolean;
  onLegalDraftsChange: React.Dispatch<React.SetStateAction<Record<string, LegalDocument>>>;
  onSaveLegalDoc: (slug: string) => void;
}

export const AdminLegalTab: React.FC<AdminLegalTabProps> = ({
  legalDrafts,
  isDemoMode,
  onLegalDraftsChange,
  onSaveLegalDoc,
}) => (
  <div className="mt-6 space-y-6">
    {Object.values(legalDrafts).length > 1 && (
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold text-[var(--text-secondary)]">Documents:</span>
        {Object.values(legalDrafts).map((doc) => (
          <button
            key={`inline-legal-${doc.slug}`}
            type="button"
            onClick={() =>
              document
                .getElementById(`admin-legal-${doc.slug}`)
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
            className="inline-flex h-8 items-center border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary-ink)]"
            style={{ borderRadius: 'var(--radius-button)' }}
          >
            {doc.title}
          </button>
        ))}
      </div>
    )}

    {Object.values(legalDrafts).map((doc) => (
      <div
        key={doc.slug}
        id={`admin-legal-${doc.slug}`}
        className="scroll-mt-44 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
        style={{ borderRadius: 'var(--radius-card)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold">{doc.title}</h2>
          <label className="inline-flex items-center gap-2 text-xs font-semibold">
            <input
              type="checkbox"
              checked={doc.isFinalized}
              onChange={(e) =>
                onLegalDraftsChange((prev) => ({
                  ...prev,
                  [doc.slug]: { ...doc, isFinalized: e.target.checked },
                }))
              }
            />
            Published (Uncheck for Store Draft Notice)
          </label>
        </div>
        <textarea
          rows={4}
          value={doc.content}
          onChange={(e) =>
            onLegalDraftsChange((prev) => ({
              ...prev,
              [doc.slug]: { ...doc, content: e.target.value },
            }))
          }
          className="mt-3 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-3 text-sm"
          style={{ borderRadius: 'var(--radius-button)' }}
        />
        <button
          type="button"
          disabled={isDemoMode}
          onClick={() => onSaveLegalDoc(doc.slug)}
          className="mt-3 inline-flex h-10 items-center px-4 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-55"
          style={{
            backgroundColor: 'var(--brand-primary)',
            color: 'var(--on-primary)',
            borderRadius: 'var(--radius-button)',
          }}
        >
          {isDemoMode ? `Demo View (${doc.title})` : `Save ${doc.title}`}
        </button>
      </div>
    ))}
  </div>
);
