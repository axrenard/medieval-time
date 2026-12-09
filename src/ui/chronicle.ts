import { t } from '../i18n/t';
import { seasonOf, yearOf } from '../sim/calendar';
import { chronicleText } from '../sim/chronicle';
import type { GameState } from '../sim/types';
import type { UiContext } from './context';
import { h } from './dom';

/** The hamlet's chronicle, newest season first, with a button to copy it all. */
export function mountChronicle(ctx: UiContext) {
  let drawn = -1;
  const list = h('div', { class: 'chron' });
  const copy = h('button', {
    class: 'btn', 'data-action': 'copy-chronicle',
    onclick: async () => {
      const text = chronicleText(ctx.getState(), t);
      try {
        await navigator.clipboard.writeText(text);
        ctx.toast(t('ui.chronicle.copied'));
      } catch {
        // clipboard refused (permissions, old browser): show the text to select by hand
        const area = h('textarea', { readonly: true, 'aria-label': t('ui.chronicle') });
        area.value = text;
        list.prepend(h('p', { class: 'note' }, t('ui.chronicle.copyFallback')), area);
        area.select();
      }
    },
  }, t('ui.chronicle.copy'));
  const body = h('div', {}, h('div', { class: 'actions' }, copy), list);

  function render(s: GameState) {
    drawn = s.chronicle.length;
    const groups: { title: string; items: string[] }[] = [];
    for (const e of s.chronicle) {
      const title = t('chronicle.season', { season: t(`season.${seasonOf(e.day)}`), year: yearOf(e.day) });
      if (groups.at(-1)?.title !== title) groups.push({ title, items: [] });
      groups.at(-1)!.items.push(t(e.key, e.params));
    }
    list.replaceChildren(...groups.reverse().flatMap((g) => [h('h3', {}, g.title), h('ul', {}, ...g.items.reverse().map((i) => h('li', {}, i)))]));
  }

  return {
    open() { render(ctx.getState()); ctx.panel.open('chronicle', t('ui.chronicle'), body); },
    update(s: GameState) { if (ctx.panel.current() === 'chronicle' && !ctx.panel.busy() && s.chronicle.length !== drawn) render(s); },
  };
}
