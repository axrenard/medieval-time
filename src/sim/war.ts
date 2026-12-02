// War on the towns of the kingdom (from the rank of town, with the arsenal): a campaign told in three stages
// (preparation, battle, siege), each an event with its choices. A free town beaten pays tribute; beaten again, or after
// two years of tribute, it is dominated. A defeat may bring the enemy to our walls. Taking the capital makes the chief king.
import { ARMY, hasArsenal, soldiers, villageMen } from './army';
import { dayOf, DAYS_PER_SEASON, DAYS_PER_YEAR } from './calendar';
import type { ActionResult } from './diplomacy';
import { trigger } from './events';
import { TOWNS, townOf } from './kingdom';
import { byRole, chief, isFace } from './people';
import type { Rng } from './rng';
import { pillage } from './ruins';
import { addRelation, ourStrength } from './strength';
import { atLeast, type GameState, type TownKind } from './types';
import { inHanse } from './hanse';

export const WAR = {
  captain: 5, fortDominated: 10,
  engines: { k: 1.2, wood: 40, tools: 10 }, mercenaries: { gold: 150, strength: 10 },
  tribute: { tribute: 40, dominated: 80 }, tributeDays: 2 * DAYS_PER_YEAR,
  kingAnger: { town: -15, capital: -100 },
  death: { defeat: 1 / 3, assault: 1 / 4, starve: 1 / 10 }, starveFood: 60,
  strikeBack: { chance: 0.5, days: DAYS_PER_SEASON, k: 0.8, ransom: 100 },
  /** Garin's band marching with the army; the bell melted down for arms, at our walls */
  garin: 15, bell: 1.5,
  /** the sack (M3): half the town's riches, its tribute x0.75 (sacked) or x1.25 (spared), the soldiers' bonus */
  sack: { share: 0.5, sacked: 0.75, spared: 1.25, bonus: 60 },
  /** years a town with a grudge bears it without a new conquest, by its grudge (1: taken by force, 2: sacked) */
  revoltYears: [0, 3, 2], appease: 100,
};
// garin: his band joins; keys: Thibaut's postern (no siege); hero: Aldric's oath or Bertrand's breach (the faces' arcs, M2)
export type CampaignStep = 'fast' | 'engines' | 'mercenaries' | 'charge' | 'hold' | 'ruse' | 'assault' | 'starve' | 'negotiate' | 'garin' | 'keys' | 'hero';

const day = (s: GameState) => dayOf(s.tick);
export const campaignOf = (s: GameState) => s.kingdom?.campaign ?? null;
/** The soldiers marching with the campaign. */
export const marching = (s: GameState) => s.away.filter((v) => v.campaign);
const dominated = (s: GameState, kind: TownKind) => s.kingdom?.towns.some((t) => t.kind === kind && t.status === 'dominated') ?? false;

/** The men the chief sends to war (Axel, 02/12): those kept at home defend the town. */
export type WarParty = { soldiers: number; guards: number };
/** Who may march: the soldiers and the guards, never a face (they lead their own charge, they do not march in the ranks, M2). */
const ready = (s: GameState, job: 'soldier' | 'guard') => s.villagers.filter((v) => v.job === job && !isFace(v));
export const warReady = (s: GameState): WarParty => ({ soldiers: ready(s, 'soldier').length, guards: ready(s, 'guard').length });
/** What is asked, within what there is: by default every soldier, and no guard. */
export function warParty(s: GameState, send?: WarParty): WarParty {
  const r = warReady(s);
  return { soldiers: Math.max(0, Math.min(r.soldiers, send?.soldiers ?? r.soldiers)), guards: Math.max(0, Math.min(r.guards, send?.guards ?? 0)) };
}

