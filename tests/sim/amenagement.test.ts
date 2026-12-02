import { describe, expect, it } from 'vitest';
import { BUILD_GROUPS, BUILDINGS } from '../../src/content/buildings';
import { canPlace, findSpot, placeBuilding, progressConstruction, workOf } from '../../src/sim/build';
import { occupancy } from '../../src/sim/grid';
import { idx, OWNER_HAMLET, T } from '../../src/sim/map';
import { walkRegions } from '../../src/sim/path';
import { newGame } from '../../src/sim/state';

describe('clearing the land (Axel, 02/12)', () => {
  it('a site on trees and rocks of ours: done, grass, their wood and their stone', () => {
    const s = newGame(1);
    const p = findSpot(s, 'storehouse', true)!;
    const tiles = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([dx, dy]) => idx(s.map, p.x + dx, p.y + dy));
    [T.forest, T.forest, T.rock, T.grass].forEach((t, k) => (s.map.terrain[tiles[k]] = t));
    const wood = s.res.wood, stone = s.res.stone, rev = s.terrainRev ?? 0;
    expect(canPlace(s, 'clear2', p.x, p.y)).toEqual({ ok: true });
    const b = placeBuilding(s, 'clear2', p.x, p.y)!;
    expect(workOf(b)).toBe(1); // two trees (a quarter of a day each), a rock (half a day)
    progressConstruction(s, 5);
    expect(s.buildings.includes(b)).toBe(false);
    expect(tiles.every((i) => s.map.terrain[i] === T.grass)).toBe(true);
    expect([s.res.wood - wood, s.res.stone - stone]).toEqual([2, 1]);
    expect(s.terrainRev).toBe(rev + 1);
  });
  it('needs trees or rocks, on our own land, and no water', () => {
    const s = newGame(1);
    const p = findSpot(s, 'storehouse', true)!;
    expect(canPlace(s, 'clear1', p.x, p.y)).toEqual({ ok: false, reason: 'nothingToClear' });
    s.map.terrain[idx(s.map, p.x, p.y)] = T.water;
    expect(canPlace(s, 'clear1', p.x, p.y)).toEqual({ ok: false, reason: 'terrain' });
    const out = s.map.owner.findIndex((o) => o !== OWNER_HAMLET);
    s.map.terrain[out] = T.forest;
    expect(canPlace(s, 'clear1', out % s.map.size, Math.floor(out / s.map.size))).toEqual({ ok: false, reason: 'territory' });
  });
  it('the four sizes, with the bridges, under « Aménagement »', () => {
    expect(BUILD_GROUPS.land).toEqual(['clear1', 'clear2', 'clear3', 'clear4', 'woodbridge', 'bridge']);
    expect([1, 2, 3, 4].map((n) => BUILDINGS[`clear${n}` as 'clear1'].size)).toEqual([[1, 1], [2, 2], [3, 3], [4, 4]]);
  });
});

describe('the wooden bridge (Axel, 02/12)', () => {
  const bank = () => {
    const s = newGame(1);
    s.map.owner.fill(OWNER_HAMLET);
    const n = s.map.size;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (canPlace(s, 'woodbridge', x, y).ok) return { s, x, y };
    throw new Error('no bank');
  };
  it('is built without waiting for the story, and more than once', () => {
    const { s, x, y } = bank();
    expect(s.flags.unlock_woodbridge).toBeFalsy();
    placeBuilding(s, 'woodbridge', x, y)!.built = true;
    const n = s.map.size;
    let again = false;
    for (let yy = 0; yy < n && !again; yy++) for (let xx = 0; xx < n && !again; xx++) again = canPlace(s, 'woodbridge', xx, yy).ok;
    expect(again).toBe(true);
  });
  it('carries the walkers across the river once built', () => {
    const { s, x, y } = bank();
    const b = placeBuilding(s, 'woodbridge', x, y)!;
    const { dx, dy, len } = b.span!;
    const far = idx(s.map, x + dx * (len + 1), y + dy * (len + 1)), near = idx(s.map, x - dx, y - dy);
    const water = idx(s.map, x + dx, y + dy);
    expect(walkRegions(s, occupancy(s))[water]).toBe(-1);
    b.built = true;
    const reg = walkRegions(s, occupancy(s));
    expect(reg[water]).toBeGreaterThanOrEqual(0);
    expect(reg[far]).toBe(reg[near]);
  });
});
