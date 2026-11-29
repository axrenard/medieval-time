export interface Rng {
  next(): number;
  int(min: number, maxExcl: number): number;
  pick<T>(a: readonly T[]): T;
  chance(p: number): boolean;
  state(): number;
}

// mulberry32: tiny, fast, and its whole state is one 32-bit number (easy to save).
export function createRng(state: number): Rng {
  let s = state >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = s;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min, maxExcl) => min + Math.floor(next() * (maxExcl - min)),
    pick: (a) => a[Math.floor(next() * a.length)],
    chance: (p) => next() < p,
    state: () => s,
  };
}
