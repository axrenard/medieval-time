// The coat of arms drawn as an SVG string (no DOM): used by the UI (inline) and by the map (a texture).
// Only looked-up colours and numbers go into the string, never a player's text.
import type { Arms, Charge, Tincture } from './arms';
import { isMetal } from './arms';

export const TINCTURE_COLOURS: Record<Tincture, string> = {
  or: '#e3b52b', argent: '#f2efe6', gueules: '#c0282d', azur: '#2a5aa8', sinople: '#2e7d3a', sable: '#26221f', pourpre: '#7a3b7d',
};
const INK = '#2a1f17';
const col = (t: Tincture) => TINCTURE_COLOURS[t] ?? '#888';

/** The shield in a 100 x 120 box. */
const SHIELD = 'M4 4H96V56C96 88 74 107 50 117C26 107 4 88 4 56Z';

/** Each charge in a 40 x 40 box (holes by even-odd). */
const CHARGE_PATHS: Record<Exclude<Charge, 'none'>, string> = {
  star: (() => {
    const p = Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 7.5 : 19, a = -Math.PI / 2 + (i * Math.PI) / 5; return `${(20 + r * Math.cos(a)).toFixed(1)} ${(21 + r * Math.sin(a)).toFixed(1)}`; });
    return `M${p.join('L')}Z`;
  })(),
  lily: 'M20 1C26 8 26 15 22 22V24H28C30 17 37 15 39 20C40 25 34 28 29 27H22V30H27V33H22C23 36 25 38 28 39H12C15 38 17 36 18 33H13V30H18V27H11C6 28 0 25 1 20C3 15 10 17 12 24H18V22C14 15 14 8 20 1Z',
  tower: 'M9 39V14H6V4H12V8H17V4H23V8H28V4H34V14H31V39ZM17 39V31A3 3 0 0 1 23 31V39ZM18 17H22V23H18Z',
  key: 'M20 1A8 8 0 1 1 19.9 1ZM20 5A4 4 0 1 0 20.1 5ZM18 16H22V39H18ZM22 29H29V32H22ZM22 34H27V37H22Z',
  wheat: 'M19 12H21V39H19ZM20 2C23 5 23 9 20 12C17 9 17 5 20 2Z'
    + [14, 21, 28].map((y) => `M19 ${y + 5}C14 ${y + 4} 12 ${y} 13 ${y - 3}C17 ${y - 2} 19 ${y + 1} 19 ${y + 5}ZM21 ${y + 5}C26 ${y + 4} 28 ${y} 27 ${y - 3}C23 ${y - 2} 21 ${y + 1} 21 ${y + 5}Z`).join(''),
  tree: 'M18 24H22V36H27V39H13V36H18ZM20 2A10 10 0 0 1 29 13A8 8 0 0 1 28 28H12A8 8 0 0 1 11 13A10 10 0 0 1 20 2Z',
  fish: 'M3 20C10 9 25 9 31 20C25 31 10 31 3 20ZM30 20L39 11V29ZM10 17A2 2 0 1 0 10.1 17Z',
  eagle: 'M20 4A4 4 0 0 1 24 8L27 9L24 10V14L38 7L35 13L39 15L34 18L37 22L30 23L25 25V30L29 39L20 34L11 39L15 30V25L10 23L3 22L6 18L1 15L5 13L2 7L16 14V10A4 4 0 0 1 20 4Z',
  lion: 'M15 5C11 5 9 8 10 11L6 12L9 14C9 17 10 19 12 20L5 15L3 10L6 11L7 7L13 13C12 9 13 6 15 5ZM15 5C18 5 20 7 21 10C24 9 27 11 28 14C31 19 30 23 27 26C28 29 30 33 30 39H25V34L22 31H17L14 34V39H10C9 34 10 30 12 27C10 24 10 22 11 20C13 20 15 18 15 16L17 13L15 11Z'
    + 'M28 26C33 25 36 20 35 14C38 18 38 24 35 28C33 30 30 31 29 30Z',
};

let uid = 0;

