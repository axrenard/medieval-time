import { describe, expect, it } from 'vitest';
import { EVENTS } from '../../src/content/events';
import { CITY_LIFE } from '../../src/content/eventsCity';
import { villagesOf } from '../../src/sim/domain';
import { choiceAllowed, eligible, resolve, trigger } from '../../src/sim/events';
import { ensureKingdom } from '../../src/sim/kingdom';
import { createRng } from '../../src/sim/rng';
import { makeVillager, newGame } from '../../src/sim/state';
import type { GameState } from '../../src/sim/types';
import { fixedRng } from '../helpers';

const town = (): GameState => {
  const s = newGame(3);
  for (const n of s.neighbors) n.absorbed = 'union';
  s.rank = 'city';
  s.res.gold = 500;
  ensureKingdom(s);
  return s;
};
const revolt = (s: GameState) => { const v = villagesOf(s)[0]; v.revolt = true; trigger(s, 'village_revolt', null, null, v.id); return v; };
const def = EVENTS.find((e) => e.id === 'village_revolt')!;
const choice = (id: string) => def.choices.find((c) => c.id === id)!;

describe('a village rises', () => {
  it('soldiers crush it, if we are the stronger', () => {
    const s = town(), v = revolt(s);
    v.pop = 3;
    expect(choiceAllowed(s, def, choice('soldiers'))).toBe(true);
    resolve(s, createRng(1), EVENTS, 'soldiers');
    expect(v.revolt).toBe(false);
    expect(v.mood).toBe(40);
    const t = town(), w = revolt(t);
    w.pop = 30; w.built.push('palisade');
    expect(choiceAllowed(t, def, choice('soldiers'))).toBe(false);
  });
  it('écus and a light tax appease it', () => {
    const s = town(), v = revolt(s);
    resolve(s, createRng(1), EVENTS, 'concede');
    expect(v.revolt).toBe(false);
    expect(v.tax).toBe('low');
    expect(s.res.gold).toBe(470);
  });
  it('let go, it leaves the domain', () => {
    const s = town(), v = revolt(s);
    resolve(s, createRng(1), EVENTS, 'release');
    expect(villagesOf(s).includes(v)).toBe(false);
  });
  it('the event names the village', () => {
    expect(def.when).toContainEqual({ rank: 'city' });
  });
});

describe('the king’s war', () => {
  const war = EVENTS.find((e) => e.id === 'royal_war')!;
  const arm = (s: GameState, n: number) => { for (let i = 0; i < 3; i++) s.villagers.push(makeVillager(s, createRng(i), { ageYears: 25 })); return armSome(s, n); };
  const armSome = (s: GameState, n: number) => s.villagers.filter((v) => v.role === null && v.birthDay < -16 * 32).slice(0, n).forEach((v) => { v.job = 'soldier'; });
  it('half the soldiers go, and come back two seasons later with booty (some may fall)', () => {
    const s = town();
    arm(s, 4);
    trigger(s, 'royal_war');
    resolve(s, createRng(1), EVENTS, 'send');
    expect(s.villagers.filter((v) => v.job === 'soldier')).toHaveLength(2);
    expect(s.away.filter((v) => v.war)).toHaveLength(2);
    expect(s.events.scheduled.some((e) => e.id === 'royal_war_return')).toBe(true);
    s.events.pending = null;
    s.tick = 16 * 30;
    const gold = s.res.gold;
    trigger(s, 'royal_war_return');
    resolve(s, fixedRng([0.9]), EVENTS, 'back');
    expect(s.away.some((v) => v.war)).toBe(false);
    expect(s.villagers.filter((v) => v.job === 'soldier')).toHaveLength(4);
    expect(s.res.gold).toBe(gold + 20);
  });
  it('no soldiers to send: écus or a refusal', () => {
    const s = town();
    arm(s, 1);
    expect(choiceAllowed(s, war, war.choices.find((c) => c.id === 'send')!)).toBe(false);
    trigger(s, 'royal_war');
    resolve(s, createRng(1), EVENTS, 'pay');
    expect(s.res.gold).toBe(500 - 60);
  });
  it('replaces the old levies at the rank of town', () => {
    for (const id of ['lord_levy', 'bourg_levy']) expect(EVENTS.find((e) => e.id === id)!.when).toContainEqual({ belowRank: 'city' });
  });
  it('the captain comes with the arsenal', () => {
    const s = town();
    trigger(s, 'captain_settles');
    resolve(s, createRng(1), EVENTS, 'welcome');
    expect(s.villagers.find((v) => v.role === 'captain')?.name).toBe('Bertrand');
  });
});

describe('the life of the town', () => {
  it('an event about a village of the domain touches that village', () => {
    const s = town();
    s.res.food = 100;
    const v = villagesOf(s)[1];
    v.mood = 50;
    trigger(s, 'village_harvest', null, null, v.id);
    resolve(s, createRng(1), EVENTS, 'help');
    expect(v.mood).toBe(62);
    expect(s.res.food).toBe(60);
  });
  it('no village event without a calm village', () => {
    const s = town();
    for (const v of villagesOf(s)) v.revolt = true;
    const def = EVENTS.find((e) => e.id === 'village_wedding')!;
    expect(eligible(s, def)).toBe(false);
    villagesOf(s)[0].revolt = false;
    expect(eligible(s, def)).toBe(true);
  });
  it('some twenty events for the town', () => {
    expect(CITY_LIFE.length).toBeGreaterThanOrEqual(20);
  });
});
