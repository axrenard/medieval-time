import { describe, expect, it } from 'vitest';
import { newGame } from '../../src/sim/state';

describe('founding diplomacy', () => {
  it('gives the hamlet a lord and one neighbour per direction', () => {
    const s = newGame(1);
    expect(s.lord.name.length).toBeGreaterThan(0);
    expect(s.lord.relation).toBe(0);
    expect(s.neighbors).toHaveLength(s.map.neighborDirs.length);
    expect(new Set(s.neighbors.map((n) => n.name)).size).toBe(s.neighbors.length);
    for (const n of s.neighbors) {
      expect(n.relation).toBeGreaterThanOrEqual(0);
      expect(n.relation).toBeLessThanOrEqual(20);
      expect(n.strength).toBeGreaterThanOrEqual(8);
      expect(n.allied).toBe(false);
    }
    expect(s.vassalOf).toBeNull();
  });
});
