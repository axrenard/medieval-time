import { BIRTH, COLD_DEATH, DEPARTURE, HAPPY, HUNGER_DEATH, LUXURY, NEEDS, NEWCOMERS, OLD_AGE, SICKNESS, SPRING_NEWCOMERS } from '../content/balance';
import { housingCapacity } from './housing';
import { BUILDINGS } from '../content/buildings';
import { ageYears, dayOf, DAYS_PER_SEASON, DAYS_PER_YEAR, seasonOf } from './calendar';
import { ADULT_AGE } from './jobs';
import type { Rng } from './rng';
import { addGrave } from './marks';
import { addEntry } from './chronicle';
import { isFace } from './people';
import { makeVillager } from './state';
import { atLeast, type GameState, type Villager } from './types';
import { BOURG_TAX, hasCouncil, taxRateOf } from './bourg';
import { layerOf, wantsBread, wantsGoods, wantsLuxury } from './layers';
import { LEGACY, legacyMood } from './legacy';
import { WEATHER_EFFECTS } from './weather';

const hasBuilt = (s: GameState, type: string) => s.buildings.some((b) => b.built && b.type === type);

export function happinessTarget(v: Villager, s: GameState): number {
  const day = dayOf(s.tick);
  let h = HAPPY.base + (s.today.hungry ? HAPPY.hungry : HAPPY.fed);
  const layer = layerOf(s, v);
  const clothed = wantsGoods(layer) && !s.today.unclothed;
  // cloth keeps the winter out
  if (seasonOf(day) === 3 && s.today.cold) h += clothed ? HAPPY.cold / 2 : HAPPY.cold;
  // artisans and burghers want cloth and beer; peasants are content without
  if (wantsGoods(layer)) h += (clothed ? NEEDS.happy : -NEEDS.happy) + (s.today.thirsty ? -NEEDS.happy : NEEDS.happy);
  if (v.home === null) h += HAPPY.homeless;
  const chapel = hasBuilt(s, 'chapel');
  if (chapel) h += HAPPY.chapel;
  if (hasBuilt(s, 'well')) h += HAPPY.well;
  // what the story left behind: a bell, a relic, stained glass, reforms
  h += legacyMood(s);
  h += WEATHER_EFFECTS[s.weather].mood;
  // a bourg: the burghers' tax, and their council if they have one
  // a bourg: its council cheers everyone; the burghers want bread and feel the tax they pay
  if (hasCouncil(s)) h += HAPPY.council + (wantsBread(layer) ? BOURG_TAX[taxRateOf(s)].mood : 0);
  if (wantsBread(layer)) h += s.today.breadless ? -NEEDS.happy : NEEDS.happy;
  if (hasBuilt(s, 'church')) h += HAPPY.church;
  // the notables want their luxuries; the prison keeps the streets safe for all
  if (wantsLuxury(layer)) h += (s.today.unspiced ? -1 : 1) * LUXURY.happy + (s.today.paperless ? -1 : 1) * LUXURY.happy + (s.today.furless ? -1 : 1) * LUXURY.happy;
  if (hasBuilt(s, 'prison')) h += LUXURY.prison;
  const deaths = s.recentDeaths.filter((d) => d > day - DAYS_PER_SEASON).length;
  h += Math.max(HAPPY.maxMourning, deaths * HAPPY.perDeath * (hasBuilt(s, 'cemetery') ? HAPPY.cemeteryX : 1));
  return Math.max(0, Math.min(100, h));
}

export const averageHappiness = (s: GameState) =>
  s.villagers.length ? s.villagers.reduce((n, v) => n + v.happiness, 0) / s.villagers.length : 0;

export type DeathCause = 'age' | 'hunger' | 'cold' | 'sickness' | 'misfortune' | 'war';

function remove(s: GameState, v: Villager) {
  const i = s.villagers.indexOf(v);
  if (i >= 0) s.villagers.splice(i, 1);
}

/** Every death goes through here: mourning, alert, chronicle, and the chief's succession flag. */
export function killVillager(s: GameState, v: Villager, cause: DeathCause): void {
  const day = dayOf(s.tick);
  remove(s, v);
  s.recentDeaths.push(day);
  addGrave(s);
  if (seasonOf(day) === 3) { s.winterDeaths.total++; if (cause === 'cold') s.winterDeaths.cold++; }
  if (cause === 'cold') s.stats.coldDeaths++;
  s.alerts.push({ key: cause === 'war' ? 'alert.war.dead' : `alert.death.${cause}`, params: { name: v.name, cause }, day });
  if (v.role === 'chief') { s.flags.chiefDied = true; s.lateChief = v.id; }
  if (v.role) addEntry(s, `chronicle.death.${v.role}`, { name: v.name, cause });
}

/** Someone leaves the hamlet for good (not a death). */
export function departVillager(s: GameState, v: Villager, key = 'alert.departure', params: Record<string, string> = {}): void {
  remove(s, v);
  s.alerts.push({ key, params: { name: v.name, ...params }, day: dayOf(s.tick) });
}

