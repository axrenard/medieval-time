import { BUILDABLE, BUILDINGS } from '../content/buildings';
import { t } from '../i18n/t';
import type { BuildingType, GameState, Resource } from '../sim/types';
import type { UiContext } from './context';
import { h } from './dom';
import { costNodes } from './icons';
/** Enough to pay for it, not a second palisade, and the rank it needs. */
const affordable = (s: GameState, type: BuildingType) =>
  (Object.entries(BUILDINGS[type].cost) as [Resource, number][]).every(([r, n]) => s.res[r] >= n)
  && !(BUILDINGS[type].unique && s.buildings.some((b) => b.type === type))
  && !(BUILDINGS[type].village && s.rank === 'hamlet');

export function mountBuildMenu(ctx: UiContext) {
  const items = BUILDABLE.map((type) => {
    const el = h('button', { class: 'item', 'data-building': type, onclick: () => { if (affordable(ctx.getState(), type)) ctx.startPlacement(type); } },
      h('span', { class: 'name' }, t(`building.${type}.name`), BUILDINGS[type].village ? h('span', { class: 'tag', 'data-rank': '' }, t('ui.villageOnly')) : ''),
      costNodes(BUILDINGS[type].cost),
      h('span', { class: 'sub' }, t(`building.${type}.desc`)));
    return { type, el };
  });
  const body = h('ul', { class: 'list' }, ...items.map((i) => h('li', {}, i.el)));
  const refresh = (s: GameState) => items.forEach((i) => {
    i.el.setAttribute('aria-disabled', String(!affordable(s, i.type)));
    i.el.querySelector('[data-rank]')?.toggleAttribute('hidden', s.rank !== 'hamlet');
  });
  return {
    open() { refresh(ctx.getState()); ctx.panel.open('build', t('ui.build'), body); },
    update(s: GameState) { if (ctx.panel.current() === 'build') refresh(s); },
  };
}
