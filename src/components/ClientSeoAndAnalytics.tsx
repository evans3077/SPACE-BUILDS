import { useEffect } from 'react';
import type { AnalyticsIntegration, BrandColorScheme, ThemeConfig } from '../types';

export type EcommerceEventName =
  | 'view_item'
  | 'customize_build'
  | 'add_to_cart'
  | 'begin_checkout'
  | 'purchase';

interface PixelRegistry {
  ga4?: string;
  metaPixel?: string;
  tiktokPixel?: string;
  googleAds?: string;
}

export function trackEcommerceEvent(
  eventName: EcommerceEventName,
  payload: Record<string, unknown>
): void {
  if (typeof window === 'undefined') return;
  const win = window as unknown as Record<string, unknown>;
  const pixels = win.__SPACE_BUILDS_PIXELS__ as PixelRegistry | undefined;
  const hasAnyPixel = Boolean(
    pixels?.ga4 || pixels?.metaPixel || pixels?.tiktokPixel || pixels?.googleAds
  );
  if (!hasAnyPixel) return;

  if (typeof win.gtag === 'function') {
    (win.gtag as (cmd: string, ev: string, data: Record<string, unknown>) => void)(
      'event',
      eventName,
      payload
    );
  }
  if (typeof win.fbq === 'function') {
    const fbMap: Record<EcommerceEventName, string> = {
      view_item: 'ViewContent',
      customize_build: 'CustomizeProduct',
      add_to_cart: 'AddToCart',
      begin_checkout: 'InitiateCheckout',
      purchase: 'Purchase',
    };
    (win.fbq as (cmd: string, ev: string, data: Record<string, unknown>) => void)(
      'track',
      fbMap[eventName],
      payload
    );
  }
  if (
    typeof (win.ttq as { track?: (ev: string, data: Record<string, unknown>) => void })?.track ===
    'function'
  ) {
    (win.ttq as { track: (ev: string, data: Record<string, unknown>) => void }).track(
      eventName,
      payload
    );
  }

  const dataLayer = (win.dataLayer as Array<Record<string, unknown>>) || [];
  dataLayer.push({ event: eventName, ...payload, timestamp: Date.now() });
  win.dataLayer = dataLayer;
}

interface ClientSeoAndAnalyticsProps {
  activeTheme?: ThemeConfig;
  brandColors: BrandColorScheme;
  analytics: AnalyticsIntegration;
  pageTitle: string;
  pageDescription: string;
  canonicalPath?: string;
}

export const ClientSeoAndAnalytics: React.FC<ClientSeoAndAnalyticsProps> = ({
  activeTheme,
  brandColors,
  analytics,
  pageTitle,
  pageDescription,
  canonicalPath,
}) => {
  // Apply validated hex CSS variables and active theme token set cleanly
  useEffect(() => {
    const root = document.documentElement;
    if (activeTheme?.themeKey) {
      root.dataset.theme = activeTheme.themeKey;
    }
    root.style.setProperty('--brand-primary', brandColors.primaryHex);
    root.style.setProperty('--on-primary', brandColors.onPrimaryHex);
    root.style.setProperty('--brand-accent', brandColors.accentHex);
    root.style.setProperty('--on-accent', brandColors.onAccentHex);
    root.style.setProperty('--surface-tint', brandColors.surfaceTintHex);
  }, [activeTheme, brandColors]);

  // Sync dynamic document title, OpenGraph, Twitter, and canonical link on SPA navigation
  useEffect(() => {
    document.title = pageTitle;

    const setMeta = (selector: string, content: string) => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute('content', content);
    };

    setMeta('meta[name="description"]', pageDescription);
    setMeta('meta[property="og:title"]', pageTitle);
    setMeta('meta[property="og:description"]', pageDescription);
    setMeta('meta[name="twitter:title"]', pageTitle);
    setMeta('meta[name="twitter:description"]', pageDescription);

    if (canonicalPath) {
      const origin = window.location.origin;
      const href = `${origin}${canonicalPath.startsWith('/') ? canonicalPath : `/${canonicalPath}`}`;
      let link = document.querySelector('link[rel="canonical"]');
      if (!link) {
        link = document.createElement('link');
        link.setAttribute('rel', 'canonical');
        document.head.appendChild(link);
      }
      link.setAttribute('href', href);
    }
  }, [pageTitle, pageDescription, canonicalPath]);

  // Defer optional analytics/pixel scripts until after idle so initial PageSpeed stays high
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const win = window as unknown as Record<string, unknown>;
      win.dataLayer = (win.dataLayer as Array<unknown>) || [];

      if (analytics.ga4MeasurementId && !document.getElementById('sb-ga4-tag')) {
        const script = document.createElement('script');
        script.id = 'sb-ga4-tag';
        script.async = true;
        script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(analytics.ga4MeasurementId)}`;
        document.head.appendChild(script);

        if (typeof win.gtag !== 'function') {
          win.gtag = (...args: unknown[]) => {
            (win.dataLayer as Array<unknown>).push(args);
          };
        }
        (win.gtag as (...args: unknown[]) => void)('js', new Date());
        (win.gtag as (...args: unknown[]) => void)('config', analytics.ga4MeasurementId);
      }

      if (analytics.googleAdsId && !document.getElementById('sb-gads-tag')) {
        const script = document.createElement('script');
        script.id = 'sb-gads-tag';
        script.async = true;
        script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(analytics.googleAdsId)}`;
        document.head.appendChild(script);
      }

      win.__SPACE_BUILDS_PIXELS__ = {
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
