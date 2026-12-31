import type express from 'express';
import { buildArdManifest, buildLlmsTxt, buildRobotsTxt, buildSitemapXml } from '../seo';
import { getDb } from '../store';

/**
 * Registers dynamic SEO, crawl, and machine-readable discovery routes:
 * - /sitemap.xml
 * - /robots.txt
 * - /llms.txt
 * - /.well-known/ard.json
 */
export function registerSeoRoutes(app: express.Express): void {
  app.get('/sitemap.xml', (req, res) => {
    const db = getDb();
    res.type('application/xml').send(buildSitemapXml(req, db));
  });

  app.get('/robots.txt', (req, res) => {
    res.type('text/plain').send(buildRobotsTxt(req));
  });

  app.get('/llms.txt', (req, res) => {
    const db = getDb();
    res
      .status(200)
      .set('Access-Control-Allow-Origin', '*')
      .set('Cache-Control', 'public, max-age=300')
      .type('text/plain; charset=utf-8')
      .send(buildLlmsTxt(req, db));
  });

  app.get('/.well-known/ard.json', (req, res) => {
    const db = getDb();
    res
      .status(200)
      .set('Access-Control-Allow-Origin', '*')
      .set('Cache-Control', 'public, max-age=300')
      .type('application/json; charset=utf-8')
      .send(JSON.stringify(buildArdManifest(req, db), null, 2));
  });
}
