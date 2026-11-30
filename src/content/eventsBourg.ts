import type { EventDef } from './eventTypes';

/** Life in a bourg (rank of bourg only): its market, its fair, its burghers. */
export const BOURG_LIFE: EventDef[] = [
  // ---- the charter of franchise (triggered 16 days after the bourg is born), and the riot if it is refused
  {
    id: 'charter', when: [], weight: 0, forced: true,
    choices: [
      { id: 'grant', effects: [{ flag: 'council', set: true }, { relation: 'lord', add: -25 }, { mood: 8 }], chronicle: true },
      { id: 'buy', requires: [{ res: 'gold', gte: 120 }], effects: [{ res: 'gold', add: -120 }, { flag: 'council', set: true }, { relation: 'lord', add: 5 }, { mood: 5 }], chronicle: true },
      { id: 'refuse', effects: [{ mood: -12 }, { relation: 'lord', add: 10 }, { later: 'burghers_riot', days: 8 }], chronicle: true },
    ],
  },
  {
    id: 'burghers_riot', when: [], weight: 0, forced: true,
    choices: [
      { id: 'yield', effects: [{ flag: 'council', set: true }, { mood: 6 }, { relation: 'lord', add: -15 }], chronicle: true },
      { id: 'repress', effects: [{ kill: 'random' }, { mark: 'gallows' }, { mood: -10 }, { relation: 'lord', add: 10 }], chronicle: true },
    ],
  },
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
