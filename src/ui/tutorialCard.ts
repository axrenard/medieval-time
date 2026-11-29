import { t } from '../i18n/t';
import { byRole } from '../sim/people';
import { TUTORIAL, tutorialDone } from '../sim/tutorial';
import type { GameState } from '../sim/types';
import type { UiContext } from './context';
import { h, setText } from './dom';

/** Ermengarde's advice for the hamlet's first steps (a narrator takes over if she is gone). */
export function mountTutorialCard(root: HTMLElement, ctx: UiContext) {
  const voice = h('div', { class: 'voice' });
  const title = h('h3', {});
  const hint = h('p', {});
  const card = h('aside', { class: 'tutorial frame', 'aria-live': 'polite', hidden: true }, voice, title, hint,
    h('button', { class: 'btn ghost', 'data-action': 'skip-tutorial', onclick: () => { ctx.getState().tutorial.skipped = true; card.hidden = true; } }, t('tutorial.skip')));
  root.append(card);
  return {
    update(s: GameState) {
      card.hidden = tutorialDone(s);
      if (card.hidden) return;
      const step = TUTORIAL[s.tutorial.step];
      const elder = byRole(s, 'elder');
      setText(voice, elder ? t('tutorial.voice.elder', { elder: elder.name }) : t('tutorial.voice.narrator'));
      setText(title, t(`tutorial.${step.id}.title`));
      setText(hint, t(`tutorial.${step.id}.hint`));
    },
  };
}
