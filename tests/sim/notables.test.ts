import { describe, expect, it } from 'vitest';
import { BUILDINGS } from '../../src/content/buildings';
import { LUXURY } from '../../src/content/balance';
import { BOURG_TAX, seasonalBourg } from '../../src/sim/bourg';
import { findSpot, placeBuilding, upgradeTownhouse } from '../../src/sim/build';
import { dailyBalance, economyTick, workerYield } from '../../src/sim/economy';
import { layerCounts, layerOf, layerOfHome } from '../../src/sim/layers';
import { happinessTarget } from '../../src/sim/population';
import { newGame } from '../../src/sim/state';
import { ourStrength } from '../../src/sim/strength';
import { TICKS_PER_DAY } from '../../src/sim/calendar';
import type { BuildingType, GameState } from '../../src/sim/types';

const town = (): GameState => {
  const s = newGame(3);
  s.rank = 'city';
  Object.assign(s.res, { gold: 2000, wood: 1000, stone: 1000, ashlar: 500, tools: 100, food: 500, cloth: 50, beer: 50, bread: 50, wool: 50, hide: 50 });
  return s;
};
const put = (s: GameState, type: BuildingType) => { const p = findSpot(s, type, true)!; const b = placeBuilding(s, type, p.x, p.y)!; b.built = true; return b; };

describe('the town’s luxuries', () => {
  it('hunters bring back hides with the meat', () => {
    const s = town(), b = put(s, 'hunter');
    expect(workerYield(s, 'hunter', b).hide).toBeCloseTo(LUXURY.hide);
  });
  it('a hide and some wool make a fur; two cloths a sheet of paper, slowly', () => {
    const s = town();
    const f = workerYield(s, 'furrier', put(s, 'furrier'));
    expect(f.fur).toBeCloseTo(LUXURY.furrier);
    expect(f.wool).toBeCloseTo(-LUXURY.furrier);
    expect(f.hide).toBeCloseTo(-LUXURY.furrier);
    s.map.terrain.fill(0);
    const p = workerYield(s, 'papermaker', { id: 99, type: 'papermill', x: 0, y: 0, built: true, progress: 0 });
    expect(p.paper).toBeCloseTo(LUXURY.papermaker);
    expect(p.cloth).toBeCloseTo(-2 * LUXURY.papermaker);
  });
});

describe('the notables', () => {
  it('live in the hôtel; the town hall houses nobody (no one jumps up a layer by living there)', () => {
    const s = town();
    expect(layerOfHome(s, 'manor')).toBe('notable');
    expect(BUILDINGS.council.housing).toBeUndefined();
  });
  it('want spices, paper and furs: content with them, gloomy without', () => {
    const s = town();
    const chief = s.villagers.find((v) => v.role === 'chief')!;
    chief.home = put(s, 'manor').id; // a notable: at the hôtel
    expect(layerOf(s, chief)).toBe('notable');
    s.res.spice = 10; s.res.paper = 10; s.res.fur = 10;
    for (let i = 0; i < TICKS_PER_DAY; i++) economyTick(s);
    const content = happinessTarget(chief, s);
    s.res.spice = 0; s.res.paper = 0; s.res.fur = 0;
    s.today = { hungry: false, cold: false };
    for (let i = 0; i < TICKS_PER_DAY; i++) economyTick(s);
    expect(happinessTarget(chief, s)).toBe(content - 6 * LUXURY.happy);
    const used = dailyBalance(s).used, n = layerCounts(s).notable;
    expect(used.spice).toBeCloseTo(LUXURY.needs.spice * n);
    expect(used.fur).toBeCloseTo(LUXURY.needs.fur * n);
  });
  it('pay twice the burghers’ tax', () => {
    const s = town();
    s.flags.council = true; s.taxRate = 'normal';
    const gold = s.res.gold;
    seasonalBourg(s);
    const adults = s.villagers.filter((v) => layerOf(s, v) === 'notable' && s.tick / TICKS_PER_DAY - v.birthDay >= 14 * 32).length;
    expect(s.res.gold - gold).toBe(2 * BOURG_TAX.normal.gold * adults);
  });
  it('a stone house becomes an hôtel, with the luxuries in store', () => {
    const s = town();
    const b = put(s, 'townhouse');
    expect(upgradeTownhouse(s, b.id)).toEqual({ ok: false, reason: 'needs' });
    s.res.spice = 1; s.res.paper = 1; s.res.fur = 1;
    expect(upgradeTownhouse(s, b.id).ok).toBe(true);
    expect(b.type).toBe('manor');
  });
});

describe('the keep and the prison', () => {
  it('the keep makes the town stronger', () => {
    const s = town();
    const before = ourStrength(s);
    put(s, 'keep');
    expect(ourStrength(s)).toBe(before + LUXURY.keep);
  });
  it('the prison cheers everyone', () => {
    const s = town();
    const v = s.villagers[0];
    const before = happinessTarget(v, s);
    put(s, 'prison');
    expect(happinessTarget(v, s)).toBe(Math.min(100, before + LUXURY.prison));
  });
});
