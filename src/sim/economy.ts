import { LUXURY } from '../content/balance';
import { BLESSED_FIELDS, FARM_SEASON, FOOD_PER_ADULT, FOOD_PER_CHILD, FOREST_RADIUS, GUILD, HEAT_PER_HUT, INPUTS, MILL, NEEDS, NO_FLOUR, PROD, TOOL_COST } from '../content/balance';
import { BUILDINGS } from '../content/buildings';
import { buffActive } from './buffs';
import { progressConstruction } from './build';
import { ageYears, dayOf, seasonOf, TICKS_PER_DAY } from './calendar';
import { ADULT_AGE } from './jobs';
import { idx, inBounds, OWNER_COMMON, OWNER_HAMLET, T } from './map';
import { atLeast, RESOURCES, type Building, type GameState, type Job, type Resource, type Villager } from './types';
import { WEATHER_EFFECTS } from './weather';
import { layerCounts } from './layers';
import { requisitionedBuilders } from './domain';
import { ARMY } from './army';
import { schoolOpen } from './legacy';
import { VOICE, voiceHigh } from './voices';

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

/** Work pace: nothing when sick, slower when gloomy (age, character and the walk from home do not count). */
export function productivity(v: Villager, _s: GameState): number {
  if (v.sick) return 0;
  return v.happiness < 30 ? 0.7 : 1;
}


export type Flow = Record<Resource, number>;
const noFlow = (): Flow => ({ wood: 0, stone: 0, food: 0, gold: 0, tools: 0, wool: 0, cloth: 0, beer: 0, iron: 0, bread: 0, ashlar: 0, hide: 0, fur: 0, paper: 0, spice: 0 });

/** A staffed mill near the field: its grain goes further. */
function milled(s: GameState, field: Building | undefined): boolean {
  if (!field) return false;
  const fx = field.x + 1.5, fy = field.y + 1.5;
  return s.buildings.some((m) => m.type === 'mill' && m.built && Math.hypot(m.x + 1 - fx, m.y + 1 - fy) <= MILL.radius
    && s.villagers.some((v) => v.job === 'miller' && v.work === m.id && !v.sick));
}
/** A staffed mill anywhere: flour for the bakers. */
const flour = (s: GameState) => s.villagers.some((v) => v.job === 'miller' && v.work !== null && !v.sick);
/** The guild halls standing (counted up to GUILD.max): the workshops' output goes up by GUILD.bonus each. */
export const guildBonus = (s: GameState) => 1 + GUILD.bonus * Math.min(GUILD.max, s.buildings.filter((b) => b.type === 'guild' && b.built).length) + (voiceHigh(s, 'guilds') ? VOICE.workshops : 0);
/** A workshop's output (more with the guilds, and with the trades pleased), and what it uses for it (negative). */
const convert = (s: GameState, made: Partial<Flow>, n: number, inputs: Partial<Record<Resource, number>>): Partial<Flow> => {
  if (buffActive(s, 'strike')) return {}; // the trades on strike (M4): the workshops stand idle
  const k = guildBonus(s);
  const out: Partial<Flow> = Object.fromEntries(Object.entries(made).map(([r, x]) => [r, x * k]));
  for (const [r, k] of Object.entries(inputs) as [Resource, number][]) out[r] = (out[r] ?? 0) - k * n;
  return out;
};

/** Everything the trades make: +5 % with the friar's school open, +5 % with Ysabeau's steel kept for the town (Axel, 02/12). */
export const PROD_BONUS = { school: 0.05, steel: 0.05 };
export const prodBonus = (s: GameState) => 1 + (schoolOpen(s) ? PROD_BONUS.school : 0) + (s.flags.steel ? PROD_BONUS.steel : 0);

/** What one worker of a job makes (+) and uses (−) in a day at full pace, at that workplace. Builders and guards make none. */
export function workerYield(s: GameState, job: Job, place: Building | undefined): Partial<Flow> {
  const k = prodBonus(s), out = baseYield(s, job, place);
  if (k !== 1) for (const [r, n] of Object.entries(out) as [Resource, number][]) if (n > 0) out[r] = n * k;
  return out;
}

