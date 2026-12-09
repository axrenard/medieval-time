import type { Container, Sprite } from 'pixi.js';
import { BUILDINGS } from '../content/buildings';
import { ageYears, dayOf } from '../sim/calendar';
import { rectOf } from '../sim/grid';
import { ADULT_AGE } from '../sim/jobs';
import { isWalkableTerrain } from '../sim/map';
import { findPath } from '../sim/path';
import type { Building, GameState, Point, Villager } from '../sim/types';
import { tileToScreen } from './iso';
import { depthOf } from './objects';
import { layerOfHome } from '../sim/layers';
import { alongWay, partyPhase, ringSpot, TURNS, watchFestival } from './party';
import { sprite, type Tex, type Textures } from './textures';

/** The clothes a villager wears: the story's people their own, the burghers and notables a rich coat, the others their trade's colour. */
export function lookOf(state: GameState, v: Villager, looks: Record<string, Tex>, home: Building | undefined): string {
  const child = ageYears(v.birthDay, dayOf(state.tick)) < ADULT_AGE;
  return v.role && looks[`role:${v.role}`] ? `role:${v.role}`
    : !child && home && ['burgher', 'notable'].includes(layerOfHome(state, home.type)) ? `${v.sex}:burgher${v.id % 2}` : `${v.sex}:${v.job ?? 'idle'}`;
}

/** Changing zIndex re-sorts the whole object layer: only do it when the rounded depth changes. */
function setDepth(s: Sprite, x: number, y: number) {
  const z = Math.round(depthOf(x, y) * 4) / 4 + 0.01;
  if (s.zIndex !== z) s.zIndex = z;
}

interface Wanderer { x: number; y: number; tx: number; ty: number; wait: number }
interface Walker extends Wanderer {
  id: number; s: Sprite; texKey: string; path: Point[] | null; pathKey: string;
  anchor: Point; radius: number; phase: number; child: boolean; homeless: boolean; sick: boolean;
  /** where it was last seen (or would come out: its door), whence it goes to a feast */
  last: Point;
}

// Schedule as fractions of the day: go to work, work, come back; hidden at home at night.
const GO = [0.05, 0.2], BACK = [0.6, 0.75];
const WANDER_SPEED = 1.1; // tiles per second

