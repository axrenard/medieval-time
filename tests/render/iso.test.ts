import { describe, expect, it } from 'vitest';
import { screenToTile, TILE_H, tileToScreen } from '../../src/render/iso';
import { createRng } from '../../src/sim/rng';

describe('iso', () => {
  it('maps tile (1,0) right and down', () => {
    expect(tileToScreen(1, 0)).toEqual({ x: 32, y: 16 });
    expect(tileToScreen(0, 1)).toEqual({ x: -32, y: 16 });
  });
  it('round-trips the centre of any tile', () => {
    const r = createRng(1);
    for (let i = 0; i < 20; i++) {
      const x = r.int(0, 128), y = r.int(0, 128);
      const p = tileToScreen(x, y);
      expect(screenToTile(p.x, p.y + TILE_H / 2)).toEqual({ x, y });
    }
  });
});
