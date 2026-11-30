// The villagers' feast on the square: once a festival is held, all go to the middle, dance in a ring a while,
// then go back to their work (pure: no drawing here).
import { FESTIVALS } from '../content/festivals';
import type { Point } from '../sim/types';

/** How long it lasts, in days of the game: the way there (and back), the dance. */
export const PARTY = { go: 0.12, dance: 0.3 };
/** How many times the ring goes round during the dance. */
export const TURNS = 1.2;
/** The festivals that bring everyone to the square (the mass is held in the chapel). */
const FEASTS = new Set(FESTIVALS.map((f) => f.id).filter((id) => id !== 'mass'));

/**
 * Watches the pending event: a festival is armed once its choice is made, and the party starts when its window
 * is closed (or gives way to another event).
 */
export function watchFestival(armed: boolean, pending: { id: string; choice: string | null } | null): { armed: boolean; start: boolean } {
  if (pending && FEASTS.has(pending.id)) return { armed: armed || pending.choice !== null, start: false };
  return { armed: false, start: armed };
}

/** Where the party is, e days after it began: on the way there, dancing, on the way back (t: 0..1 through it), or over. */
export function partyPhase(e: number): { phase: 'go' | 'dance' | 'back' | 'over'; t: number } {
  if (e < PARTY.go) return { phase: 'go', t: Math.max(0, e) / PARTY.go };
  if (e < PARTY.go + PARTY.dance) return { phase: 'dance', t: (e - PARTY.go) / PARTY.dance };
  if (e < 2 * PARTY.go + PARTY.dance) return { phase: 'back', t: (e - PARTY.go - PARTY.dance) / PARTY.go };
  return { phase: 'over', t: 1 };
}

/** The k-th of n dancers in the ring round the middle of the square, `turn` turns into the dance (children in a smaller ring). */
export function ringSpot(centre: Point, k: number, n: number, turn: number, child = false): Point {
  const r = child ? 0.9 : 1.5, a = (2 * Math.PI * k) / Math.max(1, n) + 2 * Math.PI * turn;
  return { x: centre.x + r * Math.cos(a), y: centre.y + r * Math.sin(a) };
}

/** A point at fraction t along a way, step by step (as the daily walk goes). */
export function alongWay(way: Point[], t: number): Point {
  const at = Math.max(0, Math.min(1, t)) * (way.length - 1), i = Math.floor(at), f = at - i;
  const a = way[i], b = way[Math.min(i + 1, way.length - 1)];
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}
