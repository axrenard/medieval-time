// The ambient music's composer (Axel, 02/12): calm, medieval, never twice the same. Pure (no sound here): the notes of
// D dorian, short phrases of the lute or the flute, and the chord of each bar (D, now and then C, as the old modes do).

/** D dorian, in semitones above D: D E F G A B C. */
const DORIAN = [0, 2, 3, 5, 7, 9, 10];
const D4 = 293.66;

/** The frequency of a degree of the mode: 0 is D4, 7 the D above, -1 the C below. */
export function freqOf(degree: number): number {
  const octave = Math.floor(degree / 7), step = ((degree % 7) + 7) % 7;
  return D4 * 2 ** (octave + DORIAN[step] / 12);
}

/** The same degree as a MIDI number (D4 is 62): which recorded note to play, and how far to tune it. */
export function midiOf(degree: number): number {
  const octave = Math.floor(degree / 7), step = ((degree % 7) + 7) % 7;
  return 62 + 12 * octave + DORIAN[step];
}

export type Note = { degree: number; beats: number };

/**
 * A phrase: four to nine notes (halves come in pairs), moving mostly by step (a leap of a third or a fourth now and then, a note held twice),
 * within an octave and a half; it rests at the end, long, on D or on A.
 */
export function phrase(rand: () => number): Note[] {
  const length = 4 + Math.floor(rand() * 4);
  const clamp = (d: number) => Math.max(-3, Math.min(7, d));
  let degree = [0, 2, 4][Math.floor(rand() * 3)];
  const out: Note[] = [];
  while (out.length < length - 1) {
    const r = rand();
    const beats = r < 0.15 ? 2 : r < 0.3 ? 0.5 : 1;
    out.push({ degree, beats });
    // two halves: a step to the neighbour, and the tune goes on from there
    if (beats === 0.5) { degree = clamp(degree + (rand() < 0.5 ? 1 : -1)); out.push({ degree, beats: 0.5 }); }
    const m = rand(), dir = rand() < 0.5 ? -1 : 1;
    degree = clamp(degree + (m < 0.65 ? dir : m < 0.85 ? dir * (2 + Math.floor(rand() * 2)) : 0));
  }
  // from the last note played, to the closest of D, A and the D above (never more than a fourth away)
  const last = out[out.length - 1].degree;
  const end = [0, 4, 7].sort((a, b) => Math.abs(a - last) - Math.abs(b - last))[0];
  out.push({ degree: end, beats: 2 + Math.floor(rand() * 2) });
  return out;
}

/** The chord of bar i: D, and one bar in four (never the first of a line of four) the C below, the old modes' turn. */
export function barChord(i: number, rand: () => number): 'D' | 'C' {
  return i % 4 !== 0 && rand() < 0.22 ? 'C' : 'D';
}
