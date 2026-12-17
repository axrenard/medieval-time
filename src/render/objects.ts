import { Container, Graphics, type Sprite } from 'pixi.js';
import { BUILDINGS } from '../content/buildings';
import type { Season } from '../sim/calendar';
import { idx, inBounds, neighborOwner, T } from '../sim/map';
import { createRng } from '../sim/rng';
import { buffActive } from '../sim/buffs';
import { cutOffNow } from '../sim/jobs';
import type { Building, GameState, Point } from '../sim/types';
import { tileToScreen } from './iso';
import { roadDecor, underBuilding } from './roadDecor';
import { overlaps, type ViewRect } from './terrain';
import { sprite, type Tex, type Textures } from './textures';
import { armsSprite } from './armsTexture';

const OVERLORD_COLOURS = [0x2f4f8e, 0x6a2f8e, 0x2f7a3a, 0x8e6a2f];

function boundsOf(s: Sprite, t: Tex): ViewRect {
  const l = s.x - t.pivot.x * s.scale.x, top = s.y - t.pivot.y * s.scale.y;
  return { l, t: top, r: l + t.texture.width * s.scale.x, b: top + t.texture.height * s.scale.y };
}

/** Depth for iso sorting: sum of the object's centre coordinates in tile space. */
export const depthOf = (x: number, y: number) => x + y;

/** Buildings that are flat ground: drawn under the villagers who work on them. */
const FLAT = new Set(['square', 'field', 'fertilize', 'pasture', 'bridge', 'woodbridge', 'clear1', 'clear2', 'clear3', 'clear4']);

/**
 * Another look for a building: one home in two has its door and yard on the other side (the light unchanged);
 * the chapel shows its bell once cast, the church its stained glass, the pasture its snow in winter.
 */
/** The paper mill's picture with its wheel in the water: east (''), south ('l'), north ('br'), west ('bl'). */
export function millVariant(s: GameState, b: Building): string {
  const [w, h] = BUILDINGS[b.type].size, m = s.map;
  const wet = (x: number, y: number) => inBounds(m, x, y) && (m.terrain[idx(m, x, y)] === T.water || m.terrain[idx(m, x, y)] === T.ford);
  const side = (pts: [number, number][]) => pts.some(([x, y]) => wet(x, y));
  if (side(Array.from({ length: h }, (_, k) => [b.x + w, b.y + k]))) return '';
  if (side(Array.from({ length: w }, (_, k) => [b.x + k, b.y + h]))) return 'l';
  if (side(Array.from({ length: w }, (_, k) => [b.x + k, b.y - 1]))) return 'br';
  if (side(Array.from({ length: h }, (_, k) => [b.x - 1, b.y + k]))) return 'bl';
  return '';
}

function variantOf(s: GameState, b: Building, season: Season): string {
  if (b.type === 'papermill') return millVariant(s, b);
  if ((b.type === 'hut' || b.type === 'house' || b.type === 'townhouse') && b.id % 2) return 'b';
  if (b.type === 'chapel' && s.flags.bell) return 'bell';
  if (b.type === 'church') return [s.flags.glass ? 'glass' : '', s.flags.spire ? 'spire' : ''].filter(Boolean).join('-');
  if (b.type === 'pasture' && season === 3) return 'winter';
  return '';
}

/** Trees, rocks, buildings and neighbours' decor, depth-sorted together (villagers join later). */
export class ObjectLayer {
  readonly container = new Container({ sortableChildren: true });
  private nature: { s: Sprite; kind: 'trees' | 'rocks'; v: number; bounds: ViewRect; at: number }[] = [];
  private decor: { s: Sprite; bounds: ViewRect; field: boolean }[] = [];
  /** the royal road's poplars and marks; hidden where a building now stands */
  private roadside: { s: Sprite; poplar: boolean; at: Point; hidden: boolean; bounds: ViewRect }[] = [];
  private roadsideKey = '';
  private buildings = new Map<number, { s: Sprite; key: string }>();
  readonly chimneys = new Map<number, { x: number; y: number }>();
  readonly fires = new Map<number, { x: number; y: number }>();
  private winter = false;

