import { describe, expect, it } from 'vitest';
import { canPlace, progressConstruction } from '../../src/sim/build';
import { occupancy } from '../../src/sim/grid';
import { idx, OWNER_COMMON, OWNER_HAMLET } from '../../src/sim/map';
import { createRng } from '../../src/sim/rng';
import { isRoad } from '../../src/sim/road';
import { pillage, rebuild } from '../../src/sim/ruins';
import { deserialize, serialize } from '../../src/sim/save';
import { newGame } from '../../src/sim/state';
import { ourStrength } from '../../src/sim/strength';
import { borderLength, buildPalisade, buildWall, palisadeCost, palisadeWork } from '../../src/sim/territory';
import { gateSpot, isTrail, syncGate } from '../../src/sim/trail';
import type { GameState } from '../../src/sim/types';

const gate = (s: GameState) => s.buildings.find((b) => b.type === 'gate');
const own = (s: GameState, p: { x: number; y: number }) => s.map.owner[idx(s.map, p.x, p.y)] === OWNER_HAMLET;
const stock = (s: GameState) => { s.res.wood = 999; s.res.tools = 99; s.res.ashlar = 999; };

describe('the trail from the royal road to the square', () => {
  for (const seed of [1, 2, 3, 7]) {
    it(`is laid when the village is founded, step by step, from the road to the square (seed ${seed})`, () => {
      const s = newGame(seed), trail = s.map.trail!;
      expect(trail.length).toBeGreaterThan(5);
      expect(isRoad(s.map, trail[0].x, trail[0].y)).toBe(true);
      for (let k = 1; k < trail.length; k++) expect(Math.abs(trail[k].x - trail[k - 1].x) + Math.abs(trail[k].y - trail[k - 1].y)).toBe(1);
      const sq = s.buildings.find((b) => b.type === 'square')!, end = trail[trail.length - 1];
      expect(Math.max(sq.x - end.x, 0, end.x - (sq.x + 3)) + Math.max(sq.y - end.y, 0, end.y - (sq.y + 3))).toBe(1);
      // it goes round what stands there
      const occ = occupancy(s);
      for (const p of trail.slice(1)) expect(occ[idx(s.map, p.x, p.y)]).toBe(-1);
    });
  }
  it('is kept clear: nothing is built on it', () => {
    const s = newGame(1);
    stock(s);
    const p = s.map.trail!.find((q) => own(s, q) && !isRoad(s.map, q.x, q.y))!;
    expect(isTrail(s.map, p.x, p.y)).toBe(true);
    expect(canPlace(s, 'well', p.x, p.y)).toEqual({ ok: false, reason: 'trail' });
  });
  it('comes with older saves', () => {
    const raw = JSON.parse(serialize(newGame(2)));
    delete raw.map.trail;
    expect(deserialize(JSON.stringify(raw)).map.trail?.length).toBeGreaterThan(5);
  });
});

describe('the palisade: a site, and its gate on the trail', () => {
  it('is paid, then raised by the builders over days that follow the length of the border', () => {
    const s = newGame(1);
    stock(s);
    const before = ourStrength(s), cost = palisadeCost(s);
    expect(buildPalisade(s)).toEqual({ ok: true });
    expect(s.res.wood).toBe(999 - cost.wood);
    const g = gate(s)!;
    expect(g).toMatchObject({ built: false, progress: 0, ...gateSpot(s) });
    expect(g.work).toBe(palisadeWork(s));
    expect(palisadeWork(s)).toBe(Math.ceil(borderLength(s) / 4));
    // not standing yet
    expect(s.flags.palisade).toBeFalsy();
    expect(buildPalisade(s)).toEqual({ ok: false, reason: 'already' });
    progressConstruction(s, palisadeWork(s) - 1);
    expect(s.flags.palisade).toBeFalsy();
    progressConstruction(s, 1);
    expect(g.built).toBe(true);
    expect(s.flags.palisade).toBe(true);
    expect(ourStrength(s)).toBe(before + 4);
  });
  it('has its gate where the trail comes into the land from the road', () => {
    const s = newGame(3), p = gateSpot(s)!, trail = s.map.trail!;
    const k = trail.findIndex((q) => q.x === p.x && q.y === p.y);
    expect(k).toBeGreaterThan(0);
    expect(own(s, p)).toBe(true);
    expect(!own(s, trail[k - 1]) || isRoad(s.map, trail[k - 1].x, trail[k - 1].y)).toBe(true);
  });
  it('moves its gate out with the border when the land grows', () => {
    const s = newGame(1);
    stock(s);
    buildPalisade(s);
    const g = gate(s)!, trail = s.map.trail!;
    const k = trail.findIndex((q) => q.x === g.x && q.y === g.y);
    // the land now reaches two tiles further down the trail
    for (const q of trail.slice(k - 2, k)) if (!isRoad(s.map, q.x, q.y)) s.map.owner[idx(s.map, q.x, q.y)] = OWNER_HAMLET;
    syncGate(s);
    expect(trail.findIndex((q) => q.x === g.x && q.y === g.y)).toBeLessThan(k);
    // and back in when it shrinks
    for (const q of trail.slice(k - 2, k + 1)) if (!isRoad(s.map, q.x, q.y)) s.map.owner[idx(s.map, q.x, q.y)] = OWNER_COMMON;
    syncGate(s);
    expect(trail.findIndex((q) => q.x === g.x && q.y === g.y)).toBe(k + 1);
  });
  it('is torn down by raiders: the gate lies in ruins, raised again for half the price', () => {
    const s = newGame(1);
    stock(s);
    buildPalisade(s);
    progressConstruction(s, palisadeWork(s));
    for (let i = 0; i < 20; i++) pillage(s, createRng(i), 3);
    expect(s.flags.palisade).toBe(false);
    expect(gate(s)).toMatchObject({ ruined: true, built: false });
    stock(s);
    const half = Math.floor(palisadeCost(s).wood / 2);
    expect(rebuild(s, gate(s)!.id)).toBe(true);
    expect(s.res.wood).toBe(999 - half);
    expect(gate(s)).toMatchObject({ ruined: false, built: false, progress: 0 });
    progressConstruction(s, palisadeWork(s));
    expect(s.flags.palisade).toBe(true);
  });
  it('is finished at once when raised in haste (the wolves)', () => {
    const s = newGame(1);
    stock(s);
    buildPalisade(s);
    s.flags.palisade = false;
    s.events.pending = null;
    // the story's mark: the palisade raised in haste
    return import('../../src/sim/marks').then(({ placeMark }) => {
      placeMark(s, 'palisade');
      expect(s.flags.palisade).toBe(true);
      expect(gate(s)?.built).toBe(true);
      expect(s.buildings.filter((b) => b.type === 'gate')).toHaveLength(1);
    });
  });
  it('gives a stone wall a gate too', () => {
    const s = newGame(1);
    stock(s);
    s.rank = 'bourg';
    expect(buildWall(s)).toEqual({ ok: true });
    expect(gate(s)?.built).toBe(true);
  });
  it('gets its gate in older saves where it already stands', () => {
    const raw = JSON.parse(serialize(newGame(1)));
    raw.flags.palisade = true;
    const g = deserialize(JSON.stringify(raw));
    expect(gate(g)).toMatchObject({ built: true, ...gateSpot(g) });
  });
});
