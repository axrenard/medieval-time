import { BUILDINGS } from '../content/buildings';
import { idx, inBounds, OWNER_HAMLET, T, type GameMap } from './map';
import { createRng } from './rng';
import type { GameState } from './types';

/**
 * The royal road: it crosses the whole map in a straight line, a little outside the village's first land (a ford where it meets the river).
 * By it stands the ruin of an old relay, to raise again once the village's land reaches it: an inn for travellers.
 * Along it, from the rank of bourg, a market hall; on the river, a port.
 */
export const ROAD = {
  /** distance of the road from the map's centre, in tiles */
  dist: 20,
  /** the restored relay: écus each season from the travellers, and more of them ask to settle */
  innGold: 12, innWelcome: 1.2,
};

/** The road, laid on the map: a chain of tiles from edge to edge, on the side where no neighbour lives. */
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
  // straight along the grid, on the side of the widest gap squared to the nearest axis: no zigzag on screen (Axel, 02/12)
  const q = Math.round(normal / (Math.PI / 2)) * (Math.PI / 2);
  const nx = Math.round(Math.cos(q)), ny = Math.round(Math.sin(q)), ux = -ny, uy = nx;
  const road: { x: number; y: number }[] = [];
  const push = (x: number, y: number) => {
    const last = road[road.length - 1];
    if (last && last.x === x && last.y === y) return;
    // one step at a time (no corner cutting): the road is walked tile by tile
    if (last) {
      let cx = last.x, cy = last.y;
      while (cx !== x || cy !== y) {
        if (cx !== x) cx += Math.sign(x - cx); else cy += Math.sign(y - cy);
        road.push({ x: cx, y: cy });
      }
    } else road.push({ x, y });
  };
  for (let t = -2 * m.size; t <= 2 * m.size; t += 0.5) {
    const x = Math.floor(c + nx * ROAD.dist + ux * t), y = Math.floor(c + ny * ROAD.dist + uy * t);
    if (inBounds(m, x, y)) push(x, y);
  }
  for (const p of road) {
    const i = idx(m, p.x, p.y);
    m.terrain[i] = m.terrain[i] === T.water || m.terrain[i] === T.ford ? T.ford : T.grass;
  }
  m.road = road;
  delete m.roadWidth;
}

const roads = new WeakMap<GameMap, Set<number>>();
/** Is this tile part of the royal road? */
export function isRoad(m: GameMap, x: number, y: number): boolean {
  let set = roads.get(m);
  if (!set) { set = new Set((m.road ?? []).map((p) => idx(m, p.x, p.y))); roads.set(m, set); }
  return set.has(idx(m, x, y));
}

/** The ruined relay, on the village's side of the road where the road comes nearest. */
export function placeRelay(s: GameState): void {
  const m = s.map, c = m.size / 2;
  if (!m.road?.length || s.buildings.some((b) => b.type === 'relay')) return;
  const p = roadNearest(m);
  const d = Math.hypot(p.x + 0.5 - c, p.y + 0.5 - c) || 1;
  const x = Math.floor(p.x + 0.5 + ((c - p.x - 0.5) / d) * 2.6 - 1), y = Math.floor(p.y + 0.5 + ((c - p.y - 0.5) / d) * 2.6 - 1);
  for (let ty = y; ty < y + 2; ty++) for (let tx = x; tx < x + 2; tx++) if (!isRoad(m, tx, ty)) m.terrain[idx(m, tx, ty)] = T.grass;
  s.buildings.push({ id: s.nextId++, type: 'relay', x, y, built: false, progress: 0, ruined: true });
}

/** The tile of the road nearest the map's centre (where the village meets it). */
export function roadNearest(m: GameMap): { x: number; y: number } {
  const c = m.size / 2;
  return (m.road ?? [{ x: c, y: c }]).reduce((a, b) => (Math.hypot(b.x + 0.5 - c, b.y + 0.5 - c) < Math.hypot(a.x + 0.5 - c, a.y + 0.5 - c) ? b : a));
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
  for (const p of m.road ?? []) for (const [x, y] of mine) best = Math.min(best, Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) - 1);
  return Math.max(0, best);
}

export const builtHere = (s: GameState, type: string) => s.buildings.some((b) => b.type === type && b.built && !b.ruined);
/** A bridge over the river (Mahaut's, of stone or of wood): our goods sell a tenth dearer, to the neighbours and at the market. */
export const BRIDGE_SELL = 1.1;
export const bridged = (s: GameState) => builtHere(s, 'bridge') || builtHere(s, 'woodbridge');
