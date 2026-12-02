// The villages of the domain (Village page, tab Villages; the same card on the kingdom map): what each gives,
// how happy it is, and the council's levers on it.
import { t } from '../i18n/t';
import { dayOf } from '../sim/calendar';
import type { ActionResult } from '../sim/diplomacy';
import {
  appointProvost, buildInVillage, delivery, DOMAIN, foundVillage, freeSites, giftVillage, provostCandidates, recallProvost, requisition,
  setVillageTax, setVillageYield, villageFeast, villagesOf,
  charterCost, worksCost,
} from '../sim/domain';
import { atLeast, type DomainVillage, type GameState, type VillageTax, type VillageWork, type VillageYield } from '../sim/types';
import type { UiContext } from './context';
import { h } from './dom';
import { moodWord } from './hud';
import { icon, RES_ICON } from './icons';
import type { Tab } from './panel';

const TAXES: VillageTax[] = ['low', 'normal', 'high'];
const YIELDS: VillageYield[] = ['food', 'wood', 'stone', 'gold'];
const WORKS: VillageWork[] = ['mill', 'chapel', 'palisade'];

/** Runs a council action, says how it went, and redraws. */
export function domainAct(ctx: UiContext, fn: () => ActionResult, after: () => void, ok = 'domain.ok') {
  const r = fn();
  ctx.toast(r.ok ? t(ok) : t(`domain.reason.${r.reason}`));
  ctx.onStateChanged();
  after();
}

export function villageCard(ctx: UiContext, s: GameState, v: DomainVillage, after: () => void): HTMLElement {
  const act = (fn: () => ActionResult, ok?: string) => () => domainAct(ctx, fn, after, ok);
  const d = dayOf(s.tick);
  const btn = (label: string, onclick: () => void, extra: Record<string, string> = {}) => h('button', { class: 'btn ghost', onclick, ...extra }, label);
  const stats = h('dl', { class: 'stats' },
    h('dt', {}, t('domain.pop')), h('dd', {}, String(v.pop)),
    h('dt', {}, t('domain.mood')), h('dd', {}, `${moodWord(v.mood)} (${Math.round(v.mood)})`),
    h('dt', {}, t('domain.delivery')), h('dd', {}, h('span', {}, t('domain.deliveryValue', { n: delivery(s, v) }), ' ', icon(RES_ICON[v.yields]))),
    h('dt', {}, t('domain.provost')), h('dd', {}, v.provost ? `${v.provost.name}${v.provost.traits.length ? ` (${v.provost.traits.map((x) => t(`trait.${x}`)).join(', ')})` : ''}` : '—'));
  if (v.revolt) return h('section', { class: 'card dvillage revolt', 'data-village': String(v.id) },
    h('h3', {}, v.name, h('span', { class: 'tag' }, t('domain.revolt'))), stats, h('p', { class: 'note' }, t('domain.revolt.note')));

  const taxRow = h('div', { class: 'row seg', role: 'group', 'aria-label': t('domain.tax') }, h('span', {}, t('domain.tax')),
    ...TAXES.map((x) => btn(t(`domain.tax.${x}`), act(() => setVillageTax(s, v.id, x)), { 'aria-pressed': String(v.tax === x), 'data-tax': x })));
  const select = h('select', { 'aria-label': t('domain.yield'), onchange: (e) => domainAct(ctx, () => setVillageYield(s, v.id, (e.target as HTMLSelectElement).value as VillageYield), after) },
    ...YIELDS.map((r) => { const o = h('option', { value: r }, t(`res.${r}`)); if (r === v.yields) o.selected = true; return o; }));
  const left = (key: string) => Math.max(0, (v.cooldowns[key] ?? 0) - d);
  const label = (key: string, n: number) => (left('requisition') ? t('domain.wait', { label: t(key, { n }), n: left('requisition') }) : t(key, { n }));
  const req = v.requisition ? h('p', { class: 'note' }, t(v.requisition.kind === 'soldiers' ? 'domain.requisition.arms' : 'domain.requisition.on', { n: v.requisition.men, d: Math.max(0, v.requisition.until - d) }))
    : h('span', { class: 'req' }, btn(label('domain.requisition', DOMAIN.requisition.men), act(() => requisition(s, v.id)), { 'data-requisition': '' }),
      btn(label('domain.requisition.soldiers', Math.floor(v.pop / 4)), act(() => requisition(s, v.id, 'soldiers')), { 'data-requisition': 'soldiers' }));
  const gifts = (['food', 'beer', 'gold'] as const).map((k) => btn(t(`domain.gift.${k}`, { n: DOMAIN.gift[k] }), act(() => giftVillage(s, v.id, k))));
  const works = WORKS.map((w) => (v.built.includes(w) ? h('span', { class: 'done' }, `✓ ${t(`domain.work.${w}`)}`)
    : btn(t('domain.build', { work: t(`domain.work.${w}`), gold: worksCost(s, w) }), act(() => buildInVillage(s, v.id, w)), { 'data-work': w })));
  let pick = provostCandidates(s)[0]?.id;
  const provost = v.provost ? btn(t('domain.provost.recall', { name: v.provost.name }), act(() => recallProvost(s, v.id)))
    : pick === undefined ? h('span', { class: 'note' }, t('domain.provost.nobody'))
    : h('div', { class: 'row' },
      h('select', { 'aria-label': t('domain.provost'), onchange: (e) => { pick = Number((e.target as HTMLSelectElement).value); } },
        ...provostCandidates(s).map((c) => h('option', { value: String(c.id) }, `${c.name}${c.traits.length ? ` (${c.traits.map((x) => t(`trait.${x}`)).join(', ')})` : ''}`))),
      btn(t('domain.provost.appoint'), act(() => (pick === undefined ? { ok: false, reason: 'notAdult' } : appointProvost(s, v.id, pick)))));
  return h('section', { class: 'card dvillage', 'data-village': String(v.id) },
    h('h3', {}, v.name),
    stats,
    ...((v.concession ?? 0) > d ? [h('p', { class: 'note' }, t('domain.concession', { n: v.concession! - d }))] : []),
    taxRow,
    h('div', { class: 'row' }, h('span', {}, t('domain.yield')), select),
    h('div', { class: 'actions' }, req, ...gifts, btn(t('domain.feast', { food: DOMAIN.feast.food, beer: DOMAIN.feast.beer }), act(() => villageFeast(s, v.id)))),
    h('div', { class: 'actions' }, ...works),
    h('div', { class: 'provost' }, h('span', {}, `${t('domain.provost')} : `), provost),
    h('p', { class: 'note' }, t('domain.provost.help')));
}

