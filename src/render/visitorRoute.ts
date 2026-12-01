// Who comes to the village with an event, and by which way (pure: no drawing here).
import { rectOf } from '../sim/grid';
import { idx, T, type GameMap } from '../sim/map';
import { findPath } from '../sim/path';
import { roadNearest } from '../sim/road';
import type { GameState, Point } from '../sim/types';

export type VisitorKind = 'rider' | 'cart' | 'pilgrim' | 'traveller';

/** The events that bring people to the square: the king's men ride in, merchants drive a cart, pilgrims and newcomers walk. */
const KINDS: Record<VisitorKind, string[]> = {
  rider: ['lord_envoy', 'lord_tax', 'royal_tax', 'lord_levy', 'lord_decree', 'land_offer', 'lord_letter', 'bourg_levy', 'jealous_lord', 'banquet', 'lord_punitive'],
  cart: ['merchant', 'merchant_caravan', 'cloth_merchant', 'fair', 'market_day', 'merchant_loan', 'merchant_repay', 'free_fair'],
  pilgrim: ['pilgrims', 'relic_pilgrims'],
  traveller: ['refugees', 'travellers_settle', 'families_come', 'land_settlers', 'fever_family', 'crier_family', 'serfs_freed'],
};

export function visitorKind(eventId: string): VisitorKind | null {
  for (const [kind, ids] of Object.entries(KINDS) as [VisitorKind, string[]][]) if (ids.includes(eventId)) return kind;
  return null;
}

/**
 * The way from the royal road to the square (tile centres, one step at a time): the trail (sim/trail.ts), or in its stead,
 * round the buildings, from the road where it comes nearest the village to the edge of the square.
 * The visitors walk it both ways. Null when the square cannot be reached.
 */
export function wayToSquare(s: GameState, occ: Int32Array): Point[] | null {
  if (s.map.trail) return s.map.trail.map((p) => ({ x: p.x + 0.5, y: p.y + 0.5 }));
  const square = s.buildings.find((b) => b.type === 'square') ?? s.buildings.find((b) => b.type === 'council');
  if (!square || !s.map.road?.length) return null;
  const j = roadNearest(s.map);
  const path = findPath(s, occ, { x: j.x, y: j.y, w: 1, h: 1 }, rectOf(square), true);
  return path && [j, ...path].map((p) => ({ x: p.x + 0.5, y: p.y + 0.5 }));
}

/**
 * The way in: along the royal road from some 30 tiles off (on one side or the other, by `side` in 0..1),
 * to where the way to the square leaves it, then along that way, and onto the square (the target).
 * Without a way, straight from the road to the target. Tile coordinates, tile centres.
 */
export function visitorRoute(m: GameMap, way: Point[] | null, target: Point, side: number): Point[] {
  const road = m.road ?? [];
  if (!road.length) return [target];
  const join = way?.[0] ?? target;
  let near = 0, best = Infinity;
  road.forEach((p, k) => { const d = Math.hypot(p.x + 0.5 - join.x, p.y + 0.5 - join.y); if (d < best) { best = d; near = k; } });
  const from = side < 0.5 ? Math.max(0, near - 30) : Math.min(road.length - 1, near + 30);
  const step = from <= near ? 1 : -1;
  const out: Point[] = [];
  for (let k = from; k !== near; k += step) out.push({ x: road[k].x + 0.5, y: road[k].y + 0.5 });
  out.push(...(way ?? [{ x: road[near].x + 0.5, y: road[near].y + 0.5 }]), target);
  return out;
}

/**
 * The way of a passer-by along the whole road, edge to edge (dir 1: as the line runs, -1: the other way),
 * keeping to the right-hand side of it. `line`: the road's way through the middle of its tiles.
 */
export function laneOf(line0: Point[], dir: 1 | -1): Point[] {
  const line = dir === 1 ? line0 : [...line0].reverse();
  return line.map((p, k) => {
    // over a few tiles, so that the steps of the chain do not throw the walker from side to side
    const a = line[Math.max(0, k - 3)], b = line[Math.min(line.length - 1, k + 3)];
    const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
    // the right-hand normal, in tile space (x right-down, y left-down on screen)
    return { x: p.x - (dy / l) * 0.2, y: p.y + (dx / l) * 0.2 };
  });
}

/** The river's course down the middle of its bed, from one edge of the map to the other (for the boats). */
export function riverLine(m: GameMap): Point[] {
  const wet = (x: number, y: number) => { const t = m.terrain[idx(m, x, y)]; return t === T.water || t === T.ford; };
  // the river runs along the axis where its tiles spread the most
  let minX = m.size, maxX = 0, minY = m.size, maxY = 0;
  for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (wet(x, y)) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  const vertical = maxY - minY >= maxX - minX;
  const line: Point[] = [];
  for (let a = 0; a < m.size; a++) {
    let sum = 0, n = 0;
    for (let b = 0; b < m.size; b++) if (vertical ? wet(b, a) : wet(a, b)) { sum += b; n++; }
    if (n) line.push(vertical ? { x: sum / n + 0.5, y: a + 0.5 } : { x: a + 0.5, y: sum / n + 0.5 });
  }
  return line;
}
