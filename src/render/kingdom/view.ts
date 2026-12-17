// The kingdom map as a second scene in the same PixiJS application: shown instead of the village, with its own camera.
// Moving things: waves, the river's current, cloud shadows, smoke over the towns, a ship off the port, banners.
import { Container, Graphics, type Application } from 'pixi.js';
import { dayOf, seasonOf, TICKS_PER_DAY, type Season } from '../../sim/calendar';
import { caravanAt, caravansOf } from '../../sim/caravans';
import type { GameState, TownKind } from '../../sim/types';
import { Camera } from '../camera';
import type { Frame } from '../view';
import { CHIMNEYS, dashed, drawMap, FLAGS, K, ship, type MapNames } from './draw';
import { geography, type KPoint } from './geography';
import { armsSprite } from '../armsTexture';

export type KingdomHit = { town: TownKind } | { site: number } | { hanse: 'island' | 'foreign' } | 'home' | null;
export type KingdomTarget = TownKind | number | 'home';

export interface KingdomView {
  container: Container;
  camera: Camera;
  /** `bars`: the room the top bar and the bottom bar take on the screen, so that the first view frames between them */
  setShown(on: boolean, bars?: { top: number; bottom: number }): void;
  shown(): boolean;
  update(s: GameState, frame: Frame): void;
  pick(world: KPoint): KingdomHit;
  worldOf(target: KingdomTarget): KPoint;
}

const TOWN_HIT = 60, SITE_HIT = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches ? 56 : 40;

/**
 * The first view: the home and the towns, with their pictures and names, in the room left between the bars
 * (as near as the zoom allows: from 0.3, the names are still read, to 0.9). Too tall for the room (a phone): its top
 * just under the top bar, never a town hidden beneath it; the rest by moving the map. The world point to centre on, and the zoom.
 */
export function framing(pts: KPoint[], room: { w: number; h: number; top: number; bottom: number }): KPoint & { zoom: number } {
  const l = Math.min(...pts.map((p) => p.x)) - 110, r = Math.max(...pts.map((p) => p.x)) + 110;
  const t = Math.min(...pts.map((p) => p.y)) - 130, b = Math.max(...pts.map((p) => p.y)) + 80;
  const tall = room.h - room.top - room.bottom;
  const zoom = Math.min(0.9, Math.max(0.3, Math.min(room.w / (r - l), tall / (b - t))));
  // the middle of the room between the bars, not of the screen
  const y = (b - t) * zoom <= tall ? (t + b) / 2 - (room.top - room.bottom) / 2 / zoom : t - (room.top - room.h / 2) / zoom;
  return { zoom, x: (l + r) / 2, y };
}

/** The point a fraction t (0..1) of the way along a line. */
function pointAlong(line: KPoint[], t: number): KPoint {
  const seg = line.slice(1).map((b, i) => Math.hypot(b.x - line[i].x, b.y - line[i].y));
  let left = Math.max(0, Math.min(1, t)) * seg.reduce((n, l) => n + l, 0);
  for (let i = 0; i < seg.length; i++) {
    if (left <= seg[i] || i === seg.length - 1) { const k = seg[i] ? Math.min(1, left / seg[i]) : 0; return { x: line[i].x + (line[i + 1].x - line[i].x) * k, y: line[i].y + (line[i + 1].y - line[i].y) * k }; }
    left -= seg[i];
  }
  return line[0];
}
/** A cart with its mule and a little pennant. */
function cart(gr: Graphics, x: number, y: number) {
  gr.ellipse(x, y + 4, 26, 6).fill({ color: 0x3a2a1a, alpha: 0.15 });
  gr.rect(x - 14, y - 16, 22, 14).fill(0xc9a46a).stroke({ width: 1.5, color: K.ink });
  gr.moveTo(x - 14, y - 16).quadraticCurveTo(x - 3, y - 30, x + 8, y - 16).fill(0xeadfc6).stroke({ width: 1.5, color: K.ink });
  for (const wx of [-10, 4]) gr.circle(x + wx, y, 5).fill(0x6b4320).stroke({ width: 1.5, color: K.ink });
  gr.ellipse(x + 18, y - 8, 7, 5).fill(0x8a7660).stroke({ width: 1.5, color: K.ink });
  gr.moveTo(x - 14, y - 16).lineTo(x - 14, y - 36).stroke({ width: 1.5, color: K.ink });
  gr.poly([x - 14, y - 36, x - 2, y - 32, x - 14, y - 28]).fill(K.banner);
}