function baseYield(s: GameState, job: Job, place: Building | undefined): Partial<Flow> {
  switch (job) {
    case 'farmer': return { food: PROD.farmer * FARM_SEASON[seasonOf(dayOf(s.tick))] * WEATHER_EFFECTS[s.weather].farm * (buffActive(s, 'blessedFields') ? BLESSED_FIELDS : 1) * (milled(s, place) ? MILL.bonus : 1) };
    // the hunters bring back hides with the meat (the town's furriers want them)
    case 'hunter': return place ? { food: PROD.hunter * forestFactor(s, place) * (buffActive(s, 'huntBan') ? 0.5 : 1), hide: LUXURY.hide } : {};
    case 'woodcutter': return place ? { wood: PROD.woodcutter * forestFactor(s, place) } : {};
    case 'quarrier': return { stone: PROD.quarrier };
    case 'artisan': return place ? convert(s, { tools: PROD.artisan }, PROD.artisan, TOOL_COST) : {};
    case 'shepherd': return place ? { wool: PROD.shepherd } : {};
    case 'weaver': return place ? convert(s, { cloth: PROD.weaver }, PROD.weaver, INPUTS.weaver) : {};
    case 'brewer': return place ? convert(s, { beer: PROD.brewer }, PROD.brewer, INPUTS.brewer) : {};
    case 'miner': return place ? { iron: PROD.miner } : {};
    case 'smith': return place ? convert(s, { tools: PROD.smith }, PROD.smith, INPUTS.smith) : {};
    case 'baker': { const n = PROD.baker * (flour(s) ? 1 : NO_FLOUR); return place ? convert(s, { bread: n }, n, INPUTS.baker) : {}; }
    case 'mason': return place ? convert(s, { ashlar: PROD.mason }, PROD.mason, INPUTS.mason) : {};
    case 'furrier': return place ? convert(s, { fur: PROD.furrier }, PROD.furrier, INPUTS.furrier) : {};
    case 'papermaker': return place ? convert(s, { paper: PROD.papermaker }, PROD.papermaker, INPUTS.papermaker) : {};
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
  const c = layerCounts(s);
  used.cloth += NEEDS.cloth * (c.artisan + c.burgher + c.notable);
  used.beer += NEEDS.beer * (c.artisan + c.burgher + c.notable);
  used.bread += NEEDS.bread * (c.burgher + c.notable);
  for (const r of ['spice', 'paper', 'fur'] as const) used[r] += LUXURY.needs[r] * c.notable;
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
    else {
      // a workshop works as far as its inputs in store allow (a sick worker makes nothing: no 0/0)
      if (p <= 0) continue;
      const y = Object.entries(workerYield(s, v.job, place)) as [Resource, number][];
      let k = 1;
      for (const [r, n] of y) if (n < 0) k = Math.min(k, s.res[r] / (-n * p));
      for (const [r, n] of y) s.res[r] = Math.max(0, s.res[r] + n * p * k);
    }
  }
  // men of the villages, requisitioned for the town's sites
  builderWork += requisitionedBuilders(s) * PROD.builder * per;
  if (builderWork > 0) progressConstruction(s, builderWork * (buffActive(s, 'fastBuild') ? 1.25 : 1));

  s.res.food -= foodEaten(s) * per;
  if (s.res.food < 0) { s.res.food = 0; s.today.hungry = true; }

  // the needs of the layers: cloth and beer for artisans and burghers, bread for the burghers
  const c = layerCounts(s);
  const n = (c.artisan + c.burgher + c.notable) * per, nb = (c.burgher + c.notable) * per, nn = c.notable * per;
  if (n > 0) {
    if (s.res.cloth < NEEDS.cloth * n) s.today.unclothed = true;
    if (s.res.beer < NEEDS.beer * n) s.today.thirsty = true;
    s.res.cloth = Math.max(0, s.res.cloth - NEEDS.cloth * n);
    s.res.beer = Math.max(0, s.res.beer - NEEDS.beer * n);
  }
  if (nb > 0) {
    if (s.res.bread < NEEDS.bread * nb) s.today.breadless = true;
    s.res.bread = Math.max(0, s.res.bread - NEEDS.bread * nb);
  }
  // the notables: spices, paper and furs
  if (nn > 0) {
    const lack = { spice: 'unspiced', paper: 'paperless', fur: 'furless' } as const;
    for (const r of ['spice', 'paper', 'fur'] as const) {
      if (s.res[r] < LUXURY.needs[r] * nn) s.today[lack[r]] = true;
      s.res[r] = Math.max(0, s.res[r] - LUXURY.needs[r] * nn);
    }
  }

  // the soldiers wear out their arms: iron
  const arms = s.villagers.filter((v) => v.job === 'soldier').length * ARMY.iron * per;
  if (arms > 0) {
    if (s.res.iron < arms) s.today.unarmed = true;
    s.res.iron = Math.max(0, s.res.iron - arms);
  }

  const heat = heatPerDay(s);
  if (heat > 0) {
    s.res.wood -= heat * per;
    if (s.res.wood < 0) { s.res.wood = 0; s.today.cold = true; }
  }

  const cap = storageCapacity(s);
  for (const r of RESOURCES.filter((x) => x !== 'gold' && x !== 'tools')) {
    if (s.res[r] <= cap) continue;
    s.res[r] = cap;
    if (!s.alerts.some((a) => a.key === 'alert.storageFull' && a.day === day))
      s.alerts.push({ key: 'alert.storageFull', day });
  }
}
