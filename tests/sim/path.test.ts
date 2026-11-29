import { describe, expect, it } from 'vitest';
import { findPath } from '../../src/sim/path';
import { T, type GameMap, type Terrain } from '../../src/sim/map';
import type { GameState } from '../../src/sim/types';

function tinyState(gapY: number | null): GameState {
  const size = 20;
  const terrain: Terrain[] = new Array(size * size).fill(T.grass);
  for (let y = 0; y < size; y++) if (y !== gapY) terrain[y * size + 10] = T.water;
  const map: GameMap = { size, terrain, owner: new Array(size * size).fill(0), neighborDirs: [] };
  return { map, buildings: [] } as unknown as GameState;
}

describe('findPath', () => {
  const from = { x: 2, y: 2, w: 1, h: 1 }, to = { x: 17, y: 2, w: 1, h: 1 };
  it('goes through the gap in a wall of water', () => {
    const s = tinyState(15);
    const p = findPath(s, new Int32Array(400).fill(-1), from, to)!;
    expect(p).not.toBeNull();
    expect(p.some((q) => q.x === 10 && q.y === 15)).toBe(true);
    for (let i = 1; i < p.length; i++) expect(Math.abs(p[i].x - p[i - 1].x) + Math.abs(p[i].y - p[i - 1].y)).toBe(1);
  });
  it('returns null when there is no way across', () => {
    expect(findPath(tinyState(null), new Int32Array(400).fill(-1), from, to)).toBeNull();
  });
});
