import type { EventDef } from './eventTypes';

const CITY = { rank: 'city' } as const;

/** Life in a town: its domain beyond the map. */
export const CITY_LIFE: EventDef[] = [
  // a village of the domain pushed too far rises (opened by the seasons of the domain)
  {
    id: 'village_revolt', when: [CITY], weight: 0, forced: true,
    choices: [
      { id: 'soldiers', requires: [{ villageWeaker: true }], effects: [{ village: 'crush' }, { mood: -5 }], chronicle: true },
      { id: 'concede', requires: [{ res: 'gold', gte: 30 }], effects: [{ res: 'gold', add: -30 }, { village: 'concede' }] },
      { id: 'release', effects: [{ village: 'release' }] },
    ],
  },
];
