import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createApiApp } from './server/app';
import { EnvironmentConfigError, validateEnvConfig } from './server/env';
import { applySsrHeadToHtml } from './server/seo';
import { getDb, initStoreRepository } from './server/store';

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';

async function startServer(): Promise<void> {
  validateEnvConfig();
  await initStoreRepository();

  const app = createApiApp();
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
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
        const html = applySsrHeadToHtml(template, req, db);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(html);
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
      res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(applySsrHeadToHtml(template, req, db));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Space Builds server running at http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  if (err instanceof EnvironmentConfigError) {
    console.error(err.message);
  } else {
    console.error('Failed to start Space Builds server:', err);
  }
  process.exit(1);
});
