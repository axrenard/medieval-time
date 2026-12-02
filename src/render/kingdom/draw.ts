// The kingdom map, drawn like an old parchment map: inked coast, rivers and roads, little hills, mountains and trees,
// each town by its trade (ships at the port, walls at the fort, a headframe at the mine, blue towers at the capital).
// Static layers only (rebuilt when the season or the names change); the moving things are in view.ts.
import { Container, Graphics, Text } from 'pixi.js';
import type { Season } from '../../sim/calendar';
import { createRng, type Rng } from '../../sim/rng';
import type { TownKind } from '../../sim/types';
import type { Geography, KPoint } from './geography';

export const K = {
  parchment: 0xeadcb5, parchmentDeep: 0xd8c393, stain: 0xc4a874, burn: 0x7a5a32,
  ink: 0x4f3b26, inkSoft: 0x7a6248,
  sea: 0x9dbdb6, seaDeep: 0x7fa3a0, river: 0x6e9fb6, riverLight: 0x9cc3d3,
  road: 0x8a6a45, frontier: 0xa8322a,
  roof: 0x4a6fa5, roofDark: 0x3a5683, wall: 0xc9bfae, wallDark: 0x9c9384, plaster: 0xeadfc6,
  gold: 0xd9a53a, banner: 0x3a5aa0, red: 0xa8322a,
  snow: 0xf4f6f8,
};
const SERIF = 'Georgia, "Times New Roman", serif';

/** What the map writes: our town, the towns, the sites (a name for an absorbed or founded village, null for free land). */
export interface MapNames { home: string; foreign: string; sea: string; title: string; towns: Record<TownKind, string>; sites: (string | null)[];
  /** the hanse's far towns and the kingdom by the sea of the second, once known (M5) */
  hanse: { island: string; foreign: string; realm: string } | null }

const flat = (pts: KPoint[]) => pts.flatMap((p) => [p.x, p.y]);
const line = (g: Graphics, pts: KPoint[]) => { g.moveTo(pts[0].x, pts[0].y); for (const p of pts.slice(1)) g.lineTo(p.x, p.y); return g; };

/** A dashed line along a polyline (offset: how far along the pattern starts, for moving dashes). */
export function dashed(g: Graphics, pts: KPoint[], dash: number, gap: number, offset = 0): Graphics {
  let pos = -offset % (dash + gap);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.y - a.y);
    for (let d = 0; d < l;) {
      const into = ((pos % (dash + gap)) + dash + gap) % (dash + gap);
      const on = into < dash, left = (on ? dash : dash + gap) - into, step = Math.min(left, l - d);
      if (on) g.moveTo(a.x + ((b.x - a.x) * d) / l, a.y + ((b.y - a.y) * d) / l).lineTo(a.x + ((b.x - a.x) * (d + step)) / l, a.y + ((b.y - a.y) * (d + step)) / l);
      d += step; pos += step;
    }
  }
  return g;
}

export function label(text: string, size: number, o: { italic?: boolean; bold?: boolean; color?: number; spacing?: number } = {}): Text {
  const t = new Text({
    text,
    style: {
      fontFamily: SERIF, fontSize: size, fill: o.color ?? K.ink, fontStyle: o.italic ? 'italic' : 'normal', fontWeight: o.bold ? 'bold' : 'normal',
      letterSpacing: o.spacing ?? 0, stroke: { color: K.parchment, width: Math.max(3, size / 6), join: 'round' },
    },
  });
  t.anchor.set(0.5);
  t.resolution = 2;
  return t;
}

// ---- the land ----

function parchment(g: Geography, rng: Rng, season: Season): Graphics {
  const p = new Graphics().rect(0, 0, g.w, g.h).fill(K.parchment);
  for (let i = 0; i < 70; i++) p.ellipse(rng.next() * g.w, rng.next() * g.h, 40 + rng.next() * 180, 30 + rng.next() * 120).fill({ color: K.stain, alpha: 0.05 + rng.next() * 0.05 });
  // the green of the land, faint as watercolour, and white in winter
  const tint = [0x9fbf6a, 0x8fb35a, 0xc2a35a, 0xf4f6f8][season];
  p.rect(0, 0, g.w, g.h).fill({ color: tint, alpha: season === 3 ? 0.45 : 0.12 });
  // burnt edges, then a double frame
  for (let i = 0; i < 14; i++) p.rect(i * 5, i * 5, g.w - i * 10, g.h - i * 10).stroke({ width: 6, color: K.burn, alpha: 0.05 * (14 - i) / 4 });
  p.rect(28, 28, g.w - 56, g.h - 56).stroke({ width: 3, color: K.ink, alpha: 0.7 }).rect(38, 38, g.w - 76, g.h - 76).stroke({ width: 1.5, color: K.ink, alpha: 0.6 });
  return p;
}

