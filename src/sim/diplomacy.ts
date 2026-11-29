import { ageYears, dayOf, seasonOf } from './calendar';
import { trigger } from './events';
import { workforce } from './jobs';
import { chief } from './people';
import { departVillager, killVillager } from './population';
import type { Rng } from './rng';
import { makeVillager } from './state';
import type { GameState, Lord, Neighbor, Resource } from './types';

export type RelationLabel = 'scorn' | 'displeased' | 'neutral' | 'kind' | 'protects';
export type ActionResult = { ok: boolean; reason?: string };

export const LORD_STRENGTH = 40;
export const FREEDOM_PRICE = 60;
const LOT = 10;
const BASE_PRICE: Record<Exclude<Resource, 'gold'>, number> = { wood: 10, stone: 15, food: 10 };
const COOLDOWN = { trade: 2, gift: 16, help: 32, marry: 64, claim: 64, raid: 32 };

export function relationLabel(r: number): RelationLabel {
  if (r <= -50) return 'scorn';
  if (r <= -15) return 'displeased';
  if (r >= 50) return 'protects';
  if (r >= 15) return 'kind';
  return 'neutral';
}

export function addRelation(target: Lord | Neighbor, n: number): void {
  target.relation = Math.max(-100, Math.min(100, target.relation + n));
}

/** Our men at arms: the adults (not the chief), a seasoned chief, a palisade, and half of each ally. */
export function ourStrength(s: GameState): number {
  const c = chief(s);
  return workforce(s).length + (c?.traits.includes('seasoned') ? 3 : 0) + (s.flags.palisade ? 4 : 0)
    + s.neighbors.filter((n) => n.allied).reduce((sum, n) => sum + n.strength / 2, 0);
}

/** A fight told, not shown: some luck on both sides. */
export const battle = (s: GameState, rng: Rng, enemy: number) => ourStrength(s) * (0.8 + 0.4 * rng.next()) > enemy * (0.8 + 0.4 * rng.next());

/** What the lord asks each year: 2 gold or 5 food a head (half again for a greedy lord). */
export function taxAmount(s: GameState): { gold: number; food: number } {
  const k = s.lord.temper === 'greedy' ? 1.5 : 1;
  return { gold: Math.round(2 * s.villagers.length * k), food: Math.round(5 * s.villagers.length * k) };
}

/** Gold for a lot of 10: a friend sells cheaper and buys dearer; a greedy one takes a fifth more. */
export function price(s: GameState, n: Neighbor, res: Exclude<Resource, 'gold'>, side: 'buy' | 'sell'): number {
  const base = res === 'food' && seasonOf(dayOf(s.tick)) === 3 ? 20 : BASE_PRICE[res];
  const greedy = n.temper === 'greedy' ? 0.2 : 0;
  const k = side === 'buy' ? (1 - n.relation / 300) * (1 + greedy) : (1 + n.relation / 300) * (1 - greedy);
  return Math.max(1, Math.round(base * k));
}

const neighbor = (s: GameState, id: number) => s.neighbors.find((n) => n.id === id)!;
const ready = (s: GameState, n: Neighbor, action: string) => (n.cooldowns[action] ?? 0) <= dayOf(s.tick);
const wait = (s: GameState, n: Neighbor, action: keyof typeof COOLDOWN) => { n.cooldowns[action] = dayOf(s.tick) + COOLDOWN[action]; };
const entry = (s: GameState, key: string, params: Record<string, string | number>) => s.chronicle.push({ day: dayOf(s.tick), key, params });

export function trade(s: GameState, id: number, res: Exclude<Resource, 'gold'>, side: 'buy' | 'sell'): ActionResult {
  const n = neighbor(s, id);
  if (!ready(s, n, 'trade')) return { ok: false, reason: 'cooldown' };
  const p = price(s, n, res, side);
  if (side === 'buy') {
    if (s.res.gold < p) return { ok: false, reason: 'gold' };
    s.res.gold -= p;
    s.res[res] += LOT;
  } else {
    if (s.res[res] < LOT) return { ok: false, reason: 'stock' };
    s.res[res] -= LOT;
    s.res.gold += p;
  }
  wait(s, n, 'trade');
  return { ok: true };
}

