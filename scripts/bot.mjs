// A scripted "reasonable player" for balance: plays whole games from the founding, with the real rules.
// Usage (in site/): node scripts/bot.mjs <years> <seeds, e.g. 1,2,3>
import { createServer } from 'vite';
const sv = await createServer({ root: process.cwd(), server: { middlewareMode: true }, logLevel: 'silent' });
const L = (p) => sv.ssrLoadModule(p);
const { newGame } = await L('/src/sim/state.ts');
const { step } = await L('/src/sim/tick.ts');
const { findSpot, placeBuilding, upgradeHut } = await L('/src/sim/build.ts');
const { setJobTarget, jobCapacity, workforce } = await L('/src/sim/jobs.ts');
const { dayOf, seasonOf, TICKS_PER_DAY } = await L('/src/sim/calendar.ts');
const { averageHappiness } = await L('/src/sim/population.ts');
const { housingCapacity } = await L('/src/sim/housing.ts');
const { storageCapacity, dailyBalance, forestFactor } = await L('/src/sim/economy.ts');
const { canPlace } = await L('/src/sim/build.ts');
const { EVENTS } = await L('/src/content/events.ts');
const { choicesOf, choiceAllowed, resolve, dismiss } = await L('/src/sim/events.ts');
const { intendant, stewardWait } = await L('/src/sim/diplomacy.ts');
const { clearCommons } = await L('/src/sim/territory.ts');
const { createRng } = await L('/src/sim/rng.ts');

const YEARS = Number(process.argv[2] ?? 5);
const PREFER = { lord_letter: 'pay', lord_tax: 'gold', lord_envoy: 'welcome', miller_settles: 'welcome', smith_settles: 'welcome', families_come: 'welcome', winter_cloaks: 'give', chapel_bell: 'cast' };

