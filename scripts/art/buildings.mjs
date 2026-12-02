// Draws the buildings as isometric SVG pictures (src/render/art/<name>.svg) and their chimneys' tops
// in src/render/art/points.json (for the smoke). A variant is <type>-<variant>.svg (see textures.ts):
// "b" for the second look of a home (door and yard on the other side, the light unchanged),
// "bell" for the chapel once its bell is cast, "glass" for the church with its stained glass, "spire" with its tall stone spire, "winter" for the pasture.
// Usage (in site/): node scripts/art/buildings.mjs — then look at them: node scripts/gallery-shot.mjs <out.png>
import { cityPictures } from './city.mjs';
import { fortPictures } from './fort.mjs';
import { storyPictures } from './story.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { Art, P, PAL, lerp } from './lib.mjs';

const pictures = {};

// ---------- homes ----------

// the hut: low daub walls, a thick thatched roof, logs for the fire
const hut = (mirror) => {
  const a = new Art(2, 2, 0.26);
  a.mirror = mirror;
  a.shadow(0.85);
  a.daubWalls(0, 17, { posts: [0, 0.5, 1], seed: mirror ? 13 : 11 });
  a.door('L', 0.5, 0, 0.16, 11);
  a.window('R', 0.5, 6, { width: 0.12, height: 5 });
  a.roof(17, 21, { o: 0.1, kind: 'thatch', ridgeK: 0.85, seed: mirror ? 14 : 12 });
  a.chimney(1.25, 0.85, 29, 7);
  a.logs(1.9, 1.15);
  return a;
};
pictures.hut = hut(false);
pictures['hut-b'] = hut(true);

// the house (artisans): stone footing, two timbered floors, a roof of clay tiles
const house = (mirror) => {
  const a = new Art(2, 2, 0.2);
  a.mirror = mirror;
  a.shadow(0.95);
  a.stoneWalls(0, 4, { course: 4, seed: 21 });
  a.daubWalls(4, 16, { posts: [0, 0.33, 0.66, 1], seed: mirror ? 25 : 22 });
  a.quadL(0, 1, 16, 18, PAL.timber); a.quadR(0, 1, 16, 18, PAL.timberDark);
  a.daubWalls(18, 30, { posts: [0, 0.25, 0.5, 0.75, 1], seed: mirror ? 26 : 23 });
  a.door('L', 0.5, 4, 0.14, 11);
  a.window('R', 0.3, 8); a.window('R', 0.7, 8);
  a.window('L', 0.2, 22); a.window('L', 0.8, 22); a.window('R', 0.5, 22);
  a.roof(30, 22, { o: 0.12, kind: 'tiles', ridgeK: 0.8, seed: mirror ? 27 : 24 });
  a.chimney(1.5, 0.75, 42, 10);
  a.barrel(1.92, 1.25);
  return a;
};
pictures.house = house(false);
pictures['house-b'] = house(true);

// the burghers' stone house: two floors of dressed stone, a string course, shuttered windows, a tiled roof
const townhouse = (mirror) => {
  const a = new Art(2, 2, 0.2);
  a.mirror = mirror;
  a.shadow(1);
  a.stoneWalls(0, 32, { course: 5.3, seed: mirror ? 83 : 81 });
  a.quadL(0, 1, 15.5, 17.5, PAL.stoneShade); a.quadR(0, 1, 15.5, 17.5, PAL.joint);
  a.door('L', 0.5, 0, 0.14, 12, true);
  a.window('L', 0.18, 5, { shutters: false }); a.window('L', 0.82, 5, { shutters: false });
  a.window('R', 0.3, 6); a.window('R', 0.7, 6);
  a.window('L', 0.2, 21); a.window('L', 0.5, 21); a.window('L', 0.8, 21);
  a.window('R', 0.3, 21); a.window('R', 0.7, 21);
  a.roof(32, 22, { o: 0.1, kind: 'tiles', ridgeK: 0.8, seed: mirror ? 84 : 82 });
  a.chimney(1.5, 0.7, 44, 11);
  a.barrel(1.92, 1.3);
  return a;
};
pictures.townhouse = townhouse(false);
pictures['townhouse-b'] = townhouse(true);

// ---------- faith ----------

// the chapel: fieldstone, an arched door, narrow windows, a wooden bell-cote (its bell once cast)
const chapel = (bell) => {
  const a = new Art(3, 3, 0.4);
  a.shadow(0.85);
  a.stoneWalls(0, 26, { course: 5.2, seed: 31 });
  a.door('L', 0.5, 0, 0.12, 15, true);
  for (const t of [0.25, 0.5, 0.75]) a.quadR(t - 0.025, t + 0.025, 9, 19, PAL.glass);
  for (const t of [0.2, 0.8]) a.quadL(t - 0.025, t + 0.025, 9, 19, PAL.glass);
  const r = a.roof(26, 24, { o: 0.12, kind: 'slate', ridgeK: 0.75, seed: 32 });
  // the bell-cote astride the ridge (at x 1.7, the ridge 50 px up): a little wooden turret seen on its two faces,
  // an arched opening in each, the bell hung in the front one, a pyramid of slate and the cross
  const bx = 1.7, by = 1.5, s = 0.25, z0 = 45, z1 = 70;
  const BL = (t, z) => P(bx - s + 2 * s * t, by + s, z), BR = (t, z) => P(bx + s, by + s - 2 * s * t, z);
  a.poly([BL(0, z0), BL(1, z0), BL(1, z1), BL(0, z1)], PAL.woodLight);
  a.poly([BR(0, z0), BR(1, z0), BR(1, z1), BR(0, z1)], PAL.wood);
  for (const F of [BL, BR]) {
    const head = Array.from({ length: 9 }, (_, k) => { const t = Math.PI * k / 8; return F(0.5 + 0.3 * Math.cos(t), 63 + 4 * Math.sin(t)); });
    a.poly([F(0.8, 49), ...head, F(0.2, 49)], '#3a2a1a');
  }
  a.line(BL(0, z0), BL(0, z1), PAL.timberDark, 1.2); a.line(BL(1, z0), BL(1, z1), PAL.timberDark, 1.5); a.line(BR(1, z0), BR(1, z1), PAL.timberDark, 1.2);
  a.line(BL(0, z1), BL(1, z1), PAL.timberDark, 1.2); a.line(BR(0, z1), BR(1, z1), PAL.timberDark, 1.2);
  if (bell) {
    // the bell in the front opening: its yoke, a narrow crown flaring to a wide lip, the clapper under it
    const c = BR(0.5, 56), S = (dx, dy) => [c[0] + dx, c[1] + dy];
    a.line(BR(0.24, 63), BR(0.76, 63), PAL.timberDark, 1.8);
    a.poly([S(-2, -6.5), S(2, -6.5), S(2.7, -3.5), S(3, -0.5), S(4.3, 2.5), S(-4.3, 2.5), S(-3, -0.5), S(-2.7, -3.5)], PAL.gold, ' stroke="#8a6a10" stroke-width="0.7"');
    a.poly([S(-1.3, -6), S(-0.3, -6), S(-1, 1.6), S(-2.6, 1.6)], '#ecd27a', ' fill-opacity="0.8"');
    a.ellipse(S(0, 2.5), 4.3, 1, '#a8841a');
    a.circle(S(0, 4), 1.3, '#5a4a20');
  }
  const so = 0.05, apex = P(bx, by, z1 + 18);
  const sD = P(bx - s - so, by + s + so, z1), sC = P(bx + s + so, by + s + so, z1), sB = P(bx + s + so, by - s - so, z1);
  a.poly([sD, sC, apex], PAL.slate);
  a.poly([sC, sB, apex], PAL.slateShade);
  a.line(sD, sC, PAL.slateLine, 1); a.line(sC, sB, PAL.slateLine, 1);
  a.line(apex, [apex[0], apex[1] - 10], '#4a3a20', 1.8);
  a.line([apex[0] - 3, apex[1] - 7], [apex[0] + 3, apex[1] - 7], '#4a3a20', 1.8);
  return a;
};
pictures.chapel = chapel(false);
pictures['chapel-bell'] = chapel(true);

