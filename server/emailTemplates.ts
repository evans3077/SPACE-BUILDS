import type { Order, StoreProfile } from '../src/types';

export type EmailTemplateKey =
  | 'welcome'
  | 'email_verification'
  | 'password_reset'
  | 'order_confirmation'
  | 'payment_receipt'
  | 'payment_failure'
  | 'order_dispatched'
  | 'order_delivered'
  | 'order_cancelled'
  | 'refund_confirmation'
  | 'low_stock_alert';

export const EMAIL_TEMPLATE_KEYS: EmailTemplateKey[] = [
  'welcome',
  'email_verification',
  'password_reset',
  'order_confirmation',
  'payment_receipt',
  'payment_failure',
  'order_dispatched',
  'order_delivered',
  'order_cancelled',
  'refund_confirmation',
  'low_stock_alert',
];

export interface EmailBrandingContext {
  storeProfile: Pick<StoreProfile, 'storeName' | 'supportEmail' | 'city' | 'physicalAddress'>;
  primaryHex?: string;
}

export interface RenderedEmail {
  template: EmailTemplateKey;
  subject: string;
  text: string;
  html: string;
}

export function escapeEmailHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHref(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return escapeEmailHtml(trimmed);
  }
  return undefined;
}

function wrapBrandedLayout(
  branding: EmailBrandingContext,
  opts: {
    heading: string;
    eyebrow?: string;
    bodyParagraphs: string[];
    detailRows?: Array<{ label: string; value: string }>;
    ctaLabel?: string;
    ctaUrl?: string;
    calloutText?: string;
  }
): string {
  const storeName = escapeEmailHtml(branding.storeProfile.storeName || 'Space Builds');
  const supportEmail = escapeEmailHtml(branding.storeProfile.supportEmail || 'support@spacebuilds.shop');
  const address = escapeEmailHtml(branding.storeProfile.physicalAddress || branding.storeProfile.city || '');
  const accent = /^#[0-9a-fA-F]{6}$/.test(branding.primaryHex || '')
    ? branding.primaryHex!
    : '#0369A1';
  const href = safeHref(opts.ctaUrl);

  const paragraphsHtml = opts.bodyParagraphs
    .map((p) => `<p style="margin:0 0 12px;font-size:14px;line-height:1.55;color:#1e293b;">${escapeEmailHtml(p)}</p>`)
    .join('');

  const rowsHtml =
    opts.detailRows && opts.detailRows.length > 0
      ? `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:16px 0;border:1px solid #e2e8f0;border-collapse:collapse;">
          ${opts.detailRows
            .map(
              (r) => `<tr>
                <td style="padding:8px 12px;font-size:12px;color:#475569;border-bottom:1px solid #e2e8f0;background:#f8fafc;width:40%;">${escapeEmailHtml(r.label)}</td>
                <td style="padding:8px 12px;font-size:13px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;">${escapeEmailHtml(r.value)}</td>
              </tr>`
            )
            .join('')}
        </table>`
      : '';

  const calloutHtml = opts.calloutText
    ? `<div style="margin:16px 0;padding:12px 14px;border-left:4px solid ${accent};background:#f1f5f9;font-family:monospace;font-size:15px;font-weight:700;color:#0f172a;letter-spacing:0.04em;">${escapeEmailHtml(opts.calloutText)}</div>`
    : '';

  const ctaHtml =
    href && opts.ctaLabel
      ? `<div style="margin:20px 0 8px;">
          <a href="${href}" style="display:inline-block;padding:11px 20px;background:${accent};color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;border-radius:4px;">${escapeEmailHtml(opts.ctaLabel)}</a>
        </div>`
      : '';

  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;">
      <tr>
        <td style="padding:18px 24px;background:${accent};color:#ffffff;">
          <div style="font-size:17px;font-weight:800;letter-spacing:-0.01em;">${storeName}</div>
          ${opts.eyebrow ? `<div style="font-size:11px;opacity:0.9;margin-top:2px;text-transform:uppercase;letter-spacing:0.08em;">${escapeEmailHtml(opts.eyebrow)}</div>` : ''}
        </td>
      </tr>
      <tr>
        <td style="padding:24px;">
          <h1 style="margin:0 0 14px;font-size:20px;line-height:1.25;color:#0f172a;">${escapeEmailHtml(opts.heading)}</h1>
          ${paragraphsHtml}
          ${calloutHtml}
          ${rowsHtml}
          ${ctaHtml}
        </td>
      </tr>
      <tr>
        <td style="padding:14px 24px;border-top:1px solid #e2e8f0;background:#f8fafc;font-size:11px;color:#64748b;">
          Questions? Contact <a href="mailto:${supportEmail}" style="color:${accent};">${supportEmail}</a>${address ? ` · ${address}` : ''}
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function buildTextBody(opts: {
  storeName: string;
  heading: string;
  bodyParagraphs: string[];
  detailRows?: Array<{ label: string; value: string }>;
  calloutText?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  supportEmail: string;
}): string {
  const lines = [`${opts.storeName} — ${opts.heading}`, '', ...opts.bodyParagraphs];
  if (opts.calloutText) {
    lines.push('', opts.calloutText);
  }
  if (opts.detailRows && opts.detailRows.length > 0) {
    lines.push('', ...opts.detailRows.map((r) => `- ${r.label}: ${r.value}`));
  }
  if (opts.ctaUrl) {
    lines.push('', `${opts.ctaLabel || 'Open link'}: ${opts.ctaUrl}`);
  }
  lines.push('', `Support: ${opts.supportEmail}`);
  return lines.join('\n');
}

export type EmailTemplatePayloadMap = {
  welcome: { fullName: string; accountUrl?: string };
  email_verification: { fullName: string; verificationCode: string; verifyUrl?: string };
  password_reset: { resetCode: string; expiresMinutes?: number };
  order_confirmation: { order: Order; trackingUrl: string };
  payment_receipt: { order: Order; trackingUrl?: string; paymentRef?: string };
  payment_failure: { order: Order; reason?: string; retryUrl?: string };
  order_dispatched: { order: Order; carrierName?: string; trackingNumber?: string; trackingUrl?: string };
  order_delivered: { order: Order; trackingUrl?: string };
  order_cancelled: { order: Order; reason?: string };
  refund_confirmation: {
    order: Order;
    refundAmountDisplay: number;
    refundId?: string;
    isFullRefund: boolean;
  };
  low_stock_alert: {
    items: Array<{ sku: string; name?: string; onHandQty: number; availableQty: number; lowStockThreshold: number }>;
  };
};

export function renderTransactionalEmail<K extends EmailTemplateKey>(
  template: K,
  branding: EmailBrandingContext,
  data: EmailTemplatePayloadMap[K]
): RenderedEmail {
  const storeName = branding.storeProfile.storeName || 'Space Builds';
  const supportEmail = branding.storeProfile.supportEmail || 'support@spacebuilds.shop';

  let subject = '';
  let eyebrow = '';
  let heading = '';
  let bodyParagraphs: string[] = [];
  let detailRows: Array<{ label: string; value: string }> | undefined;
  let calloutText: string | undefined;
  let ctaLabel: string | undefined;
  let ctaUrl: string | undefined;

  switch (template) {
    case 'welcome': {
      const d = data as EmailTemplatePayloadMap['welcome'];
      subject = `Welcome to ${storeName}`;
      eyebrow = 'Account Created';
      heading = `Welcome aboard, ${d.fullName}!`;
      bodyParagraphs = [
        `Your ${storeName} account is ready. You can save custom workstation builds, track orders, and manage referral credits anytime.`,
      ];
      ctaLabel = d.accountUrl ? 'Open My Account' : undefined;
      ctaUrl = d.accountUrl;
      break;
    }
    case 'email_verification': {
      const d = data as EmailTemplatePayloadMap['email_verification'];
      subject = `Verify your ${storeName} email address`;
      eyebrow = 'Email Verification';
      heading = 'Confirm your email address';
      bodyParagraphs = [
        `Hi ${d.fullName}, please confirm your email address using the single-use verification code below.`,
      ];
      calloutText = d.verificationCode;
      ctaLabel = d.verifyUrl ? 'Verify Email' : undefined;
      ctaUrl = d.verifyUrl;
      break;
    }
    case 'password_reset': {
      const d = data as EmailTemplatePayloadMap['password_reset'];
      const mins = d.expiresMinutes ?? 15;
      subject = `${storeName} Password Recovery Code`;
      eyebrow = 'Security';
      heading = 'Reset your password';
      bodyParagraphs = [
        `Use this single-use recovery code within ${mins} minutes to reset your ${storeName} password.`,
        'If you did not request this reset, you can safely ignore this message.',
      ];
      calloutText = d.resetCode;
      break;
    }
    case 'order_confirmation': {
      const d = data as EmailTemplatePayloadMap['order_confirmation'];
      const isDemo = d.order.paymentStatus === 'manual_demo';
      subject = `${storeName} Order ${d.order.orderNumber} ${isDemo ? '(Demo Recorded)' : 'Received'}`;
      eyebrow = 'Order Confirmation';
      heading = `Thank you for your order, ${d.order.customerName}`;
      bodyParagraphs = [
        isDemo
          ? 'Your order was recorded in Manual / Demo mode with no online charge processed.'
          : 'We have reserved your items and received your order. Track live fulfillment status using your private link below.',
      ];
      detailRows = [
        { label: 'Order Number', value: d.order.orderNumber },
        { label: 'Order Total', value: `${d.order.currencyCode} ${d.order.grandTotalDisplay.toLocaleString()}` },
        { label: 'Shipping Method', value: d.order.shippingMethodName || 'Standard Shipping' },
        ...(d.order.estimatedDeliveryWindow
          ? [{ label: 'Estimated Delivery', value: d.order.estimatedDeliveryWindow }]
          : []),
      ];
      ctaLabel = 'Track Order Securely';
      ctaUrl = d.trackingUrl;
      break;
    }
    case 'payment_receipt': {
      const d = data as EmailTemplatePayloadMap['payment_receipt'];
      subject = `Payment Receipt — ${d.order.orderNumber} (${storeName})`;
      eyebrow = 'Payment Settled';
      heading = `Payment received for ${d.order.orderNumber}`;
      bodyParagraphs = [
        'Your payment has been verified and settled. Inventory has been allocated and our fulfillment team is preparing your order.',
      ];
      detailRows = [
        { label: 'Order Number', value: d.order.orderNumber },
        { label: 'Amount Paid', value: `${d.order.currencyCode} ${d.order.grandTotalDisplay.toLocaleString()}` },
        { label: 'Payment Status', value: 'Paid (Verified)' },
        ...(d.paymentRef ? [{ label: 'Payment Reference', value: d.paymentRef }] : []),
      ];
      ctaLabel = d.trackingUrl ? 'View Order & Receipt' : undefined;
      ctaUrl = d.trackingUrl;
      break;
    }
    case 'payment_failure': {
      const d = data as EmailTemplatePayloadMap['payment_failure'];
      subject = `Action Required: Payment failed for ${d.order.orderNumber}`;
      eyebrow = 'Payment Issue';
      heading = `We could not complete payment for ${d.order.orderNumber}`;
      bodyParagraphs = [
        d.reason || 'Your payment attempt was declined or expired before settlement.',
        'Any temporary stock hold may expire shortly. You can retry payment securely using the link below.',
      ];
      detailRows = [
        { label: 'Order Number', value: d.order.orderNumber },
        { label: 'Amount Due', value: `${d.order.currencyCode} ${d.order.grandTotalDisplay.toLocaleString()}` },
      ];
      ctaLabel = d.retryUrl ? 'Retry Payment' : undefined;
      ctaUrl = d.retryUrl;
      break;
    }
    case 'order_dispatched': {
      const d = data as EmailTemplatePayloadMap['order_dispatched'];
      subject = `Your ${storeName} Order ${d.order.orderNumber} Has Shipped`;
      eyebrow = 'Order Dispatched';
      heading = `Your order is on its way!`;
      bodyParagraphs = [
        `Order ${d.order.orderNumber} has left our fulfillment hub and is heading to ${d.order.shippingAddress}.`,
      ];
      detailRows = [
        { label: 'Order Number', value: d.order.orderNumber },
        { label: 'Carrier', value: d.carrierName || d.order.carrierName || 'Assigned Courier' },
        { label: 'Tracking Number', value: d.trackingNumber || d.order.trackingNumber || 'Pending carrier scan' },
        ...(d.order.estimatedDeliveryWindow
          ? [{ label: 'Estimated Delivery', value: d.order.estimatedDeliveryWindow }]
          : []),
      ];
      ctaLabel = d.trackingUrl ? 'Track Shipment' : undefined;
      ctaUrl = d.trackingUrl;
      break;
    }
    case 'order_delivered': {
      const d = data as EmailTemplatePayloadMap['order_delivered'];
      subject = `Delivered: ${storeName} Order ${d.order.orderNumber}`;
      eyebrow = 'Order Delivered';
      heading = `Your order has been delivered`;
      bodyParagraphs = [
        `Order ${d.order.orderNumber} is marked as delivered. If you need setup support or warranty assistance, reply or contact our team.`,
      ];
      detailRows = [
        { label: 'Order Number', value: d.order.orderNumber },
        { label: 'Status', value: 'Delivered' },
      ];
      ctaLabel = d.trackingUrl ? 'View Order Summary' : undefined;
      ctaUrl = d.trackingUrl;
      break;
    }
    case 'order_cancelled': {
      const d = data as EmailTemplatePayloadMap['order_cancelled'];
      subject = `Order ${d.order.orderNumber} Cancelled (${storeName})`;
      eyebrow = 'Order Cancelled';
      heading = `Order ${d.order.orderNumber} has been cancelled`;
      bodyParagraphs = [
        d.reason || 'This order was cancelled and any active stock reservations have been released.',
      ];
      detailRows = [
        { label: 'Order Number', value: d.order.orderNumber },
        { label: 'Status', value: 'Cancelled' },
      ];
      break;
    }
    case 'refund_confirmation': {
      const d = data as EmailTemplatePayloadMap['refund_confirmation'];
      subject = `${d.isFullRefund ? 'Full' : 'Partial'} Refund Issued — ${d.order.orderNumber}`;
      eyebrow = 'Refund Confirmation';
      heading = `Your refund has been processed`;
      bodyParagraphs = [
        `A ${d.isFullRefund ? 'full' : 'partial'} refund has been issued back to your original payment method. Most banks post funds within 5–10 business days.`,
      ];
      detailRows = [
        { label: 'Order Number', value: d.order.orderNumber },
        { label: 'Refund Amount', value: `${d.order.currencyCode} ${d.refundAmountDisplay.toLocaleString()}` },
        ...(d.refundId ? [{ label: 'Refund Reference', value: d.refundId }] : []),
      ];
      break;
    }
    case 'low_stock_alert': {
      const d = data as EmailTemplatePayloadMap['low_stock_alert'];
      subject = `[${storeName}] Low-Stock Alert (${d.items.length} SKU${d.items.length === 1 ? '' : 's'})`;
      eyebrow = 'Inventory Warning';
      heading = 'Low-stock threshold reached';
      bodyParagraphs = [
        'The following products are at or below their configured low-stock threshold after recent order activity.',
      ];
      detailRows = d.items.map((item) => ({
        label: item.name ? `${item.name} (${item.sku})` : item.sku,
        value: `${item.availableQty} available (${item.onHandQty} on hand, threshold ${item.lowStockThreshold})`,
      }));
      break;
    }
  }

  return {
    template,
    subject,
    text: buildTextBody({
      storeName,
      heading,
      bodyParagraphs,
      detailRows,
      calloutText,
      ctaLabel,
      ctaUrl,
      supportEmail,
    }),
    html: wrapBrandedLayout(branding, {
      eyebrow,
      heading,
      bodyParagraphs,
      detailRows,
      calloutText,
      ctaLabel,
      ctaUrl,
    }),
  };
}
