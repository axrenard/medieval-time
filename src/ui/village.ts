import { FARM_SEASON, FOOD_PER_ADULT, FOOD_PER_CHILD, HEAT_PER_HUT } from '../content/balance';
import { t } from '../i18n/t';
import { dayOf, seasonOf } from '../sim/calendar';
import { dailyBalance, heatPerDay, mouths, storageCapacity } from '../sim/economy';
import { housingCapacity } from '../sim/housing';
import { jobOpen, workforce } from '../sim/jobs';
import { layerCounts } from '../sim/layers';
import { activeLegacy, rentTotal } from '../sim/legacy';
import { byRole } from '../sim/people';
import { relayReached, ROAD, roadGap } from '../sim/road';
import { averageHappiness, newcomersCap } from '../sim/population';
import { BOURG_TAX, cityGoal, hasCouncil, TAX_RATES, taxPayers, taxRateOf } from '../sim/bourg';
import { FAUBOURG, faubourgNext, faubourgPrice, foundFaubourg } from '../sim/faubourg';
import { kingdomGoal } from '../sim/war';
import { callCrier, CRIER, crierPrice, crierWait } from '../sim/settlers';
import { buyLand, clearCommons, hamletSize, landDeal, landWait } from '../sim/territory';
import { atLeast, BOURG_GOODS, CITY_GOODS, GOODS, RESOURCES, type GameState, type Job, type Resource } from '../sim/types';
import { WEATHER_EFFECTS } from '../sim/weather';
import type { UiContext } from './context';
import { h } from './dom';
import { num, signed } from './format';
import { icon, RES_ICON } from './icons';
import { VOICES, voiceHigh, voiceLow, voiceOf, voteThreshold } from '../sim/voices';
import { leaveHanse } from '../sim/hanse';
import { councilAllows } from './vote';
import { armsSvg } from './arms';
import { seedArms } from '../sim/state';
import { ageYears, yearOf } from '../sim/calendar';
import { chief, childrenOf } from '../sim/people';

const MAKERS: [Job, Resource][] = [['farmer', 'food'], ['hunter', 'food'], ['woodcutter', 'wood'], ['quarrier', 'stone'], ['artisan', 'tools'],
  ['shepherd', 'wool'], ['weaver', 'cloth'], ['brewer', 'beer'], ['miner', 'iron'], ['smith', 'tools'], ['baker', 'bread'], ['mason', 'ashlar']];
const STORED: Resource[] = RESOURCES.filter((r) => r !== 'gold' && r !== 'tools');

/** The village's figures: stocks, what is made and used each day, output per worker, people. */
type VillageTab = 'village' | 'village:land' | 'village:council' | 'village:lineage';

