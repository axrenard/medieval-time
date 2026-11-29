import { describe, expect, it } from 'vitest';
import { wanderTarget, workSpot } from '../../src/render/walkers';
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

describe('wandering', () => {
  it('never picks a stroll that crosses a building', () => {
    // a 2x2 house at (10,10) on a 20x20 map, the villager just in front of it
    const blocked = (x: number, y: number) => (x >= 10 && x < 12 && y >= 10 && y < 12 ? 1 : 0);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 200; i++) {
      const to = wanderTarget({ x: 11, y: 12.5 }, { x: 11, y: 11 }, 3, rnd, blocked);
      if (!to) continue;
      for (let k = 0; k <= 20; k++) {
        const x = 11 + (to.x - 11) * (k / 20), y = 12.5 + (to.y - 12.5) * (k / 20);
        expect(blocked(Math.floor(x), Math.floor(y))).toBe(0);
      }
    }
  });
});

describe('wandering out', () => {
  it('lets a villager standing inside a building walk out', () => {
    const blocked = (x: number, y: number) => (x >= 10 && x < 12 && y >= 10 && y < 12 ? 1 : 0);
    let seed = 3;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    expect(wanderTarget({ x: 11, y: 11 }, { x: 11, y: 11 }, 3, rnd, blocked)).not.toBeNull();
  });
});

describe('leaving home', () => {
  it('walks out of its own house without crossing another one', () => {
    // house A at (10,10) 2x2, house B right next to it at (12,10) 2x2
    const inA = (x: number, y: number) => x >= 10 && x < 12 && y >= 10 && y < 12;
    const inB = (x: number, y: number) => x >= 12 && x < 14 && y >= 10 && y < 12;
    const blocked = (x: number, y: number) => (inA(x, y) ? 1 : inB(x, y) ? 2 : 0);
    let seed = 11;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 200; i++) {
      const to = wanderTarget({ x: 11, y: 11 }, { x: 12, y: 11 }, 3, rnd, blocked);
      if (!to) continue;
      let out = false;
      for (let k = 0; k <= 50; k++) {
        const x = Math.floor(11 + (to.x - 11) * (k / 50)), y = Math.floor(11 + (to.y - 11) * (k / 50));
        expect(inB(x, y)).toBe(false);
        if (!inA(x, y)) out = true;
        else expect(out).toBe(false); // never back into its own house
      }
    }
  });
});
