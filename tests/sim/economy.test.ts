import { describe, expect, it } from 'vitest';
import { PROD } from '../../src/content/balance';
import { BUILDINGS } from '../../src/content/buildings';
import { findSpot, placeBuilding } from '../../src/sim/build';
import { ageYears, dayOf, TICKS_PER_DAY } from '../../src/sim/calendar';
import { economyTick, forestFactor } from '../../src/sim/economy';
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
  it('2 woodcutters in a full forest cut 6 wood a day', () => {
    const s = newGame(1);
    const b = build(s, 'woodcutter');
    surroundWithForest(s, b);
    expect(forestFactor(s, b)).toBe(1);
    employ(s, 2, 'woodcutter', b);
    const wood = s.res.wood;
    day(s);
    expect(s.res.wood - wood).toBeCloseTo(6, 6);
  });
  it('farmers harvest nothing in spring, and PROD.farmer each a day in summer', () => {
    const s = newGame(1);
    const field: Building = { id: s.nextId++, type: 'field', x: 10, y: 10, built: true, progress: 1 };
    s.buildings.push(field);
    employ(s, 2, 'farmer', field);
    s.res.food = 100;
    day(s);
    expect(s.res.food).toBeCloseTo(100 - eaten(s), 6);
    s.tick = 8 * TICKS_PER_DAY;
    s.res.food = 100;
    day(s);
    expect(s.res.food).toBeCloseTo(100 + 2 * PROD.farmer - eaten(s), 6);
  });
  it('adults eat 1 a day and children half', () => {
    const s = newGame(1);
    day(s);
    expect(eaten(s)).toBe(10); // 8 adults (chief included) and 4 children
    expect(s.res.food).toBeCloseTo(140, 6);
  });
  it('burns 2.5 wood a day per lived-in home in a snowy winter', () => {
    const s = newGame(1);
    s.tick = 24 * TICKS_PER_DAY;
    s.weather = 'snow';
    day(s);
    expect(s.res.wood).toBeCloseTo(80 - 3 * 2.5, 6); // council and 2 huts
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
