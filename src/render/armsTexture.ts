// The house's arms as a texture: the SVG string loaded as a picture (data: URL, allowed by the page's CSP).
import { Sprite, Texture } from 'pixi.js';
import type { Arms } from '../content/arms';
import { armsSvgString } from '../content/armsSvg';

/** The arms' look, without the motto (which is not drawn): the key to redraw on. */
export const armsKey = (arms: Arms | undefined, rank?: string) => (arms ? JSON.stringify([{ ...arms, motto: '' }, rank === 'kingdom']) : '');

export async function loadArmsTexture(arms: Arms, px: number, rank?: string): Promise<Texture> {
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(armsSvgString(arms, { size: px, rank }));
  await img.decode();
  return Texture.from(img);
}

/**
 * A sprite that shows the arms, redrawn only when they change (the old texture freed).
 * `width`: its width in the world; the picture is drawn at twice that, for the zoom.
 */
export function armsSprite(width: number) {
  const sprite = new Sprite();
  let key = '', loading = 0;
  return {
    sprite,
    set(arms: Arms | undefined, rank?: string) {
      const k = armsKey(arms, rank);
      if (k === key || !arms) return;
      key = k;
      const n = ++loading;
      loadArmsTexture(arms, width * 2, rank).then((tex) => {
        if (n !== loading || sprite.destroyed) { tex.destroy(true); return; } // a newer change won the race
        const old = sprite.texture;
        sprite.texture = tex;
        sprite.scale.set(width / tex.width);
        if (old !== Texture.EMPTY) old.destroy(true);
      }).catch(() => { /* a picture that would not load: no banner, the game goes on */ });
    },
  };
}
