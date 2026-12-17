// The court of kings (Axel, 17/12): friends' games linked through a small server (public/api/cour.php).
// Pure: what leaves the game (goods, men) is taken here and queued in the outbox; what the server sends back (effects)
// is applied here, in this game's own time (its seasons). The network lives in src/net/court.ts.
import { ageYears, dayOf, DAYS_PER_SEASON } from './calendar';
import { addEntry } from './chronicle';
import { ADULT_AGE } from './jobs';
import { chief } from './people';
import { addAlliance } from './lineage';
import { cleanArms } from '../content/arms';
import { atLeast, RESOURCES, type GameState, type Rank, type Resource, type Role, type Trait, type Villager } from './types';

export type Goods = Partial<Record<Resource, number>>;
export type Category = 'commerce' | 'works' | 'war' | 'aid' | 'dynasty';
export const CATEGORIES: Category[] = ['commerce', 'works', 'war', 'aid', 'dynasty'];
export type Order = 'yes' | 'no' | 'free';
export interface Orders { commerce: Order; works: Order; war: Order; aid: Order; dynasty: Order; follow: string | null; maxSoldiers: number; maxGold: number }
export const defaultOrders = (): Orders => ({ commerce: 'free', works: 'free', war: 'free', aid: 'free', dynasty: 'free', follow: null, maxSoldiers: 5, maxGold: 100 });

/** An action waiting to reach the server; what it took from the game comes back if the server refuses it. */
export interface CourtAction { aid: string; body: Record<string, unknown>; refund?: Goods; men?: number[] }
/** An effect sent by the server to this king (see docs/2026-12-17-conception-cour-des-rois.md). */
export interface CourtEffect { id: string; kind: string; [k: string]: unknown }

export interface CourtLink {
  code: string; pid: string; token: string;
  outbox: CourtAction[];
  /** effects already applied (the last ones), and those to acknowledge at the next sync */
  applied: string[]; ack: string[];
  /** the court as the server last showed it (null before the first sync) */
  view: CourtView | null;
  orders?: Orders;
}

/** The court as the server shows it to this king. */
export interface CourtKing { pid: string; house: string; name: string; sex: 'f' | 'm'; realm: string; rank: Rank; arms: unknown; pop: number; soldiers: number; prestige: number; seen: number; epithet: string | null; ambassador: { name: string; role: string; sex: 'f' | 'm' } | null; orders?: Orders }
export type MailKind = 'letter' | 'gift' | 'loan' | 'contract' | 'alliance' | 'help' | 'pupil';
export interface CourtMail { id: string; from: string; to: string; at: number; kind: MailKind; text: string; goods: Goods; gold: number; terms: Record<string, unknown>; state: 'sent' | 'accepted' | 'refused' }
export interface CourtContract { id: string; from: string; to: string; good: Resource; qty: number; seasons: number; left: number; price: number; active: boolean }
export interface CourtLoan { id: string; from: string; to: string; gold: number; rate: number; due: number; owed: number; state: 'open' | 'paid' | 'unpaid' }
export interface CourtProposal { id: string; week: number; by: string; kind: string; target: string | null; params: Record<string, unknown>; votes: Record<string, 'yes' | 'no'>; engaged: Record<string, number>; champions: Record<string, { name: string; role: string }>; stage: 'vote' | 'gather' }
export interface CourtResult { id: string; week: number; kind: string; by: string; target: string | null; params: Record<string, unknown>; adopted: boolean; detail: Record<string, unknown> }
export interface CourtWork { id: string; kind: string; needs: Goods; given: Record<string, Goods>; done: boolean }
export interface CourtLot { id: string; seller: string; good: Resource; qty: number; price: number }
export interface CourtView {
  code: string; week: number; weekEnds: number; now: number;
  kings: CourtKing[];
  mail?: CourtMail[];
  contracts?: CourtContract[];
  loans?: CourtLoan[];
  alliances?: [string, string, 'defense' | 'blood'][];
  proposals?: CourtProposal[];
  results?: CourtResult[];
  works?: CourtWork[];
  granary?: { food: number } | null;
  fair?: { until: number; lots: CourtLot[] } | null;
  league?: { name: string; members: string[]; secret: boolean; pending?: string[] } | null;
  flags?: { truceUntil?: number; tollsUntil?: number; coinUntil?: number; president?: string | null; presidentUntil?: number; archbishop?: string | null; embargo?: Record<string, number> };
  wars?: { id: string; a: string; b: string; week: number; forces: Record<string, number> }[];
  log?: { at: number; key: string; params?: Record<string, string | number> }[];
  effects?: CourtEffect[];
  rules?: Record<string, unknown>;
}

