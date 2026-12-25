// Build a real double-clickable copy: classic inline JS + inline CSS + data-URI fonts.
// The hosted dist remains lazy and small at first byte; this extra file is for local use.
import { build } from 'vite';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputFile = path.join(root, '打开词间.html');
const result = await build({
  configFile: false,
  root,
  base: './',
  logLevel: 'warn',
  publicDir: false,
  build: {
    write: false,
    target: 'es2020',
    cssCodeSplit: false,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    lib: { entry: path.join(root, 'src/main.js'), name: 'CijianReader', formats: ['iife'], fileName: () => 'cijian.js', cssFileName: 'cijian' },
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
const outputs = (Array.isArray(result) ? result : [result]).flatMap((r) => r.output ?? [r]);
const js = outputs.find((x) => x.type === 'chunk');
if (!js) throw new Error('Standalone build produced no script');
let css = outputs.find((x) => x.type === 'asset' && x.fileName.endsWith('.css'))?.source ?? '';
if (css instanceof Uint8Array) css = Buffer.from(css).toString('utf8');
const embedded = new Map();
for (const asset of outputs) if (asset.type === 'asset' && asset.fileName !== 'cijian.css') embedded.set(path.basename(asset.fileName), asset.source);
// Vite usually inlines small fonts already. If a future version emits them as
// files, embed them here too so opening the page never depends on a web server.
const fontUrls = [...String(css).matchAll(/url\((['"]?)[^)'"]+\.woff2\1\)/g)];
for (const match of fontUrls) {
  const name = path.basename(match[0].slice(4, -1));
  const bytes = embedded.get(name) ?? await readFile(path.join(root, 'public/fonts', name));
  // Font files are already compressed; base64 adds ~33%, only ~40 KB here.
  css = css.replace(match[0], `url("data:font/woff2;base64,${Buffer.from(bytes).toString('base64')}")`);
}
if (/url\((['"]?)\.\/fonts\/[^)'"]+\.woff2\1\)/.test(css)) throw new Error('Standalone stylesheet still references an external font');
const relations = JSON.parse(await readFile(path.join(root, 'public/lexicon/relations.json'), 'utf8'));
const favicon = await readFile(path.join(root, 'public/favicon.svg'));
const json = JSON.stringify(relations).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const safeJs = js.code.replace(/<\/script/gi, '<\\/script');
const html = [
  '<!doctype html>',
  '<html lang="zh-CN">',
  '<head>',
  '  <meta charset="UTF-8" />',
  '  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />',
  '  <meta name="theme-color" content="#f6f3eb" />',
  `  <link rel="icon" href="data:image/svg+xml;base64,${favicon.toString('base64')}" type="image/svg+xml" />`,
  '  <meta name="description" content="词间：粘贴英语文章，点词看释义，切换视图看清句子成分。为移动阅读而生。单文件本地版，可直接双击打开。" />',
  '  <title>词间 · 把一篇英语读透</title>',
  `  <style>${String(css).replace(/<\/style/gi, '<\\/style')}</style>`,
  '</head>',
  '<body>',
  '  <div id="app"></div>',
  '  <noscript>词间需要启用 JavaScript 来解析文章。</noscript>',
  `  <script>window.__CIJIAN_RELATIONS__=${json};</script>`,
  `  <script>${safeJs}</script>`,
  '</body>',
  '</html>',
  '',
].join('\n');
await writeFile(outputFile, html, 'utf8');
console.log(`单文件版本已生成：${path.basename(outputFile)} · ${(Buffer.byteLength(html) / 1e6).toFixed(2)} MB · 无外链脚本 / 样式 / 字体`);
