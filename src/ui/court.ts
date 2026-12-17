// The court of kings (Axel, 17/12): the friends' kings, their letters and contracts (from the village), the league
// (from the bourg), the council (as king). Three tabs of the Diplomacy page.
import { t } from '../i18n/t';
import { enterCourt, syncCourt } from '../net/court';
import {
  ambassador, ambassadorCandidates, canCouncil, cheat, canLeague, canLetters, CATEGORIES, defaultOrders, engage, envoyKind, leaveCourt, queue, recallAmbassador, sendAmbassador, sendMail,
  sendWard, setOrders, soldiersHere, take, wards, type CourtKing, type CourtMail, type CourtProposal, type CourtView, type Goods, type MailKind, type Order, type Orders,
} from '../sim/court';
import { ageYears, dayOf } from '../sim/calendar';
import { RESOURCES, type GameState, type Resource } from '../sim/types';
import type { UiContext } from './context';
import { h } from './dom';
import { armsBadge } from './courtArms';
import { courtParams } from './courtText';

const GOODS = RESOURCES.filter((r) => r !== 'gold');
const MAIL_KINDS: MailKind[] = ['letter', 'gift', 'loan', 'contract', 'alliance', 'help', 'pupil'];
/** what the council may decide (docs/2026-12-17-conception-cour-des-rois.md), by category */
export const PROPOSALS: Record<string, { cat: (typeof CATEGORIES)[number]; target?: boolean; work?: boolean; amount?: boolean }> = {
  tolls: { cat: 'commerce' }, fair: { cat: 'commerce' }, coin: { cat: 'commerce' },
  work: { cat: 'works', work: true },
  truce: { cat: 'war' }, crusade: { cat: 'war' }, war: { cat: 'war', target: true }, arbitrate: { cat: 'war', target: true, amount: true }, embargo: { cat: 'war', target: true },
  granary: { cat: 'aid' }, relief: { cat: 'aid', target: true }, knowledge: { cat: 'aid' },
  marriage: { cat: 'dynasty', target: true }, tourney: { cat: 'dynasty' }, concile: { cat: 'dynasty', target: true }, president: { cat: 'dynasty', target: true },
};
export const WORKS = ['cathedral', 'university', 'lighthouse', 'road'];
/** A refusal of the server, in words (a code this version does not know is shown as it is). */
export const courtError = (code: string) => { const k = `court.error.${code}`, s = t(k); return s === k ? t('court.error.other', { code }) : s; };

const num = (el: HTMLInputElement) => Math.max(0, Math.floor(Number(el.value) || 0));
const select = (label: string, options: [string, string][], value?: string) => {
  const el = h('select', { 'aria-label': label }, ...options.map(([v, text]) => { const o = h('option', { value: v }, text); if (v === value) o.selected = true; return o; }));
  return el;
};
const goodsOptions = (): [string, string][] => GOODS.map((r) => [r, t(`res.${r}`)]);
const field = (label: string, el: HTMLElement) => h('label', { class: 'field' }, h('span', {}, label), el);
const numInput = (label: string, value = 0, max = 10000) => h('input', { type: 'number', min: 0, max, value, 'aria-label': label, inputmode: 'numeric' });
const goodsLine = (g: Goods, gold = 0) => [...Object.entries(g).filter(([, n]) => n).map(([r, n]) => `${n} ${t(`res.${r}`)}`), ...(gold ? [`${gold} ${t('res.gold')}`] : [])].join(', ');

