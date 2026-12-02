export const ZOOM_MIN = 0.4;
export const ZOOM_MAX = 2;

export const clampZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));

type P = { x: number; y: number; t: number };
/** A press that barely moved and was short: a tap, not a drag (dragging the map must never place a building). */
export const isTap = (down: P, up: P) => Math.hypot(up.x - down.x, up.y - down.y) < 12 && up.t - down.t < 500;
