// The game's logo: a castle with blue roofs before a golden sun, on a green hill, over the name in the game's serif.
import { t } from '../i18n/t';

const INK = '#3a2a1a', STONE = '#d6cebf', STONE_D = '#b3aa98', ROOF = '#4a6fa5', ROOF_D = '#3a5683', GOLD = '#d9a53a', RED = '#9a2f2f';

const tower = (x: number, w: number, top: number, cone: number) =>
  `<rect x="${x}" y="${top}" width="${w}" height="${112 - top}" fill="${STONE}" stroke="${INK}" stroke-width="2.5"/>`
  + `<rect x="${x + w * 0.6}" y="${top}" width="${w * 0.4}" height="${112 - top}" fill="${STONE_D}"/>`
  + `<polygon points="${x - 5},${top} ${x + w / 2},${top - cone} ${x + w + 5},${top}" fill="${ROOF}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>`
  + `<polygon points="${x + w / 2},${top - cone} ${x + w + 5},${top} ${x + w / 2},${top}" fill="${ROOF_D}"/>`
  + `<rect x="${x + w / 2 - 3}" y="${top + 14}" width="6" height="11" rx="3" fill="${INK}"/>`;

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 200" role="img" aria-label="${t('game.title')}">
<circle cx="200" cy="66" r="54" fill="${GOLD}" fill-opacity="0.35"/>
<circle cx="200" cy="66" r="40" fill="${GOLD}" fill-opacity="0.45"/>
<path d="M92 118 Q200 84 308 118 Z" fill="#7fb24a" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
<path d="M120 118 Q200 98 280 118 Z" fill="#6fa03f"/>
${tower(128, 30, 58, 34)}${tower(242, 30, 58, 34)}
<rect x="166" y="40" width="68" height="72" fill="${STONE}" stroke="${INK}" stroke-width="2.5"/>
<rect x="207" y="40" width="27" height="72" fill="${STONE_D}"/>
${[166, 180, 194, 208, 222].map((x) => `<rect x="${x}" y="30" width="9" height="10" fill="${STONE}" stroke="${INK}" stroke-width="2"/>`).join('')}
<path d="M188 112 V92 A12 12 0 0 1 212 92 V112 Z" fill="${INK}"/>
<path d="M192 112 V94 M200 112 V88 M208 112 V94 M188 100 H212" stroke="#6b6f75" stroke-width="1.5"/>
<rect x="180" y="54" width="8" height="13" rx="4" fill="${INK}"/><rect x="212" y="54" width="8" height="13" rx="4" fill="${INK}"/>
<path d="M200 30 V4" stroke="${INK}" stroke-width="2.5"/>
<path d="M200 4 L226 9 L219 14 L226 19 L200 22 Z" fill="${RED}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
<text x="200" y="164" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="46" letter-spacing="1.5"
  fill="${INK}" stroke="#f1e4c3" stroke-width="7" stroke-linejoin="round" paint-order="stroke">${t('game.title')}</text>
<path d="M84 184 H178 M222 184 H316" stroke="${INK}" stroke-width="2"/>
<path d="M200 176 L208 184 L200 192 L192 184 Z" fill="${GOLD}" stroke="${INK}" stroke-width="2"/>
</svg>`;

/** The logo, as an element (its name read out by screen readers). */
export function logo(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'logo';
  el.innerHTML = SVG;
  return el;
}
