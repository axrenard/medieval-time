import { Container, Graphics, type Sprite } from 'pixi.js';
import { idx, OWNER_COMMON, T } from '../sim/map';
import type { GameState, Point } from '../sim/types';
import { tileToScreen } from './iso';
import { C } from './palette';
import { borderEdges, drawGate, drawStretch } from './fence';
import { workOf } from '../sim/build';
import { gateOf } from '../sim/trail';
import { bridgeRuns, roadLine } from './roadDecor';
import { drawBridge } from './bridge';
import { mix } from './light';
import { drawPaths, isWet, type Plate } from './paths';
import { sprite, type Textures } from './textures';

export type ViewRect = { l: number; t: number; r: number; b: number };
const CHUNK = 16;
const NEIGHBOR_TINT = 0xc9c1ae;
export const overlaps = (a: ViewRect, b: ViewRect) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

/** Broad patches over the meadow: lusher here, drier there (a slow wave, no texture of its own). */
function meadowTint(x: number, y: number): number {
  const n = (Math.sin(x * 0.23 + 1.3) + Math.sin(y * 0.19 + 0.7) + Math.sin((x + y) * 0.13) + Math.sin((x - y) * 0.17 + 2.1)) / 4;
  return mix(0xe4eed8, 0xfff6e2, (n + 1) / 2);
}
/** Neighbours across each edge of a tile, in the order of the bank textures: +x, +y, -x, -y. */
const EDGES: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];

/** Ground tiles in 16x16 chunks (hidden when off screen) plus the hamlet border. */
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
      if (inside) drawGate(piece, a, b, inside, kind);
      else drawStretch(piece, a, b, kind);
      piece.zIndex = depth;
      this.fenceLayer.addChild(piece);
      this.fencePieces.push(piece);
    }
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
    for (const [a, b] of runs) drawBridge(g, line[a], line[b], this.winter);
  }

  /** Ground textures from the terrain (season, or land changed: a patch made fertile). */
  redrawGround(): void {
    const set = this.winter ? this.tex.terrainWinter : this.tex.terrain;
    for (const t of this.tiles) t.s.texture = set[this.state.map.terrain[t.i]][t.v].texture;
    for (const b of this.banks) b.s.texture = (this.winter ? this.tex.banksWinter : this.tex.banks)[b.edge].texture;
  }

  private pathsKey = '';

  /** The villagers' ways and the village's own paths (paths.ts), drawn again only when they or the season changed. */
  setPaths(ways: Point[][], paved = false, own: Point[] = [], plates: Plate[] = []): void {
    const pts = (l: Point[]) => l.map((p) => `${p.x},${p.y}`).join(' ');
    // the map too: the trail's ends and the footbridges read the terrain and the land
    const key = `${paved}|${this.winter}|${this.state.terrainRev ?? 0}|${this.state.territoryRev}|${pts(own)}|${plates.map((q) => `${q.x},${q.y},${q.w},${q.h}`).join(' ')}|${ways.map(pts).join(';')}`;
    if (key === this.pathsKey) return;
    this.pathsKey = key;
    drawPaths(this.paths, this.state.map, ways, paved, own, this.winter, plates);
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
