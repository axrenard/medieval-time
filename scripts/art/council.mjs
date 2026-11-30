// Draws the town hall (2x2 tiles) as an isometric SVG: src/render/art/council.svg.
// Usage (in site/): node scripts/art/council.mjs
// The game reads the SVG at start (Graphics.svg); the chimney's top is given to the smoke by textures.ts (COUNCIL_CHIMNEY).
import { writeFileSync, mkdirSync } from 'node:fs';

/** Iso point from tile coordinates (origin: the footprint's top corner), z = height in px. */
const P = (ix, iy, z = 0) => [(ix - iy) * 32, (ix + iy) * 16 - z];
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const f = (n) => Math.round(n * 10) / 10;
const pts = (list) => list.map(([x, y]) => `${f(x)},${f(y)}`).join(' ');
const out = [];
const poly = (list, fill, extra = '') => out.push(`<polygon points="${pts(list)}" fill="${fill}"${extra}/>`);
const line = (a, b, stroke, w = 1, extra = '') => out.push(`<line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" stroke="${stroke}" stroke-width="${w}"${extra}/>`);

const C = {
  stone: '#a7acb1', stoneLight: '#c3c7cb', stoneDark: '#868c93', joint: '#6f757c',
  plaster: '#efe3c8', plasterDark: '#d6c6a4', timber: '#5e3b1c', glass: '#2e3a44', shutter: '#4f6b3a', shutterDark: '#3d5530',
  slate: '#4f74aa', slateDark: '#3a5683', slateLight: '#6489bd', slateLine: '#2f4870', door: '#6b4320', doorDark: '#4d2f16', gold: '#c9a227', red: '#9a2f2f',
};

const i = 0.18, W = 2;
const yL = W - i, xR = W - i; // the two faces seen: left face (y = yL), right face (x = xR)
const H1 = 16, H2 = 15, H = H1 + H2; // stone ground floor, timbered upper floor
const L = (t, z) => P(i + t * (W - 2 * i), yL, z); // t: 0 at the left corner, 1 at the front corner
const R = (t, z) => P(xR, (W - i) - t * (W - 2 * i), z); // t: 0 at the front corner, 1 at the right corner
const quadL = (t0, t1, z0, z1, fill, extra) => poly([L(t0, z0), L(t1, z0), L(t1, z1), L(t0, z1)], fill, extra);
const quadR = (t0, t1, z0, z1, fill, extra) => poly([R(t0, z0), R(t1, z0), R(t1, z1), R(t0, z1)], fill, extra);

// ---- shadow and flagpole (behind)
out.push(`<ellipse cx="0" cy="${f(P(1, 1)[1] + 2)}" rx="56" ry="22" fill="#000000" fill-opacity="0.12"/>`);
const pole = P(0.28, 0.28);
line(pole, [pole[0], pole[1] - 74], '#4a3018', 2.2);
poly([[pole[0], pole[1] - 74], [pole[0] + 19, pole[1] - 69], [pole[0] + 15, pole[1] - 65], [pole[0] + 19, pole[1] - 61], [pole[0], pole[1] - 58]], C.red);
poly([[pole[0], pole[1] - 74], [pole[0] + 19, pole[1] - 69], [pole[0], pole[1] - 66]], '#b8423f');

// ---- ground floor in stone
quadL(0, 1, 0, H1, C.stoneLight);
quadR(0, 1, 0, H1, C.stone);
for (const z of [5.5, 11]) { line(L(0, z), L(1, z), C.joint, 0.7, ' stroke-opacity="0.7"'); line(R(0, z), R(1, z), C.joint, 0.7, ' stroke-opacity="0.7"'); }
for (let k = 0; k < 3; k++) {
  const z0 = k * 5.5, z1 = Math.min(H1, z0 + 5.5);
  for (let t = (k % 2 ? 0.07 : 0.14); t < 1; t += 0.14) { line(L(t, z0), L(t, z1), C.joint, 0.6, ' stroke-opacity="0.55"'); line(R(t, z0), R(t, z1), C.joint, 0.6, ' stroke-opacity="0.55"'); }
}
// corner stones
for (let k = 0; k < 3; k++) { const z0 = k * 5.5; poly([L(0.94, z0), L(1, z0), R(0.06, z0), R(0.06, z0 + 5), L(1, z0 + 5), L(0.94, z0 + 5)], k % 2 ? C.stoneLight : '#d3d6d9'); }

