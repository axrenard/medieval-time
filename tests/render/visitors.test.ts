import { describe, expect, it } from 'vitest';
import { EVENTS } from '../../src/content/events';
import { riverLine, visitorKind, visitorRoute, wayToSquare } from '../../src/render/visitorRoute';
import { BUILDINGS } from '../../src/content/buildings';
import { occupancy, rectOf } from '../../src/sim/grid';
import { idx, T } from '../../src/sim/map';
import { isRoad, roadNearest } from '../../src/sim/road';
import { newGame } from '../../src/sim/state';

describe('visitors on the map', () => {
  it('each kind of event brings its people: the king’s men, merchants, pilgrims, newcomers', () => {
    expect(visitorKind('royal_tax')).toBe('rider');
    expect(visitorKind('lord_envoy')).toBe('rider');
    expect(visitorKind('merchant')).toBe('cart');
    expect(visitorKind('relic_pilgrims')).toBe('pilgrim');
    expect(visitorKind('travellers_settle')).toBe('traveller');
    expect(visitorKind('quarrel')).toBeNull();
    // every event named in the table exists
    for (const id of ['lord_tax', 'fair', 'pilgrims', 'refugees', 'land_settlers', 'merchant_caravan']) expect(EVENTS.some((e) => e.id === id), id).toBe(true);
  });
  it('from the road to the square, a way round the buildings, tile by tile', () => {
    for (const seed of [2, 5]) {
      const s = newGame(seed), occ = occupancy(s);
      const sq = s.buildings.find((b) => b.type === 'square')!;
      const way = wayToSquare(s, occ)!;
      expect(way, `seed ${seed}`).not.toBeNull();
      // from the road where it comes nearest the village...
      const j = roadNearest(s.map);
      expect(way[0]).toEqual({ x: j.x + 0.5, y: j.y + 0.5 });
      // ...one step at a time, never through a building...
      for (let k = 1; k < way.length; k++) expect(Math.abs(way[k].x - way[k - 1].x) + Math.abs(way[k].y - way[k - 1].y)).toBe(1);
      const byId = new Map(s.buildings.map((b) => [b.id, b]));
      for (const p of way) {
        const id = occ[idx(s.map, Math.floor(p.x), Math.floor(p.y))];
        if (id >= 0) expect(BUILDINGS[byId.get(id)!.type].walkable, `${byId.get(id)!.type} at ${p.x},${p.y}`).toBe(true);
      }
      // ...to the edge of the square
      const r = rectOf(sq), last = way[way.length - 1];
      const off = Math.max(r.x - last.x, 0, last.x - (r.x + r.w)) + Math.max(r.y - last.y, 0, last.y - (r.y + r.h));
      expect(off).toBeLessThanOrEqual(1);
      expect(way.slice(1).filter((p) => isRoad(s.map, Math.floor(p.x), Math.floor(p.y))).length).toBeLessThan(4);
      // as straight as the tiles allow: no long detour in an L
      const a = way[0], b = way[way.length - 1], l = Math.hypot(b.x - a.x, b.y - a.y);
      const aside = Math.max(...way.map((p) => Math.abs((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) / l));
      expect(aside, `seed ${seed}`).toBeLessThan(3);
    }
  });
  it('they come along the royal road, from some way off, then by that way to the square', () => {
    const s = newGame(2);
    const sq = s.buildings.find((b) => b.type === 'square')!;
    const target = { x: sq.x + 2, y: sq.y + 2 };
    const way = wayToSquare(s, occupancy(s))!;
    const route = visitorRoute(s.map, way, target, 0.3);
    expect(route.length).toBeGreaterThan(10);
    const first = route[0];
    expect(s.map.road!.some((p) => p.x + 0.5 === first.x && p.y + 0.5 === first.y)).toBe(true);
    expect(route[route.length - 1]).toEqual(target);
    // the start is well out along the road
    expect(Math.hypot(first.x - target.x, first.y - target.y)).toBeGreaterThan(20);
    // then the way, all of it, in order (they leave by it too: the route is walked back)
    const at = route.findIndex((p) => p.x === way[0].x && p.y === way[0].y);
    expect(route.slice(at, at + way.length)).toEqual(way);
  });
  it('the river’s course, for the boats', () => {
    const s = newGame(2);
    const line = riverLine(s.map);
    expect(line.length).toBeGreaterThan(60);
    for (const p of line.slice(0, 20)) {
      const t = s.map.terrain[idx(s.map, Math.floor(p.x), Math.floor(p.y))];
      expect([T.water, T.ford]).toContain(t);
    }
  });
});
