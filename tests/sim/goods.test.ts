import { describe, expect, it } from 'vitest';
import { BASE_PRICE } from '../../src/sim/diplomacy';
import { MARKET, marketPrice, marketTrade } from '../../src/sim/market';
import { deserialize, serialize } from '../../src/sim/save';
import { newGame } from '../../src/sim/state';
import { CITY_GOODS, GOODS, RESOURCES } from '../../src/sim/types';

describe('the goods of the town', () => {
  it('hides, furs, paper and spices: at nought in a new game and in an older save', () => {
    expect(CITY_GOODS).toEqual(['hide', 'fur', 'paper', 'spice']);
    for (const r of CITY_GOODS) { expect(RESOURCES).toContain(r); expect(GOODS).toContain(r); }
    const s = newGame(3);
    for (const r of CITY_GOODS) expect(s.res[r]).toBe(0);
    const old = JSON.parse(serialize(s));
    for (const r of CITY_GOODS) delete old.res[r];
    const back = deserialize(JSON.stringify(old));
    for (const r of CITY_GOODS) expect(back.res[r]).toBe(0);
  });
  it('spices are dear at the market, from the rank of town, and the market does not buy them', () => {
    const s = newGame(3);
    s.rank = 'bourg'; s.res.gold = 1000;
    expect(marketTrade(s, 'spice', 'buy')).toEqual({ ok: false, reason: 'rank' });
    s.rank = 'city';
    expect(marketPrice(s, 'spice', 'buy')).toBe(Math.round(BASE_PRICE.spice * MARKET.buy * 2));
    expect(marketTrade(s, 'spice', 'buy').ok).toBe(true);
    expect(s.res.spice).toBe(10);
    expect(marketTrade(s, 'spice', 'sell')).toEqual({ ok: false, reason: 'spiceSell' });
  });
});
