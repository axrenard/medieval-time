import type { ChoiceDef, Cond, Effect, EventDef, SubjectKind } from '../content/eventTypes';
import { BUILDINGS } from '../content/buildings';
import { VILLAGE_NOTABLES } from '../content/names';
import { findSpot } from './build';
import { buffActive } from './buffs';
import { spill } from './economy';
import { addEntry } from './chronicle';
import { ageYears, dayOf, DAYS_PER_YEAR, seasonOf } from './calendar';
import { ADULT_AGE, workforce } from './jobs';
import { byRole, chief, childrenOf, crown, isFace, isFamily, wiseWoman } from './people';
import { averageHappiness, departVillager, killVillager } from './population';
import type { Rng } from './rng';
import { housingCapacity } from './housing';
import { placeMark } from './marks';
import { burnHomes, pillage } from './ruins';
import { reputation, schoolOpen } from './legacy';
import { innOpen, ROAD } from './road';
import { MARKET, MARKET_GOODS } from './market';
import { addRelation, battle, BRIGANDS, LORD_STRENGTH, ourStrength, taxAmount } from './strength';
import { gainLand, loseLand } from './territory';
import { settleRevolt, villageStrength, villagesOf } from './domain';

const calmVillages = (s: GameState) => villagesOf(s).filter((v) => !v.revolt);
import { ARMY, soldiers, warAsked } from './army';
import { campaignStep, sackTown, settleTownRevolt, siegeDefense } from './war';
import { makeVillager } from './state';
import { RANKS, type GameState, type PendingEvent, type Role, type Villager } from './types';
import { addVoice, electionWon } from './voices';
import { joinHanse } from './hanse';

export const MIN_GAP_DAYS = 4;
export const DAILY_CHANCE = 0.4;
export const DEFAULT_COOLDOWN = 64;
export const LEVY_DAYS = 8;
const ROLES: Role[] = ['chief', 'elder', 'ambitious', 'carpenter', 'friar', 'miller', 'smith', 'priest', 'merchant', 'healer', 'rogue'];
/** The band at the ford: Garin's, if he was shamed or spared, else another's (Garin's arc). */
export const BAND = { garin: 'Garin le Borgne', other: 'Foulques la Balafre' };

const day = (s: GameState) => dayOf(s.tick);
const alive = (s: GameState, id: number | null) => id !== null && (s.villagers.some((v) => v.id === id) || s.away.some((v) => v.id === id));

/** Hook for choices built from the state (the succession), set by succession.ts. */
export const dynamicChoices: { succession?: (s: GameState) => ChoiceDef[] } = {};

function subjects(s: GameState, kind: SubjectKind): Villager[] {
  const d = day(s);
  const age = (v: Villager) => ageYears(v.birthDay, d);
  if (kind === 'randomChild') return s.villagers.filter((v) => age(v) < ADULT_AGE);
  if (kind === 'randomAdult') return workforce(s).filter((v) => v.role === null);
  const c = chief(s);
  return c ? childrenOf(s, c.id).filter((v) => !v.educated && age(v) >= 7 && age(v) <= 9) : [];
}

export function neighborsFor(s: GameState, kind: NonNullable<EventDef['neighbor']>) {
  return s.neighbors.filter((n) => !n.absorbed).filter((n) => kind === 'random' || (kind === 'hostile' && n.relation <= -20) || (kind === 'friendly' && n.relation >= 20)
    || (kind === 'ally' && n.allied) || (kind === 'overlord' && n.id === s.vassalOf));
}

