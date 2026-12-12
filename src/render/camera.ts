import type { Container } from 'pixi.js';
import type { Point } from '../sim/types';
import { clampZoom, isTap } from './gesture';
import { screenToTile, TILE_H, TILE_W } from './iso';
import type { ViewRect } from './terrain';

type Press = { x: number; y: number; t: number };

/**
 * A tool that draws on the map (revue ergonomie, 11/12): while it is set, one finger (or the left button) traces from the
 * tile pressed to the tile released, instead of moving the map; two fingers (or the right button) still move and zoom it.
 * A press that barely moves stays a tap.
 */
export type DragTool = { start(tile: Point): void; move(tile: Point): void; end(tile: Point): void; cancel(): void };
/** how close to the edge (px) the map scrolls by itself while tracing, and how fast (px a frame) */
const EDGE = 36, EDGE_SPEED = 9;

/** Pan (drag), zoom (wheel, pinch) and tap detection on the world container. */
export class Camera {
  zoom = 1;
  changed = true;
  /** an asleep camera (its scene hidden) ignores the pointer and the wheel */
  active = true;
  private pointers = new Map<number, { x: number; y: number }>();
  private down: Press | null = null;
  private pinch: { dist: number; zoom: number } | null = null;
  private tapHandlers: ((tile: Point, world: Point) => void)[] = [];
  private secondaryHandlers: (() => void)[] = [];
  private dragTool: DragTool | null = null;
  /** the trace under way: the pointer that draws, where it is */
  private trace: { id: number; at: { x: number; y: number } } | null = null;
  /** pointers that move the map whatever the tool (the right and middle buttons) */
  private panning = new Set<number>();
  private rightDown: Press | null = null;
  private edgeLoop = 0;
  private hoverHandlers: ((tile: Point | null) => void)[] = [];