  constructor(private state: GameState, private tex: Textures) {
    const { map } = state;
    const rng = createRng(state.seed + 4242);
    for (let y = 0; y < map.size; y++)
      for (let x = 0; x < map.size; x++) {
        const t = map.terrain[idx(map, x, y)];
        if (t !== T.forest && t !== T.rock) continue;
        const kind = t === T.forest ? 'trees' : 'rocks';
        const list = tex[kind].summer;
        const v = rng.int(0, list.length);
        const s = sprite(list[v]);
        const jx = (rng.next() - 0.5) * 0.4, jy = (rng.next() - 0.5) * 0.4;
        const p = tileToScreen(x + 0.5 + jx, y + 0.5 + jy);
        s.position.set(p.x, p.y);
        s.zIndex = depthOf(x + 0.5 + jx, y + 0.5 + jy);
        this.container.addChild(s);
        this.nature.push({ s, kind, v, bounds: boundsOf(s, list[v]), at: idx(map, x, y) });
      }
    this.placeNeighborDecor();
    for (const d of roadDecor(map)) {
      const t = tex.roadMarks[d.kind], s = sprite(t), p = tileToScreen(d.x, d.y);
      s.position.set(p.x, p.y);
      s.zIndex = depthOf(d.x, d.y);
      this.container.addChild(s);
      this.roadside.push({ s, poplar: d.kind === 'poplar', at: { x: d.x, y: d.y }, hidden: false, bounds: boundsOf(s, t) });
    }
  }

  /** A poplar or a mark where a building now stands is gone. */
  private syncRoadside(state: GameState): void {
    const key = state.buildings.map((b) => b.id).join(',');
    if (key === this.roadsideKey) return;
    this.roadsideKey = key;
    const rects = state.buildings.map((b) => ({ x: b.x, y: b.y, w: BUILDINGS[b.type].size[0], h: BUILDINGS[b.type].size[1] }));
    for (const r of this.roadside) { r.hidden = underBuilding(r.at, rects); if (r.hidden) r.s.visible = false; }
  }

  /** A few roofs and fields on each neighbour's land, near the map edge (decor only). */
  private placeNeighborDecor() {
    const { map } = this.state;
    const c = map.size / 2;
    map.neighborDirs.forEach((dir, k) => {
      const rng = createRng(this.state.seed + 77 + k);
      let houses = 0, fields = 0;
      for (let tries = 0; tries < 400 && (houses < 9 || fields < 4); tries++) {
        const a = dir + (rng.next() - 0.5) * 0.7, d = 53 + rng.next() * 8;
        const x = Math.floor(c + Math.cos(a) * d), y = Math.floor(c + Math.sin(a) * d);
        const isField = fields < 4 && rng.chance(0.35);
        const n = isField ? 3 : 2;
        let ok = true;
        for (let dy = 0; dy < n && ok; dy++)
          for (let dx = 0; dx < n && ok; dx++) {
            const xx = x + dx, yy = y + dy;
            if (xx >= map.size || yy >= map.size) { ok = false; break; }
            const i = idx(map, xx, yy);
            ok = map.owner[i] === neighborOwner(k) && (map.terrain[i] === T.grass || map.terrain[i] === T.fertile);
          }
        if (!ok || this.decor.some((o) => Math.abs(o.s.x - tileToScreen(x, y).x) < 90 && Math.abs(o.s.y - tileToScreen(x, y).y) < 50)) continue;
        const t = this.tex.buildings[0][isField ? 'field' : 'hut'];
        const s = sprite(t);
        const p = tileToScreen(x, y);
        s.position.set(p.x, p.y);
        s.zIndex = depthOf(x + n / 2, y + n / 2);
        s.tint = 0xe2d9c6;
        this.container.addChild(s);
        this.decor.push({ s, bounds: boundsOf(s, t), field: isField });
        if (isField) fields++; else houses++;
      }
    });
  }

