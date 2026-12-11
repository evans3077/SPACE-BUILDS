import type { ValidatedEnvConfig } from '../env';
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
    return new StripePaymentAdapter(env.stripeSecretKey, env.stripeWebhookSecret);
  }
  return new ManualDemoPaymentAdapter();
}
