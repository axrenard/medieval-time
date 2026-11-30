// The town's fortified buildings, drawn from boxes, battlements and round towers: the keep (a great square tower with
// four corner towers), the barracks (wings around a training yard), the arsenal (a fortified block, its gate between two
// towers), the prison (a dark walled yard, its cell block and round tower, a gatehouse, a watchtower). Imported by buildings.mjs.
import { Art, P, PAL } from './lib.mjs';

const TOP = '#a39a8a', DARK = '#2e2a26';
const quiet = ' stroke-opacity="0.55"';

/** A box of stone (or wood) from tile (x0, y0) to (x1, y1), between heights z0 and z1: its two visible faces and its top. */
function box(a, x0, y0, x1, y1, z0, z1, { L = PAL.stoneLight, R = PAL.stone, T = TOP, course = 6 } = {}) {
  a.poly([P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)], L);
  a.poly([P(x1, y1, z0), P(x1, y0, z0), P(x1, y0, z1), P(x1, y1, z1)], R);
  if (T) a.poly([P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], T);
  if (course) for (let z = z0 + course, k = 0; z < z1 - 1; z += course, k++) {
    a.line(P(x0, y1, z), P(x1, y1, z), PAL.joint, 0.6, quiet);
    a.line(P(x1, y1, z), P(x1, y0, z), PAL.joint, 0.6, quiet);
    // the vertical joints, staggered from one course to the next
    for (let u = x0 + (k % 2 ? 0.12 : 0.24); u < x1 - 0.05; u += 0.26) a.line(P(u, y1, z - course), P(u, y1, z), PAL.joint, 0.5, quiet);
    for (let u = y0 + (k % 2 ? 0.12 : 0.24); u < y1 - 0.05; u += 0.26) a.line(P(x1, u, z - course), P(x1, u, z), PAL.joint, 0.5, quiet);
  }
  a.line(P(x1, y1, z0), P(x1, y1, z1), PAL.stoneShade, 0.8);
}

/** Battlements on the edges of a box's top at height z (back edges first, then the front ones). */
function crenels(a, x0, y0, x1, y1, z, { h = 7, step = 0.3, w = 0.16, t = 0.12, colours = {} } = {}) {
  const run = (from, to, f) => { for (let u = from; u + w <= to + 1e-6; u += step) f(u); };
  const c = { course: 0, ...colours };
  run(x0, x1, (u) => box(a, u, y0, u + w, y0 + t, z, z + h, c));
  run(y0, y1, (u) => box(a, x0, u, x0 + t, u + w, z, z + h, c));
  run(x0, x1, (u) => box(a, u, y1 - t, u + w, y1, z, z + h, c));
  run(y0, y1, (u) => box(a, x1 - t, u, x1, u + w, z, z + h, c));
}

/** An arrow slit on the left face (plane y) or the right face (plane x). */
const slitL = (a, x, y, z, h = 9) => a.poly([P(x - 0.025, y, z), P(x + 0.025, y, z), P(x + 0.025, y, z + h), P(x - 0.025, y, z + h)], DARK);
const slitR = (a, x, y, z, h = 9) => a.poly([P(x, y - 0.025, z), P(x, y + 0.025, z), P(x, y + 0.025, z + h), P(x, y - 0.025, z + h)], DARK);

/** An arched gate on the left face (plane y), from x0 to x1, with its portcullis. */
function gate(a, x0, x1, y, h) {
  const xm = (x0 + x1) / 2, arch = Array.from({ length: 9 }, (_, i) => { const th = Math.PI * i / 8; return P(xm + ((x1 - x0) / 2) * Math.cos(th), y, h - 6 + 6 * Math.sin(th)); });
  a.poly([P(x0, y, 0), P(x1, y, 0), ...arch], DARK);
  for (let k = 1; k < 5; k++) { const u = x0 + ((x1 - x0) * k) / 5; a.line(P(u, y, 0), P(u, y, h - 2), PAL.iron, 1.1); }
  for (let z = 4; z < h - 3; z += 5) a.line(P(x0, y, z), P(x1, y, z), PAL.iron, 1);
  arch.forEach((p, i) => { if (i) a.line(arch[i - 1], p, PAL.stoneShade, 1.4); });
}

