// The villagers drawn in code: the body, each trade's kit, the burghers and the story's people (baked in textures.ts).
import { Graphics } from 'pixi.js';
import type { Job, Role } from '../sim/types';
import { C } from './palette';

export const JOB_COLORS: Record<Job | 'idle', number> = {
  idle: 0x5d7fa8, builder: 0xb8733a, farmer: 0x6d9a3d, hunter: 0x6a5a33, woodcutter: 0xa8443a, quarrier: 0x8a8f96, artisan: 0x3f6f6a, guard: 0x7a2f3a,
  shepherd: 0xd8cfb8, weaver: 0x7a4f8a, brewer: 0xc28a2e, miner: 0x4d4a48, smith: 0x2f2f33, miller: 0xe3dcc8, baker: 0xf0e6cf, mason: 0x9a8f7c,
  furrier: 0x8a5a33, papermaker: 0xe9e2cf, soldier: 0x3a4a6a,
};

// A villager stands about 24 px tall, its feet at the origin, facing the viewer and a little to the right
// (mirrored when it walks left). Its trade shows by the colour of its tunic, what it wears on its head
// and what it carries; a woman wears a long dress, an apron and a coif.
const HOSE = 0x4a3a2a, SHOE = 0x2f241a, BELT = 0x5a3b22, STEEL = 0xaab0b8, STEEL_DARK = 0x5f656c, HAFT = 0x7a5230, LINEN = 0xefe6d4;
const HAIR = [0x5a3b22, 0x2f2620, 0x8a5a2b, 0xb8904a];
const shade = (g: Graphics, pts: number[]) => g.poly(pts).fill({ color: 0x000000, alpha: 0.16 });

/** The body: legs or skirt, tunic or dress, arms and hands, the head and its hair (or coif). */
function figure(g: Graphics, sex: 'f' | 'm', cloth: number, hair: number, o: { robe?: boolean; coif?: boolean } = {}): void {
  g.ellipse(0, 0, 5.6, 2.2).fill({ color: 0x000000, alpha: 0.22 });
  if (sex === 'f' || o.robe) {
    // a long dress (or a robe) down to the shoes
    g.ellipse(-1.6, -0.4, 1.5, 0.8).fill(SHOE).ellipse(1.7, -0.4, 1.5, 0.8).fill(SHOE);
    g.poly([-3.4, -15, 3.4, -15, 5.2, -0.6, -5.2, -0.6]).fill(cloth);
    shade(g, [0.6, -15, 3.4, -15, 5.2, -0.6, 1.2, -0.6]);
  } else {
    g.rect(-2.7, -6.5, 2.2, 6.2).fill(HOSE).rect(0.5, -6.5, 2.2, 6.2).fill(HOSE);
    g.ellipse(-1.7, -0.4, 1.6, 0.9).fill(SHOE).ellipse(1.7, -0.4, 1.6, 0.9).fill(SHOE);
    g.poly([-3.5, -15, 3.5, -15, 4.4, -5.6, -4.4, -5.6]).fill(cloth);
    shade(g, [0.6, -15, 3.5, -15, 4.4, -5.6, 1, -5.6]);
    g.rect(-3.9, -9.6, 7.8, 1.2).fill(BELT);
  }
  // the arms: sleeves of the same cloth, a little darker, and the hands
  for (const s of [-1, 1]) {
    g.poly([s * 3.2, -15, s * 4.9, -14.2, s * 5.2, -8.6, s * 3.5, -8.6]).fill(cloth);
    shade(g, [s * 3.2, -15, s * 4.9, -14.2, s * 5.2, -8.6, s * 3.5, -8.6]);
    g.circle(s * 4.35, -8, 1.15).fill(C.skin);
  }
  // the head: a face, two eyes, the hair or a white coif
  g.rect(-1, -16.4, 2, 1.8).fill(C.skin);
  g.circle(0, -18.8, 3.3).fill(C.skin);
  g.circle(-1.15, -18.9, 0.42).fill(0x2f241a).circle(1.15, -18.9, 0.42).fill(0x2f241a);
  if (o.coif ?? sex === 'f') g.poly([-3.7, -18.6, -3.2, -21.4, 0, -22.7, 3.2, -21.4, 3.7, -18.6, 3.9, -15.6, 2.8, -16.4, 2.9, -19.6, 0, -20.8, -2.9, -19.6, -2.8, -16.4, -3.9, -15.6]).fill(LINEN);
  else g.poly([-3.4, -18.2, -3.1, -20.9, 0, -22.4, 3.1, -20.9, 3.4, -18.2, 2.6, -19.8, -2.6, -19.8]).fill(hair);
}

