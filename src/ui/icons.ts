import {
  ChartColumn, ChevronsRight, Download, Map as MapIcon, Trophy, Cloud, CloudRain, CloudSnow, CloudSun, createElement, Dices, FastForward, Handshake, HousePlus, Menu,
  Pause, Pickaxe, Play, ScrollText, Sun, Sunrise, ThermometerSnowflake, Users, Wine, X, type IconNode,
} from 'lucide';
import type { Resource, Weather } from '../sim/types';
import { h } from './dom';

// Interface icons: Lucide (ISC licence), drawn in the ink of the text unless a colour is set in ui.css.
const LUCIDE = {
  build: HousePlus, jobs: Pickaxe, villagers: Users, diplomacy: Handshake, festivals: Wine, village: ChartColumn, chronicle: ScrollText, kingdom: MapIcon, trophy: Trophy, menu: Menu, close: X, dice: Dices, download: Download,
  pause: Pause, play: Play, fast: ChevronsRight, faster: FastForward,
  normal: CloudSun, rain: CloudRain, drought: Sun, good: Sunrise, snow: CloudSnow, bitter: ThermometerSnowflake, mild: Cloud,
} satisfies Record<string, IconNode>;

const SVG = 'http://www.w3.org/2000/svg';
const face = (fill: string, mouth: string) =>
  `<circle cx="12" cy="12" r="9.5" fill="${fill}" stroke="#4a3a1a" stroke-width="1.4"/>` +
  '<circle cx="9" cy="10" r="1.3" fill="#3a2a1a"/><circle cx="15" cy="10" r="1.3" fill="#3a2a1a"/>' +
  `<path d="${mouth}" fill="none" stroke="#3a2a1a" stroke-width="1.6" stroke-linecap="round"/>`;
const ring = (x: number, y: number) =>
  `<circle cx="${x}" cy="${y}" r="3" fill="#e2b47c" stroke="#4e2f14" stroke-width="1.3"/><circle cx="${x}" cy="${y}" r="1.2" fill="none" stroke="#9a6a3a" stroke-width=".9"/>`;

/**
 * Resources, people and mood: filled, coloured drawings, so that they never look like the outlined buttons.
 * (The écu: a gold coin stamped with a crown.)
 */
