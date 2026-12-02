import { LUXURY } from '../content/balance';
import { ageYears, dayOf } from './calendar';
import { ADULT_AGE } from './jobs';
import { layerOf } from './layers';
import { mouths } from './economy';
import { trigger } from './events';
import { atLeast, type GameState, type TaxRate } from './types';

/** The burghers' tax, per adult and per season: the heavier, the gloomier. */
export const BOURG_TAX: Record<TaxRate, { gold: number; mood: number }> = {
  none: { gold: 0, mood: 4 }, low: { gold: 1, mood: 0 }, normal: { gold: 2, mood: -4 }, high: { gold: 3, mood: -10 },
};
export const TAX_RATES = Object.keys(BOURG_TAX) as TaxRate[];
/** Josse, mayor, sets the burghers' tax himself: normal (M4). */
export const taxRateOf = (s: GameState): TaxRate => (s.flags.mayor_josse ? 'normal' : s.taxRate ?? 'low');

/** The burghers want their liberties a while after the bourg is born: the charter, bought from the lord or granted. */
export const CHARTER = { afterDays: 16, price: 200 };

/** What a bourg needs to become a town (the town itself comes in a later version). */
export const CITY = { pop: 80, guilds: 3 };
export type GoalStep = { id: 'pop' | 'wall' | 'church' | 'guilds' | 'council'; done: boolean; n?: number; of?: number };
export function cityGoal(s: GameState): GoalStep[] {
  const built = (type: string) => s.buildings.filter((b) => b.type === type && b.built).length;
  return [
    { id: 'pop', done: s.villagers.length >= CITY.pop, n: s.villagers.length, of: CITY.pop },
    { id: 'wall', done: !!s.flags.wall },
    { id: 'church', done: built('church') > 0 },
    { id: 'guilds', done: built('guild') >= CITY.guilds, n: built('guild'), of: CITY.guilds },
    { id: 'council', done: !!s.flags.council },
  ];
}

/** The council of burghers (from the charter) is what levies the burghers' tax. */
export const hasCouncil = (s: GameState) => atLeast(s.rank, 'bourg') && !!s.flags.council;

/** The adult burghers: those who pay the burghers' tax. */
export function taxPayers(s: GameState): number {
  const day = dayOf(s.tick), homes = new Map(s.buildings.map((b) => [b.id, b.type]));
  return s.villagers.filter((v) => ageYears(v.birthDay, day) >= ADULT_AGE && layerOf(s, v, homes) === 'burgher').length;
}

/** The adult notables: they pay twice the burghers' tax. */
export function notablePayers(s: GameState): number {
  const day = dayOf(s.tick), homes = new Map(s.buildings.map((b) => [b.id, b.type]));
  return s.villagers.filter((v) => ageYears(v.birthDay, day) >= ADULT_AGE && layerOf(s, v, homes) === 'notable').length;
}

export function seasonalBourg(s: GameState): void {
  if (!hasCouncil(s)) return;
  s.res.gold += BOURG_TAX[taxRateOf(s)].gold * (taxPayers(s) + LUXURY.taxK * notablePayers(s));
}

export function dailyBourg(s: GameState): void {
  if (!atLeast(s.rank, 'bourg')) return;
  const asked = s.events.history.charter !== undefined || s.events.pending?.id === 'charter' || s.events.scheduled.some((e) => e.id === 'charter');
  if (!asked && dayOf(s.tick) - (s.bourgDay ?? 0) >= CHARTER.afterDays) trigger(s, 'charter');
}