function sea(g: Geography): Graphics {
  const s = new Graphics().poly(flat(g.sea)).fill(K.sea);
  // deeper water away from the shore, and the coast inked with a few echo lines (old maps)
  const sd = { x: g.sea.at(-1)!.x - g.coast[0].x, y: g.sea.at(-1)!.y - g.coast[0].y }, l = Math.hypot(sd.x, sd.y);
  const off = (k: number) => g.coast.map((p) => ({ x: p.x + (sd.x / l) * k, y: p.y + (sd.y / l) * k }));
  s.poly(flat([...off(160), g.sea.at(-2)!, g.sea.at(-1)!])).fill({ color: K.seaDeep, alpha: 0.6 });
  for (const [k, a] of [[14, 0.45], [30, 0.3], [50, 0.18]] as const) line(s, off(k)).stroke({ width: 2, color: K.ink, alpha: a });
  line(s, g.coast).stroke({ width: 3.5, color: K.ink, alpha: 0.85, join: 'round' });
  return s;
}

function river(g: Geography): Graphics {
  const r = new Graphics();
  for (let i = 1; i < g.river.length; i++) {
    const t = i / g.river.length, a = g.river[i - 1], b = g.river[i];
    r.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width: 16 + 18 * t, color: K.ink, alpha: 0.75, cap: 'round' });
  }
  for (let i = 1; i < g.river.length; i++) {
    const t = i / g.river.length, a = g.river[i - 1], b = g.river[i];
    r.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width: 12 + 18 * t, color: K.river, cap: 'round' });
  }
  return r;
}

function roads(g: Geography): Graphics {
  const r = new Graphics();
  for (const way of Object.values(g.roads)) dashed(r, way, 18, 12).stroke({ width: 5, color: K.road, cap: 'round' });
  dashed(r, g.frontier, 4, 14).stroke({ width: 7, color: K.frontier, alpha: 0.85, cap: 'round' });
  return r;
}

function hill(gr: Graphics, p: KPoint, s: number) {
  gr.moveTo(p.x - 40 * s, p.y).quadraticCurveTo(p.x, p.y - 46 * s, p.x + 40 * s, p.y).stroke({ width: 3, color: K.ink, alpha: 0.7 });
  for (let k = 0; k < 4; k++) gr.moveTo(p.x + (6 + k * 7) * s, p.y - (22 - k * 5) * s).lineTo(p.x + (2 + k * 7) * s, p.y - (14 - k * 4) * s).stroke({ width: 1.5, color: K.ink, alpha: 0.5 });
}

function mountain(gr: Graphics, p: KPoint, s: number, snowy: boolean) {
  const top = { x: p.x + 4 * s, y: p.y - 92 * s };
  gr.poly([p.x - 62 * s, p.y, top.x, top.y, p.x + 66 * s, p.y]).fill({ color: K.parchmentDeep });
  gr.poly([top.x, top.y, p.x + 66 * s, p.y, p.x + 10 * s, p.y]).fill({ color: K.stain, alpha: 0.7 });
  if (snowy) gr.poly([top.x, top.y, top.x - 22 * s, top.y + 32 * s, top.x - 6 * s, top.y + 26 * s, top.x + 6 * s, top.y + 36 * s, top.x + 24 * s, top.y + 30 * s]).fill(K.snow);
  gr.poly([p.x - 62 * s, p.y, top.x, top.y, p.x + 66 * s, p.y], false).stroke({ width: 3, color: K.ink, alpha: 0.85, join: 'round' });
  for (let k = 0; k < 6; k++) gr.moveTo(top.x + (8 + k * 9) * s, top.y + (16 + k * 13) * s).lineTo(top.x + (2 + k * 8) * s, top.y + (26 + k * 13) * s).stroke({ width: 1.5, color: K.ink, alpha: 0.45 });
}

const LEAVES: Record<Season, number[]> = { 0: [0x6c9a4a, 0x82ad55], 1: [0x557f3a, 0x6a9446], 2: [0xc0802f, 0xa8642a, 0x8a8a3a], 3: [0x6f7f6a, 0x5e6e5a] };

