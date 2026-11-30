// The kingdom map as a second scene in the same PixiJS application: shown instead of the village, with its own camera.
// Moving things: waves, the river's current, cloud shadows, smoke over the towns, a ship off the port, banners.
import { Container, Graphics, type Application } from 'pixi.js';
import { dayOf, seasonOf, type Season } from '../../sim/calendar';
import type { GameState, TownKind } from '../../sim/types';
import { Camera } from '../camera';
import type { Frame } from '../view';
import { CHIMNEYS, dashed, drawMap, FLAGS, K, ship, type MapNames } from './draw';
import { geography, type KPoint } from './geography';

export type KingdomHit = { town: TownKind } | { site: number } | 'home' | null;
export type KingdomTarget = TownKind | number | 'home';

export interface KingdomView {
  container: Container;
  camera: Camera;
  setShown(on: boolean): void;
  shown(): boolean;
  update(s: GameState, frame: Frame): void;
  pick(world: KPoint): KingdomHit;
  worldOf(target: KingdomTarget): KPoint;
}

const TOWN_HIT = 60, SITE_HIT = 40;

export function createKingdomView(app: Application, s: GameState, names: (s: GameState) => MapNames): KingdomView {
  const g = geography(s.seed, s.map);
  const container = new Container();
  container.visible = false;
  app.stage.addChild(container);
  const camera = new Camera(app.canvas, container, s.map.size, { l: 0, t: 0, r: g.w, b: g.h }, [0.2, 2]);
  camera.active = false;
  // as much of the map as the screen holds, but never so small that the names cannot be read
  const fit = () => Math.min(0.9, Math.max(0.3, 1.15 * Math.min(app.canvas.clientWidth / g.w, app.canvas.clientHeight / g.h)));

  let still: Container | null = null, key = '', frames = 0, time = 0;
  const moving = new Container();
  const water = new Graphics(), clouds = new Graphics(), smoke = new Graphics(), boat = new Graphics(), flags = new Graphics();
  moving.addChild(water, boat, smoke, flags, clouds);
  container.addChild(moving);

  const rebuild = (st: GameState) => {
    const season: Season = seasonOf(dayOf(st.tick));
    const n = names(st);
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

  const animate = () => {
    const t = time / 1000;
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
    setShown(on) {
      container.visible = on;
      camera.active = on;
      if (on && first) { first = false; camera.setZoom(fit()); camera.centerOn(g.home.x, g.home.y); }
    },
    shown: () => container.visible,
    update(st, frame) {
      time += frame.dtMs;
      if (!still || ++frames % 30 === 0) rebuild(st);
      animate();
    },
    pick(p) {
      const d = (q: KPoint) => Math.hypot(p.x - q.x, p.y - (q.y - 30));
      if (d(g.home) < TOWN_HIT) return 'home';
      for (const k of Object.keys(g.towns) as TownKind[]) if (d(g.towns[k]) < TOWN_HIT) return { town: k };
      const i = g.sites.findIndex((q) => d(q) < SITE_HIT);
      return i >= 0 ? { site: i } : null;
    },
    // the middle of the drawing (above the point it stands on), where a tap hits it
    worldOf: (target) => { const q = target === 'home' ? g.home : typeof target === 'number' ? g.sites[target] : g.towns[target]; return { x: q.x, y: q.y - 30 }; },
  };
}
