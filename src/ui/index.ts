import './ui.css';
import { t } from '../i18n/t';
import type { GameView } from '../render/view';
import { occupancy } from '../sim/grid';
import { atLeast, type GameState, type Point } from '../sim/types';
import { mountBuildMenu } from './buildMenu';
import { mountChronicle } from './chronicle';
import { mountDiplomacy } from './diplomacy';
import { mountFestivals } from './festivals';
import { mountVillage } from './village';
import { mountKingdom } from './kingdom';
import { mountDomain } from './domain';
import { mountArmy } from './army';
import type { KingdomHit } from '../render/kingdom/view';
import { mountMarket } from './market';
import { mountCourt } from './court';
import { mountEndModal } from './endModal';
import { mountEventModal } from './eventModal';
import { mountTutorialCard } from './tutorialCard';
import type { UiContext } from './context';
import { h } from './dom';
import { icon, type IconName } from './icons';
import { mountHud } from './hud';
import { mountJobsPanel } from './jobsPanel';
import { mountMenu } from './menu';
import { mountGuide } from './guide';
import { mountAchievements } from './achievements';
import { confirmDialog, createPanel } from './panel';
import { mountPlacement } from './placement';
import { mountPathTool } from './pathTool';
import { canSound, theMusic } from '../audio/music';
import { mountToasts } from './toasts';
import { mountVillagers } from './villagers';

export type UiBase = Omit<UiContext, 'panel' | 'toast' | 'confirm' | 'startPlacement' | 'cancelPlacement' | 'startPathTool'>;

export interface Ui {
  update(state: GameState): void;
  handleTap(tile: Point, world: Point): void;
  /** a tap on the kingdom map: a town's card, a site's card, or back to our town */
  handleKingdomTap(hit: KingdomHit): void;
  toast(message: string, kind?: 'ach'): void;
  ctx: UiContext;
}

