import type { BuildingType, Job, Resource } from '../sim/types';

export interface BuildingDef {
  size: [number, number];
  cost: Partial<Record<Resource, number>>;
  workDays: number;
  housing?: number;
  job?: Job;
  slots?: number;
  storage?: number;
  /** river: on a bank, spanning the river to the other bank (the bridges) */
  placement: 'any' | 'fertile' | 'nearRock' | 'road' | 'water' | 'river' | 'clear';
  walkable?: boolean;
  /** placed by the game or the story (square, pillory, gallows): never built nor demolished by the player */
  mark?: boolean;
  /** only one in the hamlet */
  unique?: boolean;
  /** from the rank of village only */
  village?: boolean;
  /** from the rank of bourg only */
  bourg?: boolean;
  /** from the rank of town only */
  city?: boolean;
  /** a building of the story: off the build menu until its event unlocks it (flags.unlock_<type>) */
  unlock?: true;
}

export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  council: { size: [2, 2], cost: {}, workDays: 0, storage: 150, placement: 'any' },
  hut: { size: [2, 2], cost: { wood: 20, tools: 1 }, workDays: 3, housing: 4, placement: 'any' },
  storehouse: { size: [2, 2], cost: { wood: 30, stone: 10, tools: 2 }, workDays: 5, storage: 200, placement: 'any' },
  field: { size: [3, 3], cost: { wood: 5, tools: 1 }, workDays: 1, job: 'farmer', slots: 3, placement: 'fertile', walkable: true },
  hunter: { size: [2, 2], cost: { wood: 15, tools: 1 }, workDays: 3, job: 'hunter', slots: 2, placement: 'any' },
  woodcutter: { size: [2, 2], cost: { wood: 15, stone: 5, tools: 1 }, workDays: 3, job: 'woodcutter', slots: 4, placement: 'any' },
  quarry: { size: [2, 2], cost: { wood: 20, tools: 2 }, workDays: 4, job: 'quarrier', slots: 3, placement: 'nearRock' },
  well: { size: [1, 1], cost: { stone: 15, tools: 1 }, workDays: 2, placement: 'any' },
  chapel: { size: [3, 3], cost: { wood: 40, stone: 40, tools: 4 }, workDays: 10, placement: 'any' },
  fertilize: { size: [3, 3], cost: { food: 15, wood: 5 }, workDays: 2, placement: 'any', walkable: true },
  tower: { size: [1, 1], cost: { wood: 30, stone: 15, tools: 2 }, workDays: 4, job: 'guard', slots: 2, placement: 'any' },
  workshop: { size: [2, 2], cost: { wood: 25, stone: 10 }, workDays: 4, job: 'artisan', slots: 2, placement: 'any' },
  palisade: { size: [2, 2], cost: { wood: 40, tools: 2 }, workDays: 5, placement: 'any', unique: true },
  square: { size: [4, 4], cost: {}, workDays: 0, placement: 'any', walkable: true, mark: true },
  cemetery: { size: [3, 3], cost: { wood: 10, stone: 10, tools: 1 }, workDays: 2, placement: 'any' },
  pillory: { size: [1, 1], cost: {}, workDays: 0, placement: 'any', mark: true },
  gallows: { size: [1, 1], cost: {}, workDays: 0, placement: 'any', mark: true },
  pasture: { size: [3, 3], cost: { wood: 20, tools: 1 }, workDays: 2, job: 'shepherd', slots: 2, placement: 'any', walkable: true, village: true },
  weaver: { size: [2, 2], cost: { wood: 25, stone: 5, tools: 2 }, workDays: 4, job: 'weaver', slots: 2, placement: 'any', village: true },
  brewery: { size: [2, 2], cost: { wood: 25, stone: 10, tools: 2 }, workDays: 4, job: 'brewer', slots: 2, placement: 'any', village: true },
  mine: { size: [2, 2], cost: { wood: 30, tools: 3 }, workDays: 5, job: 'miner', slots: 3, placement: 'nearRock', village: true },
  forge: { size: [2, 2], cost: { wood: 30, stone: 20, tools: 2 }, workDays: 5, job: 'smith', slots: 2, placement: 'any', village: true },
  mill: { size: [2, 2], cost: { wood: 40, stone: 20, tools: 3 }, workDays: 6, job: 'miller', slots: 1, placement: 'any', village: true },
  // a hut enlarged (never placed directly)
  // the three homes: hut (peasants), house (artisans, from the village), stone house (burghers, from the bourg)
  house: { size: [2, 2], cost: { wood: 40, stone: 15, tools: 2 }, workDays: 5, housing: 6, placement: 'any', village: true },
  townhouse: { size: [2, 2], cost: { wood: 30, stone: 40, ashlar: 15, tools: 3 }, workDays: 8, housing: 8, placement: 'any', bourg: true },
  // the old relay by the royal road: found in ruins, raised again (half its cost) once the land reaches it
  relay: { size: [2, 2], cost: { wood: 60, stone: 40, tools: 4 }, workDays: 8, placement: 'any', unique: true },
  hall: { size: [3, 3], cost: { wood: 60, stone: 40, tools: 4, gold: 40 }, workDays: 10, placement: 'road', unique: true, bourg: true },
  port: { size: [2, 2], cost: { wood: 50, stone: 20, tools: 3 }, workDays: 8, placement: 'water', unique: true, bourg: true },
  bakery: { size: [2, 2], cost: { wood: 30, stone: 15, tools: 2 }, workDays: 4, job: 'baker', slots: 2, placement: 'any', bourg: true },
  stonecutter: { size: [2, 2], cost: { wood: 25, stone: 10, tools: 3 }, workDays: 4, job: 'mason', slots: 2, placement: 'any', bourg: true },
  guild: { size: [2, 2], cost: { wood: 40, ashlar: 10, gold: 80 }, workDays: 8, placement: 'any', bourg: true },
  church: { size: [3, 3], cost: { wood: 40, ashlar: 60, tools: 6, gold: 150 }, workDays: 16, placement: 'any', unique: true, bourg: true },
  // the gate of the palisade, on the trail at the border: the palisade's site and its card (never placed by the player)
  gate: { size: [1, 1], cost: {}, workDays: 0, placement: 'any', walkable: true, unique: true },
  // raised all around the land (like the palisade), never placed
  wall: { size: [2, 2], cost: {}, workDays: 0, placement: 'any', unique: true, bourg: true },
  // the town: its luxuries, its notables, its defence
  furrier: { size: [2, 2], cost: { wood: 25, stone: 10, tools: 2 }, workDays: 4, job: 'furrier', slots: 2, placement: 'any', city: true },
  papermill: { size: [2, 2], cost: { wood: 40, stone: 20, ashlar: 15, tools: 4 }, workDays: 8, job: 'papermaker', slots: 2, placement: 'water', city: true },
  // a storehouse enlarged in a town (its cost: the storehouse's and the enlarging's, for what a demolition gives back)
  warehouse: { size: [2, 2], cost: { wood: 60, stone: 10, ashlar: 20, tools: 5 }, workDays: 5, storage: 500, placement: 'any', city: true },
  manor: { size: [2, 2], cost: { wood: 40, ashlar: 30, gold: 40, tools: 4 }, workDays: 10, housing: 8, placement: 'any', city: true },
  keep: { size: [4, 4], cost: { wood: 40, ashlar: 80, gold: 150, tools: 6 }, workDays: 18, placement: 'any', unique: true, city: true },
  prison: { size: [4, 4], cost: { wood: 20, ashlar: 20, gold: 60 }, workDays: 8, placement: 'any', unique: true, city: true },
  barracks: { size: [4, 4], cost: { wood: 60, stone: 40, iron: 20, tools: 4, gold: 100 }, workDays: 12, job: 'soldier', slots: 6, placement: 'any', city: true },
  arsenal: { size: [3, 3], cost: { wood: 40, ashlar: 60, iron: 40, tools: 10, gold: 400 }, workDays: 20, placement: 'any', unique: true, city: true },
  // the story's buildings (Axel, 02/12): each one unlocked by its event, once
  school: { size: [2, 2], cost: { wood: 30, stone: 10, tools: 1 }, workDays: 4, placement: 'any', unique: true, unlock: true },
  bridge: { size: [1, 1], cost: { stone: 80, gold: 40, tools: 4 }, workDays: 12, placement: 'river', unique: true, unlock: true },
  // built without waiting for the story, and as many as the river needs (Axel, 02/12)
  woodbridge: { size: [1, 1], cost: { wood: 40, tools: 2 }, workDays: 4, placement: 'river' },
  hospice: { size: [3, 2], cost: { wood: 40, stone: 30, gold: 60 }, workDays: 8, placement: 'any', unique: true, unlock: true },
  statue: { size: [1, 1], cost: { stone: 20, ashlar: 10, gold: 40 }, workDays: 4, placement: 'any', unique: true, unlock: true },
  // trees felled and rocks broken on a square of our land: the work follows what there is to clear (build.ts)
  clear1: { size: [1, 1], cost: {}, workDays: 1, placement: 'clear', walkable: true },
  clear2: { size: [2, 2], cost: {}, workDays: 1, placement: 'clear', walkable: true },
  clear3: { size: [3, 3], cost: {}, workDays: 1, placement: 'clear', walkable: true },
  clear4: { size: [4, 4], cost: {}, workDays: 1, placement: 'clear', walkable: true },
};

