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
  it('comes on the first day of summer, in a bourg with its market hall', () => {
    const s = bourg();
    s.buildings.push({ id: s.nextId++, type: 'hall', x: 0, y: 0, built: true, progress: 99 });
    s.tick = DAYS_PER_SEASON * TICKS_PER_DAY;
    dailyMarket(s);
    expect(s.events.scheduled.some((e) => e.id === 'fair') || s.events.pending?.id === 'fair').toBe(true);
    const v = bourg(); v.rank = 'village'; v.tick = s.tick; v.buildings.push({ id: v.nextId++, type: 'hall', x: 0, y: 0, built: true, progress: 99 });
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

describe('the burghers’ tax', () => {
  it('is paid each season by every adult burgher (the stone houses), at the rate the chief sets', async () => {
    const { seasonalBourg, BOURG_TAX } = await import('../../src/sim/bourg');
    const { mouths } = await import('../../src/sim/economy');
    const s = bourg(); s.res.gold = 0; s.taxRate = 'high'; s.flags.council = true;
    for (const b of s.buildings) if (b.type === 'hut') b.type = 'townhouse';
    seasonalBourg(s);
    expect(s.res.gold).toBe(BOURG_TAX.high.gold * mouths(s).adults);
    const v = bourg(); v.rank = 'village'; v.res.gold = 0;
    seasonalBourg(v);
    expect(v.res.gold).toBe(0);
  });
  it('a heavy tax saddens, no tax cheers', async () => {
    const { happinessTarget } = await import('../../src/sim/population');
    const s = bourg(); const v = s.villagers[0];
    // a burgher (they feel the tax they pay): at home in a stone house
    s.buildings.push({ id: 999, type: 'townhouse', x: 0, y: 0, built: true, progress: 0 }); v.home = 999;
    s.flags.council = true;
    s.taxRate = 'high'; const high = happinessTarget(v, s);
    s.taxRate = 'none'; const none = happinessTarget(v, s);
    expect(none).toBeGreaterThan(high);
  });
});

describe('the charter of franchise', () => {
  it('the burghers ask for it once, 16 days after the village became a bourg', async () => {
    const { dailyBourg, CHARTER } = await import('../../src/sim/bourg');
    const s = bourg(); s.bourgDay = 0;
    s.tick = (CHARTER.afterDays - 1) * TICKS_PER_DAY; dailyBourg(s);
    expect(s.events.pending?.id).not.toBe('charter');
    s.tick = CHARTER.afterDays * TICKS_PER_DAY; dailyBourg(s);
    expect(s.events.pending?.id).toBe('charter');
    s.events.pending = null; s.events.history.charter = CHARTER.afterDays;
    s.tick += TICKS_PER_DAY; dailyBourg(s);
    expect(s.events.pending).toBeNull();
  });
  it('granted, bought or refused; refused, the burghers riot later', () => {
    const c = EVENTS.find((e) => e.id === 'charter')!;
    expect(c.choices.map((x) => x.id)).toEqual(['grant', 'buy', 'refuse']);
    expect(c.choices[0].effects).toContainEqual({ flag: 'council', set: true });
    expect(c.choices[2].effects).toContainEqual({ later: 'burghers_riot', days: 8 });
    const riot = EVENTS.find((e) => e.id === 'burghers_riot')!;
    expect(riot.forced).toBe(true);
    // no repression without a charter: the riot always ends with the council
    expect(riot.choices.map((x) => x.id)).toEqual(['yield']);
    expect(riot.choices[0].effects).toContainEqual({ flag: 'council', set: true });
  });
  it('without a council, no burghers’ tax: neither écus nor gloom', async () => {
    const { seasonalBourg } = await import('../../src/sim/bourg');
    const { happinessTarget } = await import('../../src/sim/population');
    const s = bourg(); s.res.gold = 0; s.taxRate = 'high';
    seasonalBourg(s);
    expect(s.res.gold).toBe(0);
    const v = s.villagers[0];
    const high = happinessTarget(v, s);
    s.taxRate = 'none';
    expect(happinessTarget(v, s)).toBe(high);
  });
  it('a council of burghers cheers the bourg', async () => {
    const { happinessTarget } = await import('../../src/sim/population');
    const s = bourg(); const v = s.villagers[0];
    const before = happinessTarget(v, s);
    s.flags.council = true;
    expect(happinessTarget(v, s)).toBeGreaterThan(before);
  });
});
