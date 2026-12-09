import { occupancy, rectOf } from './grid';
import { idx, inBounds, neighborOwner, OWNER_COMMON, OWNER_HAMLET } from './map';
import { dayOf } from './calendar';
import { trigger } from './events';
import { createRng, type Rng } from './rng';
import { gateOf, gateSpot } from './trail';
import { addRelation } from './strength';
import { atLeast, type GameState } from './types';

const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
/** The heart of the hamlet around the council is never given up. */
const HEART_RADIUS = 4;

export const hamletSize = (s: GameState) => s.map.owner.reduce((n, o) => n + (o === OWNER_HAMLET ? 1 : 0), 0);

function councilCentre(s: GameState) {
  const c = rectOf(s.buildings.find((b) => b.type === 'council')!);
  return { x: c.x + c.w / 2, y: c.y + c.h / 2 };
}

const touchesHamlet = (s: GameState, x: number, y: number) =>
  D4.some(([dx, dy]) => inBounds(s.map, x + dx, y + dy) && s.map.owner[idx(s.map, x + dx, y + dy)] === OWNER_HAMLET);

/** Takes up to n tiles next to the hamlet, closest to the council first, from the commons or from a neighbour. */
export function gainLand(s: GameState, n: number, from: 'common' | number): number {
  const { map } = s;
  const source = from === 'common' ? OWNER_COMMON : neighborOwner(from);
  const c = councilCentre(s);
  let got = 0;
  while (got < n) {
    let best = -1, bestD = Infinity;
    for (let y = 0; y < map.size; y++)
      for (let x = 0; x < map.size; x++) {
        const i = idx(map, x, y);
        if (map.owner[i] !== source || !touchesHamlet(s, x, y)) continue;
        const d = Math.hypot(x + 0.5 - c.x, y + 0.5 - c.y);
        if (d < bestD) { bestD = d; best = i; }
      }
    if (best < 0) break;
    map.owner[best] = OWNER_HAMLET;
    got++;
  }
  if (got) s.territoryRev++;
  return got;
}

/** Gives up to n border tiles, farthest from the council first: never under a building, never in the hamlet's heart. */
export function loseLand(s: GameState, n: number, to: 'common' | number): number {
  const { map } = s;
  const target = to === 'common' ? OWNER_COMMON : neighborOwner(to);
  const occ = occupancy(s);
  const c = councilCentre(s);
  let lost = 0;
  while (lost < n) {
    let best = -1, bestD = -Infinity;
    for (let y = 0; y < map.size; y++)
      for (let x = 0; x < map.size; x++) {
        const i = idx(map, x, y);
        if (map.owner[i] !== OWNER_HAMLET || occ[i] !== -1) continue;
        const d = Math.hypot(x + 0.5 - c.x, y + 0.5 - c.y);
        if (d <= HEART_RADIUS) continue;
        const border = D4.some(([dx, dy]) => !inBounds(map, x + dx, y + dy) || map.owner[idx(map, x + dx, y + dy)] !== OWNER_HAMLET);
        // toward the neighbour who takes it (its side of the hamlet), else simply the farthest
        const score = to === 'common' ? d : Math.cos(Math.atan2(y + 0.5 - c.y, x + 0.5 - c.x) - map.neighborDirs[to]) * 100 + d;
        if (border && score > bestD) { bestD = score; best = i; }
      }
    if (best < 0) break;
    map.owner[best] = target;
    lost++;
  }
  if (lost) s.territoryRev++;
  return lost;
}

/** From the rank of village, the territory grows: clearing the commons, or buying land from the lord. */
export const LAND = {
  clear: { tiles: 30, wood: 30, tools: 2, days: 16, grudge: 3 },
  buy: { tiles: 40, gold: 40, days: 32, minRelation: -15 },
};
/** From the city on, each enlargement takes twice the tiles, for twice the price (Axel, 02/12). */
export const LAND_CITY = 2;

/** What clearing or buying land takes and gives at the village's rank. */
export function landDeal<K extends keyof typeof LAND>(s: GameState, k: K): (typeof LAND)[K] {
  const m = atLeast(s.rank, 'city') ? LAND_CITY : 1;
  const d: Record<string, number> = { ...LAND[k] };
  for (const f of ['tiles', 'wood', 'tools', 'gold']) if (f in d) d[f] *= m;
  return d as (typeof LAND)[K];
}

type LandResult = { ok: boolean; reason?: string };
const wait = (s: GameState, k: 'clear' | 'buy') => Math.max(0, (s.landWait?.[k] ?? 0) - dayOf(s.tick));
export const landWait = wait;

