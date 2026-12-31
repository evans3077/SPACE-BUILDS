import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createApiApp } from './server/app';
import { EnvironmentConfigError, validateEnvConfig } from './server/env';
import {
  buildHealthPayload,
  inferPaymentHealthOnError,
  inferSafeAppMode,
  renderMaintenanceHtml,
} from './server/httpMaintenance';
import { applySsrHeadToHtmlWithStatus } from './server/seo';
import { getDb, initStoreRepository } from './server/store';

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';

function startMaintenanceFallbackServer(mode: ReturnType<typeof inferSafeAppMode>): void {
  const fallbackApp = express();
  fallbackApp.get('/api/health', (_req, res) => {
    const payload = buildHealthPayload({
      mode,
      database: 'error',
      payments: inferPaymentHealthOnError(),
      ready: false,
    });
    res.status(503).json(payload);
  });
  fallbackApp.use('/api/{*splat}', (_req, res) => {
    res.status(503).json({
      error: 'Storefront is temporarily unavailable. Please try again shortly.',
    });
  });
  fallbackApp.use('/{*splat}', (_req, res) => {
    res
      .status(503)
      .set({ 'Content-Type': 'text/html; charset=utf-8' })
      .end(renderMaintenanceHtml({ mode }));
  });
  fallbackApp.listen(PORT, HOST, () => {
    console.error(
      `Space Builds maintenance fallback listening at http://${HOST}:${PORT} (mode=${mode})`
    );
  });
}

async function startServer(): Promise<void> {
  const env = validateEnvConfig();
  await initStoreRepository();

  const app = createApiApp();
  const useProdAssets = process.env.NODE_ENV === 'production';

  if (!useProdAssets) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.use('/{*splat}', async (req, res, next) => {
      if (req.originalUrl.startsWith('/api/')) {
        next();
        return;
      }
      try {
        const db = getDb();
        let template = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf-8');
        template = await vite.transformIndexHtml(req.originalUrl, template);
        const { html, status } = applySsrHeadToHtmlWithStatus(template, req, db);
        res.status(status).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(html);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { index: false }));
    app.use('/{*splat}', (req, res, next) => {
      if (req.originalUrl.startsWith('/api/')) {
        next();
        return;
      }
      const db = getDb();
      const template = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8');
      const { html, status } = applySsrHeadToHtmlWithStatus(template, req, db);
      res.status(status).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(html);
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(
      `Space Builds server running at http://${HOST}:${PORT} (mode=${env.appMode}, storage=${env.storageAdapter}, payments=${env.paymentProvider})`
    );
  });
}

startServer().catch((err) => {
  if (err instanceof EnvironmentConfigError) {
    // Fail fast on explicit invalid configuration so deployment pipelines catch misconfiguration immediately
    console.error('[SpaceBuilds:startup] Configuration validation failed:\n' + err.message);
    process.exit(1);
  }
  // Log detailed DB/runtime diagnostics server-side only; serve safe branded maintenance page to visitors
  console.error('[SpaceBuilds:startup] Initialization failed (serving maintenance fallback):', err);
  startMaintenanceFallbackServer(inferSafeAppMode());
});
