import { describe, expect, it } from 'vitest';
import type { EventDef } from '../../src/content/eventTypes';
import { findSpot, placeBuilding } from '../../src/sim/build';
import { ageYears, dayOf, TICKS_PER_DAY } from '../../src/sim/calendar';
import { economyTick } from '../../src/sim/economy';
import { choiceAllowed, choicesOf, dailyEvents, dismiss, eligible, resolve, trigger } from '../../src/sim/events';
import { chief } from '../../src/sim/people';
import { deserialize, serialize } from '../../src/sim/save';
import { newGame } from '../../src/sim/state';
import type { GameState } from '../../src/sim/types';
import { fixedRng } from '../helpers';

const ok = [{ id: 'ok', effects: [] }];
const DEFS: EventDef[] = [
  { id: 'winter_only', when: [{ season: [3] }], weight: 1, choices: ok },
  { id: 'heavy', when: [], weight: 10, choices: [{ id: 'ok', effects: [{ res: 'gold', add: 5 }] }] },
  { id: 'light', when: [], weight: 1, once: true, choices: ok },
  { id: 'chain', when: [], weight: 1, forced: true, choices: [{ id: 'go', effects: [{ later: 'chain_end', days: 3 }] }] },
  { id: 'chain_end', when: [], weight: 1, forced: true, choices: ok },
  { id: 'rich', when: [], weight: 1, forced: true, choices: [
    { id: 'pay', requires: [{ res: 'gold', gte: 10 }], effects: [{ res: 'gold', add: -10 }] },
    { id: 'hot', requires: [{ chiefTrait: 'hothead' }], effects: [] },
    { id: 'no', effects: [] },
  ] },
  { id: 'gamble', when: [], weight: 1, forced: true, choices: [{ id: 'try', effects: [{ chance: 0.5, then: [{ res: 'gold', add: 1 }], otherwise: [{ res: 'gold', add: -1 }] }] }] },
  { id: 'kid', when: [], weight: 1, subject: 'randomChild', choices: ok },
  { id: 'build', when: [], weight: 1, forced: true, choices: [{ id: 'go', effects: [{ buff: 'fastBuild', days: 10 }] }] },
];
const def = (id: string) => DEFS.find((d) => d.id === id)!;
const day = (s: GameState) => dayOf(s.tick);
const toDay = (s: GameState, d: number) => { s.tick = d * TICKS_PER_DAY + 6; };
const fresh = () => { const s = newGame(1); toDay(s, 10); return s; };

describe('eligibility', () => {
  it('respects season conditions', () => {
    const s = fresh();
    expect(eligible(s, def('winter_only'))).toBe(false);
    toDay(s, 25);
    expect(eligible(s, def('winter_only'))).toBe(true);
  });
  it('never repeats a once event, and waits out the cooldown', () => {
    const s = fresh();
    s.events.history.light = 0;
    expect(eligible(s, def('light'))).toBe(false);
    s.events.history.heavy = day(s);
    expect(eligible(s, def('heavy'))).toBe(false);
    toDay(s, day(s) + 64);
    expect(eligible(s, def('heavy'))).toBe(true);
  });
  it('needs a subject when it asks for one', () => {
    const s = fresh();
    expect(eligible(s, def('kid'))).toBe(true);
    s.villagers = s.villagers.filter((v) => ageYears(v.birthDay, day(s)) >= 14);
    expect(eligible(s, def('kid'))).toBe(false);
  });
});

