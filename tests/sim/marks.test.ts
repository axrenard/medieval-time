import { describe, expect, it } from 'vitest';
import type { EventDef } from '../../src/content/eventTypes';
import { resolve, trigger } from '../../src/sim/events';
import { placeMark } from '../../src/sim/marks';
import { killVillager } from '../../src/sim/population';
import { newGame } from '../../src/sim/state';
import type { GameState } from '../../src/sim/types';
import { fixedRng } from '../helpers';

const of = (s: GameState, type: string) => s.buildings.filter((b) => b.type === type);

describe('cemetery', () => {
  it('opens no cemetery by itself, and fills a built one before the next', () => {
    const s = newGame(1);
    killVillager(s, s.villagers[8], 'age');
    expect(of(s, 'cemetery')).toHaveLength(0);
    const first = { id: s.nextId++, type: 'cemetery' as const, x: 5, y: 5, built: true, progress: 2, graves: 12 };
    const second = { ...first, id: s.nextId++, x: 9, graves: 0 };
    s.buildings.push(first, second);
    killVillager(s, s.villagers[8], 'cold');
    expect([first.graves, second.graves]).toEqual([12, 1]);
  });
});

describe('pillory and gallows', () => {
  it('raises a pillory once, near the council', () => {
    const s = newGame(1);
    placeMark(s, 'pillory');
    placeMark(s, 'pillory');
    expect(of(s, 'pillory')).toHaveLength(1);
  });
  it('raises the gallows when a choice calls for it', () => {
    const DEFS: EventDef[] = [{ id: 'hang', when: [], weight: 1, forced: true, choices: [{ id: 'go', effects: [{ mark: 'gallows' }] }] }];
    const s = newGame(1);
    trigger(s, 'hang');
    resolve(s, fixedRng([0.5]), DEFS, 'go');
    expect(of(s, 'gallows')).toHaveLength(1);
  });
});

describe('mark placement', () => {
  it('puts the pillory in front of the council, on the square', () => {
    const s = newGame(1);
    const p = placeMark(s, 'pillory')!;
    const c = s.buildings.find((b) => b.type === 'council')!;
    expect(p.x + p.y).toBeGreaterThan(c.x + c.y + 2);
  });
});
