// The tools that shape the land (Axel, 02/12; revue ergonomie, 11/12): the path, the eraser and the clearing.
// Each works two ways: drag over the map (one finger, or the left button), or touch twice (the start then the end, one
// corner then the other). The path drawn by dragging follows the pointer; laid in two touches, it finds its own way round
// what stands there. With a mouse, releasing (or the second click) does it; on a touch screen a button confirms.
import { Graphics } from 'pixi.js';
import { CLEARING } from '../content/balance';
import { t } from '../i18n/t';
import { tileToScreen } from '../render/iso';
import type { GameView } from '../render/view';
import { clampArea, placeBuilding, planClearing } from '../sim/build';
import { occupancy } from '../sim/grid';
import { assignWorkers } from '../sim/jobs';
import { idx, T } from '../sim/map';
import { erasePaths, extendStroke, isPath, layPath, openAt, pathRoute } from '../sim/paths';
import type { GameState, Point } from '../sim/types';
import type { UiContext } from './context';
import { h, setText } from './dom';

export type PathMode = 'path' | 'erase' | 'clear';

const GREEN = 0x9dff9d, RED = 0xff8080, ORANGE = 0xffb347;

/** What a clearing over this rectangle would take: its sites, and the trees and rocks under them. */
function clearingOf(s: GameState, a: Point, b: Point) {
  const plan = planClearing(s, a, b);
  const tiles: Point[] = [];
  let trees = 0, rocks = 0;
  for (const q of plan) {
    const n = Number(q.type.slice(5));
    for (let y = q.y; y < q.y + n; y++) for (let x = q.x; x < q.x + n; x++) {
      const tt = s.map.terrain[idx(s.map, x, y)];
      if (tt === T.forest) trees++; else if (tt === T.rock) rocks++; else continue;
      tiles.push({ x, y });
    }
  }
  return { plan, tiles, trees, rocks };
}

