import { Graphics, Sprite, type Renderer, type Texture } from 'pixi.js';
import { BUILDINGS } from '../content/buildings';
import type { Season } from '../sim/calendar';
import { T, type Terrain } from '../sim/map';
import { createRng } from '../sim/rng';
import { atLeast, RANKS, type BuildingType, type Job, type Point, type Rank, type Role } from '../sim/types';
import { C } from './palette';
import { drawBridge } from './bridge';
import artPoints from './art/points.json';

/** The buildings drawn apart (scripts/art/*.mjs) as isometric SVG pictures: <type>.svg, and <type>-<variant>.svg. */
const SVGS = Object.fromEntries(Object.entries(import.meta.glob('./art/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>)
  .map(([path, svg]) => [path.slice(6, -4), svg]));
/** Where their chimneys' tops are (the town hall's is printed by scripts/art/council.mjs). */
const ART_POINTS: Record<string, { chimney?: Point }> = { ...artPoints, council: { chimney: { x: 29.8, y: -21.3 } } };

/** A baked texture and the point of it that sits on the object's anchor. */
export interface Tex { texture: Texture; pivot: Point }

export function sprite(t: Tex): Sprite {
  const s = new Sprite(t.texture);
  s.pivot.set(t.pivot.x, t.pivot.y);
  return s;
}

function bake(r: Renderer, g: Graphics, resolution = 2): Tex {
  const b = g.getLocalBounds();
  const texture = r.generateTexture({ target: g, resolution, antialias: true });
  g.destroy();
  return { texture, pivot: { x: -b.minX, y: -b.minY } };
}

/** Iso point from tile-space coordinates (origin = top corner of the footprint), z = height in px. */
const P = (ix: number, iy: number, z = 0): [number, number] => [(ix - iy) * 32, (ix + iy) * 16 - z];
const poly = (...pts: [number, number][]) => pts.flat();

function diamond(g: Graphics, w: number, h: number, color: number, alpha = 1) {
  g.poly(poly(P(0, 0), P(w, 0), P(w, h), P(0, h))).fill({ color, alpha });
}

// ---------- terrain ----------

function tile(r: Renderer, base: number, specks: number[], seed: number, extra?: (g: Graphics, rng: ReturnType<typeof createRng>) => void): Tex {
  const g = new Graphics();
  g.poly([0, -0.6, 32.6, 16, 0, 32.6, -32.6, 16]).fill(base);
  const rng = createRng(seed);
  for (let i = 0; i < 14; i++) {
    const u = rng.next(), v = rng.next();
    const [x, y] = P(0.1 + u * 0.8, 0.1 + v * 0.8);
    g.ellipse(x, y, 1.6 + rng.next() * 1.6, 0.9 + rng.next() * 0.8).fill({ color: rng.pick(specks), alpha: 0.55 });
  }
  extra?.(g, rng);
  return bake(r, g);
}

/** Tufts of grass and, now and then, a few flowers: the meadow is not a flat green. */
function tufts(colors: number[], flowers: boolean) {
  return (g: Graphics, rng: ReturnType<typeof createRng>) => {
    for (let i = 0; i < 7; i++) {
      const [x, y] = P(0.15 + rng.next() * 0.7, 0.15 + rng.next() * 0.7);
      const c = rng.pick(colors);
      for (const dx of [-1.6, 0, 1.6]) g.moveTo(x + dx * 0.6, y).lineTo(x + dx, y - 2.6 - rng.next() * 1.6).stroke({ width: 0.9, color: c, alpha: 0.9 });
    }
    if (!flowers) return;
    for (let i = 0; i < 3; i++) {
      if (rng.next() < 0.5) continue;
      const [x, y] = P(0.2 + rng.next() * 0.6, 0.2 + rng.next() * 0.6);
      g.circle(x, y - 1, 1).fill(rng.pick([0xf4e9a8, 0xffffff, 0xd98fb0, 0x9fb7e6]));
    }
  };
}

/** A strip of sandy bank along one edge of a land tile that meets the water (the river's edge looks drawn, not stepped). */
function bank(r: Renderer, edge: number, winter: boolean): Tex {
  // corners of a tile in its own space: top, right, bottom, left
  const K: [number, number][] = [[0, 0], [32, 16], [0, 32], [-32, 16]];
  // edge k joins the neighbour at +x (right-bottom), +y (bottom-left), -x (left-top), -y (top-right)
  const [a, b] = [[1, 2], [2, 3], [3, 0], [0, 1]][edge].map((k) => K[k]);
  const c: [number, number] = [0, 16];
  const inset = (p: [number, number], k: number): [number, number] => [p[0] + (c[0] - p[0]) * k, p[1] + (c[1] - p[1]) * k];
  const g = new Graphics();
  g.poly([...a, ...b, ...inset(b, 0.42), ...inset(a, 0.42)]).fill({ color: winter ? 0xdfe6ea : C.bank, alpha: 0.95 });
  g.poly([...inset(a, 0.42), ...inset(b, 0.42), ...inset(b, 0.6), ...inset(a, 0.6)]).fill({ color: winter ? 0xe8eef1 : C.bank, alpha: 0.4 });
  g.moveTo(...a).lineTo(...b).stroke({ width: 1.4, color: winter ? 0xb9c7d0 : C.bankDark, alpha: 0.8 });
  // a few pebbles on the sand
  if (!winter) for (const k of [0.25, 0.55, 0.8]) { const m = inset([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], 0.18); g.ellipse(m[0], m[1], 1.4, 0.8).fill(C.stoneDark); }
  return bake(r, g);
}

function terrainSet(r: Renderer, winter: boolean): Record<Terrain, Tex[]> {
  const W = (c: number) => (winter ? C.snow : c);
  const ws = winter ? [C.snowShade, 0xffffff] : null;
  const variants = (base: number, specks: number[], seed: number, extra?: (g: Graphics, rng: ReturnType<typeof createRng>) => void) =>
    [0, 1, 2].map((k) => tile(r, base, specks, seed * 10 + k, extra));
  return {
    [T.grass]: variants(W(C.grass), ws ?? [C.grassDark, C.grassLight], 1, winter ? undefined : tufts([C.grassDark, C.leafLight, 0x96c763], true)),
    [T.fertile]: variants(winter ? C.snowShade : C.fertile, ws ?? [C.fertileDark, C.grassDark], 2),
    [T.forest]: variants(W(C.forestFloor), ws ?? [C.leafDark, C.grassDark], 3, winter ? undefined : tufts([C.leafDark, C.grassDark], false)),
    [T.rock]: variants(winter ? C.snowShade : C.rockGround, [C.stoneDark, C.stoneLight], 4),
    [T.water]: variants(winter ? 0x9cc3dc : C.water, [C.waterLight, 0x3f7fb0], 5),
    [T.ford]: variants(winter ? 0xb7d3e4 : C.ford, [C.stone, C.stoneLight, C.waterLight], 6),
  } as Record<Terrain, Tex[]>;
}

// ---------- buildings ----------

interface HouseStyle {
  inset: number; wallH: number; roofH: number;
  wall: number; wallDark: number; roof: number; roofDark: number; roofLight?: number;
  timber?: boolean; door?: boolean; window?: boolean; chimney?: boolean;
}

/** Hip-roofed box on a w*h footprint. Returns the chimney top (for smoke), if any. */
function house(g: Graphics, w: number, h: number, s: HouseStyle): Point | null {
  const i = s.inset, o = 0.14;
  const D = P(i, h - i), Cc = P(w - i, h - i), B = P(w - i, i);
  const up = ([x, y]: [number, number], z: number): [number, number] => [x, y - z];
  // walls (front-left lighter, front-right darker)
  g.poly(poly(D, Cc, up(Cc, s.wallH), up(D, s.wallH))).fill(s.wall);
  g.poly(poly(Cc, B, up(B, s.wallH), up(Cc, s.wallH))).fill(s.wallDark);
  if (s.timber) {
    const beam = { width: 1.6, color: C.woodDark };
    for (const p of [D, Cc, B]) g.moveTo(p[0], p[1]).lineTo(p[0], p[1] - s.wallH).stroke(beam);
    const midL = P((i + w - i) / 2, h - i), midR = P(w - i, (i + h - i) / 2);
    for (const p of [midL, midR]) g.moveTo(p[0], p[1]).lineTo(p[0], p[1] - s.wallH).stroke(beam);
    g.moveTo(D[0], D[1] - s.wallH * 0.55).lineTo(Cc[0], Cc[1] - s.wallH * 0.55).lineTo(B[0], B[1] - s.wallH * 0.55).stroke(beam);
  }
  if (s.door) {
    const a = P(w * 0.42, h - i), b = P(w * 0.58, h - i);
    const dh = Math.min(15, s.wallH * 0.75);
    g.poly(poly(a, b, up(b, dh), up(a, dh))).fill(C.woodDark);
  }
  if (s.window) {
    const a = P(w - i, h * 0.4), b = P(w - i, h * 0.6);
    g.poly(poly(up(a, s.wallH * 0.45), up(b, s.wallH * 0.45), up(b, s.wallH * 0.75), up(a, s.wallH * 0.75))).fill(0x3b2f25);
  }
  // roof
  const z = s.wallH;
  const A2 = P(i - o, i - o, z), B2 = P(w - i + o, i - o, z), C2 = P(w - i + o, h - i + o, z), D2 = P(i - o, h - i + o, z);
  const apex = P(w / 2, h / 2, z + s.roofH);
  g.poly(poly(A2, B2, apex)).fill(s.roofDark);
  g.poly(poly(D2, A2, apex)).fill(s.roofLight ?? s.roof);
  g.poly(poly(D2, C2, apex)).fill(s.roofLight ?? s.roof);
  g.poly(poly(C2, B2, apex)).fill(s.roofDark);
  g.moveTo(...D2).lineTo(...C2).lineTo(...B2).stroke({ width: 1, color: C.outline, alpha: 0.35 });
  if (!s.chimney) return null;
  const base = P(w * 0.68, h * 0.42, z + s.roofH * 0.55);
  g.rect(base[0] - 2.5, base[1] - 9, 5, 9).fill(C.stoneDark);
  g.rect(base[0] - 3, base[1] - 10, 6, 2).fill(C.stone);
  return { x: base[0], y: base[1] - 10 };
}

function logPile(g: Graphics, x: number, y: number) {
  for (let k = 0; k < 3; k++) for (let j = 0; j < 3 - k; j++) g.circle(x + j * 5 + k * 2.5, y - k * 4, 2.6).fill(j % 2 ? C.woodLight : C.wood).stroke({ width: 0.8, color: C.woodDark });
}

/**
 * The village square, as it grows with the rank: packed earth and a camp fire (hamlet), a stone kerb, stepping stones
 * and a gravel ring (village), cobbles, bollards and a stone brazier (bourg), flagstones and a fountain (town).
 */
function squareTex(r: Renderer, rank: Rank, season: Season): BuildingTex {
  const g = new Graphics();
  const w = 4, h = 4, winter = season === 3;
  const rng = createRng(4040);
  const corners = [P(0, 0), P(w, 0), P(w, h), P(0, h)];
  const inner = (k: number) => poly(P(k, k), P(w - k, k), P(w - k, h - k), P(k, h - k));
  const c = P(w / 2, h / 2);
  let fire: Point | null = { x: c[0], y: c[1] };
  if (rank === 'hamlet') {
    diamond(g, w, h, winter ? C.snowShade : 0xb79c6c);
    for (let k = 0; k < 70; k++) {
      const [x, y] = P(0.2 + rng.next() * (w - 0.4), 0.2 + rng.next() * (h - 0.4));
      g.ellipse(x, y, 2.6, 1.3).fill(winter ? 0xc4ced8 : rng.chance(0.5) ? 0xa88d5e : 0xc8b084);
    }
    g.poly(poly(...corners)).stroke({ width: 2, color: C.stoneDark, alpha: 0.5 });
    fireRing(g, ...c);
  } else if (rank === 'village') {
    diamond(g, w, h, winter ? C.snowShade : 0xc2a776);
    // a kerb of laid stones all round
    for (let k = 0; k < 4; k++) {
      const [a, b] = [corners[k], corners[(k + 1) % 4]];
      for (let t = 0.02; t < 1; t += 0.06) g.ellipse(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 3.4, 1.8).fill(rng.chance(0.5) ? C.stoneLight : C.stone).stroke({ width: 0.6, color: C.stoneDark });
    }
    // stepping stones from each side to the fire
    for (const [ix, iy] of [[0.4, 2], [3.6, 2], [2, 0.4], [2, 3.6]] as const)
      for (let t = 0; t < 1; t += 0.2) {
        const [x, y] = P(ix + (2 - ix) * t * 0.8, iy + (2 - iy) * t * 0.8);
        g.ellipse(x, y, 4.2, 2.1).fill(winter ? 0xdfe6ea : C.stoneLight).stroke({ width: 0.6, color: C.stoneDark });
      }
    g.ellipse(c[0], c[1], 22, 11).fill(winter ? 0xd5dee6 : 0xd6c8a6);
    for (let k = 0; k < 40; k++) { const a = rng.next() * 6.283, d = 8 + rng.next() * 12; g.circle(c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d * 0.5, 0.9).fill(C.stoneDark); }
    fireRing(g, ...c);
  } else {
    // cobbles (bourg) or large flagstones (town), in rows across the square
    const flag = atLeast(rank, 'city');
    diamond(g, w, h, winter ? 0xe3e8ec : flag ? 0xcfc6b4 : 0xb3a994);
    const step = flag ? 0.5 : 0.25;
    for (let iy = 0; iy < h - 1e-6; iy += step)
      for (let ix = (iy / step) % 2 ? step / 2 : 0; ix < w - 1e-6; ix += step) {
        const x1 = Math.min(w, ix + step);
        const q = poly(P(ix + 0.02, iy + 0.02), P(x1 - 0.02, iy + 0.02), P(x1 - 0.02, iy + step - 0.02), P(ix + 0.02, iy + step - 0.02));
        const shade = rng.next();
        g.poly(q).fill(winter ? (shade < 0.5 ? 0xf2f5f7 : 0xdfe6ea) : flag ? (shade < 0.33 ? 0xd9d1c0 : shade < 0.66 ? 0xcbc2af : 0xbfb5a1) : (shade < 0.33 ? 0xc4bcae : shade < 0.66 ? 0xb0a898 : 0xa39b8c));
      }
    // a kerb, and the town's bollards at the corners
    g.poly(poly(...corners)).stroke({ width: 3, color: C.stoneDark, alpha: 0.9 });
    g.poly(inner(0.12)).stroke({ width: 1, color: C.stoneDark, alpha: 0.4 });
    for (const [x, y] of corners) { g.rect(x - 2.5, y - 9, 5, 9).fill(C.stoneLight).stroke({ width: 0.6, color: C.stoneDark }); g.ellipse(x, y - 9, 2.5, 1.2).fill(C.stone); }
    if (flag) {
      // the fountain: a round basin, a column, water
      g.ellipse(c[0], c[1] + 2, 26, 13).fill({ color: 0, alpha: 0.12 });
      g.ellipse(c[0], c[1], 24, 12).fill(C.stoneDark);
      g.ellipse(c[0], c[1] - 4, 24, 12).fill(C.stoneLight);
      g.ellipse(c[0], c[1] - 4, 20, 10).fill(winter ? 0xcfe0ec : C.water);
      g.ellipse(c[0] - 4, c[1] - 6, 8, 3).fill({ color: 0xffffff, alpha: 0.35 });
      g.rect(c[0] - 3, c[1] - 26, 6, 22).fill(C.stoneLight).stroke({ width: 0.8, color: C.stoneDark });
      g.ellipse(c[0], c[1] - 26, 8, 3.5).fill(C.stone);
      if (!winter) for (const dx of [-5, 5]) g.moveTo(c[0] + dx * 0.4, c[1] - 27).quadraticCurveTo(c[0] + dx * 1.6, c[1] - 30, c[0] + dx * 2.4, c[1] - 9).stroke({ width: 1.2, color: 0xbfe0f2 });
      fire = null;
    } else {
      // the brazier of the bourg: a stone basin on a step, the council fire in it
      g.ellipse(c[0], c[1], 16, 8).fill(C.stoneDark);
      g.ellipse(c[0], c[1] - 2, 16, 8).fill(C.stoneLight);
      g.ellipse(c[0], c[1] - 4, 9, 4.5).fill(C.stoneDark);
      g.ellipse(c[0], c[1] - 5, 7, 3.4).fill(0x3a2a1a);
      fire = { x: c[0], y: c[1] - 5 };
    }
  }
  const t = bake(r, g);
  return { ...t, chimney: null, fire };
}

function fireRing(g: Graphics, x: number, y: number) {
  for (let a = 0; a < 8; a++) g.circle(x + Math.cos((a / 8) * 6.283) * 7, y + Math.sin((a / 8) * 6.283) * 3.5, 1.8).fill(C.stoneDark);
  g.ellipse(x, y, 4.5, 2).fill(0x3a2a1a);
}

function cropRows(g: Graphics, season: Season) {
  diamond(g, 3, 3, season === 3 ? C.snowShade : C.fertile);
  for (let k = 0; k < 6; k++) {
    const iy = 0.25 + k * 0.5;
    const a = P(0.15, iy), b = P(2.85, iy);
    g.moveTo(...a).lineTo(...b).stroke({ width: 2.2, color: season === 3 ? C.fertileDark : C.fertileDark });
    for (let t = 0.05; t < 1; t += 0.09) {
      const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
      if (season === 0) g.circle(x, y - 1.5, 1.4).fill(C.grassLight);
      if (season === 1) g.moveTo(x, y).lineTo(x + 0.6, y - 7).stroke({ width: 1.6, color: 0xd9b54a });
      if (season === 2) g.moveTo(x, y).lineTo(x, y - 2.5).stroke({ width: 1.2, color: 0xb08a3e });
    }
  }
}

type BuildingTex = Tex & { chimney: Point | null; fire: Point | null };

/** Low fence and, by tiers of 3, up to 12 graves. */
function cemetery(g: Graphics, tier: number) {
  diamond(g, 3, 3, 0x6f8f45, 0.55);
  const fence = { width: 1.4, color: C.woodDark };
  const corners = [P(0.1, 0.1), P(2.9, 0.1), P(2.9, 2.9), P(0.1, 2.9)];
  for (let i = 0; i < 4; i++) {
    const [a, b] = [corners[i], corners[(i + 1) % 4]];
    g.moveTo(a[0], a[1] - 5).lineTo(b[0], b[1] - 5).stroke(fence);
    for (let k = 0; k <= 4; k++) { const x = a[0] + ((b[0] - a[0]) * k) / 4, y = a[1] + ((b[1] - a[1]) * k) / 4; g.moveTo(x, y).lineTo(x, y - 7).stroke(fence); }
  }
  const spots: [number, number][] = [[0.7, 0.7], [1.5, 0.7], [2.3, 0.7], [0.7, 1.5], [1.5, 1.5], [2.3, 1.5], [0.7, 2.3], [1.5, 2.3], [2.3, 2.3], [1.1, 1.1], [1.9, 1.9], [1.1, 1.9]];
  for (const [ix, iy] of spots.slice(0, tier * 3)) {
    const [x, y] = P(ix, iy);
    g.ellipse(x, y + 1, 4.5, 2).fill(0x7a6040);
    if ((ix + iy) % 0.8 < 0.4) { g.rect(x - 1, y - 10, 2, 10).fill(C.stoneDark); g.rect(x - 4, y - 8, 8, 2).fill(C.stoneDark); }
    else g.roundRect(x - 3.5, y - 9, 7, 9, 3).fill(C.stone).stroke({ width: 0.8, color: C.stoneDark });
  }
}

function building(r: Renderer, type: BuildingType, season: Season): BuildingTex {
  const [w, h] = BUILDINGS[type].size;
  const g = new Graphics();
  let chimney: Point | null = null;
  let fire: Point | null = null;
  const thatched: HouseStyle = { inset: 0.25, wallH: 18, roofH: 20, wall: C.plaster, wallDark: C.plasterDark, roof: C.thatch, roofDark: C.thatchDark, timber: true, door: true, window: true, chimney: true };
  const slate: HouseStyle = { inset: 0.2, wallH: 22, roofH: 24, wall: C.stone, wallDark: C.stoneDark, roof: C.slate, roofDark: C.slateDark, roofLight: C.slateLight, door: true, window: true };
  // the buildings drawn apart as vector pictures (scripts/art/): read as they are, their chimney from points.json
  const art = SVGS[type];
  if (art) {
    g.svg(art);
    chimney = ART_POINTS[type]?.chimney ?? null;
  } else switch (type) {
    case 'field': cropRows(g, season); break;
    case 'square': {
      // flat (always drawn under everything): packed earth, a few cobbles, the council fire in the middle
      diamond(g, w, h, season === 3 ? C.snowShade : 0xb79c6c);
      const rng = createRng(4040);
      for (let k = 0; k < 70; k++) {
        const [x, y] = P(0.2 + rng.next() * (w - 0.4), 0.2 + rng.next() * (h - 0.4));
        g.ellipse(x, y, 2.6, 1.3).fill(season === 3 ? 0xc4ced8 : rng.chance(0.5) ? 0xa88d5e : 0xc8b084);
      }
      g.poly(poly(P(0, 0), P(w, 0), P(w, h), P(0, h))).stroke({ width: 2, color: C.stoneDark, alpha: 0.5 });
      const fp = P(w / 2, h / 2);
      fireRing(g, ...fp);
      fire = { x: fp[0], y: fp[1] };
      break;
    }
    case 'palisade': {
      diamond(g, w, h, 0x9a8458, 0.45);
      const stake = (x: number, y: number, hh = 18) => {
        g.rect(x - 1.7, y - hh, 3.4, hh).fill(C.wood).stroke({ width: 0.6, color: C.woodDark });
        g.poly([x - 1.7, y - hh, x, y - hh - 4, x + 1.7, y - hh]).fill(C.woodLight);
      };
      const edge = (a: [number, number], b: [number, number], gate = false) => {
        for (let k = 0; k <= 12; k++) {
          const t = k / 12;
          if (gate && t > 0.36 && t < 0.64) continue;
          stake(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, gate && (k === 4 || k === 8) ? 24 : 18);
        }
      };
      const [A, B, Cc, D] = [P(0.1, 0.1), P(w - 0.1, 0.1), P(w - 0.1, h - 0.1), P(0.1, h - 0.1)];
      edge(A, B);
      edge(A, D);
      const pole = P(0.35, 0.35);
      g.moveTo(pole[0], pole[1]).lineTo(pole[0], pole[1] - 40).stroke({ width: 1.6, color: C.woodDark });
      g.poly([pole[0], pole[1] - 40, pole[0] + 12, pole[1] - 36, pole[0], pole[1] - 32]).fill(0x8e2f2f);
      edge(B, Cc);
      edge(D, Cc, true);
      const [g1, g2] = [P(w * 0.36, h - 0.1), P(w * 0.64, h - 0.1)];
      g.moveTo(g1[0], g1[1] - 24).lineTo(g2[0], g2[1] - 24).stroke({ width: 2.4, color: C.woodDark });
      break;
    }
    case 'wall': case 'gate': break; // drawn along the border (terrain.ts)
    case 'cemetery': cemetery(g, 0); break;
    // a bridge is drawn from its bank across the river (bridgeTex); alone, the ramp of planks or of stone on its bank
    case 'bridge': case 'woodbridge': diamond(g, 1, 1, type === 'bridge' ? C.stoneLight : C.wood); g.poly(poly(P(0, 0), P(1, 0), P(1, 1), P(0, 1))).stroke({ width: 1, color: type === 'bridge' ? C.stoneDark : C.woodDark }); break;
    case 'clear1': case 'clear2': case 'clear3': case 'clear4': {
      // a square marked out for clearing (Axel, 02/12): pale ground under the trees and rocks, stakes at the corners
      diamond(g, w, h, 0xd9c48a, 0.35);
      g.poly(poly(P(0, 0), P(w, 0), P(w, h), P(0, h))).stroke({ width: 1.6, color: 0x7a4a1a, alpha: 0.9 });
      for (const [ix, iy] of [[0.1, 0.1], [w - 0.1, 0.1], [w - 0.1, h - 0.1], [0.1, h - 0.1]] as const) { const [x, y] = P(ix, iy); g.rect(x - 1, y - 8, 2, 8).fill(0x6b4a2a); }
      break;
    }
    case 'fertilize': {
      // a patch being manured: freshly turned earth in furrows, heaps of dung (it becomes fertile land when done)
      diamond(g, w, h, 0x7a5a36);
      for (let k = 0; k < 7; k++) { const iy = 0.25 + k * 0.4; g.moveTo(...P(0.15, iy)).lineTo(...P(2.85, iy)).stroke({ width: 2.4, color: 0x5e4329 }); }
      for (const [ix, iy] of [[0.8, 0.9], [2.0, 1.1], [1.3, 2.0], [2.3, 2.3]] as const) { const [x, y] = P(ix, iy); g.ellipse(x, y - 1.5, 5, 2.6).fill(0x4e3620); g.ellipse(x - 1, y - 2.4, 2.4, 1.1).fill(0x6a4a2c); }
      break;
    }
  }
  const baked = bake(r, g);
  // chimney and fire points are in footprint coordinates (origin = top corner of the footprint)
  return { ...baked, chimney, fire };
}

// ---------- the square's props (origin = their foot) ----------

function maypole(r: Renderer): Tex {
  const g = new Graphics();
  g.ellipse(0, 0, 6, 3).fill({ color: 0x000000, alpha: 0.18 });
  const ribbons = [0xc0392b, 0x2f6fb0, 0xe0b030, 0xf3efe6];
  ribbons.forEach((c, i) => { const a = (i / ribbons.length) * 6.283; g.moveTo(0, -66).lineTo(Math.cos(a) * 14, Math.sin(a) * 5 - 2).stroke({ width: 1.2, color: c }); });
  g.rect(-1.6, -70, 3.2, 70).fill(0xd8c8a0).stroke({ width: 0.6, color: C.woodDark });
  g.ellipse(0, -66, 6, 2.5).fill(C.leaf);
  g.circle(0, -72, 2.2).fill(C.leafLight);
  return bake(r, g);
}

function feastTable(r: Renderer): Tex {
  const g = new Graphics();
  g.ellipse(0, 1, 18, 6).fill({ color: 0x000000, alpha: 0.16 });
  for (const [x, y] of [[-12, 0], [12, 0], [-4, 4], [4, -4]] as const) g.moveTo(x, y).lineTo(x, y - 8).stroke({ width: 1.6, color: C.woodDark });
  g.poly([-16, -8, 0, -16, 16, -8, 0, 0]).fill(C.woodLight).stroke({ width: 0.8, color: C.woodDark });
  g.circle(-5, -9, 2.6).fill(0xc8963e);
  g.circle(3, -11, 2.2).fill(0xc8963e);
  g.rect(6, -15, 3.5, 6).fill(0x8a5a3a);
  g.ellipse(-1, -7, 3, 1.4).fill(0xb5452f);
  return bake(r, g);
}

function stall(r: Renderer): Tex {
  const g = new Graphics();
  g.ellipse(0, 1, 18, 6).fill({ color: 0x000000, alpha: 0.16 });
  for (const x of [-14, 14]) g.moveTo(x, 0).lineTo(x, -26).stroke({ width: 1.8, color: C.woodDark });
  g.poly([-15, -10, 15, -10, 15, -3, -15, -3]).fill(C.wood).stroke({ width: 0.8, color: C.woodDark });
  for (const [x, c] of [[-9, 0xd9a24a], [-2, 0x6f9a3d], [6, 0xb5452f]] as const) g.circle(x, -12, 3).fill(c);
  for (let k = 0; k < 6; k++) g.poly([-17 + k * 5.7, -26, -11.3 + k * 5.7, -26, -11.3 + k * 5.7, -20, -17 + k * 5.7, -20]).fill(k % 2 ? 0xf3efe6 : 0xb5452f);
  return bake(r, g);
}

/** Charred stubs of walls, fallen beams and ash. */
function ruins(r: Renderer, w: number, h: number): Tex {
  const g = new Graphics();
  diamond(g, w, h, 0x3d3530, 0.85);
  const stub = (ix: number, iy: number, hh: number) => {
    const [x, y] = P(ix, iy);
    g.rect(x - 3, y - hh, 6, hh).fill(0x2b2420).stroke({ width: 0.8, color: 0x1a1512 });
  };
  stub(0.3, h - 0.3, 12); stub(w - 0.3, h - 0.3, 8); stub(w - 0.3, 0.4, 14); stub(0.5, 0.5, 6);
  const a = P(0.4, h * 0.5), b = P(w - 0.4, h * 0.6);
  g.moveTo(a[0], a[1] - 4).lineTo(b[0], b[1] - 10).stroke({ width: 3, color: 0x4a3426 });
  for (let k = 0; k < 6; k++) { const [x, y] = P(0.3 + (k % 3) * (w / 3), 0.4 + Math.floor(k / 3) * (h / 2)); g.ellipse(x, y, 4, 1.8).fill({ color: 0x8a8a8a, alpha: 0.5 }); }
  return bake(r, g);
}

function scaffold(r: Renderer, w: number, h: number): Tex {
  const g = new Graphics();
  diamond(g, w, h, C.fertileDark, 0.6);
  const pole = { width: 2, color: C.woodLight };
  const corners = [P(0.2, 0.2), P(w - 0.2, 0.2), P(w - 0.2, h - 0.2), P(0.2, h - 0.2)];
  for (const [x, y] of corners) g.moveTo(x, y).lineTo(x, y - 26).stroke(pole);
  for (const z of [10, 22]) {
    const pts = corners.map(([x, y]) => [x, y - z] as [number, number]);
    g.moveTo(...pts[3]).lineTo(...pts[2]).lineTo(...pts[1]).stroke({ width: 1.6, color: C.wood });
  }
  logPile(g, ...P(w * 0.6, h * 0.9));
  return bake(r, g);
}

// ---------- nature ----------

function tree(r: Renderer, kind: 'leafy' | 'pine' | 'birch' | 'bush', winter: boolean, seed: number): Tex {
  const g = new Graphics();
  const rng = createRng(seed);
  const s = 0.85 + rng.next() * 0.35;
  g.ellipse(0, 0, 9 * s, 4 * s).fill({ color: 0x000000, alpha: 0.18 });
  if (kind === 'bush') {
    // a low bush, berries in summer
    for (const [dx, dy, rr, c] of [[-4, -5, 5, C.leafDark], [4, -5, 5, C.leaf], [0, -8, 5.5, winter ? 0x6b5a45 : C.leafLight]] as const) g.circle(dx * s, dy * s, rr * s).fill(winter && c !== 0x6b5a45 ? 0x5c4b38 : c);
    if (!winter) for (const [dx, dy] of [[-3, -7], [3, -9], [1, -4]]) g.circle(dx * s, dy * s, 0.9).fill(0xb8344a);
    else g.ellipse(0, -10 * s, 5 * s, 2 * s).fill(C.snow);
    return bake(r, g);
  }
  if (kind === 'birch') {
    // a slim white trunk with dark marks, a light crown
    g.rect(-1.4 * s, -22 * s, 2.8 * s, 22 * s).fill(0xeeeae0);
    for (const y of [-5, -11, -17]) g.rect(-1.4 * s, y * s, 1.6 * s, 1).fill(0x3a3430);
    if (winter) for (const [dx, dy] of [[-6, -30], [5, -32], [0, -36]]) g.moveTo(0, -20 * s).lineTo(dx * s, dy * s).stroke({ width: 1, color: 0xd8d2c6 });
    else for (const [dx, dy, rr, c] of [[-3, -28, 6, 0x7fae4c], [3, -30, 6, 0x93bf58], [0, -35, 5, 0xa6cc68]] as const) g.circle(dx * s, dy * s, rr * s).fill(c);
    return bake(r, g);
  }
  g.rect(-1.8 * s, -12 * s, 3.6 * s, 12 * s).fill(C.trunk);
  if (kind === 'pine') {
    for (let k = 0; k < 3; k++) {
      const y = -10 * s - k * 9 * s, half = (12 - k * 3) * s;
      g.poly([-half, y, half, y, 0, y - 15 * s]).fill(k % 2 ? C.leafDark : C.leaf);
      if (winter) g.poly([-half * 0.45, y - 8 * s, half * 0.45, y - 8 * s, 0, y - 15 * s]).fill(C.snow);
    }
  } else if (winter) {
    for (const [dx, dy] of [[-8, -26], [7, -28], [0, -34], [-4, -20], [5, -19]])
      g.moveTo(0, -11 * s).lineTo(dx * s, dy * s).stroke({ width: 1.4, color: C.trunk });
  } else {
    for (const [dx, dy, rr, c] of [[-5, -20, 8, C.leafDark], [5, -21, 8, C.leaf], [0, -28, 9, C.leaf], [-2, -24, 6, C.leafLight]] as const)
      g.circle(dx * s, dy * s, rr * s).fill(c);
  }
  return bake(r, g);
}

function rock(r: Renderer, winter: boolean, seed: number): Tex {
  const g = new Graphics();
  const rng = createRng(seed);
  const s = 0.8 + rng.next() * 0.5;
  g.poly([-13 * s, 2, -9 * s, -9 * s, 1 * s, -14 * s, 12 * s, -6 * s, 13 * s, 3, 0, 7 * s]).fill(C.stoneDark);
  g.poly([-9 * s, -9 * s, 1 * s, -14 * s, 12 * s, -6 * s, 2 * s, -3 * s]).fill(winter ? C.snow : C.stoneLight);
  return bake(r, g);
}

// ---------- people and animals ----------

export const JOB_COLORS: Record<Job | 'idle', number> = {
  idle: 0x5d7fa8, builder: 0xb8733a, farmer: 0x6d9a3d, hunter: 0x6a5a33, woodcutter: 0xa8443a, quarrier: 0x8a8f96, artisan: 0x3f6f6a, guard: 0x7a2f3a,
  shepherd: 0xd8cfb8, weaver: 0x7a4f8a, brewer: 0xc28a2e, miner: 0x4d4a48, smith: 0x2f2f33, miller: 0xe3dcc8, baker: 0xf0e6cf, mason: 0x9a8f7c,
  furrier: 0x8a5a33, papermaker: 0xe9e2cf, soldier: 0x3a4a6a,
};

// A villager stands about 24 px tall, its feet at the origin, facing the viewer and a little to the right
// (mirrored when it walks left). Its trade shows by the colour of its tunic, what it wears on its head
// and what it carries; a woman wears a long dress, an apron and a coif.
const HOSE = 0x4a3a2a, SHOE = 0x2f241a, BELT = 0x5a3b22, STEEL = 0xaab0b8, STEEL_DARK = 0x5f656c, HAFT = 0x7a5230, LINEN = 0xefe6d4;
const HAIR = [0x5a3b22, 0x2f2620, 0x8a5a2b, 0xb8904a];
const shade = (g: Graphics, pts: number[]) => g.poly(pts).fill({ color: 0x000000, alpha: 0.16 });

/** The body: legs or skirt, tunic or dress, arms and hands, the head and its hair (or coif). */
function figure(g: Graphics, sex: 'f' | 'm', cloth: number, hair: number, o: { robe?: boolean; coif?: boolean } = {}): void {
  g.ellipse(0, 0, 5.6, 2.2).fill({ color: 0x000000, alpha: 0.22 });
  if (sex === 'f' || o.robe) {
    // a long dress (or a robe) down to the shoes
    g.ellipse(-1.6, -0.4, 1.5, 0.8).fill(SHOE).ellipse(1.7, -0.4, 1.5, 0.8).fill(SHOE);
    g.poly([-3.4, -15, 3.4, -15, 5.2, -0.6, -5.2, -0.6]).fill(cloth);
    shade(g, [0.6, -15, 3.4, -15, 5.2, -0.6, 1.2, -0.6]);
  } else {
    g.rect(-2.7, -6.5, 2.2, 6.2).fill(HOSE).rect(0.5, -6.5, 2.2, 6.2).fill(HOSE);
    g.ellipse(-1.7, -0.4, 1.6, 0.9).fill(SHOE).ellipse(1.7, -0.4, 1.6, 0.9).fill(SHOE);
    g.poly([-3.5, -15, 3.5, -15, 4.4, -5.6, -4.4, -5.6]).fill(cloth);
    shade(g, [0.6, -15, 3.5, -15, 4.4, -5.6, 1, -5.6]);
    g.rect(-3.9, -9.6, 7.8, 1.2).fill(BELT);
  }
  // the arms: sleeves of the same cloth, a little darker, and the hands
  for (const s of [-1, 1]) {
    g.poly([s * 3.2, -15, s * 4.9, -14.2, s * 5.2, -8.6, s * 3.5, -8.6]).fill(cloth);
    shade(g, [s * 3.2, -15, s * 4.9, -14.2, s * 5.2, -8.6, s * 3.5, -8.6]);
    g.circle(s * 4.35, -8, 1.15).fill(C.skin);
  }
  // the head: a face, two eyes, the hair or a white coif
  g.rect(-1, -16.4, 2, 1.8).fill(C.skin);
  g.circle(0, -18.8, 3.3).fill(C.skin);
  g.circle(-1.15, -18.9, 0.42).fill(0x2f241a).circle(1.15, -18.9, 0.42).fill(0x2f241a);
  if (o.coif ?? sex === 'f') g.poly([-3.7, -18.6, -3.2, -21.4, 0, -22.7, 3.2, -21.4, 3.7, -18.6, 3.9, -15.6, 2.8, -16.4, 2.9, -19.6, 0, -20.8, -2.9, -19.6, -2.8, -16.4, -3.9, -15.6]).fill(LINEN);
  else g.poly([-3.4, -18.2, -3.1, -20.9, 0, -22.4, 3.1, -20.9, 3.4, -18.2, 2.6, -19.8, -2.6, -19.8]).fill(hair);
}

/** What a trade wears on its head and carries (drawn over the body; `back`: behind it, before the body). */
type Kit = { apron?: number; hat?: (g: Graphics) => void; tool?: (g: Graphics) => void; back?: (g: Graphics) => void };
const haft = (g: Graphics, x0: number, y0: number, x1: number, y1: number, w = 1.1) => g.moveTo(x0, y0).lineTo(x1, y1).stroke({ width: w, color: HAFT });
const cap = (color: number) => (g: Graphics) => g.poly([-3.5, -19.4, -3.2, -21.8, 0, -23.2, 3.2, -21.8, 3.5, -19.4]).fill(color);
const hood = (color: number) => (g: Graphics) => {
  g.poly([-3.9, -16.2, -3.7, -21, 0, -23.4, 3.7, -21, 3.9, -16.2, 2.9, -16.2, 2.9, -19.8, 0, -21, -2.9, -19.8, -2.9, -16.2]).fill(color);
  g.poly([-3.9, -16.2, 3.9, -16.2, 4.6, -14.4, -4.6, -14.4]).fill(color);
};
const helmet = (g: Graphics) => {
  g.ellipse(0, -20.4, 5.2, 1.5).fill(STEEL).stroke({ width: 0.5, color: STEEL_DARK });
  g.ellipse(0, -21.4, 3.3, 2.5).fill(0xc4cad1).stroke({ width: 0.5, color: STEEL_DARK });
};
const apron = (g: Graphics, color: number) => g.poly([-2, -11.6, 2, -11.6, 2.7, -3, -2.7, -3]).fill(color).stroke({ width: 0.4, color: 0x000000, alpha: 0.2 });
const spear = (g: Graphics) => { haft(g, 4.4, 1, 4.4, -28, 1); g.poly([3.3, -28, 4.4, -32.5, 5.5, -28]).fill(STEEL).stroke({ width: 0.5, color: STEEL_DARK }); };
const pick = (g: Graphics) => { haft(g, 4.8, -4, 7.2, -20.5); g.poly([3.6, -19.4, 7.2, -21.8, 10.8, -19.4, 10.4, -18.6, 7.2, -20.4, 4, -18.6]).fill(STEEL).stroke({ width: 0.5, color: STEEL_DARK }); };
const hammer = (g: Graphics) => { haft(g, 4.3, -7.4, 6.6, -13.6, 1.2); g.rect(4.9, -15.8, 3.6, 2.2).fill(STEEL_DARK); };
// the soldier's shield, on the left arm: the king's blue and a gold cross
const shield = (g: Graphics) => {
  g.poly([-7.2, -15, -2.6, -15, -2.6, -9.4, -4.9, -5.8, -7.2, -9.4]).fill(0x2f4f8e).stroke({ width: 0.6, color: 0x1c2f55 });
  g.moveTo(-4.9, -14).lineTo(-4.9, -7.4).moveTo(-6.6, -11.6).lineTo(-3.2, -11.6).stroke({ width: 0.9, color: 0xd8a72a });
};

const KITS: Record<Job | 'idle', Kit> = {
  idle: {},
  builder: { hat: cap(0xb8a37a), tool: (g) => { haft(g, 4.4, -7.4, 6.6, -19.5, 1.3); g.roundRect(4.4, -22, 4.8, 3, 1).fill(0x9a6a3a).stroke({ width: 0.5, color: 0x5a3b22 }); } },
  farmer: {
    hat: (g) => { g.ellipse(0, -20.6, 6, 1.8).fill(0xd9b860).stroke({ width: 0.5, color: 0x9a7a30 }); g.ellipse(0, -21.8, 2.9, 1.9).fill(0xe3c878); g.rect(-2.9, -21.2, 5.8, 0.7).fill(0x8a3a30); },
    tool: (g) => { haft(g, 4.6, -1.5, 2.6, -24); g.poly([2.6, -24, -1.2, -22.6, -1, -21.6, 2.8, -22.4]).fill(STEEL).stroke({ width: 0.4, color: STEEL_DARK }); },
  },
  hunter: {
    hat: hood(0x4a5a2a),
    back: (g) => { g.moveTo(-1.6, -24).quadraticCurveTo(-9.5, -14, -1.6, -3.5).stroke({ width: 1.3, color: 0x6b4320 }); g.moveTo(-1.6, -24).lineTo(-1.6, -3.5).stroke({ width: 0.4, color: 0xe8e0c8 }); },
  },
  woodcutter: {
    hat: (g) => g.poly([-3.5, -19.4, 3.5, -19.4, 2.6, -22.6, -0.6, -23.6, -4.4, -22.4]).fill(0xa8443a),
    tool: (g) => { haft(g, 4.7, -4, 3, -21.6, 1.2); g.poly([3, -21.6, 7.6, -23.4, 7.8, -18.8, 3.2, -19.2]).fill(STEEL).stroke({ width: 0.5, color: STEEL_DARK }); },
  },
  quarrier: { hat: cap(0xcfc6b0), tool: pick },
  artisan: { apron: 0x8a6a4a, tool: hammer },
  guard: { hat: helmet, tool: spear },
  shepherd: { hat: hood(0x8a6a4a), tool: (g) => { haft(g, 4.6, 0.5, 4.6, -24); g.moveTo(4.6, -24).quadraticCurveTo(4.8, -28, 7.6, -26.4).lineTo(7.6, -24.6).stroke({ width: 1.1, color: HAFT }); } },
  weaver: { tool: (g) => { g.roundRect(3, -13.2, 4.2, 6.4, 1).fill(0xe6dcc0).stroke({ width: 0.5, color: 0x9a8a6a }); g.rect(3, -11.2, 4.2, 0.8).fill(0x7a4f8a).rect(3, -9, 4.2, 0.8).fill(0x7a4f8a); } },
  brewer: { apron: LINEN, tool: (g) => { g.rect(3.2, -10.8, 2.8, 3.4).fill(0x9aa0a6).stroke({ width: 0.5, color: STEEL_DARK }); g.ellipse(4.6, -10.9, 1.5, 0.7).fill(0xf8f0d8); } },
  miner: { hat: cap(0x3a3330), tool: pick },
  smith: { apron: 0x6b4a2b, tool: hammer },
  miller: { hat: cap(0xf4efe2), tool: (g) => g.ellipse(4.6, -14.2, 3.2, 2.3).fill(0xe9dfc6).stroke({ width: 0.6, color: 0xb8a37a }) },
  baker: {
    apron: 0xf8f4ea,
    hat: (g) => { g.roundRect(-2.9, -25.6, 5.8, 5.4, 2.2).fill(0xf8f4ea).stroke({ width: 0.5, color: 0xc8c0ae }); g.rect(-3.2, -21.2, 6.4, 1.3).fill(0xe8e0cc); },
    tool: (g) => g.ellipse(5, -8.4, 2.8, 1.5).fill(0xc98a3a).stroke({ width: 0.5, color: 0x8a5a22 }),
  },
  mason: { hat: cap(0x6b5a48), apron: 0xd8cfb8, tool: (g) => g.moveTo(3.8, -8.6).lineTo(7.4, -8.6).lineTo(7.4, -13.4).stroke({ width: 1, color: STEEL_DARK }) },
  furrier: {
    hat: (g) => g.ellipse(0, -21, 3.8, 2.4).fill(0x7a5530).stroke({ width: 0.5, color: 0x4a3018 }),
    tool: (g) => { g.poly([-4.8, -15.6, -1, -16.4, -0.6, -12.4, -3, -10.6, -5.6, -12]).fill(0x9a6a3a).stroke({ width: 0.5, color: 0x5a3b22 }); g.moveTo(-4.2, -14).lineTo(-1.6, -14.4).stroke({ width: 0.5, color: 0x5a3b22 }); },
  },
  papermaker: { hat: cap(0x5a6f8a), tool: (g) => g.rect(3.4, -12.6, 4, 4.8).fill(0xf8f6ee).stroke({ width: 0.5, color: 0x9a9a94 }) },
  soldier: { hat: helmet, tool: (g) => { spear(g); shield(g); } },
};

function villager(r: Renderer, sex: 'f' | 'm', job: Job | 'idle', color: number): Tex {
  const g = new Graphics();
  const kit = KITS[job];
  kit.back?.(g);
  // a woman keeps her coif, unless a helmet or a baker's cap takes its place
  const coif = sex === 'f' && !['guard', 'soldier', 'baker'].includes(job);
  figure(g, sex, color, HAIR[(job.length + (sex === 'f' ? 1 : 0)) % HAIR.length], { coif });
  if (kit.apron || sex === 'f') apron(g, kit.apron ?? 0xd9cfba);
  kit.hat?.(g);
  kit.tool?.(g);
  return bake(r, g, 3);
}
/** A burgher: a long coat of rich cloth, a gilt belt, a chaperon hood with its tail (a woman: a white veil). */
function burgher(r: Renderer, sex: 'f' | 'm', coat: number, hood: number): Tex {
  const g = new Graphics();
  figure(g, sex, coat, HAIR[1], { robe: true, coif: false });
  g.rect(-3.9, -9.6, 7.8, 1.2).fill(0xc9a227);
  if (sex === 'f') g.poly([-4.2, -18.4, -3.4, -22.6, 0, -23.8, 3.4, -22.6, 4.2, -18.4, 4.8, -13.8, 3.2, -15.6, -3.2, -15.6, -4.8, -13.8]).fill(0xf8f4ea).stroke({ width: 0.4, color: 0xc8c0ae });
  else {
    g.poly([-3.8, -18.4, -3.2, -22.4, 0, -24, 3.6, -22.6, 4, -18.6, 2.6, -20, -2.6, -20]).fill(hood);
    g.poly([3.2, -23, 7.8, -20.2, 7.2, -18.8, 3.4, -21.2]).fill(hood);
  }
  return bake(r, g, 3);
}
/** The story's people, each in their own clothes (whatever their trade): the hamlet's four, the village's and town's notables. */
const NOTABLE_LOOKS: Record<Exclude<Role, 'chief'>, (g: Graphics) => void> = {
  // Ermengarde, the elder: a dark dress, a grey shawl over her white hair, a stick
  elder: (g) => {
    haft(g, 5.4, 0.6, 4.6, -9.4, 1.3);
    figure(g, 'f', 0x5a4a6a, 0xd8d4cc, { coif: false });
    // the shawl: over the head (the face bare, a line of white hair) and round the shoulders
    g.poly([-3.7, -18.6, -3.2, -21.4, 0, -22.9, 3.2, -21.4, 3.7, -18.6, 3.9, -15.6, 2.8, -16.4, 2.9, -19.6, 0, -20.8, -2.9, -19.6, -2.8, -16.4, -3.9, -15.6]).fill(0x7a7680).stroke({ width: 0.4, color: 0x4a4650 });
    g.poly([-2.8, -19.7, 0, -20.8, 2.8, -19.7, 2.6, -19.1, 0, -20, -2.6, -19.1]).fill(0xe8e4dc);
    g.poly([-4.2, -15.8, 4.2, -15.8, 5.4, -11.6, 3, -10.8, 0, -12.6, -3, -10.8, -5.4, -11.6]).fill(0x7a7680).stroke({ width: 0.4, color: 0x4a4650 });
    g.circle(5.3, -9.6, 0.9).fill(0x5a3b22);
  },
  // Bertille, Ermengarde's apprentice: a green dress, a long auburn braid, a basket of herbs on her arm
  healer: (g) => {
    figure(g, 'f', 0x4f7a4a, 0x8a4a22, { coif: false });
    g.moveTo(2.8, -19).quadraticCurveTo(4.6, -15.5, 3.6, -11.8).stroke({ width: 1.5, color: 0x8a4a22 });
    g.circle(3.6, -11.6, 0.7).fill(0xc9a227);
    g.poly([-7.2, -10.4, -2.6, -10.4, -3.2, -6.8, -6.6, -6.8]).fill(0x9a7444).stroke({ width: 0.5, color: 0x5a3b22 });
    g.moveTo(-6.6, -10.4).quadraticCurveTo(-4.9, -14, -3.2, -10.4).stroke({ width: 0.7, color: 0x5a3b22 });
    g.ellipse(-5.8, -11, 1.2, 0.8).fill(0x6a9a4a).ellipse(-4.2, -11.3, 1.1, 0.8).fill(0x8ab05a);
  },
  // Aldric, the young ambitious: a doublet of two colours, a cap with a feather, a dagger at the belt
  ambitious: (g) => {
    figure(g, 'm', 0xa8443a, HAIR[2]);
    g.poly([0, -15, 3.5, -15, 4.4, -5.6, 0, -5.6]).fill(0x3f6f3a);
    g.poly([3.2, -15, 4.9, -14.2, 5.2, -8.6, 3.5, -8.6]).fill(0x3f6f3a);
    g.rect(-3.9, -9.6, 7.8, 1.2).fill(BELT);
    g.rect(-2.8, -9, 1, 3.6).fill(STEEL).rect(-3.3, -9.3, 2, 0.7).fill(0xc9a227);
    g.poly([-3.6, -19.6, -3.2, -22, 0, -23, 3.4, -22, 3.8, -19.6]).fill(0x2f3a5a);
    g.moveTo(2, -22.4).quadraticCurveTo(6, -26.5, 8, -24).stroke({ width: 1.2, color: 0xf4efe2 });
  },
  // Mahaut, the carpenter: a red kerchief, a leather apron, a plank upright on her right shoulder, behind her
  // (no longer across it, where it barred her face in the event's window, Axel 02/12)
  carpenter: (g) => {
    g.poly([2.2, -2, 4.6, -2, 8.8, -27.6, 6.4, -27.6]).fill(0xc29a62).stroke({ width: 0.5, color: 0x7a5230 });
    g.moveTo(3.6, -4).lineTo(7.6, -26).stroke({ width: 0.4, color: 0x9a7444 });
    figure(g, 'f', 0x9a6a3a, HAIR[0], { coif: false });
    g.poly([-3.6, -19.4, -3.2, -21.8, 0, -23, 3.2, -21.8, 3.6, -19.4]).fill(0xa8443a);
    apron(g, 0x6b4a2b);
  },
  // Anselme, the friar: a brown habit, its hood down, a white cord, the tonsure
  friar: (g) => {
    figure(g, 'm', 0x6b5038, 0x5a3b22, { robe: true });
    g.poly([-4.2, -15.6, 4.2, -15.6, 3, -13, -3, -13]).fill(0x5a4230);
    g.ellipse(0, -21, 2.4, 1.1).fill(C.skin);
    g.rect(-3.9, -9.8, 7.8, 0.9).fill(0xefe6d4);
    g.moveTo(-1.4, -9).lineTo(-1.8, -3.6).stroke({ width: 0.8, color: 0xefe6d4 });
  },
  // Guérin, the miller: all floury, a white cap, a full sack on his shoulder
  miller: (g) => {
    figure(g, 'm', 0xe3dcc8, HAIR[0]);
    apron(g, 0xf8f4ea);
    cap(0xf8f4ea)(g);
    g.ellipse(5.6, -14.6, 3.8, 2.8).fill(0xe9dfc6).stroke({ width: 0.6, color: 0xb8a37a });
    g.moveTo(4.6, -16.8).lineTo(6.8, -16.6).stroke({ width: 0.6, color: 0xb8a37a });
  },
  // Ysabeau, the smith: a dark dress, a leather apron, a red kerchief, the great hammer
  smith: (g) => {
    figure(g, 'f', 0x3a3a3e, HAIR[1], { coif: false });
    g.poly([-3.6, -19.4, -3.2, -21.8, 0, -23, 3.2, -21.8, 3.6, -19.4]).fill(0x8a2f2a);
    apron(g, 0x6b4a2b);
    haft(g, 4.4, -7.6, 7.2, -19.8, 1.4);
    g.rect(4.6, -23, 5.4, 3.2).fill(STEEL_DARK).stroke({ width: 0.5, color: 0x3a3e44 });
  },
  // Bérenger, the priest: the black cassock, a white surplice, a green stole, the tonsure, a gilt cross
  priest: (g) => {
    figure(g, 'm', 0x1f1c1e, 0x8a8a86, { robe: true });
    g.poly([-3.6, -15, 3.6, -15, 5, -5.2, -5, -5.2]).fill(0xf6f3ec).stroke({ width: 0.4, color: 0xc8c0ae });
    g.poly([-1.9, -15, -0.7, -15, -1.1, -4.4, -2.3, -4.4]).fill(0x3f6f3a).poly([0.7, -15, 1.9, -15, 2.3, -4.4, 1.1, -4.4]).fill(0x3f6f3a);
    g.ellipse(0, -21.9, 1.9, 0.8).fill(C.skin);
    g.moveTo(0, -13.4).lineTo(0, -9.6).moveTo(-1.3, -12.2).lineTo(1.3, -12.2).stroke({ width: 0.9, color: 0xd4b04a });
  },
  // Lambert, the merchant: a long green robe trimmed with fur, a red hat, a fat purse
  merchant: (g) => {
    figure(g, 'm', 0x2f5a4a, HAIR[1], { robe: true });
    g.rect(-5.2, -2.4, 10.4, 1.8).fill(0xd8c8a8);
    g.poly([-3.6, -15.4, 3.6, -15.4, 2.4, -13, -2.4, -13]).fill(0xd8c8a8);
    g.rect(-3.9, -9.8, 7.8, 1.1).fill(0x5a3b22);
    g.ellipse(-2.6, -7.8, 1.6, 1.9).fill(0x8e2f3a).stroke({ width: 0.4, color: 0x4a1a20 });
    g.ellipse(0, -21.2, 4.6, 1.6).fill(0x6b1f2a);
    g.roundRect(-2.8, -24.6, 5.6, 3.8, 1.2).fill(0x8e2f3a);
  },
  // Bertrand, the captain, as a knight: a red cloak, a mail coat, an azure surcoat with a gold chevron, a helm and its plume, a sword
  // Garin the one-eyed: a patched brown cloak over a grey tunic, a black patch over his right eye, a bundle on a stick
  rogue: (g) => {
    haft(g, 5.2, -7.6, 7.4, -17.2, 1);
    g.circle(7.6, -17.6, 1.8).fill(0x9a8a6a).stroke({ width: 0.4, color: 0x5a4a32 });
    figure(g, 'm', 0x6e6a5e, HAIR[2]);
    g.poly([-4.2, -15.6, 4.2, -15.6, 4.8, -7.4, 2.4, -8.6, 0, -7.2, -2.4, -8.6, -4.8, -7.4]).fill(0x6a4a2e).stroke({ width: 0.4, color: 0x3f2a18 });
    g.rect(-3, -12.6, 1.8, 1.6).fill(0x8a6a3e).rect(1.6, -10.4, 1.6, 1.4).fill(0x4f5a3a);
    g.moveTo(-3.2, -20.4).lineTo(3.3, -17.6).stroke({ width: 0.5, color: 0x1a1410 });
    g.ellipse(1.15, -18.9, 0.95, 0.8).fill(0x1a1410);
  },
  captain: (g) => {
    g.poly([-4, -15.4, 4, -15.4, 6, -1, -6, -1]).fill(0x8e2f2f).stroke({ width: 0.4, color: 0x5a1a1a });
    figure(g, 'm', 0x8a9098, HAIR[1]);
    g.rect(-2.7, -6.5, 2.2, 6).fill(0x8a9098).rect(0.5, -6.5, 2.2, 6).fill(0x8a9098);
    g.poly([-3, -15, 3, -15, 3.6, -4.6, -3.6, -4.6]).fill(0x2f4f8e).stroke({ width: 0.4, color: 0x1c2f55 });
    g.moveTo(-3.2, -6.4).lineTo(0, -10.6).lineTo(3.2, -6.4).stroke({ width: 1.1, color: 0xd8a72a });
    g.rect(-3.9, -9.4, 7.8, 0.9).fill(0x5a3b22);
    // the sword at his left hip
    g.moveTo(-3.6, -8.4).lineTo(-5.4, -1).stroke({ width: 1.2, color: 0x3a2a1a });
    g.moveTo(-4.8, -9.6).lineTo(-2.4, -9).stroke({ width: 0.9, color: 0xc9a227 });
    // the helm: steel over the head, a dark slit, a red plume
    g.poly([-3.6, -16.8, -3.6, -20.4, -2, -22.8, 0, -23.4, 2, -22.8, 3.6, -20.4, 3.6, -16.8]).fill(0xc4cad1).stroke({ width: 0.5, color: STEEL_DARK });
    g.rect(-2.6, -19.4, 5.2, 0.8).fill(0x2f2f33);
    g.moveTo(0, -23.2).quadraticCurveTo(-1, -27.5, -5, -26.4).stroke({ width: 1.8, color: 0xb83a30 });
  },
};

function notable(r: Renderer, role: Exclude<Role, 'chief'>): Tex {
  const g = new Graphics();
  NOTABLE_LOOKS[role](g);
  return bake(r, g, 3);
}

// ---------- visitors (they come with events, along the royal road) ----------

/** One of the king's men on horseback, the royal banner on his lance. */
function rider(r: Renderer): Tex {
  const g = new Graphics();
  g.ellipse(0, 0, 9, 2.6).fill({ color: 0x000000, alpha: 0.2 });
  for (const x of [-6, -3.5, 4, 6.5]) g.moveTo(x, -6).lineTo(x + (x < 0 ? -0.6 : 0.6), 0).stroke({ width: 1.4, color: 0x4a3020 });
  g.ellipse(0, -8, 8.5, 4).fill(0x8a5a32);
  g.poly([6.5, -9, 11, -15, 13, -13.5, 9, -7]).fill(0x8a5a32);
  g.poly([-8, -9, -12, -4, -10.5, -3.5]).fill(0x4a3020);
  g.roundRect(-2.6, -18, 5.2, 9, 1.6).fill(0x2f4f8e);
  g.circle(0, -20.5, 2.4).fill(C.skin);
  g.moveTo(3.5, -6).lineTo(3.5, -32).stroke({ width: 1, color: 0x5a4a32 });
  g.poly([3.5, -32, 12, -30, 3.5, -27]).fill(0x2f4f8e);
  g.circle(6.5, -29.8, 0.9).fill(0xd8a72a);
  return bake(r, g, 3);
}

/** A merchant's cart: a covered wagon on two wheels, drawn by a horse. */
function cart(r: Renderer): Tex {
  const g = new Graphics();
  g.ellipse(0, 0, 15, 3.2).fill({ color: 0x000000, alpha: 0.2 });
  for (const x of [5, 8, 12, 14]) g.moveTo(x, -5).lineTo(x, 0).stroke({ width: 1.2, color: 0x4a3020 });
  g.ellipse(10, -7, 5.5, 2.8).fill(0x7a5a3a);
  g.poly([14.5, -8, 17.5, -12, 18.5, -11, 16, -6.5]).fill(0x7a5a3a);
  g.moveTo(-2, -6).lineTo(6, -7).stroke({ width: 1, color: 0x4a3020 });
  g.rect(-14, -11, 13, 6).fill(C.wood).stroke({ width: 0.6, color: C.woodDark });
  g.poly([-14, -11, -12, -19, -3, -19, -1, -11]).fill(0xefe4c8).stroke({ width: 0.6, color: 0xb8a37a });
  g.circle(-7.5, -4, 4).stroke({ width: 1.4, color: C.woodDark });
  g.moveTo(-11.5, -4).lineTo(-3.5, -4).moveTo(-7.5, -8).lineTo(-7.5, 0).stroke({ width: 0.7, color: C.woodDark });
  return bake(r, g, 3);
}

/** A pilgrim: a brown robe, a wide hat with its shell, a staff. */
function pilgrim(r: Renderer): Tex {
  const g = new Graphics();
  g.ellipse(0, 0, 4.5, 2).fill({ color: 0x000000, alpha: 0.2 });
  g.poly([-4, 0, 4, 0, 3, -11, -3, -11]).fill(0x6b5038);
  g.circle(0, -13.5, 2.6).fill(C.skin);
  g.ellipse(0, -15.5, 5, 1.4).fill(0x4a3a28);
  g.ellipse(0, -16.4, 2.4, 1.4).fill(0x4a3a28);
  g.circle(1.5, -15.6, 0.8).fill(0xf4efe2);
  g.moveTo(4.5, 1).lineTo(4.5, -19).stroke({ width: 1, color: 0x5a4a32 });
  return bake(r, g, 3);
}

/** A traveller on the road, a bundle on the back. */
function traveller(r: Renderer): Tex {
  const g = new Graphics();
  g.ellipse(0, 0, 4.5, 2).fill({ color: 0x000000, alpha: 0.2 });
  g.rect(-2.8, -4, 2, 4).fill(0x4a3a2a).rect(0.8, -4, 2, 4).fill(0x4a3a2a);
  g.roundRect(-3.4, -11, 6.8, 8, 2).fill(0x6f7f5a);
  g.circle(0, -13.5, 2.8).fill(C.skin);
  g.ellipse(-3.8, -10, 3, 3.6).fill(0x9a7a50);
  g.moveTo(-1, -12).lineTo(-5, -8).stroke({ width: 0.8, color: 0x5a4a32 });
  return bake(r, g, 3);
}

/** A river barge: a flat hull, its load, the boatman with his pole. */
function boat(r: Renderer): Tex {
  const g = new Graphics();
  g.ellipse(0, 1, 20, 4).fill({ color: 0x1f3a58, alpha: 0.3 });
  g.poly([-20, -4, 20, -4, 16, 2, -16, 2]).fill(0x7a4f2a).stroke({ width: 0.8, color: 0x4a3018 });
  g.poly([-20, -4, 20, -4, 18, -6, -18, -6]).fill(0x9a6a3a);
  for (const x of [-8, -2]) g.rect(x, -11, 5, 5).fill(0xb98a5a).stroke({ width: 0.5, color: 0x6b4318 });
  g.ellipse(6, -8, 3, 2.4).fill(0xd9c69a);
  g.roundRect(11, -14, 4, 8, 1.4).fill(0x8a3a30);
  g.circle(13, -16, 2).fill(C.skin);
  g.moveTo(15, -16).lineTo(19, 2).stroke({ width: 0.9, color: 0x5a4a32 });
  return bake(r, g, 3);
}

// ---------- the royal road's marks (origin = their foot) ----------

const ROYAL_BLUE = 0x2f5596, ROYAL_BLUE_DARK = 0x1f3866, GOLD = 0xe0b032;

/** A Lombardy poplar: a tall green spindle (bare twigs, all reaching up, in winter). */
function poplar(r: Renderer, winter: boolean): Tex {
  const g = new Graphics();
  g.ellipse(0, 0, 7, 3).fill({ color: 0x000000, alpha: 0.18 });
  g.rect(-1.2, -9, 2.4, 9).fill(C.trunk);
  if (winter) {
    g.moveTo(0, -8).lineTo(0, -54).stroke({ width: 1.4, color: C.trunk });
    for (let y = -14; y > -52; y -= 4.5) for (const s of [-1, 1]) g.moveTo(0, y).lineTo(s * (4.6 - Math.abs(y + 30) * 0.1), y - 7).stroke({ width: 0.9, color: C.trunk });
    return bake(r, g, 3);
  }
  const spindle = (k: number) => [0, -57 * k - 9 * (1 - k), 4.6 * k, -40, 5.4 * k, -25, 3.8 * k, -10, -3.8 * k, -10, -5.4 * k, -25, -4.6 * k, -40];
  g.poly(spindle(1)).fill(0x4a7a32);
  // the lit side, then strokes of foliage
  g.poly([0, -57, -4.6, -40, -5.4, -25, -3.8, -10, 0, -10]).fill(0x5f9140);
  for (let y = -50; y < -14; y += 6) g.moveTo(-3.6 + Math.abs(y + 32) * 0.05, y + 3).lineTo(-1, y).stroke({ width: 1.1, color: 0x7cad52, alpha: 0.9 });
  for (let y = -46; y < -14; y += 7) g.moveTo(1, y + 2).lineTo(3.6, y + 5).stroke({ width: 1, color: 0x3c6629, alpha: 0.9 });
  return bake(r, g, 3);
}

/** A royal milestone: a stone post painted the king's blue, his gold crown on its face. */
function milestone(r: Renderer): Tex {
  const g = new Graphics();
  g.ellipse(0, 0, 5, 2).fill({ color: 0x000000, alpha: 0.2 });
  g.poly([-3.2, 0, -3.2, -11, 3.2, -11, 3.2, 0]).fill(ROYAL_BLUE).stroke({ width: 0.7, color: ROYAL_BLUE_DARK });
  g.poly([0.6, 0, 0.6, -11, 3.2, -11, 3.2, 0]).fill({ color: 0x000000, alpha: 0.16 });
  g.ellipse(0, -11, 3.2, 1.6).fill(0x4a72b4).stroke({ width: 0.6, color: ROYAL_BLUE_DARK });
  g.poly([-2, -4.4, -2, -7.8, -1, -6.4, 0, -8.4, 1, -6.4, 2, -7.8, 2, -4.4]).fill(GOLD);
  g.rect(-1.6, -1.8, 3.2, 0.7).fill({ color: 0xffffff, alpha: 0.45 });
  return bake(r, g, 3);
}

/** A wayside cross of stone on its steps, a few flowers laid at its foot. */
function wayCross(r: Renderer): Tex {
  const g = new Graphics();
  g.ellipse(0, 0, 9, 3.4).fill({ color: 0x000000, alpha: 0.18 });
  g.poly([-8, 0, 0, -3.6, 8, 0, 0, 3.6]).fill(C.stoneDark);
  g.poly([-8, 0, 0, 3.6, 8, 0, 8, -2.2, 0, 1.4, -8, -2.2]).fill(C.stone);
  g.poly([-8, -2.2, 0, -5.8, 8, -2.2, 0, 1.4]).fill(C.stoneLight).stroke({ width: 0.6, color: C.stoneDark });
  g.poly([-4.5, -2.6, 0, -4.6, 4.5, -2.6, 4.5, -4.6, 0, -6.6, -4.5, -4.6]).fill(C.stoneLight).stroke({ width: 0.6, color: C.stoneDark });
  g.rect(-1.5, -33, 3, 28).fill(C.stoneLight).stroke({ width: 0.7, color: C.stoneDark });
  g.rect(-6.5, -27, 13, 3).fill(C.stoneLight).stroke({ width: 0.7, color: C.stoneDark });
  g.rect(0.3, -33, 1.2, 28).fill({ color: 0x000000, alpha: 0.12 });
  for (const [x, c] of [[-5, 0xd98fb0], [-3.4, 0xf4e9a8], [4.2, 0xffffff]] as const) g.circle(x, -2.6, 1.1).fill(c);
  return bake(r, g, 3);
}

/** A signpost where the road comes nearest the village: two painted boards pointing either way. */
function signpost(r: Renderer): Tex {
  const g = new Graphics();
  g.ellipse(0, 0, 6, 2.4).fill({ color: 0x000000, alpha: 0.18 });
  g.rect(-1.2, -27, 2.4, 27).fill(C.wood).stroke({ width: 0.5, color: C.woodDark });
  g.poly([-2, -24, 9, -24, 12.5, -21.2, 9, -18.4, -2, -18.4]).fill(C.woodLight).stroke({ width: 0.7, color: C.woodDark });
  g.poly([2, -16.4, -9, -16.4, -12.5, -13.6, -9, -10.8, 2, -10.8]).fill(C.woodLight).stroke({ width: 0.7, color: C.woodDark });
  for (const [a, b, y] of [[0, 8, -21.2], [-9, -1, -13.6]] as const) g.moveTo(a, y).lineTo(b, y).stroke({ width: 0.9, color: 0x4a3020, alpha: 0.55 });
  g.poly([-1.6, -27, 0, -29, 1.6, -27]).fill(C.woodDark);
  return bake(r, g, 3);
}

/** The king's banner at a bridge: a blue gonfalon, swallow-tailed, his gold crown on it. */
function royalBanner(r: Renderer): Tex {
  const g = new Graphics();
  g.ellipse(0, 0, 4, 1.6).fill({ color: 0x000000, alpha: 0.2 });
  g.rect(-0.9, -40, 1.8, 40).fill(C.woodDark);
  g.circle(0, -41, 1.7).fill(GOLD);
  g.moveTo(-0.5, -37).lineTo(11.5, -37).stroke({ width: 1.1, color: C.woodDark });
  g.poly([0.9, -37, 11, -37, 11, -19, 8.5, -21.5, 6, -19, 6, -21.5, 3.5, -19, 0.9, -21.5]).fill(ROYAL_BLUE).stroke({ width: 0.6, color: ROYAL_BLUE_DARK });
  g.poly([3.6, -27.5, 3.6, -31, 4.8, -29.4, 6, -31.6, 7.2, -29.4, 8.4, -31, 8.4, -27.5]).fill(GOLD);
  return bake(r, g, 3);
}

function chicken(r: Renderer): Tex {
  const g = new Graphics();
  g.ellipse(0, 0, 3, 1.2).fill({ color: 0x000000, alpha: 0.2 });
  g.ellipse(0, -3, 3.2, 2.4).fill(0xf6f1e6);
  g.circle(2.6, -5, 1.4).fill(0xf6f1e6);
  g.circle(2.9, -6.4, 0.8).fill(0xc0392b);
  g.poly([3.8, -5, 5, -4.6, 3.8, -4.2]).fill(0xe0a030);
  return bake(r, g, 3);
}

export interface Textures {
  terrain: Record<Terrain, Tex[]>;
  terrainWinter: Record<Terrain, Tex[]>;
  /** sandy strip along the edge of a land tile that meets the water: by edge (+x, +y, -x, -y), summer and winter */
  banks: Tex[];
  banksWinter: Tex[];
  buildings: Record<Season, Record<BuildingType, BuildingTex>>;
  /** other looks of a building, keyed "<type>:<variant>" (a home's second look, the chapel's bell, the church's glass, the pasture in winter) */
  variants: Record<string, BuildingTex>;
  scaffold: Record<string, Tex>;
  trees: { summer: Tex[]; winter: Tex[] };
  rocks: { summer: Tex[]; winter: Tex[] };
  villagers: Record<string, Tex>;
  chicken: Tex;
  /** the people who come with events, and the boats of the port */
  visitors: { rider: Tex; cart: Tex; pilgrim: Tex; traveller: Tex; boat: Tex };
  /** what stands along the royal road: poplars (bare in winter), the king's milestones, a wayside cross, a signpost, banners at the bridges */
  roadMarks: { poplar: Tex; poplarWinter: Tex; milestone: Tex; cross: Tex; signpost: Tex; banner: Tex };
  /** by tier: 0 (fenced, empty) to 4 (12 graves) */
  cemetery: Tex[];
  ruins: Record<string, Tex>;
  /** white pennant on a pole, tinted with the overlord's colour */
  banner: Tex;
  /** what stands on the village square, depending on the season and the hamlet's life */
  props: { maypole: Tex; table: Tex; stall: Tex };
  /** the village square, by rank and season */
  squares: Record<Rank, Record<Season, BuildingTex>>;
  /** a bridge building, from its bank (origin = that tile's top corner) across to the other: baked once for each way and length */
  bridge: (stone: boolean, span: { dx: number; dy: number; len: number }, winter: boolean) => Tex;
  puff: Tex;
  flake: Tex;
  drop: Tex;
}

const TYPES = Object.keys(BUILDINGS) as BuildingType[];
/** The forest's mix: mostly broad-leaved trees and pines, some birches and bushes. */
const TREE_KINDS = ['leafy', 'leafy', 'pine', 'birch', 'leafy', 'pine', 'bush', 'leafy', 'birch', 'pine'] as const;

export function createTextures(r: Renderer): Textures {
  const forSeason = (season: Season, base?: Record<BuildingType, BuildingTex>) =>
    Object.fromEntries(TYPES.map((t) => [t, base && t !== 'field' && t !== 'square' ? base[t] : building(r, t, season)])) as Record<BuildingType, BuildingTex>;
  const spring = forSeason(0);
  const buildings = { 0: spring, 1: forSeason(1, spring), 2: forSeason(2, spring), 3: forSeason(3, spring) } as Textures['buildings'];
  const villagers: Record<string, Tex> = {};
  for (const sex of ['f', 'm'] as const) for (const [job, color] of Object.entries(JOB_COLORS) as [Job | 'idle', number][]) villagers[`${sex}:${job}`] = villager(r, sex, job, color);
  for (const role of Object.keys(NOTABLE_LOOKS) as Exclude<Role, 'chief'>[]) villagers[`role:${role}`] = notable(r, role);
  // the burghers, in two liveries
  for (const sex of ['f', 'm'] as const) { villagers[sex + ':burgher0'] = burgher(r, sex, 0x8e2f3a, 0x3a1f24); villagers[sex + ':burgher1'] = burgher(r, sex, 0x2f4f8e, 0x6b1f1f); }
  const sizes = new Set(TYPES.map((t) => BUILDINGS[t].size.join('x')));
  const bridges = new Map<string, Tex>();
  const bridge = (stone: boolean, { dx, dy, len }: { dx: number; dy: number; len: number }, winter: boolean) => {
    const key = [stone, dx, dy, len, winter].join(':');
    let t = bridges.get(key);
    if (!t) { const g = new Graphics(); drawBridge(g, { x: 0.5, y: 0.5 }, { x: 0.5 + dx * len, y: 0.5 + dy * len }, winter, stone); t = bake(r, g); bridges.set(key, t); }
    return t;
  };
  return {
    bridge,
    terrain: terrainSet(r, false),
    terrainWinter: terrainSet(r, true),
    banks: [0, 1, 2, 3].map((k) => bank(r, k, false)),
    banksWinter: [0, 1, 2, 3].map((k) => bank(r, k, true)),
    buildings,
    scaffold: Object.fromEntries([...sizes].map((k) => { const [w, h] = k.split('x').map(Number); return [k, scaffold(r, w, h)]; })),
    trees: {
      summer: TREE_KINDS.map((kind, k) => tree(r, kind, false, 100 + k)),
      winter: TREE_KINDS.map((kind, k) => tree(r, kind, true, 100 + k)),
    },
    rocks: { summer: [0, 1, 2].map((k) => rock(r, false, 200 + k)), winter: [0, 1, 2].map((k) => rock(r, true, 200 + k)) },
    villagers,
    chicken: chicken(r),
    visitors: { rider: rider(r), cart: cart(r), pilgrim: pilgrim(r), traveller: traveller(r), boat: boat(r) },
    roadMarks: { poplar: poplar(r, false), poplarWinter: poplar(r, true), milestone: milestone(r), cross: wayCross(r), signpost: signpost(r), banner: royalBanner(r) },
    cemetery: [0, 1, 2, 3, 4].map((tier) => { const g = new Graphics(); cemetery(g, tier); return bake(r, g); }),
    ruins: Object.fromEntries([...sizes].map((k) => { const [w, h] = k.split('x').map(Number); return [k, ruins(r, w, h)]; })),
    banner: bake(r, new Graphics().moveTo(0, 0).lineTo(0, -40).stroke({ width: 2, color: 0x3b2a1a }).poly([0, -40, 20, -35, 0, -28]).fill(0xffffff)),
    props: { maypole: maypole(r), table: feastTable(r), stall: stall(r) },
    variants: Object.fromEntries(Object.keys(SVGS).filter((n) => n.includes('-')).map((n) => {
      const g = new Graphics().svg(SVGS[n]);
      return [n.replace('-', ':'), { ...bake(r, g), chimney: ART_POINTS[n]?.chimney ?? null, fire: null }];
    })),
    squares: Object.fromEntries(RANKS.map((rank) => [rank, Object.fromEntries(([0, 1, 2, 3] as Season[]).map((s) => [s, squareTex(r, rank, s)]))])) as Textures['squares'],
    puff: bake(r, new Graphics().circle(0, 0, 6).fill(0xffffff)),
    flake: bake(r, new Graphics().circle(0, 0, 1.6).fill(0xffffff)),
    drop: bake(r, new Graphics().moveTo(0, 0).lineTo(-1.5, 9).stroke({ width: 1.2, color: 0xcfe3f2 })),
  };
}
