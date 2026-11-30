import { BUILDINGS } from '../content/buildings';
import { ageYears, dayOf } from './calendar';
import { rectOf } from './grid';
import { findPath } from './path';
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

export function setJobTarget(s: GameState, job: Job, n: number): number {
  if (job === 'builder') return (s.jobTargets.builder = 0);
  const others = TRADES.reduce((sum, j) => (j === job ? sum : sum + s.jobTargets[j]), 0);
  const max = Math.max(0, Math.min(jobCapacity(s, job), workforce(s).length - others));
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

  for (const job of TRADES) {
    let missing = s.jobTargets[job] - s.villagers.filter((v) => v.job === job).length;
    const unreachable = new Set<number>();
    while (missing > 0) {
      const idle = s.villagers.filter((v) => adults.has(v) && v.job === null);
      if (!idle.length) break;
      const open = workplaces(s, job).filter(
        (b) => !unreachable.has(b.id) && s.villagers.filter((v) => v.work === b.id).length < BUILDINGS[b.type].slots!,
      );
      if (!open.length) break;
      // Closest pair by straight distance, then the real walking path.
      let best: { v: Villager; b: Building; d: number } | null = null;
      for (const v of idle) {
        const home = v.home === null ? undefined : byId.get(v.home);
        for (const b of open) {
          const d = home ? Math.abs(home.x - b.x) + Math.abs(home.y - b.y) : 0;
          if (!best || d < best.d) best = { v, b, d };
        }
      }
      const { v, b } = best!;
      const home = v.home === null ? undefined : byId.get(v.home);
      const path = home ? findPath(s, occ, rectOf(home), rectOf(b)) : [];
      if (!path) { unreachable.add(b.id); continue; }
      v.job = job; v.work = b.id; v.workDist = path.length;
      missing--;
    }
  }
  // everyone left without a trade builds while there is a site
  if (s.buildings.some((b) => !b.built && !b.ruined))
    for (const v of s.villagers) if (adults.has(v) && v.job === null) v.job = 'builder';
}
