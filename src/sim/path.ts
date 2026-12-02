import { BUILDINGS } from '../content/buildings';
import { idx, inBounds, isWalkableTerrain } from './map';
import type { GameState, Point, Rect } from './types';

const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

function ringAround(r: Rect): Point[] {
  const out: Point[] = [];
  for (let x = r.x; x < r.x + r.w; x++) out.push({ x, y: r.y - 1 }, { x, y: r.y + r.h });
  for (let y = r.y; y < r.y + r.h; y++) out.push({ x: r.x - 1, y }, { x: r.x + r.w, y });
  return out;
}

const distToRect = (x: number, y: number, r: Rect) =>
  Math.max(r.x - x, 0, x - (r.x + r.w - 1)) + Math.max(r.y - y, 0, y - (r.y + r.h - 1));

/** Where one walks: walkable ground, empty or under a building one crosses (a field, the square), and a bridge standing over the water. */
function walker(state: GameState, occ: Int32Array) {
  const { map } = state;
  const walkableIds = new Set(state.buildings.filter((b) => BUILDINGS[b.type].walkable).map((b) => b.id));
  const bridges = new Set(state.buildings.filter((b) => b.span && b.built && !b.ruined).map((b) => b.id));
  return (x: number, y: number) => {
    if (!inBounds(map, x, y)) return false;
    const i = idx(map, x, y);
    return bridges.has(occ[i]) || (isWalkableTerrain(map.terrain[i]) && (occ[i] === -1 || walkableIds.has(occ[i])));
  };
}

/** The ground cut into regions one walks across (-1: no walking there): who can reach what, without a search for each pair. */
export function walkRegions(state: GameState, occ: Int32Array): Int32Array {
  const n = state.map.size, N = n * n, free = walker(state, occ);
  const ok = new Uint8Array(N);
  for (let i = 0; i < N; i++) ok[i] = free(i % n, (i / n) | 0) ? 1 : 0;
  const reg = new Int32Array(N).fill(-1), stack = new Int32Array(N);
  let next = 0;
  for (let i = 0; i < N; i++) {
    if (!ok[i] || reg[i] !== -1) continue;
    let top = 0;
    reg[i] = next;
    stack[top++] = i;
    while (top) {
      const k = stack[--top], x = k % n;
      for (const j of [x > 0 ? k - 1 : -1, x < n - 1 ? k + 1 : -1, k - n, k + n])
        if (j >= 0 && j < N && ok[j] && reg[j] === -1) { reg[j] = next; stack[top++] = j; }
    }
    next++;
  }
  return reg;
}

/** The regions a building opens on (the free tiles along its sides, where a walk to it starts or ends). */
export function regionsAround(state: GameState, reg: Int32Array, r: Rect): Set<number> {
  const out = new Set<number>();
  for (const p of ringAround(r)) if (inBounds(state.map, p.x, p.y) && reg[idx(state.map, p.x, p.y)] >= 0) out.add(reg[idx(state.map, p.x, p.y)]);
  return out;
}
export const meet = (a: Set<number>, b: Set<number>) => [...a].some((g) => b.has(g));

/**
 * A* (4 directions) from a free tile next to `from` to a free tile next to `to`.
 * `straight`: among the shortest ways, the one that keeps nearest the straight line (steps like a staircase, not an L).
 */
export function findPath(state: GameState, occ: Int32Array, from: Rect, to: Rect, straight = false): Point[] | null {
  const { map } = state;
  const sx = from.x + from.w / 2, sy = from.y + from.h / 2, gx = to.x + to.w / 2, gy = to.y + to.h / 2;
  const span = Math.hypot(gx - sx, gy - sy) || 1;
  // a fraction of a step (under half a step even a hundred tiles off the line): it only breaks the ties
  const aside = (x: number, y: number) => (straight ? (0.004 * Math.abs((x + 0.5 - sx) * (gy - sy) - (y + 0.5 - sy) * (gx - sx))) / span : 0);
  const free = walker(state, occ);
  const n = map.size * map.size;
  const g = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const heap: [number, number][] = []; // [f, index], binary min-heap
  const push = (f: number, i: number) => {
    heap.push([f, i]);
    let k = heap.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heap[p][0] <= heap[k][0]) break;
      [heap[p], heap[k]] = [heap[k], heap[p]];
      k = p;
    }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1, r = l + 1;
        let m = k;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k], heap[m]];
        k = m;
      }
    }
    return top;
  };
  for (const p of ringAround(from)) {
    if (!free(p.x, p.y)) continue;
    const i = idx(map, p.x, p.y);
    g[i] = 0;
    push(distToRect(p.x, p.y, to) - 1 + aside(p.x, p.y), i);
  }
  while (heap.length) {
    const [, i] = pop();
    const x = i % map.size, y = (i / map.size) | 0;
    if (distToRect(x, y, to) === 1) {
      const path: Point[] = [];
      for (let k = i; k !== -1; k = prev[k]) path.push({ x: k % map.size, y: (k / map.size) | 0 });
      return path.reverse();
    }
    for (const [dx, dy] of D4) {
      const nx = x + dx, ny = y + dy;
      if (!free(nx, ny)) continue;
      const j = idx(map, nx, ny);
      if (g[i] + 1 < g[j]) {
        g[j] = g[i] + 1;
        prev[j] = i;
        push(g[j] + distToRect(nx, ny, to) - 1 + aside(nx, ny), j);
      }
    }
  }
  return null;
}
