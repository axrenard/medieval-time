import { Application } from 'pixi.js';
import { t } from './i18n/t';
import { createView } from './render/view';
import { C } from './render/palette';
import { dayFraction } from './sim/calendar';
import { newGame } from './sim/state';

document.title = t('game.title');
const params = new URLSearchParams(location.search);

async function boot() {
  const app = new Application();
  await app.init({ resizeTo: window, background: C.background, antialias: true, autoDensity: true, resolution: Math.min(devicePixelRatio, 2) });
  document.getElementById('game')!.appendChild(app.canvas);
  const state = newGame(Number(params.get('seed') ?? 1));
  state.tick = Number(params.get('tick') ?? 0);
  const view = createView(app, state);
  if (params.has('zoom')) view.camera.setZoom(Number(params.get('zoom')));
  app.ticker.add((tk) => view.update(state, { dtMs: tk.deltaMS, dayFraction: dayFraction(state.tick) }));
}

boot();
