// Where the royal road's marks stand: poplars, milestones, a wayside cross, a signpost, banners at the bridges (pure: no drawing here).
import { idx, inBounds, T, type GameMap } from '../sim/map';
import { isRoad, roadNearest } from '../sim/road';
import type { Point } from '../sim/types';

export type RoadMark = 'poplar' | 'milestone' | 'cross' | 'signpost' | 'banner';
export interface RoadDecor { kind: RoadMark; x: number; y: number }

/** The road's way through the middle of its tiles (the road is a chain of tiles, one wide). */
export const roadLine = (m: GameMap): Point[] => (m.road ?? []).map((p) => ({ x: p.x + 0.5, y: p.y + 0.5 }));

/** The normal of the road at its point k (tile space, unit length), over a few tiles: the steps of the chain even out. */
export function roadNormal(line: Point[], k: number): Point {
  const a = line[Math.max(0, k - 3)], b = line[Math.min(line.length - 1, k + 3)];
  const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
  return { x: -dy / l, y: dx / l };
}

/** A point beside the road: `off` tiles across it, at its point k. */
export function beside(line: Point[], k: number, off: number): Point {
  const n = roadNormal(line, k);
  return { x: line[k].x + n.x * off, y: line[k].y + n.y * off };
}

/** The bridges: for each crossing of the river, the bank tiles of the road on each side of it (indices in m.road). */
export function bridgeRuns(m: GameMap): [number, number][] {
  const road = m.road ?? [], out: [number, number][] = [];
  const wet = (k: number) => m.terrain[idx(m, road[k].x, road[k].y)] === T.ford;
  for (let k = 0; k < road.length; k++) {
    if (!wet(k) || (k > 0 && wet(k - 1))) continue;
    let j = k;
    while (j + 1 < road.length && wet(j + 1)) j++;
    out.push([Math.max(0, k - 1), Math.min(road.length - 1, j + 1)]);
    k = j;
  }
  return out;
}

/** Is this point under a building's footprint, or near enough its edge that the picture would overlap it? */
export const underBuilding = (p: Point, rects: { x: number; y: number; w: number; h: number }[]) =>
  rects.some((r) => p.x > r.x - 0.4 && p.x < r.x + r.w + 0.4 && p.y > r.y - 0.4 && p.y < r.y + r.h + 0.4);

/** The tiles drawn just in front of a tile (lower on the screen, close to it sideways): a tree there hides a short mark. */
const FRONT = [[1, 0], [0, 1], [1, 1]] as const;

export function roadDecor(m: GameMap): RoadDecor[] {
  const road = m.road ?? [], line = roadLine(m);
  if (line.length < 8) return [];
  const c = m.size / 2, runs = bridgeRuns(m), out: RoadDecor[] = [];
  const nearBridge = (k: number, by: number) => runs.some(([a, b]) => k > a - by && k < b + by);
  const taken = new Set<number>();
  /** the tile beside the road at its point k, on open ground (no wood, rock or water): everything stands in the middle of a tile */
  const tileBeside = (k: number, side: number): Point | null => {
    const p = beside(line, k, side), x = Math.floor(p.x), y = Math.floor(p.y);
    if (!inBounds(m, x, y) || isRoad(m, x, y) || taken.has(idx(m, x, y))) return null;
    const t = m.terrain[idx(m, x, y)];
    if (t !== T.grass && t !== T.fertile) return null;
    return { x: x + 0.5, y: y + 0.5 };
  };
  /** a mark beside the road at its point k, or a little further along (`step`, up to `tries` tiles) where the ground is clear */
  const mark = (kind: RoadMark, k: number, side: number, step = 1, tries = 1, ok: (p: Point) => boolean = () => true) => {
    for (let t = 0, j = k; t < tries; t++, j += step) {
      const p = j >= 0 && j < line.length ? tileBeside(j, side) : null;
      if (!p || !ok(p)) continue;
      taken.add(idx(m, Math.floor(p.x), Math.floor(p.y)));
      out.push({ kind, ...p });
      return;
    }
  };
  // the village's side of the road
  const kn = road.indexOf(roadNearest(m)), n = roadNormal(line, kn);
  const side = n.x * (c - line[kn].x) + n.y * (c - line[kn].y) > 0 ? 1 : -1;
  // the wayside cross and the signpost where the road comes nearest the village; banners at both ends of each bridge
  mark('cross', kn + 3, side, 1, 12);
  mark('signpost', kn - 3, side, -1, 12);
  for (const [a, b] of runs) for (const [k, step] of [[a, -1], [b, 1]]) for (const s of [-1, 1]) mark('banner', k, s, step, 3);
  // a blue milestone every dozen tiles or so, on the village's side, where no tree stands just in front to hide it;
  // the tiles in front are kept clear of poplars
  const front = (p: Point) => FRONT.map(([dx, dy]) => ({ x: Math.floor(p.x) + dx, y: Math.floor(p.y) + dy })).filter((q) => inBounds(m, q.x, q.y));
  const open = (p: Point) => front(p).every((q) => m.terrain[idx(m, q.x, q.y)] !== T.forest);
  for (let k = 8; k < line.length - 4; k += 16) {
    if (nearBridge(k, 3)) continue;
    mark('milestone', k, side, 1, 6, open);
    const last = out[out.length - 1];
    if (last?.kind === 'milestone') for (const q of front(last)) taken.add(idx(m, q.x, q.y));
  }
  // the poplars: both sides, every four tiles, clear of the bridges
  for (let k = 2; k < line.length - 2; k += 4) if (!nearBridge(k, 3)) for (const s of [-1, 1]) mark('poplar', k, s);
  return out;
}
