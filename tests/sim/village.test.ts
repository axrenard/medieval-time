import { describe, expect, it } from 'vitest';
import { BUILDINGS } from '../../src/content/buildings';
import { EVENTS } from '../../src/content/events';
import { FESTIVALS } from '../../src/content/festivals';
import { ageYears, dayOf, TICKS_PER_DAY } from '../../src/sim/calendar';
import { VILLAGE_NOTABLES } from '../../src/content/names';
import { workforce } from '../../src/sim/jobs';
import { byRole } from '../../src/sim/people';
import { deserialize, serialize } from '../../src/sim/save';
import { askHelp, ally, claimLand, gift, intendant, marry, raid, trade } from '../../src/sim/diplomacy';
import { choiceAllowed, dismiss, eligible, resolve } from '../../src/sim/events';
import { findSpot, placeBuilding } from '../../src/sim/build';
import { checkRank } from '../../src/sim/rank';
import { taxAmount } from '../../src/sim/strength';
import { createRng } from '../../src/sim/rng';
import { makeVillager, newGame } from '../../src/sim/state';
import type { BuildingType, GameState } from '../../src/sim/types';
import { fixedRng } from '../helpers';

const def = (id: string) => [...EVENTS, ...FESTIVALS].find((d) => d.id === id)!;
const rich = (s: GameState) => { s.res = { wood: 100, stone: 100, food: 100, gold: 200, tools: 0, wool: 0, cloth: 0, beer: 0, iron: 0, bread: 0, ashlar: 0, hide: 0, fur: 0, paper: 0, spice: 0 }; };

describe('a hamlet deals with its lord only', () => {
  it('cannot deal with the neighbours before it is a village', () => {
    const s = newGame(1);
    rich(s);
    const id = s.neighbors[0].id;
    s.neighbors[0].relation = 60;
    s.res.food = 5;
    for (const r of [trade(s, id, 'wood', 'buy'), gift(s, id), askHelp(s, id, createRng(1)), ally(s, id), marry(s, id, createRng(1)), claimLand(s, id), raid(s, id, createRng(1))])
      expect(r).toEqual({ ok: false, reason: 'hamlet' });
    s.rank = 'village';
    s.res.food = 100;
    expect(trade(s, id, 'wood', 'buy')).toEqual({ ok: true });
  });
  it('hears nothing from the neighbours before it is a village (an overlord still makes demands)', () => {
    const s = newGame(1);
    s.tick = 60 * TICKS_PER_DAY;
    expect(eligible(s, def('border_dispute'))).toBe(false);
    s.rank = 'village';
    expect(eligible(s, def('border_dispute'))).toBe(true);
    s.rank = 'hamlet';
    s.vassalOf = s.neighbors[0].id;
    expect(eligible(s, def('overlord_demand'))).toBe(true);
  });
  it('sells its surplus to the lord’s steward cheaply, buys tools dearly, once a season', () => {
    const s = newGame(1);
    rich(s);
    expect(intendant(s, 'wood', 'sell')).toEqual({ ok: true });
    expect(s.res.wood).toBe(90);
    expect(s.res.gold).toBe(205);
    expect(intendant(s, 'tools', 'buy')).toEqual({ ok: false, reason: 'cooldown' });
    s.tick += 8 * TICKS_PER_DAY;
    expect(intendant(s, 'tools', 'buy')).toEqual({ ok: true });
    expect(s.res.tools).toBe(5);
    expect(s.res.gold).toBe(130);
  });
});

