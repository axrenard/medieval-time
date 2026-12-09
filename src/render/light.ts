import { C } from './palette';

// [day fraction, colour]; night matches calendar.isNight (>= 0.75 or < 0.05) with soft dusk and dawn.
const KEYS: [number, number][] = [
  [0, C.night], [0.05, C.night], [0.1, C.dusk], [0.15, C.day],
  [0.68, C.day], [0.75, C.dusk], [0.8, C.night], [1, C.night],
];

/** Blend of two RGB colours (t = 0: a, 1: b). */
export const mix = (a: number, b: number, t: number) => {
  let out = 0;
  for (const s of [16, 8, 0]) out |= Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t) << s;
  return out;
};

/** World tint for a moment of the day (0..1). */
export function lightAt(f: number): number {
  const x = ((f % 1) + 1) % 1;
  for (let i = 1; i < KEYS.length; i++) {
    const [f1, c1] = KEYS[i];
    if (x <= f1) {
      const [f0, c0] = KEYS[i - 1];
      return mix(c0, c1, (x - f0) / (f1 - f0));
    }
  }
  return C.night;
}
