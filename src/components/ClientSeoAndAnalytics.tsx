import { useEffect } from 'react';
import type { AnalyticsIntegration, BrandColorScheme, ThemeKey } from '../types';

interface ClientSeoAndAnalyticsProps {
  activeTheme: ThemeKey;
  brandColors: BrandColorScheme;
  analytics: AnalyticsIntegration;
  pageTitle: string;
  pageDescription: string;
}

export const ClientSeoAndAnalytics: React.FC<ClientSeoAndAnalyticsProps> = ({
  activeTheme,
  brandColors,
  analytics,
  pageTitle,
  pageDescription,
}) => {
  // Apply active theme + validated hex CSS variables cleanly
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', activeTheme);
    root.style.setProperty('--brand-primary', brandColors.primaryHex);
    root.style.setProperty('--on-primary', brandColors.onPrimaryHex);
    root.style.setProperty('--brand-accent', brandColors.accentHex);
    root.style.setProperty('--on-accent', brandColors.onAccentHex);
    root.style.setProperty('--surface-tint', brandColors.surfaceTintHex);
  }, [activeTheme, brandColors]);

  // Sync dynamic document title & meta description on SPA navigation
  useEffect(() => {
    document.title = pageTitle;
    const descMeta = document.querySelector('meta[name="description"]');
    if (descMeta) descMeta.setAttribute('content', pageDescription);
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', pageTitle);
  }, [pageTitle, pageDescription]);

  // Defer optional analytics/pixel scripts until after idle so initial PageSpeed stays high
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (analytics.ga4MeasurementId && !document.getElementById('sb-ga4-tag')) {
        const script = document.createElement('script');
        script.id = 'sb-ga4-tag';
        script.async = true;
        script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(analytics.ga4MeasurementId)}`;
        document.head.appendChild(script);
      }
      if (analytics.googleAdsId && !document.getElementById('sb-gads-tag')) {
        const script = document.createElement('script');
        script.id = 'sb-gads-tag';
        script.async = true;
        script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(analytics.googleAdsId)}`;
        document.head.appendChild(script);
      }
      // Expose lightweight pixel config flags for event hooks without heavy blocking scripts
      (window as unknown as Record<string, unknown>).__SPACE_BUILDS_PIXELS__ = {
        ga4: analytics.ga4MeasurementId || undefined,
        metaPixel: analytics.metaPixelId || undefined,
        tiktokPixel: analytics.tiktokPixelId || undefined,
        googleAds: analytics.googleAdsId || undefined,
      };
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [analytics]);

  return null;
};
