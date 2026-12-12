import { BUILD_GROUPS, BUILDABLE, BUILDINGS, type BuildGroup } from '../content/buildings';
import { t } from '../i18n/t';
import { buildPalisade, buildWall, palisadeCost, palisadeWork, wallCost } from '../sim/territory';
import { gateOf } from '../sim/trail';
import { atLeast, RANKS, type BuildingType, type GameState, type Resource } from '../sim/types';
import type { UiContext } from './context';
import { h } from './dom';
import { costNodes } from './icons';
import { VOTED_BUILDING } from '../sim/voices';
import { councilAllows } from './vote';

/** The palisade and the stone wall are not placed: they are raised all around the land, after a confirmation. */
const FENCES = {
  palisade: { cost: palisadeCost, build: buildPalisade },
  wall: { cost: wallCost, build: buildWall },
} as const;
type Fence = keyof typeof FENCES;
const isFence = (type: BuildingType): type is Fence => type in FENCES;

/** What it costs: a fence's cost follows the length of the border it encloses. */
const costOf = (s: GameState, type: BuildingType): Partial<Record<Resource, number>> => (isFence(type) ? FENCES[type].cost(s) : BUILDINGS[type].cost);

/** A fence standing, or the palisade's site under way or torn down (raised again from its gate): nothing to raise here. */
const fenceState = (s: GameState, type: Fence): 'standing' | 'site' | 'ruined' | null => {
  if (s.flags[type]) return 'standing';
  const g = type === 'palisade' ? gateOf(s) : undefined;
  return g ? (g.ruined ? 'ruined' : 'site') : null;
};

/** Out of reach whatever the stores: a second fence of a kind, or the rank it needs not reached. */
const locked = (s: GameState, type: BuildingType) => !!(isFence(type) && fenceState(s, type))
  || !!(BUILDINGS[type].village && s.rank === 'hamlet')
  || !!(BUILDINGS[type].bourg && !atLeast(s.rank, 'bourg'))
  || !!(BUILDINGS[type].city && !atLeast(s.rank, 'city'));

/** Enough to pay for it, and not locked. */
const affordable = (s: GameState, type: BuildingType) =>
  (Object.entries(costOf(s, type)) as [Resource, number][]).every(([r, n]) => s.res[r] >= n) && !locked(s, type);

/** The rank a building needs (none: from the hamlet). */
const rankOf = (type: BuildingType) => (BUILDINGS[type].city ? 'city' : BUILDINGS[type].bourg ? 'bourg' : BUILDINGS[type].village ? 'village' : 'hamlet');
/** On the menu up to the next rank: what is further away would only lengthen the list (revue ergonomie, 11/12). */
const inSight = (s: GameState, type: BuildingType) => RANKS.indexOf(rankOf(type)) <= RANKS.indexOf(s.rank) + 1;

/** A building of the story: on the menu once its event unlocked it; « nouveau » until one is placed. */
const unlocked = (s: GameState, type: BuildingType) => !BUILDINGS[type].unlock || !!s.flags[`unlock_${type}`];
const isNew = (s: GameState, type: BuildingType) => !!BUILDINGS[type].unlock && unlocked(s, type) && !s.buildings.some((b) => b.type === type);

