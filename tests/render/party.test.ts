import { describe, expect, it } from 'vitest';
import { alongWay, PARTY, partyPhase, ringSpot, watchFestival } from '../../src/render/party';

describe('the feast on the square', () => {
  it('starts once a festival has been chosen and its window is closed', () => {
    let w = watchFestival(false, { id: 'feast', choice: null });
    expect(w).toEqual({ armed: false, start: false });
    w = watchFestival(w.armed, { id: 'feast', choice: 'modest' });
    expect(w).toEqual({ armed: true, start: false });
    w = watchFestival(w.armed, null);
    expect(w).toEqual({ armed: false, start: true });
    // and only once
    expect(watchFestival(w.armed, null)).toEqual({ armed: false, start: false });
  });
  it('also when another event follows at once; never for a festival left unchosen, an ordinary event or the mass', () => {
    expect(watchFestival(true, { id: 'merchant', choice: null }).start).toBe(true);
    expect(watchFestival(false, { id: 'merchant', choice: 'buy' })).toEqual({ armed: false, start: false });
    expect(watchFestival(false, { id: 'mass', choice: 'simple' }).armed).toBe(false);
    expect(watchFestival(false, { id: 'vigil', choice: 'tales' }).armed).toBe(true);
  });
  it('they go, dance a while, and go back to their work', () => {
    expect(partyPhase(0)).toEqual({ phase: 'go', t: 0 });
    expect(partyPhase(PARTY.go / 2).phase).toBe('go');
    const mid = partyPhase(PARTY.go + PARTY.dance / 2), back = partyPhase(PARTY.go * 1.5 + PARTY.dance);
    expect(mid.phase).toBe('dance'); expect(mid.t).toBeCloseTo(0.5, 6);
    expect(back.phase).toBe('back'); expect(back.t).toBeCloseTo(0.5, 6);
    expect(partyPhase(PARTY.go * 2 + PARTY.dance).phase).toBe('over');
  });
  it('in a ring round the middle, each in their place, the ring turning', () => {
    const c = { x: 10, y: 10 }, n = 6;
    const spots = Array.from({ length: n }, (_, k) => ringSpot(c, k, n, 0));
    for (const p of spots) expect(Math.hypot(p.x - c.x, p.y - c.y)).toBeCloseTo(1.5, 5);
    for (let k = 1; k < n; k++) expect(Math.hypot(spots[k].x - spots[k - 1].x, spots[k].y - spots[k - 1].y)).toBeGreaterThan(1);
    const later = ringSpot(c, 0, n, 0.25);
    expect(Math.hypot(later.x - spots[0].x, later.y - spots[0].y)).toBeGreaterThan(1);
    // the children in a smaller ring inside
    expect(Math.hypot(ringSpot(c, 0, n, 0, true).x - c.x, ringSpot(c, 0, n, 0, true).y - c.y)).toBeLessThan(1.5);
  });
  it('along a way step by step, from its start to its end', () => {
    const way = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 2 }];
    expect(alongWay(way, 0)).toEqual({ x: 0, y: 0 });
    expect(alongWay(way, 0.25)).toEqual({ x: 0.5, y: 0 });
    expect(alongWay(way, 1)).toEqual({ x: 1, y: 2 });
    expect(alongWay([{ x: 3, y: 4 }], 0.6)).toEqual({ x: 3, y: 4 });
  });
});
