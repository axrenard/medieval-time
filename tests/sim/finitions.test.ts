import { describe, expect, it } from 'vitest';
import { EVENTS } from '../../src/content/events';
import { BUILDINGS } from '../../src/content/buildings';
import { demolish, findSpot, placeBuilding, progressConstruction } from '../../src/sim/build';
import { ageYears, dayOf, DAYS_PER_YEAR, TICKS_PER_DAY } from '../../src/sim/calendar';
import { marry, raid, seasonalDiplomacy, trade } from '../../src/sim/diplomacy';
import { storageCapacity } from '../../src/sim/economy';
import { dismiss, eligible, resolve, trigger } from '../../src/sim/events';
import { createRng } from '../../src/sim/rng';
import { occupancy } from '../../src/sim/grid';
import { assignWorkers, setJobTarget } from '../../src/sim/jobs';
import { byRole, chief, childrenOf } from '../../src/sim/people';
import { killVillager } from '../../src/sim/population';
import { pillage, rebuild } from '../../src/sim/ruins';
import { deserialize, serialize } from '../../src/sim/save';
import { makeVillager, newGame } from '../../src/sim/state';
import { ourStrength } from '../../src/sim/strength';
import { successionCandidates } from '../../src/sim/succession';
import { loseLand } from '../../src/sim/territory';
import type { GameState } from '../../src/sim/types';
import { fixedRng } from '../helpers';

const choose = (s: GameState, id: string, rng = fixedRng([0.5])) => { resolve(s, rng, EVENTS, id); };

describe('A. things that could break a game', () => {
  it('refuses a save with missing parts as unreadable', () => {
    const raw = JSON.parse(serialize(newGame(1)));
    delete raw.res;
    expect(() => deserialize(JSON.stringify(raw))).toThrow();
  });
  it('drops an event the game no longer knows, instead of freezing on it', () => {
    const s = newGame(1);
    s.events.pending = { id: 'gone_event', subject: null, choice: null, outcome: null, neighbor: null };
    s.events.scheduled.push({ day: 5, id: 'gone_too', subject: null, neighbor: null });
    const back = deserialize(serialize(s));
    expect(back.events.pending).toBeNull();
    expect(back.events.scheduled.some((e) => e.id === 'gone_too')).toBe(false);
  });
  it('gives back only what was paid when a rebuilt site is abandoned', () => {
    const s = newGame(1);
    const hut = s.buildings.find((b) => b.type === 'hut')!;
    hut.ruined = true; hut.built = false; hut.progress = 0;
    const wood = s.res.wood;
    rebuild(s, hut.id);
    demolish(s, hut.id);
    expect(s.res.wood).toBe(wood);
  });
  it('refuses to buy what the stores cannot hold', () => {
    const s = newGame(1);
    s.rank = 'village';
    s.res.gold = 100;
    s.res.food = storageCapacity(s) - 5;
    expect(trade(s, 0, 'food', 'buy')).toEqual({ ok: false, reason: 'storage' });
  });
  it('breaks an alliance with a raid on the ally', () => {
    const s = newGame(1);
    s.rank = 'village';
    s.neighbors[0].allied = true;
    s.neighbors[0].strength = 1;
    raid(s, 0, fixedRng([0.99, 0]));
    expect(s.neighbors[0].allied).toBe(false);
  });
  it('lets an alliance die when the ally turns hostile', () => {
    const s = newGame(1);
    s.neighbors[1].allied = true;
    s.neighbors[1].relation = -30;
    s.neighbors[1].temper = 'warlike';
    seasonalDiplomacy(s, fixedRng([0.5]));
    expect(s.neighbors[1].allied).toBe(false);
    expect(s.chronicle.some((e) => e.key === 'chronicle.ally.broken')).toBe(true);
  });
  it('always leaves room for a quarry', { timeout: 60000 }, () => {
    for (let seed = 1; seed <= 120; seed++) {
      const s = newGame(seed);
      s.res.wood = 999;
      expect(findSpot(s, 'quarry'), `seed ${seed}`).not.toBeNull();
    }
  });
});