/** The ranks that open the court's doors (Axel, 17/12): letters from the village, the league from the bourg, the council as king. */
export const COURT_RANK = { letters: 'village', league: 'bourg', council: 'kingdom' } as const satisfies Record<string, Rank>;
export const canLetters = (s: GameState) => atLeast(s.rank, COURT_RANK.letters);
export const canLeague = (s: GameState) => atLeast(s.rank, COURT_RANK.league);
export const canCouncil = (s: GameState) => atLeast(s.rank, COURT_RANK.council);
export const inLeague = (s: GameState) => !!s.court?.view?.league?.members.includes(s.court.pid);

/** The court's bonuses in this game (effects of the council, the league). */
export const COURT = {
  caravan: { tolls: 1.15, league: 1.15 },
  mood: { cathedral: 5, archbishop: 6, archbishopFar: 2 },
  build: { university: 1.15 },
  tools: { knowledge: 1.2 },
  /** the league: dues each season, and what each other member's counting house brings */
  league: { dues: -40, perMember: 10 },
};
export const caravanBonus = (s: GameState) => (s.buffs.some((b) => b.id === 'court_tolls' && b.until > dayOf(s.tick)) ? COURT.caravan.tolls : 1) * (s.flags.court_league ? COURT.caravan.league : 1);
export const courtMood = (s: GameState) => (s.flags.court_cathedral ? COURT.mood.cathedral : 0)
  + (s.buffs.some((b) => b.id === 'court_archbishop' && b.until > dayOf(s.tick)) ? COURT.mood.archbishop : 0)
  + (s.buffs.some((b) => b.id === 'court_archbishop_far' && b.until > dayOf(s.tick)) ? COURT.mood.archbishopFar : 0);

const hex = (n: number) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');

/** What the other kings see of us. */
export function kingProfile(s: GameState) {
  const c = chief(s);
  return {
    house: s.house || s.hamletName, name: c?.name ?? '', sex: c?.sex ?? 'm', realm: s.hamletName, rank: s.rank, arms: s.arms ?? null,
    pop: s.villagers.length, soldiers: s.villagers.filter((v) => v.job === 'soldier').length, gold: Math.floor(s.res.gold), food: Math.floor(s.res.food),
    epithet: s.lineage?.at(-1)?.epithet ?? null,
  };
}

export function joinCourt(s: GameState, code: string, pid: string, token: string): void {
  s.court = { code, pid, token, outbox: [], applied: [], ack: [], view: null, orders: defaultOrders() };
}
export function leaveCourt(s: GameState): void {
  // the envoys come home
  for (const v of s.away.filter((x) => x.embassy || x.ward || x.crusade)) homecoming(s, v);
  delete s.court;
  delete s.flags.court_league;
  if (s.rents) delete s.rents.court_league;
}

/** A cheat code typed in a text field of the court (Axel, 17/12): « food100 » gives 100 food. True if it was one. */
export function cheat(s: GameState, text: string): boolean {
  if (text.trim().toLowerCase() !== 'food100') return false;
  s.res.food += 100;
  return true;
}

/** Queues an action (with what it took, given back if the server refuses it). */
export function queue(s: GameState, body: Record<string, unknown>, refund?: Goods, men?: number[]): CourtAction | null {
  if (!s.court) return null;
  const a: CourtAction = { aid: hex(8), body, refund, men };
  s.court.outbox.push(a);
  return a;
}

/** Takes goods (and écus) from the stores, if they are all there. */
export function take(s: GameState, goods: Goods): boolean {
  const list = Object.entries(goods).filter(([, n]) => (n ?? 0) > 0) as [Resource, number][];
  if (!list.length || list.some(([r, n]) => !RESOURCES.includes(r) || !(s.res[r] >= n))) return false;
  for (const [r, n] of list) s.res[r] -= n;
  return true;
}

/** The server refused an action: what it took comes back. */
export function refused(s: GameState, a: CourtAction): void {
  for (const [r, n] of Object.entries(a.refund ?? {}) as [Resource, number][]) s.res[r] += n;
  for (const id of a.men ?? []) { const v = s.away.find((x) => x.id === id); if (v) homecoming(s, v); }
}

/** Sends goods and/or écus with a letter of that kind (gift, loan, help…). */
export function sendMail(s: GameState, to: string, kind: string, o: { text?: string; goods?: Goods; gold?: number; terms?: Record<string, unknown> } = {}): boolean {
  if (!s.court || !canLetters(s)) return false;
  const cost: Goods = { ...(o.goods ?? {}) };
  if (o.gold) cost.gold = (cost.gold ?? 0) + o.gold;
  if (Object.keys(cost).length && !take(s, cost)) return false;
  queue(s, { action: 'send', to, kind, text: o.text ?? '', goods: o.goods ?? {}, gold: o.gold ?? 0, terms: o.terms ?? {} }, cost);
  return true;
}

