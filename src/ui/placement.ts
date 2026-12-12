import { Sprite } from 'pixi.js';
import { BUILDINGS } from '../content/buildings';
import { t } from '../i18n/t';
import { tileToScreen } from '../render/iso';
import type { GameView } from '../render/view';
import { bridgeSpan, canPlace, placeBuilding } from '../sim/build';
import { forestFactor } from '../sim/economy';
import { occupancy } from '../sim/grid';
import { assignWorkers } from '../sim/jobs';
import { dayOf, seasonOf } from '../sim/calendar';
import type { BuildingType, GameState, Point, Resource } from '../sim/types';
import { costNodes } from './icons';
import type { UiContext } from './context';
import { h, setText } from './dom';

const OK_TINT = 0x9dff9d, BAD_TINT = 0xff8080;

/** Building placement with a green/red ghost. Mouse: hover then click. Touch: tap to move the ghost, tap again to build. */
export function mountPlacement(root: HTMLElement, ctx: UiContext, view: GameView) {
  let type: BuildingType | null = null;
  let cachedOcc: Int32Array | null = null;
  const occ = () => (cachedOcc ??= occupancy(ctx.getState()));
  let at: Point | null = null;
  const ghost = new Sprite();
  ghost.alpha = 0.75;
  ghost.visible = false;
  view.world.addChild(ghost);

  const title = h('span', { class: 'name' });
  const reason = h('span', { class: 'reason', 'aria-live': 'polite' });
  // on a touch screen, « Construire » builds where the first touch put the building: no need to touch the very same
  // tile twice (Axel, 02/12); with a mouse the building follows the pointer and a click builds
  const touch = !!window.matchMedia?.('(pointer: coarse)').matches;
  const buildBtn = h('button', { class: 'btn', 'data-place-build': '', hidden: !touch, 'aria-disabled': 'true', onclick: () => build() }, t('ui.place.build'));
  const leave = h('button', { class: 'btn ghost', onclick: () => cancel() }, t('ui.cancel'));
  const banner = h('div', { class: 'placing frame', hidden: true },
    h('span', {}, title, h('br'), reason), leave, buildBtn);
  root.append(banner);

  const topLeft = (tile: Point, tp: BuildingType): Point => {
    const [w, hh] = BUILDINGS[tp].size;
    return { x: tile.x - Math.floor((w - 1) / 2), y: tile.y - Math.floor((hh - 1) / 2) };
  };

  function moveGhost(tile: Point) {
    if (!type) return;
    const s = ctx.getState();
    at = topLeft(tile, type);
    const season = seasonOf(dayOf(s.tick));
    // a bridge: shown across the river from the bank pointed at, when it can go there
    const span = BUILDINGS[type].placement === 'river' ? bridgeSpan(s, at.x, at.y, occ()) : null;
    const tex = span ? view.textures.bridge(type === 'bridge', span, season === 3) : view.textures.buildings[season][type];
    ghost.texture = tex.texture;
    ghost.pivot.set(tex.pivot.x, tex.pivot.y);
    const p = tileToScreen(at.x, at.y);
    ghost.position.set(p.x, p.y);
    ghost.visible = true;
    const check = canPlace(s, type, at.x, at.y, occ());
    ghost.tint = check.ok ? OK_TINT : BAD_TINT;
    buildBtn.setAttribute('aria-disabled', String(!check.ok));
    // a woodcutter or a hunter works only as well as the forest around: say so before it is placed
    const forest = type === 'woodcutter' || type === 'hunter' ? ` · ${t('ui.place.forest', { pct: Math.round(forestFactor(s, { id: -1, type, x: at.x, y: at.y, built: false, progress: 0 }) * 100) })}` : '';
    setText(reason, (check.ok ? t(touch ? 'ui.place.touchBtn' : 'ui.place.touch') : t(`place.reason.${check.reason}`)) + forest);
  }

  function start(tp: BuildingType) {
    cachedOcc = null;
    type = tp;
    at = null;
    ctx.panel.close();
    title.replaceChildren(`${t('ui.place.hint', { building: t(`building.${tp}.name`) })} `, costNodes(BUILDINGS[tp].cost));
    setText(reason, t(touch ? 'ui.place.where' : 'ui.place.touch'));
    setText(leave, t('ui.cancel'));
    buildBtn.setAttribute('aria-disabled', 'true');
    banner.hidden = false;
  }

  /** Builds where the building stands now (the second touch, or « Construire »). */
  function build(): void {
    if (!type || !at) return;
    const s = ctx.getState();
    const check = canPlace(s, type, at.x, at.y);
    if (!check.ok) { setText(reason, t(`place.reason.${check.reason}`)); return; }
    placeBuilding(s, type, at.x, at.y);
    assignWorkers(s, occupancy(s)); // free hands start building at once
    ctx.onStateChanged();
    // one more of the same, until « Terminé » (revue ergonomie, 11/12); a unique building is done at once
    if (BUILDINGS[type].unique) { cancel(); return; }
    cachedOcc = null;
    at = null;
    ghost.visible = false;
    buildBtn.setAttribute('aria-disabled', 'true');
    setText(leave, t('ui.done'));
    const short = (Object.entries(BUILDINGS[type].cost) as [Resource, number][]).some(([r, n]) => s.res[r] < n);
    setText(reason, t(short ? 'ui.place.noMore' : 'ui.place.again'));
  }

  function cancel() {
    type = null;
    at = null;
    ghost.visible = false;
    banner.hidden = true;
  }

  view.camera.onHover((tile) => { if (type && tile) moveGhost(tile); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && type && !root.querySelector('.modal')) { e.preventDefault(); cancel(); } });

  return {
    start,
    cancel,
    active: () => type !== null,
    /** Returns true when the tap was used by placement. */
    handleTap(tile: Point): boolean {
      if (!type) return false;
      const target = topLeft(tile, type);
      if (!at || at.x !== target.x || at.y !== target.y) { moveGhost(tile); return true; }
      build();
      return true;
    },
    update(s: GameState) {
      if (!type || !at || !ghost.visible) return;
      const ok = canPlace(s, type, at.x, at.y, occ()).ok;
      ghost.tint = ok ? OK_TINT : BAD_TINT;
      buildBtn.setAttribute('aria-disabled', String(!ok));
    },
  };
}
