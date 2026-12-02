// The faubourg: bought by a bourg, it grows along the royal road, outside the village's land (as faubourgs grew
// outside the walls): a house each season, a family in each. The charter gives a plot of land by the road too,
// room for a burgher house or two.
import { BUILDINGS } from '../content/buildings';
import { dayOf, DAYS_PER_SEASON } from './calendar';
import type { ActionResult } from './diplomacy';
import { occupancy } from './grid';
import { idx, inBounds, OWNER_COMMON, OWNER_HAMLET, T } from './map';
import type { Rng } from './rng';
import { isRoad, roadNearest } from './road';
import { isTrail } from './trail';
import { makeVillager } from './state';
import { atLeast, type GameState } from './types';

// a second one, dearer, once the first has its six houses (Axel, 01/12)
export const FAUBOURG = { prices: [350, 600], houses: 6, everyDays: DAYS_PER_SEASON, family: 3, land: { w: 5, h: 4 }, reach: 28 }; // reach: steps along the road (28 since it runs straight, 02/12: the stretch 40 steps of the old zigzag covered)

/**
 * A w×h rectangle touching the road, its tiles open (grass, fertile, or wood to clear), free, and nobody's land yet;
 * the nearest to where the road meets the village. side 1: on the village's side of the road, -1: across it;
 * looked for between `from` and `to` steps along the road from there.
 */
function besideRoad(s: GameState, w: number, h: number, side: 1 | -1, from = 0, to = FAUBOURG.reach): { x: number; y: number } | null {
  const m = s.map, road = m.road ?? [], occ = occupancy(s), c = m.size / 2;
  if (!road.length) return null;
  const open = (x: number, y: number) => {
    if (!inBounds(m, x, y) || isRoad(m, x, y) || isTrail(m, x, y) || occ[idx(m, x, y)] !== -1 || m.owner[idx(m, x, y)] !== OWNER_COMMON) return false;
    const t = m.terrain[idx(m, x, y)];
    return t === T.grass || t === T.fertile || t === T.forest;
  };
  const fits = (x: number, y: number) => { for (let ty = y; ty < y + h; ty++) for (let tx = x; tx < x + w; tx++) if (!open(tx, ty)) return false; return true; };
  const kn = road.indexOf(roadNearest(m));
  for (let d = from; d <= to; d++) for (const k of d ? [kn + d, kn - d] : [kn]) {
    const p = road[k];
    if (!p) continue;
    const far = Math.hypot(p.x + 0.5 - c, p.y + 0.5 - c);
    for (const [x, y] of [[p.x + 1, p.y - (h >> 1)], [p.x - w, p.y - (h >> 1)], [p.x - (w >> 1), p.y + 1], [p.x - (w >> 1), p.y - h]]) {
      // the village's side: nearer the middle of the map than the road there
      const near = Math.hypot(x + w / 2 - c, y + h / 2 - c) < far;
      if (near === (side === 1) && fits(x, y)) return { x, y };
    }
  }
  return null;
}

/**
 * Where a w×h patch goes by the road: on the village's side, near it; that side full (our land reaching the road),
 * across the road; still nothing, farther along it, across first (Axel, 01/12). Turned a quarter if `turn`.
 */
function spotByRoad(s: GameState, w: number, h: number, turn = false): { x: number; y: number; w: number; h: number } | null {
  const far = s.map.road?.length ?? 0, near = FAUBOURG.reach;
  for (const [side, from, to] of [[1, 0, near], [-1, 0, near], [-1, near + 1, far], [1, near + 1, far]] as const)
    for (const [pw, ph] of turn && w !== h ? [[w, h], [h, w]] : [[w, h]]) {
      const at = besideRoad(s, pw, ph, side, from, to);
      if (at) return { ...at, w: pw, h: ph };
    }
  return null;
}

/** The wood on a patch is cleared for building. */
const clear = (s: GameState, x: number, y: number, w: number, h: number) => {
  for (let ty = y; ty < y + h; ty++) for (let tx = x; tx < x + w; tx++) if (s.map.terrain[idx(s.map, tx, ty)] === T.forest) s.map.terrain[idx(s.map, tx, ty)] = T.grass;
  s.terrainRev = (s.terrainRev ?? 0) + 1;
};

/** How many faubourgs were founded. */
export const faubourgs = (s: GameState) => (s.faubourg ? s.faubourg.n ?? 1 : 0);
/** The price of the next one (undefined: none more). */
export const faubourgPrice = (s: GameState): number | undefined => FAUBOURG.prices[faubourgs(s)];

export function foundFaubourg(s: GameState): ActionResult {
  if (!atLeast(s.rank, 'bourg')) return { ok: false, reason: 'rank' };
  const price = faubourgPrice(s), f = s.faubourg;
  if (price === undefined || (f && f.houses < FAUBOURG.houses)) return { ok: false, reason: 'already' };
  if (s.res.gold < price) return { ok: false, reason: 'gold' };
  const plot = spotByRoad(s, FAUBOURG.land.w, FAUBOURG.land.h, true);
  if (!plot) return { ok: false, reason: 'noLand' };
  s.res.gold -= price;
  for (let ty = plot.y; ty < plot.y + plot.h; ty++) for (let tx = plot.x; tx < plot.x + plot.w; tx++) s.map.owner[idx(s.map, tx, ty)] = OWNER_HAMLET;
  clear(s, plot.x, plot.y, plot.w, plot.h);
  s.territoryRev++;
  const n = faubourgs(s) + 1;
  s.faubourg = { since: dayOf(s.tick), houses: 0, houseIds: f?.houseIds ?? [], plot, n };
  s.chronicle.push({ day: dayOf(s.tick), key: n > 1 ? 'chronicle.faubourg.2' : 'chronicle.faubourg', params: { hamlet: s.hamletName } });
  return { ok: true };
}

/** Each day: when its season comes, a house grows by the road and a family moves in. */
export function dailyFaubourg(s: GameState, rng: Rng): void {
  const f = s.faubourg, day = dayOf(s.tick);
  if (!f || f.houses >= FAUBOURG.houses || day < f.since + f.houses * FAUBOURG.everyDays) return;
  // across the road first, by the village; then wherever the road has room
  const at = besideRoad(s, 2, 2, -1) ?? spotByRoad(s, 2, 2);
  if (!at) return;
  clear(s, at.x, at.y, 2, 2);
  const house = { id: s.nextId++, type: 'house' as const, x: at.x, y: at.y, built: true, progress: BUILDINGS.house.workDays };
  s.buildings.push(house);
  f.houseIds.push(house.id);
  f.houses++;
  for (let i = 0; i < FAUBOURG.family; i++) s.villagers.push(makeVillager(s, rng, { ageYears: rng.int(16, 41) }));
  s.alerts.push({ key: 'alert.faubourg', params: { n: FAUBOURG.family }, day });
  if (f.houses === FAUBOURG.houses) s.chronicle.push({ day, key: f.n ? 'chronicle.faubourg.full.2' : 'chronicle.faubourg.full', params: { hamlet: s.hamletName, n: f.houseIds.length } });
}

export const faubourgNext = (s: GameState) => (s.faubourg ? Math.max(0, s.faubourg.since + s.faubourg.houses * FAUBOURG.everyDays - dayOf(s.tick)) : 0);
