import { describe, expect, it } from 'vitest';
import { BUILDINGS } from '../../src/content/buildings';
import { EVENTS } from '../../src/content/events';
import { BOURG_LIFE } from '../../src/content/eventsBourg';
import { CITY, cityGoal } from '../../src/sim/bourg';
import { findSpot, placeBuilding } from '../../src/sim/build';
import { applyEffects } from '../../src/sim/events';
import { workforce } from '../../src/sim/jobs';
import { checkRank } from '../../src/sim/rank';
import { newGame } from '../../src/sim/state';
import { ourStrength } from '../../src/sim/strength';
import type { BuildingType, GameState, PendingEvent } from '../../src/sim/types';
import { fixedRng } from '../helpers';

const bourg = (): GameState => {
  const s = newGame(1);
  s.rank = 'bourg';
  for (const n of s.neighbors) n.absorbed = 'union';
  s.res.gold = 1000; s.res.ashlar = 300; s.res.tools = 50; s.res.wood = 500;
  return s;
};
const ev: PendingEvent = { id: 'x', subject: null, choice: null, outcome: null, neighbor: null };
const put = (s: GameState, type: BuildingType) => {
  const p = findSpot(s, type, true)!;
  const b = placeBuilding(s, type, p.x, p.y)!;
  b.built = true; b.progress = BUILDINGS[type].workDays;
  return b;
};

describe('the bourg’s threats', () => {
  it('a fire burns a lived-in home down to a ruin', () => {
    const s = bourg();
    const homes = () => s.buildings.filter((b) => (b.type === 'hut' || b.type === 'house') && b.built && !b.ruined).length;
    const before = homes();
    applyEffects(s, fixedRng([0.3]), [{ fire: 1 }], ev);
    expect(homes()).toBe(before - 1);
    expect(s.buildings.some((b) => b.type === 'hut' && b.ruined)).toBe(true);
  });
  it('brigands are fought like a battle', () => {
    const s = bourg();
    applyEffects(s, fixedRng([0.5]), [{ battle: 'brigands', then: [{ res: 'gold', add: 30 }], otherwise: [{ res: 'gold', add: -30 }] }], ev);
    expect(s.res.gold).toBe(ourStrength(s) > 14 ? 1030 : 970);
  });
  it('a rival market drags our prices down', () => {
    const s = bourg();
    applyEffects(s, fixedRng([0.5]), [{ market: 0.8 }], ev);
    expect(s.market!.prices.cloth).toBeCloseTo(0.8);
    expect(s.market!.prices.food).toBeCloseTo(0.8);
  });
  it('a burghers’ militia: one more man at arms for every four adults', () => {
    const s = bourg();
    const before = ourStrength(s);
    s.flags.militia = true;
    expect(ourStrength(s)).toBe(before + Math.floor(workforce(s).length / 4));
  });
});

describe('the bourg’s events', () => {
  it('about twenty, the random ones for a bourg only', () => {
    expect(BOURG_LIFE.length).toBeGreaterThanOrEqual(18);
    for (const e of BOURG_LIFE.filter((x) => !x.forced)) expect(e.when, e.id).toContainEqual({ rank: 'bourg' });
  });
  it('the merchant lends, and wants his money back', () => {
    const loan = EVENTS.find((e) => e.id === 'merchant_loan')!;
    expect(loan.choices[0].effects).toContainEqual({ later: 'merchant_repay', days: 16 });
    expect(EVENTS.find((e) => e.id === 'merchant_repay')?.forced).toBe(true);
  });
});

describe('towards the town', () => {
  const ready = () => {
    const s = bourg();
    while (s.villagers.length < CITY.pop) s.villagers.push({ ...s.villagers[s.villagers.length - 1], id: s.nextId++ });
    s.flags.wall = true; s.flags.council = true;
    put(s, 'church');
    for (let i = 0; i < CITY.guilds; i++) put(s, 'guild');
    return s;
  };
  it('the goal lists what is missing', () => {
    const s = bourg();
    const goal = cityGoal(s);
    expect(goal.map((g) => g.id)).toEqual(['pop', 'wall', 'church', 'guilds', 'council']);
    expect(goal.every((g) => !g.done)).toBe(true);
    expect(cityGoal(ready()).every((g) => g.done)).toBe(true);
  });
  it('a bourg that has it all becomes a town', () => {
    const s = ready();
    checkRank(s);
    expect(s.rank).toBe('city');
    expect(s.events.pending?.id).toBe('rank_city');
    const b = bourg();
    checkRank(b);
    expect(b.rank).toBe('bourg');
  });
});

describe('the king', () => {
  it('rules from the start, and the lord of an old save becomes a king', async () => {
    const { LORD_NAMES } = await import('../../src/content/names');
    const { deserialize, serialize } = await import('../../src/sim/save');
    expect(LORD_NAMES.every((n) => !/^(Sire|Dame) /.test(n))).toBe(true);
    const s = newGame(5);
    expect(LORD_NAMES).toContain(s.lord.name);
    s.lord.name = 'Sire Bérenger de Montfaucon';
    expect(LORD_NAMES).toContain(deserialize(serialize(s)).lord.name);
  });
  it('the chief of a bourg is named its lord in the chronicle', () => {
    const s = bourg(); s.rank = 'village';
    checkRank(s);
    expect(s.rank).toBe('bourg');
    expect(s.chronicle.at(-1)?.params?.chief).toBeTruthy();
  });
});

describe('the king’s tax in a bourg', () => {
  it('is paid in écus only: no more grain', async () => {
    const { dailyDiplomacy } = await import('../../src/sim/diplomacy');
    const s = bourg();
    s.tick = 20 * 30; s.events.history.lord_envoy = 12;
    dailyDiplomacy(s);
    expect(s.events.pending?.id).toBe('royal_tax');
    const ev = EVENTS.find((e) => e.id === 'royal_tax')!;
    expect(ev.choices.map((c) => c.id)).toEqual(['gold', 'plead', 'refuse']);
    const v = newGame(1); v.rank = 'village'; v.tick = 20 * 30; v.events.history.lord_envoy = 12;
    dailyDiplomacy(v);
    expect(v.events.pending?.id).toBe('lord_tax');
  });
});

describe('the village feast in a bourg', () => {
  it('can be held when every neighbour is joined to the bourg (no neighbour left to invite)', async () => {
    const { organise } = await import('../../src/sim/festivals');
    const s = bourg(); s.res.food = 100;
    const r = organise(s, fixedRng([0.5]), 'feast', 'modest');
    expect(r.ok).toBe(true);
    expect(s.res.food).toBe(80);
  });
});
describe('the grand feast in a bourg', () => {
  it('brings in the people of a village joined to the bourg', async () => {
    const { organise } = await import('../../src/sim/festivals');
    const s = bourg(); s.res.food = 100;
    expect(organise(s, fixedRng([0.5]), 'feast', 'grand').ok).toBe(true);
    expect(s.neighbors.map((n) => n.id)).toContain(s.events.pending?.neighbor);
  });
});
