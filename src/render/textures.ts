import { Graphics, Sprite, type Renderer, type Texture } from 'pixi.js';
import { BUILDINGS } from '../content/buildings';
import type { Season } from '../sim/calendar';
import { T, type Terrain } from '../sim/map';
import { createRng } from '../sim/rng';
import { RANKS, type BuildingType, type Job, type Point, type Rank } from '../sim/types';
import { C } from './palette';
import churchSvg from './art/church.svg?raw';
import chapelSvg from './art/chapel.svg?raw';
import councilSvg from './art/council.svg?raw';
import houseSvg from './art/house.svg?raw';
import hutSvg from './art/hut.svg?raw';
import townhouseSvg from './art/townhouse.svg?raw';
import woodcutterSvg from './art/woodcutter.svg?raw';
import hunterSvg from './art/hunter.svg?raw';
import workshopSvg from './art/workshop.svg?raw';
import storehouseSvg from './art/storehouse.svg?raw';
import weaverSvg from './art/weaver.svg?raw';
import brewerySvg from './art/brewery.svg?raw';
import bakerySvg from './art/bakery.svg?raw';
import artPoints from './art/points.json';

/** Buildings drawn apart (scripts/art/*.mjs) as isometric SVG pictures. */
const ART: Partial<Record<BuildingType, string>> = { council: councilSvg, hut: hutSvg, house: houseSvg, townhouse: townhouseSvg, chapel: chapelSvg, church: churchSvg,
  woodcutter: woodcutterSvg, hunter: hunterSvg, workshop: workshopSvg, storehouse: storehouseSvg, weaver: weaverSvg, brewery: brewerySvg, bakery: bakerySvg };