/** A round tower: its body (lit on the left), its courses, and a slate cone or battlements on top. */
function tower(a, cx, cy, r, z0, z1, { cone = true, roofH = 42, slits = [], light = PAL.stoneLight, dark = PAL.stone, top = TOP } = {}) {
  const b = P(cx, cy, z0), t = P(cx, cy, z1), rx = r * 45.25, ry = rx / 2;
  const arc = (c, from, to, n = 14, k = 1) => Array.from({ length: n + 1 }, (_, i) => { const th = from + ((to - from) * i) / n; return [c[0] + rx * k * Math.cos(th), c[1] + ry * k * Math.sin(th)]; });
  a.poly([[t[0] - rx, t[1]], ...arc(b, Math.PI, 0), [t[0] + rx, t[1]]], light);
  const k0 = 0.25, th0 = Math.acos(k0);
  a.poly([[t[0] + k0 * rx, t[1]], ...arc(b, th0, 0, 8), [t[0] + rx, t[1]]], dark);
  for (let z = z0 + 7; z < z1 - 2; z += 7) {
    const pts = arc(P(cx, cy, z), Math.PI, 0, 12);
    pts.forEach((p, i) => { if (i) a.line(pts[i - 1], p, PAL.joint, 0.5, quiet); });
  }
  for (const z of slits) { const c = P(cx, cy, z); a.poly([[c[0] - 1.6, c[1] + ry], [c[0] + 1.6, c[1] + ry], [c[0] + 1.6, c[1] + ry - 9], [c[0] - 1.6, c[1] + ry - 9]], DARK); }
  if (cone) {
    const apex = [t[0], t[1] - roofH], eave = arc(t, Math.PI, 0, 14, 1.18);
    a.poly([apex, ...eave], PAL.slate);
    a.poly([apex, ...eave.filter((p) => p[0] >= t[0] - 0.01)], PAL.slateShade);
    for (const p of [eave[3], eave[7], eave[11]]) a.line(apex, p, PAL.slateLine, 0.7, quiet);
    eave.forEach((p, i) => { if (i) a.line(eave[i - 1], p, PAL.slateLine, 1.2); });
    a.line(apex, [apex[0], apex[1] - 7], PAL.iron, 1.2);
    a.circle([apex[0], apex[1] - 7], 1.6, PAL.gold);
  } else {
    a.ellipse(t, rx, ry, top);
    a.ellipse(t, rx * 0.72, ry * 0.72, '#8e8678');
    for (let i = 0; i <= 8; i++) {
      const th = Math.PI * (i / 8), p = [t[0] + rx * 0.9 * Math.cos(th), t[1] + ry * 0.9 * Math.sin(th)];
      a.poly([[p[0] - 2.6, p[1] + 1], [p[0] + 2.6, p[1] + 1], [p[0] + 2.6, p[1] - 6], [p[0] - 2.6, p[1] - 6]], i < 4 ? dark : light);
    }
  }
}

/** A flag on a pole standing at (ix, iy) on top of something z high. */
function flag(a, ix, iy, z, colour, h = 30) {
  const p = P(ix, iy, z);
  a.line(p, [p[0], p[1] - h], PAL.timberDark, 1.6);
  a.poly([[p[0], p[1] - h], [p[0] + 18, p[1] - h + 4], [p[0] + 13, p[1] - h + 8], [p[0] + 18, p[1] - h + 12], [p[0], p[1] - h + 14]], colour, ` stroke="${PAL.timberDark}" stroke-width="0.6"`);
}