function holds(s: GameState, c: Cond): boolean {
  const d = day(s);
  if ('season' in c) return c.season.includes(seasonOf(d));
  if ('minDay' in c) return d >= c.minDay;
  if ('res' in c) return (c.gte === undefined || s.res[c.res] >= c.gte) && (c.lte === undefined || s.res[c.res] <= c.lte);
  if ('flag' in c) return !!s.flags[c.flag] === c.is;
  if ('pop' in c) return (c.pop.gte === undefined || s.villagers.length >= c.pop.gte) && (c.pop.lte === undefined || s.villagers.length <= c.pop.lte);
  if ('mood' in c) { const m = averageHappiness(s); return (c.mood.gte === undefined || m >= c.mood.gte) && (c.mood.lte === undefined || m <= c.mood.lte); }
  if ('built' in c) return s.buildings.some((b) => b.built && b.type === c.built) === (c.is ?? true);
  if ('freeBeds' in c) return housingCapacity(s) - s.villagers.length >= c.freeBeds;
  if ('site' in c) return s.buildings.some((b) => !b.built && !b.ruined && (c.site === 'any' || b.type === c.site));
  if ('alive' in c) return (byRole(s, c.alive) !== null) === (c.is ?? true);
  if ('rank' in c) return RANKS.indexOf(s.rank) >= RANKS.indexOf(c.rank);
  if ('chiefTrait' in c) return !!chief(s)?.traits.includes(c.chiefTrait);
  if ('sickAny' in c) return s.villagers.some((v) => v.sick) === c.sickAny;
  if ('lordRelation' in c) return (c.lordRelation.gte === undefined || s.lord.relation >= c.lordRelation.gte) && (c.lordRelation.lte === undefined || s.lord.relation <= c.lordRelation.lte);
  if ('vassal' in c) return (s.vassalOf !== null) === c.vassal;
  if ('lordTemper' in c) return s.lord.temper === c.lordTemper;
  if ('soldiers' in c) return soldiers(s).length >= c.soldiers.gte;
  if ('captain' in c) return !!byRole(s, 'captain');
  if ('wise' in c) return !!wiseWoman(s);
  if ('grudge' in c) return (s.grudge ?? 0) >= c.grudge;
  if ('against' in c) return s.kingdom?.campaign?.town === c.against;
  if ('school' in c) return schoolOpen(s) === c.school;
  if ('election' in c) return electionWon(s) === c.election;
  if ('belowRank' in c) return RANKS.indexOf(s.rank) < RANKS.indexOf(c.belowRank);
  if ('villageWeaker' in c) { const v = s.kingdom?.villages.find((x) => x.id === s.events.pending?.village); return !!v && ourStrength(s) >= villageStrength(v); }
  if ('outmatchOverlord' in c) { const o = s.neighbors.find((n) => n.id === s.vassalOf); return !!o && ourStrength(s) >= o.strength; }
  return c.weather.includes(s.weather);
}

export { holds };

/**
 * Offers to settle follow the people's mood (Axel's rule): x 2 x happiness / 100, so as usual at 50, rarer when gloomy
 * (never under a quarter), up to twice as likely when everyone is happy. It also brings them back sooner.
 */
export const WELCOME = { min: 0.25 };
export const welcomeBoost = (s: GameState) => Math.max(WELCOME.min, (2 * averageHappiness(s)) / 100) * reputation(s) * (innOpen(s) ? ROAD.innWelcome : 1);
/** The weight of an event in the daily draw. */
export const eventWeight = (s: GameState, def: EventDef) => def.weight * (def.welcoming ? welcomeBoost(s) : 1);

export function eligible(s: GameState, def: EventDef): boolean {
  if (def.forced) return false;
  const last = s.events.history[def.id];
  if (last !== undefined && (def.once || day(s) - last < (def.cooldown ?? DEFAULT_COOLDOWN) / (def.welcoming ? welcomeBoost(s) : 1))) return false;
  if (def.subject && !subjects(s, def.subject).length) return false;
  if (def.neighbor && !neighborsFor(s, def.neighbor).length) return false;
  if (def.village && !calmVillages(s).length) return false;
  // a hamlet only hears from its lord (an overlord, after a lost war, still makes demands)
  if (def.neighbor && def.neighbor !== 'overlord' && s.rank === 'hamlet') return false;
  return def.when.every((c) => holds(s, c));
}

/** The choices the player sees: dynamic ones, and those not reserved to another kind of chief. */
export function choicesOf(s: GameState, def: EventDef): ChoiceDef[] {
  const all = def.dynamic ? dynamicChoices[def.dynamic]?.(s) ?? [] : def.choices;
  return all.filter((c) => (c.requires ?? []).every((r) => !('chiefTrait' in r || 'alive' in r || 'built' in r || 'flag' in r || 'wise' in r || 'against' in r) || holds(s, r)));
}

