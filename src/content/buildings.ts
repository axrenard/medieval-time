import type { BuildingType, Job, Resource } from '../sim/types';

export interface BuildingDef {
  size: [number, number];
  cost: Partial<Record<Resource, number>>;
  workDays: number;
  housing?: number;
  job?: Job;
  slots?: number;
  storage?: number;
  placement: 'any' | 'fertile' | 'nearRock';
  walkable?: boolean;
  /** placed by the story (cemetery, pillory, gallows): never built nor demolished by the player */
  mark?: boolean;
}

export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  council: { size: [2, 2], cost: {}, workDays: 0, storage: 150, housing: 4, placement: 'any' },
  hut: { size: [2, 2], cost: { wood: 20 }, workDays: 3, housing: 4, placement: 'any' },
  storehouse: { size: [2, 2], cost: { wood: 30, stone: 10 }, workDays: 5, storage: 200, placement: 'any' },
  field: { size: [3, 3], cost: { wood: 5 }, workDays: 1, job: 'farmer', slots: 3, placement: 'fertile', walkable: true },
  hunter: { size: [2, 2], cost: { wood: 15 }, workDays: 3, job: 'hunter', slots: 2, placement: 'any' },
  woodcutter: { size: [2, 2], cost: { wood: 15, stone: 5 }, workDays: 3, job: 'woodcutter', slots: 4, placement: 'any' },
  quarry: { size: [2, 2], cost: { wood: 20 }, workDays: 4, job: 'quarrier', slots: 3, placement: 'nearRock' },
  well: { size: [1, 1], cost: { stone: 15 }, workDays: 2, placement: 'any' },
  chapel: { size: [3, 3], cost: { wood: 40, stone: 40 }, workDays: 10, placement: 'any' },
  fertilize: { size: [3, 3], cost: { food: 15, wood: 5 }, workDays: 2, placement: 'any', walkable: true },
  tower: { size: [1, 1], cost: { wood: 30, stone: 15 }, workDays: 4, job: 'guard', slots: 2, placement: 'any' },
  cemetery: { size: [3, 3], cost: {}, workDays: 0, placement: 'any', mark: true },
  pillory: { size: [1, 1], cost: {}, workDays: 0, placement: 'any', mark: true },
  gallows: { size: [1, 1], cost: {}, workDays: 0, placement: 'any', mark: true },
};

/** Order of the build menu (the council is never built by the player). */
export const BUILDABLE: BuildingType[] = ['hut', 'storehouse', 'fertilize', 'field', 'hunter', 'woodcutter', 'quarry', 'well', 'chapel', 'tower'];
