// The game's guide (Menu › Guide du jeu): its chapters, each folded under its title.
import { t } from '../i18n/t';
import type { UiContext } from './context';
import { h } from './dom';

const CHAPTERS = ['start', 'people', 'life', 'build', 'events', 'ranks', 'village', 'bourg', 'city', 'war', 'save'];

export function mountGuide(ctx: UiContext) {
  const body = h('div', { class: 'guide' },
    h('p', { class: 'note' }, t('guide.intro')),
    ...CHAPTERS.map((c, i) => h('details', { 'data-chapter': c, open: i === 0 },
      h('summary', {}, t(`guide.${c}.title`)),
      ...t(`guide.${c}.text`).split('\n\n').map((p) => h('p', {}, p)))));
  return { open: () => ctx.panel.open('guide', t('guide.title'), body) };
}
