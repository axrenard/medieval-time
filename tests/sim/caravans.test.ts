import { describe, expect, it } from 'vitest';
import { findSpot, placeBuilding } from '../../src/sim/build';
import { TICKS_PER_DAY } from '../../src/sim/calendar';
import { CARAVAN, caravanAt, caravanLimit, dailyCaravans, escorts, sendCaravan, townPrice } from '../../src/sim/caravans';
import { ensureKingdom } from '../../src/sim/kingdom';
import { deserialize, serialize } from '../../src/sim/save';
import { newGame } from '../../src/sim/state';
import type { GameState } from '../../src/sim/types';
import { fixedRng } from '../helpers';

const town = (): GameState => {
  const s = newGame(3);
  for (const n of s.neighbors) n.absorbed = 'union';
  s.rank = 'city';
  s.res.gold = 1000; s.res.food = 300;
  ensureKingdom(s);
  for (const t of s.kingdom!.towns) t.relation = 0;
  s.lord.relation = 0;
  return s;
};
const toDay = (s: GameState, d: number) => { s.tick = d * TICKS_PER_DAY; };
const guards = (s: GameState, n: number) => s.villagers.filter((v) => v.role === null && v.birthDay < -16 * 32).slice(0, n).forEach((v) => { v.job = 'guard'; });
const caravans = (s: GameState) => s.kingdom!.caravans;
const NO_ROBBERS = fixedRng([0.99]), ROBBERS = fixedRng([0]);

describe('the towns’ prices', () => {
  it('cheap where it is made, dear where it is wanted; spices only at the port and the capital', () => {
    const s = town();
    // what a town makes it sells at 0.9 and buys back at 0.7 (inverted on 02/12: no profit in going round)
    expect(townPrice(s, 'port', 'spice', 'buy')).toBe(90);
    expect(townPrice(s, 'port', 'spice', 'sell')).toBe(70);
    expect(townPrice(s, 'capital', 'fur', 'sell')).toBe(98);
    expect(townPrice(s, 'mine', 'wood', 'sell')).toBe(14);
    expect(townPrice(s, 'fort', 'iron', 'buy')).toBe(27);
    expect(townPrice(s, 'mine', 'spice', 'buy')).toBeNull();
    expect(townPrice(s, 'capital', 'spice', 'buy')).toBe(154); // the court wants them: it sells them dearer still
    townOfKind(s, 'fort').relation = 100;
    expect(townPrice(s, 'fort', 'iron', 'buy')).toBe(24);
  });
});
const townOfKind = (s: GameState, k: string) => s.kingdom!.towns.find((t) => t.kind === k)!;

