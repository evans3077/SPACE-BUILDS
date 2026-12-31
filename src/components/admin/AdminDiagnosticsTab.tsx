import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Mail,
  Monitor,
  Play,
  RefreshCw,
  Send,
  Smartphone,
  SkipForward,
  Webhook,
} from 'lucide-react';
import type { Order } from '../../types';
import { apiRequest } from '../../lib/api';
import { copyToClipboard } from '../../lib/clipboard';

interface EmailTemplatePreview {
  template: string;
  subject: string;
  text: string;
  html: string;
}

interface WebhookScenario {
  id: string;
  label: string;
  eventType: string;
  description: string;
}

interface WebhookSimulationResult {
  dryRun: true;
  scenario: string;
  eventId: string;
  eventType: string;
  orderNumber: string;
  wouldMutate: boolean;
  idempotencyStatus: 'claimed_new' | 'duplicate_ignored';
  verification: {
    signatureCheck: string;
    amountMatch: boolean;
    currencyMatch: boolean;
    reason?: string;
  };
  currentPaymentStatus: string;
  nextPaymentStatus: string;
  currentFulfillmentStatus: string;
  nextFulfillmentStatus: string;
  stockAction: string;
  referralAction: string;
  emailsTriggered: string[];
  steps: Array<{ label: string; status: 'pass' | 'warn' | 'skip'; detail: string }>;
  samplePayload: Record<string, unknown>;
}

interface WebhookLogItem {
  eventId: string;
  provider: string;
  eventType: string;
  orderNumber?: string;
  status: string;
  attempts?: number;
  lastError?: string;
  processedAt?: string;
  updatedAt?: string;
}

