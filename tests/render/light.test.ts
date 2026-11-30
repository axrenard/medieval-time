import { describe, expect, it } from 'vitest';
import { lightAt } from '../../src/render/light';
import { C } from '../../src/render/palette';

describe('lightAt', () => {
  it('is a warm, almost white daylight at midday', () => {
    expect(lightAt(0.4)).toBe(C.day);
    for (const s of [16, 8, 0]) expect((C.day >> s) & 255).toBeGreaterThanOrEqual(0xf0);
  });
  it('is night blue in the middle of the night', () => {
    expect(lightAt(0.9)).toBe(C.night);
    expect(lightAt(0.02)).toBe(C.night);
  });
  it('passes through warm dusk light in the evening', () => {
    expect(lightAt(0.75)).toBe(C.dusk);
  });
  it('blends smoothly (no jump between close moments)', () => {
    const channel = (c: number, s: number) => (c >> s) & 255;
    for (let f = 0; f < 1; f += 0.005) {
      const a = lightAt(f), b = lightAt(f + 0.005);
      for (const s of [0, 8, 16]) expect(Math.abs(channel(a, s) - channel(b, s))).toBeLessThan(40);
    }
  });
});
