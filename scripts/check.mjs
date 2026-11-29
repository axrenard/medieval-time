// End-to-end check of the built game in Edge (playwright-core, no browser download).
// Usage: npm run build && node scripts/check.mjs [screenshotDir]
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const outDir = process.argv[2] ?? '.';
const failures = [];
const check = (ok, what) => { console.log(`${ok ? 'OK  ' : 'FAIL'} ${what}`); if (!ok) failures.push(what); };

const server = await preview({ preview: { port: 4173, strictPort: true }, logLevel: 'silent' });
const url = 'http://localhost:4173/?debug';
const browser = await chromium.launch({ channel: 'msedge' });

try {
  // ---- desktop ----
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  await page.waitForFunction(() => window.__mt);
  await page.waitForTimeout(800);
  const mt = (expr, arg) => page.evaluate(expr, arg);

  check(await page.locator('canvas').count() === 1, 'une toile de jeu');
  check((await page.locator('.hud .date').textContent()).includes('Printemps'), 'la barre du haut affiche « Printemps »');

  // build a hut through the interface
  const wood = await mt(() => window.__mt.state().res.wood);
  await page.click('[data-panel=build]');
  await page.click('[data-building=hut]');
  const spot = await mt(() => window.__mt.findSpot('hut'));
  const pt = await mt(([x, y]) => window.__mt.tileToClient(x, y), [spot.x, spot.y]);
  await page.mouse.move(pt.x, pt.y);
  await page.mouse.click(pt.x, pt.y);
  await page.waitForTimeout(200);
  const after = await mt(() => window.__mt.state().res.wood);
  check(Math.abs(wood - after - 20) < 0.5, `poser une cabane coûte 20 bois (${wood} → ${after})`);
  check(await mt(() => window.__mt.state().buildings.filter((b) => b.type === 'hut').length) === 3, 'la cabane est sur la carte');

  // jobs
  await page.click('[data-panel=jobs]');
  await page.click('button[data-job=builder][data-delta="1"]');
  check(await mt(() => window.__mt.state().jobTargets.builder) === 1, 'Métiers : + bâtisseur donne une cible de 1');

  // speed x3
  await page.click('[aria-label="Vitesse ×3"]');
  const t0 = await mt(() => window.__mt.state().tick);
  await page.waitForTimeout(5000);
  const t1 = await mt(() => window.__mt.state().tick);
  check(t1 - t0 >= 10, `à ×3, le temps avance (${t1 - t0} pas en 5 s)`);
  await page.screenshot({ path: `${outDir}/check-desktop.png` });

  // save and reload
  await page.click('[data-panel=menu]');
  await page.click('[data-action=save]');
  const saved = await mt(() => window.__mt.state().tick);
  await page.reload();
  await page.waitForFunction(() => window.__mt);
  const reloaded = await mt(() => window.__mt.state().tick);
  check(reloaded >= saved, `la partie se recharge (pas ${saved} → ${reloaded})`);
  check(await mt(() => window.__mt.state().buildings.filter((b) => b.type === 'hut').length) === 3, 'la cabane est toujours là après rechargement');
  console.log(`info: ${Math.round(await mt(() => window.__mt.fps()))} images/s (indicatif, navigateur sans fenêtre)`);

  // new game really starts over (the old hamlet must not be saved again while leaving)
  await page.click('[data-panel=menu]');
  await page.click('[data-action=new]');
  await Promise.all([page.waitForNavigation(), page.click('.modal .btn.danger')]);
  await page.waitForFunction(() => window.__mt);
  const fresh = await mt(() => ({ huts: window.__mt.state().buildings.filter((b) => b.type === 'hut').length, tick: window.__mt.state().tick }));
  check(fresh.huts === 2 && fresh.tick < 60, `« Nouvelle partie » repart de zéro (${fresh.huts} cabanes, pas ${fresh.tick})`);
  check(errors.length === 0, `aucune erreur dans la console${errors.length ? ' : ' + errors.join(' | ') : ''}`);
  await context.close();

  // ---- phone ----
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const p2 = await phone.newPage();
  await p2.goto(url);
  await p2.waitForFunction(() => window.__mt);
  await p2.waitForTimeout(800);
  check(await p2.evaluate(() => document.documentElement.scrollWidth) <= 390, 'mobile : pas de défilement horizontal');
  const small = await p2.evaluate(() => [...document.querySelectorAll('#ui button')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 44).length);
  check(small === 0, `mobile : boutons assez grands (${small} trop petits)`);
  await p2.screenshot({ path: `${outDir}/check-phone.png` });
  await p2.click('[data-panel=jobs]');
  await p2.waitForTimeout(200);
  await p2.screenshot({ path: `${outDir}/check-phone-jobs.png` });
  await phone.close();
} finally {
  await browser.close();
  await new Promise((r) => server.httpServer.close(r));
}

if (failures.length) { console.error(`\n${failures.length} échec(s)`); process.exit(1); }
console.log('\nTout est bon.');
