import type { Container } from 'pixi.js';
import type { Point } from '../sim/types';
import { clampZoom, isTap } from './gesture';
import { screenToTile, TILE_H, TILE_W } from './iso';
import type { ViewRect } from './terrain';

export { clampZoom, isTap, ZOOM_MAX, ZOOM_MIN } from './gesture';

type Press = { x: number; y: number; t: number };

/** Pan (drag), zoom (wheel, pinch) and tap detection on the world container. */
export class Camera {
  zoom = 1;
  changed = true;
  private pointers = new Map<number, { x: number; y: number }>();
  private down: Press | null = null;
  private pinch: { dist: number; zoom: number } | null = null;
  private tapHandlers: ((tile: Point, world: Point) => void)[] = [];
  private hoverHandlers: ((tile: Point | null) => void)[] = [];

  constructor(private canvas: HTMLCanvasElement, private world: Container, private mapSize: number) {
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onCancel);
    canvas.addEventListener('pointerleave', () => this.hoverHandlers.forEach((h) => h(null)));
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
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
    this.zoom = clampZoom(z);
    this.world.scale.set(this.zoom);
    this.world.x = sx - before.x * this.zoom;
    this.world.y = sy - before.y * this.zoom;
    this.clamp();
  }

  /** Keep the screen centre over the map. */
  private clamp() {
    const half = (this.mapSize * TILE_W) / 2;
    const c = this.screenToWorld(this.canvas.clientWidth / 2, this.canvas.clientHeight / 2);
    const cx = Math.max(-half, Math.min(half, c.x)), cy = Math.max(0, Math.min(this.mapSize * TILE_H, c.y));
    this.world.x += (c.x - cx) * this.zoom;
    this.world.y += (c.y - cy) * this.zoom;
    this.changed = true;
  }

  private local(e: PointerEvent | WheelEvent) {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private onDown = (e: PointerEvent) => {
    const p = this.local(e);
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, p);
    if (this.pointers.size === 1) this.down = { ...p, t: performance.now() };
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom: this.zoom };
      this.down = null; // a pinch is never a tap
    }
  };

  private onMove = (e: PointerEvent) => {
    const p = this.local(e);
    const prev = this.pointers.get(e.pointerId);
    if (!prev) {
      if (e.pointerType === 'mouse') this.hoverHandlers.forEach((h) => h(this.tileAt(p.x, p.y)));
      return;
    }
    this.pointers.set(e.pointerId, p);
    if (this.pointers.size === 2 && this.pinch) {
      const [a, b] = [...this.pointers.values()];
      this.zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, (this.pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / this.pinch.dist);
    } else if (this.pointers.size === 1) {
      this.world.x += p.x - prev.x;
      this.world.y += p.y - prev.y;
      this.clamp();
    }
    if (e.pointerType === 'mouse') this.hoverHandlers.forEach((h) => h(this.tileAt(p.x, p.y)));
  };

  private onUp = (e: PointerEvent) => {
    const p = this.local(e);
    this.pointers.delete(e.pointerId);
    if (this.pointers.size < 2) this.pinch = null;
    if (this.down && this.pointers.size === 0 && isTap(this.down, { ...p, t: performance.now() })) {
      const tile = this.tileAt(p.x, p.y), world = this.screenToWorld(p.x, p.y);
      this.tapHandlers.forEach((h) => h(tile, world));
    }
    if (this.pointers.size === 0) this.down = null;
  };

  private onCancel = (e: PointerEvent) => {
    this.pointers.delete(e.pointerId);
    this.pinch = null;
    this.down = null;
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const p = this.local(e);
    this.zoomAt(p.x, p.y, this.zoom * Math.pow(1.0015, -e.deltaY));
  };
}
