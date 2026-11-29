import { describe, expect, it } from 'vitest';
import { PROD } from '../../src/content/balance';
import { BUILDINGS } from '../../src/content/buildings';
import { findSpot, placeBuilding } from '../../src/sim/build';
import { ageYears, dayOf, DAYS_PER_YEAR, TICKS_PER_DAY } from '../../src/sim/calendar';
import { dailyBalance, economyTick, forestFactor, heatPerDay, mouths, productivity } from '../../src/sim/economy';
import { idx, T } from '../../src/sim/map';
import { newGame } from '../../src/sim/state';
import type { Building, BuildingType, GameState, Job } from '../../src/sim/types';

function build(s: GameState, type: BuildingType): Building {
  const p = findSpot(s, type)!;
  const b = placeBuilding(s, type, p.x, p.y)!;
  b.built = true;
  return b;
}
function surroundWithForest(s: GameState, b: Building) {
  const [w, h] = BUILDINGS[b.type].size;
  for (let y = b.y - 6; y < b.y + h + 6; y++)
    for (let x = b.x - 6; x < b.x + w + 6; x++) {
      const inside = x >= b.x && x < b.x + w && y >= b.y && y < b.y + h;
      if (!inside) s.map.terrain[idx(s.map, x, y)] = T.forest;
    }
}
function employ(s: GameState, n: number, job: Job, b: Building | null) {
  const adults = s.villagers.filter((v) => v.job === null && ageYears(v.birthDay, dayOf(s.tick)) >= 14);
  for (const v of adults.slice(0, n)) { v.job = job; v.work = b ? b.id : null; v.workDist = 0; v.traits = []; }
}
const eaten = (s: GameState) => s.villagers.reduce((n, v) => n + (ageYears(v.birthDay, dayOf(s.tick)) >= 14 ? 1 : 0.5), 0);
const day = (s: GameState) => { for (let i = 0; i < TICKS_PER_DAY; i++) { economyTick(s); s.tick++; } };

describe('economyTick', () => {
  it('2 woodcutters in a full forest cut 8 wood a day', () => {
    const s = newGame(1);
    const b = build(s, 'woodcutter');
    surroundWithForest(s, b);
    expect(forestFactor(s, b)).toBe(1);
    employ(s, 2, 'woodcutter', b);
    const wood = s.res.wood;
    day(s);
    expect(s.res.wood - wood).toBeCloseTo(8, 6);
  });
  it('a hunter in a full forest brings 3 food a day', () => {
    expect(PROD.hunter).toBe(3);
  });
  it('work pace ignores age, character and the walk from home: only sickness and gloom slow it', () => {
    const s = newGame(1);
    const v = s.villagers.find((x) => x.role !== 'chief')!;
    Object.assign(v, { traits: ['pious'], workDist: 45, happiness: 60, sick: false, birthDay: dayOf(s.tick) - 70 * DAYS_PER_YEAR });
    expect(productivity(v, s)).toBe(1);
    v.happiness = 20;
    expect(productivity(v, s)).toBeCloseTo(0.7, 6);
    v.sick = true;
    expect(productivity(v, s)).toBe(0);
  });
  it('farmers harvest half in spring, PROD.farmer each a day in summer, nothing in winter', () => {
    const s = newGame(1);
    const field: Building = { id: s.nextId++, type: 'field', x: 10, y: 10, built: true, progress: 1 };
    s.buildings.push(field);
    employ(s, 2, 'farmer', field);
    s.res.food = 100;
    day(s);
    expect(s.res.food).toBeCloseTo(100 + PROD.farmer - eaten(s), 6);
    s.tick = 8 * TICKS_PER_DAY;
    s.res.food = 100;
    day(s);
    expect(s.res.food).toBeCloseTo(100 + 2 * PROD.farmer - eaten(s), 6);
    s.tick = 24 * TICKS_PER_DAY;
    s.weather = 'normal';
    s.res.food = 100;
    day(s);
    expect(s.res.food).toBeCloseTo(100 - eaten(s), 6);
  });
  it('dailyBalance tells the food made and eaten each day at the current pace', () => {
    const s = newGame(1);
    const field: Building = { id: s.nextId++, type: 'field', x: 10, y: 10, built: true, progress: 1 };
    s.buildings.push(field);
    employ(s, 2, 'farmer', field);
    s.res.food = 100;
    const { made, used } = dailyBalance(s);
    expect(made.food).toBeCloseTo(PROD.farmer, 6);
    expect(used.food).toBeCloseTo(eaten(s), 6);
    const m = mouths(s);
    expect(m.adults + m.children / 2).toBe(eaten(s));
    const rate = made.food - used.food;
    day(s);
    expect(s.res.food - 100).toBeCloseTo(rate, 6);
  });
  it('adults eat 1 a day and children half', () => {
    const s = newGame(1);
    day(s);
    expect(eaten(s)).toBe(10); // 8 adults (chief included) and 4 children
    expect(s.res.food).toBeCloseTo(140, 6);
  });
  it('burns 1.875 wood a day per lived-in home in a snowy winter (1.5 × 1.25)', () => {
    const s = newGame(1);
    s.tick = 24 * TICKS_PER_DAY;
    s.weather = 'snow';
    day(s);
    expect(s.res.wood).toBeCloseTo(80 - 3 * 1.875, 6);
    expect(heatPerDay(s)).toBeCloseTo(3 * 1.875, 6); // council and 2 huts
    expect(s.today.cold).toBe(false);
  });
  it('caps stocks at the storage capacity and alerts once a day', () => {
    const s = newGame(1);
    const b = build(s, 'woodcutter');
    surroundWithForest(s, b);
    employ(s, 4, 'woodcutter', b);
    s.tick = 0; // one whole day, so 'once a day' means once
    s.res.wood = 145;
    day(s);
    expect(s.res.wood).toBe(150);
    expect(s.alerts.filter((a) => a.key === 'alert.storageFull')).toHaveLength(1);
  });
  it('never lets food go below zero and flags hunger', () => {
    const s = newGame(1);
    s.res.food = 3;
    day(s);
    expect(s.res.food).toBe(0);
    expect(s.today.hungry).toBe(true);
  });
  it('flags cold when winter wood runs out', () => {
    const s = newGame(1);
    s.tick = 24 * TICKS_PER_DAY;
    s.weather = 'bitter';
    s.res.wood = 1;
    day(s);
    expect(s.res.wood).toBe(0);
    expect(s.today.cold).toBe(true);
  });
  it('does not cap gold', () => {
    const s = newGame(1);
    s.res.gold = 1000;
    day(s);
    expect(s.res.gold).toBe(1000);
  });
});

describe('dailyBalance', () => {
  it('matches a winter day: wood cut, wood burnt, tools made', () => {
    const s = newGame(1);
    s.tick = 24 * TICKS_PER_DAY;
    s.weather = 'snow';
    const cutter = build(s, 'woodcutter');
    surroundWithForest(s, cutter);
    employ(s, 2, 'woodcutter', cutter);
    employ(s, 1, 'artisan', build(s, 'workshop'));
    s.res.wood = 100; s.res.stone = 50; s.res.tools = 0; s.res.food = 100;
    const { made, used } = dailyBalance(s);
    expect(made.wood).toBeCloseTo(8, 6);
    expect(used.wood).toBeGreaterThan(PROD.artisan * 2); // tools and heating
    expect(made.tools).toBeGreaterThan(0);
    day(s);
    for (const r of ['wood', 'stone', 'tools'] as const) expect(s.res[r] - ({ wood: 100, stone: 50, tools: 0 })[r]).toBeCloseTo(made[r] - used[r], 6);
  });
});
