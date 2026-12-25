// Verify the built static directory works from a nested GH Pages-style URL.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const root = 'dist';
const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json', '.woff2':'font/woff2', '.svg':'image/svg+xml' };
const requests = [];
const server = http.createServer(async (req, res) => {
  const route = decodeURIComponent(new URL(req.url, 'http://local').pathname);
  requests.push(route);
  if (!route.startsWith('/dsh-english/')) { res.writeHead(404); res.end(); return; }
  let rel = route.slice('/dsh-english/'.length) || 'index.html';
  if (rel.startsWith('assets/') || rel === 'favicon.svg') { rel = rel.startsWith('assets/') ? rel : 'favicon.svg'; } else rel = 'index.html';
  try { const buf = await readFile(join(root, normalize(rel))); res.writeHead(200, { 'content-type':mime[extname(rel)] || 'application/octet-stream' }); res.end(buf); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const browser = await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true });
try {
  const page = await browser.newPage({ viewport:{ width:390, height:844 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const res = await page.goto(`http://127.0.0.1:${port}/dsh-english/?v=smoke`, { waitUntil:'networkidle' });
  assert.equal(res.status(), 200);
  await page.locator('[data-action="sample"]').click();
  await page.waitForSelector('.reading-body');
  await page.waitForFunction(() => document.fonts.status === 'loaded');
  assert.deepEqual(errors, []);
  console.log('nested-path requests:', [...new Set(requests)]);
  console.log('nested-path render: OK');
} finally { await browser.close(); server.close(); }