/** A long wing with a gable roof, its ridge along x ('x') or along y ('y'). */
function wing(a, x0, y0, x1, y1, z1, rh, ridge, { roof = [PAL.shingle, PAL.shingleShade, PAL.shingleLine], wall = PAL.woodLight } = {}) {
  box(a, x0, y0, x1, y1, 0, 9, { T: null, course: 4.5 });
  // planks above the stone footing
  box(a, x0, y0, x1, y1, 9, z1, { L: '#a8733c', R: '#8b5a2b', T: null, course: 0 });
  for (let u = x0 + 0.1; u < x1; u += 0.1) a.line(P(u, y1, 9), P(u, y1, z1), PAL.timberDark, 0.4, quiet);
  for (let u = y0 + 0.1; u < y1; u += 0.1) a.line(P(x1, u, 9), P(x1, u, z1), PAL.timberDark, 0.4, quiet);
  const o = 0.12;
  if (ridge === 'x') {
    const ym = (y0 + y1) / 2;
    a.poly([P(x0 - o, y0 - o, z1), P(x1 + o, y0 - o, z1), P(x1 + o, ym, z1 + rh), P(x0 - o, ym, z1 + rh)], roof[1]);
    a.poly([P(x1, y1, z1), P(x1, y0, z1), P(x1, ym, z1 + rh)], wall);
    a.poly([P(x0 - o, y1 + o, z1), P(x1 + o, y1 + o, z1), P(x1 + o, ym, z1 + rh), P(x0 - o, ym, z1 + rh)], roof[0]);
    for (const k of [0.25, 0.5, 0.75]) a.line(P(x0 - o, ym + (y1 + o - ym) * k, z1 + rh * (1 - k)), P(x1 + o, ym + (y1 + o - ym) * k, z1 + rh * (1 - k)), roof[2], 0.8, quiet);
    a.line(P(x0 - o, ym, z1 + rh), P(x1 + o, ym, z1 + rh), roof[2], 2);
  } else {
    const xm = (x0 + x1) / 2;
    a.poly([P(x0 - o, y0 - o, z1), P(x0 - o, y1 + o, z1), P(xm, y1 + o, z1 + rh), P(xm, y0 - o, z1 + rh)], roof[0]);
    a.poly([P(x1 + o, y0 - o, z1), P(x1 + o, y1 + o, z1), P(xm, y1 + o, z1 + rh), P(xm, y0 - o, z1 + rh)], roof[1]);
    a.poly([P(x0, y1, z1), P(x1, y1, z1), P(xm, y1, z1 + rh)], wall);
    for (const k of [0.25, 0.5, 0.75]) a.line(P(xm + (x1 + o - xm) * k, y0 - o, z1 + rh * (1 - k)), P(xm + (x1 + o - xm) * k, y1 + o, z1 + rh * (1 - k)), roof[2], 0.8, quiet);
    a.line(P(xm, y0 - o, z1 + rh), P(xm, y1 + o, z1 + rh), roof[2], 2);
  }
}

