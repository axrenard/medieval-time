/** A quantity for the player: one decimal under 10 (French comma, no trailing ",0"), whole numbers above. */
export function num(n: number): string {
  const r = Math.abs(n) < 10 ? Math.round(n * 10) / 10 : Math.round(n);
  return String(Math.abs(r)).replace('.', ',');
}

/** A daily change, always signed: "+12", "−3,5", "+0". */
export const signed = (n: number) => `${n < -0.05 ? '−' : '+'}${num(n)}`;
