import React, { useEffect } from 'react';
import type { AnalyticsIntegration, BrandColorScheme, ThemeConfig } from '../types';
import { applyThemeToDocument } from '../theme';

export type EcommerceEventName =
  | 'view_item'
  | 'customize_build'
  | 'add_to_cart'
  | 'begin_checkout'
  | 'add_payment_info'
  | 'purchase'
  | 'hero_persona_interact'
  | 'hero_configure_click'
  | 'configurator_milestone_reached'
  | 'community_build_clone'
  | 'pdp_update_saved_build';

export type ViewportBucket = 'mobile' | 'tablet' | 'desktop';
export type AnalyticsConsentState = 'granted' | 'denied';

const CONSENT_STORAGE_KEY = 'sb_analytics_consent';
const EVENT_DEDUPE_TTL_MS = 2500;
const recentEvents = new Map<string, number>();

export function getViewportBucket(width?: number): ViewportBucket {
  const w =
    typeof width === 'number'
      ? width
      : typeof window !== 'undefined'
        ? window.innerWidth
        : 1280;
  if (w < 640) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

export function isValidGa4Id(id?: string): boolean {
  return Boolean(id && /^G-[A-Z0-9]{4,16}$/i.test(id.trim()));
}

export function isValidGoogleAdsId(id?: string): boolean {
  return Boolean(id && /^(AW|DC)-\d{5,15}$/i.test(id.trim()));
}

export function isValidNumericPixelId(id?: string): boolean {
  return Boolean(id && /^[a-zA-Z0-9_-]{6,32}$/.test(id.trim()));
}

export function sanitizeAnalyticsIds(analytics: AnalyticsIntegration): PixelRegistry {
  return {
    ga4: isValidGa4Id(analytics.ga4MeasurementId) ? analytics.ga4MeasurementId.trim() : undefined,
    googleAds: isValidGoogleAdsId(analytics.googleAdsId) ? analytics.googleAdsId.trim() : undefined,
    metaPixel: isValidNumericPixelId(analytics.metaPixelId) ? analytics.metaPixelId.trim() : undefined,
    tiktokPixel: isValidNumericPixelId(analytics.tiktokPixelId)
      ? analytics.tiktokPixelId.trim()
      : undefined,
  };
}

export function hasConfiguredAnalyticsIds(analytics: AnalyticsIntegration): boolean {
  const clean = sanitizeAnalyticsIds(analytics);
  return Boolean(clean.ga4 || clean.googleAds || clean.metaPixel || clean.tiktokPixel);
}

export function getAnalyticsConsent(): AnalyticsConsentState | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (val === 'granted' || val === 'denied') return val;
    return null;
  } catch {
    return null;
  }
}

export function setAnalyticsConsent(state: AnalyticsConsentState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, state);
  } catch {
    // Ignore storage quota errors
  }
}

interface PixelRegistry {
  ga4?: string;
  metaPixel?: string;
  tiktokPixel?: string;
  googleAds?: string;
}

const STANDARD_FB_EVENTS: Partial<Record<EcommerceEventName, string>> = {
  view_item: 'ViewContent',
  customize_build: 'CustomizeProduct',
  add_to_cart: 'AddToCart',
  begin_checkout: 'InitiateCheckout',
  add_payment_info: 'AddPaymentInfo',
  purchase: 'Purchase',
};

