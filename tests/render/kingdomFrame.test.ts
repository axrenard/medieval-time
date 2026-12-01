import { describe, expect, it } from 'vitest';
import { framing } from '../../src/render/kingdom/view';

describe('the first view of the kingdom map', () => {
  const pts = [{ x: 1200, y: 900 }, { x: 400, y: 500 }, { x: 1900, y: 300 }, { x: 1300, y: 1500 }, { x: 600, y: 1300 }];
  it('frames every town, picture and name, between the top bar and the bottom bar', () => {
    const room = { w: 1400, h: 900, top: 136, bottom: 76 };
    const f = framing(pts, room);
    for (const p of pts) {
      const sx = (p.x - f.x) * f.zoom + room.w / 2, sy = (p.y - f.y) * f.zoom + room.h / 2;
      expect(sy - 130 * f.zoom).toBeGreaterThanOrEqual(room.top - 0.5);
      expect(sy + 80 * f.zoom).toBeLessThanOrEqual(room.h - room.bottom + 0.5);
      expect(sx).toBeGreaterThan(0);
      expect(sx).toBeLessThan(room.w);
    }
  });
  it('keeps the names readable on a small screen (never under 0.3), and no town under the top bar', () => {
    const room = { w: 390, h: 664, top: 206, bottom: 70 }, f = framing(pts, room);
    expect(f.zoom).toBe(0.3);
    for (const p of pts) expect((p.y - f.y) * f.zoom + room.h / 2 - 130 * f.zoom).toBeGreaterThanOrEqual(room.top - 0.5);
  });
});
