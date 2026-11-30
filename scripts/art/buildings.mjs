// Draws the buildings as isometric SVG pictures (src/render/art/<name>.svg) and their chimneys' tops
// in src/render/art/points.json (for the smoke). A variant is <type>-<variant>.svg (see textures.ts):
// "b" for the second look of a home (door and yard on the other side, the light unchanged),
// "bell" for the chapel once its bell is cast, "glass" for the church with its stained glass, "winter" for the pasture.
// Usage (in site/): node scripts/art/buildings.mjs — then look at them: node scripts/gallery-shot.mjs <out.png>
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
  const b = lerp(r.R1, r.R2, 0.85);
  a.poly([[b[0] - 5, b[1] + 2], [b[0] - 5, b[1] - 11], [b[0] + 5, b[1] - 11], [b[0] + 5, b[1] + 2]], PAL.woodLight);
  a.poly([[b[0] - 3, b[1] - 2], [b[0] - 3, b[1] - 9], [b[0] + 3, b[1] - 9], [b[0] + 3, b[1] - 2]], '#3a2a1a');
  if (bell) { a.poly([[b[0] - 2.4, b[1] - 3], [b[0] - 1.6, b[1] - 7.5], [b[0] + 1.6, b[1] - 7.5], [b[0] + 2.4, b[1] - 3]], PAL.gold); a.circle([b[0], b[1] - 2.6], 0.8, '#8a6a10'); }
  a.poly([[b[0] - 7, b[1] - 11], [b[0], b[1] - 21], [b[0] + 7, b[1] - 11]], PAL.slateShade);
  a.line([b[0], b[1] - 21], [b[0], b[1] - 30], '#4a3a20', 1.6);
  a.line([b[0] - 3.5, b[1] - 26.5], [b[0] + 3.5, b[1] - 26.5], '#4a3a20', 1.6);
  return a;
};
pictures.chapel = chapel(false);
pictures['chapel-bell'] = chapel(true);

// the stone church: buttressed walls, tall windows (stained glass once bought), a bell tower with a spire
const church = (glass) => {
  const a = new Art(3, 3, 0.25);
  a.shadow(1);
  a.stoneWalls(0, 34, { course: 5.5, seed: 41 });
  // buttresses: narrow piers standing out of the walls
  for (const t of [0.04, 0.5]) { a.quadL(t - 0.02, t + 0.02, 0, 30, PAL.stoneShade); a.quadL(t - 0.02, t + 0.02, 28, 30, PAL.joint); }
  for (const t of [0.5, 0.96]) { a.quadR(t - 0.02, t + 0.02, 0, 30, PAL.joint); }
  a.door('L', 0.3, 0, 0.12, 17, true);
  for (const t of [0.2, 0.42, 0.64]) {
    if (glass) {
      // three colours of glass, lead between them
      a.quadR(t - 0.03, t - 0.01, 12, 26, '#b8323a'); a.quadR(t - 0.01, t + 0.01, 12, 26, '#2f5fa8'); a.quadR(t + 0.01, t + 0.03, 12, 26, '#d8a72a');
      a.quadR(t - 0.03, t + 0.03, 18.5, 19.5, '#2a2622');
    } else a.quadR(t - 0.03, t + 0.03, 12, 26, PAL.glass);
  }
  a.roof(34, 28, { o: 0.1, kind: 'slate', ridgeK: 0.7, seed: 42 });
  const x0 = 1.95, x1 = 2.8, y0 = 1.95, y1 = 2.8, top = 92;
  const TL = (t, z) => P(x0 + t * (x1 - x0), y1, z), TR = (t, z) => P(x1, y1 - t * (y1 - y0), z);
  a.poly([TL(0, 0), TL(1, 0), TL(1, top), TL(0, top)], PAL.stoneLight);
  a.poly([TR(0, 0), TR(1, 0), TR(1, top), TR(0, top)], PAL.stone);
  for (let z = 6; z < top; z += 6) { a.line(TL(0, z), TL(1, z), PAL.joint, 0.5, ' stroke-opacity="0.5"'); a.line(TR(0, z), TR(1, z), PAL.joint, 0.5, ' stroke-opacity="0.5"'); }
  // the door of the tower, a round window, the belfry openings
  a.poly([TL(0.35, 0), TL(0.65, 0), TL(0.65, 14), TL(0.5, 17), TL(0.35, 14)], PAL.door);
  const rose = TR(0.5, 44);
  a.circle(rose, 4, glass ? '#2f5fa8' : PAL.glass, ` stroke="${PAL.stoneShade}" stroke-width="1.2"`);
  if (glass) a.circle(rose, 1.6, '#d8a72a');
  for (const [F, t] of [[TL, 0.5], [TR, 0.5]]) a.poly([F(t - 0.14, 70), F(t + 0.14, 70), F(t + 0.14, 82), F(t, 85), F(t - 0.14, 82)], '#2a2622');
  a.poly([TL(0, top), TL(1, top), TL(1, top + 3), TL(0, top + 3)], PAL.stoneShade);
  a.poly([TR(0, top), TR(1, top), TR(1, top + 3), TR(0, top + 3)], PAL.joint);
  const apex = P((x0 + x1) / 2, (y0 + y1) / 2, top + 3 + 40);
  a.poly([TL(0, top + 3), TL(1, top + 3), apex], '#7d8894');
  a.poly([TR(0, top + 3), TR(1, top + 3), apex], '#5f6a76');
  a.line(apex, [apex[0], apex[1] - 12], '#4a3a20', 2);
  a.line([apex[0] - 4, apex[1] - 8], [apex[0] + 4, apex[1] - 8], '#4a3a20', 2);
  return a;
};
pictures.church = church(false);
pictures['church-glass'] = church(true);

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

