import { describe, expect, it } from 'vitest';
import { EVENTS } from '../../src/content/events';
import { DAYS_PER_SEASON, DAYS_PER_YEAR, TICKS_PER_DAY } from '../../src/sim/calendar';
import { dailyEvents, resolve } from '../../src/sim/events';
import { housingCapacity } from '../../src/sim/housing';
import { createRng } from '../../src/sim/rng';
import { buyFreeFair, buySerfs, callCrier, CRIER, crierPrice, dailySettlers, FREE_FAIR, SERFS } from '../../src/sim/settlers';
import { newGame } from '../../src/sim/state';
import type { GameState } from '../../src/sim/types';

/** A village with écus and room: n empty houses of six beds. */
const village = (beds = 12) => {
  const s = newGame(3);
  s.rank = 'village';
  s.res.gold = 2000;
  for (let k = 0; k < Math.ceil(beds / 6); k++) s.buildings.push({ id: s.nextId++, type: 'house', x: 2 + 3 * k, y: 2, built: true, progress: 99 });
  return s;
};
const toDay = (s: GameState, d: number) => { s.tick = d * TICKS_PER_DAY; };
/** Lets the day's events come, and welcomes whoever it is. */
const arrive = (s: GameState, id: string, choice: string) => {
  const rng = createRng(5);
  dailyEvents(s, rng, EVENTS);
  expect(s.events.pending?.id).toBe(id);
  resolve(s, rng, EVENTS, choice);
};
const free = (s: GameState) => housingCapacity(s) - s.villagers.length;

describe('the crier', () => {
  it('a village only, with écus and beds enough', () => {
    const s = village();
    s.rank = 'hamlet';
    expect(callCrier(s)).toEqual({ ok: false, reason: 'rank' });
    s.rank = 'village';
    s.res.gold = 10;
    expect(callCrier(s)).toEqual({ ok: false, reason: 'gold' });
    const full = village(0);
    expect(free(full)).toBeLessThan(CRIER.minBeds);
    expect(callCrier(full)).toEqual({ ok: false, reason: 'beds' });
  });
  it('costs more each time, and once a season', () => {
    const s = village();
    toDay(s, 40);
    expect(crierPrice(s)).toBe(CRIER.price);
    expect(callCrier(s).ok).toBe(true);
    expect(s.res.gold).toBe(2000 - CRIER.price);
    expect(crierPrice(s)).toBe(Math.round(CRIER.price * CRIER.growth));
    expect(callCrier(s)).toEqual({ ok: false, reason: 'cooldown' });
    toDay(s, 40 + CRIER.everyDays);
    s.events.scheduled = [];
    expect(callCrier(s).ok).toBe(true);
  });
  it('a family comes a few days later: three, and more when the village is happy', () => {
    for (const [mood, n] of [[50, 3], [65, 4], [85, 5]] as const) {
      const s = village(12);
      for (const v of s.villagers) v.happiness = mood;
      toDay(s, 40);
      callCrier(s);
      const before = s.villagers.length;
      toDay(s, 40 + CRIER.travelDays);
      arrive(s, 'crier_family', 'welcome');
      expect(s.villagers.length - before, `mood ${mood}`).toBe(n);
    }
  });
});

describe('serfs bought from the king', () => {
  it('three of them for their price, if there are beds; they come by the road two days later', () => {
    const s = village();
    toDay(s, 40);
    const before = s.villagers.length;
    expect(buySerfs(s).ok).toBe(true);
    expect(s.res.gold).toBe(2000 - SERFS.n * SERFS.price);
    toDay(s, 40 + SERFS.arriveDays);
    arrive(s, 'serfs_freed', 'welcome');
    expect(s.villagers.length - before).toBe(SERFS.n);
    expect(buySerfs(s)).toEqual({ ok: false, reason: 'cooldown' });
    expect(buySerfs(village(0))).toEqual({ ok: false, reason: 'beds' });
  });
  it('the king takes it after his temper: a greedy one is pleased, a warlike one less so', () => {
    for (const [temper, sign] of [['greedy', 1], ['pious', 1], ['warlike', -1]] as const) {
      const s = village();
      s.lord.temper = temper;
      s.lord.relation = 0;
      buySerfs(s);
      expect(Math.sign(s.lord.relation), temper).toBe(sign);
    }
  });
});

describe('the free fair', () => {
  it('bought once from the king, from the rank of village', () => {
    const s = village();
    s.rank = 'hamlet';
    expect(buyFreeFair(s)).toEqual({ ok: false, reason: 'rank' });
    s.rank = 'village';
    expect(buyFreeFair(s).ok).toBe(true);
    expect(s.res.gold).toBe(2000 - FREE_FAIR.price);
    expect(s.flags.freeFair).toBe(true);
    expect(buyFreeFair(s)).toEqual({ ok: false, reason: 'already' });
  });
  it('held every autumn: écus, good cheer, and some merchants may stay', () => {
    const s = village();
    buyFreeFair(s);
    const autumn = DAYS_PER_YEAR + 2 * DAYS_PER_SEASON;
    toDay(s, autumn - 1);
    dailySettlers(s);
    expect(s.events.pending).toBeNull();
    toDay(s, autumn);
    dailySettlers(s);
    expect(s.events.pending?.id).toBe('free_fair');
    const gold = s.res.gold;
    resolve(s, createRng(1), EVENTS, 'stalls');
    expect(s.res.gold).toBeGreaterThan(gold);
    // not without the charter
    const none = village();
    toDay(none, autumn);
    dailySettlers(none);
    expect(none.events.pending).toBeNull();
  });
});
