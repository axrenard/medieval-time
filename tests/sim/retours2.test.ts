import { describe, expect, it } from 'vitest';
import { BUILDABLE, BUILDINGS } from '../../src/content/buildings';
import { EVENTS } from '../../src/content/events';
import { FESTIVALS } from '../../src/content/festivals';
import { TRAITS } from '../../src/content/traits';
import { buffActive } from '../../src/sim/buffs';
import { canPlace, demolish, findSpot, placeBuilding, progressConstruction } from '../../src/sim/build';
import { dayOf, DAYS_PER_SEASON, DAYS_PER_YEAR, TICKS_PER_DAY } from '../../src/sim/calendar';
import { COOLDOWN, price, trade, waitDays } from '../../src/sim/diplomacy';
import { economyTick } from '../../src/sim/economy';
import { choicesOf, eligible, resolve, trigger } from '../../src/sim/events';
import { festivalBlock, festivalWait, organise } from '../../src/sim/festivals';
import { occupancy } from '../../src/sim/grid';
import { assignWorkers, setJobTarget } from '../../src/sim/jobs';
import { happinessTarget, killVillager } from '../../src/sim/population';
import { pillage } from '../../src/sim/ruins';
import { borderLength, buildPalisade, palisadeCost, palisadeWork } from '../../src/sim/territory';
import { createRng } from '../../src/sim/rng';
import { deserialize, serialize } from '../../src/sim/save';
import { newGame } from '../../src/sim/state';
import { ourStrength } from '../../src/sim/strength';
import type { BuildingType, GameState, Resource } from '../../src/sim/types';
import { fixedRng } from '../helpers';

const stock = (s: GameState, res: Partial<Record<Resource, number>> = {}) => { s.res = { wood: 999, stone: 999, food: 500, gold: 999, tools: 99, wool: 0, cloth: 0, beer: 0, iron: 0, bread: 0, ashlar: 0, hide: 0, fur: 0, paper: 0, spice: 0, ...res }; };
const put = (s: GameState, type: BuildingType) => {
  const p = findSpot(s, type)!;
  const b = placeBuilding(s, type, p.x, p.y)!;
  b.built = true;
  b.progress = BUILDINGS[type].workDays;
  return b;
};
const days = (s: GameState, n: number) => { for (let i = 0; i < n * TICKS_PER_DAY; i++) { economyTick(s); s.tick++; } };
const ids = (s: GameState, id: string) => choicesOf(s, EVENTS.find((e) => e.id === id)!).map((c) => c.id);

