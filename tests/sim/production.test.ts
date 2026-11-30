import { describe, expect, it } from 'vitest';
import { NEEDS, PROD } from '../../src/content/balance';
import { BUILDINGS } from '../../src/content/buildings';
import { canPlace, findSpot, placeBuilding, upgradeHut } from '../../src/sim/build';
import { ageYears, dayOf, TICKS_PER_DAY } from '../../src/sim/calendar';
import { economyTick } from '../../src/sim/economy';
import { happinessTarget } from '../../src/sim/population';
import { layerCounts } from '../../src/sim/layers';
import { deserialize, serialize } from '../../src/sim/save';
import { rebuild } from '../../src/sim/ruins';
import { newGame } from '../../src/sim/state';
import type { Building, BuildingType, GameState, Job } from '../../src/sim/types';

const village = () => {
  const s = newGame(1);
  s.rank = 'village';
  s.res = { wood: 200, stone: 200, food: 200, gold: 100, tools: 30, wool: 0, cloth: 0, beer: 0, iron: 0, bread: 0, ashlar: 0, hide: 0, fur: 0, paper: 0, spice: 0 };
  return s;
};
const put = (s: GameState, type: BuildingType): Building => {
  const p = findSpot(s, type)!;
  const b = placeBuilding(s, type, p.x, p.y)!;
  b.built = true;
  b.progress = BUILDINGS[type].workDays;
  return b;
};
const employ = (s: GameState, n: number, job: Job, b: Building) => {
  const free = s.villagers.filter((v) => v.job === null && v.role !== 'chief' && ageYears(v.birthDay, dayOf(s.tick)) >= 14);
  for (const v of free.slice(0, n)) Object.assign(v, { job, work: b.id, sick: false, happiness: 60 });
};
const day = (s: GameState) => { for (let i = 0; i < TICKS_PER_DAY; i++) economyTick(s); };

describe('village workshops', () => {
  it('are for villages only', () => {
    const s = village();
    s.rank = 'hamlet';
    const p = findSpot({ ...s, rank: 'village' } as GameState, 'weaver')!;
    expect(canPlace(s, 'weaver', p.x, p.y)).toEqual({ ok: false, reason: 'rank' });
    s.rank = 'village';
    expect(canPlace(s, 'weaver', p.x, p.y)).toEqual({ ok: true });
  });
  it('turn wool into cloth, food into beer, iron and wood into tools, as far as the stock allows', () => {
    const s = village();
    s.tick = 8 * TICKS_PER_DAY; // summer: no cold, no winter heating
    employ(s, 1, 'shepherd', put(s, 'pasture'));
    employ(s, 1, 'weaver', put(s, 'weaver'));
    employ(s, 1, 'brewer', put(s, 'brewery'));
    employ(s, 1, 'miner', put(s, 'mine'));
    employ(s, 1, 'smith', put(s, 'forge'));
    s.res.wool = 2; s.res.iron = 1;
    const food = s.res.food, wood = s.res.wood, tools = s.res.tools;
    day(s);
    const c = layerCounts(s), n = c.artisan + c.burgher; // the artisans (the chief's family at the town hall) wear and drink their share
    expect(s.res.cloth).toBeCloseTo(PROD.weaver - NEEDS.cloth * n, 1);
    expect(s.res.beer).toBeCloseTo(PROD.brewer - NEEDS.beer * n, 4);
    expect(s.res.tools - tools).toBeCloseTo(PROD.smith, 1);
    expect(s.res.wood).toBeLessThan(wood);
    expect(s.res.food).toBeLessThan(food - 1.5 * PROD.brewer + 0.01);
    expect(s.res.wool).toBeGreaterThan(0); // the shepherd's wool came in as the weaver used it
    const none = village();
    employ(none, 1, 'weaver', put(none, 'weaver'));
    day(none);
    expect(none.res.cloth).toBe(0); // no wool, no cloth
  });
  it('a staffed mill makes the fields around it yield more', () => {
    const plain = village(), milled = village();
    for (const s of [plain, milled]) { s.tick = 8 * TICKS_PER_DAY; s.res.food = 0; employ(s, 3, 'farmer', put(s, 'field')); }
    employ(milled, 1, 'miller', put(milled, 'mill'));
    const eaten = (s: GameState) => s.villagers.reduce((n, v) => n + (ageYears(v.birthDay, dayOf(s.tick)) >= 14 ? 1 : 0.5), 0);
    plain.res.food = milled.res.food = 100;
    day(plain); day(milled);
    expect(milled.res.food - 100 + eaten(milled)).toBeCloseTo((plain.res.food - 100 + eaten(plain)) * 1.3, 4);
  });
  it('two mills by the same field do not add up (choice of Axel)', () => {
    const one = village(), two = village();
    for (const s of [one, two]) { s.tick = 8 * TICKS_PER_DAY; s.res.food = 0; employ(s, 3, 'farmer', put(s, 'field')); employ(s, 1, 'miller', put(s, 'mill')); }
    const m1 = two.buildings.find((b) => b.type === 'mill')!, m2 = put(two, 'mill');
    Object.assign(m2, { x: m1.x, y: m1.y }); // both within reach of the field
    employ(two, 1, 'miller', m2);
    expect(two.villagers.filter((v) => v.job === 'miller').map((v) => v.work).sort()).toEqual([m1.id, m2.id].sort());
    one.res.food = two.res.food = 100;
    day(one); day(two);
    expect(two.res.food).toBeCloseTo(one.res.food, 4);
  });
});

