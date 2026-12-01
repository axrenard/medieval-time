import { describe, expect, it } from 'vitest';
import { DAYS_PER_YEAR, dayOf, TICKS_PER_DAY } from '../../src/sim/calendar';
import { dailyPopulation, happinessTarget, seasonalPopulation } from '../../src/sim/population';
import { newGame } from '../../src/sim/state';
import type { Building, GameState } from '../../src/sim/types';
import { fixedRng } from '../helpers';

function plain(): GameState {
  const s = newGame(1);
  for (const v of s.villagers) v.traits = [];
  return s;
}
const addBuilt = (s: GameState, type: Building['type']) =>
  s.buildings.push({ id: s.nextId++, type, x: 0, y: 0, built: true, progress: 0 });

describe('happinessTarget', () => {
  it('is 60 for a fed, housed villager without chapel', () => {
    const s = plain();
    expect(happinessTarget(s.villagers[0], s)).toBe(60);
  });
  it('drops to 0 when hungry and homeless', () => {
    const s = plain();
    s.today.hungry = true;
    s.villagers[0].home = null;
    expect(happinessTarget(s.villagers[0], s)).toBe(0);
  });
  it('rises by 10 for everyone with a chapel (no more pious villagers)', () => {
    const s = plain();
    const v = s.villagers[0];
    v.traits = ['pious' as never];
    expect(happinessTarget(v, s)).toBe(60);
    addBuilt(s, 'chapel');
    expect(happinessTarget(v, s)).toBe(70);
  });
  it('mourns at most 15 points for recent deaths', () => {
    const s = plain();
    s.recentDeaths = [0, 0, 0, 0];
    expect(happinessTarget(s.villagers[0], s)).toBe(45);
  });
  it('suffers from the cold in winter', () => {
    const s = plain();
    s.tick = 24 * TICKS_PER_DAY;
    s.weather = 'snow';
    s.today.cold = true;
    expect(happinessTarget(s.villagers[0], s)).toBe(30);
  });
});

describe('dailyPopulation', () => {
  it('lets the starving die, with an alert, and removes them', () => {
    const s = plain();
    s.today.hungry = true;
    for (const v of s.villagers) v.hungerDays = 3;
    dailyPopulation(s, fixedRng([0]));
    expect(s.villagers.length).toBeLessThan(12);
    const a = s.alerts.find((x) => x.key.startsWith('alert.death'))!;
    expect(a.params!.cause).toBe('hunger');
    expect(s.recentDeaths.length).toBe(12 - s.villagers.length);
  });
  it('spares everyone on a lucky day', () => {
    const s = plain();
    s.today.hungry = true;
    for (const v of s.villagers) v.hungerDays = 3;
    dailyPopulation(s, fixedRng([0.99]));
    expect(s.villagers).toHaveLength(12);
  });
  it('moves happiness 10 % toward its target', () => {
    const s = plain();
    s.villagers[0].happiness = 40;
    dailyPopulation(s, fixedRng([0.99]));
    expect(s.villagers[0].happiness).toBeCloseTo(42, 6);
  });
});

describe('seasonalPopulation', () => {
  it('brings a baby into its mother’s hut when there is room and food', () => {
    const s = plain();
    s.villagers = s.villagers.slice(0, 10); // drop the 2 ordinary children: room in the 2nd hut
    const mother = s.villagers[8];
    mother.sex = 'f';
    mother.birthDay = dayOf(s.tick) - 25 * DAYS_PER_YEAR;
    seasonalPopulation(s, fixedRng([0]));
    const baby = s.villagers.find((v) => v.birthDay === dayOf(s.tick))!;
    expect(baby).toBeDefined();
    expect(baby.home).toBe(mother.home);
    expect(s.alerts.some((a) => a.key === 'alert.birth')).toBe(true);
  });
  it('has no births when the huts are full', () => {
    const s = plain();
    seasonalPopulation(s, fixedRng([0.1]));
    expect(s.villagers).toHaveLength(12);
  });
  it('lets a miserable adult leave', () => {
    const s = plain();
    s.villagers[8].happiness = 10; // an ordinary adult
    const name = s.villagers[8].name;
    seasonalPopulation(s, fixedRng([0]));
    expect(s.villagers.some((v) => v.name === name)).toBe(false);
    expect(s.alerts.some((a) => a.key === 'alert.departure')).toBe(true);
  });
  it('never lets the chief walk away', () => {
    const s = plain();
    s.villagers[0].happiness = 10;
    seasonalPopulation(s, fixedRng([0]));
    expect(s.villagers.some((v) => v.role === 'chief')).toBe(true);
  });
});

describe('after each winter, a hamlet doing well draws newcomers', () => {
  // the first day of spring of the 2nd year; no birth, no departure (the rng says no to every chance)
  const spring = (mood: number, huts: number) => {
    const s = plain();
    s.tick = DAYS_PER_YEAR * TICKS_PER_DAY;
    for (const v of s.villagers) v.happiness = mood;
    for (let i = 0; i < huts; i++) addBuilt(s, 'hut');
    s.res.food = 40; // low after the winter, but nobody hungry
    return s;
  };
  const arrived = (s: GameState) => s.alerts.find((a) => a.key === 'alert.springNewcomers')?.params?.n;
  it('three at least, one more for each 10 points of happiness above 55, as beds allow', () => {
    const s = spring(70, 2);
    seasonalPopulation(s, fixedRng([0.99]));
    expect(arrived(s)).toBe(4);
    expect(s.villagers).toHaveLength(16);
  });
  it('none without a roof for them: the player is told to build huts', () => {
    const s = spring(70, 0);
    seasonalPopulation(s, fixedRng([0.99]));
    expect(s.villagers).toHaveLength(12);
    expect(s.alerts.some((a) => a.key === 'alert.springNoRoom')).toBe(true);
  });
  it('none to a gloomy hamlet, nor to a starving one', () => {
    const gloomy = spring(45, 2);
    seasonalPopulation(gloomy, fixedRng([0.99]));
    expect(gloomy.villagers).toHaveLength(12);
    const starving = spring(70, 2);
    starving.today.hungry = true;
    seasonalPopulation(starving, fixedRng([0.99]));
    expect(starving.villagers).toHaveLength(12);
  });
});
