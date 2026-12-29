import { EnvironmentConfigError, type ValidatedEnvConfig } from '../env';
import { ManualDemoPaymentAdapter } from './manualDemoAdapter';
import { StripePaymentAdapter } from './stripeAdapter';
import type { PaymentAdapter } from './types';

export type {
  PaymentAdapter,
  PaymentCheckoutInput,
  PaymentCheckoutResult,
  VerifiedPaymentEvent,
} from './types';
export { ManualDemoPaymentAdapter } from './manualDemoAdapter';
export { StripePaymentAdapter } from './stripeAdapter';

export function createPaymentAdapter(env: ValidatedEnvConfig): PaymentAdapter {
  if (env.paymentProvider === 'stripe') {
    if (!env.stripeSecretKey || !env.stripeWebhookSecret) {
      throw new EnvironmentConfigError(
        'Stripe payment adapter requires STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET.',
        ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET']
      );
    }
    return new StripePaymentAdapter(env.stripeSecretKey, env.stripeWebhookSecret);
  }
  if (env.appMode === 'production') {
    throw new EnvironmentConfigError(
      'Simulated / manual payments are forbidden when APP_MODE=production. Configure PAYMENT_PROVIDER=stripe with live Stripe credentials.',
      ['PAYMENT_PROVIDER']
    );
  }
  return new ManualDemoPaymentAdapter();
}
