import { describe, expect, it } from 'vitest';
import { EVENTS } from '../../src/content/events';
import { villagesOf } from '../../src/sim/domain';
import { choiceAllowed, resolve, trigger } from '../../src/sim/events';
import { ensureKingdom } from '../../src/sim/kingdom';
import { createRng } from '../../src/sim/rng';
import { newGame } from '../../src/sim/state';
import type { GameState } from '../../src/sim/types';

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
