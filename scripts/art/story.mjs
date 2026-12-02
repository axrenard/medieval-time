// The story's buildings (Axel, 02/12), each unlocked by its event: the friar's school, the hospice, the hero's statue.
// Imported by buildings.mjs, which writes them with the others. (The bridges are drawn in the game: src/render/bridge.ts.)
import { Art, P, PAL, lerp } from './lib.mjs';

export function storyPictures(pictures) {
  // ---------- the school: a stone footing, daub and timber, big windows for the light, a little bell on the ridge,
  // the hornbook over the door (A B C), a bench and a slate outside ----------
  {
    const a = new Art(2, 2, 0.22);
    a.shadow(0.95);
    a.stoneWalls(0, 5, { course: 4.5, seed: 131 });
    a.daubWalls(5, 22, { posts: [0, 0.33, 0.66, 1], seed: 132 });
    a.door('L', 0.5, 5, 0.15, 11);
    for (const t of [0.17, 0.83]) a.window('L', t, 10, { width: 0.13, height: 7, shutters: false });
    for (const t of [0.3, 0.7]) a.window('R', t, 10, { width: 0.13, height: 7, shutters: false });
    // the hornbook over the door: a little board of parchment, its letters
    const s = a.L(0.5, 18);
    a.poly([[s[0] - 7, s[1] - 1], [s[0] + 7, s[1] - 4.5], [s[0] + 7, s[1] + 1.5], [s[0] - 7, s[1] + 5]], '#efe3c2', ` stroke="${PAL.timberDark}" stroke-width="0.8"`);
    for (const k of [-4, 0, 4]) a.line([s[0] + k - 1.2, s[1] + 1.3 - k * 0.25], [s[0] + k + 1.2, s[1] + 0.7 - k * 0.25], '#3a2a1a', 1.1);
    const r = a.roof(22, 20, { o: 0.12, kind: 'tiles', ridgeK: 0.8, seed: 133 });
    // the bell-cote on the ridge: two posts, a little roof, the bell that calls the children
    const m = lerp(r.R1, r.R2, 0.5);
    a.line([m[0] - 4, m[1]], [m[0] - 4, m[1] - 11], PAL.timberDark, 1.4);
    a.line([m[0] + 4, m[1]], [m[0] + 4, m[1] - 11], PAL.timberDark, 1.4);
    a.poly([[m[0] - 6.5, m[1] - 10], [m[0], m[1] - 16], [m[0] + 6.5, m[1] - 10]], PAL.tileShade, ` stroke="${PAL.tileLine}" stroke-width="0.8"`);
    a.poly([[m[0] - 2.4, m[1] - 3], [m[0] - 1.6, m[1] - 8], [m[0] + 1.6, m[1] - 8], [m[0] + 2.4, m[1] - 3]], PAL.gold);
    a.bench(1.95, 1.2);
    // a slate leaning on the wall, chalk on it
    const q = P(1.95, 0.55);
    a.poly([[q[0] - 4, q[1]], [q[0] + 1, q[1] - 2.5], [q[0] + 1, q[1] - 10], [q[0] - 4, q[1] - 7.5]], '#2f3a3a', ` stroke="${PAL.wood}" stroke-width="1"`);
    a.line([q[0] - 3, q[1] - 6], [q[0], q[1] - 7.5], '#f3efe2', 0.6);
    pictures.school = a;
  }

  // ---------- the hospice: a long hall of stone, tall windows, a high roof of glazed tiles in lozenges (yellow, green,
  // red, black), a cross at each end of the ridge, the red cross over the door ----------
  {
    const a = new Art(3, 2, 0.2);
    a.shadow(1);
    a.stoneWalls(0, 22, { course: 5.5, seed: 141 });
    a.door('L', 0.5, 0, 0.1, 13, true);
    for (const t of [0.15, 0.32, 0.68, 0.85]) a.window('L', t, 7, { width: 0.06, height: 10, shutters: false });
    for (const t of [0.3, 0.7]) a.window('R', t, 7, { width: 0.1, height: 10, shutters: false });
    // the sign over the door: a white board, a red cross
    const s = a.L(0.5, 18);
    a.poly([[s[0] - 5, s[1] - 1], [s[0] + 5, s[1] - 3.5], [s[0] + 5, s[1] + 3], [s[0] - 5, s[1] + 5.5]], '#f3efe2', ` stroke="${PAL.joint}" stroke-width="0.6"`);
    a.line([s[0] - 3.2, s[1] + 2], [s[0] + 3.2, s[1] + 0.4], '#a8322a', 1.6);
    a.line([s[0], s[1] - 1.8], [s[0], s[1] + 4.2], '#a8322a', 1.6);
    const r = a.roof(22, 40, { o: 0.1, kind: 'tiles', ridgeK: 0.75, seed: 142 });
    // the glazed tiles: lozenges across both slopes seen
    const COLOURS = ['#d8a72a', '#3f7a3a', '#9a2f2f', '#2a2622'];
    const lozenges = (at, nt, nu) => {
      for (let i = 0; i < nt; i++) for (let j = 0; j < nu; j++) {
        const t = (i + 0.5) / nt, u = (j + 0.5) / nu, dt = 0.5 / nt, du = 0.5 / nu;
        a.poly([at(t - dt, u), at(t, u + du), at(t + dt, u), at(t, u - du)], COLOURS[(i + 2 * j) % 4], ' fill-opacity="0.9"');
      }
    };
    lozenges((t, u) => lerp(lerp(r.D, r.C, t), lerp(r.R1, r.R2, t), u), 10, 5);
    lozenges((t, u) => lerp(lerp(r.C, r.B, t), r.R2, u * 0.8), 4, 4);
    a.line(r.D, r.C, PAL.tileLine, 1.3); a.line(r.R1, r.R2, PAL.tileLine, 2);
    for (const p of [r.R1, r.R2]) {
      a.line(p, [p[0], p[1] - 10], '#4a3a20', 1.6);
      a.line([p[0] - 3, p[1] - 7], [p[0] + 3, p[1] - 7], '#4a3a20', 1.6);
    }
    a.bench(0.5, 2.0);
    pictures.hospice = a;
  }

  // ---------- the statue: a stepped plinth of dressed stone, flowers at its foot, the hero in pale stone,
  // his cloak behind him, his shield on his arm and his sword raised ----------
  {
    const a = new Art(1, 1, 0.22);
    a.shadow(0.7);
    a.stoneWalls(0, 4, { course: 4, seed: 151 });
    const plinth = new Art(1, 1, 0.32);
    plinth.out = a.out;
    plinth.stoneWalls(4, 14, { course: 5, seed: 152 });
    plinth.quadL(0, 1, 14, 15.5, PAL.stoneShade); plinth.quadR(0, 1, 14, 15.5, PAL.joint);
    const top = [P(0.32, 0.32, 15.5), P(0.68, 0.32, 15.5), P(0.68, 0.68, 15.5), P(0.32, 0.68, 15.5)];
    a.poly(top, PAL.stoneLight);
    for (const [ix, iy, c] of [[0.25, 0.8, '#b8323a'], [0.4, 0.82, '#d8a72a'], [0.8, 0.3, '#b8323a'], [0.82, 0.45, '#f3efe2']]) a.circle(P(ix, iy, 4.5), 1.4, c);
    const [cx, cy] = P(0.5, 0.5, 15.5);
    const stone = '#e2dccf', shade = '#bdb4a3', line = ` stroke="${PAL.joint}" stroke-width="0.6"`;
    a.poly([[cx - 2, cy - 1], [cx - 7, cy - 18], [cx - 3, cy - 21]], shade, line); // the cloak
    a.poly([[cx - 3, cy], [cx - 1, cy], [cx - 1, cy - 9], [cx - 3, cy - 9]], shade); // the legs
    a.poly([[cx + 1, cy], [cx + 3, cy], [cx + 3, cy - 9], [cx + 1, cy - 9]], stone);
    a.poly([[cx - 4.5, cy - 8], [cx + 4.5, cy - 8], [cx + 3.2, cy - 20], [cx - 3.2, cy - 20]], stone, line); // the tunic
    a.circle([cx, cy - 22.5], 2.6, stone, line);
    a.ellipse([cx - 4.5, cy - 13], 2.6, 4, shade, line); // the shield
    a.line([cx + 3, cy - 18.5], [cx + 7, cy - 24], stone, 2.2); // the arm, raised
    a.line([cx + 7, cy - 24], [cx + 9.5, cy - 37], '#c9ced3', 1.6); // the sword
    a.line([cx + 5.5, cy - 25.5], [cx + 9, cy - 24.5], '#c9ced3', 1.4);
    pictures.statue = a;
  }
}