/** Where their chimneys' tops are (the town hall's is printed by scripts/art/council.mjs). */
const ART_POINTS: Partial<Record<BuildingType, { chimney?: Point }>> = { ...artPoints, council: { chimney: { x: 29.8, y: -21.3 } } };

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
    const flag = rank === 'city';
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
  const art = ART[type];
  if (art) {
    g.svg(art);
    chimney = ART_POINTS[type]?.chimney ?? null;
  } else switch (type) {
    case 'quarry': {
      diamond(g, w, h, C.stoneDark);
      for (const [ix, iy, s] of [[0.6, 0.7, 7], [1.3, 0.6, 6], [1, 1.3, 8], [1.6, 1.4, 5]] as const) {
        const [x, y] = P(ix, iy);
        g.poly([x - s, y, x, y - s * 0.9, x + s, y, x, y + s * 0.5]).fill(C.stone).stroke({ width: 0.8, color: C.stoneDark });
      }
      const [x, y] = P(0.2, 0.2);
      g.moveTo(x, y).lineTo(x + 3, y - 34).lineTo(x + 26, y - 26).stroke({ width: 2, color: C.woodDark });
      g.moveTo(x + 24, y - 26).lineTo(x + 24, y - 12).stroke({ width: 1, color: 0x333333 });
      break;
    }
    case 'well': {
      const [x, y] = P(0.5, 0.5);
      g.ellipse(x, y + 2, 10, 5).fill(C.stoneDark);
      g.rect(x - 10, y - 6, 20, 8).fill(C.stone);
      g.ellipse(x, y - 6, 10, 5).fill(C.stoneLight);
      g.ellipse(x, y - 6, 7, 3.3).fill(0x2b4a66);
      g.moveTo(x - 9, y - 4).lineTo(x - 9, y - 24).moveTo(x + 9, y - 4).lineTo(x + 9, y - 24).stroke({ width: 2, color: C.woodDark });
      g.poly([x - 13, y - 22, x, y - 32, x + 13, y - 22]).fill(C.slate);
      break;
    }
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
    case 'pasture': {
      // a fenced meadow with a few sheep
      diamond(g, w, h, season === 3 ? C.snowShade : C.grassLight, 0.9);
      const [A, B, Cc, D] = [P(0.1, 0.1), P(w - 0.1, 0.1), P(w - 0.1, h - 0.1), P(0.1, h - 0.1)];
      const rail = { width: 1.4, color: C.woodDark };
      for (const [a, b] of [[A, B], [B, Cc], [Cc, D], [D, A]] as const) {
        g.moveTo(a[0], a[1] - 6).lineTo(b[0], b[1] - 6).stroke(rail);
        for (let k = 0; k <= 4; k++) { const x = a[0] + (b[0] - a[0]) * k / 4, y = a[1] + (b[1] - a[1]) * k / 4; g.moveTo(x, y).lineTo(x, y - 8).stroke(rail); }
      }
      for (const [ix, iy] of [[0.9, 1.1], [1.8, 1.0], [1.3, 1.9], [2.2, 2.1]] as const) {
        const [x, y] = P(ix, iy);
        g.ellipse(x, y + 1, 6, 2.5).fill({ color: 0x000000, alpha: 0.15 });
        g.ellipse(x, y - 4, 6, 4.2).fill(0xf2ecdc).stroke({ width: 0.8, color: 0x8a7e66 });
        g.circle(x + 5.5, y - 5.5, 2.2).fill(0x3a3430);
      }
      break;
    }
    case 'mine': {
      // a gallery mouth in the rock, propped with beams, a cart of ore
      diamond(g, w, h, C.rockGround);
      const [x, y] = P(w * 0.45, h * 0.45);
      g.poly([x - 18, y + 4, x - 12, y - 20, x + 12, y - 22, x + 18, y + 4]).fill(C.stoneDark);
      g.poly([x - 8, y + 2, x - 8, y - 12, x + 8, y - 12, x + 8, y + 2]).fill(0x1d1a18);
      g.moveTo(x - 9, y + 2).lineTo(x - 9, y - 13).lineTo(x + 9, y - 13).lineTo(x + 9, y + 2).stroke({ width: 2.2, color: C.wood });
      const [cx, cy] = P(w * 0.85, h * 0.9);
      g.rect(cx - 7, cy - 8, 14, 7).fill(C.woodDark);
      g.circle(cx - 4, cy - 0.5, 2).fill(0x333333);
      g.circle(cx + 4, cy - 0.5, 2).fill(0x333333);
      g.poly([cx - 6, cy - 8, cx - 2, cy - 12, cx + 3, cy - 11, cx + 6, cy - 8]).fill(0x6f7a84);
      break;
    }
    case 'forge': {
      chimney = house(g, w, h, { ...slate, inset: 0.3, wallH: 17, roofH: 16, chimney: true });
      // anvil and a glowing hearth
      const [x, y] = P(w * 0.95, h * 0.6);
      g.ellipse(x, y, 7, 3).fill({ color: 0x000000, alpha: 0.2 });
      g.rect(x - 2, y - 7, 4, 7).fill(0x3a3d42);
      g.poly([x - 8, y - 11, x + 8, y - 11, x + 5, y - 7, x - 5, y - 7]).fill(0x4a4f55);
      const [hx, hy] = P(w * 0.6, h * 0.98);
      g.ellipse(hx, hy - 3, 5, 2.5).fill(C.fire);
      g.ellipse(hx, hy - 3, 2.5, 1.2).fill(C.fireCore);
      break;
    }
    case 'mill': {
      // a windmill: a round stone tower and four sails
      const [x, y] = P(w / 2, h / 2);
      g.ellipse(x, y + 2, 16, 8).fill({ color: 0x000000, alpha: 0.18 });
      g.poly([x - 13, y, x - 9, y - 40, x + 9, y - 40, x + 13, y]).fill(C.stoneLight).stroke({ width: 1, color: C.stoneDark });
      g.poly([x + 2, y, x + 3, y - 40, x + 9, y - 40, x + 13, y]).fill(C.stone);
      g.poly([x - 11, y - 40, x, y - 54, x + 11, y - 40]).fill(C.thatch).stroke({ width: 0.8, color: C.thatchDark });
      g.rect(x - 3, y - 12, 6, 12).fill(C.woodDark);
      const hub = { x: x, y: y - 42 };
      for (const a of [0.6, 2.17, 3.74, 5.31]) {
        const ex = hub.x + Math.cos(a) * 26, ey = hub.y + Math.sin(a) * 26;
        const nx = -Math.sin(a) * 4, ny = Math.cos(a) * 4;
        g.moveTo(hub.x, hub.y).lineTo(ex, ey).stroke({ width: 1.6, color: C.woodDark });
        g.poly([hub.x + (ex - hub.x) * 0.3, hub.y + (ey - hub.y) * 0.3, ex, ey, ex + nx, ey + ny, hub.x + (ex - hub.x) * 0.3 + nx, hub.y + (ey - hub.y) * 0.3 + ny])
          .fill({ color: 0xf1ead6, alpha: 0.9 }).stroke({ width: 0.6, color: C.woodDark });
      }
      g.circle(hub.x, hub.y, 2.4).fill(C.woodDark);
      break;
    }
    case 'stonecutter': {
      // an open lodge on posts, blocks of dressed stone stacked in front
      diamond(g, w, h, C.rockGround);
      house(g, w, h, { ...thatched, inset: 0.45, wallH: 14, roofH: 14, wall: C.woodLight, wallDark: C.wood, timber: false, door: false, window: false, chimney: false });
      for (const [ix, iy] of [[w * 0.3, h * 0.92], [w * 0.55, h * 0.95], [w * 0.42, h * 0.8]] as const) {
        const [x, y] = P(ix, iy);
        g.poly([x - 6, y - 3, x, y - 6, x + 6, y - 3, x, y]).fill(0xd9d3c4);
        g.poly([x - 6, y - 3, x, y, x, y + 4, x - 6, y + 1]).fill(0xb3ac9c);
        g.poly([x + 6, y - 3, x, y, x, y + 4, x + 6, y + 1]).fill(0x958e7f);
      }
      break;
    }
    case 'guild': {
      // a stone hall with a tall roof and the guilds' banner
      house(g, w, h, { ...slate, inset: 0.2, wallH: 26, roofH: 22, roof: 0x3f6fa0, roofDark: 0x2f5682, roofLight: 0x5a86b4 });
      const [x, y] = P(w * 0.5, h * 0.5);
      g.moveTo(x, y - 48).lineTo(x, y - 66).stroke({ width: 1.6, color: C.woodDark });
      g.poly([x, y - 66, x + 12, y - 63, x + 12, y - 55, x, y - 58]).fill(0xc9a227);
      break;
    }
    case 'wall': break; // drawn along the border (terrain.ts)
    case 'cemetery': cemetery(g, 0); break;
    case 'fertilize': cropRows(g, 3); break; // only seen for an instant: the site turns into fertile land
    case 'tower': {
      const [x, y] = P(0.5, 0.5);
      g.ellipse(x, y, 10, 5).fill({ color: 0x000000, alpha: 0.18 });
      for (const dx of [-7, 7]) g.moveTo(x + dx, y).lineTo(x + dx * 0.6, y - 40).stroke({ width: 2.5, color: C.woodDark });
      g.moveTo(x - 7, y - 12).lineTo(x + 4, y - 26).moveTo(x + 7, y - 12).lineTo(x - 4, y - 26).stroke({ width: 1.5, color: C.wood });
      g.rect(x - 9, y - 50, 18, 11).fill(C.woodLight).stroke({ width: 1, color: C.woodDark });
      g.poly([x - 11, y - 50, x, y - 64, x + 11, y - 50]).fill(C.thatchDark);
      g.moveTo(x, y - 64).lineTo(x, y - 74).stroke({ width: 1.5, color: C.woodDark });
      g.poly([x, y - 74, x + 9, y - 71, x, y - 68]).fill(0x8e2f2f);
      break;
    }
    case 'pillory': {
      const [x, y] = P(0.5, 0.5);
      g.ellipse(x, y, 7, 3.5).fill({ color: 0x000000, alpha: 0.15 });
      g.rect(x - 1.8, y - 26, 3.6, 26).fill(C.woodDark);
      g.roundRect(x - 11, y - 24, 22, 6, 1.5).fill(C.wood).stroke({ width: 1, color: C.woodDark });
      for (const dx of [-6, 0, 6]) g.circle(x + dx, y - 21, dx ? 1.3 : 1.8).fill(0x2b2118);
      break;
    }
    case 'gallows': {
      const [x, y] = P(0.5, 0.5);
      g.ellipse(x, y, 9, 4).fill({ color: 0x000000, alpha: 0.15 });
      g.moveTo(x - 7, y).lineTo(x - 7, y - 40).lineTo(x + 9, y - 40).stroke({ width: 3, color: C.woodDark });
      g.moveTo(x - 7, y - 30).lineTo(x + 1, y - 40).stroke({ width: 2, color: C.woodDark });
      g.moveTo(x + 7, y - 40).lineTo(x + 7, y - 30).stroke({ width: 1, color: 0x8a7a5a });
      g.circle(x + 7, y - 28.5, 2).stroke({ width: 1, color: 0x8a7a5a });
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
};

function villager(r: Renderer, sex: 'f' | 'm', color: number): Tex {
  const g = new Graphics();
  g.ellipse(0, 0, 4.5, 2).fill({ color: 0x000000, alpha: 0.2 });
  if (sex === 'f') g.poly([-4.2, 0, 4.2, 0, 2.6, -10, -2.6, -10]).fill(color);
  else {
    g.rect(-2.8, -4, 2, 4).fill(0x4a3a2a).rect(0.8, -4, 2, 4).fill(0x4a3a2a);
    g.roundRect(-3.4, -11, 6.8, 8, 2).fill(color);
  }
  g.circle(0, -13.5, 2.8).fill(C.skin);
  if (sex === 'f') g.poly([-3.2, -13, 0, -17.5, 3.2, -13, 2.6, -11, -2.6, -11]).fill(0xefe6d4);
  else g.poly([-2.9, -14, 0, -17, 2.9, -14]).fill(0x5a3b22);
  return bake(r, g, 3);
}

/** The priest: a long black cassock, a white collar, a tonsure. */
/** A burgher: a long coat of rich cloth, a gilt belt, a chaperon hood with its tail. */
function burgher(r: Renderer, sex: 'f' | 'm', coat: number, hood: number): Tex {
  const g = new Graphics();
  g.ellipse(0, 0, 4.5, 2).fill({ color: 0x000000, alpha: 0.2 });
  g.poly(sex === 'f' ? [-4.6, 0, 4.6, 0, 2.8, -10.5, -2.8, -10.5] : [-3.8, 0, 3.8, 0, 3.2, -11, -3.2, -11]).fill(coat);
  g.poly([-3.2, -2.2, 3.2, -2.2, 3.3, -1, -3.3, -1]).fill({ color: 0x000000, alpha: 0.18 });
  g.rect(-3, -6.6, 6, 1.1).fill(0xc9a227);
  g.circle(0, -13.5, 2.8).fill(C.skin);
  if (sex === 'f') g.poly([-3.4, -12.6, -2.6, -16.8, 2.6, -16.8, 3.4, -12.6, 2.2, -12, -2.2, -12]).fill(0xf4efe2);
  else { g.poly([-3.4, -13, -2.4, -17.4, 2.8, -17.4, 3.6, -13.4, 1.8, -12.2, -2, -12.2]).fill(hood); g.poly([2.6, -16.6, 6.5, -14, 6, -12.8, 2.6, -15]).fill(hood); }
  return bake(r, g, 3);
}

function priest(r: Renderer): Tex {
  const g = new Graphics();
  g.ellipse(0, 0, 4.5, 2).fill({ color: 0x000000, alpha: 0.2 });
  g.poly([-4, 0, 4, 0, 3, -11, -3, -11]).fill(0x1f1c1e);
  g.rect(-2.4, -11.4, 4.8, 1.4).fill(0xf4f1ea);
  g.circle(0, -13.5, 2.8).fill(C.skin);
  g.poly([-2.9, -14.2, -2.2, -15.8, 2.2, -15.8, 2.9, -14.2]).fill(0x8a8a86);
  g.moveTo(0, -9).lineTo(0, -5).moveTo(-1.4, -7.8).lineTo(1.4, -7.8).stroke({ width: 0.9, color: 0xd4b04a });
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
  scaffold: Record<string, Tex>;
  trees: { summer: Tex[]; winter: Tex[] };
  rocks: { summer: Tex[]; winter: Tex[] };
  villagers: Record<string, Tex>;
  chicken: Tex;
  /** by tier: 0 (fenced, empty) to 4 (12 graves) */
  cemetery: Tex[];
  ruins: Record<string, Tex>;
  /** white pennant on a pole, tinted with the overlord's colour */
  banner: Tex;
  /** what stands on the village square, depending on the season and the hamlet's life */
  props: { maypole: Tex; table: Tex; stall: Tex };
  /** the village square, by rank and season */
  squares: Record<Rank, Record<Season, BuildingTex>>;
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
  for (const sex of ['f', 'm'] as const) for (const [job, color] of Object.entries(JOB_COLORS)) villagers[`${sex}:${job}`] = villager(r, sex, color);
  villagers['m:priest'] = priest(r);
  // the burghers, in two liveries
  for (const sex of ['f', 'm'] as const) { villagers[sex + ':burgher0'] = burgher(r, sex, 0x8e2f3a, 0x3a1f24); villagers[sex + ':burgher1'] = burgher(r, sex, 0x2f4f8e, 0x6b1f1f); }
  const sizes = new Set(TYPES.map((t) => BUILDINGS[t].size.join('x')));
  return {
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
    cemetery: [0, 1, 2, 3, 4].map((tier) => { const g = new Graphics(); cemetery(g, tier); return bake(r, g); }),
    ruins: Object.fromEntries([...sizes].map((k) => { const [w, h] = k.split('x').map(Number); return [k, ruins(r, w, h)]; })),
    banner: bake(r, new Graphics().moveTo(0, 0).lineTo(0, -40).stroke({ width: 2, color: 0x3b2a1a }).poly([0, -40, 20, -35, 0, -28]).fill(0xffffff)),
    props: { maypole: maypole(r), table: feastTable(r), stall: stall(r) },
    squares: Object.fromEntries(RANKS.map((rank) => [rank, Object.fromEntries(([0, 1, 2, 3] as Season[]).map((s) => [s, squareTex(r, rank, s)]))])) as Textures['squares'],
    puff: bake(r, new Graphics().circle(0, 0, 6).fill(0xffffff)),
    flake: bake(r, new Graphics().circle(0, 0, 1.6).fill(0xffffff)),
    drop: bake(r, new Graphics().moveTo(0, 0).lineTo(-1.5, 9).stroke({ width: 1.2, color: 0xcfe3f2 })),
  };
}