// ---- villagers sent away: the ambassador, a ward, soldiers for a crusade or a war

const isAdult = (s: GameState, v: Villager) => ageYears(v.birthDay, dayOf(s.tick)) >= ADULT_AGE;
export const ambassador = (s: GameState) => s.away.find((v) => v.embassy) ?? null;

/** Who may sit at the council for us: a notable (a face, not the chief) or a grown child of the chief. */
export function ambassadorCandidates(s: GameState): Villager[] {
  const c = chief(s);
  return s.villagers.filter((v) => isAdult(s, v) && v.role !== 'chief' && (v.role !== null || (c && v.parents.includes(c.id))));
}
/** The ambassador's kind, as the server and the texts know it: their role, or « child » for the king's child. */
export const envoyKind = (v: Villager): string => v.role ?? 'child';

function leave(s: GameState, v: Villager): void {
  s.villagers.splice(s.villagers.indexOf(v), 1);
  if (s.villagers.some((x) => x.spouse === v.id)) { /* stays married: they come back */ }
  v.home = null; v.job = null; v.work = null; v.workDist = 0;
  s.away.push(v);
}
function homecoming(s: GameState, v: Villager): void {
  s.away.splice(s.away.indexOf(v), 1);
  delete v.embassy; delete v.ward; delete v.crusade;
  s.villagers.push(v);
}

export function sendAmbassador(s: GameState, id: number, orders: Orders): boolean {
  if (!s.court) return false;
  const v = ambassadorCandidates(s).find((x) => x.id === id);
  if (!v) return false;
  const old = ambassador(s);
  if (old) homecoming(s, old);
  leave(s, v);
  v.embassy = true;
  s.court.orders = orders;
  queue(s, { action: 'ambassador', who: { name: v.name, role: envoyKind(v), sex: v.sex, traits: v.traits }, orders });
  addEntry(s, 'court.chronicle.ambassador', { name: v.name });
  return true;
}
export function recallAmbassador(s: GameState): boolean {
  const v = ambassador(s);
  if (!v || !s.court) return false;
  homecoming(s, v);
  // the king's child comes back from the council with fine manners
  if (envoyKind(v) === 'child' && !v.traits.includes('courtly')) v.traits.push('courtly');
  queue(s, { action: 'ambassador', who: null, orders: s.court.orders ?? defaultOrders() });
  return true;
}
export function setOrders(s: GameState, orders: Orders): void {
  if (!s.court) return;
  s.court.orders = orders;
  const v = ambassador(s);
  queue(s, { action: 'ambassador', who: v ? { name: v.name, role: envoyKind(v), sex: v.sex, traits: v.traits } : null, orders });
}

/** The chief's children young enough to be raised at a friend's court. */
export const wards = (s: GameState) => { const c = chief(s); return c ? s.villagers.filter((v) => v.parents.includes(c.id) && !isAdult(s, v) && ageYears(v.birthDay, dayOf(s.tick)) >= 6) : []; };
export function sendWard(s: GameState, to: string, id: number): boolean {
  const v = wards(s).find((x) => x.id === id);
  if (!v || !s.court || !canLetters(s)) return false;
  leave(s, v);
  v.ward = true;
  queue(s, { action: 'send', to, kind: 'pupil', text: '', goods: {}, gold: 0, terms: { child: { id: v.id, name: v.name, sex: v.sex, age: ageYears(v.birthDay, dayOf(s.tick)) } } }, undefined, [v.id]);
  return true;
}

export const soldiersHere = (s: GameState) => s.villagers.filter((v) => v.job === 'soldier');
/** Soldiers sent to a crusade or a war of the council: they leave until the server sends them home. */
export function engage(s: GameState, proposal: string, n: number): boolean {
  const men = soldiersHere(s).slice(0, Math.max(0, Math.floor(n)));
  if (!s.court || !men.length) return false;
  for (const v of men) { leave(s, v); v.crusade = true; }
  queue(s, { action: 'engage', proposal, soldiers: men.length }, undefined, men.map((v) => v.id));
  return true;
}

// ---- what the server sends back

const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** Applies the effects not applied yet (each once, even if the server sends it again before our acknowledgement). */
export function applyEffects(s: GameState, effects: CourtEffect[]): number {
  const link = s.court;
  if (!link) return 0;
  let n = 0;
  for (const e of effects) {
    if (!e || typeof e.id !== 'string') continue;
    if (!link.applied.includes(e.id)) { applyEffect(s, e); link.applied.push(e.id); n++; }
    if (!link.ack.includes(e.id)) link.ack.push(e.id);
  }
  link.applied = link.applied.slice(-300);
  return n;
}

