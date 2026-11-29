import { describe, expect, it } from 'vitest';
import type { EventDef } from '../../src/content/eventTypes';
import { demolish } from '../../src/sim/build';
import { resolve, trigger } from '../../src/sim/events';
import { rectOf } from '../../src/sim/grid';
import { idx, OWNER_HAMLET } from '../../src/sim/map';
import { placeMark } from '../../src/sim/marks';
import { killVillager } from '../../src/sim/population';
import { newGame } from '../../src/sim/state';
import type { GameState } from '../../src/sim/types';
import { fixedRng } from '../helpers';

const of = (s: GameState, type: string) => s.buildings.filter((b) => b.type === type);

describe('cemetery', () => {
  it('opens at the first death, on hamlet land, overlapping nothing', () => {
    const s = newGame(1);
    killVillager(s, s.villagers[8], 'age');
    const [c] = of(s, 'cemetery');
    expect(c).toBeDefined();
    expect(c.graves).toBe(1);
    const r = rectOf(c);
    for (let y = r.y; y < r.y + r.h; y++)
      for (let x = r.x; x < r.x + r.w; x++) {
        expect(s.map.owner[idx(s.map, x, y)]).toBe(OWNER_HAMLET);
        for (const b of s.buildings) {
          if (b === c) continue;
          const o = rectOf(b);
          expect(x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h).toBe(false);
        }
      }
  });
  it('grows with each death, and stays one cemetery', () => {
    const s = newGame(1);
    killVillager(s, s.villagers[8], 'age');
    killVillager(s, s.villagers[8], 'cold');
    expect(of(s, 'cemetery')).toHaveLength(1);
    expect(of(s, 'cemetery')[0].graves).toBe(2);
  });
  it('can never be demolished', () => {
    const s = newGame(1);
    killVillager(s, s.villagers[8], 'age');
    expect(demolish(s, of(s, 'cemetery')[0].id)).toBe(false);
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
