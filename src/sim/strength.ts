import { LUXURY } from '../content/balance';
import { workforce } from './jobs';
import { armyStrength } from './army';
import { chief } from './people';
import type { Rng } from './rng';
import type { GameState, Lord, Neighbor } from './types';

export type RelationLabel = 'scorn' | 'displeased' | 'neutral' | 'kind' | 'protects';
export const LORD_STRENGTH = 40;
/** The brigands on the bourg's roads. */
export const BRIGANDS = 14;
/** The lord's share of the market's sales (see market.ts). */
export const MARKET_SHARE = 0.1;

export function relationLabel(r: number): RelationLabel {
  if (r <= -50) return 'scorn';
  if (r <= -15) return 'displeased';
  if (r >= 50) return 'protects';
  if (r >= 15) return 'kind';
  return 'neutral';
}

export function addRelation(target: Lord | Neighbor, n: number): void {
  target.relation = Math.max(-100, Math.min(100, target.relation + n));
}

/** A palisade standing around the village's land. */
export const hasPalisade = (s: GameState) => !!s.flags.palisade;

/** Our men at arms: the adults (not the chief), +2 per guard, a seasoned chief, a palisade (a stone wall: more), and half of each ally. */
export function ourStrength(s: GameState): number {
  const c = chief(s);
  return workforce(s).length + 2 * s.villagers.filter((v) => v.job === 'guard').length + (c?.traits.includes('seasoned') ? 3 : 0) + (s.flags.wall ? 8 : hasPalisade(s) ? 4 : 0) + (s.flags.arms ? 3 : 0) + (s.flags.militia ? Math.floor(workforce(s).length / 4) : 0)
    + s.neighbors.filter((n) => n.allied).reduce((sum, n) => sum + n.strength / 2, 0)
    // the town's soldiers and the villages' men
    + armyStrength(s)
    // the town's keep
    + (s.buildings.some((b) => b.type === 'keep' && b.built && !b.ruined) ? LUXURY.keep : 0);
}

/** Some luck: a factor of 0.8 to 1.2. */
export const luck = (rng: Rng) => 0.8 + 0.4 * rng.next();
/** A fight told, not shown: some luck on both sides. */
export const battle = (s: GameState, rng: Rng, enemy: number) => ourStrength(s) * luck(rng) > enemy * luck(rng);

/** What the lord asks each year: 2 gold or 3 food a head (half again for a greedy lord). */
export function taxAmount(s: GameState): { gold: number; food: number } {
  const k = s.lord.temper === 'greedy' ? 1.5 : 1;
  // a hamlet pays half the écus (it has few ways to earn them)
  const perHead = s.rank === 'hamlet' ? 1 : 2;
  // a bourg: the lord also takes a share of the market's sales
  const share = Math.round((s.market?.sales ?? 0) * MARKET_SHARE);
  // Thibaut's arrangement: a third off, until the king finds out
  const deal = s.flags.thibaut_deal ? 2 / 3 : 1;
  return { gold: Math.round(perHead * s.villagers.length * k * deal) + share, food: Math.round(3 * s.villagers.length * k * deal) };
}
