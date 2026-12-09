import { ageYears, dayOf, DAYS_PER_SEASON, DAYS_PER_YEAR, seasonOf } from './calendar';
import { trigger } from './events';
import { storageCapacity } from './economy';
import { workforce } from './jobs';
import { departVillager, killVillager } from './population';
import type { Rng } from './rng';
import { createRng } from './rng';
import { makeVillager } from './state';
import { gainLand } from './territory';
import { BRIDGE_SELL, bridged } from './road';
import { addRelation, battle } from './strength';
import { atLeast, RESOURCES, type GameState, type Neighbor, type Resource, type Temper } from './types';
import { addEntry } from './chronicle';

export { addRelation, battle, LORD_STRENGTH, ourStrength, relationLabel, taxAmount } from './strength';
export type { RelationLabel } from './strength';

export type ActionResult = { ok: boolean; reason?: string };

export const FREEDOM_PRICE = 60;
/** Where each kind of neighbour's feelings settle when left alone. */
const TEMPER_LEANING: Record<Temper, number> = { friendly: 30, pious: 10, fair: 10, greedy: -10, warlike: -50 };

/**
 * A warlike neighbour (Axel, 01/12: more aggressive): it turns hostile faster (6 a season), down to -50, and once hostile
 * it comes to raid on its own, 4 times in 10 each season, never within two seasons of the last raid on us.
 */
export const WARLIKE = { leaning: TEMPER_LEANING.warlike, drift: 6, raid: 0.4, gap: 2 * DAYS_PER_SEASON };
/** Goods go by lots of 10, tools by 5. */
export const lotOf = (res: Exclude<Resource, 'gold'>) => (res === 'tools' ? 5 : 10);
/** Price of a lot (10, or 5 tools) before friendship and temper: a tool is dear, about 10 écus. */
export const BASE_PRICE: Record<Exclude<Resource, 'gold'>, number> = { wood: 10, stone: 15, food: 10, tools: 50, wool: 15, cloth: 45, beer: 25, iron: 30, bread: 20, ashlar: 40, hide: 20, fur: 70, paper: 90, spice: 100 };
/** Days between two dealings of the same kind with the same village (an alliance holds a year before it can be broken). */
export const COOLDOWN = { trade: 2, gift: 16, help: 32, marry: 64, claim: 32, raid: 16, conquer: DAYS_PER_SEASON, breakAlly: DAYS_PER_YEAR };
/** What breaking an alliance costs in friendship. */
export const BREAK_ALLY_RELATION = -20;
/** Absorbing a neighbour: by union (an ally who loves us), or by conquest (a harder fight than a raid). */
export const ABSORB = { unionRelation: 60, unionFamilies: 3, land: 60, conquestFactor: 1.5, loot: 20, tribute: { gold: 5, food: 15 } };
export type Dealing = keyof typeof COOLDOWN;

/** Gold for a lot: a friend sells cheaper and buys dearer; a greedy one takes a fifth more. */
export function price(s: GameState, n: Neighbor, res: Exclude<Resource, 'gold'>, side: 'buy' | 'sell'): number {
  const base = res === 'food' && seasonOf(dayOf(s.tick)) === 3 ? 20 : BASE_PRICE[res];
  const greedy = n.temper === 'greedy' ? 0.2 : 0;
  // a margin on both sides: buying always costs more than selling brings back, whatever the friendship
  // a bridge: a tenth more when selling, always an écu under what buying the same lot costs (no profit in going round)
  const k = side === 'buy' ? (1.25 - n.relation / 500) * (1 + greedy) : (0.75 + n.relation / 500) * (1 - greedy) * (bridged(s) ? BRIDGE_SELL : 1);
  const p = Math.max(1, Math.round(base * k));
  return side === 'sell' ? Math.max(1, Math.min(p, price(s, n, res, 'buy') - 1)) : p;
}

/** Neighbours do not deal with a mere hamlet: only the lord does (decision of 29/11). */
const HAMLET: ActionResult = { ok: false, reason: 'hamlet' };
const ABSORBED: ActionResult = { ok: false, reason: 'absorbed' };

/** The lord's steward, once a season: buys a lot of our surplus at half price, sells tools dearly. */
export const STEWARD = { days: 8, sell: 0.5, toolsBuy: 1.5 };
export const stewardPrice = (res: Exclude<Resource, 'gold'>, side: 'buy' | 'sell') =>
  Math.round(BASE_PRICE[res] * (side === 'sell' ? STEWARD.sell : STEWARD.toolsBuy));
export const stewardWait = (s: GameState) => Math.max(0, (s.lord.steward ?? 0) - dayOf(s.tick));

