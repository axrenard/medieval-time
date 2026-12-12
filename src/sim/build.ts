import { CLEARING, HOUSE_COST, MANOR_COST, TOWNHOUSE_COST, WAREHOUSE_COST } from '../content/balance';
import { homeFinished } from './legacy';
import { isRoad } from './road';
import { isTrail } from './trail';
import { isPath } from './paths';
import { BUILDINGS } from '../content/buildings';
import { dayOf } from './calendar';
import { occupancy, rectOf } from './grid';
import { idx, inBounds, OWNER_HAMLET, T } from './map';
import { atLeast, type Building, type BuildingType, type GameState, type Point, type Resource } from './types';
import { addEntry } from './chronicle';

export type PlaceCheck =
  | { ok: true }
  | { ok: false; reason: 'bounds' | 'territory' | 'terrain' | 'occupied' | 'cost' | 'needsRock' | 'needsFertile' | 'unique' | 'rank' | 'road' | 'trail' | 'needsRoad' | 'needsWater' | 'locked' | 'needsRiver' | 'nothingToClear' | 'path' };

export function canPlace(state: GameState, type: BuildingType, x: number, y: number, occ = occupancy(state)): PlaceCheck {
  const def = BUILDINGS[type];
  const { map } = state;
  const [w, h] = def.size;
  if (def.unique && state.buildings.some((b) => b.type === type)) return { ok: false, reason: 'unique' };
  if (def.unlock && !state.flags[`unlock_${type}`]) return { ok: false, reason: 'locked' };
  if ((def.village && state.rank === 'hamlet') || (def.bourg && !atLeast(state.rank, 'bourg')) || (def.city && !atLeast(state.rank, 'city'))) return { ok: false, reason: 'rank' };
  if (!inBounds(map, x, y) || !inBounds(map, x + w - 1, y + h - 1)) return { ok: false, reason: 'bounds' };
  let allFertile = true, toClear = 0;
  for (let ty = y; ty < y + h; ty++)
    for (let tx = x; tx < x + w; tx++) {
      if (map.owner[idx(map, tx, ty)] !== OWNER_HAMLET) return { ok: false, reason: 'territory' };
    }
  for (let ty = y; ty < y + h; ty++)
    for (let tx = x; tx < x + w; tx++) {
      if (isRoad(map, tx, ty)) return { ok: false, reason: 'road' };
      if (isTrail(map, tx, ty)) return { ok: false, reason: 'trail' };
      if (isPath(map, tx, ty)) return { ok: false, reason: 'path' };
      const t = map.terrain[idx(map, tx, ty)];
      // a clearing goes over trees and rocks; everything else only on open ground
      if (def.placement === 'clear' && (t === T.forest || t === T.rock)) toClear++;
      else if (t !== T.grass && t !== T.fertile) return { ok: false, reason: 'terrain' };
      if (t !== T.fertile) allFertile = false;
      if (occ[idx(map, tx, ty)] !== -1) return { ok: false, reason: 'occupied' };
    }
  if (def.placement === 'clear' && !toClear) return { ok: false, reason: 'nothingToClear' };
  if (def.placement === 'fertile' && !allFertile) return { ok: false, reason: 'needsFertile' };
  if (def.placement === 'nearRock' && !rockNear(state, x, y, w, h)) return { ok: false, reason: 'needsRock' };
  // the hall along the royal road, the port on the river bank
  if (def.placement === 'road' && !besides(state, x, y, w, h, (tx, ty) => isRoad(map, tx, ty))) return { ok: false, reason: 'needsRoad' };
  if (def.placement === 'water' && !besides(state, x, y, w, h, (tx, ty) => map.terrain[idx(map, tx, ty)] === T.water)) return { ok: false, reason: 'needsWater' };
  if (def.placement === 'river' && !bridgeSpan(state, x, y, occ)) return { ok: false, reason: 'needsRiver' };
  for (const [r, n] of Object.entries(def.cost) as [Resource, number][]) if (state.res[r] < n) return { ok: false, reason: 'cost' };
  return { ok: true };
}

/** The longest bridge: from bank to bank, so at most this many tiles of water under it. */
export const BRIDGE_MAX_WATER = 5;

/**
 * A bridge from this bank tile: straight across the river (1 to BRIDGE_MAX_WATER tiles of water) to a bank of ours,
 * free and buildable. len: from this bank to the other (the water, plus one).
 */