  /** Add, update or remove building sprites to match the state. */
  syncBuildings(state: GameState, season: Season): void {
    this.state = state;
    const seen = new Set<number>();
    for (const b of state.buildings) {
      seen.add(b.id);
      const [w, h] = BUILDINGS[b.type].size;
      const tier = Math.min(4, Math.ceil((b.graves ?? 0) / 3));
      const square = b.type === 'square' && b.built && !b.ruined;
      const look = b.built && !b.ruined ? variantOf(state, b, season) : '';
      // a bridge standing: drawn from its bank across the river
      const span = b.built && !b.ruined && b.span ? b.span : null;
      // a clearing shows its marked square, not a scaffold
      const scaffold = !b.built && BUILDINGS[b.type].placement !== 'clear';
      const key = span ? `${b.type}:${span.dx},${span.dy},${span.len}:${season === 3}` : square ? `square:${state.rank}:${season}` : b.ruined ? `ruins:${w}x${h}` : scaffold ? `scaffold:${w}x${h}` : b.type === 'cemetery' ? `cemetery:${tier}` : `${b.type}:${b.type === 'field' ? season : 0}:${look}`;
      // the square grows with the rank (earth, stones, cobbles, flagstones); some buildings have another look
      const t = span ? this.tex.bridge(b.type === 'bridge', span, season === 3) : square ? this.tex.squares[state.rank][season] : b.ruined ? this.tex.ruins[`${w}x${h}`] : scaffold ? this.tex.scaffold[`${w}x${h}`] : b.type === 'cemetery' ? this.tex.cemetery[tier]
        : (look && this.tex.variants[`${b.type}:${look}`]) || this.tex.buildings[season][b.type];
      let e = this.buildings.get(b.id);
      if (!e) {
        e = { s: sprite(t), key: '' };
        const p = tileToScreen(b.x, b.y);
        e.s.position.set(p.x, p.y);
        // flat ground (the square, fields, a pasture): under every object, so nothing on it or beside it is ever hidden
        e.s.zIndex = FLAT.has(b.type) ? -1e4 : depthOf(b.x + w / 2, b.y + h / 2);
        this.container.addChild(e.s);
        this.buildings.set(b.id, e);
      }
      if (e.key !== key) {
        e.s.texture = t.texture;
        e.s.pivot.set(t.pivot.x, t.pivot.y);
        e.key = key;
      }
      const chimney = b.built && !b.ruined && 'chimney' in t ? (t as { chimney: Point | null }).chimney : null;
      if (chimney) this.chimneys.set(b.id, { x: e.s.x + chimney.x, y: e.s.y + chimney.y });
      else this.chimneys.delete(b.id);
      const fire = square ? this.tex.squares[state.rank][season].fire : b.built ? this.tex.buildings[season][b.type].fire : null;
      if (fire) this.fires.set(b.id, { x: e.s.x + fire.x, y: e.s.y + fire.y });
      else this.fires.delete(b.id);
    }
    for (const [id, e] of this.buildings)
      if (!seen.has(id)) { e.s.destroy(); this.buildings.delete(id); this.chimneys.delete(id); this.fires.delete(id); }
    for (const d of this.decor) if (d.field) d.s.texture = this.tex.buildings[season].field.texture;
    this.syncBanner(state);
    this.syncArms(state);
    this.syncSquare(state, season);
    this.syncRoadside(state);
    this.syncCutOff(state);
  }

  /**
   * The building under a point of the world (Axel's phone review, 02/12): by its drawing, not only by the tile under the
   * finger, so that touching the roof of a tower or a church opens it; the one in front first. Flat ground (fields,
   * the square, a bridge) is left to the tile under the finger.
   */
  pickBuilding(world: Point): number | null {
    let best: number | null = null, depth = -Infinity;
    for (const b of this.state.buildings) {
      const e = this.buildings.get(b.id);
      if (!e || FLAT.has(b.type)) continue;
      const [w, h] = BUILDINGS[b.type].size;
      const left = tileToScreen(b.x, b.y + h).x, right = tileToScreen(b.x + w, b.y).x, mid = tileToScreen(b.x + w / 2, b.y + h / 2).y;
      // over the footprint's back half: the walls and the roof, up to the top of the picture
      const above = world.x >= left && world.x <= right && world.y <= mid && world.y >= e.s.y - e.s.pivot.y;
      // the footprint's front half: the ground it stands on
      const a = world.y / 16, c = world.x / 32, u = (a + c) / 2, v = (a - c) / 2;
      const on = u >= b.x && u < b.x + w && v >= b.y && v < b.y + h;
      if ((above || on) && e.s.zIndex > depth) { depth = e.s.zIndex; best = b.id; }
    }
    return best;
  }

  /** A red sign over each building nobody can walk to any more (Axel, 02/12). */
  private cutSigns = new Map<number, { g: Graphics; key: string }>();
  private syncCutOff(state: GameState): void {
    const cut = cutOffNow(state);
    for (const [id, c] of this.cutSigns) if (!cut.has(id)) { c.g.destroy(); this.cutSigns.delete(id); }
    for (const id of cut) {
      const b = state.buildings.find((x) => x.id === id), e = this.buildings.get(id);
      // placed again when the picture changes (the scaffold becomes the building)
      if (!b || !e || this.cutSigns.get(id)?.key === e.key) continue;
      this.cutSigns.get(id)?.g.destroy();
      const [w, h] = BUILDINGS[b.type].size;
      const g = new Graphics().circle(0, 0, 11).fill(0xb3261e).stroke({ width: 2, color: 0xfff3d6 })
        .roundRect(-1.6, -7, 3.2, 8.5, 1.4).fill(0xffffff).circle(0, 4.6, 1.8).fill(0xffffff);
      g.position.set(tileToScreen(b.x + w / 2, b.y + h / 2).x, e.s.y - e.s.pivot.y + 4);
      g.zIndex = 1e6;
      this.container.addChild(g);
      this.cutSigns.set(id, { g, key: e.key });
    }
  }

