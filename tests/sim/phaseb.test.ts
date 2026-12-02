// Phase B of the faces' arcs (Axel, 02/12): buildings unlocked by the story, rents, the faces at war, the sack, the knowledge.
import { describe, expect, it } from 'vitest';
import { EVENTS } from '../../src/content/events';
import { bridgeSpan, canPlace, findSpot, placeBuilding } from '../../src/sim/build';
import { price } from '../../src/sim/diplomacy';
import { occupancy } from '../../src/sim/grid';
import { OWNER_HAMLET } from '../../src/sim/map';
import { marketPrice } from '../../src/sim/market';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '../../src/sim/calendar';
import { prodBonus, workerYield } from '../../src/sim/economy';
import { choicesOf, eligible, resolve, trigger } from '../../src/sim/events';
import { ensureKingdom } from '../../src/sim/kingdom';
import { ourStrength, taxAmount } from '../../src/sim/strength';
import { enemyForce, seasonalWar, startCampaign } from '../../src/sim/war';
import { armyStrength, soldiers } from '../../src/sim/army';
import { charterCost, worksCost } from '../../src/sim/domain';
import { townPrice } from '../../src/sim/caravans';
import { legacyMood, schoolOpen, seasonalLegacy, seasonalRents } from '../../src/sim/legacy';
import { makeVillager, newGame } from '../../src/sim/state';
import type { BuildingType, GameState, Rank, Role } from '../../src/sim/types';
import { fixedRng } from '../helpers';

const toDay = (s: GameState, d: number) => { s.tick = d * TICKS_PER_DAY; };
const def = (id: string) => EVENTS.find((d) => d.id === id)!;
/** that event is open, or waiting its turn */
const opened = (s: GameState, id: string) => s.events.pending?.id === id || s.events.scheduled.some((e) => e.id === id);
const at = (rank: Rank, day = 200) => { const s = newGame(1); s.rank = rank; toDay(s, day); s.res.gold = 900; s.res.food = 500; s.res.wood = 500; s.res.stone = 500; s.res.tools = 50; s.res.ashlar = 200; s.res.iron = 50; return s; };
/** Opens the event, makes the choice, closes it. */
const play = (s: GameState, id: string, choice: string, rng = fixedRng([0.5])) => {
  trigger(s, id);
  resolve(s, rng, EVENTS, choice);
  expect(s.events.pending?.choice, `${id}.${choice}`).toBe(choice);
  const out = s.events.pending?.outcome;
  s.events.pending = null;
  return out;
};
const add = (s: GameState, role: Role) => { const v = makeVillager(s, fixedRng([0.3]), { ageYears: 40, role }); s.villagers.push(v); return v; };
const crowd = (s: GameState, n: number) => { for (let i = 0; i < n; i++) s.villagers.push(makeVillager(s, fixedRng([0.3]), { ageYears: 30 })); };
/** A finished building of that type, where it fits. */
const standing = (s: GameState, type: BuildingType) => {
  s.flags[`unlock_${type}`] = true;
  const p = findSpot(s, type, true)!;
  const b = { id: s.nextId++, type, x: p.x, y: p.y, built: true, progress: 99 };
  s.buildings.push(b);
  return b;
};

describe('a building of the story: unlocked by its event', () => {
  it('cannot be placed before, can after; the player is told', () => {
    const s = at('hamlet', 60);
    const p = findSpot(s, 'storehouse', true)!; // a free 2×2 spot
    expect(canPlace(s, 'school', p.x, p.y)).toEqual({ ok: false, reason: 'locked' });
    play(s, 'friar_school', 'accept');
    expect(s.flags.unlock_school).toBe(true);
    expect(s.alerts.some((a) => a.key === 'alert.unlock' && a.params?.building === 'school')).toBe(true);
    expect(canPlace(s, 'school', p.x, p.y).ok).toBe(true);
    expect(placeBuilding(s, 'school', p.x, p.y)).not.toBeNull();
  });
});

