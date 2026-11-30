import type { Container, Sprite } from 'pixi.js';
import { occupancy } from '../sim/grid';
import type { GameState, Point } from '../sim/types';
import { tileToScreen } from './iso';
import { depthOf } from './objects';
import { roadLine } from './roadDecor';
import { sprite, type Textures } from './textures';
import { laneOf, riverLine, visitorKind, visitorRoute, wayToSquare, type VisitorKind } from './visitorRoute';

/** How many come with each kind of event, and how fast they go (tiles per second): quick in, slower out. */
const GROUP: Record<VisitorKind, number> = { rider: 2, cart: 1, pilgrim: 3, traveller: 3 };
const SPEED = { in: 12, out: 3, boat: 2.2 };
/** Passers-by on the royal road, edge to edge, now and then (tiles per second): they do not stop at the village. */
const PASSING: { kind: VisitorKind; speed: number }[] = [
  { kind: 'traveller', speed: 2 }, { kind: 'cart', speed: 2.4 }, { kind: 'rider', speed: 4 }, { kind: 'pilgrim', speed: 1.8 }, { kind: 'cart', speed: 2.4 },
];
/** Seconds they stay on the square once the event is over. */
const LINGER = 15;

interface Group {
  event: string;
  members: Sprite[];
  route: Point[];
  /** distance along the route, in tiles */
  pos: number;
  length: number;
  phase: 'in' | 'stay' | 'out';
  wait: number;
}

/** A point at a distance along a route, and the screen direction there. */
function along(route: Point[], d: number): { p: Point; dx: number } {
  let left = Math.max(0, d);
  for (let k = 1; k < route.length; k++) {
    const a = route[k - 1], b = route[k], len = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= len || k === route.length - 1) {
      const t = len ? Math.min(1, left / len) : 1;
      const sa = tileToScreen(a.x, a.y), sb = tileToScreen(b.x, b.y);
      return { p: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, dx: sb.x - sa.x };
    }
    left -= len;
  }
  return { p: route[route.length - 1], dx: 0 };
}

const lengthOf = (route: Point[]) => route.slice(1).reduce((n, b, k) => n + Math.hypot(b.x - route[k].x, b.y - route[k].y), 0);

const place = (s: Sprite, p: Point) => {
  const q = tileToScreen(p.x, p.y);
  s.position.set(q.x, q.y);
  const z = Math.round(depthOf(p.x, p.y) * 4) / 4 + 0.02;
  if (s.zIndex !== z) s.zIndex = z;
};

/**
 * The people who come with events (the king's men, merchants, pilgrims, newcomers): they come along the royal road
 * to the village square, stay while the event lasts, and leave the way they came. With a port, a barge plies the river.
 * Purely visual: nothing of the game depends on them.
 */
export class Visitors {
  private groups: Group[] = [];
  private lastEvent: string | null = null;
  private boat: { s: Sprite; line: Point[]; pos: number; dir: number } | null = null;
  private traffic: { s: Sprite; route: Point[]; pos: number; length: number; speed: number }[] = [];
  private nextPasser = 6;
  private seed = 7;
  private rnd = () => ((this.seed = (this.seed * 16807) % 2147483647) / 2147483647);

  /** layer: the people, sorted with the buildings; water: the barge, under the bridges */
  constructor(private layer: Container, private water: Container, private tex: Textures) {}

  update(s: GameState, dtMs: number): void {
    const dt = Math.min(0.1, dtMs / 1000);
    const pending = s.events.pending?.id ?? null;
    if (pending && pending !== this.lastEvent) {
      const kind = visitorKind(pending);
      if (kind) this.spawn(s, pending, kind);
    }
    this.lastEvent = pending;
    for (const g of [...this.groups]) this.move(g, dt, pending);
    this.sail(s, dt);
    this.pass(s, dt);
  }