export function bridgeSpan(state: GameState, x: number, y: number, occ = occupancy(state)): { dx: number; dy: number; len: number } | null {
  const { map } = state;
  const wet = (tx: number, ty: number) => inBounds(map, tx, ty) && (map.terrain[idx(map, tx, ty)] === T.water || map.terrain[idx(map, tx, ty)] === T.ford);
  const bank = (tx: number, ty: number) => {
    if (!inBounds(map, tx, ty) || map.owner[idx(map, tx, ty)] !== OWNER_HAMLET || occ[idx(map, tx, ty)] !== -1) return false;
    const t = map.terrain[idx(map, tx, ty)];
    return (t === T.grass || t === T.fertile) && !isRoad(map, tx, ty) && !isTrail(map, tx, ty);
  };
  for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    let k = 1;
    while (k <= BRIDGE_MAX_WATER && wet(x + dx * k, y + dy * k)) k++;
    if (k > 1 && k <= BRIDGE_MAX_WATER && bank(x + dx * k, y + dy * k)) return { dx, dy, len: k };
  }
  return null;
}

/** A tile right next to the footprint (not a corner) answers the test. */
function besides(state: GameState, x: number, y: number, w: number, h: number, test: (x: number, y: number) => boolean): boolean {
  for (let k = 0; k < w; k++) if ((inBounds(state.map, x + k, y - 1) && test(x + k, y - 1)) || (inBounds(state.map, x + k, y + h) && test(x + k, y + h))) return true;
  for (let k = 0; k < h; k++) if ((inBounds(state.map, x - 1, y + k) && test(x - 1, y + k)) || (inBounds(state.map, x + w, y + k) && test(x + w, y + k))) return true;
  return false;
}

function rockNear(state: GameState, x: number, y: number, w: number, h: number): boolean {
  const { map } = state;
  for (let ty = y - 2; ty < y + h + 2; ty++)
    for (let tx = x - 2; tx < x + w + 2; tx++) if (inBounds(map, tx, ty) && map.terrain[idx(map, tx, ty)] === T.rock) return true;
  return false;
}

/** First valid top-left position, searching outward from the map centre. */
/** The free spot nearest the centre; ignoreCost: for what the story gives (the priest's hut). */
export function findSpot(state: GameState, type: BuildingType, ignoreCost = false): Point | null {
  const occ = occupancy(state);
  const c = state.map.size >> 1;
  for (let d = 0; d < c; d++)
    for (let y = c - d; y <= c + d; y++)
      for (let x = c - d; x <= c + d; x++) {
        if (Math.max(Math.abs(x - c), Math.abs(y - c)) !== d) continue;
        const check = canPlace(state, type, x, y, occ);
        if (check.ok || (ignoreCost && check.reason === 'cost')) return { x, y };
      }
  return null;
}

export function placeBuilding(state: GameState, type: BuildingType, x: number, y: number): Building | null {
  if (!canPlace(state, type, x, y).ok) return null;
  for (const [r, n] of Object.entries(BUILDINGS[type].cost) as [Resource, number][]) state.res[r] -= n;
  const b: Building = { id: state.nextId++, type, x, y, built: false, progress: 0 };
  if (BUILDINGS[type].placement === 'river') b.span = bridgeSpan(state, x, y)!;
  if (BUILDINGS[type].placement === 'clear') b.work = clearingWork(state, b);
  state.buildings.push(b);
  return b;
}

/** The largest square of one clearing site (clear4). */
export const CLEARING_SITE_MAX = 4;
/** The largest rectangle cleared in one stroke (revue ergonomie, 11/12). */
export const CLEARING_AREA_MAX = 10;

/**
 * One stroke of the clearing tool (revue ergonomie, 11/12): the rectangle between two corners, cut into square sites
 * (clear1..clear4) that can be placed: the biggest first, smaller round a building, a road or water; none where there is
 * nothing to clear. The rectangle is cut down to CLEARING_AREA_MAX from the first corner.
 */
export function planClearing(state: GameState, a: Point, b: Point, occ = occupancy(state)): { type: BuildingType; x: number; y: number }[] {
  const m = state.map, out: { type: BuildingType; x: number; y: number }[] = [];
  const c = clampArea(a, b);
  const has = (x: number, y: number, w: number, h: number) => {
    for (let ty = y; ty < y + h; ty++) for (let tx = x; tx < x + w; tx++) {
      if (!inBounds(m, tx, ty)) continue;
      const t = m.terrain[idx(m, tx, ty)];
      if (t === T.forest || t === T.rock) return true;
    }
    return false;
  };
  const cover = (x: number, y: number, w: number, h: number): void => {
    if (w <= 0 || h <= 0 || !has(x, y, w, h)) return;
    const s = Math.min(w, h, CLEARING_SITE_MAX);
    if (s !== w || s !== h) { // a square in the corner, then the rest of the rectangle: right of it, and under it
      cover(x, y, s, s); cover(x + s, y, w - s, s); cover(x, y + s, w, h - s);
      return;
    }
    const type = `clear${s}` as BuildingType;
    if (canPlace(state, type, x, y, occ).ok) { out.push({ type, x, y }); return; }
    if (s === 1) return;
    const k = Math.ceil(s / 2); // something in the way: four smaller pieces
    cover(x, y, k, k); cover(x + k, y, s - k, k); cover(x, y + k, k, s - k); cover(x + k, y + k, s - k, s - k);
  };
  cover(Math.min(c.a.x, c.b.x), Math.min(c.a.y, c.b.y), Math.abs(c.a.x - c.b.x) + 1, Math.abs(c.a.y - c.b.y) + 1);
  return out;
}

