import { describe, expect, it } from 'vitest';
import { newGame } from '../../src/sim/state';

describe('founding diplomacy', () => {
  it('gives the hamlet a lord and one neighbour per direction', () => {
    const s = newGame(1);
    s.rank = 'village'; // neighbours deal with villages only
    expect(s.lord.name.length).toBeGreaterThan(0);
    expect(s.lord.relation).toBe(0);
    expect(s.neighbors).toHaveLength(s.map.neighborDirs.length);
    expect(new Set(s.neighbors.map((n) => n.name)).size).toBe(s.neighbors.length);
    for (const n of s.neighbors) {
      expect(n.relation).toBeGreaterThanOrEqual(0);
      expect(n.relation).toBeLessThanOrEqual(20);
      expect(n.strength).toBeGreaterThanOrEqual(8);
      expect(n.allied).toBe(false);
    }
    expect(s.vassalOf).toBeNull();
  });
});

import { addRelation, ally, askHelp, breakAlliance, buyFreedom, gift, marry, ourStrength, price, raid, relationLabel, seasonalDiplomacy, trade, waitDays, WARLIKE } from '../../src/sim/diplomacy';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '../../src/sim/calendar';
import { fixedRng } from '../helpers';

describe('relations', () => {
  it('labels and bounds relations', () => {
    expect(relationLabel(-50)).toBe('scorn');
    expect(relationLabel(-15)).toBe('displeased');
    expect(relationLabel(0)).toBe('neutral');
    expect(relationLabel(15)).toBe('kind');
    expect(relationLabel(50)).toBe('protects');
    const s = newGame(1);
    s.rank = 'village'; // neighbours deal with villages only
    addRelation(s.lord, 500);
    expect(s.lord.relation).toBe(100);
  });
  it('grows stronger with a palisade and an ally', () => {
    const s = newGame(1);
    s.rank = 'village'; // neighbours deal with villages only
    const base = ourStrength(s);
    s.flags.palisade = true;
    expect(ourStrength(s)).toBe(base + 4);
    s.neighbors[0].allied = true;
    expect(ourStrength(s)).toBe(base + 4 + s.neighbors[0].strength / 2);
  });
});

describe('trade', () => {
  it('sells cheaper to the hamlet as the neighbour grows fond of it', () => {
    const s = newGame(1);
    s.rank = 'village'; // neighbours deal with villages only
    const n = s.neighbors[0];
    n.temper = 'friendly';
    n.relation = 0;
    const cold = price(s, n, 'food', 'buy');
    n.relation = 60;
    expect(price(s, n, 'food', 'buy')).toBeLessThan(cold);
  });
  it('needs the gold, and waits between deals', () => {
    const s = newGame(1);
    s.rank = 'village'; // neighbours deal with villages only
    s.res.gold = 0;
    expect(trade(s, 0, 'food', 'buy')).toEqual({ ok: false, reason: 'gold' });
    s.res.gold = 100;
    const food = s.res.food = 100;
    expect(trade(s, 0, 'food', 'buy').ok).toBe(true);
    expect(s.res.food).toBe(food + 10);
    expect(trade(s, 0, 'food', 'buy')).toEqual({ ok: false, reason: 'cooldown' });
  });
});