describe('the school: open while it stands and Anselme is there', () => {
  it('+5 % on everything the trades make', () => {
    const s = at('hamlet', 60);
    play(s, 'friar_school', 'accept');
    expect(schoolOpen(s)).toBe(false); // unlocked, not built
    const base = workerYield(s, 'quarrier', undefined).stone!;
    standing(s, 'school');
    expect(schoolOpen(s)).toBe(true);
    expect(prodBonus(s)).toBeCloseTo(1.05);
    expect(workerYield(s, 'quarrier', undefined).stone).toBeCloseTo(base * 1.05);
    // Anselme gone: the door is shut
    s.villagers = s.villagers.filter((v) => v.role !== 'friar');
    expect(schoolOpen(s)).toBe(false);
    expect(prodBonus(s)).toBe(1);
  });
  it('teaches the children their letters each spring, only when open', () => {
    const s = at('hamlet', 64); // a spring day
    const kids = () => s.villagers.filter((v) => s.tick / TICKS_PER_DAY - v.birthDay < 14 * 32);
    seasonalLegacy(s);
    expect(kids().some((v) => v.traits.includes('lettered'))).toBe(false);
    play(s, 'friar_school', 'accept');
    standing(s, 'school');
    seasonalLegacy(s);
    expect(kids().length).toBeGreaterThan(0);
    expect(kids().every((v) => v.traits.includes('lettered'))).toBe(true);
  });
  it('an older game with the school keeps it without building it', () => {
    const s = at('village');
    s.flags.school = true;
    expect(schoolOpen(s)).toBe(true);
  });
});

describe('M6: rents and charges, each season', () => {
  const season = (s: GameState) => seasonalRents(s);
  it('the veterans\' pension is a charge each season, not a single payment', () => {
    const s = at('city');
    add(s, 'captain');
    play(s, 'veterans', 'pay');
    expect(s.rents?.pensions?.gold).toBe(-8);
    const g = s.res.gold;
    season(s);
    expect(s.res.gold).toBe(g - 8);
    s.res.gold = 3;
    season(s);
    expect(s.res.gold).toBe(0); // the treasury never goes below nothing
  });
  it('Aldric\'s pay as lieutenant stops when he is gone', () => {
    const s = at('city');
    add(s, 'captain');
    play(s, 'sergeant_captain', 'lieutenant');
    expect(s.rents?.lieutenant?.gold).toBe(-10);
    s.villagers = s.villagers.filter((v) => v.role !== 'ambitious');
    const g = s.res.gold;
    season(s);
    expect(s.res.gold).toBe(g);
    expect(s.rents?.lieutenant).toBeUndefined();
  });
  it('the banal mill: écus each season, a lasting gloom; or a small right; or nothing', () => {
    const s = at('bourg');
    add(s, 'miller');
    standing(s, 'mill');
    const mood = legacyMood(s);
    play(s, 'banal_mill', 'impose');
    expect(s.rents?.banal?.gold).toBe(12);
    expect(legacyMood(s)).toBe(mood - 2);
    const t = at('bourg'); add(t, 'miller'); standing(t, 'mill');
    play(t, 'banal_mill', 'small');
    expect(t.rents?.banal?.gold).toBe(5);
    expect(legacyMood(t)).toBe(mood);
  });
  it('Lambert back on his feet: a partner who brings écus each season', () => {
    const s = at('bourg');
    add(s, 'merchant');
    play(s, 'lambert_rises', 'welcome');
    expect(s.rents?.lambert?.gold).toBe(10);
  });
});

