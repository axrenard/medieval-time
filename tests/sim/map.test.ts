import { describe, expect, it } from 'vitest';
import { connectRiver, generateMap, idx, isWalkableTerrain, neighborOwner, OWNER_HAMLET, T, type GameMap } from '../../src/sim/map';

const SEEDS = Array.from({ length: 25 }, (_, i) => i + 1); // new games use random seeds
const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function reachableOwners(m: GameMap): Set<number> {
  const seen = new Uint8Array(m.size * m.size);
  const c = m.size >> 1;
  const queue = [idx(m, c, c)];
  seen[queue[0]] = 1;
  const owners = new Set<number>();
  while (queue.length) {
    const i = queue.pop()!;
    owners.add(m.owner[i]);
    const x = i % m.size, y = (i / m.size) | 0;
    for (const [dx, dy] of D4) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= m.size || ny >= m.size) continue;
      const j = idx(m, nx, ny);
      if (!seen[j] && isWalkableTerrain(m.terrain[j])) { seen[j] = 1; queue.push(j); }
    }
  }
  return owners;
}

describe('generateMap', () => {
  it('is deterministic per seed and varies between seeds', () => {
    const a = generateMap(1), b = generateMap(1), c = generateMap(2);
    expect(a.terrain).toEqual(b.terrain);
    expect(a.owner).toEqual(b.owner);
    expect(a.terrain).not.toEqual(c.terrain);
  });

  for (const seed of SEEDS) {
    describe(`seed ${seed}`, () => {
      const m = generateMap(seed);
      const c = m.size >> 1;

      it('keeps the central 8x8 as hamlet grass', () => {
        for (let y = c - 4; y < c + 4; y++)
          for (let x = c - 4; x < c + 4; x++) {
            expect(m.terrain[idx(m, x, y)]).toBe(T.grass);
            expect(m.owner[idx(m, x, y)]).toBe(OWNER_HAMLET);
          }
      });

      it('gives the hamlet 400..700 tiles and each neighbour >= 500', () => {
        const count = (o: number) => m.owner.filter((v) => v === o).length;
        expect(count(OWNER_HAMLET)).toBeGreaterThanOrEqual(400);
        expect(count(OWNER_HAMLET)).toBeLessThanOrEqual(700);
        for (let i = 0; i < 3; i++) expect(count(neighborOwner(i))).toBeGreaterThanOrEqual(500);
        expect(m.neighborDirs).toHaveLength(3);
      });

      it('never lets a neighbour tile touch a hamlet tile', () => {
        for (let y = 0; y < m.size; y++)
          for (let x = 0; x < m.size; x++) {
            if (m.owner[idx(m, x, y)] !== OWNER_HAMLET) continue;
            for (const [dx, dy] of D4) {
              const o = m.owner[idx(m, x + dx, y + dy)];
              expect(o === OWNER_HAMLET || o === 1).toBe(true);
            }
          }
      });

      it('has fertile land and rock for the hamlet', () => {
        let fertile = 0, rockNear = false;
        for (let y = 2; y < m.size - 2; y++)
          for (let x = 2; x < m.size - 2; x++) {
            const i = idx(m, x, y);
            if (m.owner[i] === OWNER_HAMLET && m.terrain[i] === T.fertile) fertile++;
            if (m.terrain[i] !== T.rock) continue;
            for (let dy = -2; dy <= 2; dy++)
              for (let dx = -2; dx <= 2; dx++) if (m.owner[idx(m, x + dx, y + dy)] === OWNER_HAMLET) rockNear = true;
          }
        expect(fertile).toBeGreaterThanOrEqual(9);
        expect(rockNear).toBe(true);
      });

      it('has room for a 3x3 field on fertile hamlet land', () => {
        let fits = false;
        for (let y = 0; y < m.size - 3 && !fits; y++)
          for (let x = 0; x < m.size - 3 && !fits; x++) {
            let ok = true;
            for (let dy = 0; dy < 3; dy++)
              for (let dx = 0; dx < 3; dx++) {
                const i = idx(m, x + dx, y + dy);
                if (m.terrain[i] !== T.fertile || m.owner[i] !== OWNER_HAMLET) ok = false;
              }
            fits = ok;
          }
        expect(fits).toBe(true);
      });

      it('lets villagers walk from the centre to every neighbour', () => {
        const owners = reachableOwners(m);
        for (let i = 0; i < 3; i++) expect(owners.has(neighborOwner(i))).toBe(true);
      });
    });
  }
});

/** The wet tiles of the river, line by line (rows for a river running north-south, else columns): their first and last. */
function riverBands(m: GameMap): [number, number][] {
  const wet = (x: number, y: number) => m.terrain[idx(m, x, y)] === T.water || m.terrain[idx(m, x, y)] === T.ford;
  for (const vertical of [true, false]) {
    const bands = Array.from({ length: m.size }, (_, s) => {
      const ps = Array.from({ length: m.size }, (_, p) => p).filter((p) => (vertical ? wet(p, s) : wet(s, p)));
      return [ps[0] ?? -1, ps[ps.length - 1] ?? -1] as [number, number];
    });
    if (bands.every(([lo]) => lo >= 0)) return bands;
  }
  throw new Error('no river from edge to edge');
}

describe('the river', () => {
  it('runs unbroken from one edge of the map to the other', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const b = riverBands(generateMap(seed));
      for (let s = 1; s < b.length; s++) {
        const [plo, phi] = b[s - 1], [lo, hi] = b[s];
        expect(lo <= phi && hi >= plo, `seed ${seed}, line ${s}: ${plo}-${phi} then ${lo}-${hi}`).toBe(true);
      }
    }
  });
  it('is made whole where it jumps sideways, but not under a building', () => {
    // a little map: the river runs down x = 1-2, then jumps to x = 5-6 at row 4; a building stands at (4, 4)
    const m: GameMap = { size: 8, terrain: new Array(64).fill(T.grass), owner: new Array(64).fill(OWNER_HAMLET), neighborDirs: [] };
    for (let y = 0; y < 8; y++) for (const x of y < 4 ? [1, 2] : [5, 6]) m.terrain[idx(m, x, y)] = T.water;
    connectRiver(m, (x, y) => !(x === 4 && y === 4));
    expect([2, 3].map((x) => m.terrain[idx(m, x, 4)])).toEqual([T.water, T.water]);
    expect(m.terrain[idx(m, 4, 4)]).toBe(T.grass);
    expect(m.terrain[idx(m, 3, 3)]).toBe(T.grass);
  });
});