function forest(gr: Graphics, p: KPoint, rng: Rng, season: Season) {
  const n = 4 + rng.int(0, 4);
  const trees = Array.from({ length: n }, () => ({ x: p.x + (rng.next() - 0.5) * 70, y: p.y + (rng.next() - 0.5) * 40 })).sort((a, b) => a.y - b.y);
  for (const t of trees) {
    const r = 11 + rng.next() * 5, c = rng.pick(LEAVES[season]);
    gr.moveTo(t.x, t.y).lineTo(t.x, t.y - r).stroke({ width: 3, color: K.ink, alpha: 0.8 });
    gr.circle(t.x, t.y - r - r * 0.7, r).fill(c).stroke({ width: 2, color: K.ink, alpha: 0.8 });
    if (season === 3) gr.ellipse(t.x - 2, t.y - r - r * 1.25, r * 0.7, r * 0.35).fill(K.snow);
  }
}

// ---- the towns ----

function house(gr: Graphics, x: number, y: number, s: number, roof = K.roof) {
  gr.rect(x - 9 * s, y - 12 * s, 18 * s, 12 * s).fill(K.plaster).stroke({ width: 1.5, color: K.ink });
  gr.poly([x - 11 * s, y - 12 * s, x, y - 24 * s, x + 11 * s, y - 12 * s]).fill(roof).stroke({ width: 1.5, color: K.ink, join: 'round' });
}
function tower(gr: Graphics, x: number, y: number, w: number, h: number, cone: boolean, roof = K.roof) {
  gr.rect(x - w / 2, y - h, w, h).fill(K.wall).stroke({ width: 2, color: K.ink });
  gr.rect(x - w / 2, y - h, w * 0.35, h).fill({ color: K.wallDark, alpha: 0.4 });
  if (cone) gr.poly([x - w / 2 - 3, y - h, x, y - h - w * 1.3, x + w / 2 + 3, y - h]).fill(roof).stroke({ width: 2, color: K.ink, join: 'round' });
  else for (let k = 0; k < 3; k++) gr.rect(x - w / 2 + (k * w) / 2.5, y - h - 6, w / 5, 6).fill(K.wall).stroke({ width: 1.5, color: K.ink });
}
/** A pennant on a pole (its cloth is animated in view.ts: here only the pole). */
function pole(gr: Graphics, x: number, y: number, h: number) { gr.moveTo(x, y).lineTo(x, y - h).stroke({ width: 2.5, color: K.ink }); }
export function ship(gr: Graphics, x: number, y: number, s: number) {
  gr.poly([x - 22 * s, y - 6 * s, x + 22 * s, y - 6 * s, x + 15 * s, y + 4 * s, x - 15 * s, y + 4 * s]).fill(0x8b5a2b).stroke({ width: 1.5, color: K.ink });
  gr.moveTo(x, y - 6 * s).lineTo(x, y - 40 * s).stroke({ width: 2, color: K.ink });
  gr.poly([x + 1 * s, y - 38 * s, x + 18 * s, y - 14 * s, x + 1 * s, y - 12 * s]).fill(K.plaster).stroke({ width: 1.5, color: K.ink });
}

/** Where each town's banners fly (for view.ts), relative to its point. */
export const FLAGS: Record<TownKind | 'home', { x: number; y: number; color: number }[]> = {
  home: [{ x: 2, y: -118, color: K.banner }],
  capital: [{ x: 0, y: -168, color: K.gold }, { x: -46, y: -118, color: K.banner }, { x: 46, y: -118, color: K.banner }],
  fort: [{ x: 0, y: -112, color: K.red }],
  port: [{ x: 30, y: -66, color: K.banner }],
  mine: [{ x: -20, y: -76, color: K.gold }],
};
/** Where smoke rises from each town (relative). */
export const CHIMNEYS: Record<TownKind | 'home', KPoint[]> = {
  home: [{ x: -30, y: -40 }, { x: 34, y: -34 }], capital: [{ x: -70, y: -40 }, { x: 72, y: -36 }], fort: [{ x: 20, y: -40 }],
  port: [{ x: -26, y: -34 }], mine: [{ x: 34, y: -40 }, { x: 44, y: -30 }],
};

