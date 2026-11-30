import { BUILDINGS } from '../content/buildings';
import { idx, inBounds, OWNER_HAMLET, T, type GameMap } from './map';
import { createRng } from './rng';
import type { GameState } from './types';

/**
 * The royal road: it crosses the whole map a little outside the village's first land (a bridge where it meets the river).
 * By it stands the ruin of an old relay, to raise again once the village's land reaches it: an inn for travellers.
 * Along it, from the rank of bourg, a market hall; on the river, a port.
 */
export const ROAD = {
  /** distance of the road from the map's centre, in tiles */
  dist: 20,
  /** half its width, in tiles: a road two tiles wide */
  half: 1.05,
  /** the restored relay: écus each season from the travellers, and more of them ask to settle */
  innGold: 12, innWelcome: 1.2,
};

/**
 * The road, laid on the map on the side where no neighbour lives: a smooth centre line from edge to edge
 * (map.road, in tile coordinates), and the tiles along it, two wide, cleared (a ford where it crosses the river).
 */
export function addRoyalRoad(m: GameMap, seed: number): void {
  const rng = createRng((seed ^ 0x2f6a1b) >>> 0);
  const c = m.size / 2;
  // the widest gap between the neighbours' directions: the road runs across it
  const dirs = m.neighborDirs.map((a) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)).sort((a, b) => a - b);
  let normal = 0, widest = -1;
  dirs.forEach((a, k) => {
    const next = k + 1 < dirs.length ? dirs[k + 1] : dirs[0] + 2 * Math.PI;
    if (next - a > widest) { widest = next - a; normal = (a + next) / 2; }
  });
  if (!dirs.length) normal = rng.next() * 2 * Math.PI;
  const nx = Math.cos(normal), ny = Math.sin(normal), ux = -ny, uy = nx;
  const phase = rng.next() * 6.283;
  const line: { x: number; y: number }[] = [];
  for (let t = -2 * m.size; t <= 2 * m.size; t += 0.5) {
    const d = ROAD.dist + 1.5 * Math.sin(t / 12 + phase);
    const x = c + nx * d + ux * t, y = c + ny * d + uy * t;
    if (x >= 0 && y >= 0 && x < m.size && y < m.size) line.push({ x, y });
  }
  m.road = line;
  m.roadWidth = 2;
  roads.delete(m);
  for (const i of roadTiles(m)) m.terrain[i] = m.terrain[i] === T.water || m.terrain[i] === T.ford ? T.ford : T.grass;
}

const roads = new WeakMap<GameMap, Set<number>>();
/** The tiles of the road: those whose centre lies within half its width of its centre line. */
export function roadTiles(m: GameMap): Set<number> {
  let set = roads.get(m);
  if (set) return set;
  set = new Set<number>();
  const line = m.road ?? [], r = ROAD.half;
  for (let k = 1; k < line.length; k++) {
    const a = line[k - 1], b = line[k], dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy || 1;
    for (let y = Math.floor(Math.min(a.y, b.y) - r - 1); y <= Math.max(a.y, b.y) + r + 1; y++)
      for (let x = Math.floor(Math.min(a.x, b.x) - r - 1); x <= Math.max(a.x, b.x) + r + 1; x++) {
        if (!inBounds(m, x, y)) continue;
        const px = x + 0.5, py = y + 0.5, t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / len2));
        if (Math.hypot(px - a.x - t * dx, py - a.y - t * dy) <= r) set.add(idx(m, x, y));
      }
  }
  roads.set(m, set);
  return set;
}

/** Is this tile part of the royal road? */
export const isRoad = (m: GameMap, x: number, y: number) => roadTiles(m).has(idx(m, x, y));

/** The point of the road's centre line nearest the map's centre (where the village meets it). */
export function roadNearest(m: GameMap): { x: number; y: number } {
  const c = m.size / 2;
  return (m.road ?? [{ x: c, y: c }]).reduce((a, b) => (Math.hypot(b.x - c, b.y - c) < Math.hypot(a.x - c, a.y - c) ? b : a));
}

/** The ruined relay, on the village's side of the road where the road comes nearest. */
export function placeRelay(s: GameState): void {
  const m = s.map, c = m.size / 2;
  if (!m.road?.length || s.buildings.some((b) => b.type === 'relay')) return;
  const p = roadNearest(m);
  const d = Math.hypot(p.x - c, p.y - c) || 1;
  const x = Math.round(p.x + ((c - p.x) / d) * 3.2 - 1), y = Math.round(p.y + ((c - p.y) / d) * 3.2 - 1);
  for (let ty = y; ty < y + 2; ty++) for (let tx = x; tx < x + 2; tx++) if (!isRoad(m, tx, ty)) m.terrain[idx(m, tx, ty)] = T.grass;
  s.buildings.push({ id: s.nextId++, type: 'relay', x, y, built: false, progress: 0, ruined: true });
}

const relayOf = (s: GameState) => s.buildings.find((b) => b.type === 'relay');

/** The village's land has reached the old relay: it can be raised again. */
export function relayReached(s: GameState): boolean {
  const r = relayOf(s);
  if (!r) return false;
  const [w, h] = BUILDINGS.relay.size;
  for (let ty = r.y; ty < r.y + h; ty++) for (let tx = r.x; tx < r.x + w; tx++) if (s.map.owner[idx(s.map, tx, ty)] !== OWNER_HAMLET) return false;
  return true;
}

/** The relay restored: an inn on the royal road. */
export const innOpen = (s: GameState) => { const r = relayOf(s); return !!r && r.built && !r.ruined; };

/** Each season, the travellers lodged at the inn pay their way. */
export function seasonalRoad(s: GameState): void {
  if (innOpen(s)) s.res.gold += ROAD.innGold;
}

/** Tiles between the village's land and the royal road (0: the land touches it). */
export function roadGap(s: GameState): number {
  const m = s.map, mine: [number, number][] = [];
  for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.owner[idx(m, x, y)] === OWNER_HAMLET) mine.push([x, y]);
  let best = Infinity;
  for (const i of roadTiles(m)) { const px = i % m.size, py = Math.floor(i / m.size); for (const [x, y] of mine) best = Math.min(best, Math.max(Math.abs(px - x), Math.abs(py - y)) - 1); }
  return Math.max(0, best);
}

export const builtHere = (s: GameState, type: string) => s.buildings.some((b) => b.type === type && b.built && !b.ruined);
