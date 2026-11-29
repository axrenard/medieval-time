import {
  ChevronsRight, Cloud, CloudRain, CloudSnow, CloudSun, createElement, Dices, FastForward, Frown, Hammer, Handshake, HousePlus, Meh, Menu,
  Mountain, Pause, Pickaxe, Play, ScrollText, Smile, Sun, Sunrise, ThermometerSnowflake, TreePine, Users, Wheat, Wine, X, type IconNode,
} from 'lucide';
import type { Resource, Weather } from '../sim/types';
import { h } from './dom';

// Interface icons: Lucide (ISC licence), drawn in the ink of the text unless a colour is set in ui.css.
const LUCIDE = {
  wood: TreePine, stone: Mountain, food: Wheat, tools: Hammer, population: Users,
  happy: Smile, calm: Meh, sad: Frown,
  build: HousePlus, jobs: Pickaxe, villagers: Users, diplomacy: Handshake, festivals: Wine, chronicle: ScrollText, menu: Menu, close: X, dice: Dices,
  pause: Pause, play: Play, fast: ChevronsRight, faster: FastForward,
  normal: CloudSun, rain: CloudRain, drought: Sun, good: Sunrise, snow: CloudSnow, bitter: ThermometerSnowflake, mild: Cloud,
} satisfies Record<string, IconNode>;

export type IconName = keyof typeof LUCIDE | 'gold';
const SVG = 'http://www.w3.org/2000/svg';

/** The écu: a gold coin stamped with a crown (Lucide has only silver-looking coins). */
function ecu(): SVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.innerHTML =
    '<circle cx="12" cy="12" r="10" fill="#e9b949" stroke="#8a5d00" stroke-width="1.6"/>' +
    '<circle cx="12" cy="12" r="7.2" fill="none" stroke="#b8860b" stroke-width="1"/>' +
    '<path d="M7.5 14.5h9l.8-5.5-3 2.2L12 7.5l-2.3 3.7-3-2.2z" fill="#a86f00"/>';
  return svg;
}

export function icon(name: IconName, extraClass = ''): SVGElement {
  const el = name === 'gold' ? ecu() : createElement(LUCIDE[name]);
  el.setAttribute('class', `ico ico-${name} ${extraClass}`.trim());
  el.setAttribute('aria-hidden', 'true');
  el.setAttribute('focusable', 'false');
  return el;
}

export const RES_ICON: Record<Resource, IconName> = { wood: 'wood', stone: 'stone', food: 'food', gold: 'gold', tools: 'tools' };
export const WEATHER_ICON: Record<Weather, IconName> = { normal: 'normal', rain: 'rain', drought: 'drought', good: 'good', snow: 'snow', bitter: 'bitter', mild: 'mild' };

/** A cost as small icons: "20 [wood]  10 [stone]" (sign '−' for what is paid). */
export function costNodes(cost: Partial<Record<Resource, number>>, sign = ''): HTMLElement {
  const parts = (Object.entries(cost) as [Resource, number][]).filter(([, n]) => n);
  return h('span', { class: 'cost' }, ...parts.flatMap(([r, n], i) => [i ? ' ' : '', h('span', { class: 'amount' }, `${sign}${n}`, icon(RES_ICON[r]))]));
}