/** Our army in the field (or the one we would send): the soldiers (armed by the arsenal), the guards, the village men, the captain, a dominated fortress. */
export function campaignForce(s: GameState, send?: WarParty): number {
  const c = campaignOf(s);
  const guards = c ? marching(s).filter((v) => v.job === 'guard').length : warParty(s, send).guards;
  const men = c ? marching(s).length - guards : warParty(s, send).soldiers, vm = c ? c.villageMen : villageMen(s);
  const raw = men * (ARMY.soldier + (hasArsenal(s) ? ARMY.arms : 0) + (s.flags.steel ? ARMY.steel : 0)) + guards * ARMY.guard + vm * ARMY.villageMan
    + (byRole(s, 'captain') ? WAR.captain : 0) + (dominated(s, 'fort') ? WAR.fortDominated : 0) + (c?.bonus ?? 0);
  return raw * (c?.k ?? 1);
}

/** The town's might; the capital is helped by every town still free. */
export function enemyForce(s: GameState, kind: TownKind): number {
  const t = townOf(s, kind);
  const help = kind === 'capital' ? s.kingdom!.towns.filter((x) => x.kind !== 'capital' && x.status === 'free').reduce((n, x) => n + x.strength / 2, 0) : 0;
  // Ysabeau's steel given to the king: every town of the realm forges it now
  return (t.strength + help) * (s.flags.steel_shared ? 1.1 : 1);
}

export function startCampaign(s: GameState, kind: TownKind, send?: WarParty): ActionResult {
  if (!s.kingdom || !atLeast(s.rank, 'city') || s.rank === 'kingdom') return { ok: false, reason: 'rank' };
  if (!hasArsenal(s)) return { ok: false, reason: 'arsenal' };
  if (campaignOf(s)) return { ok: false, reason: 'busy' };
  if (townOf(s, kind).status === 'dominated') return { ok: false, reason: 'dominated' };
  // the league's towns do not fight one another (M5)
  if (kind === 'port' && inHanse(s)) return { ok: false, reason: 'hanse' };
  const p = warParty(s, send);
  if (p.soldiers < ARMY.war.minSoldiers) return { ok: false, reason: 'soldiers' };
  const men = [...ready(s, 'soldier').slice(0, p.soldiers), ...ready(s, 'guard').slice(0, p.guards)];
  const d = day(s);
  for (const v of men) { s.villagers.splice(s.villagers.indexOf(v), 1); v.home = null; v.campaign = true; s.away.push(v); }
  s.kingdom.campaign = { town: kind, depart: d, arrive: d + TOWNS[kind].roadDays, villageMen: villageMen(s), bonus: 0, k: 1, stage: 'march' };
  addRelation(s.lord, kind === 'capital' ? WAR.kingAnger.capital : WAR.kingAnger.town);
  s.chronicle.push({ day: d, key: 'chronicle.campaign', params: { hamlet: s.hamletName, town: townOf(s, kind).name } });
  trigger(s, 'campaign_prepare');
  return { ok: true };
}

/** The soldiers come home (some may have fallen: each with that chance). */
function homecoming(s: GameState, rng: Rng, death: number): number {
  let dead = 0;
  for (const v of marching(s)) {
    s.away.splice(s.away.indexOf(v), 1);
    delete v.campaign;
    if (!isFace(v) && rng.chance(death)) { dead++; s.recentDeaths.push(day(s)); s.alerts.push({ key: 'alert.war.dead', params: { name: v.name }, day: day(s) }); continue; }
    s.villagers.push(v);
  }
  if (s.kingdom) delete s.kingdom.campaign;
  return dead;
}

/** A town beaten: tributary, or dominated if it already paid; the capital: the crown. */
function victory(s: GameState, kind: TownKind, onlyTribute = false): void {
  const t = townOf(s, kind), d = day(s);
  s.kingdom!.lastConquest = d;
  if (kind === 'capital' && !onlyTribute) return crown(s);
  if (t.status === 'free' || onlyTribute) { t.status = 'tribute'; t.tributeSince ??= d; }
  else t.status = 'dominated';
  t.relation = Math.min(t.relation, -20);
  s.chronicle.push({ day: d, key: `chronicle.town.${t.status}`, params: { hamlet: s.hamletName, town: t.name } });
}

