import React from 'react';
import { Search } from 'lucide-react';
import type { AdminGuideArticle } from '../../types';

interface AdminGuideTabProps {
  guideSearch: string;
  filteredGuide: AdminGuideArticle[];
  onGuideSearchChange: (value: string) => void;
}

export const AdminGuideTab: React.FC<AdminGuideTabProps> = ({
  guideSearch,
  filteredGuide,
  onGuideSearchChange,
}) => (
  <div className="mt-6 space-y-4">
    <div className="relative max-w-md">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
      <input
        type="search"
        value={guideSearch}
        onChange={(e) => onGuideSearchChange(e.target.value)}
        placeholder="Search operational guide (themes, swaps, hex, socials...)"
        className="h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-9 pr-3 text-sm"
        style={{ borderRadius: 'var(--radius-button)' }}
      />
    </div>

    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {filteredGuide.map((article) => (
        <article
          key={article.id}
          className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
          style={{ borderRadius: 'var(--radius-card)' }}
        >
          <p className="text-xs font-semibold text-[var(--brand-primary-ink)]">
            {article.section}
          </p>
          <h2 className="font-display mt-1 text-base font-bold text-[var(--text-primary)]">
            {article.title}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
            {article.summary}
          </p>
          <ol className="mt-3 list-inside list-decimal space-y-1 text-xs text-[var(--text-primary)]">
            {article.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </article>
      ))}
    </div>
  </div>
);
