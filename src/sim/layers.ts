import { BUILDINGS } from '../content/buildings';
import { atLeast, type BuildingType, type GameState, type Villager } from './types';

/**
 * The layers of the people, by their home: peasants in huts, artisans in houses (from the village),
 * burghers in stone houses (from the bourg). Each layer wants more, and gives more.
 */
export type Layer = 'peasant' | 'artisan' | 'burgher' | 'notable';
export const LAYERS: Layer[] = ['peasant', 'artisan', 'burgher', 'notable'];

/** The layer a home shelters. The town hall houses the chief's family with the best-off of the rank. */
export function layerOfHome(s: GameState, type: BuildingType | undefined): Layer {
  if (type === 'manor') return 'notable';
  if (type === 'townhouse') return 'burgher';
  if (type === 'house') return 'artisan';
  if (type === 'council') return atLeast(s.rank, 'city') ? 'notable' : atLeast(s.rank, 'bourg') ? 'burgher' : atLeast(s.rank, 'village') ? 'artisan' : 'peasant';
  return 'peasant';
}

const homeTypes = (s: GameState) => new Map(s.buildings.map((b) => [b.id, b.type]));

export function layerOf(s: GameState, v: Villager, homes = homeTypes(s)): Layer {
  return v.home === null ? 'peasant' : layerOfHome(s, homes.get(v.home));
}

/** How many villagers in each layer. */
export function layerCounts(s: GameState): Record<Layer, number> {
  const homes = homeTypes(s);
  const out: Record<Layer, number> = { peasant: 0, artisan: 0, burgher: 0, notable: 0 };
  for (const v of s.villagers) out[layerOf(s, v, homes)]++;
  return out;
}

/** The beds of each layer's homes, and how many are taken. */
export function layerBeds(s: GameState): Record<Layer, { beds: number; used: number }> {
  const out: Record<Layer, { beds: number; used: number }> = { peasant: { beds: 0, used: 0 }, artisan: { beds: 0, used: 0 }, burgher: { beds: 0, used: 0 }, notable: { beds: 0, used: 0 } };
  for (const b of s.buildings) if (b.built && BUILDINGS[b.type].housing) out[layerOfHome(s, b.type)].beds += BUILDINGS[b.type].housing!;
  const homes = homeTypes(s);
  for (const v of s.villagers) if (v.home !== null) out[layerOf(s, v, homes)].used++;
  return out;
}

/** What each layer wants besides food, a roof and firewood. */
export const wantsGoods = (l: Layer) => l !== 'peasant';
export const wantsBread = (l: Layer) => l === 'burgher' || l === 'notable';
/** The notables also want the town's luxuries: spices, paper, furs. */
export const wantsLuxury = (l: Layer) => l === 'notable';
