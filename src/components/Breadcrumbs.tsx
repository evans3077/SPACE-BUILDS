import React from 'react';
import { ChevronRight, Home } from 'lucide-react';

export interface BreadcrumbItem {
  label: string;
  href?: string;
  onClick?: () => void;
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
  className?: string;
}

export const Breadcrumbs: React.FC<BreadcrumbsProps> = ({ items, className = '' }) => {
  if (items.length === 0) return null;

  return (
    <nav aria-label="Breadcrumb" className={`min-w-0 ${className}`}>
      <ol className="flex flex-wrap items-center gap-1 text-xs text-[var(--text-secondary)]">
        {items.map((item, idx) => {
          const isFirst = idx === 0;
          const isLast = idx === items.length - 1;
          const interactive = !isLast && Boolean(item.onClick);

          return (
            <li key={`${item.label}-${idx}`} className="flex min-w-0 items-center gap-1">
              {!isFirst && (
                <ChevronRight
                  className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]/65"
                  aria-hidden="true"
                />
              )}

              {interactive && item.href ? (
                <a
                  href={item.href}
                  onClick={(e) => {
                    e.preventDefault();
                    item.onClick?.();
                  }}
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 px-1.5 font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--brand-primary-ink)] focus-visible:text-[var(--brand-primary-ink)]"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  {isFirst && <Home className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                  <span>{item.label}</span>
                </a>
              ) : interactive ? (
                <button
                  type="button"
                  onClick={item.onClick}
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 px-1.5 font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--brand-primary-ink)] focus-visible:text-[var(--brand-primary-ink)]"
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  {isFirst && <Home className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                  <span>{item.label}</span>
                </button>
              ) : (
                <span
                  aria-current={isLast ? 'page' : undefined}
                  className={`inline-flex min-h-[36px] min-w-0 items-center gap-1.5 px-1.5 ${
                    isLast ? 'font-semibold text-[var(--text-primary)]' : 'font-medium text-[var(--text-secondary)]'
                  }`}
                >
                  {isFirst && <Home className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                  <span className="truncate max-w-[220px] sm:max-w-[360px]">{item.label}</span>
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
};
