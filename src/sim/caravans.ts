// Caravans to the towns of the kingdom (from the rank of town): lots to sell and lots to buy at that town's prices,
// by the road (the restored relay lets two go at once) or by the river (with a port, to the port town only: more lots,
// fewer days). Robbers may take half of it on the way, fewer with an escort of men at arms.
import { dayOf } from './calendar';
import { spill } from './economy';
import { BASE_PRICE, lotOf, type ActionResult } from './diplomacy';
import { builtHere, innOpen } from './road';
import type { Rng } from './rng';
import type { Goods } from './market';
import { TOWNS, townOf, townRelation } from './kingdom';
import { atLeast, type Caravan, type GameState, type TownKind } from './types';
import { HANSE, inHanse } from './hanse';
import { caravanBonus } from './court';

/** What each town makes cheap, and what it pays well for. */
export const TOWN_TRADE: Record<TownKind, { sells: Goods[]; buys: Goods[] }> = {
  port: { sells: ['spice'], buys: ['cloth', 'beer', 'paper'] },
  fort: { sells: ['iron', 'tools'], buys: ['food', 'beer', 'bread'] },
  mine: { sells: ['stone', 'ashlar', 'iron'], buys: ['food', 'wood', 'cloth', 'fur'] },
  capital: { sells: [], buys: ['paper', 'fur', 'spice'] },
};
/** Spices are to be had only where the ships come (the port, cheap) and at the court (the capital). */
const SPICE_AT: TownKind[] = ['port', 'capital'];
export const CARAVAN = {
  cost: 10, lots: { road: 8, river: 16 }, risk: { road: 0.2, river: 0.1 }, escortCut: 0.05, maxEscort: 4, sickChance: 0.25,
  cheap: 0.7, dear: 1.4, plain: { buy: 1, sell: 0.9 },
};
export type Route = 'road' | 'river';
type Lots = Partial<Record<Goods, number>>;

/** Écus for a lot at that town (buy: what we pay; sell: what we get); null: not to be had there. */
export function townPrice(s: GameState, kind: TownKind, res: Goods, side: 'buy' | 'sell'): number | null {
  const trade = TOWN_TRADE[kind];
  if (side === 'buy' && res === 'spice' && !SPICE_AT.includes(kind)) return null;
  // what a town makes it sells a little under the usual price and buys back cheap; what it lacks it pays dear and sells dearer still
  // (never more for a lot sold than for the same lot bought: Axel, 02/12)
  const made = trade.sells.includes(res), wanted = trade.buys.includes(res);
  const k = side === 'buy' ? (made ? CARAVAN.plain.sell : wanted ? CARAVAN.dear * 1.1 : CARAVAN.plain.buy) : wanted ? CARAVAN.dear : made ? CARAVAN.cheap : CARAVAN.plain.sell;
  const rel = townRelation(s, townOf(s, kind)) / 1000;
  const p = Math.max(1, Math.round(BASE_PRICE[res] * k * (side === 'buy' ? 1 - rel : 1 + rel)));
  // a friend pays well, but never more than what it would ask for the same lot
  const asked = side === 'sell' ? townPrice(s, kind, res, 'buy') : null;
  return asked === null ? p : Math.max(1, Math.min(p, asked - 1));
}

export const caravansOf = (s: GameState): Caravan[] => s.kingdom?.caravans ?? [];
export const caravanLimit = (s: GameState) => (innOpen(s) ? 2 : 1);
export const canRiver = (s: GameState, kind: TownKind) => builtHere(s, 'port') && TOWNS[kind].riverDays !== undefined;
export const travelDays = (kind: TownKind, route: Route) => (route === 'river' ? TOWNS[kind].riverDays ?? TOWNS[kind].roadDays : TOWNS[kind].roadDays);
/** Men at arms who can ride with a caravan. */
export const escorts = (s: GameState) => s.villagers.filter((v) => v.job === 'soldier' || v.job === 'guard').sort((a, b) => (a.job === 'soldier' ? 0 : 1) - (b.job === 'soldier' ? 0 : 1));

const total = (lots: Lots) => Object.values(lots).reduce((n: number, x) => n + (x ?? 0), 0);
const entries = (lots: Lots) => (Object.entries(lots) as [Goods, number][]).filter(([, n]) => n > 0);