const FILLED = {
  // a stretched hide, tan
  hide: '<path d="M6 4c2 1.5 4 1.5 6 0 2 1.5 4 1.5 6 0l-1 5 2 3-2 3 1 5c-2-1.5-4-1.5-6 0-2-1.5-4-1.5-6 0l1-5-2-3 2-3z" fill="#c9965a" stroke="#6b4320" stroke-width="1.3" stroke-linejoin="round"/>',
  // a fur, brown and fluffy
  fur: '<path d="M4 8c1-3 4-4 6-3 1-2 4-2 5 0 3-1 5 1 5 4 1 2 0 5-2 6 0 3-3 4-5 3-2 2-5 1-6-1-3 0-4-3-3-5-1-1-1-3 0-4z" fill="#7a5233" stroke="#3e2812" stroke-width="1.3" stroke-linejoin="round"/>' +
    '<path d="M8 10c1 1 2 1 3 0M12 14c1 1 2 1 3 0M9 16c.8.8 1.6.8 2.4 0" stroke="#b08660" stroke-width="1.1" fill="none" stroke-linecap="round"/>',
  // a sheet of paper, its corner turned
  paper: '<path d="M6 3h9l4 4v14H6z" fill="#f7f1e1" stroke="#6b5640" stroke-width="1.3" stroke-linejoin="round"/><path d="M15 3v4h4" fill="#e4d8bc" stroke="#6b5640" stroke-width="1.1"/>' +
    '<path d="M8.5 11h8M8.5 14h8M8.5 17h5" stroke="#8a7a62" stroke-width="1.1" stroke-linecap="round"/>',
  // a little sack of red spice
  spice: '<path d="M7 8c-2 3-3 7-1 10 2 2.5 10 2.5 12 0 2-3 1-7-1-10z" fill="#c9a06a" stroke="#6b4320" stroke-width="1.3" stroke-linejoin="round"/>' +
    '<path d="M7 8c2-1 8-1 10 0l-1-3H8z" fill="#b0874f" stroke="#6b4320" stroke-width="1.2" stroke-linejoin="round"/><ellipse cx="12" cy="8.2" rx="4.2" ry="1.4" fill="#c2412b"/>',
  gold:
    '<circle cx="12" cy="12" r="10" fill="#e9b949" stroke="#8a5d00" stroke-width="1.6"/>' +
    '<circle cx="12" cy="12" r="7.2" fill="none" stroke="#b8860b" stroke-width="1"/>' +
    '<path d="M7.5 14.5h9l.8-5.5-3 2.2L12 7.5l-2.3 3.7-3-2.2z" fill="#a86f00"/>',
  // two logs, end grain to the right
  wood:
    '<rect x="5" y="4.5" width="14" height="6.5" rx="3.2" fill="#8d5a30" stroke="#4e2f14" stroke-width="1.3"/>' + ring(18.5, 7.75) +
    '<rect x="2" y="12" width="16" height="6.5" rx="3.2" fill="#a0683a" stroke="#4e2f14" stroke-width="1.3"/>' + ring(17.5, 15.25) +
    '<path d="M7 7.5h6M5 15h7" stroke="#5e3a1c" stroke-width="1" stroke-linecap="round"/>',
  // a cut block, lit from above
  stone:
    '<path d="M3 19 6 9.5 12 11.5V19z" fill="#868d94"/><path d="M12 11.5 18.5 8.5 21 19h-9z" fill="#a9b0b6"/>' +
    '<path d="M6 9.5 12 5.5l6.5 3-6.5 3z" fill="#d3d7db"/>' +
    '<path d="M3 19 6 9.5 12 5.5l6.5 3L21 19zM6 9.5l6 2 6.5-3M12 11.5V19" fill="none" stroke="#3f444a" stroke-width="1.3" stroke-linejoin="round"/>',
  // a sheaf of wheat
  food:
    '<path d="M12 21.5V11M12 21.5 7.8 12.5M12 21.5l4.2-9" stroke="#8a5d00" stroke-width="1.5" stroke-linecap="round"/>' +
    '<ellipse cx="12" cy="7" rx="2.7" ry="4.8" fill="#e6b93c" stroke="#8a5d00" stroke-width="1.2"/>' +
    '<ellipse cx="7" cy="9" rx="2.4" ry="4.3" transform="rotate(-25 7 9)" fill="#e6b93c" stroke="#8a5d00" stroke-width="1.2"/>' +
    '<ellipse cx="17" cy="9" rx="2.4" ry="4.3" transform="rotate(25 17 9)" fill="#e6b93c" stroke="#8a5d00" stroke-width="1.2"/>' +
    '<rect x="9" y="15.5" width="6" height="2.4" rx="1" fill="#b5482f" stroke="#5e2416" stroke-width="1"/>',
  // a hammer
  tools:
    '<path d="M5 19.5 14.5 10" stroke="#4e2f14" stroke-width="4.6" stroke-linecap="round"/>' +
    '<path d="M5 19.5 14.5 10" stroke="#b07a45" stroke-width="2.6" stroke-linecap="round"/>' +
    '<rect x="10" y="5.8" width="11" height="5.4" rx="1.2" transform="rotate(45 15.5 8.5)" fill="#8e969e" stroke="#33383d" stroke-width="1.3"/>',
  // two villagers
  population:
    '<circle cx="15.5" cy="7" r="3" fill="#b89470" stroke="#4a3a2a" stroke-width="1.2"/>' +
    '<path d="M10.5 18.5c0-4 2.2-6.3 5-6.3s5 2.3 5 6.3z" fill="#6f8f9a" stroke="#4a3a2a" stroke-width="1.2" stroke-linejoin="round"/>' +
    '<circle cx="8.5" cy="9" r="3.3" fill="#d1a77a" stroke="#4a3a2a" stroke-width="1.2"/>' +
    '<path d="M2.5 21c0-4.4 2.7-7.2 6-7.2s6 2.8 6 7.2z" fill="#9a5a3a" stroke="#4a3a2a" stroke-width="1.2" stroke-linejoin="round"/>',
  // a ball of wool
  wool:
    '<circle cx="12" cy="12.5" r="8.5" fill="#efe4c8" stroke="#6e5c3e" stroke-width="1.4"/>' +
    '<path d="M5 10q7-3 14 1M4.5 14q8-2 14.5 2M8 5.5q-1 7 3 14.5M13.5 4.5q-3 8 1 15.5" fill="none" stroke="#b59f72" stroke-width="1.1"/>' +
    '<path d="M18 18.5q3 1 3.5 3" fill="none" stroke="#6e5c3e" stroke-width="1.3" stroke-linecap="round"/>',
  // two folded bolts of cloth
  cloth:
    '<path d="M3 15.5 12 12l9 3.5-9 3.5z" fill="#6f4a86" stroke="#3a2448" stroke-width="1.2" stroke-linejoin="round"/>' +
    '<path d="M3 15.5v3l9 3.5 9-3.5v-3l-9 3.5z" fill="#55366a" stroke="#3a2448" stroke-width="1.2" stroke-linejoin="round"/>' +
    '<path d="M3 8.5 12 5l9 3.5-9 3.5z" fill="#3f6fa0" stroke="#1f3a58" stroke-width="1.2" stroke-linejoin="round"/>' +
    '<path d="M3 8.5v3l9 3.5 9-3.5v-3l-9 3.5z" fill="#2f5682" stroke="#1f3a58" stroke-width="1.2" stroke-linejoin="round"/>',
  // a mug of beer
  beer:
    '<path d="M16.5 9.5h2.2a2.3 2.3 0 0 1 2.3 2.3v3a2.3 2.3 0 0 1-2.3 2.3h-2.2" fill="none" stroke="#6b4a1e" stroke-width="1.8"/>' +
    '<rect x="5" y="7.5" width="11.5" height="13.5" rx="1.5" fill="#d99a2b" stroke="#6b4a1e" stroke-width="1.4"/>' +
    '<path d="M4.5 8.5c0-2.5 2-3.8 4-3.2 1-1.6 4.2-1.6 5 0 2-.6 3.6.8 3.4 3.2z" fill="#fbf4e2" stroke="#9c8a6a" stroke-width="1.1"/>' +
    '<path d="M8.5 11v7M12.5 11v7" stroke="#b77c1c" stroke-width="1.2" stroke-linecap="round"/>',
  // two iron ingots
  iron:
    '<path d="M2.5 17.5 5 13h9.5l2.5 4.5z" fill="#7f8b96" stroke="#2f363d" stroke-width="1.2" stroke-linejoin="round"/>' +
    '<path d="M5 13h9.5l-1-1.6H6z" fill="#b4bec7"/>' +
    '<path d="M7 11.5 9.5 7H19l2.5 4.5z" fill="#94a0ab" stroke="#2f363d" stroke-width="1.2" stroke-linejoin="round"/>' +
    '<path d="M9.5 7H19l-.8-1.4H10.3z" fill="#c9d1d8"/>',
  // a round loaf
  bread:
    '<ellipse cx="12" cy="14" rx="9.5" ry="6.5" fill="#c98a3e" stroke="#6b4318" stroke-width="1.4"/>' +
    '<path d="M7 11.5l2 3M11 10.5l2 3.5M15 11l2 3" stroke="#f1d39a" stroke-width="1.5" stroke-linecap="round"/>',
  // a dressed block of stone
  ashlar:
    '<path d="M3 9.5 12 6l9 3.5-9 3.5z" fill="#d9d3c4" stroke="#4a463e" stroke-width="1.2" stroke-linejoin="round"/>' +
    '<path d="M3 9.5v7l9 3.5v-7z" fill="#b3ac9c" stroke="#4a463e" stroke-width="1.2" stroke-linejoin="round"/>' +
    '<path d="M21 9.5v7L12 20v-7z" fill="#958e7f" stroke="#4a463e" stroke-width="1.2" stroke-linejoin="round"/>',
  happy: face('#a9cf72', 'M8 14q4 4 8 0'),
  calm: face('#ecc95e', 'M8.5 15h7'),
  sad: face('#e0957a', 'M8 16.8q4-4 8 0'),
};

