import { t } from '../i18n/t';
import { dayOf, seasonOf } from '../sim/calendar';
import { workforce } from '../sim/jobs';
import {
  ABSORB, ally, askHelp, breakAlliance, buyFreedom, claimLand, conquer, COOLDOWN, proposeUnion, FREEDOM_PRICE, gift, intendant, lotOf, marry, ourStrength, price, raid, relationLabel, stewardPrice, stewardWait, taxAmount, trade, waitDays,
  type ActionResult, type Dealing,
} from '../sim/diplomacy';
import { buyFreeFair, buySerfs, FREE_FAIR, SERFS, serfsWait } from '../sim/settlers';
import { atLeast, type GameState, type Neighbor, type Resource } from '../sim/types';
import type { UiContext } from './context';
import { h } from './dom';

type Goods = Exclude<Resource, 'gold'>;
const GOODS: Goods[] = ['food', 'wood', 'stone', 'tools', 'wool', 'cloth', 'beer', 'iron'];

/** The lord, the neighbours and what can be done with each. Redrawn only when something it shows has changed. */
export function mountDiplomacy(ctx: UiContext) {
  let signature = '';
  const goods: Record<number, Goods> = {};
  const body = h('div', { class: 'dip' });

  const act = (fn: () => ActionResult, okKey: string, n?: Neighbor, dealing?: Dealing) => {
    const s = ctx.getState();
    const left = n && dealing ? waitDays(s, n, dealing) : 0;
    const r = fn();
    ctx.toast(r.ok ? t(okKey) : t(`dip.reason.${r.reason}`, { n: left }));
    ctx.onStateChanged();
    render(ctx.getState());
  };

  const strengthWord = (s: GameState, n: Neighbor) => {
    const ratio = n.strength / Math.max(1, ourStrength(s));
    return t(ratio < 0.7 ? 'dip.strength.weak' : ratio > 1.3 ? 'dip.strength.strong' : 'dip.strength.even');
  };

  function neighborCard(s: GameState, n: Neighbor): HTMLElement {
    // a village joined to ours: no more dealings
    if (n.absorbed) return h('section', { class: 'card neighbor absorbed', 'data-absorbed': n.absorbed },
      h('h3', {}, n.name, h('span', { class: 'tag' }, t(n.absorbed === 'union' ? 'dip.absorbed.union' : 'dip.conquest.tag'))),
      h('p', { class: 'note' }, n.absorbed === 'union' ? t('dip.absorbed.union') : t('dip.absorbed.conquest', ABSORB.tribute)));
    const g = goods[n.id] ?? 'food';
    const status = n.id === s.vassalOf ? t('dip.overlord') : n.allied ? t('dip.allied') : '';
    const select = h('select', { 'aria-label': t('dip.goods'), onchange: (e) => { goods[n.id] = (e.target as HTMLSelectElement).value as Goods; render(ctx.getState()); } },
      ...GOODS.map((r) => { const o = h('option', { value: r }, t(`res.${r}`)); if (r === g) o.selected = true; return o; }));
    const btn = (label: string, onclick: () => void, cls = 'btn ghost') => h('button', { class: cls, onclick }, label);
    // the days to wait are shown on the button itself
    const deal = (label: string, dealing: Dealing, fn: () => ActionResult, okKey: string, cls = 'btn ghost', ask?: () => Promise<boolean>) => {
      const left = waitDays(s, n, dealing);
      return h('button', { class: cls, 'aria-disabled': String(left > 0), onclick: async () => { if (!left && ask && !(await ask())) return; act(fn, okKey, n, dealing); } },
        left ? t('dip.wait', { label, n: left }) : label);
    };
    const lot = lotOf(g), tradeWait = waitDays(s, n, 'trade');
    return h('section', { class: 'card neighbor' },
      h('h3', {}, n.name, status ? h('span', { class: 'tag' }, status) : ''),
      h('p', { class: 'note' }, t('dip.neighbor.line', { chief: n.chief, temper: t(`temper.${n.temper}`) })),
      h('dl', {},
        h('dt', {}, t('dip.relation')), h('dd', {}, t(`relation.${relationLabel(n.relation)}`)),
        h('dt', {}, t('dip.strength')), h('dd', {}, strengthWord(s, n))),
      h('div', { class: 'trade' }, select,
        deal(t('dip.buy', { n: lot, price: price(s, n, g, 'buy') }), 'trade', () => trade(s, n.id, g, 'buy'), 'dip.ok.trade'),
        deal(t('dip.sell', { n: lot, price: price(s, n, g, 'sell') }), 'trade', () => trade(s, n.id, g, 'sell'), 'dip.ok.trade')),
      h('p', { class: 'note' }, tradeWait ? t('dip.trade.next', { n: tradeWait }) : t('dip.trade.rule', { n: COOLDOWN.trade })),
      h('div', { class: 'actions' },
        deal(t('dip.gift'), 'gift', () => gift(s, n.id), 'dip.ok.gift'),
        deal(t('dip.help'), 'help', () => ctx.withRng((rng) => askHelp(s, n.id, rng)), 'dip.ok.help'),
        // once allied, the button breaks the alliance (not before a year)
        n.allied
          ? deal(t('dip.ally.break'), 'breakAlly', () => breakAlliance(s, n.id), 'dip.ok.allyBroken', 'btn danger', () => ctx.confirm(t('dip.ally.break.confirm', { neighbor: n.name }), t('dip.ally.break'), true))
          : btn(t('dip.ally'), () => act(() => ally(s, n.id), 'dip.ok.ally')),
        deal(t('dip.marry'), 'marry', () => ctx.withRng((rng) => marry(s, n.id, rng)), 'dip.ok.marry'),
        deal(t('dip.claim'), 'claim', () => claimLand(s, n.id), 'dip.ok.claim', 'btn ghost', () => ctx.confirm(t('dip.claim.confirm', { neighbor: n.name }), t('dip.claim'), true)),
        btn(t('dip.union'), async () => { if (await ctx.confirm(t('dip.union.confirm', { neighbor: n.name }), t('dip.union'))) act(() => proposeUnion(s, n.id), 'dip.ok.union'); }),
        deal(t('dip.conquer'), 'conquer', () => { const r = ctx.withRng((rng) => conquer(s, n.id, rng)); return r.ok && !r.won ? { ok: false, reason: 'conquerLost' } : r; }, 'dip.ok.conquer', 'btn danger',
          () => ctx.confirm(t('dip.conquer.confirm', { neighbor: n.name }), t('dip.conquer'), true)),
        deal(t('dip.raid'), 'raid', () => { const r = ctx.withRng((rng) => raid(s, n.id, rng)); return r.ok && !r.won ? { ok: false, reason: 'raidLost' } : r; }, 'dip.ok.raid', 'btn danger',
          () => ctx.confirm(t('dip.raid.confirm', { neighbor: n.name }), t('dip.raid'), true))));
  }

  /** The lord's steward: one deal a season, surplus bought cheap, tools sold dear. */
  function steward(s: GameState): HTMLElement {
    const g = goods[-1] ?? 'food';
    const left = stewardWait(s);
    const select = h('select', { 'aria-label': t('dip.goods'), onchange: (e) => { goods[-1] = (e.target as HTMLSelectElement).value as Goods; render(ctx.getState()); } },
      ...GOODS.filter((r) => s.rank !== 'hamlet' || !['wool', 'cloth', 'beer', 'iron'].includes(r)).map((r) => { const o = h('option', { value: r }, t(`res.${r}`)); if (r === g) o.selected = true; return o; }));
    const deal = (label: string, fn: () => ActionResult) =>
      h('button', { class: 'btn ghost', 'aria-disabled': String(left > 0), onclick: () => act(fn, 'dip.ok.steward') }, left ? t('dip.wait', { label, n: left }) : label);
    return h('div', { class: 'steward', 'data-steward': '' },
      h('h4', {}, t('dip.steward')),
      h('div', { class: 'trade' }, select,
        deal(t('dip.steward.buy', { n: lotOf('tools'), price: stewardPrice('tools', 'buy') }), () => intendant(s, 'tools', 'buy')),
        deal(t('dip.sell', { n: lotOf(g), price: stewardPrice(g, 'sell') }), () => intendant(s, g, 'sell'))),
      h('p', { class: 'note' }, left ? t('dip.steward.next', { n: left }) : t('dip.steward.rule')));
  }

  /** What the king grants for écus (from the rank of village): serfs bought free, the charter of a free fair. */
  function favours(s: GameState): HTMLElement | string {
    if (s.rank === 'hamlet') return '';
    const left = serfsWait(s), coming = s.events.scheduled.some((e) => e.id === 'serfs_freed');
    const grant = (fn: () => ActionResult, okKey: string) => () => {
      const r = fn();
      ctx.toast(r.ok ? t(okKey) : t(`favour.reason.${r.reason}`, { n: serfsWait(ctx.getState()), beds: SERFS.n }));
      ctx.onStateChanged();
      render(ctx.getState());
    };
    const serfs = t('dip.serfs', { n: SERFS.n, gold: SERFS.n * SERFS.price });
    return h('div', { class: 'favours', 'data-favours': '' },
      h('h4', {}, t('dip.favours')),
      h('div', { class: 'actions' },
        h('button', { class: 'btn ghost', 'data-serfs': '', 'aria-disabled': String(left > 0 || coming), onclick: grant(() => buySerfs(s), 'dip.ok.serfs') }, left ? t('dip.wait', { label: serfs, n: left }) : serfs),
        s.flags.freeFair ? '' : h('button', { class: 'btn ghost', 'data-fair': '', onclick: grant(() => buyFreeFair(s), 'dip.ok.fair') }, t('dip.fair', { gold: FREE_FAIR.price }))),
      h('p', { class: 'note' }, coming ? t('dip.serfs.coming') : t('dip.serfs.help', { n: SERFS.n })),
      h('p', { class: 'note' }, s.flags.freeFair ? t('dip.fair.held') : t('dip.fair.help')));
  }

  function render(s: GameState) {
    const tax = taxAmount(s);
    const lord = h('section', { class: 'card lord' },
      h('h3', {}, s.lord.name),
      h('p', { class: 'note' }, t('dip.lord.line', { temper: t(`temper.${s.lord.temper}`) })),
      h('dl', {},
        h('dt', {}, t('dip.relation')), h('dd', {}, t(`relation.${relationLabel(s.lord.relation)}`)),
        h('dt', {}, t('dip.tax')), h('dd', {}, t(atLeast(s.rank, 'bourg') ? 'dip.tax.gold' : 'dip.tax.amount', { gold: tax.gold, food: tax.food }))),
      steward(s), favours(s));
    const adults = workforce(s).length, guards = 2 * s.villagers.filter((v) => v.job === 'guard').length;
    const total = Math.floor(ourStrength(s));
    const ours = h('section', { class: 'card ours' },
      h('h3', {}, t('dip.ours')),
      h('dl', { class: 'stats' },
        h('dt', {}, t('dip.ours.adults')), h('dd', {}, String(adults)),
        h('dt', {}, t('dip.ours.guards')), h('dd', {}, String(guards)),
        h('dt', {}, t('dip.ours.extra')), h('dd', {}, String(total - adults - guards)),
        h('dt', {}, t('dip.ours.total')), h('dd', { class: 'total' }, String(total))),
      h('p', { class: 'note' }, t('dip.ours.hint')));
    const parts: HTMLElement[] = [ours, lord];
    if (s.vassalOf !== null) {
      const o = s.neighbors.find((n) => n.id === s.vassalOf)!;
      parts.unshift(h('section', { class: 'card vassal' },
        h('p', {}, t('dip.vassalOf', { neighbor: o.name })),
        h('button', { class: 'btn', onclick: () => act(() => buyFreedom(s), 'dip.ok.freedom') }, t('dip.freedom', { price: FREEDOM_PRICE }))));
    }
    // a hamlet only deals with its lord: the neighbours open up at the rank of village
    if (s.rank === 'hamlet') parts.push(h('section', { class: 'card closed', 'data-closed': '' }, h('p', { class: 'note' }, t('dip.neighbors.closed'))));
    else {
      if (s.rank === 'village') parts.push(h('p', { class: 'note', 'data-goal': '' }, t('dip.bourg.goal', { n: s.neighbors.filter((x) => x.absorbed).length, total: s.neighbors.length })));
      parts.push(...s.neighbors.map((n) => neighborCard(s, n)));
    }
    body.replaceChildren(...parts);
    signature = sig(s);
  }

  const sig = (s: GameState) => JSON.stringify([s.rank, s.lord.steward, s.lord.serfs, s.flags.freeFair, s.events.scheduled.length, s.lord.relation, s.vassalOf, s.neighbors.map((n) => [n.relation, n.allied, n.strength, n.absorbed]),
    Math.floor(ourStrength(s)), s.villagers.length, dayOf(s.tick), goods]);

  return {
    open() { render(ctx.getState()); ctx.panel.open('diplomacy', t('ui.diplomacy'), body); },
    // not while a drop-down list is open: redrawing it would close it under the pointer
    update(s: GameState) { if (ctx.panel.current() === 'diplomacy' && sig(s) !== signature && !(document.activeElement instanceof HTMLSelectElement && body.contains(document.activeElement))) render(s); },
  };
}
