import { START_RESOURCES } from '../content/balance';
import { HAMLET_NAMES, NAMES_F, NAMES_M, NOTABLES } from '../content/names';
import { OPPOSED, TRAITS } from '../content/traits';
import { DAYS_PER_YEAR, dayOf, TICKS_PER_DAY } from './calendar';
import { generateMap } from './map';
import { createRng, type Rng } from './rng';
import { SAVE_VERSION, type Building, type GameState, type Role, type Trait, type Villager } from './types';

function pickTraits(rng: Rng): Trait[] {
  const a = rng.pick(TRAITS);
  const ok = TRAITS.filter((t) => t !== a && !OPPOSED.some(([x, y]) => (x === a && y === t) || (y === a && x === t)));
  return [a, rng.pick(ok)];
}

const NOTABLE_NAMES = Object.values(NOTABLES).map((n) => n.name);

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
    traits: o.traits ?? pickTraits(rng),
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

/** A new game starts in the morning of day 0, not at midnight. */
export const START_TICK = Math.round(TICKS_PER_DAY * 0.2);

export interface FoundingOptions { hamletName?: string; chiefName?: string; chiefSex?: 'f' | 'm' }

export function newGame(seed: number, opts: FoundingOptions = {}): GameState {
  const map = generateMap(seed);
  const rng = createRng(seed ^ 0x9e3779b9);
  const c = map.size >> 1;
  const state: GameState = {
    version: SAVE_VERSION, seed, rng: 0, tick: START_TICK, map,
    res: { ...START_RESOURCES }, buildings: [], villagers: [], nextId: 1,
    jobTargets: { builder: 0, farmer: 0, hunter: 0, woodcutter: 0, quarrier: 0 },
    weather: 'normal', today: { hungry: false, cold: false }, recentDeaths: [], alerts: [],
    hamletName: opts.hamletName ?? rng.pick(HAMLET_NAMES), rank: 'hamlet', flags: {}, buffs: [],
    events: { pending: null, history: {}, scheduled: [], lastRandomDay: 0 },
    chronicle: [], tutorial: { step: 0, skipped: false }, lowMoodDays: 0, ended: false, lateChief: null, away: [], winterDeaths: { total: 0, cold: 0 },
  };
  state.chronicle.push({ day: 0, key: 'chronicle.founding', params: { hamlet: state.hamletName } });
  const add = (type: Building['type'], x: number, y: number) => {
    const b: Building = { id: state.nextId++, type, x, y, built: true, progress: 0 };
    state.buildings.push(b);
    return b;
  };
  const council = add('council', c - 1, c - 1);
  const huts = [add('hut', c - 4, c - 1), add('hut', c + 2, c - 1)];
  const put = (v: Villager, home: Building) => { v.home = home.id; state.villagers.push(v); return v; };

  // The chief's family lives at the council.
  const chiefSex = opts.chiefSex ?? (rng.chance(0.5) ? 'f' : 'm');
  const head = put(makeVillager(state, rng, { ageYears: 42, sex: chiefSex, name: opts.chiefName, role: 'chief' }), council);
  const spouse = put(makeVillager(state, rng, { ageYears: 36, sex: chiefSex === 'f' ? 'm' : 'f' }), council);
  head.spouse = spouse.id;
  spouse.spouse = head.id;
  for (const age of [7, 4]) put(makeVillager(state, rng, { ageYears: age }), council).parents = [head.id, spouse.id];

  // The notables share the first hut; ordinary folk the second.
  for (const [role, n] of Object.entries(NOTABLES) as [Exclude<Role, 'chief'>, (typeof NOTABLES)['elder']][])
    put(makeVillager(state, rng, { ageYears: n.age, sex: n.sex, name: n.name, traits: [...n.traits], role }), huts[0]);
  for (let i = 0; i < 2; i++) put(makeVillager(state, rng, { ageYears: rng.int(20, 41) }), huts[1]);
  for (let i = 0; i < 2; i++) put(makeVillager(state, rng, { ageYears: rng.int(3, 9) }), huts[1]);
  state.rng = rng.state();
  return state;
}
