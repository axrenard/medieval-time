import { describe, expect, it } from 'vitest';
import { canPlace } from '../../src/sim/build';
import { TICKS_PER_DAY } from '../../src/sim/calendar';
import { dailyFaubourg, FAUBOURG, faubourgPrice, foundFaubourg } from '../../src/sim/faubourg';
import { idx, OWNER_COMMON, OWNER_HAMLET } from '../../src/sim/map';
import { createRng } from '../../src/sim/rng';
import { isRoad } from '../../src/sim/road';
import { newGame } from '../../src/sim/state';
import type { GameState } from '../../src/sim/types';

const bourg = (seed = 3) => {
  const s = newGame(seed);
  s.rank = 'bourg';
  s.res.gold = 2000; s.res.wood = 500; s.res.stone = 500; s.res.ashlar = 200; s.res.tools = 50;
  return s;
};
const toDay = (s: GameState, d: number) => { s.tick = d * TICKS_PER_DAY; };
const owned = (s: GameState) => s.map.owner.filter((o) => o === OWNER_HAMLET).length;
const nearRoad = (s: GameState, x: number, y: number, w: number, h: number) => {
  for (let ty = y - 1; ty <= y + h; ty++) for (let tx = x - 1; tx <= x + w; tx++) if (isRoad(s.map, tx, ty)) return true;
  return false;
};

describe('the faubourg', () => {
  it('for a bourg, with écus enough, once', () => {
    const s = bourg();
    s.rank = 'village';
    expect(foundFaubourg(s)).toEqual({ ok: false, reason: 'rank' });
    s.rank = 'bourg';
    s.res.gold = 10;
    expect(foundFaubourg(s)).toEqual({ ok: false, reason: 'gold' });
    s.res.gold = 2000;
    expect(foundFaubourg(s).ok).toBe(true);
    expect(s.res.gold).toBe(2000 - FAUBOURG.prices[0]);
    expect(foundFaubourg(s)).toEqual({ ok: false, reason: 'already' });
  });
  it('gives a plot of land by the road, room for a burgher house or two', () => {
    for (const seed of [3, 5, 7]) {
      const s = bourg(seed), before = owned(s), rev = s.territoryRev;
      foundFaubourg(s);
      expect(owned(s) - before, `seed ${seed}`).toBe(FAUBOURG.land.w * FAUBOURG.land.h);
      expect(s.territoryRev).toBeGreaterThan(rev);
      const plot = s.faubourg!.plot;
      expect(nearRoad(s, plot.x, plot.y, plot.w, plot.h)).toBe(true);
      // two townhouses fit in it
      let fits = 0;
      for (let y = plot.y; y < plot.y + plot.h - 1; y += 2) for (let x = plot.x; x < plot.x + plot.w - 1; x += 2) if (canPlace(s, 'townhouse', x, y).ok) fits++;
      expect(fits, `seed ${seed}`).toBeGreaterThanOrEqual(2);
    }
  });
  it('a house grows by the road each season, outside our land, and a family moves in; six at most', () => {
    const s = bourg(), rng = createRng(2);
    toDay(s, 40);
    foundFaubourg(s);
    const first = s.villagers.length;
    let pop = first;
    for (let d = 40; d < 40 + FAUBOURG.everyDays * (FAUBOURG.houses + 3); d++) {
      toDay(s, d);
      dailyFaubourg(s, rng);
    }
    const houses = s.buildings.filter((b) => s.faubourg!.houseIds.includes(b.id));
    expect(houses).toHaveLength(FAUBOURG.houses);
    expect(s.faubourg!.houses).toBe(FAUBOURG.houses);
    for (const b of houses) {
      expect(b.type).toBe('house');
      expect(b.built).toBe(true);
      expect(nearRoad(s, b.x, b.y, 2, 2)).toBe(true);
      for (let y = b.y; y < b.y + 2; y++) for (let x = b.x; x < b.x + 2; x++) {
        expect(isRoad(s.map, x, y)).toBe(false);
        expect(s.map.owner[idx(s.map, x, y)]).toBe(OWNER_COMMON);
      }
    }
    pop = s.villagers.length;
    expect(pop - first).toBe(FAUBOURG.houses * FAUBOURG.family);
  });
});

