// The kingdom map's lay of the land, from the seed and the village map alone (no pixi: testable).
// Our town in the middle; the capital where the royal road goes, the merchant port where the river meets the sea,
// the fortress by the frontier, the mining town in the mountains; six village sites around us (the three first
// where the absorbed neighbours' lands were). Directions agree with the isometric view of the village.
import { T, type GameMap } from '../../sim/map';
import { createRng } from '../../sim/rng';
import type { TownKind } from '../../sim/types';

export type KPoint = { x: number; y: number };
export interface Geography {
  w: number; h: number; home: KPoint;
  towns: Record<TownKind, KPoint>;
  sites: KPoint[];
  /** from home down to the port */
  river: KPoint[];
  /** the sea, a polygon beyond the coast (its first part is the coast line) */
  sea: KPoint[];
  coast: KPoint[];
  /** from home to each town */
  roads: Record<TownKind, KPoint[]>;
  frontier: KPoint[];
  mountains: KPoint[]; hills: KPoint[]; forests: KPoint[];
  /** the hanse, a league of the sea (shown once in it): a town of another kingdom on the shore, past the border that runs down to
   * the sea; an island out at sea between it and our port; the league's sea route from our port by the island to that town */
  hanse: { island: KPoint; foreign: KPoint; border: KPoint[]; route: KPoint[];
    /** that town is past the fort's frontier: it belongs to the realm beyond it (no border of its own then) */
    beyond: boolean };
}

export const KGEO = { w: 2400, h: 1600, siteDist: 280, townDist: { capital: 620, port: 700, fort: 720, mine: 580 } as Record<TownKind, number>, minGap: 90, frontierBeyond: 120 };

/** The screen direction of an angle on the tiles (tile x right-down, tile y left-down). */
export function isoDir(a: number): KPoint {
  const dx = Math.cos(a), dy = Math.sin(a);
  const x = dx - dy, y = (dx + dy) / 2, l = Math.hypot(x, y);
  return { x: x / l, y: y / l };
}

const TAU = 2 * Math.PI;
const angleDiff = (a: number, b: number) => { const d = Math.abs(a - b) % TAU; return d > Math.PI ? TAU - d : d; };
const dirOf = (a: number): KPoint => ({ x: Math.cos(a), y: Math.sin(a) });
const screenAngle = (tileAngle: number) => { const d = isoDir(tileAngle); return Math.atan2(d.y, d.x); };
const dist = (a: KPoint, b: KPoint) => Math.hypot(a.x - b.x, a.y - b.y);
const toLine = (p: KPoint, line: KPoint[]) => Math.min(...line.slice(1).map((b, i) => {
  const a = line[i], dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}));

/** The angles (on the screen) where the river leaves the village map. */
function riverExits(m: GameMap): number[] {
  const c = m.size / 2, edges: KPoint[][] = [[], [], [], []];
  const wet = (x: number, y: number) => { const t = m.terrain[y * m.size + x]; return t === T.water || t === T.ford; };
  for (let i = 0; i < m.size; i++) {
    if (wet(i, 0)) edges[0].push({ x: i, y: 0 });
    if (wet(i, m.size - 1)) edges[1].push({ x: i, y: m.size - 1 });
    if (wet(0, i)) edges[2].push({ x: 0, y: i });
    if (wet(m.size - 1, i)) edges[3].push({ x: m.size - 1, y: i });
  }
  return edges.filter((e) => e.length).map((e) => {
    const x = e.reduce((n, p) => n + p.x, 0) / e.length + 0.5, y = e.reduce((n, p) => n + p.y, 0) / e.length + 0.5;
    return screenAngle(Math.atan2(y - c, x - c));
  });
}

/** A line from a to b that bends a little (amp: the widest bend, either side). */
function bent(a: KPoint, b: KPoint, amp: number, waves: number, phase: number, n = 24): KPoint[] {
  const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1, ux = -dy / l, uy = dx / l;
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, o = amp * Math.sin(Math.PI * t) * Math.sin(waves * Math.PI * t + phase);
    return { x: a.x + dx * t + ux * o, y: a.y + dy * t + uy * o };
  });
}

const cache = new WeakMap<GameMap, Geography>();

