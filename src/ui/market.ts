import { t } from '../i18n/t';
import { lotOf } from '../sim/diplomacy';
import { MARKET_GOODS, marketPrice, marketTrade, type Goods } from '../sim/market';
import type { GameState } from '../sim/types';
import type { UiContext } from './context';
import { h, setText } from './dom';

/**
 * The bourg's market (a tab of the Diplomacy page): one good at a time, its price for a lot, bought or sold at once.
 * Built once: only the texts change while the game runs, so the drop-down list never closes under the pointer.
 */
export function mountMarket(ctx: UiContext) {
  let good: Goods = 'cloth';
  const select = h('select', { 'aria-label': t('dip.goods'), onchange: () => { good = select.value as Goods; refresh(ctx.getState()); } },
    ...MARKET_GOODS.map((r) => h('option', { value: r }, t(`res.${r}`))));
  select.value = good;
  const deal = (side: 'buy' | 'sell') => h('button', {
    class: 'btn ghost', 'data-market': side,
    onclick: () => {
      const r = marketTrade(ctx.getState(), good, side);
      ctx.toast(t(r.ok ? 'market.ok' : `market.reason.${r.reason}`));
      ctx.onStateChanged();
      refresh(ctx.getState());
    },
  });
  const buy = deal('buy'), sell = deal('sell');
  const trend = h('span', { class: 'tag' });
  const help = h('p', { class: 'note' });
  const body = h('div', { class: 'village market' },
    h('h3', {}, t('market.title'), trend), h('div', { class: 'trade' }, select, buy, sell), help);

  function refresh(s: GameState) {
    setText(buy, t('dip.buy', { n: lotOf(good), price: marketPrice(s, good, 'buy') }));
    setText(sell, t('dip.sell', { n: lotOf(good), price: marketPrice(s, good, 'sell') }));
    const f = s.market?.prices[good] ?? 1;
    setText(trend, f < 0.95 ? t('market.trend.low') : f > 1.05 ? t('market.trend.high') : '');
    trend.hidden = !trend.textContent;
    setText(help, t('market.help', { sales: Math.round(s.market?.sales ?? 0) }));
  }

  return {
    open() { refresh(ctx.getState()); ctx.panel.open('market', t('market.title'), body); },
    update(s: GameState) { if (ctx.panel.current() === 'market') refresh(s); },
  };
}
