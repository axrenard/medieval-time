// Draws the web app's icons (public/) from the favicon of index.html, in Edge: 192 and 512 px, a maskable one (the icon
// within the safe zone on a full background, for Android's shapes) and the one an iPhone puts on its home screen (180 px, opaque).
// Usage (in site/): node scripts/icons.mjs
import { readFileSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const html = readFileSync('index.html', 'utf8');
const uri = html.match(/<link rel="icon" href="([^"]+)"/)[1];
const BG = '#f1e4c3';
const icons = [
  { file: 'icon-192.png', size: 192, k: 1, bg: null },
  { file: 'icon-512.png', size: 512, k: 1, bg: null },
  { file: 'icon-maskable-512.png', size: 512, k: 0.72, bg: BG },
  { file: 'apple-touch-icon.png', size: 180, k: 0.86, bg: BG },
];
mkdirSync('public', { recursive: true });
const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const { file, size, k, bg } of icons) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:${bg ?? 'transparent'}"><div style="width:${size}px;height:${size}px;display:grid;place-items:center">
    <img src="${uri}" style="width:${size * k}px;height:${size * k}px"></div></body></html>`);
  await page.waitForTimeout(100);
  await page.screenshot({ path: `public/${file}`, omitBackground: !bg });
  console.log(`public/${file}`);
}
await browser.close();
