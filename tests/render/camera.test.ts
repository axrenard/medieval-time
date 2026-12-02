import { describe, expect, it } from 'vitest';
import type { Container } from 'pixi.js';
import { Camera } from '../../src/render/camera';
import { clampZoom, isTap } from '../../src/render/gesture';

describe('gestures', () => {
  it('tells a tap from a drag or a long press', () => {
    expect(isTap({ x: 0, y: 0, t: 0 }, { x: 3, y: 0, t: 100 })).toBe(true);
    expect(isTap({ x: 0, y: 0, t: 0 }, { x: 10, y: 0, t: 450 })).toBe(true); // a finger wavers (02/12)
    expect(isTap({ x: 0, y: 0, t: 0 }, { x: 20, y: 0, t: 100 })).toBe(false);
    expect(isTap({ x: 0, y: 0, t: 0 }, { x: 3, y: 0, t: 600 })).toBe(false);
  });
  it('clamps the zoom', () => {
    expect(clampZoom(5)).toBe(2);
    expect(clampZoom(0.1)).toBe(0.4);
    expect(clampZoom(1)).toBe(1);
  });
});

describe('a camera with bounds, that can sleep', () => {
  const make = (bounds?: { l: number; t: number; r: number; b: number }) => {
    const handlers: Record<string, (e: unknown) => void> = {};
    const canvas = {
      style: {}, clientWidth: 800, clientHeight: 600,
      addEventListener: (type: string, fn: (e: unknown) => void) => { handlers[type] = fn; },
      getBoundingClientRect: () => ({ left: 0, top: 0 }), setPointerCapture: () => {},
    } as unknown as HTMLCanvasElement;
    const world = { x: 0, y: 0, scale: { set: () => {} } } as unknown as Container;
    return { cam: new Camera(canvas, world, 128, bounds), handlers };
  };
  const press = (id: number) => ({ pointerId: id, clientX: 400, clientY: 300, pointerType: 'touch' });
  it('keeps the centre of the screen inside its bounds', () => {
    const { cam } = make({ l: 0, t: 0, r: 2400, b: 1600 });
    cam.centerOn(5000, -300);
    const c = cam.screenToWorld(400, 300);
    expect(c.x).toBeCloseTo(2400); expect(c.y).toBeCloseTo(0);
  });
  it('asleep, it neither zooms nor sees taps', () => {
    const { cam, handlers } = make({ l: 0, t: 0, r: 2400, b: 1600 });
    let taps = 0;
    cam.onTap(() => taps++);
    cam.active = false;
    handlers.wheel({ deltaY: -500, clientX: 400, clientY: 300, preventDefault: () => {} });
    expect(cam.zoom).toBe(1);
    handlers.pointerdown(press(1)); handlers.pointerup(press(1));
    expect(taps).toBe(0);
    cam.active = true;
    handlers.pointerdown(press(2)); handlers.pointerup(press(2));
    expect(taps).toBe(1);
  });
});
