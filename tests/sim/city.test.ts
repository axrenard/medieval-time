import { describe, expect, it } from 'vitest';
import { BUILDINGS, BUILDABLE } from '../../src/content/buildings';
import { canPlace, findSpot } from '../../src/sim/build';
import { jobOpen } from '../../src/sim/jobs';
import { idx, T } from '../../src/sim/map';
import { newGame } from '../../src/sim/state';
import { millVariant } from '../../src/render/objects';
import type { BuildingType } from '../../src/sim/types';

const CITY_BUILDINGS: BuildingType[] = ['furrier', 'papermill', 'manor', 'keep', 'prison', 'barracks', 'arsenal'];

describe('the town’s buildings and trades', () => {
  it('are built from the rank of town only', () => {
    const s = newGame(3);
    s.rank = 'bourg';
    Object.assign(s.res, { gold: 5000, wood: 5000, stone: 5000, ashlar: 5000, iron: 5000, tools: 500 });
    for (const t of CITY_BUILDINGS) {
      expect(BUILDINGS[t].city, t).toBe(true);
      expect(BUILDABLE, t).toContain(t);
    }
    s.rank = 'city';
    const p = findSpot(s, 'prison', true)!;
    s.rank = 'bourg';
    expect(canPlace(s, 'prison', p.x, p.y)).toEqual({ ok: false, reason: 'rank' });
    s.rank = 'city';
    expect(canPlace(s, 'prison', p.x, p.y).ok).toBe(true);
  });
  it('the paper mill stands by the water', () => {
    expect(BUILDINGS.papermill.placement).toBe('water');
  });
  it('the furriers, paper makers and soldiers are trades of the town', () => {
    const s = newGame(3);
    s.rank = 'bourg';
    for (const j of ['furrier', 'papermaker', 'soldier'] as const) expect(jobOpen(s, j), j).toBe(false);
    s.rank = 'city';
    for (const j of ['furrier', 'papermaker', 'soldier'] as const) expect(jobOpen(s, j), j).toBe(true);
  });
  it('the mill’s wheel turns in the water, whichever side it is on', () => {
    const s = newGame(3);
    const m = s.map, b = { id: 1, type: 'papermill' as const, x: 10, y: 10, built: true, progress: 0 };
    const wet = (x: number, y: number) => { m.terrain[idx(m, x, y)] = T.water; };
    const dry = () => { for (let y = 8; y < 14; y++) for (let x = 8; x < 14; x++) m.terrain[idx(m, x, y)] = T.grass; };
    dry(); wet(12, 10); expect(millVariant(s, b)).toBe('');
    dry(); wet(10, 12); expect(millVariant(s, b)).toBe('l');
    dry(); wet(10, 9); expect(millVariant(s, b)).toBe('br');
    dry(); wet(9, 11); expect(millVariant(s, b)).toBe('bl');
  });
});
