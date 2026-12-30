import type { AppMode } from './env';
import { escapeHtml } from './security';

export type HealthDatabaseStatus = 'connected' | 'not_required' | 'error';
export type HealthPaymentStatus = 'configured' | 'simulated' | 'missing';

export interface HealthPayload {
  mode: AppMode;
  database: HealthDatabaseStatus;
  payments: HealthPaymentStatus;
  ready: boolean;
}

export function inferSafeAppMode(env: NodeJS.ProcessEnv = process.env): AppMode {
  const raw = (env.APP_MODE || '').trim().toLowerCase();
  if (raw === 'demo' || raw === 'development' || raw === 'production') {
    return raw;
  }
  const nodeEnv = (env.NODE_ENV || '').trim().toLowerCase();
  return nodeEnv === 'production' ? 'production' : 'development';
}

export function inferPaymentHealthOnError(env: NodeJS.ProcessEnv = process.env): HealthPaymentStatus {
  const mode = inferSafeAppMode(env);
  const rawProvider = (env.PAYMENT_PROVIDER || '').trim().toLowerCase();
  const hasStripe =
    Boolean((env.STRIPE_SECRET_KEY || '').trim()) &&
    Boolean((env.STRIPE_WEBHOOK_SECRET || '').trim()) &&
    !(mode === 'production' && (env.STRIPE_SECRET_KEY || '').trim().startsWith('sk_test_'));

  if (rawProvider === 'stripe') {
    return hasStripe ? 'configured' : 'missing';
  }
  if (mode === 'production') {
    return 'missing';
  }
  return 'simulated';
}

export function buildHealthPayload(input: HealthPayload): HealthPayload {
  return {
    mode: input.mode,
    database: input.database,
    payments: input.payments,
    ready: input.ready,
  };
}

export function renderMaintenanceHtml(options: {
  mode: AppMode;
  storeName?: string;
  title?: string;
  subtitle?: string;
  supportNote?: string;
}): string {
  const isProd = options.mode === 'production';
  const brandName = (options.storeName || '').trim() || 'Online Store';
  const initials = brandName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || 'OS';
  const badge = isProd ? 'Scheduled Maintenance' : 'Setup Incomplete';
  const title =
    options.title ||
    (isProd
      ? 'We are temporarily unavailable'
      : 'Storefront setup is incomplete');
  const subtitle =
    options.subtitle ||
    (isProd
      ? `${brandName} is currently undergoing maintenance while we restore full storefront availability. Please check back shortly.`
      : 'The storefront server could not finish initializing. Review the server logs to complete environment or database configuration.');
  const supportNote =
    options.supportNote ||
    (isProd
      ? 'No orders have been charged during this interruption. Thank you for your patience.'
      : 'Check server startup logs for detailed configuration diagnostics.');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)} | ${escapeHtml(brandName)}</title>
</head>
<body style="margin:0;background:#0a0e17;color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:24px;box-sizing:border-box;">
  <main style="max-width:560px;width:100%;background:#111827;border:1px solid #233046;border-radius:14px;padding:36px 32px;box-sizing:border-box;box-shadow:0 20px 50px rgba(0,0,0,0.45);">
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:20px;">
      <span style="display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:8px;background:#1e293b;border:1px solid #334155;font-weight:700;font-size:13px;letter-spacing:0.06em;color:#f8fafc;">${escapeHtml(initials)}</span>
      <span style="font-size:14px;font-weight:600;letter-spacing:0.04em;color:#e2e8f0;">${escapeHtml(brandName)}</span>
    </div>
    <p style="margin:0 0 10px;font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#38bdf8;font-weight:700;">${escapeHtml(badge)}</p>
    <h1 style="margin:0 0 12px;font-size:24px;line-height:1.25;font-weight:700;color:#f8fafc;">${escapeHtml(title)}</h1>
    <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#cbd5e1;">${escapeHtml(subtitle)}</p>
    <div style="border-top:1px solid #1e293b;padding-top:18px;font-size:13px;line-height:1.55;color:#94a3b8;">
      <p style="margin:0 0 16px;">${escapeHtml(supportNote)}</p>
      <a href="/" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#e2e8f0;color:#0f172a;text-decoration:none;font-weight:600;font-size:13px;">Try Again</a>
    </div>
  </main>
</body>
</html>`;
}
