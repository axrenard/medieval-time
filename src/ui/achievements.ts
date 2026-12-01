// Menu › Succès: every achievement, won (with its date) or still to win.
import { t } from '../i18n/t';
import { ACHIEVEMENTS } from '../sim/achievements';
import type { UiContext } from './context';
import { h } from './dom';
import { icon } from './icons';

export function mountAchievements(ctx: UiContext) {
  const open = () => {
    const won = ctx.achievements();
    const n = ACHIEVEMENTS.filter((a) => won[a.id]).length;
    const body = h('div', { class: 'ach' },
      h('p', { class: 'note' }, t('ach.intro', { n, of: ACHIEVEMENTS.length })),
      h('ul', {}, ...ACHIEVEMENTS.map((a) => h('li', { class: won[a.id] ? 'won' : '', 'data-ach': a.id },
        h('span', { class: 'medal', 'aria-hidden': 'true' }, won[a.id] ? icon('trophy') : '?'),
        h('div', {},
          h('strong', {}, t(`ach.${a.id}.title`)), h('br'),
          h('span', {}, t(`ach.${a.id}.desc`)),
          ...(won[a.id] ? [h('br'), h('span', { class: 'when' }, t('ach.when', { date: won[a.id].split('-').reverse().join('/') }))] : []))))));
    ctx.panel.open('achievements', t('ach.title'), body);
  };
  return { open };
}
