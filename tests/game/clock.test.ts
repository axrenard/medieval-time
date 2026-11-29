import { describe, expect, it } from 'vitest';
import { advance } from '../../src/game/clock';

describe('advance', () => {
  it('runs one tick per real second at x1', () => {
    let acc = 0, ticks = 0;
    for (let i = 0; i < 4; i++) { const r = advance(acc, 250, 1); acc = r.acc; ticks += r.ticks; }
    expect(ticks).toBe(1);
  });
  it('never catches up hours after a hidden tab', () => {
    expect(advance(0, 36e6, 1).ticks).toBeLessThanOrEqual(1);
  });
  it('does nothing when paused', () => {
    expect(advance(0, 16, 0)).toEqual({ ticks: 0, acc: 0 });
  });
  it('runs 3 ticks per second at x3', () => {
    let acc = 0, ticks = 0;
    for (let i = 0; i < 4; i++) { const r = advance(acc, 250, 3); acc = r.acc; ticks += r.ticks; }
    expect(ticks).toBe(3);
  });
});