export function mountPathTool(root: HTMLElement, ctx: UiContext, view: GameView) {
  let mode: PathMode | null = null;
  let from: Point | null = null;
  // a touch screen has no pointer to follow: the second touch (or the end of a drag) shows it, a button does it
  const touch = !!window.matchMedia?.('(pointer: coarse)').matches;
  let to: Point | null = null;
  /** a path drawn by dragging, tile by tile */
  let stroke: Point[] | null = null;
  let dragging = false;
  const preview = new Graphics();
  view.world.addChild(preview);

  const title = h('span', { class: 'name' });
  const reason = h('span', { class: 'reason', 'aria-live': 'polite' });
  const go = h('button', { class: 'btn', 'data-path-go': '', hidden: true, 'aria-disabled': 'true', onclick: () => { if (go.getAttribute('aria-disabled') !== 'true') commit(); } });
  const leave = h('button', { class: 'btn ghost', onclick: () => cancel() });
  const banner = h('div', { class: 'placing-path frame', 'data-path-tool': '', hidden: true },
    h('span', {}, title, h('br'), reason), leave, go);
  root.append(banner);

  const tile = (g: Graphics, p: Point) => {
    const a = tileToScreen(p.x, p.y), b = tileToScreen(p.x + 1, p.y), c = tileToScreen(p.x + 1, p.y + 1), d = tileToScreen(p.x, p.y + 1);
    g.poly([a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y]);
  };
  const outline = (a: Point, b: Point, color: number) => {
    const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x) + 1, y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y) + 1;
    const p = [tileToScreen(x0, y0), tileToScreen(x1, y0), tileToScreen(x1, y1), tileToScreen(x0, y1)];
    preview.poly(p.flatMap((q) => [q.x, q.y])).stroke({ width: 2, color });
  };
  /** The tiles the eraser would take between two corners. */
  const inRect = (a: Point, b: Point) => {
    const m = ctx.getState().map, out: Point[] = [];
    for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++)
      for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) if (isPath(m, x, y)) out.push({ x, y });
    return out;
  };
  const ready = (ok: boolean) => go.setAttribute('aria-disabled', String(!ok));
  /** the end of the rectangle, a clearing kept within its largest size */
  const corner = (p: Point) => (mode === 'clear' && from ? clampArea(from, p).b : p);

  /** What letting go (or the second touch) would do, shown on the map and in the banner. */
  function show() {
    preview.clear();
    if (!mode || !from) return;
    const s = ctx.getState();
    if (stroke) { // a path drawn by dragging: green where it can go, red where it cannot (left out)
      const occ = occupancy(s), good = stroke.filter((p) => openAt(s, occ, p.x, p.y)), bad = stroke.filter((p) => !openAt(s, occ, p.x, p.y));
      for (const p of good) tile(preview, p);
      if (good.length) preview.fill({ color: GREEN, alpha: 0.5 });
      for (const p of bad) tile(preview, p);
      if (bad.length) preview.fill({ color: RED, alpha: 0.5 });
      ready(good.length > 0);
      setText(reason, good.length ? t(touch && !dragging ? 'land.path.strokeTouch' : 'land.path.stroke', { n: good.length }) + (bad.length ? ` ${t('land.path.left', { n: bad.length })}` : '') : t('land.path.none'));
      return;
    }
    tile(preview, from);
    preview.fill({ color: mode === 'path' ? GREEN : mode === 'clear' ? ORANGE : RED, alpha: 0.5 });
    if (!to) return;
    const end = corner(to);
    if (mode === 'path') {
      const way = pathRoute(s, from, end);
      ready(!!way);
      if (!way) { setText(reason, t('land.path.none')); return; }
      for (const p of way) tile(preview, p);
      preview.fill({ color: GREEN, alpha: 0.5 });
      setText(reason, t(touch ? 'land.path.endTouch' : 'land.path.end', { n: way.length }));
    } else if (mode === 'erase') {
      outline(from, end, 0xb3261e);
      const gone = inRect(from, end);
      for (const p of gone) tile(preview, p);
      if (gone.length) preview.fill({ color: RED, alpha: 0.6 });
      ready(true);
      setText(reason, t(touch ? 'land.erase.endTouch' : 'land.erase.end', { n: gone.length }));
    } else {
      outline(from, end, 0x7a4a12);
      const c = clearingOf(s, from, end);
      for (const p of c.tiles) tile(preview, p);
      if (c.tiles.length) preview.fill({ color: ORANGE, alpha: 0.6 });
      ready(c.plan.length > 0);
      const n = { trees: c.trees, rocks: c.rocks, wood: c.trees * CLEARING.wood, stone: c.rocks * CLEARING.stone };
      setText(reason, c.plan.length ? t(touch && !dragging ? 'land.clear.endTouch' : 'land.clear.end', n) : t('land.clear.none'));
    }
  }

  function start(m: PathMode) {
    ctx.cancelPlacement();
    mode = m;
    reset();
    go.hidden = !touch;
    go.textContent = t(`land.${m}.go`);
    setText(leave, t('ui.cancel'));
    ctx.panel.close();
    setText(title, t(`land.${m}.name`));
    banner.hidden = false;
    view.camera.setDragTool(drag);
  }

  function reset() {
    from = null;
    to = null;
    stroke = null;
    dragging = false;
    ready(false);
    preview.clear();
    if (mode) setText(reason, t(`land.${mode}.start`));
  }

  function cancel() {
    if (!mode) return;
    mode = null;
    reset();
    banner.hidden = true;
    view.camera.setDragTool(null);
  }

  /** Lays the path, erases the rectangle or opens the clearings; ready for the next, until « Terminé ». */
  function commit(): void {
    if (!mode || !from) return;
    const s = ctx.getState();
    if (stroke) {
      const occ = occupancy(s), good = stroke.filter((p) => openAt(s, occ, p.x, p.y));
      if (!good.length) return;
      ctx.toast(t('land.path.done', { n: layPath(s, good) }));
    } else if (!to) return;
    else if (mode === 'path') {
      const way = pathRoute(s, from, to);
      if (!way) { show(); return; }
      ctx.toast(t('land.path.done', { n: layPath(s, way) }));
    } else if (mode === 'erase') {
      ctx.toast(t('land.erase.done', { n: erasePaths(s, from, to) }));
    } else {
      const c = clearingOf(s, from, corner(to));
      if (!c.plan.length) { show(); return; }
      for (const q of c.plan) placeBuilding(s, q.type, q.x, q.y);
      assignWorkers(s, occupancy(s)); // free hands start at once
      ctx.toast(t('land.clear.done', { n: c.plan.length, trees: c.trees, rocks: c.rocks }));
    }
    ctx.onStateChanged();
    setText(leave, t('ui.done'));
    reset();
  }

  /** Dragging on the map with a tool on (the camera hands the trace over). */
  const drag = {
    start(p: Point) {
      if (!mode) return;
      dragging = true;
      from = p;
      to = null;
      stroke = mode === 'path' ? [p] : null;
      show();
    },
    move(p: Point) {
      if (!mode || !from) return;
      if (stroke) stroke = extendStroke(stroke, p); else to = p;
      show();
    },
    end(p: Point) {
      if (!mode || !from) return;
      drag.move(p);
      dragging = false;
      // with a mouse, letting go does it; on a touch screen, the button (the preview stays to be checked)
      if (touch) show(); else commit();
    },
    cancel() { if (mode) reset(); },
  };

  view.camera.onHover((p) => { if (mode && from && !dragging && !stroke && p) { to = p; show(); } });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && mode && !root.querySelector('.modal')) { e.preventDefault(); cancel(); } });

  return {
    start,
    cancel,
    /** Returns true when the tap was used by the tool. */
    handleTap(p: Point): boolean {
      if (!mode) return false;
      if (stroke || !from) { reset(); from = p; show(); setText(reason, t(`land.${mode}.next`)); return true; }
      // on a touch screen, a new end shows it first; the same touch again (or the button) does it
      if (touch && (!to || to.x !== p.x || to.y !== p.y)) { to = p; show(); return true; }
      to = p;
      commit();
      return true;
    },
  };
}
