import React from 'react';
import { resolveActiveSectionId } from '../lib/stickySubnav';

/**
 * Tracks the currently visible section ID as the user scrolls through long configurator views.
 */
export function useScrollSpy(
  sectionIds: readonly string[],
  defaultId: string,
  deps: readonly unknown[] = [],
  offsetPx = 148
): [string, React.Dispatch<React.SetStateAction<string>>] {
  const [activeSectionId, setActiveSectionId] = React.useState<string>(defaultId);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    setActiveSectionId(defaultId);
    const onScroll = () => {
      const entries = sectionIds
        .map((id) => {
          const el = document.getElementById(id);
          return el ? { id, top: el.getBoundingClientRect().top } : null;
        })
        .filter((x): x is { id: string; top: number } => Boolean(x));
      if (entries.length > 0) {
        const nextId = resolveActiveSectionId(entries, offsetPx);
        setActiveSectionId((prev) => (prev === nextId ? prev : nextId));
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps]);

  return [activeSectionId, setActiveSectionId];
}