export function mountVillage(ctx: UiContext) {
  let signature = '';
  let view: VillageTab = 'village';
  const body = h('div', { class: 'village' });

  function figures(s: GameState) {
    const { made, used, byJob } = dailyBalance(s);
    const cap = storageCapacity(s);
    const m = mouths(s);
    const day = dayOf(s.tick), season = seasonOf(day);
    const homes = new Set(s.villagers.map((v) => v.home).filter((x) => x !== null)).size;
    const net = made.food - used.food;
    const layers = layerCounts(s);
    const notes: string[] = [
      t('info.eat', { adults: m.adults, children: m.children, a: num(FOOD_PER_ADULT), c: num(FOOD_PER_CHILD), n: num(used.food) }),
      net < -0.05 ? t('info.foodDays', { n: Math.floor(s.res.food / -net) }) : t('info.foodUp'),
      t('info.fields', { pct: Math.round(FARM_SEASON[season] * WEATHER_EFFECTS[s.weather].farm * 100) }),
      season === 3 ? t('info.heat', { homes, n: num(heatPerDay(s)) }) : t('info.heatLater', { homes, n: num(homes * HEAT_PER_HUT) }),
      t('info.storage', { n: cap }),
      ...(s.rank === 'hamlet' ? [] : [t('info.needs', { n: layers.artisan + layers.burgher, cloth: num(used.cloth), beer: num(used.beer), state: t(s.today.unclothed || s.today.thirsty ? 'info.needs.short' : 'info.needs.met') })]),
      ...(atLeast(s.rank, 'bourg') ? [t('info.bread', { n: layers.burgher, bread: num(used.bread), state: t(s.today.breadless ? 'info.needs.short' : 'info.needs.met') })] : []),
    ];
    const resRows = RESOURCES.filter((r) => (s.rank !== 'hamlet' || !GOODS.includes(r)) && (atLeast(s.rank, 'bourg') || !BOURG_GOODS.includes(r)) && (atLeast(s.rank, 'city') || !CITY_GOODS.includes(r))).map((r) => {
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

  /** What the bourg still lacks to become a town. */
  function goalSection(s: GameState): HTMLElement[] {
    if (s.rank === 'city') return [h('h3', {}, t('crown.title')),
      h('ul', { class: 'goal' }, ...kingdomGoal(s).map((g) => h('li', { 'data-goal': g.id, class: g.done ? 'done' : '' }, (g.done ? '✓ ' : '· ') + t(`crown.${g.id}`, { n: g.n ?? 0, of: g.of ?? 0 })))),
      h('p', { class: 'note' }, t('crown.help'))];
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
      ...(s.flags.mayor_josse ? [h('p', { class: 'note', 'data-mayor': 'josse' }, t('mayor.josse'))] : []),
      h('div', { class: 'rates' }, ...TAX_RATES.map((r) => h('button', {
        class: 'btn ghost', 'data-tax': r, 'aria-pressed': String(r === now), disabled: !!s.flags.mayor_josse,
        onclick: async () => {
          if (r === 'high' && now !== 'high' && !(await councilAllows(ctx, 'tax'))) return;
          ctx.getState().taxRate = r; ctx.onStateChanged(); render(ctx.getState());
        },
      }, h('span', { class: 'name' }, t(`tax.${r}`)), h('span', { class: 'sub' }, t('tax.rate', { gold: BOURG_TAX[r].gold, mood: signed(BOURG_TAX[r].mood) }))))),
      h('p', { class: 'note' }, t('tax.help', { gold: BOURG_TAX[now].gold * taxPayers(s), n: taxPayers(s) }))];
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
    const clear = landDeal(s, 'clear'), buy = landDeal(s, 'buy');
    return [...out, h('div', { class: 'actions' },
      btn(t('land.clear', { n: clear.tiles, wood: clear.wood, tools: clear.tools }), 'clear', () => clearCommons(s), 'land.ok.clear'),
      btn(t('land.buy', { n: buy.tiles, gold: buy.gold }), 'buy', () => ctx.withRng((rng) => buyLand(s, rng)), 'land.ok.buy')),
      h('p', { class: 'note' }, t('land.help'))];
  }

  /** The crier: écus spent for a family found in the towns around (from the rank of village). */
  function crierSection(s: GameState): HTMLElement[] {
    if (!atLeast(s.rank, 'village')) return [];
    const left = crierWait(s), coming = s.events.scheduled.some((e) => e.id === 'crier_family');
    const label = t('crier.call', { gold: crierPrice(s) });
    const call = () => {
      const r = callCrier(ctx.getState());
      ctx.toast(r.ok ? t('crier.ok') : t(`favour.reason.${r.reason}`, { n: crierWait(ctx.getState()), beds: CRIER.minBeds }));
      ctx.onStateChanged();
      render(ctx.getState());
    };
    return [h('h3', {}, t('crier.title')),
      h('div', { class: 'actions' }, h('button', { class: 'btn ghost', 'data-crier': '', 'aria-disabled': String(left > 0 || coming), onclick: call }, left ? t('dip.wait', { label, n: left }) : label)),
      h('p', { class: 'note' }, coming ? t('crier.coming') : t('crier.help', { beds: CRIER.minBeds }))];
  }

  /** The faubourg (from the rank of bourg): bought, it grows along the royal road and gives a plot of land; a second one, dearer, once it is full. */
  function faubourgSection(s: GameState): HTMLElement[] {
    if (!atLeast(s.rank, 'bourg')) return [];
    const f = s.faubourg, price = faubourgPrice(s), second = f?.n ? '.2' : '';
    const title = h('h3', {}, t('faubourg.title' + second));
    const state = f ? [
      h('p', { class: 'note', 'data-faubourg': String(f.houses) }, f.houses >= FAUBOURG.houses ? t('faubourg.full' + second, { n: f.houseIds.length }) : t((faubourgNext(s) ? 'faubourg.growing' : 'faubourg.growing.soon') + second, { n: f.houses, total: FAUBOURG.houses, days: faubourgNext(s) })),
      h('p', { class: 'note' }, t('faubourg.plot' + second))] : [];
    if (f && (price === undefined || f.houses < FAUBOURG.houses)) return [title, ...state];
    const found = () => {
      const r = foundFaubourg(ctx.getState());
      ctx.toast(r.ok ? t('faubourg.ok') : t(`favour.reason.${r.reason}`, { n: 0, beds: 0 }));
      ctx.onStateChanged();
      render(ctx.getState());
    };
    return [title, ...state,
      h('div', { class: 'actions' }, h('button', { class: 'btn ghost', 'data-faubourg': '', onclick: found }, t(f ? 'faubourg.found.2' : 'faubourg.found', { gold: price! }))),
      h('p', { class: 'note' }, t(f ? 'faubourg.help.2' : 'faubourg.help', { n: FAUBOURG.houses, family: FAUBOURG.family }))];
  }

  // what the page shows: redrawn only when it changes
  const sig = (s: GameState, f: ReturnType<typeof figures>) => JSON.stringify([view, f, activeLegacy(s), s.rents, s.voices, s.flags.council_votes, s.flags.mayor_josse, s.territoryRev, s.buildings.find((b) => b.type === 'relay'), !!s.flags.council, landWait(s, 'clear'), landWait(s, 'buy'), Math.floor(s.res.gold), s.taxRate, s.rank === 'bourg' && cityGoal(s), s.rank === 'city' && kingdomGoal(s), s.crier, crierWait(s), s.events.scheduled.length, s.faubourg?.houses, s.faubourg?.n, faubourgNext(s),
    view === 'village:lineage' && [s.arms, s.house, s.lineage, lineageChildren(s).map((v) => [v.id, ageYears(v.birthDay, dayOf(s.tick))])]]);

  /** Out of the hanse (M5), after a confirmation. */
  async function leave() {
    if (!(await ctx.confirm(t('hanse.leave.confirm', { merchant: byRole(ctx.getState(), 'merchant')?.name ?? 'Lambert' }), t('hanse.leave'), true))) return;
    if (leaveHanse(ctx.getState()).ok) ctx.toast(t('hanse.left'));
    ctx.onStateChanged();
    render(ctx.getState());
  }

  /** What the story's choices bring or cost each season (M6): the banal mill, the pensions, a lieutenant's pay... */
  function rentSection(s: GameState): HTMLElement[] {
    const rents = Object.entries(s.rents ?? {}).filter(([, r]) => !r.of || byRole(s, r.of));
    if (!rents.length) return [];
    const names = { ambitious: byRole(s, 'ambitious')?.name ?? '', merchant: byRole(s, 'merchant')?.name ?? '' };
    const signed = (n: number) => (n >= 0 ? `+${n}` : `−${-n}`);
    return [h('h3', {}, t('rent.title')),
      h('ul', { class: 'legacy', 'data-rents': '' }, ...rents.map(([id, r]) => h('li', { 'data-rent': id }, `${t(`rent.${id}`, names)} : `, h('strong', {}, t('rent.each', { gold: signed(r.gold) })),
        ...(id === 'hanse' ? [' ', h('button', { class: 'btn ghost small', 'data-leave-hanse': '', onclick: leave }, t('hanse.leave'))] : [])))),
      h('p', { class: 'note' }, t('rent.total', { gold: signed(rentTotal(s)) }))];
  }

  /** The council's tab: the burghers' tax is theirs to vote, once the charter has given them a council. */
  function councilSection(s: GameState): HTMLElement[] {
    return [...voiceSection(s), ...(hasCouncil(s)
      ? [h('p', { class: 'note' }, t('council.yes')), ...voteSection(s), ...taxSection(s)]
      : [h('p', { class: 'note', 'data-council': 'none' }, t('council.no'))])];
  }

  /** The three voices of the bourg (M4): a gauge each, what they bring when high or low. */
  function voiceSection(s: GameState): HTMLElement[] {
    return [h('h3', {}, t('voice.title')),
      h('ul', { class: 'voices' }, ...VOICES.map((v) => {
        const n = Math.round(voiceOf(s, v)), mood = voiceHigh(s, v) ? 'high' : voiceLow(s, v) ? 'low' : '';
        return h('li', { 'data-voice': v, 'data-mood': mood },
          h('span', { class: 'label' }, t(`voice.${v}`)),
          h('span', { class: 'gauge', role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(n), 'aria-label': t(`voice.${v}`) }, h('i', { style: `width:${n}%` })),
          h('span', { class: 'n' }, String(n)),
          ...(mood ? [h('span', { class: 'sub' }, t(`voice.${v}.${mood}`))] : []));
      })),
      h('p', { class: 'note' }, t('voice.help'))];
  }

  /** What goes to the council's vote, and the mayor. */
  function voteSection(s: GameState): HTMLElement[] {
    const lines: HTMLElement[] = [];
    if (s.flags.council_votes || s.flags.council_tax_vote) lines.push(h('p', { class: 'note', 'data-vote': '' }, t(s.flags.council_votes ? 'vote.all' : 'vote.tax', { n: voteThreshold(s) })));
    if (s.flags.mayor_chief) lines.push(h('p', { class: 'note' }, t('mayor.chief')));
    return lines.length ? [h('h3', {}, t('vote.title')), ...lines] : [];
  }

  /** The domain's tab: the land, and what is still missing for the next rank. */
  /** The royal road: how far it is, its old relay, what can stand along it. */
  function roadSection(s: GameState): HTMLElement[] {
    const gap = roadGap(s), relay = s.buildings.find((b) => b.type === 'relay');
    const relayState = !relay ? '' : relay.ruined ? (relayReached(s) ? t('road.relay.reached') : t('road.relay.ruin')) : relay.built ? t('road.relay.inn', { gold: ROAD.innGold }) : t('road.relay.site');
    return [h('h3', {}, t('road.title')), h('p', { class: 'note', 'data-road': String(gap) }, gap > 0 ? t('road.far', { n: gap }) : t('road.reached')),
      ...(relayState ? [h('p', { class: 'note' }, relayState)] : []), h('p', { class: 'note' }, t('road.help'))];
  }

  function domainSection(s: GameState): HTMLElement[] {
    const next = s.rank === 'village' ? [h('h3', {}, t('goal.bourg.title')), h('p', { class: 'note' }, t('dip.bourg.goal', { n: s.neighbors.filter((x) => x.absorbed).length, total: s.neighbors.length }))] : [];
    return [...goalSection(s), ...next, ...territory(s), ...crierSection(s), ...faubourgSection(s), ...roadSection(s)];
  }

  /** The living children of the chief. */
  const lineageChildren = (s: GameState) => { const c = chief(s); return c ? childrenOf(s, c.id) : []; };

  /** The lineage: the arms, the house, each chief with their years and epithet, the chief's living children. */
  function lineageSection(s: GameState): HTMLElement[] {
    const arms = s.arms ?? seedArms(s.seed), d = dayOf(s.tick);
    const reigns = [...(s.lineage ?? [])].reverse();
    const kids = lineageChildren(s);
    return [
      h('div', { class: 'lineage-head' }, armsSvg(arms, { size: 88, rank: s.rank }),
        h('div', {}, h('h3', {}, t('arms.houseOf', { house: s.house ?? s.hamletName })), ...(arms.motto ? [h('p', { class: 'motto' }, `« ${arms.motto} »`)] : []))),
      h('h3', {}, t('lineage.reigns')),
      h('ul', { class: 'lineage', 'data-lineage': '' }, ...reigns.map((r) => h('li', { 'data-reign': String(r.id) },
        armsSvg(arms, { size: 28, cadet: r.cadet }),
        h('div', {},
          h('strong', {}, r.name), r.epithet ? ` ${t(`lineage.epithet.${r.epithet}.${r.sex}`)}` : '',
          h('span', { class: 'sub' }, ' — ', r.to === undefined ? t('lineage.since', { from: yearOf(r.from) }) : t('lineage.years', { from: yearOf(r.from), to: yearOf(r.to) }),
            ...(r.regent ? [', ', t('lineage.regent')] : []), ...(r.cadet ? [', ', t('lineage.cadet')] : [])),
          ...(r.allies?.length ? [h('div', { class: 'allies' }, t('lineage.allies'), ...r.allies.flatMap((a) => [' ', armsSvg(a.arms, { size: 22 }), ` ${a.house}`]))] : []))))),
      h('h3', {}, t('lineage.children')),
      kids.length ? h('ul', { class: 'legacy' }, ...kids.map((v) => h('li', {}, t('lineage.child', { name: v.name, age: ageYears(v.birthDay, d) })))) : h('p', { class: 'note' }, t('lineage.noChildren')),
    ];
  }

  function render(s: GameState) {
    const f = figures(s);
    const head = (...cols: string[]) => h('tr', {}, ...cols.map((c) => h('th', { scope: 'col' }, c)));
    signature = sig(s, f);
    if (view === 'village:land') return body.replaceChildren(...domainSection(s));
    if (view === 'village:council') return body.replaceChildren(...councilSection(s));
    if (view === 'village:lineage') return body.replaceChildren(...lineageSection(s));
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
      h('h3', {}, t('info.population')),
      h('dl', { class: 'stats' }, ...f.people.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
      ...rentSection(s),
      // the lasting marks of the story (a bell, a relic, a school, a reputation...)
      ...(activeLegacy(s).length ? [h('h3', {}, t('legacy.title')), h('ul', { class: 'legacy' }, ...activeLegacy(s).map((l) => h('li', { 'data-legacy': l }, t(`legacy.${l}`))))] : []),
    );
  }

  /** The page's tabs: the figures, the domain, and from the rank of bourg the council. */
  const open = (tab: VillageTab) => () => { view = tab; render(ctx.getState()); ctx.panel.open(tab, t('ui.village'), body); };
  return {
    tabs: [
      { id: 'village', label: t('tab.figures'), open: open('village') },
      { id: 'village:land', label: t('tab.domain'), open: open('village:land') },
      { id: 'village:council', label: t('tab.council'), open: open('village:council'), shown: () => atLeast(ctx.getState().rank, 'bourg') },
    ],
    lineageTab: { id: 'village:lineage', label: t('tab.lineage'), open: open('village:lineage') },
    open: open('village'),
    update(s: GameState) { if (ctx.panel.current() === view && !ctx.panel.busy() && sig(s, figures(s)) !== signature) render(s); },
  };
}
