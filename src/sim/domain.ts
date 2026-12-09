// The villages of the town's domain, beyond the map: the absorbed neighbours first, then those founded on free land.
// Each one delivers écus or a base good every season, after its tax and its happiness (its own, apart from the town's);
// the council sets its tax and its delivery, gives, feasts, builds there, sends a provost, takes men for the sites.
// Pushed too far it rises: crushed, appeased, or let go (the event `village_revolt`).
import { VILLAGE_NAMES } from '../content/names';
import { ageYears, dayOf, DAYS_PER_SEASON, DAYS_PER_YEAR } from './calendar';
import type { ActionResult } from './diplomacy';
import { spill } from './economy';
import { trigger } from './events';
import { housingCapacity } from './housing';
import { ADULT_AGE } from './jobs';
import { isFamily } from './people';
import type { Rng } from './rng';
import { makeVillager } from './state';
import type { DomainVillage, GameState, VillageTax, VillageWork, VillageYield } from './types';
import { addEntry } from './chronicle';

export const DOMAIN = {
  sites: 6,
  found: { gold: 150, family: 3, pop: 8, mood: 60 },
  /** delivered per villager each season */
  rate: { gold: 1, wood: 3, stone: 2, food: 4 } as Record<VillageYield, number>,
  taxK: { low: 0.6, normal: 1, high: 1.5 } as Record<VillageTax, number>,
  taxMood: { low: 10, normal: 0, high: -15 } as Record<VillageTax, number>,
  base: 55, chapel: 10, requisitionMood: -10, courtly: 5, lettered: 1.15, mill: 1.25,
  /** happiness moves this much a season toward what the village is given */
  step: 5, grow: 60, shrink: 30, maxPop: 30, minPop: 3,
  youths: { mood: 70, n: 2 },
  revolt: 20,
  gift: { food: 30, beer: 10, gold: 30, mood: 10 },
  feast: { food: 40, beer: 20, mood: 20 },
  works: { mill: 80, chapel: 100, palisade: 60 } as Record<VillageWork, number>,
  requisition: { men: 3, minPop: 6 },
  lostDays: 2 * DAYS_PER_YEAR, concessionDays: DAYS_PER_YEAR, concedeGold: 30,
};

const day = (s: GameState) => dayOf(s.tick);
/** A lettered hand for the parchments (the school's clerk, or Thibaut sheltered): charters and works a third cheaper (M7). */
const paperwork = (s: GameState) => (s.flags.clerk || s.flags.thibaut_advisor ? 2 / 3 : 1);
export const charterCost = (s: GameState) => Math.round(DOMAIN.found.gold * paperwork(s));
export const worksCost = (s: GameState, work: VillageWork) => Math.round(DOMAIN.works[work] * paperwork(s));
const NO: (reason: string) => ActionResult = (reason) => ({ ok: false, reason });
const OK: ActionResult = { ok: true };

export const villagesOf = (s: GameState): DomainVillage[] => s.kingdom?.villages ?? [];
export const villageById = (s: GameState, id: number) => villagesOf(s).find((v) => v.id === id);
export const villageAt = (s: GameState, site: number) => villagesOf(s).find((v) => v.site === site);
export const freeSites = (s: GameState) =>
  Array.from({ length: DOMAIN.sites }, (_, i) => i).filter((i) => !villageAt(s, i) && (s.kingdom?.lostSites?.[i] ?? 0) <= day(s));

/** The absorbed neighbours, become villages of the town (each on its site, in its direction on the map). */
export function neighbourVillages(s: GameState): DomainVillage[] {
  return s.neighbors.filter((n) => n.absorbed).map((n) => ({
    id: n.id, name: n.name, site: n.id, origin: 'neighbor', pop: Math.max(DOMAIN.minPop, Math.min(DOMAIN.maxPop, n.pop)),
    mood: n.absorbed === 'conquest' ? 45 : 60, tax: 'normal', yields: 'food', built: [], provost: null, cooldowns: {},
  }));
}

export function moodTarget(_s: GameState, v: DomainVillage): number {
  return DOMAIN.base + (v.built.includes('chapel') ? DOMAIN.chapel : 0) + DOMAIN.taxMood[v.tax]
    + (v.requisition ? DOMAIN.requisitionMood : 0) + (v.provost?.traits.includes('courtly') ? DOMAIN.courtly : 0);
}

/** This season's delivery (nothing from a village in revolt). */
export function delivery(_s: GameState, v: DomainVillage): number {
  if (v.revolt) return 0;
  const moodK = v.mood < 30 ? 0.5 : v.mood > 70 ? 1.2 : 1;
  return Math.round(v.pop * DOMAIN.rate[v.yields] * DOMAIN.taxK[v.tax] * moodK * (v.built.includes('mill') ? DOMAIN.mill : 1)
    * (v.requisition ? 0.5 : 1) * (v.provost?.traits.includes('lettered') ? DOMAIN.lettered : 1));
}