export interface AdminDiagnosticsTabProps {
  orders: Order[];
  supportEmail?: string;
  isDemoMode: boolean;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

const TEMPLATE_LABELS: Record<string, string> = {
  welcome: 'Welcome Email',
  email_verification: 'Email Verification',
  password_reset: 'Password Reset',
  order_confirmation: 'Order Confirmation',
  payment_receipt: 'Payment Receipt',
  payment_failure: 'Payment Failure',
  order_dispatched: 'Order Dispatched',
  order_delivered: 'Order Delivered',
  order_cancelled: 'Order Cancelled',
  refund_confirmation: 'Refund Confirmation',
  low_stock_alert: 'Low-Stock Alert',
};

export const AdminDiagnosticsTab: React.FC<AdminDiagnosticsTabProps> = ({
  orders,
  supportEmail = '',
  isDemoMode,
  onNotify,
  onError,
}) => {
  const [loading, setLoading] = React.useState(true);
  const [provider, setProvider] = React.useState('console');
  const [templates, setTemplates] = React.useState<EmailTemplatePreview[]>([]);
  const [selectedTemplate, setSelectedTemplate] = React.useState('order_confirmation');
  const [viewMode, setViewMode] = React.useState<'html' | 'text'>('html');
  const [previewWidth, setPreviewWidth] = React.useState<'desktop' | 'mobile'>('desktop');
  const [testRecipient, setTestRecipient] = React.useState(supportEmail);
  const [sendingTest, setSendingTest] = React.useState(false);

  const [scenarios, setScenarios] = React.useState<WebhookScenario[]>([]);
  const [selectedScenario, setSelectedScenario] = React.useState('payment_succeeded');
  const [sampleOrderOptions, setSampleOrderOptions] = React.useState<string[]>([]);
  const [selectedOrderNumber, setSelectedOrderNumber] = React.useState('');
  const [simulating, setSimulating] = React.useState(false);
  const [simulation, setSimulation] = React.useState<WebhookSimulationResult | null>(null);
  const [webhookLogs, setWebhookLogs] = React.useState<WebhookLogItem[]>([]);

  const loadDiagnostics = React.useCallback(async () => {
    setLoading(true);
    try {
      if (isDemoMode) {
        const res = await apiRequest<{
          provider: string;
          templates: EmailTemplatePreview[];
          scenarios: WebhookScenario[];
          sampleOrders: Array<{ orderNumber: string }>;
          webhookEvents: WebhookLogItem[];
        }>('/api/admin/demo/diagnostics');
        setProvider(res.provider || 'console');
        setTemplates(res.templates || []);
        setScenarios(res.scenarios || []);
        const nums = (res.sampleOrders || []).map((o) => o.orderNumber);
        setSampleOrderOptions(nums);
        setSelectedOrderNumber((prev) => prev || nums[0] || '');
        setWebhookLogs(res.webhookEvents || []);
      } else {
        const [tplRes, logRes] = await Promise.all([
          apiRequest<{
            provider: string;
            templates: EmailTemplatePreview[];
            scenarios?: WebhookScenario[];
          }>('/api/admin/email-templates'),
          apiRequest<{ items?: WebhookLogItem[] }>('/api/admin/webhooks?page=1&pageSize=25').catch(() => ({
            items: [] as WebhookLogItem[],
          })),
        ]);
        setProvider(tplRes.provider || 'console');
        setTemplates(tplRes.templates || []);
        setScenarios(tplRes.scenarios || []);
        const orderNums = orders.map((o) => o.orderNumber);
        setSampleOrderOptions(orderNums);
        setSelectedOrderNumber((prev) => prev || orderNums[0] || '');
        setWebhookLogs(logRes.items || []);
      }
    } catch (err) {
      onError((err as Error).message || 'Unable to load diagnostics.');
    } finally {
      setLoading(false);
    }
  }, [isDemoMode, orders, onError]);

  React.useEffect(() => {
    void loadDiagnostics();
  }, [loadDiagnostics]);

  React.useEffect(() => {
    if (!testRecipient && supportEmail) {
      setTestRecipient(supportEmail);
    }
  }, [supportEmail, testRecipient]);

  const activeTemplate =
    templates.find((t) => t.template === selectedTemplate) || templates[0] || null;
  const activeScenario =
    scenarios.find((s) => s.id === selectedScenario) || scenarios[0] || null;

  const handleSendTestEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTemplate || isDemoMode) return;
    const cleanTo = testRecipient.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanTo)) {
      onError('Enter a valid recipient email address for the test preview.');
      return;
    }
    setSendingTest(true);
    try {
      const res = await apiRequest<{ sent: boolean; provider: string; to: string }>(
        '/api/admin/email-templates/send-test',
        {
          method: 'POST',
          body: { template: activeTemplate.template, to: cleanTo },
        }
      );
      onNotify(`Test email (${activeTemplate.template}) dispatched via ${res.provider} to ${res.to}.`);
    } catch (err) {
      onError((err as Error).message || 'Failed to send test email.');
    } finally {
      setSendingTest(false);
    }
  };

  const handleRunSimulation = async () => {
    setSimulating(true);
    try {
      const endpoint = isDemoMode
        ? '/api/admin/demo/webhooks/simulate'
        : '/api/admin/webhooks/simulate';
      const res = await apiRequest<{ simulation: WebhookSimulationResult }>(endpoint, {
        method: 'POST',
        body: {
          scenario: selectedScenario,
          orderNumber: selectedOrderNumber || undefined,
        },
      });
      setSimulation(res.simulation);
      onNotify(`Dry-run simulation complete for ${res.simulation.eventType} — zero live orders mutated.`);
    } catch (err) {
      onError((err as Error).message || 'Unable to run webhook simulation.');
    } finally {
      setSimulating(false);
    }
  };

  const handleCopyPayload = async () => {
    if (!simulation) return;
    const ok = await copyToClipboard(JSON.stringify(simulation.samplePayload, null, 2));
    if (ok) onNotify('Copied simulated webhook JSON payload.');
  };

  if (loading) {
    return (
      <div
        className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-sm text-[var(--text-secondary)]"
        style={{ borderRadius: 'var(--radius-card)' }}
      >
        Loading email templates &amp; webhook diagnostics...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
            Emails &amp; Webhook Simulator
          </h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Inspect merchant-branded transactional email templates and dry-run Stripe webhook lifecycle transitions with zero side effects.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadDiagnostics()}
          className="inline-flex h-9 items-center gap-1.5 border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--brand-primary)]"
          style={{ borderRadius: 'var(--radius-button)' }}
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {/* SECTION 1: Transactional Email Previewer */}
      <section
        aria-labelledby="diag-emails-heading"
        className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6"
        style={{ borderRadius: 'var(--radius-card)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-[var(--brand-primary-ink)]" aria-hidden="true" />
            <h3 id="diag-emails-heading" className="font-display text-base font-bold text-[var(--text-primary)]">
              Transactional Email Preview
            </h3>
            <span className="font-mono-num border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2 py-0.5 text-[10px] font-semibold uppercase text-[var(--text-secondary)]" style={{ borderRadius: 'var(--radius-badge)' }}>
              Provider: {provider}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-0.5" style={{ borderRadius: 'var(--radius-button)' }} role="group" aria-label="Email format">
              <button
                type="button"
                aria-pressed={viewMode === 'html'}
                onClick={() => setViewMode('html')}
                className={`px-2.5 py-1 text-xs font-semibold ${
                  viewMode === 'html'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)]'
                }`}
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                HTML
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'text'}
                onClick={() => setViewMode('text')}
                className={`px-2.5 py-1 text-xs font-semibold ${
                  viewMode === 'text'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)]'
                }`}
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                Plain Text
              </button>
            </div>

            {viewMode === 'html' && (
              <div className="inline-flex border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-0.5" style={{ borderRadius: 'var(--radius-button)' }} role="group" aria-label="Email preview width">
                <button
                  type="button"
                  aria-label="Desktop email preview"
                  aria-pressed={previewWidth === 'desktop'}
                  onClick={() => setPreviewWidth('desktop')}
                  className={`inline-flex h-7 w-8 items-center justify-center ${
                    previewWidth === 'desktop'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)]'
                  }`}
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Mobile email preview"
                  aria-pressed={previewWidth === 'mobile'}
                  onClick={() => setPreviewWidth('mobile')}
                  className={`inline-flex h-7 w-8 items-center justify-center ${
                    previewWidth === 'mobile'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)]'
                  }`}
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Template list */}
          <div className="space-y-1 lg:col-span-3" role="listbox" aria-label="Email templates">
            {templates.map((tpl) => {
              const active = tpl.template === activeTemplate?.template;
              return (
                <button
                  key={tpl.template}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => setSelectedTemplate(tpl.template)}
                  className={`flex w-full items-center justify-between border px-3 py-2 text-left text-xs font-medium transition-colors ${
                    active
                      ? 'border-[var(--brand-primary)] bg-[var(--bg-surface-muted)] font-semibold text-[var(--brand-primary-ink)]'
                      : 'border-transparent text-[var(--text-secondary)] hover:border-[var(--border-hairline)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]'
                  }`}
                  style={{ borderRadius: 'var(--radius-button)' }}
                >
                  <span className="truncate">{TEMPLATE_LABELS[tpl.template] || tpl.template}</span>
                </button>
              );
            })}
          </div>

          {/* Preview surface */}
          <div className="space-y-3 lg:col-span-9">
            {activeTemplate && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3.5 py-2.5 text-xs" style={{ borderRadius: 'var(--radius-card)' }}>
                  <div className="min-w-0">
                    <span className="font-semibold text-[var(--text-secondary)]">Subject: </span>
                    <span className="font-semibold text-[var(--text-primary)]">{activeTemplate.subject}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void copyToClipboard(activeTemplate.subject).then((ok) => {
                        if (ok) onNotify('Copied email subject line.');
                      });
                    }}
                    className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-[var(--brand-primary-ink)] hover:underline"
                  >
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    <span>Copy Subject</span>
                  </button>
                </div>

                {viewMode === 'html' ? (
                  <div className="flex justify-center overflow-x-auto border border-[var(--border-hairline)] bg-slate-100 p-3" style={{ borderRadius: 'var(--radius-card)' }}>
                    <iframe
                      title={`Preview of ${TEMPLATE_LABELS[activeTemplate.template] || activeTemplate.template}`}
                      sandbox=""
                      srcDoc={activeTemplate.html}
                      className="h-[440px] border border-slate-200 bg-white transition-all"
                      style={{ width: previewWidth === 'mobile' ? '375px' : '100%' }}
                    />
                  </div>
                ) : (
                  <pre
                    className="max-h-[440px] overflow-auto whitespace-pre-wrap border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-4 font-mono text-xs leading-relaxed text-[var(--text-primary)]"
                    style={{ borderRadius: 'var(--radius-card)' }}
                  >
                    {activeTemplate.text}
                  </pre>
                )}

                <form onSubmit={handleSendTestEmail} className="flex flex-wrap items-end gap-2 border-t border-[var(--border-hairline)] pt-3">
                  <div className="min-w-[220px] flex-1">
                    <label htmlFor="diag-test-email" className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                      Send test preview {isDemoMode ? '(Disabled in read-only demo)' : `via ${provider}`}
                    </label>
                    <input
                      id="diag-test-email"
                      type="email"
                      value={testRecipient}
                      disabled={isDemoMode}
                      onChange={(e) => setTestRecipient(e.target.value)}
                      placeholder="you@yourdomain.com"
                      className="mt-1 h-9 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs text-[var(--text-primary)] disabled:opacity-60"
                      style={{ borderRadius: 'var(--radius-button)' }}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isDemoMode || sendingTest}
                    className="inline-flex h-9 items-center gap-1.5 px-4 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-55"
                    style={{
                      backgroundColor: 'var(--brand-primary)',
                      color: 'var(--on-primary)',
                      borderRadius: 'var(--radius-button)',
                    }}
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{sendingTest ? 'Sending...' : 'Send Test Email'}</span>
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </section>

      {/* SECTION 2: Webhook Test Simulator */}
      <section
        aria-labelledby="diag-webhooks-heading"
        className="border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6"
        style={{ borderRadius: 'var(--radius-card)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-4">
          <div className="flex items-center gap-2">
            <Webhook className="h-4 w-4 text-[var(--brand-primary-ink)]" aria-hidden="true" />
            <h3 id="diag-webhooks-heading" className="font-display text-base font-bold text-[var(--text-primary)]">
              Webhook Test Simulator (Dry-Run)
            </h3>
          </div>
          <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
            Endpoint: <code className="font-mono-num text-[var(--text-primary)]">POST /api/payments/webhook/stripe</code>
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-5">
            <label htmlFor="diag-wh-scenario" className="block text-xs font-semibold text-[var(--text-primary)]">
              Scenario
            </label>
            <select
              id="diag-wh-scenario"
              value={selectedScenario}
              onChange={(e) => setSelectedScenario(e.target.value)}
              className="mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs font-medium text-[var(--text-primary)]"
              style={{ borderRadius: 'var(--radius-button)' }}
            >
              {scenarios.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  {sc.label} ({sc.eventType})
                </option>
              ))}
            </select>
            {activeScenario && (
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">{activeScenario.description}</p>
            )}
          </div>

          <div className="md:col-span-4">
            <label htmlFor="diag-wh-order" className="block text-xs font-semibold text-[var(--text-primary)]">
              Target Order (Read-Only Reference)
            </label>
            {sampleOrderOptions.length > 0 ? (
              <select
                id="diag-wh-order"
                value={selectedOrderNumber}
                onChange={(e) => setSelectedOrderNumber(e.target.value)}
                className="font-mono-num mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs font-medium text-[var(--text-primary)]"
                style={{ borderRadius: 'var(--radius-button)' }}
              >
                {sampleOrderOptions.map((num) => (
                  <option key={num} value={num}>
                    {num}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id="diag-wh-order"
                type="text"
                value={selectedOrderNumber}
                onChange={(e) => setSelectedOrderNumber(e.target.value)}
                placeholder="SB-2026-1001"
                className="font-mono-num mt-1 h-10 w-full border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-3 text-xs text-[var(--text-primary)]"
                style={{ borderRadius: 'var(--radius-button)' }}
              />
            )}
          </div>

          <div className="md:col-span-3 md:pt-[20px]">
            <button
              type="button"
              disabled={simulating}
              onClick={() => void handleRunSimulation()}
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 px-4 text-xs font-semibold disabled:opacity-60"
              style={{
                backgroundColor: 'var(--brand-primary)',
                color: 'var(--on-primary)',
                borderRadius: 'var(--radius-button)',
              }}
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{simulating ? 'Simulating...' : 'Run Dry-Run Simulation'}</span>
            </button>
          </div>
        </div>

        {simulation && (
          <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[var(--border-hairline)] pt-5 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--text-primary)]">
                  Simulated Transition for <span className="font-mono-num">{simulation.orderNumber}</span>
                </span>
                <span className="font-mono-num border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] px-2 py-0.5 text-[10px] font-semibold uppercase text-[var(--status-success-ink)]" style={{ borderRadius: 'var(--radius-badge)' }}>
                  Dry Run · No DB Changes
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-3 text-xs" style={{ borderRadius: 'var(--radius-card)' }}>
                  <p className="text-[11px] font-semibold text-[var(--text-secondary)]">Payment Status</p>
                  <p className="font-mono-num mt-1 font-bold text-[var(--text-primary)]">
                    {simulation.currentPaymentStatus} &rarr; {simulation.nextPaymentStatus}
                  </p>
                </div>
                <div className="border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-3 text-xs" style={{ borderRadius: 'var(--radius-card)' }}>
                  <p className="text-[11px] font-semibold text-[var(--text-secondary)]">Fulfillment Status</p>
                  <p className="font-mono-num mt-1 font-bold text-[var(--text-primary)]">
                    {simulation.currentFulfillmentStatus} &rarr; {simulation.nextFulfillmentStatus}
                  </p>
                </div>
              </div>

              <ol className="space-y-2">
                {simulation.steps.map((step, i) => (
                  <li
                    key={`${step.label}-${i}`}
                    className="flex items-start gap-2.5 border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-3 text-xs"
                    style={{ borderRadius: 'var(--radius-card)' }}
                  >
                    {step.status === 'pass' ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-success-ink)]" aria-hidden="true" />
                    ) : step.status === 'warn' ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-warning-ink)]" aria-hidden="true" />
                    ) : (
                      <SkipForward className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-secondary)]" aria-hidden="true" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-[var(--text-primary)]">{step.label}</p>
                      <p className="mt-0.5 text-[var(--text-secondary)]">{step.detail}</p>
                    </div>
                  </li>
                ))}
              </ol>

              <div className="text-xs text-[var(--text-secondary)] space-y-1">
                <p><strong className="text-[var(--text-primary)]">Stock Action:</strong> {simulation.stockAction}</p>
                <p><strong className="text-[var(--text-primary)]">Referral Action:</strong> {simulation.referralAction}</p>
                <p>
                  <strong className="text-[var(--text-primary)]">Emails Triggered:</strong>{' '}
                  {simulation.emailsTriggered.length > 0 ? simulation.emailsTriggered.join(', ') : 'None'}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2 lg:col-span-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--text-primary)]">Sample Event Payload</span>
                <button
                  type="button"
                  onClick={() => void handleCopyPayload()}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--brand-primary-ink)] hover:underline"
                >
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  <span>Copy JSON</span>
                </button>
              </div>
              <pre
                className="max-h-[340px] overflow-auto border border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] p-3 font-mono text-[11px] leading-relaxed text-[var(--text-primary)]"
                style={{ borderRadius: 'var(--radius-card)' }}
              >
                {JSON.stringify(simulation.samplePayload, null, 2)}
              </pre>
            </div>
          </div>
        )}

        {/* Recent webhook log table */}
        <div className="mt-6 border-t border-[var(--border-hairline)] pt-5">
          <h4 className="text-xs font-bold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
            Recent Webhook Events {isDemoMode ? '(Sample Preview)' : ''}
          </h4>
          {webhookLogs.length === 0 ? (
            <p className="mt-2 text-xs text-[var(--text-secondary)]">
              No webhook events recorded yet. Events appear automatically once Stripe posts to <code className="font-mono-num">/api/payments/webhook/stripe</code>.
            </p>
          ) : (
            <div className="mt-2 overflow-x-auto border border-[var(--border-hairline)]" style={{ borderRadius: 'var(--radius-card)' }}>
              <table className="w-full min-w-[540px] text-left text-xs">
                <thead className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-muted)] text-[11px] font-semibold text-[var(--text-secondary)]">
                  <tr>
                    <th className="px-3 py-2">Event ID</th>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2">Order</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {webhookLogs.map((ev) => (
                    <tr key={ev.eventId}>
                      <td className="font-mono-num px-3 py-2 text-[var(--text-primary)]">{ev.eventId}</td>
                      <td className="font-mono-num px-3 py-2 text-[var(--text-secondary)]">{ev.eventType}</td>
                      <td className="font-mono-num px-3 py-2 text-[var(--text-primary)]">{ev.orderNumber || '—'}</td>
                      <td className="px-3 py-2">
                        <span className="font-semibold capitalize text-[var(--text-primary)]">{ev.status}</span>
                      </td>
                      <td className="font-mono-num px-3 py-2 text-[var(--text-secondary)]">
                        {ev.processedAt || ev.updatedAt
                          ? new Date(ev.processedAt || ev.updatedAt!).toLocaleString()
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
