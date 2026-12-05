import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';

const PORT = 3000;
const HOST = '0.0.0.0';
const ROOT_DIR = process.cwd();

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function getMarkdownFiles() {
  const entries = await fs.readdir(ROOT_DIR, { withFileTypes: true });
  const mdFiles = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .map((entry) => entry.name)
    .sort();

  const docs = await Promise.all(
    mdFiles.map(async (name) => {
      const content = await fs.readFile(path.join(ROOT_DIR, name), 'utf-8');
      return { name, content };
    })
  );

  return docs;
}

const server = http.createServer(async (req, res) => {
  try {
    const docs = await getMarkdownFiles();
    const sections = docs
      .map(
        (doc) => `
      <section style="margin-bottom: 24px; padding: 16px; border: 1px solid #e5e7eb; border-radius: 8px; background: #ffffff;">
        <h2 style="margin: 0 0 12px 0; font-size: 16px; font-weight: 600; color: #111827;">${escapeHtml(doc.name)}</h2>
        <pre style="margin: 0; white-space: pre-wrap; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 13px; line-height: 1.5; color: #374151;">${escapeHtml(doc.content)}</pre>
      </section>`
      )
      .join('\n');

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>SPACE-BUILDS — Markdown Workspace</title>
</head>
<body style="margin: 0; padding: 32px 20px; font-family: system-ui, -apple-system, sans-serif; background: #f9fafb; color: #111827;">
  <main style="max-width: 800px; margin: 0 auto;">
    <h1 style="margin: 0 0 8px 0; font-size: 24px; font-weight: 700;">SPACE-BUILDS</h1>
    <p style="margin: 0 0 24px 0; font-size: 14px; color: #6b7280;">Brainstorming &amp; Markdown documentation workspace</p>
    ${sections || '<p style="color: #6b7280;">No Markdown files found.</p>'}
  </main>
</body>
</html>`;

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Internal Server Error');
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Server listening on http://${HOST}:${PORT}`);
});
