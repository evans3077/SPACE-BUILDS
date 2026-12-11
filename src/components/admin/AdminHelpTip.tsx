import React from 'react';
import { HelpCircle, X } from 'lucide-react';
import type { AdminGuideArticle } from '../../types';

interface AdminHelpTipProps {
  article?: AdminGuideArticle;
  fallbackTitle: string;
  fallbackBody: string;
  onOpenFullGuide?: () => void;
}

export const AdminHelpTip: React.FC<AdminHelpTipProps> = ({
  article,
  fallbackTitle,
  fallbackBody,
  onOpenFullGuide,
}) => {
  const [open, setOpen] = React.useState(false);

  return (
    <div className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        className="inline-flex h-9 w-9 items-center justify-center border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary-ink)]"
        style={{ borderRadius: 'var(--radius-button)' }}
        aria-label={`Help: ${article?.title || fallbackTitle}`}
        aria-expanded={open}
      >
        <HelpCircle className="h-4 w-4" />
      </button>

      {open && (
        <div
          className="sb-panel-reveal absolute right-0 top-10 z-30 w-72 border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 text-xs shadow-lg sm:w-80"
          style={{ borderRadius: 'var(--radius-card)' }}
          role="dialog"
          aria-label="Admin contextual guidance"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="font-display font-bold text-[var(--text-primary)]">
              {article?.title || fallbackTitle}
            </p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="inline-flex h-7 w-7 items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              aria-label="Close help"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mt-1 leading-relaxed text-[var(--text-secondary)]">
            {article?.summary || fallbackBody}
          </p>
          {article?.steps && article.steps.length > 0 && (
            <ol className="mt-2 list-inside list-decimal space-y-1 text-[11px] text-[var(--text-primary)]">
              {article.steps.slice(0, 3).map((st) => (
                <li key={st}>{st}</li>
              ))}
            </ol>
          )}
          {onOpenFullGuide && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenFullGuide();
              }}
              className="mt-2.5 inline-flex min-h-[36px] items-center text-[11px] font-semibold text-[var(--brand-primary-ink)] hover:underline"
            >
              View full Admin Guide →
            </button>
          )}
        </div>
      )}
    </div>
  );
};