/** A soldier at drill: helmet, tunic of the town's colour, shield and spear. */
function soldier(a, ix, iy, tunic, shield) {
  const p = P(ix, iy);
  a.ellipse([p[0], p[1] + 1], 5, 2, '#000000', ' fill-opacity="0.18"');
  a.line([p[0] - 1.5, p[1]], [p[0] - 1.5, p[1] - 6], '#4a3a2a', 1.8); a.line([p[0] + 1.5, p[1]], [p[0] + 1.5, p[1] - 6], '#4a3a2a', 1.8);
  a.poly([[p[0] - 3.6, p[1] - 5.5], [p[0] + 3.6, p[1] - 5.5], [p[0] + 3, p[1] - 14], [p[0] - 3, p[1] - 14]], tunic);
  a.circle([p[0], p[1] - 16.5], 2.6, '#e8b98f');
  a.poly([[p[0] - 3, p[1] - 17], [p[0] + 3, p[1] - 17], [p[0], p[1] - 21]], PAL.iron);
  a.line([p[0] + 4.5, p[1] + 1], [p[0] + 6.5, p[1] - 25], PAL.wood, 1.1);
  a.poly([[p[0] + 5.6, p[1] - 25], [p[0] + 6.8, p[1] - 30], [p[0] + 7.6, p[1] - 25]], '#9aa2ab');
  a.ellipse([p[0] - 4, p[1] - 10], 2.8, 4.2, shield, ` stroke="${PAL.gold}" stroke-width="0.8"`);
}
/** A straw dummy on its post. */
function dummy(a, ix, iy) {
  const p = P(ix, iy);
  a.line(p, [p[0], p[1] - 20], PAL.timberDark, 2);
  a.line([p[0] - 8, p[1] - 15], [p[0] + 8, p[1] - 15], PAL.timberDark, 1.8);
  a.ellipse([p[0], p[1] - 14], 4.5, 6, PAL.thatch, ` stroke="${PAL.thatchDark}" stroke-width="0.8"`);
  a.circle([p[0], p[1] - 23], 3.4, PAL.thatch, ` stroke="${PAL.thatchDark}" stroke-width="0.8"`);
}
/** A straw butt with its painted target, for the archers. */
function target(a, ix, iy) {
  const p = P(ix, iy);
  a.line([p[0] - 4, p[1]], [p[0] - 2, p[1] - 12], PAL.timberDark, 1.4); a.line([p[0] + 4, p[1]], [p[0] + 2, p[1] - 12], PAL.timberDark, 1.4);
  for (const [r, c] of [[8, '#e9dcc0'], [6, '#a8322a'], [4, '#e9dcc0'], [2, '#a8322a']]) a.circle([p[0], p[1] - 14], r, c, r === 8 ? ` stroke="${PAL.thatchDark}" stroke-width="1"` : '');
}
/** A rack of spears. */
function rack(a, ix, iy) {
  const p = P(ix, iy);
  a.line([p[0] - 10, p[1] - 10], [p[0] + 10, p[1] - 6], PAL.timberDark, 1.6);
  for (let k = 0; k < 5; k++) {
    const x = p[0] - 8 + k * 4, y = p[1] - 9 + k * 0.8;
    a.line([x, y + 10], [x, y - 14], PAL.wood, 1.1);
    a.poly([[x - 1.4, y - 14], [x, y - 19], [x + 1.4, y - 14]], '#9aa2ab');
  }
}

/** Iron spikes along the top of a wall, from one end to the other (at height z). */
function spikes(a, from, to, z) {
  const n = Math.max(2, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) * 5));
  for (let k = 0; k <= n; k++) {
    const p = P(from[0] + ((to[0] - from[0]) * k) / n, from[1] + ((to[1] - from[1]) * k) / n, z);
    a.poly([[p[0] - 1.3, p[1]], [p[0] + 1.3, p[1]], [p[0], p[1] - 6]], PAL.iron);
  }
}
/** A prisoner in grey, a chain from his ankle to an iron ball. */
function prisoner(a, ix, iy) {
  const p = P(ix, iy);
  a.ellipse([p[0], p[1] + 1], 5, 2, '#000000', ' fill-opacity="0.18"');
  a.line([p[0] - 1.5, p[1]], [p[0] - 1.5, p[1] - 6], '#5a554e', 1.8); a.line([p[0] + 1.5, p[1]], [p[0] + 1.5, p[1] - 6], '#5a554e', 1.8);
  a.poly([[p[0] - 3.6, p[1] - 5.5], [p[0] + 3.6, p[1] - 5.5], [p[0] + 3, p[1] - 14], [p[0] - 3, p[1] - 14]], '#8d8a84');
  for (const z of [-7.5, -10.5]) a.line([p[0] - 3.4, p[1] + z], [p[0] + 3.4, p[1] + z], '#5a554e', 1);
  a.circle([p[0], p[1] - 16.5], 2.6, '#e8b98f');
  a.line([p[0] + 1.5, p[1]], [p[0] + 7, p[1] + 2], '#3a3a3a', 0.9);
  a.circle([p[0] + 8.5, p[1] + 2], 2.4, '#2e2e2e');
}