/** Field, ordinary and charge, in the 100 x 120 box (not yet cut to the shield's shape). */
function inner(a: Arms): string {
  const [t1, t2] = a.tinctures.map(col);
  const field = {
    plain: '',
    party: `<rect x="50" y="0" width="50" height="120" fill="${t2}"/>`,
    fess: `<rect x="0" y="58" width="100" height="62" fill="${t2}"/>`,
    bend: `<path d="M0 0L100 120H0Z" fill="${t2}"/>`,
    quarterly: `<rect x="50" y="0" width="50" height="58" fill="${t2}"/><rect x="0" y="58" width="50" height="62" fill="${t2}"/>`,
  }[a.field] ?? '';
  const o = col(a.ordinaryTincture), line = (d: string, w: number) => `<path d="${d}" fill="none" stroke="${o}" stroke-width="${w}" stroke-linejoin="miter"/>`;
  const ordinary = {
    none: '',
    bend: line('M-5 -6L105 126', 24),
    fess: `<rect x="0" y="44" width="100" height="28" fill="${o}"/>`,
    pale: `<rect x="36" y="0" width="28" height="120" fill="${o}"/>`,
    chevron: line('M-4 104L50 44L104 104', 22),
    cross: `<rect x="38" y="0" width="24" height="120" fill="${o}"/><rect x="0" y="46" width="100" height="24" fill="${o}"/>`,
    saltire: line('M-5 -6L105 126M105 -6L-5 126', 20),
  }[a.ordinary] ?? '';
  const path = a.charge !== 'none' ? CHARGE_PATHS[a.charge] : undefined;
  // on an ordinary the charge is smaller, so that the ordinary still shows around it
  const k = a.ordinary === 'none' ? 1.45 : 0.62;
  const charge = path ? `<path transform="translate(${50 - 20 * k} ${58 - 20 * k}) scale(${k})" d="${path}" fill="${col(a.chargeTincture)}" fill-rule="evenodd" stroke="${INK}" stroke-width="${(1.2 / k).toFixed(2)}" stroke-linejoin="round"/>` : '';
  return `<rect width="100" height="120" fill="${t1}"/>${field}${ordinary}${charge}`;
}

export interface ArmsDrawOptions {
  /** the width in pixels (the height follows) */
  size: number;
  /** a crown above the shield at the rank of kingdom */
  rank?: string;
  /** a label (lambel) across the chief: a cadet of the house */
  cadet?: boolean;
  /** another house's arms, quartered with these (a royal marriage) */
  quarter?: Arms;
}

/** The arms as a whole SVG document, ready to inline or to load as an image. */
export function armsSvgString(a: Arms, o: ArmsDrawOptions): string {
  const id = `arms${++uid}`, crown = o.rank === 'kingdom', top = crown ? -30 : 0, h = 122 - top;
  const nested = (b: Arms, x: number, y: number) => `<svg x="${x}" y="${y}" width="50" height="60" viewBox="0 0 100 120" preserveAspectRatio="none">${inner(b)}</svg>`;
  const body = o.quarter ? nested(a, 0, 0) + nested(o.quarter, 50, 0) + nested(o.quarter, 0, 60) + nested(a, 50, 60) : inner(a);
  // the label: across the chief, in a tincture that stands out on the field
  const lt = isMetal(a.tinctures[0]) ? col('gueules') : col('argent');
  const label = o.cadet ? `<path d="M18 14H82V19H75V30H69V19H53V30H47V19H31V30H25V19H18Z" fill="${lt}" stroke="${INK}" stroke-width="0.8"/>` : '';
  const crownSvg = crown
    ? `<g fill="${col('or')}" stroke="${INK}" stroke-width="1.2"><path d="M22 -2H78V-10L68 -22L60 -12L50 -27L40 -12L32 -22L22 -10Z"/><circle cx="50" cy="-27" r="3"/><circle cx="32" cy="-22" r="2.5"/><circle cx="68" cy="-22" r="2.5"/><circle cx="36" cy="-6" r="2" fill="${col('gueules')}"/><circle cx="50" cy="-6" r="2" fill="${col('azur')}"/><circle cx="64" cy="-6" r="2" fill="${col('gueules')}"/></g>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${o.size}" height="${Math.round((o.size * h) / 100)}" viewBox="0 ${top} 100 ${h}">`
    + `<defs><clipPath id="${id}"><path d="${SHIELD}"/></clipPath></defs>`
    + `<g clip-path="url(#${id})">${body}${label}</g>`
    + `<path d="${SHIELD}" fill="none" stroke="${INK}" stroke-width="2.5"/>${crownSvg}</svg>`;
}
