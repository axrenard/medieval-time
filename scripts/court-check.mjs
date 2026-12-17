// End-to-end check of the court of kings in Edge: two friends, two browsers, the PHP server beside.
// Usage: npm run build && node scripts/court-check.mjs [screenshotDir]   (screenshots: check-out/court by default)
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const outDir = resolve(process.argv[2] ?? 'check-out/court');
mkdirSync(outDir, { recursive: true });
const failures = [];
const check = (ok, what) => { console.log(`${ok ? 'OK  ' : 'FAIL'} ${what}`); if (!ok) failures.push(what); };

// the court's server: a session closes every 20 s here (Sunday 20:00 online)
const data = mkdtempSync(join(tmpdir(), 'mt-court-'));
const php = spawn('php', ['-S', '127.0.0.1:8790', '-t', 'public'], { env: { ...process.env, MT_COURT_DATA: data, MT_COURT_WEEK: '20' }, stdio: 'ignore' });
const server = await preview({ preview: { port: 4174, strictPort: true }, logLevel: 'silent' });
const url = 'http://localhost:4174/?debug';
const browser = await chromium.launch({ channel: 'msedge' });

async function player(name) {
  const context = await browser.newContext({ viewport: { width: 1300, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url);
  await page.waitForSelector('[data-home]');
  await page.click('[data-slot="1"] [data-new]');
  await page.waitForSelector('#found-hamlet');
  await page.fill('#found-hamlet', name);
  if (name === 'Ostrevent') await page.screenshot({ path: join(outDir, 'fondation.png') });
  await page.click('[data-action=found]');
  await page.waitForFunction(() => window.__mt);
  // skip the tutorial, make a king of the chief, with goods to give
  await page.evaluate(() => {
    const s = window.__mt.state();
    s.tutorial.skipped = true;
    s.rank = 'kingdom';
    Object.assign(s.res, { gold: 1000, food: 400, wood: 300, stone: 200 });
    window.__mt.setSpeed(0);
  });
  return { page, errors };
}
const openTab = async (page, tab) => {
  if (!(await page.locator(`.panel:not([hidden]) [data-tab=${tab}]`).count())) await page.click('[data-panel=diplomacy]');
  await page.click(`[data-tab=${tab}]`);
  await page.waitForTimeout(300);
};
const st = (page, expr) => page.evaluate(`(() => { const s = window.__mt.state(); return ${expr}; })()`);
const sync = async (page) => { await openTab(page, 'court'); await page.click('[data-refresh]'); await page.waitForTimeout(1000); };

try {
  const a = await player('Ostrevent'), b = await player('Valmoré');
  // A founds the court, B joins with its code
  await openTab(a.page, 'court');
  await a.page.click('[data-court-create]');
  await a.page.waitForSelector('[data-court-shown]');
  const code = (await a.page.textContent('[data-court-shown]')).trim();
  check(/^[A-Z2-9]{6}$/.test(code), `code de cour donné (${code})`);
  await openTab(b.page, 'court');
  await b.page.fill('[data-court-code]', code);
  await b.page.click('[data-court-join]');
  await b.page.waitForSelector('[data-court-shown]');
  await sync(a.page);
  check(await a.page.locator('[data-king]').count() === 2, 'les deux rois à la cour');

  // A sends a gift of wood to B
  const bPid = await st(b.page, 's.court.pid');
  await a.page.click(`[data-write="${bPid}"]`);
  // the cheat code typed in the letter
  const foodA = await st(a.page, 's.res.food');
  await a.page.fill('[data-composer] textarea', 'food100');
  await a.page.click('[data-send]');
  await a.page.waitForTimeout(300);
  check(await st(a.page, 's.res.food') === foodA + 100 && await a.page.locator('[data-composer]').count() === 1, 'food100 dans la lettre donne 100 de nourriture (rien n’est envoyé)');
  await a.page.selectOption('[data-composer] select', 'gift');
  await a.page.locator('[data-composer] select').nth(1).selectOption('wood');
  await a.page.locator('[data-composer] input[type=number]').first().fill('100');
  await a.page.fill('[data-composer] textarea', 'Pour vos charpentes.');
  await a.page.click('[data-send]');
  await a.page.waitForTimeout(1000);
  check(await st(a.page, 's.res.wood') === 200, 'le cadeau quitte les réserves');
  const woodB = await st(b.page, 's.res.wood');
  await sync(b.page);
  check(await st(b.page, 's.res.wood') === woodB + 90, 'le cadeau arrive, moins le péage');
  check((await b.page.textContent('.court')).includes('Pour vos charpentes.'), 'la lettre se lit');
  await b.page.screenshot({ path: join(outDir, 'cour.png') });

  // the council: B sends Ermengarde as ambassador, A proposes to abolish the tolls, both vote
  await openTab(b.page, 'council');
  await b.page.click('[data-envoy-send]');
  await b.page.waitForTimeout(800);
  check(await st(b.page, "s.away.some((v) => v.embassy)"), 'l’ambassadeur quitte le village');
  await openTab(a.page, 'council');
  await a.page.click('[data-envoy-send]');
  await a.page.waitForTimeout(800);
  await a.page.click('[data-propose-send]');
  await a.page.waitForTimeout(800);
  await a.page.click('[data-vote-yes]');
  await a.page.waitForTimeout(800);
  check(await a.page.getAttribute('[data-vote-yes]', 'aria-pressed') === 'true', 'le mandat « pour » est donné à l’ambassadeur');
  await a.page.screenshot({ path: join(outDir, 'conseil.png'), fullPage: true });
  // the session closes: the tolls are abolished for both
  await a.page.waitForTimeout(21000);
  await sync(a.page);
  await openTab(b.page, 'court');
  await sync(b.page);
  check(await st(a.page, "s.buffs.some((x) => x.id === 'court_tolls')"), 'péages abolis : bonus chez le proposant');
  check(await st(b.page, "s.buffs.some((x) => x.id === 'court_tolls')"), 'péages abolis : bonus aussi chez l’autre roi');

  // the league, the lineage, the arms
  await openTab(a.page, 'league');
  await a.page.click('[data-league-create]');
  await a.page.waitForTimeout(800);
  check((await a.page.textContent('[data-league]')).includes('Membres'), 'la ligue est fondée');
  await a.page.click('[data-panel=village]');
  await a.page.click('[data-tab="village:lineage"]');
  await a.page.waitForTimeout(300);
  await a.page.screenshot({ path: join(outDir, 'lignee.png') });

  await a.page.click('[data-panel=menu]');
  await a.page.click('[data-action=arms]');
  await a.page.waitForTimeout(300);
  await a.page.screenshot({ path: join(outDir, 'blason.png') });

  // a phone
  await a.page.setViewportSize({ width: 390, height: 844 });
  await openTab(a.page, 'court');
  await a.page.screenshot({ path: join(outDir, 'cour-telephone.png') });

  check(!a.errors.length && !b.errors.length, `aucune erreur dans la page ${JSON.stringify([...a.errors, ...b.errors].slice(0, 3))}`);
} catch (e) {
  failures.push(String(e));
  console.error(e);
} finally {
  await browser.close();
  await server.close();
  php.kill();
}
console.log(failures.length ? `${failures.length} échec(s)` : 'tout est bon');
process.exit(failures.length ? 1 : 0);