// the stone church: buttressed walls, tall windows (stained glass once bought), a bell tower with a spire
// spire: Mahaut's tall spire of stone (the story's event), instead of the little slate one
const church = (glass, spire = false) => {
  const a = new Art(3, 3, 0.25);
  a.shadow(1);
  /** the two faces seen of a box from (x0, y0) to (x1, y1): L along its long side (y = y1), R its end (x = x1) */
  const box = (x0, x1, y0, y1) => ({ L: (t, z) => P(x0 + t * (x1 - x0), y1, z), R: (t, z) => P(x1, y1 - t * (y1 - y0), z) });
  const quad = (F, t0, t1, z0, z1, fill, extra) => a.poly([F(t0, z0), F(t1, z0), F(t1, z1), F(t0, z1)], fill, extra);
  const courses = (F, z0, z1, step) => { for (let z = z0 + step; z < z1; z += step) a.line(F(0, z), F(1, z), PAL.joint, 0.5, ' stroke-opacity="0.45"'); };
  /** a tall window or a door with a round head, on a face */
  const arched = (F, t, w, z0, z1, fill) => {
    const head = Array.from({ length: 9 }, (_, k) => { const th = Math.PI * k / 8; return F(t + w * Math.cos(th), z1 - w * 26 + w * 26 * Math.sin(th)); });
    a.poly([F(t + w, z0), ...head, F(t - w, z0)], fill);
  };
  const STAINED = ['#b8323a', '#2f5fa8', '#d8a72a', '#2f8a5a'];

  // the nave: long, its windows between pilasters, a gabled roof of tiles running back from the front
  const nx0 = 0.2, nx1 = 2.15, ny0 = 0.75, ny1 = 2.25, wall = 30, rh = 24, o = 0.1, ym = (ny0 + ny1) / 2;
  const N = box(nx0, nx1, ny0, ny1);
  quad(N.L, 0, 1, 0, wall, PAL.stoneLight); quad(N.R, 0, 1, 0, wall, PAL.stone);
  courses(N.L, 0, wall, 5.5); courses(N.R, 0, wall, 5.5);
  for (const t of [0, 0.25, 0.5, 0.75, 1]) quad(N.L, t - 0.012, t + 0.012, 0, wall - 2, PAL.stoneShade);
  quad(N.L, 0, 1, wall - 3, wall, PAL.stoneShade);
  for (const t of [0.125, 0.375, 0.625, 0.875]) {
    if (glass) {
      // three colours of glass, lead between them
      arched(N.L, t, 0.04, 9, 24, '#2a2622');
      quad(N.L, t - 0.033, t - 0.011, 10, 22, '#b8323a'); quad(N.L, t - 0.011, t + 0.011, 10, 22, '#2f5fa8'); quad(N.L, t + 0.011, t + 0.033, 10, 22, '#d8a72a');
      quad(N.L, t - 0.033, t + 0.033, 15.5, 16.3, '#2a2622');
    } else arched(N.L, t, 0.04, 9, 24, PAL.glass);
  }
  const A = P(nx0 - o, ny0 - o, wall - 1.5), B = P(nx1 + o, ny0 - o, wall - 1.5), C = P(nx1 + o, ny1 + o, wall - 1.5), D = P(nx0 - o, ny1 + o, wall - 1.5);
  const R1 = P(nx0 - o, ym, wall + rh), R2 = P(nx1 + o, ym, wall + rh);
  a.poly([A, B, R2, R1], PAL.tileShade);
  a.poly([N.R(0, wall), N.R(1, wall), P(nx1, ym, wall + rh)], PAL.stone);
  a.poly([D, C, R2, R1], PAL.tile);
  for (const t of [0.2, 0.4, 0.6, 0.8]) a.line(lerp(D, R1, t), lerp(C, R2, t), PAL.tileLine, 0.8, ' stroke-opacity="0.6"');
  a.joints((t, u) => lerp(lerp(D, C, t), lerp(R1, R2, t), u), 0.05, PAL.tileLine);
  a.line(D, C, PAL.tileLine, 1.3); a.line(C, R2, PAL.tileLine, 1.6); a.line(R2, B, PAL.tileLine, 1.6); a.line(R1, R2, PAL.tileLine, 2);

  if (spire) {
    // Mahaut's spire, at the back of the nave: a little lantern of stone on the ridge, open on each face,
    // then a slender spire of dressed stone in courses, crockets up its edges, a pinnacle at each corner, a gilded cross
    const bx0 = 0.42, bx1 = 0.92, by0 = ym - 0.25, by1 = ym + 0.25, zb = wall + rh - 7, zt = zb + 19;
    const S = box(bx0, bx1, by0, by1);
    quad(S.L, 0, 1, zb, zt, PAL.stoneLight); quad(S.R, 0, 1, zb, zt, PAL.stone);
    courses(S.L, zb, zt, 5); courses(S.R, zb, zt, 5);
    for (const F of [S.L, S.R]) arched(F, 0.5, 0.13, zb + 6, zt - 3, '#2a2622');
    quad(S.L, -0.04, 1.04, zt, zt + 2.5, PAL.stoneShade); quad(S.R, -0.04, 1.04, zt, zt + 2.5, PAL.joint);
    const e = 0.04, zs = zt + 2.5, tip = P((bx0 + bx1) / 2, ym, zs + 66);
    const pD = P(bx0 - e, by1 + e, zs), pC = P(bx1 + e, by1 + e, zs), pB = P(bx1 + e, by0 - e, zs);
    a.poly([pD, pC, tip], PAL.stoneLight);
    a.poly([pC, pB, tip], PAL.stone);
    for (let k = 1; k < 10; k++) { a.line(lerp(pD, tip, k / 10), lerp(pC, tip, k / 10), PAL.joint, 0.55, ' stroke-opacity="0.55"'); a.line(lerp(pC, tip, k / 10), lerp(pB, tip, k / 10), PAL.joint, 0.55, ' stroke-opacity="0.55"'); }
    a.line(pD, tip, PAL.joint, 0.7); a.line(pC, tip, PAL.joint, 0.9); a.line(pB, tip, PAL.joint, 0.7);
    for (let k = 1; k < 9; k++) for (const q of [pD, pC, pB]) { const c = lerp(q, tip, k / 10); a.ellipse([c[0] + (q === pD ? -1.2 : q === pB ? 1.2 : 0), c[1]], 1.3, 0.9, PAL.stoneLight, ` stroke="${PAL.joint}" stroke-width="0.4"`); }
    for (const [x, y] of [pD, pC, pB]) a.poly([[x - 2.2, y + 1], [x + 2.2, y + 1], [x, y - 12]], PAL.stoneLight, ` stroke="${PAL.joint}" stroke-width="0.6"`);
    a.circle([tip[0], tip[1] - 1.5], 1.8, PAL.gold);
    a.line([tip[0], tip[1] - 2.5], [tip[0], tip[1] - 12], PAL.gold, 1.4);
    a.line([tip[0] - 3.2, tip[1] - 9], [tip[0] + 3.2, tip[1] - 9], PAL.gold, 1.4);
  }

  // the bell tower in the middle of the front: a great rose window, a clock, the belfry, an onion dome and its cross
  const tx0 = nx1, tx1 = 2.72, ty0 = 1.1, ty1 = 1.9, top = 104;
  const T = box(tx0, tx1, ty0, ty1);
  quad(T.L, 0, 1, 0, top, PAL.stoneLight); quad(T.R, 0, 1, 0, top, PAL.stone);
  courses(T.L, 0, top, 6); courses(T.R, 0, top, 6);
  for (const z of [36, 72]) { quad(T.L, 0, 1, z, z + 2.5, PAL.stoneShade); quad(T.R, 0, 1, z, z + 2.5, PAL.joint); }
  // the rose window: a stone ring, twelve panes of coloured glass (dark glass before), the lead, a golden heart
  const zc = 52, rt = 0.4, rz = 12;
  const rim = (k, s = 1) => { const th = (Math.PI * 2 * k) / 12; return T.R(0.5 + rt * s * Math.cos(th), zc + rz * s * Math.sin(th)); };
  a.poly(Array.from({ length: 24 }, (_, k) => rim(k / 2, 1.18)), PAL.stoneShade);
  for (let k = 0; k < 12; k++) a.poly([T.R(0.5, zc), rim(k), rim(k + 1)], glass ? STAINED[k % 4] : PAL.glass);
  for (let k = 0; k < 12; k++) a.line(T.R(0.5, zc), rim(k), '#2a2622', 0.7);
  a.poly(Array.from({ length: 12 }, (_, k) => rim(k, 0.55)), 'none', ' stroke="#2a2622" stroke-width="0.7"');
  a.poly(Array.from({ length: 12 }, (_, k) => rim(k, 0.25)), glass ? PAL.gold : PAL.stoneShade, ' stroke="#2a2622" stroke-width="0.6"');
  // the clock above it
  const clock = (k, s = 1) => { const th = (Math.PI * 2 * k) / 16; return T.R(0.5 + 0.17 * s * Math.cos(th), 80 + 5.5 * s * Math.sin(th)); };
  a.poly(Array.from({ length: 16 }, (_, k) => clock(k)), '#f3efe2', ` stroke="${PAL.gold}" stroke-width="1"`);
  a.line(T.R(0.5, 80), T.R(0.5, 84), '#2a2622', 0.9); a.line(T.R(0.5, 80), T.R(0.58, 80), '#2a2622', 0.9);
  // the belfry: an arched opening on each face
  for (const F of [T.L, T.R]) arched(F, 0.5, 0.12, 88, 100, '#2a2622');
  // the cornice, a plain spire of slate (its two faces seen), the golden ball and the cross
  quad(T.L, -0.03, 1.03, top, top + 3, PAL.stoneShade); quad(T.R, -0.03, 1.03, top, top + 3, PAL.joint);
  const so = 0.05, sz = top + 3, apex = P((tx0 + tx1) / 2, (ty0 + ty1) / 2, sz + 38);
  const sD = P(tx0 - so, ty1 + so, sz), sC = P(tx1 + so, ty1 + so, sz), sB = P(tx1 + so, ty0 - so, sz);
  a.poly([sD, sC, apex], '#7d8894');
  a.poly([sC, sB, apex], '#5f6a76');
  a.line(sD, sC, '#4d5660', 1); a.line(sC, sB, '#4d5660', 1); a.line(sC, apex, '#4d5660', 0.8);
  a.circle([apex[0], apex[1] - 1.5], 2.2, PAL.gold);
  a.line([apex[0], apex[1] - 3], [apex[0], apex[1] - 14], '#4a3a20', 1.8);
  a.line([apex[0] - 4, apex[1] - 10], [apex[0] + 4, apex[1] - 10], '#4a3a20', 1.8);

  // the porch before the door: two posts of stone, a little gabled roof of tiles
  const px0 = tx1, px1 = 2.95, py0 = 1.25, py1 = 1.75, pz = 15;
  const Q = box(px0, px1, py0, py1);
  arched(T.R, 0.5, 0.17, 0, 13, PAL.door);
  quad(Q.L, 0.75, 1, 0, pz, PAL.stoneLight); quad(Q.R, 0, 0.12, 0, pz, PAL.stone); quad(Q.R, 0.88, 1, 0, pz, PAL.stone);
  const pm = (py0 + py1) / 2;
  a.poly([P(px0, py1 + 0.06, pz), P(px1 + 0.05, py1 + 0.06, pz), P(px1 + 0.05, pm, pz + 9), P(px0, pm, pz + 9)], PAL.tile);
  a.poly([Q.R(0, pz), Q.R(1, pz), P(px1, pm, pz + 9)], PAL.stoneLight);
  a.line(P(px1 + 0.05, py1 + 0.06, pz), P(px1 + 0.05, pm, pz + 9), PAL.tileLine, 1.4);
  a.line(P(px1 + 0.05, pm, pz + 9), P(px1 + 0.05, py0 - 0.06, pz), PAL.tileLine, 1.4);
  if (glass) a.poly(Array.from({ length: 10 }, (_, k) => { const th = (Math.PI * 2 * k) / 10; return Q.R(0.5 + 0.12 * Math.cos(th), pz + 3.5 + 2.2 * Math.sin(th)); }), PAL.gold);
  return a;
};
pictures.church = church(false);
pictures['church-glass'] = church(true);
pictures['church-spire'] = church(false, true);
pictures['church-glass-spire'] = church(true, true);

