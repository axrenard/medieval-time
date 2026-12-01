import { Container, Graphics, type Sprite } from 'pixi.js';
import { idx, OWNER_COMMON, OWNER_HAMLET, T } from '../sim/map';
import { isRoad } from '../sim/road';
import type { GameState, Point } from '../sim/types';
import { tileToScreen } from './iso';
import { C } from './palette';
import { borderEdges } from './fence';
import { workOf } from '../sim/build';
import { gateOf } from '../sim/trail';
import { bridgeRuns, roadLine } from './roadDecor';
import { sprite, type Textures } from './textures';

export type ViewRect = { l: number; t: number; r: number; b: number };
const CHUNK = 16;
const NEIGHBOR_TINT = 0xc9c1ae;
const overlaps = (a: ViewRect, b: ViewRect) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

const mix = (a: number, b: number, t: number) => {
  let out = 0;
  for (const s of [16, 8, 0]) out |= Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t) << s;
  return out;
};
/** Broad patches over the meadow: lusher here, drier there (a slow wave, no texture of its own). */
function meadowTint(x: number, y: number): number {
  const n = (Math.sin(x * 0.23 + 1.3) + Math.sin(y * 0.19 + 0.7) + Math.sin((x + y) * 0.13) + Math.sin((x - y) * 0.17 + 2.1)) / 4;
  return mix(0xe4eed8, 0xfff6e2, (n + 1) / 2);
}
const isWet = (t: number) => t === T.water || t === T.ford;
/** Neighbours across each edge of a tile, in the order of the bank textures: +x, +y, -x, -y. */
const EDGES: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];

/** Ground tiles in 16x16 chunks (hidden when off screen) plus the hamlet border. */
/** A log of the palisade standing at (x, y): lit on its left, in shade on its right, sharpened to a pale point. */
function log(g: Graphics, x: number, y: number, h: number, w: number): void {
  g.rect(x - w / 2, y - h, w, h).fill(C.wood);
  g.rect(x + w / 6, y - h, w / 3, h).fill({ color: C.woodDark, alpha: 0.6 });
  g.rect(x - w / 2, y - h, w / 4, h).fill({ color: C.woodLight, alpha: 0.75 });
  g.poly([x - w / 2, y - h, x, y - h - w, x + w / 2, y - h]).fill(0xc29a62).stroke({ width: 0.6, color: C.woodDark });
  g.moveTo(x - w / 2, y).lineTo(x - w / 2, y - h).moveTo(x + w / 2, y - h).lineTo(x + w / 2, y).stroke({ width: 0.6, color: C.woodDark });
}

export class TerrainLayer {
  // Own render group: walkers re-sorting the object layer must not rebuild the ground batches.
  readonly container = new Container({ isRenderGroup: true });
  readonly border = new Graphics();
  private chunks: { c: Container; bounds: ViewRect }[] = [];
  private tiles: { s: Sprite; i: number; v: number; tint: number }[] = [];
  private banks: { s: Sprite; edge: number }[] = [];
  /** trodden earth along the villagers' daily ways (drawn over the ground, under everything else) */
  readonly paths = new Graphics();
  /** the royal road: paved, with milestones, a wooden bridge over the river */
  readonly road = new Graphics();
  private water: { s: Sprite; phase: number }[] = [];
  private winter = false;

