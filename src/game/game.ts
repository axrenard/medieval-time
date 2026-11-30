import { Application } from 'pixi.js';
import { t } from '../i18n/t';
import { tileToScreen } from '../render/iso';
import { C } from '../render/palette';
import { createView, type GameView } from '../render/view';
import { findSpot, placeBuilding } from '../sim/build';
import { dayFraction } from '../sim/calendar';
import { occupancy } from '../sim/grid';
import { assignWorkers, setJobTarget } from '../sim/jobs';
import { addGrave, placeMark } from '../sim/marks';
import { pillage } from '../sim/ruins';
import { gainLand } from '../sim/territory';
import { EVENTS } from '../content/events';
import { endChronicle } from '../sim/chronicle';
import { dismiss, resolve, trigger } from '../sim/events';
import { createRng } from '../sim/rng';
import { createAutosaver, createStore, probeStorage } from '../sim/save';
import { newGame } from '../sim/state';
import { step } from '../sim/tick';
import type { BuildingType, GameState, Weather } from '../sim/types';
import { mountUi, type Ui } from '../ui';
import { askFounding } from '../ui/foundModal';
import { advance, type Speed } from './clock';

const UI_EVERY_MS = 150;

/** Debug helpers from the URL: ?seed= ?tick= ?weather= ?demo ?marks ?ruins ?vassal ?land (a fresh game, never the saved one). */
function debugGame(params: URLSearchParams): GameState {
  const s = newGame(Number(params.get('seed') ?? 1));
  s.tick = Number(params.get('tick') ?? 0);
  if (params.has('weather')) s.weather = params.get('weather') as Weather;
  if (params.has('demo')) {
    for (const type of ['field', 'woodcutter', 'hunter', 'hut', 'well', 'quarry'] as const) {
      const p = findSpot(s, type);
      if (p) placeBuilding(s, type, p.x, p.y)!.built = true;
    }
    for (const [j, n] of [['farmer', 2], ['woodcutter', 2], ['hunter', 1]] as const) setJobTarget(s, j, n);
    assignWorkers(s, occupancy(s));
  }
  if (params.has('ruins')) pillage(s, createRng(1), 2);
  if (params.has('vassal')) s.vassalOf = 0;
  if (params.has('land')) gainLand(s, 40, 'common');
  if (params.has('marks')) {
    for (let i = 0; i < 7; i++) addGrave(s);
    placeMark(s, 'pillory');
    placeMark(s, 'gallows');
  }
  return s;
}