export function sendCaravan(s: GameState, kind: TownKind, route: Route, sell: Lots, buy: Lots, escort: number): ActionResult {
  if (!atLeast(s.rank, 'city') || !s.kingdom) return { ok: false, reason: 'rank' };
  if (caravansOf(s).length >= caravanLimit(s)) return { ok: false, reason: 'limit' };
  if (route === 'river' && !canRiver(s, kind)) return { ok: false, reason: 'river' };
  const n = total(sell) + total(buy);
  if (!n) return { ok: false, reason: 'empty' };
  if (n > CARAVAN.lots[route]) return { ok: false, reason: 'lots' };
  for (const [r, k] of entries(sell)) if (s.res[r] < k * lotOf(r)) return { ok: false, reason: 'stock' };
  let cost = CARAVAN.cost, gold = 0;
  for (const [r, k] of entries(buy)) {
    const p = townPrice(s, kind, r, 'buy');
    if (p === null) return { ok: false, reason: 'stock' };
    cost += p * k;
  }
  for (const [r, k] of entries(sell)) gold += townPrice(s, kind, r, 'sell')! * k;
  // in the hanse, no royal tolls on the way (M5)
  if (inHanse(s)) gold = Math.round(gold * HANSE.caravan);
  gold = Math.round(gold * caravanBonus(s));
  if (s.res.gold < cost) return { ok: false, reason: 'gold' };
  const men = escorts(s).slice(0, escort);
  if (escort > CARAVAN.maxEscort || men.length < escort) return { ok: false, reason: 'escort' };
  s.res.gold -= cost;
  for (const [r, k] of entries(sell)) s.res[r] -= k * lotOf(r);
  const d = dayOf(s.tick), days = travelDays(kind, route);
  const id = Math.max(0, ...caravansOf(s).map((c) => c.id), ...s.away.map((v) => v.caravan ?? 0)) + 1;
  for (const v of men) {
    s.villagers.splice(s.villagers.indexOf(v), 1);
    Object.assign(v, { home: null, job: null, work: null, workDist: 0, caravan: id });
    s.away.push(v);
  }
  s.kingdom.caravans.push({
    id, town: kind, route, sell: Object.fromEntries(entries(sell)), buy: Object.fromEntries(entries(buy)), gold,
    escort: men.map((v) => v.id), depart: d, arrive: d + days, back: d + 2 * days,
  });
  return { ok: true };
}

/** Where a caravan is: on the way out or back, and how far along (0..1). */
export function caravanAt(c: Caravan, day: number): { leg: 'out' | 'back'; t: number } {
  const days = c.arrive - c.depart;
  if (day < c.arrive) return { leg: 'out', t: Math.max(0, (day - c.depart) / days) };
  return { leg: 'back', t: Math.min(1, (day - c.arrive) / days) };
}

/** Each day: robbers on the way (rolled when the caravan reaches the town), and the caravans that come home. */
export function dailyCaravans(s: GameState, rng: Rng): void {
  if (!s.kingdom) return;
  const d = dayOf(s.tick);
  for (const c of [...caravansOf(s)]) {
    if (d >= c.arrive && c.robbed === undefined) c.robbed = rng.next() < Math.max(0, CARAVAN.risk[c.route] - CARAVAN.escortCut * c.escort.length);
    if (d < c.back) continue;
    const k = c.robbed ? 0.5 : 1;
    s.res.gold += Math.floor(c.gold * k);
    for (const [r, n] of entries(c.buy)) { const got = Math.floor(n * lotOf(r) * k); s.res[r] += got; if (r === 'spice') s.stats.spiceBought += got; }
    spill(s);
    s.stats.caravans++;
    for (const v of s.away.filter((x) => x.caravan === c.id)) {
      s.away.splice(s.away.indexOf(v), 1);
      delete v.caravan;
      if (c.robbed && rng.next() < CARAVAN.sickChance) v.sick = true;
      s.villagers.push(v);
    }
    s.kingdom.caravans = s.kingdom.caravans.filter((x) => x !== c);
    s.alerts.push({ key: c.robbed ? 'alert.caravan.robbed' : 'alert.caravan.back', params: { town: townOf(s, c.town).name }, day: d });
  }
}
