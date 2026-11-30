// The town's buildings (V3): the furrier, the paper mill and its water wheel, the notables' hôtel, the keep, the prison,
// the barracks and the arsenal. Imported by buildings.mjs, which writes them with the others.
import { Art, P, PAL } from './lib.mjs';

/** A water wheel standing upright in the water beside the face of a 2x2 mill: 'R' (east), 'L' (south), 'bR' (north), 'bL' (west). */
function wheel(a, side, cx, cy, z) {
  const r = 0.34, rz = 21, n = 12;
  // the rim in the plane of that face: along y for the east/west faces, along x for the north/south ones
  const at = (th, k = 1) => (side === 'R' || side === 'bL' ? P(cx, cy + r * k * Math.cos(th), z + rz * k * Math.sin(th)) : P(cx + r * k * Math.cos(th), cy, z + rz * k * Math.sin(th)));
  const rim = Array.from({ length: 24 }, (_, i) => at((i / 24) * 2 * Math.PI));
  a.ellipse(P(cx, cy, -1), 22, 7, '#2e5f86', ' fill-opacity="0.35"');
  for (let i = 0; i < n; i++) a.line(at(0, 0), at((i / n) * 2 * Math.PI), PAL.timberDark, 1.2);
  a.poly(rim, 'none', ` stroke="${PAL.timberDark}" stroke-width="2.6" fill-opacity="0"`);
  for (let i = 0; i < n; i++) {
    const th = (i / n) * 2 * Math.PI, p = at(th), q = at(th, 1.18);
    a.line(p, q, PAL.woodLight, 3);
  }
  a.circle(at(0, 0), 2.6, PAL.iron);
  // white water where the paddles dip
  for (const dx of [-8, -2, 5]) a.ellipse([P(cx, cy, 0)[0] + dx, P(cx, cy, 0)[1] + 2], 5, 1.6, '#e8f2f8', ' fill-opacity="0.8"');
}