export function intendant(s: GameState, res: Exclude<Resource, 'gold'>, side: 'buy' | 'sell'): ActionResult {
  if (side === 'buy' && res !== 'tools') return { ok: false, reason: 'stewardTools' };
  if (stewardWait(s)) return { ok: false, reason: 'cooldown' };
  const p = stewardPrice(res, side), lot = lotOf(res);
  if (side === 'buy') {
    if (s.res.gold < p) return { ok: false, reason: 'gold' };
    s.res.gold -= p;
    s.res.tools += lot;
  } else {
    if (s.res[res] < lot) return { ok: false, reason: 'stock' };
    s.res[res] -= lot;
    s.res.gold += p;
  }
  s.lord.steward = dayOf(s.tick) + STEWARD.days;
  return { ok: true };
}

const neighbor = (s: GameState, id: number) => s.neighbors.find((n) => n.id === id)!;
/** Days before that dealing with that village is possible again (0: now). */
export const waitDays = (s: GameState, n: Neighbor, action: Dealing) => Math.max(0, (n.cooldowns[action] ?? 0) - dayOf(s.tick));
const ready = (s: GameState, n: Neighbor, action: Dealing) => waitDays(s, n, action) === 0;
const wait = (s: GameState, n: Neighbor, action: Dealing) => { n.cooldowns[action] = dayOf(s.tick) + COOLDOWN[action]; };

export function trade(s: GameState, id: number, res: Exclude<Resource, 'gold'>, side: 'buy' | 'sell'): ActionResult {
  if (s.rank === 'hamlet') return HAMLET;
  const n = neighbor(s, id);
  if (n.absorbed) return ABSORBED;
  if (!ready(s, n, 'trade')) return { ok: false, reason: 'cooldown' };
  const p = price(s, n, res, side), lot = lotOf(res);
  if (side === 'buy') {
    if (s.res.gold < p) return { ok: false, reason: 'gold' };
    // tools take no room in the storehouse
    if (res !== 'tools' && s.res[res] + lot > storageCapacity(s)) return { ok: false, reason: 'storage' };
    s.res.gold -= p;
    s.res[res] += lot;
  } else {
    if (s.res[res] < lot) return { ok: false, reason: 'stock' };
    s.res[res] -= lot;
    s.res.gold += p;
  }
  wait(s, n, 'trade');
  return { ok: true };
}

export function gift(s: GameState, id: number): ActionResult {
  if (s.rank === 'hamlet') return HAMLET;
  const n = neighbor(s, id);
  if (n.absorbed) return ABSORBED;
  if (!ready(s, n, 'gift')) return { ok: false, reason: 'cooldown' };
  if (s.res.gold < 10) return { ok: false, reason: 'gold' };
  s.res.gold -= 10;
  addRelation(n, n.temper === 'greedy' ? 15 : 10);
  wait(s, n, 'gift');
  return { ok: true };
}

/** Only in a crisis (food short, or firewood short in winter); the answer depends on friendship and temper. */
export function askHelp(s: GameState, id: number, rng: Rng): ActionResult {
  if (s.rank === 'hamlet') return HAMLET;
  const n = neighbor(s, id);
  if (n.absorbed) return ABSORBED;
  const hungry = s.res.food < 20, cold = seasonOf(dayOf(s.tick)) === 3 && s.res.wood < 15;
  if (!hungry && !cold) return { ok: false, reason: 'noNeed' };
  if (!ready(s, n, 'help')) return { ok: false, reason: 'cooldown' };
  wait(s, n, 'help');
  const p = 0.3 + n.relation / 150 + (n.temper === 'friendly' ? 0.2 : n.temper === 'greedy' ? -0.2 : 0);
  if (!rng.chance(p)) return { ok: false, reason: 'refused' };
  if (hungry) s.res.food += 40; else s.res.wood += 25;
  addRelation(n, -5);
  return { ok: true };
}

export function ally(s: GameState, id: number): ActionResult {
  if (s.rank === 'hamlet') return HAMLET;
  const n = neighbor(s, id);
  if (n.absorbed) return ABSORBED;
  if (n.allied) return { ok: false, reason: 'already' };
  if (n.relation < 40) return { ok: false, reason: 'relation' };
  n.allied = true;
  wait(s, n, 'breakAlly');
  addEntry(s, 'chronicle.ally', { neighbor: n.name });
  return { ok: true };
}

/** The alliance is broken (a year after it was made, at the soonest): the former ally takes it ill. */
export function breakAlliance(s: GameState, id: number): ActionResult {
  if (s.rank === 'hamlet') return HAMLET;
  const n = neighbor(s, id);
  if (n.absorbed) return ABSORBED;
  if (!n.allied) return { ok: false, reason: 'notAlly' };
  if (!ready(s, n, 'breakAlly')) return { ok: false, reason: 'cooldown' };
  n.allied = false;
  addRelation(n, BREAK_ALLY_RELATION);
  addEntry(s, 'chronicle.ally.broken', { neighbor: n.name });
  return { ok: true };
}

