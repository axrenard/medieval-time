import { describe, expect, it } from 'vitest';
import { t } from '../../src/i18n/t';
import { TICKS_PER_DAY } from '../../src/sim/calendar';
import { chronicleText } from '../../src/sim/chronicle';
import { killVillager } from '../../src/sim/population';
import { newGame } from '../../src/sim/state';
import { step } from '../../src/sim/tick';
import type { GameState } from '../../src/sim/types';

// The hamlet is kept fed and warm: these tests are about the chronicle, not survival.
const runTo = (s: GameState, day: number) => {
  while (s.tick < day * TICKS_PER_DAY + 1 && !s.ended) { s.res.food = 150; s.res.wood = 150; step(s); }
};
const winterEntries = (s: GameState) => s.chronicle.filter((e) => e.key.startsWith('chronicle.winter.'));

describe('chronicle', () => {
  it('sums up the first winter once, in the spring', () => {
    const s = newGame(1);
    s.res.wood = 150;
    runTo(s, 31);
    expect(winterEntries(s)).toHaveLength(0);
    runTo(s, 33);
    expect(winterEntries(s)).toHaveLength(1);
    expect(winterEntries(s)[0].params?.year).toBe(1);
  });
  it('counts the deaths from cold apart', () => {
    const s = newGame(1);
    s.tick = 24 * TICKS_PER_DAY + 6;
    s.res.wood = 150;
    killVillager(s, s.villagers[8], 'cold');
    killVillager(s, s.villagers[8], 'age');
    runTo(s, 33);
    const e = winterEntries(s)[0];
    expect(e.key).toBe('chronicle.winter.deaths');
    expect(e.params!.cold).toBeGreaterThanOrEqual(1);
    expect(Number(e.params!.deaths)).toBeGreaterThanOrEqual(2);
  });
  it('reads as a text, season by season', () => {
    const s = newGame(1, { hamletName: 'Testville' });
    const text = chronicleText(s, t);
    expect(text).toContain('Printemps de l’an 1');
    expect(text).toContain('Testville');
  });
  it('ends when the hamlet is empty, and time stops', () => {
    const s = newGame(1);
    s.villagers = [];
    runTo(s, 2);
    expect(s.ended).toBe(true);
    expect(s.chronicle.at(-1)?.key).toBe('chronicle.end');
    const tick = s.tick;
    step(s);
    expect(s.tick).toBe(tick);
  });
});