  /** Every twenty to forty seconds, someone goes along the road (two at most at a time), keeping to their side. */
  private pass(s: GameState, dt: number): void {
    if ((s.map.road?.length ?? 0) < 2) return;
    this.nextPasser -= dt;
    if (this.nextPasser <= 0) {
      this.nextPasser = 20 + this.rnd() * 20;
      if (this.traffic.length < 2) {
        const who = PASSING[Math.floor(this.rnd() * PASSING.length)];
        const route = laneOf(roadLine(s.map), this.rnd() < 0.5 ? 1 : -1);
        const m = sprite(this.tex.visitors[who.kind]);
        this.layer.addChild(m);
        this.traffic.push({ s: m, route, pos: 0, length: lengthOf(route), speed: who.speed });
      }
    }
    for (const t of [...this.traffic]) {
      t.pos += t.speed * dt;
      if (t.pos >= t.length) { t.s.destroy(); this.traffic.splice(this.traffic.indexOf(t), 1); continue; }
      const { p, dx } = along(t.route, t.pos);
      place(t.s, p);
      if (dx) t.s.scale.x = dx < 0 ? -1 : 1;
    }
  }

  private spawn(s: GameState, event: string, kind: VisitorKind): void {
    const square = s.buildings.find((b) => b.type === 'square') ?? s.buildings.find((b) => b.type === 'council');
    if (!square) return;
    // by the way from the road to the square, round the buildings (the same way back)
    const route = visitorRoute(s.map, wayToSquare(s, occupancy(s)), { x: square.x + 2, y: square.y + 2.6 }, this.rnd());
    const members = Array.from({ length: GROUP[kind] }, () => {
      const m = sprite(this.tex.visitors[kind]);
      this.layer.addChild(m);
      return m;
    });
    this.groups.push({ event, members, route, pos: 0, length: lengthOf(route), phase: 'in', wait: 0 });
  }

  private move(g: Group, dt: number, pending: string | null): void {
    if (g.phase === 'in') {
      g.pos = Math.min(g.length, g.pos + SPEED.in * dt);
      if (g.pos >= g.length) g.phase = 'stay';
    } else if (g.phase === 'stay') {
      if (pending !== g.event) g.wait += dt;
      if (g.wait > LINGER) g.phase = 'out';
    } else {
      g.pos -= SPEED.out * dt;
      if (g.pos <= -g.members.length) {
        for (const m of g.members) m.destroy();
        this.groups.splice(this.groups.indexOf(g), 1);
        return;
      }
    }
    // the group in single file; on the square they stand side by side
    g.members.forEach((m, k) => {
      const behind = g.phase === 'out' ? -k * 0.8 : k * 0.8;
      const { p, dx } = along(g.route, g.pos - behind);
      const at = g.phase === 'stay' ? { x: p.x + (k - (g.members.length - 1) / 2) * 0.7, y: p.y - (k % 2) * 0.4 } : p;
      place(m, at);
      const facing = g.phase === 'out' ? -dx : dx;
      if (facing) m.scale.x = facing < 0 ? -1 : 1;
      m.visible = g.pos - behind >= 0;
    });
  }

  /** A barge going up and down the river while the village has a port. */
  private sail(s: GameState, dt: number): void {
    const port = s.buildings.some((b) => b.type === 'port' && b.built && !b.ruined);
    if (!port) { if (this.boat) { this.boat.s.destroy(); this.boat = null; } return; }
    if (!this.boat) {
      const line = riverLine(s.map);
      if (line.length < 2) return;
      const b = sprite(this.tex.visitors.boat);
      this.water.addChild(b);
      this.boat = { s: b, line, pos: lengthOf(line) / 2, dir: 1 };
    }
    const boat = this.boat, len = lengthOf(boat.line);
    boat.pos += boat.dir * SPEED.boat * dt;
    if (boat.pos > len || boat.pos < 0) { boat.dir = -boat.dir; boat.pos = Math.max(0, Math.min(len, boat.pos)); }
    const { p, dx } = along(boat.line, boat.pos);
    place(boat.s, p);
    const facing = dx * boat.dir;
    if (facing) boat.s.scale.x = facing < 0 ? -1 : 1;
  }
}