/** What a trade wears on its head and carries (drawn over the body; `back`: behind it, before the body). */
type Kit = { apron?: number; hat?: (g: Graphics) => void; tool?: (g: Graphics) => void; back?: (g: Graphics) => void };
const haft = (g: Graphics, x0: number, y0: number, x1: number, y1: number, w = 1.1) => g.moveTo(x0, y0).lineTo(x1, y1).stroke({ width: w, color: HAFT });
const cap = (color: number) => (g: Graphics) => g.poly([-3.5, -19.4, -3.2, -21.8, 0, -23.2, 3.2, -21.8, 3.5, -19.4]).fill(color);
const hood = (color: number) => (g: Graphics) => {
  g.poly([-3.9, -16.2, -3.7, -21, 0, -23.4, 3.7, -21, 3.9, -16.2, 2.9, -16.2, 2.9, -19.8, 0, -21, -2.9, -19.8, -2.9, -16.2]).fill(color);
  g.poly([-3.9, -16.2, 3.9, -16.2, 4.6, -14.4, -4.6, -14.4]).fill(color);
};
const helmet = (g: Graphics) => {
  g.ellipse(0, -20.4, 5.2, 1.5).fill(STEEL).stroke({ width: 0.5, color: STEEL_DARK });
  g.ellipse(0, -21.4, 3.3, 2.5).fill(0xc4cad1).stroke({ width: 0.5, color: STEEL_DARK });
};
const apron = (g: Graphics, color: number) => g.poly([-2, -11.6, 2, -11.6, 2.7, -3, -2.7, -3]).fill(color).stroke({ width: 0.4, color: 0x000000, alpha: 0.2 });
const spear = (g: Graphics) => { haft(g, 4.4, 1, 4.4, -28, 1); g.poly([3.3, -28, 4.4, -32.5, 5.5, -28]).fill(STEEL).stroke({ width: 0.5, color: STEEL_DARK }); };
const pick = (g: Graphics) => { haft(g, 4.8, -4, 7.2, -20.5); g.poly([3.6, -19.4, 7.2, -21.8, 10.8, -19.4, 10.4, -18.6, 7.2, -20.4, 4, -18.6]).fill(STEEL).stroke({ width: 0.5, color: STEEL_DARK }); };
const hammer = (g: Graphics) => { haft(g, 4.3, -7.4, 6.6, -13.6, 1.2); g.rect(4.9, -15.8, 3.6, 2.2).fill(STEEL_DARK); };
// the soldier's shield, on the left arm: the king's blue and a gold cross
const shield = (g: Graphics) => {
  g.poly([-7.2, -15, -2.6, -15, -2.6, -9.4, -4.9, -5.8, -7.2, -9.4]).fill(0x2f4f8e).stroke({ width: 0.6, color: 0x1c2f55 });
  g.moveTo(-4.9, -14).lineTo(-4.9, -7.4).moveTo(-6.6, -11.6).lineTo(-3.2, -11.6).stroke({ width: 0.9, color: 0xd8a72a });
};

