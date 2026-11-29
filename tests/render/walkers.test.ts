import { describe, expect, it } from 'vitest';
import { workSpot } from '../../src/render/walkers';
import type { Building } from '../../src/sim/types';

const b = (type: Building['type']): Building => ({ id: 1, type, x: 10, y: 10, built: true, progress: 0 });
const key = (p: { x: number; y: number }) => `${p.x},${p.y}`;

describe('work spots', () => {
  it('gives each worker of a building its own spot, outside its walls', () => {
    const spots = [0, 1, 2, 3, 4, 5].map((k) => workSpot(b('woodcutter'), k));
    expect(new Set(spots.map(key)).size).toBe(6);
    for (const p of spots) expect(p.x >= 12 || p.y >= 12).toBe(true);
  });
  it('spreads farmers over their field', () => {
    const spots = [0, 1, 2].map((k) => workSpot(b('field'), k));
    expect(new Set(spots.map(key)).size).toBe(3);
    for (const p of spots) expect(p.x > 10 && p.x < 13 && p.y > 10 && p.y < 13).toBe(true);
  });
});