export function mountBuildMenu(ctx: UiContext) {
  const raise = async (type: Fence) => {
    const c = FENCES[type].cost(ctx.getState());
    if (!(await ctx.confirm(t(`ui.${type}.confirm`, { ...c, days: palisadeWork(ctx.getState()) }), t(`ui.${type}.raise`)))) return;
    const r = FENCES[type].build(ctx.getState());
    ctx.toast(t(r.ok ? `ui.${type}.done` : `ui.${type}.${r.reason}`));
    ctx.onStateChanged();
    ctx.panel.close();
  };
  const items = BUILDABLE.map((type) => {
    const def = BUILDINGS[type];
    const cost = h('span', { class: 'cost-holder' }, costNodes(def.cost));
    const tag = def.city ? 'ui.cityOnly' : def.bourg ? 'ui.bourgOnly' : def.village ? 'ui.villageOnly' : '';
    const el = h('button', {
      class: 'item', 'data-building': type,
      onclick: async () => {
        if (!affordable(ctx.getState(), type)) return;
        if ((costOf(ctx.getState(), type).gold ?? 0) >= VOTED_BUILDING && !(await councilAllows(ctx, 'building'))) return;
        if (isFence(type)) void raise(type); else ctx.startPlacement(type);
      },
    },
    h('span', { class: 'name' }, t(`building.${type}.name`), tag ? h('span', { class: 'tag', 'data-rank': def.city ? 'city' : def.bourg ? 'bourg' : 'village' }, t(tag)) : '',
      def.unlock ? h('span', { class: 'tag new', hidden: true }, t('ui.new')) : ''),
    cost,
    h('span', { class: 'sub' }, t(`building.${type}.desc`)));
    return { type, el, cost };
  });
  // shaping the land: the village's own paths, laid or erased in two taps (Axel, 02/12)
  const tools = (['clear', 'path', 'erase'] as const).map((m) => h('li', {}, h('button', { class: 'item', 'data-tool': m, onclick: () => ctx.startPathTool(m) },
    h('span', { class: 'name' }, t(`land.${m}.name`)), h('span', { class: 'cost-holder' }), h('span', { class: 'sub' }, t(`land.${m}.desc`)))));
  // the buildings by use: a row of groups, then the buildings of the chosen group
  let group: BuildGroup = 'homes';
  const list = h('ul', { class: 'list' });
  const chips = h('nav', { class: 'chips', role: 'group', 'aria-label': t('ui.build') }, ...(Object.keys(BUILD_GROUPS) as BuildGroup[]).map((g) =>
    h('button', { class: 'chip-btn', 'data-group': g, onclick: () => { group = g; show(); } }, t(`build.group.${g}`))));
  let opened = '';
  const show = () => {
    const s = ctx.getState();
    list.replaceChildren(...(group === 'land' ? tools : []), ...items.filter((i) => BUILD_GROUPS[group].includes(i.type) && unlocked(s, i.type) && inSight(s, i.type)).map((i) => h('li', {}, i.el)));
    for (const b of chips.querySelectorAll<HTMLElement>('[data-group]')) {
      b.setAttribute('aria-pressed', String(b.dataset.group === group));
      b.classList.toggle('has-new', BUILD_GROUPS[b.dataset.group as BuildGroup].some((type) => isNew(s, type)));
    }
    opened = openKey(s);
  };
  /** what the menu shows changes when a building is unlocked or first placed */
  const openKey = (s: GameState) => s.rank + BUILDABLE.map((type) => (unlocked(s, type) ? (isNew(s, type) ? 2 : 1) : 0)).join('');
  show();
  const body = h('div', { class: 'build' }, chips, list);
  const fenceKeys: Record<string, string> = {};
  const refresh = (s: GameState) => { if (openKey(s) !== opened) show(); items.forEach((i) => {
    i.el.setAttribute('aria-disabled', String(!affordable(s, i.type)));
    // not reached yet (rank, a fence already there) is greyed; only too dear shows the missing amounts in red (revue design, 11/12)
    const cost = costOf(s, i.type);
    i.el.toggleAttribute('data-locked', locked(s, i.type));
    for (const a of i.cost.querySelectorAll<HTMLElement>('[data-res]')) a.classList.toggle('short', s.res[a.dataset.res as Resource] < (cost[a.dataset.res as Resource] ?? 0));
    i.el.querySelector<HTMLElement>('.tag.new')?.toggleAttribute('hidden', !isNew(s, i.type));
    // the rank tag only while the rank is not reached
    const tag = i.el.querySelector<HTMLElement>('[data-rank]');
    tag?.toggleAttribute('hidden', atLeast(s.rank, tag.dataset.rank as 'village' | 'bourg' | 'city'));
    if (!isFence(i.type)) return;
    const state = fenceState(s, i.type), key = JSON.stringify([FENCES[i.type].cost(s), state]);
    if (key === fenceKeys[i.type]) return;
    fenceKeys[i.type] = key;
    i.cost.replaceChildren(state ? h('span', { class: 'note' }, t(`ui.${i.type}.${state}`)) : costNodes(FENCES[i.type].cost(s)));
  }); };
  return {
    open() { show(); refresh(ctx.getState()); ctx.panel.open('build', t('ui.build'), body); },
    update(s: GameState) { if (ctx.panel.current() === 'build') refresh(s); },
  };
}
