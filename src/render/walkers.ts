import type { Container, Sprite } from 'pixi.js';
import { BUILDINGS } from '../content/buildings';
import { ageYears, dayOf } from '../sim/calendar';
import { rectOf } from '../sim/grid';
import { ADULT_AGE } from '../sim/jobs';
import { findPath } from '../sim/path';
import type { Building, GameState, Point } from '../sim/types';
import { tileToScreen } from './iso';
import { depthOf } from './objects';
import { sprite, type Textures } from './textures';

/** Changing zIndex re-sorts the whole object layer: only do it when the rounded depth changes. */
function setDepth(s: Sprite, x: number, y: number) {
  const z = Math.round(depthOf(x, y) * 4) / 4 + 0.01;
  if (s.zIndex !== z) s.zIndex = z;
}

interface Wanderer { x: number; y: number; tx: number; ty: number; wait: number }
interface Walker extends Wanderer {
  id: number; s: Sprite; texKey: string; path: Point[] | null; pathKey: string;
  anchor: Point; radius: number; phase: number; child: boolean; homeless: boolean; sick: boolean;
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

function stepWander(w: Wanderer, anchor: Point, radius: number, dtS: number, rnd: () => number) {
  if (w.wait > 0) { w.wait -= dtS; return; }
  const dx = w.tx - w.x, dy = w.ty - w.y, d = Math.hypot(dx, dy);
  if (d < 0.05) {
    w.tx = anchor.x + (rnd() - 0.5) * 2 * radius;
    w.ty = anchor.y + (rnd() - 0.5) * 2 * radius;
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
  private rnd = () => ((this.seed = (this.seed * 16807) % 2147483647) / 2147483647);

  constructor(private layer: Container, private tex: Textures) {}

  /** Match sprites and routes to villagers' homes and jobs. Call each new day and after building changes. */
  sync(state: GameState, occ: Int32Array): void {
    const byId = new Map(state.buildings.map((b) => [b.id, b]));
    const council = state.buildings.find((b) => b.type === 'council')!;
    const square = state.buildings.find((b) => b.type === 'square') ?? council;
    const site = state.buildings.find((b) => !b.built && !b.ruined);
    const day = dayOf(state.tick);
    this.paths.clear();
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
      const texKey = `${v.sex}:${v.job ?? 'idle'}`;
      let w = this.items.get(v.id);
      if (!w) {
        const start = home ? centerOf(home) : centerOf(council);
        const s = sprite(this.tex.villagers[texKey]);
        this.layer.addChild(s);
        w = { id: v.id, s, texKey, path: null, pathKey: '', anchor: start, radius: 2, phase: (v.id % 7) * 0.006,
          child, homeless: !home, sick: v.sick, x: start.x, y: start.y, tx: start.x, ty: start.y, wait: this.rnd() * 2 };
        this.items.set(v.id, w);
      }
      if (w.texKey !== texKey) { w.s.texture = this.tex.villagers[texKey].texture; w.texKey = texKey; }
      w.child = child;
      w.homeless = !home;
      w.s.scale.set(child ? 0.72 : 1);
      w.anchor = child && home ? centerOf(home) : centerOf(square);
      w.radius = child ? 1.6 : 3;
      const route = home && target && !v.sick ? `${home.id}>${target.id}` : '';
      const pathKey = route && `${route}#${crew.get(v.id) ?? 0}`;
      if (pathKey !== w.pathKey) {
        if (!this.paths.has(route)) this.paths.set(route, route ? findPath(state, occ, rectOf(home!), rectOf(target!)) : null);
        const path = this.paths.get(route);
        // tile centres, then the worker's own spot at the building
        w.path = path ? [...path.map((q) => ({ x: q.x + 0.5, y: q.y + 0.5 })), workSpot(target!, crew.get(v.id) ?? 0)] : null;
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

  update(state: GameState, dtMs: number, dayFraction: number, night: boolean): void {
    const dtS = dtMs / 1000;
    const council = state.buildings.find((b) => b.type === 'square') ?? state.buildings.find((b) => b.type === 'council');
    for (const w of this.items.values()) {
      if (w.sick) { w.s.visible = false; continue; }
      w.s.pivot.y = this.tex.villagers[w.texKey].pivot.y;
      const f = dayFraction - w.phase;
      let pos: Point | null = null;
      if (w.path && w.path.length) {
        const p = f < GO[0] || f >= BACK[1] ? -1
          : f < GO[1] ? (f - GO[0]) / (GO[1] - GO[0])
          : f < BACK[0] ? 1
          : 1 - (f - BACK[0]) / (BACK[1] - BACK[0]);
        if (p < 0) { w.s.visible = false; continue; }
        const at = p * (w.path.length - 1), i = Math.floor(at), t = at - i;
        const a = w.path[i], b = w.path[Math.min(i + 1, w.path.length - 1)];
        pos = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
        w.s.visible = true;
        // at work: a little bob, as if busy
        if (p === 1) w.s.pivot.y = this.tex.villagers[w.texKey].pivot.y + Math.abs(Math.sin(performance.now() / 180 + w.id)) * 1.5;
      } else {
        if (night && !w.homeless) { w.s.visible = false; continue; }
        stepWander(w, w.anchor, w.radius, dtS, this.rnd);
        pos = { x: w.x, y: w.y };
        w.s.visible = true;
      }
      const sp = tileToScreen(pos.x, pos.y);
      w.s.position.set(sp.x, sp.y);
      setDepth(w.s, pos.x, pos.y);
    }
    const c = council ? centerOf(council) : { x: 0, y: 0 };
    for (const ch of this.chickens) {
      ch.s.visible = !night;
      if (night) continue;
      stepWander(ch, { x: c.x + 0.8, y: c.y + 0.8 }, 1.6, dtS * 0.6, this.rnd);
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
      const d = Math.hypot(w.s.x - world.x, w.s.y - 8 - world.y);
      if (d < bestD) { bestD = d; best = w.id; }
    }
    return best;
  }
}
