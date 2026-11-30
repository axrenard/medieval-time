// Écus that bring people: the crier sent round the towns, serfs bought free from the king, the free fair of autumn.
import { dayOf, DAYS_PER_SEASON, DAYS_PER_YEAR } from './calendar';
import { addRelation, type ActionResult } from './diplomacy';
import { trigger } from './events';
import { housingCapacity } from './housing';
import { atLeast, type GameState, type Temper } from './types';

/** The crier: a family found in the towns around (three, more if the village is happy); dearer each time, once a season. */
export const CRIER = { price: 60, growth: 1.5, everyDays: DAYS_PER_SEASON, travelDays: 4, minBeds: 3 };
/** Serfs bought free from the king's domain: three at a time, twice a year at most. */
export const SERFS = { n: 3, price: 40, everyDays: 2 * DAYS_PER_SEASON, arriveDays: 2 };
/** How the king takes it: a greedy one loves the money, a pious one the good deed, a warlike one loses his men. */
const SERFS_RELATION: Record<Temper, number> = { greedy: 5, pious: 3, friendly: 2, fair: 1, warlike: -3 };
/** The free fair: the king's charter, bought once; held on the first day of autumn every year. */
export const FREE_FAIR = { price: 400, relation: 5 };

const freeBeds = (s: GameState) => housingCapacity(s) - s.villagers.length;
const queued = (s: GameState, id: string) => s.events.pending?.id === id || s.events.scheduled.some((e) => e.id === id);
const later = (s: GameState, days: number, id: string) => s.events.scheduled.push({ day: dayOf(s.tick) + days, id, subject: null, neighbor: null });

export const crierPrice = (s: GameState) => Math.round(CRIER.price * CRIER.growth ** (s.crier?.calls ?? 0));
export const crierWait = (s: GameState) => Math.max(0, (s.crier?.next ?? 0) - dayOf(s.tick));

export function callCrier(s: GameState): ActionResult {
  if (!atLeast(s.rank, 'village')) return { ok: false, reason: 'rank' };
  if (crierWait(s) > 0 || queued(s, 'crier_family')) return { ok: false, reason: 'cooldown' };
  if (freeBeds(s) < CRIER.minBeds) return { ok: false, reason: 'beds' };
  const price = crierPrice(s);
  if (s.res.gold < price) return { ok: false, reason: 'gold' };
  s.res.gold -= price;
  s.crier = { calls: (s.crier?.calls ?? 0) + 1, next: dayOf(s.tick) + CRIER.everyDays };
  later(s, CRIER.travelDays, 'crier_family');
  return { ok: true };
}

export const serfsWait = (s: GameState) => Math.max(0, (s.lord.serfs ?? 0) - dayOf(s.tick));

export function buySerfs(s: GameState): ActionResult {
  if (!atLeast(s.rank, 'village')) return { ok: false, reason: 'rank' };
  if (serfsWait(s) > 0 || queued(s, 'serfs_freed')) return { ok: false, reason: 'cooldown' };
  if (freeBeds(s) < SERFS.n) return { ok: false, reason: 'beds' };
  const price = SERFS.n * SERFS.price;
  if (s.res.gold < price) return { ok: false, reason: 'gold' };
  s.res.gold -= price;
  addRelation(s.lord, SERFS_RELATION[s.lord.temper]);
  s.lord.serfs = dayOf(s.tick) + SERFS.everyDays;
  later(s, SERFS.arriveDays, 'serfs_freed');
  return { ok: true };
}

export function buyFreeFair(s: GameState): ActionResult {
  if (!atLeast(s.rank, 'village')) return { ok: false, reason: 'rank' };
  if (s.flags.freeFair) return { ok: false, reason: 'already' };
  if (s.res.gold < FREE_FAIR.price) return { ok: false, reason: 'gold' };
  s.res.gold -= FREE_FAIR.price;
  s.flags.freeFair = true;
  addRelation(s.lord, FREE_FAIR.relation);
  s.chronicle.push({ day: dayOf(s.tick), key: 'chronicle.freeFair', params: { hamlet: s.hamletName } });
  return { ok: true };
}

/** Each day: the free fair opens on the first day of autumn. */
export function dailySettlers(s: GameState): void {
  const day = dayOf(s.tick);
  if (s.flags.freeFair && day % DAYS_PER_YEAR === 2 * DAYS_PER_SEASON && s.events.history.free_fair !== day && !queued(s, 'free_fair')) trigger(s, 'free_fair');
}
