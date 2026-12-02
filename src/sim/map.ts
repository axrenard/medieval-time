import { createRng, type Rng } from './rng';
import { addRoyalRoad } from './road';

export const T = { grass: 0, fertile: 1, forest: 2, rock: 3, water: 4, ford: 5 } as const;
export type Terrain = (typeof T)[keyof typeof T];

export const MAP_SIZE = 128;
export const HAMLET_RADIUS = 12;
export const OWNER_HAMLET = 0;
export const OWNER_COMMON = 1;
export const neighborOwner = (i: number) => 2 + i;
const NEIGHBOR_MIN_DIST = 48;

export interface GameMap {
  size: number;
  terrain: Terrain[];
  owner: number[];
  /** angle (radians) of each neighbour, from the map centre */
  neighborDirs: number[];
  /** the royal road: its tiles in order, from one edge of the map to the other (see road.ts) */
  road?: { x: number; y: number }[];
  /** 2 in the saves of 30/11 where the road was a smooth line two tiles wide: laid again tile by tile on loading */
  roadWidth?: number;
  /** the trail from the royal road to the village square, its tiles in order from the road (see trail.ts) */
  trail?: { x: number; y: number }[];
  /** the village's own paths, laid and erased by the player (tile indices, see paths.ts) */
  paths?: number[];
}

export const idx = (m: { size: number }, x: number, y: number) => y * m.size + x;
export const inBounds = (m: { size: number }, x: number, y: number) => x >= 0 && y >= 0 && x < m.size && y < m.size;
export const isWalkableTerrain = (t: Terrain) => t !== T.water && t !== T.rock;

/** Bilinear value noise in [0,1). */
function valueNoise(rng: Rng, size: number, cell: number): Float32Array {
  const g = Math.ceil(size / cell) + 2;
  const grid = Array.from({ length: g * g }, () => rng.next());
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const gx = x / cell, gy = y / cell;
      const x0 = Math.floor(gx), y0 = Math.floor(gy);
      const fx = gx - x0, fy = gy - y0;
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const v = (i: number, j: number) => grid[j * g + i];
      const top = v(x0, y0) + (v(x0 + 1, y0) - v(x0, y0)) * sx;
      const bot = v(x0, y0 + 1) + (v(x0 + 1, y0 + 1) - v(x0, y0 + 1)) * sx;
      out[y * size + x] = top + (bot - top) * sy;
    }
  return out;
}

function fractal(rng: Rng, size: number, cell: number): Float32Array {
  const a = valueNoise(rng, size, cell), b = valueNoise(rng, size, cell / 2.5);
  for (let i = 0; i < a.length; i++) a[i] = a[i] * 0.7 + b[i] * 0.3;
  return a;
}

/** Value above which the top `coverage` share of the noise lies. */
function quantile(n: Float32Array, coverage: number): number {
  const sorted = Float32Array.from(n).sort();
  return sorted[Math.floor(sorted.length * (1 - coverage))];
}

const angleDiff = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

