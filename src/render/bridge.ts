// The bridges over the river: the royal road's (wood), and Mahaut's, of wood or of stone (the bridge buildings).
import type { Graphics } from 'pixi.js';
import type { Point } from '../sim/types';
import { tileToScreen } from './iso';
import { C } from './palette';

/**
 * A bridge lying on the ground plane from bank to bank (tile coordinates): ramps at its ends, piers in the water,
 * the deck with its edge; a wooden one has planks, posts and a rail on each side, a stone one dressed slabs and parapets.
 */
export function drawBridge(g: Graphics, a: Point, b: Point, winter: boolean, stone = false): void {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len, half = stone ? 0.5 : 0.45, nx = -uy * half, ny = ux * half;
  const H = stone ? 8 : 6;
  /** the deck's height: it rises from the banks over half a tile */
  const z = (s: number) => H * Math.max(0, Math.min(1, s / 0.6, (len - s) / 0.6));
  /** a point of the bridge: s along it (tiles), t across it (-1..1), at a height above the deck (px) */
  const at = (s: number, t: number, up = 0): [number, number] => {
    const p = tileToScreen(a.x + ux * s + nx * t, a.y + uy * s + ny * t);
    return [p.x, p.y - z(s) - up];
  };
  const steps: number[] = [];
  for (let s = 0; s < len; s += 0.25) steps.push(s);
  steps.push(len);
  const edge = (t: number, up = 0) => steps.flatMap((s) => at(s, t, up));
  const back = (t: number, up = 0) => [...steps].reverse().flatMap((s) => at(s, t, up));
  // the piers, in the water under the deck (a stone bridge: thicker, with a cutwater)
  const n = Math.max(1, Math.round((len - 1) / 2));
  const pw = stone ? 8 : 6;
  for (let k = 0; k < n; k++) {
    const s = (len * (k + 1)) / (n + 1);
    for (const t of [-0.6, 0.6]) {
      const p = tileToScreen(a.x + ux * s + nx * t, a.y + uy * s + ny * t);
      g.poly([p.x - pw, p.y + 2, p.x - pw, p.y - H, p.x + pw, p.y - H, p.x + pw, p.y + 2]).fill(C.stone).stroke({ width: 0.8, color: C.stoneDark });
      g.ellipse(p.x, p.y + 2, pw + 0.5, 2).fill({ color: 0xffffff, alpha: 0.35 });
    }
  }
  const front = at(len / 2, 1)[1] > at(len / 2, -1)[1] ? 1 : -1;
  if (stone) {
    // the face of the arches on the side facing us, then the slabs of the deck
    g.poly([...edge(front), ...back(front, -5)]).fill(C.stoneDark);
    g.poly([...edge(-1), ...back(1)]).fill(winter ? 0xe3e6e6 : C.stoneLight).stroke({ width: 0.8, color: C.stoneDark });
    for (let s = 0.3; s < len; s += 0.33) g.moveTo(...at(s, -1)).lineTo(...at(s, 1)).stroke({ width: 0.6, color: C.stoneDark, alpha: 0.45 });
    // the parapets: low walls of stone along both edges, the far one first
    for (const t of [-front, front]) {
      const wall = steps.filter((s) => s >= 0.35 && s <= len - 0.35);
      g.poly([...wall.flatMap((s) => at(s, t)), ...[...wall].reverse().flatMap((s) => at(s, t, 5))]).fill(t === front ? C.stone : C.stoneDark).stroke({ width: 0.8, color: C.stoneDark });
      g.moveTo(...at(wall[0], t, 5));
      for (const s of wall.slice(1)) g.lineTo(...at(s, t, 5));
      g.stroke({ width: 1.6, color: winter ? 0xf4f6f6 : C.stoneLight });
    }
    return;
  }
  // the edge of the deck on the side facing us, then the deck and its planks
  g.poly([...edge(front), ...back(front, -3)]).fill(C.woodDark);
  g.poly([...edge(-1), ...back(1)]).fill(winter ? 0xd9d2c4 : C.wood).stroke({ width: 0.8, color: C.woodDark });
  for (let s = 0.12; s < len; s += 0.16) g.moveTo(...at(s, -1)).lineTo(...at(s, 1)).stroke({ width: 0.7, color: C.woodDark, alpha: 0.5 });
  // a lighter way down the middle, worn by the wheels
  g.poly([...steps.flatMap((s) => at(s, -0.35)), ...[...steps].reverse().flatMap((s) => at(s, 0.35))]).fill({ color: 0xffffff, alpha: winter ? 0.25 : 0.1 });
  // the railings: posts, and a rail along their tops
  for (const t of [-1, 1]) {
    for (let s = 0.5; s <= len - 0.45; s += 0.4) { const [x, y] = at(s, t); g.moveTo(x, y).lineTo(x, y - 6).stroke({ width: 1.3, color: C.woodDark }); }
    const rail = steps.filter((s) => s >= 0.5 && s <= len - 0.45);
    g.moveTo(...at(rail[0], t, 6));
    for (const s of rail.slice(1)) g.lineTo(...at(s, t, 6));
    g.stroke({ width: 1.4, color: C.woodDark });
  }
}