  private props: Sprite[] = [];
  private propsKey = '';

  /** The square changes with the hamlet's life: the maypole in spring, tables after a feast, a stall once a village. */
  private syncSquare(state: GameState, season: Season): void {
    const sq = state.buildings.find((b) => b.type === 'square' && b.built);
    const feast = buffActive(state, 'feast'), market = state.rank !== 'hamlet';
    const key = sq ? `${sq.id}:${season}:${feast}:${market}` : '';
    if (key === this.propsKey) return;
    this.propsKey = key;
    for (const p of this.props) p.destroy();
    this.props = [];
    if (!sq) return;
    const put = (t: Tex, ix: number, iy: number) => {
      const s = sprite(t);
      const p = tileToScreen(sq.x + ix, sq.y + iy);
      s.position.set(p.x, p.y);
      s.zIndex = depthOf(sq.x + ix, sq.y + iy);
      this.container.addChild(s);
      this.props.push(s);
    };
    if (season === 0) put(this.tex.props.maypole, 0.9, 0.9);
    if (feast) { put(this.tex.props.table, 3, 1.3); put(this.tex.props.table, 1.3, 3); }
    if (market) put(this.tex.props.stall, 3.2, 3.2);
  }

  private banner: Sprite | null = null;

  /** A vassal flies its overlord's colours over the council. */
  private syncBanner(state: GameState): void {
    const council = state.buildings.find((b) => b.type === 'council');
    if (state.vassalOf === null || !council) { this.banner?.destroy(); this.banner = null; return; }
    if (!this.banner) { this.banner = sprite(this.tex.banner); this.container.addChild(this.banner); }
    const p = tileToScreen(council.x + 1.7, council.y + 0.3);
    this.banner.position.set(p.x, p.y - 14);
    this.banner.zIndex = depthOf(council.x + 1.7, council.y + 0.3) + 2;
    this.banner.tint = OVERLORD_COLOURS[state.vassalOf % OVERLORD_COLOURS.length];
  }

  private armsFlag: { c: Container; arms: ReturnType<typeof armsSprite> } | null = null;

  /** The house's arms on a pole by the town hall (the picture redrawn only when the arms change). */
  private syncArms(state: GameState): void {
    const council = state.buildings.find((b) => b.type === 'council');
    if (!council || !state.arms) { this.armsFlag?.c.destroy({ children: true }); this.armsFlag = null; return; }
    if (!this.armsFlag) {
      const arms = armsSprite(16), c = new Container();
      c.addChild(new Graphics().moveTo(0, 0).lineTo(0, -46).stroke({ width: 2, color: 0x3b2a1a }).circle(0, -47, 1.8).fill(0xc9a13a), arms.sprite);
      arms.sprite.position.set(1, -44);
      this.container.addChild(c);
      this.armsFlag = { c, arms };
    }
    const at = { x: council.x + 0.15, y: council.y + 1.85 }, p = tileToScreen(at.x, at.y);
    this.armsFlag.c.position.set(p.x, p.y);
    this.armsFlag.c.zIndex = depthOf(at.x, at.y) + 2;
    this.armsFlag.arms.set(state.arms, state.rank);
  }

  /** The trees felled and the rocks broken (a clearing, Axel 02/12) leave the map. */
  clearNature(state: GameState): void {
    const gone = (n: (typeof this.nature)[number]) => state.map.terrain[n.at] !== (n.kind === 'trees' ? T.forest : T.rock);
    for (const n of this.nature) if (gone(n)) n.s.destroy();
    this.nature = this.nature.filter((n) => !n.s.destroyed);
  }

  setWinter(winter: boolean): void {
    if (winter === this.winter) return;
    this.winter = winter;
    for (const n of this.nature) n.s.texture = this.tex[n.kind][winter ? 'winter' : 'summer'][n.v].texture;
    const pop = this.tex.roadMarks[winter ? 'poplarWinter' : 'poplar'];
    for (const r of this.roadside) if (r.poplar) { r.s.texture = pop.texture; r.s.pivot.set(pop.pivot.x, pop.pivot.y); }
  }

  cull(view: ViewRect): void {
    for (const n of this.nature) n.s.visible = overlaps(view, n.bounds);
    for (const d of this.decor) d.s.visible = overlaps(view, d.bounds);
    for (const r of this.roadside) r.s.visible = !r.hidden && overlaps(view, r.bounds);
  }

  /** Small sway of the visible trees. */
  sway(timeMs: number): void {
    for (const n of this.nature)
      if (n.kind === 'trees' && n.s.visible) n.s.skew.x = Math.sin(timeMs / 1100 + n.s.x * 0.05) * 0.035;
  }
}
