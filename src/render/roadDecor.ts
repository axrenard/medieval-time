// Where the royal road's marks stand: poplars, milestones, a wayside cross, a signpost, banners at the bridges (pure: no drawing here).
import { idx, inBounds, T, type GameMap } from '../sim/map';
import { isRoad, roadNearest } from '../sim/road';
import type { Point } from '../sim/types';

export type RoadMark = 'poplar' | 'milestone' | 'cross' | 'signpost' | 'banner';
export interface RoadDecor { kind: RoadMark; x: number; y: number }

/** The normal of the centre line at its point k (tile space, unit length). */
export function roadNormal(line: Point[], k: number): Point {
  const a = line[Math.max(0, k - 1)], b = line[Math.min(line.length - 1, k + 1)];
  const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
  return { x: -dy / l, y: dx / l };
}

/** A point beside the centre line: `off` tiles across it, at its point k. */
export function beside(line: Point[], k: number, off: number): Point {
  const n = roadNormal(line, k);
  return { x: line[k].x + n.x * off, y: line[k].y + n.y * off };
}

/**
 * The bridges: for each crossing of the river, the first and last points of the centre line that the bridge spans
 * (a tile and more beyond the water on each bank, for the road is two tiles wide and may cross aslant).
 */
export function bridgeRuns(m: GameMap): [number, number][] {
  const line = m.road ?? [], out: [number, number][] = [];
  const wet = (k: number) => m.terrain[idx(m, Math.floor(line[k].x), Math.floor(line[k].y))] === T.ford;
  for (let k = 0; k < line.length; k++) {
    if (!wet(k) || (k > 0 && wet(k - 1))) continue;
    let j = k;
    while (j + 1 < line.length && wet(j + 1)) j++;
    out.push([Math.max(0, k - 3), Math.min(line.length - 1, j + 3)]);
    k = j;
  }
  return out;
}

/** Is this point under a building's footprint, or near enough its edge that the picture would overlap it? */
export const underBuilding = (p: Point, rects: { x: number; y: number; w: number; h: number }[]) =>
  rects.some((r) => p.x > r.x - 0.4 && p.x < r.x + r.w + 0.4 && p.y > r.y - 0.4 && p.y < r.y + r.h + 0.4);

export function roadDecor(m: GameMap): RoadDecor[] {
  const line = m.road ?? [];
  if (line.length < 8) return [];
  const c = m.size / 2, runs = bridgeRuns(m), out: RoadDecor[] = [];
  const nearBridge = (k: number, by: number) => runs.some(([a, b]) => k > a - by && k < b + by);
  // the village's side of the road
  const kn = line.indexOf(roadNearest(m)), n = roadNormal(line, kn);
  const side = n.x * (c - line[kn].x) + n.y * (c - line[kn].y) > 0 ? 1 : -1;
  const mark = (kind: RoadMark, k: number, off: number) => { if (k >= 0 && k < line.length) out.push({ kind, ...beside(line, k, off) }); };
  // the wayside cross and the signpost where the road comes nearest the village; banners at both ends of each bridge
  mark('cross', kn + 8, side * 1.6);
  mark('signpost', kn - 8, side * 1.5);
  for (const [a, b] of runs) for (const k of [a, b]) for (const s of [-1, 1]) mark('banner', k, s * 1.15);
  // a blue milestone every twelve tiles or so, on the village's side
  for (let k = 12; k < line.length - 4; k += 24) if (!nearBridge(k, 4)) mark('milestone', k, side * 1.3);
  // the poplars: both sides, every three tiles, on the open grass, clear of the marks and the bridges
  const marks = [...out];
  for (let k = 3; k < line.length - 3; k += 6)
    for (const s of [-1, 1]) {
      if (nearBridge(k, 5)) continue;
      const p = beside(line, k, s * 1.85), x = Math.floor(p.x), y = Math.floor(p.y);
      if (!inBounds(m, x, y) || m.terrain[idx(m, x, y)] !== T.grass || isRoad(m, x, y)) continue;
      if (marks.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 1.4)) continue;
      out.push({ kind: 'poplar', ...p });
    }
  return out;
}
