import { BLESSED_FIELDS, FARM_SEASON, FOOD_PER_ADULT, FOOD_PER_CHILD, FOREST_RADIUS, HEAT_PER_HUT, PROD, TOOL_COST } from '../content/balance';
import { BUILDINGS } from '../content/buildings';
import { buffActive } from './buffs';
import { progressConstruction } from './build';
import { ageYears, dayOf, seasonOf, TICKS_PER_DAY } from './calendar';
import { ADULT_AGE, distanceFactor } from './jobs';
import { idx, inBounds, OWNER_COMMON, OWNER_HAMLET, T } from './map';
import type { Building, GameState, Job, Resource, Villager } from './types';
import { WEATHER_EFFECTS } from './weather';

export const storageCapacity = (s: GameState) =>
  s.buildings.reduce((n, b) => n + (b.built ? BUILDINGS[b.type].storage ?? 0 : 0), 0);

/** Share of forest around a building (hamlet and common land), mapped to 0.3..1. */
export function forestFactor(s: GameState, b: Building): number {
  const [w, h] = BUILDINGS[b.type].size;
  const cx = b.x + w / 2, cy = b.y + h / 2;
  let total = 0, forest = 0;
  for (let y = Math.floor(cy - FOREST_RADIUS); y <= cy + FOREST_RADIUS; y++)
    for (let x = Math.floor(cx - FOREST_RADIUS); x <= cx + FOREST_RADIUS; x++) {
      if (!inBounds(s.map, x, y) || Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > FOREST_RADIUS) continue;
      if (x >= b.x && x < b.x + w && y >= b.y && y < b.y + h) continue;
      total++;
      const i = idx(s.map, x, y);
      const own = s.map.owner[i];
      if (s.map.terrain[i] === T.forest && (own === OWNER_HAMLET || own === OWNER_COMMON)) forest++;
    }
  return total ? Math.min(1, 0.3 + (forest / total) * 1.4) : 0.3;
}

export function productivity(v: Villager, s: GameState): number {
  if (v.sick) return 0;
  let p = distanceFactor(v.workDist);
  if (v.traits.includes('hardworking')) p *= 1.2;
  if (v.traits.includes('lazy')) p *= 0.8;
  if (v.happiness < 30) p *= 0.7;
  if (ageYears(v.birthDay, dayOf(s.tick)) >= 60) p *= 0.5;
  return p;
}


export type Flow = Record<Resource, number>;
const noFlow = (): Flow => ({ wood: 0, stone: 0, food: 0, gold: 0, tools: 0 });

/** What one worker of a job makes (+) and uses (−) in a day at full pace, at that workplace. Builders and guards make none. */
export function workerYield(s: GameState, job: Job, place: Building | undefined): Partial<Flow> {
  switch (job) {
    case 'farmer': return { food: PROD.farmer * FARM_SEASON[seasonOf(dayOf(s.tick))] * WEATHER_EFFECTS[s.weather].farm * (buffActive(s, 'blessedFields') ? BLESSED_FIELDS : 1) };
    case 'hunter': return place ? { food: PROD.hunter * forestFactor(s, place) * (buffActive(s, 'huntBan') ? 0.5 : 1) } : {};
    case 'woodcutter': return place ? { wood: PROD.woodcutter * forestFactor(s, place) } : {};
    case 'quarrier': return { stone: PROD.quarrier };
    case 'artisan': return place ? { tools: PROD.artisan, wood: -PROD.artisan * TOOL_COST.wood, stone: -PROD.artisan * TOOL_COST.stone } : {};
    default: return {};
  }
}

/** Mouths to feed: adults eat FOOD_PER_ADULT a day, children FOOD_PER_CHILD. */
export function mouths(s: GameState): { adults: number; children: number } {
  const day = dayOf(s.tick);
  const adults = s.villagers.filter((v) => ageYears(v.birthDay, day) >= ADULT_AGE).length;
  return { adults, children: s.villagers.length - adults };
}
const foodEaten = (s: GameState) => { const m = mouths(s); return m.adults * FOOD_PER_ADULT + m.children * FOOD_PER_CHILD; };

/** Wood burnt a day to keep the lived-in huts warm (winter only). */
export function heatPerDay(s: GameState): number {
  if (seasonOf(dayOf(s.tick)) !== 3) return 0;
  const homes = new Set(s.villagers.map((v) => v.home).filter((h) => h !== null));
  return homes.size * HEAT_PER_HUT * WEATHER_EFFECTS[s.weather].heat;
}

/**
 * What the hamlet makes and uses in a day at the current pace (season, weather, workers, mouths, heating).
 * shortcut: artisans count at full pace even when wood or stone run short; storage caps are ignored.
 */
export function dailyBalance(s: GameState): { made: Flow; used: Flow; byJob: Partial<Record<Job, { workers: number; made: number }>> } {
  const made = noFlow(), used = noFlow();
  const byJob: Partial<Record<Job, { workers: number; made: number }>> = {};
  const byId = new Map(s.buildings.map((b) => [b.id, b]));
  for (const v of s.villagers) {
    if (!v.job) continue;
    const p = productivity(v, s);
    const job = (byJob[v.job] ??= { workers: 0, made: 0 });
    job.workers++;
    for (const [r, n] of Object.entries(workerYield(s, v.job, v.work === null ? undefined : byId.get(v.work))) as [Resource, number][]) {
      if (n > 0) { made[r] += n * p; job.made += n * p; }
      else used[r] -= n * p;
    }
  }
  used.food += foodEaten(s);
  used.wood += heatPerDay(s);
  return { made, used, byJob };
}

export function economyTick(s: GameState): void {
  const day = dayOf(s.tick);
  const per = 1 / TICKS_PER_DAY;
  const byId = new Map(s.buildings.map((b) => [b.id, b]));
  let builderWork = 0;

  for (const v of s.villagers) {
    if (!v.job) continue;
    const p = productivity(v, s) * per;
    const place = v.work === null ? undefined : byId.get(v.work);
    if (v.job === 'builder') builderWork += PROD.builder * p;
    else if (v.job === 'artisan') {
      if (!place) continue;
      // as many tools as the wood and stone in store allow
      const made = Math.min(PROD.artisan * p, s.res.wood / TOOL_COST.wood, s.res.stone / TOOL_COST.stone);
      s.res.wood -= made * TOOL_COST.wood;
      s.res.stone -= made * TOOL_COST.stone;
      s.res.tools += made;
    } else for (const [r, n] of Object.entries(workerYield(s, v.job, place)) as [Resource, number][]) s.res[r] += n * p;
  }
  if (builderWork > 0) progressConstruction(s, builderWork * (buffActive(s, 'fastBuild') ? 1.25 : 1));

  s.res.food -= foodEaten(s) * per;
  if (s.res.food < 0) { s.res.food = 0; s.today.hungry = true; }

  const heat = heatPerDay(s);
  if (heat > 0) {
    s.res.wood -= heat * per;
    if (s.res.wood < 0) { s.res.wood = 0; s.today.cold = true; }
  }

  const cap = storageCapacity(s);
  for (const r of ['wood', 'stone', 'food'] as Resource[]) {
    if (s.res[r] <= cap) continue;
    s.res[r] = cap;
    if (!s.alerts.some((a) => a.key === 'alert.storageFull' && a.day === day))
      s.alerts.push({ key: 'alert.storageFull', day });
  }
}