// the well: a round curb of stone, two posts, a little tiled roof, the bucket on its rope
{
  const a = new Art(1, 1, 0.15);
  const c = P(0.5, 0.5);
  a.ellipse([c[0], c[1] + 2], 15, 7, '#000000', ' fill-opacity="0.14"');
  const ring = (z, rx, ry, k) => Array.from({ length: k + 1 }, (_, j) => { const t = Math.PI * j / k; return [c[0] - rx * Math.cos(t), c[1] + ry * Math.sin(t) - z]; });
  a.poly([...ring(0, 12, 6, 12), ...ring(9, 12, 6, 12).reverse()], PAL.stone);
  a.poly([...ring(0, 12, 6, 12).slice(0, 7), ...ring(9, 12, 6, 12).slice(0, 7).reverse()], PAL.stoneLight);
  for (const z of [3, 6]) { const r = ring(z, 12, 6, 12); for (let j = 0; j < r.length - 1; j++) a.line(r[j], r[j + 1], PAL.joint, 0.5, ' stroke-opacity="0.6"'); }
  a.ellipse([c[0], c[1] - 9], 12, 6, PAL.stoneLight, ` stroke="${PAL.stoneShade}" stroke-width="0.8"`);
  a.ellipse([c[0], c[1] - 9], 8.5, 4, '#2c4a66');
  for (const dx of [-10, 10]) a.line([c[0] + dx, c[1] - 8], [c[0] + dx, c[1] - 30], PAL.timber, 2);
  a.line([c[0] - 11, c[1] - 25], [c[0] + 11, c[1] - 25], PAL.timberDark, 1.6);
  a.poly([[c[0] - 15, c[1] - 28], [c[0], c[1] - 38], [c[0] + 15, c[1] - 28], [c[0], c[1] - 31]], PAL.tile);
  a.poly([[c[0], c[1] - 31], [c[0] + 15, c[1] - 28], [c[0], c[1] - 38]], PAL.tileShade);
  a.line([c[0] + 2, c[1] - 25], [c[0] + 2, c[1] - 15], '#5a4a32', 0.8);
  a.poly([[c[0] - 0.5, c[1] - 15], [c[0] + 4.5, c[1] - 15], [c[0] + 4, c[1] - 11], [c[0], c[1] - 11]], PAL.wood);
  pictures.well = a;
}

// ---------- work ----------

// Each trade its own house: the walls (daub, stone, planks, logs), the roof (thatch, tiles, slate, shingles, stone slabs,
// hipped or gabled) and what stands outside tell the trade from afar.

/** Lines across a gable (log courses, boards): horizontal (`step` apart) or upright (`boards` of them). */
const gableLines = (a, z, rh, { step = 0, boards = 0, colour = PAL.timberDark } = {}) => {
  const top = (t) => z + rh * (1 - Math.abs(2 * t - 1));
  if (step) for (let zz = z + step; zz < z + rh - 1; zz += step) { const d = (zz - z) / rh / 2; a.line(a.R(d, zz), a.R(1 - d, zz), colour, 0.8, ' stroke-opacity="0.7"'); }
  for (let k = 1; k < boards; k++) { const t = k / boards; a.line(a.R(t, z), a.R(t, top(t)), colour, 0.6, ' stroke-opacity="0.6"'); }
};

// the woodcutter: a log cabin under shingles, a long woodpile, the sawhorse and the chopping block
{
  const a = new Art(2, 2, 0.32);
  a.shadow(0.8);
  a.logWalls(0, 14, { log: 3.5 });
  a.door('L', 0.3, 0, 0.18, 10);
  a.window('L', 0.75, 5, { width: 0.1, height: 4, shutters: false });
  a.gableRoof(14, 17, { o: 0.12, kind: 'shingle', wall: PAL.logShade, seed: 51 });
  gableLines(a, 14, 17, { step: 3.5 });
  a.chimney(0.85, 1.0, 29, 6);
  for (const ix of [1.0, 1.3, 1.6]) a.logs(ix, 1.95);
  a.sawhorse(1.92, 1.15);
  a.stump(1.9, 0.55);
  pictures.woodcutter = a;
}

