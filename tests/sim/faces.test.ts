// The story's faces (Axel, 02/12): chance does not kill them, nor drive them away; only a story moment can. The chief stays mortal.
import { describe, expect, it } from 'vitest';
import type { EventDef } from '../../src/content/eventTypes';
import { TICKS_PER_DAY, DAYS_PER_YEAR } from '../../src/sim/calendar';
import { resolve, trigger } from '../../src/sim/events';
import { byRole, chief } from '../../src/sim/people';
import { dailyPopulation, seasonalPopulation } from '../../src/sim/population';
import { makeVillager, newGame } from '../../src/sim/state';
import type { GameState } from '../../src/sim/types';
import { fixedRng } from '../helpers';

// every chance comes true: whoever can die, dies; whoever can leave, leaves
const FATE = fixedRng([0]);
const old = (s: GameState, years: number) => s.tick - years * DAYS_PER_YEAR * TICKS_PER_DAY;
const anon = (s: GameState) => { const v = makeVillager(s, FATE, { ageYears: 30 }); s.villagers.push(v); return v; };
const alive = (s: GameState, id: number) => s.villagers.some((v) => v.id === id);

describe('the faces', () => {
  it('do not die of old age, hunger, cold or sickness', () => {
    const s = newGame(1);
    s.tick = 400 * TICKS_PER_DAY;
    const ermengarde = byRole(s, 'elder')!, nobody = anon(s);
    for (const v of [ermengarde, nobody]) { v.birthDay = old(s, 95) / TICKS_PER_DAY; v.hungerDays = 30; v.sick = true; }
    s.today.cold = true; s.today.hungry = true;
    dailyPopulation(s, FATE);
    expect(alive(s, ermengarde.id)).toBe(true);
    expect(alive(s, nobody.id)).toBe(false);
  });
  it('the chief stays mortal', () => {
    const s = newGame(1);
    s.tick = 400 * TICKS_PER_DAY;
    const c = chief(s)!;
    c.birthDay = old(s, 95) / TICKS_PER_DAY;
    dailyPopulation(s, FATE);
    expect(alive(s, c.id)).toBe(false);
  });
  it('do not leave the village when unhappy', () => {
    const s = newGame(1);
    s.tick = 400 * TICKS_PER_DAY;
    const aldric = byRole(s, 'ambitious')!, nobody = anon(s);
    for (const v of s.villagers) v.happiness = 0;
    seasonalPopulation(s, FATE);
    expect(alive(s, aldric.id)).toBe(true);
    expect(alive(s, nobody.id)).toBe(false);
  });
  it('are never the villager an event kills at random; a named one still can', () => {
    const DEFS: EventDef[] = [{ id: 't', when: [], weight: 0, forced: true, choices: [{ id: 'random', effects: [{ kill: 'random' }] }, { id: 'mahaut', effects: [{ kill: 'carpenter' }] }] }];
    const s = newGame(1);
    s.villagers = s.villagers.filter((v) => v.role !== null || v.id === anon(s).id);
    const faces = s.villagers.filter((v) => v.role && v.role !== 'chief').map((v) => v.id);
    for (let i = 0; i < 3; i++) { trigger(s, 't'); resolve(s, FATE, DEFS, 'random'); s.events.pending = null; }
    expect(faces.every((id) => alive(s, id))).toBe(true);
    const mahaut = byRole(s, 'carpenter')!;
    trigger(s, 't'); resolve(s, FATE, DEFS, 'mahaut');
    expect(alive(s, mahaut.id)).toBe(false);
  });
  it('come back from the king’s war, whatever befalls the others', () => {
    const DEFS: EventDef[] = [{ id: 'back', when: [], weight: 0, forced: true, choices: [{ id: 'ok', effects: [{ warReturn: true }] }] }];
    const s = newGame(1);
    s.tick = 400 * TICKS_PER_DAY;
    const aldric = byRole(s, 'ambitious')!, nobody = anon(s);
    for (const v of [aldric, nobody]) { s.villagers.splice(s.villagers.indexOf(v), 1); v.war = true; v.levy = 0; s.away.push(v); }
    trigger(s, 'back'); resolve(s, FATE, DEFS, 'ok');
    expect(alive(s, aldric.id)).toBe(true);
    expect(alive(s, nobody.id)).toBe(false);
  });
});
