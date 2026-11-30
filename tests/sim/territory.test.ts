import { describe, expect, it } from 'vitest';
import { occupancy, rectOf } from '../../src/sim/grid';
import { idx, neighborOwner, OWNER_COMMON, OWNER_HAMLET } from '../../src/sim/map';
import { newGame } from '../../src/sim/state';
import { gainLand, hamletSize, loseLand } from '../../src/sim/territory';
import type { GameState } from '../../src/sim/types';

const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function connected(s: GameState): boolean {
  const { map } = s;
  const start = s.map.owner.indexOf(OWNER_HAMLET);
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) {
    const i = queue.pop()!;
    const x = i % map.size, y = (i / map.size) | 0;
    for (const [dx, dy] of D4) {
      const j = idx(map, x + dx, y + dy);
      if (map.owner[j] === OWNER_HAMLET && !seen.has(j)) { seen.add(j); queue.push(j); }
    }
  }
  return seen.size === hamletSize(s);
}

describe('territory', () => {
  it('gains common land next to the hamlet, in one piece', () => {
    const s = newGame(1);
    const before = hamletSize(s), rev = s.territoryRev;
    expect(gainLand(s, 30, 'common')).toBe(30);
    expect(hamletSize(s)).toBe(before + 30);
    expect(connected(s)).toBe(true);
    expect(s.territoryRev).toBe(rev + 1);
  });
  it('takes from a neighbour only its own land', () => {
    const s = newGame(1);
    const theirs = s.map.owner.filter((o) => o === neighborOwner(0)).length;
    const commons = s.map.owner.filter((o) => o === OWNER_COMMON).length;
    const got = gainLand(s, 15, 0);
    expect(s.map.owner.filter((o) => o === neighborOwner(0)).length).toBe(theirs - got);
    expect(s.map.owner.filter((o) => o === OWNER_COMMON).length).toBe(commons);
  });
  it('gives up border land, never under a building nor near the council', () => {
    const s = newGame(1);
    const occ = occupancy(s);
    const c = rectOf(s.buildings.find((b) => b.type === 'council')!);
    const before = hamletSize(s);
    expect(loseLand(s, 40, 0)).toBe(40);
    expect(hamletSize(s)).toBe(before - 40);
    // every building of the village stays on its land (the old relay stands by the royal road, outside it)
    const relay = s.buildings.find((b) => b.type === 'relay')!.id;
    for (let i = 0; i < occ.length; i++) if (occ[i] !== -1 && occ[i] !== relay) expect(s.map.owner[i]).toBe(OWNER_HAMLET);
    for (let y = 0; y < s.map.size; y++)
      for (let x = 0; x < s.map.size; x++)
        if (Math.hypot(x + 0.5 - (c.x + 1), y + 0.5 - (c.y + 1)) <= 4) expect(s.map.owner[idx(s.map, x, y)]).toBe(OWNER_HAMLET);
    expect(s.map.owner.filter((o) => o === neighborOwner(0)).length).toBeGreaterThan(0);
  });
  it('does not bump the revision when nothing changes', () => {
    const s = newGame(1);
    const rev = s.territoryRev;
    expect(gainLand(s, 0, 'common')).toBe(0);
    expect(s.territoryRev).toBe(rev);
  });
});
