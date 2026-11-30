import { FARM_SEASON, FOOD_PER_ADULT, FOOD_PER_CHILD, HEAT_PER_HUT } from '../content/balance';
import { t } from '../i18n/t';
import { dayOf, seasonOf } from '../sim/calendar';
import { dailyBalance, heatPerDay, mouths, storageCapacity } from '../sim/economy';
import { housingCapacity } from '../sim/housing';
import { jobOpen, workforce } from '../sim/jobs';
import { averageHappiness, newcomersCap } from '../sim/population';
import { lotOf } from '../sim/diplomacy';
import { BOURG_TAX, cityGoal, TAX_RATES, taxRateOf } from '../sim/bourg';
import { MARKET_GOODS, marketPrice, marketTrade, type Goods } from '../sim/market';
import { buyLand, clearCommons, hamletSize, LAND, landWait } from '../sim/territory';
import { atLeast, BOURG_GOODS, GOODS, RESOURCES, type GameState, type Job, type Resource } from '../sim/types';
import { WEATHER_EFFECTS } from '../sim/weather';
import type { UiContext } from './context';
import { h } from './dom';
import { num, signed } from './format';
import { icon, RES_ICON } from './icons';

const MAKERS: [Job, Resource][] = [['farmer', 'food'], ['hunter', 'food'], ['woodcutter', 'wood'], ['quarrier', 'stone'], ['artisan', 'tools'],
  ['shepherd', 'wool'], ['weaver', 'cloth'], ['brewer', 'beer'], ['miner', 'iron'], ['smith', 'tools'], ['baker', 'bread'], ['mason', 'ashlar']];
const STORED: Resource[] = RESOURCES.filter((r) => r !== 'gold' && r !== 'tools');

