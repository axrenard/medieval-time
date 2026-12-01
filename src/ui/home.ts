// The home page: the game's title, « Continuer » the last game, and the three save slots (play one, or start anew in one).
import { t } from '../i18n/t';
import { DAYS_PER_YEAR, seasonOf } from '../sim/calendar';
import type { SlotSummary } from '../sim/save';
import { h } from './dom';
import { confirmDialog } from './panel';
import { logo } from './logo';
import { homeScene } from './homeScene';
import { guideBody } from './guide';

export type HomeChoice = { slot: number; fresh: boolean };

/** « Ville de X — Été, an 3 ». */
const describe = (g: Exclude<SlotSummary, null | 'unreadable'>) =>
  `${t(g.rank === 'hamlet' ? 'ui.place' : `ui.place.${g.rank}`, { name: g.name })} — ${t('home.when', { season: t(`season.${seasonOf(g.day)}`), year: Math.floor(g.day / DAYS_PER_YEAR) + 1 })}`;

export function askHome(root: HTMLElement, slots: SlotSummary[], last: number | null): Promise<HomeChoice> {
  return new Promise((resolve) => {
    const done = (c: HomeChoice) => { modal.remove(); resolve(c); };
    const fresh = async (n: number) => {
      const g = slots[n - 1];
      const what = g === 'unreadable' ? t('home.unreadable') : g ? describe(g) : null;
      if (what && !(await confirmDialog(root, t('home.overwrite', { what, n }), t('home.overwrite.ok'), true))) return;
      done({ slot: n, fresh: true });
    };
    const slotCard = (g: SlotSummary, i: number) => {
      const n = i + 1;
      return h('section', { class: 'slot', 'data-slot': String(n) },
        h('div', { class: 'what' }, h('strong', {}, t('home.slot', { n })), h('span', {}, g === 'unreadable' ? t('home.unreadable') : g ? describe(g) : t('home.empty'))),
        h('div', { class: 'actions' },
          ...(g && g !== 'unreadable' ? [h('button', { class: 'btn', 'data-play': '', onclick: () => done({ slot: n, fresh: false }) }, t('home.play'))] : []),
          h('button', { class: g ? 'btn ghost' : 'btn', 'data-new': '', onclick: () => fresh(n) }, t('home.new'))));
    };
    // the guide, over the home page, before playing
    const openGuide = () => {
      const over = h('div', { class: 'modal event home-guide', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'home-guide-title' },
        h('div', { class: 'frame' },
          h('h2', { id: 'home-guide-title' }, t('guide.title')),
          guideBody(),
          h('div', { class: 'actions' }, h('button', { class: 'btn', 'data-close-guide': '', onclick: () => over.remove() }, t('ui.close')))));
      root.append(over);
    };
    const lastGame = last ? slots[last - 1] : null;
    const scene = h('div', { class: 'scene' });
    scene.innerHTML = homeScene();
    const modal = h('div', { class: 'modal event home', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'home-title', 'data-home': '' },
      scene,
      h('div', { class: 'frame' },
        h('h2', { id: 'home-title' }, logo()),
        h('p', { class: 'text' }, t('home.tagline')),
        ...(last && lastGame && lastGame !== 'unreadable'
          ? [h('div', { class: 'actions' }, h('button', { class: 'btn', 'data-continue': '', onclick: () => done({ slot: last, fresh: false }) }, t('home.continue', { what: describe(lastGame) })))]
          : []),
        h('h3', {}, t('home.slots')),
        ...slots.map(slotCard),
        h('div', { class: 'actions guide-link' }, h('button', { class: 'btn ghost', 'data-guide': '', onclick: openGuide }, t('guide.open')))));
    root.append(modal);
  });
}
