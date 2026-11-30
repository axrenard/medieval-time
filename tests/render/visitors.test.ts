import { describe, expect, it } from 'vitest';
import { EVENTS } from '../../src/content/events';
import { riverLine, visitorKind, visitorRoute } from '../../src/render/visitorRoute';
import { idx, T } from '../../src/sim/map';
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
  it('they come along the royal road, from some way off, then to the square', () => {
    const s = newGame(2);
    const sq = s.buildings.find((b) => b.type === 'square')!;
    const target = { x: sq.x + 2, y: sq.y + 2 };
    const route = visitorRoute(s.map, target, 0.3);
    expect(route.length).toBeGreaterThan(10);
    const first = route[0];
    expect(s.map.road!.some((p) => p.x + 0.5 === first.x && p.y + 0.5 === first.y)).toBe(true);
    expect(route[route.length - 1]).toEqual(target);
    // the start is well out along the road
    expect(Math.hypot(first.x - target.x, first.y - target.y)).toBeGreaterThan(20);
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
