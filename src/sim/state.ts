import { START_RESOURCES } from '../content/balance';
import { ALL_NOTABLES, HAMLET_NAMES, HEALER, LORD_NAMES, NAMES_F, NAMES_M, NOTABLES, VILLAGE_NAMES } from '../content/names';
import { DAYS_PER_YEAR, dayOf, TICKS_PER_DAY } from './calendar';
import { generateMap, type GameMap } from './map';
import { placeRelay } from './road';
import { layTrail } from './trail';
import { createRng, type Rng } from './rng';
import { SAVE_VERSION, type Building, type GameStats, type GameState, type Lord, type Neighbor, type Role, type Temper, type Trait, type Villager } from './types';
import { addEntry } from './chronicle';
import { randomArms, type Arms } from '../content/arms';
import { recordReign } from './lineage';

const NOTABLE_NAMES = Object.values(ALL_NOTABLES).map((n) => n.name);

export function makeVillager(state: GameState, rng: Rng, o: { ageYears: number; sex?: 'f' | 'm'; name?: string; traits?: Trait[]; role?: Role }): Villager {
  const sex = o.sex ?? (rng.chance(0.5) ? 'f' : 'm');
  const names = sex === 'f' ? NAMES_F : NAMES_M;
  const used = new Set([...state.villagers.map((v) => v.name), ...NOTABLE_NAMES]);
  const free = names.filter((n) => !used.has(n));
  return {
    id: state.nextId++,
    name: o.name ?? rng.pick(free.length ? free : names),
    sex,
    birthDay: dayOf(state.tick) - o.ageYears * DAYS_PER_YEAR - rng.int(0, DAYS_PER_YEAR),
    traits: o.traits ?? [],
    sick: false,
    hungerDays: 0,
    happiness: 60,
    home: null,
    job: null,
    work: null,
    workDist: 0,
    role: o.role ?? null,
    spouse: null,
    parents: [],
    educated: false,
  };
}

/** The village square, right in front of the town hall (the council sits at c - 1, c - 1). */
export const SQUARE_AT = { x: (c: number) => c - 2, y: (c: number) => c + 1 };

/** A new game starts in the morning of day 0, not at midnight. */
export const START_TICK = Math.round(TICKS_PER_DAY * 0.2);

/** The lord and the neighbours, drawn from the seed alone (so an older save can get the same ones back). */
export function foundDiplomacy(seed: number, map: GameMap): { lord: Lord; neighbors: Neighbor[] } {
  const rng = createRng(seed ^ 0x51ed270b);
  const lord: Lord = { name: rng.pick(LORD_NAMES), temper: rng.pick(['greedy', 'pious', 'warlike', 'fair'] as Temper[]), relation: 0 };
  const villages = [...VILLAGE_NAMES];
  const neighbors = map.neighborDirs.map((_, id): Neighbor => {
    const name = villages.splice(rng.int(0, villages.length), 1)[0];
    return {
      id, name, chief: rng.pick(rng.chance(0.5) ? NAMES_F : NAMES_M), temper: rng.pick(['greedy', 'pious', 'warlike', 'friendly'] as Temper[]),
      relation: rng.int(0, 21), strength: rng.int(8, 21), pop: rng.int(15, 31), wealth: rng.int(20, 61), allied: false, cooldowns: {},
    };
  });
  return { lord, neighbors };
}

export const freshStats = (): GameStats => ({ clean: true, minMood: 100, hungryDays: 0, coldDeaths: 0, raids: 0, revolts: 0, spiceBought: 0, caravans: 0, successions: 0 });

export interface FoundingOptions { hamletName?: string; chiefName?: string; chiefSex?: 'f' | 'm'; arms?: Arms; house?: string }

/** The arms a game gets when none was chosen: from the seed alone (an older save gets the same ones). */
export const seedArms = (seed: number): Arms => randomArms(createRng(seed ^ 0x0a12b5));