export function cityPictures(pictures) {
  // ---------- the furrier: planks and shingles, hides on a frame, furs hung on a pole ----------
  {
    const a = new Art(2, 2, 0.3);
    a.shadow(0.85);
    a.stoneWalls(0, 4, { course: 4, seed: 91 });
    a.plankWalls(4, 17, { boards: 12 });
    a.door('L', 0.35, 0, 0.16, 12);
    a.window('R', 0.4, 8);
    a.gableRoof(17, 15, { kind: 'shingle', wall: PAL.woodLight, seed: 92 });
    a.hides(1.55, 1.9);
    // the furs on a pole, dark brown, grey and russet
    const p0 = a.spot(0.15, 1.2), p1 = a.spot(0.15, 1.95);
    a.line([p0[0], p0[1]], [p0[0], p0[1] - 18], PAL.timberDark, 1.4); a.line([p1[0], p1[1]], [p1[0], p1[1] - 18], PAL.timberDark, 1.4);
    a.line([p0[0], p0[1] - 17], [p1[0], p1[1] - 17], PAL.timberDark, 1.4);
    ['#6b4a2e', '#8a8580', '#9a5a2e'].forEach((c, k) => {
      const t = 0.2 + k * 0.3, x = p0[0] + (p1[0] - p0[0]) * t, y = p0[1] - 17 + (p1[1] - p0[1]) * t;
      a.poly([[x - 3, y], [x + 3, y], [x + 4, y + 6], [x + 2, y + 11], [x - 2, y + 11], [x - 4, y + 6]], c, ` stroke="${PAL.timberDark}" stroke-width="0.6"`);
    });
    a.barrel(1.9, 0.6);
    pictures.furrier = a;
  }

  // ---------- the paper mill: a stone footing, a half-timbered floor, tiles; its wheel in the river ----------
  for (const [name, side] of [['papermill', 'R'], ['papermill-l', 'L'], ['papermill-br', 'bR'], ['papermill-bl', 'bL']]) {
    const a = new Art(2, 2, 0.25);
    // a wheel behind the mill is drawn first (the mill hides its lower half)
    if (side === 'bR') wheel(a, side, 1, -0.15, 5);
    if (side === 'bL') wheel(a, side, -0.15, 1, 5);
    a.shadow(0.9);
    a.stoneWalls(0, 14, { course: 4.6, seed: 93 });
    a.daubWalls(14, 28, { posts: [0, 0.33, 0.66, 1], seed: 94 });
    a.door('L', 0.5, 0, 0.14, 11, true);
    a.window('L', 0.2, 18); a.window('L', 0.8, 18); a.window('R', 0.3, 18); a.window('R', 0.7, 18);
    a.roof(28, 20, { kind: 'tiles', seed: 95 });
    a.chimney(1.4, 0.6, 40, 9);
    // reams of paper drying on a rack
    const r = side === 'L' ? a.spot(1.95, 0.4) : a.spot(0.4, 1.95);
    for (let k = 0; k < 3; k++) a.poly([[r[0] - 7, r[1] - 3 - k * 3], [r[0], r[1] - 6 - k * 3], [r[0] + 7, r[1] - 3 - k * 3], [r[0], r[1] - k * 3]], '#f7f1e1', ` stroke="#b9ab8c" stroke-width="0.5"`);
    if (side === 'R') wheel(a, side, 2.1, 1, 5);
    if (side === 'L') wheel(a, side, 1, 2.1, 5);
    pictures[name] = a;
  }

  // ---------- the hôtel of the notables: four floors of dressed stone (one more than the stone house), tall slate roof, two chimneys, a gilded vane ----------
  {
    const a = new Art(2, 2, 0.16);
    a.shadow(1);
    a.stoneWalls(0, 57, { course: 5.5, seed: 96 });
    a.quadL(0, 1, 0, 3, PAL.stoneShade); a.quadR(0, 1, 0, 3, PAL.joint);
    a.door('L', 0.5, 0, 0.16, 14, true);
    for (const z of [17, 30, 43]) { for (const t of [0.17, 0.5, 0.83]) a.window('L', t, z, { shutters: false, height: 7 }); for (const t of [0.25, 0.75]) a.window('R', t, z, { shutters: false, height: 7 }); }
    a.window('L', 0.17, 4, { shutters: false, height: 6 }); a.window('L', 0.83, 4, { shutters: false, height: 6 });
    // a string course between the floors
    for (const z of [15, 28, 41]) { a.quadL(0, 1, z, z + 1.3, PAL.stoneShade); a.quadR(0, 1, z, z + 1.3, PAL.joint); }
    a.roof(57, 30, { o: 0.1, kind: 'slate', ridgeK: 0.55, seed: 97 });
    a.chimney(0.6, 0.5, 77, 10); a.chimney(1.45, 1.4, 73, 10);
    const top = P(1, 1, 87);
    a.line(top, [top[0], top[1] - 14], PAL.iron, 1.2);
    a.poly([[top[0], top[1] - 14], [top[0] + 8, top[1] - 11], [top[0], top[1] - 8]], PAL.gold);
    pictures.manor = a;
  }

  // ---------- the prison: thick stone, barred windows, an iron-bound door, stone slabs on the roof ----------
  {
    const a = new Art(2, 2, 0.28);
    a.shadow(0.9);
    a.stoneWalls(0, 24, { course: 4.8, seed: 99 });
    a.door('L', 0.5, 0, 0.14, 12);
    const bars = (face, t, z) => { a.window(face, t, z, { shutters: false, width: 0.12, height: 6 }); const F = (tt, zz) => a[face](tt, zz); for (const dt of [-0.03, 0, 0.03]) a.line(F(t + dt, z), F(t + dt, z + 6), PAL.iron, 1); };
    bars('L', 0.18, 12); bars('L', 0.82, 12); bars('R', 0.3, 12); bars('R', 0.7, 12);
    const d = a.L(0.5, 0);
    a.line([d[0] - 3, d[1] - 4], [d[0] + 3, d[1] - 1], PAL.iron, 1.4); a.line([d[0] - 3, d[1] - 9], [d[0] + 3, d[1] - 6], PAL.iron, 1.4);
    a.roof(24, 14, { kind: 'lauze', seed: 100 });
    // the stocks before the door
    const s = a.spot(0.6, 1.95);
    a.poly([[s[0] - 9, s[1] - 6], [s[0] + 9, s[1] - 2], [s[0] + 9, s[1] + 1], [s[0] - 9, s[1] - 3]], PAL.woodLight);
    a.line([s[0] - 8, s[1] - 3], [s[0] - 8, s[1] + 5], PAL.timberDark, 1.5); a.line([s[0] + 8, s[1] + 1], [s[0] + 8, s[1] + 8], PAL.timberDark, 1.5);
    pictures.prison = a;
  }


}