describe('the lord’s letter', () => {
  const ready = () => {
    const s = newGame(1);
    rich(s);
    s.res.tools = 20;
    for (const type of ['chapel', 'storehouse'] as BuildingType[]) {
      const p = findSpot(s, type)!;
      placeBuilding(s, type, p.x, p.y)!.built = true;
      s.buildings.at(-1)!.progress = BUILDINGS[type].workDays;
    }
    s.flags.firstWinter = true;
    const rng = createRng(3);
    while (s.villagers.length < 20) s.villagers.push(makeVillager(s, rng, { ageYears: 20 }));
    s.res.gold = 30;
    return s;
  };
  it('comes when the hamlet is ready: paying 10 écus of fees makes it a village, and the neighbours notice', () => {
    const s = ready();
    checkRank(s);
    expect(s.rank).toBe('hamlet');
    expect(s.events.pending?.id).toBe('lord_letter');
    resolve(s, fixedRng([0.5]), EVENTS, 'pay');
    expect(s.rank).toBe('village');
    expect(s.res.gold).toBe(20);
    expect(s.chronicle.some((e) => e.key === 'chronicle.rank.village')).toBe(true);
    expect(s.events.scheduled.some((e) => e.id === 'rank_village')).toBe(true);
  });
  it('cannot be paid without 10 écus, and comes back a week after being put off', () => {
    const s = ready();
    s.res.gold = 5;
    checkRank(s);
    const letter = def('lord_letter');
    expect(choiceAllowed(s, letter, letter.choices.find((c) => c.id === 'pay')!)).toBe(false);
    resolve(s, fixedRng([0.5]), EVENTS, 'later');
    dismiss(s);
    s.tick += 3 * TICKS_PER_DAY;
    checkRank(s);
    expect(s.events.pending).toBeNull();
    s.tick += 8 * TICKS_PER_DAY;
    checkRank(s);
    expect(s.events.pending?.id).toBe('lord_letter');
  });
});

describe('great feasts', () => {
  it('are for villages only: a hamlet holds a modest feast', () => {
    const s = newGame(1);
    rich(s);
    const feast = def('feast');
    const grand = feast.choices.find((c) => c.id === 'grand')!;
    const modest = feast.choices.find((c) => c.id === 'modest')!;
    expect(choiceAllowed(s, feast, modest)).toBe(true);
    expect(choiceAllowed(s, feast, grand)).toBe(false);
    s.rank = 'village';
    expect(choiceAllowed(s, feast, grand)).toBe(true);
  });
});

describe('the lord’s tax', () => {
  it('asks a hamlet half as many écus as a village (grain unchanged)', () => {
    const s = newGame(1);
    s.lord.temper = 'fair';
    const n = s.villagers.length;
    expect(taxAmount(s)).toEqual({ gold: n, food: 3 * n });
    s.rank = 'village';
    expect(taxAmount(s)).toEqual({ gold: 2 * n, food: 3 * n });
  });
});

describe('the priest', () => {
  const ready = () => {
    const s = newGame(1);
    rich(s);
    s.res.tools = 20;
    for (const type of ['chapel', 'storehouse'] as BuildingType[]) {
      const p = findSpot(s, type)!;
      placeBuilding(s, type, p.x, p.y)!.built = true;
    }
    s.flags.firstWinter = true;
    const rng = createRng(3);
    while (s.villagers.length < 20) s.villagers.push(makeVillager(s, rng, { ageYears: 20 }));
    return s;
  };
  it('comes with the lord’s letter: the 10 écus pay his coming, and he does not work', () => {
    const s = ready();
    s.res.gold = 30;
    checkRank(s);
    resolve(s, fixedRng([0.5]), EVENTS, 'pay');
    const priest = byRole(s, 'priest')!;
    expect(priest.name).toBe(VILLAGE_NOTABLES.priest.name);
    expect(ageYears(priest.birthDay, dayOf(s.tick))).toBeGreaterThanOrEqual(18);
    expect(workforce(s)).not.toContain(priest);
    const home = s.buildings.find((b) => b.id === priest.home);
    expect(home?.type).toBe('hut'); // the village gives him a hut of his own
    expect(home?.built).toBe(true);
    expect(s.rank).toBe('village');
  });
  it('brings events of his own, only once he is there', () => {
    const s = ready();
    s.rank = 'village';
    s.tick = 120 * TICKS_PER_DAY;
    const tithe = def('priest_tithe');
    expect(eligible(s, tithe)).toBe(false);
    s.villagers.push(makeVillager(s, createRng(1), { ageYears: 50, sex: 'm', name: 'Bérenger', role: 'priest' }));
    expect(eligible(s, tithe)).toBe(true);
  });
  it('is given to a village saved before he existed', () => {
    const g = newGame(1);
    g.rank = 'village';
    const back = deserialize(serialize(g));
    expect(byRole(back, 'priest')?.name).toBe(VILLAGE_NOTABLES.priest.name);
    expect(byRole(deserialize(serialize(newGame(1))), 'priest')).toBeNull();
  });
});