export const choiceAllowed = (s: GameState, _def: EventDef, choice: ChoiceDef) => (choice.requires ?? []).every((r) => holds(s, r));

export function textParams(s: GameState, ev: PendingEvent): Record<string, string> {
  const p: Record<string, string> = { hamlet: s.hamletName, subject: '' };
  for (const r of ROLES) p[r] = byRole(s, r)?.name ?? '';
  p.elder = wiseWoman(s)?.name ?? ''; // after Ermengarde, Bertille speaks in her events
  if (ev.subject !== null) p.subject = findAnywhere(s, ev.subject)?.name ?? '';
  p.lord = s.lord.name;
  p.band = s.flags.garin_band ? BAND.garin : BAND.other;
  const n = s.neighbors.find((x) => x.id === ev.neighbor);
  p.neighbor = n?.name ?? '';
  p.neighborChief = n?.chief ?? '';
  p.tax = String(taxAmount(s).gold);
  p.village = s.kingdom?.villages.find((v) => v.id === ev.village)?.name ?? '';
  // the town at war with us: the one we march on, or the one at our walls
  const foe = s.kingdom?.campaign?.town ?? s.kingdom?.besieger ?? s.kingdom?.sack ?? s.kingdom?.rebel;
  p.town = (foe && s.kingdom?.towns.find((t) => t.kind === foe)?.name) ?? '';
  return p;
}

const REVOLTS = ['revolt', 'village_revolt', 'burghers_riot'];
const open = (s: GameState, id: string, subject: number | null, neighbor: number | null = null, village?: number) => {
  if (REVOLTS.includes(id)) s.stats.revolts++;
  s.events.pending = { id, subject, choice: null, outcome: null, neighbor, ...(village !== undefined ? { village } : {}) };
};

/** Once a day: due follow-ups first, then maybe a random event. */
export function dailyEvents(s: GameState, rng: Rng, defs: EventDef[]): void {
  if (s.events.pending || s.ended) return;
  const d = day(s);
  const due = s.events.scheduled.filter((e) => e.day <= d).sort((a, b) => a.day - b.day);
  for (const e of due) {
    s.events.scheduled.splice(s.events.scheduled.indexOf(e), 1);
    if (e.subject !== null && !alive(s, e.subject)) continue; // its subject is gone: the story moves on
    if (e.village !== undefined && !s.kingdom?.villages.some((v) => v.id === e.village)) continue; // that village is no longer ours
    const def = defs.find((d) => d.id === e.id);
    if (def && !def.when.every((c) => holds(s, c))) continue; // no longer makes sense (someone died, things changed)
    let neighbor = e.neighbor;
    if (def?.neighbor) {
      const fits = neighborsFor(s, def.neighbor);
      if (neighbor !== null && !fits.some((n) => n.id === neighbor)) continue; // that neighbour is no longer the right one
      if (neighbor === null) { if (!fits.length) continue; neighbor = rng.pick(fits).id; }
    }
    open(s, e.id, e.subject, neighbor, e.village);
    return;
  }
  if (buffActive(s, 'chiefRest') || d - s.events.lastRandomDay < MIN_GAP_DAYS || !rng.chance(DAILY_CHANCE)) return;
  const pool = defs.filter((def) => eligible(s, def)).sort((a, b) => b.weight - a.weight);
  if (!pool.length) return;
  const weight = (def: EventDef) => eventWeight(s, def);
  let r = rng.next() * pool.reduce((n, def) => n + weight(def), 0);
  const def = pool.find((x) => (r -= weight(x)) < 0) ?? pool[pool.length - 1];
  const subject = def.subject ? rng.pick(subjects(s, def.subject)).id : null;
  const neighbor = def.neighbor ? rng.pick(neighborsFor(s, def.neighbor)).id : null;
  open(s, def.id, subject, neighbor, def.village ? rng.pick(calmVillages(s)).id : undefined);
  s.events.lastRandomDay = d;
}