function drawTown(gr: Graphics, kind: TownKind | 'home', p: KPoint) {
  const { x, y } = p;
  // a pale ground under the town
  gr.ellipse(x, y - 10, kind === 'capital' ? 120 : 92, kind === 'capital' ? 46 : 36).fill({ color: K.parchmentDeep, alpha: 0.85 }).stroke({ width: 1.5, color: K.ink, alpha: 0.35 });
  if (kind === 'home' || kind === 'capital') {
    const big = kind === 'capital' ? 1.3 : 1;
    gr.ellipse(x, y - 14, 84 * big, 32 * big).stroke({ width: 5, color: K.wallDark }).stroke({ width: 1.5, color: K.ink });
    for (const [dx, dy] of [[-58, -20], [62, -10], [-40, 6], [44, 10], [0, 14], [-70, 0], [72, -24]] as const) house(gr, x + dx * big, y + dy * big, 1.1);
    if (kind === 'capital') {
      gr.rect(x - 52, y - 80, 104, 56).fill(K.wall).stroke({ width: 2, color: K.ink });
      tower(gr, x - 46, y - 28, 22, 70, true); tower(gr, x + 46, y - 28, 22, 70, true); tower(gr, x, y - 36, 30, 96, true);
      gr.rect(x - 9, y - 42, 18, 18).fill(K.ink);
    } else {
      tower(gr, x - 18, y - 22, 18, 54, true); tower(gr, x + 26, y - 18, 16, 44, true);
      // the church and its spire
      gr.rect(x - 2, y - 46, 20, 26).fill(K.plaster).stroke({ width: 2, color: K.ink });
      gr.poly([x - 4, y - 46, x + 8, y - 92, x + 20, y - 46]).fill(K.roofDark).stroke({ width: 2, color: K.ink, join: 'round' });
      gr.circle(x + 8, y - 34, 4).fill(K.gold).stroke({ width: 1, color: K.ink });
    }
  } else if (kind === 'fort') {
    gr.rect(x - 60, y - 64, 120, 54).fill(K.wall).stroke({ width: 3, color: K.ink });
    for (let k = 0; k < 10; k++) gr.rect(x - 60 + k * 12.4, y - 72, 7, 8).fill(K.wall).stroke({ width: 1.5, color: K.ink });
    for (const dx of [-60, 60]) tower(gr, x + dx, y - 6, 28, 76, false);
    tower(gr, x, y - 40, 34, 70, false);
    gr.rect(x - 10, y - 30, 20, 20).fill(K.ink);
  } else if (kind === 'port') {
    for (const [dx, dy, r] of [[-44, -6, K.red], [-18, 8, K.roof], [10, -10, K.red], [-56, 14, K.roof], [36, 6, K.roof]] as const) house(gr, x + dx, y + dy, 1.15, r);
    // the quay and a lighthouse
    gr.rect(x + 18, y + 10, 70, 10).fill(0x8b5a2b).stroke({ width: 1.5, color: K.ink });
    tower(gr, x + 30, y - 4, 14, 58, true, K.red);
  } else {
    // the mine: hills, a headframe with its wheel, a spoil heap, a few houses
    hill(gr, { x: x - 30, y: y - 6 }, 1.3); hill(gr, { x: x + 30, y: y - 14 }, 1);
    gr.poly([x + 20, y + 8, x + 50, y - 20, x + 80, y + 8]).fill(0x8f8676).stroke({ width: 2, color: K.ink, join: 'round' });
    gr.moveTo(x - 36, y + 4).lineTo(x - 20, y - 70).lineTo(x - 4, y + 4).stroke({ width: 3, color: K.ink });
    gr.circle(x - 20, y - 70, 12).stroke({ width: 3, color: K.ink }).moveTo(x - 32, y - 70).lineTo(x - 8, y - 70).stroke({ width: 1.5, color: K.ink });
    for (const [dx, dy] of [[10, 14], [-58, 16], [36, 18]] as const) house(gr, x + dx, y + dy, 1, 0x8f6a4a);
  }
}

/** A town of the hanse: tall gabled merchant houses, a belfry with the league's red and white banner (on its island: land in the sea);
 * its quay runs out into the water (toward the sea: sd), a cog moored at it. */
