import { describe, expect, it } from 'vitest';
import { canPlace } from '../../src/sim/build';
import { TICKS_PER_DAY } from '../../src/sim/calendar';
import { dailyFaubourg, FAUBOURG, foundFaubourg } from '../../src/sim/faubourg';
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
    expect(s.res.gold).toBe(2000 - FAUBOURG.price);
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