describe('B. what the player reads', () => {
  it('announces a wedding, not a weary departure', () => {
    const s = newGame(1);
    s.rank = 'village';
    s.neighbors[1].relation = 30;
    marry(s, 1, fixedRng([0.1]));
    expect(s.alerts.some((a) => a.key === 'alert.marriage')).toBe(true);
    expect(s.alerts.some((a) => a.key === 'alert.departure')).toBe(false);
  });
  it('tells an uprising apart from a ransom', () => {
    const s = newGame(1);
    s.vassalOf = 0;
    s.neighbors[0].strength = 1;
    trigger(s, 'liberation', null, 0);
    choose(s, 'rise', fixedRng([0.99, 0]));
    expect(s.chronicle.at(-1)?.key).toBe('chronicle.liberation');
  });
  it('says a raid was repelled when nobody died', () => {
    const s = newGame(1);
    s.rank = 'village';
    s.neighbors[0].strength = 500;
    s.villagers = s.villagers.filter((v) => v.role !== null || v.parents.length > 0); // no ordinary adult to lose
    raid(s, 0, fixedRng([0, 0.99]));
    expect(s.chronicle.at(-1)?.key).toBe('chronicle.raid.repelled');
  });
  it('sends only men, never the chief’s family, for eight days', () => {
    const s = newGame(1);
    const c = chief(s)!;
    trigger(s, 'lord_levy');
    choose(s, 'send');
    const gone = s.away.filter((v) => v.levy);
    expect(gone.length).toBeGreaterThan(0);
    expect(gone.every((v) => v.sex === 'm' && v.id !== c.spouse && !v.parents.includes(c.id))).toBe(true);
    expect(s.events.scheduled.find((e) => e.id === 'levy_return')!.day).toBe(dayOf(s.tick) + 8);
  });
  it('brings each levy home on its own day', () => {
    const s = newGame(1);
    const rng = createRng(5);
    for (let i = 0; i < 4; i++) s.villagers.push(makeVillager(s, rng, { ageYears: 25, sex: 'm' }));
    trigger(s, 'lord_levy'); choose(s, 'send'); dismiss(s);
    const first = s.away.filter((v) => v.levy).map((v) => v.id);
    s.tick += 4 * TICKS_PER_DAY;
    trigger(s, 'lord_levy'); choose(s, 'send'); dismiss(s);
    const second = s.away.filter((v) => v.levy && !first.includes(v.id)).map((v) => v.id);
    expect(second.length).toBeGreaterThan(0);
    s.tick += 4 * TICKS_PER_DAY; // the first group's day
    trigger(s, 'levy_return'); choose(s, 'back'); dismiss(s);
    expect(first.every((id) => s.villagers.some((v) => v.id === id))).toBe(true);
    expect(second.every((id) => s.away.some((v) => v.id === id))).toBe(true);
  });
  it('calls an ordinary adult successor an adult, not a notable', () => {
    const s = newGame(1);
    s.villagers = s.villagers.filter((v) => v.role === null || v.role === 'chief');
    const c = chief(s)!;
    for (const k of childrenOf(s, c.id)) s.villagers.splice(s.villagers.indexOf(k), 1);
    killVillager(s, c, 'age');
    expect(successionCandidates(s)[0].kind).toBe('adult');
  });
  it('says a lone child rules alone', () => {
    const s = newGame(1);
    const kid = childrenOf(s, chief(s)!.id)[0];
    s.villagers = [chief(s)!, kid];
    killVillager(s, chief(s)!, 'age');
    trigger(s, 'succession');
    choose(s, `regency:${kid.id}`);
    expect(s.events.pending?.outcome).toBe('else');
  });
  it('gives the regent back their role when the heir comes of age', () => {
    const s = newGame(1);
    const c = chief(s)!;
    s.villagers = s.villagers.filter((v) => v.id !== c.spouse);
    const heir = childrenOf(s, c.id).sort((a, b) => a.birthDay - b.birthDay)[0];
    killVillager(s, c, 'age');
    trigger(s, 'succession'); choose(s, `regency:${heir.id}`); dismiss(s);
    expect(chief(s)!.name).toBe('Ermengarde');
    trigger(s, 'succession_regency_end', heir.id); choose(s, 'crown');
    expect(byRole(s, 'elder')?.name).toBe('Ermengarde');
  });
  it('makes the palisade count, and the school teach the children', () => {
    const s = newGame(1);
    s.tick = 25 * TICKS_PER_DAY;
    const before = ourStrength(s);
    trigger(s, 'wolves'); choose(s, 'palisade'); dismiss(s);
    expect(ourStrength(s)).toBe(before + 4);
    // since 02/12 the school is a building: the event unlocks it, the children learn once it stands (phaseb.test.ts)
    trigger(s, 'friar_school'); choose(s, 'accept');
    expect(s.flags.unlock_school).toBe(true);
  });
  it('lets a fair lord hear a plea that a greedy one ignores', () => {
    for (const [temper, expected] of [['fair', 'then'], ['greedy', 'else']] as const) {
      const s = newGame(1);
      s.lord.temper = temper;
      s.res.gold = 100;
      trigger(s, 'lord_tax'); choose(s, 'plead', fixedRng([0.5]));
      expect(s.events.pending?.outcome, temper).toBe(expected);
    }
  });
  it('never counts a ruin as a building site', () => {
    const s = newGame(1);
    s.buildings.push({ id: s.nextId++, type: 'chapel', x: 0, y: 0, built: false, progress: 0, ruined: true });
    expect(eligible(s, EVENTS.find((d) => d.id === 'carpenter_cross')!)).toBe(false);
    void pillage;
  });
  it('writes « first storehouse » once, even after a rebuild', () => {
    const s = newGame(1);
    s.res.wood = 999; s.res.stone = 999;
    const p = findSpot(s, 'storehouse')!;
    const sh = placeBuilding(s, 'storehouse', p.x, p.y)!;
    progressConstruction(s, BUILDINGS.storehouse.workDays);
    sh.ruined = true; sh.built = false; sh.progress = 0;
    rebuild(s, sh.id);
    progressConstruction(s, BUILDINGS.storehouse.workDays);
    expect(s.chronicle.filter((e) => e.key === 'chronicle.built.storehouse')).toHaveLength(1);
  });
});

