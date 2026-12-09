import { defineConfig, type Plugin } from 'vitest/config';

// What the built page may load: its own files only (no outside site), pictures made in the page (data:, blob:).
// 'unsafe-inline' styles: the page's <style> and the style="" set by the UI. Not in dev (Vite's live reload needs more).
// frame-ancestors cannot go in a <meta>: it is sent by www/medieval/.htaccess (deploy/htaccess).
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
  + "media-src 'self' blob:; connect-src 'self' data: blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'none'";
const csp = (): Plugin => ({
  name: 'csp',
  apply: 'build',
  transformIndexHtml: (html) => html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
});

// Relative base: the game is served from a sub-folder (axel-renard.fr/medieval/).
export default defineConfig({
  base: './',
  plugins: [csp()],
  test: { environment: 'node' },
});
