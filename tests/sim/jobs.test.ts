import { describe, expect, it } from 'vitest';
import { demolish, findSpot, placeBuilding } from '../../src/sim/build';
import { ageYears, dayOf } from '../../src/sim/calendar';
import { occupancy } from '../../src/sim/grid';
import { assignHomes, housingCapacity } from '../../src/sim/housing';
import { assignWorkers, distanceFactor, setJobTarget, workforce } from '../../src/sim/jobs';
import { createRng } from '../../src/sim/rng';
import { makeVillager, newGame } from '../../src/sim/state';
import type { BuildingType, GameState } from '../../src/sim/types';

function build(s: GameState, type: BuildingType) {
  const p = findSpot(s, type)!;
  const b = placeBuilding(s, type, p.x, p.y)!;
  b.built = true;
  return b;
}
const isChild = (s: GameState, birthDay: number) => ageYears(birthDay, dayOf(s.tick)) < 14;

describe('housing', () => {
  it('houses the 12 founders and leaves a 13th homeless until a hut is built', () => {
    const s = newGame(1);
    expect(housingCapacity(s)).toBe(12);
    const v = makeVillager(s, createRng(1), { ageYears: 30 });
    s.villagers.push(v);
    assignHomes(s);
    expect(v.home).toBeNull();
    build(s, 'hut');
    assignHomes(s);
    expect(v.home).not.toBeNull();
  });
});

describe('jobs', () => {
  it('has no woodcutter places without a woodcutter hut', () => {
    expect(setJobTarget(newGame(1), 'woodcutter', 3)).toBe(0);
  });
  it('caps targets by slots and by free adults', () => {
    const s = newGame(1);
    build(s, 'woodcutter');
    expect(setJobTarget(s, 'woodcutter', 9)).toBe(4);
    expect(setJobTarget(s, 'builder', 5)).toBe(3); // 7 workers (the chief does not work), 4 taken
  });
  it('assigns adults only, to a real workplace', () => {
    const s = newGame(1);
    const wc = build(s, 'woodcutter');
    setJobTarget(s, 'woodcutter', 4);
    setJobTarget(s, 'builder', 2);
    assignWorkers(s, occupancy(s));
    const cutters = s.villagers.filter((v) => v.job === 'woodcutter');
    expect(cutters).toHaveLength(4);
    expect(cutters.every((v) => v.work === wc.id && v.workDist > 0)).toBe(true);
    expect(s.villagers.filter((v) => v.job === 'builder')).toHaveLength(2);
    expect(s.villagers.filter((v) => isChild(s, v.birthDay)).every((v) => v.job === null)).toBe(true);
  });
  it('frees workers and clamps the target when their workplace is demolished', () => {
    const s = newGame(1);
    const wc = build(s, 'woodcutter');
    setJobTarget(s, 'woodcutter', 4);
    assignWorkers(s, occupancy(s));
    demolish(s, wc.id);
    assignWorkers(s, occupancy(s));
    expect(s.villagers.every((v) => v.job === null)).toBe(true);
    expect(s.jobTargets.woodcutter).toBe(0);
  });
  it('clamps targets when adults disappear', () => {
    const s = newGame(1);
    setJobTarget(s, 'builder', 7);
    s.villagers = s.villagers.filter((v) => isChild(s, v.birthDay) || v.sex === 'f');
    assignWorkers(s, occupancy(s));
    expect(s.jobTargets.builder).toBe(workforce(s).length);
    expect(workforce(s).length).toBeLessThan(7);
    expect(s.villagers.filter((v) => v.job === 'builder')).toHaveLength(workforce(s).length);
  });
  it('keeps producers before builders when adults run short', () => {
    const s = newGame(1);
    build(s, 'woodcutter');
    setJobTarget(s, 'woodcutter', 4);
    setJobTarget(s, 'builder', 2);
    const gone = workforce(s).slice(0, workforce(s).length - 4); // keep 4 workers
    s.villagers = s.villagers.filter((v) => !gone.includes(v));
    assignWorkers(s, occupancy(s));
    expect(s.jobTargets.woodcutter).toBe(4);
    expect(s.jobTargets.builder).toBe(0);
  });
  it('turns walking distance into a productivity factor', () => {
    expect(distanceFactor(10)).toBe(1);
    expect(distanceFactor(50)).toBe(0.6);
    expect(distanceFactor(31)).toBeCloseTo(0.8, 5);
  });
});