export function dailyPopulation(s: GameState, rng: Rng): void {
  const day = dayOf(s.tick);
  const cold = s.today.cold, hungry = s.today.hungry, well = hasBuilt(s, 'well');
  for (const v of [...s.villagers]) {
    v.happiness += (happinessTarget(v, s) - v.happiness) * 0.1;
    v.hungerDays = hungry ? v.hungerDays + 1 : 0;
    const age = ageYears(v.birthDay, day);
    let cause: DeathCause | null = null;
    const frail = age < COLD_DEATH.frailUnder || age >= COLD_DEATH.frailFrom;
    if (isFace(v)) { /* the story's faces: chance does not kill them (Axel, 02/12) */ }
    else if (age >= OLD_AGE.from && rng.chance((age - OLD_AGE.from) * OLD_AGE.perYear)) cause = 'age';
    else if (v.hungerDays > 0 && rng.chance(Math.min(HUNGER_DEATH.perDay * v.hungerDays, HUNGER_DEATH.max))) cause = 'hunger';
    else if (cold && rng.chance(COLD_DEATH.perDay * (frail ? COLD_DEATH.frailX : 1))) cause = 'cold';
    else if (v.sick && rng.chance(SICKNESS.death * (cold || hungry ? 2 : 1))) cause = 'sickness';
    if (cause) {
      killVillager(s, v, cause);
      continue;
    }
    if (v.sick) {
      if (rng.chance(SICKNESS.recover * (s.flags.relic ? LEGACY.relicRecover : 1) * (s.buildings.some((b) => b.type === 'hospice' && b.built && !b.ruined) ? LEGACY.hospiceRecover : 1))) v.sick = false;
    } else {
      const p = SICKNESS.daily * (cold ? SICKNESS.coldX : 1) * (hungry ? SICKNESS.hungryX : 1) * (well ? SICKNESS.wellX : 1) * (s.flags.healer ? SICKNESS.healerX : 1);
      if (rng.chance(p)) v.sick = true;
    }
  }
}

/** Most newcomers who could settle at the next season: 0 without free beds, food in store (12 a head) and good spirits. */
export function newcomersCap(s: GameState): number {
  const free = housingCapacity(s) - s.villagers.length;
  const mood = averageHappiness(s);
  if (free < NEWCOMERS.freeBeds || mood < NEWCOMERS.minHappiness || s.res.food < NEWCOMERS.foodPerHead * s.villagers.length) return 0;
  return Math.min(free, NEWCOMERS.max, Math.floor((mood - NEWCOMERS.minHappiness) / NEWCOMERS.perPoints) + 1);
}

/** How many would come this spring (0 in other seasons, or to a gloomy or hungry hamlet), before counting the beds. */
export function springNewcomers(s: GameState): number {
  const day = dayOf(s.tick), mood = averageHappiness(s);
  if (seasonOf(day) !== 0 || day < DAYS_PER_YEAR || mood < NEWCOMERS.minHappiness || s.today.hungry || s.res.food <= 0) return 0;
  return Math.min(NEWCOMERS.max, SPRING_NEWCOMERS.base + Math.floor((mood - NEWCOMERS.minHappiness) / NEWCOMERS.perPoints));
}

export function seasonalPopulation(s: GameState, rng: Rng): void {
  const day = dayOf(s.tick);
  const occupants = (id: number) => s.villagers.filter((v) => v.home === id).length;
  const fed = s.res.food > BIRTH.foodPerHead * s.villagers.length;
  if (fed && averageHappiness(s) > BIRTH.minHappiness) {
    for (const mother of [...s.villagers]) {
      const age = ageYears(mother.birthDay, day);
      if (mother.sex !== 'f' || age < BIRTH.minAge || age > BIRTH.maxAge || mother.home === null) continue;
      const hut = s.buildings.find((b) => b.id === mother.home);
      if (!hut || occupants(hut.id) >= (BUILDINGS[hut.type].housing ?? 0)) continue;
      if (!rng.chance(BIRTH.chance)) continue;
      const baby = makeVillager(s, rng, { ageYears: 0 });
      baby.birthDay = day;
      baby.home = mother.home;
      baby.parents = mother.spouse === null ? [mother.id] : [mother.id, mother.spouse];
      if (mother.role === 'chief' || s.villagers.some((p) => p.role === 'chief' && p.id === mother.spouse))
        addEntry(s, 'chronicle.birth.chief', { name: baby.name });
      s.villagers.push(baby);
      s.alerts.push({ key: 'alert.birth', params: { name: baby.name }, day });
    }
  }
  // after each winter, a hamlet doing well is sure to draw newcomers (if it has roofs for them); the other seasons, by chance
  const want = springNewcomers(s);
  const free = housingCapacity(s) - s.villagers.length;
  if (want > 0) {
    const n = Math.min(want, Math.max(0, free));
    for (let i = 0; i < n; i++) s.villagers.push(makeVillager(s, rng, { ageYears: rng.int(16, 41) }));
    if (n) s.alerts.push({ key: 'alert.springNewcomers', params: { n }, day });
    if (n < want) s.alerts.push({ key: 'alert.springNoRoom', params: { n: want - n }, day });
  }
  const cap = seasonOf(day) === 0 && day >= DAYS_PER_YEAR ? 0 : newcomersCap(s);
  if (cap > 0) {
    const n = rng.int(1, cap + 1);
    for (let i = 0; i < n; i++) s.villagers.push(makeVillager(s, rng, { ageYears: rng.int(16, 41) }));
    s.alerts.push({ key: 'alert.newcomers', params: { n }, day });
  }
  for (const v of [...s.villagers]) {
    // the chief and the story's faces never leave out of gloom
    if (v.role !== null || ageYears(v.birthDay, day) < ADULT_AGE || v.happiness >= DEPARTURE.below) continue;
    if (!rng.chance(DEPARTURE.chance)) continue;
    departVillager(s, v);
  }
}
