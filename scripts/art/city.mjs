// The town's buildings (V3): the furrier, the paper mill and its water wheel, the notables' hôtel,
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

  // ---------- the hôtel of the notables: three floors of dressed stone (a floor less since 02/12, Axel), tall slate roof, two chimneys, a gilded vane ----------
  {
    const a = new Art(2, 2, 0.16);
    a.shadow(1);
    a.stoneWalls(0, 44, { course: 5.5, seed: 96 });
    a.quadL(0, 1, 0, 3, PAL.stoneShade); a.quadR(0, 1, 0, 3, PAL.joint);
    a.door('L', 0.5, 0, 0.16, 14, true);
    for (const z of [17, 30]) { for (const t of [0.17, 0.5, 0.83]) a.window('L', t, z, { shutters: false, height: 7 }); for (const t of [0.25, 0.75]) a.window('R', t, z, { shutters: false, height: 7 }); }
    a.window('L', 0.17, 4, { shutters: false, height: 6 }); a.window('L', 0.83, 4, { shutters: false, height: 6 });
    // a string course between the floors
    for (const z of [15, 28]) { a.quadL(0, 1, z, z + 1.3, PAL.stoneShade); a.quadR(0, 1, z, z + 1.3, PAL.joint); }
    a.roof(44, 30, { o: 0.1, kind: 'slate', ridgeK: 0.55, seed: 97 });
    a.chimney(0.6, 0.5, 64, 10); a.chimney(1.45, 1.4, 60, 10);
    const top = P(1, 1, 74);
    a.line(top, [top[0], top[1] - 14], PAL.iron, 1.2);
    a.poly([[top[0], top[1] - 14], [top[0] + 8, top[1] - 11], [top[0], top[1] - 8]], PAL.gold);
    pictures.manor = a;
  }

  // ---------- the great storehouse (Axel, 02/12): a ground floor of stone with two cart doors, a timber loft with its
  // loft doors, a tall roof of tiles; the hoist beam out of the gable, a crate on its rope; bales, barrels and crates along the side ----------
  {
    const a = new Art(2, 2, 0.12);
    a.shadow(1);
    a.stoneWalls(0, 16, { course: 4, seed: 98 });
    a.quadL(0, 1, 16, 17.5, PAL.timberDark); a.quadR(0, 1, 16, 17.5, PAL.timberDark);
    a.plankWalls(17.5, 32, { boards: 20 });
    for (const t of [0.15, 0.35, 0.65, 0.85]) a.quadL(t - 0.02, t + 0.02, 23, 27, PAL.doorDark);
    a.gableRoof(32, 26, { o: 0.1, kind: 'tiles', wall: PAL.wood, seed: 99 });
    // two cart doors in the gable end, under a stone arch's lintel
    for (const [t0, t1] of [[0.1, 0.45], [0.55, 0.9]]) {
      a.quadR(t0, t1, 0, 13, PAL.door);
      a.line(a.R((t0 + t1) / 2, 0), a.R((t0 + t1) / 2, 13), PAL.doorDark, 1);
      a.line(a.R(t0, 2), a.R(t1, 11), PAL.doorDark, 0.9);
      a.quadR(t0 - 0.02, t1 + 0.02, 13, 15, PAL.stoneShade);
    }
    // the loft door and the hoist
    a.quadR(0.4, 0.6, 21, 30, PAL.doorDark);
    a.quadR(0.42, 0.58, 36, 44, PAL.doorDark);
    const beam = P(a.w - a.i, a.h / 2, 48), tip = P(a.w - a.i + 0.45, a.h / 2, 48);
    a.line(beam, tip, PAL.timberDark, 2.4);
    a.line(tip, P(a.w - a.i + 0.45, a.h / 2, 24), '#5a4a32', 0.8);
    a.crate(a.w - a.i + 0.45, a.h / 2, 3.6, 17);
    // goods along the long side
    a.crate(0.4, 1.95, 4.5); a.crate(0.7, 1.95, 4.5); a.crate(0.55, 1.95, 4, 9);
    a.barrel(1.05, 1.97); a.barrel(1.3, 1.97); a.barrel(1.18, 1.9);
    a.sack(1.6, 1.97); a.sack(1.75, 1.9); a.sack(1.88, 1.97);
    pictures.warehouse = a;
  }



}