  constructor(private state: GameState, private tex: Textures) {
    const { map } = state;
    for (let cy = 0; cy < map.size; cy += CHUNK)
      for (let cx = 0; cx < map.size; cx += CHUNK) {
        const c = new Container();
        for (let y = cy; y < cy + CHUNK; y++)
          for (let x = cx; x < cx + CHUNK; x++) {
            const i = idx(map, x, y);
            const v = (x * 7 + y * 13) % 3;
            const s = sprite(tex.terrain[map.terrain[i]][v]);
            const p = tileToScreen(x, y);
            s.position.set(p.x, p.y);
            const t = map.terrain[i];
            const tint = t === T.grass || t === T.forest || t === T.fertile ? meadowTint(x, y) : 0xffffff;
            s.tint = map.owner[i] > OWNER_COMMON ? NEIGHBOR_TINT : tint;
            c.addChild(s);
            this.tiles.push({ s, i, v, tint });
            // the river's banks: a sandy strip on the land side of each edge that meets the water
            if (!isWet(t)) EDGES.forEach(([dx, dy], edge) => {
              const nx = x + dx, ny = y + dy;
              if (nx < 0 || ny < 0 || nx >= map.size || ny >= map.size || !isWet(map.terrain[idx(map, nx, ny)])) return;
              const b = sprite(tex.banks[edge]);
              b.position.set(p.x, p.y);
              c.addChild(b);
              this.banks.push({ s: b, edge });
            });
            if (map.terrain[i] === T.water) this.water.push({ s, phase: (x + y) * 0.35 });
          }
        const top = tileToScreen(cx, cy), right = tileToScreen(cx + CHUNK, cy);
        const bottom = tileToScreen(cx + CHUNK, cy + CHUNK), left = tileToScreen(cx, cy + CHUNK);
        this.chunks.push({ c, bounds: { l: left.x - 4, r: right.x + 4, t: top.y - 4, b: bottom.y + 4 } });
        this.container.addChild(c);
      }
    this.drawBorder();
    this.drawRoad();
  }

  /** Where the fence pieces go: the object layer, so that each piece is sorted with the buildings, trees and people. */
  fenceLayer: Container | null = null;
  private fencePieces: Graphics[] = [];
  private borderKey = '';

