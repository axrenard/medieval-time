// The home page's backdrop: a little town on an island of meadow, made of the game's own building pictures,
// before a dawn sky and blue hills.
const ART = Object.fromEntries(Object.entries(import.meta.glob('../render/art/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>)
  .map(([path, svg]) => [path.split('/').pop()!.slice(0, -4), svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')]));

/** Tile → picture: the game's isometric projection. */
const P = (x: number, y: number) => [(x - y) * 32, (x + y) * 16];
const N = 14;
/** The town: [picture, x, y, size] (the far corner of its footprint, in tiles). */
const TOWN: [string, number, number, number][] = [
  ['keep', 1, 1, 4], ['church', 6, 1, 3], ['mill', 10, 2, 2], ['manor', 2, 6, 2], ['council', 6, 5, 2], ['townhouse', 9, 5, 2],
  ['house', 1, 9, 2], ['house-b', 4, 9, 2], ['well', 8, 8, 1], ['townhouse-b', 10, 8, 2], ['hut', 6, 11, 2], ['hut-b', 11, 11, 2], ['storehouse', 3, 12, 2],
];
const TREES: [number, number][] = [[0.6, 6], [0.5, 12.5], [12.8, 0.7], [13.2, 5.6], [9, 12.9], [13, 13.2], [0.8, 0.4], [12.6, 9.8]];

function tree(x: number, y: number): string {
  const [sx, sy] = P(x, y);
  return `<ellipse cx="${sx}" cy="${sy + 2}" rx="12" ry="5" fill="#000" fill-opacity="0.15"/><rect x="${sx - 2}" y="${sy - 16}" width="4" height="16" fill="#6b4a2b"/>`
    + `<circle cx="${sx}" cy="${sy - 24}" r="13" fill="#3f7a3a"/><circle cx="${sx - 4}" cy="${sy - 28}" r="8" fill="#5a9a48"/>`;
}

export function homeScene(): string {
  const corner = (x: number, y: number) => P(x, y).join(',');
  // the island: the meadow on top, the earth and rock of its sides below
  const top = `${corner(0, 0)} ${corner(N, 0)} ${corner(N, N)} ${corner(0, N)}`;
  const [lx, ly] = P(0, N), [fx, fy] = P(N, N), [rx, ry] = P(N, 0);
  const sides = `<polygon points="${lx},${ly} ${fx},${fy} ${fx},${fy + 70} ${lx},${ly + 40}" fill="#8a6a45"/>`
    + `<polygon points="${fx},${fy} ${rx},${ry} ${rx},${ry + 40} ${fx},${fy + 70}" fill="#6b5236"/>`
    + `<polygon points="${lx},${ly + 40} ${fx},${fy + 70} ${fx},${fy + 120}" fill="#7a5e3e"/>`
    + `<polygon points="${fx},${fy + 70} ${rx},${ry + 40} ${fx},${fy + 120}" fill="#5c4630"/>`;
  // the square and the road down to the front corner
  const square = `<polygon points="${corner(5.6, 7.4)} ${corner(8.4, 7.4)} ${corner(8.4, 10.2)} ${corner(5.6, 10.2)}" fill="#c9b48c"/>`;
  const road = `<polygon points="${corner(8.4, 8.5)} ${corner(N, 13.2)} ${corner(N, N)} ${corner(8.4, 9.5)}" fill="#c4a874"/>`;
  const things = [
    ...TOWN.map(([name, x, y, n]) => ({ depth: x + y + 2 * n, svg: ART[name] ? `<g transform="translate(${P(x, y).join(',')})">${ART[name]}</g>` : '' })),
    ...TREES.map(([x, y]) => ({ depth: x + y, svg: tree(x, y) })),
  ].sort((a, b) => a.depth - b.depth).map((o) => o.svg).join('');
  const hills = '<path d="M-900 520 Q-500 330 -100 470 T700 420 T1500 470 V900 H-900 Z" fill="#8fa9c4" fill-opacity="0.7"/>'
    + '<path d="M-900 600 Q-400 450 0 560 T900 520 T1600 580 V900 H-900 Z" fill="#7d9a7a" fill-opacity="0.8"/>';
  const clouds = [[-520, 120, 1], [380, 70, 0.8], [620, 190, 1.2]].map(([x, y, k]) =>
    `<g fill="#fff" fill-opacity="0.75" transform="translate(${x},${y}) scale(${k})"><ellipse cx="0" cy="0" rx="70" ry="20"/><ellipse cx="-30" cy="-12" rx="34" ry="20"/><ellipse cx="22" cy="-16" rx="40" ry="24"/></g>`).join('');
  // the island is drawn 30 % larger than the game's tiles; its top corner sits under the middle of the picture
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-800 -100 1600 1000" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
${clouds}${hills}
<g transform="translate(0,330) scale(1.3)">
<ellipse cx="0" cy="${fy + 40}" rx="${rx + 40}" ry="70" fill="#000" fill-opacity="0.12"/>
${sides}<polygon points="${top}" fill="#7fb24a"/>${square}${road}${things}
</g></svg>`;
}
