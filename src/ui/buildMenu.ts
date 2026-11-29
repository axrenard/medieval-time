import { BUILDABLE, BUILDINGS } from '../content/buildings';
import { t } from '../i18n/t';
import { buildPalisade, palisadeCost } from '../sim/territory';
import type { BuildingType, GameState, Resource } from '../sim/types';
import type { UiContext } from './context';
import { h } from './dom';
import { costNodes } from './icons';

/** What it costs: the palisade's cost follows the length of the border it encloses. */
const costOf = (s: GameState, type: BuildingType): Partial<Record<Resource, number>> => (type === 'palisade' ? palisadeCost(s) : BUILDINGS[type].cost);

/** Enough to pay for it, not a second palisade, and the rank it needs. */
const affordable = (s: GameState, type: BuildingType) =>
  (Object.entries(costOf(s, type)) as [Resource, number][]).every(([r, n]) => s.res[r] >= n)
  && !(type === 'palisade' && s.flags.palisade)
  && !(BUILDINGS[type].village && s.rank === 'hamlet');

export function mountBuildMenu(ctx: UiContext) {
  // the palisade is not placed: it is raised all around the land, after a confirmation
  const raisePalisade = async () => {
    const s = ctx.getState();
    const c = palisadeCost(s);
    if (!(await ctx.confirm(t('ui.palisade.confirm', { wood: c.wood, tools: c.tools }), t('ui.palisade.raise')))) return;
    const r = buildPalisade(ctx.getState());
    ctx.toast(t(r.ok ? 'ui.palisade.done' : `ui.palisade.${r.reason}`));
    ctx.onStateChanged();
    ctx.panel.close();
  };
  const items = BUILDABLE.map((type) => {
    const cost = h('span', { class: 'cost-holder' }, costNodes(BUILDINGS[type].cost));
    const el = h('button', {
      class: 'item', 'data-building': type,
      onclick: () => {
        if (!affordable(ctx.getState(), type)) return;
        if (type === 'palisade') void raisePalisade(); else ctx.startPlacement(type);
      },
    },
    h('span', { class: 'name' }, t(`building.${type}.name`), BUILDINGS[type].village ? h('span', { class: 'tag', 'data-rank': '' }, t('ui.villageOnly')) : ''),
    cost,
    h('span', { class: 'sub' }, t(`building.${type}.desc`)));
    return { type, el, cost };
  });
  const body = h('ul', { class: 'list' }, ...items.map((i) => h('li', {}, i.el)));
  let palisadeKey = '';
  const refresh = (s: GameState) => items.forEach((i) => {
    i.el.setAttribute('aria-disabled', String(!affordable(s, i.type)));
    i.el.querySelector('[data-rank]')?.toggleAttribute('hidden', s.rank !== 'hamlet');
    if (i.type !== 'palisade') return;
    const key = JSON.stringify([palisadeCost(s), !!s.flags.palisade]);
    if (key === palisadeKey) return;
    palisadeKey = key;
    i.cost.replaceChildren(s.flags.palisade ? h('span', { class: 'note' }, t('ui.palisade.standing')) : costNodes(palisadeCost(s)));
  });
  return {
    open() { refresh(ctx.getState()); ctx.panel.open('build', t('ui.build'), body); },
    update(s: GameState) { if (ctx.panel.current() === 'build') refresh(s); },
  };
}