describe('Mahaut\'s bridge: across the river, from one of our banks to the other', () => {
  /** every tile ours (the river crosses the land), and the bridge of that kind unlocked */
  const riverSide = (kind: 'bridge' | 'woodbridge') => {
    const s = at('village');
    s.map.owner.fill(OWNER_HAMLET);
    s.flags[`unlock_${kind}`] = true;
    const n = s.map.size;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (canPlace(s, kind, x, y).ok) return { s, x, y };
    throw new Error('no bank');
  };
  it('stands on a bank and spans the water to a free bank; not elsewhere', () => {
    const { s, x, y } = riverSide('bridge');
    const span = bridgeSpan(s, x, y)!;
    expect(span.len).toBeGreaterThanOrEqual(2);
    expect(span.len).toBeLessThanOrEqual(6);
    const p = findSpot(s, 'storehouse', true)!; // dry land, far from the river
    expect(canPlace(s, 'bridge', p.x, p.y)).toEqual({ ok: false, reason: 'needsRiver' });
    const b = placeBuilding(s, 'bridge', x, y)!;
    expect(b.span).toEqual(span);
    // the far bank is taken by the bridge: nothing else is built there
    const occ = occupancy(s);
    expect(occ[(y + span.dy * span.len) * s.map.size + x + span.dx * span.len]).toBe(b.id);
  });
  it('sells dearer to the neighbours and at the market, never above what buying costs', () => {
    const { s, x, y } = riverSide('woodbridge');
    s.rank = 'bourg';
    const n = s.neighbors[0];
    n.relation = 100; n.temper = 'fair';
    const sell = price(s, n, 'cloth', 'sell'), market = marketPrice(s, 'cloth', 'sell');
    const b = placeBuilding(s, 'woodbridge', x, y)!;
    b.built = true;
    expect(price(s, n, 'cloth', 'sell')).toBeGreaterThan(sell);
    expect(price(s, n, 'cloth', 'sell')).toBeLessThan(price(s, n, 'cloth', 'buy'));
    expect(marketPrice(s, 'cloth', 'sell')).toBeGreaterThan(market);
  });
  it('the event: a bridge of stone or of wood enters the menu; no bridge, Mahaut sulks', () => {
    const s = at('village');
    play(s, 'mahaut_bridge', 'stone');
    expect(s.flags.unlock_bridge).toBe(true);
    const t = at('village');
    // the wooden bridge needs no story any more (Axel, 02/12): Mahaut only sighs
    const sigh = t.villagers.find((v) => v.role === 'carpenter')!.happiness;
    play(t, 'mahaut_bridge', 'wood');
    expect(t.villagers.find((v) => v.role === 'carpenter')!.happiness).toBe(sigh - 5);
    const u = at('village');
    const mood = u.villagers.find((v) => v.role === 'carpenter')!.happiness;
    play(u, 'mahaut_bridge', 'none');
    expect(u.villagers.find((v) => v.role === 'carpenter')!.happiness).toBe(mood - 15);
  });
  it('the flood carries off the wooden bridge (a ruin to raise again), and a life', () => {
    const { s, x, y } = riverSide('woodbridge');
    s.rank = 'bourg';
    const b = placeBuilding(s, 'woodbridge', x, y)!;
    b.built = true;
    const pop = s.villagers.length;
    play(s, 'flood', 'stone');
    expect(b.ruined).toBe(true);
    expect(s.villagers.length).toBe(pop - 1);
    expect(s.flags.unlock_bridge).toBe(true);
  });
});

describe('the hospice, the spire, the statue', () => {
  it('the hospice: paid by the burghers or by the chief; refused, Anselme is hurt', () => {
    const s = at('bourg');
    const g = s.res.gold;
    play(s, 'hospice', 'tax');
    expect(s.flags.unlock_hospice).toBe(true);
    expect(s.res.gold).toBe(g + 60);
    const t = at('bourg');
    play(t, 'hospice', 'purse');
    expect(t.flags.unlock_hospice).toBe(true);
    const u = at('bourg');
    const m = u.villagers.find((v) => v.role === 'friar')!.happiness;
    play(u, 'hospice', 'refuse');
    expect(u.flags.unlock_hospice).toBeUndefined();
    expect(u.villagers.find((v) => v.role === 'friar')!.happiness).toBe(m - 20);
  });
  it('standing: no more beggars, and one death fewer when the plague comes', () => {
    const s = at('city');
    expect(eligible(s, def('beggars'))).toBe(true);
    standing(s, 'hospice');
    expect(eligible(s, def('beggars'))).toBe(false);
    const deaths = (u: GameState) => { crowd(u, 10); const n = u.villagers.length; play(u, 'great_plague', 'wait'); return n - u.villagers.length; };
    expect(deaths(s)).toBe(deaths(at('city')) - 1);
  });
  it('the spire: Mahaut climbs (half the time she falls), or her apprentice does; either way the church has its spire', () => {
    const s = at('city');
    standing(s, 'church');
    play(s, 'spire', 'climb', fixedRng([0.2]));
    expect(s.flags.spire).toBe(true);
    expect(s.villagers.some((v) => v.role === 'carpenter')).toBe(true);
    expect(legacyMood(s)).toBeGreaterThanOrEqual(2);
    const t = at('city');
    standing(t, 'church');
    play(t, 'spire', 'climb', fixedRng([0.8]));
    expect(t.flags.spire).toBe(true);
    expect(t.villagers.some((v) => v.role === 'carpenter')).toBe(false);
  });
  it('the statue: happiness +3 for all while it stands', () => {
    const s = at('kingdom');
    const m = legacyMood(s);
    standing(s, 'statue');
    expect(legacyMood(s)).toBe(m + 3);
  });
});