export function createKingdomView(app: Application, s: GameState, names: (s: GameState) => MapNames): KingdomView {
  const g = geography(s.seed, s.map);
  const container = new Container();
  container.visible = false;
  app.stage.addChild(container);
  const camera = new Camera(app.canvas, container, s.map.size, { l: 0, t: 0, r: g.w, b: g.h }, [0.2, 2]);
  camera.active = false;

  let still: Container | null = null, key = '', frames = 0, time = 0, hanseShown = false;
  const moving = new Container();
  const water = new Graphics(), clouds = new Graphics(), smoke = new Graphics(), boat = new Graphics(), flags = new Graphics(), carts = new Graphics();
  moving.addChild(water, boat, carts, smoke, flags, clouds);
  container.addChild(moving);
  // our arms, under our town's name
  const arms = armsSprite(48);
  arms.sprite.position.set(g.home.x - 24, g.home.y + 74);
  container.addChild(arms.sprite);

  const rebuild = (st: GameState) => {
    const season: Season = seasonOf(dayOf(st.tick));
    const n = names(st);
    // the hanse's town lies off the map: the view may now go that far
    if (!!n.hanse !== hanseShown) {
      hanseShown = !!n.hanse;
      const f = g.hanse.foreign, m = 200;
      camera.setBounds(hanseShown ? { l: Math.min(0, f.x - m), t: Math.min(0, f.y - m), r: Math.max(g.w, f.x + m), b: Math.max(g.h, f.y + m) } : { l: 0, t: 0, r: g.w, b: g.h });
    }
    const k = JSON.stringify([season, n]);
    if (k === key) return;
    key = k;
    still?.destroy({ children: true });
    still = drawMap(g, season, n, st.seed);
    container.addChildAt(still, 0);
  };

  // the sea's direction (for waves and the ship), from the coast
  const sd = (() => { const a = g.sea.at(-1)!, b = g.coast[0], l = Math.hypot(a.x - b.x, a.y - b.y); return { x: (a.x - b.x) / l, y: (a.y - b.y) / l }; })();
  const along = { x: -sd.y, y: sd.x };
  const current = g.river.slice(3, -4);
  const waves = Array.from({ length: 26 }, (_, i) => {
    const c = g.coast[(i * 7) % g.coast.length];
    return { x: c.x + sd.x * (70 + ((i * 53) % 260)), y: c.y + sd.y * (70 + ((i * 53) % 260)), ph: i * 1.7 };
  }).filter((p) => p.x > 60 && p.y > 60 && p.x < g.w - 60 && p.y < g.h - 60);
  const cloudSet = [0, 1, 2].map((i) => ({ y: g.h * (0.2 + 0.3 * i), speed: 14 + 6 * i, w: 300 + 80 * i, x0: i * 900 }));
  const smokers: KPoint[] = [
    ...CHIMNEYS.home.map((p) => ({ x: g.home.x + p.x, y: g.home.y + p.y })),
    ...(Object.keys(g.towns) as TownKind[]).flatMap((k) => CHIMNEYS[k].map((p) => ({ x: g.towns[k].x + p.x, y: g.towns[k].y + p.y }))),
  ];
  const flagSet = (Object.entries(FLAGS) as [TownKind | 'home', { x: number; y: number; color: number }[]][]).flatMap(([k, list]) =>
    list.map((f) => { const at = k === 'home' ? g.home : g.towns[k]; return { x: at.x + f.x, y: at.y + f.y, color: f.color }; }));

  const animate = (st: GameState) => {
    const t = time / 1000;
    // the caravans on their way: a cart on the road, a barge on the river
    carts.clear();
    const now = dayOf(st.tick) + (st.tick % TICKS_PER_DAY) / TICKS_PER_DAY;
    for (const c of caravansOf(st)) {
      const at = caravanAt(c, now), line = c.route === 'river' ? g.river : g.roads[c.town];
      const p = pointAlong(line, at.leg === 'out' ? at.t : 1 - at.t);
      if (c.route === 'river') ship(carts, p.x, p.y - 4, 0.9); else cart(carts, p.x, p.y);
    }
    // the army marching on a town (or camped before it)
    const war = st.kingdom?.campaign;
    if (war) {
      const t = war.stage === 'march' ? Math.min(1, (now - war.depart) / Math.max(1, war.arrive - war.depart)) : 0.92;
      const p = pointAlong(g.roads[war.town], t);
      for (let k = 0; k < 5; k++) {
        const x = p.x - 18 + k * 9, y = p.y + (k % 2) * 5;
        carts.moveTo(x, y).lineTo(x, y - 14).stroke({ width: 1.4, color: K.ink });
        carts.circle(x, y - 16, 3).fill(0xe8b98f).stroke({ width: 1, color: K.ink });
        carts.rect(x - 3, y - 12, 6, 9).fill(0x3a4a6a);
        carts.moveTo(x + 3, y - 2).lineTo(x + 5, y - 26).stroke({ width: 1, color: 0x9aa2ab });
      }
      carts.moveTo(p.x - 24, p.y + 2).lineTo(p.x - 24, p.y - 34).stroke({ width: 2, color: K.ink });
      carts.poly([p.x - 24, p.y - 34, p.x - 4, p.y - 29, p.x - 24, p.y - 22]).fill(K.banner).stroke({ width: 1, color: K.ink });
    }
    water.clear();
    for (const w of waves) {
      const drift = Math.sin(t * 0.5 + w.ph) * 10, a = 0.35 + 0.25 * Math.sin(t * 0.8 + w.ph);
      const x = w.x + along.x * drift, y = w.y + along.y * drift;
      water.moveTo(x - along.x * 18, y - along.y * 18).quadraticCurveTo(x - sd.x * 8, y - sd.y * 8, x + along.x * 18, y + along.y * 18).stroke({ width: 2, color: K.ink, alpha: a * 0.6 });
    }
    // the current runs down to the sea
    // (not over the towns at either end)
    dashed(water, current, 10, 26, t * 30).stroke({ width: 3, color: K.riverLight, alpha: 0.9, cap: 'round' });
    clouds.clear();
    for (const c of cloudSet) {
      const span = g.w + c.w * 2, x = ((c.x0 + t * c.speed) % span) - c.w;
      clouds.ellipse(x, c.y, c.w, c.w * 0.35).fill({ color: 0x3a2a1a, alpha: 0.06 }).ellipse(x + c.w * 0.4, c.y - c.w * 0.12, c.w * 0.6, c.w * 0.25).fill({ color: 0x3a2a1a, alpha: 0.04 });
    }
    smoke.clear();
    smokers.forEach((p, i) => {
      for (let k = 0; k < 3; k++) {
        const life = ((t * 0.35 + k / 3 + i * 0.13) % 1);
        smoke.circle(p.x + Math.sin(t + k + i) * 6 + life * 14, p.y - life * 60, 5 + life * 10).fill({ color: 0x8a8580, alpha: 0.35 * (1 - life) });
      }
    });
    // a ship sails back and forth off the port
    boat.clear();
    // the league's cog on its sea route, from our port by the island to the harbour of the kingdom by the sea, and back
    if (hanseShown) { const u = (Math.sin(t * 0.05) + 1) / 2, p = pointAlong(g.hanse.route, u); ship(boat, p.x, p.y - 6, 1.1); }
    const off = Math.sin(t * 0.08) * 220, bx = g.towns.port.x + sd.x * 220 + along.x * off, by = g.towns.port.y + sd.y * 220 + along.y * off;
    ship(boat, bx, by, 1.3);
    boat.scale.x = 1;
    flags.clear();
    for (const f of flagSet) {
      const wave = Math.sin(t * 3 + f.x) * 4;
      flags.poly([f.x, f.y, f.x + 26, f.y + 5 + wave, f.x + 22, f.y + 10 + wave * 0.5, f.x + 28, f.y + 15 + wave, f.x, f.y + 18]).fill(f.color).stroke({ width: 1.5, color: K.ink, join: 'round' });
    }
  };

  window.addEventListener('resize', () => { if (container.visible) { const c = camera.screenToWorld(app.canvas.clientWidth / 2, app.canvas.clientHeight / 2); camera.centerOn(c.x, c.y); } });

  let first = true;
  return {
    container, camera,
    setShown(on, bars = { top: 0, bottom: 0 }) {
      container.visible = on;
      camera.active = on;
      if (on && first) {
        first = false;
        const f = framing([g.home, ...Object.values(g.towns)], { w: app.canvas.clientWidth, h: app.canvas.clientHeight, ...bars });
        camera.setZoom(f.zoom);
        camera.centerOn(f.x, f.y);
      }
    },
    shown: () => container.visible,
    update(st, frame) {
      time += frame.dtMs;
      if (!still || ++frames % 30 === 0) { rebuild(st); arms.set(st.arms, st.rank); }
      animate(st);
    },
    pick(p) {
      const d = (q: KPoint) => Math.hypot(p.x - q.x, p.y - (q.y - 30));
      if (d(g.home) < TOWN_HIT) return 'home';
      for (const k of Object.keys(g.towns) as TownKind[]) if (d(g.towns[k]) < TOWN_HIT) return { town: k };
      if (hanseShown) for (const k of ['island', 'foreign'] as const) if (d(g.hanse[k]) < TOWN_HIT) return { hanse: k };
      const i = g.sites.findIndex((q) => d(q) < SITE_HIT);
      return i >= 0 ? { site: i } : null;
    },
    // the middle of the drawing (above the point it stands on), where a tap hits it
    worldOf: (target) => { const q = target === 'home' ? g.home : typeof target === 'number' ? g.sites[target] : g.towns[target]; return { x: q.x, y: q.y - 30 }; },
  };
}
