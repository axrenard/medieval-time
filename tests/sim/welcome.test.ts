import { describe, expect, it } from 'vitest';
import { EVENTS } from '../../src/content/events';
import { TICKS_PER_DAY } from '../../src/sim/calendar';
import { eligible, eventWeight, welcomeBoost } from '../../src/sim/events';
import { newGame } from '../../src/sim/state';
import type { GameState } from '../../src/sim/types';

const village = (mood: number): GameState => {
  const s = newGame(1);
  s.rank = 'village';
  s.res.food = 200;
  for (const v of s.villagers) v.happiness = mood;
  for (const b of s.buildings) if (b.type === 'hut') b.type = 'house'; // free beds
  return s;
};

describe('a happy village draws newcomers', () => {
  it('come back soon: a month for the day-labourers, two for the families and the refugees', () => {
    const cd = (id: string) => EVENTS.find((e) => e.id === id)!.cooldown;
    expect([cd('travellers_settle'), cd('families_come'), cd('refugees')]).toEqual([32, 64, 64]);
  });
  it('the offers to settle are marked as such', () => {
    const ids = EVENTS.filter((e) => e.welcoming).map((e) => e.id);
    expect(ids).toEqual(expect.arrayContaining(['refugees', 'families_come', 'travellers_settle']));
  });
  it('x 2 x happiness / 100: as usual at 50, half at 25, never under a quarter, almost twice at 90', () => {
    expect(welcomeBoost(village(50))).toBeCloseTo(1);
    expect(welcomeBoost(village(25))).toBeCloseTo(0.5);
    expect(welcomeBoost(village(5))).toBeCloseTo(0.25);
    expect(welcomeBoost(village(90))).toBeCloseTo(1.8);
  });
  it('a happy village hears the offers again sooner', () => {
    const def = EVENTS.find((e) => e.id === 'families_come')!;
    const sad = village(56), glad = village(90);
    for (const s of [sad, glad]) {
      s.tick = 200 * TICKS_PER_DAY;
      s.events.history.families_come = 200 - 40; // 40 days ago: under the usual 64 (57 at 56 of happiness, 36 at 90)
    }
    expect(eligible(sad, def)).toBe(false);
    expect(eligible(glad, def)).toBe(true);
  });
  it('and gives them more weight in the daily draw (other events unchanged)', () => {
    const offer = EVENTS.find((e) => e.id === 'travellers_settle')!, other = EVENTS.find((e) => !e.welcoming && !e.forced)!;
    expect(eventWeight(village(90), offer)).toBeCloseTo(offer.weight * 1.8);
    expect(eventWeight(village(25), offer)).toBeCloseTo(offer.weight * 0.5);
    expect(eventWeight(village(90), other)).toBe(other.weight);
  });
});
