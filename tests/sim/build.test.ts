import { describe, expect, it } from 'vitest';
import { canPlace, demolish, findSpot, placeBuilding, progressConstruction } from '../../src/sim/build';
import { ageYears, dayFraction, dayOf, isNight } from '../../src/sim/calendar';
import { rectOf } from '../../src/sim/grid';
import { idx, OWNER_HAMLET, T } from '../../src/sim/map';
import { newGame } from '../../src/sim/state';
import type { BuildingType, GameState } from '../../src/sim/types';

const council = (s: GameState) => s.buildings.find((b) => b.type === 'council')!;

/** First top-left tile where every tile of a w*h rect satisfies `ok`. */
function findRect(s: GameState, w: number, h: number, ok: (x: number, y: number) => boolean) {
  for (let y = 0; y < s.map.size - h; y++)
    for (let x = 0; x < s.map.size - w; x++) {
      let all = true;
      for (let dy = 0; dy < h && all; dy++) for (let dx = 0; dx < w && all; dx++) all = ok(x + dx, y + dy);
      if (all) return { x, y };
    }
  throw new Error('no rect');
}

describe('newGame', () => {
  const s = newGame(1);
  it('places the council on hamlet land with 12 housed villagers, 8 adults', () => {
    const c = council(s);
    expect(s.map.owner[idx(s.map, c.x, c.y)]).toBe(OWNER_HAMLET);
    expect(s.villagers).toHaveLength(12);
    expect(s.villagers.every((v) => v.home !== null)).toBe(true);
    expect(s.villagers.filter((v) => ageYears(v.birthDay, dayOf(s.tick)) >= 14)).toHaveLength(8);
    expect(s.res).toEqual({ wood: 80, stone: 30, food: 150, gold: 30, tools: 15, wool: 0, cloth: 0, beer: 0, iron: 0, bread: 0, ashlar: 0, hide: 0, fur: 0, paper: 0, spice: 0 });
    expect(isNight(dayFraction(s.tick))).toBe(false);
  });
});

describe('canPlace', () => {
  it('accepts a hut on free hamlet grass', () => {
    const s = newGame(1);
    const p = findSpot(s, 'hut')!;
    expect(canPlace(s, 'hut', p.x, p.y)).toEqual({ ok: true });
  });
  it('refuses outside the territory', () => {
    const s = newGame(1);
    const p = findRect(s, 2, 2, (x, y) => s.map.owner[idx(s.map, x, y)] !== OWNER_HAMLET && s.map.terrain[idx(s.map, x, y)] === T.grass);
    expect(canPlace(s, 'hut', p.x, p.y)).toEqual({ ok: false, reason: 'territory' });
  });
  it('refuses water or rock', () => {
    const s = newGame(1);
    const bad = (t: number) => t === T.water || t === T.rock;
    const q = findRect(s, 2, 2, (x, y) => s.map.owner[idx(s.map, x, y)] === OWNER_HAMLET && bad(s.map.terrain[idx(s.map, x, y)]));
    expect(canPlace(s, 'hut', q.x, q.y)).toEqual({ ok: false, reason: 'terrain' });
  });
  it('refuses overlapping the council', () => {
    const s = newGame(1);
    const c = council(s);
    expect(canPlace(s, 'hut', c.x, c.y)).toEqual({ ok: false, reason: 'occupied' });
  });
  it('refuses when resources are short', () => {
    const s = newGame(1);
    const p = findSpot(s, 'hut')!;
    s.res.wood = 0;
    expect(canPlace(s, 'hut', p.x, p.y)).toEqual({ ok: false, reason: 'cost' });
  });
  it('requires rock near a quarry and fertile land under a field', () => {
    const s = newGame(1);
    const noRockNear = (x: number, y: number) => {
      for (let dy = -2; dy <= 3; dy++) for (let dx = -2; dx <= 3; dx++) if (s.map.terrain[idx(s.map, x + dx, y + dy)] === T.rock) return false;
      return true;
    };
    const q = findRect(s, 2, 2, (x, y) => canPlace(s, 'hut', x, y).ok && noRockNear(x, y));
    expect(canPlace(s, 'quarry', q.x, q.y)).toEqual({ ok: false, reason: 'needsRock' });
    const f = findRect(s, 3, 3, (x, y) => canPlace(s, 'well', x, y).ok && s.map.terrain[idx(s.map, x, y)] === T.grass);
    expect(canPlace(s, 'field', f.x, f.y)).toEqual({ ok: false, reason: 'needsFertile' });
  });
});

describe('placeBuilding and construction', () => {
  it('deducts the exact cost', () => {
    const s = newGame(1);
    const p = findSpot(s, 'woodcutter')!;
    expect(placeBuilding(s, 'woodcutter', p.x, p.y)).not.toBeNull();
    expect(s.res.wood).toBe(65);
    expect(s.res.stone).toBe(25);
  });
  it('finishes a hut after 3 work-days and alerts', () => {
    const s = newGame(1);
    const p = findSpot(s, 'hut')!;
    const b = placeBuilding(s, 'hut', p.x, p.y)!;
    expect(b.built).toBe(false);
    progressConstruction(s, 2);
    expect(b.built).toBe(false);
    progressConstruction(s, 1);
    expect(b.built).toBe(true);
    expect(s.alerts.some((a) => a.key === 'alert.built')).toBe(true);
  });
  it('gives work to the oldest site first', () => {
    const s = newGame(1);
    const place = (type: BuildingType) => { const p = findSpot(s, type)!; return placeBuilding(s, type, p.x, p.y)!; };
    const first = place('hut'), second = place('hunter');
    progressConstruction(s, 1);
    expect(first.progress).toBe(1);
    expect(second.progress).toBe(0);
  });
});

describe('demolish', () => {
  it('refunds half and leaves residents homeless', () => {
    const s = newGame(1);
    const hut = s.buildings.find((b) => b.type === 'hut')!;
    const residents = s.villagers.filter((v) => v.home === hut.id);
    expect(residents.length).toBe(4);
    const wood = s.res.wood;
    expect(demolish(s, hut.id)).toBe(true);
    expect(s.res.wood).toBe(wood + 10);
    expect(residents.every((v) => v.home === null)).toBe(true);
    expect(s.buildings.includes(hut)).toBe(false);
    expect(rectOf(hut)).toEqual({ x: hut.x, y: hut.y, w: 2, h: 2 });
  });
  it('gives everything back when a site is abandoned before it is finished', () => {
    const s = newGame(1);
    const p = findSpot(s, 'hut')!;
    const b = placeBuilding(s, 'hut', p.x, p.y)!;
    expect(s.res.wood).toBe(60);
    expect(demolish(s, b.id)).toBe(true);
    expect(s.res.wood).toBe(80);
  });
  it('never demolishes the council', () => {
    const s = newGame(1);
    expect(demolish(s, council(s).id)).toBe(false);
  });
});