export function gift(s: GameState, id: number): ActionResult {
  const n = neighbor(s, id);
  if (!ready(s, n, 'gift')) return { ok: false, reason: 'cooldown' };
  if (s.res.gold < 10) return { ok: false, reason: 'gold' };
  s.res.gold -= 10;
  addRelation(n, n.temper === 'greedy' ? 15 : 10);
  wait(s, n, 'gift');
  return { ok: true };
}

/** Only in a crisis (food short, or firewood short in winter); the answer depends on friendship and temper. */
export function askHelp(s: GameState, id: number, rng: Rng): ActionResult {
  const n = neighbor(s, id);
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
  const n = neighbor(s, id);
  if (n.allied) return { ok: false, reason: 'already' };
  if (n.relation < 40) return { ok: false, reason: 'relation' };
  n.allied = true;
  entry(s, 'chronicle.ally', { neighbor: n.name });
  return { ok: true };
}

/** One of ours marries over there, one of theirs comes to live here: a lasting bond. */
export function marry(s: GameState, id: number, rng: Rng): ActionResult {
  const n = neighbor(s, id);
  if (!ready(s, n, 'marry')) return { ok: false, reason: 'cooldown' };
  if (n.relation < 20) return { ok: false, reason: 'relation' };
  const day = dayOf(s.tick);
  const free = s.villagers.filter((v) => v.role === null && v.spouse === null && v.parents.length === 0 && ageYears(v.birthDay, day) >= 16);
  if (!free.length) return { ok: false, reason: 'nobody' };
  const leaving = rng.pick(free);
  departVillager(s, leaving);
  const newcomer = makeVillager(s, rng, { ageYears: rng.int(17, 30), sex: leaving.sex === 'f' ? 'm' : 'f' });
  s.villagers.push(newcomer);
  addRelation(n, 20);
  wait(s, n, 'marry');
  entry(s, 'chronicle.marriage', { neighbor: n.name, name: leaving.name, newcomer: newcomer.name });
  return { ok: true };
}

/** Claim the common forest: the neighbour answers through an event. */
export function claimLand(s: GameState, id: number): ActionResult {
  const n = neighbor(s, id);
  if (!ready(s, n, 'claim')) return { ok: false, reason: 'cooldown' };
  wait(s, n, 'claim');
  trigger(s, 'border_dispute', null, id);
  return { ok: true };
}

export function raid(s: GameState, id: number, rng: Rng): ActionResult & { won?: boolean } {
  const n = neighbor(s, id);
  if (!ready(s, n, 'raid')) return { ok: false, reason: 'cooldown' };
  wait(s, n, 'raid');
  const won = battle(s, rng, n.strength);
  if (won) {
    s.res.food += 15;
    s.res.gold += 10;
    addRelation(n, -40);
    s.events.scheduled.push({ day: dayOf(s.tick) + 16, id: 'neighbor_raid', subject: null, neighbor: id });
  } else {
    const pool = workforce(s).filter((v) => v.role === null);
    if (pool.length) killVillager(s, rng.pick(pool), 'misfortune');
    addRelation(n, -20);
  }
  entry(s, won ? 'chronicle.raid.won' : 'chronicle.raid.lost', { neighbor: n.name });
  return { ok: true, won };
}

export function buyFreedom(s: GameState): ActionResult {
  if (s.vassalOf === null) return { ok: false, reason: 'notVassal' };
  if (s.res.gold < FREEDOM_PRICE) return { ok: false, reason: 'gold' };
  s.res.gold -= FREEDOM_PRICE;
  entry(s, 'chronicle.freedom', { neighbor: neighbor(s, s.vassalOf).name });
  s.vassalOf = null;
  return { ok: true };
}

/** Each new season: neighbours change a little, relations cool, a vassal pays a tenth of everything. */
export function seasonalDiplomacy(s: GameState, rng: Rng): void {
  for (const n of s.neighbors) {
    n.strength = Math.max(5, n.strength + rng.int(-1, 3));
    n.pop = Math.max(8, n.pop + rng.int(-1, 3));
    n.relation += n.relation > 0 ? -Math.min(2, n.relation) : Math.min(2, -n.relation);
  }
  if (s.vassalOf === null) return;
  const lord = neighbor(s, s.vassalOf);
  for (const r of ['wood', 'stone', 'food', 'gold'] as Resource[]) {
    const due = Math.floor(s.res[r] / 10);
    s.res[r] -= due;
    if (r === 'gold') lord.wealth += due;
  }
  s.alerts.push({ key: 'alert.tribute', params: { neighbor: lord.name }, day: dayOf(s.tick) });
}

