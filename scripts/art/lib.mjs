// Shared tools to draw isometric buildings as SVG (one file per building in src/render/art/).
// Coordinates: the footprint's top corner is (0, 0); a tile is 64 x 32 px; z is the height in px.

export const P = (ix, iy, z = 0) => [(ix - iy) * 32, (ix + iy) * 16 - z];
export const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const f = (n) => Math.round(n * 10) / 10;
const pts = (list) => list.map(([x, y]) => `${f(x)},${f(y)}`).join(' ');

/** A tiny pseudo-random generator: the same drawing every time. */
export function rand(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export const PAL = {
  // daub (clay and straw on wattle), lit side and shaded side; timber
  daub: '#ead8ae', daubShade: '#cdb789', daubStain: '#d9c290', timber: '#5b3a1e', timberDark: '#432a14',
  // thatch: golden straw, its shade, the dark fringe at the eaves, the ridge
  thatch: '#d2aa5e', thatchShade: '#b18a45', thatchDark: '#8f6c33', thatchLine: '#9c7838', ridge: '#7a5a2a',
  // clay tiles
  tile: '#b8613c', tileShade: '#94492b', tileLine: '#7a3a22',
  // slate
  slate: '#5579ad', slateShade: '#3f5f8e', slateLine: '#2f4870',
  // wooden shingles (split oak, weathered), stone slabs (lauzes)
  shingle: '#8f7a5c', shingleShade: '#6f5d45', shingleLine: '#4d3f2e',
  lauze: '#aaa497', lauzeShade: '#8b8579', lauzeLine: '#5d584f',
  // logs (a log cabin)
  log: '#9a6a3a', logShade: '#7a522c', logEnd: '#d2b27c',
  stone: '#bcb3a3', stoneLight: '#d6cebf', stoneShade: '#9d9483', joint: '#81786a',
  glass: '#2e3a44', door: '#6b4320', doorDark: '#4d2f16', shutter: '#5d7a40', shutterDark: '#47602f',
  wood: '#8b5a2b', woodLight: '#a8733c', iron: '#4a4f55', gold: '#c9a227', red: '#9a2f2f',
};

/** The fill of the lit slope, the shaded slope and the lines of a roof, by its kind. */
function roofColours(kind) {
  return kind === 'thatch' ? [PAL.thatch, PAL.thatchShade, PAL.thatchLine]
    : kind === 'tiles' ? [PAL.tile, PAL.tileShade, PAL.tileLine]
    : kind === 'shingle' ? [PAL.shingle, PAL.shingleShade, PAL.shingleLine]
    : kind === 'lauze' ? [PAL.lauze, PAL.lauzeShade, PAL.lauzeLine]
    : [PAL.slate, PAL.slateShade, PAL.slateLine];
}

/** An SVG under construction for a building of w x h tiles. */
export class Art {
  constructor(w, h, inset = 0.2) {
    this.w = w; this.h = h; this.i = inset;
    this.out = [];
    this.points = {};
    /** a mirrored variant: what stands on one face goes to the other, but the light still comes from the left */
    this.mirror = false;
  }
  /** The face and place of a door or a window, mirrored if need be (square footprints). */
  side(face, t) { return this.mirror ? [face === 'L' ? 'R' : 'L', 1 - t] : [face, t]; }
  /** A point on the ground (or at height z), mirrored if need be. */
  spot(ix, iy, z = 0) { return this.mirror ? P(iy, ix, z) : P(ix, iy, z); }
  poly(list, fill, extra = '') { this.out.push(`<polygon points="${pts(list)}" fill="${fill}"${extra}/>`); }
  line(a, b, stroke, w = 1, extra = '') { this.out.push(`<line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" stroke="${stroke}" stroke-width="${w}"${extra}/>`); }
  circle(c, r, fill, extra = '') { this.out.push(`<circle cx="${f(c[0])}" cy="${f(c[1])}" r="${r}" fill="${fill}"${extra}/>`); }
  ellipse(c, rx, ry, fill, extra = '') { this.out.push(`<ellipse cx="${f(c[0])}" cy="${f(c[1])}" rx="${rx}" ry="${ry}" fill="${fill}"${extra}/>`); }
  /** The soft shadow on the ground. */
  shadow(k = 1) { this.ellipse(P(this.w / 2, this.h / 2, -2), 26 * (this.w + this.h) / 2 * k, 10 * (this.w + this.h) / 2 * k, '#000000', ' fill-opacity="0.12"'); }

  // the two faces seen: the left face (y = h - i), from its left corner (t = 0) to the front corner (t = 1),
  // and the right face (x = w - i), from the front corner (t = 0) to its right corner (t = 1)
  L(t, z) { const { w, h, i } = this; return P(i + t * (w - 2 * i), h - i, z); }
  R(t, z) { const { w, h, i } = this; return P(w - i, (h - i) - t * (h - 2 * i), z); }
  quadL(t0, t1, z0, z1, fill, extra) { this.poly([this.L(t0, z0), this.L(t1, z0), this.L(t1, z1), this.L(t0, z1)], fill, extra); }
  quadR(t0, t1, z0, z1, fill, extra) { this.poly([this.R(t0, z0), this.R(t1, z0), this.R(t1, z1), this.R(t0, z1)], fill, extra); }

  /** Wattle and daub walls in a timber frame (posts at the given fractions), from z0 to z1. */
  daubWalls(z0, z1, { posts = [0, 0.5, 1], braces = true, seed = 1 } = {}) {
    const rnd = rand(seed);
    this.quadL(0, 1, z0, z1, PAL.daub);
    this.quadR(0, 1, z0, z1, PAL.daubShade);
    // a few weathered patches on the daub
    for (let k = 0; k < 4; k++) {
      const t = 0.1 + rnd() * 0.8, z = z0 + 3 + rnd() * (z1 - z0 - 6);
      (k % 2 ? this.quadR : this.quadL).call(this, t, t + 0.08, z, z + 2.5, PAL.daubStain, ' fill-opacity="0.7"');
    }
    for (const face of ['L', 'R']) {
      const F = (t, z) => this[face](t, z);
      for (const t of posts) this.line(F(t, z0), F(t, z1), PAL.timber, 1.8);
      this.line(F(0, z0 + 0.8), F(1, z0 + 0.8), PAL.timberDark, 1.8);
      this.line(F(0, z1 - 0.6), F(1, z1 - 0.6), PAL.timber, 1.8);
      if (braces) for (let k = 0; k < posts.length - 1; k++) if (k % 2 === 0) this.line(F(posts[k], z0 + 1), F(posts[k + 1], z1 - 1), PAL.timber, 1.2);
    }
  }

  /** Stone walls with courses and joints, from z0 to z1. */
  stoneWalls(z0, z1, { course = 5, seed = 2 } = {}) {
    this.quadL(0, 1, z0, z1, PAL.stoneLight);
    this.quadR(0, 1, z0, z1, PAL.stone);
    const rnd = rand(seed);
    for (const face of ['L', 'R']) {
      const F = (t, z) => this[face](t, z);
      for (let z = z0 + course, k = 0; z < z1; z += course, k++) {
        this.line(F(0, z), F(1, z), PAL.joint, 0.6, ' stroke-opacity="0.6"');
        for (let t = (k % 2 ? 0.05 : 0.11) + rnd() * 0.02; t < 1; t += 0.12) this.line(F(t, z - course), F(t, z), PAL.joint, 0.5, ' stroke-opacity="0.5"');
      }
    }
  }

  door(face, t, z, width = 0.14, height = 12, arched = false) {
    [face, t] = this.side(face, t);
    const F = (tt, zz) => this[face](tt, zz);
    const top = [];
    if (arched) for (let k = 0; k <= 8; k++) { const a = Math.PI * k / 8; top.push(F(t - (width / 2) * Math.cos(a), z + height - 3 + 3 * Math.sin(a))); }
    else top.push(F(t + width / 2, z + height), F(t - width / 2, z + height));
    this.poly([F(t - width / 2, z), F(t + width / 2, z), ...(arched ? top.reverse() : top)], PAL.door);
    this.line(F(t, z), F(t, z + height - 1), PAL.doorDark, 0.7);
  }

  window(face, t, z, { width = 0.1, height = 5, shutters = true } = {}) {
    [face, t] = this.side(face, t);
    const Q = (a, b, z0, z1, fill) => this[face === 'L' ? 'quadL' : 'quadR'](a, b, z0, z1, fill);
    Q(t - width / 2, t + width / 2, z, z + height, PAL.glass);
    if (shutters) { Q(t - width, t - width / 2, z, z + height, PAL.shutter); Q(t + width / 2, t + width, z, z + height, PAL.shutterDark); }
    Q(t - width / 2 - 0.01, t + width / 2 + 0.01, z - 1, z, PAL.timber);
  }

  /**
   * A hipped roof from height z: a ridge along x (short on a square footprint), eaves overhanging by o.
   * kind: 'thatch' (thick straw, a dark fringe), 'tiles' or 'slate'. Returns the ridge's ends and the eave corners.
   */
  roof(z, rh, { o = 0.14, kind = 'thatch', ridgeK = 0.8, seed = 3 } = {}) {
    const { w, h, i } = this;
    const A = P(i - o, i - o, z), B = P(w - i + o, i - o, z), C = P(w - i + o, h - i + o, z), D = P(i - o, h - i + o, z);
    const half = (h - 2 * i + 2 * o) / 2 * ridgeK;
    const x0 = Math.min(w / 2, i - o + half), x1 = Math.max(w / 2, w - i + o - half);
    const R1 = P(x0, h / 2, z + rh), R2 = P(x1, h / 2, z + rh);
    const col = roofColours(kind);
    this.poly([A, B, R2, R1], col[1]);
    this.poly([D, A, R1], col[0]);
    this.poly([D, C, R2, R1], col[0]);
    this.poly([C, B, R2], col[1]);
    const rnd = rand(seed);
    if (kind === 'thatch') {
      // straw combed down the slopes, a thick dark fringe at the eaves
      for (let k = 0; k < 26; k++) {
        const t = rnd(), u = 0.15 + rnd() * 0.7;
        const a = lerp(lerp(D, C, t), lerp(R1, R2, t), u);
        this.line(a, lerp(a, lerp(D, C, t), 0.18), PAL.thatchLine, 0.8, ' stroke-opacity="0.75"');
      }
      for (let k = 0; k < 14; k++) {
        const t = rnd(), u = 0.15 + rnd() * 0.7;
        const a = lerp(lerp(C, B, t), R2, u);
        this.line(a, lerp(a, lerp(C, B, t), 0.18), PAL.thatchDark, 0.8, ' stroke-opacity="0.6"');
      }
      const fringe = (p, q, fill) => this.poly([p, q, [q[0], q[1] + 2.6], [p[0], p[1] + 2.6]], fill);
      fringe(D, C, PAL.thatchDark); fringe(C, B, PAL.thatchDark);
      this.line(R1, R2, PAL.ridge, 3);
      this.line(C, R2, PAL.thatchDark, 1.2, ' stroke-opacity="0.7"');
    } else {
      for (const t of [0.2, 0.4, 0.6, 0.8]) {
        this.line(lerp(D, R1, t), lerp(C, R2, t), col[2], 0.8, ' stroke-opacity="0.6"');
        this.line(lerp(C, R2, t), lerp(B, R2, t), col[2], 0.8, ' stroke-opacity="0.6"');
      }
      if (kind === 'tiles') for (let k = 0; k < 30; k++) {
        const t = rnd(), row = Math.floor(rnd() * 4) * 0.2 + 0.02;
        const a = lerp(lerp(D, C, t), lerp(R1, R2, t), row);
        this.line(a, lerp(a, lerp(R1, R2, t), 0.12), col[2], 0.6, ' stroke-opacity="0.5"');
      }
      if (kind === 'shingle' || kind === 'lauze') {
        this.joints((t, u) => lerp(lerp(D, C, t), lerp(R1, R2, t), u), kind === 'lauze' ? 0.16 : 0.09, col[2]);
        this.joints((t, u) => lerp(lerp(C, B, t), R2, u), kind === 'lauze' ? 0.22 : 0.13, col[2]);
      }
      this.line(D, C, col[2], 1.3); this.line(C, B, col[2], 1.3);
      this.line(R1, R2, col[2], 2); this.line(C, R2, col[2], 1);
    }
    return { A, B, C, D, R1, R2 };
  }

  /** Staggered joints between the courses of a slope (shingles, slabs): at(t along the eave, u up the slope). */
  joints(at, step, colour) {
    for (let row = 0; row < 5; row++) {
      const u0 = row * 0.2, u1 = u0 + 0.2;
      for (let t = (row % 2 ? step / 2 : 0) + step; t < 1 - 1e-6; t += step) this.line(at(t, u0), at(t, u1), colour, 0.6, ' stroke-opacity="0.55"');
    }
  }

  /**
   * A gabled roof from height z: the ridge along x over the whole length, so that the right face ends in a gable
   * (a triangle of wall, `wall`, up to the ridge). Returns the eave corners, the ridge's ends and the gable's apex.
   */
  gableRoof(z, rh, { o = 0.12, kind = 'shingle', wall = PAL.wood, seed = 5 } = {}) {
    const { w, h, i } = this, ym = h / 2;
    const A = P(i - o, i - o, z - 1.5), B = P(w - i + o, i - o, z - 1.5), C = P(w - i + o, h - i + o, z - 1.5), D = P(i - o, h - i + o, z - 1.5);
    const R1 = P(i - o, ym, z + rh), R2 = P(w - i + o, ym, z + rh);
    const col = roofColours(kind);
    this.poly([A, B, R2, R1], col[1]);
    this.poly([this.R(0, z), this.R(1, z), P(w - i, ym, z + rh)], wall);
    this.poly([D, C, R2, R1], col[0]);
    const rnd = rand(seed);
    if (kind === 'thatch') {
      for (let k = 0; k < 24; k++) {
        const t = rnd(), u = 0.15 + rnd() * 0.7;
        const a = lerp(lerp(D, C, t), lerp(R1, R2, t), u);
        this.line(a, lerp(a, lerp(D, C, t), 0.18), PAL.thatchLine, 0.8, ' stroke-opacity="0.75"');
      }
      this.poly([D, C, [C[0], C[1] + 2.6], [D[0], D[1] + 2.6]], PAL.thatchDark);
    } else {
      for (const t of [0.2, 0.4, 0.6, 0.8]) this.line(lerp(D, R1, t), lerp(C, R2, t), col[2], 0.8, ' stroke-opacity="0.6"');
      if (kind === 'shingle' || kind === 'lauze') this.joints((t, u) => lerp(lerp(D, C, t), lerp(R1, R2, t), u), kind === 'lauze' ? 0.12 : 0.07, col[2]);
      this.line(D, C, col[2], 1.3);
    }
    // the verge boards along the gable, the ridge
    this.line(C, R2, PAL.timberDark, 1.8); this.line(R2, B, PAL.timberDark, 1.8);
    this.line(R1, R2, kind === 'thatch' ? PAL.ridge : col[2], kind === 'thatch' ? 3 : 2);
    return { A, B, C, D, R1, R2, apex: P(w - i, ym, z + rh) };
  }

  /** Walls of horizontal logs (a log cabin), from z0 to z1, the log ends crossing at the corners. */
  logWalls(z0, z1, { log = 3.4 } = {}) {
    this.quadL(0, 1, z0, z1, PAL.log);
    this.quadR(0, 1, z0, z1, PAL.logShade);
    for (const face of ['L', 'R']) {
      const F = (t, z) => this[face](t, z);
      for (let z = z0 + log; z < z1; z += log) this.line(F(0, z), F(1, z), PAL.timberDark, 0.9, ' stroke-opacity="0.75"');
      for (let z = z0 + log * 0.5; z < z1; z += log) this.line(F(0.02, z), F(0.98, z), '#b88550', 0.5, ' stroke-opacity="0.5"');
    }
    // the log ends at the three corners seen
    for (let z = z0 + log / 2, k = 0; z < z1; z += log, k++) for (const p of [this.L(0, z), this.L(1, z), this.R(1, z)]) {
      const dx = k % 2 ? 2.2 : -2.2;
      this.ellipse([p[0] + dx, p[1]], 1.7, 1.5, PAL.logEnd, ` stroke="${PAL.timberDark}" stroke-width="0.5"`);
    }
  }

  /** A wooden crate (a cube of planks) at (ix, iy), raised by z. */
  crate(ix, iy, s = 5, z = 0) {
    const c = this.spot(ix, iy, z);
    this.poly([[c[0] - s, c[1] - s * 1.5], [c[0], c[1] - 2 * s], [c[0] + s, c[1] - s * 1.5], [c[0], c[1] - s]], '#c4955a');
    this.poly([[c[0] - s, c[1] - s * 1.5], [c[0], c[1] - s], [c[0], c[1]], [c[0] - s, c[1] - s * 0.5]], PAL.woodLight);
    this.poly([[c[0] + s, c[1] - s * 1.5], [c[0], c[1] - s], [c[0], c[1]], [c[0] + s, c[1] - s * 0.5]], PAL.wood);
    this.line([c[0] - s, c[1] - s * 1.5], [c[0], c[1]], PAL.timberDark, 0.6);
    this.line([c[0] + s, c[1] - s * 1.5], [c[0], c[1]], PAL.timberDark, 0.6);
    this.line([c[0] - s, c[1] - s * 0.5], [c[0], c[1] - s], PAL.timberDark, 0.6);
  }

  /** A sawhorse with a log on it. */
  sawhorse(ix, iy) {
    const c = this.spot(ix, iy);
    for (const dx of [-6, 6]) { this.line([c[0] + dx - 2, c[1] + 1], [c[0] + dx + 2, c[1] - 8], PAL.timberDark, 1.1); this.line([c[0] + dx + 2, c[1] + 1], [c[0] + dx - 2, c[1] - 8], PAL.timberDark, 1.1); }
    this.poly([[c[0] - 10, c[1] - 9], [c[0] + 10, c[1] - 7], [c[0] + 10, c[1] - 4], [c[0] - 10, c[1] - 6]], PAL.log);
    this.ellipse([c[0] - 10, c[1] - 7.5], 1.4, 1.6, PAL.logEnd);
    this.line([c[0] + 2, c[1] - 9], [c[0] + 4, c[1] - 1], PAL.iron, 1);
  }

  /** A grindstone on its frame, a trough under it. */
  grindstone(ix, iy) {
    const c = this.spot(ix, iy);
    this.poly([[c[0] - 6, c[1]], [c[0] + 6, c[1]], [c[0] + 5, c[1] - 3], [c[0] - 5, c[1] - 3]], PAL.wood);
    this.line([c[0] - 4, c[1] - 2], [c[0] - 4, c[1] - 10], PAL.timberDark, 1.2);
    this.line([c[0] + 4, c[1] - 2], [c[0] + 4, c[1] - 10], PAL.timberDark, 1.2);
    this.ellipse([c[0], c[1] - 9], 3, 6, PAL.stoneShade, ` stroke="${PAL.joint}" stroke-width="0.6"`);
    this.ellipse([c[0] - 0.6, c[1] - 9], 1.8, 4.6, PAL.stoneLight);
    this.line([c[0] + 3, c[1] - 9], [c[0] + 7, c[1] - 12], PAL.iron, 1);
  }

  /** Antlers (a stag's) over a door or on a gable, their middle at point p. */
  antlers(p) {
    for (const d of [-1, 1]) {
      this.line(p, [p[0] + 5 * d, p[1] - 5], '#e8dcc0', 1.1);
      this.line([p[0] + 2.5 * d, p[1] - 2.5], [p[0] + 1.5 * d, p[1] - 6], '#e8dcc0', 0.9);
      this.line([p[0] + 5 * d, p[1] - 5], [p[0] + 7 * d, p[1] - 8], '#e8dcc0', 0.9);
      this.line([p[0] + 5 * d, p[1] - 5], [p[0] + 4 * d, p[1] - 9], '#e8dcc0', 0.9);
    }
    this.circle(p, 1.4, '#7a5a3a');
  }

  /** A small round tub (a dye pot, a vat) at (ix, iy). */
  tub(ix, iy, fill = '#5b7fae') {
    const c = this.spot(ix, iy);
    this.poly([[c[0] - 4, c[1] - 5], [c[0] + 4, c[1] - 5], [c[0] + 3.4, c[1]], [c[0] - 3.4, c[1]]], PAL.wood);
    this.ellipse([c[0], c[1] - 5], 4, 1.6, fill, ` stroke="${PAL.timberDark}" stroke-width="0.5"`);
  }

  /** A stone chimney through the roof at (ix, iy), its top at z; records its top for the smoke. */
  chimney(ix, iy, z, height = 12) {
    const c = this.spot(ix, iy, z);
    this.poly([[c[0] - 3.5, c[1] + 4], [c[0] - 3.5, c[1] - height + 2], [c[0], c[1] - height], [c[0], c[1] + 2]], PAL.stone);
    this.poly([[c[0], c[1] + 2], [c[0], c[1] - height], [c[0] + 3.5, c[1] - height + 2], [c[0] + 3.5, c[1] + 4]], PAL.stoneShade);
    this.poly([[c[0] - 4.5, c[1] - height + 2], [c[0], c[1] - height - 1], [c[0] + 4.5, c[1] - height + 2], [c[0], c[1] - height + 4]], PAL.stoneLight);
    this.points.chimney = { x: f(c[0]), y: f(c[1] - height - 1) };
  }

  /** A pile of split logs on the ground at (ix, iy). */
  logs(ix, iy) {
    const c = this.spot(ix, iy);
    for (let k = 0; k < 3; k++) for (let j = 0; j < 3 - k; j++) this.circle([c[0] + j * 4.4 + k * 2.2 - 4, c[1] - k * 3.6 - 2], 2.2, j % 2 ? PAL.woodLight : PAL.wood, ` stroke="${PAL.timberDark}" stroke-width="0.6"`);
  }

  /** A barrel on the ground at (ix, iy). */
  barrel(ix, iy) {
    const c = this.spot(ix, iy);
    this.poly([[c[0] - 3.5, c[1]], [c[0] - 3.5, c[1] - 8], [c[0] + 3.5, c[1] - 8], [c[0] + 3.5, c[1]]], PAL.wood);
    this.ellipse([c[0], c[1] - 8], 3.5, 1.5, PAL.woodLight);
    for (const z of [2, 6]) this.line([c[0] - 3.5, c[1] - z], [c[0] + 3.5, c[1] - z], PAL.iron, 0.8);
  }

  /** Walls of vertical planks (a barn, a store), from z0 to z1. */
  plankWalls(z0, z1, { boards = 14 } = {}) {
    this.quadL(0, 1, z0, z1, PAL.woodLight);
    this.quadR(0, 1, z0, z1, PAL.wood);
    for (const face of ['L', 'R']) {
      const F = (t, z) => this[face](t, z);
      for (let k = 1; k < boards; k++) this.line(F(k / boards, z0), F(k / boards, z1), PAL.timberDark, 0.6, ' stroke-opacity="0.6"');
      this.line(F(0, z0 + 1), F(1, z0 + 1), PAL.timberDark, 1.6);
      this.line(F(0, z1 - 0.8), F(1, z1 - 0.8), PAL.timberDark, 1.6);
    }
  }

  /** A chopping block with an axe stuck in it. */
  stump(ix, iy) {
    const c = this.spot(ix, iy);
    this.poly([[c[0] - 4, c[1]], [c[0] - 4, c[1] - 5], [c[0] + 4, c[1] - 5], [c[0] + 4, c[1]]], PAL.wood);
    this.ellipse([c[0], c[1] - 5], 4, 1.8, '#c9a46a');
    this.line([c[0] - 1, c[1] - 6], [c[0] - 6, c[1] - 13], PAL.timberDark, 1.2);
    this.poly([[c[0] - 1.5, c[1] - 5], [c[0] + 2, c[1] - 8], [c[0] + 0.5, c[1] - 9.5], [c[0] - 2.5, c[1] - 6.5]], PAL.iron);
  }

  /** A frame with hides drying. */
  hides(ix, iy) {
    const c = this.spot(ix, iy);
    this.line([c[0] - 6, c[1]], [c[0] - 6, c[1] - 15], PAL.timberDark, 1.3);
    this.line([c[0] + 6, c[1] + 2], [c[0] + 6, c[1] - 13], PAL.timberDark, 1.3);
    this.line([c[0] - 6, c[1] - 14], [c[0] + 6, c[1] - 12], PAL.timberDark, 1.3);
    this.poly([[c[0] - 5, c[1] - 13.5], [c[0] - 0.5, c[1] - 13], [c[0] - 1, c[1] - 5], [c[0] - 4.5, c[1] - 6]], '#b98a5a');
    this.poly([[c[0] + 0.5, c[1] - 12.8], [c[0] + 5, c[1] - 12.3], [c[0] + 4.5, c[1] - 5.5], [c[0] + 1, c[1] - 4.5]], '#9a6e44');
  }

  /** A workbench with a saw. */
  bench(ix, iy) {
    const c = this.spot(ix, iy);
    this.line([c[0] - 6, c[1]], [c[0] - 6, c[1] - 6], PAL.timberDark, 1.2);
    this.line([c[0] + 6, c[1] + 2], [c[0] + 6, c[1] - 4], PAL.timberDark, 1.2);
    this.poly([[c[0] - 8, c[1] - 6], [c[0] + 4, c[1] - 9], [c[0] + 8, c[1] - 4], [c[0] - 4, c[1] - 1]], PAL.woodLight);
    this.poly([[c[0] - 3, c[1] - 7.5], [c[0] + 3, c[1] - 9], [c[0] + 3.5, c[1] - 8], [c[0] - 2.5, c[1] - 6.5]], PAL.iron);
  }

  /** A line with dyed cloth drying. */
  cloth(ix, iy) {
    const c = this.spot(ix, iy);
    this.line([c[0] - 9, c[1] - 16], [c[0] + 9, c[1] - 12], PAL.timberDark, 0.9);
    this.line([c[0] - 9, c[1] + 1], [c[0] - 9, c[1] - 17], PAL.timberDark, 1.2);
    this.line([c[0] + 9, c[1] + 4], [c[0] + 9, c[1] - 13], PAL.timberDark, 1.2);
    this.poly([[c[0] - 7, c[1] - 15.5], [c[0] - 1, c[1] - 14.2], [c[0] - 1, c[1] - 5], [c[0] - 7, c[1] - 6.5]], '#7a4f8a');
    this.poly([[c[0] + 1, c[1] - 13.8], [c[0] + 7, c[1] - 12.5], [c[0] + 7, c[1] - 4], [c[0] + 1, c[1] - 5]], '#3f6fa0');
  }

  /** A clay bread oven, a glow in its mouth. */
  oven(ix, iy) {
    const c = this.spot(ix, iy);
    this.ellipse([c[0], c[1] - 4], 8, 7, '#c08a5a', ' stroke="#6b4318" stroke-width="0.8"');
    this.ellipse([c[0] - 2, c[1] - 2], 3, 2.4, '#f2a33a');
    this.ellipse([c[0] - 2, c[1] - 2], 1.5, 1.1, '#ffe08a');
  }

  /** The footprint's ground, filled (inset k tiles from its edges). */
  ground(fill, k = 0, extra = '') {
    const { w, h } = this;
    this.poly([P(k, k), P(w - k, k), P(w - k, h - k), P(k, h - k)], fill, extra);
  }

  /** A boulder at (ix, iy), of size s (px). */
  rock(ix, iy, s = 7, light = PAL.stoneLight, dark = PAL.stoneShade) {
    const c = this.spot(ix, iy);
    this.poly([[c[0] - s, c[1]], [c[0] - s * 0.7, c[1] - s * 0.8], [c[0] + s * 0.1, c[1] - s * 1.1], [c[0] + s, c[1] - s * 0.5], [c[0] + s * 0.9, c[1] + s * 0.2], [c[0], c[1] + s * 0.45]], dark);
    this.poly([[c[0] - s * 0.7, c[1] - s * 0.8], [c[0] + s * 0.1, c[1] - s * 1.1], [c[0] + s, c[1] - s * 0.5], [c[0] + s * 0.1, c[1] - s * 0.25]], light);
  }

  /** A dressed block of stone (a small cube) at (ix, iy), raised by z (stacked). */
  block(ix, iy, s = 5, z = 0) {
    const c = this.spot(ix, iy, z);
    this.poly([[c[0] - s, c[1] - s * 0.5], [c[0], c[1] - s], [c[0] + s, c[1] - s * 0.5], [c[0], c[1]]], PAL.stoneLight);
    this.poly([[c[0] - s, c[1] - s * 0.5], [c[0], c[1]], [c[0], c[1] + s * 0.8], [c[0] - s, c[1] + s * 0.3]], PAL.stone);
    this.poly([[c[0] + s, c[1] - s * 0.5], [c[0], c[1]], [c[0], c[1] + s * 0.8], [c[0] + s, c[1] + s * 0.3]], PAL.stoneShade);
  }

  /** A sheep grazing at (ix, iy), facing right or left. */
  sheep(ix, iy, left = false, wool = '#f3eee0') {
    const c = this.spot(ix, iy), d = left ? -1 : 1;
    this.ellipse([c[0], c[1] + 1], 6, 2.4, '#000000', ' fill-opacity="0.15"');
    for (const dx of [-3, 2.5]) this.line([c[0] + dx * d, c[1] - 2], [c[0] + dx * d, c[1] + 0.5], '#3a3430', 1.1);
    this.ellipse([c[0], c[1] - 4.5], 6, 4.2, wool, ' stroke="#8a7e66" stroke-width="0.7"');
    this.ellipse([c[0] + 5.6 * d, c[1] - 6], 2.3, 2, '#3a3430');
  }

  /** A rail fence along the footprint's edges (inset k), posts every step. */
  fenceAround(k = 0.08, height = 7, step = 0.5) {
    const { w, h } = this;
    const corners = [P(k, k), P(w - k, k), P(w - k, h - k), P(k, h - k)];
    for (let e = 0; e < 4; e++) {
      const a = corners[e], b = corners[(e + 1) % 4], len = e % 2 ? h : w;
      this.line([a[0], a[1] - height + 2], [b[0], b[1] - height + 2], PAL.timber, 1.2);
      this.line([a[0], a[1] - height + 5], [b[0], b[1] - height + 5], PAL.timber, 1.1);
      for (let t = 0; t <= len + 1e-6; t += step) { const p = lerp(a, b, t / len); this.line(p, [p[0], p[1] - height], PAL.timberDark, 1.3); }
    }
  }

  /** An anvil on its block at (ix, iy). */
  anvil(ix, iy) {
    const c = this.spot(ix, iy);
    this.ellipse([c[0], c[1] + 0.5], 6, 2.5, '#000000', ' fill-opacity="0.18"');
    this.poly([[c[0] - 3, c[1]], [c[0] - 3, c[1] - 5], [c[0] + 3, c[1] - 5], [c[0] + 3, c[1]]], PAL.wood);
    this.poly([[c[0] - 7, c[1] - 9], [c[0] + 6, c[1] - 9], [c[0] + 9, c[1] - 8], [c[0] + 4, c[1] - 6.5], [c[0] - 4, c[1] - 6.5]], '#4a4f55');
    this.poly([[c[0] - 7, c[1] - 9], [c[0] + 6, c[1] - 9], [c[0] + 5, c[1] - 10], [c[0] - 6, c[1] - 10]], '#7a8088');
  }

  /** A sack of grain or flour at (ix, iy). */
  sack(ix, iy) {
    const c = this.spot(ix, iy);
    this.poly([[c[0] - 3.5, c[1]], [c[0] - 4, c[1] - 6], [c[0] - 2, c[1] - 8.5], [c[0] + 2, c[1] - 8.5], [c[0] + 4, c[1] - 6], [c[0] + 3.5, c[1]]], '#d9c69a', ' stroke="#9c845a" stroke-width="0.7"');
    this.line([c[0] - 1.8, c[1] - 7.5], [c[0] + 1.8, c[1] - 7.5], '#9c845a', 1);
  }

  toString() { return `<svg xmlns="http://www.w3.org/2000/svg">\n${this.out.join('\n')}\n</svg>\n`; }
}
