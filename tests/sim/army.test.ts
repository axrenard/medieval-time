import { describe, expect, it } from 'vitest';
import { ARMY, soldiers, villageMen } from '../../src/sim/army';
import { findSpot, placeBuilding } from '../../src/sim/build';
import { TICKS_PER_DAY } from '../../src/sim/calendar';
import { escorts } from '../../src/sim/caravans';
import { requisition, requisitionedBuilders, seasonalDomain, villagesOf } from '../../src/sim/domain';
import { economyTick } from '../../src/sim/economy';
import { ensureKingdom } from '../../src/sim/kingdom';
import { createRng } from '../../src/sim/rng';
import { newGame } from '../../src/sim/state';
import { ourStrength } from '../../src/sim/strength';
import type { GameState } from '../../src/sim/types';

const town = (): GameState => {
  const s = newGame(3);
  for (const n of s.neighbors) n.absorbed = 'union';
  s.rank = 'city';
  Object.assign(s.res, { gold: 2000, iron: 50, food: 500, wood: 500, ashlar: 500, tools: 100 });
  ensureKingdom(s);
  return s;
};
const enlist = (s: GameState, n: number) => s.villagers.filter((v) => v.role === null && v.birthDay < -16 * 32).slice(0, n).forEach((v) => { v.job = 'soldier'; });

describe('the soldiers', () => {
  it('are worth twice a guard, more with the arsenal’s arms, less without iron', () => {
    const s = town();
    const base = ourStrength(s);
    enlist(s, 2);
    expect(soldiers(s)).toHaveLength(2);
    expect(ourStrength(s)).toBe(base + 2 * ARMY.soldier);
    const p = findSpot(s, 'arsenal', true)!;
    placeBuilding(s, 'arsenal', p.x, p.y)!.built = true;
    expect(ourStrength(s)).toBe(base + 2 * (ARMY.soldier + ARMY.arms));
    s.today.unarmed = true;
    expect(ourStrength(s)).toBe(base + 2 * ARMY.unarmed);
  });
  it('keep their arms with the town’s iron', () => {
    const s = town();
    enlist(s, 2);
    for (let i = 0; i < TICKS_PER_DAY; i++) economyTick(s);
    expect(s.res.iron).toBeCloseTo(50 - 2 * ARMY.iron);
    s.res.iron = 0;
    for (let i = 0; i < TICKS_PER_DAY; i++) economyTick(s);
    expect(s.res.iron).toBe(0);
    expect(s.today.unarmed).toBe(true);
  });
  it('ride with the caravans', () => {
    const s = town();
    enlist(s, 2);
    expect(escorts(s)).toHaveLength(2);
  });
});

describe('the villages’ men', () => {
  it('a man in four comes to arms for a season; the village gives men or workers, not both', () => {
    const s = town();
    const v = villagesOf(s)[0];
    v.pop = 13;
    s.tick = 40 * TICKS_PER_DAY;
    const base = ourStrength(s);
    expect(requisition(s, v.id, 'soldiers').ok).toBe(true);
    expect(villageMen(s)).toBe(3);
    expect(requisitionedBuilders(s)).toBe(0);
    expect(ourStrength(s)).toBe(base + 3 * ARMY.villageMan);
    expect(requisition(s, v.id, 'workers')).toEqual({ ok: false, reason: 'cooldown' });
    s.tick = 48 * TICKS_PER_DAY;
    seasonalDomain(s, createRng(1));
    expect(villageMen(s)).toBe(0);
  });
});
