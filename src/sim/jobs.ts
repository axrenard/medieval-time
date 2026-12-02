import { BUILDINGS } from '../content/buildings';
import { ageYears, dayOf } from './calendar';
import { occupancy, rectOf } from './grid';
import { findPath, meet, regionsAround, walkRegions } from './path';
import { atLeast, type Building, type GameState, type Job, type Villager } from './types';

export const JOBS: readonly Job[] = ['builder', 'farmer', 'hunter', 'woodcutter', 'quarrier', 'artisan', 'guard', 'shepherd', 'weaver', 'brewer', 'miner', 'smith', 'miller', 'baker', 'mason', 'furrier', 'papermaker', 'soldier'];
/** The village's trades (hidden in the jobs panel of a hamlet). */
export const VILLAGE_JOBS: readonly Job[] = ['shepherd', 'weaver', 'brewer', 'miner', 'smith', 'miller'];
/** The bourg's trades. */
export const BOURG_JOBS: readonly Job[] = ['baker', 'mason'];
/** A trade shown in the panels: the village's from the rank of village, the bourg's from the rank of bourg. */
/** The town's trades. */
export const CITY_JOBS: readonly Job[] = ['furrier', 'papermaker', 'soldier'];
export const jobOpen = (s: GameState, job: Job) => (CITY_JOBS.includes(job) ? atLeast(s.rank, 'city') : BOURG_JOBS.includes(job) ? atLeast(s.rank, 'bourg') : s.rank !== 'hamlet' || !VILLAGE_JOBS.includes(job));
export const ADULT_AGE = 14;
/** The trades the player staffs. Builders are not one: adults without a trade build while there is a site. */
export const TRADES: readonly Job[] = JOBS.filter((j) => j !== 'builder');
/** When adults run short, food and firewood keep their hands first. */
const KEEP_ORDER: readonly Job[] = ['farmer', 'hunter', 'woodcutter', 'miller', 'quarrier', 'shepherd', 'weaver', 'brewer', 'baker', 'miner', 'smith', 'mason', 'furrier', 'papermaker', 'artisan', 'guard', 'soldier'];

const workplaces = (s: GameState, job: Job) => s.buildings.filter((b) => b.built && BUILDINGS[b.type].job === job);

export function jobCapacity(s: GameState, job: Job): number {
  if (job === 'builder') return Infinity;
  return workplaces(s, job).reduce((n, b) => n + BUILDINGS[b.type].slots!, 0);
}

/** Adults who can be given a trade (the chief holds council and never works a trade). */
export const workforce = (s: GameState) => s.villagers.filter((v) => v.role !== 'chief' && v.role !== 'priest' && v.role !== 'captain' && ageYears(v.birthDay, dayOf(s.tick)) >= ADULT_AGE);

/**
 * The buildings villagers can no longer walk to (Axel, 02/12): a workplace no home opens on the same ground as,
 * a home walled in on every side. Shown on the map and on their card.
 */
export function cutOff(s: GameState, occ = occupancy(s)): Set<number> {
  const reg = walkRegions(s, occ), out = new Set<number>(), reach = new Set<number>();
  const homes = s.buildings.filter((b) => b.built && BUILDINGS[b.type].housing);
  for (const h of homes) {
    const around = regionsAround(s, reg, rectOf(h));
    if (!around.size) out.add(h.id);
    for (const g of around) reach.add(g);
  }
  if (reach.size) for (const b of s.buildings) if (b.built && BUILDINGS[b.type].job && !meet(regionsAround(s, reg, rectOf(b)), reach)) out.add(b.id);
  return out;
}

const memo = new WeakMap<object, { key: string; set: Set<number> }>();
/** The same, kept for each game until a building or the ground changes (the map, the cards and the jobs ask for it often). */
export function cutOffNow(s: GameState): Set<number> {
  const key = `${s.terrainRev ?? 0}|${s.buildings.map((b) => `${b.id}${b.built ? '' : 's'}${b.ruined ? 'r' : ''}`).join(',')}`;
  let m = memo.get(s.map);
  if (m?.key !== key) memo.set(s.map, (m = { key, set: cutOff(s) }));
  return m.set;
}