/** An event the game requires (succession, revolt, rank): now, or as soon as the current one is closed. */
export function trigger(s: GameState, id: string, subject: number | null = null, neighbor: number | null = null, village?: number): void {
  if (s.events.pending) s.events.scheduled.push({ day: day(s), id, subject, neighbor, ...(village !== undefined ? { village } : {}) });
  else open(s, id, subject, neighbor, village);
}

function target(s: GameState, rng: Rng, who: Role | 'subject' | 'random', ev: PendingEvent): Villager | undefined {
  if (who === 'subject') return s.villagers.find((v) => v.id === ev.subject);
  // the misfortune that strikes "a villager" never falls on one of the story's faces
  if (who === 'random') { const pool = workforce(s).filter((v) => !isFace(v)); return pool.length ? rng.pick(pool) : undefined; }
  return byRole(s, who) ?? undefined;
}

const clampMood = (v: Villager, add: number) => { v.happiness = Math.max(0, Math.min(100, v.happiness + add)); };

function apply(s: GameState, rng: Rng, effects: Effect[], ev: PendingEvent): 'then' | 'else' | null {
  let outcome: 'then' | 'else' | null = null;
  const d = day(s);
  for (const e of effects) {
    if ('res' in e) { s.res[e.res] = Math.max(0, s.res[e.res] + e.add); if (e.res === 'spice' && e.add > 0) s.stats.spiceBought += e.add; if (e.add > 0) spill(s); }
    else if ('mood' in e) s.villagers.forEach((v) => clampMood(v, e.mood));
    else if ('moodOf' in e) { const v = byRole(s, e.moodOf); if (v) clampMood(v, e.add); }
    else if ('flag' in e) s.flags[e.flag] = e.set;
    else if ('grudge' in e) s.grudge = Math.max(0, (s.grudge ?? 0) + e.grudge);
    else if ('voice' in e) addVoice(s, e.voice, e.add);
    else if ('hanse' in e) joinHanse(s, e.hanse === 'secret');
    else if ('plague' in e) {
      const n = e.plague - (s.buildings.some((b) => b.type === 'hospice' && b.built && !b.ruined) ? 1 : 0);
      for (let k = 0; k < n; k++) { const v = target(s, rng, 'random', ev); if (v) killVillager(s, v, 'misfortune'); }
    }
    else if ('ruin' in e) {
      const b = s.buildings.find((x) => x.type === e.ruin && x.built && !x.ruined);
      if (b) { b.ruined = true; b.built = false; b.progress = 0; }
    }
    else if ('rent' in e) {
      const rents = (s.rents ??= {});
      if (e.gold) rents[e.rent] = { gold: e.gold, ...(e.of ? { of: e.of } : {}) }; else delete rents[e.rent];
    }
    else if ('unlock' in e) {
      if (!s.flags[`unlock_${e.unlock}`]) s.alerts.push({ key: 'alert.unlock', params: { building: e.unlock }, day: d });
      s.flags[`unlock_${e.unlock}`] = true;
    }
    else if ('promote' in e) {
      if (s.rank !== 'hamlet') continue;
      s.rank = 'village';
      addEntry(s, 'chronicle.rank.village', { hamlet: s.hamletName });
      s.events.scheduled.push({ day: d, id: 'rank_village', subject: null, neighbor: null });
    }
    else if ('later' in e) s.events.scheduled.push({ day: d + e.days, id: e.later, subject: ev.subject, neighbor: ev.neighbor });
    else if ('kill' in e) { const v = target(s, rng, e.kill, ev); if (v) killVillager(s, v, 'misfortune'); }
    else if ('passOn' in e) {
      const old = byRole(s, 'elder');
      if (old) killVillager(s, old, 'age');
      const next = wiseWoman(s);
      if (next) addEntry(s, 'chronicle.healer.takes', { name: next.name, elder: old?.name ?? '' });
    }
    else if ('settle' in e) {
      if (byRole(s, e.settle)) continue;
      const n = VILLAGE_NOTABLES[e.settle];
      const v = makeVillager(s, rng, { ageYears: n.age, sex: n.sex, name: n.name, role: e.settle });
      s.villagers.push(v);
      // the priest gets a hut of his own, given by the village
      const p = e.settle === 'priest' ? findSpot(s, 'hut', true) : null;
      if (p) { const hut = { id: s.nextId++, type: 'hut' as const, x: p.x, y: p.y, built: true, progress: BUILDINGS.hut.workDays }; s.buildings.push(hut); v.home = hut.id; }
    }
    else if ('arrive' in e) {
      for (let i = 0; i < e.arrive; i++) s.villagers.push(makeVillager(s, rng, { ageYears: rng.int(16, 41) }));
      s.alerts.push({ key: 'alert.arrival', params: { n: e.arrive }, day: d });
    }
    else if ('leave' in e) {
      const v = target(s, rng, e.leave, ev);
      if (v?.role) s.flags[`left_${v.role}`] = true; // a face gone for good: loading the game must not bring them back
      if (v) departVillager(s, v);
    }
    else if ('traitTo' in e) { const v = target(s, rng, e.traitTo, ev); if (v && !v.traits.includes(e.trait)) v.traits.push(e.trait); }
    else if ('cure' in e) s.villagers.filter((v) => v.sick).slice(0, e.cure).forEach((v) => (v.sick = false));
    else if ('sicken' in e) {
      for (let i = 0; i < e.sicken; i++) { const healthy = s.villagers.filter((v) => !v.sick); if (healthy.length) rng.pick(healthy).sick = true; }
    }
    else if ('sickenRole' in e) { const v = byRole(s, e.sickenRole); if (v) v.sick = true; }
    else if ('buff' in e) { s.buffs = s.buffs.filter((b) => b.id !== e.buff); s.buffs.push({ id: e.buff, until: d + e.days }); }
    else if ('mark' in e) placeMark(s, e.mark);
    else if ('chance' in e) {
      outcome = rng.chance(e.chance) ? 'then' : 'else';
      outcome = apply(s, rng, outcome === 'then' ? e.then : e.otherwise ?? [], ev) ?? outcome;
    }
    else if ('when' in e) {
      const ok = e.when.every((c) => holds(s, c));
      outcome = ok ? 'then' : 'else';
      outcome = apply(s, rng, ok ? e.then : e.otherwise ?? [], ev) ?? outcome;
    }
    else if ('crown' in e) {
      const v = target(s, rng, e.crown, ev);
      if (v) { crown(s, v); s.stats.successions++; if (e.crown !== 'subject') s.events.scheduled = s.events.scheduled.filter((x) => x.id !== 'succession_regency_end'); }
    }
    // a chief chosen at a succession ends any regency still running
    else if ('crownId' in e) { const v = s.villagers.find((x) => x.id === e.crownId); if (v) { crown(s, v); s.stats.successions++; s.events.scheduled = s.events.scheduled.filter((x) => x.id !== 'succession_regency_end'); } }
    else if ('regencyFor' in e) { if (openRegency(s, e.regencyFor)) outcome = 'else'; } // 'else': the child rules alone
    else if ('educate' in e) {
      const v = findAnywhere(s, ev.subject);
      if (v) { if (!v.traits.includes(e.educate)) v.traits.push(e.educate); v.educated = true; }
    }
    else if ('sendAway' in e) {
      const v = s.villagers.find((x) => x.id === ev.subject);
      if (v) { s.villagers.splice(s.villagers.indexOf(v), 1); v.home = null; v.job = null; v.work = null; s.away.push(v); }
    }
    else if ('relation' in e) {
      const target = e.relation === 'lord' ? s.lord : s.neighbors.find((n) => n.id === ev.neighbor);
      if (target && 'set' in e) target.relation = Math.max(-100, Math.min(100, e.set));
      else if (target && 'add' in e) addRelation(target, e.add);
    }
    else if ('land' in e) {
      const got = e.land > 0 ? gainLand(s, e.land, 'common') : loseLand(s, -e.land, ev.neighbor ?? 'common');
      if (got) addEntry(s, e.land > 0 ? 'chronicle.land.gained' : 'chronicle.land.lost', { n: got });
    }
    else if ('landFromNeighbor' in e) {
      const got = ev.neighbor === null ? 0 : gainLand(s, e.landFromNeighbor, ev.neighbor) || gainLand(s, e.landFromNeighbor, 'common');
      if (got) addEntry(s, 'chronicle.land.gained', { n: got });
    }
    else if ('pillage' in e) pillage(s, rng, e.pillage);
    else if ('fire' in e) burnHomes(s, rng, e.fire);
    else if ('market' in e) for (const r of MARKET_GOODS) { const m = (s.market ??= { prices: {}, sales: 0 }); m.prices[r] = Math.max(MARKET.floor, (m.prices[r] ?? 1) * e.market); }
    else if ('village' in e) { if (ev.village !== undefined) settleRevolt(s, ev.village, e.village, rng); }
    else if ('battle' in e) {
      const enemy = e.battle === 'lord' ? LORD_STRENGTH : e.battle === 'brigands' ? BRIGANDS : s.neighbors.find((n) => n.id === ev.neighbor)?.strength ?? 0;
      const won = battle(s, rng, enemy);
      apply(s, rng, won ? e.then : e.otherwise ?? [], ev);
      outcome = won ? 'then' : 'else'; // the battle decides what the player reads, not what came after it
    }
    else if ('vassal' in e) {
      const n = s.neighbors.find((x) => x.id === (e.vassal ? ev.neighbor : s.vassalOf));
      if (e.vassal && n && s.vassalOf === null) { s.vassalOf = n.id; addEntry(s, 'chronicle.vassal', { neighbor: n.name }); }
      if (!e.vassal && n) { s.vassalOf = null; addEntry(s, 'chronicle.liberation', { neighbor: n.name }); }
    }
    else if ('ally' in e) {
      const n = s.neighbors.find((x) => x.id === ev.neighbor);
      if (n && n.allied !== e.ally) { n.allied = e.ally; addEntry(s, e.ally ? 'chronicle.ally' : 'chronicle.ally.broken', { neighbor: n.name }); }
    }
    else if ('tax' in e) {
      const due = Math.floor(taxAmount(s)[e.tax] * (e.share ?? 1));
      if (s.res[e.tax] < due) addRelation(s.lord, -20);
      s.res[e.tax] = Math.max(0, s.res[e.tax] - due);
      if (s.market) s.market.sales = 0;
    }
    else if ('levy' in e) {
      // men only, and never the chief's own family
      const men = workforce(s).filter((v) => v.role === null && v.sex === 'm' && !isFamily(s, v)).slice(0, e.levy);
      for (const v of men) { s.villagers.splice(s.villagers.indexOf(v), 1); v.home = null; v.job = null; v.work = null; v.levy = d + LEVY_DAYS; s.away.push(v); }
      if (men.length) s.events.scheduled.push({ day: d + LEVY_DAYS, id: 'levy_return', subject: null, neighbor: null });
    }
    else if ('levyReturn' in e) {
      for (const v of s.away.filter((x) => x.levy !== undefined && x.levy <= d && !x.war)) { s.away.splice(s.away.indexOf(v), 1); v.levy = undefined; s.villagers.push(v); }
    }
    else if ('warLevy' in e) {
      // half the soldiers (at least two) leave for the king's war, with their arms
      const men = soldiers(s).slice(0, warAsked(s));
      for (const v of men) { s.villagers.splice(s.villagers.indexOf(v), 1); v.home = null; v.levy = d + ARMY.war.days; v.war = true; s.away.push(v); }
      if (men.length) s.events.scheduled.push({ day: d + ARMY.war.days, id: 'royal_war_return', subject: null, neighbor: null });
    }
    else if ('warReturn' in e) {
      for (const v of s.away.filter((x) => x.war && (x.levy ?? 0) <= d)) {
        s.away.splice(s.away.indexOf(v), 1);
        delete v.war; v.levy = undefined;
        if (!isFace(v) && rng.chance(ARMY.war.death)) { killVillager(s, v, 'war'); addEntry(s, 'chronicle.war.dead', { name: v.name, lord: s.lord.name }); continue; }
        s.res.gold += ARMY.war.booty;
        s.villagers.push(v);
      }
    }
    else if ('campaign' in e) { const won = campaignStep(s, rng, e.campaign); if (won !== null) outcome = won ? 'then' : 'else'; }
    else if ('villageMood' in e || 'villagePop' in e) {
      const v = s.kingdom?.villages.find((x) => x.id === ev.village);
      if (v && 'villageMood' in e) v.mood = Math.max(0, Math.min(100, v.mood + e.villageMood));
      if (v && 'villagePop' in e) v.pop = Math.max(3, Math.min(30, v.pop + e.villagePop));
    }
    else if ('siegeDefense' in e) outcome = siegeDefense(s, rng, e.siegeDefense) ? 'then' : 'else';
    else if ('sack' in e) sackTown(s, e.sack);
    else if ('townRevolt' in e) { const won = settleTownRevolt(s, rng, e.townRevolt); if (won !== null) outcome = won ? 'then' : 'else'; }
    else if ('warFee' in e) s.res.gold = Math.max(0, s.res.gold - ARMY.war.fee * warAsked(s));
    else if ('teachChildren' in e) {
      for (const v of s.villagers) if (ageYears(v.birthDay, d) < ADULT_AGE && !v.traits.includes(e.teachChildren)) v.traits.push(e.teachChildren);
    }
    else if ('comeBack' in e) {
      const v = s.away.find((x) => x.id === ev.subject);
      if (v) { s.away.splice(s.away.indexOf(v), 1); s.villagers.push(v); }
    }
  }
  return outcome;
}