/** The second corner brought within CLEARING_AREA_MAX tiles of the first, on each side. */
export function clampArea(a: Point, b: Point, max = CLEARING_AREA_MAX): { a: Point; b: Point } {
  const lim = (from: number, to: number) => from + Math.max(-(max - 1), Math.min(max - 1, to - from));
  return { a, b: { x: lim(a.x, b.x), y: lim(a.y, b.y) } };
}

/** The tiles of a clearing's square: trees and rocks. */
function clearingTiles(state: GameState, b: Building): number[] {
  const [w, h] = BUILDINGS[b.type].size, out: number[] = [];
  for (let y = b.y; y < b.y + h; y++) for (let x = b.x; x < b.x + w; x++) out.push(idx(state.map, x, y));
  return out;
}
/** A quarter of a day a tree, half a day a rock: never less than a day. */
const clearingWork = (state: GameState, b: Building) => Math.max(1, clearingTiles(state, b).reduce((n, i) =>
  n + (state.map.terrain[i] === T.forest ? CLEARING.treeDays : state.map.terrain[i] === T.rock ? CLEARING.rockDays : 0), 0));

/** The trees felled, the rocks broken: grass, their wood and their stone in store, and the site is gone. */
function clearLand(state: GameState, b: Building): void {
  let wood = 0, stone = 0;
  for (const i of clearingTiles(state, b)) {
    if (state.map.terrain[i] === T.forest) wood += CLEARING.wood;
    else if (state.map.terrain[i] === T.rock) stone += CLEARING.stone;
    else continue;
    state.map.terrain[i] = T.grass;
  }
  state.res.wood += wood;
  state.res.stone += stone;
  state.buildings.splice(state.buildings.indexOf(b), 1);
  state.terrainRev = (state.terrainRev ?? 0) + 1;
  state.alerts.push({ key: 'alert.cleared', params: { wood, stone }, day: dayOf(state.tick) });
}

/** The work-days a site needs. */
export const workOf = (b: Building) => b.work ?? BUILDINGS[b.type].workDays;

/** Builders' work goes to the oldest unfinished site first. */
export function progressConstruction(state: GameState, workDays: number): void {
  let left = workDays;
  for (const b of [...state.buildings]) {
    if (b.built || b.ruined) continue; // a ruin waits until someone pays to rebuild it
    if (left <= 0) break;
    const need = workOf(b) - b.progress;
    const used = Math.min(need, left);
    b.progress += used;
    left -= used;
    if (b.progress >= workOf(b) - 1e-9) {
      b.built = true;
      b.progress = workOf(b);
      if (b.type === 'fertilize') { fertilise(state, b); continue; }
      if (BUILDINGS[b.type].placement === 'clear') { clearLand(state, b); continue; }
      // the gate done, the palisade stands all around
      if (b.type === 'gate' && !state.flags.palisade) { state.flags.palisade = true; state.territoryRev++; }
      state.alerts.push({ key: 'alert.built', params: { building: b.type === 'gate' ? 'palisade' : b.type }, day: dayOf(state.tick) });
      if (BUILDINGS[b.type].housing) homeFinished(state);
      const key = `chronicle.built.${b.type}`;
      if ((b.type === 'chapel' || b.type === 'storehouse' || b.type === 'well') && !state.chronicle.some((e) => e.key === key))
        addEntry(state, key);
    }
  }
}

/** Manure and work: the patch becomes fertile land, and the site is gone. */
function fertilise(state: GameState, b: Building): void {
  const [w, h] = BUILDINGS[b.type].size;
  for (let y = b.y; y < b.y + h; y++) for (let x = b.x; x < b.x + w; x++) state.map.terrain[idx(state.map, x, y)] = T.fertile;
  state.buildings.splice(state.buildings.indexOf(b), 1);
  state.terrainRev = (state.terrainRev ?? 0) + 1;
  state.alerts.push({ key: 'alert.fertilized', day: dayOf(state.tick) });
}

