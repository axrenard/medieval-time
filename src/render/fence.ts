// The border of the land, edge by edge: where its dashed line runs, and where a palisade or a wall may stand on it.
// No fence in the river (the water guards that side), nor across the royal road, nor against a building:
// there it stops, and goes on beyond. Where the trail comes in from the road, the gate.
import { occupancy } from '../sim/grid';
import { idx, OWNER_HAMLET, T } from '../sim/map';
import { isRoad } from '../sim/road';
import { gateOf } from '../sim/trail';
import type { Graphics } from 'pixi.js';
import type { GameState, Point } from '../sim/types';
import { C } from './palette';

/** An open edge of a tile of the land (x, y) towards a tile outside it (nx, ny): its two corners and the depth of its middle. */
export type BorderEdge = { x: number; y: number; nx: number; ny: number; a: [number, number]; b: [number, number]; depth: number; water: boolean; gap: boolean; gate: boolean };

export function borderEdges(s: GameState): BorderEdge[] {
  const m = s.map, occ = occupancy(s);
  const inMap = (x: number, y: number) => x >= 0 && y >= 0 && x < m.size && y < m.size;
  const own = (x: number, y: number) => inMap(x, y) && m.owner[idx(m, x, y)] === OWNER_HAMLET;
  const wet = (x: number, y: number) => inMap(x, y) && (m.terrain[idx(m, x, y)] === T.water || m.terrain[idx(m, x, y)] === T.ford);
  // the gate stands on the border: the fence runs on along its other sides
  const g = gateOf(s), t = m.trail ?? [];
  const k = g ? t.findIndex((p) => p.x === g.x && p.y === g.y) : -1, out = k > 0 ? t[k - 1] : null;
  const taken = (x: number, y: number) => inMap(x, y) && (isRoad(m, x, y) || (occ[idx(m, x, y)] !== -1 && occ[idx(m, x, y)] !== g?.id));
  const edges: BorderEdge[] = [];
  for (let y = 0; y < m.size; y++)
    for (let x = 0; x < m.size; x++) {
      if (!own(x, y)) continue;
      const sides: [number, number, [number, number], [number, number], number][] = [
        [x + 1, y, [x + 1, y], [x + 1, y + 1], x + y + 1.5], [x, y + 1, [x, y + 1], [x + 1, y + 1], x + y + 1.5],
        [x - 1, y, [x, y], [x, y + 1], x + y + 0.5], [x, y - 1, [x, y], [x + 1, y], x + y + 0.5],
      ];
      for (const [nx, ny, a, b, depth] of sides) {
        if (own(nx, ny)) continue;
        const gate = !!g && g.x === x && g.y === y && out?.x === nx && out?.y === ny;
        edges.push({ x, y, nx, ny, a, b, depth, water: wet(x, y) || wet(nx, ny), gap: taken(x, y) || taken(nx, ny), gate });
      }
    }
  return edges;
}

/** A log of the palisade standing at (x, y): lit on its left, in shade on its right, sharpened to a pale point. */
function log(g: Graphics, x: number, y: number, h: number, w: number): void {
  g.rect(x - w / 2, y - h, w, h).fill(C.wood);
  g.rect(x + w / 6, y - h, w / 3, h).fill({ color: C.woodDark, alpha: 0.6 });
  g.rect(x - w / 2, y - h, w / 4, h).fill({ color: C.woodLight, alpha: 0.75 });
  g.poly([x - w / 2, y - h, x, y - h - w, x + w / 2, y - h]).fill(0xc29a62).stroke({ width: 0.6, color: C.woodDark });
  g.moveTo(x - w / 2, y).lineTo(x - w / 2, y - h).moveTo(x + w / 2, y - h).lineTo(x + w / 2, y).stroke({ width: 0.6, color: C.woodDark });
}