/** One of ours marries over there, one of theirs comes to live here: a lasting bond. */
export function marry(s: GameState, id: number, rng: Rng): ActionResult {
  if (s.rank === 'hamlet') return HAMLET;
  const n = neighbor(s, id);
  if (n.absorbed) return ABSORBED;
  if (!ready(s, n, 'marry')) return { ok: false, reason: 'cooldown' };
  if (n.relation < 20) return { ok: false, reason: 'relation' };
  const day = dayOf(s.tick);
  const free = s.villagers.filter((v) => v.role === null && v.spouse === null && v.parents.length === 0 && ageYears(v.birthDay, day) >= 16);
  if (!free.length) return { ok: false, reason: 'nobody' };
  const leaving = rng.pick(free);
  departVillager(s, leaving, 'alert.marriage', { neighbor: n.name });
  const newcomer = makeVillager(s, rng, { ageYears: rng.int(17, 30), sex: leaving.sex === 'f' ? 'm' : 'f' });
  s.villagers.push(newcomer);
  addRelation(n, 20);
  wait(s, n, 'marry');
  addEntry(s, 'chronicle.marriage', { neighbor: n.name, name: leaving.name, newcomer: newcomer.name });
  return { ok: true };
}

/** Claim the common forest: the neighbour answers through an event. */
export function claimLand(s: GameState, id: number): ActionResult {
  if (s.rank === 'hamlet') return HAMLET;
  const n = neighbor(s, id);
  if (n.absorbed) return ABSORBED;
  if (!ready(s, n, 'claim')) return { ok: false, reason: 'cooldown' };
  wait(s, n, 'claim');
  trigger(s, 'border_claim', null, id);
  return { ok: true };
}

export function raid(s: GameState, id: number, rng: Rng): ActionResult & { won?: boolean } {
  if (s.rank === 'hamlet') return HAMLET;
  const n = neighbor(s, id);
  if (n.absorbed) return ABSORBED;
  if (!ready(s, n, 'raid')) return { ok: false, reason: 'cooldown' };
  wait(s, n, 'raid');
  s.stats.raids++;
  if (n.allied) { n.allied = false; addEntry(s, 'chronicle.ally.broken', { neighbor: n.name }); } // one does not raid an ally
  const won = battle(s, rng, n.strength);
  let killed = false;
  if (won) {
    s.res.food += 15;
    s.res.gold += 10;
    addRelation(n, -40);
    if (n.relation > -20) n.relation = -20; // whatever they thought of us, now they want revenge
    s.events.scheduled.push({ day: dayOf(s.tick) + 16, id: 'neighbor_raid', subject: null, neighbor: id });
  } else {
    const pool = workforce(s).filter((v) => v.role === null);
    if (pool.length) { killVillager(s, rng.pick(pool), 'misfortune'); killed = true; }
    addRelation(n, -20);
  }
  addEntry(s, won ? 'chronicle.raid.won' : killed ? 'chronicle.raid.lost' : 'chronicle.raid.repelled', { neighbor: n.name });
  return { ok: true, won };
}

/** A close ally joins the village: its land, and some of its families. */
// shortcut: the default rng (a seed of its own) is for callers not yet passing the game's rng; drop it once ui and bot pass it
export function proposeUnion(s: GameState, id: number, rng: Rng = createRng(s.tick + id * 7919)): ActionResult {
  if (s.rank === 'hamlet') return HAMLET;
  const n = neighbor(s, id);
  if (n.absorbed) return ABSORBED;
  if (!n.allied) return { ok: false, reason: 'notAlly' };
  if (n.relation < ABSORB.unionRelation) return { ok: false, reason: 'relation' };
  n.absorbed = 'union';
  if (!gainLand(s, ABSORB.land, n.id)) gainLand(s, ABSORB.land, 'common');
  for (let i = 0; i < ABSORB.unionFamilies; i++) s.villagers.push(makeVillager(s, rng, { ageYears: rng.int(16, 41) }));
  addEntry(s, 'chronicle.union', { neighbor: n.name });
  return { ok: true };
}

