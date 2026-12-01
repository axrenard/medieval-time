// A scripted "reasonable player" for balance: plays whole games from the founding, with the real rules.
// Usage (in site/): node scripts/bot.mjs <years> <seeds, e.g. 1,2,3>
import { createServer } from 'vite';
import { writeFileSync } from 'node:fs';
const sv = await createServer({ root: process.cwd(), server: { middlewareMode: true }, logLevel: 'silent' });
const L = (p) => sv.ssrLoadModule(p);
const { newGame } = await L('/src/sim/state.ts');
const { step } = await L('/src/sim/tick.ts');
const { findSpot, placeBuilding, upgradeHut, upgradeHouse } = await L('/src/sim/build.ts');
const { setJobTarget, jobCapacity, workforce } = await L('/src/sim/jobs.ts');
const { dayOf, seasonOf, TICKS_PER_DAY } = await L('/src/sim/calendar.ts');
const { averageHappiness } = await L('/src/sim/population.ts');
const { housingCapacity } = await L('/src/sim/housing.ts');
const { storageCapacity, dailyBalance, forestFactor } = await L('/src/sim/economy.ts');
const { canPlace } = await L('/src/sim/build.ts');
const { EVENTS } = await L('/src/content/events.ts');
const { choicesOf, choiceAllowed, resolve, dismiss } = await L('/src/sim/events.ts');
const { intendant, stewardWait, trade, gift, ally, proposeUnion, conquer, ourStrength, ABSORB } = await L('/src/sim/diplomacy.ts');
const { clearCommons, buildPalisade, buildWall } = await L('/src/sim/territory.ts');
const { marketTrade } = await L('/src/sim/market.ts');
const { cityGoal } = await L('/src/sim/bourg.ts');
const { createRng } = await L('/src/sim/rng.ts');
const { serialize } = await L('/src/sim/save.ts');
const { foundVillage, freeSites, villagesOf, setVillageTax } = await L('/src/sim/domain.ts');
const { sendCaravan, caravansOf } = await L('/src/sim/caravans.ts');
const { startCampaign, campaignForce, enemyForce, campaignOf } = await L('/src/sim/war.ts');

