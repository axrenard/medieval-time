import { describe, expect, it } from 'vitest';
import { findSpot, placeBuilding } from '../../src/sim/build';
import { checkRank } from '../../src/sim/rank';
import { makeVillager, newGame } from '../../src/sim/state';
import { createRng } from '../../src/sim/rng';
import { TUTORIAL, tutorialStep } from '../../src/sim/tutorial';
import type { BuildingType, GameState } from '../../src/sim/types';

const build = (s: GameState, type: BuildingType) => {
  s.res = { wood: 999, stone: 999, food: 150, gold: 30, tools: 99, wool: 0, cloth: 0, beer: 0, iron: 0, bread: 0, ashlar: 0, hide: 0, fur: 0, paper: 0, spice: 0 };
  const p = findSpot(s, type)!;
  placeBuilding(s, type, p.x, p.y)!.built = true;
};

describe('tutorial', () => {
  it('starts with huts and moves on once the third hut stands', () => {
    const s = newGame(1);
    expect(TUTORIAL[s.tutorial.step].id).toBe('hut');
    tutorialStep(s);
    expect(s.tutorial.step).toBe(0);
    build(s, 'hut');
    tutorialStep(s);
    expect(TUTORIAL[s.tutorial.step].id).toBe('woodcutters');
  });
  it('stays put once skipped', () => {
    const s = newGame(1);
    s.tutorial.skipped = true;
    build(s, 'hut');
    tutorialStep(s);
    expect(s.tutorial.step).toBe(0);
  });
});

describe('rank', () => {
  const ready = (pop: number) => {
    const s = newGame(1);
    build(s, 'chapel');
    build(s, 'storehouse');
    s.flags.firstWinter = true;
    const rng = createRng(3);
    while (s.villagers.length < pop) s.villagers.push(makeVillager(s, rng, { ageYears: 20 }));
    return s;
  };
  it('waits for twenty souls', () => {
    const s = ready(19);
    checkRank(s);
    expect(s.rank).toBe('hamlet');
  });
  it('receives the lord’s letter once (it becomes a village by paying its fees)', () => {
    const s = ready(20);
    checkRank(s);
    checkRank(s);
    expect(s.rank).toBe('hamlet');
    expect(s.events.pending?.id).toBe('lord_letter');
    expect(s.events.scheduled.filter((e) => e.id === 'lord_letter')).toHaveLength(0);
  });
});

describe('tutorial and the lord', () => {
  it('asks to receive the envoy after the storehouse, before winter', () => {
    const ids = TUTORIAL.map((o) => o.id);
    expect(ids.indexOf('envoy')).toBe(ids.indexOf('storehouse') + 1);
    expect(ids.indexOf('winter')).toBe(ids.indexOf('envoy') + 1);
    const s = newGame(1);
    const envoy = TUTORIAL.find((o) => o.id === 'envoy')!;
    expect(envoy.done(s)).toBe(false);
    s.flags.envoyMet = true;
    expect(envoy.done(s)).toBe(true);
  });
});