// the arched door, its steps and the notice board
const arch = [];
for (let k = 0; k <= 8; k++) { const a = Math.PI * k / 8; arch.push(L(0.5 - 0.1 * Math.cos(a), 9 + 3.5 * Math.sin(a))); }
poly([L(0.4, 0), ...arch, L(0.6, 0)], C.door);
for (const t of [0.45, 0.5, 0.55]) line(L(t, 0), L(t, 11.5), C.doorDark, 0.7);
poly([L(0.37, 0), L(0.63, 0), lerp(L(0.63, 0), P(i + 0.63 * (W - 2 * i), yL + 0.16), 1), lerp(L(0.37, 0), P(i + 0.37 * (W - 2 * i), yL + 0.16), 1)], C.stoneDark);
poly([L(0.39, 0), L(0.61, 0), P(i + 0.61 * (W - 2 * i), yL + 0.08, 1.5), P(i + 0.39 * (W - 2 * i), yL + 0.08, 1.5)], C.stoneLight);
const board = (t) => P(i + t * (W - 2 * i), yL + 0.22);
line(board(0.18), [board(0.18)[0], board(0.18)[1] - 12], C.timber, 1.4);
line(board(0.3), [board(0.3)[0], board(0.3)[1] - 12], C.timber, 1.4);
poly([[board(0.16)[0], board(0.16)[1] - 13], [board(0.32)[0], board(0.32)[1] - 13], [board(0.32)[0], board(0.32)[1] - 6], [board(0.16)[0], board(0.16)[1] - 6]], '#8a6034');
poly([[board(0.19)[0], board(0.19)[1] - 12], [board(0.24)[0], board(0.24)[1] - 12], [board(0.24)[0], board(0.24)[1] - 8], [board(0.19)[0], board(0.19)[1] - 8]], '#f1e6cc');

// small barred windows on the right face of the ground floor
for (const t of [0.3, 0.7]) {
  quadR(t - 0.07, t + 0.07, 6, 11.5, C.glass);
  quadR(t - 0.09, t + 0.09, 11.5, 13, C.stoneDark);
  line(R(t, 6), R(t, 11.5), C.stoneDark, 0.8);
}

// ---- the jetty beam, then the timbered upper floor
quadL(0, 1, H1, H1 + 2, C.timber);
quadR(0, 1, H1, H1 + 2, '#4a2f16');
quadL(0, 1, H1 + 2, H, C.plaster);
quadR(0, 1, H1 + 2, H, C.plasterDark);
const posts = [0, 0.25, 0.5, 0.75, 1];
for (const t of posts) { line(L(t, H1 + 2), L(t, H), C.timber, 1.6); line(R(t, H1 + 2), R(t, H), C.timber, 1.6); }
line(L(0, H - 1), L(1, H - 1), C.timber, 1.8); line(R(0, H - 1), R(1, H - 1), C.timber, 1.8);
// braces in the panels without a window
for (const [a, b] of [[0.25, 0.5], [0.5, 0.75]]) { line(L(a, H1 + 2), L(b, H - 1), C.timber, 1.2); line(L(b, H1 + 2), L(a, H - 1), C.timber, 1.2); }
for (const [a, b] of [[0.25, 0.5], [0.5, 0.75]]) line(R(a, H1 + 2), R(b, H - 1), C.timber, 1.2);
// windows with green shutters
const win = (Q, t) => {
  Q(t - 0.055, t + 0.055, H1 + 5, H1 + 11.5, C.glass);
  Q(t - 0.11, t - 0.055, H1 + 5, H1 + 11.5, C.shutter);
  Q(t + 0.055, t + 0.11, H1 + 5, H1 + 11.5, C.shutterDark);
  Q(t - 0.065, t + 0.065, H1 + 4, H1 + 5, C.timber);
};
win(quadL, 0.125); win(quadL, 0.875);
win(quadR, 0.125); win(quadR, 0.875);