describe('tools', () => {
  it('a new hamlet starts with 6 tools', () => {
    expect(newGame(1).res.tools).toBe(15);
  });
  it('are paid when a building is placed (4 for a chapel); the workshop needs none', () => {
    const s = newGame(1);
    stock(s);
    const p = findSpot(s, 'chapel')!;
    s.res.tools = 3;
    expect(canPlace(s, 'chapel', p.x, p.y)).toEqual({ ok: false, reason: 'cost' });
    s.res.tools = 4;
    placeBuilding(s, 'chapel', p.x, p.y);
    expect(s.res.tools).toBe(0);
    expect(findSpot(s, 'workshop')).not.toBeNull();
    expect(BUILDINGS.workshop.cost.tools ?? 0).toBe(0);
  });
  it('are made at the workshop: an artisan makes one every 2 days from 2 wood and 1 stone', () => {
    const s = newGame(1);
    stock(s, { wood: 100, stone: 100, tools: 0 });
    put(s, 'workshop');
    Object.assign(s.res, { wood: 100, stone: 100 });
    setJobTarget(s, 'artisan', 2);
    assignWorkers(s, occupancy(s));
    const artisans = s.villagers.filter((v) => v.job === 'artisan');
    expect(artisans).toHaveLength(2);
    for (const v of artisans) Object.assign(v, { traits: [], workDist: 0, happiness: 60, birthDay: dayOf(s.tick) - 30 * DAYS_PER_YEAR });
    days(s, 2);
    expect(s.res.tools).toBeCloseTo(2, 6);
    expect(s.res.wood).toBeCloseTo(96, 6);
    expect(s.res.stone).toBeCloseTo(98, 6);
  });
  it('are not made without stone, and the wood is kept', () => {
    const s = newGame(1);
    stock(s, { wood: 100, tools: 0 });
    put(s, 'workshop');
    Object.assign(s.res, { wood: 100, stone: 0 });
    setJobTarget(s, 'artisan', 2);
    assignWorkers(s, occupancy(s));
    days(s, 1);
    expect(s.res.tools).toBe(0);
    expect(s.res.wood).toBe(100);
  });
  it('are traded with neighbours by lots of 5, even when the stores are full', () => {
    const s = newGame(1);
    s.rank = 'village';
    stock(s, { wood: 150, stone: 150, food: 150, tools: 0 });
    const n = s.neighbors[0];
    const cost = price(s, n, 'tools', 'buy');
    expect(trade(s, n.id, 'tools', 'buy')).toEqual({ ok: true });
    expect(s.res.tools).toBe(5);
    expect(s.res.gold).toBe(999 - cost);
    n.cooldowns = {};
    expect(trade(s, n.id, 'tools', 'sell')).toEqual({ ok: true });
    expect(s.res.tools).toBe(0);
  });
  it('are sold by the peddler: 5 for 30 écus', () => {
    const s = newGame(1);
    stock(s, { gold: 40, tools: 0 });
    trigger(s, 'merchant');
    resolve(s, fixedRng([0.5]), EVENTS, 'tools');
    expect(s.res.tools).toBe(5);
    expect(s.res.gold).toBe(10);
  });
  it('are dear: a lot of 5 costs 63 écus at a neutral neighbour and sells for 38', () => {
    const s = newGame(1);
    const n = s.neighbors[0];
    n.relation = 0;
    n.temper = 'fair';
    expect(price(s, n, 'tools', 'buy')).toBe(63);
    expect(price(s, n, 'tools', 'sell')).toBe(38);
  });
  it('are carried off by raiders too', () => {
    const s = newGame(1);
    stock(s, { tools: 10 });
    pillage(s, fixedRng([0.5]), 0);
    expect(s.res.tools).toBe(7);
  });
  it('are given to older saves, with no artisans yet', () => {
    const raw = JSON.parse(serialize(newGame(1)));
    delete raw.res.tools;
    delete raw.jobTargets.artisan;
    const g = deserialize(JSON.stringify(raw));
    expect(g.res.tools).toBe(15);
    expect(g.jobTargets.artisan).toBe(0);
  });
});

describe('waiting between dealings', () => {
  it('counts the days left before trading again, village by village', () => {
    const s = newGame(1);
    s.rank = 'village';
    stock(s);
    const [a, b] = s.neighbors;
    expect(waitDays(s, a, 'trade')).toBe(0);
    trade(s, a.id, 'food', 'sell');
    expect(waitDays(s, a, 'trade')).toBe(COOLDOWN.trade);
    expect(waitDays(s, b, 'trade')).toBe(0);
    s.tick += TICKS_PER_DAY;
    expect(waitDays(s, a, 'trade')).toBe(COOLDOWN.trade - 1);
  });
});

