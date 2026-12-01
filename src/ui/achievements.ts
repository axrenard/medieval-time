// Every achievement, won (with its date) or still to win, in tabs by category: Menu › Succès, and the home page.
import { t } from '../i18n/t';
import { ACH_CATS, ACHIEVEMENTS, type AchCat } from '../sim/achievements';
import type { UiContext } from './context';
import { h } from './dom';
import { icon } from './icons';

export function achievementsBody(won: Record<string, string>) {
  const n = ACHIEVEMENTS.filter((a) => won[a.id]).length;
  const item = (id: string) => h('li', { class: won[id] ? 'won' : '', 'data-ach': id },
    h('span', { class: 'medal', 'aria-hidden': 'true' }, won[id] ? icon('trophy') : '?'),
    h('div', {},
      h('strong', {}, t(`ach.${id}.title`)), h('br'),
      h('span', {}, t(`ach.${id}.desc`)),
      ...(won[id] ? [h('br'), h('span', { class: 'when' }, t('ach.when', { date: won[id].split('-').reverse().join('/') }))] : [])));
  const of = (c: AchCat) => ACHIEVEMENTS.filter((a) => a.cat === c);
  const lists = ACH_CATS.map((c) => h('div', { role: 'tabpanel', 'data-cat': c, hidden: c !== ACH_CATS[0] },
    ...(c === 'challenge' ? [h('p', { class: 'note' }, t('ach.challenges.help'))] : []),
    h('ul', {}, ...of(c).map((a) => item(a.id)))));
  const tabs = ACH_CATS.map((c, i) => h('button', { class: 'tab', role: 'tab', 'data-ach-tab': c, 'aria-selected': String(i === 0), onclick: () => show(c) },
    t(`ach.cat.${c}`), h('span', { class: 'count' }, ` ${of(c).filter((a) => won[a.id]).length}/${of(c).length}`)));
  const show = (c: AchCat) => {
    tabs.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.achTab === c)));
    lists.forEach((l) => { l.hidden = l.dataset.cat !== c; });
  };
  return h('div', { class: 'ach' },
    h('p', { class: 'note' }, t('ach.intro', { n, of: ACHIEVEMENTS.length })),
    h('nav', { class: 'tabs', role: 'tablist' }, ...tabs),
    ...lists);
}

export function mountAchievements(ctx: UiContext) {
  return { open: () => ctx.panel.open('achievements', t('ach.title'), achievementsBody(ctx.achievements())) };
}