export function mountUi(root: HTMLElement, base: UiBase, view: GameView): Ui {
  root.replaceChildren();
  const panel = createPanel(root);
  const toasts = mountToasts(root);
  const ctx: UiContext = {
    ...base,
    panel,
    toast: toasts.push,
    confirm: (m, ok, danger) => confirmDialog(root, m, ok, danger),
    startPlacement: (type) => { pathTool.cancel(); placement.start(type); },
    cancelPlacement: () => placement.cancel(),
    startPathTool: (mode) => pathTool.start(mode),
  };
  const hud = mountHud(root, ctx, () => village.open());
  const build = mountBuildMenu(ctx);
  const jobs = mountJobsPanel(ctx);
  const villagers = mountVillagers(ctx);
  const guide = mountGuide(ctx);
  const achievements = mountAchievements(ctx);
  // the ambient music (Axel, 02/12): on unless the player cut it; it starts once the page has been touched (browsers ask so)
  const MUSIC_KEY = 'medieval-time/music', music = theMusic();
  let musicOn = true;
  try { musicOn = localStorage.getItem(MUSIC_KEY) !== '0'; } catch { /* a private window: on */ }
  // it may fail (no sound in this browser, the notes did not load): the menu then offers to start it again
  const playMusic = () => { music.start().catch((e) => { console.warn(e); musicOn = false; toasts.push(t('ui.music.failed')); }); };
  const startMusic = () => { if (musicOn) playMusic(); };
  if (canSound()) startMusic();
  else for (const ev of ['pointerdown', 'keydown'] as const) window.addEventListener(ev, startMusic, { once: true });
  // the tiles' grid: kept from one game to the next in this browser
  const GRID_KEY = 'medieval-time/grid';
  let gridOn = false;
  try { gridOn = localStorage.getItem(GRID_KEY) === '1'; } catch { /* a private window: the grid stays hidden */ }
  view.setGrid(gridOn);
  const menu = mountMenu(ctx, guide.open, achievements.open, {
    playing: () => musicOn,
    toggle: () => { musicOn = !musicOn; if (musicOn) playMusic(); else music.stop(); try { localStorage.setItem(MUSIC_KEY, musicOn ? '1' : '0'); } catch { /* not kept */ } return musicOn; },
  }, {
    shown: () => gridOn,
    toggle: () => { gridOn = !gridOn; view.setGrid(gridOn); try { localStorage.setItem(GRID_KEY, gridOn ? '1' : '0'); } catch { /* not kept */ } return gridOn; },
  });
  const placement = mountPlacement(root, ctx, view);
  const pathTool = mountPathTool(root, ctx, view);
  // a right click on the map leaves the tool or the placement under way (revue ergonomie, 11/12)
  view.camera.onSecondary(() => { pathTool.cancel(); placement.cancel(); });
  const chronicle = mountChronicle(ctx);
  const diplomacy = mountDiplomacy(ctx);
  const festivals = mountFestivals(ctx);
  const village = mountVillage(ctx);
  const market = mountMarket(ctx);
  const court = mountCourt(ctx);
  const kingdom = mountKingdom(ctx);
  const domain = mountDomain(ctx);
  const army = mountArmy(ctx);
  const tutorial = mountTutorialCard(root, ctx);
  const events = mountEventModal(root, ctx, (s, v) => view.portrait(s, v));
  const end = mountEndModal(root, ctx);

  // pages made of tabs: the villagers (their trades, then each of them), the village (figures, domain, market, council, chronicle)
  panel.definePage('villagers', t('ui.villagers'), [
    { id: 'jobs', label: t('tab.jobs'), open: jobs.open },
    { id: 'villagers', label: t('tab.people'), open: villagers.openList },
  ]);
  // the market goes with the diplomacy (trade), the feasts with the building (what the village raises)
  panel.definePage('diplomacy', t('ui.diplomacy'), [
    { id: 'diplomacy', label: t('tab.kingdom'), open: diplomacy.open },
    { id: 'market', label: t('tab.market'), open: market.open, shown: () => atLeast(ctx.getState().rank, 'bourg') },
    ...court.tabs,
  ]);
  panel.definePage('build', t('ui.build'), [
    { id: 'build', label: t('tab.buildings'), open: build.open },
    { id: 'festivals', label: t('tab.festivals'), open: festivals.open },
  ]);
  panel.definePage('village', t('ui.village'), [...village.tabs, domain.tab, army.tab, { id: 'chronicle', label: t('tab.chronicle'), open: chronicle.open }, village.lineageTab]);
  // the kingdom map, from the rank of town: the button swaps the views (and says where it leads back)
  const kingdomTxt = h('span', { class: 'txt' }, t('ui.kingdom'));
  const kingdomShort = h('span', { class: 'short' }, t('ui.short.kingdom'));
  const kingdomBtn = h('button', { class: 'btn', 'data-panel': 'kingdom', 'aria-label': t('ui.kingdom'), 'aria-pressed': 'false', hidden: true, onclick: () => { ctx.cancelPlacement(); ctx.toggleKingdom(); } }, icon('kingdom'), kingdomTxt, kingdomShort);
  const toggle = (id: string, open: () => void) => () => (panel.page() === id ? panel.close() : open());
  const btn = (id: IconName, label: string, open: () => void) =>
    h('button', { class: 'btn', 'data-panel': id, 'aria-label': label, onclick: toggle(id, open) }, icon(id), h('span', { class: 'txt' }, label), h('span', { class: 'short' }, t(`ui.short.${id}`)));
  root.append(h('nav', { class: 'bar frame' },
    btn('build', t('ui.build'), build.open),
    btn('villagers', t('ui.villagers'), jobs.open),
    btn('diplomacy', t('ui.diplomacy'), diplomacy.open),
    btn('village', t('ui.village'), village.open),
    kingdomBtn,
    btn('menu', t('ui.menu'), menu.open)));
  // Échap: an open page or a placement closes itself (above); otherwise the map leads back to the town, the town opens the menu
  // (not over an event or a dialog, which want an answer)
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented || root.querySelector('.modal')) return;
    if (ctx.kingdomShown()) ctx.toggleKingdom(); else menu.open();
  });
  root.classList.toggle('has-banner', !base.storageAvailable);
  if (!base.storageAvailable) root.append(h('div', { class: 'banner frame', role: 'note' }, t('ui.noStorage')));

  return {
    ctx,
    toast: toasts.push,
    update(s) {
      // first: a view that an event put aside comes back before the others refresh it
      events.update(s);
      hud.update(s);
      build.update(s);
      jobs.update(s);
      villagers.update();
      placement.update(s);
      chronicle.update(s);
      diplomacy.update(s);
      festivals.update(s);
      village.update(s);
      market.update(s);
      court.update(s);
      kingdom.update(s);
      domain.update(s);
      army.update(s);
      const town = atLeast(s.rank, 'city'), on = town && ctx.kingdomShown();
      kingdomBtn.hidden = !town;
      kingdomBtn.setAttribute('aria-pressed', String(on));
      const label = t(on ? 'ui.backToTown' : 'ui.kingdom');
      if (kingdomTxt.textContent !== label) { kingdomTxt.textContent = label; kingdomBtn.setAttribute('aria-label', label); }
      tutorial.update(s);
      toasts.update(s);
      end.update(s);
    },
    handleKingdomTap(hit) {
      if (events.isOpen() || ctx.getState().ended || !hit) return;
      if (hit === 'home') return ctx.toggleKingdom();
      if ('town' in hit) kingdom.showTown(hit.town); else if ('hanse' in hit) kingdom.showHanse(hit.hanse); else kingdom.showSite(hit.site);
    },
    handleTap(tile, world) {
      if (events.isOpen() || ctx.getState().ended) return;
      if (pathTool.handleTap(tile)) return;
      if (placement.handleTap(tile)) return;
      const villager = view.pickVillager(world);
      if (villager !== null) return villagers.showVillager(villager);
      const s = ctx.getState();
      if (tile.x < 0 || tile.y < 0 || tile.x >= s.map.size || tile.y >= s.map.size) return;
      const id = view.pickBuilding(world) ?? occupancy(s)[tile.y * s.map.size + tile.x];
      if (id !== -1) villagers.showBuilding(id);
    },
  };
}