function play(seed) {
  const s = newGame(seed); const rng = createRng(seed * 7);
  s.tutorial.skipped = true;
  const count = (t, built = false) => s.buildings.filter((b) => b.type === t && (!built || b.built)).length;
  const sites = () => s.buildings.filter((b) => !b.built && !b.ruined).length;
  const tryBuild = (t) => {
    if (sites() >= 2) return false;
    let p = findSpot(s, t);
    // like a careful player: the woodcutter and the hunter where the forest is thickest
    if (p && (t === 'woodcutter' || t === 'hunter')) {
      let best = -1;
      for (let y = 40; y < 90; y++) for (let x = 40; x < 90; x++) {
        if (!canPlace(s, t, x, y).ok) continue;
        const f = forestFactor(s, { id: -1, type: t, x, y, built: false, progress: 0 });
        if (f > best) { best = f; p = { x, y }; }
      }
    }
    if (p) return !!placeBuilding(s, t, p.x, p.y);
    // no fertile land left: amend a patch of grass first
    if (t === 'field' && !s.buildings.some((b) => b.type === 'fertilize')) { const q = findSpot(s, 'fertilize'); if (q) placeBuilding(s, 'fertilize', q.x, q.y); }
    return false;
  };
  const stats = { village: null, deaths: 0, starve: 0, cold: 0, hungryDays: 0, coldDays: 0, log: [] };
  const deathsBefore = () => s.chronicle.length;
  for (let day = 0; day < YEARS * 32; day++) {
    // ---- build order
    const pop = s.villagers.length, beds = housingCapacity(s), v = s.rank === 'village';
    if (beds - pop < 3) tryBuild('hut');
    if (!count('field')) tryBuild('field');
    if (!count('woodcutter')) tryBuild('woodcutter');
    if (count('hut') >= 3 && !count('storehouse')) tryBuild('storehouse');
    if (count('storehouse') && !count('hunter')) tryBuild('hunter');
    if (count('hunter') && !count('workshop')) tryBuild('workshop');
    if (count('workshop') && count('field') < 2) tryBuild('field');
    if (count('workshop') && !count('quarry')) tryBuild('quarry');
    if (count('quarry') && !count('well')) tryBuild('well');
    if (count('well') && !count('chapel')) tryBuild('chapel');
    if (count('chapel') && s.res.stone > 40 && storageCapacity(s) < 400 && count('storehouse') < 2) tryBuild('storehouse');
    if (pop > 18 && count('field') < 3) tryBuild('field');
    if (count('storehouse') && count('woodcutter') < 2) tryBuild('woodcutter');
    if (pop > 24 && count('woodcutter') < 3) tryBuild('woodcutter');
    if (v) {
      for (const t of ['pasture', 'weaver', 'brewery', 'mill', 'field', 'mine', 'forge']) if (!count(t)) { tryBuild(t); break; }
      if (pop > 38 && count('brewery') < 2 && count('forge')) tryBuild('brewery');
      if (pop > 38 && count('pasture') < 2 && count('forge')) tryBuild('pasture');
      if (pop > 38 && count('weaver') < 2 && count('pasture') >= 2) tryBuild('weaver');
      if (pop > 30 && count('field') < 4) tryBuild('field');
      const hut = s.buildings.find((b) => b.type === 'hut' && b.built);
      if (hut && s.res.cloth >= 3 && s.res.beer >= 3 && s.res.wood > 80) upgradeHut(s, hut.id);
      if (s.res.wood > 150 && s.res.tools > 8) clearCommons(s);
    }
    // ---- steward: sell surplus wood when short of écus (hamlet)
    if (!stewardWait(s) && s.res.gold < 25 && s.res.wood > 120) intendant(s, 'wood', 'sell');
    if (!stewardWait(s) && s.res.tools < 3 && s.res.gold > 90) intendant(s, 'tools', 'buy');
    // ---- jobs: food first, then wood, then the rest
    const adults = workforce(s).length;
    const want = {};
    const winter = seasonOf(dayOf(s.tick)) === 3;
    want.farmer = Math.min(jobCapacity(s, 'farmer'), Math.ceil(adults * (s.res.food > 300 ? 0.28 : 0.4)));
    want.hunter = Math.min(jobCapacity(s, 'hunter'), 2);
    want.woodcutter = Math.min(jobCapacity(s, 'woodcutter'), s.res.wood > 300 ? 2 : Math.min(4, Math.max(2, Math.ceil(adults * 0.25))) + (s.res.wood < 60 ? 2 : 0));
    want.quarrier = Math.min(jobCapacity(s, 'quarrier'), s.res.stone < 80 ? 2 : 1);
    if (s.res.tools < 6 && count('workshop') < 2 && count('chapel')) tryBuild('workshop');
    want.artisan = Math.min(jobCapacity(s, 'artisan'), s.res.tools < 10 ? 4 : 1);
    if (v) {
      want.shepherd = jobCapacity(s, 'shepherd'); want.weaver = jobCapacity(s, 'weaver');
      want.brewer = jobCapacity(s, 'brewer'); want.miller = jobCapacity(s, 'miller');
      want.miner = Math.min(jobCapacity(s, 'miner'), 1); want.smith = Math.min(jobCapacity(s, 'smith'), s.res.iron > 3 ? 1 : 0);
    }
    // keep two free hands while something is being built (they are the builders)
    let left = adults - (sites() ? 2 : 0);
    for (const j of ['farmer', 'woodcutter', 'hunter', 'quarrier', 'artisan', 'miller', 'shepherd', 'weaver', 'brewer', 'miner', 'smith']) { const n = Math.max(0, Math.min(want[j] ?? 0, left)); setJobTarget(s, j, n); left -= n; }
    // ---- a day of play
    for (let k = 0; k < TICKS_PER_DAY; k++) {
      step(s);
      const ev = s.events.pending;
      if (ev && ev.choice === null) {
        const def = EVENTS.find((x) => x.id === ev.id);
        const ok = def ? choicesOf(s, def).filter((c) => choiceAllowed(s, def, c)) : [];
        const pref = ev.id === 'lord_tax' && s.res.gold < 40 ? 'food' : PREFER[ev.id];
        const pick = ok.find((c) => c.id === pref) ?? (ev.id === 'lord_tax' ? ok.find((c) => c.id === 'food') : null) ?? (ok.length ? rng.pick(ok) : null);
        if (pick) resolve(s, rng, EVENTS, pick.id); else s.events.pending = null;
        dismiss(s);
      }
      if (s.ended) break;
    }
    if (s.today.hungry) stats.hungryDays++;
    if (s.ended) { stats.log.push('FIN (plus personne)'); break; }
    if (s.rank === 'village' && stats.village === null) stats.village = dayOf(s.tick);
    const d = dayOf(s.tick);
    if (d % 8 === 0) {
      const b = dailyBalance(s);
      stats.log.push(`${['Pri', 'Été', 'Aut', 'Hiv'][seasonOf(d)]}${Math.floor(d / 32) + 1} p${s.villagers.length}/${housingCapacity(s)} h${Math.round(averageHappiness(s))} f${Math.round(s.res.food)}(${(b.made.food - b.used.food).toFixed(0)}) w${Math.round(s.res.wood)} st${Math.round(s.res.stone)} t${Math.round(s.res.tools)} g${Math.round(s.res.gold)}${v ? ` c${s.res.cloth.toFixed(0)} b${s.res.beer.toFixed(0)} i${s.res.iron.toFixed(0)}` : ''} ${s.rank === 'village' ? 'V' : 'H'} F${count('field', true)} WC${count('woodcutter', true)} sites${sites()} farmers${s.villagers.filter((x) => x.job === 'farmer').length}/${adults}`);
    }
  }
  const deaths = s.chronicle.filter((e) => /death|winter\.deaths/.test(e.key)).length;
  return { seed, village: stats.village, hungryDays: stats.hungryDays, deathsEntries: deaths, pop: s.villagers.length, houses: count('house'), buildings: s.buildings.length, log: stats.log };
}

for (const seed of (process.argv[3] ?? '1,2,3').split(',').map(Number)) {
  const r = play(seed);
  console.log(`\n== seed ${r.seed}: village au jour ${r.village}, jours de faim ${r.hungryDays}, pop finale ${r.pop}, maisons ${r.houses}`);
  console.log(r.log.join('\n'));
}
await sv.close();
