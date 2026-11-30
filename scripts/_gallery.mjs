// Builds a save with every building side by side on open grass (for reviewing the drawings).
import { createServer } from 'vite';
import { writeFileSync } from 'node:fs';
const sv = await createServer({ root: process.cwd(), server: { middlewareMode: true }, logLevel: 'silent' });
const L = (p) => sv.ssrLoadModule(p);
const { newGame } = await L('/src/sim/state.ts');
const { serialize } = await L('/src/sim/save.ts');
const { BUILDINGS } = await L('/src/content/buildings.ts');
const { idx, T, OWNER_HAMLET } = await L('/src/sim/map.ts');
const s = newGame(3);
const c = s.buildings.find((b) => b.type === 'council');
const x0 = c.x - 14, y0 = c.y + 5;
for (let y = y0 - 1; y < y0 + 26; y++) for (let x = x0 - 1; x < x0 + 32; x++) { const i = idx(s.map, x, y); s.map.terrain[i] = T.grass; s.map.owner[i] = OWNER_HAMLET; }
const types = (process.env.TYPES ?? 'hut,hut,house,house,townhouse,townhouse,storehouse,well,council,hunter,woodcutter,quarry,mine,pasture,stonecutter,workshop,forge,weaver,brewery,bakery,mill,guild,chapel,church,cemetery,tower,pillory,gallows,field').split(',');
let x = x0, y = y0, rowH = 0;
const placed = [];
for (const type of types) {
  const [w, h] = BUILDINGS[type].size;
  if (x + w > x0 + 30) { x = x0; y += rowH + 2; rowH = 0; }
  // homes twice: an even id (as drawn) and an odd one (mirrored)
  let id = s.nextId++;
  if ((type === 'hut' || type === 'house' || type === 'townhouse') && placed.filter((p) => p.type === type).length === 1 && id % 2 === 0) id = s.nextId++;
  s.buildings.push({ id, type, x, y, built: true, progress: BUILDINGS[type].workDays, graves: type === 'cemetery' ? 9 : undefined });
  placed.push({ type, x, y, w, h, id });
  x += w + 2; rowH = Math.max(rowH, h);
}
s.rank = 'bourg';
s.tutorial.skipped = true;
Object.assign(s.flags, JSON.parse(process.env.FLAGS ?? '{}'));
writeFileSync(process.argv[2], serialize(s));
writeFileSync(process.argv[3], JSON.stringify(placed));
console.log(placed.length, 'buildings');
await sv.close();
