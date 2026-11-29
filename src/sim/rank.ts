import { dayOf } from './calendar';
import { trigger } from './events';
import type { GameState } from './types';

export const VILLAGE_RANK = { pop: 20 };

/** Days before the lord's letter comes back when it was put off. */
export const LETTER_AGAIN = 8;

/**
 * Twenty souls, a chapel, a storehouse and a first winter behind them: the lord's letter arrives.
 * Paying its fees (10 écus) makes the hamlet a village (the 'promote' effect).
 */
export function checkRank(s: GameState): void {
  if (s.rank !== 'hamlet' || s.villagers.length < VILLAGE_RANK.pop || !s.flags.firstWinter) return;
  const has = (type: string) => s.buildings.some((b) => b.built && b.type === type);
  if (!has('chapel') || !has('storehouse')) return;
  const day = dayOf(s.tick), last = s.events.history.lord_letter;
  const waiting = s.events.pending?.id === 'lord_letter' || s.events.scheduled.some((e) => e.id === 'lord_letter');
  if (waiting || (last !== undefined && day - last < LETTER_AGAIN)) return;
  trigger(s, 'lord_letter');
}