describe('the faubourg, when the road is crowded', () => {
  // which side of the road a tile lies on: the village's (nearer the middle of the map than the road beside it) or across
  const sideOf = (s: GameState, x: number, y: number) => {
    const c = s.map.size / 2, road = s.map.road!;
    let k = 0, best = Infinity;
    road.forEach((p, i) => { const d = Math.hypot(p.x - x, p.y - y); if (d < best) { best = d; k = i; } });
    return { k, village: Math.hypot(x + 0.5 - c, y + 0.5 - c) < Math.hypot(road[k].x + 0.5 - c, road[k].y + 0.5 - c) };
  };
  const take = (s: GameState, test: (x: number, y: number) => boolean) => {
    for (let y = 0; y < s.map.size; y++) for (let x = 0; x < s.map.size; x++) if (s.map.owner[idx(s.map, x, y)] === OWNER_COMMON && test(x, y)) s.map.owner[idx(s.map, x, y)] = OWNER_HAMLET;
  };
  const junction = (s: GameState) => { const road = s.map.road!, c = s.map.size / 2; return road.reduce((b, p, i) => (Math.hypot(p.x + 0.5 - c, p.y + 0.5 - c) < Math.hypot(road[b].x + 0.5 - c, road[b].y + 0.5 - c) ? i : b), 0); };
  it('our land reaching the road all along: the plot is given across it', () => {
    const s = bourg();
    take(s, (x, y) => sideOf(s, x, y).village);
    expect(foundFaubourg(s).ok).toBe(true);
    const p = s.faubourg!.plot;
    expect(sideOf(s, p.x + p.w / 2, p.y + p.h / 2).village).toBe(false);
  });
  it('the stretch near the village full on both sides: farther along the road', () => {
    const s = bourg(), kn = junction(s);
    take(s, (x, y) => { const o = sideOf(s, x, y); return o.village || Math.abs(o.k - kn) <= FAUBOURG.reach; });
    expect(foundFaubourg(s).ok).toBe(true);
    const p = s.faubourg!.plot;
    expect(Math.abs(sideOf(s, p.x + p.w / 2, p.y + p.h / 2).k - kn)).toBeGreaterThan(FAUBOURG.reach);
    // and its houses grow there too
    const rng = createRng(1);
    for (let d = 0; d < FAUBOURG.everyDays * 2; d++) { toDay(s, s.faubourg!.since + d); dailyFaubourg(s, rng); }
    expect(s.faubourg!.houses).toBeGreaterThan(0);
  });
});

describe('a second faubourg', () => {
  const grow = (s: GameState, rng = createRng(4)) => {
    const from = s.faubourg!.since;
    for (let d = from; d < from + FAUBOURG.everyDays * (FAUBOURG.houses + 1); d++) { toDay(s, d); dailyFaubourg(s, rng); }
  };
  it('once the first is full, dearer; its own plot and six more houses; no third', () => {
    const s = bourg();
    toDay(s, 40);
    foundFaubourg(s);
    expect(foundFaubourg(s)).toEqual({ ok: false, reason: 'already' });
    grow(s);
    expect(s.faubourg!.houses).toBe(FAUBOURG.houses);
    const first = s.faubourg!.plot, landBefore = owned(s), popBefore = s.villagers.length;
    expect(faubourgPrice(s)).toBe(FAUBOURG.prices[1]);
    expect(FAUBOURG.prices[1]).toBeGreaterThan(FAUBOURG.prices[0]);
    s.res.gold = FAUBOURG.prices[1] - 1;
    expect(foundFaubourg(s)).toEqual({ ok: false, reason: 'gold' });
    s.res.gold = 2000;
    expect(foundFaubourg(s).ok).toBe(true);
    expect(s.res.gold).toBe(2000 - FAUBOURG.prices[1]);
    expect(s.faubourg!.n).toBe(2);
    expect(s.faubourg!.plot).not.toEqual(first);
    expect(owned(s) - landBefore).toBe(FAUBOURG.land.w * FAUBOURG.land.h);
    grow(s);
    expect(s.faubourg!.houses).toBe(FAUBOURG.houses);
    expect(s.faubourg!.houseIds).toHaveLength(FAUBOURG.houses * 2);
    expect(s.villagers.length - popBefore).toBe(FAUBOURG.houses * FAUBOURG.family);
    expect(foundFaubourg(s)).toEqual({ ok: false, reason: 'already' });
  });
});