describe('dailyEvents', () => {
  it('waits 4 days after the last drawn event', () => {
    const s = fresh();
    s.events.lastRandomDay = day(s) - 2;
    dailyEvents(s, fixedRng([0]), DEFS);
    expect(s.events.pending).toBeNull();
  });
  it('draws the heaviest eligible event on a low roll', () => {
    const s = fresh();
    dailyEvents(s, fixedRng([0]), DEFS);
    expect(s.events.pending?.id).toBe('heavy');
    expect(s.events.lastRandomDay).toBe(day(s));
  });
  it('fires a follow-up on its day, not before', () => {
    const s = fresh();
    trigger(s, 'chain');
    resolve(s, fixedRng([0.5]), DEFS, 'go');
    dismiss(s);
    const start = day(s);
    s.events.lastRandomDay = 999; // no random draws in this test
    toDay(s, start + 2);
    dailyEvents(s, fixedRng([0.99]), DEFS);
    expect(s.events.pending).toBeNull();
    toDay(s, start + 3);
    dailyEvents(s, fixedRng([0.99]), DEFS);
    expect(s.events.pending?.id).toBe('chain_end');
  });
  it('drops a follow-up whose subject has died', () => {
    const s = fresh();
    const v = s.villagers[5];
    s.events.scheduled.push({ day: day(s), id: 'chain_end', subject: v.id, neighbor: null });
    s.villagers = s.villagers.filter((x) => x !== v);
    s.events.lastRandomDay = 999;
    dailyEvents(s, fixedRng([0.99]), DEFS);
    expect(s.events.pending).toBeNull();
    expect(s.events.scheduled).toEqual([]);
  });
});

describe('choices', () => {
  it('applies a choice only once', () => {
    const s = fresh();
    trigger(s, 'rich');
    resolve(s, fixedRng([0.5]), DEFS, 'pay');
    resolve(s, fixedRng([0.5]), DEFS, 'pay');
    expect(s.res.gold).toBe(20);
    expect(s.events.pending?.choice).toBe('pay');
  });
  it('greys a choice the hamlet cannot afford', () => {
    const s = fresh();
    s.res.gold = 5;
    trigger(s, 'rich');
    const pay = choicesOf(s, def('rich')).find((c) => c.id === 'pay')!;
    expect(choiceAllowed(s, def('rich'), pay)).toBe(false);
  });
  it('hides a choice reserved to another kind of chief', () => {
    const s = fresh();
    chief(s)!.traits = ['pious'];
    expect(choicesOf(s, def('rich')).map((c) => c.id)).toEqual(['pay', 'no']);
    chief(s)!.traits = ['hothead'];
    expect(choicesOf(s, def('rich')).map((c) => c.id)).toEqual(['pay', 'hot', 'no']);
  });
  it('applies the other branch of a gamble and says so', () => {
    const s = fresh();
    trigger(s, 'gamble');
    resolve(s, fixedRng([0.9]), DEFS, 'try');
    expect(s.res.gold).toBe(29);
    expect(s.events.pending?.outcome).toBe('else');
  });
  it('keeps a pending event through a save', () => {
    const s = fresh();
    trigger(s, 'rich');
    expect(deserialize(serialize(s)).events.pending).toEqual({ id: 'rich', subject: null, choice: null, outcome: null, neighbor: null });
  });
  it('speeds up building sites with fastBuild', () => {
    const run = (buff: boolean) => {
      const s = fresh();
      s.res.stone = 100;
      const p = findSpot(s, 'chapel')!;
      const site = placeBuilding(s, 'chapel', p.x, p.y)!;
      const worker = s.villagers.find((v) => v.role === 'carpenter')!;
      worker.job = 'builder';
      worker.traits = [];
      if (buff) { trigger(s, 'build'); resolve(s, fixedRng([0.5]), DEFS, 'go'); }
      for (let i = 0; i < TICKS_PER_DAY; i++) economyTick(s);
      return site.progress;
    };
    expect(run(true)).toBeCloseTo(run(false) * 1.25, 6);
  });
});

describe('result texts', () => {
  it('keeps the names as they were when the choice was made', () => {
    const DEATH: EventDef[] = [{ id: 'fatal', when: [], weight: 1, forced: true, choices: [{ id: 'go', effects: [{ kill: 'carpenter' }] }] }];
    const s = newGame(1);
    trigger(s, 'fatal');
    resolve(s, fixedRng([0.5]), DEATH, 'go');
    expect(s.villagers.some((v) => v.role === 'carpenter')).toBe(false);
    expect(s.events.pending?.params?.carpenter).toBe('Mahaut');
  });
});
