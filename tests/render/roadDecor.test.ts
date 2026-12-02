import { describe, expect, it } from 'vitest';
import { bridgeRuns, roadDecor, roadLine, underBuilding } from '../../src/render/roadDecor';
import { laneOf } from '../../src/render/visitorRoute';
import { generateMap, idx, T } from '../../src/sim/map';
import { isRoad, roadNearest } from '../../src/sim/road';

const distToLine = (line: { x: number; y: number }[], p: { x: number; y: number }) => Math.min(...line.map((q) => Math.hypot(q.x - p.x, q.y - p.y)));

describe('the royal road’s marks', () => {
  for (const seed of [1, 2, 7]) {
    it(`an alley of poplars on both sides, each in the middle of an open tile beside the way (seed ${seed})`, () => {
      const m = generateMap(seed), line = roadLine(m);
      const poplars = roadDecor(m).filter((d) => d.kind === 'poplar');
      expect(poplars.length).toBeGreaterThan(20);
      for (const p of poplars) {
        const x = Math.floor(p.x), y = Math.floor(p.y);
        expect([T.grass, T.fertile]).toContain(m.terrain[idx(m, x, y)]);
        expect(isRoad(m, x, y)).toBe(false);
        expect([p.x - x, p.y - y]).toEqual([0.5, 0.5]);
        const d = distToLine(line, p);
        expect(d).toBeGreaterThan(0.99);
        expect(d).toBeLessThan(1.42);
      }
    });
  }
  it('blue milestones along it, a wayside cross and a signpost on the village’s side, banners at each bridge', () => {
    const m = generateMap(2), line = roadLine(m), c = m.size / 2;
    const marks = roadDecor(m);
    const of = (k: string) => marks.filter((d) => d.kind === k);
    expect(of('milestone').length).toBeGreaterThan(5);
    for (const p of of('milestone')) expect(distToLine(line, p)).toBeLessThan(1.42);
    expect(of('cross')).toHaveLength(1);
    expect(of('signpost')).toHaveLength(1);
    // on the village's side of the road: the side of the map's centre (the road runs straight since 02/12)
    const a = m.road![0], z = m.road![m.road!.length - 1];
    const side = (x: number, y: number) => Math.sign((z.x - a.x) * (y - a.y - 0.5) - (z.y - a.y) * (x - a.x - 0.5));
    for (const p of [...of('cross'), ...of('signpost')]) expect(side(p.x, p.y)).toBe(side(c, c));
    expect(of('banner').length).toBeGreaterThan(0);
    expect(of('banner').length).toBeLessThanOrEqual(4 * bridgeRuns(m).length);
    // never two on the same tile
    const tiles = marks.map((d) => `${Math.floor(d.x)},${Math.floor(d.y)}`);
    expect(new Set(tiles).size).toBe(tiles.length);
  });
  for (const seed of [1, 2, 3, 5, 7]) {
    it(`no tree stands just in front of a milestone, to hide it (seed ${seed})`, () => {
      const m = generateMap(seed), marks = roadDecor(m);
      const poplars = new Set(marks.filter((d) => d.kind === 'poplar').map((d) => `${Math.floor(d.x)},${Math.floor(d.y)}`));
      for (const p of marks.filter((d) => d.kind === 'milestone')) {
        const x = Math.floor(p.x), y = Math.floor(p.y);
        for (const [dx, dy] of [[1, 0], [0, 1], [1, 1]]) {
          expect(poplars.has(`${x + dx},${y + dy}`)).toBe(false);
          expect(m.terrain[idx(m, x + dx, y + dy)]).not.toBe(T.forest);
        }
      }
    });
  }
  it('a poplar or a mark goes where a building now stands, or touches it', () => {
    const hut = [{ x: 10, y: 10, w: 2, h: 2 }];
    expect(underBuilding({ x: 11, y: 11 }, hut)).toBe(true);
    expect(underBuilding({ x: 12.2, y: 11 }, hut)).toBe(true);
    expect(underBuilding({ x: 9.8, y: 9.8 }, hut)).toBe(true);
    expect(underBuilding({ x: 13, y: 11 }, hut)).toBe(false);
    expect(underBuilding({ x: 11, y: 8.9 }, hut)).toBe(false);
  });
  it('a bridge wherever the road crosses the river', () => {
    const m = generateMap(2), line = m.road!;
    const wet = line.filter((p) => m.terrain[idx(m, p.x, p.y)] === T.ford);
    expect(wet.length).toBeGreaterThan(0);
    const runs = bridgeRuns(m);
    expect(runs.length).toBeGreaterThan(0);
    // every point over the river lies within a bridge
    for (const p of wet) { const k = line.indexOf(p); expect(runs.some(([a, b]) => k > a && k < b)).toBe(true); }
  });
  it('the traffic keeps to its side of the road, edge to edge', () => {
    const m = generateMap(2), line = roadLine(m);
    for (const dir of [1, -1] as const) {
      const lane = laneOf(line, dir);
      expect(lane.length).toBe(line.length);
      // on the paving, off the gutter, all along
      for (const p of lane.filter((_, k) => k % 5 === 0)) {
        const d = distToLine(line, p);
        expect(d).toBeGreaterThan(0.1);
        expect(d).toBeLessThan(0.3);
      }
    }
    // the two directions keep to opposite sides
    const k = Math.floor(line.length / 2), a = laneOf(line, 1), b = laneOf(line, -1);
    const pa = a[k], pb = b[line.length - 1 - k];
    expect(Math.hypot(pa.x - pb.x, pa.y - pb.y)).toBeGreaterThan(0.3);
  });
});
