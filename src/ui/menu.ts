import { t } from '../i18n/t';
import type { UiContext } from './context';
import { h } from './dom';

export function mountMenu(ctx: UiContext, openGuide: () => void, openAchievements: () => void, grid: { shown(): boolean; toggle(): boolean }) {
  const gridLabel = () => t(grid.shown() ? 'ui.grid.hide' : 'ui.grid.show');
  // the village's name (the top bar has no room for it on a phone)
  const place = h('h3', { class: 'menu-place' });
  const body = h('div', { class: 'card' },
    place,
    h('p', { class: 'note' }, t('ui.menu.about')),
    ...(ctx.storageAvailable ? [] : [h('p', { class: 'note' }, t('ui.noStorage'))]),
    h('div', { class: 'actions' },
      h('button', { class: 'btn ghost', 'data-action': 'guide', onclick: openGuide }, t('guide.open')),
      h('button', { class: 'btn ghost', 'data-action': 'achievements', onclick: openAchievements }, t('ach.title')),
      // the tiles' grid, for whoever has trouble seeing them (Axel, 02/12)
      h('button', { class: 'btn ghost', 'data-action': 'grid', 'aria-pressed': String(grid.shown()), onclick: (e: Event) => { const b = e.currentTarget as HTMLElement; b.setAttribute('aria-pressed', String(grid.toggle())); b.textContent = gridLabel(); } }, gridLabel()),
      h('button', { class: 'btn', 'data-action': 'save', disabled: !ctx.storageAvailable, onclick: () => ctx.toast(ctx.saveNow() ? t('ui.saved') : t('ui.saveFailed')) }, ctx.slot ? t('ui.saveSlot', { n: ctx.slot }) : t('ui.save')),
      // with nothing kept in the browser, going home loses the game: say so first
      h('button', {
        class: 'btn ghost', 'data-action': 'home',
        onclick: async () => { if (ctx.storageAvailable || (await ctx.confirm(t('ui.newGameConfirm'), t('ui.home'), true))) { ctx.panel.close(); ctx.toHome(); } },
      }, t('ui.home'))));
  return {
    open: () => {
      const s = ctx.getState();
      place.textContent = t(s.rank === 'hamlet' ? 'ui.place' : `ui.place.${s.rank}`, { name: s.hamletName });
      ctx.panel.open('menu', t('ui.menu'), body);
    },
  };
}
