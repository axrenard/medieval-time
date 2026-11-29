import { describe, expect, it } from 'vitest';
import { createStore, deserialize, SAVE_KEY, SaveError, serialize } from '../../src/sim/save';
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
