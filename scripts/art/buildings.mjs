// Draws the hut, the house, the chapel and the church as isometric SVG pictures (src/render/art/),
// and their chimneys' tops in src/render/art/points.json (for the smoke).
// Usage (in site/): node scripts/art/buildings.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { Art, P, PAL, lerp } from './lib.mjs';

const pictures = {};

// ---- the hut: low daub walls, a thick thatched roof, logs for the fire
{
  const a = new Art(2, 2, 0.26);
  a.shadow(0.85);
  a.daubWalls(0, 17, { posts: [0, 0.5, 1], seed: 11 });
  a.door('L', 0.5, 0, 0.16, 11);
  a.window('R', 0.5, 6, { width: 0.12, height: 5 });
  a.roof(17, 21, { o: 0.1, kind: 'thatch', ridgeK: 0.85, seed: 12 });
  a.chimney(1.25, 0.85, 29, 7);
  a.logs(1.9, 1.15);
  pictures.hut = a;
}

// ---- the house (a hut enlarged in a village): stone footing, two timbered floors, a roof of clay tiles
{
  const a = new Art(2, 2, 0.2);
  a.shadow(0.95);
  a.stoneWalls(0, 4, { course: 4, seed: 21 });
  a.daubWalls(4, 16, { posts: [0, 0.33, 0.66, 1], seed: 22 });
  a.quadL(0, 1, 16, 18, PAL.timber); a.quadR(0, 1, 16, 18, PAL.timberDark);
  a.daubWalls(18, 30, { posts: [0, 0.25, 0.5, 0.75, 1], seed: 23 });
  a.door('L', 0.5, 4, 0.14, 11);
  a.window('R', 0.3, 8); a.window('R', 0.7, 8);
  a.window('L', 0.2, 22); a.window('L', 0.8, 22); a.window('R', 0.5, 22);
  a.roof(30, 22, { o: 0.12, kind: 'tiles', ridgeK: 0.8, seed: 24 });
  a.chimney(1.5, 0.75, 42, 10);
  a.barrel(1.92, 1.25);
  pictures.house = a;
}

// ---- the burghers' stone house: two floors of dressed stone, a string course, shuttered windows, a tiled roof
{
  const a = new Art(2, 2, 0.2);
  a.shadow(1);
  a.stoneWalls(0, 32, { course: 5.3, seed: 81 });
  a.quadL(0, 1, 15.5, 17.5, PAL.stoneShade); a.quadR(0, 1, 15.5, 17.5, PAL.joint);
  a.door('L', 0.5, 0, 0.14, 12, true);
  a.window('L', 0.18, 5, { shutters: false }); a.window('L', 0.82, 5, { shutters: false });
  a.window('R', 0.3, 6); a.window('R', 0.7, 6);
  a.window('L', 0.2, 21); a.window('L', 0.5, 21); a.window('L', 0.8, 21);
  a.window('R', 0.3, 21); a.window('R', 0.7, 21);
  a.roof(32, 22, { o: 0.1, kind: 'tiles', ridgeK: 0.8, seed: 82 });
  a.chimney(1.5, 0.7, 44, 11);
  a.barrel(1.92, 1.3);
  pictures.townhouse = a;
}

// ---- the chapel: fieldstone, an arched door, narrow windows, a wooden bell-cote on the slate roof
{
  const a = new Art(3, 3, 0.4);
  a.shadow(0.85);
  a.stoneWalls(0, 26, { course: 5.2, seed: 31 });
  a.door('L', 0.5, 0, 0.12, 15, true);
  for (const t of [0.25, 0.5, 0.75]) a.quadR(t - 0.025, t + 0.025, 9, 19, PAL.glass);
  for (const t of [0.2, 0.8]) a.quadL(t - 0.025, t + 0.025, 9, 19, PAL.glass);
  const r = a.roof(26, 24, { o: 0.12, kind: 'slate', ridgeK: 0.75, seed: 32 });
  // the bell-cote at the front end of the ridge
  const b = lerp(r.R1, r.R2, 0.85);
  a.poly([[b[0] - 5, b[1] + 2], [b[0] - 5, b[1] - 11], [b[0] + 5, b[1] - 11], [b[0] + 5, b[1] + 2]], PAL.woodLight);
  a.poly([[b[0] - 3, b[1] - 2], [b[0] - 3, b[1] - 9], [b[0] + 3, b[1] - 9], [b[0] + 3, b[1] - 2]], '#3a2a1a');
  a.circle([b[0], b[1] - 5], 2, PAL.gold);
  a.poly([[b[0] - 7, b[1] - 11], [b[0], b[1] - 21], [b[0] + 7, b[1] - 11]], PAL.slateShade);
  a.line([b[0], b[1] - 21], [b[0], b[1] - 30], '#4a3a20', 1.6);
  a.line([b[0] - 3.5, b[1] - 26.5], [b[0] + 3.5, b[1] - 26.5], '#4a3a20', 1.6);
  pictures.chapel = a;
}

