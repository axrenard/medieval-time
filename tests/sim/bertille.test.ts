// Bertille (Axel, 02/12): a girl of the hamlet, one of the story's faces from the start; Ermengarde's apprentice if the chief
// agrees, the village's healer after Ermengarde's last winter.
import { describe, expect, it } from 'vitest';
import { EVENTS } from '../../src/content/events';
import { newlyEarned } from '../../src/sim/achievements';
import { ageYears, dayOf, DAYS_PER_SEASON, DAYS_PER_YEAR, TICKS_PER_DAY } from '../../src/sim/calendar';
import { eligible, holds, resolve, textParams } from '../../src/sim/events';
import { dailyHealer, HEALER_STORY } from '../../src/sim/healer';
import { byRole, isFace } from '../../src/sim/people';
import { newGame } from '../../src/sim/state';
import type { GameState } from '../../src/sim/types';
import { fixedRng } from '../helpers';

const toDay = (s: GameState, d: number) => { s.tick = d * TICKS_PER_DAY; };
const def = (id: string) => EVENTS.find((e) => e.id === id)!;
const close = (s: GameState) => { s.events.pending = null; };
// a winter day, Ermengarde turned 72
const lastWinter = (s: GameState) => {
  const d = 7 * DAYS_PER_YEAR + 3 * DAYS_PER_SEASON + 1;
  toDay(s, d);
  byRole(s, 'elder')!.birthDay = d - HEALER_STORY.farewellAge * DAYS_PER_YEAR - 1;
};

describe('Bertille', () => {
  it('is a girl of the hamlet from the start, one of the story’s faces, without changing who lives there', () => {
    const s = newGame(1);
    const b = byRole(s, 'healer')!;
    expect(b.name).toBe('Bertille');
    expect(b.sex).toBe('f');
    expect(ageYears(b.birthDay, dayOf(s.tick))).toBe(12);
    expect(isFace(b)).toBe(true);
    expect(s.villagers).toHaveLength(12);
  });
  it('becomes Ermengarde’s apprentice, surely offered in the second year', () => {
    const s = newGame(1);
    toDay(s, HEALER_STORY.apprenticeDay - 1);
    dailyHealer(s);
    expect(s.events.pending).toBeNull();
    toDay(s, HEALER_STORY.apprenticeDay);
    dailyHealer(s);
    expect(s.events.pending?.id).toBe('elder_apprentice');
    expect(eligible(s, def('elder_apprentice'))).toBe(false); // never drawn at random
    resolve(s, fixedRng([0.5]), EVENTS, 'teach');
    expect(s.flags.healer).toBe(true);
    close(s);
    dailyHealer(s);
    expect(s.events.pending).toBeNull(); // once
  });
  it('Ermengarde’s last winter: she dies, Bertille takes her place and her events', () => {
    const s = newGame(1);
    s.flags.healer = true;
    lastWinter(s);
    dailyHealer(s);
    expect(s.events.pending?.id).toBe('elder_farewell');
    resolve(s, fixedRng([0.5]), EVENTS, 'simple');
    expect(byRole(s, 'elder')).toBeNull();
    expect(s.events.pending?.outcome).toBe('then');
    expect(s.chronicle.some((e) => e.key === 'chronicle.death.elder')).toBe(true);
    close(s);
    expect(holds(s, { wise: true })).toBe(true);
    expect(textParams(s, { id: 'elder_remedy', subject: null, neighbor: null, choice: null, outcome: null } as never).elder).toBe('Bertille');
    s.villagers[0].sick = true;
    expect(eligible(s, def('elder_remedy'))).toBe(true);
    expect(newlyEarned(s, {})).toContain('healer');
  });
  it('without the apprenticeship, nobody takes her place', () => {
    const s = newGame(1);
    s.events.history.elder_apprentice = HEALER_STORY.apprenticeDay; // offered, refused
    lastWinter(s);
    dailyHealer(s);
    resolve(s, fixedRng([0.5]), EVENTS, 'simple');
    expect(s.events.pending?.outcome).toBe('else');
    close(s);
    expect(holds(s, { wise: true })).toBe(false);
    s.villagers[0].sick = true;
    expect(eligible(s, def('elder_remedy'))).toBe(false);
    expect(newlyEarned(s, {})).not.toContain('healer');
  });
  it('the farewell waits for winter and Ermengarde’s 72 years', () => {
    const s = newGame(1);
    s.flags.healer = true;
    lastWinter(s);
    toDay(s, dayOf(s.tick) - DAYS_PER_SEASON); // autumn
    dailyHealer(s);
    expect(s.events.pending).toBeNull();
    lastWinter(s);
    byRole(s, 'elder')!.birthDay += 2 * DAYS_PER_YEAR; // 70
    dailyHealer(s);
    expect(s.events.pending).toBeNull();
  });
  it('the old achievement on Ermengarde is gone', () => {
    const s = newGame(1);
    toDay(s, 11 * DAYS_PER_YEAR);
    expect(newlyEarned(s, {})).not.toContain('elder');
  });
});
