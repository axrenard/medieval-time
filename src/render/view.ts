import { Container, Graphics, type Application } from 'pixi.js';
import { dayOf, isNight, seasonOf, type Season } from '../sim/calendar';
import { occupancy } from '../sim/grid';
import { shownPaths } from '../sim/paths';
import { TOWN_GROUND } from './paths';
import { BUILDINGS } from '../content/buildings';
import { atLeast, type GameState, type Point, type Villager } from '../sim/types';
import { Camera } from './camera';
import { Effects } from './effects';
import { tileToScreen } from './iso';
import { lightAt } from './light';
import { ObjectLayer } from './objects';
import { TerrainLayer } from './terrain';
import { Visitors } from './visitors';
import { wayToSquare } from './visitorRoute';
import { createTextures, type Textures } from './textures';
import { lookOf, Walkers } from './walkers';

export interface Frame { dtMs: number; dayFraction: number }

export interface GameView {
  camera: Camera;
  textures: Textures;
  world: Container;
  /** Call after buildings or jobs change (placed, built, demolished, new day). */
  sync(state: GameState): void;
  update(state: GameState, frame: Frame): void;
  pickVillager(world: Point): number | null;
  /** The building drawn under a point of the world, the one in front first (null: none but flat ground). */
  pickBuilding(world: Point): number | null;
  /** The village shown, or put aside for the kingdom map (hidden, its camera asleep). */
  setShown(on: boolean): void;
  /** Shows or hides the fine lines of the tiles' grid. */
  setGrid(on: boolean): void;
  /** A villager as drawn on the map, in their clothes: a picture for a window (the event's speaker). */
  portrait(state: GameState, v: Villager): HTMLCanvasElement;
}

export function createView(app: Application, state: GameState): GameView {
  const textures = createTextures(app.renderer);
  // own render group: the camera's pan and zoom move it on the GPU, without touching its children's transforms
  const world = new Container({ isRenderGroup: true });
  const terrain = new TerrainLayer(state, textures);
  const objects = new ObjectLayer(state, textures);
  const walkers = new Walkers(objects.container, textures);
  // the people who come with events along the royal road; the barge of the port, on the water under the bridges
  const river = new Container();
  const visitors = new Visitors(objects.container, river, textures);
  const effects = new Effects(textures);
  // the palisade or the wall: its pieces are sorted with the buildings, trees and villagers
  terrain.fenceLayer = objects.container;
  terrain.drawBorder();
  // the grid of the tiles, for whoever has trouble seeing them (Axel, 02/12): fine lines over the ground, under the buildings
  const grid = new Graphics();
  grid.visible = false;
  let gridDrawn = false;
  world.addChild(terrain.container, river, terrain.paths, terrain.road, grid, terrain.border, objects.container, effects.smoke);
  app.stage.addChild(world, effects.sky);

  const camera = new Camera(app.canvas, world, state.map.size);
  const council = state.buildings.find((b) => b.type === 'council')!;
  const c = tileToScreen(council.x + 1, council.y + 1);
  camera.centerOn(c.x, c.y);

  let season: Season = seasonOf(dayOf(state.tick));
  let territoryRev = state.territoryRev, terrainRev = state.terrainRev;
  let time = 0;
  const sync = (s: GameState) => {
    objects.syncBuildings(s, season);
    terrain.drawBorder(); // a building raised or gone on the border opens or closes the wall
    const occ = occupancy(s);
    walkers.sync(s, occ);
    // the trail from the royal road to the square (the visitors take it): well trodden, drawn as three ways, the earth bands
    // pile up; four once the relay is raised and travellers come by
    const relay = s.buildings.find((b) => b.type === 'relay');
    const way = wayToSquare(s, occ);
    const trail = way ? Array<Point[]>(relay?.built && !relay.ruined ? 4 : 3).fill(way) : [];
    // the town buildings stand on the ways' ground, the country ones on the grass (Axel, 12/12)
    const plates = s.buildings.filter((b) => TOWN_GROUND.has(b.type) && !b.ruined).map((b) => ({ x: b.x, y: b.y, w: BUILDINGS[b.type].size[0], h: BUILDINGS[b.type].size[1] }));
    terrain.setPaths([...walkers.ways(), ...trail], atLeast(s.rank, 'bourg'), shownPaths(s), plates);
  };
  const applySeason = (s: GameState) => {
    season = seasonOf(dayOf(s.tick));
    terrain.setWinter(season === 3);
    objects.setWinter(season === 3);
    sync(s);
  };
  applySeason(state);
  window.addEventListener('resize', () => (camera.changed = true));

  return {
    camera, textures, world, sync,
    setGrid: (on) => {
      if (on && !gridDrawn) {
        gridDrawn = true;
        const n = state.map.size;
        for (let k = 0; k <= n; k++) {
          const a = tileToScreen(k, 0), b = tileToScreen(k, n), c = tileToScreen(0, k), d = tileToScreen(n, k);
          grid.moveTo(a.x, a.y).lineTo(b.x, b.y).moveTo(c.x, c.y).lineTo(d.x, d.y);
        }
        grid.stroke({ width: 1, color: 0x1e1a10, alpha: 0.28 });
      }
      grid.visible = on;
    },
    portrait: (s, v) => app.renderer.extract.canvas(textures.villagers[lookOf(s, v, textures.villagers, s.buildings.find((b) => b.id === v.home))].texture) as HTMLCanvasElement,
    update(s, frame) {
      time += frame.dtMs;
      if (seasonOf(dayOf(s.tick)) !== season) applySeason(s);
      if (s.territoryRev !== territoryRev) { territoryRev = s.territoryRev; terrain.redrawTerritory(); }
      if (s.terrainRev !== terrainRev) { terrainRev = s.terrainRev; terrain.redrawGround(); objects.clearNature(s); }
      if (camera.changed) {
        const v = camera.viewRect();
        terrain.cull(v);
        objects.cull(v);
        camera.changed = false;
      }
      world.tint = lightAt(frame.dayFraction);
      terrain.animateWater(time);
      objects.sway(time);
      walkers.update(s, frame.dtMs, frame.dayFraction, isNight(frame.dayFraction));
      visitors.update(s, frame.dtMs);
      effects.update(s, objects.chimneys, objects.fires, frame.dtMs, app.screen, season === 3);
    },
    // within a finger's reach on a touch screen, whatever the zoom
    pickVillager: (p) => walkers.pick(p, Math.max(12, (window.matchMedia?.('(pointer: coarse)').matches ? 24 : 14) / camera.zoom)),
    pickBuilding: (p) => objects.pickBuilding(p),
    setShown(on) { world.visible = on; effects.sky.visible = on; camera.active = on; camera.changed = true; },
  };
}