export function mountCourt(ctx: UiContext) {
  const body = { court: h('div', { class: 'dip court' }), council: h('div', { class: 'dip court' }), league: h('div', { class: 'dip court' }) };
  const sigs: Record<string, string> = {};
  let writingTo: string | null = null;
  let busy = false;

  const kingOf = (v: CourtView, pid: string | null | undefined) => v.kings.find((k) => k.pid === pid);
  const kingName = (v: CourtView, pid: string | null | undefined) => { const k = kingOf(v, pid); return k ? t('court.king.short', { name: k.name, house: k.house }) : t('court.king.gone'); };

  /** After an action: the outbox leaves now, the court comes back, the page redraws. */
  const flush = async (okKey?: string) => {
    const s = ctx.getState();
    ctx.onStateChanged();
    busy = true;
    rerender();
    const r = await syncCourt(s);
    busy = false;
    for (const e of r.refusals) ctx.toast(courtError(e));
    if (!r.online) ctx.toast(t('court.offline'));
    else if (okKey && !r.refusals.length) ctx.toast(t(okKey));
    ctx.saveNow();
    ctx.onStateChanged();
    rerender();
  };
  const act = (bodyOf: Record<string, unknown>, okKey?: string, refund?: Goods) => { if (queue(ctx.getState(), bodyOf, refund)) void flush(okKey); };
  const btn = (label: string, onclick: () => void, cls = 'btn ghost', extra: Record<string, string> = {}) => h('button', { class: cls, onclick, ...extra }, label);

  // ---- the court: join, the kings, the letters

  function joinView(s: GameState): (HTMLElement | string)[] {
    const code = h('input', { type: 'text', maxlength: 7, 'aria-label': t('court.code'), placeholder: 'ABC234', autocomplete: 'off', 'data-court-code': '' });
    const go = async (c?: string) => {
      busy = true; rerender();
      const r = await enterCourt(ctx.getState(), c);
      busy = false;
      ctx.toast(r.ok ? t(c ? 'court.ok.joined' : 'court.ok.created') : courtError(r.error ?? 'other'));
      if (r.ok) ctx.saveNow();
      ctx.onStateChanged();
      // the tabs of the league and the council appear: the page opens again
      open('court')();
    };
    return [h('section', { class: 'card' },
      h('h3', {}, t('court.title')),
      h('p', { class: 'note' }, t('court.intro')),
      ctx.slot === null ? h('p', { class: 'note' }, t('court.noSave')) : h('div', { class: 'actions' },
        btn(t('court.create'), () => void go(), 'btn', { 'data-court-create': '' })),
      ctx.slot === null ? '' : h('div', { class: 'trade' }, code, btn(t('court.join'), () => { if (cheat(ctx.getState(), code.value)) { code.value = ''; ctx.toast(t('court.cheat')); ctx.onStateChanged(); } else if (/^[A-Z2-9]{6}$/i.test(code.value.trim())) void go(code.value); else ctx.toast(t('court.error.bad_code')); }, 'btn ghost', { 'data-court-join': '' })))];
  }

  function kingCard(s: GameState, v: CourtView, k: CourtKing): HTMLElement {
    const me = k.pid === s.court!.pid;
    const amb = k.ambassador ? t('court.king.ambassador', { name: k.ambassador.name, role: t(`court.role.${k.ambassador.role}`) }) : t('court.king.noAmbassador');
    const allied = (v.alliances ?? []).find(([a, b]) => (a === k.pid || b === k.pid) && (a === s.court!.pid || b === s.court!.pid));
    return h('section', { class: 'card king', 'data-king': k.pid },
      h('h3', {}, armsBadge(k.arms, 28, k.rank), t('court.king.title', { name: k.name, epithet: k.epithet ? ` ${t(`lineage.epithet.${k.epithet}.${k.sex}`)}` : '' }),
        me ? h('span', { class: 'tag' }, t('court.you')) : '', allied ? h('span', { class: 'tag' }, t(`court.alliance.${allied[2]}`)) : ''),
      h('p', { class: 'note' }, t('court.king.line', { house: k.house, place: t(k.rank === 'hamlet' ? 'ui.place' : `ui.place.${k.rank}`, { name: k.realm }) })),
      h('dl', {},
        h('dt', {}, t('court.king.pop')), h('dd', {}, String(k.pop)),
        h('dt', {}, t('court.king.prestige')), h('dd', {}, String(k.prestige)),
        h('dt', {}, t('court.king.envoy')), h('dd', {}, amb)),
      me || !canLetters(s) ? '' : h('div', { class: 'actions' }, btn(t('court.write'), () => { writingTo = writingTo === k.pid ? null : k.pid; rerender(); }, 'btn ghost', { 'data-write': k.pid })),
      writingTo === k.pid ? composer(s, k) : '');
  }

  function composer(s: GameState, k: CourtKing): HTMLElement {
    const kind = select(t('court.mail.kind'), MAIL_KINDS.map((m) => [m, t(`court.mail.${m}`)]), 'letter');
    const box = h('div', { class: 'composer', 'data-composer': '' });
    const draw = () => {
      const m = kind.value as MailKind;
      const text = h('textarea', { maxlength: 500, rows: 3, 'aria-label': t('court.mail.text'), placeholder: t('court.mail.text') });
      const good = select(t('court.goods'), goodsOptions(), 'food'), qty = numInput(t('court.qty'), 20), gold = numInput(t('res.gold'), 0, 100000);
      const weeks = numInput(t('court.loan.weeks'), 2, 52), rate = numInput(t('court.loan.rate'), 10, 100);
      const seasons = numInput(t('court.contract.seasons'), 4, 40), price = numInput(t('court.contract.price'), 50, 100000);
      const child = select(t('court.pupil.child'), wards(s).map((c) => [String(c.id), c.name]));
      const fields: HTMLElement[] = [];
      if (m === 'gift' || m === 'help') fields.push(field(t('court.goods'), good), field(t('court.qty'), qty), field(t('res.gold'), gold));
      if (m === 'loan') fields.push(field(t('res.gold'), gold), field(t('court.loan.weeks'), weeks), field(t('court.loan.rate'), rate));
      if (m === 'contract') fields.push(field(t('court.goods'), good), field(t('court.contract.qty'), qty), field(t('court.contract.seasons'), seasons), field(t('court.contract.price'), price));
      if (m === 'pupil') fields.push(wards(s).length ? field(t('court.pupil.child'), child) : h('p', { class: 'note' }, t('court.pupil.none')));
      const send = () => {
        const st = ctx.getState();
        if (cheat(st, text.value)) { text.value = ''; ctx.toast(t('court.cheat')); ctx.onStateChanged(); return; }
        let ok: boolean;
        // help: what we ask for (nothing leaves); gift: what we give
        if (m === 'pupil') ok = !!child.value && sendWard(st, k.pid, Number(child.value));
        else if (m === 'gift') ok = sendMail(st, k.pid, m, { text: text.value, goods: num(qty) ? { [good.value]: num(qty) } : {}, gold: num(gold) });
        else if (m === 'loan') ok = num(gold) > 0 && sendMail(st, k.pid, m, { text: text.value, gold: num(gold), terms: { weeks: num(weeks), rate: num(rate) } });
        else if (m === 'contract') ok = sendMail(st, k.pid, m, { text: text.value, terms: { good: good.value, qty: num(qty), seasons: num(seasons), price: num(price) } });
        else if (m === 'help') ok = sendMail(st, k.pid, m, { text: text.value, terms: { good: good.value, qty: num(qty), gold: num(gold) } });
        else ok = sendMail(st, k.pid, m, { text: text.value });
        if (!ok) return ctx.toast(t('court.error.stock'));
        writingTo = null;
        void flush('court.ok.sent');
      };
      box.replaceChildren(field(t('court.mail.kind'), kind), h('p', { class: 'note' }, t(`court.mail.${m}.help`)), ...fields, text,
        h('div', { class: 'actions' }, btn(t('court.send'), send, 'btn', { 'data-send': '' })));
    };
    kind.addEventListener('change', draw);
    draw();
    return box;
  }

  function mailLine(s: GameState, v: CourtView, m: CourtMail): HTMLElement {
    const mine = m.from === s.court!.pid;
    const who = kingName(v, mine ? m.to : m.from);
    const terms = m.terms ?? {};
    const what = m.kind === 'contract' ? t('court.mail.contract.line', { qty: Number(terms.qty), good: t(`res.${terms.good}`), seasons: Number(terms.seasons), price: Number(terms.price) })
      : m.kind === 'loan' ? t('court.mail.loan.line', { gold: m.gold, weeks: Number(terms.weeks), rate: Number(terms.rate) })
      : m.kind === 'help' ? t('court.mail.help.line', { what: goodsLine(terms.good ? { [String(terms.good)]: Number(terms.qty) } : {}, Number(terms.gold) || 0) || '—' })
      : m.kind === 'pupil' ? t('court.mail.pupil.line', { name: String((terms.child as { name?: string } | undefined)?.name ?? '') })
      : goodsLine(m.goods ?? {}, m.gold);
    const answerable = !mine && m.state === 'sent' && ['loan', 'contract', 'alliance', 'pupil'].includes(m.kind);
    const answer = (yes: boolean) => act({ action: 'answer', mail: m.id, yes }, yes ? 'court.ok.accepted' : 'court.ok.refused');
    return h('li', { class: `mail ${mine ? 'out' : 'in'}`, 'data-mail': m.id },
      h('p', {}, h('strong', {}, t(mine ? 'court.mail.to' : 'court.mail.from', { who })), ' · ', t(`court.mail.${m.kind}`), what ? ` : ${what}` : '',
        m.state !== 'sent' ? h('span', { class: 'tag' }, t(`court.mail.state.${m.state}`)) : ''),
      m.text ? h('blockquote', {}, m.text) : '',
      answerable ? h('div', { class: 'actions' }, btn(t('court.accept'), () => answer(true), 'btn', { 'data-accept': m.id }), btn(t('court.refuse'), () => answer(false))) : '');
  }

  function renderCourt(s: GameState): (HTMLElement | string)[] {
    if (!canLetters(s)) return [h('section', { class: 'card' }, h('h3', {}, t('court.title')), h('p', { class: 'note' }, t('court.closed')))];
    if (!s.court) return joinView(s);
    const v = s.court.view;
    const head = h('section', { class: 'card' },
      h('h3', {}, t('court.title')),
      h('p', {}, t('court.code.give'), ' ', h('strong', { 'data-court-shown': '' }, s.court.code)),
      h('p', { class: 'note' }, busy ? t('court.syncing') : s.court.outbox.length ? t('court.waiting', { n: s.court.outbox.length }) : t('court.synced')),
      h('div', { class: 'actions' },
        btn(t('court.refresh'), () => void flush(), 'btn ghost', { 'data-refresh': '' }),
        btn(t('court.leave'), async () => { if (await ctx.confirm(t('court.leave.confirm'), t('court.leave'), true)) { act({ action: 'leave' }); leaveCourt(ctx.getState()); ctx.saveNow(); ctx.onStateChanged(); rerender(); } }, 'btn danger')));
    if (!v) return [head];
    const mail = [...(v.mail ?? [])].sort((a, b) => b.at - a.at).slice(0, 30);
    const contracts = (v.contracts ?? []).filter((c) => c.active);
    const loans = (v.loans ?? []).filter((l) => l.state !== 'paid');
    return [head,
      ...v.kings.map((k) => kingCard(s, v, k)),
      h('section', { class: 'card' }, h('h3', {}, t('court.mailbox')),
        mail.length ? h('ul', { class: 'mails' }, ...mail.map((m) => mailLine(s, v, m))) : h('p', { class: 'note' }, t('court.mailbox.empty'))),
      contracts.length || loans.length ? h('section', { class: 'card' }, h('h3', {}, t('court.deals')),
        h('ul', {},
          ...contracts.map((c) => h('li', {}, t('court.contract.active', { from: kingName(v, c.from), to: kingName(v, c.to), qty: c.qty, good: t(`res.${c.good}`), left: c.left }))),
          ...loans.map((l) => h('li', {}, t(`court.loan.${l.state}`, { from: kingName(v, l.from), to: kingName(v, l.to), owed: l.owed, week: l.due }))))) : ''];
  }

  // ---- the council

  function ordersForm(s: GameState, v: CourtView): HTMLElement {
    const o: Orders = { ...defaultOrders(), ...(s.court!.orders ?? {}) };
    const cats = CATEGORIES.map((c) => [c, select(t(`court.cat.${c}`), (['yes', 'no', 'free'] as Order[]).map((x) => [x, t(`court.order.${x}`)]), o[c])] as const);
    const follow = select(t('court.orders.follow'), [['', t('court.orders.nobody')], ...v.kings.filter((k) => k.pid !== s.court!.pid).map((k) => [k.pid, kingName(v, k.pid)] as [string, string])], o.follow ?? '');
    const maxS = numInput(t('court.orders.maxSoldiers'), o.maxSoldiers, 500), maxG = numInput(t('court.orders.maxGold'), o.maxGold, 100000);
    const read = (): Orders => ({ ...Object.fromEntries(cats.map(([c, el]) => [c, el.value])) as Record<(typeof CATEGORIES)[number], Order>, follow: follow.value || null, maxSoldiers: num(maxS), maxGold: num(maxG) });
    const amb = ambassador(s);
    const who = select(t('court.envoy.choose'), ambassadorCandidates(s).map((x) => [String(x.id), `${x.name} (${t(`court.role.${envoyKind(x)}`)})`]));
    return h('section', { class: 'card', 'data-envoy': '' },
      h('h3', {}, t('court.envoy')),
      h('p', { class: 'note' }, amb ? t('court.envoy.is', { name: amb.name, role: t(`court.role.${envoyKind(amb)}`) }) : t('court.envoy.none')),
      amb ? h('p', { class: 'note' }, t(`court.envoy.bonus.${envoyKind(amb)}`)) : '',
      h('div', { class: 'trade' }, who,
        btn(t(amb ? 'court.envoy.replace' : 'court.envoy.send'), () => { if (who.value && sendAmbassador(ctx.getState(), Number(who.value), read())) void flush('court.ok.envoy'); }, 'btn', { 'data-envoy-send': '' }),
        amb ? btn(t('court.envoy.recall'), () => { if (recallAmbassador(ctx.getState())) void flush('court.ok.recalled'); }) : ''),
      h('h4', {}, t('court.orders')),
      h('p', { class: 'note' }, t('court.orders.help')),
      ...cats.map(([c, el]) => field(t(`court.cat.${c}`), el)), field(t('court.orders.follow'), follow), field(t('court.orders.maxSoldiers'), maxS), field(t('court.orders.maxGold'), maxG),
      h('div', { class: 'actions' }, btn(t('court.orders.save'), () => { setOrders(ctx.getState(), read()); void flush('court.ok.orders'); }, 'btn', { 'data-orders': '' })));
  }

  function proposalCard(s: GameState, v: CourtView, p: CourtProposal): HTMLElement {
    const me = s.court!.pid;
    const mine = p.votes[me];
    const envoy = ambassador(s);
    const params = { target: p.target ? kingName(v, p.target) : '', work: p.params.work ? t(`court.work.${p.params.work}`) : '', gold: Number(p.params.gold ?? 0), motive: String(p.params.reason ?? '') };
    const parts: (HTMLElement | string)[] = [
      h('h4', {}, t(`court.p.${p.kind}`, params), h('span', { class: 'tag' }, t(`court.cat.${PROPOSALS[p.kind]?.cat ?? 'war'}`))),
      h('p', { class: 'note' }, t('court.p.by', { who: kingName(v, p.by) }), params.motive ? ` — « ${params.motive} »` : ''),
      h('p', { class: 'note' }, t(`court.p.${p.kind}.help`, params)),
    ];
    if (p.stage === 'vote') parts.push(
      // the king never votes himself (Axel, 17/12): he gives his envoy a mandate, or leaves it to his standing orders
      h('p', {}, envoy ? t('court.mandate', { name: envoy.name }) : t('court.mandate.noEnvoy')),
      h('div', { class: 'actions' },
        btn(t('court.vote.yes'), () => act({ action: 'vote', proposal: p.id, yes: true }, 'court.ok.voted'), mine === 'yes' ? 'btn' : 'btn ghost', { 'data-vote-yes': p.id, 'aria-pressed': String(mine === 'yes') }),
        btn(t('court.vote.no'), () => act({ action: 'vote', proposal: p.id, yes: false }, 'court.ok.voted'), mine === 'no' ? 'btn' : 'btn ghost', { 'data-vote-no': p.id, 'aria-pressed': String(mine === 'no') }),
        btn(t('court.vote.orders'), () => act({ action: 'vote', proposal: p.id, yes: null }, 'court.ok.voted'), mine ? 'btn ghost' : 'btn', { 'data-vote-orders': p.id, 'aria-pressed': String(!mine) })),
      h('p', { class: 'note' }, t('court.mandate.secret')));
    else if (p.kind === 'crusade' || p.kind === 'war') {
      const n = numInput(t('court.engage.n'), Math.min(5, soldiersHere(s).length), 500);
      const total = Object.values(p.engaged).reduce((a, b) => a + b, 0);
      parts.push(h('p', {}, t('court.engaged', { n: p.engaged[me] ?? 0, total, here: soldiersHere(s).length })),
        h('div', { class: 'trade' }, n, btn(t('court.engage'), () => { if (engage(ctx.getState(), p.id, num(n))) void flush('court.ok.engaged'); else ctx.toast(t('court.error.soldiers')); }, 'btn', { 'data-engage': p.id })));
    } else if (p.kind === 'tourney') {
      const champ = select(t('court.champion'), ambassadorCandidates(s).map((x) => [String(x.id), `${x.name} (${t(`court.role.${envoyKind(x)}`)})`]));
      const current = p.champions[me];
      parts.push(h('p', {}, current ? t('court.champion.is', { name: current.name }) : t('court.champion.none')),
        h('div', { class: 'trade' }, champ, btn(t('court.champion.send'), () => {
          const x = ctx.getState().villagers.find((y) => String(y.id) === champ.value);
          if (x) act({ action: 'champion', proposal: p.id, name: x.name, role: envoyKind(x), age: ageYears(x.birthDay, dayOf(ctx.getState().tick)), traits: x.traits }, 'court.ok.champion');
        }, 'btn')));
    }
    return h('section', { class: 'card proposal', 'data-proposal': p.id }, ...parts);
  }

  function proposeForm(v: CourtView): HTMLElement {
    const me = ctx.getState().court!.pid;
    const kind = select(t('court.propose.kind'), Object.keys(PROPOSALS).map((k) => [k, t(`court.p.${k}.name`)]), 'tolls');
    const box = h('div', { class: 'composer', 'data-propose': '' });
    const draw = () => {
      const d = PROPOSALS[kind.value];
      const target = select(t('court.propose.target'), v.kings.filter((k) => k.pid !== me || ['concile', 'president'].includes(kind.value)).map((k) => [k.pid, kingName(v, k.pid)]));
      const work = select(t('court.propose.work'), WORKS.map((w) => [w, t(`court.work.${w}`)]));
      const gold = numInput(t('res.gold'), 100, 100000);
      const motive = h('input', { type: 'text', maxlength: 120, 'aria-label': t('court.propose.motive'), placeholder: t('court.propose.motive') });
      box.replaceChildren(field(t('court.propose.kind'), kind), h('p', { class: 'note' }, t(`court.p.${kind.value}.help`, { target: '…', work: '…', gold: '…', motive: '' })),
        d.target ? field(t('court.propose.target'), target) : '', d.work ? field(t('court.propose.work'), work) : '', d.amount ? field(t('res.gold'), gold) : '', d.amount ? motive : '',
        h('div', { class: 'actions' }, btn(t('court.propose'), () => act({ action: 'propose', kind: kind.value, target: d.target ? target.value : null,
          params: { ...(d.work ? { work: work.value } : {}), ...(d.amount ? { gold: Math.max(1, num(gold)), reason: motive.value } : {}) } }, 'court.ok.proposed'), 'btn', { 'data-propose-send': '' })));
    };
    kind.addEventListener('change', draw);
    draw();
    return h('section', { class: 'card' }, h('h3', {}, t('court.propose.title')), box);
  }

  function worksCard(v: CourtView): HTMLElement | string {
    const works = v.works ?? [];
    if (!works.length) return '';
    return h('section', { class: 'card' }, h('h3', {}, t('court.works')), ...works.map((w) => {
      const given = Object.values(w.given).reduce<Goods>((acc, g) => { for (const [r, n] of Object.entries(g)) acc[r as Resource] = (acc[r as Resource] ?? 0) + (n ?? 0); return acc; }, {});
      const left = Object.entries(w.needs).map(([r, n]) => `${t(`res.${r}`)} ${Math.min(n ?? 0, given[r as Resource] ?? 0)}/${n}`).join(' · ');
      const good = select(t('court.goods'), Object.keys(w.needs).map((r) => [r, t(`res.${r}`)])), qty = numInput(t('court.qty'), 20);
      return h('div', { class: 'work', 'data-work': w.id },
        h('h4', {}, t(`court.work.${w.kind}`), w.done ? h('span', { class: 'tag' }, t('court.work.done')) : ''),
        h('p', { class: 'note' }, t(`court.work.${w.kind}.help`)), h('p', {}, left),
        w.done ? '' : h('div', { class: 'trade' }, good, qty, btn(t('court.contribute'), () => {
          const g = { [good.value]: num(qty) } as Goods;
          if (!num(qty) || !take(ctx.getState(), g)) return ctx.toast(t('court.error.stock'));
          act({ action: 'contribute', work: w.id, goods: g }, 'court.ok.given', g);
        }, 'btn')));
    }));
  }

  function granaryCard(v: CourtView): HTMLElement | string {
    if (!v.granary) return '';
    const qty = numInput(t('court.qty'), 50);
    return h('section', { class: 'card', 'data-granary': '' }, h('h3', {}, t('court.granary')),
      h('p', {}, t('court.granary.holds', { n: v.granary.food })), h('p', { class: 'note' }, t('court.granary.help')),
      h('div', { class: 'trade' }, qty,
        btn(t('court.granary.put'), () => { const n = num(qty); if (!n || !take(ctx.getState(), { food: n })) return ctx.toast(t('court.error.stock')); act({ action: 'granary', put: n }, 'court.ok.given', { food: n }); }, 'btn'),
        btn(t('court.granary.take'), () => act({ action: 'granary', take: num(qty) }, 'court.ok.taken'))));
  }

  function fairCard(s: GameState, v: CourtView): HTMLElement | string {
    if (!v.fair || v.fair.until < v.week) return '';
    const me = s.court!.pid;
    const good = select(t('court.goods'), goodsOptions(), 'wood'), qty = numInput(t('court.qty'), 20), price = numInput(t('court.fair.price'), 30, 100000);
    return h('section', { class: 'card', 'data-fair': '' }, h('h3', {}, t('court.fair')), h('p', { class: 'note' }, t('court.fair.help')),
      h('ul', {}, ...v.fair.lots.map((l) => h('li', {}, t('court.fair.lot', { qty: l.qty, good: t(`res.${l.good}`), price: l.price, who: kingName(v, l.seller) }), ' ',
        l.seller === me ? btn(t('court.fair.cancel'), () => act({ action: 'fairCancel', lot: l.id }, 'court.ok.cancelled'))
          : btn(t('court.fair.buy'), () => { if (!take(ctx.getState(), { gold: l.price })) return ctx.toast(t('court.error.gold')); act({ action: 'fairBuy', lot: l.id }, 'court.ok.bought', { gold: l.price }); }, 'btn ghost', { 'data-buy': l.id })))),
      h('div', { class: 'trade' }, good, qty, price, btn(t('court.fair.post'), () => {
        const g = { [good.value]: num(qty) } as Goods;
        if (!num(qty) || !take(ctx.getState(), g)) return ctx.toast(t('court.error.stock'));
        act({ action: 'fairPost', good: good.value, qty: num(qty), price: num(price) }, 'court.ok.posted', g);
      }, 'btn')));
  }

  const resultLine = (v: CourtView, r: NonNullable<CourtView['results']>[number]) =>
    h('li', {}, t('court.result', { week: r.week, what: t(`court.p.${r.kind}`, { target: r.target ? kingName(v, r.target) : '', work: r.params.work ? t(`court.work.${r.params.work}`) : '', gold: Number(r.params.gold ?? 0), motive: '' }) }),
      ' — ', t(r.adopted ? 'court.adopted' : 'court.rejected'), r.detail?.text ? ` (${String(r.detail.text)})` : '');

  function renderCouncil(s: GameState): (HTMLElement | string)[] {
    if (!canCouncil(s) || !s.court?.view) return [h('section', { class: 'card' }, h('h3', {}, t('court.council')), h('p', { class: 'note' }, t(s.court ? 'court.council.closed' : 'court.council.noCourt')))];
    const v = s.court.view, f = v.flags ?? {};
    const hours = Math.max(0, Math.round((v.weekEnds - v.now) / 3600));
    const status = [
      (f.truceUntil ?? 0) >= v.week ? t('court.flag.truce', { week: f.truceUntil! }) : '',
      (f.tollsUntil ?? 0) >= v.week ? t('court.flag.tolls', { week: f.tollsUntil! }) : '',
      f.president ? t('court.flag.president', { who: kingName(v, f.president) }) : '',
      f.archbishop ? t('court.flag.archbishop', { who: kingName(v, f.archbishop) }) : '',
      ...Object.entries(f.embargo ?? {}).filter(([, w]) => w >= v.week).map(([pid]) => t('court.flag.embargo', { who: kingName(v, pid) })),
      ...(v.wars ?? []).map((w) => t('court.flag.war', { a: kingName(v, w.a), b: kingName(v, w.b) })),
    ].filter(Boolean);
    const props = (v.proposals ?? []).filter((p) => p.stage === 'gather' || p.week === v.week);
    return [
      h('section', { class: 'card', 'data-session': '' }, h('h3', {}, t('court.session', { week: v.week })),
        h('p', {}, hours >= 48 ? t('court.session.days', { n: Math.round(hours / 24) }) : t('court.session.hours', { n: hours })),
        h('p', { class: 'note' }, t('court.session.help')),
        status.length ? h('ul', {}, ...status.map((x) => h('li', {}, x))) : ''),
      ordersForm(s, v),
      ...(props.length ? props.map((p) => proposalCard(s, v, p)) : [h('p', { class: 'note' }, t('court.noProposal'))]),
      proposeForm(v),
      worksCard(v), granaryCard(v), fairCard(s, v),
      (v.results ?? []).length ? h('section', { class: 'card' }, h('h3', {}, t('court.results')), h('ul', {}, ...(v.results ?? []).slice(-10).reverse().map((r) => resultLine(v, r)))) : '',
      (v.log ?? []).length ? h('section', { class: 'card' }, h('h3', {}, t('court.log')), h('ul', { class: 'log' }, ...(v.log ?? []).slice(-15).reverse().map((l) => h('li', {}, t(`court.log.${l.key}`, courtParams(v, l.params ?? {})))))) : '',
    ];
  }

  // ---- the league

  function renderLeague(s: GameState): (HTMLElement | string)[] {
    if (!canLeague(s) || !s.court?.view) return [h('section', { class: 'card' }, h('h3', {}, t('court.league')), h('p', { class: 'note' }, t(s.court ? 'court.league.closed' : 'court.council.noCourt')))];
    const v = s.court.view, me = s.court.pid, l = v.league;
    if (!l) {
      const name = h('input', { type: 'text', maxlength: 40, 'aria-label': t('court.league.name'), placeholder: t('court.league.name') });
      const secret = h('input', { type: 'checkbox', 'aria-label': t('court.league.secret') });
      return [h('section', { class: 'card', 'data-league': '' }, h('h3', {}, t('court.league')), h('p', { class: 'note' }, t('court.league.intro')),
        field(t('court.league.name'), name), h('label', { class: 'check' }, secret, ' ', t('court.league.secret')),
        h('div', { class: 'actions' }, btn(t('court.league.create'), () => act({ action: 'league', op: 'create', name: name.value.trim() || t('court.league.defaultName'), secret: secret.checked }, 'court.ok.league'), 'btn', { 'data-league-create': '' })))];
    }
    const member = l.members.includes(me), asked = (l.pending ?? []).includes(me);
    return [h('section', { class: 'card', 'data-league': '' },
      h('h3', {}, l.name, l.secret ? h('span', { class: 'tag' }, t('court.league.secretTag')) : ''),
      h('p', { class: 'note' }, t('court.league.benefits')),
      h('p', {}, t('court.league.members', { list: l.members.map((p) => kingName(v, p)).join(', ') })),
      member && (l.pending ?? []).length ? h('ul', {}, ...(l.pending ?? []).map((p) => h('li', {}, kingName(v, p), ' ', btn(t('court.accept'), () => act({ action: 'league', op: 'accept', member: p }, 'court.ok.accepted'))))) : '',
      h('div', { class: 'actions' },
        member ? btn(t('court.league.leave'), () => act({ action: 'league', op: 'leave' }, 'court.ok.left'), 'btn danger')
          : asked ? h('p', { class: 'note' }, t('court.league.asked')) : btn(t('court.league.join'), () => act({ action: 'league', op: 'join' }, 'court.ok.asked'), 'btn')))];
  }

  // ---- drawing

  const renders = { court: renderCourt, council: renderCouncil, league: renderLeague };
  const sig = (s: GameState) => JSON.stringify([s.rank, s.court?.view, s.court?.outbox.length, s.court?.orders, busy, writingTo, ambassador(s)?.id, wards(s).length, soldiersHere(s).length]);
  function draw(id: keyof typeof renders) {
    const s = ctx.getState();
    body[id].replaceChildren(...renders[id](s));
    sigs[id] = sig(s);
  }
  function rerender() { const id = ctx.panel.current(); if (id && id in renders) draw(id as keyof typeof renders); }
  const open = (id: keyof typeof renders) => () => {
    draw(id);
    ctx.panel.open(id, t('ui.diplomacy'), body[id]);
    if (ctx.getState().court && !busy) void flush();
  };
  return {
    tabs: [
      { id: 'court', label: t('tab.court'), open: open('court'), shown: () => canLetters(ctx.getState()) || !!ctx.getState().court },
      { id: 'league', label: t('tab.league'), open: open('league'), shown: () => canLeague(ctx.getState()) && !!ctx.getState().court },
      { id: 'council', label: t('tab.council'), open: open('council'), shown: () => canCouncil(ctx.getState()) && !!ctx.getState().court },
    ],
    update(s: GameState) {
      const id = ctx.panel.current();
      if (id && id in renders && !ctx.panel.busy() && sig(s) !== sigs[id]) draw(id as keyof typeof renders);
    },
  };
}
