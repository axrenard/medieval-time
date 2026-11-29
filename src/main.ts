import { Application } from 'pixi.js';
import { t } from './i18n/t';
import { createView } from './render/view';
import { C } from './render/palette';
import { findSpot, placeBuilding } from './sim/build';
import { dayFraction } from './sim/calendar';
import { occupancy } from './sim/grid';
import { assignWorkers, setJobTarget } from './sim/jobs';
import { newGame } from './sim/state';
import type { Weather } from './sim/types';

document.title = t('game.title');
const params = new URLSearchParams(location.search);

async function boot() {
  const app = new Application();
  await app.init({ resizeTo: window, background: C.background, antialias: true, autoDensity: true, resolution: Math.min(devicePixelRatio, 2) });
  document.getElementById('game')!.appendChild(app.canvas);
  const state = newGame(Number(params.get('seed') ?? 1));
  state.tick = Number(params.get('tick') ?? 0);
  if (params.has('weather')) state.weather = params.get('weather') as Weather;
  if (params.has('demo')) {
    // debug: a small working hamlet, to look at the animations
    for (const type of ['field', 'woodcutter', 'hunter', 'hut', 'well', 'quarry'] as const) {
      const p = findSpot(state, type);
      if (p) placeBuilding(state, type, p.x, p.y)!.built = true;
    }
    const p = findSpot(state, 'chapel');
    if (p) placeBuilding(state, 'chapel', p.x, p.y);
    for (const [j, n] of [['farmer', 2], ['woodcutter', 2], ['hunter', 1], ['builder', 1]] as const) setJobTarget(state, j, n);
    assignWorkers(state, occupancy(state));
  }
  const view = createView(app, state);
  if (params.has('zoom')) view.camera.setZoom(Number(params.get('zoom')));
  app.ticker.add((tk) => view.update(state, { dtMs: tk.deltaMS, dayFraction: dayFraction(state.tick) }));
}

boot();
