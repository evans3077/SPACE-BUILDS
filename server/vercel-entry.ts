import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Express } from 'express';
import { createApiApp } from './app';
import { EnvironmentConfigError } from './env';
import {
  buildHealthPayload,
  inferPaymentHealthOnError,
  inferSafeAppMode,
  renderMaintenanceHtml,
} from './httpMaintenance';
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

function getRequestPath(req: IncomingMessage): string {
  return (req.url || '/').split('?')[0];
}

function wantsHtmlResponse(req: IncomingMessage): boolean {
  const url = getRequestPath(req);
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

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const app = await getInitializedApp();
    app(req as Parameters<Express>[0], res as Parameters<Express>[1]);
  } catch (err) {
    // Log full initialization diagnostics to server logs only
    console.error('[SpaceBuilds:vercel] Initialization error:', err);
    if (res.headersSent) return;

    const mode = inferSafeAppMode();
    const isConfigError = err instanceof EnvironmentConfigError;
    const reqPath = getRequestPath(req);

    res.statusCode = 503;

    if (reqPath === '/api/health') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify(
          buildHealthPayload({
            mode,
            database: 'error',
            payments: inferPaymentHealthOnError(),
            ready: false,
          })
        )
      );
      return;
    }

    if (wantsHtmlResponse(req)) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(
        renderMaintenanceHtml({
          mode,
          ...(isConfigError && mode !== 'production'
            ? {
                title: 'Storefront setup incomplete',
                subtitle:
                  'Required environment configuration is missing or invalid. Check the server logs for full details, update your project environment variables, and redeploy.',
              }
            : {}),
        })
      );
      return;
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(
      JSON.stringify({
        error:
          isConfigError && mode !== 'production'
            ? 'Storefront environment configuration is incomplete. Check server logs for details.'
            : 'Storefront is temporarily unavailable. Please try again shortly.',
      })
    );
  }
}
