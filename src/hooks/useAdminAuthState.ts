import React from 'react';
import { apiRequest } from '../lib/api';
import type { AdminAuthStatus } from '../components/admin/types';

/**
 * Manages admin authentication status, login/claim credentials, and 2FA challenge form state.
 */
export function useAdminAuthState() {
  const [authStatus, setAuthStatus] = React.useState<AdminAuthStatus | null>(null);
  const [passcode, setPasscode] = React.useState('');
  const [setupToken, setSetupToken] = React.useState('');
  const [totpChallenge, setTotpChallenge] = React.useState(false);
  const [totpCode, setTotpCode] = React.useState('');
  const [recoveryCode, setRecoveryCode] = React.useState('');
  const [authError, setAuthError] = React.useState('');
  const [authLoading, setAuthLoading] = React.useState(false);

  React.useEffect(() => {
    apiRequest<AdminAuthStatus>('/api/admin/auth/status')
      .then((res) => setAuthStatus(res))
      .catch(() => {});
  }, []);

  return {
    authStatus,
    setAuthStatus,
    passcode,
    setPasscode,
    setupToken,
    setSetupToken,
    totpChallenge,
    setTotpChallenge,
    totpCode,
    setTotpCode,
    recoveryCode,
    setRecoveryCode,
    authError,
    setAuthError,
    authLoading,
    setAuthLoading,
  };
}
