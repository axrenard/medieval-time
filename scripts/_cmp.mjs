import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { readFileSync } from 'node:fs';
const [dir, tag, zoom = '1.4'] = process.argv.slice(2);
const save = readFileSync('C:/Users/renar/AppData/Local/Temp/claude/04f3276f450d98d8/7f649b49-a331-5edc-8af4-37b67e813ba3/scratchpad/save4.json', 'utf8');
const server = await preview({ build: { outDir: dir }, preview: { port: 4175, strictPort: true }, logLevel: 'silent' });
const browser = await chromium.launch({ channel: 'msedge' });
const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 });
await ctx.addInitScript((s) => { try { localStorage.setItem('medieval-time/save', s); } catch {} }, save);
const page = await ctx.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://localhost:4175/?debug&zoom=' + zoom);
await page.waitForFunction(() => window.__mt);
await page.waitForTimeout(500);
for (const [name, frac] of [['jour', 12], ['nuit', 26]]) {
  await page.evaluate((f) => { const s = window.__mt.state(); s.tick = s.tick - (s.tick % 30) + f; window.__mt.setSpeed(0); }, frac);
  await page.waitForTimeout(700);
  await page.screenshot({ path: 'C:/Users/renar/AppData/Local/Temp/claude/04f3276f450d98d8/7f649b49-a331-5edc-8af4-37b67e813ba3/scratchpad/cmp-' + tag + '-' + name + '.png' });
}
console.log(tag, errors);
await browser.close(); await server.close();
