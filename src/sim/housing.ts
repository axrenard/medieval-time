import { BUILDINGS } from '../content/buildings';
import type { GameState } from './types';

const homes = (s: GameState) => s.buildings.filter((b) => b.built && BUILDINGS[b.type].housing);

export const housingCapacity = (s: GameState) => homes(s).reduce((n, b) => n + BUILDINGS[b.type].housing!, 0);

/** Homeless villagers move into built huts that have room. */
export function assignHomes(s: GameState): void {
  // a home that is gone or in ruins shelters nobody
  const standing = new Set(homes(s).map((b) => b.id));
  for (const v of s.villagers) if (v.home !== null && !standing.has(v.home)) v.home = null;
  const count = new Map<number, number>();
  for (const v of s.villagers) if (v.home !== null) count.set(v.home, (count.get(v.home) ?? 0) + 1);
  for (const v of s.villagers) {
    if (v.home !== null) continue;
    const b = homes(s).find((h) => (count.get(h.id) ?? 0) < BUILDINGS[h.type].housing!);
    if (!b) return;
    v.home = b.id;
    count.set(b.id, (count.get(b.id) ?? 0) + 1);
  }
}
