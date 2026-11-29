import { foundDiplomacy } from './state';
import { SAVE_VERSION, type GameState } from './types';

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
  return migrate(s as GameState);
}

/** v2 (step 2) -> v3: the kingdom arrives (lord, neighbours), nothing else changes. */
function migrate(s: GameState): GameState {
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