export const villageStrength = (v: DomainVillage) => v.pop + (v.built.includes('palisade') ? 5 : 0);
/** The men of the villages working on the town's sites. */
export const requisitionedBuilders = (s: GameState) => villagesOf(s).reduce((n, v) => n + (v.requisition && v.requisition.kind !== 'soldiers' ? v.requisition.men : 0), 0);

const waitOn = (s: GameState, v: DomainVillage, what: string) => (v.cooldowns[what] ?? 0) > day(s);
const pay = (s: GameState, cost: Partial<Record<'gold' | 'food' | 'beer', number>>): ActionResult => {
  for (const [r, n] of Object.entries(cost) as ['gold' | 'food' | 'beer', number][]) if (s.res[r] < n) return NO(r);
  for (const [r, n] of Object.entries(cost) as ['gold' | 'food' | 'beer', number][]) s.res[r] -= n;
  return OK;
};
const addMood = (v: DomainVillage, n: number) => { v.mood = Math.max(0, Math.min(100, v.mood + n)); };
/** Ordinary townsfolk (no notable, not the chief's family), those of one home first: a family. */
const ordinary = (s: GameState) => {
  const folk = s.villagers.filter((v) => v.role === null && !isFamily(s, v));
  const count = new Map<number | null, number>();
  for (const v of folk) count.set(v.home, (count.get(v.home) ?? 0) + 1);
  return folk.sort((a, b) => (count.get(b.home) ?? 0) - (count.get(a.home) ?? 0) || (a.home ?? 0) - (b.home ?? 0));
};

export function foundVillage(s: GameState, site: number, _rng: Rng): ActionResult {
  if (!s.kingdom) return NO('site');
  if (!freeSites(s).includes(site)) return NO('site');
  if (s.res.gold < charterCost(s)) return NO('gold');
  const family = ordinary(s).slice(0, DOMAIN.found.family);
  if (family.length < DOMAIN.found.family) return NO('family');
  s.res.gold -= charterCost(s);
  s.villagers = s.villagers.filter((v) => !family.includes(v));
  const used = new Set([...villagesOf(s).map((v) => v.name), ...s.neighbors.map((n) => n.name)]);
  const name = VILLAGE_NAMES.find((n) => !used.has(n)) ?? `${s.hamletName}-le-Neuf`;
  const id = Math.max(s.kingdom.nextVillage ?? 0, ...villagesOf(s).map((v) => v.id + 1), ...s.neighbors.map((n) => n.id + 1));
  s.kingdom.nextVillage = id + 1;
  s.kingdom.villages.push({ id, name, site, origin: 'founded', pop: DOMAIN.found.pop, mood: DOMAIN.found.mood, tax: 'normal', yields: 'food', built: [], provost: null, cooldowns: {} });
  addEntry(s, 'chronicle.village.founded', { village: name, hamlet: s.hamletName });
  return OK;
}

const usable = (s: GameState, id: number): DomainVillage | ActionResult => {
  const v = villageById(s, id);
  if (!v) return NO('site');
  if (v.revolt) return NO('revolt');
  return v;
};
const isResult = (x: DomainVillage | ActionResult): x is ActionResult => 'ok' in x;

export function setVillageTax(s: GameState, id: number, tax: VillageTax): ActionResult {
  const v = usable(s, id); if (isResult(v)) return v;
  if ((v.concession ?? 0) > day(s) && tax !== 'low') return NO('concession');
  v.tax = tax;
  return OK;
}

export function setVillageYield(s: GameState, id: number, r: VillageYield): ActionResult {
  const v = usable(s, id); if (isResult(v)) return v;
  if (v.yields === r) return OK;
  if (waitOn(s, v, 'yields')) return NO('cooldown');
  v.yields = r;
  v.cooldowns.yields = day(s) + DAYS_PER_SEASON;
  return OK;
}

export function requisition(s: GameState, id: number, kind: 'workers' | 'soldiers' = 'workers'): ActionResult {
  const v = usable(s, id); if (isResult(v)) return v;
  if (v.requisition || waitOn(s, v, 'requisition')) return NO('cooldown');
  if (v.pop < DOMAIN.requisition.minPop) return NO('pop');
  // workers for the sites, or a man in four to arms
  v.requisition = { men: kind === 'workers' ? DOMAIN.requisition.men : Math.floor(v.pop / 4), until: day(s) + DAYS_PER_SEASON, kind };
  v.cooldowns.requisition = day(s) + 2 * DAYS_PER_SEASON;
  return OK;
}

export function giftVillage(s: GameState, id: number, kind: 'food' | 'beer' | 'gold'): ActionResult {
  const v = usable(s, id); if (isResult(v)) return v;
  if (waitOn(s, v, 'gift')) return NO('cooldown');
  const paid = pay(s, { [kind]: DOMAIN.gift[kind] }); if (!paid.ok) return paid;
  addMood(v, DOMAIN.gift.mood);
  v.cooldowns.gift = day(s) + DAYS_PER_SEASON;
  return OK;
}

