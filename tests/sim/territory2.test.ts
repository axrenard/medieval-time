import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '../../src/sim/calendar';
import { buyLand, clearCommons, LAND, landDeal } from '../../src/sim/territory';
import { hamletSize } from '../../src/sim/territory';
import { newGame } from '../../src/sim/state';
import type { GameState } from '../../src/sim/types';

const village = () => {
  const s = newGame(1);
  s.rank = 'village';
  s.res = { wood: 100, stone: 100, food: 100, gold: 100, tools: 10 } as GameState['res'];
  return s;
};

describe('a growing territory', () => {
  it('is for villages: a hamlet keeps its land', () => {
    const s = village();
    s.rank = 'hamlet';
    expect(clearCommons(s)).toEqual({ ok: false, reason: 'hamlet' });
    expect(buyLand(s)).toEqual({ ok: false, reason: 'hamlet' });
  });
  it('clears the commons with wood and tools, which the neighbours dislike, once in a while', () => {
    const s = village();
    const land = hamletSize(s), rel = s.neighbors.map((n) => n.relation);
    expect(clearCommons(s)).toEqual({ ok: true });
    expect(hamletSize(s)).toBe(land + LAND.clear.tiles);
    expect(s.res.wood).toBe(100 - LAND.clear.wood);
    expect(s.res.tools).toBe(10 - LAND.clear.tools);
    s.neighbors.forEach((n, i) => expect(n.relation).toBe(rel[i] - 3));
    expect(clearCommons(s)).toEqual({ ok: false, reason: 'cooldown' });
    s.tick += LAND.clear.days * TICKS_PER_DAY;
    expect(clearCommons(s)).toEqual({ ok: true });
  });
  it('buys land from the lord, if he does not scorn us', () => {
    const s = village();
    const land = hamletSize(s);
    s.lord.relation = -40;
    expect(buyLand(s)).toEqual({ ok: false, reason: 'relation' });
    s.lord.relation = 0;
    expect(buyLand(s)).toEqual({ ok: true });
    expect(hamletSize(s)).toBe(land + LAND.buy.tiles);
    expect(s.res.gold).toBe(100 - LAND.buy.gold);
    expect(buyLand(s)).toEqual({ ok: false, reason: 'cooldown' });
  });
  it('from the city on, takes and costs twice as much (Axel, 02/12)', () => {
    const s = village();
    s.rank = 'bourg';
    expect(landDeal(s, 'buy')).toEqual(LAND.buy);
    s.rank = 'city';
    s.res = { wood: 200, stone: 0, food: 0, gold: 200, tools: 20 } as GameState['res'];
    s.lord.relation = 0;
    const land = hamletSize(s);
    expect(clearCommons(s)).toEqual({ ok: true });
    expect(hamletSize(s)).toBe(land + 2 * LAND.clear.tiles);
    expect(s.res.wood).toBe(200 - 2 * LAND.clear.wood);
    expect(s.res.tools).toBe(20 - 2 * LAND.clear.tools);
    expect(buyLand(s)).toEqual({ ok: true });
    expect(hamletSize(s)).toBe(land + 2 * LAND.clear.tiles + 2 * LAND.buy.tiles);
    expect(s.res.gold).toBe(200 - 2 * LAND.buy.gold);
    expect(landDeal(s, 'clear')).toMatchObject({ tiles: 60, wood: 60, tools: 4, days: LAND.clear.days });
  });
});