export function applyEffect(s: GameState, e: CourtEffect): void {
  const day = dayOf(s.tick);
  switch (e.kind) {
    case 'res': {
      for (const [r, n] of Object.entries((e.res ?? {}) as Goods) as [Resource, number][])
        if (RESOURCES.includes(r) && isNum(n)) s.res[r] = Math.max(0, s.res[r] + n);
      break;
    }
    case 'buff': {
      const id = String(e.buff), seasons = isNum(e.seasons) ? e.seasons : 1;
      s.buffs = s.buffs.filter((b) => b.id !== id);
      s.buffs.push({ id, until: day + Math.round(seasons * DAYS_PER_SEASON) });
      break;
    }
    case 'flag': s.flags[String(e.flag)] = !!e.on; break;
    case 'pay': {
      const paid = Math.min(Math.floor(s.res.gold), Math.max(0, isNum(e.gold) ? Math.floor(e.gold) : 0));
      s.res.gold -= paid;
      queue(s, { action: 'paid', effect: e.id, gold: paid });
      break;
    }
    case 'soldiers': {
      // the men come home; the dead stay on the field
      const men = s.away.filter((v) => v.crusade);
      const lost = Math.min(men.length, isNum(e.lost) ? e.lost : 0);
      for (const v of men.slice(0, lost)) s.away.splice(s.away.indexOf(v), 1);
      for (const v of men.slice(lost)) homecoming(s, v);
      if (lost) addEntry(s, 'court.chronicle.fallen', { n: lost });
      break;
    }
    case 'child': {
      const v = s.away.find((x) => x.ward && (x.id === e.vid || !isNum(e.vid)));
      if (v) { homecoming(s, v); if (typeof e.trait === 'string' && !v.traits.includes(e.trait as Trait)) v.traits.push(e.trait as Trait); addEntry(s, 'court.chronicle.wardBack', { name: v.name }); }
      break;
    }
    case 'spouse': {
      const c = chief(s);
      const kid = c && s.villagers.filter((v) => v.parents.includes(c.id) && v.spouse === null && isAdult(s, v)).sort((a, b) => a.birthDay - b.birthDay)[0];
      if (!kid) break;
      const sex = kid.sex === 'f' ? 'm' : 'f';
      const names = (e.names ?? {}) as Partial<Record<'f' | 'm', unknown>>;
      const v: Villager = {
        id: s.nextId++, name: String(names[sex] ?? e.name ?? '').slice(0, 40) || '?', sex, birthDay: kid.birthDay, traits: ['courtly'], sick: false, hungerDays: 0, happiness: 70,
        home: kid.home, job: null, work: null, workDist: 0, role: null, spouse: kid.id, parents: [], educated: true,
      };
      kid.spouse = v.id;
      s.villagers.push(v);
      addEntry(s, 'court.chronicle.wedding', { name: kid.name, spouse: v.name, house: String(e.house ?? '') });
      const arms = cleanArms(e.arms);
      if (arms) addAlliance(s, String(e.house ?? '').slice(0, 40), arms);
      break;
    }
    case 'guest': {
      const g = (e.villager ?? {}) as { name?: unknown };
      addEntry(s, 'court.chronicle.guest', { name: String(g.name ?? '').slice(0, 40) });
      break;
    }
    case 'line': addEntry(s, `court.line.${String(e.key)}`, (e.params ?? {}) as Record<string, string | number>); break;
    default: break; // prestige and what this version does not know: shown by the court's page
  }
}

/** Each season: the goods promised by our contracts leave (if the stores hold them), the league's dues and counting houses. */
export function seasonalCourt(s: GameState): void {
  const link = s.court;
  if (!link?.view) return;
  for (const c of link.view.contracts ?? []) {
    if (c.from !== link.pid || !c.active || c.left <= 0) continue;
    if (!take(s, { [c.good]: c.qty })) { s.alerts.push({ key: 'alert.court.contractShort', params: { good: c.good }, day: dayOf(s.tick) }); continue; }
    c.left--;
    queue(s, { action: 'deliver', contract: c.id }, { [c.good]: c.qty });
  }
  const members = link.view.league?.members ?? [];
  if (members.includes(link.pid)) {
    s.flags.court_league = true;
    (s.rents ??= {}).court_league = { gold: COURT.league.dues + COURT.league.perMember * (members.length - 1) };
  } else {
    delete s.flags.court_league;
    if (s.rents) delete s.rents.court_league;
  }
}
