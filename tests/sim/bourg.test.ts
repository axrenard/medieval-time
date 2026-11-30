import { describe, expect, it } from 'vitest';
import { EVENTS } from '../../src/content/events';
import { DAYS_PER_SEASON, TICKS_PER_DAY } from '../../src/sim/calendar';
import { applyEffects } from '../../src/sim/events';
import { dailyMarket, MARKET, marketPrice, marketTrade } from '../../src/sim/market';
import { taxAmount } from '../../src/sim/strength';
import { newGame } from '../../src/sim/state';
import type { GameState } from '../../src/sim/types';
import { fixedRng } from '../helpers';

const bourg = (): GameState => {
  const s = newGame(1);
  s.rank = 'bourg';
  s.res.gold = 500; s.res.food = 100; s.res.cloth = 40;
  return s;
};

describe('the market of a bourg', () => {
  it('is closed to a village', () => {
    const s = bourg(); s.rank = 'village';
    expect(marketTrade(s, 'food', 'sell')).toEqual({ ok: false, reason: 'rank' });
  });
  it('sells a lot, with no waiting, and each lot sold lowers the price', () => {
    const s = bourg();
    const p1 = marketPrice(s, 'cloth', 'sell');
    expect(marketTrade(s, 'cloth', 'sell').ok).toBe(true);
    expect(s.res.cloth).toBe(30);
    expect(s.res.gold).toBe(500 + p1);
    const p2 = marketPrice(s, 'cloth', 'sell');
    expect(p2).toBeLessThan(p1);
    expect(marketTrade(s, 'cloth', 'sell').ok).toBe(true);
  });
  it('buying costs more than selling brings, and raises the price', () => {
    const s = bourg();
    const buy = marketPrice(s, 'iron', 'buy');
    expect(buy).toBeGreaterThan(marketPrice(s, 'iron', 'sell'));
    expect(marketTrade(s, 'iron', 'buy').ok).toBe(true);
    expect(s.res.iron).toBe(10);
    expect(marketPrice(s, 'iron', 'buy')).toBeGreaterThan(buy);
  });
  it('refuses without stock or gold', () => {
    const s = bourg(); s.res.gold = 0;
    expect(marketTrade(s, 'wool', 'sell').reason).toBe('stock');
    expect(marketTrade(s, 'tools', 'buy').reason).toBe('gold');
  });
  it('prices never fall below a floor, and come back day after day', () => {
    const s = bourg(); s.res.cloth = 1000;
    for (let i = 0; i < 30; i++) marketTrade(s, 'cloth', 'sell');
    expect(s.market!.prices.cloth).toBeCloseTo(MARKET.floor);
    const low = marketPrice(s, 'cloth', 'sell');
    for (let i = 0; i < 10; i++) dailyMarket(s);
    expect(marketPrice(s, 'cloth', 'sell')).toBeGreaterThan(low);
    for (let i = 0; i < 100; i++) dailyMarket(s);
    expect(s.market!.prices.cloth).toBeCloseTo(1);
  });
  it('the lord takes a tenth of the sales with his tax, then the count starts again', () => {
    const s = bourg();
    const before = taxAmount(s).gold;
    marketTrade(s, 'cloth', 'sell'); marketTrade(s, 'cloth', 'sell');
    expect(taxAmount(s).gold).toBe(before + Math.round(s.market!.sales * MARKET.lordShare));
    applyEffects(s, fixedRng([0.5]), [{ tax: 'gold' }], { id: 'x', subject: null, choice: null, outcome: null, neighbor: null });
    expect(s.market!.sales).toBe(0);
  });
});

describe('the yearly fair', () => {
  it('comes on the first day of summer, in a bourg only', () => {
    const s = bourg();
    s.tick = DAYS_PER_SEASON * TICKS_PER_DAY;
    dailyMarket(s);
    expect(s.events.scheduled.some((e) => e.id === 'fair') || s.events.pending?.id === 'fair').toBe(true);
    const v = bourg(); v.rank = 'village'; v.tick = s.tick;
    dailyMarket(v);
    expect(v.events.scheduled.some((e) => e.id === 'fair') || v.events.pending?.id === 'fair').toBe(false);
  });
  it('is an event with something to buy and something to sell', () => {
    const fair = EVENTS.find((e) => e.id === 'fair')!;
    expect(fair.forced).toBe(true);
    expect(fair.choices.map((c) => c.id)).toEqual(expect.arrayContaining(['spices', 'cloth', 'stroll']));
  });
});

describe('the merchant', () => {
  it('settles when the village becomes a bourg', () => {
    const rb = EVENTS.find((e) => e.id === 'rank_bourg')!;
    expect(rb.choices[0].effects).toContainEqual({ settle: 'merchant' });
  });
});