const findAnywhere = (s: GameState, id: number | null) =>
  id === null ? undefined : s.villagers.find((v) => v.id === id) ?? s.away.find((v) => v.id === id);

/** A regent (the late chief's spouse, else Ermengarde, else Anselme, else the eldest adult) rules until the heir is 14. */
function openRegency(s: GameState, heirId: number): boolean {
  const heir = s.villagers.find((v) => v.id === heirId);
  if (!heir) return false;
  const d = day(s);
  const adult = (v: Villager | null | undefined) => !!v && v.id !== heir.id && ageYears(v.birthDay, d) >= ADULT_AGE;
  const late = s.lateChief;
  const spouse = s.villagers.find((v) => late !== null && v.spouse === late);
  const regent = [spouse, byRole(s, 'elder'), byRole(s, 'friar')].find(adult)
    ?? s.villagers.filter(adult).sort((a, b) => a.birthDay - b.birthDay)[0];
  if (!regent) { crown(s, heir); return true; } // nobody else: the child rules
  crown(s, regent, 'chronicle.regency');
  const wait = Math.max(1, (ADULT_AGE - ageYears(heir.birthDay, d)) * DAYS_PER_YEAR);
  s.events.scheduled = s.events.scheduled.filter((e) => e.id !== 'succession_regency_end'); // a new regency replaces the old
  s.events.scheduled.push({ day: d + wait, id: 'succession_regency_end', subject: heir.id, neighbor: null });
  return false;
}

/** Applies the player's choice once; the result stays on screen until dismiss(). */
export { apply as applyEffects };

export function resolve(s: GameState, rng: Rng, defs: EventDef[], choiceId: string): void {
  const ev = s.events.pending;
  if (!ev || ev.choice !== null) return;
  const def = defs.find((d) => d.id === ev.id);
  const choice = def && choicesOf(s, def).find((c) => c.id === choiceId);
  if (!def || !choice || !choiceAllowed(s, def, choice)) return;
  ev.choice = choiceId;
  const params = textParams(s, ev); // names as they were when the choice was made
  ev.outcome = apply(s, rng, choice.effects, ev);
  // For the result text: a name from before the choice if there was one (the dead stay named), else from after (the new chief).
  const after = textParams(s, ev);
  ev.params = Object.fromEntries(Object.keys(after).map((k) => [k, params[k] || after[k]]));
  s.events.history[ev.id] = day(s);
  if (choice.chronicle) addEntry(s, `chronicle.${ev.id}.${choiceId}`, params);
}

export function dismiss(s: GameState): void {
  if (s.events.pending?.choice !== null) s.events.pending = null;
}