const KITS: Record<Job | 'idle', Kit> = {
  idle: {},
  builder: { hat: cap(0xb8a37a), tool: (g) => { haft(g, 4.4, -7.4, 6.6, -19.5, 1.3); g.roundRect(4.4, -22, 4.8, 3, 1).fill(0x9a6a3a).stroke({ width: 0.5, color: 0x5a3b22 }); } },
  farmer: {
    hat: (g) => { g.ellipse(0, -20.6, 6, 1.8).fill(0xd9b860).stroke({ width: 0.5, color: 0x9a7a30 }); g.ellipse(0, -21.8, 2.9, 1.9).fill(0xe3c878); g.rect(-2.9, -21.2, 5.8, 0.7).fill(0x8a3a30); },
    tool: (g) => { haft(g, 4.6, -1.5, 2.6, -24); g.poly([2.6, -24, -1.2, -22.6, -1, -21.6, 2.8, -22.4]).fill(STEEL).stroke({ width: 0.4, color: STEEL_DARK }); },
  },
  hunter: {
    hat: hood(0x4a5a2a),
    back: (g) => { g.moveTo(-1.6, -24).quadraticCurveTo(-9.5, -14, -1.6, -3.5).stroke({ width: 1.3, color: 0x6b4320 }); g.moveTo(-1.6, -24).lineTo(-1.6, -3.5).stroke({ width: 0.4, color: 0xe8e0c8 }); },
  },
  woodcutter: {
    hat: (g) => g.poly([-3.5, -19.4, 3.5, -19.4, 2.6, -22.6, -0.6, -23.6, -4.4, -22.4]).fill(0xa8443a),
    tool: (g) => { haft(g, 4.7, -4, 3, -21.6, 1.2); g.poly([3, -21.6, 7.6, -23.4, 7.8, -18.8, 3.2, -19.2]).fill(STEEL).stroke({ width: 0.5, color: STEEL_DARK }); },
  },
  quarrier: { hat: cap(0xcfc6b0), tool: pick },
  artisan: { apron: 0x8a6a4a, tool: hammer },
  guard: { hat: helmet, tool: spear },
  shepherd: { hat: hood(0x8a6a4a), tool: (g) => { haft(g, 4.6, 0.5, 4.6, -24); g.moveTo(4.6, -24).quadraticCurveTo(4.8, -28, 7.6, -26.4).lineTo(7.6, -24.6).stroke({ width: 1.1, color: HAFT }); } },
  weaver: { tool: (g) => { g.roundRect(3, -13.2, 4.2, 6.4, 1).fill(0xe6dcc0).stroke({ width: 0.5, color: 0x9a8a6a }); g.rect(3, -11.2, 4.2, 0.8).fill(0x7a4f8a).rect(3, -9, 4.2, 0.8).fill(0x7a4f8a); } },
  brewer: { apron: LINEN, tool: (g) => { g.rect(3.2, -10.8, 2.8, 3.4).fill(0x9aa0a6).stroke({ width: 0.5, color: STEEL_DARK }); g.ellipse(4.6, -10.9, 1.5, 0.7).fill(0xf8f0d8); } },
  miner: { hat: cap(0x3a3330), tool: pick },
  smith: { apron: 0x6b4a2b, tool: hammer },
  miller: { hat: cap(0xf4efe2), tool: (g) => g.ellipse(4.6, -14.2, 3.2, 2.3).fill(0xe9dfc6).stroke({ width: 0.6, color: 0xb8a37a }) },
  baker: {
    apron: 0xf8f4ea,
    hat: (g) => { g.roundRect(-2.9, -25.6, 5.8, 5.4, 2.2).fill(0xf8f4ea).stroke({ width: 0.5, color: 0xc8c0ae }); g.rect(-3.2, -21.2, 6.4, 1.3).fill(0xe8e0cc); },
    tool: (g) => g.ellipse(5, -8.4, 2.8, 1.5).fill(0xc98a3a).stroke({ width: 0.5, color: 0x8a5a22 }),
  },
  mason: { hat: cap(0x6b5a48), apron: 0xd8cfb8, tool: (g) => g.moveTo(3.8, -8.6).lineTo(7.4, -8.6).lineTo(7.4, -13.4).stroke({ width: 1, color: STEEL_DARK }) },
  furrier: {
    hat: (g) => g.ellipse(0, -21, 3.8, 2.4).fill(0x7a5530).stroke({ width: 0.5, color: 0x4a3018 }),
    tool: (g) => { g.poly([-4.8, -15.6, -1, -16.4, -0.6, -12.4, -3, -10.6, -5.6, -12]).fill(0x9a6a3a).stroke({ width: 0.5, color: 0x5a3b22 }); g.moveTo(-4.2, -14).lineTo(-1.6, -14.4).stroke({ width: 0.5, color: 0x5a3b22 }); },
  },
  papermaker: { hat: cap(0x5a6f8a), tool: (g) => g.rect(3.4, -12.6, 4, 4.8).fill(0xf8f6ee).stroke({ width: 0.5, color: 0x9a9a94 }) },
  soldier: { hat: helmet, tool: (g) => { spear(g); shield(g); } },
};