/** War to take a neighbour: harder than a raid. Won: its land, its treasure, a tribute each season. Lost: a death, and a wait. */
export function conquer(s: GameState, id: number, rng: Rng): ActionResult & { won?: boolean } {
  if (s.rank === 'hamlet') return HAMLET;
  const n = neighbor(s, id);
  if (n.absorbed) return ABSORBED;
  if (n.allied) return { ok: false, reason: 'ally' };
  if (!ready(s, n, 'conquer')) return { ok: false, reason: 'cooldown' };
  s.stats.raids++;
  wait(s, n, 'conquer');
  const won = battle(s, rng, n.strength * ABSORB.conquestFactor);
  if (won) {
    n.absorbed = 'conquest';
    if (s.vassalOf === n.id) s.vassalOf = null;
    if (!gainLand(s, ABSORB.land, n.id)) gainLand(s, ABSORB.land, 'common');
    s.res.gold += ABSORB.loot + Math.floor(n.wealth / 2);
    addEntry(s, 'chronicle.conquest', { neighbor: n.name });
  } else {
    const pool = workforce(s).filter((v) => v.role === null);
    if (pool.length) killVillager(s, rng.pick(pool), 'misfortune');
    addRelation(n, -30);
    addEntry(s, 'chronicle.conquest.lost', { neighbor: n.name });
  }
  return { ok: true, won };
}

export function buyFreedom(s: GameState): ActionResult {
  if (s.vassalOf === null) return { ok: false, reason: 'notVassal' };
  if (s.res.gold < FREEDOM_PRICE) return { ok: false, reason: 'gold' };
  s.res.gold -= FREEDOM_PRICE;
  addEntry(s, 'chronicle.freedom', { neighbor: neighbor(s, s.vassalOf).name });
  s.vassalOf = null;
  return { ok: true };
}

/** The lord's visits: the envoy (day 12 of year 1), the yearly tax (day 20, autumn), and punishment when he scorns us. */
export function dailyDiplomacy(s: GameState): void {
  const day = dayOf(s.tick);
  const queued = (id: string) => s.events.pending?.id === id || s.events.scheduled.some((e) => e.id === id);
  if (day >= 12 && s.events.history.lord_envoy === undefined && !queued('lord_envoy')) trigger(s, 'lord_envoy');
  if (s.rank === 'kingdom') return; // the chief is king: no tax, no envoy, no punishment
  const tax = atLeast(s.rank, 'bourg') ? 'royal_tax' : 'lord_tax';
  if (day % DAYS_PER_YEAR === 20 && s.events.history[tax] !== day && !queued(tax)) trigger(s, tax);
  const last = s.events.history.lord_punitive;
  if (s.lord.relation <= -60 && (last === undefined || day - last >= 64) && !queued('lord_punitive')) trigger(s, 'lord_punitive');
}

/** A neighbour's raid on us waiting, or one too recent: no other comes yet. */
function raidUnderWay(s: GameState): boolean {
  const last = s.events.history.neighbor_raid;
  return s.events.pending?.id === 'neighbor_raid' || s.events.scheduled.some((e) => e.id === 'neighbor_raid')
    || (last !== undefined && dayOf(s.tick) - last < WARLIKE.gap);
}

/** Each new season: neighbours change a little, relations cool, a vassal pays a tenth of everything. */
export function seasonalDiplomacy(s: GameState, rng: Rng): void {
  for (const n of s.neighbors) {
    // a conquered village pays its tribute; an absorbed one is ours, it no longer drifts
    if (n.absorbed === 'conquest' && !atLeast(s.rank, 'city')) { s.res.gold += ABSORB.tribute.gold; s.res.food += ABSORB.tribute.food; }
    if (n.absorbed) continue;
    n.strength = Math.max(5, n.strength + rng.int(-1, 3));
    n.pop = Math.max(8, n.pop + rng.int(-1, 3));
    // each neighbour drifts toward its nature: the friendly ones warm up, the warlike ones turn hostile
    const target = TEMPER_LEANING[n.temper];
    // an alliance holds: an ally's friendship does not wane by itself (the way to a union)
    const step = n.temper === 'warlike' ? WARLIKE.drift : 4;
    if (!(n.allied && n.relation > target)) n.relation += Math.sign(target - n.relation) * Math.min(step, Math.abs(target - n.relation));
    if (n.allied && n.relation <= -20) { n.allied = false; addEntry(s, 'chronicle.ally.broken', { neighbor: n.name }); } // an ally turned hostile is an ally no more
    if (n.temper === 'warlike' && !n.allied && n.relation <= -20 && s.rank !== 'hamlet' && s.vassalOf !== n.id && !raidUnderWay(s) && rng.chance(WARLIKE.raid))
      s.events.scheduled.push({ day: dayOf(s.tick) + rng.int(1, DAYS_PER_SEASON), id: 'neighbor_raid', subject: null, neighbor: n.id });
  }
  if (s.vassalOf === null) return;
  const lord = neighbor(s, s.vassalOf);
  for (const r of RESOURCES) {
    const due = Math.floor(s.res[r] / 10);
    s.res[r] -= due;
    if (r === 'gold') lord.wealth += due;
  }
  s.alerts.push({ key: 'alert.tribute', params: { neighbor: lord.name }, day: dayOf(s.tick) });
}

