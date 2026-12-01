// The trail from the royal road to the village square: laid once, when the village is founded (or an older save is loaded),
// round what stands there then. The visitors walk it, nothing is built on it, and where it comes into the land
// the palisade has its gate.
import { BUILDINGS } from '../content/buildings';
import { occupancy, rectOf } from './grid';
import { idx, OWNER_HAMLET, type GameMap } from './map';
import { findPath } from './path';
import { isRoad, roadNearest } from './road';
import type { Building, GameState, Point } from './types';

export function layTrail(s: GameState): void {
  const m = s.map;
  const square = s.buildings.find((b) => b.type === 'square') ?? s.buildings.find((b) => b.type === 'council');
  if (m.trail || !m.road?.length || !square) return;
  // round the fields and pastures too (they can be walked across, but a trail does not run through them)
  const walkable = new Set(s.buildings.filter((b) => BUILDINGS[b.type].walkable).map((b) => b.id));
  const occ = occupancy(s).map((id) => (walkable.has(id) ? -2 : id));
  const j = roadNearest(m);
  const path = findPath(s, occ, { x: j.x, y: j.y, w: 1, h: 1 }, rectOf(square), true);
  if (path) m.trail = [{ x: j.x, y: j.y }, ...path];
}

const trails = new WeakMap<Point[], Set<number>>();
/** Is this tile on the trail? */
export function isTrail(m: GameMap, x: number, y: number): boolean {
  if (!m.trail) return false;
  let set = trails.get(m.trail);
  if (!set) { set = new Set(m.trail.map((p) => idx(m, p.x, p.y))); trails.set(m.trail, set); }
  return set.has(idx(m, x, y));
}

export const gateOf = (s: GameState): Building | undefined => s.buildings.find((b) => b.type === 'gate');

/** Where the trail comes into the land from the road: its first tile on the land after one off it (or on the road). */
export function gateSpot(s: GameState): Point | null {
  const m = s.map, t = m.trail ?? [];
  const own = (p: Point) => m.owner[idx(m, p.x, p.y)] === OWNER_HAMLET && !isRoad(m, p.x, p.y);
  for (let k = 1; k < t.length; k++) if (own(t[k]) && !own(t[k - 1])) return { x: t[k].x, y: t[k].y };
  return null;
}

/** The land grew or shrank: the gate goes to where the trail now crosses the border. */
export function syncGate(s: GameState): void {
  const g = gateOf(s), p = gateSpot(s);
  if (g && p && (g.x !== p.x || g.y !== p.y)) { g.x = p.x; g.y = p.y; }
}