function centerOf(b: Building): Point {
  const r = rectOf(b);
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

/**
 * Where the k-th worker of a building stands, so that a crew never piles up on one spot: spread inside a field,
 * around the two sides that face the viewer for the others (then a little further out).
 */
export function workSpot(b: Building, k: number): Point {
  const r = rectOf(b);
  if (BUILDINGS[b.type].walkable) {
    const n = r.w * r.h, i = n % 2 ? (k * 4) % n : k % n;
    return { x: r.x + 0.5 + (i % r.w), y: r.y + 0.5 + Math.floor(i / r.w) };
  }
  const left = Array.from({ length: r.w }, (_, i) => ({ x: r.x + i + 0.5, y: r.y + r.h + 0.35 }));
  const right = Array.from({ length: r.h }, (_, i) => ({ x: r.x + r.w + 0.35, y: r.y + i + 0.5 }));
  const ring: Point[] = [];
  for (let i = 0; i < Math.max(left.length, right.length); i++) ring.push(...(left[i] ? [left[i]] : []), ...(right[i] ? [right[i]] : []));
  ring.push({ x: r.x + r.w + 0.35, y: r.y + r.h + 0.35 });
  const p = ring[k % ring.length], lap = Math.floor(k / ring.length) * 0.3;
  return { x: p.x + lap, y: p.y + lap };
}

/** What stands on a tile one cannot walk through: 0 if nothing, else the same number for the same building. */
type Blocked = (x: number, y: number) => number;

/**
 * Every tile a straight segment crosses is free (grid traversal, exact).
 * Starting inside a building, the first tiles may be taken (walking out of it), but none once outside.
 */
function lineClear(a: Point, b: Point, blocked: Blocked): boolean {
  const home = blocked(Math.floor(a.x), Math.floor(a.y));
  let leaving = home !== 0;
  let x = Math.floor(a.x), y = Math.floor(a.y);
  const ex = Math.floor(b.x), ey = Math.floor(b.y), dx = b.x - a.x, dy = b.y - a.y;
  const sx = Math.sign(dx), sy = Math.sign(dy);
  const tdx = dx ? Math.abs(1 / dx) : Infinity, tdy = dy ? Math.abs(1 / dy) : Infinity;
  let tx = dx ? (sx > 0 ? x + 1 - a.x : a.x - x) * tdx : Infinity;
  let ty = dy ? (sy > 0 ? y + 1 - a.y : a.y - y) * tdy : Infinity;
  for (let n = 0; n < 64; n++) {
    const here = blocked(x, y);
    if (!here) leaving = false;
    else if (!leaving || here !== home) return false;
    if (x === ex && y === ey) return !leaving;
    if (tx < ty) { x += sx; tx += tdx; } else { y += sy; ty += tdy; }
  }
  return false;
}

/** A spot to stroll to near the anchor, along a straight line that crosses no building (null: stay put a while). */
export function wanderTarget(from: Point, anchor: Point, radius: number, rnd: () => number, blocked: Blocked): Point | null {
  for (let tries = 0; tries < 6; tries++) {
    const to = { x: anchor.x + (rnd() - 0.5) * 2 * radius, y: anchor.y + (rnd() - 0.5) * 2 * radius };
    if (lineClear(from, to, blocked)) return to;
  }
  return null;
}

function stepWander(w: Wanderer, anchor: Point, radius: number, dtS: number, rnd: () => number, blocked: Blocked) {
  if (w.wait > 0) { w.wait -= dtS; return; }
  const dx = w.tx - w.x, dy = w.ty - w.y, d = Math.hypot(dx, dy);
  if (d < 0.05) {
    const to = wanderTarget(w, anchor, radius, rnd, blocked);
    if (to) { w.tx = to.x; w.ty = to.y; }
    w.wait = 0.5 + rnd() * 2.5;
    return;
  }
  const k = Math.min(1, (WANDER_SPEED * dtS) / d);
  w.x += dx * k;
  w.y += dy * k;
}

/** Villagers and chickens moving around the hamlet (purely visual). */
export class Walkers {
  private items = new Map<number, Walker>();
  private chickens: (Wanderer & { s: Sprite })[] = [];
  private paths = new Map<string, Point[] | null>();
  private seed = 1;
  /** Tiles under a building one cannot walk through (the square and fields are open ground). */
  private blocked: Blocked = () => 0;
  private rnd = () => ((this.seed = (this.seed * 16807) % 2147483647) / 2147483647);
  private occ: Int32Array | null = null;
  /** a festival chosen, its window still open */
  private armed = false;
  /** the feast on the square: when it began (in days), its middle, each one's way there and place in the ring */
  private party: { start: number; centre: Point; adults: number; children: number; ways: Map<number, { k: number; way: Point[] }> } | null = null;

  constructor(private layer: Container, private tex: Textures) {}

  /** Match sprites and routes to villagers' homes and jobs. Call each new day and after building changes. */
  sync(state: GameState, occ: Int32Array): void {
    const byId = new Map(state.buildings.map((b) => [b.id, b]));
    const council = state.buildings.find((b) => b.type === 'council')!;
    const square = state.buildings.find((b) => b.type === 'square') ?? council;
    const chapel = state.buildings.find((b) => b.type === 'chapel' && b.built);
    const port = state.buildings.find((b) => b.type === 'port' && b.built && !b.ruined);
    const site = state.buildings.find((b) => !b.built && !b.ruined);
    const day = dayOf(state.tick);
    this.paths.clear();
    this.occ = occ;
    const size = state.map.size;
    const solid = new Int32Array(size * size);
    for (let i = 0; i < occ.length; i++) {
      const b = occ[i] >= 0 ? byId.get(occ[i]) : undefined;
      if (b && !BUILDINGS[b.type].walkable) solid[i] = b.id + 1;
    }
    this.blocked = (x, y) => (x < 0 || y < 0 || x >= size || y >= size ? -1 : solid[y * size + x]);
    const seen = new Set<number>();
    // each worker's place in the crew of its building (by id, so it stays put from day to day)
    const crew = new Map<number, number>(), crews = new Map<number, number>();
    for (const v of [...state.villagers].sort((a, b) => a.id - b.id)) {
      const at = v.job === 'builder' ? site?.id : v.work ?? undefined;
      if (at === undefined) continue;
      crew.set(v.id, crews.get(at) ?? 0);
      crews.set(at, (crews.get(at) ?? 0) + 1);
    }
    for (const v of state.villagers) {
      if (v.role === 'chief') continue; // the chief holds council: not drawn on the map
      seen.add(v.id);
      const home = v.home === null ? undefined : byId.get(v.home);
      const child = ageYears(v.birthDay, day) < ADULT_AGE;
      const target = v.job === 'builder' ? site : v.work === null ? undefined : byId.get(v.work);
      // the story's people and the burghers wear their own clothes (whatever their trade); the others, their trade's colour
      const texKey = lookOf(state, v, this.tex.villagers, home);
      let w = this.items.get(v.id);
      if (!w) {
        const start = home ? centerOf(home) : centerOf(council);
        const s = sprite(this.tex.villagers[texKey]);
        this.layer.addChild(s);
        w = { id: v.id, s, texKey, path: null, pathKey: '', anchor: start, radius: 2, phase: (v.id % 7) * 0.006,
          child, homeless: !home, sick: v.sick, x: start.x, y: start.y, tx: start.x, ty: start.y, wait: this.rnd() * 2, last: start };
        this.items.set(v.id, w);
      }
      if (w.texKey !== texKey) {
        const t = this.tex.villagers[texKey];
        w.s.texture = t.texture;
        w.s.pivot.set(t.pivot.x, t.pivot.y); // each look has its own feet point
        w.texKey = texKey;
      }
      w.child = child;
      w.homeless = !home;
      w.s.scale.set((w.s.scale.x < 0 ? -1 : 1) * (child ? 0.72 : 1), child ? 0.72 : 1);
      // the priest by his chapel, the merchant by the port once it is built
      w.anchor = child && home ? centerOf(home) : v.role === 'priest' && chapel ? centerOf(chapel) : v.role === 'merchant' && port ? centerOf(port) : centerOf(square);
      w.radius = child ? 1.6 : 3;
      // the worker walks to the tile of its own spot (in front of the building), never through the building;
      // if that tile is taken (water, another building), to the nearest side and stays there
      const spot = target ? workSpot(target, crew.get(v.id) ?? 0) : null;
      const sx = spot ? Math.floor(spot.x) : 0, sy = spot ? Math.floor(spot.y) : 0, si = sy * size + sx;
      const open = !!target && BUILDINGS[target.type].walkable;
      const spotFree = !!spot && !open && sx >= 0 && sy >= 0 && sx < size && sy < size && occ[si] === -1 && isWalkableTerrain(state.map.terrain[si]);
      const goal = spotFree ? { x: sx, y: sy, w: 1, h: 1 } : target ? rectOf(target) : null;
      const route = home && target && !v.sick ? `${home.id}>${spotFree ? `${sx},${sy}` : target.id}` : '';
      const pathKey = route && `${route}#${crew.get(v.id) ?? 0}`;
      if (pathKey !== w.pathKey) {
        if (!this.paths.has(route)) this.paths.set(route, route ? findPath(state, occ, rectOf(home!), goal!) : null);
        const path = this.paths.get(route);
        // tile centres, then the worker's own spot
        w.path = path ? [...path.map((q) => ({ x: q.x + 0.5, y: q.y + 0.5 })), ...(open || spotFree ? [spot!] : [])] : null;
        w.pathKey = pathKey;
      }
      w.sick = v.sick;
    }
    for (const [id, w] of this.items) if (!seen.has(id)) { w.s.destroy(); this.items.delete(id); }

    if (!this.chickens.length) {
      const c = centerOf(square);
      for (let i = 0; i < 4; i++) {
        const s = sprite(this.tex.chicken);
        this.layer.addChild(s);
        this.chickens.push({ s, x: c.x + 1.5, y: c.y + 1.5, tx: c.x + 1.5, ty: c.y + 1.5, wait: i });
      }
    }
  }

  /** The villagers' daily ways (home to work), in tile coordinates. */
  ways(): Point[][] {
    return [...this.items.values()].flatMap((w) => (w.path ? [w.path] : []));
  }

  /** A festival is held: everyone leaves what they are doing for the square, by the ways, to dance in a ring. */
  private startParty(state: GameState, now: number): void {
    const square = state.buildings.find((b) => b.type === 'square') ?? state.buildings.find((b) => b.type === 'council');
    if (!square || !this.occ) return;
    const goal = rectOf(square), who = [...this.items.values()].filter((w) => !w.sick).sort((a, b) => a.id - b.id);
    const adults = who.filter((w) => !w.child), children = who.filter((w) => w.child);
    const ways = new Map<number, { k: number; way: Point[] }>();
    for (const group of [adults, children]) group.forEach((w, k) => {
      const from = w.last, path = findPath(state, this.occ!, { x: Math.floor(from.x), y: Math.floor(from.y), w: 1, h: 1 }, goal);
      ways.set(w.id, { k, way: [from, ...(path ?? []).map((q) => ({ x: q.x + 0.5, y: q.y + 0.5 }))] });
    });
    this.party = { start: now, centre: centerOf(square), adults: adults.length, children: children.length, ways };
  }

  update(state: GameState, dtMs: number, dayFraction: number, night: boolean): void {
    const dtS = dtMs / 1000;
    const council = state.buildings.find((b) => b.type === 'square') ?? state.buildings.find((b) => b.type === 'council');
    // a festival held: the feast on the square, until it is over
    const now = dayOf(state.tick) + dayFraction, watch = watchFestival(this.armed, state.events.pending);
    this.armed = watch.armed;
    if (watch.start) this.startParty(state, now);
    if (this.party && partyPhase(now - this.party.start).phase === 'over') this.party = null;
    for (const w of this.items.values()) {
      if (w.sick) { w.s.visible = false; continue; }
      w.s.pivot.y = this.tex.villagers[w.texKey].pivot.y;
      const f = dayFraction - w.phase;
      let pos: Point | null = null;
      const feast = this.party?.ways.get(w.id);
      if (this.party && feast) {
        // there by the ways, round and round the middle hopping, back the same way
        const { phase, t } = partyPhase(now - this.party.start), centre = this.party.centre;
        const ring = (turn: number) => ringSpot(centre, feast.k, w.child ? this.party!.children : this.party!.adults, turn, w.child);
        pos = phase === 'go' ? alongWay([...feast.way, ring(0)], t)
          : phase === 'dance' ? ring(t * TURNS)
          : alongWay([ring(TURNS), ...[...feast.way].reverse()], t);
        w.s.visible = true;
        if (phase === 'dance') w.s.pivot.y += Math.abs(Math.sin(performance.now() / 140 + w.id)) * 3;
      } else if (w.path && w.path.length) {
        const p = f < GO[0] || f >= BACK[1] ? -1
          : f < GO[1] ? (f - GO[0]) / (GO[1] - GO[0])
          : f < BACK[0] ? 1
          : 1 - (f - BACK[0]) / (BACK[1] - BACK[0]);
        if (p < 0) { w.s.visible = false; w.last = w.path[0]; continue; }
        const at = p * (w.path.length - 1), i = Math.floor(at), t = at - i;
        const a = w.path[i], b = w.path[Math.min(i + 1, w.path.length - 1)];
        pos = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
        w.s.visible = true;
        // at work: a little bob, as if busy
        if (p === 1) w.s.pivot.y = this.tex.villagers[w.texKey].pivot.y + Math.abs(Math.sin(performance.now() / 180 + w.id)) * 1.5;
      } else {
        if (night && !w.homeless) { w.s.visible = false; w.last = { x: w.x, y: w.y }; continue; }
        stepWander(w, w.anchor, w.radius, dtS, this.rnd, this.blocked);
        pos = { x: w.x, y: w.y };
        w.s.visible = true;
      }
      if (!feast) w.last = pos;
      const sp = tileToScreen(pos.x, pos.y);
      // on the move: facing the way it goes, a little step
      const dx = sp.x - w.s.x, moving = Math.hypot(dx, sp.y - w.s.y) > 0.02;
      if (Math.abs(dx) > 0.02) w.s.scale.x = Math.sign(dx) * Math.abs(w.s.scale.x);
      if (moving && !feast) w.s.pivot.y += Math.abs(Math.sin(performance.now() / 95 + w.id)) * 1.1;
      w.s.position.set(sp.x, sp.y);
      setDepth(w.s, pos.x, pos.y);
    }
    const c = council ? centerOf(council) : { x: 0, y: 0 };
    for (const ch of this.chickens) {
      ch.s.visible = !night;
      if (night) continue;
      stepWander(ch, { x: c.x + 0.8, y: c.y + 0.8 }, 1.6, dtS * 0.6, this.rnd, this.blocked);
      const sp = tileToScreen(ch.x, ch.y);
      ch.s.position.set(sp.x, sp.y);
      setDepth(ch.s, ch.x, ch.y);
      ch.s.scale.x = ch.tx < ch.x ? -1 : 1;
    }
  }

  /** Villager id under a world point, if any. */
  pick(world: Point, radius = 12): number | null {
    let best: number | null = null, bestD = radius;
    for (const w of this.items.values()) {
      if (!w.s.visible) continue;
      const d = Math.hypot(w.s.x - world.x, w.s.y - 11 * Math.abs(w.s.scale.y) - world.y);
      if (d < bestD) { bestD = d; best = w.id; }
    }
    return best;
  }
}
