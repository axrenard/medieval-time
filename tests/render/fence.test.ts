import { describe, expect, it } from 'vitest';
import { borderEdges } from '../../src/render/fence';
import { newGame } from '../../src/sim/state';
import { buildPalisade } from '../../src/sim/territory';
import type { Building } from '../../src/sim/types';

const same = (e: { x: number; y: number; nx: number; ny: number }) => (f: typeof e) => f.x === e.x && f.y === e.y && f.nx === e.nx && f.ny === e.ny;

describe('the border of the land, where a palisade or a wall stands', () => {
  it('runs along the open edges, but not in the river', () => {
    const edges = borderEdges(newGame(3));
    expect(edges.some((e) => !e.water && !e.gap)).toBe(true);
    for (const e of edges) expect(Math.abs(e.nx - e.x) + Math.abs(e.ny - e.y)).toBe(1);
  });
  it('stops where a building stands against it, and goes on beyond', () => {
    const s = newGame(3);
    const free = borderEdges(s).filter((e) => !e.water && !e.gap);
    const e = free[0];
    s.buildings.push({ id: 999, type: 'well', x: e.x, y: e.y, built: true } as Building);
    const after = borderEdges(s);
    expect(after.find(same(e))!.gap).toBe(true);
    // the other stretches stand as they were
    expect(after.filter((f) => !f.water && !f.gap).length).toBeGreaterThan(0);
  });
  it('stops where the royal road crosses it', () => {
    const s = newGame(3);
    const e = borderEdges(s).find((f) => !f.water && !f.gap)!;
    s.map = { ...s.map, road: [...(s.map.road ?? []), { x: e.nx, y: e.ny }] };
    expect(borderEdges(s).find(same(e))!.gap).toBe(true);
  });
  it('has a gate where the trail comes in, and runs on along the gate’s other sides', () => {
    const s = newGame(1);
    s.res.wood = 999; s.res.tools = 99;
    buildPalisade(s);
    const g = s.buildings.find((b) => b.type === 'gate')!;
    const edges = borderEdges(s), gates = edges.filter((e) => e.gate);
    expect(gates).toHaveLength(1);
    expect(gates[0]).toMatchObject({ x: g.x, y: g.y });
    for (const e of edges.filter((f) => f.x === g.x && f.y === g.y && !f.gate && !f.water)) expect(e.gap).toBe(false);
  });
});