/** The capital taken: the chief is king, the town is the heart of a kingdom. */
export function crown(s: GameState): void {
  const d = day(s), capital = townOf(s, 'capital');
  capital.status = 'dominated';
  s.rank = 'kingdom';
  s.chronicle.push({ day: d, key: 'chronicle.rank.kingdom', params: { hamlet: s.hamletName, chief: chief(s)?.name ?? '', lord: s.lord.name, town: capital.name } });
  trigger(s, 'rank_kingdom');
}

/** One stage of the campaign, as chosen; true/false: won or lost (what the player reads), null: nothing to tell. */
export function campaignStep(s: GameState, rng: Rng, how: CampaignStep): boolean | null {
  const c = campaignOf(s);
  if (!c) return null;
  if (how === 'engines') { if (s.res.wood >= WAR.engines.wood && s.res.tools >= WAR.engines.tools) { s.res.wood -= WAR.engines.wood; s.res.tools -= WAR.engines.tools; c.k = WAR.engines.k; } return null; }
  if (how === 'mercenaries') { if (s.res.gold >= WAR.mercenaries.gold) { s.res.gold -= WAR.mercenaries.gold; c.bonus += WAR.mercenaries.strength; } return null; }
  if (how === 'fast') { c.arrive = Math.max(c.depart + 1, c.arrive - 2); return null; }
  if (how === 'garin') { c.bonus += WAR.garin; return null; }
  // the town falls at once, nobody of ours dead (the hero's own death is the event's)
  if (how === 'keys' || how === 'hero') { const kind = c.town; homecoming(s, rng, 0); victory(s, kind); return true; }
  if (how === 'charge' || how === 'hold' || how === 'ruse') {
    const ours = campaignForce(s), theirs = enemyForce(s, c.town);
    const k = how === 'charge' ? (ours > theirs ? 1.2 : 0.85) : how === 'hold' ? (ours < theirs ? 1.15 : 0.95) : 1.15;
    const won = ours * k * (0.8 + 0.4 * rng.next()) > theirs * (0.8 + 0.4 * rng.next());
    if (won) { c.stage = 'siege'; trigger(s, 'campaign_siege'); return true; }
    const kind = c.town;
    homecoming(s, rng, WAR.death.defeat);
    s.chronicle.push({ day: day(s), key: 'chronicle.campaign.lost', params: { hamlet: s.hamletName, town: townOf(s, kind).name } });
    if (rng.chance(WAR.strikeBack.chance)) { s.kingdom!.besieger = kind; s.events.scheduled.push({ day: day(s) + WAR.strikeBack.days, id: 'town_siege', subject: null, neighbor: null }); }
    return false;
  }
  // the siege
  const kind = c.town;
  if (how === 'starve') s.res.food = Math.max(0, s.res.food - WAR.starveFood);
  homecoming(s, rng, how === 'assault' ? WAR.death.assault : how === 'starve' ? WAR.death.starve : 0);
  victory(s, kind, how === 'negotiate');
  // taken by force: a grudge, and the soldiers want their share (M3)
  const t = townOf(s, kind);
  if (kind !== 'capital' && how !== 'negotiate') { t.resent = Math.max(t.resent ?? 0, 1); s.kingdom!.sack = kind; trigger(s, 'town_sack'); }
  return true;
}

/** The enemy before our walls: held, or bought off. */
export function siegeDefense(s: GameState, rng: Rng, how: 'hold' | 'ransom' | 'bell'): boolean {
  const kind = s.kingdom?.besieger;
  if (s.kingdom) delete s.kingdom.besieger;
  if (how === 'ransom' || !kind) { s.res.gold = Math.max(0, s.res.gold - WAR.strikeBack.ransom); return true; }
  const won = ourStrength(s) * (how === 'bell' ? WAR.bell : 1) * (0.8 + 0.4 * rng.next()) > enemyForce(s, kind) * WAR.strikeBack.k * (0.8 + 0.4 * rng.next());
  if (!won) { pillage(s, rng, 2); s.res.gold = Math.max(0, s.res.gold - WAR.strikeBack.ransom); }
  return won;
}