export function generateMap(seed: number, neighborCount = 3, size = MAP_SIZE): GameMap {
  const rng = createRng(seed);
  const n = size * size;
  const c = size >> 1;
  const terrain: Terrain[] = new Array(n).fill(T.grass);
  const owner: number[] = new Array(n).fill(OWNER_COMMON);

  // Terrain from noise: forest ~30 %, fertile ~15 %, rock ~4 %.
  const forest = fractal(rng, size, 14), fertile = fractal(rng, size, 10), rock = fractal(rng, size, 6);
  const fT = quantile(forest, 0.3), feT = quantile(fertile, 0.15), rT = quantile(rock, 0.04);
  for (let i = 0; i < n; i++) {
    if (rock[i] > rT) terrain[i] = T.rock;
    else if (forest[i] > fT) terrain[i] = T.forest;
    else if (fertile[i] > feT) terrain[i] = T.fertile;
  }

  // Territory: a noisy disc for the hamlet, angular sectors at the edge for neighbours.
  const phases = [rng.next() * 6.283, rng.next() * 6.283, rng.next() * 6.283];
  const hamletR = (a: number) =>
    HAMLET_RADIUS + 0.5 + 1 + 0.5 * Math.sin(2 * a + phases[0]) + 0.3 * Math.sin(3 * a + phases[1]) + 0.2 * Math.sin(5 * a + phases[2]);
  const a0 = rng.next() * Math.PI * 2;
  const neighborDirs = Array.from({ length: neighborCount }, (_, i) => a0 + (i * 2 * Math.PI) / neighborCount + (rng.next() - 0.5) * 0.5);
  const halfSector = (Math.PI / neighborCount) * 0.8;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - c, dy = y + 0.5 - c;
      const d = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      const i = idx({ size }, x, y);
      if (d < hamletR(a)) owner[i] = OWNER_HAMLET;
      else if (d > NEIGHBOR_MIN_DIST)
        neighborDirs.forEach((dir, k) => {
          if (angleDiff(a, dir) < halfSector) owner[i] = neighborOwner(k);
        });
    }

  // River: a meandering band, 2 tiles wide, crossing the hamlet beside its centre.
  const vertical = rng.chance(0.5);
  const side = rng.chance(0.5) ? 1 : -1;
  let off = side * (7 + rng.int(0, 3));
  for (let s = 0; s < size; s++) {
    const nearHamlet = Math.abs(s - c) < 16;
    off += rng.int(-1, 2) * (rng.chance(0.5) ? 1 : 0);
    const lo = nearHamlet ? 6 : 10;
    if (Math.abs(off) < lo) off = Math.sign(off || side) * lo;
    if (Math.abs(off) > c - 10) off = Math.sign(off) * (c - 10);
    if (nearHamlet && Math.abs(off) > 10) off = Math.sign(off) * 10;
    const isFord = s === c + 2 || s % 24 === 12;
    for (let w = 0; w < 2; w++) {
      const p = c + off + w;
      const [x, y] = vertical ? [p, s] : [s, p];
      terrain[idx({ size }, x, y)] = isFord ? T.ford : T.water;
    }
  }

  const map: GameMap = { size, terrain, owner, neighborDirs };
  connectRiver(map);
  const quarry = ensureHamletResources(map, rng);
  addRoyalRoad(map, seed);

  // Central 8x8 is always clear grass (room for the council and the first huts).
  for (let y = c - 4; y < c + 4; y++) for (let x = c - 4; x < c + 4; x++) terrain[idx(map, x, y)] = T.grass;
  // and the front row of the village square, which reaches one tile further
  for (let x = c - 2; x < c + 2; x++) terrain[idx(map, x, c + 4)] = T.grass;
  openHamlet(map, rng, quarry);
  return map;
}

/**
 * The hamlet's first land (Axel, 02/12): open enough to build on (74 % before the trail is laid, 70 % after it), a wood of
 * its own by its edge and the quarry's rocks. Felled to make room: the trees nearest the centre first, then the rocks
 * (never the quarry's).
 */
export const HAMLET_LAND = { open: 0.74, wood: 16 };
function openHamlet(m: GameMap, rng: Rng, quarry: [number, number]): void {
  const c = m.size / 2;
  const tiles = () => {
    const out: { i: number; t: Terrain; d: number; x: number; y: number }[] = [];
    for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) {
      const i = idx(m, x, y);
      if (m.owner[i] === OWNER_HAMLET) out.push({ i, t: m.terrain[i], d: Math.hypot(x + 0.5 - c, y + 0.5 - c), x, y });
    }
    return out;
  };
  // a wood of its own, by the edge of the land
  if (tiles().filter((p) => p.t === T.forest).length < HAMLET_LAND.wood) stamp(m, ...spotAt(m, rng, HAMLET_RADIUS - 2), 2.6, T.forest);
  const land = tiles();
  let need = Math.ceil(HAMLET_LAND.open * land.length) - land.filter((p) => p.t === T.grass || p.t === T.fertile).length;
  const fell = (list: typeof land) => { for (const p of list.sort((a, b) => a.d - b.d)) { if (need <= 0) return; m.terrain[p.i] = T.grass; need--; } };
  const woods = land.filter((p) => p.t === T.forest).sort((a, b) => b.d - a.d);
  fell(woods.slice(HAMLET_LAND.wood));
  fell(land.filter((p) => p.t === T.rock && Math.hypot(p.x - quarry[0], p.y - quarry[1]) > 1.5));
}

