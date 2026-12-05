import React from 'react';
import {
  Camera,
  Globe,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Share2,
  Video,
} from 'lucide-react';
import type {
  CurrencyCode,
  CurrencyConfig,
  LegalDocument,
  SocialAccount,
  StoreProfile,
} from '../types';

interface ConditionalFooterProps {
  storeProfile: StoreProfile;
  currencies: CurrencyConfig[];
  selectedCurrency: CurrencyCode;
  onSelectCurrency: (code: CurrencyCode) => void;
  confirmedSocials: SocialAccount[];
  legalDocs: Array<Pick<LegalDocument, 'slug' | 'title' | 'isFinalized'>>;
  onNavigate: (path: string) => void;
}

function renderSocialIcon(platform: SocialAccount['platform']) {
  switch (platform) {
    case 'tiktok':
    case 'youtube':
      return <Video className="h-4 w-4" />;
    case 'instagram':
      return <Camera className="h-4 w-4" />;
    case 'x':
      return <MessageSquare className="h-4 w-4" />;
    case 'linkedin':
    case 'facebook':
      return <Share2 className="h-4 w-4" />;
    default:
      return <Globe className="h-4 w-4" />;
  }
}

export const ConditionalFooter: React.FC<ConditionalFooterProps> = ({
  storeProfile,
  currencies,
  selectedCurrency,
  onSelectCurrency,
  confirmedSocials,
  legalDocs,
  onNavigate,
}) => {
  return (
    <footer className="mt-16 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          {/* Store Profile & About */}
          <div className="md:col-span-5">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              {storeProfile.storeName}
            </h2>
            <p className="mt-1 text-sm font-medium text-[var(--brand-primary)]">
              {storeProfile.tagline}
            </p>
            <p className="mt-3 max-w-md text-sm leading-relaxed">
              {storeProfile.aboutText}
            </p>

            {/* Conditional Social Media Strip: renders ONLY confirmed accounts */}
            {confirmedSocials.length > 0 && (
              <div className="mt-5 flex flex-wrap items-center gap-2.5" aria-label="Official Social Channels">
                {confirmedSocials.map((social) => (
                  <a
                    key={social.id}
                    href={social.handleOrUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={social.label}
                    aria-label={social.label}
                    className="inline-flex h-10 items-center gap-2 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)]"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  >
                    {renderSocialIcon(social.platform)}
                    <span>{social.label}</span>
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Storefront & Builds Links */}
          <div className="md:col-span-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
              Storefront
            </h3>
            <ul className="mt-3 space-y-2.5 text-sm">
              <li>
                <a
                  href="/"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/');
                  }}
                  className="hover:text-[var(--text-primary)]"
                >
                  Custom Builds
                </a>
              </li>
              <li>
                <a
                  href="/shop"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/shop');
                  }}
                  className="hover:text-[var(--text-primary)]"
                >
                  Full Hardware Catalog
                </a>
              </li>
              <li>
                <a
                  href="/track"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/track');
                  }}
                  className="hover:text-[var(--text-primary)]"
                >
                  Track an Order
                </a>
              </li>
              <li>
                <a
                  href="/account"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/account');
                  }}
                  className="hover:text-[var(--text-primary)]"
                >
                  Customer Portal &amp; Referrals
                </a>
              </li>
            </ul>

            <h3 className="mt-6 text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
              Policies
            </h3>
            <ul className="mt-3 space-y-2 text-sm">
              {legalDocs.map((doc) => (
                <li key={doc.slug}>
                  <a
                    href={`/policies/${doc.slug}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(`/policies/${doc.slug}`);
                    }}
                    className="hover:text-[var(--text-primary)]"
                  >
                    {doc.title}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Store Location, Contacts & Currency Selector */}
          <div className="md:col-span-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
              Contact &amp; Location
            </h3>
            <div className="mt-3 space-y-2.5 text-sm">
              <div className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-primary)]" />
                <span>
                  {storeProfile.physicalAddress}, {storeProfile.city}, {storeProfile.country}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Mail className="h-4 w-4 shrink-0 text-[var(--brand-primary)]" />
                <a href={`mailto:${storeProfile.supportEmail}`} className="hover:text-[var(--text-primary)]">
                  {storeProfile.supportEmail}
                </a>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 shrink-0 text-[var(--brand-primary)]" />
                <span>{storeProfile.supportPhone}</span>
              </div>
            </div>

            <div className="mt-6">
              <label
                htmlFor="footer-currency-select"
                className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]"
              >
                Display Currency
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                {currencies.map((cur) => {
                  const active = cur.code === selectedCurrency;
                  return (
                    <button
                      key={cur.code}
                      type="button"
                      onClick={() => onSelectCurrency(cur.code)}
                      className={`h-9 border px-3 text-xs font-semibold transition-colors ${
                        active
                          ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-[var(--on-primary)]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)] hover:border-[var(--brand-primary)]'
                      }`}
                      style={{ borderRadius: 'var(--radius-button)' }}
                    >
                      {cur.code} ({cur.symbol})
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-[var(--border-hairline)] pt-6 text-xs sm:flex-row sm:items-center">
          <p>
            © {new Date().getFullYear()} {storeProfile.storeName}. Hardware specs, build pricing, and tier discounts verified at checkout.
          </p>
          <a
            href="/admin"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/admin');
            }}
            className="font-medium text-[var(--text-primary)] hover:text-[var(--brand-primary)]"
          >
            Store Admin Console
          </a>
        </div>
      </div>
    </footer>
  );
};