export function villager(sex: 'f' | 'm', job: Job | 'idle', color: number): Graphics {
  const g = new Graphics();
  const kit = KITS[job];
  kit.back?.(g);
  // a woman keeps her coif, unless a helmet or a baker's cap takes its place
  const coif = sex === 'f' && !['guard', 'soldier', 'baker'].includes(job);
  figure(g, sex, color, HAIR[(job.length + (sex === 'f' ? 1 : 0)) % HAIR.length], { coif });
  if (kit.apron || sex === 'f') apron(g, kit.apron ?? 0xd9cfba);
  kit.hat?.(g);
  kit.tool?.(g);
  return g;
}
/** A burgher: a long coat of rich cloth, a gilt belt, a chaperon hood with its tail (a woman: a white veil). */
export function burgher(sex: 'f' | 'm', coat: number, hood: number): Graphics {
  const g = new Graphics();
  figure(g, sex, coat, HAIR[1], { robe: true, coif: false });
  g.rect(-3.9, -9.6, 7.8, 1.2).fill(0xc9a227);
  if (sex === 'f') g.poly([-4.2, -18.4, -3.4, -22.6, 0, -23.8, 3.4, -22.6, 4.2, -18.4, 4.8, -13.8, 3.2, -15.6, -3.2, -15.6, -4.8, -13.8]).fill(0xf8f4ea).stroke({ width: 0.4, color: 0xc8c0ae });
  else {
    g.poly([-3.8, -18.4, -3.2, -22.4, 0, -24, 3.6, -22.6, 4, -18.6, 2.6, -20, -2.6, -20]).fill(hood);
    g.poly([3.2, -23, 7.8, -20.2, 7.2, -18.8, 3.4, -21.2]).fill(hood);
  }
  return g;
}
/** The story's people, each in their own clothes (whatever their trade): the hamlet's four, the village's and town's notables. */
export const NOTABLE_LOOKS: Record<Exclude<Role, 'chief'>, (g: Graphics) => void> = {
  // Ermengarde, the elder: a dark dress, a grey shawl over her white hair, a stick
  elder: (g) => {
    haft(g, 5.4, 0.6, 4.6, -9.4, 1.3);
    figure(g, 'f', 0x5a4a6a, 0xd8d4cc, { coif: false });
    // the shawl: over the head (the face bare, a line of white hair) and round the shoulders
    g.poly([-3.7, -18.6, -3.2, -21.4, 0, -22.9, 3.2, -21.4, 3.7, -18.6, 3.9, -15.6, 2.8, -16.4, 2.9, -19.6, 0, -20.8, -2.9, -19.6, -2.8, -16.4, -3.9, -15.6]).fill(0x7a7680).stroke({ width: 0.4, color: 0x4a4650 });
    g.poly([-2.8, -19.7, 0, -20.8, 2.8, -19.7, 2.6, -19.1, 0, -20, -2.6, -19.1]).fill(0xe8e4dc);
    g.poly([-4.2, -15.8, 4.2, -15.8, 5.4, -11.6, 3, -10.8, 0, -12.6, -3, -10.8, -5.4, -11.6]).fill(0x7a7680).stroke({ width: 0.4, color: 0x4a4650 });
    g.circle(5.3, -9.6, 0.9).fill(0x5a3b22);
  },
  // Bertille, Ermengarde's apprentice: a green dress, a long auburn braid, a basket of herbs on her arm
  healer: (g) => {
    figure(g, 'f', 0x4f7a4a, 0x8a4a22, { coif: false });
    g.moveTo(2.8, -19).quadraticCurveTo(4.6, -15.5, 3.6, -11.8).stroke({ width: 1.5, color: 0x8a4a22 });
    g.circle(3.6, -11.6, 0.7).fill(0xc9a227);
    g.poly([-7.2, -10.4, -2.6, -10.4, -3.2, -6.8, -6.6, -6.8]).fill(0x9a7444).stroke({ width: 0.5, color: 0x5a3b22 });
    g.moveTo(-6.6, -10.4).quadraticCurveTo(-4.9, -14, -3.2, -10.4).stroke({ width: 0.7, color: 0x5a3b22 });
    g.ellipse(-5.8, -11, 1.2, 0.8).fill(0x6a9a4a).ellipse(-4.2, -11.3, 1.1, 0.8).fill(0x8ab05a);
  },
  // Aldric, the young ambitious: a doublet of two colours, a cap with a feather, a dagger at the belt
  ambitious: (g) => {
    figure(g, 'm', 0xa8443a, HAIR[2]);
    g.poly([0, -15, 3.5, -15, 4.4, -5.6, 0, -5.6]).fill(0x3f6f3a);
    g.poly([3.2, -15, 4.9, -14.2, 5.2, -8.6, 3.5, -8.6]).fill(0x3f6f3a);
    g.rect(-3.9, -9.6, 7.8, 1.2).fill(BELT);
    g.rect(-2.8, -9, 1, 3.6).fill(STEEL).rect(-3.3, -9.3, 2, 0.7).fill(0xc9a227);
    g.poly([-3.6, -19.6, -3.2, -22, 0, -23, 3.4, -22, 3.8, -19.6]).fill(0x2f3a5a);
    g.moveTo(2, -22.4).quadraticCurveTo(6, -26.5, 8, -24).stroke({ width: 1.2, color: 0xf4efe2 });
  },
  // Mahaut, the carpenter: a red kerchief, a leather apron, a plank upright on her right shoulder, behind her
  // (no longer across it, where it barred her face in the event's window, Axel 02/12)
  carpenter: (g) => {
    g.poly([2.2, -2, 4.6, -2, 8.8, -27.6, 6.4, -27.6]).fill(0xc29a62).stroke({ width: 0.5, color: 0x7a5230 });
    g.moveTo(3.6, -4).lineTo(7.6, -26).stroke({ width: 0.4, color: 0x9a7444 });
    figure(g, 'f', 0x9a6a3a, HAIR[0], { coif: false });
    g.poly([-3.6, -19.4, -3.2, -21.8, 0, -23, 3.2, -21.8, 3.6, -19.4]).fill(0xa8443a);
    apron(g, 0x6b4a2b);
  },
  // Anselme, the friar: a brown habit, its hood down, a white cord, the tonsure
  friar: (g) => {
    figure(g, 'm', 0x6b5038, 0x5a3b22, { robe: true });
    g.poly([-4.2, -15.6, 4.2, -15.6, 3, -13, -3, -13]).fill(0x5a4230);
    g.ellipse(0, -21, 2.4, 1.1).fill(C.skin);
    g.rect(-3.9, -9.8, 7.8, 0.9).fill(0xefe6d4);
    g.moveTo(-1.4, -9).lineTo(-1.8, -3.6).stroke({ width: 0.8, color: 0xefe6d4 });
  },
  // Guérin, the miller: all floury, a white cap, a full sack on his shoulder
  miller: (g) => {
    figure(g, 'm', 0xe3dcc8, HAIR[0]);
    apron(g, 0xf8f4ea);
    cap(0xf8f4ea)(g);
    g.ellipse(5.6, -14.6, 3.8, 2.8).fill(0xe9dfc6).stroke({ width: 0.6, color: 0xb8a37a });
    g.moveTo(4.6, -16.8).lineTo(6.8, -16.6).stroke({ width: 0.6, color: 0xb8a37a });
  },
  // Ysabeau, the smith: a dark dress, a leather apron, a red kerchief, the great hammer
  smith: (g) => {
    figure(g, 'f', 0x3a3a3e, HAIR[1], { coif: false });
    g.poly([-3.6, -19.4, -3.2, -21.8, 0, -23, 3.2, -21.8, 3.6, -19.4]).fill(0x8a2f2a);
    apron(g, 0x6b4a2b);
    haft(g, 4.4, -7.6, 7.2, -19.8, 1.4);
    g.rect(4.6, -23, 5.4, 3.2).fill(STEEL_DARK).stroke({ width: 0.5, color: 0x3a3e44 });
  },
  // Bérenger, the priest: the black cassock, a white surplice, a green stole, the tonsure, a gilt cross
  priest: (g) => {
    figure(g, 'm', 0x1f1c1e, 0x8a8a86, { robe: true });
    g.poly([-3.6, -15, 3.6, -15, 5, -5.2, -5, -5.2]).fill(0xf6f3ec).stroke({ width: 0.4, color: 0xc8c0ae });
    g.poly([-1.9, -15, -0.7, -15, -1.1, -4.4, -2.3, -4.4]).fill(0x3f6f3a).poly([0.7, -15, 1.9, -15, 2.3, -4.4, 1.1, -4.4]).fill(0x3f6f3a);
    g.ellipse(0, -21.9, 1.9, 0.8).fill(C.skin);
    g.moveTo(0, -13.4).lineTo(0, -9.6).moveTo(-1.3, -12.2).lineTo(1.3, -12.2).stroke({ width: 0.9, color: 0xd4b04a });
  },
  // Lambert, the merchant: a long green robe trimmed with fur, a red hat, a fat purse
  merchant: (g) => {
    figure(g, 'm', 0x2f5a4a, HAIR[1], { robe: true });
    g.rect(-5.2, -2.4, 10.4, 1.8).fill(0xd8c8a8);
    g.poly([-3.6, -15.4, 3.6, -15.4, 2.4, -13, -2.4, -13]).fill(0xd8c8a8);
    g.rect(-3.9, -9.8, 7.8, 1.1).fill(0x5a3b22);
    g.ellipse(-2.6, -7.8, 1.6, 1.9).fill(0x8e2f3a).stroke({ width: 0.4, color: 0x4a1a20 });
    g.ellipse(0, -21.2, 4.6, 1.6).fill(0x6b1f2a);
    g.roundRect(-2.8, -24.6, 5.6, 3.8, 1.2).fill(0x8e2f3a);
  },
  // Bertrand, the captain, as a knight: a red cloak, a mail coat, an azure surcoat with a gold chevron, a helm and its plume, a sword
  // Garin the one-eyed: a patched brown cloak over a grey tunic, a black patch over his right eye, a bundle on a stick
  rogue: (g) => {
    haft(g, 5.2, -7.6, 7.4, -17.2, 1);
    g.circle(7.6, -17.6, 1.8).fill(0x9a8a6a).stroke({ width: 0.4, color: 0x5a4a32 });
    figure(g, 'm', 0x6e6a5e, HAIR[2]);
    g.poly([-4.2, -15.6, 4.2, -15.6, 4.8, -7.4, 2.4, -8.6, 0, -7.2, -2.4, -8.6, -4.8, -7.4]).fill(0x6a4a2e).stroke({ width: 0.4, color: 0x3f2a18 });
    g.rect(-3, -12.6, 1.8, 1.6).fill(0x8a6a3e).rect(1.6, -10.4, 1.6, 1.4).fill(0x4f5a3a);
    g.moveTo(-3.2, -20.4).lineTo(3.3, -17.6).stroke({ width: 0.5, color: 0x1a1410 });
    g.ellipse(1.15, -18.9, 0.95, 0.8).fill(0x1a1410);
  },
  captain: (g) => {
    g.poly([-4, -15.4, 4, -15.4, 6, -1, -6, -1]).fill(0x8e2f2f).stroke({ width: 0.4, color: 0x5a1a1a });
    figure(g, 'm', 0x8a9098, HAIR[1]);
    g.rect(-2.7, -6.5, 2.2, 6).fill(0x8a9098).rect(0.5, -6.5, 2.2, 6).fill(0x8a9098);
    g.poly([-3, -15, 3, -15, 3.6, -4.6, -3.6, -4.6]).fill(0x2f4f8e).stroke({ width: 0.4, color: 0x1c2f55 });
    g.moveTo(-3.2, -6.4).lineTo(0, -10.6).lineTo(3.2, -6.4).stroke({ width: 1.1, color: 0xd8a72a });
    g.rect(-3.9, -9.4, 7.8, 0.9).fill(0x5a3b22);
    // the sword at his left hip
    g.moveTo(-3.6, -8.4).lineTo(-5.4, -1).stroke({ width: 1.2, color: 0x3a2a1a });
    g.moveTo(-4.8, -9.6).lineTo(-2.4, -9).stroke({ width: 0.9, color: 0xc9a227 });
    // the helm: steel over the head, a dark slit, a red plume
    g.poly([-3.6, -16.8, -3.6, -20.4, -2, -22.8, 0, -23.4, 2, -22.8, 3.6, -20.4, 3.6, -16.8]).fill(0xc4cad1).stroke({ width: 0.5, color: STEEL_DARK });
    g.rect(-2.6, -19.4, 5.2, 0.8).fill(0x2f2f33);
    g.moveTo(0, -23.2).quadraticCurveTo(-1, -27.5, -5, -26.4).stroke({ width: 1.8, color: 0xb83a30 });
  },
};

export function notable(role: Exclude<Role, 'chief'>): Graphics {
  const g = new Graphics();
  NOTABLE_LOOKS[role](g);
  return g;
}
