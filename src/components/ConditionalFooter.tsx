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
import { storeConfig } from '../config/store.config';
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
  noTopMargin?: boolean;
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
  noTopMargin = false,
}) => {
  return (
    <footer
      className={`${
        noTopMargin ? '' : 'mt-20'
      } border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)]`}
    >
      <div className="sb-section-rhythm mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          {/* Store Profile & About */}
          <div className="md:col-span-5">
            <h2 className="font-display text-lg font-bold tracking-tight text-[var(--text-primary)]">
              {storeProfile.storeName}
            </h2>
            <p className="mt-1 text-xs font-semibold uppercase tracking-[0.1em] text-[var(--brand-primary-ink)]">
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
                    className="inline-flex h-9 items-center gap-2 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)]"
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
            <ul className="mt-3.5 space-y-2.5 text-sm">
              <li>
                <a
                  href="/"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/');
                  }}
                  className="transition-colors hover:text-[var(--text-primary)]"
                >
                  {storeConfig.terminology.bundlePlural}
                </a>
              </li>
              <li>
                <a
                  href="/shop"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/shop');
                  }}
                  className="transition-colors hover:text-[var(--text-primary)]"
                >
                  {storeConfig.terminology.catalogTitle}
                </a>
              </li>
              {storeConfig.features.enableCommunityGallery && (
                <li>
                  <a
                    href="/community"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate('/community');
                    }}
                    className="transition-colors hover:text-[var(--text-primary)]"
                  >
                    {storeConfig.terminology.communityTitle}
                  </a>
                </li>
              )}
              {storeConfig.features.enableTrackOrder && (
                <li>
                  <a
                    href="/track"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate('/track');
                    }}
                    className="transition-colors hover:text-[var(--text-primary)]"
                  >
                    Track an Order
                  </a>
                </li>
              )}
              <li>
                <a
                  href="/account"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/account');
                  }}
                  className="transition-colors hover:text-[var(--text-primary)]"
                >
                  {storeConfig.features.enableReferrals
                    ? 'Customer Portal & Referrals'
                    : 'Customer Portal'}
                </a>
              </li>
            </ul>

            <h3 className="mt-7 text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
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
                    className="transition-colors hover:text-[var(--text-primary)]"
                  >
                    {doc.title}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Store Location, Contacts & Regional Currency Selector */}
          <div className="md:col-span-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
              Contact &amp; Region
            </h3>
            <div className="mt-3.5 space-y-2.5 text-sm">
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-primary-ink)]" />
                <span>
                  {storeProfile.physicalAddress}, {storeProfile.city}, {storeProfile.country}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 shrink-0 text-[var(--brand-primary-ink)]" />
                <a href={`mailto:${storeProfile.supportEmail}`} className="transition-colors hover:text-[var(--text-primary)]">
                  {storeProfile.supportEmail}
                </a>
              </div>
              <div className="flex items-center gap-2.5">
                <Phone className="h-4 w-4 shrink-0 text-[var(--brand-primary-ink)]" />
                <span>{storeProfile.supportPhone}</span>
              </div>
            </div>

            <div className="mt-7">
              <label
                htmlFor="footer-currency-select"
                className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]"
              >
                Currency
              </label>
              <select
                id="footer-currency-select"
                value={selectedCurrency}
                onChange={(e) => onSelectCurrency(e.target.value as CurrencyCode)}
                className="font-mono-num mt-2 h-10 w-full max-w-[240px] cursor-pointer border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] outline-none transition-colors hover:border-[var(--brand-primary)] focus:border-[var(--brand-primary)]"
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                {(currencies.some((c) => c.isActive)
                  ? currencies.filter((c) => c.isActive)
                  : currencies
                ).map((cur) => (
                  <option key={cur.code} value={cur.code}>
                    {cur.code} ({cur.symbol}) — {cur.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-[var(--border-hairline)] pt-6 text-xs sm:flex-row sm:items-center">
          <p>
            © {new Date().getFullYear()} {storeProfile.storeName}. Hardware specs, build pricing, and tier discounts verified at checkout.
          </p>
          <a
            href="/admin"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/admin');
            }}
            className="font-medium text-[var(--text-primary)] transition-colors hover:text-[var(--brand-primary-ink)]"
          >
            Store Admin Console
          </a>
        </div>
      </div>
    </footer>
  );
};