// the workshops: a daub-and-thatch building, and what the trade leaves outside
const workshop = (name, seed, props, { roof = 'thatch', chimney = true } = {}) => {
  const a = new Art(2, 2, 0.3);
  a.shadow(0.8);
  a.daubWalls(0, 15, { posts: [0, 0.5, 1], seed });
  a.door('L', 0.5, 0, 0.18, 11);
  a.window('R', 0.5, 6, { width: 0.12, height: 4.5 });
  a.roof(15, 18, { o: 0.1, kind: roof, ridgeK: 0.85, seed: seed + 1 });
  if (chimney) a.chimney(1.2, 0.9, 26, 6);
  props(a);
  pictures[name] = a;
};
workshop('woodcutter', 51, (a) => { a.logs(1.88, 1.35); a.stump(1.9, 0.75); });
workshop('hunter', 53, (a) => a.hides(1.9, 1.05), { chimney: false });
workshop('workshop', 55, (a) => { a.bench(1.9, 1.15); a.logs(1.85, 0.55); });
workshop('weaver', 57, (a) => a.cloth(1.9, 1.05));
workshop('brewery', 59, (a) => { a.barrel(1.92, 1.45); a.barrel(1.92, 0.9); a.barrel(1.75, 1.75); }, { roof: 'tiles' });
workshop('bakery', 61, (a) => { a.oven(1.75, 1.45); a.sack(1.9, 0.75); }, { roof: 'tiles' });

// the storehouse: a barn of planks on a stone footing, a double door, a loft door and its hoist beam
{
  const a = new Art(2, 2, 0.2);
  a.shadow(0.95);
  a.stoneWalls(0, 3, { course: 3, seed: 72 });
  a.plankWalls(3, 25, { boards: 16 });
  // the double door with its Z braces, the loft door above
  a.quadL(0.32, 0.68, 3, 19, PAL.door);
  a.line(a.L(0.5, 3), a.L(0.5, 19), PAL.doorDark, 1);
  for (const [t0, t1] of [[0.32, 0.5], [0.5, 0.68]]) { a.line(a.L(t0, 5), a.L(t1, 17), PAL.doorDark, 1); a.line(a.L(t0, 11), a.L(t1, 11), PAL.doorDark, 0.8); }
  a.quadL(0.42, 0.58, 20, 24.5, PAL.doorDark);
  const hb = a.L(0.5, 25);
  a.line(hb, [hb[0] - 4, hb[1] + 4], PAL.timberDark, 2);
  a.line([hb[0] - 4, hb[1] + 4], [hb[0] - 4, hb[1] + 12], '#5a4a32', 0.8);
  a.quadR(0.45, 0.55, 15, 19, PAL.doorDark);
  a.roof(25, 20, { o: 0.1, kind: 'slate', ridgeK: 0.8, seed: 71 });
  a.barrel(1.92, 1.35); a.sack(1.92, 0.85); a.sack(1.8, 0.62);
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

// the stonecutter: an open lodge on posts, the banker with a block being dressed, ashlar stacked outside
{
  const a = new Art(2, 2, 0.35);
  a.ground('#b7ad98', 0.05);
  const post = (ix, iy, col) => a.line(P(ix, iy), P(ix, iy, 15), col, 2);
  post(0.35, 0.35, PAL.timberDark); post(1.65, 0.35, PAL.timberDark); post(0.35, 1.65, PAL.timber);
  const bench = P(1, 1.1);
  a.poly([[bench[0] - 9, bench[1] - 6], [bench[0] + 1, bench[1] - 11], [bench[0] + 9, bench[1] - 7], [bench[0] - 1, bench[1] - 2]], PAL.woodLight);
  a.block(1, 1.05, 4.5);
  post(1.65, 1.65, PAL.timber);
  a.roof(15, 14, { o: 0.12, kind: 'thatch', ridgeK: 0.85, seed: 95 });
  a.block(1.85, 1.15, 5); a.block(1.85, 1.65, 5); a.block(1.65, 1.88, 5); a.block(1.85, 1.4, 4.5);
  a.rock(0.25, 1.85, 6);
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

mkdirSync('src/render/art', { recursive: true });
const points = {};
for (const [name, a] of Object.entries(pictures)) {
  writeFileSync(`src/render/art/${name}.svg`, a.toString());
  if (a.points.chimney) points[name] = a.points;
  console.log(`${name}.svg: ${a.out.length} shapes`, a.points.chimney ? `chimney ${a.points.chimney.x},${a.points.chimney.y}` : '');
}
writeFileSync('src/render/art/points.json', JSON.stringify(points, null, 2) + '\n');
