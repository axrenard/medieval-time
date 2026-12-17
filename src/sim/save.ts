import { START_RESOURCES } from '../content/balance';
import { EVENTS } from '../content/events';
import { TRAITS } from '../content/traits';
import { canPlace, findSpot } from './build';
import { JOBS } from './jobs';
import { placeMark } from './marks';
import { LORD_NAMES, VILLAGE_NOTABLES } from '../content/names';
import { ensureKingdom } from './kingdom';
import { createRng } from './rng';
import { TICKS_PER_DAY } from './calendar';
import { addRoyalRoad, placeRelay } from './road';
import { connectRiver, idx, T } from './map';
import { finishPalisade } from './territory';
import { gateOf, layTrail } from './trail';
import { occupancy } from './grid';
import { housingCapacity } from './housing';
import { foundDiplomacy, freshStats, makeVillager, seedArms, SQUARE_AT } from './state';
import { cleanArms } from '../content/arms';
import { recordReign } from './lineage';
import { dayOf } from './calendar';
import { GOODS, RESOURCES, SAVE_VERSION, type GameState } from './types';

export { SAVE_VERSION };
export const SAVE_KEY = 'medieval-time/save';
/** Three save slots; the first keeps the key of the single save of the first versions. */
export const SLOTS = [1, 2, 3] as const;
export const slotKey = (n: number) => (n === 1 ? SAVE_KEY : `${SAVE_KEY}-${n}`);
/** The player's achievements (id -> the date it was won), whatever the slot. */
export const ACHIEVEMENTS_KEY = `${SAVE_KEY}/achievements`;
export function loadAchievements(storage: Storage): Record<string, string> {
  try { const o = JSON.parse(storage.getItem(ACHIEVEMENTS_KEY) ?? '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; }
}
export function saveAchievements(storage: Storage, won: Record<string, string>): void {
  try { storage.setItem(ACHIEVEMENTS_KEY, JSON.stringify(won)); } catch { /* only a pleasure: never worth a failure */ }
}
/** The slot played last (for « Continuer »). */
export const LAST_KEY = `${SAVE_KEY}/last`;

export class SaveError extends Error {
  constructor(readonly reason: 'corrupt' | 'outdated') { super(reason); }
}

export const serialize = (s: GameState) => JSON.stringify(s);

export function deserialize(json: string): GameState {
  let o: unknown;
  try { o = JSON.parse(json); } catch { throw new SaveError('corrupt'); }
  const s = o as Partial<GameState> | null;
  if (!s || typeof s.version !== 'number') throw new SaveError('corrupt');
  if (s.version > SAVE_VERSION) throw new SaveError('corrupt');
  // v1 (step 1, never published) is not migrated: the story needs a chief, a family and notables.
  if (s.version < 2) throw new SaveError('outdated');
  if (!Array.isArray(s.map?.terrain) || !Array.isArray(s.villagers) || !Array.isArray(s.buildings)) throw new SaveError('corrupt');
  const g = migrate(s as GameState);
  const isObj = (o: unknown) => !!o && typeof o === 'object';
  const whole = isObj(g.res) && RESOURCES.every((r) => typeof (g.res as Record<string, unknown>)[r] === 'number')
    && isObj(g.jobTargets) && isObj(g.today) && isObj(g.flags) && isObj(g.events) && Array.isArray(g.events?.scheduled)
    && Array.isArray(g.chronicle) && isObj(g.tutorial) && isObj(g.lord) && Array.isArray(g.neighbors) && Array.isArray(g.away);
  if (!whole) throw new SaveError('corrupt');
  // an event from another version of the content would freeze the game: drop it
  const known = new Set(EVENTS.map((e) => e.id));
  if (g.events.pending && !known.has(g.events.pending.id)) g.events.pending = null;
  g.events.scheduled = g.events.scheduled.filter((e) => known.has(e.id));
  return g;
}

/** v2 (step 2) -> v3: the kingdom arrives (lord, neighbours), nothing else changes. */
function migrate(s: GameState): GameState {
  // what came after the first saves: new trades, tools, the square, the palisade as a building
  if (s.jobTargets) for (const j of JOBS) s.jobTargets[j] ??= 0;
  if (s.res && typeof s.res.tools !== 'number') s.res.tools = START_RESOURCES.tools;
  if (s.res) for (const r of GOODS) if (typeof s.res[r] !== 'number') s.res[r] = 0;
  // NaN is saved as null: an empty store, not a broken save
  if (s.res) for (const r of RESOURCES) if (!Number.isFinite(s.res[r])) s.res[r] = 0;
  const council = s.buildings.find((b) => b.type === 'council');
  if (council && !s.buildings.some((b) => b.type === 'square')) {
    const c = council.x + 1, x = SQUARE_AT.x(c), y = SQUARE_AT.y(c);
    // only if nothing stands there: the square is decor, never worth a hut
    if (canPlace(s, 'square', x, y).ok) s.buildings.push({ id: s.nextId++, type: 'square', x, y, built: true, progress: 0 });
  }
  // the palisade used to be a 2x2 enclosure: it is now a fence around the land
  const old = s.buildings.filter((b) => b.type === 'palisade');
  if (old.some((b) => b.built && !b.ruined)) s.flags.palisade = true;
  if (old.length) s.buildings = s.buildings.filter((b) => b.type !== 'palisade');
  // the town hall housed the chief's family (until 01/12): they move out, into a hut of their own if beds run short
  const hall = s.buildings.find((b) => b.type === 'council');
  const atHall = hall ? s.villagers.filter((v) => v.home === hall.id) : [];
  for (const v of atHall) v.home = null;
  if (atHall.length && housingCapacity(s) < s.villagers.length) {
    const p = findSpot(s, 'hut', true);
    if (p) { s.buildings.push({ id: s.nextId++, type: 'hut', x: p.x, y: p.y, built: true, progress: 3 }); for (const v of atHall) v.home = s.nextId - 1; }
  }
  // a village saved before the priest existed gets him
  if (s.rank !== 'hamlet' && s.rank && !s.flags.left_priest && !s.villagers.some((v) => v.role === 'priest')) {
    const n = VILLAGE_NOTABLES.priest;
    const priest = makeVillager(s, createRng(s.seed), { ageYears: n.age, sex: n.sex, name: n.name, role: 'priest' });
    s.villagers.push(priest);
    const p = findSpot(s, 'hut', true);
    if (p) { s.buildings.push({ id: s.nextId++, type: 'hut', x: p.x, y: p.y, built: true, progress: 3 }); priest.home = s.nextId - 1; }
  }
  if (s.rank === 'bourg' && !s.flags.left_merchant && !s.villagers.some((v) => v.role === 'merchant')) {
    const n = VILLAGE_NOTABLES.merchant;
    s.villagers.push(makeVillager(s, createRng(s.seed + 1), { ageYears: n.age, sex: n.sex, name: n.name, role: 'merchant' }));
  }
  // the lord of the old saves is now the king (decision of 30/11)
  if (s.lord && /^(Sire|Dame) /.test(s.lord.name)) s.lord.name = LORD_NAMES[s.seed % LORD_NAMES.length];
  // the royal road and its old relay came later
  if (s.map && (!s.map.road || s.map.roadWidth === 2)) addRoyalRoad(s.map, s.seed);
  if (s.map && s.buildings) placeRelay(s);
  // a river broken where it jumped sideways (maps made before 01/12): made whole, but not under a building; a ford under the road
  if (s.map && s.buildings) {
    const occ = occupancy(s);
    connectRiver(s.map, (x, y) => occ[idx(s.map, x, y)] === -1);
    for (const p of s.map.road ?? []) if (s.map.terrain[idx(s.map, p.x, p.y)] === T.water) s.map.terrain[idx(s.map, p.x, p.y)] = T.ford;
  }
  // the trail to the square came on 01/12, and the palisade's gate with it
  if (s.map && s.buildings) { layTrail(s); if (s.flags?.palisade && !gateOf(s)) finishPalisade(s); }
  // traits that were dropped (hardworking, lazy)
  for (const v of s.villagers) if (Array.isArray(v.traits)) v.traits = v.traits.filter((t) => TRAITS.includes(t));
  if (s.version === 2) {
    Object.assign(s, foundDiplomacy(s.seed, s.map), { vassalOf: null, territoryRev: 0, version: 3 });
    if (s.events.pending) s.events.pending.neighbor = null;
    for (const e of s.events.scheduled) e.neighbor = null;
  }
  // a town saved before the kingdom beyond the map
  ensureKingdom(s);
  // a game saved before the achievements' record: its past is unknown, the « never… » ones cannot be won in it
  s.stats ??= { ...freshStats(), clean: false };
  // the arms and the lineage came on 17/12; arms from a save are checked, never trusted
  s.arms = cleanArms(s.arms) ?? seedArms(s.seed);
  if (typeof s.house !== 'string' || !s.house.trim()) s.house = s.hamletName;
  if (!Array.isArray(s.lineage)) {
    s.lineage = [];
    const head = s.villagers.find((v) => v.role === 'chief');
    if (head) { recordReign(s, head); if (s.stats.successions) s.lineage[0].from = dayOf(s.tick); else s.lineage[0].from = 0; }
  }
  return s;
}

export interface SaveStore {
  available: boolean;
  load(): GameState | null | 'corrupt' | 'outdated';
  save(s: GameState): boolean;
  clear(): void;
}

export function createStore(storage: Storage | null, key = SAVE_KEY): SaveStore {
  /** the stored save as this store last read it fine or wrote it: no need to check it again */
  let known: string | null = null;
  return {
    available: storage !== null,
    load() {
      if (!storage) return null;
      let raw: string | null;
      try { raw = storage.getItem(key); } catch { return null; }
      if (raw === null) return null;
      try { const g = deserialize(raw); known = raw; return g; } catch (e) { return e instanceof SaveError ? e.reason : 'corrupt'; }
    },
    save(s) {
      if (!storage) return false;
      try {
        const prev = storage.getItem(key);
        if (prev !== null && prev !== known) {
          // Never overwrite an unreadable save without keeping a copy.
          try { deserialize(prev); } catch { storage.setItem(key + '/backup', prev); }
        }
        const json = serialize(s);
        storage.setItem(key, json);
        known = json;
        return true;
      } catch {
        return false;
      }
    },
    clear() {
      try { storage?.removeItem(key); } catch { /* nothing to do */ }
    },
  };
}

/** What a slot holds, for the home page: its place and date, nothing, or a save that cannot be read. */
export type SlotSummary = { name: string; rank: GameState['rank']; day: number; arms?: GameState['arms'] } | 'unreadable' | null;
export function peekSlot(storage: Storage, n: number): SlotSummary {
  const g = createStore(storage, slotKey(n)).load();
  if (g === null) return null;
  if (typeof g === 'string') return 'unreadable';
  return { name: g.hamletName, rank: g.rank, day: Math.floor(g.tick / TICKS_PER_DAY), arms: g.arms };
}

/** The storage only if we can really write to it (it can be readable but full or blocked). */
export function probeStorage(get: () => Storage): Storage | null {
  try {
    const s = get();
    const key = SAVE_KEY + '/probe';
    s.setItem(key, '1');
    s.removeItem(key);
    return s;
  } catch {
    return null;
  }
}

/** Saves, and calls onFail once at the start of each run of failures (not on every season). */
export function createAutosaver(store: SaveStore, onFail: () => void): (s: GameState) => boolean {
  let failing = false;
  return (s) => {
    const ok = store.save(s);
    if (!ok && !failing) onFail();
    failing = !ok;
    return ok;
  };
}
