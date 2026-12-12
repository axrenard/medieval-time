// The villagers' ways worn into the grass (paved from the bourg), the village's own paths, footbridges over the river.
import type { Graphics } from 'pixi.js';
import { idx, T, type GameMap } from '../sim/map';
import { isRoad } from '../sim/road';
import { isTrail } from '../sim/trail';
import type { BuildingType, Point } from '../sim/types';
import { tileToScreen } from './iso';
import { C } from './palette';

export const isWet = (t: number) => t === T.water || t === T.ford;

/**
 * The buildings of the town (Axel, 12/12): their whole ground is of the ways' make, beaten earth, then cobbles from the
 * bourg, and the paths beside them run into it. The buildings of the country stay on the grass.
 */
export const TOWN_GROUND = new Set<BuildingType>(['council', 'storehouse', 'warehouse', 'well', 'workshop', 'weaver', 'brewery', 'forge', 'bakery',
  'stonecutter', 'guild', 'furrier', 'house', 'townhouse', 'manor', 'relay', 'hall', 'church', 'school', 'hospice', 'statue', 'keep', 'prison', 'barracks', 'arsenal']);
/** The half-width of a path's verge (its outermost layer), in tiles. */
const VERGE = 0.41;
/** A building's ground, in tiles. */
export type Plate = { x: number; y: number; w: number; h: number };
/**
 * The villagers' daily ways wear the grass into paths: each way is a soft band of earth from home to work,
 * and where many ways meet, the bands pile up into a well-trodden track.
 * From the rank of bourg, the ways are paved: stone roads with a kerb and cobbles.
 */
export function drawPaths(g: Graphics, m: GameMap, ways: Point[][], paved: boolean, own: Point[], winter: boolean, plates: Plate[] = []): void {
  g.clear();
  if (!paved) {
    for (const way of ways) {
      if (way.length < 2) continue;
      const p0 = tileToScreen(way[0].x, way[0].y);
      g.moveTo(p0.x, p0.y);
      for (const q of way.slice(1)) { const p = tileToScreen(q.x, q.y); g.lineTo(p.x, p.y); }
      g.stroke({ width: 10, color: C.path, alpha: winter ? 0.18 : 0.3, cap: 'round', join: 'round' });
    }
    ownPaths(g, m, own, plates, false, winter);
    footbridges(g, m, ways, winter);
    return;
  }
  // each stretch of road once, however many ways share it
  const segs = new Map<string, [Point, Point]>();
  for (const way of ways)
    for (let k = 1; k < way.length; k++) {
      const p = way[k - 1], q = way[k];
      const key = [`${Math.round(p.x * 2)},${Math.round(p.y * 2)}`, `${Math.round(q.x * 2)},${Math.round(q.y * 2)}`].sort().join('|');
      if (!segs.has(key)) segs.set(key, [tileToScreen(p.x, p.y), tileToScreen(q.x, q.y)]);
    }
  const strokeAll = (width: number, color: number) => {
    for (const [p, q] of segs.values()) g.moveTo(p.x, p.y).lineTo(q.x, q.y);
    g.stroke({ width, color, cap: 'round', join: 'round' });
  };
  strokeAll(15, winter ? 0xb9c2c9 : C.stoneDark);
  strokeAll(12, winter ? 0xe6ebee : 0xc4bcae);
  // cobbles in two rows along each stretch
  for (const [p, q] of segs.values()) {
    const len = Math.hypot(q.x - p.x, q.y - p.y);
    if (len < 1) continue;
    const ux = (q.x - p.x) / len, uy = (q.y - p.y) / len;
    for (let d = 2, k = 0; d < len; d += 4.5, k++)
      for (const side of [-2.6, 2.6]) {
        const x = p.x + ux * (d + (side > 0 ? 2.2 : 0)) - uy * side, y = p.y + uy * (d + (side > 0 ? 2.2 : 0)) + ux * side;
        g.ellipse(x, y, 1.9, 1.1).fill(winter ? 0xd5dee6 : (k + (side > 0 ? 1 : 0)) % 3 ? C.stone : C.stoneLight);
      }
  }
  ownPaths(g, m, own, plates, true, winter);
  footbridges(g, m, ways, winter);
}