  /** bounds: where the screen's centre may go (in world units); without them, over the isometric map */
  constructor(private canvas: HTMLCanvasElement, private world: Container, private mapSize: number, private bounds?: { l: number; t: number; r: number; b: number }, private zoomRange?: [number, number]) {
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onCancel);
    canvas.addEventListener('pointerleave', () => this.hoverHandlers.forEach((h) => h(null)));
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    // the right button: no browser menu on the map; a right click (not a drag) leaves the tool or the placement
    canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const d = this.rightDown;
      this.rightDown = null;
      if (this.active && d && isTap(d, { ...this.local(e as unknown as PointerEvent), t: performance.now() })) this.secondaryHandlers.forEach((h) => h());
    });
  }

  onSecondary(cb: () => void) { this.secondaryHandlers.push(cb); }
  /** Sets (or clears) the tool that traces with one finger; a trace under way is dropped. */
  setDragTool(tool: DragTool | null): void {
    if (this.trace) this.stopTrace(true);
    this.dragTool = tool;
  }

  onTap(cb: (tile: Point, world: Point) => void) { this.tapHandlers.push(cb); }
  onHover(cb: (tile: Point | null) => void) { this.hoverHandlers.push(cb); }

  screenToWorld(sx: number, sy: number): Point {
    return { x: (sx - this.world.x) / this.zoom, y: (sy - this.world.y) / this.zoom };
  }
  worldToScreen(wx: number, wy: number): Point {
    return { x: wx * this.zoom + this.world.x, y: wy * this.zoom + this.world.y };
  }
  tileAt(sx: number, sy: number): Point {
    const w = this.screenToWorld(sx, sy);
    return screenToTile(w.x, w.y);
  }

  centerOn(wx: number, wy: number): void {
    this.world.x = this.canvas.clientWidth / 2 - wx * this.zoom;
    this.world.y = this.canvas.clientHeight / 2 - wy * this.zoom;
    this.clamp();
  }

  setZoom(z: number): void {
    this.zoomAt(this.canvas.clientWidth / 2, this.canvas.clientHeight / 2, z);
  }

  viewRect(margin = 80): ViewRect {
    const a = this.screenToWorld(0, 0), b = this.screenToWorld(this.canvas.clientWidth, this.canvas.clientHeight);
    return { l: a.x - margin, t: a.y - margin, r: b.x + margin, b: b.y + margin };
  }

  private zoomAt(sx: number, sy: number, z: number) {
    const before = this.screenToWorld(sx, sy);
    this.zoom = this.zoomRange ? Math.min(this.zoomRange[1], Math.max(this.zoomRange[0], z)) : clampZoom(z);
    this.world.scale.set(this.zoom);
    this.world.x = sx - before.x * this.zoom;
    this.world.y = sy - before.y * this.zoom;
    this.clamp();
  }

  /** Keep the screen centre over the map. */
  /** Where the screen's centre may go, from now on (the kingdom map grows when the hanse's town is known). */
  setBounds(b: { l: number; t: number; r: number; b: number }): void { this.bounds = b; this.clamp(); }

  private clamp() {
    const half = (this.mapSize * TILE_W) / 2;
    const { l, t, r, b } = this.bounds ?? { l: -half, t: 0, r: half, b: this.mapSize * TILE_H };
    const c = this.screenToWorld(this.canvas.clientWidth / 2, this.canvas.clientHeight / 2);
    const cx = Math.max(l, Math.min(r, c.x)), cy = Math.max(t, Math.min(b, c.y));
    this.world.x += (c.x - cx) * this.zoom;
    this.world.y += (c.y - cy) * this.zoom;
    this.changed = true;
  }

  private local(e: PointerEvent | WheelEvent) {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private onDown = (e: PointerEvent) => {
    if (!this.active) return;
    const p = this.local(e);
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, p);
    if (e.pointerType === 'mouse' && e.button !== 0) {
      this.panning.add(e.pointerId);
      if (e.button === 2) this.rightDown = { ...p, t: performance.now() };
      return;
    }
    if (this.pointers.size === 1) this.down = { ...p, t: performance.now() };
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom: this.zoom };
      this.down = null; // a pinch is never a tap
      if (this.trace) this.stopTrace(true); // a second finger: it was the map to move, not a trace
    }
  };

  private onMove = (e: PointerEvent) => {
    if (!this.active) return;
    const p = this.local(e);
    const prev = this.pointers.get(e.pointerId);
    if (!prev) {
      if (e.pointerType === 'mouse') this.hoverHandlers.forEach((h) => h(this.tileAt(p.x, p.y)));
      return;
    }
    if (this.pointers.size === 2 && this.pinch) {
      // two fingers: the map follows their middle, and zooms as they part (revue ergonomie, 11/12)
      const [a0, b0] = [...this.pointers.values()];
      this.pointers.set(e.pointerId, p);
      const [a, b] = [...this.pointers.values()];
      this.world.x += (a.x + b.x - a0.x - b0.x) / 2;
      this.world.y += (a.y + b.y - a0.y - b0.y) / 2;
      this.zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, (this.pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / this.pinch.dist);
    } else if (this.trace?.id === e.pointerId) {
      this.pointers.set(e.pointerId, p);
      this.trace.at = p;
      this.dragTool!.move(this.tileAt(p.x, p.y));
    } else if (this.pointers.size === 1 && this.dragTool && this.down && !this.panning.has(e.pointerId)) {
      this.pointers.set(e.pointerId, p);
      // a tool is on: once the press moves, it traces from where it began
      if (!isTap(this.down, { ...p, t: this.down.t })) {
        this.trace = { id: e.pointerId, at: p };
        this.dragTool.start(this.tileAt(this.down.x, this.down.y));
        this.dragTool.move(this.tileAt(p.x, p.y));
        this.down = null;
        this.edgeLoop = requestAnimationFrame(this.edgeScroll);
      }
    } else if (this.pointers.size === 1) {
      this.pointers.set(e.pointerId, p);
      this.world.x += p.x - prev.x;
      this.world.y += p.y - prev.y;
      this.clamp();
    } else this.pointers.set(e.pointerId, p);
    if (e.pointerType === 'mouse') this.hoverHandlers.forEach((h) => h(this.tileAt(p.x, p.y)));
  };

  private onUp = (e: PointerEvent) => {
    if (!this.active) { this.pointers.clear(); this.pinch = null; this.down = null; return; }
    const p = this.local(e);
    this.pointers.delete(e.pointerId);
    this.panning.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    if (this.trace?.id === e.pointerId) {
      const tile = this.tileAt(p.x, p.y);
      this.stopTrace(false);
      this.dragTool?.end(tile);
      return;
    }
    if (this.down && this.pointers.size === 0 && isTap(this.down, { ...p, t: performance.now() })) {
      const tile = this.tileAt(p.x, p.y), world = this.screenToWorld(p.x, p.y);
      this.tapHandlers.forEach((h) => h(tile, world));
    }
    if (this.pointers.size === 0) this.down = null;
  };

  private onCancel = (e: PointerEvent) => {
    if (this.trace?.id === e.pointerId) this.stopTrace(true);
    this.panning.delete(e.pointerId);
    this.pointers.delete(e.pointerId);
    this.pinch = null;
    this.down = null;
  };

  private stopTrace(cancel: boolean) {
    cancelAnimationFrame(this.edgeLoop);
    this.trace = null;
    if (cancel) this.dragTool?.cancel();
  }

  /** While tracing near an edge, the map scrolls by itself, and the trace follows. */
  private edgeScroll = () => {
    if (!this.trace) return;
    const { x, y } = this.trace.at, w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    const dx = x < EDGE ? EDGE_SPEED : x > w - EDGE ? -EDGE_SPEED : 0, dy = y < EDGE ? EDGE_SPEED : y > h - EDGE ? -EDGE_SPEED : 0;
    if (dx || dy) {
      this.world.x += dx;
      this.world.y += dy;
      this.clamp();
      this.dragTool?.move(this.tileAt(x, y));
    }
    this.edgeLoop = requestAnimationFrame(this.edgeScroll);
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    if (!this.active) return;
    const p = this.local(e);
    this.zoomAt(p.x, p.y, this.zoom * Math.pow(1.0015, -e.deltaY));
  };
}