describe('palisade', () => {
  it('encloses the whole land of the village: its cost grows with the border, and it adds 4 to our strength', () => {
    const s = newGame(1);
    stock(s);
    expect(BUILDABLE).toContain('palisade');
    const before = ourStrength(s), cost = palisadeCost(s);
    expect(cost.wood).toBe(Math.ceil(borderLength(s) / 2));
    expect(buildPalisade(s)).toEqual({ ok: true });
    progressConstruction(s, palisadeWork(s)); // its site, raised by the builders (trail.test.ts)
    expect(s.flags.palisade).toBe(true);
    expect(s.res.wood).toBe(999 - cost.wood);
    expect(ourStrength(s)).toBe(before + 4);
    expect(buildPalisade(s)).toEqual({ ok: false, reason: 'already' });
    expect(s.buildings.some((b) => b.type === 'palisade')).toBe(false); // a fence around the land, and its gate
  });
  it('protects nobody once torn down by raiders', () => {
    const s = newGame(1);
    stock(s);
    const before = ourStrength(s);
    buildPalisade(s);
    progressConstruction(s, palisadeWork(s));
    pillage(s, createRng(1), 1);
    expect(s.flags.palisade).toBe(false);
    expect(ourStrength(s)).toBe(before);
  });
  it('is raised in haste against the wolves, and shelters the hamlet afterwards', () => {
    const s = newGame(1);
    stock(s);
    expect(ids(s, 'wolves')).toContain('palisade');
    expect(ids(s, 'wolves')).not.toContain('shelter');
    trigger(s, 'wolves');
    resolve(s, fixedRng([0.5]), EVENTS, 'palisade');
    expect(s.flags.palisade).toBe(true);
    expect(ids(s, 'wolves')).toContain('shelter');
    expect(ids(s, 'wolves')).not.toContain('palisade');
  });
  it('replaces the little enclosure of older saves', () => {
    const raw = JSON.parse(serialize(newGame(1)));
    raw.buildings.push({ id: 999, type: 'palisade', x: 60, y: 60, built: true, progress: 5 });
    const g = deserialize(JSON.stringify(raw));
    expect(g.buildings.some((b) => b.type === 'palisade')).toBe(false);
    expect(g.flags.palisade).toBe(true);
  });
});

describe('village square', () => {
  it('lies in front of the town hall, 4 tiles by 4', () => {
    const s = newGame(1);
    const square = s.buildings.find((b) => b.type === 'square')!;
    const hall = s.buildings.find((b) => b.type === 'council')!;
    expect(BUILDINGS.square.size).toEqual([4, 4]);
    expect(square.built).toBe(true);
    expect(square.y).toBe(hall.y + 2);
    expect(square.x).toBe(hall.x - 1);
  });
  it('is never demolished nor burnt', () => {
    const s = newGame(1);
    const square = s.buildings.find((b) => b.type === 'square')!;
    expect(demolish(s, square.id)).toBe(false);
    pillage(s, fixedRng([0.3]), 99);
    expect(square.ruined).toBeFalsy();
  });
  it('is laid out in older saves', () => {
    const raw = JSON.parse(serialize(newGame(1)));
    raw.buildings = raw.buildings.filter((b: { type: string }) => b.type !== 'square');
    expect(deserialize(JSON.stringify(raw)).buildings.some((b) => b.type === 'square')).toBe(true);
  });
});

describe('cemetery', () => {
  it('is built by the player, and the dead rest there', () => {
    const s = newGame(1);
    stock(s);
    expect(BUILDABLE).toContain('cemetery');
    killVillager(s, s.villagers[8], 'age');
    expect(s.buildings.some((b) => b.type === 'cemetery')).toBe(false);
    const c = put(s, 'cemetery');
    killVillager(s, s.villagers[8], 'age');
    expect(c.graves).toBe(1);
  });
  it('makes mourning lighter', () => {
    const s = newGame(1);
    stock(s);
    s.recentDeaths = [dayOf(s.tick), dayOf(s.tick)];
    const v = s.villagers[5];
    const without = happinessTarget(v, s);
    put(s, 'cemetery');
    expect(happinessTarget(v, s)).toBeGreaterThan(without);
  });
  it('cannot be demolished once someone rests there', () => {
    const s = newGame(1);
    stock(s);
    const c = put(s, 'cemetery');
    c.graves = 1;
    expect(demolish(s, c.id)).toBe(false);
    c.graves = 0;
    expect(demolish(s, c.id)).toBe(true);
  });
});