describe('C/D. land and workers', () => {
  it('gives up land on the side of the neighbour who takes it', () => {
    const s = newGame(1);
    const c = s.map.size / 2;
    const before = s.map.owner.slice();
    loseLand(s, 20, 0);
    const dir = s.map.neighborDirs[0];
    let sum = 0, n = 0;
    s.map.owner.forEach((o, i) => {
      if (o === before[i]) return;
      const x = i % s.map.size, y = (i / s.map.size) | 0;
      sum += Math.cos(Math.atan2(y + 0.5 - c, x + 0.5 - c) - dir); n++;
    });
    expect(sum / n).toBeGreaterThan(0.5);
  });
  it('lets the farthest worker go first when a trade shrinks', () => {
    const s = newGame(1);
    s.res.wood = 999; s.res.stone = 999;
    const p = findSpot(s, 'woodcutter')!;
    placeBuilding(s, 'woodcutter', p.x, p.y)!.built = true;
    setJobTarget(s, 'woodcutter', 2);
    assignWorkers(s, occupancy(s));
    const [a, b] = s.villagers.filter((v) => v.job === 'woodcutter');
    a.workDist = 30; b.workDist = 5; // the first in line lives far away
    setJobTarget(s, 'woodcutter', 1);
    assignWorkers(s, occupancy(s));
    expect(a.job).toBeNull();
    expect(b.job).toBe('woodcutter');
  });
});

void DAYS_PER_YEAR;
