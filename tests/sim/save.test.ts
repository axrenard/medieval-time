import { describe, expect, it } from 'vitest';
import { createAutosaver, createStore, deserialize, peekSlot, probeStorage, SAVE_KEY, SaveError, serialize, slotKey, SLOTS } from '../../src/sim/save';
import { newGame } from '../../src/sim/state';
import { idx, T } from '../../src/sim/map';
import { occupancy } from '../../src/sim/grid';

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

describe('a game saved when the town hall housed the chief’s family', () => {
  it('moves them out once loaded, into a hut of their own when beds run short', () => {
    const s = newGame(2);
    const council = s.buildings.find((b) => b.type === 'council')!;
    const hut = s.buildings.find((b) => b.id === s.villagers.find((v) => v.role === 'chief')!.home)!;
    // as it was: the chief's family at the town hall, and no third hut
    for (const v of s.villagers) if (v.home === hut.id) v.home = council.id;
    s.buildings = s.buildings.filter((b) => b !== hut);
    const back = deserialize(serialize(s));
    expect(back.villagers.some((v) => v.home === council.id)).toBe(false);
    const beds = back.buildings.filter((b) => b.type === 'hut' && b.built).length * 4;
    expect(beds).toBeGreaterThanOrEqual(back.villagers.length);
  });
});

describe('a game saved with a broken river', () => {
  it('finds it whole again once loaded, except under its buildings', () => {
    const s = newGame(1), m = s.map, occ = occupancy(s);
    const wet = (x: number, y: number) => m.terrain[idx(m, x, y)] === T.water || m.terrain[idx(m, x, y)] === T.ford;
    const vertical = Array.from({ length: m.size }, (_, y) => y).every((y) => Array.from({ length: m.size }, (_, x) => x).some((x) => wet(x, y)));
    const at = (line: number, p: number) => (vertical ? idx(m, p, line) : idx(m, line, p));
    // break it at line 10 (far from the village): its band moves four tiles aside
    const band = Array.from({ length: m.size }, (_, p) => p).filter((p) => (vertical ? wet(p, 10) : wet(10, p)));
    for (const p of band) m.terrain[at(10, p)] = T.grass;
    for (const p of band) m.terrain[at(10, p + 4)] = T.water;
    const back = deserialize(serialize(s));
    const hi = band[band.length - 1];
    expect(occ[at(10, hi + 1)]).toBe(-1);
    expect(back.map.terrain[at(10, hi + 1)]).toBe(T.water);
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

describe('three save slots', () => {
  it('the first slot keeps the old single save; each slot has its own key and backup', () => {
    expect(slotKey(1)).toBe(SAVE_KEY);
    expect(new Set(SLOTS.map(slotKey)).size).toBe(3);
    const storage = fakeStorage();
    const a = newGame(3), b = newGame(4);
    b.hamletName = 'Deuxième';
    createStore(storage, slotKey(1)).save(a);
    createStore(storage, slotKey(2)).save(b);
    expect((createStore(storage, slotKey(1)).load() as typeof a).hamletName).toBe(a.hamletName);
    expect((createStore(storage, slotKey(2)).load() as typeof b).hamletName).toBe('Deuxième');
    expect(createStore(storage, slotKey(3)).load()).toBeNull();
  });
  it('a slot is summed up for the home page: its place and date, empty, or unreadable', () => {
    const storage = fakeStorage({ [slotKey(3)]: '{oops' });
    const g = newGame(3);
    g.rank = 'village';
    createStore(storage, slotKey(1)).save(g);
    expect(peekSlot(storage, 1)).toEqual({ name: g.hamletName, rank: 'village', day: 0, arms: g.arms });
    expect(peekSlot(storage, 2)).toBeNull();
    expect(peekSlot(storage, 3)).toBe('unreadable');
  });
});
