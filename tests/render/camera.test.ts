import { describe, expect, it } from 'vitest';
import { clampZoom, isTap } from '../../src/render/gesture';

describe('gestures', () => {
  it('tells a tap from a drag or a long press', () => {
    expect(isTap({ x: 0, y: 0, t: 0 }, { x: 3, y: 0, t: 100 })).toBe(true);
    expect(isTap({ x: 0, y: 0, t: 0 }, { x: 20, y: 0, t: 100 })).toBe(false);
    expect(isTap({ x: 0, y: 0, t: 0 }, { x: 3, y: 0, t: 600 })).toBe(false);
  });
  it('clamps the zoom', () => {
    expect(clampZoom(5)).toBe(2);
    expect(clampZoom(0.1)).toBe(0.4);
    expect(clampZoom(1)).toBe(1);
  });
});
