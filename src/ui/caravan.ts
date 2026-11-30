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
  /** Why one more lot cannot go: the caravan is full, or (selling) a whole lot is not in store. */
  const blocked = (side: 'sell' | 'buy', r: Goods): string | null => {
    if (used >= max) return t('caravan.why.full', { max });
    if (side === 'sell' && s.res[r] < ((draft.sell[r] ?? 0) + 1) * lotOf(r)) return t('caravan.why.stock', { lot: lotOf(r), have: Math.floor(s.res[r]) });
    return null;
  };
  const step = (side: 'sell' | 'buy', r: Goods, by: number) => () => {
    const lots = draft[side], n = (lots[r] ?? 0) + by;
    if (n < 0) return;
    const why = by > 0 ? blocked(side, r) : null;
    if (why) return ctx.toast(why);
    lots[r] = n;
    redraw();
  };
  const stepper = (side: 'sell' | 'buy', r: Goods) => {
    const why = blocked(side, r), n = draft[side][r] ?? 0;
    return h('span', { class: 'stepper', [`data-${side}`]: r },
      h('button', { class: 'btn ghost', 'aria-label': t(`caravan.less.${side}`), 'aria-disabled': String(!n), 'data-less': '', onclick: step(side, r, -1) }, '−'),
      h('span', { class: 'n' }, String(n)),
      h('button', { class: 'btn ghost', 'aria-label': t(`caravan.more.${side}`), 'aria-disabled': String(!!why), title: why ?? undefined, 'data-more': '', onclick: step(side, r, 1) }, '+'));
  };
  const trade = TOWN_TRADE[kind];
  // every good in store (even less than a lot: the reserve shows why it cannot go), and what this town trades in
  const rows = TRADED.filter((r) => s.res[r] >= 1 || trade.sells.includes(r) || trade.buys.includes(r) || (draft.sell[r] ?? 0) || (draft.buy[r] ?? 0)).map((r) => {
    const sell = townPrice(s, kind, r, 'sell'), buy = townPrice(s, kind, r, 'buy');
    const tag = trade.buys.includes(r) ? h('span', { class: 'want' }, t('caravan.wanted')) : trade.sells.includes(r) ? h('span', { class: 'cheap' }, t('caravan.cheap')) : '';
    // a good on two lines: its name, then selling and buying side by side (narrow panels, phones)
    const side = (key: 'sell' | 'buy', price: number | null) => h('span', { class: 'side' }, h('span', { class: 'what' }, t(`caravan.${key}.short`)),
      price === null ? h('span', { class: 'price' }, '—') : h('span', {}, h('span', { class: 'price' }, String(price)), stepper(key, r)));
    return h('div', { class: 'good', 'data-res': r },
      h('div', { class: 'name' }, icon(RES_ICON[r]), ' ', t(`res.${r}`), ' ', tag, h('span', { class: 'have' }, t('caravan.have', { n: Math.floor(s.res[r]) }))),
      h('div', { class: 'sides' }, side('sell', sell), side('buy', buy)));
  });
  const gain = (Object.entries(draft.sell) as [Goods, number][]).reduce((n, [r, k]) => n + (townPrice(s, kind, r, 'sell') ?? 0) * k, 0);
  const cost = CARAVAN.cost + (Object.entries(draft.buy) as [Goods, number][]).reduce((n, [r, k]) => n + (townPrice(s, kind, r, 'buy') ?? 0) * k, 0);
  const ready = escorts(s), guards = Math.min(CARAVAN.maxEscort, ready.length);
  if (draft.escort > guards) draft.escort = guards;
  const soldiersIn = ready.filter((v) => v.job === 'soldier').length;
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
        h('button', { class: 'btn ghost', 'aria-label': t('caravan.more.escort'), 'aria-disabled': String(draft.escort >= guards), onclick: () => { draft.escort = Math.min(guards, draft.escort + 1); redraw(); } }, '+'),
        h('span', { class: 'note' }, t('caravan.escort.ready', { soldiers: soldiersIn, guards: ready.length - soldiersIn, max: CARAVAN.maxEscort })))
        : h('span', { class: 'note' }, t('caravan.noGuard'))),
    h('p', { class: 'note' }, t('caravan.risk', { n: Math.round(100 * Math.max(0, CARAVAN.risk[draft.route] - CARAVAN.escortCut * draft.escort)) })),
    h('p', { class: 'note' }, t('caravan.prices')),
    ...(used >= max ? [h('p', { class: 'note warn' }, t('caravan.why.full', { max }))] : []),
    h('div', { class: 'trade' }, ...rows),
    h('p', { class: 'note' }, t('caravan.totals', { used, max, gain, cost })),
    h('div', { class: 'actions' }, h('button', { class: 'btn', 'data-send': '', onclick: send }, t('caravan.send', { cost: CARAVAN.cost }))));
}
