import { t } from '../i18n/t';
import { dayOf, seasonOf } from '../sim/calendar';
import { lotOf } from '../sim/diplomacy';
import { MARKET_GOODS, marketPrice, marketTrade, type Goods } from '../sim/market';
import type { GameState } from '../sim/types';
import type { UiContext } from './context';
import { h } from './dom';

/** The bourg's market (a tab of the Diplomacy page): one good at a time, its price for a lot, bought or sold at once. */
export function mountMarket(ctx: UiContext) {
  let good: Goods = 'cloth';
  let signature = '';
  const body = h('div', { class: 'village market' });
  const sig = (s: GameState) => JSON.stringify([good, s.market, Math.floor(s.res.gold), Math.floor(s.res[good]), seasonOf(dayOf(s.tick))]); // food is dearer in winter

  function render(s: GameState) {
    signature = sig(s);
    const select = h('select', { 'aria-label': t('dip.goods'), onchange: (e) => { good = (e.target as HTMLSelectElement).value as Goods; render(ctx.getState()); } },
      ...MARKET_GOODS.map((r) => { const o = h('option', { value: r }, t(`res.${r}`)); if (r === good) o.selected = true; return o; }));
    const deal = (side: 'buy' | 'sell') => h('button', {
      class: 'btn ghost', 'data-market': side,
      onclick: () => {
        const r = marketTrade(ctx.getState(), good, side);
        ctx.toast(t(r.ok ? 'market.ok' : `market.reason.${r.reason}`));
        ctx.onStateChanged();
        render(ctx.getState());
      },
    }, t(side === 'buy' ? 'dip.buy' : 'dip.sell', { n: lotOf(good), price: marketPrice(s, good, side) }));
    const f = s.market?.prices[good] ?? 1;
    const trend = f < 0.95 ? t('market.trend.low') : f > 1.05 ? t('market.trend.high') : '';
    body.replaceChildren(h('h3', {}, t('market.title'), trend ? h('span', { class: 'tag' }, trend) : ''),
      h('div', { class: 'trade' }, select, deal('buy'), deal('sell')),
      h('p', { class: 'note' }, t('market.help', { sales: Math.round(s.market?.sales ?? 0) })));
  }

  return {
    open() { render(ctx.getState()); ctx.panel.open('market', t('market.title'), body); },
    update(s: GameState) { if (ctx.panel.current() === 'market' && sig(s) !== signature) render(s); },
  };
}