export function geography(seed: number, map: GameMap): Geography {
  const hit = cache.get(map);
  if (hit) return hit;
  const rng = createRng((seed ^ 0x7a11e) >>> 0);
  const { w, h } = KGEO, home = { x: w / 2, y: h / 2 };
  const at = (a: number, d: number): KPoint => ({ x: home.x + Math.cos(a) * d, y: home.y + Math.sin(a) * d });
  const c = map.size / 2;

  // the capital, where the royal road goes; the sea, where the river flows away from it
  const end = map.road?.at(-1) ?? { x: map.size - 1, y: c };
  const capA = screenAngle(Math.atan2(end.y + 0.5 - c, end.x + 0.5 - c));
  const exits = riverExits(map);
  const seaA = exits.length ? exits.reduce((best, a) => (angleDiff(a, capA) > angleDiff(best, capA) ? a : best)) : capA + Math.PI;
  const siteA = map.neighborDirs.map(screenAngle);

  // the fort and the mine in the widest free directions (away from the other towns first, then from the sites)
  const free = (towns: number[]) => {
    let best = 0, score = -1;
    for (let a = 0; a < TAU; a += 0.02) {
      const s = Math.min(...towns.map((t) => angleDiff(a, t))) + 0.5 * Math.min(...siteA.map((t) => angleDiff(a, t)), Math.PI);
      if (s > score) { score = s; best = a; }
    }
    return best;
  };
  const fortA = free([capA, seaA]);
  const mineA = free([capA, seaA, fortA]);
  const townA: Record<TownKind, number> = { capital: capA, port: seaA, fort: fortA, mine: mineA };
  const towns = Object.fromEntries((Object.keys(townA) as TownKind[]).map((k) => [k, at(townA[k], KGEO.townDist[k])])) as Record<TownKind, KPoint>;

  // the village sites: the neighbours' first, then in the widest gaps between sites and the roads to the towns
  const sites = siteA.map((a) => at(a, KGEO.siteDist));
  const taken = [...siteA, ...Object.values(townA)];
  while (sites.length < 6) {
    let best = 0, score = -1;
    for (let a = 0; a < TAU; a += 0.02) {
      const s = Math.min(...taken.map((t) => angleDiff(a, t)));
      if (s > score) { score = s; best = a; }
    }
    taken.push(best);
    sites.push(at(best, KGEO.siteDist + (sites.length % 2 ? 40 : -20)));
  }

  // the coast across the sea's direction, the port on it; the river winds down to it
  const sd = dirOf(seaA), perp = { x: -sd.y, y: sd.x }, coastD = KGEO.townDist.port;
  const coast: KPoint[] = [];
  const phase = rng.next() * TAU;
  for (let t = -2600; t <= 2600; t += 80) {
    const o = coastD + 30 * Math.sin(t / 170 + phase) + 18 * Math.sin(t / 61 + 2 * phase) - (Math.abs(t) < 120 ? 20 : 0);
    coast.push({ x: home.x + sd.x * o + perp.x * t, y: home.y + sd.y * o + perp.y * t });
  }
  const sea = [...coast, { x: coast.at(-1)!.x + sd.x * 4000, y: coast.at(-1)!.y + sd.y * 4000 }, { x: coast[0].x + sd.x * 4000, y: coast[0].y + sd.y * 4000 }];
  const inSea = (p: KPoint) => (p.x - home.x) * sd.x + (p.y - home.y) * sd.y > coastD - 60;
  const river = bent(home, towns.port, 60, 3, rng.next() * TAU, 40);
  const roads = Object.fromEntries((Object.keys(towns) as TownKind[]).map((k) =>
    [k, bent(home, towns[k], 35, 1.5, rng.next() * TAU)])) as Record<TownKind, KPoint[]>;

  // the frontier beyond the fort
  const fd = dirOf(fortA), fp = { x: -fd.y, y: fd.x }, fD = KGEO.townDist.fort + KGEO.frontierBeyond;
  const frontier: KPoint[] = [];
  for (let t = -2600; t <= 2600; t += 60) {
    const o = fD + 25 * Math.sin(t / 140 + phase);
    frontier.push({ x: home.x + fd.x * o + fp.x * t, y: home.y + fd.y * o + fp.y * t });
  }

  const inside = (p: KPoint, m = 40) => p.x >= m && p.y >= m && p.x <= w - m && p.y <= h - m;

  // the hanse, a league of the sea (Axel, 02/12): the coast point furthest from our port that stays on the map, clear of our towns
  // and sites, is the harbour of a town of another kingdom; its border runs down to the shore between it and our port; an island
  // lies out at sea between the two harbours; the league's ships sail from our port by the island to that town
  const along = (p: KPoint) => (p.x - home.x) * perp.x + (p.y - home.y) * perp.y;
  const seaAt = (a: number, d: number): KPoint => ({ x: home.x + sd.x * d + perp.x * a, y: home.y + sd.y * d + perp.y * a });
  const clearOf = (p: KPoint, n: number) => [home, ...Object.values(towns), ...sites].every((q) => dist(p, q) >= n);
  const shore = coast.filter((p) => inside(p, 130) && dist(p, towns.port) >= 420 && clearOf(p, 260) && toLine(p, frontier) >= 110);
  const harbour = (shore.length ? shore : coast.filter((p) => inside(p, 100))).reduce((a, b) => (dist(b, towns.port) > dist(a, towns.port) ? b : a), coast[coast.length >> 1]);
  const foreignTown = { x: harbour.x - sd.x * 30, y: harbour.y - sd.y * 30 };
  const nearestCoast = (a: number) => coast.reduce((p, q) => (Math.abs(along(q) - a) < Math.abs(along(p) - a) ? q : p));
  const beyond = (harbour.x - home.x) * fd.x + (harbour.y - home.y) * fd.y > fD;
  const borderFoot = nearestCoast(along(towns.port) + 0.55 * (along(harbour) - along(towns.port)));
  const border = beyond ? [] : bent(borderFoot, { x: borderFoot.x - sd.x * 260, y: borderFoot.y - sd.y * 260 }, 25, 2, phase, 12);
  // the island: out at sea, off the middle of the two harbours if there is room on the map, else wherever the sea is
  const offshore = (p: KPoint) => { const c = nearestCoast(along(p)); return (p.x - c.x) * sd.x + (p.y - c.y) * sd.y; };
  const mid = (along(towns.port) + along(harbour)) / 2;
  const tries: KPoint[] = [];
  for (const d of [240, 200, 280, 170, 320, 150]) for (const o of [0, -120, 120, -240, 240, -360, 360]) tries.push(seaAt(mid + o, coastD + d));
  for (let a2 = -1500; a2 <= 1500; a2 += 60) for (const d of [150, 200, 250]) tries.push(seaAt(a2, coastD + d));
  const island = tries.find((p) => inside(p, 100) && offshore(p) >= 110 && dist(p, towns.port) >= 200 && dist(p, harbour) >= 200)
    ?? tries.find((p) => inside(p, 90) && offshore(p) >= 80)
    ?? seaAt(along(towns.port), coastD + 120);
  // the sea route: out of our port, round the island on its landward side, into the harbour
  const route = [...bent(towns.port, island, 30, 1, phase, 10), ...bent(island, foreignTown, 30, 1, phase + 1, 10).slice(1)]
    .map((p, i, all) => (i === 0 || i === all.length - 1 ? p : offshore(p) < 40 ? { x: p.x + sd.x * (40 - offshore(p)), y: p.y + sd.y * (40 - offshore(p)) } : p));
  const hanse = { island, foreign: foreignTown, border, route, beyond };
  const keyPoints = [home, ...Object.values(towns), ...sites, hanse.island, hanse.foreign];
  const ways = [river, ...Object.values(roads)];
  const clear = (p: KPoint, fromPoints: number, fromWays: number, others: KPoint[] = [], fromOthers = 0) =>
    inside(p) && !inSea(p) && keyPoints.every((q) => dist(p, q) >= fromPoints) && ways.every((l) => toLine(p, l) >= fromWays)
    && others.every((q) => dist(p, q) >= fromOthers);

  // the mountains around and beyond the mine, hills here and there, forests everywhere else
  const mountains: KPoint[] = [];
  for (let k = 0; k < 200 && mountains.length < 12; k++) {
    const a = mineA + (rng.next() - 0.5) * 1.2, d = KGEO.townDist.mine + (rng.next() - 0.35) * 420;
    const p = at(a, d);
    if (clear(p, 110, 30, mountains, 55)) mountains.push(p);
  }
  const hills: KPoint[] = [];
  for (let k = 0; k < 300 && hills.length < 16; k++) {
    const p = { x: rng.next() * w, y: rng.next() * h };
    if (clear(p, 60, 25, [...mountains, ...hills], 70)) hills.push(p);
  }
  const forests: KPoint[] = [];
  const want = 40 + rng.int(0, 21);
  for (let k = 0; k < 2000 && forests.length < want; k++) {
    const p = { x: rng.next() * w, y: rng.next() * h };
    // (room left under the towns and sites for their names)
    if (clear(p, 85, 30, [...mountains, ...hills, ...forests], 55)) forests.push(p);
  }

  const g: Geography = { w, h, home, towns, sites, river, sea, coast, roads, frontier, mountains, hills, forests, hanse };
  cache.set(map, g);
  return g;
}