describe('Thibaut: serving two masters', () => {
  it('the arrangement: a third off the tax, until the king finds out; then he flees to us', () => {
    const s = at('village');
    const tax = taxAmount(s).gold;
    play(s, 'bailiff_deal', 'pay');
    expect(taxAmount(s).gold).toBe(Math.round(tax * 2 / 3));
    expect(s.events.scheduled.some((e) => e.id === 'deal_found')).toBe(true);
    const king = s.lord.relation;
    play(s, 'deal_found', 'endure');
    expect(s.lord.relation).toBe(king - 30);
    expect(taxAmount(s).gold).toBe(tax);
    s.rank = 'bourg';
    expect(eligible(s, def('bailiff_flees'))).toBe(true);
    play(s, 'bailiff_flees', 'shelter');
    expect(s.flags.thibaut_friend).toBe(true);
    expect(s.flags.thibaut_advisor).toBe(true);
  });
  it('refused, he esteems you; denounced, the king is pleased and Thibaut disgraced', () => {
    const s = at('village');
    play(s, 'bailiff_deal', 'refuse');
    expect(s.flags.thibaut_friend).toBe(true);
    const t = at('village');
    const king = t.lord.relation;
    play(t, 'bailiff_deal', 'denounce');
    expect(t.lord.relation).toBe(king + 15);
    expect(t.flags.thibaut_disgraced).toBe(true);
  });
});

