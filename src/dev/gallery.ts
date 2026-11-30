// Dev tool: every building texture drawn alone on its footprint, as drawn and mirrored (gallery.html).
// Query: ?types=hut,house (default: all), ?season=0..3, ?scale=2, ?cols=6.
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
const types = (q.get('types')?.split(',') as BuildingType[] | undefined) ?? all.filter((t) => t !== 'square' && t !== 'wall' && t !== 'palisade');
const mirror = q.get('mirror') !== '0';

const app = new Application();
const cellW = 230 * scale / 2, cellH = 250 * scale / 2;
const items = types.flatMap((t) => (mirror && ['hut', 'house', 'townhouse'].includes(t) ? [[t, 1], [t, -1]] : [[t, 1]]) as [BuildingType, number][]);
const rows = Math.ceil(items.length / cols);
await app.init({ width: cols * cellW, height: rows * cellH, background: 0x7fb24a, antialias: true, resolution: 1 });
document.body.append(app.canvas);
const tex = createTextures(app.renderer);
items.forEach(([type, flip], k) => {
  const [w, h] = BUILDINGS[type].size;
  const cell = new Container();
  cell.position.set((k % cols) * cellW + cellW / 2, Math.floor(k / cols) * cellH + cellH * 0.62);
  cell.scale.set(scale * (w + h > 4 ? 0.62 : 0.85));
  // the footprint, outlined
  const g = new Graphics().poly([0, 0, w * 32, w * 16, (w - h) * 32, (w + h) * 16, -h * 32, h * 16]).fill({ color: 0x000000, alpha: 0.08 }).stroke({ width: 1, color: 0x000000, alpha: 0.35 });
  g.position.set(0, -((w + h) * 16) / 2);
  const s = sprite(type === 'square' ? tex.squares.bourg[season] : tex.buildings[season][type]);
  s.position.set(0, -((w + h) * 16) / 2);
  s.scale.x = flip;
  cell.addChild(g, s);
  const label = new Text({ text: `${type}${flip < 0 ? ' (miroir)' : ''}`, style: { fontSize: 13, fill: 0x1c2a12, fontFamily: 'sans-serif' } });
  label.position.set((k % cols) * cellW + 6, Math.floor(k / cols) * cellH + 4);
  app.stage.addChild(cell, label);
});
(window as unknown as { galleryReady: boolean }).galleryReady = true;