/** Clear common forest and meadow into the village's land: wood and tools; the neighbours who shared them grumble. */
export function clearCommons(s: GameState): LandResult {
  const c = landDeal(s, 'clear');
  if (s.rank === 'hamlet') return { ok: false, reason: 'hamlet' };
  if (wait(s, 'clear')) return { ok: false, reason: 'cooldown' };
  if (s.res.wood < c.wood || s.res.tools < c.tools) return { ok: false, reason: 'cost' };
  if (!gainLand(s, c.tiles, 'common')) return { ok: false, reason: 'noLand' };
  s.res.wood -= c.wood;
  s.res.tools -= c.tools;
  for (const n of s.neighbors) addRelation(n, -c.grudge);
  s.landWait = { ...s.landWait, clear: dayOf(s.tick) + c.days };
  return { ok: true };
}

/** Land bought may not be empty: one time in two, the families who lived there ask to join the village. */
export const SETTLERS = { chance: 0.5 };

/** Buy land from the lord, unless he scorns the village. */
// shortcut: the default rng (a seed of its own) is for callers not yet passing the game's rng; drop it once ui passes ctx.withRng
export function buyLand(s: GameState, rng: Rng = createRng(s.tick * 31 + s.seed)): LandResult {
  const b = landDeal(s, 'buy');
  if (s.rank === 'hamlet') return { ok: false, reason: 'hamlet' };
  if (wait(s, 'buy')) return { ok: false, reason: 'cooldown' };
  if (s.lord.relation < b.minRelation) return { ok: false, reason: 'relation' };
  if (s.res.gold < b.gold) return { ok: false, reason: 'cost' };
  if (!gainLand(s, b.tiles, 'common')) return { ok: false, reason: 'noLand' };
  s.res.gold -= b.gold;
  s.landWait = { ...s.landWait, buy: dayOf(s.tick) + b.days };
  if (rng.chance(SETTLERS.chance)) trigger(s, 'land_settlers');
  return { ok: true };
}

/** Edges between the village's land and the rest: the length of a fence around it. */
export function borderLength(s: GameState): number {
  const { map } = s;
  const own = (x: number, y: number) => inBounds(map, x, y) && map.owner[idx(map, x, y)] === OWNER_HAMLET;
  let n = 0;
  for (let y = 0; y < map.size; y++)
    for (let x = 0; x < map.size; x++) if (own(x, y)) for (const [dx, dy] of D4) if (!own(x + dx, y + dy)) n++;
  return n;
}

/** A palisade all around the village's land: half a log per edge of border, and a few tools; a builder plants four edges a day. */
export const PALISADE = { woodPerEdge: 0.5, tools: 2, edgesPerDay: 4 };
export const palisadeWork = (s: GameState) => Math.ceil(borderLength(s) / PALISADE.edgesPerDay);
export const palisadeCost = (s: GameState) => ({ wood: Math.ceil(borderLength(s) * PALISADE.woodPerEdge), tools: PALISADE.tools });

/** A stone wall all around the bourg's land: half a block of ashlar per edge, and tools. */
export const WALL = { ashlarPerEdge: 0.5, tools: 4 };
export const wallCost = (s: GameState) => ({ ashlar: Math.ceil(borderLength(s) * WALL.ashlarPerEdge), tools: WALL.tools });

export function buildWall(s: GameState): LandResult {
  if (!atLeast(s.rank, 'bourg')) return { ok: false, reason: 'rank' };
  if (s.flags.wall) return { ok: false, reason: 'already' };
  const c = wallCost(s);
  if (s.res.ashlar < c.ashlar || s.res.tools < c.tools) return { ok: false, reason: 'cost' };
  s.res.ashlar -= c.ashlar;
  s.res.tools -= c.tools;
  s.flags.wall = true;
  s.territoryRev++;
  finishPalisade(s); // the wall has its gate on the trail
  return { ok: true };
}

/** The palisade is paid, and its site opens at the gate: the builders plant the stakes all around (build.ts). */
export function buildPalisade(s: GameState): LandResult {
  if (s.flags.palisade || gateOf(s)) return { ok: false, reason: 'already' };
  const c = palisadeCost(s);
  if (s.res.wood < c.wood || s.res.tools < c.tools) return { ok: false, reason: 'cost' };
  s.res.wood -= c.wood;
  s.res.tools -= c.tools;
  const p = gateSpot(s);
  // no trail to put a gate on: raised at once, as before
  if (!p) { s.flags.palisade = true; s.territoryRev++; return { ok: true }; }
  s.buildings.push({ id: s.nextId++, type: 'gate', x: p.x, y: p.y, built: false, progress: 0, work: palisadeWork(s) });
  return { ok: true };
}

/** Raised in haste (the story), or under a stone wall: the palisade stands now, its gate with it. */
export function finishPalisade(s: GameState): void {
  let g = gateOf(s);
  const p = gateSpot(s);
  if (!g && p) { g = { id: s.nextId++, type: 'gate', x: p.x, y: p.y, built: true, progress: 0, work: palisadeWork(s) }; s.buildings.push(g); }
  if (g) { g.built = true; g.ruined = false; g.progress = g.work ?? 0; }
  if (!s.flags.palisade) { s.flags.palisade = true; s.territoryRev++; }
}