export function fortPictures(pictures) {
  // ---------- the prison: a dark walled yard with iron spikes, the cell block and its round tower at the back,
  // a gatehouse with an iron-bound door and a lantern, a watchtower at the corner; prisoners at the chain, a guard ----------
  {
    const a = new Art(4, 4, 0.4);
    a.shadow(1);
    const W = { L: '#9a958c', R: '#7c776f', T: '#6f6a62' };
    const lo = 0.45, hi = 3.55, back = 1.45, wall = 24, low = 13;
    // the yard of trodden earth
    a.poly([P(lo, lo), P(hi, lo), P(hi, hi), P(lo, hi)], '#a3967d');
    for (const [x, y] of [[1.6, 2.2], [2.5, 2.9], [3.0, 1.9]]) a.ellipse(P(x, y), 10, 3.5, '#8f8369', ' fill-opacity="0.6"');
    // the round tower of the cells, at the back corner, and the cell block along the back
    tower(a, 0.75, 0.75, 0.55, 0, 52, { cone: false, slits: [], light: W.L, dark: W.R, top: W.T });
    const tw = P(0.75, 0.75);
    for (const z of [18, 34]) a.poly([[tw[0] + 6, tw[1] - z + 8], [tw[0] + 13, tw[1] - z + 8], [tw[0] + 13, tw[1] - z], [tw[0] + 6, tw[1] - z]], '#2e2a26');
    box(a, 1.25, lo, hi, back, 0, 34, { ...W, course: 5.5 });
    a.poly([P(1.15, lo - 0.1, 34), P(hi + 0.1, lo - 0.1, 34), P(hi + 0.1, back + 0.1, 34), P(1.15, back + 0.1, 34)], '#5f5b55');
    spikes(a, [1.25, back], [hi, back], 34); spikes(a, [hi, back], [hi, lo], 34);
    // its barred windows onto the yard, two rows of cells
    for (const z of [8, 21]) for (let x = 1.55; x < hi - 0.15; x += 0.42) {
      a.poly([P(x - 0.07, back, z), P(x + 0.07, back, z), P(x + 0.07, back, z + 7), P(x - 0.07, back, z + 7)], '#2e2a26');
      for (const dx of [-0.035, 0, 0.035]) a.line(P(x + dx, back, z), P(x + dx, back, z + 7), PAL.iron, 1);
    }
    for (const z of [8, 21]) for (const y of [0.7, 1.15]) {
      a.poly([P(hi, y - 0.06, z), P(hi, y + 0.06, z), P(hi, y + 0.06, z + 7), P(hi, y - 0.06, z + 7)], '#2e2a26');
      for (const dy of [-0.03, 0, 0.03]) a.line(P(hi, y + dy, z), P(hi, y + dy, z + 7), PAL.iron, 1);
    }
    // the wall on the left side, its spikes
    box(a, lo, back, lo + 0.15, hi, 0, wall, { ...W, course: 5 });
    spikes(a, [lo + 0.15, back], [lo + 0.15, hi], wall);
    // in the yard: the stocks, a post with its chained prisoners, a guard with his halberd
    const st = P(2.95, 1.85);
    a.poly([[st[0] - 10, st[1] - 7], [st[0] + 10, st[1] - 3], [st[0] + 10, st[1]], [st[0] - 10, st[1] - 4]], PAL.wood);
    for (const dx of [-5, 0, 5]) a.circle([st[0] + dx, st[1] - 3.5 + dx * 0.2], 1.5, '#3b2f25');
    a.line([st[0] - 9, st[1] - 4], [st[0] - 9, st[1] + 4], PAL.timberDark, 1.6); a.line([st[0] + 9, st[1]], [st[0] + 9, st[1] + 7], PAL.timberDark, 1.6);
    const post = P(1.15, 1.95);
    a.line(post, [post[0], post[1] - 22], PAL.timberDark, 2.4);
    prisoner(a, 0.95, 2.3); prisoner(a, 1.4, 2.2); prisoner(a, 1.15, 2.75);
    soldier(a, 2.75, 2.45, '#4a4f55', '#7c776f');
    // the wall on the right side, the front wall and its gatehouse, the watchtower at the corner
    box(a, hi - 0.15, back, hi, hi, 0, low, { ...W, course: 4.5 });
    spikes(a, [hi, back], [hi, hi], low);
    box(a, lo, hi - 0.15, 1.65, hi, 0, low, { ...W, course: 4.5 });
    spikes(a, [lo, hi], [1.65, hi], low);
    box(a, 2.45, hi - 0.15, hi - 0.15, hi, 0, low, { ...W, course: 4.5 });
    spikes(a, [2.45, hi], [hi - 0.15, hi], low);
    box(a, 1.6, hi - 0.3, 2.5, hi + 0.1, 0, 34, { ...W, course: 5.5 });
    crenels(a, 1.6, hi - 0.3, 2.5, hi + 0.1, 34, { h: 6, step: 0.22, w: 0.12, t: 0.1, colours: W });
    const g = hi + 0.1;
    a.poly([P(1.85, g, 0), P(2.25, g, 0), P(2.25, g, 15), P(2.05, g, 19), P(1.85, g, 15)], '#3b2f25');
    for (const z of [3, 8, 13]) a.line(P(1.85, g, z), P(2.25, g, z), PAL.iron, 1.2);
    for (const x of [1.95, 2.15]) for (const z of [5, 11]) a.circle(P(x, g, z), 0.9, PAL.iron);
    const lamp = P(2.35, g, 20);
    a.line([lamp[0], lamp[1]], [lamp[0] + 4, lamp[1] - 2], PAL.iron, 1);
    a.poly([[lamp[0] + 2.5, lamp[1] - 1], [lamp[0] + 5.5, lamp[1] - 1], [lamp[0] + 5.5, lamp[1] + 4], [lamp[0] + 2.5, lamp[1] + 4]], '#f2c14e', ` stroke="${PAL.iron}" stroke-width="0.7"`);
    // the watchtower: stone below, a wooden guard room under a slab roof
    const t0 = hi - 0.38, t1 = hi + 0.05;
    box(a, t0, t0, t1, t1, 0, 46, { L: '#86817a', R: '#6c6862', T: '#5f5b55', course: 5.5 });
    box(a, t0 - 0.07, t0 - 0.07, t1 + 0.07, t1 + 0.07, 46, 60, { L: '#a8733c', R: '#8b5a2b', T: null, course: 0 });
    a.poly([P(t0 + 0.08, t1 + 0.07, 49), P(t1 - 0.08, t1 + 0.07, 49), P(t1 - 0.08, t1 + 0.07, 57), P(t0 + 0.08, t1 + 0.07, 57)], '#2e2a26');
    a.poly([P(t1 + 0.07, t1 - 0.08, 49), P(t1 + 0.07, t0 + 0.08, 49), P(t1 + 0.07, t0 + 0.08, 57), P(t1 + 0.07, t1 - 0.08, 57)], '#2e2a26');
    const ap = P((t0 + t1) / 2, (t0 + t1) / 2, 78);
    a.poly([P(t0 - 0.15, t1 + 0.15, 60), P(t1 + 0.15, t1 + 0.15, 60), ap], PAL.lauze);
    a.poly([P(t1 + 0.15, t1 + 0.15, 60), P(t1 + 0.15, t0 - 0.15, 60), ap], PAL.lauzeShade);
    flag(a, (t0 + t1) / 2, (t0 + t1) / 2, 78, '#4a4f55', 16);
    pictures.prison = a;
  }

  // ---------- the keep: a great square tower, battlemented, four round towers at its corners under slate cones ----------
  {
    const a = new Art(4, 4, 0.6);
    a.shadow(1);
    const lo = 0.8, hi = 3.2, H = 96, TH = 112, r = 0.42;
    tower(a, lo, lo, r, 0, TH);
    box(a, 0.6, 0.6, 3.4, 3.4, 0, 6, { L: PAL.stoneShade, R: PAL.joint, course: 0 });
    box(a, lo, lo, hi, hi, 0, H, { course: 6.5 });
    // a darker band of machicolations under the battlements
    a.poly([P(lo, hi, H - 6), P(hi, hi, H - 6), P(hi, hi, H), P(lo, hi, H)], PAL.stone);
    a.poly([P(hi, hi, H - 6), P(hi, lo, H - 6), P(hi, lo, H), P(hi, hi, H)], PAL.stoneShade);
    for (let u = lo + 0.1; u < hi; u += 0.2) { a.line(P(u, hi, H - 6), P(u, hi, H - 1), DARK, 1.2, ' stroke-opacity="0.5"'); a.line(P(hi, u, H - 6), P(hi, u, H - 1), DARK, 1.2, ' stroke-opacity="0.5"'); }
    crenels(a, lo, lo, hi, hi, H, { h: 8 });
    flag(a, 2, 2, H, '#3a5aa0', 36);
    // the door, up a flight of steps, and the slits
    const dy = hi;
    a.poly([P(1.75, dy, 0), P(2.25, dy, 0), P(2.25, dy + 0.35, 0), P(1.75, dy + 0.35, 0)], PAL.stoneShade);
    a.poly([P(1.85, dy, 0), P(2.15, dy, 0), P(2.15, dy, 16), P(2, dy, 20), P(1.85, dy, 16)], PAL.door);
    for (const z of [30, 54, 76]) { for (const x of [1.4, 2.6]) slitL(a, x, dy, z, 10); for (const y of [1.4, 2.0, 2.6]) slitR(a, hi, y, z, 10); }
    tower(a, lo, hi, r, 0, TH, { slits: [36, 70] });
    tower(a, hi, lo, r, 0, TH, { slits: [36, 70] });
    tower(a, hi, hi, r, 0, TH, { slits: [22, 50, 80] });
    pictures.keep = a;
  }

  // ---------- the barracks: two wings at the back, a training yard, a low battlemented wall and its gate in front ----------
  {
    const a = new Art(4, 4, 0.3);
    a.shadow(1);
    // the yard: beaten sand
    a.poly([P(1.25, 1.25), P(3.7, 1.25), P(3.7, 3.7), P(1.25, 3.7)], '#d8c28c');
    for (const [x, y] of [[1.8, 2.2], [2.6, 1.7], [3.1, 2.9], [2.2, 3.2]]) a.ellipse(P(x, y), 9, 3, '#c7ad74', ' fill-opacity="0.6"');
    wing(a, 0.3, 0.3, 3.7, 1.25, 24, 18, 'x');
    wing(a, 0.3, 1.25, 1.25, 3.7, 24, 18, 'y');
    // doors and windows onto the yard
    for (const x of [1.7, 2.6, 3.4]) { a.poly([P(x - 0.08, 1.25, 0), P(x + 0.08, 1.25, 0), P(x + 0.08, 1.25, 11), P(x - 0.08, 1.25, 11)], PAL.door); a.poly([P(x - 0.06, 1.25, 15), P(x + 0.06, 1.25, 15), P(x + 0.06, 1.25, 20), P(x - 0.06, 1.25, 20)], PAL.glass); }
    for (const y of [1.7, 2.5, 3.3]) { a.poly([P(1.25, y - 0.08, 0), P(1.25, y + 0.08, 0), P(1.25, y + 0.08, 11), P(1.25, y - 0.08, 11)], PAL.door); a.poly([P(1.25, y - 0.06, 15), P(1.25, y + 0.06, 15), P(1.25, y + 0.06, 20), P(1.25, y - 0.06, 20)], PAL.glass); }
    // shields hung on the walls
    for (const x of [2.15, 3.0]) a.ellipse(P(x, 1.25, 16), 3.2, 4.2, '#a8322a', ` stroke="${PAL.gold}" stroke-width="0.8"`);
    // the yard at drill
    dummy(a, 1.75, 1.8); dummy(a, 2.35, 1.75);
    target(a, 3.35, 1.7);
    rack(a, 1.6, 3.1);
    soldier(a, 2.4, 2.6, '#3a5aa0', '#a8322a'); soldier(a, 2.85, 2.45, '#3a5aa0', '#a8322a'); soldier(a, 2.7, 3.05, '#a8322a', '#3a5aa0');
    // the low wall in front, battlemented, its gate on the left side
    box(a, 1.25, 3.58, 1.95, 3.7, 0, 12, { course: 4 });
    box(a, 2.45, 3.58, 3.58, 3.7, 0, 12, { course: 4 });
    crenels(a, 1.25, 3.58, 1.95, 3.7, 12, { h: 5, step: 0.24, w: 0.12, t: 0.1 });
    crenels(a, 2.45, 3.58, 3.58, 3.7, 12, { h: 5, step: 0.24, w: 0.12, t: 0.1 });
    box(a, 3.58, 1.25, 3.7, 3.7, 0, 12, { course: 4 });
    crenels(a, 3.58, 1.25, 3.7, 3.7, 12, { h: 5, step: 0.24, w: 0.12, t: 0.1 });
    // the gate posts and the banner over it
    box(a, 1.85, 3.5, 2.05, 3.75, 0, 22, { course: 5 });
    box(a, 2.35, 3.5, 2.55, 3.75, 0, 22, { course: 5 });
    a.poly([P(2.05, 3.75, 22), P(2.35, 3.75, 22), P(2.35, 3.75, 26), P(2.05, 3.75, 26)], PAL.timberDark);
    a.poly([P(2.08, 3.75, 22), P(2.32, 3.75, 22), P(2.29, 3.75, 10), P(2.2, 3.75, 7), P(2.11, 3.75, 10)], '#3a5aa0', ` stroke="${PAL.gold}" stroke-width="0.7"`);
    pictures.barracks = a;
  }

  // ---------- the arsenal: a fortified block, battlements, a gate with its portcullis between two towers, a turret ----------
  {
    const a = new Art(3, 3, 0.3);
    a.shadow(1);
    const lo = 0.35, hi = 2.6, H = 46;
    box(a, lo, lo, hi, hi, 0, H, { course: 6 });
    crenels(a, lo, lo, hi, hi, H);
    flag(a, 1.5, 1.5, H, '#a8322a', 32);
    for (const z of [14, 28]) for (const y of [0.8, 1.4, 2.0]) slitR(a, hi, y, z, 9);
    // banners hanging from the battlements on the right face
    for (const y of [0.95, 1.85]) a.poly([P(hi, y - 0.12, H), P(hi, y + 0.12, H), P(hi, y + 0.12, H - 16), P(hi, y, H - 20), P(hi, y - 0.12, H - 16)], '#a8322a', ` stroke="${PAL.gold}" stroke-width="0.8"`);
    // stone shot piled by the wall, a stack of spears
    const pile = P(2.85, 1.2);
    for (const [dx, dy, r] of [[-6, 0, 3], [0, 1, 3], [6, 0, 3], [-3, -4, 3], [3, -4, 3], [0, -8, 3]]) a.circle([pile[0] + dx, pile[1] + dy], r, '#8f8676', ` stroke="${PAL.joint}" stroke-width="0.6"`);
    const st = P(2.9, 2.0);
    for (let k = 0; k < 5; k++) a.line([st[0] - 6 + k * 3, st[1]], [st[0] - 3 + k * 2, st[1] - 26], PAL.wood, 1.1);
    // the gate between its two towers
    gate(a, 1.05, 1.65, hi, 26);
    box(a, 0.6, hi - 0.1, 1.05, hi + 0.15, 0, 60, { course: 6 });
    crenels(a, 0.6, hi - 0.1, 1.05, hi + 0.15, 60, { h: 6, step: 0.2, w: 0.12, t: 0.1 });
    slitL(a, 0.82, hi + 0.15, 34, 10);
    box(a, 1.65, hi - 0.1, 2.1, hi + 0.15, 0, 60, { course: 6 });
    crenels(a, 1.65, hi - 0.1, 2.1, hi + 0.15, 60, { h: 6, step: 0.2, w: 0.12, t: 0.1 });
    slitL(a, 1.87, hi + 0.15, 34, 10);
    // the corner turret
    tower(a, hi, lo, 0.32, 0, 64, { cone: false, slits: [28] });
    pictures.arsenal = a;
  }
}