// the hunter: a low plank lodge under a gabled thatch, a stag's antlers on the gable, hides on frames, meat smoking
{
  const a = new Art(2, 2, 0.36);
  a.shadow(0.75);
  a.plankWalls(0, 14, { boards: 10 });
  a.door('L', 0.45, 0, 0.18, 10.5);
  const r = a.gableRoof(14, 15, { o: 0.1, kind: 'thatch', wall: PAL.wood, seed: 53 });
  gableLines(a, 14, 15, { boards: 6 });
  // the antlers, large and pale on the dark gable
  const ant = lerp(a.R(0.5, 14), r.apex, 0.35);
  a.antlers(ant);
  a.antlers([ant[0], ant[1] - 0.6]);
  a.hides(1.94, 0.5); a.hides(1.94, 1.2);
  // the smoking rack: two posts, a bar, strips of meat
  const p = a.spot(1.0, 1.95), q = a.spot(1.5, 1.95);
  a.line(p, [p[0], p[1] - 12], PAL.timberDark, 1.2); a.line(q, [q[0], q[1] - 12], PAL.timberDark, 1.2);
  a.line([p[0], p[1] - 11], [q[0], q[1] - 11], PAL.timberDark, 1.1);
  for (let k = 1; k < 6; k++) { const m = lerp([p[0], p[1] - 11], [q[0], q[1] - 11], k / 6); a.line(m, [m[0], m[1] + 5], k % 2 ? '#8a3a2a' : '#a34a32', 1.6); }
  a.ellipse(lerp(p, q, 0.5), 7, 2.4, '#4a4038', ' fill-opacity="0.7"');
  a.ellipse(lerp(p, q, 0.5), 2.4, 1, '#e07a2a');
  pictures.hunter = a;
}

// the workshop (tools): a stone footing, daub and timber, a roof of shingles; the bench, the grindstone, tools on the wall
{
  const a = new Art(2, 2, 0.3);
  a.shadow(0.85);
  a.stoneWalls(0, 5, { course: 5, seed: 54 });
  a.daubWalls(5, 16, { posts: [0, 0.33, 0.66, 1], seed: 55 });
  // a wide open door, dark inside, the tools hung on the wall beside it
  a.quadL(0.22, 0.5, 0, 11, '#3b2f25');
  a.line(a.L(0.22, 0), a.L(0.22, 11.5), PAL.timber, 1.6); a.line(a.L(0.5, 0), a.L(0.5, 11.5), PAL.timber, 1.6);
  a.line(a.L(0.2, 11.5), a.L(0.52, 11.5), PAL.timber, 2);
  const saw = a.L(0.66, 11), axe = a.L(0.8, 11);
  a.poly([[saw[0] - 1, saw[1]], [saw[0] + 5, saw[1] + 3], [saw[0] + 5, saw[1] + 5.5], [saw[0] - 1, saw[1] + 2.5]], '#9aa2ab');
  a.line(axe, [axe[0], axe[1] + 7], PAL.timberDark, 1.2);
  a.poly([[axe[0] - 0.5, axe[1] + 1], [axe[0] + 3.5, axe[1] + 0.5], [axe[0] + 3.5, axe[1] + 4], [axe[0] - 0.5, axe[1] + 3]], '#7a8088');
  a.roof(16, 17, { o: 0.1, kind: 'shingle', ridgeK: 0.85, seed: 56 });
  a.chimney(1.2, 0.85, 27, 6);
  // the hanging sign: a hammer
  const s = a.R(0.15, 13);
  a.line(s, [s[0] + 7, s[1] - 3.5], PAL.iron, 1);
  a.poly([[s[0] + 4, s[1] - 2], [s[0] + 9, s[1] - 4.5], [s[0] + 9, s[1] + 2.5], [s[0] + 4, s[1] + 5]], PAL.woodLight, ` stroke="${PAL.timberDark}" stroke-width="0.6"`);
  a.line([s[0] + 6.5, s[1] + 3], [s[0] + 6.5, s[1] - 1], PAL.iron, 1); a.line([s[0] + 5.2, s[1] - 0.6], [s[0] + 7.8, s[1] - 1.9], PAL.iron, 1.6);
  a.bench(1.92, 1.2);
  a.grindstone(1.9, 0.55);
  a.logs(1.2, 1.95);
  pictures.workshop = a;
}

// the weaver: daub under tiles, the cloth in bright colours drying on long lines, the dye vats
{
  const a = new Art(2, 2, 0.32);
  a.shadow(0.8);
  a.daubWalls(0, 15, { posts: [0, 0.5, 1], seed: 57 });
  a.door('L', 0.3, 0, 0.16, 10);
  a.window('L', 0.72, 6, { width: 0.14, height: 5 });
  a.window('R', 0.3, 6, { width: 0.12, height: 5 });
  a.roof(15, 17, { o: 0.1, kind: 'tiles', ridgeK: 0.85, seed: 58 });
  // two drying lines along the right face, hung with cloth in the colours of the dyes
  for (const [y0, y1, colours] of [[0.35, 0.95, ['#b8323a', '#e0b032']], [1.05, 1.65, ['#2f6fb0', '#4f8a3c']]]) {
    const p = a.spot(1.95, y0), q = a.spot(1.95, y1);
    a.line(p, [p[0], p[1] - 19], PAL.timberDark, 1.2); a.line(q, [q[0], q[1] - 19], PAL.timberDark, 1.2);
    a.line([p[0], p[1] - 18], [q[0], q[1] - 18], PAL.timberDark, 0.8);
    colours.forEach((c, k) => {
      const m0 = lerp([p[0], p[1] - 18], [q[0], q[1] - 18], 0.1 + k * 0.45), m1 = lerp([p[0], p[1] - 18], [q[0], q[1] - 18], 0.45 + k * 0.45);
      a.poly([m0, m1, [m1[0], m1[1] + 12], [m0[0], m0[1] + 12]], c, ` stroke="${PAL.timberDark}" stroke-width="0.4"`);
    });
  }
  a.tub(1.0, 1.95, '#b8323a'); a.tub(1.3, 1.95, '#2f6fb0'); a.tub(1.6, 1.95, '#e0b032');
  pictures.weaver = a;
}

// the brewery: a stone ground floor, daub above, tiles; the malt kiln behind with its pointed cap and white cowl,
// barrels stacked by the door, the ale-stake (a bush on a pole) over it
{
  const a = new Art(2, 2, 0.3);
  a.shadow(0.95);
  {
    const c = P(0.55, 1.05), H = 42;
    const ring = (z, rx, ry, k = 14) => Array.from({ length: k + 1 }, (_, j) => { const t = Math.PI * j / k; return [c[0] - rx * Math.cos(t), c[1] + ry * Math.sin(t) - z]; });
    a.poly([...ring(0, 12, 6), ...ring(H, 11, 5.5).reverse()], PAL.stone);
    a.poly([...ring(0, 12, 6).slice(0, 8), ...ring(H, 11, 5.5).slice(0, 8).reverse()], PAL.stoneLight);
    for (let z = 6; z < H; z += 6) { const r = ring(z, 12 - z / H, 6 - z / (2 * H)); for (let j = 0; j < r.length - 1; j++) a.line(r[j], r[j + 1], PAL.joint, 0.5, ' stroke-opacity="0.5"'); }
    a.ellipse([c[0], c[1] - H], 12.5, 6, PAL.tileLine);
    a.poly([[c[0] - 12.5, c[1] - H], [c[0], c[1] - H - 16], [c[0] + 12.5, c[1] - H], [c[0], c[1] - H + 6]], PAL.tile);
    a.poly([[c[0], c[1] - H + 6], [c[0] + 12.5, c[1] - H], [c[0], c[1] - H - 16]], PAL.tileShade);
    // a vent under the cap, a finial on its tip (the smoke of the kiln comes out there)
    a.poly([[c[0] - 2.5, c[1] - H + 4], [c[0] + 2.5, c[1] - H + 4], [c[0] + 2.5, c[1] - H + 1], [c[0] - 2.5, c[1] - H + 1]], '#2a1a12');
    a.line([c[0], c[1] - H - 16], [c[0], c[1] - H - 21], PAL.iron, 1.2);
    a.circle([c[0], c[1] - H - 21.5], 1.3, PAL.gold);
    a.points.chimney = { x: c[0], y: c[1] - H - 14 };
  }
  a.stoneWalls(0, 7, { course: 3.5, seed: 59 });
  a.daubWalls(7, 17, { posts: [0, 0.5, 1], seed: 60 });
  a.door('L', 0.5, 0, 0.22, 11, true);
  a.window('R', 0.5, 9, { width: 0.12, height: 4.5 });
  a.roof(17, 15, { o: 0.1, kind: 'tiles', ridgeK: 0.85, seed: 61 });
  const pole = a.L(0.5, 13);
  a.line(pole, [pole[0] - 9, pole[1] + 4], PAL.timberDark, 1.3);
  a.circle([pole[0] - 10, pole[1] + 6], 3, '#4f7a34'); a.circle([pole[0] - 8, pole[1] + 7.5], 2.4, '#3e6529');
  a.barrel(1.92, 1.6); a.barrel(1.92, 1.25); a.barrel(1.92, 0.9);
  a.barrel(1.0, 1.95); a.barrel(1.25, 1.97);
  pictures.brewery = a;
}

