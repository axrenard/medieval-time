import { BUILDINGS } from '../content/buildings';
import type { Building, GameState, Rect } from './types';

export function rectOf(b: Pick<Building, 'type' | 'x' | 'y'>): Rect {
  const [w, h] = BUILDINGS[b.type].size;
  return { x: b.x, y: b.y, w, h };
}

/** Building id per tile, or -1. */
export function occupancy(state: GameState): Int32Array {
  const occ = new Int32Array(state.map.size * state.map.size).fill(-1);
  for (const b of state.buildings) {
    const r = rectOf(b);
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) occ[y * state.map.size + x] = b.id;
    // a bridge holds the water under it and the other bank
    if (b.span) for (let k = 1; k <= b.span.len; k++) occ[(b.y + b.span.dy * k) * state.map.size + b.x + b.span.dx * k] = b.id;
  }
  return occ;
}