// ---- the stone church: buttressed walls, tall windows, a bell tower with a spire at the front corner
{
  const a = new Art(3, 3, 0.25);
  a.shadow(1);
  a.stoneWalls(0, 34, { course: 5.5, seed: 41 });
  for (const t of [0, 0.5]) { a.quadL(t + 0.02, t + 0.06, 0, 30, PAL.stoneShade); a.quadR(t + 0.48, t + 0.52, 0, 30, PAL.joint); }
  a.door('L', 0.42, 0, 0.12, 17, true);
  for (const t of [0.2, 0.42, 0.64]) { a.quadR(t - 0.03, t + 0.03, 12, 26, PAL.glass); a.quadR(t - 0.03, t + 0.03, 24, 26, '#6b86a6'); }
  a.roof(34, 28, { o: 0.1, kind: 'slate', ridgeK: 0.7, seed: 42 });
  // the tower at the front corner: two faces, belfry openings, a slate spire, a cross
  const x0 = 1.95, x1 = 2.8, y0 = 1.95, y1 = 2.8, top = 92;
  const TL = (t, z) => P(x0 + t * (x1 - x0), y1, z), TR = (t, z) => P(x1, y1 - t * (y1 - y0), z);
  a.poly([TL(0, 0), TL(1, 0), TL(1, top), TL(0, top)], PAL.stoneLight);
  a.poly([TR(0, 0), TR(1, 0), TR(1, top), TR(0, top)], PAL.stone);
  for (let z = 6; z < top; z += 6) { a.line(TL(0, z), TL(1, z), PAL.joint, 0.5, ' stroke-opacity="0.5"'); a.line(TR(0, z), TR(1, z), PAL.joint, 0.5, ' stroke-opacity="0.5"'); }
  for (const [F, t] of [[TL, 0.5], [TR, 0.5]]) a.poly([F(t - 0.14, 70), F(t + 0.14, 70), F(t + 0.14, 82), F(t, 85), F(t - 0.14, 82)], '#2a2622');
  a.poly([TL(0, top), TL(1, top), TL(1, top + 3), TL(0, top + 3)], PAL.stoneShade);
  a.poly([TR(0, top), TR(1, top), TR(1, top + 3), TR(0, top + 3)], PAL.joint);
  const apex = P((x0 + x1) / 2, (y0 + y1) / 2, top + 3 + 40);
  a.poly([TL(0, top + 3), TL(1, top + 3), apex], '#7d8894');
  a.poly([TR(0, top + 3), TR(1, top + 3), apex], '#5f6a76');
  a.line(apex, [apex[0], apex[1] - 12], '#4a3a20', 2);
  a.line([apex[0] - 4, apex[1] - 8], [apex[0] + 4, apex[1] - 8], '#4a3a20', 2);
  pictures.church = a;
}

// ---- the workshops: a daub-and-thatch building, and what the trade leaves outside
const workshop = (name, seed, props, { roof = 'thatch', planks = false, chimney = true } = {}) => {
  const a = new Art(2, 2, 0.3);
  a.shadow(0.8);
  if (planks) a.plankWalls(0, 16); else a.daubWalls(0, 15, { posts: [0, 0.5, 1], seed });
  a.door('L', 0.5, 0, 0.18, 11);
  if (!planks) a.window('R', 0.5, 6, { width: 0.12, height: 4.5 });
  a.roof(planks ? 16 : 15, 18, { o: 0.1, kind: roof, ridgeK: 0.85, seed: seed + 1 });
  if (chimney) a.chimney(1.2, 0.9, planks ? 27 : 26, 6);
  props(a);
  pictures[name] = a;
};
workshop('woodcutter', 51, (a) => { a.logs(1.88, 1.35); a.stump(1.9, 0.75); });
workshop('hunter', 53, (a) => a.hides(1.9, 1.05), { chimney: false });
workshop('workshop', 55, (a) => { a.bench(1.9, 1.15); a.logs(1.85, 0.55); });
workshop('weaver', 57, (a) => a.cloth(1.9, 1.05));
workshop('brewery', 59, (a) => { a.barrel(1.92, 1.45); a.barrel(1.92, 0.9); a.barrel(1.75, 1.75); }, { roof: 'tiles' });
workshop('bakery', 61, (a) => a.oven(1.9, 1.1), { roof: 'tiles' });
// the storehouse: a barn of planks under a slate roof, sacks and barrels at the door
{
  const a = new Art(2, 2, 0.2);
  a.shadow(0.95);
  a.plankWalls(0, 24, { boards: 16 });
  a.quadL(0.35, 0.65, 0, 17, PAL.doorDark);
  a.line(a.L(0.5, 0), a.L(0.5, 17), PAL.timberDark, 0.8);
  a.roof(24, 20, { o: 0.1, kind: 'slate', ridgeK: 0.8, seed: 71 });
  a.barrel(1.9, 1.3);
  pictures.storehouse = a;
}

mkdirSync('src/render/art', { recursive: true });
const points = {};
for (const [name, a] of Object.entries(pictures)) {
  writeFileSync(`src/render/art/${name}.svg`, a.toString());
  points[name] = a.points;
  console.log(`${name}.svg: ${a.out.length} shapes`, a.points.chimney ? `chimney ${a.points.chimney.x},${a.points.chimney.y}` : '');
}
writeFileSync('src/render/art/points.json', JSON.stringify(points, null, 2) + '\n');
