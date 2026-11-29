import { describe, expect, it } from 'vitest';
import { createAutosaver, createStore, deserialize, probeStorage, SAVE_KEY, SaveError, serialize } from '../../src/sim/save';
import { newGame } from '../../src/sim/state';

function fakeStorage(init: Record<string, string> = {}, failWrites = false): Storage {
  const data = new Map(Object.entries(init));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => { if (failWrites) throw new Error('QuotaExceededError'); data.set(k, v); },
    removeItem: (k: string) => { data.delete(k); },
    clear: () => data.clear(),
    key: () => null,
    get length() { return data.size; },
  } as Storage;
}

describe('save', () => {
  it('round-trips a game', () => {
    const s = newGame(5);
    expect(deserialize(serialize(s))).toEqual(s);
  });
  it('rejects garbage and future versions', () => {
    expect(() => deserialize('{oops')).toThrow(SaveError);
    expect(() => deserialize('{"version":99,"map":{"terrain":[]},"villagers":[],"buildings":[]}')).toThrow(SaveError);
    expect(() => deserialize('{"version":1,"map":{},"villagers":[],"buildings":[]}')).toThrow(SaveError);
  });
  it('reports a corrupt save and keeps a backup before overwriting it', () => {
    const storage = fakeStorage({ [SAVE_KEY]: '{oops' });
    const store = createStore(storage);
    expect(store.load()).toBe('corrupt');
    expect(store.save(newGame(1))).toBe(true);
    expect(storage.getItem(SAVE_KEY + '/backup')).toBe('{oops');
    expect(store.load()).not.toBe('corrupt');
  });
  it('works without storage', () => {
    const store = createStore(null);
    expect(store.available).toBe(false);
    expect(store.load()).toBeNull();
    expect(store.save(newGame(1))).toBe(false);
  });
  it('returns false when the storage is full', () => {
    expect(createStore(fakeStorage({}, true)).save(newGame(1))).toBe(false);
  });
});

describe('probeStorage', () => {
  it('rejects a storage that can be read but not written', () => {
    expect(probeStorage(() => fakeStorage({}, true))).toBeNull();
  });
  it('rejects a storage whose access throws', () => {
    expect(probeStorage(() => { throw new Error('SecurityError'); })).toBeNull();
  });
  it('accepts a working storage and leaves nothing behind', () => {
    const st = fakeStorage();
    expect(probeStorage(() => st)).toBe(st);
    expect(st.length).toBe(0);
  });
});

describe('createAutosaver', () => {
  it('warns once per run of failures', () => {
    let warned = 0;
    let fail = true;
    const store = { available: true, load: () => null, clear: () => {}, save: () => !fail };
    const autosave = createAutosaver(store, () => warned++);
    autosave(newGame(1));
    autosave(newGame(1));
    expect(warned).toBe(1);
    fail = false;
    autosave(newGame(1));
    fail = true;
    autosave(newGame(1));
    expect(warned).toBe(2);
  });
});

describe('save v2', () => {
  it('treats a v1 save as outdated and keeps a backup before replacing it', () => {
    const v1 = JSON.stringify({ ...JSON.parse(serialize(newGame(1))), version: 1 });
    const storage = fakeStorage({ [SAVE_KEY]: v1 });
    const store = createStore(storage);
    expect(store.load()).toBe('outdated');
    expect(store.save(newGame(2))).toBe(true);
    expect(storage.getItem(SAVE_KEY + '/backup')).toBe(v1);
  });
  it('starts a new game with the story fields', () => {
    const s = newGame(1);
    expect(s.version).toBe(3);
    expect(s.flags).toEqual({});
    expect(s.events.pending).toBeNull();
    expect(s.events.scheduled).toEqual([]);
    expect(s.rank).toBe('hamlet');
    expect(s.ended).toBe(false);
    expect(s.hamletName.length).toBeGreaterThan(0);
    expect(s.chronicle.map((e) => e.key)).toEqual(['chronicle.founding']);
    expect(s.villagers.every((v) => v.spouse === null || typeof v.spouse === 'number')).toBe(true);
  });
  it('uses the names given at the founding', () => {
    const s = newGame(1, { hamletName: 'Testville' });
    expect(s.hamletName).toBe('Testville');
  });
});

describe('save v3', () => {
  it('migrates a step-2 save without losing the hamlet', () => {
    const s = newGame(4);
    const old = JSON.parse(serialize(s));
    for (const k of ['lord', 'neighbors', 'vassalOf', 'territoryRev']) delete old[k];
    old.version = 2;
    const back = deserialize(JSON.stringify(old));
    expect(back.version).toBe(3);
    expect(back.neighbors.length).toBe(s.neighbors.length);
    expect(back.lord.name).toBe(s.lord.name);
    expect(back.villagers).toEqual(s.villagers);
    expect(back.chronicle).toEqual(s.chronicle);
    expect(back.vassalOf).toBeNull();
  });
  it('still refuses a step-1 save', () => {
    const v1 = JSON.stringify({ ...JSON.parse(serialize(newGame(1))), version: 1 });
    expect(createStore(fakeStorage({ [SAVE_KEY]: v1 })).load()).toBe('outdated');
  });
});
