import { Container, Graphics, type Sprite } from 'pixi.js';
import { idx, OWNER_COMMON, OWNER_HAMLET, T } from '../sim/map';
import type { GameState } from '../sim/types';
import { tileToScreen } from './iso';
import { C } from './palette';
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
  return mix(0xdde9cf, 0xfff2d2, (n + 1) / 2);
}
const isWet = (t: number) => t === T.water || t === T.ford;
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
  /** trodden earth on the villagers' daily ways, by tile */
  private paths = new Map<number, Sprite>();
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
  }

  /** Dashed line with boundary stones around the hamlet's land. */
  drawBorder(): void {
    const { map } = this.state;
    const g = this.border.clear();
    const own = (x: number, y: number) => x >= 0 && y >= 0 && x < map.size && y < map.size && map.owner[idx(map, x, y)] === OWNER_HAMLET;
    let n = 0;
    const stones: { x: number; y: number }[] = [];
    const fence: [{ x: number; y: number }, { x: number; y: number }][] = [];
    for (let y = 0; y < map.size; y++)
      for (let x = 0; x < map.size; x++) {
        if (!own(x, y)) continue;
        const top = tileToScreen(x, y), right = tileToScreen(x + 1, y), bottom = tileToScreen(x + 1, y + 1), left = tileToScreen(x, y + 1);
        const edges: [boolean, typeof top, typeof top][] = [
          [!own(x + 1, y), right, bottom], [!own(x, y + 1), left, bottom], [!own(x - 1, y), top, left], [!own(x, y - 1), top, right],
        ];
        for (const [open, a, b] of edges) {
          if (!open) continue;
          const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
          g.moveTo(a.x + (m.x - a.x) * 0.15, a.y + (m.y - a.y) * 0.15).lineTo(m.x - (m.x - a.x) * 0.15, m.y - (m.y - a.y) * 0.15);
          if (n++ % 5 === 0) stones.push(a);
          fence.push([a, b]);
        }
      }
    g.stroke({ width: 2.4, color: 0x6b4a2b, alpha: 0.85 });
    if (this.state.flags.wall) {
      // the stone wall: a grey band with crenels all along the border
      for (const [a, b] of fence) {
        g.poly([a.x, a.y, b.x, b.y, b.x, b.y - 12, a.x, a.y - 12]).fill(0xb3ac9c).stroke({ width: 0.8, color: 0x5a554b });
        for (const k of [0.1, 0.45, 0.8]) {
          const x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k, dx = (b.x - a.x) * 0.15, dy = (b.y - a.y) * 0.15;
          g.poly([x, y - 12, x + dx, y + dy - 12, x + dx, y + dy - 16, x, y - 16]).fill(0xd9d3c4).stroke({ width: 0.6, color: 0x5a554b });
        }
      }
    } else if (this.state.flags.palisade) {
      // the palisade: pointed stakes all along the border
      for (const [a, b] of fence) for (const k of [0.17, 0.5, 0.83]) {
        const x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k;
        g.rect(x - 1.3, y - 12, 2.6, 12).fill(C.wood);
        g.poly([x - 1.3, y - 12, x, y - 15, x + 1.3, y - 12]).fill(C.woodLight);
      }
      g.moveTo(0, 0);
      for (const [a, b] of fence) g.moveTo(a.x, a.y - 7).lineTo(b.x, b.y - 7);
      g.stroke({ width: 1.2, color: C.woodDark, alpha: 0.9 });
    } else for (const p of stones) g.circle(p.x, p.y - 2, 2.6).fill(C.stoneLight).stroke({ width: 1, color: C.stoneDark });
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
  }

  /** Ground textures from the terrain (season, or land changed: a patch made fertile). */
  redrawGround(): void {
    const set = this.winter ? this.tex.terrainWinter : this.tex.terrain;
    for (const t of this.tiles) t.s.texture = set[this.state.map.terrain[t.i]][t.v].texture;
    for (const b of this.banks) b.s.texture = (this.winter ? this.tex.banksWinter : this.tex.banks)[b.edge].texture;
  }

  /**
   * The villagers' daily ways wear the grass into paths: the more ways cross a tile, the plainer the earth.
   * counts: tile index -> number of daily ways through it (from the walkers).
   */
  setPaths(counts: Map<number, number>): void {
    const { map } = this.state;
    const per = map.size / CHUNK;
    for (const [i, s] of this.paths) if (!counts.has(i)) { s.destroy(); this.paths.delete(i); }
    for (const [i, n] of counts) {
      const t = map.terrain[i];
      if (t !== T.grass && t !== T.forest && t !== T.fertile) continue;
      let s = this.paths.get(i);
      if (!s) {
        const x = i % map.size, y = Math.floor(i / map.size);
        s = sprite(this.tex.path);
        const p = tileToScreen(x, y);
        s.position.set(p.x, p.y);
        this.chunks[Math.floor(y / CHUNK) * per + Math.floor(x / CHUNK)].c.addChild(s);
        this.paths.set(i, s);
      }
      s.alpha = Math.min(0.85, 0.25 + n * 0.15) * (this.winter ? 0.6 : 1);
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
