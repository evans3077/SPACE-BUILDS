import React from 'react';
import { Eye, Lock, Shield } from 'lucide-react';
import { storeConfig } from '../../config/store.config';
import { Breadcrumbs } from '../Breadcrumbs';
import type { AdminAuthStatus } from './types';

interface AdminLoginPanelProps {
  authStatus: AdminAuthStatus | null;
  passcode: string;
  setupToken: string;
  totpRequired?: boolean;
  totpCode?: string;
  recoveryCode?: string;
  authError: string;
  authLoading: boolean;
  onPasscodeChange: (value: string) => void;
  onSetupTokenChange: (value: string) => void;
  onTotpCodeChange?: (value: string) => void;
  onRecoveryCodeChange?: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onEnterDemo: () => void;
  onNavigate?: (path: string) => void;
}

export const AdminLoginPanel: React.FC<AdminLoginPanelProps> = ({
  authStatus,
  passcode,
  setupToken,
  totpRequired = false,
  totpCode = '',
  recoveryCode = '',
  authError,
  authLoading,
  onPasscodeChange,
  onSetupTokenChange,
  onTotpCodeChange,
  onRecoveryCodeChange,
  onSubmit,
  onEnterDemo,
  onNavigate,
}) => {
  const showDemoButton = Boolean(storeConfig.features.enableAdminDemo && (authStatus?.demoAvailable ?? true));

  const authBreadcrumbLabel = authStatus?.claimLocked
    ? 'Setup Locked'
    : authStatus?.needsClaim
      ? 'Claim Owner Access'
      : 'Sign In';

  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:px-6">
      <Breadcrumbs
        className="mb-4"
        items={[
          { label: 'Home', href: '/', onClick: () => onNavigate?.('/') },
          { label: 'Admin Console' },
          { label: authBreadcrumbLabel },
        ]}
      />
      <div
        className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8"
        style={{ borderRadius: 'var(--radius-card)' }}
      >
        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--brand-primary-ink)]">
          <Shield className="h-4 w-4" />
          <span>
            {authStatus?.claimLocked
              ? 'Production Admin Setup Required'
              : authStatus?.needsClaim
                ? 'First-Run Admin Setup'
                : 'Store Admin Console'}
          </span>
        </div>
        <h1 className="font-display mt-2 text-2xl font-bold text-[var(--text-primary)]">
          {authStatus?.claimLocked
            ? 'Admin Setup Locked'
            : authStatus?.needsClaim
              ? 'Claim Store Owner Access'
              : 'Sign In to Admin Workspace'}
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          {authStatus?.claimLocked
            ? 'Public admin claim is disabled in production until ADMIN_PASSCODE or ADMIN_SETUP_TOKEN is configured in your environment.'
            : authStatus?.needsClaim
              ? 'Set your private store owner password (minimum 8 characters) to unlock themes, hex colors, store setup, builds, orders, and legal policies.'
              : 'Enter your store owner passcode to manage themes, storefront setup, builds, catalog, orders, brand colors, and referrals.'}
        </p>

        {!authStatus?.claimLocked && (
          <form onSubmit={onSubmit} className="mt-5 space-y-3">
            {authStatus?.needsClaim && authStatus?.requiresSetupToken && (
              <div>
                <label htmlFor="admin-setup-token" className="block text-xs font-semibold text-[var(--text-primary)]">
                  Admin Setup Token (ADMIN_SETUP_TOKEN)
                </label>
                <input
                  id="admin-setup-token"
                  type="password"
                  required
                  value={setupToken}
                  onChange={(e) => onSetupTokenChange(e.target.value)}
                  className="mt-1 h-11 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                  style={{ borderRadius: 'var(--radius-button)' }}
                />
              </div>
            )}

            <div>
              <label htmlFor="admin-passcode" className="block text-xs font-semibold text-[var(--text-primary)]">
                {authStatus?.needsClaim ? 'Create Owner Password (8+ chars)' : 'Admin Passcode'}
              </label>
              <input
                id="admin-passcode"
                type="password"
                required
                minLength={authStatus?.needsClaim ? 8 : 1}
                value={passcode}
                onChange={(e) => onPasscodeChange(e.target.value)}
                className="mt-1 h-11 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
            </div>

            {!authStatus?.needsClaim && totpRequired && (
              <>
                <div>
                  <label htmlFor="admin-totp-code" className="block text-xs font-semibold text-[var(--text-primary)]">
                    Authenticator Code (6-digit TOTP)
                  </label>
                  <input
                    id="admin-totp-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={totpCode}
                    onChange={(e) => onTotpCodeChange?.(e.target.value)}
                    placeholder="123456"
                    className="font-mono-num mt-1 h-11 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                </div>
                <div>
                  <label htmlFor="admin-recovery-code" className="block text-xs font-semibold text-[var(--text-primary)]">
                    Or Single-Use Recovery Code
                  </label>
                  <input
                    id="admin-recovery-code"
                    type="text"
                    value={recoveryCode}
                    onChange={(e) => onRecoveryCodeChange?.(e.target.value)}
                    placeholder="Optional if authenticator unavailable"
                    className="font-mono-num mt-1 h-11 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-sm"
                    style={{ borderRadius: 'var(--radius-button)' }}
                  />
                </div>
              </>
            )}

            {authError && <p className="text-xs font-semibold text-[var(--status-danger-ink)]">{authError}</p>}

            <button
              type="submit"
              disabled={authLoading}
              className="inline-flex h-11 w-full items-center justify-center gap-2 text-sm font-semibold"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--on-primary)',
                borderRadius: 'var(--radius-button)',
              }}
            >
              <Lock className="h-4 w-4" />
              {authLoading
                ? 'Verifying...'
                : authStatus?.needsClaim
                  ? 'Set Password & Enter Admin'
                  : 'Unlock Admin Workspace'}
            </button>
          </form>
        )}

        {showDemoButton && (
          <div className="mt-5 border-t border-[var(--border-hairline)] pt-4">
            <p className="text-xs text-[var(--text-secondary)]">
              Evaluating this storefront template? Preview every admin screen in read-only mode with zero credentials.
            </p>
            <button
              type="button"
              onClick={onEnterDemo}
              className="mt-2.5 inline-flex h-11 w-full items-center justify-center gap-2 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-4 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
              style={{ borderRadius: 'var(--radius-button)' }}
            >
              <Eye className="h-4 w-4 text-[var(--brand-primary-ink)]" />
              Explore Read-Only Admin Demo
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