export function newGame(seed: number, opts: FoundingOptions = {}): GameState {
  const map = generateMap(seed);
  const rng = createRng(seed ^ 0x9e3779b9);
  const c = map.size >> 1;
  const state: GameState = {
    version: SAVE_VERSION, seed, rng: 0, tick: START_TICK, map,
    res: { ...START_RESOURCES }, buildings: [], villagers: [], nextId: 1,
    jobTargets: { builder: 0, farmer: 0, hunter: 0, woodcutter: 0, quarrier: 0, artisan: 0, guard: 0, shepherd: 0, weaver: 0, brewer: 0, miner: 0, smith: 0, miller: 0, baker: 0, mason: 0, furrier: 0, papermaker: 0, soldier: 0 },
    weather: 'normal', today: { hungry: false, cold: false }, recentDeaths: [], alerts: [],
    hamletName: opts.hamletName ?? rng.pick(HAMLET_NAMES), rank: 'hamlet', flags: {}, buffs: [],
    events: { pending: null, history: {}, scheduled: [], lastRandomDay: 0 },
    chronicle: [], tutorial: { step: 0, skipped: false }, lowMoodDays: 0, ended: false, lateChief: null, away: [], winterDeaths: { total: 0, cold: 0 },
    ...foundDiplomacy(seed, map), vassalOf: null, territoryRev: 0, stats: freshStats(),
  };
  addEntry(state, 'chronicle.founding', { hamlet: state.hamletName });
  const add = (type: Building['type'], x: number, y: number) => {
    const b: Building = { id: state.nextId++, type, x, y, built: true, progress: 0 };
    state.buildings.push(b);
    return b;
  };
  add('council', c - 1, c - 1);
  add('square', SQUARE_AT.x(c), SQUARE_AT.y(c));
  const huts = [add('hut', c - 4, c - 1), add('hut', c + 2, c - 1), add('hut', c - 4, c - 4)];
  const put = (v: Villager, home: Building) => { v.home = home.id; state.villagers.push(v); return v; };

  // The chief's family lives in its own hut, behind the others (the town hall houses nobody).
  const chiefSex = opts.chiefSex ?? (rng.chance(0.5) ? 'f' : 'm');
  const head = put(makeVillager(state, rng, { ageYears: 42, sex: chiefSex, name: opts.chiefName, role: 'chief' }), huts[2]);
  const spouse = put(makeVillager(state, rng, { ageYears: 36, sex: chiefSex === 'f' ? 'm' : 'f' }), huts[2]);
  head.spouse = spouse.id;
  spouse.spouse = head.id;
  for (const age of [7, 4]) put(makeVillager(state, rng, { ageYears: age }), huts[2]).parents = [head.id, spouse.id];

  // The notables share the first hut; ordinary folk the second.
  for (const [role, n] of Object.entries(NOTABLES) as [keyof typeof NOTABLES, (typeof NOTABLES)['elder']][])
    put(makeVillager(state, rng, { ageYears: n.age, sex: n.sex, name: n.name, role }), huts[0]);
  for (let i = 0; i < 2; i++) put(makeVillager(state, rng, { ageYears: rng.int(20, 41) }), huts[1]);
  for (let i = 0; i < 2; i++) put(makeVillager(state, rng, { ageYears: rng.int(3, 9) }), huts[1]);
  // the last of these children is Bertille (the same draws as before: the rest of the world does not move)
  const girl = state.villagers[state.villagers.length - 1];
  Object.assign(girl, { name: HEALER.name, sex: HEALER.sex, role: 'healer', birthDay: dayOf(state.tick) - HEALER.age * DAYS_PER_YEAR });
  placeRelay(state);
  layTrail(state);
  state.arms = opts.arms ?? seedArms(seed);
  state.house = opts.house ?? state.hamletName;
  recordReign(state, head);
  state.rng = rng.state();
  return state;
}
