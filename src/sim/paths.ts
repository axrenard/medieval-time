// The village's own paths (Axel, 02/12): decorative ways the player lays on the land, two taps from one end to the other
// (the way finds itself round what stands there), and erases a rectangle at a time. Nothing is built on them; they change
// nothing else. The trail from the royal road to the square stays as it is (trail.ts).
import { BUILDINGS } from '../content/buildings';
import { occupancy } from './grid';
import { idx, inBounds, OWNER_HAMLET, T, type GameMap } from './map';
import { findPath } from './path';
import { isTrail } from './trail';
import type { GameState, Point } from './types';

const sets = new WeakMap<number[], Set<number>>();
/** Is there a path of the village on this tile? */
export function isPath(m: GameMap, x: number, y: number): boolean {
  if (!m.paths?.length) return false;
  let set = sets.get(m.paths);
  if (!set) { set = new Set(m.paths); sets.set(m.paths, set); }
  return set.has(idx(m, x, y));
}

/** Where a path can go: our land, open ground (grass, fertile), no building; the trail is a way already (crossed, not laid). */
export function openAt(s: GameState, occ: Int32Array, x: number, y: number): boolean {
  if (!inBounds(s.map, x, y)) return false;
  const i = idx(s.map, x, y), t = s.map.terrain[i];
  return s.map.owner[i] === OWNER_HAMLET && (t === T.grass || t === T.fertile) && occ[i] === -1;
}

/** The way a path takes from one tile to the other: the shortest over open ground, as straight as can be; null: no way. */
export function pathRoute(s: GameState, a: Point, b: Point, occ = occupancy(s)): Point[] | null {
  if (!openAt(s, occ, a.x, a.y) || !openAt(s, occ, b.x, b.y)) return null;
  if (a.x === b.x && a.y === b.y) return [a];
  if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1) return [a, b];
  // everything but open ground is shut (fields and pastures too: a path goes round them)
  const n = s.map.size, shut = new Int32Array(occ.length);
  for (let i = 0; i < shut.length; i++) shut[i] = openAt(s, occ, i % n, (i / n) | 0) ? -1 : -2;
  const way = findPath(s, shut, { x: a.x, y: a.y, w: 1, h: 1 }, { x: b.x, y: b.y, w: 1, h: 1 }, true);
  return way ? [a, ...way, b] : null;
}

/**
 * A path drawn with the finger or the mouse (revue ergonomie, 11/12): the stroke follows the pointer tile by tile, side by
 * side (a jump is filled in, across then down); going back over the last tile takes it off again.
 */
export function extendStroke(stroke: Point[], p: Point): Point[] {
  const last = stroke[stroke.length - 1];
  if (!last) return [p];
  if (last.x === p.x && last.y === p.y) return stroke;
  const prev = stroke[stroke.length - 2];
  if (prev && prev.x === p.x && prev.y === p.y) return stroke.slice(0, -1);
  const out = [...stroke];
  let { x, y } = last;
  while (x !== p.x) { x += Math.sign(p.x - x); out.push({ x, y }); }
  while (y !== p.y) { y += Math.sign(p.y - y); out.push({ x, y }); }
  return out;
}

/** Lays these tiles as path (not on the trail, nor twice): how many were laid. */
export function layPath(s: GameState, tiles: Point[]): number {
  const m = s.map, have = new Set(m.paths ?? []);
  let laid = 0;
  for (const p of tiles) {
    const i = idx(m, p.x, p.y);
    if (have.has(i) || isTrail(m, p.x, p.y)) continue;
    have.add(i);
    laid++;
  }
  if (laid) m.paths = [...have];
  return laid;
}

/** Erases the paths in the rectangle between two corners: how many tiles. */
export function erasePaths(s: GameState, a: Point, b: Point): number {
  const m = s.map, x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
  const inside = (i: number) => { const x = i % m.size, y = (i / m.size) | 0; return x >= x0 && x <= x1 && y >= y0 && y <= y1; };
  const keep = (m.paths ?? []).filter((i) => !inside(i));
  const gone = (m.paths ?? []).length - keep.length;
  if (gone) m.paths = keep;
  return gone;
}

/** The path tiles to draw: not those under a building that stands on them (the faubourg's houses, say). */
export function shownPaths(s: GameState): Point[] {
  const m = s.map, occ = occupancy(s), byId = new Map(s.buildings.map((b) => [b.id, b]));
  return (m.paths ?? []).filter((i) => occ[i] === -1 || !!BUILDINGS[byId.get(occ[i])?.type ?? 'hut'].walkable).map((i) => ({ x: i % m.size, y: (i / m.size) | 0 }));
}
