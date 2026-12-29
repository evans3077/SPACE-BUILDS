export type AppMode = 'demo' | 'development' | 'production';
export type StorageAdapterType = 'postgres' | 'local-json' | 'memory';
export type PaymentProviderType = 'manual_demo' | 'stripe';
export type EmailProviderType = 'console' | 'resend' | 'webhook';

export interface ValidatedEnvConfig {
  appMode: AppMode;
  nodeEnv: 'development' | 'test' | 'production';
  isProduction: boolean;
  isDemo: boolean;
  isServerless: boolean;
  allowSampleProducts: boolean;
  port: number;
  appUrl: string;
  allowedOrigins: string[];
  adminPasscode: string;
  adminSetupToken: string;
  adminTotpEncryptionKey: string;
  adminRequire2fa: boolean;
  storageAdapter: StorageAdapterType;
  databaseUrl: string;
  paymentProvider: PaymentProviderType;
  stripeSecretKey: string;
  stripeWebhookSecret: string;
  emailProvider: EmailProviderType;
  emailFrom: string;
  resendApiKey: string;
  emailWebhookUrl: string;
}

export class EnvironmentConfigError extends Error {
  public readonly missingVars: string[];

  constructor(message: string, missingVars: string[] = []) {
    super(message);
    this.name = 'EnvironmentConfigError';
    this.missingVars = missingVars;
  }
}

export function isServerlessRuntime(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(
    env.VERCEL ||
      env.VERCEL_ENV ||
      env.AWS_LAMBDA_FUNCTION_NAME ||
      env.NOW_REGION
  );
}

function parseBooleanFlag(value: string | undefined): boolean {
  return (value || '').trim().toLowerCase() === 'true';
}

function resolveAppMode(
  env: NodeJS.ProcessEnv,
  nodeEnv: ValidatedEnvConfig['nodeEnv'],
  missingOrInvalid: string[]
): AppMode {
  const rawMode = (env.APP_MODE || '').trim().toLowerCase();
  if (!rawMode) {
    if (nodeEnv === 'production') {
      missingOrInvalid.push(
        'APP_MODE (must be explicitly set to "demo", "development", or "production" when NODE_ENV=production)'
      );
      return 'production';
    }
    return 'development';
  }
  if (rawMode === 'demo' || rawMode === 'development' || rawMode === 'production') {
    return rawMode;
  }
  missingOrInvalid.push(
    `APP_MODE (invalid value "${rawMode}"; must be "demo", "development", or "production")`
  );
  return nodeEnv === 'production' ? 'production' : 'development';
}