/**
 * The village's own paths (Axel, 02/12), tile by tile, meeting square at the tiles' sides: a verge of trodden grass,
 * a darker rim, beaten earth with two cart ruts, flecks, pebbles and tufts of grass on the verges; from the bourg,
 * cobbles between two kerbs of stone. Snow-packed in winter.
 */
function ownPaths(g: Graphics, m: GameMap, tiles: Point[], plates: Plate[], paved: boolean, winter: boolean): void {
  if (!tiles.length && !plates.length) return;
  const w = winter, set = new Set(tiles.map((p) => idx(m, p.x, p.y)));
  // a town building's ground: a path beside it runs into it (its arm reaches the tile's side)
  const plateAt = new Map<number, Plate>();
  for (const q of plates) for (let y = q.y; y < q.y + q.h; y++) for (let x = q.x; x < q.x + q.w; x++) if (x >= 0 && y >= 0 && x < m.size && y < m.size) plateAt.set(idx(m, x, y), q);
  const has = (x: number, y: number) => x >= 0 && y >= 0 && x < m.size && y < m.size && (set.has(idx(m, x, y)) || plateAt.has(idx(m, x, y)) || isTrail(m, x, y));
  /** within a building's ground, this far in from its edge (the same layers as a path's, from its verge inwards) */
  const inPlate = (q: Plate, u: number, v: number, ins: number) => u >= q.x + ins && u <= q.x + q.w - ins && v >= q.y + ins && v <= q.y + q.h - ins;
  // a steady chance for each tile (the same every time it is drawn)
  const rnd = (x: number, y: number, k: number) => {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(k + 1, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const at = (u: number, v: number) => tileToScreen(u, v);
  const quad = (x0: number, y0: number, x1: number, y1: number) => {
    const a = at(x0, y0), b = at(x1, y0), c = at(x1, y1), d = at(x0, y1);
    return [a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y];
  };
  const arms = (p: Point) => ({ e: has(p.x + 1, p.y), wst: has(p.x - 1, p.y), s: has(p.x, p.y + 1), n: has(p.x, p.y - 1) });
  // the middle of a tile at half-width h, its free corners rounded (a dead end, a lone tile, the outside of a turn)
  const rounded = (a: ReturnType<typeof arms>) => [!a.n && !a.wst, !a.n && !a.e, !a.e && !a.s, !a.s && !a.wst];
  const centre = (p: Point, h: number) => {
    const lo = 0.5 - h, hi = 0.5 + h, r = h * 0.9, round = rounded(arms(p)), pts: number[] = [];
    const corners: [number, number, number, number, number][] = [[lo, lo, lo + r, lo + r, Math.PI], [hi, lo, hi - r, lo + r, 1.5 * Math.PI], [hi, hi, hi - r, hi - r, 0], [lo, hi, lo + r, hi - r, 0.5 * Math.PI]];
    corners.forEach(([cu, cv, au, av, from], k) => {
      if (!round[k]) { const s = at(p.x + cu, p.y + cv); pts.push(s.x, s.y); return; }
      for (let j = 0; j <= 5; j++) { const th = from + (j / 5) * (Math.PI / 2), s = at(p.x + au + r * Math.cos(th), p.y + av + r * Math.sin(th)); pts.push(s.x, s.y); }
    });
    return pts;
  };
  // the shape at half-width h: the middle of the tile, and an arm to the side of each neighbour; the buildings' grounds
  // the same layer, inset as much as the path's is narrower than its verge (so a path's arm joins them without a seam)
  const shape = (h: number, color: number, alpha = 1) => {
    const lo = 0.5 - h, hi = 0.5 + h, ins = VERGE - h;
    for (const q of plates) g.poly(quad(q.x + ins, q.y + ins, q.x + q.w - ins, q.y + q.h - ins));
    for (const p of tiles) {
      const { x, y } = p, a = arms(p);
      g.poly(centre(p, h));
      if (a.e) g.poly(quad(x + hi, y + lo, x + 1, y + hi));
      if (a.wst) g.poly(quad(x, y + lo, x + lo, y + hi));
      if (a.s) g.poly(quad(x + lo, y + hi, x + hi, y + 1));
      if (a.n) g.poly(quad(x + lo, y, x + hi, y + lo));
    }
    g.fill({ color, alpha });
  };
  const inside = (p: Point, u: number, v: number, h: number) => {
    const fu = u - p.x, fv = v - p.y, lo = 0.5 - h, hi = 0.5 + h, a = arms(p), r = h * 0.9;
    const midU = fu >= lo && fu <= hi, midV = fv >= lo && fv <= hi;
    if (midU && midV) {
      // not in a rounded corner's cut
      const cu = fu < lo + r ? lo + r : fu > hi - r ? hi - r : null, cv = fv < lo + r ? lo + r : fv > hi - r ? hi - r : null;
      const k = cu === null || cv === null ? -1 : cv < 0.5 ? (cu < 0.5 ? 0 : 1) : cu < 0.5 ? 3 : 2;
      return k < 0 || !rounded(a)[k] || Math.hypot(fu - cu!, fv - cv!) <= r;
    }
    return (midV && ((fu > hi && a.e) || (fu < lo && a.wst))) || (midU && ((fv > hi && a.s) || (fv < lo && a.n)));
  };
  const BODY = 0.29;
  function plateTiles(): Point[] { return [...plateAt.keys()].map((i) => ({ x: i % m.size, y: (i / m.size) | 0 })); }
  shape(VERGE, w ? 0xd3dadf : 0x6c7a3a, w ? 0.6 : 0.32);
  if (paved) {
    shape(0.34, w ? 0xb4bcc2 : 0x6f6a60);
    shape(0.3, w ? 0xdfe4e8 : 0x8f897d);
    // cobbles in staggered rows
    const tones = w ? [0xeef1f3, 0xe2e7ea, 0xf6f8f9] : [0xb9b2a4, 0xa69f91, 0xc8c1b3];
    for (const p of [...tiles, ...plateTiles()])
      for (let r = 0; r < 8; r++)
        for (let c = 0; c < 8; c++) {
          const u = p.x + 0.0625 + c * 0.125 + (r % 2 ? 0.0625 : 0), v = p.y + 0.0625 + r * 0.125;
          const q = plateAt.get(idx(m, p.x, p.y));
          if (u > p.x + 1 || !(q ? inPlate(q, u, v, VERGE - 0.27) : inside(p, u, v, 0.27))) continue;
          g.poly(quad(u - 0.05, v - 0.05, u + 0.05, v + 0.05)).fill(tones[Math.floor(rnd(p.x * 8 + c, p.y * 8 + r, 1) * 3)]).stroke({ width: 0.5, color: w ? 0xb4bcc2 : 0x77705f });
        }
    return;
  }
  shape(0.32, w ? 0xb9c0c5 : 0x8a6c42);
  shape(BODY, w ? 0xdde2e6 : 0xb4966a);
  // the buildings' beaten earth: flecks and pebbles (no ruts, no tufts)
  for (const p of plateTiles()) {
    const { x, y } = p, q = plateAt.get(idx(m, x, y))!;
    for (let k = 0; k < 3; k++) {
      const u = x + 0.15 + rnd(x, y, k + 40) * 0.7, v = y + 0.15 + rnd(x, y, k + 50) * 0.7;
      if (!inPlate(q, u, v, VERGE - BODY + 0.04)) continue;
      const s = at(u, v);
      g.ellipse(s.x, s.y, 2 + rnd(x, y, k + 60) * 2.4, 0.9 + rnd(x, y, k + 70) * 0.8).fill({ color: w ? 0xb8b2a4 : 0x9c7d50, alpha: w ? 0.35 : 0.45 });
    }
    if (rnd(x, y, 80) < 0.5) {
      const u = x + 0.2 + rnd(x, y, 81) * 0.6, v = y + 0.2 + rnd(x, y, 82) * 0.6;
      if (inPlate(q, u, v, VERGE - BODY + 0.03)) {
        const s = at(u, v);
        g.ellipse(s.x, s.y, 1.3, 0.9).fill(w ? 0xe9edf0 : 0xc9b48a).stroke({ width: 0.4, color: w ? 0xa9b2b8 : 0x6e6658, alpha: 0.8 });
      }
    }
  }
  for (const p of tiles) {
    const { x, y } = p, a = arms(p);
    // bites of the rim into the earth, so the edges are not ruled
    for (let k = 0; k < 6; k++) {
      const side = Math.floor(rnd(x, y, k) * 4), t = 0.25 + rnd(x, y, k + 10) * 0.5, off = BODY - 0.02;
      const [u, v] = side === 0 ? [x + t, y + 0.5 - off] : side === 1 ? [x + t, y + 0.5 + off] : side === 2 ? [x + 0.5 - off, y + t] : [x + 0.5 + off, y + t];
      if (!inside(p, u, v, BODY)) continue;
      const s = at(u, v);
      g.ellipse(s.x, s.y, 2.6 + rnd(x, y, k + 20) * 2, 1.1 + rnd(x, y, k + 30)).fill({ color: w ? 0xc4cbd0 : 0x957650, alpha: 0.6 });
    }
    // flecks of darker earth
    for (let k = 0; k < 4; k++) {
      const u = x + 0.25 + rnd(x, y, k + 40) * 0.5, v = y + 0.25 + rnd(x, y, k + 50) * 0.5;
      if (!inside(p, u, v, BODY - 0.04)) continue;
      const s = at(u, v);
      g.ellipse(s.x, s.y, 2 + rnd(x, y, k + 60) * 2.4, 0.9 + rnd(x, y, k + 70) * 0.8).fill({ color: w ? 0xb8b2a4 : 0x9c7d50, alpha: w ? 0.35 : 0.45 });
    }
    // two cart ruts along the way, a little wavering (they meet the next tile's at its side); where ways cross, only
    // on the arms: the middle is trodden all over
    const rut = (pts: [number, number][]) => { const s0 = at(...pts[0]); g.moveTo(s0.x, s0.y); for (const q of pts.slice(1)) { const s = at(...q); g.lineTo(s.x, s.y); } };
    const wob = (k: number) => (rnd(x, y, 140 + k) - 0.5) * 0.05;
    const cross = [a.e, a.wst, a.s, a.n].filter(Boolean).length >= 3, lo = 0.5 - BODY, hi = 0.5 + BODY;
    for (const [k, d] of [[0, -0.11], [1, 0.11]] as const) {
      if (cross) {
        if (a.wst) rut([[x, y + 0.5 + d], [x + lo, y + 0.5 + d + wob(k)]]);
        if (a.e) rut([[x + hi, y + 0.5 + d + wob(k + 2)], [x + 1, y + 0.5 + d]]);
        if (a.n) rut([[x + 0.5 + d, y], [x + 0.5 + d + wob(k + 4), y + lo]]);
        if (a.s) rut([[x + 0.5 + d + wob(k + 6), y + hi], [x + 0.5 + d, y + 1]]);
        continue;
      }
      if (a.e || a.wst) { const u0 = a.wst ? x : x + 0.5, u1 = a.e ? x + 1 : x + 0.5; rut([[u0, y + 0.5 + d], [(u0 + u1) / 2, y + 0.5 + d + wob(k)], [u1, y + 0.5 + d]]); }
      if (a.s || a.n) { const v0 = a.n ? y : y + 0.5, v1 = a.s ? y + 1 : y + 0.5; rut([[x + 0.5 + d, v0], [x + 0.5 + d + wob(k + 8), (v0 + v1) / 2], [x + 0.5 + d, v1]]); }
    }
    g.stroke({ width: w ? 1.6 : 1.3, color: w ? 0xa1968a : 0x93744a, alpha: w ? 0.55 : 0.7 });
    // pebbles
    for (let k = 0; k < 3; k++) {
      const u = x + 0.2 + rnd(x, y, k + 80) * 0.6, v = y + 0.2 + rnd(x, y, k + 90) * 0.6;
      if (!inside(p, u, v, BODY - 0.03)) continue;
      const s = at(u, v), r = 0.7 + rnd(x, y, k + 100) * 0.6;
      g.ellipse(s.x, s.y, r * 1.4, r).fill(rnd(x, y, k + 110) < 0.5 ? (w ? 0xe9edf0 : 0xc9b48a) : (w ? 0xc6cdd2 : 0x8e8576)).stroke({ width: 0.4, color: w ? 0xa9b2b8 : 0x6e6658, alpha: 0.8 });
    }
    // tufts of grass on the verges, where no way goes on
    if (w) continue;
    const sides: [boolean, number, number][] = [[a.n, 0, -1], [a.s, 0, 1], [a.wst, -1, 0], [a.e, 1, 0]];
    for (const [open, dx, dy] of sides) {
      if (open || rnd(x, y, 120 + dx * 3 + dy) < 0.35) continue;
      const t = 0.3 + rnd(x, y, 130 + dx * 3 + dy) * 0.4, off = BODY + 0.06;
      const s = at(dx ? x + 0.5 + dx * off : x + t, dy ? y + 0.5 + dy * off : y + t);
      g.moveTo(s.x, s.y).lineTo(s.x - 1.6, s.y - 4).moveTo(s.x, s.y).lineTo(s.x, s.y - 5).moveTo(s.x, s.y).lineTo(s.x + 1.6, s.y - 4);
    }
    g.stroke({ width: 0.9, color: 0x4f7a32 });
  }
}

/**
 * Where a way crosses the river off the royal road (whose bridge carries it over, drawn above the ways):
 * a small humped footbridge from bank to bank, with a rail on each side; the barge passes under it.
 */
function footbridges(g: Graphics, m: GameMap, ways: Point[][], winter: boolean): void {
  const overWater = (p: Point) => {
    const x = Math.floor(p.x), y = Math.floor(p.y);
    return x >= 0 && y >= 0 && x < m.size && y < m.size && isWet(m.terrain[idx(m, x, y)]) && !isRoad(m, x, y);
  };
  // each crossing once: from the bank where a way steps onto the water to the bank where it steps off
  const crossings = new Map<string, [Point, Point]>();
  for (const way of ways) {
    let from: Point | null = null;
    for (let k = 1; k < way.length; k++) {
      const p = way[k - 1], q = way[k], mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
      if (!overWater(p) && overWater(q)) from = mid;
      if (from && overWater(p) && !overWater(q)) {
        const ends: [Point, Point] = [from, mid];
        crossings.set(ends.map((r) => `${Math.round(r.x * 4)},${Math.round(r.y * 4)}`).sort().join('|'), ends);
        from = null;
      }
    }
  }
  for (const [a, b] of crossings.values()) footbridge(g, a, b, winter);
}

/** A small wooden footbridge from a to b (tile coordinates, on the banks): a humped deck of planks, posts and rails. */
function footbridge(g: Graphics, a0: Point, b0: Point, winter: boolean): void {
  const l0 = Math.hypot(b0.x - a0.x, b0.y - a0.y) || 1;
  const ux = (b0.x - a0.x) / l0, uy = (b0.y - a0.y) / l0;
  // it rests a little on each bank
  const a = { x: a0.x - ux * 0.15, y: a0.y - uy * 0.15 }, len = l0 + 0.3, half = 0.2, nx = -uy * half, ny = ux * half;
  const top = Math.min(9, 4 + len * 2.5);
  const z = (s: number) => top * Math.sin((Math.PI * s) / len);
  const at = (s: number, t: number, up = 0): [number, number] => {
    const p = tileToScreen(a.x + ux * s + nx * t, a.y + uy * s + ny * t);
    return [p.x, p.y - z(s) - up];
  };
  const steps: number[] = [];
  for (let s = 0; s < len; s += 0.1) steps.push(s);
  steps.push(len);
  const edge = (t: number, up = 0) => steps.flatMap((s) => at(s, t, up));
  const back = (t: number, up = 0) => [...steps].reverse().flatMap((s) => at(s, t, up));
  const w = winter;
  // the side of the deck facing us, then the deck and its planks
  const front = at(len / 2, 1)[1] > at(len / 2, -1)[1] ? 1 : -1;
  g.poly([...edge(front), ...back(front, -2.5)]).fill(C.woodDark);
  g.poly([...edge(-1), ...back(1)]).fill(w ? 0xd9d2c4 : C.wood).stroke({ width: 0.7, color: C.woodDark });
  for (let s = 0.1; s < len; s += 0.11) g.moveTo(...at(s, -1)).lineTo(...at(s, 1));
  g.stroke({ width: 0.6, color: C.woodDark, alpha: 0.5 });
  // posts and a rail on each side
  for (const t of [-1, 1]) {
    for (let s = 0.12; s <= len - 0.1; s += 0.3) { const [x, y] = at(s, t); g.moveTo(x, y).lineTo(x, y - 4.5); }
    g.stroke({ width: 1, color: C.woodDark });
    g.poly(steps.filter((s) => s >= 0.12 && s <= len - 0.1).flatMap((s) => at(s, t, 4.5)), false).stroke({ width: 1.1, color: C.woodDark });
  }
}
