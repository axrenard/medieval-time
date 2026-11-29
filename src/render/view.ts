import { Container, type Application } from 'pixi.js';
import { dayOf, seasonOf, type Season } from '../sim/calendar';
import type { GameState } from '../sim/types';
import { Camera } from './camera';
import { tileToScreen } from './iso';
import { ObjectLayer } from './objects';
import { TerrainLayer } from './terrain';
import { createTextures, type Textures } from './textures';

export interface Frame { dtMs: number; dayFraction: number }

export interface GameView {
  camera: Camera;
  objects: ObjectLayer;
  textures: Textures;
  world: Container;
  /** Call after buildings change (placed, built, demolished). */
  sync(state: GameState): void;
  update(state: GameState, frame: Frame): void;
  destroy(): void;
}

export function createView(app: Application, state: GameState): GameView {
  const textures = createTextures(app.renderer);
  const world = new Container();
  const terrain = new TerrainLayer(state, textures);
  const objects = new ObjectLayer(state, textures);
  world.addChild(terrain.container, terrain.border, objects.container);
  app.stage.addChild(world);

  const camera = new Camera(app.canvas, world, state.map.size);
  const council = state.buildings.find((b) => b.type === 'council')!;
  const c = tileToScreen(council.x + 1, council.y + 1);
  camera.centerOn(c.x, c.y);

  let season: Season = seasonOf(dayOf(state.tick));
  let time = 0;
  const applySeason = (s: GameState) => {
    season = seasonOf(dayOf(s.tick));
    terrain.setWinter(season === 3);
    objects.setWinter(season === 3);
    objects.syncBuildings(s, season);
  };
  applySeason(state);
  window.addEventListener('resize', () => (camera.changed = true));

  return {
    camera, objects, textures, world,
    sync: (s) => objects.syncBuildings(s, season),
    update(s, frame) {
      time += frame.dtMs;
      if (seasonOf(dayOf(s.tick)) !== season) applySeason(s);
      if (camera.changed) {
        const v = camera.viewRect();
        terrain.cull(v);
        objects.cull(v);
        camera.changed = false;
      }
      terrain.animateWater(time);
      objects.sway(time);
    },
    destroy: () => world.destroy({ children: true }),
  };
}
