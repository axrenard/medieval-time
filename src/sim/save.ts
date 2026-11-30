import { START_RESOURCES } from '../content/balance';
import { EVENTS } from '../content/events';
import { TRAITS } from '../content/traits';
import { canPlace, findSpot } from './build';
import { JOBS } from './jobs';
import { placeMark } from './marks';
import { LORD_NAMES, VILLAGE_NOTABLES } from '../content/names';
import { createRng } from './rng';
import { addRoyalRoad, isRoad, placeRelay } from './road';
import { foundDiplomacy, makeVillager, SQUARE_AT } from './state';
import { GOODS, RESOURCES, SAVE_VERSION, type GameState } from './types';

export { SAVE_VERSION };
export const SAVE_KEY = 'medieval-time/save';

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
  // a village saved before the priest existed gets him
  if (s.rank !== 'hamlet' && s.rank && !s.villagers.some((v) => v.role === 'priest')) {
    const n = VILLAGE_NOTABLES.priest;
    const priest = makeVillager(s, createRng(s.seed), { ageYears: n.age, sex: n.sex, name: n.name, role: 'priest' });
    s.villagers.push(priest);
    const p = findSpot(s, 'hut', true);
    if (p) { s.buildings.push({ id: s.nextId++, type: 'hut', x: p.x, y: p.y, built: true, progress: 3 }); priest.home = s.nextId - 1; }
  }
  if (s.rank === 'bourg' && !s.villagers.some((v) => v.role === 'merchant')) {
    const n = VILLAGE_NOTABLES.merchant;
    s.villagers.push(makeVillager(s, createRng(s.seed + 1), { ageYears: n.age, sex: n.sex, name: n.name, role: 'merchant' }));
  }
  // the lord of the old saves is now the king (decision of 30/11)
  if (s.lord && /^(Sire|Dame) /.test(s.lord.name)) s.lord.name = LORD_NAMES[s.seed % LORD_NAMES.length];
  // the royal road and its old relay came later
  if (s.map && (!s.map.road || s.map.roadWidth !== 2)) {
    addRoyalRoad(s.map, s.seed);
    // the road grew two tiles wide: a relay still in ruins that it now runs over is raised again beside it
    const r = s.buildings?.find((b) => b.type === 'relay');
    if (r && r.ruined && [0, 1].some((dy) => [0, 1].some((dx) => isRoad(s.map, r.x + dx, r.y + dy)))) s.buildings = s.buildings.filter((b) => b !== r);
  }
  if (s.map && s.buildings) placeRelay(s);
  // traits that were dropped (hardworking, lazy)
  for (const v of s.villagers) if (Array.isArray(v.traits)) v.traits = v.traits.filter((t) => TRAITS.includes(t));
  if (s.version === 2) {
    Object.assign(s, foundDiplomacy(s.seed, s.map), { vassalOf: null, territoryRev: 0, version: 3 });
    if (s.events.pending) s.events.pending.neighbor = null;
    for (const e of s.events.scheduled) e.neighbor = null;
  }
  return s;
}

export interface SaveStore {
  available: boolean;
  load(): GameState | null | 'corrupt' | 'outdated';
  save(s: GameState): boolean;
  clear(): void;
}

export function createStore(storage: Storage | null): SaveStore {
  return {
    available: storage !== null,
    load() {
      if (!storage) return null;
      let raw: string | null;
      try { raw = storage.getItem(SAVE_KEY); } catch { return null; }
      if (raw === null) return null;
      try { return deserialize(raw); } catch (e) { return e instanceof SaveError ? e.reason : 'corrupt'; }
    },
    save(s) {
      if (!storage) return false;
      try {
        const prev = storage.getItem(SAVE_KEY);
        if (prev !== null) {
          // Never overwrite an unreadable save without keeping a copy.
          try { deserialize(prev); } catch { storage.setItem(SAVE_KEY + '/backup', prev); }
        }
        storage.setItem(SAVE_KEY, serialize(s));
        return true;
      } catch {
        return false;
      }
    },
    clear() {
      try { storage?.removeItem(SAVE_KEY); } catch { /* nothing to do */ }
    },
  };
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
