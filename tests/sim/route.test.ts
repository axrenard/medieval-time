import { describe, expect, it } from 'vitest';
import { BUILDINGS } from '../../src/content/buildings';
import { canPlace } from '../../src/sim/build';
import { DAYS_PER_SEASON, DAYS_PER_YEAR, TICKS_PER_DAY } from '../../src/sim/calendar';
import { welcomeBoost } from '../../src/sim/events';
import { generateMap, idx, OWNER_HAMLET, T } from '../../src/sim/map';
import { dailyMarket, MARKET, marketPrice, marketTrade } from '../../src/sim/market';
import { ROAD, isRoad, relayReached, roadTiles, seasonalRoad } from '../../src/sim/road';
import { rebuild } from '../../src/sim/ruins';
import { deserialize, serialize } from '../../src/sim/save';
import { newGame } from '../../src/sim/state';
import type { GameState } from '../../src/sim/types';

const centre = (s: GameState) => s.map.size / 2;
const relay = (s: GameState) => s.buildings.find((b) => b.type === 'relay')!;
/** Makes the spot (and its rim) the village's land; open grass under the footprint unless it is the road. */
const own = (s: GameState, x: number, y: number, w: number, h: number) => {
  for (let ty = y - 1; ty <= y + h; ty++) for (let tx = x - 1; tx <= x + w; tx++) s.map.owner[idx(s.map, tx, ty)] = OWNER_HAMLET;
  for (let ty = y; ty < y + h; ty++) for (let tx = x; tx < x + w; tx++) if (!isRoad(s.map, tx, ty)) s.map.terrain[idx(s.map, tx, ty)] = T.grass;
};

describe('the royal road', () => {
  it('crosses the whole map, a little outside the village’s first land, two tiles wide', () => {
    for (const seed of [1, 2, 3, 7, 11]) {
      const m = generateMap(seed);
      const line = m.road!;
      expect(line.length, `seed ${seed}`).toBeGreaterThan(150);
      const nearEdge = (p: { x: number; y: number }) => Math.min(p.x, p.y, m.size - p.x, m.size - p.y) < 1;
      expect(nearEdge(line[0]) && nearEdge(line[line.length - 1])).toBe(true);
      const c = m.size / 2;
      const nearest = Math.min(...line.map((p) => Math.hypot(p.x - c, p.y - c)));
      expect(nearest).toBeGreaterThan(ROAD.dist - 3);
      expect(nearest).toBeLessThan(ROAD.dist + 3);
      const tiles = roadTiles(m);
      // about two tiles across for each tile of length
      expect(tiles.size).toBeGreaterThan(line.length * 0.5 * 1.6);
      expect(tiles.size).toBeLessThan(line.length * 0.5 * 2.6);
      for (const p of line) expect(isRoad(m, Math.floor(p.x), Math.floor(p.y))).toBe(true);
      for (const i of tiles) {
        expect(m.owner[i]).not.toBe(OWNER_HAMLET);
        expect([T.grass, T.ford]).toContain(m.terrain[i]); // cleared, and a ford where the bridge crosses the river
      }
    }
  });
  it('nothing is built on the road', () => {
    const s = newGame(1);
    const q = s.map.road![Math.floor(s.map.road!.length / 2)], p = { x: Math.floor(q.x), y: Math.floor(q.y) };
    own(s, p.x, p.y, 1, 1);
    s.res.wood = 100; s.res.tools = 10;
    expect(isRoad(s.map, p.x, p.y)).toBe(true);
    expect(canPlace(s, 'well', p.x, p.y)).toEqual({ ok: false, reason: 'road' });
  });
});

describe('the old relay by the road', () => {
  it('stands in ruins by the road, on the village’s side, outside its first land', () => {
    const s = newGame(1);
    const r = relay(s);
    expect(r.ruined).toBe(true);
    const c = centre(s);
    const dRelay = Math.hypot(r.x + 1 - c, r.y + 1 - c);
    const dRoad = Math.min(...s.map.road!.map((p) => Math.hypot(p.x - c, p.y - c)));
    expect(dRelay).toBeLessThan(dRoad + 1);
    expect(s.map.road!.some((p) => Math.hypot(p.x - (r.x + 1), p.y - (r.y + 1)) <= 4)).toBe(true);
    for (let y = r.y; y < r.y + 2; y++) for (let x = r.x; x < r.x + 2; x++) expect(isRoad(s.map, x, y)).toBe(false);
    expect(s.map.owner[idx(s.map, r.x, r.y)]).not.toBe(OWNER_HAMLET);
  });
  it('can be raised again only once the village’s land reaches it', () => {
    const s = newGame(1);
    s.res.wood = 500; s.res.stone = 500; s.res.gold = 500; s.res.tools = 50;
    const r = relay(s);
    expect(relayReached(s)).toBe(false);
    expect(rebuild(s, r.id)).toBe(false);
    own(s, r.x, r.y, 2, 2);
    expect(relayReached(s)).toBe(true);
    expect(rebuild(s, r.id)).toBe(true);
  });
  it('restored, the inn earns écus each season and draws more travellers to settle', () => {
    const s = newGame(1);
    for (const v of s.villagers) v.happiness = 50;
    const before = welcomeBoost(s);
    const r = relay(s); r.ruined = false; r.built = true;
    s.res.gold = 0;
    seasonalRoad(s);
    expect(s.res.gold).toBe(ROAD.innGold);
    expect(welcomeBoost(s)).toBeCloseTo(before * ROAD.innWelcome);
  });
});