/** Each day: the army reaches the town it marches on. */
export function dailyWar(s: GameState): void {
  const c = campaignOf(s);
  if (c && c.stage === 'march' && day(s) >= c.arrive) { c.stage = 'battle'; trigger(s, 'campaign_battle'); }
}

/** Each season: the tributes; after two years of tribute, a town is dominated. */
export function seasonalWar(s: GameState): void {
  if (!s.kingdom) return;
  const d = day(s);
  for (const t of s.kingdom.towns) {
    if (t.kind === 'capital') continue;
    if (t.status === 'tribute' && d - (t.tributeSince ?? d) >= WAR.tributeDays) {
      t.status = 'dominated';
      s.chronicle.push({ day: d, key: 'chronicle.town.dominated', params: { hamlet: s.hamletName, town: t.name } });
    }
    if (t.status !== 'free') s.res.gold += Math.round(WAR.tribute[t.status] * (t.tributeK ?? 1));
    // a town with a grudge, held down too long without a new conquest to frighten it, rises (one at a time)
    const since = Math.max(t.tributeSince ?? 0, s.kingdom.lastConquest ?? 0, t.calmed ?? 0);
    const years = WAR.revoltYears[Math.min(2, t.resent ?? 0)];
    if (t.status !== 'free' && years && !s.kingdom.rebel && d - since >= years * DAYS_PER_YEAR) { s.kingdom.rebel = t.kind; trigger(s, 'town_revolt'); }
  }
}

/** The town just taken: sacked (écus, a deeper grudge, less tribute), spared (no grudge, more tribute), or the soldiers paid. */
export function sackTown(s: GameState, how: 'pillage' | 'forbid' | 'bonus'): void {
  const kind = s.kingdom?.sack;
  if (!kind) return;
  delete s.kingdom!.sack;
  const t = townOf(s, kind);
  if (how === 'pillage') { s.res.gold += Math.round(t.wealth * WAR.sack.share); t.resent = (t.resent ?? 0) + 1; t.tributeK = WAR.sack.sacked; }
  else if (how === 'forbid') { t.resent = 0; t.tributeK = WAR.sack.spared; }
  else s.res.gold = Math.max(0, s.res.gold - WAR.sack.bonus);
}

/** A town risen against us: crushed (a battle: lost, it is free), appeased (its grudge eases, the wait starts again), or let go. */
export function settleTownRevolt(s: GameState, rng: Rng, how: 'crush' | 'appease' | 'release'): boolean | null {
  const kind = s.kingdom?.rebel;
  if (!kind) return null;
  delete s.kingdom!.rebel;
  const t = townOf(s, kind), d = day(s);
  const free = () => { t.status = 'free'; t.resent = 0; delete t.tributeSince; delete t.tributeK; t.relation = Math.min(t.relation, -20); s.chronicle.push({ day: d, key: 'chronicle.town.free', params: { hamlet: s.hamletName, town: t.name } }); };
  if (how === 'release') { free(); return null; }
  if (how === 'appease') { s.res.gold = Math.max(0, s.res.gold - WAR.appease); t.resent = Math.max(0, (t.resent ?? 0) - 1); t.calmed = d; return null; }
  const won = ourStrength(s) * (0.8 + 0.4 * rng.next()) > t.strength * (0.8 + 0.4 * rng.next());
  if (won) { t.resent = 0; t.calmed = d; } else free();
  return won;
}

/** What stands between the town and the crown. */
export function kingdomGoal(s: GameState): { id: 'arsenal' | 'towns' | 'capital'; done: boolean; n?: number; of?: number }[] {
  const towns = s.kingdom?.towns.filter((t) => t.kind !== 'capital') ?? [];
  return [
    { id: 'arsenal', done: hasArsenal(s) },
    { id: 'towns', done: towns.every((t) => t.status === 'dominated'), n: towns.filter((t) => t.status === 'dominated').length, of: towns.length },
    { id: 'capital', done: s.rank === 'kingdom' },
  ];
}
