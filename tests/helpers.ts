import type { Rng } from '../src/sim/rng';

/** Rng that replays `values` in a loop (to force chance() outcomes in tests). */
export function fixedRng(values: number[]): Rng {
  let i = 0;
  const next = () => values[i++ % values.length];
  return {
    next,
    int: (min, maxExcl) => min + Math.floor(next() * (maxExcl - min)),
    pick: (a) => a[Math.floor(next() * a.length)],
    chance: (p) => next() < p,
    state: () => i,
  };
}