export function trackEcommerceEvent(
  eventName: EcommerceEventName,
  payload: Record<string, unknown>,
  dedupeKey?: string
): void {
  if (typeof window === 'undefined') return;

  const now = Date.now();
  const key = dedupeKey || `${eventName}:${JSON.stringify(payload)}`;
  const prevAt = recentEvents.get(key);
  if (prevAt && now - prevAt < EVENT_DEDUPE_TTL_MS) {
    return;
  }
  recentEvents.set(key, now);
  if (recentEvents.size > 120) {
    for (const [k, ts] of recentEvents.entries()) {
      if (now - ts > EVENT_DEDUPE_TTL_MS * 4) recentEvents.delete(k);
    }
  }

  const win = window as unknown as Record<string, unknown>;
  const consent = getAnalyticsConsent();
  if (consent === 'denied') return;

  // Record structured e-commerce & funnel milestones into local dataLayer when not opted out
  const dataLayer = (win.dataLayer as Array<Record<string, unknown>>) || [];
  dataLayer.push({ event: eventName, ...payload, timestamp: now });
  win.dataLayer = dataLayer;

  // Dispatch external pixels ONLY when explicit analytics consent has been granted
  if (consent !== 'granted') return;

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
    const fbq = win.fbq as (cmd: string, ev: string, data: Record<string, unknown>) => void;
    const standardFbEvent = STANDARD_FB_EVENTS[eventName];
    if (standardFbEvent) {
      fbq('track', standardFbEvent, payload);
    } else {
      fbq('trackCustom', eventName, payload);
    }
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
  const [consent, setConsent] = React.useState<AnalyticsConsentState | null>(() =>
    getAnalyticsConsent()
  );
  const trackingConfigured = hasConfiguredAnalyticsIds(analytics);

  // Apply validated, contrast-balanced hex CSS variables and active theme preset cleanly
  useEffect(() => {
    applyThemeToDocument(activeTheme?.themeKey, brandColors);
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

  // Load validated analytics scripts ONLY after explicit user consent and page idle
  useEffect(() => {
    const win = window as unknown as Record<string, unknown>;
    if (consent !== 'granted' || !trackingConfigured) {
      win.__SPACE_BUILDS_PIXELS__ = undefined;
      return;
    }

    const cleanIds = sanitizeAnalyticsIds(analytics);
    const timer = window.setTimeout(() => {
      win.dataLayer = (win.dataLayer as Array<unknown>) || [];

      if (cleanIds.ga4 && !document.getElementById('sb-ga4-tag')) {
        const script = document.createElement('script');
        script.id = 'sb-ga4-tag';
        script.async = true;
        script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(cleanIds.ga4)}`;
        document.head.appendChild(script);

        if (typeof win.gtag !== 'function') {
          win.gtag = (...args: unknown[]) => {
            (win.dataLayer as Array<unknown>).push(args);
          };
        }
        (win.gtag as (...args: unknown[]) => void)('js', new Date());
        (win.gtag as (...args: unknown[]) => void)('config', cleanIds.ga4, {
          anonymize_ip: true,
        });
      }

      if (cleanIds.googleAds && !document.getElementById('sb-gads-tag')) {
        const script = document.createElement('script');
        script.id = 'sb-gads-tag';
        script.async = true;
        script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(cleanIds.googleAds)}`;
        document.head.appendChild(script);
      }

      win.__SPACE_BUILDS_PIXELS__ = cleanIds;
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [analytics, consent, trackingConfigured]);

  if (!trackingConfigured || consent !== null) {
    return null;
  }

  return (
    <div
      className="fixed bottom-4 left-4 right-4 z-40 max-w-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 text-xs shadow-lg sm:right-auto"
      style={{ borderRadius: 'var(--radius-card)' }}
      role="region"
      aria-label="Analytics consent preferences"
    >
      <p className="font-display font-bold text-[var(--text-primary)]">
        Analytics &amp; Storefront Preferences
      </p>
      <p className="mt-1 leading-relaxed text-[var(--text-secondary)]">
        Allow optional storefront analytics tags to measure product interest? Essential cart and security sessions work either way.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setAnalyticsConsent('granted');
            setConsent('granted');
          }}
          className="inline-flex h-11 items-center px-4 font-semibold"
          style={{
            backgroundColor: 'var(--brand-primary)',
            color: 'var(--on-primary)',
            borderRadius: 'var(--radius-button)',
          }}
        >
          Accept Analytics
        </button>
        <button
          type="button"
          onClick={() => {
            setAnalyticsConsent('denied');
            setConsent('denied');
          }}
          className="inline-flex h-11 items-center border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-4 font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
          style={{ borderRadius: 'var(--radius-button)' }}
        >
          Decline
        </button>
      </div>
    </div>
  );
};
