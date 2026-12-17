// The home page: the game's title, « Continuer » the last game, and the three save slots (play one, or start anew in one).
import { t } from '../i18n/t';
import { DAYS_PER_YEAR, seasonOf } from '../sim/calendar';
import type { SlotSummary } from '../sim/save';
import { h } from './dom';
import { confirmDialog } from './panel';
import { logo } from './logo';
import { homeScene } from './homeScene';
import { guideBody } from './guide';
import { achievementsBody } from './achievements';
import { icon } from './icons';
import { armsSvg } from './arms';
import { install, installState, onInstallChange } from './install';

export type HomeChoice = { slot: number; fresh: boolean };

/** « Ville de X — Été, an 3 ». */
const describe = (g: Exclude<SlotSummary, null | 'unreadable'>) =>
  `${t(g.rank === 'hamlet' ? 'ui.place' : `ui.place.${g.rank}`, { name: g.name })} — ${t('home.when', { season: t(`season.${seasonOf(g.day)}`), year: Math.floor(g.day / DAYS_PER_YEAR) + 1 })}`;

export function askHome(root: HTMLElement, slots: SlotSummary[], last: number | null, won: Record<string, string>): Promise<HomeChoice> {
  return new Promise((resolve) => {
    const done = (c: HomeChoice) => { unwatch(); modal.remove(); resolve(c); };
    const fresh = async (n: number) => {
      const g = slots[n - 1];
      const what = g === 'unreadable' ? t('home.unreadable') : g ? describe(g) : null;
      if (what && !(await confirmDialog(root, t('home.overwrite', { what, n }), t('home.overwrite.ok'), true))) return;
      done({ slot: n, fresh: true });
    };
    const slotCard = (g: SlotSummary, i: number) => {
      const n = i + 1;
      return h('section', { class: 'slot', 'data-slot': String(n) },
        ...(g && g !== 'unreadable' && g.arms ? [armsSvg(g.arms, { size: 32, rank: g.rank })] : []),
        h('div', { class: 'what' }, h('strong', {}, t('home.slot', { n })), h('span', {}, g === 'unreadable' ? t('home.unreadable') : g ? describe(g) : t('home.empty'))),
        h('div', { class: 'actions' },
          ...(g && g !== 'unreadable' ? [h('button', { class: 'btn', 'data-play': '', onclick: () => done({ slot: n, fresh: false }) }, t('home.play'))] : []),
          h('button', { class: g ? 'btn ghost' : 'btn', 'data-new': '', onclick: () => fresh(n) }, t('home.new'))));
    };
    // the guide or the achievements, over the home page, before playing: closed by its cross, its button, Échap or a click beside it
    const openOver = (what: 'guide' | 'ach' | 'install', title: string, body: HTMLElement) => {
      const close = () => { over.remove(); window.removeEventListener('keydown', onKey); };
      const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
      const over = h('div', { class: `modal event home-over home-${what}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': `home-${what}-title`,
        onclick: (e) => { if (e.target === over) close(); } },
        h('div', { class: 'frame' },
          h('button', { class: 'close', 'aria-label': t('ui.close'), [`data-close-${what}`]: '', onclick: close }, icon('close')),
          h('h2', { id: `home-${what}-title` }, title),
          body,
          h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: close }, t('ui.close')))));
      window.addEventListener('keydown', onKey);
      root.append(over);
    };
    // install the game as a web app: the browser's own window (Chrome, Edge, Android), or how to do it by hand on an iPhone
    const installBtn = h('button', { class: 'btn ghost', 'data-install': '', hidden: true, onclick: async () => {
      if (installState() === 'ios') return openOver('install', t('install.title'), h('p', { class: 'text' }, t('install.ios')));
      if (await install()) openOver('install', t('install.title'), h('p', { class: 'text' }, t('install.done')));
    } }, icon('download'), ' ', t('install.button'));
    // Safari may forget a site's games after a week unopened, not the game on the home screen (Axel's phone review, 02/12)
    const keep = h('p', { class: 'note install-keep', 'data-install-keep': '', hidden: true }, t('install.keep'));
    const showInstall = () => { installBtn.toggleAttribute('hidden', installState() === 'none'); keep.hidden = installState() !== 'ios'; };
    showInstall();
    const unwatch = onInstallChange(showInstall);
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
        h('div', { class: 'actions guide-link' },
          h('button', { class: 'btn ghost', 'data-guide': '', onclick: () => openOver('guide', t('guide.title'), guideBody()) }, t('guide.open')),
          h('button', { class: 'btn ghost', 'data-ach-open': '', onclick: () => openOver('ach', t('ach.title'), achievementsBody(won)) }, t('ach.title')),
          installBtn),
        keep));
    root.append(modal);
  });
}
