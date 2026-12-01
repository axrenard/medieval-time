// Every achievement, won (with its date) or still to win: Menu › Succès, and the home page.
import { t } from '../i18n/t';
import { ACHIEVEMENTS, type Achievement } from '../sim/achievements';
import type { UiContext } from './context';
import { h } from './dom';
import { icon } from './icons';

export function achievementsBody(won: Record<string, string>) {
  const n = ACHIEVEMENTS.filter((a) => won[a.id]).length;
  const list = (all: Achievement[]) => h('ul', {}, ...all.map((a) => h('li', { class: won[a.id] ? 'won' : '', 'data-ach': a.id },
    h('span', { class: 'medal', 'aria-hidden': 'true' }, won[a.id] ? icon('trophy') : '?'),
    h('div', {},
      h('strong', {}, t(`ach.${a.id}.title`)), h('br'),
      h('span', {}, t(`ach.${a.id}.desc`)),
      ...(won[a.id] ? [h('br'), h('span', { class: 'when' }, t('ach.when', { date: won[a.id].split('-').reverse().join('/') }))] : [])))));
  return h('div', { class: 'ach' },
    h('p', { class: 'note' }, t('ach.intro', { n, of: ACHIEVEMENTS.length })),
    list(ACHIEVEMENTS.filter((a) => !a.challenge)),
    h('h3', {}, t('ach.challenges')),
    h('p', { class: 'note' }, t('ach.challenges.help')),
    list(ACHIEVEMENTS.filter((a) => a.challenge)));
}

export function mountAchievements(ctx: UiContext) {
  return { open: () => ctx.panel.open('achievements', t('ach.title'), achievementsBody(ctx.achievements())) };
}