describe('the market hall and the port', () => {
  const bourg = () => { const s = newGame(1); s.rank = 'bourg'; for (const n of s.neighbors) n.absorbed = 'union'; Object.assign(s.res, { wood: 500, stone: 500, gold: 500, tools: 50, ashlar: 100, cloth: 200 }); return s; };
  it('the hall stands along the road, from the rank of bourg', () => {
    const s = bourg();
    const q = s.map.road![Math.floor(s.map.road!.length / 2)], p = { x: Math.floor(q.x), y: Math.floor(q.y) };
    // a spot beside the road (whichever side is free)
    const spots = [[p.x + 2, p.y], [p.x - 4, p.y], [p.x, p.y + 2], [p.x, p.y - 4], [p.x + 2, p.y + 2], [p.x - 4, p.y - 4]].map(([x, y]) => { own(s, x, y, 3, 3); for (let ty = y; ty < y + 3; ty++) for (let tx = x; tx < x + 3; tx++) if (!isRoad(s.map, tx, ty)) s.map.terrain[idx(s.map, tx, ty)] = T.grass; return [x, y]; });
    expect(spots.some(([x, y]) => canPlace(s, 'hall', x, y).ok)).toBe(true);
    const c = centre(s);
    own(s, c - 6, c - 6, 3, 3);
    expect(canPlace(s, 'hall', c - 6, c - 6)).toEqual({ ok: false, reason: 'needsRoad' });
    expect(BUILDINGS.hall.bourg).toBe(true);
  });
  it('a hall gives better prices, quicker caravans, and the summer fair', () => {
    const s = bourg();
    const sell = marketPrice(s, 'cloth', 'sell'), buy = marketPrice(s, 'cloth', 'buy');
    s.tick = DAYS_PER_SEASON * TICKS_PER_DAY; // first day of summer
    dailyMarket(s);
    expect(s.events.pending?.id === 'fair' || s.events.scheduled.some((e) => e.id === 'fair')).toBe(false);
    s.buildings.push({ id: s.nextId++, type: 'hall', x: 0, y: 0, built: true, progress: 99 });
    expect(marketPrice(s, 'cloth', 'sell')).toBeGreaterThan(sell);
    expect(marketPrice(s, 'cloth', 'buy')).toBeLessThan(buy);
    s.tick += DAYS_PER_YEAR * TICKS_PER_DAY;
    dailyMarket(s);
    expect(s.events.pending?.id === 'fair' || s.events.scheduled.some((e) => e.id === 'fair')).toBe(true);
  });
  it('a port on the river: selling a lot lowers the price half as much', () => {
    const a = bourg(), b = bourg();
    b.buildings.push({ id: b.nextId++, type: 'port', x: 0, y: 0, built: true, progress: 99 });
    marketTrade(a, 'cloth', 'sell'); marketTrade(b, 'cloth', 'sell');
    expect(1 - b.market!.prices.cloth!).toBeCloseTo((1 - a.market!.prices.cloth!) / 2);
    expect(MARKET.step).toBeGreaterThan(0);
  });
  it('the port stands on the river bank', () => {
    const s = bourg();
    const c = centre(s);
    // a spot with no water within three tiles
    const dry = (x: number, y: number) => { for (let ty = y - 3; ty < y + 5; ty++) for (let tx = x - 3; tx < x + 5; tx++) if (s.map.terrain[idx(s.map, tx, ty)] === T.water) return false; return true; };
    let spot = [c - 6, c - 6];
    for (const [x, y] of [[c - 6, c - 6], [c + 4, c - 6], [c - 6, c + 4], [c + 4, c + 4]]) if (dry(x, y)) { spot = [x, y]; break; }
    own(s, spot[0], spot[1], 2, 2);
    expect(canPlace(s, 'port', spot[0], spot[1])).toEqual({ ok: false, reason: 'needsWater' });
  });
});

describe('an old save', () => {
  it('gets the royal road and the ruined relay', () => {
    const s = newGame(5);
    delete s.map.road;
    s.buildings = s.buildings.filter((b) => b.type !== 'relay');
    const t = deserialize(serialize(s));
    expect(t.map.road!.length).toBeGreaterThan(100);
    expect(t.buildings.some((b) => b.type === 'relay' && b.ruined)).toBe(true);
  });
  it('a ruined relay left on the road when it grew two tiles wide is moved off it', () => {
    const s = newGame(5);
    const r = s.buildings.find((b) => b.type === 'relay')!;
    const q = s.map.road![Math.floor(s.map.road!.length / 2)];
    Object.assign(r, { x: Math.floor(q.x), y: Math.floor(q.y) });
    s.map.roadWidth = undefined;
    const t = deserialize(serialize(s));
    const relays = t.buildings.filter((b) => b.type === 'relay');
    expect(relays).toHaveLength(1);
    for (let y = relays[0].y; y < relays[0].y + 2; y++) for (let x = relays[0].x; x < relays[0].x + 2; x++) expect(isRoad(t.map, x, y)).toBe(false);
  });
});
