import { workforce } from './jobs';
import { chief } from './people';
import type { Rng } from './rng';
import type { GameState, Lord, Neighbor } from './types';

export type RelationLabel = 'scorn' | 'displeased' | 'neutral' | 'kind' | 'protects';
export const LORD_STRENGTH = 40;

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

/** A standing palisade (or one from before palisades were buildings). */
export const hasPalisade = (s: GameState) => !!s.flags.palisade || s.buildings.some((b) => b.type === 'palisade' && b.built);

/** Our men at arms: the adults (not the chief), +2 per guard, a seasoned chief, a palisade, and half of each ally. */
export function ourStrength(s: GameState): number {
  const c = chief(s);
  return workforce(s).length + 2 * s.villagers.filter((v) => v.job === 'guard').length + (c?.traits.includes('seasoned') ? 3 : 0) + (hasPalisade(s) ? 4 : 0) + (s.flags.arms ? 3 : 0)
    + s.neighbors.filter((n) => n.allied).reduce((sum, n) => sum + n.strength / 2, 0);
}

/** A fight told, not shown: some luck on both sides. */
export const battle = (s: GameState, rng: Rng, enemy: number) => ourStrength(s) * (0.8 + 0.4 * rng.next()) > enemy * (0.8 + 0.4 * rng.next());

/** What the lord asks each year: 2 gold or 3 food a head (half again for a greedy lord). */
export function taxAmount(s: GameState): { gold: number; food: number } {
  const k = s.lord.temper === 'greedy' ? 1.5 : 1;
  // a hamlet pays half the écus (it has few ways to earn them)
  const perHead = s.rank === 'hamlet' ? 1 : 2;
  return { gold: Math.round(perHead * s.villagers.length * k), food: Math.round(3 * s.villagers.length * k) };
}