const YEARS = Number(process.argv[2] ?? 5);
const PREFER = { lord_letter: 'pay', lord_tax: 'gold', royal_tax: 'gold', lord_envoy: 'welcome', miller_settles: 'welcome', smith_settles: 'welcome', families_come: 'welcome', winter_cloaks: 'give', chapel_bell: 'cast',
  charter: 'buy', burghers_riot: 'yield', village_revolt: 'concede', royal_war: 'pay', captain_settles: 'welcome', campaign_prepare: 'engines', campaign_battle: 'charge', campaign_siege: 'assault', town_siege: 'hold', militia_call: 'arm', night_watch: 'set', fair: 'cloth', church_consecration: 'feast', merchant_repay: 'repay', bourg_levy: 'gold', brigands: 'hunt' };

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
    const pop = s.villagers.length, beds = housingCapacity(s), v = s.rank !== 'hamlet', b = s.rank === 'bourg' || s.rank === 'city';
    if (beds - pop < 3) tryBuild('hut');
    if (!count('field')) tryBuild('field');
    if (!count('woodcutter')) tryBuild('woodcutter');
    if (count('hut') >= 4 && !count('storehouse')) tryBuild('storehouse');
    if (count('storehouse') && !count('hunter')) tryBuild('hunter');
    if (count('hunter') && !count('workshop')) tryBuild('workshop');
    if (count('workshop') && count('field') < 2) tryBuild('field');
    if (count('workshop') && !count('quarry')) tryBuild('quarry');
    if (count('quarry') && !count('well')) tryBuild('well');
    if (count('well') && !count('chapel')) tryBuild('chapel');
    if (count('chapel') && s.res.stone > 40 && storageCapacity(s) < 400 && count('storehouse') < 2) tryBuild('storehouse');
    if (pop > 18 && count('field') < 3) tryBuild('field');
    // enough granaries for a winter: about 12 food a head
    if (count('chapel') && storageCapacity(s) < pop * 12 && s.res.stone > 15) tryBuild('storehouse');
    if (count('storehouse') && count('woodcutter') < 2) tryBuild('woodcutter');
    if (pop > 24 && count('woodcutter') < 3) tryBuild('woodcutter');
    if (v) {
      for (const t of ['pasture', 'weaver', 'brewery', 'mill', 'field', 'mine', 'forge']) if (!count(t)) { tryBuild(t); break; }
      if (pop > 38 && count('brewery') < 2 && count('forge')) tryBuild('brewery');
      if (pop > 38 && count('pasture') < 2 && count('forge')) tryBuild('pasture');
      if (pop > 38 && count('weaver') < 2 && count('pasture') >= 2) tryBuild('weaver');
      if (pop > 30 && count('field') < Math.ceil(pop / 11)) tryBuild('field');
      const hut = s.buildings.find((b) => b.type === 'hut' && b.built);
      if (hut && s.res.cloth >= 3 && s.res.beer >= 3 && s.res.wood > 80) upgradeHut(s, hut.id);
      if (s.res.wood > 150 && s.res.tools > 8 && (stats.cleared ?? 0) < 2 && clearCommons(s).ok) stats.cleared = (stats.cleared ?? 0) + 1;
      // ---- sell the surplus to the neighbours (one lot every other day)
      const buyer = s.neighbors.find((n) => !n.absorbed);
      if (buyer) for (const r of ['cloth', 'beer', 'tools', 'stone']) if (s.res[r] > (r === 'tools' ? 30 : 60) && trade(s, buyer.id, r, 'sell').ok) break;
      // ---- towards the bourg: befriend and join the neighbours, or take the warlike ones
      for (const n of s.neighbors.filter((x) => !x.absorbed)) {
        if (n.allied && n.relation >= ABSORB.unionRelation) proposeUnion(s, n.id);
        else if (!n.allied && n.relation >= 40) ally(s, n.id);
        else if (n.temper === 'warlike' && ourStrength(s) > n.strength * ABSORB.conquestFactor * 1.15) conquer(s, n.id, rng);
        else if (s.res.gold > 40) gift(s, n.id);
      }
      if (!s.flags.palisade && s.res.wood > 160) buildPalisade(s);
    }
    if (b) {
      for (const t of ['bakery', 'stonecutter', 'guild']) if (!count(t)) { tryBuild(t); break; }
      if (count('stonecutter', true) && s.res.ashlar >= 70 && !count('church')) tryBuild('church');
      if (count('church') && count('guild') < 3 && s.res.gold > 80) tryBuild('guild');
      if (pop > 40 && count('bakery') < 2) tryBuild('bakery');
      if (count('church', true) && !s.flags.wall) buildWall(s);
      // the burghers: houses enlarged into stone houses when there is bread, cloth and beer
      const house = s.buildings.find((b) => b.type === 'house' && b.built);
      if (house && s.res.bread >= 5 && s.res.cloth >= 5 && s.res.beer >= 5 && s.res.ashlar > 20) upgradeHouse(s, house.id);
      s.taxRate = averageHappiness(s) > 70 ? 'normal' : 'low';
      // the market: sell what piles up
      for (const r of ['cloth', 'beer', 'wood', 'stone', 'food']) if (s.res[r] > storageCapacity(s) * 0.8) marketTrade(s, r, 'sell');
      if (s.res.tools < 5 && s.res.gold > 120) marketTrade(s, 'tools', 'buy');
      // gold buys food before a famine
      if (s.res.food < pop * 4 && s.res.gold > 100) for (let i = 0; i < 3; i++) marketTrade(s, 'food', 'buy');
    }
    // ---- the town: villages, caravans, soldiers, arsenal, campaigns
    const town = s.rank === 'city' || s.rank === 'kingdom';
    if (town && s.kingdom) {
      if (s.res.gold > 500 && freeSites(s).length) foundVillage(s, freeSites(s)[0], rng);
      for (const vil of villagesOf(s)) setVillageTax(s, vil.id, vil.mood > 60 ? 'high' : vil.mood < 40 ? 'low' : 'normal');
      if (!count('barracks') && s.res.gold > 300 && s.res.iron > 20) tryBuild('barracks');
      if (count('barracks', true) && !count('arsenal') && s.res.gold > 900 && s.res.iron > 40 && s.res.ashlar > 60) tryBuild('arsenal');
      if (!count('keep') && s.res.gold > 600 && s.res.ashlar > 80) tryBuild('keep');
      if (!count('prison') && s.res.gold > 200 && s.res.ashlar > 20) tryBuild('prison');
      if (!caravansOf(s).length && s.res.cloth > 60) sendCaravan(s, 'port', 'road', { cloth: 3 }, { spice: 1 }, 0);
      const target = s.kingdom.towns.filter((t) => t.status !== 'dominated' && (t.kind !== 'capital' || s.kingdom.towns.every((x) => x.kind === 'capital' || x.status === 'dominated')))
        .sort((a, b) => a.strength - b.strength)[0];
      if (target && !campaignOf(s) && campaignForce(s) > enemyForce(s, target.kind) * 1.2) { const r = startCampaign(s, target.kind); if (r.ok) stats.log.push(`  campagne contre ${target.name} (${target.kind})`); }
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
      want.brewer = winter && s.res.food < 400 ? 0 : jobCapacity(s, 'brewer'); want.miller = jobCapacity(s, 'miller');
      want.miner = Math.min(jobCapacity(s, 'miner'), s.rank === 'city' ? 3 : 1); want.smith = Math.min(jobCapacity(s, 'smith'), s.res.iron > 3 ? 1 : 0);
    }
    if (b) { want.baker = s.res.bread > 120 ? 0 : jobCapacity(s, 'baker'); want.mason = Math.min(jobCapacity(s, 'mason'), s.res.stone > 30 ? 2 : 0); want.quarrier = jobCapacity(s, 'quarrier'); }
    // keep two free hands while something is being built (they are the builders)
    let left = adults - (sites() ? 2 : 0);
    if (s.rank === 'city') want.soldier = jobCapacity(s, 'soldier');
    for (const j of ['farmer', 'woodcutter', 'hunter', 'quarrier', 'miller', 'baker', 'mason', 'artisan', 'shepherd', 'weaver', 'brewer', 'miner', 'smith', 'soldier']) { const n = Math.max(0, Math.min(want[j] ?? 0, left)); setJobTarget(s, j, n); left -= n; }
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
    if (s.rank !== 'hamlet' && stats.village === null) stats.village = dayOf(s.tick);
    if (b && stats.bourg === undefined) stats.bourg = dayOf(s.tick);
    if (s.rank === 'city' && stats.city === undefined) stats.city = dayOf(s.tick);
    if (s.rank === 'kingdom' && stats.kingdom === undefined) stats.kingdom = dayOf(s.tick);
    const d = dayOf(s.tick);
    if (d % 8 === 0) {
      const bal = dailyBalance(s);
      stats.log.push(`${['Pri', 'Été', 'Aut', 'Hiv'][seasonOf(d)]}${Math.floor(d / 32) + 1} p${s.villagers.length}/${housingCapacity(s)} h${Math.round(averageHappiness(s))} f${Math.round(s.res.food)}(${(bal.made.food - bal.used.food).toFixed(0)}) w${Math.round(s.res.wood)} st${Math.round(s.res.stone)} t${Math.round(s.res.tools)} g${Math.round(s.res.gold)}${v ? ` c${s.res.cloth.toFixed(0)} b${s.res.beer.toFixed(0)} i${s.res.iron.toFixed(0)}` : ''} ${s.rank[0].toUpperCase()}${b ? ` br${s.res.bread.toFixed(0)} as${s.res.ashlar.toFixed(0)} goal[${cityGoal(s).filter((g) => g.done).map((g) => g.id)}] abs${s.neighbors.filter((n) => n.absorbed).length}` : v ? ` abs${s.neighbors.filter((n) => n.absorbed).length} rel[${s.neighbors.map((n) => `${n.temper[0]}${Math.round(n.relation)}${n.allied ? "A" : ""}${n.absorbed ? "X" : ""}s${n.strength}`)}] us${Math.round(ourStrength(s))}` : ''} F${count('field', true)} WC${count('woodcutter', true)} sites${sites()} farmers${s.villagers.filter((x) => x.job === 'farmer').length}/${adults}`);
    }
  }
  const deaths = s.chronicle.filter((e) => /death|winter\.deaths/.test(e.key)).length;
  // DUMP=file: keep the end of the game as a save (to look at it in the browser)
  if (process.env.DUMP) writeFileSync(process.env.DUMP, serialize(s));
  if (process.env.CHRON) for (const e of s.chronicle.filter((e) => e.day >= Number(process.env.CHRON))) console.log("  ", e.day, e.key, JSON.stringify(e.params ?? {}));
  return { seed, bourg: stats.bourg, city: stats.city, kingdom: stats.kingdom, towns: s.kingdom?.towns.map((t) => `${t.kind}:${t.status}`).join(' '), villages: s.kingdom?.villages.length, village: stats.village, hungryDays: stats.hungryDays, deathsEntries: deaths, pop: s.villagers.length, houses: count('house'), buildings: s.buildings.length, log: stats.log };
}

for (const seed of (process.argv[3] ?? '1,2,3').split(',').map(Number)) {
  const r = play(seed);
  console.log(`\n== seed ${r.seed}: village au jour ${r.village}, bourg ${r.bourg}, ville ${r.city}, royaume ${r.kingdom}, villes [${r.towns}], villages ${r.villages}, jours de faim ${r.hungryDays}, pop finale ${r.pop}, maisons ${r.houses}`);
  console.log(r.log.join('\n'));
}
await sv.close();
