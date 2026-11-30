import { describe, expect, it } from 'vitest';
import { bridgeRuns, roadDecor, underBuilding } from '../../src/render/roadDecor';
import { laneOf } from '../../src/render/visitorRoute';
import { generateMap, idx, T } from '../../src/sim/map';
import { isRoad, roadNearest } from '../../src/sim/road';

const distToLine = (line: { x: number; y: number }[], p: { x: number; y: number }) => Math.min(...line.map((q) => Math.hypot(q.x - p.x, q.y - p.y)));

describe('the royal road’s marks', () => {
  for (const seed of [1, 2, 7]) {
    it(`an alley of poplars on both sides, on the grass beside the way (seed ${seed})`, () => {
      const m = generateMap(seed), line = m.road!;
      const poplars = roadDecor(m).filter((d) => d.kind === 'poplar');
      expect(poplars.length).toBeGreaterThan(20);
      for (const p of poplars) {
        const x = Math.floor(p.x), y = Math.floor(p.y);
        expect(m.terrain[idx(m, x, y)]).toBe(T.grass);
        expect(isRoad(m, x, y)).toBe(false);
        const d = distToLine(line, p);
        expect(d).toBeGreaterThan(1.4);
        expect(d).toBeLessThan(2.3);
      }
    });
  }
  it('blue milestones along it, a wayside cross and a signpost on the village’s side, banners at each bridge', () => {
    const m = generateMap(2), line = m.road!, c = m.size / 2;
    const marks = roadDecor(m);
    const of = (k: string) => marks.filter((d) => d.kind === k);
    expect(of('milestone').length).toBeGreaterThan(5);
    for (const p of of('milestone')) expect(distToLine(line, p)).toBeLessThan(1.6);
    expect(of('cross')).toHaveLength(1);
    expect(of('signpost')).toHaveLength(1);
    const near = roadNearest(m), dNear = Math.hypot(near.x - c, near.y - c);
    for (const p of [...of('cross'), ...of('signpost')]) expect(Math.hypot(p.x - c, p.y - c)).toBeLessThan(dNear);
    expect(of('banner')).toHaveLength(4 * bridgeRuns(m).length);
  });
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
    const wet = line.filter((p) => m.terrain[idx(m, Math.floor(p.x), Math.floor(p.y))] === T.ford);
    expect(wet.length).toBeGreaterThan(0);
    const runs = bridgeRuns(m);
    expect(runs.length).toBeGreaterThan(0);
    // every point over the river lies within a bridge
    for (const p of wet) { const k = line.indexOf(p); expect(runs.some(([a, b]) => k > a && k < b)).toBe(true); }
  });
  it('the traffic keeps to its side of the road, edge to edge', () => {
    const m = generateMap(2), line = m.road!;
    for (const dir of [1, -1] as const) {
      const lane = laneOf(line, dir);
      expect(lane.length).toBe(line.length);
      // on the paving, off the gutter, all along
      for (const p of lane.filter((_, k) => k % 5 === 0)) {
        const d = distToLine(line, p);
        expect(d).toBeGreaterThan(0.3);
        expect(d).toBeLessThan(0.7);
      }
    }
    // the two directions keep to opposite sides
    const k = Math.floor(line.length / 2), a = laneOf(line, 1), b = laneOf(line, -1);
    const pa = a[k], pb = b[line.length - 1 - k];
    expect(Math.hypot(pa.x - pb.x, pa.y - pb.y)).toBeGreaterThan(0.6);
  });
});