// the bakery: stone walls under tiles, a big domed oven against the right face, loaves on the board under the window
{
  const a = new Art(2, 2, 0.34);
  a.shadow(0.9);
  a.stoneWalls(0, 15, { course: 3.8, seed: 62 });
  a.door('L', 0.3, 0, 0.16, 11, true);
  a.window('L', 0.72, 6, { width: 0.18, height: 5, shutters: false });
  a.roof(15, 15, { o: 0.1, kind: 'tiles', ridgeK: 0.85, seed: 63 });
  a.chimney(1.15, 0.85, 25, 7);
  // the oven: a clay dome on a stone base, the fire in its mouth, a little flue on top
  const o = a.spot(1.98, 0.95);
  a.poly([[o[0] - 13, o[1] - 3], [o[0] + 13, o[1] - 3], [o[0] + 13, o[1] + 2], [o[0] - 13, o[1] + 2]], PAL.stoneShade);
  a.ellipse([o[0], o[1] - 5], 13, 10, '#c99a6a', ' stroke="#6b4318" stroke-width="0.8"');
  a.ellipse([o[0] - 3, o[1] - 9], 6, 4, '#ddb488', ' fill-opacity="0.8"');
  a.ellipse([o[0] - 4, o[1] - 1], 4, 3.4, '#2a1a12');
  a.ellipse([o[0] - 4, o[1] - 0.5], 2.6, 2, '#f2a33a'); a.ellipse([o[0] - 4, o[1]], 1.3, 1, '#ffe08a');
  a.poly([[o[0] + 3, o[1] - 13], [o[0] + 3, o[1] - 19], [o[0] + 7, o[1] - 19], [o[0] + 7, o[1] - 12]], PAL.stone);
  // the board under the window, with loaves
  const b0 = a.spot(1.1, 1.95), b1 = a.spot(1.55, 1.95);
  a.poly([[b0[0], b0[1] - 7], [b1[0], b1[1] - 7], [b1[0], b1[1] - 5.5], [b0[0], b0[1] - 5.5]], PAL.woodLight);
  for (const k of [0.15, 0.4, 0.65, 0.88]) { const m = lerp(b0, b1, k); a.ellipse([m[0], m[1] - 8.2], 3, 1.8, '#b9772f', ' stroke="#7a4a1a" stroke-width="0.5"'); }
  a.line(b0, [b0[0], b0[1] - 6], PAL.timberDark, 1); a.line(b1, [b1[0], b1[1] - 6], PAL.timberDark, 1);
  a.sack(1.9, 0.4);
  pictures.bakery = a;
}

// the storehouse: a long barn of planks on a stone footing under a gabled roof of shingles; in the gable end, the cart door,
// the loft door and the hoist beam with a crate on its rope; goods waiting along the side
{
  const a = new Art(2, 2, 0.2);
  a.shadow(1);
  a.stoneWalls(0, 4, { course: 4, seed: 72 });
  a.plankWalls(4, 22, { boards: 18 });
  for (const t of [0.2, 0.4, 0.6, 0.8]) a.quadL(t - 0.025, t + 0.025, 15, 19, PAL.doorDark);
  const r = a.gableRoof(22, 22, { o: 0.12, kind: 'shingle', wall: PAL.wood, seed: 71 });
  gableLines(a, 22, 22, { boards: 10 });
  // the cart door with its Z braces
  a.quadR(0.27, 0.73, 4, 19, PAL.door);
  a.line(a.R(0.5, 4), a.R(0.5, 19), PAL.doorDark, 1);
  for (const [t0, t1] of [[0.27, 0.5], [0.5, 0.73]]) { a.line(a.R(t0, 6), a.R(t1, 17), PAL.doorDark, 1); a.line(a.R(t0, 11.5), a.R(t1, 11.5), PAL.doorDark, 0.8); }
  a.quadR(0.24, 0.76, 19, 20.5, PAL.timberDark);
  // the loft door, the hoist beam out of the gable, a crate on its rope
  a.quadR(0.42, 0.58, 25, 33, PAL.doorDark);
  const beam = P(a.w - a.i, a.h / 2, 37), tip = P(a.w - a.i + 0.42, a.h / 2, 37);
  a.line(beam, tip, PAL.timberDark, 2.2);
  a.line(tip, P(a.w - a.i + 0.42, a.h / 2, 20), '#5a4a32', 0.8);
  a.crate(a.w - a.i + 0.42, a.h / 2, 3.6, 13);
  // crates, barrels and sacks along the long side
  a.crate(0.55, 1.93, 4.5); a.crate(0.85, 1.93, 4.5); a.crate(0.7, 1.93, 4, 9);
  a.barrel(1.2, 1.95); a.barrel(1.45, 1.95);
  a.sack(1.7, 1.95); a.sack(1.82, 1.85);
  pictures.storehouse = a;
}

// the quarry: a stepped pit in the rock, blocks waiting, a wooden crane lifting one
{
  const a = new Art(2, 2, 0.2);
  a.ground('#a3977f');
  a.ground('#8d826d', 0.32);
  a.ground('#7a705d', 0.55);
  a.poly([P(0.32, 1.68), P(1.68, 1.68), P(1.68, 0.32), P(1.68, 0.4), P(0.4, 1.68)], '#b4a88f');
  a.rock(0.35, 0.4, 7); a.rock(1.65, 0.3, 6); a.rock(0.3, 1.55, 5);
  a.block(1.55, 1.75, 5); a.block(1.75, 1.5, 4.5); a.block(1.3, 1.85, 4);
  // shear-legs crane: two legs, a boom, a rope and a block in the air
  const top = P(0.75, 0.75, 46), end = P(1.25, 1.2, 36), hang = P(1.25, 1.2, 14);
  a.line(P(0.45, 1.05), top, PAL.timber, 2.2); a.line(P(1.05, 0.45), top, PAL.timberDark, 2.2);
  a.line(top, end, PAL.timber, 2);
  a.line(end, [hang[0], hang[1] - 4], '#5a4a32', 0.8);
  a.poly([[hang[0] - 4, hang[1] - 4], [hang[0], hang[1] - 6], [hang[0] + 4, hang[1] - 4], [hang[0], hang[1] - 2]], PAL.stoneLight);
  a.poly([[hang[0] - 4, hang[1] - 4], [hang[0], hang[1] - 2], [hang[0], hang[1] + 2], [hang[0] - 4, hang[1]]], PAL.stone);
  a.poly([[hang[0] + 4, hang[1] - 4], [hang[0], hang[1] - 2], [hang[0], hang[1] + 2], [hang[0] + 4, hang[1]]], PAL.stoneShade);
  pictures.quarry = a;
}

// the mine: a gallery dug into a rock, propped with beams; rails, a cart of ore, a lantern
{
  const a = new Art(2, 2, 0.2);
  a.ground('#a3977f');
  // the rock mass at the back
  a.poly([P(0.1, 1.5), P(0.1, 0.1), P(1.5, 0.1), P(1.6, 0.3, 14), P(1.2, 0.5, 30), P(0.6, 0.6, 36), P(0.4, 1.2, 26), P(0.3, 1.6, 10)], PAL.stoneShade);
  a.poly([P(0.1, 1.5), P(0.3, 1.6, 10), P(0.4, 1.2, 26), P(0.6, 0.6, 36), P(0.9, 1.05, 20), P(0.85, 1.55, 0)], PAL.stone);
  a.poly([P(0.6, 0.6, 36), P(1.2, 0.5, 30), P(1.6, 0.3, 14), P(1.55, 0.95, 0), P(0.9, 1.05, 20)], '#a1988a');
  // the gallery mouth on the front face, its timber frame
  const g = (t, z) => lerp(P(0.85, 1.55, z), P(1.55, 0.95, z), t);
  a.poly([g(0.25, 0), g(0.75, 0), g(0.75, 15), g(0.25, 15)], '#1d1a18');
  a.line(g(0.22, 0), g(0.22, 17), PAL.timber, 2.4); a.line(g(0.78, 0), g(0.78, 17), PAL.timberDark, 2.4);
  a.line(g(0.18, 17), g(0.82, 17), PAL.timber, 2.6);
  // rails out of the gallery, a cart of ore, a heap of ore, a lantern on a post
  a.line(g(0.4, 0), P(1.62, 1.86), '#5a5048', 1.1); a.line(g(0.6, 0), P(1.86, 1.62), '#5a5048', 1.1);
  for (let k = 0.15; k < 1; k += 0.2) a.line(lerp(g(0.36, 0), P(1.58, 1.9), k), lerp(g(0.64, 0), P(1.9, 1.58), k), PAL.timber, 1.2);
  const cart = P(1.5, 1.5);
  a.poly([[cart[0] - 8, cart[1] - 9], [cart[0] + 8, cart[1] - 9], [cart[0] + 6, cart[1] - 2], [cart[0] - 6, cart[1] - 2]], PAL.wood);
  a.poly([[cart[0] - 7, cart[1] - 9], [cart[0] - 3, cart[1] - 13], [cart[0] + 3, cart[1] - 12], [cart[0] + 7, cart[1] - 9]], '#6f7a84');
  for (const dx of [-4, 4]) a.circle([cart[0] + dx, cart[1] - 1], 2, '#333333');
  a.rock(1.85, 1.05, 5, '#8c95a0', '#5d6670');
  const lamp = P(0.75, 1.85);
  a.line(lamp, [lamp[0], lamp[1] - 16], PAL.timberDark, 1.4);
  a.circle([lamp[0], lamp[1] - 16], 2.2, '#f2a33a');
  pictures.mine = a;
}

