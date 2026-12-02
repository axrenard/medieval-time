import { describe, expect, it } from 'vitest';
import { findSpot } from '../../src/sim/build';
import { idx, OWNER_HAMLET, T } from '../../src/sim/map';
import { isRoad } from '../../src/sim/road';
import { newGame } from '../../src/sim/state';
import { isTrail } from '../../src/sim/trail';

describe('the hamlet’s first land (Axel, 02/12)', () => {
  it('is at least 70 % open to build on, with a wood and rocks of its own', () => {
    for (let seed = 1; seed <= 80; seed++) {
      const s = newGame(seed), m = s.map;
      let land = 0, open = 0, wood = 0, rock = 0;
      for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) {
        const i = idx(m, x, y);
        if (m.owner[i] !== OWNER_HAMLET) continue;
        land++;
        const t = m.terrain[i];
        if ((t === T.grass || t === T.fertile) && !isTrail(m, x, y) && !isRoad(m, x, y)) open++;
        if (t === T.forest) wood++;
        if (t === T.rock) rock++;
      }
      expect(open / land, `seed ${seed}`).toBeGreaterThanOrEqual(0.7);
      expect(wood, `seed ${seed}`).toBeGreaterThanOrEqual(16);
      expect(rock, `seed ${seed}`).toBeGreaterThan(0);
      expect(findSpot(s, 'quarry'), `seed ${seed}`).not.toBeNull();
      expect(findSpot(s, 'woodcutter'), `seed ${seed}`).not.toBeNull();
    }
  }, 60000);
});