/** The build menu, by use: homes, food, materials, crafts, faith and defence (in this order on the menu). */
export const BUILD_GROUPS: Record<'homes' | 'food' | 'materials' | 'crafts' | 'faith' | 'land', BuildingType[]> = {
  homes: ['hut', 'house', 'townhouse', 'manor', 'storehouse', 'well', 'statue'],
  food: ['field', 'fertilize', 'hunter', 'mill', 'bakery', 'brewery'],
  materials: ['woodcutter', 'quarry', 'mine', 'pasture', 'stonecutter'],
  crafts: ['workshop', 'forge', 'weaver', 'guild', 'hall', 'port', 'furrier', 'papermill'],
  faith: ['chapel', 'school', 'church', 'hospice', 'cemetery', 'tower', 'palisade', 'wall', 'keep', 'prison', 'barracks', 'arsenal'],
  // shaping the land (Axel, 02/12): clearing trees and rocks, the bridges
  land: ['clear1', 'clear2', 'clear3', 'clear4', 'woodbridge', 'bridge'],
};
export type BuildGroup = keyof typeof BUILD_GROUPS;

/** Order of the build menu (the council is never built by the player). */
export const BUILDABLE: BuildingType[] = ['hut', 'house', 'townhouse', 'workshop', 'storehouse', 'fertilize', 'field', 'hunter', 'woodcutter', 'quarry', 'well', 'chapel', 'cemetery', 'tower', 'palisade',
  'pasture', 'weaver', 'brewery', 'mine', 'forge', 'mill',
  'bakery', 'stonecutter', 'guild', 'church', 'wall', 'hall', 'port',
  'manor', 'furrier', 'papermill', 'keep', 'prison', 'barracks', 'arsenal',
  'school', 'hospice', 'statue', 'clear1', 'clear2', 'clear3', 'clear4', 'woodbridge', 'bridge'];
