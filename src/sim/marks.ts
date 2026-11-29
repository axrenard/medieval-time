import { canPlace, rectOf } from './build';
import { occupancy } from './grid';
import type { Building, GameState } from './types';

const SEARCH_RADIUS = 10;

/**
 * Puts a story mark on hamlet land: the cemetery as far from the council as allowed (within 10 tiles),
 * the pillory and the gallows as close to it as possible, in front of it. Only one of each.
 */
export function placeMark(s: GameState, type: 'cemetery' | 'pillory' | 'gallows'): Building | null {
  const existing = s.buildings.find((b) => b.type === type);
  if (existing) return existing;
  const council = s.buildings.find((b) => b.type === 'council');
  if (!council) return null;
  const c = rectOf(council);
  const cx = c.x + c.w / 2, cy = c.y + c.h / 2;
  const occ = occupancy(s);
  let best: { x: number; y: number; d: number } | null = null;
  for (let y = Math.floor(cy - SEARCH_RADIUS); y <= cy + SEARCH_RADIUS; y++)
    for (let x = Math.floor(cx - SEARCH_RADIUS); x <= cx + SEARCH_RADIUS; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > SEARCH_RADIUS || d < 2.5 || !canPlace(s, type, x, y, occ).ok) continue;
      // pillory and gallows stand on the square, in front of the council (never hidden behind its roof)
      if (type !== 'cemetery' && x + y <= c.x + c.y + c.w + c.h - 2) continue;
      const better = type === 'cemetery' ? !best || d > best.d : !best || d < best.d;
      if (better) best = { x, y, d };
    }
  if (!best) return null;
  const b: Building = { id: s.nextId++, type, x: best.x, y: best.y, built: true, progress: 0, graves: type === 'cemetery' ? 0 : undefined };
  s.buildings.push(b);
  return b;
}

/** Each death adds a grave (the cemetery opens at the first one). */
export function addGrave(s: GameState): void {
  const cemetery = placeMark(s, 'cemetery');
  if (cemetery) cemetery.graves = (cemetery.graves ?? 0) + 1;
}
