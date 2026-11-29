import { addEntry } from './chronicle';
import { trigger } from './events';
import type { GameState } from './types';

export const VILLAGE_RANK = { pop: 20 };

/** Twenty souls, a chapel, a storehouse and a first winter behind them: the hamlet becomes a village. */
export function checkRank(s: GameState): void {
  if (s.rank !== 'hamlet' || s.villagers.length < VILLAGE_RANK.pop || !s.flags.firstWinter) return;
  const has = (type: string) => s.buildings.some((b) => b.built && b.type === type);
  if (!has('chapel') || !has('storehouse')) return;
  s.rank = 'village';
  addEntry(s, 'chronicle.rank.village', { hamlet: s.hamletName });
  trigger(s, 'rank_village');
}