export function villageFeast(s: GameState, id: number): ActionResult {
  const v = usable(s, id); if (isResult(v)) return v;
  if (waitOn(s, v, 'feast')) return NO('cooldown');
  const paid = pay(s, { food: DOMAIN.feast.food, beer: DOMAIN.feast.beer }); if (!paid.ok) return paid;
  addMood(v, DOMAIN.feast.mood);
  v.cooldowns.feast = day(s) + DAYS_PER_YEAR;
  return OK;
}

export function buildInVillage(s: GameState, id: number, work: VillageWork): ActionResult {
  const v = usable(s, id); if (isResult(v)) return v;
  if (v.built.includes(work)) return NO('built');
  const paid = pay(s, { gold: worksCost(s, work) }); if (!paid.ok) return paid;
  v.built.push(work);
  return OK;
}

/** Adults of the town who may govern a village (no notable, not the chief's family). */
export const provostCandidates = (s: GameState) =>
  s.villagers.filter((v) => v.role === null && !isFamily(s, v) && ageYears(v.birthDay, day(s)) >= ADULT_AGE);

export function appointProvost(s: GameState, id: number, villagerId: number): ActionResult {
  const v = usable(s, id); if (isResult(v)) return v;
  const who = s.villagers.find((x) => x.id === villagerId);
  if (!who || ageYears(who.birthDay, day(s)) < ADULT_AGE) return NO('notAdult');
  if (who.role !== null || isFamily(s, who)) return NO('role');
  if (v.provost) recallProvost(s, id);
  s.villagers.splice(s.villagers.indexOf(who), 1);
  Object.assign(who, { home: null, job: null, work: null, workDist: 0 });
  v.provost = who;
  return OK;
}

export function recallProvost(s: GameState, id: number): ActionResult {
  const v = villageById(s, id);
  if (!v?.provost) return NO('site');
  s.villagers.push(v.provost);
  v.provost = null;
  return OK;
}

/** How a revolt ends (the choices of the event `village_revolt`). */
export function settleRevolt(s: GameState, id: number, how: 'crush' | 'concede' | 'release', _rng: Rng): void {
  const v = villageById(s, id);
  if (!v || !s.kingdom) return;
  v.revolt = false;
  if (how === 'crush') { v.mood = 40; v.pop = Math.max(DOMAIN.minPop, v.pop - 2); }
  else if (how === 'concede') { v.concession = day(s) + DOMAIN.concessionDays; v.tax = 'low'; addMood(v, 15); }
  else {
    if (v.provost) recallProvost(s, id);
    s.kingdom.villages = s.kingdom.villages.filter((x) => x !== v);
    (s.kingdom.lostSites ??= {})[v.site] = day(s) + DOMAIN.lostDays;
    addEntry(s, 'chronicle.village.lost', { village: v.name, hamlet: s.hamletName });
  }
}

/** Each new season: deliveries, happiness, people, revolts; once a year the young of the happy villages come to town. */
export function seasonalDomain(s: GameState, rng: Rng): void {
  if (!s.kingdom) return;
  const d = day(s);
  for (const [site, until] of Object.entries(s.kingdom.lostSites ?? {})) if (until <= d) delete s.kingdom.lostSites![Number(site)];
  for (const v of villagesOf(s)) {
    if (v.requisition && v.requisition.until <= d) delete v.requisition;
    if (v.concession !== undefined && v.concession <= d) delete v.concession;
    s.res[v.yields] += delivery(s, v);
    spill(s);
    // the young of a happy village come to town (first day of spring), if there are beds
    if (d % DAYS_PER_YEAR === 0 && v.mood >= DOMAIN.youths.mood && housingCapacity(s) - s.villagers.length >= DOMAIN.youths.n) {
      for (let i = 0; i < DOMAIN.youths.n; i++) s.villagers.push(makeVillager(s, rng, { ageYears: 16 + rng.int(0, 5) }));
      addEntry(s, 'chronicle.youths', { village: v.name, hamlet: s.hamletName });
    }
    // the season gone by: a happy village grew, a gloomy one lost people; then its mood moves toward what it is given
    if (v.mood >= DOMAIN.grow) v.pop = Math.min(DOMAIN.maxPop, v.pop + 1);
    else if (v.mood < DOMAIN.shrink) v.pop = Math.max(DOMAIN.minPop, v.pop - 1);
    const target = moodTarget(s, v);
    v.mood += Math.sign(target - v.mood) * Math.min(DOMAIN.step, Math.abs(target - v.mood));
    if (!v.revolt && v.mood < DOMAIN.revolt - (v.provost?.traits.includes('seasoned') ? 5 : 0)) { v.revolt = true; trigger(s, 'village_revolt', null, null, v.id); }
  }
}
