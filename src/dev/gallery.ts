// Dev tool: every building texture drawn alone on its footprint, as drawn and mirrored (gallery.html).
// Query: ?types=hut,house (default: all), ?season=0..3, ?scale=2, ?cols=6; ?people: the villagers instead, by a hut.
import { Application, Container, Graphics, Text } from 'pixi.js';
import { BUILDINGS } from '../content/buildings';
import type { Season } from '../sim/calendar';
import type { BuildingType } from '../sim/types';
import { createTextures, sprite } from '../render/textures';

const q = new URLSearchParams(location.search);
const season = Number(q.get('season') ?? 0) as Season;
const scale = Number(q.get('scale') ?? 2);
const cols = Number(q.get('cols') ?? 6);
const all = Object.keys(BUILDINGS) as BuildingType[];
const types = (q.get('types')?.split(',') as BuildingType[] | undefined) ?? all.filter((t) => t !== 'square' && t !== 'wall' && t !== 'palisade' && t !== 'gate');
const showVariants = q.get('variants') !== '0';

const app = new Application();
// ?big=2: larger cells, for the 4x4 buildings
const big = Number(q.get('big') ?? 1);
const cellW = 230 * scale / 2 * big, cellH = 250 * scale / 2 * big;

const rowsOf = (n: number) => Math.ceil(n / cols);
await app.init({ width: cols * cellW, height: rowsOf(types.length * 2) * cellH, background: 0x7fb24a, antialias: true, resolution: 1 });
document.body.append(app.canvas);
const tex = createTextures(app.renderer);
// each building, then its other looks (a home's second look, the chapel's bell, the church's glass, the pasture in winter)
const people = q.has('people');
const items = people ? [] : types.flatMap((t) => [[t, ''], ...(showVariants ? Object.keys(tex.variants).filter((k) => k.startsWith(t + ':')).map((k) => [t, k.split(':')[1]]) : [])] as [BuildingType, string][]);
app.renderer.resize(cols * cellW, rowsOf(items.length) * cellH);
items.forEach(([type, look], k) => {
  const [w, h] = BUILDINGS[type].size;
  const cell = new Container();
  cell.position.set((k % cols) * cellW + cellW / 2, Math.floor(k / cols) * cellH + cellH * 0.62);
  cell.scale.set(scale * (w + h > 4 ? 0.62 : 0.85));
  // the footprint, outlined
  const g = new Graphics().poly([0, 0, w * 32, w * 16, (w - h) * 32, (w + h) * 16, -h * 32, h * 16]).fill({ color: 0x000000, alpha: 0.08 }).stroke({ width: 1, color: 0x000000, alpha: 0.35 });
  g.position.set(0, -((w + h) * 16) / 2);
  const s = sprite(look ? tex.variants[`${type}:${look}`] : tex.buildings[season][type]);
  s.position.set(0, -((w + h) * 16) / 2);
  cell.addChild(g, s);
  const label = new Text({ text: `${type}${look ? ` (${look})` : ''}`, style: { fontSize: 13, fill: 0x1c2a12, fontFamily: 'sans-serif' } });
  label.position.set((k % cols) * cellW + 6, Math.floor(k / cols) * cellH + 4);
  app.stage.addChild(cell, label);
});
if (people) {
  const keys = Object.keys(tex.villagers).filter((k) => k.startsWith(q.get('people') ?? '')), per = 10, cw = 64 * scale, ch = 78 * scale;
  app.renderer.resize(per * cw, (Math.ceil(keys.length / per) + 1) * ch + 40 * scale);
  keys.forEach((k, i) => {
    const s = sprite(tex.villagers[k]);
    s.scale.set(scale);
    s.position.set((i % per) * cw + cw / 2, Math.floor(i / per) * ch + ch * 0.85);
    const label = new Text({ text: k, style: { fontSize: 11, fill: 0x1c2a12, fontFamily: 'sans-serif' } });
    label.position.set((i % per) * cw + 4, Math.floor(i / per) * ch + 2);
    app.stage.addChild(s, label);
  });
  // for scale: a hut, a farmer and a child beside it
  const y = (Math.ceil(keys.length / per) + 1) * ch;
  const hut = sprite(tex.buildings[season].hut);
  hut.scale.set(scale);
  hut.position.set(cw * 2, y - 32 * scale);
  const man = sprite(tex.villagers['m:farmer']), kid = sprite(tex.villagers['f:idle']);
  man.scale.set(scale); kid.scale.set(scale * 0.72);
  man.position.set(cw * 3.4, y); kid.position.set(cw * 3.9, y);
  app.stage.addChild(hut, man, kid);
}
(window as unknown as { galleryReady: boolean }).galleryReady = true;
