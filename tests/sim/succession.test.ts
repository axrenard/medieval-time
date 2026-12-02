import { describe, expect, it } from 'vitest';
import { EVENTS } from '../../src/content/events';
import { DAYS_PER_YEAR, dayOf, TICKS_PER_DAY } from '../../src/sim/calendar';
import { choicesOf, dismiss, resolve, trigger } from '../../src/sim/events';
import { byRole, chief, childrenOf } from '../../src/sim/people';
import { killVillager } from '../../src/sim/population';
import { newGame } from '../../src/sim/state';
import { successionCandidates } from '../../src/sim/succession';
import { step } from '../../src/sim/tick';
import type { GameState, Villager } from '../../src/sim/types';
import { fixedRng } from '../helpers';

const def = (id: string) => EVENTS.find((d) => d.id === id)!;
const setAge = (s: GameState, v: Villager, years: number) => { v.birthDay = dayOf(s.tick) - years * DAYS_PER_YEAR - 1; };
const choose = (s: GameState, id: string, rng = fixedRng([0.5])) => { resolve(s, rng, EVENTS, id); dismiss(s); };

describe('successionCandidates', () => {
  it('offers the adult heirs first, eldest first, then two notables', () => {
    const s = newGame(1);
    const c = chief(s)!;
    const [a, b] = childrenOf(s, c.id);
    setAge(s, a, 17);
    setAge(s, b, 20);
    killVillager(s, c, 'age');
    const cands = successionCandidates(s);
    expect(cands.slice(0, 2)).toEqual([{ id: b.id, kind: 'heir' }, { id: a.id, kind: 'heir' }]);
    expect(cands.filter((x) => x.kind === 'notable')).toHaveLength(2);
  });
  it('opens a regency when the heirs are children', () => {
    const s = newGame(1);
    const c = chief(s)!;
    const eldest = childrenOf(s, c.id).sort((x, y) => x.birthDay - y.birthDay)[0];
    killVillager(s, c, 'age');
    expect(successionCandidates(s)).toContainEqual({ id: eldest.id, kind: 'regency' });
  });
  it('is empty for an empty hamlet', () => {
    const s = newGame(1);
    s.villagers = [];
    expect(successionCandidates(s)).toEqual([]);
  });
});

describe('succession event', () => {
  it('crowns the chosen candidate and takes them off their trade', () => {
    const s = newGame(1);
    const carpenter = byRole(s, 'carpenter')!;
    carpenter.job = 'builder';
    killVillager(s, chief(s)!, 'age');
    trigger(s, 'succession');
    expect(choicesOf(s, def('succession')).map((c) => c.id)).toContain(`cand:${carpenter.id}`);
    choose(s, `cand:${carpenter.id}`);
    expect(chief(s)!.id).toBe(carpenter.id);
    expect(carpenter.job).toBeNull();
    expect(s.chronicle.some((e) => e.key === 'chronicle.succession')).toBe(true);
  });
  it('lets a lone child rule without a regent, without crashing', () => {
    const s = newGame(1);
    const kid = childrenOf(s, chief(s)!.id)[0];
    s.villagers = [chief(s)!, kid];
    setAge(s, kid, 6);
    killVillager(s, chief(s)!, 'age');
    trigger(s, 'succession');
    choose(s, `regency:${kid.id}`);
    expect(chief(s)!.id).toBe(kid.id);
  });
  it('hands the hamlet to a regent until the heir comes of age', () => {
    const s = newGame(1);
    const c = chief(s)!;
    const spouse = s.villagers.find((v) => v.id === c.spouse)!;
    const heir = childrenOf(s, c.id).sort((x, y) => x.birthDay - y.birthDay)[0];
    setAge(s, heir, 13);
    killVillager(s, c, 'age');
    trigger(s, 'succession');
    choose(s, `regency:${heir.id}`);
    expect(chief(s)!.id).toBe(spouse.id);
    expect(s.events.scheduled.some((e) => e.id === 'succession_regency_end' && e.subject === heir.id)).toBe(true);
  });
  it('ends the chronicle when nobody is left', () => {
    const s = newGame(1);
    s.villagers = [];
    s.flags.chiefDied = true;
    for (let i = 0; i < TICKS_PER_DAY; i++) step(s);
    expect(s.ended).toBe(true);
  });
});

describe('revolt', () => {
  it('breaks out after 8 miserable days while Aldric is there', () => {
    const s = newGame(1);
    s.lowMoodDays = 7;
    for (const v of s.villagers) v.happiness = 5;
    for (let i = 0; i < TICKS_PER_DAY && s.events.pending?.id !== 'revolt'; i++) step(s);
    expect(s.events.pending?.id).toBe('revolt');
  });
  it('makes Aldric chief when the chief steps down', () => {
    const s = newGame(1);
    trigger(s, 'revolt');
    choose(s, 'yield');
    expect(chief(s)!.name).toBe('Aldric');
  });
});

describe('education', () => {
  const withPupil = () => {
    const s = newGame(1);
    const kid = childrenOf(s, chief(s)!.id)[0];
    setAge(s, kid, 8);
    return { s, kid };
  };
  it('teaches letters at the friar’s', () => {
    const { s, kid } = withPupil();
    trigger(s, 'education', kid.id);
    choose(s, 'letters');
    expect(kid.traits).toContain('lettered');
    expect(kid.educated).toBe(true);
  });
  it('sends a page to the lord for two years', () => {
    const { s, kid } = withPupil();
    trigger(s, 'education', kid.id);
    choose(s, 'page');
    expect(s.res.gold).toBe(15);
    expect(s.villagers.includes(kid)).toBe(false);
    const back = s.events.scheduled.find((e) => e.id === 'page_return')!;
    expect(back.day - dayOf(s.tick)).toBe(64);
    s.tick = back.day * TICKS_PER_DAY + 6;
    s.events.lastRandomDay = back.day;
    s.events.history.lord_envoy = 0; // the lord's envoy came long ago
    s.events.history.elder_apprentice = 0; // and Bertille's apprenticeship was offered
    for (let i = 0; i < TICKS_PER_DAY && s.events.pending?.id !== 'page_return'; i++) step(s);
    expect(s.events.pending?.id).toBe('page_return');
    choose(s, 'welcome');
    const home = s.villagers.find((v) => v.id === kid.id)!;
    expect(home.traits).toContain('courtly');
  });
});

describe('succession result text', () => {
  it('names the new chief in the result', () => {
    const s = newGame(1);
    const carpenter = byRole(s, 'carpenter')!;
    killVillager(s, chief(s)!, 'age');
    trigger(s, 'succession');
    resolve(s, fixedRng([0.5]), EVENTS, `cand:${carpenter.id}`);
    expect(s.events.pending?.params?.chief).toBe('Mahaut');
  });
});