// ---- the slate roof, hipped, with a short ridge
const o = 0.1;
const A2 = P(i - o, i - o, H), B2 = P(W - i + o, i - o, H), C2 = P(W - i + o, W - i + o, H), D2 = P(i - o, W - i + o, H);
const RH = 26;
const R1 = P(0.78, 1, H + RH), R2 = P(1.22, 1, H + RH);
poly([A2, B2, R2, R1], C.slateDark);
poly([D2, A2, R1], C.slateLight);
poly([D2, C2, R2, R1], C.slate);
poly([C2, B2, R2], C.slateDark);
for (const t of [0.2, 0.4, 0.6, 0.8]) {
  line(lerp(D2, R1, t), lerp(C2, R2, t), C.slateLine, 0.8, ' stroke-opacity="0.6"');
  line(lerp(C2, R2, t), lerp(B2, R2, t), C.slateLine, 0.8, ' stroke-opacity="0.6"');
  line(lerp(D2, R1, t), lerp(A2, R1, t), C.slateLine, 0.8, ' stroke-opacity="0.5"');
}
line(D2, C2, '#24385a', 1.4); line(C2, B2, '#24385a', 1.4);
line(R1, R2, '#2a4066', 2); line(C2, R2, '#2a4066', 1.2); line(D2, R1, '#2a4066', 1);

// the chimney (its top feeds the smoke)
const ch = P(1.55, 0.62, H + 12);
poly([[ch[0] - 4, ch[1] + 4], [ch[0] - 4, ch[1] - 10], [ch[0], ch[1] - 12], [ch[0], ch[1] + 2]], C.stone);
poly([[ch[0], ch[1] + 2], [ch[0], ch[1] - 12], [ch[0] + 4, ch[1] - 10], [ch[0] + 4, ch[1] + 4]], C.stoneDark);
poly([[ch[0] - 5, ch[1] - 10], [ch[0], ch[1] - 13], [ch[0] + 5, ch[1] - 10], [ch[0], ch[1] - 8]], C.stoneLight);

// the bell turret on the ridge
const m = P(1, 1, H + RH);
const tw = 7, th = 12;
poly([[m[0] - tw, m[1]], [m[0], m[1] + 3], [m[0], m[1] + 3 - th], [m[0] - tw, m[1] - th]], '#a8733c');
poly([[m[0], m[1] + 3], [m[0] + tw, m[1]], [m[0] + tw, m[1] - th], [m[0], m[1] + 3 - th]], '#8b5a2b');
poly([[m[0] - tw + 2, m[1] - 3], [m[0] - 1, m[1] - 1], [m[0] - 1, m[1] - th + 3], [m[0] - tw + 2, m[1] - th + 1]], '#3a2a1a');
out.push(`<circle cx="${f(m[0] - 3)}" cy="${f(m[1] - 6)}" r="2.2" fill="${C.gold}"/>`);
poly([[m[0] - tw - 2, m[1] - th], [m[0], m[1] - th + 4], [m[0] + tw + 2, m[1] - th], [m[0], m[1] - th - 13]], C.slate);
poly([[m[0], m[1] - th + 4], [m[0] + tw + 2, m[1] - th], [m[0], m[1] - th - 13]], C.slateDark);
line([m[0], m[1] - th - 13], [m[0], m[1] - th - 19], '#4a3018', 1.2);

const svg = `<svg xmlns="http://www.w3.org/2000/svg">\n${out.join('\n')}\n</svg>\n`;
mkdirSync('src/render/art', { recursive: true });
writeFileSync('src/render/art/council.svg', svg);
console.log('council.svg written,', out.length, 'shapes; chimney top at', f(ch[0]), f(ch[1] - 13));
