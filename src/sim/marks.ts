import { BUILDINGS } from '../content/buildings';
import { canPlace, rectOf } from './build';
import { occupancy } from './grid';
import { finishPalisade } from './territory';
import type { Building, GameState } from './types';

const SEARCH_RADIUS = 10;

/**
 * Puts a story mark on hamlet land (pillory, gallows, a palisade raised in haste), as close to the council
 * as possible (within 10 tiles), in front of it. Only one of each.
 */
export function placeMark(s: GameState, type: 'pillory' | 'gallows' | 'palisade'): Building | null {
  // the palisade, raised in haste, encloses the whole land (its site, if any, is finished; its gate stands on the trail)
  if (type === 'palisade') { finishPalisade(s); return null; }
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
      const check = canPlace(s, type, x, y, occ);
      if (d > SEARCH_RADIUS || d < 2.5 || !(check.ok || check.reason === 'cost')) continue; // the story pays its own way
      // pillory and gallows stand on the square, in front of the council (never hidden behind its roof)
      if (x + y <= c.x + c.y + c.w + c.h - 2) continue;
      const better = !best || d < best.d;
      if (better) best = { x, y, d };
    }
  if (!best) return null;
  const b: Building = { id: s.nextId++, type, x: best.x, y: best.y, built: true, progress: BUILDINGS[type].workDays };
  s.buildings.push(b);
  return b;
}

/** Each death adds a grave in a cemetery with room left (12 graves), if the hamlet has built one. */
export function addGrave(s: GameState): void {
  const all = s.buildings.filter((b) => b.type === 'cemetery' && b.built);
  const cemetery = all.find((b) => (b.graves ?? 0) < 12) ?? all[0];
  if (cemetery) cemetery.graves = (cemetery.graves ?? 0) + 1;
}
