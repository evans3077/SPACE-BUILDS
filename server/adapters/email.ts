import type { ValidatedEnvConfig } from '../env';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface EmailAdapter {
  readonly providerId: string;
  send(message: EmailMessage): Promise<{ delivered: boolean; messageId?: string }>;
}

export class ConsoleEmailAdapter implements EmailAdapter {
  public readonly providerId = 'console';

  async send(message: EmailMessage): Promise<{ delivered: boolean; messageId?: string }> {
    // Log destination and subject only in production; include body only in local dev/test logs
    if (process.env.NODE_ENV === 'production') {
      console.info(`[Email:console] Dispatching "${message.subject}" to ${message.to}`);
    } else {
      console.info(
        `[Email:console] To: ${message.to} | Subject: ${message.subject}\n${message.text}`
      );
    }
    return { delivered: true, messageId: `console-${Date.now()}` };
  }
}

export class ResendEmailAdapter implements EmailAdapter {
  public readonly providerId = 'resend';
  private readonly apiKey: string;
  private readonly from: string;

  constructor(apiKey: string, from: string) {
    this.apiKey = apiKey;
    this.from = from;
  }

  async send(message: EmailMessage): Promise<{ delivered: boolean; messageId?: string }> {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        from: this.from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        ...(message.html ? { html: message.html } : {}),
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Resend email delivery failed (${res.status}): ${errText}`);
    }

    const payload = (await res.json()) as { id?: string };
    return { delivered: true, messageId: payload.id };
  }
}

export class WebhookEmailAdapter implements EmailAdapter {
  public readonly providerId = 'webhook';
  private readonly webhookUrl: string;
  private readonly from: string;

  constructor(webhookUrl: string, from: string) {
    this.webhookUrl = webhookUrl;
    this.from = from;
  }

  async send(message: EmailMessage): Promise<{ delivered: boolean; messageId?: string }> {
    const parsed = new URL(this.webhookUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('Invalid EMAIL_WEBHOOK_URL protocol.');
    }
    const res = await fetch(parsed.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: this.from,
        ...message,
      }),
    });
    if (!res.ok) {
      throw new Error(`Email webhook returned HTTP ${res.status}`);
    }
    return { delivered: true };
  }
}

export function createEmailAdapter(env: ValidatedEnvConfig): EmailAdapter {
  if (env.emailProvider === 'resend') {
    return new ResendEmailAdapter(env.resendApiKey, env.emailFrom);
  }
  if (env.emailProvider === 'webhook') {
    return new WebhookEmailAdapter(env.emailWebhookUrl, env.emailFrom);
  }
  return new ConsoleEmailAdapter();
}