describe('M2: the faces at war', () => {
  /** a town at war with the capital (or another town), the army at that stage */
  const war = (town: 'capital' | 'mine', stage: 'march' | 'battle' | 'siege') => {
    const s = at('city');
    ensureKingdom(s);
    s.kingdom!.campaign = { town, depart: 200, arrive: 205, villageMen: 0, bonus: 0, k: 1, stage };
    return s;
  };
  const shown = (s: GameState, id: string) => choicesOf(s, def(id)).map((c) => c.id);
  it('faces do not march as plain soldiers: they stay to lead their own charge', () => {
    const s = at('city');
    ensureKingdom(s);
    standing(s, 'arsenal');
    crowd(s, 4);
    for (const v of s.villagers.filter((x) => x.role === null || x.role === 'ambitious')) v.job = 'soldier';
    expect(startCampaign(s, 'mine').ok).toBe(true);
    expect(s.villagers.some((v) => v.role === 'ambitious')).toBe(true);
  });
  it('the keys of the capital: Thibaut, a friend, opens a postern; the capital falls without a siege', () => {
    const s = war('capital', 'battle');
    expect(shown(s, 'campaign_battle')).not.toContain('keys');
    s.flags.thibaut_friend = true;
    expect(shown(war('mine', 'battle'), 'campaign_battle')).not.toContain('keys');
    play(s, 'campaign_battle', 'keys');
    expect(s.rank).toBe('kingdom');
  });
  it('Aldric\'s oath, or Bertrand\'s breach: the capital falls, the hero dies, his statue can be raised', () => {
    const s = war('capital', 'siege');
    s.flags.aldric_loyal = true;
    expect(shown(s, 'campaign_siege')).toContain('oath');
    play(s, 'campaign_siege', 'oath');
    expect(s.rank).toBe('kingdom');
    expect(s.villagers.some((v) => v.role === 'ambitious')).toBe(false);
    expect(s.flags.unlock_statue).toBe(true);
    expect(s.flags.hero_aldric).toBe(true);
    const t = war('capital', 'siege');
    add(t, 'captain');
    play(t, 'campaign_siege', 'breach');
    expect(t.rank).toBe('kingdom');
    expect(t.villagers.some((v) => v.role === 'captain')).toBe(false);
    expect(t.flags.hero_bertrand).toBe(true);
  });
  it('Garin\'s band joins the army: stronger, but the king\'s men call you a brigand', () => {
    const s = war('mine', 'march');
    expect(shown(s, 'campaign_prepare')).not.toContain('garin');
    s.flags.garin_ally = true;
    const king = s.lord.relation;
    play(s, 'campaign_prepare', 'garin');
    expect(s.kingdom!.campaign!.bonus).toBe(15);
    expect(s.lord.relation).toBe(king - 10);
    expect(s.flags.brigand_king).toBe(true);
  });
  it('melting the bell: the walls hold better, the bell is gone and Bérenger furious', () => {
    const s = at('city');
    ensureKingdom(s);
    s.kingdom!.besieger = 'fort';
    add(s, 'smith');
    s.flags.bell = true;
    const priest = add(s, 'priest');
    const m = priest.happiness;
    // a besieger half again as strong as we are: held with the bell's iron, not without
    s.kingdom!.towns.find((x) => x.kind === 'fort')!.strength = ourStrength(s) * 1.5;
    const t = structuredClone(s);
    expect(play(t, 'town_siege', 'hold')).toBe('else');
    expect(play(s, 'town_siege', 'bell')).toBe('then');
    expect(s.flags.bell).toBe(false);
    expect(priest.happiness).toBe(m - 20);
  });
});

describe('M3: the sack, and the grudge of a town held down', () => {
  const taken = (how: 'assault' | 'starve' | 'negotiate') => {
    const s = at('city');
    ensureKingdom(s);
    s.kingdom!.campaign = { town: 'mine', depart: 200, arrive: 205, villageMen: 0, bonus: 0, k: 1, stage: 'siege' };
    play(s, 'campaign_siege', how);
    return { s, town: s.kingdom!.towns.find((t) => t.kind === 'mine')! };
  };
  const nextSeason = (s: GameState, years: number) => { s.tick += years * DAYS_PER_YEAR * TICKS_PER_DAY; };
  it('a town taken by force holds a grudge, and the soldiers want to sack it', () => {
    const { s, town } = taken('assault');
    expect(town.resent).toBe(1);
    expect(opened(s, 'town_sack')).toBe(true);
    expect(taken('negotiate').town.resent ?? 0).toBe(0);
  });
  it('sacked: écus at once, a deeper grudge, less tribute; spared: no grudge, more tribute', () => {
    const { s, town } = taken('assault');
    const g = s.res.gold;
    play(s, 'town_sack', 'pillage');
    expect(s.res.gold).toBe(g + Math.round(town.wealth / 2));
    expect(town.resent).toBe(2);
    const g2 = s.res.gold;
    seasonalWar(s);
    expect(s.res.gold - g2).toBe(30);
    const o = taken('assault');
    play(o.s, 'town_sack', 'forbid');
    expect(o.town.resent).toBe(0);
    const g3 = o.s.res.gold;
    seasonalWar(o.s);
    expect(o.s.res.gold - g3).toBe(50);
  });
  it('a town with a grudge rises after three years without a new conquest (two if sacked)', () => {
    const { s, town } = taken('assault');
    s.events.pending = null; s.events.scheduled = [];
    nextSeason(s, 2);
    seasonalWar(s);
    expect(s.kingdom!.rebel).toBeUndefined();
    nextSeason(s, 1);
    seasonalWar(s);
    expect(s.kingdom!.rebel).toBe('mine');
    expect(opened(s, 'town_revolt')).toBe(true);
    s.events.pending = null;
    play(s, 'town_revolt', 'release');
    expect(town.status).toBe('free');
    const t = taken('assault');
    play(t.s, 'town_sack', 'pillage');
    t.s.events.scheduled = [];
    nextSeason(t.s, 2);
    seasonalWar(t.s);
    expect(t.s.kingdom!.rebel).toBe('mine');
  });
  it('a new conquest keeps the others quiet; appeasing buys time', () => {
    const { s, town } = taken('assault');
    s.events.pending = null; s.events.scheduled = [];
    nextSeason(s, 2);
    s.kingdom!.lastConquest = s.tick / TICKS_PER_DAY;
    nextSeason(s, 1);
    seasonalWar(s);
    expect(s.kingdom!.rebel).toBeUndefined();
    nextSeason(s, 2);
    seasonalWar(s);
    expect(s.kingdom!.rebel).toBe('mine');
    s.events.pending = null;
    play(s, 'town_revolt', 'appease');
    expect(town.resent).toBe(0);
    expect(town.status).not.toBe('free');
  });
});