export async function startGame(gameRoot: HTMLElement, uiRoot: HTMLElement): Promise<void> {
  const params = new URLSearchParams(location.search);
  // Debug games (?seed=) never touch the real save.
  const store = createStore(params.has('seed') ? null : probeStorage(() => window.localStorage));
  const loaded = params.has('seed') ? null : store.load();
  const unusable = loaded === 'corrupt' || loaded === 'outdated';
  const seed = Math.floor(Math.random() * 2 ** 31);
  const state: GameState = params.has('seed') ? debugGame(params)
    : loaded && !unusable ? loaded
    : newGame(seed, await askFounding(uiRoot)); // no hamlet yet: name it first
  const backupKept = unusable && store.save(state); // saving keeps a backup copy of the unusable save

  const app = new Application();
  await app.init({ resizeTo: window, background: C.background, antialias: true, autoDensity: true, resolution: Math.min(devicePixelRatio, 2) });
  gameRoot.appendChild(app.canvas);

  let speed: Speed = 1;
  let acc = 0;
  let leaving = false;
  let pausedBy: Speed | null = null; // the speed the player had when an event paused the game
  let lastRun: Speed = 1; // the speed before the last pause, that the space bar starts again
  let sinceUi = UI_EVERY_MS;
  const view: GameView = createView(app, state);
  if (params.has('zoom')) view.camera.setZoom(Number(params.get('zoom')));

  const ui: Ui = mountUi(uiRoot, {
    getState: () => state,
    setSpeed: (s) => { if (s === 0 && speed > 0) lastRun = speed; speed = s; ui.update(state); },
    getSpeed: () => speed,
    saveNow: () => !state.ended && store.save(state),
    newGame: () => {
      leaving = true; // the reload fires visibilitychange: the old hamlet must not be saved again
      store.clear();
      location.replace(location.pathname + location.search);
    },
    onStateChanged: () => { view.sync(state); ui.update(state); },
    storageAvailable: store.available,
    chooseEvent: (id) => {
      const rng = createRng(state.rng);
      resolve(state, rng, EVENTS, id);
      state.rng = rng.state();
      view.sync(state);
      ui.update(state);
    },
    closeEvent: () => {
      dismiss(state);
      if (pausedBy !== null && !state.events.pending) { speed = pausedBy; pausedBy = null; }
      view.sync(state);
      ui.update(state);
    },
    withRng: (fn) => {
      const rng = createRng(state.rng);
      const out = fn(rng);
      state.rng = rng.state();
      return out;
    },
    reloadLastSave: () => {
      const saved = store.load();
      if (!saved || typeof saved === 'string') return false;
      leaving = true;
      location.reload();
      return true;
    },
  }, view);
  view.camera.onTap((tile, world) => ui.handleTap(tile, world));
  if (unusable) ui.toast(t(!backupKept ? 'ui.autosaveFailed' : loaded === 'outdated' ? 'ui.outdatedSave' : 'ui.corruptSave'));
  const autosaver = createAutosaver(store, () => ui.toast(t('ui.autosaveFailed')));
  // A hamlet that has ended is never saved: the last save where it lived stays there to reload.
  const autosave = () => { if (store.available && !state.ended) autosaver(state); };

  app.ticker.add((tk) => {
    const r = advance(acc, tk.deltaMS, speed);
    acc = r.acc;
    let changed = false;
    // An open event (or the end) stops time: the player has to choose first.
    if (state.events.pending && pausedBy === null) { pausedBy = speed; speed = 0; }
    for (let i = 0; i < r.ticks && !state.events.pending && !state.ended; i++) {
      const res = step(state);
      if (res.newDay) changed = true;
      if (res.newSeason) autosave();
    }
    if (changed) view.sync(state);
    view.update(state, { dtMs: tk.deltaMS, dayFraction: dayFraction(state.tick + acc) });
    sinceUi += tk.deltaMS;
    if (sinceUi >= UI_EVERY_MS || r.ticks > 0) { ui.update(state); sinceUi = 0; }
  });

  // Hidden tab: save, pause, stop drawing (phones kill background tabs without warning).
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (!leaving) autosave();
      if (speed > 0) lastRun = speed;
      speed = 0;
      app.ticker.stop();
    } else {
      app.ticker.start();
      ui.update(state);
    }
  });

  // The space bar pauses the game, or starts it again at the speed it had (not while an event waits, nor while typing).
  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
    const el = e.target as HTMLElement | null;
    if (el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))) return;
    e.preventDefault(); // not a click on the button that has the focus
    if (state.events.pending || state.ended) return;
    if (speed > 0) { lastRun = speed; speed = 0; } else speed = lastRun;
    ui.update(state);
  });

  if (params.has('debug')) {
    (window as unknown as { __mt: unknown }).__mt = {
      state: () => state,
      findSpot: (type: BuildingType) => findSpot(state, type),
      tileToClient: (x: number, y: number) => {
        const p = tileToScreen(x + 0.5, y + 0.5), s = view.camera.worldToScreen(p.x, p.y);
        const r = app.canvas.getBoundingClientRect();
        return { x: s.x + r.left, y: s.y + r.top };
      },
      setSpeed: (s: Speed) => { speed = s; },
      fps: () => app.ticker.FPS,
      trigger: (id: string) => { trigger(state, id); ui.update(state); },
      endNow: () => { state.villagers = []; endChronicle(state); ui.update(state); },
    };
  }
}
