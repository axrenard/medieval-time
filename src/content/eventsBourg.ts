import type { EventDef } from './eventTypes';

/** Life in a bourg (rank of bourg only): its market, its fair, its burghers. */
export const BOURG_LIFE: EventDef[] = [
  // ---- the yearly fair, on the first day of summer (triggered by the market)
  {
    id: 'fair', when: [], weight: 0, forced: true,
    choices: [
      { id: 'spices', requires: [{ res: 'gold', gte: 30 }], effects: [{ res: 'gold', add: -30 }, { mood: 6 }, { buff: 'feast', days: 4 }] },
      { id: 'cloth', requires: [{ res: 'cloth', gte: 20 }], effects: [{ res: 'cloth', add: -20 }, { res: 'gold', add: 130 }] },
      { id: 'glass', requires: [{ built: 'church' }, { flag: 'glass', is: false }, { res: 'gold', gte: 50 }], effects: [{ res: 'gold', add: -50 }, { mood: 8 }, { flag: 'glass', set: true }], chronicle: true },
      { id: 'stroll', effects: [{ mood: 2 }] },
    ],
  },
];