describe('M7: what was learnt', () => {
  it('the school\'s children grown: a clerk makes charters and works a third cheaper', () => {
    const s = at('city');
    ensureKingdom(s);
    expect(eligible(s, def('school_children'))).toBe(false);
    standing(s, 'school');
    expect(eligible(s, def('school_children'))).toBe(true);
    expect(charterCost(s)).toBe(150);
    play(s, 'school_children', 'hire');
    expect(charterCost(s)).toBe(100);
    expect(worksCost(s, 'chapel')).toBe(67);
    const t = at('city');
    t.flags.thibaut_advisor = true; // Thibaut, sheltered, knows the court's ways too
    expect(charterCost(t)).toBe(100);
  });
  it('Ysabeau\'s steel: kept, better tools and soldiers; sold, écus; given to the king, his favour and stronger foes', () => {
    const s = at('city');
    ensureKingdom(s);
    add(s, 'smith');
    standing(s, 'forge');
    crowd(s, 3);
    for (const v of s.villagers.filter((x) => x.role === null)) v.job = 'soldier';
    const army = armyStrength(s), k = prodBonus(s);
    play(s, 'steel_secret', 'keep');
    expect(armyStrength(s)).toBe(army + soldiers(s).length);
    expect(prodBonus(s)).toBeCloseTo(k + 0.05);
    const t = at('city'); ensureKingdom(t); add(t, 'smith'); standing(t, 'forge');
    const g = t.res.gold;
    play(t, 'steel_secret', 'guild');
    expect(t.res.gold).toBe(g + 120);
    const u = at('city'); ensureKingdom(u); add(u, 'smith'); standing(u, 'forge');
    const foe = enemyForce(u, 'fort'), king = u.lord.relation;
    play(u, 'steel_secret', 'king');
    expect(u.lord.relation).toBe(king + 20);
    expect(enemyForce(u, 'fort')).toBeCloseTo(foe * 1.1);
  });
});

describe('caravans: no profit in buying and selling back at the same town', () => {
  it('a town sells its goods dearer than it buys them back (the port\'s spices: inverted, Axel 02/12)', () => {
    const s = at('city');
    ensureKingdom(s);
    for (const t of s.kingdom!.towns) t.relation = 100;
    s.lord.relation = 100;
    for (const kind of ['port', 'fort', 'mine', 'capital'] as const)
      for (const r of ['spice', 'iron', 'tools', 'stone', 'ashlar', 'cloth', 'food'] as const) {
        const buy = townPrice(s, kind, r, 'buy'), sell = townPrice(s, kind, r, 'sell')!;
        if (buy !== null) expect(sell, `${kind} ${r}`).toBeLessThan(buy);
      }
    expect(townPrice(s, 'port', 'spice', 'buy')).toBeGreaterThan(townPrice(s, 'port', 'spice', 'sell')!);
  });
});