/** Founding a village: on that site, or on the first free one. */
export function foundButton(ctx: UiContext, s: GameState, site: number | undefined, after: () => void): HTMLElement {
  return h('button', { class: 'btn', 'data-found': String(site ?? ''), onclick: () => domainAct(ctx, () => (site === undefined ? { ok: false, reason: 'site' } : ctx.withRng((r) => foundVillage(s, site, r))), after, 'domain.found.ok') },
    t('domain.found', { gold: charterCost(s), n: DOMAIN.found.family }));
}

export function mountDomain(ctx: UiContext) {
  const body = h('div', { class: 'domain' });
  let signature = '';
  const sig = (s: GameState) => JSON.stringify([villagesOf(s), freeSites(s), provostCandidates(s).map((v) => v.id), s.res.gold >= charterCost(s), charterCost(s), Math.floor(dayOf(s.tick))]);
  const render = () => {
    const s = ctx.getState();
    signature = sig(s);
    const free = freeSites(s);
    body.replaceChildren(
      h('p', { class: 'note' }, t('domain.help')),
      ...villagesOf(s).map((v) => villageCard(ctx, s, v, render)),
      h('h3', {}, t('domain.new')),
      h('p', { class: 'note' }, free.length ? t('domain.found.free', { n: free.length }) : t('domain.found.none')),
      ...(free.length ? [h('div', { class: 'actions' }, foundButton(ctx, s, free[0], render))] : []));
  };
  const open = () => { render(); ctx.panel.open('village:villages', t('ui.village'), body); };
  const tab: Tab = { id: 'village:villages', label: t('tab.villages'), open, shown: () => atLeast(ctx.getState().rank, 'city') };
  return {
    tab, open,
    update(s: GameState) {
      // not while a list is open (redrawing would close it)
      if (ctx.panel.current() !== 'village:villages' || document.activeElement?.tagName === 'SELECT') return;
      if (sig(s) !== signature) render();
    },
  };
}
