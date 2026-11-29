import { describe, expect, it } from 'vitest';
import { createRng } from '../../src/sim/rng';

describe('rng', () => {
  it('is deterministic for a seed', () => {
    const a = createRng(42), b = createRng(42);
    const sa = [1, 2, 3, 4, 5].map(() => a.next());
    const sb = [1, 2, 3, 4, 5].map(() => b.next());
    expect(sa).toEqual(sb);
    expect(new Set(sa).size).toBe(5);
  });
  it('continues the same sequence from state()', () => {
    const a = createRng(9);
    a.next(); a.next();
    const b = createRng(a.state());
    expect(b.next()).toBe(a.next());
  });
  it('int stays in [min, maxExcl)', () => {
    const r = createRng(1);
    for (let i = 0; i < 1000; i++) {
      const v = r.int(3, 7);
      expect(v).toBeGreaterThanOrEqual(3);
      expect(v).toBeLessThanOrEqual(6);
    }
  });
  it('chance(0) never, chance(1) always', () => {
    const r = createRng(5);
    for (let i = 0; i < 200; i++) {
      expect(r.chance(0)).toBe(false);
      expect(r.chance(1)).toBe(true);
    }
  });
  it('pick returns an element', () => {
    expect(['a', 'b']).toContain(createRng(3).pick(['a', 'b']));
  });
});
