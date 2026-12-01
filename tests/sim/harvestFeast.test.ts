import { describe, expect, it } from 'vitest';
import { DAYS_PER_SEASON, DAYS_PER_YEAR, TICKS_PER_DAY } from '../../src/sim/calendar';
import { dailyBalance } from '../../src/sim/economy';
import { dailyHarvestFeast, HARVEST_FEAST } from '../../src/sim/festivals';
import { newGame } from '../../src/sim/state';

/** A hamlet on a day of the given season (0 spring … 3 winter), with that many days of food in store. */
const hamlet = (season: number, days: number) => {
  const s = newGame(1);
  s.tick = (DAYS_PER_YEAR + season * DAYS_PER_SEASON + 1) * TICKS_PER_DAY;
  s.res.food = days * dailyBalance(s).used.food;
  return s;
};

describe('the harvest feast, a mark for the player', () => {
  it('comes in autumn as soon as the granaries hold 8 days of what the village eats', () => {
    expect(HARVEST_FEAST.days).toBe(8);
    const s = hamlet(2, 8);
    dailyHarvestFeast(s);
    expect(s.events.pending?.id).toBe('harvest_feast');
  });
  it('not a day short of it, nor in another season', () => {
    const short = hamlet(2, 7.9);
    dailyHarvestFeast(short);
    expect(short.events.pending).toBeNull();
    const summer = hamlet(1, 20);
    dailyHarvestFeast(summer);
    expect(summer.events.pending).toBeNull();
  });
  it('once a year', () => {
    const s = hamlet(2, 20);
    s.events.history.harvest_feast = DAYS_PER_YEAR + 2 * DAYS_PER_SEASON; // held at the start of this autumn
    dailyHarvestFeast(s);
    expect(s.events.pending).toBeNull();
    s.events.history.harvest_feast = 2 * DAYS_PER_SEASON; // last year's
    dailyHarvestFeast(s);
    expect(s.events.pending?.id).toBe('harvest_feast');
  });
});