/** A stretch of the fence from a to b (screen points): stone wall or palisade. */
export function drawStretch(piece: Graphics, a: Point, b: Point, kind: 'wall' | 'palisade'): void {
  if (kind === 'wall') {
    // a stretch of stone wall: its face, a coping, three merlons
    piece.poly([a.x, a.y, b.x, b.y, b.x, b.y - 12, a.x, a.y - 12]).fill(0xb3ac9c).stroke({ width: 0.8, color: 0x5a554b });
    piece.poly([a.x, a.y - 12, b.x, b.y - 12, b.x, b.y - 14, a.x, a.y - 14]).fill(0xd9d3c4);
    for (const k of [0.1, 0.45, 0.8]) {
      const x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k, dx = (b.x - a.x) * 0.15, dy = (b.y - a.y) * 0.15;
      piece.poly([x, y - 14, x + dx, y + dy - 14, x + dx, y + dy - 18, x, y - 18]).fill(0xd9d3c4).stroke({ width: 0.6, color: 0x5a554b });
    }
    return;
  }
  // a stretch of palisade: its shadow on the ground, seven logs side by side (the back ones first), sharpened,
  // of slightly uneven heights, and two battens binding them
  piece.moveTo(a.x, a.y + 1).lineTo(b.x, b.y + 1).stroke({ width: 4, color: 0x000000, alpha: 0.16 });
  const [p, q] = a.y <= b.y ? [a, b] : [b, a];
  for (let k = 0; k < 7; k++) {
    const u = (k + 0.5) / 7, x = p.x + (q.x - p.x) * u, y = p.y + (q.y - p.y) * u;
    log(piece, x, y, 17 + ((Math.round(x * 3 + y * 7) % 4 + 4) % 4), 5.4);
  }
  for (const hh of [5, 13]) piece.moveTo(a.x, a.y - hh).lineTo(b.x, b.y - hh).stroke({ width: 1.7, color: 0x4f3218 });
}

/** The gate where the trail comes in: two posts and a lintel, its two leaves swung open inwards; in the stone wall, two towers and an arch. */
export function drawGate(g: Graphics, a: Point, b: Point, inside: Point, kind: 'wall' | 'palisade'): void {
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const inX = (inside.x - mid.x) * 0.55, inY = (inside.y - mid.y) * 0.55;
  const along = (k: number) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
  const l = along(0.16), r = along(0.84);
  if (kind === 'wall') {
    const tower = (p: Point) => {
      g.poly([p.x - 6, p.y, p.x + 6, p.y, p.x + 6, p.y - 26, p.x - 6, p.y - 26]).fill(0xb3ac9c).stroke({ width: 0.8, color: 0x5a554b });
      g.poly([p.x - 7, p.y - 26, p.x + 7, p.y - 26, p.x, p.y - 34]).fill(C.slate).stroke({ width: 0.6, color: C.slateDark });
    };
    // the arch over the way, dark beneath
    g.poly([l.x, l.y, r.x, r.y, r.x, r.y - 20, l.x, l.y - 20]).fill(0xb3ac9c).stroke({ width: 0.8, color: 0x5a554b });
    const lo = along(0.3), hi = along(0.7);
    g.poly([lo.x, lo.y, hi.x, hi.y, hi.x, hi.y - 11, (lo.x + hi.x) / 2, (lo.y + hi.y) / 2 - 15, lo.x, lo.y - 11]).fill(0x3d3a33);
    tower(l);
    tower(r);
    return;
  }
  // the leaves, open: from each post towards the inside of the land, planks and a brace
  for (const p of [l, r]) {
    g.poly([p.x, p.y, p.x + inX, p.y + inY, p.x + inX, p.y + inY - 20, p.x, p.y - 20]).fill(C.wood).stroke({ width: 0.7, color: C.woodDark });
    for (const k of [0.33, 0.66]) g.moveTo(p.x + inX * k, p.y + inY * k).lineTo(p.x + inX * k, p.y + inY * k - 20).stroke({ width: 0.6, color: C.woodDark, alpha: 0.7 });
    g.moveTo(p.x, p.y - 3).lineTo(p.x + inX, p.y + inY - 17).stroke({ width: 1.4, color: 0x4f3218 });
  }
  // two great posts and the beam across
  for (const p of [l, r]) log(g, p.x, p.y, 30, 7.5);
  g.moveTo(l.x, l.y - 27).lineTo(r.x, r.y - 27).stroke({ width: 4.5, color: 0x4f3218 });
  g.moveTo(l.x, l.y - 29).lineTo(r.x, r.y - 29).stroke({ width: 1.2, color: C.woodLight });
}