/**
 * The river made whole: where its band jumps sideways from one line to the next (kept near the hamlet, it is pulled
 * back by several tiles at once), the tiles between are flooded, so that it runs unbroken from edge to edge.
 * Not where free() says no (a building stands there, in a saved game).
 */
export function connectRiver(m: GameMap, free: (x: number, y: number) => boolean = () => true): void {
  const wet = (x: number, y: number) => m.terrain[idx(m, x, y)] === T.water || m.terrain[idx(m, x, y)] === T.ford;
  // the river runs along the axis where every line holds water: rows for a river running north-south, else columns
  for (const vertical of [true, false]) {
    const at = (s: number, p: number): [number, number] => (vertical ? [p, s] : [s, p]);
    const bands = Array.from({ length: m.size }, (_, s) => {
      let lo = -1, hi = -1;
      for (let p = 0; p < m.size; p++) if (wet(...at(s, p))) { if (lo < 0) lo = p; hi = p; }
      return [lo, hi];
    });
    if (bands.some(([lo]) => lo < 0)) continue;
    for (let s = 1; s < m.size; s++) {
      const [plo, phi] = bands[s - 1], [lo, hi] = bands[s];
      const [from, to] = lo > phi ? [phi, lo - 1] : hi < plo ? [hi + 1, plo] : [0, -1];
      for (let p = from; p <= to; p++) {
        const [x, y] = at(s, p);
        if (!wet(x, y) && free(x, y)) m.terrain[idx(m, x, y)] = T.water;
      }
    }
    return;
  }
}

function stamp(m: GameMap, cx: number, cy: number, r: number, t: Terrain) {
  for (let y = Math.floor(cy - r); y <= cy + r; y++)
    for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      if (!inBounds(m, x, y) || Math.hypot(x - cx, y - cy) > r) continue;
      const i = idx(m, x, y);
      if (m.terrain[i] !== T.water && m.terrain[i] !== T.ford) m.terrain[i] = t;
    }
}

/** Spot on hamlet land at a given distance from the centre, away from the river. */
function spotAt(m: GameMap, rng: Rng, dist: number): [number, number] {
  const c = m.size >> 1;
  for (let tries = 0; tries < 64; tries++) {
    const a = rng.next() * Math.PI * 2;
    const x = Math.round(c + Math.cos(a) * dist), y = Math.round(c + Math.sin(a) * dist);
    let dry = true;
    for (let dy = -3; dy <= 3; dy++)
      for (let dx = -3; dx <= 3; dx++) {
        const t = m.terrain[idx(m, x + dx, y + dy)];
        if (t === T.water || t === T.ford) dry = false;
      }
    if (dry) return [x, y];
  }
  return [c - 8, c - 8];
}

function ensureHamletResources(m: GameMap, rng: Rng): [number, number] {
  const c = m.size >> 1;
  let fertile = 0, rockNear = false, forestNear = false;
  for (let y = 0; y < m.size; y++)
    for (let x = 0; x < m.size; x++) {
      const i = idx(m, x, y), t = m.terrain[i];
      const d = Math.hypot(x + 0.5 - c, y + 0.5 - c);
      if (m.owner[i] === OWNER_HAMLET && t === T.fertile && d > 6) fertile++;
      if (t === T.rock && d < HAMLET_RADIUS + 1.5 && d > 7) rockNear = true;
      if (t === T.forest && d < HAMLET_RADIUS + 7 && d > 7) forestNear = true;
    }
  // Always one fertile patch big enough for a first 3x3 field.
  const field = spotAt(m, rng, 8.5);
  stamp(m, ...field, fertile < 12 ? 3 : 2.6, T.fertile);
  // Always a quarry site: a few rocks ringed with buildable grass, away from the field.
  let quarry = spotAt(m, rng, 9);
  for (let k = 0; k < 16 && Math.hypot(quarry[0] - field[0], quarry[1] - field[1]) < 8; k++) quarry = spotAt(m, rng, 9);
  stamp(m, ...quarry, 3.2, T.grass);
  stamp(m, ...quarry, 1.2, T.rock);
  void rockNear;
  if (!forestNear) stamp(m, ...spotAt(m, rng, HAMLET_RADIUS + 3), 3, T.forest);
  return quarry;
}
