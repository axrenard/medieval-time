import { t } from '../i18n/t';
import type { GameState } from '../sim/types';
import type { UiContext } from './context';
import { h } from './dom';

/** The hamlet is gone: its last chronicle line, then reload the last save or start anew. */
export function mountEndModal(root: HTMLElement, ctx: UiContext) {
  let modal: HTMLElement | null = null;
  return {
    update(s: GameState) {
      if (!s.ended || modal) return;
      ctx.cancelPlacement();
      ctx.panel.close();
      const last = s.chronicle.at(-1);
      modal = h('div', { class: 'modal event', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'end-title' },
        h('div', { class: 'frame' },
          h('h2', { id: 'end-title' }, t('ui.end.title')),
          h('p', { class: 'text' }, last ? t(last.key, last.params) : ''),
          h('div', { class: 'choices' },
            h('button', { class: 'btn', 'data-action': 'reload', onclick: () => { if (!ctx.reloadLastSave()) ctx.toast(t('ui.end.noSave')); } }, t('ui.end.reload')),
            h('button', { class: 'btn ghost', 'data-action': 'new', onclick: () => ctx.newGame() }, t('ui.newGame')))));
      root.append(modal);
    },
  };
}
