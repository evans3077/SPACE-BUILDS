import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSampleEmailPreviews,
  sanitizeCancellationReason,
  simulateWebhookTransition,
} from './diagnostics';
import { EMAIL_TEMPLATE_KEYS } from './emailTemplates';
import { createInitialSeedDatabase } from './store/seed';

test('buildSampleEmailPreviews renders all 11 branded email templates without leaking raw scripts', () => {
  const db = createInitialSeedDatabase();
  db.storeProfile.storeName = 'Apex Optics <script>alert(1)</script>';
  const previews = buildSampleEmailPreviews(db.storeProfile, '#1F2937', db.products);
  assert.equal(previews.length, EMAIL_TEMPLATE_KEYS.length);
  for (const tpl of previews) {
    assert.ok(tpl.subject.length > 0);
    assert.ok(tpl.text.length > 0);
    assert.ok(!tpl.html.includes('<script>alert(1)</script>'), `template ${tpl.template} must escape HTML`);
  }
});

test('simulateWebhookTransition models payment_succeeded, mismatch, refund, and duplicate replay without mutation', () => {
  const order = {
    orderNumber: 'SB-2026-9001',
    currencyCode: 'USD' as const,
    grandTotalDisplay: 499,
    paymentStatus: 'pending_payment' as const,
    fulfillmentStatus: 'Pending Payment' as const,
    status: 'Pending Payment' as const,
    stockState: 'reserved' as const,
  };

  const ok = simulateWebhookTransition('payment_succeeded', order, 'Austin');
  assert.equal(ok.dryRun, true);
  assert.equal(ok.wouldMutate, false);
  assert.equal(ok.nextPaymentStatus, 'paid');
  assert.equal(ok.nextFulfillmentStatus, 'Payment Confirmed');
  assert.equal(ok.verification.amountMatch, true);
  assert.ok(ok.emailsTriggered.includes('payment_receipt'));

  const mismatch = simulateWebhookTransition('amount_mismatch', order, 'Austin');
  assert.equal(mismatch.verification.amountMatch, false);
  assert.equal(mismatch.nextPaymentStatus, 'pending_payment');
  assert.equal(mismatch.emailsTriggered.length, 0);

  const dup = simulateWebhookTransition('duplicate_replay', order, 'Austin');
  assert.equal(dup.idempotencyStatus, 'duplicate_ignored');
  assert.equal(dup.nextPaymentStatus, 'pending_payment');

  const refund = simulateWebhookTransition('charge_refunded', { ...order, paymentStatus: 'paid' }, 'Austin');
  assert.equal(refund.nextPaymentStatus, 'refunded');
  assert.equal(refund.nextFulfillmentStatus, 'Refunded');
  assert.ok(refund.emailsTriggered.includes('refund_confirmation'));

  const failed = simulateWebhookTransition('payment_failed', order, 'Austin');
  assert.equal(failed.nextPaymentStatus, 'failed');
  assert.equal(failed.nextFulfillmentStatus, 'Payment Failed');
  assert.ok(failed.emailsTriggered.includes('payment_failure'));
});

test('sanitizeCancellationReason strips control characters and caps length at 240 chars', () => {
  assert.equal(sanitizeCancellationReason('  Changed\n\tmy mind\u0007  '), 'Changed my mind');
  assert.equal(sanitizeCancellationReason('a'.repeat(300)).length, 240);
  assert.equal(sanitizeCancellationReason(null), '');
  assert.equal(sanitizeCancellationReason(42), '');
});