export type IconName = keyof typeof LUCIDE | keyof typeof FILLED;

function filled(name: keyof typeof FILLED): SVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.innerHTML = FILLED[name];
  return svg;
}

export function icon(name: IconName, extraClass = ''): SVGElement {
  const el = name in FILLED ? filled(name as keyof typeof FILLED) : createElement(LUCIDE[name as keyof typeof LUCIDE]);
  el.setAttribute('class', `ico ico-${name} ${extraClass}`.trim());
  el.setAttribute('aria-hidden', 'true');
  el.setAttribute('focusable', 'false');
  return el;
}

export const RES_ICON: Record<Resource, IconName> = { wood: 'wood', stone: 'stone', food: 'food', gold: 'gold', tools: 'tools', wool: 'wool', cloth: 'cloth', beer: 'beer', iron: 'iron', bread: 'bread', ashlar: 'ashlar', hide: 'hide', fur: 'fur', paper: 'paper', spice: 'spice' };
export const WEATHER_ICON: Record<Weather, IconName> = { normal: 'normal', rain: 'rain', drought: 'drought', good: 'good', snow: 'snow', bitter: 'bitter', mild: 'mild' };

/** A cost as small icons: "20 [wood]  10 [stone]" (sign '−' for what is paid). */
export function costNodes(cost: Partial<Record<Resource, number>>, sign = ''): HTMLElement {
  const parts = (Object.entries(cost) as [Resource, number][]).filter(([, n]) => n);
  return h('span', { class: 'cost' }, ...parts.flatMap(([r, n], i) => [i ? ' ' : '', h('span', { class: 'amount', 'data-res': r }, `${sign}${n}`, icon(RES_ICON[r]))]));
}
