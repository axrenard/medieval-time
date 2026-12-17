import { Application } from 'pixi.js';
import { t } from '../i18n/t';
import { tileToScreen } from '../render/iso';
import { C } from '../render/palette';
import { createView, type GameView } from '../render/view';
import { createKingdomView, type KingdomTarget, type KingdomView } from '../render/kingdom/view';
import type { MapNames } from '../render/kingdom/draw';
import { ensureKingdom } from '../sim/kingdom';
import { villageAt } from '../sim/domain';
import { foreignLabel, hanseRealmLabel } from '../ui/kingdom';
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
import { createAutosaver, createStore, LAST_KEY, loadAchievements, peekSlot, probeStorage, saveAchievements, slotKey, SLOTS } from '../sim/save';
import { newlyEarned } from '../sim/achievements';
import { askHome } from '../ui/home';
import { newGame } from '../sim/state';
import { step } from '../sim/tick';
import { syncCourt } from '../net/court';
import { courtError } from '../ui/court';
import type { BuildingType, GameState, TownKind, Weather } from '../sim/types';
import { mountUi, type Ui } from '../ui';
import { askFounding } from '../ui/foundModal';
import { advance, type Speed } from './clock';

const UI_EVERY_MS = 150;
/** A reload asked by the game itself (« Recharger ») skips the home page: the slot to go back into. */
const RESUME_KEY = 'medieval-time/resume';
const sessionGet = (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } };
const sessionSet = (k: string, v: string | null) => { try { if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch { /* private mode */ } };

/** What the kingdom map writes (the town's name, the towns', the villages of the domain). */
const mapNames = (s: GameState): MapNames => ({
  home: s.hamletName, sea: t('kingdom.sea'), title: t('kingdom.title', { lord: s.lord.name }), foreign: foreignLabel(s.kingdom!.foreign),
  towns: Object.fromEntries(s.kingdom!.towns.map((x) => [x.kind, x.name])) as Record<TownKind, string>,
  sites: Array.from({ length: 6 }, (_, i) => villageAt(s, i)?.name ?? null),
  hanse: s.kingdom!.hanse ? { island: s.kingdom!.hanse.island, foreign: s.kingdom!.hanse.foreign, realm: hanseRealmLabel(s) } : null,
});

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
  const storage = params.has('seed') ? null : probeStorage(() => window.localStorage);
  // The home page chooses the slot: a game to play on, or a new one (a reload the game asked for goes straight back in).
  let slot = 1, fresh = false;
  if (storage) {
    const again = Number(sessionGet(RESUME_KEY));
    sessionSet(RESUME_KEY, null);
    if (SLOTS.includes(again as 1)) slot = again;
    else ({ slot, fresh } = await askHome(uiRoot, SLOTS.map((n) => peekSlot(storage, n)), Number(storage.getItem(LAST_KEY)) || null, loadAchievements(storage)));
    try { storage.setItem(LAST_KEY, String(slot)); } catch { /* only a convenience */ }
  }
  const store = createStore(storage, slotKey(slot));
  const loaded = storage && !fresh ? store.load() : null;
  const unusable = loaded === 'corrupt' || loaded === 'outdated';
  const seed = Math.floor(Math.random() * 2 ** 31);
  const state: GameState = params.has('seed') ? debugGame(params)
    : loaded && !unusable ? loaded
    : newGame(seed, await askFounding(uiRoot)); // no hamlet yet: name it first
  const backupKept = unusable && store.save(state); // saving keeps a backup copy of the unusable save
  // a new game takes its slot at once (the home page shows it, the old game there is gone)
  if (fresh) store.save(state);

  const app = new Application();
  await app.init({ resizeTo: window, background: C.background, antialias: true, autoDensity: true, resolution: Math.min(devicePixelRatio, 2) });
  gameRoot.appendChild(app.canvas);

  let speed: Speed = 1;
  let acc = 0;
  let leaving = false;
  // the game opened in two tabs: the last one opened plays and saves, the other stops saving (it would overwrite it)
  const tabId = Math.random().toString(36).slice(2), ownerKey = `${slotKey(slot)}/tab`;
  let elsewhere = false;
  if (storage) try { storage.setItem(ownerKey, tabId); } catch { /* not kept: no guard */ }
  let pausedBy: Speed | null = null; // the speed the player had when an event paused the game
  let lastRun: Speed = 1; // the speed before the last pause, that the space bar starts again
  let sinceUi = UI_EVERY_MS;
  const view: GameView = createView(app, state);
  // the kingdom map: made the first time it is opened (a town only), then shown instead of the village
  let kingdom: KingdomView | null = null;
  const showKingdom = (on: boolean) => {
    if (on) {
      ensureKingdom(state);
      if (!state.kingdom) return;
      if (!kingdom) {
        const k = createKingdomView(app, state, mapNames);
        k.camera.onTap((_, world) => ui.handleKingdomTap(k.pick(world)));
        kingdom = k;
      }
    }
    // the first view of the map frames the towns between the top bar and the bottom bar
    const r = app.canvas.getBoundingClientRect();
    const hud = uiRoot.querySelector('.hud')?.getBoundingClientRect(), bar = uiRoot.querySelector('nav.bar')?.getBoundingClientRect();
    kingdom?.setShown(on, { top: hud ? Math.max(0, hud.bottom - r.top) : 0, bottom: bar ? Math.max(0, r.bottom - bar.top) : 0 });
    view.setShown(!on);
    ui.update(state);
  };
  if (params.has('zoom')) view.camera.setZoom(Number(params.get('zoom')));

  const ui: Ui = mountUi(uiRoot, {
    getState: () => state,
    setSpeed: (s) => { if (s === 0 && speed > 0) lastRun = speed; speed = s; ui.update(state); },
    getSpeed: () => speed,
    // a save asked by hand takes the slot back from another tab
    saveNow: () => { if (elsewhere) { void askBack(); return false; } return !state.ended && store.save(state); },
    slot: storage ? slot : null,
    toHome: () => {
      // the game is saved first (not an ended one: its last living save stays), then the home page comes back
      if (!state.ended && !elsewhere) store.save(state);
      leaving = true; // the reload fires visibilitychange: no second save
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
    achievements: () => (storage ? loadAchievements(storage) : {}),
    toggleKingdom: () => showKingdom(!kingdom?.shown()),
    kingdomShown: () => !!kingdom?.shown(),
    reloadLastSave: () => {
      const saved = store.load();
      if (!saved || typeof saved === 'string') return false;
      leaving = true;
      sessionSet(RESUME_KEY, String(slot));
      location.reload();
      return true;
    },
  }, view);
  view.camera.onTap((tile, world) => ui.handleTap(tile, world));
  if (unusable) ui.toast(t(!backupKept ? 'ui.autosaveFailed' : loaded === 'outdated' ? 'ui.outdatedSave' : 'ui.corruptSave'));
  const autosaver = createAutosaver(store, () => ui.toast(t('ui.autosaveFailed')));
  // A hamlet that has ended is never saved: the last save where it lived stays there to reload.
  const autosave = () => { if (store.available && !state.ended && !elsewhere) autosaver(state); };
  // the slot taken by another tab: time stays stopped here; « La reprendre ici » loads the last save (the other tab's) again
  let asking = false;
  const askBack = async () => {
    if (asking) return;
    asking = true;
    if (speed > 0) lastRun = speed;
    speed = 0;
    ui.update(state);
    const back = await ui.ctx.confirm(t('ui.openElsewhere'), t('ui.resumeHere'));
    asking = false;
    if (!back) return;
    leaving = true;
    sessionSet(RESUME_KEY, String(slot));
    location.reload();
  };
  window.addEventListener('storage', (e) => {
    if (!storage || e.key !== ownerKey || e.newValue === tabId || elsewhere) return;
    elsewhere = true;
    void askBack();
  });
  // the achievements (none in a debug game): checked each new day, announced when won
  const won = storage ? loadAchievements(storage) : {};
  const checkAchievements = () => {
    if (!storage) return;
    const got = newlyEarned(state, won);
    if (!got.length) return;
    for (const id of got) { won[id] = new Date().toISOString().slice(0, 10); ui.toast(t('ach.won', { title: t(`ach.${id}.title`) }), 'ach'); }
    saveAchievements(storage, won);
  };
  checkAchievements();

  app.ticker.add((tk) => {
    // any way of starting time again (buttons, Space, an event closed) asks first while the game plays in another tab
    if (elsewhere && speed > 0) { lastRun = speed; speed = 0; void askBack(); }
    const r = advance(acc, tk.deltaMS, speed);
    acc = r.acc;
    let changed = false;
    // An open event (or the end) stops time: the player has to choose first.
    if (state.events.pending && pausedBy === null) { pausedBy = speed; speed = 0; }
    // a site finished (or gone) in the middle of a day shows at once, with its alert (Axel, 02/12)
    const sites = () => state.buildings.length * 10000 + state.buildings.reduce((n, b) => n + (b.built ? 1 : 0), 0);
    const before = sites();
    for (let i = 0; i < r.ticks && !state.events.pending && !state.ended; i++) {
      const res = step(state);
      if (res.newDay) changed = true;
      if (res.newSeason) autosave();
    }
    if (changed) checkAchievements();
    if (changed || sites() !== before) view.sync(state);
    const frame = { dtMs: tk.deltaMS, dayFraction: dayFraction(state.tick + acc) };
    if (kingdom?.shown()) kingdom.update(state, frame); else view.update(state, frame);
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
    // an event, a dialog or the end want an answer: Space keeps its own meaning there (press the focused choice)
    if (state.events.pending || state.ended || el?.closest?.('.modal')) return;
    e.preventDefault(); // elsewhere not a click on the button that has the focus
    if (speed > 0) { lastRun = speed; speed = 0; } else speed = lastRun;
    ui.update(state);
  });

  // the court of kings: what waits leaves, the court and its effects come back (every minute, and when the tab comes back)
  const courtTick = async () => {
    if (!state.court || elsewhere || state.ended) return;
    const r = await syncCourt(state);
    if (r.applied) { view.sync(state); autosave(); }
    for (const e of r.refusals) ui.toast(courtError(e));
    ui.update(state);
  };
  setInterval(() => { void courtTick(); }, 60_000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void courtTick(); });
  void courtTick();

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
      centerOn: (x: number, y: number) => { const p = tileToScreen(x + 0.5, y + 0.5); view.camera.centerOn(p.x, p.y); },
      fps: () => app.ticker.FPS,
      // the view redrawn from the state (after a change made by hand)
      sync: () => view.sync(state),
      // every look of the villagers, as pictures (a sheet of the characters)
      looks: async () => Object.fromEntries(await Promise.all(Object.entries(view.textures.villagers).map(async ([k, tex]) => [k, await app.renderer.extract.base64(tex.texture)] as const))),
      trigger: (id: string) => { trigger(state, id); ui.update(state); },
      kingdom: (on: boolean) => showKingdom(on),
      kingdomTap: (hit: Parameters<typeof ui.handleKingdomTap>[0]) => ui.handleKingdomTap(hit),
      scene: () => (kingdom?.shown() ? 'kingdom' : 'village'),
      zooms: () => ({ village: view.camera.zoom, kingdom: kingdom?.camera.zoom ?? null }),
      kingdomToClient: (target: KingdomTarget) => {
        const p = kingdom!.worldOf(target), q = kingdom!.camera.worldToScreen(p.x, p.y), r = app.canvas.getBoundingClientRect();
        return { x: q.x + r.left, y: q.y + r.top };
      },
      endNow: () => { state.villagers = []; endChronicle(state); ui.update(state); },
    };
  }
}