describe('the needs of a village', () => {
  it('cloth and beer are drunk and worn every day by the artisans (houses), and missed when lacking', () => {
    const s = village();
    for (const b of s.buildings) if (b.type === 'hut') b.type = 'house';
    s.tick = 8 * TICKS_PER_DAY;
    s.res.cloth = 10; s.res.beer = 10;
    const v = s.villagers[0];
    const n = s.villagers.length;
    day(s);
    expect(s.res.cloth).toBeCloseTo(10 - NEEDS.cloth * n, 6);
    expect(s.res.beer).toBeCloseTo(10 - NEEDS.beer * n, 6);
    const content = happinessTarget(v, s);
    s.res.cloth = 0; s.res.beer = 0;
    s.today = { hungry: false, cold: false };
    day(s);
    expect(happinessTarget(v, s)).toBe(content - 4 * NEEDS.happy);
  });
  it('mean nothing to a hamlet', () => {
    const s = village();
    s.rank = 'hamlet';
    s.tick = 8 * TICKS_PER_DAY;
    s.res.cloth = 10;
    const v = s.villagers[0];
    const before = happinessTarget(v, s);
    day(s);
    expect(s.res.cloth).toBe(10);
    expect(happinessTarget(v, s)).toBe(before);
  });
});

describe('houses', () => {
  it('a hut becomes a house of 6 beds in a village with cloth and beer in store', () => {
    const s = village();
    const hut = s.buildings.find((b) => b.type === 'hut')!;
    expect(upgradeHut(s, hut.id)).toEqual({ ok: false, reason: 'needs' });
    s.res.cloth = 1; s.res.beer = 1;
    s.rank = 'hamlet';
    expect(upgradeHut(s, hut.id)).toEqual({ ok: false, reason: 'rank' });
    s.rank = 'village';
    expect(upgradeHut(s, hut.id)).toEqual({ ok: true });
    expect(hut.type).toBe('house');
    expect(BUILDINGS.house.housing).toBe(6);
    expect(s.res.wood).toBe(200 - 20);
  });
});

describe('older saves', () => {
  it('get the new goods, at zero', () => {
    const raw = JSON.parse(serialize(newGame(1)));
    for (const r of ['wool', 'cloth', 'beer', 'iron']) delete raw.res[r];
    const g = deserialize(JSON.stringify(raw));
    expect([g.res.wool, g.res.cloth, g.res.beer, g.res.iron]).toEqual([0, 0, 0, 0]);
    expect(g.jobTargets.weaver).toBe(0);
  });
});

describe('a burnt house', () => {
  it('costs half a hut and its enlargement to rebuild, not nothing', () => {
    const s = village();
    const hut = s.buildings.find((b) => b.type === 'hut')!;
    hut.type = 'house';
    hut.ruined = true;
    expect(rebuild(s, hut.id)).toBe(true);
    expect(s.res.wood).toBe(200 - 20);
    expect(s.res.stone).toBe(200 - 7);
    expect(s.res.tools).toBe(30 - 1);
  });
});

describe('a sick craftsman with nothing in store', () => {
  it('makes nothing, and never spoils the stocks (no NaN)', () => {
    const s = village();
    employ(s, 1, 'artisan', put(s, 'workshop'));
    employ(s, 1, 'weaver', put(s, 'weaver'));
    s.res.stone = 0; s.res.wool = 0;
    for (const v of s.villagers) if (v.job) v.sick = true;
    day(s);
    for (const r of ['wood', 'stone', 'tools', 'wool', 'cloth'] as const) expect(Number.isFinite(s.res[r]), r).toBe(true);
  });
});