export function validateEnvConfig(env: NodeJS.ProcessEnv = process.env): ValidatedEnvConfig {
  const rawNodeEnv = (env.NODE_ENV || 'development').trim().toLowerCase();
  const nodeEnv: ValidatedEnvConfig['nodeEnv'] =
    rawNodeEnv === 'production' ? 'production' : rawNodeEnv === 'test' ? 'test' : 'development';
  const isServerless = isServerlessRuntime(env);

  const missingOrInvalid: string[] = [];
  const appMode = resolveAppMode(env, nodeEnv, missingOrInvalid);
  const isProduction = appMode === 'production';
  const isDemo = appMode === 'demo';

  // In production, sample customers and orders are strictly forbidden.
  // Sample products are only permitted via explicit opt-in SEED_SAMPLE_PRODUCTS=true.
  const allowSampleProducts = isProduction ? parseBooleanFlag(env.SEED_SAMPLE_PRODUCTS) : true;

  const databaseUrl = (env.DATABASE_URL || env.POSTGRES_URL || '').trim();
  const rawAdapter = (env.STORAGE_ADAPTER || '').trim().toLowerCase();

  let storageAdapter: StorageAdapterType;
  if (rawAdapter === 'postgres' || rawAdapter === 'local-json' || rawAdapter === 'memory') {
    storageAdapter = rawAdapter;
  } else if (databaseUrl) {
    storageAdapter = 'postgres';
  } else {
    storageAdapter = 'local-json';
  }

  if (storageAdapter === 'postgres' && !databaseUrl) {
    missingOrInvalid.push('DATABASE_URL (required when STORAGE_ADAPTER=postgres)');
  }

  if (isProduction) {
    if (storageAdapter !== 'postgres' || !databaseUrl) {
      missingOrInvalid.push(
        'DATABASE_URL (APP_MODE=production requires PostgreSQL via DATABASE_URL; use APP_MODE=demo for database-free demos)'
      );
    }
  }

  const rawPayment = (env.PAYMENT_PROVIDER || '').trim().toLowerCase();
  let paymentProvider: PaymentProviderType;
  if (!rawPayment) {
    paymentProvider = isProduction ? 'stripe' : 'manual_demo';
  } else if (rawPayment === 'stripe' || rawPayment === 'manual_demo') {
    paymentProvider = rawPayment;
  } else {
    missingOrInvalid.push(
      `PAYMENT_PROVIDER (invalid value "${rawPayment}"; must be "stripe" or "manual_demo")`
    );
    paymentProvider = isProduction ? 'stripe' : 'manual_demo';
  }

  const stripeSecretKey = (env.STRIPE_SECRET_KEY || '').trim();
  const stripeWebhookSecret = (env.STRIPE_WEBHOOK_SECRET || '').trim();

  if (isProduction && paymentProvider !== 'stripe') {
    missingOrInvalid.push(
      'PAYMENT_PROVIDER (APP_MODE=production requires live PAYMENT_PROVIDER=stripe; simulated checkout is forbidden)'
    );
  }

  if (paymentProvider === 'stripe') {
    if (!stripeSecretKey) {
      missingOrInvalid.push('STRIPE_SECRET_KEY (required when PAYMENT_PROVIDER=stripe)');
    } else if (
      isProduction &&
      !stripeSecretKey.startsWith('sk_live_') &&
      !stripeSecretKey.startsWith('rk_live_')
    ) {
      missingOrInvalid.push(
        'STRIPE_SECRET_KEY (APP_MODE=production requires a live Stripe secret key starting with sk_live_ or rk_live_)'
      );
    }
    if (!stripeWebhookSecret) {
      missingOrInvalid.push('STRIPE_WEBHOOK_SECRET (required when PAYMENT_PROVIDER=stripe)');
    } else if (isProduction && !stripeWebhookSecret.startsWith('whsec_')) {
      missingOrInvalid.push(
        'STRIPE_WEBHOOK_SECRET (must be a valid Stripe webhook signing secret starting with whsec_)'
      );
    }
  }

  const rawEmail = (env.EMAIL_PROVIDER || '').trim().toLowerCase();
  let emailProvider: EmailProviderType;
  if (!rawEmail) {
    emailProvider = 'console';
  } else if (rawEmail === 'console' || rawEmail === 'resend' || rawEmail === 'webhook') {
    emailProvider = rawEmail;
  } else {
    missingOrInvalid.push(
      `EMAIL_PROVIDER (invalid value "${rawEmail}"; must be "console", "resend", or "webhook")`
    );
    emailProvider = 'console';
  }

  const emailFrom = (env.EMAIL_FROM || 'no-reply@spacebuilds.local').trim();
  const resendApiKey = (env.RESEND_API_KEY || '').trim();
  const emailWebhookUrl = (env.EMAIL_WEBHOOK_URL || '').trim();

  if (isProduction && emailProvider === 'console') {
    missingOrInvalid.push(
      'EMAIL_PROVIDER (APP_MODE=production requires a real email delivery provider: "resend" or "webhook")'
    );
  }
  if (emailProvider === 'resend' && !resendApiKey) {
    missingOrInvalid.push('RESEND_API_KEY (required when EMAIL_PROVIDER=resend)');
  }
  if (emailProvider === 'webhook' && !emailWebhookUrl) {
    missingOrInvalid.push('EMAIL_WEBHOOK_URL (required when EMAIL_PROVIDER=webhook)');
  }

  if (missingOrInvalid.length > 0) {
    throw new EnvironmentConfigError(
      `Invalid or missing environment configuration for APP_MODE=${appMode}:\n- ${missingOrInvalid.join('\n- ')}`,
      missingOrInvalid
    );
  }

  const appUrl = (env.APP_URL || env.SITE_URL || '').trim().replace(/\/+$/, '');
  const allowedOriginsRaw = (env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  if (appUrl && !allowedOriginsRaw.includes(appUrl)) {
    allowedOriginsRaw.unshift(appUrl);
  }

  const port = Number(env.PORT || 3000);

  return {
    appMode,
    nodeEnv,
    isProduction,
    isDemo,
    isServerless,
    allowSampleProducts,
    port: Number.isFinite(port) && port > 0 ? port : 3000,
    appUrl,
    allowedOrigins: allowedOriginsRaw,
    adminPasscode: (env.ADMIN_PASSCODE || '').trim(),
    adminSetupToken: (env.ADMIN_SETUP_TOKEN || '').trim(),
    adminTotpEncryptionKey: (env.ADMIN_TOTP_ENCRYPTION_KEY || '').trim(),
    adminRequire2fa: parseBooleanFlag(env.ADMIN_REQUIRE_2FA),
    storageAdapter,
    databaseUrl,
    paymentProvider,
    stripeSecretKey,
    stripeWebhookSecret,
    emailProvider,
    emailFrom,
    resendApiKey,
    emailWebhookUrl,
  };
}
