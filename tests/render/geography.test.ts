import { describe, expect, it } from 'vitest';
import { geography, isoDir, KGEO, type KPoint } from '../../src/render/kingdom/geography';
import { newGame } from '../../src/sim/state';

const dist = (a: KPoint, b: KPoint) => Math.hypot(a.x - b.x, a.y - b.y);
const angle = (from: KPoint, to: KPoint) => Math.atan2(to.y - from.y, to.x - from.x);
const angleDiff = (a: number, b: number) => { const d = Math.abs(a - b) % (2 * Math.PI); return d > Math.PI ? 2 * Math.PI - d : d; };
const toPoly = (p: KPoint, line: KPoint[]) => Math.min(...line.slice(1).map((b, i) => {
  const a = line[i], dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}));

describe('the kingdom map', () => {
  for (let seed = 1; seed <= 8; seed++) {
    it(`seed ${seed}: towns, sites, river and roads where they belong`, () => {
      const { map } = newGame(seed);
      const g = geography(seed, map);
      expect(geography(seed, map)).toBe(g);
      expect(geography(seed, newGame(seed).map)).toEqual(g);
      expect(Object.keys(g.towns).sort()).toEqual(['capital', 'fort', 'mine', 'port']);
      expect(g.sites).toHaveLength(6);
      const all = [g.home, ...Object.values(g.towns), ...g.sites];
      for (let i = 0; i < all.length; i++) {
        const p = all[i];
        expect(p.x).toBeGreaterThanOrEqual(40); expect(p.x).toBeLessThanOrEqual(KGEO.w - 40);
        expect(p.y).toBeGreaterThanOrEqual(40); expect(p.y).toBeLessThanOrEqual(KGEO.h - 40);
        for (let j = i + 1; j < all.length; j++) expect(dist(p, all[j]), `points ${i} and ${j}`).toBeGreaterThanOrEqual(KGEO.minGap);
      }
      expect(dist(g.river[0], g.home)).toBeLessThan(30);
      expect(dist(g.river.at(-1)!, g.towns.port)).toBeLessThan(30);
      for (const k of ['port', 'fort', 'mine', 'capital'] as const) {
        expect(dist(g.roads[k][0], g.home)).toBeLessThan(30);
        expect(dist(g.roads[k].at(-1)!, g.towns[k])).toBeLessThan(30);
      }
      // the capital lies where the royal road goes
      const end = map.road!.at(-1)!, c = map.size / 2, far = isoDir(Math.atan2(end.y + 0.5 - c, end.x + 0.5 - c));
      expect(angleDiff(angle(g.home, g.towns.capital), Math.atan2(far.y, far.x))).toBeLessThan(0.35);
      // the absorbed neighbours' sites lie where their lands were
      map.neighborDirs.forEach((a, k) => {
        const d = isoDir(a);
        expect(angleDiff(angle(g.home, g.sites[k]), Math.atan2(d.y, d.x)), `site ${k}`).toBeLessThan(0.15);
      });
      // the fort keeps the frontier
      const near = (k: 'port' | 'fort' | 'mine' | 'capital') => toPoly(g.towns[k], g.frontier);
      expect(near('fort')).toBeLessThan(200);
      for (const k of ['port', 'mine', 'capital'] as const) expect(near('fort')).toBeLessThan(near(k));
      for (const f of g.forests) for (const p of [...Object.values(g.towns), ...g.sites, g.home]) expect(dist(f, p)).toBeGreaterThanOrEqual(50);
    });
  }
  it('an isometric direction: east on the tiles goes down and right on the screen', () => {
    const d = isoDir(0);
    expect(d.x).toBeGreaterThan(0); expect(d.y).toBeGreaterThan(0);
    expect(Math.hypot(d.x, d.y)).toBeCloseTo(1);
  });
});

describe('the hanse on the kingdom map (Axel, 02/12): a league of the sea', () => {
  for (let seed = 1; seed <= 40; seed++) {
    it(`seed ${seed}: a town on the shore of another kingdom, an island at sea, the sea route between the harbours`, () => {
      const { map } = newGame(seed);
      const g = geography(seed, map), { island, foreign, border, route } = g.hanse;
      const sd = { x: g.towns.port.x - g.home.x, y: g.towns.port.y - g.home.y }, l = Math.hypot(sd.x, sd.y);
      const depth = (p: KPoint) => ((p.x - g.home.x) * sd.x + (p.y - g.home.y) * sd.y) / l;
      // the town of the league stands on the shore, on the map, clear of ours
      expect(toPoly(foreign, g.coast), 'on the shore').toBeLessThanOrEqual(60);
      for (const p of [foreign, island]) { expect(p.x).toBeGreaterThanOrEqual(90); expect(p.x).toBeLessThanOrEqual(KGEO.w - 90); expect(p.y).toBeGreaterThanOrEqual(90); expect(p.y).toBeLessThanOrEqual(KGEO.h - 90); }
      for (const q of [g.home, ...Object.values(g.towns), ...g.sites]) expect(dist(foreign, q)).toBeGreaterThanOrEqual(200);
      // the island is out at sea, off the coast
      expect(toPoly(island, g.coast), 'off the coast').toBeGreaterThanOrEqual(70);
      expect(depth(island)).toBeGreaterThan(depth(g.coast[g.coast.length >> 1]));
      // the border of that kingdom runs down to the sea between our port and that town (none if it stands past the fort's frontier)
      expect(toPoly(foreign, g.frontier), 'clear of the frontier').toBeGreaterThanOrEqual(60);
      if (g.hanse.beyond) expect(border).toHaveLength(0);
      else {
        expect(toPoly(border[0], g.coast)).toBeLessThanOrEqual(5);
        expect(dist(border[0], g.towns.port)).toBeLessThan(dist(foreign, g.towns.port));
      }
      // the league's sea route: from our port, by the island, to that town
      expect(dist(route[0], g.towns.port)).toBeLessThanOrEqual(80);
      expect(Math.min(...route.map((p) => dist(p, island)))).toBeLessThanOrEqual(90);
      expect(dist(route.at(-1)!, foreign)).toBeLessThanOrEqual(80);
    });
  }
});