/** The places of a trade nobody can walk to, their building cut off (Axel, 02/12): shown as blocked, never asked for. */
export const blockedPlaces = (s: GameState, job: Job) => {
  const cut = cutOffNow(s);
  return workplaces(s, job).reduce((n, b) => n + (cut.has(b.id) ? BUILDINGS[b.type].slots! : 0), 0);
};

export function setJobTarget(s: GameState, job: Job, n: number): number {
  if (job === 'builder') return (s.jobTargets.builder = 0);
  const others = TRADES.reduce((sum, j) => (j === job ? sum : sum + s.jobTargets[j]), 0);
  const max = Math.max(0, Math.min(jobCapacity(s, job) - blockedPlaces(s, job), workforce(s).length - others));
  s.jobTargets[job] = Math.max(0, Math.min(Math.round(n), max));
  return s.jobTargets[job];
}

const clear = (v: Villager) => { v.job = null; v.work = null; v.workDist = 0; };

export function assignWorkers(s: GameState, occ: Int32Array): void {
  const adults = new Set(workforce(s));
  const byId = new Map(s.buildings.map((b) => [b.id, b]));
  // Re-clamp targets (deaths, demolitions), producers first.
  const wanted = { ...s.jobTargets };
  for (const job of JOBS) s.jobTargets[job] = 0;
  for (const job of KEEP_ORDER) setJobTarget(s, job, wanted[job]);

  for (const v of s.villagers) {
    if (!v.job) continue;
    const place = v.work === null ? null : byId.get(v.work);
    // builders are free hands: they go back to the pool and take a trade first if one is wanted
    if (!adults.has(v) || v.job === 'builder' || !place || !place.built) clear(v);
  }
  for (const job of TRADES) {
    // the ones who walk farthest are let go first
    const workers = s.villagers.filter((v) => v.job === job).sort((a, b) => b.workDist - a.workDist);
    for (let i = 0; i < workers.length - s.jobTargets[job]; i++) clear(workers[i]);
  }

  // who can walk where: a home walled in, or across the river, does not shut the others out of a workplace (Axel, 02/12)
  // (worked out only when someone is to be placed: most days nobody is)
  let reg: Int32Array | null = null;
  const around = new Map<number, Set<number>>();
  const opens = (b: Building) => around.get(b.id) ?? around.set(b.id, regionsAround(s, (reg ??= walkRegions(s, occ)), rectOf(b))).get(b.id)!;
  for (const job of TRADES) {
    let missing = s.jobTargets[job] - s.villagers.filter((v) => v.job === job).length;
    const failed = new Set<string>();
    while (missing > 0) {
      const idle = s.villagers.filter((v) => adults.has(v) && v.job === null);
      if (!idle.length) break;
      const open = workplaces(s, job).filter((b) => s.villagers.filter((v) => v.work === b.id).length < BUILDINGS[b.type].slots!);
      if (!open.length) break;
      // Closest pair that can walk to each other by straight distance, then the real walking path.
      let best: { v: Villager; b: Building; d: number } | null = null;
      for (const v of idle) {
        const home = v.home === null ? undefined : byId.get(v.home);
        for (const b of open) {
          if (failed.has(`${v.id}:${b.id}`) || (home && !meet(opens(home), opens(b)))) continue;
          const d = home ? Math.abs(home.x - b.x) + Math.abs(home.y - b.y) : 0;
          if (!best || d < best.d) best = { v, b, d };
        }
      }
      if (!best) break;
      const { v, b } = best;
      const home = v.home === null ? undefined : byId.get(v.home);
      const path = home ? findPath(s, occ, rectOf(home), rectOf(b)) : [];
      if (!path) { failed.add(`${v.id}:${b.id}`); continue; }
      v.job = job; v.work = b.id; v.workDist = path.length;
      missing--;
    }
  }
  // everyone left without a trade builds while there is a site
  if (s.buildings.some((b) => !b.built && !b.ruined))
    for (const v of s.villagers) if (adults.has(v) && v.job === null) v.job = 'builder';
}