// the forge: a stone smithy with a wide hearth glowing, a tall chimney, the anvil and a quenching tub outside
{
  const a = new Art(2, 2, 0.3);
  a.shadow(0.85);
  a.stoneWalls(0, 16, { course: 4, seed: 91 });
  a.door('L', 0.5, 0, 0.18, 11);
  // the hearth seen through a wide opening on the right face
  a.quadR(0.25, 0.75, 0, 10, '#2a1a12');
  a.quadR(0.32, 0.68, 0, 5, '#c8601e');
  a.quadR(0.4, 0.6, 0, 3, '#f2a33a');
  a.quadR(0.22, 0.78, 10, 11.5, PAL.timberDark);
  a.roof(16, 16, { o: 0.1, kind: 'slate', ridgeK: 0.85, seed: 92 });
  a.chimney(1.3, 0.75, 27, 14);
  a.anvil(1.95, 0.6);
  a.barrel(1.92, 1.55);
  pictures.forge = a;
}

// the mill: a round tower of stone, a thatched cap, four lattice sails
{
  const a = new Art(2, 2, 0.2);
  const c = P(1, 1);
  a.ellipse([c[0], c[1] + 3], 30, 13, '#000000', ' fill-opacity="0.14"');
  const ring = (z, rx, ry, k = 14) => Array.from({ length: k + 1 }, (_, j) => { const t = Math.PI * j / k; return [c[0] - rx * Math.cos(t), c[1] + ry * Math.sin(t) - z]; });
  const H = 48;
  a.poly([...ring(0, 17, 8.5), ...ring(H, 12, 6).reverse()], PAL.stone);
  a.poly([...ring(0, 17, 8.5).slice(0, 8), ...ring(H, 12, 6).slice(0, 8).reverse()], PAL.stoneLight);
  for (let z = 6; z < H; z += 6) { const r = ring(z, 17 - (5 * z) / H, 8.5 - (2.5 * z) / H); for (let j = 0; j < r.length - 1; j++) a.line(r[j], r[j + 1], PAL.joint, 0.5, ' stroke-opacity="0.55"'); }
  a.poly([[c[0] - 3.5, c[1] + 8.4], [c[0] - 3.5, c[1] - 4], [c[0], c[1] - 6], [c[0] + 3.5, c[1] - 4], [c[0] + 3.5, c[1] + 8.4]], PAL.door);
  a.poly([[c[0] + 5, c[1] - 26], [c[0] + 8, c[1] - 26.5], [c[0] + 8, c[1] - 21.5], [c[0] + 5, c[1] - 21]], PAL.glass);
  // the cap
  a.ellipse([c[0], c[1] - H], 14, 6.5, PAL.thatchDark);
  a.poly([[c[0] - 14, c[1] - H], [c[0], c[1] - H - 20], [c[0] + 14, c[1] - H], [c[0], c[1] - H + 6.5]], PAL.thatch);
  a.poly([[c[0], c[1] - H + 6.5], [c[0] + 14, c[1] - H], [c[0], c[1] - H - 20]], PAL.thatchShade);
  // the sails: four arms from the hub, a lattice of cloth on each
  const hub = [c[0] + 6, c[1] - H - 2];
  for (const ang of [0.35, 0.35 + Math.PI / 2, 0.35 + Math.PI, 0.35 + 1.5 * Math.PI]) {
    const ux = Math.cos(ang), uy = Math.sin(ang), nx = -uy, ny = ux;
    const at = (d, s) => [hub[0] + ux * d + nx * s, hub[1] + uy * d + ny * s];
    a.line(hub, at(36, 0), PAL.timberDark, 1.8);
    a.poly([at(9, 0), at(36, 0), at(36, 7), at(9, 7)], '#f1ead6', ' fill-opacity="0.92"');
    for (let d = 9; d <= 36; d += 4.5) a.line(at(d, 0), at(d, 7), PAL.timber, 0.6);
    a.line(at(9, 3.5), at(36, 3.5), PAL.timber, 0.5);
  }
  a.circle(hub, 2.4, PAL.timberDark);
  a.sack(1.75, 1.6); a.sack(1.55, 1.8);
  pictures.mill = a;
}

// the stonecutter: a yard white with stone dust; the lodge built of big dressed blocks under a roof of stone slabs,
// wide open on its workshop; ashlar stacked in a pyramid, rough blocks waiting, a block on the banker with mallet and chisel
{
  const a = new Art(2, 2, 0.36);
  a.ground('#d3cbb9', 0.03);
  for (const [ix, iy] of [[0.2, 1.3], [0.5, 1.85], [1.9, 0.3], [1.5, 1.92], [1.95, 1.6], [0.9, 1.95]]) a.ellipse(a.spot(ix, iy), 2.2, 1, PAL.stoneShade, ' fill-opacity="0.6"');
  a.rock(0.25, 0.3, 6); a.rock(0.2, 1.7, 7);
  a.stoneWalls(0, 15, { course: 5, seed: 94 });
  // the open workshop on the left face: dark inside, a block on the banker in the opening
  a.quadL(0.3, 0.78, 0, 10.5, '#4a4238');
  a.quadL(0.27, 0.81, 10.5, 12.5, PAL.stoneShade);
  a.block(0.95 + 0.0, 1.72, 4);
  a.roof(15, 15, { o: 0.12, kind: 'lauze', ridgeK: 0.85, seed: 95 });
  // the ashlar pyramid in front of the right face
  for (const iy of [0.45, 0.8, 1.15]) a.block(1.9, iy, 5);
  for (const iy of [0.62, 0.98]) a.block(1.9, iy, 5, 9);
  a.block(1.9, 0.8, 5, 18);
  // the banker by the front corner: a trestle, a big block being dressed, the mallet and the chisel
  const b = a.spot(1.5, 1.95);
  a.line([b[0] - 7, b[1] + 1], [b[0] - 7, b[1] - 6], PAL.timberDark, 1.4); a.line([b[0] + 7, b[1] + 1], [b[0] + 7, b[1] - 6], PAL.timberDark, 1.4);
  a.poly([[b[0] - 9, b[1] - 6], [b[0] + 9, b[1] - 6], [b[0] + 9, b[1] - 8], [b[0] - 9, b[1] - 8]], PAL.woodLight);
  a.block(1.5, 1.95, 5.5, 8);
  a.line([b[0] + 6, b[1] - 12], [b[0] + 10, b[1] - 17], PAL.timberDark, 1.2);
  a.poly([[b[0] + 8, b[1] - 19], [b[0] + 12, b[1] - 17], [b[0] + 11.5, b[1] - 14.5], [b[0] + 7.5, b[1] - 16.5]], PAL.wood);
  a.line([b[0] - 4, b[1] - 15], [b[0] - 2, b[1] - 20], PAL.iron, 1.2);
  pictures.stonecutter = a;
}

