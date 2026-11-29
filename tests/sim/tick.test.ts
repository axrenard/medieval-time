import { describe, expect, it } from 'vitest';
import { findSpot, placeBuilding } from '../../src/sim/build';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '../../src/sim/calendar';
import { setJobTarget } from '../../src/sim/jobs';
import { serialize } from '../../src/sim/save';
import { newGame } from '../../src/sim/state';
import { step } from '../../src/sim/tick';
import type { BuildingType, GameState } from '../../src/sim/types';

const place = (s: GameState, type: BuildingType) => { const p = findSpot(s, type)!; return placeBuilding(s, type, p.x, p.y)!; };
const sane = (s: GameState) => {
  for (const n of Object.values(s.res)) { expect(Number.isFinite(n)).toBe(true); expect(n).toBeGreaterThanOrEqual(0); }
  for (const v of s.villagers) expect(Number.isFinite(v.happiness)).toBe(true);
};

describe('step', () => {
  it('is deterministic', () => {
    const run = () => {
      const s = newGame(7);
      place(s, 'woodcutter');
      setJobTarget(s, 'builder', 2);
      for (let i = 0; i < 600; i++) step(s);
      setJobTarget(s, 'woodcutter', 3);
      for (let i = 0; i < 1400; i++) step(s);
      return serialize(s);
    };
    expect(run()).toBe(run());
  });

  it('survives 5 years of neglect and an empty hamlet', () => {
    const s = newGame(3);
    for (let i = 0; i < 5 * DAYS_PER_YEAR * TICKS_PER_DAY; i++) {
      step(s);
      if (i % TICKS_PER_DAY === 0) sane(s);
    }
    s.villagers = [];
    for (let i = 0; i < 200; i++) step(s);
    sane(s);
  });

  it('keeps a reasonably run hamlet alive through its first winter', () => {
    const s = newGame(1);
    const sites = [place(s, 'field'), place(s, 'woodcutter'), place(s, 'hunter')];
    setJobTarget(s, 'builder', 2);
    let staffed = false;
    while (s.tick < DAYS_PER_YEAR * TICKS_PER_DAY) {
      step(s);
      if (!staffed && sites.every((b) => b.built)) {
        setJobTarget(s, 'builder', 0);
        for (const j of ['farmer', 'woodcutter', 'hunter'] as const) setJobTarget(s, j, 2);
        staffed = true;
      }
    }
    expect(staffed).toBe(true);
    expect(s.villagers.length).toBeGreaterThan(0);
  });

  it('flags the first new season at tick 240', () => {
    const s = newGame(1);
    let last = { newDay: false, newSeason: false };
    while (s.tick < 239) last = step(s);
    expect(last.newSeason).toBe(false);
    expect(step(s).newSeason).toBe(true);
    expect(s.tick).toBe(240);
  });

  it('drops alerts from past days', () => {
    const s = newGame(1);
    s.alerts.push({ key: 'old', day: -5 });
    for (let i = 0; i < TICKS_PER_DAY; i++) step(s);
    expect(s.alerts.some((a) => a.key === 'old')).toBe(false);
  });
});