function drawHanseTown(gr: Graphics, p: KPoint, island: boolean, sd: KPoint) {
  const { x, y } = p;
  const q = { x: x + sd.x * (island ? 70 : 64), y: y + sd.y * (island ? 30 : 50) };
  gr.moveTo(x + sd.x * 20, y + sd.y * 16).lineTo(q.x, q.y).stroke({ width: 9, color: 0x6b4423, cap: 'round' }).stroke({ width: 1, color: K.ink });
  if (island) {
    gr.ellipse(x, y - 4, 150, 66).stroke({ width: 10, color: 0xffffff, alpha: 0.25 });
    gr.ellipse(x, y - 6, 140, 58).fill(K.parchment).stroke({ width: 2.5, color: K.ink });
    gr.ellipse(x + 60, y + 18, 22, 8).fill(K.parchmentDeep);
  } else gr.ellipse(x, y - 10, 92, 36).fill({ color: K.parchmentDeep, alpha: 0.85 }).stroke({ width: 1.5, color: K.ink, alpha: 0.35 });
  for (const [dx, dy, r] of [[-48, -4, K.red], [-22, 8, K.roof], [26, 6, K.red], [50, -6, K.roof], [-60, 14, K.roof]] as const) house(gr, x + dx, y + dy, 1.1, r);
  tower(gr, x + 2, y - 8, 18, 74, true, K.red);
  gr.moveTo(x + 2, y - 82).lineTo(x + 2, y - 112).stroke({ width: 2, color: K.ink });
  gr.poly([x + 2, y - 112, x + 30, y - 106, x + 2, y - 100]).fill(0xb8323a).stroke({ width: 1.2, color: K.ink });
  gr.poly([x + 2, y - 106, x + 16, y - 103, x + 2, y - 100]).fill(0xffffff);
  ship(gr, q.x + 26, q.y + 6, 0.9);
}

/** The way out to sea, from home to the port. */
const seaDir = (g: Geography): KPoint => { const x = g.towns.port.x - g.home.x, y = g.towns.port.y - g.home.y, l = Math.hypot(x, y) || 1; return { x: x / l, y: y / l }; };

function drawSite(gr: Graphics, p: KPoint, owned: boolean) {
  if (owned) {
    gr.ellipse(p.x, p.y - 4, 46, 20).fill({ color: K.parchmentDeep, alpha: 0.8 });
    house(gr, p.x - 16, p.y + 2, 0.95, 0x8f6a4a); house(gr, p.x + 14, p.y - 4, 0.95, 0x8f6a4a); house(gr, p.x, p.y + 12, 0.95, K.roof);
  } else {
    gr.circle(p.x, p.y - 6, 26).stroke({ width: 2, color: K.inkSoft, alpha: 0.7 });
    gr.moveTo(p.x - 8, p.y - 6).lineTo(p.x + 8, p.y - 6).moveTo(p.x, p.y - 14).lineTo(p.x, p.y + 2).stroke({ width: 2, color: K.inkSoft, alpha: 0.7 });
  }
}

