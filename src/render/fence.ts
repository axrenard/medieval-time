// The border of the land, edge by edge: where its dashed line runs, and where a palisade or a wall may stand on it.
// No fence in the river (the water guards that side), nor across the royal road, nor against a building:
// there it stops, and goes on beyond. Where the trail comes in from the road, the gate.
import { occupancy } from '../sim/grid';
import { idx, OWNER_HAMLET, T } from '../sim/map';
import { isRoad } from '../sim/road';
import { gateOf } from '../sim/trail';
import type { GameState } from '../sim/types';

/** An open edge of a tile of the land (x, y) towards a tile outside it (nx, ny): its two corners and the depth of its middle. */
export type BorderEdge = { x: number; y: number; nx: number; ny: number; a: [number, number]; b: [number, number]; depth: number; water: boolean; gap: boolean; gate: boolean };

export function borderEdges(s: GameState): BorderEdge[] {
  const m = s.map, occ = occupancy(s);
  const inMap = (x: number, y: number) => x >= 0 && y >= 0 && x < m.size && y < m.size;
  const own = (x: number, y: number) => inMap(x, y) && m.owner[idx(m, x, y)] === OWNER_HAMLET;
  const wet = (x: number, y: number) => inMap(x, y) && (m.terrain[idx(m, x, y)] === T.water || m.terrain[idx(m, x, y)] === T.ford);
  // the gate stands on the border: the fence runs on along its other sides
  const g = gateOf(s), t = m.trail ?? [];
  const k = g ? t.findIndex((p) => p.x === g.x && p.y === g.y) : -1, out = k > 0 ? t[k - 1] : null;
  const taken = (x: number, y: number) => inMap(x, y) && (isRoad(m, x, y) || (occ[idx(m, x, y)] !== -1 && occ[idx(m, x, y)] !== g?.id));
  const edges: BorderEdge[] = [];
  for (let y = 0; y < m.size; y++)
    for (let x = 0; x < m.size; x++) {
      if (!own(x, y)) continue;
      const sides: [number, number, [number, number], [number, number], number][] = [
        [x + 1, y, [x + 1, y], [x + 1, y + 1], x + y + 1.5], [x, y + 1, [x, y + 1], [x + 1, y + 1], x + y + 1.5],
        [x - 1, y, [x, y], [x, y + 1], x + y + 0.5], [x, y - 1, [x, y], [x + 1, y], x + y + 0.5],
      ];
      for (const [nx, ny, a, b, depth] of sides) {
        if (own(nx, ny)) continue;
        const gate = !!g && g.x === x && g.y === y && out?.x === nx && out?.y === ny;
        edges.push({ x, y, nx, ny, a, b, depth, water: wet(x, y) || wet(nx, ny), gap: taken(x, y) || taken(nx, ny), gate });
      }
    }
  return edges;
}
