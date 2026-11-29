import type { GameMap } from './map';

export const SAVE_VERSION = 1;

export type Resource = 'wood' | 'stone' | 'food' | 'gold';
export type BuildingType = 'council' | 'hut' | 'storehouse' | 'field' | 'hunter' | 'woodcutter' | 'quarry' | 'well' | 'chapel';
export type Job = 'builder' | 'farmer' | 'hunter' | 'woodcutter' | 'quarrier';
export type Trait = 'hardworking' | 'lazy' | 'pious' | 'hothead' | 'generous' | 'spiteful' | 'curious' | 'fearful';
export type Weather = 'normal' | 'rain' | 'drought' | 'good' | 'snow' | 'bitter' | 'mild';

export interface Building { id: number; type: BuildingType; x: number; y: number; built: boolean; progress: number }

export interface Villager {
  id: number; name: string; sex: 'f' | 'm'; birthDay: number; traits: Trait[];
  sick: boolean; hungerDays: number; happiness: number; home: number | null;
  job: Job | null; work: number | null; workDist: number;
}

export interface Alert { key: string; params?: Record<string, string | number>; day: number }

export interface GameState {
  version: number; seed: number; rng: number; tick: number; map: GameMap;
  res: Record<Resource, number>; buildings: Building[]; villagers: Villager[]; nextId: number;
  jobTargets: Record<Job, number>; weather: Weather; today: { hungry: boolean; cold: boolean };
  /** days on which villagers died (kept for 8 days) */
  recentDeaths: number[];
  alerts: Alert[];
}

export type Point = { x: number; y: number };
export type Rect = { x: number; y: number; w: number; h: number };
