import { dayOf } from './calendar';
import { trigger } from './events';
import { chief } from './people';
import { cityGoal } from './bourg';
import { ensureKingdom } from './kingdom';
import type { GameState } from './types';

export const VILLAGE_RANK = { pop: 20 };

/** Days before the lord's letter comes back when it was put off. */
export const LETTER_AGAIN = 8;

/**
 * Twenty souls, a chapel, a storehouse and a first winter behind them: the lord's letter arrives.
 * Paying its fees (10 écus) makes the hamlet a village (the 'promote' effect).
 */
export function checkRank(s: GameState): void {
  if (s.rank === 'bourg' && cityGoal(s).every((g) => g.done)) {
    s.rank = 'city';
    ensureKingdom(s);
    s.chronicle.push({ day: dayOf(s.tick), key: 'chronicle.rank.city', params: { hamlet: s.hamletName } });
    trigger(s, 'rank_city');
    return;
  }
  // a village becomes a bourg once its three neighbours are absorbed (union or conquest)
  if (s.rank === 'village' && s.neighbors.length && s.neighbors.every((n) => n.absorbed)) {
    s.rank = 'bourg';
    s.bourgDay = dayOf(s.tick);
    s.chronicle.push({ day: dayOf(s.tick), key: 'chronicle.rank.bourg', params: { hamlet: s.hamletName, chief: chief(s)?.name ?? '' } });
    trigger(s, 'rank_bourg');
    return;
  }
  if (s.rank !== 'hamlet' || s.villagers.length < VILLAGE_RANK.pop || !s.flags.firstWinter) return;
  const has = (type: string) => s.buildings.some((b) => b.built && b.type === type);
  if (!has('chapel') || !has('storehouse')) return;
  const day = dayOf(s.tick), last = s.events.history.lord_letter;
  const waiting = s.events.pending?.id === 'lord_letter' || s.events.scheduled.some((e) => e.id === 'lord_letter');
  if (waiting || (last !== undefined && day - last < LETTER_AGAIN)) return;
  trigger(s, 'lord_letter');
}
