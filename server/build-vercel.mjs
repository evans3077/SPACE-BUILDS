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
