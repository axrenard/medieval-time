import { describe, expect, it } from 'vitest';
import { barChord, freqOf, midiOf, phrase } from '../../src/audio/melody';
import { createRng } from '../../src/sim/rng';

describe('the ambient music’s composer (Axel, 02/12)', () => {
  it('sounds in D dorian: D, the C below, the D above', () => {
    expect(freqOf(0)).toBeCloseTo(293.66, 1); // D4
    expect(freqOf(-1)).toBeCloseTo(261.63, 1); // C4
    expect(freqOf(7)).toBeCloseTo(587.33, 1); // D5
    expect(freqOf(2)).toBeCloseTo(349.23, 1); // F4: the minor third of the mode
  });
  it('the same notes as MIDI numbers, for the recorded instruments: D4 is 62', () => {
    expect([midiOf(0), midiOf(-7), midiOf(-8), midiOf(7), midiOf(-3), midiOf(-14)]).toEqual([62, 50, 48, 74, 57, 38]);
  });
  it('makes calm phrases: small steps, within the range, ending long on D or A', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const rng = createRng(seed), p = phrase(() => rng.next());
      expect(p.length).toBeGreaterThanOrEqual(4);
      expect(p.length).toBeLessThanOrEqual(9);
      for (const n of p) { expect(n.degree).toBeGreaterThanOrEqual(-3); expect(n.degree).toBeLessThanOrEqual(7); }
      for (let k = 1; k < p.length; k++) expect(Math.abs(p[k].degree - p[k - 1].degree)).toBeLessThanOrEqual(3);
      const last = p[p.length - 1];
      expect([0, 4, 7]).toContain(last.degree);
      expect(last.beats).toBeGreaterThanOrEqual(2);
    }
  });
  it('the same seed, the same tune', () => {
    const a = createRng(7), b = createRng(7);
    expect(phrase(() => a.next())).toEqual(phrase(() => b.next()));
  });
  it('the chords: D most of the time, sometimes C, always back to D', () => {
    const rng = createRng(3), chords = Array.from({ length: 64 }, (_, i) => barChord(i, () => rng.next()));
    expect(chords.filter((c) => c === 'D').length).toBeGreaterThan(40);
    expect(chords).toContain('C');
    for (let i = 0; i < 64; i += 4) expect(chords[i]).toBe('D');
  });
});
