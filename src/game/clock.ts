export type Speed = 0 | 1 | 2 | 3;
export const MAX_FRAME_MS = 250;
export const MAX_TICKS_PER_FRAME = 5;

/** One tick per real second at x1. Long frames (hidden tab, debugger) are clamped, never replayed. */
export function advance(acc: number, realDtMs: number, speed: Speed): { ticks: number; acc: number } {
  acc += (Math.min(Math.max(realDtMs, 0), MAX_FRAME_MS) * speed) / 1000;
  const ticks = Math.min(Math.floor(acc), MAX_TICKS_PER_FRAME);
  acc -= ticks;
  return { ticks, acc: Math.min(acc, 1) };
}
