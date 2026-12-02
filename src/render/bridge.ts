// The bridges over the river: the royal road's (wood), and Mahaut's, of wood or of stone (the bridge buildings).
import type { Graphics } from 'pixi.js';
import type { Point } from '../sim/types';
import { tileToScreen } from './iso';
import { C } from './palette';

const WATER_DARK = 0x24384a, FOAM = 0xffffff;

/**
 * A bridge from bank to bank (tile coordinates of its two ends). A stone one is hump-backed: arches on round piers with
 * cutwaters, voussoirs, a deck of slabs between parapets with their coping, a lantern at each end. A wooden one stands on
 * trestles braced in X, its deck of planks edged with a beam, rails on posts braced in X too. The water foams at the feet.
 */
export function drawBridge(g: Graphics, a: Point, b: Point, winter: boolean, stone = false): void {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len, half = stone ? 0.5 : 0.45, nx = -uy * half, ny = ux * half;
  const H = stone ? 7 + 2.5 * len : 9;
  /** the deck's height above the water: a stone bridge rises in a curve, a wooden one ramps up from the banks */
  const z = stone
    ? (s: number) => H * Math.sin(Math.PI * Math.max(0, Math.min(1, s / len))) ** 0.7
    : (s: number) => H * Math.max(0, Math.min(1, s / 0.6, (len - s) / 0.6));
  /** a point on the water (or the bank) under the bridge: s along it (tiles), t across it (-1..1) */
  const ground = (s: number, t: number): [number, number] => { const p = tileToScreen(a.x + ux * s + nx * t, a.y + uy * s + ny * t); return [p.x, p.y]; };
  /** a point of the deck, at a height above it (px) */
  const at = (s: number, t: number, up = 0): [number, number] => { const [x, y] = ground(s, t); return [x, y - z(s) - up]; };
  const steps: number[] = [];
  for (let s = 0; s < len; s += 0.125) steps.push(s);
  steps.push(len);
  const edge = (t: number, up = 0) => steps.flatMap((s) => at(s, t, up));
  const back = (t: number, up = 0) => [...steps].reverse().flatMap((s) => at(s, t, up));
  const front = at(len / 2, 1)[1] > at(len / 2, -1)[1] ? 1 : -1;
  const foam = (s: number, t: number, w: number) => { const [x, y] = ground(s, t); g.ellipse(x, y + 1.5, w, 1.8).fill({ color: FOAM, alpha: 0.45 }); g.ellipse(x + w * 0.9, y + 3, w * 0.5, 1).fill({ color: FOAM, alpha: 0.3 }); };
  const n = Math.max(1, Math.round((len - 1) / 1.3));
  const piers = Array.from({ length: n }, (_, k) => (len * (k + 1)) / (n + 1));

  if (stone) {
    const light = winter ? 0xe6e9ea : C.stoneLight, mid = C.stone, dark = C.stoneDark;
    // the far face, glimpsed under the arches; then the near face of masonry, from the deck down into the water
    g.poly([...edge(-front), ...[...steps].reverse().flatMap((s) => { const [x, y] = ground(s, -front); return [x, y + 2]; })]).fill(dark);
    g.poly([...edge(front), ...[...steps].reverse().flatMap((s) => { const [x, y] = ground(s, front); return [x, y + 3]; })]).fill(mid);
    // courses of stone on the face
    for (let k = 1; k < 4; k++) { const f = k / 4; g.moveTo(...lerpY(at(0.2, front), ground(0.2, front), f)); for (const s of steps.filter((x) => x >= 0.2 && x <= len - 0.2)) g.lineTo(...lerpY(at(s, front), ground(s, front), f)); g.stroke({ width: 0.5, color: dark, alpha: 0.45 }); }
    // the arches between the banks and the piers: dark openings over the water, a ring of voussoirs
    const spans = [0.25, ...piers, len - 0.25];
    for (let k = 0; k + 1 < spans.length; k++) {
      const s0 = spans[k] + (k ? 0.13 : 0), s1 = spans[k + 1] - (k + 1 < spans.length - 1 ? 0.13 : 0), m = (s0 + s1) / 2, w = (s1 - s0) / 2;
      const rise = Math.max(2, z(m) - 3);
      const arc = Array.from({ length: 13 }, (_, i) => { const th = Math.PI * (1 - i / 12), s = m + w * Math.cos(th); const [x, y] = ground(s, front); return [x, y + 3 - (rise + 3) * Math.sin(th)] as [number, number]; });
      g.poly(arc.flat()).fill(WATER_DARK);
      g.moveTo(...arc[0]); for (const p of arc.slice(1)) g.lineTo(...p); g.stroke({ width: 2.2, color: light });
      for (let i = 1; i < 12; i += 2) { const [x, y] = arc[i]; g.circle(x, y, 0.6).fill(dark); }
      foam(m, front, 4);
    }
    // the cutwaters: a pointed spur of stone at the foot of each pier, the water parting on it
    for (const s of piers) {
      const [x, y] = ground(s, front * 1.25), [lx, ly] = ground(s - 0.13, front), [rx, ry] = ground(s + 0.13, front);
      g.poly([lx, ly + 3, x, y + 3, rx, ry + 3, rx, ry - 4, x, y - 6, lx, ly - 4]).fill(mid).stroke({ width: 0.7, color: dark });
      g.poly([lx, ly - 4, x, y - 6, rx, ry - 4, x, y - 9]).fill(light);
      foam(s, front * 1.3, 5);
    }
    // the deck: slabs, a way worn down the middle
    g.poly([...edge(-1), ...back(1)]).fill(light).stroke({ width: 0.8, color: dark });
    for (let s = 0.25; s < len; s += 0.25) g.moveTo(...at(s, -1)).lineTo(...at(s, 1)).stroke({ width: 0.5, color: dark, alpha: 0.4 });
    g.poly([...steps.flatMap((s) => at(s, -0.3)), ...[...steps].reverse().flatMap((s) => at(s, 0.3))]).fill({ color: 0x000000, alpha: winter ? 0.04 : 0.07 });
    // the parapets with their coping, the far one first; a lantern on a post at each end of the near one
    for (const t of [-front, front]) {
      const wall = steps.filter((s) => s >= 0.3 && s <= len - 0.3);
      g.poly([...wall.flatMap((s) => at(s, t)), ...[...wall].reverse().flatMap((s) => at(s, t, 5))]).fill(t === front ? mid : dark).stroke({ width: 0.7, color: dark });
      for (const s of wall.filter((_, i) => i % 2 === 0)) g.moveTo(...at(s, t, 0.5)).lineTo(...at(s, t, 4.5)).stroke({ width: 0.4, color: dark, alpha: 0.5 });
      g.moveTo(...at(wall[0], t, 5.5)); for (const s of wall.slice(1)) g.lineTo(...at(s, t, 5.5)); g.stroke({ width: 2, color: winter ? 0xf4f6f6 : light });
    }
    for (const s of [0.3, len - 0.3]) {
      const [x, y] = at(s, front, 5);
      g.moveTo(x, y).lineTo(x, y - 9).stroke({ width: 1.2, color: 0x3a3226 });
      g.rect(x - 1.8, y - 13, 3.6, 4).fill(0xf2c45a).stroke({ width: 0.6, color: 0x3a3226 });
      g.poly([x - 2.4, y - 13, x, y - 15.5, x + 2.4, y - 13]).fill(0x3a3226);
    }
    return;
  }

  // a wooden bridge: trestles in the water under each side, braced in X on the near side
  const legs = [0.35, ...piers, len - 0.35];
  for (const t of [-front, front]) for (const s of legs) {
    const [gx, gy] = ground(s, t), [dx, dy] = at(s, t);
    g.moveTo(gx, gy + 3).lineTo(dx, dy).stroke({ width: t === front ? 3 : 2, color: t === front ? C.wood : C.woodDark });
    if (t === front) foam(s, t, 3);
  }
  for (let k = 0; k + 1 < legs.length; k++) {
    const [a0, b0] = ground(legs[k], front), [a1, b1] = ground(legs[k + 1], front), [c0, d0] = at(legs[k], front, -2), [c1, d1] = at(legs[k + 1], front, -2);
    g.moveTo(a0, b0 + 2).lineTo(c1, d1).moveTo(a1, b1 + 2).lineTo(c0, d0).stroke({ width: 1.4, color: C.wood });
  }
  // the edge beam on the side facing us, then the deck: planks of two shades
  g.poly([...edge(front), ...back(front, -3)]).fill(C.woodDark);
  g.poly([...edge(-1), ...back(1)]).fill(winter ? 0xd9d2c4 : C.wood).stroke({ width: 0.8, color: C.woodDark });
  let i = 0;
  for (let s = 0.08; s < len - 0.08; s += 0.16, i++) {
    if (i % 3 === 1 && !winter) g.poly([...at(s, -1), ...at(s + 0.15, -1), ...at(s + 0.15, 1), ...at(s, 1)]).fill({ color: 0xffffff, alpha: 0.08 });
    g.moveTo(...at(s, -1)).lineTo(...at(s, 1)).stroke({ width: 0.7, color: C.woodDark, alpha: 0.5 });
  }
  // a lighter way down the middle, worn by the wheels
  g.poly([...steps.flatMap((s) => at(s, -0.35)), ...[...steps].reverse().flatMap((s) => at(s, 0.35))]).fill({ color: 0xffffff, alpha: winter ? 0.25 : 0.1 });
  // the railings: posts, a top rail and a middle rail, braced in X between the posts
  for (const t of [-1, 1]) {
    const posts: number[] = [];
    for (let s = 0.45; s <= len - 0.4; s += 0.45) posts.push(s);
    for (const s of posts) { const [x, y] = at(s, t); g.moveTo(x, y).lineTo(x, y - 7).stroke({ width: 1.5, color: C.woodDark }); }
    const rail = steps.filter((s) => s >= posts[0] && s <= posts[posts.length - 1]);
    for (const up of [7, 3.5]) { g.moveTo(...at(rail[0], t, up)); for (const s of rail.slice(1)) g.lineTo(...at(s, t, up)); g.stroke({ width: up === 7 ? 1.6 : 1, color: C.woodDark }); }
    if (t === front) for (let k = 0; k + 1 < posts.length; k++) g.moveTo(...at(posts[k], t, 0.5)).lineTo(...at(posts[k + 1], t, 3.5)).moveTo(...at(posts[k + 1], t, 0.5)).lineTo(...at(posts[k], t, 3.5)).stroke({ width: 0.8, color: C.woodDark, alpha: 0.8 });
  }
}

/** A point between the top of the face (the deck's edge) and its foot (the water), by f (0..1). */
const lerpY = (top: [number, number], foot: [number, number], f: number): [number, number] => [top[0] + (foot[0] - top[0]) * f, top[1] + (foot[1] + 3 - top[1]) * f];
