import { dayOf, DAYS_PER_SEASON, DAYS_PER_YEAR, seasonOf } from './calendar';
import { BASE_PRICE, lotOf, type ActionResult } from './diplomacy';
import { trigger } from './events';
import { MARKET_SHARE } from './strength';
import { BRIDGE_SELL, bridged, builtHere } from './road';
import { atLeast, type GameState, type Resource } from './types';
import { inHanse } from './hanse';
import { buffActive } from './buffs';
import { storageCapacity } from './economy';

export type Goods = Exclude<Resource, 'gold'>;
export const MARKET_GOODS: Goods[] = ['food', 'wood', 'stone', 'tools', 'wool', 'cloth', 'beer', 'iron', 'bread', 'ashlar', 'spice'];
/** Spices come from far away: the market sells them twice as dear (from the rank of town) and never buys them. */
export const SPICE_DEAR = 2;

/**
 * The bourg's market: no waiting, but each lot sold lowers that good's price (and each lot bought raises it);
 * prices come back towards the usual a little every day. The lord takes a share of the sales with his tax.
 */
export const MARKET = { buy: 1.2, sell: 0.8, step: 0.08, recover: 0.03, floor: 0.4, ceil: 1.8, lordShare: MARKET_SHARE,
  /** with a market hall on the royal road: better prices both ways */
  hall: { buy: 1.1, sell: 0.9 },
};
/** How much a lot moves the price: half as much with a port (the boats take big lots). */
const step = (s: GameState) => MARKET.step * (builtHere(s, 'port') ? 0.5 : 1);

const market = (s: GameState) => (s.market ??= { prices: {}, sales: 0 });

export function marketPrice(s: GameState, res: Goods, side: 'buy' | 'sell'): number {
  const base = res === 'food' && seasonOf(dayOf(s.tick)) === 3 ? 20 : BASE_PRICE[res];
  const k = (builtHere(s, 'hall') ? MARKET.hall[side] : MARKET[side]) * (side === 'sell' && bridged(s) ? BRIDGE_SELL : 1);
  // the hanse's ships bring the spices: no more double price (M5)
  return Math.max(1, Math.round(base * (market(s).prices[res] ?? 1) * k * (res === 'spice' && !inHanse(s) && !s.flags.court_lighthouse && !s.flags.court_league ? SPICE_DEAR : 1)));
}

export function marketTrade(s: GameState, res: Goods, side: 'buy' | 'sell'): ActionResult {
  if (!atLeast(s.rank, 'bourg')) return { ok: false, reason: 'rank' };
  if (res === 'spice' && !atLeast(s.rank, 'city')) return { ok: false, reason: 'rank' };
  if (res === 'spice' && side === 'sell') return { ok: false, reason: 'spiceSell' };
  const m = market(s), p = marketPrice(s, res, side), lot = lotOf(res), f = m.prices[res] ?? 1;
  if (side === 'buy') {
    if (s.res.gold < p) return { ok: false, reason: 'gold' };
    // tools take no room in the storehouse
    if (res !== 'tools' && s.res[res] + lot > storageCapacity(s)) return { ok: false, reason: 'storage' };
    s.res.gold -= p;
    s.res[res] += lot;
    if (res === 'spice') s.stats.spiceBought += lot;
    m.prices[res] = Math.min(MARKET.ceil, f + step(s));
  } else {
    if (s.res[res] < lot) return { ok: false, reason: 'stock' };
    s.res[res] -= lot;
    s.res.gold += p;
    m.sales += p;
    m.prices[res] = Math.max(MARKET.floor, f - step(s));
  }
  return { ok: true };
}

/** Prices drift back to the usual; the fair comes on the first day of summer. */
export function dailyMarket(s: GameState): void {
  if (!atLeast(s.rank, 'bourg')) return;
  const m = market(s);
  for (const [r, f] of Object.entries(m.prices) as [Goods, number][])
  {
    // the hall's caravans bring the prices back twice as fast
    const rec = MARKET.recover * (builtHere(s, 'hall') ? 2 : 1) * (buffActive(s, 'court_coin') ? 2 : 1);
    m.prices[r] = Math.abs(f - 1) <= rec ? 1 : f + Math.sign(1 - f) * rec;
  }
  // the summer fair is held at the market hall
  if (builtHere(s, 'hall') && dayOf(s.tick) % DAYS_PER_YEAR === DAYS_PER_SEASON) trigger(s, 'fair');
}
