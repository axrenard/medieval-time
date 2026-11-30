import { dayOf } from './calendar';
import { mouths } from './economy';
import { trigger } from './events';
import { atLeast, type GameState, type TaxRate } from './types';

/** The burghers' tax, per adult and per season: the heavier, the gloomier. */
export const BOURG_TAX: Record<TaxRate, { gold: number; mood: number }> = {
  none: { gold: 0, mood: 4 }, low: { gold: 1, mood: 0 }, normal: { gold: 2, mood: -4 }, high: { gold: 3, mood: -10 },
};
export const TAX_RATES = Object.keys(BOURG_TAX) as TaxRate[];
export const taxRateOf = (s: GameState): TaxRate => s.taxRate ?? 'low';

/** The burghers want their liberties a while after the bourg is born: the charter, bought from the lord or granted. */
export const CHARTER = { afterDays: 16, price: 120 };

export function seasonalBourg(s: GameState): void {
  if (!atLeast(s.rank, 'bourg')) return;
  s.res.gold += BOURG_TAX[taxRateOf(s)].gold * mouths(s).adults;
}

export function dailyBourg(s: GameState): void {
  if (!atLeast(s.rank, 'bourg')) return;
  const asked = s.events.history.charter !== undefined || s.events.pending?.id === 'charter' || s.events.scheduled.some((e) => e.id === 'charter');
  if (!asked && dayOf(s.tick) - (s.bourgDay ?? 0) >= CHARTER.afterDays) trigger(s, 'charter');
}
