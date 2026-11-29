import type { Point } from '../sim/types';

export const TILE_W = 64;
export const TILE_H = 32;

/** Screen position of the top corner of tile (x, y). */
export const tileToScreen = (x: number, y: number): Point => ({ x: (x - y) * (TILE_W / 2), y: (x + y) * (TILE_H / 2) });

export function screenToTile(px: number, py: number): Point {
  const a = py / (TILE_H / 2), b = px / (TILE_W / 2);
  return { x: Math.floor((a + b) / 2), y: Math.floor((a - b) / 2) };
}