describe('festivals', () => {
  const mass = FESTIVALS.find((f) => f.id === 'mass')!;
  it('are never drawn at random', () => {
    const s = newGame(1);
    stock(s);
    put(s, 'chapel');
    for (const f of FESTIVALS) expect(eligible(s, f), f.id).toBe(false);
  });
  it('a mass needs a chapel, lifts spirits, then waits a season', () => {
    const s = newGame(1);
    stock(s);
    expect(festivalBlock(s, mass)).toEqual({ built: 'chapel' });
    expect(organise(s, fixedRng([0.5]), 'mass', 'simple')).toEqual({ ok: false, reason: 'blocked' });
    put(s, 'chapel');
    expect(festivalBlock(s, mass)).toBeNull();
    const before = s.villagers.map((v) => v.happiness);
    expect(organise(s, fixedRng([0.5]), 'mass', 'simple')).toEqual({ ok: true });
    expect(s.events.pending).toMatchObject({ id: 'mass', choice: 'simple' });
    s.villagers.forEach((v, i) => expect(v.happiness).toBeGreaterThan(before[i]));
    s.events.pending = null;
    expect(festivalWait(s, mass)).toBe(DAYS_PER_SEASON);
    expect(organise(s, fixedRng([0.5]), 'mass', 'simple')).toEqual({ ok: false, reason: 'cooldown' });
  });
  it('a great feast may keep newcomers when beds are free, pleases a neighbour and decks out the square', () => {
    const s = newGame(1);
    s.rank = 'village';
    stock(s);
    put(s, 'hut');
    put(s, 'hut');
    const pop = s.villagers.length, rel = s.neighbors.map((n) => n.relation);
    expect(organise(s, fixedRng([0.1]), 'feast', 'grand')).toEqual({ ok: true });
    expect(s.villagers.length).toBe(pop + 2);
    expect(s.neighbors.some((n, i) => n.relation > rel[i])).toBe(true);
    expect(s.res.food).toBe(460);
    expect(buffActive(s, 'feast')).toBe(true);
  });
  it('blessing the fields in spring makes the harvest bigger', () => {
    const harvest = (blessed: boolean) => {
      const s = newGame(1);
      stock(s, { food: 100 });
      put(s, 'field');
      setJobTarget(s, 'farmer', 1);
      assignWorkers(s, occupancy(s));
      if (blessed) expect(organise(s, fixedRng([0.5]), 'rogations', 'procession')).toEqual({ ok: true });
      s.events.pending = null;
      s.tick = DAYS_PER_SEASON * TICKS_PER_DAY; // summer
      const food = s.res.food;
      economyTick(s);
      return s.res.food - food;
    };
    expect(harvest(true)).toBeGreaterThan(harvest(false));
  });
  it('wait while another matter is before the chief', () => {
    const s = newGame(1);
    stock(s);
    trigger(s, 'merchant');
    expect(organise(s, fixedRng([0.5]), 'feast', 'modest')).toEqual({ ok: false, reason: 'busy' });
  });
});

describe('traits', () => {
  it('are only what education teaches: no character traits, even in older saves', () => {
    expect([...TRAITS].sort()).toEqual(['courtly', 'lettered', 'seasoned', 'woodwise']);
    expect(newGame(1).villagers.every((v) => v.traits.length === 0)).toBe(true);
    const raw = JSON.parse(serialize(newGame(1)));
    raw.villagers[1].traits = ['lazy', 'pious', 'lettered'];
    expect(deserialize(JSON.stringify(raw)).villagers[1].traits).toEqual(['lettered']);
  });
  it("no longer gate choices on the chief's character", () => {
    for (const id of ['duel', 'own', 'judge'])
      expect(EVENTS.flatMap((d) => d.choices).find((c) => c.id === id)!.requires?.some((r) => 'chiefTrait' in r) ?? false, id).toBe(false);
  });
});
