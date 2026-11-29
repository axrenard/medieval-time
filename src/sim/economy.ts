import { BLESSED_FIELDS, FOOD_PER_ADULT, FOOD_PER_CHILD, FOREST_RADIUS, HEAT_PER_HUT, PROD, TOOL_COST } from '../content/balance';
import { BUILDINGS } from '../content/buildings';
import { buffActive } from './buffs';
import { progressConstruction } from './build';
import { ageYears, dayOf, seasonOf, TICKS_PER_DAY } from './calendar';
import { ADULT_AGE, distanceFactor } from './jobs';
import { idx, inBounds, OWNER_COMMON, OWNER_HAMLET, T } from './map';
import type { Building, GameState, Resource, Villager } from './types';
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

export function economyTick(s: GameState): void {
  const day = dayOf(s.tick);
  const season = seasonOf(day);
  const fx = WEATHER_EFFECTS[s.weather];
  const per = 1 / TICKS_PER_DAY;
  const byId = new Map(s.buildings.map((b) => [b.id, b]));
  let builderWork = 0;
  const farm = fx.farm * (buffActive(s, 'blessedFields') ? BLESSED_FIELDS : 1);

  for (const v of s.villagers) {
    if (!v.job) continue;
    const p = productivity(v, s) * per;
    const place = v.work === null ? undefined : byId.get(v.work);
    switch (v.job) {
      case 'builder': builderWork += PROD.builder * p; break;
      case 'farmer': if (season === 1 || season === 2) s.res.food += PROD.farmer * p * farm; break;
      case 'hunter': if (place) s.res.food += PROD.hunter * p * forestFactor(s, place) * (buffActive(s, 'huntBan') ? 0.5 : 1); break;
      case 'woodcutter': if (place) s.res.wood += PROD.woodcutter * p * forestFactor(s, place); break;
      case 'quarrier': s.res.stone += PROD.quarrier * p; break;
      case 'artisan': if (place) {
        // as many tools as the wood and stone in store allow
        const made = Math.min(PROD.artisan * p, s.res.wood / TOOL_COST.wood, s.res.stone / TOOL_COST.stone);
        s.res.wood -= made * TOOL_COST.wood;
        s.res.stone -= made * TOOL_COST.stone;
        s.res.tools += made;
      } break;
    }
  }
  if (builderWork > 0) progressConstruction(s, builderWork * (buffActive(s, 'fastBuild') ? 1.25 : 1));

  const eaters = s.villagers.reduce((n, v) => n + (ageYears(v.birthDay, day) >= ADULT_AGE ? FOOD_PER_ADULT : FOOD_PER_CHILD), 0);
  s.res.food -= eaters * per;
  if (s.res.food < 0) { s.res.food = 0; s.today.hungry = true; }

  if (season === 3) {
    const homes = new Set(s.villagers.map((v) => v.home).filter((h) => h !== null));
    s.res.wood -= homes.size * HEAT_PER_HUT * fx.heat * per;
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