function compass(gr: Graphics, x: number, y: number) {
  const pts: number[] = [];
  for (let k = 0; k < 16; k++) { const a = (k * Math.PI) / 8 - Math.PI / 2, r = k % 4 === 0 ? 70 : k % 2 === 0 ? 40 : 18; pts.push(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  gr.circle(x, y, 52).stroke({ width: 2, color: K.ink, alpha: 0.6 });
  gr.poly(pts).fill({ color: K.parchmentDeep }).stroke({ width: 2, color: K.ink, join: 'round' });
  gr.poly([x, y - 70, x + 9, y, x - 9, y]).fill(K.red).stroke({ width: 1.5, color: K.ink });
}

/** The still parts of the map, for a season and a set of names. */
export function drawMap(g: Geography, season: Season, names: MapNames, seed: number): Container {
  const rng = createRng((seed ^ 0x5eaf00d) >>> 0);
  const c = new Container();
  // the league's land beyond the map (under the sheet: only what lies off it shows), its edge left ragged, unknown
  if (names.hanse) {
    const ld = new Graphics().poly(flat(g.hanse.land)).fill({ color: K.parchmentDeep, alpha: 0.95 });
    dashed(ld, [...g.hanse.land.slice(g.hanse.land.length >> 1), g.hanse.land[0]], 10, 10).stroke({ width: 2, color: K.ink, alpha: 0.45 });
    c.addChild(ld);
  }
  c.addChild(parchment(g, rng, season));
  const relief = new Graphics();
  for (const p of g.hills) hill(relief, p, 1);
  c.addChild(relief, roads(g), river(g), sea(g));
  // the league's sea: the border of its kingdom down to the shore, the route of its ships from our port by the island
  if (names.hanse) {
    const lg = new Graphics();
    dashed(lg, g.hanse.route, 16, 14).stroke({ width: 4, color: 0xb8323a, alpha: 0.75, cap: 'round' });
    c.addChild(lg);
  }
  // mountains, forests, towns and sites, the farther (higher) first
  const things: { y: number; draw: (gr: Graphics) => void }[] = [
    ...g.mountains.map((p) => ({ y: p.y, draw: (gr: Graphics) => mountain(gr, p, 1, season === 3 || p.y < g.h * 0.35) })),
    ...g.forests.map((p) => { const r = createRng(Math.round(p.x * 31 + p.y)); return { y: p.y, draw: (gr: Graphics) => forest(gr, p, r, season) }; }),
    ...(Object.keys(g.towns) as TownKind[]).map((k) => ({ y: g.towns[k].y, draw: (gr: Graphics) => drawTown(gr, k, g.towns[k]) })),
    { y: g.home.y, draw: (gr: Graphics) => drawTown(gr, 'home', g.home) },
    ...g.sites.map((p, i) => ({ y: p.y, draw: (gr: Graphics) => drawSite(gr, p, names.sites[i] !== null) })),
    ...(names.hanse ? (['island', 'foreign'] as const).map((k) => ({ y: g.hanse[k].y, draw: (gr: Graphics) => drawHanseTown(gr, g.hanse[k], k === 'island', seaDir(g)) })) : []),
  ].sort((a, b) => a.y - b.y);
  const ink = new Graphics();
  for (const t of things) t.draw(ink);
  for (const f of Object.entries(FLAGS) as [TownKind | 'home', { x: number; y: number }[]][]) {
    const at = f[0] === 'home' ? g.home : g.towns[f[0]];
    for (const p of f[1]) pole(ink, at.x + p.x, at.y + p.y + 26, 26);
  }
  compass(ink, g.w - 170, g.h - 190);
  c.addChild(ink);

  // the names
  const put = (t: Text, x: number, y: number, rot = 0) => { t.position.set(x, y); t.rotation = rot; c.addChild(t); };
  put(label(names.home, 40, { bold: true }), g.home.x, g.home.y + 46);
  for (const k of Object.keys(g.towns) as TownKind[]) put(label(names.towns[k], k === 'capital' ? 38 : 32, { bold: k === 'capital' }), g.towns[k].x, g.towns[k].y + (k === 'capital' ? 58 : 44));
  g.sites.forEach((p, i) => { const n = names.sites[i]; if (n) put(label(n, 34, { italic: true }), p.x, p.y + 38); });
  if (names.hanse) {
    for (const k of ['island', 'foreign'] as const) put(label(names.hanse[k], 30, { italic: true, color: 0x8a2a2a }), g.hanse[k].x, g.hanse[k].y + 44);
    // the kingdom by the sea, inland behind its harbour
    // its kingdom, under its name, out of the map
    put(label(names.hanse.realm, 28, { italic: true, color: K.frontier, spacing: 6 }), g.hanse.foreign.x, g.hanse.foreign.y + 82);
  }
  // the realm beyond the frontier, along it, on its far side
  const f = g.frontier, mid = f[f.length >> 1], a = Math.atan2(f.at(-1)!.y - f[0].y, f.at(-1)!.x - f[0].x);
  const out = { x: mid.x - g.home.x, y: mid.y - g.home.y }, ol = Math.hypot(out.x, out.y);
  const fx = mid.x + (out.x / ol) * 70, fy = mid.y + (out.y / ol) * 70;
  const rot = Math.abs(a) > Math.PI / 2 ? a + Math.PI : a;
  if (fx > 120 && fy > 120 && fx < g.w - 120 && fy < g.h - 120) put(label(names.foreign, 34, { italic: true, color: K.frontier, spacing: 6 }), fx, fy, rot);
  // the sea's name, out on the water
  const sd = { x: g.towns.port.x - g.home.x, y: g.towns.port.y - g.home.y }, sl = Math.hypot(sd.x, sd.y);
  const sx = Math.min(g.w - 160, Math.max(160, g.towns.port.x + (sd.x / sl) * 420)), sy = Math.min(g.h - 120, Math.max(120, g.towns.port.y + (sd.y / sl) * 380));
  put(label(names.sea, 30, { italic: true, color: 0x3e6a70, spacing: 8 }), sx, sy);
  // the title, in a cartouche
  const title = label(names.title, 34, { bold: true });
  const cart = new Graphics().roundRect(70, 64, title.width + 80, 64, 10).fill(K.parchment).stroke({ width: 3, color: K.ink });
  cart.roundRect(78, 72, title.width + 64, 48, 6).stroke({ width: 1.5, color: K.ink, alpha: 0.6 });
  c.addChild(cart);
  put(title, 110 + title.width / 2, 96);
  return c;
}

