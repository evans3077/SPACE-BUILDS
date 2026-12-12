import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

const ROOT_DIR = process.cwd();
const SEED_JSON_PATH = path.resolve(
  ROOT_DIR,
  'public/assets/aistudio/space_builds_test_catalogs_space_builds_test_catalog_981b43a5.json'
);
const SEED_TS_PATH = path.resolve(ROOT_DIR, 'server/seedCatalog.ts');
const VERCEL_ENTRY_PATH = path.resolve(ROOT_DIR, 'server/vercel-entry.ts');
const VERCEL_OUT_PATH = path.resolve(ROOT_DIR, 'api/index.mjs');
const DIST_HTML_PATH = path.resolve(ROOT_DIR, 'dist/index.html');
const API_TEMPLATE_PATH = path.resolve(ROOT_DIR, 'api/ssr-template.html');

async function main() {
  if (fs.existsSync(SEED_JSON_PATH)) {
    const raw = fs.readFileSync(SEED_JSON_PATH, 'utf-8');
    const parsed = JSON.parse(raw);
    const tsContent = [
      '// Auto-generated from public/assets/aistudio/space_builds_test_catalogs_space_builds_test_catalog_981b43a5.json',
      `export const SEED_CATALOG = ${JSON.stringify(parsed, null, 2)};`,
      '',
    ].join('\n');

    const prev = fs.existsSync(SEED_TS_PATH) ? fs.readFileSync(SEED_TS_PATH, 'utf-8') : '';
    if (prev !== tsContent) {
      fs.writeFileSync(SEED_TS_PATH, tsContent, 'utf-8');
    }
  }

  fs.mkdirSync(path.dirname(VERCEL_OUT_PATH), { recursive: true });

  if (fs.existsSync(DIST_HTML_PATH)) {
    let html = fs.readFileSync(DIST_HTML_PATH, 'utf-8');
    const distRoot = path.dirname(DIST_HTML_PATH);
    const inlinedCssParts = [];

    html = html.replace(/<link\b[^>]*>\s*/gi, (fullMatch) => {
      if (!/\brel=["']stylesheet["']/i.test(fullMatch)) {
        return fullMatch;
      }
      const hrefMatch = fullMatch.match(/\bhref=["'](\/?assets\/[^"']+\.css)["']/i);
      if (!hrefMatch) {
        return fullMatch;
      }
      const relativeAsset = hrefMatch[1].replace(/^\/+/, '');
      const resolvedCssPath = path.resolve(distRoot, relativeAsset);
      if (!resolvedCssPath.startsWith(distRoot) || !fs.existsSync(resolvedCssPath)) {
        return fullMatch;
      }
      const cssText = fs
        .readFileSync(resolvedCssPath, 'utf-8')
        .replace(/<\/style>/gi, '<\\/style>');
      inlinedCssParts.push(cssText);
      return '';
    });

    if (inlinedCssParts.length > 0) {
      const styleBlock = `<style id="sb-bundled-css">${inlinedCssParts.join('\n')}</style>\n    `;
      if (html.includes('<!--SSR_HEAD-->')) {
        html = html.replace('<!--SSR_HEAD-->', `${styleBlock}<!--SSR_HEAD-->`);
      } else if (html.includes('</head>')) {
        html = html.replace('</head>', `${styleBlock}</head>`);
      } else {
        html = `${styleBlock}${html}`;
      }
      fs.writeFileSync(DIST_HTML_PATH, html, 'utf-8');
    }

    fs.copyFileSync(DIST_HTML_PATH, API_TEMPLATE_PATH);
  }

  await build({
    entryPoints: [VERCEL_ENTRY_PATH],
    outfile: VERCEL_OUT_PATH,
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    packages: 'external',
    sourcemap: false,
    logLevel: 'info',
  });
}

main().catch((err) => {
  console.error('Failed to build Vercel serverless bundle:', err);
  process.exit(1);
});