// the guild hall: a stone ground floor, a richly timbered upper floor, a steep tiled roof, the guilds' sign and banner
{
  const a = new Art(2, 2, 0.2);
  a.shadow(1);
  a.stoneWalls(0, 14, { course: 4.6, seed: 97 });
  a.quadL(0, 1, 14, 16, PAL.timber); a.quadR(0, 1, 14, 16, PAL.timberDark);
  a.daubWalls(16, 30, { posts: [0, 0.2, 0.4, 0.6, 0.8, 1], seed: 98 });
  a.door('L', 0.5, 0, 0.18, 12, true);
  a.window('R', 0.3, 5, { shutters: false }); a.window('R', 0.7, 5, { shutters: false });
  for (const t of [0.3, 0.7]) a.window('L', t, 20, { width: 0.12, height: 7, shutters: false });
  for (const t of [0.3, 0.7]) a.window('R', t, 20, { width: 0.12, height: 7, shutters: false });
  const r = a.roof(30, 28, { o: 0.1, kind: 'tiles', ridgeK: 0.85, seed: 99 });
  // the sign on its bracket, by the door
  const s = a.L(0.15, 13);
  a.line(s, [s[0] - 9, s[1] + 4], PAL.iron, 1.2);
  a.poly([[s[0] - 9, s[1] + 5], [s[0] - 3, s[1] + 2], [s[0] - 3, s[1] + 8], [s[0] - 6, s[1] + 11], [s[0] - 9, s[1] + 10]], PAL.gold, ` stroke="${PAL.timberDark}" stroke-width="0.6"`);
  // the banner on the ridge
  const m = lerp(r.R1, r.R2, 0.5);
  a.line(m, [m[0], m[1] - 22], PAL.timberDark, 1.4);
  a.poly([[m[0], m[1] - 22], [m[0] + 13, m[1] - 20], [m[0] + 13, m[1] - 13], [m[0], m[1] - 15]], '#2f5fa8');
  a.poly([[m[0] + 3, m[1] - 19.5], [m[0] + 9, m[1] - 18.5], [m[0] + 9, m[1] - 16], [m[0] + 3, m[1] - 17]], PAL.gold);
  pictures.guild = a;
}

// the watchtower: four timber legs braced in X, a railed platform, a pointed roof and a pennant
{
  const a = new Art(1, 1, 0.12);
  const k = 0.12, kt = 0.24, z1 = 40;
  const base = [P(k, k), P(1 - k, k), P(1 - k, 1 - k), P(k, 1 - k)];
  const top = [P(kt, kt, z1), P(1 - kt, kt, z1), P(1 - kt, 1 - kt, z1), P(kt, 1 - kt, z1)];
  a.ellipse(P(0.5, 0.5, -1), 16, 7, '#000000', ' fill-opacity="0.14"');
  a.line(base[0], top[0], PAL.timberDark, 2.4);
  for (const [i, j] of [[3, 2], [2, 1]]) { a.line(base[i], top[j], PAL.timber, 1.2); a.line(base[j], top[i], PAL.timber, 1.2); }
  for (const i of [1, 3, 2]) a.line(base[i], top[i], i === 2 ? PAL.timber : PAL.timberDark, 2.4);
  // the platform and its railing
  a.poly([top[0], top[1], top[2], top[3]], PAL.woodLight);
  const rail = (p) => [p[0], p[1] - 7];
  a.poly([top[3], top[2], rail(top[2]), rail(top[3])], PAL.wood);
  a.poly([top[2], top[1], rail(top[1]), rail(top[2])], PAL.timber);
  // the roof on four short posts
  for (const p of top) a.line(rail(p), [p[0], p[1] - 14], PAL.timberDark, 1.2);
  const apex = P(0.5, 0.5, z1 + 30);
  const eave = top.map((p) => [p[0] + (p[0] - P(0.5, 0.5, z1)[0]) * 0.3, p[1] - 14 + (p[1] - P(0.5, 0.5, z1)[1]) * 0.3]);
  a.poly([eave[3], eave[2], apex], PAL.thatch);
  a.poly([eave[2], eave[1], apex], PAL.thatchShade);
  a.line(apex, [apex[0], apex[1] - 10], PAL.timberDark, 1.4);
  a.poly([[apex[0], apex[1] - 10], [apex[0] + 9, apex[1] - 8], [apex[0], apex[1] - 6]], '#9a2f2f');
  pictures.tower = a;
}

// the pillory and the gallows: the hard justice of the time
{
  const a = new Art(1, 1, 0.2);
  const c = P(0.5, 0.5);
  // a low wooden stage: its top, its two faces seen
  a.poly([P(0.2, 0.8, 3), P(0.8, 0.8, 3), P(0.8, 0.8), P(0.2, 0.8)], PAL.wood);
  a.poly([P(0.8, 0.8, 3), P(0.8, 0.2, 3), P(0.8, 0.2), P(0.8, 0.8)], PAL.timber);
  a.poly([P(0.2, 0.2, 3), P(0.8, 0.2, 3), P(0.8, 0.8, 3), P(0.2, 0.8, 3)], PAL.woodLight);
  a.line([c[0], c[1]], [c[0], c[1] - 24], PAL.timberDark, 3);
  a.poly([[c[0] - 10, c[1] - 22], [c[0] + 10, c[1] - 22], [c[0] + 10, c[1] - 17], [c[0] - 10, c[1] - 17]], PAL.woodLight, ` stroke="${PAL.timberDark}" stroke-width="0.8"`);
  for (const dx of [-6, 0, 6]) a.circle([c[0] + dx, c[1] - 19.5], dx ? 1.3 : 1.8, '#2a2622');
  pictures.pillory = a;
}
{
  const a = new Art(1, 1, 0.15);
  a.poly([P(0.15, 0.15), P(0.85, 0.15), P(0.85, 0.85), P(0.15, 0.85)], PAL.wood);
  const foot = P(0.35, 0.35), top = [foot[0], foot[1] - 40];
  a.line(foot, top, PAL.timberDark, 3);
  a.line([top[0] - 1, top[1] + 1], [top[0] + 20, top[1] + 9], PAL.timberDark, 2.6);
  a.line([top[0], top[1] + 12], [top[0] + 9, top[1] + 4.5], PAL.timber, 1.6);
  a.line([top[0] + 17, top[1] + 8], [top[0] + 17, top[1] + 20], '#6b5a3a', 0.9);
  a.circle([top[0] + 17, top[1] + 22], 2.2, 'none', ' stroke="#6b5a3a" stroke-width="0.9"');
  pictures.gallows = a;
}

// the pasture: a fenced meadow, a lean-to for the sheep, a trough; in winter, snow and the flock huddled
const pasture = (winter) => {
  const a = new Art(3, 3, 0.1);
  a.ground(winter ? '#e9eef1' : '#9cc65f');
  if (!winter) for (let k = 0; k < 18; k++) { const p = P(0.3 + ((k * 0.37) % 2.4), 0.3 + ((k * 0.61) % 2.4)); for (const dx of [-1.4, 0, 1.4]) a.line([p[0] + dx * 0.5, p[1]], [p[0] + dx, p[1] - 3], '#6fa03f', 0.8); }
  // the lean-to at the back corner
  const S = (ix, iy, z) => P(ix, iy, z);
  for (const [ix, iy] of [[0.35, 1.25], [1.25, 0.35]]) a.line(S(ix, iy), S(ix, iy, 13), PAL.timber, 1.8);
  a.poly([S(0.2, 0.2, 18), S(1.4, 0.2, 18), S(1.4, 0.4, 13), S(0.4, 1.4, 13), S(0.2, 1.4, 18)], winter ? '#f4f7f9' : PAL.thatch);
  a.poly([S(1.4, 0.4, 13), S(0.4, 1.4, 13), S(0.4, 1.4, 11), S(1.4, 0.4, 11)], winter ? '#d5dee6' : PAL.thatchDark);
  // the trough
  const t0 = P(2.2, 1.5), t1 = P(2.6, 1.9);
  a.poly([[t0[0], t0[1] - 4], [t1[0], t1[1] - 4], [t1[0], t1[1]], [t0[0], t0[1]]], PAL.wood);
  a.line([t0[0], t0[1] - 4], [t1[0], t1[1] - 4], winter ? '#cfe0ec' : '#4f8fc0', 2);
  const flock = winter ? [[0.75, 0.95, false], [1.0, 0.7, true], [1.15, 1.05, false]] : [[1.1, 1.6, false], [1.7, 1.2, true], [1.5, 2.2, false], [2.2, 2.4, true], [0.9, 2.3, false]];
  for (const [ix, iy, left] of flock) a.sheep(ix, iy, left);
  a.fenceAround(0.06, 8, 0.5);
  return a;
};
pictures.pasture = pasture(false);
pictures['pasture-winter'] = pasture(true);

// ---------- by the royal road ----------