/** The village's figures: stocks, what is made and used each day, output per worker, people. */
export function mountVillage(ctx: UiContext) {
  let signature = '';
  const body = h('div', { class: 'village' });

  function figures(s: GameState) {
    const { made, used, byJob } = dailyBalance(s);
    const cap = storageCapacity(s);
    const m = mouths(s);
    const day = dayOf(s.tick), season = seasonOf(day);
    const homes = new Set(s.villagers.map((v) => v.home).filter((x) => x !== null)).size;
    const net = made.food - used.food;
    const notes: string[] = [
      t('info.eat', { adults: m.adults, children: m.children, a: num(FOOD_PER_ADULT), c: num(FOOD_PER_CHILD), n: num(used.food) }),
      net < -0.05 ? t('info.foodDays', { n: Math.floor(s.res.food / -net) }) : t('info.foodUp'),
      t('info.fields', { pct: Math.round(FARM_SEASON[season] * WEATHER_EFFECTS[s.weather].farm * 100) }),
      season === 3 ? t('info.heat', { homes, n: num(heatPerDay(s)) }) : t('info.heatLater', { homes, n: num(homes * HEAT_PER_HUT) }),
      t('info.storage', { n: cap }),
      ...(atLeast(s.rank, 'bourg') ? [t('info.bread', { bread: num(used.bread), state: t(s.today.breadless ? 'info.needs.short' : 'info.needs.met') })] : []),
      ...(s.rank === 'hamlet' ? [] : [t('info.needs', { cloth: num(used.cloth), beer: num(used.beer), state: t(s.today.unclothed || s.today.thirsty ? 'info.needs.short' : 'info.needs.met') })]),
    ];
    const resRows = RESOURCES.filter((r) => (s.rank !== 'hamlet' || !GOODS.includes(r)) && (atLeast(s.rank, 'bourg') || !BOURG_GOODS.includes(r))).map((r) => {
      const stock = STORED.includes(r) ? `${Math.floor(s.res[r])} / ${cap}` : String(Math.floor(s.res[r]));
      const flows = r === 'gold' ? ['—', '—', '—'] : [num(made[r]), num(used[r]), signed(made[r] - used[r])];
      return [r, stock, ...flows];
    });
    const jobRows = MAKERS.filter(([job]) => jobOpen(s, job)).map(([job, r]) => {
      const j = byJob[job];
      return [job, r, String(j?.workers ?? 0), j?.workers ? num(j.made / j.workers) : '—', num(j?.made ?? 0)];
    });
    const sick = s.villagers.filter((v) => v.sick).length;
    const people = [
      [t('info.people'), `${s.villagers.length} / ${housingCapacity(s)}`],
      [t('info.ages'), t('info.agesValue', { adults: m.adults, children: m.children })],
      [t('info.idle'), String(workforce(s).filter((v) => v.job === null).length)],
      [t('info.builders'), t('info.buildersValue', { n: byJob.builder?.workers ?? 0 })],
      [t('info.sick'), String(sick)],
      [t('info.mood'), `${Math.round(averageHappiness(s))} / 100`],
      [t('info.newcomers'), String(newcomersCap(s))],
      [t('info.perHead'), t('info.perHeadValue', { n: num(s.villagers.length ? made.food / s.villagers.length : 0) })],
    ];
    return { resRows, jobRows, notes, people };
  }

  let good: Goods = 'cloth';
  /** The bourg's market: one good at a time, its price for a lot, bought or sold at once. */
  function marketSection(s: GameState): HTMLElement[] {
    if (!atLeast(s.rank, 'bourg')) return [];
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
    return [h('h3', {}, t('market.title'), trend ? h('span', { class: 'tag' }, trend) : ''),
      h('div', { class: 'trade' }, select, deal('buy'), deal('sell')),
      h('p', { class: 'note' }, t('market.help', { sales: Math.round(s.market?.sales ?? 0) }))];
  }

  /** What the bourg still lacks to become a town. */
  function goalSection(s: GameState): HTMLElement[] {
    if (s.rank !== 'bourg') return [];
    return [h('h3', {}, t('goal.title')),
      h('ul', { class: 'goal' }, ...cityGoal(s).map((g) => h('li', { 'data-goal': g.id, class: g.done ? 'done' : '' }, (g.done ? '✓ ' : '· ') + t(`goal.${g.id}`, { n: g.n ?? 0, of: g.of ?? 0 })))),
      h('p', { class: 'note' }, t('goal.help'))];
  }

  /** The burghers' tax: four rates, the one in force pressed. */
  function taxSection(s: GameState): HTMLElement[] {
    if (!atLeast(s.rank, 'bourg')) return [];
    const now = taxRateOf(s);
    return [h('h3', {}, t('tax.title')),
      h('div', { class: 'rates' }, ...TAX_RATES.map((r) => h('button', {
        class: 'btn ghost', 'data-tax': r, 'aria-pressed': String(r === now),
        onclick: () => { ctx.getState().taxRate = r; ctx.onStateChanged(); render(ctx.getState()); },
      }, h('span', { class: 'name' }, t(`tax.${r}`)), h('span', { class: 'sub' }, t('tax.rate', { gold: BOURG_TAX[r].gold, mood: signed(BOURG_TAX[r].mood) }))))),
      h('p', { class: 'note' }, t('tax.help', { gold: BOURG_TAX[now].gold * mouths(s).adults }))];
  }

  /** The land: its size, and from the rank of village the ways to make it grow. */
  function territory(s: GameState): HTMLElement[] {
    const out: HTMLElement[] = [h('h3', {}, t('info.land')), h('p', {}, t('info.landSize', { n: hamletSize(s) }))];
    if (s.rank === 'hamlet') return [...out, h('p', { class: 'note' }, t('info.landLater'))];
    const act = (fn: () => { ok: boolean; reason?: string }, okKey: string, k: 'clear' | 'buy') => () => {
      const left = landWait(s, k), r = fn();
      ctx.toast(r.ok ? t(okKey) : t(`land.reason.${r.reason}`, { n: left }));
      ctx.onStateChanged();
      render(ctx.getState());
    };
    const btn = (label: string, k: 'clear' | 'buy', fn: () => { ok: boolean; reason?: string }, okKey: string) => {
      const left = landWait(s, k);
      return h('button', { class: 'btn ghost', 'data-land': k, 'aria-disabled': String(left > 0), onclick: act(fn, okKey, k) }, left ? t('dip.wait', { label, n: left }) : label);
    };
    return [...out, h('div', { class: 'actions' },
      btn(t('land.clear', { n: LAND.clear.tiles, wood: LAND.clear.wood, tools: LAND.clear.tools }), 'clear', () => clearCommons(s), 'land.ok.clear'),
      btn(t('land.buy', { n: LAND.buy.tiles, gold: LAND.buy.gold }), 'buy', () => buyLand(s), 'land.ok.buy')),
      h('p', { class: 'note' }, t('land.help'))];
  }

  // what the page shows: redrawn only when it changes
  const sig = (s: GameState, f: ReturnType<typeof figures>) => JSON.stringify([f, landWait(s, 'clear'), landWait(s, 'buy'), s.market, Math.floor(s.res.gold), s.taxRate, s.rank === 'bourg' && cityGoal(s)]);

  function render(s: GameState) {
    const f = figures(s);
    const head = (...cols: string[]) => h('tr', {}, ...cols.map((c) => h('th', { scope: 'col' }, c)));
    body.replaceChildren(
      h('h3', {}, t('info.stocks')),
      h('table', { class: 'stats', 'data-table': 'stocks' },
        h('thead', {}, head(t('info.col.res'), t('info.col.stock'), t('info.col.made'), t('info.col.used'), t('info.col.net'))),
        h('tbody', {}, ...f.resRows.map(([r, ...cells]) => h('tr', { 'data-res': r },
          h('th', { scope: 'row' }, icon(RES_ICON[r as Resource]), ' ', t(`res.${r}`)),
          ...cells.map((c, i) => h('td', { class: i === 3 && c.startsWith('−') ? 'down' : '' }, c)))))),
      ...f.notes.map((n) => h('p', { class: 'note' }, n)),
      h('h3', {}, t('info.jobs')),
      h('table', { class: 'stats', 'data-table': 'jobs' },
        h('thead', {}, head(t('info.col.job'), t('info.col.workers'), t('info.col.each'), t('info.col.total'))),
        h('tbody', {}, ...f.jobRows.map(([job, r, ...cells]) => h('tr', { 'data-job': job },
          h('th', { scope: 'row' }, t(`job.${job}`)),
          ...cells.map((c, i) => h('td', {}, i && c !== '—' ? h('span', {}, c, ' ', icon(RES_ICON[r as Resource])) : c)))))),
      h('p', { class: 'note' }, t('info.jobsHelp')),
      ...goalSection(s),
      ...taxSection(s),
      ...marketSection(s),
      ...territory(s),
      h('h3', {}, t('info.population')),
      h('dl', { class: 'stats' }, ...f.people.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
    );
    signature = sig(s, f);
  }

  return {
    open() { render(ctx.getState()); ctx.panel.open('village', t('ui.village'), body); },
    update(s: GameState) { if (ctx.panel.current() === 'village' && sig(s, figures(s)) !== signature) render(s); },
  };
}
