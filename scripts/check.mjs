// End-to-end check of the built game in Edge (playwright-core, no browser download).
// Usage: npm run build && node scripts/check.mjs [screenshotDir]   (screenshots: check-out/ by default)
import { mkdirSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const outDir = resolve(process.argv[2] ?? 'check-out');
// never into the build: dist/ is what goes online
if ((outDir + sep).startsWith(resolve('dist') + sep)) throw new Error(`captures dans ${outDir} : refusé, dist/ part en ligne (dossier par défaut : check-out/)`);
mkdirSync(outDir, { recursive: true });
const failures = [];
const check = (ok, what) => { console.log(`${ok ? 'OK  ' : 'FAIL'} ${what}`); if (!ok) failures.push(what); };

const server = await preview({ preview: { port: 4173, strictPort: true }, logLevel: 'silent' });
const url = 'http://localhost:4173/?debug';
const browser = await chromium.launch({ channel: 'msedge' });

/** From the home page: a new game in slot n (confirming if the slot holds one), then the founding. */
async function found(page, name, slot = 1) {
  await page.waitForSelector('[data-home]');
  await page.click(`[data-slot="${slot}"] [data-new]`);
  if (await page.locator('.modal .btn.danger').count()) await page.click('.modal .btn.danger');
  await page.waitForSelector('#found-hamlet');
  await page.fill('#found-hamlet', name);
  await page.click('[data-action=found]');
  await page.waitForFunction(() => window.__mt);
  await page.waitForTimeout(500);
}

try {
  // ---- desktop ----
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  const mt = (expr, arg) => page.evaluate(expr, arg);
  const st = (expr) => page.evaluate(`(() => { const s = window.__mt.state(); return ${expr}; })()`);

  await page.goto(url);
  await page.waitForSelector('[data-home]');
  check(await page.locator('[data-home] .slot').count() === 3 && !(await page.locator('[data-continue]').count()), 'l’accueil montre 3 emplacements, sans « Continuer » la première fois');
  // the game can be installed as a web app: its manifest and icons, nothing else in the way (a test browser is a private window)
  const blocks = (await (await context.newCDPSession(page)).send('Page.getInstallabilityErrors')).installabilityErrors.map((e) => e.errorId).filter((id) => id !== 'in-incognito');
  check(blocks.length === 0, `le jeu peut s’installer comme une application (${blocks.join(', ') || 'manifeste et icônes'})`);
  await page.screenshot({ path: `${outDir}/check-home.png` });
  await page.click('[data-guide]');
  check(await page.locator('.home-guide .guide details').count() === 12, 'l’accueil ouvre le guide du jeu');
  await page.click('[data-close-guide]');
  check(!(await page.locator('.home-guide').count()), 'le guide se referme sur l’accueil');
  await page.click('[data-ach-open]');
  check(await page.locator('.home-ach .ach li').count() === 42 && await page.locator('.home-ach .ach li.won').count() === 0, 'l’accueil montre les succès : 42, aucun obtenu au départ');
  const firstTab = await page.locator('.home-ach [role=tabpanel]:not([hidden]) li').count();
  await page.click('.home-ach [data-ach-tab=challenge]');
  check(await page.locator('.home-ach .tab').count() === 6 && firstTab === 5 && await page.locator('.home-ach [role=tabpanel]:not([hidden])').count() === 1
    && await page.locator('.home-ach [data-cat=challenge]:not([hidden]) li').count() === 16, 'les succès se rangent en 6 onglets (Rangs : 5 ; Défis : 16)');
  await page.screenshot({ path: `${outDir}/check-home-ach.png` });
  await page.keyboard.press('Escape');
  check(!(await page.locator('.home-ach').count()) && await page.locator('[data-home]').count() === 1, 'Échap referme les succès sur l’accueil (l’accueil reste)');
  await page.click('[data-guide]');
  await page.mouse.click(4, 4);
  check(!(await page.locator('.home-guide').count()), 'un clic à côté referme le guide sur l’accueil');
  await found(page, 'Testville');
  check(await page.locator('canvas').count() === 1, 'une toile de jeu');
  check((await page.locator('.hud .place').textContent()).includes('Testville'), 'la barre du haut affiche « Hameau de Testville »');
  check((await page.locator('.hud .date').textContent()).includes('Printemps'), 'la barre du haut affiche « Printemps »');
  check((await page.locator('.tutorial h3').textContent()).includes('cabane'), 'le tutoriel montre le premier objectif');
  await page.click('[data-action=skip-tutorial]');
  check(await page.locator('.tutorial').isHidden(), '« Passer le tutoriel » masque la carte');

  // Escape leaves a placement
  await page.click('[data-panel=build]');
  await page.click('[data-group=homes]'); await page.click('[data-building=hut]');
  await page.keyboard.press('Escape');
  check(await page.locator('.placing').isHidden(), 'Échap annule la pose d’un bâtiment');

  // the manual save really writes the game (read before any reload)
  await page.click('[data-panel=menu]');
  await page.click('[data-action=save]');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('medieval-time/save') ?? 'null'));
  check(stored?.hamletName === 'Testville' && Math.abs(stored.tick - (await st('s.tick'))) <= 3, 'le bouton Sauvegarder enregistre la partie dans le navigateur');
  // the ambient music, cut and started again from the menu, remembered in the browser (Axel, 02/12)
  check(await page.locator('[data-action=music]').textContent() === 'Couper la musique', 'la musique joue d’elle-même, le menu propose de la couper');
  await page.click('[data-action=music]');
  const musicOff = await page.locator('[data-action=music]').textContent() === 'Lancer la musique' && await page.evaluate(() => localStorage.getItem('medieval-time/music')) === '0';
  await page.click('[data-action=music]');
  check(musicOff && await page.evaluate(() => localStorage.getItem('medieval-time/music')) === '1', 'le menu coupe puis relance la musique');
  // the tiles' grid, shown and hidden again from the menu, remembered in the browser (Axel, 02/12)
  await page.click('[data-action=grid]');
  const gridOn = await page.locator('[data-action=grid]').getAttribute('aria-pressed') === 'true' && await page.evaluate(() => localStorage.getItem('medieval-time/grid')) === '1';
  await page.click('[data-action=grid]');
  check(gridOn && await page.locator('[data-action=grid]').textContent() === 'Rendre visible la grille', 'le menu montre puis cache la grille des cases');
  await page.click('[data-panel=menu]');
  // the guide, from the menu
  await page.click('[data-panel=menu]');
  await page.click('[data-action=guide]');
  check((await page.locator('#panel-title').textContent()) === 'Guide du jeu' && await page.locator('.guide details').count() === 12, 'le menu ouvre le guide du jeu et ses 12 chapitres');
  await page.screenshot({ path: `${outDir}/check-guide.png` });
  await page.click('.panel .close');
  await page.keyboard.press('Escape');
  const escMenu = await page.locator('[data-action=achievements]').isVisible();
  await page.keyboard.press('Escape');
  check(escMenu && !(await page.locator('.panel:not([hidden])').count()), 'en jeu, Échap ouvre le menu, puis le referme');
  // the achievements: none at first; the first winter passed, one is won and announced
  await page.click('[data-panel=menu]');
  await page.click('[data-action=achievements]');
  check(await page.locator('.ach li').count() === 42 && await page.locator('.ach li.won').count() === 0, 'le menu ouvre les succès : 42 (dont 16 défis), aucun obtenu au départ');
  await page.click('.panel .close');
  const speed0 = await mt(() => { const s = window.__mt.state(); s.flags.firstWinter = true; s.tick = Math.ceil((s.tick + 1) / 30) * 30 - 1; window.__mt.setSpeed(1); return true; });
  await page.waitForTimeout(1500);
  const toasts = await page.locator('.toast').allTextContents();
  check(await page.locator('.toast.ach-toast .medal .spark').count() === 10, 'un succès obtenu s’annonce par une notification dorée animée (médaille, paillettes)');
  await page.screenshot({ path: `${outDir}/check-ach-toast.png` });
  await page.click('[data-panel=menu]');
  await page.click('[data-action=achievements]');
  check(speed0 && await page.locator('.ach li.won[data-ach=first_winter]').count() === 1 && toasts.some((x) => x.includes('Le premier hiver')), 'un succès obtenu est annoncé et coché (le premier hiver)');
  await page.screenshot({ path: `${outDir}/check-achievements.png` });
  await page.click('.panel .close');
  await mt(() => { delete window.__mt.state().flags.firstWinter; });

  // build a hut through the interface
  const wood = await st('s.res.wood');
  await page.click('[data-panel=build]');
  await page.click('[data-group=homes]'); await page.click('[data-building=hut]');
  const spot = await mt(() => window.__mt.findSpot('hut'));
  const pt = await mt(([x, y]) => window.__mt.tileToClient(x, y), [spot.x, spot.y]);
  await page.mouse.move(pt.x, pt.y);
  await page.mouse.click(pt.x, pt.y);
  await page.waitForTimeout(200);
  const after = await st('s.res.wood');
  check(Math.abs(wood - after - 20) < 0.5, `poser une cabane coûte 20 bois (${wood} → ${after})`);
  const huts = () => st("s.buildings.filter((b) => b.type === 'hut').length");
  check(await huts() === 4, 'la cabane est sur la carte');

  // placing a woodcutter tells how well it would work there (the forest around)
  await page.click('[data-panel=build]');
  await page.click('[data-group=materials]');
  await page.click('[data-building=woodcutter]', { force: true });
  await page.mouse.move(pt.x + 40, pt.y + 20);
  await page.waitForTimeout(150);
  check(/rendement ici : \d+ %/.test(await page.locator('.placing .reason').textContent()), 'pose d’un bûcheron : le rendement selon la forêt est affiché');
  await page.click('.placing .btn');
  // shaping the land (Axel, 02/12): the paths' two tools, then the clearings and the wooden bridge
  await page.click('[data-panel=build]');
  await page.click('[data-group=land]');
  check(await page.locator('.panel [data-tool=path]').isVisible() && await page.locator('.panel [data-tool=erase]').isVisible() && await page.locator('.panel [data-tool=clear]').isVisible() && !(await page.locator('.panel [data-building=clear4]').count()), 'Aménagement : défricher, chemin, gomme');
  await page.click('[data-tool=path]');
  check(await page.locator('[data-path-tool]').isVisible(), 'le chemin attend son départ et son arrivée');
  // drawn with the mouse (revue ergonomie, 11/12): pressed, dragged over 3 tiles, released = laid
  const open3 = await mt(() => window.__mt.findSpot('storehouse'));
  const [q0, q1, q2] = await Promise.all([[0, 0], [1, 0], [1, 1]].map(([dx, dy]) => mt(([x, y]) => window.__mt.tileToClient(x, y), [open3.x + dx, open3.y + dy])));
  const paths0 = await st('(s.map.paths ?? []).length');
  await page.mouse.move(q0.x, q0.y); await page.mouse.down();
  for (const q of [q1, q2]) await page.mouse.move(q.x, q.y, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(150);
  check(await st('(s.map.paths ?? []).length') === paths0 + 3 && await page.locator('[data-path-tool]').isVisible() && await page.locator('[data-path-tool] .btn.ghost').textContent() === 'Terminé',
    'PC : un chemin dessiné à la souris (3 cases) se pose au relâchement ; l’outil reste ouvert');
  // a right click on the map leaves the tool
  await page.mouse.click(q2.x + 30, q2.y + 30, { button: 'right' });
  check(await page.locator('[data-path-tool]').isHidden(), 'PC : un clic droit sur la carte quitte l’outil');
  // clearing with the mouse: a rectangle dragged over the woods, done on release
  const woodsPc = await mt(() => { const s = window.__mt.state(), m = s.map;
    for (let y = 0; y < m.size - 2; y++) for (let x = 0; x < m.size - 2; x++) {
      let ok = true;
      for (let dy = 0; dy < 2 && ok; dy++) for (let dx = 0; dx < 2 && ok; dx++) { const i = (y + dy) * m.size + x + dx; ok = m.owner[i] === 0 && m.terrain[i] === 2; }
      if (ok) { window.__mt.centerOn(x + 1, y + 1); return { x, y }; }
    }
    return null; });
  await page.click('[data-panel=build]'); await page.click('[data-group=land]'); await page.click('[data-tool=clear]');
  const [w0, w1] = await Promise.all([[0, 0], [1, 1]].map(([dx, dy]) => mt(([x, y]) => window.__mt.tileToClient(x, y), [woodsPc.x + dx, woodsPc.y + dy])));
  await page.mouse.move(w0.x, w0.y); await page.mouse.down(); await page.mouse.move(w1.x, w1.y, { steps: 8 }); await page.mouse.up();
  await page.waitForTimeout(150);
  check(await st("s.buildings.filter((b) => b.type === 'clear2').length") === 1, 'PC : glisser sur un bois de 2×2 lance son défrichage au relâchement');
  await page.keyboard.press('Escape');

  // jobs: the Villagers page opens on its Trades tab
  await page.click('[data-panel=villagers]');
  check(await page.locator('.panel [data-tab=jobs][aria-selected=true]').count() === 1 && await page.locator('.panel [data-tab=villagers]').count() === 1, 'Villageois : onglets Métiers (ouvert) et Habitants');
  check(await page.locator('button[data-job=builder]').count() === 0 && (await st("s.villagers.filter((v) => v.job === 'builder').length")) > 0, 'Métiers : les adultes sans métier bâtissent la cabane, sans bouton');
  await page.click('button[data-job=woodcutter][data-delta="1"]');
  check(await page.locator('.jobs-top [data-count=builder]').textContent() === String(await st("s.villagers.filter((v) => v.job === 'builder').length"))
    && await page.locator('.jobs-top [data-count=idle]').isVisible() && !(await page.locator('.jobs .chips').isVisible())
    && (await page.locator('.jobs .job').evaluateAll((els) => els.filter((e) => e.getClientRects().length).length)) === 6, 'Métiers : sans métier et bâtisseurs comptés en haut ; au hameau, une seule liste des 6 métiers ouverts');

  // speed x3
  await page.click('[aria-label="Vitesse ×3"]');
  const t0 = await st('s.tick');
  await page.waitForTimeout(5000);
  const t1 = await st('s.tick');
  check(t1 - t0 >= 10, `à ×3, le temps avance (${t1 - t0} pas en 5 s)`);
  await page.screenshot({ path: `${outDir}/check-desktop.png` });

  // an event pauses the game, its choice applies, closing gives the speed back
  await mt(() => window.__mt.trigger('merchant'));
  await page.waitForSelector('.modal.event [data-choice=sell]');
  check(await page.locator('[aria-label="Pause"]').getAttribute('aria-pressed') === 'true', 'un événement met le jeu en pause');
  const frozen = await st('s.tick');
  await page.waitForTimeout(1200);
  check(await st('s.tick') === frozen, 'le temps est arrêté pendant l’événement');
  await page.screenshot({ path: `${outDir}/check-event.png` });
  const gold = await st('s.res.gold');
  await page.click('[data-choice=sell]');
  check(await st('s.res.gold') === gold + 12, `vendre au colporteur rapporte 12 or (${gold} → ${await st('s.res.gold')})`);
  await page.click('[data-action=continue]');
  check(await page.locator('.modal.event').count() === 0, '« Continuer » ferme la fenêtre');
  check(await page.locator('[aria-label="Vitesse ×3"]').getAttribute('aria-pressed') === 'true', 'la vitesse ×3 revient après l’événement');

  // an event that opens during a placement cancels it: no building put down by mistake
  await page.click('[data-panel=build]');
  await page.click('[data-group=homes]'); await page.click('[data-building=hut]');
  const spot2 = await mt(() => window.__mt.findSpot('hut'));
  const pt2 = await mt(([x, y]) => window.__mt.tileToClient(x, y), [spot2.x, spot2.y]);
  await page.mouse.move(pt2.x, pt2.y);
  await mt(() => window.__mt.trigger('quarrel'));
  await page.waitForSelector('.modal.event [data-choice=eldest]');
  check(await page.locator('.placing').isHidden(), 'un événement annule la pose en cours');
  await page.click('[data-choice=eldest]');
  await page.click('[data-action=continue]');
  await page.mouse.click(pt2.x, pt2.y);
  await page.waitForTimeout(200);
  check(await huts() === 4, 'aucune cabane posée par erreur après l’événement');
  // who speaks is shown beside their words (Axel, 02/12)
  await mt(() => window.__mt.trigger('carpenter_offer'));
  await page.waitForSelector('.modal.event');
  check(await page.locator('.modal.event [data-speaker] canvas').count() === 1 && /Mahaut/.test(await page.locator('.modal.event [data-speaker]').innerText()), 'un événement montre le personnage qui parle (Mahaut)');
  await mt(() => { window.__mt.state().events.pending = null; });
  await page.waitForSelector('.modal.event', { state: 'detached' });

  // the chronicle
  await page.click('[data-panel=village]');
  check(await page.locator('.panel [data-tab]').count() === 4, 'Village (hameau) : onglets Bilan, Domaine, Chronique, Lignée');
  await page.click('[data-tab=chronicle]');
  check((await page.locator('.chron').textContent()).includes('Testville'), 'la chronique raconte la fondation de Testville');
  await page.click('[data-action=copy-chronicle]');
  await page.waitForTimeout(300);
  await page.click('[data-panel=village]');

  // diplomacy at the hamlet: the lord and his steward only
  await page.click('[data-panel=diplomacy]');
  check(await page.locator('.dip .card.neighbor').count() === 0 && await page.locator('.dip [data-closed]').count() === 1, 'hameau : les voisins ne traitent pas encore (message)');
  const gs = await st('s.res.gold'), ws = await st('s.res.wood');
  await page.locator('.dip [data-steward] select').selectOption('wood');
  await page.locator('.dip [data-steward] button', { hasText: 'Vendre 10' }).click();
  check(await st('s.res.gold') === gs + 5 && (await st('s.res.wood')) < ws, 'hameau : l’intendant rachète 10 bois pour 5 écus');
  await page.click('[data-panel=diplomacy]');

  // diplomacy at the village: the lord and the neighbours, a gift (then a refusal), a purchase, the tax
  await page.evaluate(() => { window.__mt.state().rank = 'village'; });
  // the trades, now too many for one list: in groups
  await page.click('[data-panel=villagers]');
  await page.click('.jobs [data-jgroup=materials]');
  const shownJobs = await page.locator('.jobs .job [data-delta="1"]').evaluateAll((bs) => bs.filter((x) => x.getClientRects().length).map((x) => x.dataset.job));
  check(await page.locator('.jobs .chips').isVisible() && shownJobs.join() === 'woodcutter,quarrier,miner', `village : les métiers se rangent en groupes (Matériaux : ${shownJobs})`);
  await page.click('[data-panel=villagers]');
  await page.click('[data-panel=diplomacy]');
  const cards = await page.locator('.dip .card.lord, .dip .card.neighbor').count();
  check(cards === 1 + (await st('s.neighbors.length')), `le panneau Diplomatie montre le seigneur et les voisins (${cards})`);
  check(/Pour devenir un bourg.*\(0\/3\)/.test(await page.locator('.dip [data-goal]').textContent()) && await page.locator('.dip .card.neighbor').first().locator('button', { hasText: 'Conquérir' }).count() === 1 && await page.locator('.dip .card.neighbor').first().locator('button', { hasText: 'Proposer l’union' }).count() === 1, 'village : l’objectif du bourg (0/3), l’union et la conquête sont proposés');
  const g0 = await st('s.res.gold'), r0 = await st('s.neighbors[0].relation');
  await page.locator('.dip .card.neighbor').first().locator('button', { hasText: 'Offrir un présent' }).click();
  check(await st('s.res.gold') === g0 - 10 && (await st('s.neighbors[0].relation')) > r0, 'un présent coûte 10 or et améliore la relation');
  await page.locator('.dip .card.neighbor').first().locator('button', { hasText: 'Offrir un présent' }).click({ force: true });
  check(await st('s.res.gold') === g0 - 10, 'un second présent aussitôt est refusé (délai)');
  check(/dans 1[0-6] j/.test(await page.locator('.dip .card.neighbor').first().textContent()), 'le délai avant le prochain présent est affiché sur le bouton');
  // an alliance: its button becomes « Rompre l’alliance », usable a year later
  const ally0 = await mt(() => { const s = window.__mt.state(); const r = s.neighbors[0].relation; s.neighbors[0].relation = 50; return r; });
  await page.click('[data-panel=diplomacy]'); await page.click('[data-panel=diplomacy]');
  await page.locator('.dip .card.neighbor').first().locator('button', { hasText: 'Proposer une alliance' }).click();
  const breakBtn = page.locator('.dip .card.neighbor').first().locator('button', { hasText: 'Rompre l’alliance' });
  check(await st('s.neighbors[0].allied') && !(await page.locator('.dip .card.neighbor').first().locator('button', { hasText: 'Proposer une alliance' }).count())
    && /dans 32 j/.test(await breakBtn.textContent()) && await breakBtn.getAttribute('aria-disabled') === 'true', 'une fois alliés, le bouton devient « Rompre l’alliance », dans 32 j');
  await mt((r) => { const s = window.__mt.state(); s.neighbors[0].allied = false; s.neighbors[0].relation = r; delete s.neighbors[0].cooldowns.breakAlly; }, ally0);
  await page.evaluate(() => { window.__mt.state().res.food = 100; }); // room in the stores (a full store refuses purchases)
  const f0 = await st('s.res.food'), g1 = await st('s.res.gold');
  await page.locator('.dip .card.neighbor').first().locator('button', { hasText: 'Acheter 10' }).click();
  // the game runs meanwhile: the villagers eat a little while the click is made
  const f1 = await st('s.res.food');
  check(f1 > f0 + 9 && f1 <= f0 + 10 && (await st('s.res.gold')) < g1, `acheter 10 de nourriture à un voisin (${Math.round(f1 - f0)})`);
  check(/Prochain échange avec ce village dans [12] j/.test(await page.locator('.dip .card.neighbor').first().textContent()), 'le délai avant le prochain échange est affiché');
  await page.click('[data-panel=diplomacy]');

  // the square, tools, and a feast organised from the Fêtes panel
  check(await st("s.buildings.filter((b) => b.type === 'square').length") === 1, 'la place du village est devant la mairie');
  check(await page.locator('.hud .chip .ico-tools').count() === 1, 'la barre du haut montre les outils');
  await page.evaluate(() => { const s = window.__mt.state(); s.res.food = 100; s.res.gold = 100; });
  await page.click('[data-panel=build]');
  check(await page.locator('.panel [data-tab=festivals]').count() === 1, 'les Fêtes sont un onglet de Construire');
  await page.click('[data-tab=festivals]');
  check(await page.locator('.fest .card.festival').count() === 5, 'le panneau Fêtes montre 5 fêtes');
  await page.click('[data-festival=feast] [data-choice=modest]');
  await page.waitForSelector('.modal.event [data-action=continue]');
  check((await st('s.res.food')) <= 80 && (await st('s.res.food')) > 77 && (await st("s.buffs.some((b) => b.id === 'feast')")), 'une fête coûte 20 de nourriture et décore la place');
  await page.screenshot({ path: `${outDir}/check-feast.png` });
  await page.click('[data-action=continue]');

  // the Village page: stocks and daily balance, output per job, people
  check(/^[+−]\d/.test(await page.locator('.hud [data-rate=food]').textContent()), 'la barre du haut montre le bilan de nourriture par jour');
  await page.click('[data-panel=village]');
  check(await page.locator('.village [data-table=stocks] tbody tr').count() === 9 && await page.locator('.village [data-table=jobs] tbody tr').count() === 10, 'village : la page Village montre les 9 ressources et les 10 métiers producteurs');
  check(/adultes × 1 \+ \d+ enfants × 0,5/.test(await page.locator('.village').textContent()), 'la page Village détaille la nourriture mangée (enfants : moitié)');
  await page.screenshot({ path: `${outDir}/check-village.png` });
  await page.click('[data-panel=village]');
  const tax = await st("Math.round(2 * s.villagers.length * (s.lord.temper === 'greedy' ? 1.5 : 1))");
  await page.evaluate(() => { window.__mt.state().res.gold = 200; });
  await mt(() => window.__mt.trigger('lord_tax'));
  await page.waitForSelector('.modal.event [data-choice=gold]');
  await page.click('[data-choice=gold]');
  check(await st('s.res.gold') === 200 - tax, `payer l’impôt en or retire ${tax} pièces`);
  await page.click('[data-action=continue]');

  // a pending event survives a reload, and its choice applies once
  await mt(() => window.__mt.trigger('merchant'));
  await page.waitForSelector('.modal.event [data-choice=sell]');
  await page.reload();
  await page.waitForSelector('[data-continue]');
  check((await page.locator('[data-slot="1"]').textContent()).includes('Testville'), 'l’accueil montre la partie de l’emplacement 1');
  await page.click('[data-continue]');
  await page.waitForFunction(() => window.__mt);
  await page.waitForSelector('.modal.event [data-choice=sell]');
  check(true, 'l’événement en attente est toujours là après rechargement');
  const gold2 = await st('s.res.gold');
  await page.click('[data-choice=sell]');
  await page.click('[data-action=continue]');
  check(await st('s.res.gold') === gold2 + 12, `son choix ne s’applique qu’une fois (${gold2} → ${await st('s.res.gold')})`);

  // ---- the trail from the royal road, the palisade's site and its gate ----
  check(await st('s.map.trail?.length > 5 && s.buildings.every((b) => b.type === "gate" || !s.map.trail.slice(1).some((p) => p.x >= b.x && p.y >= b.y && p.x < b.x + 2 && p.y < b.y + 2 && b.type !== "square"))'), 'un sentier mène de la route royale à la place');
  if (!(await st('!!s.flags.palisade || s.buildings.some((b) => b.type === "gate")'))) {
    await mt(() => { const s = window.__mt.state(); s.res.wood = Math.max(s.res.wood, 150); s.res.tools = Math.max(s.res.tools, 5); window.__mt.setSpeed(0); });
    await page.click('[data-panel=build]'); await page.click('[data-group=faith]'); await page.click('[data-building=palisade]');
    await page.locator('.modal .btn', { hasText: 'Planter les pieux' }).click();
    check(await st('s.buildings.some((b) => b.type === "gate" && !b.built) && !s.flags.palisade'), 'la palissade s’ouvre en chantier, sa porte sur le sentier');
    await mt(() => { const s = window.__mt.state(); const g = s.buildings.find((b) => b.type === 'gate'); g.progress = g.work - 0.01; s.tick = Math.ceil((s.tick + 1) / 30) * 30 - 1; window.__mt.setSpeed(1); });
    await page.waitForFunction(() => window.__mt.state().flags.palisade, null, { timeout: 5000 }).catch(() => {});
    await mt(() => window.__mt.setSpeed(0));
    check(await st('!!s.flags.palisade && s.buildings.find((b) => b.type === "gate").built'), 'les bâtisseurs finissent la palissade');
  }
  const gate = await st('s.buildings.find((b) => b.type === "gate")');
  if (gate) {
    await mt(([x, y]) => window.__mt.centerOn(x, y), [gate.x, gate.y]);
    await page.waitForTimeout(300);
    const gp = await mt(([x, y]) => window.__mt.tileToClient(x, y), [gate.x, gate.y]);
    await page.mouse.click(gp.x, gp.y);
    await page.waitForTimeout(300);
    check((await page.locator('.panel').first().textContent()).includes('Porte du village'), 'toucher la porte ouvre la fiche de la palissade');
    await page.screenshot({ path: `${outDir}/check-porte.png` });
    await page.keyboard.press('Escape');
  }

  // ---- the old relay: its card shows what raising it again costs ----
  const relay = await st('s.buildings.find((b) => b.type === "relay" && b.ruined)');
  if (relay) {
    await mt(([x, y]) => window.__mt.centerOn(x, y), [relay.x + 1, relay.y + 1]);
    await page.waitForTimeout(300);
    const rp = await mt(([x, y]) => window.__mt.tileToClient(x, y), [relay.x + 1, relay.y + 1]);
    await page.mouse.click(rp.x, rp.y);
    await page.waitForTimeout(300);
    const btn = (await page.locator('.panel [data-action=rebuild]').textContent().catch(() => '')) ?? '';
    check(/30/.test(btn) && /20/.test(btn) && /2/.test(btn), `la fiche du vieux relais montre ce que coûte le relever (« ${btn.trim()} »)`);
    await page.screenshot({ path: `${outDir}/check-relais.png` });
    await page.keyboard.press('Escape');
  }

  // ---- the town: the kingdom map, its towns ----
  const was = await mt(() => { const s = window.__mt.state(); const r = s.rank; s.rank = 'bourg'; window.__mt.setSpeed(0); return r; });
  await page.waitForTimeout(400);
  check(await page.locator('[data-panel=kingdom]').isHidden(), 'le bouton Carte est caché avant la ville');
  check(await page.locator('.hud .luxury').isHidden(), 'les marchandises de luxe sont cachées avant la ville');
  // (a town: its three neighbours are joined to it)
  const absorbed = await mt(() => { const s = window.__mt.state(); const was = s.neighbors.map((n) => n.absorbed ?? null); for (const n of s.neighbors) n.absorbed = 'union'; s.rank = 'city'; return was; });
  await page.waitForTimeout(400);
  check(await page.locator('[data-panel=kingdom]').isVisible(), 'le bouton Carte paraît au rang de ville');
  check(await page.locator('.hud .luxury').isVisible() && await page.locator('.hud .luxury .chip').count() === 4, 'à la ville, les 4 marchandises de luxe ont leur 3e ligne dans la barre du haut');
  await page.screenshot({ path: `${outDir}/check-hud-luxe.png`, clip: { x: 0, y: 0, width: 1400, height: 140 } });
  await page.click('[data-panel=kingdom]');
  await page.waitForTimeout(600);
  check(await mt(() => window.__mt.scene()) === 'kingdom', 'le bouton Carte montre la carte du royaume');
  check((await page.locator('[data-panel=kingdom]').getAttribute('aria-label')) === 'Ville', 'sur la carte, le bouton ramène à la Ville');
  const townSpot = await mt(() => ['port', 'fort', 'mine', 'capital'].map((k) => ({ k, ...window.__mt.kingdomToClient(k) })).find((p) => p.y > 160 && p.y < 760 && p.x > 60 && p.x < 1000));
  if (townSpot) await page.mouse.click(townSpot.x, townSpot.y); else await mt(() => window.__mt.kingdomTap({ town: 'port' }));
  await page.waitForTimeout(300);
  const townName = await st(`s.kingdom.towns.find((t) => t.kind === '${townSpot?.k ?? 'port'}').name`);
  check((await page.locator('#panel-title').textContent()) === townName, `toucher une ville ouvre sa fiche (${townName})`);
  await page.click('.panel .close');
  // the villages of the domain: the Villages tab, a tax set, a village founded from the map
  await mt(() => { const s = window.__mt.state(); s.res.gold = 1000; });
  await page.click('[data-panel=village]');
  await page.click('.panel .tab[data-tab="village:villages"]');
  await page.waitForTimeout(300);
  check(await page.locator('.dvillage').count() === 3, 'l’onglet Villages montre les 3 villages du domaine');
  const vid = await page.locator('.dvillage').first().getAttribute('data-village');
  await page.locator('.dvillage').first().locator('[data-tax=high]').click();
  check(await st(`s.kingdom.villages.find((v) => v.id === ${vid}).tax`) === 'high', 'le bouton « lourd » fixe l’impôt du village');
  await page.screenshot({ path: `${outDir}/check-villages.png` });
  // the faubourg, then a second one, dearer, once the first is full
  await page.click('.panel .tab[data-tab="village:land"]');
  await page.waitForTimeout(300);
  await page.click('[data-faubourg]:is(button)');
  check(await st('s.faubourg?.n ?? (s.faubourg ? 1 : 0)') === 1, 'Domaine : le bouton fonde le faubourg');
  await mt(() => { window.__mt.state().faubourg.houses = 6; });
  await page.click('.panel .tab[data-tab="village:villages"]');
  await page.click('.panel .tab[data-tab="village:land"]');
  await page.waitForTimeout(300);
  const second = page.locator('button[data-faubourg]');
  check(await second.count() === 1 && (await second.textContent()).includes('second faubourg (600'), 'le faubourg rempli, un second se fonde (600 écus)');
  await second.click();
  check(await st('s.faubourg.n') === 2, 'le bouton fonde le second faubourg');
  await mt(() => { window.__mt.state().res.gold = 1000; });
  await page.click('.panel .tab[data-tab="village:villages"]');
  // the army: two soldiers
  await mt(() => { const s = window.__mt.state(); s.villagers.filter((v) => v.role === null && v.birthDay < -16 * 32).slice(0, 2).forEach((v) => { v.job = 'soldier'; }); });
  await page.click('.panel .tab[data-tab="village:army"]');
  await page.waitForTimeout(300);
  check((await page.locator('[data-army=soldiers]').textContent()) === '2', 'l’onglet Armée compte les soldats');
  await page.screenshot({ path: `${outDir}/check-army.png` });
  await mt(() => { for (const v of window.__mt.state().villagers) if (v.job === 'soldier') v.job = null; });
  await page.click('[data-panel=village]');
  const free = await st('[3, 4, 5].find((i) => !s.kingdom.villages.some((v) => v.site === i))');
  const fp = await mt((i) => window.__mt.kingdomToClient(i), free);
  await page.mouse.click(fp.x, fp.y);
  await page.waitForTimeout(300);
  await page.click(`[data-found="${free}"]`);
  await page.waitForTimeout(300);
  check(await st('s.kingdom.villages.length') === 4, 'fonder un village depuis la carte du royaume');
  await page.screenshot({ path: `${outDir}/check-founded.png` });
  await page.click('.panel .close');
  // a caravan to the fort with two lots of food
  await mt(() => {
    const s = window.__mt.state(); s.res.food = 200; s.res.cloth = 5;
    const model = s.villagers.find((v) => v.role === 'chief');
    s.villagers.push({ ...model, id: s.nextId++, name: 'Escorteur', role: null, spouse: null, parents: [], home: null, job: 'soldier', work: null });
    window.__mt.kingdomTap({ town: 'fort' });
  });
  await page.waitForTimeout(300);
  // a town's card in tabs (Axel's phone review, 02/12): the caravan has its own
  check(await page.locator('.town-tabs [data-town-tab]').count() === 3, 'la fiche d’une ville a trois onglets : la ville, caravane, guerre');
  await page.click('[data-town-tab=caravan]');
  check(await page.locator('[data-sell="cloth"] [data-more]').getAttribute('aria-disabled') === 'true' && (await page.locator('[data-res="cloth"] .have').textContent()).includes('5'), 'caravane : on voit la réserve, et le « + » est grisé sans un lot complet à vendre');
  check(await page.locator('[data-escort]').isVisible(), 'caravane : un soldat peut servir d’escorte');
  const food0 = await st('s.res.food');
  await page.click('[data-sell="food"] [data-more]');
  await page.click('[data-sell="food"] [data-more]');
  await page.screenshot({ path: `${outDir}/check-caravan-form.png` });
  await page.click('[data-send]');
  await page.waitForTimeout(300);
  check(await st('s.kingdom.caravans.length') === 1 && Math.round(food0 - (await st('s.res.food'))) === 20, 'une caravane part vers la ville forte avec deux lots de nourriture');
  check(await page.locator('.caravan .enroute').isVisible(), 'la fiche de la ville montre la caravane en route');
  await page.screenshot({ path: `${outDir}/check-caravan.png` });
  await page.click('.panel .close');
  await mt(() => { const s = window.__mt.state(); s.villagers = s.villagers.filter((v) => v.name !== 'Escorteur'); s.away = s.away.filter((v) => v.name !== 'Escorteur'); });
  // war: with an arsenal and two soldiers, a campaign against the mining town
  await mt(() => {
    const s = window.__mt.state();
    s.buildings.push({ id: s.nextId++, type: 'arsenal', x: 2, y: 2, built: true, progress: 20 });
    const model = s.villagers.find((v) => v.role === 'chief');
    for (let i = 0; i < 2; i++) s.villagers.push({ ...model, id: s.nextId++, name: 'Soldat ' + i, role: null, spouse: null, parents: [], home: null, job: 'soldier', work: null });
    s.villagers.push({ ...model, id: s.nextId++, name: 'Garde 0', role: null, spouse: null, parents: [], home: null, job: 'guard', work: null });
    window.__mt.kingdomTap({ town: 'mine' });
  });
  await page.waitForTimeout(300);
  await page.click('[data-town-tab=war]');
  // the men sent (Axel, 02/12): two soldiers at least, a guard added; the others stay
  check(await page.locator('[data-send-soldiers] .n').textContent() === '2' && await page.locator('[data-send-soldiers] [data-less]').getAttribute('aria-disabled') === 'true', 'campagne : deux soldats au moins partent');
  await page.click('[data-send-guards] [data-more]');
  check(await page.locator('[data-send-guards] .n').textContent() === '1', 'campagne : on choisit d’envoyer un garde');
  await page.screenshot({ path: `${outDir}/check-war-party.png` });
  await page.click('[data-war=mine]');
  await page.click('.modal .btn.danger');
  await page.waitForSelector('.modal.event');
  check(await st('s.kingdom.campaign?.town') === 'mine' && await st('s.events.pending?.id') === 'campaign_prepare', 'lancer une campagne contre la ville minière ouvre sa préparation');
  check(await st("s.away.filter((v) => v.campaign && v.name === 'Garde 0').length") === 1, 'le garde choisi marche avec les soldats');
  await page.screenshot({ path: `${outDir}/check-war.png` });
  await mt(() => { const s = window.__mt.state(); for (const v of s.away.filter((x) => x.campaign)) { delete v.campaign; s.away.splice(s.away.indexOf(v), 1); s.villagers.push(v); v.job = null; } delete s.kingdom.campaign; s.events.pending = null; s.buildings = s.buildings.filter((b) => b.type !== 'arsenal'); });
  await page.waitForTimeout(300);
  const z0 = await mt(() => window.__mt.zooms());
  await page.mouse.move(500, 450); await page.mouse.wheel(0, -400); await page.waitForTimeout(200);
  const z1 = await mt(() => window.__mt.zooms());
  check(z1.kingdom > z0.kingdom && z1.village === z0.village, 'la molette zoome la carte du royaume, pas le village');
  await page.screenshot({ path: `${outDir}/check-kingdom.png` });
  await page.click('[data-panel=kingdom]');
  await page.waitForTimeout(300);
  check(await mt(() => window.__mt.scene()) === 'village', 'le bouton Ville ramène au village');
  // the town's buildings in the build menu
  await page.click('[data-panel=build]');
  await page.click('[data-group=faith]');
  check(await page.locator('[data-building=keep]').isVisible() && await page.locator('[data-building=arsenal]').isVisible(), 'à la ville, Construire propose le donjon et l’arsenal');
  await page.click('[data-group=homes]');
  check(await page.locator('[data-building=manor]').isVisible(), 'à la ville, Construire propose l’hôtel des notables');
  await page.click('[data-panel=build]');
  await mt(([r, a]) => { const s = window.__mt.state(); s.rank = r; s.neighbors.forEach((n, i) => { if (a[i]) n.absorbed = a[i]; else delete n.absorbed; }); delete s.kingdom; window.__mt.setSpeed(1); }, [was, absorbed]);

  // the end of the hamlet, then reloading the last save brings it back alive
  await page.click('[data-panel=menu]');
  await page.click('[data-action=save]');
  await mt(() => window.__mt.endNow());
  await page.waitForSelector('[data-action=reload]');
  await page.screenshot({ path: `${outDir}/check-end.png` });
  await Promise.all([page.waitForNavigation(), page.click('[data-action=reload]')]);
  await page.waitForFunction(() => window.__mt);
  check(await st('s.villagers.length') > 0 && !(await st('s.ended')), '« Recharger » ramène un hameau vivant');

  // a new game starts over, with a new founding
  await page.click('[data-panel=menu]');
  await Promise.all([page.waitForNavigation(), page.click('[data-action=home]')]);
  await found(page, 'Neuville');
  const fresh = { huts: await huts(), tick: await st('s.tick'), name: await st('s.hamletName') };
  check(fresh.huts === 3 && fresh.tick < 60 && fresh.name === 'Neuville', `« Nouvelle partie » repart de zéro (${fresh.huts} cabanes, pas ${fresh.tick}, ${fresh.name})`);
  await page.click('[data-panel=menu]');
  await Promise.all([page.waitForNavigation(), page.click('[data-action=home]')]);
  await found(page, 'Secondeville', 2);
  await page.click('[data-panel=menu]');
  await Promise.all([page.waitForNavigation(), page.click('[data-action=home]')]);
  await page.waitForSelector('[data-home]');
  const slots = await page.locator('[data-home] .slot').allTextContents();
  check(slots[0].includes('Neuville') && slots[1].includes('Secondeville') && slots[2].includes('vide'), `deux parties dans deux emplacements (${slots.join(' | ')})`);
  await page.screenshot({ path: `${outDir}/check-home-slots.png` });
  await page.click('[data-slot="1"] [data-play]');
  await page.waitForFunction(() => window.__mt);
  check(await st('s.hamletName') === 'Neuville', '« Jouer » charge la partie de cet emplacement');
  // the same game opened in a second tab: that one plays and saves, the first stops saving and offers to take it back
  {
    const other = await context.newPage();
    await other.goto(url);
    await other.waitForSelector('[data-continue]');
    await other.click('[data-continue]');
    await other.waitForFunction(() => window.__mt);
    const warned = await page.waitForSelector('.modal:has-text("autre onglet")', { timeout: 5000 }).then(() => true, () => false);
    await other.evaluate(() => { window.__mt.state().tick += 7; });
    await other.click('[data-panel=menu]');
    await other.click('[data-action=save]');
    const saved = await page.evaluate(() => localStorage.getItem('medieval-time/save'));
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    const kept = await page.evaluate(() => localStorage.getItem('medieval-time/save')) === saved;
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    // refused, then time started again by hand: the question comes back, time stays stopped
    await page.keyboard.press('Escape');
    const tick0 = await st('s.tick');
    await page.click('.hud button[aria-label="Vitesse normale"]');
    await page.waitForTimeout(1500);
    const stopped = await page.locator('.modal:has-text("autre onglet")').count() > 0 && await st('s.tick') === tick0;
    const otherTick = await other.evaluate(() => window.__mt.state().tick);
    await other.close();
    // « La reprendre ici »: the first tab loads the other's last save
    await Promise.all([page.waitForNavigation(), page.click('.modal .btn:has-text("La reprendre ici")')]);
    await page.waitForFunction(() => window.__mt);
    const resumed = Math.abs((await st('s.tick')) - otherTick) <= 3;
    check(warned && kept && stopped && resumed, `la même partie ouverte dans un second onglet : le premier s’arrête, ne sauvegarde plus et la reprend à la demande (${JSON.stringify({ warned, kept, stopped, resumed })})`);
  }
  console.log(`info: ${Math.round(await mt(() => window.__mt.fps()))} images/s (indicatif, navigateur sans fenêtre)`);
  check(errors.length === 0, `aucune erreur dans la console${errors.length ? ' : ' + errors.join(' | ') : ''}`);
  await context.close();

  // ---- narrow phones: the top bar never covers a panel's title and close button ----
  // the market's drop-down list stays put while the game runs (it used to be redrawn and to close)
  {
    const pm = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
    await pm.goto(url.replace('?debug', '?debug&seed=3'));
    await pm.waitForFunction(() => window.__mt);
    await pm.evaluate(() => { const s = window.__mt.state(); s.tutorial.skipped = true; s.rank = 'bourg'; for (const n of s.neighbors) n.absorbed = 'union'; window.__mt.setSpeed(3); });
    // (the tutorial is skipped in the state above: its card goes at the next frame, no need to click it, which raced with it)
    await pm.click('[data-panel=diplomacy]');
    await pm.click('[data-tab=market]');
    await pm.evaluate(() => { window.__sel = document.querySelector('.market select'); });
    for (let i = 0; i < 5; i++) { await pm.evaluate((k) => { const s = window.__mt.state(); s.res.cloth = 10 + k * 7; s.res.gold = 100 + k * 13; }, i); await pm.waitForTimeout(300); }
    check(await pm.evaluate(() => window.__sel.isConnected && document.querySelector('.market select') === window.__sel), 'marché : le menu déroulant n’est pas redessiné pendant le jeu');
    await pm.selectOption('.market select', 'beer');
    check((await pm.locator('.market [data-market=sell]').textContent()).includes('Vendre 10'), 'marché : changer de marchandise met à jour les prix');
    await pm.click('[data-panel=diplomacy]');
    await pm.click('[data-panel=diplomacy]');
    await pm.evaluate(() => { window.__sel2 = document.querySelector('.dip .steward select'); window.__sel2.focus(); });
    await pm.evaluate(() => { window.__mt.state().tick += 30 * 2; });
    await pm.waitForTimeout(500);
    check(await pm.evaluate(() => document.querySelector('.dip .steward select') === window.__sel2), 'diplomatie : le menu déroulant ouvert de l’intendant n’est pas redessiné au fil des jours');
    await pm.context().close();
  }
  for (const width of [360, 390]) {
    const narrow = await browser.newContext({ viewport: { width, height: 760 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    const pn = await narrow.newPage();
    await pn.goto(url);
    await found(pn, 'Un nom de hameau assez long');
    // (a rare run found the tutorial card hidden here: say what the page showed instead)
    const diag = () => pn.evaluate(() => ({ panel: document.querySelector('.panel:not([hidden]) #panel-title')?.textContent ?? null, placing: !!document.querySelector('.placing:not([hidden]), .placing-path:not([hidden])'), modal: document.querySelector('.modal')?.className ?? null, tutorial: window.__mt.state().tutorial, event: window.__mt.state().events.pending?.id ?? null, ui: document.querySelector('#ui')?.className, tuto: getComputedStyle(document.querySelector('.tutorial')).display, box: JSON.stringify(document.querySelector('.tutorial').getBoundingClientRect()) }));
    try { await pn.click('[data-action=skip-tutorial]', { timeout: 5000 }); } catch (e) { console.log('DIAG tutoriel caché', width, JSON.stringify(await diag())); throw e; }
    await pn.click('[data-panel=villagers]');
    await pn.waitForTimeout(200);
    const gap = await pn.evaluate(() => document.querySelector('.panel .close').getBoundingClientRect().top - document.querySelector('.hud').getBoundingClientRect().bottom);
    check(gap >= 0, `mobile ${width} px : la barre du haut ne cache pas le panneau (écart ${Math.round(gap)} px)`);
    await narrow.close();
  }

  // ---- phone ----
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const p2 = await phone.newPage();
  await p2.goto(url);
  await p2.waitForSelector('[data-home]');
  const smallButtons = () => p2.evaluate(() => [...document.querySelectorAll('#ui button')].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 44).length);
  check(await smallButtons() === 0 && await p2.evaluate(() => document.documentElement.scrollWidth) <= 390, 'mobile : accueil, boutons assez grands, rien ne déborde');
  await p2.screenshot({ path: `${outDir}/check-phone-home.png` });
  await p2.click('[data-slot="1"] [data-new]');
  await p2.waitForSelector('#found-hamlet');
  check(await smallButtons() === 0, 'mobile : fondation, boutons assez grands');
  await p2.click('[data-action=found]');
  await p2.waitForFunction(() => window.__mt);
  await p2.waitForTimeout(500);
  check(await p2.evaluate(() => document.documentElement.scrollWidth) <= 390, 'mobile : pas de défilement horizontal');
  check(await smallButtons() === 0, 'mobile : boutons du jeu assez grands');
  await p2.screenshot({ path: `${outDir}/check-phone.png` });
  // the tutorial card must not cover an open panel (the Trades panel is the tutorial's own step 2)
  const overlap = async (sel) => p2.evaluate((q) => {
    const a = document.querySelector('.tutorial'), b = document.querySelector(q);
    if (!a || !b || a.offsetParent === null || b.offsetParent === null) return false;
    const r = a.getBoundingClientRect(), o = b.getBoundingClientRect();
    return r.left < o.right && r.right > o.left && r.top < o.bottom && r.bottom > o.top;
  }, sel);
  await p2.click('[data-panel=villagers]');
  check(!(await overlap('.panel')), 'mobile : le tutoriel ne cache pas le panneau Métiers');
  check(await smallButtons() === 0, 'mobile : onglets assez grands');
  await p2.screenshot({ path: `${outDir}/check-phone-jobs.png` });
  await p2.click('[data-panel=villagers]');
  await p2.click('[data-panel=build]');
  await p2.click('[data-group=homes]'); await p2.click('[data-building=hut]');
  check(!(await overlap('.placing')), 'mobile : le tutoriel ne cache pas le bandeau de pose');
  // on a touch screen: one touch, then « Construire » (Axel, 02/12)
  const huts2 = () => p2.evaluate(() => window.__mt.state().buildings.filter((b) => b.type === 'hut').length);
  const before2 = await huts2();
  const spot3 = await p2.evaluate(() => window.__mt.findSpot('hut'));
  const pt3 = await p2.evaluate(([x, y]) => window.__mt.tileToClient(x, y), [spot3.x, spot3.y]);
  await p2.touchscreen.tap(pt3.x, pt3.y);
  await p2.waitForTimeout(150);
  check(await p2.locator('[data-place-build]').isVisible() && await p2.locator('[data-place-build]').getAttribute('aria-disabled') === 'false', 'mobile : après un toucher, le bouton Construire est prêt');
  await p2.screenshot({ path: `${outDir}/check-phone-build.png` });
  await p2.click('[data-place-build]');
  await p2.waitForTimeout(150);
  check(await huts2() === before2 + 1 && await p2.locator('.placing').isVisible() && await p2.locator('.placing .btn.ghost').textContent() === 'Terminé',
    'mobile : Construire bâtit là où le premier toucher a mis la cabane ; la pose continue jusqu’à « Terminé »');
  await p2.click('.placing .btn.ghost');
  check(await p2.locator('.placing').isHidden(), 'mobile : « Terminé » arrête la pose');
  // clearing by dragging one finger (revue ergonomie, 11/12): the preview, then « Défricher »
  const woods = await p2.evaluate(() => { const s = window.__mt.state(), m = s.map;
    for (let y = 0; y < m.size - 3; y++) for (let x = 0; x < m.size - 3; x++) {
      let ok = true;
      for (let dy = 0; dy < 3 && ok; dy++) for (let dx = 0; dx < 3 && ok; dx++) { const i = (y + dy) * m.size + x + dx; ok = m.owner[i] === 0 && m.terrain[i] === 2; }
      if (ok) { window.__mt.centerOn(x + 1, y + 1); return { x, y }; } // in plain view, between the bars
    }
    return null; });
  if (woods) {
    await p2.click('[data-panel=build]'); await p2.click('[data-group=land]'); await p2.click('[data-tool=clear]');
    const [a3, b3] = await Promise.all([[woods.x, woods.y], [woods.x + 2, woods.y + 2]].map((q) => p2.evaluate(([x, y]) => window.__mt.tileToClient(x, y), q)));
    const cdp = await p2.context().newCDPSession(p2);
    const touchAt = (type, q) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: q ? [{ x: q.x, y: q.y }] : [] });
    await touchAt('touchStart', a3);
    for (let k = 1; k <= 8; k++) await touchAt('touchMove', { x: a3.x + ((b3.x - a3.x) * k) / 8, y: a3.y + ((b3.y - a3.y) * k) / 8 });
    await touchAt('touchEnd');
    await p2.waitForTimeout(150);
    const sites0 = await p2.evaluate(() => window.__mt.state().buildings.filter((b) => b.type.startsWith('clear')).length);
    check(/9 arbres/.test(await p2.locator('[data-path-tool] .reason').textContent()) && await p2.locator('[data-path-go]').getAttribute('aria-disabled') === 'false' && sites0 === 0,
      'mobile : glisser un doigt sur la forêt montre le défrichage (9 arbres), rien n’est lancé avant le bouton');
    await p2.screenshot({ path: `${outDir}/check-phone-clear.png` });
    await p2.click('[data-path-go]');
    check(await p2.evaluate(() => window.__mt.state().buildings.filter((b) => b.type.startsWith('clear')).length) > 0, 'mobile : « Défricher » lance les chantiers');
    await p2.click('[data-path-tool] .btn.ghost');
  } else check(false, 'mobile : un bois de 3×3 à nous pour essayer le défrichage');
  await p2.click('[data-panel=build]');
  await p2.click('[data-group=homes]'); await p2.click('[data-building=hut]');
  await p2.click('.placing .btn');
  check(await p2.locator('.bar .btn:visible').count() === 5, 'mobile : la barre du bas a ses 5 boutons (6 à la ville)');
  await p2.click('[data-panel=village]');
  check(await p2.evaluate(() => document.documentElement.scrollWidth) <= 390, 'mobile : la page Village tient en largeur');
  await p2.screenshot({ path: `${outDir}/check-phone-village.png` });
  await p2.click('[data-panel=village]');
  await p2.click('[data-panel=diplomacy]');
  check(await p2.evaluate(() => document.documentElement.scrollWidth) <= 390, 'mobile : le panneau Diplomatie tient en largeur');
  check(await smallButtons() === 0, 'mobile : boutons de la diplomatie assez grands');
  await p2.screenshot({ path: `${outDir}/check-phone-diplomacy.png` });
  await p2.click('[data-panel=diplomacy]');
  await p2.evaluate(() => window.__mt.trigger('fever_family'));
  await p2.waitForSelector('.modal.event');
  check(await smallButtons() === 0, 'mobile : boutons de l’événement assez grands');
  check(await p2.evaluate(() => document.documentElement.scrollWidth) <= 390, 'mobile : l’événement tient en largeur');
  await p2.screenshot({ path: `${outDir}/check-phone-event.png` });
  await p2.evaluate(() => { const s = window.__mt.state(); s.events.pending = null; s.rank = 'city'; });
  await p2.waitForTimeout(400);
  const nav = await p2.evaluate(() => [...document.querySelectorAll('nav.bar button')].filter((b) => !b.hidden).map((b) => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }));
  check(nav.length === 6 && nav.every(Boolean), `mobile : les six boutons du bas tiennent dans l’écran à la ville (${nav.length})`);
  await p2.evaluate(() => { const s = window.__mt.state(); for (const n of s.neighbors) n.absorbed = 'union'; window.__mt.kingdom(true); window.__mt.kingdom(false); });
  await p2.click('[data-panel=village]');
  await p2.click('.panel .tab[data-tab="village:villages"]');
  await p2.waitForTimeout(300);
  check(await p2.locator('.dvillage').count() === 3 && await p2.evaluate(() => document.documentElement.scrollWidth) <= 390, 'mobile : l’onglet Villages tient en largeur');
  await p2.screenshot({ path: `${outDir}/check-phone-villages.png` });
  await phone.close();
} finally {
  await browser.close();
  await new Promise((r) => server.httpServer.close(r));
}

if (failures.length) { console.error(`\n${failures.length} échec(s)`); process.exit(1); }
console.log('\nTout est bon.');
