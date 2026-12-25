import { defineConfig } from 'vite';

// Share previews use an absolute image URL when the deploy origin is known.
// SITE_URL is intentionally optional; the app itself stays portable without it.
function socialImageOrigin() {
  const origin = (process.env.SITE_URL || '').replace(/\/+$/, '');
  return origin ? origin + '/' : '';
}

export default defineConfig({
  base: './',
  plugins: [{
    name: 'social-image-origin',
    transformIndexHtml(html) { return html.replaceAll('__SITE_ORIGIN__', socialImageOrigin()); },
  }],
  server: { host: '0.0.0.0', port: 5173 },
  build: { target: 'es2020', cssCodeSplit: false, chunkSizeWarningLimit: 2500 },
});
