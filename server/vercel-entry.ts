import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Express } from 'express';
import { createApiApp } from './app';
import { EnvironmentConfigError } from './env';
import { escapeHtml } from './security';
import { initStoreRepository } from './store';

let cachedApp: Express | null = null;
let initPromise: Promise<Express> | null = null;

async function getInitializedApp(): Promise<Express> {
  if (cachedApp) return cachedApp;
  if (!initPromise) {
    initPromise = (async () => {
      await initStoreRepository();
      cachedApp = createApiApp({ enableSsrHtml: true });
      return cachedApp;
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

function sanitizeRuntimeError(err: unknown): string {
  const msg = err instanceof Error ? err.message : 'Unexpected server initialization error.';
  return msg.replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, 'postgresql://***');
}

function wantsHtmlResponse(req: IncomingMessage): boolean {
  const url = (req.url || '/').split('?')[0];
  if (
    url.startsWith('/api/') ||
    url === '/sitemap.xml' ||
    url === '/robots.txt' ||
    url === '/llms.txt' ||
    url === '/.well-known/ard.json'
  ) {
    return false;
  }
  const accept = String(req.headers.accept || '');
  return accept.includes('text/html') || !accept.includes('application/json');
}

function renderConfigErrorHtml(missingVars: string[], title: string, subtitle: string): string {
  const items = missingVars
    .map((item) => `<li style="margin:8px 0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13px;">${escapeHtml(item)}</li>`)
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;background:#090d16;color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:24px;">
  <main style="max-width:640px;width:100%;background:#111827;border:1px solid #263248;border-radius:12px;padding:28px;box-sizing:border-box;">
    <p style="margin:0 0 8px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#38bdf8;font-weight:700;">Deployment Setup Required</p>
    <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;">${escapeHtml(title)}</h1>
    <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#cbd5e1;">${escapeHtml(subtitle)}</p>
    ${items ? `<ul style="margin:0 0 20px;padding:16px 20px 16px 34px;background:#0b1120;border:1px solid #1e293b;border-radius:8px;color:#fda4af;">${items}</ul>` : ''}
    <div style="font-size:13px;line-height:1.6;color:#94a3b8;border-top:1px solid #1e293b;padding-top:16px;">
      <p style="margin:0 0 8px;"><strong style="color:#f8fafc;">How to fix in Vercel:</strong> Open Project Settings &rarr; Environment Variables, add the variables above (or set <code style="color:#e2e8f0;">ALLOW_EPHEMERAL_DEMO_DB=true</code> for a non-persistent preview demo), then redeploy.</p>
    </div>
  </main>
</body>
</html>`;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const app = await getInitializedApp();
    app(req as Parameters<Express>[0], res as Parameters<Express>[1]);
  } catch (err) {
    console.error('Vercel API handler error:', err);
    if (!res.headersSent) {
      res.statusCode = 503;

      if (err instanceof EnvironmentConfigError) {
        if (wantsHtmlResponse(req)) {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(
            renderConfigErrorHtml(
              err.missingVars,
              'Production environment variables required',
              'This deployment intentionally failed closed because required production security and persistence environment variables are missing or invalid:'
            )
          );
          return;
        }

        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(
          JSON.stringify({
            error: 'Production environment configuration is incomplete.',
            missingOrInvalid: err.missingVars,
            guide:
              'Configure these environment variables in your Vercel Project Settings (or set ALLOW_EPHEMERAL_DEMO_DB=true with a 32+ char SESSION_SECRET for preview demos) and redeploy.',
          })
        );
        return;
      }

      const safeReason = sanitizeRuntimeError(err);
      if (wantsHtmlResponse(req)) {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(
          renderConfigErrorHtml(
            [safeReason],
            'Storefront initialization error',
            'The storefront server could not finish initializing its configured storage or runtime services:'
          )
        );
        return;
      }

      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          error: 'Storefront API initialization failed.',
          reason: safeReason,
        })
      );
    }
  }
}