export function demolish(state: GameState, id: number): boolean {
  const i = state.buildings.findIndex((b) => b.id === id);
  if (i < 0 || state.buildings[i].type === 'council' || state.buildings[i].type === 'gate' || BUILDINGS[state.buildings[i].type].mark) return false;
  if (state.buildings[i].graves) return false; // the dead are not moved
  const [b] = state.buildings.splice(i, 1);
  // An unfinished site gives everything back (its cost was only set aside); a finished building, half; a ruin, nothing.
  if (!b.ruined) for (const [r, n] of Object.entries(BUILDINGS[b.type].cost) as [Resource, number][]) state.res[r] += b.built || b.rebuilt ? Math.floor(n / 2) : n;
  for (const v of state.villagers) {
    if (v.home === id) v.home = null;
    if (v.work === id) { v.job = null; v.work = null; v.workDist = 0; }
  }
  return true;
}

export { rectOf };

/** A house becomes a burgher's stone house of 8 beds: a bourg's comfort, with cloth, beer and bread in store. */
export function upgradeHouse(state: GameState, id: number): { ok: boolean; reason?: string } {
  const b = state.buildings.find((x) => x.id === id);
  if (!b || b.type !== 'house' || !b.built) return { ok: false, reason: 'notHouse' };
  if (!atLeast(state.rank, 'bourg')) return { ok: false, reason: 'rank' };
  if (state.res.cloth < 1 || state.res.beer < 1 || state.res.bread < 1) return { ok: false, reason: 'needs' };
  if ((Object.entries(TOWNHOUSE_COST) as [Resource, number][]).some(([r, n]) => state.res[r] < n)) return { ok: false, reason: 'cost' };
  for (const [r, n] of Object.entries(TOWNHOUSE_COST) as [Resource, number][]) state.res[r] -= n;
  b.type = 'townhouse';
  return { ok: true };
}

/** A stone house becomes a notables' hôtel of 8 beds: a town's luxury, with spices, paper and furs in store. */
export function upgradeTownhouse(state: GameState, id: number): { ok: boolean; reason?: string } {
  const b = state.buildings.find((x) => x.id === id);
  if (!b || b.type !== 'townhouse' || !b.built) return { ok: false, reason: 'notHouse' };
  if (!atLeast(state.rank, 'city')) return { ok: false, reason: 'rank' };
  if (state.res.spice < 1 || state.res.paper < 1 || state.res.fur < 1) return { ok: false, reason: 'needs' };
  if ((Object.entries(MANOR_COST) as [Resource, number][]).some(([r, n]) => state.res[r] < n)) return { ok: false, reason: 'cost' };
  for (const [r, n] of Object.entries(MANOR_COST) as [Resource, number][]) state.res[r] -= n;
  b.type = 'manor';
  return { ok: true };
}

/** A town's storehouse becomes a great storehouse: much more room for the reserves. */
export function upgradeStorehouse(state: GameState, id: number): { ok: boolean; reason?: string } {
  const b = state.buildings.find((x) => x.id === id);
  if (!b || b.type !== 'storehouse' || !b.built) return { ok: false, reason: 'notStore' };
  if (!atLeast(state.rank, 'city')) return { ok: false, reason: 'rank' };
  if ((Object.entries(WAREHOUSE_COST) as [Resource, number][]).some(([r, n]) => state.res[r] < n)) return { ok: false, reason: 'cost' };
  for (const [r, n] of Object.entries(WAREHOUSE_COST) as [Resource, number][]) state.res[r] -= n;
  b.type = 'warehouse';
  return { ok: true };
}

/** A hut becomes a house of 6 beds: a village's comfort, with cloth and beer in store. */
export function upgradeHut(state: GameState, id: number): { ok: boolean; reason?: string } {
  const b = state.buildings.find((x) => x.id === id);
  if (!b || b.type !== 'hut' || !b.built) return { ok: false, reason: 'notHut' };
  if (state.rank === 'hamlet') return { ok: false, reason: 'rank' };
  if (state.res.cloth < 1 || state.res.beer < 1) return { ok: false, reason: 'needs' };
  if ((Object.entries(HOUSE_COST) as [Resource, number][]).some(([r, n]) => state.res[r] < n)) return { ok: false, reason: 'cost' };
  for (const [r, n] of Object.entries(HOUSE_COST) as [Resource, number][]) state.res[r] -= n;
  b.type = 'house';
  return { ok: true };
}