  /**
   * The border: a dashed line with boundary stones on the ground; a palisade or a stone wall standing on it.
   * Each piece of fence is drawn apart and placed at the depth of its edge, so that a piece at the back passes behind
   * what stands inside the land, and a piece at the front passes in front of it.
   */
  drawBorder(): void {
    // drawn again only when something it depends on changed: the land, the fence, the buildings standing on its edge
    // the palisade's site: its stakes go up from the gate, as the builders work
    const gate = gateOf(this.state), site = !!gate && !gate.built && !gate.ruined;
    const kind = this.state.flags.wall ? 'wall' : this.state.flags.palisade || site ? 'palisade' : null;
    const done = site ? gate.progress / workOf(gate) : 1;
    const key = `${this.state.territoryRev}|${kind}|${Math.floor(done * 40)}|${gate?.built}|${!!this.fenceLayer}|${this.state.buildings.map((b) => `${b.type}@${b.x},${b.y}`).join(';')}|${this.state.map.road?.length}`;
    if (key === this.borderKey) return;
    this.borderKey = key;
    const g = this.border.clear();
    let n = 0;
    const stones: Point[] = [];
    // each stretch, how far from the gate; the gate's own edge knows the inside of the land
    type Piece = { a: Point; b: Point; depth: number; near: number; inside?: Point };
    let fence: Piece[] = [];
    let door: Piece | null = null;
    const at = gate ? tileToScreen(gate.x + 0.5, gate.y + 0.5) : null;
    for (const e of borderEdges(this.state)) {
      const p = tileToScreen(...e.a), q = tileToScreen(...e.b);
      const m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
      g.moveTo(p.x + (m.x - p.x) * 0.15, p.y + (m.y - p.y) * 0.15).lineTo(m.x - (m.x - p.x) * 0.15, m.y - (m.y - p.y) * 0.15);
      if (n++ % 5 === 0 && !e.water) stones.push(p);
      // no wall nor palisade in the river, across the road or against a building: it stops there and goes on beyond
      if (e.gate && at) door = { a: p, b: q, depth: e.depth, near: 0, inside: at };
      else if (!e.water && !e.gap) fence.push({ a: p, b: q, depth: e.depth, near: at ? Math.hypot(m.x - at.x, (m.y - at.y) * 2) : 0 });
    }
    g.stroke({ width: 2.4, color: 0x6b4a2b, alpha: 0.85 });
    for (const piece of this.fencePieces) piece.destroy();
    this.fencePieces = [];
    if (!kind || !this.fenceLayer) {
      for (const p of stones) g.circle(p.x, p.y - 2, 2.6).fill(C.stoneLight).stroke({ width: 1, color: C.stoneDark });
      return;
    }
    // on a site, the stretches nearest the gate stand first
    if (site) fence = [...fence].sort((u, v) => u.near - v.near).slice(0, Math.floor(fence.length * done));
    if (door && gate?.built) fence.push(door);
    for (const { a, b, depth, inside } of fence) {
      const piece = new Graphics();
      if (inside) this.drawGate(piece, a, b, inside, kind);
      else if (kind === 'wall') {
        // a stretch of stone wall: its face, a coping, three merlons
        piece.poly([a.x, a.y, b.x, b.y, b.x, b.y - 12, a.x, a.y - 12]).fill(0xb3ac9c).stroke({ width: 0.8, color: 0x5a554b });
        piece.poly([a.x, a.y - 12, b.x, b.y - 12, b.x, b.y - 14, a.x, a.y - 14]).fill(0xd9d3c4);
        for (const k of [0.1, 0.45, 0.8]) {
          const x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k, dx = (b.x - a.x) * 0.15, dy = (b.y - a.y) * 0.15;
          piece.poly([x, y - 14, x + dx, y + dy - 14, x + dx, y + dy - 18, x, y - 18]).fill(0xd9d3c4).stroke({ width: 0.6, color: 0x5a554b });
        }
      } else {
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
      piece.zIndex = depth;
      this.fenceLayer.addChild(piece);
      this.fencePieces.push(piece);
    }
  }

  /** The gate where the trail comes in: two posts and a lintel, its two leaves swung open inwards; in the stone wall, two towers and an arch. */
  private drawGate(g: Graphics, a: Point, b: Point, inside: Point, kind: 'wall' | 'palisade'): void {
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

  /** The territory changed (land gained or lost): new border, new tints. */
  redrawTerritory(): void {
    for (const t of this.tiles) t.s.tint = this.state.map.owner[t.i] > OWNER_COMMON ? NEIGHBOR_TINT : t.tint;
    this.drawBorder();
  }

  setWinter(winter: boolean): void {
    if (winter === this.winter) return;
    this.winter = winter;
    this.redrawGround();
    this.drawRoad();
  }

  /**
   * The royal road, from edge to edge, one tile wide, tile by tile: stone kerbs, a paving of large sand-coloured slabs
   * with a gutter down the middle (nothing like the village's grey cobbled streets); a wooden bridge over the river.
   * Its poplars and royal marks stand in the object layer (they are sorted with the buildings and the people).
   */
  drawRoad(): void {
    const m = this.state.map, road = m.road ?? [], g = this.road.clear();
    if (road.length < 2) return;
    const w = this.winter, line = roadLine(m), runs = bridgeRuns(m);
    const pts = line.map((p) => tileToScreen(p.x, p.y));
    // the paved way stops at the banks: the bridges carry it over the river
    const dry = road.map((_, k) => !runs.some(([a, b]) => k > a && k < b));
    const along = (width: number, color: number, alpha = 1) => {
      for (let k = 0; k < pts.length; k++) {
        if (!dry[k]) continue;
        if (k === 0 || !dry[k - 1]) g.moveTo(pts[k].x, pts[k].y); else g.lineTo(pts[k].x, pts[k].y);
      }
      g.stroke({ width, color, alpha, cap: 'round', join: 'round' });
    };
    along(22, w ? 0xa7b1b8 : 0x8a8172);
    along(18, w ? 0xeef1f3 : 0xdcc8a0);
    // the slabs: a joint across the way where one tile meets the next, and half joints staggered on each side
    for (let k = 1; k < pts.length; k++) {
      if (!dry[k] || !dry[k - 1]) continue;
      const p = pts[k - 1], q = pts[k], len = Math.hypot(q.x - p.x, q.y - p.y), ux = (q.x - p.x) / len, uy = (q.y - p.y) / len;
      for (const [d, from, to] of [[0.5, -8, 8], [0.25, -8, 0], [0.75, 0, 8]]) {
        const x = p.x + ux * len * d, y = p.y + uy * len * d;
        g.moveTo(x - uy * from, y + ux * from).lineTo(x - uy * to, y + ux * to);
      }
    }
    g.stroke({ width: 1, color: w ? 0xcfd7dc : 0xb39d74, alpha: 0.85 });
    along(2, w ? 0xc0c9cf : 0x9c8862);
    for (const [a, b] of runs) this.drawBridge(g, line[a], line[b]);
  }

  /**
   * A wooden bridge lying on the ground plane from bank to bank (tile coordinates): ramps at its ends,
   * stone piers in the water, a deck of planks with its edge, posts and a rail on each side.
   */
  private drawBridge(g: Graphics, a: Point, b: Point): void {
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len, half = 0.45, nx = -uy * half, ny = ux * half;
    const H = 6;
    /** the deck's height: it rises from the banks over half a tile */
    const z = (s: number) => H * Math.max(0, Math.min(1, s / 0.6, (len - s) / 0.6));
    /** a point of the bridge: s along it (tiles), t across it (-1..1), at a height above the deck (px) */
    const at = (s: number, t: number, up = 0): [number, number] => {
      const p = tileToScreen(a.x + ux * s + nx * t, a.y + uy * s + ny * t);
      return [p.x, p.y - z(s) - up];
    };
    const steps: number[] = [];
    for (let s = 0; s < len; s += 0.25) steps.push(s);
    steps.push(len);
    const edge = (t: number, up = 0) => steps.flatMap((s) => at(s, t, up));
    const back = (t: number, up = 0) => [...steps].reverse().flatMap((s) => at(s, t, up));
    // the piers, in the water under the deck
    const n = Math.max(1, Math.round((len - 1) / 2));
    for (let k = 0; k < n; k++) {
      const s = (len * (k + 1)) / (n + 1);
      for (const t of [-0.6, 0.6]) {
        const p = tileToScreen(a.x + ux * s + nx * t, a.y + uy * s + ny * t);
        g.poly([p.x - 6, p.y + 2, p.x - 6, p.y - H, p.x + 6, p.y - H, p.x + 6, p.y + 2]).fill(C.stone).stroke({ width: 0.8, color: C.stoneDark });
        g.ellipse(p.x, p.y + 2, 6.5, 2).fill({ color: 0xffffff, alpha: 0.35 });
      }
    }
    // the edge of the deck on the side facing us, then the deck and its planks
    const front = at(len / 2, 1)[1] > at(len / 2, -1)[1] ? 1 : -1;
    g.poly([...edge(front), ...back(front, -3)]).fill(C.woodDark);
    g.poly([...edge(-1), ...back(1)]).fill(this.winter ? 0xd9d2c4 : C.wood).stroke({ width: 0.8, color: C.woodDark });
    for (let s = 0.12; s < len; s += 0.16) g.moveTo(...at(s, -1)).lineTo(...at(s, 1)).stroke({ width: 0.7, color: C.woodDark, alpha: 0.5 });
    // a lighter way down the middle, worn by the wheels
    g.poly([...steps.flatMap((s) => at(s, -0.35)), ...[...steps].reverse().flatMap((s) => at(s, 0.35))]).fill({ color: 0xffffff, alpha: this.winter ? 0.25 : 0.1 });
    // the railings: posts, and a rail along their tops
    for (const t of [-1, 1]) {
      for (let s = 0.5; s <= len - 0.45; s += 0.4) { const [x, y] = at(s, t); g.moveTo(x, y).lineTo(x, y - 6).stroke({ width: 1.3, color: C.woodDark }); }
      const rail = steps.filter((s) => s >= 0.5 && s <= len - 0.45);
      g.moveTo(...at(rail[0], t, 6));
      for (const s of rail.slice(1)) g.lineTo(...at(s, t, 6));
      g.stroke({ width: 1.4, color: C.woodDark });
    }
  }

  /** Ground textures from the terrain (season, or land changed: a patch made fertile). */
  redrawGround(): void {
    const set = this.winter ? this.tex.terrainWinter : this.tex.terrain;
    for (const t of this.tiles) t.s.texture = set[this.state.map.terrain[t.i]][t.v].texture;
    for (const b of this.banks) b.s.texture = (this.winter ? this.tex.banksWinter : this.tex.banks)[b.edge].texture;
  }

  /**
   * The villagers' daily ways wear the grass into paths: each way is a soft band of earth from home to work,
   * and where many ways meet, the bands pile up into a well-trodden track.
   * From the rank of bourg, the ways are paved: stone roads with a kerb and cobbles.
   */
  setPaths(ways: Point[][], paved = false): void {
    const g = this.paths.clear();
    if (!paved) {
      for (const way of ways) {
        if (way.length < 2) continue;
        const p0 = tileToScreen(way[0].x, way[0].y);
        g.moveTo(p0.x, p0.y);
        for (const q of way.slice(1)) { const p = tileToScreen(q.x, q.y); g.lineTo(p.x, p.y); }
        g.stroke({ width: 10, color: C.path, alpha: this.winter ? 0.18 : 0.3, cap: 'round', join: 'round' });
      }
      this.footbridges(g, ways);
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
    strokeAll(15, this.winter ? 0xb9c2c9 : C.stoneDark);
    strokeAll(12, this.winter ? 0xe6ebee : 0xc4bcae);
    // cobbles in two rows along each stretch
    for (const [p, q] of segs.values()) {
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      if (len < 1) continue;
      const ux = (q.x - p.x) / len, uy = (q.y - p.y) / len;
      for (let d = 2, k = 0; d < len; d += 4.5, k++)
        for (const side of [-2.6, 2.6]) {
          const x = p.x + ux * (d + (side > 0 ? 2.2 : 0)) - uy * side, y = p.y + uy * (d + (side > 0 ? 2.2 : 0)) + ux * side;
          g.ellipse(x, y, 1.9, 1.1).fill(this.winter ? 0xd5dee6 : (k + (side > 0 ? 1 : 0)) % 3 ? C.stone : C.stoneLight);
        }
    }
    this.footbridges(g, ways);
  }

  /**
   * Where a way crosses the river off the royal road (whose bridge carries it over, drawn above the ways):
   * a small humped footbridge from bank to bank, with a rail on each side; the barge passes under it.
   */
  private footbridges(g: Graphics, ways: Point[][]): void {
    const m = this.state.map;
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
    for (const [a, b] of crossings.values()) this.footbridge(g, a, b);
  }

  /** A small wooden footbridge from a to b (tile coordinates, on the banks): a humped deck of planks, posts and rails. */
  private footbridge(g: Graphics, a0: Point, b0: Point): void {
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
    const w = this.winter;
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

  cull(view: ViewRect): void {
    for (const ch of this.chunks) ch.c.visible = overlaps(view, ch.bounds);
  }

  animateWater(timeMs: number): void {
    if (this.winter) return;
    for (const w of this.water) {
      const k = 0.92 + 0.08 * Math.sin(timeMs / 700 + w.phase);
      const c = Math.round(255 * k);
      w.s.tint = (c << 16) | (c << 8) | 255;
    }
  }
}
