import { describe, expect, it } from 'vitest';
import { NEEDS } from '../../src/content/balance';
import { BUILDINGS } from '../../src/content/buildings';
import { BOURG_TAX, seasonalBourg } from '../../src/sim/bourg';
import { upgradeHouse } from '../../src/sim/build';
import { ageYears, dayOf, TICKS_PER_DAY } from '../../src/sim/calendar';
import { economyTick } from '../../src/sim/economy';
import { layerBeds, layerCounts, layerOf } from '../../src/sim/layers';
import { happinessTarget } from '../../src/sim/population';
import { newGame } from '../../src/sim/state';
import type { BuildingType, GameState } from '../../src/sim/types';

const bourg = (): GameState => {
  const s = newGame(1);
  s.rank = 'bourg';
  s.tick = 8 * TICKS_PER_DAY; // summer
  Object.assign(s.res, { food: 300, wood: 300, stone: 200, gold: 0, tools: 30, cloth: 40, beer: 40, bread: 40, ashlar: 100 });
  return s;
};
const day = (s: GameState) => { for (let i = 0; i < TICKS_PER_DAY; i++) economyTick(s); };
/** Every hut of the game turned into the given kind of home. */
const homesAs = (s: GameState, type: BuildingType) => { for (const b of s.buildings) if (b.type === 'hut' || b.type === 'house' || b.type === 'townhouse') b.type = type; };
const resident = (s: GameState, type: BuildingType) => s.villagers.find((v) => s.buildings.find((b) => b.id === v.home)?.type === type)!;

describe('the layers of the people', () => {
  it('follow the home: hut = peasants, house = artisans, stone house = burghers', () => {
    const s = bourg();
    expect(layerOf(s, resident(s, 'hut'))).toBe('peasant');
    homesAs(s, 'house');
    expect(layerOf(s, resident(s, 'house'))).toBe('artisan');
    homesAs(s, 'townhouse' as BuildingType);
    expect(layerOf(s, resident(s, 'townhouse'))).toBe('burgher');
    const homeless = { ...s.villagers[0], home: null };
    expect(layerOf(s, homeless)).toBe('peasant');
  });
  it('the counts and beds of each layer', () => {
    const s = bourg();
    const c = layerCounts(s);
    expect(c.peasant + c.artisan + c.burgher).toBe(s.villagers.length);
    const beds = layerBeds(s);
    const huts = s.buildings.filter((b) => b.type === 'hut' && b.built).length;
    expect(beds.peasant.beds).toBe(huts * BUILDINGS.hut.housing!);
    expect(beds.burgher.beds).toBe(0); // a bourg without stone houses: no burgher's bed (the town hall houses nobody)
    expect(beds.peasant.used).toBe(c.peasant);
  });
  it('peasants want neither cloth nor beer nor bread: none is used for them, and none is missed', () => {
    const s = bourg();
    for (const v of s.villagers) v.home = s.buildings.find((b) => b.type === 'hut')!.id; // all in huts (beds aside)
    day(s);
    expect(s.res.cloth).toBe(40); expect(s.res.beer).toBe(40); expect(s.res.bread).toBe(40);
    const v = s.villagers[0];
    const before = happinessTarget(v, s);
    s.res.cloth = 0; s.res.beer = 0; s.res.bread = 0;
    day(s);
    expect(happinessTarget(v, s)).toBe(before);
  });
  it('artisans wear cloth and drink beer; burghers also eat bread', () => {
    const s = bourg();
    homesAs(s, 'house');
    for (const v of s.villagers) v.home = s.buildings.find((b) => b.type === 'house')!.id;
    const n = s.villagers.length;
    day(s);
    expect(40 - s.res.cloth).toBeCloseTo(NEEDS.cloth * n);
    expect(40 - s.res.beer).toBeCloseTo(NEEDS.beer * n);
    expect(s.res.bread).toBe(40);
    const t = bourg();
    homesAs(t, 'townhouse' as BuildingType);
    for (const v of t.villagers) v.home = t.buildings.find((b) => b.type === 'townhouse')!.id;
    day(t);
    expect(40 - t.res.bread).toBeCloseTo(NEEDS.bread * t.villagers.length);
  });
  it('only burghers pay the burghers’ tax', () => {
    const s = bourg(); s.flags.council = true; s.taxRate = 'high';
    for (const v of s.villagers) v.home = s.buildings.find((b) => b.type === 'hut')!.id;
    seasonalBourg(s);
    expect(s.res.gold).toBe(0);
    homesAs(s, 'townhouse' as BuildingType);
    seasonalBourg(s);
    const adults = s.villagers.filter((v) => ageYears(v.birthDay, dayOf(s.tick)) >= 14).length;
    expect(s.res.gold).toBe(BOURG_TAX.high.gold * adults);
  });
});

describe('the stone house of the burghers', () => {
  it('a house becomes a stone house of 8 beds in a bourg, with cloth, beer and bread in store', () => {
    const s = bourg();
    homesAs(s, 'house');
    const house = s.buildings.find((b) => b.type === 'house')!;
    s.rank = 'village';
    expect(upgradeHouse(s, house.id)).toEqual({ ok: false, reason: 'rank' });
    s.rank = 'bourg'; s.res.bread = 0;
    expect(upgradeHouse(s, house.id)).toEqual({ ok: false, reason: 'needs' });
    s.res.bread = 5;
    expect(upgradeHouse(s, house.id)).toEqual({ ok: true });
    expect(house.type).toBe('townhouse');
    expect(BUILDINGS.townhouse.housing).toBe(8);
  });
});

describe('the three homes can be built', () => {
  it('a house from the rank of village, a stone house from the rank of bourg, straight from the build menu', async () => {
    const { BUILDABLE } = await import('../../src/content/buildings');
    const { canPlace, findSpot } = await import('../../src/sim/build');
    expect(BUILDABLE).toEqual(expect.arrayContaining(['hut', 'house', 'townhouse']));
    expect(BUILDINGS.house.workDays).toBeGreaterThan(0);
    expect(BUILDINGS.townhouse.workDays).toBeGreaterThan(0);
    const s = bourg();
    const p = findSpot(s, 'townhouse' as BuildingType, true)!;
    expect(canPlace(s, 'townhouse' as BuildingType, p.x, p.y).ok).toBe(true);
    s.rank = 'village';
    expect(canPlace(s, 'townhouse' as BuildingType, p.x, p.y)).toEqual({ ok: false, reason: 'rank' });
    expect(canPlace(s, 'house', p.x, p.y).ok).toBe(true);
    s.rank = 'hamlet';
    expect(canPlace(s, 'house', p.x, p.y)).toEqual({ ok: false, reason: 'rank' });
  });
});

describe('the build menu, by use', () => {
  it('puts every building that can be built in exactly one group', async () => {
    const { BUILDABLE, BUILD_GROUPS } = await import('../../src/content/buildings');
    const all = Object.values(BUILD_GROUPS).flat();
    expect([...all].sort()).toEqual([...BUILDABLE].sort());
    expect(new Set(all).size).toBe(all.length);
    expect(Object.keys(BUILD_GROUPS)).toEqual(['homes', 'food', 'materials', 'crafts', 'faith', 'land']);
  });
});
