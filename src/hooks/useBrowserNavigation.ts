import React from 'react';

export function getLocationKey(): string {
  if (typeof window === 'undefined') return '/';
  return `${window.location.pathname || '/'}${window.location.search || ''}`;
}

/**
 * Manages client-side SPA history navigation synchronized with browser popstate events.
 */
export function useBrowserNavigation() {
  const [locationKey, setLocationKey] = React.useState<string>(getLocationKey);
  const hasNavigatedRef = React.useRef(false);

  React.useEffect(() => {
    const onPopState = () => {
      setLocationKey(getLocationKey());
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = React.useCallback(
    (path: string) => {
      if (path !== locationKey) {
        hasNavigatedRef.current = true;
        window.history.pushState({}, '', path);
        setLocationKey(path);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [locationKey]
  );

  return { locationKey, setLocationKey, navigate, hasNavigatedRef };
}
