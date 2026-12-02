import { describe, expect, it } from 'vitest';
import { WAREHOUSE_COST } from '../../src/content/balance';
import { BUILDINGS } from '../../src/content/buildings';
import { upgradeStorehouse } from '../../src/sim/build';
import { storageCapacity } from '../../src/sim/economy';
import { newGame } from '../../src/sim/state';
import type { Building, Rank } from '../../src/sim/types';

const town = (rank: Rank) => {
  const s = newGame(1);
  s.rank = rank;
  s.res = { ...s.res, wood: 200, stone: 200, ashlar: 200, tools: 20 };
  const b: Building = { id: s.nextId++, type: 'storehouse', x: 0, y: 0, built: true, progress: 5 };
  s.buildings.push(b);
  return { s, b };
};

describe('the great storehouse (Axel, 02/12)', () => {
  it('is a storehouse enlarged in a town, for its price, and holds more', () => {
    const { s, b } = town('city');
    const cap = storageCapacity(s), wood = s.res.wood, ashlar = s.res.ashlar, tools = s.res.tools;
    expect(upgradeStorehouse(s, b.id)).toEqual({ ok: true });
    expect(b.type).toBe('warehouse');
    expect(BUILDINGS.warehouse.storage).toBeGreaterThan(BUILDINGS.storehouse.storage!);
    expect(storageCapacity(s)).toBe(cap - BUILDINGS.storehouse.storage! + BUILDINGS.warehouse.storage!);
    expect([s.res.wood, s.res.ashlar, s.res.tools]).toEqual([wood - WAREHOUSE_COST.wood, ashlar - WAREHOUSE_COST.ashlar, tools - WAREHOUSE_COST.tools]);
  });
  it('waits for the town, and for the means', () => {
    const { s, b } = town('bourg');
    expect(upgradeStorehouse(s, b.id)).toEqual({ ok: false, reason: 'rank' });
    s.rank = 'city';
    s.res.ashlar = 0;
    expect(upgradeStorehouse(s, b.id)).toEqual({ ok: false, reason: 'cost' });
    expect(b.type).toBe('storehouse');
    expect(upgradeStorehouse(s, s.buildings.find((x) => x.type === 'council')!.id)).toEqual({ ok: false, reason: 'notStore' });
  });
});