// the relay, restored: an inn of stone and timber, its sign with a tankard, a trough and a post for the horses
{
  const a = new Art(2, 2, 0.22);
  a.shadow(0.95);
  a.stoneWalls(0, 15, { course: 5, seed: 101 });
  a.quadL(0, 1, 15, 17, PAL.timber); a.quadR(0, 1, 15, 17, PAL.timberDark);
  a.daubWalls(17, 29, { posts: [0, 0.33, 0.66, 1], seed: 102 });
  a.door('L', 0.42, 0, 0.16, 12, true);
  a.window('L', 0.8, 5, { shutters: false }); a.window('R', 0.35, 5); a.window('R', 0.75, 5);
  a.window('L', 0.2, 21); a.window('L', 0.6, 21); a.window('R', 0.5, 21);
  a.roof(29, 22, { o: 0.12, kind: 'tiles', ridgeK: 0.8, seed: 103 });
  a.chimney(1.45, 0.75, 41, 10);
  // the sign: an iron bracket, a board with a tankard
  const s = a.L(0.1, 15);
  a.line(s, [s[0] - 10, s[1] + 5], PAL.iron, 1.2);
  a.poly([[s[0] - 10, s[1] + 6], [s[0] - 3, s[1] + 2.5], [s[0] - 3, s[1] + 10], [s[0] - 10, s[1] + 13.5]], PAL.woodLight, ` stroke="${PAL.timberDark}" stroke-width="0.6"`);
  a.poly([[s[0] - 8, s[1] + 7.5], [s[0] - 5, s[1] + 6], [s[0] - 5, s[1] + 10], [s[0] - 8, s[1] + 11.5]], '#d99a2b');
  // the trough and the hitching post
  const t0 = a.spot(1.6, 1.9), t1 = a.spot(1.95, 1.55);
  a.poly([[t0[0], t0[1] - 4], [t1[0], t1[1] - 4], [t1[0], t1[1]], [t0[0], t0[1]]], PAL.wood);
  a.line([t0[0], t0[1] - 4], [t1[0], t1[1] - 4], '#4f8fc0', 2);
  const hp = a.spot(1.92, 0.7);
  a.line(hp, [hp[0], hp[1] - 9], PAL.timberDark, 1.6); a.line([hp[0] - 5, hp[1] - 7], [hp[0] + 5, hp[1] - 9], PAL.timber, 1.4);
  pictures.relay = a;
}

// the market hall: a great tiled roof on tall timber pillars at the back, the stalls and their awnings in front
{
  const a = new Art(3, 3, 0.18);
  a.ground('#b9ad95', 0.1);
  const z = 26, pillars = [0.3, 1.25, 2.2];
  const pillar = (ix, iy, col) => { a.line(P(ix, iy), P(ix, iy, z), col, 2.8); a.line(P(ix, iy, z - 2.5), P(ix, iy, z), PAL.timberDark, 3.8); };
  for (const ix of pillars) for (const iy of pillars) if (ix + iy < 2.5) pillar(ix, iy, PAL.timberDark);
  a.sack(0.9, 0.9); a.barrel(1.4, 0.7); a.barrel(0.7, 1.4); a.sack(1.2, 1.2);
  for (const ix of pillars) for (const iy of pillars) if (ix + iy >= 2.5) pillar(ix, iy, ix + iy > 2.5 ? PAL.timber : PAL.timberDark);
  // the roof over the back part (a footprint of its own, from the same corner)
  const r = new Art(2.5, 2.5, 0.15);
  r.roof(z, 20, { o: 0.12, kind: 'tiles', ridgeK: 0.75, seed: 111 });
  a.out.push(...r.out);
  // the stalls in front, under striped awnings
  const stall = (ix, iy, goods, stripe) => {
    const c = P(ix, iy);
    a.poly([[c[0] - 9, c[1] - 5], [c[0], c[1] - 9.5], [c[0] + 9, c[1] - 5], [c[0], c[1] - 0.5]], PAL.woodLight);
    a.poly([[c[0] - 9, c[1] - 5], [c[0], c[1] - 0.5], [c[0], c[1] + 2.5], [c[0] - 9, c[1] - 2]], PAL.wood);
    a.poly([[c[0] - 5, c[1] - 6.5], [c[0], c[1] - 9], [c[0] + 4, c[1] - 7], [c[0] - 1, c[1] - 4.5]], goods);
    for (const dx of [-9, 9]) a.line([c[0] + dx, c[1] - 5], [c[0] + dx, c[1] - 17], PAL.timberDark, 1);
    a.poly([[c[0] - 11, c[1] - 17], [c[0], c[1] - 22], [c[0] + 11, c[1] - 17], [c[0], c[1] - 12]], '#f1e6cc');
    for (const k of [0.2, 0.6]) a.poly([lerp([c[0] - 11, c[1] - 17], [c[0], c[1] - 22], k), lerp([c[0] - 11, c[1] - 17], [c[0], c[1] - 22], k + 0.2), lerp([c[0], c[1] - 12], [c[0] + 11, c[1] - 17], 1 - k - 0.2), lerp([c[0], c[1] - 12], [c[0] + 11, c[1] - 17], 1 - k)], stripe);
  };
  stall(2.65, 0.9, '#7a4f8a', '#b8323a'); stall(2.65, 2.05, '#c98a3e', '#2f5fa8'); stall(0.9, 2.65, '#3f6fa0', '#b8323a'); stall(2.05, 2.65, '#d9c69a', '#2f5fa8');
  pictures.hall = a;
}

// the port: a deck of planks, mooring posts, a little crane lifting a crate, crates and barrels waiting
{
  const a = new Art(2, 2, 0.1);
  a.ground(PAL.wood, 0.04);
  for (let k = 0.2; k < 2; k += 0.2) a.line(P(k, 0.04), P(k, 1.96), PAL.timberDark, 0.6, ' stroke-opacity="0.6"');
  a.poly([P(0.04, 1.96), P(1.96, 1.96), P(1.96, 1.96, -4), P(0.04, 1.96, -4)], PAL.timber);
  a.poly([P(1.96, 1.96), P(1.96, 0.04), P(1.96, 0.04, -4), P(1.96, 1.96, -4)], PAL.timberDark);
  for (const [ix, iy] of [[0.15, 1.85], [1.85, 1.85], [1.85, 0.15]]) { const p = P(ix, iy); a.line(p, [p[0], p[1] - 7], PAL.timberDark, 2.2); }
  // the crane
  const foot = P(0.55, 0.55), top = [foot[0], foot[1] - 34], end = [foot[0] + 22, foot[1] - 30];
  a.line(foot, top, PAL.timberDark, 2.6);
  a.line([top[0], top[1] + 2], end, PAL.timber, 2);
  a.line([foot[0], foot[1] - 14], [top[0] + 10, top[1] + 4], PAL.timber, 1.2);
  a.line(end, [end[0], end[1] + 14], '#5a4a32', 0.8);
  a.poly([[end[0] - 4, end[1] + 14], [end[0] + 4, end[1] + 14], [end[0] + 4, end[1] + 21], [end[0] - 4, end[1] + 21]], PAL.woodLight, ` stroke="${PAL.timberDark}" stroke-width="0.6"`);
  // crates and barrels
  for (const [ix, iy] of [[1.3, 0.5], [1.55, 0.75], [1.3, 0.85]]) {
    const c = P(ix, iy);
    a.poly([[c[0] - 5, c[1] - 3], [c[0], c[1] - 5.5], [c[0] + 5, c[1] - 3], [c[0], c[1] - 0.5]], PAL.woodLight);
    a.poly([[c[0] - 5, c[1] - 3], [c[0], c[1] - 0.5], [c[0], c[1] + 4], [c[0] - 5, c[1] + 1.5]], PAL.wood);
    a.poly([[c[0] + 5, c[1] - 3], [c[0], c[1] - 0.5], [c[0], c[1] + 4], [c[0] + 5, c[1] + 1.5]], PAL.timber);
  }
  a.barrel(0.7, 1.4); a.barrel(0.95, 1.6); a.sack(1.4, 1.5);
  pictures.port = a;
}

// the town's buildings (V3)
cityPictures(pictures);
fortPictures(pictures);
storyPictures(pictures);

mkdirSync('src/render/art', { recursive: true });
const points = {};
for (const [name, a] of Object.entries(pictures)) {
  writeFileSync(`src/render/art/${name}.svg`, a.toString());
  if (a.points.chimney) points[name] = a.points;
  console.log(`${name}.svg: ${a.out.length} shapes`, a.points.chimney ? `chimney ${a.points.chimney.x},${a.points.chimney.y}` : '');
}
writeFileSync('src/render/art/points.json', JSON.stringify(points, null, 2) + '\n');
