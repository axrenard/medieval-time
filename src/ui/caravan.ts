// A caravan to a town, made up in its card: the way (road or river), the escort, lots to sell and to buy at its prices.
import { t } from '../i18n/t';
import { dayOf } from '../sim/calendar';
import { CARAVAN, canRiver, caravanLimit, caravansOf, escorts, sendCaravan, TOWN_TRADE, townPrice, travelDays, type Route } from '../sim/caravans';
import { lotOf } from '../sim/diplomacy';
import type { Goods } from '../sim/market';
import type { GameState, TownKind } from '../sim/types';
import type { UiContext } from './context';
import { h } from './dom';
import { icon, RES_ICON } from './icons';

const TRADED: Goods[] = ['food', 'wood', 'stone', 'tools', 'wool', 'cloth', 'beer', 'iron', 'bread', 'ashlar', 'hide', 'fur', 'paper', 'spice'];
type Draft = { route: Route; escort: number; sell: Partial<Record<Goods, number>>; buy: Partial<Record<Goods, number>> };
const drafts: Partial<Record<TownKind, Draft>> = {};
const sum = (x: Partial<Record<Goods, number>>) => Object.values(x).reduce((n: number, k) => n + (k ?? 0), 0);

export function caravanSection(ctx: UiContext, s: GameState, kind: TownKind, redraw: () => void): HTMLElement {
  const d = dayOf(s.tick);
  const draft = (drafts[kind] ??= { route: 'road', escort: 0, sell: {}, buy: {} });
  if (draft.route === 'river' && !canRiver(s, kind)) draft.route = 'road';
  const on = caravansOf(s).filter((c) => c.town === kind).map((c) => h('p', { class: 'note enroute' },
    d < c.arrive ? t('caravan.out', { n: c.arrive - d }) : t('caravan.back', { n: c.back - d })));
  const head = [h('h3', {}, t('caravan.title')), ...on];
  if (caravansOf(s).length >= caravanLimit(s)) return h('section', { class: 'caravan' }, ...head, h('p', { class: 'note' }, t('caravan.busy', { n: caravanLimit(s) })));

  const max = CARAVAN.lots[draft.route], used = sum(draft.sell) + sum(draft.buy);
  const step = (side: 'sell' | 'buy', r: Goods, by: number) => () => {
    const lots = draft[side], n = (lots[r] ?? 0) + by;
    if (n < 0 || (by > 0 && used >= max)) return;
    if (side === 'sell' && by > 0 && s.res[r] < n * lotOf(r)) return ctx.toast(t('caravan.reason.stock'));
    lots[r] = n;
    redraw();
  };
  const stepper = (side: 'sell' | 'buy', r: Goods) => h('span', { class: 'stepper', [`data-${side}`]: r },
    h('button', { class: 'btn ghost', 'aria-label': t(`caravan.less.${side}`), 'data-less': '', onclick: step(side, r, -1) }, '−'),
    h('span', { class: 'n' }, String(draft[side][r] ?? 0)),
    h('button', { class: 'btn ghost', 'aria-label': t(`caravan.more.${side}`), 'data-more': '', onclick: step(side, r, 1) }, '+'));
  const trade = TOWN_TRADE[kind];
  const rows = TRADED.filter((r) => s.res[r] >= lotOf(r) || trade.sells.includes(r) || trade.buys.includes(r) || (draft.sell[r] ?? 0) || (draft.buy[r] ?? 0)).map((r) => {
    const sell = townPrice(s, kind, r, 'sell'), buy = townPrice(s, kind, r, 'buy');
    const tag = trade.buys.includes(r) ? h('span', { class: 'want' }, t('caravan.wanted')) : trade.sells.includes(r) ? h('span', { class: 'cheap' }, t('caravan.cheap')) : '';
    // a good on two lines: its name, then selling and buying side by side (narrow panels, phones)
    const side = (key: 'sell' | 'buy', price: number | null) => h('span', { class: 'side' }, h('span', { class: 'what' }, t(`caravan.${key}.short`)),
      price === null ? h('span', { class: 'price' }, '—') : h('span', {}, h('span', { class: 'price' }, String(price)), stepper(key, r)));
    return h('div', { class: 'good', 'data-res': r },
      h('div', { class: 'name' }, icon(RES_ICON[r]), ' ', t(`res.${r}`), ' ', tag),
      h('div', { class: 'sides' }, side('sell', sell), side('buy', buy)));
  });
  const gain = (Object.entries(draft.sell) as [Goods, number][]).reduce((n, [r, k]) => n + (townPrice(s, kind, r, 'sell') ?? 0) * k, 0);
  const cost = CARAVAN.cost + (Object.entries(draft.buy) as [Goods, number][]).reduce((n, [r, k]) => n + (townPrice(s, kind, r, 'buy') ?? 0) * k, 0);
  const guards = Math.min(CARAVAN.maxEscort, escorts(s).length);
  if (draft.escort > guards) draft.escort = guards;
  const routeBtn = (r: Route) => h('button', { class: 'btn ghost', 'data-route': r, 'aria-pressed': String(draft.route === r), onclick: () => { draft.route = r; redraw(); } },
    t(`caravan.route.${r}`, { n: travelDays(kind, r) }));
  const send = () => {
    const r = sendCaravan(s, kind, draft.route, draft.sell, draft.buy, draft.escort);
    ctx.toast(r.ok ? t('caravan.sent') : t(`caravan.reason.${r.reason}`));
    if (r.ok) delete drafts[kind];
    ctx.onStateChanged();
    redraw();
  };
  return h('section', { class: 'caravan' }, ...head,
    h('div', { class: 'row seg' }, h('span', {}, t('caravan.way')), routeBtn('road'), ...(canRiver(s, kind) ? [routeBtn('river')] : [])),
    h('div', { class: 'row' }, h('span', {}, t('caravan.escort')),
      guards ? h('span', { class: 'stepper', 'data-escort': '' },
        h('button', { class: 'btn ghost', 'aria-label': t('caravan.less.escort'), onclick: () => { draft.escort = Math.max(0, draft.escort - 1); redraw(); } }, '−'),
        h('span', { class: 'n' }, String(draft.escort)),
        h('button', { class: 'btn ghost', 'aria-label': t('caravan.more.escort'), onclick: () => { draft.escort = Math.min(guards, draft.escort + 1); redraw(); } }, '+'))
        : h('span', { class: 'note' }, t('caravan.noGuard'))),
    h('p', { class: 'note' }, t('caravan.risk', { n: Math.round(100 * Math.max(0, CARAVAN.risk[draft.route] - CARAVAN.escortCut * draft.escort)) })),
    h('p', { class: 'note' }, t('caravan.prices')),
    h('div', { class: 'trade' }, ...rows),
    h('p', { class: 'note' }, t('caravan.totals', { used, max, gain, cost })),
    h('div', { class: 'actions' }, h('button', { class: 'btn', 'data-send': '', onclick: send }, t('caravan.send', { cost: CARAVAN.cost }))));
}
