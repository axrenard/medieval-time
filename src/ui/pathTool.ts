// Laying and erasing the village's own paths (Axel, 02/12): two taps. The path: its start, then its end (the way finds
// itself round what stands there). The eraser: one corner, then the other (the same tile twice for a single one).
// With a mouse, the second end follows the pointer before the click.
import { Graphics } from 'pixi.js';
import { t } from '../i18n/t';
import { tileToScreen } from '../render/iso';
import type { GameView } from '../render/view';
import { erasePaths, isPath, layPath, pathRoute } from '../sim/paths';
import type { Point } from '../sim/types';
import type { UiContext } from './context';
import { h, setText } from './dom';

export type PathMode = 'path' | 'erase';

export function mountPathTool(root: HTMLElement, ctx: UiContext, view: GameView) {
  let mode: PathMode | null = null;
  let from: Point | null = null;
  // a touch screen has no pointer to follow: the second touch shows the way, a button (or the same touch again) lays it
  const touch = !!window.matchMedia?.('(pointer: coarse)').matches;
  let to: Point | null = null;
  const preview = new Graphics();
  view.world.addChild(preview);

  const title = h('span', { class: 'name' });
  const reason = h('span', { class: 'reason', 'aria-live': 'polite' });
  const go = h('button', { class: 'btn', 'data-path-go': '', hidden: true, 'aria-disabled': 'true', onclick: () => { if (to && go.getAttribute('aria-disabled') !== 'true') commit(to); } });
  const banner = h('div', { class: 'placing-path frame', 'data-path-tool': '', hidden: true },
    h('span', {}, title, h('br'), reason),
    h('button', { class: 'btn ghost', onclick: () => cancel() }, t('ui.cancel')),
    go);
  root.append(banner);

  const tile = (g: Graphics, p: Point) => {
    const a = tileToScreen(p.x, p.y), b = tileToScreen(p.x + 1, p.y), c = tileToScreen(p.x + 1, p.y + 1), d = tileToScreen(p.x, p.y + 1);
    g.poly([a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y]);
  };
  /** The tiles the eraser would take between two corners. */
  const inRect = (a: Point, b: Point) => {
    const m = ctx.getState().map, out: Point[] = [];
    for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++)
      for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) if (isPath(m, x, y)) out.push({ x, y });
    return out;
  };

  /** What the second tap at `to` would do, shown on the map and in the banner. */
  function show(to: Point | null) {
    preview.clear();
    if (!mode || !from) return;
    tile(preview, from);
    preview.fill({ color: mode === 'path' ? 0x9dff9d : 0xff8080, alpha: 0.5 });
    if (!to) return;
    if (mode === 'path') {
      const way = pathRoute(ctx.getState(), from, to);
      go.setAttribute('aria-disabled', String(!way));
      if (!way) { setText(reason, t('land.path.none')); return; }
      for (const p of way) tile(preview, p);
      preview.fill({ color: 0x9dff9d, alpha: 0.5 });
      setText(reason, t(touch ? 'land.path.endTouch' : 'land.path.end', { n: way.length }));
    } else {
      const a = tileToScreen(Math.min(from.x, to.x), Math.min(from.y, to.y)), b = tileToScreen(Math.max(from.x, to.x) + 1, Math.min(from.y, to.y));
      const c = tileToScreen(Math.max(from.x, to.x) + 1, Math.max(from.y, to.y) + 1), d = tileToScreen(Math.min(from.x, to.x), Math.max(from.y, to.y) + 1);
      preview.poly([a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y]).stroke({ width: 2, color: 0xb3261e });
      const gone = inRect(from, to);
      for (const p of gone) tile(preview, p);
      if (gone.length) preview.fill({ color: 0xff8080, alpha: 0.6 });
      go.setAttribute('aria-disabled', 'false');
      setText(reason, t(touch ? 'land.erase.endTouch' : 'land.erase.end', { n: gone.length }));
    }
  }

  function start(m: PathMode) {
    ctx.cancelPlacement();
    mode = m;
    from = null;
    to = null;
    go.hidden = !touch;
    go.textContent = t(`land.${m}.go`);
    go.setAttribute('aria-disabled', 'true');
    ctx.panel.close();
    setText(title, t(`land.${m}.name`));
    setText(reason, t(`land.${m}.start`));
    banner.hidden = false;
    preview.clear();
  }

  function cancel() {
    mode = null;
    from = null;
    to = null;
    preview.clear();
    banner.hidden = true;
  }

  /** Lays the path (or erases the rectangle) from the first touch to this one; ready for the next, until « Annuler ». */
  function commit(p: Point): void {
    if (!mode || !from) return;
    const s = ctx.getState();
    if (mode === 'path') {
      const way = pathRoute(s, from, p);
      if (!way) { show(p); return; }
      ctx.toast(t('land.path.done', { n: layPath(s, way) }));
    } else {
      ctx.toast(t('land.erase.done', { n: erasePaths(s, from, p) }));
    }
    ctx.onStateChanged();
    from = null;
    to = null;
    go.setAttribute('aria-disabled', 'true');
    preview.clear();
    setText(reason, t(`land.${mode}.start`));
  }

  view.camera.onHover((p) => { if (mode && from) show(p); });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && mode && !root.querySelector('.modal')) { e.preventDefault(); cancel(); } });

  return {
    start,
    cancel,
    /** Returns true when the tap was used by the tool. */
    handleTap(p: Point): boolean {
      if (!mode) return false;
      if (!from) { from = p; show(null); setText(reason, t(`land.${mode}.next`)); return true; }
      // on a touch screen, a new end shows the way first; the same touch again (or the button) lays it
      if (touch && (!to || to.x !== p.x || to.y !== p.y)) { to = p; show(p); return true; }
      commit(p);
      return true;
    },
  };
}
