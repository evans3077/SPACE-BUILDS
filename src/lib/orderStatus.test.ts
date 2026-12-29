import test from 'node:test';
import assert from 'node:assert/strict';
import { formatPaymentStatusLabel, isOrderPaymentVerified } from './orderStatus';

test('formatPaymentStatusLabel renders missing or unknown payment status as Unknown / Legacy (never Verified)', () => {
  assert.equal(formatPaymentStatusLabel(undefined), 'Unknown / Legacy');
  assert.equal(
    formatPaymentStatusLabel('unexpected_legacy_value' as unknown as undefined),
    'Unknown / Legacy'
  );
  assert.equal(formatPaymentStatusLabel('paid'), 'Paid (Verified)');
  assert.equal(formatPaymentStatusLabel('manual_demo'), 'Manual / Demo (No Online Charge)');
  assert.equal(formatPaymentStatusLabel('pending_payment'), 'Awaiting Payment');
  assert.equal(formatPaymentStatusLabel('failed'), 'Payment Failed');
  assert.equal(formatPaymentStatusLabel('cancelled'), 'Cancelled');
});

test('isOrderPaymentVerified only returns true when paymentStatus is explicitly paid', () => {
  assert.equal(isOrderPaymentVerified(undefined), false);
  assert.equal(isOrderPaymentVerified('manual_demo'), false);
  assert.equal(isOrderPaymentVerified('pending_payment'), false);
  assert.equal(isOrderPaymentVerified('failed'), false);
  assert.equal(isOrderPaymentVerified('cancelled'), false);
  assert.equal(isOrderPaymentVerified('paid'), true);
});