describe('actions', () => {
  it('cannot buy friendship with gift after gift', () => {
    const s = newGame(1);
    s.rank = 'village'; // neighbours deal with villages only
    const r = s.neighbors[0].relation;
    expect(gift(s, 0).ok).toBe(true);
    expect(s.neighbors[0].relation).toBeGreaterThan(r);
    expect(gift(s, 0)).toEqual({ ok: false, reason: 'cooldown' });
  });
  it('allies only with a good friend', () => {
    const s = newGame(1);
    s.rank = 'village'; // neighbours deal with villages only
    s.neighbors[0].relation = 30;
    expect(ally(s, 0)).toEqual({ ok: false, reason: 'relation' });
    s.neighbors[0].relation = 45;
    expect(ally(s, 0).ok).toBe(true);
    expect(s.neighbors[0].allied).toBe(true);
    expect(s.chronicle.some((e) => e.key === 'chronicle.ally')).toBe(true);
  });
  it('an alliance can be broken, but not before a year has passed; the ally takes it ill', () => {
    const s = newGame(1);
    s.rank = 'village';
    const n = s.neighbors[0];
    expect(breakAlliance(s, 0)).toEqual({ ok: false, reason: 'notAlly' });
    n.relation = 50;
    ally(s, 0);
    expect(waitDays(s, n, 'breakAlly')).toBe(DAYS_PER_YEAR);
    expect(breakAlliance(s, 0)).toEqual({ ok: false, reason: 'cooldown' });
    expect(n.allied).toBe(true);
    s.tick += DAYS_PER_YEAR * TICKS_PER_DAY;
    expect(breakAlliance(s, 0).ok).toBe(true);
    expect(n.allied).toBe(false);
    expect(n.relation).toBe(30);
    expect(s.chronicle.some((e) => e.key === 'chronicle.ally.broken')).toBe(true);
  });
  it('marries one of ours away and welcomes one of theirs', () => {
    const s = newGame(1);
    s.rank = 'village'; // neighbours deal with villages only
    s.neighbors[1].relation = 25;
    const count = s.villagers.length;
    const ordinary = s.villagers.filter((v) => v.role === null && v.spouse === null && v.parents.length === 0 && s.tick - v.birthDay > 0);
    expect(marry(s, 1, fixedRng([0.1])).ok).toBe(true);
    expect(s.villagers.length).toBe(count);
    expect(ordinary.some((v) => !s.villagers.includes(v))).toBe(true);
    expect(s.neighbors[1].relation).toBe(45);
  });
  it('helps only in a crisis', () => {
    const s = newGame(1);
    s.rank = 'village'; // neighbours deal with villages only
    expect(askHelp(s, 0, fixedRng([0]))).toEqual({ ok: false, reason: 'noNeed' });
    s.res.food = 5;
    s.neighbors[0].relation = 60;
    expect(askHelp(s, 0, fixedRng([0])).ok).toBe(true);
    expect(s.res.food).toBe(45);
  });
  it('raids, wins and brings reprisals', () => {
    const s = newGame(1);
    s.rank = 'village'; // neighbours deal with villages only
    s.neighbors[0].strength = 5;
    const food = s.res.food = 100;
    expect(raid(s, 0, fixedRng([0.99, 0])).ok).toBe(true);
    expect(s.res.food).toBe(food + 15);
    expect(s.events.scheduled.some((e) => e.id === 'neighbor_raid' && e.neighbor === 0)).toBe(true);
  });
  it('makes a vassal pay a tenth, never below zero', () => {
    const s = newGame(1);
    s.rank = 'village'; // neighbours deal with villages only
    s.vassalOf = 0;
    s.res = { wood: 55, stone: 0, food: 100, gold: 9, tools: 0, wool: 0, cloth: 0, beer: 0, iron: 0, bread: 0, ashlar: 0, hide: 0, fur: 0, paper: 0, spice: 0 };
    s.tick = 8 * TICKS_PER_DAY;
    seasonalDiplomacy(s, fixedRng([0.5]));
    expect(s.res).toEqual({ wood: 50, stone: 0, food: 90, gold: 9, tools: 0, wool: 0, cloth: 0, beer: 0, iron: 0, bread: 0, ashlar: 0, hide: 0, fur: 0, paper: 0, spice: 0 });
  });
  it('buys freedom only with sixty gold', () => {
    const s = newGame(1);
    s.rank = 'village'; // neighbours deal with villages only
    s.vassalOf = 1;
    s.res.gold = 59;
    expect(buyFreedom(s)).toEqual({ ok: false, reason: 'gold' });
    s.res.gold = 60;
    expect(buyFreedom(s).ok).toBe(true);
    expect(s.vassalOf).toBeNull();
  });
});

describe('neighbours have a nature', () => {
  it('drift toward friendship or hostility according to their temper', () => {
    const s = newGame(1);
    s.rank = 'village'; // neighbours deal with villages only
    s.neighbors[0].temper = 'friendly'; s.neighbors[0].relation = 0;
    s.neighbors[1].temper = 'warlike'; s.neighbors[1].relation = 0;
    for (let season = 0; season < 8; season++) seasonalDiplomacy(s, fixedRng([0.5]));
    expect(s.neighbors[0].relation).toBeGreaterThanOrEqual(20);
    expect(s.neighbors[1].relation).toBeLessThanOrEqual(-20);
  });
});

describe('the warlike neighbours', () => {
  const warlike = () => {
    const s = newGame(1);
    s.rank = 'village';
    for (const m of s.neighbors) m.temper = 'fair';
    const n = s.neighbors[1];
    n.temper = 'warlike';
    return { s, n };
  };
  const raids = (s: ReturnType<typeof newGame>, id: number) => s.events.scheduled.filter((e) => e.id === 'neighbor_raid' && e.neighbor === id).length;
  it('turn hostile within two years, and grow bitterer', () => {
    const { s, n } = warlike();
    n.relation = 20;
    for (let season = 0; season < 7; season++) seasonalDiplomacy(s, fixedRng([0.99]));
    expect(n.relation).toBeLessThanOrEqual(-20);
    for (let season = 0; season < 8; season++) seasonalDiplomacy(s, fixedRng([0.99]));
    expect(n.relation).toBe(WARLIKE.leaning);
  });
  it('come to raid on their own once hostile, never twice at once', () => {
    const { s, n } = warlike();
    n.relation = -40;
    seasonalDiplomacy(s, fixedRng([0.01]));
    expect(raids(s, n.id)).toBe(1);
    seasonalDiplomacy(s, fixedRng([0.01]));
    expect(raids(s, n.id)).toBe(1);
  });
  it('leave a hamlet alone (it deals with the king only), and do not raid while friendly or joined to us', () => {
    const { s, n } = warlike();
    n.relation = -40;
    s.rank = 'hamlet';
    seasonalDiplomacy(s, fixedRng([0.01]));
    expect(raids(s, n.id)).toBe(0);
    s.rank = 'village';
    n.absorbed = 'conquest';
    seasonalDiplomacy(s, fixedRng([0.01]));
    expect(raids(s, n.id)).toBe(0);
    delete n.absorbed;
    n.relation = 10;
    seasonalDiplomacy(s, fixedRng([0.01]));
    expect(raids(s, n.id)).toBe(0);
  });
});
