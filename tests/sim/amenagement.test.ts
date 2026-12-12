import { describe, expect, it } from 'vitest';
import { BUILD_GROUPS, BUILDINGS } from '../../src/content/buildings';
import { canPlace, clampArea, findSpot, placeBuilding, planClearing, progressConstruction, workOf } from '../../src/sim/build';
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
  it('the four sizes of site (the clearing tool cuts a rectangle into them); the bridges under « Aménagement »', () => {
    expect(BUILD_GROUPS.land).toEqual(['woodbridge', 'bridge']);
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

describe('the clearing tool: one stroke over a rectangle (revue ergonomie, 11/12)', () => {
  /** A block of our land: open ground, then trees on chosen tiles. */
  const field = (w: number, h: number) => {
    const s = newGame(1);
    const n = s.map.size, occ = occupancy(s);
    let p = { x: 0, y: 0 };
    search: for (let y = 0; y + h <= n; y++) for (let x = 0; x + w <= n; x++) {
      let ok = true; // our open ground or woods, nothing on it: a clearing could go on every tile
      for (let ty = y; ty < y + h && ok; ty++) for (let tx = x; tx < x + w && ok; tx++) {
        const c = canPlace(s, 'clear1', tx, ty, occ);
        ok = c.ok || c.reason === 'nothingToClear';
      }
      if (ok) { p = { x, y }; break search; }
    }
    for (let ty = p.y; ty < p.y + h; ty++) for (let tx = p.x; tx < p.x + w; tx++) s.map.terrain[idx(s.map, tx, ty)] = T.forest;
    return { s, p };
  };
  const area = (plan: { type: string }[]) => plan.reduce((n, q) => n + Number(q.type.slice(5)) ** 2, 0);

  it('a forest of 8×8: four sites of 4×4, every tree covered once', () => {
    const { s, p } = field(8, 8);
    const plan = planClearing(s, p, { x: p.x + 7, y: p.y + 7 });
    expect(plan.map((q) => q.type)).toEqual(['clear4', 'clear4', 'clear4', 'clear4']);
    plan.forEach((q) => placeBuilding(s, q.type as 'clear4', q.x, q.y));
    expect(s.buildings.filter((b) => b.type === 'clear4')).toHaveLength(4);
  });
  it('a rectangle that is not square (5×3): squares that cover it all, none overlapping', () => {
    const { s, p } = field(5, 3);
    const plan = planClearing(s, { x: p.x + 4, y: p.y + 2 }, p); // corners either way round
    expect(area(plan)).toBe(15);
    for (const q of plan) expect(placeBuilding(s, q.type as 'clear1', q.x, q.y)).not.toBeNull();
  });
  it('only where there is something to clear; round what stands in the way', () => {
    const { s, p } = field(4, 4);
    s.map.terrain[idx(s.map, p.x + 3, p.y + 3)] = T.grass;
    s.map.terrain[idx(s.map, p.x + 1, p.y + 1)] = T.water; // the 4×4 no longer fits: smaller pieces round the water
    const plan = planClearing(s, p, { x: p.x + 3, y: p.y + 3 });
    expect(plan.length).toBeGreaterThan(1);
    expect(plan.every((q) => canPlace(s, q.type as 'clear1', q.x, q.y).ok)).toBe(true);
    const water = { x: p.x + 1, y: p.y + 1 };
    expect(plan.some((q) => { const n = Number(q.type.slice(5)); return water.x >= q.x && water.x < q.x + n && water.y >= q.y && water.y < q.y + n; })).toBe(false);
    expect(planClearing(s, { x: p.x + 3, y: p.y + 3 }, { x: p.x + 3, y: p.y + 3 })).toEqual([]);
  });
  it('one stroke is at most 10×10 from the first corner', () => {
    expect(clampArea({ x: 20, y: 20 }, { x: 40, y: 5 }).b).toEqual({ x: 29, y: 11 });
    expect(clampArea({ x: 20, y: 20 }, { x: 22, y: 21 }).b).toEqual({ x: 22, y: 21 });
  });
});
