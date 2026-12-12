import { describe, expect, it } from 'vitest';
import { canPlace, findSpot, placeBuilding } from '../../src/sim/build';
import { idx, OWNER_HAMLET, T } from '../../src/sim/map';
import { erasePaths, extendStroke, isPath, layPath, pathRoute } from '../../src/sim/paths';
import { deserialize, serialize } from '../../src/sim/save';
import { newGame } from '../../src/sim/state';
import { isTrail } from '../../src/sim/trail';
import type { GameState, Point } from '../../src/sim/types';

/** Two open tiles of our land, a few tiles apart (a free 4x4 spot, its corners). */
const ends = (s: GameState): [Point, Point] => {
  const p = findSpot(s, 'clear4', true) ?? findSpot(s, 'square', true)!;
  for (let y = p.y; y < p.y + 4; y++) for (let x = p.x; x < p.x + 4; x++) s.map.terrain[idx(s.map, x, y)] = T.grass;
  return [{ x: p.x, y: p.y }, { x: p.x + 3, y: p.y + 3 }];
};

describe('the village’s own paths (Axel, 02/12)', () => {
  it('two taps: the shortest way over open ground of ours, one step at a time', () => {
    const s = newGame(1), [a, b] = ends(s);
    const way = pathRoute(s, a, b)!;
    expect(way[0]).toEqual(a);
    expect(way[way.length - 1]).toEqual(b);
    expect(way).toHaveLength(7);
    for (let k = 1; k < way.length; k++) expect(Math.abs(way[k].x - way[k - 1].x) + Math.abs(way[k].y - way[k - 1].y)).toBe(1);
    expect(pathRoute(s, a, a)).toEqual([a]);
  });
  it('not off our land, nor under a building, nor on water', () => {
    const s = newGame(1), [a] = ends(s);
    const out = s.map.owner.findIndex((o) => o !== OWNER_HAMLET);
    expect(pathRoute(s, a, { x: out % s.map.size, y: Math.floor(out / s.map.size) })).toBeNull();
    const hut = s.buildings.find((x) => x.type === 'hut')!;
    expect(pathRoute(s, a, { x: hut.x, y: hut.y })).toBeNull();
  });
  it('laid, nothing is built on it until it is erased; the eraser takes a whole rectangle', () => {
    const s = newGame(1), [a, b] = ends(s);
    expect(layPath(s, pathRoute(s, a, b)!)).toBe(7);
    expect(isPath(s.map, a.x, a.y) && isPath(s.map, b.x, b.y)).toBe(true);
    expect(canPlace(s, 'well', a.x, a.y)).toEqual({ ok: false, reason: 'path' });
    expect(layPath(s, [a])).toBe(0); // already there
    expect(erasePaths(s, { x: b.x, y: b.y }, { x: b.x - 1, y: b.y - 1 })).toBeGreaterThan(0);
    expect(isPath(s.map, b.x, b.y)).toBe(false);
    expect(isPath(s.map, a.x, a.y)).toBe(true);
    expect(erasePaths(s, a, b)).toBeGreaterThan(0);
    expect(s.map.paths ?? []).toHaveLength(0);
    expect(placeBuilding(s, 'well', a.x, a.y)).not.toBeNull();
  });
  it('never on the trail to the square (it stays as it is), and kept in the save', () => {
    const s = newGame(1);
    const t = s.map.trail!.find((p) => s.map.owner[idx(s.map, p.x, p.y)] === OWNER_HAMLET)!;
    expect(isTrail(s.map, t.x, t.y)).toBe(true);
    expect(layPath(s, [t])).toBe(0);
    const [a, b] = ends(s);
    layPath(s, pathRoute(s, a, b)!);
    const back = deserialize(serialize(s))!;
    expect(isPath(back.map, a.x, a.y)).toBe(true);
  });
});

describe('a path drawn with the finger or the mouse (revue ergonomie, 11/12)', () => {
  const xy = (st: Point[]) => st.map((p) => `${p.x},${p.y}`).join(' ');
  it('follows the pointer tile by tile, fills a jump across then down, and takes back the last tile', () => {
    let st = extendStroke([], { x: 2, y: 2 });
    st = extendStroke(st, { x: 3, y: 2 });
    st = extendStroke(st, { x: 3, y: 2 }); // the same tile: nothing new
    st = extendStroke(st, { x: 5, y: 4 }); // a jump: across, then down
    expect(xy(st)).toBe('2,2 3,2 4,2 5,2 5,3 5,4');
    st = extendStroke(st, { x: 5, y: 3 }); // back over the last tile
    expect(xy(st)).toBe('2,2 3,2 4,2 5,2 5,3');
  });
});
