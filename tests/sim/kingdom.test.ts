import { describe, expect, it } from 'vitest';
import { CITY } from '../../src/sim/bourg';
import { findSpot, placeBuilding } from '../../src/sim/build';
import { ensureKingdom, foundKingdom, TOWN_KINDS, TOWNS, townOf, townRelation } from '../../src/sim/kingdom';
import { checkRank } from '../../src/sim/rank';
import { deserialize, serialize } from '../../src/sim/save';
import { newGame } from '../../src/sim/state';
import { atLeast, RANKS, type BuildingType, type GameState } from '../../src/sim/types';

const put = (s: GameState, type: BuildingType) => { const p = findSpot(s, type, true)!; placeBuilding(s, type, p.x, p.y)!.built = true; };
/** A bourg that has all it needs to become a town. */
const ready = () => {
  const s = newGame(3);
  s.rank = 'bourg';
  s.res.gold = 1000; s.res.ashlar = 300; s.res.tools = 50; s.res.wood = 500;
  while (s.villagers.length < CITY.pop) s.villagers.push({ ...s.villagers[s.villagers.length - 1], id: s.nextId++ });
  s.flags.wall = true; s.flags.council = true;
  put(s, 'church');
  for (let i = 0; i < CITY.guilds; i++) put(s, 'guild');
  return s;
};

describe('the kingdom', () => {
  it('four towns: a port, a fort, a mine and the capital, named from the seed', () => {
    const k = foundKingdom(newGame(3));
    expect(k.towns.map((t) => t.kind)).toEqual(['port', 'fort', 'mine', 'capital']);
    expect(new Set(k.towns.map((t) => t.name)).size).toBe(4);
    expect(k.towns.every((t) => t.status === 'free')).toBe(true);
    expect(k.foreign.length).toBeGreaterThan(0);
    expect(foundKingdom(newGame(3))).toEqual(k);
    expect(foundKingdom(newGame(4))).not.toEqual(k);
    expect(TOWN_KINDS).toEqual(['port', 'fort', 'mine', 'capital']);
  });
  it('the fort is stronger than the port, and the capital strongest of all', () => {
    expect(TOWNS.fort.strength).toBeGreaterThan(TOWNS.port.strength);
    for (const k of TOWN_KINDS) if (k !== 'capital') expect(TOWNS.capital.strength).toBeGreaterThan(TOWNS[k].strength);
  });
  it('the capital feels as the king does', () => {
    const s = newGame(3);
    s.rank = 'city';
    ensureKingdom(s);
    s.lord.relation = 37;
    expect(townRelation(s, townOf(s, 'capital'))).toBe(37);
  });
  it('comes with the town', () => {
    const s = ready();
    expect(s.kingdom).toBeUndefined();
    checkRank(s);
    expect(s.rank).toBe('city');
    expect(s.kingdom?.towns).toHaveLength(4);
  });
  it('is founded once, and only for a town', () => {
    const s = newGame(3);
    s.rank = 'bourg';
    ensureKingdom(s);
    expect(s.kingdom).toBeUndefined();
    s.rank = 'city';
    ensureKingdom(s);
    const k = s.kingdom!;
    k.towns[0].relation = 99;
    ensureKingdom(s);
    expect(s.kingdom).toBe(k);
    expect(s.kingdom!.towns[0].relation).toBe(99);
  });
  it('a town saved before the kingdom gets it on loading, and keeps it after', () => {
    const s = newGame(3);
    s.rank = 'city';
    const old = deserialize(serialize(s));
    expect(old.kingdom?.towns).toHaveLength(4);
    expect(deserialize(serialize(old)).kingdom).toEqual(old.kingdom);
  });
  it('the rank of kingdom comes after the town', () => {
    expect(RANKS.at(-1)).toBe('kingdom');
    expect(atLeast('kingdom', 'city')).toBe(true);
  });
});