describe('a caravan', () => {
  it('leaves with what it sells and the écus for what it buys, and comes back with the rest', () => {
    const s = town();
    toDay(s, 40);
    expect(sendCaravan(s, 'fort', 'road', { food: 2 }, { iron: 1 }, 0).ok).toBe(true);
    expect(s.res.food).toBe(280);
    expect(s.res.gold).toBe(1000 - CARAVAN.cost - 27);
    const c = caravans(s)[0];
    expect(c).toMatchObject({ town: 'fort', route: 'road', depart: 40, arrive: 48, back: 56 });
    expect(caravanAt(c, 44)).toEqual({ leg: 'out', t: 0.5 });
    expect(caravanAt(c, 52)).toEqual({ leg: 'back', t: 0.5 });
    toDay(s, 48); dailyCaravans(s, NO_ROBBERS);
    toDay(s, 56); dailyCaravans(s, NO_ROBBERS);
    expect(caravans(s)).toHaveLength(0);
    expect(s.res.gold).toBe(1000 - CARAVAN.cost - 27 + 28);
    expect(s.res.iron).toBe(10);
  });
  it('robbed, it brings back half', () => {
    const s = town();
    toDay(s, 40);
    sendCaravan(s, 'fort', 'road', { food: 2 }, { iron: 2 }, 0);
    const gold = s.res.gold;
    toDay(s, 48); dailyCaravans(s, ROBBERS);
    expect(caravans(s)[0].robbed).toBe(true);
    toDay(s, 56); dailyCaravans(s, ROBBERS);
    expect(s.res.gold).toBe(gold + 14);
    expect(s.res.iron).toBe(10);
  });
  it('by the river: only with a port, only to the port town, and it carries more', () => {
    const s = town();
    expect(sendCaravan(s, 'port', 'river', { food: 1 }, {}, 0)).toEqual({ ok: false, reason: 'river' });
    const p = findSpot(s, 'port', true);
    if (p) placeBuilding(s, 'port', p.x, p.y)!.built = true;
    else s.buildings.push({ id: s.nextId++, type: 'port', x: 0, y: 0, built: true, progress: 0 });
    expect(sendCaravan(s, 'fort', 'river', { food: 1 }, {}, 0)).toEqual({ ok: false, reason: 'river' });
    expect(sendCaravan(s, 'port', 'road', { food: 9 }, {}, 0)).toEqual({ ok: false, reason: 'lots' });
    expect(sendCaravan(s, 'port', 'river', { food: 12 }, {}, 0).ok).toBe(true);
    expect(caravans(s)[0].back - caravans(s)[0].depart).toBe(8);
  });
  it('one at a time, two with the inn', () => {
    const s = town();
    expect(caravanLimit(s)).toBe(1);
    sendCaravan(s, 'mine', 'road', { food: 1 }, {}, 0);
    expect(sendCaravan(s, 'fort', 'road', { food: 1 }, {}, 0)).toEqual({ ok: false, reason: 'limit' });
    const relay = s.buildings.find((b) => b.type === 'relay')!;
    relay.built = true; relay.ruined = false;
    expect(caravanLimit(s)).toBe(2);
    expect(sendCaravan(s, 'fort', 'road', { food: 1 }, {}, 0).ok).toBe(true);
  });
  it('nothing to carry, or what we do not have, or more gold than we have: refused', () => {
    const s = town();
    expect(sendCaravan(s, 'fort', 'road', {}, {}, 0)).toEqual({ ok: false, reason: 'empty' });
    expect(sendCaravan(s, 'fort', 'road', { cloth: 1 }, {}, 0)).toEqual({ ok: false, reason: 'stock' });
    s.res.gold = 20;
    expect(sendCaravan(s, 'fort', 'road', {}, { tools: 1 }, 0)).toEqual({ ok: false, reason: 'gold' });
    expect(sendCaravan(s, 'mine', 'road', {}, { spice: 1 }, 0)).toEqual({ ok: false, reason: 'stock' });
  });
  it('an escort of men at arms: away for the trip, fewer robberies, back with the caravan', () => {
    const s = town();
    guards(s, 2);
    expect(sendCaravan(s, 'fort', 'road', { food: 1 }, {}, 3)).toEqual({ ok: false, reason: 'escort' });
    const before = s.villagers.length;
    toDay(s, 40);
    expect(sendCaravan(s, 'fort', 'road', { food: 1 }, {}, 2).ok).toBe(true);
    expect(s.villagers.length).toBe(before - 2);
    expect(s.away.filter((v) => v.caravan !== undefined)).toHaveLength(2);
    // risk 0.2 − 2 × 0.05 = 0.1: a roll of 0.15 is no robbery
    toDay(s, 48); dailyCaravans(s, fixedRng([0.15]));
    expect(caravans(s)[0].robbed).toBeFalsy();
    toDay(s, 56); dailyCaravans(s, fixedRng([0.15]));
    expect(s.villagers.length).toBe(before);
    expect(s.away.some((v) => v.caravan !== undefined)).toBe(false);
  });
  it('a caravan on the road is saved, and still comes home', () => {
    const s = town();
    toDay(s, 40);
    sendCaravan(s, 'mine', 'road', { food: 3 }, {}, 0);
    const back = deserialize(serialize(s));
    toDay(back, 52); dailyCaravans(back, NO_ROBBERS);
    expect(back.kingdom!.caravans).toHaveLength(0);
    expect(back.res.gold).toBe(s.res.gold + 3 * 14);
  });
});

describe('the escort', () => {
  it('soldiers ride first, then guards', () => {
    const s = town();
    const adults = s.villagers.filter((v) => v.role === null && v.birthDay < -16 * 32);
    adults[0].job = 'guard'; adults[1].job = 'soldier';
    expect(escorts(s).map((v) => v.job)).toEqual(['soldier', 'guard']);
    expect(sendCaravan(s, 'fort', 'road', { food: 1 }, {}, 1).ok).toBe(true);
    expect(s.away.find((v) => v.caravan !== undefined)?.job).toBeNull();
    expect(s.villagers.some((v) => v.id === adults[1].id)).toBe(false);
    expect(s.villagers.some((v) => v.id === adults[0].id)).toBe(true);
  });
});
