import { occupancy, rectOf } from './grid';
import { idx, inBounds, neighborOwner, OWNER_COMMON, OWNER_HAMLET } from './map';
import type { GameState } from './types';

const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
/** The heart of the hamlet around the council is never given up. */
const HEART_RADIUS = 4;

export const hamletSize = (s: GameState) => s.map.owner.reduce((n, o) => n + (o === OWNER_HAMLET ? 1 : 0), 0);

function councilCentre(s: GameState) {
  const c = rectOf(s.buildings.find((b) => b.type === 'council')!);
  return { x: c.x + c.w / 2, y: c.y + c.h / 2 };
}

const touchesHamlet = (s: GameState, x: number, y: number) =>
  D4.some(([dx, dy]) => inBounds(s.map, x + dx, y + dy) && s.map.owner[idx(s.map, x + dx, y + dy)] === OWNER_HAMLET);

/** Takes up to n tiles next to the hamlet, closest to the council first, from the commons or from a neighbour. */
export function gainLand(s: GameState, n: number, from: 'common' | number): number {
  const { map } = s;
  const source = from === 'common' ? OWNER_COMMON : neighborOwner(from);
  const c = councilCentre(s);
  let got = 0;
  while (got < n) {
    let best = -1, bestD = Infinity;
    for (let y = 0; y < map.size; y++)
      for (let x = 0; x < map.size; x++) {
        const i = idx(map, x, y);
        if (map.owner[i] !== source || !touchesHamlet(s, x, y)) continue;
        const d = Math.hypot(x + 0.5 - c.x, y + 0.5 - c.y);
        if (d < bestD) { bestD = d; best = i; }
      }
    if (best < 0) break;
    map.owner[best] = OWNER_HAMLET;
    got++;
  }
  if (got) s.territoryRev++;
  return got;
}

/** Gives up to n border tiles, farthest from the council first: never under a building, never in the hamlet's heart. */
export function loseLand(s: GameState, n: number, to: 'common' | number): number {
  const { map } = s;
  const target = to === 'common' ? OWNER_COMMON : neighborOwner(to);
  const occ = occupancy(s);
  const c = councilCentre(s);
  let lost = 0;
  while (lost < n) {
    let best = -1, bestD = -Infinity;
    for (let y = 0; y < map.size; y++)
      for (let x = 0; x < map.size; x++) {
        const i = idx(map, x, y);
        if (map.owner[i] !== OWNER_HAMLET || occ[i] !== -1) continue;
        const d = Math.hypot(x + 0.5 - c.x, y + 0.5 - c.y);
        if (d <= HEART_RADIUS) continue;
        const border = D4.some(([dx, dy]) => !inBounds(map, x + dx, y + dy) || map.owner[idx(map, x + dx, y + dy)] !== OWNER_HAMLET);
        // toward the neighbour who takes it (its side of the hamlet), else simply the farthest
        const score = to === 'common' ? d : Math.cos(Math.atan2(y + 0.5 - c.y, x + 0.5 - c.x) - map.neighborDirs[to]) * 100 + d;
        if (border && score > bestD) { bestD = score; best = i; }
      }
    if (best < 0) break;
    map.owner[best] = target;
    lost++;
  }
  if (lost) s.territoryRev++;
  return lost;
}
